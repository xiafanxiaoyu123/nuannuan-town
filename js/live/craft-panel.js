// 星梦裁缝铺的单次制作会话。只在玩家确认当前图纸时调用原制作结算，切页与比较不保存状态。
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { S, bus, save, spend, checkAch, checkQuest, visitLocked } from '../core/state.js';
import { clothIcon } from '../core/icons.js';
import { CRAFT_SETS } from '../craft-outfits.js';
import { craftPlan, craftSet, craftStatus, craftTrackKey } from '../shared/craft-mats.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { live } from './api.js';
import { craftRecipe, craftCompare, craftSources } from './craft-pages.js';

const tabs = [
  ['recipe', '配方', craftRecipe], ['compare', '两套对照', craftCompare], ['sources', '六店材料', craftSources],
];
const plans = () => CRAFT_SETS.map(set => craftPlan(S, set.id));
const projectOpen = () => !!S.live?.project && live.project().done;
const selectInitial = (rows, setId) => {
  const recipe = rows.find(row => row.set.id === setId)
    || rows.find(row => !row.owned && craftTrackKey(row.set) === S.settings.track)
    || rows.find(row => row.ok);
  if (recipe) return recipe;
  const todo = rows.filter(row => !row.owned);
  const canCollect = row => projectOpen() || !row.ingredients.some(m => m.shop === 'bakery' && m.missing);
  const nearest = todo.filter(canCollect).sort((a, b) => b.ready / b.total - a.ready / a.total);
  return nearest[0] || todo[0] || rows[0];
};

export function craftPanel(ui, opts = {}) {
  const source = S, game = ui.game;
  const body = h('div', { class: 'craft' });
  let modal, rows = plans();
  let updateQueued = false;
  let selected = selectInitial(rows, opts.setId);
  let otherId = opts.otherId, page = opts.page || 'recipe';
  const back = opts.onBack ? opts : ui._pendingModalBack;
  const valid = e => {
    if (source !== S || visitLocked() || globalThis.__nuannuanDecorTransaction || game?.busy || game?.town?.decor?.active) return false;
    if (!body.isConnected || !body.contains(e.currentTarget) || modal.veil._closed) return false;
    return [...ui.root.querySelectorAll(':scope > .veil:not(.out)')].at(-1) === modal.veil;
  };
  const activate = action => e => { if (valid(e)) action(e); };
  const button = (key, value, label, action, attrs = {}) => h('button', {
    type: 'button', ['data-craft-' + key]: value, onclick: activate(action), ...attrs,
  }, label);
  const navigate = (selector, open) => {
    const reopen = () => craftPanel(ui, { setId: selected.set.id, page, otherId, focusSelector: selector, onBack: back?.onBack, backLabel: back?.backLabel });
    modal.close(true);
    ui.withBack(reopen, '特殊制作', open);
  };
  const shop = id => {
    if (id === 'bakery' && !projectOpen()) {
      if (game?.guideToBakerySite) { modal.close(true); game.guideToBakerySite(); }
      return;
    }
    // 场景交互会触发首次自动开店。查材料只打开选关页，玩家可以原路返回图纸。
    navigate(`[data-craft-source="${id}"]`, () => ui.shopPanel(id));
  };
  const wardrobe = () => navigate('[data-craft-open-wardrobe]', () => {
    if (selected.owned && game.wardrobe) game.wardrobe._focusTarget = { sel: 'd_' + selected.set.id, previewCraft: selected.set.id };
    return game.openWardrobe('closet');
  });
  const book = () => navigate('[data-craft-book]', () => ui.bookPanel({ cur: 'set', selId: selected.set.id }));
  const select = id => {
    const next = rows.find(row => row.set.id === id);
    if (!next || selected === next) return;
    if (page !== 'compare' || otherId === id) otherId = selected.set.id;
    selected = next;
    audio.sfx('tab');
    render(`[data-craft-suit="${id}"]`);
  };
  const follow = expected => {
    const { set } = selected;
    if (expected !== S.settings.track || craftStatus(S, set.id).owned) {
      render(`[data-craft-suit="${set.id}"]`);
      ui.toast('进度有更新，请再确认要追踪的图纸。');
      return;
    }
    const key = craftTrackKey(set);
    const stop = key === expected;
    S.settings.track = stop ? '' : key;
    if (!stop) S.settings.questOff = false;
    save();
    bus.emit('quest');
    render('[data-craft-track]');
    ui.toast((stop ? '已取消追踪' : '已追踪') + '「' + set.name + '」');
  };
  const toTab = id => {
    if (page === id) return;
    page = id; audio.sfx('tab'); render(`[data-craft-tab="${id}"]`);
  };
  const compare = activate(e => { otherId = e.currentTarget.value; render('[data-craft-compare]'); });
  const make = () => {
    const id = selected.set.id;
    const result = craftSet(S, id, spend);
    if (!result.ok) {
      audio.sfx('error'); render(`[data-craft-suit="${id}"]`); ui.toast(result.reason); return;
    }
    audio.sfx('fanfare');
    bus.emit('collection');
    checkQuest(); checkAch(); save();
    page = 'recipe';
    render('[data-craft-open-wardrobe]');
    feel.cue('collect_pop', { sfx: false, el: body.querySelector(`[data-craft-suit="${id}"]`) || body });
    feel.combo(rows.filter(row => row.owned).length, body);
  };
  const switchKeys = event => { if (navigateButtonGrid(event)) document.activeElement?.click(); };
  const suit = row => {
    const { set, owned, ready, total, ok } = row;
    const tracked = S.settings.track === craftTrackKey(set);
    const progress = owned ? '已收入衣橱' : tracked ? `追踪 ${ready}/${total}` : ok ? '可以制作' : `备料 ${ready}/${total}`;
    return button('suit', set.id, [
      h('img', { src: clothIcon('d_' + set.id), alt: '' }),
      h('span', {}, h('b', {}, set.name), h('small', {}, progress)),
    ], () => select(set.id), { class: 'craft-suit' + (owned || ok ? ' ready' : ''), 'aria-pressed': String(selected === row) });
  };
  const footer = () => {
    const { set, owned, coinsShort, ok, total, ready } = selected;
    const missing = [total > ready && `${total - ready} 份材料`, coinsShort && fmt(coinsShort) + ' 噗灵'].filter(Boolean);
    const info = owned ? '五个部件已入衣橱' : ok ? '材料与工费已齐' : '缺 ' + missing.join('、');
    return h('footer', { class: 'craft-footer', onkeydown: navigateButtonGrid },
      h('div', { 'aria-live': 'polite' }, h('b', {}, set.name), h('small', {}, info)),
      ui.bookPanel && button('book', '', '图鉴', book),
      game?.openWardrobe && button('open-wardrobe', '1', owned ? '去试穿' : '衣橱', wardrobe, { class: owned ? 'green' : '' }),
      button('make', set.id, owned ? '已制作' : `制作 · ${fmt(set.coins)} 噗灵`, make,
        { class: 'craft-make', disabled: !ok, 'data-craft-inspector-cta': set.id }));
  };
  const restoreFocus = selector => {
    body.querySelector(`[data-craft-suit="${selected.set.id}"]`)?.scrollIntoView?.({ block: 'nearest' });
    if (!selector) return;
    const target = body.querySelector(`[data-craft-page="${page}"] ${selector}`) || body.querySelector(selector);
    target?.focus?.({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'nearest' });
  };
  const render = (focusSelector = '', preserve = false) => {
    updateQueued = false;
    if (modal) {
      const id = selected.set.id;
      rows = plans();
      selected = rows.find(row => row.set.id === id);
    }
    const scroll = body.querySelector('.craft-suits')?.scrollTop || 0;
    const inspectorTop = preserve ? body.querySelector('.craft-inspector').scrollTop : 0;
    const alternatives = rows.filter(row => !row.owned && row !== selected);
    const overlap = row => row.ingredients.some(m => selected.set.mats[m.id]);
    const other = alternatives.find(row => row.set.id === otherId) || alternatives.find(overlap) || alternatives[0];
    otherId = other?.set.id;
    const track = S.settings.track;
    const ctx = {
      state: S, selected, alternatives, other, button, compare, select, shop,
      projectOpen: projectOpen(), canGuide: !!game?.guideToBakerySite,
      tracked: track === craftTrackKey(selected.set), follow: () => follow(track),
    };
    body.replaceChildren(
      h('header', { class: 'craft-head' },
        h('b', {}, `五星套装 ${rows.filter(row => row.owned).length}/${rows.length}`),
        h('div', { class: 'craft-tabs', onkeydown: switchKeys }, tabs.map(([id, name]) =>
          button('tab', id, name, () => toTab(id), { 'aria-pressed': String(page === id) })))),
      h('div', { class: 'craft-suits', onkeydown: switchKeys }, rows.map(suit)),
      h('section', { class: 'craft-inspector' }, tabs.map(([id, name, view]) =>
        h('div', { class: 'craft-page', 'data-craft-page': id, 'aria-label': name, hidden: page !== id }, view(ctx)))),
      footer());
    body.querySelector('.craft-suits').scrollTop = scroll;
    if (preserve) body.querySelector('.craft-inspector').scrollTop = inspectorTop;
    if (modal) restoreFocus(focusSelector);
  };
  // 花费、掉落和入柜可能在同一帧发生。等整笔结算结束再同时更新两张图和页脚。
  const queueUpdate = () => {
    if (updateQueued) return;
    updateQueued = true;
    queueMicrotask(() => {
      if (!updateQueued || source !== S || !body.isConnected || modal.veil._closed) return;
      const focus = document.activeElement;
      const attr = body.contains(focus) && focus.getAttributeNames().find(name => name.startsWith('data-craft-'));
      const selector = attr && `[${attr}="${CSS.escape(focus.getAttribute(attr))}"]`;
      render(selector, true);
    });
  };
  render();
  const subscriptions = [];
  modal = ui.modal(body, {
    ribbon: '星梦裁缝铺 · 特殊制作', cls: 'live-modal craft-modal',
    onBack: back?.onBack, backLabel: back?.backLabel,
    onClose: () => subscriptions.forEach(off => off()),
  });
  if (!modal.box.contains(body)) return modal;
  for (const event of ['reset', 'stateReplaced']) subscriptions.push(bus.on(event, () => modal.close(true)));
  for (const event of ['played', 'coins', 'collection', 'liveProject']) subscriptions.push(bus.on(event, queueUpdate));
  restoreFocus(opts.focusSelector);
  return modal;
}
