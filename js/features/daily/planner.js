// 日程只存首次选择时的读数与已贴记录。目标始终读取正式玩法计数，厨房以实际收菜入库为准。
import { DAILY_TRACKS, WEEK_CARDS, normalizeQuestLife } from '../../shared/quest-slices.js';
import { dailyDateKey } from './rules.js';

const MARKET_ORDERS = [
  { id: 'mk_work', title: '集市帮工周记', desc: '本周任意店铺得分并打烊 5 次', stat: 'plays', need: 5, coins: 260, seed: 'wheat', seedCount: 2 },
  { id: 'mk_harvest', title: '田园鲜果篮', desc: '本周累计收获 8 株后院作物或果子', stat: 'harvested', need: 8, coins: 240, seed: 'moonflower', seedCount: 1 },
  { id: 'mk_fish', title: '河畔渔歌补给', desc: '本周累计在钓场钓起 4 条鱼', stat: 'fish_caught', need: 4, coins: 220, decor: 'step_moss' },
];

function weekFor(day) {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12);
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  // 以当地周一为键。仅用对应的日历日期编号轮换图样，不受夏令时影响。
  const no = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 604800000);
  return { key: dailyDateKey(date), card: WEEK_CARDS[(no % WEEK_CARDS.length + WEEK_CARDS.length) % WEEK_CARDS.length] };
}

function legacyWeek(day) {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12);
  return `${y}-W${String(Math.ceil((d + 6 - date.getDay()) / 7)).padStart(2, '0')}-${m}`;
}

function currentMarket(live, week, day, getStat) {
  const market = live.market;
  if (Array.isArray(market?.orders) && market.orders.length) {
    if (market.week === week) return market;
    // 旧版按月内周次存档。保留本周沿用的读数、兼容迁移和领取标记。
    const last = live.day || day;
    if (last >= week && last <= day && market.week === legacyWeek(last)) return { ...market, week };
  }
  return { week, orders: MARKET_ORDERS.map(order => ({ ...order, base: getStat(order.stat), claimed: false })) };
}

function recordSticker(daily, card) {
  daily.tokens = Math.min(999, daily.tokens + 1);
  daily.weekly.steps = Math.min(4, daily.weekly.steps + 1);
  if (daily.weekly.steps === 4 && !daily.album.includes(card.art)) daily.album.push(card.art);
}

export function createPlanner({ getState, getStat, save, bus, locked }) {
  let current, market, week, activeDate;

  function progress(track) {
    if (track.stat !== 'kitchen') return getStat(track.stat);
    return Object.values(getState().homestead?.history || {}).reduce((sum, n) => sum + n, 0);
  }

  // 服务在首笔统计前调用，不能等到玩家第一次打开集市才建立本周基线。
  function prepare(state, day) {
    const { live } = state;
    if (current && current === live.questLife?.daily && day === activeDate && market === live.market) return false;
    activeDate = day;
    week = weekFor(day);
    market = currentMarket(live, week.key, day, getStat);
    const next = normalizeQuestLife(live.questLife);
    const daily = next.daily;
    if (daily.plan.date !== day) {
      if (daily.plan.date) daily.picks = [];
      daily.plan = { date: day, base: {}, stamped: [] };
    }
    for (const track of DAILY_TRACKS) {
      if (daily.picks.includes(track.id)) daily.plan.base[track.id] ??= progress(track);
    }
    if (daily.weekly.week !== week.key) daily.weekly = { week: week.key, steps: 0 };
    const changed = live.market !== market || JSON.stringify(live.questLife) !== JSON.stringify(next);
    live.market = market;
    if (changed) live.questLife = next;
    current = live.questLife.daily;
    if (typeof state.settings?.track === 'string' && state.settings.track.startsWith('plan:') && !current.picks.includes(state.settings.track.slice(5))) {
      state.settings.track = '';
      return true;
    }
    return changed;
  }

  function view() {
    const entries = current.picks.map(id => {
      const track = DAILY_TRACKS.find(t => t.id === id);
      const cur = Math.min(track.need, Math.max(0, progress(track) - current.plan.base[id]));
      return { ...track, cur, done: cur >= track.need, stamped: current.plan.stamped.includes(id) };
    });
    return { entries, card: week.card, date: activeDate };
  }

  function onClaim() {
    recordSticker(current, week.card);
  }

  function edit(id, action, date) {
    const track = DAILY_TRACKS.find(t => t.id === id);
    if (!track || locked() || date !== activeDate || current.plan.stamped.includes(id)) return false;
    const entry = view().entries.find(t => t.id === id);
    if (action === 'stamp' && entry?.done && current.plan.stamped.length < 3) {
      current.plan.stamped.push(id);
      onClaim();
    } else if (action === 'pick' && entry) {
      current.picks = current.picks.filter(v => v !== id);
    } else if (action === 'pick' && current.picks.length < 3) {
      current.picks.push(id);
      current.plan.base[id] ??= progress(track);
    } else return false;
    const { settings } = getState();
    if (settings?.track === 'plan:' + id) settings.track = '';
    save();
    bus.emit('quest');
    bus.emit('liveDaily');
    return true;
  }

  return { prepare, onClaim, view, edit };
}
