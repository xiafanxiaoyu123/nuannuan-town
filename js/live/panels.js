// 新系统的界面。只负责「长什么样、点了调谁」，数据全部来自 api.js 的 live 对象。
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { S, bus, save, visitLocked, cropSellPrice } from '../core/state.js';
import * as QL from '../shared/quest-slices.js';
import { planBottleneck, planArchetype, assistEffect, perkPreview, perkAdvice } from '../shared/endless-slices.js';
import { svg } from '../ui/components/svg.js';
import { priceTag } from '../ui/components/price-tag.js';
import { coinIco, cropIco, fishIco, clothIcon, shopIcon, uiMode3dIcon } from '../core/icons.js';
import { STYLES, CLOTHES, CROP } from '../data.js';
import { currentHotCrop, FARM_MARKET_PERIOD_MS } from '../shared/farming.js';
import { collectDaily, dailyReceipt, marketLabel, signLabel } from './daily-claims.js';
import { weeklySpread, plannedRows } from './daily-keepsake.js';
import { PERKS } from './data.js';
import { live } from './api.js';
import { dailyDefinition } from '../shared/daily.js';
import { chestIco, breadIco, bakeryIco } from './props.js';
import { openBakeryBuild } from './bakery-build-panel.js';
import { openHomeRewards, rewardTrack } from './home-rewards-panel.js';
import { openFestivalPanel } from './festival-panel.js';
import { festivalStamp } from './festival-postcards.js';
import { FISH } from '../models/items.js';
import { mdText } from '../core/gametime.js';
import { seedIco, decorIcon, npcIco } from '../core/icons.js';
import { storyArcSummary } from '../shared/story-galgame.js';
import { openStoryScene, openStoryHub } from './story-theater.js';
import * as Lore from '../shared/lore-slices.js';
import { bookSearch, emptyShelf } from './book-search.js';
import { bookClue, openBookSource } from './book-guide.js';
import { bookPictures, bookKeepsakes } from './book-keepsakes.js';
import { navigateButtonGrid } from '../ui/components/actions.js';

// UI.init 在创建 HUD 或安装订阅前同步注入现有单例；不反向导入 UI。
let boundUi = null;
export function bindLivePanels(instance) {
  if (!instance || typeof instance.modal !== 'function') throw new TypeError('Live panels require the existing UI instance');
  if (boundUi && boundUi !== instance) throw new Error('Live panels are already bound to another UI instance');
  boundUi = instance;
}
function requireLivePanelUi() {
  if (!boundUi) throw new Error('Live panels are not initialized; call ui.init(game) before opening panels');
  return boundUi;
}

const click = (fn, snd = 'click') => (e) => { audio.init(); audio.sfx(snd); fn(e); };
const PICO = {
  heart: '<svg viewBox="0 0 24 24"><path class="fill" d="M12 20s-7-4.400-7-9.600A4 4 0 0 1 12 8a4 4 0 0 1 7 2.400C19 15.600 12 20 12 20z"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.500"/><path d="M12 8.500v7M9.500 10.500h4a1.500 1.500 0 0 1 0 3h-4"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path class="fill" d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path class="fill" d="M13 2.500 5 13.500h5.500L9.500 21.500l8.500-11.500h-5.500z"/></svg>',
};
const pico = (n) => h('i', { class: 'pico', html: PICO[n] || PICO.star });
const fly = (e, n = 6) => { const r = e.currentTarget.getBoundingClientRect(); requireLivePanelUi().flyCoins(r.left + r.width / 2, r.top, n); };

// ——— 每日订单 + 七日签到 + 闪购橱窗 + 集市周常 ———
// 每日成长与委托的增量状态在 S.live.questLife（可选字段，旧档没有就走默认值）。
function questLife() {
  const rawState = S.live.questLife;
  if (!rawState || rawState.v !== QL.QUEST_LIFE_VERSION || !rawState.daily) S.live.questLife = QL.normalizeQuestLife(rawState || QL.defaultQuestLife());
  return S.live.questLife;
}

const ORDER_ICONS = {
  fish_caught: () => fishIco(FISH[0].id), harvested: () => cropIco('strawberry'), fruits: () => cropIco('apple'),
  reqs: () => npcIco('man'), npc_talk: () => npcIco('he'), stage_clears: () => uiMode3dIcon('challenge'),
  endless: () => uiMode3dIcon('endless'), wishes: () => decorIcon('fountain'), placed: () => decorIcon('sakura'),
  plays: () => uiMode3dIcon('camp'), dye_plays: () => uiMode3dIcon('coop'), park_rides: () => decorIcon('carousel'),
};
function orderIcon(order, definition) {
  if (order.claimed || order.done) return pico(order.claimed ? 'star' : 'bolt');
  const src = definition?.shop ? shopIcon(definition.shop) : ORDER_ICONS[definition?.stat || definition?.type]?.();
  return src ? h('img', { src, alt: '' }) : pico('clock');
}

const GOLDEN_SLOTS = [
  { id: 'morning', range: [6, 11], label: '晨露耕作', window: '06:00–11:00', status: '农庄露水正浓 · 宜播撒种子与采收鲜果', action: '去种子铺', emit: ['openShop', 'seed'] },
  { id: 'noon', range: [11, 16], label: '暖阳集市', window: '11:00–16:00', status: '街区客流高峰 · 宜经营工坊与交付订单', action: '去烘焙坊', emit: ['openShop', 'bakery'] },
  { id: 'dusk', range: [16, 20], label: '晚霞垂钓', window: '16:00–20:00', status: '河湾夕照微澜 · 宜挥竿垂钓与整理花艺', action: '看水产图鉴', emit: ['openBook'] },
  { id: 'night', range: [20, 30], label: '星夜漫步', window: '20:00–06:00', status: '广场灯火亮起 · 宜拜访居民与检视节庆', action: '看节庆日历', emit: ['openFestival'] },
];
function activeGoldenSlot(slotId = '') {
  if (slotId) {
    const picked = GOLDEN_SLOTS.find((s) => s.id === slotId);
    if (picked) return picked;
  }
  const rawHour = Number.isFinite(S.time) ? S.time : new Date().getHours();
  const normHour = ((rawHour % 24) + 24) % 24;
  const matchHour = normHour < 6 ? normHour + 24 : normHour;
  return GOLDEN_SLOTS.find((s) => matchHour >= s.range[0] && matchHour < s.range[1]) || GOLDEN_SLOTS[0];
}

export function dailyPanel(opts = {}) {
  const ui = requireLivePanelUi();
  const source = S;
  const body = h('div', {
    class: 'daily',
    onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const row = e.target?.closest?.('.dl-tabs, .dl-picks, .dl-album, .dl-slot-tabs, .sign, .dl-spotlight');
      if (!row || !body.contains(row)) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
    },
  });
  let receipt = null;
  let date, tick, curTab = opts.tab || 'today', focusedSlotId = '', art = '', modal = null, closed = false;
  const clockKey = () => [Math.floor(Date.now() / 60000), Math.floor(Date.now() / FARM_MARKET_PERIOD_MS), activeGoldenSlot().id].join('/');
  const onClick = (action, sound) => click(e => {
    if (closed || S !== source || visitLocked() || globalThis.__nuannuanDecorTransaction) return;
    if (!body.isConnected || !body.contains(e.currentTarget) || e.currentTarget.closest('[hidden]')) return;
    if (date !== live.daily().date) { render(); return; }
    action(e);
  }, sound);
  const follow = key => onClick(() => {
    S.settings.track = key;
    S.settings.questOff = false;
    save();
    bus.emit('quest');
    modal.close(true);
    ui.toast('已开始追踪，点任务旁的箭头前往。');
  });
  const stamp = id => onClick(() => {
    const before = questLife().daily.weekly.steps;
    if (!live.editDayPlan(id, 'stamp', date)) return render();
    const complete = before === 3;
    feel.cue(complete ? 'combo_up' : 'ui_confirm');
    ui.toast(complete ? '本周明信片已拼好，收进图册了！' : '收下一枚纪念贴纸');
    if (complete) { curTab = 'weekly'; art = ''; body.scrollTop = 0; }
    render();
  });
  const render = () => {
    const d = live.daily(), s = live.signin(), w = live.welcome(), sp = live.spotlight(), mk = live.market();
    const hc = CROP[currentHotCrop()], plan = live.dailyPlan();
    const life = questLife();
    const work = QL.weeklyWork(mk.week, life.daily.weekly.steps);
    tick = clockKey();
    const dayChanged = date && date !== d.date;
    if (dayChanged) {
      art = '';
      receipt = null;
      ui.toast('本地日期已更新，订单和签到已刷新。', { dedupeKey: 'daily-refresh' });
    }
    const hasClip = S.owned.includes('a_seven');
    const sign = QL.signinLife(s.day, signLabel(s.rewards[s.day - 1], hasClip));
    const nowMs = Date.now(), dayEnd = new Date(new Date(nowMs).getFullYear(), new Date(nowMs).getMonth(), new Date(nowMs).getDate() + 1);
    const dayLeft = Math.max(0, Math.round((dayEnd - nowMs) / 1000));
    const clockDaily = QL.taskClock('daily', dayLeft);
    const readyOrders = d.tasks.filter(t => t.done && !t.claimed).length;
    const digest = QL.claimDigest([
      { name: '今日签到', ready: !s.claimedToday, claimed: s.claimedToday, coins: (s.rewards[s.day - 1] || {}).coins || 0 },
      { name: '今日宝箱', ready: d.chest.done + readyOrders >= d.chest.need, claimed: d.chest.claimed, coins: d.chest.coins },
      { name: '迎宾补给', ready: !w.claimed, claimed: w.claimed, coins: w.coins },
      ...d.tasks.map((t) => ({ name: t.text, ready: !!t.done, claimed: !!t.claimed, coins: t.reward })),
      ...mk.orders.map((o) => ({ name: o.title, ready: !!o.done, claimed: !!o.claimed, coins: o.coins })),
    ]);
    const signReadyCount = (!s.claimedToday ? 1 : 0) + (!w.claimed ? 1 : 0) + (d.chest.done >= d.chest.need && !d.chest.claimed ? 1 : 0);
    const weeklyReadyCount = mk.orders.filter((o) => o.done && !o.claimed).length;
    const readyTaskCount = digest.count;
    const sortedTasks = [...d.tasks].sort((a, b) => {
      const rank = (t) => (t.done && !t.claimed ? 0 : !t.claimed ? 1 : 2);
      return rank(a) - rank(b);
    });
    const curSlot = activeGoldenSlot();
    const slot = activeGoldenSlot(focusedSlotId || curSlot.id);
    const claimAllReady = (e) => {
      const result = collectDaily(live, { orders: d.tasks, market: mk.orders, sign: s, welcome: w, hasClip });
      const count = result.lines.length;
      if (!count) return render();
      save();
      feel.cue('combo_up');
      fly(e, Math.min(12, 4 + count * 2));
      const postcard = !work.complete && life.daily.weekly.steps === 4;
      const extra = [result.bonus, postcard && '明信片已收藏'].filter(Boolean);
      receipt = dailyReceipt(result, postcard);
      ui.toast(['收下 ' + count + ' 项奖励', '+' + fmt(result.total) + ' 噗灵', ...extra].join(' · '),
        { kind: 'live-reward', icon: coinIco() });
      render();
      receipt.querySelector('summary').focus({ preventScroll: true });
    };
    const jumpGoldenSlot = () => {
      feel.cue('warm_chime');
      modal?.close?.(true);
      ui.withBack(() => dailyPanel({ ...opts, tab: curTab }), '每日委托', () => {
        if (slot.emit[0] === 'openFestival') festivalPanel();
        else if (slot.emit[0] === 'openBook') bookPanel();
        else bus.emit(slot.emit[0], slot.emit[1]);
      });
    };
    date = d.date;
    const prevScroll = body.scrollTop;
    const hadFocus = body.contains?.(globalThis.document?.activeElement);
    const prevFocusIdx = hadFocus ? [...body.querySelectorAll('button:not(:disabled)')].filter(b => !b.closest('[hidden]')).indexOf(globalThis.document.activeElement) : -1;
    const focusedPick = globalThis.document?.activeElement?.closest?.('[data-dl-pick]')?.getAttribute('data-dl-pick') || '';
    const focusedSlot = globalThis.document?.activeElement?.closest?.('[data-dl-slot]')?.getAttribute('data-dl-slot') || '';
    const focusedTab = globalThis.document?.activeElement?.closest?.('[data-dl-tab]')?.getAttribute('data-dl-tab') || '';
    const focusedArt = globalThis.document?.activeElement?.getAttribute('data-dl-art');
    const tabBtn = (id, icon, label, badge = 0) => h('button', {
      type: 'button', role: 'tab', class: 'dl-tab bento-tile' + (curTab === id ? ' on' : ''),
      'data-dl-tab': id, 'aria-selected': String(curTab === id),
      onclick: onClick(() => { curTab = id; body.scrollTop = 0; render(); }, 'tab'),
    }, svg(icon), label, badge > 0 ? h('i', { class: 'dl-tab-badge' }, String(badge)) : null);
    const trackOrder = (key, value) => h('div', { class: 'dl-order-action' },
      h('span', { class: 'dl-reward' }, '奖励', priceTag(value)),
      h('button', { class: 'dl-follow', 'data-dl-track': key, onclick: follow(key) }, '追踪'));
    body.replaceChildren(
      h('div', { class: 'dl-tabs', role: 'tablist', 'aria-label': '每日委托分页' },
        tabBtn('today', 'calendar', '今日任务', readyOrders),
        tabBtn('schedule', 'heart', '我的日程', plan.entries.filter(t => t.done && !t.stamped).length),
        tabBtn('weekly', 'book', '每周集市', weeklyReadyCount),
        tabBtn('signin', 'gift', '签到补给', signReadyCount)),
      h('div', { class: 'dl-pane', 'data-dl-pane': 'today', hidden: curTab !== 'today' },
        h('div', { class: 'dl-digest bento-stat-bar', 'data-dl-digest': '', 'data-dl-coins': String(digest.coins) },
          h('div', {}, h('b', {}, digest.line), h('em', {}, `${clockDaily.refresh} · ${clockDaily.left}换单`)),
          h('button', { class: 'dl-work-link', 'data-dl-spread': '', onclick: onClick(() => { curTab = 'weekly'; art = ''; render(); }) },
            svg('ticket'), work.complete ? '看明信片' : '拼明信片 ' + work.done + '/4'),
          ...(readyTaskCount > 0 ? [h('button', {
            type: 'button', class: 'dl-claim-all', 'data-dl-claim-all': String(readyTaskCount),
            onclick: onClick((e) => claimAllReady(e)),
          }, `一键领奖 (${readyTaskCount})`)] : [])),
        receipt,
        h('div', { class: 'dl-list' }, sortedTasks.map((t) => {
          const def = dailyDefinition(t.id);
          return h('div', { class: 'dl-task bento-row-card' + (t.claimed ? ' got' : t.done ? ' ready' : '') },
            h('span', { class: 'dl-task-ico', 'aria-hidden': 'true' }, orderIcon(t, def)),
            h('div', { class: 'tx' },
              def?.poster && h('em', { class: 'dl-poster' }, def.poster),
              h('b', {}, t.text),
              def?.story && h('p', { class: 'dl-lore' }, def.story),
              h('div', { class: 'ach-bar' }, h('i', { style: { width: Math.min(100, (t.cur / t.need) * 100) + '%' } }), h('span', { class: 'num' }, `${fmt(Math.min(t.cur, t.need))}/${fmt(t.need)}`))),
            t.claimed ? h('span', { class: 'ach-got' }, '已领取') : t.done
              ? h('button', { type: 'button', class: 'btn gold sm', onclick: onClick(e => {
                  if (!live.claimDaily(t.id)) return;
                  feel.cue('ui_confirm'); fly(e);
                  ui.toast(work.done === 3 ? '本周明信片已拼好，收进图册了！' : '今日订单已领取 · 纪念贴纸 +1');
                  render();
                }) }, '领取 ', priceTag(t.reward))
              : trackOrder('daily:' + t.id, t.reward));
        }))),
      h('div', { class: 'dl-pane', 'data-dl-pane': 'signin', hidden: curTab !== 'signin' },
        h('div', { class: 'dl-welcome bento-row-card' + (w.claimed ? ' got' : '') },
          h('img', { src: seedIco(w.seedId || 'strawberry'), alt: '' }),
          h('div', { class: 'tx' }, h('b', {}, '大喵今日迎宾补给'), h('span', {}, `免费领 ${w.coins} 噗灵 + ${w.seedName} + 有机花肥 ×1`)),
          w.claimed
            ? h('span', { class: 'ach-got' }, '今日已领')
            : h('button', { type: 'button', class: 'btn sm gold', onclick: onClick((e) => { const res = live.claimWelcome(); if (res) { feel.cue('warm_chime'); fly(e, 5); ui.toast(`大喵送来迎宾礼：+${res.coins} 噗灵、${res.seedName} 与花肥！`, { kind: 'live-reward' }); render(); } }) }, '拆开补给')),
        h('div', { class: 'dl-head bento-row-card' },
          h('div', { class: 'dl-head-main' }, h('h2', {}, '每日订单宝箱'), h('p', {}, `${d.date} · 领取 ${d.chest.need} 份订单后可开箱`),
            h('span', { class: 'dl-milestone-pill' }, `开箱得 ${fmt(d.chest.coins)} 噗灵 + ${d.chest.bonus.label}`),
            h('p', { class: 'dl-focus' }, QL.chestAltPath(plan.entries[0]?.label).line)),
          h('button', { type: 'button', disabled: d.chest.claimed || d.chest.done < d.chest.need, class: 'chestbtn' + (d.chest.done >= d.chest.need && !d.chest.claimed ? ' ready' : '') + (d.chest.claimed ? ' open' : ''), onclick: onClick((e) => { const v = live.claimChest(); if (v) { feel.cue('combo_up'); fly(e, 10); ui.toast(`今日宝箱：+${fmt(v)} 噗灵 · ${d.chest.bonus.label}`, { kind: 'live-reward', icon: coinIco() }); render(); } }) },
            h('img', { src: chestIco(d.chest.claimed), alt: '' }), h('span', {}, d.chest.claimed ? '已开启' : d.chest.done >= d.chest.need ? '开宝箱' : `${d.chest.done}/${d.chest.need}`))),
        h('h3', {}, '七日签到', h('em', {}, `${QL.taskClock('signin').refresh} · ${QL.makeupSignin(0, life.daily.makeups).note}`)),
        h('div', { class: 'dl-mail bento-row-card', 'data-dl-mail': '' },
          h('b', {}, sign.mail.subject),
          h('p', {}, s.claimedToday ? '今天已经签过到了。明天再来看看吧。' : sign.mail.body),
          ...(sign.invite ? [h('em', {}, sign.invite)] : [])),
        h('div', { class: 'sign' }, s.rewards.map((r) => {
          const state = r.day < s.day || (r.day === s.day && s.claimedToday) ? 'got' : r.day === s.day ? 'today' : '';
          const label = signLabel(r, hasClip);
          const icon = r.item === 'seed' ? seedIco('rose') : r.item === 'decor' ? decorIcon('sakura')
            : r.item === 'cloth' && !hasClip ? clothIcon('a_seven') : coinIco();
          return h('button', {
            type: 'button', class: 'sday bento-tile ' + state + (r.big ? ' big' : ''), disabled: state !== 'today',
            'aria-label': '第 ' + r.day + ' 天，' + label + (state === 'got' ? '，已领取' : state === 'today' ? '，可领取' : '，未到'),
            onclick: onClick(e => {
              const reward = live.claimSignin();
              if (!reward) return;
              feel.cue(r.big ? 'combo_up' : 'warm_chime');
              fly(e);
              ui.toast('签到成功 · ' + signLabel(reward, hasClip), { kind: 'live-reward' });
              render();
            }),
          }, h('em', {}, '第 ' + r.day + ' 天'), h('img', { src: icon, alt: '' }), h('b', {}, r.name ? label : fmt(r.coins)),
          state === 'got' && h('span', { class: 'tick' }, svg('check')));
        }))),
      h('div', { class: 'dl-pane', 'data-dl-pane': 'weekly', hidden: curTab !== 'weekly' },
        h('div', { class: 'dl-weekly', 'data-dl-weekly': '', 'data-dl-pieces': String(work.done) },
          curTab === 'weekly' && weeklySpread({
            plan, work, album: life.daily.album, art, token: QL.themeToken('weekly').name + ' ×' + life.daily.tokens,
            onFlip: key => onClick(() => { art = key; render(); }, 'tab'),
          })),
        h('h3', {}, '本周集市', h('em', {}, '每周一换单 · 从 ' + mk.week + ' 计起')),
        h('div', { class: 'dl-list' }, mk.orders.map((o) => h('div', { class: 'dl-task bento-row-card' + (o.claimed ? ' got' : o.done ? ' ready' : '') },
          h('span', { class: 'dl-task-ico', 'aria-hidden': 'true' }, orderIcon(o, o)),
          h('div', { class: 'tx' },
            o.poster && h('em', { class: 'dl-poster' }, o.poster),
            h('b', {}, o.title),
            h('span', { class: 'dl-sub' }, o.desc),
            o.story && h('p', { class: 'dl-lore' }, o.story),
            h('div', { class: 'ach-bar' }, h('i', { style: { width: Math.min(100, (o.cur / o.need) * 100) + '%' } }), h('span', { class: 'num' }, `${fmt(Math.min(o.cur, o.need))}/${fmt(o.need)}`))),
          o.claimed ? h('span', { class: 'ach-got' }, '已领取') : o.done
            ? h('button', { type: 'button', class: 'btn gold sm', onclick: onClick((e) => { const v = live.claimMarket(o.id); if (v) { feel.cue('combo_up'); fly(e, 8); ui.toast('集市周常完成 · ' + marketLabel(v), { kind: 'live-reward' }); render(); } }) }, '领取 ', priceTag(o.coins))
            : trackOrder('market:' + o.id, o.coins)))),
        h('h3', {}, '今日闪购橱窗', h('em', {}, '每日特惠 7.5~8 折 · 零点刷新')),
        h('div', { class: 'dl-spotlight' }, sp.items.map((it, idx) => {
          const ico = it.kind === 'cloth' ? clothIcon(it.id) : it.kind === 'decor' ? decorIcon(it.id) : seedIco(it.id);
          return h('div', { class: 'sp-card bento-tile' + (it.bought ? ' got bento-tile--muted' : '') },
            h('span', { class: 'sp-tag' }, '今日特惠'),
            h('img', { src: ico, alt: '' }),
            h('b', {}, it.name),
            h('small', {}, `原价 ${fmt(it.orig)}`),
            it.bought
              ? h('span', { class: 'ach-got' }, '已收入囊中')
              : h('button', { type: 'button', class: 'btn sm', onclick: onClick(() => { const res = live.buySpotlight(idx); if (res) { feel.cue('ui_confirm'); ui.toast(`入手特惠「${res.name}」！`, { kind: 'live-reward' }); render(); } else { ui.toast('噗灵不足或已拥有该物品'); } }, 'buy') }, priceTag(it.price)));
        }))),
      h('div', { class: 'dl-pane', 'data-dl-pane': 'schedule', hidden: curTab !== 'schedule' },
        h('div', { class: 'dl-plan-intro' },
          h('b', {}, '选做 ' + plan.entries.length + '/3'),
          h('span', {}, '从今天首次选择时计起，每项可贴一次。'),
          h('span', { class: 'dl-fit' }, QL.dailyFit({ levels: S.shops, stock: Object.values(S.crops || {}).reduce((n, v) => n + (Number(v) || 0), 0) }).note)),
        h('div', { class: 'dl-picks', 'data-dl-picks': '' },
          ...QL.dailyPickList(life.daily.picks).map(t => h('button', {
            class: 'dl-pick' + (t.picked ? ' on' : ''), 'data-dl-pick': t.id, 'aria-pressed': String(t.picked),
            title: QL.preferredTask(t.id).line,
            disabled: life.daily.plan.stamped.includes(t.id) || (!t.picked && life.daily.picks.length >= 3),
            onclick: onClick(() => {
              if (live.editDayPlan(t.id, 'pick', date)) feel.cue('ui_confirm');
              render();
            }, 'tab'),
          }, t.label))),
        plannedRows(plan.entries, { follow, stamp }),
        h('p', { class: 'dl-quote' }, h('img', { src: cropIco(hc.id), alt: '' }),
          h('b', {}, `回收小铺 · ${hc.name} 每份 ${cropSellPrice(hc.id, true)} 噗灵`), '每 5 分钟轮换'),
        h('div', { class: 'dl-slot-card bento-row-card', 'data-dl-slot-card': slot.id },
          h('div', { class: 'dl-slot-tabs' },
            ...GOLDEN_SLOTS.map((gs) => h('button', {
              type: 'button',
              class: 'dl-slot-pill' + (gs.id === slot.id ? ' on' : '') + (gs.id === curSlot.id ? ' now' : ''),
              'data-dl-slot': gs.id,
              'aria-pressed': String(gs.id === slot.id),
              onclick: onClick(() => { focusedSlotId = gs.id; feel.cue('ui_confirm'); render(); }, 'tab'),
            }, `${gs.label}${gs.id === curSlot.id ? ' · 当前' : ''}`))),
          h('div', { class: 'dl-slot-body' },
            h('span', { class: 'dl-slot-cue' }, `${slot.window} · ${slot.id === curSlot.id ? '小镇当前时段' : '日程预览'}`),
            h('b', {}, slot.status),
            h('button', {
              type: 'button',
              class: 'dl-slot-go',
              'data-dl-slot-go': slot.id,
              onclick: onClick(() => jumpGoldenSlot(), 'tab'),
            }, `${slot.action} →`)))));
    body.scrollTop = dayChanged ? 0 : prevScroll;
    if (dayChanged && hadFocus) body.querySelector('.dl-tab.on')?.focus({ preventScroll: true });
    else if (focusedTab) body.querySelector(`[data-dl-tab="${focusedTab}"]`)?.focus?.({ preventScroll: true });
    else if (focusedPick) body.querySelector(`[data-dl-pick="${focusedPick}"]`)?.focus?.({ preventScroll: true });
    else if (focusedSlot) body.querySelector(`[data-dl-slot="${focusedSlot}"]`)?.focus?.({ preventScroll: true });
    else if (focusedArt != null) body.querySelector(`[data-dl-art="${focusedArt}"]`)?.focus?.({ preventScroll: true });
    else if (hadFocus) {
      const nextBtns = [...body.querySelectorAll('button:not(:disabled)')].filter(b => !b.closest('[hidden]'));
      nextBtns[prevFocusIdx >= 0 ? Math.min(prevFocusIdx, nextBtns.length - 1) : 0]?.focus?.({ preventScroll: true });
    }
  };
  render();
  // 弹窗停留到次日时自动换单、开放新签到；关闭后释放计时器
  const close = () => modal?.close(true);
  const offs = [bus.on('stateReplaced', close), bus.on('reset', close)];
  const release = () => {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', refreshClock);
    for (const off of offs) off();
  };
  const refreshClock = () => {
    if (!body.isConnected || S !== source) return release();
    if (!document.hidden && (clockKey() !== tick || live.daily().date !== date)) render();
  };
  document.addEventListener('visibilitychange', refreshClock);
  const timer = setInterval(refreshClock, 1000);
  modal = ui.modal(body, { ribbon: '每日委托', cls: 'daily-modal', onBack: opts.onBack, backLabel: opts.backLabel, onClose: release });
  return modal;
}

// ——— 图鉴 ———
// 发现 → 收录 → 解释 → 陈列：条目的每一步状态都从 live.loreState() 读，这里只管怎么摆。
export function bookPanel(opts = {}) {
  const ui = requireLivePanelUi();
  const back = opts.onBack ? opts : ui._pendingModalBack || opts;
  if (ui._pendingModalBack === back) ui._pendingModalBack = null;
  const source = S;
  const initial = Lore.normalizeFilter(opts.filter);
  let cur = opts.cur || 'fish', selId = opts.selId || '';
  let category = initial.id === 'source' ? 'all' : initial.id, origin = opts.origin || initial.source || '';
  let activeSlice = opts.slice || '', popOpen = false, boardY = opts.boardY || 0;
  let modal, picker, tabs, state, items, guides;
  const body = h('div', { class: 'book bk3' });
  const current = () => source === S && body.isConnected && !modal?.veil?._closed;
  const available = () => !visitLocked() && !ui.game.busy && !ui.game.town?.decor?.active;
  const editable = () => current() && available();
  const valid = e => current() && body.contains(e.currentTarget);
  const on = fn => click(e => { if (valid(e)) fn(e); }, 'tab');
  const refresh = () => {
    tabs = live.book();
    state = live.loreState();
    items = new Map(tabs.flatMap(tab => tab.items.map(it => [it.key, it])));
    guides = new Map();
  };
  const guideFor = it => {
    if (!guides.has(it.key)) guides.set(it.key, bookClue(it));
    return guides.get(it.key);
  };
  const { pic, plate, watch, disconnect } = bookPictures(guideFor);
  const focus = selector => {
    const el = selector && body.querySelector(selector);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const search = bookSearch({
    body, valid, focus, guideFor, initial: opts.query || '',
    update() { popOpen = false; render(null, 'find'); },
  });
  const reset = () => {
    category = 'all'; origin = ''; search.clear(); popOpen = false;
  };
  const filtered = () => category !== 'all' || !!origin;
  const matches = it => (!origin || it.source.id === origin)
    && Lore.matchLoreFilter(it, null, { id: category }) && search.matches(it);
  const activeKey = it => `[data-bk-item="${it.id}"]`;
  const open = (it, e) => {
    if (!valid(e)) return;
    const tab = tabs.find(t => t.items.some(row => row.key === it.key));
    if (!tab) return;
    if (cur !== tab.id || !matches(it) || category === 'unread') reset();
    cur = tab.id; selId = it.id; popOpen = false;
    if (it.stage === 'found' && editable() && live.loreRead(it.key)) refresh();
    render(activeKey(it));
  };
  const jump = (it, action) => {
    if (!editable()) { ui.toast('回到自己的小镇再出发吧'); return; }
    const saved = {
      cur, selId: it.id, filter: { id: category }, origin, query: search.query, slice: activeSlice, boardY,
      focusSelector: activeKey(it), onBack: back.onBack, backLabel: back.backLabel,
    };
    const guide = guideFor(it);
    modal.close(true);
    if (action === 'aquarium') return ui.aquarium({fish:it.id, onBack:()=>bookPanel(saved)});
    ui.withBack(() => bookPanel(saved), '小镇图鉴', () => openBookSource(ui, it, guide, action));
  };
  const goal = it => {
    if (!editable()) return;
    if (!live.loreGoal(it.key, !it.goal)) { ui.toast('收集目标已满，先在陈列与专题里取消一项'); return; }
    refresh();
    render('[data-bk-act="goal"]');
  };
  const changeDisplay = (it, at) => {
    if (!editable() || !it.found || !live.loreExhibit(at, it.exhibited ? null : it.key)) return;
    refresh();
    render('[data-bk-act="exhibit"]');
  };
  const exhibit = it => {
    if (!editable() || picker) return;
    const index = state.exhibit.findIndex(entry => it.exhibited ? entry?.key === it.key : !entry);
    if (index >= 0) { changeDisplay(it, index); return; }
    // 位置已满时由玩家选择要换下的那一件，关闭选择器不改陈列。
    const choices = h('div', { class: 'bk-picker' },
      h('h3', {}, '选一件换下来'),
      h('p', {}, `换上「${it.name}」，原来的收藏会留在图鉴中。`),
      h('div', { class: 'bk-slotrow', onkeydown: navigateButtonGrid },
        state.exhibit.map((old, i) => h('button', {
          type: 'button', class: 'bk-slot', 'data-bk-replace': i,
          onclick: click(e => {
            if (!picker?.box.contains(e.currentTarget) || !editable()) return;
            picker.close(true); changeDisplay(it, i);
          }),
        }, pic(old), h('b', {}, old.name)))),
      h('button', { type: 'button', class: 'btn alt', 'data-bk-keep': '',
        onclick: e => { if (picker?.box.contains(e.currentTarget)) picker.close(); } }, '保留原样'));
    picker = ui.modal(choices, { ariaLabel: '更换陈列品', onClose: () => { picker = null; } });
    choices.querySelector('[data-bk-keep]').focus({ preventScroll: true });
  };

  const fishingNotes = (it, guide) => {
    if (!guide.fishing) return null;
    const { quality, rare, when } = guide.fishing;
    const best = S.live?.fishRecords?.[it.id];
    const record = Number.isFinite(best) && best > 0 ? `个人最长 ${best} 厘米` : '还没有长度纪录';
    const dyes = rare && (S.live?.astralDyes?.[rare.dyeId] || 0);
    // 同一份染膏有多种来源，不能用库存推断某条异变鱼已钓到。
    return h('details', { class: 'bk-fish-notes', 'data-bk-fish': it.id },
      h('summary', {}, rare ? '星夜奇珍 · ' + rare.name : '鱼获品质与长度'),
      h('div', {},
        rare && h('p', {}, '可遇异变　', h('b', {}, rare.name), ' · ', when),
        rare && h('p', {}, `可得${rare.dyeName} · 现有 ${dyes} 份`),
        h('p', {}, record),
        h('p', {}, '品质　', quality),
        h('p', {}, '顺畅拉回能提升品质。鱼王至少金星，幸运四叶草再升一档，最高铱星。')));
  };

  const renderDetail = it => {
    if (!it) return null;
    const guide = guideFor(it);
    const topics = state.slices.filter(slice => slice.keys.includes(it.key));
    const stories = Array.isArray(it.story) ? it.story : [it.story];
    const first = !it.found ? '待发现' : it.firstFound?.day ? `首次收录 ${it.firstFound.day}` : '早期收藏';
    const stage = state.stages[it.stage];
    const marker = state.rarities[it.rarity];
    const canSave = available();
    const read = it.found && it.stage !== 'found';
    const readBody = read && [
      it.desc && !['floor', 'decor'].includes(it.kind) && h('p', { class: 'bk-detail-desc' }, it.desc),
      stories.filter(Boolean).map(line => h('p', { class: 'bk-detail-story' }, line)),
      it.curator && h('div', { class: 'bk-detail-curator' },
        h('b', {}, it.curator.who), h('span', {}, ' · ' + it.curator.role), h('p', {}, it.curator.line)),
    ];
    return h('aside', { class: 'bk3-detail', 'aria-label': '图鉴详情' },
      h('article', { class: 'bk-detail' + (it.found ? '' : ' unk'), 'data-book-detail': it.id },
        h('div', { class: 'bk-detail-body', tabindex: '0' },
          h('header', { class: 'bk-detail-head' }, pic(it),
            h('div', { class: 'bk-detail-meta' },
              h('div', { class: 'bk-detail-title' }, h('strong', {}, it.name),
                it.rarity !== 'common' && h('em', { class: 'bk-rank r-' + it.rarity }, marker)),
              h('span', { class: 'bk-detail-src' }, h('span', {}, guide.origin || it.source.label), h('span', {}, first)))),
          it.found && h('div', { class: 'bk-steps', 'aria-label': stage },
            ['found', 'explained', 'exhibited'].map(id => h('span', {
              class: 'bk-step' + (Lore.LORE_STAGES.indexOf(it.stage) >= Lore.LORE_STAGES.indexOf(id) ? ' on' : ''),
            }, state.stages[id]))),
          h('div', { class: 'bk-detail-clue' }, h('b', {}, guide.lead), guide.note && h('p', {}, guide.note)),
          fishingNotes(it, guide),
          it.kind === 'fish' && h('button', {class:'bk-read','data-bk-act':'aquarium',disabled:!canSave,
            onclick:on(()=>jump(it,'aquarium'))}, it.found?'去水馆跟拍 · '+it.name:'参观潮汐水馆'),
          !it.found && plate(it),
          !it.found && it.optional && h('p', { class: 'bk-optional' }, it.optionalNote || '节日限定 · 集齐常规条目即可领奖'),
          it.stage === 'found' && h('button', { type: 'button', class: 'bk-read', 'data-bk-act': 'read',
            onclick: on(e => open(it, e)) }, '读新故事', it.curator?.who && ` · ${it.curator.who}有话说`),
          readBody,
          topics.map(topic => h('button', {
            type: 'button', class: 'bk-topic-link', 'data-bk-open-topic': topic.id,
            onclick: e => selectSlice(topic.id, e),
          }, h('span', {}, '专题 · ' + topic.name), h('b', {}, `${topic.got}/${topic.total} ›`))),
          guide.boutique && h('button', { type: 'button', class: 'bk-read', onclick: on(() => jump(it, 'boutique')) }, '去搭配小屋')),
        h('div', { class: 'bk-actions', onkeydown: navigateButtonGrid },
          guide.action && h('button', { type: 'button', class: 'bk-go', 'data-bk-act': 'go', disabled: !canSave,
            onclick: on(() => jump(it)) }, guide.label),
          it.found && h('button', { type: 'button', 'data-bk-act': 'exhibit', 'aria-pressed': String(it.exhibited),
            disabled: !canSave, onclick: on(() => exhibit(it)) }, it.exhibited ? '从陈列台取下' : '放进陈列台'),
          h('button', { type: 'button', 'data-bk-act': 'goal', 'aria-pressed': String(it.goal),
            disabled: !canSave, onclick: on(() => goal(it)) }, it.goal ? '取消目标' : '设为收集目标'))));
  };

  const selectSlice = (id, e) => {
    if (!valid(e)) return;
    activeSlice = cur === 'case' && activeSlice === id ? '' : id;
    cur = 'case';
    render(`[data-bk-slice="${id}"]`);
    body.querySelector('.bk-subject')?.scrollIntoView({ block: 'nearest' });
  };
  const readSlice = (id, e) => {
    if (!valid(e) || !editable() || !state.slices.find(s => s.id === id)?.complete) return;
    if (!live.loreSliceRead(id)) return;
    refresh(); render(`[data-bk-slice="${id}"]`);
    body.querySelector('.bk-subject')?.scrollIntoView({ block: 'nearest' });
  };
  const renderBoard = () => {
    const slots = state.exhibit;
    const full = slots.filter(Boolean).length;
    return h('div', { class: 'bk3-mid bk3-case' },
      h('section', { class: 'bk-collection bk-board' },
        h('h3', {}, `陈列台 · ${full}/${slots.length}`),
        h('div', { class: 'bk-slotrow', onkeydown: navigateButtonGrid },
          slots.map((it, i) => h('button', {
            type: 'button', class: 'bk-slot' + (it ? ' on' : ''), 'data-bk-slot': i,
            title: it?.name || '在已收录的条目中选择「放进陈列台」',
            onclick: on(e => {
              if (it) { open(it, e); return; }
              reset(); category = 'found'; cur = 'set'; render('.bk-item.sel', 'find');
            }),
          }, it ? pic(it) : h('span', { 'aria-hidden': 'true' }, '＋'), h('b', {}, it?.name || '挑件收藏'))))),
      bookKeepsakes(state, { items, open, selectSlice, activeSlice, readSlice, pic, guideFor }),
      state.echoes.length > 0 && h('section', { class: 'bk-collection bk-echo' },
        h('h3', {}, '小镇足迹'),
        state.echoes.map(row => h('p', { class: 'bk-echoline' }, h('b', {}, row.label), row.detail))));
  };
  const renderCard = (it, selected) => {
    const chosen = selected?.key === it.key;
    const guide = guideFor(it);
    const flag = it.exhibited ? '陈列中' : it.goal ? '目标' : it.stage === 'found' ? '新故事' : '';
    const badge = it.exhibited ? 'shown' : it.goal ? 'goal' : 'fresh';
    const accessible = [it.name, state.stages[it.stage], guide.short, flag].filter(Boolean).join('，');
    return h('div', {
      class: 'bk-item' + (it.found ? '' : ' unk') + (chosen ? ' sel' : '') + ' r-' + it.rarity,
      'data-bk-item': it.id, title: it.found ? it.name : `${it.name} · ${guide.lead}`,
      role: 'button', tabindex: '0', 'aria-pressed': String(chosen), 'aria-label': accessible,
      onclick: on(e => open(it, e)),
      onkeydown: e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (!e.repeat) { open(it, e); focus('.bk-detail-body'); }
      },
    }, h('img', { alt: '', draggable: 'false' }), h('b', {}, it.name),
    flag ? h('i', { class: 'bk-badge ' + badge }, flag) : h('span', { class: 'bk-brief' }, guide.short));
  };
  const renderList = (tab, rows, selected) => {
    const required = tab.items.filter(it => !it.optional);
    const n = required.filter(it => it.found).length, total = required.length, full = n === total;
    const qualifier = required.length === tab.items.length ? tab.name : '常规鱼';
    const claim = on(e => {
      if (!editable() || !live.claimBook(tab.id)) return;
      fly(e, 10); refresh(); render('.bk3-cat.on');
    });
    const status = tab.collectionOnly ? '永久收藏' : tab.claimed ? '已领取' : '';
    const empty = emptyShelf({ search, category, filtered: filtered(), reset, on, render });
    return h('div', { class: 'bk3-mid' },
      h('div', { class: 'bk-grid', role: 'group', 'aria-label': tab.name, onkeydown: e => navigateButtonGrid(e, e.currentTarget, '.bk-item') },
        rows.length ? rows.map(it => renderCard(it, selected)) : empty),
      h('div', { class: 'bk-foot' },
        h('div', { class: 'bk-count' }, h('b', {}, `${qualifier} ${n}/${total}`),
          h('div', { class: 'bk-meter' }, h('i', { style: { width: `${Math.round(n / total * 100)}%` } }))),
        status ? h('span', { class: 'bk-claimed' }, status)
          : h('button', { type: 'button', class: 'bk-reward', 'data-bk-claim': tab.id,
            disabled: !full || !available(), onclick: claim }, full ? '领取' : '集齐领', priceTag(tab.reward))));
  };
  const rail = h('nav', { class: 'bk3-rail', 'aria-label': '图鉴分类', onkeydown: e => {
    if (navigateButtonGrid(e)) document.activeElement?.click();
  } });
  const railButton = (id, title, count) => h('button', {
    type: 'button', class: 'bk3-cat' + (id === 'case' ? ' case' : '') + (cur === id ? ' on' : ''),
    'data-bk-cat': id, 'aria-pressed': String(cur === id),
    onclick: on(() => {
      if (id === cur) return;
      cur = id; selId = ''; popOpen = false;
      render('.bk3-cat.on', 'page');
    }),
  }, h('span', {}, title), h('em', {}, count));
  const filterButton = (title, active, fn) => h('button', {
    type: 'button', class: 'bk-fbtn' + (active ? ' on' : ''), 'aria-pressed': String(active),
    onclick: on(() => { fn(); popOpen = false; render('.bk3-fbtn', 'find'); }),
  }, title);
  const filters = () => h('div', { class: 'bk3-pop', 'aria-label': '筛选条件', onkeydown: navigateButtonGrid },
    h('h3', {}, '状态'), h('div', { class: 'bk3-popgroup' },
      state.stageFilters.map(stage => filterButton(stage.label, category === stage.id, () => { category = stage.id; }))),
    h('h3', {}, '来源'), h('div', { class: 'bk3-popgroup' },
      filterButton('全部来源', !origin, () => { origin = ''; }),
      state.progress.bySource.map(src => filterButton(src.label, origin === src.id, () => { origin = src.id; }))));
  const toolbar = h('div', { class: 'bk-toolbar', onkeydown: navigateButtonGrid });
  const bookHead = h('div', { class: 'bk3-head' }, search.input, toolbar);
  const main = h('div', { class: 'bk3-main' });
  body.append(bookHead, main);
  const renderTools = count => {
    const prog = state.progress;
    const unread = [...items.values()].filter(it => it.stage === 'found');
    const note = state.pending[0]?.stage === 'found' ? state.pending[0] : unread[0];
    const summary = [category !== 'all' && state.stageFilters.find(s => s.id === category)?.label,
      origin && state.sources[origin]?.label].filter(Boolean).join('·');
    const notice = note && !filtered() && !search.active && h('button', {
      type: 'button', class: 'bk3-toast', 'data-bk-note': note.key, title: `阅读「${note.name}」的新故事`,
      onclick: on(e => open(note, e)),
    }, '新故事 ', unread.length);
    toolbar.replaceChildren(...[
      h('button', { type: 'button', class: 'bk-fbtn bk3-fbtn' + (filtered() || popOpen ? ' on' : ''),
        'aria-expanded': String(popOpen), onclick: on(() => {
          popOpen = !popOpen; render(popOpen ? '.bk3-pop .bk-fbtn.on' : '.bk3-fbtn');
        }) }, popOpen ? '收起 ▴' : '筛选 ▾'),
      summary && h('button', { type: 'button', class: 'bk3-chip', title: '移除筛选',
        onclick: on(() => { category = 'all'; origin = ''; popOpen = false; render('.bk3-fbtn', 'find'); }) }, summary + ' ×'),
      notice,
      h('span', { class: 'bk-total', role: 'status', title: search.active ? '所有分册中符合条件的条目' : '全部图鉴总进度' },
        search.active ? '找到 ' + count + ' 项' : `${prog.found}/${prog.total} · ${prog.percent}%`),
    ].filter(Boolean));
  };

  let gridY = 0;
  const render = (selector, reason) => {
    gridY = reason ? 0 : body.querySelector('.bk-grid')?.scrollTop ?? gridY;
    boardY = body.querySelector('.bk3-case')?.scrollTop ?? boardY;
    const article = body.querySelector('[data-book-detail]');
    const articleY = article?.querySelector('.bk-detail-body')?.scrollTop || 0;
    const history = rail.scrollTop;
    const filteredTabs = tabs.map(tab => ({ ...tab, rows: tab.items.filter(matches) }));
    let tab = filteredTabs.find(t => t.id === cur) || filteredTabs[0];
    if (reason === 'find') {
      if (!tab.rows.length) tab = filteredTabs.find(t => t.rows.length) || tab;
      cur = tab.id;
    }
    const caseView = cur === 'case';
    if (!caseView) cur = tab.id;
    const chosen = tab.rows.find(it => it.id === selId) || tab.rows.find(it => it.found) || tab.rows[0];
    if (!caseView) selId = chosen?.id || '';
    renderTools(filteredTabs.reduce((sum, t) => sum + t.rows.length, 0));
    const searching = filtered() || search.active;
    rail.replaceChildren(...filteredTabs.map(t => railButton(t.id, t.name,
      searching ? `${t.rows.length} 条` : `${t.items.filter(it => it.found).length}/${t.items.length}`)),
    railButton('case', '陈列与专题', `${state.exhibit.filter(Boolean).length}/${state.slotCount}`));
    main.classList.toggle('no-detail', caseView || !chosen);
    main.classList.toggle('filtering', popOpen);
    if (popOpen) main.replaceChildren(filters());
    else if (caseView) main.replaceChildren(rail, renderBoard());
    else main.replaceChildren(...[rail, renderList(tab, tab.rows, chosen), renderDetail(chosen)].filter(Boolean));
    const grid = body.querySelector('.bk-grid'), board = body.querySelector('.bk3-case');
    if (grid) grid.scrollTop = gridY;
    if (board) board.scrollTop = boardY;
    rail.scrollTop = history;
    watch(grid, tab.rows);
    if (grid && chosen && article?.dataset.bookDetail === chosen.id) body.querySelector('.bk-detail-body').scrollTop = articleY;
    if (selector) focus(body.querySelector(selector) ? selector : '.bk3-cat.on');
    if (reason === 'find' || selector?.startsWith('[data-bk-item')) rail.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const escape = () => {
    if (popOpen) { popOpen = false; render('.bk3-fbtn'); return true; }
    if (!filtered() && !search.query) return false;
    if (search.query) search.clear();
    else reset();
    render('.bk-search', 'find'); return true;
  };
  refresh();
  render();
  const invalidate = () => { if (source !== S) modal?.close(true); };
  const offReset = bus.on('reset', invalidate), offReplace = bus.on('stateReplaced', invalidate);
  const dispose = () => { disconnect(); offReset(); offReplace(); picker?.close(true); };
  modal = ui.modal(body, {
    ribbon: '小镇图鉴', cls: 'book-modal', ariaLabel: '小镇图鉴',
    onBack: back.onBack, backLabel: back.backLabel, onEscape: escape, onClose: dispose,
  });
  if (modal.content !== body) dispose();
  else if (opts.focusSelector) focus(opts.focusSelector);
  return modal;
}

// ——— 无尽模式：三选一强化 ———（返回 Promise<perk>）
export function perkPicker(shopId, game = null) {
  const ui = requireLivePanelUi();
  let cancel;
  // 无尽局才有上下文：告诉玩家现在缺什么、本局已经走成什么方向
  const ctx = game && game.endless ? {
    bottleneck: planBottleneck({
      lives: game.lives, maxLives: game.maxLives, combo: game.combo || 0,
      misses: (game.failLog || []).length, elapsed: game.elapsed, score: game.score, plan: game.plan?.id,
    }),
    archetype: planArchetype(game.perks, Object.keys(game.perks || {})),
    picked: Object.entries(game.perks || {}).map(([id, n]) => (PERKS.find((p) => p.id === id)?.name || id) + (n > 1 ? '×' + n : '')),
    planName: game.plan?.name || '未选',
    assistName: game.assist ? assistEffect({ assist: game.assist.id, perks: game.perks }).line : '未选',
  } : null;
  const promise = new Promise((resolve) => {
    let settled = false;
    const prevFocus = globalThis.document?.activeElement instanceof HTMLElement ? globalThis.document.activeElement : null;
    const finish = (p) => {
      if (settled) return;
      settled = true;
      veil.remove();
      if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true });
      resolve(p);
    };
    cancel = () => finish(null);
    const perks = live.rollPerks(shopId, game);
    const veil = h('div', {
      class: 'perkveil',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': '选一个强化',
      onkeydown: (e) => {
        const btns = [...veil.querySelectorAll('.perk')];
        if (!btns.length) return;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          const cur = btns.indexOf(e.target?.closest?.('.perk'));
          const step = (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) ? -1 : 1;
          const next = btns[(Math.max(0, cur) + step + btns.length) % btns.length];
          next?.focus?.({ preventScroll: true }); audio.sfx('tab');
        } else if (e.key === '1' || e.key === '2' || e.key === '3') {
          const target = btns[Number(e.key) - 1];
          if (target) { e.preventDefault(); e.stopPropagation(); target.click(); }
        }
      },
    },
      h('h2', {}, '选一个强化'), h('p', {}, '已暂停 · 点选或按 1 / 2 / 3，仅本局生效'),
      ctx && h('div', {
        class: 'perkctx bento-stat-bar', 'data-perk-ctx': '1',
      },
        h('div', { 'data-perk-bottleneck': ctx.bottleneck.kind }, h('b', {}, '当前情况　'), ctx.bottleneck.title + ' · ' + perkAdvice(ctx.bottleneck, perks)),
        h('div', { 'data-perk-archetype': ctx.archetype.id }, h('b', {}, '本局方向　'), ctx.archetype.name + ' · ' + ctx.archetype.line),
        h('div', {}, h('b', {}, '已经选过　'), ctx.picked.length ? ctx.picked.join('、') : '还没选'),
        h('div', {}, h('b', {}, ctx.planName), ' · ' + ctx.assistName)),
      h('div', { class: 'perks' }, perks.map((p, i) => {
        const el = h('button', { type: 'button', 'data-perk': p.id, class: 'perk bento-tile' + (p.rare ? ' rare' : ''), style: { '--c': p.tone, animationDelay: i * 0.08 + 's' }, onclick: click(() => finish(p)) },
          p.rare && h('span', { class: 'rr' }, '稀有'), pico(p.icon), h('b', {}, p.name), h('span', {}, perkPreview(p, game)));
        return el;
      })));
    ui.root.append(veil);
    requestAnimationFrame(() => veil.querySelector('.perk')?.focus?.({ preventScroll: true }));
    audio.sfx('quest');
  });
  promise.cancel = () => cancel();
  return promise;
}
// 已选强化的小图标（挂在小游戏 HUD 左上角）
export const perkChip = (p) => h('span', { class: 'perkchip', style: { '--c': p.tone }, title: p.desc }, pico(p.icon), p.name);

// ——— 关卡特殊规则 ———
export const modifierBadge = (m) => h('div', { class: 'modbadge', style: { '--c': m.tone } }, h('b', {}, m.name), h('span', {}, m.desc));
export function modifierBanner(m) {
  const el = h('div', { class: 'modbanner', style: { '--c': m.tone } }, h('em', {}, '今日特殊规则'), h('b', {}, m.name), h('span', {}, m.desc));
  setTimeout(() => el.classList.add('out'), 4200);
  setTimeout(() => el.remove(), 4800);
  return el;
}

// ——— 套装效果（衣橱里的一条）———
export function setEffectChip(outfit) {
  const e = live.setEffect(outfit);
  const ownedBasket = ['hair', 'dress', 'shoes'].filter(cat => CLOTHES.some(c => c.set === 'basket' && c.cat === cat && S.owned.includes(c.id))).length;
  const ownedSun = ['hair', 'dress', 'shoes'].filter(cat => CLOTHES.some(c => c.set === 'sun' && c.cat === cat && S.owned.includes(c.id))).length;
  const harvestNote = ownedBasket === 3 ? ' · 故乡的风采集能力已解锁，无需穿戴' : '';
  const plantNote = ownedSun === 3 ? ' · 午后暖阳种植能力已解锁，无需穿戴' : '';
  const harvestStyle = { whiteSpace: 'normal', flexWrap: 'wrap' };
  if (e?.set === 'basket') return h('div', { class: 'setfx harvest' + (ownedBasket === 3 ? ' on' : ''), style: harvestStyle },
    h('b', {}, `「${e.name}」已集齐 ${ownedBasket}/3`), h('span', {}, ownedBasket === 3 ? e.effect : `再集齐 ${3 - ownedBasket} 件即可解锁一键采集，无需持续穿戴`));
  if (e?.set === 'sun') return h('div', { class: 'setfx harvest' + (ownedSun === 3 ? ' on' : ''), style: harvestStyle },
    h('b', {}, `「${e.name}」已集齐 ${ownedSun}/3`), h('span', {}, ownedSun === 3 ? `${e.effect} · 一键种植已解锁，无需穿戴` : `再集齐 ${3 - ownedSun} 件即可解锁一键种植，无需持续穿戴`));
  if (!e) return h('div', { class: 'setfx none', style: harvestStyle }, h('b', {}, '套装效果'), h('span', {}, '一般套装穿齐发型、裙装、鞋触发；故乡的风集齐三件即可解锁采集，午后暖阳集齐三件即可解锁种植' + harvestNote + plantNote));
  return h('div', { class: 'setfx' + (e.active ? ' on' : ''), ...(harvestNote || plantNote ? { style: harvestStyle } : {}) }, h('b', {}, `「${e.name}」${e.pieces}/${e.need}`), h('span', {}, (e.active ? e.effect : `再穿 ${e.need - e.pieces} 件触发：${e.effect}`) + harvestNote + plantNote));
}

// ——— 美化度阶段奖励 ———
export const milestoneTrack = () => rewardTrack(requireLivePanelUi());
export const milestonePanel = (opts = {}) => openHomeRewards(requireLivePanelUi(), opts);

// ——— 新店建造 ———
export function buildPanel(onChange, opts = {}) {
  return openBakeryBuild(requireLivePanelUi(), onChange, opts);
}
// ——— 节日横幅 ———
export function festivalBanner(f) {
  return h('button', { type: 'button', class: 'festbar', 'data-festival': f.id, style: { '--c': f.tone },
    onclick: click(() => { if (live.festival()?.id === f.id) festivalPanel(f); }, 'tab') },
    festivalStamp(f.id), h('b', {}, f.name), h('span', {}, `至 ${mdText(f.to)}`));
}
export function festivalPanel(f = null, opts = {}) {
  feel.cue('warm_chime');
  return openFestivalPanel(requireLivePanelUi(), f, opts);
}

// ——— 居民来访 ———
export function visitCard(v) {
  const ui = requireLivePanelUi();
  const st = STYLES[v.npc.like];
  let m;
  m = ui.modal(h('div', { class: 'visit', style: { '--c': st.color } },
    h('div', { class: 'reqhead bento-stat-bar' }, h('img', { class: 'ava', src: npcIco(v.npc.id), alt: '' }), h('div', {}, h('h2', {}, `${v.npc.name}来做客了`), h('p', {}, v.npc.job))),
    h('p', { class: 'say' }, `「${v.line}」`),
    h('div', { class: 'vscore bento-row-card' }, h('span', {}, '对你家的评价'), h('div', {}, [0, 1, 2, 3, 4].map((i) => svg('star', i < v.score ? 'on' : '')))),
    h('div', { class: 'row bento-row-card' }, h('span', { class: 'rw' }, '留下了礼物：', h('b', {}, v.gift.name), priceTag(v.gift.coins)),
      h('button', { type: 'button', class: 'btn', onclick: click((e) => { if (live.acceptVisit()) { feel.cue('warm_chime'); fly(e, 6); ui.toast('收到了 120 噗灵', { kind: 'live-reward' }); } else ui.toast('这份来访礼物已经领取或过期'); m.close(true); }) }, '收下，谢谢！'))), { ribbon: '来访', cls: 'live-modal' });
  return m;
}

// ——— 居民剧情（委托面板里的一条进度 + Galgame 剧场演出直达）———
export function storyStrip(npcId, reopenReq = null) {
  const s = live.story(npcId);
  if (!s) return null;
  const gal = storyArcSummary(npcId, S);
  const nextCh = gal?.nextUnread;
  return h('div', { class: 'story bento-row-card' }, h('h4', {}, s.title, h('em', {}, s.cur >= s.chapters.length ? '已完结' : `第 ${s.cur + 1} 章`)),
    h('ol', {}, s.chapters.map((c, i) => h('li', { class: i < s.cur ? 'done' : i === s.cur ? 'cur' : '' }, h('i', {}, i < s.cur ? svg('check') : String(i + 1)), c))),
    h('p', { class: 'story-foot-row' },
      h('span', {}, s.cur >= s.chapters.length ? '完结奖励已发放：' : '完结奖励：', h('b', {}, s.reward)),
      gal && h('button', {
        type: 'button',
        class: 'btn sm ' + (nextCh ? 'gold' : 'alt') + ' story-gal-btn',
        'data-gal-req-entry': npcId,
        onclick: (e) => {
          e.stopPropagation();
          audio.sfx('click');
          e.currentTarget.closest('.veil')?._panel?.close(true);
          const ui = requireLivePanelUi();
          ui.withBack(typeof reopenReq === 'function' ? reopenReq : () => ui.reqPanel?.(npcId), '居民委托', () => {
            if (nextCh) openStoryScene(npcId, nextCh.chIdx);
            else openStoryHub('resident', npcId);
          });
        },
      }, nextCh ? `🎬 观看剧情 (${gal.readCount}/${gal.totalCount})` : `📖 剧情剧场 (${gal.readCount}/${gal.totalCount})`)));
}

export { breadIco, bakeryIco, shopIcon };
