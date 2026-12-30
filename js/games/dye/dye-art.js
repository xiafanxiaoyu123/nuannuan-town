// 奇想染坊 · 作品图
// 存档里只有 16×12 的色号（192 个字符），这里把它还原成玩家能看的布料图。
import { THUMB, PALETTE, expandThumb } from '../../shared/dye.js';

const BLANK = '#fdf7ef';
const BORDER = '#e8d5c4';

export function clothCanvas(thumb, scale = 12) {
  const canvas = document.createElement('canvas');
  paintClothCanvas(canvas, thumb, scale);
  return canvas;
}

export function paintClothCanvas(canvas, thumb, scale, grid = false) {
  const cells = expandThumb(thumb);
  canvas.width = THUMB.cols * scale;
  canvas.height = THUMB.rows * scale;
  const g = canvas.getContext('2d');
  for (let z = 0; z < THUMB.rows; z++) {
    for (let x = 0; x < THUMB.cols; x++) {
      const owner = cells[z * THUMB.cols + x];
      g.fillStyle = owner ? PALETTE[owner] : BLANK;
      g.fillRect(x * scale, z * scale, scale, scale);
    }
  }
  if (grid) {
    g.fillStyle = 'rgba(96,51,72,0.21)';
    for (let x = 1; x < THUMB.cols; x++) g.fillRect(x * scale, 0, 1, canvas.height);
    for (let z = 1; z < THUMB.rows; z++) g.fillRect(0, z * scale, canvas.width, 1);
    return;
  }
  g.strokeStyle = BORDER;
  g.lineWidth = Math.max(1, Math.round(scale * 0.35));
  g.setLineDash([scale * 0.7, scale * 0.5]);
  g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, canvas.width - g.lineWidth, canvas.height - g.lineWidth);
}

// 作品配色统计：谁是这块布的主角
export function clothColors(thumb) {
  const cells = expandThumb(thumb);
  const counts = new Array(9).fill(0);
  for (const c of cells) counts[c]++;
  return counts;
}

export function clothTitle(cloth) {
  if(typeof cloth.name==='string'&&cloth.name)return cloth.name.slice(0,40);
  const names = (cloth.players || []).map((p) => p.name).slice(0, 3).join('、');
  return names ? `${names}的染色布` : '一块染色布';
}
