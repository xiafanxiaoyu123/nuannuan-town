// 头像菜单：固定玩家卡、分类和底部工具栏；中间入口网格在自身区域内上下滚动。
// 菜单直接移动注册的原按钮，保留原事件、红点、门控和无障碍状态。
import { h, fmt } from '../core/util.js';
import { townDayNumber } from '../shared/calendar.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { S, beauty, visitLocked } from '../core/state.js';
import { beautyRank, menuEntryLater } from '../data.js';
import { avatarIcon } from '../core/icons.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { account } from '../core/account.js';
import { statusCard } from './status-badges.js';
import { wornAchievement } from '../shared/achievement-progress.js';
import { medalIcon } from './components/achievement-paths.js';
import { svg } from './components/svg.js';
import { click, navigateButtonGrid } from './components/actions.js';

const SECTIONS = [
  { id: 'daily', label: '日常家园', guestLabel: '做客与联络' },
  { id: 'town', label: '小镇故事', guestLabel: '收藏手账' },
];
const GROUP_SECTION = { '日常与家园': 'daily', '小镇玩法': 'town', '系统': 'tools' };
// 参观期间只保留会话、个人查阅和系统工具。主人仍能从自己的完整菜单操作。
const GUEST_ENTRIES = {
  visit: '互动与回家', bag: '查看物品', mail: '查看信件', friends: '好友与私聊', feedback: '提交反馈',
  discoveries: '博物手账', book: '藏品与线索', achievements: '查看进度',
  settings: '设置', help: '帮助', account: '账号',
};
const FLAVOR_CYCLE = ['strawberry', 'caramel', 'seasalt', 'pistachio', 'taro'];

// 副标题写在入口里能做的事，避免名称和说明重复。
const ENTRY_META = {
  daily: { flavor: 'strawberry', sub: '签到与订单', primary: true },
  'post-office': { flavor: 'pistachio', sub: '邻里来信', primary: true },
  mail: { flavor: 'caramel', sub: '系统收件箱' },
  friends: { flavor: 'seasalt', sub: '添加与私聊' },
  visit: { flavor: 'pistachio', sub: '联机串门' },
  home: { flavor: 'taro', sub: '小屋与后院' },
  'nonoy-daily': { flavor: 'strawberry', sub: '茶歇时光' },
  ranch: { flavor: 'pistachio', sub: '伙伴与厨房' },
  community: { flavor: 'caramel', sub: '一起建小镇' },
  feedback: { flavor: 'seasalt', sub: '提交反馈' },
  atlas: { flavor: 'seasalt', sub: '选地点带路', primary: true },
  story: { flavor: 'strawberry', sub: '重温章节' },
  bistro: { flavor: 'caramel', sub: '协作厨房' },
  residents: { flavor: 'pistachio', sub: '邻里委托' },
  dye: { flavor: 'seasalt', sub: '虹彩调色' },
  characters: { flavor: 'taro', sub: '旅人档案' },
  memories: { flavor: 'strawberry', sub: '心动留影' },
  discoveries: { flavor: 'pistachio', sub: '博物手账' },
  book: { flavor: 'taro', sub: '收集百科' },
  achievements: { flavor: 'caramel', sub: '进度与奖励' },
  settings: { flavor: 'seasalt', sub: '画面偏好' },
  help: { flavor: 'caramel', sub: '手账指南' },
  redeem: { flavor: 'pistachio', sub: '礼包兑换' },
  'member-shop': { flavor: 'taro', sub: '星愿权益' },
  wardrobe: { flavor: 'taro', sub: '百变穿搭' },
  bag: { flavor: 'caramel', sub: '物品与回收' },
  garden: { flavor: 'pistachio', sub: '花圃耕种' },
  interior: { flavor: 'caramel', sub: '家具布置' },
  island: { flavor: 'seasalt', sub: '海岛扩建' },
};

const ZONE_LABELS = {
  town: '花愿小镇',
  home: '家园后院',
  yard: '家园后院',
  house: '温馨小屋',
  build: '海风建造岛',
  island: '海风建造岛',
  visit: '联机做客',
};

function sectionFor(entry) {
  if (['daily', 'town', 'tools'].includes(entry.section)) return entry.section;
  return GROUP_SECTION[entry.group] || 'town';
}

// 次要入口只在视觉上降级，仍显示准确用途，避免玩家误以为按钮暂未解锁。
const isLaterEntry = (entry) => menuEntryLater(entry.id, { quest: S.quest, plays: S.stats?.plays, localPlay: LOCAL_PLAY });

function resolveWorldLabel(game) {
  if (game?.town?.visitMode) return ZONE_LABELS.visit;
  const zone = String(game?.town?.zone || 'town');
  return ZONE_LABELS[zone] || (LOCAL_PLAY ? '自由漫游' : '花愿小镇');
}

function decorateMenuEntry(el, id, section, index = 0, later = false, subtitle) {
  if (!el) return;
  const meta = ENTRY_META[id] || {
    flavor: FLAVOR_CYCLE[index % FLAVOR_CYCLE.length],
    sub: section === 'daily' ? '日常手账' : '小镇探索',
  };
  el.dataset.menuEntry = id;
  el.dataset.menuItem = id;
  el.dataset.macaron = meta.flavor;
  el.classList.add('sidebar-item', `macaron-${meta.flavor}`);
  el.classList.toggle('menu-primary', !!meta.primary);
  el.classList.toggle('menu-later', later);
  const spans = [...el.querySelectorAll(':scope > span')];
  if (spans[0]) spans[0].classList.add('sidebar-item-ico');
  if (spans[1]) spans[1].classList.add('sidebar-item-title');
  if (section === 'tools') return;
  let subEl = el.querySelector(':scope > .sidebar-item-sub');
  if (!subEl) {
    subEl = h('small', { class: 'sidebar-item-sub', 'aria-hidden': 'true' });
    const dotEl = el.querySelector(':scope > .dot');
    if (dotEl) el.insertBefore(subEl, dotEl);
    else el.append(subEl);
  }
  subEl.textContent = subtitle || meta.sub;
}

export function registerMenuEntry(entry) {
  if (!entry?.el) return false;
  this._menuEntries ??= [];
  this._menuHolder ??= h('div', { class: 'hide', 'aria-hidden': 'true' });
  const section = sectionFor(entry);
  const id = String(entry.id || entry.el.dataset.menuEntry || `menu-entry-${this._menuEntries.length + 1}`);
  if (this._menuEntries.some((item) => item.el === entry.el)) return false;
  if (this._menuEntries.some((item) => item.id === id)) {
    console.warn(`[sidebar-menu] duplicate menu entry id: ${id}`);
    return false;
  }
  decorateMenuEntry(entry.el, id, section, this._menuEntries.length);
  this._menuEntries.push({ ...entry, id, section });
  return true;
}

function syncSectionBadges(tabs, sectionEntries) {
  for (const section of SECTIONS) {
    const list = sectionEntries.get(section.id) || [];
    const pending = list.some((entry) => entry.el.classList.contains('has') || entry.el.classList.contains('has-mail'));
    tabs.get(section.id)?.classList.toggle('has-menu-badge', pending);
  }
}

// 关闭淡出用的静态副本：去掉 id 与 data-*，不可聚焦、不可点，避免被选择器或焦点误认成真入口
function inertGhost(el) {
  const ghost = el.cloneNode(true);
  for (const node of [ghost, ...ghost.querySelectorAll('*')]) {
    for (const attr of [...node.attributes]) if (attr.name === 'id' || attr.name.startsWith('data-')) node.removeAttribute(attr.name);
  }
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  return ghost;
}

// 头像红点是全部领取提醒的汇总，不能随着当前页或当前可见网格变化。
export function setMenuBadge(on) {
  this.menuDotEl?.classList.toggle('has', !!on);
  this.meBtn?.setAttribute('aria-label', on ? '打开主菜单，有待处理事项' : '打开主菜单');
}

function guestMenu(game) {
  return game.town.visitMode || visitLocked() || game.visitSession?.mode === 'joining';
}

function menuAvailable(ui) {
  const town = ui.game?.town;
  return town && !ui.game.busy && !ui.title && !ui._menu && !town.decor?.active && !town.photoOn && app.view === town;
}

function visibleEntry(entry, guest) {
  return !guest || Object.hasOwn(GUEST_ENTRIES, entry.id);
}

// 只定位，不代为点击。查找和执行时都要服从当前访客权限、场景和弹窗层级。
export function guideDestination(ui, id) {
  if (!id || !menuAvailable(ui) || ui.modals > 1) return null;
  const entry = ui._menuEntries?.find(item => item.id === id && visibleEntry(item, guestMenu(ui.game)));
  if (!entry || entry.el.disabled || entry.el.hidden) return null;
  const label = id === 'account' ? '账号' : entry.el.querySelector('.sidebar-item-title')?.textContent;
  if (!label) return null;
  return { label, show() {
    ui._reopenMenuState = { entryId: id, section: entry.section, locate: true };
    ui.openSidebarMenu(entry.section);
  } };
}

function positionEntry(button) {
  button.setAttribute('data-menu-cue', '');
  button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  button.addEventListener('blur', () => button.removeAttribute('data-menu-cue'), { once: true });
}

export function openSidebarMenu(initialSection = null) {
  const reopenState = this._reopenMenuState;
  this._reopenMenuState = null;
  const game = this.game;
  if (this.modals > 0 || !menuAvailable(this)) return;
  const town = game.town;

  this.refreshAch();
  const guest = guestMenu(game);
  const entries = (this._menuEntries || []).filter(entry => visibleEntry(entry, guest)).sort((a, b) =>
    (a.section === 'daily' ? 0 : a.section === 'town' ? 1 : 2)
      - (b.section === 'daily' ? 0 : b.section === 'town' ? 1 : 2)
    || isLaterEntry(a) - isLaterEntry(b)
    || (a.order || 0) - (b.order || 0));
  if (!entries.length) return;

  const sectionEntries = new Map(SECTIONS.map((s) => [s.id, []]));
  entries.forEach((entry, idx) => {
    decorateMenuEntry(entry.el, entry.id, entry.section, idx, isLaterEntry(entry), guest && GUEST_ENTRIES[entry.id]);
    if (sectionEntries.has(entry.section)) sectionEntries.get(entry.section).push(entry);
  });

  audio.init();
  audio.sfx('click');
  this.closeInGameChat?.();
  this.seedbar?.classList.remove('open');
  const rank = guest ? '串门访客' : beautyRank(beauty()).name;
  const medal = wornAchievement(S);
  const playerName = String(account.profile?.username || (LOCAL_PLAY ? '自由旅人' : '暖暖')).slice(0, 32);
  const worldZone = String(town.visitMode ? 'visit' : (town.zone || 'town'));
  const worldLabel = resolveWorldLabel(game);
  let modal;
  const player = h('button', {
    type: 'button',
    class: 'menu-player sidebar-player',
    'data-menu-account': '',
    'data-menu-item': 'account',
    'aria-label': '打开账号界面',
    title: '点击进入账号界面',
    onclick: click(() => {
      const menuState = { section: selected, scrollTop: scroll.scrollTop, entryId: 'account' };
      this._closingMenuState = menuState;
      queueMicrotask(() => { if (this._closingMenuState === menuState) this._closingMenuState = null; });
      modal.close(true);
      this.withBack(() => {
        this._reopenMenuState = menuState;
        this.openSidebarMenu(menuState.section);
      }, '小镇菜单', () => this.accountPanel());
    }, 'tab'),
  },
    h('span', { class: 'menu-ava-ring' },
      h('img', { class: 'menu-ava', src: avatarIcon(S.outfit, S.outfit.hair + S.outfit.acc), alt: '玩家头像' }),
      medal && medalIcon(medal),
      account.profile && h('i', { class: 'menu-ava-online', 'aria-hidden': 'true' })),
    h('div', { class: 'menu-player-info' },
      h('div', { class: 'menu-player-top' },
        h('b', { class: 'menu-player-name', title: playerName }, playerName),
        h('span', { class: 'menu-rank', title:rank }, medal?.name || rank)),
      h('div', { class: 'menu-player-meta' },
        h('span', { class: 'menu-coins' }, LOCAL_PLAY ? '噗灵 ∞' : `噗灵 ${fmt(S.coins)}`),
        h('span', { class: 'menu-world-tag', 'data-menu-world': worldZone }, worldLabel))));

  // 会员 / 赞助者身份卡：放在头像和名字右侧、与关闭叉叉之间的位置
  let status = LOCAL_PLAY || guest ? null : statusCard({ onClaim: () => {
    this.toast('星愿赞助礼包已收下：心愿金蔷薇一整套 + 三件赞助家具，去衣橱和装修看看吧', { kind: 'live-reward' });
    const next = statusCard() || h('span', { class: 'menu-status-empty', hidden: true });
    status?.replaceWith(next);
    status = next;
    player.focus({ preventScroll: true });
  } });

  const tabs = new Map();
  const sectionTabs = h('div', { class: 'menu-tabs sidebar-tabs', role: 'tablist', 'aria-label': '菜单分类' }, ...SECTIONS.map((section, index) => {
    const dot = h('i', { class: 'menu-tab-dot', 'aria-hidden': 'true' });
    const button = h('button', {
      type: 'button',
      class: 'menu-tab sidebar-tab',
      role: 'tab',
      'data-menu-tab': section.id,
      'aria-selected': index === 0 ? 'true' : 'false',
      'aria-controls': 'sidebar-menu-grid',
      onclick: click(() => selectSection(section.id), 'tab'),
      onkeydown: (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        audio.sfx('tab');
        const step = e.key === 'ArrowRight' ? 1 : SECTIONS.length - 1;
        const next = SECTIONS[(index + step) % SECTIONS.length];
        selectSection(next.id);
        tabs.get(next.id)?.focus({ preventScroll: true });
      },
    }, guest ? section.guestLabel : section.label, dot);
    tabs.set(section.id, button);
    return button;
  }));

  const grid = h('div', { class: 'menu-grid sidebar-grid', id: 'sidebar-menu-grid', role: 'tabpanel', tabindex: '0', 'aria-label': '菜单入口，可上下滑动' });
  const scroll = h('div', { class: 'menu-grid-scroll sidebar-scroll' }, grid);
  const scrollHint = h('div', { class: 'menu-scroll-hint', 'aria-hidden': 'true' }, h('span', {}, '向下滑动'));
  const gridRegion = h('div', { class: 'menu-grid-region sidebar-sec' }, scroll, scrollHint);
  const syncScrollHint = () => gridRegion.classList.toggle('can-scroll-down', scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop > 2);
  scroll.addEventListener('scroll', syncScrollHint, { passive: true });
  const scrollResize = typeof ResizeObserver === 'function' ? new ResizeObserver(syncScrollHint) : null;
  scrollResize?.observe(scroll);
  scrollResize?.observe(grid);
  scroll.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });
  const scrollPositions = new Map();
  let selected = 'daily';

  function selectSection(section, restore = true) {
    if (!sectionEntries.has(section)) return;
    if (selected === section && restore && grid.childElementCount > 0) return;
    if (selected) scrollPositions.set(selected, scroll.scrollTop);
    selected = section;
    grid.replaceChildren(...(sectionEntries.get(section) || []).map((entry) => entry.el));
    for (const item of SECTIONS) {
      const button = tabs.get(item.id);
      button?.classList.toggle('selected', item.id === section);
      button?.setAttribute('aria-selected', String(item.id === section));
    }
    scroll.scrollTop = restore ? (scrollPositions.get(section) || 0) : 0;
    syncScrollHint();
    syncSectionBadges(tabs, sectionEntries);
  }

  const tools = entries.filter((entry) => entry.section === 'tools' && entry.id !== 'account');
  const toolsFooter = h('div', { class: 'menu-tools sidebar-tools', 'aria-label': '系统工具' }, ...tools.map((entry) => entry.el));
  const closeButton = h('button', {
    type: 'button',
    class: 'menu-close sidebar-close',
    'data-menu-close': '',
    'aria-label': '关闭主菜单',
    onclick: click(() => modal.close(), 'tab'),
  }, svg('close'));

  const day = !status && h('div', { class: 'menu-day' }, '第 ', h('b', {}, fmt(townDayNumber(S.gday))), ' 天');
  const body = h('div', { class: 'menu-body sidebar-body' },
    h('header', { class: 'menu-head sidebar-head' }, player, status || day, closeButton),
    sectionTabs,
    gridRegion,
    toolsFooter);

  const pauseWorld = () => { try { app?.setRenderPaused?.(true); } catch { /* 老宿主仍可正常显示菜单 */ } };
  const resumeWorld = () => { try { app?.setRenderPaused?.(false); } catch { /* 同上 */ } };
  modal = this.modal(body, {
    veilCls: 'menu-veil sidebar-veil',
    cls: 'menu-sidebar sidebar-menu',
    ariaLabel: '小镇菜单',
    bare: true,
    onClose: () => {
      observer.disconnect();
      scrollResize?.disconnect();
      resumeWorld();
      // 真入口立即归位；淡出的 250ms 里留一份无事件、无标识的静态副本，避免面板先变空再消失
      for (const entry of entries) {
        if (body.contains(entry.el)) entry.el.replaceWith(inertGhost(entry.el));
      }
      this._menuHolder.append(...entries.map((entry) => entry.el));
      this._menu = null;
      this.meBtn?.focus?.({ preventScroll: true });
    },
  });

  // 原始入口只关闭菜单，然后由原按钮事件执行一次。
  body.addEventListener('click', (event) => {
    const btn = event.target.closest('.menu-grid button, .menu-tools > button');
    if (!btn) return;
    const menuState = { section: selected, scrollTop: scroll.scrollTop, entryId: btn.dataset.menuEntry || '' };
    this._closingMenuState = menuState;
    modal.close(true);
    const pending = {
      onBack: () => {
        this._closingModalBack = null;
        this._reopenMenuState = menuState;
        this.openSidebarMenu(menuState.section);
      },
      backLabel: '小镇菜单',
    };
    this._pendingModalBack = pending;
    // 原生触摸可在捕获与目标监听之间清空微任务。返回入口要保留到本次点击真正完成。
    setTimeout(() => {
      if (this._closingMenuState === menuState) this._closingMenuState = null;
      if (this._pendingModalBack === pending) this._pendingModalBack = null;
    }, 0);
  }, { capture: true });

  body.addEventListener('keydown', (event) => {
    const container = event.target?.closest?.('.menu-grid, .menu-tools, .menu-head');
    if (container) navigateButtonGrid(event, container);
  });

  const observer = new MutationObserver(() => syncSectionBadges(tabs, sectionEntries));
  for (const entry of entries) observer.observe(entry.el, { attributes: true, attributeFilter: ['class'] });
  const startSection = typeof initialSection === 'string' && SECTIONS.some((item) => item.id === initialSection)
    ? initialSection
    : (reopenState?.section && SECTIONS.some((item) => item.id === reopenState.section) ? reopenState.section : 'daily');
  selectSection(startSection, false);
  if (reopenState?.scrollTop > 0 && reopenState.section === startSection) {
    scroll.scrollTop = reopenState.scrollTop;
    syncScrollHint();
  }
  syncSectionBadges(tabs, sectionEntries);
  pauseWorld();
  this._menu = modal;
  const focusEntry = reopenState?.entryId === 'account'
    ? player
    : reopenState?.entryId
      ? body.querySelector(`[data-menu-entry="${reopenState.entryId}"]:not(:disabled)`)
      : null;
  (focusEntry || closeButton).focus({ preventScroll: true });
  if (reopenState?.locate && focusEntry) positionEntry(focusEntry);
  return modal;
}
