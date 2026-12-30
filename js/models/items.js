import { FISH } from '../shared/fish-catalog.js';
export { FISH };
// 小物件：作物、甜点、花朵、金币 —— 既用于场景，也用于渲染 UI 图标
import { cbox, box, cyl, frustum, torus, sph, group, mat } from '../core/kit.js';
import { CROP } from '../data.js';
import { leaf as leafBlade } from './furniture-parts.js';

const ns = { cast: false, receive: false };
const WHITE = '#ffffff';

// ————————————————— 作物 —————————————————
function leafPair(g, color, y = 0, s = 1) {
  g.add(cbox(0.22 * s, 0.05 * s, 0.13 * s, color, -0.11 * s, y + 0.1 * s, 0, { r: 0.02 * s, rz: -0.5 }));
  g.add(cbox(0.22 * s, 0.05 * s, 0.13 * s, color, 0.11 * s, y + 0.1 * s, 0, { r: 0.02 * s, rz: 0.5 }));
  g.add(cbox(0.04 * s, 0.14 * s, 0.04 * s, color, 0, y + 0.05 * s, 0));
}
const fruitModel = (c) => {
  const g = group();
  g.add(cbox(0.42, 0.4, 0.42, c.color, 0, 0.22, 0, { r: 0.17 }));
  g.add(cbox(0.06, 0.14, 0.06, '#8a5a2b', 0, 0.46, 0, { r: 0.02 }));
  g.add(cbox(0.2, 0.06, 0.12, c.leaf, 0.1, 0.5, 0, { r: 0.03, rz: 0.4 }));
  return g;
};
const CROP_BUILD = {
  apple: fruitModel, peach: fruitModel, orange: fruitModel, cherry: fruitModel, lemon: fruitModel,
  radish(c, ripe) {
    const g = group();
    for (const [x, z, r] of [[-0.08, 0, 0.3], [0.08, 0.03, -0.3], [0, -0.06, 0]]) g.add(cbox(0.1, 0.42, 0.06, c.leaf, x, 0.34, z, { r: 0.03, rz: r }));
    g.add(cbox(0.3, 0.26, 0.3, ripe ? c.color : '#ffd0de', 0, 0.1, 0, { r: 0.1 }));
    return g;
  },
  strawberry(c, ripe) {
    const g = group();
    g.add(cbox(0.56, 0.3, 0.56, c.leaf, 0, 0.16, 0, { r: 0.12 }));
    g.add(cbox(0.34, 0.2, 0.34, '#96d68d', 0.06, 0.36, -0.04, { r: 0.08 }));
    if (ripe) for (const [x, y, z] of [[-0.2, 0.2, 0.26], [0.22, 0.3, 0.18], [0.0, 0.14, 0.3], [-0.26, 0.3, -0.1], [0.27, 0.16, -0.14]]) {
      g.add(cbox(0.15, 0.17, 0.15, c.color, x, y, z, { r: 0.055 }));
      g.add(cbox(0.1, 0.035, 0.1, '#7cc77a', x, y + 0.09, z, { r: 0.01 }));
    }
    else for (const [x, y, z] of [[-0.2, 0.3, 0.22], [0.22, 0.34, 0.1]]) g.add(cbox(0.1, 0.05, 0.1, WHITE, x, y, z, { r: 0.02 }));
    return g;
  },
  tulip(c, ripe) {
    const g = group();
    const cols = [c.color, '#ff8fb1', '#ffd24f'];
    [[-0.17, 0.05, 0.5], [0.16, -0.04, 0.6], [0, 0.12, 0.7]].forEach(([x, z, hgt], i) => {
      g.add(box(0.05, hgt, 0.05, c.leaf, x, 0, z));
      g.add(cbox(0.08, 0.3, 0.14, c.leaf, x + 0.07, 0.17, z, { r: 0.03, rz: -0.35 }));
      if (ripe) {
        g.add(cbox(0.19, 0.2, 0.19, cols[i], x, hgt + 0.08, z, { r: 0.07 }));
        g.add(cbox(0.08, 0.08, 0.2, cols[i], x, hgt + 0.2, z, { r: 0.03 }));
      } else g.add(cbox(0.1, 0.13, 0.1, '#b9e3a0', x, hgt + 0.04, z, { r: 0.04 }));
    });
    return g;
  },
  pumpkin(c, ripe) {
    const g = group();
    g.add(cbox(0.5, 0.06, 0.4, c.leaf, -0.2, 0.05, 0.16, { r: 0.02, ry: 0.5 }));
    g.add(cbox(0.4, 0.06, 0.36, c.leaf, 0.26, 0.05, -0.2, { r: 0.02, ry: -0.3 }));
    const col = ripe ? c.color : '#b9e3a0', s = ripe ? 1 : 0.6;
    g.add(cbox(0.58 * s, 0.44 * s, 0.58 * s, col, 0, 0.24 * s, 0, { r: 0.17 * s }));
    g.add(cbox(0.3 * s, 0.46 * s, 0.6 * s, ripe ? '#ffab63' : '#c9ecb0', 0, 0.24 * s, 0, { r: 0.14 * s }));
    g.add(cbox(0.09, 0.14, 0.09, '#7cb86f', 0, 0.5 * s, 0, { r: 0.03, rz: 0.2 }));
    return g;
  },
  sunflower(c, ripe) {
    const g = group();
    g.add(box(0.07, 0.95, 0.07, c.leaf, 0, 0, 0));
    g.add(cbox(0.3, 0.06, 0.16, c.leaf, -0.16, 0.4, 0, { r: 0.02, rz: -0.4 }));
    g.add(cbox(0.3, 0.06, 0.16, c.leaf, 0.16, 0.58, 0, { r: 0.02, rz: 0.4 }));
    const hd = group(0, 1.02, 0.05);
    if (ripe) {
      hd.add(cbox(0.48, 0.48, 0.08, c.color, 0, 0, 0, { r: 0.05 }));
      hd.add(cbox(0.48, 0.48, 0.08, c.color, 0, 0, 0, { r: 0.05, rz: Math.PI / 4 }));
      hd.add(cbox(0.28, 0.28, 0.12, '#a9764f', 0, 0, 0.01, { r: 0.09 }));
    } else hd.add(cbox(0.22, 0.22, 0.14, '#b9e3a0', 0, 0, 0, { r: 0.07 }));
    hd.rotation.x = -0.3;
    g.add(hd);
    return g;
  },
  rose(c, ripe) {
    const g = group();
    g.add(cbox(0.54, 0.5, 0.54, c.leaf, 0, 0.27, 0, { r: 0.14 }));
    g.add(cbox(0.36, 0.3, 0.36, '#86d08a', 0.05, 0.6, 0, { r: 0.1 }));
    const m = mat(c.color, { emissive: c.color, ei: 0.35, rough: 0.5 });
    if (ripe) for (const [x, y, z] of [[-0.18, 0.5, 0.24], [0.22, 0.36, 0.22], [0.02, 0.8, 0.05], [0.25, 0.66, -0.12], [-0.25, 0.3, -0.16]]) {
      g.add(cbox(0.19, 0.17, 0.19, m, x, y, z, { r: 0.065 }));
      g.add(cbox(0.1, 0.08, 0.1, '#e3ccff', x, y + 0.07, z, { r: 0.03 }));
    }
    else g.add(cbox(0.1, 0.1, 0.1, '#e3ccff', 0.02, 0.78, 0.05, { r: 0.03 }));
    return g;
  },
  wheat(c, ripe) {
    const g = group();
    const stalkCol = ripe ? '#e8bc52' : c.leaf, headCol = ripe ? c.color : '#b9e3a0';
    [[-0.14, -0.05, 0.62, 0.12], [0, 0.08, 0.74, 0], [0.15, -0.04, 0.66, -0.12]].forEach(([x, z, hgt, rz]) => {
      g.add(box(0.045, hgt, 0.045, stalkCol, x, 0, z, { rz }));
      g.add(cbox(0.12, 0.28, 0.12, headCol, x - Math.sin(rz) * hgt * 0.6, hgt + 0.06, z, { r: 0.05, rz }));
      if (ripe) g.add(cbox(0.08, 0.12, 0.08, '#ffe794', x - Math.sin(rz) * hgt * 0.6, hgt + 0.22, z, { r: 0.03, rz }));
    });
    return g;
  },
  blueberry(c, ripe) {
    const g = group();
    g.add(cbox(0.54, 0.36, 0.54, c.leaf, 0, 0.2, 0, { r: 0.14 }));
    g.add(cbox(0.36, 0.24, 0.36, '#88d49e', -0.04, 0.42, 0.03, { r: 0.1 }));
    if (ripe) for (const [x, y, z] of [[-0.18, 0.24, 0.24], [0.2, 0.32, 0.18], [0.02, 0.48, 0.12], [-0.22, 0.34, -0.12], [0.22, 0.2, -0.16]]) {
      g.add(cbox(0.14, 0.14, 0.14, c.color, x, y, z, { r: 0.06 }));
      g.add(cbox(0.06, 0.03, 0.06, '#b8dcff', x, y + 0.07, z, { r: 0.015 }));
    } else for (const [x, y, z] of [[-0.16, 0.32, 0.2], [0.18, 0.36, 0.12]]) {
      g.add(cbox(0.09, 0.09, 0.09, '#d6f5d6', x, y, z, { r: 0.04 }));
    }
    return g;
  },
  cotton(c, ripe) {
    const g = group();
    g.add(box(0.06, 0.46, 0.06, '#8a6a55', 0, 0, 0));
    g.add(cbox(0.42, 0.22, 0.42, c.leaf, 0, 0.18, 0, { r: 0.09 }));
    for (const [x, y, z] of [[-0.15, 0.38, 0.1], [0.16, 0.44, -0.06], [0, 0.56, 0.04]]) {
      g.add(cbox(0.14, 0.08, 0.14, '#8a6a55', x, y - 0.07, z, { r: 0.03 }));
      if (ripe) {
        g.add(cbox(0.24, 0.22, 0.24, c.color, x, y + 0.05, z, { r: 0.1 }));
        g.add(cbox(0.16, 0.14, 0.16, WHITE, x + 0.03, y + 0.12, z, { r: 0.07 }));
      } else {
        g.add(cbox(0.14, 0.14, 0.14, '#b9e3a0', x, y + 0.02, z, { r: 0.06 }));
      }
    }
    return g;
  },
  moonflower(c, ripe) {
    const g = group();
    g.add(box(0.06, 0.72, 0.06, c.leaf, 0, 0, 0));
    g.add(cbox(0.28, 0.06, 0.16, c.leaf, -0.14, 0.32, 0, { r: 0.02, rz: -0.38 }));
    g.add(cbox(0.28, 0.06, 0.16, c.leaf, 0.14, 0.46, 0, { r: 0.02, rz: 0.38 }));
    const m = mat(c.color, { emissive: c.color, ei: ripe ? 0.5 : 0.15, rough: 0.4 });
    if (ripe) {
      g.add(cbox(0.36, 0.22, 0.36, m, 0, 0.76, 0, { r: 0.11 }));
      g.add(cbox(0.24, 0.18, 0.24, '#dce6ff', 0, 0.88, 0, { r: 0.08, ry: Math.PI / 4 }));
      g.add(cbox(0.12, 0.12, 0.12, mat('#fff3b0', { emissive: '#ffe066', ei: 0.7 }), 0, 0.96, 0, { r: 0.05 }));
    } else {
      g.add(cbox(0.18, 0.22, 0.18, '#c5d4ff', 0, 0.74, 0, { r: 0.07 }));
    }
    return g;
  },
};
// 巨型作物会放大两三倍摆在眼前，方块拼的花在这个尺寸下很扎眼：另做一份圆瓣版。
// 农田里几十块地的普通植株面数要省，仍用上面那套。
const blob = (rx, ry, rz, color, x, y, z, seg = 10) => {
  const m = sph(0.1, color, x, y, z, { seg });
  m.scale.set(rx / 0.1, ry / 0.1, rz / 0.1);
  return m;
};
// 一圈朝外伸的花瓣，平铺在水平面上；要竖起来时转整个组
function petalRing(count, radius, length, width, thick, color, y = 0, turn = 0) {
  const g = group(0, y, 0);
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2 + turn;
    const petal = blob(width / 2, thick / 2, length / 2, color, Math.sin(a) * radius, 0, Math.cos(a) * radius, 8);
    petal.rotation.y = a;
    g.add(petal);
  }
  return g;
}
const CROP_FINE = {
  pumpkin(c) {
    const g = group();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const rib = blob(0.17, 0.23, 0.2, i % 2 ? '#ffab63' : c.color, Math.sin(a) * 0.12, 0.24, Math.cos(a) * 0.12);
      rib.rotation.y = a;
      g.add(rib);
    }
    g.add(cyl(0.03, 0.055, 0.15, '#7cb86f', 0, 0.43, 0, { seg: 8 }));
    g.add(leafBlade(0.26, 0.19, c.leaf, 0.02, 0.47, 0.02, 1.1, 0.15), leafBlade(0.2, 0.15, c.leaf, -0.02, 0.47, -0.02, -2, 0.2));
    return g;
  },
  sunflower(c) {
    const g = group();
    g.add(cyl(0.035, 0.045, 0.98, c.leaf, 0, 0, 0, { seg: 8 }));
    g.add(leafBlade(0.36, 0.21, c.leaf, 0, 0.36, 0, -Math.PI / 2, 0.35), leafBlade(0.36, 0.21, c.leaf, 0, 0.56, 0, Math.PI / 2, 0.35),
      leafBlade(0.28, 0.17, c.leaf, 0, 0.18, 0, 0.7, 0.3));
    const head = group(0, 1.02, 0.07);
    head.rotation.x = Math.PI / 2 - 0.3;
    head.add(petalRing(13, 0.21, 0.22, 0.12, 0.045, c.color), petalRing(13, 0.16, 0.19, 0.11, 0.045, '#ffe27a', 0.025, Math.PI / 13));
    head.add(blob(0.155, 0.06, 0.155, '#a9764f', 0, 0.045, 0, 14));
    for (let i = 0; i < 7; i++) {
      const a = i / 6 * Math.PI * 2, r = i === 6 ? 0 : 0.075;
      head.add(blob(0.026, 0.02, 0.026, '#7d5232', Math.sin(a) * r, 0.1, Math.cos(a) * r, 6));
    }
    g.add(head);
    return g;
  },
  rose(c) {
    const g = group();
    for (const [x, y, z, r, tone] of [[0, 0.26, 0, 0.27, 0], [-0.18, 0.18, 0.08, 0.18, 1], [0.19, 0.2, -0.06, 0.19, 1], [0.05, 0.52, 0.02, 0.2, 1], [-0.1, 0.42, -0.12, 0.17, 0]])
      g.add(blob(r, r * 0.86, r, tone ? '#86d08a' : c.leaf, x, y, z));
    const m = mat(c.color, { emissive: c.color, ei: 0.35, rough: 0.5 });
    for (const [x, y, z] of [[-0.2, 0.46, 0.22], [0.25, 0.36, 0.22], [0.04, 0.74, 0.07], [0.29, 0.58, -0.08], [-0.31, 0.26, -0.12], [-0.02, 0.3, 0.3]]) {
      const bloom = group(x, y, z);
      bloom.rotation.set(z * 2.4, 0, -x * 2.4);
      bloom.add(petalRing(5, 0.05, 0.11, 0.1, 0.06, m), petalRing(4, 0.026, 0.08, 0.075, 0.06, '#e3ccff', 0.035, 0.6), blob(0.032, 0.035, 0.032, m, 0, 0.062, 0, 8));
      g.add(bloom);
    }
    return g;
  },
  moonflower(c) {
    const g = group();
    g.add(cyl(0.03, 0.045, 0.74, c.leaf, 0, 0, 0, { seg: 8 }));
    g.add(leafBlade(0.32, 0.18, c.leaf, 0, 0.28, 0, -Math.PI / 2, 0.35), leafBlade(0.32, 0.18, c.leaf, 0, 0.44, 0, Math.PI / 2, 0.35));
    const head = group(0, 0.78, 0.02);
    head.rotation.x = 0.55;
    head.add(petalRing(7, 0.14, 0.24, 0.16, 0.055, mat(c.color, { emissive: c.color, ei: 0.5, rough: 0.4 })),
      petalRing(7, 0.085, 0.17, 0.12, 0.055, '#dce6ff', 0.05, Math.PI / 7),
      blob(0.07, 0.065, 0.07, mat('#fff3b0', { emissive: '#ffe066', ei: 0.7 }), 0, 0.1, 0));
    g.add(head);
    return g;
  },
};
// stage: 0 刚播种 1 发芽 2 生长 3 成熟。thirsty：缺水时苗会垂头、叶子发黄，脚下落一片枯叶（只对 1、2 档生效）。
// 刚播种 = 隆起的小土垄 + 三颗露头的种子；发芽 = 两片圆子叶 + 一片尖真叶，三档在俯视下轮廓不同。
const DRY_LEAF = '#d9c26a';
let _dryC = null;
const dryColor = () => (_dryC ??= mat(DRY_LEAF).color.clone());
export function cropModel(id, stage, { thirsty = false, fine = false } = {}) {
  const c = CROP[id];
  const g = group();
  const dry = thirsty && stage >= 1 && stage <= 2;
  if (stage <= 0) {
    g.add(cbox(0.26, 0.08, 0.2, '#7a5a46', 0, 0.03, 0, { r: 0.04 }));
    for (const [x, z] of [[-0.07, 0.03], [0.04, -0.04], [0.08, 0.05]]) g.add(cbox(0.045, 0.03, 0.035, '#f1dfb8', x, 0.075, z, { r: 0.012, ry: x * 10, ...ns }));
  } else if (stage === 1) {
    const leaf = dry ? DRY_LEAF : c.leaf;
    const droop = dry ? 0.55 : 0;
    g.add(cbox(0.035, 0.16, 0.035, leaf, 0, 0.08, 0, { rz: dry ? 0.25 : 0 }));
    // 两片圆子叶：缺水时向下耷拉
    g.add(cbox(0.15, 0.04, 0.11, leaf, -0.08, 0.16 - droop * 0.06, 0, { r: 0.04, rz: -0.25 + droop }));
    g.add(cbox(0.15, 0.04, 0.11, leaf, 0.08, 0.16 - droop * 0.06, 0, { r: 0.04, rz: 0.25 - droop }));
    // 中间一片竖起的真叶
    g.add(cbox(0.06, 0.12, 0.04, dry ? DRY_LEAF : shadeLeaf(c.leaf), 0, 0.22 - droop * 0.06, 0, { r: 0.02, rz: dry ? 0.6 : 0.1 }));
  } else {
    const m = fine && stage >= 3 && CROP_FINE[id] ? CROP_FINE[id](c) : CROP_BUILD[id](c, stage >= 3);
    if (stage === 2) m.scale.setScalar(0.72);
    if (dry) {
      // 垂头：整株往一侧歪并矮一截
      m.rotation.z = 0.32;
      m.scale.y *= 0.82;
      // 叶色发黄：按原色朝枯黄插值换材质（材质走 kit 缓存）
      m.traverse((o) => { if (o.isMesh && o.material?.color) o.material = mat('#' + o.material.color.clone().lerp(dryColor(), 0.5).getHexString()); });
    }
    g.add(m);
  }
  if (dry) g.add(cbox(0.12, 0.02, 0.08, '#c9a24e', 0.16, 0.012, 0.1, { r: 0.01, ry: 0.7, ...ns }));
  return g;
}
const shadeLeaf = (hex) => {
  // 真叶比子叶略深，靠颜色就能看出“新长出来”的那片
  const n = parseInt(hex.slice(1), 16), k = 0.82;
  const r = Math.round(((n >> 16) & 255) * k), gg = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return '#' + ((1 << 24) | (r << 16) | (gg << 8) | b).toString(16).slice(1);
};

// 田边插的小木牌：播种和发芽阶段每块田一块，牌面画作物色与一颗果实，没长大也能认出种的是什么
export function plotMarker(id) {
  const c = CROP[id];
  const g = group();
  g.add(box(0.05, 0.42, 0.05, '#a97c5f', 0, 0, 0));
  g.add(cbox(0.3, 0.22, 0.04, '#fff3e2', 0, 0.42, 0.01, { r: 0.04 }));
  g.add(cbox(0.24, 0.16, 0.02, c.color, 0, 0.42, 0.035, { r: 0.04, ...ns }));
  g.add(cbox(0.08, 0.08, 0.02, c.leaf, 0.05, 0.47, 0.05, { r: 0.02, rz: 0.5, ...ns }));
  g.rotation.x = -0.15;
  return g;
}
export function cropIcon(id) {
  const g = CROP_BUILD[id](CROP[id], true);
  return g;
}
export function seedBag(id) {
  const c = CROP[id];
  const g = group();
  g.add(cbox(0.5, 0.6, 0.2, '#fff3e2', 0, 0.3, 0, { r: 0.07 }));
  g.add(cbox(0.52, 0.1, 0.22, '#e6cfae', 0, 0.56, 0, { r: 0.03 }));
  g.add(cbox(0.26, 0.26, 0.04, c.color, 0, 0.27, 0.1, { r: 0.09 }));
  g.add(cbox(0.12, 0.06, 0.04, c.leaf, 0.04, 0.42, 0.1, { r: 0.02, rz: 0.4 }));
  return g;
}

// ————————————————— 咖啡屋甜点 —————————————————
export const FOODS = [
  { id: 'coffee', name: '拿铁', price: 6,
    desc: '浓缩咖啡与温热鲜奶交融的招牌热饮，奶泡上常顶着小满拉出的「一团云」。',
    story: '甜心咖啡屋每天卖出的第一杯饮品永远是热拿铁。深度烘焙的咖啡豆磨粉萃取后，冲入刚从牧场送来的巴氏鲜奶，连空气都变得醇厚温暖。如果你杯子上的拉花不是天鹅而是一朵胖乎乎的云，说明今天是小满在吧台值班。' },
  { id: 'cake', name: '草莓蛋糕', price: 8,
    desc: '双层戚风夹着鲜打奶油与大颗奶油草莓的经典切件，是少女们的下午茶首选。',
    story: '小满为了练好这款草莓蛋糕，曾向你紧急求助过三次后院的奶油草莓。轻盈得像云朵一样的戚风蛋糕坯，抹上动物奶油，再端端正正放上一颗红得发亮的草莓——每一口都是能让人弯起眉眼的幸福感。' },
  { id: 'donut', name: '甜甜圈', price: 7,
    desc: '淋满粉红草莓糖霜并撒上五彩糖针的圆环点心，甜度直接拉满。',
    story: '为什么甜甜圈中间有个洞？大喵的解释是：「因为把最甜的中心留给了吃它的人呀！」蓬松弹牙的炸面团裹上脆生生的粉色淋面，彩色糖针在灯光下一闪一闪，配上一杯微苦的拿铁刚好满分。' },
  { id: 'tea', name: '珍珠奶茶', price: 9,
    desc: '红茶醇香融合鲜奶，杯底铺满黑糖慢熬的Q弹木薯珍珠。',
    story: '每逢下午三点，商业街的裁缝学徒和花店帮工都会准时派代表来拎走一排珍珠奶茶。黑糖珍珠在铜锅里咕嘟了整整两个钟头，顺着宽吸管吸上一大口，嚼劲十足的甜香瞬间扫空半天的疲惫。' },
  { id: 'macaron', name: '马卡龙', price: 10,
    desc: '樱粉、薄荷与丁香紫三色拼盘的法式杏仁小圆饼，拥有迷人的蕾丝裙边。',
    story: '被称为「少女的酥胸」的精致茶点，对烤箱温度与蛋白霜打发有着苛刻的要求。阿絮每次来店里必点一碟三色马卡龙，她甚至会根据马卡龙外壳的配色来决定下一套高定礼服的丝带色号。' },
  { id: 'sundae', name: '樱桃圣代', price: 12,
    desc: '高脚玻璃杯里盛着香草与草莓双球冰淇淋，顶着一颗红玛瑙般的甜心樱桃。',
    story: '甜心咖啡屋单价最高、也最受瞩目的华丽冰品。冰凉绵密的双色雪球上插着酥脆蛋卷棒，顶端那颗用后院甜心樱桃糖渍而成的红樱桃更是点睛之笔。和小桃一起分享时，她总会把最上面的樱桃留给你。' },
];
export const FOOD_BUILD = {
  coffee() {
    const g = group();
    g.add(cyl(0.34, 0.3, 0.05, WHITE, 0, 0, 0, { seg: 20 }));
    g.add(cyl(0.24, 0.18, 0.3, '#ffd0de', 0, 0.05, 0, { seg: 20 }));
    g.add(cyl(0.21, 0.21, 0.02, '#c99466', 0, 0.345, 0, { seg: 20, ...ns }));
    g.add(cbox(0.13, 0.02, 0.13, '#fff3e2', 0, 0.36, 0, { r: 0.009, ry: Math.PI / 4, ...ns }));
    g.add(torus(0.1, 0.03, '#ffd0de', 0.27, 0.2, 0));
    return g;
  },
  cake() {
    const g = group();
    g.add(cyl(0.36, 0.33, 0.04, WHITE, 0, 0, 0, { seg: 20 }));
    g.add(box(0.4, 0.12, 0.34, '#ffe7b8', 0, 0.04, 0, { r: 0.03 }));
    g.add(box(0.4, 0.05, 0.34, '#ff8fa6', 0, 0.16, 0, { r: 0.015 }));
    g.add(box(0.4, 0.12, 0.34, '#ffe7b8', 0, 0.21, 0, { r: 0.03 }));
    g.add(box(0.43, 0.08, 0.37, WHITE, 0, 0.32, 0, { r: 0.035 }));
    g.add(cbox(0.14, 0.15, 0.14, '#f2546b', 0.03, 0.47, 0.02, { r: 0.055 }));
    g.add(cbox(0.08, 0.03, 0.08, '#7cc77a', 0.03, 0.555, 0.02, { r: 0.01 }));
    return g;
  },
  donut() {
    const g = group();
    g.add(cyl(0.36, 0.33, 0.04, WHITE, 0, 0, 0, { seg: 20 }));
    const d = group(0, 0.16, 0);
    d.add(torus(0.17, 0.1, '#f3c88e', 0, 0, 0, { rx: Math.PI / 2 }));
    d.add(torus(0.17, 0.085, '#ff8fb1', 0, 0.035, 0, { rx: Math.PI / 2 }));
    const sp = ['#ffffff', '#ffe27a', '#8fd0f5', '#ffffff', '#9fe0c5', '#ffe27a'];
    sp.forEach((c, i) => {
      const a = (i / sp.length) * Math.PI * 2 + 0.3;
      d.add(cbox(0.06, 0.02, 0.025, c, Math.cos(a) * 0.17, 0.12, Math.sin(a) * 0.17, { r: 0.008, ry: a * 2.3, ...ns }));
    });
    g.add(d);
    return g;
  },
  tea() {
    const g = group();
    g.add(cyl(0.2, 0.15, 0.5, mat('#f1d3b0', { rough: 0.35 }), 0, 0, 0, { seg: 18 }));
    g.add(cyl(0.17, 0.155, 0.1, '#6b4a3a', 0, 0.005, 0, { seg: 18 }));
    g.add(cyl(0.215, 0.215, 0.045, WHITE, 0, 0.5, 0, { seg: 18 }));
    g.add(cbox(0.05, 0.42, 0.05, '#ff8fb1', 0.05, 0.6, 0, { r: 0.02, rz: -0.15 }));
    g.add(cbox(0.14, 0.12, 0.02, '#ff8fb1', 0, 0.27, 0.18, { r: 0.05, rz: Math.PI / 4, ...ns }));
    return g;
  },
  macaron() {
    const g = group();
    g.add(cyl(0.36, 0.33, 0.04, WHITE, 0, 0, 0, { seg: 20 }));
    const one = (c, x, y, z, rz = 0) => {
      const m = group(x, y, z);
      m.add(cyl(0.15, 0.15, 0.075, c, 0, 0, 0, { seg: 16 }));
      m.add(cyl(0.135, 0.135, 0.04, '#fff6ea', 0, 0.075, 0, { seg: 16 }));
      m.add(cyl(0.15, 0.15, 0.075, c, 0, 0.115, 0, { seg: 16 }));
      m.rotation.z = rz;
      return m;
    };
    g.add(one('#ffb3cb', -0.13, 0.04, 0.06));
    g.add(one('#b9e8c9', 0.15, 0.04, -0.05));
    g.add(one('#d3c3f7', 0.02, 0.24, 0.02, 0.12));
    return g;
  },
  sundae() {
    const g = group();
    g.add(cyl(0.16, 0.16, 0.04, '#cfeaff', 0, 0, 0, { seg: 16 }));
    g.add(cyl(0.04, 0.04, 0.14, '#cfeaff', 0, 0.04, 0, { seg: 10 }));
    g.add(cyl(0.26, 0.1, 0.24, mat('#dff3ff', { rough: 0.2, opacity: 0.92 }), 0, 0.18, 0, { seg: 18 }));
    g.add(cbox(0.3, 0.24, 0.3, '#fff6ea', 0, 0.5, 0, { r: 0.11 }));
    g.add(cbox(0.22, 0.2, 0.22, '#ffc2d6', -0.03, 0.68, 0.02, { r: 0.09 }));
    g.add(sph(0.065, mat('#e8425e', { rough: 0.3 }), -0.02, 0.83, 0.02));
    g.add(cbox(0.02, 0.1, 0.02, '#7a5a3a', 0.0, 0.9, 0.02, { rz: -0.3, ...ns }));
    g.add(cbox(0.05, 0.3, 0.02, '#f3c88e', 0.13, 0.66, -0.06, { r: 0.008, rz: -0.4 }));
    return g;
  },
};

// ————————————————— 花店的花 —————————————————
export const FLOWERS = [
  { id: 'rose', name: '玫瑰', color: '#f2546b',
    hint: '在花语小筑合成并交付含「玫瑰」的花束订单即可点亮。',
    desc: '花语小筑最经典的绯红玫瑰，花瓣层叠如丝绒，诉说着炽热而真诚的心意。',
    story: '不同于后院里可遇不可求的星光玫瑰，花语小筑的绯红玫瑰是镇民们表达爱意与感谢的日常信使。青禾在剪刺时总是格外仔细，不让任何一根小刺扎伤收花人的手指。' },
  { id: 'daisy', name: '雏菊', color: '#ffffff',
    hint: '在花语小筑合成并交付含「雏菊」的花束订单即可点亮。',
    desc: '白瓣黄心的清新小雏菊，像清晨草地上睁着圆眼睛的纯真孩童。',
    story: '雏菊从不争抢花束里的主位，却能让每一捧繁花都多出几分田园的呼吸感。小桃最喜欢买一小束白雏菊插在窗台的牛奶瓶里，她说看见雏菊，就会想起暖暖温柔的笑脸。' },
  { id: 'tulip', name: '郁金香', color: '#ffb347',
    hint: '在花语小筑合成并交付含「郁金香」的花束订单即可点亮。',
    desc: '经过花店保鲜处理的暖橘色郁金香切花，花杯端庄挺拔，自带优雅光泽。',
    story: '由后院与温室精心选育而来的切花品种。用雾面牛皮纸与米白缎带轻轻一束，便是一份体面又温暖的探访礼，连挑剔的阿絮都赞许它的配色极具高级感。' },
  { id: 'lavender', name: '薰衣草', color: '#b79cf0',
    hint: '在花语小筑合成并交付含「薰衣草」的花束订单即可点亮。',
    desc: '穗状花序盈满宁静紫意与草本芬芳的香料花材，能抚平一切焦躁与失眠。',
    story: '花语小筑的工作台旁常年挂着几束倒悬风干的薰衣草。每当订单如山、客人催促时，深吸一口那沁人心脾的幽香，手上的修剪动作便会重新找回从容的韵律。' },
  { id: 'sunflower', name: '向日葵', color: '#ffd24f',
    hint: '在花语小筑合成并交付含「向日葵」的花束订单即可点亮。',
    desc: '花店精选的观赏型向日葵，金黄花瓣如小太阳般明朗，专为祝贺与鼓舞而生。',
    story: '每逢有人新店开张或是在搭配赛中拔得头筹，花语小筑总会接到指名要向日葵的大单。把它捧在怀里走在街上，整条路的行人都会忍不住对你微笑。' },
  { id: 'bluebell', name: '蓝风铃', color: '#7fc4f5',
    hint: '在花语小筑合成并交付含「蓝风铃」的花束订单即可点亮。',
    desc: '一串串垂挂在修长花梗上的澄澈蓝钟花，微风拂过时仿佛能听见清脆的森林回响。',
    story: '青禾从山谷溪涧引种成功的珍奇花材。三朵蓝莹莹的小花钟高低错落地挂在翠茎上，内部藏着奶黄色的小花蕊。七弦说，那是森林精灵用来接晨露喝的小酒杯。' },
];
const STEM = '#7cc77a';
export const FLOWER_BUILD = {
  rose(c) {
    const g = stem(0.62);
    g.add(cbox(0.3, 0.26, 0.3, c, 0, 0.74, 0, { r: 0.1 }));
    g.add(cbox(0.2, 0.2, 0.2, '#ff7f8f', 0.02, 0.84, 0.01, { r: 0.07, ry: 0.6 }));
    g.add(cbox(0.1, 0.1, 0.1, '#ffb0b8', 0.02, 0.93, 0.01, { r: 0.03, ry: 0.2 }));
    return g;
  },
  daisy(c) {
    const g = stem(0.62);
    const hd = group(0, 0.72, 0.03);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      hd.add(cbox(0.14, 0.14, 0.05, c, Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0, { r: 0.045, rz: -a }));
    }
    hd.add(cbox(0.18, 0.18, 0.09, '#ffd24f', 0, 0, 0.01, { r: 0.07 }));
    hd.rotation.x = -0.5;
    g.add(hd);
    return g;
  },
  tulip(c) {
    const g = stem(0.6);
    g.add(cbox(0.26, 0.28, 0.26, c, 0, 0.74, 0, { r: 0.1 }));
    g.add(cbox(0.1, 0.1, 0.28, '#ffc977', 0, 0.9, 0, { r: 0.04 }));
    g.add(cbox(0.28, 0.1, 0.1, '#ffc977', 0, 0.9, 0, { r: 0.04 }));
    return g;
  },
  lavender(c) {
    const g = stem(0.5);
    for (let i = 0; i < 5; i++) g.add(cbox(0.17 - i * 0.02, 0.1, 0.17 - i * 0.02, i % 2 ? '#c9b3f7' : c, 0, 0.52 + i * 0.1, 0, { r: 0.04, ry: i * 0.6 }));
    return g;
  },
  sunflower(c) {
    const g = stem(0.6);
    const hd = group(0, 0.74, 0.04);
    hd.add(cbox(0.4, 0.4, 0.07, c, 0, 0, 0, { r: 0.05 }));
    hd.add(cbox(0.4, 0.4, 0.07, c, 0, 0, 0, { r: 0.05, rz: Math.PI / 4 }));
    hd.add(cbox(0.24, 0.24, 0.1, '#a9764f', 0, 0, 0.01, { r: 0.08 }));
    hd.rotation.x = -0.4;
    g.add(hd);
    return g;
  },
  bluebell(c) {
    const g = stem(0.66);
    g.add(cbox(0.24, 0.05, 0.05, STEM, 0.1, 0.66, 0, { r: 0.02, rz: -0.3 }));
    for (const [x, y] of [[0.2, 0.52], [-0.02, 0.66], [0.1, 0.4]]) {
      g.add(frustum(0.1, 0.22, 0.18, c, x, y - 0.09, 0));
      g.add(cbox(0.06, 0.05, 0.06, '#fff6b8', x, y - 0.1, 0, { r: 0.02 }));
    }
    return g;
  },
};
function stem(hgt) {
  const g = group();
  g.add(box(0.05, hgt, 0.05, STEM, 0, 0, 0));
  g.add(cbox(0.16, 0.05, 0.1, STEM, 0.09, hgt * 0.45, 0, { r: 0.02, rz: 0.5 }));
  return g;
}
export function flowerModel(id) {
  const f = FLOWERS.find((x) => x.id === id);
  return FLOWER_BUILD[id](f.color);
}

export function coinModel() {
  const g = group();
  const m = mat('#ffd24f', { rough: 0.3, metal: 0.5, emissive: '#ffb300', ei: 0.25 });
  g.add(cyl(0.2, 0.2, 0.06, m, 0, -0.03, 0, { seg: 18, rx: Math.PI / 2 }));
  g.add(cbox(0.14, 0.14, 0.08, mat('#fff0a8', { rough: 0.3, metal: 0.4, emissive: '#ffd24f', ei: 0.3 }), 0, 0, 0, { r: 0.03, rz: Math.PI / 4 }));
  return g;
}
export function waterCan() {
  const g = group();
  g.add(cyl(0.2, 0.2, 0.34, '#8fd0f5', 0, 0, 0, { seg: 14 }));
  g.add(cbox(0.3, 0.06, 0.06, '#8fd0f5', 0.3, 0.24, 0, { r: 0.02, rz: 0.5 }));
  g.add(cbox(0.1, 0.1, 0.12, '#cfeaff', 0.44, 0.32, 0, { r: 0.03 }));
  g.add(torus(0.12, 0.025, '#6bb8e6', -0.2, 0.2, 0));
  return g;
}

// ——— 花店合成链前两阶：嫩芽叶形与花苞造型，按花种区分（棋盘图标靠轮廓认花，不只靠颜色） ———
const SPROUT_LEAF = {
  lavender(g) { for (const [x, rz] of [[-0.06, 0.25], [0, 0], [0.06, -0.25]]) g.add(cbox(0.04, 0.3, 0.04, '#8fb59a', x, 0.42, 0, { r: 0.015, rz })); },
  sunflower(g) { for (const s of [-1, 1]) g.add(cbox(0.26, 0.04, 0.22, '#5fae5a', s * 0.13, 0.4, 0, { r: 0.06, rz: s * 0.35 })); g.add(box(0.05, 0.16, 0.05, STEM, 0, 0.26, 0)); },
  tulip(g) { for (const s of [-1, 1]) g.add(cbox(0.08, 0.32, 0.14, '#7cbf8a', s * 0.06, 0.42, 0, { r: 0.04, rz: s * 0.18 })); },
  bluebell(g) { for (const [x, z, rz] of [[-0.08, 0, 0.3], [0.08, 0.03, -0.3], [0, -0.06, 0]]) g.add(cbox(0.05, 0.28, 0.05, '#6fb07e', x, 0.4, z, { r: 0.02, rz })); },
};
const BUD = {
  rose(g, c) {
    g.add(cbox(0.2, 0.08, 0.2, STEM, 0, 0.52, 0, { r: 0.03 }));
    g.add(cbox(0.18, 0.24, 0.18, c, 0, 0.66, 0, { r: 0.08, ry: 0.4 }));
    for (const a of [0, 2.1, 4.2]) g.add(cbox(0.06, 0.22, 0.12, STEM, Math.sin(a) * 0.1, 0.63, Math.cos(a) * 0.1, { r: 0.03, ry: a, rx: 0.2 }));
  },
  daisy(g, c) {
    g.add(cbox(0.22, 0.12, 0.22, STEM, 0, 0.55, 0, { r: 0.05 }));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(cbox(0.05, 0.08, 0.05, c, Math.sin(a) * 0.08, 0.63, Math.cos(a) * 0.08, { r: 0.02 })); }
    g.add(cbox(0.08, 0.04, 0.08, '#ffd24f', 0, 0.63, 0, { r: 0.02 }));
  },
  tulip(g, c) {
    g.add(cbox(0.2, 0.3, 0.2, c, 0, 0.66, 0, { r: 0.09 }));
    g.add(cbox(0.08, 0.2, 0.22, STEM, 0.08, 0.6, 0, { r: 0.04 }));
    g.add(cbox(0.22, 0.2, 0.08, STEM, 0, 0.6, -0.08, { r: 0.04 }));
  },
  lavender(g, c) {
    for (let i = 0; i < 4; i++) g.add(cbox(0.1 - i * 0.015, 0.08, 0.1 - i * 0.015, i % 2 ? '#8fb59a' : c, 0, 0.52 + i * 0.08, 0, { r: 0.03, ry: i * 0.6 }));
  },
  sunflower(g, c) {
    const hd = group(0, 0.62, 0.02);
    hd.add(cbox(0.28, 0.28, 0.1, STEM, 0, 0, 0, { r: 0.08 }));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; hd.add(cbox(0.06, 0.06, 0.04, c, Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.03, { r: 0.02 })); }
    hd.rotation.x = -0.5;
    g.add(hd);
  },
  bluebell(g, c) {
    g.add(cbox(0.22, 0.05, 0.05, STEM, 0.1, 0.5, 0, { r: 0.02, rz: -0.3 }));
    for (const [x, y] of [[0.2, 0.42], [-0.02, 0.56], [0.1, 0.32]]) g.add(cbox(0.1, 0.13, 0.1, c, x, y, 0, { r: 0.045 }));
  },
};

// ————————————————— 花店合成链：嫩芽 → 花苞 → 鲜花 → 花束 → 花篮 —————————————————
export function mergeModel(id, lv) {
  const g = group();
  if (id === 'ribbon') {
    // 包装链：丝带 → 蝴蝶结 → 礼盒
    if (lv === 1) {
      g.add(cyl(0.3, 0.3, 0.08, '#fff6ea', 0, 0, 0, { seg: 16 }));
      g.add(cyl(0.24, 0.24, 0.34, '#ff8fb1', 0, 0.08, 0, { seg: 16 }));
      g.add(cyl(0.3, 0.3, 0.08, '#fff6ea', 0, 0.42, 0, { seg: 16 }));
      g.add(cbox(0.3, 0.05, 0.12, '#ff8fb1', 0.3, 0.2, 0.1, { r: 0.02, rz: -0.4 }));
    } else if (lv === 2) {
      g.add(cbox(0.36, 0.3, 0.14, '#ff8fb1', -0.2, 0.36, 0, { r: 0.08, rz: 0.3 }));
      g.add(cbox(0.36, 0.3, 0.14, '#ff8fb1', 0.2, 0.36, 0, { r: 0.08, rz: -0.3 }));
      g.add(cbox(0.16, 0.2, 0.17, '#ffd76a', 0, 0.36, 0, { r: 0.05 }));
      g.add(cbox(0.12, 0.34, 0.08, '#ff8fb1', -0.1, 0.12, 0, { r: 0.03, rz: -0.25 }));
      g.add(cbox(0.12, 0.34, 0.08, '#ff8fb1', 0.1, 0.12, 0, { r: 0.03, rz: 0.25 }));
    } else {
      g.add(box(0.62, 0.44, 0.62, '#cfe0ff', 0, 0, 0, { r: 0.06 }));
      g.add(box(0.68, 0.14, 0.68, '#a9bdf7', 0, 0.42, 0, { r: 0.05 }));
      g.add(box(0.14, 0.58, 0.64, '#ff8fb1', 0, 0, 0, { r: 0.02 }));
      g.add(box(0.64, 0.58, 0.14, '#ff8fb1', 0, 0, 0, { r: 0.02 }));
      g.add(cbox(0.24, 0.18, 0.12, '#ff8fb1', -0.13, 0.66, 0, { r: 0.06, rz: 0.3 }));
      g.add(cbox(0.24, 0.18, 0.12, '#ff8fb1', 0.13, 0.66, 0, { r: 0.06, rz: -0.3 }));
    }
    return g;
  }
  const f = FLOWERS.find((x) => x.id === id);
  if (lv === 1) {
    // 嫩芽：小陶盆 + 按花种区分的叶形 + 插在盆边的花色标签
    g.add(frustum(0.46, 0.34, 0.26, '#d98a62', 0, 0, 0));
    g.add(cbox(0.4, 0.04, 0.4, '#7a5a46', 0, 0.26, 0, { r: 0.02 }));
    if (SPROUT_LEAF[id]) SPROUT_LEAF[id](g); else leafPair(g, STEM, 0.26, 1.5);
    g.add(box(0.03, 0.34, 0.03, '#c9a27e', 0.17, 0.2, 0.14));
    g.add(cbox(0.16, 0.12, 0.03, f.color, 0.17, 0.56, 0.155, { r: 0.03 }));
    g.add(cbox(0.18, 0.14, 0.02, '#fff6ea', 0.17, 0.56, 0.14, { r: 0.03 }));
  } else if (lv === 2) {
    // 花苞：绿茎 + 按花种区分的苞形，花色只从苞尖露出一点
    g.add(box(0.06, 0.5, 0.06, STEM, 0, 0, 0));
    g.add(cbox(0.2, 0.06, 0.12, STEM, 0.11, 0.22, 0, { r: 0.02, rz: 0.5 }));
    g.add(cbox(0.2, 0.06, 0.12, STEM, -0.11, 0.32, 0, { r: 0.02, rz: -0.5 }));
    (BUD[id] || BUD.rose)(g, f.color);
  } else if (lv === 3) {
    g.add(flowerModel(id));
  } else if (lv === 4) {
    g.add(frustum(0.62, 0.14, 0.56, '#fff3e2', 0, 0, 0));
    g.add(cbox(0.28, 0.12, 0.1, '#ff8fb1', 0, 0.16, 0.2, { r: 0.04 }));
    for (const [x, z, r] of [[-0.17, 0, 0.28], [0.17, 0, -0.28], [0, 0.08, 0]]) {
      const m = flowerModel(id);
      m.position.set(x, 0.12, z);
      m.rotation.z = r;
      m.scale.setScalar(0.85);
      g.add(m);
    }
  } else {
    g.add(cyl(0.46, 0.34, 0.36, '#d2a67e', 0, 0, 0, { seg: 14 }));
    g.add(cyl(0.48, 0.48, 0.06, '#b3855f', 0, 0.34, 0, { seg: 14 }));
    g.add(torus(0.44, 0.04, '#b3855f', 0, 0.4, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const m = flowerModel(id);
      m.position.set(Math.cos(a) * 0.2, 0.16, Math.sin(a) * 0.2);
      m.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      m.scale.setScalar(0.8);
      g.add(m);
    }
    g.add(cbox(0.14, 0.12, 0.08, '#ffd76a', -0.09, 0.2, 0.46, { r: 0.04, rz: 0.3 }));
    g.add(cbox(0.14, 0.12, 0.08, '#ffd76a', 0.09, 0.2, 0.46, { r: 0.04, rz: -0.3 }));
  }
  return g;
}

// ————————————————— 钓场的鱼 —————————————————

export function fishModel(id) {
  const f = FISH.find((x) => x.id === id);
  const g = group();
  const m = f.glow ? mat(f.color, { rough: 0.3, metal: 0.4, emissive: f.color, ei: 0.3 }) : mat(f.color, { rough: 0.5 });
  const eyes = (x, y, zz, s = 1) => { for (const sz of [-1, 1]) {
    g.add(cbox(0.07 * s, 0.07 * s, 0.02, '#ffffff', x, y, sz * zz, { r: 0.02, ...ns }));
    g.add(cbox(0.04 * s, 0.04 * s, 0.025, '#3d3550', x + 0.01, y, sz * (zz + 0.005), { r: 0.012, ...ns }));
  } };
  if (f.shape === 'puffer') {
    // 圆滚滚的身子，小小的鳍
    g.add(cbox(0.56, 0.52, 0.5, m, 0, 0, 0, { r: 0.22 }));
    g.add(cbox(0.4, 0.2, 0.42, f.belly, 0.02, -0.17, 0, { r: 0.1 }));
    g.add(cbox(0.1, 0.07, 0.14, f.fin, 0.3, -0.08, 0, { r: 0.03 }));
    g.add(frustum(0.04, 0.2, 0.18, f.fin, -0.36, 0, 0, { sz: 0.3, rz: -Math.PI / 2 }));
    for (const sz of [-1, 1]) g.add(cbox(0.12, 0.1, 0.04, f.fin, -0.02, -0.05, sz * 0.27, { r: 0.03, rz: 0.4 }));
    if (f.smooth) {
      for (const x of [-0.14, 0.02, 0.18]) g.add(cbox(0.03, 0.5, 0.51, f.fin, x, 0.005, 0, { r: 0.012 }));
      g.add(cbox(0.08, 0.14, 0.08, f.stem, 0, 0.3, 0, { r: 0.03, rz: 0.25 }));
      g.add(cbox(0.16, 0.04, 0.1, f.stem, 0.1, 0.3, 0, { r: 0.02 }));
    } else {
      for (const [x, y, z] of [[0, 0.29, 0], [-0.18, 0.24, 0.12], [0.16, 0.24, -0.12], [-0.05, 0.1, 0.27], [0.12, 0.05, -0.27], [-0.2, 0, -0.26], [0.2, 0.12, 0.26]]) g.add(cbox(0.06, 0.06, 0.06, f.fin, x, y, z, { r: 0.012, rz: 0.78, rx: 0.78 }));
    }
    eyes(0.22, 0.1, 0.25, 1.25);
    return g;
  }
  if (f.shape === 'ray') {
    // 扁扁的身子，两片大翼，细长的尾巴
    g.add(cbox(0.6, 0.12, 0.44, m, 0, 0, 0, { r: 0.06 }));
    for (const sz of [-1, 1]) {
      g.add(cbox(0.46, 0.07, 0.34, m, -0.04, 0.01, sz * 0.34, { r: 0.035, ry: sz * 0.45 }));
      g.add(cbox(0.2, 0.05, 0.14, f.fin, -0.1, 0.02, sz * 0.56, { r: 0.025, ry: sz * 0.7 }));
    }
    g.add(cbox(0.56, 0.035, 0.035, f.fin, -0.55, 0.02, 0, { r: 0.015 }));
    const st = mat('#ffffff', { emissive: '#fff6c9', ei: 0.9 });
    for (const [x, z] of [[0.08, 0.1], [-0.1, -0.12], [-0.02, 0.3], [0.02, -0.32], [0.16, -0.06]]) g.add(cbox(0.05, 0.02, 0.05, st, x, 0.07, z, { r: 0.008, ry: 0.78, ...ns }));
    for (const sz of [-1, 1]) g.add(cbox(0.05, 0.03, 0.05, '#3d3550', 0.22, 0.07, sz * 0.12, { r: 0.012, ...ns }));
    g.rotation.x = 0.5; // 稍微朝镜头倾一点，看得见背上的星点
    const wrap = group(); wrap.add(g);
    return wrap;
  }
  const long = f.shape === 'koi' ? 1.2 : 1;
  g.add(cbox(0.7 * long, 0.4, 0.26, m, 0, 0, 0, { r: 0.13 }));
  g.add(cbox(0.3, 0.3, 0.22, m, 0.42 * long, 0, 0, { r: 0.1 }));
  g.add(frustum(0.06, 0.36, 0.3, f.fin, -0.52 * long, -0.15, 0, { sz: 0.25, rz: -Math.PI / 2 }));
  g.add(cbox(0.24, 0.14, 0.06, f.fin, -0.05, 0.25, 0, { r: 0.03, rz: -0.25 }));
  g.add(cbox(0.16, 0.1, 0.04, f.fin, 0.1, -0.12, 0.14, { r: 0.03, rz: 0.5 }));
  eyes(0.44 * long, 0.05, 0.115);
  if (f.stripe) for (const x of [-0.18, 0.04]) g.add(cbox(0.07, 0.41, 0.27, f.stripe, x, 0, 0, { r: 0.02 }));
  if (f.whisker) for (const sz of [-1, 1]) g.add(cbox(0.16, 0.015, 0.015, '#8a5a3a', 0.6, -0.08, sz * 0.09, { rz: -0.4, ...ns }));
  if (f.belly && !f.shape) g.add(cbox(0.5, 0.14, 0.27, f.belly, 0.02, -0.14, 0, { r: 0.05 }));
  if (f.shape === 'koi') {
    g.add(cbox(0.26, 0.2, 0.27, f.patch, 0.12, 0.11, 0, { r: 0.06 }));
    g.add(cbox(0.2, 0.22, 0.27, f.patch, -0.3, 0.02, 0, { r: 0.06 }));
    g.add(cbox(0.12, 0.12, 0.27, f.patch2, -0.08, -0.06, 0, { r: 0.04 }));
    g.add(cbox(0.16, 0.14, 0.23, f.patch, 0.5, 0.08, 0, { r: 0.05 }));
    for (const sz of [-1, 1]) g.add(cbox(0.2, 0.012, 0.012, '#ff8a5c', 0.66, -0.09, sz * 0.08, { rz: -0.5, ...ns }));
  }
  if (f.shape === 'lantern') {
    // 额前挑着一盏小灯，嘴里一排小尖牙
    g.add(cbox(0.03, 0.26, 0.03, f.fin, 0.4, 0.28, 0, { r: 0.012, rz: -0.5 }));
    g.add(cbox(0.03, 0.03, 0.03, f.fin, 0.5, 0.4, 0, { r: 0.012 }));
    g.add(cbox(0.13, 0.13, 0.13, mat(f.lamp, { emissive: f.lamp, ei: 1.4 }), 0.6, 0.36, 0, { r: 0.05, ...ns }));
    for (const z of [-0.07, 0, 0.07]) g.add(cbox(0.04, 0.06, 0.04, '#ffffff', 0.55, -0.1, z, { r: 0.01, ...ns }));
    for (const x of [-0.2, 0.02]) g.add(cbox(0.05, 0.05, 0.27, '#9f8fe0', x, 0.02, 0, { r: 0.02 }));
  }
  if (f.petal) for (const [x, y, c] of [[-0.16, 0.06, f.petal], [0.06, -0.04, f.fin], [0.22, 0.1, f.petal], [-0.3, -0.06, f.fin]]) g.add(cbox(0.1, 0.1, 0.275, c, x, y, 0, { r: 0.045, rz: 0.6 }));
  if (f.flake) {
    const fm = mat(f.flake, { emissive: '#cfeeff', ei: 0.7 });
    for (const rz of [0, Math.PI / 3, -Math.PI / 3]) g.add(cbox(0.24, 0.035, 0.275, fm, -0.04, 0.02, 0, { r: 0.012, rz }));
    g.add(cbox(0.08, 0.08, 0.28, f.fin, -0.04, 0.02, 0, { r: 0.02, rz: 0.78 }));
  }
  return g;
}
