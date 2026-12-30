// 居民日常页的通用小部件：抬头场景、居民的话、收起来的规则说明、选项小图。只管显示，不碰存档。
import { h } from '../core/util.js';
import { npcIco } from '../core/icons.js';
import { svg } from '../ui/components/svg.js';
import { panelArt } from '../ui/components/panel-art.js';

export const RESIDENT_TONE = { man: 'butter', he: 'mint', shi: 'sky', xu: 'lav', nuo: 'rose', qi: 'lav' };

/** 居民说的话：头像加气泡，每段一行。空的段落自动跳过。 */
export function residentSay(id, ...lines) {
  const list = lines.flat().filter(Boolean).map(line => typeof line === 'string' ? h('p', {}, line) : line);
  if (!list.length) return null;
  return h('div', { class: 'res-say' }, h('img', { src: npcIco(id), alt: '' }), h('div', {}, ...list));
}

/** 规则说明默认收起，点开再看。 */
export function residentTip(...lines) {
  return h('details', { class: 'res-history res-tip' }, h('summary', {}, svg('bulb'), '小提示'), ...lines.map(line => h('p', {}, line)));
}

const STICKER = {
  小雏菊: '<g fill="#fff" stroke="#f3c6d6" stroke-width=".8"><ellipse cx="12" cy="5" rx="3" ry="4.500"/><ellipse cx="12" cy="19" rx="3" ry="4.500"/><ellipse cx="5" cy="12" rx="4.500" ry="3"/><ellipse cx="19" cy="12" rx="4.500" ry="3"/><ellipse cx="7" cy="7" rx="3" ry="4" transform="rotate(-45 7 7)"/><ellipse cx="17" cy="7" rx="3" ry="4" transform="rotate(45 17 7)"/><ellipse cx="7" cy="17" rx="3" ry="4" transform="rotate(45 7 17)"/><ellipse cx="17" cy="17" rx="3" ry="4" transform="rotate(-45 17 17)"/></g><circle cx="12" cy="12" r="4" fill="#ffc537"/>',
  大喵爪印: '<g fill="#e79a5b"><ellipse cx="12" cy="16" rx="6" ry="5"/><ellipse cx="4.500" cy="11" rx="2.300" ry="3"/><ellipse cx="9" cy="6" rx="2.300" ry="3.300"/><ellipse cx="15" cy="6" rx="2.300" ry="3.300"/><ellipse cx="19.500" cy="11" rx="2.300" ry="3"/></g>',
  海玻璃: '<path d="M7 3l10 1 5 8-6 9-11-2-3-9z" fill="#7fd0d8"/><path d="M8 6l7 1 3 5" fill="none" stroke="#e6fbfc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  星星: '<path d="M12 2l3 6.500 7 .9-5.200 4.900 1.400 7L12 17.800 5.800 21.300l1.400-7L2 9.400l7-.9z" fill="#ffd05a"/><path d="M12 6l1.800 4" stroke="#fff3c4" stroke-width="1.800" stroke-linecap="round"/>',
};
export const stickerArt = name => STICKER[name] ? h('i', { class: 'res-sticker', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" focusable="false">${STICKER[name]}</svg>` }) : null;

const PICK_ICON = {
  bread: 'cookie', heat: 'flame', guest: 'users', season: 'sprout', fruit: 'candy', giant: 'crown', soil: 'drop',
  market: 'bag', tea: 'tea', dusk: 'mist', workshop: 'scissors', festival: 'sparkles',
  harvest: 'sprout', fishing: 'fish', work: 'clock', quiet: 'star', dry: 'drop', ripe: 'bag', empty: 'sprout',
};
/** 选项前面的小图；版式画成缩略页，贴纸画成实物，其余用图标。 */
export function pickArt(value) {
  if (STICKER[value]) return stickerArt(value);
  if (value === 'classic' || value === 'sticker' || value === 'wide') return h('i', { class: 'res-layout-thumb', 'data-layout': value, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  return PICK_ICON[value] ? svg(PICK_ICON[value]) : null;
}

/** 剪报的样子随版式、标题和贴纸变化。 */
export function scrapPreview(slice, preview) {
  return h('div', { class: 'res-scrap', 'data-layout': slice.layout, 'aria-hidden': 'true' },
    preview ? h('img', { class: 'panel-art res-album-print', src: preview, alt: '' }) : panelArt('day-nuo'),
    h('div', { class: 'res-scrap-text' }, h('small', {}, slice.day), h('b', {}, slice.title || '今天的一页'), h('p', {}, slice.pick[0]?.text || '等一件小事贴上来')),
    stickerArt(slice.sticker));
}
