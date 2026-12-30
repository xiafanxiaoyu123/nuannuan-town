// 小镇里的互动小物件：扭蛋机、八音盒、弹弹蘑菇、幸运签筒、漂流瓶。
// 都是顺路玩一下的小东西：有反馈、有一点点小奖励，每天的次数记在 S.live.fun。
import { THREE, cbox, box, cyl, sph, group, mat, glow, textPlane, disposeSceneResources, mergeRigidParts } from '../core/kit.js';
import { Momo } from '../models/character.js';
import { app } from '../core/app.js';
import { isMobileDevice } from '../core/orient.js';
import { S, bus, save, flushSave, addCoins, spend, stat } from '../core/state.js';
import { CROPS, DECO } from '../data.js';
import { completedShifts } from '../shared/shift-progress.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, rand, squashPulse } from '../core/util.js';
import { seedIco, decorIcon, coinIco } from '../core/icons.js';
import { gameDayNo } from '../core/gametime.js';
import { gameDate } from '../shared/calendar.js';
import { ensureDailyFun, hasDailyMomoPet, markMomoPet, drawDailyFortune, dailyFunKey } from '../shared/momo-fortune.js';
import { recordLifeEvent, completeStarWish } from '../core/life-discoveries-actions.js';
import { getLifeDiscoveries } from '../shared/life-discoveries.js';
import { gameClockHour } from '../shared/life-session.js';
import { installTownFun } from '../world/town/fun.js';
import { SHROOM_ROUTES, SHROOM_SEASON_NAMES, jumpCardIds } from '../shared/shroom-routes.js';

function today() {
  const { fun, changed } = ensureDailyFun(S);
  if (changed) save();
  return fun;
}
function usedToday() {
  const fun = S?.live?.fun;
  return fun && fun.day === dailyFunKey(S) && fun.used ? fun.used : {};
}
const ns = { cast: false, receive: false };
export const CAPSULE_PRICE = 30, CAPSULE_MAX = 5;

// ————— 模型 —————
function capsuleMachine() {
  const g = group();
  g.add(box(0.9, 0.9, 0.8, '#ff8fb1', 0, 0, 0, { r: 0.12 }));
  g.add(cbox(0.96, 0.12, 0.86, '#ffffff', 0, 0.86, 0, { r: 0.05 }));
  g.add(cbox(0.84, 0.86, 0.74, mat('#dff3ff', { rough: 0.1, opacity: 0.45 }), 0, 0.96, 0, { r: 0.2, cast: false }));
  const balls = [];
  const cols = ['#ffd76a', '#7fc4f5', '#9fe0c5', '#c9b6f2', '#ff9fbd', '#ffffff'];
  for (let i = 0; i < 9; i++) {
    const b = sph(0.13, cols[i % cols.length], rand(-0.24, 0.24), 1.12 + rand(0, 0.45), rand(-0.2, 0.2), ns);
    b.userData = { y: b.position.y, ph: rand(6) };
    g.add(b); balls.push(b);
  }
  g.add(cbox(0.96, 0.14, 0.86, '#ffffff', 0, 1.8, 0, { r: 0.06 }));
  g.add(cbox(0.5, 0.2, 0.5, '#ff8fb1', 0, 1.92, 0, { r: 0.09 }));
  const knob = group(0.2, 0.5, 0.42);
  knob.add(cyl(0.13, 0.13, 0.08, '#ffffff', 0, 0, 0, { seg: 14, rx: Math.PI / 2 }));
  knob.add(cbox(0.24, 0.06, 0.06, '#ffd76a', 0, 0.04, 0.05, { r: 0.02 }));
  g.add(knob);
  g.add(cbox(0.3, 0.22, 0.06, '#5b4252', -0.2, 0.18, 0.41, { r: 0.04 }));
  const t = textPlane('扭蛋', { color: '#ffffff', height: 0.2, size: 48 });
  t.position.set(-0.18, 0.62, 0.41);
  g.add(t);
  g.userData.dyn = [...balls, knob];
  g.userData.shake = 0;
  g.userData.tick = (time) => {
    const k = g.userData.shake;
    for (const b of balls) b.position.y = b.userData.y + Math.abs(Math.sin(time * (2 + k * 14) + b.userData.ph)) * (0.03 + k * 0.22);
    knob.rotation.z = k > 0 ? time * 14 : 0;
    g.userData.shake = Math.max(0, k - 0.02);
  };
  mergeRigidParts(g, { bakeColors: true });
  return g;
}
function musicBox() {
  const g = group();
  g.add(box(1.0, 0.5, 0.8, '#fff6ea', 0, 0, 0, { r: 0.08 }));
  g.add(cbox(1.06, 0.08, 0.86, '#c9b6f2', 0, 0.5, 0, { r: 0.03 }));
  for (const [x, z] of [[-0.44, 0.34], [0.44, 0.34], [-0.44, -0.34], [0.44, -0.34]]) g.add(cbox(0.1, 0.1, 0.1, '#ffd76a', x, -0.02, z, { r: 0.03 }));
  const lid = group(0, 0.58, -0.4);
  lid.add(cbox(1.06, 0.07, 0.86, '#c9b6f2', 0, 0, 0.43, { r: 0.03 }));
  lid.add(cbox(0.6, 0.02, 0.4, glow('#fff3c4', '#ffd76a', 0.2, 1.4), 0, -0.04, 0.43, { r: 0.01, ...ns }));
  g.add(lid);
  const spin = group(0, 0.6, 0);
  spin.add(cyl(0.26, 0.26, 0.05, '#ffffff', 0, 0, 0, { seg: 18 }));
  // 转台上的小小暖暖：粉色双马尾的小人
  spin.add(cbox(0.2, 0.22, 0.16, '#ffc2d6', 0, 0.05, 0, { r: 0.07 }));
  spin.add(cbox(0.2, 0.18, 0.18, '#ffe6d8', 0, 0.26, 0, { r: 0.06 }));
  spin.add(cbox(0.24, 0.1, 0.2, '#f48fb1', 0, 0.38, -0.01, { r: 0.04 }));
  for (const sx of [-1, 1]) spin.add(cbox(0.08, 0.2, 0.08, '#f48fb1', sx * 0.16, 0.26, -0.04, { r: 0.03 }));
  g.add(spin);
  const crank = group(0.56, 0.26, 0);
  crank.add(cbox(0.14, 0.05, 0.05, '#ffd76a', 0.04, 0, 0, { r: 0.02 }));
  crank.add(cbox(0.05, 0.16, 0.05, '#ffd76a', 0.1, 0.06, 0, { r: 0.02 }));
  crank.add(cbox(0.1, 0.1, 0.1, '#ff8fb1', 0.1, 0.16, 0, { r: 0.04 }));
  g.add(crank);
  g.userData.dyn = [lid, spin, crank];
  g.userData.play = 0;
  g.userData.tick = (time, dt = 0.016) => {
    const on = g.userData.play > 0;
    g.userData.play = Math.max(0, g.userData.play - dt);
    lid.rotation.x += ((on ? -1.15 : 0) - lid.rotation.x) * Math.min(1, dt * 6);
    spin.visible = lid.rotation.x < -0.2;
    if (on) { spin.rotation.y += dt * 3; crank.rotation.x += dt * 8; }
  };
  mergeRigidParts(g, { bakeColors: true });
  return g;
}
function bounceShroom() {
  const g = group();
  g.add(cyl(0.34, 0.42, 0.8, '#fff6ea', 0, 0, 0, { seg: 14 }));
  const cap = group(0, 0.74, 0);
  cap.add(cyl(0.78, 0.84, 0.16, '#ff7f9f', 0, 0, 0, { seg: 18 }));
  cap.add(cyl(0.56, 0.78, 0.26, '#ff7f9f', 0, 0.16, 0, { seg: 18 }));
  cap.add(cyl(0.26, 0.56, 0.2, '#ff7f9f', 0, 0.42, 0, { seg: 18 }));
  cap.add(cyl(0.7, 0.7, 0.05, '#fff6ea', 0, -0.03, 0, { seg: 18 }));
  for (const [x, z, r] of [[0.34, 0.34, 0.13], [-0.46, 0.14, 0.15], [0.1, -0.5, 0.12], [-0.1, 0.5, 0.1], [0.52, -0.2, 0.11], [-0.34, -0.4, 0.11]]) cap.add(cbox(r * 1.6, 0.1, r * 1.6, '#ffffff', x, 0.3 - Math.hypot(x, z) * 0.12, z, { r: 0.045, ...ns }));
  cap.add(cbox(0.2, 0.08, 0.2, '#ffffff', 0, 0.6, 0, { r: 0.04, ...ns }));
  g.add(cap);
  for (const sx of [-1, 1]) { g.add(cbox(0.08, 0.1, 0.03, '#5b4252', sx * 0.13, 0.46, 0.38, { r: 0.025, ...ns })); g.add(cbox(0.1, 0.05, 0.02, '#ffb3cb', sx * 0.25, 0.36, 0.38, { r: 0.02, ...ns })); }
  g.userData.dyn = [cap];
  g.userData.sq = 0;
  g.userData.tick = (time, dt = 0.016) => {
    const k = g.userData.sq;
    cap.scale.set(1 + k * 0.25, 1 - k * 0.45, 1 + k * 0.25);
    g.userData.sq = Math.max(0, k - dt * 3.2);
  };
  mergeRigidParts(g, { bakeColors: true });
  return g;
}
function fortuneTube() {
  const g = group();
  const RED = '#e2483f', RED_D = '#b93229', GOLD = '#ffd76a', INK = '#3a2f33';
  // 石台基：两层
  g.add(cbox(2.5, 0.14, 1.5, '#e4dcd2', 0, 0, 0, { r: 0.04 }));
  g.add(cbox(2.2, 0.12, 1.2, '#f1e9df', 0, 0.14, 0, { r: 0.04 }));
  // 供桌：木桌 + 红色桌布 + 金边
  g.add(box(1.0, 0.56, 0.56, '#b3855f', 0, 0.26, 0.1, { r: 0.05 }));
  g.add(cbox(1.1, 0.07, 0.66, RED, 0, 0.82, 0.1, { r: 0.03 }));
  g.add(cbox(1.1, 0.2, 0.03, RED, 0, 0.64, 0.43, { r: 0.012 }));
  g.add(cbox(1.1, 0.035, 0.035, GOLD, 0, 0.62, 0.435, { r: 0.012 }));
  g.add(cbox(0.2, 0.2, 0.02, GOLD, 0, 0.7, 0.447, { r: 0.02, rz: Math.PI / 4 }));
  // 签筒：六角红筒、两道金箍，插着长短不一的竹签
  const tube = group(-0.02, 0.89, 0.1);
  tube.add(cyl(0.2, 0.17, 0.5, RED, 0, 0, 0, { seg: 6 }));
  tube.add(cyl(0.215, 0.215, 0.05, GOLD, 0, 0.43, 0, { seg: 6 }));
  tube.add(cyl(0.2, 0.2, 0.05, GOLD, 0, 0.05, 0, { seg: 6 }));
  tube.add(cbox(0.14, 0.2, 0.02, '#fff6dc', 0, 0.16, 0.175, { r: 0.01, ...ns }));
  for (const [x, z, hgt, rz] of [[-0.07, 0.02, 0.32, 0.14], [0.07, -0.04, 0.38, -0.12], [0, 0.07, 0.28, 0.03], [0.03, -0.08, 0.34, -0.22], [-0.04, -0.03, 0.4, 0.06]]) { tube.add(cbox(0.035, hgt, 0.035, '#f3d9a0', x, 0.42, z, { r: 0.01, rz })); tube.add(cbox(0.04, 0.05, 0.04, RED, x + Math.sin(-rz) * hgt, 0.42 + hgt * 0.96, z, { r: 0.01, rz })); }
  g.add(tube);
  // 桌上的小香炉和一碟果子
  g.add(cyl(0.1, 0.07, 0.1, '#8a8f9c', 0.36, 0.89, 0.18, { seg: 10 }));
  for (const x of [0.33, 0.39]) g.add(cbox(0.012, 0.2, 0.012, '#c98a3c', x, 0.97, 0.18, ns));
  g.add(cyl(0.12, 0.09, 0.04, '#ffffff', -0.36, 0.89, 0.2, { seg: 12 }));
  for (const [x, z] of [[-0.39, 0.2], [-0.33, 0.2], [-0.36, 0.16]]) g.add(cbox(0.07, 0.07, 0.07, '#ffb347', x, 0.93, z, { r: 0.03 }));
  // 鸟居：圆柱、柱础、贯、岛木和两端上翘的笠木，中间挂匾
  for (const sx of [-1, 1]) {
    g.add(cyl(0.16, 0.19, 0.2, INK, sx * 0.98, 0.26, -0.3, { seg: 12 }));
    const post = cyl(0.095, 0.11, 2.3, RED, sx * 0.98, 0.44, -0.3, { seg: 12 });
    post.rotation.z = sx * 0.035;
    g.add(post);
    g.add(cbox(0.2, 0.14, 0.2, RED_D, sx * 0.9, 2.02, -0.3, { r: 0.03 }));
    // 笠木的翘角
    g.add(cbox(0.42, 0.12, 0.26, INK, sx * 1.22, 2.74, -0.3, { r: 0.04, rz: sx * 0.3 }));
    g.add(cbox(0.4, 0.11, 0.2, RED, sx * 1.18, 2.6, -0.3, { r: 0.04, rz: sx * 0.24 }));
  }
  g.add(cbox(2.3, 0.13, 0.16, RED, 0, 2.02, -0.3, { r: 0.04 }));
  g.add(cbox(2.2, 0.14, 0.2, RED, 0, 2.52, -0.3, { r: 0.04 }));
  g.add(cbox(2.34, 0.12, 0.26, INK, 0, 2.66, -0.3, { r: 0.04 }));
  g.add(cbox(0.1, 0.36, 0.1, RED, 0, 2.16, -0.3, { r: 0.02 }));
  g.add(cbox(0.52, 0.34, 0.05, GOLD, 0, 2.2, -0.21, { r: 0.03 }));
  g.add(cbox(0.44, 0.26, 0.05, INK, 0, 2.2, -0.2, { r: 0.02 }));
  const tx = textPlane('签', { color: '#ffd76a', height: 0.2, size: 64 });
  tx.position.set(0, 2.2, -0.17);
  g.add(tx);
  // 注连绳：两柱之间垂下来的一道绳，挂着白色纸垂和各色的签
  const slips = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12, x = -0.86 + u * 1.72, y = 1.9 - Math.sin(u * Math.PI) * 0.2;
    g.add(cbox(0.17, 0.075, 0.075, i % 2 ? '#e9d7a6' : '#d9c48c', x, y, -0.3, { r: 0.03, rz: -Math.cos(u * Math.PI) * 0.35 }));
    if (i % 3 === 1) { const z = group(x, y - 0.02, -0.3); z.add(cbox(0.1, 0.12, 0.02, '#ffffff', 0, -0.08, 0, ns)); z.add(cbox(0.1, 0.12, 0.02, '#ffffff', 0.04, -0.2, 0, ns)); z.add(cbox(0.1, 0.12, 0.02, '#ffffff', 0, -0.32, 0, ns)); z.userData.ph = i; g.add(z); slips.push(z); }
    if (i % 3 === 2 || i === 6) { const sl = group(x, y - 0.03, -0.3); sl.add(cbox(0.012, 0.12, 0.012, '#c9a36a', 0, -0.06, 0, ns)); sl.add(cbox(0.11, 0.3, 0.02, ['#ffe9a8', '#ffc2d6', '#cfe6fb', '#ffffff'][i % 4], 0, -0.27, 0, { r: 0.01, ...ns })); sl.userData.ph = i * 1.7; g.add(sl); slips.push(sl); }
  }
  // 两边：一盏纸灯笼，一面系满签纸的小架子
  for (const sx of [-1, 1]) {
    g.add(cbox(0.02, 0.2, 0.02, INK, sx * 0.7, 1.82, -0.24, ns));
    g.add(cyl(0.13, 0.13, 0.24, glow('#ff8f6a', '#ff5a3c', 0.5, 2.2), sx * 0.7, 1.58, -0.24, { seg: 10 }));
    for (const y of [1.58, 1.82]) g.add(cyl(0.09, 0.09, 0.03, INK, sx * 0.7, y - 0.015, -0.24, { seg: 10 }));
  }
  const rack = group(-0.95, 0.26, 0.42);
  for (const x of [-0.24, 0.24]) rack.add(box(0.05, 0.9, 0.05, '#b3855f', x, 0, 0, { r: 0.015 }));
  for (const y of [0.3, 0.55, 0.8]) { rack.add(cbox(0.56, 0.03, 0.03, '#b3855f', 0, y, 0, { r: 0.01 })); for (let i = 0; i < 6; i++) rack.add(cbox(0.05, 0.11, 0.035, (i + y * 10) % 3 < 1 ? '#ffe9a8' : '#ffffff', -0.2 + i * 0.08, y - 0.05, 0.005, { r: 0.012, rz: ((i * 7) % 5 - 2) * 0.12, ...ns })); }
  rack.add(cbox(0.6, 0.05, 0.1, RED, 0, 0.9, 0, { r: 0.02 }));
  rack.rotation.y = 0.5;
  g.add(rack);
  g.userData.dyn = [tube, ...slips];
  g.userData.sh = 0;
  g.userData.tick = (time) => {
    for (const z of slips) z.rotation.z = Math.sin(time * 1.6 + z.userData.ph) * 0.14;
    const k = g.userData.sh;
    tube.rotation.z = k > 0 ? Math.sin(time * 30) * 0.2 * k : 0;
    g.userData.sh = Math.max(0, k - 0.025);
  };
  mergeRigidParts(g, { bakeColors: true });
  return g;
}
function bottle() {
  const g = group();
  const glass = mat('#bfeee0', { rough: 0.12, opacity: 0.7 });
  const b = group(0, 0.12, 0);
  b.add(cyl(0.13, 0.13, 0.34, glass, 0, 0, 0, { seg: 10, cast: false }));
  b.add(cyl(0.06, 0.11, 0.12, glass, 0, 0.34, 0, { seg: 10, cast: false }));
  b.add(cyl(0.065, 0.065, 0.07, '#b3855f', 0, 0.45, 0, { seg: 8 }));
  b.add(cbox(0.1, 0.2, 0.1, '#fff6dc', 0, 0.06, 0, { r: 0.03, ...ns }));
  b.add(cbox(0.105, 0.04, 0.105, '#e8425e', 0, 0.14, 0, { r: 0.01, ...ns }));
  b.rotation.z = 1.1;
  g.add(b);
  g.add(cyl(0.34, 0.4, 0.04, '#fbeed8', 0, 0, 0, { seg: 12, cast: false }));
  const spark = cbox(0.1, 0.1, 0.1, glow('#fff6c9', '#ffe27a', 1, 2), 0.1, 0.6, 0, { r: 0.02, ...ns });
  g.add(spark);
  g.userData.tick = (time) => { b.position.y = 0.14 + Math.sin(time * 2) * 0.03; spark.position.y = 0.62 + Math.sin(time * 3) * 0.08; spark.rotation.set(time, time * 1.3, 0); };
  return g;
}

// ————— 内容 —————
const SHORE = [[-14, 20.4], [20, 20.4], [-28, 20.2], [30, 20.1], [-4, 20.5], [14, 20.5]];
// 八音盒的曲子：C 大调三拍子小摇篮曲，八小节。每小节 [三拍旋律, 和弦根音, 和弦的两个音]；0 = 这一拍延长上一个音
const N = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, C3: 130.81, F3: 174.61, G3: 196, A3: 220, E3: 164.81 };
const LULLABY = [
  [['E5', 'G5', 'C6'], 'C3', ['E4', 'G4']], [['B5', 0, 'G5'], 'E3', ['G4', 'B4']], [['A5', 'C6', 'E6'], 'A3', ['C5', 'E5']], [['D6', 0, 'B5'], 'G3', ['B4', 'D5']],
  [['C6', 'A5', 'F5'], 'F3', ['A4', 'C5']], [['E5', 'G5', 'C6'], 'C3', ['E4', 'G4']], [['D6', 'B5', 'G5'], 'G3', ['B4', 'D5']], [['C6', 0, 0], 'C3', ['G4', 'E5']],
];
const BEAT = 0.34;
function chime(f, t, vol = 0.07, dur = 1.1) {
  audio.tone({ f, t, dur, vol, instrument: 'box' });
}
function playLullaby() {
  const base = audio.now() + 0.45; // 盒盖先打开，再起音
  LULLABY.forEach(([mel, root, chord], bar) => {
    const t0 = base + bar * 3 * BEAT;
    // 开头两小节轻一点，慢慢进来
    const k = bar === 0 ? 0.6 : bar === 1 ? 0.8 : 1;
    mel.forEach((n, i) => { if (n) chime(N[n], t0 + i * BEAT, 0.07 * k, mel[i + 1] === 0 ? 1.8 : 1.1); });
    audio.tone({ f: N[root], t: t0, dur: 1.2, vol: 0.035 * k, instrument: 'bass' });
    chord.forEach((n, i) => chime(N[n], t0 + (i + 1) * BEAT, 0.022 * k, 0.7));
  });
  // 收尾：一串上行的琶音
  ['C5', 'E5', 'G5', 'C6', 'E6'].forEach((n, i) => chime(N[n], base + 8 * 3 * BEAT + i * 0.12, 0.035, 1.6));
  return 0.45 + 8 * 3 * BEAT + 1.4;
}

// ————————————————— 互动小物件的切片扩展（对比报告专项） —————————————————
// 只在这里加「选择 / 记录 / 展示」层：既有经济（+35 应援、签的 +20、扭蛋 30 噗灵与每日次数）一律不变。
// 长期收藏写 S.funBook（顶层扩展字段，save-format 对未知有效字段原样保留），每日状态仍用 S.live.fun.used。

// 真实 DOM 走 replaceChildren；节点级 QA 假 DOM 只有 append，这里逐级兜底，避免面板在假 DOM 里崩。
const paint = (el, ...rows) => {
  if (!el) return el;
  const prevScroll = el.scrollTop || 0;
  const clean = rows.flat().filter((r) => r != null && r !== false);
  if (typeof el.replaceChildren === 'function') { el.replaceChildren(...clean); if (prevScroll) el.scrollTop = prevScroll; return el; }
  if ('innerHTML' in el) el.innerHTML = '';
  else if (Array.isArray(el.children)) el.children.length = 0;
  if (typeof el.appendChild === 'function') { for (const row of clean) el.appendChild(row); }
  else if (typeof el.append === 'function') { for (const row of clean) el.append(row); }
  if (prevScroll) el.scrollTop = prevScroll;
  return el;
};

const hash32 = (text) => {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
};
// 0..1 的确定性小数：同一天、同一池、同一序号永远给同一个结果。
const unitOf = (seed) => (seed % 1000003) / 1000003;

// ——— 摸摸大喵：部位、手法与斗篷专属回应 ———
export const PET_SPOTS = Object.freeze([
  Object.freeze({ id: 'head', name: '脑袋', line: '大喵眯起眼睛，喉咙里咕噜咕噜。' }),
  Object.freeze({ id: 'chin', name: '下巴', line: '大喵把头抬得更高一点，尾巴尖在打圈。' }),
  Object.freeze({ id: 'back', name: '背', line: '大喵把背拱起来，又往你手心里靠了靠。' }),
]);
export const PET_STYLES = Object.freeze([
  Object.freeze({ id: 'sweep', name: '轻扫', line: '手掌轻轻扫过背毛，大喵抖了抖耳朵。' }),
  Object.freeze({ id: 'stay', name: '停留', line: '手掌停在那里没有动，大喵干脆趴下了。' }),
]);
// 斗篷只改反应文案，不改任何数值；款式数据来自 models/momo-cloaks.js。
export const MOMO_CLOAK_REPLIES = Object.freeze({
  classic: '黄斗篷的猫耳跟着晃了晃。',
  festive: '红金流苏扫过你的手腕，痒痒的。',
  coachman: '大喵用马车夫的腔调清了清嗓子。',
  veil: '薄纱兜帽下露出一双亮晶晶的眼睛。',
  plush: '珍珠缝线在灯下闪了一下。',
});
export const PET_BUSY_LINES = Object.freeze({
  cafe: '今天在咖啡屋端盘子忙坏了吧？大喵一直趴在门口等你。',
  flower: '花语小筑的香气还留在袖口，大喵凑过来闻了闻。',
  tailor: '裁缝铺的针脚声停下来了，大喵才敢靠过来。',
  fish: '钓场晒了一整天，大喵的鼻尖也是温的。',
  bakery: '面包房的黄油味还没散，大喵的尾巴摇得飞快。',
  bistro: '料理屋的锅还热着，大喵就等你这一下摸摸。',
});
const SHOP_LABELS = { cafe: '甜心咖啡屋', flower: '花语小筑', tailor: '星梦裁缝铺', fish: '悠然钓场', bakery: '麦香面包房', bistro: '奇妙料理屋' };

export function funBook(state) {
  const root = (state.funBook ||= {});
  const pet = (root.pet ||= {});
  if (!PET_SPOTS.some((spot) => spot.id === pet.spot)) pet.spot = 'head';
  if (!PET_STYLES.some((style) => style.id === pet.style)) pet.style = 'sweep';
  if (!Array.isArray(pet.habits)) pet.habits = [];
  pet.habits = pet.habits.filter((entry) => entry && typeof entry.spot === 'string').slice(-12);
  if (!Array.isArray(pet.memos)) pet.memos = [];
  pet.memos = pet.memos.filter((entry) => entry && typeof entry.text === 'string').slice(-10);
  if (!Array.isArray(pet.counts) || pet.counts.length !== 3) pet.counts = [0, 0, 0];
  pet.counts = pet.counts.map((n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0));
  const fortune = (root.fortune ||= {});
  if (!Array.isArray(fortune.keeps)) fortune.keeps = [];
  fortune.keeps = fortune.keeps.filter((entry) => entry && typeof entry.text === 'string' && typeof entry.level === 'string').slice(-8)
    .map((entry) => ({ level: entry.level, text: entry.text.slice(0, 120), day: typeof entry.day === 'string' ? entry.day : '', extra: typeof entry.extra === 'string' ? entry.extra : '' }));
  const capsule = (root.capsule ||= {});
  if (!CAPSULE_POOLS[capsule.pool]) capsule.pool = 'plant';
  if (!Array.isArray(capsule.seen)) capsule.seen = [];
  capsule.seen = [...new Set(capsule.seen.filter((id) => CAPSULE_SEEING.some((entry) => entry.id === id)))];
  if (!Array.isArray(capsule.row)) capsule.row = [];
  capsule.row = [...new Set(capsule.row.filter((id) => typeof id === 'string' && !!DECO[id]))].slice(-8);
  return root;
}
export const petBook = (state) => funBook(state).pet;
export const fortuneBook = (state) => funBook(state).fortune;
export const capsuleBook = (state) => funBook(state).capsule;

// 今天实际忙过哪家店（读已有 shop 计数，不写档）；摸大喵时用来回一句具体的话。
export function busyShopToday(state) {
  const shops = state?.shops;
  if (!shops || typeof shops !== 'object') return null;
  let best = null;
  for (const [id, shop] of Object.entries(shops)) {
    if (!SHOP_LABELS[id] || !shop) continue;
    const plays = completedShifts(state, id);
    if (plays > 0 && (!best || plays > best.plays)) best = { id, plays };
  }
  return best;
}
export function petReply(state, { spot, style, cloak } = {}) {
  const spotDef = PET_SPOTS.find((entry) => entry.id === spot) || PET_SPOTS[0];
  const styleDef = PET_STYLES.find((entry) => entry.id === style) || PET_STYLES[0];
  const cloakLine = MOMO_CLOAK_REPLIES[cloak] || MOMO_CLOAK_REPLIES.classic;
  const busy = busyShopToday(state);
  const busyLine = busy ? PET_BUSY_LINES[busy.id] : '今天还没进哪家店，大喵有的是时间陪你。';
  return { spot: spotDef, style: styleDef, cloakLine, busy, busyLine, text: `${spotDef.line}${styleDef.line}${cloakLine}` };
}
export function petHabitNote(state) {
  const pet = petBook(state);
  const top = pet.counts.indexOf(Math.max(...pet.counts));
  const favorite = pet.counts[top] > 0 ? PET_SPOTS[top] : null;
  const recent = pet.habits.at(-1);
  const styleDef = recent ? PET_STYLES.find((entry) => entry.id === recent.style) : null;
  if (!favorite) return '还没摸过几次，大喵正在研究你喜欢怎么摸。';
  return `你最常摸的是${favorite.name}${styleDef ? `，最近一次是「${styleDef.name}」` : ''}。`;
}

// ——— 幸运签：加签文、指向具体入口、每档回应 ———
export const FORTUNE_EXTRAS = Object.freeze([
  Object.freeze({ id: 'cafe', text: '今天的可颂出炉得早，去甜心咖啡屋坐靠窗那桌。', entry: '甜心咖啡屋 · 今日短局' }),
  Object.freeze({ id: 'tailor', text: '针脚会顺，长针脚那几段别抢拍——裁缝铺在等你。', entry: '星梦裁缝铺 · 练习模式' }),
  Object.freeze({ id: 'fish', text: '海风偏软，收线会比平时稳，去钓场蹲一会儿吧。', entry: '悠然钓场 · 出钓一次' }),
  Object.freeze({ id: 'flower', text: '玻璃花房今天晨露饱满，去花语小筑消几束鲜花吧。', entry: '花语小筑 · 采花配单' }),
  Object.freeze({ id: 'dye', text: '颜料干得慢，适合慢慢晕一块布。', entry: '奇想染坊 · 打一局染色' }),
  Object.freeze({ id: 'bakery', text: '面包房的炉火今天很听话，适合看一次火。', entry: '麦香面包房 · 烤一炉' }),
  Object.freeze({ id: 'home', text: '回家的路上可以绕去后院，看看昨天种下的那排。', entry: '自己的小屋 · 浇一次水' }),
  Object.freeze({ id: 'shore', text: '傍晚的潮线退得远，海岸上会留下些什么。', entry: '海岸 · 捡一次漂流瓶' }),
]);
export const FORTUNE_TONE = Object.freeze({
  大吉: '大吉不是要你更用力，而是今天做什么都刚刚好。',
  中吉: '中吉的日子，把手上那件小事做完就够了。',
  小吉: '小吉藏在细节里，比如有人替你按住被风吹起的纸。',
  吉: '平平常常的吉，已经是很值得过的一天。',
  末吉: '末吉也不是坏签，只是今天适合慢一点、少做决定。',
});
export function fortuneExtraForDay(state) {
  const day = Number.isSafeInteger(state?.gday) && state.gday >= 0 ? state.gday : 0;
  return FORTUNE_EXTRAS[(day * 5 + 1) % FORTUNE_EXTRAS.length];
}
// 今天已经发生的小事：从既有状态里读，不新增计数。
export function fortuneTodayNotes(state) {
  const notes = [];
  const used = state?.live?.fun?.day === dailyFunKey(state) ? state?.live?.fun?.used || {} : {};
  if (used.momoPet) notes.push('出门前摸过大喵');
  if (used.music) notes.push('在海岸听完了一支摇篮曲');
  if (used.bottle) notes.push('捡到过漂流瓶');
  if (used.butterfly) notes.push('在花坛边扑到过彩蝶');
  if (used.shell) notes.push('在岸边捡到了海螺');
  if (used.starWish) notes.push('向观星石许过愿');
  const busy = busyShopToday(state);
  if (busy) notes.push(`在${SHOP_LABELS[busy.id]}忙过`);
  return notes.slice(0, 4);
}

// ——— 软币扭蛋：池、图鉴、确定性开蛋 ———
export const CAPSULE_POOLS = Object.freeze({
  plant: Object.freeze({ id: 'plant', name: '种植池', desc: '多半是当季种子，偶尔给一点噗灵', weights: Object.freeze({ coins: 25, seeds: 60, big: 10, decor: 5 }) }),
  decor: Object.freeze({ id: 'decor', name: '装饰池', desc: '多半是小摆设，适合布置屋子', weights: Object.freeze({ coins: 20, seeds: 20, big: 10, decor: 50 }) }),
});
export const CAPSULE_SEEING = Object.freeze([
  Object.freeze({ id: 'coins', name: '噗灵', desc: '15 / 20 / 25 / 40 枚' }),
  Object.freeze({ id: 'seeds', name: '当季种子', desc: '1–3 包，随当前季节' }),
  Object.freeze({ id: 'big', name: '大奖噗灵', desc: '60 / 80 / 100 枚' }),
  Object.freeze({ id: 'decor', name: '稀有摆设', desc: '花盆 / 蘑菇小灯 / 彩虹风车 / 栅栏 / 郁金香花坛' }),
]);
export const CAPSULE_THEMES = Object.freeze([
  Object.freeze({ id: 'window', name: '窗边一角', items: ['pot', 'mushroom'], note: '花盆和蘑菇小灯并排放在窗台，夜里会亮。' }),
  Object.freeze({ id: 'gate', name: '院口迎宾', items: ['fence', 'tulips'], note: '栅栏留一个缺口，外面补两排郁金香。' }),
  Object.freeze({ id: 'breeze', name: '风里的小路', items: ['pinwheel'], note: '小路边插一排风车，走两步就能看见它们转。' }),
]);
// 纯函数：给定镇历日、今日第几次、池，返回结果。不读 S、不改档，方便复现与测试。
export function capsuleRoll({ day = 0, times = 0, pool = 'plant' } = {}) {
  const def = CAPSULE_POOLS[pool] || CAPSULE_POOLS.plant;
  const seed = hash32(`capsule:${day}:${times}:${def.id}`);
  const pickUnit = unitOf(hash32(seed + ':kind'));
  const total = Object.values(def.weights).reduce((sum, n) => sum + n, 0);
  let acc = 0, kind = 'coins';
  for (const [key, weight] of Object.entries(def.weights)) { acc += weight / total; if (pickUnit < acc) { kind = key; break; } }
  const rollUnit = unitOf(hash32(seed + ':value'));
  if (kind === 'coins') { const amount = [15, 20, 25, 40][Math.floor(rollUnit * 4)]; return { kind, amount, entryId: 'coins', label: `扭出了 ${amount} 噗灵` }; }
  if (kind === 'big') { const amount = [60, 80, 100][Math.floor(rollUnit * 3)]; return { kind, amount, entryId: 'big', label: `大奖！扭出了 ${amount} 噗灵` }; }
  if (kind === 'seeds') {
    const crops = CROPS.slice(0, 4), crop = crops[Math.floor(rollUnit * crops.length) % crops.length];
    const count = [1, 2, 2, 3][Math.floor(unitOf(hash32(seed + ':n')) * 4)];
    return { kind, cropId: crop.id, cropName: crop.name, count, entryId: 'seeds', label: `扭出了 ${crop.name}种子 ×${count}` };
  }
  const ids = ['pot', 'mushroom', 'pinwheel', 'fence', 'tulips'], id = ids[Math.floor(rollUnit * ids.length) % ids.length];
  return { kind: 'decor', decorId: id, decorName: DECO[id]?.name || id, entryId: 'decor', label: `稀有！扭出了摆设「${DECO[id]?.name || id}」` };
}
// 记录这次结果：图鉴 + 一排展示位。只写长期扩展字段，不碰经济。
export function noteCapsuleResult(state, result) {
  if (!result?.entryId) return false;
  const book = capsuleBook(state);
  if (!book.seen.includes(result.entryId)) book.seen.push(result.entryId);
  if (result.kind === 'decor' && DECO[result.decorId] && !book.row.includes(result.decorId)) {
    book.row.push(result.decorId);
    if (book.row.length > 6) book.row.shift();
  }
  return true;
}

export { SHROOM_ROUTES, SHROOM_SEASON_NAMES };
export function shroomSeasonOf(gday) {
  const month = Number(String(gameDate(Number.isSafeInteger(gday) ? gday : 0).md || '01-01').slice(0, 2)) || 1;
  // 镇历从 3 月起算春天：3–5 春、6–8 夏、9–11 秋、12–2 冬。
  const offset = ((((month - 3) % 12) + 12) % 12);
  return ['spring', 'summer', 'autumn', 'winter'][Math.floor(offset / 3)];
}
export function shroomRoutesFor(gday) {
  const season = shroomSeasonOf(gday);
  return SHROOM_ROUTES.filter((route) => route.seasons.includes(season));
}
// timing 是「松手时刻 / 整个弹跳时长」的 0..1；判定只服务可选挑战，不影响每日小回礼。
export function shroomJudge(route, timing) {
  const t = Number.isFinite(timing) ? Math.max(0, Math.min(1, timing)) : 0;
  const [a, b] = route.window;
  if (t >= a && t <= b) return { ok: true, grade: 'perfect', text: `稳稳落在${route.landing}`, timing: t };
  const far = t < a ? a - t : t - b;
  return { ok: false, grade: far <= 0.1 ? 'near' : 'miss', text: far <= 0.1 ? `差一点，落在${route.landing}边上` : '落回软草地，下次再试', timing: t };
}
export function shroomBook(state) {
  const book = funBook(state).shroom;
  if (!book || typeof book !== 'object') funBook(state).shroom = {};
  const target = funBook(state).shroom;
  if (!Number.isSafeInteger(target.best) || target.best < 0) target.best = 0;
  if (!Number.isFinite(target.bestTiming) || target.bestTiming < 0 || target.bestTiming > 1) target.bestTiming = -1;
  if (!Number.isSafeInteger(target.tries) || target.tries < 0) target.tries = 0;
  target.cards = jumpCardIds(state);
  return target;
}

// ——— 海岸八音盒：回听、曲谱线索与两音回应 ———
export const MUSICBOX_CLUES = Object.freeze([
  Object.freeze({ step: 1, text: '回到小屋钢琴，先试两个音：C → D。', notes: Object.freeze(['C5', 'D5']) }),
  Object.freeze({ step: 2, text: '记住了就再听一遍，心里跟着走五个小节。', notes: Object.freeze(['E5', 'G5', 'C6']) }),
]);
export const MUSICBOX_ECHOES = Object.freeze([
  '贝壳在盒子里轻轻碰到一起，摇篮曲就这样开始了。',
  '第三小节往上走，像浪拍到更高的一块石头上。',
  '最后那串琶音散开时，海风刚好把盖子吹合。',
]);
export const MUSICBOX_PRACTICE = Object.freeze(['C5', 'D5', 'C5']);
export function musicboxBook(state) {
  const root = funBook(state), book = (root.musicbox ||= {});
  if (!Number.isSafeInteger(book.times) || book.times < 0) book.times = 0;
  if (!Number.isSafeInteger(book.correct) || book.correct < 0) book.correct = 0;
  if (!Array.isArray(book.practice)) book.practice = [];
  book.practice = book.practice.filter((note) => MUSICBOX_PRACTICE.includes(note)).slice(-8);
  return book;
}
export function musicboxEchoLine(times) { return MUSICBOX_ECHOES[Math.min(times, MUSICBOX_ECHOES.length - 1)]; }
export function musicboxPracticeNext(state) {
  const book = musicboxBook(state);
  const expect = MUSICBOX_PRACTICE[Math.min(book.practice.length, MUSICBOX_PRACTICE.length - 1)];
  return { expect, done: book.practice.length, total: MUSICBOX_PRACTICE.length };
}
// 记录一个练习音：对了继续，错了从头；整段走完才算一次回应。
export function musicboxPracticeTap(state, note) {
  const book = musicboxBook(state);
  const expect = MUSICBOX_PRACTICE[Math.min(book.practice.length, MUSICBOX_PRACTICE.length - 1)];
  if (note !== expect) { book.practice = []; return { ok: false, reset: true, expect: MUSICBOX_PRACTICE[0] }; }
  book.practice.push(note);
  if (book.practice.length >= MUSICBOX_PRACTICE.length) { book.correct += 1; book.practice = []; return { ok: true, complete: true }; }
  return { ok: true, complete: false, expect: MUSICBOX_PRACTICE[book.practice.length] };
}

// ——— 漂流瓶：三封连续的信、回信与收藏 ———
export const LETTERS = Object.freeze([
  Object.freeze({ id: 'first', from: '海那边的人', season: 'spring', seedHint: 'wheat',
    text: '第一次往这个方向放瓶子。听说岸边有一间会亮灯的小屋，屋前种着麦子。随信附一包种子，请你替我种下。' }),
  Object.freeze({ id: 'second', from: '海那边的人', season: 'summer', seedHint: 'blueberry',
    text: '上一封的回信收到了。原来你们那里的夏天也会把蓝莓晒得发亮。这一包是我今年留的种，请替我尝尝。' }),
  Object.freeze({ id: 'third', from: '终于签上名字的人 · 阿澜', season: 'autumn', seedHint: 'pumpkin',
    text: '一直没敢署名。我曾在你们的花市买过一次花，那天你替我包了好几层纸。这封信，算是把那天的纸还给你。' }),
]);
export const LETTER_REPLIES = Object.freeze([
  Object.freeze({ id: 'ask', label: '问问他从哪里来' }),
  Object.freeze({ id: 'thanks', label: '谢谢他的种子' }),
  Object.freeze({ id: 'keep', label: '把纸条收好' }),
]);
export const BOTTLE_SKINS = Object.freeze([
  Object.freeze({ id: 'blue', name: '蓝玻璃封口', guess: '像是从很远的海面漂来的。' }),
  Object.freeze({ id: 'amber', name: '琥珀色软木塞', guess: '封口很新，也许漂了没多久。' }),
  Object.freeze({ id: 'green', name: '绿色玻璃加贝壳', guess: '贝壳压住了纸角，怕被风吹走。' }),
]);
export function bottleBook(state) {
  const root = funBook(state), book = (root.bottle ||= {});
  if (!Number.isSafeInteger(book.count) || book.count < 0) book.count = 0;
  if (!Array.isArray(book.letters)) book.letters = [];
  book.letters = [...new Set(book.letters.filter((id) => LETTERS.some((letter) => letter.id === id)))];
  if (!Array.isArray(book.replies)) book.replies = [];
  book.replies = book.replies.filter((entry) => entry && LETTER_REPLIES.some((reply) => reply.id === entry.id)).slice(-6);
  if (!Array.isArray(book.kept)) book.kept = [];
  book.kept = [...new Set(book.kept.filter((id) => LETTERS.some((letter) => letter.id === id)))];
  if (book.skin && !BOTTLE_SKINS.some((skin) => skin.id === book.skin)) book.skin = '';
  return book;
}
// 第 1/2/3 次捡到依次给三封信；之后按天轮换并把发信人当作已经认识。
export function bottleLetterFor(state, gday) {
  const book = bottleBook(state);
  const next = LETTERS.find((letter) => !book.letters.includes(letter.id));
  if (next) return { letter: next, first: true };
  const letter = LETTERS[(Number.isSafeInteger(gday) ? gday : 0) % LETTERS.length];
  return { letter, first: false };
}
export function bottleSkinFor(gday, count) { return BOTTLE_SKINS[((Number.isSafeInteger(count) ? count : 0) + (Number.isSafeInteger(gday) ? gday : 0)) % BOTTLE_SKINS.length]; }
export function bottleSeedWhy(letter, cropName) {
  if (!letter) return `寄信人把${cropName}种子夹在纸里，大概是觉得你会喜欢。`;
  return `${letter.from}把${cropName}种子夹在纸里：${letter.id === 'third' ? '说是那年花市回赠的谢礼。' : '想让你在自家院子里也种出一片。'}`;
}

// ——— 花丛扑蝶：物种、观察卡与花种范围 ———
export const BUTTERFLY_SPECIES = Object.freeze([
  Object.freeze({ id: 'pink', name: '晨露粉蝶', season: 'spring', flight: '贴着花丛直线飞，偶尔停一下', color: '#ff9fbd', seeds: '樱桃萝卜 / 奶油草莓 / 郁金香', seedPool: Object.freeze(['radish', 'strawberry', 'tulip']) }),
  Object.freeze({ id: 'blue', name: '潮汐蓝蝶', season: 'summer', flight: '一圈一圈绕，越飞越高', color: '#7fd3ee', seeds: '冰晶蓝莓 / 向日葵', seedPool: Object.freeze(['blueberry', 'sunflower']) }),
  Object.freeze({ id: 'gold', name: '暮色金蝶', season: 'autumn', flight: '上下起伏，像在打拍子', color: '#ffd76a', seeds: '小南瓜 / 星光玫瑰', seedPool: Object.freeze(['pumpkin', 'rose']) }),
  Object.freeze({ id: 'white', name: '雪片白蝶', season: 'winter', flight: '直线冲刺，风一停就落下', color: '#ffffff', seeds: '暖绒棉花 / 月见花', seedPool: Object.freeze(['cotton', 'moonflower']) }),
]);
export function butterflySpeciesFor(gday) {
  const season = shroomSeasonOf(gday);
  return BUTTERFLY_SPECIES.find((species) => species.season === season) || BUTTERFLY_SPECIES[0];
}
export function butterflyBook(state) {
  const root = funBook(state), book = (root.butterfly ||= {});
  if (!Array.isArray(book.seen)) book.seen = [];
  book.seen = [...new Set(book.seen.filter((id) => BUTTERFLY_SPECIES.some((species) => species.id === id)))];
  if (!Array.isArray(book.cards)) book.cards = [];
  book.cards = [...new Set(book.cards.filter((id) => BUTTERFLY_SPECIES.some((species) => species.id === id)))];
  if (!Number.isSafeInteger(book.caught) || book.caught < 0) book.caught = 0;
  if (!Number.isSafeInteger(book.watched) || book.watched < 0) book.watched = 0;
  return book;
}
export function butterflySeedsHint(species) { return species ? `可能带来：${species.seeds}` : ''; }
// 只观察：不消耗每日扑蝶次数、不发奖励，只记一张观察卡。
export function butterflyObserve(state, speciesId) {
  if (!BUTTERFLY_SPECIES.some((species) => species.id === speciesId)) return null;
  const book = butterflyBook(state);
  book.watched += 1;
  if (!book.seen.includes(speciesId)) book.seen.push(speciesId);
  if (!book.cards.includes(speciesId)) book.cards.push(speciesId);
  return { card: speciesId, fresh: book.cards.at(-1) === speciesId };
}

// ——— 虹彩海螺：三种轮廓、位置与保留/出售 ———
export const SHELL_SHAPES = Object.freeze([
  Object.freeze({ id: 'spiral', name: '螺旋海螺', outline: '一圈圈往里收，像一支小号角', size: '小' }),
  Object.freeze({ id: 'fan', name: '扇形扇贝', outline: '扇面展开，边缘有细齿', size: '中' }),
  Object.freeze({ id: 'tower', name: '宝塔螺', outline: '一圈一圈往上叠，尖尖的', size: '大' }),
]);
export const SHELL_LISTEN = Object.freeze({ text: '把海螺扣在耳边：潮声一层一层涌上来，像远处的呼吸。' });
export function shellBook(state) {
  const root = funBook(state), book = (root.shell ||= {});
  if (!Array.isArray(book.shapes)) book.shapes = [];
  book.shapes = [...new Set(book.shapes.filter((id) => SHELL_SHAPES.some((shape) => shape.id === id)))];
  if (!Array.isArray(book.kept)) book.kept = [];
  book.kept = [...new Set(book.kept.filter((id) => SHELL_SHAPES.some((shape) => shape.id === id)))];
  if (!Number.isSafeInteger(book.pearls) || book.pearls < 0) book.pearls = 0;
  if (!Number.isSafeInteger(book.count) || book.count < 0) book.count = 0;
  book.place = typeof book.place === 'string' ? book.place : '';
  book.day = typeof book.day === 'string' ? book.day : '';
  book.sold = book.sold === true;
  return book;
}
export function shellForDay(gday) {
  const day = Number.isSafeInteger(gday) ? gday : 0;
  const shape = SHELL_SHAPES[(day * 5 + 2) % SHELL_SHAPES.length];
  const pearl = (hash32(`shell:${day}`) % 100) < 30;
  return { shape, pearl, coins: pearl ? 85 : 45, place: shellPlaceText(day) };
}
export function shellPlaceText(gday) {
  const spots = ['西边礁石旁', '码头尽头的浅滩', '退潮后的水洼边', '灯塔下的沙地'];
  return `${spots[((Number.isSafeInteger(gday) ? gday : 0) * 3 + 1) % spots.length]}的潮线边`;
}

// ——— 海岸观星：可选愿望、季节星形与温柔回响 ———
export const WISH_OPTIONS = Object.freeze([
  Object.freeze({ id: 'people', label: '希望大家都好', text: '希望小镇上的每个人，这个月都平安。' }),
  Object.freeze({ id: 'courage', label: '希望更勇敢一点', text: '希望下次需要开口的时候，能先说出第一句。' }),
  Object.freeze({ id: 'rest', label: '希望能好好休息', text: '希望有一天可以什么都不做，看云一整天。' }),
  Object.freeze({ id: 'reunion', label: '希望能再见到想见的人', text: '希望有一天，熟悉的人会从码头那边走过来。' }),
]);
export const CONSTELLATIONS = Object.freeze({
  spring: Object.freeze({ id: 'spring', name: '小铲星座', stars: Object.freeze([[0, 0], [0.3, 0.42], [0.62, 0.2], [0.78, 0.62]]), note: '像一把插在土里的小铲子。' }),
  summer: Object.freeze({ id: 'summer', name: '浪花星座', stars: Object.freeze([[0, 0.3], [0.25, 0.1], [0.5, 0.36], [0.75, 0.14], [1, 0.4]]), note: '五颗星连成一道向前的浪。' }),
  autumn: Object.freeze({ id: 'autumn', name: '稻穗星座', stars: Object.freeze([[0.2, 0], [0.35, 0.32], [0.5, 0.62], [0.66, 0.32]]), note: '像一束垂下来的稻穗。' }),
  winter: Object.freeze({ id: 'winter', name: '围巾星座', stars: Object.freeze([[0, 0.22], [0.3, 0.48], [0.6, 0.22], [0.86, 0.48]]), note: '两头翘起，像谁随手搭的一条围巾。' }),
});
export function starConstellationFor(gday) {
  return CONSTELLATIONS[shroomSeasonOf(gday)] || CONSTELLATIONS.spring;
}
export function starBook(state) {
  const root = funBook(state), book = (root.star ||= {});
  if (!WISH_OPTIONS.some((wish) => wish.id === book.wish)) book.wish = '';
  if (!Array.isArray(book.wishes)) book.wishes = [];
  book.wishes = book.wishes.filter((entry) => entry && WISH_OPTIONS.some((wish) => wish.id === entry.id)).slice(-8);
  if (!Array.isArray(book.seen)) book.seen = [];
  book.seen = [...new Set(book.seen.filter((id) => Object.values(CONSTELLATIONS).some((constellation) => constellation.id === id)))];
  book.lastDay = typeof book.lastDay === 'string' ? book.lastDay : '';
  return book;
}
export function starEchoLine(state) {
  const book = starBook(state);
  const last = book.wishes.at(-1);
  if (!last) return '还没有留过愿望，星光暂时只是亮着。';
  const wish = WISH_OPTIONS.find((entry) => entry.id === last.id);
  return `上次你希望「${wish?.label || '某件小事'}」。今晚的星比那晚更亮一点。`;
}

// ——— 大喵应援手册：六店技能说明、时机、变体与接力（技能本体在 js/games，未接入对局） ———
export const MOMO_SKILL_GUIDE = Object.freeze([
  Object.freeze({ shop: 'cafe', name: '咖啡屋 · 黄金拉花', effect: '补满一份备货、把拉花做成金的、给客人加耐心；售罄的不复活。', bestTiming: '柜台堆着两杯以上、客人耐心见底时。', variant: 'efficient', synergy: '副手端盘时留一份满备货，让副手正好接上。' }),
  Object.freeze({ shop: 'bakery', name: '面包房 · 鼓风与糖霜', effect: '给正在烤的一炉鼓风（每炉最多两次），或给一份面包补糖霜；不生成库存、不复活焦面包。', bestTiming: '炉里有两份快熟、架子空着时。', variant: 'guard', synergy: '副手盯火时先鼓风，让副手专心取面包。' }),
  Object.freeze({ shop: 'flower', name: '花语小筑 · 金剪与花露', effect: '修剪棋盘杂草障碍、补满七彩花露充能并恢复等候客人耐心。', bestTiming: '棋盘被杂草堵住、客人耐心告急时。', variant: 'efficient', synergy: '先清开杂草触发连消采花，再交由包装搭档系带出单。' }),
  Object.freeze({ shop: 'fish', name: '悠然钓场 · 黄金涡轮', effect: '拉回途中秒拉猎物上船且本钩收益翻倍；摆钩时聚拢高价大鱼并开启 6 秒极速卷线。', bestTiming: '金爪抓中沉重鱼王、金鳞鱼或珍珠秘宝箱时。', variant: 'guard', synergy: '副手声呐聚鱼后出钩抓重宝，再用黄金涡轮一锤定音。' }),
  Object.freeze({ shop: 'tailor', name: '星梦裁缝铺 · 巧手', effect: '自动缝下当前近线最多四颗纽扣（含长针脚尾判），远处的与已错过的不动。', bestTiming: '四条轨同时涌来、手跟不上时。', variant: 'efficient', synergy: '副手只缝右两轨，巧手留给你忙不过来的那一段。' }),
  Object.freeze({ shop: 'bistro', name: '奇妙料理屋 · 接力', effect: '按工位距离与主题窗口补一道工序，并把接力收益抬高一档。', bestTiming: '两道菜同时卡在中间工序、主题窗口还开着时。', variant: 'guard', synergy: '副手跑堂时留一道需要你收尾的菜。' }),
]);
export const MOMO_SKILL_VARIANTS = Object.freeze({
  guard: '保护型：宁可不放，也不打乱已经排好的节奏。',
  efficient: '效率型：一次处理多个目标，但要先看清有哪些目标。',
});
export const MOMO_SYNERGY = Object.freeze({
  window: '接力窗口：技能放完后的 3 秒内，副手的自动动作会优先接你刚处理过的那一桌。',
  rule: '主动技与副手不会同时抢同一目标；先施放的人拿到目标，另一人自动换下一个。',
});
export const MOMO_TRAINING = Object.freeze([
  Object.freeze({ step: 1, text: '进任意一家店，先别看能量条，正常玩到第一次失误。' }),
  Object.freeze({ step: 2, text: '想一下：这次失误如果救回来，能多拿多少？再决定放不放。' }),
  Object.freeze({ step: 3, text: '按 G 施放，看技能处理了谁；记下它没处理的那个目标。' }),
  Object.freeze({ step: 4, text: '再来一局，同样的局面提前半拍按 G，比较两次的差别。' }),
]);
export function momoGuideBook(state) {
  const root = funBook(state), book = (root.momo ||= {});
  if (!Array.isArray(book.seen)) book.seen = [];
  book.seen = [...new Set(book.seen.filter((id) => MOMO_SKILL_GUIDE.some((entry) => entry.shop === id)))];
  if (!Number.isSafeInteger(book.trained) || book.trained < 0) book.trained = 0;
  return book;
}
// 时机提示只读当日状态（不读对局内数据），给的是「什么时候值得放」的判断依据。
export function momoSkillTip(shopId, state) {
  const used = state?.live?.fun?.day === dailyFunKey(state) ? state?.live?.fun?.used || {} : {};
  const guide = MOMO_SKILL_GUIDE.find((entry) => entry.shop === shopId);
  if (!used.momoPet) return '今天还没摸大喵：先摸一下，每局开局就多 35 点能量。';
  if (used.fortuneLv === '大吉') return '今天大吉：把技能留到最忙的那一波，稀有掉落也会多一点。';
  if (used.fortuneLv === '中吉') return '中吉的日子，能量攒到 100 再放，别在开局就花掉。';
  return guide ? `能量满 100 才会亮；这次留给「${guide.bestTiming}」的场面。` : '能量满 100 才会亮；先想好这次要救哪一桌。';
}

export function installFun(game) {
  const town = game.town, ui = game.ui;
  const put = (obj, x, z, ry, r) => { obj.scale.setScalar(1.25); town.place(obj, x, z, ry); town.addCircle(x, z, r * 1.2, 'live'); return obj; };
  const here = (x, z, y = 1.2) => new THREE.Vector3(x, y, z);

  // 大喵应援手册：六店技能效果/时机/变体/接力窗口 + 三十秒示范；只做说明，不改对局数值。
  const attachFunRowKeys = (container, selector = '.fun-pet-row, .fun-fortune-actions') => {
    container?.addEventListener?.('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const momoList = e.target?.closest?.('.fun-momo-list');
      if (momoList && container?.contains?.(momoList)) {
        const cards = [...(momoList.querySelectorAll?.('.fun-momo-card') || [])];
        const idx = cards.indexOf(e.target?.closest?.('.fun-momo-card'));
        if (idx < 0 || cards.length < 2) return;
        e.preventDefault();
        audio.sfx('tab');
        const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        cards[(idx + step + cards.length) % cards.length]?.focus({ preventScroll: true });
        return;
      }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const row = e.target?.closest?.(selector);
      if (!row || !container?.contains?.(row)) return;
      const btns = [...(row.querySelectorAll?.('button:not(:disabled)') || [])];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
    });
    return container;
  };
  const mountPetStage = (stageWrap, canvas) => {
    let renderer = null, scene = null, camera = null, momo3d = null, raf = 0, disposed = false;
    let targetYaw = 0.18, curYaw = 0.18, petRubT = 0, w0 = 0, h0 = 0, pr0 = 0, lastT = performance.now();
    let observer = null;
    const isStageVisible = () => {
      if (disposed || !renderer || !stageWrap?.isConnected || !canvas?.isConnected) return false;
      if (document.hidden || app?.suspended) return false;
      if (stageWrap.hidden || canvas.hidden || stageWrap.closest?.('[hidden]')) return false;
      if (stageWrap.offsetParent === null && globalThis.getComputedStyle?.(stageWrap).position !== 'fixed') return false;
      return stageWrap.clientWidth > 0 && stageWrap.clientHeight > 0;
    };
    const stopPump = () => {
      if (!raf) return;
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const tickStage = () => {
      raf = 0;
      if (!isStageVisible()) { lastT = performance.now(); return; }
      const w = stageWrap.clientWidth, hh = stageWrap.clientHeight;
      const maxPr = app?.mobile || isMobileDevice() ? 1.35 : 2;
      const pr = Math.min(window.devicePixelRatio || 1, maxPr);
      if (w !== w0 || hh !== h0 || pr !== pr0) {
        w0 = w; h0 = hh; pr0 = pr;
        renderer.setPixelRatio(pr);
        renderer.setSize(w, hh, false);
        camera.aspect = w / hh;
        // 小屏下右侧文字增多会把画框拉高，给斗篷和互动动作预留横向空间。
        camera.zoom = Math.min(.81, camera.aspect * 1.08);
        camera.updateProjectionMatrix();
      }
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      if (momo3d.cloakId !== S.momoCloak) momo3d.setCloak(S.momoCloak);
      curYaw += (targetYaw - curYaw) * Math.min(1, dt * 10);
      if (petRubT > 0) {
        petRubT = Math.max(0, petRubT - dt);
        momo3d.root.rotation.y = curYaw + Math.sin(now * 0.022) * 0.18 * petRubT;
      } else {
        momo3d.root.rotation.y = curYaw + Math.sin(now * 0.0022) * 0.06;
      }
      momo3d.update(dt);
      renderer.render(scene, camera);
      if (isStageVisible()) raf = requestAnimationFrame(tickStage);
    };
    const syncPump = () => {
      if (!isStageVisible()) { stopPump(); return; }
      if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tickStage); }
    };
    try {
      if (typeof canvas.getContext === 'function') {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.NeutralToneMapping;
        scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xfffdf9, 0xf3d1dc, 1.65));
        const sun = new THREE.DirectionalLight(0xfff2de, 2.1);
        sun.position.set(2.4, 4.8, 3.6);
        scene.add(sun);
        const pad = group(0, -0.44, 0);
        pad.add(cyl(0.66, 0.72, 0.12, '#ffe4ee', 0, 0, 0, ns));
        pad.add(cyl(0.7, 0.74, 0.04, '#f6c86a', 0, -0.05, 0, ns));
        pad.add(cyl(0.56, 0.58, 0.02, '#fffaf2', 0, 0.065, 0, ns));
        scene.add(pad);
        momo3d = new Momo(S.momoCloak);
        momo3d.root.scale.setScalar(1.42);
        momo3d.root.position.set(0, -0.38, 0);
        momo3d.root.rotation.y = curYaw;
        scene.add(momo3d.root);
        camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
        camera.position.set(0, 0.42, 2.85);
        camera.lookAt(0, 0.23, 0);
        document.addEventListener('visibilitychange', syncPump);
        window.addEventListener('resize', syncPump, { passive: true });
        window.addEventListener('focus', syncPump, { passive: true });
        window.addEventListener('nn:app-resume', syncPump);
        observer = typeof ResizeObserver === 'function' ? new ResizeObserver(syncPump) : null;
        observer?.observe(stageWrap);
        queueMicrotask(syncPump);
      }
    } catch { /* WebGL 受限时降级保留触控感应区 */ }
    return {
      setTargetYaw(yaw) { targetYaw = yaw; syncPump(); },
      react(pose) {
        if (!momo3d) return;
        momo3d.setPose(pose, 2.2);
        squashPulse(momo3d.root, 0.14, 0.28, 1.42);
        petRubT = 0.9;
        syncPump();
      },
      cleanup() {
        if (disposed) return;
        disposed = true;
        stopPump();
        observer?.disconnect();
        observer = null;
        document.removeEventListener('visibilitychange', syncPump);
        window.removeEventListener('resize', syncPump);
        window.removeEventListener('focus', syncPump);
        window.removeEventListener('nn:app-resume', syncPump);
        try {
          if (scene) disposeSceneResources(scene);
          renderer?.dispose();
          renderer?.forceContextLoss?.();
        } catch { /* 已释放 */ }
      },
    };
  };

  // —— 八音盒 ——
  const M = { x: -20, z: 18.8 };
  const mb = put(musicBox(), M.x, M.z, 0.4, 0.75);
  let pendingMusicResume = null;
  let listening = null, musicModal = null, refreshMusicPanel = null;
  const closeMusicModal = () => { if (musicModal && !musicModal._closed) musicModal.close(true); musicModal = null; refreshMusicPanel = null; };
  const interruptListening = () => { listening = null; };
  for (const event of ['zoneChanged', 'stateReplaced', 'reset']) bus.on(event, () => { interruptListening(); closeMusicModal(); });
  window.addEventListener('blur', interruptListening);
  document.addEventListener('visibilitychange', () => { if (document.hidden) interruptListening(); });
  town.ticks.push((_time, dt = .016) => {
    const attempt = listening;
    if (!attempt) return;
    const far = Math.hypot(town.pos.x - M.x, town.pos.z - M.z) > 4.5;
    const modalBlocked = town.modal && !(musicModal && !musicModal._closed);
    if (S !== attempt.source || town.zone !== 'town' || app.view !== town || app.suspended || document.hidden || modalBlocked || game.pianoSession || far) {
      interruptListening();
      if (far) closeMusicModal();
      return;
    }
    attempt.elapsed += Math.max(0, Math.min(.1, dt));
    if (attempt.elapsed < attempt.duration) return;
    interruptListening();
    const result = recordLifeEvent({ type: 'musicbox_heard' }, attempt.source);
    if (result.ok && result.changed) {
      fx.hearts(town.scene, town.momo.root.position.clone().setY(1.3), 4);
      ui.toast('记住了海岸的回声。回到小屋钢琴，可以试着弹出这段旋律。', { life: 4600 });
      refreshMusicPanel?.();
    }
  });
  const resumeMusicboxTrack = () => {
    const pending = pendingMusicResume;
    if (!pending || !pending.ready) return;
    if (S !== pending.source || audio.info !== pending.track) { pendingMusicResume = null; return; }
    if (app.suspended || app.view !== town || game.pianoSession) return;
    pendingMusicResume = null;
    audio.resumeMusic();
  };
  // A timer that finishes in the background must wait for the town to resume.
  // Otherwise blocking background playback leaves the original track muted forever.
  town.ticks.push(resumeMusicboxTrack);
  const playMusicbox = () => {
    if (mb.userData.play > 0 && listening) return 0;
    // 播放时把小镇的背景音乐先停一下，放完再接上
    const source = S, track = audio.info, resumeTrack = !audio.musicPaused;
    audio.pauseMusic();
    const len = playLullaby();
    mb.userData.play = len;
    listening = getLifeDiscoveries(source).musicboxHeard ? null : { source, elapsed: 0, duration: len };
    const pending = resumeTrack ? { source, track, ready: false } : null;
    pendingMusicResume = pending;
    setTimeout(() => { if (pending && pendingMusicResume === pending) { pending.ready = true; resumeMusicboxTrack(); } }, len * 1000 + 300);
    town.act('idle', 0.4); town.face(M.x, M.z);
    squashPulse(mb, 0.12, 0.3, 1.25);
    town.momo?.setPose?.('sit', 3.6);
    const mp = town.momo.root.position;
    fx.hearts(town.scene, here(mp.x, mp.z, 1.3), 3);
    // 第一次听有一点点小心意，之后每天随便听
    const f = today();
    if (!f.used.music) { f.used.music = 1; save(); addCoins(10, 'fun'); stat('tunes'); ui.toast('大喵跟着旋律摇起了尾巴　+10', { icon: coinIco() }); }
    for (let i = 0; i < 8; i++) setTimeout(() => { if (S === source && app.view === town && !app.suspended && town.zone === 'town') fx.sparkle(town.scene, here(M.x + rand(-0.4, 0.4), M.z, 1.4 + rand(0, 0.6)), 3, ['#c9b6f2', '#ffd76a', '#ffffff']); }, i * 3 * BEAT * 1000);
    return len;
  };
  // 八音盒面板：回听、曲谱线索、两音回应练习；发现链仍然只在海岸。
  const musicboxPanel = () => {
    const body = attachFunRowKeys(h('div', { class: 'fun-musicbox' }));
    let practiceMsg = null, modal;
    const paintPanel = () => {
      const book = musicboxBook(S);
      const heard = !!getLifeDiscoveries(S).musicboxHeard;
      const focusedNote = globalThis.document?.activeElement?.closest?.('[data-music-note]')?.getAttribute('data-music-note') || '';
      const hadReplayFocus = !!globalThis.document?.activeElement?.closest?.('[data-music-replay]');
      paint(body,
        h('em', { class: 'bento-stat-bar' }, heard ? '🎵 这支摇篮曲你已经记住了' : '🎵 在附近完整听完，才能记住这支摇篮曲'),
        h('p', { class: 'fun-note' }, heard ? musicboxEchoLine(book.times) : MUSICBOX_ECHOES[0]),
        h('button', {
          type: 'button', class: 'btn sm', 'data-music-replay': '',
          onclick: () => { audio.init(); audio.sfx('click'); const len = playMusicbox(); if (!len) return; musicboxBook(S).times += 1; save(); ui.toast(`再听一遍（约 ${Math.round(len)} 秒）`); paintPanel(); },
        }, '再听一遍'),
        h('div', { class: 'fun-music-clues bento-row-card' }, MUSICBOX_CLUES.map((clue) => h('p', {}, h('b', {}, `曲谱线索 ${clue.step}：`), clue.text, h('i', {}, clue.notes.join(' · '))))),
        h('div', { class: 'fun-music-practice bento-row-card' }, h('b', {}, '🎹 两音回应练习'),
          h('div', { class: 'fun-pet-row' }, [['C5', 'C'], ['D5', 'D']].map(([note, label]) => h('button', {
            type: 'button', class: 'fun-chip', 'data-music-note': note,
            onclick: () => {
              const outcome = musicboxPracticeTap(S, note);
              audio.tone({ f: note === 'C5' ? 523.25 : 587.33, dur: 0.3, vol: 0.08, instrument: 'box' });
              save();
              practiceMsg = outcome.complete ? '接上了：两个音对上了，整段回应算一次。' : outcome.ok ? '接着来，下一音已经等你。' : '音断了，从头再试一次。';
              paintPanel();
            },
          }, label))),
          practiceMsg ? h('p', { class: 'fun-note' }, practiceMsg) : null,
          h('p', { class: 'fun-note num' }, `完整回应 ${musicboxBook(S).correct} 次 · 累计聆听 ${book.times} 次`)),
        h('p', { class: 'fun-note' }, '海岸的回声曲只在海岸八音盒出现；小屋里的家具八音盒只是摆设，不会解锁旋律。'),
      );
      if (focusedNote) body.querySelector?.(`[data-music-note="${focusedNote}"]`)?.focus?.({ preventScroll: true });
      else if (hadReplayFocus) body.querySelector?.('[data-music-replay]')?.focus?.({ preventScroll: true });
    };
    paintPanel();
    refreshMusicPanel = paintPanel;
    musicModal = modal = ui.modal(body, { ribbon: '海岸八音盒', cls: 'live-modal', onClose: () => { if (musicModal === modal) { musicModal = null; refreshMusicPanel = null; } } });
    return modal;
  };
  town.inter.push({ id: 'musicbox', x: M.x + 0.3, z: M.z + 1.1, r: 1.9, label: '八音盒 · 摇一摇', sub: () => getLifeDiscoveries(S).musicboxHeard ? '海岸的旋律，也能在小屋钢琴上弹响' : '在旁边听完一支小摇篮曲', act: () => { playMusicbox(); musicboxPanel(); } });

  const townFun = installTownFun({
    town, ui, put, here, attachFunRowKeys, mountPetStage,
    ns, SHORE, CAPSULE_PRICE, CAPSULE_MAX, today, usedToday, paint,
    flushSave, spend, seedIco, decorIcon, gameDayNo,
    hasDailyMomoPet, markMomoPet, drawDailyFortune, completeStarWish, gameClockHour,
    capsuleMachine, bounceShroom, fortuneTube, bottle,
    PET_SPOTS, PET_STYLES, petBook, petReply, petHabitNote,
    MOMO_SKILL_GUIDE, MOMO_SYNERGY, MOMO_TRAINING, momoGuideBook, momoSkillTip,
    CAPSULE_POOLS, CAPSULE_SEEING, CAPSULE_THEMES, capsuleBook, capsuleRoll, noteCapsuleResult,
    SHROOM_ROUTES, SHROOM_SEASON_NAMES, shroomSeasonOf, shroomRoutesFor, shroomJudge, shroomBook,
    FORTUNE_TONE, fortuneBook, fortuneExtraForDay, fortuneTodayNotes,
    LETTERS, LETTER_REPLIES, bottleBook, bottleLetterFor, bottleSkinFor, bottleSeedWhy,
    BUTTERFLY_SPECIES, butterflySpeciesFor, butterflyBook, butterflySeedsHint, butterflyObserve,
    SHELL_SHAPES, SHELL_LISTEN, shellBook, shellForDay,
    WISH_OPTIONS, starConstellationFor, starBook, starEchoLine,
  });

  window.__fun = { ...townFun, M, musicboxPanel };
}
