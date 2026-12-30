// 角色衣裙躯干、手臂与腿鞋 3D 部件构建器（从 character.js 拆分）
import { THREE, cbox, box, frustum, group, mat } from '../core/kit.js';
import { bowPair } from './clothing-shapes.js';
import { addBodiceDetails, addSkirtDetails, addSleeveDetails, skirtRing } from './clothing-season-parts.js';

const ns = { cast: false, receive: false };

// ————————————————— 衣裙（躯干部分）—————————————————
export function buildTorso(g, d, skin) {
  g.add(box(0.5, 0.44, 0.3, d.metal ? mat(d.top, { rough: 0.32, metal: 0.45 }) : d.top, 0, 0, 0, { r: 0.07 }));
  if (d.tie) {
    g.add(cbox(0.09, 0.07, 0.04, d.tie, 0, 0.37, 0.16, { r: 0.02 }));
    g.add(cbox(0.08, 0.24, 0.03, d.tie, 0, 0.23, 0.165, { r: 0.02 }));
  }
  if (d.emblem) {
    g.add(cbox(0.2, 0.18, 0.03, d.emblem, -0.1, 0.27, 0.15, { r: 0.03 }));
    g.add(cbox(0.05, 0.09, 0.02, '#ffe27a', -0.085, 0.3, 0.166, { rz: -0.5, ...ns }));
    g.add(cbox(0.05, 0.09, 0.02, '#ffe27a', -0.115, 0.24, 0.166, { rz: -0.5, ...ns }));
  }
  // 斜挎包带厚 0.37：前表面 z=0.185，压在背带/围裙片/领结/荷叶边（前表面 0.17–0.18）之上，避免同面闪烁。
  if (d.strap) g.add(cbox(0.06, 0.62, 0.37, d.strap, 0.02, 0.22, 0, { r: 0.02, rz: 0.72 }));
  if (d.brooch) g.add(cbox(0.09, 0.09, 0.04, mat(d.brooch, { rough: 0.2, emissive: d.brooch, ei: 0.25 }), 0, 0.3, 0.16, { r: 0.02, rz: 0.78 }));
  if (d.offShoulder) g.add(cbox(0.51, 0.1, 0.31, skin, 0, 0.4, 0, { r: 0.04 }));
  if (d.straps) for (const sx of [-1, 1]) g.add(cbox(0.045, 0.14, 0.315, d.straps, sx * 0.17, 0.41, 0, { r: 0.015 }));
  if (d.inner) g.add(cbox(0.24, 0.3, 0.04, d.inner, 0, 0.27, 0.14, { r: 0.02 }));
  if (d.collar) {
    g.add(cbox(0.2, 0.08, 0.05, d.collar, -0.11, 0.39, 0.14, { r: 0.02, rz: -0.35 }));
    g.add(cbox(0.2, 0.08, 0.05, d.collar, 0.11, 0.39, 0.14, { r: 0.02, rz: 0.35 }));
    g.add(cbox(0.46, 0.07, 0.07, d.collar, 0, 0.4, -0.13, { r: 0.02 }));
  }
  if (d.choker) g.add(cbox(0.3, 0.05, 0.26, d.choker, 0, 0.455, 0, { r: 0.02 }));
  if (d.frill) for (let i = 0; i < 4; i++) g.add(cbox(0.13, 0.08, 0.06, d.frill, -0.2 + i * 0.133, 0.36, 0.15, { r: 0.03 }));
  if (d.frillTrim) g.add(cbox(0.52, 0.022, 0.05, d.frillTrim, 0, 0.318, 0.158, { r: 0.01 }));
  if (d.vneck) {
    g.add(cbox(0.08, 0.3, 0.03, d.vneck, -0.06, 0.3, 0.145, { r: 0.01, rz: -0.4 }));
    g.add(cbox(0.08, 0.3, 0.03, d.vneck, 0.06, 0.3, 0.145, { r: 0.01, rz: 0.4 }));
  }
  if (d.stripes) g.add(cbox(0.515, 0.06, 0.315, d.stripes, 0, 0.26, 0, { r: 0.02 }));
  if (d.sidePanel) for (const sx of [-1, 1]) g.add(cbox(0.08, 0.36, 0.315, d.sidePanel, sx * 0.22, 0.2, 0, { r: 0.02 }));
  if (d.belt) g.add(cbox(0.53, d.beltWide ? 0.12 : 0.08, 0.33, d.belt, 0, 0.13, 0, { r: 0.03 }));
  if (d.vest) {
    // 马甲 / 束腰：前片 + 两条肩带
    g.add(cbox(0.4, 0.3, 0.05, d.vest, 0, 0.17, 0.14, { r: 0.02 }));
    g.add(cbox(0.52, 0.26, 0.32, d.vest, 0, 0.14, 0, { r: 0.05 }));
    for (const sx of [-1, 1]) g.add(cbox(0.08, 0.22, 0.32, d.vest, sx * 0.15, 0.34, 0, { r: 0.02 }));
    if (d.lacing) for (let i = 0; i < 3; i++) g.add(cbox(0.14, 0.025, 0.02, d.lacing, 0, 0.1 + i * 0.08, 0.17, { rz: i % 2 ? 0.4 : -0.4, ...ns }));
  }
  if (d.bib) {
    g.add(cbox(0.3, 0.26, 0.04, d.bib, 0, 0.2, 0.15, { r: 0.02 }));
    g.add(cbox(0.07, 0.24, 0.32, d.bib, -0.14, 0.33, 0, { r: 0.02 }));
    g.add(cbox(0.07, 0.24, 0.32, d.bib, 0.14, 0.33, 0, { r: 0.02 }));
    if (d.pocket) g.add(cbox(0.16, 0.1, 0.03, d.pocket, 0, 0.17, 0.175, { r: 0.02 }));
  }
  // 有背带前片时围裙收成内嵌白片叠在前片之上（两块同尺寸同深度会整片 z-fighting）。
  if (d.apron) g.add(d.bib ? cbox(0.22, 0.18, 0.04, d.apron, 0, 0.18, 0.165, { r: 0.02 }) : cbox(0.3, 0.26, 0.04, d.apron, 0, 0.2, 0.15, { r: 0.03 }));
  if (d.buttons) {
    const z = d.bib ? 0.175 : 0.155;
    if (d.bib) for (const sx of [-1, 1]) g.add(cbox(0.055, 0.055, 0.03, d.buttons, sx * 0.11, 0.29, z, { r: 0.02 }));
    else for (const y of [0.3, 0.17]) g.add(cbox(0.055, 0.055, 0.03, d.buttons, 0, y, z, { r: 0.02 }));
  }
  if (d.bow && !d.bowBack) {
    const b = bowPair(d.bow, d.bowBig ? 0.2 : 0.13, d.bowBig ? 0.15 : 0.1, 0.05, d.bowKnot || d.bow);
    b.position.set(0, d.bowBig ? 0.3 : 0.34, 0.17);
    b.rotation.x = -0.12;
    g.add(b);
    if (d.bowTails) for (const sx of [-1, 1]) g.add(cbox(0.05, 0.16, 0.03, d.bow, sx * 0.04, 0.2, 0.165, { r: 0.015, rz: sx * 0.2, rx: -0.06 }));
  }
  if (d.bow && d.bowBack) {
    const b = bowPair(d.bow, 0.24, 0.2, 0.1, d.bow);
    b.position.set(0, 0.15, -0.19);
    b.rotation.x = 0.14;
    g.add(b);
  }
  if (d.hood) g.add(cbox(0.44, 0.2, 0.16, d.hood, 0, 0.38, -0.2, { r: 0.07 }));
  if (d.ruffle) for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) g.add(cbox(0.12, 0.09, 0.2 - i * 0.04, d.ruffle, sx * (0.27 + i * 0.03), 0.4 - i * 0.07, 0, { r: 0.04 }));
  if (d.ruffleTrim) for (const sx of [-1, 1]) g.add(cbox(0.13, 0.022, 0.21, d.ruffleTrim, sx * 0.31, 0.285, 0, { r: 0.01 }));

  // —— premium-v2：五星套装的专属上身细节 ——
  if (d.yoke) {
    // 高领 + 胸前镂空的菱格领
    g.add(cbox(0.515, 0.15, 0.315, d.yoke, 0, 0.375, 0, { r: 0.04 }));
    g.add(cbox(0.27, 0.08, 0.25, d.yoke, 0, 0.465, 0, { r: 0.03 }));
    g.add(cbox(0.12, 0.12, 0.02, skin, 0, 0.36, 0.158, { rz: 0.78, ...ns }));
    if (d.yokeLine) for (const sx of [-1, 1]) for (const o of [0.1, 0.19]) g.add(cbox(0.012, 0.2, 0.012, d.yokeLine, sx * o, 0.375, 0.162, { rz: sx * 0.6, ...ns }));
    if (d.yokeGem) g.add(cbox(0.06, 0.06, 0.035, mat(d.yokeGem, { rough: 0.2, emissive: d.yokeGem, ei: 0.5 }), 0, 0.435, 0.165, { r: 0.012, rz: 0.78, ...ns }));
  }
  if (d.fanTop) {
    // 像折扇一样向上展开的抹胸
    for (let i = -3; i <= 3; i++) g.add(cbox(0.075, 0.24 - Math.abs(i) * 0.015, 0.04, d.fanTop[(i + 3) % d.fanTop.length], i * 0.068, 0.31 - Math.abs(i) * 0.012, 0.155, { r: 0.015, rz: -i * 0.13 }));
    g.add(cbox(0.5, 0.03, 0.05, d.fanTop[0], 0, 0.2, 0.16, { r: 0.012 }));
  }
  if (d.heartBodice) {
    // 心形胸衣，外面可以再套一圈金边
    const heart = (m, k, z) => {
      for (const sx of [-1, 1]) g.add(cbox(0.17 * k, 0.21 * k, 0.04, m, sx * 0.075 * k, 0.275, z, { r: 0.07 * k, rz: sx * 0.55 }));
      g.add(cbox(0.17 * k, 0.17 * k, 0.04, m, 0, 0.19 - (k - 1) * 0.02, z, { r: 0.02, rz: 0.785 }));
    };
    if (d.heartTrim) heart(mat(d.heartTrim, { rough: 0.3, metal: 0.5 }), 1.18, 0.15);
    heart(d.heartBodice, 1, 0.165);
  }
  if (d.broadCollar) {
    // 披在肩颈上的宽项圈，嵌一排宝石
    const bm = mat(d.broadCollar, { rough: 0.3, metal: 0.55 });
    g.add(cbox(0.53, 0.06, 0.33, bm, 0, 0.425, 0, { r: 0.025 }));
    for (let i = -2; i <= 2; i++) {
      g.add(cbox(0.1, 0.13 - Math.abs(i) * 0.025, 0.04, bm, i * 0.1, 0.355 + Math.abs(i) * 0.012, 0.158, { r: 0.02 }));
      if (d.collarGems) g.add(cbox(0.045, 0.045, 0.03, mat(d.collarGems, { rough: 0.2, emissive: d.collarGems, ei: 0.35 }), i * 0.1, 0.33 + Math.abs(i) * 0.02, 0.178, { r: 0.012, rz: 0.78, ...ns }));
    }
  }
  if (d.shoulderDeco) {
    const sd = d.shoulderDeco;
    for (const sx of [-1, 1]) {
      const sg = group(sx * 0.3, 0.45, 0);
      if (sd.type === 'flower') {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          sg.add(cbox(0.16, 0.035, 0.07, i % 2 ? sd.color2 || sd.color : sd.color, Math.cos(a) * 0.09, 0.02 + (i % 2) * 0.02, Math.sin(a) * 0.09, { r: 0.015, ry: -a, rz: 0.35 }));
        }
        sg.add(cbox(0.07, 0.06, 0.07, sd.core || '#ffe27a', 0, 0.04, 0, { r: 0.025 }));
      } else if (sd.type === 'crystal') {
        const cm = mat(sd.color, { rough: 0.15, metal: 0.3, emissive: sd.color, ei: 0.2 });
        for (const [x, h, rz] of [[0, 0.2, 0.25], [0.07, 0.14, 0.7], [-0.05, 0.12, -0.15]]) sg.add(frustum(0.01, 0.07, h, cm, sx * x, -0.02, 0, { rz: -sx * rz }));
        sg.add(cbox(0.15, 0.06, 0.26, cm, 0, -0.03, 0, { r: 0.02 }));
      } else {
        for (let i = 0; i < 3; i++) sg.add(cbox(0.16, 0.025, 0.08, i === 1 ? sd.color2 || sd.color : sd.color, sx * (0.03 + i * 0.03), 0.01 + i * 0.015, (i - 1) * 0.09, { r: 0.012, rz: -sx * (0.35 + i * 0.1), ry: (i - 1) * 0.5 }));
      }
      g.add(sg);
    }
  }
  if (d.lattice) for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) g.add(cbox(0.012, 0.3, 0.012, d.lattice, sx * (i - 1) * 0.1, 0.22, 0.168, { rz: sx * 0.55, ...ns }));
  if (d.empire) g.add(cbox(0.53, 0.07, 0.33, d.empire, 0, 0.255, 0, { r: 0.025 }));
  if (d.gemBelt) {
    const jm = mat(d.gemBelt, { rough: 0.2, emissive: d.gemBelt, ei: 0.4 });
    for (let i = -2; i <= 2; i++) g.add(cbox(i ? 0.045 : 0.07, i ? 0.045 : 0.07, 0.03, jm, i * 0.1, d.empire ? 0.255 : 0.13, 0.172, { r: 0.012, rz: 0.78, ...ns }));
  }
  if (d.waistBow) {
    const wb = d.waistBow, k = wb.size || 1, bx = wb.x || 0, by = wb.y ?? 0.16;
    const b = bowPair(wb.color, 0.24 * k, 0.19 * k, 0.07, wb.knot || wb.color);
    b.position.set(bx, by, 0.2);
    b.rotation.set(-0.1, bx ? -Math.sign(bx) * 0.2 : 0, bx ? -Math.sign(bx) * 0.08 : 0);
    g.add(b);
    if (wb.checker) for (const sx of [-1, 1]) for (const [ox, oy] of [[0.1, 0.035], [0.18, -0.03]]) g.add(cbox(0.05, 0.05, 0.02, wb.checker, bx + sx * ox * k, by + oy * k, 0.243, { rz: 0.78, ...ns }));
    if (wb.tails) for (const sx of [-1, 1]) g.add(cbox(0.07, 0.26 * k, 0.03, wb.tails, bx + sx * 0.06, by - 0.16 * k, 0.2, { r: 0.015, rz: sx * 0.25, rx: -0.06 }));
    if (wb.gem) g.add(cbox(0.06, 0.06, 0.04, mat(wb.gem, { rough: 0.2, emissive: wb.gem, ei: 0.4 }), bx, by, 0.25, { r: 0.012, rz: 0.78, ...ns }));
  }
  if (d.backBow) {
    const b = bowPair(d.backBow, 0.3, 0.24, 0.1, d.backBowKnot || d.backBow);
    b.position.set(0, 0.14, -0.2);
    b.rotation.x = 0.14;
    g.add(b);
  }

  addBodiceDetails(g, d);

  // 裙摆
  if (d.skirt) {
    // 五星套装不再共用一条裙摆轮廓：数据里的 skirtShape 控制裙长、横向体积和专属下摆细节。
    // 仍使用轻量四棱台，保证与当前方块人风格、合批和移动端性能一致。
    const shape = d.skirtShape || 'aLine';
    const shapeCfg = {
      short:   { len: 0.72, bot: 0.78, sz: 0.72 },
      straight:{ len: 1.02, bot: 0.72, sz: 0.62 },
      ballgown:{ len: 1.12, bot: 1.34, sz: 0.98 },
      tutu:    { len: 0.66, bot: 1.16, sz: 0.9 },
      mermaid: { len: 1.1, bot: 0.76, sz: 0.7 },
      asym:    { len: 1.04, bot: 1.08, sz: 0.83 },
      petal:   { len: 0.94, bot: 1.12, sz: 0.86 },
      layered: { len: 1.0, bot: 1.18, sz: 0.87 },
      apron:   { len: 0.9, bot: 0.96, sz: 0.78 },
      aLine:   { len: 1, bot: 1, sz: 0.74 },
      column:  { len: 1.1, bot: 0.66, sz: 0.66 },
      bell:    { len: 0.92, bot: 1.24, sz: 0.95 },
    }[shape] || { len: 1, bot: 1, sz: 0.74 };
    const L = d.skirtLen * shapeCfg.len, top = shape === 'straight' ? 0.5 : 0.53;
    const bot = (0.6 + 0.3 * d.flare * (d.skirtLen / 0.3) ** 0.6) * shapeCfg.bot;
    const waistY = d.high ? 0.24 : 0.12; // 腰线（相对躯干底）；high = 高腰娃娃裙
    const sk = group(0, waistY, 0);
    sk.name = 'character-skirt';
    g.add(sk);
    g.userData.skirtNode = sk;
    const y0 = 0;
    const tiers = d.tiers || [d.skirt];
    const n = tiers.length, SZ = shapeCfg.sz;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      const wt = top + (bot - top) * a;
      const wb = top + (bot - top) * b + (n > 1 ? 0.05 : 0);
      const offset = shape === 'asym' ? (i % 2 ? 0.055 : -0.02) : 0;
      sk.add(frustum(wt, wb, L / n + 0.004, tiers[i], offset, y0 - L * b, 0, { sz: SZ }));
      if (n > 1 && i < n - 1) {
        sk.add(frustum(wb - 0.008, wb + 0.018, 0.018, tiers[i], offset, y0 - L * b - 0.008, 0, { sz: SZ * 1.01 }));
      }
    }
    const ring = (w, y, fn, count = 12) => {
      // 沿裙摆一圈摆小方块：荷叶边 / 花瓣边；裙角是圆的，小方块也跟着转过去
      skirtRing({ top: w, bot: w, length: 1, depth: SZ }, 0, count).forEach((spot, i) => {
        const m = fn(i);
        m.position.set(spot.x, y, spot.z);
        m.rotation.order = 'YXZ';
        m.rotation.y = spot.yaw;
        sk.add(m);
      });
    };
    if (d.hem) {
      sk.add(frustum(bot + 0.02, bot + 0.05, 0.045, d.hem, 0, y0 - L - 0.03, 0, { sz: SZ }));
      sk.add(frustum(bot + 0.045, bot + 0.068, 0.022, d.hem, 0, y0 - L - 0.048, 0, { sz: SZ * 1.01 }));
    }
    if (shape === 'mermaid') {
      // 鱼尾裙：收窄的主体下方再接一圈外翻尾摆。
      sk.add(frustum(bot * 0.62, bot * 1.22, 0.11, d.hem || d.skirt, 0, y0 - L - 0.08, 0, { sz: SZ * 1.12 }));
      if (d.tail) for (const sx of [-1, 1]) sk.add(frustum(0.16, bot * 0.56, 0.16, d.tail, sx * bot * 0.28, y0 - L - 0.2, -0.01, { sz: 0.55 }));
    }
    if (shape === 'tutu') {
      // 芭蕾蓬裙：多圈短荷叶边把短裙撑开。
      for (let i = 0; i < 3; i++) {
        const yy = y0 - L * (0.55 + i * 0.2);
        ring(bot * (0.95 + i * 0.08), yy, () => cbox(0.1, 0.055, 0.08, i % 2 ? (d.hem || d.skirt) : d.skirt, 0, 0, 0, { r: 0.025 }), 12);
      }
    }
    if (shape === 'asym') {
      // 不对称斜片：让裙摆左右高度和前后层次都不同。
      sk.add(frustum(top * 0.94, bot * 1.08, L * 0.42, d.hem || d.skirt, -0.16, y0 - L * 0.58, 0.08, { sz: SZ * 0.62, rz: -0.18 }));
    }
    if (shape === 'petal') {
      // 花瓣裙：四个圆角短片组成花瓣状外轮廓。
      for (const [sx, sz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const petal = frustum(bot * 0.28, bot * 0.52, L * 0.34, d.hem || d.skirt, sx * bot * 0.3, y0 - L * 0.78, sz * bot * 0.17, { sz: 0.45 });
        petal.rotation.y = (sx < 0 ? -0.15 : sx > 0 ? 0.15 : sz < 0 ? 0.35 : -0.35);
        sk.add(petal);
      }
    }
    if (d.band) {
      // 裙摆上方的一圈花边带，上面缀着小蝴蝶结
      const wa = top + (bot - top) * 0.74 + 0.012, wb = top + (bot - top) * 0.88 + 0.012;
      sk.add(frustum(wa, wb, L * 0.14, d.band, 0, y0 - L * 0.88, 0, { sz: SZ }));
      if (d.bandBows) for (const x of [-0.26, 0.02, 0.3]) {
        const b = bowPair(d.bandBows, 0.07, 0.055, 0.03, d.bandBows);
        b.position.set(x * (wa / top) * 0.9, y0 - L * 0.81, wa * 0.37 + 0.03);
        b.rotation.set(-0.16, x * 0.42, 0);
        sk.add(b);
      }
    }
    if (d.sidePleat) {
      // 裙子一侧拼接的白色百褶
      const zc = (top + bot) * 0.25 * SZ + 0.035, tilt = -Math.atan2((bot - top) * 0.37, L);
      sk.add(cbox(0.2, L * 0.96, 0.05, d.sidePleat, 0.2, y0 - L * 0.5, zc, { r: 0.02, rx: tilt }));
      for (let i = 1; i <= 2; i++) sk.add(cbox(0.21, 0.018, 0.055, '#dfe3ee', 0.2, y0 - L * (0.2 + i * 0.25), zc + (i - 1.5) * 0.045, { rx: tilt, ...ns }));
    }
    if (d.petti) {
      // 白色衬裙：比裙摆略宽的一层 + 一圈荷叶边
      sk.add(frustum(bot - 0.02, bot + 0.1, 0.07, d.petti, 0, y0 - L - 0.06, 0, { sz: SZ }));
      ring(bot + 0.1, y0 - L - 0.06, () => cbox(0.13, 0.08, 0.07, d.petti, 0, 0, 0, { r: 0.03, rx: -0.16 }), 16);
    }
    if (d.under) {
      // 比外裙更长的一层内衬裙，带荷叶边
      sk.add(frustum(bot - 0.04, bot + 0.07, 0.11, d.under, 0, y0 - L - 0.13, 0, { sz: SZ }));
      ring(bot + 0.07, y0 - L - 0.13, () => cbox(0.12, 0.07, 0.06, d.under, 0, 0, 0, { r: 0.03, rx: -0.16 }), 16);
    }
    if (d.tails) for (const sx of [-1, 1]) sk.add(frustum(0.22, 0.03, 0.24, d.tails, sx * (bot / 2 - 0.03), y0 - L - 0.22, 0, { sz: 0.55 }));
    if (d.roses) {
      const pts = [[-0.28, 0.35, 0.85], [0.2, 0.5, 0.95], [-0.06, 0.72, 1], [0.32, 0.86, 0.8], [-0.34, 0.86, 0.7], [0.04, 0.3, 1], [0.1, 0.93, 1], [-0.2, 0.6, 0.95]];
      pts.forEach(([px, py, k], i) => {
        const w = top + (bot - top) * py, col = d.roses[i % d.roses.length];
        sk.add(cbox(0.085, 0.085, 0.06, col, px * w * 1.1, y0 - L * py, w * 0.37 * k + 0.01, { r: 0.03, rz: i }));
        sk.add(cbox(0.05, 0.04, 0.04, '#9fcf8f', px * w * 1.1 + 0.06, y0 - L * py - 0.03, w * 0.37 * k + 0.005, { r: 0.01, ...ns }));
      });
      g.add(cbox(0.09, 0.09, 0.06, d.roses[0], -0.14, 0.2, 0.16, { r: 0.03 }));
      g.add(cbox(0.08, 0.08, 0.06, d.roses[1 % d.roses.length], 0.13, 0.26, 0.16, { r: 0.03 }));
    }
    if (d.leafHem) ring(bot + 0.02, y0 - L - 0.02, (i) => frustum(0.14, 0.02, 0.12 + (i % 3) * 0.04, i % 2 ? d.leafHem : d.leafHem2 || d.leafHem, 0, -0.1, 0, { sz: 0.35 }), 14);
    if (d.apron) sk.add(cbox(0.3, L * 0.8, 0.05, d.apron, 0, y0 - L * 0.48, (top + bot) * 0.25 * SZ + 0.03, { r: 0.02, rx: -Math.atan2((bot - top) * 0.37, L) }));
    // —— premium-v2：五星套装的专属裙摆细节 ——
    // 裙子正面的斜面坐标系：原点在正面中线的半高处，y 沿裙面向上，z 朝外
    const slant = Math.hypot(L, ((bot - top) * SZ) / 2);
    const face = () => {
      const f = group(0, y0 - L / 2, ((top + bot) * SZ) / 4);
      f.rotation.x = -Math.atan2(((bot - top) * SZ) / 2, L);
      sk.add(f);
      return f;
    };
    if (d.sheerOver) {
      // 罩在外面的一层薄纱
      const so = d.sheerOver, drop = so.drop ?? 0.05;
      sk.add(frustum(top + 0.05, bot + (so.extra ?? 0.12), L + drop, mat(so.color, { opacity: so.opacity ?? 0.42, rough: 0.3 }), 0, y0 - L - drop, 0, { sz: SZ, ...ns }));
    }
    if (d.tierFrill) for (let i = 1; i <= n; i++) {
      // 每层裙摆的下沿各压一圈扇贝边
      const w = top + (bot - top) * (i / n), col = Array.isArray(d.tierFrill) ? d.tierFrill[(i - 1) % d.tierFrill.length] : d.tierFrill;
      sk.add(frustum(w + 0.02, w + 0.1, 0.05, col, 0, y0 - (L * i) / n - 0.012, 0, { sz: SZ }));
    }
    if (d.ruffleTiers) d.ruffleTiers.forEach((col, k, arr) => {
      // 半透明的波浪欧根纱，一圈比一圈大
      const a = (k + 1) / arr.length, w = top + (bot - top) * a;
      const rm = mat(col, { opacity: d.ruffleOpacity ?? 0.78, rough: 0.35 });
      sk.add(frustum(w - 0.02, w + 0.2, 0.1, rm, 0, y0 - L * a - 0.03, 0, { sz: SZ, ...ns }));
      sk.add(frustum(w + 0.04, w + 0.12, 0.05, rm, 0, y0 - L * a + 0.03, 0, { sz: SZ, ...ns }));
    });
    if (d.pointLayers) for (const pl of d.pointLayers) {
      // 一圈尖角裙片：折纸翅膀 / 火焰花瓣 / 雪花蕾丝 / 手帕裙摆
      const at = pl.at ?? 1, w = top + (bot - top) * at + (pl.out ?? 0.04), len = pl.len || 0.16;
      ring(w, y0 - L * at - len / 2 + (pl.up ?? 0.03), (i) => {
        const col = pl.cols[i % pl.cols.length];
        const m = frustum(pl.w || 0.17, 0.015, len * (pl.vary ? 1 + (i % 3) * 0.2 : 1), pl.opacity ? mat(col, { opacity: pl.opacity, rough: 0.35 }) : pl.glow ? mat(col, { emissive: col, ei: pl.glow }) : col, 0, 0, 0, { sz: 0.3 });
        m.rotation.order = 'YXZ';
        m.rotation.x = pl.tilt ?? -0.2;
        return m;
      }, pl.count || 12);
    }
    if (d.frontPanel) {
      // 敞开的罩裙中间露出的前片：可以铺菱格、钉一列蝴蝶结、压两道镶边
      const fp = d.frontPanel, f = face(), w = fp.w || 0.3;
      f.add(frustum(w * 0.72, w * 1.25, slant * 0.98, fp.color, 0, -slant * 0.49, 0.012, { sz: 0.08 / w }));
      if (fp.checker) for (let r = 0; r < 4; r++) {
        const ww = w * (0.72 + ((r + 0.5) / 4) * 0.53);
        for (let c = 0; c < 3; c++) f.add(cbox(ww * 0.24, ww * 0.24, 0.02, fp.checker[(r + c) % fp.checker.length], (c - 1) * ww * 0.3, slant * (0.36 - r * 0.24), 0.05, { rz: 0.785, ...ns }));
      }
      if (fp.bows) for (let r = 0; r < 3; r++) {
        const b = bowPair(fp.bows, 0.07, 0.055, 0.03, fp.bowKnot || fp.bows);
        b.position.set(0, slant * (0.32 - r * 0.3), 0.075);
        b.rotation.x = -0.1;
        f.add(b);
      }
      if (fp.edge) for (const sx of [-1, 1]) f.add(cbox(0.035, slant * 0.98, 0.05, fp.edge, sx * w * 0.49, 0, 0.035, { r: 0.012, rz: sx * Math.atan2(w * 0.265, slant) }));
    }
    if (d.sash) {
      // 从腰间垂到裙摆外的长飘带
      const sa = d.sash, f = face(), len = slant * (sa.len || 1.1), sw = sa.w || 0.08, gap = sa.gap ?? 0.07;
      const sm = sa.sheer ? mat(sa.color, { opacity: 0.7, rough: 0.3 }) : sa.color;
      for (const sx of sa.single ? [0] : [-1, 1]) {
        f.add(cbox(sw, len, 0.03, sm, sx * gap, slant / 2 - len / 2, 0.055, { r: 0.012, rz: sx * 0.07 }));
        if (sa.tip) f.add(cbox(sw + 0.025, 0.05, 0.035, sa.tip, sx * (gap + Math.sin(0.07) * len / 2), slant / 2 - len + 0.02, 0.055, { r: 0.012 }));
      }
    }
    if (d.scatter) for (const sc of [].concat(d.scatter)) {
      // 撒满整圈裙面的亮片 / 星子 / 宝石；tall 给出竖长的光丝
      const sm = sc.glow === false ? mat(sc.color) : mat(sc.color, { rough: 0.25, emissive: sc.color, ei: sc.glow ?? 0.5 });
      const size = sc.size || 0.04, fr = (v) => v - Math.floor(v), from = sc.from ?? 0.15, to = sc.to ?? 0.95, seed = sc.seed || 0;
      for (let i = 0; i < (sc.n || 14); i++) {
        const side = i % 4, u = fr(Math.sin((i + 1) * 12.9898 + seed) * 43758.5453) - 0.5, py = from + fr(Math.sin((i + 1) * 78.233 + seed) * 12345.678) * (to - from);
        const w = top + (bot - top) * py + 0.014, hx = w / 2, hz = (w * SZ) / 2;
        const p = side === 0 ? [u * w * 0.86, hz] : side === 1 ? [hx, -u * w * SZ * 0.86] : side === 2 ? [-u * w * 0.86, -hz] : [-hx, u * w * SZ * 0.86];
        const m = cbox(size, sc.tall ? size * sc.tall : size, 0.02, sm, p[0], y0 - L * py, p[1], { ...ns });
        m.rotation.order = 'YXZ';
        m.rotation.y = (side * Math.PI) / 2;
        m.rotation.x = -Math.atan2(((bot - top) * (side % 2 ? 1 : SZ)) / 2, L);
        if (!sc.tall) m.rotation.z = 0.785;
        sk.add(m);
      }
    }
    if (d.hemCharms) {
      const hm = mat(d.hemCharms, { rough: 0.3, metal: 0.5 });
      ring(bot + 0.08, y0 - L - 0.05, (i) => cbox(0.05, i % 2 ? 0.09 : 0.06, 0.03, hm, 0, 0, 0, { r: 0.015, ...ns }), 18);
    }
    if (d.patch) {
      const w = top + (bot - top) * 0.6;
      sk.add(cbox(0.16, 0.1, 0.03, d.patch, 0.12, y0 - L * 0.6, w * 0.37 + 0.01, { r: 0.04, ...ns }));
      sk.add(cbox(0.07, 0.07, 0.03, d.patch, 0.22, y0 - L * 0.6, w * 0.37 + 0.01, { r: 0.01, rz: 0.78, ...ns }));
    }
    if (d.stars) {
      const sm = d.starGlow === false ? mat(d.stars) : mat(d.stars, { emissive: d.stars, ei: 0.4 });
      const pts = [[-0.2, 0.3, 0.9], [0.14, 0.5, 0.95], [-0.05, 0.78, 1], [0.27, 0.85, 0.8], [-0.3, 0.75, 0.7], [0.02, 0.2, 1]];
      for (const [px, py, k] of pts) {
        const w = top + (bot - top) * py;
        sk.add(cbox(0.05, 0.05, 0.03, sm, px * w * 1.1, y0 - L * py, w * 0.37 * k + 0.005, { r: 0.012, rz: 0.78, ...ns }));
      }
    }
    addSkirtDetails(sk, d, { top, bot, length: L, depth: SZ });
  }
  if (d.pants) g.add(cbox(d.puffy ? 0.56 : 0.51, 0.16, d.puffy ? 0.36 : 0.31, d.pants, 0, 0.05, 0, { r: 0.05 }));
}

export function buildArm(d, skin) {
  const g = new THREE.Group();
  const len = 0.4;
  const sl = d.sleeve ? d.sleeveLen ?? 0.4 : 0;
  g.add(cbox(0.135, len, 0.15, skin, 0, 0.03 - len / 2, 0, { r: 0.05 }));
  if (d.sleeve) {
    const w = d.wide ? 0.17 : 0.155, dp = d.wide ? 0.27 : 0.17;
    const sLen = len * sl;
    const y0 = d.offShoulder ? -0.05 : 0.035;
    const m = d.sheer ? mat(d.sleeve, { opacity: 0.6 }) : d.sleeve;
    g.add(cbox(w, sLen, dp, m, 0, y0 - sLen / 2, 0, { r: 0.05 }));
    if (d.puff) g.add(cbox(0.21, 0.19, 0.22, d.sleeve, 0, y0 - 0.07, 0, { r: 0.08 }));
    if (d.cuff) g.add(cbox(w + 0.02, 0.05, dp + 0.02, d.cuff, 0, y0 - sLen, 0, { r: 0.02 }));
  } else if (!d.offShoulder) {
    g.add(cbox(0.15, 0.07, 0.17, d.top, 0, 0.0, 0, { r: 0.03 }));
  }
  {
    // —— premium-v2：喇叭袖口、垂坠大袖、绑带、手套翻边 ——
    const w0 = d.wide ? 0.17 : 0.155, sLen0 = len * (d.sleeve ? d.sleeveLen ?? 0.4 : 0), endY = (d.offShoulder ? -0.05 : 0.035) - sLen0;
    if (d.cuffFlare) {
      const cf = d.cuffFlare, cm = cf.sheer ? mat(cf.color, { opacity: 0.7 }) : cf.color, fl = cf.len || 0.1;
      g.add(frustum(w0 + 0.01, w0 + (cf.w || 0.12), fl, cm, 0, endY - fl + 0.02, 0, { sz: 1.15 }));
      if (cf.color2) g.add(frustum(w0 + 0.02, w0 + (cf.w || 0.12) * 0.7, fl * 0.7, cf.color2, 0, endY - fl * 0.7 + 0.05, 0, { sz: 1.15 }));
    }
    if (d.sleeveDrop) {
      const sd = d.sleeveDrop, dm = sd.sheer ? mat(sd.color, { opacity: sd.opacity ?? 0.62 }) : sd.color, dl = sd.len || 0.28;
      g.add(frustum(w0 + 0.02, 0.3, sLen0 * 0.55 + dl, dm, 0, endY - dl, -0.02, { sz: 1.5 }));
      if (sd.trim) g.add(frustum(0.3, 0.32, 0.03, sd.trim, 0, endY - dl - 0.015, -0.02, { sz: 1.5 }));
    }
    if (d.armWrap) for (let i = 0; i < 4; i++) g.add(cbox(0.15, 0.035, 0.165, d.armWrap, 0, -0.1 - i * 0.065, 0, { r: 0.012, rz: i % 2 ? 0.12 : -0.12 }));
    if (d.gloveCuff && d.gloves) g.add(frustum(0.24, 0.16, 0.06, d.gloveCuff, 0, -0.37 + (d.glovesLen ?? 0.12) - 0.02, 0, { sz: 1.1 }));
  }
  if (d.gloves) {
    const gl = d.glovesLen ?? 0.12;
    g.add(cbox(0.15, gl, 0.165, d.gloves, 0, -0.37 + gl / 2, 0, { r: 0.045 }));
  }
  if (d.wrist) g.add(cbox(0.155, 0.05, 0.17, d.wrist, 0, -0.27, 0, { r: 0.02 }));
  if (d.furCuff) g.add(cbox(0.225, 0.085, 0.24, d.furCuff, 0, -0.3, 0, { r: 0.04 }));
  addSleeveDetails(g, d);
  return g;
}

export function buildLeg(d, sh, skin) {
  const g = new THREE.Group();
  g.add(cbox(0.18, 0.3, 0.19, skin, 0, -0.15, 0, { r: 0.05 }));
  if (sh.stock) {
    // 长袜 / 连裤袜
    const hgt = sh.stockH ?? 0.26;
    g.add(cbox(0.186, hgt, 0.196, sh.stock, 0, -0.27 + hgt / 2, 0, { r: 0.04 }));
    if (sh.stripe) for (let i = 0; i < 4; i++) g.add(cbox(0.19, 0.03, 0.2, sh.stripe, 0, -0.24 + i * 0.065, 0, { r: 0.01 }));
    if (sh.stockTrim) g.add(cbox(0.2, 0.03, 0.21, sh.stockTrim, 0, -0.27 + hgt, 0, { r: 0.012 }));
    else g.add(cbox(0.192, 0.022, 0.202, sh.stock, 0, -0.27 + hgt - 0.006, 0, { r: 0.01 }));
  }
  if (d.pants) {
    const pl = d.pantsLen;
    g.add(cbox(0.21, pl, 0.22, d.pants, 0, -pl / 2 + 0.01, 0, { r: 0.04 }));
    if (d.pantCuff) g.add(cbox(0.225, 0.05, 0.235, d.pantCuff, 0, -pl + 0.02, 0, { r: 0.02 }));
  }
  if (sh.sock) {
    g.add(cbox(0.19, sh.sockH, 0.2, sh.sock, 0, -0.27 + sh.sockH / 2, 0, { r: 0.03 }));
    g.add(cbox(0.198, 0.024, 0.208, sh.sock, 0, -0.27 + sh.sockH - 0.008, 0, { r: 0.01 }));
  }
  if (sh.sockBow) { const b = bowPair(sh.sockBow, 0.06, 0.05, 0.03, sh.sockBow); b.position.set(0, -0.27 + sh.sockH - 0.03, 0.11); b.rotation.x = -0.14; g.add(b); }
  if (sh.straps) for (let i = 0; i < 3; i++) g.add(cbox(0.19, 0.025, 0.2, sh.straps, 0, -0.25 + i * 0.07, 0, { r: 0.01 }));
  const shoeMat = sh.shine ? mat(sh.color, { rough: 0.18, metal: 0.15, emissive: sh.color, ei: 0.15 }) : mat(sh.color, { rough: 0.46, metal: 0.05 });
  g.add(cbox(0.205, sh.flat ? 0.07 : 0.11, 0.28, shoeMat, 0, sh.flat ? -0.325 : -0.305, 0.03, { r: 0.035 }));
  if (sh.boot) {
    g.add(cbox(0.205, sh.boot, 0.215, shoeMat, 0, -0.27 + sh.boot / 2, 0, { r: 0.04 }));
    if (sh.trim) g.add(cbox(0.215, 0.035, 0.225, sh.trim, 0, -0.27 + sh.boot, 0, { r: 0.015 }));
    else g.add(cbox(0.212, 0.024, 0.222, shoeMat, 0, -0.27 + sh.boot - 0.006, 0, { r: 0.012 }));
    if (sh.lace) for (let i = 0; i < 2; i++) g.add(cbox(0.1, 0.02, 0.02, sh.lace, 0, -0.24 + i * 0.05, 0.11, ns));
  }
  if (sh.bootFur) g.add(cbox(0.245, 0.085, 0.255, sh.bootFur, 0, -0.27 + sh.boot, 0, { r: 0.04 }));
  if (sh.toeBow) { const b = bowPair(sh.toeBow, 0.065, 0.055, 0.035, sh.toeKnot || sh.toeBow); b.position.set(0, -0.255, 0.13); b.rotation.x = -0.5; g.add(b); }
  const soleMat = sh.sole ? mat(sh.sole, { rough: 0.52 }) : shoeMat;
  g.add(cbox(0.215, sh.sole ? 0.04 : 0.026, 0.29, soleMat, 0, -0.345, 0.03, { r: 0.018 }));
  if (!sh.flat) g.add(cbox(0.196, 0.024, 0.095, soleMat, 0, -0.354, -0.055, { r: 0.01 }));
  if (sh.strap) g.add(cbox(0.21, 0.035, 0.06, shoeMat, 0, -0.235, 0.0, { r: 0.015 }));
  if (sh.toe) g.add(cbox(0.1, 0.06, 0.05, sh.toe, 0, -0.29, 0.165, { r: 0.02 }));
  return g;
}
