// 场景道具：树木、建筑、家具（家园装饰）
import { THREE, cbox, box, cyl, frustum, gable, sph, torus, group, mat, glow, textPlane, rboxGeo, mergeGeometries, setShadow } from '../core/kit.js';
import { Momo } from './character.js';
import { cropModel } from './items.js';
import { HOUSE_FURNITURE_BUILD } from './house-furniture.js';
import { buildYardBuilding } from './yard-building.js';
import { createRanchFurniture } from './homestead.js';
import { heart, vaseBouquet, VASE_TONES } from './furniture-parts.js';
import { applyDecorFabric } from './dye-fabric.js';
import { FABRIC_DECOR_MAP, dyeDecorPreset } from '../shared/dye.js';
import { STYLE_SET_BUILD } from './style-sets.js';

const PHOTO_THEMES = [
  { id: 'sunset', sky: '#bfe6ff', hill: '#98de9b', sun: '#ffe066' },
  { id: 'sakura', sky: '#ffd6e5', hill: '#8fd9a8', sun: '#fff3b0' },
  { id: 'starry', sky: '#3b4371', hill: '#5c7a99', sun: '#f6d365' },
  { id: 'meadow', sky: '#ffe5b4', hill: '#e8a87c', sun: '#ff7f50' },
];
const photoThemeIndex = (v) => v === undefined ? 0 : (Number.isSafeInteger(v) && v >= 0 && v <= 20) ? v % PHOTO_THEMES.length : PHOTO_THEMES.findIndex(t => t.id === v);

const TRUNK = '#b98b6b', WOOD = '#d2a67e', WOOD_D = '#b3855f', STONE = '#f1e9df', STONE_D = '#ddd2c5', WHITE = '#ffffff';
const LEAF = '#8fd694', LEAF_L = '#a9e3a0', LEAF_D = '#72c58a';
const ns = { cast: false, receive: false };
const WIN = () => glow('#fff6d6', '#ffcf7a', 0.12, 2.2);
const LAMP = () => glow('#fff3c4', '#ffc864', 0.1, 3);

// 只提供显式的户外季节标记；材质由 SeasonSystem 独立持有，不能改 kit 的共用材质。
function seasonalPlant(g, kind, from) {
  g.userData.seasonalPlant = kind;
  g.children.slice(from).forEach((mesh, tone) => {
    mesh.userData.seasonalLeaf = { kind, tone: tone % 3, pine: kind === 'pine' };
  });
  return g;
}

// ————————————————— 植物 —————————————————
export function treeRound(s = 1, leaf = LEAF, leaf2 = LEAF_L) {
  const g = group();
  g.add(cyl(.153, .241, 1.57, TRUNK, 0, 0, 0, { seg: 8 }));
  g.add(cbox(1.81, 1.53, 1.67, leaf, .08, 1.96, 0, { r: .67, ry: .25 }));
  g.add(cbox(1.39, 1.1, 1.28, leaf2, .34, 2.62, -.08, { r: .53, ry: -.31 }));
  g.add(cbox(1.03, .92, .98, leaf2, -.69, 1.88, .38, { r: .43, ry: -.19 }));
  g.scale.setScalar(s);
  return seasonalPlant(g, 'round', 1);
}
export function treeSakura(s = 1) {
  const g = group();
  g.add(cyl(.15, .24, 1.82, '#a57a64', 0, 0, 0, { seg: 8 }));
  g.add(cyl(.066, .14, 1.08, '#a57a64', .32, .85, 0, { seg: 7, rz: -.75 }));
  g.add(cbox(1.92, 1.33, 1.87, '#ffc2d6', 0, 2.21, 0, { r: .63, ry: .35 }));
  g.add(cbox(1.46, 1.23, 1.38, '#ffd6e3', -.7, 2.59, .24, { r: .57, ry: -.27 }));
  g.add(cbox(1.3, 1.15, 1.18, '#ffb3cb', .78, 2.44, -.28, { r: .56, ry: .42 }));
  g.add(cbox(1.32, 1.1, 1.31, '#ffe3ec', .06, 3, .03, { r: .52, ry: .14 }));
  g.add(cbox(.82, .76, .86, '#ffd6e3', .66, 1.91, .53, { r: .36, ry: -.41 }));
  g.scale.setScalar(s);
  return seasonalPlant(g, 'sakura', 2);
}
export function treePine(s = 1) {
  const g = group();
  g.add(box(0.3, 0.7, 0.3, TRUNK, 0, 0, 0, { r: 0.08 }));
  g.add(frustum(0.5, 1.7, 1.1, '#7ccfa0', 0, 0.6, 0));
  g.add(frustum(0.35, 1.35, 1.0, '#8bd8aa', 0, 1.4, 0));
  g.add(frustum(0.04, 1.0, 1.0, '#9be0b6', 0, 2.15, 0));
  g.scale.setScalar(s);
  return seasonalPlant(g, 'pine', 1);
}
export function bush(color = LEAF, s = 1) {
  const g = group();
  g.add(cbox(0.94, 0.72, 0.92, color, 0, 0.34, 0, { r: 0.32, ry: 0.2 }));
  g.add(cbox(0.6, 0.5, 0.6, LEAF_L, 0.42, 0.24, 0.28, { r: 0.22, ry: -0.3 }));
  g.add(cbox(0.52, 0.42, 0.52, color, -0.42, 0.2, 0.26, { r: 0.19, ry: 0.5 }));
  g.add(cbox(0.5, 0.36, 0.48, LEAF_L, -0.1, 0.62, -0.06, { r: 0.17, ry: 0.6 }));
  g.scale.setScalar(s);
  return seasonalPlant(g, 'bush', 0);
}
export function rock(s = 1) {
  const g = group();
  g.add(cbox(0.88, 0.58, 0.76, '#d9d3dc', 0, 0.25, 0, { r: 0.24, ry: 0.4, rz: 0.06 }));
  g.add(cbox(0.5, 0.36, 0.46, '#e6e1e8', 0.48, 0.15, 0.24, { r: 0.16, ry: -0.3 }));
  g.add(cbox(0.42, 0.3, 0.4, '#e3dde5', -0.18, 0.46, -0.06, { r: 0.14, ry: 0.9 }));
  g.add(cbox(0.24, 0.18, 0.22, '#cfc8d3', -0.42, 0.08, 0.34, { r: 0.085, ry: 0.5 }));
  g.scale.setScalar(s);
  return g;
}
export function cloud(s = 1) {
  const m = mat('#ffffff', { rough: 1, emissive: '#ffffff', ei: 0.25 });
  const g = group();
  g.add(cbox(3.2, 1.2, 1.8, m, 0, 0, 0, { r: 0.55, ...ns }));
  g.add(cbox(1.8, 1.3, 1.6, m, -0.5, 0.75, 0, { r: 0.55, ...ns }));
  g.add(cbox(1.4, 0.9, 1.4, m, 1.0, 0.5, 0.1, { r: 0.42, ...ns }));
  g.scale.setScalar(s);
  return g;
}

// ————————————————— 通用建筑零件 —————————————————
function windowBox(w, hgt, frame = WHITE) {
  const g = group();
  g.add(cbox(w + 0.19, hgt + 0.19, 0.12, frame, 0, 0, 0, { r: 0.055 }));
  g.add(cbox(w + 0.06, hgt + 0.06, 0.025, '#b48570', 0, 0, 0.061, ns));
  g.add(cbox(w, hgt, 0.036, WIN(), 0, 0, 0.074, { r: 0.014, ...ns }));
  g.add(cbox(0.055, hgt, 0.045, frame, 0, 0, 0.094, ns));
  g.add(cbox(w, 0.055, 0.045, frame, 0, hgt * .08, 0.094, ns));
  g.add(cbox(w + .28, .085, .20, '#fff8e9', 0, -hgt / 2 - .08, .055, { r: .026 }));
  return g;
}
function flowerBox(w, cols = ['#ff8fb1', '#ffe27a', '#ffffff']) {
  const g = group();
  g.add(cbox(w, 0.2, 0.26, WOOD, 0, 0, 0, { r: 0.05 }));
  const n = Math.round(w / 0.24);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n);
    g.add(cbox(0.2, 0.16, 0.2, LEAF, x, 0.14, 0, { r: 0.06 }));
    g.add(cbox(0.13, 0.12, 0.13, cols[i % cols.length], x, 0.26, 0.02, { r: 0.045 }));
  }
  return g;
}
function door(w = 1, hgt = 1.7, color = '#c98e6b', frame = WHITE) {
  const g = group();
  g.add(box(w + 0.24, hgt + 0.14, 0.12, frame, 0, 0, 0, { r: 0.06 }));
  g.add(box(w, hgt, 0.16, color, 0, 0, 0.01, { r: 0.07 }));
  g.add(cbox(w * 0.59, hgt * 0.31, 0.04, frame, 0, hgt * 0.72, .095, { r: .02, ...ns }));
  g.add(cbox(w * 0.5, hgt * 0.26, 0.024, WIN(), 0, hgt * 0.72, .115, { r: .01, ...ns }));
  g.add(cbox(.04, hgt * .26, .04, frame, 0, hgt * .72, .123, ns));
  g.add(cbox(w * .62, .05, .055, frame, 0, hgt * .12, .093, ns));
  g.add(cbox(0.09, 0.09, 0.09, '#ffd76a', w * 0.32, hgt * 0.45, 0.1, { r: 0.04 }));
  return g;
}
// 一对坡面共用一份瓦面程序，瓦口和高光随瓦行交错；不把每片瓦做成独立积雪面。
function shingleMaterial(color) {
  const roof = mat(color).clone();
  roof.userData.customShader = true;
  roof.customProgramCacheKey = () => 'nn-scallop-tile';
  roof.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShingles;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vShingles = vec3(position.z * 1.95, (modelMatrix * vec4(position, 1.)).y * 3.35, normal.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShingles;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float row = floor(vShingles.y);
        float col = vShingles.x + .5 * mod(row, 2.);
        float fx = fract(col) - .5;
        float lip = fract(vShingles.y) - fx * fx * .98;
        float prev = 1. - step(0., lip);
        float u = fract(col + .5 * prev);
        float aa = clamp(fwidth(vShingles.y) * .5, .01, .16);
        float seam = 1. - smoothstep(.008, .045 + aa, abs(lip));
        float edge = 1. - smoothstep(.005, .03 + aa, min(u, 1. - u));
        float glint = 1. - smoothstep(.015, .08 + aa, abs(lip - .085));
        float hue = fract(floor(col + .5 * prev) * .618 + (row - prev) * .379);
        float tone = .96 + .10 * hue - .23 * seam - .085 * edge + .14 * glint;
        diffuseColor.rgb *= mix(.85, tone, smoothstep(.3, .98, vShingles.z));`);
  };
  return roof;
}

function roofSlabs(g, w, hgt, d, y, color, wall, wallW, x = 0, z = 0) {
  const a = Math.atan2(hgt, w / 2), L = Math.hypot(w / 2, hgt) + 0.35;
  const tiles = shingleMaterial(color);
  if (wall) {
    const eave = hgt * (1 - wallW / w);
    g.add(box(wallW, eave + .06, d - .9, wall, x, y - .08, z));
    g.add(gable(wallW, hgt - eave, d - .9, wall, x, y + eave - .07, z));
    g.add(cbox(wallW + .07, .12, .14, '#fff8eb', x, y + .02, z + (d - .9) / 2 + .04, { r: .035 }));
  }
  for (const side of [-1, 1]) {
    const cx = x + side * (w / 4 + .1), cy = y + hgt / 2 - .08;
    const slope = cbox(L, .26, d, tiles, cx, cy, z, { r: .09, rz: -side * a });
    slope.userData.seasonalRoof = true;
    g.add(slope, cbox(L - .06, .105, .16, '#fff4da', cx, cy - .12, z + d / 2 - .02, { r: .044, rz: -side * a }));
  }
  const ridge = cbox(.36, .3, d + .06, color, x, y + hgt + .02, z, { r: .1 });
  ridge.userData.seasonalRoof = true;
  g.add(ridge);
}
function awning(w, depth, c1, c2, n = 7) {
  const g = group();
  const sw = w / n;
  for (let i = 0; i < n; i++) {
    const col = i % 2 ? c2 : c1;
    const x = -w / 2 + sw * (i + 0.5);
    g.add(cbox(sw + 0.005, 0.09, depth, col, x, 0, depth / 2 - 0.05, { r: 0.03, rx: 0.42 }));
    g.add(cbox(sw - 0.02, 0.24, 0.07, col, x, -depth * 0.2 - 0.12, depth * 0.91 - 0.05, { r: 0.03 }));
  }
  return g;
}
function signBoard(text, bg, color = '#ffffff', hgt = 0.62) {
  const g = group();
  const t = textPlane(text, { color, height: hgt * 0.74, size: 72 });
  const w = t.userData.width + 0.7;
  g.add(cbox(w, hgt + 0.26, 0.16, bg, 0, 0, 0, { r: 0.08 }));
  g.add(cbox(w + 0.14, hgt + 0.4, 0.1, WHITE, 0, 0, -0.03, { r: 0.1 }));
  t.position.z = 0.09;
  g.add(t);
  g.userData.width = w;
  return g;
}
export function streetLamp() {
  const g = group();
  g.add(box(0.34, 0.16, 0.34, '#7d6b8c', 0, 0, 0, { r: 0.05 }));
  g.add(box(0.11, 2.3, 0.11, '#7d6b8c', 0, 0.1, 0, { r: 0.04 }));
  g.add(cbox(0.5, 0.09, 0.09, '#7d6b8c', 0.2, 2.34, 0, { r: 0.03 }));
  g.add(cbox(0.3, 0.07, 0.3, '#7d6b8c', 0.42, 2.26, 0, { r: 0.03 }));
  g.add(cbox(0.24, 0.3, 0.24, LAMP(), 0.42, 2.08, 0, { r: 0.08, ...ns }));
  return g;
}

export function signPlan() {
  const g = group();
  for (const sx of [-1, 1]) g.add(box(0.14, 1.9, 0.14, WOOD_D, sx * 0.9, 0, 0, { r: 0.04 }));
  g.add(cbox(2.4, 1.2, 0.14, '#fffaf2', 0, 1.6, 0, { r: 0.1 }));
  g.add(cbox(2.52, 1.32, 0.08, '#ffb3cb', 0, 1.6, -0.04, { r: 0.12 }));
  const t1 = textPlane('新街区', { size: 80, color: '#cf4f7e', height: 0.42 });
  t1.position.set(0, 1.82, 0.09);
  const t2 = textPlane('规划中', { size: 64, color: '#b55d84', height: 0.28 });
  t2.position.set(0, 1.32, 0.09);
  g.add(t1, t2);
  return g;
}

// ————————————————— 居民的小屋 —————————————————
// 六位居民六种房型：面包房 / 花房 / 两层小楼 / 渔夫木屋 / 糖果屋 / 诗人的圆塔。
// 占地都在 4.4 × 3.6 以内，门统一在 (-0.75, 1.55)，方便小镇统一处理门口的互动。
export function cottage(o = {}) {
  const g = group();
  const wall = o.wall || '#fff4e4', roof = o.roof || '#ff9fbd', dc = o.door || '#e08fa8';
  const kind = o.kind || 'plain';
  const DX = -0.75;
  const addDoor = (z = 1.55, y = 0.24, hgt = 1.55) => { const d = door(0.9, hgt, dc); d.position.set(DX, y, z); g.add(d); g.add(box(1.3, 0.14, 0.6, STONE, DX, 0.08, z + 0.4, { r: 0.05 })); };
  const win = (x, y, z, w = 0.9, hgt = 0.8) => { const m = windowBox(w, hgt); m.position.set(x, y, z); g.add(m); return m; };
  const plate = (y = 2.12, z = 1.6) => {
    if (!o.name) return;
    g.add(cbox(1.5, 0.46, 0.08, '#fffaf2', DX, y, z, { r: 0.1 }));
    g.add(cbox(1.58, 0.54, 0.05, dc, DX, y, z - 0.03, { r: 0.12 }));
    const t = textPlane(o.name, { size: 72, color: '#88355a', height: 0.3 });
    t.position.set(DX, y, z + 0.06);
    g.add(t);
  };
  g.add(box(4.3, 0.26, 3.5, STONE_D, 0, 0, 0, { r: 0.1 }));

  if (kind === 'bakery') {
    // 面包房：矮胖的奶油色小屋，条纹遮阳棚，冒烟的大烟囱，窗下一筐刚出炉的面包
    g.add(box(4.0, 2.0, 3.1, wall, 0, 0.22, 0, { r: 0.14 }));
    roofSlabs(g, 4.8, 1.5, 3.9, 2.18, roof, wall, 4.0);
    g.add(box(0.8, 1.9, 0.8, '#e9cdb4', 1.25, 2.6, -0.5, { r: 0.1 }));
    g.add(box(0.96, 0.2, 0.96, '#c98e6b', 1.25, 4.5, -0.5, { r: 0.07 }));
    const puffs = [0, 1, 2].map((i) => { const p = sph(0.2, '#ffffff', 1.25, 4.9, -0.5, { cast: false }); p.material = mat('#ffffff', { transparent: true, opacity: 0.85 }).clone(); g.add(p); return p; });
    g.userData.tick = (time) => puffs.forEach((p, i) => { const u = (time * 0.35 + i / 3) % 1; p.position.set(1.25 + Math.sin(time + i * 2) * 0.12 + u * 0.25, 4.8 + u * 1.4, -0.5); p.scale.setScalar(0.6 + u * 0.9); p.material.opacity = 0.85 * (1 - u); });
    addDoor();
    win(0.95, 1.3, 1.55, 1.2, 0.8);
    const aw = awning(1.7, 0.8, roof, '#ffffff', 5);
    aw.position.set(0.95, 2.0, 1.56);
    g.add(aw);
    g.add(box(1.5, 0.12, 0.5, WOOD, 0.95, 0.72, 1.8, { r: 0.04 }));
    for (const [x, c, rz] of [[0.5, '#e8b866', 0.3], [0.8, '#f2c879', -0.2], [1.1, '#dba556', 0.25], [1.4, '#f2c879', -0.3]]) g.add(cbox(0.2, 0.42, 0.2, c, x, 1.02, 1.8, { r: 0.09, rz }));
    g.add(cbox(0.6, 0.6, 0.1, '#e8b866', DX, 2.75, 1.58, { r: 0.28 }));
    plate(2.08);
  } else if (kind === 'greenhouse') {
    // 花房：小屋旁边接一间玻璃暖房，屋顶长着草，门上爬着藤，满地花盆
    g.add(box(2.5, 2.2, 3.1, wall, -0.85, 0.22, 0, { r: 0.13 }));
    roofSlabs(g, 3.1, 1.5, 3.8, 2.38, roof, wall, 2.5, -.85);
    for (const [x, z] of [[-1.5, 0.6], [-0.9, -0.5], [-0.3, 0.9], [-1.2, -1.0]]) g.add(cbox(0.3, 0.3, 0.3, '#ffe27a', x, 3.35 - Math.abs(x + 0.85) * 0.9, z, { r: 0.1 }));
    const glassM = mat('#d8f3ee', { transparent: true, opacity: 0.55, rough: 0.2 });
    g.add(box(1.7, 1.9, 2.7, glassM, 1.25, 0.22, 0.1, { r: 0.06, cast: false }));
    g.add(cbox(1.84, 0.1, 2.84, '#ffffff', 1.25, 2.14, 0.1, { r: 0.04 }));
    for (const x of [0.42, 1.25, 2.08]) g.add(box(0.08, 1.9, 0.08, '#ffffff', x, 0.22, 1.45));
    for (const z of [-1.2, 1.45]) g.add(cbox(1.74, 0.08, 0.08, '#ffffff', 1.25, 1.2, z));
    for (const [x, z, c, hh] of [[0.9, 0.7, '#ff8fb1', 0.7], [1.6, 0.5, '#c9b6f2', 0.9], [1.2, -0.3, '#ffe27a', 0.6], [1.7, -0.7, '#ff9f7a', 0.8]]) {
      g.add(box(0.3, 0.26, 0.3, '#f4b99a', x, 0.24, z, { r: 0.07 }));
      g.add(cbox(0.36, hh, 0.36, '#7fcf8f', x, 0.5 + hh / 2, z, { r: 0.13 }));
      g.add(cbox(0.2, 0.2, 0.2, c, x, 0.6 + hh, z, { r: 0.08 }));
    }
    addDoor();
    for (let i = 0; i < 6; i++) { const t = i / 5; g.add(cbox(0.24, 0.22, 0.2, i % 2 ? '#7fcf8f' : '#9fdc9c', DX - 0.62 + t * 1.24, 1.95 + Math.sin(t * Math.PI) * 0.32, 1.62, { r: 0.08 })); }
    g.add(cbox(0.16, 0.16, 0.16, '#ff8fb1', DX, 2.36, 1.7, { r: 0.06 }));
    plate(2.75);
  } else if (kind === 'townhouse') {
    // 两层小楼：瘦高，二楼有阳台，屋檐下挂着一串布料彩旗，门头一个大蝴蝶结
    g.add(box(3.3, 2.1, 3.0, wall, -0.2, 0.22, 0, { r: 0.12 }));
    g.add(box(3.5, 0.2, 3.2, roof, -0.2, 2.3, 0, { r: 0.07 }));
    g.add(box(3.1, 1.9, 2.8, wall, -0.2, 2.46, -0.1, { r: 0.12 }));
    roofSlabs(g, 3.9, 1.5, 3.5, 4.34, roof, wall, 3.1, -.2, -.1);
    g.add(box(1.7, 0.12, 0.9, '#fffaf2', 0.65, 2.42, 1.55, { r: 0.05 }));
    for (let i = 0; i < 5; i++) g.add(box(0.08, 0.5, 0.08, '#ffffff', -0.1 + i * 0.38, 2.5, 1.94, { r: 0.03 }));
    g.add(cbox(1.74, 0.09, 0.1, '#ffffff', 0.65, 3.06, 1.94, { r: 0.04 }));
    win(0.65, 3.35, 1.31, 0.8, 0.9);
    win(-1.0, 3.35, 1.31, 0.6, 0.7);
    win(0.75, 1.3, 1.51, 0.9, 0.9);
    addDoor(1.51);
    g.add(cbox(0.5, 0.34, 0.1, dc, DX - 0.24, 2.05, 1.6, { r: 0.12, rz: 0.5 }), cbox(0.5, 0.34, 0.1, dc, DX + 0.24, 2.05, 1.6, { r: 0.12, rz: -0.5 }), cbox(0.2, 0.22, 0.14, '#ffffff', DX, 2.05, 1.62, { r: 0.08 }));
    ['#ff9fbd', '#ffe27a', '#9fe0c5', '#b9a4f2', '#8fd0f5'].forEach((c, i) => g.add(cbox(0.26, 0.34, 0.04, c, 1.55, 0.9 + i * 0.01, 1.9 - i * 0.02, { r: 0.04 })) && (g.children[g.children.length - 1].position.x = 1.25 + i * 0.16));
    g.add(box(0.9, 0.6, 0.5, WOOD, 1.6, 0.24, 1.75, { r: 0.06 }));
    plate(2.62, 1.56);
  } else if (kind === 'cabin') {
    // 渔夫木屋：一层层木板墙，单坡屋顶，门口晒着鱼，墙边靠着一条小船
    for (let i = 0; i < 5; i++) g.add(box(3.9, 0.44, 3.0, i % 2 ? '#c9a27a' : '#b88f66', 0, 0.22 + i * 0.42, 0, { r: 0.08 }));
    g.add(cbox(4.6, 0.24, 3.8, roof, 0, 2.62, 0.1, { r: 0.08, rx: 0.16 }));
    g.add(cbox(4.7, 0.12, 0.3, '#ffffff', 0, 2.38, 1.98, { r: 0.05 }));
    addDoor();
    win(0.95, 1.35, 1.52, 0.8, 0.7);
    g.add(cbox(1.0, 1.0, 0.12, '#ffffff', 0.95, 1.35, 1.6, { r: 0.5 }), cbox(0.74, 0.74, 0.14, '#7fc4f5', 0.95, 1.35, 1.62, { r: 0.37 }));
    for (const sx of [-1, 1]) g.add(box(0.1, 1.5, 0.1, WOOD_D, 1.55 + sx * 0.55, 0.2, 2.1));
    g.add(cbox(1.3, 0.07, 0.07, WOOD_D, 1.55, 1.66, 2.1));
    ['#8fd0f5', '#ffb38a', '#9fe0c5'].forEach((c, i) => g.add(cbox(0.16, 0.42, 0.08, c, 1.15 + i * 0.4, 1.4, 2.1, { r: 0.06 })));
    const boat = group(-2.05, 0.2, 0.2);
    boat.add(cbox(0.5, 0.36, 2.2, '#7fc4f5', 0, 0.9, 0, { r: 0.16 }), cbox(0.4, 0.1, 2.0, '#ffffff', 0.08, 1.08, 0, { r: 0.04 }));
    boat.rotation.z = -0.35;
    g.add(boat);
    g.add(cyl(0.3, 0.3, 0.6, '#b0855a', 1.85, 0.22, -1.1, { seg: 12 }));
    plate(2.08);
  } else if (kind === 'candy') {
    // 糖果屋：圆滚滚的粉色小屋，圆顶上顶着一颗星星，窗户是一颗爱心，墙上贴满海报
    g.add(box(3.7, 2.0, 3.0, wall, 0, 0.22, 0, { r: 0.34 }));
    g.add(cbox(4.1, 1.5, 3.4, roof, 0, 2.7, 0, { r: 0.7 }));
    g.add(cbox(2.6, 1.0, 2.2, '#ffffff', 0, 3.5, 0, { r: 0.5 }));
    g.add(cbox(1.5, 0.7, 1.3, roof, 0, 4.1, 0, { r: 0.35 }));
    g.add(box(0.08, 0.7, 0.08, '#ffffff', 0, 4.4, 0));
    const star = cbox(0.5, 0.5, 0.14, mat('#ffd76a', { emissive: '#ffd76a', ei: 0.5 }), 0, 5.3, 0, { r: 0.1, rz: Math.PI / 4 });
    g.add(star);
    g.userData.tick = (time) => { star.rotation.y = time * 1.5; star.position.y = 5.3 + Math.sin(time * 2) * 0.08; };
    for (const [x, c] of [[-1.5, '#ffe27a'], [-0.5, '#ffffff'], [0.5, '#9fe0c5'], [1.5, '#c9b6f2']]) g.add(sph(0.2, c, x, 2.6, 1.62));
    addDoor(1.52);
    g.add(cbox(0.9, 0.9, 0.1, '#ffffff', 0.95, 1.4, 1.52, { r: 0.3, rz: Math.PI / 4 }));
    g.add(cbox(0.42, 0.42, 0.14, '#ff6f91', 0.76, 1.52, 1.55, { r: 0.2 }), cbox(0.42, 0.42, 0.14, '#ff6f91', 1.14, 1.52, 1.55, { r: 0.2 }), cbox(0.48, 0.48, 0.14, '#ff6f91', 0.95, 1.3, 1.55, { r: 0.08, rz: Math.PI / 4 }));
    for (const [x, y, c, rz] of [[1.75, 1.5, '#ff9fbd', 0.1], [1.72, 0.9, '#8fd0f5', -0.12]]) g.add(cbox(0.06, 0.5, 0.42, c, x + 0.12, y, 0.4, { r: 0.03, rx: rz }));
    plate(2.1, 1.58);
  } else if (kind === 'tower') {
    // 诗人的圆塔：细高的圆塔配尖顶和小旗，旁边一间小门厅，门口挂着灯笼
    g.add(cyl(1.45, 1.55, 4.2, wall, 0.75, 0.22, -0.2, { seg: 20 }));
    g.add(cyl(1.62, 1.62, 0.2, roof, 0.75, 4.42, -0.2, { seg: 20 }));
    g.add(cyl(0.05, 1.75, 2.0, roof, 0.75, 4.6, -0.2, { seg: 20 }));
    g.add(box(0.07, 0.9, 0.07, '#ffffff', 0.75, 6.5, -0.2));
    const flag = cbox(0.6, 0.34, 0.04, dc, 1.06, 7.2, -0.2, { r: 0.03 });
    g.add(flag);
    g.userData.tick = (time) => { flag.rotation.y = Math.sin(time * 2.2) * 0.35; };
    for (const [y, a] of [[1.6, 0.5], [3.2, -0.3]]) { const w = windowBox(0.6, 0.8); w.position.set(0.75 + Math.sin(a) * 1.52, y, -0.2 + Math.cos(a) * 1.52); w.rotation.y = a; g.add(w); }
    g.add(box(2.0, 1.9, 2.2, wall, -0.95, 0.22, 0.45, { r: 0.12 }));
    g.add(cbox(2.3, 0.2, 2.5, roof, -0.95, 2.2, 0.45, { r: 0.08 }));
    g.add(cbox(1.7, 0.3, 1.9, roof, -0.95, 2.42, 0.45, { r: 0.12 }));
    addDoor(1.56);
    for (const sx of [-1, 1]) { g.add(box(0.05, 0.3, 0.05, '#8a6a3a', DX + sx * 0.75, 1.75, 1.72)); g.add(cbox(0.22, 0.3, 0.22, LAMP(), DX + sx * 0.75, 1.6, 1.72, { r: 0.08, ...ns })); }
    g.add(box(0.5, 0.5, 0.5, '#c9a27a', 1.7, 0.24, 1.5, { r: 0.1 }));
    g.add(cbox(0.42, 0.52, 0.14, '#b0763c', 1.7, 1.1, 1.55, { r: 0.18, rx: -0.25 }), cbox(0.1, 0.7, 0.08, '#8a5a2b', 1.7, 1.62, 1.42, { rx: -0.25 }));
    plate(2.72, 1.6);
  } else {
    g.add(box(3.9, 2.2, 3.1, wall, 0, 0.22, 0, { r: 0.13 }));
    roofSlabs(g, 4.7, 1.7, 3.9, 2.38, roof, wall, 3.9);
    addDoor();
    win(0.95, 1.4, 1.55);
    plate();
  }
  return g;
}

// ————————————————— 暖暖的家（三个等级）—————————————————
function gardenWindow(w, h, x, z, shutters) {
  const frame = windowBox(w, h);
  frame.position.set(x, 1.67, z);
  const flowers = flowerBox(w + .35, ['#ef6d89', '#fff4da', '#ffa966', '#f17b9b']);
  flowers.position.set(0, -h / 2 - .27, .16);
  frame.add(flowers);
  for (const s of [-1, 1]) {
    const cx = s * (w / 2 + .22);
    frame.add(cbox(.21, h + .13, .105, shutters, cx, 0, .025, { r: .04 }));
    for (const y of [-.27, 0, .27]) frame.add(cbox(.16, .048, .04, '#cef1d7', cx, y * h, .087, ns));
  }
  return frame;
}

function gardenCottage(g) {
  const trim = '#fff9ec', shutters = '#56a392';
  g.add(box(5.5, .3, 4.5, STONE_D, 0, 0, 0, { r: .1 }));
  g.add(box(5, 2.6, 4, '#fff4e4', 0, .25, 0, { r: .14 }));
  g.add(box(5.04, .33, 4.05, '#f4c9ac', 0, .25, 0, { r: .075 }));
  roofSlabs(g, 6, 2.1, 4.9, 2.8, '#f6839c', '#fff0da', 5);

  const chimney = group(1.5, 3.4, -.8);
  chimney.add(box(.61, 1.6, .61, '#cd8b71', 0, 0, 0, { r: .065 }));
  for (const y of [.69, .92, 1.15]) chimney.add(box(.64, .033, .64, '#ffcfb0', 0, y, 0, { r: .012 }));
  chimney.add(box(.78, .16, .78, trim, 0, 1.37, 0), box(.83, .13, .83, '#d96e80', 0, 1.54, 0));
  chimney.add(box(.45, .025, .45, '#775463', 0, 1.67, 0, ns));
  g.add(chimney);

  const port = group(0, 3.54, 2.08);
  port.add(torus(.4, .09, trim), cyl(.375, .375, .08, WIN(), 0, -.04, 0, { seg: 22, rx: Math.PI / 2, ...ns }));
  port.add(cbox(.06, .78, .08, trim, 0, 0, .07, ns), cbox(.78, .06, .08, trim, 0, 0, .07, ns));
  g.add(port);

  const d = door(1, 1.75, '#db6889', trim);
  d.position.set(0, .28, 2.0);
  g.add(d, awningSmall('#fd94a6', trim));
  g.add(box(1.64, .17, .74, STONE, 0, .1, 2.5, { r: .065 }));
  g.add(box(1.06, .022, .38, shutters, 0, .27, 2.46, { r: .01, cast: false }));
  for (const side of [-1, 1]) {
    g.add(gardenWindow(.85, .85, side * 1.6, 2.03, shutters));
    g.add(box(.18, 2.37, .18, trim, side * 2.4, .25, 1.94, { r: .05 }));
    const bay = gardenWindow(1.03, .85, side * 2.51, 0, shutters);
    bay.rotation.y = side * Math.PI / 2;
    g.add(bay);
  }
}

export function house(tier = 1) {
  const g = group();
  if (tier === 1) {
    gardenCottage(g);
  } else if (tier === 2) {
    g.add(box(6.6, 0.3, 4.8, STONE_D, 0, 0, 0, { r: 0.1 }));
    g.add(box(6.1, 2.8, 4.2, '#fff8ee', 0, 0.25, 0, { r: 0.14 }));
    g.add(box(6.3, 0.22, 4.4, '#ffd6e3', 0, 3.0, 0, { r: 0.08 }));
    g.add(box(4.2, 2.2, 3.6, '#fff8ee', -0.7, 3.15, -0.1, { r: 0.12 }));
    roofSlabs(g, 5.2, 1.9, 4.4, 5.3, '#ff8fb1', '#fff8ee', 4.2, -.7);
    // 阳台
    g.add(box(1.9, 0.14, 1.3, '#ffe9f0', 2.15, 3.2, 1.3, { r: 0.05 }));
    for (let i = 0; i < 5; i++) g.add(box(0.09, 0.6, 0.09, WHITE, 1.35 + i * 0.4, 3.3, 1.88, { r: 0.03 }));
    g.add(cbox(1.9, 0.1, 0.12, WHITE, 2.15, 3.94, 1.88, { r: 0.04 }));
    const fb2 = flowerBox(1.5, ['#ff8fb1', '#c9b6f2', '#ffffff']); fb2.position.set(2.15, 3.42, 2.0); g.add(fb2);
    // 圆塔
    g.add(cyl(1.05, 1.05, 4.6, '#fff1f5', 3.05, 0.25, -1.2, { seg: 20 }));
    g.add(cyl(0.04, 1.35, 1.7, '#ff8fb1', 3.05, 4.85, -1.2, { seg: 20 }));
    g.add(sph(0.14, '#ffd76a', 3.05, 6.6, -1.2));
    const d = door(1.1, 1.85, '#e77fa0'); d.position.set(0, 0.28, 2.1); g.add(d);
    for (const x of [-2, 2]) g.add(gardenWindow(.9, .95, x, 2.13, '#9c86c8'));
    for (const x of [-1.6, .2]) {
      const w = windowBox(.9, .95); w.position.set(x, 4.25, 1.7); g.add(w);
    }
    g.add(awningSmall('#ff8fb1', '#ffffff'));
    g.add(box(1.8, 0.16, 0.8, STONE, 0, 0.1, 2.6, { r: 0.06 }));
  } else {
    g.add(box(7.4, 0.36, 5, STONE_D, 0, 0, 0, { r: 0.12 }));
    g.add(box(5.2, 3.6, 4, '#fffaf4', 0, 0.3, 0, { r: 0.16 }));
    g.add(box(5.5, 0.26, 4.3, '#ffe9a8', 0, 3.85, 0, { r: 0.08 }));
    for (let i = 0; i < 5; i++) g.add(box(0.62, 0.5, 0.5, '#fffaf4', -2.2 + i * 1.1, 4.05, 1.85, { r: 0.1 }));
    g.add(box(3, 2.4, 3, '#fffaf4', 0, 4.05, -0.3, { r: 0.14 }));
    g.add(frustum(0.1, 3.6, 2.4, '#ff8fb1', 0, 6.45, -0.3));
    g.add(box(0.07, 1.1, 0.07, '#ffd76a', 0, 8.8, -0.3));
    g.add(cbox(0.6, 0.36, 0.04, '#ff6f91', 0.34, 9.65, -0.3, { r: 0.02 }));
    for (const sx of [-1, 1]) {
      g.add(cyl(1.15, 1.2, 5.6, '#fff1f5', sx * 3, 0.3, 0.6, { seg: 22 }));
      g.add(cyl(1.3, 1.3, 0.3, '#ffe9a8', sx * 3, 5.8, 0.6, { seg: 22 }));
      g.add(cyl(0.04, 1.45, 2.3, sx < 0 ? '#b9a4f2' : '#8fd0f5', sx * 3, 6.1, 0.6, { seg: 22 }));
      g.add(sph(0.16, '#ffd76a', sx * 3, 8.45, 0.6));
      const w1 = windowBox(0.6, 0.9); w1.position.set(sx * 3, 3.9, 1.76); g.add(w1);
      const w2 = windowBox(0.6, 0.9); w2.position.set(sx * 3, 1.9, 1.76); g.add(w2);
    }
    // 云朵装饰
    const cm = mat('#ffffff', { rough: 1, emissive: '#ffffff', ei: 0.2 });
    for (const [x, y, z, s] of [[-2.3, 0.5, 2.3, 1], [2.5, 0.45, 2.4, 0.8], [-1.2, 4.3, 1.4, 0.6]]) {
      g.add(cbox(1.2 * s, 0.6 * s, 0.8 * s, cm, x, y, z, { r: 0.28 * s }));
      g.add(cbox(0.7 * s, 0.6 * s, 0.7 * s, cm, x - 0.3 * s, y + 0.35 * s, z, { r: 0.28 * s }));
    }
    const d = door(1.3, 2.1, '#e77fa0', '#ffe9a8'); d.position.set(0, 0.32, 2.02); g.add(d);
    g.add(cbox(0.6, 0.52, 0.08, glow('#ffd1df', '#ff8fb1', 0.3, 2.2), 0, 3.1, 2.03, { r: 0.2, rz: Math.PI / 4 }));
    for (const sx of [-1, 1]) {
      const w = windowBox(0.75, 1.1); w.position.set(sx * 1.6, 2.0, 2.02); g.add(w);
      const w3 = windowBox(0.6, 0.8); w3.position.set(sx * 0.75, 5.2, 1.22); g.add(w3);
    }
    g.add(box(2.2, 0.18, 0.9, '#ffe9f0', 0, 0.1, 2.7, { r: 0.07 }));
  }
  return g;
}
function awningSmall(c1, c2) {
  const a = awning(1.9, 0.9, c1, c2, 5);
  a.position.set(0, 2.45, 2.12);
  return a;
}

// ————————————————— 店铺 —————————————————
export function shopCafe() {
  const g = group();
  g.add(box(7, 0.3, 5.4, STONE_D, 0, 0, 0, { r: 0.1 }));
  g.add(box(6.5, 3.5, 5, '#fff6ea', 0, 0.25, 0, { r: 0.16 }));
  g.add(box(6.9, 0.4, 5.4, '#ff9fbd', 0, 3.7, 0, { r: 0.14 }));
  g.add(box(6.5, 0.22, 5, '#ffe4ec', 0, 4.05, 0, { r: 0.08 }));
  g.add(box(6.52, 0.7, 5.02, '#ffd0de', 0, 0.25, 0, { r: 0.12 }));
  const a = awning(5.6, 1.5, '#ff9fbd', '#ffffff', 9);
  a.position.set(0, 2.75, 2.5);
  g.add(a);
  const d = door(1.1, 1.9, '#f58aa9');
  d.position.set(-1.7, 0.28, 2.5);
  g.add(d);
  const w = windowBox(2.6, 1.3);
  w.position.set(1.2, 1.75, 2.5);
  g.add(w);
  const fb = flowerBox(2.8, ['#ff8fb1', '#ffffff', '#ffe27a']);
  fb.position.set(1.2, 0.9, 2.62);
  g.add(fb);
  const s = signBoard('甜心咖啡屋', '#f0679a');
  s.position.set(0, 3.9, 2.72);
  g.add(s);
  // 屋顶的大咖啡杯
  const cup = group(1.6, 4.27, -0.6);
  cup.add(cyl(1.0, 1.0, 0.12, WHITE, 0, 0, 0, { seg: 28 }));
  cup.add(cyl(0.72, 0.52, 1.0, '#ffffff', 0, 0.12, 0, { seg: 28 }));
  cup.add(cyl(0.62, 0.62, 0.06, '#b9825c', 0, 1.09, 0, { seg: 28, ...ns }));
  cup.add(cbox(0.26, 0.22, 0.03, '#fff3e2', 0, 1.12, 0, { r: 0.1, rx: Math.PI / 2, ...ns }));
  cup.add(torus(0.28, 0.08, WHITE, 0.82, 0.65, 0));
  cup.add(cbox(0.5, 0.2, 0.05, '#ff9fbd', 0, 0.62, 0.64, { r: 0.09 }));
  g.add(cup);
  g.userData.spin = cup;
  // 蒸汽
  const steam = group(1.6, 5.6, -0.6);
  for (let i = 0; i < 3; i++) steam.add(cbox(0.2, 0.2, 0.2, mat('#ffffff', { opacity: 0.7 }).clone(), (i - 1) * 0.3, i * 0.1, 0, { r: 0.08, ...ns }));
  g.add(steam);
  g.userData.steam = steam;
  // 露天座位
  const t = group(-4.9, 0, 3.4);
  t.add(cyl(0.7, 0.7, 0.1, WHITE, 0, 0.85, 0));
  t.add(cyl(0.08, 0.08, 0.85, '#d9cfc5', 0, 0, 0));
  t.add(cyl(0.05, 0.05, 2.5, '#d9cfc5', 0, 0.9, 0));
  for (let i = 0; i < 8; i++) {
    const m = frustum(0.02, 0.9, 0.55, i % 2 ? '#ff9fbd' : WHITE, 0, 2.75, 0);
    m.geometry = wedgeGeo();
    m.rotation.y = (i / 8) * Math.PI * 2;
    t.add(m);
  }
  for (const sx of [-1, 1]) {
    t.add(box(0.55, 0.1, 0.55, '#ffd0de', sx * 1.1, 0.5, 0, { r: 0.04 }));
    t.add(box(0.08, 0.5, 0.08, WHITE, sx * 1.1, 0, 0));
    t.add(box(0.1, 0.6, 0.55, '#ffd0de', sx * 1.34, 0.55, 0, { r: 0.04 }));
  }
  t.add(cyl(0.12, 0.09, 0.16, WHITE, 0.2, 0.95, 0.1, { seg: 12 }));
  g.add(t);
  // 小黑板
  const bd = group(-3.3, 0, 3.3);
  bd.add(cbox(0.9, 1.2, 0.08, '#6b5a66', 0, 0.62, 0, { r: 0.04, rx: -0.2 }));
  bd.add(cbox(0.7, 0.9, 0.02, '#4a3d47', 0, 0.64, 0.05, { r: 0.02, rx: -0.2, ...ns }));
  bd.add(cbox(0.4, 0.06, 0.02, '#ffc2d6', 0, 0.85, 0.02, { rx: -0.2, ...ns }));
  bd.add(cbox(0.5, 0.05, 0.02, WHITE, 0, 0.65, 0.065, { rx: -0.2, ...ns }));
  bd.add(cbox(0.3, 0.05, 0.02, WHITE, -0.1, 0.5, 0.095, { rx: -0.2, ...ns }));
  bd.rotation.y = 0.3;
  g.add(bd);
  return g;
}
let _wedge;
function wedgeGeo() {
  if (_wedge) return _wedge.clone();
  const s = new THREE.Shape();
  const a = Math.PI / 8, r = 1.5;
  s.moveTo(0, 0);
  s.lineTo(Math.sin(-a) * r, Math.cos(-a) * r);
  s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  s.closePath();
  _wedge = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
  _wedge.rotateX(-Math.PI / 2 - 0.32);
  _wedge.translate(0, 0.25, 0);
  return _wedge.clone();
}

export function shopFlower() {
  const g = group();
  g.add(box(6.6, 0.3, 5.2, STONE_D, 0, 0, 0, { r: 0.1 }));
  g.add(box(6, 3, 4.6, '#f0faf1', 0, 0.25, 0, { r: 0.16 }));
  g.add(box(6.02, 0.7, 4.62, '#c9ecd2', 0, 0.25, 0, { r: 0.12 }));
  roofSlabs(g, 7, 2.3, 5.4, 3.2, '#7fcf9a', '#f0faf1', 6);
  const a = awning(4.6, 1.3, '#8fd9a8', '#ffffff', 7);
  a.position.set(0.3, 2.65, 2.3);
  g.add(a);
  const d = door(1.1, 1.85, '#6fbf8c');
  d.position.set(-1.8, 0.28, 2.3);
  g.add(d);
  const w = windowBox(2.4, 1.2);
  w.position.set(1.1, 1.7, 2.3);
  g.add(w);
  const s = signBoard('花语小筑', '#5fbf85');
  for (const x of [-.94, .94]) g.add(cbox(.13, .3, .41, WOOD_D, x, 4.15, 2.37, { r: .025 }));
  s.position.set(0, 4.15, 2.62);
  s.scale.setScalar(0.9);
  g.add(s);
  // 屋顶大雏菊
  const fl = group(0, 5.9, 0.4);
  for (let i = 0; i < 8; i++) {
    const an = (i / 8) * Math.PI * 2;
    fl.add(cbox(0.42, 0.42, 0.16, WHITE, Math.sin(an) * 0.52, Math.cos(an) * 0.52, 0, { r: 0.14, rz: -an }));
  }
  fl.add(cbox(0.56, 0.56, 0.24, '#ffd24f', 0, 0, 0.02, { r: 0.2 }));
  g.add(fl);
  g.add(box(0.12, 0.6, 0.12, '#6fbf8c', 0, 5.2, 0.4));
  g.userData.spin2 = fl;
  // 门前花架
  const cols = ['#ff8fb1', '#ffd24f', '#c9b6f2', '#ff9d6e', '#ffffff', '#8ec5f2'];
  const stand = group(1.3, 0, 3.5);
  stand.add(box(3, 0.45, 0.7, WOOD, 0, 0, 0, { r: 0.06 }));
  stand.add(box(3, 0.45, 0.6, WOOD_D, 0, 0.45, -0.45, { r: 0.06 }));
  for (let i = 0; i < 6; i++) {
    const x = -1.2 + i * 0.48, back = i % 2;
    const y = back ? 0.9 : 0.45, z = back ? -0.45 : 0.02;
    stand.add(cyl(0.2, 0.15, 0.34, i % 3 ? '#fff6ea' : '#cfe9f7', x, y, z, { seg: 12 }));
    stand.add(cbox(0.36, 0.26, 0.36, LEAF, x, y + 0.42, z, { r: 0.1 }));
    stand.add(cbox(0.22, 0.2, 0.22, cols[i], x - 0.07, y + 0.62, z + 0.04, { r: 0.08 }));
    stand.add(cbox(0.17, 0.16, 0.17, cols[i], x + 0.1, y + 0.56, z - 0.06, { r: 0.06 }));
  }
  g.add(stand);
  for (const x of [-3.5, 3.6]) {
    const p = group(x, 0, 2.9);
    p.add(cyl(0.42, 0.32, 0.6, '#f4c9a8', 0, 0, 0, { seg: 14 }));
    p.add(cbox(0.9, 0.8, 0.9, LEAF_D, 0, 1.0, 0, { r: 0.3 }));
    p.add(cbox(0.24, 0.2, 0.24, '#ff8fb1', 0.3, 1.36, 0.3, { r: 0.08 }));
    p.add(cbox(0.2, 0.2, 0.2, '#ffffff', -0.32, 1.1, 0.4, { r: 0.08 }));
    p.add(cbox(0.2, 0.2, 0.2, '#ffe27a', 0.1, 0.9, 0.46, { r: 0.08 }));
    g.add(p);
  }
  return g;
}

export function shopTailor() {
  const g = group();
  g.add(box(6.6, 0.3, 5.2, STONE_D, 0, 0, 0, { r: 0.1 }));
  g.add(box(6, 3.3, 4.6, '#f4effd', 0, 0.25, 0, { r: 0.16 }));
  g.add(box(6.02, 0.7, 4.62, '#ddd1fa', 0, 0.25, 0, { r: 0.12 }));
  g.add(frustum(5.2, 6.8, 1.5, '#b9a4f2', 0, 3.5, 0, { sz: 0.8 }));
  g.add(box(5.2, 0.2, 4.1, '#cdbdf7', 0, 5.0, 0, { r: 0.08 }));
  const a = awning(2.2, 1.1, '#b9a4f2', '#ffffff', 5);
  a.position.set(-1.6, 2.7, 2.3);
  g.add(a);
  const d = door(1.1, 1.9, '#9d86e0');
  d.position.set(-1.6, 0.28, 2.3);
  g.add(d);
  // 橱窗 + 人台
  g.add(cbox(2.6, 2.2, 0.12, WHITE, 1.3, 1.7, 2.3, { r: 0.08 }));
  g.add(cbox(2.36, 1.96, 0.14, WIN(), 1.3, 1.7, 2.3, { r: 0.06, ...ns }));
  const mq = group(1.3, 0.9, 2.45);
  mq.add(box(0.08, 0.5, 0.08, '#d9cfc5', 0, 0, 0));
  mq.add(frustum(0.42, 0.8, 0.6, '#ff9fbd', 0, 0.3, 0, { sz: 0.6 }));
  mq.add(box(0.4, 0.4, 0.24, '#ffd0de', 0, 0.9, 0, { r: 0.08 }));
  mq.add(sph(0.1, '#d9cfc5', 0, 1.42, 0));
  g.add(mq);
  const s = signBoard('星梦裁缝铺', '#8f76dc');
  s.position.set(0, 4.25, 2.55);
  s.scale.setScalar(0.88);
  s.rotation.x = -0.2;
  g.add(s);
  // 屋顶的线轴与纽扣
  const sp = group(-1.3, 5.2, -0.3);
  sp.add(cyl(0.7, 0.7, 0.14, WOOD, 0, 0, 0, { seg: 20 }));
  sp.add(cyl(0.5, 0.5, 1.0, '#ff9fbd', 0, 0.14, 0, { seg: 20 }));
  sp.add(cyl(0.7, 0.7, 0.14, WOOD, 0, 1.14, 0, { seg: 20 }));
  g.add(sp);
  const bt = group(1.5, 5.95, -0.2);
  bt.add(cyl(0.75, 0.75, 0.16, '#8fd0f5', 0, -0.08, 0, { seg: 24 }));
  bt.add(torus(0.7, 0.09, '#a9dcf7', 0, 0, 0, { rx: Math.PI / 2 }));
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) bt.add(cyl(0.09, 0.09, 0.18, '#5aa9d6', x, -0.085, z, { seg: 8, ...ns }));
  bt.rotation.x = Math.PI / 2 - 0.3;
  g.add(bt);
  g.userData.spin3 = bt;
  // 布料卷
  const rolls = group(3.7, 0, 2.6);
  ['#ffb3cb', '#b9a4f2', '#9fe0c5', '#ffe27a'].forEach((c, i) => rolls.add(cyl(0.18, 0.18, 1.5 - i * 0.15, c, (i % 2) * 0.3, 0, -i * 0.28, { seg: 12, rz: 0.12 * (i % 2 ? 1 : -1) })));
  g.add(rolls);
  return g;
}

// 奇想染坊：门口晒着刚染好的布，三只染缸，屋顶一只线轴和一枚大纽扣
export function shopDye() {
  const g = group();
  g.add(box(6.8, 0.3, 5.4, STONE_D, 0, 0, 0, { r: 0.1 }));
  g.add(box(6.2, 3.2, 4.7, '#fff7f0', 0, 0.25, 0, { r: 0.16 }));
  g.add(box(6.22, 0.8, 4.72, '#ffe3ef', 0, 0.25, 0, { r: 0.12 }));
  g.add(frustum(5.4, 6.9, 1.4, '#ffb3cb', 0, 3.55, 0, { sz: 0.82 }));
  g.add(box(5.6, 0.18, 4.2, '#ffd9e8', 0, 5.0, 0, { r: 0.08 }));
  const a = awning(4.6, 1.2, '#ff8fb1', '#fff3b0', 8);
  a.position.set(0.4, 2.75, 2.35);
  g.add(a);
  const d = door(1.2, 2.0, '#ff9fbd', '#fff3b0');
  d.position.set(0.6, 0.28, 2.35);
  g.add(d);
  // 橱窗里挂着四色布条
  g.add(cbox(2.6, 2.0, 0.12, WHITE, -1.9, 1.65, 2.35, { r: 0.08 }));
  g.add(cbox(2.36, 1.76, 0.14, WIN(), -1.9, 1.65, 2.35, { r: 0.06, ...ns }));
  const dyed = group(-1.9, 1.0, 2.5);
  ['#ff9fbd', '#ffd76a', '#9fe0c5', '#b9a4f2'].forEach((c, i) => dyed.add(cbox(2, 0.3, 0.08, c, 0, i * 0.4, 0, { r: 0.03 })));
  g.add(dyed);
  // 门口三只染缸
  const vats = group(3.4, 0, 2.6);
  ['#ff8fb1', '#7fd0f0', '#ffd76a'].forEach((c, i) => {
    vats.add(cyl(0.34, 0.3, 0.8, '#f2e5da', (i % 2) * 0.85, 0, -i * 0.75, { seg: 16 }));
    vats.add(cyl(0.3, 0.3, 0.08, c, (i % 2) * 0.85, 0.78, -i * 0.75, { seg: 16 }));
  });
  g.add(vats);
  // 晾布架
  const rail = group(-3.4, 0, 2.7);
  rail.add(box(0.1, 3, 0.1, '#e3c8a8', -0.7, 0, 0));
  rail.add(box(0.1, 3, 0.1, '#e3c8a8', 0.7, 0, 0));
  const cloth = cbox(1.7, 2.2, 0.06, '#ffd9e8', 0, 1.85, 0, { r: 0.03 });
  rail.add(cloth);
  rail.add(cbox(1.5, 0.4, 0.07, '#ff8fb1', 0, 2.7, 0, { r: 0.03 }));
  g.add(rail);
  g.userData.cloth = cloth;
  const s = signBoard('奇想染坊', '#f0679a');
  s.position.set(-0.6, 4.15, 2.55);
  s.scale.setScalar(0.92);
  s.rotation.x = -0.18;
  g.add(s);
  // 屋顶线轴
  const sp = group(-1.9, 5.2, -0.4);
  sp.add(cyl(0.65, 0.65, 0.12, WOOD, 0, 0, 0, { seg: 18 }));
  sp.add(cyl(0.46, 0.46, 0.95, '#ffd76a', 0, 0.12, 0, { seg: 18 }));
  sp.add(cyl(0.65, 0.65, 0.12, WOOD, 0, 1.07, 0, { seg: 18 }));
  g.add(sp);
  g.userData.spool = sp;
  // 屋顶大纽扣：压在屋顶平台上，别悬在半空
  const bt = group(1.9, 5.06, -0.3);
  bt.add(cyl(0.72, 0.72, 0.16, '#8fd0f5', 0, -0.08, 0, { seg: 22 }));
  bt.add(torus(0.66, 0.09, '#a9dcf7', 0, 0, 0, { rx: Math.PI / 2 }));
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) bt.add(cyl(0.085, 0.085, 0.18, '#5aa9d6', x, -0.085, z, { seg: 8, ...ns }));
  bt.rotation.x = Math.PI / 2 - 0.3;
  g.add(bt);
  g.userData.spin3 = bt;
  return g;
}

export function shopBoutique() {
  const g = group();
  g.add(box(6.8, 0.3, 5.2, STONE_D, 0, 0, 0, { r: 0.1 }));
  g.add(box(6.2, 3.4, 4.6, '#fff1f5', 0, 0.25, 0, { r: 0.16 }));
  g.add(box(6.22, 0.7, 4.62, '#ffd9e4', 0, 0.25, 0, { r: 0.12 }));
  g.add(box(6.6, 0.36, 5, '#ffe9a8', 0, 3.6, 0, { r: 0.12 }));
  g.add(box(4.6, 1.5, 3.6, '#fff1f5', 0, 3.9, 0, { r: 0.14 }));
  g.add(frustum(2.2, 5, 1.3, '#ff8fb1', 0, 5.35, 0, { sz: 0.78 }));
  g.add(box(2.2, 0.16, 1.75, '#ffb3cb', 0, 6.65, 0, { r: 0.06 }));
  // 大蝴蝶结招牌
  const bow = group(0, 7.3, 0.2);
  bow.add(cbox(1.2, 0.9, 0.4, '#ff6f91', -0.68, 0, 0, { r: 0.2, rz: 0.3 }));
  bow.add(cbox(1.2, 0.9, 0.4, '#ff6f91', 0.68, 0, 0, { r: 0.2, rz: -0.3 }));
  bow.add(cbox(0.5, 0.6, 0.5, '#ffd76a', 0, 0, 0, { r: 0.18 }));
  g.add(bow);
  g.userData.bob = bow;
  const a = awning(5.6, 1.3, '#ffb3cb', '#fff6b8', 9);
  a.position.set(0, 2.75, 2.3);
  g.add(a);
  const d = door(1.2, 1.9, '#ff8fb1', '#ffe9a8');
  d.position.set(0, 0.28, 2.3);
  g.add(d);
  for (const sx of [-1, 1]) {
    g.add(cbox(1.7, 2, 0.12, WHITE, sx * 2, 1.6, 2.3, { r: 0.08 }));
    g.add(cbox(1.5, 1.8, 0.14, WIN(), sx * 2, 1.6, 2.3, { r: 0.06, ...ns }));
    const mq = group(sx * 2, 0.85, 2.45);
    mq.add(box(0.07, 0.4, 0.07, '#d9cfc5', 0, 0, 0));
    mq.add(frustum(0.4, 0.78, 0.55, sx < 0 ? '#9fe0c5' : '#b9a4f2', 0, 0.25, 0, { sz: 0.6 }));
    mq.add(box(0.38, 0.38, 0.22, sx < 0 ? '#ffffff' : '#ffe9a8', 0, 0.8, 0, { r: 0.08 }));
    mq.add(sph(0.09, '#d9cfc5', 0, 1.28, 0));
    g.add(mq);
    const w = windowBox(0.8, 0.7);
    w.position.set(sx * 1.2, 4.65, 1.82);
    g.add(w);
  }
  const s = signBoard('搭配小屋', '#f0679a');
  s.position.set(0, 3.82, 2.55);
  s.scale.setScalar(0.85);
  g.add(s);
  return g;
}

export function windmill() {
  const g = group();
  g.add(frustum(1.7, 2.8, 5, '#fff6ea', 0, 0, 0));
  g.add(frustum(1.9, 1.9, 0.3, '#ffd0de', 0, 5, 0));
  g.add(frustum(0.1, 2.3, 1.6, '#ff9fbd', 0, 5.3, 0));
  const d = door(0.8, 1.4, '#f58aa9');
  d.position.set(0, 0, 1.33);
  d.rotation.x = -0.11;
  g.add(d);
  const w = windowBox(0.6, 0.6);
  w.position.set(0, 3.2, 1.07);
  w.rotation.x = -0.11;
  g.add(w);
  const blades = group(0, 4.6, 1.25);
  blades.add(cyl(0.22, 0.22, 0.5, '#f0679a', 0, -0.25, 0, { seg: 12, rx: Math.PI / 2 }));
  for (let i = 0; i < 4; i++) {
    const b = group();
    b.add(cbox(0.14, 3.2, 0.1, WOOD, 0, 1.6, 0.2, { r: 0.04 }));
    b.add(cbox(0.9, 2.3, 0.06, i % 2 ? '#fff6ea' : '#ffd0de', 0.42, 2.0, 0.2, { r: 0.03 }));
    b.rotation.z = (i * Math.PI) / 2;
    blades.add(b);
  }
  g.add(blades);
  g.userData.blades = blades;
  return g;
}

function fountainWater(clock) {
  const parts = [
    new THREE.CylinderGeometry(2.36, 2.36, .055, 48).translate(0, .56, 0),
    new THREE.CylinderGeometry(1.18, 1.18, .055, 36).translate(0, 1.99, 0),
  ];
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4, x = Math.cos(a), z = Math.sin(a);
    const point = (r, y) => new THREE.Vector3(x * r, y, z * r);
    const arc = new THREE.QuadraticBezierCurve3(point(1.03, 2.01), point(1.72, 2.58), point(2.03, .56));
    const jet = new THREE.QuadraticBezierCurve3(point(.16, 2.7), point(.67, 3.24), point(.93, 1.98));
    parts.push(new THREE.TubeGeometry(arc, 10, .042, 5), new THREE.TubeGeometry(jet, 8, .027, 4));
  }
  const geo = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const water = mat('#4bc7d1', { rough: .4, emissive: '#51d8eb', ei: .18 }).clone();
  water.userData.customShader = true;
  water.customProgramCacheKey = () => 'nn-fountain';
  water.onBeforeCompile = (shader) => {
    shader.uniforms.uFountainTime = clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBasin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBasin = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFountainTime;\nvarying vec3 vBasin;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = vBasin.xz;
        float r = length(p);
        float t = uFountainTime;
        float wave = sin(r * 19. - t * 3. + sin(p.x * 6. + t) * cos(p.y * 5. - t));
        float rim = smoothstep(.90, 1., r / (vBasin.y < .6 ? 2.36 : 1.18));
        float jet = step(.60, vBasin.y) * (1. - step(1.955, vBasin.y)) + step(2.025, vBasin.y);
        float shine = .29 * smoothstep(.77, 1., wave) + .42 * rim + jet * (.5 + .22 * sin(t * 8. + vBasin.y * 8.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.81, 1., 1.), clamp(shine, 0., .98));`);
  };
  const mesh = new THREE.Mesh(geo, water);
  mesh.receiveShadow = true;
  return mesh;
}

function fountainStar() {
  const star = group(0, 3.47, 0);
  const gold = glow('#ffd977', '#ffbf49', .22, 1.5);
  const points = [[0,.68],[.135,.15],[.48,0],[.135,-.15],[0,-.68],[-.135,-.15],[-.48,0],[-.135,.15]];
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: .1, bevelThickness: .055, bevelSize: .036, bevelSegments: 1 });
  const spark = new THREE.Mesh(geo.translate(0, 0, -.05), gold);
  spark.castShadow = spark.receiveShadow = true;
  // 两个交叉的星面在转至侧面时仍有四芒轮廓，和外圈共用同一块发光材质。
  const cross = spark.clone();
  cross.rotation.y = Math.PI / 2;
  cross.scale.set(.92, .93, 1);
  star.add(spark, cross, torus(.54, .044, gold));
  return star;
}

export function fountainBig() {
  const g = group(), clock = { value: 0 }, brass = mat('#eabe78', { rough: .48, metal: .21 });
  const carve = (profile, material) => {
    const lathe = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48);
    const mesh = new THREE.Mesh(lathe, material.isMaterial ? material : mat(material));
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };
  carve([[2.69,0],[2.69,.14],[2.59,.2],[2.5,.27],[2.47,.48],[2.58,.56],[2.58,.63],[2.52,.69],[2.37,.69],[2.32,.62],[2.31,.41]], STONE);
  carve([[.82,.5],[.82,.69],[.59,.82],[.4,1.36],[.48,1.49],[1.16,1.75],[1.31,1.95],[1.31,2.02],[1.24,2.08],[1.16,2.08],[1.12,1.92]], STONE);
  carve([[2.6,.19],[2.6,.25],[2.52,.28]], brass);
  carve([[1.27,1.88],[1.34,1.94],[1.34,1.99],[1.3,2.02]], brass);
  g.add(cyl(.14, .3, .76, STONE, 0, 1.92, 0, { seg: 16 }));
  g.add(cyl(.25, .17, .14, brass, 0, 2.58, 0, { seg: 16 }));
  g.add(cyl(.55, .52, .1, brass, 0, 1.4, 0), fountainWater(clock));
  const star = fountainStar();
  g.add(star);
  g.userData.star = star;
  // 28 颗水滴合为单个 InstancedMesh（1 次绘制替代 28 次），直接写实例矩阵列分量，每帧零对象分配
  const DROP_N = 28, dm = mat('#c9f1fb', { rough: 0.1, opacity: 0.9 });
  const drops = new THREE.InstancedMesh(rboxGeo(0.11, 0.11, 0.11, 0.04), dm, DROP_N);
  drops.castShadow = drops.receiveShadow = false;
  drops.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 2.8);
  const dropCos = new Float32Array(DROP_N), dropSin = new Float32Array(DROP_N);
  const dropT0 = new Float32Array(DROP_N), dropSp = new Float32Array(DROP_N), dropTe = drops.instanceMatrix.array;
  for (let i = 0; i < DROP_N; i++) {
    const a = (i / DROP_N) * Math.PI * 2;
    dropCos[i] = Math.cos(a); dropSin[i] = Math.sin(a);
    dropT0[i] = i / DROP_N; dropSp[i] = (0.8 + (i % 5) * 0.06) * 0.6;
    dropTe[i * 16 + 15] = 1;
  }
  g.add(drops); g.userData.drops = drops;
  g.userData.tick = (t) => {
    clock.value = t;
    star.rotation.y = t * .8; star.position.y = 3.56 + Math.sin(t * 2) * .07;
    for (let i = 0; i < DROP_N; i++) {
      const u = (t * dropSp[i] + dropT0[i]) % 1, r = .23 + u * 1.83, s = 1 - u * .36, o = i * 16;
      dropTe[o] = dropTe[o + 5] = dropTe[o + 10] = s;
      dropTe[o + 12] = dropCos[i] * r; dropTe[o + 13] = 2.7 + u * (1.77 - 3.89 * u); dropTe[o + 14] = dropSin[i] * r;
    }
    drops.instanceMatrix.needsUpdate = true;
  };
  g.userData.tick(0);
  return g;
}

export function shippingBox() {
  const g = group();
  g.add(box(1.4, 0.7, 1.0, '#c4966d', 0, 0.04, 0, { r: 0.05 }), box(1.3, 0.04, 0.9, '#9c7458', 0, 0.76, 0, ns));
  // 一块块横木板，四角用竖料和铜角包起来
  for (let i = 0; i < 3; i++) {
    const tone = i % 2 ? '#dbb48d' : WOOD, y = 0.17 + i * 0.27;
    for (const side of [-1, 1]) g.add(cbox(1.46, 0.25, 0.07, tone, 0, y, side * 0.52, { r: 0.03 }), cbox(0.07, 0.25, 1.06, tone, side * 0.72, y, 0, { r: 0.03 }));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.13, 0.88, 0.13, WOOD_D, sx * 0.71, 0, sz * 0.51, { r: 0.04 }), cbox(0.16, 0.09, 0.16, '#e7c676', sx * 0.71, 0.86, sz * 0.51, { r: 0.035 }));
  // 箱盖向后掀开，内侧两道横档
  const lid = group(0, 0.88, -0.54); lid.rotation.x = -1.25;
  for (let i = 0; i < 4; i++) lid.add(cbox(1.5, 0.07, 0.26, i % 2 ? '#dbb48d' : WOOD, 0, 0.03, 0.14 + i * 0.265, { r: 0.028 }));
  for (const x of [-0.5, 0.5]) lid.add(cbox(0.12, 0.05, 1.0, WOOD_D, x, -0.02, 0.54, { r: 0.02 }));
  g.add(lid);
  for (const [id, x, z, scale, ry] of [['pumpkin', -0.4, 0.06, 0.95, 0.3], ['strawberry', 0.05, 0.2, 1, 1], ['pumpkin', 0.42, -0.14, 0.7, 2]]) { const crop = cropModel(id, 3); crop.position.set(x, 0.76, z); crop.rotation.y = ry; crop.scale.setScalar(scale); g.add(crop); }
  for (const [x, y, z, r, c] of [[0.42, 0.88, 0.24, 0.13, '#f2707f'], [0.22, 0.86, -0.12, 0.11, '#ffb06e'], [-0.06, 0.86, -0.22, 0.12, '#ff9fbd']]) g.add(sph(r, c, x, y, z), cyl(0.012, 0.012, 0.07, WOOD_D, x, y + r - 0.02, z, ns));
  const t = textPlane('出货箱', { color: '#ffffff', bg: '#f0679a', height: 0.36, size: 56 });
  t.position.set(0, 0.45, 0.565);
  g.add(t);
  return g;
}

export function boat() {
  const g = group();
  const lagoon = '#39889d', cream = '#fff3d9', coral = '#ee7665';
  g.add(frustum(2.58, 1.7, .86, lagoon, 0, -.22, 0, { sz: .5 }));
  g.add(frustum(2.64, 2.64, .12, cream, 0, .6, 0, { sz: .5 }));
  g.add(box(2.4, .045, 1.1, '#d9a979', 0, .71, 0));
  for (const side of [-1, 1]) {
    g.add(box(2.6, .1, .08, WOOD_D, 0, .72, side * .585, { r: .025 }));
    g.add(box(.34, .08, 1.05, cream, side * .91, .77, 0));
    for (const x of [-.74, 0, .74]) {
      g.add(cyl(.097, .097, .08, cream, x, .39, side * .605, { seg: 10, rx: Math.PI / 2 }));
      g.add(cyl(.06, .06, .09, lagoon, x, .385, side * .608, { seg: 10, rx: Math.PI / 2 }));
    }
  }
  g.add(cyl(.04, .06, 2.68, WOOD_D, 0, .7, 0, { seg: 10 }));
  g.add(box(2.44, .055, .055, WOOD_D, .02, .99, 0));
  const cloth = (coords, color) => {
    const shape = new THREE.Shape(coords.map(([x,y]) => new THREE.Vector2(x,y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: .034, bevelEnabled: false });
    const sail = new THREE.Mesh(geo.translate(0, 0, -.017), mat(color));
    sail.castShadow = sail.receiveShadow = true;
    g.add(sail);
  };
  cloth([[.04,3.08],[1.19,1.04],[.04,1.04]], cream);
  cloth([[-.04,2.73],[-.04,1.41],[-.87,1.41]], '#a5d9de');
  cloth([[-.04,1.41],[-.04,1.04],[-1.1,1.04],[-.87,1.41]], cream);
  cloth([[0,3.4],[-.73,3.41],[-.54,3.26],[-.73,3.14],[0,3.11]], coral);
  g.add(cbox(.33,.33,.047,coral,.4,1.67,0,{ rz: Math.PI / 4, r: .022 }));
  return g;
}

export function balloonAir() {
  const g = group();
  // 气囊由十二瓣竖向鼓起的布面拼成，上圆下收
  const cols = ['#ff9fbd', '#fff6ea', '#ffe27a', '#fff6ea', '#b9a4f2', '#fff6ea'];
  const profile = [[0.34, -1.95], [0.72, -1.5], [1.24, -0.86], [1.6, -0.1], [1.66, 0.42], [1.44, 1.04], [0.96, 1.5], [0.4, 1.72], [0.02, 1.78]].map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < 12; i++) {
    const gore = new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(16), 5, i / 12 * Math.PI * 2, Math.PI / 6);
    const p = gore.attributes.position;
    for (let k = 0; k < p.count; k++) { const puff = 1 + 0.045 * Math.sin((Math.floor(k / 17) / 5) * Math.PI); p.setX(k, p.getX(k) * puff); p.setZ(k, p.getZ(k) * puff); }
    gore.computeVertexNormals();
    const m = new THREE.Mesh(gore, mat(cols[i % 6], { side: THREE.DoubleSide }));
    m.position.y = 3.5; m.receiveShadow = false; g.add(m);
  }
  g.add(torus(0.36, 0.05, WOOD_D, 0, 1.56, 0, { rx: Math.PI / 2, ...ns }), sph(0.12, '#ff9fbd', 0, 5.3, 0, ns));
  // 藤编吊篮：两道横纹、软包边，四根吊绳收到气囊下口
  g.add(box(0.9, 0.62, 0.9, WOOD, 0, 0, 0, { r: 0.12, ...ns }), cbox(1.0, 0.13, 1.0, '#ffd0de', 0, 0.64, 0, { r: 0.06, ...ns }));
  for (const y of [0.16, 0.36]) g.add(cbox(0.95, 0.06, 0.95, WOOD_D, 0, y, 0, { r: 0.028, ...ns }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.018, 0.018, 0.98, WOOD_D, sx * 0.33, 0.64, sz * 0.33, { rz: sx * 0.16, rx: -sz * 0.16, ...ns }), cbox(0.16, 0.2, 0.14, '#fff1dc', sx * 0.5, 0.42, sz * 0.2, { r: 0.05, ...ns }));
  return g;
}

// 三角彩旗串（两点之间）
export function bunting(ax, ay, az, bx, by, bz, n = 9) {
  const g = group();
  const cols = ['#f38693', '#ffc869', '#85d4ba', '#d6b4e6', '#85c4e0'];
  const dip = Math.min(.81, Math.hypot(bx - ax, bz - az) * .1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const sag = Math.sin(t * Math.PI) * dip;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t - sag, z = az + (bz - az) * t;
    if (i > 0 && i < n) {
      const f = frustum(0.4, 0.01, 0.42, cols[i % cols.length], x, y - 0.42, z, { sz: 0.12, ...ns });
      f.position.y = y - 0.21;
      f.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI / 2;
      g.add(f);
    }
    if (i < n) {
      const t2 = (i + 1) / n;
      const x2 = ax + (bx - ax) * t2, y2 = ay + (by - ay) * t2 - Math.sin(t2 * Math.PI) * dip, z2 = az + (bz - az) * t2;
      const len = Math.hypot(x2 - x, y2 - y, z2 - z);
      const seg = cbox(0.03, 0.03, len, '#ffffff', (x + x2) / 2, (y + y2) / 2, (z + z2) / 2, { r: 0.01, ...ns });
      seg.lookAt(x2, y2, z2);
      g.add(seg);
    }
  }
  return g;
}

// ————————————————— 家园装饰（家具）—————————————————
// 每个函数返回以占地中心为原点的 Group；userData.tick(t) 为可选动画
export const DECOR_BUILD = {
  // 四套风格家具与赞助专属家具（js/models/style-sets.js）
  ...STYLE_SET_BUILD,
  ranch_coop: () => createRanchFurniture('ranch_coop'),
  ranch_barn: () => createRanchFurniture('ranch_barn'),
  ranch_hutch: () => createRanchFurniture('ranch_hutch'),
  ranch_fence: () => createRanchFurniture('ranch_fence'),
  ranch_gate: () => createRanchFurniture('ranch_gate'),
  ranch_trough: () => createRanchFurniture('ranch_trough'),
  ranch_hay: () => createRanchFurniture('ranch_hay'),
  ranch_sign: () => createRanchFurniture('ranch_sign'),
  ranch_picnic: () => createRanchFurniture('ranch_picnic'),
  ranch_cookstation: () => createRanchFurniture('ranch_cookstation'),
  ranch_flower: () => createRanchFurniture('ranch_flower'),
  ranch_lantern: () => createRanchFurniture('ranch_lantern'),
  // 金穗丰收车（丰收之年成就专属）：木轮推车满载南瓜、麦穗与向日葵，车头挂着「丰」字小旗
  harvest_cart() {
    const g = group();
    g.add(cbox(1.5, 0.12, 0.82, WOOD_D, 0, 0.42, 0, { r: 0.04 }));
    for (const sz of [-1, 1]) g.add(cbox(1.5, 0.26, 0.07, WOOD, 0, 0.6, sz * 0.38, { r: 0.03 }));
    for (const sx of [-1, 1]) g.add(cbox(0.07, 0.26, 0.82, WOOD, sx * 0.72, 0.6, 0, { r: 0.03 }));
    for (const sx of [-0.5, 0.5]) for (const sz of [-1, 1]) {
      g.add(cyl(0.26, 0.26, 0.07, WOOD_D, sx, 0.26, sz * 0.46, { seg: 16, rx: Math.PI / 2 }));
      g.add(cyl(0.08, 0.08, 0.09, '#f6c85f', sx, 0.26, sz * 0.46, { seg: 10, rx: Math.PI / 2 }));
    }
    for (const sz of [-1, 1]) g.add(cbox(0.6, 0.05, 0.05, WOOD_D, 1.02, 0.5, sz * 0.24, { r: 0.02, rz: 0.25 }));
    const load = [['pumpkin', -0.42, -0.14, 0], ['pumpkin', 0.1, 0.16, 1.1], ['sunflower', 0.46, -0.16, 0.4], ['wheat', -0.06, -0.18, 0.8], ['wheat', 0.42, 0.18, 2.2], ['sunflower', -0.46, 0.2, 1.8]];
    for (const [id, x, z, ry] of load) { const c = cropModel(id, 3); c.position.set(x, 0.48, z); c.rotation.y = ry; c.scale.setScalar(id === 'pumpkin' ? 1.15 : 0.95); g.add(c); }
    g.add(box(0.04, 0.7, 0.04, WOOD_D, -0.74, 0.72, 0.4, { r: 0.015 }));
    g.add(cbox(0.3, 0.2, 0.02, '#e84868', -0.6, 1.28, 0.4, { r: 0.03 }));
    const flag = textPlane('丰', { color: '#fff6dc', height: 0.16, size: 72 }); flag.position.set(-0.6, 1.28, 0.415); g.add(flag);
    return g;
  },
  bench() {
    const g = group();
    // 白漆铸件支架：前后腿、弯扶手和椅背立柱
    for (const sx of [-1, 1]) {
      const x = sx * 0.8;
      g.add(cyl(0.045, 0.032, 0.5, WHITE, x, 0, 0.2), cyl(0.045, 0.032, 0.5, WHITE, x, 0, -0.22, { rx: 0.05 }), cbox(0.07, 0.06, 0.52, WHITE, x, 0.47, 0, { r: 0.025 }));
      g.add(cbox(0.07, 0.6, 0.07, WHITE, x, 0.74, -0.25, { r: 0.03, rx: -0.12 }), cyl(0.026, 0.026, 0.24, WHITE, x, 0.49, 0.19), cbox(0.09, 0.05, 0.5, WHITE, x, 0.75, -0.02, { r: 0.024 }), sph(0.045, WHITE, x, 0.75, 0.24));
    }
    for (let i = 0; i < 4; i++) g.add(cbox(1.8, 0.055, 0.115, i % 2 ? '#ffd0de' : '#ffb3cb', 0, 0.53, -0.18 + i * 0.13, { r: 0.022 }));
    for (let i = 0; i < 3; i++) g.add(cbox(1.8, 0.115, 0.05, i % 2 ? '#ffd0de' : '#ffb3cb', 0, 0.68 + i * 0.14, -0.22 - i * 0.017, { r: 0.022, rx: -0.12 }));
    // 全镇的长椅只留三种材质，静态合并后每把三次绘制
    g.add(setShadow(heart(0.14, WHITE, 0, 0.83, -0.2, 0.03)));
    return g;
  },
  ...HOUSE_FURNITURE_BUILD,
};

export function buildDecor(id) {
  const baseId=FABRIC_DECOR_MAP[id]||id;
  const g = baseId.startsWith('yard_') ? buildYardBuilding(baseId) : (HOUSE_FURNITURE_BUILD[baseId] || DECOR_BUILD[baseId])();
  if(baseId==='rug'||baseId==='picnic') {
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(baseId==='rug'?2.4:1.84,baseId==='rug'?1.4:1.84),new THREE.MeshStandardMaterial({color:'#fff8ee',roughness:1,side:THREE.DoubleSide}));
    plane.rotation.x=-Math.PI/2;plane.position.y=baseId==='rug'?0.085:0.065;plane.name='dye-textile-surface';plane.visible=false;g.add(plane);
    if(baseId==='rug')for(const child of g.children)if(child!==plane&&child.position.y>0.04)child.name='dye-textile-detail';
  }
  g.userData.fabricDefault=dyeDecorPreset(id);
  if(g.userData.fabricDefault)applyDecorFabric(g,{id});
  g.userData.decorId = id;
  g.userData.applyVariant = (entry) => applyDecorVariant(g, entry);
  return g;
}

// 为摆件应用色盘换色（J4）、花瓶插花（J3）或画架主题（J3），复用 mat 缓存材质以支持静态合批。
const SWATCH_HEX = [null, '#ff9fbd', '#8fd6b8'];
export function applyDecorVariant(root, entry) {
  if (!root || !entry) return;
  if(applyDecorFabric(root,entry))return;
  if (entry.id === 'flower_vase' && entry.flower) {
    let holder = null;
    root.traverse((n) => { if (n.name === 'vase-flower-holder') holder = n; });
    const fKey = `${entry.flower}:${entry.flower2 || ''}:${entry.vasePlace || 'low'}`;
    if (holder && VASE_TONES[entry.flower] && holder.userData.flowerId !== fKey) {
      holder.clear();
      holder.add(vaseBouquet(entry.flower, entry.flower2 || ''));
      holder.scale.y = entry.vasePlace === 'high' ? 1.18 : 1.0;
      holder.userData.flowerId = fKey;
    }
  }
  if ((entry.id === 'photo_frame' || entry.id === 'easel') && (entry.photo !== undefined || entry.frameBorder)) {
    const theme = PHOTO_THEMES[photoThemeIndex(entry.photo)];
    const borderHex = entry.frameBorder === 'gold' ? '#e5b84b' : entry.frameBorder === 'wood' ? '#8c6239' : '#fff8ee';
    root.traverse((n) => {
      if (theme && n.name === 'frame-sky') n.material = mat(theme.sky, { rough: 0.6 });
      if (theme && n.name === 'frame-hill') n.material = mat(theme.hill, { rough: 0.6 });
      if (theme && n.name === 'frame-sun') n.material = mat(theme.sun, { emissive: theme.sun, ei: 0.35 });
      if (borderHex && n.name === 'frame-border') n.material = mat(borderHex, { rough: entry.frameBorder === 'gold' ? 0.3 : 0.7, metal: entry.frameBorder === 'gold' ? 0.4 : 0.05 });
    });
  }
  const swatchIdx = Number(entry.swatch || 0);
  const target = root._furnitureShape?.model || root;
  if ((target.userData.appliedSwatch || 0) === swatchIdx) return;
  target.userData.appliedSwatch = swatchIdx;
  const toneHex = SWATCH_HEX[swatchIdx];
  const mainTone = toneHex ? new THREE.Color(toneHex) : null;
  target.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.material?.color) return;
    if (!mesh.userData._origMat) mesh.userData._origMat = mesh.material;
    if (!mainTone) {
      mesh.material = mesh.userData._origMat;
      return;
    }
    const baseMat = mesh.userData._origMat;
    const hsl = {};
    baseMat.color.getHSL(hsl);
    if (hsl.s > 0.14 && hsl.l > 0.25 && hsl.l < 0.94) {
      const hex = '#' + new THREE.Color(baseMat.color).lerp(mainTone, 0.58).getHexString();
      mesh.material = mat(hex, { rough: baseMat.roughness, metal: baseMat.metalness, opacity: baseMat.opacity, side: baseMat.side });
    }
  });
}

// 农场旁的回收小铺：收作物和闲置家具
export function shopRecycle() {
  const g = group();
  g.add(box(5.6, 0.26, 3.8, STONE_D, 0, 0, -0.2, { r: 0.1 }));
  g.add(box(5, 2.6, 3, '#f3fbf4', 0, 0.22, -0.3, { r: 0.14 }));
  g.add(box(5.02, 0.6, 3.02, '#bfe8cf', 0, 0.22, -0.3, { r: 0.1 }));
  roofSlabs(g, 5.8, 1.7, 3.8, 2.75, '#6fcf9f', '#f3fbf4', 5);
  const a = awning(3.2, 1.1, '#6fcf9f', '#ffffff', 5);
  a.position.set(0.6, 2.2, 1.2);
  g.add(a);
  const d = door(0.9, 1.6, '#4fb98a');
  d.position.set(-1.6, 0.24, 1.2);
  g.add(d);
  // 收货柜台与台秤
  g.add(box(2.6, 0.9, 0.7, WOOD, 0.7, 0.2, 1.5, { r: 0.07 }));
  g.add(box(2.8, 0.1, 0.9, WOOD_D, 0.7, 1.1, 1.5, { r: 0.04 }));
  g.add(box(0.5, 0.14, 0.4, '#d9dfe8', 1.3, 1.2, 1.5, { r: 0.04 }));
  g.add(cyl(0.3, 0.3, 0.05, '#eef2f6', 1.3, 1.5, 1.5, { seg: 16 }));
  g.add(box(0.06, 0.2, 0.06, '#aab4c0', 1.3, 1.32, 1.5));
  g.add(cbox(0.3, 0.26, 0.3, '#ff9a4a', 1.3, 1.68, 1.5, { r: 0.1 }));
  g.add(cbox(0.24, 0.2, 0.24, '#f2546b', 0.2, 1.3, 1.5, { r: 0.08 }));
  g.add(cbox(0.2, 0.16, 0.2, '#ffd24f', 0.5, 1.28, 1.6, { r: 0.07 }));
  // 麻袋与木箱
  for (const [x, z, c] of [[2.6, 1.6, '#e9d8b5'], [3.0, 1.0, '#dcc79c']]) {
    g.add(cbox(0.6, 0.7, 0.5, c, x, 0.35, z, { r: 0.2 }));
    g.add(cbox(0.2, 0.12, 0.2, '#b98b6b', x, 0.76, z, { r: 0.05 }));
  }
  g.add(box(0.8, 0.6, 0.7, WOOD, -2.9, 0, 1.3, { r: 0.06 }));
  g.add(cbox(0.36, 0.3, 0.36, LEAF, -2.9, 0.75, 1.3, { r: 0.1 }));
  const s = signBoard('回收小铺', '#3fa77a');
  s.position.set(0, 3.2, 1.72);
  s.scale.setScalar(0.72);
  g.add(s);
  // 屋顶的循环箭头标志
  const mk = group(0, 5.0, 0.2);
  for (let i = 0; i < 3; i++) {
    const b = group();
    b.add(cbox(0.7, 0.2, 0.2, '#ffffff', 0, 0.42, 0, { r: 0.07 }));
    b.add(frustum(0.02, 0.36, 0.3, '#ffffff', 0.42, 0.27, 0, { sz: 0.55, rz: -Math.PI / 2 }));
    b.rotation.z = (i / 3) * Math.PI * 2;
    mk.add(b);
  }
  g.add(mk);
  g.userData.rotor = mk;
  g.userData.tick = (t) => (mk.rotation.z = -t * 0.8);
  return g;
}
