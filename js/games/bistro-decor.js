// 奇妙料理屋：3D 食材造型、微缩工位手作细节、装饰构件与三档横屏镜头自适应
import { cbox, box, cyl, sph, torus, group, mat, glow, textPlane } from '../core/kit.js';
import { app } from '../core/app.js';
import { fitStationCamera, objectScreenPoint, worldBounds } from './touch-stations.js';
import { choppedMesh, partialCutMesh, CUT_SLICES } from '../models/kitchen-rush-items.js';

// —— 食材小模型：一眼看出箱子里装的是什么 ——
const BISTRO_CUTS = {
  meat: (g) => [[-0.08, 0.02, 0.3], [0.05, -0.04, -0.2], [0.02, 0.09, 0.9]].forEach(([x, z, ry]) =>
    g.add(
      cbox(0.2, 0.04, 0.08, '#d8665a', x, 0.09, z, { r: 0.015, ry, cast: false }),
      cbox(0.2, 0.042, 0.015, '#f3c6bd', x, 0.09, z, { r: 0.005, ry, cast: false }),
    )),
  shrimp: (g) => [[-0.08, 0.03], [0.07, 0.05], [0, -0.08]].forEach(([x, z], i) =>
    g.add(
      torus(0.05, 0.022, '#ff9d5c', x, 0.1, z, { rx: Math.PI / 2, ry: i, cast: false }),
      sph(0.02, '#fff1e4', x + 0.05, 0.1, z, { cast: false }),
    )),
  cheese: (g) => [[-0.07, -0.05], [0.07, -0.03], [0, 0.08], [-0.06, 0.07]].forEach(([x, z], i) =>
    g.add(cbox(0.08, 0.07, 0.08, '#ffd24a', x, 0.1 + (i === 3 ? 0.05 : 0), z, { r: 0.012, ry: i * 0.4, cast: false }))),
};

// 菜单缩略图、拖拽预览和餐台使用同一份菜品模型。
export const plate = (rim = '#f1dfcc') => [cyl(0.4, 0.3, 0.05, '#ffffff', 0, 0, 0, { seg: 22, cast: false }), torus(0.36, 0.022, rim, 0, 0.05, 0, { rx: Math.PI / 2, cast: false })];
const bowl = (liquid) => [
  cyl(0.38, 0.29, 0.05, '#ffffff', 0, 0, 0, { seg: 20, cast: false }), cyl(0.33, 0.2, 0.22, '#fffaf2', 0, 0.04, 0, { seg: 20 }), torus(0.32, 0.03, '#ffc2d4', 0, 0.26, 0, { rx: Math.PI / 2, cast: false }),
  cyl(0.29, 0.29, 0.03, mat(liquid, { rough: 0.25 }), 0, 0.245, 0, { seg: 20, cast: false })];
const steak = (x, z, s = 1) => group(x, 0.06, z,
  cbox(0.36 * s, 0.13, 0.27 * s, '#9c4a34', 0, 0.06, 0, { r: 0.06, ry: 0.3 }), cbox(0.3 * s, 0.02, 0.21 * s, '#c26a4c', 0, 0.13, 0, { r: 0.01, ry: 0.3, cast: false }),
  ...[-0.07, 0.03].map((d) => cbox(0.24 * s, 0.022, 0.028, '#6b2c20', d * 0.4, 0.14, d, { r: 0.008, ry: 0.75, cast: false })));
const prawn = (x, y, z, ry = 0) => group(x, y, z, torus(0.1, 0.05, '#ff8f55', 0, 0, 0, { rx: Math.PI / 2, cast: false }), cbox(0.08, 0.03, 0.09, '#ff6a3d', -0.1, 0, 0.07, { r: 0.01, ry, cast: false }), sph(0.045, '#ffe0c4', 0.1, 0, 0, { cast: false }));
const leaf = (x, z, s = 1) => sph(0.1 * s, s > 0.9 ? '#63c98a' : '#8fdcae', x, 0.1, z, { seg: 10, cast: false });
const slice = (x, z, ry = 0) => group(x, 0.09, z, cyl(0.1, 0.1, 0.035, '#f0544f', 0, 0, 0, { seg: 14, cast: false }), cyl(0.07, 0.07, 0.04, '#ff8b7a', 0, 0, 0, { seg: 12, cast: false }));
const DISH = {
  tomato_soup: () => [...bowl('#ef5148'), group(0, 0.18, 0, leaf(-0.04, 0, 0.75), leaf(0.08, 0.05, 0.95)), sph(0.03, '#fff3e4', -0.14, 0.27, 0.09, { cast: false }), sph(0.025, '#fff3e4', 0.15, 0.27, -0.08, { cast: false })],
  steak_plate: () => [...plate(), steak(-0.06, 0.03, 1.1), leaf(0.2, -0.12), leaf(0.25, 0.02, 0.8), leaf(0.1, -0.2, 0.8)],
  shrimp_bisque: () => [...plate('#ffd98a'), sph(0.24, '#ffd36b', 0, 0.06, 0.02, { seg: 14 }), prawn(-0.1, 0.26, 0.06), prawn(0.12, 0.24, -0.04, 0.6), slice(0.22, 0.17), slice(-0.24, 0.16)],
  surf_turf: () => [...plate('#e8c25a'), steak(-0.14, 0, 1), prawn(0.17, 0.14, 0.1), prawn(0.18, 0.14, -0.12, 0.6)],
  garden_platter: () => [cyl(0.4, 0.3, 0.05, '#e6f6ff', 0, 0, 0, { seg: 22, cast: false }), torus(0.36, 0.028, '#7cc6f2', 0, 0.05, 0, { rx: Math.PI / 2, cast: false }), leaf(-0.14, -0.1), leaf(0.02, -0.17, 0.8), leaf(-0.2, 0.06, 0.8), leaf(0.16, -0.1),
    ...[[0.1, 0.1], [-0.07, 0.13]].map(([x, z]) => cbox(0.17, 0.14, 0.13, '#ffd24a', x, 0.13, z, { r: 0.02, ry: x * 4 })), cbox(0.08, 0.08, 0.08, mat('#cfeeff', { opacity: 0.8, transparent: true }), 0.27, 0.1, 0.05, { r: 0.015, ry: 0.4, cast: false })],
  sauce_roast: () => [...plate('#c98a5a'), steak(0, -0.04, 1.25), slice(-0.2, 0.17), slice(0.02, 0.22), slice(0.23, 0.13)],
  truffle_soup: () => [...bowl('#a98566'), ...[[-0.06, 0.02], [0.1, -0.06]].map(([x, z]) => group(x, 0.26, z, cyl(0.035, 0.04, 0.08, '#fff3e0', 0, 0, 0, { seg: 8, cast: false }), sph(0.075, '#7a5138', 0, 0.09, 0, { cast: false })))],
};
export function dishModel(recipe, sauced = false) {
  const id = String(recipe?.id || '').replace(/^dish_/, '');
  const parts = DISH[id] ? DISH[id]() : [...bowl(recipe?.color || '#ff9a62'), ...(recipe?.ings || []).slice(0, 2).map((ing, i) => { const m = ingredientModel(ing); m.scale.setScalar(0.5); m.position.set(i ? 0.11 : -0.11, 0.22, 0.02); return m; })];
  if (sauced && recipe?.craft === 'sauce') parts.push(cbox(0.36, 0.04, 0.28, mat('#5b2412', { rough: 0.15 }), 0, 0.23, -0.04, { r: 0.02, ry: 0.3, cast: false }), cyl(0.05, 0.06, 0.03, mat('#5b2412', { rough: 0.15 }), 0.2, 0.09, 0.03, { seg: 10, cast: false }));
  return group(0, 0, 0, ...parts);
}

export function ingredientModel(id, chopped = false, cut = 0) {
  if (chopped) return choppedMesh(id === 'greens' ? 'lettuce' : id, BISTRO_CUTS);
  if (cut > 0) return partialCutMesh((g) => rawIngredient(id, g), BISTRO_CUTS[id] || CUT_SLICES[id === 'greens' ? 'lettuce' : id] || CUT_SLICES.tomato, cut);
  const g = group();
  rawIngredient(id, g);
  return g;
}

function rawIngredient(id, g) {
  if (id === 'meat') {
    g.add(
      cyl(0.26, 0.28, 0.1, '#c9554a', 0, 0, 0, { seg: 14 }),
      cyl(0.2, 0.22, 0.03, '#e88a7c', 0, 0.1, 0, { seg: 14 }),
      cbox(0.28, 0.018, 0.035, '#f6d8cf', 0, 0.125, -0.04, { r: 0.008, ry: 0.35, cast: false }),
      cbox(0.24, 0.018, 0.03, '#f6d8cf', 0.02, 0.125, 0.05, { r: 0.008, ry: -0.25, cast: false }),
    );
  } else if (id === 'shrimp') {
    g.add(
      torus(0.17, 0.07, '#ff9d5c', 0, 0.1, 0, { rx: Math.PI / 2 }),
      sph(0.06, '#ffd9b8', 0.17, 0.1, 0),
      cbox(0.09, 0.03, 0.07, '#ff7d47', -0.18, 0.1, 0.08, { r: 0.012, ry: 0.5, cast: false }),
    );
  } else if (id === 'tomato') {
    g.add(
      sph(0.2, '#f0544f', 0, 0.2, 0),
      cbox(0.16, 0.04, 0.16, '#3f9a52', 0, 0.39, 0, { r: 0.02 }),
      cbox(0.16, 0.035, 0.05, '#2f7f42', 0, 0.395, 0, { r: 0.015, ry: 0.78, cast: false }),
      cbox(0.04, 0.08, 0.04, '#3f9a52', 0, 0.44, 0, { r: 0.01 }),
    );
  } else if (id === 'greens') {
    for (const [x, z, s] of [[0, 0, 1], [0.1, 0.06, 0.8], [-0.1, 0.05, 0.85]]) {
      g.add(sph(0.17 * s, '#6fcf9f', x, 0.15 * s, z));
    }
    g.add(
      sph(0.1, '#b8efc8', 0, 0.26, 0),
      cbox(0.05, 0.14, 0.05, '#e8f9ec', 0, 0.12, 0.12, { r: 0.02, rx: 0.35, cast: false }),
    );
  } else if (id === 'cheese') {
    g.add(
      cyl(0.3, 0.3, 0.2, '#ffd24a', 0, 0, 0, { seg: 3 }),
      cyl(0.305, 0.305, 0.045, '#e6a92e', 0, 0.02, 0, { seg: 3, cast: false }),
    );
    for (const [x, z] of [[0.08, 0.1], [0.16, 0.02], [-0.04, 0.06]]) {
      g.add(sph(0.035, '#e8b62c', x, 0.21, z, { cast: false }));
    }
  }
}

// —— 食材箱木框暖纸名牌：朝向镜头的小牌子，箱子随台面旋转时反转回来 ——
export function crateLabel(ing, parentRotY = 0) {
  const plate = textPlane(`${ing.icon} ${ing.name.slice(-2)}`, {
    size: 44,
    color: '#863254',
    height: 0.38,
    bg: 'rgba(255,250,242,0.95)',
    weight: 700,
  });
  const backing = cbox(0.86, 0.34, 0.03, '#9a6b48', 0, 0, -0.02, { r: 0.03, cast: false });
  const pin = sph(0.028, '#d8a648', 0, 0.14, 0.015, { cast: false });
  const g = group(0, 1.55, 0);
  g.add(backing, plate, pin);
  g.rotation.y = -parentRotY;
  g.rotation.x = -0.55;
  return g;
}

// —— 关卡墙面与街角装饰构建（供料理屋等室内舞台复用） ——
const BACK = -7.15, SIDE = 8.65;

const DECO = {
  bunting(sc, st) {
    const cols = [st.trim, '#ffffff', '#ffd76a', '#7fd0f0'];
    for (let i = 0; i < 15; i++) {
      const x = -7 + i;
      const flag = cbox(0.42, 0.5, 0.04, cols[i % cols.length], x, 5.2 - Math.sin((i / 14) * Math.PI) * 0.5, BACK + 0.05, { r: 0.04, rz: 0.08 * ((i % 2) * 2 - 1), cast: false });
      sc.add(flag);
    }
    sc.add(cbox(15, 0.04, 0.04, '#ffffff', 0, 5.45, BACK + 0.04, { r: 0.01, cast: false }));
  },
  spice(sc, st) {
    for (const sx of [-1, 1]) {
      const x = sx * 6.6;
      sc.add(cbox(2.4, 0.1, 0.4, st.top, x, 3.2, BACK + 0.22, { r: 0.03 }));
      ['#e9574f', '#ffd76a', '#7ed957', '#b18cff', '#ff9a4d'].forEach((c, i) => sc.add(cyl(0.12, 0.12, 0.34, c, x - 0.9 + i * 0.45, 3.25, BACK + 0.22, { seg: 10 })));
    }
  },
  neon(sc) {
    const sign = textPlane('MINT DINER', { size: 72, color: '#ff8fb1', height: 0.9, weight: 800, bg: 'rgba(30,60,55,0.85)' });
    sign.position.set(0, 4.9, BACK + 0.08);
    sc.add(sign);
    sc.add(cbox(6, 0.12, 0.08, glow('#7ff3d0', '#3fe3b5', 0.6, 1.6), 0, 4.25, BACK + 0.06, { r: 0.04, cast: false }));
  },
  stools(sc, st) {
    for (const [x, z] of [[-7.6, 4.3], [-6.6, 4.9], [7.6, 4.3], [6.6, 4.9]]) {
      sc.add(cyl(0.05, 0.05, 0.85, '#c9d3d8', x, 0, z, { seg: 8 }), cyl(0.34, 0.34, 0.12, st.trim, x, 0.85, z, { seg: 16 }), torus(0.22, 0.025, '#c9d3d8', x, 0.4, z, { rx: Math.PI / 2 }));
    }
  },
  pendant(sc) {
    for (const x of [-4.5, 0, 4.5]) {
      sc.add(cyl(0.015, 0.015, 1.6, '#3a2a22', x, 5.2, -2.6, { seg: 6, cast: false }));
      sc.add(cyl(0.18, 0.55, 0.42, '#7a4b31', x, 4.8, -2.6, { seg: 16, cast: false }));
      sc.add(sph(0.16, glow('#fff1c4', '#ffc864', 0.8, 2.2), x, 4.78, -2.6, { cast: false }));
    }
  },
  winerack(sc) {
    for (const sx of [-1, 1]) {
      const x = sx * SIDE, g = group(x, 0, -3.6);
      g.add(box(0.36, 3.2, 2.6, '#6e4128', 0, 0, 0, { r: 0.04 }));
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        g.add(cyl(0.11, 0.11, 0.34, ['#5a1f2c', '#2f4a2a', '#5a1f2c', '#3a2a45'][(r + c) % 4], -sx * 0.06, 0.5 + r * 0.7, -0.9 + c * 0.6, { seg: 10, rz: Math.PI / 2 }));
      }
      sc.add(g);
    }
  },
  wheat(sc) {
    for (const x of [-7.4, -6.9, 6.9, 7.4]) {
      sc.add(cyl(0.03, 0.03, 1.6, '#c99a3a', x, 2.6, BACK + 0.2, { seg: 6, rz: (x > 0 ? -1 : 1) * 0.15 }));
      for (let k = 0; k < 4; k++) sc.add(cbox(0.1, 0.22, 0.1, '#e8bf52', x + (x > 0 ? -1 : 1) * 0.06 * k, 4.0 + k * 0.14, BACK + 0.2, { r: 0.04 }));
    }
    sc.add(torus(0.7, 0.08, '#d9a441', 0, 4.8, BACK + 0.1, { cast: false }));
  },
  sacks(sc) {
    for (const [x, z, s] of [[-7.6, 4.5, 1], [-6.9, 4.9, 0.85], [7.5, 4.6, 1]]) {
      sc.add(cbox(0.9 * s, 1.0 * s, 0.7 * s, '#f1e2c0', x, 0.5 * s, z, { r: 0.25 }), cbox(0.4 * s, 0.14, 0.3 * s, '#c88a2e', x, 1.02 * s, z, { r: 0.05 }));
    }
  },
  tiles(sc, st) {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 18; c++) {
      if ((r + c) % 2) continue;
      sc.add(cbox(0.92, 0.42, 0.04, st.trim, -8.5 + c + 0.5, 1.75 + r * 0.45, BACK + 0.04, { r: 0.02, cast: false }));
    }
  },
  plates(sc, st) {
    for (let i = 0; i < 5; i++) {
      const x = -4 + i * 2;
      sc.add(cyl(0.42, 0.42, 0.06, '#ffffff', x, 4.6, BACK + 0.08, { seg: 20, rx: Math.PI / 2, cast: false }));
      sc.add(torus(0.3, 0.035, st.trim, x, 4.6, BACK + 0.13, { cast: false }));
      sc.add(cyl(0.12, 0.12, 0.02, st.trim, x, 4.6, BACK + 0.12, { seg: 12, rx: Math.PI / 2, cast: false }));
    }
  },
  buoy(sc) {
    for (const x of [-6.5, 6.5]) {
      sc.add(torus(0.6, 0.18, '#ffffff', x, 4.4, BACK + 0.2, { cast: false }));
      for (let k = 0; k < 4; k++) sc.add(cbox(0.36, 0.38, 0.38, '#e9574f', x + Math.cos(k * Math.PI / 2) * 0.6, 4.4 + Math.sin(k * Math.PI / 2) * 0.6, BACK + 0.2, { r: 0.06, rz: k * Math.PI / 2, cast: false }));
    }
    const helm = group(0, 4.6, BACK + 0.15);
    helm.add(torus(0.55, 0.06, '#8a5a3c'));
    for (let k = 0; k < 8; k++) helm.add(cbox(0.06, 1.5, 0.06, '#8a5a3c', 0, 0, 0, { r: 0.02, rz: k * Math.PI / 8 }));
    sc.add(helm);
  },
  rope(sc) {
    for (const sx of [-1, 1]) for (let k = 0; k < 7; k++) sc.add(sph(0.12, '#d9b98a', sx * SIDE, 1.6 + Math.sin(k * 0.9) * 0.15, -6 + k * 1.6, { cast: false }));
    for (const [x, z] of [[-7.7, 4.6], [7.7, 4.6]]) sc.add(cyl(0.45, 0.5, 0.3, '#c9a370', x, 0, z, { seg: 18 }), torus(0.32, 0.08, '#d9b98a', x, 0.34, z, { rx: Math.PI / 2 }));
  },
  bricks(sc) {
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      if ((r * 3 + c) % 4) continue;
      sc.add(cbox(0.9, 0.34, 0.05, '#b5543f', -8 + c * 2 + (r % 2), 1.8 + r * 0.5, BACK + 0.05, { r: 0.03, cast: false }));
    }
  },
  hood(sc) {
    const g = group(0, 0, -6.4);
    g.add(cbox(5, 0.5, 1.6, '#6b6f77', 0, 5.0, 0, { r: 0.08 }), cbox(1.4, 1.6, 1, '#6b6f77', 0, 6.0, -0.2, { r: 0.08 }), cbox(5.1, 0.1, 1.7, '#c9ccd2', 0, 4.72, 0, { r: 0.04 }));
    sc.add(g);
  },
  lantern(sc, st) {
    for (const x of [-7, -3.5, 3.5, 7]) {
      sc.add(cyl(0.015, 0.015, 0.9, '#3a2a22', x, 5.4, -1, { seg: 6, cast: false }));
      sc.add(cbox(0.42, 0.56, 0.42, glow('#ffcf7a', '#ff8a3d', 0.7, 2.0), x, 5.1, -1, { r: 0.18, cast: false }));
      sc.add(cbox(0.46, 0.08, 0.46, st.trim, x, 5.42, -1, { r: 0.03, cast: false }), cbox(0.46, 0.08, 0.46, st.trim, x, 4.8, -1, { r: 0.03, cast: false }));
    }
  },
  gears(sc) {
    for (const [x, y, r, c] of [[-6.4, 4.2, 0.9, '#5fd3c8'], [-5.1, 5.2, 0.55, '#ffd76a'], [6.2, 4.4, 1.0, '#b18cff'], [4.9, 5.4, 0.5, '#5fd3c8']]) {
      const g = group(x, y, BACK + 0.12);
      g.add(torus(r, r * 0.16, c));
      for (let k = 0; k < 8; k++) g.add(cbox(r * 0.28, r * 0.28, 0.12, c, Math.cos(k * Math.PI / 4) * r * 1.1, Math.sin(k * Math.PI / 4) * r * 1.1, 0, { r: 0.03, rz: k * Math.PI / 4, cast: false }));
      g.userData.spin = (k) => (g.rotation.z = k * (r > 0.7 ? 0.4 : -0.7));
      sc.add(g);
      (sc.userData.bistroSpin ||= []).push(g);
    }
  },
  stars(sc) {
    for (let i = 0; i < 14; i++) {
      const x = -7.5 + ((i * 37) % 15), y = 3.2 + ((i * 13) % 7) * 0.4;
      sc.add(cbox(0.18, 0.18, 0.05, glow('#fff3a8', '#ffd24f', 0.8, 2.2), x, y, BACK + 0.06, { r: 0.04, rz: Math.PI / 4, cast: false }));
    }
  },
  flowers(sc) {
    for (const [x, z] of [[-7.6, 4.4], [-6.8, 5.0], [7.6, 4.4], [6.8, 5.0], [-8.2, -2], [8.2, -2]]) {
      sc.add(cyl(0.32, 0.26, 0.5, '#d9a678', x, 0, z, { seg: 12 }), sph(0.42, '#6fbf6a', x, 0.75, z));
      for (let k = 0; k < 4; k++) sc.add(sph(0.1, ['#ff9fbd', '#ffd76a', '#ffffff', '#b18cff'][k], x + Math.cos(k * 1.6) * 0.3, 0.95 + (k % 2) * 0.12, z + Math.sin(k * 1.6) * 0.3));
    }
  },
  trellis(sc) {
    for (let k = 0; k < 7; k++) {
      sc.add(cbox(0.08, 3.6, 0.08, '#c99a6a', -6 + k * 2, 3.6, BACK + 0.14, { r: 0.02, cast: false }));
      for (let j = 0; j < 4; j++) sc.add(sph(0.2, '#7cc58a', -6 + k * 2 + (j % 2 ? 0.25 : -0.25), 2.4 + j * 0.8, BACK + 0.2, { cast: false }));
    }
    sc.add(cbox(13, 0.08, 0.08, '#c99a6a', 0, 5.3, BACK + 0.14, { r: 0.02, cast: false }));
  },
  chandelier(sc) {
    const g = group(0, 5.6, -2.2);
    g.add(cyl(0.02, 0.02, 1.2, '#c99a2e', 0, 0, 0, { seg: 6, cast: false }), torus(1.0, 0.06, '#d9ad3c', 0, -0.1, 0, { rx: Math.PI / 2, cast: false }));
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      g.add(sph(0.12, glow('#fff6d6', '#ffd27a', 0.9, 2.4), Math.cos(a), 0.05, Math.sin(a), { cast: false }));
      g.add(cbox(0.06, 0.24, 0.06, '#cfe8ff', Math.cos(a), -0.3, Math.sin(a), { r: 0.02, cast: false }));
    }
    sc.add(g);
  },
  carpet(sc) {
    sc.add(cbox(3, 0.03, 6, '#9b2c3a', 0, 0.02, 3.6, { r: 0.02, cast: false }), cbox(2.6, 0.035, 5.6, '#b8404c', 0, 0.025, 3.6, { r: 0.02, cast: false }));
  },
  banner(sc) {
    for (const x of [-6.2, 6.2]) {
      sc.add(cbox(1.3, 2.6, 0.05, '#9b2c3a', x, 4.2, BACK + 0.06, { r: 0.04, cast: false }), cbox(1.4, 0.12, 0.08, '#c99a2e', x, 5.55, BACK + 0.08, { r: 0.03, cast: false }));
      sc.add(cbox(0.5, 0.5, 0.06, '#e8c25a', x, 4.4, BACK + 0.09, { r: 0.05, rz: Math.PI / 4, cast: false }));
    }
  },
};

export function buildBistroDecor(sc, style) {
  for (const id of style.deco || []) DECO[id]?.(sc, style);
}

// —— 3D 拾取热盒与微缩舞台手作细节精修 ——
const HIT_MAT = mat('#ffffff', { transparent: true, opacity: 0, depthWrite: false });
HIT_MAT.colorWrite = false;
const BRASS_MAT = mat('#d8a648', { metal: 0.45, rough: 0.35 });
const WOOD_TRIM_MAT = mat('#9a6b48', { rough: 0.72 });
const LINEN_MAT = mat('#fffaf2', { rough: 0.85 });

function makeHitBox(w, hgt, d, x = 0, y = 0, z = 0) {
  const hit = cbox(w, hgt, d, '#ffffff', x, y, z, { cast: false, receive: false });
  hit.material = HIT_MAT;
  return hit;
}

export function tagBistroPick(bistro, obj, pick, hitSpec = null) {
  if (!obj) return null;
  if (hitSpec) obj.add(makeHitBox(...hitSpec));
  obj.userData = { ...(obj.userData || {}), pick };
  (bistro.stationPicks ||= []).push(obj);
  return obj;
}

// 在升级版小舞台（buildShopStage）上精修食材箱吧台、切配台、双灶与传菜口手作细节；
// 只挂载在父级柜体组且全部 cast:false，不改变各工位拾取包围盒与镜头框定边界。
export function enhanceBistroStageCraft(bistro) {
  if (!bistro) return;
  const crateRoot = bistro.crateRoot;
  if (crateRoot?.add) {
    crateRoot.add(
      cbox(1.42, 0.07, 6.22, WOOD_TRIM_MAT, 0, 0.035, 0, { r: 0.03, cast: false }),
      cbox(0.06, 0.14, 6.18, BRASS_MAT, 0.68, 0.52, 0, { r: 0.02, cast: false }),
      cbox(0.06, 0.14, 6.18, BRASS_MAT, -0.68, 0.52, 0, { r: 0.02, cast: false }),
    );
  }
  const chopCounter = bistro.boardNodes?.[0]?.parent;
  if (chopCounter?.add) {
    for (const sx of [-0.88, 0.88]) {
      chopCounter.add(
        cbox(1.36, 0.68, 0.04, WOOD_TRIM_MAT, sx, 0.5, 0.76, { r: 0.03, cast: false }),
        cbox(1.2, 0.52, 0.045, LINEN_MAT, sx, 0.5, 0.77, { r: 0.02, cast: false }),
        sph(0.04, BRASS_MAT, sx * 0.25, 0.54, 0.81, { cast: false }),
      );
    }
    chopCounter.add(
      cbox(0.68, 0.035, 0.06, BRASS_MAT, -1.12, 0.92, 0.82, { r: 0.015, cast: false }),
      cbox(0.36, 0.34, 0.04, LINEN_MAT, -1.12, 0.74, 0.84, { r: 0.02, cast: false }),
      cbox(0.36, 0.045, 0.045, '#ffb3cb', -1.12, 0.64, 0.845, { r: 0.01, cast: false }),
      cyl(0.065, 0.08, 0.24, '#d9a938', 0.42, 1.1, -0.46, { seg: 10, cast: false }),
      cyl(0.03, 0.03, 0.06, WOOD_TRIM_MAT, 0.42, 1.34, -0.46, { seg: 8, cast: false }),
    );
  }
  const stoveCounter = bistro.stoveNodes?.[0]?.parent;
  if (stoveCounter?.add) {
    stoveCounter.add(
      cbox(3.62, 0.04, 0.06, BRASS_MAT, 0, 0.94, 0.84, { r: 0.02, cast: false }),
      cbox(1.48, 0.54, 0.04, '#5a626e', -0.95, 0.44, 0.76, { r: 0.03, cast: false }),
      cbox(1.48, 0.54, 0.04, '#5a626e', 0.95, 0.44, 0.76, { r: 0.03, cast: false }),
      cbox(1.16, 0.28, 0.045, glow('#ffe2a8', '#ff9a3c', 0.35, 0.9), -0.95, 0.44, 0.77, { r: 0.02, cast: false }),
      cbox(1.16, 0.28, 0.045, glow('#ffe2a8', '#ff9a3c', 0.35, 0.9), 0.95, 0.44, 0.77, { r: 0.02, cast: false }),
      cbox(0.34, 0.03, 0.04, BRASS_MAT, 1.62, 1.35, -0.22, { r: 0.01, rz: 0.35, cast: false }),
    );
    for (const dx of [-1.25, -0.65, 0.65, 1.25]) {
      stoveCounter.add(
        cyl(0.055, 0.055, 0.05, BRASS_MAT, dx, 0.84, 0.77, { seg: 10, rx: Math.PI / 2, cast: false }),
        sph(0.022, glow('#ffdf8e', '#ff6b3d', 0.75, 1.6), dx, 0.92, 0.77, { cast: false }),
      );
    }
  }
  const passCounter = bistro.plateNode?.parent;
  if (passCounter?.add) {
    passCounter.add(
      cbox(0.045, 0.72, 4.24, WOOD_TRIM_MAT, -0.81, 0.52, 0, { r: 0.03, cast: false }),
      cbox(0.24, 0.18, 0.28, WOOD_TRIM_MAT, -0.46, 1.22, -2.1, { r: 0.03, cast: false }),
      cbox(0.18, 0.2, 0.2, LINEN_MAT, -0.46, 1.28, -2.1, { r: 0.02, cast: false }),
      cbox(0.62, 0.04, 0.46, WOOD_TRIM_MAT, -0.22, 1.16, 2.04, { r: 0.02, cast: false }),
      cyl(0.06, 0.07, 0.2, '#7fd6b8', 0.36, 1.15, 1.98, { seg: 10, cast: false }),
      torus(0.13, 0.02, BRASS_MAT, 0.45, 2.22, -1.45, { rx: Math.PI / 2, cast: false }),
      torus(0.13, 0.02, BRASS_MAT, 0.45, 2.22, -0.65, { rx: Math.PI / 2, cast: false }),
    );
  }
}

// —— 镜头框定与工位屏幕投影 ——
const PITCHES = [0.66, 0.72, 0.78];

function bistroFramePoints(bistro) {
  const fixed = (bistro.stationPicks || []).filter((o) => o.visible !== false && !['partner', 'customer'].includes(o.userData?.pick?.kind));
  const [bx0, bx1, bz0, bz1] = bistro.map?.bounds || [-5.2, 4.8, -3.6, 2.2];
  const b = worldBounds(fixed) || { min: [bx0, 0.05, bz0], max: [bx1, 1.95, bz1] };
  const x0 = Math.min(b.min[0], bx0 - 0.3), x1 = Math.max(b.max[0], bx1 + 0.3);
  const z0 = Math.min(b.min[2], bz0 - 0.25), z1 = Math.max(b.max[2], bz1 + 0.4);
  const top = Math.min(2.05, Math.max(1.75, b.max[1]));
  return [
    [x0, 0.05, z0], [x1, 0.05, z0], [x0, top, z0], [x1, top, z0],
    [x0, 0.05, z1], [x1, 0.05, z1], [x0, 1.22, z1], [x1, 1.22, z1],
  ];
}

export function fitBistroCamera(bistro) {
  if (!bistro?.camera) return;
  const W = app.width || globalThis.innerWidth || 0, H = app.height || globalThis.innerHeight || 0;
  if (!W || !H) return;
  const topBar = bistro.hudEl?.querySelector?.('.gtop')?.getBoundingClientRect?.().bottom || 52;
  const orders = bistro.orderBar?.getBoundingClientRect?.();
  const column = !!orders && getComputedStyle(bistro.orderBar).flexDirection === 'column';
  const dockTop = bistro.controls?.querySelector?.('.bistro-dock')?.getBoundingClientRect?.().top || 0;
  const momoRect = bistro.momoSkillBtn?.getBoundingClientRect?.();
  const rightPad = momoRect?.width > 8 ? Math.min(W * 0.075, W - momoRect.left + 4) : 14;
  const points = bistroFramePoints(bistro);
  const area = {
    top: orders && !column ? Math.max(topBar + 6, orders.bottom + 6) : topBar + 6,
    left: column ? Math.min(W * 0.24, orders.right + 8) : 12,
    right: Math.max(12, rightPad),
    bottom: dockTop ? H - dockTop + 6 : 38,
  };
  let best = PITCHES[0], bestDist = Infinity;
  for (const pitch of PITCHES) {
    const d = fitStationCamera(bistro, points, { ...area, pitch });
    if (d < bestDist - 0.01) { bestDist = d; best = pitch; }
  }
  fitStationCamera(bistro, points, { ...area, pitch: best });
}

export function bistroStationNode(bistro, kind, index = 0) {
  if (kind === 'crate') return bistro.crateNodes?.[index] || bistro.crateNodes?.find((n) => n.userData?.pick?.id === index);
  if (kind === 'board') return bistro.boardNodes?.[Math.max(0, index)];
  if (kind === 'stove') return bistro.stoveNodes?.[Math.max(0, index)];
  if (kind === 'plate') return bistro.plateNode || bistro.plateHolders;
  if (kind === 'sink') return bistro.sinkNode || bistro.turboSinkRig;
  if (kind === 'partner') return bistro.partnerCh?.root;
  if (kind === 'customer') return bistro.customerNodes?.[index];
  return null;
}

export function bistroStationScreenPoint(bistro, kind, index = 0) {
  return objectScreenPoint(bistro, bistroStationNode(bistro, kind, index), 0.15);
}
