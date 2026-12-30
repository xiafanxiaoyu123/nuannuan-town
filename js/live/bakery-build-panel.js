import { h, fmt } from '../core/util.js';
import { S, bus, visitLocked } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { svg } from '../ui/components/svg.js';
import { priceTag } from '../ui/components/price-tag.js';
import { SYSTEM_GUIDES } from '../shared/progression.js';
import { live } from './api.js';
import { atCommunitySite, guideToCommunitySite, refreshBakerySign } from './community-site.js';
import { bakeryIco, siteIco } from './props.js';

const starter = SYSTEM_GUIDES.find(g => g.id === 'project');
const firstReward = () => starter && S.quest >= starter.after && !S.stats.guide_project ? starter.reward : 0;

const PHASE_NOTES = [
  '小满把工地围了起来。石炉要稳，地基就得打得结实。',
  '屋梁架好，雨水就淋不着烤炉和面粉了。',
  '最后装上烤炉和招牌。开张那天，小满想请大家闻闻第一炉面包的香气。',
  '小满把第一炉小圆包摆上了货架。街坊们也开始筹备花园和海边的木台。',
];

function planSketch(p) {
  return h('aside', { class: 'bd-art' },
    h('strong', {}, p.done ? '开业留念' : '东街 · 工程图'),
    h('img', { src: p.done ? bakeryIco() : siteIco(p.phase), alt: p.done ? p.name : '已完成 ' + p.phase + ' 期的工地' }),
    h('p', {}, PHASE_NOTES[p.phase]));
}

function timeline(p) {
  return h('ol', { class: 'phases' }, p.phases.map((row, i) =>
    h('li', { class: i < p.phase ? 'done' : i === p.phase ? 'cur' : '' },
      h('strong', {}, h('i', {}, i < p.phase ? svg('check') : i + 1), row.name),
      h('span', {}, i < p.phase ? '已完工' : fmt(row.cost) + ' 噗灵'))));
}

function budgetHint(p, minimum, quote, message) {
  const next = p.phases[p.phase + 1];
  if (quote) {
    const bonus = firstReward(), debit = LOCAL_PLAY ? 0 : quote.amount;
    const bill = LOCAL_PLAY ? '试玩不扣款' : '先扣 ' + fmt(debit);
    const receipt = bill + (bonus ? '，见习 +' + bonus : '') + '，结余 ' + fmt(quote.coins - debit + bonus);
    if (quote.amount < p.remaining) return receipt + ' · 本期还需 ' + fmt(p.remaining - quote.amount);
    return receipt + (next ? ' · 付后进入' + next.name : ' · 付后开业');
  }
  if (LOCAL_PLAY) return message || '自由试玩不扣款，选好金额再确认。';
  if (S.coins >= p.remaining) return message || '可补齐本期，也可以分次出资。';
  const gap = '补齐还差 ' + fmt(p.remaining - S.coins) + ' 噗灵';
  if (message || minimum === p.remaining) return message + gap + '。';
  if (S.coins < minimum) return gap + '，分次出资还差 ' + fmt(minimum - S.coins) + '。';
  return gap + '，可先分次出资。';
}

export function openBakeryBuild(ui, onChange, opts = {}) {
  const body = h('div', { class: 'build', onkeydown: navigateButtonGrid });
  const source = S;
  let dialog, selection = null;
  const usable = () => !visitLocked() && !ui.game?.busy && !ui.game?.town?.decor?.active;
  function button(field, label, action, extra = {}) {
    return h('button', { class: 'btn alt sm', type: 'button', 'data-build': field, ...extra, onclick: event => {
      if (!body.contains(event.currentTarget) || event.currentTarget.disabled || !body.isConnected || dialog?.veil?._closed) return;
      if (source !== S || !usable()) { dialog.close(); return; }
      audio.init(); audio.sfx('tab');
      action(event);
    } }, label);
  }

  function submit(offer) {
    const before = live.project(), bonus = firstReward();
    const next = live.fund(offer.amount, offer);
    selection = null;
    if (before.phase === next.phase && before.paid === next.paid) {
      render('工地或余额有变，请重新选择金额。');
      return;
    }
    const advanced = before.phase !== next.phase;
    feel.cue(advanced ? 'combo_up' : 'ui_confirm');
    if (advanced) audio.sfx('fanfare');
    onChange?.(next, false);
    const result = advanced && !next.done
      ? before.phases[before.phase].name + '完成，进入' + next.phases[next.phase].name + '。'
      : '已出资 ' + fmt(offer.amount) + ' 噗灵。';
    render(result + (bonus && S.stats.guide_project ? ' 见习奖励 +' + bonus : ''));
  }

  function budget(p, message) {
    const step = p.phases[p.phase];
    const balance = S.coins;
    const amounts = [100, 500, 2000].filter(n => n < p.remaining).concat(p.remaining);
    const controls = amounts.map(n => {
      const disabled = !LOCAL_PLAY && n > balance;
      return button(String(n), n === p.remaining ? '补齐本期' : fmt(n), () => {
        selection = { source, row: S.live.project, phase: p.phase, paid: p.paid, coins: balance, amount: n };
        render('', String(n));
      }, { disabled, 'aria-pressed': String(n === selection?.amount), 'aria-label': '出资 ' + fmt(n) + ' 噗灵' });
    });
    const preview = budgetHint(p, amounts[0], selection, message);
    const quote = selection;
    return h('section', { class: 'fund' },
      h('div', { class: 'bd-summary' }, h('b', {}, step.name + ' · ' + step.note), h('span', {}, '还需 ' + fmt(p.remaining))),
      h('div', { class: 'bd-line' }, h('i', { style: { width: 100 * p.paid / step.cost + '%' } })),
      h('div', { class: 'bd-summary' }, h('span', {}, '本期 ' + fmt(p.paid) + ' / ' + fmt(step.cost)), h('span', {}, '持有 ', priceTag(balance))),
      h('div', { class: 'bd-options' }, controls),
      h('div', { class: 'bd-confirm' }, h('b', { 'aria-live': 'polite' }, preview),
        button('confirm', '确认出资', () => submit(quote), { class: 'btn gold', disabled: !quote })));
  }

  function opening(p) {
    refreshBakerySign(ui, p);
    const shop = button('open', [svg('play'), '进店营业'], () => {
      dialog.close(true);
      if (onChange) onChange(p, true);
      else ui.withBack(() => openBakeryBuild(ui, onChange, opts), '新街区', () => bus.emit('openShop', 'bakery'));
    }, { class: 'btn' });
    const route = ui.game?.town && !atCommunitySite(ui.game, p.id) &&
      button('route', [svg('mapPin'), '指路到店门'], () => guideToCommunitySite(ui.game, p.id, () => dialog.close(true)));
    const projects = ui.communityPanel && button('community', [svg('sprout'), '查看公共建设'], () => {
      dialog.close(true);
      ui.withBack(() => openBakeryBuild(ui, onChange, opts), '新街区', () => ui.communityPanel());
    });
    return [h('p', { class: 'bd-built', role: 'status' },
      '东街的麦香面包房开张了！单人营业先选两种面包和一样设备。'),
      shop, h('div', { class: 'bd-options' }, route, projects)];
  }

  function render(message = '', focus = '') {
    const p = live.project(), hadFocus = body.contains(document.activeElement);
    const main = h('section', { class: 'bd-main' },
      h('header', {}, h('h2', {}, p.name), h('span', {}, '总计 ' + fmt(p.spent) + ' / ' + fmt(p.total))),
      timeline(p), p.done ? opening(p) : budget(p, message));
    body.replaceChildren(planSketch(p), main);
    if (hadFocus) {
      const next = body.querySelector('[data-build="' + (focus || 'open') + '"]:not(:disabled)') || body.querySelector('button:not(:disabled)');
      next?.focus({ preventScroll: true });
    }
  }
  render();
  // 开着工地时也可能有收入。已选金额保留原报价，由 fund 在确认时再核对。
  const refresh = () => {
    if (!selection && source === S && body.isConnected && body.querySelector('.fund')) render();
  };
  const listeners = [bus.on('stateReplaced', () => dialog?.close()), bus.on('coins', refresh), bus.on('liveProject', refresh)];
  const off = () => listeners.forEach(unsubscribe => unsubscribe());
  dialog = ui.modal(body, { ribbon: '新街区', cls: 'live-modal bakery-build-modal',
    onBack: opts.onBack, backLabel: opts.backLabel, onClose: off });
  if (dialog.veil && !dialog.veil.contains(body)) off();
  return dialog;
}
