// 《无限暖暖》十一套裙装的专属部件：天鹅童话、群星绽放时、清爽茶会时、漫夜灯语、森息浮光、气球漫游记、
// 蛙蛙风尚、遇上喵喵雨、云朵白日梦、故乡的风、心愿金蔷薇。
// clothing-hair-acc.js / clothing-parts.js 遇到自己没有的款式名时到这里取。
import { cbox, cyl, frustum, sph, torus, group, mat } from '../core/kit.js';
import { bowPair, butterflyWing, capDome, frillRing, rose } from './clothing-shapes.js';
import { petalBlade, posy, slat, star } from './soft-shapes.js';
import { heart, ns } from './furniture-parts.js';

const shine = (color, ei = 0.5) => mat(color, { rough: 0.3, emissive: color, ei });
const squash = (mesh, x, y, z) => { mesh.scale.set(x, y, z); return mesh; };
const at = (node, x, y, z, pitch = 0, yaw = 0, roll = 0) => {
  node.position.set(x, y, z);
  node.rotation.order = 'YXZ';
  node.rotation.set(pitch, yaw, roll);
  return node;
};

// ————————————————— 共用小物 —————————————————
// 五瓣小花：花面朝 +z，花心一颗珠子
const bloom = (size, color, core) => group(0, 0, 0, posy(size, color), sph(size * 0.3, core, 0, 0, size * 0.18, { seg: 6, ...ns }));
// 竖着的羽毛：根部在 (x, y, z)，lean 是朝 +x 歪的角度，curl 为负时羽尖往后弯
const feather = (width, length, color, x, y, z, lean, curl = -0.05) => at(petalBlade(width, length, curl, color), x, y, z, 0, 0, Math.PI - lean);
// 小蘑菇：菌柄底部在原点；glow 给出时整朵伞盖会亮
function shroom(size, cap, stem, dot, glow = 0) {
  const g = group(0, 0, 0, cyl(size * 0.17, size * 0.23, size * 0.66, stem, 0, 0, 0, ns), squash(sph(size * 0.5, glow ? shine(cap, glow) : cap, 0, size * 0.66, 0), 1, 0.68, 1));
  for (const [a, tilt] of [[0.4, 0.5], [2.3, 0.75], [4.3, 0.6]]) g.add(squash(sph(size * 0.085, dot, Math.sin(a) * Math.sin(tilt) * size * 0.49, size * 0.66 + Math.cos(tilt) * size * 0.33, Math.cos(a) * Math.sin(tilt) * size * 0.49, { seg: 6, ...ns }), 1, 0.7, 1));
  return g;
}
// 小猫剪影：一张圆脸加两只尖耳朵，贴在布面上
function catMark(size, color) {
  const g = group(0, 0, 0, squash(sph(size * 0.5, color, 0, 0, 0, { seg: 10, ...ns }), 1, 0.84, 0.3));
  for (const sx of [-1, 1]) g.add(at(slat(size * 0.36, size * 0.36, size * 0.2, color), sx * size * 0.27, size * 0.3, 0, 0, 0, sx * 0.5));
  return g;
}

// ————————————————— 发型 —————————————————
const longBack = (swing, c, s, width = 0.78, length = 0.62) => {
  swing.add(cbox(width, length, 0.16, c, 0, -length / 2 + 0.02, 0, { r: 0.07 }));
  for (let i = -1; i <= 1; i++) swing.add(cbox(width * 0.32, 0.2, 0.17, i ? c : s, i * width * 0.3, -length + (i ? 0.03 : -0.02), 0, { r: 0.07 }));
};
const sideLocks = (g, sw, c, s, length = 0.42) => {
  for (const sx of [-1, 1]) {
    const lock = group(sx * 0.43, 0.02, 0.17, cbox(0.1, length, 0.12, c, 0, -length / 2, 0, { r: 0.045 }), cbox(0.085, 0.12, 0.1, s, 0, -length, 0, { r: 0.04 }));
    g.add(lock);
    sw(lock, 0.5);
  }
};
// 麻花辫：一节一节左右错开，辫尾系绳，下面留一撮发梢
function plait(x, y, z, { count, width, color, shade, tie }) {
  const braid = group(x, y, z), step = width * 0.72;
  for (let i = 0; i < count; i++) {
    const w = width * (1 - i * 0.025);
    braid.add(cbox(w, w * 0.9, w * 0.94, i % 2 ? shade : color, (i % 2 ? 0.12 : -0.12) * w, -i * step, 0, { r: w * 0.36, rz: i % 2 ? 0.3 : -0.3 }));
  }
  const end = -count * step;
  braid.add(cbox(width * 0.74, width * 0.3, width * 0.74, tie, 0, end + width * 0.12, 0, { r: width * 0.12 }), frustum(width * 0.5, width * 0.86, width * 0.9, shade, 0, end - width * 0.86, 0));
  return braid;
}
export const SEASON_HAIR = {
  // 两束高卷马尾：蝴蝶结下面一团团左右绕着往下（云朵白日梦）
  cloudtwin(g, { c, s, def, sw }) {
    for (const sx of [-1, 1]) {
      const tail = group(sx * 0.49, 0.2, -0.08);
      tail.add(at(bowPair(def.tie, 0.14, 0.11, 0.07, def.tie), sx * 0.02, 0.02, 0.02, 0, sx * 0.9));
      for (let i = 0; i < 7; i++) {
        const r = 0.13 - Math.abs(i - 2) * 0.011;
        tail.add(squash(sph(r, i % 2 ? s : c, sx * (0.05 + i * 0.012 + Math.sin(i * 1.7) * 0.05), -0.1 - i * 0.128, Math.cos(i * 1.7) * 0.045, { seg: 12 }), 1, 0.9, 1));
      }
      g.add(tail);
      sw(tail, 0.8);
    }
  },
  // 及腰直发：背后一整幅长发，两鬓各一缕（天鹅童话）
  silklong(g, { swing, c, s, sw }) {
    longBack(swing, c, s, 0.84, 0.84);
    for (const x of [-0.2, 0.06, 0.24]) swing.add(cbox(0.03, 0.6, 0.02, s, x, -0.36, -0.078, { r: 0.008, ...ns }));
    sideLocks(g, sw, c, s, 0.58);
  },
  // 泡泡长辫：一节节收紧的长辫绕到身侧，额前两缕卷发（群星绽放时）
  bubblebraid(g, { swing, c, s, def, sw }) {
    swing.add(cbox(0.8, 0.2, 0.17, c, 0, -0.04, 0.01, { r: 0.07 }), cbox(0.5, 0.18, 0.16, s, 0.14, -0.15, 0.02, { r: 0.07 }));
    const braid = group(0.43, -0.22, -0.06);
    for (let i = 0; i < 5; i++) {
      const r = 0.112 - i * 0.008, x = i * 0.034, y = -0.02 - i * 0.162;
      braid.add(squash(sph(r, i % 2 ? s : c, x, y, 0), 1, 0.94, 1), cyl(r * 0.52, r * 0.52, 0.035, def.tie, x + 0.017, y - 0.097, 0, ns));
    }
    braid.add(frustum(0.05, 0.12, 0.12, s, 0.17, -0.9, 0));
    g.add(braid);
    sw(braid, 0.5);
    for (const sx of [-1, 1]) {
      const curl = group(sx * 0.42, 0.02, 0.24);
      for (let i = 0; i < 4; i++) curl.add(cbox(0.075, 0.13, 0.08, i % 2 ? s : c, (i % 2 ? 0.022 : -0.022) * sx, -0.07 - i * 0.1, 0, { r: 0.034, rz: (i % 2 ? -0.4 : 0.4) * sx }));
      g.add(curl);
      sw(curl, 0.5);
    }
    for (let i = 0; i < 6; i++) g.add(cbox(0.15, 0.11, 0.13, i % 2 ? s : c, -0.36 + i * 0.145, 0.355 + Math.sin(i / 5 * Math.PI) * 0.035, 0.2 - i * 0.04, { r: 0.05, rz: i % 2 ? 0.35 : -0.35 }));
  },
  // 蓬松短卷发，两侧各挂一条细辫（漫夜灯语）
  mothbob(g, { swing, c, s, def, sw }) {
    swing.add(cbox(0.86, 0.26, 0.2, c, 0, -0.13, 0.02, { r: 0.08 }));
    for (let i = 0; i < 4; i++) swing.add(cbox(0.27, 0.2, 0.23, i % 2 ? s : c, -0.33 + i * 0.22, -0.26, i % 2 ? -0.02 : 0.03, { r: 0.085 }));
    for (const sx of [-1, 1]) {
      g.add(cbox(0.13, 0.3, 0.5, c, sx * 0.4, -0.2, -0.1, { r: 0.05 }));
      for (let i = 0; i < 2; i++) g.add(cbox(0.2, 0.2, 0.24, i % 2 ? c : s, sx * 0.43, -0.31, -0.22 + i * 0.22, { r: 0.08 }));
      const thin = plait(sx * 0.41, -0.24, 0.24, { count: 5, width: 0.082, color: c, shade: s, tie: def.tie });
      thin.add(sph(0.045, def.tie, 0, -0.4, 0, ns));
      g.add(thin);
      sw(thin, 0.6);
    }
  },
  // 蓬松长卷发：可以加鬓边两条细辫（故乡的风），或头顶绕一圈编发（心愿金蔷薇）
  softwave(g, { swing, c, s, def, sw }) {
    swing.add(cbox(0.82, 0.5, 0.16, c, 0, -0.23, 0, { r: 0.07 }));
    // 背后四缕波浪左右错着弯，只有发尾压深一档
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) swing.add(cbox(0.21, 0.27, 0.1, k === 2 ? s : c, -0.31 + i * 0.207 + (k % 2 ? 0.022 : -0.022), -0.09 - k * 0.22, k === 2 ? -0.02 : -0.07, { r: 0.05, rz: k % 2 ? 0.15 : -0.15 }));
    for (const sx of [-1, 1]) {
      const curl = group(sx * 0.43, 0, 0.17);
      for (let i = 0; i < 4; i++) curl.add(cbox(0.11, 0.15, 0.12, i % 2 ? s : c, (i % 2 ? 0.024 : -0.016) * sx, -0.08 - i * 0.12, 0, { r: 0.048, rz: (i % 2 ? -0.3 : 0.3) * sx }));
      g.add(curl);
      sw(curl, 0.5);
      if (!def.frontPlaits) continue;
      const thin = plait(sx * 0.33, -0.18, 0.4, { count: 5, width: 0.075, color: c, shade: s, tie: def.tie });
      g.add(thin);
      sw(thin, 0.6);
    }
    if (def.crownBraid) for (let i = 0; i < 7; i++) g.add(cbox(0.15, 0.11, 0.13, i % 2 ? s : c, -0.4 + i * 0.133, 0.35 + Math.sin(i / 6 * Math.PI) * 0.045, 0.16, { r: 0.05, rz: i % 2 ? 0.35 : -0.35 }));
  },
  // 双麻花辫：长短粗细由 plaits 决定（森息浮光 / 气球漫游记）
  plaits(g, { swing, c, s, def, sw }) {
    swing.add(cbox(0.8, 0.14, 0.14, c, 0, -0.06, 0.02, { r: 0.05 }));
    for (const sx of [-1, 1]) {
      const braid = plait(sx * 0.42, -0.24, 0.06, { ...def.plaits, color: c, shade: s, tie: def.tie });
      braid.rotation.z = sx * 0.05;
      g.add(braid);
      sw(braid, 0.7, braid.rotation.z);
    }
  },
};

// ————————————————— 头饰 —————————————————
// 猫脸五官：朝 face 指的方向贴在圆面上（1 是正前，-1 是背面）
function catFace(x, y, z, gap, face = 1) {
  const g = group(x, y, z);
  for (const sx of [-1, 1]) {
    g.add(sph(gap * 0.27, '#4a3d4c', sx * gap, 0, 0, { seg: 8, ...ns }), squash(sph(gap * 0.42, '#ffb3c0', sx * gap * 1.7, -gap * 0.62, -face * gap * 0.2, { seg: 8, ...ns }), 1, 0.65, 0.35));
    for (const k of [-1, 1]) g.add(cbox(gap * 0.9, gap * 0.09, gap * 0.09, '#8b7b86', sx * gap * 2.2, -gap * (0.45 - k * 0.22), -face * gap * 0.42, { r: gap * 0.03, rz: sx * k * 0.18, ry: sx * face * 0.45, ...ns }));
  }
  g.add(squash(sph(gap * 0.18, '#f08a9d', 0, -gap * 0.42, face * gap * 0.1, { seg: 6, ...ns }), 1.3, 0.85, 1));
  return g;
}
export const SEASON_ACC = {
  // 青蛙帽：圆顶短檐，头顶两只鼓眼睛，额前架一副护目镜
  froghat(g, def) {
    const hat = group(0, 0.37, -0.03);
    hat.add(capDome(0.58, 0.32, def.color), squash(cyl(0.34, 0.34, 0.05, def.brim, 0, -0.035, 0.4, ns), 1.2, 1, 0.8), cyl(0.578, 0.578, 0.045, def.brim, 0, 0.055, 0, ns));
    for (const sx of [-1, 1]) {
      hat.add(sph(0.15, def.color, sx * 0.24, 0.32, 0.12), sph(0.098, '#ffffff', sx * 0.24, 0.34, 0.215, ns), sph(0.05, '#3d3a34', sx * 0.235, 0.34, 0.3, ns), sph(0.018, '#ffffff', sx * 0.22, 0.365, 0.345, { seg: 6, ...ns }));
      hat.add(torus(0.105, 0.028, def.rim, sx * 0.145, 0.1, 0.565, ns), squash(sph(0.092, mat('#cdeaf5', { rough: 0.12, opacity: 0.7 }), sx * 0.145, 0.1, 0.56, ns), 1, 1, 0.3), squash(sph(0.05, '#ffb3a8', sx * 0.43, 0.14, 0.34, { seg: 8, ...ns }), 1, 0.7, 0.6));
    }
    hat.add(cbox(0.08, 0.03, 0.03, def.rim, 0, 0.1, 0.575, { r: 0.012, ...ns }));
    g.add(hat);
  },
  // 带猫耳的雨帽：两侧帽襟垂到脸边，正面一张小猫脸
  rainhood(g, def) {
    const hood = group(0, 0.36, -0.06);
    hood.add(capDome(0.6, 0.36, def.color), cyl(0.6, 0.6, 0.05, def.trim, 0, -0.045, 0, ns));
    for (const sx of [-1, 1]) {
      hood.add(at(frustum(0.015, 0.22, 0.2, def.color, 0, 0, 0, { sz: 0.6 }), sx * 0.3, 0.36, 0, 0, 0, -sx * 0.4), at(frustum(0.01, 0.11, 0.11, def.ear, 0, 0, 0, { sz: 0.4 }), sx * 0.295, 0.335, 0.055, 0, 0, -sx * 0.4));
      hood.add(cbox(0.11, 0.36, 0.46, def.color, sx * 0.52, -0.19, -0.08, { r: 0.05 }), sph(0.055, def.trim, sx * 0.53, -0.4, 0.1, { seg: 10 }));
    }
    hood.add(catFace(0, 0.17, 0.555, 0.1));
    g.add(hood);
  },
  // 斜戴的迷你热气球：条纹气囊、四根吊绳、小藤篮和蝴蝶结
  balloonhat(g, def) {
    const hat = group(0.22, 0.4, 0.04);
    hat.add(squash(sph(0.21, def.color, 0, 0.3, 0), 1, 1.08, 1));
    for (let i = 0; i < 3; i++) {
      const gore = squash(sph(0.21, i % 2 ? def.stripe2 : def.stripe, 0, 0, 0), 0.24, 1.087, 1.018);
      gore.position.y = 0.3;
      gore.rotation.y = i * Math.PI / 3;
      hat.add(gore);
    }
    hat.add(frustum(0.14, 0.07, 0.06, def.color, 0, 0.055, 0, ns), sph(0.03, def.stripe, 0, 0.535, 0, { seg: 8, ...ns }));
    for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) hat.add(cbox(0.008, 0.075, 0.008, def.basket, x * 0.032, 0.05, z * 0.032, { r: 0.003, ...ns }));
    hat.add(cbox(0.11, 0.075, 0.11, def.basket, 0, -0.005, 0, { r: 0.02 }), at(bowPair(def.stripe, 0.075, 0.06, 0.03, def.color), 0, 0.0, 0.075));
    for (const [x, y, z, r] of [[-0.13, -0.015, 0.02, 0.062], [0.13, -0.02, 0.01, 0.055], [-0.2, -0.03, 0.04, 0.042]]) hat.add(sph(r, '#ffffff', x, y, z, { seg: 10 }));
    hat.rotation.z = -0.22;
    g.add(hat);
  },
  // 天鹅羽冠：头侧扬起几片镶银边的羽毛，前面游着一只小天鹅
  swancrown(g, def) {
    const silver = mat(def.trim, { rough: 0.24 }), gem = shine(def.gem, 0.35);
    g.add(cbox(0.88, 0.03, 0.06, silver, 0, 0.385, 0.02, { r: 0.013 }));
    for (const [lean, length, z] of [[-0.12, 0.44, -0.12], [0.24, 0.52, -0.08], [0.6, 0.46, -0.04], [0.96, 0.36, 0], [1.3, 0.26, 0.04]]) {
      g.add(feather(0.17, length + 0.03, silver, 0.29, 0.34, z - 0.02, lean, -0.09), feather(0.13, length, def.color, 0.29, 0.34, z, lean, -0.09));
    }
    const swan = group(0.27, 0.43, 0.19, squash(sph(0.085, def.color, 0, 0, 0), 1.3, 0.8, 0.8), squash(sph(0.06, silver, 0.045, 0.035, 0.03, ns), 1.3, 0.8, 0.5));
    for (const [x, y, r] of [[-0.095, 0.045, 0.046], [-0.122, 0.095, 0.04], [-0.112, 0.148, 0.038], [-0.132, 0.19, 0.05]]) swan.add(sph(r, def.color, x, y, 0, ns));
    swan.add(cbox(0.05, 0.022, 0.026, '#ffb27d', -0.188, 0.18, 0, { r: 0.01, ...ns }));
    g.add(swan);
    for (let i = 0; i < 7; i++) { const k = i / 6; g.add(sph(0.018, i % 3 === 1 ? gem : def.color, 0.33 - k * 0.5, 0.345 - Math.sin(k * Math.PI) * 0.055, 0.415, ns)); }
    for (const sx of [-1, 1]) g.add(sph(0.026, def.color, sx * 0.49, -0.04, 0.12, ns), at(cbox(0.045, 0.045, 0.03, gem, 0, 0, 0, { r: 0.01, ...ns }), sx * 0.49, -0.1, 0.12, 0, 0, Math.PI / 4), at(star(0.026, silver), sx * 0.49, -0.165, 0.12));
  },
  // 鬓边的金黄珍珠花，耳下一对花铃
  goldblossom(g, def) {
    for (const [length, angle, z] of [[0.2, 1.25, 0.33], [0.24, 0.55, 0.3], [0.2, 2.2, 0.35], [0.17, -0.7, 0.37]]) g.add(feather(0.075, length, def.leaf, 0.3, 0.3, z, angle, 0.02));
    for (const [size, color, x, y, z, yaw] of [[0.125, def.color, 0.27, 0.3, 0.41, 0.25], [0.105, def.color2, 0.42, 0.37, 0.31, 0.8], [0.088, def.color, 0.13, 0.385, 0.37, -0.1]]) g.add(at(bloom(size, color, def.core), x, y, z, -0.25, yaw, size * 9));
    for (const [x, y, z] of [[0.45, 0.45, 0.3], [0.49, 0.5, 0.27]]) g.add(squash(sph(0.032, def.core, x, y, z, ns), 0.8, 1.3, 0.8));
    g.add(at(bloom(0.07, def.color2, def.core), -0.36, 0.34, 0.38, -0.2, -0.4));
    for (const sx of [-1, 1]) g.add(at(posy(0.045, def.color), sx * 0.49, -0.03, 0.12, 0, sx * 0.9), cyl(0.026, 0.055, 0.075, def.color2, sx * 0.49, -0.135, 0.12, ns), squash(sph(0.02, def.core, sx * 0.49, -0.17, 0.12, ns), 0.8, 1.6, 0.8));
  },
  // 立着一圈白花边的缎带发箍，侧面的蝴蝶结翘成猫耳朵
  teaband(g, def) {
    g.add(cbox(0.92, 0.06, 0.12, def.band, 0, 0.385, 0.08, { r: 0.026 }));
    for (let i = 0; i < 9; i++) {
      const t = i / 4 - 1;
      g.add(cbox(0.135, 0.17, 0.045, def.color, t * 0.41, 0.475 - t * t * 0.055, 0.075, { r: 0.05, rz: -t * 0.45 }), sph(0.017, def.band, t * 0.41, 0.468 - t * t * 0.055, 0.103, { seg: 6, ...ns }));
    }
    for (const sx of [-1, 1]) {
      g.add(sph(0.036, def.bell, sx * 0.475, 0.26, 0.12, ns));
      for (const k of [-1, 1]) g.add(cbox(0.05, 0.2, 0.02, def.band, sx * 0.475, 0.15, 0.12 + k * 0.035, { r: 0.009, rx: -k * 0.2 }));
    }
    const ears = group(0.2, 0.55, -0.06);
    for (const sx of [-1, 1]) ears.add(at(frustum(0.03, 0.17, 0.19, def.band, 0, 0, 0, { sz: 0.45 }), sx * 0.11, 0.01, 0, 0, 0, -sx * 0.62));
    ears.add(cbox(0.1, 0.1, 0.11, def.band, 0, -0.03, 0.01, { r: 0.035 }));
    ears.rotation.z = -0.16;
    g.add(ears);
  },
  // 两团绒球，下面折着羽叶
  mothpuffs(g, def) {
    for (const sx of [-1, 1]) {
      for (const [lean, length] of [[2.0, 0.27], [2.5, 0.31], [1.45, 0.21]]) g.add(feather(0.095, length, def.wing, sx * 0.35, 0.4, 0.26, sx * lean, 0.03));
      g.add(sph(0.115, def.color, sx * 0.34, 0.42, 0.26), sph(0.052, def.color, sx * 0.43, 0.31, 0.32, ns), sph(0.036, def.color, sx * 0.26, 0.33, 0.38, ns));
    }
  },
  // 宽大的蘑菇帽：帽里一圈白荷叶边，帽顶长着两朵小蘑菇
  mushroomhat(g, def) {
    const hat = group(0, 0.4, -0.03);
    hat.add(capDome(0.68, 0.38, def.color), cyl(0.6, 0.6, 0.03, def.lining, 0, -0.045, 0, ns), at(frillRing(0.57, 0.15, 14, def.lining), 0, -0.02, 0));
    hat.add(cyl(0.625, 0.672, 0.07, def.band, 0, 0.11, 0));
    for (const [a, tilt, size] of [[0.55, 0.72, 0.066], [-0.5, 0.66, 0.056], [1.6, 0.76, 0.062], [2.6, 0.7, 0.066], [3.7, 0.74, 0.056], [-1.5, 0.72, 0.066], [0, 0.32, 0.05]]) {
      hat.add(squash(sph(size, def.dot, Math.sin(a) * Math.sin(tilt) * 0.67, 0.02 + Math.cos(tilt) * 0.355, Math.cos(a) * Math.sin(tilt) * 0.67, { seg: 8, ...ns }), 1, 0.6, 1));
    }
    const knot = bowPair(def.band, 0.17, 0.14, 0.06, def.band);
    hat.add(at(knot, 0.3, 0.15, 0.6, -0.2, 0.48));
    for (const [x, z, size, lean] of [[-0.09, 0.06, 0.24, 0.14], [0.1, 0.0, 0.18, -0.2]]) hat.add(at(shroom(size, def.color, def.stem, def.dot), x, 0.37, z, 0, 0, lean));
    for (const [x, y, z] of [[-0.42, 0.2, 0.4], [-0.52, 0.15, 0.27]]) hat.add(at(bloom(0.075, '#fff6f0', '#ffc9c0'), x, y, z, -0.5, -0.8));
    hat.rotation.set(-0.1, 0, -0.07);
    g.add(hat);
  },
  // 麦穗花环：麦粒两两斜着排成一圈，正面别玫瑰，耳边一对小白鸟
  harvestwreath(g, def) {
    skirtRing({ top: 0.95, bot: 0.95, length: 1, depth: 0.98 }, 0, 30).forEach((spot, i) => {
      for (const k of [-1, 1]) g.add(at(squash(sph(0.046, i % 3 ? def.color : def.color2, 0, 0, 0, { seg: 6, ...ns }), 0.62, 1.5, 0.72), spot.x, 0.36 + k * 0.034, spot.z, 0.2, spot.yaw, k * 0.75));
    });
    for (const [size, color, x, y, z, yaw] of [[0.15, def.rose, 0.2, 0.39, 0.47, 0.2], [0.12, def.rose2, 0.36, 0.38, 0.43, 0.6], [0.13, def.rose, -0.28, 0.38, 0.46, -0.3], [0.1, def.rose2, -0.42, 0.36, 0.38, -0.8]]) g.add(at(rose(size, color, color, 0, 0, 0), x, y, z, 1.15, yaw));
    for (const [x, y, z, lean] of [[0.09, 0.4, 0.49, 0.9], [0.3, 0.44, 0.45, -0.3], [-0.17, 0.4, 0.49, -0.9], [-0.36, 0.42, 0.43, 0.5]]) g.add(feather(0.062, 0.12, def.leaf, x, y, z, lean, 0.03));
    for (const sx of [-1, 1]) {
      g.add(squash(sph(0.036, '#ffffff', sx * 0.5, -0.06, 0.13, { seg: 8, ...ns }), 0.7, 0.75, 1.5));
      for (const lean of [0.7, -0.7]) g.add(feather(0.045, 0.1, '#ffffff', sx * 0.515, -0.055, 0.12, lean, 0.01));
    }
    for (const k of [-1, 1]) g.add(cbox(0.07, 0.3, 0.025, def.ribbon, 0.49, 0.2, -0.18 + k * 0.05, { r: 0.01, rx: k * 0.16 }));
  },
  // 藤蔓花冠：头顶一道金色弧枝，两侧各开一簇蔷薇，珍珠链垂过额前
  rosecrown(g, def) {
    const gold = mat(def.color, { rough: 0.28 }), pale = mat(def.color2, { rough: 0.3 });
    const arch = (r, a) => [Math.cos(a) * r, 0.14 + Math.sin(a) * r];
    g.add(torus(0.51, 0.02, gold, 0, 0.14, 0.02, ns));
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.18 + i * 0.08), [x, y] = arch(0.51, a);
      g.add(feather(0.06, i % 2 ? 0.12 : 0.085, i % 2 ? pale : gold, x, y, 0.03, Math.PI / 2 - a + (i % 2 ? 0 : 0.5), 0.01));
    }
    g.add(at(star(0.065, gold), 0, 0.71, 0.05), sph(0.03, def.gem, 0, 0.6, 0.06, ns));
    for (const sx of [-1, 1]) {
      for (const [size, a, z] of [[0.18, 0.06, 0.11], [0.13, 0.4, 0.08]]) { const [x, y] = arch(0.51, a); g.add(at(rose(size, gold, pale, 0, 0, 0), sx * x, y, z, 1.2, sx * 0.55)); }
      for (const k of [-1, 1]) g.add(at(butterflyWing(0.085, k, true, pale), sx * 0.5, -0.17, 0.15, 0, sx * 0.7));
      g.add(sph(0.02, def.gem, sx * 0.5, -0.07, 0.15, ns));
    }
    for (let i = 0; i < 9; i++) { const k = i / 8; g.add(sph(i === 4 ? 0.028 : 0.017, i % 2 ? gold : def.gem, (k - 0.5) * 0.72, 0.335 - Math.sin(k * Math.PI) * 0.075, 0.42, ns)); }
  },
  // 长条气球拧成的大蝴蝶结，发箍两侧别着小花
  balloonbow(g, def) {
    const rubber = mat(def.color, { rough: 0.14, metal: 0.06 });
    for (let i = 0; i < 9; i++) { const t = i / 4 - 1; g.add(sph(0.058, def.band, t * 0.45, 0.4 - t * t * 0.07, 0.09, { seg: 8, ...ns })); }
    for (const sx of [-1, 1]) {
      const loop = group(sx * 0.2, 0.68, 0.06, squash(torus(0.17, 0.056, rubber), 0.86, 1.28, 1));
      loop.add(at(squash(sph(0.022, def.shineColor, 0, 0, 0, ns), 0.7, 2.2, 0.5), -0.115 * sx, 0.12, 0.05, 0, 0, sx * 0.5));
      loop.rotation.z = -sx * 0.5;
      g.add(loop, at(bloom(0.105, def.flower, def.flower2), sx * 0.43, 0.29, 0.26, -0.1, sx * 0.8), at(bloom(0.08, def.flower2, def.flower), sx * 0.475, 0.14, 0.25, 0, sx * 1.1));
    }
    g.add(sph(0.075, rubber, 0, 0.47, 0.07));
  },
};

// ————————————————— 背饰 —————————————————
// 摆动会接管节点的 x、z 转角：固定的左右歪斜交给 baseZ，往后翘的角度放在 tilted 的内层
const swaying = (g, refs, node, amt, baseZ = 0) => { node.rotation.z = baseZ; g.add(node); refs.hairSwing.push({ node, amt, baseZ }); };
const tilted = (x, y, z, pitch, ...parts) => { const inner = group(0, 0, 0, ...parts); inner.rotation.x = pitch; return group(x, y, z, inner); };
const packStraps = (g, color) => { for (const sx of [-1, 1]) g.add(cbox(0.06, 0.34, 0.12, color, sx * 0.17, 0.02, 0.0, { r: 0.022 })); };
const backBow = (color, w, h, d, knot, y, z) => { const bow = bowPair(color, w, h, d, knot); return at(bow, 0, y, z, 0, Math.PI); };
export const SEASON_BACK = {
  // 肩后一柄大荷叶伞：叶心一颗水珠，旁边斜出一朵花苞
  lotusumbrella(g, def, refs) {
    const stick = (ax, ay, bx, by, thick, z) => at(cbox(thick, Math.hypot(bx - ax, by - ay), thick, def.stem, 0, 0, 0, { r: thick * 0.4 }), (ax + bx) / 2, (ay + by) / 2, z, 0, 0, Math.atan2(ax - bx, by - ay));
    g.add(stick(0.06, -0.02, 0.6, 1.2, 0.045, -0.24), stick(0.16, 0.2, 0.56, 0.5, 0.03, -0.26));
    const leaf = group(0, 0, 0, capDome(0.5, 0.17, def.color), cyl(0.485, 0.485, 0.015, def.under, 0, -0.022, 0, ns), squash(sph(0.06, mat('#d8f3ff', { rough: 0.08, opacity: 0.85 }), 0.02, 0.19, 0, ns), 1, 0.75, 1));
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2;
      leaf.add(at(cbox(0.014, 0.012, 0.27, def.vein, 0, 0, 0, { r: 0.005, ...ns }), Math.sin(a) * 0.25, 0.15, Math.cos(a) * 0.25, 0.22, a));
    }
    leaf.rotation.set(-0.3, 0, -0.38);
    swaying(g, refs, group(0.6, 1.2, -0.24, leaf), 0.1);
    const bud = group(0.57, 0.52, -0.26, squash(sph(0.085, def.bud, 0, 0.04, 0), 0.9, 1.3, 0.9), squash(sph(0.05, '#ffd3dd', 0, 0.12, 0, ns), 0.8, 1.2, 0.8));
    for (const sx of [-1, 1]) bud.add(feather(0.07, 0.12, def.color, sx * 0.03, -0.04, -0.01, sx * 0.7, 0.03));
    g.add(bud);
    g.add(backBow(def.under, 0.17, 0.13, 0.06, def.bud, 0.14, -0.21));
  },
  // 猫脸小书包，旁边飘着一朵下雨的云
  kittypack(g, def) {
    packStraps(g, def.strap);
    for (const sx of [-1, 1]) g.add(cbox(0.072, 0.045, 0.135, def.ribbon, sx * 0.17, 0.11, 0, { r: 0.018, ...ns }), sph(0.028, def.face, sx * 0.17, 0.17, -0.07, { seg: 8, ...ns }), cbox(0.05, 0.042, 0.22, def.strap, sx * 0.13, 0.195, -0.14, { r: 0.016 }));
    // 明黄色的猫头包身，正面嵌一张眯眼笑的白猫脸
    const pack = group(0, 0.1, -0.36, squash(sph(0.23, def.color), 1.12, 0.95, 0.8), squash(sph(0.15, def.face, 0, 0.012, -0.1, ns), 1.15, 0.95, 0.66),
      squash(torus(0.17, 0.016, def.trim, 0, 0.012, -0.148, ns), 1, 0.84, 1));
    for (const sx of [-1, 1]) {
      pack.add(at(frustum(0.012, 0.15, 0.14, def.color, 0, 0, 0, { sz: 0.6 }), sx * 0.15, 0.23, 0, 0, 0, -sx * 0.42), at(frustum(0.008, 0.075, 0.075, def.ear, 0, 0, 0, { sz: 0.4 }), sx * 0.148, 0.215, -0.045, 0, 0, -sx * 0.42));
      for (const k of [-1, 1]) pack.add(cbox(0.046, 0.013, 0.012, '#4a3d4c', sx * 0.062, 0.035 + k * 0.012, -0.204, { r: 0.005, rz: k * sx * 0.5, ...ns }));
      pack.add(squash(sph(0.024, '#ffb3c0', sx * 0.103, -0.012, -0.19, { seg: 8, ...ns }), 1, 0.66, 0.4), sph(0.042, def.face, sx * 0.052, -0.222, -0.155, { seg: 10, ...ns }));
    }
    pack.add(squash(sph(0.012, '#f08a9d', 0, -0.006, -0.2, { seg: 6, ...ns }), 1.3, 0.85, 1), backBow(def.bow, 0.13, 0.095, 0.045, def.knot, -0.128, -0.19));
    g.add(pack);
  },
  // 几朵小云跟在肩后，云缝里漏出星星
  cloudfloat(g, def, refs) {
    const puff = (k) => group(0, 0, 0, squash(sph(k * 0.5, def.color, 0, 0, 0, { seg: 14 }), 1, 0.85, 0.66), squash(sph(k * 0.34, def.color, -k * 0.46, -k * 0.1, 0, { seg: 12 }), 1, 0.9, 0.66), squash(sph(k * 0.38, def.color, k * 0.45, -k * 0.07, 0, { seg: 12 }), 1, 0.85, 0.66), cbox(k * 1.02, k * 0.3, k * 0.42, def.color, 0, -k * 0.21, 0, { r: k * 0.14 }));
    for (const [x, y, z, k] of [[-0.66, 0.66, -0.28, 0.34], [0.68, 0.34, -0.3, 0.28], [-0.52, -0.02, -0.34, 0.2]]) swaying(g, refs, group(x, y, z, puff(k)), 0.25);
    for (const [x, y, size] of [[0.56, 0.74, 0.07], [-0.3, 0.9, 0.045], [0.5, -0.04, 0.038]]) g.add(at(star(size, shine(def.star, 0.55)), x, y, -0.3, 0, Math.PI));
    g.add(backBow(def.color, 0.2, 0.16, 0.07, def.star, 0.15, -0.2));
  },
  // 裙后三幅薄纱长尾：天鹅童话落白羽，群星绽放时落小黄花
  gauzetrain(g, def, refs) {
    const gauze = color => mat(color, { opacity: 0.72, rough: 0.34 });
    for (const [x, length, width, color, roll] of [[-0.2, 0.68, 0.4, def.inner, -0.16], [0.2, 0.68, 0.4, def.inner, 0.16], [0, 0.76, 0.46, def.color, 0]]) {
      const parts = [at(petalBlade(width, length, 0.1, gauze(color)), 0, 0, 0, 0, Math.PI)];
      const spots = def.motif === 'feather' ? [[-0.07, -0.24], [0.08, -0.4], [-0.05, -0.56]] : [[0.08, -0.17], [-0.09, -0.3], [0.07, -0.43], [-0.03, -0.57]];
      spots.forEach(([sx, y], i) => {
        const lift = -0.035 - 0.1 * (y / length) ** 2;
        if (def.motif === 'feather') parts.push(at(petalBlade(0.07, 0.15, 0.03, '#ffffff'), sx, y + 0.07, lift, 0, Math.PI, i % 2 ? 0.5 : -0.4), at(star(0.022, shine('#ffffff', 0.6)), -sx, y, lift));
        else parts.push(at(bloom(0.052 + (i % 2) * 0.012, i % 2 ? '#fbe9a8' : def.knot, '#ffffff'), sx, y, lift, 0, Math.PI, i));
      });
      swaying(g, refs, tilted(x, 0.13, x ? -0.2 : -0.235, 0.8, ...parts), 0.35, roll);
    }
    g.add(backBow(def.bow, 0.22, 0.17, 0.08, def.knot, 0.15, -0.25));
  },
  // 黑缎大蝴蝶结，两条长尾上各坐一只小猫
  catbow(g, def, refs) {
    g.add(backBow(def.lace, 0.36, 0.3, 0.05, def.lace, 0.24, -0.185), backBow(def.color, 0.32, 0.25, 0.09, def.color, 0.24, -0.22), sph(0.045, def.bell, 0, 0.2, -0.3, ns));
    for (const sx of [-1, 1]) {
      const tail = tilted(sx * 0.09, 0.16, -0.24, 0.42, cbox(0.15, 0.5, 0.03, def.color, 0, -0.24, 0, { r: 0.014 }), cbox(0.17, 0.05, 0.035, def.lace, 0, -0.48, 0, { r: 0.016 }), at(catMark(0.12, def.kitty), 0, -0.36, -0.022, 0, Math.PI));
      swaying(g, refs, tail, 1.1, sx * 0.2);
    }
  },
  // 银色卷藤挑着一盏花灯，灯下亮着暖光
  mothlamp(g, def, refs) {
    const silver = mat(def.stem, { rough: 0.3 });
    const branch = [[-0.12, -0.06], [-0.24, 0.22], [-0.42, 0.46], [-0.62, 0.6], [-0.8, 0.58]];
    for (let i = 1; i < branch.length; i++) {
      const [ax, ay] = branch[i - 1], [bx, by] = branch[i], length = Math.hypot(bx - ax, by - ay);
      g.add(at(cbox(0.036 - i * 0.003, length + 0.03, 0.036 - i * 0.003, silver, 0, 0, 0, { r: 0.012 }), (ax + bx) / 2, (ay + by) / 2, -0.22, 0, 0, Math.atan2(ax - bx, by - ay)));
    }
    g.add(torus(0.06, 0.013, silver, -0.5, 0.63, -0.22, ns), torus(0.045, 0.012, silver, -0.24, 0.33, -0.22, ns), feather(0.07, 0.17, def.sheer, -0.62, 0.6, -0.22, 0.4), feather(0.06, 0.14, def.sheer, -0.42, 0.46, -0.22, -1.2));
    const lamp = group(-0.8, 0.56, -0.22, squash(sph(0.11, shine(def.glow, 0.95), 0, -0.2, 0, ns), 1, 1.1, 1), cyl(0.03, 0.09, 0.05, silver, 0, -0.06, 0, ns));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; lamp.add(at(petalBlade(0.17, 0.29, 0.06, shine(i % 2 ? def.color : '#c7e8e4', 0.42)), Math.sin(a) * 0.055, -0.03, Math.cos(a) * 0.055, -0.36, a)); }
    swaying(g, refs, lamp, 0.8);
    g.add(backBow(def.sheer, 0.2, 0.16, 0.07, '#ffffff', 0.16, -0.2));
  },
  // 小背篓里三朵发光的蘑菇，一高一低
  mushlamps(g, def, refs) {
    packStraps(g, def.color);
    g.add(frustum(0.42, 0.32, 0.26, def.color, 0, -0.2, -0.32, { sz: 0.62 }), frustum(0.45, 0.44, 0.05, '#c99d77', 0, 0.045, -0.32, { sz: 0.64 }));
    for (const y of [-0.12, -0.04]) g.add(cbox(0.4, 0.022, 0.265, '#a87b59', 0, y, -0.32, { r: 0.01, ...ns }));
    for (const x of [-0.13, 0, 0.13]) g.add(squash(sph(0.1, def.moss, x, 0.09, -0.32, ns), 1, 0.5, 1));
    for (const [x, z, size, cap, lean, glow] of [[-0.13, -0.33, 0.33, def.cap, 0.42, 0.45], [0.13, -0.31, 0.4, def.cap2, -0.5, 0.5], [0.01, -0.37, 0.24, def.cap, 0.04, 0.45]]) swaying(g, refs, at(shroom(size, cap, def.stem, '#ffffff', glow), x, 0.1, z), 0.25, lean);
  },
  // 小鸭绒包，背带上拴着三只气球
  duckpack(g, def, refs) {
    packStraps(g, '#fff0cf');
    const duck = group(0, 0.13, -0.36, squash(sph(0.225, def.color), 1.12, 0.92, 0.84), squash(sph(0.066, def.beak, 0, -0.035, -0.19, ns), 1.35, 0.5, 0.9));
    for (const sx of [-1, 1]) duck.add(sph(0.024, '#5b4a48', sx * 0.095, 0.045, -0.176, ns), squash(sph(0.04, def.blush, sx * 0.155, -0.02, -0.148, ns), 1, 0.7, 0.4));
    for (const lean of [-0.4, 0, 0.4]) duck.add(feather(0.05, 0.1, def.color, 0, 0.19, 0, lean, 0.02));
    duck.add(backBow(def.bow, 0.15, 0.12, 0.05, def.beak, -0.19, -0.15));
    g.add(duck);
    def.balloons.forEach((color, i) => {
      const [x, y, r] = [[-0.7, 1.12, 0.17], [-0.9, 0.78, 0.14], [-0.6, 0.72, 0.12]][i], foot = [-0.22, 0.2], length = Math.hypot(x - foot[0], y - r - foot[1]);
      const rubber = mat(color, { rough: 0.16, metal: 0.04 }), float = group(foot[0], foot[1], -0.26);
      const lean = Math.atan2(foot[0] - x, y - r - foot[1]);
      float.add(cbox(0.011, length, 0.011, '#fff6dc', 0, length / 2, 0, { r: 0.004, ...ns }), squash(sph(r, rubber, 0, length + r * 1.04, 0), 1, 1.12, 1), cyl(0.012, 0.03, 0.035, rubber, 0, length - 0.03, 0, ns), at(squash(sph(r * 0.16, '#ffffff', 0, 0, 0, { seg: 6, ...ns }), 0.7, 1.3, 0.4), -r * 0.4, length + r * 1.5, r * 0.78));
      swaying(g, refs, float, 0.22, lean);
    });
  },
};

// ————————————————— 裙装细节 —————————————————
// 裙面上间距相等的落点：带朝外的转角和裙面斜度，圆角处也贴着布走。turn 按落点间距错开；arc 只留这么宽的一段，facing 为 π 时留的是背面
export function skirtRing({ top, bot, length, depth }, height, count, out = 0, { turn = 0, arc = Math.PI, facing = 0 } = {}) {
  const w = top + (bot - top) * height, hx = w / 2 + out, hz = w * depth / 2 + out, steps = 96, path = [];
  const root = v => Math.sign(v) * Math.sqrt(Math.abs(v));
  for (let i = 0; i <= steps; i++) { const a = i / steps * Math.PI * 2; path.push([hx * root(Math.sin(a)), hz * root(Math.cos(a))]); }
  const lengths = [0];
  for (let i = 1; i <= steps; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return Array.from({ length: count }, (_, index) => {
    const target = (index + turn) / count * lengths[steps];
    let i = 1;
    while (lengths[i] < target) i++;
    const k = (target - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1), x = path[i - 1][0] + (path[i][0] - path[i - 1][0]) * k, z = path[i - 1][1] + (path[i][1] - path[i - 1][1]) * k;
    const nx = (x / hx) ** 3 / hx, nz = (z / hz) ** 3 / hz, side = Math.abs(nx) / (Math.abs(nx) + Math.abs(nz));
    return { x, y: -length * height, z, yaw: Math.atan2(nx, nz), slope: Math.atan2((bot - top) / 2 * (depth + (1 - depth) * side), length) };
  }).filter(spot => Math.abs(Math.abs(Math.atan2(spot.x, spot.z)) - facing) <= arc);
}
function place(node, spot, tilt = 0) {
  node.position.set(spot.x, spot.y, spot.z);
  node.rotation.order = 'YXZ';
  node.rotation.set(-spot.slope + tilt, spot.yaw, 0);
  return node;
}

const STUD = {
  bloom: (size, color, row) => bloom(size, color, row.core),
  dot: (size, color) => squash(sph(size, color, 0, 0, 0, { seg: 8, ...ns }), 1, 1, 0.36),
  cat: (size, color) => catMark(size * 1.5, color),
  frog: (size, color) => {
    const g = group(0, 0, 0, squash(sph(size * 0.55, color, 0, 0, 0, { seg: 10, ...ns }), 1.15, 0.85, 0.38));
    for (const sx of [-1, 1]) g.add(sph(size * 0.22, '#ffffff', sx * size * 0.3, size * 0.44, size * 0.08, { seg: 8, ...ns }), sph(size * 0.1, '#3d3a34', sx * size * 0.3, size * 0.44, size * 0.27, { seg: 6, ...ns }));
    return g;
  },
  wheat: (size, color) => {
    const g = group(0, 0, 0, slat(size * 0.1, size * 1.5, size * 0.1, color, 0, -size * 0.5, 0), squash(sph(size * 0.2, color, 0, size * 0.62, 0, { seg: 6, ...ns }), 0.7, 1.3, 0.5));
    for (let i = 0; i < 3; i++) for (const k of [-1, 1]) g.add(at(squash(sph(size * 0.2, color, 0, 0, 0, { seg: 6, ...ns }), 0.62, 1.25, 0.5), k * size * 0.17, size * (0.4 - i * 0.3), 0, 0, 0, -k * 0.6));
    return g;
  },
};
const DETAIL = {
  // 一圈圈裙片；tip 给出时每片尖上缀一颗小绒球
  petals(sk, layers, frame) {
    for (const layer of layers) skirtRing(frame, layer.at, layer.count, layer.out ?? 0.012, layer).forEach((spot, i) => {
      const curl = layer.curl ?? 0.06, blade = petalBlade(layer.w, layer.len, curl, layer.cols[i % layer.cols.length]);
      sk.add(place(layer.tip ? group(0, 0, 0, blade, sph(0.042, layer.tip, 0, -layer.len - 0.024, curl, { seg: 8, ...ns })) : blade, spot));
    });
  },
  pleats(sk, { cols, count, from = 0, to = 1 }, frame) {
    const slant = Math.hypot(frame.length, (frame.bot - frame.top) / 2) * (to - from);
    skirtRing(frame, (from + to) / 2, count, 0.002).forEach((spot, i) => sk.add(place(slat(0.02, slant * 0.98, 0.022, cols[i % cols.length]), spot)));
  },
  // 贴在裙面上的小图案：花朵、波点、小猫剪影
  studs(sk, rows, frame) {
    for (const row of rows) skirtRing(frame, row.at, row.count, row.out ?? 0.014, row).forEach((spot, i) => sk.add(place(STUD[row.shape](row.size, row.cols[i % row.cols.length], row), spot)));
  },
  // 一圈绒毛边
  puffs(sk, rows, frame) {
    for (const row of rows) for (const spot of skirtRing(frame, row.at, row.count, row.out ?? 0.01)) sk.add(squash(sph(row.r, row.color, spot.x, spot.y, spot.z, { seg: 8, ...ns }), 1.12, 0.94, 1.12));
  },
  // 白绒泡泡裙：一整团圆鼓鼓的裙身，撒着彩色糖粒
  bubble(sk, { color, sprinkles }, frame) {
    const rx = frame.bot * 0.56, ry = frame.length * 0.58, rz = frame.bot * frame.depth * 0.56, cy = -frame.length * 0.62;
    sk.add(squash(sph(1, color, 0, cy, 0), rx, ry, rz));
    for (let i = 0; i < 26; i++) {
      const y = -0.05 - (i % 5) * 0.14, a = i * 2.4, r = Math.sqrt(1 - y * y), node = slat(0.052, 0.02, 0.02, sprinkles[i % sprinkles.length]);
      sk.add(at(node, Math.sin(a) * r * rx * 1.005, cy + y * ry, Math.cos(a) * r * rz * 1.005, Math.asin(-y), a, i * 1.3));
    }
  },
};
export function addSkirtDetails(sk, d, frame) {
  for (const key of Object.keys(DETAIL)) if (d[key]) DETAIL[key](sk, d[key], frame);
}

export function addBodiceDetails(g, d) {
  if (d.featherBust) for (let i = -3; i <= 3; i++) g.add(at(petalBlade(0.13, 0.21 - Math.abs(i) * 0.014, 0.025, i % 2 ? '#f6eef0' : d.featherBust), i * 0.058, 0.215 + Math.abs(i) * 0.01, 0.15 + (i % 2 ? 0 : 0.012), 0, 0, Math.PI - i * 0.17));
  if (d.furBust) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.add(sph(0.062, d.furBust, Math.sin(a) * 0.25, 0.345, Math.cos(a) * 0.15, { seg: 8, ...ns })); }
  if (d.necklace) for (let i = -4; i <= 4; i++) g.add(sph(i % 2 ? 0.017 : 0.022, i % 2 ? shine(d.necklace.gem, 0.3) : d.necklace.chain, i * 0.042, 0.375 + i * i * 0.0036, 0.162, ns));
  if (d.roseBrooch) { // 金蔷薇胸花，两边各伸出两片细叶
    g.add(at(rose(0.13, d.roseBrooch, '#fff3d0', 0, 0, 0), 0, 0.285, 0.165, Math.PI / 2));
    for (const sx of [-1, 1]) for (const [x, y, lean] of [[0.07, 0.29, 1.35], [0.06, 0.25, 2.1]]) g.add(feather(0.045, 0.11, d.roseBrooch, sx * x, y, 0.16, sx * lean, 0.005));
  }
  if (d.starStitch) for (const [x, y, size] of [[-0.12, 0.27, 0.052], [0.1, 0.24, 0.058], [-0.01, 0.31, 0.036], [0.17, 0.32, 0.03], [-0.17, 0.2, 0.03]]) g.add(at(star(size, d.starStitch), x, y, 0.148));
  if (d.heartCameo) { // 心形信封扣，中间画着一朵小蘑菇
    const { color, trim, mark } = d.heartCameo;
    g.add(heart(0.2, trim, 0, 0.27, 0.165, 0.03), heart(0.16, color, 0, 0.272, 0.18, 0.03), squash(sph(0.034, mark, 0, 0.288, 0.196, ns), 1, 0.7, 0.5), cbox(0.02, 0.036, 0.014, mark, 0, 0.262, 0.196, { r: 0.006, ...ns }));
  }
}

// 灯笼袖：从肩头鼓到手腕，可以带波点和袖口的蝴蝶结
export function addSleeveDetails(g, d) {
  if (!d.sleevePuff) return;
  const { color, opacity, dots, cuff, bow } = d.sleevePuff;
  g.add(squash(sph(0.15, opacity ? mat(color, { opacity, rough: 0.34 }) : color, 0, -0.16, 0, { seg: 16 }), 0.9, 1.26, 1));
  g.add(cbox(0.175, 0.055, 0.185, cuff, 0, -0.335, 0, { r: 0.024 }));
  if (dots) for (const [y, a] of [[-0.06, 0.5], [-0.13, -0.7], [-0.2, 0.2], [-0.13, 1.5], [-0.22, 2.4], [-0.1, 3.3]]) {
    const r = Math.sqrt(1 - ((y + 0.16) / 0.19) ** 2) * 0.148;
    g.add(at(squash(sph(0.026, dots, 0, 0, 0, { seg: 8, ...ns }), 1, 1, 0.4), Math.sin(a) * r * 0.9, y, Math.cos(a) * r, 0, a));
  }
  if (bow) { const knot = bowPair(bow, 0.075, 0.06, 0.03, bow); g.add(at(knot, 0, -0.33, 0.105)); }
}
