// 标题/游玩/装修镜头、建造楼层可见性及后处理；仅显式读写同一个 Town。
// town 参数是原 Town 实例；兼容入口和逐帧顺序见 ../town.js。
import { THREE } from '../../core/kit.js';
import { app } from '../../core/app.js';
import { bus } from '../../core/state.js';
import { DECO } from '../../data.js';
import { damp } from '../../core/util.js';
import { YARD_LEVEL_HEIGHT, isBuildRoof, yardLevel, yardFootprint } from '../yard-building.js';
import { BUILD_LOT } from '../build-constants.js';
import { updateCameraOcclusion, intersectsOpaqueChunk } from './occlusion.js';

// 模块私有二阶阻尼与转向预判状态表（WeakMap 避免污染 Town 实例枚举键）
const CAM_STATE = new WeakMap();
const REDUCED_MOTION = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

function getCamState(town) {
  let st = CAM_STATE.get(town);
  if (!st) {
    st = {
      prevX: town.pos?.x ?? 0,
      prevY: town.pos?.y ?? 0,
      prevZ: town.pos?.z ?? 0,
      vx: 0,
      vz: 0,
      leadX: 0,
      leadZ: 0,
      velX: 0,
      velY: 0,
      velZ: 0,
      velYaw: 0,
      velPitch: 0,
      velDist: 0,
      moveBlend: 0,
      sunSynced: false,
      sunHadShadow: false,
      sunX: 0,
      sunZ: 0,
      sunOffX: 0,
      sunOffY: 0,
      sunOffZ: 0,
      sunElapsed: 0,
    };
    CAM_STATE.set(town, st);
  }
  return st;
}

function resetCamMomentum(st, pos) {
  st.prevX = pos?.x ?? 0;
  st.prevY = pos?.y ?? 0;
  st.prevZ = pos?.z ?? 0;
  st.vx = 0;
  st.vz = 0;
  st.leadX = 0;
  st.leadZ = 0;
  st.velX = 0;
  st.velY = 0;
  st.velZ = 0;
  st.velYaw = 0;
  st.velPitch = 0;
  st.velDist = 0;
  st.moveBlend = 0;
}

// 阴影相机跟随镜头时按阴影贴图纹素对齐：平移量取整到纹素，静止物体的阴影边缘不再随走动游移闪烁。
const SHADOW_AXIS_X = new THREE.Vector3(), SHADOW_AXIS_Y = new THREE.Vector3(), SHADOW_AXIS_Z = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

function placeSunTexelAligned(town, st, x, z, dt, snapping) {
  const sun = town.sun, cam = sun?.shadow?.camera, off = town.sunOff;
  if (!sun || !cam || !off) return;
  const sm = app.renderer?.shadowMap;
  const shadowEnabled = sm ? sm.enabled !== false : true;
  const autoUpdate = sm ? sm.autoUpdate !== false : true;
  const synced = st.sunSynced && st.sunHadShadow === shadowEnabled && !snapping;
  const moveDist = Math.hypot(x - st.sunX, z - st.sunZ);
  const offDelta = Math.abs(off.x - st.sunOffX) + Math.abs(off.y - st.sunOffY) + Math.abs(off.z - st.sunOffZ);

  if (!shadowEnabled) {
    // 阴影关闭时无需纹素网格对齐，仅在明显移动或太阳转向时维持光照方向。
    if (synced && moveDist < 0.5 && offDelta < 0.015) return;
    sun.target.position.set(x, 0, z);
    sun.position.set(x + off.x, off.y, z + off.z);
    st.sunSynced = true;
    st.sunHadShadow = false;
    st.sunX = x; st.sunZ = z;
    st.sunOffX = off.x; st.sunOffY = off.y; st.sunOffZ = off.z;
    st.sunElapsed = 0;
    return;
  }

  const texel = (cam.right - cam.left) / Math.max(1, sun.shadow.mapSize.width);
  if (!autoUpdate) {
    st.sunElapsed += dt;
    // 静止或微小阻尼抖动时跳过重算，避免无意义的矩阵重写与纹素边界跳变。
    if (synced && moveDist < texel * 0.35 && offDelta < 0.005) return;
    // 配合 app.js shadowHz 节流：仅在即将刷新阴影贴图或角色产生大位移时对齐太阳。
    const period = 1 / Math.max(1, Number(app.perf?.shadowHz) || 20);
    const dueForShadow = !!sm?.needsUpdate || (app.shadowElapsed || 0) + dt >= period - 0.004 || st.sunElapsed >= period;
    if (synced && !dueForShadow && moveDist < 0.35 && offDelta < 0.02) return;
  } else if (synced && moveDist < 1e-4 && offDelta < 1e-4) {
    return;
  }

  SHADOW_AXIS_Z.copy(off).normalize();
  SHADOW_AXIS_X.crossVectors(WORLD_UP, SHADOW_AXIS_Z).normalize();
  SHADOW_AXIS_Y.crossVectors(SHADOW_AXIS_Z, SHADOW_AXIS_X);
  const u = x * SHADOW_AXIS_X.x + z * SHADOW_AXIS_X.z, v = x * SHADOW_AXIS_Y.x + z * SHADOW_AXIS_Y.z;
  const du = Math.round(u / texel) * texel - u, dv = Math.round(v / texel) * texel - v;
  const tx = x + SHADOW_AXIS_X.x * du + SHADOW_AXIS_Y.x * dv;
  const ty = SHADOW_AXIS_X.y * du + SHADOW_AXIS_Y.y * dv;
  const tz = z + SHADOW_AXIS_X.z * du + SHADOW_AXIS_Y.z * dv;
  sun.target.position.set(tx, ty, tz);
  sun.position.set(tx + off.x, ty + off.y, tz + off.z);
  st.sunSynced = true;
  st.sunHadShadow = true;
  st.sunX = x; st.sunZ = z;
  st.sunOffX = off.x; st.sunOffY = off.y; st.sunOffZ = off.z;
  st.sunElapsed = 0;
}

// 主角被建筑/树木挡住时显示柔和描边剪影：剪影网格先于主角绘制且只在环境深度之前（GreaterDepth）着色，
// 主角自身部件互相遮挡不会触发；仅在视线确实被不透明障碍遮挡时激活，开阔地跳过整组剪影提交。
const XRAY = new WeakMap();
const NO_RAYCAST = () => {};
const XRAY_ORDER = 1, PLAYER_ORDER = 2;
const XRAY_RAYCASTER = new THREE.Raycaster();
const XRAY_ORIGIN = new THREE.Vector3();
const XRAY_TARGET = new THREE.Vector3();
const XRAY_DIR = new THREE.Vector3();
const XRAY_ROOT_BOX = new THREE.Box3();
const XRAY_ROOT_BOUNDS = new WeakMap();
const XRAY_SKIP_SET = new Set();
const XRAY_CANDIDATES = [];
const XRAY_HITS = [];
let xrayCount = 0;
const countMesh = (o) => { if (o.isMesh) xrayCount++; };

function makeXrayMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color('#8a5969') }, strength: { value: 0 } },
    // 沿视线把剪影前移 0.35 米：只有真正挡在前面的物体才触发，脚底贴地与草丛不会出现剪影碎片。
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        mv.xyz *= max(0.0, 1.0 - 0.35 / max(length(mv.xyz), 0.001)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying vec3 vN; varying vec3 vV;
      void main(){ float rim = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(color, strength * (0.15 + 0.36 * rim));
        #include <colorspace_fragment>
      }`,
    depthFunc: THREE.GreaterDepth, depthWrite: false, transparent: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}

function rebuildXray(st, root) {
  for (const p of st.pairs) st.group.remove(p.sil);
  st.pairs.length = 0;
  root.traverse((src) => {
    if (!src.isMesh || src.isInstancedMesh || src.name === 'character-contact-blob') return;
    const m = src.material;
    if (Array.isArray(m) || m.transparent) return;
    if (!src.geometry.boundingSphere) src.geometry.computeBoundingSphere();
    if (src.geometry.boundingSphere.radius < 0.05) return;
    src.renderOrder = PLAYER_ORDER;
    const sil = new THREE.Mesh(src.geometry, st.material);
    sil.matrixAutoUpdate = false; sil.matrixWorldAutoUpdate = false;
    sil.castShadow = sil.receiveShadow = false; sil.frustumCulled = false;
    sil.renderOrder = XRAY_ORDER; sil.raycast = NO_RAYCAST;
    st.group.add(sil); st.pairs.push({ src, sil });
  });
  xrayCount = 0; root.traverse(countMesh); st.count = xrayCount;
}

function worldVisible(o, root) {
  for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === root) return true; }
  return false;
}

function isOpaqueOccluderMaterial(m) {
  if (!m) return false;
  if (!Array.isArray(m)) return !m.transparent && (m.opacity === undefined || m.opacity >= 0.95) && m.side !== THREE.BackSide;
  for (let i = 0; i < m.length; i++) {
    const sub = m[i];
    if (sub && !sub.transparent && (sub.opacity === undefined || sub.opacity >= 0.95) && sub.side !== THREE.BackSide) return true;
  }
  return false;
}

function getOccluderRootBounds(obj) {
  let b = XRAY_ROOT_BOUNDS.get(obj);
  const ch = obj.children;
  const count = ch.length;
  const first = count > 0 ? ch[0] : null;
  const p = obj.position, r = obj.rotation, s = obj.scale;
  if (
    b &&
    b.px === p.x && b.py === p.y && b.pz === p.z &&
    b.sx === s.x && b.sy === s.y && b.sz === s.z &&
    Math.abs(b.rx - r.x) < 0.05 && Math.abs(b.ry - r.y) < 0.05 && Math.abs(b.rz - r.z) < 0.05 &&
    b.count === count && b.first === first
  ) {
    return b;
  }
  obj.updateMatrixWorld(true);
  XRAY_ROOT_BOX.setFromObject(obj);
  if (XRAY_ROOT_BOX.isEmpty()) return null;
  if (!b) {
    b = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0, px: 0, py: 0, pz: 0, sx: 1, sy: 1, sz: 1, rx: 0, ry: 0, rz: 0, count: 0, first: null };
    XRAY_ROOT_BOUNDS.set(obj, b);
  }
  // 水平留 0.2m 安全余量以包住微风摆动的树冠和风车叶片，避免每次摇晃都重算世界包围盒。
  b.minX = XRAY_ROOT_BOX.min.x - 0.2; b.maxX = XRAY_ROOT_BOX.max.x + 0.2;
  b.minY = XRAY_ROOT_BOX.min.y - 0.05; b.maxY = XRAY_ROOT_BOX.max.y + 0.05;
  b.minZ = XRAY_ROOT_BOX.min.z - 0.2; b.maxZ = XRAY_ROOT_BOX.max.z + 0.2;
  b.px = p.x; b.py = p.y; b.pz = p.z;
  b.sx = s.x; b.sy = s.y; b.sz = s.z;
  b.rx = r.x; b.ry = r.y; b.rz = r.z;
  b.count = count; b.first = first;
  return b;
}

function collectXrayCandidates(town, root, segMinX, segMaxX, segMinY, segMaxY, segMinZ, segMaxZ) {
  XRAY_CANDIDATES.length = 0;
  XRAY_SKIP_SET.clear();
  XRAY_SKIP_SET.add(root);
  if (town.momo?.root) XRAY_SKIP_SET.add(town.momo.root);
  if (town.ring) XRAY_SKIP_SET.add(town.ring);
  if (town.balloon) XRAY_SKIP_SET.add(town.balloon);
  if (town.boat) XRAY_SKIP_SET.add(town.boat);
  if (town.npcs) for (let i = 0; i < town.npcs.length; i++) if (town.npcs[i].ch?.root) XRAY_SKIP_SET.add(town.npcs[i].ch.root);
  if (town.markers) for (let i = 0; i < town.markers.length; i++) XRAY_SKIP_SET.add(town.markers[i]);
  if (town.bflies) for (let i = 0; i < town.bflies.length; i++) if (town.bflies[i].g) XRAY_SKIP_SET.add(town.bflies[i].g);

  const roots = town.scene.children;
  for (let i = 0; i < roots.length; i++) {
    const obj = roots[i];
    if (!obj.visible || obj.isLight || obj.isPoints || obj.isLine || obj.isInstancedMesh) continue;
    if (obj.userData?.renderGlobal || XRAY_SKIP_SET.has(obj)) continue;
    const kind = obj.userData?.kind;
    if (kind === 'homestead-animal' || kind === 'homestead-dish') continue;
    if (obj.children[0]?.name === 'character-contact-blob') continue;
    const b = getOccluderRootBounds(obj);
    if (!b) continue;
    if (b.maxY <= segMinY || b.minY >= segMaxY || b.maxX <= segMinX || b.minX >= segMaxX || b.maxZ <= segMinZ || b.minZ >= segMaxZ) continue;
    XRAY_CANDIDATES.push(obj);
  }
  XRAY_SKIP_SET.clear();
}

function hitsOpaqueOccluder(node) {
  if (!node.visible || node.isInstancedMesh) return false;
  const kind = node.userData?.kind;
  if (node.userData?.renderGlobal || kind === 'homestead-animal' || kind === 'homestead-dish') return false;
  if (node.isMesh && node.geometry && node.name !== 'character-contact-blob' && isOpaqueOccluderMaterial(node.material)) {
    if (node.userData.chunkMerged) {
      const hit = intersectsOpaqueChunk(node, XRAY_RAYCASTER);
      if (hit !== null) return hit;
    }
    XRAY_HITS.length = 0;
    XRAY_RAYCASTER.intersectObject(node, false, XRAY_HITS);
    if (XRAY_HITS.length > 0) {
      XRAY_HITS.length = 0;
      return true;
    }
  }
  const ch = node.children;
  for (let i = 0; i < ch.length; i++) {
    if (hitsOpaqueOccluder(ch[i])) return true;
  }
  return false;
}

function testRayOccluded(tx, ty, tz) {
  XRAY_TARGET.set(tx, ty, tz);
  XRAY_DIR.subVectors(XRAY_TARGET, XRAY_ORIGIN);
  const dist = XRAY_DIR.length();
  if (dist <= 0.45) return false;
  XRAY_DIR.divideScalar(dist);
  XRAY_RAYCASTER.set(XRAY_ORIGIN, XRAY_DIR);
  XRAY_RAYCASTER.near = 0.2;
  // 与剪影着色器前移 0.35m 一致：终止在主角身前，避免背靠墙壁时穿透角色误判。
  XRAY_RAYCASTER.far = dist - 0.35;
  for (let i = 0; i < XRAY_CANDIDATES.length; i++) {
    if (hitsOpaqueOccluder(XRAY_CANDIDATES[i])) return true;
  }
  return false;
}

function probePlayerOccluded(town, root) {
  XRAY_ORIGIN.copy(town.camera.position);
  const px = town.pos.x, py = town.pos.y, pz = town.pos.z;
  const chestY = py + 1.0, headY = py + 1.45;
  const dx = px - XRAY_ORIGIN.x, dz = pz - XRAY_ORIGIN.z;
  const dyChest = chestY - XRAY_ORIGIN.y, dyHead = headY - XRAY_ORIGIN.y;
  const dChest = Math.hypot(dx, dyChest, dz), dHead = Math.hypot(dx, dyHead, dz);
  if (dChest <= 0.45 && dHead <= 0.45) return false;

  const kChest = dChest > 0.45 ? (dChest - 0.35) / dChest : 0;
  const kHead = dHead > 0.45 ? (dHead - 0.35) / dHead : 0;
  const maxK = Math.max(kChest, kHead);
  const endX = XRAY_ORIGIN.x + dx * maxK, endZ = XRAY_ORIGIN.z + dz * maxK;
  const endChestY = XRAY_ORIGIN.y + dyChest * kChest, endHeadY = XRAY_ORIGIN.y + dyHead * kHead;
  const segMinX = Math.min(XRAY_ORIGIN.x, endX) - 0.1, segMaxX = Math.max(XRAY_ORIGIN.x, endX) + 0.1;
  const segMinZ = Math.min(XRAY_ORIGIN.z, endZ) - 0.1, segMaxZ = Math.max(XRAY_ORIGIN.z, endZ) + 0.1;
  const segMinY = Math.min(XRAY_ORIGIN.y, endChestY, endHeadY) - 0.1;
  const segMaxY = Math.max(XRAY_ORIGIN.y, endChestY, endHeadY) + 0.1;

  collectXrayCandidates(town, root, segMinX, segMaxX, segMinY, segMaxY, segMinZ, segMaxZ);
  if (!XRAY_CANDIDATES.length) return false;
  const occluded = testRayOccluded(px, chestY, pz) || testRayOccluded(px, headY, pz);
  XRAY_CANDIDATES.length = 0;
  return occluded;
}

function updatePlayerXray(town, dt, snapping, cutaway) {
  const root = town.player?.root;
  let st = XRAY.get(town);
  const allowed = town.camMode === 'play' && !town.photoOn && !town.cine && root?.visible && root.parent;
  if (cutaway || !allowed) {
    if (st) {
      st.group.visible = false;
      st.material.uniforms.strength.value = 0;
      st.lastCamX = NaN;
    }
    return;
  }
  if (!st) {
    const group = new THREE.Group();
    group.name = 'player-xray'; group.userData.noMerge = true; group.userData.renderGlobal = true;
    st = {
      group, material: makeXrayMaterial(), pairs: [], count: -1,
      occluded: false, occTicks: 0, occAge: 99,
      lastCamX: NaN, lastCamY: NaN, lastCamZ: NaN,
      lastPosX: NaN, lastPosY: NaN, lastPosZ: NaN,
    };
    town.scene.add(group); XRAY.set(town, st);
  }
  const cp = town.camera.position, pp = town.pos;
  const moved = ((cp.x - st.lastCamX) ** 2 + (cp.y - st.lastCamY) ** 2 + (cp.z - st.lastCamZ) ** 2 > 0.0025) ||
    ((pp.x - st.lastPosX) ** 2 + (pp.y - st.lastPosY) ** 2 + (pp.z - st.lastPosZ) ** 2 > 0.0025);
  st.occTicks++;
  st.occAge += dt;
  if (snapping || Number.isNaN(st.lastCamX) || (moved && st.occTicks >= 4) || st.occAge >= 0.25) {
    st.occTicks = 0; st.occAge = 0;
    st.lastCamX = cp.x; st.lastCamY = cp.y; st.lastCamZ = cp.z;
    st.lastPosX = pp.x; st.lastPosY = pp.y; st.lastPosZ = pp.z;
    st.occluded = probePlayerOccluded(town, root);
  }

  const want = st.occluded ? 1 : 0;
  const u = st.material.uniforms.strength;
  if (snapping && want === 0) u.value = 0;
  else u.value += (want - u.value) * (1 - Math.exp(-8 * Math.min(dt || 0, 0.1)));
  if (want === 0 && u.value < 0.01) u.value = 0;
  st.group.visible = u.value > 0;
  if (!st.group.visible) return;
  xrayCount = 0; root.traverse(countMesh);
  let stale = xrayCount !== st.count;
  for (let i = 0; !stale && i < st.pairs.length; i++) {
    let p = st.pairs[i].src;
    while (p && p !== root) p = p.parent;
    if (!p) stale = true; // 换装后旧网格已脱离角色
  }
  if (stale) rebuildXray(st, root);
  root.updateMatrixWorld(true);
  for (let i = 0; i < st.pairs.length; i++) {
    const { src, sil } = st.pairs[i];
    sil.visible = worldVisible(src, root);
    if (!sil.visible) continue;
    sil.geometry = src.geometry;
    sil.matrixWorld.copy(src.matrixWorld);
  }
}

function stepCriticallyDamped(r, g, st, key, velKey, omega, dt) {
  const cur = r[key];
  const target = g[key];
  const vel = st[velKey];
  const delta = cur - target;
  const odt = omega * dt;
  const exp = 1 / (1 + odt + 0.48 * odt * odt + 0.235 * odt * odt * odt);
  const change = (vel + omega * delta) * dt;
  st[velKey] = (vel - omega * change) * exp;
  r[key] = target + (delta + change) * exp;
}

function updatePlayLeadOffset(town, st, dt) {
  const px = town.pos.x, py = town.pos.y, pz = town.pos.z;
  const stepDist = Math.hypot(px - st.prevX, pz - st.prevZ);
  if (dt <= 0 || stepDist > 3.5) {
    resetCamMomentum(st, town.pos);
    return;
  }
  const invDt = 1 / Math.max(dt, 1e-4);
  const rawVx = (px - st.prevX) * invDt;
  const rawVz = (pz - st.prevZ) * invDt;
  st.prevX = px;
  st.prevY = py;
  st.prevZ = pz;
  const velFilter = 1 - Math.exp(-11 * dt);
  st.vx += (rawVx - st.vx) * velFilter;
  st.vz += (rawVz - st.vz) * velFilter;
  const speed = Math.hypot(st.vx, st.vz);
  const targetMove = speed > 0.14 ? Math.min(1, speed / 4.2) : 0;
  const moveRate = targetMove > st.moveBlend ? 6.5 : 4.8;
  st.moveBlend += (targetMove - st.moveBlend) * (1 - Math.exp(-moveRate * dt));
  // 转向预判微偏移：顺着移动方向轻柔前探，停步时丝滑归零
  const leadMag = speed > 0.1 ? Math.min(0.32, speed * 0.064) / speed : 0;
  const targetLeadX = st.vx * leadMag;
  const targetLeadZ = st.vz * leadMag;
  const leadBlend = 1 - Math.exp(-(speed > 0.15 ? 5.6 : 7.8) * dt);
  st.leadX += (targetLeadX - st.leadX) * leadBlend;
  st.leadZ += (targetLeadZ - st.leadZ) * leadBlend;
}

export function resetCam(town) {
  town.camYaw = 0;
  town.camPitch = 0;
  town.zoom = 28;
  const st = CAM_STATE.get(town);
  if (st) {
    st.velYaw = 0;
    st.velPitch = 0;
    st.velDist = 0;
  }
}

export function updateBuildRoofView(town) {
  const decor = town.decors?.build;
  if (!decor) return;
  const level = Math.floor((town.pos.y + .2) / YARD_LEVEL_HEIGHT);
  const x = town.pos.x - BUILD_LOT.x0, z = town.pos.z - BUILD_LOT.z0;
  const inBuild = town.zone === 'build', isRoof = isBuildRoof;
  let roofCovered = false, covered = false, onStairs = false;
  if (inBuild && !decor.active) for (const e of decor.structures) {
    if (!isRoof(e.id) && e.id !== 'yard_slab' && e.id !== 'yard_stairs') continue;
    const f = yardFootprint(e, DECO);
    if (x < f.x0 || x >= f.x1 || z < f.z0 || z >= f.z1) continue;
    const base = yardLevel(e) * YARD_LEVEL_HEIGHT;
    if (e.id === 'yard_stairs') {
      // Keep the cutaway while crossing an open stairwell. Walking underneath
      // an upstairs stair does not count as climbing that stair.
      if (town.pos.y > base + .01 && town.pos.y <= base + YARD_LEVEL_HEIGHT + .25) onStairs = true;
    } else if (yardLevel(e) > level) {
      covered = true;
      if (isRoof(e.id)) roofCovered = true;
    }
  }
  // Photography keeps its existing roof-only view; first-person/selfie and
  // fixed-tripod shots must not unexpectedly lose the upper building facade.
  const cutaway = inBuild && !town.photoOn && (decor.active || covered || onStairs);
  const cutLevel = decor.active ? decor.buildLevel : level;
  town.buildCutawayLevel = cutaway ? cutLevel : null;
  let changed = false;
  for (const rec of decor.entries) {
    const roofHidden = isRoof(rec.e.id) && inBuild && (decor.active ? town.buildRoofsHidden : roofCovered && yardLevel(rec.e) > level);
    // In the editor the explicit roof button takes priority over sectioning:
    // "show roofs" must still reveal the facade even while editing floor one.
    const aboveCut = cutaway && yardLevel(rec.e) > cutLevel && !(decor.active && isRoof(rec.e.id));
    const dragging = decor.furnitureDrag?.active && decor.furnitureDrag.rec === rec;
    const visible = !roofHidden && !aboveCut && !dragging;
    if (rec.obj.visible !== visible) { rec.obj.visible = visible; changed = true; }
  }
  if (changed) town.renderOptimizer?.invalidateDecor();
}

export function updateCamera(town, dt, time) {
  // 镜头：二阶平滑阻尼 + 移动转向预判微偏移 + 轻柔呼吸感
  const g = town.goal, r = town.rig;
  const st = getCamState(town);
  const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
  const snapping = Boolean(town.camSnap) || safeDt === 0;
  if (town.camMode === 'title') {
    resetCamMomentum(st, town.pos);
    g.y = 0;
    // 将广场留在右侧，左边给开场手账留出稳定的负空间。
    g.x = -4; g.z = .9; g.dist = 48; g.pitch = .55;
    g.yaw = .47 + (REDUCED_MOTION?.matches ? 0 : Math.sin(time * .12) * .09);
  } else if (town.camMode === 'decor') {
    resetCamMomentum(st, town.pos);
    g.y = town.decor.buildLevel * YARD_LEVEL_HEIGHT;
    const dl = town.decor.lot;
    g.x = dl.x0 + dl.cols / 2 + town.decor.pan.x;
    g.z = dl.z0 + dl.rows / 2 + town.decor.cfg.dz + town.decor.pan.z;
    g.dist = town.decor.zoom;
    g.pitch = town.decor.viewPitch ?? 1.0;
    g.yaw = town.decor.viewYaw ?? 0.25;
  } else {
    if (snapping) resetCamMomentum(st, town.pos);
    else updatePlayLeadOffset(town, st, safeDt);
    g.y = town.pos.y;
    g.x = town.pos.x + st.leadX;
    g.z = town.pos.z + st.leadZ;
    g.dist = town.zoom;
    g.pitch = 0.74 + town.camPitch;
    g.yaw = 0.52 + town.camYaw;
  }
  town.camSnap = false;
  if (snapping) {
    r.x = g.x; r.y = g.y; r.z = g.z;
    r.yaw = g.yaw; r.pitch = g.pitch; r.dist = g.dist;
  } else {
    const isPlay = town.camMode === 'play';
    const posOmega = isPlay ? 6.4 : 3.2;
    const rotOmega = isPlay ? 7.6 : 3.4;
    stepCriticallyDamped(r, g, st, 'x', 'velX', posOmega, safeDt);
    stepCriticallyDamped(r, g, st, 'y', 'velY', isPlay ? 7.4 : 3.2, safeDt);
    stepCriticallyDamped(r, g, st, 'z', 'velZ', posOmega, safeDt);
    stepCriticallyDamped(r, g, st, 'yaw', 'velYaw', rotOmega, safeDt);
    stepCriticallyDamped(r, g, st, 'pitch', 'velPitch', rotOmega, safeDt);
    stepCriticallyDamped(r, g, st, 'dist', 'velDist', rotOmega, safeDt);
  }
  // 彩蛋：镜头真的钻到人物脚下、开始往上看时 —— 不可以，弹回去（这次拖动作废，松手再拖才继续）
  if (town.camMode === 'play' && !town.peekHold && r.pitch < -0.13) {
    town.peekHold = true;
    town.camPitch = -0.3;
    st.velPitch = 0;
    bus.emit('peek');
  }
  const cp = Math.cos(r.pitch), sp = Math.sin(r.pitch);
  // 静止时镜头保持绝对静止：亚像素“呼吸”位移会让全部静态边缘逐帧锯齿爬动（帧差可见）。
  const effDist = r.dist + (town.camMode === 'play' && !town.photoOn ? st.moveBlend * 0.16 : 0);
  const camY = Math.max(r.y + 0.35, 1 + r.y + sp * effDist);
  town.camera.position.set(r.x + Math.sin(r.yaw) * cp * effDist, camY, r.z + Math.cos(r.yaw) * cp * effDist);
  town.camera.lookAt(r.x, 1 + r.y, r.z);
  if (town.cine) town.cine(time, dt, town.camera);
  town.camera.updateMatrixWorld();
  placeSunTexelAligned(town, st, r.x, r.z, safeDt, snapping);
  const cutaway = updateCameraOcclusion(town, safeDt, snapping, REDUCED_MOTION?.matches);
  updatePlayerXray(town, safeDt, snapping, cutaway);
  town.sky.position.copy(town.camera.position);
  town.stars.position.copy(town.camera.position);
  town.waterU.time.value = time;
  town.waterU.cam.value.set(r.x, r.z);
  if (town.water) { town.water.position.x = r.x; town.water.position.z = r.z; }
}

export function updatePostProcessing(town, dt) {
  if (!app.finish?.uniforms) return;
  // 展台、剧场取景时玩家常在镜头后方，不能再把他的屏幕高度当成焦平面。
  if (town.cine?.fullFocus) {
    app.finish.uniforms.focus.value = .5;
    app.finish.uniforms.amount.value = 0;
    return;
  }
  // 航行显示的是船上的角色副本；岸上隐藏角色不能继续充当移轴焦点。
  const passenger = town.buildIslandPort?.travelFocus();
  if (passenger) town.camera.updateMatrixWorld(); // 切近景的第一帧也使用当前镜头。
  const sp2 = app.project(passenger || town.pos, town.camera);
  const focus = town.camMode === 'play' ? 1 - sp2.y / app.height : 0.5;
  app.finish.uniforms.focus.value = passenger ? Math.max(0, Math.min(1, focus)) : damp(app.finish.uniforms.focus.value, focus, 4, dt);
  // 拍照时关掉移轴模糊，整张画面都要清楚
  if (town.photoOn) app.finish.uniforms.amount.value = 0;
  else app.finish.uniforms.amount.value = damp(app.finish.uniforms.amount.value, town.camMode === 'decor' ? 1.2 : 3.2, 4, dt);
}
