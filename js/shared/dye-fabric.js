// 与存档、衣服贴图共用 16×12 色号。改织只返回新图，不回写原件和印花成绩。
import { THUMB } from './dye.js';

const { cols: W, rows: H } = THUMB;
const SWATCHES = {
  morning_pink: [1, 8, 6, 3, 5, 7, 2, 4],
  star_glaze: [5, 7, 2, 3, 1, 8, 4, 6],
  summer_sky: [2, 3, 7, 4, 6, 1, 5, 8],
};

export function tintFabric(thumb, palette) {
  const colors = SWATCHES[palette];
  if (!colors) return thumb;
  const counts = new Array(9).fill(0);
  for (const c of thumb) counts[c]++;
  const rank = [1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => counts[b] - counts[a]);
  return thumb.replace(/[1-8]/g, c => colors[rank.indexOf(Number(c))]);
}

function tileOf(thumb) {
  const tile = [];
  for (let z = 0; z < H; z += 2) for (let x = 0; x < W; x += 2) {
    const start = z * W + x;
    const cells = [0, 1, W, W + 1].map(d => thumb[start + d]).filter(c => c !== '0');
    tile.push(cells.find((c, i) => cells.indexOf(c) !== i) || cells[0] || '0');
  }
  return tile;
}

export function patternFabric(thumb, shape) {
  const w = W / 2, h = H / 2;
  const tile = tileOf(thumb);
  return Array.from(thumb, (c, i) => {
    const x = i % W, z = Math.floor(i / W);
    if (shape === 'reflect') return tile[Math.min(z, H - 1 - z) * w + Math.min(x, W - 1 - x)];
    if (shape === 'repeat') return tile[(z % h) * w + x % w];
    if (shape === 'brick') return tile[(z % h) * w + (x + (z >= h ? w / 2 : 0)) % w];
    if (shape === 'border' && (!x || !z || x === W - 1 || z === H - 1)) return (x + z) % 2 ? '3' : '1';
    return c;
  }).join('');
}

// 跨格拖动补齐线段，快速划过也不会断笔。镜像围绕横向中缝。
export function paintFabric(thumb, color, from, to, mirror = false) {
  if (![from, to].every(v => Number.isInteger(v) && v >= 0 && v < W * H)) return thumb;
  if (!Number.isInteger(color) || color < 0 || color > 8) return thumb;
  const x0 = from % W, z0 = Math.floor(from / W);
  const dx = to % W - x0, dz = Math.floor(to / W) - z0;
  const n = Math.max(1, Math.abs(dx), Math.abs(dz));
  const result = [...thumb];
  for (let i = 0; i <= n; i++) {
    const x = x0 + Math.round(dx * i / n), z = z0 + Math.round(dz * i / n);
    result[z * W + x] = color;
    if (mirror) result[z * W + W - 1 - x] = color;
  }
  return result.join('');
}
