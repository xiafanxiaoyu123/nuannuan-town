// 四时家具：花灯夜市、月兔寝室、莓莓下午茶、雨天小窝（由 style-sets.js 聚合导出）。
// 一格 = 1 单位，模型以原点为中心、从地面往上搭；正面朝 +z；灯具发光部分使用 glow 材质。
import { cbox, cyl, frustum, sph, torus, group, glow, mat, mergeStatic } from '../core/kit.js';
import { TONE, bouquet, flower, heart, knob, leaf, legs, ns, plate } from './furniture-parts.js';
import { berry, crescent, lantern, petalBlade, slat, star } from './soft-shapes.js';

const warm = () => glow('#ffd9a6', '#ff9f4a', 0.5, 1.9);
const rosy = () => glow('#ffc4cf', '#ff7d95', 0.42, 1.7);
const moonlit = () => glow('#ffeeb8', '#ffd06a', 0.5, 1.9);
const CORAL = '#f0846f', APRICOT = '#ffd0b8', JADE = '#a9dcc4', BERRY = '#f27289', CREAM = '#fffaf2', SPONGE = '#ffdcae';

const squash = (mesh, x, y, z) => { mesh.scale.set(x, y, z); return mesh; };
const at = (node, x, y, z, rx = 0, ry = 0, rz = 0) => { node.position.set(x, y, z); node.rotation.set(rx, ry, rz); return node; };
const hang = (g, r, color, x, y, z, tassel) => g.add(at(lantern(r, color, tassel), x, y, z));
// 一圈绒球：裱花、荷叶边和云朵边
function dots(g, rx, rz, y, r, count, color) {
  for (let i = 0; i < count; i++) { const a = i / count * Math.PI * 2; g.add(sph(r, color, Math.sin(a) * rx, y, Math.cos(a) * rz, { seg: 10, ...ns })); }
}
// 直边上的一排绒球
function dotRow(g, x0, x1, y, z, r, count, color) {
  for (let i = 0; i < count; i++) g.add(sph(r, color, x0 + (x1 - x0) * i / (count - 1), y, z, { seg: 8, ...ns }));
}
const cloudOutline = (w, d) => shape => {
  const x = w / 2, y = d / 2;
  shape.moveTo(-x * 0.62, -y * 0.86);
  shape.bezierCurveTo(-x * 0.3, -y * 1.1, x * 0.24, -y * 1.08, x * 0.44, -y * 0.84);
  shape.bezierCurveTo(x * 0.98, -y * 0.98, x * 1.16, -y * 0.3, x * 0.84, -y * 0.06);
  shape.bezierCurveTo(x * 1.14, y * 0.42, x * 0.8, y * 0.94, x * 0.38, y * 0.8);
  shape.bezierCurveTo(x * 0.12, y * 1.12, -x * 0.34, y * 1.08, -x * 0.46, y * 0.78);
  shape.bezierCurveTo(-x * 0.98, y * 0.9, -x * 1.16, y * 0.34, -x * 0.84, y * 0.04);
  shape.bezierCurveTo(-x * 1.14, -y * 0.36, -x * 0.94, -y * 0.86, -x * 0.62, -y * 0.86);
};

export const SEASON_FURNITURE_BUILD = {
  // —— 雨天小窝 ——
  rd_bench() {
    const g = group(), pad = '#9fd38c', pad2 = '#8ccb7c', stem = '#6fa857';
    for (const sx of [-1, 1]) for (const z of [-0.22, 0.22]) g.add(cyl(0.05, 0.068, 0.34, stem, sx * 0.64, 0, z));
    g.add(cbox(1.6, 0.08, 0.6, TONE.wood, 0, 0.36, 0, { r: 0.035 }));
    for (const sx of [-1, 1]) {
      const lily = cyl(0.4, 0.37, 0.06, sx < 0 ? pad : pad2, sx * 0.39, 0.4, 0, { seg: 28 });
      lily.scale.z = 0.76;
      g.add(lily);
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3; g.add(at(cbox(0.011, 0.006, 0.26, '#d9f2c4', 0, 0, 0, { r: 0.002, ...ns }), sx * 0.39 + Math.sin(a) * 0.15, 0.461, Math.cos(a) * 0.11, 0, a)); }
      g.add(cyl(0.032, 0.042, 0.56, stem, sx * 0.44, 0.38, -0.31));
    }
    g.add(squash(sph(0.5, pad, 0, 0.84, -0.32), 1.28, 0.74, 0.15));
    for (const [x, y, roll, len] of [[0, 0.88, 0, 0.6], [-0.2, 0.84, 0.75, 0.48], [0.2, 0.84, -0.75, 0.48], [-0.3, 0.73, 1.4, 0.4], [0.3, 0.73, -1.4, 0.4]]) g.add(at(cbox(0.016, len, 0.012, '#d9f2c4', 0, 0, 0, { r: 0.004, ...ns }), x, y, -0.238, 0, 0, roll));
    g.add(cyl(0.018, 0.022, 0.6, stem, 0.77, 0.34, -0.2), squash(sph(0.085, '#ff9fbd', 0.77, 1.0, -0.2), 0.9, 1.35, 0.9), squash(sph(0.05, '#ffd3dd', 0.77, 1.09, -0.2, ns), 0.8, 1.2, 0.8));
    g.add(leaf(0.18, 0.1, TONE.leaf, 0.76, 0.66, -0.18, 1.2, 0.3));
    g.add(squash(sph(0.085, '#77b85c', -0.72, 0.46, 0.08), 1, 0.75, 1));
    for (const sx of [-1, 1]) g.add(sph(0.032, '#77b85c', -0.72 + sx * 0.042, 0.53, 0.11, { seg: 8 }), sph(0.019, '#ffffff', -0.72 + sx * 0.042, 0.535, 0.133, { seg: 8, ...ns }), sph(0.01, TONE.ink, -0.72 + sx * 0.042, 0.537, 0.15, { seg: 6, ...ns }));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  rd_pouf() {
    const g = group(), skin = '#9ccf7a';
    g.add(cyl(0.34, 0.37, 0.28, skin, 0, 0.04, 0, { seg: 24 }), squash(sph(0.34, skin, 0, 0.32, 0), 1, 0.3, 1), squash(sph(0.22, '#d9eeb4', 0, 0.18, 0.318), 1.14, 0.7, 0.22));
    for (const sx of [-1, 1]) {
      g.add(squash(sph(0.11, skin, sx * 0.25, 0.055, 0.29), 1.15, 0.5, 1.05));
      g.add(sph(0.105, skin, sx * 0.19, 0.46, -0.22), sph(0.07, '#ffffff', sx * 0.19, 0.49, -0.155, ns), sph(0.036, TONE.ink, sx * 0.19, 0.49, -0.09, ns), sph(0.012, '#ffffff', sx * 0.178, 0.505, -0.058, { seg: 6, ...ns }));
      g.add(squash(sph(0.04, '#ffb3a8', sx * 0.21, 0.27, 0.3, { seg: 8, ...ns }), 1.1, 0.7, 0.5));
    }
    g.add(cbox(0.15, 0.018, 0.02, '#4f8a4a', 0, 0.275, 0.372, { r: 0.007, ...ns }));
    for (const sx of [-1, 1]) g.add(cbox(0.05, 0.018, 0.02, '#4f8a4a', sx * 0.09, 0.29, 0.365, { r: 0.007, rz: sx * 0.6, ...ns }));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  rd_lamp() {
    const g = group(), cloud = glow('#fbfcff', '#bcd8ff', 0.3, 1.6), rain = glow('#cfeaff', '#6fb8ff', 0.5, 1.7);
    g.add(cyl(0.22, 0.26, 0.06, '#dfe7f2', 0, 0, 0), cyl(0.12, 0.16, 0.05, '#bfd2ea', 0, 0.055, 0), cyl(0.026, 0.032, 1.2, TONE.gold, 0, 0.09, 0));
    g.add(squash(sph(0.24, cloud, 0, 1.43, 0), 1, 0.86, 0.75), squash(sph(0.17, cloud, -0.23, 1.36, 0), 1, 0.9, 0.75), squash(sph(0.19, cloud, 0.23, 1.37, 0), 1, 0.86, 0.75), cbox(0.54, 0.15, 0.25, cloud, 0, 1.31, 0, { r: 0.072 }));
    for (const sx of [-1, 1]) g.add(sph(0.022, TONE.ink, sx * 0.075, 1.43, 0.178, { seg: 8, ...ns }), squash(sph(0.032, '#ffb3c0', sx * 0.13, 1.39, 0.165, { seg: 8, ...ns }), 1.1, 0.65, 0.4));
    for (const [x, drop] of [[-0.27, 0.2], [-0.13, 0.36], [0.07, 0.25], [0.19, 0.42], [0.32, 0.17]]) g.add(cyl(0.004, 0.004, drop, '#cfd8e6', x, 1.24 - drop, 0.05, ns), squash(sph(0.034, rain, x, 1.24 - drop - 0.035, 0.05, { seg: 8 }), 0.8, 1.4, 0.8));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  rd_table() {
    const g = group(), water = mat('#bfe4f7', { rough: 0.12 });
    g.add(cyl(0.22, 0.26, 0.05, TONE.woodDark, 0, 0, 0), cyl(0.06, 0.085, 0.36, TONE.wood, 0, 0.05, 0), cyl(0.43, 0.4, 0.075, TONE.cream, 0, 0.41, 0, { seg: 32 }), cyl(0.37, 0.37, 0.012, water, 0, 0.485, 0, { seg: 32 }));
    for (const r of [0.085, 0.14]) g.add(torus(r, 0.006, '#ffffff', -0.11, 0.498, 0.11, { rx: Math.PI / 2, ...ns }));
    g.add(cyl(0.11, 0.11, 0.012, '#8ccb7c', 0.13, 0.497, -0.11), flower(0.085, '#ff9fbd', TONE.butter, 0.15, 0.525, -0.13));
    // 纸船：上宽下窄的船身，中间折起一张尖帆
    g.add(at(frustum(0.24, 0.13, 0.055, '#ffffff', 0, 0, 0, { sz: 0.4 }), -0.11, 0.52, -0.11, 0, 0.5), at(frustum(0.004, 0.12, 0.11, '#ffd9e1', 0, 0, 0, { sz: 0.16 }), -0.11, 0.602, -0.11, 0, 0.5));
    g.add(cyl(0.05, 0.04, 0.065, '#ffd85f', 0.19, 0.497, 0.15), cyl(0.042, 0.042, 0.006, '#c99466', 0.19, 0.56, 0.15, ns), torus(0.026, 0.009, '#ffd85f', 0.245, 0.532, 0.15));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  rd_stand() {
    const g = group();
    g.add(cyl(0.17, 0.15, 0.42, '#8cc3ea', -0.16, 0, -0.08), cyl(0.185, 0.185, 0.045, '#ffffff', -0.16, 0.39, -0.08), cyl(0.162, 0.162, 0.035, '#ffffff', -0.16, 0.08, -0.08));
    for (const [x, z, color, roll] of [[-0.21, -0.1, '#ffd85f', 0.16], [-0.1, -0.06, '#ff9fae', -0.18]]) {
      const umbrella = group(x, 0.14, z, cyl(0.011, 0.011, 0.7, TONE.woodDark, 0, 0, 0, ns), cyl(0.072, 0.018, 0.4, color, 0, 0.18, 0, { seg: 10 }), sph(0.026, TONE.gold, 0, 0.6, 0, ns), torus(0.042, 0.012, TONE.woodDark, 0.042, 0.7, 0, ns));
      umbrella.rotation.z = roll;
      g.add(umbrella);
    }
    for (const [x, z] of [[0.12, 0.14], [0.29, 0.07]]) {
      g.add(cbox(0.14, 0.11, 0.23, '#ffd04a', x, 0.065, z + 0.03, { r: 0.05 }), cyl(0.07, 0.068, 0.23, '#ffd04a', x, 0.07, z - 0.02), cyl(0.078, 0.078, 0.038, '#ffffff', x, 0.29, z - 0.02), cbox(0.15, 0.024, 0.24, '#e8a83a', x, 0.012, z + 0.03, { r: 0.008 }));
    }
    g.add(bouquet(0.12, 0.3, 0.12, ['#ff9fbd', '#ffffff', '#b9a4f2'], 0.85));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  rd_rug() {
    const g = group(), water = '#bfe0f5';
    const pool = (r, color, x, z, sz, h) => { const m = cyl(r, r, h, color, x, 0, z, { seg: 40, ...ns }); m.scale.z = sz; return m; };
    g.add(pool(0.86, water, 0, 0, 0.88, 0.022), pool(0.36, water, -0.6, 0.48, 0.9, 0.02), pool(0.3, water, 0.66, -0.45, 0.92, 0.018), pool(0.2, water, 0.72, 0.6, 1, 0.016));
    for (const [x, z, r] of [[-0.18, -0.12, 0.16], [-0.18, -0.12, 0.28], [0.34, 0.28, 0.12], [0.34, 0.28, 0.21], [-0.6, 0.48, 0.14]]) g.add(torus(r, 0.008, '#ffffff', x, 0.024, z, { rx: Math.PI / 2, ...ns }));
    for (const [x, z, r] of [[0.5, -0.22, 0.14], [-0.44, 0.06, 0.1]]) g.add(pool(r, '#8ccb7c', x, z, 1, 0.032));
    g.add(flower(0.09, '#ff9fbd', TONE.butter, 0.5, 0.045, -0.22));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  // —— 花灯夜市 ——
  lf_rabbitlamp() {
    const g = group(), paper = glow('#fff1de', '#ffb877', 0.42, 1.8);
    g.add(cbox(0.44, 0.055, 0.66, TONE.wood, 0, 0.17, 0, { r: 0.024 }));
    for (const sx of [-1, 1]) for (const z of [-0.23, 0.23]) {
      g.add(at(cyl(0.1, 0.1, 0.055, CORAL), sx * 0.25 + 0.0275, 0.1, z, 0, 0, Math.PI / 2), sph(0.03, TONE.gold, sx * 0.285, 0.1, z, ns));
    }
    g.add(squash(sph(0.26, paper, 0, 0.42, -0.06), 0.92, 0.86, 1.14), squash(sph(0.19, paper, 0, 0.68, 0.2), 1.02, 0.94, 0.94), sph(0.07, '#fff6ea', 0, 0.44, -0.37));
    for (const angle of [-0.6, 0, 0.6]) { const rib = torus(0.262, 0.009, '#f6c79a', 0, 0.42, -0.06, ns); rib.scale.set(0.92, 0.86, 1.14); rib.rotation.y = Math.PI / 2 + angle; g.add(rib); }
    for (const sx of [-1, 1]) {
      const ear = group(sx * 0.085, 0.8, 0.16, squash(sph(0.075, paper, 0, 0.14, 0), 0.8, 2.1, 0.6), squash(sph(0.05, '#ffb9a4', 0, 0.14, 0.022, ns), 0.7, 2.1, 0.6));
      ear.rotation.set(-0.16, 0, -sx * 0.2);
      g.add(ear, sph(0.021, TONE.ink, sx * 0.075, 0.71, 0.366, ns), squash(sph(0.032, '#ff9fae', sx * 0.115, 0.652, 0.342, ns), 1, 0.7, 0.5));
    }
    g.add(squash(sph(0.018, '#f27289', 0, 0.675, 0.384, ns), 1.2, 0.9, 0.7));
    g.add(at(cyl(0.013, 0.017, 0.66, TONE.wood), 0, 0.47, 0.44, 0.5), sph(0.03, CORAL, 0, 0.77, 0.6, ns));
    hang(g, 0.062, warm(), 0, 0.75, 0.6, CORAL);
    return g;
  },
  lf_arch() {
    const g = group();
    for (const sx of [-1, 1]) {
      g.add(cyl(0.17, 0.19, 0.14, '#efe4d8', sx * 0.78, 0, 0), cyl(0.055, 0.065, 1.86, TONE.wood, sx * 0.78, 0.12, 0), cyl(0.08, 0.08, 0.06, CORAL, sx * 0.78, 0.22, 0), cyl(0.08, 0.08, 0.06, CORAL, sx * 0.78, 1.42, 0), sph(0.085, TONE.gold, sx * 0.78, 2.03, 0));
    }
    g.add(cbox(1.74, 0.09, 0.13, TONE.wood, 0, 1.9, 0, { r: 0.04 }), cbox(1.5, 0.05, 0.07, TONE.wood, 0, 1.6, 0, { r: 0.022 }));
    for (let i = 0; i < 9; i++) g.add(at(petalBlade(0.17, 0.2, 0.02, i % 2 ? CREAM : CORAL), -0.68 + i * 0.17, 1.875, 0.07));
    for (const [x, y, size, c] of [[-0.16, 2.0, 0.13, '#ffb9a4'], [0, 2.04, 0.17, CORAL], [0.17, 2.0, 0.13, '#ffb9a4']]) g.add(at(flower(size, c, TONE.butter), x, y, 0.02, Math.PI / 2 - 0.2));
    [[-0.52, 0.12, 0.13], [-0.27, 0.2, 0.115], [0, 0.26, 0.15], [0.27, 0.2, 0.115], [0.52, 0.12, 0.13]].forEach(([x, drop, r], i) => {
      g.add(cyl(0.008, 0.008, drop, TONE.gold, x, 1.57 - drop, 0, ns));
      hang(g, r, i % 2 ? rosy() : warm(), x, 1.57 - drop, 0, i % 2 ? '#ff9fae' : CORAL);
    });
    for (const sx of [-1, 1]) g.add(flower(0.1, '#ff9fae', TONE.butter, sx * 0.72, 0.17, 0.12), flower(0.08, '#ffd0b8', TONE.butter, sx * 0.86, 0.17, 0.1), leaf(0.16, 0.08, TONE.leaf, sx * 0.78, 0.15, 0.1, sx * 0.5, 0.2));
    return g;
  },
  lf_stall() {
    const g = group();
    g.add(cbox(1.54, 0.1, 0.52, TONE.woodDark, 0, 0.05, 0, { r: 0.03 }), cbox(1.66, 0.62, 0.62, TONE.wood, 0, 0.37, 0, { r: 0.05 }), cbox(1.78, 0.075, 0.76, TONE.cream, 0, 0.715, 0, { r: 0.034 }));
    for (let i = 0; i < 8; i++) g.add(at(petalBlade(0.225, 0.3, 0.02, i % 2 ? APRICOT : CORAL), -0.756 + i * 0.216, 0.69, 0.325));
    for (const sx of [-1, 1]) for (const z of [-0.3, 0.3]) g.add(cyl(0.028, 0.032, 1.06, TONE.woodDark, sx * 0.8, 0.74, z));
    for (let i = 0; i < 8; i++) {
      const color = i % 2 ? CREAM : CORAL, x = -0.79 + i * 0.226;
      g.add(at(cbox(0.226, 0.05, 0.98, color, 0, 0, 0, { r: 0.02 }), x, 1.85, 0.02, 0.24), at(petalBlade(0.226, 0.17, 0.015, color), x, 1.755, 0.5));
    }
    g.add(cbox(0.66, 0.035, 0.42, '#eef1f2', -0.3, 0.77, 0.08, { r: 0.016 }), at(crescent(0.11, 0.016, '#e9a94c'), -0.4, 0.796, 0.08, -Math.PI / 2), at(star(0.05, '#e9a94c'), -0.2, 0.796, 0.02, -Math.PI / 2), at(star(0.038, '#e9a94c'), -0.13, 0.796, 0.17, -Math.PI / 2));
    g.add(cyl(0.11, 0.09, 0.13, '#d99a63', 0.24, 0.752, 0.02), cyl(0.09, 0.09, 0.012, '#e2902f', 0.24, 0.868, 0.02, ns), at(cyl(0.012, 0.012, 0.22, TONE.woodDark), 0.3, 0.8, 0.02, 0, 0, -0.9));
    g.add(cyl(0.12, 0.13, 0.17, '#eacb8c', 0.6, 0.752, 0.06), torus(0.127, 0.012, CORAL, 0.6, 0.83, 0.06, { rx: Math.PI / 2 }));
    [[-0.07, -0.02, -0.2, 'star'], [0.02, 0.05, 0.02, 'moon'], [0.09, -0.04, 0.24, 'heart']].forEach(([x, z, lean, kind]) => {
      const stick = group(0.6 + x, 0.9, 0.06 + z, cyl(0.007, 0.007, 0.26, CREAM, 0, 0, 0, ns)), candy = '#eeb152';
      stick.add(kind === 'star' ? at(star(0.065, candy), 0, 0.32, 0) : kind === 'moon' ? at(crescent(0.075, 0.016, candy), 0, 0.34, 0) : heart(0.13, candy, 0, 0.32, 0, 0.024));
      stick.rotation.z = -lean;
      g.add(stick);
    });
    hang(g, 0.1, warm(), -0.66, 1.68, 0.38, CORAL);
    hang(g, 0.1, warm(), 0.66, 1.68, 0.38, CORAL);
    return g;
  },
  lf_boat() {
    const g = group();
    g.add(cyl(0.3, 0.24, 0.1, '#dfe9e6', 0, 0, 0), cyl(0.44, 0.33, 0.215, '#f3f6f3', 0, 0.09, 0), torus(0.425, 0.035, JADE, 0, 0.34, 0, { rx: Math.PI / 2 }), cyl(0.41, 0.41, 0.02, mat('#a2dbe6', { rough: 0.14 }), 0, 0.31, 0, ns));
    for (const [x, z, k, color] of [[-0.14, 0.1, 1, '#ff9fae'], [0.18, 0.02, 0.86, '#ffd0b8'], [-0.02, -0.2, 0.76, '#ffc2cb']]) {
      const lotus = group(x, 0.34, z);
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 6; i++) {
        const blade = petalBlade(0.105, ring ? 0.115 : 0.14, 0.03, ring ? TONE.cream : color);
        blade.rotation.order = 'YXZ';
        blade.rotation.set(-(ring ? 2.72 : 2.15), (i + ring * 0.5) / 6 * Math.PI * 2, 0);
        lotus.add(blade);
      }
      lotus.add(sph(0.045, moonlit(), 0, 0.06, 0, ns));
      lotus.scale.setScalar(k);
      g.add(lotus);
    }
    for (const [x, z, r] of [[0.1, 0.25, 0.085], [-0.29, -0.09, 0.075], [0.25, -0.2, 0.065]]) g.add(cyl(r, r, 0.012, TONE.leaf, x, 0.334, z, ns));
    return g;
  },
  lf_bench() {
    const g = group();
    legs(g, 0.7, 0.24, 0.32, TONE.woodDark, 0.045);
    g.add(cbox(1.62, 0.085, 0.64, TONE.wood, 0, 0.35, 0, { r: 0.036 }), cbox(1.5, 0.12, 0.56, CORAL, 0, 0.44, 0, { r: 0.055 }));
    for (const x of [-0.5, 0, 0.5]) for (const z of [-0.12, 0.13]) g.add(sph(0.022, TONE.butter, x, 0.5, z, { seg: 8, ...ns }));
    for (const sx of [-1, 1]) {
      const roll = at(cyl(0.105, 0.105, 0.54, APRICOT), sx * 0.7, 0.57, -0.27, Math.PI / 2);
      roll.position.set(sx * 0.7, 0.57, 0);
      g.add(roll, at(cyl(0.05, 0.05, 0.56, TONE.gold), sx * 0.7, 0.57, 0, Math.PI / 2));
    }
    g.add(cyl(0.026, 0.032, 1.5, TONE.woodDark, -0.72, 0.3, -0.27), at(cyl(0.02, 0.02, 0.36, TONE.woodDark), -0.56, 1.75, -0.27, 0, 0, Math.PI / 2 - 0.12), sph(0.04, TONE.gold, -0.72, 1.82, -0.27, ns));
    hang(g, 0.15, warm(), -0.42, 1.72, -0.27, CORAL);
    return g;
  },
  lf_riddle() {
    const g = group();
    for (const sx of [-1, 1]) {
      g.add(cyl(0.032, 0.036, 1.5, TONE.wood, sx * 0.36, 0.04, 0), cbox(0.09, 0.05, 0.42, TONE.woodDark, sx * 0.36, 0.03, 0, { r: 0.022 }), sph(0.045, TONE.gold, sx * 0.36, 1.57, 0, ns));
    }
    for (const y of [1.44, 0.8]) g.add(at(cyl(0.022, 0.022, 0.84, TONE.wood), 0, y, 0, 0, 0, Math.PI / 2));
    [[-0.22, 1.42, CREAM, 0.42], [0, 1.42, '#ffc4b4', 0.48], [0.22, 1.42, '#d5efe2', 0.4], [-0.12, 0.78, '#ffe9b8', 0.38], [0.13, 0.78, CREAM, 0.42]].forEach(([x, y, color, length], i) => {
      const slip = group(x, y, 0.03, cbox(0.15, length, 0.014, color, 0, -length / 2, 0, { r: 0.006 }), sph(0.02, CORAL, 0, -0.01, 0.01, { seg: 8, ...ns }));
      for (let k = 0; k < 4; k++) slip.add(slat(k % 2 ? 0.05 : 0.07, 0.016, 0.004, '#8d7a86', 0, -0.09 - k * 0.062, 0.009));
      slip.rotation.set(0.04, 0, (i % 2 ? 1 : -1) * 0.035);
      g.add(slip);
    });
    hang(g, 0.1, rosy(), 0.44, 1.42, 0.02, '#ff9fae');
    g.add(at(cyl(0.012, 0.012, 0.16, TONE.woodDark), 0.44, 1.44, 0.02, 0, 0, Math.PI / 2));
    return g;
  },

  // —— 月兔寝室 ——
  mr_bed() {
    const g = group();
    for (const sx of [-1, 1]) for (const z of [-0.66, 0.7]) g.add(sph(0.12, TONE.white, sx * 0.72, 0.1, z));
    g.add(cbox(1.68, 0.2, 1.72, TONE.lilac, 0, 0.25, 0.04, { r: 0.09 }), cbox(1.6, 0.2, 1.62, TONE.white, 0, 0.41, 0.04, { r: 0.09 }));
    g.add(cbox(1.7, 0.16, 1.1, '#cbbef3', 0, 0.475, 0.34, { r: 0.075 }), cbox(1.72, 0.07, 0.24, TONE.cream, 0, 0.545, -0.17, { r: 0.034 }));
    for (const [x, z, r, turn] of [[-0.5, 0.18, 0.075, 0.2], [0.1, 0.5, 0.09, -0.3], [0.56, 0.2, 0.06, 0.5], [-0.3, 0.68, 0.06, -0.1], [0.5, 0.7, 0.07, 0.3]]) g.add(at(star(r, TONE.butter), x, 0.56, z, -Math.PI / 2, 0, turn));
    for (const sx of [-1, 1]) g.add(at(cbox(0.6, 0.17, 0.38, TONE.white, 0, 0, 0, { r: 0.08 }), sx * 0.38, 0.6, -0.52, -0.22));
    g.add(at(crescent(0.15, 0.07, TONE.butter), 0.06, 0.7, -0.38, -0.3, 0, 0.8));
    for (const [x, y, r] of [[-0.66, 0.66, 0.24], [-0.34, 0.86, 0.3], [0.06, 0.94, 0.33], [0.44, 0.84, 0.29], [0.7, 0.64, 0.22]]) g.add(squash(sph(r, TONE.white, x, y, -0.84), 1, 1, 0.44));
    g.add(cbox(1.6, 0.6, 0.2, TONE.white, 0, 0.5, -0.84, { r: 0.09 }));
    for (const sx of [-1, 1]) {
      const ear = group(sx * 0.2 + 0.05, 1.2, -0.84, squash(sph(0.13, TONE.white, 0, 0.16, 0), 0.8, 2, 0.6), squash(sph(0.085, '#ffd0de', 0, 0.16, 0.036, ns), 0.7, 2, 0.6));
      ear.rotation.z = -sx * 0.2;
      g.add(ear);
    }
    return g;
  },
  mr_mooncouch() {
    const g = group(), moon = crescent(0.88, 0.5, '#ffe7a6', 0.955, 0.467);
    moon.rotation.z = Math.PI / 2;
    moon.position.set(0, 0.92, 0);
    g.add(moon);
    for (const [x, z, r] of [[-0.52, 0.16, 0.15], [-0.32, 0.22, 0.17], [0.34, 0.2, 0.16], [0.54, 0.14, 0.14], [-0.46, -0.18, 0.15], [0.46, -0.18, 0.15]]) g.add(sph(r, TONE.white, x, r * 0.92, z));
    g.add(cbox(0.98, 0.13, 0.54, '#cbbef3', 0, 0.55, 0.03, { r: 0.06 }));
    for (const [x, y, r] of [[-0.42, 0.82, 0.2], [-0.14, 0.92, 0.24], [0.17, 0.9, 0.23], [0.44, 0.8, 0.19]]) g.add(squash(sph(r, TONE.white, x, y, -0.25), 1, 1, 0.5));
    for (const sx of [-1, 1]) g.add(at(cbox(0.32, 0.32, 0.13, sx > 0 ? TONE.lilac : TONE.cream, 0, 0, 0, { r: 0.06 }), sx * 0.27, 0.75, -0.08, -0.24, 0, sx * -0.12));
    g.add(at(star(0.07, TONE.butter), -0.27, 0.765, -0.005, -0.24));
    return g;
  },
  mr_mirror() {
    const g = group(), tilt = group(0, 0.93, 0);
    const oval = (r, depth, color, z) => { const disc = at(cyl(r, r, depth, color), 0, 0, z, Math.PI / 2); disc.scale.z = 1.62; return disc; };
    tilt.add(oval(0.36, 0.09, TONE.white, 0), oval(0.3, 0.02, '#d9efff', 0.05), at(slat(0.045, 0.5, 0.004, '#f6fcff'), -0.08, 0.05, 0.063, 0, 0, -0.42), at(slat(0.02, 0.36, 0.004, '#f6fcff'), 0.01, 0.02, 0.063, 0, 0, -0.42));
    for (const sx of [-1, 1]) {
      const ear = group(sx * 0.15, 0.54, 0, squash(sph(0.1, TONE.white, 0, 0.15, 0), 0.82, 2, 0.6), squash(sph(0.066, '#ffd0de', 0, 0.15, 0.028, ns), 0.74, 2, 0.6));
      ear.rotation.z = -sx * 0.24;
      tilt.add(ear);
    }
    tilt.add(at(crescent(0.09, 0.03, TONE.butter), 0, 0.51, 0.07, 0, 0, 1.2));
    tilt.rotation.x = -0.07;
    g.add(tilt);
    for (const sx of [-1, 1]) g.add(cyl(0.028, 0.034, 0.96, TONE.lilacDeep, sx * 0.41, 0.06, 0), sph(0.045, TONE.gold, sx * 0.41, 0.98, 0, ns), at(cyl(0.022, 0.022, 0.1, TONE.gold), sx * 0.36 + 0.05, 0.93, 0, 0, 0, Math.PI / 2), sph(0.12, TONE.white, sx * 0.38, 0.12, 0.02), sph(0.09, TONE.white, sx * 0.3, 0.09, 0.14));
    g.add(cbox(0.72, 0.05, 0.08, TONE.lilacDeep, 0, 0.2, 0, { r: 0.022 }));
    return g;
  },
  mr_lamp() {
    const g = group(), moon = crescent(0.32, 0.09, moonlit());
    g.add(cyl(0.2, 0.24, 0.07, TONE.white, 0, 0, 0), cyl(0.022, 0.026, 1.02, TONE.lilacDeep, 0, 0.06, 0), sph(0.045, TONE.gold, 0, 1.06, 0, ns));
    moon.position.set(0, 1.4, 0);
    moon.rotation.z = 0.75;
    g.add(moon);
    const bunny = group(-0.02, 1.235, 0, squash(sph(0.085, TONE.white, 0, 0.05, 0), 1.06, 0.9, 1), sph(0.062, TONE.white, 0.045, 0.145, 0.01), sph(0.03, TONE.white, -0.09, 0.045, 0, ns));
    for (const z of [-0.028, 0.03]) bunny.add(at(squash(sph(0.03, TONE.white), 0.7, 2, 0.6), 0.03, 0.235, z, 0, 0, 0.2));
    bunny.add(sph(0.01, TONE.ink, 0.092, 0.158, 0.034, ns), sph(0.01, TONE.ink, 0.092, 0.158, -0.014, ns));
    g.add(bunny);
    g.add(cyl(0.006, 0.006, 0.14, TONE.gold, 0.3, 1.22, 0, ns), at(star(0.055, moonlit()), 0.3, 1.17, 0));
    for (const [x, y] of [[-0.05, 0.4], [0.05, 0.72]]) g.add(at(star(0.036, TONE.butter), x, y, 0.03));
    return g;
  },
  mr_table() {
    const g = group();
    g.add(plate(cloudOutline(0.84, 0.74), 0.07, TONE.white, 0, 0.47, 0), cyl(0.05, 0.07, 0.42, TONE.lilacDeep, 0, 0.06, 0), cyl(0.23, 0.26, 0.07, TONE.lilac, 0, 0, 0), cyl(0.11, 0.06, 0.05, TONE.lilacDeep, 0, 0.43, 0));
    g.add(cyl(0.062, 0.052, 0.15, mat('#eaf6ff', { opacity: 0.6, rough: 0.15 }), -0.17, 0.54, 0.06, ns), cyl(0.052, 0.046, 0.1, '#ffffff', -0.17, 0.545, 0.06, ns), at(cyl(0.008, 0.008, 0.2, TONE.pink), -0.155, 0.56, 0.06, 0, 0, -0.2));
    g.add(cyl(0.13, 0.1, 0.02, TONE.blush, 0.14, 0.54, 0.1, ns), at(star(0.05, '#eebf7e'), 0.1, 0.572, 0.12, -Math.PI / 2), at(star(0.05, '#e5b06c'), 0.18, 0.572, 0.07, -Math.PI / 2, 0, 0.5), at(crescent(0.045, 0.02, '#eebf7e'), 0.15, 0.594, 0.13, -Math.PI / 2));
    g.add(at(cyl(0.1, 0.1, 0.06, TONE.lilac), 0.08, 0.655, -0.2, Math.PI / 2), at(cyl(0.078, 0.078, 0.066, TONE.cream), 0.08, 0.655, -0.2, Math.PI / 2, 0, 0));
    for (const sx of [-1, 1]) g.add(sph(0.03, TONE.butter, 0.08 + sx * 0.07, 0.755, -0.17, ns), sph(0.022, TONE.lilacDeep, 0.08 + sx * 0.06, 0.555, -0.17, ns));
    g.add(slat(0.01, 0.05, 0.006, TONE.ink, 0.08, 0.675, -0.1), at(slat(0.01, 0.036, 0.006, TONE.ink), 0.095, 0.655, -0.1, 0, 0, Math.PI / 2));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  mr_rug() {
    const g = group();
    g.add(plate(cloudOutline(1.86, 1.8), 0.03, TONE.lilac, 0, 0, 0, 0.012), plate(cloudOutline(1.6, 1.54), 0.02, '#efe9ff', 0, 0.026, 0, 0.008));
    g.add(at(crescent(0.42, 0.016, TONE.butter), -0.06, 0.05, 0.04, -Math.PI / 2, 0, 0.7));
    for (const [x, z, r, turn] of [[0.36, -0.3, 0.1, 0.2], [0.5, 0.16, 0.065, -0.2], [-0.52, -0.36, 0.07, 0.4], [0.18, 0.5, 0.075, 0.1], [-0.46, 0.46, 0.06, -0.3]]) g.add(at(star(r, '#c5b6f2'), x, 0.048, z, -Math.PI / 2, 0, turn));
    return g;
  },

  // —— 莓莓下午茶 ——
  bt_sofa() {
    const g = group();
    g.add(cbox(1.62, 0.2, 0.68, SPONGE, 0, 0.17, 0, { r: 0.07 }), cbox(1.6, 0.08, 0.66, CREAM, 0, 0.3, 0, { r: 0.036 }));
    dotRow(g, -0.74, 0.74, 0.275, 0.33, 0.055, 15, CREAM);
    g.add(cbox(0.6, 0.13, 0.54, '#ffb1c0', -0.31, 0.4, 0.05, { r: 0.06 }), cbox(0.6, 0.13, 0.54, '#ffb1c0', 0.31, 0.4, 0.05, { r: 0.06 }));
    g.add(cbox(1.5, 0.46, 0.17, '#ffc9d3', 0, 0.55, -0.25, { r: 0.08 }));
    dotRow(g, -0.62, 0.62, 0.79, -0.25, 0.075, 10, CREAM);
    for (const x of [-0.42, 0, 0.42]) g.add(at(berry(0.17, BERRY), x, 0.92, -0.25, 0, 0, Math.PI));
    for (const sx of [-1, 1]) { // 扶手是两卷草莓瑞士卷，切面朝前
      g.add(at(cyl(0.155, 0.155, 0.62, '#ff9fb0'), sx * 0.72, 0.5, -0.29, Math.PI / 2), at(cyl(0.128, 0.128, 0.02, CREAM), sx * 0.72, 0.5, 0.322, Math.PI / 2));
      g.children.at(-2).position.z = 0.02;
      g.add(torus(0.082, 0.02, '#ff9fb0', sx * 0.72, 0.5, 0.334, ns), sph(0.032, '#ff9fb0', sx * 0.72, 0.5, 0.33, ns), cyl(0.05, 0.04, 0.09, TONE.gold, sx * 0.66, 0, 0.22), cyl(0.05, 0.04, 0.09, TONE.gold, sx * 0.66, 0, -0.22));
    }
    return g;
  },
  bt_table() {
    const g = group();
    g.add(cyl(0.24, 0.28, 0.06, CREAM, 0, 0, 0), cyl(0.05, 0.075, 0.5, CREAM, 0, 0.05, 0), cyl(0.42, 0.42, 0.06, CREAM, 0, 0.56, 0), cyl(0.415, 0.46, 0.13, '#ffb9c6', 0, 0.455, 0));
    dots(g, 0.46, 0.46, 0.465, 0.045, 24, CREAM);
    const pot = group(-0.13, 0.62, 0.05, squash(sph(0.11, '#ffc9d3', 0, 0.095, 0), 1.06, 0.88, 1.06), cyl(0.06, 0.07, 0.02, CREAM, 0, 0.175, 0, ns), sph(0.022, BERRY, 0, 0.21, 0, ns), torus(0.05, 0.013, CREAM, 0.13, 0.1, 0, ns), at(cyl(0.013, 0.026, 0.11, '#ffc9d3'), -0.14, 0.12, 0, 0, 0, 0.75));
    pot.rotation.y = -0.5;
    g.add(pot);
    g.add(cyl(0.075, 0.06, 0.014, CREAM, 0.13, 0.62, 0.22, ns), cyl(0.05, 0.036, 0.055, CREAM, 0.13, 0.634, 0.22, ns), cyl(0.042, 0.042, 0.006, '#d99a63', 0.13, 0.686, 0.22, ns));
    g.add(cyl(0.03, 0.05, 0.12, TONE.gold, 0.16, 0.62, -0.12, ns), cyl(0.155, 0.13, 0.018, CREAM, 0.16, 0.73, -0.12), cyl(0.1, 0.1, 0.07, SPONGE, 0.16, 0.748, -0.12), cyl(0.105, 0.105, 0.03, '#ffb1c0', 0.16, 0.81, -0.12));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(sph(0.022, CREAM, 0.16 + Math.sin(a) * 0.08, 0.848, -0.12 + Math.cos(a) * 0.08, { seg: 8, ...ns })); }
    g.add(at(berry(0.085, BERRY), 0.16, 0.895, -0.12, 0, 0, Math.PI));
    return g;
  },
  bt_chair() {
    const g = group();
    legs(g, 0.22, 0.2, 0.4, CREAM, 0.036);
    g.add(cyl(0.31, 0.3, 0.07, CREAM, 0, 0.39, 0), cyl(0.27, 0.285, 0.09, '#ffb1c0', 0, 0.45, 0.01));
    dots(g, 0.295, 0.295, 0.455, 0.035, 18, CREAM);
    const back = group(0, 0.55, -0.27), body = petalBlade(0.6, 0.66, 0, BERRY);
    body.rotation.z = Math.PI;
    body.scale.z = 5.4;
    back.add(body);
    for (const [x, y] of [[-0.13, 0.42], [0.13, 0.42], [0, 0.32], [-0.13, 0.2], [0.13, 0.2], [0, 0.52]]) back.add(squash(sph(0.022, TONE.butter, x, y, 0.085, { seg: 8, ...ns }), 0.8, 1.3, 0.5));
    for (let i = -2; i <= 2; i++) back.add(at(petalBlade(0.11, 0.2, 0.05, i % 2 ? TONE.leafLight : TONE.leaf), i * 0.07, 0.68, 0.06, 0.12, 0, i * 0.42));
    back.add(cyl(0.02, 0.026, 0.1, TONE.leafDark, 0, 0.66, 0, ns));
    back.rotation.x = -0.1;
    g.add(back);
    return g;
  },
  bt_shelf() {
    const g = group();
    for (const sx of [-1, 1]) for (const z of [-0.26, 0.26]) g.add(cyl(0.05, 0.036, 0.1, TONE.gold, sx * 0.7, 0, z));
    g.add(cbox(1.64, 0.6, 0.66, '#ffc9d3', 0, 0.39, 0, { r: 0.05 }), cbox(1.72, 0.06, 0.72, CREAM, 0, 0.71, 0, { r: 0.028 }), cbox(1.64, 0.76, 0.05, '#ffdbe2', 0, 1.09, -0.29, { r: 0.022 }), cbox(1.72, 0.1, 0.7, CREAM, 0, 1.5, -0.0, { r: 0.045 }));
    for (const x of [-0.53, 0, 0.53]) g.add(cbox(0.46, 0.44, 0.03, '#ffe3e8', x, 0.39, 0.335, { r: 0.014 }), heart(0.13, BERRY, x, 0.42, 0.36, 0.02), knob(x, 0.24, 0.365));
    for (const sx of [-1, 1]) g.add(cbox(0.06, 0.76, 0.6, CREAM, sx * 0.79, 1.09, 0, { r: 0.026 }));
    g.add(cbox(1.54, 0.035, 0.54, CREAM, 0, 1.1, -0.01, { r: 0.016 }));
    g.add(cbox(1.52, 0.7, 0.012, mat('#e8f7ff', { opacity: 0.24, rough: 0.1 }), 0, 1.09, 0.28, { r: 0.004, ...ns }));
    dotRow(g, -0.78, 0.78, 1.455, 0.345, 0.058, 15, '#ffb9c6');
    const cake = (x, y, base, top, k = 1) => {
      const c = group(x, y, 0, cyl(0.13, 0.11, 0.02, TONE.gold, 0, 0, 0, ns), cyl(0.1, 0.1, 0.09, base, 0, 0.02, 0), cyl(0.106, 0.106, 0.035, top, 0, 0.1, 0));
      c.add(at(berry(0.085, BERRY), 0, 0.175, 0, 0, 0, Math.PI));
      c.scale.setScalar(k);
      g.add(c);
    };
    cake(-0.5, 0.74, SPONGE, CREAM, 1.15); cake(0, 0.74, '#ffb1c0', CREAM, 1.3); cake(0.5, 0.74, '#d6eec9', CREAM, 1.15);
    for (const [x, c] of [[-0.56, '#ffb1c0'], [-0.38, SPONGE], [-0.2, '#cdeadb'], [0.2, '#d9ccf7'], [0.38, '#ffb1c0'], [0.56, SPONGE]]) g.add(cyl(0.06, 0.06, 0.03, c, x, 1.118, 0.04, ns), cyl(0.05, 0.05, 0.02, CREAM, x, 1.146, 0.04, ns), cyl(0.06, 0.06, 0.03, c, x, 1.164, 0.04, ns));
    g.add(at(berry(0.24, BERRY), -0.5, 1.68, 0, 0, 0, Math.PI), at(berry(0.18, BERRY), -0.3, 1.64, 0.06, 0, 0, Math.PI - 0.15), at(bouquet(0, 0, 0, ['#ffb1c0', CREAM, '#ff9fb0', CREAM], 0.95), 0.52, 1.6, 0), cyl(0.09, 0.07, 0.12, CREAM, 0.52, 1.54, 0));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  bt_pouf() {
    const g = group();
    g.add(squash(sph(0.38, BERRY, 0, 0.23, 0), 1, 0.62, 1));
    for (let i = 0; i < 7; i++) g.add(leaf(0.3, 0.17, i % 2 ? TONE.leafLight : TONE.leaf, Math.sin(i / 7 * Math.PI * 2) * 0.17, 0.03, Math.cos(i / 7 * Math.PI * 2) * 0.17, i / 7 * Math.PI * 2, 0.12));
    for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
      const a = (i + row * 0.5) / 9 * Math.PI * 2, r = row ? 0.372 : 0.352;
      g.add(squash(sph(0.02, TONE.butter, Math.sin(a) * r, row ? 0.19 : 0.305, Math.cos(a) * r, { seg: 8, ...ns }), 1, 1.4, 1));
    }
    g.add(cyl(0.26, 0.29, 0.06, CREAM, 0, 0.405, 0));
    dots(g, 0.275, 0.275, 0.415, 0.05, 16, CREAM);
    g.add(cyl(0.2, 0.22, 0.03, '#ffc9d3', 0, 0.45, 0));
    return g;
  },
  bt_lamp() {
    const g = group(), stem = TONE.leafDark, fruit = glow('#ff93a3', '#ff5a74', 0.45, 1.8);
    g.add(cyl(0.2, 0.24, 0.07, CREAM, 0, 0, 0), cyl(0.024, 0.03, 1.2, stem, 0, 0.06, 0));
    dots(g, 0.2, 0.2, 0.07, 0.036, 14, CREAM);
    for (const [sx, y, reach] of [[-1, 1.24, 0.3], [1, 1.02, 0.26]]) {
      g.add(at(cyl(0.017, 0.02, reach, stem), sx * reach / 2 * 0.94, y - reach / 2 + 0.05, 0, 0, 0, -sx * 1.1), leaf(0.2, 0.12, TONE.leaf, sx * 0.06, y - 0.02, 0.03, sx * 0.9, 0.4));
      const lampBerry = berry(0.24, fruit);
      g.add(at(lampBerry, sx * reach, y - 0.1, 0));
    }
    g.add(at(flower(0.13, TONE.white, TONE.butter), 0, 1.3, 0.03, 0.5), leaf(0.18, 0.11, TONE.leafLight, 0, 1.24, 0, 2.6, 0.5), leaf(0.18, 0.11, TONE.leaf, 0, 0.62, 0, 0.7, 0.5));
    return g;
  },
};
