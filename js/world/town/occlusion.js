// 日常跟拍保留玩家的相机姿态，只让真正挡住视线的房屋和树淡出。
// 静态合批前记录每栋房屋的顶点段。平时仍是一批，遮挡时只拆出命中的连续段。
import { THREE } from '../../core/kit.js';

const states = new WeakMap();
const surfaces = new WeakMap();
const ray = new THREE.Raycaster(), hits = [];
const to = new THREE.Vector3(), hitPoint = new THREE.Vector3();
const FADE_SECONDS = .19;
// 只采到肩膀以内，不让擦过发饰、伙伴或屏幕边缘的树被一同移走。
const SAMPLES = [[1.06, 0], [1.53, 0], [.64, 0], [.84, .24], [.84, -.24]];

function stateFor(town) {
  let state = states.get(town);
  if (state) return state;
  state = {
    byRoot: new WeakMap(), objects: [], active: new Set(), dirty: new Set(),
    camera: new THREE.Vector3(Infinity, 0, 0), pos: new THREE.Vector3(), elapsed: 0,
    hidden: new THREE.MeshBasicMaterial({ visible: false }),
    probes: 0, tests: 0, masked: 0,
  };
  states.set(town, state);
  return state;
}

function coversDoor(row, marker) {
  if (row.door) return row.door === marker;
  if (!row.root.userData.staticScenery || !marker) return false;
  const { x, z } = marker.position, { min, max } = row.box;
  return x >= min.x && x <= max.x && z >= min.z - .6 && z <= max.z + .6;
}

function updateBounds(row) {
  const { root } = row;
  root.updateWorldMatrix(true, true);
  row.box.setFromObject(root).expandByScalar(.18);
  row.stamp = root.children[0];
}

export function registerCameraBlocker(town, root, doors) {
  const st = stateFor(town);
  const existing = st.byRoot.get(root);
  if (existing) {
    updateBounds(existing);
    return root;
  }
  const row = {
    root, spans: [], box: new THREE.Box3(), stamp: null, hit: false, held: 0,
    phase: 0, stage: 'solid', materials: new Map(), changed: [],
    houses: doors?.map(marker => st.objects.find(owner => coversDoor(owner, marker))).filter(Boolean),
  };
  st.byRoot.set(root, row);
  st.objects.push(row);
  updateBounds(row);
  return root;
}

function findOwner(st, mesh) {
  for (let node = mesh; node; node = node.parent) {
    const owner = st.byRoot.get(node);
    if (owner) return owner;
  }
  return null;
}

export function recordBlockerChunk(town, mesh, sources) {
  const st = states.get(town);
  if (!st) return;
  const chunk = { mesh, spans: [], base: mesh.material, original: mesh.geometry.groups };
  const parts = [];
  let start = 0;
  for (const [source] of sources) {
    const owner = findOwner(st, source);
    const count = source.geometry.index?.count ?? source.geometry.attributes.position.count;
    // 合并前的局部范围比整街包围盒小得多。只保留范围，不让旧几何体常驻。
    const box = source.geometry.boundingBox.clone().applyMatrix4(source.matrixWorld);
    parts.push({ owner, box, start, count });
    const last = chunk.spans.at(-1);
    if (last && last.owner === owner) last.count += count;
    else {
      const span = { owner, chunk, start, count };
      chunk.spans.push(span);
      if (owner) owner.spans.push(span);
    }
    start += count;
  }
  surfaces.set(mesh, parts);
  if (chunk.spans.some(span => span.owner && span.owner.stage !== 'solid')) st.dirty.add(chunk);
}

function materialFor(row, original) {
  let copy = row.materials.get(original);
  if (copy) return copy;
  // 季节树叶和窗灯共用原材质，过渡时才借用独立副本，永不写回原色、原透明度。
  copy = original.clone();
  copy.userData.cameraSolid = !original.transparent;
  copy.transparent = true;
  copy.depthWrite = false;
  copy.onBeforeCompile = original.onBeforeCompile;
  copy.customProgramCacheKey = original.customProgramCacheKey;
  row.materials.set(original, copy);
  return copy;
}

function updateChunk(st, chunk) {
  const { mesh, spans, base } = chunk;
  if (!spans.some(s => s.owner && s.owner.stage !== 'solid')) {
    mesh.material = base;
    mesh.geometry.groups = chunk.original;
    return;
  }
  const groups = [], materials = [base, st.hidden];
  for (const { owner, start, count } of spans) {
    let index = 0;
    if (owner?.stage === 'hidden') index = 1;
    if (owner?.stage === 'fade') index = materials.push(materialFor(owner, base)) - 1;
    const previous = groups.at(-1);
    if (previous?.materialIndex === index) previous.count += count;
    else groups.push({ start, count, materialIndex: index });
  }
  mesh.material = materials;
  mesh.geometry.groups = groups;
}

function changeStage(st, row, stage) {
  if (row.stage === stage) return;
  if (row.stage === 'hidden') row.root.visible = true;
  for (const { mesh, material, copy } of row.changed) if (mesh.material === copy) mesh.material = material;
  row.changed.length = 0;
  row.stage = stage;
  for (const span of row.spans) st.dirty.add(span.chunk);
  if (stage === 'hidden') { row.root.visible = false; return; }
  if (stage === 'fade') {
    row.root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.material || Array.isArray(mesh.material)) return;
      const material = mesh.material, copy = materialFor(row, material);
      row.changed.push({ mesh, material, copy });
      mesh.material = copy;
    });
    return;
  }
  for (const copy of row.materials.values()) copy.dispose();
  row.materials.clear();
  st.active.delete(row);
}

function intersect(mesh, start, count, probe = ray) {
  const geo = mesh.geometry, range = geo.drawRange;
  const from = range.start, length = range.count;
  // 整块射线会命中邻居。这里临时限定原屋占用的顶点段，命中后立即还原。
  try {
    if (count) geo.setDrawRange(start, count);
    mesh.raycast(probe, hits);
    return !!hits.length;
  } finally {
    hits.length = 0;
    if (count) geo.setDrawRange(from, length);
  }
}

function hitObject(node, root) {
  if (node !== root && !node.visible) return false;
  if (node.isMesh && !node.isInstancedMesh && node.material && !Array.isArray(node.material)
    && (!node.material.transparent || node.material.userData?.cameraSolid) && intersect(node)) return true;
  for (const child of node.children) if (hitObject(child, root)) return true;
  return false;
}

function crossesBox(probe, box) {
  if (!probe.ray.intersectBox(box, hitPoint)) return false;
  return box.containsPoint(probe.ray.origin) || probe.ray.origin.distanceToSquared(hitPoint) <= probe.far * probe.far;
}

export function intersectsOpaqueChunk(mesh, probe) {
  const parts = surfaces.get(mesh);
  if (!parts) return null;
  for (const { owner, box, start, count } of parts) {
    if (owner && owner.phase >= .5) continue;
    if (crossesBox(probe, box) && intersect(mesh, start, count, probe)) return true;
  }
  return false;
}

function testBlocker(row, st) {
  if (!crossesBox(ray, row.box)) return false;
  st.tests++;
  for (const { chunk, start, count } of row.spans) {
    if (intersect(chunk.mesh, start, count)) return true;
  }
  return hitObject(row.root, row.root);
}

function inScene(root, scene) {
  let parent = root.parent;
  while (parent && parent !== scene && parent.visible) parent = parent.parent;
  return parent === scene;
}

function probe(town, st) {
  st.camera.copy(town.camera.position);
  st.pos.copy(town.pos);
  st.elapsed = 0;
  st.probes++;
  st.tests = 0;
  for (const row of st.objects) row.hit = false;
  const dx = st.camera.x - st.pos.x, dz = st.camera.z - st.pos.z;
  const scale = 1 / Math.max(.001, Math.hypot(dx, dz));
  for (const [y, offset] of SAMPLES) {
    to.copy(st.pos).sub(st.camera); to.y += y;
    to.x += offset * dz * scale;
    to.z -= offset * dx * scale;
    ray.far = to.length() - .28;
    ray.near = .12;
    if (ray.far < ray.near) continue;
    ray.set(st.camera, to.normalize());
    for (const row of st.objects) {
      if (row.hit || (!row.root.visible && row.stage !== 'hidden') || !inScene(row.root, town.scene)) continue;
      // 先有民宅再有展台。民宅被切开时只带走自家门前的小景和相连的一段串灯。
      if (!row.houses?.some(house => house.hit) && !testBlocker(row, st)) continue;
      row.hit = true;
      st.active.add(row);
    }
  }
}

function currentHouse(town, st) {
  const house = town.zone === 'home' ? town.houseHolder : town.townHouseHolder;
  if (!house?.children.length) return;
  const row = st.byRoot.get(house);
  if (!row) {
    registerCameraBlocker(town, house);
    const door = town.zone === 'home' ? 'yardDoor' : 'home';
    st.byRoot.get(house).door = town.inter?.find(it => it.id === door)?.marker;
    return;
  }
  if (row.stamp === house.children[0]) return;
  updateBounds(row);
}

export function updateCameraOcclusion(town, dt, snap = false, reduceMotion = false) {
  const st = states.get(town);
  if (!st) return false;
  const player = town.player?.root;
  const enabled = town.camMode === 'play' && (town.zone === 'town' || town.zone === 'home')
    && !town.cine && !town.photoOn && player?.visible && player.parent;
  if (!enabled) {
    st.camera.x = Infinity;
    if (!st.active.size) return false;
  } else {
    currentHouse(town, st);
    st.elapsed += dt;
    const moved = st.camera.distanceToSquared(town.camera.position) > .001 || st.pos.distanceToSquared(town.pos) > .001;
    if (snap || !Number.isFinite(st.camera.x) || st.elapsed >= (moved ? .048 : .33)) probe(town, st);
  }
  const instant = !enabled || snap || reduceMotion;
  let snowChanged = false;
  for (const row of st.active) {
    row.held = row.hit ? .085 : Math.max(0, row.held - dt);
    const want = enabled && (row.hit || !instant && row.held > 0) ? 1 : 0;
    const step = Math.min(1, dt / FADE_SECONDS);
    row.phase = instant ? want : THREE.MathUtils.clamp(row.phase + (want ? step : -step), 0, 1);
    const stage = row.phase === 0 ? 'solid' : row.phase === 1 ? 'hidden' : 'fade';
    if ((row.stage === 'hidden') !== (stage === 'hidden')) snowChanged = true;
    changeStage(st, row, stage);
  }
  // 屋面积雪是单独的实例批次。只在屋顶或树真正消失、重现时更新，避免雪片悬空。
  if (snowChanged && town.seasons?.current === 'winter') town.seasons.rebuildSnow();
  for (const chunk of st.dirty) updateChunk(st, chunk);
  st.dirty.clear();
  for (const row of st.active) {
    if (row.stage !== 'fade') continue;
    const alpha = (1 - row.phase) ** 2;
    for (const [material, copy] of row.materials) copy.opacity = material.opacity * alpha;
  }
  st.masked = st.active.size;
  return st.masked > 0;
}

// 接触影复用约二十秒，烘焙时始终看完整场景，不能把跟拍临时裁切写进影子。
export function withUncutScene(town, bake) {
  const active = states.get(town)?.active;
  if (!active?.size) return bake();
  // 合批会采样逐帧动画，期间可能嵌套触发接触影重拍。只恢复本层确实修改过的根节点。
  const meshes = new Map(), revealed = [];
  for (const row of active) {
    if (row.stage === 'hidden' && !row.root.visible) {
      row.root.visible = true;
      revealed.push(row.root);
    }
    for (const { mesh, material } of row.changed) {
      meshes.set(mesh, mesh.material);
      mesh.material = material;
    }
    for (const { chunk } of row.spans) {
      if (meshes.has(chunk.mesh)) continue;
      meshes.set(chunk.mesh, chunk.mesh.material);
      chunk.mesh.material = chunk.base;
    }
  }
  try {
    return bake();
  } finally {
    for (const [mesh, material] of meshes) mesh.material = material;
    for (const root of revealed) root.visible = false;
  }
}

export function hidesDoorMarker(town, marker) {
  const active = states.get(town)?.active;
  if (!active?.size) return false;
  for (const row of active) if (row.phase >= .5 && coversDoor(row, marker)) return true;
  return false;
}

export function cameraOcclusionStats(town) {
  const state = states.get(town);
  if (!state) return { masked: 0, objects: 0, probes: 0, tests: 0, materials: 0 };
  let materials = 0;
  for (const row of state.active) materials += row.materials.size;
  return { masked: state.masked, objects: state.objects.length, probes: state.probes, tests: state.tests, materials };
}
