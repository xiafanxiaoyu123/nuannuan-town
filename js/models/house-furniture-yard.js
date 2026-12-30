// 庭院与花园装饰道具构建器（从 props.js 拆分，由 house-furniture.js 聚合）
import { THREE, cbox, box, cyl, frustum, sph, torus, group, mat, glow, mergeStatic } from '../core/kit.js';
import { Momo } from './character.js';
import { flower, heart, leaf, ns } from './furniture-parts.js';

const TRUNK = '#b98b6b', WOOD = '#d2a67e', WOOD_D = '#b3855f', STONE = '#f1e9df', WHITE = '#ffffff';
const LEAF = '#8fd694', LEAF_L = '#a9e3a0', LEAF_D = '#72c58a';
const WATER = mat('#9be0f0', { rough: 0.15, opacity: 0.85 });
const LAMP = () => glow('#fff3c4', '#ffc864', 0.1, 3);

function seasonalPlant(g, kind, from) {
  g.userData.seasonalPlant = kind;
  g.children.slice(from).forEach((mesh, tone) => {
    mesh.userData.seasonalLeaf = { kind, tone: tone % 3, pine: kind === 'pine' };
  });
  return g;
}

function treeRound(s = 1, leaf = LEAF, leaf2 = LEAF_L) {
  const g = group();
  g.add(box(0.36, 1.2, 0.36, TRUNK, 0, 0, 0, { r: 0.1 }));
  g.add(cbox(1.7, 1.5, 1.7, leaf, 0, 1.8, 0, { r: 0.5 }));
  g.add(cbox(1.1, 0.95, 1.1, leaf2, 0.22, 2.65, 0.12, { r: 0.36 }));
  g.add(cbox(0.7, 0.6, 0.7, leaf2, -0.7, 1.5, 0.45, { r: 0.24 }));
  g.scale.setScalar(s);
  return seasonalPlant(g, 'round', 1);
}

function treeSakura(s = 1) {
  const g = group();
  g.add(box(0.4, 1.4, 0.4, '#a9806a', 0, 0, 0, { r: 0.1 }));
  g.add(cbox(0.2, 0.8, 0.2, '#a9806a', 0.36, 1.35, 0, { r: 0.06, rz: -0.8 }));
  g.add(cbox(1.8, 1.3, 1.8, '#ffc2d6', 0, 2.1, 0, { r: 0.5 }));
  g.add(cbox(1.3, 1.05, 1.3, '#ffd6e3', -0.75, 2.7, 0.25, { r: 0.4 }));
  g.add(cbox(1.2, 0.95, 1.2, '#ffb3cb', 0.8, 2.55, -0.2, { r: 0.38 }));
  g.add(cbox(0.9, 0.75, 0.9, '#ffe3ec', 0.1, 3.25, 0.1, { r: 0.3 }));
  g.add(cbox(0.6, 0.5, 0.6, '#ffd6e3', 0.85, 1.7, 0.6, { r: 0.2 }));
  g.scale.setScalar(s);
  return seasonalPlant(g, 'sakura', 2);
}

let _rw;
function roofWedge() {
  if (_rw) return _rw.clone();
  const a = Math.PI / 12, r = 1.6, hgt = 0.95;
  const g = new THREE.BufferGeometry();
  const p = [0, hgt, 0, Math.sin(-a) * r, 0, Math.cos(-a) * r, Math.sin(a) * r, 0, Math.cos(a) * r];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex([0, 1, 2]);
  g.computeVertexNormals();
  _rw = g;
  return _rw.clone();
}

export const HOUSE_FURNITURE_YARD_BUILD = {
  stone() {
    const g = group();
    g.add(cbox(0.42, 0.08, 0.4, STONE, -0.2, 0.03, -0.2, { r: 0.03, ry: 0.2, cast: false }));
    g.add(cbox(0.36, 0.08, 0.36, '#e6dcd0', 0.22, 0.03, -0.16, { r: 0.03, ry: -0.3, cast: false }));
    g.add(cbox(0.4, 0.08, 0.36, '#e6dcd0', -0.18, 0.03, 0.24, { r: 0.03, ry: -0.1, cast: false }));
    g.add(cbox(0.4, 0.08, 0.42, STONE, 0.22, 0.03, 0.22, { r: 0.03, ry: 0.15, cast: false }));
    return g;
  },
  fence() {
    const g = group();
    // 栅栏段以格线为端点：相邻直段共享同一根立柱，横竖段在角点重合，
    // 任意按格摆放时不会留下肉眼可见的断口。
    for (const x of [-0.5, 0.5]) {
      g.add(box(0.13, 0.62, 0.08, WHITE, x, 0, 0, { r: 0.03 }));
      g.add(frustum(0.02, 0.13, 0.1, WHITE, x, 0.62, 0, { sz: 0.6 }));
    }
    g.add(cbox(1.04, 0.08, 0.05, '#f3ece6', 0, 0.22, 0, { r: 0.02 }));
    g.add(cbox(1.04, 0.08, 0.05, '#f3ece6', 0, 0.48, 0, { r: 0.02 }));
    return g;
  },
  pot() {
    const g = group();
    g.add(cyl(0.27, 0.19, 0.36, '#f4b99a', 0, 0.03, 0), cyl(0.3, 0.285, 0.1, '#f7c9ae', 0, 0.36, 0), cyl(0.24, 0.26, 0.05, '#e3a687', 0, 0, 0), cyl(0.255, 0.255, 0.02, '#9c7458', 0, 0.445, 0, ns));
    g.add(torus(0.235, 0.014, '#fff0e4', 0, 0.21, 0, { rx: Math.PI / 2, ...ns }));
    const mound = sph(0.25, LEAF, 0, 0.52, 0); mound.scale.y = 0.72; g.add(mound);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; g.add(leaf(0.24, 0.1, i % 2 ? LEAF_L : LEAF_D, Math.sin(a) * 0.1, 0.5, Math.cos(a) * 0.1, a, 0.5)); }
    for (const [x, y, z, s] of [[-0.13, 0.8, 0.11, 0.13], [0.15, 0.76, 0.02, 0.12], [0.01, 0.86, -0.12, 0.13], [0.05, 0.71, 0.21, 0.1], [-0.2, 0.7, -0.09, 0.1]]) {
      g.add(cyl(0.013, 0.013, y - 0.55, LEAF_D, x, 0.55, z, ns));
      const daisy = flower(s, WHITE, '#ffd24f', x, y, z, 7); daisy.rotation.set(z * 1.8, 0, -x * 1.8); g.add(daisy);
    }
    return g;
  },
  tulips() {
    const g = group();
    g.add(box(0.8, 0.16, 0.8, '#9c7458', 0, 0, 0, { r: 0.05 }));
    // 浅灰石砖一块块围成一圈
    for (let side = 0; side < 4; side++) {
      const wall = group(); wall.rotation.y = side * Math.PI / 2;
      for (let i = 0; i < 3; i++) wall.add(box(0.27, 0.22 + (i % 2) * 0.02, 0.13, (i + side) % 2 ? '#e6dfe3' : '#d8d2da', -0.275 + i * 0.275, 0, 0.405, { r: 0.04 }));
      wall.add(box(0.14, 0.26, 0.14, '#f1ebee', 0.405, 0, 0.405, { r: 0.045 })); g.add(wall);
    }
    const cols = ['#ff8fb1', '#ffb06e', '#ffd24f', '#ff9fbd', '#ff8a7a'];
    let i = 0;
    for (const x of [-0.23, 0, 0.23]) for (const z of [-0.23, 0, 0.23]) {
      const hgt = 0.26 + ((i * 7) % 3) * 0.06, top = 0.16 + hgt, c = cols[i % cols.length];
      g.add(cyl(0.014, 0.018, hgt, '#7cc77a', x, 0.15, z), leaf(0.26, 0.07, LEAF_D, x, 0.17, z, i * 1.9, 1.05), leaf(0.2, 0.06, LEAF, x, 0.17, z, i * 1.9 + 2.6, 0.95));
      const cup = sph(0.066, c, x, top + 0.055, z); cup.scale.y = 1.12; g.add(cup);
      for (let k = 0; k < 3; k++) { const a = k * 2.09 + i, petal = sph(0.045, c, x + Math.sin(a) * 0.036, top + 0.105, z + Math.cos(a) * 0.036, ns); petal.scale.y = 1.35; g.add(petal); }
      i++;
    }
    return g;
  },
  mushroom() {
    const g = group();
    const cap = glow('#ff9fbd', '#ff7fa8', 0.1, 1.8);
    g.add(cyl(0.1, 0.15, 0.42, '#fff6ea', 0, 0, 0), cyl(0.31, 0.27, 0.06, '#ffe8d6', 0, 0.38, 0));
    const top = sph(0.38, cap, 0, 0.52, 0); top.scale.set(1, 0.6, 1); g.add(top);
    // 白点贴着伞面摆，高度按压扁后的球面算
    for (const [x, z, r] of [[-0.19, 0.19, 0.075], [0.23, 0.05, 0.065], [0, -0.23, 0.07], [0.02, 0.02, 0.055]]) {
      const dot = sph(r, WHITE, x, 0.52 + 0.6 * Math.sqrt(0.38 * 0.38 - x * x - z * z) - 0.008, z, ns);
      dot.scale.set(1, 0.36, 1); g.add(dot);
    }
    g.add(cyl(0.045, 0.065, 0.22, '#fff6ea', 0.36, 0, 0.26));
    const small = sph(0.17, glow('#ffe27a', '#ffd24f', 0.1, 1.8), 0.36, 0.25, 0.26); small.scale.set(1, 0.65, 1); g.add(small);
    return g;
  },
  mailbox() {
    const g = group();
    g.add(cyl(0.2, 0.24, 0.07, '#d8cfd2', 0, 0, 0), cyl(0.05, 0.06, 0.78, WHITE, 0, 0.05, 0), cbox(0.3, 0.06, 0.4, WHITE, 0, 0.83, 0, { r: 0.025 }));
    // 圆拱顶信箱：下半方、上半圆筒
    g.add(box(0.44, 0.2, 0.6, '#ff8fb1', 0, 0.86, 0, { r: 0.04 }), cyl(0.22, 0.22, 0.6, '#ff8fb1', 0, 0.76, 0, { rx: Math.PI / 2 }));
    g.add(cbox(0.36, 0.17, 0.03, '#ffd0de', 0, 0.97, 0.3, { r: 0.025 }), cyl(0.18, 0.18, 0.03, '#ffd0de', 0, 1.045, 0.3, { rx: Math.PI / 2 }), torus(0.035, 0.012, '#e7c676', 0, 1.15, 0.325, ns));
    g.add(heart(0.2, WHITE, 0, 1.03, 0.325, 0.03), cbox(0.2, 0.02, 0.02, '#e07898', 0, 0.92, 0.318, { r: 0.006, ...ns }));
    const letter = group(0.03, 0.96, 0.35); letter.rotation.set(-0.3, 0, 0.12); letter.add(cbox(0.17, 0.11, 0.012, '#fffdf8', 0, 0, 0, { r: 0.005 }), heart(0.04, '#ff8fb1', 0, 0, 0.01)); g.add(letter);
    g.add(cbox(0.02, 0.22, 0.03, '#e7c676', 0.235, 1.12, -0.05, { r: 0.008 }), cbox(0.03, 0.11, 0.17, '#ffd76a', 0.24, 1.23, 0.02, { r: 0.015 }));
    for (const [x, z, c] of [[-0.17, 0.14, '#ffffff'], [0.18, 0.1, '#ffe27a'], [0.02, 0.21, '#d9ccf7']]) g.add(cyl(0.01, 0.01, 0.14, LEAF_D, x, 0.03, z, ns), flower(0.08, c, '#ffc864', x, 0.18, z), leaf(0.13, 0.05, LEAF, x, 0.05, z, x * 9, 0.7));
    return g;
  },
  lamp() {
    const g = group();
    g.add(cyl(0.19, 0.22, 0.08, WHITE, 0, 0, 0), cyl(0.11, 0.17, 0.12, WHITE, 0, 0.08, 0), cyl(0.045, 0.06, 1.36, WHITE, 0, 0.18, 0));
    for (const [y, r] of [[0.34, 0.075], [0.9, 0.065], [1.42, 0.075]]) g.add(torus(r * 0.75, 0.02, '#ffd0de', 0, y, 0, { rx: Math.PI / 2 }));
    for (const side of [-1, 1]) g.add(torus(0.075, 0.014, WHITE, side * 0.1, 1.44, 0), sph(0.022, '#e7c676', side * 0.175, 1.44, 0, ns));
    // 四方玻璃风灯：四根细柱夹着灯芯，粉色小尖顶
    g.add(cyl(0.05, 0.12, 0.08, WHITE, 0, 1.53, 0), cbox(0.34, 0.045, 0.34, WHITE, 0, 1.63, 0, { r: 0.018 }), cbox(0.34, 0.045, 0.34, WHITE, 0, 1.99, 0, { r: 0.018 }));
    g.add(cbox(0.25, 0.31, 0.25, LAMP(), 0, 1.81, 0, { r: 0.05, ...ns }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.017, 0.017, 0.34, WHITE, sx * 0.14, 1.64, sz * 0.14));
    g.add(frustum(0.14, 0.42, 0.13, '#ff9fbd', 0, 2.0, 0), frustum(0.05, 0.16, 0.08, '#ffb9cf', 0, 2.12, 0), sph(0.035, '#e7c676', 0, 2.22, 0));
    return g;
  },
  pinwheel() {
    const g = group();
    g.add(cyl(0.15, 0.18, 0.06, '#ffd0de', 0, 0, 0), cyl(0.026, 0.034, 1.3, WHITE, 0, 0.04, 0));
    for (let i = 0; i < 5; i++) g.add(cbox(0.064, 0.05, 0.064, '#ffb3cb', 0, 0.2 + i * 0.22, 0, { r: 0.02, ry: 0.4 * i, rz: 0.4, ...ns }));
    const w = group(0, 1.3, 0.08);
    const cols = ['#ff8fb1', '#ffc56e', '#ffe27a', '#9fe0c5', '#8fd0f5', '#c9b6f2'];
    // 每片叶子一大一小两面折起来，像真的折纸风车
    cols.forEach((c, i) => {
      const b = group();
      b.add(frustum(0.26, 0.04, 0.4, c, 0.05, 0.03, 0, { sz: 0.14, rz: -0.2 }), frustum(0.16, 0.03, 0.28, '#fffdf8', -0.03, 0.06, 0.028, { sz: 0.16, rz: 0.16, ...ns }), sph(0.026, c, 0.13, 0.4, 0.02, ns));
      b.rotation.z = (i / cols.length) * Math.PI * 2;
      w.add(b);
    });
    w.add(cyl(0.06, 0.06, 0.06, WHITE, 0, -0.03, 0.05, { rx: Math.PI / 2 }), sph(0.034, '#e7c676', 0, 0, 0.09));
    g.add(w);
    g.userData.dyn = [w];
    g.userData.tick = (t) => (w.rotation.z = -t * 3);
    mergeStatic(g, [w], { bakeColors: true });
    return g;
  },
  birdhouse() {
    const g = group();
    g.add(box(0.1, 1.2, 0.1, WOOD_D, 0, 0, 0, { r: 0.03 }));
    g.add(box(0.5, 0.42, 0.44, '#fff6ea', 0, 1.2, 0, { r: 0.06 }));
    g.add(cbox(0.4, 0.07, 0.56, '#8fd0f5', -0.14, 1.72, 0, { r: 0.03, rz: 0.75 }));
    g.add(cbox(0.4, 0.07, 0.56, '#8fd0f5', 0.14, 1.72, 0, { r: 0.03, rz: -0.75 }));
    g.add(cyl(0.08, 0.08, 0.04, '#6b5a66', 0, 1.42, 0.22, { seg: 10, rx: Math.PI / 2, ...ns }));
    const bird = group(0.02, 1.92, 0);
    bird.add(cbox(0.18, 0.15, 0.22, '#ffd24f', 0, 0, 0, { r: 0.06 }));
    bird.add(cbox(0.06, 0.04, 0.06, '#ff9a4a', 0, 0, 0.13, { r: 0.015 }));
    g.add(bird);
    g.userData.tick = (t) => {
      bird.position.y = 1.92 + Math.abs(Math.sin(t * 5)) * 0.05;
      bird.rotation.y = Math.sin(t * 0.8) * 0.8;
    };
    return g;
  },
  tree() {
    const g = treeRound(0.62, '#9fdc9a', '#b9eaae');
    return group(0, 0, 0, g);
  },
  catstatue() {
    const g = group();
    g.add(box(0.74, 0.22, 0.74, STONE, 0, 0, 0, { r: 0.06 }));
    // 与随行大喵共用造型：白毛、黄兜帽、猫耳、红领结和半睁眼。
    // 仅保留静态模型，不登记 update / tick，不创建第二只随行角色。
    const momo = new Momo();
    momo.root.name = 'momo-statue';
    momo.root.position.y = 0.225;
    momo.root.scale.setScalar(1.08);
    g.add(momo.root);
    return g;
  },
  picnic() {
    const g = group();
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.add(cbox(0.46, 0.04, 0.46, (i + j) % 2 ? '#ff9fbd' : '#fff6ea', -0.69 + i * 0.46, 0.02, -0.69 + j * 0.46, { r: 0.01, cast: false }));
    g.add(box(0.5, 0.3, 0.36, WOOD, -0.4, 0.04, -0.3, { r: 0.06 }));
    g.add(torus(0.18, 0.03, WOOD_D, -0.4, 0.36, -0.3, {}));
    g.add(cbox(0.2, 0.16, 0.2, '#f2546b', 0.3, 0.12, 0.2, { r: 0.07 }));
    g.add(cyl(0.2, 0.2, 0.04, WHITE, 0.3, 0.04, -0.4, { seg: 14 }));
    g.add(cbox(0.2, 0.12, 0.14, '#ffe27a', 0.3, 0.14, -0.4, { r: 0.04 }));
    g.add(cyl(0.07, 0.06, 0.18, '#9fe0c5', -0.2, 0.04, 0.4, { seg: 10 }));
    g.add(cyl(0.07, 0.06, 0.18, '#ffb3cb', 0.6, 0.04, 0.5, { seg: 10 }));
    return g;
  },
  sakura() {
    const g = group();
    g.add(treeSakura(0.9));
    for (const [x, z] of [[-0.6, 0.7], [0.7, 0.4], [0.1, -0.7], [-0.5, -0.4], [0.5, 0.85]]) g.add(cbox(0.12, 0.03, 0.1, '#ffc2d6', x, 0.02, z, { r: 0.01, ry: x * 5, ...ns }));
    return g;
  },
  arch() {
    const g = group();
    for (const sx of [-1, 1]) {
      g.add(box(0.14, 2.1, 0.5, WHITE, sx * 0.85, 0, 0, { r: 0.04 }));
      for (let i = 0; i < 5; i++) {
        g.add(cbox(0.3, 0.28, 0.3, i % 2 ? LEAF : LEAF_D, sx * 0.87, 0.3 + i * 0.42, i % 2 ? 0.18 : -0.16, { r: 0.1 }));
        g.add(cbox(0.16, 0.16, 0.16, i % 2 ? '#ff8fb1' : '#ffffff', sx * 0.95, 0.42 + i * 0.42, i % 2 ? 0.26 : -0.2, { r: 0.06 }));
      }
    }
    g.add(cbox(2.0, 0.14, 0.56, WHITE, 0, 2.15, 0, { r: 0.05 }));
    for (let i = 0; i < 6; i++) {
      const x = -0.75 + i * 0.3;
      g.add(cbox(0.36, 0.3, 0.42, i % 2 ? LEAF : LEAF_D, x, 2.34, (i % 2 ? 0.08 : -0.08), { r: 0.11 }));
      g.add(cbox(0.17, 0.17, 0.17, ['#ff8fb1', '#ffffff', '#ff6f91'][i % 3], x + 0.04, 2.44, 0.26, { r: 0.06 }));
    }
    return g;
  },
  swing() {
    const g = group();
    for (const sx of [-1, 1]) {
      // 支脚向外分开、上端汇到横梁；只有座椅绕横梁摆动。
      g.add(cbox(0.12, 2.3, 0.12, WHITE, sx * 0.85, 1.1, 0.32, { r: 0.04, rx: -0.3 }));
      g.add(cbox(0.12, 2.3, 0.12, WHITE, sx * 0.85, 1.1, -0.32, { r: 0.04, rx: 0.3 }));
      g.add(cbox(0.22, 0.2, 0.22, '#ff8fb1', sx * 0.85, 2.3, 0, { r: 0.08 }));
    }
    g.add(cbox(1.9, 0.12, 0.12, WHITE, 0, 2.2, 0, { r: 0.04 }));
    for (let i = 0; i < 5; i++) g.add(cbox(0.24, 0.2, 0.22, i % 2 ? LEAF : '#ffc2d6', -0.6 + i * 0.3, 2.3, 0, { r: 0.08 }));
    const seat = group(0, 2.2, 0);
    seat.add(cbox(0.03, 1.5, 0.03, '#d9cfc5', -0.42, -0.75, 0, ns));
    seat.add(cbox(0.03, 1.5, 0.03, '#d9cfc5', 0.42, -0.75, 0, ns));
    seat.add(cbox(1.0, 0.08, 0.4, '#ffd0de', 0, -1.52, 0, { r: 0.03 }));
    g.add(seat);
    g.userData.tick = (t) => (seat.rotation.x = Math.sin(t * 1.6) * 0.28);
    return g;
  },
  teaset() {
    const g = group();
    g.add(cyl(0.62, 0.62, 0.08, WHITE, 0, 0.72, 0, { seg: 24 }));
    g.add(cyl(0.66, 0.7, 0.3, '#ffd0de', 0, 0.44, 0, { seg: 24 }));
    g.add(cyl(0.07, 0.07, 0.72, WHITE, 0, 0, 0, { seg: 10 }));
    g.add(cyl(0.3, 0.3, 0.05, WHITE, 0, 0, 0, { seg: 14 }));
    g.add(cyl(0.14, 0.11, 0.2, '#fff6ea', 0, 0.8, 0, { seg: 12 }));
    g.add(cbox(0.1, 0.05, 0.05, '#fff6ea', 0.18, 0.92, 0, { r: 0.02 }));
    g.add(cyl(0.16, 0.16, 0.03, '#ffb3cb', -0.3, 0.8, 0.2, { seg: 12 }));
    g.add(cbox(0.14, 0.1, 0.12, '#fff3e2', -0.3, 0.87, 0.2, { r: 0.03 }));
    g.add(cbox(0.06, 0.06, 0.06, '#f2546b', -0.3, 0.94, 0.2, { r: 0.02 }));
    g.add(cyl(0.07, 0.05, 0.1, WHITE, 0.3, 0.8, -0.24, { seg: 10 }));
    for (const [x, z, ry] of [[-0.85, 0, Math.PI / 2], [0.85, 0, -Math.PI / 2]]) {
      const c = group(x, 0, z);
      c.rotation.y = ry;
      c.add(box(0.46, 0.08, 0.46, '#ffb3cb', 0, 0.42, 0, { r: 0.03 }));
      for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) c.add(box(0.06, 0.42, 0.06, WHITE, lx, 0, lz));
      c.add(box(0.46, 0.5, 0.07, WHITE, 0, 0.5, -0.2, { r: 0.03 }));
      c.add(cbox(0.2, 0.18, 0.08, '#ffb3cb', 0, 0.82, -0.2, { r: 0.07, rz: Math.PI / 4 }));
      g.add(c);
    }
    return g;
  },
  fountain() {
    const g = group();
    g.add(cyl(0.92, 0.98, 0.36, STONE, 0, 0, 0, { seg: 24 }));
    g.add(cyl(0.8, 0.8, 0.08, WATER, 0, 0.32, 0, { seg: 24, cast: false }));
    g.add(cyl(0.16, 0.22, 0.8, STONE, 0, 0.2, 0, { seg: 12 }));
    g.add(cyl(0.46, 0.2, 0.18, STONE, 0, 1.0, 0, { seg: 16 }));
    g.add(cyl(0.4, 0.4, 0.05, WATER, 0, 1.16, 0, { seg: 16, cast: false }));
    const heart = group(0, 1.5, 0);
    const hm = glow('#ffb3cb', '#ff7fa8', 0.25, 2);
    heart.add(cbox(0.2, 0.2, 0.12, hm, 0, 0, 0, { r: 0.04, rz: Math.PI / 4 }));
    heart.add(cbox(0.17, 0.17, 0.12, hm, -0.07, 0.07, 0, { r: 0.07 }));
    heart.add(cbox(0.17, 0.17, 0.12, hm, 0.07, 0.07, 0, { r: 0.07 }));
    g.add(heart);
    const drops = [];
    const dm = mat('#c9f1fb', { rough: 0.1, opacity: 0.9 });
    for (let i = 0; i < 12; i++) {
      const m = cbox(0.07, 0.07, 0.07, dm, 0, 0, 0, { r: 0.025, ...ns });
      m.userData = { a: (i / 12) * Math.PI * 2, t: i / 12 };
      g.add(m);
      drops.push(m);
    }
    g.userData.tick = (t) => {
      heart.rotation.y = t;
      for (const m of drops) {
        const u = (t * 0.6 + m.userData.t) % 1;
        const r = 0.1 + u * 0.55;
        m.position.set(Math.cos(m.userData.a) * r, 1.25 + Math.sin(u * Math.PI) * 0.3 - u * 0.85, Math.sin(m.userData.a) * r);
      }
    };
    return g;
  },
  carousel() {
    const g = group();
    g.add(cyl(1.4, 1.45, 0.24, '#ffe9f0', 0, 0, 0, { seg: 28 }));
    g.add(cyl(1.3, 1.3, 0.06, '#ffd76a', 0, 0.22, 0, { seg: 28 }));
    g.add(cyl(0.2, 0.2, 2.2, '#fff6ea', 0, 0.24, 0, { seg: 14 }));
    const top = group(0, 2.4, 0);
    top.add(cyl(1.5, 1.5, 0.2, '#ffe9a8', 0, 0, 0, { seg: 28 }));
    for (let i = 0; i < 12; i++) {
      const w = frustum(0.02, 0.9, 0.55, i % 2 ? '#ff8fb1' : WHITE, 0, 0, 0);
      w.geometry = roofWedge();
      w.position.y = 0.2;
      w.rotation.y = (i / 12) * Math.PI * 2;
      top.add(w);
    }
    top.add(sph(0.14, glow('#ffe89a', '#ffd24f', 0.3, 2.5), 0, 1.18, 0));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      top.add(cbox(0.1, 0.1, 0.1, glow('#fff3c4', '#ffc864', 0.2, 3), Math.sin(a) * 1.5, 0.02, Math.cos(a) * 1.5, { r: 0.04, ...ns }));
    }
    g.add(top);
    const ring = group(0, 0, 0);
    const cols = ['#ffffff', '#ffd0de', '#cfe9f7', '#fff3c4'];
    const horses = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const hgrp = group(Math.sin(a) * 0.92, 0, Math.cos(a) * 0.92);
      hgrp.rotation.y = a + Math.PI / 2;
      hgrp.add(cbox(0.04, 2.1, 0.04, '#ffd76a', 0, 1.3, 0, ns));
      const hs = group(0, 0.9, 0);
      hs.add(cbox(0.22, 0.24, 0.5, cols[i], 0, 0, 0, { r: 0.08 }));
      hs.add(cbox(0.18, 0.3, 0.2, cols[i], 0, 0.2, 0.24, { r: 0.07, rx: 0.4 }));
      hs.add(cbox(0.16, 0.16, 0.26, cols[i], 0, 0.33, 0.36, { r: 0.06 }));
      hs.add(cbox(0.06, 0.26, 0.08, '#ff8fb1', 0, 0.3, 0.16, { r: 0.02, rx: 0.4 }));
      hs.add(cbox(0.24, 0.07, 0.2, '#ff8fb1', 0, 0.13, 0, { r: 0.03 }));
      for (const [lx, lz] of [[-0.07, 0.17], [0.07, 0.17], [-0.07, -0.17], [0.07, -0.17]]) hs.add(cbox(0.07, 0.24, 0.07, cols[i], lx, -0.2, lz, { r: 0.025 }));
      hgrp.add(hs);
      ring.add(hgrp);
      horses.push(hs);
    }
    g.add(ring);
    g.userData.tick = (t) => {
      ring.rotation.y = t * 0.7;
      top.rotation.y = t * 0.7;
      horses.forEach((hs, i) => (hs.position.y = 0.95 + Math.sin(t * 2.4 + i * 1.6) * 0.2));
    };
    return g;
  },
  // 田地：2×2 格，作物由 farm.js 种在上面
  bigplot() {
    const g = group();
    g.add(box(2.92, 0.16, 2.92, '#dcb590', 0, 0, 0, { r: 0.06 }));
    const soil = box(2.62, 0.2, 2.62, '#b08566', 0, 0.02, 0, { r: 0.08 });
    g.add(soil);
    for (const [x, z] of [[-1.31, -1.31], [1.31, -1.31], [-1.31, 1.31], [1.31, 1.31]]) g.add(box(0.2, 0.4, 0.2, '#c9a27a', x, 0, z, { r: 0.05 }));
    // 中间一圈树坑，图标上一眼能和普通田区分开
    g.add(cbox(1.5, 0.05, 1.5, '#9c7458', 0, 0.235, 0, { r: 0.6, cast: false }), cbox(1.1, 0.05, 1.1, '#b08566', 0, 0.245, 0, { r: 0.5, cast: false }));
    g.userData.soil = soil;
    return g;
  },
  sprinkler() {
    // 占 2×2：石头底座 + 一圈水槽 + 中间旋转的喷头
    const g = group();
    g.add(box(1.86, 0.14, 1.86, '#cfd9e2', 0, 0, 0, { r: 0.08 }));
    g.add(box(1.5, 0.1, 1.5, '#9fd6f2', 0, 0.12, 0, { r: 0.3, cast: false }));
    g.add(box(0.7, 0.26, 0.7, '#b9c8d6', 0, 0.12, 0, { r: 0.12 }));
    g.add(box(0.2, 0.9, 0.2, '#dfe8ef', 0, 0.36, 0, { r: 0.05 }));
    const head = group(0, 1.32, 0);
    head.add(cbox(1.2, 0.12, 0.16, '#7fc4f5', 0, 0, 0, { r: 0.05 }), cbox(0.16, 0.12, 1.2, '#7fc4f5', 0, 0, 0, { r: 0.05 }), cbox(0.3, 0.22, 0.3, '#ffffff', 0, 0.03, 0, { r: 0.1 }));
    for (const [x, z] of [[0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]]) head.add(cbox(0.13, 0.13, 0.13, '#cfeeff', x, 0.05, z, { r: 0.045 }));
    g.add(head);
    g.userData.tick = (time) => { head.rotation.y = time * 2.4; };
    return g;
  },
  plot() {
    const g = group();
    g.add(box(1.92, 0.16, 1.92, '#dcb590', 0, 0, 0, { r: 0.06 }));
    const soil = box(1.66, 0.2, 1.66, '#b08566', 0, 0.02, 0, { r: 0.07 });
    g.add(soil);
    for (const x of [-0.56, -0.19, 0.19, 0.56]) g.add(cbox(0.1, 0.03, 1.4, '#9c7458', x, 0.225, 0, { r: 0.012, cast: false }));
    g.userData.soil = soil;
    return g;
  },
};
