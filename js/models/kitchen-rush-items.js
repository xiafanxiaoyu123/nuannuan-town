// 奇妙料理屋（格子厨房）手里与台面上的物品模型：食材、锅、盘子、脏盘、灭火器。
// 设计约束——俯视镜头下一眼分清状态，不靠头顶文字：
//   生食材 = 整颗站立的完整轮廓；切好的 = 平铺在小木碟里的片/丝/圈（统一的“木碟”就是“已切”的记号）。
//   锅 = 空锅露出锅底与三个空格；加料中 = 清水 + 漂着的生料块；三份齐了 = 汤色变浓并冒泡；
//        熟了 = 浓稠亮汤 + 奶油旋纹 + 香草 + 插着汤勺；糊了 = 焦黑结壳、锅身熏黑。
//   盘子 = 凑齐任一菜谱时盘沿变金并插一面小旗；只装了一半的盘子保持素白盘沿。
//   脏盘 = 带酱渍与残渣，和干净白盘的蓝边形成对比。
// 纯模型：只依赖几何工具与菜谱数据，不读游戏状态。几何与材质走 kit 的缓存，重复创建不新增 GPU 资源。
import { THREE, cbox, cyl, sph, torus, group, mat } from '../core/kit.js';
import { KR_INGREDIENTS, KR_RECIPES } from '../shared/kitchen-rush-levels.js';

const _c = new THREE.Color(), _shadeCache = new Map();
export const shade = (hex, k) => {
  const key = `${hex}|${k}`;
  if (!_shadeCache.has(key)) _shadeCache.set(key, '#' + _c.set(hex).offsetHSL(0, 0, k).getHexString());
  return _shadeCache.get(key);
};
const mix = (a, b, t) => '#' + _c.set(a).lerp(new THREE.Color(b), t).getHexString();
const ingColor = (id) => KR_INGREDIENTS[id]?.color || '#cccccc';
const flat = { cast: false };
// 开口锅身：普通圆柱带顶盖，会把锅里的东西整片挡住——旧版锅分不清状态就是这个原因。
const _openGeo = new Map();
export function openCyl(rt, rb, h, color, y, o = {}) {
  const key = `${rt}|${rb}|${h}`;
  if (!_openGeo.has(key)) _openGeo.set(key, new THREE.CylinderGeometry(rt, rb, h, 22, 1, true));
  const m = new THREE.Mesh(_openGeo.get(key), mat(color, { ...o, side: THREE.DoubleSide }));
  m.position.y = y + h / 2; m.castShadow = true; m.receiveShadow = true;
  return m;
}
const squash = (m, sx, sy, sz = sx) => { m.scale.set(sx, sy, sz); return m; };

// 各食材在汤里、盘里的“熟色”，比生食材的展示色更暖更饱满
const SOUP_COLOR = { tomato: '#e2462f', onion: '#e8c67a', mushroom: '#a9744a', lettuce: '#7fbf63', fish: '#f3d7b8', rice: '#fff8e6' };
const CHUNK_COLOR = { tomato: '#f0544f', onion: '#f3e6f7', mushroom: '#d8b48f', lettuce: '#6fcf9f', fish: '#ffb3a0', rice: '#fffaf0' };

// —— 生食材：完整轮廓 ——
const RAW = {
  tomato: (g) => {
    g.add(squash(sph(0.23, '#ef4b43', 0, 0.2, 0), 1, 0.84), sph(0.06, '#ff9f92', -0.08, 0.3, 0.1, flat));
    for (let i = 0; i < 5; i++) g.add(cbox(0.13, 0.025, 0.045, '#3f9f58', Math.cos(i * 1.257) * 0.06, 0.385, Math.sin(i * 1.257) * 0.06, { r: 0.01, ry: -i * 1.257, cast: false }));
    g.add(cyl(0.018, 0.024, 0.07, '#2f7a43', 0, 0.38, 0, { seg: 6, cast: false }));
  },
  onion: (g) => {
    g.add(squash(sph(0.21, '#e7d2f1', 0, 0.2, 0), 1, 0.95));
    for (let i = 0; i < 3; i++) g.add(torus(0.2, 0.007, '#b98dcc', 0, 0.2, 0, { ry: i * 1.047, cast: false }));
    g.add(cyl(0.01, 0.07, 0.13, '#c79a5e', 0, 0.37, 0, { seg: 8, cast: false }));
    for (const [x, z] of [[-0.04, 0], [0.03, 0.03], [0.02, -0.04]]) g.add(cyl(0.008, 0.008, 0.06, '#eadbb8', x, -0.02, z, { seg: 4, cast: false }));
  },
  mushroom: (g) => {
    g.add(cyl(0.075, 0.09, 0.2, '#f6ecdc', 0, 0, 0, { seg: 12 }), torus(0.08, 0.018, '#efe1c9', 0, 0.16, 0, { rx: Math.PI / 2, cast: false }));
    g.add(squash(sph(0.24, '#b8794c', 0, 0.2, 0), 1, 0.58));
    for (const [x, z] of [[0.08, 0.06], [-0.1, 0.02], [0.02, -0.12], [-0.03, 0.12]]) g.add(squash(sph(0.035, '#fff4e4', x, 0.32, z, flat), 1, 0.5));
  },
  lettuce: (g) => {
    const tones = ['#4fb877', '#6fcf9f', '#8fdcae', '#5cc285', '#a8ebc6'];
    [[0, 0.17, 0, 0.21], [-0.1, 0.2, 0.06, 0.15], [0.1, 0.21, -0.04, 0.15], [0.02, 0.26, 0.1, 0.13], [-0.03, 0.3, -0.06, 0.12]]
      .forEach(([x, y, z, r], i) => g.add(squash(sph(r, tones[i], x, y, z), 1, 0.8)));
    g.add(cbox(0.03, 0.2, 0.012, '#e7f7dd', 0, 0.24, 0.17, { r: 0.006, rx: -0.3, cast: false }));
  },
  fish: (g) => {
    g.add(squash(sph(0.2, '#7fbfe6', 0, 0.13, 0), 1.35, 0.6, 0.62), squash(sph(0.15, '#e9f6fc', 0.02, 0.09, 0), 1.2, 0.4, 0.5));
    g.add(cbox(0.14, 0.2, 0.03, '#5a9fcb', -0.33, 0.13, 0, { r: 0.02, rz: 0.5 }), cbox(0.14, 0.2, 0.03, '#5a9fcb', -0.33, 0.13, 0, { r: 0.02, rz: -0.5 }));
    g.add(cbox(0.16, 0.08, 0.02, '#5a9fcb', -0.02, 0.26, 0, { r: 0.015, rz: -0.25, cast: false }));
    for (const s of [-1, 1]) g.add(sph(0.035, '#ffffff', 0.19, 0.16, s * 0.1, flat), sph(0.02, '#2d2228', 0.205, 0.16, s * 0.115, flat));
    for (let i = 0; i < 3; i++) g.add(torus(0.1 - i * 0.012, 0.006, '#9ccfea', -0.04 - i * 0.07, 0.13, 0, { ry: Math.PI / 2, cast: false }));
  },
  rice: (g) => {
    g.add(cyl(0.2, 0.24, 0.34, '#e8cfa0', 0, 0, 0, { seg: 12 }), torus(0.17, 0.025, '#b88a52', 0, 0.36, 0, { rx: Math.PI / 2, cast: false }));
    g.add(cyl(0.21, 0.17, 0.08, '#e8cfa0', 0, 0.37, 0, { seg: 12 }));
    for (const [x, z] of [[0, 0], [0.06, 0.04], [-0.05, 0.05], [0.02, -0.06], [-0.06, -0.03]]) g.add(sph(0.05, '#fffaf0', x, 0.46, z, flat));
    g.add(cbox(0.2, 0.14, 0.01, '#fff3d6', 0, 0.16, 0.23, { r: 0.02, cast: false }), cbox(0.1, 0.02, 0.012, '#c06a3a', 0, 0.18, 0.236, flat), cbox(0.02, 0.09, 0.012, '#c06a3a', 0, 0.16, 0.236, flat));
  },
};

// —— 切好的食材：统一放在小木碟里，碟里是片 / 圈 / 丝 ——
const CUT = {
  tomato: (g) => [[-0.08, 0.04, 0], [0.07, 0.07, 0.6], [0, 0.1, -0.1, 1.2]].forEach(([x, z, ry = 0, y = 0]) => {
    const s = group(x, 0.08 + y * 0.02, z);
    s.add(cyl(0.1, 0.1, 0.035, '#e8433a', 0, 0, 0, { seg: 14, cast: false }), cyl(0.075, 0.075, 0.037, '#ff8a76', 0, 0.001, 0, { seg: 14, cast: false }));
    for (let i = 0; i < 4; i++) s.add(sph(0.012, '#ffe08a', Math.cos(i * 1.57 + ry) * 0.04, 0.04, Math.sin(i * 1.57 + ry) * 0.04, flat));
    s.rotation.set(-0.15, ry, 0.12); g.add(s);
  }),
  onion: (g) => [[-0.07, 0.04, 0.09], [0.07, 0.03, 0.07], [0, -0.08, 0.06], [0.02, 0.02, 0.05]].forEach(([x, z, r], i) =>
    g.add(torus(r, 0.018, i % 2 ? '#f3e6f7' : '#e1c6ee', x, 0.1 + i * 0.012, z, { rx: Math.PI / 2 - 0.12, cast: false }))),
  mushroom: (g) => [[-0.09, 0.02, 0.4], [0.06, 0.05, -0.3], [0, -0.08, 0.9]].forEach(([x, z, ry]) => {
    const s = group(x, 0.09, z);
    s.add(squash(sph(0.08, '#d8b48f', 0, 0.02, 0, flat), 1, 0.35, 0.55), cbox(0.05, 0.03, 0.09, '#f6ecdc', 0, 0.01, 0.06, { r: 0.01, cast: false }));
    s.rotation.y = ry; g.add(s);
  }),
  lettuce: (g) => [0, 0.6, 1.2, 1.9, 2.5, 3.1].forEach((ry, i) =>
    g.add(cbox(0.2, 0.02, 0.045, i % 2 ? '#6fcf9f' : '#a8ebc6', Math.cos(ry) * 0.04, 0.08 + i * 0.012, Math.sin(ry) * 0.04, { r: 0.01, ry, cast: false }))),
  fish: (g) => [-0.09, 0, 0.09].forEach((x, i) => {
    const s = group(x, 0.09 + (i === 1 ? 0.02 : 0), 0);
    s.add(cbox(0.08, 0.04, 0.2, '#ff9f86', 0, 0, 0, { r: 0.015, cast: false }));
    for (const z of [-0.05, 0, 0.05]) s.add(cbox(0.082, 0.042, 0.008, '#fff1ea', 0, 0, z, { r: 0.002, ry: 0.3, cast: false }));
    s.rotation.set(0, 0.25, 0.1); g.add(s);
  }),
};
// 各食材切好后的片/圈/丝（不含木碟），bistro 切到一半时取用
export { CUT as CUT_SLICES };
// 切好的食材：小木碟 + 片/圈/丝。bistro 的案板也用它，两种料理玩法“已切”的样子一致。
export function choppedMesh(id, extraCuts = {}) {
  const g = group(); prepDish(g); (extraCuts[id] || CUT[id] || CUT.tomato)(g); return g;
}
function prepDish(g) {
  g.add(cyl(0.25, 0.2, 0.06, '#c98f55', 0, 0, 0, { seg: 16 }), cyl(0.22, 0.22, 0.012, '#e3b47c', 0, 0.055, 0, { seg: 16, cast: false }));
}

function ingMesh(id, chopped, cut = 0) {
  const g = group();
  if (chopped) return choppedMesh(id);
  if (cut > 0) return halfChoppedMesh(id, cut);
  (RAW[id] || ((x) => x.add(cbox(0.3, 0.3, 0.3, ingColor(id), 0, 0.15, 0, { r: 0.08 }))))(g);
  return g;
}
// 案板上切到一半（cut = 1 / 2）：整颗食材缩到左边、越切越小，切下来的片在右边越堆越多。
// 片取自同一份“切好”的造型，只是还没装碟；切满后才换成木碟（已切）。
export const cutStep = (frac) => (frac <= 0 ? 0 : frac < 0.5 ? 1 : 2);
function halfChoppedMesh(id, cut) {
  return partialCutMesh((g) => (RAW[id] || ((x) => x.add(cbox(0.3, 0.3, 0.3, ingColor(id), 0, 0.15, 0, { r: 0.08 }))))(g), CUT[id] || CUT.tomato, cut);
}
// 通用“切到一半”：buildRaw 往组里画整颗，buildCut 往组里画全部切片；bistro 案板也用它
export function partialCutMesh(buildRaw, buildCut, cut) {
  const g = group();
  const whole = group(-0.12, 0, 0);
  buildRaw(whole);
  const k = cut === 1 ? 0.8 : 0.55;
  whole.scale.set(k, 1, k);
  // 切面：一块浅色截面贴在整颗的右侧，表示刀已经下去了
  whole.add(cbox(0.03, 0.22, 0.26, '#fff4e6', 0.17, 0.13, 0, { r: 0.01, cast: false }));
  g.add(whole);
  const pieces = group(); buildCut(pieces);
  const keep = Math.max(1, Math.round(pieces.children.length * (cut === 1 ? 0.34 : 0.67)));
  const slices = group(0.14, -0.05, 0);
  pieces.children.slice(0, keep).forEach((m) => slices.add(m));
  g.add(slices);
  return g;
}

// —— 锅：状态都画在锅里 ——
export const potStage = (pot) => {
  if (pot.burnt) return 'burnt';
  if (pot.done) return 'done';
  if (!pot.items.length) return 'empty';
  return pot.items[0] === 'rice' || pot.items.length >= 3 ? 'cooking' : 'filling';
};
function potMesh(pot) {
  const g = group(), stage = potStage(pot), burnt = stage === 'burnt';
  const isRice = pot.items[0] === 'rice', slots = isRice ? 1 : 3, first = pot.items[0];
  const body = burnt ? '#6d6670' : '#dfe6ee', rim = burnt ? '#4a444c' : '#b9c4cf';
  g.add(openCyl(0.34, 0.29, 0.34, body, 0, { rough: 0.45, metal: 0.25 }), torus(0.34, 0.032, rim, 0, 0.34, 0, { rx: Math.PI / 2 }));
  g.add(cyl(0.29, 0.29, 0.03, burnt ? '#2a2326' : '#8f9ba8', 0, 0, 0, { seg: 20, cast: false }));
  for (const s of [-1, 1]) g.add(cbox(0.13, 0.05, 0.08, '#5b4252', s * 0.41, 0.27, 0, { r: 0.025 }));
  g.add(potFill(stage, {
    color: SOUP_COLOR[first] || ingColor(first), rice: isRice, fill: isRice ? 1 : pot.items.length / 3,
    chunks: pot.items.map((id) => CHUNK_COLOR[id] || ingColor(id)), tomatoDot: first === 'tomato',
  }));
  // 锅沿正前方的三个份数格：空格是灰圈，放入后变成实心彩点
  for (let i = 0; i < slots; i++) {
    const x = slots === 1 ? 0 : -0.15 + i * 0.15, id = pot.items[i];
    if (id && !burnt) g.add(sph(0.06, CHUNK_COLOR[id] || ingColor(id), x, 0.42, 0.33, flat), torus(0.06, 0.012, '#ffffff', x, 0.42, 0.33, flat));
    else if (!burnt) g.add(torus(0.055, 0.016, '#8d99a6', x, 0.42, 0.33, flat));
  }
  return g;
}
// 锅里的内容，以“锅内径 0.3、锅高 0.34”为单位；更大的锅（bistro 炉灶）整体放大即可复用。
// stage: empty | filling | cooking | done | over（熟过头、快糊） | burnt
export function potFill(stage, { color = '#f0544f', chunks = [], fill = 1, rice = false, tomatoDot = false } = {}) {
  const g = group();
  if (stage === 'empty') return g;
  if (stage === 'burnt') {
    g.add(cyl(0.29, 0.29, 0.03, '#1f1a1c', 0, 0.2, 0, { seg: 18, cast: false }), torus(0.29, 0.02, '#3b3133', 0, 0.3, 0, { rx: Math.PI / 2, cast: false }));
    for (const [x, z, r] of [[-0.1, 0.06, 0.07], [0.09, -0.05, 0.06], [0.02, 0.12, 0.05], [0.12, 0.1, 0.04]]) g.add(squash(sph(r, '#2e2729', x, 0.23, z, flat), 1, 0.55));
    return g;
  }
  const surfY = 0.1 + fill * 0.16, cooked = stage === 'done' || stage === 'over';
  const liquid = stage === 'over' ? shade(color, -0.12) : cooked ? color : stage === 'cooking' ? mix('#d7ecf6', color, rice ? 0.35 : 0.6) : mix('#cfe8f5', color, 0.18);
  g.add(cyl(0.29, 0.29, 0.035, mat(liquid, { rough: cooked ? 0.25 : 0.4 }), 0, surfY, 0, { seg: 20, cast: false }));
  if (cooked) addDoneTopping(g, surfY, rice, tomatoDot);
  if (stage === 'over') {
    // 熟过头：大泡翻滚、锅沿结出一圈焦边，提醒赶紧盛出
    for (const [x, z, r] of [[-0.1, 0.08, 0.06], [0.12, -0.02, 0.05], [-0.02, -0.12, 0.045]]) g.add(squash(sph(r, shade(color, 0.12), x, surfY + 0.02, z, flat), 1, 0.7));
    g.add(torus(0.28, 0.018, shade(color, -0.3), 0, surfY + 0.02, 0, { rx: Math.PI / 2, cast: false }));
  }
  if (cooked) return g;
  // 还没熟：看得见一块块生料漂在水里；料齐了开始冒泡
  chunks.forEach((c, i) => {
    const a = i * 2.1 + 0.4;
    g.add(cbox(0.085, 0.05, 0.085, c, Math.cos(a) * 0.14, surfY + 0.035, Math.sin(a) * 0.14, { r: 0.015, ry: a, cast: false }));
  });
  if (rice) for (let k = 0; k < 6; k++) g.add(sph(0.03, '#fffaf0', Math.cos(k) * 0.16, surfY + 0.03, Math.sin(k) * 0.16, flat));
  if (stage === 'cooking') for (const [x, z, r] of [[-0.12, -0.08, 0.04], [0.1, 0.1, 0.035], [0.02, -0.15, 0.03], [-0.04, 0.05, 0.028], [0.16, -0.06, 0.025]]) g.add(sph(r, mix(liquid, '#ffffff', 0.5), x, surfY + 0.025, z, flat));
  return g;
}
function addDoneTopping(g, surfY, isRice, tomatoDot) {
  if (isRice) {
    for (const [x, z] of [[0, 0], [0.1, 0.05], [-0.09, 0.06], [0.05, -0.1], [-0.07, -0.08], [0.15, -0.04]]) g.add(sph(0.075, '#fffdf6', x, surfY + 0.04, z, flat));
    g.add(cbox(0.08, 0.02, 0.32, '#e3b47c', 0.12, surfY + 0.14, 0.05, { r: 0.01, rx: 0.9, ry: 0.5, cast: false }));
    return;
  }
  g.add(torus(0.12, 0.016, '#fff6e8', 0.02, surfY + 0.022, 0.02, { rx: Math.PI / 2, cast: false }), torus(0.06, 0.012, '#fff6e8', 0.04, surfY + 0.024, 0.03, { rx: Math.PI / 2, cast: false }));
  for (const [x, z, ry] of [[-0.1, -0.08, 0.3], [-0.06, -0.12, 1.4], [-0.13, -0.12, 2.3]]) g.add(cbox(0.07, 0.012, 0.035, '#3dbb6c', x, surfY + 0.03, z, { r: 0.008, ry, cast: false }));
  // 汤勺：熟了、可以盛了
  g.add(cyl(0.07, 0.05, 0.04, '#c4ced8', 0.13, surfY + 0.01, 0.06, { seg: 10, cast: false, metal: 0.4, rough: 0.35 }));
  g.add(cbox(0.03, 0.03, 0.42, '#c4ced8', 0.2, surfY + 0.16, -0.06, { r: 0.012, rx: 0.85, ry: -0.5, cast: false, metal: 0.4, rough: 0.35 }));
  if (tomatoDot) g.add(sph(0.025, '#fffaf0', -0.02, surfY + 0.03, 0.12, flat));
}

// —— 盘子 ——
const recipeOf = (items) => {
  const key = [...items].sort().join('|');
  return Object.values(KR_RECIPES).find((r) => [...r.plate].sort().join('|') === key) || null;
};
const PLATED = {
  soup: (g, id, x) => {
    g.add(cyl(0.2, 0.14, 0.15, '#fffaf2', x, 0.04, 0, { seg: 16 }), torus(0.195, 0.016, '#f1dfcc', x, 0.19, 0, { rx: Math.PI / 2, cast: false }));
    g.add(cyl(0.18, 0.18, 0.02, mat(SOUP_COLOR[id] || ingColor(id), { rough: 0.25 }), x, 0.165, 0, { seg: 16, cast: false }));
    g.add(torus(0.07, 0.012, '#fff6e8', x + 0.02, 0.19, 0.01, { rx: Math.PI / 2, cast: false }), cbox(0.06, 0.012, 0.03, '#3dbb6c', x - 0.07, 0.19, -0.06, { r: 0.006, ry: 0.5, cast: false }));
  },
  rice: (g, x) => {
    g.add(squash(sph(0.15, '#fffdf6', x, 0.07, 0), 1, 0.65));
    for (const [dx, dz] of [[0.03, 0.05], [-0.05, 0.02], [0.02, -0.06]]) g.add(cbox(0.014, 0.008, 0.024, '#2d2228', x + dx, 0.165, dz, { r: 0.003, ry: dx * 20, cast: false }));
  },
  lettuce: (g, x) => [[0, 0, 0.13], [0.08, 0.05, 0.1], [-0.07, 0.06, 0.1], [0.02, -0.08, 0.09]].forEach(([dx, dz, r], i) =>
    g.add(squash(sph(r, i % 2 ? '#8fdcae' : '#5cc285', x + dx, 0.07, dz, flat), 1, 0.35))),
  tomato: (g, x) => [0.3, 1.9, 3.5].forEach((ry) =>
    g.add(squash(sph(0.07, '#e8433a', x + Math.cos(ry) * 0.06, 0.1, Math.sin(ry) * 0.06, flat), 1.4, 0.55, 0.8))),
  fish: (g, x) => [-0.06, 0.02, 0.1].forEach((dz) => {
    g.add(cbox(0.2, 0.05, 0.07, '#ff9f86', x, 0.08, dz, { r: 0.02, ry: 0.4, cast: false }), cbox(0.2, 0.052, 0.012, '#fff1ea', x, 0.08, dz, { r: 0.004, ry: 0.4, cast: false }));
  }),
};
function plateMesh(plate) {
  const g = group(), recipe = recipeOf(plate.items);
  g.add(cyl(0.36, 0.28, 0.05, '#ffffff', 0, 0, 0, { seg: 22 }), torus(0.33, 0.022, recipe ? '#f2c14e' : '#e9d7c8', 0, 0.05, 0, { rx: Math.PI / 2, cast: false }));
  const n = plate.items.length;
  plate.items.forEach((tok, i) => {
    const x = n === 1 ? 0 : -0.11 + i * 0.22;
    if (tok.startsWith('soup_')) PLATED.soup(g, tok.slice(5), x);
    else (PLATED[tok] || PLATED.tomato)(g, x);
  });
  if (recipe) {
    // 凑齐整道菜：金边 + 牙签小旗，远看就知道可以出餐
    g.add(cyl(0.008, 0.008, 0.34, '#e3b47c', 0.25, 0.04, -0.12, { seg: 5, cast: false }), cbox(0.13, 0.08, 0.01, '#ff8fb1', 0.315, 0.33, -0.12, { r: 0.01, cast: false }));
  }
  if (plate.garnished) g.add(cbox(0.12, 0.03, 0.05, '#3dc977', 0, 0.22, 0.12, { r: 0.015, ry: 0.4, cast: false }), sph(0.035, '#ffd76a', 0.04, 0.23, -0.06, flat));
  return g;
}

// —— 盘摞：干净盘有蓝边，脏盘带酱渍并歪歪扭扭 ——
export function stackMesh(n, dirty) {
  const g = group();
  for (let i = 0; i < Math.min(5, n); i++) {
    const y = i * 0.06, off = dirty ? (i % 2 ? 0.03 : -0.025) : 0;
    g.add(cyl(0.3, 0.25, 0.05, dirty ? '#d9cfbf' : '#ffffff', off, y, dirty ? -off : 0, { seg: 18, cast: i === 0 }));
    g.add(torus(0.28, 0.012, dirty ? '#b9ad9c' : '#7fb5e0', off, y + 0.05, dirty ? -off : 0, { rx: Math.PI / 2, cast: false }));
  }
  if (dirty) {
    const top = (Math.min(5, n) - 1) * 0.06 + 0.055;
    for (const [x, z, r, c] of [[-0.08, 0.04, 0.09, '#c9844a'], [0.09, -0.06, 0.06, '#a8653a'], [0.02, 0.12, 0.04, '#d8a35b'], [0.12, 0.08, 0.03, '#7a5a3a']]) g.add(squash(sph(r, c, x, top, z, flat), 1, 0.12));
  }
  return g;
}
const extMesh = () => group(0, 0, 0, cyl(0.12, 0.13, 0.46, '#e2453c', 0, 0, 0, { seg: 12 }), cbox(0.16, 0.12, 0.012, '#fff3d6', 0, 0.2, 0.125, { r: 0.02, cast: false }),
  cyl(0.04, 0.04, 0.1, '#3c3f48', 0, 0.46, 0, { seg: 8 }), cbox(0.18, 0.04, 0.04, '#3c3f48', 0.08, 0.54, 0, { r: 0.01 }), cyl(0.02, 0.025, 0.22, '#3c3f48', 0.14, 0.32, 0.1, { seg: 6, rz: 0.4 }));

// hint.cut：案板上切到一半的档位（cutStep），只影响生食材外观
export function itemMesh(it, hint = {}) {
  if (!it) return null;
  if (it.t === 'ing') return ingMesh(it.id, it.chopped, hint.cut || 0);
  if (it.t === 'pot') return potMesh(it);
  if (it.t === 'plate') return plateMesh(it);
  if (it.t === 'dirty') return stackMesh(it.n, true);
  if (it.t === 'ext') return extMesh();
  return null;
}
// 模型签名：签名不变就复用旧模型。锅按“阶段”而非进度数值区分，煮的过程中不会每帧重建。
export const sigOf = (it, hint = {}) => !it ? '' : it.t === 'pot' ? `pot:${it.items.join(',')}:${potStage(it)}`
  : it.t === 'plate' ? `plate:${it.items.join(',')}:${it.garnished ? 1 : 0}` : it.t === 'ing' ? `ing:${it.id}:${it.chopped ? 1 : 0}:${hint.cut || 0}` : it.t === 'dirty' ? `dirty:${it.n}` : it.t;
