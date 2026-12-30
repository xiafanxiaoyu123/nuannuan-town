// 游乐园“型物”花火的线稿：三张作者授权的单色线稿（大喵猫耳兜帽 / 长发暖暖 / 双麻花辫暖暖）逐像素描成的 SVG 填充路径，
// 数据由 tools/art/trace_park_hanabi.py 生成在 park-hanabi-art-data.js（源图在 assets/park-fireworks/source/）。
// 这里只负责把路径画进画布：底层一圈同色柔光 + 原色线稿；星点沿线稿像素网格采样。
// 坐标约定与花火一致：画布 512 像素，半宽 = 256 / SCALE ≈ 1.22 个单位。
import { HANABI_LINE_ART } from './park-hanabi-art-data.js';

const SIZE = 512;
const CENTER = 256;
const SCALE = 210;
const cache = new Map();

// 每种花火摆哪些线稿：[线稿名, 中心 x 像素, 中心 y 像素, 原图 800 像素画成多少像素]
const LAYOUT = {
  momo: [['momo', 256, 256, 640]],
  nikki: [['nikki', 256, 256, 640]],
  duo: [['nikki-braids', 130, 262, 340], ['momo', 382, 250, 340]],
};

const lighten = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), ch = (s) => Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

function draw(g, kind, colorOf, glow = 0) {
  for (const [name, cx, cy, size] of LAYOUT[kind]) {
    const art = HANABI_LINE_ART[name], k = size / art.w;
    g.save();
    g.translate(cx - (art.w / 2) * k, cy - (art.h / 2) * k);
    g.scale(k, k);
    if (glow) { g.shadowBlur = glow; g.shadowColor = art.color; }
    g.fillStyle = colorOf(art.color);
    g.fill(new Path2D(art.d), 'evenodd');
    g.restore();
  }
}

function createArt(kind) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  const art = canvas.getContext('2d');
  // 先铺一层带模糊的同色光晕，再画原色线稿本体
  art.globalAlpha = 0.7; draw(art, kind, (c) => lighten(c, 0.2), 14);
  art.globalAlpha = 1; draw(art, kind, (c) => c);
  const probe = document.createElement('canvas'); probe.width = probe.height = SIZE;
  const pg = probe.getContext('2d', { willReadFrequently: true });
  draw(pg, kind, (c) => lighten(c, 0.35));
  const pixels = pg.getImageData(0, 0, SIZE, SIZE).data, positions = [], colors = [];
  for (let y = 0; y < SIZE; y += 4) for (let x = 0; x < SIZE; x += 4) {
    const i = (y * SIZE + x) * 4;
    if (pixels[i + 3] < 160) continue;
    const seed = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    positions.push((x - CENTER) / SCALE, (CENTER - y) / SCALE, (seed - Math.floor(seed) - 0.5) * 0.06 + 0.12);
    colors.push(((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]) >>> 0);
  }
  return { canvas, positions: new Float32Array(positions), colors: new Uint32Array(colors) };
}

export function chibiFireworkArt(kind) {
  if (!LAYOUT[kind]) kind = 'momo';
  if (!cache.has(kind)) cache.set(kind, createArt(kind));
  return cache.get(kind);
}
