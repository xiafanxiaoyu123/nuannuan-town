// 微缩店铺背后的街景和海湾共用一套纸画笔触。每次换景只绘制一张静态贴图，
// 不向玩法的随机序列取样，随所属场景或材质一起释放。
import { THREE } from '../core/kit.js';

const W = 1280, H = 640;
const PALETTES = {
  cafe:   ['#9bd4e5', '#ffefd6', '#b4d8c3', '#7cb7a3', '#f9c1b8', '#ffe5d2'],
  flower: ['#99d6da', '#ffedd8', '#b1dca7', '#72b3a1', '#eb9fbd', '#fff2df'],
  bakery: ['#fad59b', '#ffecd9', '#ccdbad', '#89b7a3', '#ec9d86', '#fbe5d1'],
  bistro: ['#9ed5e7', '#fff2d4', '#bfdab4', '#7db99d', '#f5b57f', '#ffebd8'],
  sunset: ['#d5a7d7', '#ffd7ad', '#e6b2b0', '#9d83a9', '#f69083', '#ffe0ce'],
  rain:   ['#8caecc', '#e5ecf4', '#90bfc2', '#69949d', '#f5b0af', '#d1e4eb'],
  night:  ['#364478', '#cd9bae', '#7d83ad', '#525b88', '#ffbb8b', '#918ca9'],
};

export function shopPanorama(id, setting = '', quality = 'high') {
  const canvas = document.createElement('canvas');
  const scale = quality === 'low' ? 0.6 : 1;
  canvas.width = W * scale; canvas.height = H * scale;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;
  ctx.scale(scale, scale);
  const palette = PALETTES[setting] || PALETTES[id] || PALETTES.cafe;
  const [sky, haze, far, near, roof, path] = palette;
  const bay = id === 'fish', night = setting === 'night';
  let seed = 1037;
  const roll = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const brush = { ctx, roll, far, near, roof, path, night, rain: setting === 'rain' };
  wash(ctx, 0, bay ? 262 : 218, bay ? '#7cccef' : sky, bay ? '#ffefd6' : haze);
  skyline(brush, bay ? 227 : 175);
  if (bay) sea(brush, setting);
  else town(brush);
  if (brush.rain) drizzle(brush);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.userData.setting = setting;
  return texture;
}

function wash(ctx, y, bottom, start, end) {
  const paint = ctx.createLinearGradient(0, y, 0, bottom);
  paint.addColorStop(0, start);
  paint.addColorStop(1, end);
  ctx.fillStyle = paint;
  ctx.fillRect(0, y, W, bottom - y + 1);
}

function oval(ctx, color, x, y, w, h, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function drizzle({ ctx, roll }) {
  ctx.strokeStyle = '#effaff94';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 96; i++) {
    const x = roll() * W, y = roll() * 225;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + 7 + roll() * 6);
  }
  ctx.stroke();
}

function skyline({ ctx, roll, far, night, rain }, horizon) {
  if (!rain) {
    const skyLight = ctx.createRadialGradient(974, 85, 25, 974, 85, 165);
    skyLight.addColorStop(0, '#ffefb38c'); skyLight.addColorStop(1, '#fff0c300');
    ctx.fillStyle = skyLight; ctx.fillRect(790, 0, 368, horizon);
    oval(ctx, '#fff8de', 974, 85, 31, 31);
  }
  for (let i = 0; i < 11; i++) {
    const x = 140 * i + roll() * 70, y = 20 + roll() * 75;
    oval(ctx, '#fffdf27d', x, y, 68, 10);
    oval(ctx, '#fffdf281', x + 19, y - 12, 31, 18);
    oval(ctx, '#fffdf26d', x - 10, y - 7, 23, 12);
  }
  for (let i = 0; i < 15; i++) {
    oval(ctx, far + 'a2', i * 100, horizon + 26, roll() * 90 + 60, 48 + roll() * 54);
  }
  if (night) for (let i = 0; i < 74; i++) oval(ctx, '#fff8d8d9', roll() * W, roll() * 130, 1.4, 1.4);
}

function cottage({ ctx, roll, roof, night, rain }, x, y, scale) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = night ? '#b1a1b6' : '#fff0dc';
  ctx.fillRect(-45, -84, 90, 84);
  ctx.fillStyle = '#bf89982e'; ctx.fillRect(20, -84, 25, 84);
  ctx.fillStyle = '#e2a887'; ctx.fillRect(20, -130, 12, 37);
  ctx.fillStyle = roll() < 0.6 ? roof : '#89b9bd';
  ctx.beginPath();
  ctx.moveTo(-54, -82); ctx.lineTo(0, -135); ctx.lineTo(54, -82);
  ctx.fill();
  const glass = night || rain ? '#ffe1a4' : '#9dc8cc';
  oval(ctx, '#fff7e9', 0, -99, 12, 12);
  oval(ctx, glass, 0, -99, 8, 8);
  for (const offset of [-25, 0, 25]) {
    oval(ctx, glass, offset, -60, 8, 8);
    ctx.fillRect(offset - 8, -60, 16, 17);
    ctx.fillStyle = '#fff8de'; ctx.fillRect(offset - 1, -67, 2, 26);
  }
  ctx.fillStyle = '#ecc2ad'; ctx.fillRect(-13, -29, 26, 29);
  for (let i = 0; i < 9; i++) {
    const stripe = i % 2 ? '#fff7e5' : roof;
    ctx.fillStyle = stripe; ctx.fillRect(i * 11 - 49.5, -37, 11, 12);
    oval(ctx, stripe, i * 11 - 44, -25, 5.5, 5.5);
  }
  ctx.restore();
}

function shrub({ ctx, roll, near, far, roof }, x, y, size) {
  oval(ctx, near, x, y, size, size * 0.8);
  oval(ctx, far, x - size * 0.12, y - size * 0.24, size * 0.9, size * 0.62);
  for (let i = 0; i < 12; i++) {
    const px = x + (roll() - 0.5) * 1.4 * size, py = y + (roll() - 0.65) * size * 0.82;
    oval(ctx, i % 3 ? '#ffffdf69' : '#337a773d', px, py, size * 0.095, size * 0.043, roll() * 2 - 1);
    if (i % 4 === 0) oval(ctx, i % 8 ? roof : '#fff9de', px + 5, py - 4, size * 0.073, size * 0.073);
  }
}

function town(brush) {
  const { ctx, roll, far, path } = brush;
  ctx.fillStyle = far; ctx.fillRect(0, 164, W, 68);
  for (let i = 0; i < 13; i++) cottage(brush, i * 106 + 2, 196 + roll() * 16, 0.65 + roll() * 0.45);
  wash(ctx, 207, H, path, brush.night ? '#827795' : '#fff3e9');
  ctx.fillStyle = '#ffffff48'; ctx.fillRect(0, 215, W, 5);
  ctx.strokeStyle = '#a0776830'; ctx.lineWidth = 1.35; ctx.beginPath();
  for (let x = -W; x < W * 2; x += 58) {
    ctx.moveTo(x, 220); ctx.lineTo(W / 2 + (x - W / 2) * 2, H);
  }
  for (let y = 232; y < H; y += (y - 140) * 0.2) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  for (let x = 0; x < W + 50; x += 44) shrub(brush, x, 193, 25 + roll() * 26);
  for (const edge of [0, W]) {
    const sign = edge ? -1 : 1;
    for (let i = 0; i < 12; i++) shrub(brush, edge + sign * roll() * 62, 110 + i * 54, 57 + roll() * 57);
  }
  ctx.fillStyle = '#fff6ee30'; ctx.fillRect(0, 0, W, H);
}

function sea(brush, setting) {
  const { ctx, roll, near } = brush;
  const deep = setting === 'deep', surface = 268;
  ctx.fillStyle = near; ctx.fillRect(0, 225, W, 16);
  for (const x of [110, 160, 211, 268, 1050, 1100, 1170]) cottage(brush, x, 238, 0.34 + roll() * 0.27);
  for (let x = 0; x < W; x += 34) shrub(brush, x, 235, 11 + roll() * 12);
  wash(ctx, 238, surface, '#72c6d6', '#b9f5ee');
  for (let i = 0; i < 90; i++) oval(ctx, '#fffcde9f', roll() * W, 239 + roll() * 27, 4 + roll() * 16, 0.9);
  for (const x of [414, 899]) {
    ctx.fillStyle = '#fff9ec'; ctx.beginPath();
    ctx.moveTo(x, 244); ctx.lineTo(x, 204); ctx.lineTo(x - 21, 244); ctx.fill();
    oval(ctx, '#e69279', x, 249, 20, 4);
  }
  wash(ctx, surface, 419, '#71dfdf', deep ? '#278cbd' : '#51b3db');
  wash(ctx, 419, H, deep ? '#278cbd' : '#51b3db', deep ? '#15335d' : '#24559a');
  for (let i = 0; i < 220; i++) oval(ctx, '#fffce74a', roll() * W, surface + roll() ** 3 * 63, 5 + roll() * 26, 1.3);
  for (let x = 0; x < W; x += 18) {
    const h = roll() * 111 + 46;
    oval(ctx, '#28569436', x, H - 49, 26, h, roll() * 0.4 - 0.2);
    oval(ctx, '#20588253', x + 4, H - 4, 31, h * 1.2);
  }
  for (let i = 0; i < 160; i++) oval(ctx, '#c8f6ff70', roll() * W, 285 + roll() * 280, 1.6, 1.6);
}
