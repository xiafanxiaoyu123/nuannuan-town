// 风格家具套装与赞助专属家具的建模（2026-10-29）。一格 = 1 单位，模型以原点为中心、从地面往上搭；正面朝 +z。
// 灯具的发光部分用 glow 材质：home-interactions 关灯时会把发光材质调暗，模型不用自己处理开关。
import { cbox, box, cyl, frustum, sph, torus, group, glow, mat } from '../core/kit.js';
import { KITCHEN_PROP_BUILD } from './kitchen-props.js';
import { STYLE_SET_BUILD_EXT } from './clothing-style-sets-ext.js';
import { SEASON_FURNITURE_BUILD } from './furniture-season-sets.js';

const ns = { cast: false, receive: false };
// cbox 的 y 是中心；新套装按“从底部往上摞”写，用这个换算，部件才贴得上
const cb = (w, h, d, c, x, y, z, o) => cbox(w, h, d, c, x, y + h / 2, z, o);

export const STYLE_SET_BUILD = {
  // 料理屋摆件：与料理屋关卡的装饰格共用
  ...KITCHEN_PROP_BUILD,
  // —— 旧书屋 ——
  sd_desk() {
    const g = group(), wood = '#a88064', dark = '#92745f';
    g.add(cb(1.8, 0.1, 0.8, wood, 0, 0.72, 0, { r: 0.03 }));
    for (const x of [-0.62, 0.62]) { g.add(cb(0.5, 0.72, 0.72, dark, x, 0, 0, { r: 0.03 })); for (const y of [0.16, 0.42]) { g.add(cb(0.42, 0.2, 0.03, wood, x, y, 0.36, { r: 0.01 }), sph(0.03, '#e7c676', x, y + 0.1, 0.39)); } }
    g.add(box(0.5, 0.012, 0.36, '#f7f0dc', -0.1, 0.82, 0.05, { ...ns }));
    g.add(cyl(0.07, 0.08, 0.1, '#5d6d8d', 0.52, 0.82, -0.1, { seg: 10 }), cb(0.02, 0.26, 0.02, '#eee6d2', 0.52, 0.9, -0.1, { r: 0.005, rz: -0.35 }));
    return g;
  },
  sd_armchair() {
    const g = group(), hide = '#cb9268', dark = '#b3815e';
    for (const [x, z] of [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]]) g.add(cyl(0.04, 0.03, 0.14, '#8a7362', x, 0, z, { seg: 8 }));
    g.add(cb(0.8, 0.26, 0.74, hide, 0, 0.14, 0, { r: 0.07 }), cb(0.62, 0.12, 0.58, '#d9a275', 0, 0.36, 0.05, { r: 0.05 }));
    g.add(cb(0.8, 0.72, 0.18, hide, 0, 0.3, -0.3, { r: 0.08 }));
    for (const x of [-0.37, 0.37]) { g.add(cb(0.16, 0.42, 0.72, dark, x, 0.2, 0, { r: 0.07 })); for (let k = 0; k < 4; k++) g.add(sph(0.02, '#e7c676', x, 0.34, -0.24 + k * 0.17)); }
    return g;
  },
  sd_lamp() {
    const g = group();
    g.add(cyl(0.34, 0.34, 0.05, '#a88064', 0, 0.62, 0, { seg: 16 }), cyl(0.04, 0.05, 0.6, '#92745f', 0, 0.02, 0, { seg: 8 }), cyl(0.22, 0.26, 0.04, '#92745f', 0, 0, 0, { seg: 14 }));
    g.add(cyl(0.05, 0.08, 0.4, '#e0c072', 0, 0.67, 0, { seg: 10 }));
    g.add(cyl(0.12, 0.3, 0.2, glow('#58b588', '#7be0a8', 0.75, 2.2), 0, 1.04, 0, { seg: 14 }));
    g.add(sph(0.05, '#e0c072', 0, 1.26, 0));
    return g;
  },
  sd_books() {
    const g = group(), cols = ['#b56a68', '#5b8a8f', '#d4b26b', '#7b74aa', '#b08968', '#d28c6d', '#63956d'];
    let y = 0;
    cols.forEach((c, k) => { const w = 0.72 - k * 0.05, h = 0.1 + (k % 3) * 0.03; const b = cb(w, h, w * 0.72, c, (k % 2 ? 0.03 : -0.03), y, 0, { r: 0.015, ry: k * 0.28 }); g.add(b); g.add(cb(w * 0.96, h * 0.7, w * 0.7, '#f4ecd8', (k % 2 ? 0.05 : -0.01), y + h * 0.15, 0.01, { r: 0.005, ry: k * 0.28, ...ns })); y += h; });
    g.add(torus(0.05, 0.012, '#e0c072', -0.06, y + 0.04, 0, { rx: 1.2 }), torus(0.05, 0.012, '#e0c072', 0.07, y + 0.04, 0, { rx: 1.2 }));
    return g;
  },
  sd_phono() {
    const g = group();
    g.add(cb(0.72, 0.5, 0.72, '#a88064', 0, 0, 0, { r: 0.04 }), cyl(0.3, 0.3, 0.03, '#726270', 0, 0.5, 0, { seg: 22 }), cyl(0.09, 0.09, 0.012, '#df7a73', 0, 0.53, 0, { seg: 12, ...ns }));
    g.add(cyl(0.035, 0.035, 0.32, '#e0c072', -0.26, 0.5, -0.26, { seg: 8 }));
    // 牵牛花喇叭：细颈接大开口，朝前上方张开
    g.add(cyl(0.26, 0.03, 0.5, '#e6c174', -0.28, 0.7, -0.28, { seg: 20, rx: 0.5, rz: -0.5 }));
    g.add(cyl(0.21, 0.21, 0.012, '#b18a61', -0.06, 1.1, -0.06, { seg: 20, rx: 0.5, rz: -0.5, ...ns }));
    g.add(cb(0.3, 0.02, 0.03, '#d3d3dc', 0.1, 0.53, 0.12, { r: 0.005, ry: 0.7 }));
    return g;
  },
  sd_rug() {
    const g = group();
    g.add(box(1.84, 0.03, 1.84, '#b76565', 0, 0, 0, { r: 0.01, ...ns }), box(1.6, 0.034, 1.6, '#e0c072', 0, 0, 0, { r: 0.01, ...ns }), box(1.5, 0.038, 1.5, '#ac6063', 0, 0, 0, { r: 0.01, ...ns }));
    for (let k = 0; k < 4; k++) g.add(cb(0.52 - k * 0.11, 0.006, 0.52 - k * 0.11, k % 2 ? '#e0c072' : '#de9875', 0, 0.036 + k * 0.003, 0, { r: 0.004, ry: k * Math.PI / 4, ...ns }));
    for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) g.add(cb(0.2, 0.006, 0.2, '#e0c072', x, 0.038, z, { r: 0.004, ry: Math.PI / 4, ...ns }));
    for (let k = -8; k <= 8; k++) for (const z of [-0.95, 0.95]) g.add(box(0.05, 0.012, 0.07, '#f6e5bd', k * 0.105, 0, z, { ...ns }));
    return g;
  },
  // —— 甜点派对 ——
  sw_pouf() {
    const g = group();
    g.add(cyl(0.38, 0.4, 0.16, '#feb2cb', 0, 0, 0, { seg: 22 }), cyl(0.41, 0.41, 0.03, '#ffcddf', 0, 0.15, 0, { seg: 22 }));
    g.add(cyl(0.37, 0.37, 0.08, '#fff6e8', 0, 0.16, 0, { seg: 22 }));
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.add(sph(0.042, '#ffe9d2', Math.cos(a) * 0.37, 0.2, Math.sin(a) * 0.37)); }
    g.add(cyl(0.38, 0.4, 0.14, '#feb2cb', 0, 0.24, 0, { seg: 22 }), sph(0.05, '#ffffff', 0, 0.4, 0));
    return g;
  },
  sw_lamp() {
    const g = group();
    g.add(cyl(0.24, 0.28, 0.05, '#fce8c9', 0, 0, 0, { seg: 14 }));
    g.add(cyl(0.26, 0.05, 0.9, '#e8b578', 0, 0.04, 0, { seg: 12 }));
    for (let k = 0; k < 4; k++) g.add(torus(0.06 + k * 0.05, 0.012, '#d5a272', 0, 0.2 + k * 0.2, 0, { rx: Math.PI / 2 }));
    g.add(sph(0.27, glow('#ffd1e0', '#ff9ec0', 0.6, 2), 0, 1.06, 0), sph(0.23, glow('#fff3c4', '#ffd86b', 0.6, 2), 0.02, 1.34, 0), sph(0.18, glow('#cfeefd', '#8fd8ff', 0.6, 2), -0.01, 1.57, 0));
    g.add(sph(0.06, '#e47276', 0, 1.77, 0));
    return g;
  },
  sw_table() {
    const g = group();
    [[0.42, '#fff4e4', '#feb2cb'], [0.31, '#ffd4e2', '#fff'], [0.2, '#fff4e4', '#feb2cb']].forEach(([r, c, trim], k) => {
      const y = k * 0.26;
      g.add(cyl(r, r, 0.26, c, 0, y, 0, { seg: 22 }));
      const n = 12 - k * 2;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.add(sph(0.045, trim, Math.cos(a) * r, y + 0.26, Math.sin(a) * r)); }
    });
    g.add(sph(0.09, '#e47276', 0, 0.86, 0), cb(0.05, 0.05, 0.03, '#78b67a', 0, 0.93, 0, { r: 0.01 }));
    return g;
  },
  sw_case() {
    const g = group(), glass = mat('#dff4ff', { opacity: 0.24, rough: 0.08 });
    g.add(cb(1.8, 0.56, 0.78, '#fec7d9', 0, 0, 0, { r: 0.05 }), cb(1.84, 0.05, 0.82, '#fff4e4', 0, 0.54, 0, { r: 0.02 }));
    g.add(cb(1.72, 0.54, 0.7, glass, 0, 0.59, 0, { r: 0.04, cast: false }), cb(1.84, 0.05, 0.82, '#fff4e4', 0, 1.13, 0, { r: 0.02 }));
    [['#ffe08c', -0.62], ['#feb2cb', -0.31], ['#a8e8bf', 0], ['#d2b8fe', 0.31], ['#a7dffe', 0.62]].forEach(([c, x]) => {
      g.add(cyl(0.11, 0.11, 0.02, '#ffffff', x, 0.6, 0.02, { seg: 12, ...ns }), cyl(0.09, 0.09, 0.05, c, x, 0.62, 0.02, { seg: 12 }), cyl(0.09, 0.09, 0.02, '#fff6e8', x, 0.67, 0.02, { seg: 12, ...ns }), cyl(0.09, 0.09, 0.05, c, x, 0.69, 0.02, { seg: 12 }));
    });
    return g;
  },
  sw_lolly() {
    const g = group();
    g.add(cyl(0.2, 0.26, 0.2, '#fff4e4', 0, 0, 0, { seg: 14 }), cyl(0.045, 0.045, 1.0, '#ffffff', 0, 0.16, 0, { seg: 8 }));
    g.add(cyl(0.4, 0.4, 0.12, '#ffffff', 0, 1.25, 0, { seg: 26, rx: Math.PI / 2 }));
    ['#fe9bb8', '#fddb80', '#88dab7', '#87caf7'].forEach((c, k) => g.add(torus(0.34 - k * 0.09, 0.05, c, 0, 1.31, 0.05)));
    g.add(sph(0.05, '#fe9bb8', 0, 1.31, 0.05));
    return g;
  },
  sw_rug() {
    const g = group();
    g.add(cyl(0.92, 0.92, 0.03, '#e8b578', 0, 0, 0, { seg: 36, ...ns }), cyl(0.86, 0.86, 0.036, '#feb2cb', 0, 0, 0, { seg: 36, ...ns }), cyl(0.3, 0.3, 0.04, '#fdf1dc', 0, 0, 0, { seg: 24, ...ns }));
    const cols = ['#ffffff', '#fddb80', '#88dab7', '#87caf7', '#d2b8fe'];
    for (let k = 0; k < 30; k++) { const a = k * 2.4, r = 0.4 + (k * 37 % 100) / 100 * 0.4; g.add(cb(0.1, 0.01, 0.03, cols[k % 5], Math.cos(a) * r, 0.036, Math.sin(a) * r, { r: 0.004, ry: k * 1.3, ...ns })); }
    return g;
  },
  // —— 手作间 ——
  at_mannequin() {
    const g = group();
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; g.add(cb(0.46, 0.05, 0.08, '#a88064', Math.cos(a) * 0.18, 0.02, Math.sin(a) * 0.18, { r: 0.02, ry: -a })); }
    g.add(cyl(0.04, 0.04, 0.72, '#a88064', 0, 0.04, 0, { seg: 8 }));
    g.add(cyl(0.2, 0.26, 0.26, '#f4e8d1', 0, 0.74, 0, { seg: 14 }), cyl(0.27, 0.19, 0.3, '#f4e8d1', 0, 0.98, 0, { seg: 14 }), sph(0.27, '#f4e8d1', 0, 1.3, 0), cyl(0.07, 0.09, 0.14, '#f4e8d1', 0, 1.5, 0, { seg: 10 }), sph(0.09, '#a88064', 0, 1.67, 0));
    g.add(cb(0.32, 0.5, 0.06, '#feb2cb', 0.16, 0.9, 0.2, { r: 0.02, rz: -0.12 }), torus(0.27, 0.012, '#d4b26b', 0, 1.0, 0, { rx: Math.PI / 2 }));
    return g;
  },
  at_sewing() {
    const g = group(), iron = '#766574';
    g.add(cb(1.7, 0.07, 0.72, '#bb8d69', 0, 0.74, 0, { r: 0.03 }));
    for (const x of [-0.7, 0.7]) { g.add(cb(0.08, 0.74, 0.56, iron, x, 0, 0, { r: 0.02 })); g.add(torus(0.13, 0.025, '#71717e', x, 0.4, 0, { ry: Math.PI / 2 })); }
    g.add(cb(1.3, 0.05, 0.2, iron, 0, 0.14, 0, { r: 0.02 }), cb(0.8, 0.04, 0.3, '#71717e', 0, 0.11, 0.12, { r: 0.015 }));
    g.add(cyl(0.2, 0.2, 0.04, '#71717e', 0.42, 0.34, -0.06, { seg: 18, rx: Math.PI / 2 }));
    // 机头：黑漆描金
    g.add(cb(0.24, 0.44, 0.2, iron, 0.32, 0.81, 0, { r: 0.05 }), cb(0.86, 0.15, 0.18, iron, -0.04, 1.2, 0, { r: 0.05 }), cb(0.14, 0.26, 0.16, iron, -0.42, 0.97, 0, { r: 0.03 }));
    g.add(cb(0.72, 0.022, 0.01, '#e7c676', -0.04, 1.28, 0.095, { r: 0.002, ...ns }), cyl(0.012, 0.012, 0.12, '#d3d3dc', -0.42, 0.85, 0, { seg: 6 }));
    g.add(cyl(0.1, 0.1, 0.05, '#d4b26b', 0.42, 1.25, 0, { seg: 14, rz: Math.PI / 2 }), cyl(0.05, 0.05, 0.14, '#fe9bb8', 0.1, 1.28, 0, { seg: 10 }));
    g.add(cb(0.4, 0.02, 0.3, '#ffdde8', -0.42, 0.81, 0.12, { r: 0.008, ...ns }));
    return g;
  },
  at_spool() {
    const g = group();
    g.add(cyl(0.38, 0.4, 0.07, '#ca9b70', 0, 0, 0, { seg: 20 }), cyl(0.27, 0.27, 0.36, '#fea7bf', 0, 0.07, 0, { seg: 20 }), cyl(0.4, 0.38, 0.07, '#ca9b70', 0, 0.43, 0, { seg: 20 }));
    for (let k = 0; k < 6; k++) g.add(torus(0.275, 0.022, k % 2 ? '#fe9bb8' : '#ffb9cf', 0, 0.11 + k * 0.058, 0, { rx: Math.PI / 2 }));
    g.add(cyl(0.08, 0.08, 0.01, '#a88064', 0, 0.5, 0, { seg: 12, ...ns }));
    return g;
  },
  at_bolts() {
    const g = group(), wood = '#bb8d69';
    for (const x of [-0.42, 0.42]) { g.add(cb(0.07, 1.5, 0.07, wood, x, 0, -0.3, { r: 0.02 }), cb(0.07, 1.0, 0.07, wood, x, 0, 0.32, { r: 0.02 }), cb(0.08, 0.05, 0.7, wood, x, 0.04, 0, { r: 0.02 })); }
    ['#feb2cb', '#fddb80', '#88dab7', '#87caf7', '#bea4fb'].forEach((c, k) => {
      const x = -0.32 + k * 0.16;
      g.add(cyl(0.075, 0.075, 1.15, c, x, 0.28, 0.02 - (k % 2) * 0.05, { seg: 10, rx: -0.42 }));
      g.add(torus(0.075, 0.012, '#fff6e8', x, 0.8, -0.2 - (k % 2) * 0.05, { rx: Math.PI / 2 - 0.42 }));
    });
    return g;
  },
  at_vat() {
    const g = group();
    g.add(cyl(0.38, 0.26, 0.56, '#cb926e', 0, 0, 0, { seg: 18 }), torus(0.38, 0.04, '#bb8765', 0, 0.56, 0, { rx: Math.PI / 2 }));
    g.add(cyl(0.35, 0.35, 0.02, '#5d88c6', 0, 0.565, 0, ns));
    for (const [x, z, r] of [[0.14, 0.1, 0.05], [-0.1, -0.05, 0.035], [0.02, -0.16, 0.025]]) g.add(sph(r, '#86b3eb', x, 0.57, z));
    g.add(cb(0.05, 0.8, 0.05, '#d8b27c', 0.14, 0.42, -0.08, { r: 0.015, rz: -0.32 }));
    for (let k = 0; k < 3; k++) g.add(torus(0.29 + k * 0.03, 0.012, '#dca279', 0, 0.14 + k * 0.14, 0, { rx: Math.PI / 2 }));
    return g;
  },
  at_lamp() {
    const g = group(), wood = '#a88064';
    g.add(cyl(0.22, 0.26, 0.05, wood, 0, 0, 0, { seg: 14 }), cb(0.06, 1.46, 0.06, wood, -0.14, 0.04, 0, { r: 0.015 }), cb(0.42, 0.06, 0.06, wood, 0.02, 1.46, 0, { r: 0.015 }));
    g.add(cyl(0.012, 0.012, 0.2, '#766674', 0.18, 1.26, 0, { seg: 6 }));
    g.add(cyl(0.3, 0.3, 0.09, '#ffcc8c', 0.18, 0.97, 0, { seg: 20, rx: Math.PI / 2, }), torus(0.3, 0.035, '#e6a969', 0.18, 1.0, 0.04));
    for (const [x, y] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]]) g.add(sph(0.05, glow('#fff1c4', '#ffc864', 0.8, 2.6), 0.18 + x, 1.0 + y, 0.05));
    return g;
  },
  // —— 玻璃花房 ——
  gh_bench() {
    const g = group(), iron = '#f1f0ea';
    for (const x of [-0.82, 0.82]) { g.add(cb(0.07, 0.8, 0.07, iron, x, 0, -0.2, { r: 0.02 }), cb(0.07, 0.42, 0.07, iron, x, 0, 0.26, { r: 0.02 }), cb(0.07, 0.05, 0.54, iron, x, 0.46, 0.03, { r: 0.02 })); g.add(torus(0.09, 0.018, iron, x, 0.66, -0.2, { ry: Math.PI / 2 })); }
    for (let k = 0; k < 4; k++) g.add(cb(1.6, 0.04, 0.1, '#cba078', 0, 0.42, -0.14 + k * 0.13, { r: 0.012 }));
    for (let k = 0; k < 3; k++) g.add(cb(1.6, 0.09, 0.03, '#cba078', 0, 0.54 + k * 0.13, -0.21, { r: 0.012 }));
    return g;
  },
  gh_table() {
    const g = group(), iron = '#67736e';
    g.add(cyl(0.42, 0.42, 0.07, '#c5cbca', 0, 0.62, 0, { seg: 20 }), cyl(0.05, 0.06, 0.6, iron, 0, 0.02, 0, { seg: 10 }));
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; g.add(cb(0.44, 0.04, 0.05, iron, Math.cos(a) * 0.18, 0.01, Math.sin(a) * 0.18, { r: 0.015, ry: -a })); }
    g.add(cyl(0.1, 0.08, 0.12, '#dca279', -0.14, 0.69, 0.04, { seg: 12 }), sph(0.12, '#8ccb8d', -0.14, 0.88, 0.04), sph(0.05, '#feb2cb', -0.08, 0.96, 0.08));
    g.add(cyl(0.07, 0.06, 0.09, '#fff6e8', 0.18, 0.69, -0.08, { seg: 12 }), cyl(0.06, 0.06, 0.01, '#e1cf84', 0.18, 0.77, -0.08, { seg: 12, ...ns }));
    return g;
  },
  gh_lamp() {
    const g = group(), iron = '#67736e', pane = mat('#dffff0', { opacity: 0.26, rough: 0.08 });
    g.add(cb(0.7, 0.1, 0.7, iron, 0, 0, 0, { r: 0.02 }), cb(0.6, 0.62, 0.6, pane, 0, 0.1, 0, { r: 0.01, cast: false }));
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) g.add(cb(0.03, 0.66, 0.03, iron, x, 0.08, z, { r: 0.005 }));
    g.add(cyl(0.02, 0.44, 0.34, pane, 0, 0.72, 0, { seg: 4, ry: Math.PI / 4 }), sph(0.04, iron, 0, 1.08, 0));
    g.add(cyl(0.12, 0.1, 0.12, '#dca279', 0, 0.12, 0, { seg: 10 }));
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.add(cb(0.05, 0.3, 0.02, glow('#7ff0a8', '#5fe08c', 0.8, 2), Math.cos(a) * 0.08, 0.24, Math.sin(a) * 0.08, { r: 0.01, ry: -a, rz: 0.4 })); }
    return g;
  },
  gh_shelf() {
    const g = group(), wood = '#cba078';
    [0, 1, 2].forEach((k) => {
      const y = 0.26 + k * 0.34, z = 0.26 - k * 0.24;
      g.add(cb(0.86, 0.04, 0.24, wood, 0, y, z, { r: 0.012 }));
      [-0.28, 0, 0.28].forEach((x, i) => {
        g.add(cyl(0.09, 0.07, 0.11, ['#dca279', '#ebdac0', '#9dc6d7'][(i + k) % 3], x, y + 0.04, z, { seg: 10 }));
        g.add(sph(0.095, ['#95d4a1', '#b5de94', '#77c6ab'][(i + k * 2) % 3], x, y + 0.2, z));
        g.add(sph(0.03, '#feb2cb', x + 0.03, y + 0.29, z + 0.03));
      });
    });
    for (const x of [-0.42, 0.42]) { g.add(cb(0.05, 1.02, 0.05, wood, x, 0, -0.26, { r: 0.012 }), cbox(0.05, 1.2, 0.06, wood, x, 0.54, 0.02, { r: 0.012, rx: -0.5 })); }
    return g;
  },
  gh_pump() {
    const g = group(), paint = '#69a585', old = '#619279';
    g.add(cyl(0.3, 0.36, 0.14, '#abb1b1', 0, 0, 0, { seg: 14 }), cyl(0.09, 0.11, 0.8, paint, -0.1, 0.14, 0, { seg: 12 }), sph(0.1, old, -0.1, 0.98, 0));
    g.add(cyl(0.05, 0.05, 0.34, old, 0.08, 0.62, 0, { seg: 8, rz: Math.PI / 2 }));
    g.add(cb(0.56, 0.04, 0.04, old, -0.36, 1.0, 0, { r: 0.012, rz: -0.32 }), sph(0.04, '#d3d3dc', -0.62, 1.09, 0));
    g.add(cyl(0.15, 0.11, 0.2, '#c4cbd0', 0.24, 0.12, 0, { seg: 12 }), torus(0.14, 0.01, '#9ea4a9', 0.24, 0.32, 0, { ry: Math.PI / 2 }));
    g.add(cyl(0.135, 0.135, 0.01, '#a7dffe', 0.24, 0.3, 0, { seg: 12, ...ns }));
    return g;
  },
  gh_arch() {
    const g = group(), iron = '#6c7c75';
    for (const x of [-0.82, 0.82]) { g.add(cb(0.05, 1.5, 0.05, iron, x, 0, 0, { r: 0.012 }), cb(0.3, 0.06, 0.3, '#abb1b1', x, 0, 0, { r: 0.02 })); }
    for (let k = 0; k < 8; k++) {
      const a0 = k / 8 * Math.PI, a1 = (k + 1) / 8 * Math.PI, x0 = Math.cos(a0) * 0.82, y0 = 1.5 + Math.sin(a0) * 0.42, x1 = Math.cos(a1) * 0.82, y1 = 1.5 + Math.sin(a1) * 0.42;
      g.add(cbox(Math.hypot(x1 - x0, y1 - y0) + 0.04, 0.04, 0.04, iron, (x0 + x1) / 2, (y0 + y1) / 2, 0, { r: 0.01, rz: Math.atan2(y1 - y0, x1 - x0) }));
    }
    for (let k = 0; k <= 8; k++) {
      const a = k / 8 * Math.PI, x = Math.cos(a) * 0.82, y = 1.5 + Math.sin(a) * 0.42;
      g.add(sph(0.05, iron, x, y, 0));
      g.add(sph(0.14, '#88be85', x, y + 0.02, 0.05), sph(0.11, '#77ae77', x * 0.96, y - 0.08, -0.08));
      g.add(sph(0.075, k % 2 ? '#fea7bf' : '#fecedd', x + 0.04, y + 0.1, 0.12));
    }
    for (const x of [-0.82, 0.82]) for (let k = 0; k < 5; k++) { const y = 0.25 + k * 0.28; g.add(sph(0.1, k % 2 ? '#88be85' : '#77ae77', x + (k % 2 ? 0.05 : -0.05), y, 0.03), sph(0.06, '#fea7bf', x + (k % 2 ? -0.06 : 0.07), y + 0.05, 0.09)); }
    return g;
  },
  // —— 音乐教室 ——
  mu_piano() {
    const g = group(), black = '#726270', white = '#f6f2e8';
    g.add(cb(1.5, 0.28, 1.05, black, 0, 0.58, -0.12, { r: 0.08 }), cb(0.8, 0.28, 0.5, black, 0.3, 0.58, -0.75 + 0.1, { r: 0.1 }));
    for (const [x, z] of [[-0.62, 0.28], [0.62, 0.28], [0.2, -0.72]]) g.add(cyl(0.05, 0.035, 0.6, black, x, 0, z, { seg: 10 }));
    g.add(cb(1.5, 0.06, 0.26, black, 0, 0.56, 0.48, { r: 0.02 }));
    for (let k = -8; k <= 8; k++) g.add(box(0.075, 0.03, 0.2, white, k * 0.08, 0.62, 0.5, { ...ns }));
    for (const k of [-7, -5, -2, 0, 3, 5, 7]) g.add(box(0.045, 0.04, 0.12, black, k * 0.08 + 0.04, 0.64, 0.46, { ...ns }));
    g.add(cb(1.3, 0.03, 0.9, '#756473', -0.04, 1.0, -0.26, { r: 0.02, rx: -0.42 }));
    g.add(cb(0.03, 0.34, 0.03, '#e0c072', 0.5, 0.84, -0.2, { r: 0.005 }));
    return g;
  },
  mu_bench() {
    const g = group();
    for (const [x, z] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) g.add(cyl(0.045, 0.03, 0.34, '#a88064', x, 0, z, { seg: 8 }));
    g.add(cb(0.78, 0.06, 0.52, '#a88064', 0, 0.32, 0, { r: 0.02 }), cb(0.72, 0.1, 0.46, '#c26475', 0, 0.37, 0, { r: 0.04 }));
    return g;
  },
  mu_stand() {
    const g = group(), brass = '#e0c072';
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; g.add(cb(0.42, 0.03, 0.04, brass, Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18, { r: 0.01, ry: -a })); }
    g.add(cyl(0.025, 0.03, 1.05, brass, 0, 0.02, 0, { seg: 8 }));
    g.add(cb(0.66, 0.46, 0.03, brass, 0, 1.02, 0, { r: 0.01, rx: -0.3 }));
    g.add(cb(0.56, 0.38, 0.012, '#f7f0dc', 0, 1.07, 0.03, { r: 0.004, rx: -0.3, ...ns }));
    for (let k = 0; k < 4; k++) g.add(box(0.46, 0.006, 0.012, '#8d7183', 0, 1.14 + k * 0.08, 0.075 - k * 0.024, { ...ns }));
    return g;
  },
  mu_cello() {
    const g = group(), wood = '#d19a6a', dark = '#8a7362';
    g.add(cyl(0.2, 0.26, 0.05, dark, 0, 0, 0, { seg: 12 }), cyl(0.012, 0.012, 0.14, '#d3d3dc', 0, 0.04, 0, { seg: 6 }));
    g.add(cb(0.58, 0.46, 0.2, wood, 0, 0.16, 0, { r: 0.1 }), cb(0.36, 0.2, 0.18, wood, 0, 0.58, 0, { r: 0.05 }), cb(0.46, 0.36, 0.2, wood, 0, 0.74, 0, { r: 0.1 }));
    g.add(cb(0.09, 0.62, 0.05, dark, 0, 1.06, 0.08, { r: 0.02 }), cb(0.09, 0.44, 0.03, '#837165', 0, 0.62, 0.11, { r: 0.01 }), sph(0.06, dark, 0, 1.72, 0.08));
    g.add(cb(0.14, 0.03, 0.02, '#efe0af', 0, 0.42, 0.11, { r: 0.005 }));
    for (const x of [-0.03, -0.01, 0.01, 0.03]) g.add(box(0.005, 1.1, 0.005, '#eee6d2', x, 0.42, 0.125, { ...ns }));
    return g;
  },
  mu_lamp() {
    const g = group(), brass = '#756473';
    g.add(cyl(0.2, 0.24, 0.05, brass, 0, 0, 0, { seg: 14 }), cyl(0.03, 0.03, 1.3, brass, 0.14, 0.04, 0, { seg: 8 }));
    g.add(cb(0.3, 0.08, 0.06, brass, 0.27, 1.26, 0, { r: 0.02, rz: -0.35 }), cb(0.2, 0.06, 0.05, brass, 0.3, 1.14, 0, { r: 0.02, rz: -0.35 }));
    g.add(sph(0.2, glow('#fff1c4', '#ffc864', 0.75, 2.4), -0.03, 0.38, 0));
    g.add(cyl(0.03, 0.03, 0.2, brass, 0.1, 0.32, 0, { seg: 6, rz: Math.PI / 2 }));
    return g;
  },
  // —— 森林露营 ——
  cp_tent() {
    const g = group(), cloth = '#ecc17b', dark = '#d5a263';
    g.add(box(1.8, 0.03, 1.8, '#b7a081', 0, 0, 0, { r: 0.01, ...ns }));
    g.add(cbox(1.5, 0.05, 1.7, cloth, -0.42, 0.62, 0, { r: 0.01, rz: 1.0 }), cbox(1.5, 0.05, 1.7, dark, 0.42, 0.62, 0, { r: 0.01, rz: -1.0 }));
    g.add(cbox(0.92, 0.04, 0.03, '#937c65', 0, 1.26, 0.86, { r: 0.01, rz: Math.PI / 2 }), cyl(0.03, 0.03, 1.24, '#a88064', 0, 0, 0.86, { seg: 6 }));
    g.add(cyl(0.03, 0.03, 1.24, '#a88064', 0, 0, -0.86, { seg: 6 }), cbox(0.05, 0.05, 1.74, '#a88064', 0, 1.24, 0, { r: 0.01 }));
    g.add(cb(0.56, 0.12, 0.9, '#d6747c', 0, 0.03, 0, { r: 0.05 }), cb(0.3, 0.07, 0.26, '#fff4e4', 0, 0.15, -0.28, { r: 0.03 }));
    return g;
  },
  cp_fire() {
    const g = group();
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; g.add(cb(0.2, 0.14, 0.17, k % 2 ? '#abb1b1' : '#959b9b', Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34, { r: 0.05, ry: a })); }
    for (let k = 0; k < 3; k++) g.add(cbox(0.56, 0.08, 0.08, '#a88064', 0, 0.09 + k * 0.03, 0, { r: 0.03, ry: k * 1.05 }));
    g.add(cyl(0.02, 0.2, 0.36, glow('#ffb347', '#ff8a1e', 0.9, 3), 0, 0.14, 0, { seg: 8 }), cyl(0.01, 0.11, 0.34, glow('#ffe27a', '#ffc83a', 0.9, 3), 0.03, 0.14, 0.02, { seg: 8 }));
    return g;
  },
  cp_stool() {
    const g = group(), wood = '#cba078';
    for (const z of [-0.2, 0.2]) { g.add(cbox(0.05, 0.56, 0.05, wood, 0, 0.2, z, { r: 0.012, rz: 0.72 }), cbox(0.05, 0.56, 0.05, wood, 0, 0.2, z, { r: 0.012, rz: -0.72 })); }
    g.add(cb(0.5, 0.03, 0.48, '#69a585', 0, 0.38, 0, { r: 0.01 }));
    return g;
  },
  cp_cooler() {
    const g = group();
    g.add(cb(0.76, 0.38, 0.5, '#6db1de', 0, 0, 0, { r: 0.04 }), cb(0.8, 0.12, 0.54, '#f4f7f8', 0, 0.38, 0, { r: 0.04 }));
    for (const x of [-0.42, 0.42]) g.add(cb(0.04, 0.1, 0.1, '#d3d3dc', x, 0.34, 0, { r: 0.01 }));
    g.add(cb(0.86, 0.03, 0.04, '#d3d3dc', 0, 0.42, 0, { r: 0.01 }));
    return g;
  },
  cp_lantern() {
    const g = group(), iron = '#6f747c';
    g.add(cb(0.3, 0.06, 0.3, '#bb8d69', 0, 0, 0, { r: 0.02 }), cb(0.05, 1.0, 0.05, '#bb8d69', -0.12, 0.05, 0, { r: 0.012 }), cb(0.34, 0.05, 0.05, '#bb8d69', 0.02, 1.0, 0, { r: 0.012 }));
    g.add(torus(0.05, 0.01, iron, 0.14, 0.96, 0));
    g.add(cyl(0.012, 0.012, 0.1, iron, 0.14, 0.82, 0, { seg: 6 }));
    g.add(cyl(0.08, 0.12, 0.05, iron, 0.14, 0.78, 0, { seg: 10 }), cyl(0.09, 0.09, 0.18, glow('#fff1c4', '#ffb84d', 0.7, 2.6), 0.14, 0.6, 0, { seg: 10 }), cyl(0.12, 0.09, 0.04, iron, 0.14, 0.56, 0, { seg: 10 }));
    return g;
  },
  // —— 海底小屋 ——
  oc_bed() {
    const g = group(), shell = '#fee0d9';
    g.add(cyl(0.9, 0.8, 0.2, '#ffc4b9', 0, 0, 0.05, { seg: 26 }), cyl(0.82, 0.82, 0.24, '#fff6ef', 0, 0.16, 0.05, { seg: 26 }));
    for (let k = 0; k < 7; k++) { const a = -Math.PI * 0.9 + k * Math.PI * 0.8 / 6; g.add(cb(0.26, 0.86, 0.12, k % 2 ? shell : '#ffccc3', Math.cos(a) * 0.66, 0.16, Math.sin(a) * 0.66 + 0.05, { r: 0.05, ry: -a + Math.PI / 2 })); }
    g.add(sph(0.14, '#f4f0ff', 0, 0.48, -0.42), sph(0.1, '#ffffff', 0.34, 0.46, -0.36));
    return g;
  },
  oc_jelly() {
    const g = group();
    g.add(cyl(0.2, 0.26, 0.08, '#d6c3b0', 0, 0, 0, { seg: 12 }), cb(0.07, 1.4, 0.07, '#fea6b8', -0.14, 0.05, 0, { r: 0.02 }), cb(0.34, 0.06, 0.06, '#fea6b8', 0.02, 1.4, 0, { r: 0.02 }));
    g.add(cyl(0.008, 0.008, 0.16, '#dfdfe7', 0.16, 1.26, 0, { seg: 5 }));
    g.add(sph(0.2, glow('#bfe9ff', '#7fd4ff', 0.75, 2.4), 0.16, 1.14, 0));
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.add(cyl(0.012, 0.018, 0.38, glow('#d7c8ff', '#b79bff', 0.7, 2), 0.16 + Math.cos(a) * 0.09, 0.66, Math.sin(a) * 0.09, { seg: 5 })); }
    return g;
  },
  oc_coral() {
    const g = group();
    g.add(sph(0.3, '#afa798', 0, 0.12, 0));
    const branch = (x, z, c, h, r) => { g.add(cyl(0.05, 0.08, h, c, x, 0.2, z, { seg: 7 })); g.add(cyl(0.03, 0.05, h * 0.5, c, x + 0.02, 0.2 + h * 0.5, z, { seg: 6, rz: r })); g.add(sph(0.06, c, x, 0.2 + h, z)); };
    branch(-0.14, 0.04, '#fe9ba4', 0.6, 0.5); branch(0.1, -0.08, '#feb781', 0.46, -0.5); branch(0.16, 0.14, '#feb2cb', 0.34, -0.4); branch(-0.02, -0.16, '#d1a4fa', 0.72, 0.4);
    return g;
  },
  oc_chest() {
    const g = group(), wood = '#9c7c63', iron = '#918c7f';
    g.add(cb(0.76, 0.34, 0.5, wood, 0, 0, 0, { r: 0.03 }), cb(0.76, 0.1, 0.5, '#a78265', 0, 0.34, 0, { r: 0.03 }), cyl(0.25, 0.25, 0.76, '#a78265', 0, 0.06, 0, { seg: 14, rz: Math.PI / 2 }));
    for (const x of [-0.28, 0.28]) g.add(cb(0.05, 0.46, 0.53, iron, x, 0, 0, { r: 0.01 }));
    g.add(cb(0.12, 0.14, 0.04, '#e0c072', 0, 0.28, 0.25, { r: 0.015 }));
    for (const [x, z] of [[-0.2, 0.27], [0.08, 0.28], [0.26, 0.27]]) g.add(sph(0.05, '#fddb80', x, 0.06, z));
    return g;
  },
  oc_rug() {
    const g = group();
    ['#5b9bcb', '#6ab5dc', '#84d1e9', '#b1e8f2', '#d7f2ef'].forEach((c, k) => g.add(cyl(0.92 - k * 0.18, 0.92 - k * 0.18, 0.024 + k * 0.004, c, 0, 0, 0, { seg: 30, ...ns })));
    return g;
  },
  // —— 猫咪咖啡 ——
  ct_tree() {
    const g = group(), rope = '#e4ca9a', pad = '#c8afe7';
    g.add(cb(0.78, 0.07, 0.78, '#a686b8', 0, 0, 0, { r: 0.02 }));
    g.add(cyl(0.08, 0.08, 1.5, rope, -0.2, 0.05, -0.2, { seg: 10 }), cyl(0.07, 0.07, 0.96, rope, 0.24, 0.05, 0.2, { seg: 10 }));
    g.add(cb(0.5, 0.06, 0.5, pad, 0.2, 1.0, 0.16, { r: 0.02 }), cb(0.46, 0.06, 0.46, pad, -0.16, 1.52, -0.16, { r: 0.02 }));
    g.add(cb(0.3, 0.14, 0.3, '#f6b77b', -0.16, 1.58, -0.16, { r: 0.1 }), sph(0.1, '#f6b77b', -0.06, 1.78, -0.05));
    for (const x of [-0.11, -0.01]) g.add(cbox(0.04, 0.06, 0.04, '#e2a16a', x, 1.88, -0.05, { r: 0.008 }));
    g.add(torus(0.1, 0.012, '#fff', 0.24, 1.02, 0.2, { rx: Math.PI / 2 }));
    return g;
  },
  ct_bed() {
    const g = group();
    g.add(cyl(0.42, 0.42, 0.06, '#e7b4c5', 0, 0, 0, { seg: 22 }), torus(0.34, 0.1, '#f8c5d4', 0, 0.14, 0, { rx: Math.PI / 2 }), cyl(0.27, 0.27, 0.1, '#fff0f4', 0, 0.05, 0, { seg: 18 }));
    // 团成一圈打盹的小猫：身子、贴着爪子的脑袋、绕回来的尾巴
    const fur = '#b7b3c2', pale = '#e6e3ea';
    const body = sph(0.2, fur, -0.04, 0.25, -0.03); body.scale.set(1.1, 0.62, 1);
    const head = sph(0.12, fur, 0.13, 0.28, 0.1); head.scale.set(1, 0.86, 0.95);
    const muzzle = sph(0.05, pale, 0.14, 0.245, 0.2); muzzle.scale.set(1.25, 0.8, 0.8);
    g.add(body, head, muzzle, sph(0.014, '#f29ab0', 0.14, 0.265, 0.242));
    for (const side of [-1, 1]) {
      g.add(cyl(0.004, 0.045, 0.09, fur, 0.13 + side * 0.07, 0.345, 0.09, { seg: 8, rz: -side * 0.35 }));
      g.add(cbox(0.04, 0.008, 0.012, '#4a3d4c', 0.13 + side * 0.045, 0.295, 0.214, { r: 0.003 }));
    }
    for (let i = 0; i < 8; i++) {
      const a = 3.9 - i * 0.42;
      g.add(sph(0.044 - i * 0.002, i > 5 ? pale : fur, Math.sin(a) * 0.21 - 0.03, 0.22, Math.cos(a) * 0.2, { seg: 10 }));
    }
    return g;
  },
  ct_table() {
    const g = group(), top = '#ffc2d2';
    g.add(cyl(0.2, 0.26, 0.04, '#ad8e76', 0, 0, 0, { seg: 12 }), cyl(0.04, 0.05, 0.62, '#ad8e76', 0, 0.03, 0, { seg: 8 }));
    g.add(cyl(0.28, 0.28, 0.05, top, 0, 0.64, 0.06, { seg: 18 }));
    for (const [x, z] of [[-0.25, -0.2], [-0.09, -0.3], [0.09, -0.3], [0.25, -0.2]]) g.add(cyl(0.09, 0.09, 0.05, top, x, 0.64, z, { seg: 10 }));
    g.add(cyl(0.08, 0.06, 0.09, '#fff8f0', 0.02, 0.69, 0.06, { seg: 12 }), cyl(0.07, 0.07, 0.008, '#d9a87c', 0.02, 0.775, 0.06, { seg: 12, ...ns }));
    return g;
  },
  ct_chair() {
    const g = group(), c = '#f9d297', dark = '#ad8e76';
    for (const [x, z] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]]) g.add(cyl(0.035, 0.03, 0.36, dark, x, 0, z, { seg: 8 }));
    g.add(cb(0.66, 0.1, 0.62, c, 0, 0.36, 0, { r: 0.04 }), cb(0.62, 0.62, 0.08, c, 0, 0.46, -0.27, { r: 0.04 }));
    for (const x of [-0.2, 0.2]) g.add(cyl(0.01, 0.09, 0.18, c, x, 1.07, -0.27, { seg: 4 }));
    g.add(sph(0.02, '#766674', -0.1, 0.8, -0.225), sph(0.02, '#766674', 0.1, 0.8, -0.225), cb(0.04, 0.03, 0.01, '#fea6b8', 0, 0.74, -0.228, { r: 0.004, ...ns }));
    return g;
  },
  ct_lamp() {
    const g = group(), fur = '#f6b77b';
    g.add(cyl(0.22, 0.26, 0.05, '#ad8e76', 0, 0, 0, { seg: 14 }));
    for (let k = 0; k < 7; k++) { const a = k * 0.18; g.add(sph(0.115, k % 2 ? fur : '#e7a46b', Math.sin(a) * 0.32 - 0.1, 0.1 + k * 0.2, 0)); }
    g.add(sph(0.2, glow('#fff1c4', '#ffc864', 0.75, 2.4), 0.24, 1.42, 0));
    return g;
  },
  // —— 中式庭院 ——
  cn_gate() {
    const g = group(), wall = '#f3efe5', tile = '#6f7b84', w = 1.86, n = 18, R = 0.56, cy = 0.82;
    // 用竖条拼出中间的圆洞
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + (k + 0.5) * w / n, half = Math.abs(x) < R ? Math.sqrt(R * R - x * x) : 0, sw = w / n + 0.01;
      if (half) { g.add(box(sw, cy - half, 0.2, wall, x, 0, 0, { ...ns }), box(sw, 1.54 - cy - half, 0.2, wall, x, cy + half, 0, { ...ns })); }
      else g.add(box(sw, 1.54, 0.2, wall, x, 0, 0, { ...ns }));
    }
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; g.add(cbox(0.17, 0.05, 0.22, '#abb1b1', Math.cos(a) * R, cy + Math.sin(a) * R, 0, { r: 0.01, rz: a + Math.PI / 2 })); }
    g.add(cb(2, 0.08, 0.34, tile, 0, 1.54, 0, { r: 0.02 }), cb(1.86, 0.1, 0.22, '#677179', 0, 1.62, 0, { r: 0.03 }));
    for (const x of [-0.98, 0.98]) g.add(cb(0.06, 0.12, 0.34, tile, x, 1.54, 0, { r: 0.02 }));
    return g;
  },
  cn_table() {
    const g = group(), stone = '#b8beb8';
    g.add(cyl(0.2, 0.28, 0.6, '#a2a9a3', 0, 0, 0, { seg: 12 }), cyl(0.42, 0.34, 0.1, stone, 0, 0.6, 0, { seg: 18 }));
    for (let k = -2; k <= 2; k++) { g.add(box(0.5, 0.004, 0.008, '#808881', 0, 0.7, k * 0.12, { ...ns }), box(0.008, 0.004, 0.5, '#808881', k * 0.12, 0.7, 0, { ...ns })); }
    for (const [x, z, c] of [[-0.12, 0, '#4a3d4c'], [0, 0.12, '#f4f4f0'], [0.12, -0.12, '#4a3d4c'], [0.12, 0.12, '#f4f4f0']]) g.add(cyl(0.04, 0.04, 0.02, c, x, 0.7, z, { seg: 10 }));
    return g;
  },
  cn_stool() {
    const g = group(), stone = '#b8beb8';
    g.add(cyl(0.22, 0.22, 0.46, stone, 0, 0, 0, { seg: 16 }), cyl(0.3, 0.2, 0.23, stone, 0, 0.23, 0, { seg: 16 }), cyl(0.2, 0.3, 0.23, stone, 0, 0, 0, { seg: 16 }));
    for (const y of [0.05, 0.41]) g.add(torus(0.22, 0.012, '#8c948c', 0, y, 0, { rx: Math.PI / 2 }));
    return g;
  },
  cn_lamp() {
    const g = group(), wood = '#a36157';
    g.add(cyl(0.2, 0.26, 0.05, wood, 0, 0, 0, { seg: 12 }), cyl(0.03, 0.03, 0.62, wood, 0, 0.04, 0, { seg: 8 }));
    g.add(cyl(0.2, 0.26, 0.04, wood, 0, 0.64, 0, { seg: 6 }), cyl(0.26, 0.26, 0.56, glow('#ff8a6b', '#ff5a3c', 0.65, 2.2), 0, 0.68, 0, { seg: 6 }), cyl(0.12, 0.28, 0.1, wood, 0, 1.24, 0, { seg: 6 }), sph(0.05, '#e7c676', 0, 1.36, 0));
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.add(cb(0.015, 0.56, 0.015, wood, Math.cos(a) * 0.26, 0.68, Math.sin(a) * 0.26, { r: 0.003 })); }
    return g;
  },
  cn_rock() {
    const g = group();
    g.add(cyl(0.44, 0.38, 0.1, '#a2a9a3', 0, 0, 0, { seg: 16 }), cyl(0.4, 0.4, 0.02, '#8cd1e1', 0, 0.09, 0, { seg: 16, ...ns }));
    g.add(cb(0.3, 0.34, 0.24, '#a09b95', -0.08, 0.08, 0, { r: 0.1, ry: 0.4 }), cb(0.22, 0.34, 0.18, '#aea8a2', -0.04, 0.38, 0.02, { r: 0.08, ry: 1.0 }), cb(0.14, 0.28, 0.12, '#9a948e', -0.1, 0.68, 0, { r: 0.05, ry: 0.2 }), cb(0.18, 0.18, 0.16, '#a09b95', 0.16, 0.08, 0.1, { r: 0.07 }));
    for (const [x, z, h] of [[0.2, -0.12, 0.66], [0.26, -0.04, 0.5], [0.13, -0.18, 0.56]]) { g.add(cyl(0.012, 0.016, h, '#7aae77', x, 0.08, z, { seg: 5 })); for (const k of [0.6, 0.8, 1]) g.add(cbox(0.14, 0.012, 0.03, '#95cc8a', x + 0.04, 0.08 + h * k, z, { r: 0.004, rz: 0.3, ...ns })); }
    return g;
  },
  cn_screen() {
    const g = group(), wood = '#a36157';
    for (const x of [-0.84, 0.84]) { g.add(cb(0.08, 1.52, 0.08, wood, x, 0, 0, { r: 0.015 }), cb(0.14, 0.05, 0.42, wood, x, 0, 0, { r: 0.015 })); }
    g.add(cb(1.68, 0.08, 0.08, wood, 0, 1.46, 0, { r: 0.015 }), cb(1.68, 0.08, 0.08, wood, 0, 0.2, 0, { r: 0.015 }), cb(1.6, 1.2, 0.03, '#f4eedd', 0, 0.28, 0, { r: 0.005 }));
    for (const [x, y, w, h, c] of [[-0.42, 0.34, 0.6, 0.62, '#b7c2bc'], [0.1, 0.34, 0.8, 0.86, '#94a19b'], [0.55, 0.34, 0.5, 0.42, '#828e89']]) g.add(cb(w, h, 0.012, c, x, y, 0.016, { r: 0.1, ...ns }));
    g.add(sph(0.08, '#df7a73', 0.6, 1.2, 0.016));
    return g;
  },
  // —— 冬日木屋 ——
  wn_fire() {
    const g = group(), brick = '#cd8b6d';
    g.add(cb(1.8, 0.14, 0.76, '#9a948e', 0, 0, 0, { r: 0.02 }), cb(0.46, 1.1, 0.6, brick, -0.66, 0.14, -0.04, { r: 0.02 }), cb(0.46, 1.1, 0.6, brick, 0.66, 0.14, -0.04, { r: 0.02 }), cb(0.9, 0.5, 0.6, brick, 0, 0.74, -0.04, { r: 0.02 }), cb(0.9, 0.62, 0.1, '#766674', 0, 0.14, -0.3, { r: 0.01 }));
    g.add(cb(1.9, 0.09, 0.72, '#a88064', 0, 1.24, 0, { r: 0.02 }));
    for (let k = 0; k < 2; k++) g.add(cbox(0.56, 0.08, 0.1, '#9c7c63', 0, 0.18, -0.1 + k * 0.1, { r: 0.03, ry: k ? -0.3 : 0.3 }));
    g.add(cyl(0.02, 0.18, 0.4, glow('#ffb347', '#ff8a1e', 0.9, 3), 0, 0.17, -0.05, { seg: 8 }));
    for (const x of [-0.4, 0.4]) g.add(cb(0.14, 0.3, 0.05, x < 0 ? '#d6747c' : '#69a585', x, 0.95, 0.3, { r: 0.03 }));
    return g;
  },
  wn_sofa() {
    const g = group(), c = '#b59781';
    g.add(cb(1.8, 0.34, 0.76, c, 0, 0, 0, { r: 0.08 }), cb(1.8, 0.62, 0.2, c, 0, 0.22, -0.3, { r: 0.08 }));
    for (const x of [-0.84, 0.84]) g.add(cb(0.2, 0.5, 0.76, c, x, 0, 0, { r: 0.08 }));
    for (const x of [-0.37, 0.37]) g.add(cb(0.7, 0.1, 0.56, '#c9a88f', x, 0.32, 0.07, { r: 0.04 }));
    // 毯子搭在坐垫上再垂到前沿，两段在坐垫边缘接上
    g.add(cb(0.56, 0.04, 0.4, '#df7671', 0.44, 0.41, 0.2, { r: 0.016 }), cb(0.56, 0.32, 0.04, '#df7671', 0.44, 0.13, 0.4, { r: 0.016 }));
    for (let k = 0; k < 2; k++) g.add(cb(0.57, 0.04, 0.05, '#fff4e4', 0.44, 0.2 + k * 0.12, 0.4, { r: 0.014, ...ns }), cb(0.57, 0.05, 0.05, '#fff4e4', 0.44, 0.408, 0.12 + k * 0.14, { r: 0.014, ...ns }));
    for (let k = 0; k < 8; k++) g.add(cb(0.03, 0.06, 0.03, '#fff4e4', 0.2 + k * 0.069, 0.08, 0.4, { r: 0.01, ...ns }));
    g.add(cb(0.3, 0.3, 0.1, '#edd085', -0.5, 0.42, -0.16, { r: 0.06, rx: -0.2 }));
    return g;
  },
  wn_tree() {
    const g = group();
    g.add(cyl(0.2, 0.17, 0.14, '#cd8b6d', 0, 0, 0, { seg: 12 }), cyl(0.06, 0.07, 0.3, '#9c7c63', 0, 0.14, 0, { seg: 8 }));
    [[0.42, 0.4, 0.36], [0.33, 0.68, 0.34], [0.23, 0.94, 0.34]].forEach(([r, y, h]) => { g.add(cyl(0.02, r, h, '#619c7b', 0, y, 0, { seg: 9 })); g.add(cyl(r * 0.42, r * 0.8, h * 0.28, '#f6fbff', 0, y + h * 0.42, 0, { seg: 9 })); });
    g.add(sph(0.06, '#fddb80', 0, 1.3, 0));
    return g;
  },
  wn_table() {
    const g = group();
    g.add(cyl(0.42, 0.42, 0.08, '#cc9d6f', 0, 0.26, 0, { seg: 18 }), cyl(0.3, 0.3, 0.083, '#e2b686', 0, 0.26, 0, { seg: 18, ...ns }));
    for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [0, 0.26]]) g.add(cyl(0.05, 0.05, 0.26, '#a88064', x, 0, z, { seg: 8 }));
    g.add(cyl(0.08, 0.07, 0.12, '#df7671', 0.08, 0.34, 0, { seg: 12 }), cyl(0.07, 0.07, 0.008, '#aa7b5e', 0.08, 0.455, 0, { seg: 12, ...ns }), sph(0.03, '#fff', 0.08, 0.47, 0), torus(0.04, 0.012, '#df7671', 0.17, 0.4, 0));
    g.add(cb(0.26, 0.04, 0.2, '#7091ad', -0.14, 0.34, 0.05, { r: 0.01, ry: 0.3 }));
    return g;
  },
  wn_snowman() {
    const g = group();
    g.add(sph(0.34, '#f6fbff', 0, 0.3, 0), sph(0.24, '#ffffff', 0, 0.76, 0));
    g.add(torus(0.17, 0.05, '#df7671', 0, 0.6, 0, { rx: Math.PI / 2 }), cb(0.09, 0.26, 0.04, '#df7671', 0.12, 0.4, 0.22, { r: 0.015 }));
    g.add(cyl(0.2, 0.2, 0.03, '#766574', 0, 0.94, 0, { seg: 14 }), cyl(0.12, 0.12, 0.18, '#df7671', 0, 0.96, 0, { seg: 12 }));
    g.add(cyl(0.012, 0.035, 0.18, '#f4b36d', 0.02, 0.76, 0.2, { seg: 6, rx: Math.PI / 2 }));
    for (const x of [-0.07, 0.07]) g.add(sph(0.022, '#4a3d4c', x, 0.84, 0.21));
    for (const y of [0.2, 0.36, 0.5]) g.add(sph(0.025, '#4a3d4c', 0, y, 0.32));
    return g;
  },
  // —— 魔法学院 ——
  mg_cauldron() {
    const g = group(), iron = '#756473';
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.5; g.add(cbox(0.05, 0.56, 0.05, iron, Math.cos(a) * 0.34, 0.27, Math.sin(a) * 0.34, { r: 0.01 })); }
    g.add(cyl(0.34, 0.2, 0.3, iron, 0, 0.18, 0, { seg: 16 }), cyl(0.36, 0.34, 0.16, iron, 0, 0.46, 0, { seg: 16 }), torus(0.36, 0.03, '#71717e', 0, 0.62, 0, { rx: Math.PI / 2 }));
    g.add(cyl(0.34, 0.34, 0.02, glow('#8fffa8', '#4fe07a', 0.8, 2), 0, 0.622, 0, ns));
    for (const [x, z, r, y] of [[0.1, 0.08, 0.07, 0.65], [-0.12, -0.02, 0.05, 0.66], [0.02, -0.14, 0.04, 0.64]]) g.add(sph(r, glow('#c7ffd2', '#6fe88f', 0.8, 2), x, y, z));
    for (let k = 0; k < 3; k++) g.add(cb(0.14, 0.06, 0.14, k ? '#a88064' : '#cd8b6d', -0.1 + k * 0.1, 0, 0, { r: 0.02, ry: k }));
    return g;
  },
  mg_books() {
    const g = group(), wood = '#7a638a', cols = ['#df7587', '#6fb4e3', '#ecc677', '#8ccb8d', '#bea4fb'];
    for (const x of [-0.42, 0.42]) g.add(cb(0.06, 1.7, 0.4, wood, x, 0, -0.14, { r: 0.015 }));
    for (const y of [0, 0.55, 1.1, 1.66]) g.add(cb(0.9, 0.05, 0.4, wood, 0, y, -0.14, { r: 0.015 }));
    g.add(cb(0.9, 1.7, 0.03, '#726280', 0, 0, -0.33, { r: 0.005 }));
    for (const y of [0.05, 0.6, 1.15]) for (let k = 0; k < 7; k++) g.add(cb(0.09, 0.34 + (k % 3) * 0.05, 0.28, cols[(k + Math.round(y * 3)) % 5], -0.32 + k * 0.105, y, -0.14, { r: 0.012 }));
    // 飘着的书靠一缕光连着书架
    g.add(cb(0.05, 0.24, 0.05, glow('#d7c8ff', '#b79bff', 0.6, 2), 0.26, 1.2, 0.06, { r: 0.015, ...ns }), cb(0.3, 0.05, 0.22, '#df7587', 0.26, 1.44, 0.08, { r: 0.012, rz: 0.2 }), cb(0.28, 0.012, 0.2, '#f7f0dc', 0.26, 1.49, 0.08, { r: 0.004, rz: 0.2, ...ns }));
    return g;
  },
  mg_chair() {
    const g = group(), c = '#7e67a6', gold = '#e7c676';
    for (const [x, z] of [[-0.28, -0.26], [0.28, -0.26], [-0.28, 0.26], [0.28, 0.26]]) g.add(cyl(0.04, 0.03, 0.36, '#726086', x, 0, z, { seg: 8 }));
    g.add(cb(0.7, 0.14, 0.66, c, 0, 0.36, 0, { r: 0.04 }), cb(0.66, 1.08, 0.1, c, 0, 0.44, -0.28, { r: 0.05 }));
    for (const x of [-0.33, 0.33]) g.add(sph(0.05, gold, x, 1.54, -0.28));
    for (const [x, y, r] of [[0, 1.3, 0.07], [-0.16, 1.02, 0.045], [0.16, 0.86, 0.05], [-0.06, 0.72, 0.035]]) g.add(sph(r, gold, x, y, -0.23));
    return g;
  },
  mg_crystal() {
    const g = group(), brass = '#c89f5f';
    g.add(cyl(0.22, 0.26, 0.05, '#726280', 0, 0, 0, { seg: 14 }), cyl(0.04, 0.06, 0.8, '#7a638a', 0, 0.04, 0, { seg: 10 }), cyl(0.15, 0.06, 0.1, brass, 0, 0.84, 0, { seg: 12 }));
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; g.add(cbox(0.03, 0.18, 0.03, brass, Math.cos(a) * 0.14, 1.0, Math.sin(a) * 0.14, { r: 0.008 })); }
    g.add(sph(0.22, glow('#d7c8ff', '#a98bff', 0.75, 2.6), 0, 1.14, 0), sph(0.06, glow('#ffffff', '#ffffff', 0.9, 3), 0.06, 1.2, 0.14));
    return g;
  },
  mg_broom() {
    const g = group(), wood = '#bb8d69';
    g.add(cb(0.56, 0.05, 0.3, wood, 0, 0, -0.08, { r: 0.015 }), cb(0.05, 1.3, 0.05, wood, -0.22, 0.05, -0.14, { r: 0.012 }), cb(0.05, 1.3, 0.05, wood, 0.22, 0.05, -0.14, { r: 0.012 }), cb(0.5, 0.05, 0.05, wood, 0, 1.2, -0.14, { r: 0.012 }));
    g.add(cbox(0.04, 1.4, 0.04, '#a88064', 0, 0.86, -0.1, { r: 0.012, rx: 0.08 }));
    g.add(cyl(0.05, 0.2, 0.38, '#e0c072', 0, 0.02, -0.04, { seg: 10 }), torus(0.07, 0.02, '#cd8b6d', 0, 0.38, -0.04, { rx: Math.PI / 2 }));
    return g;
  },
  mg_rug() {
    const g = group(), gold = '#e7c676';
    g.add(box(1.84, 0.03, 1.84, '#5d6b9e', 0, 0, 0, { r: 0.01, ...ns }), cyl(0.78, 0.78, 0.034, gold, 0, 0, 0, { seg: 40, ...ns }), cyl(0.72, 0.72, 0.038, '#5d6b9e', 0, 0, 0, { seg: 40, ...ns }));
    // 法阵一层压一层，每层都比下一层高一点，免得共面闪烁
    for (let k = 0; k < 3; k++) g.add(cbox(1.2, 0.006, 0.03, gold, 0, 0.041 + k * 0.001, 0, { r: 0.002, ry: k * Math.PI / 3, ...ns }), cbox(0.62 - k * 0.12, 0.006, 0.62 - k * 0.12, k % 2 ? '#6c7bb9' : gold, 0, 0.045 + k * 0.003, 0, { r: 0.002, ry: k * Math.PI / 4, ...ns }));
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.add(cyl(0.05, 0.05, 0.044, gold, Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62, { seg: 8, ...ns })); }
    return g;
  },
  // —— 小小游乐园 ——
  fa_carousel() {
    const g = group(), gold = '#e7c676', cols = ['#fea7bf', '#90d3f9', '#fddb80'];
    g.add(cyl(0.9, 0.92, 0.12, '#fff4e4', 0, 0, 0, { seg: 24 }), cyl(0.14, 0.16, 1.4, gold, 0, 0.1, 0, { seg: 12 }));
    // 顶棚是一整块锥面，条纹是贴着锥面的细长棱台
    g.add(cyl(0.1, 0.9, 0.42, '#fea7bf', 0, 1.53, 0));
    for (let k = 0; k < 6; k++) { const seg = group(0, 1.53, 0); seg.rotation.y = k / 6 * Math.PI * 2; seg.add(frustum(0.05, 0.44, 0.92, '#fff4e4', 0, -0.225, 0.505, { sz: 0.05, rx: -1.088 })); g.add(seg); }
    g.add(cyl(0.9, 0.9, 0.08, '#fea7bf', 0, 1.46, 0, { seg: 24 }), sph(0.1, gold, 0, 2.02, 0));
    cols.forEach((c, k) => {
      const a = k / 3 * Math.PI * 2 + 0.5, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62, ry = -a;
      g.add(cyl(0.022, 0.022, 1.36, gold, x, 0.1, z, { seg: 6 }));
      g.add(cbox(0.42, 0.18, 0.16, c, x, 0.62, z, { r: 0.06, ry: ry + Math.PI / 2 }), cbox(0.12, 0.26, 0.1, c, x + Math.cos(a + Math.PI / 2) * 0.2, 0.78, z + Math.sin(a + Math.PI / 2) * 0.2, { r: 0.03, ry: ry + Math.PI / 2 }));
    });
    return g;
  },
  fa_popcorn() {
    const g = group(), red = '#e57c74';
    g.add(cb(0.72, 0.46, 0.5, red, 0, 0.12, 0, { r: 0.03 }));
    for (const x of [-0.26, 0, 0.26]) g.add(cb(0.09, 0.47, 0.51, '#fff8f0', x, 0.12, 0, { r: 0.01, ...ns }));
    for (const x of [-0.28, 0.28]) g.add(cyl(0.11, 0.11, 0.05, '#6f747c', x, 0.06, 0.26, { seg: 12, rx: Math.PI / 2 }));
    g.add(cb(0.7, 0.54, 0.48, mat('#e8f8ff', { opacity: 0.25, rough: 0.08 }), 0, 0.58, 0, { r: 0.015, cast: false }));
    for (const [x, z] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) g.add(cb(0.03, 0.54, 0.03, red, x, 0.58, z, { r: 0.006 }));
    g.add(cb(0.8, 0.08, 0.56, red, 0, 1.12, 0, { r: 0.02 }));
    for (let k = 0; k < 20; k++) g.add(sph(0.05, k % 3 ? '#ffe9a8' : '#fff6d8', -0.26 + (k % 5) * 0.13, 0.6 + (k % 3) * 0.05, -0.16 + (k % 4) * 0.1));
    return g;
  },
  fa_balloons() {
    const g = group(), cols = ['#fe9bb8', '#fddb80', '#88dab7', '#87caf7', '#bea4fb', '#feb781'];
    g.add(cb(0.84, 0.06, 0.34, '#cba078', 0, 0, 0, { r: 0.02 }));
    for (const x of [-0.38, 0.38]) g.add(cb(0.06, 1.42, 0.06, '#cba078', x, 0.04, -0.06, { r: 0.012 }));
    g.add(cb(0.84, 0.94, 0.04, '#fff4e4', 0, 0.5, -0.06, { r: 0.008 }), cb(0.92, 0.1, 0.1, '#e57c74', 0, 1.42, -0.06, { r: 0.015 }));
    for (let k = 0; k < 12; k++) g.add(sph(0.1, cols[k % 6], -0.27 + (k % 4) * 0.18, 0.66 + Math.floor(k / 4) * 0.26, 0.02));
    return g;
  },
  fa_bench() {
    const g = group(), cols = ['#fe9bb8', '#fddb80', '#88dab7', '#87caf7'];
    for (const x of [-0.8, 0.8]) { g.add(cb(0.06, 0.82, 0.06, '#6f747c', x, 0, -0.18, { r: 0.012 }), cb(0.06, 0.42, 0.06, '#6f747c', x, 0, 0.22, { r: 0.012 }), cb(0.06, 0.05, 0.5, '#6f747c', x, 0.4, 0.02, { r: 0.012 })); }
    cols.forEach((c, k) => { g.add(cb(1.68, 0.04, 0.11, c, 0, 0.42, -0.16 + k * 0.12, { r: 0.012 })); g.add(cb(1.68, 0.09, 0.03, cols[3 - k], 0, 0.5 + k * 0.1, -0.19, { r: 0.008 })); });
    return g;
  },
  fa_lamp() {
    const g = group();
    g.add(cyl(0.22, 0.26, 0.08, '#6f747c', 0, 0, 0, { seg: 12 }));
    for (let k = 0; k < 7; k++) g.add(cyl(0.08, 0.08, 0.2, k % 2 ? '#fff4e4' : '#e57c74', 0, 0.08 + k * 0.2, 0, { seg: 12 }));
    for (let k = 0; k < 14; k++) { const a = k * 1.05, y = 0.14 + k * 0.095; g.add(sph(0.035, glow('#fff1c4', '#ffc864', 0.9, 3), Math.cos(a) * 0.1, y, Math.sin(a) * 0.1)); }
    g.add(sph(0.14, glow('#fff1c4', '#ffc864', 0.85, 2.8), 0, 1.58, 0));
    return g;
  },
  // —— 复古街机厅 ——
  ar_cabinet() {
    const g = group(), body = '#6f67ac';
    g.add(cb(0.7, 0.72, 0.62, body, 0, 0, 0, { r: 0.03 }), cb(0.7, 0.62, 0.42, body, 0, 0.72, -0.1, { r: 0.03 }), cb(0.72, 0.2, 0.5, '#fa89b3', 0, 1.32, -0.06, { r: 0.03 }));
    g.add(cb(0.72, 0.1, 0.46, '#68629f', 0, 0.68, 0.1, { r: 0.02, rx: 0.2 }));
    g.add(cb(0.56, 0.44, 0.02, glow('#7fd0ff', '#49b6ff', 0.9, 2.4), 0, 0.82, 0.12, { r: 0.01, rx: -0.12 }));
    g.add(cyl(0.012, 0.012, 0.1, '#d3d3dc', -0.14, 0.76, 0.2, { seg: 6 }), sph(0.035, '#f97e7f', -0.14, 0.87, 0.2));
    for (const [x, c] of [[0.08, '#fddb80'], [0.2, '#88dab7']]) g.add(cyl(0.03, 0.03, 0.03, c, x, 0.75, 0.2, { seg: 10 }));
    g.add(cb(0.3, 0.2, 0.02, '#676192', 0, 0.2, 0.31, { r: 0.005 }), cyl(0.03, 0.03, 0.01, '#e0c072', 0, 0.3, 0.32, { seg: 10, rx: Math.PI / 2 }));
    return g;
  },
  ar_claw() {
    const g = group(), pink = '#fd9bbe', metal = '#d8dce4', pane = mat('#e8f8ff', { opacity: 0.2, rough: 0.06 });
    g.add(cb(0.8, 0.62, 0.8, pink, 0, 0, 0, { r: 0.03 }), cb(0.76, 0.84, 0.76, pane, 0, 0.62, 0, { r: 0.01, cast: false }), cb(0.84, 0.18, 0.84, pink, 0, 1.46, 0, { r: 0.03 }));
    for (const [x, z] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) g.add(cb(0.03, 0.84, 0.03, metal, x, 0.62, z, { r: 0.006 }));
    g.add(cyl(0.012, 0.012, 0.42, metal, 0.05, 1.04, 0, { seg: 6 }), cyl(0.06, 0.03, 0.06, metal, 0.05, 0.98, 0, { seg: 8 }));
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; g.add(cb(0.02, 0.12, 0.02, metal, 0.05 + Math.cos(a) * 0.05, 0.88, Math.sin(a) * 0.05, { r: 0.004 })); }
    [['#fddb80', -0.2, -0.14], ['#90d3f9', 0.18, -0.18], ['#bea4fb', -0.1, 0.16], ['#88dab7', 0.22, 0.14]].forEach(([c, x, z]) => { g.add(sph(0.14, c, x, 0.74, z), sph(0.1, c, x, 0.92, z)); for (const d of [-0.07, 0.07]) g.add(sph(0.035, c, x + d, 1.01, z)); });
    g.add(cb(0.2, 0.14, 0.03, '#6f747c', 0.2, 0.2, 0.4, { r: 0.008 }));
    return g;
  },
  ar_stool() {
    const g = group();
    g.add(cyl(0.2, 0.26, 0.04, '#d3d3dc', 0, 0, 0, { seg: 16 }), cyl(0.035, 0.05, 0.38, '#d3d3dc', 0, 0.03, 0, { seg: 8 }));
    g.add(cyl(0.28, 0.28, 0.04, glow('#ff8fd0', '#ff5fb0', 0.9, 2.4), 0, 0.39, 0, { seg: 18 }), cyl(0.27, 0.25, 0.09, '#e06e6c', 0, 0.42, 0, { seg: 18 }));
    return g;
  },
  ar_sign() {
    const g = group(), tube = glow('#ff9fd8', '#ff5fb8', 0.95, 3);
    g.add(cb(0.56, 0.05, 0.3, '#756473', 0, 0, 0, { r: 0.015 }), cb(0.05, 0.42, 0.05, '#756473', 0, 0.05, 0, { r: 0.012 }), cb(0.76, 0.76, 0.05, '#756473', 0, 0.46, 0, { r: 0.03 }));
    for (let k = 0; k < 5; k++) {
      const a0 = -Math.PI / 2 + k * 2 * Math.PI * 2 / 5, a1 = -Math.PI / 2 + (k + 1) * 2 * Math.PI * 2 / 5, r = 0.3, cx = 0, cy = 0.84;
      const x0 = Math.cos(a0) * r, y0 = -Math.sin(a0) * r, x1 = Math.cos(a1) * r, y1 = -Math.sin(a1) * r;
      g.add(cbox(Math.hypot(x1 - x0, y1 - y0), 0.03, 0.03, tube, (x0 + x1) / 2 + cx, (y0 + y1) / 2 + cy, 0.04, { r: 0.012, rz: Math.atan2(y1 - y0, x1 - x0), ...ns }));
    }
    return g;
  },
  ar_jukebox() {
    const g = group(), red = '#d76c6c', gold = '#e7c676';
    g.add(cb(0.76, 0.56, 0.54, red, 0, 0, 0, { r: 0.04 }), cyl(0.38, 0.38, 0.54, red, 0, 0.3, 0, { seg: 22, rx: Math.PI / 2 }));
    g.add(cb(0.56, 0.3, 0.02, glow('#fff1c4', '#ffc864', 0.8, 2.2), 0, 0.52, 0.27, { r: 0.01 }));
    for (let k = 0; k < 5; k++) g.add(cb(0.05, 0.28, 0.01, gold, -0.2 + k * 0.1, 0.53, 0.285, { r: 0.003, ...ns }));
    g.add(torus(0.34, 0.03, glow('#ffd86b', '#ffb83a', 0.9, 2.6), 0, 0.56, 0.27));
    for (let k = 0; k < 4; k++) g.add(cb(0.56, 0.02, 0.01, '#816163', 0, 0.1 + k * 0.08, 0.275, { r: 0.003, ...ns }));
    return g;
  },
  // —— 童话城堡 ——
  cs_throne() {
    const g = group(), gold = '#e7c676', velvet = '#c26475';
    g.add(cb(0.84, 0.1, 0.78, '#a2a9a3', 0, 0, 0, { r: 0.02 }), cb(0.72, 0.34, 0.68, gold, 0, 0.1, 0.02, { r: 0.03 }), cb(0.62, 0.1, 0.58, velvet, 0, 0.44, 0.04, { r: 0.04 }));
    g.add(cb(0.72, 1.14, 0.12, gold, 0, 0.42, -0.3, { r: 0.04 }), cb(0.54, 0.92, 0.04, velvet, 0, 0.52, -0.23, { r: 0.02 }));
    for (const x of [-0.36, 0.36]) { g.add(cb(0.1, 0.1, 0.62, gold, x, 0.62, 0.02, { r: 0.03 }), cb(0.08, 0.2, 0.08, gold, x, 0.44, 0.28, { r: 0.015 }), sph(0.07, gold, x, 1.56, -0.3)); }
    g.add(cb(0.2, 0.2, 0.1, gold, 0, 1.54, -0.3, { r: 0.02, rz: Math.PI / 4 }), sph(0.05, '#fb8895', 0, 1.64, -0.25));
    return g;
  },
  cs_tower() {
    const g = group(), stone = '#d4cfc4';
    g.add(cyl(0.36, 0.42, 0.1, '#ada89d', 0, 0, 0, { seg: 12 }), cyl(0.3, 0.34, 1.06, stone, 0, 0.1, 0, { seg: 12 }), cyl(0.38, 0.32, 0.12, stone, 0, 1.16, 0, { seg: 12 }));
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.add(cb(0.12, 0.12, 0.1, stone, Math.cos(a) * 0.33, 1.28, Math.sin(a) * 0.33, { r: 0.01, ry: -a })); }
    g.add(cyl(0.01, 0.36, 0.56, '#df7d92', 0, 1.28, 0, { seg: 12 }), cyl(0.012, 0.012, 0.26, '#a88064', 0, 1.82, 0, { seg: 6 }), cb(0.18, 0.1, 0.012, '#fddb80', 0.09, 1.98, 0, { r: 0.004 }));
    g.add(cb(0.16, 0.26, 0.04, '#766674', 0, 0.74, 0.3, { r: 0.05 }), cb(0.24, 0.34, 0.04, '#a88064', 0, 0.1, 0.32, { r: 0.05 }));
    for (const [x, y, z] of [[0.1, 0.72, 0.31], [0.2, 0.56, 0.26], [-0.14, 0.82, 0.29], [0.26, 0.38, 0.22], [-0.24, 0.5, 0.22]]) { g.add(sph(0.075, '#88be85', x, y, z), sph(0.05, '#fe9bb2', x + 0.02, y + 0.03, z + 0.05)); }
    return g;
  },
  cs_candle() {
    const g = group(), brass = '#c89f5f', flame = glow('#ffe27a', '#ffb83a', 0.95, 3);
    g.add(cyl(0.2, 0.28, 0.05, brass, 0, 0, 0, { seg: 14 }), cyl(0.03, 0.05, 1.0, brass, 0, 0.04, 0, { seg: 8 }));
    g.add(cb(0.86, 0.05, 0.05, brass, 0, 0.72, 0, { r: 0.012 }), cb(0.05, 0.05, 0.86, brass, 0, 0.72, 0, { r: 0.012 }));
    for (const [x, z, y] of [[0, 0, 1.04], [-0.4, 0, 0.77], [0.4, 0, 0.77], [0, -0.4, 0.77], [0, 0.4, 0.77]]) { g.add(cyl(0.07, 0.05, 0.03, brass, x, y, z, { seg: 10 }), cyl(0.035, 0.035, 0.2, '#fff4e4', x, y + 0.02, z, { seg: 8 }), sph(0.035, flame, x, y + 0.26, z)); }
    return g;
  },
  cs_armor() {
    const g = group(), steel = '#ced5df', dark = '#949caa';
    g.add(cb(0.66, 0.12, 0.5, '#a88064', 0, 0, 0, { r: 0.02 }));
    for (const x of [-0.1, 0.1]) g.add(cb(0.14, 0.62, 0.15, steel, x, 0.12, 0, { r: 0.04 }));
    g.add(cb(0.42, 0.2, 0.24, dark, 0, 0.7, 0, { r: 0.05 }), cb(0.46, 0.42, 0.28, steel, 0, 0.88, 0, { r: 0.08 }));
    for (const x of [-0.29, 0.29]) { g.add(sph(0.1, dark, x, 1.24, 0), cb(0.11, 0.44, 0.11, steel, x, 0.82, 0, { r: 0.03 })); }
    g.add(cb(0.26, 0.28, 0.26, steel, 0, 1.3, 0, { r: 0.09 }), cb(0.2, 0.03, 0.02, '#756473', 0, 1.42, 0.13, { r: 0.004 }), cb(0.04, 0.16, 0.04, '#e06e6c', 0, 1.56, 0, { r: 0.015 }));
    g.add(cb(0.05, 1.0, 0.012, '#e6ebf2', 0.32, 0.12, 0.14, { r: 0.004 }), cb(0.18, 0.03, 0.04, '#e7c676', 0.32, 0.88, 0.14, { r: 0.006 }), cb(0.04, 0.1, 0.1, steel, 0.32, 0.84, 0.08, { r: 0.01 }));
    return g;
  },
  cs_table() {
    const g = group(), wood = '#a88064', iron = '#6f747c';
    g.add(cb(1.84, 0.1, 0.76, wood, 0, 0.62, 0, { r: 0.02 }));
    for (const x of [-0.66, 0.66]) { g.add(cb(0.12, 0.62, 0.58, '#92745f', x, 0, 0, { r: 0.02 }), cb(0.05, 0.11, 0.78, iron, x, 0.615, 0, { r: 0.008 })); }
    g.add(cb(1.2, 0.06, 0.06, '#92745f', 0, 0.3, 0, { r: 0.01 }), cb(1.5, 0.008, 0.3, '#c26475', 0, 0.72, 0, { r: 0.003, ...ns }));
    for (const x of [-0.56, 0.56]) { g.add(cyl(0.06, 0.04, 0.05, '#e7c676', x, 0.72, 0.14, { seg: 10 }), cyl(0.015, 0.015, 0.08, '#e7c676', x, 0.75, 0.14, { seg: 6 }), cyl(0.07, 0.05, 0.1, '#e7c676', x, 0.83, 0.14, { seg: 10 })); }
    g.add(cyl(0.22, 0.2, 0.03, '#eee6d2', 0, 0.725, 0, { seg: 16 }), sph(0.15, '#d19a6a', 0, 0.84, 0));
    for (const x of [-0.14, 0.14]) g.add(cbox(0.14, 0.06, 0.06, '#d59b63', x, 0.82, 0.08, { r: 0.02, ry: x * 4 }));
    return g;
  },
  // 后半卷风格家具与赞助专属家具
  ...STYLE_SET_BUILD_EXT,
  ...SEASON_FURNITURE_BUILD,
};
