// 星梦海湾游乐园的 3D 模型：八座固定游乐设施（旋转木马、神射手、转转杯、海盗船、摩天轮、翡翠天鹅船、星际高空飞椅塔、海湾碰碰船）、
// 四期扩建童话群岛（含中央星梦城堡拱廊、双层喷泉、翠绿草坪、环岛花坛、跨海拱桥）、海上彩蛋小景与南岸栈桥。
// 会动的部件挂在 userData 上交给玩法去转；模型本身不读存档、不订阅输入。
import { THREE, cbox, box, cyl, sph, torus, group, mat, glow, slab, textPlane, mergeStatic } from '../core/kit.js';
import { islandLawn, plazaTiles, plazaFountain } from './park-garden.js';

const RAINBOW = ['#ff8fa3', '#ffb86b', '#ffe07a', '#8fe3a8', '#7cc8ff', '#b9a2ff'];
const CREAM = '#fff6e6', GOLD = '#f2c35b', WOOD = '#c99a6a', DARK_WOOD = '#8f6343';

function sign(text, color = '#7a4b5c', bg = '#fffaf0') {
  const plate = textPlane(text, { size: 56, height: 0.55, color, bg, weight: 700 });
  plate.castShadow = false;
  return plate;
}

// 游乐园迎宾检票小拱门 + 排队护栏迷宫：摆在每个设施排队口，强化真实主题乐园质感。
function rideGate(title, accent = '#ff8fa3', z = 4.2) {
  const g = group(0, 0, z);
  for (const s of [-1, 1]) {
    g.add(
      cyl(0.15, 0.16, 0.18, GOLD, s * 1.15, 0, 0, { seg: 10 }), cyl(0.11, 0.13, 2.2, '#ffffff', s * 1.15, 0.18, 0, { seg: 10 }),
      sph(0.18, glow('#fff5c0', GOLD, 0.6, 2.2), s * 1.15, 2.48, 0),
      // 排队引导护栏（上下分层不重叠，杜绝侧面闪频）
      cbox(0.06, 0.56, 1.24, '#ffffff', s * 1.15, 0.30, 0.72, { r: 0.02 }), cbox(0.10, 0.09, 1.32, accent, s * 1.15, 0.65, 0.72, { r: 0.02 }),
    );
  }
  g.add(cbox(2.65, 0.22, 0.22, accent, 0, 2.30, 0, { r: 0.07 }), cbox(2.45, 0.12, 0.26, CREAM, 0, 2.49, 0, { r: 0.04 }));
  const label = sign(title, '#ffffff', accent);
  label.scale.setScalar(0.68); label.position.set(0, 2.82, 0.08);
  g.add(label);
  return g;
}

// —— 1. 童话旋转木马 ——
export function carousel() {
  const g = group(), spin = group();
  g.add(
    cyl(3.85, 4.05, 0.18, '#f9e3ec', 0, 0, 0, { seg: 36 }), cyl(3.55, 3.68, 0.16, '#f3d0e0', 0, 0.18, 0, { seg: 36 }),
    cyl(3.35, 3.38, 0.06, GOLD, 0, 0.34, 0, { seg: 36, cast: false }), box(1.8, 0.16, 0.9, '#fff6e6', 0, 0, 3.88, { r: 0.05 }),
  );
  spin.add(
    cyl(0.58, 0.68, 0.50, GOLD, 0, 0.40, 0, { seg: 12 }), cyl(0.38, 0.38, 2.55, '#fff8eb', 0, 0.90, 0, { seg: 16 }),
    cyl(0.44, 0.36, 0.35, GOLD, 0, 3.45, 0, { seg: 16 }), cyl(3.52, 3.32, 0.32, '#ffffff', 0, 3.80, 0, { seg: 36 }),
    torus(3.46, 0.08, GOLD, 0, 3.84, 0, { rx: Math.PI / 2, cast: false }),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    spin.add(cbox(0.11, 2.4, 0.11, GOLD, Math.cos(a) * 0.42, 2.18, Math.sin(a) * 0.42, { r: 0.03, ry: -a }));
  }
  const sliceSpan = (Math.PI * 2) / 16, pinkMat = mat('#ff94b8'), creamMat = mat(CREAM);
  for (let i = 0; i < 16; i++) {
    const a = i * sliceSpan;
    const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 3.48, 1.34, 2, 1, false, a, sliceSpan), i % 2 ? pinkMat : creamMat);
    wedge.position.set(0, 4.12 + 0.67, 0); wedge.castShadow = true; wedge.receiveShadow = true;
    spin.add(wedge, sph(0.24, i % 2 ? CREAM : '#ff94b8', Math.cos(a) * 3.42, 3.74, Math.sin(a) * 3.42), sph(0.1, glow('#fff4bd', '#ffcc55', 0.75, 2.5), Math.cos(a) * 3.48, 3.92, Math.sin(a) * 3.48));
  }
  spin.add(
    cyl(1.4, 2.15, 0.42, '#ffb7cf', 0, 5.18, 0, { seg: 24 }), torus(1.42, 0.07, GOLD, 0, 5.20, 0, { rx: Math.PI / 2, cast: false }),
    sph(0.36, GOLD, 0, 5.82, 0), torus(0.52, 0.05, glow('#fff5c0', GOLD, 0.8, 2.2), 0, 5.82, 0, { cast: false }),
  );
  const horses = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * 2.4, z = Math.sin(a) * 2.4;
    spin.add(cyl(0.055, 0.055, 3.38, GOLD, x, 0.40, z, { seg: 10 }), sph(0.11, GOLD, x, 3.72, z));
    const horse = group(x, 1.2, z), coat = i % 2 ? '#ffffff' : '#ffe4ef', accent = RAINBOW[i % 6];
    horse.add(
      cbox(0.44, 0.44, 1.14, coat, 0, 0, 0, { r: 0.2 }), cbox(0.32, 0.6, 0.34, coat, 0, 0.38, 0.52, { r: 0.14, rx: -0.35 }),
      cbox(0.28, 0.26, 0.45, coat, 0, 0.64, 0.74, { r: 0.11 }), cyl(0, 0.05, 0.32, GOLD, 0, 0.84, 0.88, { seg: 8, rx: 0.45 }),
      cbox(0.14, 0.52, 0.42, accent, 0, 0.56, 0.38, { r: 0.06 }), cbox(0.50, 0.05, 0.56, GOLD, 0, 0.23, -0.05, { r: 0.02 }),
      cbox(0.46, 0.08, 0.50, '#ff7fa8', 0, 0.28, -0.05, { r: 0.03 }), cbox(0.16, 0.55, 0.22, accent, 0, 0.05, -0.68, { r: 0.08, rx: 0.45 }),
      sph(0.04, '#3a2832', 0.12, 0.68, 0.84), sph(0.04, '#3a2832', -0.12, 0.68, 0.84),
    );
    for (const [lx, lz, rx] of [[-0.15, 0.4, -0.25], [0.15, 0.4, -0.15], [-0.15, -0.4, 0.2], [0.15, -0.4, 0.3]]) {
      horse.add(cbox(0.1, 0.46, 0.1, coat, lx, -0.36, lz, { r: 0.04, rx }), cbox(0.11, 0.08, 0.12, GOLD, lx, -0.58, lz, { r: 0.02 }));
    }
    horse.rotation.y = -a; spin.add(horse);
    horses.push({ g: horse, a, phase: i * 0.8, baseY: 1.2 });
  }
  const arm = group();
  arm.add(
    cyl(0.18, 0.22, 0.35, GOLD, 4.3, 0, 0, { seg: 12 }), cyl(0.11, 0.13, 3.30, '#8f6c5a', 4.3, 0.35, 0, { seg: 10 }),
    cbox(1.38, 0.14, 0.16, '#8f6c5a', 3.75, 3.32, 0, { r: 0.05 }), sph(0.24, '#ffffff', 4.3, 3.68, 0),
    cyl(0, 0.09, 0.18, '#ffb3c6', 4.2, 3.84, 0.08, { seg: 4 }), cyl(0, 0.09, 0.18, '#ffb3c6', 4.4, 3.84, -0.08, { seg: 4 }),
  );
  const ring = torus(0.24, 0.055, glow('#ffe58a', '#ffbf2e', 0.95, 2.6), 3.15, 2.95, 0, { cast: false });
  arm.add(ring);
  g.add(spin, arm, rideGate('童话旋转木马', '#ff8fa3', 4.25));
  g.userData = { spin, horses, arm, ring, radius: 2.4 };
  return g;
}

// —— 2. 蜜糖转转杯 ——
export function teacups() {
  const g = group(), deck = group();
  g.add(
    cyl(4.85, 5.0, 0.18, '#f7d8b5', 0, 0, 0, { seg: 36 }), cyl(4.6, 4.7, 0.16, '#ffe9c9', 0, 0.18, 0, { seg: 36 }),
    cyl(3.75, 3.8, 0.02, '#ffd0dc', 0, 0.34, 0, { seg: 36, cast: false }), torus(4.62, 0.09, '#ff9fbf', 0, 0.34, 0, { rx: Math.PI / 2, cast: false }),
  );
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    g.add(sph(0.14, i % 2 ? '#ffffff' : '#ff8fa3', Math.cos(a) * 4.65, 0.38, Math.sin(a) * 4.65));
  }
  const pot = group(0, 0.36, 0);
  pot.add(
    cyl(0.85, 0.98, 0.28, GOLD, 0, 0, 0, { seg: 24 }), sph(1.12, '#ffffff', 0, 1.15, 0),
    torus(1.06, 0.06, GOLD, 0, 1.15, 0, { rx: Math.PI / 2, cast: false }), cyl(0.22, 0.72, 0.55, '#ff9fbf', 0, 2.02, 0, { seg: 20 }),
    sph(0.22, GOLD, 0, 2.62, 0), cyl(0.13, 0.22, 1.08, '#ffffff', 1.1, 1.2, 0, { rz: -0.88, seg: 12 }), torus(0.44, 0.095, '#ffffff', -1.08, 1.2, 0),
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    pot.add(sph(0.14, RAINBOW[i], Math.cos(a) * 0.98, 1.22, Math.sin(a) * 0.98));
  }
  deck.add(pot);
  const makeCup = (color) => group(0, 0, 0,
    cyl(0.95, 0.82, 0.1, '#ffffff', 0, 0.02, 0, { seg: 20 }), torus(0.92, 0.04, GOLD, 0, 0.12, 0, { rx: Math.PI / 2, cast: false }),
    cyl(0.78, 0.52, 0.96, color, 0, 0.12, 0, { seg: 20 }), torus(0.79, 0.075, '#ffffff', 0, 1.08, 0, { rx: Math.PI / 2 }),
    torus(0.70, 0.035, GOLD, 0, 0.68, 0, { rx: Math.PI / 2, cast: false }), cyl(0.54, 0.54, 0.06, '#fff6e6', 0, 0.90, 0, { seg: 16, cast: false }),
    torus(0.26, 0.075, color, 0.86, 0.72, 0), cyl(0.1, 0.12, 0.36, GOLD, 0, 0.96, 0, { seg: 10 }),
    cyl(0.38, 0.38, 0.06, '#ffffff', 0, 1.32, 0, { seg: 16 }), torus(0.36, 0.035, GOLD, 0, 1.35, 0, { rx: Math.PI / 2, cast: false }),
  );
  const others = [], R = 3.1, onRing = (c, a) => c.position.set(Math.cos(a) * R, 0.36, Math.sin(a) * R);
  for (let i = 1; i < 4; i++) {
    const c = makeCup(['#a8e6cf', '#ffd3a5', '#c3b5ff'][i - 1]), a = Math.PI / 2 + (i / 4) * Math.PI * 2;
    onRing(c, a); deck.add(c); others.push({ g: c, a });
  }
  const cup = makeCup('#ff9fbf');
  onRing(cup, Math.PI / 2);
  const basket = group(0, 1.2, 0.74,
    cyl(0.4, 0.28, 0.3, '#d9a066', 0, 0, 0, { seg: 14 }),
    torus(0.4, 0.045, '#b97f4b', 0, 0.3, 0, { rx: Math.PI / 2 }),
    torus(0.32, 0.03, '#ff8fa3', 0, 0.16, 0, { rx: Math.PI / 2, cast: false }),
  );
  cup.add(basket); deck.add(cup);
  g.add(deck, rideGate('蜜糖转转杯', '#ffb86b', 5.1));
  g.userData = { deck, pot, cup, basket, others, radius: R };
  return g;
}

// —— 3. 海风摇摆海盗船 ——
export function pirateShip() {
  const g = group(), H = 6.2;
  g.add(box(10.6, 0.24, 5.0, '#d8c3a5', 0, 0, 0, { r: 0.12 }), box(9.6, 0.16, 4.2, '#ead7bc', 0, 0.24, 0, { r: 0.08 }));
  for (let s = -1; s <= 1; s += 2) g.add(cbox(2.8, 0.55, 0.1, '#ffffff', s * 2.8, 0.68, 2.0, { r: 0.03 }));
  for (const z of [-1.55, 1.55]) for (const s of [-1, 1]) {
    g.add(cbox(0.34, 7.2, 0.34, '#7a5a48', s * 1.75, 3.45, z, { r: 0.08, rz: s * 0.27 }), cyl(0.28, 0.34, 0.35, GOLD, s * 2.65, 0.40, z, { seg: 10 }));
  }
  g.add(cbox(0.58, 0.58, 3.8, '#5a4036', 0, H, 0, { r: 0.14 }), sph(0.32, GOLD, 0, H, 2.05), sph(0.32, GOLD, 0, H, -2.05));
  const pivot = group(0, H, 0), ship = group(0, -4.6, 0);
  ship.add(cbox(2.0, 0.90, 1.68, '#9b5f3c', 0, 0, 0, { r: 0.20 }), cbox(2.08, 0.12, 1.76, GOLD, 0, 0.36, 0, { r: 0.04 }));
  for (const x of [-0.6, 0, 0.6]) for (const z of [-0.88, 0.88]) ship.add(torus(0.14, 0.04, GOLD, x, 0.05, z, { cast: false }));
  for (const s of [-1, 1]) {
    ship.add(
      cbox(2.55, 0.78, 1.52, '#a76a43', s * 2.05, 0.16, 0, { r: 0.18, rz: s * -0.22 }),
      cbox(0.96, 0.54, 1.32, '#8f5634', s * 3.38, 0.72, 0, { r: 0.16, rz: s * -0.55 }),
      sph(0.22, GOLD, s * 3.92, 1.12, 0),
    );
  }
  for (let i = -3; i <= 3; i++) ship.add(cbox(0.70, 0.08, 1.36, i % 2 ? '#f0d9b5' : '#ead0a6', i * 0.8, 0.52 + Math.abs(i) * 0.14, 0, { r: 0.02, cast: false }));
  ship.add(
    cyl(0.09, 0.11, 3.4, '#5a4036', 0, 0.52, 0, { seg: 10 }),
    cbox(1.9, 0.09, 0.09, '#5a4036', 0, 3.15, 0, { r: 0.03 }), cbox(1.6, 0.08, 0.08, '#5a4036', 0, 1.35, 0, { r: 0.03 }),
  );
  const sail = cbox(1.72, 1.82, 0.08, '#fff6e6', 0, 2.25, 0.12, { r: 0.04 });
  const flag = textPlane('⚓', { size: 64, height: 0.65, color: '#d98a2b' });
  flag.position.set(0, 2.28, 0.19);
  ship.add(sail, flag, cbox(0.7, 0.28, 0.03, '#ff7fa8', 0.35, 3.82, 0, { r: 0.02 }));
  for (const x of [-1, 1]) for (const z of [-0.55, 0.55]) ship.add(cbox(0.07, 4.6, 0.07, '#7a5a48', x * 0.78, 2.3, z, { r: 0.02 }));
  pivot.add(ship);
  const bells = [-1, 1].map((s) => {
    const post = group(s * 5.3, 0, 0,
      cyl(0.22, 0.28, 0.4, GOLD, 0, 0, 0, { seg: 10 }), cyl(0.12, 0.15, 9.7, '#7a5a48', 0, 0.4, 0, { seg: 10 }),
      cbox(1.2, 0.16, 0.24, '#7a5a48', -s * 0.45, 9.8, 0, { r: 0.05 }), sph(0.2, glow('#fff2b2', GOLD, 0.7, 2.2), 0, 10.22, 0),
    );
    const bell = group(-s * 0.85, 9.7, 0,
      cyl(0.22, 0.45, 0.62, '#f0b849', 0, -0.62, 0, { seg: 16, metal: 0.45, rough: 0.35 }),
      torus(0.44, 0.045, GOLD, 0, -0.58, 0, { rx: Math.PI / 2, cast: false }), sph(0.11, '#8a6420', 0, -0.7, 0),
    );
    post.add(bell); g.add(post);
    return bell;
  });
  g.add(pivot, rideGate('海风摇摆海盗船', '#ffb86b', 2.9));
  g.userData = { pivot, ship, bells, height: H };
  return g;
}

// —— 4. 星梦摩天轮 ——
export const FERRIS = { R: 7, H: 9.2, N: 10 };
export function ferrisWheel() {
  const g = group(), { R, H, N } = FERRIS;
  g.add(box(8.6, 0.24, 4.2, '#f4e3f0', 0, 0, 0, { r: 0.12 }), box(7.6, 0.16, 3.4, '#fff6fa', 0, 0.24, 0, { r: 0.08 }));
  for (const z of [-1.25, 1.25]) for (const s of [-1, 1]) {
    g.add(cbox(0.36, H + 0.4, 0.36, '#ffffff', s * 2.15, H / 2 + 0.2, z, { r: 0.1, rz: s * 0.23 }), cyl(0.28, 0.34, 0.38, GOLD, s * 3.1, 0.40, z, { seg: 12 }));
  }
  g.add(
    cyl(0.52, 0.52, 2.7, GOLD, 0, H - 1.35, 0, { rx: Math.PI / 2, seg: 16 }),
    sph(0.58, glow('#fff3b8', GOLD, 0.75, 2.5), 0, H, 1.42), sph(0.58, glow('#fff3b8', GOLD, 0.75, 2.5), 0, H, -1.42),
  );
  const wheel = group(0, H, 0);
  for (const z of [-0.85, 0.85]) wheel.add(torus(R, 0.13, '#ffffff', 0, 0, z), torus(R * 0.72, 0.075, '#ffb7cf', 0, 0, z), torus(R * 0.42, 0.085, GOLD, 0, 0, z));
  for (let i = 0; i < N * 2; i++) {
    const a = (i / (N * 2)) * Math.PI * 2;
    for (const z of [-0.85, 0.85]) wheel.add(cbox(0.085, R, 0.085, '#ffffff', Math.cos(a) * R / 2, Math.sin(a) * R / 2, z, { rz: a - Math.PI / 2, cast: false }));
  }
  const bulbs = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, b = sph(0.11, glow(RAINBOW[i % 6], RAINBOW[i % 6], 0.6, 2.6), Math.cos(a) * R, Math.sin(a) * R, 0.92);
    wheel.add(b); bulbs.push(b);
  }
  const gondolas = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, gd = group(Math.cos(a) * R, Math.sin(a) * R, 0);
    const body = group(0, -1.15, 0), color = RAINBOW[i % 6];
    body.add(
      cbox(1.30, 1.16, 1.08, mat('#dff4ff', { opacity: 0.38, rough: 0.08 }), 0, 0, 0, { r: 0.28 }),
      cbox(1.38, 0.30, 1.16, color, 0, -0.52, 0, { r: 0.12 }), cbox(1.16, 0.22, 0.96, color, 0, 0.64, 0, { r: 0.10 }),
      sph(0.14, GOLD, 0, 0.82, 0), cyl(0.24, 0.06, 0.36, '#fff6e6', 0, -0.35, 0, { seg: 10, cast: false }),
      cbox(0.92, 0.14, 0.30, '#fff6e6', 0, -0.28, -0.28, { r: 0.05, cast: false }),
      cyl(0.05, 0.05, 0.45, '#ffffff', 0, 0.72, 0, { seg: 6 }), cbox(0.10, 0.10, 1.76, '#ffffff', 0, 1.15, 0, { r: 0.03 }),
    );
    gd.add(body); wheel.add(gd); gondolas.push({ g: gd, a });
  }
  g.add(wheel, rideGate('星梦摩天轮', '#b9a2ff', 2.6));
  g.userData = { wheel, gondolas, bulbs };
  return g;
}

// —— 5. 海上神射手 ——
export function balloonStall() {
  const g = group();
  g.add(
    box(6.8, 0.22, 3.8, '#d8c3a5', 0, 0, 0, { r: 0.10 }),
    box(5.8, 1.10, 0.86, '#ff9fbf', 0, 0.22, 1.15, { r: 0.10 }), box(6.0, 0.14, 1.06, CREAM, 0, 1.32, 1.15, { r: 0.05 }),
  );
  for (const x of [-1.4, 0, 1.4]) {
    g.add(cbox(0.16, 0.16, 0.55, '#8f5e3b', x, 1.54, 1.15, { r: 0.04 }), cyl(0.04, 0.04, 0.35, GOLD, x, 1.36, 0.85, { rx: Math.PI / 2, seg: 8 }));
  }
  for (const s of [-1, 1]) {
    g.add(cbox(0.22, 3.55, 0.22, '#ffffff', s * 2.85, 2.0, 1.1, { r: 0.06 }), cbox(0.22, 3.55, 0.22, '#ffffff', s * 2.85, 2.0, -1.1, { r: 0.06 }));
  }
  g.add(cbox(5.9, 0.18, 2.35, CREAM, 0, 3.76, 0, { r: 0.06, rx: 0.22 }));
  for (let i = 0; i < 8; i++) {
    g.add(
      cbox(0.69, 0.38, 2.46, i % 2 ? '#ff7fa8' : '#ffffff', -2.555 + i * 0.73, 3.94, 0, { r: 0.06, rx: 0.22 }),
      sph(0.08, glow('#fff4bd', GOLD, 0.65, 2.0), -2.555 + i * 0.73, 3.66, 1.24),
    );
  }
  const board = cbox(5.46, 3.06, 0.16, '#7cc8ff', 0, 2.2, -0.94, { r: 0.10 });
  g.add(board, cbox(5.74, 3.30, 0.14, '#ffffff', 0, 2.2, -1.14, { r: 0.12 }));
  for (let i = 0; i < 18; i++) g.add(sph(0.055, '#ffffff', -2.4 + (i % 6) * 0.96, 1.2 + Math.floor(i / 6) * 1.0, -0.84));
  const title = sign('🎯 海上神射手', '#ffffff', '#ff7fa8');
  title.position.set(0, 4.95, 1.38);
  g.add(title);
  g.userData = { board, boardZ: -0.82, boardY: 2.2 };
  return g;
}

// —— 6. 翡翠天鹅船（新增游乐设施：天鹅湖碧波池、木质船坞码头、4 艘皇家金冠天鹅脚踏船） ——
function makeSwanBoat(accent = '#ff94b8') {
  const b = group();
  // 船底浮筒、天鹅白羽船腹、两侧雕花羽翼、优雅天鹅曲颈、金冠与双人软垫座舱
  b.add(
    box(1.42, 0.26, 2.16, '#ffffff', 0, 0.04, 0, { r: 0.12 }),
    box(1.50, 0.08, 2.24, GOLD, 0, 0.30, 0, { r: 0.03 }),
    box(1.08, 0.14, 1.15, accent, 0, 0.38, 0.18, { r: 0.05 }),
    // 两侧立起的天鹅羽翼
    cbox(0.16, 0.52, 1.42, '#fff8fb', -0.68, 0.62, 0.10, { r: 0.07, rz: 0.18 }),
    cbox(0.16, 0.52, 1.42, '#fff8fb', 0.68, 0.62, 0.10, { r: 0.07, rz: -0.18 }),
    // 船头修长天鹅颈与皇冠（颈部朝 -Z 微倾，与船头天鹅头精准衔接）
    cyl(0.13, 0.19, 1.12, '#ffffff', 0, 0.38, -0.96, { seg: 12, rx: -0.20 }),
    sph(0.24, '#ffffff', 0, 1.50, -1.08),
    cyl(0, 0.09, 0.30, '#ff9f43', 0, 1.35, -1.34, { seg: 8, rx: -Math.PI / 2 }),
    cyl(0.12, 0.08, 0.16, GOLD, 0, 1.70, -1.08, { seg: 8 }),
    sph(0.04, '#26323a', -0.14, 1.54, -1.20),
    sph(0.04, '#26323a', 0.14, 1.54, -1.20),
    // 遮阳小花伞（升高至 2.15m，不挡乘船角色头部）
    cyl(0.035, 0.035, 1.75, GOLD, 0, 0.40, 0.65, { seg: 8 }),
    cyl(0.05, 0.72, 0.32, accent, 0, 2.08, 0.65, { seg: 12 }),
  );
  return b;
}

export function swanLagoon() {
  const g = group(), R = 5.6;
  // 汉白玉雕花水池围栏 + 翡翠碧波水面（底盘 0..0.18，水面 0.18..0.28 不共面不闪频） + 登船木栈桥
  g.add(
    cyl(R + 0.48, R + 0.65, 0.18, '#fff6e6', 0, 0, 0, { seg: 36 }),
    torus(R + 0.36, 0.15, GOLD, 0, 0.28, 0, { rx: Math.PI / 2, cast: false }),
    cyl(R + 0.28, R + 0.28, 0.10, '#48d1cc', 0, 0.18, 0, { seg: 36, rough: 0.18, cast: false }),
    box(2.4, 0.14, 1.5, WOOD, 0, 0.28, R - 0.35, { r: 0.05 }),
  );
  // 湖畔荷叶与睡莲装饰
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3, lr = R - 0.9;
    g.add(
      cyl(0.42, 0.42, 0.03, '#6fc276', Math.cos(a) * lr, 0.29, Math.sin(a) * lr, { seg: 12, cast: false }),
      sph(0.14, i % 2 ? '#ff94b8' : '#fff6c8', Math.cos(a) * lr, 0.36, Math.sin(a) * lr),
    );
  }
  const boat = makeSwanBoat('#ff8fa3');
  boat.position.set(0, 0.29, 2.2);
  g.add(boat);
  const others = [0, 1, 2].map((i) => {
    const ob = makeSwanBoat(['#7cc8ff', '#ffe07a', '#b9a2ff'][i]);
    const a = (i / 3) * Math.PI * 2 + 0.6;
    ob.position.set(Math.cos(a) * 3.1, 0.29, Math.sin(a) * 3.1);
    ob.rotation.y = -a;
    g.add(ob);
    return { g: ob, a };
  });
  g.add(rideGate('翡翠天鹅船', '#48d1cc', R + 0.85));
  g.userData = { boat, others, radius: R - 0.8 };
  return g;
}

export function lotusLanternMesh() {
  return group(0, 0, 0,
    cyl(0.38, 0.28, 0.06, '#7bc97f', 0, 0.02, 0, { seg: 12, cast: false }),
    sph(0.24, glow('#ffd6ec', '#ff7fa8', 0.85, 2.2), 0, 0.2, 0),
    torus(0.28, 0.04, GOLD, 0, 0.12, 0, { rx: Math.PI / 2, cast: false }),
  );
}

export function ducklingMesh() {
  return group(0, 0, 0,
    cbox(0.38, 0.24, 0.48, '#ffd447', 0, 0.14, 0, { r: 0.11 }),
    sph(0.18, '#ffe066', 0, 0.34, -0.14),
    cbox(0.12, 0.06, 0.14, '#ff8a2a', 0, 0.32, -0.32, { r: 0.02 }),
  );
}

// —— 7. 星际高空飞椅塔（新增游乐设施：10m 星象高塔、升降旋转星芒伞盘、10 把悬吊飞椅） ——
export function swingTower() {
  const g = group(), N = 10;
  g.add(
    cyl(4.6, 4.9, 0.18, '#e8e4ff', 0, 0, 0, { seg: 32 }),
    cyl(4.2, 4.35, 0.16, '#fff6fa', 0, 0.18, 0, { seg: 32 }),
    torus(4.25, 0.09, GOLD, 0, 0.36, 0, { rx: Math.PI / 2, cast: false }),
    // 中央雕花星象立柱
    cyl(0.72, 0.92, 1.35, '#3f4a7a', 0, 0.34, 0, { seg: 16 }),
    cyl(0.46, 0.56, 7.6, '#fff8eb', 0, 1.69, 0, { seg: 16 }),
    torus(0.58, 0.08, GOLD, 0, 4.2, 0, { rx: Math.PI / 2, cast: false }),
    torus(0.54, 0.08, GOLD, 0, 6.8, 0, { rx: Math.PI / 2, cast: false }),
    sph(0.55, glow('#fff4bd', GOLD, 0.85, 2.5), 0, 9.8, 0),
  );
  const canopy = group(0, 6.2, 0);
  canopy.add(
    cyl(3.65, 3.5, 0.25, GOLD, 0, 0.95, 0, { seg: 24 }),
    cyl(1.15, 3.58, 1.15, '#5b66a8', 0, 1.20, 0, { seg: 24 }),
    torus(3.58, 0.09, glow('#ffe58a', GOLD, 0.75, 2.2), 0, 0.96, 0, { rx: Math.PI / 2, cast: false }),
  );
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    canopy.add(sph(0.18, RAINBOW[i % 6], Math.cos(a) * 3.55, 0.88, Math.sin(a) * 3.55));
  }
  const chairs = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const pivot = group(Math.cos(a) * 3.2, 0.95, Math.sin(a) * 3.2);
    pivot.rotation.y = -a;
    // 银色悬吊缆绳（底端 y=-2.8 接座椅，顶端 y=0 接伞盘边缘，绝不穿出伞顶） + 云朵星月座椅
    const seat = group(0, -2.8, 0);
    seat.add(
      cbox(0.68, 0.14, 0.58, RAINBOW[i % 6], 0, 0, 0, { r: 0.05 }),
      cbox(0.68, 0.62, 0.12, '#ffffff', 0, 0.32, -0.24, { r: 0.05 }),
      cbox(0.72, 0.07, 0.07, GOLD, 0, 0.28, 0.22, { r: 0.02 }),
    );
    pivot.add(
      cyl(0.02, 0.02, 2.8, '#dfe6ea', -0.28, -2.8, 0, { seg: 6, cast: false }),
      cyl(0.02, 0.02, 2.8, '#dfe6ea', 0.28, -2.8, 0, { seg: 6, cast: false }),
      seat,
    );
    canopy.add(pivot);
    chairs.push({ pivot, seat, a });
  }
  g.add(canopy, rideGate('星际高空飞椅塔', '#7cc8ff', 4.85));
  g.userData = { canopy, chairs };
  return g;
}

export function starRingMesh(isStorm = false) {
  if (isStorm) {
    return group(0, 0, 0,
      sph(0.46, '#5a6275', 0, 0, 0),
      sph(0.34, '#717b91', 0.38, 0.06, 0.08),
      sph(0.32, '#717b91', -0.35, -0.04, -0.08),
      cbox(0.12, 0.48, 0.06, glow('#ffe066', '#ffb52e', 0.9, 2.4), 0, -0.42, 0, { rz: 0.35, cast: false }),
    );
  }
  return group(0, 0, 0,
    torus(0.72, 0.075, glow('#ffe58a', '#ffbf2e', 0.9, 2.5), 0, 0, 0, { cast: false }),
    sph(0.18, glow('#ffffff', '#ffe07a', 0.9, 2.2), 0, 0, 0, { cast: false }),
  );
}

// —— 8. 海湾碰碰船（新增游乐设施：霓虹水上竞技池、糖果防撞护栏、5 艘大喵/小黄鸭充气碰碰船） ——
function makeBumperBoat(ringColor = '#ff8fa3', bodyColor = '#ffffff') {
  const b = group();
  b.add(
    torus(0.78, 0.26, ringColor, 0, 0.26, 0, { rx: Math.PI / 2 }),
    torus(1.03, 0.045, GOLD, 0, 0.26, 0, { rx: Math.PI / 2, cast: false }),
    cyl(0.62, 0.55, 0.28, bodyColor, 0, 0.08, 0, { seg: 18 }),
    // 船头大喵猫耳方向盘与船尾涡轮推进器
    sph(0.24, bodyColor, 0, 0.54, -0.48),
    cyl(0, 0.10, 0.18, ringColor, -0.15, 0.72, -0.48, { seg: 4 }),
    cyl(0, 0.10, 0.18, ringColor, 0.15, 0.72, -0.48, { seg: 4 }),
    cbox(0.36, 0.24, 0.28, GOLD, 0, 0.42, 0.68, { r: 0.06 }),
  );
  return b;
}

export function bumperArena() {
  const g = group(), R = 5.5;
  g.add(
    cyl(R + 0.5, R + 0.68, 0.18, '#ffe9ee', 0, 0, 0, { seg: 36 }),
    torus(R + 0.36, 0.15, '#ffffff', 0, 0.28, 0, { rx: Math.PI / 2, cast: false }),
    cyl(R + 0.28, R + 0.28, 0.10, '#59ccf2', 0, 0.18, 0, { seg: 36, rough: 0.18, cast: false }),
  );
  // 环池红白糖果防撞浮球与霓虹灯柱
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    g.add(sph(0.26, i % 2 ? '#ff7fa8' : '#ffffff', Math.cos(a) * (R + 0.36), 0.44, Math.sin(a) * (R + 0.36)));
    if (i % 5 === 0) {
      g.add(
        cyl(0.11, 0.13, 1.85, '#ffffff', Math.cos(a) * (R + 0.45), 0.35, Math.sin(a) * (R + 0.45), { seg: 8 }),
        sph(0.2, glow('#fff4bd', GOLD, 0.8, 2.2), Math.cos(a) * (R + 0.45), 2.3, Math.sin(a) * (R + 0.45)),
      );
    }
  }
  const mine = makeBumperBoat('#ff7fa8', '#fff6fa');
  mine.position.set(0, 0.29, 2.0);
  g.add(mine);
  const rivals = [0, 1, 2, 3].map((i) => {
    const rb = makeBumperBoat(RAINBOW[(i + 1) % 6], '#fffef8');
    const a = (i / 4) * Math.PI * 2 + 0.4;
    rb.position.set(Math.cos(a) * 2.8, 0.29, Math.sin(a) * 2.8);
    rb.rotation.y = a + Math.PI;
    g.add(rb);
    return { g: rb, vx: 0, vz: 0, a };
  });
  g.add(rideGate('海湾碰碰船', '#ffb86b', R + 0.85));
  g.userData = { mine, rivals, radius: R - 0.85 };
  return g;
}

export function floatingChestMesh() {
  return group(0, 0, 0,
    torus(0.38, 0.08, '#ff7f7f', 0, 0.08, 0, { rx: Math.PI / 2, cast: false }),
    cbox(0.46, 0.34, 0.36, '#d98a2b', 0, 0.22, 0, { r: 0.06 }),
    cbox(0.48, 0.08, 0.38, glow('#ffe58a', GOLD, 0.8, 2.0), 0, 0.24, 0, { r: 0.02 }),
  );
}

export function balloonMesh(kind) {
  const color = kind === 'gold' ? '#ffcf3d' : kind === 'rainbow' ? '#b9a2ff' : RAINBOW[Math.floor(Math.random() * 6)];
  const b = group();
  const skin = kind === 'rainbow' ? glow('#d8c9ff', '#a98bff', 0.75, 1.8) : kind === 'gold' ? glow('#ffe27a', '#ffb52e', 0.6, 1.6) : mat(color, { rough: 0.28 });
  b.add(
    sph(0.37, skin, 0, 0, 0),
    sph(0.1, mat('#ffffff', { opacity: 0.45 }), -0.12, 0.14, 0.28, { cast: false }),
    cyl(0.0, 0.075, 0.11, color, 0, -0.43, 0, { seg: 6 }),
    cbox(0.016, 0.5, 0.016, '#ffffff', 0, -0.7, 0, { cast: false }),
  );
  b.children[0].scale.y = 1.16;
  if (kind === 'rainbow') {
    for (let i = 0; i < 3; i++) b.add(torus(0.38, 0.028, RAINBOW[i * 2], 0, -0.1 + i * 0.12, 0, { rx: Math.PI / 2, cast: false }));
  }
  return b;
}

export function sweetMesh(sweet) {
  if (sweet.id === 'pudding') {
    return group(0, 0, 0,
      cyl(0.22, 0.28, 0.3, sweet.color, 0, -0.15, 0, { seg: 14 }),
      cyl(0.22, 0.22, 0.07, '#a0562b', 0, 0.15, 0, { seg: 14 }),
      sph(0.07, '#ff5f7e', 0, 0.24, 0),
    );
  }
  const m = group(0, 0, 0,
    cyl(0.25, 0.25, 0.12, sweet.id === 'gold' ? glow(sweet.color, '#ffb52e', 0.65, 1.6) : sweet.color, 0, -0.16, 0, { seg: 16 }),
    cyl(0.21, 0.21, 0.08, CREAM, 0, -0.04, 0, { seg: 16 }),
    cyl(0.25, 0.25, 0.12, sweet.id === 'gold' ? glow(sweet.color, '#ffb52e', 0.65, 1.6) : sweet.color, 0, 0.04, 0, { seg: 16 }),
  );
  return m;
}

// —— 摩天轮望远镜能找到的海上小景（id 与 PARK_SIGHTS 对应） ——
const SIGHT_MODELS = {
  whale: () => {
    const g = group(0, 0, 0,
      sph(1.65, '#5b7fb5', 0, 0, 0), sph(0.72, '#5b7fb5', 1.85, 0.1, 0),
      cbox(1.25, 0.22, 0.65, '#5b7fb5', -2.25, 0.42, 0, { rz: 0.5 }),
      cyl(0.16, 0.45, 2.4, mat('#e8f8ff', { opacity: 0.85 }), 0.6, 1.25, 0, { seg: 12 }),
      torus(2.6, 0.08, mat('#ffffff', { opacity: 0.55 }), 0, -0.35, 0, { rx: Math.PI / 2, cast: false }));
    g.children[0].scale.set(1.4, 0.55, 0.8);
    return g;
  },
  otter: () => group(0, 0, 0, cyl(1.3, 1.7, 0.85, '#9a958b', 0, -0.6, 0, { seg: 10 }), sph(0.44, '#8a5a3c', 0, 0.45, 0), sph(0.32, '#a9744f', 0, 0.96, 0.05), sph(0.2, '#ff9fbf', 0, 0.58, 0.34)),
  lighthouse: () => group(0, 0, 0,
    cyl(1.5, 1.9, 0.85, '#9a958b', 0, -0.6, 0, { seg: 10 }), cyl(0.52, 0.74, 4.4, '#ffffff', 0, 0, 0, { seg: 16 }),
    cyl(0.74, 0.74, 0.52, '#ff7f7f', 0, 1.6, 0, { seg: 16 }), cyl(0.52, 0.52, 0.72, glow('#fff3b0', '#ffd257', 0.7, 2.6), 0, 4.4, 0, { seg: 14 }),
    cyl(0, 0.72, 0.62, '#ff7f7f', 0, 5.1, 0, { seg: 14 }), sph(0.24, '#f2a65a', 0.42, 4.95, 0.2), sph(0.15, '#f2a65a', 0.42, 5.26, 0.25)),
  dolphin: () => {
    const g = group(0, 1.2, 0, sph(0.62, '#ffb3c6', 0, 0, 0), cbox(0.52, 0.13, 0.32, '#ffb3c6', -0.82, 0.25, 0, { rz: 0.6 }), cbox(0.16, 0.42, 0.16, '#ffb3c6', 0, 0.52, 0, { rz: -0.3 }));
    g.children[0].scale.set(1.8, 0.7, 0.7); g.rotation.z = 0.6;
    return g;
  },
  sailboat: () => group(0, 0, 0, cbox(2.3, 0.52, 0.85, '#ffffff', 0, 0, 0, { r: 0.22 }), cyl(0.055, 0.055, 2.7, '#8a6a45', 0, 0.25, 0, { seg: 8 }), cbox(0.06, 1.85, 1.25, '#ffe07a', 0.05, 1.72, 0, { ry: Math.PI / 2 }), sph(0.2, glow('#ffffff', '#ffe07a', 0.75, 2.2), 0.1, 1.82, 0)),
  bottle: () => group(0, 0, 0, cyl(0.3, 0.3, 0.95, mat('#a8e6cf', { opacity: 0.75, rough: 0.1 }), 0, 0, 0, { rz: 1.3, seg: 12 }), cbox(0.42, 0.22, 0.025, '#fff6e6', 0, 0.1, 0, { rz: 1.3, cast: false }), torus(0.7, 0.05, mat('#ffffff', { opacity: 0.5 }), 0, -0.15, 0, { rx: Math.PI / 2, cast: false })),
  gull: () => group(0, 0, 0, cyl(0.19, 0.23, 2.4, '#8a6a45', 0, -1.4, 0, { seg: 8 }), sph(0.32, '#ffffff', 0, 1.2, 0), sph(0.19, '#ffffff', 0.24, 1.48, 0), cbox(0.19, 0.06, 0.06, '#ffb347', 0.46, 1.46, 0), cbox(0.52, 0.06, 0.22, '#c9d2da', -0.1, 1.25, 0.3)),
  turtle: () => {
    const g = group(0, 0, 0, sph(0.95, '#6fae6c', 0, 0, 0), sph(0.32, '#9ad08a', 1.02, 0, 0));
    g.children[0].scale.y = 0.42;
    return g;
  },
};
export function sightMesh(id) { const m = SIGHT_MODELS[id](); m.userData.sight = id; mergeStatic(m, [], { bakeColors: true }); return m; }

// —— 中央童话星梦城堡拱廊（立在中心广场北拱桥外侧 (0,-9.2)，避开中央水道与两侧商铺） ——
function fairyCastleLandmark() {
  const g = group(0, 0.2, -9.2);
  // 两侧高耸马卡龙童话尖塔（间距 ±2.5m，留出 3.1m 宽中央拱门步道）
  for (const s of [-1, 1]) {
    const x = s * 2.5;
    g.add(
      cyl(0.88, 0.98, 3.6, '#fff6e6', s * 2.5, 0, 0, { seg: 16 }),
      cyl(1.02, 1.05, 0.3, '#df96ad', x, 0, 0, { seg: 16 }),
      cyl(1.01, 1.02, 0.08, GOLD, x, 0.3, 0, { seg: 16 }),
      cyl(0.94, 0.95, 0.12, '#ffbdca', x, 3.38, 0, { seg: 16 }),
      cbox(0.78, 1.44, 0.11, GOLD, x, 2.02, 0.91, { r: 0.05 }),
      cbox(0.6, 1.26, 0.08, glow('#6d78b6', '#ffca63', 0.07, 1.5), x, 2.03, 0.98, { r: 0.03 }),
      cbox(0.06, 1.32, 0.04, '#fff3d5', x, 2.03, 1.03, { cast: false }),
      cbox(0.64, 0.06, 0.04, '#fff3d5', x, 2.28, 1.03, { cast: false }),
      cbox(0.95, 0.14, 0.25, '#ffadbe', x, 1.24, 0.96, { r: 0.05 }),
      cyl(0.95, 0.95, 0.22, GOLD, s * 2.5, 3.6, 0, { seg: 16 }),
      cyl(0.05, 1.08, 2.2, '#ff8fb1', s * 2.5, 3.82, 0, { seg: 16 }),
      cyl(0.62, 0.71, 0.12, '#fff0dd', x, 4.66, 0, { seg: 16, cast: false }),
      cyl(0.38, 0.48, 0.11, GOLD, x, 5.16, 0, { seg: 16, cast: false }),
      sph(0.2, glow('#fff4bd', GOLD, 0.85, 2.4), s * 2.5, 6.18, 0),
    );
  }
  // 拱廊横梁、玫瑰花窗与金色星徽（全部严格分层，零共面闪频）
  g.add(
    cbox(4.8, 0.95, 0.92, '#fff6e6', 0, 3.25, 0, { r: 0.14 }),
    cbox(4.4, 0.58, 0.1, '#8fc9e7', 0, 3.25, 0.51, { r: 0.04 }),
    cbox(4.72, 0.1, 1.04, GOLD, 0, 2.83, 0, { r: 0.04 }),
    cbox(5.1, 0.2, 1.04, GOLD, 0, 3.84, 0, { r: 0.06 }),
    cyl(0.82, 0.92, 1.65, '#ffe4ef', 0, 3.94, 0, { seg: 14 }),
    cyl(0.05, 1.05, 2.0, '#b9a2ff', 0, 5.59, 0, { seg: 14 }),
    torus(0.52, 0.08, GOLD, 0, 4.7, 0.94, { cast: false }),
    sph(0.46, glow('#a5ebff', '#7cc8ff', 0.25, 1.4), 0, 4.7, 0.94),
    sph(0.25, glow('#fff4bd', GOLD, 0.95, 2.8), 0, 7.75, 0),
  );
  for (let i = -2; i <= 2; i++) {
    g.add(cbox(0.26, 0.26, 0.09, '#ffefac', i * 0.73, 3.25, 0.58, { rz: Math.PI / 4, r: 0.03 }));
  }
  return g;
}

// —— 海上浮岛群：主岛翠绿草坪 + 三座独立不重叠扩建分岛 + 跨海拱桥 ——
export function parkIsland(quality = 'mid') {
  const g = group();
  // 1. 分层不透明海面（严格高程差：[-1.25,-0.95] -> [-0.95,-0.83] -> [-0.83,-0.75]，消除透明水面排序闪频）
  g.add(
    cyl(260, 260, 0.3, '#3da5d9', 0, -1.25, 0, { seg: 64, cast: false, receive: false }),
    cyl(230, 230, 0.12, '#58bfe0', 0, -0.95, 0, { seg: 64, cast: false, receive: false }),
    cyl(33.0, 34.5, 0.08, '#8ce2f5', 0, -0.83, -2, { seg: 64, cast: false, receive: false }),
  );
  const foams = [];
  for (const [r, x, z] of [[28.2, 0, -2], [30.2, 0, -2], [10.4, 0, -39], [9.6, -26, -26], [9.6, 26, -26], [5.5, 34, -2], [5.5, -34, -2]]) {
    const f = torus(r, 0.12, mat('#ffffff', { opacity: 0.55 }), x, -0.72, z, { rx: Math.PI / 2, cast: false });
    g.add(f);
    foams.push({ m: f, r });
  }

  // 2. 主浮岛：外圈金沙浅滩 [-0.75,-0.30] → 奶油岩壁 [-0.50,0.14] → 白石缘 [0.14,0.17] → 翠绿草坪 [0.17,0.195]
  g.add(
    cyl(28.0, 29.8, 0.45, '#f5deb8', 0, -0.75, -2, { seg: 64, cast: false }),
    cyl(26.2, 27.4, 0.64, '#f6e4cf', 0, -0.5, -2, { seg: 64 }),
    cyl(25.85, 26.05, 0.03, '#ffffff', 0, 0.14, -2, { seg: 64, cast: false }),
    cyl(25.5, 25.65, 0.025, islandLawn(quality), 0, 0.17, -2, { seg: 64, cast: false }),
  );

  // 3. 三座扩建分岛与跨海拱桥（与主岛保持 >35.3m 中心距，彻底消除主副岛相交穿模且正面视野无遮挡）
  const makeSubIsland = (x, z, r, topColor) => {
    const sub = group(x, 0, z);
    sub.add(
      cyl(r + 1.4, r + 2.2, 0.45, '#f5deb8', 0, -0.75, 0, { seg: 48, cast: false }),
      cyl(r + 0.3, r + 0.9, 0.64, '#f6e4cf', 0, -0.5, 0, { seg: 48 }),
      cyl(r + 0.05, r + 0.18, 0.03, '#ffffff', 0, 0.14, 0, { seg: 48, cast: false }),
      cyl(r - 0.15, r - 0.05, 0.025, '#8ed48e', 0, 0.17, 0, { seg: 48, cast: false }),
      cyl(r - 1.2, r - 1.1, 0.01, topColor, 0, 0.195, 0, { seg: 48, cast: false }),
    );
    return sub;
  };
  const zone2Isl = makeSubIsland(0, -39, 8.2, '#e6faf5');
  const zone3Isl = makeSubIsland(-26, -26, 7.6, '#ebe8ff');
  const zone4Isl = makeSubIsland(26, -26, 7.6, '#fff0e6');
  // 跨海连接桥：北桥、西桥、东桥（桥板底面 0.205 高于草坪 0.195，步进 1.2m 避免桥板互穿）
  const makeBridge = (x0, z0, x1, z1, accent) => {
    const br = group(), len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
    for (let d = 0; d <= len; d += 1.2) {
      const px = x0 + Math.sin(ry) * d, pz = z0 + Math.cos(ry) * d;
      br.add(
        box(3.0, 0.12, 0.95, '#fff6e6', px, 0.205, pz, { r: 0.04, ry }),
        cbox(0.12, 0.68, 0.12, '#ffffff', px + Math.cos(ry) * 1.4, 0.56, pz - Math.sin(ry) * 1.4, { r: 0.02 }),
        cbox(0.12, 0.68, 0.12, '#ffffff', px - Math.cos(ry) * 1.4, 0.56, pz + Math.sin(ry) * 1.4, { r: 0.02 }),
      );
    }
    br.add(torus(1.55, 0.08, glow('#fff4bd', accent, 0.75, 2.0), (x0 + x1) / 2, 0.34, (z0 + z1) / 2, { ry, cast: false }));
    return br;
  };
  zone2Isl.add(makeBridge(0, 11.4, 0, 8.2, '#48d1cc'));
  zone3Isl.add(makeBridge(7.8, 7.2, 5.4, 5.0, '#7cc8ff'));
  zone4Isl.add(makeBridge(-7.8, 7.2, -5.4, 5.0, '#ffb86b'));
  g.add(zone2Isl, zone3Isl, zone4Isl);

  // 4. 环岛水手白木护栏与发光灯柱（留出北侧迎宾栈桥、南侧天鹅湖桥、东西扩建桥与渡口）
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, px = Math.cos(a) * 25.2, pz = -2 + Math.sin(a) * 25.2;
    if ((Math.abs(px) < 4.2 && Math.abs(pz + 2) > 19) || (px < -12 && pz > 12) || (Math.abs(px) > 13 && pz < -18) || (Math.abs(px) > 23.5 && Math.abs(pz + 2) < 5.5)) continue;
    g.add(
      cyl(0.11, 0.13, 0.92, '#ffffff', px, 0.2, pz, { seg: 8 }),
      sph(0.14, i % 3 === 0 ? glow('#fff4bd', GOLD, 0.65, 2.0) : GOLD, px, 1.18, pz),
    );
  }

  // 5. 北侧彩虹迎宾长栈桥 + 西南角「海鸥号」观光渡轮码头
  for (let i = 0; i < 12; i++) {
    const z = 23.8 + i * 1.6;
    g.add(
      box(3.4, 0.14, 1.38, RAINBOW[i % 6], 0, 0.2, z, { r: 0.05 }),
      cbox(0.12, 0.75, 0.12, '#ffffff', -1.65, 0.56, z, { r: 0.03 }),
      cbox(0.12, 0.75, 0.12, '#ffffff', 1.65, 0.56, z, { r: 0.03 }),
    );
    if (i % 3 === 0) {
      g.add(
        cyl(0.14, 0.16, 1.5, '#ffffff', -1.6, -1.3, z, { seg: 8 }),
        cyl(0.14, 0.16, 1.5, '#ffffff', 1.6, -1.3, z, { seg: 8 }),
      );
    }
  }
  const dock = group(-18.5, 0, 18.5);
  dock.rotation.y = -Math.PI / 4;
  for (let i = 0; i < 6; i++) dock.add(box(2.8, 0.12, 1.02, i % 2 ? WOOD : '#deb587', 0, 0.2, i * 1.18, { r: 0.04 }));
  for (const s of [-1.25, 1.25]) {
    dock.add(
      cyl(0.14, 0.16, 1.65, DARK_WOOD, s, -0.8, 5.8, { seg: 8 }),
      cyl(0.18, 0.18, 0.12, GOLD, s, 0.85, 5.8, { seg: 8 }),
      torus(0.28, 0.07, '#ff7f7f', s, 0.55, 3.2, { ry: Math.PI / 2, cast: false }),
    );
  }
  const dockSign = sign('⛴️ 海鸥号渡口', '#ffffff', '#7cc8ff');
  dockSign.scale.setScalar(0.65);
  dockSign.position.set(1.5, 1.8, 2.2);
  dock.add(dockSign);
  g.add(dock);

  // 6. 中央星梦罗盘广场、环广场碧波水道与童话城堡拱廊（严格递增高程：0.195 -> 0.215 -> 0.235 -> 0.25）
  const fountain = plazaFountain(quality);
  g.add(
    cyl(7.0, 7.0, 0.02, '#66d9ef', 0, 0.195, -2, { seg: 48, cast: false }),
    torus(7.08, 0.09, '#ffffff', 0, 0.22, -2, { rx: Math.PI / 2, cast: false }),
    cyl(5.4, 5.5, 0.02, '#fff6d6', 0, 0.215, -2, { seg: 48, cast: false }),
    cyl(4.4, 4.5, 0.015, plazaTiles(quality), 0, 0.235, -2, { seg: 48, cast: false }),
    fountain, fairyCastleLandmark(),
  );
  // 中心广场四向汉白玉小拱桥与路标指示牌
  for (const [bx, bz, ry] of [[0, 4.2, 0], [0, -8.2, 0], [-6.2, -2, Math.PI / 2], [6.2, -2, Math.PI / 2]]) {
    g.add(box(2.4, 0.1, 1.8, '#fff6e6', bx, 0.25, bz, { r: 0.04, ry, cast: false }));
  }
  const dirPost = group(-2.8, 0.2, 5.6);
  dirPost.add(
    cyl(0.09, 0.11, 2.3, DARK_WOOD, 0, 0, 0, { seg: 8 }),
    sph(0.14, GOLD, 0, 2.38, 0),
    cbox(1.45, 0.3, 0.08, '#ff8fa3', -0.5, 1.95, 0.05, { r: 0.04 }),
    cbox(1.45, 0.3, 0.08, '#7cc8ff', 0.5, 1.55, -0.05, { r: 0.04 }),
  );
  g.add(dirPost);

  // 7. 外圈绿篱花坛、梦幻棉花糖树、入口星门与暖光灯柱（全部布置在岛屿外环，不与商铺和步道冲突）
  const bed = (x, z, c) => {
    g.add(
      cyl(1.25, 1.35, 0.36, '#fff6e6', x, 0.2, z, { seg: 18 }),
      torus(1.28, 0.05, GOLD, x, 0.56, z, { rx: Math.PI / 2, cast: false }),
      cyl(1.12, 1.12, 0.1, '#6ec468', x, 0.56, z, { seg: 18, cast: false }),
    );
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, r = i === 6 ? 0 : 0.62;
      g.add(sph(0.22, c[i % c.length], x + Math.cos(a) * r, 0.78, z + Math.sin(a) * r));
    }
  };
  bed(-8.5, 20.5, ['#ff8fa3', '#fff4f0', '#ffe07a']);
  bed(8.5, 20.5, ['#ffe07a', '#ffb86b', '#ffffff']);
  bed(-21.5, 7.5, ['#ff8fa3', '#ffe07a', '#8fe3a8']);
  bed(21.5, 7.5, ['#b9a2ff', '#ff8fa3', '#ffe07a']);
  bed(-21.5, -13.5, ['#b9a2ff', '#ffffff', '#7cc8ff']);
  bed(21.5, -13.5, ['#7cc8ff', '#ffffff', '#ff9fbf']);

  const tree = (x, z, c1 = '#ffc2d6', c2 = '#ffd6e4') => g.add(
    cyl(0.46, 0.56, 0.22, '#fff6e6', x, 0.2, z, { seg: 10 }),
    cyl(0.18, 0.25, 1.65, '#a8784a', x, 0.42, z, { seg: 8 }),
    sph(1.15, c1, x, 2.48, z),
    sph(0.84, c2, x + 0.52, 2.86, z + 0.26),
    sph(0.74, '#fff4f8', x - 0.46, 2.72, z - 0.24),
  );
  for (const [x, z, c1, c2] of [
    [-14, 19, '#ffe0a3', '#fff2cc'], [14, 19, '#ffc2d6', '#ffd6e4'],
    [-23, 1.5, '#ffc2d6', '#ffd6e4'], [23, 1.5, '#bfe8ff', '#dff4ff'],
    [-22.5, -7.5, '#d8c9ff', '#efe8ff'], [22.5, -7.5, '#ffc2d6', '#ffd6e4'],
    [-12.5, -22.5, '#8ed99b', '#b8efb8'], [12.5, -22.5, '#8ed99b', '#b8efb8'],
    [-6.8, -42.5, '#ffc2d6', '#ffd6e4'], [6.8, -42.5, '#bfe8ff', '#dff4ff'],
    [-32.2, -22.5, '#d8c9ff', '#efe8ff'], [32.2, -22.5, '#ffe0a3', '#fff2cc'],
  ]) tree(x, z, c1, c2);

  // 入口彩虹星门
  const gate = group(0, 0, 22);
  for (let i = 0; i < 6; i++) gate.add(torus(3.6 - i * 0.18, 0.08, RAINBOW[i], 0, 0.2, 0, { cast: false }));
  for (const s of [-1, 1]) {
    gate.add(
      cyl(0.55, 0.65, 0.45, GOLD, s * 3.55, 0.2, 0, { seg: 12 }),
      cbox(0.52, 3.2, 0.52, '#ffffff', s * 3.55, 2.02, 0, { r: 0.14 }),
      sph(0.44, glow('#fff4bd', GOLD, 0.75, 2.4), s * 3.55, 3.85, 0),
    );
    for (let k = 0; k < 3; k++) {
      gate.add(sph(0.24, glow(RAINBOW[(k + (s > 0 ? 2 : 0)) % 6], RAINBOW[(k + (s > 0 ? 2 : 0)) % 6], 0.5, 1.8), s * (3.9 + k * 0.22), 4.4 + k * 0.38, (k - 1) * 0.2));
    }
  }
  const title = sign('✨ 星梦海湾游乐园 ✨', '#ffffff', '#ff7fa8');
  title.position.set(0, 4.2, 0.26);
  gate.add(title);
  g.add(gate);

  for (const [x, z] of [[-5.2, 21.5], [5.2, 21.5], [-5.2, 5.2], [5.2, 5.2], [-17.5, -3.5], [17.5, -3.5], [-5.5, -22.5], [5.5, -22.5], [-4.2, -32.5], [4.2, -32.5]]) {
    g.add(
      cyl(0.22, 0.28, 0.25, GOLD, x, 0.2, z, { seg: 10 }),
      cyl(0.08, 0.09, 2.8, '#ffffff', x, 0.45, z, { seg: 8 }),
      sph(0.32, glow('#fff6c8', '#ffd25a', 0.65, 2.6), x, 3.4, z),
    );
  }

  // 8. 远景暖暖小镇南岸海岸线剪影与高空飘动云朵
  const skyClouds = [];
  const cloudSpots = [[-65, 28, -55, 1.5], [58, 32, -48, 1.8], [-82, 26, 24, 1.4], [85, 30, 18, 1.6], [0, 35, -85, 2.0], [-42, 29, 72, 1.5], [46, 27, 68, 1.6]];
  for (const [cx, cy, cz, sc] of cloudSpots) {
    const cl = group(cx, cy, cz);
    cl.add(
      sph(2.2 * sc, '#ffffff', 0, 0, 0, { cast: false }),
      sph(1.6 * sc, '#fff8fb', -1.8 * sc, -0.2 * sc, 0.3 * sc, { cast: false }),
      sph(1.7 * sc, '#fff8fb', 1.8 * sc, -0.15 * sc, -0.2 * sc, { cast: false }),
    );
    cl.children.forEach((c) => { c.scale.y = 0.58; });
    g.add(cl);
    skyClouds.push({ g: cl, baseX: cx, sp: 0.4 + (sc % 0.5) });
  }
  const coast = group(0, -0.6, 102);
  coast.add(
    cbox(130, 1.8, 16, '#f5deb8', 0, 0, 0, { r: 0.6, cast: false }),
    cbox(126, 2.6, 12, '#98d894', 0, 1.2, 2, { r: 0.6, cast: false }),
  );
  for (const [hx, hc, rc] of [[-28, '#fff6e6', '#ff8fa3'], [-12, '#ffe9f0', '#7cc8ff'], [8, '#fff6e6', '#ffb86b'], [26, '#eef8ff', '#b9a2ff']]) {
    coast.add(
      cbox(5.2, 4.2, 4.2, hc, hx, 3.8, 2, { r: 0.2, cast: false }),
      cyl(0, 4.0, 2.6, rc, hx, 5.9, 2, { seg: 4, ry: Math.PI / 4, cast: false }),
      cbox(1.1, 1.1, 0.1, glow('#fff4bd', GOLD, 0.7, 2.2), hx, 3.8, -0.12, { cast: false }),
    );
  }
  g.add(coast);

  g.userData.zones = { 2: zone2Isl, 3: zone3Isl, 4: zone4Isl };
  g.userData.tickWater = (t) => {
    fountain.userData.tick?.(t);
    foams.forEach((f, i) => {
      const s = 1 + Math.sin(t * 1.8 + i * 1.3) * 0.018;
      f.m.scale.set(s, s, 1);
    });
    skyClouds.forEach((c, i) => {
      c.g.position.x = c.baseX + Math.sin(t * 0.12 + i) * 6;
    });
  };
  // 每朵云的白色主体和粉白边缘共用一份顶点色网格，独立保留七个漂移挂点。
  for (const c of skyClouds) mergeStatic(c.g, [], { bakeColors: true });
  mergeStatic(g, [...foams.map((f) => f.m), ...skyClouds.map((c) => c.g)], { bakeColors: true });
  return g;
}

// —— 小镇南岸：彩虹栈桥入口与海上远景 ——
export function rainbowPier() {
  const g = group();
  for (let i = 0; i < 8; i++) {
    g.add(
      box(2.6, 0.15, 0.88, RAINBOW[i % 6], 0, -0.08, i * 0.9, { r: 0.04 }),
      cbox(0.1, 0.65, 0.1, '#ffffff', -1.25, 0.25, i * 0.9, { r: 0.02 }),
      cbox(0.1, 0.65, 0.1, '#ffffff', 1.25, 0.25, i * 0.9, { r: 0.02 }),
    );
  }
  for (const z of [0.6, 3.3, 6.0]) for (const x of [-1.2, 1.2]) g.add(cyl(0.13, 0.14, 1.9, '#ffffff', x, -1.0, z, { seg: 8 }));
  const gate = group(0, 0, 0.4);
  for (let i = 0; i < 6; i++) gate.add(torus(1.8 - i * 0.12, 0.075, RAINBOW[i], 0, 0, 0, { cast: false }));
  for (const s of [-1, 1]) gate.add(cbox(0.32, 1.95, 0.32, '#ffffff', s * 1.8, 0.95, 0, { r: 0.08 }), sph(0.25, GOLD, s * 1.8, 2.05, 0));
  const title = sign('✨ 星梦海湾游乐园', '#ffffff', '#ff8fa3');
  title.scale.setScalar(0.7);
  title.position.set(0, 2.2, -0.15);
  title.rotation.y = Math.PI;
  gate.add(title);
  g.add(gate);
  mergeStatic(g, [], { bakeColors: true });
  return g;
}
export function parkBackdrop() {
  const g = group(), bulbs = glow('#fff4c4', '#ffcc68', .09, 1.6);
  const cube = new THREE.BoxGeometry();
  const disc = (rt, rb, height, color, x, y, z, seg, rx = 0) =>
    cyl(rt, rb, height, color, x, y, z, { seg, rx, distant: true });
  function beam(w, h, d, color, x, y, z, angle = 0) {
    const mesh = new THREE.Mesh(cube, color.isMaterial ? color : mat(color));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.rotation.z = angle;
    return mesh;
  }
  g.add(
    disc(15, 16.5, 1.04, '#eecba7', 0, -.84, 0, 32),
    disc(13.2, 14.8, .54, '#87c998', 0, .19, 0, 32),
    disc(16.9, 17.1, .19, '#dbfff4', 0, -.86, 0, 32),
  );
  const wheel = group(0, 7.2, -4);
  wheel.add(torus(5, .125, bulbs, 0, 0, -.3, { distant: true }), torus(5, .14, '#c85471', 0, 0, .3, { distant: true }),
    torus(2.75, .09, GOLD, 0, 0, -.3, { distant: true }), disc(.5, .5, 1.1, bulbs, 0, -.55, 0, 10, Math.PI / 2));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, x = Math.cos(a) * 5, y = Math.sin(a) * 5;
    wheel.add(
      beam(.12, 5, .12, CREAM, x * .5, y * .5, 0, a - Math.PI / 2),
      disc(.55, .55, .91, RAINBOW[i % 6], x, y - .455, 0, 8, Math.PI / 2),
      beam(.55, .48, .14, bulbs, x, y, -.44),
    );
  }
  for (const sign of [-1, 1]) {
    g.add(beam(.39, 6.95, .42, '#f8eae4', sign * 1.5, 3.88, -4, sign * .4));
  }
  g.add(wheel);
  const tent = group(-7, .68, 1);
  tent.add(disc(2.25, 2.28, 2.3, '#fff0db', 0, 0, 0, 12),
    disc(.13, 2.78, 2.05, '#e76a89', 0, 2.32, 0, 12),
    disc(2.72, 2.72, .28, bulbs, 0, 2.08, 0, 12),
    disc(.08, .08, 1.2, GOLD, 0, 4.24, 0, 6),
    beam(1.12, .55, .12, '#fb846d', .52, 5.19, 0));
  for (let i = 0; i < 12; i += 2) {
    const a = i * Math.PI / 6;
    tent.add(disc(.43, .43, 2.14, '#f98fa3', Math.sin(a) * 2, 0, Math.cos(a) * 2, 6));
  }
  const ship = group(6.7, .68, .24);
  for (const side of [-1, 1]) ship.add(
    beam(.32, 5.2, .32, '#89584e', side * 1.04, 2.34, .7, side * .4),
    beam(.16, 3.6, .16, GOLD, side * .88, 3.18, -.54, side * .52),
    beam(.68, .73, 1.42, '#cf7655', side * 2.2, 1.68, 0, side * .56),
  );
  ship.add(beam(4.7, .94, 1.42, '#b46049', 0, 1.3, 0),
    beam(4.45, .22, 1.49, bulbs, 0, 1.58, 0),
    disc(.58, .58, .3, GOLD, 0, 4.58, -.75, 8, Math.PI / 2));
  g.add(tent, ship);
  for (const [x,z,h] of [[-11,-2,3.3], [-10,-4,2.5], [-4,-7,2], [3.7,-7,2.45], [10,-4,3.4], [11,-1.5,2.4]]) {
    g.add(disc(.73, 1.37, h * .55, '#438c7b', x, .5, z, 8),
      disc(.1, 1.28, h * .7, '#80c979', x, .5 + h * .46, z, 8));
  }
  // 远岛不进本岛阴影贴图。统一投影属性使整座静景和整个转轮各只需两批。
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = false; });
  mergeStatic(wheel, [], { bakeColors: true });
  mergeStatic(g, [wheel], { bakeColors: true });
  cube.dispose();
  const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  // town.ticks 的首参为绝对秒。逐帧累加会让摩天轮越转越快。
  g.userData.tick = time => { if (!quiet?.matches) wheel.rotation.z = time * .12; };
  return g;
}

export const parkVec = (x, y, z) => new THREE.Vector3(x, y, z);
