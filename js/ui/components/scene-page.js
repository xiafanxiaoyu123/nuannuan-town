// 面板通用版式：场景抬头、人物气泡、收起来的规则说明。只管显示，不碰存档。
import { h } from '../../core/util.js';
import { svg } from './svg.js';
import { panelArt } from './panel-art.js';

/** 场景画铺底，左边头像与名牌，右边放进度或按钮。title 可以传文字，也可以传现成的节点。 */
export function sceneHead({ art, face = '', title, sub = null, side = null, cls = '' }) {
  return h('header', { class: ('scn-head ' + cls).trim() }, panelArt(art, 'scn-art'),
    face ? h('img', { class: 'scn-face', src: face, alt: '' }) : null,
    h('div', { class: 'scn-name' }, typeof title === 'string' ? h('h2', {}, title) : title, typeof sub === 'string' ? h('p', {}, sub) : sub),
    side ? h('div', { class: 'scn-side' }, side) : null);
}

/** 人物说的话：头像加气泡，空的段落自动跳过。 */
export function faceSay(face, ...lines) {
  const list = lines.flat().filter(Boolean).map(line => typeof line === 'string' ? h('p', {}, line) : line);
  return list.length ? h('div', { class: 'scn-say' }, h('img', { src: face, alt: '' }), h('div', {}, ...list)) : null;
}

/** 规则说明默认收起，点开再看。 */
export function foldTip(...lines) {
  return h('details', { class: 'scn-tip' }, h('summary', {}, svg('bulb'), '小提示'),
    ...lines.flat().filter(Boolean).map(line => h('p', {}, line)));
}

/** 一格进度：图标、数字、名字。 */
export const statTile = (icon, value, label, tone = '') =>
  h('span', { class: 'scn-stat', 'data-tone': tone }, svg(icon), h('b', {}, String(value)), h('small', {}, label));

/** 爱心进度条。 */
export const heartBar = (value, max) => h('div', { class: 'scn-hearts' }, svg('heart'), h('b', {}, `${value}/${max}`),
  h('i', {}, h('i', { style: { width: Math.max(0, Math.min(100, value / max * 100)) + '%' } })));
