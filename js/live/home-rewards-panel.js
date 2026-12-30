// 阶段礼以当前家具布局为准。成就有独立的领取和佩戴记录，只提供前往相应奖章的入口。
import { S, bus, beauty, achievementState, achReward, visitLocked } from '../core/state.js';
import { h, fmt } from '../core/util.js';
import { feel } from '../core/kernel.js';
import { decorIcon, npcIco } from '../core/icons.js';
import { ACHS } from '../shared/progression.js';
import { floorTex } from '../world/decor.js';
import { click, navigateButtonGrid } from '../ui/components/actions.js';
import { svg } from '../ui/components/svg.js';
import { live } from './api.js';

const medal = ACHS.find(a => a.id === 'a_beauty');
const ready = item => item.reached && !item.claimed;
const locked = () => visitLocked() || globalThis.__nuannuanDecorTransaction;

export function openHomeRewards(ui, opts = {}) {
  if (locked()) return ui.toast('结束做客或装修后再领取家园奖励。');
  const source = S, release = [];
  const body = h('div', { class: 'milepanel', onkeydown: navigateButtonGrid });
  const visit = button => {
    if (source !== S || panel.veil._closed || !body.contains(button) || locked()) return;
    panel.close(true);
    ui.withBack(() => openHomeRewards(ui, { focus: true }), '阶段奖励', () => ui.achPanel({ id: medal.id }));
  };
  body.append(rewardTrack(ui), medalRow(source, visit));
  const panel = ui.modal(body, { cls: 'live-modal home-rewards-modal', ariaLabel: '阶段奖励',
    onBack: opts.onBack, backLabel: opts.backLabel, onClose: () => release.forEach(off => off()) });
  if (panel.content !== body) return panel;
  for (const name of ['stateReplaced', 'reset']) release.push(bus.on(name, () => panel.close(true)));
  if (opts.focus) body.querySelector('[data-home-medal]')?.focus({ preventScroll: true });
  return panel;
}

export function rewardTrack(ui) {
  const source = S;
  const box = h('div', { class: 'miles' });
  function take(button, index) {
    if (source !== S || locked() || !box.isConnected || !box.contains(button) || box.closest('.veil')?._closed) return;
    const before = live.milestones()[index];
    if (!ready(before)) return render();
    const coins = live.claimMilestone(index);
    if (!coins) return render();
    const r = button.getBoundingClientRect();
    feel.cue('combo_up');
    ui.flyCoins(r.left + r.width / 2, r.top, 8);
    const gift = before.decor ? '摆设已放进装修仓库' : before.floor ? '装修时可铺新地面' : '居民可以来访了';
    render('+' + fmt(coins) + ' 噗灵 · ' + gift);
  }
  function render(message) {
    const focused = box.contains(document.activeElement);
    const value = beauty(), list = live.milestones(value);
    const coins = list.filter(ready).reduce((sum, item) => sum + item.coins, 0);
    const next = list.find(item => !item.reached && !item.claimed);
    const notice = coins ? '可领 ' + fmt(coins) + ' 噗灵' : next ? '下一档差 ' + fmt(next.need - value) : '五档已领齐';
    box.replaceChildren(
      h('div', { class: 'mile-head' }, h('strong', {}, '阶段奖励'),
        h('b', { title: '当前美化度' }, svg('heart'), fmt(value)), h('span', { role: 'status' }, message || notice)),
      h('div', { class: 'mtrack' }, list.map((item, i) => milestone(item, i, value, take))));
    if (!focused) return;
    const target = box.querySelector('.mnode.ready') || box.closest('.milepanel')?.querySelector('[data-home-medal]');
    target?.focus({ preventScroll: true });
  }
  render();
  return box;
}

function milestone(item, index, value, take) {
  const gift = item.decor ? decorIcon(item.decor) : item.floor ? floorTex(item.floor).url : npcIco('man');
  const text = item.claimed ? '已领取' : item.reached ? '领取' : '差 ' + fmt(item.need - value);
  const name = item.name.replace(/^(摆设|解锁地面)「(.+)」$/, '$2');
  return h('button', {
    class: 'mnode' + (item.claimed ? ' got' : item.reached ? ' ready' : ''),
    'data-mile': item.need, disabled: !ready(item), title: item.name,
    onclick: click(e => take(e.currentTarget, index)),
  }, h('b', {}, svg('heart'), fmt(item.need)),
  h('img', { class: item.floor ? 'floor-sample' : '', src: gift, alt: '' }),
  h('span', {}, name), h('strong', {}, svg('coin'), '+' + fmt(item.coins)), h('em', {}, text));
}

function medalRow(source, visit) {
  const status = achievementState(medal, source);
  const note = status === 2 ? '奖章已收藏' : '美化达到 ' + medal.need + ' 可领 ' + fmt(achReward(medal)) + ' 噗灵';
  return h('div', { class: 'home-medal' }, svg('trophy'),
    h('div', {}, h('b', {}, '成就 · ' + medal.name), h('span', {}, note)),
    h('button', { 'data-home-medal': '', onclick: click(e => visit(e.currentTarget)) }, status === 1 ? '去领成就' : '查看成就'));
}
