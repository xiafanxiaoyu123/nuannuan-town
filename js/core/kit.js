// 方块建模工具箱：所有模型都由这里的圆角方块 / 棱台 / 圆柱拼出来
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 角色、图标和场景共用同一批资源。使用对象身份判定，避免 clone 把共享标记复制到独占对象。
class ResourceCache extends Map {
  constructor() {
    super();
    this.index = new WeakSet();
  }
  set(key, resource) {
    // 替换或移除时，原对象可能还供另一个键使用。下次查询再按缓存现状重建一次。
    if (this.has(key)) this.index = null;
    else this.index?.add(resource);
    return super.set(key, resource);
  }
  delete(key) { this.index = null; return super.delete(key); }
  clear() { this.index = new WeakSet(); super.clear(); }
  owns(resource) {
    this.index ??= new WeakSet(this.values());
    return this.index.has(resource);
  }
}
const geoCache = new ResourceCache();
const matCache = new ResourceCache();
export const glowMats = []; // 夜晚会亮起来的材质 {m, base}
let mobileLightMaterials = false;

// 手机端轻量材质降级开关：开启后将漫反射主材切换为 MeshLambertMaterial，降低片元 PBR 开销
export function setMobileLightMaterials(on) {
  mobileLightMaterials = !!on;
}

function shouldUseLightMaterial(o = {}) {
  if (!mobileLightMaterials || o.forcePBR) return false;
  const metal = o.metal ?? 0;
  const rough = o.rough ?? 0.84;
  return !(metal > 0.25) && !(rough < 0.35);
}

export function mat(color, o = {}) {
  const rough = o.rough ?? 0.84;
  const metal = o.metal ?? 0;
  const opacity = o.opacity ?? 1;
  const transparent = o.transparent ?? opacity < 1;
  const emissive = o.emissive ?? 0x000000;
  const ei = o.ei ?? 0;
  const side = o.side ?? THREE.FrontSide;
  const useLight = shouldUseLightMaterial(o);
  const key = `${useLight ? 'L' : 'S'}|${color}|${rough}|${metal}|${transparent ? 1 : 0}|${opacity}|${emissive}|${ei}|${side}|${o.map?.uuid ?? ''}|${o.vertexColors ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    const params = {
      color,
      transparent,
      opacity,
      emissive,
      emissiveIntensity: ei,
      side,
    };
    if (o.map) params.map = o.map;
    if (o.vertexColors) params.vertexColors = true;
    if (useLight) {
      m = new THREE.MeshLambertMaterial(params);
      m.userData.lightMat = true;
    } else {
      params.roughness = rough;
      params.metalness = metal;
      m = new THREE.MeshStandardMaterial(params);
    }
    matCache.set(key, m);
  }
  return m;
}

// 夜间发光材质（窗户、灯）：白天 day 强度，夜晚 night 强度
export function glow(color, emissive, day = 0.15, night = 1.6) {
  const key = `glow|${mobileLightMaterials ? 'L' : 'S'}|${color}|${emissive}|${day}|${night}`;
  let m = matCache.get(key);
  if (!m) {
    if (mobileLightMaterials) {
      m = new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: day });
      m.userData.lightMat = true;
    } else {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, emissive, emissiveIntensity: day });
    }
    // 标记动态变色材质，避免被静态顶点色合批吞并而丧失昼夜脉冲
    m.userData.dynamicColor = true;
    matCache.set(key, m);
    glowMats.push({ m, day, night });
  }
  return m;
}

function finish(mesh, x, y, z, o) {
  mesh.position.set(x, y, z);
  mesh.castShadow = o.cast ?? true;
  mesh.receiveShadow = o.receive ?? true;
  if (o.rx) mesh.rotation.x = o.rx;
  if (o.ry) mesh.rotation.y = o.ry;
  if (o.rz) mesh.rotation.z = o.rz;
  return mesh;
}
const material = (color, o) => (color && color.isMaterial ? color : mat(color, o));

// 圆角方块的精细程度。每个圆角方块原来固定 588 个三角形，全场几千个方块加几千株草，手机和模拟器吃不消：
//   0 = 省：小东西直接用最简单的方块（12 个三角形），其余圆角只切一刀（108 个）
//   1 = 标准：小东西 108 个，其余 300 个
// 由 app 在启动时按设备和画质档位设定；几何体有缓存，改档位后要重进游戏才完全生效
let geoDetail = 1;
export function setGeoDetail(level) { geoDetail = level ? 1 : 0; }
export function rboxGeo(w, h, d, r) {
  const rr = Math.min(r ?? Math.min(w, h, d) * 0.22, Math.min(w, h, d) * 0.5 - 0.0005);
  const small = Math.max(w, h, d) <= 0.3 || rr < 0.02;
  // 倒角越大越要分得细，否则树冠、云朵这种大圆角会露出折面
  const seg = geoDetail ? (small ? 1 : rr >= 0.2 ? 3 : 2) : (small ? 0 : 1);
  const key = `rb${seg}|${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${rr.toFixed(3)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = seg ? new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, rr)) : new THREE.BoxGeometry(w, h, d);
    geoCache.set(key, g);
  }
  return g;
}

// 圆角方块，y 为中心
export function cbox(w, h, d, color, x = 0, y = 0, z = 0, o = {}) {
  const mesh = finish(new THREE.Mesh(rboxGeo(w, h, d, o.r), material(color, o)), x, y, z, o);
  // 省面数档：小零件不投影子（影子本来就小到看不出），阴影那一遍能少画四成
  if (!geoDetail && o.cast === undefined && Math.max(w, h, d) <= 0.4) mesh.castShadow = false;
  return mesh;
}
// 圆角方块，y 为底面（从地面往上搭东西更顺手）
export function box(w, h, d, color, x = 0, y = 0, z = 0, o = {}) {
  return cbox(w, h, d, color, x, y + h / 2, z, o);
}

// 圆角方块旁边的圆柱和棱台也要倒圆，否则硬边和圆边混在一起，像两套美术。
// corner 是截面圆角占半宽的比例：1 为圆柱，小于 1 为圆角方台。上下沿按斜面切线倒圆，bevel 是沿边吃掉的长度。
function roundedPrism(rt, rb, hgt, { corner, seg, bevel, steps, type }) {
  const theta = Math.atan2(rb - rt, hgt), top = Math.min(bevel, rt * 0.8), bottom = Math.min(bevel, rb * 0.8);
  // 侧面轮廓：[半宽, 高度, 法线仰角]，自上而下
  const profile = [];
  const topR = top / Math.tan((Math.PI / 2 - theta) / 2), bottomR = bottom / Math.tan((theta + Math.PI / 2) / 2);
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 + (theta - Math.PI / 2) * (i / steps);
    profile.push([rt - top + topR * Math.cos(a), hgt / 2 - topR + topR * Math.sin(a), a]);
  }
  for (let i = 0; i <= steps; i++) {
    const a = theta - (theta + Math.PI / 2) * (i / steps);
    profile.push([rb - bottom + bottomR * Math.cos(a), -hgt / 2 + bottomR + bottomR * Math.sin(a), a]);
  }
  // 截面一圈的平面法线；方台每个角占 seg / 4 段，角与角之间由直边连接
  const ring = [];
  if (corner === 1) for (let j = 0; j <= seg; j++) ring.push([(j / seg) * Math.PI * 2, 0, 0]);
  else {
    const each = seg / 4;
    for (let q = 0; q < 4; q++) for (let j = 0; j <= each; j++) {
      ring.push([(q + j / each) * Math.PI / 2, q < 2 ? 1 : -1, q === 0 || q === 3 ? 1 : -1]);
    }
    ring.push(ring[0]);
  }
  const position = [], normal = [], uv = [], index = [], row = ring.length;
  const point = ([a, cx, cz], r) => [cx * r * (1 - corner) + Math.sin(a) * r * corner, cz * r * (1 - corner) + Math.cos(a) * r * corner];
  profile.forEach(([r, y, tilt]) => ring.forEach((at, j) => {
    const [x, z] = point(at, r);
    position.push(x, y, z);
    normal.push(Math.sin(at[0]) * Math.cos(tilt), Math.sin(tilt), Math.cos(at[0]) * Math.cos(tilt));
    uv.push(j / (row - 1), y / hgt + 0.5);
  }));
  for (let i = 0; i < profile.length - 1; i++) for (let j = 0; j < row - 1; j++) {
    const a = i * row + j, b = a + row;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  for (const sign of [1, -1]) {
    const [r, y] = sign > 0 ? profile[0] : profile.at(-1);
    if (r < 1e-4) continue;
    const center = position.length / 3;
    position.push(0, y, 0); normal.push(0, sign, 0); uv.push(0.5, 0.5);
    for (const at of ring) {
      const [x, z] = point(at, r);
      position.push(x, y, z); normal.push(0, sign, 0); uv.push(z / r * 0.5 + 0.5, x / r * 0.5 * sign + 0.5);
    }
    for (let j = 1; j < row; j++) index.push(center, center + (sign > 0 ? j : j + 1), center + (sign > 0 ? j + 1 : j));
  }
  const g = new THREE.BufferGeometry();
  g.type = type;
  g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// 圆的段数随半径走，大圆不露折角，小圆不浪费面。省档沿用调用方给的段数。
const roundSegments = (r) => (r <= 0.03 ? 8 : r <= 0.08 ? 12 : r <= 0.2 ? 18 : r <= 0.45 ? 26 : r <= 1 ? 34 : 44);

// 圆柱 / 圆台，y 为底面。seg 不超过 6 表示要的就是多边形（六角灯笼、四棱锥），保持原样。
export function cyl(rt, rb, hgt, color, x = 0, y = 0, z = 0, o = {}) {
  // 海平线上的小景固定使用模型指定的轮廓，避免高画质为远处的每一圈添加倒角。
  const wide = Math.max(rt, rb), plain = o.distant || o.seg <= 6;
  const seg = plain || !geoDetail ? o.seg ?? 20 : Math.max(roundSegments(wide), o.seg ?? 0);
  const steps = plain || wide <= (geoDetail ? 0.03 : 0.15) ? 0 : geoDetail && wide > 0.12 ? 2 : 1;
  const key = `cy|${rt}|${rb}|${hgt}|${seg}|${steps}`;
  let g = geoCache.get(key);
  if (!g) {
    g = steps
      ? roundedPrism(rt, rb, hgt, { corner: 1, seg, steps, bevel: Math.min(hgt * 0.3, wide * 0.18, 0.012 + wide * 0.05), type: 'RoundCylinderGeometry' })
      : new THREE.CylinderGeometry(rt, rb, hgt, seg);
    geoCache.set(key, g);
  }
  return finish(new THREE.Mesh(g, material(color, o)), x, y + hgt / 2, z, o);
}

// 四棱台（裙子、屋顶、花盆），top/bot 为边长，y 为底面
export function frustum(top, bot, hgt, color, x = 0, y = 0, z = 0, o = {}) {
  const key = `fr${geoDetail}|${top}|${bot}|${hgt}`;
  let g = geoCache.get(key);
  if (!g) {
    const wide = Math.max(top, bot);
    g = roundedPrism(top / 2, bot / 2, hgt, {
      corner: 0.24, seg: geoDetail ? 12 : 4, steps: geoDetail ? 2 : 1, bevel: Math.min(hgt * 0.3, wide * 0.09, 0.06), type: 'RoundFrustumGeometry',
    });
    geoCache.set(key, g);
  }
  const m = finish(new THREE.Mesh(g, material(color, { ...o })), x, y + hgt / 2, z, o);
  if (o.sx) m.scale.x = o.sx;
  if (o.sz) m.scale.z = o.sz;
  return m;
}

// 人字屋顶（三棱柱），屋脊沿 z 方向，y 为底面
export function gable(w, hgt, d, color, x = 0, y = 0, z = 0, o = {}) {
  const key = `ga|${w}|${hgt}|${d}`;
  let g = geoCache.get(key);
  if (!g) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, hgt);
    s.closePath();
    g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
    g.translate(0, 0, -d / 2);
    geoCache.set(key, g);
  }
  return finish(new THREE.Mesh(g, material(color, o)), x, y, z, o);
}

export function sph(r, color, x = 0, y = 0, z = 0, o = {}) {
  // 成圈摆放的小绒球、裱花用 o.seg 压低分段，几十颗加起来也不费面
  const [seg, rings] = o.seg ? [o.seg, Math.ceil(o.seg * 0.7)] : r <= 0.03 ? [8, 6] : r <= 0.06 ? [10, 7] : r <= 0.12 || !geoDetail ? [14, 10] : r <= 0.4 ? [22, 15] : [32, 22];
  const key = `sp|${r}|${seg}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.SphereGeometry(r, seg, rings);
    geoCache.set(key, g);
  }
  return finish(new THREE.Mesh(g, material(color, o)), x, y, z, o);
}

export function torus(r, tube, color, x = 0, y = 0, z = 0, o = {}) {
  const seg = o.distant || !geoDetail || r <= 0.12 ? 24 : r <= 0.4 ? 32 : 48, sides = tube <= 0.02 ? 6 : 10;
  const key = `to|${r}|${tube}|${seg}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.TorusGeometry(r, tube, sides, seg);
    geoCache.set(key, g);
  }
  return finish(new THREE.Mesh(g, material(color, o)), x, y, z, o);
}

export function group(x = 0, y = 0, z = 0, ...children) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  for (const c of children.flat()) if (c) g.add(c);
  return g;
}

// 圆角矩形平面形状（岛屿、地毯等）
export function roundRectShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function slab(w, d, r, hgt, color, x = 0, y = 0, z = 0, o = {}) {
  const g = new THREE.ExtrudeGeometry(roundRectShape(w, d, r), {
    depth: hgt, bevelEnabled: true, bevelSize: o.bevel ?? 0.12, bevelThickness: o.bevel ?? 0.12, bevelSegments: 3, curveSegments: 12,
  });
  g.rotateX(-Math.PI / 2);
  const m = finish(new THREE.Mesh(g, material(color, o)), x, y, z, o);
  return m;
}

// 文字贴图牌子
export function textPlane(text, o = {}) {
  const fs = o.size ?? 64;
  const font = `${o.weight ?? 400} ${fs}px ${o.font ?? '"ZCOOL KuaiLe", "PingFang SC", "Microsoft YaHei", sans-serif'}`;
  const c = document.createElement('canvas');
  let ctx = c.getContext('2d');
  ctx.font = font;
  const padX = o.padX ?? fs * 0.5, padY = o.padY ?? fs * 0.3;
  const tw = Math.ceil(ctx.measureText(text).width);
  c.width = tw + padX * 2;
  c.height = fs + padY * 2;
  ctx = c.getContext('2d');
  if (o.bg) {
    ctx.fillStyle = o.bg;
    const r = o.radius ?? c.height / 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, c.width, c.height, r);
    ctx.fill();
  }
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = o.color ?? '#88355a';
  ctx.fillText(text, c.width / 2, c.height / 2 + fs * 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const hgt = o.height ?? 0.5;
  const wid = (hgt * c.width) / c.height;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(wid, hgt),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, alphaTest: 0.02 })
  );
  m.userData.width = wid;
  return m;
}

export function setShadow(obj, cast = true, receive = true) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = cast;
      c.receiveShadow = receive;
    }
  });
  return obj;
}

// 把一个 Group 临时染色（装修模式的虚影）
export function tintClone(obj, color, opacity = 0.6) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const g = obj.clone(true);
  g.traverse((c) => {
    if (c.isMesh) {
      c.material = m;
      c.castShadow = false;
      c.receiveShadow = false;
    }
  });
  return g;
}

// 材质可以在入缓存后换图。仅在确实要销毁纹理时按当前引用查一次，不跨场景保留旧贴图。
function cachedMaterialTextures() {
  const textures = new Set();
  for (const material of matCache.values()) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
  }
  return textures;
}

// 仅用于不再复用的独立场景（例如打烊后的小游戏）。工具箱里的几何/材质
// 同时被小镇、衣橱和图标渲染器使用，必须保留；只释放场景独占的资源。
export function disposeSceneResources(scene) {
  if (!scene || typeof scene.traverse !== 'function') return;
  const disposed = new Set();
  let textures;
  const release = (resource) => {
    if (!resource || resource.userData?.shared || disposed.has(resource) || geoCache.owns(resource)) return;
    if (resource.isTexture) {
      textures ??= cachedMaterialTextures();
      if (textures.has(resource)) return;
    }
    disposed.add(resource);
    resource.dispose?.();
  };
  const releaseMaterial = (material) => {
    if (!material || material.userData?.shared || matCache.owns(material)) return;
    for (const value of Object.values(material)) if (value?.isTexture) release(value);
    release(material);
  };
  scene.traverse((obj) => {
    release(obj.geometry);
    for (const m of [obj.material].flat()) releaseMaterial(m);
    releaseMaterial(obj.customDepthMaterial);
    releaseMaterial(obj.customDistanceMaterial);
    // 阴影的 render target 与实例矩阵都不归 geometry/material.dispose 管。
    if (obj.shadow) release(obj.shadow);
    if (obj.isInstancedMesh) release(obj);
  });
  if (scene.background?.isTexture) release(scene.background);
  if (scene.environment?.isTexture) release(scene.environment);
}

export { THREE, mergeGeometries };

const hasCustomShader = (mt) => Boolean(mt?.userData?.customShader || Object.hasOwn(mt, 'customProgramCacheKey') || Object.hasOwn(mt, 'onBeforeCompile'));

// 颜色烘进顶点后共用的材质：按「原材质类型 + 质感 + 朝向」各缓存一份，标记 shared，角色销毁时不释放。
// 固定强度的自发光（皮肤、头发、眼睛的补光）也按顶点写进 bakedEmissive，由着色器乘回去，
// 这样发光零件也能和普通零件合成一块；昼夜会变亮的发光材质（dynamicColor）仍保留原引用。
const bakedMatCache = new Map();
const BAKE_EMISSIVE_TYPES = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']);
function injectBakedEmissive(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 bakedEmissive;\nvarying vec3 vBakedEmissive;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakedEmissive = bakedEmissive;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vBakedEmissive;')
    .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vBakedEmissive;');
}
// 标准材质的粗糙度/金属度也逐顶点烘进 bakedRM：角色皮肤、眼睛、高光、头发质感各不相同，
// 按质感分桶时一个肢体会拆成许多只有一件的桶而合不起来；烘进顶点后同类型零件合成一块，画面不变。
const bakesRM = (mt) => mt.type === 'MeshStandardMaterial';
function injectBakedEmissiveRM(shader) {
  injectBakedEmissive(shader);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 bakedRM;\nvarying vec2 vBakedRM;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakedRM = bakedRM;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vBakedRM;')
    // 这两段在 onBeforeCompile 时还是 #include，只能在其后覆盖（没有粗糙度/金属度贴图，覆盖即最终值）
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vBakedRM.x;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vBakedRM.y;');
}
function bakedMaterial(mt) {
  const rm = bakesRM(mt);
  const key = `${mt.type}|${rm ? 'rm' : `${mt.roughness ?? ''}|${mt.metalness ?? ''}`}|${mt.side}|${mt.flatShading ? 1 : 0}|${mt.userData?.lightMat ? 1 : 0}`;
  let m = bakedMatCache.get(key);
  if (!m) {
    m = mt.clone();
    m.color.set(0xffffff);
    m.vertexColors = true;
    m.emissive.set(0xffffff);
    m.emissiveIntensity = 1;
    m.onBeforeCompile = rm ? injectBakedEmissiveRM : injectBakedEmissive;
    m.customProgramCacheKey = rm ? () => 'bakedEmissiveRM' : () => 'bakedEmissive';
    m.userData = { ...mt.userData, shared: true, bakedColors: true };
    bakedMatCache.set(key, m);
  }
  return m;
}
const hasEmissive = (mt) => Boolean(mt.emissive && mt.emissive.getHex() !== 0 && mt.emissiveIntensity);
// 只烘纯色材质；会随昼夜或玩法改变颜色/强度的材质（dynamicColor）必须保留原引用。
const canBakeColor = (mt) => Boolean(mt.color) && !mt.vertexColors && !mt.userData?.dynamicColor && BAKE_EMISSIVE_TYPES.has(mt.type);

// 把一个模型里不会动的零件按材质合并成几块大网格（原来的小零件从模型里移除），大幅减少每帧的绘制次数。
// keep：要做动画的节点（连同它们的子节点）保持原样。带贴图、半透明、隐藏的零件也不动。返回合并掉的零件数。
// bakeColors：同一部件里颜色各异的纯色零件也合成一块（颜色写进顶点；标准材质的粗糙度/金属度一并写进顶点）。角色每个肢体里几乎每种颜色只出现一次，
// 只按材质分桶基本合不起来；场景零件仍按材质合并，以保留共享材质被统一修改（季节、昼夜）的能力。
export function mergeStatic(root, keep = [], { bakeColors = false } = {}) {
  if (!root || root.userData.merged) return 0;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m4 = new THREE.Matrix4();
  const skip = new Set();
  for (const k of keep) if (k && k.traverse) k.traverse((o) => skip.add(o));
  const hidden = (o) => { for (let p = o; p && p !== root.parent; p = p.parent) if (!p.visible) return true; return false; };
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o === root || skip.has(o) || o.isInstancedMesh || o.children.length || Array.isArray(o.material)) return;
    const mt = o.material;
    if (!mt || mt.transparent || mt.map || mt.bumpMap || mt.normalMap || mt.side === THREE.DoubleSide || hasCustomShader(mt) || o.userData.keep || o.userData.seasonalRoof || o.userData.seasonalLeaf || hidden(o) || !o.geometry.attributes.normal) return;
    m4.multiplyMatrices(inv, o.matrixWorld);
    if (m4.determinant() < 0) return; // 镜像过的零件合并后正反面会反，留着
    const bake = bakeColors && canBakeColor(mt);
    const key = (bake ? 'bake|' + bakedMaterial(mt).uuid : mt.uuid) + '|' + o.castShadow + '|' + o.receiveShadow;
    if (!buckets.has(key)) buckets.set(key, { mt: bake ? bakedMaterial(mt) : mt, bake, cast: o.castShadow, receive: o.receiveShadow, list: [], sub: new Map() });
    // 粗糙度不同的零件进同一桶后，按「以前各自成块」的先后排列三角形：贴面零件深度相同，后画的胜出，保持原来的谁盖谁
    const b = buckets.get(key), sub = `${mt.roughness}|${mt.metalness}`;
    if (!b.sub.has(sub)) b.sub.set(sub, b.sub.size);
    b.list.push([o, m4.clone(), b.sub.get(sub), b.list.length]);
  });
  let n = 0;
  for (const b of buckets.values()) {
    if (b.list.length < 2) continue;
    if (b.sub.size > 1) b.list.sort((x, y) => x[2] - y[2] || x[3] - y[3]);
    const geos = b.list.map(([o, mx]) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      g.applyMatrix4(mx);
      if (b.bake) {
        const src = o.material, c = src.color, n = g.attributes.position.count, rgb = new Float32Array(n * 3), emi = new Float32Array(n * 3);
        const e = hasEmissive(src) ? src.emissive : null, ei = e ? src.emissiveIntensity : 0;
        for (let i = 0; i < n; i++) {
          rgb[i * 3] = c.r; rgb[i * 3 + 1] = c.g; rgb[i * 3 + 2] = c.b;
          if (e) { emi[i * 3] = e.r * ei; emi[i * 3 + 1] = e.g * ei; emi[i * 3 + 2] = e.b * ei; }
        }
        g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
        g.setAttribute('bakedEmissive', new THREE.BufferAttribute(emi, 3));
        if (bakesRM(src)) {
          const rmv = new Float32Array(n * 2);
          for (let i = 0; i < n; i++) { rmv[i * 2] = src.roughness; rmv[i * 2 + 1] = src.metalness; }
          g.setAttribute('bakedRM', new THREE.BufferAttribute(rmv, 2));
        }
      }
      return g;
    });
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mt);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.receive; mesh.name = 'static-merged';
    for (const [o] of b.list) { o.parent.remove(o); n++; }
    root.add(mesh);
  }
  root.userData.merged = true;
  return n;
}

// 动画节点都登记在 userData 上的模型（游乐设施等）按"刚体"分别合并：模型根与每个动画节点各自合并
// 名下不动的零件，互不跨越，动画节点本身与 userData 引用原样保留，动画、换材质、座位挂点都不受影响。
// 用 userData.tick 闭包驱动且未通过 userData.dyn 标出动态节点的模型看不出哪些节点在动，直接跳过。返回合并掉的零件数。
export function mergeRigidParts(root, opts) {
  if (!root || (typeof root.userData?.tick === 'function' && !Array.isArray(root.userData?.dyn))) return 0;
  const animated = new Set();
  const collect = (v, depth) => {
    if (!v || depth > 3) return;
    if (v.isObject3D) { animated.add(v); return; }
    if (Array.isArray(v)) { for (const x of v) collect(x, depth + 1); return; }
    // 只深入普通对象（原型的原型为 null，跨 realm 也成立），不碰 Vector3、材质等类实例
    const proto = typeof v === 'object' ? Object.getPrototypeOf(v) : undefined;
    if (proto === null || (proto && Object.getPrototypeOf(proto) === null)) for (const x of Object.values(v)) collect(x, depth + 1);
  };
  collect(root.userData, 0);
  animated.delete(root);
  const isAncestor = (a, node) => { for (let p = node.parent; p; p = p.parent) if (p === a) return true; return false; };
  let n = 0;
  for (const body of [root, ...animated]) {
    // 只避开别的动画节点；不能把自己的祖先当 keep，否则整个自己也会被跳过
    n += mergeStatic(body, [...animated].filter((a) => a !== body && !isAncestor(a, body)), opts);
  }
  return n;
}

const _chunkInv = new THREE.Matrix4();
const _chunkMat4 = new THREE.Matrix4();
const _chunkCenter = new THREE.Vector3();
const _chunkBox = new THREE.Box3();
const _chunkSize = new THREE.Vector3();

function isChunkExcluded(o, root, skip) {
  for (let p = o; p && p !== root.parent; p = p.parent) {
    if (skip.has(p) || !p.visible || p.userData?.noMerge || p.userData?.keep || p.userData?.seasonalPlant) return true;
  }
  return false;
}

function canMergeIntoChunk(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.morphTargetInfluences?.length) return false;
  if (o.children.length || Array.isArray(o.material) || o.userData?.chunkMerged) return false;
  const pos = o.geometry?.attributes?.position;
  const nor = o.geometry?.attributes?.normal;
  if (!pos || !nor || pos.count <= 0 || pos.itemSize !== 3 || nor.itemSize !== 3) return false;
  const mt = o.material;
  if (!mt || !(mt.isMeshStandardMaterial || mt.isMeshLambertMaterial)) return false;
  if (mt.transparent || (mt.opacity ?? 1) < 1 || mt.map || mt.bumpMap || mt.normalMap || mt.side === THREE.DoubleSide || mt.wireframe) return false;
  return !mt.userData?.dynamicColor && !hasCustomShader(mt);
}

function describeChunkBucket(mt, o, cx, cz) {
  const isLambert = !!mt.isMeshLambertMaterial || shouldUseLightMaterial({ metal: mt.metalness, rough: mt.roughness, forcePBR: mt.userData?.forcePBR });
  const rawRough = mt.roughness ?? 0.85;
  const rawMetal = mt.metalness ?? 0;
  const diffuseStandard = !isLambert && rawMetal <= 0.1 && rawRough >= 0.45;
  const rough = isLambert ? undefined : (diffuseStandard ? 0.85 : Math.round(rawRough * 10) / 10);
  const metal = isLambert ? undefined : (diffuseStandard ? 0.02 : Math.round(rawMetal * 10) / 10);
  const roughClass = isLambert ? 'L' : (diffuseStandard ? 'D' : `P:${rough}:${metal}`);
  const ei = mt.emissiveIntensity ?? 1;
  const hasEmi = !!(mt.emissive && ei > 0 && (mt.emissive.r > 1e-4 || mt.emissive.g > 1e-4 || mt.emissive.b > 1e-4));
  const emissiveHex = hasEmi ? mt.emissive.getHex() : 0;
  const emissiveKey = hasEmi ? `${emissiveHex}:${Math.round(ei * 100) / 100}` : '0';
  const flat = mt.flatShading ? 1 : 0;
  const cast = o.castShadow ? 1 : 0;
  const receive = o.receiveShadow ? 1 : 0;
  const key = `${cx},${cz}|${roughClass}|${emissiveKey}|${flat}|${cast}|${receive}`;
  return { key, isLambert, rough, metal, emissiveHex, ei: hasEmi ? ei : 0, flat: !!flat, cast: !!cast, receive: !!receive };
}

function getChunkMaterial(bucket) {
  const key = `chunk|${bucket.isLambert ? 'L' : 'S'}|${bucket.rough}|${bucket.metal}|${bucket.emissiveHex}|${bucket.ei}|${bucket.flat ? 1 : 0}`;
  let m = matCache.get(key);
  if (!m) {
    const params = {
      color: 0xffffff,
      vertexColors: true,
      emissive: bucket.emissiveHex,
      emissiveIntensity: bucket.ei,
      flatShading: bucket.flat,
    };
    if (bucket.isLambert) {
      m = new THREE.MeshLambertMaterial(params);
      m.userData.lightMat = true;
    } else {
      params.roughness = bucket.rough;
      params.metalness = bucket.metal;
      m = new THREE.MeshStandardMaterial(params);
    }
    matCache.set(key, m);
  }
  return m;
}

function prepareChunkGeometry(o, mx) {
  const mt = o.material;
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  const count = g.attributes.position.count;
  const prevCol = mt.vertexColors ? g.attributes.color : null;
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  const colors = new Float32Array(count * 3);
  const r = mt.color ? mt.color.r : 1;
  const gr = mt.color ? mt.color.g : 1;
  const b = mt.color ? mt.color.b : 1;
  for (let i = 0; i < count; i++) {
    const p = i * 3;
    colors[p] = prevCol ? prevCol.getX(i) * r : r;
    colors[p + 1] = prevCol ? prevCol.getY(i) * gr : gr;
    colors[p + 2] = prevCol ? prevCol.getZ(i) * b : b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.morphAttributes = {};
  g.applyMatrix4(mx);
  return g;
}

// 跨网格空间分块静态合批：把材质颜色烘焙为线性顶点色，按 cellSize（默认 32m）空间网格 + 材质光学属性合并为极少区块 Mesh，
// 在保持视锥剔除粒度与动态发光/季节植物独立性的前提下显著削减 draw call。返回被合并掉的原始 Mesh 数量。
export function mergeStaticChunks(root, opts = {}) {
  const o = Array.isArray(opts) ? { keep: opts } : (opts || {});
  if (!root || (root.userData.chunkMerged && !o.force)) return 0;
  const cellSize = o.cellSize > 0 ? o.cellSize : 32;
  const maxExtent = o.maxExtent > 0 ? o.maxExtent : 0;
  const maxAbsX = o.maxAbsX > 0 ? o.maxAbsX : Infinity;
  const container = o.container || root;
  root.updateMatrixWorld(true);
  if (container !== root) container.updateMatrixWorld(true);
  _chunkInv.copy(container.matrixWorld).invert();

  const skip = new Set();
  for (const k of o.keep || []) if (k?.traverse) k.traverse((node) => skip.add(node));

  const buckets = new Map();
  root.traverse((obj) => {
    if (obj === root || isChunkExcluded(obj, root, skip) || !canMergeIntoChunk(obj)) return;
    _chunkMat4.multiplyMatrices(_chunkInv, obj.matrixWorld);
    if (_chunkMat4.determinant() <= 0) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    _chunkBox.copy(obj.geometry.boundingBox).applyMatrix4(_chunkMat4);
    _chunkBox.getSize(_chunkSize);
    _chunkBox.getCenter(_chunkCenter);
    if (Math.abs(_chunkCenter.x) > maxAbsX) return;
    if (maxExtent && (_chunkSize.x > maxExtent || _chunkSize.z > maxExtent)) return;
    const cx = Math.floor(_chunkCenter.x / cellSize);
    const cz = Math.floor(_chunkCenter.z / cellSize);
    const info = describeChunkBucket(obj.material, obj, cx, cz);
    let bucket = buckets.get(info.key);
    if (!bucket) {
      bucket = { ...info, list: [] };
      buckets.set(info.key, bucket);
    }
    bucket.list.push([obj, _chunkMat4.clone()]);
  });

  let mergedCount = 0;
  for (const bucket of buckets.values()) {
    if (bucket.list.length < 2) continue;
    const geos = [];
    for (const [obj, mx] of bucket.list) geos.push(prepareChunkGeometry(obj, mx));
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const mesh = new THREE.Mesh(merged, getChunkMaterial(bucket));
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    mesh.name = 'static-chunk-merged';
    mesh.userData.merged = true;
    mesh.userData.chunkMerged = true;
    // 顶点按原件连续拼接。需要保留局部显隐的场景在原层级拆除前登记范围。
    o.onChunk?.(mesh, bucket.list);
    for (const [obj] of bucket.list) {
      // mergeStatic 先行生成的临时缓冲 geometry 不在 geoCache 中，被吞并时需立即释放显存。
      const transientGeo = obj.name === 'static-merged' ? obj.geometry : null;
      obj.parent?.remove(obj);
      transientGeo?.dispose?.();
      mergedCount++;
    }
    container.add(mesh);
  }
  root.userData.chunkMerged = true;
  return mergedCount;
}
