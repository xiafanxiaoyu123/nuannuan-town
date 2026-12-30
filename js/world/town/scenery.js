// 小镇岛体、街区与固定景物的构建，以及静态合批；场景对象仍由 Town 持有。
// town 参数是原 Town 实例；兼容入口和逐帧顺序见 ../town.js。
import { THREE, mergeStatic, mergeStaticChunks, cbox, box, slab, mat, glow, rboxGeo } from '../../core/kit.js';
import * as P from '../../models/props.js';
import { bus } from '../../core/state.js';
import { STYLES, HOMES } from '../../data.js';
import { RESIDENTS as NPCS } from '../../live/people.js';
import { clamp, seeded } from '../../core/util.js';
import { inCoastSite } from '../../shared/coast-sites.js';
import { ISLAND, TOWN_HOUSE, PLAZA, inPostGarden, sdIsland } from './layout.js';
import { buildPaving } from './paving.js';
import { installWayfinding } from './wayfinding.js';
import { plantMeadows } from './gardens.js';
import { registerCameraBlocker, recordBlockerChunk, withUncutScene } from './occlusion.js';

const C = (h) => new THREE.Color(h);

// 植被 GPU 顶点风场配置：以世界实例位置 (modelMatrix * instanceMatrix)[3].xz 生成空间波纹相位，
// 仅在 #include <begin_vertex> 按高度权重偏移顶部顶点，彻底省去每帧 CPU 遍历 2000+ 实例与缓冲区上传。
const WIND_PROFILES = {
  tuft: `
    float nnPh = nnOrigin.x * 0.24 + nnOrigin.z * 0.19 + fract(nnOrigin.x * 3.17 + nnOrigin.z * 5.73) * 1.8;
    float nnBend = max(0.0, position.y);
    float nnGust = sin(uWindTime * 1.85 + nnPh) + sin(uWindTime * 3.2 - nnPh * 0.65) * 0.42;
    transformed.x += nnGust * 0.18 * nnBend;
    transformed.z += cos(uWindTime * 1.55 + nnPh * 0.9) * 0.11 * nnBend;`,
  flower: `
    float nnPh = nnOrigin.x * 0.26 + nnOrigin.z * 0.21 + fract(nnOrigin.x * 4.1 + nnOrigin.z * 2.9) * 2.1;
    float nnBend = max(0.0, position.y);
    float nnWave = sin(uWindTime * 2.1 + nnPh) + sin(uWindTime * 3.6 - nnPh * 0.5) * 0.38;
    transformed.x += nnWave * 0.24 * nnBend;
    transformed.z += cos(uWindTime * 1.75 + nnPh) * 0.16 * nnBend;`,
  reed: `
    float nnPh = nnOrigin.x * 0.31 + nnOrigin.z * 0.27;
    float nnBend = max(0.0, position.y + 0.28);
    float nnSwayX = (sin(uWindTime * 1.6 + nnPh) + sin(uWindTime * 2.9 - nnPh * 0.6) * 0.48) * 0.095;
    float nnSwayZ = cos(uWindTime * 1.35 + nnPh * 0.85) * 0.068;
    transformed.x += nnSwayX * nnBend;
    transformed.z += nnSwayZ * nnBend;`,
  head: `
    float nnPh = nnOrigin.x * 0.31 + nnOrigin.z * 0.27;
    float nnBend = 0.46 + max(0.0, position.y + 0.1);
    float nnSwayX = (sin(uWindTime * 1.6 + nnPh) + sin(uWindTime * 2.9 - nnPh * 0.6) * 0.48) * 0.095;
    float nnSwayZ = cos(uWindTime * 1.35 + nnPh * 0.85) * 0.068;
    transformed.x += nnSwayX * nnBend;
    transformed.z += nnSwayZ * nnBend;`,
  lily: `
    float nnPh = nnOrigin.x * 0.35 + nnOrigin.z * 0.4;
    transformed.y += sin(uWindTime * 1.4 + nnPh) * 0.016;
    transformed.x += sin(uWindTime * 0.85 + nnPh) * 0.025;
    transformed.z += cos(uWindTime * 0.75 + nnPh) * 0.025;`,
};

const GOD_RAY_SPECS = [
  [-18.5, 3.5, -15.5, 1.75, 7.4, -0.22, 0.16, 0.0],
  [-10.2, 3.3, -4.0, 1.45, 6.6, -0.2, 0.15, 1.1],
  [12.6, 3.4, -4.4, 1.5, 6.8, -0.21, 0.14, 2.3],
  [-13.2, 3.2, 12.6, 1.65, 6.8, -0.19, 0.17, 3.4],
  [15.8, 3.3, 11.6, 1.7, 7.0, -0.21, 0.15, 4.5],
  [27.2, 3.4, 7.8, 1.6, 6.9, -0.2, 0.16, 5.6],
];

function ensureWindUniform(town) {
  return town._windUniform || (town._windUniform = { value: 0 });
}

function attachWindMaterial(mesh, baseMat, windUniform, mode) {
  const snippet = WIND_PROFILES[mode];
  if (!mesh?.material || !snippet) return;
  // 若未经 registerGround 克隆，先克隆独立材质，避免污染 kit.js 的共享材质缓存
  if (baseMat && mesh.material === baseMat) mesh.material = baseMat.clone();
  const mt = mesh.material;
  mt.userData.customShader = true;
  mt.customProgramCacheKey = () => `nn-wind-${mode}`;
  mt.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    if (mode === 'flower') {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float nnPetal;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color.rgb, vColor.rgb, nnPetal);');
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 nnWorldOrigin = modelMatrix *
        #ifdef USE_INSTANCING
          instanceMatrix[3];
        #else
          vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        vec3 nnOrigin = nnWorldOrigin.xyz;
        ${snippet}`);
  };
}

export function buildIsland(town) {
  const sc = town.scene;
  const addStatic = (obj) => { obj.userData.staticScenery = true; sc.add(obj); return obj; };
  sc.add(town.seasons.registerGround(slab(ISLAND.w, ISLAND.d, ISLAND.r, 1, '#a5df8c', 0, -1.12, 0, { bevel: 0.12, cast: false })));
  addStatic(slab(ISLAND.w + 3.4, ISLAND.d + 3.4, ISLAND.r + 1.7, 0.6, '#fff0d4', 0, -1.32, 0, { bevel: 0.2, cast: false }));
  addStatic(slab(ISLAND.w + 9, ISLAND.d + 9, ISLAND.r + 4.5, 0.3, '#b9ecf2', 0, -1.3, 0, { bevel: 0.1, cast: false, receive: false }));
  // 手机与省电档共用轻量岸线。反光方向取自同一片天空，不增加反射相机。
  town.waterU = {
    time: { value: 0 }, colA: { value: C('#94e4df') }, colB: { value: C('#58b9d4') }, foam: { value: C('#ffffff') },
    horizon: { value: C('#dff3ff') }, cam: { value: new THREE.Vector2() }, ctr: { value: new THREE.Vector2() },
    lightDir: { value: new THREE.Vector2(0, 1) }, lightCol: { value: C('#ffe5b6') },
    swells: town.skyU?.hills ?? { value: null },
    hsz: { value: new THREE.Vector2(ISLAND.w / 2 - ISLAND.r, ISLAND.d / 2 - ISLAND.r) }, rad: { value: ISLAND.r },
    uLowDetail: { value: town.seasons?.isMobile ? 1.0 : 0.0 },
  };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.ShaderMaterial({
      uniforms: town.waterU, transparent: true,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
          uniform float time, rad, uLowDetail; uniform vec3 colA, colB, foam, horizon, lightCol; uniform vec2 cam, hsz, ctr, lightDir; varying vec3 vW;
          uniform sampler2D swells;
          float sdRR(vec2 p){ vec2 q = abs(p) - hsz; return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - rad; }
          vec3 glitter(vec3 col, float shore, float dist, float wave) {
            vec2 v = vW.xz - cameraPosition.xz;
            float span = max(length(v), .01);
            float align = dot(v,lightDir) / span;
            float lane = smoothstep(.94, 1., align);
            float openSea = smoothstep(.7,4.,shore) * (1. - smoothstep(70.,165.,dist));
            vec2 p = vW.xz - ctr;
            float swell = texture2D(swells, p * vec2(.00268,.022) + vec2(time * .0005,-time * .003)).a;
            float crest = sin(p.y * 4.65 + p.x * .57 + wave * 4.6 + swell * 2.1 - time * 1.25);
            float ribbon = smoothstep(.71,1.09,crest * .57 + swell * .70);
            ribbon = mix(ribbon, .065, smoothstep(.35, 1.05, length(fwidth(p))));
            float rays = max(0., wave + .25) * lane * lane;
            col += openSea * foam * (.01 + ribbon * .081);
            col += openSea * lightCol * (lane * .049 + rays * .097 + ribbon * (lane * .27 + rays * .91));
            return mix(col, horizon, smoothstep(70., 230., dist));
          }
          void main(){
            float d = sdRR(vW.xz - ctr);
            vec3 c = mix(colA, colB, smoothstep(1.0, 12.0, d));
            float dist = length(vW.xz - cam);
            float fresnel = smoothstep(14.0, 145.0, dist) * 0.22;
            if (uLowDetail > 0.5) {
              float wave = sin(vW.x * 0.4 + time * 0.7) * 0.22 + sin(vW.z * 0.42 - time * 0.55) * 0.22;
              float ring = smoothstep(0.84, 0.985, sin((d + wave) * 1.35 - time * 1.15)) * (1. - smoothstep(1.8, 8.5, d));
              float edge = 1. - smoothstep(1.94, 2.28, d - wave * .76);
              c = mix(c, colA, (1. - smoothstep(1.6, 4.2, d)) * 0.16);
              c = mix(c, foam, clamp(ring * 0.52 + edge * 0.92, 0.0, 1.0));
              c = mix(c, mix(colA, horizon, 0.6), fresnel);
              c = glitter(c, d, dist, wave);
              gl_FragColor = vec4(c, 0.93);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
              return;
            }
            float wob = sin(vW.x * 0.35 + time * 0.7) * 0.25 + sin(vW.z * 0.4 - time * 0.5) * 0.25 + sin((vW.x - vW.z) * 0.65 + time * 0.95) * 0.12;
            float shallows = (1. - smoothstep(1.6, 4.2, d)) * (0.14 + 0.06 * sin(time * 0.9 + vW.x * 0.5));
            c = mix(c, colA, shallows);
            vec2 uv1 = vW.xz * 0.72 + vec2(time * 0.42, -time * 0.31) + wob * 0.45;
            vec2 uv2 = vW.xz * 1.18 + vec2(-time * 0.36, time * 0.48) - wob * 0.35;
            float c1 = abs(sin(uv1.x + sin(uv1.y * 1.3)) * cos(uv1.y + cos(uv1.x * 1.2)));
            float c2 = abs(sin(uv2.x - cos(uv2.y * 1.1)) * cos(uv2.y + sin(uv2.x * 1.4)));
            float caustics = smoothstep(0.52, 0.94, c1 * 0.58 + c2 * 0.52) * (1. - smoothstep(0.8, 10.5, d)) * smoothstep(0.0, 1.2, d);
            c += mix(colA, foam, 0.55) * caustics * 0.3;
            float ring = smoothstep(0.91, 0.98, sin((d + wob) * 1.25 - time * 1.1)) * (1. - smoothstep(2.2, 9., d));
            float ring2 = smoothstep(0.92, 0.998, sin((d - wob * 0.7) * 2.15 - time * 1.65 + 1.2)) * (1. - smoothstep(1.2, 6.2, d));
            float lace = smoothstep(0.45, 0.92, sin(vW.x * 1.9 + time * 0.8) * cos(vW.z * 1.8 - time * 0.75) + 0.5);
            float edge = 1. - smoothstep(1.96, 2.23, d - wob * .66 - lace * .21);
            c = mix(c, foam, clamp(ring * (.16 + .28 * lace) + ring2 * (.13 + .27 * lace) + edge * 0.91, 0.0, 1.0));
            c = mix(c, mix(colA, horizon, 0.6), fresnel);
            float sp = sin(vW.x * 0.9 + time * 0.8) * sin(vW.z * 1.1 - time * 0.6) * sin((vW.x + vW.z) * 0.37 + time * 0.3);
            c += foam * smoothstep(0.84, 0.995, sp) * (0.22 + fresnel * 0.45);
            c = glitter(c, d, dist, wob);
            gl_FragColor = vec4(c, 0.93);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.72;
  // 同一片海面随镜头平移，家园与工坊岛也有完整海面；不新增绘制或重新计算包围盒。
  water.userData.renderGlobal = true;
  // 海面是覆盖全屏的半透明大平面：固定先于其它半透明物绘制，浮尘/光束/粒子不会随镜头距离排序翻转而时隐时现。
  water.renderOrder = -1;
  town.water = water;
  sc.add(water);

  buildPaving(addStatic);
  town.boat = P.boat();
  mergeStatic(town.boat, [], { bakeColors: true });
  town.boat.position.set(10.5, -0.7, 25);
  town.boat.rotation.y = 0.5;
  town.boat.userData.noMerge = true;
  sc.add(registerCameraBlocker(town, town.boat));
}

function collectObjectRefs(val, outSet) {
  if (!val) return;
  if (val.isObject3D) { outSet.add(val); return; }
  if (Array.isArray(val)) for (const item of val) collectObjectRefs(item, outSet);
}

function isDynamicRootName(name) {
  if (!name) return false;
  return name === 'live-project' || name === 'live-festival' || name === 'live-park-backdrop'
    || name.startsWith('community-') || name.startsWith('build-') || name.startsWith('season-');
}

function buildStaticKeepSet(town) {
  const keep = new Set();
  const push = (node) => { if (node?.isObject3D) keep.add(node); };
  [
    town.momo?.root, town.player?.root, town.ring, town.balloon, town.boat,
    town.sky, town.stars, town.moon, town.water, town.sunMotes,
    town.houseHolder, town.townHouseHolder, town.roomRoot, town.partitions,
  ].forEach(push);
  for (const c of town.clouds || []) push(c);
  for (const b of town.bflies || []) { push(b?.g); push(b?.l); push(b?.r); }
  for (const gr of town._godRays || []) push(gr);
  for (const wm of town._windMeshes || []) push(wm);
  for (const mk of town.markers || []) push(mk);
  for (const mk of Object.values(town.homeMarks || {})) push(mk);
  for (const it of town.inter || []) push(it?.marker);
  for (const tr of town.trees || []) push(tr?.m);
  for (const n of town.npcs || []) { push(n); push(n?.root); push(n?.mesh); }
  collectObjectRefs(town.yardFx, keep);
  collectObjectRefs(town.farm, keep);
  for (const d of Object.values(town.decors || {})) {
    push(d?.root); push(d?.ghost); push(d?.grid);
    for (const fm of Object.values(d?.floorMeshes || {})) push(fm);
    for (const entry of d?.entries || []) push(entry?.obj);
  }
  const s = town.seasons;
  if (s) {
    [s.snowMesh, s.pineSnow, s.particles].forEach(push);
    for (const map of [s.grounds, s.roofs, s.plants, s.flowers]) {
      if (map) for (const obj of map.keys()) push(obj);
    }
  }
  return keep;
}

function detectTickMoved(town, candidates, keepSet) {
  const nodes = [];
  for (const r of candidates) {
    r.traverse((o) => { if (!keepSet.has(o) && !o.userData?.chunkMerged) nodes.push(o); });
  }
  const moved = new Set();
  if (!nodes.length) return moved;
  const snap = () => nodes.map((o) => [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z, o.visible]);
  const base = snap();
  const t0 = performance.now() / 1000;
  const prevPosX = town.pos?.x, prevZone = town.zone;
  const stepAt = (time, dt) => {
    for (const f of town.ticks || []) { try { f(time, dt); } catch (e) { /* 个别动画依赖别的状态，跳过 */ } }
    for (const r of candidates) { if (typeof r.userData?.tick === 'function') { try { r.userData.tick(time, dt); } catch (e) { /* ignore */ } } }
  };
  try {
    // 采样期间临时对齐小镇中心坐标与区域，确保存档在家园/室内启动时也能完整识别风车/旗帜/烟囱等动画子部件。
    if (town.pos) town.pos.x = 0;
    town.zone = 'town';
    for (const dtm of [0.37, 1.91, 5.3, 11.7]) {
      stepAt(t0 + dtm, 0.016);
      const cur = snap();
      cur.forEach((v, i) => { if (v.some((x, k) => (typeof x === 'number' ? Math.abs(x - base[i][k]) > 1e-6 : x !== base[i][k]))) moved.add(nodes[i]); });
    }
  } finally {
    if (town.pos && prevPosX !== undefined) town.pos.x = prevPosX;
    town.zone = prevZone;
    stepAt(t0, 0);
  }
  return moved;
}

export function optimizeStatic(town) {
  // 登录后才合批。玩家可能已站在屋后，不能让临时隐去的前景漏过这次合并。
  return withUncutScene(town, () => mergeTownScenery(town));
}

function mergeTownScenery(town) {
  // 仅白名单标记 staticScenery === true 的固定岛体/建筑景物参与静态合批，从根源杜绝误吞蝴蝶/贝壳/纸鹤/节日/动物等动态交互体。
  const keepSet = buildStaticKeepSet(town);
  const staticCandidates = town.scene.children.filter((o) =>
    o.userData?.staticScenery === true && !keepSet.has(o) && !o.userData?.chunkMerged
    && !o.userData?.noMerge && !o.userData?.seasonalPlant && !isDynamicRootName(o.name) && Math.abs(o.position.x) <= 120
  );
  const moved = detectTickMoved(town, staticCandidates, keepSet);
  const roots = staticCandidates.filter((o) => {
    if (!o.isGroup || !o.visible || o.userData.merged || o.name || moved.has(o)) return false;
    let n = 0, bad = false;
    o.traverse((m) => { if (m.isMesh) n++; if (m.userData.noMerge || m.userData.seasonalPlant || m.isInstancedMesh) bad = true; });
    return n >= 12 && !bad;
  });
  let total = 0;
  for (const r of roots) {
    const localKeep = [...moved].filter((o) => { for (let p = o; p; p = p.parent) if (p === r) return true; return false; });
    const reg = (v) => { if (v && v.isObject3D) localKeep.push(v); else if (Array.isArray(v)) v.forEach(reg); };
    Object.values(r.userData).forEach(reg);
    r.traverse((m) => {
      if (m !== r && (keepSet.has(m) || m.userData?.seasonalRoof || m.userData?.seasonalLeaf || m.userData?.dynamicColor || m.material?.userData?.dynamicColor || m.material?.userData?.customShader)) localKeep.push(m);
    });
    total += mergeStatic(r, localKeep);
  }
  if (typeof mergeStaticChunks === 'function') {
    const chunkKeep = new Set(keepSet);
    for (const o of moved) chunkKeep.add(o);
    for (const o of town.scene.children) {
      if (!o.userData?.staticScenery || Math.abs(o.position.x) > 120 || isDynamicRootName(o.name) || o.userData?.noMerge || o.userData?.keep
        || o.userData?.seasonalPlant || o.userData?.renderGlobal) {
        chunkKeep.add(o);
        continue;
      }
      if (chunkKeep.has(o) || o.userData?.chunkMerged) continue;
      o.traverse((node) => {
        Object.values(node.userData).forEach((v) => collectObjectRefs(v, chunkKeep));
        if ((node !== o && node.userData?.tick) || node.userData?.noMerge || node.userData?.keep || node.userData?.seasonalPlant
          || node.userData?.seasonalLeaf || node.userData?.seasonalRoof || node.userData?.dynamicColor
          || node.userData?.renderGlobal || node.material?.userData?.dynamicColor || node.material?.userData?.customShader) {
          chunkKeep.add(node);
        }
      });
    }
    total += mergeStaticChunks(town.scene, {
      keep: [...chunkKeep],
      onChunk: (mesh, sources) => recordBlockerChunk(town, mesh, sources),
      cellSize: 24,
      maxExtent: 26,
      maxAbsX: 120,
      mobileLight: Boolean(town.seasons?.isMobile),
      force: true,
    });
  }
  town.renderOptimizer?.invalidateBounds();
  return total;
}

export function place(town, obj, x, z, ry = 0, y = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  town.scene.add(obj);
  town.seasons.scanTrees(obj);
  // 扩展街区的小屋也从 place 进入场景。屋面标记只在户外模型上，不能连室内陈设一起切掉。
  const roofed = obj.userData.staticScenery && obj.children.some(part => part.userData.seasonalRoof);
  if (roofed || ['round', 'sakura', 'pine'].includes(obj.userData.seasonalPlant)) registerCameraBlocker(town, obj);
  if (obj.userData.tick) town.ticks.push((time,dt) => { if (Math.abs(obj.position.x-town.pos.x)<180) obj.userData.tick(time,dt); });
  return obj;
}

export function marker(town, x, y, z, color = '#ff8fb1') {
  // 居民委托刷新时会单独改色，不能和店铺或其他住户共用材质。
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), mat(color, { emissive: color, ei: 0.75, rough: 0.3 }).clone());
  m.position.set(x, y, z);
  m.scale.set(0.8, 1.15, 0.8);
  m.userData.baseY = y;
  town.scene.add(m);
  (town.markers = town.markers || []).push(m);
  return m;
}

// 十盏灯只画一组地面暖光，不给每盏灯增加逐像素点光源。
function illuminateStreets(town, lamps) {
  const brightness = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { brightness },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vLamp;
      void main() {
        vLamp = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 vLamp; uniform float brightness;
      void main() {
        float falloff = max(0., 1. - dot(vLamp,vLamp));
        gl_FragColor = vec4(1., .53, .19, brightness * falloff * falloff);
        #include <colorspace_fragment>
      }`,
  });
  const geo = new THREE.PlaneGeometry(4.2,4.2).rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(geo, material, lamps.length);
  const matrix = new THREE.Matrix4();
  lamps.forEach(([x, z, ry], i) => pools.setMatrixAt(i, matrix.makeTranslation(x + .42 * Math.cos(ry), .091, z)));
  pools.visible = false;
  pools.userData.noMerge = true;
  pools.renderOrder = 2;
  pools.name = 'streetlamp-pools';
  pools.raycast = () => {};
  town.scene.add(pools);
  town.ticks.push(() => {
    pools.visible = town.zone === 'town' && town.night > .08;
    if (pools.visible) brightness.value = town.night * .26;
  });
}

export function buildTown(town) {
  installWayfinding(town);
  const addStatic = (obj) => { obj.userData.staticScenery = true; town.scene.add(obj); return obj; };
  const placeStatic = (obj, x, z, ry = 0, y = 0) => { obj.userData.staticScenery = true; return town.place(obj, x, z, ry, y); };
  // 店铺和民宅首帧已经可见。先按材质收拢墙体和花窗，挂在 userData 上的活动件保持独立。
  const placeBuilding = (obj, x, z, ry = 0) => {
    const moving = Object.values(obj.userData).filter((o) => o?.isObject3D);
    mergeStatic(obj, moving);
    return registerCameraBlocker(town, placeStatic(obj, x, z, ry));
  };
  // 店铺
  town.cafe = placeBuilding(P.shopCafe(), -5, -13.5);
  town.addRect(-8.5, -1.5, -16.2, -10.9);
  town.addCircle(-9.9, -10.1, 1.5);
  town.addCircle(-8.3, -10.3, 0.5);
  town.flower = placeBuilding(P.shopFlower(), 5.5, -14);
  town.addRect(2.2, 8.8, -16.6, -11.5);
  town.addRect(5.3, 8.3, -11.4, -10.05);
  town.addCircle(2, -11.1, 0.55);
  town.addCircle(9.1, -11.1, 0.55);
  town.tailor = placeBuilding(P.shopTailor(), 15.5, -13.5);
  town.addRect(12.2, 18.8, -16.1, -11);
  town.addCircle(19.3, -11, 0.7);
  town.boutique = placeBuilding(P.shopBoutique(), 22, -1);
  town.addRect(18.6, 25.4, -3.6, 1.5);
  // 东侧街区的奇想染坊：门口晒布、三只染缸，和更东侧面包房之间留出完整通道
  town.dyeShop = placeBuilding(P.shopDye(), 36, -3.2);
  town.addRect(32.4, 39.6, -6.2, -0.2);
  town.windmill = placeBuilding(P.windmill(), 26, -13.5, -0.5);
  town.addCircle(26, -13.5, 2.1);
  // 居民的家：六栋小屋，门口可以拜访（看委托）
  town.homeMarks = {};
  for (const n of NPCS) {
    const hm = HOMES[n.id];
    placeBuilding(P.cottage({ ...hm, name: n.name }), hm.x, hm.z);
    town.addRect(hm.x - 2.15, hm.x + 2.15, hm.z - 1.75, hm.z + 1.75);
    const dx = hm.x - 0.75, dz = hm.z + 2.7;
    town.homeMarks[n.id] = town.marker(dx, 3.0, hm.z + 2.0, STYLES[n.like].color);
    town.inter.push({ id: 'home_' + n.id, x: dx, z: dz, r: 1.7, label: () => `拜访${n.name}的家`, sub: n.job, act: () => bus.emit('openReq', n.id), marker: town.homeMarks[n.id] });
  }
  // 面包房用地跟随草甸换季。木桩与绸带只占原有四角，不穿过建成后的店面。
  const lot = slab(12.5, 19, 2, .03, '#a6d6a9', 55, -.02, 1.5, { bevel: .012, cast: false });
  town.scene.add(town.seasons.registerGround(lot, { patch: true }));
  for (const x of [49, 61]) for (const z of [-7.8, 10.8]) {
    const sign = x < 55 ? 1 : -1;
    addStatic(box(.16, .98, .16, '#ac7552', x, 0, z, { r: .04 }));
    addStatic(cbox(.23, .2, .23, '#ffd67a', x, 1, z, { r: .08 }));
    addStatic(cbox(.54, .24, .055, '#ed7c87', x + sign * .3, .75, z, { r: .02, cast: false }));
    addStatic(cbox(.18, .25, .063, '#fff3c8', x + sign * .26, .75, z, { r: .02, cast: false }));
  }
  const fountain = P.fountainBig();
  mergeStatic(fountain.userData.star);
  mergeStatic(fountain, [fountain.userData.star, fountain.userData.drops]);
  town.fountain = placeStatic(fountain, PLAZA.x, PLAZA.z);
  town.addCircle(PLAZA.x, PLAZA.z, 2.85);

  // 互动点
  const shopDoor = (id, x, z, label, color) => {
    const mk = town.marker(x, 3.1, z + 0.9, color);
    town.inter.push({ id, x, z: z + 1.2, r: 2, label, act: () => bus.emit('openShop', id), marker: mk });
  };
  shopDoor('cafe', -6.7, -11, '进入 甜心咖啡屋', '#ff8fb1');
  shopDoor('flower', 3.7, -11.6, '进入 花语小筑', '#7fd9a0');
  shopDoor('tailor', 13.9, -11.1, '进入 星梦裁缝铺', '#b9a4f2');
  town.inter.push({ id: 'dye', x: 36.6, z: 0.6, r: 2.3, label: '进入 奇想染坊', sub: '大乱斗 · 双队抢染 · 合作印花 · 布料守护', act: () => bus.emit('openDye'), marker: town.marker(36.6, 3.0, 0.9, '#ff8fb1') });
  town.inter.push({ id: 'boutique', x: 22, z: 2.6, r: 2, label: '逛逛 搭配小屋', act: () => bus.emit('openBoutique'), marker: town.marker(22, 3.1, 2.2, '#ffd24f') });
  town.inter.push({ id: 'fish', x: 6, z: 24.6, r: 2.4, label: '进入 悠然钓场', act: () => bus.emit('openShop', 'fish'), marker: town.marker(6, 2.6, 25.6, '#7fc4f5') });
  town.inter.push({ id: 'fountain', x: PLAZA.x, z: PLAZA.z, r: 4, label: '许愿喷泉 · 投一枚硬币 (5)', act: () => bus.emit('wish') });

  // 广场长椅、路灯、彩旗
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const x = PLAZA.x + Math.cos(a) * 5.15, z = PLAZA.z + Math.sin(a) * 5.15;
    const bench = P.DECOR_BUILD.bench();
    mergeStatic(bench); // 固定场景零件共用原材质；可编辑家具仍保留各自模型。
    placeStatic(bench, x, z, Math.atan2(PLAZA.x - x, PLAZA.z - z));
    town.addCircle(x, z, 0.8);
  }
  const posts = [[-0.6, -2.4], [12.6, -2.4], [12.6, 10.4], [-0.6, 10.4]];
  for (const [x, z] of posts) {
    addStatic(box(0.16, 4, 0.16, '#ffffff', x, 0, z, { r: 0.05 }));
    addStatic(cbox(.32, .38, .32, glow('#ffda83', '#ffb948', .08, 1.85), x, 4.1, z, { r: .13 }));
    addStatic(box(.35, .1, .35, '#d69b67', x, 3.84, z, { r: .04 }));
    addStatic(box(.3, .26, .3, '#d69b67', x, 0, z, { r: .04 }));
    town.addCircle(x, z, 0.25);
  }
  addStatic(P.bunting(-0.6, 3.9, -2.4, 12.6, 3.9, -2.4, 13));
  addStatic(P.bunting(12.6, 3.9, -2.4, 12.6, 3.9, 10.4, 13));
  addStatic(P.bunting(-0.6, 3.9, 10.4, -0.6, 3.9, -2.4, 13));
  addStatic(P.bunting(-1.72, 3.92, -10.92, 2.44, 3.45, -11.57, 5));
  addStatic(P.bunting(8.56, 3.45, -11.57, 12.38, 3.73, -11.13, 5));
  const lamps = [
    [-12.5, 2.3, 0], [-4, 5.7, Math.PI], [3, -7.5, 0], [9, -7.5, Math.PI], [-9, -7.6, 0],
    [20.2, -7.6, Math.PI], [16, 5.7, Math.PI], [4.2, 13, 0], [7.8, 17.5, Math.PI], [-18.2, -6.2, Math.PI],
  ];
  for (const [x, z, ry] of lamps) {
    const lamp = P.streetLamp();
    mergeStatic(lamp); // 保留灯罩的发光材质引用与独立阴影标志。
    placeStatic(lamp, x, z, ry);
    town.addCircle(x, z, 0.25);
  }
  illuminateStreets(town, lamps);

  // 树木花草
  const rnd = seeded(20260);
  const trees = [];
  const tryTree = (x, z, kind, s) => {
    if (inPostGarden(x, z, 1.2)) return false;
    if (sdIsland(x, z) > -1.6 || town.onPath(x, z, 1.4) || town.blocked(x, z, 1.5) || town.inLot(x, z, 1.2)) return false;
    if (Math.abs(x - TOWN_HOUSE.x) < 5.6 && z < -4.5) return false;
    for (const hm of Object.values(HOMES)) if (Math.abs(x - hm.x) < 2.9 && z > hm.z && z < hm.z + 5) return false; // 居民家门口不种树
    if (x > 29 && x < 42.5 && z > -9 && z < 12) return false; // 东边的预留地保持空旷
    if (x > 4 && x < 8 && z > 17) return false;
    for (const t of trees) if (Math.hypot(t.x - x, t.z - z) < 2.6) return false;
    const m = kind === 'sakura' ? P.treeSakura(s) : kind === 'pine' ? P.treePine(s) : P.treeRound(s, pick2(rnd, ['#8fd694', '#9ddc9c', '#84cf96']), '#b1e8a8');
    town.place(m, x, z, rnd() * 6.28);
    town.addCircle(x, z, 0.5);
    trees.push({ x, z, m, ph: rnd() * 6 });
    return true;
  };
  const pick2 = (r, a) => a[Math.floor(r() * a.length)];
  // 手工点位
  [[-10.5, -4.2, 'sakura', 1.05], [0.6, -4.5, 'sakura', 0.95], [12.4, -4.6, 'sakura', 1], [-13.5, 12.5, 'sakura', 1.1], [15.5, 11.5, 'sakura', 1.05], [-2.5, 10.5, 'round', 1], [27, 8, 'round', 1.1], [-27.5, 13.5, 'round', 1.1], [17.5, -6, 'round', 0.9], [-13, -8.5, 'round', 1], [28, 0.5, 'sakura', 0.9]].forEach(([x, z, k, s]) => tryTree(x, z, k, s));
  for (let i = 0; i < 620 && trees.length < 64; i++) {
    const x = (rnd() - 0.5) * (ISLAND.w - 2), z = -20 + rnd() * 40;
    const sd = sdIsland(x, z);
    if (sd < -6.5 && rnd() < 0.85) continue;
    if (z > 9 && rnd() < 0.75) continue; // 南侧留空，避免挡镜头
    const kind = z < -15 ? (rnd() < 0.7 ? 'pine' : 'round') : rnd() < 0.25 ? 'sakura' : rnd() < 0.3 ? 'pine' : 'round';
    tryTree(x, z, kind, 0.85 + rnd() * 0.45);
  }
  town.trees = trees;
  for (let i = 0, n = 0; i < 420 && n < 36; i++) {
    const x = (rnd() - 0.5) * (ISLAND.w - 4), z = -19 + rnd() * 38;
    if (sdIsland(x, z) > -1.3 || town.onPath(x, z, 0.9) || town.blocked(x, z, 1) || town.inLot(x, z, 0.8) || inPostGarden(x, z, .75)) continue;
    // 沿用原有采样顺序。为两岸留空不应让其余街区的植物和碰撞一起移动。
    const rock = rnd() < .3, leaf = rock ? null : pick2(rnd, ['#8fd694', '#a3e0a0', '#ffc2d6']);
    const size = (rock ? .6 : .7) + rnd() * .5, yaw = rnd() * 6;
    n++;
    if (inCoastSite(x, z)) continue;
    placeStatic(rock ? P.rock(size) : P.bush(leaf, size), x, z, yaw);
    town.addCircle(x, z, rock ? .5 : .55);
  }
  const windUniform = ensureWindUniform(town);
  const { tufts, flowers, material } = plantMeadows(town);
  attachWindMaterial(tufts, material, windUniform, 'tuft');
  attachWindMaterial(flowers, null, windUniform, 'flower');
  buildShoreDetails(town, [tufts, flowers]);
}

// 水岸芦苇、睡莲浮叶与全岛 GPU 顶点风场（模块级私有辅助函数，不挂载到 Town.prototype）
function buildShoreDetails(town, windMeshes) {
  const sr = seeded(20268);
  const mobile = Boolean(town.seasons?.isMobile);
  const windUniform = ensureWindUniform(town);
  const d = new THREE.Object3D();
  const maxReeds = mobile ? 112 : 160, maxHeads = mobile ? 68 : 96, maxLilies = mobile ? 20 : 28;
  const reedG = mobile ? new THREE.CylinderGeometry(0.022, 0.032, 0.56, 4, 1) : rboxGeo(0.055, 0.56, 0.055, 0.02);
  const headG = mobile ? new THREE.BoxGeometry(0.085, 0.2, 0.085) : rboxGeo(0.085, 0.2, 0.085, 0.038);
  const padG = mobile ? new THREE.CylinderGeometry(0.23, 0.23, 0.03, 6, 1) : rboxGeo(0.46, 0.03, 0.46, 0.14);
  const bloomG = mobile ? new THREE.OctahedronGeometry(0.085, 0) : rboxGeo(0.16, 0.11, 0.16, 0.05);
  const stemBaseMat = mat('#7ac776', { rough: 0.78 });
  const headBaseMat = mat('#9e6d47', { rough: 0.85 });
  const padBaseMat = mat('#6ec479', { rough: 0.72 });
  const bloomBaseMat = mat('#ffd6e6', { rough: 0.65 });
  const reedStems = new THREE.InstancedMesh(reedG, stemBaseMat, maxReeds);
  const reedHeads = new THREE.InstancedMesh(headG, headBaseMat, maxHeads);
  const lilyPads = new THREE.InstancedMesh(padG, padBaseMat, maxLilies);
  const lilyBlooms = new THREE.InstancedMesh(bloomG, bloomBaseMat, maxLilies);
  let ri = 0, hi = 0, li = 0;

  for (let i = 0; i < 1600 && ri < maxReeds - 4; i++) {
    const x = (sr() - 0.5) * (ISLAND.w + 3), z = -22 + sr() * 44;
    const sd = sdIsland(x, z);
    if (sd < -1.15 || sd > 0.35) continue;
    if (Math.abs(x - 6) < 3.6 && z > 17.5) continue; // 避开码头栈桥通道
    if (town.onPath(x, z, 0.9) || town.blocked(x, z, 0.7)) continue;
    const clump = 2 + Math.floor(sr() * 3);
    for (let k = 0; k < clump && ri < maxReeds; k++) {
      const rx = x + (sr() - 0.5) * 0.55, rz = z + (sr() - 0.5) * 0.55;
      const hScale = 0.78 + sr() * 0.52, ry = sr() * 6.28;
      const tiltX = (sr() - 0.5) * 0.22, tiltZ = (sr() - 0.5) * 0.22;
      const baseY = -0.18 + (sd < -0.4 ? 0.12 : -0.06);
      d.position.set(rx, baseY + 0.26 * hScale, rz);
      d.rotation.set(tiltX, ry, tiltZ);
      d.scale.set(0.88, hScale, 0.88);
      d.updateMatrix();
      reedStems.setMatrixAt(ri++, d.matrix);
      if (hi < maxHeads && sr() < 0.62) {
        d.position.set(rx, baseY + 0.52 * hScale, rz);
        d.rotation.set(tiltX, ry, tiltZ);
        d.scale.set(0.95, 0.85 + sr() * 0.3, 0.95);
        d.updateMatrix();
        reedHeads.setMatrixAt(hi++, d.matrix);
      }
    }
  }

  for (let i = 0; i < 600 && li < maxLilies; i++) {
    const x = (sr() - 0.5) * (ISLAND.w + 8), z = -23 + sr() * 47;
    const sd = sdIsland(x, z);
    if (sd < 0.55 || sd > 2.4) continue;
    if (Math.abs(x - 6) < 4.8 && z > 18) continue;
    const sc = 0.72 + sr() * 0.48, ry = sr() * 6.28;
    d.position.set(x, -0.7, z);
    d.rotation.set(0, ry, 0);
    d.scale.setScalar(sc);
    d.updateMatrix();
    lilyPads.setMatrixAt(li, d.matrix);
    d.position.set(x + (sr() - 0.5) * 0.08, -0.66, z + (sr() - 0.5) * 0.08);
    d.scale.setScalar(sr() < 0.68 ? sc * 0.95 : 0.001);
    d.updateMatrix();
    lilyBlooms.setMatrixAt(li++, d.matrix);
  }

  reedStems.count = ri;
  reedHeads.count = hi;
  lilyPads.count = li;
  lilyBlooms.count = li;
  reedStems.receiveShadow = reedHeads.receiveShadow = lilyPads.receiveShadow = true;
  town.scene.add(reedStems, reedHeads, lilyPads, lilyBlooms);
  town.seasons.registerGround(reedStems, { vegetation: true });
  town.seasons.registerGround(lilyPads, { vegetation: true });
  town.seasons.registerFlowers(lilyBlooms);
  attachWindMaterial(reedStems, stemBaseMat, windUniform, 'reed');
  attachWindMaterial(reedHeads, headBaseMat, windUniform, 'head');
  attachWindMaterial(lilyPads, padBaseMat, windUniform, 'lily');
  attachWindMaterial(lilyBlooms, bloomBaseMat, windUniform, 'lily');
  town._windMeshes = [...windMeshes, reedStems, reedHeads, lilyPads, lilyBlooms];

  // 林间树冠与湖畔垂荫区体积丁达尔光束（手机端减半数量与段数以降低过绘片元负载）
  const raySpecs = mobile ? GOD_RAY_SPECS.filter((_, idx) => idx % 2 === 0) : GOD_RAY_SPECS;
  const raySeg = mobile ? 12 : 24;
  const godRays = raySpecs.map(([x, y, z, r, h, rx, rz, ph]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, raySeg, 1, true), new THREE.ShaderMaterial({
      uniforms: { color: { value: C(0xfff3cc) }, opacity: { value: 0.11 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 color; uniform float opacity; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float along = smoothstep(0.0, 0.45, vUv.y) * (1. - smoothstep(.7, 1., vUv.y));
          float facing = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          gl_FragColor = vec4(color, opacity * along * facing * .74);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    }));
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    m.userData.noMerge = true;
    m.castShadow = m.receiveShadow = false;
    town.scene.add(m);
    return { m, rx, rz, ph };
  });
  town._godRays = godRays.map((gr) => gr.m);

  town.ticks.push((time) => {
    if (town.zone === 'house' || town.zone === 'nhome') {
      for (const gr of godRays) gr.m.visible = false;
      return;
    }
    if (town._windUniform) town._windUniform.value = time;
    if (town.zone && town.zone !== 'town' && town.camMode !== 'title') {
      for (const gr of godRays) gr.m.visible = false; // 其它户外岛不残留小镇光束
      return;
    }
    if (town.pos && Math.abs(town.pos.x) > 160) return;
    applyWindField(town, time, godRays);
  });
}

function applyWindField(town, time, godRays) {
  if (town._windUniform) town._windUniform.value = time;
  if (!godRays?.length) return;
  const dayVis = 1 - clamp((town.night || 0) * 1.8, 0, 1);
  const show = dayVis > 0.01 && town.zone !== 'house';
  for (let i = 0, n = godRays.length; i < n; i++) {
    const gr = godRays[i], m = gr.m;
    m.visible = show;
    if (!show) continue;
    const pulse = 0.82 + 0.18 * Math.sin(time * 0.95 + gr.ph);
    m.material.uniforms.opacity.value = 0.11 * dayVis * pulse;
    m.rotation.x = gr.rx + Math.sin(time * 0.55 + gr.ph) * 0.018;
    m.rotation.z = gr.rz + Math.cos(time * 0.48 + gr.ph) * 0.022;
    const s = 0.96 + 0.06 * Math.sin(time * 0.75 + gr.ph * 1.3);
    m.scale.set(s, 1, s);
  }
}
