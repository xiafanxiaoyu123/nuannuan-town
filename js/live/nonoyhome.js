// 诺诺伊的家：小岛西南角的一座小屋。外面是一栋带小花园的红顶木屋，从门口进去是单独的室内（和暖暖的家一样）。
// 屋里摆的特有家具和玩偶，就是亲密度会陆续送给暖暖的那几件。每到小镇的晚上，诺诺伊会从大纸鹤那边回到家里。
import { THREE, cbox, box, cyl, gable, slab, group, mat, glow, textPlane, mergeStatic, mergeRigidParts } from '../core/kit.js';
import { S, bus, save, visitLocked } from '../core/state.js';
import { audio } from '../core/audio.js';
import { h } from '../core/util.js';
import { npcIco } from '../core/icons.js';
import { svg } from '../ui/components/svg.js';
import { panelArt } from '../ui/components/panel-art.js';
import { sceneHead, faceSay, foldTip, heartBar } from '../ui/components/scene-page.js';
import { gameDayNo } from '../core/gametime.js';
import { DECO } from '../data.js';
import { buildDecor } from '../models/props.js';
import { DOORS } from '../world/town.js';
import { visitors, LOVE_MAX } from './visitors.js';

export const NHOME = { x: -36, z: 13.2, w: 6, d: 4.6 }; // 小屋在岛上的位置和占地
export const NROOM = { cx: 1000, cz: 0, w: 14, d: 11 }; // 室内放在很远的地方，进门时切过去
const ENTRY = { x: -0.4, w: 2.6 };
const PARTITION = { x: -1.2, d: 3.4 };
const LOW_SHELF = { x: 4.3, z: 1.1, w: 2.7, d: 0.5 };
const ZONE = 'nhome';
const ns = { cast: false, receive: false };
const WALL = '#fff3e6', TRIM = '#e9b9a2', WOOD = '#c99d77', WOOD_D = '#a67c58', RED = '#d9584a', RED_D = '#b8433a';
// 晚上（黄昏快结束到清晨）在家，其余时间在大纸鹤旁
const scheduledHome = () => S.clock >= 0.72 || S.clock < 0.06;
// 在她身边时晚一点换区，门牌和屋里的提示跟着真人走。
export const nonoyAtHome = () => visitors.nonoy?.def?.home ?? scheduledHome();

// ————— 外观：红顶小木屋 + 小花园 —————
function cottage() {
  const g = group();
  const { w, d } = NHOME, hw = w / 2, hd = d / 2, H = 2.7, TOP = 0.3 + H;
  g.add(box(w + 0.7, 0.3, d + 0.7, '#e4dcd2', 0, 0, 0, { r: 0.08 }));
  g.add(box(w, H, d, '#fff6ea', 0, 0.3, 0, { r: 0.08 }));
  g.add(box(w + 0.04, 0.6, d + 0.04, '#f3d9c4', 0, 0.3, 0, { r: 0.08, cast: false }));
  // 木框架：四角立柱 + 檐下一圈横梁
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.26, H, 0.26, WOOD_D, sx * (hw - 0.02), 0.3, sz * (hd - 0.02), { r: 0.05 }));
  g.add(box(w + 0.1, 0.16, d + 0.1, WOOD_D, 0, TOP - 0.1, 0, { r: 0.04 }));
  // 屋顶：正面是三角山墙，红瓦屋面向两边挑出；山墙外沿一道白色封檐板
  const mainRoof = gable(w + 1.3, 2.5, d + 1.0, RED, 0, TOP, 0);
  mainRoof.userData.seasonalRoof = { gable: true }; g.add(mainRoof);
  g.add(gable(w + 0.2, 2.06, d + 1.06, '#fff6ea', 0, TOP, 0));
  const roofRidge = cbox(0.26, 0.2, d + 1.3, RED_D, 0, TOP + 2.5, 0, { r: 0.07 });
  roofRidge.userData.seasonalRoof = true; g.add(roofRidge);
  const slope = Math.atan2(2.5, (w + 1.3) / 2), len = Math.hypot(2.5, (w + 1.3) / 2);
  for (const sx of [-1, 1]) {
    g.add(cbox(len + 0.1, 0.12, 0.14, '#ffffff', sx * (w + 1.3) / 4, TOP + 1.25 + 0.04, hd + 0.58, { r: 0.03, rz: -sx * slope }));
    for (const k of [0.34, 0.68]) g.add(cbox(0.1, 0.06, d + 1.04, RED_D, sx * ((w + 1.3) / 2) * k, TOP + 2.5 * (1 - k) + 0.05, 0, { r: 0.02, rz: -sx * slope, cast: false }));
  }
  // 山墙上的圆窗，屋脊上一只跟着风转的小纸鹤
  const rw = cyl(0.5, 0.5, 0.1, '#ffffff', 0, 0, 0, { seg: 20 }); rw.rotation.x = Math.PI / 2; rw.position.set(0, TOP + 0.9, hd + 0.5); g.add(rw);
  const rg = cyl(0.4, 0.4, 0.04, glow('#dff3ff', '#ffe9b8', 0.35, 2.0), 0, 0, 0, { seg: 20, cast: false }); rg.rotation.x = Math.PI / 2; rg.position.set(0, TOP + 0.9, hd + 0.61); g.add(rg);
  g.add(cbox(0.06, 0.8, 0.05, '#ffffff', 0, TOP + 0.9, hd + 0.66, ns)); g.add(cbox(0.8, 0.06, 0.05, '#ffffff', 0, TOP + 0.9, hd + 0.66, ns));
  const bird = group(0, TOP + 2.62, hd + 0.3);
  bird.add(box(0.05, 0.36, 0.05, '#8a8f9c', 0, 0, 0, ns));
  bird.add(cbox(0.4, 0.12, 0.14, '#ffffff', 0, 0.46, 0, { r: 0.03 })); bird.add(cbox(0.2, 0.05, 0.05, '#ffffff', 0.26, 0.58, 0, { r: 0.015, rz: 0.7 })); bird.add(cbox(0.2, 0.05, 0.05, '#ffffff', -0.26, 0.56, 0, { r: 0.015, rz: -0.6 }));
  for (const sz of [-1, 1]) bird.add(cbox(0.22, 0.03, 0.3, '#ffffff', 0, 0.52, sz * 0.18, { r: 0.01, rx: -sz * 0.4 }));
  g.add(bird);
  // 门：圆角红门、门上的小雨棚、两级台阶、两盏壁灯
  g.add(box(1.7, 0.14, 0.9, '#d6ccc0', 0, 0, hd + 0.75, { r: 0.05 }));
  g.add(box(1.3, 0.3, 0.6, '#e4dcd2', 0, 0, hd + 0.55, { r: 0.05 }));
  g.add(box(1.16, 2.0, 0.12, WOOD_D, 0, 0.3, hd + 0.02, { r: 0.05 }));
  g.add(box(0.94, 1.86, 0.14, RED, 0, 0.3, hd + 0.05, { r: 0.3 }));
  g.add(cbox(0.36, 0.36, 0.06, glow('#fff3c4', '#ffd76a', 0.4, 2.0), 0, 1.72, hd + 0.13, { r: 0.16, ...ns }));
  g.add(cbox(0.09, 0.09, 0.09, '#ffd76a', 0.3, 1.2, hd + 0.14, { r: 0.04 }));
  const porchRoof = gable(1.8, 0.5, 0.8, RED_D, 0, 2.36, hd + 0.4);
  porchRoof.userData.seasonalRoof = { gable: true }; g.add(porchRoof);
  for (const sx of [-1, 1]) { g.add(cbox(0.06, 0.56, 0.06, WOOD_D, sx * 0.78, 2.16, hd + 0.4, { r: 0.02, rx: 0.9 })); g.add(cbox(0.2, 0.05, 0.2, WOOD_D, sx * 0.98, 1.98, hd + 0.16, { r: 0.02 })); g.add(cbox(0.16, 0.24, 0.16, glow('#fff3c4', '#ffc864', 0.4, 2.6), sx * 0.98, 1.82, hd + 0.16, { r: 0.05 })); }
  // 窗：白窗框、绿色百叶、窗下花箱；正面两扇，两侧各一扇
  const win = (x, y, z, ry = 0) => {
    const wg = group(x, y, z); wg.rotation.y = ry;
    wg.add(cbox(1.1, 1.1, 0.1, '#ffffff', 0, 0, 0, { r: 0.05 }));
    wg.add(cbox(0.92, 0.92, 0.1, glow('#dff3ff', '#ffe9b8', 0.35, 2.0), 0, 0, 0.02, { r: 0.04, cast: false }));
    wg.add(cbox(0.05, 0.92, 0.12, '#ffffff', 0, 0, 0.03, ns)); wg.add(cbox(0.92, 0.05, 0.12, '#ffffff', 0, 0, 0.03, ns));
    for (const sx of [-1, 1]) { wg.add(cbox(0.3, 1.14, 0.07, '#7fb7a3', sx * 0.72, 0, 0.02, { r: 0.03 })); for (let i = 0; i < 4; i++) wg.add(cbox(0.24, 0.035, 0.08, '#6aa390', sx * 0.72, -0.36 + i * 0.24, 0.03, ns)); }
    wg.add(cbox(1.3, 0.24, 0.3, WOOD, 0, -0.74, 0.14, { r: 0.05 }));
    ['#ff9fbd', '#ffe27a', '#ffffff', '#ff9fbd', '#c9b6f2'].forEach((c, i) => { wg.add(cbox(0.2, 0.2, 0.2, c, -0.48 + i * 0.24, -0.54, 0.16, { r: 0.08 })); wg.add(cbox(0.12, 0.1, 0.12, '#8fd694', -0.42 + i * 0.24, -0.62, 0.24, { r: 0.04 })); });
    g.add(wg);
  };
  win(-1.85, 1.72, hd + 0.06); win(1.85, 1.72, hd + 0.06); win(hw + 0.06, 1.72, 0.2, Math.PI / 2); win(-hw - 0.06, 1.72, 0.2, -Math.PI / 2);
  // 檐下挂一排发光的愿望瓶
  for (let i = 0; i < 7; i++) { const x = -2.4 + i * 0.8; if (Math.abs(x) < 1.1) continue; g.add(cbox(0.012, 0.3, 0.012, '#d9b46a', x, TOP - 0.28, hd + 0.44, ns)); g.add(cbox(0.13, 0.18, 0.13, glow('#fff3c4', ['#ffd76a', '#ff9fbd', '#9fe0c5'][i % 3], 0.5, 2.4), x, TOP - 0.5, hd + 0.44, { r: 0.05, ...ns })); }
  // 烟囱和炊烟
  g.add(box(0.6, 1.9, 0.6, '#e9b9a2', 1.9, TOP + 0.3, -0.7, { r: 0.06 }));
  g.add(box(0.74, 0.16, 0.74, '#d98f7a', 1.9, TOP + 2.2, -0.7, { r: 0.05 }));
  const puffs = [];
  for (let i = 0; i < 3; i++) { const p = cbox(0.34, 0.3, 0.34, mat('#ffffff', { opacity: 0.8 }).clone(), 1.9, 0, -0.7, { r: 0.13, ...ns }); p.userData.k = i / 3; g.add(p); puffs.push(p); }
  // 小花园：白栅栏、踏脚石、信箱、名牌、花丛
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) { const x = sx * (1.3 + i * 0.6); g.add(box(0.12, 0.62, 0.08, '#ffffff', x, 0, hd + 2.3, { r: 0.03 })); g.add(cbox(0.13, 0.13, 0.08, '#ffffff', x, 0.64, hd + 2.3, { r: 0.02, rz: Math.PI / 4 })); }
    g.add(cbox(2.7, 0.07, 0.05, '#ffffff', sx * 2.5, 0.24, hd + 2.3, { r: 0.02 })); g.add(cbox(2.7, 0.07, 0.05, '#ffffff', sx * 2.5, 0.48, hd + 2.3, { r: 0.02 }));
    for (let i = 0; i < 3; i++) { const bx = sx * (1.7 + i * 0.8), bz = hd + 1.2 + (i % 2) * 0.5; g.add(cbox(0.6, 0.44, 0.6, i % 2 ? '#8fd694' : '#a9e3a0', bx, 0.2, bz, { r: 0.18 })); for (let k = 0; k < 3; k++) g.add(cbox(0.14, 0.14, 0.14, ['#ff9fbd', '#ffe27a', '#ffffff'][(i + k) % 3], bx - 0.18 + k * 0.18, 0.46, bz + 0.1 - (k % 2) * 0.2, { r: 0.05 })); }
  }
  for (let i = 0; i < 3; i++) g.add(cyl(0.34, 0.36, 0.06, '#f1e9df', (i % 2 ? 0.14 : -0.14), 0.0, hd + 1.5 + i * 0.62, { seg: 10, cast: false }));
  const sign = group(1.15, 0, hd + 2.5);
  sign.add(box(0.1, 1.1, 0.1, WOOD_D, 0, 0, 0, { r: 0.03 }));
  sign.add(cbox(1.38, 0.56, 0.06, RED, 0, 0.92, 0, { r: 0.1 })); sign.add(cbox(1.26, 0.44, 0.08, '#fff6ea', 0, 0.92, 0.02, { r: 0.07 }));
  const tx = textPlane('诺诺伊的家', { color: '#a53023', height: 0.22, size: 48 }); tx.position.set(0, 0.92, 0.07); sign.add(tx);
  sign.rotation.y = -0.15; g.add(sign);
  const mail = group(-1.1, 0, hd + 2.5);
  mail.add(box(0.08, 0.9, 0.08, WOOD_D, 0, 0, 0, { r: 0.02 })); mail.add(cbox(0.36, 0.26, 0.5, RED, 0, 1.0, 0, { r: 0.1 })); mail.add(cbox(0.04, 0.2, 0.04, '#ffd76a', 0.2, 1.12, 0.1, ns)); mail.add(cbox(0.14, 0.1, 0.03, '#ffd76a', 0.2, 1.2, 0.16, ns));
  g.add(mail);
  g.userData.dyn = [bird, ...puffs];
  g.userData.tick = (time) => {
    bird.rotation.y = Math.sin(time * 0.6) * 0.8;
    for (const p of puffs) { const u = (time * 0.18 + p.userData.k) % 1; p.position.set(1.9 + Math.sin(u * 5) * 0.2 + u * 0.5, TOP + 2.5 + u * 1.8, -0.7); p.scale.setScalar(0.5 + u * 0.9); p.material.opacity = 0.8 * (1 - u); }
  };
  mergeRigidParts(g, { bakeColors: true });
  return g;
}

// ————— 室内 —————
function interior() {
  const g = group();
  const { w, d } = NROOM, x0 = -w / 2, z0 = -d / 2;
  // 屋外垫一大块暖色的地，镜头里不露出海面
  g.add(slab(46, 34, 3, 0.3, '#e9d5c0', 0, -0.36, 0, { bevel: 0.1, cast: false }));
  for (let i = 0; i < 10; i++) g.add(box(w, 0.06, d / 10 - 0.02, i % 2 ? '#e3bd92' : '#dcb388', 0, -0.04, z0 + (i + 0.5) * (d / 10), { cast: false }));
  // 北墙和西墙是整面的；南墙、东墙只留矮矮一截，镜头从东南看进来
  const wall = (ww, hh, dd, x, z) => { g.add(box(ww, hh, dd, WALL, x, 0, z, { r: 0.04 })); g.add(box(ww + 0.02, 0.5, dd + 0.02, TRIM, x, 0, z, { r: 0.04 })); g.add(box(ww + 0.04, 0.08, dd + 0.04, '#ffffff', x, 0.5, z, { r: 0.02, cast: false })); };
  wall(w + 0.6, 3.4, 0.3, 0, z0 - 0.15);
  wall(0.3, 3.4, d + 0.3, x0 - 0.15, 0);
  const leftDoor = ENTRY.x - ENTRY.w / 2, rightDoor = ENTRY.x + ENTRY.w / 2;
  for (const [ww, dd, x, z] of [[0.3, d + 0.3, -x0 + 0.15, 0], [leftDoor - x0, 0.3, (x0 + leftDoor) / 2, -z0 + 0.15], [-x0 - rightDoor, 0.3, (-x0 + rightDoor) / 2, -z0 + 0.15]]) { g.add(box(ww, 0.5, dd, TRIM, x, 0, z, { r: 0.05 })); g.add(box(ww + 0.06, 0.08, dd + 0.06, '#ffffff', x, 0.5, z, { r: 0.03, cast: false })); }
  g.add(box(w + 0.7, 0.16, 0.42, '#d98f7a', 0, 3.4, z0 - 0.15, { r: 0.04 }));
  g.add(box(0.42, 0.16, d + 0.4, '#d98f7a', x0 - 0.15, 3.4, 0, { r: 0.04 }));
  // 北墙：两扇亮着的窗 + 窗帘；一排相框
  for (const x of [-4.8, 3.4]) {
    g.add(cbox(1.5, 1.3, 0.1, '#ffffff', x, 2.0, z0 + 0.04, { r: 0.05 }));
    g.add(cbox(1.3, 1.1, 0.1, glow('#dff3ff', '#ffe9b8', 0.4, 1.8), x, 2.0, z0 + 0.06, { r: 0.04, cast: false }));
    g.add(cbox(0.06, 1.1, 0.12, '#ffffff', x, 2.0, z0 + 0.07, ns)); g.add(cbox(1.3, 0.06, 0.12, '#ffffff', x, 2.0, z0 + 0.07, ns));
    for (const sx of [-1, 1]) g.add(cbox(0.34, 1.5, 0.1, '#ffc2d6', x + sx * 0.82, 2.0, z0 + 0.1, { r: 0.06 }));
    g.add(cbox(2.1, 0.1, 0.14, WOOD_D, x, 2.8, z0 + 0.1, { r: 0.03 }));
  }
  [['#ffe9a8', -0.6, 2.3, 0.5, 0.62], ['#cfe6fb', 0.05, 2.1, 0.42, 0.5], ['#ffc2d6', 0.62, 2.36, 0.4, 0.4]].forEach(([c, x, y, ww, hh]) => {
    g.add(cbox(ww + 0.1, hh + 0.1, 0.06, WOOD_D, x, y, z0 + 0.05, { r: 0.02 }));
    g.add(cbox(ww, hh, 0.06, c, x, y, z0 + 0.065, { r: 0.01, ...ns }));
    g.add(cbox(ww * 0.34, hh * 0.4, 0.06, '#ffffff', x - ww * 0.14, y - hh * 0.08, z0 + 0.07, { r: 0.03, ...ns }));
    g.add(cbox(ww * 0.26, hh * 0.3, 0.06, '#c9412f', x + ww * 0.18, y - hh * 0.12, z0 + 0.07, { r: 0.03, ...ns }));
  });
  // 西墙：一串小彩灯
  for (let i = 0; i < 9; i++) g.add(cbox(0.1, 0.1, 0.1, glow(['#ffd76a', '#ff9fbd', '#9fe0c5'][i % 3], ['#ffd76a', '#ff9fbd', '#9fe0c5'][i % 3], 0.6, 2.4), x0 + 0.06, 2.8 - Math.sin((i / 8) * Math.PI) * 0.28, z0 + 0.8 + i * (d - 1.6) / 8, { r: 0.03, ...ns }));
  // 手作角的墙面收纳：纸样、便签和层板只挂在墙上，不占用脚下的通道。
  const board = group(x0 + 0.07, 1.85, 2.8); board.rotation.y = Math.PI / 2;
  board.add(cbox(1.55, 1.0, 0.06, WOOD_D, 0, 0, 0, { r: 0.04 }));
  board.add(cbox(1.42, 0.86, 0.07, '#d8b78d', 0, 0, 0.015, { r: 0.03 }));
  for (const [x, y, color, tilt] of [[-0.4, 0.14, '#fffdf8', -0.08], [0.05, -0.13, '#cfe6fb', 0.1], [0.44, 0.18, '#ffe9a8', -0.12]]) {
    board.add(cbox(0.32, 0.4, 0.025, color, x, y, 0.065, { rz: tilt, ...ns }));
    board.add(cbox(0.04, 0.04, 0.04, RED, x, y + 0.15, 0.09, { r: 0.012, ...ns }));
  }
  g.add(board);
  // 壁炉上方的圆钟和卧室墙饰，让扩建后的高墙也有生活痕迹。
  const clock = group(1.08, 2.62, z0 + 0.13);
  clock.add(cyl(0.3, 0.3, 0.09, WOOD_D, 0, 0, 0, { seg: 20, rx: Math.PI / 2 }));
  clock.add(cyl(0.25, 0.25, 0.1, '#fffdf8', 0, 0, 0.02, { seg: 20, rx: Math.PI / 2, ...ns }));
  clock.add(cbox(0.035, 0.17, 0.04, WOOD_D, 0, 0.075, 0.08, ns));
  clock.add(cbox(0.16, 0.03, 0.04, WOOD_D, 0.065, 0, 0.08, ns));
  g.add(clock);
  // 隔断一：卧室和客厅之间，下面矮墙、上面一排木格栅，尽头一根立柱
  const px = PARTITION.x, pd = PARTITION.d;
  g.add(box(0.16, 0.9, pd, WALL, px, 0, z0 + pd / 2, { r: 0.03 }));
  g.add(box(0.22, 0.07, pd + 0.06, WOOD, px, 0.9, z0 + pd / 2, { r: 0.02 }));
  for (let i = 0; i < 9; i++) g.add(box(0.07, 1.6, 0.07, WOOD, px, 0.97, z0 + 0.2 + i * (pd - 0.4) / 8, { r: 0.02 }));
  g.add(box(0.2, 0.1, pd + 0.06, WOOD_D, px, 2.57, z0 + pd / 2, { r: 0.02 }));
  g.add(box(0.22, 2.67, 0.22, WOOD_D, px, 0, z0 + pd + 0.1, { r: 0.04 }));
  // 隔断二：客厅和门厅之间的矮书柜，上面摆着绿植和小夜灯
  const { x: bx, z: bz, w: bw, d: bd } = LOW_SHELF;
  g.add(box(bw - 0.1, 0.9, bd - 0.06, '#fff6ea', bx, 0, bz, { r: 0.05 }));
  g.add(box(bw, 0.07, bd, WOOD, bx, 0.9, bz, { r: 0.02 }));
  for (let i = 0; i < 4; i++) { g.add(cbox(0.56, 0.3, 0.04, WALL, bx - 0.96 + i * 0.64, 0.22, bz + 0.23, { r: 0.02 })); for (let k = 0; k < 4; k++) g.add(cbox(0.1, 0.3 - (k % 2) * 0.05, 0.3, ['#ff9fbd', '#8fd0f5', '#ffe27a', '#b9a4f2'][(i + k) % 4], bx - 1.16 + i * 0.64 + k * 0.12, 0.62, bz + 0.02, { r: 0.015 })); }
  // 门厅：门垫
  g.add(cbox(1.5, 0.04, 0.9, '#ff9fbd', ENTRY.x, 0.04, -z0 - 0.7, { r: 0.1, cast: false }));
  g.add(cbox(1.2, 0.045, 0.6, '#ffe9f0', ENTRY.x, 0.04, -z0 - 0.7, { r: 0.08, cast: false }));
  mergeStatic(g, [], { bakeColors: true });
  return g;
}

// 本屋专用的矮家具。复用现有材质和几何体，不增加图片或额外光源。
const HOME_BUILD = {
  wardrobe() {
    const g = group();
    g.add(box(1.5, 2.0, 0.65, '#fff6ea', 0, 0, 0, { r: 0.06 }));
    g.add(box(1.58, 0.09, 0.7, WOOD, 0, 2.0, 0, { r: 0.03 }));
    for (const sx of [-1, 1]) {
      g.add(box(0.67, 1.68, 0.05, '#c9ded0', sx * 0.36, 0.15, 0.335, { r: 0.03 }));
      g.add(cbox(0.06, 0.18, 0.06, WOOD_D, sx * 0.09, 1.0, 0.38, { r: 0.02 }));
    }
    g.add(box(0.65, 0.26, 0.46, '#e9b9a2', -0.3, 2.09, 0, { r: 0.05 }));
    g.add(cbox(0.32, 0.03, 0.24, '#fff6ea', -0.3, 2.36, 0, ns));
    return g;
  },
  ottoman() {
    const g = group();
    for (const x of [-0.6, 0.6]) g.add(box(0.1, 0.2, 0.38, WOOD_D, x, 0, 0, { r: 0.025 }));
    g.add(box(1.5, 0.28, 0.55, '#c9ded0', 0, 0.15, 0, { r: 0.09 }));
    g.add(box(0.42, 0.05, 0.5, '#fff6ea', 0.35, 0.43, 0, { r: 0.025 }));
    return g;
  },
  sideboard() {
    const g = group();
    g.add(box(2.0, 0.85, 0.65, '#fff6ea', 0, 0, 0, { r: 0.05 }));
    g.add(box(2.08, 0.09, 0.72, WOOD, 0, 0.85, 0, { r: 0.03 }));
    for (const x of [-0.66, 0, 0.66]) {
      g.add(box(0.58, 0.62, 0.035, '#c9ded0', x, 0.12, 0.34, { r: 0.025 }));
      g.add(cbox(0.15, 0.035, 0.04, WOOD_D, x, 0.61, 0.37, { r: 0.01 }));
    }
    for (const [x, c] of [[-0.64, '#ffb3cb'], [-0.35, '#cfe6fb']]) {
      g.add(cyl(0.11, 0.11, 0.26, c, x, 0.94, 0, { seg: 10 }));
      g.add(cyl(0.12, 0.12, 0.035, WOOD_D, x, 1.2, 0, { seg: 10 }));
    }
    for (let i = 0; i < 3; i++) g.add(cyl(0.22, 0.22, 0.025, '#ffffff', 0.47, 0.94 + i * 0.025, 0.02, { seg: 12 }));
    return g;
  },
  materialChest() {
    const g = group();
    g.add(box(1.7, 0.64, 0.65, WOOD, 0, 0, 0, { r: 0.05 }));
    g.add(box(1.78, 0.08, 0.71, '#fff6ea', 0, 0.64, 0, { r: 0.04 }));
    for (const x of [-0.55, 0, 0.55]) {
      g.add(box(0.48, 0.4, 0.04, '#e9dcc6', x, 0.12, 0.345, { r: 0.025 }));
      g.add(cbox(0.2, 0.09, 0.055, '#fff6ea', x, 0.37, 0.375, { r: 0.018 }));
    }
    return g;
  },
  teaTable() {
    const g = buildDecor('dining');
    for (const [x, z, c] of [[-0.44, 0.34, '#cfe6fb'], [0.42, -0.34, '#ffe9a8']]) {
      g.add(cyl(0.12, 0.12, 0.025, '#fff6ea', x, 0.855, z, { seg: 12 }));
      g.add(cyl(0.075, 0.065, 0.12, c, x, 0.88, z, { seg: 10 }));
      g.add(cyl(0.056, 0.056, 0.012, '#aa7756', x, 0.997, z, { seg: 10, ...ns }));
    }
    g.add(cbox(0.35, 0.04, 0.25, '#c9ded0', -0.39, 0.87, -0.36, { r: 0.015, ry: -0.18 }));
    return g;
  },
};

// 家具摆放：[家具 id, x, z, 朝向, 缩放, 抬高]（坐标相对房间中心）
const LAYOUT = [
  // 卧室（西北）：床和梳妆台靠墙，隔断末端到门厅留出通道。
  ['bed', -5.7, -3.8, 0, 1.0], ['n_crane', -6.1, -4.4, 0.5, 0.7, 0.72], ['n_momo', -5.2, -3.3, -0.3, 0.6, 0.66],
  ['n_lamp', -4.0, -4.9, 0, 1.2, 0], ['vanity', -2.4, -4.85, 0, 0.9], ['n_mobile', -6.5, -1.5, 0.4, 1.0],
  ['wardrobe', -6.55, -0.25, Math.PI / 2, 1.0], ['ottoman', -3.4, -1.15, 0, 1.0],
  ['rug', -3.75, -2.55, Math.PI / 2, 0.83],
  // 客厅（东北）：茶几与沙发之间可走，书架靠东墙，中央不再被书架堵住。
  ['rug', 3.4, -2.2, 0, 1.0], ['sofa', 3.4, -4.7, 0, 1.0], ['coffee', 3.4, -2.2, 0, 0.95], ['n_bean', 5.7, -1.4, -0.9, 0.95], ['n_momo', 2.3, -4.7, 0.2, 0.5, 0.5],
  ['bookshelf', 6.55, -3.7, -Math.PI / 2, 0.9], ['floorlamp', 5.6, -4.9, 0, 1.0], ['fireplace', 0.15, -5.1, 0, 0.82], ['plant', 1.48, -4.95, 0, 0.75], ['plant', LOW_SHELF.x + 1.0, LOW_SHELF.z, 0, 0.7, 0.97], ['n_lamp', LOW_SHELF.x - 0.8, LOW_SHELF.z, 0, 0.8, 0.97],
  // 工作间（西南）：屏风移到左侧，椅子与工作台之间留出空间。
  ['n_bench', -6.3, 2.8, Math.PI / 2, 1.0], ['n_shelf', -6.55, 4.4, Math.PI / 2, 1.0], ['n_screen', -3.4, 1.25, 0, 1.0], ['n_crane', -3.5, 4.95, 2.4, 0.6, 0.72], ['chair', -4.4, 3.4, -Math.PI / 2, 0.9],
  ['materialChest', -3.1, 5.0, Math.PI, 1.0], ['rug', -4.8, 3.15, Math.PI / 2, 1.0],
  // 茶餐角（东南）：填满原先的大块空地，桌边和门厅之间仍留出整条宽通道。
  ['rug', 3.55, 3.7, 0, 1.28], ['teaTable', 3.45, 3.65, Math.PI / 2, 1.0],
  ['sideboard', 6.5, 3.75, -Math.PI / 2, 1.0], ['plant', 6.25, 2.1, 0, 0.85],
  ['floorlamp', 1.95, 4.95, 0, 0.88], ['catbed', 5.5, 5.0, 0, 0.75],
];
// 碰撞取实际模型的世界包围盒，跟随位置、缩放和旋转，避免挪家具后留下隐形墙。
// 地毯、床上的玩偶和轻小摆件不占用走路空间。
const SOLID_FURNITURE = new Set(['bed', 'vanity', 'sofa', 'coffee', 'n_bean', 'bookshelf', 'n_bench', 'n_shelf', 'n_screen', 'chair', 'wardrobe', 'ottoman', 'fireplace', 'materialChest', 'teaTable', 'sideboard']);

export function installNonoyHome(game) {
  const town = game.town, { x: hx, z: hz, w: hw, d: hd } = NHOME, { cx, cz, w, d } = NROOM;
  // —— 岛上的小屋：先把这块地上原来的树和灌木挪走 ——
  const inLot = (x, z) => x > hx - hw / 2 - 2.2 && x < hx + hw / 2 + 2.2 && z > hz - hd / 2 - 1.2 && z < hz + hd / 2 + 4.2;
  for (const o of town.scene.children.filter((c) => c.isGroup && c.position.y < 1 && inLot(c.position.x, c.position.z))) town.scene.remove(o);
  town.circles = town.circles.filter((c) => !inLot(c.x, c.z));
  const nhomeExterior = cottage();
  nhomeExterior.userData.staticScenery = true;
  town.place(nhomeExterior, hx, hz, 0);
  town.addRect(hx - hw / 2 - 0.3, hx + hw / 2 + 0.3, hz - hd / 2 - 0.3, hz + hd / 2 + 0.4, 'live');
  for (const sx of [-1, 1]) town.addRect(hx + (sx > 0 ? 1.1 : -3.9), hx + (sx > 0 ? 3.9 : -1.1), hz + hd / 2 + 2.2, hz + hd / 2 + 2.4, 'live');
  const door = { x: hx, z: hz + hd / 2 + 1.1 }, inDoor = { x: cx + ENTRY.x, z: cz + d / 2 - 0.5 };
  town.inter.push({ id: 'nhomeDoor', x: door.x, z: door.z, r: 1.7, prio: 0.3, label: '拜访 诺诺伊的家', sub: () => (nonoyAtHome() ? '诺诺伊在家' : '诺诺伊白天在大纸鹤那边，屋里可以随便看看'),
    act: () => game.travelTo(ZONE, inDoor.x, inDoor.z - 0.9, '来到了诺诺伊的家'), marker: town.marker(door.x, 6.4, door.z - 1.2, RED) });

  // —— 室内：单独的一块区域 ——
  town.place(interior(), cx, cz, 0);
  const ticks = [];
  for (const [id, x, z, ry = 0, sc = 1, y = 0] of LAYOUT) {
    const m = HOME_BUILD[id] ? HOME_BUILD[id]() : buildDecor(id);
    mergeRigidParts(m, { bakeColors: true });
    m.userData.decorId = id;
    m.userData.nonoyFurniture = true;
    m.scale.setScalar(sc);
    m.position.set(cx + x, y, cz + z);
    m.rotation.y = ry;
    town.scene.add(m);
    if (SOLID_FURNITURE.has(id)) {
      const bounds = new THREE.Box3().setFromObject(m);
      town.addRect(bounds.min.x, bounds.max.x, bounds.min.z, bounds.max.z, 'live');
    }
    if (m.userData.tick) ticks.push(m.userData.tick);
  }
  town.ticks.push((time, dt) => { if (town.zone === ZONE) for (const f of ticks) f(time, dt); });
  town.rooms[ZONE] = { x0: cx - w / 2 + 0.45, x1: cx + w / 2 - 0.5, z0: cz - d / 2 + 0.45, z1: cz + d / 2 + 0.2 };
  const R = (x0, x1, z0, z1) => town.addRect(cx + x0, cx + x1, cz + z0, cz + z1, 'live');
  R(-w / 2, ENTRY.x - ENTRY.w / 2, d / 2 - 0.1, d / 2 + 0.4); R(ENTRY.x + ENTRY.w / 2, w / 2, d / 2 - 0.1, d / 2 + 0.4);
  R(LOW_SHELF.x - LOW_SHELF.w / 2, LOW_SHELF.x + LOW_SHELF.w / 2, LOW_SHELF.z - LOW_SHELF.d / 2, LOW_SHELF.z + LOW_SHELF.d / 2);
  R(PARTITION.x - 0.11, PARTITION.x + 0.11, -d / 2, -d / 2 + PARTITION.d + 0.21);
  town.inter.push({ id: 'nhomeExit', x: inDoor.x, z: inDoor.z + 0.5, r: 1.3, label: '出门 · 回花愿小镇', act: () => game.travelTo('town', door.x, door.z + 0.9, '回到了花愿小镇'), marker: town.marker(inDoor.x, 2.4, inDoor.z + 0.9, '#7fc4f5') });
  // 指路箭头：从别的区域要来这里 / 从这里要去别处
  DOORS.town[ZONE] = { x: door.x, z: door.z };
  DOORS.home[ZONE] = DOORS.home.town; DOORS.house[ZONE] = DOORS.house.town;
  if (DOORS.build) DOORS.build[ZONE] = DOORS.build.town || { x: 0, z: 32 };
  DOORS[ZONE] = { town: { x: inDoor.x, z: inDoor.z + 0.4 }, home: { x: inDoor.x, z: inDoor.z + 0.4 }, house: { x: inDoor.x, z: inDoor.z + 0.4 }, build: { x: inDoor.x, z: inDoor.z + 0.4 } };

  // —— 诺诺伊的作息：晚上回家，白天去大纸鹤那边。暖暖就在她旁边时先不动，免得人突然消失 ——
  installNonoyHome.schedule = () => {
    const ref = visitors.nonoy;
    if (!ref) return;
    const HOME_SPOT = { x: cx + 1.25, z: cz + 0.1 };
    const reroute = home => {
      const marker = game.ui._tempGuide;
      const tracked = marker?.visitorId === ref.def.id && marker.source === S && marker.track === S.settings.track;
      const walking = town.moveTo?.visitorId === ref.def.id || town.moveTo?.hit?.id === ref.it.id;
      if (walking) town.moveTo = null;
      if (tracked || walking) game.ui.toast(home ? '诺诺伊回家了，去西南的小红屋找她吧。' : '诺诺伊出门了，她在大纸鹤旁。');
    };
    const move = (home) => {
      const p = home ? HOME_SPOT : ref.day;
      ref.def.x = p.x; ref.def.z = p.z; ref.def.home = home; ref.def.zone = home ? ZONE : 'town';
      ref.ch.root.position.set(p.x, 0, p.z);
      ref.it.x = p.x; ref.it.z = p.z + 0.9; ref.it.zone = ref.def.zone;
      if (ref.collider) { ref.collider.x = p.x; ref.collider.z = p.z; }
      ref.mk.position.x = p.x; ref.mk.position.z = p.z;
      bus.emit('canon');
    };
    move(scheduledHome());
    town.ticks.push(() => {
      const home = scheduledHome();
      if (home === ref.def.home) return;
      if (town.zone === (ref.def.zone || 'town') && Math.hypot(town.pos.x - ref.def.x, town.pos.z - ref.def.z) < 9) return;
      move(home);
      reroute(home);
    });
  };
}

// ——— 第 32 组：诺诺伊亲密互动与共同回忆 ———
// 只写本机偏好与回忆进度（localStorage），不新增存档字段；亲密度沿用 S.live.nonoy.love。
// 奖励都只在首次达成时发一次，重看回忆不会重复领取。
const NONO_KEY = 'nikki-nono-slices-v1';
bus.on('reset', () => { try { globalThis.localStorage?.removeItem(NONO_KEY); } catch { /* ignore */ } });
export const NONO_MODES = [
  { id: 'hands', label: '一起动手', line: '她把扳手递给你：那就一起把这盏灯修好。手上有点忙，心里反而安静。' },
  { id: 'quiet', label: '安静陪着', line: '她在工作台前忙，你在旁边坐着。窗外有风，屋里只有很轻的金属声。' },
  { id: 'talk', label: '说说话', line: '她放下手里的纸样，认真听你讲今天的小事。' },
];
export const NONO_TOPICS = [
  { id: 'work', label: '今天修了什么', reply: '大纸鹤的翅膀轴终于顺了。你要不要听听看？现在扇起来，只剩下风声。' },
  { id: 'wish', label: '最近的愿望', reply: '我的愿望很小：希望妈妈醒来时，能看见我把家收拾得很好。' },
  { id: 'town', label: '小镇里的见闻', reply: '你今天路过后院了吧？我闻到面包香了。下次带我一起去看看。' },
];
export const NONO_STORY = [
  { id: 'note', title: '第一张便签', lines: ['门缝下压着一张对折的便签，是诺诺伊的字。', '“工具借你的那把，我磨了磨。别急着还，先用着。”', '便签背面画着一只歪歪扭扭的小纸鹤。'] },
  { id: 'lamp', title: '留一盏灯的约定', lines: ['诺诺伊把工作台旁的灯往你那边挪了挪。', '“你晚上来的时候，这里会亮着。不是等你来修什么，只是让你知道，有人在。”', '她说完就低头继续磨零件，耳朵有点红。'] },
  { id: 'sea', title: '等大纸鹤修好', lines: ['“等大纸鹤修好，第一趟我想载你去看海。”诺诺伊说。', '她把一张皱皱的海边风景画压在工具箱下面。', '“不是任务，也不是委托。就是……想和你一起去看。”'] },
];
export const NONO_GIFT_QUESTIONS = [
  { q: '她修东西时哼的歌，更像哪一种？', options: [{ id: 'tea', label: '慢慢的热茶香' }, { id: 'tools', label: '黄铜齿轮的节拍' }] },
  { q: '忙完一天，她最想留下的是什么？', options: [{ id: 'tea', label: '一杯还温着的茶' }, { id: 'crane', label: '一只折好的纸鹤' }] },
  { q: '她看你的照片时，最先注意的是？', options: [{ id: 'tea', label: '照片里有没有坐下的位置' }, { id: 'garden', label: '背景里有没有花' }] },
];
const GIFT_VERDICT = {
  tea: { name: '温热与安静', line: '她最喜欢的是“不赶时间的陪伴”：一杯温茶、一张能坐下的椅子、有人愿意留下来。' },
  tools: { name: '黄铜与齿轮', line: '她喜欢可以一起动手的小事：工具、零件、修好一件东西之后相视一笑。' },
  crane: { name: '纸鹤与心愿', line: '她喜欢把愿望折进纸里：纸鹤、便签、压在工具箱下面的风景画。' },
  garden: { name: '花与家', line: '她喜欢家里有一点会生长的东西：花箱、窗台、还有被认真摆好的小角落。' },
};
const NONO_MOMENTS = [
  { id: 'tea-corner', name: '茶角的光', place: '茶餐角', lines: (clock) => clock >= .72 || clock < .06 ? ['夜里，茶角的小灯只开了一盏。', '诺诺伊把杯子推到你手边：“凉的慢，正好。”'] : ['午后，茶角的杯子映着窗外的光。', '她讲起仓库里的梦境瓶，声音轻轻的，怕吵醒什么。'] },
  { id: 'fireplace', name: '壁炉边的手艺', place: '壁炉', lines: () => ['壁炉烧得正暖，诺诺伊把磨好的零件摊在地毯上。', '“你看，这个齿轮咬合的时候，会有一声很轻的咔哒。”'] },
  { id: 'bedroom', name: '卧室里的纸鹤', place: '卧室', lines: (clock) => clock >= .72 || clock < .06 ? ['卧室只剩床头灯。', '她把缝歪的纸鹤放在枕边：“明天再修，今天先睡。”'] : ['午前的卧室很亮，纸鹤的影子落在床单上。', '“这只针脚歪了。”她笑了笑，“不过我很喜欢。”'] },
];
const readNonoRaw = () => {
  try { const raw = globalThis.localStorage?.getItem(NONO_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
};
const writeNonoRaw = (value) => {
  try { globalThis.localStorage?.setItem(NONO_KEY, JSON.stringify(value)); return true; } catch { return false; }
};
export const nonoDayKey = (now = Date.now()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function nonoState() {
  const raw = readNonoRaw(), s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const text = (v) => typeof v === 'string' ? v : '';
  const list = (v) => Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 24) : [];
  const num = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
  return {
    version: 1,
    mode: NONO_MODES.some((m) => m.id === s.mode) ? s.mode : '',
    talks: { day: text(s.talks?.day), topic: text(s.talks?.topic) },
    story: { step: num(s.story?.step, 3), lastDay: text(s.story?.lastDay) },
    gift: { answers: list(s.gift?.answers).slice(0, 3), solved: !!s.gift?.solved, verdict: text(s.gift?.verdict) },
    moments: list(s.moments),
    sit: { day: text(s.sit?.day), best: num(s.sit?.best, 3600) },
    shared: { day: text(s.shared?.day) },
    visits: num(s.visits, 9999),
  };
}
export function nonoSaveState(state) {
  writeNonoRaw(state);
  bus.emit('nonoySlicesChanged', state);
  return state;
}
export function nonoStage(love = 0, doneEvents = 0, storyStep = 0) {
  const score = (love >= 12 ? 2 : love >= 2 ? 1 : 0) + (doneEvents >= 3 ? 2 : doneEvents >= 1 ? 1 : 0) + (storyStep >= 3 ? 2 : storyStep >= 1 ? 1 : 0);
  const stage = score >= 5 ? 3 : score >= 3 ? 2 : score >= 1 ? 1 : 0;
  return { stage, name: ['刚认识的邻居', '会来敲门的朋友', '放在心上的伙伴', '一起过日子的家人'][stage], score };
}
export function nonoStoryGate(state, today) {
  if (state.story.step >= 3) return { ok: false, done: true, reason: '这段小故事已经讲完了，可以随时重看。' };
  if (state.story.lastDay === today) return { ok: false, done: false, reason: '今天先到这里，明天再来，也许会有新的便签。' };
  return { ok: true, done: false, reason: '' };
}
export function nonoGiftVerdict(answers = []) {
  const count = {};
  NONO_GIFT_QUESTIONS.forEach((question, index) => {
    const option = question.options.find((item) => item.id === answers[index]);
    if (option) count[option.id] = (count[option.id] || 0) + 1;
  });
  const ranked = Object.entries(count).sort((a, b) => b[1] - a[1]);
  return ranked.length ? ranked[0][0] : '';
}
export function nonoTopicReply(topicId, mode) {
  const topic = NONO_TOPICS.find((item) => item.id === topicId);
  if (!topic) return '';
  const extra = mode === 'hands' ? '她一边说，一边把工具往你手边推。' : mode === 'quiet' ? '说完，她把声音放得更轻，像怕惊动窗外的风。' : '她看着你，等你说下一句。';
  return `${topic.reply} ${extra}`;
}
export function nonoMomentLines(id, clock = .5) {
  const moment = NONO_MOMENTS.find((item) => item.id === id);
  return moment ? moment.lines(clock) : [];
}
export function nonoTodayNews(env = {}) {
  const seasonName = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }[env.season] || '这';
  const part = env.night ? '晚上' : '白天';
  const crop = env.topCropName ? `你今天收的${env.topCropName}` : '你今天的收获';
  const dish = env.topDishName ? `，还做了${env.topDishName}` : '';
  return `${part}的风里有${seasonName}季的味道。她听你说起${crop}${dish}，眼睛弯起来：“下次也让我尝一口吧。不是委托，就是想尝尝你的手艺。”`;
}
export function nonoSlicesFacts() {
  const state = nonoState();
  const love = S.live?.nonoy?.love || 0;
  const events = S.live?.companion?.events || {};
  const doneEvents = ['tea', 'corner', 'photo'].filter((id) => events[id]?.status === 'done');
  return { state, love, max: LOVE_MAX, doneEvents, stage: nonoStage(love, doneEvents.length, state.story.step), moments: state.moments, gift: state.gift };
}
function nonoIdentity() {
  if (!S.live.nonoy || typeof S.live.nonoy !== 'object') S.live.nonoy = { love: 0, last: '', got: [] };
  if (!Number.isInteger(S.live.nonoy.love)) S.live.nonoy.love = 0;
  return S.live.nonoy;
}
function nonoGainLove(game, amount = 1) {
  const identity = nonoIdentity();
  const before = identity.love;
  identity.love = Math.min(LOVE_MAX, identity.love + amount);
  save();
  if (identity.love > before) game.ui?.toast(`诺诺伊亲密度 +${identity.love - before} · ${identity.love}/${LOVE_MAX}`, { kind: 'live-reward' });
}
const cropName = (id) => ({ radish: '樱桃萝卜', strawberry: '奶油草莓', wheat: '金穗小麦', pumpkin: '小南瓜', sunflower: '向日葵', moonflower: '月见花', blueberry: '冰晶蓝莓', cotton: '暖绒棉花', tulip: '郁金香', lavender: '浅紫薰衣草', apple: '红富士苹果', orange: '蜜柑', peach: '水蜜桃', cherry: '红樱桃' }[id] || '');
const dishName = (key) => ({
  strawberry_tart: '草莓鲜果挞', pumpkin_soup: '奶油南瓜浓汤', egg_custard: '田园蒸蛋羹', milk_pudding: '鲜奶布丁', apple_pancake: '苹果奶香薄饼',
  radish_omelet: '萝卜煎蛋饼', orange_marmalade: '蜜柑果酱吐司', peach_cobbler: '蜜桃烤酥派', blueberry_muffin: '蓝莓流心玛芬', cherry_clafoutis: '樱桃克拉芙蒂',
  sunflower_bread: '葵花籽全麦包', moonflower_jelly: '月见花露冻', honey_sponge: '百花蜜海绵糕', butter_cookies: '牧场黄油曲奇', herb_quiche: '田园香草咸派',
  caramel_flan: '焦糖烤布蕾', berry_parfait: '双莓果园芭菲', pumpkin_pie: '金秋南瓜甜派', peach_tea_cake: '蜜桃红茶蛋糕', citrus_tart: '柑橘阳光挞',
  truffle_risotto: '松露奶油烩饭', royal_souffle: '云朵舒芙蕾', orchard_platter: '四季果园拼盘', starlight_feast: '星光牧场盛宴',
}[String(key || '').split(':')[0]] || '');
export const nonoSlicesActions = {
  pickMode(game, id) {
    const mode = NONO_MODES.find((item) => item.id === id);
    if (!mode) return { ok: false, line: '' };
    const state = nonoState();
    state.mode = id;
    nonoSaveState(state);
    return { ok: true, line: mode.line };
  },
  talk(game, topicId) {
    const state = nonoState(), today = nonoDayKey();
    if (state.talks.day === today) return { ok: false, line: '今天已经聊过了，明天再来听她讲新的故事。' };
    const line = nonoTopicReply(topicId, state.mode);
    if (!line) return { ok: false, line: '' };
    state.talks = { day: today, topic: topicId };
    state.visits += 1;
    nonoSaveState(state);
    nonoGainLove(game, 1);
    return { ok: true, line };
  },
  advanceStory(game) {
    const state = nonoState(), today = nonoDayKey(), gate = nonoStoryGate(state, today);
    if (!gate.ok) return gate;
    const step = state.story.step;
    state.story = { step: step + 1, lastDay: today };
    nonoSaveState(state);
    if (step + 1 >= NONO_STORY.length) {
      S.decor.n_lamp = (S.decor.n_lamp || 0) + 1;
      bus.emit('decorChanged');
      nonoGainLove(game, 1);
      game.ui?.toast('收下诺诺伊的纪念灯「星光小夜灯」', { kind: 'live-reward' });
    }
    return { ok: true, done: step + 1 >= NONO_STORY.length, story: NONO_STORY[step] };
  },
  askGift(game, index, optionId) {
    const state = nonoState();
    if (state.gift.solved) return { ok: false, line: '她已经把喜欢的东西告诉过你了。' };
    const question = NONO_GIFT_QUESTIONS[index];
    if (!question || !question.options.some((item) => item.id === optionId)) return { ok: false, line: '' };
    const answers = state.gift.answers.slice();
    answers[index] = optionId;
    state.gift.answers = answers.filter(Boolean).slice(0, 3);
    if (state.gift.answers.length === 3) state.gift.verdict = nonoGiftVerdict(state.gift.answers);
    nonoSaveState(state);
    return { ok: true, complete: state.gift.answers.length === 3, verdict: state.gift.verdict };
  },
  claimGift(game) {
    const state = nonoState();
    if (state.gift.solved) return { ok: false, line: '这份偏好已经记住了。' };
    if (state.gift.answers.length < 3) return { ok: false, line: '还有想问的事没问完。' };
    const verdict = nonoGiftVerdict(state.gift.answers);
    state.gift.solved = true;
    state.gift.verdict = verdict;
    nonoSaveState(state);
    const hit = verdict === 'tea';
    if (hit) S.decor.n_bean = (S.decor.n_bean || 0) + 1;
    if (hit) bus.emit('decorChanged');
    nonoGainLove(game, hit ? 2 : 1);
    const copy = GIFT_VERDICT[verdict] || { name: '小小的温暖', line: '她喜欢的是你愿意花时间听她说话。' };
    return { ok: true, hit, name: copy.name, line: copy.line, gift: hit ? 'n_bean' : '' };
  },
  playMoment(game, id) {
    const state = nonoState();
    const moment = NONO_MOMENTS.find((item) => item.id === id);
    if (!moment) return { ok: false, lines: [] };
    const lines = nonoMomentLines(id, S.clock || .5);
    const first = !state.moments.includes(id);
    if (first) state.moments = [...state.moments, id].slice(-20);
    nonoSaveState(state);
    const character = visitors.nonoy?.ch;
    if (character) { character.setPose('cheer'); setTimeout(() => { try { character.setPose('idle'); } catch (error) { /* 演出结束后复位 */ } }, 1200); }
    return { ok: true, lines, first };
  },
  finishSit(game, seconds) {
    const state = nonoState(), safe = Math.max(0, Math.min(3600, Math.round(seconds)));
    state.sit = { day: nonoDayKey(), best: Math.max(state.sit.best, safe) };
    nonoSaveState(state);
    return { ok: true, seconds: safe, long: safe >= 8, line: safe >= 8 ? '你们谁都没说话，但坐着坐着，肩膀就靠到一起了。' : '她看你站起来，也笑着收好手里的东西。' };
  },
  shareToday(game) {
    const state = nonoState(), today = nonoDayKey();
    if (state.shared.day === today) return { ok: false, line: '今天的见闻已经讲过了，明天再讲一件吧。' };
    const crops = Object.entries(S.crops || {}).sort((a, b) => b[1] - a[1]);
    const dishes = Object.entries(S.homestead?.dishes || {}).sort((a, b) => b[1] - a[1]);
    const line = nonoTodayNews({
      season: game.town.seasons?.current || 'spring',
      night: (S.clock || 0) >= .72 || (S.clock || 0) < .06,
      topCropName: crops[0] ? cropName(crops[0][0]) : '',
      topDishName: dishes[0] ? dishName(dishes[0][0]) : '',
    });
    state.shared.day = today;
    state.visits += 1;
    nonoSaveState(state);
    nonoGainLove(game, 1);
    return { ok: true, line };
  },
};
// 阶段纪念物：关系每往前一段，屋里就多一件只属于两个人的小东西。
export function nonoySouvenirModel(stage = 0) {
  const model = group();
  model.name = 'nonoy-souvenir';
  model.userData.nonoySouvenir = stage;
  if (stage >= 1) {
    const frame = group();
    frame.add(cbox(0.5, 0.62, 0.06, '#c99d77', 0, 0.42, 0, { r: 0.03 }));
    frame.add(cbox(0.4, 0.5, 0.05, '#fff6ea', 0, 0.42, 0.035, { r: 0.02, cast: false }));
    frame.add(cbox(0.26, 0.16, 0.02, '#ff9fbd', 0, 0.55, 0.065, { r: 0.03, cast: false }));
    frame.add(cbox(0.26, 0.14, 0.02, '#cfe6fb', 0, 0.38, 0.065, { r: 0.03, cast: false }));
    model.add(frame);
  }
  if (stage >= 2) {
    const crane = group(0.42, 0.3, 0.06);
    crane.add(cbox(0.42, 0.06, 0.04, '#ffffff', 0, 0.2, 0, { r: 0.02, rz: 0.5 }));
    crane.add(cbox(0.42, 0.06, 0.04, '#ffffff', 0.02, 0.2, 0, { r: 0.02, rz: -0.5 }));
    crane.add(cbox(0.06, 0.34, 0.05, '#ffffff', 0, 0, 0, { r: 0.015 }));
    model.add(crane);
  }
  if (stage >= 3) {
    model.add(cyl(0.05, 0.06, 0.3, '#d9b46a', -0.4, 0.15, 0, { seg: 8 }));
    model.add(cyl(0.2, 0.16, 0.14, glow('#fff3c4', '#ffd76a', .3, 2.0), -0.4, 0.36, 0, { seg: 14, cast: false }));
  }
  return model;
}

// ——— 第 32 组面板：手作暖纸卡片，每张卡单独建，避免深层嵌套 ———
const NONO_ICON = { hands: 'hammer', quiet: 'tea', talk: 'chat', work: 'gear', wish: 'sparkles', town: 'mapPin' };
const NONO_MOMENT_ART = { 'tea-corner': 'day-tea', fireplace: 'moment-fire', bedroom: 'moment-bed' };
function nonoActionRow(buttons) {
  return h('div', { class: 'row cn-act' }, ...buttons);
}
function nonoBentoHead(icon, title, badgeText = '') {
  return h('div', { class: 'nono-bento-head' },
    h('h4', {}, svg(icon), title),
    badgeText ? h('span', { class: 'nono-bento-badge' }, badgeText) : null);
}
function nonoTodayCard(game, state, render) {
  const modes = NONO_MODES.map((mode) => h('button', {
    type: 'button', class: 'btn alt sm' + (state.mode === mode.id ? ' on' : ''), 'aria-pressed': String(state.mode === mode.id), 'data-nono-mode': mode.id,
    onclick: () => { audio.init(); audio.sfx('tab'); const result = nonoSlicesActions.pickMode(game, mode.id); game.ui.toast(result.line, { life: 4200 }); render(); },
  }, svg(NONO_ICON[mode.id]), mode.label));
  const modeLine = state.mode ? NONO_MODES.find((mode) => mode.id === state.mode)?.line : '你还没决定今天怎么陪她。相处方式没有对错，只决定她记住的是哪一种温暖。';
  const modeRow = nonoActionRow(modes);
  const curModeLabel = state.mode ? NONO_MODES.find((mode) => mode.id === state.mode)?.label : '待选择';
  const modeCard = h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('heart', '今天的相处方式', curModeLabel), modeRow, faceSay(npcIco('nonoy'), modeLine));

  const today = nonoDayKey(), talked = state.talks.day === today, shared = state.shared.day === today;
  const topics = NONO_TOPICS.map((topic) => h('button', {
    type: 'button', class: 'btn alt sm' + (talked && state.talks.topic === topic.id ? ' on' : ''), 'data-nono-topic': topic.id,
    disabled: talked, 'aria-pressed': String(talked && state.talks.topic === topic.id),
    onclick: () => { audio.init(); audio.sfx('click'); const result = nonoSlicesActions.talk(game, topic.id); game.ui.toast(result.line, { life: 5200 }); render(); },
  }, svg(NONO_ICON[topic.id]), topic.label));
  const talkRow = nonoActionRow(topics);
  // 聊过以后把她那句话留在卡片里，弹窗一闪而过也能回头看。
  const talkNote = talked && state.talks.topic ? faceSay(npcIco('nonoy'), nonoTopicReply(state.talks.topic, state.mode))
    : h('p', { class: 'fine' }, '一天一次，聊完她会记住你今天的声音。');
  const talkCard = h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('chat', '今天想聊的话题', talked ? '明天再聊' : '每日一叙'), talkNote, talkRow);

  const shareNote = h('p', { class: 'fine' }, shared ? '她记下了，明天再讲一件。' : '她会认真听你说完，不把它当成委托。');
  const shareBtn = h('button', {
    type: 'button', class: 'btn gold sm', 'data-nono-share': '', disabled: shared,
    onclick: () => { audio.init(); audio.sfx('click'); const result = nonoSlicesActions.shareToday(game); game.ui.toast(result.line, { life: 5600 }); render(); },
  }, shared ? '今天讲过了' : '说说今天');
  const shareCard = h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('mail', '分享今天的见闻', shared ? '今日已记 ✓' : '随时可讲'), shareNote, shareBtn);

  const sitStatus = h('span', { class: 'nono-sit-status', 'data-nono-sit-status': '' }, '还没坐下');
  const sitBtn = h('button', {
    type: 'button', class: 'btn alt sm', 'data-nono-sit': '', 'aria-pressed': String(!!game.__nonoSitTimer),
    onclick: () => {
      audio.init(); audio.sfx('click');
      if (game.__nonoSitTimer) {
        const seconds = (Date.now() - game.__nonoSitStart) / 1000;
        clearInterval(game.__nonoSitTimer); game.__nonoSitTimer = null; sitBtn.textContent = '再坐一会儿'; sitBtn.setAttribute('aria-pressed', 'false');
        const result = nonoSlicesActions.finishSit(game, seconds);
        sitStatus.textContent = `${result.seconds} 秒 · ${result.line}`;
        game.ui.toast(result.line, { life: 4200 });
      } else {
        game.__nonoSitStart = Date.now(); sitStatus.textContent = '坐下了…随时可以结束'; sitBtn.textContent = '结束陪坐'; sitBtn.setAttribute('aria-pressed', 'true');
        game.__nonoSitTimer = setInterval(() => { sitStatus.textContent = `坐下了 ${Math.floor((Date.now() - game.__nonoSitStart) / 1000)} 秒 · 随时可以结束`; }, 500);
      }
    },
  }, game.__nonoSitTimer ? '结束陪坐' : '坐下');
  const sitRow = h('div', { class: 'row' }, sitBtn, sitStatus);
  const sitNote = h('p', { class: 'fine' }, `坐满 8 秒会留下一个安静的回忆。最长记录 ${state.sit.best} 秒。`);
  const sitCard = h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('tea', '陪她坐一会儿', `最长 ${state.sit.best}s`), sitNote, sitRow);
  return [h('div', { class: 'nono-grid' }, modeCard, talkCard, shareCard, sitCard)];
}
function nonoStoryCard(game, state, render, openSubModal) {
  const lines = NONO_STORY.map((item, index) => h('p', { class: 'nono-story-line' + (state.story.step > index ? ' done' : '') }, svg(state.story.step > index ? 'check' : 'lock'), h('b', {}, item.title), h('small', {}, state.story.step > index ? '已经听过' : '还没展开')));
  const waiting = state.story.step < NONO_STORY.length && state.story.lastDay === nonoDayKey();
  const nextBtn = h('button', {
    type: 'button', class: 'btn gold sm', 'data-nono-story-next': '', disabled: waiting,
    onclick: () => {
      audio.init(); audio.sfx('click');
      if (state.story.step >= NONO_STORY.length) {
        const last = NONO_STORY[NONO_STORY.length - 1];
        const body = h('div', { class: 'cn' }, h('h2', {}, last.title), h('p', { class: 'say nono-note-say' }, last.lines.join('\n')));
        openSubModal(() => game.ui.modal(body, { ribbon: '诺诺伊的便签', cls: 'live-modal' }));
        return;
      }
      const result = nonoSlicesActions.advanceStory(game);
      if (!result.ok) { game.ui.toast(result.reason); return; }
      const text = result.story.lines.join('\n');
      const body = h('div', { class: 'cn' }, h('h2', {}, result.story.title), h('p', { class: 'say nono-note-say' }, text));
      openSubModal(() => game.ui.modal(body, { ribbon: '诺诺伊的便签', cls: 'live-modal' }));
    },
  }, state.story.step >= 3 ? '已经讲完，重看最后一张' : waiting ? '明天听下一张' : '听下一张便签');
  const reviewBtn = h('button', {
    type: 'button', class: 'btn alt sm', 'data-nono-story-review': '',
    onclick: () => {
      audio.init(); audio.sfx('click');
      const shown = NONO_STORY.slice(0, Math.max(1, state.story.step));
      const body = h('div', { class: 'cn' }, h('h2', {}, '便签与本子'), ...shown.map((item) => h('p', { class: 'say' }, `${item.title}：${item.lines[1]}`)));
      openSubModal(() => game.ui.modal(body, { ribbon: '回忆不重复领奖', cls: 'live-modal' }));
    },
  }, '重看');
  const actions = nonoActionRow([nextBtn, reviewBtn]);
  const note = foldTip('每张便签隔一天才能听到；讲完后会留下一件纪念灯，只发一次。');
  return h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('book', '跨几天的便签', `${state.story.step}/${NONO_STORY.length} 篇`), h('div', { class: 'nono-tiles' }, ...lines), actions, note);
}
function nonoGiftCard(game, state, render) {
  const answers = state.gift.answers;
  const questionRows = NONO_GIFT_QUESTIONS.map((question, index) => {
    const options = question.options.map((option) => h('button', {
      type: 'button', class: 'btn alt sm' + (answers[index] === option.id ? ' on' : ''), 'aria-pressed': String(answers[index] === option.id), 'data-nono-gift-opt': `${index}:${option.id}`,
      onclick: () => { audio.init(); audio.sfx('tab'); nonoSlicesActions.askGift(game, index, option.id); render(); },
    }, option.label));
    const row = h('div', { class: 'row' }, ...options);
    return h('div', { class: 'nono-gift-q bento-tile' }, h('p', { class: 'nono-gift-q-title' }, `${index + 1}. ${question.q}`), row);
  });
  const verdict = state.gift.verdict || nonoGiftVerdict(answers);
  const verdictLine = GIFT_VERDICT[verdict]?.line || '';
  const claimBtn = h('button', {
    type: 'button', class: 'btn gold sm', 'data-nono-gift-claim': '',
    onclick: () => { audio.init(); audio.sfx('click'); const result = nonoSlicesActions.claimGift(game); game.ui.toast(result.line, { life: 5200 }); render(); },
  }, '记住这份偏好');
  const verdictBlock = answers.length === 3 && !state.gift.solved ? h('div', { class: 'nono-verdict' }, faceSay(npcIco('nonoy'), verdictLine), claimBtn) : null;
  const solvedLine = state.gift.solved ? h('p', { class: 'say' }, `你记住了：${GIFT_VERDICT[state.gift.verdict]?.name || '她的喜欢'}`) : null;
  const note = faceSay(npcIco('nonoy'), '问她三个问题，看看你听懂了多少。');
  return h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('gift', '慢慢问出来的偏好', state.gift.solved ? '已熟记 ✓' : `${answers.filter(Boolean).length}/3 题`), note, h('div', { class: 'nono-tiles' }, ...questionRows), verdictBlock, solvedLine);
}
function nonoMomentsCard(game, state, render, openSubModal) {
  const rows = NONO_MOMENTS.map((moment) => {
    const isSeen = state.moments.includes(moment.id);
    const seen = isSeen ? ' · 已看过' : '';
    const openBtn = h('button', {
      type: 'button', class: 'btn alt sm', 'data-nono-moment': moment.id,
      onclick: () => {
        audio.init(); audio.sfx('click');
        const result = nonoSlicesActions.playMoment(game, moment.id);
        const lines = result.lines.map((line) => h('p', { class: 'say' }, line));
        const note = h('p', { class: 'fine' }, result.first ? '这段回忆已记入回忆册。重看不会再发奖。' : '这是已经看过的回忆，可以再坐一会儿。');
        openSubModal(() => game.ui.modal(h('div', { class: 'cn' }, h('h2', {}, moment.name), ...lines, note), { ribbon: '共同回忆', cls: 'live-modal' }));
      },
    }, '坐下看看');
    return h('div', { class: 'nono-moment bento-tile' + (isSeen ? ' done' : '') }, panelArt(NONO_MOMENT_ART[moment.id]), h('p', {}, `${moment.name} · ${moment.place}${seen}`), openBtn);
  });
  const note = faceSay(npcIco('nonoy'), '茶角、壁炉、卧室，白天和夜里不一样。');
  return h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('clapper', '房间角落 · 回忆演出', `${state.moments.length}/${NONO_MOMENTS.length} 段`), note, h('div', { class: 'nono-tiles' }, ...rows));
}
function nonoMemoryCard(game, state, facts, openSubModal) {
  const events = S.live?.companion?.events || {};
  const names = { tea: '两杯慢慢凉的茶', corner: '给灯光留一个位置', photo: '今天也请站在我身边' };
  const pictures = ['tea', 'corner', 'photo'].map((id) => h('figure', { class: 'nono-photo' + (events[id]?.status === 'done' ? ' done' : '') },
    panelArt(id === 'tea' ? 'day-tea' : 'event-' + id), h('figcaption', {}, names[id])));
  const placed = [...(S.placedIn || []), ...(S.placed || [])];
  const lamps = placed.filter((item) => ['n_lamp', 'floorlamp', 'lamp'].includes(item.id)).slice(0, 2).map((item) => DECO[item.id]?.name).filter(Boolean);
  const seats = placed.filter((item) => ['chair', 'bench', 'n_bean', 'sofa'].includes(item.id)).slice(0, 2).map((item) => DECO[item.id]?.name).filter(Boolean);
  const photo = events.photo;
  const photoLine = photo?.status === 'done' ? '她记得那张合照：你站在她旁边，她终于没有只看镜头里的工具。' : '还没有一起站进照片。';
  const lampLine = lamps.length ? `她记得你留的灯：${lamps.join('、')}。她说，路过时看见亮着，就不会觉得屋里没人。` : '她还没见过你为自己留的那盏灯。';
  const seatLine = seats.length ? `她记得你摆的座椅：${seats.join('、')}。她说，能坐下来的地方才算家。` : '再多一张能坐下的椅子，她大概会更常来。';
  const shareBtn = h('button', {
    type: 'button', class: 'btn alt sm', 'data-nono-share-card': '',
    onclick: async () => {
      audio.init(); audio.sfx('click');
      const text = `诺诺伊回忆卡｜${facts.stage.name}｜亲密 ${facts.love}/${facts.max}｜共同回忆 ${facts.doneEvents.length}/3｜便签 ${state.story.step}/3｜最长陪坐 ${state.sit.best} 秒`;
      try { await navigator.clipboard?.writeText?.(text); game.ui.toast('回忆卡已复制，可以分享给朋友', { kind: 'live-reward' }); } catch (error) { game.ui.toast(text, { life: 6000 }); }
    },
  }, '复制回忆卡');
  const companionBtn = h('button', {
    type: 'button', class: 'btn gold sm', 'data-nono-open-companion': '',
    onclick: () => { audio.init(); audio.sfx('click'); openSubModal?.(() => game.ui.companionPanel?.()); },
  }, '共同日常与回忆');
  const modeLine = state.mode ? `你们最近习惯：${NONO_MODES.find((mode) => mode.id === state.mode)?.label}。` : '还没有固定的相处方式。';
  return h('section', { class: 'nono-card bento-row-card' }, nonoBentoHead('camera', '拍立得回忆册 · 她记得的事', `典藏 ${facts.doneEvents.length}/3`),
    h('div', { class: 'nono-tiles' }, ...pictures),
    faceSay(npcIco('nonoy'), photoLine, lampLine, seatLine),
    h('p', { class: 'fine' }, `${modeLine}一起留下的回忆演出 ${state.moments.length}/3 段 · 最长陪坐 ${state.sit.best} 秒。`), nonoActionRow([shareBtn, companionBtn]));
}
export function nonoySlicesPanel(game, options = {}) {
  if (visitLocked() || game.town?.visitMode || game.visitSession?.mode === 'joining') {
    game.ui.toast('回到自己的小镇再和诺诺伊相聚吧。');
    return null;
  }
  const opts = typeof options === 'string' ? { section: options } : { ...(options || {}) };
  if (!opts.onBack && game.ui._pendingModalBack) {
    opts.onBack = game.ui._pendingModalBack.onBack || game.ui._pendingModalBack.fn;
    opts.backLabel = game.ui._pendingModalBack.backLabel || game.ui._pendingModalBack.label;
    game.ui._pendingModalBack = null;
  }
  let section = opts.section || 'today', dialog;
  const body = h('div', {
    class: 'cn nono-slices',
    onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const row = e.target?.closest?.('.row:not([role="tablist"])');
      if (!row || !body.contains(row)) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
    },
  });
  const stopSitTimer = () => {
    if (game.__nonoSitTimer) { clearInterval(game.__nonoSitTimer); game.__nonoSitTimer = null; }
  };
  const openSubModal = (subFn, focusSelector = '') => {
    const ae = globalThis.document?.activeElement;
    const autoSel = focusSelector || (ae?.hasAttribute?.('data-nono-open-companion') ? '[data-nono-open-companion]'
      : ae?.hasAttribute?.('data-nono-moment') ? `[data-nono-moment="${ae.getAttribute('data-nono-moment')}"]`
      : `[data-nono-tab="${section}"]`);
    dialog?.close(true);
    game.ui.withBack(() => nonoySlicesPanel(game, { ...opts, section, focusSelector: autoSel }), '诺诺伊的日常', subFn);
  };
  const render = () => {
    const facts = nonoSlicesFacts(), state = facts.state;
    const tabs = [['today', '今天'], ['story', '便签与小故事'], ['gift', '她喜欢什么'], ['moments', '回忆演出'], ['memory', '回忆册']];
    const tabButtons = tabs.map(([id, label]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(section === id), class: 'btn alt sm' + (section === id ? ' on' : ''), 'data-nono-tab': id,
      onclick: () => { audio.init(); audio.sfx('tab'); if (section !== id) stopSitTimer(); section = id; render(); },
    }, label));
    const tabRow = nonoActionRow(tabButtons);
    tabRow.setAttribute('role', 'tablist');
    tabRow.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const idx = tabs.findIndex(([id]) => id === section);
      if (idx < 0) return;
      e.preventDefault();
      const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length][0];
      audio.init(); audio.sfx('tab');
      if (section !== next) stopSitTimer();
      section = next;
      render();
      body.querySelector?.(`[data-nono-tab="${section}"]`)?.focus?.({ preventScroll: true });
    });
    const top = h('div', { class: 'nono-slices-top bento-stat-bar' },
      sceneHead({ art: 'day-nonoy', face: npcIco('nonoy'), title: h('h3', {}, `诺诺伊 · ${facts.stage.name}`),
        sub: `共同回忆 ${facts.doneEvents.length}/3 · 小故事 ${state.story.step}/3`, side: heartBar(facts.love, facts.max) }),
      tabRow);
    let cards = [];
    if (section === 'today') cards = nonoTodayCard(game, state, render);
    else if (section === 'story') cards = [nonoStoryCard(game, state, render, openSubModal)];
    else if (section === 'gift') cards = [nonoGiftCard(game, state, render)];
    else if (section === 'moments') cards = [nonoMomentsCard(game, state, render, openSubModal)];
    else cards = [nonoMemoryCard(game, state, facts, openSubModal)];
    const prevScroll = body.scrollTop || 0;
    const ae = globalThis.document?.activeElement;
    const focusedTab = ae?.closest?.('[data-nono-tab]')?.getAttribute('data-nono-tab') || '';
    const focusedMode = ae?.closest?.('[data-nono-mode]')?.getAttribute('data-nono-mode') || '';
    const focusedGift = ae?.closest?.('[data-nono-gift-opt]')?.getAttribute('data-nono-gift-opt') || '';
    const focusedTopic = ae?.closest?.('[data-nono-topic]') ? `[data-nono-topic="${ae.closest('[data-nono-topic]').getAttribute('data-nono-topic')}"]` : '';
    const focusedShare = ae?.closest?.('[data-nono-share]') ? '[data-nono-share]' : '';
    const focusedClaim = ae?.closest?.('[data-nono-gift-claim]') ? '[data-nono-gift-claim]' : '';
    const focusedSit = ae?.closest?.('[data-nono-sit]') ? '[data-nono-sit]' : '';
    const focusedMoment = ae?.closest?.('[data-nono-moment]') ? `[data-nono-moment="${ae.closest('[data-nono-moment]').getAttribute('data-nono-moment')}"]` : '';
    body.replaceChildren(top, ...cards);
    body.scrollTop = prevScroll;
    if (focusedTab) body.querySelector?.(`[data-nono-tab="${focusedTab}"]`)?.focus?.({ preventScroll: true });
    else if (focusedMode) body.querySelector?.(`[data-nono-mode="${focusedMode}"]`)?.focus?.({ preventScroll: true });
    else if (focusedGift) body.querySelector?.(`[data-nono-gift-opt="${focusedGift}"]`)?.focus?.({ preventScroll: true });
    else if (focusedTopic || focusedShare || focusedClaim || focusedSit || focusedMoment) body.querySelector?.(focusedTopic || focusedShare || focusedClaim || focusedSit || focusedMoment)?.focus?.({ preventScroll: true });
  };
  render();
  const offState = bus.on('stateReplaced', () => dialog?.close(true));
  dialog = game.ui.modal(body, {
    ribbon: '诺诺伊的日常',
    cls: 'live-modal nono-modal',
    onClose: () => { stopSitTimer(); offState(); },
    onBack: opts.onBack,
    backLabel: opts.backLabel,
    onEscape: () => {
      if (section !== 'today') {
        audio.init();
        audio.sfx('cancel');
        stopSitTimer();
        section = 'today';
        render();
        body.querySelector?.('[data-nono-tab="today"]')?.focus?.({ preventScroll: true });
        return true;
      }
      return false;
    },
  });
  if (opts.focusSelector) body.querySelector?.(opts.focusSelector)?.focus?.({ preventScroll: true });
  return dialog;
}
