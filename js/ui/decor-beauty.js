import { activeRoomSets, beauty, S } from '../core/state.js';
import { fmt, h } from '../core/util.js';

// 只替换当前区域的摆放列表，保留其他房间和岛上的同款。计分沿用存档结算入口。
export function layoutBeauty(state, key, placed) {
  const projected = { ...state, [key]: placed };
  const before = beauty(state), after = beauty(projected);
  const active = activeRoomSets(state), future = activeRoomSets(projected);
  const names = (sets, other) => sets.filter(set => !other.includes(set)).map(set => set.name).join('、');
  const gained = names(future, active), lost = names(active, future);
  const delta = after - before;
  const change = delta > 0 ? '+' + fmt(delta) : fmt(delta);
  const score = '美化 ' + fmt(before) + ' → ' + fmt(after) + (delta ? '（' + change + '）' : '（不变）');
  const lines = [score, gained && '点亮' + gained, lost && '失去' + lost].filter(Boolean);
  return {
    before, after, delta, change, gained, lost, lines, summary: lines.join(' · '),
  };
}

export function removalBeauty(state, key, item) {
  const placed = state[key], index = placed.indexOf(item);
  if (index < 0) return null;
  return layoutBeauty(state, key, [...placed.slice(0, index), ...placed.slice(index + 1)]);
}

function selectionBeauty(decor) {
  if (decor.focus) return removalBeauty(S, decor.pk, decor.focus.e);
  if (!decor.sel || decor.pendingMove?.moveId === decor.sel) return null;
  return layoutBeauty(S, decor.pk, [...S[decor.pk], { id: decor.sel }]);
}

// 仅在点选和布局变更时更新。拖动虚影或转动镜头时不遍历全屋家具。
export function refreshDecorImpact(ui, decor) {
  if (!ui.decorInfo) return;
  const effect = decor?.active && !ui.decorInfo.hidden && selectionBeauty(decor);
  let label = ui.decorInfo.querySelector('.decor-impact');
  if (!effect) { label?.remove(); return; }
  if (!label) {
    label = h('div', { class: 'decor-impact', role: 'note' });
    ui.decorInfo.append(label);
  }
  const action = decor.focus ? '收回' : '摆下';
  const rooms = effect.gained || effect.lost;
  const text = effect.delta ? '美化 ' + effect.change + (rooms ? ' · ' + rooms : '') : action + '后美化不变';
  if (label.textContent !== text) label.textContent = text;
  label.classList.toggle('is-loss', effect.delta < 0);
  label.title = action + '后' + effect.summary;
  label.setAttribute('aria-label', label.title);
}
