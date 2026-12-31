import { S, bus, save, flushSave, visitLocked } from '../core/state.js';
import { gameDate, MONTH_DAYS, YEAR_DAYS, mdText } from '../core/gametime.js';
import { festivalCalendar, townClock } from '../shared/festival-calendar.js';
import { dailyFunKey, getDailySupport, hasDailyMomoPet } from '../shared/momo-fortune.js';
import { townWeather, weatherDay } from '../shared/town-weather.js';
import { townParkBrief } from '../shared/seaside-park.js';
import { SHOW_START, SHOW_END } from '../shared/park-crowd.js';
import { daySeconds, creativeTimePaused } from '../core/preferences.js';
import { SEASONS, seasonForMonth } from '../world/seasons.js';
import { app } from '../core/app.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { removeToast } from './toast-lifetime.js';
import { svg } from './components/svg.js';
import { navigateButtonGrid } from './components/actions.js';

const ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SPEEDS = [[320, '原速'], [640, '悠闲'], [960, '慢生活']];
const keys = e => navigateButtonGrid(e);

export function calendarInfo() {
  const almanac = festivalCalendar(S.gday);
  const { date } = almanac, season = seasonForMonth(date.month);
  const nextSeason = ORDER[(ORDER.indexOf(season) + 1) % ORDER.length];
  const daysToSeason = (3 - ((date.month - 3 + 12) % 3)) * MONTH_DAYS - date.day + 1;
  const clock = townClock(S.clock);
  const watched = S.park?.showDay === date.n;
  const open = S.clock >= SHOW_START && S.clock < SHOW_END && !watched;
  const schedule = watched ? '今天的大秀已开过场，明晚再来。'
    : open ? '夜场开放中。在园内退出乘坐与编辑，就能等到大秀开场。'
    : '每晚 20:00—23:00 可在园内等候大秀开场。';
  return { ...almanac, season, nextSeason, daysToSeason, hour: clock.hour, period: clock.part, time: clock.text, schedule, open };
}

function dayForecast(day) {
  const sky = weatherDay(day);
  if (sky.season === 'winter') return '飘雪';
  if (sky.front?.showers) return '有阵雨';
  return sky.front ? '多云' : '晴朗';
}

function morningBrief(day) {
  const { date, currentFestival: festival } = festivalCalendar(day);
  const brief = date.text + ' · ' + dayForecast(day);
  if (!festival) return brief;
  const stage = festival.remaining === 1 ? '最后一天' : date.md === festival.from ? '开场' : '';
  return brief + ' · ' + festival.name + stage;
}

export function clearMorningBrief(ui) {
  const brief = ui.toasts?.querySelector('.town-morning');
  if (brief) removeToast(brief);
}

export function showMorningBrief(ui) {
  clearMorningBrief(ui);
  if (ui.hud?.inert || ui.hud?.classList.contains('off')) return;
  ui.toast(morningBrief(S.gday), { kind: 'town-morning', life: 2600 });
}

function canManageDay(game) {
  const t = game.town;
  return app.view === t && t.camMode === 'play' && !game.busy && !t.decor.active && !t.photoOn && !visitLocked();
}

export function canSleep(game) {
  const t = game.town;
  const atBed = t.zone === 'build' && !!t.homeInteractions?.bedState;
  return canManageDay(game) && (t.zone === 'house' || atBed);
}

export function sleepUntilMorning(game) {
  if (!canSleep(game)) return false;
  const t = game.town;
  t.moveTo = null; t.keys.clear(); t.stick.x = t.stick.y = 0;
  S.gday = (S.gday || 0) + 1; S.clock = 0;
  t.applySky(0); t.seasons.refresh(); bus.emit('newDay', S.gday);
  flushSave();
  return true;
}

const INSPIRATION = [
  ['暖阳吉日', '去果园看看，再拜访街坊'],
  ['微风顺遂', '钓一尾鱼，给家里烤些甜点'],
  ['星辉盈怀', '换好新衣，在海湾留张影'],
  ['花影小憩', '插一瓶花，听听海浪'],
];

function restChanges() {
  const today = dailyFunKey(S);
  const { fortuneLv } = getDailySupport(S, today);
  const fun = S.live?.fun;
  const ending = [];
  if (fortuneLv) ending.push(fortuneLv + '签加成');
  if (hasDailyMomoPet(S)) ending.push('大喵应援');
  const boosts = ending.length ? '换日后' + ending.join('、') + '结束。' : '';
  const draws = fun?.day === today && fun.capsule > 0 ? '扭蛋已用 ' + fun.capsule + ' 次，换日重置。' : '';
  return boosts + draws;
}

function realityTime() {
  const now = new Date(), midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const minutes = Math.max(1, Math.ceil((midnight - now) / 60000));
  return '距本地零点约 ' + Math.floor(minutes / 60) + ' 小时 ' + minutes % 60 + ' 分。每日订单、签到和诺诺伊亲密互动此时刷新。作物按实际时间生长。';
}

function calendarSettings(ui, { live, sleep, enterPark }) {
  const speed = h('div', { class: 'calendar-speed', 'aria-label': '昼夜节奏', role: 'group', onkeydown: e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    if (navigateButtonGrid(e)) document.activeElement?.click();
  } });
  const duration = h('p', { class: 'calendar-pace-note' });
  const paused = h('button', { class: 'btn alt sm', 'data-pause-creative': '', onclick: () => {
    if (!live()) return;
    audio.sfx('click');
    S.settings.pauseCreativeTime = !creativeTimePaused();
    save();
    refresh();
  } });
  const rest = h('button', { class: 'btn gold sm', 'data-sleep': '', onclick: sleep }, svg('home'), '睡到明早');
  const park = typeof ui.game.openPark === 'function' ? h('button', { class: 'btn alt sm', 'data-calendar-park': '', onclick: enterPark }, svg('star'), '去游乐园') : null;
  const refresh = (waiting = false) => {
    const seconds = daySeconds();
    for (const btn of speed.children) {
      const selected = Number(btn.dataset.daySeconds) === seconds;
      btn.classList.toggle('on', selected);
      btn.setAttribute('aria-pressed', String(selected));
    }
    const fraction = seconds % 60 ? seconds % 60 + ' 秒' : '';
    duration.textContent = '一天约 ' + Math.floor(seconds / 60) + ' 分' + fraction + '，清晨 5 点换日。';
    paused.textContent = '装修与拍照暂停时间 · ' + (creativeTimePaused() ? '开' : '关');
    paused.setAttribute('aria-pressed', String(creativeTimePaused()));
    rest.disabled = waiting || !canSleep(ui.game);
    if (park) park.disabled = !canManageDay(ui.game);
  };
  speed.append(...SPEEDS.map(([value, label]) => h('button', { 'data-day-seconds': value, onclick: () => {
    if (!live()) return;
    audio.sfx('tab');
    S.settings.daySeconds = value;
    save();
    refresh();
  } }, label)));
  const real = h('p', { class: 'calendar-reality' });
  const next = gameDate((S.gday || 0) + 1);
  const note = canSleep(ui.game) ? '休息后是 ' + next.text + ' 清晨。' : '回自己的小屋后可休息。';
  const node = h('aside', { class: 'calendar-options', 'aria-label': '小镇作息' },
    h('h3', {}, '昼夜节奏'), speed, duration, paused,
    h('div', { class: 'calendar-actions', onkeydown: keys }, park, rest),
    h('p', {}, note + '休息只推进小镇日历。节庆、幸运签与扭蛋跟随镇历。'),
    h('h3', {}, '现实时间'), real);
  refresh();
  return { node, refresh, real };
}

function dayPreview(c, selected, openFestival) {
  const sample = festivalCalendar(selected), active = sample.currentFestival;
  const forecast = dayForecast(selected);
  const target = active || sample.nextFestival;
  const actual = c.festivals.find(f => f.id === target.id);
  const status = actual.remaining === 1 ? '今天最后一天' : actual.remaining ? '进行中 · 含今天还剩 ' + actual.remaining + ' 天' : actual.until + ' 天后开场';
  const header = actual.remaining ? '当期节日' : actual.id === c.nextFestival.id ? '下一场' : '节期预告';
  const suffix = active ? ' 在节期内' : ' 后的下一场';
  const description = selected === c.date.n ? header : sample.date.text + (selected < c.date.n && active && !actual.remaining ? ' 已结束' : suffix);
  return h('div', { class: 'calendar-fest-banner', style: { '--c': actual.tone } },
    h('div', {}, h('small', { 'data-calendar-sky':forecast },forecast+' · '+description + ' · ' + mdText(target.from) + ' 至 ' + mdText(target.to)),
      h('p', { class: 'calendar-fest-line' }, h('strong', {}, target.name), h('span', {}, status))),
    openFestival && h('button', { class: 'btn sm', 'data-calendar-festival': actual.id, onclick: () => openFestival(actual, selected) },
      svg('sparkles'), actual.remaining ? '看活动' : '看节庆'));
}

export function calendarPanel(ui, opts = {}) {
  if (!opts.onBack && ui._pendingModalBack) { opts = { ...opts, ...ui._pendingModalBack }; ui._pendingModalBack = null; }
  const game = ui.game, source = S, c = calendarInfo();
  const first = c.date.n - c.date.day + 1, last = first + YEAR_DAYS - MONTH_DAYS;
  const clock = h('span', { class: 'calendar-hour' }), parkText = h('p', { 'data-calendar-schedule': '' });
  const paper = h('section', { class: 'calendar-status' }), month = h('div', { class: 'calendar-month' });
  const body = h('div', { class: 'calendar-panel' });
  let modal, pendingRest = null, minuteKey = -1;
  const live = () => source === S && c.date.n === (S.gday || 0) && body.isConnected && !modal?.veil?._closed;
  const close = () => modal?.close(true);
  const festival = typeof ui.festivalPanel === 'function' && ((target, selected) => {
    if (!live()) return;
    audio.sfx('click');
    close();
    ui.festivalPanel(target, { onBack: () => calendarPanel(ui, { ...opts, selected, focusFestival: true }), backLabel: '小镇日历' });
  });
  const settings = calendarSettings(ui, {
    live, sleep: restUntilMorning, enterPark: () => {
      if (!live() || !canManageDay(game)) return;
      audio.init(); audio.sfx('click');
      close(); game.openPark();
    },
  });

  async function restUntilMorning() {
    if (!live() || pendingRest || !canSleep(game)) return;
    pendingRest = new AbortController();
    settings.refresh(true);
    audio.sfx('click');
    const last = c.currentFestival?.remaining === 1 ? '今天是' + c.currentFestival.name + '最后一天，睡醒后就结束了。' : '';
    const next = morningBrief(c.date.n + 1);
    const note = last + '明天是 ' + next + '。' + restChanges()
      + '签到、每日订单和诺诺伊亲密互动在本地零点刷新。作物按实际时间生长，睡觉不加速。';
    const yes = await ui.confirm('休息到明早', note, '睡到明早', { focusCancel: true, signal: pendingRest.signal });
    if (!live()) return;
    pendingRest = null;
    // 成功换日由 newDay 统一关窗并播报，取消时才恢复当前面板。
    if (!yes || !sleepUntilMorning(game)) settings.refresh();
  }

  function flip(selected, focus) {
    const date = gameDate(selected), start = selected - date.day + 1;
    const turn = (target, to) => e => {
      if (!live() || !month.contains(e.currentTarget)) return;
      audio.sfx('tab'); flip(target, to);
    };
    const shift = delta => {
      const prev = delta < 0, key = prev ? 'prev' : 'next';
      return h('button', { 'data-calendar-turn': key, disabled: prev ? start <= first : start >= last,
        'aria-label': prev ? '上个月' : '下个月', onclick: turn(start + delta * MONTH_DAYS, '[data-calendar-turn=' + key + ']') }, svg('back'));
    };
    const head = h('div', { class: 'calendar-turn', onkeydown: keys }, shift(-1),
      h('b', {}, '第 ' + date.year + ' 年 · ' + date.month + ' 月 · ' + SEASONS[seasonForMonth(date.month)].name + '季'),
      h('button', { 'data-calendar-turn': 'today', disabled: selected === c.date.n, onclick: turn(c.date.n, '[aria-current=date]') }, '今天'), shift(1));
    const days = h('div', { class: 'calendar-month-grid', role: 'group', 'aria-label': '每月 7 天，点日期预览', onkeydown: keys });
    for (let i = 0; i < MONTH_DAYS; i++) {
      const n = start + i, { date: d, currentFestival: f } = festivalCalendar(n);
      const tag = n === c.date.n ? '今天' : f ? f.name : n < c.date.n ? '已过' : SEASONS[seasonForMonth(d.month)].name + '日';
      days.append(h('button', {
        class: 'calendar-day-tile' + (f ? ' has-fest' : ''), 'data-calendar-day': d.day,
        'aria-current': n === c.date.n ? 'date' : null, 'aria-pressed': String(n === selected),
        'aria-label': d.text + (f ? ' ' + f.name : '') + (n === c.date.n ? ' 今天' : ''),
        style: f ? { '--c': f.tone } : {}, onclick: turn(n, '[data-calendar-day="' + d.day + '"]'),
      }, h('strong', {}, d.day), h('small', {}, tag)));
    }
    month.replaceChildren(head, days, dayPreview(c, selected, festival));
    if (!focus) return;
    const button = month.querySelector(focus);
    const fallback = month.querySelector('[aria-pressed=true]');
    (button?.disabled ? fallback : button)?.focus({ preventScroll: true });
  }

  function tick() {
    if (!live()) return;
    const now = townClock(S.clock);
    const label = now.text + ' · ' + now.part + ' · ' + townWeather(S).label;
    if (clock.textContent !== label) {
      clock.textContent = label;
      parkText.textContent = calendarInfo().schedule;
    }
    const minute = Math.floor(Date.now() / 60000);
    if (minute === minuteKey) return;
    minuteKey = minute;
    settings.real.textContent = realityTime();
  }

  const [fortune, tip] = INSPIRATION[(c.date.month * MONTH_DAYS + c.date.day) % INSPIRATION.length];
  const park = townParkBrief(S);
  const selected = Number.isInteger(opts.selected) && opts.selected >= first && opts.selected < first + YEAR_DAYS ? opts.selected : c.date.n;
  flip(selected);
  paper.append(h('div', { class: 'calendar-heading' }, h('h2', {}, '小镇日历'), h('b', {}, c.date.text), clock),
    month,
    h('p', { class: 'calendar-season-line' }, '今天起再过 ' + c.daysToSeason + ' 天入' + SEASONS[c.nextSeason].name + '。每月 7 天，每季 21 天。'),
    h('div', { class: 'calendar-outing' }, h('h3', {}, '海湾夜场'), parkText, h('small', {}, park.summaryLine)),
    h('p', { class: 'calendar-fortune-title' }, '今日灵感 · ' + fortune + '　' + tip + '。'));
  body.append(paper, settings.node);
  const release = [];
  modal = ui.modal(body, { ribbon: '按自己的节奏生活', cls: 'live-modal calendar-modal', onBack: opts.onBack, backLabel: opts.backLabel,
    onClose: () => {
      // 确认期间也可能自然换日，旧日期的询问不能继续留在屏上。
      pendingRest?.abort();
      release.forEach(off => off());
    } });
  if (modal.content !== body) return modal;
  clearMorningBrief(ui);
  tick();
  const timer = setInterval(tick, 1000);
  release.push(() => clearInterval(timer), bus.on('newDay', close), bus.on('stateReplaced', close), bus.on('reset', close));
  if (opts.focusFestival) body.querySelector('[data-calendar-festival]')?.focus({ preventScroll: true });
  return modal;
}
