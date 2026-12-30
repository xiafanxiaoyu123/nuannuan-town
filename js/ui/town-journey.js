// 花灯旅程与任务清单共用一条追踪设置。图上的灯只读已发放的记录，绝不从这里补发奖励。
import { S, bus, getStat } from '../core/state.js';
import { followJourney } from '../core/journey-actions.js';
import { h, fmt } from '../core/util.js';
import { QUESTS, SYSTEM_GUIDES } from '../shared/progression.js';
import { JOURNEY_ROUTES, OPEN_LESSONS, existingLessonCredit, lessonKey, routeLessons, stationProgress } from '../shared/town-journey.js';
import { BANDSTAND_UNLOCKS } from '../shared/bandstand-site.js';
import { postIllustration } from './components/post-illustration.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';

const SECTIONS = {
  start: { title: '初来小镇', hint: '选一条路线出发，途中换路也会保留已点亮的花灯。' },
  home: { title: '筑梦家园', hint: '按顺序点亮最后五盏，早已达成的条件会自动计入。' },
  encore: { title: '特别返场', hint: '四个额外目标可任意完成，各领一次奖励。' },
};
const ENCORE_ART = { bistro: 'dusk', project: 'bread', dye: 'rain', park: 'wheel' };

export function openJourney(game, tab, focus) {
  const source = S, ui = game.ui, view = stationProgress(source);
  const track = source.settings.track;
  const defaultTab = track?.startsWith('encore:') || source.quest >= QUESTS.length ? 'encore'
    : source.quest < OPEN_LESSONS ? 'start' : 'home';
  let page = SECTIONS[tab] ? tab : defaultTab;
  let panel, offReplace, offReset;
  const body = h('div', { class: 'journey', 'data-journey': '', onkeydown: navigateButtonGrid });
  const current = () => source === S && body.isConnected && panel && !panel.veil._closed;
  const select = (key, button) => {
    if (!current() || !body.contains(button)) return;
    if (!followJourney(source, key)) {
      ui.toast('进度已有变化，重新打开手账看看吧。');
      return;
    }
    panel.close(true);
    ui.toast('已追踪，点箭头走近发光的地方。');
  };
  const visit = (event, open) => {
    if (!current() || !body.contains(event.currentTarget)) return;
    const focus = page === 'home' ? '[data-journey-rooms]' : '[data-journey-music]';
    panel.close(true);
    ui.withBack(() => openJourney(game, page, focus), '花灯旅程', open);
  };
  function show(id, refocus = false) {
    page = id;
    const counts = {
      start: [view.lights.slice(0,OPEN_LESSONS).filter(Boolean).length, OPEN_LESSONS],
      home: [view.lights.slice(OPEN_LESSONS).filter(Boolean).length, QUESTS.length - OPEN_LESSONS],
      encore: [view.encores, SYSTEM_GUIDES.length],
    };
    const tabs = Object.entries(SECTIONS).map(([key, section]) =>
      h('button', { type: 'button', 'data-journey-tab': key, 'aria-pressed': String(key === page),
        onclick: click(e => {
          if (current() && body.contains(e.currentTarget)) show(key, true);
        }, 'tab') }, section.title, h('b', { class: 'num' }, counts[key].join('/'))));
    const locked = page !== 'start' && source.quest < OPEN_LESSONS;
    const hint = locked ? `先点亮初来小镇的 ${OPEN_LESSONS} 盏花灯，还差 ${OPEN_LESSONS - counts.start[0]} 盏。` : SECTIONS[page].hint;
    const content = page === 'start' ? JOURNEY_ROUTES.map(r => routeCard(source, r, select))
      : page === 'home' ? homeStops(source, view, select) : encoreCards(source, select);
    body.dataset.journey = page;
    body.replaceChildren(
      h('div', { class: 'journey-top' },
        h('strong', {}, '花灯旅程'), lanterns(view.lights),
        h('span', { class: 'journey-score num' }, view.count + '/' + QUESTS.length)),
      h('nav', { class: 'journey-tabs', 'aria-label': '旅程章节' }, tabs),
      h('div', { class: 'journey-routes' }, content),
      h('div', { class: 'journey-foot' }, h('span', { role: 'status' }, hint),
        page === 'home' && ui.roomAlbum
          ? h('button', { class: 'journey-music', 'data-journey-rooms': '', onclick: click(e => visit(e, () => ui.roomAlbum())) }, '家园共鸣')
          : ui.bandstand && h('button', { class: 'journey-music', 'data-journey-music': '', onclick: click(e => visit(e, () => ui.bandstand())) },
          '♫ 花愿音乐台', h('b', {}, BANDSTAND_UNLOCKS.filter(n => n <= view.count).length + '/4'))));
    if (refocus) body.querySelector('[data-journey-tab="' + id + '"]')?.focus({ preventScroll: true });
  }
  show(page);
  panel = ui.modal(body, { cls: 'journey-modal', ariaLabel:'花灯旅程',
    onClose: () => { offReplace?.(); offReset?.(); } });
  if (panel.content !== body) return panel;
  offReplace = bus.on('stateReplaced', () => panel.close(true));
  offReset = bus.on('reset', () => panel.close(true));
  if (focus) body.querySelector(focus)?.focus({ preventScroll: true });
  return panel;
}

function lanterns(lights) {
  return h('span', { class: 'journey-lamps', 'aria-hidden': 'true' },
    lights.map((on, i) => h('i', { class: on ? 'on' : '', title: QUESTS[i].text })));
}

function routeCard(source, route, select) {
  const list = routeLessons(source, route);
  const next = list.find(q => !q.done);
  const count = list.filter(q => q.done).length;
  return stopCard(source, {
    key:'guide:' + route.id, art:route.art, name:route.name, next, count:count + '/' + list.length,
    summary:route.line, complete:!next,
  }, select);
}

function encoreCards(source, select) {
  return SYSTEM_GUIDES.map(item => {
    const done = !!source.stats[lessonKey(item.id)];
    return stopCard(source, {
      key:'encore:' + item.id, art:ENCORE_ART[item.id], name:item.where, next:item,
      locked:source.quest < item.after, complete:done, summary:item.text,
    }, select);
  });
}

function stopCard(source, item, select) {
  const { key, next, name, art, count, complete, locked } = item;
  const done = complete || locked;
  const following = !done && !source.settings.questOff && source.settings.track === key;
  // 回到旧档补灯时保留原路线灯数，操作、进度与报酬都以实际要做的那一站为准。
  const index = next?.catchUp ?? next?.index;
  const task = index != null ? QUESTS[index] : next;
  const credit = index != null ? existingLessonCredit(source, task) : '';
  const current = task && Math.min(task.need, getStat(task.stat, source));
  const reached = !complete && (!!credit || current === task.need);
  const title = stopStatus({ complete, reached, locked, following });
  const action = complete ? item.summary : credit || next.text;
  const progress = !complete && task.need > 1 && fmt(current) + '/' + fmt(task.need);
  return h('button', { class:'journey-route', type:'button', disabled:done,
    'data-journey-go':key, 'data-lit':String(complete), 'aria-pressed':String(following),
    title:item.summary, 'aria-label':[name, count && '已点亮 '+count, action, progress && '本步 '+progress,
      title, !complete && '奖励 '+fmt(task.reward)+' 噗灵'].filter(Boolean).join('，'), onclick:click(e => select(key, e.currentTarget)) },
  postIllustration(art), h('span', { class:'journey-copy' },
    h('span', { class:'journey-name' }, h('b', {}, name), count && h('small', {class:'num'}, '灯 '+count)),
    h('span', { class:'journey-what' }, action),
    h('span', { class:'journey-reward' }, complete ? svg('check') : locked ? svg('lock') : svg('flag'), title,
      progress && h('span', { class:'journey-step num' }, '本步 '+progress),
      !complete && h('small', {}, '+' + fmt(task.reward) + ' 噗灵'))));
}

function stopStatus({ complete, reached, locked, following }) {
  if (complete) return '已完成';
  if (reached) return '待计入';
  if (locked) return '待开启';
  return following ? '追踪中' : '跟随';
}

function homeStops(source, view, select) {
  return QUESTS.slice(OPEN_LESSONS).map((q, i) => {
    const index = i + OPEN_LESSONS, done = view.lights[index], active = index === source.quest;
    const progress = Math.min(q.need, getStat(q.stat, source));
    const status = done ? '已点亮' : progress >= q.need ? '待计入' : active ? '跟随 ›' : '待开启';
    return h('button', { class:'journey-home', type:'button', disabled:!active, 'data-lit':String(done),
      'aria-label':[q.text, !done && fmt(progress)+'/'+fmt(q.need), status, '奖励 '+fmt(q.reward)+' 噗灵'].filter(Boolean).join('，'),
      'data-journey-stop':q.id, onclick:click(e => select('guide', e.currentTarget)) },
    h('b', { class:'num' }, index + 1), h('span', {}, q.text),
    h('small', {class:'num'}, done ? '' : fmt(progress) + '/' + fmt(q.need)),
    h('em', {}, '+' + fmt(q.reward)), h('strong', {}, status));
  });
}
