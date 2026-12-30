// 料理屋场景摆件（2026-10-29）：既是关卡地图里的装饰格（挡路、按关卡风格挑），也是家园里可摆放的家具（furniture-sets.js 的 kitchen 套装）。
// 一格 = 1 单位，以原点为中心、从地面往上搭；正面朝 +z。灯类的发光部分用 glow，家园里关灯会自动变暗。
import { cbox, box, cyl, frustum, sph, torus, group, glow, textPlane } from '../core/kit.js';
import { flower, heart, leaf, ns } from './furniture-parts.js';

const lamp = (c = '#fff1c4', e = '#ffd388') => glow(c, e, 0.6, 2.2);

export const KITCHEN_PROP_BUILD = {
  kc_spice_rack() {
    const g = group(); g.add(box(0.8, 1.4, 0.05, '#cfa27c', 0, 0, -0.25, { r: 0.02 }), box(0.88, 0.07, 0.4, '#e6b488', 0, 1.38, -0.08, { r: 0.03 }), box(0.84, 0.1, 0.38, '#e6b488', 0, 0, -0.08, { r: 0.03 }));
    for (const x of [-0.39, 0.39]) g.add(box(0.06, 1.36, 0.36, '#e6b488', x, 0.04, -0.09, { r: 0.022 }));
    for (let r = 0; r < 3; r++) {
      const y = 0.1 + r * 0.44;
      if (r) g.add(box(0.74, 0.045, 0.32, '#d7a981', 0, y - 0.045, -0.09, { r: 0.015 }));
      g.add(cbox(0.74, 0.03, 0.025, '#d7a981', 0, y + 0.1, 0.06, { r: 0.01 }));
      ['#ea7f75', '#ffdf8c', '#a9dd98', '#bea4fb'].forEach((c, i) => { const x = -0.27 + i * 0.18; g.add(cyl(0.062, 0.062, 0.16, c, x, y, -0.06), cyl(0.05, 0.062, 0.03, '#fffdf8', x, y + 0.16, -0.06), cyl(0.05, 0.05, 0.05, '#d9aa7c', x, y + 0.19, -0.06), cbox(0.07, 0.07, 0.012, '#fffdf8', x, y + 0.08, 0.002, { r: 0.004, ...ns })); });
    }
    return g;
  },
  kc_bunting_post() {
    const g = group(); g.add(cyl(0.05, 0.06, 1.8, '#ffffff', 0, 0, 0, { seg: 8 }), box(0.36, 0.08, 0.36, '#ea7f75', 0, 0, 0, { r: 0.03 }));
    ['#ea7f75', '#ffffff', '#ffdf8c', '#8fdaf9'].forEach((c, i) => g.add(cbox(0.22, 0.26, 0.03, c, 0.14, 1.65 - i * 0.28, 0, { r: 0.02, rz: 0.2 })));
    return g;
  },
  kc_neon_sign() {
    const g = group(); g.add(box(0.12, 1.1, 0.12, '#6f8995', 0, 0, 0, { r: 0.03 }));
    g.add(cbox(0.86, 0.5, 0.1, '#58756f', 0, 1.35, 0, { r: 0.06 }), cbox(0.7, 0.08, 0.12, lamp('#ffb2cf', '#f981ac'), 0, 1.45, 0.02, { r: 0.03 }), cbox(0.5, 0.08, 0.12, lamp('#a8fae6', '#7ae8c3'), 0, 1.27, 0.02, { r: 0.03 }));
    return g;
  },
  kc_diner_stool() {
    const g = group(); g.add(cyl(0.22, 0.26, 0.06, '#d1dbe0', 0, 0, 0, { seg: 14 }), cyl(0.04, 0.04, 0.62, '#d1dbe0', 0, 0.06, 0, { seg: 8 }));
    g.add(cyl(0.28, 0.28, 0.14, '#69c4a2', 0, 0.66, 0, { seg: 16 }), torus(0.18, 0.02, '#d1dbe0', 0, 0.3, 0, { rx: Math.PI / 2 }));
    return g;
  },
  kc_wine_barrel() {
    const g = group();
    // 桶身中间鼓、两头收，铁箍跟着桶形走
    g.add(cyl(0.345, 0.29, 0.46, '#c69a78', 0, 0, 0), cyl(0.29, 0.345, 0.44, '#c69a78', 0, 0.46, 0), cyl(0.25, 0.25, 0.02, '#dcb48f', 0, 0.895, 0));
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; for (const s of [-1, 1]) { const stave = group(Math.sin(a) * 0.32, 0.46 + s * 0.22, Math.cos(a) * 0.32); stave.rotation.y = a; stave.add(cbox(0.014, 0.4, 0.01, '#a87f62', 0, 0, 0, { r: 0.004, rx: -s * 0.124, ...ns })); g.add(stave); } }
    for (const [y, r] of [[0.12, 0.305], [0.33, 0.333], [0.59, 0.333], [0.8, 0.305]]) g.add(torus(r, 0.02, '#8b7a88', 0, y, 0, { rx: Math.PI / 2 }));
    g.add(
      cyl(0.045, 0.05, 0.13, '#e0bd6b', 0, 0.2, 0.36, { rx: Math.PI / 2 }),
      cyl(0.016, 0.02, 0.052, '#c69445', 0, 0.294, 0.394, { seg: 6 }),
      cbox(0.13, 0.03, 0.03, '#e0bd6b', 0, 0.35, 0.4, { r: 0.012 }),
      cyl(0.05, 0.06, 0.05, '#d9aa7c', 0.06, 0.905, 0.04),
    );
    for (let i = 0; i < 6; i++) g.add(sph(0.042, i % 2 ? '#b9a4f2' : '#a58fe0', -0.1 + (i % 3) * 0.055, 0.945 + (i > 3 ? 0.05 : 0), -0.05 + Math.floor(i / 3) * 0.06));
    g.add(leaf(0.13, 0.1, '#92d19d', -0.05, 0.96, -0.065, 2.6, 0.3));
    return g;
  },
  kc_pendant_post() {
    const g = group(); g.add(box(0.3, 0.08, 0.3, '#766674', 0, 0, 0, { r: 0.03 }), cyl(0.04, 0.04, 1.6, '#766674', 0, 0, 0, { seg: 6 }), cbox(0.5, 0.05, 0.05, '#766674', 0.2, 1.6, 0, { r: 0.01 }));
    g.add(cyl(0.012, 0.012, 0.14, '#766674', 0.4, 1.48, 0, { seg: 6 }), cyl(0.08, 0.24, 0.2, '#b28568', 0.4, 1.3, 0, { seg: 12 }), sph(0.09, lamp(), 0.4, 1.28, 0));
    return g;
  },
  kc_wheat_sack() {
    const g = group(), body = sph(0.36, '#f6e7c5', 0, 0.367, 0); body.scale.set(0.95, 1.02, 0.78);
    g.add(body, cbox(0.6, 0.26, 0.48, '#f6e7c5', 0, 0.13, 0, { r: 0.12 }), cyl(0.19, 0.12, 0.13, '#f9eed4', 0, 0.68, 0), torus(0.125, 0.028, '#d3a05c', 0, 0.68, 0, { rx: Math.PI / 2 }));
    g.add(cbox(0.24, 0.2, 0.02, '#ffd9b0', 0, 0.36, 0.275, { r: 0.02, rx: -0.04 }), heart(0.1, '#ea7f75', 0, 0.36, 0.292));
    // 袋口插着一把饱满的麦穗
    for (let k = 0; k < 5; k++) {
      const ear = group(-0.1 + k * 0.05, 0.76, (k % 2 - 0.5) * 0.06); ear.rotation.z = (2 - k) * 0.2;
      ear.add(cyl(0.01, 0.01, 0.22, '#d8b75f', 0, 0, 0, ns));
      for (let j = 0; j < 4; j++) for (const s of [-1, 1]) { const grain = sph(0.026, '#eccb79', s * 0.022, 0.18 + j * 0.04, 0, ns); grain.scale.y = 1.4; ear.add(grain); }
      g.add(ear);
    }
    return g;
  },
  kc_hay_bale() {
    const g = group();
    for (let i = 0; i < 3; i++) g.add(cbox(0.3, 0.55, 0.6, i % 2 ? '#f1d992' : '#edd085', (i - 1) * 0.285, 0.28, 0, { r: 0.07 }));
    for (const x of [-0.143, 0.143]) g.add(cbox(0.035, 0.57, 0.62, '#c98f5e', x, 0.28, 0, { r: 0.016 }), sph(0.04, '#c98f5e', x, 0.36, 0.31));
    // 露在外面的草梗
    for (let i = 0; i < 16; i++) { const top = i > 9, x = -0.36 + (i * 0.23) % 0.74; g.add(cbox(0.15, 0.016, 0.016, i % 2 ? '#fbe7a9' : '#dcb964', x, top ? 0.558 : 0.1 + (i * 0.17) % 0.38, top ? -0.2 + (i % 5) * 0.1 : 0.302, { r: 0.006, rz: top ? 0 : i * 0.9, ry: top ? i : 0, ...ns })); }
    for (const [x, y, r] of [[-0.44, 0.2, 0.3], [0.45, 0.32, 2.7], [0.44, 0.12, 3.4]]) g.add(cbox(0.13, 0.016, 0.016, '#fbe7a9', x, y, 0.1, { r: 0.006, rz: r, ...ns }));
    return g;
  },
  kc_plate_shelf() {
    const g = group();
    g.add(box(0.8, 1.44, 0.04, '#dbe7f5', 0, 0.04, -0.2, { r: 0.015 }), box(0.88, 0.08, 0.36, '#ffffff', 0, 0, -0.06, { r: 0.03 }), box(0.9, 0.08, 0.38, '#ffffff', 0, 1.46, -0.06, { r: 0.03 }));
    for (const x of [-0.4, 0.4]) g.add(box(0.06, 1.42, 0.32, '#ffffff', x, 0.05, -0.07, { r: 0.022 }));
    // 盘沿落在层板上，向后斜靠背板。
    const radius = 0.155, tilt = 0.16, seat = radius * Math.cos(tilt);
    for (let r = 0; r < 3; r++) {
      const y = 0.08 + r * 0.46;
      if (r) g.add(box(0.76, 0.04, 0.3, '#ffffff', 0, y - 0.04, -0.07, { r: 0.014 }));
      g.add(cbox(0.75, 0.022, 0.022, '#e0bd6b', 0, y + 0.09, 0.05, { r: 0.008 }));
      for (let c = 0; c < 2; c++) {
        const plate = group(-0.18 + c * 0.36, y + seat, -0.145);
        plate.rotation.x = -tilt;
        plate.add(cyl(radius, radius, 0.024, '#ffffff', 0, -0.012, 0, { rx: Math.PI / 2 }), torus(0.125, 0.013, '#6690d3', 0, 0, 0.014, ns));
        const mark = flower(0.075, (r + c) % 2 ? '#6690d3' : '#92bdf0', '#ffffff', 0, 0, 0.016); mark.rotation.x = Math.PI / 2; plate.add(mark); g.add(plate);
      }
    }
    return g;
  },
  kc_blue_vase() {
    const g = group(); g.add(cyl(0.2, 0.26, 0.6, '#ffffff', 0, 0, 0, { seg: 14 }), torus(0.22, 0.03, '#6690d3', 0, 0.3, 0, { rx: Math.PI / 2 }), cyl(0.1, 0.14, 0.2, '#ffffff', 0, 0.6, 0, { seg: 12 }));
    for (const [x, c] of [[-0.08, '#6690d3'], [0.08, '#92d0fd']]) g.add(cyl(0.012, 0.012, 0.22, '#7aae77', x, 0.72, 0, { seg: 6 }), sph(0.1, c, x, 0.95, 0));
    return g;
  },
  kc_buoy_post() {
    const g = group(); g.add(cyl(0.12, 0.14, 1.4, '#b79775', 0, 0, 0, { seg: 10 }));
    g.add(torus(0.3, 0.1, '#ffffff', 0, 1.0, 0.13));
    for (let k = 0; k < 4; k++) g.add(cbox(0.18, 0.2, 0.2, '#ea7f75', Math.cos(k * Math.PI / 2) * 0.3, 1.0 + Math.sin(k * Math.PI / 2) * 0.3, 0.13, { r: 0.04, rz: k * Math.PI / 2 }));
    return g;
  },
  kc_rope_barrel() {
    const g = group(); g.add(cyl(0.34, 0.36, 0.7, '#d9b27f', 0, 0, 0, { seg: 14 }));
    for (let k = 0; k < 3; k++) g.add(torus(0.22 - k * 0.04, 0.05, '#e5c595', 0, 0.74 + k * 0.08, 0, { rx: Math.PI / 2 }));
    return g;
  },
  kc_brick_oven() {
    const g = group();
    g.add(box(0.92, 0.12, 0.76, '#cdbfb8', 0, 0, 0, { r: 0.04 }), box(0.84, 0.34, 0.68, '#d9977a', 0, 0.1, 0, { r: 0.05 }), box(0.92, 0.07, 0.78, '#f0e2d6', 0, 0.42, 0, { r: 0.03 }));
    const dome = sph(0.42, '#d9977a', 0, 0.48, 0); dome.scale.set(1, 1.02, 0.86); g.add(dome);
    // 炉口一圈浅砖，里面透着火光
    g.add(cbox(0.36, 0.2, 0.05, lamp('#ffd897', '#fa8f68'), 0, 0.6, 0.355, { r: 0.05 }), cyl(0.15, 0.15, 0.05, lamp('#ffd897', '#fa8f68'), 0, 0.655, 0.355, { rx: Math.PI / 2 }));
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.5; g.add(cbox(0.1, 0.085, 0.1, i % 2 ? '#f6e3d4' : '#ecc9b2', Math.sin(a) * 0.22, 0.66 + Math.cos(a) * 0.2, 0.36, { r: 0.025, rz: -a })); }
    for (const x of [-0.22, 0.22]) g.add(cbox(0.08, 0.17, 0.1, '#f6e3d4', x, 0.57, 0.36, { r: 0.025 }));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) g.add(cbox(0.17, 0.12, 0.03, (i + r) % 2 ? '#e4a88c' : '#cc8a6e', -0.3 + i * 0.2 + r * 0.04 - 0.02, 0.2 + r * 0.14, 0.34, { r: 0.02, ...ns }));
    g.add(cyl(0.085, 0.1, 0.4, '#c98268', 0.17, 0.78, -0.14), cyl(0.12, 0.12, 0.06, '#f0e2d6', 0.17, 1.17, -0.14), cyl(0.06, 0.06, 0.02, '#6d5767', 0.17, 1.222, -0.14, ns));
    g.add(cyl(0.013, 0.013, 0.9, '#d9aa7c', -0.485, 0, 0.2, { rz: 0.03 }), cbox(0.16, 0.2, 0.02, '#d9aa7c', -0.498, 0.95, 0.2, { r: 0.03, rz: 0.03 }));
    return g;
  },
  kc_lantern_post() {
    const g = group(); g.add(box(0.3, 0.08, 0.3, '#766674', 0, 0, 0, { r: 0.03 }), cyl(0.04, 0.04, 1.3, '#766674', 0, 0, 0, { seg: 6 }));
    g.add(cbox(0.3, 0.4, 0.3, lamp('#ffd897', '#fda470'), 0, 1.5, 0, { r: 0.12 }), cbox(0.34, 0.06, 0.34, '#c07e63', 0, 1.72, 0, { r: 0.02 }), cbox(0.34, 0.06, 0.34, '#c07e63', 0, 1.28, 0, { r: 0.02 }));
    return g;
  },
  kc_gear_lamp() {
    const g = group(); g.add(box(0.36, 0.08, 0.36, '#736f9b', 0, 0, 0, { r: 0.03 }), cyl(0.04, 0.04, 1.1, '#d2d5e1', 0, 0, 0, { seg: 8 }));
    const gear = group(0, 1.3, 0); gear.add(torus(0.26, 0.05, '#7bddd3'));
    for (let k = 0; k < 8; k++) gear.add(cbox(0.08, 0.08, 0.06, '#7bddd3', Math.cos(k * Math.PI / 4) * 0.3, Math.sin(k * Math.PI / 4) * 0.3, 0, { r: 0.02, rz: k * Math.PI / 4 }));
    gear.add(sph(0.12, lamp('#f1ecff', '#bea4fb')));
    g.add(gear); g.userData.tick = (t) => (gear.rotation.z = t * 0.6);
    return g;
  },
  kc_star_crate() {
    const g = group();
    g.add(cbox(0.66, 0.42, 0.56, '#b89bdf', 0, 0.23, 0, { r: 0.04 }));
    // 横木板、金属包角和半开的箱盖
    for (let i = 0; i < 3; i++) g.add(cbox(0.7, 0.13, 0.6, i % 2 ? '#d0b9ec' : '#c4aae5', 0, 0.09 + i * 0.145, 0, { r: 0.03 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.06, 0.4]) g.add(cbox(0.1, 0.1, 0.1, '#e7c676', sx * 0.32, y, sz * 0.27, { r: 0.03 }));
    const lid = group(0, 0.45, -0.28); lid.rotation.x = -1.05; lid.add(cbox(0.72, 0.07, 0.6, '#c4aae5', 0, 0.02, 0.3, { r: 0.03 }), cbox(0.56, 0.03, 0.44, '#d0b9ec', 0, -0.02, 0.3, { r: 0.012, ...ns })); g.add(lid);
    const candy = lamp('#fff3a8', '#fddb80');
    for (const [x, y, z, s] of [[-0.2, 0.5, 0.05, 1], [0.03, 0.54, 0.12, 1.15], [0.21, 0.49, 0, 0.9], [-0.05, 0.49, -0.12, 0.95]]) {
      const star = group(x, y, z); star.scale.setScalar(s); star.rotation.set(-0.5, x * 2, x * 3);
      for (let k = 0; k < 5; k++) { const ray = group(); ray.rotation.z = k / 5 * Math.PI * 2; ray.add(frustum(0.008, 0.055, 0.08, candy, 0, 0.012, 0, { sz: 0.6, ...ns })); star.add(ray); }
      g.add(star);
    }
    g.add(torus(0.075, 0.022, '#e0a86b', 0.17, 0.5, 0.15, { rx: 1.2 }), cbox(0.18, 0.18, 0.03, candy, 0, 0.235, 0.31, { r: 0.03, rz: Math.PI / 4 }), cbox(0.09, 0.09, 0.03, '#ffffff', 0, 0.235, 0.325, { r: 0.02, rz: Math.PI / 4, ...ns }));
    return g;
  },
  kc_flower_cart() {
    const g = group();
    g.add(box(0.86, 0.05, 0.54, '#e6cdb0', 0, 0.36, 0, { r: 0.02 }), box(0.76, 0.02, 0.44, '#9c7458', 0, 0.56, 0, ns));
    for (const z of [-0.26, 0.26]) for (let i = 0; i < 5; i++) g.add(cbox(0.155, 0.24, 0.04, i % 2 ? '#ffffff' : '#ffd9e4', -0.34 + i * 0.17, 0.5, z, { r: 0.018 }));
    for (const x of [-0.42, 0.42]) g.add(cbox(0.04, 0.24, 0.5, '#fae6cd', x, 0.5, 0, { r: 0.018 }));
    for (const z of [-0.3, 0.3]) {
      g.add(torus(0.2, 0.028, '#cfa27c', -0.16, 0.23, z), sph(0.045, '#e7c676', -0.16, 0.23, z));
      for (let k = 0; k < 4; k++) g.add(cbox(0.018, 0.38, 0.018, '#dcb48f', -0.16, 0.23, z, { r: 0.006, rz: k * Math.PI / 4, ...ns }));
      g.add(cbox(0.2, 0.035, 0.035, '#cfa27c', 0.5, 0.48, z * 0.8, { r: 0.014, rz: 0.24 }), cyl(0.02, 0.026, 0.37, '#cfa27c', 0.34, 0, z * 0.8));
    }
    g.add(cyl(0.02, 0.02, 0.6, '#cfa27c', -0.16, -0.07, 0, { rx: Math.PI / 2 }));
    ['#feb3c9', '#ffdf8c', '#ffffff', '#bea4fb', '#fea7bf', '#ffd0de', '#cfe6fb', '#ffc56e'].forEach((c, k) => {
      const x = -0.3 + (k % 4) * 0.2, z = k < 4 ? -0.11 : 0.12, h = k < 4 ? 0.3 : 0.2;
      g.add(cyl(0.013, 0.013, h, '#8ccf92', x, 0.56, z, ns), leaf(0.18, 0.08, k % 2 ? '#92d19d' : '#b3e6ab', x, 0.58, z, k * 1.7, 0.6));
      const bloom = flower(0.12, c, '#ffe9a8', x, 0.57 + h, z, 6); bloom.rotation.x = 0.55; g.add(bloom);
    });
    return g;
  },
  kc_trellis_pot() {
    const g = group(); g.add(cyl(0.3, 0.24, 0.42, '#e6b488', 0, 0, 0, { seg: 12 }));
    for (const x of [-0.18, 0.18]) g.add(cbox(0.04, 1.3, 0.04, '#d9aa7c', x, 1.05, 0, { r: 0.01 }));
    for (let k = 0; k < 6; k++) g.add(sph(0.1, k % 2 ? '#92d19d' : '#feb3c9', (k % 2 ? 0.16 : -0.16), 0.6 + k * 0.18, 0.02));
    return g;
  },
  kc_chandelier_stand() {
    const g = group(); g.add(cyl(0.2, 0.26, 0.1, '#d3ad5f', 0, 0, 0, { seg: 14 }), cyl(0.04, 0.04, 1.3, '#d3ad5f', 0, 0.1, 0, { seg: 8 }));
    g.add(torus(0.32, 0.03, '#e0bd6b', 0, 1.4, 0, { rx: Math.PI / 2 }));
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.add(sph(0.07, lamp('#fff6d6', '#fedb97'), Math.cos(a) * 0.32, 1.5, Math.sin(a) * 0.32)); }
    return g;
  },
  kc_banner_post() {
    const g = group(); g.add(cyl(0.04, 0.05, 1.8, '#d3ad5f', 0, 0, 0, { seg: 8 }), sph(0.07, '#ecce7d', 0, 1.84, 0));
    g.add(cbox(0.5, 0.9, 0.03, '#be6569', 0.27, 1.35, 0, { r: 0.02 }), cbox(0.2, 0.2, 0.04, '#ecce7d', 0.27, 1.38, 0.01, { r: 0.03, rz: Math.PI / 4 }));
    return g;
  },
};
export const KITCHEN_PROP_IDS = Object.freeze(Object.keys(KITCHEN_PROP_BUILD));
