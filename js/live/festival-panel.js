import { h } from '../core/util.js';
import { S, bus, visitLocked } from '../core/state.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { festivalCalendar } from '../shared/festival-calendar.js';
import { mdText } from '../shared/calendar.js';
import { svg } from '../ui/components/svg.js';
import { faceSay, foldTip } from '../ui/components/scene-page.js';
import { npcIco } from '../core/icons.js';
import { NPCS } from '../shared/residents.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { FISH } from '../models/items.js';
import { FESTIVAL_ACTIVITIES } from './festival-guide.js';
import { festivalAlbum, festivalCompleted } from './festival-memory.js';
import { festivalStamp } from './festival-postcards.js';
import { drumExcerpt } from './festival-drums.js';

// 每个节日三步各配一枚图标，看图就知道要做什么。
const STEP_ICON = { sakura: ['eye', 'bulb', 'palette'], summer: ['music', 'hand', 'star'], harvest: ['bag', 'check', 'gift'], snow: ['hand', 'up', 'ribbon'] };
const hostFace = name => npcIco(NPCS.find(r => r.name === name)?.id || 'nuo');
const field = v => typeof v === 'string' ? v : '';
const period = f => mdText(f.from) + ' — ' + mdText(f.to);
const timeLeft = f => f.remaining === 1 ? '今天最后一天' : f.remaining ? '含今天还剩 ' + f.remaining + ' 天' : '还有 ' + f.until + ' 天';
const keys = e => navigateButtonGrid(e);

export function openFestivalPanel(ui, requested, opts = {}) {
  const source = S, day = S.gday || 0, game = ui.game;
  const { date, festivals, currentFestival, nextFestival } = festivalCalendar(day);
  let selected = festivals.find(f => f.id === requested?.id) || currentFestival || nextFestival;
  let pane = opts.pane === 'album' ? 'album' : 'invite', page = 0, modal, excerpt;
  const body = h('div', { class: 'fest' });
  const pageBody = h('section', { class: 'fest-page', 'aria-label': '节日详情' });
  const stillHere = () => body.isConnected && !modal?.veil?._closed && source === S && day === (S.gday || 0);
  const press = action => e => {
    if (!body.contains(e.currentTarget) || !stillHere()) return;
    audio.init();
    audio.sfx('tab');
    action();
  };
  const select = (f, section, index, focus) => {
    selected = f;
    pane = section;
    page = index;
    render();
    body.querySelector(focus)?.focus({ preventScroll: true });
  };
  const nav = h('nav', { class: 'fest-list', 'aria-label': '全年节日', onkeydown: keys }, festivals.map(f =>
    h('button', { class: 'fest-item', 'data-fest-item': f.id, style: { '--c': f.tone },
      onclick: press(() => select(f, 'invite', 0, '[data-fest-item="' + f.id + '"]')) },
    festivalStamp(f.id), h('span', {}, h('b', {}, f.name), h('small', {}, f.remaining ? '进行中' : mdText(f.from) + ' 起')))));
  body.append(h('aside', { class: 'fest-index' }, h('h3', {}, '四季小聚'), nav, h('p', {}, '小镇历 · 每月 7 天')), pageBody);

  function openFish(fish) {
    const resume = selected, section = pane;
    modal.close(true);
    ui.bookPanel({ cur: 'fish', selId: fish.id, backLabel: resume.name,
      onBack: () => openFestivalPanel(ui, resume, { ...opts, pane: section, focusFish: true }) });
  }

  function invitation(f, activity, fish) {
    const names = activity.scene.split('与').join('、');
    return h('article', { class: 'fest-invitation' },
      h('h3', {}, activity.host + '的邀请 · ' + activity.title),
      faceSay(hostFace(activity.host), activity.intro),
      h('ol', { class: 'fest-journey', 'aria-label': '节日活动步骤' }, activity.steps.map((step, i) =>
        h('li', {}, svg(STEP_ICON[f.id]?.[i] || 'star'), h('b', {}, String(i + 1)), h('span', {}, step)))),
      h('p', { class: 'fest-where' }, svg('mapPin'), h('span', {}, h('b', {}, '广场 · ' + names), ' 两处都能参加。' + f.note)),
      fish && h('p', { class: 'fest-where' }, svg('fish'), h('span', {}, h('b', {}, '限定鱼 · ' + fish.name), ' 节日期间可以钓到。')),
      foldTip(activity.instruction, fish && '节期结束后，布景、节日限定鱼和对白一同退场。', '摊位提供材料，不消耗背包，不发放金币或物品。中途退出后从头开始。每天第一件完成的作品会收入节日相册。'));
  }

  function album(f, items) {
    if (!items.length) return h('article', { class: 'fest-blank' }, festivalStamp(f.id),
      h('h3', {}, f.name + '的第一张纪念还在等你'),
      h('p', {}, '在广场完成三步小聚，这里就会收到一张纪念。每个小镇日只收第一件，节后也能翻看最近三件。'));
    const item = items[page] || items[0], data = item.data || {};
    if (f.id === 'summer') excerpt = drumExcerpt(data.take);
    const details = (Array.isArray(item.details) ? item.details : []).slice(0, 5).map(field)
      .filter(line => line && !(excerpt && line.includes('回听')));
    const message = field(data.greeting) || field(item.text);
    const dates = items.length === 1 ? null : h('div', { class: 'fest-dates', onkeydown: keys }, items.map((memory, index) =>
      h('button', { 'data-fest-memory': index, 'aria-pressed': String(index === page),
        onclick: press(() => select(f, 'album', index, '[data-fest-memory="' + index + '"]')) }, field(memory.day) || '纪念 ' + (index + 1))));
    return h('article', { class: 'fest-keepsake' }, dates,
      h('div', { class: 'fest-portrait' }, festivalStamp(f.id, data),
        h('div', {}, h('small', {}, field(item.day) + ' · ' + FESTIVAL_ACTIVITIES[f.id].host),
          h('h3', {}, field(data.name) || field(item.title) || f.name), message && h('p', {}, message))),
      excerpt?.node,
      details.length ? h('ul', {}, details.map(line => h('li', {}, line))) : null,
      h('p', { class: 'fest-fine' }, '只收藏当天第一件作品。同一节日保留最近三件。'));
  }

  function route(point, scene) {
    if (!canGo(game) || !festivalSites(game, selected).includes(point)) {
      ui.toast('摊位现在不在这里，回到自己的小镇再看看吧。');
      return;
    }
    const { town } = game;
    const near = town.zone === 'town' && Math.hypot(town.pos.x - point.x, town.pos.z - point.z) < point.r;
    ui._tempGuide = near ? null : {
      source, track: S.settings.track, festivalPoint: point, zone: 'town',
      x: point.x, z: point.z, where: scene, manual: true, reach: .55, radius: point.r - .08,
    };
    modal.close(true);
    ui.toast(near ? scene + '就在旁边，点互动按钮参加。' : '点路标去' + scene + '，抵达后再参加。');
  }

  function venues(f, activity) {
    if (!f.remaining) return document.createDocumentFragment();
    const points = canGo(game) ? festivalSites(game, f) : [];
    if (!points.length) return h('p', { class: 'fest-closed' }, '在自己的小镇广场参加小聚。');
    const scenes = activity.scene.split('与');
    return h('div', { class: 'fest-venues', onkeydown: keys }, points.map((point, i) => {
      const scene = scenes[i] || activity.title;
      return h('button', { class: 'btn sm' + (i ? ' alt' : ''), 'data-fest-route': point.id,
        onclick: press(() => route(point, scene)) }, svg('mapPin'), '去' + scene);
    }));
  }

  function render() {
    excerpt?.stop(); excerpt = null;
    const f = selected, fish = FISH.find(x => x.fest === f.id), activity = FESTIVAL_ACTIVITIES[f.id];
    const items = festivalAlbum(f.id).reverse();
    body.style.setProperty('--c', f.tone);
    for (const btn of nav.children) {
      const active = btn.dataset.festItem === f.id;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    const tab = (key, text) => h('button', { 'data-fest-pane': key, 'aria-pressed': String(pane === key),
      onclick: press(() => select(f, key, 0, '[data-fest-pane="' + key + '"]')) }, text);
    const status = f.remaining && festivalCompleted(f.id) ? '已留念 · ' : '';
    pageBody.replaceChildren(
      h('header', { class: 'fest-hero' }, h('div', {}, h('h2', {}, f.name), h('em', {}, period(f))),
        h('div', { class: 'fest-today' }, h('b', {}, status + timeLeft(f)), h('small', {}, '今天 · ' + date.text))),
      h('nav', { class: 'fest-tabs', 'aria-label': '节日内容', onkeydown: keys }, tab('invite', '活动邀请'),
        tab('album', items.length ? '相册 · ' + items.length : '节日相册'),
        fish && ui.bookPanel && h('button', { 'data-fest-fish': fish.id, onclick: press(() => openFish(fish)) }, svg('fish'), '限定鱼')),
      h('div', { class: 'fest-scroll', tabindex: '0', role: 'region', 'aria-label': f.name + (pane === 'album' ? '相册' : '邀请') },
        pane === 'album' ? album(f, items) : invitation(f, activity, fish)),
      venues(f, activity));
  }

  render();
  const close = () => modal?.close(true), release = [];
  modal = ui.modal(body, { ribbon: '节日庆典', cls: 'live-modal festival-info-modal',
    onBack: opts.onBack, backLabel: opts.backLabel, onClose: () => { excerpt?.stop(); release.forEach(off => off()); } });
  if (modal.content !== body) return modal;
  release.push(bus.on('newDay', close), bus.on('reset', close), bus.on('stateReplaced', close));
  if (opts.focusFish) body.querySelector('[data-fest-fish]')?.focus({ preventScroll: true });
  return modal;
}

function canGo(game) {
  const town = game?.town;
  return !!town && app.view === town && !game.busy && !town.photoOn && !town.decor?.active && !visitLocked();
}

function festivalSites(game, f) {
  if (!f.remaining || game.festivalDecor?.id !== f.id) return [];
  return game.town.inter.filter(point => point.zone === 'town' && /^festival_\d+$/.test(point.id))
    .sort((a, b) => a.id.localeCompare(b.id));
}
