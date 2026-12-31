import { h } from '../../core/util.js';

// 操作名始终在图案下方。方向、费用等附加信息可由按钮的 aria-label 补充。
export function parkToolLabel(art, label) {
  return h('span', { class: 'park-tool-label' },
    h('span', { class: 'park-tool-mark', 'aria-hidden': 'true' }, art),
    h('b', { class: 'park-tool-name' }, label));
}
