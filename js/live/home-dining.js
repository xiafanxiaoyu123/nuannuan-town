// 家中餐桌只选择座位与真实库存。扣取、食用、收回和写盘统一由厨房事务负责。
import { S } from '../core/state.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { parseDishKey, availableDish, dishPrice } from '../shared/homestead.js';
import { dishName, moveNotice, retrieveHint, returnedDish, tableName } from '../shared/dining-summary.js';
import * as HL from '../shared/home-life-slices.js';

function tableMenu(table) {
  const kitchen = S.homestead;
  const placed = (kitchen?.placed || []).filter(p => p.surface === table.id && p.zone === table.zone);
  const atSeat = a => placed.find(p => p.anchor === a.id);
  const free = table.anchors.filter(a => !atSeat(a));
  const busy = kitchen?.tea?.surface === table.id;
  const remaining = busy ? 0 : Math.min(free.length, 12 - (kitchen?.placed?.length || 0));
  const keys = Object.keys(kitchen?.dishes || {}).filter(k => parseDishKey(k) && availableDish(S, k) > 0);
  keys.sort((a, b) => dishPrice(a) - dishPrice(b));
  const soup = keys.find(k => parseDishKey(k).recipe === 'pumpkin_soup');
  const first = keys[0], second = keys.find(k => parseDishKey(k).recipe !== parseDishKey(first).recipe) || keys[1];
  const pair = first && (second || availableDish(S, first) >= 2) ? [first, second || first] : null;
  return { atSeat, placed, free, busy, remaining, keys, pair, soup };
}

export function createDiningPanel({ game, ui, life, saveLife, valid, bindHlKeyNav, capturePanelFocus, restorePanelFocus }) {
  function open(rec, opts = {}) {
    const source = S;
    const world = game.homesteadWorld;
    const context = world?.contextFor(rec);
    const table = context?.surface && world.resolveSurface(context.surface);
    if (!table || table.rec !== rec || !valid(rec)) { ui.toast('请回到餐桌旁，再选一次桌面'); return false; }
    if (!opts.onBack && ui._pendingModalBack) { opts = { ...opts, ...ui._pendingModalBack }; ui._pendingModalBack = null; }
    const body = bindHlKeyNav(h('div', { class: 'hl-panel hl-dining' }));
    let dialog;
    const current = () => source === S && valid(rec) && world.resolveSurface(table.id)?.rec === rec;
    const button = (label, callback, attrs = {}) => h('button', {
      class: 'btn alt sm', ...attrs, onclick: event => {
        if (!dialog || dialog.veil?._closed || !event.currentTarget.isConnected) return;
        if (!current()) { dialog.close(true); ui.toast('餐桌位置有变化，请重新选择'); return; }
        callback();
      },
    }, label);
    function jump(kind, key) {
      audio.sfx('click'); dialog.close(true);
      const tableView = kind === 'table';
      const focusSelector = kind === 'kitchen' ? '[data-dining-kitchen]' : '[data-dining-open-table]';
      ui.withBack(() => current() && open(rec, { ...opts, focusSelector }), '餐桌小景', () => {
        if (tableView) return game.homesteadUI.openTable(context);
        if (kind === 'kitchen') return game.homesteadUI.openKitchen({ recipeId: 'pumpkin_soup' });
        game.homesteadUI.openPantry();
        const card = document.querySelector(`.hs-pantry [data-dish-key="${key}"]`);
        card?.focus({ preventScroll: true });
        card?.scrollIntoView({ block: 'center' });
      });
    }
    function serve(action) {
      const result = game.homesteadUI.applyTableAction(action);
      if (result.ok) { audio.sfx(action.type === 'retrieve' ? 'pop' : 'serve'); feel.cue('ui_confirm'); }
      const key = result.ok && action.type === 'retrieve' ? result.key : '';
      paint(key ? returnedDish(S.homestead, key) : result.message, key);
    }
    function seat(a, menu) {
      const p = menu.atSeat(a);
      const item = h('div', { class: 'hl-place', 'data-seat': a.id }, h('small', {}, a.label),
        h('strong', {}, p ? dishName(p.key) : '空位'));
      if (!p || menu.busy) return item;
      item.append(h('small', {}, retrieveHint(S.homestead, p.key)), h('div', { class: 'hl-row' },
        button('收回', () => serve({ type: 'retrieve', instanceId: p.id }), { 'data-dining-retrieve': p.id }),
        button('品尝', () => {
          item.lastChild.replaceChildren(
            button('吃掉这份', () => serve({ type: 'eatPlaced', instanceId: p.id }), { class: 'btn gold sm', 'data-dining-eat': p.id }),
            button('留着', () => paint()));
          item.lastChild.lastChild.focus({ preventScroll: true });
        }, { 'data-dining-taste': p.id })));
      return item;
    }
    function paint(message, returned) {
      const snap = capturePanelFocus(body);
      const menu = tableMenu(table);
      const name = tableName(table, world.getSurfaces());
      const notice = moveNotice(S.homestead, table.id);
      const vessel = HL.mealVessel(life().meal.vessel);
      const single = key => serve({ type: 'place', ...context, key, anchor: menu.free[0].id });
      const pair = menu.remaining >= 2 && menu.pair;
      const fromKitchen = menu.remaining > 0 && menu.soup;
      const advice = menu.busy ? '茶会正在使用这张餐桌，结束后会恢复原来的摆盘。'
        : !menu.remaining ? (menu.free.length ? '已经摆了 12 份料理，先收回一份吧。' : '座位已经摆满，可以收回或品尝桌上的料理。')
        : !menu.keys.length ? '成品柜还空着。可以先去厨房煮一碗南瓜汤。'
        : `从成品柜端到${menu.free[0].label}，每次摆一份。`;
      body.replaceChildren(
        h('div', { class: 'hl-row' }, h('h2', {}, name), h('span', { class: 'hl-line' }, `${menu.placed.length} / ${table.anchors.length} 盘`),
          button('打开餐桌界面', () => jump('table'), { 'data-dining-open-table': '1' })),
        h('div', { class: 'hl-seat-pair' }, table.anchors.map(a => seat(a, menu))),
        h('p', { class: 'hl-note', role: 'status' }, message || advice,
          returned && button('在冰箱查看', () => jump('pantry', returned), { 'data-dining-find': returned })),
        notice && h('p', { class: 'hl-line', 'data-dining-move': table.id }, notice),
        h('div', { class: 'hl-row' },
          pair && button('成套摆桌 · ' + pair.map(dishName).join(' ＋ '), () => serve({ type: 'placePair', ...context, keys: pair }),
            { class: 'btn gold sm', 'data-dining-pair': '1' }),
          fromKitchen && button('端上' + dishName(fromKitchen), () => single(fromKitchen), { 'data-bistro-dining-link': '1' }),
          !menu.soup && button('去厨房做南瓜汤', () => jump('kitchen'), { class: 'btn gold sm', 'data-bistro-dining-link': '1', 'data-dining-kitchen': '1' })),
        ...(!menu.remaining || !menu.keys.length ? [] : [h('div', { class: 'hl-grid hl-dishes' }, menu.keys.map(key =>
          button([h('span', {}, dishName(key)), h('i', {}, `余 ${availableDish(S, key)} 份 · 上桌 1 份`)], () => single(key),
            { class: 'hl-chip', 'data-dining-place': key })))]),
        h('div', { class: 'hl-row' }, h('span', { class: 'hl-line' }, '餐桌器皿'), HL.MEAL_VESSELS.map(v =>
          button(v.label, () => {
            life().meal.vessel = v.id; saveLife(); world.sync(); audio.sfx('click'); paint(`餐桌已换成${v.label}，下次摆盘也会沿用。`);
          }, { class: 'btn sm ' + (vessel.id === v.id ? 'gold' : 'alt'), 'aria-pressed': String(vessel.id === v.id), 'data-vessel': v.id }))),
        h('p', { class: 'hl-line' }, HL.mealRouteInfo({ surface: table.name, count: menu.placed.length }).map(r => `${r.label}：${r.value}`).join(' · ')));
      restorePanelFocus(body, snap);
    }
    paint();
    dialog = ui.modal(body, { ribbon: '居家', cls: 'live-modal hl-room-modal', onBack: opts.onBack, backLabel: opts.backLabel });
    if (opts.focusSelector) body.querySelector(opts.focusSelector)?.focus({ preventScroll: true });
    return dialog;
  }
  return open;
}
