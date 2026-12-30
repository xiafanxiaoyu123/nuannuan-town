// 只根据本档的摆放位置、库存和余额列清单。每件家具仍由玩家亲手摆放，退出装修时统一结算。
import { S, bus, beauty, visitLocked } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { live } from '../live/api.js';
import { followJourney } from '../core/journey-actions.js';
import { h, fmt } from '../core/util.js';
import { decorIcon, roomDioramaIcon } from '../core/icons.js';
import { roomCollection, roomSetKey, suggestRoom, trackedRoomSet } from '../shared/room-resonance.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';

const where = { house: '屋里', home: '后院' };

export function openRoomAlbum(game, id) {
  const source = S, ui = game.ui;
  if (visitLocked()) return ui.toast('请先结束做客或迎客，再来布置家园。');
  if (game.busy || game.town.decor?.active || ui.title || ui.modals) return;
  const track = trackedRoomSet(source);
  let rooms = roomCollection(source, LOCAL_PLAY), suggested = suggestRoom(rooms);
  const chosen = rooms.find(r => r.set.id === (id || ui.tracked?.roomId)) || rooms.find(r => r.set === track) || suggested || rooms[0];
  const sheets = h('div', { class: 'ra-spread' });
  const tabs = h('nav', { class: 'ra-nav', 'aria-label': '家园套装' });
  const rewards = button => {
    if (source !== S || panel.veil._closed || !body.contains(button)) return;
    const selected = sheets.dataset.room;
    panel.close(true);
    ui.withBack(() => openRoomAlbum(game, selected), '家园共鸣', () => ui.homeRewards());
  };
  const body = h('div', { class: 'room-album', onkeydown: navigateButtonGrid },
    albumHeader(source, rooms, ui.homeRewards && rewards), tabs, sheets);
  let panel;
  const current = button => source === S && body.isConnected && !panel?.veil._closed && sheets.contains(button);
  const follow = (room, button) => {
    if (!current(button)) return;
    if (room.done) return suggested ? show(suggested, true) : panel.close();
    if (!followJourney(source, roomSetKey(room.set))) return ui.toast('进度有变化，请重新翻开图册。');
    panel.close(true);
    if (!room.short && game.town.zone === room.set.zone && game.town.canDecorate) return game.openDecor();
    ui.toast(room.short ? '先去挣些噗灵，攒够一件就会指向家园。' :
      '已追踪「' + room.set.name + '」，在' + where[room.set.zone] + '打开装修。');
  };
  const actions = room => actionBar(room, game.town, suggested, button => follow(room, button));
  function refreshBudget() {
    if (source !== S || panel.veil._closed) return;
    rooms = roomCollection(source, LOCAL_PLAY);
    suggested = suggestRoom(rooms);
    const room = rooms.find(r => r.set.id === sheets.dataset.room);
    const foot = sheets.querySelector('.ra-foot'), restoreFocus = foot.contains(document.activeElement);
    body.querySelector('[data-room-balance]').textContent = fmt(source.coins);
    foot.replaceWith(actions(room));
    if (restoreFocus) sheets.querySelector('[data-room-follow]').focus({ preventScroll: true });
  }
  function show(room, focus = false) {
    const selected = tabs.querySelector('[data-room-tab="' + room.set.id + '"]');
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab === selected));
    sheets.dataset.room = room.set.id;
    sheets.replaceChildren(sample(room.set, current), inventory(room), actions(room));
    if (focus) selected.focus({ preventScroll: true });
    if (tabs.isConnected) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  for (const [index, { set, done, have }] of rooms.entries()) {
    tabs.append(h('button', { type: 'button', 'data-room-tab': set.id, class: done ? 'complete' : '',
      onclick: click(e => { if (body.isConnected && !panel.veil._closed && source === S && tabs.contains(e.currentTarget)) show(rooms[index], true); }, 'tab') },
      h('span', {}, set.name), h('b', { class: 'num' }, done ? '✓' : have + '/' + set.items.length)));
  }
  show(chosen);
  const release = [];
  panel = ui.modal(body, { cls: 'room-album-modal', ariaLabel: '家园共鸣', onClose: () => release.forEach(off => off()) });
  if (panel.content !== body) return panel;
  if (!LOCAL_PLAY) release.push(bus.on('coins', refreshBudget));
  for (const name of ['stateReplaced', 'reset', 'zoneChanged']) release.push(bus.on(name, () => panel.close(true)));
  tabs.querySelector('[aria-pressed="true"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return panel;
}

function albumHeader(state, rooms, rewards) {
  const count = live.milestones().filter(item => item.reached && !item.claimed).length;
  return h('div', { class: 'ra-head' }, h('strong', {}, '家园共鸣'),
    h('span', { class: 'ra-sum' }, '集齐 ' + rooms.filter(r => r.done).length + '/' + rooms.length),
    rewards && h('button', { class: 'ra-rewards', 'data-room-rewards': '', 'data-ready': String(count > 0),
      onclick: click(e => rewards(e.currentTarget)) }, count ? '可领 ' + count + ' 档' : '阶段奖励'),
    h('b', { title: '美化度' }, svg('heart'), fmt(beauty(state))),
    !LOCAL_PLAY && h('b', { title: '持有噗灵' }, svg('coin'), h('span', { 'data-room-balance': '' }, fmt(state.coins))));
}

function sample(set, current) {
  const paper = h('img', { src: roomDioramaIcon(set.id), alt: set.name + '样板', draggable: false });
  const label = h('span', {}, '看俯视图');
  const toggle = button => {
    if (!current(button)) return;
    const overhead = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(overhead));
    paper.src = roomDioramaIcon(set.id, overhead);
    label.textContent = overhead ? '看立体图' : '看俯视图';
  };
  return h('div', { class: 'ra-sample', 'data-room-zone': set.zone },
    h('div', { class: 'ra-title' }, h('strong', {}, set.name), h('span', {}, where[set.zone])),
    h('button', { type: 'button', 'data-room-view': '', 'aria-pressed': 'false',
      'aria-label': set.name + '俯视图', onclick: click(e => toggle(e.currentTarget), 'tab') }, paper, h('b', {}, svg('rotate'), label)),
    h('p', {}, set.desc));
}

function inventory(room) {
  const items = room.pieces.map(({ def, installed, stock, cost }) => {
    const price = installed ? '已摆好' : stock ? '库存 ×' + stock : cost ? fmt(cost) : '免费';
    return h('div', { class: 'ra-piece', 'data-room-item': def.id, 'data-ready': String(!cost) },
      h('img', { src: decorIcon(def.id), alt: '', draggable: false }),
      h('span', {}, h('b', {}, def.name), h('small', {}, '美化 +' + def.beauty)),
      h('strong', {}, cost > 0 && svg('coin'), price));
  });
  return h('div', { class: 'ra-checklist' }, items,
    h('div', { class: 'ra-bonus' }, svg('heart'), (room.done ? '共鸣已生效 +' : '集齐额外 +') + (room.bonus || room.set.bonus),
      h('span', {}, '海风岛也计入')));
}

function actionBar(room, town, suggested, act) {
  const here = town.zone === room.set.zone && town.canDecorate;
  const label = room.done ? suggested ? '看下一套' : '合上图册' : room.short ? '先攒噗灵' : here ? '开始布置' : '追踪这套';
  const budget = room.cost ? '还需 ' + fmt(room.cost) + ' 噗灵' : '无需购买';
  const gap = room.gap ? ' · 差 ' + fmt(room.gap) : '';
  const tip = room.done ? '收起其中一件后，共鸣会重新计算' : '先摆' + room.next.def.name + ' · 完成装修再结算';
  return h('div', { class: 'ra-foot' },
    h('div', { role: 'status' }, h('b', {}, room.done ? '整套已摆好' : budget + gap),
      !room.done && h('em', {}, '美化 +' + room.gain), h('small', {}, tip)),
    h('button', { type: 'button', 'data-room-follow': room.set.id, onclick: click(e => act(e.currentTarget)) }, label));
}
