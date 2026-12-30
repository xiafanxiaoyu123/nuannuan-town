// 室内与特色家园家具构建器（从 props.js 拆分，由 house-furniture.js 聚合）
import { cbox, box, cyl, frustum, gable, sph, torus, group, mat, glow, mergeStatic } from '../core/kit.js';
import { legs, knob, flower, leaf, bouquet, heart, plate, ns, vaseBouquet } from './furniture-parts.js';
import { cropModel } from './items.js';

const WOOD = '#d2a67e', WOOD_D = '#b3855f', STONE = '#f1e9df', STONE_D = '#ddd2c5', WHITE = '#ffffff';
const LEAF = '#8fd694', LEAF_L = '#a9e3a0', LEAF_D = '#72c58a';
const WATER = mat('#9be0f0', { rough: 0.15, opacity: 0.85 });

export const HOUSE_FURNITURE_INDOOR_BUILD = {
  bed() {
    const g = group();
    legs(g, 0.8, 1.24, 0.16, WOOD, 0.07);
    g.add(box(1.84, 0.26, 2.72, '#fff6ea', 0, 0.13, 0, { r: 0.08 }));
    g.add(box(1.7, 0.28, 2.56, '#ffffff', 0, 0.38, 0.04, { r: 0.11 }));
    // 被面一垄一垄地鼓起来，床头那边翻折露出白里
    for (let i = 0; i < 4; i++) g.add(box(1.8, 0.22, 0.46, i % 2 ? '#ffbfd3' : '#ffb3cb', 0, 0.55, -0.02 + i * 0.41, { r: 0.09 }));
    g.add(box(1.82, 0.1, 0.32, '#ffffff', 0, 0.71, -0.3, { r: 0.045 }));
    for (let i = 0; i < 9; i++) g.add(sph(0.05, '#ffd0de', -0.84 + i * 0.21, 0.76, -0.14, ns));
    for (const sx of [-1, 1]) {
      g.add(cbox(0.7, 0.2, 0.46, '#ffffff', sx * 0.42, 0.76, -0.88, { r: 0.09 }));
      g.add(cbox(0.4, 0.15, 0.3, sx > 0 ? '#ffd0de' : '#d9ccf7', sx * 0.36, 0.88, -0.74, { r: 0.07, rx: -0.5 }));
    }
    // 床头软包分成三块，中间缀一颗爱心
    g.add(box(1.9, 1.14, 0.18, '#ff9fbd', 0, 0.1, -1.32, { r: 0.09 }));
    for (let i = -1; i <= 1; i++) g.add(cbox(0.56, 0.52, 0.12, '#ffc2d6', i * 0.57, 0.93, -1.22, { r: 0.055 }));
    g.add(heart(0.26, '#ffffff', 0, 0.96, -1.15));
    g.add(box(1.86, 0.5, 0.14, '#ff9fbd', 0, 0.1, 1.34, { r: 0.06 }));
    // 床幔只挂在床头两侧，不挡镜头也不挡睡觉的人
    for (const sx of [-1, 1]) {
      g.add(cyl(0.04, 0.05, 2.2, '#ffffff', sx * 0.92, 0, -1.3), sph(0.075, '#e7c676', sx * 0.92, 2.25, -1.3));
      g.add(frustum(0.36, 0.13, 0.86, '#fff0f4', sx * 0.78, 1.28, -1.2, { sz: 0.55 }), frustum(0.13, 0.3, 0.74, '#fff0f4', sx * 0.86, 0.54, -1.2, { sz: 0.55 }));
      g.add(torus(0.075, 0.022, '#ff9fbd', sx * 0.82, 1.28, -1.2, { rx: Math.PI / 2 }));
    }
    g.add(cbox(1.9, 0.07, 0.07, '#ffffff', 0, 2.16, -1.3, { r: 0.03 }));
    for (let i = 0; i < 5; i++) g.add(cbox(0.36, 0.16, 0.08, i % 2 ? '#ffd0de' : '#ffffff', -0.72 + i * 0.36, 2.06, -1.26, { r: 0.035 }));
    return g;
  },
  sofa() {
    const g = group();
    legs(g, 1.2, 0.3, 0.16, WOOD, 0.055);
    g.add(box(2.74, 0.3, 0.84, '#ffe2cf', 0, 0.14, 0, { r: 0.1 }));
    for (const x of [-0.76, 0, 0.76]) {
      g.add(box(0.75, 0.2, 0.68, '#fff1e2', x, 0.41, 0.07, { r: 0.08 }));
      g.add(cbox(0.75, 0.52, 0.2, '#fff1e2', x, 0.86, -0.24, { r: 0.09, rx: -0.1 }));
    }
    g.add(box(2.8, 0.94, 0.18, '#ffe2cf', 0, 0.22, -0.34, { r: 0.08 }));
    for (const sx of [-1, 1]) {
      g.add(box(0.28, 0.6, 0.88, '#ffe2cf', sx * 1.28, 0.14, 0, { r: 0.12 }));
      g.add(cyl(0.1, 0.1, 0.03, '#fff1e2', sx * 1.28, 0.62, 0.43, { rx: Math.PI / 2 }), knob(sx * 1.28, 0.62, 0.46, 0.026));
    }
    for (const [x, c, r] of [[-0.86, '#ffb3cb', 0.18], [0.9, '#b9a4f2', -0.16], [0.56, '#ffe9a8', 0.1]]) g.add(cbox(0.42, 0.4, 0.17, c, x, 0.82, -0.06, { r: 0.08, rx: -0.24, rz: r }));
    // 搭在扶手上的小毯子
    g.add(cbox(0.32, 0.035, 0.42, '#cfe6fb', 1.28, 0.755, 0.08, { r: 0.015 }), cbox(0.035, 0.34, 0.42, '#cfe6fb', 1.43, 0.59, 0.08, { r: 0.015 }));
    for (const z of [-0.06, 0.08, 0.22]) g.add(cbox(0.04, 0.33, 0.045, '#ffffff', 1.434, 0.59, z, { r: 0.015, ...ns }));
    return g;
  },
  coffee() {
    const g = group();
    legs(g, 0.66, 0.26, 0.43, '#d2a67e', 0.05);
    g.add(box(1.7, 0.09, 0.8, '#ffffff', 0, 0.43, 0, { r: 0.04 }), box(1.54, 0.05, 0.66, '#ffd0de', 0, 0.39, 0, { r: 0.02 }));
    g.add(box(1.36, 0.045, 0.54, '#e3c29f', 0, 0.16, 0, { r: 0.02 }));
    for (const [y, c, r] of [[0.205, '#9fe0c5', 0.1], [0.25, '#ffd76a', -0.12]]) g.add(cbox(0.4, 0.04, 0.28, c, 0.34, y + 0.02, 0, { r: 0.014, ry: r }));
    // 花瓶、茶杯和看到一半的书
    g.add(cyl(0.085, 0.06, 0.15, '#cfe6fb', -0.5, 0.52, -0.06), bouquet(-0.5, 0.62, -0.06, ['#ffb3cb', '#ffffff', '#ffd76a'], 0.9));
    g.add(cyl(0.14, 0.14, 0.02, '#ffffff', -0.08, 0.52, 0.1), cyl(0.075, 0.055, 0.1, '#ffd0de', -0.08, 0.54, 0.1), cyl(0.06, 0.06, 0.012, '#c98f62', -0.08, 0.63, 0.1, ns));
    g.add(torus(0.035, 0.012, '#ffd0de', 0.005, 0.59, 0.1, ns));
    for (const side of [-1, 1]) g.add(cbox(0.21, 0.03, 0.3, '#fffdf8', 0.42 + side * 0.1, 0.55, 0.04, { r: 0.012, rz: side * 0.12 }));
    g.add(cbox(0.44, 0.018, 0.32, '#b9a4f2', 0.42, 0.528, 0.04, { r: 0.008 }));
    return g;
  },
  bookshelf() {
    const g = group();
    const cols = ['#ff8fb1', '#8fd0f5', '#ffe27a', '#9fe0c5', '#b9a4f2', '#ffb38a'];
    g.add(box(1.8, 0.14, 0.5, '#c4966d', 0, 0, 0, { r: 0.04 }), box(1.9, 0.12, 0.56, '#dfb68f', 0, 2.5, 0, { r: 0.05 }));
    g.add(box(1.76, 2.4, 0.07, '#b98d66', 0, 0.12, -0.2, { r: 0.02 }));
    for (const x of [-0.86, 0.86]) g.add(box(0.1, 2.42, 0.48, '#d2a67e', x, 0.1, 0, { r: 0.035 }));
    for (let r = 0; r < 3; r++) {
      const y = 0.14 + r * 0.8;
      g.add(box(1.66, 0.07, 0.44, '#dfb68f', 0, y, 0.01, { r: 0.02 }));
      // 每层七本高矮不一的书，留一格放摆件
      for (let i = 0; i < 6; i++) {
        const h = 0.46 + ((i * 5 + r * 3) % 4) * 0.045, w = 0.13 + ((i + r) % 3) * 0.022, x = (r === 1 ? -0.32 : -0.7) + i * 0.182, c = cols[(i + r * 2) % 6];
        g.add(box(w, h, 0.3, c, x, y + 0.07, 0.02, { r: 0.025, rz: i === 5 ? 0.14 : 0 }));
        g.add(cbox(w + 0.006, 0.03, 0.01, '#fff6ea', x, y + 0.07 + h * 0.76, 0.172, { r: 0.004, ...ns }));
      }
    }
    g.add(cyl(0.1, 0.075, 0.14, '#ffffff', 0.62, 0.21, 0.06), bouquet(0.62, 0.32, 0.06, ['#ffb3cb', '#fff3c4', '#cfe6fb'], 0.85));
    g.add(cyl(0.085, 0.1, 0.04, '#b3855f', -0.62, 1.01, 0.06), sph(0.13, '#9cc8ec', -0.62, 1.2, 0.06), torus(0.15, 0.014, '#e7c676', -0.62, 1.2, 0.06, { ry: 0.6 }));
    g.add(cbox(0.2, 0.26, 0.04, '#e7c676', 0.62, 1.96, 0.06, { r: 0.02, rx: -0.12 }), cbox(0.15, 0.2, 0.03, '#ffe2cf', 0.62, 1.96, 0.075, { r: 0.012, rx: -0.12, ...ns }));
    return g;
  },
  vanity() {
    const g = group();
    legs(g, 0.74, 0.22, 0.24, '#e7c676', 0.04);
    g.add(box(1.68, 0.56, 0.56, '#ffffff', 0, 0.22, 0, { r: 0.07 }), box(1.76, 0.08, 0.64, '#ffd0de', 0, 0.78, 0, { r: 0.035 }));
    // 抽屉面板与珍珠拉手
    for (const x of [-0.54, 0, 0.54]) {
      g.add(cbox(0.48, 0.4, 0.04, '#fff0f4', x, 0.5, 0.28, { r: 0.035 }), cbox(0.38, 0.3, 0.03, '#ffffff', x, 0.5, 0.292, { r: 0.03, ...ns }));
      g.add(knob(x, 0.5, 0.325, 0.035));
    }
    // 镜子：底座 + 支杆 + 椭圆镜框，镜面是贴在镜框正面的一层
    g.add(cyl(0.2, 0.24, 0.05, '#ffd76a', 0, 0.86, -0.18), cyl(0.035, 0.045, 0.2, '#ffd76a', 0, 0.9, -0.2));
    const mir = group(0, 1.6, -0.2);
    const glass = mat('#dff3ff', { rough: 0.1, emissive: '#cfeaff', ei: 0.3 });
    mir.add(torus(0.46, 0.05, '#ffd76a'));
    const pane = cyl(0.46, 0.46, 0.03, glass, 0, 0, 0, { cast: false }); pane.rotation.x = Math.PI / 2; pane.position.set(0, 0, 0);
    mir.add(pane, cbox(0.2, 0.04, 0.02, '#ffffff', -0.14, 0.16, 0.022, { r: 0.01, rz: 0.6, opacity: 0.7, cast: false }), cbox(0.12, 0.03, 0.02, '#ffffff', -0.05, 0.08, 0.022, { r: 0.01, rz: 0.6, opacity: 0.7, cast: false }));
    mir.scale.set(0.92, 1.12, 1);
    g.add(mir);
    const crest = flower(0.14, '#ff9fbd', '#fff3c4', 0, 2.17, -0.17); crest.rotation.x = Math.PI / 2; g.add(crest);
    for (const side of [-1, 1]) g.add(leaf(0.16, 0.08, '#8fd694', side * 0.08, 2.15, -0.18, side * 1.5, 0.1));
    // 香水瓶、粉盒和一盏小台灯
    for (const [x, z, c] of [[-0.62, 0.04, '#ff8fb1'], [-0.46, 0.14, '#b9a4f2']]) g.add(cyl(0.06, 0.07, 0.14, c, x, 0.86, z), cyl(0.022, 0.022, 0.05, '#e7c676', x, 1.0, z), sph(0.035, '#fff6ea', x, 1.07, z));
    g.add(cyl(0.1, 0.1, 0.06, '#9fe0c5', 0.42, 0.86, 0.12), sph(0.05, '#ffffff', 0.42, 0.95, 0.12));
    g.add(cyl(0.07, 0.09, 0.03, '#e7c676', 0.66, 0.86, -0.06), cyl(0.018, 0.018, 0.18, '#e7c676', 0.66, 0.88, -0.06), cyl(0.07, 0.13, 0.15, '#fff0d8', 0.66, 1.04, -0.06));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  rug() {
    const g = group();
    g.add(box(2.8, 0.03, 1.8, '#ffd0de', 0, 0, 0, { r: 0.014, cast: false }), box(2.56, 0.036, 1.56, '#ffffff', 0, 0, 0, { r: 0.016, cast: false }), box(2.4, 0.042, 1.4, '#fff1e2', 0, 0, 0, { r: 0.018, cast: false }));
    for (const x of [-0.78, 0, 0.78]) {
      const s = x ? 0.44 : 0.62;
      g.add(cbox(s, 0.04, s, '#ffb3cb', x, 0.026, 0, { r: 0.018, ry: Math.PI / 4, cast: false }), cbox(s * 0.62, 0.044, s * 0.62, '#fff6ea', x, 0.027, 0, { r: 0.018, ry: Math.PI / 4, cast: false }));
    }
    for (const side of [-1, 1]) for (let i = 0; i < 12; i++) g.add(cbox(0.07, 0.016, 0.045, '#fff6ea', side * 1.42, 0.012, -0.825 + i * 0.15, { r: 0.007, ...ns }));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  plant() {
    const g = group();
    g.add(cyl(0.25, 0.18, 0.36, '#ffffff', 0, 0.05, 0), cyl(0.28, 0.27, 0.08, '#fff0f4', 0, 0.38, 0), cyl(0.24, 0.24, 0.02, '#a87f62', 0, 0.445, 0, ns), cyl(0.24, 0.26, 0.05, '#d2a67e', 0, 0, 0));
    // 龟背竹：一根根细茎各自举着一片带中脉的大叶子
    for (const [a, h, out, s] of [[0.3, 0.86, 0.2, 1], [1.5, 0.66, 0.24, 0.9], [2.7, 0.98, 0.2, 1.05], [3.9, 0.6, 0.24, 0.85], [5.1, 0.8, 0.22, 0.95], [5.9, 1.12, 0.1, 0.9]]) {
      const x = Math.sin(a) * out, z = Math.cos(a) * out;
      g.add(cyl(0.016, 0.022, h - 0.36, '#7cc77a', x * 0.5, 0.42, z * 0.5, { rz: -Math.sin(a) * 0.26, rx: Math.cos(a) * 0.26 }));
      const blade = group(x, h, z);
      blade.rotation.order = 'YXZ'; blade.rotation.set(0.28, a, 0);
      blade.add(leaf(0.42 * s, 0.34 * s, '#6fc587', 0, 0, -0.06, 0, 0), leaf(0.24 * s, 0.17 * s, '#7fd095', -0.09 * s, 0.004, 0.02, -0.95, 0), leaf(0.24 * s, 0.17 * s, '#7fd095', 0.09 * s, 0.004, 0.02, 0.95, 0), leaf(0.36 * s, 0.025, '#b3e6ab', 0, 0.022, -0.04, 0, 0));
      g.add(blade);
    }
    return g;
  },
  floorlamp() {
    const g = group();
    g.add(cyl(0.26, 0.3, 0.07, '#ffffff', 0, 0, 0), cyl(0.1, 0.14, 0.05, '#ffd76a', 0, 0.07, 0));
    g.add(cyl(0.028, 0.034, 1.62, '#e3c29f', 0, 0.1, 0), sph(0.055, '#ffd76a', 0, 0.62, 0), sph(0.045, '#ffd76a', 0, 1.62, 0));
    // 百褶灯罩：竖向压褶，上下各收一圈包边
    const shade = glow('#fff3c4', '#ffd27a', 0.8, 2.2);
    g.add(cyl(0.19, 0.32, 0.44, shade, 0, 1.7, 0));
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2, rib = group(Math.sin(a) * 0.258, 1.92, Math.cos(a) * 0.258);
      rib.rotation.y = a; rib.add(cbox(0.034, 0.44, 0.024, shade, 0, 0, 0, { r: 0.01, rx: -0.29, ...ns })); g.add(rib);
    }
    g.add(torus(0.32, 0.018, '#ffd0de', 0, 1.71, 0, { rx: Math.PI / 2 }), torus(0.19, 0.015, '#ffd0de', 0, 2.13, 0, { rx: Math.PI / 2 }), sph(0.04, '#ffd76a', 0, 2.18, 0));
    g.add(cyl(0.006, 0.006, 0.24, '#e7c676', 0.2, 1.48, 0.1, ns), sph(0.024, '#ff9fbd', 0.2, 1.47, 0.1, ns));
    return g;
  },
  desk() {
    const g = group();
    g.add(box(1.8, 0.09, 0.8, '#f3dcc0', 0, 0.79, 0, { r: 0.04 }));
    legs(g, 0.78, 0.3, 0.8, '#d2a67e', 0.055);
    // 左侧抽屉柜，右侧留给腿
    g.add(box(0.56, 0.5, 0.66, '#fff6ea', -0.5, 0.28, 0, { r: 0.04 }), box(1.06, 0.14, 0.6, '#fff6ea', 0.26, 0.65, 0, { r: 0.03 }));
    for (const [x, y, w] of [[-0.5, 0.41, 0.48], [-0.5, 0.66, 0.48], [0.26, 0.72, 0.9]]) g.add(cbox(w, w > 0.6 ? 0.1 : 0.2, 0.035, '#ffd0de', x, y, w > 0.6 ? 0.3 : 0.335, { r: 0.025 }), knob(x, y, w > 0.6 ? 0.33 : 0.365));
    // 翻开的札记本、笔筒、小台灯和一叠书
    g.add(cbox(0.56, 0.016, 0.38, '#b9a4f2', 0.12, 0.888, 0.1, { r: 0.007 }));
    for (const side of [-1, 1]) {
      g.add(cbox(0.265, 0.024, 0.34, '#fffdf8', 0.12 + side * 0.132, 0.906, 0.1, { r: 0.01, rz: side * 0.05 }));
      for (let i = 0; i < 3; i++) g.add(cbox(0.17, 0.004, 0.012, '#d9cfc5', 0.12 + side * 0.132, 0.922, 0.02 + i * 0.07, { r: 0.002, ...ns }));
    }
    g.add(cyl(0.075, 0.065, 0.16, '#ff9fbd', -0.24, 0.88, -0.22));
    for (const [x, z, c, r] of [[-0.26, -0.24, '#8fd0f5', 0.16], [-0.21, -0.2, '#ffd76a', -0.18], [-0.24, -0.24, '#9fe0c5', 0.02]]) g.add(cyl(0.012, 0.012, 0.26, c, x, 0.94, z, { rz: r, ...ns }));
    [['#8fd0f5', 0.05], ['#ffe27a', -0.12], ['#ffb3cb', 0.1]].forEach(([c, r], i) => g.add(cbox(0.34, 0.055, 0.25, c, -0.62, 0.91 + i * 0.056, 0.06, { r: 0.018, ry: r })));
    g.add(cyl(0.1, 0.12, 0.035, '#8fcfb4', 0.7, 0.88, -0.18), cyl(0.016, 0.016, 0.32, '#e7c676', 0.7, 0.9, -0.18), cyl(0.07, 0.15, 0.15, '#9fd3bd', 0.66, 1.18, -0.16, { rz: 0.3 }), sph(0.05, '#fff3c4', 0.64, 1.18, -0.16, ns));
    return g;
  },
  chair() {
    const g = group();
    g.add(box(0.56, 0.1, 0.56, '#ffb3cb', 0, 0.46, 0, { r: 0.05 }));
    for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) g.add(cyl(0.038, 0.026, 0.46, '#ffffff', x, 0, z));
    // 靠背是单独一件：餐桌组合靠它的包围盒判断椅背有没有穿进桌板
    const back = group(0, 0, -0.24);
    for (const x of [-0.235, 0.235]) back.add(box(0.09, 0.6, 0.08, '#ffffff', x, 0.56, 0, { r: 0.035 }));
    back.add(cbox(0.5, 0.15, 0.075, '#ffffff', 0, 1.07, 0, { r: 0.035 }), cbox(0.44, 0.06, 0.05, '#ffffff', 0, 0.68, 0, { r: 0.02 }));
    for (const x of [-0.11, 0, 0.11]) back.add(cyl(0.018, 0.018, 0.32, '#fff0f4', x, 0.7, 0));
    back.add(heart(0.1, '#ff9fbd', 0, 1.07, 0.03));
    g.add(back);
    g.add(cbox(0.46, 0.07, 0.44, '#ffc2d6', 0, 0.525, 0.03, { r: 0.03 }));
    for (const x of [-0.22, 0.22]) g.add(cbox(0.034, 0.034, 0.4, '#ffffff', x, 0.2, 0, { r: 0.014 }));
    return g;
  },
  piano() {
    const g = group();
    // 三角钢琴：左侧平直，右侧收成一道弧
    const outline = (s) => {
      s.moveTo(-0.84, -0.56); s.lineTo(0.84, -0.56); s.lineTo(0.84, -0.12);
      s.bezierCurveTo(0.84, 0.34, 0.24, 0.24, 0.14, 0.6); s.bezierCurveTo(0.06, 0.86, -0.18, 0.9, -0.38, 0.9);
      s.bezierCurveTo(-0.72, 0.9, -0.84, 0.76, -0.84, 0.56); s.closePath();
    };
    g.add(plate(outline, 0.34, '#ffffff', 0, 0.56, 0, 0.03));
    const inner = plate(outline, 0.03, '#f1d79a', -0.01, 0.895, 0.02, 0.008); inner.scale.set(0.9, 1, 0.9); g.add(inner);
    for (let i = 0; i < 9; i++) g.add(cbox(0.008, 0.008, 0.9 - i * 0.06, '#fff6ea', -0.64 + i * 0.1, 0.934, -0.1 + i * 0.03, { r: 0.002, ...ns }));
    const lid = group(-0.86, 0.93, 0); lid.rotation.z = 0.62; lid.add(plate(outline, 0.05, '#ffd0de', 0.86, 0, 0, 0.018)); g.add(lid);
    g.add(cyl(0.016, 0.016, 0.8, '#e7c676', 0.3, 0.92, 0.1));
    // 键盘：白键一排，黑键按两个、三个分组
    g.add(cbox(1.68, 0.1, 0.32, '#ffffff', 0, 0.72, 0.7, { r: 0.03 }));
    for (const x of [-0.79, 0.79]) g.add(cbox(0.1, 0.18, 0.34, '#ffffff', x, 0.79, 0.7, { r: 0.035 }));
    for (let i = 0; i < 14; i++) {
      const x = -0.68 + i * 0.1046;
      g.add(cbox(0.098, 0.03, 0.24, '#fffdf6', x, 0.785, 0.73, { r: 0.008, ...ns }));
      if (![2, 6, 9, 13].includes(i)) g.add(cbox(0.05, 0.035, 0.14, '#5a4a5c', x + 0.052, 0.81, 0.68, { r: 0.01, ...ns }));
    }
    g.add(cbox(0.62, 0.3, 0.025, '#e7c676', 0, 1.06, 0.36, { r: 0.012, rx: -0.24 }));
    for (const side of [-1, 1]) g.add(cbox(0.25, 0.24, 0.016, '#fffdf8', side * 0.13, 1.07, 0.38, { r: 0.006, rx: -0.24, rz: side * -0.03, ...ns }));
    for (const [x, z] of [[-0.7, 0.42], [0.7, 0.42], [-0.4, -0.66]]) g.add(cyl(0.075, 0.05, 0.56, '#e7c676', x, 0.02, z), sph(0.05, '#d2a67e', x, 0.045, z));
    g.add(cbox(0.2, 0.05, 0.1, '#ffffff', 0, 0.14, 0.42, { r: 0.02 }));
    for (const x of [-0.07, 0.07]) g.add(cyl(0.012, 0.012, 0.42, '#e7c676', x, 0.15, 0.42), cbox(0.04, 0.016, 0.1, '#e7c676', x, 0.14, 0.5, { r: 0.006, ...ns }));
    // 琴凳
    const stool = group(0, 0, 1.3);
    legs(stool, 0.31, 0.12, 0.42, '#ffffff', 0.036);
    stool.add(box(0.76, 0.06, 0.38, '#ffffff', 0, 0.4, 0, { r: 0.025 }), box(0.8, 0.1, 0.4, '#ffb3cb', 0, 0.44, 0, { r: 0.045 }));
    for (const x of [-0.2, 0.2]) stool.add(sph(0.018, '#ffffff', x, 0.54, 0, ns));
    g.add(stool);
    return g;
  },
  // 云朵飘窗：加厚坐垫、靠枕与小窗框，作为室内休闲角落。
  windowseat() {
    const g = group();
    g.add(box(1.84, 0.43, 0.78, '#fff6ea', 0, 0, 0, { r: 0.05 }), box(1.92, 0.07, 0.84, '#ffffff', 0, 0.42, 0, { r: 0.03 }));
    for (const x of [-0.45, 0.45]) g.add(cbox(0.8, 0.26, 0.03, '#dcebfa', x, 0.24, 0.392, { r: 0.03 }), cbox(0.66, 0.14, 0.02, '#ffffff', x, 0.24, 0.408, { r: 0.02, ...ns }), knob(x, 0.24, 0.43));
    g.add(box(1.76, 0.14, 0.7, '#cfe6fb', 0, 0.47, 0.02, { r: 0.065 }));
    for (const x of [-0.56, 0, 0.56]) g.add(sph(0.02, '#ffffff', x, 0.61, 0.08, ns));
    // 窗：天空、远山和两片白云都在玻璃后面
    g.add(cbox(1.7, 1.16, 0.03, '#d5ecfb', 0, 1.18, -0.36, { r: 0.01, cast: false }), cbox(1.66, 0.26, 0.012, '#b9e2bd', 0, 0.74, -0.338, { r: 0.005, ...ns }));
    for (const [x, y, s] of [[-0.4, 1.42, 1], [0.46, 1.24, 0.8]]) for (const [dx, dy, r] of [[-0.12, 0, 0.07], [0, 0.03, 0.1], [0.12, 0, 0.075]]) { const puff = sph(r * s, '#ffffff', x + dx * s, y + dy * s, -0.345, ns); puff.scale.z = 0.16; g.add(puff); }
    for (const x of [-0.88, 0.88]) g.add(box(0.1, 1.24, 0.12, '#ffffff', x, 0.52, -0.34, { r: 0.03 }));
    g.add(cbox(1.86, 0.11, 0.14, '#ffffff', 0, 1.78, -0.34, { r: 0.035 }), cbox(0.05, 1.16, 0.06, '#ffffff', 0, 1.18, -0.33, { r: 0.015 }), cbox(1.7, 0.045, 0.06, '#ffffff', 0, 1.24, -0.33, { r: 0.015 }));
    for (const side of [-1, 1]) {
      g.add(frustum(0.3, 0.13, 0.6, '#ffd0de', side * 0.76, 1.12, -0.24, { sz: 0.4 }), frustum(0.13, 0.24, 0.46, '#ffd0de', side * 0.83, 0.64, -0.24, { sz: 0.4 }));
      g.add(torus(0.075, 0.02, '#e7c676', side * 0.79, 1.11, -0.24, { rx: Math.PI / 2 }));
    }
    for (let i = 0; i < 6; i++) g.add(cbox(0.31, 0.17, 0.07, i % 2 ? '#ffffff' : '#ffd0de', -0.775 + i * 0.31, 1.7, -0.25, { r: 0.03 }));
    // 云朵抱枕与摊开的书
    for (const [x, c] of [[-0.52, '#ffffff'], [0.5, '#ffd0de']]) for (const [dx, dy, r] of [[-0.13, 0, 0.11], [0, 0.05, 0.15], [0.13, 0, 0.11]]) { const puff = sph(r, c, x + dx, 0.75 + dy, -0.14); puff.scale.z = 0.55; g.add(puff); }
    for (const side of [-1, 1]) g.add(cbox(0.13, 0.02, 0.2, '#fffdf8', 0.06 + side * 0.064, 0.63, 0.12, { r: 0.008, rz: side * 0.14 }));
    return g;
  },
  // 花漾茶车：可移动的小车、双层托盘和一壶热茶。
  teacart() {
    const g = group(), gold = '#e7c676';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      g.add(cyl(0.02, 0.02, 0.62, gold, sx * 0.36, 0.12, sz * 0.2), torus(0.085, 0.022, '#d2a67e', sx * 0.36, 0.1, sz * 0.235), sph(0.032, gold, sx * 0.36, 0.1, sz * 0.235));
    }
    for (const [y, c] of [[0.24, '#ffd0de'], [0.6, '#fff6ea']]) {
      g.add(box(0.84, 0.05, 0.54, c, 0, y, 0, { r: 0.022 }));
      for (const z of [-0.255, 0.255]) g.add(cbox(0.8, 0.022, 0.022, gold, 0, y + 0.11, z, { r: 0.01 }));
      for (const x of [-0.405, 0.405]) g.add(cbox(0.022, 0.022, 0.5, gold, x, y + 0.11, 0, { r: 0.01 }));
    }
    g.add(cbox(0.03, 0.26, 0.03, gold, 0.42, 0.76, -0.2, { r: 0.012, rz: -0.24 }), cbox(0.03, 0.26, 0.03, gold, 0.42, 0.76, 0.2, { r: 0.012, rz: -0.24 }), cyl(0.026, 0.026, 0.46, '#d2a67e', 0.45, 0.65, 0, { rx: Math.PI / 2 }));
    // 茶壶、茶杯和插花
    const pot = group(-0.16, 0.65, 0.04), belly = sph(0.115, '#ffffff', 0, 0.1, 0); belly.scale.y = 0.86;
    pot.add(belly, cyl(0.055, 0.06, 0.02, '#ffd0de', 0, 0.19, 0), sph(0.022, gold, 0, 0.225, 0), cyl(0.014, 0.024, 0.13, '#ffffff', -0.13, 0.06, 0, { rz: 0.8 }), torus(0.05, 0.013, '#ffd0de', 0.13, 0.1, 0));
    const badge = flower(0.05, '#ff9fbd', '#ffe9a8', 0, 0.1, 0.108); badge.rotation.x = Math.PI / 2; pot.add(badge); g.add(pot);
    for (const [x, z] of [[0.14, 0.14], [0.06, -0.12]]) g.add(cyl(0.075, 0.075, 0.014, '#ffd0de', x, 0.65, z), cyl(0.042, 0.03, 0.055, '#ffffff', x, 0.664, z), cyl(0.034, 0.034, 0.006, '#c98f62', x, 0.715, z, ns));
    g.add(cyl(0.04, 0.032, 0.09, '#cfe6fb', 0.28, 0.65, -0.1), bouquet(0.28, 0.7, -0.1, ['#ffb3cb', '#fff3c4'], 0.7));
    ['#ffb3cb', '#cdeadb', '#ffe9a8', '#d9ccf7', '#ffb3cb', '#cfe6fb'].forEach((c, i) => {
      const x = -0.22 + (i % 3) * 0.2, z = i < 3 ? 0.1 : -0.1;
      g.add(cyl(0.06, 0.06, 0.03, c, x, 0.29, z), cyl(0.055, 0.055, 0.018, '#fffdf8', x, 0.317, z, ns), cyl(0.06, 0.06, 0.03, c, x, 0.333, z));
    });
    return g;
  },
  // 星光八音盒：旋转底座、玻璃罩与会闪烁的小星星。
  musicbox() {
    const g = group();
    g.add(box(0.76, 0.1, 0.76, '#a58fe0', 0, 0, 0, { r: 0.04 }), box(0.68, 0.16, 0.68, '#b9a4f2', 0, 0.08, 0, { r: 0.05 }), cyl(0.31, 0.33, 0.05, '#ffe9a8', 0, 0.23, 0));
    for (const [x, c] of [[-0.18, 0.03], [0, 0.045], [0.18, 0.03]]) g.add(cbox(c * 2, c * 2, 0.02, '#ffe27a', x, 0.17, 0.345, { r: 0.012, rz: Math.PI / 4, ...ns }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(sph(0.045, '#e7c676', sx * 0.35, 0.045, sz * 0.35));
    g.add(cyl(0.018, 0.018, 0.12, '#e7c676', 0.34, 0.16, 0, { rz: -Math.PI / 2 }), cbox(0.02, 0.12, 0.02, '#e7c676', 0.45, 0.2, 0, { r: 0.008 }), sph(0.03, '#ff9fbd', 0.45, 0.27, 0));
    const dome = sph(0.29, mat('#dff3ff', { transparent: true, opacity: 0.36, rough: 0.1 }), 0, 0.5, 0, { cast: false }); dome.scale.y = 1.12; g.add(dome);
    g.add(torus(0.285, 0.022, '#ffd76a', 0, 0.29, 0, { rx: Math.PI / 2 }));
    // 罩子里：弯月、云朵托着一颗会转的星
    for (const [x, z, r] of [[-0.1, 0.04, 0.07], [0.02, 0, 0.09], [0.12, 0.05, 0.065]]) g.add(sph(r, '#ffffff', x, 0.33, z, ns));
    const star = group(0, 0.52, 0.02), glowing = glow('#ffe27a', '#ffd24f', 0.5, 2.2);
    for (let i = 0; i < 5; i++) { const ray = group(); ray.rotation.z = i / 5 * Math.PI * 2; ray.add(frustum(0.01, 0.085, 0.13, glowing, 0, 0.02, 0, { sz: 0.55, ...ns })); star.add(ray); }
    star.add(sph(0.05, glowing, 0, 0, 0, ns));
    g.add(star);
    g.userData.dyn = [star];
    g.userData.tick = (t) => { star.rotation.y = t * 1.5; star.position.y = 0.52 + Math.sin(t * 2.4) * 0.04; };
    mergeStatic(g, [star], { bakeColors: true });
    return g;
  },
  catbed() {
    const g = group();
    g.add(cyl(0.44, 0.46, 0.12, '#f6c544', 0, 0, 0), torus(0.37, 0.115, '#f6c544', 0, 0.17, 0, { rx: Math.PI / 2 }), cyl(0.33, 0.33, 0.1, '#fffdf8', 0, 0.12, 0), torus(0.29, 0.035, '#ffd0de', 0, 0.21, 0, { rx: Math.PI / 2 }));
    for (const sx of [-1, 1]) g.add(frustum(0.035, 0.2, 0.2, '#f6c544', sx * 0.25, 0.22, -0.28, { sz: 0.5 }), frustum(0.015, 0.11, 0.12, '#ffb3cb', sx * 0.25, 0.23, -0.225, { sz: 0.3, ...ns }));
    // 垫子上的肉垫印
    const pad = sph(0.075, '#ffc2d6', 0, 0.215, 0.05, ns); pad.scale.y = 0.25; g.add(pad);
    for (const [x, z] of [[-0.1, -0.03], [-0.035, -0.08], [0.035, -0.08], [0.1, -0.03]]) { const toe = sph(0.032, '#ffc2d6', x, 0.215, z, ns); toe.scale.y = 0.35; g.add(toe); }
    g.add(sph(0.085, '#e8788c', 0.28, 0.32, 0.22));
    for (const r of [0, 1.1, 2.1]) g.add(torus(0.084, 0.008, '#f7a8b5', 0.28, 0.32, 0.22, { rx: r, ry: r * 0.7, ...ns }));
    return g;
  },
  fireplace() {
    const g = group();
    g.add(box(2.0, 0.1, 0.72, '#ddd2c5', 0, 0, 0, { r: 0.035 }));
    // 炉体在炉膛两侧和上方分开砌，中间真的是空的
    for (const sx of [-1, 1]) g.add(box(0.5, 1.4, 0.54, '#f6efe6', sx * 0.68, 0.1, -0.02, { r: 0.05 }));
    g.add(box(1.0, 0.58, 0.54, '#f6efe6', 0, 0.92, -0.02, { r: 0.05 }), cbox(0.94, 0.9, 0.05, '#6d5767', 0, 0.55, -0.24, { r: 0.02 }), box(0.92, 0.03, 0.46, '#7d6876', 0, 0.1, 0, { r: 0.01, ...ns }));
    // 白砖缝：错缝排的浅砖
    for (let r = 0; r < 6; r++) for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) g.add(cbox(r % 2 ? (i ? 0.14 : 0.26) : (i ? 0.26 : 0.14), 0.15, 0.03, (r + i) % 3 ? '#ffffff' : '#efe3d8', sx * (r % 2 ? (i ? 0.84 : 0.61) : (i ? 0.78 : 0.55)), 0.22 + r * 0.19, 0.25, { r: 0.022, ...ns }));
    for (let i = -3; i <= 3; i++) g.add(cbox(0.13, 0.24, 0.05, i ? (i % 2 ? '#ffffff' : '#efe3d8') : '#ffd0de', i * 0.145, 1.04 - Math.abs(i) * 0.012, 0.25, { r: 0.022, rz: -i * 0.07 }));
    g.add(box(2.1, 0.13, 0.74, '#ffffff', 0, 1.5, 0, { r: 0.05 }), box(1.92, 0.07, 0.64, '#fff6ea', 0, 1.43, 0, { r: 0.03 }));
    for (const [x, z, r] of [[-0.14, 0.06, 0.16], [0.14, 0.08, -0.14], [0, 0.0, 0.02]]) g.add(cyl(0.055, 0.055, 0.52, '#a87f62', x * 0.4, z ? 0.12 : 0.21, z, { rz: Math.PI / 2 + r * 0.6, ry: r }));
    const outer = glow('#ffb347', '#ff7a3c', 1.6, 2.6), inner = glow('#ffe27a', '#ffd24f', 1.8, 2.8);
    const fl = group(0, 0.24, 0.04);
    for (const [x, h, w] of [[-0.15, 0.34, 0.2], [0.02, 0.52, 0.26], [0.17, 0.3, 0.18]]) fl.add(cyl(0.012, w * 0.5, h * 0.72, outer, x, h * 0.24, 0, { cast: false }), sph(w * 0.5, outer, x, h * 0.24, 0, ns));
    fl.add(cyl(0.01, 0.075, 0.2, inner, 0.02, 0.1, 0.08, { cast: false }), sph(0.075, inner, 0.02, 0.1, 0.08, ns));
    g.add(fl);
    // 炉台摆件与挂着的长袜
    g.add(cyl(0.1, 0.075, 0.18, '#ffb3cb', -0.72, 1.63, 0), bouquet(-0.72, 1.76, 0, ['#ffffff', '#ff9fbd', '#ffe27a', '#d9ccf7'], 1.05));
    g.add(cbox(0.34, 0.3, 0.14, '#d2a67e', 0, 1.78, 0, { r: 0.07 }), cyl(0.105, 0.105, 0.03, '#fffdf8', 0, 1.77, 0.07, { rx: Math.PI / 2 }), cbox(0.012, 0.07, 0.01, '#4a3d4c', 0, 1.81, 0.092, ns), cbox(0.05, 0.012, 0.01, '#4a3d4c', 0.02, 1.785, 0.092, ns));
    for (const [x, h] of [[0.6, 0.2], [0.76, 0.14]]) g.add(cyl(0.06, 0.07, 0.025, '#e7c676', x, 1.63, 0), cyl(0.036, 0.036, h, '#fff6ea', x, 1.65, 0), sph(0.026, inner, x, 1.67 + h, 0, ns));
    for (const [x, c] of [[-0.68, '#ff9fbd'], [0.68, '#9fd3bd']]) g.add(box(0.13, 0.26, 0.05, c, x, 1.12, 0.31, { r: 0.022 }), cbox(0.2, 0.1, 0.055, c, x + 0.04, 1.12, 0.31, { r: 0.025 }), cbox(0.15, 0.07, 0.065, '#ffffff', x, 1.37, 0.31, { r: 0.025 }));
    g.userData.dyn = [fl];
    g.userData.tick = (t) => { fl.scale.y = 1 + Math.sin(t * 9) * 0.14; fl.scale.x = 1 + Math.sin(t * 7 + 1) * 0.08; };
    mergeStatic(g, [fl], { bakeColors: true });
    return g;
  },
  dining() {
    const g = group();
    // 两把椅子朝向桌心；桌子留出椅背空间，整套家具仍在旧存档的 2×2 占地内。
    g.add(box(1.6, 0.1, 1.2, '#ffffff', 0, 0.74, 0, { r: 0.08 }));
    g.add(cyl(0.075, 0.1, 0.74, '#d2a67e', 0, 0, 0));
    g.add(box(0.78, 0.02, 0.78, '#ffd0de', 0, 0.84, 0, { r: 0.01, cast: false, ry: Math.PI / 4 }));
    g.add(cyl(0.1, 0.26, 0.09, '#d2a67e', 0, 0.02, 0), cyl(0.2, 0.09, 0.08, '#d2a67e', 0, 0.66, 0));
    g.add(cyl(0.1, 0.075, 0.18, '#8fd0f5', 0, 0.86, 0), bouquet(0, 0.99, 0, ['#ff9fbd', '#ffffff', '#ffe27a', '#ffb3cb', '#d9ccf7'], 1.1));
    for (const side of [-1, 1]) {
      const x = side * 0.5;
      g.add(cyl(0.16, 0.13, 0.025, '#fff0f4', x, 0.84, side * 0.18), torus(0.145, 0.01, '#e7c676', x, 0.865, side * 0.18, { rx: Math.PI / 2, ...ns }));
      g.add(cbox(0.016, 0.01, 0.17, '#cfd6e0', x + 0.21, 0.848, side * 0.18, { r: 0.004, ...ns }), cbox(0.016, 0.01, 0.17, '#cfd6e0', x - 0.21, 0.848, side * 0.18, { r: 0.004, ...ns }));
      g.add(cyl(0.045, 0.035, 0.1, '#dff3ff', x, 0.84, side * -0.16));
    }
    for (const [z, ry] of [[0.6, Math.PI], [-0.6, 0]]) {
      const c = HOUSE_FURNITURE_INDOOR_BUILD.chair();
      c.position.set(0, 0, z);
      c.rotation.y = ry;
      g.add(c);
    }
    return g;
  },
  tv() {
    const g = group();
    legs(g, 0.76, 0.16, 0.14, WOOD, 0.045);
    g.add(box(1.8, 0.4, 0.5, '#fff6ea', 0, 0.1, 0, { r: 0.06 }), box(1.84, 0.05, 0.54, '#d2a67e', 0, 0.48, 0, { r: 0.022 }));
    for (const x of [-0.58, 0.58]) g.add(cbox(0.54, 0.28, 0.035, '#ffd0de', x, 0.3, 0.25, { r: 0.035 }), knob(x + (x > 0 ? -0.18 : 0.18), 0.3, 0.28));
    g.add(cbox(0.52, 0.27, 0.03, '#b98d66', 0, 0.3, 0.242, { r: 0.02, ...ns }), cbox(0.5, 0.025, 0.05, '#fff6ea', 0, 0.3, 0.25, { r: 0.008, ...ns }));
    for (let i = 0; i < 5; i++) g.add(cbox(0.05, 0.1, 0.03, ['#ff8fb1', '#8fd0f5', '#ffe27a', '#9fe0c5', '#b9a4f2'][i], -0.16 + i * 0.062, 0.37, 0.262, { r: 0.01, ...ns }));
    // 圆角显像管电视：厚机身、旋钮和一对天线
    legs(g, 0.4, 0.12, 0.09, '#e7c676', 0.03, 0.52);
    g.add(cbox(1.16, 0.78, 0.4, '#ffd9a8', 0, 0.99, -0.01, { r: 0.13 }), cbox(0.84, 0.64, 0.06, '#fff6ea', -0.11, 0.99, 0.19, { r: 0.09 }));
    g.add(cbox(0.74, 0.54, 0.06, glow('#bfe0fb', '#8fd0f5', 0.9, 1.6), -0.11, 0.99, 0.205, { r: 0.1, cast: false }));
    g.add(cbox(0.16, 0.035, 0.01, '#ffffff', -0.32, 1.17, 0.238, { r: 0.004, rz: 0.4, ...ns }));
    for (const y of [1.15, 1.0]) g.add(cyl(0.05, 0.05, 0.05, '#ff9fbd', 0.44, y, 0.2, { rx: Math.PI / 2 }), cbox(0.012, 0.05, 0.01, '#ffffff', 0.44, y + 0.025, 0.23, ns));
    for (let i = 0; i < 4; i++) g.add(cbox(0.12, 0.014, 0.02, '#c9a27a', 0.44, 0.76 + i * 0.04, 0.196, { r: 0.005, ...ns }));
    g.add(sph(0.075, '#d2a67e', 0, 1.38, -0.04));
    for (const side of [-1, 1]) g.add(cyl(0.01, 0.012, 0.42, '#cfd6e0', side * 0.14, 1.4, -0.04, { rz: -side * 0.6 }), sph(0.026, '#ff9fbd', side * 0.26, 1.78, -0.04));
    return g;
  },
  // 大喵的小窝：黄色猫耳小木屋，门口一只小鱼碗
  momohut() {
    const g = group();
    g.add(box(0.9, 0.09, 0.9, '#f3d9a0', 0, 0, 0, { r: 0.04 }), box(0.72, 0.5, 0.68, '#fff6e6', 0, 0.09, -0.03, { r: 0.07 }));
    for (const x of [-0.35, 0.35]) g.add(box(0.07, 0.5, 0.07, '#e5bd86', x, 0.09, 0.3, { r: 0.025 }));
    // 圆拱门，里头垫着软垫
    g.add(box(0.36, 0.24, 0.05, '#8a6a58', 0, 0.1, 0.3, { r: 0.02 }), cyl(0.18, 0.18, 0.05, '#8a6a58', 0, 0.315, 0.3, { rx: Math.PI / 2 }), torus(0.19, 0.028, '#e5bd86', 0, 0.34, 0.325), box(0.32, 0.07, 0.07, '#ffb3cb', 0, 0.1, 0.33, { r: 0.03 }));
    g.add(gable(0.92, 0.36, 0.86, '#f6c544', 0, 0.6, -0.02));
    for (const sx of [-1, 1]) g.add(frustum(0.03, 0.2, 0.26, '#f6c544', sx * 0.27, 0.86, 0.12, { sz: 0.5 }), frustum(0.015, 0.11, 0.16, '#ffb3cb', sx * 0.27, 0.88, 0.168, { sz: 0.24, ...ns }));
    for (const side of [-1, 1]) g.add(cbox(0.13, 0.11, 0.05, '#e8788c', side * 0.075, 0.68, 0.45, { r: 0.03, rz: side * 0.25 }));
    g.add(sph(0.04, '#f7a8b5', 0, 0.68, 0.47), cyl(0.14, 0.1, 0.075, '#8fd0f5', 0.3, 0.09, 0.36), cyl(0.115, 0.115, 0.012, '#fff6ea', 0.3, 0.16, 0.36, ns));
    const fish = sph(0.05, '#ff9fbd', 0.3, 0.185, 0.36, ns); fish.scale.set(1.2, 0.4, 0.6); g.add(fish, leaf(0.05, 0.06, '#ff9fbd', 0.35, 0.185, 0.36, 1.57, 0));
    return g;
  },
  // 金色许愿喷泉：双层水盘，顶上一颗会转的星
  goldfountain() {
    const g = group();
    const gold = mat('#f2c85a', { rough: 0.28, metal: 0.55 }), gold2 = mat('#ffe9a8', { rough: 0.25, metal: 0.5 });
    g.add(cyl(0.94, 1.0, 0.34, gold, 0, 0, 0, { seg: 24 }));
    g.add(cyl(0.98, 0.98, 0.06, gold2, 0, 0.3, 0, { seg: 24 }));
    g.add(cyl(0.82, 0.82, 0.08, WATER, 0, 0.3, 0, { seg: 24, cast: false }));
    g.add(cyl(0.14, 0.2, 0.82, gold, 0, 0.2, 0, { seg: 12 }));
    g.add(cyl(0.5, 0.2, 0.16, gold2, 0, 0.98, 0, { seg: 16 }));
    g.add(cyl(0.44, 0.44, 0.05, WATER, 0, 1.12, 0, { seg: 16, cast: false }));
    g.add(cyl(0.08, 0.12, 0.4, gold, 0, 1.12, 0, { seg: 10 }));
    g.add(cyl(0.24, 0.1, 0.1, gold2, 0, 1.5, 0, { seg: 12 }));
    const star = group(0, 1.86, 0);
    const sm = glow('#fff3a8', '#ffd24f', 0.5, 2.4);
    for (const rz of [0, Math.PI / 4]) star.add(cbox(0.24, 0.24, 0.1, sm, 0, 0, 0, { r: 0.03, rz }));
    g.add(star);
    const drops = [];
    const dm = mat('#fff3c4', { rough: 0.1, opacity: 0.9, emissive: '#ffe27a', ei: 0.4 });
    for (let i = 0; i < 14; i++) {
      const m = cbox(0.07, 0.07, 0.07, dm, 0, 0, 0, { r: 0.025, ...ns });
      m.userData = { a: (i / 14) * Math.PI * 2, t: i / 14 };
      g.add(m);
      drops.push(m);
    }
    g.userData.tick = (t) => {
      star.rotation.y = t * 1.2;
      star.position.y = 1.86 + Math.sin(t * 2) * 0.04;
      for (const m of drops) {
        const u = (t * 0.6 + m.userData.t) % 1, r = 0.1 + u * 0.6;
        m.position.set(Math.cos(m.userData.a) * r, 1.3 + Math.sin(u * Math.PI) * 0.36 - u * 0.9, Math.sin(m.userData.a) * r);
      }
    };
    return g;
  },
  // 风向标：金色小公鸡跟着风转
  vane() {
    const g = group();
    const gold = mat('#f2c85a', { rough: 0.3, metal: 0.5 });
    g.add(cyl(0.2, 0.26, 0.12, STONE_D, 0, 0, 0, { seg: 12 }));
    g.add(cyl(0.035, 0.035, 1.5, '#8a8f9c', 0, 0.1, 0, { seg: 8 }));
    for (const [w, d] of [[0.6, 0.04], [0.04, 0.6]]) g.add(cbox(w, 0.04, d, '#8a8f9c', 0, 1.2, 0, { r: 0.015 }));
    for (const [x, z] of [[0.33, 0], [-0.33, 0], [0, 0.33], [0, -0.33]]) g.add(cbox(0.09, 0.09, 0.09, gold, x, 1.17, z, { r: 0.03 }));
    const top = group(0, 1.62, 0);
    top.add(cbox(0.7, 0.04, 0.04, gold, 0, 0, 0, { r: 0.015 }));
    top.add(frustum(0.02, 0.14, 0.18, gold, 0.42, -0.07, 0, { sz: 0.3, rz: -Math.PI / 2 }));
    top.add(cbox(0.3, 0.24, 0.07, gold, -0.06, 0.16, 0, { r: 0.08 }));
    top.add(cbox(0.14, 0.14, 0.07, gold, 0.1, 0.34, 0, { r: 0.05 }));
    top.add(cbox(0.08, 0.05, 0.05, '#f0935a', 0.2, 0.33, 0, { r: 0.015 }));
    top.add(cbox(0.1, 0.07, 0.05, '#e8425e', 0.1, 0.44, 0, { r: 0.02 }));
    top.add(cbox(0.2, 0.2, 0.05, gold, -0.28, 0.24, 0, { r: 0.03, rz: 0.5 }));
    g.add(top);
    g.userData.tick = (t) => { top.rotation.y = Math.sin(t * 0.5) * 1.1 + Math.sin(t * 1.7) * 0.25; };
    return g;
  },
  // 纸鹤风铃：小木架上挂着一串折纸鹤
  n_mobile() {
    const g = group();
    g.add(cyl(0.26, 0.3, 0.08, '#d2a67e', 0, 0, 0, { seg: 14 }));
    g.add(box(0.06, 1.7, 0.06, '#c99d77', 0, 0.08, 0, { r: 0.02 }));
    g.add(cbox(0.7, 0.05, 0.05, '#c99d77', 0.26, 1.72, 0, { r: 0.02 }));
    const spin = group(0.5, 1.7, 0);
    spin.add(torus(0.24, 0.018, '#d9b46a', 0, -0.08, 0, { rx: Math.PI / 2 }));
    const birds = [];
    ['#ffffff', '#ffe9a8', '#ffc2d6', '#cfe6fb', '#ffffff'].forEach((c, i) => {
      const a = (i / 5) * Math.PI * 2, len = 0.3 + (i % 3) * 0.14;
      const b = group(Math.cos(a) * 0.24, -0.08 - len, Math.sin(a) * 0.24);
      b.add(cbox(0.01, len, 0.01, '#d9b46a', 0, 0, 0, ns));
      b.add(cbox(0.16, 0.05, 0.06, c, 0, -0.03, 0, { r: 0.015 }));
      b.add(cbox(0.07, 0.02, 0.2, c, 0, 0, 0, { r: 0.008, rx: 0.3 }));
      b.add(cbox(0.08, 0.03, 0.03, c, 0.1, 0.03, 0, { r: 0.01, rz: 0.7 }));
      spin.add(b); birds.push(b);
    });
    g.add(spin);
    g.userData.tick = (t) => { spin.rotation.y = t * 0.5; birds.forEach((b, i) => { b.rotation.z = Math.sin(t * 1.4 + i) * 0.15; }); };
    return g;
  },
  // 愿望瓶小夜灯：玻璃瓶里一团暖光，瓶口系着红绳
  n_lamp() {
    const g = group();
    g.add(cyl(0.2, 0.24, 0.07, '#d2a67e', 0, 0, 0, { seg: 12 }));
    g.add(cyl(0.2, 0.2, 0.36, mat('#dff3ff', { rough: 0.1, opacity: 0.45 }), 0, 0.07, 0, { seg: 12, cast: false }));
    g.add(cyl(0.1, 0.19, 0.12, mat('#dff3ff', { rough: 0.1, opacity: 0.45 }), 0, 0.43, 0, { seg: 12, cast: false }));
    g.add(cyl(0.1, 0.1, 0.07, '#b3855f', 0, 0.55, 0, { seg: 10 }));
    g.add(torus(0.105, 0.016, '#e8425e', 0, 0.52, 0, { rx: Math.PI / 2 }));
    const core = cbox(0.16, 0.16, 0.16, glow('#fff3c4', '#ffd76a', 0.9, 2.6), 0, 0.2, 0, { r: 0.06, ...ns });
    g.add(core);
    for (const [x, y, z] of [[0.07, 0.34, 0.03], [-0.06, 0.3, -0.05], [0.02, 0.4, -0.06]]) g.add(cbox(0.04, 0.04, 0.04, glow('#ffffff', '#fff3a8', 1, 2), x, y, z, { r: 0.012, ...ns }));
    g.userData.tick = (t) => { core.position.y = 0.2 + Math.sin(t * 1.6) * 0.03; core.rotation.y = t; };
    return g;
  },
  // 大喵玩偶：坐着的布偶，黄色猫耳兜帽和红领结
  n_momo() {
    const g = group(0, 0.21, 0);
    g.add(cbox(0.5, 0.42, 0.42, '#fffdf8', 0, 0, 0, { r: 0.16 }));
    g.add(cbox(0.56, 0.44, 0.48, '#fffdf8', 0, 0.36, 0, { r: 0.18 }));
    g.add(cbox(0.6, 0.3, 0.5, '#f6c544', 0, 0.56, -0.03, { r: 0.14 }));
    for (const sx of [-1, 1]) {
      g.add(frustum(0.04, 0.2, 0.2, '#f6c544', sx * 0.2, 0.68, -0.02, { sz: 0.5 }));
      g.add(cbox(0.07, 0.035, 0.02, '#5b4a48', sx * 0.12, 0.52, 0.245, { r: 0.012, ...ns }));
      g.add(cbox(0.14, 0.14, 0.16, '#fffdf8', sx * 0.24, 0.02, 0.2, { r: 0.06 }));
      g.add(cbox(0.12, 0.2, 0.12, '#fffdf8', sx * 0.3, 0.2, 0.08, { r: 0.05 }));
    }
    g.add(cbox(0.06, 0.03, 0.02, '#e88a7a', 0, 0.44, 0.245, { r: 0.01, ...ns }));
    g.add(cbox(0.2, 0.1, 0.06, '#e8425e', 0, 0.36, 0.23, { r: 0.04 }));
    g.add(cbox(0.1, 0.1, 0.03, '#b98b6b', 0, 0.16, 0.215, { r: 0.012, rz: 0.78, ...ns }));
    const w = group(); w.add(g);
    return w;
  },
  // 齿轮工具架：洞洞板上挂着扳手、锤子和几枚会转的齿轮
  n_shelf() {
    const g = group();
    for (const sx of [-1, 1]) g.add(box(0.07, 1.5, 0.07, '#a67c58', sx * 0.4, 0, 0, { r: 0.02 }));
    g.add(box(0.86, 0.9, 0.05, '#e9dcc6', 0, 0.56, 0, { r: 0.02 }));
    g.add(cbox(0.9, 0.06, 0.26, '#c99d77', 0, 0.44, 0.1, { r: 0.02 }));
    const gears = [];
    for (const [x, y, r, c] of [[-0.2, 1.14, 0.13, '#d9b46a'], [0.02, 1.02, 0.1, '#cfd6e0'], [0.22, 1.2, 0.09, '#d9b46a']]) {
      const w = group(x, y, 0.05);
      w.add(cyl(r, r, 0.05, mat(c, { rough: 0.3, metal: 0.5 }), 0, -0.025, 0, { seg: 10, rx: Math.PI / 2 }));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; w.add(cbox(0.05, 0.05, 0.05, c, Math.cos(a) * (r + 0.02), Math.sin(a) * (r + 0.02), 0, { r: 0.01, rz: a })); }
      g.add(w); gears.push(w);
    }
    g.add(cbox(0.05, 0.3, 0.04, '#cfd6e0', -0.26, 0.66, 0.05, { r: 0.015, rz: 0.2 }));
    g.add(cbox(0.12, 0.08, 0.04, '#cfd6e0', -0.29, 0.84, 0.05, { r: 0.02, rz: 0.2 }));
    g.add(cbox(0.04, 0.28, 0.04, '#a67c58', 0.24, 0.66, 0.05, { r: 0.012 }));
    g.add(cbox(0.16, 0.09, 0.07, '#8a8f9c', 0.24, 0.83, 0.05, { r: 0.02 }));
    for (const [x, c] of [[-0.26, '#e8425e'], [-0.06, '#7fc4f5'], [0.14, '#ffd76a']]) g.add(cbox(0.14, 0.14, 0.14, c, x, 0.5, 0.12, { r: 0.04 }));
    g.userData.tick = (t) => gears.forEach((w, i) => { w.rotation.z = t * (i % 2 ? -1.2 : 0.9); });
    return g;
  },
  // 花格屏风：三扇，木框里是镂空的格子和一片浅色纱
  n_screen() {
    const g = group();
    const PW = 0.52, HH = 1.86, FR = '#a67c58', LAT = '#c99d77';
    const panel = () => {
      const p = group();
      for (const x of [0, PW]) p.add(box(0.055, HH, 0.055, FR, x, 0, 0, { r: 0.018 }));
      for (const y of [0.1, 0.62, HH - 0.03]) p.add(cbox(PW, 0.055, 0.05, FR, PW / 2, y, 0, { r: 0.015 }));
      p.add(cbox(PW - 0.06, 0.46, 0.028, '#f6e6d0', PW / 2, 0.36, 0, { r: 0.008 }));
      p.add(cbox(0.13, 0.13, 0.034, '#e8425e', PW / 2, 0.36, 0, { r: 0.02, rz: Math.PI / 4 }));
      p.add(cbox(PW - 0.06, HH - 0.7, 0.014, mat('#fff8ee', { opacity: 0.62 }), PW / 2, (HH + 0.62) / 2 - 0.02, 0, { cast: false }));
      for (const x of [PW / 3, (PW * 2) / 3]) p.add(cbox(0.022, HH - 0.7, 0.03, LAT, x, (HH + 0.62) / 2 - 0.02, 0, { cast: false }));
      for (const y of [0.95, 1.28, 1.6]) p.add(cbox(PW - 0.06, 0.022, 0.03, LAT, PW / 2, y, 0, { cast: false }));
      return p;
    };
    // 沿着折线一扇扇接起来，折角一正一反
    let x = -0.95, z = 0.1;
    [0.42, -0.42, 0.42, -0.42].forEach((ang) => {
      const p = panel();
      p.position.set(x, 0, z);
      p.rotation.y = ang;
      g.add(p);
      x += Math.cos(ang) * PW; z -= Math.sin(ang) * PW;
    });
    return g;
  },
  // 纸鹤玩偶：软乎乎的白色布纸鹤，腮上两点红晕
  n_crane() {
    const g = group(0, 0.13, 0);
    g.add(cbox(0.56, 0.3, 0.34, '#ffffff', 0, 0.02, 0, { r: 0.13 }));
    g.add(cbox(0.16, 0.44, 0.16, '#ffffff', 0.26, 0.2, 0, { r: 0.07, rz: -0.5 }));
    g.add(cbox(0.2, 0.18, 0.18, '#ffffff', 0.42, 0.54, 0, { r: 0.07 }));
    g.add(cbox(0.14, 0.06, 0.07, '#ffd76a', 0.56, 0.6, 0, { r: 0.02 }));
    g.add(cbox(0.14, 0.34, 0.12, '#f3f0ea', -0.3, 0.22, 0, { r: 0.05, rz: 0.6 }));
    for (const sz of [-1, 1]) {
      g.add(cbox(0.34, 0.07, 0.3, '#f3f0ea', -0.02, 0.24, sz * 0.26, { r: 0.03, rx: -sz * 0.5 }));
      g.add(cbox(0.03, 0.03, 0.02, '#5b4a48', 0.47, 0.64, sz * 0.095, { r: 0.01, ...ns }));
      g.add(cbox(0.05, 0.03, 0.02, '#ffb3cb', 0.42, 0.58, sz * 0.095, { r: 0.01, ...ns }));
    }
    const w = group(); w.add(g);
    return w;
  },
  // 诺诺伊的工作台：台钳、图纸、台灯和一只修到一半的小纸鹤
  n_bench() {
    const g = group();
    g.add(box(1.8, 0.1, 0.8, '#c99d77', 0, 0.74, 0, { r: 0.03 }));
    for (const [x, z] of [[-0.8, 0.3], [0.8, 0.3], [-0.8, -0.3], [0.8, -0.3]]) g.add(box(0.1, 0.76, 0.1, '#a67c58', x, 0, z, { r: 0.03 }));
    g.add(box(1.5, 0.06, 0.6, '#b3855f', 0, 0.2, 0, { r: 0.02 }));
    g.add(box(0.4, 0.26, 0.4, '#3d4f7a', -0.5, 0.26, 0, { r: 0.05 }));
    g.add(cbox(0.6, 0.02, 0.44, '#cfe6fb', 0.1, 0.845, 0.04, { r: 0.008, ry: 0.15 }));
    for (const [x, z, w] of [[0.02, 0.0, 0.3], [0.12, 0.1, 0.2], [0.2, -0.08, 0.24]]) g.add(cbox(w, 0.006, 0.012, '#ffffff', x, 0.858, z, { ry: 0.15, ...ns }));
    g.add(cbox(0.2, 0.14, 0.16, '#8a8f9c', -0.68, 0.84, 0.18, { r: 0.03 }));
    g.add(cbox(0.06, 0.1, 0.24, '#5b6272', -0.68, 0.98, 0.18, { r: 0.02 }));
    g.add(cyl(0.08, 0.1, 0.04, '#e8425e', 0.68, 0.84, -0.2, { seg: 10 }));
    g.add(cbox(0.03, 0.4, 0.03, '#e8425e', 0.68, 0.88, -0.2, { rz: 0.3 }));
    g.add(cbox(0.2, 0.08, 0.14, '#e8425e', 0.58, 1.26, -0.2, { r: 0.04, rz: 0.3 }));
    g.add(cbox(0.12, 0.03, 0.1, glow('#fff3c4', '#ffd76a', 0.6, 2.2), 0.56, 1.22, -0.2, { r: 0.01, ...ns }));
    g.add(cbox(0.26, 0.08, 0.12, '#ffffff', -0.2, 0.86, -0.18, { r: 0.03 }));
    g.add(cbox(0.14, 0.04, 0.04, '#ffffff', -0.06, 0.94, -0.18, { r: 0.012, rz: 0.7 }));
    g.add(cbox(0.12, 0.012, 0.22, '#ffffff', -0.2, 0.91, -0.18, { r: 0.006 }));
    const gm = mat('#d9b46a', { rough: 0.3, metal: 0.5 });
    for (const [x, z] of [[0.36, 0.24], [0.5, 0.16]]) g.add(cyl(0.07, 0.07, 0.03, gm, x, 0.84, z, { seg: 8 }));
    return g;
  },
  // 拼布懒人沙发：一只大大的豆袋，几块不同花色的布拼起来
  n_bean() {
    const g = group(0, 0.2, 0);
    g.add(cbox(1.1, 0.4, 1.0, '#ffd0de', 0, 0, 0, { r: 0.18 }));
    g.add(cbox(1.0, 0.56, 0.5, '#ffc2d6', 0, 0.26, -0.3, { r: 0.2 }));
    g.add(cbox(0.5, 0.06, 0.46, '#cfe6fb', -0.24, 0.38, 0.16, { r: 0.03 }));
    g.add(cbox(0.46, 0.06, 0.46, '#ffe9a8', 0.26, 0.38, 0.16, { r: 0.03 }));
    g.add(cbox(0.42, 0.06, 0.26, '#c9ecd2', -0.2, 0.55, -0.3, { r: 0.03 }));
    g.add(cbox(0.4, 0.06, 0.26, '#ffffff', 0.24, 0.55, -0.3, { r: 0.03 }));
    g.add(cbox(0.34, 0.3, 0.14, '#fff6ea', 0.0, 0.48, -0.08, { r: 0.1, rx: -0.3 }));
    g.add(cbox(0.1, 0.1, 0.02, '#e8425e', 0, 0.5, 0.0, { r: 0.02, rz: 0.78, rx: -0.3 }));
    const w = group(); w.add(g);
    return w;
  },
  hammock() {
    const g = group();
    for (const side of [-1, 1]) {
      const x = side * 0.82;
      g.add(cyl(0.06, 0.075, 1.34, WOOD_D, x, 0, 0), cyl(0.17, 0.2, 0.06, WOOD_D, x, 0, 0), sph(0.085, '#ffd0de', x, 1.37, 0), torus(0.075, 0.018, '#fff6ea', x, 1.12, 0, { rx: Math.PI / 2 }));
      g.add(cbox(0.05, 0.05, 0.6, WOOD, side * 0.67, 0.89, 0, { r: 0.02 }));
      for (const z of [-0.22, 0, 0.22]) g.add(cbox(0.25, 0.014, 0.014, '#fff6ea', side * 0.735, 1.0, z * 0.55, { r: 0.005, ry: side * z * 1.5, rz: side * 0.98, ...ns }));
    }
    // 布面顺着吊挂的弧线一段段弯下去，两侧是米白花边
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) / 4, x = u * 0.62, y = 0.65 + 0.22 * u * u, tilt = Math.atan(0.44 * u / 0.62);
      g.add(cbox(0.17, 0.045, 0.56, i % 2 ? '#fff6ea' : '#ffb3cb', x, y, 0, { r: 0.018, rz: tilt }));
      for (const z of [-0.3, 0.3]) g.add(sph(0.045, '#fffdf8', x, y - 0.03, z, ns));
    }
    g.add(cbox(0.24, 0.12, 0.38, '#cfe6fb', -0.44, 0.81, 0, { r: 0.055, rz: -0.36 }));
    return g;
  },
  pond() {
    const g = group();
    g.add(box(1.8, 0.1, 1.8, '#cdb08c', 0, 0, 0, { r: 0.045 }), cbox(1.56, 0.06, 1.56, mat('#9be0f0', { rough: 0.12, opacity: 0.9 }), 0, 0.12, 0, { r: 0.028, cast: false, receive: false }));
    // 一圈大小不一的鹅卵石
    for (let i = 0; i < 24; i++) {
      const t = i / 24 * 4, side = Math.floor(t), u = (t - side) * 1.62 - 0.81, s = 1 + (i * 7 % 5) * 0.1;
      const [x, z] = [[u, 0.81], [0.81, -u], [-u, -0.81], [-0.81, u]][side];
      const stone = sph(0.12, ['#f1e9df', '#ddd2c5', '#e8dce3', '#d8dde6'][i % 4], x, 0.12, z); stone.scale.set(s, 0.72, s); g.add(stone);
    }
    for (const [x, z, r, a] of [[-0.42, -0.2, 0.2, 0.4], [0.36, 0.34, 0.17, 2], [0.46, -0.42, 0.13, 4], [-0.12, 0.44, 0.12, 1]]) {
      g.add(cyl(r, r, 0.022, '#8fd694', x, 0.155, z, { cast: false }), cbox(r * 1.1, 0.01, 0.018, '#b3e6ab', x, 0.178, z, { ry: a, ...ns }), cbox(r * 1.1, 0.01, 0.018, '#b3e6ab', x, 0.178, z, { ry: a + 1.4, ...ns }));
    }
    for (const [x, z, s] of [[-0.42, -0.2, 0.15], [0.36, 0.34, 0.12]]) {
      const lotus = flower(s, '#ffd0de', '#ffe27a', x, 0.2, z, 8), core = flower(s * 0.66, '#ffb3cb', '#ffe27a', x, 0.24, z, 5); g.add(lotus, core);
    }
    for (const [x, z, a, c] of [[0.02, -0.12, 0.7, '#ff9a6a'], [0.12, 0.04, 2.4, '#ffffff']]) {
      const fish = group(x, 0.152, z); fish.rotation.y = a; const body = sph(0.06, c, 0, 0, 0, ns); body.scale.set(0.7, 0.2, 1.7); fish.add(body, leaf(0.09, 0.09, c, 0, 0, -0.09, Math.PI, 0)); g.add(fish);
    }
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  garden_table() {
    const g = group(), cane = '#dcb589', caneDark = '#c79c70';
    g.add(cyl(0.46, 0.46, 0.07, cane, 0, 0.72, 0), torus(0.46, 0.03, caneDark, 0, 0.75, 0, { rx: Math.PI / 2 }), cyl(0.4, 0.4, 0.012, '#f0d6b4', 0, 0.785, 0, ns));
    for (const r of [0.13, 0.22, 0.31]) g.add(torus(r, 0.009, caneDark, 0, 0.798, 0, { rx: Math.PI / 2, ...ns }));
    g.add(cyl(0.2, 0.27, 0.72, cane, 0, 0, 0));
    for (const [y, r] of [[0.04, 0.275], [0.22, 0.255], [0.4, 0.235], [0.58, 0.22]]) g.add(torus(r, 0.016, caneDark, 0, y, 0, { rx: Math.PI / 2 }));
    // 四把藤编圈椅围着桌子，各自朝向桌心
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, c = group(Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95);
      c.rotation.y = a + Math.PI;
      legs(c, 0.13, 0.13, 0.36, caneDark, 0.026);
      c.add(cyl(0.21, 0.19, 0.08, cane, 0, 0.34, 0), cyl(0.18, 0.18, 0.06, i % 2 ? '#ffb3cb' : '#cdeadb', 0, 0.41, 0));
      for (let k = 0; k < 7; k++) { const b = Math.PI + (k - 3) * 0.42; c.add(cyl(0.015, 0.015, 0.3 - Math.abs(k - 3) * 0.035, cane, Math.sin(b) * 0.2, 0.4, Math.cos(b) * 0.2)); }
      for (let k = 0; k < 6; k++) { const b = Math.PI + (k - 2.5) * 0.42, h = 0.69 - Math.abs(k - 2.5) * 0.035; c.add(cbox(0.1, 0.045, 0.045, caneDark, Math.sin(b) * 0.2, h, Math.cos(b) * 0.2, { r: 0.02, ry: b })); }
      g.add(c);
    }
    // 冰镇花果茶
    g.add(cyl(0.075, 0.065, 0.2, mat('#ffd9b0', { opacity: 0.82, rough: 0.2 }), 0, 0.8, 0, { cast: false }), torus(0.06, 0.013, '#ffffff', 0.09, 0.9, 0), sph(0.035, '#ff9a6a', 0, 0.99, 0, ns));
    for (const [x, z, c] of [[0.22, 0.12, '#ffb3cb'], [-0.2, 0.14, '#ffe27a'], [0.04, -0.24, '#cdeadb']]) g.add(cyl(0.04, 0.032, 0.1, c, x, 0.8, z), cyl(0.006, 0.006, 0.14, '#ffffff', x + 0.01, 0.84, z, { rz: -0.2, ...ns }));
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  wardrobe() {
    // 柜体（含柜脚和顶冠）是第一个子节点：外廓固定 1.74 × 2.55，门板和花藤都贴在它的高度以内
    const g = group(), body = group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.add(sph(0.07, '#e7c676', sx * 0.7, 0.07, sz * 0.2));
    body.add(box(1.66, 0.16, 0.58, '#ffe2cf', 0, 0.09, 0, { r: 0.05 }), box(1.6, 2.1, 0.52, '#fff6ea', 0, 0.2, 0, { r: 0.05 }), box(1.74, 0.12, 0.62, '#ffe2cf', 0, 2.27, 0, { r: 0.05 }));
    // 顶上一道弧形花冠
    for (let i = -3; i <= 3; i++) body.add(cbox(0.22, 0.2 - Math.abs(i) * 0.03, 0.1, '#fff6ea', i * 0.19, 2.45 - Math.abs(i) * 0.018, 0.2, { r: 0.05 }));
    g.add(body);
    const crest = flower(0.115, '#ff9fbd', '#ffe9a8', 0, 2.42, 0.265); crest.rotation.x = Math.PI / 2; g.add(crest);
    for (const side of [-1, 1]) {
      const x = side * 0.395;
      g.add(cbox(0.76, 1.52, 0.05, '#ffd0de', x, 1.44, 0.265, { r: 0.03 }), cbox(0.6, 1.34, 0.03, '#fff0f4', x, 1.44, 0.285, { r: 0.03, ...ns }));
      g.add(cyl(0.022, 0.022, 0.16, '#e7c676', side * 0.08, 1.34, 0.315), leaf(0.28, 0.1, '#b3e6ab', side * 0.09, 2.42, 0.255, side * 1.5, 0.05));
      // 门板上立体的花藤
      for (let k = 0; k < 6; k++) {
        const y = 0.9 + k * 0.205, dx = x + Math.sin(k * 1.35) * 0.12 * side;
        g.add(cbox(0.026, 0.23, 0.02, '#a9d8a6', dx, y + 0.06, 0.305, { r: 0.009, rz: Math.cos(k * 1.35) * -0.5 * side, ...ns }));
        const sprig = group(dx, y, 0.31); sprig.rotation.x = Math.PI / 2;
        sprig.add(k % 2 ? leaf(0.15, 0.075, '#9fd9a0', 0, 0, 0, (k % 4 === 1 ? 1 : -1) * 1.9, 0.1) : flower(0.075, ['#ff9fbd', '#ffffff', '#d9ccf7'][k / 2], '#ffe27a')); g.add(sprig);
      }
      g.add(cbox(0.74, 0.36, 0.05, '#ffd0de', x, 0.46, 0.265, { r: 0.03 }), cbox(0.58, 0.22, 0.03, '#fff0f4', x, 0.46, 0.285, { r: 0.03, ...ns }), knob(x - 0.13, 0.46, 0.315), knob(x + 0.13, 0.46, 0.315));
    }
    // 背板也做了镶边：老存档里有人把旧衣柜转了 180 度摆
    g.add(cbox(1.42, 1.86, 0.03, '#ffe2cf', 0, 1.27, -0.262, { r: 0.012 }), cbox(1.26, 1.7, 0.03, '#fff6ea', 0, 1.27, -0.272, { r: 0.012, ...ns }));
    return g;
  },
  ottoman() {
    const g = group();
    legs(g, 0.23, 0.21, 0.14, '#d2a67e', 0.045);
    g.add(cyl(0.38, 0.37, 0.28, '#cfe6fb', 0, 0.1, 0), torus(0.375, 0.028, '#ffffff', 0, 0.36, 0, { rx: Math.PI / 2 }), torus(0.372, 0.02, '#ffffff', 0, 0.12, 0, { rx: Math.PI / 2 }));
    const top = sph(0.37, '#ffd0de', 0, 0.39, 0); top.scale.y = 0.38; g.add(top);
    g.add(sph(0.032, '#ffffff', 0, 0.525, 0, ns));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(sph(0.018, '#ffffff', Math.sin(a) * 0.2, 0.505, Math.cos(a) * 0.2, ns), cbox(0.012, 0.2, 0.012, '#b7d3ec', Math.sin(a) * 0.378, 0.24, Math.cos(a) * 0.378, { r: 0.005, ...ns })); }
    return g;
  },
  sideboard() {
    const g = group();
    legs(g, 0.76, 0.2, 0.18, '#d2a67e', 0.05);
    g.add(box(1.76, 0.12, 0.56, '#fff6ea', 0, 0.16, 0, { r: 0.035 }), box(1.76, 0.1, 0.56, '#fff6ea', 0, 0.8, 0, { r: 0.035 }), cbox(1.72, 0.6, 0.05, '#ffe2cf', 0, 0.54, -0.25, { r: 0.02 }), box(1.88, 0.08, 0.66, '#ffd0de', 0, 0.88, 0, { r: 0.035 }));
    for (const x of [-0.84, -0.3, 0.3, 0.84]) g.add(box(0.07, 0.62, 0.52, '#fff6ea', x, 0.22, 0, { r: 0.02 }));
    // 中间两层摆盘，两侧木门，玻璃罩在盘子前面
    g.add(box(0.56, 0.03, 0.44, '#fff6ea', 0, 0.52, 0, { r: 0.01 }));
    for (const [x, y, c] of [[-0.13, 0.4, '#ffb3cb'], [0.13, 0.4, '#cfe6fb'], [-0.13, 0.68, '#cdeadb'], [0.13, 0.68, '#ffe9a8']]) g.add(cyl(0.11, 0.11, 0.022, '#ffffff', x, y, -0.06, { rx: Math.PI / 2 - 0.2 }), torus(0.085, 0.013, c, x, y, -0.04, { rx: -0.2, ...ns }));
    g.add(cbox(0.54, 0.56, 0.016, mat('#dff3ff', { opacity: 0.3, rough: 0.12 }), 0, 0.53, 0.255, { r: 0.006, cast: false }), cbox(0.03, 0.58, 0.03, '#ffffff', 0, 0.53, 0.262, { r: 0.01 }));
    for (const side of [-1, 1]) {
      g.add(cbox(0.5, 0.58, 0.045, '#ffffff', side * 0.57, 0.53, 0.262, { r: 0.03 }), cbox(0.36, 0.44, 0.03, '#fff0f4', side * 0.57, 0.53, 0.278, { r: 0.03, ...ns }), heart(0.13, '#ffb3cb', side * 0.57, 0.53, 0.3), knob(side * 0.36, 0.53, 0.3), knob(side * 0.05, 0.53, 0.29, 0.02));
    }
    // 台面：插花、茶壶和一座点心架
    g.add(cyl(0.1, 0.075, 0.2, '#cfe6fb', -0.58, 0.96, 0), bouquet(-0.58, 1.1, 0, ['#ff9fbd', '#ffffff', '#ffe27a', '#d9ccf7', '#ffb3cb'], 1.15));
    const belly = sph(0.13, '#b9a4f2', 0, 1.07, 0.02); belly.scale.y = 0.86;
    g.add(belly, cyl(0.06, 0.065, 0.022, '#fff6ea', 0, 1.17, 0.02), sph(0.024, '#e7c676', 0, 1.21, 0.02), torus(0.055, 0.014, '#b9a4f2', 0.14, 1.07, 0.02), cyl(0.015, 0.026, 0.14, '#b9a4f2', -0.15, 1.03, 0.02, { rz: 0.8 }));
    g.add(cyl(0.18, 0.18, 0.02, '#ffffff', 0.56, 0.98, 0), cyl(0.11, 0.11, 0.02, '#ffffff', 0.56, 1.16, 0), cyl(0.013, 0.013, 0.3, '#e7c676', 0.56, 0.98, 0), sph(0.025, '#e7c676', 0.56, 1.29, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(sph(0.045, ['#ffb3cb', '#fff3c4', '#cdeadb'][i % 3], 0.56 + Math.sin(a) * 0.115, 1.03, Math.cos(a) * 0.115)); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; g.add(sph(0.036, '#e8788c', 0.56 + Math.sin(a) * 0.06, 1.21, Math.cos(a) * 0.06)); }
    mergeStatic(g, [], { bakeColors: true });
    return g;
  },
  // 甜心蜂箱（I2）：奶油黄圆角层叠木箱与蜂蜜滴落装饰，带两只轻盈环绕的小蜜蜂
  beehive() {
    const g = group();
    for (const [x, z] of [[-0.24, -0.2], [0.24, -0.2], [-0.24, 0.2], [0.24, 0.2]]) g.add(box(0.08, 0.28, 0.08, WOOD_D, x, 0, z, { r: 0.02 }));
    g.add(box(0.68, 0.32, 0.58, '#fff4d2', 0, 0.24, 0, { r: 0.08 }));
    g.add(box(0.62, 0.3, 0.54, '#ffe596', 0, 0.54, 0, { r: 0.08 }));
    g.add(cbox(0.76, 0.16, 0.66, '#f6b94e', 0, 0.88, 0, { r: 0.07 }));
    g.add(cbox(0.16, 0.16, 0.06, '#5b4232', 0, 0.44, 0.28, { r: 0.07 }));
    g.add(cbox(0.24, 0.06, 0.14, WOOD, 0, 0.33, 0.32, { r: 0.02 }));
    const bees = [-1, 1].map((s, i) => {
      const b = group(s * 0.38, 0.95 + i * 0.14, 0.18);
      b.add(cbox(0.11, 0.08, 0.08, '#ffd24f', 0, 0, 0, { r: 0.035 }));
      b.add(cbox(0.03, 0.085, 0.085, '#4a3b32', 0, 0, 0, { r: 0.01 }));
      b.add(cbox(0.05, 0.04, 0.13, WHITE, 0, 0.05, 0, { r: 0.015, ...ns }));
      g.add(b);
      return b;
    });
    g.userData.tick = (t) => bees.forEach((b, i) => {
      const a = t * 2.2 + i * Math.PI;
      b.position.set(Math.cos(a) * 0.38, 0.96 + Math.sin(t * 4 + i) * 0.06, Math.sin(a) * 0.34);
      b.rotation.y = -a;
    });
    return g;
  },
  // 大喵稻草人（I2）：戴草帽、穿背带裤的圆角方块大喵守护者
  scarecrow() {
    const g = group();
    g.add(cyl(0.28, 0.32, 0.08, WOOD_D, 0, 0, 0, { seg: 14 }));
    g.add(box(0.09, 1.35, 0.09, WOOD, 0, 0.06, 0, { r: 0.03 }));
    g.add(cbox(0.92, 0.08, 0.08, WOOD, 0, 0.92, 0, { r: 0.03 }));
    g.add(cbox(0.46, 0.44, 0.32, '#8fb8ed', 0, 0.78, 0, { r: 0.12 }));
    g.add(cbox(0.52, 0.22, 0.24, '#ff9fbd', 0, 0.94, 0, { r: 0.08 }));
    g.add(cbox(0.44, 0.38, 0.38, '#fffaf2', 0, 1.24, 0, { r: 0.14 }));
    for (const sx of [-1, 1]) {
      g.add(frustum(0.03, 0.14, 0.14, '#f6c85f', sx * 0.15, 1.44, 0, { sz: 0.6 }));
      g.add(cbox(0.05, 0.03, 0.02, '#4a3b32', sx * 0.1, 1.26, 0.195, { r: 0.01, ...ns }));
      g.add(cbox(0.06, 0.03, 0.02, '#ffb3cb', sx * 0.15, 1.2, 0.195, { r: 0.01, ...ns }));
    }
    g.add(cyl(0.38, 0.42, 0.06, '#f2cc76', 0, 1.42, 0, { seg: 16 }));
    g.add(cyl(0.22, 0.25, 0.16, '#f2cc76', 0, 1.48, 0, { seg: 16 }));
    g.add(cyl(0.23, 0.255, 0.04, '#e84868', 0, 1.49, 0, { seg: 16 }));
    return g;
  },
  // 青苔汀步石（J2）：自然错落的圆润石板配嫩绿青苔，under 层可走人可叠放
  step_moss() {
    const g = group();
    g.add(cbox(0.56, 0.045, 0.44, STONE, -0.08, 0.022, -0.06, { r: 0.14, ry: 0.2, ...ns }));
    g.add(cbox(0.38, 0.04, 0.32, STONE_D, 0.18, 0.02, 0.18, { r: 0.11, ry: -0.35, ...ns }));
    g.add(cbox(0.18, 0.05, 0.14, LEAF, -0.22, 0.03, 0.12, { r: 0.05, ...ns }));
    g.add(cbox(0.14, 0.045, 0.12, LEAF_L, 0.22, 0.028, -0.14, { r: 0.04, ...ns }));
    return g;
  },
  // 大喵圆绒垫（J2，1×1）
  rug_cat() {
    const g = group();
    g.add(cyl(0.44, 0.44, 0.03, '#fff6e4', 0, 0, 0, { seg: 20, ...ns }));
    g.add(cyl(0.38, 0.38, 0.034, '#ffe5a3', 0, 0.002, 0, { seg: 20, ...ns }));
    for (const sx of [-1, 1]) {
      g.add(cbox(0.16, 0.032, 0.16, '#f6c85f', sx * 0.26, 0.016, -0.28, { r: 0.05, ry: sx * 0.35, ...ns }));
      g.add(cbox(0.08, 0.036, 0.05, '#ff9fbd', sx * 0.18, 0.019, 0.06, { r: 0.02, ...ns }));
    }
    return g;
  },
  // 云朵长绒毯（J2，2×1）
  rug_cloud() {
    const g = group();
    g.add(cbox(1.76, 0.03, 0.84, '#d8eeff', 0, 0.015, 0, { r: 0.26, ...ns }));
    g.add(cbox(1.52, 0.035, 0.64, WHITE, 0, 0.019, 0, { r: 0.22, ...ns }));
    for (const x of [-0.46, 0, 0.46]) g.add(cbox(0.46, 0.038, 0.46, '#fffaf4', x, 0.021, 0, { r: 0.18, ...ns }));
    return g;
  },
  // 花瓣茶几毯（J2，2×2）
  rug_petal() {
    const g = group();
    g.add(cbox(1.82, 0.028, 1.82, '#ffd6e5', 0, 0.014, 0, { r: 0.36, ...ns }));
    g.add(cbox(1.48, 0.032, 1.48, '#fff3f7', 0, 0.018, 0, { r: 0.28, ...ns }));
    g.add(cyl(0.32, 0.32, 0.036, '#ffe27a', 0, 0.002, 0, { seg: 18, ...ns }));
    return g;
  },
  // 樱花编织大毯（J2，3×3）
  rug_sakura() {
    const g = group();
    g.add(cbox(2.82, 0.028, 2.82, '#ffc2d6', 0, 0.014, 0, { r: 0.32, ...ns }));
    g.add(cbox(2.48, 0.032, 2.48, '#fff7fa', 0, 0.017, 0, { r: 0.24, ...ns }));
    g.add(cbox(1.68, 0.035, 1.68, '#ffe6ef', 0, 0.019, 0, { r: 0.18, ...ns }));
    for (const [x, z] of [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) {
      g.add(cbox(0.24, 0.038, 0.24, '#ff8fb1', x, 0.021, z, { r: 0.08, ry: Math.PI / 4, ...ns }));
    }
    return g;
  },
  // 玻璃插花瓶（J3，1×1）：通透圆角玻璃瓶 + 原木小底座 + 可切换插花
  flower_vase() {
    const g = group();
    g.add(cyl(0.26, 0.28, 0.06, WOOD, 0, 0, 0, { seg: 16 }));
    const glass = mat('#d8f2ff', { rough: 0.15, opacity: 0.72, transparent: true });
    g.add(cyl(0.18, 0.22, 0.34, glass, 0, 0.06, 0, { seg: 16 }));
    g.add(cyl(0.12, 0.18, 0.14, glass, 0, 0.4, 0, { seg: 16 }));
    g.add(torus(0.12, 0.025, '#ffffff', 0, 0.54, 0, { rx: Math.PI / 2 }));
    const holder = group(0, 0.18, 0);
    holder.name = 'vase-flower-holder';
    holder.add(vaseBouquet('rose'));
    g.add(holder);
    return g;
  },
  // 回忆画架（J3，1×1）：原木三角画架 + 暖暖小镇风景相框（支持切换画作主题）
  photo_frame() {
    const g = group();
    for (const sx of [-1, 1]) g.add(box(0.06, 1.38, 0.06, WOOD_D, sx * 0.26, 0, 0.08, { r: 0.02, rz: -sx * 0.08, rx: -0.14 }));
    g.add(box(0.06, 1.32, 0.06, WOOD_D, 0, 0, -0.24, { r: 0.02, rx: 0.24 }));
    g.add(cbox(0.72, 0.06, 0.12, WOOD, 0, 0.58, 0.14, { r: 0.02 }));
    const canvas = group(0, 0.92, 0.08);
    canvas.name = 'frame-canvas';
    canvas.rotation.x = -0.14;
    const border = cbox(0.68, 0.56, 0.06, '#fff8ee', 0, 0, 0, { r: 0.04 });
    border.name = 'frame-border';
    canvas.add(border);
    const sky = cbox(0.58, 0.46, 0.02, '#bfe6ff', 0, 0, 0.032, { r: 0.02, ...ns });
    sky.name = 'frame-sky';
    const hill = cbox(0.56, 0.18, 0.025, '#98de9b', 0, -0.13, 0.036, { r: 0.02, ...ns });
    hill.name = 'frame-hill';
    const sun = cbox(0.14, 0.14, 0.03, '#ffe066', 0.16, 0.1, 0.04, { r: 0.05, ...ns });
    sun.name = 'frame-sun';
    canvas.add(sky, hill, sun);
    g.add(canvas);
    return g;
  },
};

// 巨大作物摆件共用成熟作物模型，缩放只发生在摆件本身，不复制纹理或材质。
for (const cropId of ['pumpkin', 'sunflower', 'rose', 'moonflower']) HOUSE_FURNITURE_INDOOR_BUILD['giant_' + cropId] = () => {
  const g = group();
  const base = cbox(0.72, 0.12, 0.72, '#d2a67e', 0, 0.06, 0, { r: 0.08 });
  const crop = cropModel(cropId, 3, { fine: true });
  crop.position.y = 0.08;
  crop.scale.setScalar(2.45);
  g.add(base, crop);
  g.userData.giantCrop = cropId;
  return g;
};
