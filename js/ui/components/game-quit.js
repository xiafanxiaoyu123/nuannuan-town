// 各玩法局内右上角同一个「暂停 / 离开」圆钮：同位置、同外观、同 Esc 行为（点或按 Esc 都弹确认卡）。
// 店铺与染坊会先暂停再确认，图标用「Ⅱ」；游乐园不暂停，传入门图标与「回小镇」。
import { h } from '../../core/util.js';

export function gameQuitButton({ label = '暂停', ariaLabel = label, title = `${label}（Esc）`, icon = 'Ⅱ', extraClass = '', attrs = {}, onClick } = {}) {
  return h('button', { ...attrs, type: 'button', class: `btn alt sm gquit bento-tile ${extraClass}`.trim(), 'aria-label': ariaLabel, title, onclick: onClick },
    h('i', { class: 'gquit-ic', 'aria-hidden': 'true' }, icon), h('span', { class: 'gquit-lbl' }, label));
}
