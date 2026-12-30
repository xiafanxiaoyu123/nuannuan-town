// 无尽准备页只编辑这一次选项。按下开始营业，调用方才把选择写入小游戏实例。
import { h } from '../core/util.js';
import { foodIco, uiMode3dIcon } from '../core/icons.js';
import { ENDLESS_PLANS, ENDLESS_ASSISTS, assistEffect } from '../shared/endless-slices.js';
import { svg } from '../ui/components/svg.js';
import { click, navigateButtonGrid } from '../ui/components/actions.js';

function choiceButton(data, icon, title, text, select) {
  return h('button', { type: 'button', class: 'endless-choice', ...data, onclick: click(select) },
    h('span', { class: 'shift-icon', 'aria-hidden': 'true' }, icon),
    h('span', { class: 'shift-description' }, h('b', {}, title), h('span', {}, text)));
}

function optionRow(label, choices) {
  return h('div', { class: 'endless-plan-grid', role: 'group', 'aria-label': label }, ...choices);
}

export function chooseEndlessShift(game, ui) {
  return new Promise(resolve => {
    let plan = game.plan, assist = game.assist, selection = null;
    const signal = game.abort.signal;
    const hearts = h('b'), loss = h('b'), risk = h('span');
    const label = h('span');
    const title = h('b'), task = h('span'), count = h('span');
    const badge = h('div', { class: 'endless-stamp', 'aria-live': 'polite', 'aria-atomic': 'true' },
      svg('ribbon'), title, task, count);
    const refresh = () => {
      for (const button of plans) button.setAttribute('aria-pressed', String(button.dataset.endlessPlan === plan.id));
      for (const button of helpers) button.setAttribute('aria-pressed', String(button.dataset.endlessAssist === assist.id));
      const extra = plan.lives + assistEffect({ assist: assist.id }).bonusLives;
      hearts.textContent = `开局 ${game.maxLives + extra} 心`;
      loss.textContent = `失误扣 ${plan.missCost} 心`;
      risk.textContent = plan.line;
      const stamp = game.shiftStamp(plan, assist);
      badge.hidden = !stamp;
      if (stamp) {
        badge.dataset.endlessStamp = stamp.key;
        badge.dataset.owned = String(stamp.owned);
        title.textContent = stamp.name;
        task.textContent = stamp.task;
        count.textContent = `${stamp.owned ? '已盖章' : '待收集'} · 本店 ${stamp.book.local}`;
      }
      label.textContent = `开始营业 · ${plan.name}`;
    };
    const plans = ENDLESS_PLANS.map(item => {
      const src = item.id === 'duo' ? uiMode3dIcon('endless') : foodIco('tea');
      return choiceButton({ 'data-endless-plan': item.id }, h('img', { src, alt: '' }), item.name, item.short,
        () => { plan = item; refresh(); });
    });
    const helpers = ENDLESS_ASSISTS.map(item => choiceButton(
      { 'data-endless-assist': item.id }, svg(item.id === 'momo' ? 'paw' : 'heart'), item.name, item.line,
      () => { assist = item; refresh(); }));
    const begin = () => {
      if (selection || signal.aborted || modal.veil._closed) return;
      selection = { plan, assist };
      modal.close(true);
    };
    const close = () => modal.close(true);
    const content = h('div', { class: 'endless-plan', onkeydown: e => navigateButtonGrid(e) },
      h('div', { class: 'endless-prep-head' },
        h('h2', {}, '今天怎么营业？'), h('span', { class: 'endless-prep-hd' }, game.shop.name)),
      optionRow('选择班次', plans),
      optionRow('选择帮手', helpers), badge,
      h('div', { class: 'endless-assists' },
        h('div', { class: 'endless-summary', 'aria-live': 'polite', 'aria-atomic': 'true' },
          h('span', {}, svg('heart'), hearts, loss), risk),
        h('button', { type: 'button', class: 'btn', 'data-endless-go': '1', onclick: click(begin) }, svg('play'), label)));
    refresh();
    const modal = ui.modal(content, {
      ribbon: '无尽营业', cls: 'live-modal endless-prep-modal',
      onClose: () => {
        signal.removeEventListener('abort', close);
        resolve(selection);
      },
    });
    signal.addEventListener('abort', close, { once: true });
    requestAnimationFrame(() => content.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }));
  });
}
