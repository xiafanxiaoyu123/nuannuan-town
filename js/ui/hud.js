// 游戏 HUD、任务指引、触屏控制显示与种子栏。由 UI 显式转发，this 始终是原来的 ui 单例。
// 由 ui.js 的具名方法使用 .apply(this, arguments) 调用；不安装原型、不创建单例。
import { FURNITURE_SETS, FURNITURE_KINDS } from '../shared/furniture-sets.js';
import { RESIDENT_GREETING_RADIUS, residentPromptId } from '../shared/residents.js';
import { wornAchievement } from '../shared/achievement-progress.js';
import { h, fmt, tween, clamp, dragScroll, lerp } from '../core/util.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { S, save, beauty, activeRoomSets, visitLocked } from '../core/state.js';
import { FRUITS, CROPS, beautyRank } from '../data.js';
import { DOORS } from '../world/town.js';
import { focusSwatch } from '../world/decor/editing.js';
import { MAX_BUILD_LEVEL, MAX_BUILD_FLOOR } from '../world/build-constants.js';
import { cropIco } from '../core/icons.js';
import { farmDuration } from '../world/farm.js';
import { listTasks, trackedTask, taskPanel } from './tasks.js';
import { clearMorningBrief } from './calendar.js';
import { openRoomAlbum } from './room-album.js';
import { coinIco, seedIco, avatarIcon } from '../core/icons.js';
import { controls } from '../core/preferences.js';
import { decorPlansPanel } from './decor-plans.js';
import { compactBadges } from './status-badges.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { SVG, svg } from './components/svg.js';
import { priceTag } from './components/price-tag.js';
import { lazyIcon } from './components/lazy-icon.js';
import { click } from './components/actions.js';
import { buildCameraBar, setCameraTuning } from './components/camera-controls.js';
import { installDecorSearch } from './decor-search.js';
import { placedSaleHandler } from './decor-sale.js';
import { setClass, captureContent, matchesContent } from './components/presentation.js';

export function applyControls() {
  if (!this.joy) return;
  const c = controls(), size = Math.min(c.joySize, Math.max(80, innerWidth * 0.38), Math.max(80, innerHeight * 0.34));
  const bottom = Math.min(c.joyBottom, Math.max(12, innerHeight * 0.5 - size));
  const edge = Math.min(c.joyEdge, Math.max(12, innerWidth * 0.12));
  this.root.dataset.moveSide = c.moveSide;
  this.root.toggleAttribute('data-large-text', c.textScale > 1);
  this.root.toggleAttribute('data-large-buttons', c.buttonScale > 1);
  this.root.classList.toggle('controls-touch', !!this.touchControls);
  if (c.moveSide === 'free') this.joy.classList.add('on');
  if (!this.joy.classList.contains('held')) {
    this.joy.style.left = '';
    this.joy.style.top = '';
    this.joy.style.right = '';
    this.joy.style.bottom = '';
  }
  this.joy.style.width = this.joy.style.height = size + 'px';
  for (const [key, value] of Object.entries({ 'joy-size': size + 'px', 'joy-bottom': bottom + 'px', 'joy-edge': edge + 'px', 'reading-scale': c.textScale, 'button-scale': c.buttonScale })) this.root.style.setProperty('--' + key, value);
  this._queueHudLayout?.();
}

function visitInProgress(game) {
  return visitLocked() || !!game.town?.visitMode || (game.visitSession?.mode ?? 'idle') !== 'idle';
}

const DECOR_CATEGORIES = [
  ['all', '全部'], ['room', '共鸣'], ['foundation', '基座'], ['wall', '墙门窗'], ['roof', '屋顶'],
  ['garden', '庭院'], ['ranch', '牧场'], ['home', '室内'], ['kitchen', '厨房'], ['bathroom', '卫浴'],
];

async function showExpansion(ui) {
  const game = ui.game, source = S, decor = game.town.decor;
  if (!decor?.active || game.busy || ui.modals || visitInProgress(game)) return;
  // 手里拿着的家具暂在仓库，直接完成会失去原位和撤销记录。
  if (decor.pendingMove) return decor.refuse('请先放下家具或撤销移动，再查看扩建图纸。');
  if (decor.isDown || decor.furnitureDrag?.active || game.town.partitions?.drag?.decor === decor) {
    return decor.refuse('请先结束拖动，再查看扩建图纸。');
  }
  const cost = decor.pendingCost || 0, lastEdit = decor.history.at(-1);
  if (cost || decor.canUndo) {
    const payment = cost ? '将结算家具 ' + fmt(cost) + ' 噗灵。' : '无需再付费。';
    const note = '查看图纸会完成本次装修，之后不能撤销。' + payment;
    if (!await ui.confirm('先完成本次装修？', note, cost ? '结算并查看' : '完成并查看', { focusCancel: true })) return;
    if (source !== S || !decor.active || game.town.decor !== decor || game.busy || ui.modals || visitInProgress(game)) return;
    if (decor.history.at(-1) !== lastEdit || (decor.pendingCost || 0) !== cost) return decor.refuse('布置有变化，请重新核对。');
  }
  const label = game.town.zone === 'house' ? '布置小屋' : '布置后院';
  if (decor.exit() === false) return;
  ui.withBack(() => {
    game.openDecor();
    ui.decortop?.querySelector('.dup:not(.hide)')?.focus?.({ preventScroll: true });
  }, label, () => ui.homePanel());
}

function postOfficeEntry(ui) {
  const open = () => {
    if (visitInProgress(ui.game)) return ui.toast('请先结束做客或迎客，再来花愿邮局。');
    if (ui.game.busy || ui.modals || ui.title) return ui.toast('等手头的事结束，再来寄信吧。');
    ui.postOffice();
  };
  // 游戏内邮局与账号收件箱使用不同图形，以免把镇民来信和系统邮件混在一起。
  return h('button', { class: 'ibtn', 'aria-label': '花愿邮局', onclick: click(open) },
    h('span', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">
      <path d="M3 17V9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8H3ZM7 5a4 4 0 0 1 4 4v8M6 10h2M15 12V3h4M12 17v4"/>
    </svg>` }), h('span', {}, '花愿邮局'));
}

function primaryInteractionButton(ui) {
  // 主按钮会复用，播种与收获也可能共用地块编号。副标题的倒计时不应中断点按。
  let pointer, space;
  return h('button', {
    type: 'button', class: 'prompt-btn primary', 'data-prompt-index': '0',
    onpointerdown: () => { pointer = ui._lastPrompt; },
    onpointercancel: () => { pointer = null; },
    onkeydown: e => {
      if (e.code === 'Space' && !e.repeat) space = ui._lastPrompt;
      if (e.code === 'Enter') space = null;
    },
    onblur: () => { space = null; },
    onclick: e => {
      const current = ui._lastPrompt;
      const pressed = e.detail > 0 ? pointer : space;
      if (e.detail > 0) pointer = null;
      else space = null;
      if (!current || (pressed && (pressed.id !== current.id || pressed.label !== current.label))) return;
      audio.init();
      ui.game.town.interact();
    },
  });
}

function guideDestination(town, target) {
  const { x, z, npcId, manual, reach } = target;
  // 指路只把玩家带到居民或消费点面前。周围可能另有工坊，不能替玩家选最近的交互。
  if (npcId) {
    const follow = town.npcs?.find((n) => n.def.id === npcId)?.ch.root.position;
    return follow ? { x: follow.x, z: follow.z, follow, atId: residentPromptId(npcId), reach: 1.25, stuck: 0 } : null;
  }
  if (manual) return { x, z, reach: reach || 0.65, atId: target.atId, stuck: 0 };
  let hit = null, best = Infinity;
  for (const point of town.inter) {
    if (!(point.r > 0)) continue;
    if (point.zone !== undefined && (point.zone || 'town') !== town.zone) continue;
    const d = Math.hypot(point.x - x, point.z - z);
    if (d >= best || d >= Math.max(1.6, point.r || 0)) continue;
    hit = point;
    best = d;
  }
  return { x: hit?.x ?? x, z: hit?.z ?? z, hit, stuck: 0 };
}

export function buildHUD() {
  const g = this.game;
  this.coinsEl = h('span', { class: 'num' }, LOCAL_PLAY ? '∞' : fmt(S.coins));
  this.coinPill = h('div', { class: 'pill coin' }, h('img', { src: coinIco(), alt: '噗灵' }), this.coinsEl);
  this.beautyEl = h('span', { class: 'num' }, '0');
  this.rankEl = h('span', {}, '');
  // 会员 / 赞助者小徽章：跟在名字后面，账号或权益变化时刷新
  this.statusBadgeEl = h('span', { class: 'status-badges' });
  const syncBadges = () => this.statusBadgeEl.replaceChildren(...compactBadges());
  syncBadges();
  globalThis.addEventListener?.('nuannuan:account', syncBadges);
  globalThis.addEventListener?.('nuannuan:entitlements', syncBadges);
  this.avaEl = h('img', { class: 'me-ava', alt: '暖暖' });
  this.clockEl = h('div', { class: 'clock' }, h('i'), h('span', {}, '白天'));
  this.fpsNumEl = h('span', { class: 'num' }, '—');
  this.fpsDotEl = h('i', { class: 'fps-dot unknown' });
  this.fpsPill = h('button', {
    type: 'button',
    class: 'pill fps-pill' + (S.settings?.showFps ? '' : ' hide'),
    'data-fps-pill': '',
    title: '实时帧率（点击打开设置 · 按 F3 快速切换）',
    'aria-label': '实时帧率显示',
    onclick: click(() => this.settingsPanel(), 'tab'),
  }, this.fpsDotEl, this.fpsNumEl, h('small', {}, 'FPS'));
  this.taskPanel = opts => taskPanel(g, opts);
  this.roomAlbum = id => openRoomAlbum(g, id);
  this.quest = h('div', { class: 'quest card', tabindex: '0', 'aria-label': '打开任务清单', onclick: () => { audio.init(); audio.sfx('click'); this.taskPanel(); }, onkeydown: (e) => { if (e.target === this.quest && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); audio.init(); audio.sfx('click'); this.taskPanel(); } } });
  this._promptExpanded = false;
  this._lastPrompt = null;
  this.promptBtn = primaryInteractionButton(this);
  this.promptSub = h('small', { class: 'hide', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  this.promptExtra = h('div', { class: 'prompt-extra hide', role: 'group', 'aria-label': '其他可交互目标' });
  this.promptMoreBtn = h('button', {
    type: 'button',
    class: 'prompt-btn prompt-more hide',
    'data-prompt-more': '',
    'data-prompt-action': 'more',
    'aria-expanded': 'false',
    hidden: true,
    onclick: () => {
      audio.init();
      audio.sfx('tab');
      this._promptExpanded = true;
      if (this._lastPrompt) this.setPrompt(this._lastPrompt);
      this.promptExtra?.querySelector?.('[data-prompt-index="2"]:not([disabled])')?.focus?.({ preventScroll: true });
    },
  });
  this.promptList = h('div', { class: 'prompt-list', role: 'group', 'aria-label': '附近可交互目标', onkeydown: (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const btns = [...this.promptList.querySelectorAll('.prompt-btn:not(.hide):not([disabled])')];
    if (!this._promptExpanded) btns.reverse();
    const idx = btns.indexOf(e.target?.closest?.('.prompt-btn'));
    if (idx < 0 || btns.length < 2) return;
    e.preventDefault();
    audio.sfx('tab');
    btns[(idx + (e.key === 'ArrowDown' ? 1 : btns.length - 1)) % btns.length]?.focus({ preventScroll: !this._promptExpanded });
  } }, this.promptBtn, this.promptExtra, this.promptMoreBtn);
  this.prompt = h('div', { class: 'prompt', role: 'region', 'aria-label': '附近交互提示', 'aria-hidden': 'true' }, this.promptSub, this.promptList);
  const scrollHint = () => {
    const count = Number(this.prompt.dataset.count || 0);
    if (count <= 3 || this.prompt.classList.contains('folded')) {
      this.promptSub.textContent = '';
      this.promptSub.removeAttribute('aria-label');
      return;
    }
    const row = (this.promptBtn.offsetHeight || 44) + parseFloat(getComputedStyle(this.promptList).rowGap || 0);
    const first = clamp(1 + Math.round(this.promptList.scrollTop / row), 1, Math.max(1, count - 2));
    const last = Math.min(count, first + 2);
    const moreDown = last < count;
    this.promptSub.textContent = `${first}–${last} / ${count}　${moreDown ? '向下滑动 ▾' : '▴ 向上滑动'}`;
    this.promptSub.setAttribute('aria-label', `当前显示第 ${first} 至 ${last} 项，共 ${count} 项可交互目标，${moreDown ? '向下滑动查看更多' : '向上滑动返回顶部'}`);
  };
  this.promptList.addEventListener('scroll', scrollHint, { passive: true });
  this.promptList.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  this.refreshPromptScroll = scrollHint;
  this.bedBar = h('div', { class: 'bedbar', 'aria-live': 'polite' });
  this.giantCarryBtn = h('button', { class: 'giant-carry-stow hide', 'aria-label': '收起巨大作物', onclick: click(() => g.town.farm.stowCarry()) }, '收起巨大作物');
  this.seedbar = h('div', { class: 'tray card' });
  this.hint = h('div', { class: 'hint out' },
    h('span', {}, h('span', { class: 'kbd' }, 'W'), h('span', { class: 'kbd' }, 'A'), h('span', { class: 'kbd' }, 'S'), h('span', { class: 'kbd' }, 'D'), ' 或点击地面移动'),
    h('span', {}, h('span', { class: 'kbd' }, 'E'), ' 互动'), h('span', {}, '滚轮缩放'));
  const ib = (icon, label, fn, extra = '') => h('button', { class: 'ibtn' + (extra ? ` ${extra}` : ''), onclick: click(fn), 'aria-label': label }, h('span', {}, svg(icon)), h('span', {}, label));
  // 头像侧栏入口：按钮不进 .hud-tr，注册进侧栏注册表（保存在 detached 容器里，
  // 红点与门控逻辑照常刷新；打开侧栏时移入，关闭时归还，见 sidebar-menu.js）。
  this.ranchBtn = ib('paw', '牧场', () => g.homesteadUI?.openRanch(), 'ranch-quick');
  this.helpBtn = ib('help', '帮助', () => this.helpPanel());
  this.mailBtn = ib('mail', '邮件', () => this.mailPanel(), 'mail-quick');
  this.accountBtn = ib('user', LOCAL_PLAY ? '自由试玩' : '账号', () => this.accountPanel(), 'account-quick');
  this.settingsBtn = ib('gear', '设置', () => this.settingsPanel());
  this.achBtn = ib('trophy', '成就', () => this.achPanel());
  this.hud = h('div', { class: 'hud off', inert: '' },
    h('div', { class: 'hud-tl' },
      (this.meBtn = h('button', { type: 'button', class: 'me', 'aria-label': '打开主菜单', 'aria-haspopup': 'dialog', title: '小镇菜单', onclick: click(() => this.openSidebarMenu(), 'tab') },
        this.avaEl, h('div', {}, h('b', {}, '暖暖', this.statusBadgeEl), this.rankEl),
        h('i', { class: 'me-menu', 'aria-hidden': 'true' }, svg('more')), (this.menuDotEl = h('em', { class: 'dot' })))),
      this.coinPill,
      (this.beautyBtn = h('button', { type: 'button', class: 'pill beauty', title: '家园美化度 · 查看家园共鸣',
        'aria-label': '家园共鸣', 'aria-haspopup': 'dialog', onclick: click(() => this.roomAlbum(), 'tab') }, svg('heart'), this.beautyEl)),
      this.fpsPill),
    (this.hudTr = h('div', { class: 'hud-tr' },
      this.clockEl,
      (this.decorBtn = ib('home', '装修', () => g.openDecor(), 'dock-item')),
      (this.wardrobeBtn = ib('hanger', '衣橱', () => g.openWardrobe('closet'), 'dock-item')),
      (this.backpackBtn = ib('bag', '背包', () => this.backpackPanel(), 'dock-item')),
      (this.camBtn = ib('eye', '视角', () => this.setCamMode(!g.town.camFree), 'dock-item')),
      (this.dockBtn = h('button', { class: 'ibtn dock-toggle', 'aria-label': '展开工具', 'aria-expanded': 'false', onclick: click(() => {
        const open = this.hudTr.classList.toggle('open');
        this.dockBtn.setAttribute('aria-expanded', String(open));
      }, 'tab') }, h('span', {}, svg('more')), h('span', {}, '工具'))))),
    (this.momoBtn = h('button', { class: 'momosw', 'aria-label': '大喵自动浇水开关', onclick: click(() => {
      S.settings.momoWater = S.settings.momoWater === false; save(); this.refreshMomo();
      this.toast(S.settings.momoWater ? '大喵：包在我身上！缺水的田我来浇' : '大喵去歇着了，田要自己浇啦');
    }, 'tab') }, svg('drop'), h('span', {}, '大喵浇水'), h('b', {}), h('i'))),
    (this.reapBtn = h('button', { class: 'reapbtn', 'aria-label': '一键采集', onclick: click(() => {
      const n = g.town.farm.harvestAll();
      if (n) { audio.sfx('fanfare'); this.toast(`一键采集：收了 ${n} 块地，5 秒后恢复原搭配`, { kind: 'live-reward' }); } else this.toast('现在还没有成熟的作物');
      this.refreshReap();
    }) }, svg('star'), h('span', {}, '一键采集'), h('b', {}))),
    (this.plantBtn = h('button', { class: 'reapbtn plantbtn', 'aria-label': '一键种植', onclick: click(() => {
      const empty = g.town.farm.emptyCount(), n = g.town.farm.plantAll();
      if (n) { audio.sfx('fanfare'); this.toast(`一键种植：种下 ${n} 块地，5 秒后恢复原搭配`, { kind: 'live-reward' }); } else if (!empty) this.toast('没有空着的田地');
      this.refreshPlant();
    }) }, svg('sprout'), h('span', {}, '一键种植'), h('b', {}))),
    (this.joy = h('div', { class: 'joy', 'aria-label': '移动轮盘' }, (this.joyKnob = h('i')))),
    this.quest, (this.reqList = h('div', { class: 'reqs' })), (this.questTab = h('button', { class: 'questtab', onclick: click(() => { this.setQuestOff(false); taskPanel(g); }, 'tab'), 'aria-label': '打开任务清单' }, svg('flag'), '任务', h('em', { class: 'dot' }))), this.hint, this.seedbar, this.prompt, this.bedBar, this.giantCarryBtn,
    (this.camBar = buildCameraBar(this, g)));
  this.camBtn.setAttribute('aria-pressed', 'false');
  this.backpackBtn.title = '随身背包 (B)';
  this.backpackBtn.append(h('em', { class: 'dot' }));
  this.mailBtn.append(h('i', { class: 'dot' }));
  // 点别处马上收；点里面的按钮等点击处理完再收（手指按得久也不会落空）
  const closeDock = () => { this.hudTr.classList.remove('open'); this.dockBtn.setAttribute('aria-expanded', 'false'); };
  window.addEventListener('pointerdown', (e) => {
    if (this.hudTr.classList.contains('open') && !e.target?.closest?.('.dock-toggle, .dock-item')) closeDock();
    if (this.seedbar?.classList.contains('open') && (!(e.target instanceof Node) || !this.seedbar.contains(e.target))) {
      this.seedbar.classList.remove('open');
    }
  }, true);
  window.addEventListener('click', (e) => { if (e.target?.closest?.('.dock-item')) setTimeout(closeDock, 0); }, true);
  let fpsTickAt = 0;
  app.hooks?.push(() => {
    if (!S.settings?.showFps) return;
    const now = performance.now();
    if (now - fpsTickAt < 50) return;
    fpsTickAt = now;
    this.updateFpsReadout();
  });
  window.addEventListener?.('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !this.modals && !this.game?.town?.decor?.active) {
      if (this.hudTr?.classList.contains('open')) {
        e.preventDefault();
        closeDock();
        this.dockBtn?.focus?.({ preventScroll: true });
        return;
      }
      if (this.seedbar?.classList.contains('open')) {
        e.preventDefault();
        this.seedbar.classList.remove('open');
        return;
      }
      if (this.bedBar?.classList.contains('on')) {
        e.preventDefault();
        this.bedBar.querySelector('[data-bed-action="down"]')?.click();
        return;
      }
      if (this._promptExpanded && this.prompt?.classList.contains('on')) {
        e.preventDefault();
        this._promptExpanded = false;
        if (this._lastPrompt) this.setPrompt(this._lastPrompt);
        this.promptMoreBtn?.focus?.({ preventScroll: true });
        return;
      }
      if (this.game?.town?.camFree && !this.game?.town?.photoOn) {
        e.preventDefault();
        this.setCamMode(false);
        return;
      }
    }
    if (e.code === 'F3' && !e.repeat && !e.defaultPrevented && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.target?.closest?.('input, textarea, select, button, a, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="button"]')) {
      e.preventDefault();
      S.settings.showFps = !S.settings.showFps;
      save();
      this.syncFpsVisibility();
      this.toast(S.settings.showFps ? '实时帧率显示已开启 (F3)' : '实时帧率显示已隐藏 (F3)', { life: 1800 });
    }
  });
  const navHorizBtns = (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [...e.currentTarget.querySelectorAll('button:not(.hide):not([disabled])')]; const idx = btns.indexOf(e.target?.closest?.('button')); if (idx < 0 || btns.length < 2) return; e.preventDefault(); audio.sfx('tab'); btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus({ preventScroll: true }); };
  // 装修界面
  this.decorList = dragScroll(h('div', { class: 'list', onkeydown: navHorizBtns }));
  this.floorList = dragScroll(h('div', { class: 'list hide', onkeydown: navHorizBtns }));
  this.wallList = dragScroll(h('div', { class: 'list hide wall-list', onkeydown: navHorizBtns }));
  this.wallButtons = [['wall','实墙','按住拖出整墙'],['door','门洞','拖到格线放下'],['move','移动墙段','拖动直墙或门洞'],['erase','拆除','点选墙段']].map(([id,label,note]) => h('button', {
    type:'button',class:'slot wall-tool','data-wall-tool':id,onclick:click(()=>g.town.decor.selectWall(id),'tab')
  },h('span',{class:'wall-swatch '+id},id==='erase'?'⌫':''),h('b',{},label),h('small',{},note)));
  this.wallList.append(...this.wallButtons);
  this.decorTabs = h('div', { class: 'dtabs', role: 'tablist', onkeydown: (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [...this.decorTabs.querySelectorAll('button:not(.hide):not([disabled])')]; const idx = btns.indexOf(document.activeElement); if (idx < 0 || btns.length < 2) return; e.preventDefault(); const next = btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]; next?.focus({ preventScroll: true }); next?.click(); } },
    h('button', { type: 'button', role: 'tab', 'aria-selected': 'true', class: 'on', onclick: click(() => this.setDecorTab('furn'), 'tab') }, '家具'),
    h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', onclick: click(() => this.setDecorTab('floor'), 'tab') }, '地面'),
    (this.wallTab=h('button',{type:'button',role:'tab','aria-selected':'false','data-decor-tab':'walls',onclick:click(()=>this.setDecorTab('walls'),'tab')},'隔断')));
  this.decorCategory = 'all';
  this.decorCategories = h('div', { class: 'decor-categories', 'aria-label': '家具分类', onkeydown: (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [...this.decorCategories.querySelectorAll('button:not(.hide):not([disabled])')]; const idx = btns.indexOf(document.activeElement); if (idx < 0 || btns.length < 2) return; e.preventDefault(); const next = btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]; next?.focus({ preventScroll: true }); next?.click(); } },
    ...DECOR_CATEGORIES.map(([id, label]) => h('button', {
      type: 'button', 'data-decor-category': id, 'aria-pressed': String(id === 'all'),
      onclick: click(() => { this.decorCategory = id; this.refreshDecor(); this.decorList.scrollLeft = 0; }, 'tab'),
    }, label)));
  this.decorCatSelect = h('select', { class: 'decor-pick decor-cat-select', 'aria-label': '家具分类筛选', onchange: () => {
    this.decorCategory = this.decorCatSelect.value; this.refreshDecor(); this.decorList.scrollLeft = 0;
  } }, ...DECOR_CATEGORIES.map(([id, label]) => h('option', { value: id }, label)));
  this.decorLevelSelect = h('select', { 'aria-label': '家具摆放高度', onchange: () => {
    this.game.town.decor.setBuildLevel(Number(this.decorLevelSelect.value)); this.refreshDecor();
  } }, ...Array.from({ length: MAX_BUILD_LEVEL + 1 }, (_, level) => h('option', { value: String(level) }, level > MAX_BUILD_FLOOR ? '屋顶' : `${level + 1}楼`)));
  this.decorLevelLabel = h('label', { class: 'decor-level' }, '摆放在 ', this.decorLevelSelect);
  this.decorOwnedOnly = false;
  this.decorOwnedBtn = h('button', { type: 'button', class: 'decor-owned-toggle decor-extra-filter', 'aria-pressed': 'false', onclick: click(() => {
    this.decorOwnedOnly = !this.decorOwnedOnly; this.refreshDecor(); this.decorList.scrollLeft = 0;
  }, 'tab') }, '仅看库存');
  installDecorSearch(this);
  // 套装和用途用下拉收起，不再多铺一排按钮
  this.decorSet = 'all';
  this.decorKind = 'all';
  this.decorSetSelect = h('select', { class: 'decor-pick decor-extra-filter', 'aria-label': '按套装筛选', onchange: () => { this.decorSet = this.decorSetSelect.value; this.refreshDecor(); this.decorList.scrollLeft = 0; } },
    h('option', { value: 'all' }, '全部套装'), ...FURNITURE_SETS.map((x) => h('option', { value: x.id }, x.name)));
  this.decorKindSelect = h('select', { class: 'decor-pick decor-extra-filter', 'aria-label': '按用途筛选', onchange: () => { this.decorKind = this.decorKindSelect.value; this.refreshDecor(); this.decorList.scrollLeft = 0; } },
    h('option', { value: 'all' }, '全部用途'), ...FURNITURE_KINDS.map((x) => h('option', { value: x.id }, x.name)));
  this.decorFilters = h('div', { class: 'decor-filterbar' }, this.decorCatSelect, this.decorCategories, this.decorSetSelect, this.decorKindSelect, this.decorOwnedBtn, this.decorSearchInput, this.decorLevelLabel);
  this.decorRepeat = h('button', { type: 'button', class: 'btn alt sm decor-extra-tool', 'aria-pressed': 'false', onclick: click(() => g.town.decor.setContinuous(!g.town.decor.continuous), 'tab') }, '连续放置：关');
  this.decorPickup = h('button', { type: 'button', class: 'btn alt sm decor-extra-tool', 'aria-pressed': 'false', onclick: click(() => g.town.decor.setPickupMode(!g.town.decor.pickupMode), 'tab') }, svg('hand'), '整理家具');
  this.decorUndo = h('button', { type: 'button', class: 'btn alt sm decor-primary-tool', 'aria-label': '撤销上一步', onclick: click(() => g.town.decor.undo(), 'tab') }, svg('reroll'), h('span', { class: 'tool-lbl' }, '撤销上一步'));
  this.decorPlans = h('button', { type: 'button', class: 'btn alt sm decor-extra-tool', onclick: click(() => decorPlansPanel(this, g.town.decor)) }, '布局方案');
  this.decorCamera = h('button', { type: 'button', class: 'btn alt sm decor-primary-tool', 'data-decor-camera': 'toggle', 'aria-label': '转换视角', 'aria-expanded': 'false', onclick: click(() => this.toggleDecorCameraPanel(), 'tab') }, svg('camera'), h('span', { class: 'tool-lbl' }, '转换视角'));
  this.decorRoofs = h('button', { type: 'button', class: 'btn alt sm decor-extra-tool hide', 'aria-pressed': 'false', 'data-build-roofs': '', onclick: click(() => { g.town.buildRoofsHidden = !g.town.buildRoofsHidden; g.town.updateBuildRoofView(); this.refreshDecor(); }, 'tab') }, '隐藏屋顶');
  this.decorMoreBtn = h('button', { type: 'button', class: 'btn alt sm decor-more-btn', 'data-decor-more': '1', 'aria-expanded': 'false', 'aria-label': '更多工具', title: '展开更多装修工具与筛选', onclick: click(() => {
    const open = !this.decorbar.classList.contains('more-open');
    this.decorbar.classList.toggle('more-open', open);
    this.decorMoreBtn.setAttribute('aria-expanded', String(open));
    this.decorMoreBtn.classList.toggle('on', open);
  }, 'tab') }, svg('more'), h('span', { class: 'tool-lbl' }, '更多'));
  const camControl = (mode, label, fn) => h('button', { type: 'button', class: 'btn alt sm', 'data-decor-camera': mode, onclick: click(() => fn(), 'tab') }, label);
  this.decorCameraPanel = h('div', { class: 'decor-camera-panel decor-camera hide', onkeydown: navHorizBtns },
    camControl('orbit', '旋转', () => g.town.decor.setCameraMode('orbit')),
    camControl('pan', '平移', () => g.town.decor.setCameraMode('pan')),
    camControl('left', '左转', () => g.town.decor.rotateView(-Math.PI / 2)),
    camControl('right', '右转', () => g.town.decor.rotateView(Math.PI / 2)),
    camControl('top', '俯视', () => g.town.decor.toggleTopView()),
    camControl('in', '拉近', () => g.town.decor.zoomBy(-4)),
    camControl('out', '拉远', () => g.town.decor.zoomBy(4)),
    camControl('reset', '回到全景', () => g.town.decor.resetView()),
    camControl('done', '完成视角', () => g.town.decor.setCameraMode('place')));
  this.decorbar = h('div', { class: 'decorbar' },
    h('div', { class: 'decor-controls card', onkeydown: navHorizBtns },
      this.decorRepeat, this.decorPickup, this.decorUndo, this.decorPlans, this.decorCamera, this.decorRoofs,
      h('button', { type: 'button', class: 'btn alt sm decor-primary-tool', 'aria-label': '旋转', title: '旋转家具（R）', onclick: click(() => g.town.decor.rotate(), 'tab') }, svg('rotate'), h('span', { class: 'tool-lbl' }, '旋转')),
      h('button', { type: 'button', class: 'btn alt sm decor-extra-tool', onclick: click(() => g.town.decor.selectFloor(null), 'tab') }, '取消选择'),
      h('button', { type: 'button', class: 'btn sm decor-primary-tool decor-done-quick', 'aria-label': '完成装修', title: '完成装修', onclick: click(() => g.town.decor.exit()) }, svg('check'), h('span', { class: 'tool-lbl' }, '完成')),
      this.decorMoreBtn),
    this.decorCameraPanel,
    h('div', { class: 'card decor-palette' }, this.decorTabs,
      h('div', { class: 'decor-catalog' }, this.decorFilters, this.decorList, this.floorList, this.wallList)));
  // 点选已摆好的家具后出现的操作条
  this.dfName = h('b', {});
  this.dfIcon = h('img', { alt: '' });
  this.dfSell = h('span', {});
  const df = (fn) => click(() => fn(g.town.decor), 'tab');
  this.decorFocus = h('div', { class: 'dfocus card', onkeydown: navHorizBtns },
    h('div', { class: 'who' }, this.dfIcon, this.dfName),
    h('button', { type: 'button', class: 'btn sm', onclick: df((d) => d.focusMove()) }, svg('hand'), '移动'),
    (this.dfRot = h('button', { type: 'button', class: 'btn alt sm', onclick: df((d) => d.focusRotate()) }, svg('rotate'), '旋转')),
    (this.dfSwatch = h('button', { type: 'button', class: 'btn alt sm hide', 'data-decor-swatch': '', onclick: df((d) => focusSwatch(d)) }, '换色')),
    (this.dfReplace=h('button', { type: 'button', class: 'btn alt sm hide', onclick: df(() => this.buildWallReplacePanel()) }, '换墙体')),
    (this.dfStore = h('button', { type: 'button', class: 'btn alt sm', onclick: df((d) => d.focusStore(false)) }, '收进仓库')),
    (this.dfSellAction = h('button', { type: 'button', class: 'btn gold sm decor-sell', onclick: df(placedSaleHandler(this)) },
      h('div', {}, LOCAL_PLAY ? '' : '卖掉 ', this.dfSell), h('small', {}, '不可撤销'))),
    h('button', { type: 'button', class: 'dfx', onclick: df((d) => d.setFocus(null)), 'aria-label': '取消' }, svg('close')));
  this.decorbar.prepend(this.decorFocus);
  this.decorTip = h('p', { class: 'dtip' });
  this.decorbar.prepend(this.decorTip);
  // 手机屏幕小，底栏会占掉大半个画面：收起后整条滑出屏幕，只留这个把手（选中家具时自动展开）
  this.decorToggle = h('button', { type: 'button', class: 'decor-toggle', 'aria-expanded': 'true', onclick: click(() => this.setDecorCollapsed(!this.decorbar.classList.contains('collapsed')), 'tab') },
    h('span', { class: 'collapse-chev', 'aria-hidden': 'true' }, '▾'), h('span', { class: 'lbl' }, '收起摆件'));
  this.decorbar.prepend(this.decorToggle);
  this.decorBeauty = h('b', { class: 'num' });
  this.decorRank = h('p', {});
  this.decorFill = h('i');
  this.decorItem = h('strong');
  this.decorNote = h('small');
  this.decorInfo = h('div', { class: 'decor-current', role: 'status', 'aria-atomic': 'true', hidden: true }, this.decorItem, this.decorNote);
  const account = (key, text) => h('div', { 'data-decor-amount': key }, h('small', {}, text), h('b', {}, '0'));
  this.decorBudget = LOCAL_PLAY ? h('div', { class: 'decor-budget is-free' }, '试玩 · 免费布置') :
    h('div', { class: 'decor-budget', role: 'group', 'aria-label': '装修预算（噗灵）' },
      account('balance', '余额'), account('pending', '完成扣款'), account('available', '可用'));
  this.decortop = h('div', { class: 'decortop card', onkeydown: navHorizBtns },
    h('div', { class: 'decor-summary' }, h('h4', {}, '家园装修'), this.decorRank, this.decorInfo),
    h('div', { class: 'beautybar' }, h('div', { class: 'bt' }, svg('heart'), this.decorBeauty), h('div', {}, this.decorFill)),
    this.decorBudget,
    h('button', { type: 'button', class: 'btn gold sm dup', onclick: click(() => showExpansion(this)) }, svg('up'), '升级房子 / 扩建'),
    h('button', { type: 'button', class: 'btn sm', 'data-decor-finish': '', onclick: click(() => g.town.decor.exit()) }, svg('check'), '完成'));
  // 任务方向指引：目标在屏幕外时贴边指路
  this.guideArrow = h('i', { html: SVG.up });
  this.guideText = h('span', {});
  // 分区切换后等下一帧重新定位，避免沿用上一张地图的坐标。
  this.walkToGuide = () => {
    const t = g.town;
    if (visitInProgress(g)) return;
    if (!t || this._guideTarget?.zone !== t.zone || t.noInput?.() || t.frozen || t.lock > 0 || t.decor?.active) return;
    // 任务栏在微任务中更新，箭头要等到下一帧。刚攒够钱时先确认目的地，避免继续走向打工点。
    this.updateGuide();
    const target = this._guideTarget;
    if (!target) return;
    const move = guideDestination(t, target);
    if (!move) return;
    move.guided = true;
    if (this._tempGuide?.source) move.guideMarker = this._tempGuide;
    if (this._tempGuide?.visitorId) move.visitorId = this._tempGuide.visitorId;
    t.moveTo = move;
    if (t.ring) { t.ring.position.set(t.moveTo.x, (t.pos?.y || 0) + 0.09, t.moveTo.z); t.ringT = 0; }
    audio.sfx('click');
  };
  this.guide = h('div', { class: 'guide hide', role: 'button', tabindex: '0', 'aria-label': '自动走到任务地点', 'data-guide-walk': '',
    onclick: this.walkToGuide, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.walkToGuide(); } } }, this.guideArrow, this.guideText);
  this.hud.append(this.guide);
  this.bubbles = [];
  this.bubbleLayer = h('div', { class: 'talkbs' });
  this.root.append(this.bubbleLayer);
  app.hooks.push((dt) => this.updateBubbles(dt));
  this.achBtn.append(h('em', { class: 'dot' }));
  this.root.append(this.hud, this.decorbar, this.decortop);
  const menuReg = (el, id, section, order) => this.registerMenuEntry({ el, id, section, order });
  menuReg(postOfficeEntry(this), 'post-office', 'daily', 12);
  menuReg(this.ranchBtn, 'ranch', 'daily', 50);
  menuReg(this.mailBtn, 'mail', 'daily', 20);
  menuReg(this.settingsBtn, 'settings', 'tools', 20);
  menuReg(this.helpBtn, 'help', 'tools', 30);
  menuReg(this.accountBtn, 'account', 'tools', 10);
  menuReg(this.achBtn, 'achievements', 'town', 70);
  this.buildSeeds();
  this.buildDecorList();
  this.decorList.append(this.decorEmpty);
  // Measure only when HUD content changes size; fixed offsets cannot follow
  // longer labels, large text, four nearby actions or a wrapped toolbar.
  const metrics = new Map(), watched = new WeakSet();
  const watch = (element) => {
    if (watched.has(element)) return;
    watched.add(element);
    resize?.observe(element);
  };
  const syncLayout = () => {
    for (const [selector, key, axis] of [
      ['.hud-tl', 'hud-left-height', 'height'], ['.hud-tr', 'hud-right-height', 'height'],
      ['.hud-tr', 'hud-right-width', 'width'], ['.quest:not(.hide), .questtab.on', 'hud-quest-height', 'height'],
      ['.prompt', 'hud-prompt-height', 'height'], ['.tray', 'hud-seed-height', 'height'],
      ['.momosw', 'hud-momo-width', 'width'], ['.momosw', 'hud-momo-height', 'height'],
      ['.shotbtn', 'hud-shot-width', 'width'], ['.shotbtn', 'hud-shot-height', 'height'],
    ]) {
      const element = this.hud.querySelector(selector);
      if (!element) continue;
      watch(element);
      const value = Math.ceil(element.getBoundingClientRect()[axis]);
      if (metrics.get(key) === value) continue;
      metrics.set(key, value); this.hud.style.setProperty('--' + key, value + 'px');
    }
    const tlRect = this.hud.querySelector('.hud-tl')?.getBoundingClientRect();
    const qEl = (!this.quest.classList.contains('hide') ? this.quest : null) || (this.questTab.classList.contains('on') ? this.questTab : null);
    const qRect = qEl?.getBoundingClientRect(), trRect = this.hudTr?.getBoundingClientRect();
    // 用实际按钮矩形预留箭头和标签的空间。提示出现时有 8px 的位移动画。
    const obstacles = [];
    watch(this.guide);
    let studio = null;
    const controls = this.hud.querySelectorAll('.hud-tl, .hud-tr, .quest:not(.hide), .questtab.on, .joy, .ig-chat-pill, .prompt, .shotbtn, .momosw, .reapbtn, .tray, .cambar, .bedbar, .decor-studio-btn');
    for (const el of controls) {
      watch(el);
      if (el.matches('.prompt:not(.on), .tray:not(.on), .cambar:not(.on), .bedbar:not(.on)')) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (el.matches('.decor-studio-btn')) studio = rect;
      obstacles.push({ left: rect.left - 71, right: rect.right + 71,
        top: rect.top - (el === this.prompt ? 54 : 44), bottom: rect.bottom + 44 });
    }
    this._guideSafe = {
      obstacles, studio, guideHalf: Math.ceil(this.guide.offsetWidth / 2),
      tlR: Math.ceil(Math.max(tlRect?.right || 0, qRect?.right || 0)),
      tlB: Math.ceil(Math.max(tlRect?.bottom || 0, qRect?.bottom || 0)),
      topR: Math.ceil(tlRect?.right || 0),
      topB: Math.ceil(tlRect?.bottom || 0),
      trL: trRect?.width ? Math.floor(trRect.left) : 0,
      trB: Math.ceil(trRect?.bottom || 0),
    };
  };
  // Updating a measured parent's variables inside ResizeObserver can resize a
  // child again in that same delivery cycle. Coalesce changes into the next
  // frame; no frame is scheduled when content sizes remain unchanged.
  let layoutQueued = false;
  const flushLayout = () => {
    if (!layoutQueued) return;
    layoutQueued = false;
    syncLayout();
  };
  const queueLayout = () => {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(() => {
      if (!layoutQueued) return;
      flushLayout();
      if (!this.guide.classList.contains('hide')) this.updateGuide();
    });
  };
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(queueLayout) : null;
  const children = new MutationObserver(queueLayout);
  children.observe(this.hud, { childList: true });
  for (const el of [this.prompt, this.quest, this.questTab, this.joy, this.camBar, this.seedbar, this.bedBar]) {
    if (el) children.observe(el, { attributes: true, attributeFilter: ['class'] });
  }
  this._queueHudLayout = queueLayout;
  window.addEventListener('resize', queueLayout, { passive: true });
  app.hooks.push(() => { flushLayout(); this.updateGuide(); });
  syncLayout();
}

export function showHUD(on) {
  this.hud.classList.toggle('off', !on);
  this.hud.inert = !on;
  // .hud.off 只是 opacity:0，按钮仍可持有焦点：进店玩法后按 Space/Enter 会被派发给
  // 残留焦点的头像键而弹出主菜单（世界键失效）。隐藏时释放 HUD 内的焦点，键还给世界。
  if (!on) {
    clearMorningBrief(this);
    this._promptExpanded = false;
    if (this.hud.contains?.(document.activeElement)) document.activeElement?.blur?.();
    if (this.hudTr?.classList.contains('open')) {
      this.hudTr.classList.remove('open');
      this.dockBtn?.setAttribute?.('aria-expanded', 'false');
    }
  }
  this.refreshDecorAccess();
}

export function refreshDecorAccess() {
  // 联机做客期间不装修：客人在别人家（visitMode），主人在迎客时布局变化会与客人视图脱节
  const allowed = !!this.game.town?.canDecorate && !visitInProgress(this.game);
  this.decorBtn.classList.toggle('hide', !allowed);
  this.decorBtn.disabled = !allowed;
}

export function refreshReqs() { this.reqList.replaceChildren(); this.refreshQuest(); }

export function setCamMode(on) {
  const hadCamFocus = !on && this.camBar?.contains?.(document.activeElement);
  this.game.town.camFree = on;
  this.camBtn.classList.toggle('on', on);
  this.camBtn.setAttribute('aria-pressed', String(!!on));
  setCameraTuning(this.camBar, false);
  this.camBar.classList.remove('dismissed');
  this.camBar.classList.toggle('on', on);
  this.camBar.classList.toggle('min', !!S.settings.camMin);
  this.camBar.querySelector('.camx')?.setAttribute?.('aria-expanded', String(!S.settings.camMin));
  // 小屏上交互提示会盖住视角提示条；进视角模式时先收起交互提示，别让按钮点不到
  this.prompt?.classList.remove('mute');
  if (!on) {
    if (hadCamFocus && this.camBtn && !this.camBtn.disabled) this.camBtn.focus({ preventScroll: true });
    this.toast('视角已固定');
  } else this.tutorial('camera', false, { valid: () => this.game.town.camFree });
}

export function showHint() {
  if(this.modals||this.title||document.hidden)return;
  if(S.settings.autoTutorials===false||S.settings.tutorialSeen?.moveHint)return;
  S.settings.tutorialSeen??={};S.settings.tutorialSeen.moveHint=1;save();
  this.hint.classList.remove('out');
  clearTimeout(this._hintHideTimer);
  this._hintHideTimer=setTimeout(() => this.hint.classList.add('out'), 9000);
}

function syncBackpackBadge(ui) {
  if (!ui?.backpackBtn) return;
  const hot = ui.hotCrop?.();
  const hasHot = !!(hot && (S.crops?.[hot] || 0) > 0);
  ui.backpackBtn.classList.toggle('has', hasHot);
}

export function refreshAll() {
  this.refreshAch();
  this.refreshReqs();
  this.coinsEl.textContent = LOCAL_PLAY ? '∞' : fmt(S.coins);
  this.shownCoins = S.coins;
  this.refreshBeauty();
  this.refreshSeeds();
  this.refreshDecor();
  this.refreshAvatar();
  this.refreshMomo();
  this.refreshReap();
  this.refreshPlant();
}

export function refreshReap() {
  syncBackpackBadge(this);
  const t = this.game.town;
  if (!this.reapBtn) return;
  const on = !!t && t.zone === 'home' && t.farm.harvestUnlocked();
  this.reapBtn.classList.toggle('on', on);
  const busy = !!t?.farm?.harvestLook;
  const dis = !on || busy;
  if (dis && document.activeElement === this.reapBtn) this.reapBtn.blur();
  this.reapBtn.disabled = dis;
  this.reapBtn.querySelector('span').textContent = busy ? '采集换装中' : '一键采集';
  this.reapBtn.title = busy ? '约 5 秒后自动恢复你的搭配' : '已集齐故乡的风：自动换装采集，5 秒后恢复搭配';
  this.reapBtn.setAttribute('aria-label', busy ? '采集换装中，5 秒后自动恢复搭配' : '一键采集');
  if (!on) return;
  const n = t.farm.ripeCount();
  this.reapBtn.classList.toggle('none', !n);
  this.reapBtn.querySelector('b').textContent = n || '';
}

export function refreshPlant() {
  const t = this.game.town;
  if (!this.plantBtn) return;
  const on = !!t && t.zone === 'home' && t.farm.plantUnlocked();
  this.plantBtn.classList.toggle('on', on);
  const busy = !!t?.farm?.plantLook;
  const dis = !on || busy;
  if (dis && document.activeElement === this.plantBtn) this.plantBtn.blur();
  this.plantBtn.disabled = dis;
  this.plantBtn.querySelector('span').textContent = busy ? '种植换装中' : '一键种植';
  this.plantBtn.title = busy ? '约 5 秒后自动恢复你的搭配' : '已集齐午后暖阳：自动换装把空田一次种下，5 秒后恢复搭配';
  this.plantBtn.setAttribute('aria-label', busy ? '种植换装中，5 秒后自动恢复搭配' : '一键种植');
  if (!on) return;
  const n = t.farm.emptyCount();
  this.plantBtn.classList.toggle('none', !n);
  this.plantBtn.querySelector('b').textContent = n || '';
}

export function refreshMomo() {
  const on = S.settings.momoWater !== false;
  this.momoBtn.classList.toggle('off', !on);
  this.momoBtn.setAttribute('aria-pressed', String(on));
  this.momoBtn.querySelector('b').textContent = on ? '开' : '关';
}

// 头像要搭一个完整角色再渲染（约 20ms）。开场先是标题画面，第一次放到浏览器空闲时（最迟 1.2 秒）；之后换装立即刷新
export function refreshAvatar() {
  const paint = () => { this.avaEl.src = avatarIcon(S.outfit, S.outfit.hair + S.outfit.acc); };
  if (this._avatarPainted) return paint();
  this._avatarPainted = true;
  if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(paint, { timeout: 1200 });
  else setTimeout(paint, 0);
}

export function setCoins(total, delta) {
  syncBackpackBadge(this);
  if (LOCAL_PLAY) { this.coinsEl.textContent = '∞'; this.shownCoins = total; this.refreshDecor(); return; }
  const from = this.shownCoins ?? total;
  this.coinTw && this.coinTw.stop();
  this.coinTw = tween({ dur: 0.6, update: (k) => { this.shownCoins = from + (total - from) * k; this.coinsEl.textContent = fmt(Math.round(this.shownCoins)); } });
  if (delta > 0) {
    this.coinPill.classList.remove('bump');
    void this.coinPill.offsetWidth;
    this.coinPill.classList.add('bump');
  }
  this.refreshDecor();
}

export function refreshBeauty() {
  const b = beauty();
  const r = beautyRank(b);
  const sets = activeRoomSets();
  const setNote = sets.length ? ` · 共鸣 ${sets.length} 套 +${sets.reduce((s, x) => s + x.bonus, 0)}` : '';
  this.beautyEl.textContent = fmt(b);
  this.beautyBtn.title = '家园美化度 ' + fmt(b) + setNote + ' · 查看家园共鸣';
  const pin=wornAchievement(S);
  this.rankEl.textContent = pin?.name || r.name;
  this.rankEl.title = pin ? '佩戴中 · '+pin.name+' · '+r.name : r.name;
  this.meBtn.classList.toggle('medaled',!!pin);
  this.decorBeauty.textContent = fmt(b);
  const nextRank = r.next ? `距${r.next.name}还差 ${fmt(r.next.min - b)}` : '已达最高评价';
  this.decorRank.textContent = r.next ? nextRank : r.name + ' · ' + nextRank;
  this.decorRank.title = r.name + ' · ' + nextRank + setNote;
  this.decorFill.style.width = (r.next ? clamp((b - r.min) / (r.next.min - r.min)) * 100 : 100) + '%';
}

export function setQuestOff(off) {
  const hadQuestFocus = off && this.quest?.contains?.(document.activeElement);
  S.settings.questOff = off;
  save();
  this.refreshQuest();
  if (!off) return this.toasts?.querySelector?.('.quest-collapsed-tip')?.remove();
  if (hadQuestFocus) this.questTab?.focus?.({ preventScroll: true });
  this.toast('任务栏已收起，点「任务」可以再打开', { kind: 'quest-collapsed-tip', dedupeKey: 'quest-collapsed' });
}

export function refreshQuest() {
  const list = listTasks(this.game), q = trackedTask(this.game, list), off = !!S.settings.questOff;
  // 查询和追踪闭包始终更新；只复用相同的最终呈现，不能缓存业务查询或 S。
  this.tracked = q;
  const ready = !!(q && q.ready), pending = list.some((t) => t.ready);
  setClass(this.quest, 'hide', off);
  setClass(this.quest, 'ready', ready);
  setClass(this.questTab, 'on', off);
  setClass(this.questTab, 'has', pending);
  const heading = q ? `${q.group}${q.tag ? ' · ' + q.tag : ''}` : '小镇日常';
  const progress = q ? q.progressLabel || (q.ready ? '完成' : `${fmt(q.cur)}/${fmt(q.need)}`) : '';
  const percent = q?.need ? Math.min(100, (q.cur / q.need) * 100) : ready ? 100 : 0;
  const width = q ? percent + '%' : '';
  const moreText = list.length > 1 ? ` · ${list.length} 项` : '';
  const waitSub = q?.funding?.hint || q?.waitSub || '';
  const signature = JSON.stringify([q?.key, heading, q?.text, waitSub, progress, q?.coins ? fmt(q.coins) : '', width, moreText]);
  const previous = this._questPresentation;
  if (previous?.state === S && previous.signature === signature && matchesContent(this.quest, previous.content)) return;
  const hadQxFocus = !off && this.quest.contains?.(document.activeElement) && document.activeElement !== this.quest;
  this.quest.replaceChildren();
  const qxBtn = h('button', { type: 'button', class: 'qx', onclick: (e) => { e.stopPropagation(); audio.init(); audio.sfx('tab'); this.setQuestOff(true); }, 'aria-label': '收起任务栏' }, svg('close'));
  this.quest.append(qxBtn);
  const more = h('span', { class: 'qmore' }, '小镇手账', moreText && h('span', {}, moreText), ' ›');
  if (!q) {
    this.quest.append(h('h6', {}, svg('flag'), '小镇日常'), h('p', {}, '手上没有任务。去订单板或者找居民聊聊吧！'), more);
    if (hadQxFocus) qxBtn.focus?.({ preventScroll: true });
    this._questPresentation = { state: S, signature, content: captureContent(this.quest) };
    return;
  }
  const fill = h('i');
  this.quest.append(
    h('h6', {}, svg('flag'), heading),
    h('p', {}, q.text),
    ...(waitSub ? [h('small', { class: 'quest-sub', 'data-quest-sub': '' }, waitSub)] : []),
    h('div', { class: 'bar' }, h('div', {}, fill), h('span', { class: 'num' }, progress), q.coins ? priceTag(q.coins) : null),
    more);
  if (hadQxFocus) qxBtn.focus?.({ preventScroll: true });
  const presentation = this._questPresentation = { state: S, signature, content: captureContent(this.quest) };
  requestAnimationFrame(() => {
    if (this._questPresentation !== presentation) return;
    const intact = matchesContent(this.quest, presentation.content);
    if (this.quest.contains(fill)) fill.style.width = width;
    // 外部改动不能被异步进度条写入错误地确认为已缓存的正常内容。
    if (intact) presentation.content = captureContent(this.quest);
    else this._questPresentation = null;
  });
}

function setArrival(ui, message, button = null) {
  const arrived = !!message;
  if (ui.guide.classList.contains('arrive') !== arrived) {
    ui.guide.classList.toggle('arrive', arrived);
    ui.guide.tabIndex = arrived ? -1 : 0;
    ui.guide.setAttribute('role', arrived ? 'status' : 'button');
    ui.guide.setAttribute('aria-label', arrived ? '抵达任务地点' : '自动走到任务地点');
  }
  if (ui._arriveBtn === button) return;
  ui._arriveBtn?.classList.remove('coach-target');
  button?.classList.add('coach-target');
  ui._arriveBtn = button;
}

function hideGuide(ui, button = null) {
  ui._guideTarget = null;
  ui.guide.classList.add('hide');
  setArrival(ui, null, button);
}

function overlapsControl(obstacles, x, y) {
  for (const r of obstacles) {
    if (x > r.left && x < r.right && y > r.top && y < r.bottom) return true;
  }
  return false;
}

// 沿被遮挡控件的外沿找最近落点，给角色留出说话空间。动画帧内只读缓存，不触发布局。
function clearGuidePoint(obstacles, x, y, maxX, maxY, hx, hy) {
  if (!obstacles?.length || !overlapsControl(obstacles, x, y)) return null;
  let best = null, cost = Infinity;
  const consider = (cx, cy) => {
    if (cx < 64 || cy < 55 || cx > maxX || cy > maxY || overlapsControl(obstacles, cx, cy)) return;
    const score = Math.hypot(cx - x, cy - y) + (Math.hypot(cx - hx, cy - hy) < 76 ? 300 : 0);
    if (score >= cost) return;
    cost = score;
    best = { x: cx, y: cy };
  };
  for (const r of obstacles) {
    consider(x, r.top);
    consider(x, r.bottom);
    consider(r.left, y);
    consider(r.right, y);
    consider(r.left, r.top);
    consider(r.right, r.top);
    consider(r.left, r.bottom);
    consider(r.right, r.bottom);
  }
  return best;
}

// 悬标和主角同处画面中央时，给头顶和脚下都留空间，尽量让箭头靠近实物。
function besideGuide(point, town, hx, hy, maxX, maxY, obstacles) {
  const feet = app.project(town.pos, town.camera);
  const height = Math.max(0, feet.y - hy);
  const dx = Math.max(94, 65 + height * .45);
  const above = Math.min(point.y - 50, hy - Math.max(78, 48 + height * .45));
  const below = Math.max(point.y + 50, hy + 81, feet.y + 48);
  const left = Math.min(point.x - 80, hx - dx);
  const right = Math.max(point.x + 80, hx + dx);
  const fit = (x, y) => {
    if (x < 64 || x > maxX || y < 55 || y > maxY || Math.hypot(x - point.x, y - point.y) > 128) return null;
    return obstacles && overlapsControl(obstacles, x, y) ? null : { x, y };
  };
  const north = point.y < hy, west = point.x < hx;
  return fit(point.x, north ? above : below) || fit(point.x, north ? below : above)
    || fit(west ? left : right, point.y) || fit(west ? right : left, point.y);
}

export function updateGuide() {
  const t = this.game.town;
  if (visitInProgress(this.game)) return hideGuide(this);
  if (this.tracked?.waitWatch && Date.now() - (this._waitRefreshAt || 0) > 8000) {
    this._waitRefreshAt = Date.now();
    this.refreshQuest();
  }
  const q = this.tracked;
  const activeView = Boolean(t && app.view === t && t.camMode === 'play' && !t.modal);
  const marker = this._tempGuide;
  if (marker && activeView) {
    const expired = marker.source && (marker.source !== S || marker.track !== S.settings.track);
    const atId = marker.npcId ? residentPromptId(marker.npcId) : marker.atId;
    const reached = (!atId || !t.moveTo) && t.zone === (marker.zone || 'town') &&
      Math.hypot(marker.x - t.pos.x, marker.z - t.pos.z) < (marker.radius ?? 3.2);
    if (reached && !expired && atId) t.arrivedAt = atId;
    if (expired || reached) this._tempGuide = null;
  }
  // 只停止由刚失效的路标发起的步行，保留玩家后来点选的新落点。
  if (t?.moveTo?.guideMarker && t.moveTo.guideMarker !== this._tempGuide) t.moveTo = null;
  const loc = activeView ? (this._tempGuide || (q && q.loc && !S.settings.questOff ? q.loc() : null)) : null;
  if (!loc) return hideGuide(this);
  const qz = loc.zone || 'town';
  const other = qz !== t.zone;
  const dr = other ? DOORS[t.zone]?.[qz] : null;
  if (other && !dr) return hideGuide(this);
  const tx = other ? dr.x : loc.x, tz = other ? dr.z : loc.z;
  const d = Math.hypot(tx - t.pos.x, tz - t.pos.z);
  const arrive = !other && loc.arrive && d < 5;
  // 门外三米还够不到交互。等真正出现门口的动作再把高亮从箭头交给该按钮。
  if (other && t.cur && Math.hypot(t.cur.x - tx, t.cur.z - tz) < .55 && this.promptBtn.dataset.promptId === t.cur.id) {
    return hideGuide(this, this.promptBtn);
  }
  const near = other ? .32 : loc.atId ? loc.radius : loc.npcId ? RESIDENT_GREETING_RADIUS : loc.manual ? (loc.reach || 0.65) + 0.3 : 3;
  if (!arrive && d < near) return hideGuide(this);
  const p = app.project({ x: tx, y: 1.5, z: tz }, t.camera);
  const hero = app.project({ x: t.pos.x, y: (t.pos.y || 0) + 1.45, z: t.pos.z }, t.camera);
  const m = 64, W = app.width, H = app.height;
  const hx = hero.behind ? W / 2 : hero.x, hy = hero.behind ? H * 0.5 : hero.y - 12;
  const maxX = Math.max(m, W - m), maxY = Math.max(m, H - m - 30), gs = this._guideSafe;
  const tlX = Math.min(maxX, (gs?.tlR > 20 ? gs.tlR : Math.min(W * 0.42, 296)) + 50);
  const tlY = Math.min(maxY, (gs?.tlB > 20 ? gs.tlB : Math.min(H * 0.52, 216)) + 34);
  const trX = gs?.trL > 20 ? gs.trL - 50 : W - Math.min(W * 0.38, 280) - 50;
  const trY = Math.min(maxY, (gs?.trB > 20 ? gs.trB : 72) + 36);
  const topSafeAt = (x) => {
    if (x < tlX) return tlY;
    if (x > trX) return trY;
    if (gs?.topR > 20 && x < gs.topR + 36) return Math.min(maxY, (gs.topB || 52) + 28);
    return 62;
  };
  const way = t.zone === 'build' ? '乘船回后院' : qz === 'build' && t.zone === 'home' ? '去码头乘船' : t.rooms[t.zone] ? '先出门' : qz !== 'town' && DOORS.town[qz] && !['house', 'home', 'build'].includes(qz) ? '去拜访' : t.zone === 'town' ? '先回家' : t.zone === 'home' ? '先回屋里' : qz === 'home' || qz === 'build' ? '走后门去后院' : '出门去小镇';
  // 到了目标附近，但任务要做的是一个操作（装修、升级）：别直接消失，原地告诉玩家下一步点哪里
  if (arrive) {
    this._guideTarget = null;
    this.guide.classList.remove('hide'); this.guide.classList.add('pin');
    const clearLeft = gs && (W/2 - gs.tlR) < Math.min(W*.4,190) ? gs.tlB : 0;
    const ay = Math.max(66,clearLeft+22,(gs?.trB || 0)+22,Math.min(H*.2,hy-80));
    const studio = gs?.studio, half = gs?.guideHalf || 0;
    let ax = W / 2;
    if (studio && ay + 22 > studio.top && ay - 22 < studio.bottom) {
      ax = Math.min(W - half - 10, Math.max(ax, studio.right + half + 10));
    }
    this.guide.style.transform = `translate(${ax}px, ${ay}px) translate(-50%, -50%)`;
    this.guideArrow.style.transform = 'rotate(0rad)';
    if (loc.arrive !== this._gt) this.guideText.textContent = this.guide.title = this._gt = loc.arrive;
    // 点亮对应入口，减少视线从提示跳到右上角时的查找。
    const btn = loc.arriveBtn ? this.hud.querySelector(`button[aria-label="${loc.arriveBtn}"]`) : null;
    setArrival(this, loc.arrive, btn);
    return;
  }
  setArrival(this, null);
  const target = this._guideTarget ??= {};
  target.x = tx;
  target.z = tz;
  target.zone = t.zone;
  target.atId = other ? null : loc.atId;
  target.npcId = other ? null : loc.npcId;
  target.manual = !other && loc.manual;
  target.reach = other ? null : loc.reach;

  const clampEdge = (dx0, dy0) => {
    const cx = W / 2, cy = H / 2;
    const dx = dx0 || 0, dy = dy0 || -1;
    const k = Math.min((W / 2 - m) / Math.abs(dx || 1), (H / 2 - m - 30) / Math.abs(dy || 1));
    let gx = cx + dx * k, gy = cy + dy * k;
    if (gx < tlX && gy < tlY) {
      if ((tlX - gx <= tlY - gy && tlX <= maxX) || tlY >= maxY) gx = tlX;
      else gy = tlY;
    }
    if (gx > trX && gy < trY && trX > tlX) {
      if (gx - trX <= trY - gy) gx = trX;
      else gy = trY;
    }
    return [gx, gy];
  };

  // 目标在顶部 HUD 带（0..110px）内也按「屏内」处理，放在 HUD 带下沿、目标正下方；若靠近主角/对白气泡（<76px）则改贴屏幕边
  const inScreen = !p.behind && p.x > 52 && p.x < W - 52 && p.y > -12 && p.y < H - 72;
  let gx = 0, gy = 0, rot = 0, asPin = false;
  if (inScreen) {
    gx = Math.max(m, Math.min(maxX, p.x));
    const safeTop = topSafeAt(gx);
    if (p.y - 46 >= safeTop) {
      gy = p.y - 46;
      rot = Math.PI;
    } else {
      gy = Math.min(maxY, Math.max(safeTop, p.y + 34));
      rot = Math.atan2(p.x - gx, -(p.y - gy));
    }
    asPin = Math.abs(gx - hx) > 108 || gy <= hy - 84 || gy >= hy + 140;
    if (!asPin) {
      const side = besideGuide(p, t, hx, hy, maxX, maxY, gs?.obstacles);
      if (side) {
        gx = side.x;
        gy = side.y;
        rot = Math.atan2(p.x - gx, gy - p.y);
        asPin = true;
      }
    }
  }
  if (!asPin) {
    let dx = p.x - W / 2, dy = p.y - H / 2;
    if (p.behind) { dx = -dx; dy = -dy; }
    [gx, gy] = clampEdge(dx, dy);
    if (Math.hypot(gx - hx, gy - hy) < 76) {
      gx = dx >= 0 ? Math.min(maxX, hx + 92) : Math.max(m, hx - 92);
    }
    // 背向镜头的投影在贴边前已翻转，箭头也应沿翻转后的方向。
    rot = p.behind ? Math.atan2(dx, -dy) : Math.atan2(p.x - gx, gy - p.y);
  }
  const free = clearGuidePoint(gs?.obstacles, gx, gy, maxX, maxY, hx, hy);
  if (free) {
    gx = free.x;
    gy = free.y;
    if (!p.behind) rot = Math.atan2(p.x - gx, -(p.y - gy));
  }
  this.guide.classList.toggle('pin', asPin && gy < p.y);
  this.guide.classList.remove('hide');
  this.guide.style.transform = `translate(${gx}px, ${gy}px) translate(-50%, -50%)`;
  this.guideArrow.style.transform = `rotate(${rot}rad)`;
  const txt = `${other ? way : loc.where} · ${Math.round(d)}m`;
  if (txt !== this._gt) {
    this._gt = this.guide.title = txt;
    this.guideText.textContent = txt;
  }
}

export function setClock(t, night) {
  const name = t < 0.1 ? '清晨' : t < 0.56 ? '白天' : t < 0.75 ? '黄昏' : t < 0.95 ? '夜晚' : '清晨';
  if (name !== this._clk) {
    this._clk = name;
    this.clockEl.lastChild.textContent = name;
    this.clockEl.classList.toggle('night', name === '夜晚');
  }
}

export function setPrompt(p) {
  if (p || this.prompt.classList.contains('on')) this._queueHudLayout?.();
  this.prompt.classList.toggle('on', !!p);
  this.prompt.setAttribute('aria-hidden', String(!p));
  if (!p) {
    this._lastPrompt = null;
    this._promptExpanded = false;
    if (this.prompt.contains?.(document.activeElement)) document.activeElement?.blur?.();
    this.prompt.classList.remove('multi', 'dis', 'folded', 'expanded');
    if (this.promptSub) {
      this.promptSub.classList.add('hide');
      this.promptSub.textContent = '';
      this.promptSub.removeAttribute('aria-label');
    }
    if (this.promptExtra) {
      this.promptExtra.classList.add('hide');
      this.promptExtra.replaceChildren();
    }
    if (this.promptMoreBtn) {
      this.promptMoreBtn.classList.add('hide');
      this.promptMoreBtn.hidden = true;
      this.promptMoreBtn.setAttribute('aria-expanded', 'false');
      this.promptMoreBtn.replaceChildren();
    }
    if (this.promptList) this.promptList.scrollTop = 0;
    delete this.promptBtn.dataset.promptId;
    delete this.promptBtn.dataset.promptAction;
    this.prompt.dataset.count = '0';
    return;
  }
  this._lastPrompt = p;
  const focusedExtraId = this.promptExtra?.contains?.(document.activeElement) ? document.activeElement?.dataset?.promptId : null;
  const hadMoreFocus = document.activeElement === this.promptMoreBtn;
  const items = Array.isArray(p.items) && p.items.length > 1 ? p.items : null;
  const entries = items || [p];
  if (entries.length <= 2) this._promptExpanded = false;
  const folded = entries.length > 2 && !this._promptExpanded;
  const hiddenCount = folded ? entries.length - 2 : 0;
  const rowHeight = this.promptBtn.offsetHeight + parseFloat(this.promptList ? getComputedStyle(this.promptList).rowGap || 0 : 0);
  const oldIndex = !folded && rowHeight ? Math.round((this.promptList?.scrollTop || 0) / rowHeight) : 0;
  const anchor = !folded ? this.promptList?.querySelectorAll('.prompt-btn:not(.prompt-more)')[oldIndex]?.dataset.promptId : null;
  const restoreIndex = anchor ? entries.findIndex(item => String(item.id || item.label) === anchor) : 0;
  this.prompt.dataset.count = String(entries.length);
  this.prompt.classList.toggle('dis', !!p.disabled);
  this.prompt.classList.toggle('multi', !!items);
  this.prompt.classList.toggle('folded', folded);
  this.prompt.classList.toggle('expanded', entries.length > 2 && this._promptExpanded);
  const primaryId = String(entries[0].id || p.label);
  this.promptBtn.disabled = !!p.disabled;
  this.promptBtn.dataset.promptId = primaryId;
  this.promptBtn.dataset.promptAction = primaryId;
  this.promptBtn.title = [p.label, p.sub].filter(Boolean).join(' · ');
  this.promptBtn.setAttribute('aria-label', this.promptBtn.title);
  this.promptBtn.replaceChildren(
    h('span', { class: 'kbd' }, 'E'),
    h('span', { class: 'prompt-txt' }, p.label, p.sub ? h('em', { class: 'prompt-tag' }, ` · ${p.sub}`) : null)
  );
  const showSub = !folded && entries.length > 3;
  this.promptSub.classList.toggle('hide', !showSub);
  if (showSub) {
    this.promptSub.textContent = `1–3 / ${entries.length}　向下滑动 ▾`;
    this.promptSub.setAttribute('aria-label', `当前显示第 1 至 3 项，共 ${entries.length} 项可交互目标，向下滑动查看更多`);
  } else {
    this.promptSub.textContent = '';
    this.promptSub.removeAttribute('aria-label');
  }
  if (this.promptExtra) {
    if (!items) {
      this.promptExtra.classList.add('hide');
      this.promptExtra.replaceChildren();
      if ((focusedExtraId || hadMoreFocus) && !this.promptBtn.disabled) this.promptBtn.focus?.({ preventScroll: true });
    } else {
      this.promptExtra.classList.remove('hide');
      this.promptExtra.replaceChildren(...items.slice(1).map((item, idx) => {
        const keyHint = ['F', '3', '4'][idx] || '›';
        const itemId = String(item.id || item.label);
        const itemHidden = folded && idx >= 1;
        const itemTitle = [item.label, item.sub].filter(Boolean).join(' · ');
        return h('button', {
          type: 'button',
          class: 'prompt-btn secondary' + (item.disabled ? ' dis' : '') + (itemHidden ? ' hide' : ''),
          hidden: itemHidden,
          disabled: !!item.disabled,
          'data-prompt-index': String(idx + 1),
          'data-prompt-id': itemId,
          'data-prompt-action': itemId,
          title: itemTitle,
          'aria-label': itemTitle,
          onclick: () => {
            if (item.disabled) return;
            audio.init();
            audio.sfx('click');
            if (typeof item.act === 'function') item.act();
            else this.game.town.interact(idx + 1);
          },
        },
        h('span', { class: 'kbd alt' }, keyHint),
        h('span', { class: 'prompt-txt' },
          item.label,
          item.sub ? h('em', { class: 'prompt-tag' }, ` · ${item.sub}`) : null
        ));
      }));
      if (focusedExtraId) {
        const nextBtn = [...this.promptExtra.querySelectorAll('.prompt-btn:not(.hide):not([disabled])')].find((b) => b.dataset.promptId === focusedExtraId) || (!this.promptBtn.disabled ? this.promptBtn : null);
        nextBtn?.focus?.({ preventScroll: true });
      }
    }
  }
  if (this.promptMoreBtn) {
    this.promptMoreBtn.classList.toggle('hide', !folded);
    this.promptMoreBtn.hidden = !folded;
    this.promptMoreBtn.setAttribute('aria-expanded', String(entries.length > 2 && !folded));
    if (folded) {
      const moreLabel = `更多交互（还有 ${hiddenCount} 项）`;
      this.promptMoreBtn.title = moreLabel;
      this.promptMoreBtn.setAttribute('aria-label', moreLabel);
      this.promptMoreBtn.replaceChildren(
        h('span', { class: 'kbd alt' }, `+${hiddenCount}`),
        h('span', { class: 'prompt-txt' }, '更多', h('em', { class: 'prompt-tag' }, ` · 还有 ${hiddenCount} 项`))
      );
      if (hadMoreFocus) this.promptMoreBtn.focus?.({ preventScroll: true });
    } else {
      this.promptMoreBtn.replaceChildren();
    }
  }
  if (this.promptList) {
    this.promptList.scrollTop = folded ? 0 : Math.max(0, restoreIndex) * (this.promptBtn.offsetHeight + parseFloat(getComputedStyle(this.promptList).rowGap || 0));
    this.refreshPromptScroll?.();
  }
}

export function updateFpsReadout() {
  if (!this.fpsPill) return;
  const on = !!S.settings?.showFps;
  this.fpsPill.classList.toggle('hide', !on);
  if (!on) return;
  const raw = app.fpsAvg;
  const cap = app.capNow || app.fpsCap || 60;
  const fps = Number.isFinite(raw) && raw > 0 ? Math.round(raw) : '—';
  let shown = '—';
  if (fps === '—') {
    this.fps_lerp = undefined;
  } else {
    this.fps_lerp = Number.isFinite(this.fps_lerp)
      ? (Math.abs(fps - this.fps_lerp) < 0.5 ? fps : lerp(this.fps_lerp, fps, 0.2))
      : fps;
    shown = Math.round(this.fps_lerp);
  }
  if (this._shownFps !== shown) {
    this._shownFps = shown;
    this.fpsNumEl.textContent = String(shown);
  }
  const state = fps === '—' ? 'unknown' : fps >= Math.min(50, cap * 0.85) ? 'good' : fps >= 30 ? 'warn' : 'low';
  if (this._fpsState !== state) {
    this._fpsState = state;
    this.fpsDotEl.className = 'fps-dot ' + state;
  }
}

export function syncFpsVisibility() {
  this.updateFpsReadout();
}

export function setBedMode(mode) {
  const on = !!mode;
  this.bedBar.classList.toggle('on', on);
  if (!on) { this.bedBar.replaceChildren(); return; }
  const sleepBtn = h('button', { type: 'button', class: 'btn gold', 'data-bed-action': 'sleep', onclick: click(() => mode.sleep?.(), 'tab') }, '睡到明早');
  const downBtn = h('button', { type: 'button', class: 'btn alt', 'data-bed-action': 'down', onclick: click(() => mode.down?.(), 'tab') }, '下床');
  this.bedBar.onkeydown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    audio.sfx('tab');
    (document.activeElement === sleepBtn ? downBtn : sleepBtn).focus({ preventScroll: true });
  };
  this.bedBar.replaceChildren(sleepBtn, downBtn);
  sleepBtn.focus?.({ preventScroll: true });
}

// 种子栏只在农田/果园出现，图标等它第一次显示时再渲染
export function buildSeeds() {
  this.seedSlots = CROPS.map((c, i) =>
    h('button', { type: 'button', class: 'slot', title: `${c.name}：${farmDuration(c.grow)}成熟，售价 ${c.sell}`, onclick: () => this.tapSeed(i) },
      h('span', { class: 'key' }, i + 1), h('span', { class: 'seed-badge hide' }), lazyIcon(() => seedIco(c.id)), h('b', {}, c.name), priceTag(c.seed)));
  this.treeSlots = FRUITS.map((f, i) =>
    h('button', { type: 'button', class: 'slot tslot', title: `${f.tree}：每轮 ${farmDuration(f.cycle)}结果，${f.name}售价 ${f.sell}`, onclick: () => this.tapSeed(i, true) },
      h('span', { class: 'key' }, i + 1), lazyIcon(() => cropIco(f.id)), h('b', {}, f.tree + '苗'), priceTag(f.price)));
  this.seedbar.onkeydown = (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [...this.seedbar.querySelectorAll('button.slot:not(.hide):not([disabled])')]; const idx = btns.indexOf(e.target?.closest?.('button.slot')); if (idx < 0 || btns.length < 2) return; e.preventDefault(); audio.sfx('tab'); btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus({ preventScroll: true }); };
  this.seedbar.append(h('span', { class: 'traylab' }, '换一种'), ...this.seedSlots, ...this.treeSlots);
}

export function tapSeed(i, tree) {
  const compact = window.matchMedia('(pointer: coarse), (max-height: 560px)').matches;
  if (compact && !this.seedbar.classList.contains('open')) { audio.sfx('tab'); this.seedbar.classList.add('open'); return; }
  if (tree) this.game.town.farm.pickSapling(i); else this.game.town.farm.pickSeed(i);
  this.seedbar.classList.remove('open');
}

export function refreshSeeds() {
  syncBackpackBadge(this);
  const hotId = typeof this.hotCrop === 'function' ? this.hotCrop() : null;
  this.seedSlots.forEach((el, i) => {
    const c = CROPS[i], n = S.seeds[c.id] || 0, isHot = c.id === hotId, sel = c.id === S.seed;
    el.classList.toggle('sel', sel);
    el.setAttribute('aria-pressed', String(sel));
    el.querySelector('.price').replaceWith(n > 0 ? h('span', { class: 'price' }, `免费 ×${n}`) : priceTag(c.seed));
    const badge = el.querySelector('.seed-badge');
    if (badge) {
      badge.classList.toggle('hide', !isHot);
      badge.textContent = isHot ? '🔥高价' : '';
    }
  });
  this.treeSlots.forEach((el, i) => {
    const sel = FRUITS[i].id === (S.sapling || 'apple');
    el.classList.toggle('sel', sel);
    el.setAttribute('aria-pressed', String(sel));
  });
}

export function refreshGiantCarry() {
  if (!this.giantCarryBtn) return;
  const hide = !this.game?.town?.farm?.carry;
  if (hide && document.activeElement === this.giantCarryBtn) this.giantCarryBtn.blur();
  this.giantCarryBtn.classList.toggle('hide', hide);
}
