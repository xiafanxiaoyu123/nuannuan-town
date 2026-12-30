// 角色发型、头饰与背饰 3D 部件构建器（从 character.js 拆分）
import { cbox, box, cyl, frustum, sph, torus, group, mat } from '../core/kit.js';
import { bowPair, butterflyWing, rose } from './clothing-shapes.js';
import { petalBlade } from './soft-shapes.js';
import { SEASON_ACC, SEASON_BACK, SEASON_HAIR } from './clothing-season-parts.js';

const ns = { cast: false, receive: false };

// ————————————————— 发型 —————————————————
export function buildHair(g, def, refs) {
  const c = def.color, s = def.shade || c, style = def.hair;
  const sw = (node, amt, baseZ) => refs.hairSwing.push({ node, amt, baseZ });
  // 头顶 + 后脑 + 两鬓 + 刘海：所有发型共用
  g.add(cbox(0.86, 0.27, 0.8, c, 0, 0.245, -0.02, { r: 0.1 }));
  g.add(cbox(0.86, style === 'short' ? 0.46 : 0.6, 0.16, c, 0, style === 'short' ? 0.12 : 0.05, -0.36, { r: 0.07 }));
  g.add(cbox(0.1, 0.46, 0.46, c, -0.41, 0.07, -0.13, { r: 0.045 }));
  g.add(cbox(0.1, 0.46, 0.46, c, 0.41, 0.07, -0.13, { r: 0.045 }));
  if (def.fringe === 'swept') { // 偏分刘海：分线在一侧，长的一片斜着扫过额头、垂到另一侧眼睛上方，头顶有几撮翘起的碎发
    g.add(cbox(0.32, 0.19, 0.08, c, -0.25, 0.1, 0.365, { r: 0.04, rz: 0.28 }));
    g.add(cbox(0.3, 0.16, 0.08, c, 0.03, 0.135, 0.37, { r: 0.04, rz: 0.3 }));
    g.add(cbox(0.2, 0.11, 0.07, c, 0.27, 0.16, 0.362, { r: 0.03, rz: -0.36 }));
    // 两缕垂下来的发丝：一缕落在两眼之间，一缕贴着外眼角
    g.add(cbox(0.065, 0.2, 0.06, s, -0.045, 0.035, 0.374, { r: 0.025, rz: 0.3 }));
    g.add(cbox(0.075, 0.22, 0.06, s, -0.335, 0.0, 0.368, { r: 0.028, rz: 0.2 }));
    g.add(cbox(0.1, 0.2, 0.1, c, 0.39, 0.09, 0.32, { r: 0.04 }));
    g.add(cbox(0.1, 0.3, 0.1, c, -0.4, 0.03, 0.3, { r: 0.04 }));
    for (const [x, z, rz, rx] of [[0.14, 0.12, -0.5, 0.2], [-0.08, -0.02, 0.4, -0.2], [0.26, -0.14, -0.7, 0], [-0.24, 0.16, 0.6, 0.3]]) g.add(cbox(0.15, 0.08, 0.13, c, x, 0.375, z, { r: 0.035, rz, rx }));
  } else {
    g.add(cbox(0.3, 0.13, 0.07, c, -0.2, 0.1, 0.36, { r: 0.03, rz: 0.12 }));
    g.add(cbox(0.3, 0.13, 0.07, c, 0.2, 0.1, 0.36, { r: 0.03, rz: -0.12 }));
    g.add(cbox(0.16, 0.1, 0.07, c, 0, 0.115, 0.365, { r: 0.03 }));
    const lockLen = style === 'short' ? 0.2 : 0.34;
    g.add(cbox(0.11, lockLen, 0.1, c, -0.37, 0.17 - lockLen / 2, 0.33, { r: 0.04 }));
    g.add(cbox(0.11, lockLen, 0.1, c, 0.37, 0.17 - lockLen / 2, 0.33, { r: 0.04 }));
  }
  g.add(cbox(0.34, 0.035, 0.02, '#ffffff', -0.1, 0.27, 0.385, { r: 0.01, opacity: 0.58, ...ns }));
  g.add(cbox(0.13, 0.026, 0.02, '#ffffff', 0.18, 0.258, 0.384, { r: 0.008, opacity: 0.46, rz: -0.08, ...ns }));
  g.add(cbox(0.42, 0.03, 0.02, '#ffffff', 0, 0.28, -0.405, { r: 0.01, opacity: 0.38, ...ns }));

  const swing = group(0, -0.16, -0.38);
  g.add(swing); sw(swing, 1);
  const nape = () => swing.add(cbox(0.8, 0.14, 0.14, c, 0, -0.06, 0.02, { r: 0.05 }));

  if (style === 'long' || style === 'curl' || style === 'halfup') {
    swing.add(cbox(0.82, 0.66, 0.16, c, 0, -0.3, 0, { r: 0.07 }));
    swing.add(cbox(0.66, 0.16, 0.15, s, 0, -0.62, 0, { r: 0.06 }));
    for (const sx of [-1, 1]) {
      const strand = group(sx * 0.43, 0.02, 0.14);
      strand.add(cbox(0.12, 0.5, 0.15, c, 0, -0.3, 0, { r: 0.05 }));
      strand.add(cbox(0.1, 0.1, 0.13, s, 0, -0.56, 0, { r: 0.04 }));
      g.add(strand); sw(strand, 0.5);
    }
  }
  if (style === 'curl') {
    for (const sx of [-1, 1]) {
      const curl = group(sx * 0.47, -0.3, -0.2);
      for (let i = 0; i < 4; i++) curl.add(cbox(0.2, 0.17, 0.2, i % 2 ? s : c, (i % 2 ? 0.035 : -0.035) * sx, -i * 0.15, 0, { r: 0.07, ry: i * 0.5 }));
      g.add(curl); sw(curl, 0.7);
    }
    for (let i = -1; i <= 1; i++) swing.add(cbox(0.24, 0.2, 0.22, i ? c : s, i * 0.26, -0.7, -0.01, { r: 0.08 }));
  }
  if (style === 'wavy') { // 及肩波浪：发尾一排错落的小方块往外翘
    swing.add(cbox(0.84, 0.4, 0.17, c, 0, -0.17, 0, { r: 0.07 }));
    for (let i = 0; i < 5; i++) swing.add(cbox(0.2, 0.18, 0.2, i % 2 ? s : c, -0.34 + i * 0.17, -0.4, i % 2 ? -0.05 : 0.03, { r: 0.07 }));
    for (const sx of [-1, 1]) {
      const st = group(sx * 0.43, 0.0, 0.1);
      st.add(cbox(0.13, 0.36, 0.2, c, 0, -0.2, 0, { r: 0.05 }));
      st.add(cbox(0.17, 0.15, 0.2, s, sx * 0.04, -0.42, 0.02, { r: 0.06 }));
      g.add(st); sw(st, 0.5);
    }
  }
  if (style === 'twin') {
    nape();
    for (const sx of [-1, 1]) {
      const tail = group(sx * 0.47, 0.2, -0.12);
      tail.add(cbox(0.14, 0.12, 0.16, def.tie || s, 0, 0, 0, { r: 0.04 }));
      tail.add(cbox(0.24, 0.5, 0.24, c, sx * 0.1, -0.3, 0, { r: 0.09 }));
      tail.add(cbox(0.2, 0.26, 0.2, c, sx * 0.13, -0.62, 0, { r: 0.08 }));
      tail.add(cbox(0.13, 0.14, 0.13, s, sx * 0.15, -0.8, 0, { r: 0.05 }));
      tail.rotation.z = sx * 0.12; g.add(tail); sw(tail, 0.9, sx * 0.12);
    }
  }
  if (style === 'lowtwin') { // 低双马尾：从耳后垂到身前的两束长发
    nape();
    for (const sx of [-1, 1]) {
      const tail = group(sx * 0.4, -0.22, -0.08);
      tail.add(cbox(0.13, 0.09, 0.15, def.tie || s, 0, 0, 0, { r: 0.04 }));
      tail.add(cbox(0.19, 0.5, 0.19, c, sx * 0.02, -0.3, 0.04, { r: 0.07 }));
      tail.add(cbox(0.16, 0.3, 0.16, c, sx * 0.03, -0.66, 0.06, { r: 0.06 }));
      tail.add(cbox(0.11, 0.12, 0.11, s, sx * 0.03, -0.84, 0.07, { r: 0.04 }));
      g.add(tail); sw(tail, 0.6);
    }
  }
  if (style === 'bob' || style === 'curlbob') {
    swing.add(cbox(0.86, 0.26, 0.2, c, 0, -0.13, 0.02, { r: 0.08 }));
    for (const sx of [-1, 1]) {
      g.add(cbox(0.13, 0.3, 0.52, c, sx * 0.4, -0.24, -0.1, { r: 0.05 }));
      g.add(cbox(0.1, 0.14, 0.12, s, sx * 0.36, -0.3, 0.2, { r: 0.04 }));
    }
    if (style === 'curlbob') {
      for (let i = 0; i < 5; i++) swing.add(cbox(0.2, 0.18, 0.2, i % 2 ? s : c, -0.36 + i * 0.18, -0.28, i % 2 ? -0.03 : 0.04, { r: 0.08 }));
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) g.add(cbox(0.17, 0.17, 0.17, i % 2 ? c : s, sx * 0.45, -0.34, -0.3 + i * 0.2, { r: 0.07 }));
      g.add(cbox(0.2, 0.16, 0.2, s, -0.3, 0.38, 0.1, { r: 0.07 }));
      g.add(cbox(0.18, 0.15, 0.18, c, 0.28, 0.39, -0.1, { r: 0.07 }));
    }
  }
  if (style === 'updo') { // 盘发：后脑一个发髻，鬓角短
    nape();
    g.add(cbox(0.34, 0.3, 0.3, c, 0, 0.3, -0.5, { r: 0.12 }));
    g.add(cbox(0.2, 0.1, 0.2, s, 0, 0.47, -0.5, { r: 0.05 }));
  }
  if (style === 'short') {
    g.add(cbox(0.18, 0.12, 0.18, s, 0.22, 0.39, -0.12, { r: 0.05, rz: -0.3 }));
    g.add(cbox(0.16, 0.1, 0.16, c, -0.2, 0.39, 0.05, { r: 0.05, rz: 0.3 }));
  }
  if (style === 'halfup') { // 半扎发：长发 + 头顶两侧的小发束
    for (const sx of [-1, 1]) {
      g.add(cbox(0.13, 0.1, 0.13, def.tie || s, sx * 0.4, 0.4, -0.06, { r: 0.04 }));
      g.add(cbox(0.17, 0.17, 0.17, c, sx * 0.47, 0.42, -0.06, { r: 0.07 }));
      const t = group(sx * 0.5, 0.36, -0.06, cbox(0.12, 0.34, 0.12, c, 0, -0.17, 0, { r: 0.05 }), cbox(0.09, 0.1, 0.09, s, 0, -0.36, 0, { r: 0.035 }));
      g.add(t); sw(t, 0.6);
    }
  }
  if (style === 'hipony') { // 高马尾：长长的一束 + 垂到胸前的两缕鬓发
    nape();
    const tail = group(0, 0.36, -0.44);
    tail.add(cbox(0.22, 0.16, 0.18, def.tie || s, 0, 0, 0, { r: 0.05 }));
    tail.add(cbox(0.34, 0.5, 0.28, c, 0, -0.26, -0.12, { r: 0.11, rx: 0.32 }));
    tail.add(cbox(0.3, 0.5, 0.26, c, 0, -0.68, -0.2, { r: 0.1, rx: 0.1 }));
    tail.add(cbox(0.24, 0.36, 0.22, c, 0, -1.06, -0.21, { r: 0.09 }));
    tail.add(cbox(0.15, 0.18, 0.15, s, 0, -1.3, -0.2, { r: 0.06 }));
    g.add(tail); sw(tail, 1.2);
    for (const sx of [-1, 1]) {
      const st = group(sx * 0.43, 0.0, 0.16, cbox(0.1, 0.46, 0.12, c, 0, -0.26, 0, { r: 0.04 }), cbox(0.08, 0.1, 0.1, s, 0, -0.5, 0, { r: 0.03 }));
      g.add(st); sw(st, 0.5);
    }
  }
  if (style === 'braidtwin') { // 两条低位麻花辫，缠着深色缎带，辫尾系蝴蝶结，下面是长长的卷发（满分出发）
    nape();
    const rb = def.tie || '#5a3d33';
    for (const sx of [-1, 1]) {
      g.add(cbox(0.05, 0.2, 0.04, rb, sx * 0.31, 0.2, 0.395, { r: 0.015, rz: sx * 0.5, ...ns }));
      const tail = group(sx * 0.43, -0.2, -0.1);
      for (let i = 0; i < 3; i++) {
        tail.add(cbox(0.21, 0.15, 0.21, i % 2 ? s : c, (i % 2 ? 0.03 : -0.03) * sx, -i * 0.13, 0, { r: 0.07, ry: i * 0.6 }));
        tail.add(cbox(0.23, 0.03, 0.04, rb, 0, -i * 0.13 - 0.02, 0.1, { rz: i % 2 ? 0.5 : -0.5, ...ns }));
      }
      const b = bowPair(rb, 0.13, 0.1, 0.06, rb);
      b.position.set(0, -0.43, 0.1); tail.add(b);
      for (const k of [-1, 1]) tail.add(cbox(0.04, 0.2, 0.03, rb, k * 0.04, -0.56, 0.11, { rz: k * 0.15, ...ns }));
      tail.add(cbox(0.21, 0.34, 0.21, c, sx * 0.04, -0.62, 0, { r: 0.08 }));
      tail.add(cbox(0.2, 0.3, 0.2, c, sx * 0.11, -0.9, 0.02, { r: 0.08 }));
      tail.add(cbox(0.18, 0.26, 0.18, s, sx * 0.05, -1.14, 0.03, { r: 0.07 }));
      tail.add(cbox(0.13, 0.16, 0.13, c, sx * 0.13, -1.32, 0.03, { r: 0.05 }));
      g.add(tail); sw(tail, 0.7);
    }
  }
  if (style === 'bun') {
    nape();
    for (const sx of [-1, 1]) {
      g.add(cbox(0.3, 0.3, 0.3, c, sx * 0.3, 0.47, -0.08, { r: 0.12 }));
      g.add(cbox(0.2, 0.06, 0.2, def.tie || s, sx * 0.3, 0.335, -0.08, { r: 0.02 }));
    }
  }
  if (style === 'pony') {
    nape();
    const tail = group(0, 0.34, -0.42);
    tail.add(cbox(0.2, 0.14, 0.16, def.tie || s, 0, 0, 0, { r: 0.05 }));
    tail.add(cbox(0.3, 0.5, 0.26, c, 0, -0.28, -0.1, { r: 0.1, rx: 0.3 }));
    tail.add(cbox(0.24, 0.34, 0.22, c, 0, -0.62, -0.17, { r: 0.09, rx: 0.12 }));
    tail.add(cbox(0.15, 0.16, 0.15, s, 0, -0.84, -0.18, { r: 0.06 }));
    g.add(tail); sw(tail, 1.3);
  }
  SEASON_HAIR[style]?.(g, { swing, c, s, def, sw });
}

// 竖着插的羽毛：x/y 是羽身中点，rz 是歪的角度
function upright(width, length, color, x, y, z, rz) {
  const blade = petalBlade(width, length, 0.05, color);
  blade.position.set(x + Math.sin(rz) * length / 2, y - Math.cos(rz) * length / 2, z);
  blade.rotation.z = rz + Math.PI;
  return blade;
}

// ————————————————— 头饰 —————————————————
export function buildAcc(g, def) {
  const c = def.color;
  switch (def.acc) {
    case 'bow': {
      const b = bowPair(c);
      b.position.set(0.27, 0.43, 0.12); b.rotation.set(-0.14, 0.22, -0.28);
      g.add(b); break; }
    case 'bowband': { // 发箍 + 头顶竖起的大蝴蝶结（轻盈泡泡）
      const bandM = mat(c, { rough: 0.34, metal: 0.08 });
      g.add(cbox(0.9, 0.06, 0.1, bandM, 0, 0.385, 0.06, { r: 0.025 }));
      const b = group(0, 0.5, 0.06);
      const bm = def.sheer ? mat(c, { opacity: 0.74, rough: 0.32 }) : bandM, k = def.big ? 1.5 : 1;
      b.add(cbox(0.26 * k, 0.24 * k, 0.1, bm, -0.17 * k, 0.02, 0.01, { r: 0.07, rz: -0.5, ry: -0.18, rx: -0.08 }));
      b.add(cbox(0.26 * k, 0.24 * k, 0.1, bm, 0.17 * k, 0.02, 0.01, { r: 0.07, rz: 0.5, ry: 0.18, rx: -0.08 }));
      b.add(cbox(0.12, 0.13, 0.125, mat(def.knot || c, { rough: 0.3, metal: 0.1 }), 0, -0.04, 0.015, { r: 0.04 }));
      if (def.stripe) for (const sx of [-1, 1]) for (const o of [-0.05, 0.05]) b.add(cbox(0.03, 0.22, 0.105, def.stripe, sx * (0.17 + o), 0.02 + sx * o * 0.5, 0.012, { rz: sx * 0.5, ry: sx * 0.18, ...ns }));
      if (def.big) for (const sx of [-1, 1]) b.add(cbox(0.1, 0.4, 0.05, bm, sx * 0.12, -0.3, -0.06, { r: 0.03, rz: sx * 0.22, rx: 0.1 }));
      g.add(b); break; }
    case 'bonnet': { // 荷叶边头巾（灰尘拜拜）
      g.add(cbox(0.9, 0.2, 0.74, c, 0, 0.36, -0.06, { r: 0.09 }));
      for (let i = 0; i < 6; i++) g.add(cbox(0.17, 0.12, 0.1, i % 2 ? '#ffffff' : def.trim, -0.4 + i * 0.16, 0.34, 0.33, { r: 0.045, rx: -0.12 }));
      g.add(cbox(0.92, 0.06, 0.76, def.trim, 0, 0.29, -0.06, { r: 0.025 }));
      const b = bowPair(def.trim, 0.14, 0.11, 0.07, def.trim);
      b.position.set(0.3, 0.46, 0.2); b.rotation.set(-0.15, 0.25, -0.2); g.add(b); break; }
    case 'chef':
      g.add(box(0.52, 0.2, 0.5, c, 0, 0.36, -0.03, { r: 0.04 }));
      g.add(box(0.7, 0.3, 0.66, c, 0, 0.52, -0.03, { r: 0.14 })); break;
    case 'straw':
      g.add(cyl(0.72, 0.74, 0.05, c, 0, 0.345, -0.02, { seg: 28 }));
      g.add(cyl(0.36, 0.42, 0.24, c, 0, 0.39, -0.02, { seg: 28 }));
      g.add(cyl(0.425, 0.425, 0.07, def.band, 0, 0.395, -0.02, { seg: 28 })); break;
    case 'bucket': // 渔夫帽（悠然水畔）
      g.add(cyl(0.44, 0.47, 0.24, c, 0, 0.33, -0.02, { seg: 24 }));
      g.add(cyl(0.47, 0.66, 0.1, c, 0, 0.27, -0.02, { seg: 24 }));
      g.add(cyl(0.475, 0.475, 0.05, def.band, 0, 0.36, -0.02, { seg: 24 }));
      g.add(cbox(0.08, 0.08, 0.04, '#ffd76a', 0.2, 0.46, 0.4, { r: 0.03 })); break;
    case 'beret': {
      const b = group(0.05, 0.4, -0.03);
      b.add(cyl(0.46, 0.4, 0.14, c, 0, 0, 0, { seg: 24 }));
      b.add(cyl(0.4, 0.46, 0.05, c, 0, 0.14, 0, { seg: 24 }));
      b.add(cbox(0.06, 0.1, 0.06, c, 0, 0.22, 0, { r: 0.02 }));
      b.rotation.z = -0.14; g.add(b); break; }
    case 'capgoggle': { // 工装帽 + 橙色护目镜（满电行动）
      g.add(cbox(0.84, 0.2, 0.78, c, 0, 0.37, -0.04, { r: 0.09 }));
      g.add(cbox(0.6, 0.06, 0.26, c, 0, 0.3, 0.44, { r: 0.025 }));
      g.add(cbox(0.9, 0.09, 0.82, '#3d3f4a', 0, 0.3, -0.04, { r: 0.03 }));
      const gm = mat(def.lens, { rough: 0.2, emissive: def.lens, ei: 0.25 });
      for (const sx of [-1, 1]) {
        g.add(cbox(0.26, 0.17, 0.08, '#3d3f4a', sx * 0.17, 0.41, 0.36, { r: 0.05 }));
        g.add(cbox(0.2, 0.11, 0.09, gm, sx * 0.17, 0.41, 0.37, { r: 0.04, ...ns }));
      }
      break; }
    case 'tophat': { // 迷你礼帽（琴弦之诗）
      const b = group(0.2, 0.36, 0.06);
      b.add(cyl(0.26, 0.26, 0.04, c, 0, 0, 0, { seg: 20 }));
      b.add(cyl(0.16, 0.18, 0.24, c, 0, 0.04, 0, { seg: 20 }));
      b.add(cyl(0.185, 0.185, 0.06, def.band, 0, 0.05, 0, { seg: 20 }));
      b.add(cbox(0.06, 0.24, 0.1, '#ffffff', -0.15, 0.2, -0.04, { r: 0.025, rz: 0.5 }));
      b.add(cbox(0.07, 0.07, 0.04, def.band, 0, 0.1, 0.19, { r: 0.02, rz: 0.78 }));
      b.rotation.z = -0.22; g.add(b); break; }
    case 'jester': { // 星星小丑帽（迷你星芒）
      g.add(cbox(0.84, 0.18, 0.76, c, 0, 0.37, -0.04, { r: 0.08 }));
      for (const [x, rz] of [[-0.3, 0.7], [0, 0], [0.3, -0.7]]) {
        const p = group(x, 0.42, -0.04);
        p.add(frustum(0.06, 0.26, 0.34, x ? def.trim : c, 0, 0, 0));
        p.add(cbox(0.13, 0.13, 0.13, def.pom, 0, 0.4, 0, { r: 0.05 }));
        p.rotation.z = rz; g.add(p);
      }
      const star = mat(def.pom, { emissive: def.pom, ei: 0.4 });
      g.add(cbox(0.14, 0.14, 0.05, star, 0, 0.38, 0.36, { r: 0.02, rz: 0.78 }));
      g.add(cbox(0.14, 0.14, 0.05, star, 0, 0.38, 0.36, { r: 0.02 })); break; }
    case 'ribbon': { // 发髻上的黑缎带（飞花的追忆）
      const b = bowPair(c, 0.2, 0.15, 0.08, c);
      b.position.set(0, 0.34, -0.68); b.rotation.x = 0.18; g.add(b);
      g.add(cbox(0.07, 0.26, 0.05, c, -0.07, 0.16, -0.69, { r: 0.02, rz: -0.18, rx: 0.12 }));
      g.add(cbox(0.07, 0.26, 0.05, c, 0.07, 0.16, -0.69, { r: 0.02, rz: 0.18, rx: 0.12 })); break; }
    case 'pin': { // 花朵发饰（花漾梦萦）
      const pm = mat(c, { rough: 0.28, metal: 0.12 }), cm = mat(def.core, { rough: 0.22, metal: 0.3, emissive: def.core, ei: 0.16 });
      const b = group(-0.3, 0.38, 0.22);
      b.add(rose(0.24, pm, cm, 0, 0, 0), rose(0.15, pm, cm, 0.17, 0.01, 0.06, 0.6));
      b.rotation.set(0.9, 0, 0.3); g.add(b);
      g.add(rose(0.15, pm, cm, 0.3, 0.4, 0.2), rose(0.11, cm, pm, 0.18, 0.4, 0.28, 0.5)); break; }
    case 'laurel': { // 金色桂冠 + 侧边白羽（心光破晓时）
      const gm = mat(c, { rough: 0.25, metal: 0.58 }), jm = mat(def.gem, { rough: 0.18, metal: 0.3, emissive: def.gem, ei: 0.28 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        if (Math.cos(a) < -0.75) continue;
        g.add(cbox(0.16, 0.07, 0.09, gm, Math.sin(a) * 0.42, 0.35 + Math.abs(Math.sin(a)) * 0.03, Math.cos(a) * 0.39 - 0.02, { r: 0.03, ry: a, rz: 0.4 }));
      }
      g.add(cbox(0.1, 0.12, 0.05, jm, 0, 0.4, 0.38, { r: 0.03, rz: 0.78 }));
      g.add(cbox(0.09, 0.34, 0.14, '#ffffff', 0.44, 0.5, -0.1, { r: 0.04, rz: -0.5 }));
      g.add(cbox(0.07, 0.24, 0.12, jm, 0.5, 0.4, -0.2, { r: 0.03, rz: -0.8 })); break; }
    case 'plume': { // 黑羽头饰 + 银色宝石（白夜长旋舞）
      for (const [x, y, z, rz, len] of [[0.34, 0.5, 0.06, -0.5, 0.42], [0.42, 0.42, -0.08, -0.9, 0.34], [0.26, 0.52, -0.12, -0.2, 0.36]]) g.add(upright(0.15, len * 1.1, c, x, y, z, rz));
      g.add(cbox(0.12, 0.12, 0.08, mat(def.gem, { rough: 0.2, metal: 0.6 }), 0.3, 0.34, 0.2, { r: 0.03, rz: 0.78 }));
      g.add(cbox(0.6, 0.04, 0.06, mat(def.gem, { rough: 0.2, metal: 0.6 }), 0, 0.36, 0.36, { r: 0.02 })); break; }
    case 'lacehat': { // 缀满玫瑰的蕾丝宽檐帽（绘色未明）
      g.add(cyl(0.5, 0.52, 0.16, c, 0, 0.36, -0.04, { seg: 24 }));
      g.add(cyl(0.78, 0.82, 0.05, c, 0, 0.36, -0.04, { seg: 28 }));
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.add(cbox(0.2, 0.05, 0.14, i % 2 ? def.trim : c, Math.sin(a) * 0.82, 0.37, Math.cos(a) * 0.82 - 0.04, { r: 0.02, ry: a })); }
      def.roses.forEach((col, i) => {
        const a = -0.9 + i * 0.6;
        g.add(rose(0.27, col, '#ffffff', Math.sin(a) * 0.5, 0.48, Math.cos(a) * 0.5 - 0.04, a));
        g.add(cbox(0.14, 0.06, 0.1, '#9fcf8f', Math.sin(a + 0.3) * 0.56, 0.45, Math.cos(a + 0.3) * 0.56 - 0.04, { r: 0.02, ry: a }));
      });
      break; }
    case 'roundglasses': { // 圆框眼镜 + 马尾根上的黑色发饰（诺诺伊）
      const fm = mat(c, { rough: 0.4 });
      for (const sx of [-1, 1]) {
        g.add(torus(0.105, 0.016, fm, sx * 0.17, -0.04, 0.375, { seg: 18 }));
        g.add(cbox(0.03, 0.02, 0.32, fm, sx * 0.3, -0.03, 0.22, { r: 0.008 }));
      }
      g.add(cbox(0.14, 0.02, 0.02, fm, 0, -0.02, 0.375, { r: 0.008 }));
      const orn = group(0.34, 0.34, -0.16);
      orn.add(cbox(0.2, 0.12, 0.1, def.orn, 0, 0, 0, { r: 0.04, rz: 0.4 }));
      orn.add(cbox(0.12, 0.2, 0.08, def.orn, 0.04, 0.08, 0, { r: 0.03, rz: -0.5 }));
      orn.add(cbox(0.06, 0.06, 0.1, '#d9b46a', 0, 0.02, 0.01, { r: 0.02 }));
      g.add(orn); break; }
    case 'fedora': { // 宽檐软呢帽（相机商人莱拉）：帽顶中间一道凹痕，一圈深色帽带，帽檐一边微微翘起
      const hat = group(0, 0.36, -0.02); hat.rotation.z = -0.06;
      hat.add(cyl(0.62, 0.66, 0.05, c, 0, 0, 0, { seg: 20 }));
      hat.add(cyl(0.36, 0.42, 0.3, c, 0, 0.04, 0, { seg: 16 }));
      hat.add(cyl(0.425, 0.425, 0.08, def.band, 0, 0.05, 0, { seg: 16 }));
      hat.add(cbox(0.46, 0.06, 0.2, def.band, 0, 0.345, 0, { r: 0.025, cast: false }));
      for (const sx of [-1, 1]) hat.add(cbox(0.22, 0.1, 0.6, c, sx * 0.24, 0.31, 0, { r: 0.045 }));
      hat.add(cbox(0.5, 0.05, 0.3, c, -0.4, 0.05, 0, { r: 0.02, rz: -0.25 }));
      g.add(hat); break; }
    case 'newsboy': // 卡其色报童帽（小马尔克斯）
      g.add(cbox(0.9, 0.2, 0.84, c, 0, 0.36, -0.03, { r: 0.1 }));
      g.add(cbox(0.76, 0.1, 0.7, c, 0, 0.47, -0.05, { r: 0.05 }));
      g.add(cbox(0.56, 0.05, 0.26, def.brim, 0, 0.29, 0.46, { r: 0.022 }));
      g.add(cbox(0.08, 0.05, 0.08, def.brim, 0, 0.53, -0.05, { r: 0.02 })); break;
    case 'heartshades': { // 推到头顶的粉色爱心墨镜（来访的达达）
      const sg = group(0, 0.4, 0.3); sg.rotation.x = -0.62;
      const frame = mat(c, { rough: 0.35 }), lens = mat(def.lens, { rough: 0.15, metal: 0.2, emissive: def.lens, ei: 0.12 });
      for (const sx of [-1, 1]) {
        const ht = group(sx * 0.2, 0, 0);
        ht.add(cbox(0.2, 0.2, 0.05, frame, 0, -0.02, 0, { r: 0.03, rz: Math.PI / 4 }));
        for (const k of [-1, 1]) ht.add(cbox(0.15, 0.15, 0.05, frame, k * 0.075, 0.07, 0, { r: 0.06 }));
        ht.add(cbox(0.13, 0.13, 0.06, lens, 0, -0.015, 0.004, { r: 0.02, rz: Math.PI / 4 }));
        for (const k of [-1, 1]) ht.add(cbox(0.09, 0.09, 0.06, lens, k * 0.07, 0.065, 0.004, { r: 0.04 }));
        sg.add(ht);
        sg.add(cbox(0.04, 0.04, 0.42, frame, sx * 0.4, 0.02, -0.2, { r: 0.015 }));
      }
      sg.add(cbox(0.1, 0.04, 0.04, frame, 0, 0.05, 0, { r: 0.015 }));
      g.add(sg); break; }
    case 'wheatwreath': { // 丰收之年·金穗麦冠：一圈饱满麦穗向外斜开，额前别一朵小雏菊（田园诗成就专属）
      const ear = mat(c, { rough: 0.5, emissive: c, ei: 0.12 });
      g.add(torus(0.43, 0.04, def.band, 0, 0.36, -0.02, { rx: Math.PI / 2, seg: 28 }));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, x = Math.sin(a) * 0.43, z = Math.cos(a) * 0.43 - 0.02;
        const e = group(x, 0.38, z); e.rotation.set(0.55, a, 0);
        e.add(cbox(0.02, 0.08, 0.02, def.band, 0, 0.03, 0, { r: 0.008 }));
        for (const [gy, gx] of [[0.1, -0.025], [0.12, 0.025], [0.17, -0.02], [0.19, 0.02], [0.23, 0]]) e.add(cbox(0.05, 0.065, 0.045, i % 2 ? ear : c, gx, gy, 0, { r: 0.02 }));
        g.add(e);
      }
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(cbox(0.07, 0.025, 0.05, '#ffffff', Math.sin(a) * 0.06, 0.47 + Math.cos(a) * 0.06, 0.47, { r: 0.012, rz: a, rx: Math.PI / 2 })); }
      g.add(cbox(0.06, 0.06, 0.04, def.flower, 0, 0.47, 0.49, { r: 0.028 }));
      break; }
    case 'sevenstar': { // 七日星：一颗大星带六颗小星的发夹（连续签到七天的纪念）
      const star = mat(c, { emissive: c, ei: 0.55, rough: 0.3, metal: 0.3 });
      const b = group(-0.32, 0.34, 0.24); b.rotation.set(0, -0.35, 0.2);
      for (const rz of [0, Math.PI / 4]) b.add(cbox(0.22, 0.22, 0.07, star, 0, 0, 0, { r: 0.02, rz }));
      b.add(cbox(0.1, 0.1, 0.09, def.core, 0, 0, 0.005, { r: 0.04 }));
      for (let i = 0; i < 6; i++) {
        const a = -0.5 + i * 0.52, r2 = 0.26 + (i % 2) * 0.05;
        for (const rz of [0, Math.PI / 4]) b.add(cbox(0.07, 0.07, 0.04, i % 2 ? def.core : star, Math.cos(a) * r2, Math.sin(a) * r2, -0.01, { r: 0.008, rz }));
      }
      g.add(b); break; }
    // —— premium-v2：五星套装专属头饰 ——
    case 'leafcrown': { // 叶片与细枝编成的冠，额角停着一只发光的小蝴蝶（森之涟）
      const lm = mat(c, { rough: 0.35, emissive: c, ei: 0.15 });
      for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35; g.add(frustum(0.015, 0.09, 0.14 + (i % 2) * 0.08, i % 3 === 1 ? def.trim || c : lm, Math.sin(a) * 0.43, 0.35, Math.cos(a) * 0.4 - 0.02, { sz: 0.35, ry: a })); }
      for (const sx of [-1, 1]) g.add(cbox(0.025, 0.3, 0.025, def.band || '#b9c9c2', sx * 0.22, 0.54, 0.08, { r: 0.01, rz: -sx * 0.45 }));
      const bf = group(0.27, 0.58, 0.3);
      const bm = mat(def.gem || '#8fe0ff', { opacity: 0.85, emissive: def.gem || '#8fe0ff', ei: 0.5 });
      for (const sx of [-1, 1]) for (const upper of [true, false]) { const pane = butterflyWing(0.14, sx, upper, bm); pane.rotation.y = -sx * 0.5; bf.add(pane); }
      g.add(bf); break; }
    case 'crescent': { // 脑后升起的两弯冰晶月牙 + 额心坠饰（生于无瑕）
      const cm = mat(c, { opacity: 0.82, rough: 0.15, metal: 0.2, emissive: c, ei: 0.3 });
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
        const a = 0.3 + i * 0.38;
        g.add(cbox(0.085 - i * 0.012, 0.24, 0.05, cm, sx * (0.1 + Math.sin(a) * 0.44), 0.3 + Math.cos(a) * 0.46, -0.24, { r: 0.02, rz: -sx * (a + Math.PI / 2), ...ns }));
      }
      g.add(cbox(0.5, 0.022, 0.03, def.band || '#e8eef8', 0, 0.26, 0.385, { r: 0.01, ...ns }));
      g.add(cbox(0.07, 0.09, 0.03, mat(def.gem || '#ffffff', { rough: 0.15, emissive: def.gem || '#ffffff', ei: 0.5 }), 0, 0.2, 0.39, { r: 0.012, rz: 0.78, ...ns })); break; }
    case 'rococo': { // 高耸的金梳冠 + 玫瑰 + 大羽毛（咏叙的旧梦）
      const gm = mat(c, { rough: 0.3, metal: 0.55 });
      for (let i = -2; i <= 2; i++) g.add(cbox(0.035, 0.3 - Math.abs(i) * 0.05, 0.03, gm, 0.1 + i * 0.07, 0.53 - Math.abs(i) * 0.025, 0.04, { r: 0.012 }));
      g.add(cbox(0.36, 0.05, 0.06, gm, 0.1, 0.39, 0.04, { r: 0.02 }));
      (def.roses || ['#2fa79b', '#58c4b6', '#2fa79b']).forEach((col, i) => g.add(rose(0.19, col, def.plume || '#f6e39a', -0.12 - i * 0.12, 0.42 - i * 0.03, 0.16 - i * 0.1, i)));
      for (const [x, y, rz, len] of [[-0.04, 0.74, 0.5, 0.5], [-0.17, 0.66, 0.9, 0.4]]) g.add(upright(0.17, len * 1.1, def.plume || '#f6e39a', x, y, -0.06, rz));
      break; }
    case 'crane': { // 歪戴在头顶的折纸鹤小帽（翩翩愿飞去）
      g.add(cbox(0.34, 0.035, 0.34, def.band || '#ffffff', 0.18, 0.385, 0.08, { r: 0.012 }));
      const b = group(0.18, 0.41, 0.08);
      b.add(frustum(0.02, 0.2, 0.13, c, 0, 0, 0, { sz: 0.6 }));
      for (const sx of [-1, 1]) b.add(cbox(0.26, 0.02, 0.13, def.trim || c, sx * 0.15, 0.14, 0, { r: 0.008, rz: sx * 0.6 }));
      b.add(cbox(0.03, 0.2, 0.03, c, 0, 0.17, 0.12, { rx: 0.5 }));
      b.add(cbox(0.03, 0.03, 0.08, def.beak || '#f6d36d', 0, 0.27, 0.2));
      b.add(cbox(0.03, 0.17, 0.05, def.trim || c, 0, 0.15, -0.13, { rx: -0.7 }));
      b.rotation.z = -0.2; g.add(b);
      const bw = bowPair(def.knot || '#ffe27a', 0.1, 0.08, 0.04, def.knot || '#ffe27a');
      bw.position.set(0.18, 0.42, 0.27); g.add(bw); break; }
    case 'cone': { // 仙子的尖顶高帽：蕾丝帽檐、金色月环、垂在脑后的薄纱（仙踪绮遇）
      const b = group(0, 0.36, -0.08);
      b.add(cyl(0.025, 0.22, 0.54, c, 0, 0, 0));
      b.add(cyl(0.23, 0.25, 0.07, def.trim || '#ffffff', 0, -0.02, 0));
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; b.add(sph(0.042, def.trim || '#ffffff', Math.sin(a) * 0.245, 0, Math.cos(a) * 0.245, { seg: 8, ...ns })); }
      const gm = mat(def.gem || '#ffd66d', { rough: 0.25, metal: 0.6, emissive: def.gem || '#ffd66d', ei: 0.25 });
      b.add(torus(0.07, 0.014, gm, 0, 0.2, 0.15, { ...ns }));
      b.add(cbox(0.05, 0.05, 0.03, gm, 0, 0.34, 0.1, { rz: 0.78, ...ns }));
      b.add(cbox(0.3, 0.46, 0.03, mat(def.veil || '#ffffff', { opacity: 0.5 }), 0, 0.22, -0.2, { r: 0.015, rx: 0.3, ...ns }));
      b.rotation.x = -0.3; g.add(b); break; }
    case 'burst': { // 像花焰炸开的放射状尖冠（缀夜希光）
      const gm = mat(c, { rough: 0.25, metal: 0.6, emissive: c, ei: 0.25 });
      for (let i = 0; i < 9; i++) {
        const a = -1.1 + i * 0.275, len = 0.3 + (i % 2 ? 0 : 0.14) - Math.abs(i - 4) * 0.02;
        g.add(cbox(0.022, len, 0.022, gm, 0.08 + Math.sin(a) * len / 2, 0.42 + Math.cos(a) * len / 2, -0.05, { rz: -a, ...ns }));
      }
      g.add(cbox(0.36, 0.06, 0.1, gm, 0.08, 0.4, -0.05, { r: 0.025 }));
      const jm = mat(def.gem || '#ffffff', { emissive: def.gem || '#ffffff', ei: 0.6 });
      for (let i = 0; i < 5; i++) g.add(cbox(0.04, 0.04, 0.03, jm, -0.04 + i * 0.06, 0.4, 0.01, { rz: 0.78, ...ns }));
      break; }
    case 'veil': { // 罩住头肩的深色头纱，边缘黑蕾丝，额顶一排蓝白玫瑰（无名亦无我）
      const vm = mat(c, { opacity: 0.58, rough: 0.5 });
      g.add(cbox(0.98, 0.1, 0.92, vm, 0, 0.4, -0.06, { r: 0.04, ...ns }));
      for (const sx of [-1, 1]) g.add(cbox(0.06, 0.82, 0.7, vm, sx * 0.5, -0.01, -0.14, { r: 0.02, ...ns }));
      g.add(cbox(0.98, 0.9, 0.06, vm, 0, -0.05, -0.5, { r: 0.02, ...ns }));
      for (const sx of [-1, 1]) g.add(cbox(0.07, 0.06, 0.72, def.trim || '#15131c', sx * 0.5, -0.42, -0.14, { r: 0.02 }));
      g.add(cbox(1.0, 0.06, 0.07, def.trim || '#15131c', 0, -0.5, -0.5, { r: 0.02 }));
      (def.roses || ['#aebbf5', '#dfe6ff', '#7f8fe0', '#dfe6ff']).forEach((col, i) => g.add(rose(0.19, col, '#ffffff', -0.24 + i * 0.16, 0.46 + (i % 2) * 0.03, 0.2 - Math.abs(i - 1.5) * 0.05, i)));
      for (const sx of [-1, 1]) g.add(cbox(0.12, 0.05, 0.08, def.trim || '#15131c', sx * 0.36, 0.44, 0.2, { r: 0.015, ry: sx * 0.6 }));
      break; }
    case 'witch': { // 缀着白花、珍珠链和雨滴晶坠的蕾丝女巫帽（如雨坠，如花开）
      const b = group(0, 0.36, -0.04), R = 0.7;
      b.add(cyl(R, R + 0.04, 0.05, c, 0, 0, 0, { seg: 26 }));
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.add(cbox(0.18, 0.05, 0.12, i % 2 ? def.trim || '#ffffff' : c, Math.sin(a) * (R + 0.04), 0, Math.cos(a) * (R + 0.04), { r: 0.02, ry: a })); }
      b.add(cyl(0.17, 0.32, 0.24, c, 0, 0.04, 0));
      const tip = group(0, 0.26, 0);
      tip.add(cyl(0.03, 0.18, 0.38, c, 0, 0, 0));
      tip.rotation.set(-0.5, 0, 0.25); b.add(tip);
      (def.roses || ['#ffffff', '#f3f6ee', '#ffe27a']).forEach((col, i) => b.add(rose(0.21, col, '#ffe9a8', -0.34 + i * 0.16, 0.11, 0.34 - i * 0.05, i)));
      const gm = mat(def.gem || '#9fd08f', { emissive: def.gem || '#9fd08f', ei: 0.3 });
      for (let i = 0; i < 7; i++) {
        const a = -0.9 + i * 0.3;
        b.add(cbox(0.035, 0.035, 0.035, def.pearl || '#fffdf2', Math.sin(a) * R, -0.05 - (i % 2) * 0.05, Math.cos(a) * R, { r: 0.015, ...ns }));
        if (i % 3 === 1) b.add(cbox(0.03, 0.09, 0.03, gm, Math.sin(a) * R, -0.14, Math.cos(a) * R, { r: 0.01, ...ns }));
      }
      b.rotation.z = -0.1; g.add(b); break; }
    case 'antler': { // 冰晶枝角冠，耳侧簇着冰玫瑰（谒灵）
      const cm = mat(c, { rough: 0.15, metal: 0.25, emissive: c, ei: 0.25 });
      for (const sx of [-1, 1]) {
        const a = group(sx * 0.26, 0.36, -0.04);
        a.add(cbox(0.04, 0.4, 0.04, cm, 0, 0.2, 0, { r: 0.012 }));
        a.add(cbox(0.035, 0.2, 0.035, cm, sx * 0.07, 0.3, 0, { r: 0.012, rz: -sx * 0.8 }));
        a.add(cbox(0.03, 0.16, 0.03, cm, -sx * 0.05, 0.22, 0, { r: 0.01, rz: sx * 0.7 }));
        a.add(cbox(0.03, 0.14, 0.03, cm, sx * 0.05, 0.42, 0, { r: 0.01, rz: -sx * 0.5 }));
        a.rotation.z = -sx * 0.3; g.add(a);
        (def.roses || ['#cfe0ff', '#eef2ff']).forEach((col, i) => g.add(rose(0.18, mat(col, { rough: 0.3, emissive: col, ei: 0.12 }), '#ffffff', sx * (0.42 - i * 0.05), 0.24 - i * 0.13, 0.08 + i * 0.1, i)));
      }
      g.add(cbox(0.46, 0.022, 0.03, def.band || '#e8eef8', 0, 0.27, 0.385, { r: 0.01, ...ns }));
      g.add(cbox(0.06, 0.08, 0.03, mat(def.gem || c, { emissive: def.gem || c, ei: 0.5 }), 0, 0.2, 0.39, { r: 0.012, rz: 0.78, ...ns })); break; }
    case 'catlily': { // 猫耳 + 鬓边的赤色彼岸花 + 金步摇 + 遮住下半张脸的珠帘（缘缘长相念）
      for (const sx of [-1, 1]) {
        g.add(frustum(0.03, 0.26, 0.27, c, sx * 0.27, 0.36, 0, { sz: 0.5, rz: -sx * 0.18 }));
        g.add(frustum(0.02, 0.14, 0.17, def.inner || '#ffc9d2', sx * 0.27, 0.38, 0.05, { sz: 0.4, rz: -sx * 0.18, ...ns }));
        const f = group(sx * 0.45, 0.2, 0.12);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; f.add(cbox(0.17, 0.035, 0.06, def.flower || '#e2452f', Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0, { r: 0.015, rz: a })); }
        f.add(cbox(0.06, 0.06, 0.06, def.core || '#ffd66d', 0, 0, 0.02, { r: 0.02 }));
        f.rotation.y = sx * 0.9; g.add(f);
      }
      g.add(cbox(0.46, 0.15, 0.012, mat(def.bead || '#ffffff', { opacity: 0.32, rough: 0.3 }), 0, -0.205, 0.4, { r: 0.005, ...ns }));
      for (let i = 0; i < 7; i++) g.add(cbox(0.025, 0.025, 0.02, def.bead || '#ffffff', -0.21 + i * 0.07, -0.285 - (i % 2) * 0.02, 0.405, { r: 0.01, ...ns }));
      g.add(cbox(0.48, 0.014, 0.016, def.core || '#ffd66d', 0, -0.128, 0.403, { ...ns }));
      for (const [x, rz] of [[0.5, -0.9], [0.56, -1.2]]) g.add(cbox(0.02, 0.34, 0.02, def.core || '#ffd66d', x, 0.3, -0.1, { rz }));
      break; }
    case 'wingcrown': { // 金鹰展翼的头冠，额前一排绿松石（蒙尘之罪）
      const gm = mat(c, { rough: 0.28, metal: 0.6 }), jm = mat(def.gem || '#3fc7c2', { rough: 0.2, emissive: def.gem || '#3fc7c2', ei: 0.35 });
      g.add(cbox(0.9, 0.12, 0.82, gm, 0, 0.36, -0.03, { r: 0.05 }));
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 4; i++) g.add(cbox(0.08, 0.36 - i * 0.05, 0.04, gm, sx * (0.3 + i * 0.07), 0.54 - i * 0.03, -0.06 - i * 0.05, { r: 0.03, rz: -sx * (0.25 + i * 0.22) }));
        g.add(cbox(0.02, 0.3, 0.02, gm, sx * 0.43, 0.05, 0.3, { ...ns }));
        g.add(cbox(0.04, 0.05, 0.03, jm, sx * 0.43, -0.12, 0.3, { r: 0.012, ...ns }));
      }
      for (let i = -3; i <= 3; i++) g.add(cbox(0.05, 0.05, 0.03, jm, i * 0.11, 0.32 - Math.abs(i) * 0.01, 0.385, { r: 0.012, rz: 0.78, ...ns }));
      g.add(cbox(0.07, 0.12, 0.03, jm, 0, 0.2, 0.39, { r: 0.015, ...ns })); break; }
    case 'heartbonnet': { // 在脑后撑开成心形的红色百褶头饰，前缘一圈玫瑰与白蕾丝（如果爱上一朵花）
      const b = group(0, 0.2, -0.16);
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
        const a = 0.12 + i * 0.36, r = 0.4 + Math.sin(a * 1.25) * 0.14;
        b.add(cbox(0.17, 0.24, 0.05, i % 2 ? def.trim || c : c, sx * Math.sin(a) * r, Math.cos(a) * r + 0.08, 0, { r: 0.03, rz: -sx * a }));
        b.add(cbox(0.11, 0.08, 0.06, def.lace || '#fffaf5', sx * Math.sin(a) * (r - 0.15), Math.cos(a) * (r - 0.15) + 0.08, 0.05, { r: 0.035, rz: -sx * a }));
      }
      g.add(b);
      (def.roses || ['#b3202f', '#d9414d', '#b3202f', '#ffffff', '#d9414d']).forEach((col, i) => g.add(cbox(0.14, 0.12, 0.14, col, -0.3 + i * 0.15, 0.4 + (i % 2) * 0.03 - Math.abs(i - 2) * 0.02, 0.22, { r: 0.05, ry: i })));
      break; }
    case 'oracle': { // 占卜师的缠头：金色月桂叶、一枚大宝石和竖起的羽翎（灵谕未启）
      const gm = mat(c, { rough: 0.3, metal: 0.55 });
      g.add(cbox(0.9, 0.11, 0.1, def.band || '#2a2622', 0, 0.3, 0.33, { r: 0.03 }));
      for (let i = 0; i < 6; i++) g.add(cbox(0.15, 0.06, 0.05, gm, -0.34 + i * 0.1, 0.33 + (i % 2) * 0.03, 0.39, { r: 0.02, rz: 0.5 }));
      g.add(cbox(0.1, 0.1, 0.05, mat(def.gem || '#fff6dc', { emissive: def.gem || '#fff6dc', ei: 0.4 }), 0.2, 0.31, 0.41, { r: 0.03, rz: 0.78, ...ns }));
      for (const [x, y, rz, len] of [[0.2, 0.62, -0.15, 0.5], [0.3, 0.56, -0.5, 0.4], [0.1, 0.58, 0.2, 0.36]]) g.add(cbox(0.06, len, 0.04, def.plume || '#e9c463', x, y, 0.3, { r: 0.025, rz }));
      for (const sx of [-1, 1]) g.add(cbox(0.02, 0.2, 0.02, gm, sx * 0.44, 0.12, 0.3, { ...ns }));
      break; }
    case 'spiderlily': { // 斜插在发髻旁、花丝四散的火色彼岸花（烬蝶终歌）
      const b = group(0.3, 0.44, 0.12), fm = mat(c, { rough: 0.4, emissive: c, ei: 0.25 });
      for (let i = 0; i < 7; i++) { const a = -1.3 + i * 0.43; b.add(cbox(0.05, 0.3, 0.03, i % 2 ? def.trim || '#f6a53a' : fm, Math.sin(a) * 0.14, Math.cos(a) * 0.14 + 0.02, 0, { r: 0.02, rz: -a })); }
      for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6; b.add(cbox(0.012, 0.4, 0.012, def.core || '#ffd66d', Math.sin(a) * 0.2, Math.cos(a) * 0.2 + 0.03, 0.02, { rz: -a, ...ns })); }
      b.add(cbox(0.08, 0.08, 0.06, def.core || '#ffd66d', 0, 0, 0.02, { r: 0.03 }));
      b.rotation.set(-0.2, -0.4, -0.3); g.add(b); break; }
    case 'leafvine': { // 绕在额前的枫叶藤，两侧盘着小发髻（丰饶之赞）
      const cols = def.cols || [c];
      for (let i = 0; i < 8; i++) { const a = -1.5 + i * 0.43; g.add(cbox(0.13, 0.05, 0.1, cols[i % cols.length], Math.sin(a) * 0.43, 0.33 + (i % 2) * 0.04, Math.cos(a) * 0.39 - 0.02, { r: 0.02, ry: a, rz: i % 2 ? 0.5 : -0.4 })); }
      for (const sx of [-1, 1]) g.add(cbox(0.16, 0.14, 0.16, def.bun || '#b5532f', sx * 0.34, 0.4, -0.2, { r: 0.06 }));
      break; }
    case 'cat':
      g.add(cbox(0.9, 0.05, 0.08, c, 0, 0.385, 0.02, { r: 0.02 }));
      for (const sx of [-1, 1]) {
        g.add(frustum(0.03, 0.24, 0.24, c, sx * 0.25, 0.38, 0.02, { sz: 0.5, rz: -sx * 0.15 }));
        g.add(frustum(0.02, 0.13, 0.15, def.inner, sx * 0.25, 0.39, 0.06, { sz: 0.4, rz: -sx * 0.15, ...ns }));
      }
      break;
    case 'flower': {
      const cols = def.cols || ['#ff8fb1', '#ffe27a', '#ffffff', '#c9b6f2', '#ff8fb1', '#ffffff', '#ffe27a', '#ff9d6e', '#ffffff', '#c9b6f2'];
      const leafM = mat(def.leaf || '#8fd17f', { rough: 0.36, metal: 0.05 });
      cols.forEach((col, i) => {
        const a = (i / cols.length) * Math.PI * 2, a2 = a + Math.PI / cols.length;
        g.add(cbox(0.15, 0.12, 0.15, mat(col, { rough: 0.32, metal: 0.06 }), Math.sin(a) * 0.4, 0.37, Math.cos(a) * 0.37 - 0.02, { r: 0.05, ry: a, rx: 0.14 }));
        g.add(cbox(0.1, 0.06, 0.1, leafM, Math.sin(a2) * 0.41, 0.35, Math.cos(a2) * 0.38 - 0.02, { r: 0.03, ry: a2 }));
      });
      break; }
    default: SEASON_ACC[def.acc]?.(g, def);
  }
}

// ————————————————— 背饰 —————————————————
export function buildBack(g, def, refs) {
  const c = def.color;
  switch (def.back) {
    case 'ribbons': { // 背后的大蝴蝶结 + 两条长飘带（轻盈泡泡）
      const b = bowPair(c, 0.34, 0.26, 0.1, def.knot || c);
      b.position.set(0, 0.2, -0.2); b.rotation.x = 0.12; g.add(b);
      for (const sx of [-1, 1]) {
        const r = group(sx * 0.1, 0.12, -0.2);
        r.add(cbox(0.13, 0.5, 0.04, def.tail, sx * 0.06, -0.25, 0, { r: 0.02, rz: sx * 0.16, ry: sx * 0.1 }));
        r.add(cbox(0.11, 0.4, 0.04, def.tail, sx * 0.17, -0.66, -0.01, { r: 0.02, rz: sx * 0.28, rx: 0.08 }));
        g.add(r); refs.hairSwing.push({ node: r, amt: 1.4, baseZ: sx * 0.06 });
      }
      break; }
    case 'net': { // 斜背的捕虫网（午后暖阳）
      const n = group(0, 0.3, -0.22);
      n.add(cbox(0.05, 1.3, 0.05, '#c99d77', 0, 0.2, 0, { r: 0.02 }));
      n.add(torus(0.2, 0.03, '#f6cf4a', 0, 0.98, 0));
      n.add(cbox(0.3, 0.3, 0.14, mat('#ffffff', { opacity: 0.55 }), 0, 0.93, -0.06, { r: 0.1, ...ns }));
      n.rotation.z = 0.5; g.add(n); break; }
    case 'rod': { // 背上的钓竿与小鱼篓（悠然水畔）
      const n = group(0, 0.3, -0.22);
      n.add(cbox(0.045, 1.5, 0.045, '#8a6a55', 0, 0.3, 0, { r: 0.02 }));
      n.add(cbox(0.1, 0.1, 0.1, '#d9dfe8', 0.06, -0.1, 0, { r: 0.03 }));
      n.add(cbox(0.012, 0.5, 0.012, '#ffffff', 0.03, 0.8, 0, ns));
      n.add(cbox(0.07, 0.09, 0.07, '#e8425e', 0.03, 0.55, 0, { r: 0.03 }));
      n.rotation.z = -0.45; g.add(n);
      g.add(cbox(0.3, 0.26, 0.16, '#d9b08a', 0.02, 0.14, -0.24, { r: 0.06 }));
      g.add(cbox(0.32, 0.06, 0.18, '#b3855f', 0.02, 0.28, -0.24, { r: 0.02 })); break; }
    case 'violin': { // 背着的小提琴（琴弦之诗）
      const n = group(0, 0.26, -0.24);
      n.add(cbox(0.3, 0.32, 0.09, c, 0, 0, 0, { r: 0.1 }));
      n.add(cbox(0.24, 0.24, 0.09, c, 0, 0.24, 0, { r: 0.09 }));
      n.add(cbox(0.06, 0.5, 0.05, '#3a2a22', 0, 0.56, -0.01, { r: 0.02 }));
      n.add(cbox(0.1, 0.1, 0.07, '#3a2a22', 0, 0.84, -0.01, { r: 0.03 }));
      n.add(cbox(0.02, 0.6, 0.02, '#f3e6c6', 0, 0.3, -0.055, ns));
      n.rotation.z = 0.6; g.add(n); break; }
    case 'toolbag': { // 工具包和扳手（满电行动）
      g.add(cbox(0.36, 0.3, 0.18, c, 0, 0.2, -0.24, { r: 0.06 }));
      g.add(cbox(0.38, 0.1, 0.2, '#3d3f4a', 0, 0.32, -0.24, { r: 0.03 }));
      g.add(cbox(0.1, 0.08, 0.03, '#ffd76a', 0, 0.2, -0.335, { r: 0.02 }));
      const w = group(0.13, 0.36, -0.26);
      w.add(cbox(0.05, 0.34, 0.04, '#cfd6e0', 0, 0.12, 0, { r: 0.015 }));
      w.add(cbox(0.13, 0.1, 0.04, '#cfd6e0', 0, 0.32, 0, { r: 0.03 }));
      w.rotation.z = -0.3;
      if (!def.plain) g.add(w);
      else g.add(cbox(0.3, 0.12, 0.16, '#f3ece2', 0, 0.42, -0.24, { r: 0.05 }));
      break; }
    case 'feather': { // 多重羽翼（白夜长旋舞 / 心光破晓时）：长羽在外、覆羽在内，羽尖换一种颜色
      const n = def.n || 3, quills = n + 4, reach = 0.62 + n * 0.09;
      for (const sx of [-1, 1]) {
        const w = group(sx * 0.06, 0.3, -0.19);
        // 前景色的羽片更厚，从正反两面盖住羽尖色，只露出尖端
        const quill = (length, width, color, turn, z, thick) => {
          const q = petalBlade(width, length, 0, color);
          q.scale.z = thick;
          q.position.set(sx * Math.abs(Math.cos(turn)) * 0.06, Math.sin(turn) * 0.05, z);
          q.rotation.z = sx * (turn + Math.PI / 2);
          w.add(q);
        };
        for (let i = 0; i < quills; i++) {
          const k = i / (quills - 1), turn = 1.0 - k * 1.65, length = reach * (1 - k * 0.45), z = -i * 0.012;
          quill(length, 0.16, def.tip, turn, z, 1);
          quill(length * 0.84, 0.17, c, turn, z, 1.5);
          if (i % 2 === 0) quill(length * 0.46, 0.15, c, turn - 0.1, z, 2.6);
        }
        g.add(w); refs.wings.push({ node: w, sx, slow: true });
      }
      break; }
    // —— premium-v2：五星套装专属背饰 ——
    case 'butterflies': { // 绕在身后的几只发光蝴蝶，会扇动翅膀
      const bm = mat(c, { opacity: 0.85, rough: 0.3, emissive: c, ei: 0.6 });
      const im = mat(def.inner || '#ffffff', { opacity: 0.9, emissive: def.inner || '#ffffff', ei: 0.5 });
      [[-0.44, 0.64, -0.3, 1], [0.48, 0.42, -0.34, 0.8], [0.22, 0.9, -0.4, 0.7], [-0.32, 0.2, -0.36, 0.65]].slice(0, def.n || 3).forEach(([x, y, z, k], i) => {
        const b = group(x, y, z);
        for (const sx of [-1, 1]) {
          const w = group(0, 0, 0);
          w.add(butterflyWing(0.2 * k, sx, true, bm), butterflyWing(0.18 * k, sx, false, im));
          b.add(w); refs.wings.push({ node: w, sx });
        }
        b.rotation.set(0.3, i % 2 ? 0.5 : -0.4, i % 2 ? 0.2 : -0.2); g.add(b);
      });
      break; }
    case 'shards': { // 悬在身后的一圈冰晶棱片（生于无瑕）
      const cm = mat(c, { opacity: 0.8, rough: 0.12, metal: 0.25, emissive: c, ei: 0.35 });
      for (const [x, y, rz, h] of [[-0.46, 0.5, 0.5, 0.34], [0.46, 0.5, -0.5, 0.34], [-0.3, 0.86, 0.2, 0.26], [0.3, 0.86, -0.2, 0.26], [0, 1.02, 0, 0.3], [-0.56, 0.16, 0.9, 0.22], [0.56, 0.16, -0.9, 0.22]]) {
        const sh = group(x, y, -0.3);
        sh.add(frustum(0.01, 0.1, h * 0.6, cm, 0, 0, 0, { ...ns }));
        sh.add(frustum(0.1, 0.01, h * 0.4, cm, 0, -h * 0.4, 0, { ...ns }));
        sh.rotation.z = rz; g.add(sh);
      }
      break; }
    case 'windkey': { // 插在背后的八音盒发条钥匙（古典乐章）
      const gm = mat(c, { rough: 0.3, metal: 0.6 }), k = group(0, 0.3, -0.18);
      k.add(cbox(0.06, 0.06, 0.24, gm, 0, 0, -0.1, { r: 0.02 }));
      for (const sx of [-1, 1]) k.add(torus(0.1, 0.03, gm, sx * 0.12, 0, -0.24));
      k.add(cbox(0.1, 0.1, 0.05, def.knot || '#b9b6f2', 0, 0, 0, { r: 0.03 }));
      g.add(k); break; }
    case 'tail': { // 蓬松的猫妖长尾，尾尖一撮异色（缘缘长相念）
      const t = group(0, 0.06, -0.2);
      for (let i = 0; i < 5; i++) t.add(cbox(0.17 - i * 0.012, 0.17 - i * 0.012, 0.2, i === 4 ? def.tip || '#ffffff' : c, 0.02 * i * i, i * 0.1, -0.1 - i * 0.14, { r: 0.07, rx: -0.5 - i * 0.12 }));
      g.add(t); refs.hairSwing.push({ node: t, amt: 0.8 }); break; }
    case 'starhalo': { // 身后缓缓亮着的一环星辰，可带一道流星尾迹（灵谕未启 / 流星绚烂时）
      const sm = mat(c, { rough: 0.25, emissive: c, ei: 0.7 }), h = group(0, 0.62, -0.32);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, k = i % 2, st = group(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0);
        st.add(cbox(0.1 - k * 0.04, 0.1 - k * 0.04, 0.02, sm, 0, 0, 0, { rz: 0.785, ...ns }));
        st.add(cbox(0.03, 0.16 - k * 0.06, 0.02, sm, 0, 0, 0, { ...ns }));
        st.add(cbox(0.16 - k * 0.06, 0.03, 0.02, sm, 0, 0, 0, { ...ns }));
        h.add(st);
      }
      h.add(torus(0.46, 0.008, mat(def.inner || c, { emissive: def.inner || c, ei: 0.4, opacity: 0.7 }), 0, 0, 0, { ...ns }));
      g.add(h);
      if (def.trail) {
        g.add(cbox(0.035, 0.56, 0.03, sm, 0.5, 1.06, -0.34, { rz: 0.9, ...ns }));
        g.add(cbox(0.1, 0.1, 0.03, sm, 0.28, 0.88, -0.34, { rz: 0.785, ...ns }));
      }
      break; }
    case 'firework': { // 在肩后绽开的两朵花焰（缀夜希光）
      const fm = mat(c, { rough: 0.3, emissive: c, ei: 0.8 }), f2 = mat(def.inner || '#ffffff', { emissive: def.inner || '#ffffff', ei: 0.8 });
      for (const [cx, cy, k] of [[-0.44, 0.8, 1], [0.46, 0.56, 0.75]]) {
        const h = group(cx, cy, -0.34);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          h.add(cbox(0.02, 0.2 * k, 0.02, i % 2 ? fm : f2, Math.sin(a) * 0.16 * k, Math.cos(a) * 0.16 * k, 0, { rz: -a, ...ns }));
          h.add(cbox(0.04, 0.04, 0.02, fm, Math.sin(a) * 0.3 * k, Math.cos(a) * 0.3 * k, 0, { rz: 0.78, ...ns }));
        }
        g.add(h);
      }
      break; }
    case 'bigflower': { // 斜背在身后的大花伞（飞花的追忆）
      const f = group(0, 0.36, -0.22);
      f.add(cbox(0.05, 1.3, 0.05, '#7cc77a', 0, 0.3, 0, { r: 0.02 }));
      const hd = group(0, 1.0, -0.02);
      for (let i = 0; i < 14; i++) {
        const front = i > 6, a = (i + (front ? 0.5 : 0)) / 7 * Math.PI * 2, blade = petalBlade(front ? 0.26 : 0.32, front ? 0.36 : 0.52, front ? 0.1 : 0.06, front ? def.inner : c);
        blade.position.z = front ? 0.03 : 0;
        blade.rotation.z = a;
        hd.add(blade);
      }
      hd.add(sph(0.12, '#ffe27a', 0, 0, 0.05, ns));
      f.add(hd); f.rotation.z = -0.4; g.add(f); break; }
    case 'balloon':
    case 'bag':
    case 'bow':
      break;
    case 'wings': { // 半透明的精灵蝶翼（花漾梦萦）
      const m1 = mat(c, { opacity: 0.72, rough: 0.3, emissive: c, ei: 0.25 });
      const m2 = mat(def.inner, { opacity: 0.8, rough: 0.3, emissive: def.inner, ei: 0.3 });
      for (const sx of [-1, 1]) {
        const w = group(sx * 0.05, 0.28, -0.18);
        const inset = (upper, size, x, y) => { const pane = butterflyWing(size, sx, upper, m2); pane.position.set(sx * x, y, 0); pane.scale.z = 1.6; return pane; };
        w.add(butterflyWing(0.68, sx, true, m1), inset(true, 0.42, 0.12, 0.1), butterflyWing(0.6, sx, false, m1), inset(false, 0.36, 0.09, -0.05));
        g.add(w); refs.wings.push({ node: w, sx });
      }
      break; }
    default: SEASON_BACK[def.back]?.(g, def, refs);
  }
}
