// UI 单例与初始化接线。每个公开方法显式转发到具名职责模块，保留原 this、参数和返回值。
import { h, fmt, clamp } from '../core/util.js';
import { audio } from '../core/audio.js';
import { S, bus, stat } from '../core/state.js';
import { controls } from '../core/preferences.js';
import { coinIco } from '../core/icons.js';
import { stationProgress } from '../shared/town-journey.js';
import { TutorialManager } from './tutorials.js';
import { account } from '../core/account.js';
import { startMailMonitor } from '../core/mail-monitor.js';
import { bindLivePanels } from '../live/panels.js';
import * as hud from './hud.js';
import * as decorToolbar from './decor-toolbar.js';
import * as overlays from './overlays.js';
import * as activityPanels from './activity-panels.js';
import { giantCropPanel, visitRecycle } from './giant-crop-panel.js';
import * as accountPanels from './account-panels.js';
import { memberShopPanel } from './member-shop-panel.js';
import * as menus from './menus.js';
import * as sidebarMenu from './sidebar-menu.js';
import { backpackPanel } from './backpack-panel.js';
import { installPressFeedback } from './press-feedback.js';
export { SVG, svg } from './components/svg.js';
export { priceTag } from './components/price-tag.js';

class UI {
  init(game) {
    installPressFeedback();
    bindLivePanels(this);
    this.game = game;
    game.ui = this;
    this.root = document.getElementById('ui');
    this.irisEl = document.getElementById('iris');
    this.toasts = h('div', { class: 'toasts' });
    this.floats = h('div', { style: { position: 'absolute', inset: '0' } });
    this.buildHUD();
    this.touchControls = !!(window.NikkiNative || window.matchMedia?.('(pointer: coarse)').matches);
    this.applyControls();
    const reflowControls = () => this.applyControls();
    window.addEventListener('resize', reflowControls, { passive: true });
    window.addEventListener('orientationchange', reflowControls, { passive: true });
    window.visualViewport?.addEventListener('resize', reflowControls, { passive: true });
    window.screen?.orientation?.addEventListener?.('change', reflowControls, { passive: true });
    bus.on('reset', () => this.applyControls());
    this.root.append(this.floats, this.toasts);
    this.modals = 0;
    this.tutorials = new TutorialManager(this);
    bus.on('reset', () => this.cancelTutorials('reset'));
    globalThis.addEventListener?.('nuannuan:account', () => this.refreshAccountUi?.());
    this.mailMonitor?.stop();
    this.mailMonitor = startMailMonitor({
      account,
      onSummary: summary => this.refreshMailBadge(summary),
      onNotice: summary => this.mailNotice(summary),
      onReset: () => { this._mailNotice?.remove(); this._mailNotice = null; this.refreshMailBadge({}); },
      canNotify: () => this.canShowMailNotice(),
    });
    globalThis.addEventListener?.('nuannuan:sync', (event) => {
      this.refreshAccountUi?.();
      const detail = event.detail || {};
      if (detail.state === 'saved') this.toast('云存档已同步', { kind: 'cloud-saved', dedupeKey: 'cloud-saved', life: 1600 });
      if (detail.state === 'error') this.toast(`云同步失败：${detail.error?.message || '稍后会重试'}`, { kind: 'warn', life: 4200 });
      if (detail.state === 'conflict' && (detail.conflict || detail.local)) this.accountConflictPanel({ kind: 'conflict', cloud: detail.conflict, local: detail.local });
    });
    globalThis.addEventListener?.('nuannuan:entitlements', () => this.refreshAccountUi?.());

    bus.on('coins', (total, delta) => this.setCoins(total, delta));
    bus.on('poor', (need) => { audio.sfx('error'); this.toast(`噗灵不够，还差 ${fmt(need)}`, { kind: 'warn' }); });
    bus.on('prompt', (p) => this.setPrompt(p));
    bus.on('bedMode', (mode) => this.setBedMode(mode));
    bus.on('peek', () => { audio.sfx('error'); this.toast('这样做是不对的哦——好好玩游戏吧！', { kind: 'warn', life: 3800 }); stat('egg_peek'); });
    bus.on('ach', (a) => {
      if (!this.root.querySelector('.veil:not(.out) .honor')) {
        audio.sfx('quest');
        this.toast(`成就达成：${a.name}`, { kind:'ach', life:3500, achievementEntry:a.name });
      }
      this.refreshAch();
    });
    bus.on('townMedal', () => this.refreshBeauty());
    bus.on('note', (t) => this.toast(t, { kind: 'quest', life: 3600 }));
    bus.on('bubble', (b) => this.bubble(b));
    bus.on('zone', (z) => { this.seedbar.classList.toggle('on', z === 'farm' || z === 'orchard'); if (z) this.seedbar.classList.toggle('trees', z === 'orchard'); this.seedbar.classList.remove('open'); });
    bus.on('seed', () => this.refreshSeeds());
    bus.on('zoneChanged', (z) => { this.tutorials?.cancelView(this.game.town); this.momoBtn.classList.toggle('on', z === 'home'); this.refreshReap(); this.refreshPlant(); this.refreshDecor(); });
    // 存档写不进去时给一次明白的提示，别让玩家以为进度存上了（20 秒内只提示一次）
    let saveWarnedAt = 0;
    bus.on('saveFailed', () => {
      if (Date.now() - saveWarnedAt < 20000) return;
      saveWarnedAt = Date.now();
      this.toast('本机空间不够，进度还没写进去；清出空间后会自动再存一次', { kind: 'warn', life: 4600 });
    });
    // 移动轮盘：支持左/右固定与自由位置（左侧空白处按下即以按下点为中心，含点击防误触保护）
    {
      const joy = this.joy, knob = this.joyKnob;
      if (window.NikkiNative || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) joy.classList.add('on');
      window.addEventListener('touchstart', () => { this.touchControls = true; joy.classList.add('on'); this.applyControls(); }, { once: true, passive: true });
      let pid = null, freeStart = null;
      const PROTECT_PAD = 14, CLICK_DEAD_PX = 8;
      const inProtectedZone = (x, y, target) => {
        if (target?.closest?.('button, a, input, select, textarea, label, [role="button"], .hud-tl, .hud-tr, .quest, .questtab, .reqs, .ig-chat-pill, .ig-chat-drawer, .tray, .prompt, .cambar, .bedbar, .momosw, .reapbtn, .modal, .veil')) return true;
        const guards = this.hud.querySelectorAll('.hud-tl, .hud-tr, .quest:not(.hide), .questtab.on, .reqs, .ig-chat-pill, .tray.on, .prompt.on, .cambar.on, .bedbar.on, .momosw.on, .reapbtn.on');
        for (const el of guards) {
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          if (x >= r.left - PROTECT_PAD && x <= r.right + PROTECT_PAD && y >= r.top - PROTECT_PAD && y <= r.bottom + PROTECT_PAD) return true;
        }
        return false;
      };
      const set = (e) => {
        if (this.game.town.noInput()) { end(); return; }
        const r = joy.getBoundingClientRect(), R = Math.max(24, r.width / 2);
        const cx = freeStart ? freeStart.cx : (r.left + R), cy = freeStart ? freeStart.cy : (r.top + R);
        let dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R;
        const rawDist = freeStart ? Math.hypot(e.clientX - freeStart.rawX, e.clientY - freeStart.rawY) : R;
        if (freeStart && rawDist >= CLICK_DEAD_PX) {
          freeStart.dragged = true;
          this.game.town.joyConsumedPointer = e.pointerId;
        }
        const len = Math.hypot(dx, dy);
        if (len > 1) { dx /= len; dy /= len; }
        if (freeStart && !freeStart.dragged) {
          knob.style.transform = '';
          this.game.town.stick.x = 0; this.game.town.stick.y = 0;
          return;
        }
        knob.style.transform = `translate(${dx * R * 0.55}px, ${dy * R * 0.55}px)`;
        const st = this.game.town.stick, dead = len < 0.18;
        st.x = dead ? 0 : dx; st.y = dead ? 0 : -dy;
      };
      const end = (e) => {
        if (pid === null || (e && e.pointerId !== pid)) return;
        pid = null; freeStart = null; knob.style.transform = ''; joy.classList.remove('held', 'free-active');
        joy.style.left = ''; joy.style.top = ''; joy.style.right = ''; joy.style.bottom = '';
        const st = this.game.town.stick; st.x = 0; st.y = 0;
      };
      this.game.town.releaseStick = () => end();
      joy.addEventListener('pointerdown', (e) => {
        if (pid !== null || this.game.town.noInput()) return;
        pid = e.pointerId; freeStart = null; joy.classList.add('held');
        this.game.town.joyConsumedPointer = e.pointerId;
        audio.init(); set(e);
      });
      window.addEventListener('pointerdown', (e) => {
        if (pid !== null || (e.button !== undefined && e.button !== 0)) return;
        if (this.game.town.noInput() || this.game.town.decor?.active || this.hud.classList.contains('off') || joy.classList.contains('hidden')) return;
        const side = controls().moveSide;
        if (side === 'right' || e.target?.closest?.('.joy')) return;
        if (e.clientX > window.innerWidth * 0.5 || inProtectedZone(e.clientX, e.clientY, e.target)) return;
        const size = parseFloat(joy.style.width) || controls().joySize || 108, R = size / 2;
        const cx = clamp(e.clientX, R + 8, Math.max(R + 8, window.innerWidth * 0.5 - R - 4));
        const cy = clamp(e.clientY, R + 8, Math.max(R + 8, window.innerHeight - R - 8));
        pid = e.pointerId;
        freeStart = { cx, cy, rawX: e.clientX, rawY: e.clientY, dragged: false };
        if (side === 'free') this.game.town.joyConsumedPointer = e.pointerId;
        joy.classList.add('on', 'held', 'free-active');
        joy.style.left = `${cx - R}px`;
        joy.style.top = `${cy - R}px`;
        joy.style.right = 'auto';
        joy.style.bottom = 'auto';
        audio.init();
        set(e);
      }, true);
      joy.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('pointermove', (e) => { if (e.pointerId === pid) set(e); }, { passive: true });
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      bus.on('controlsChanged', end);
      const activePointers = new Set(), tapStarts = new Map();
      const releaseInputs = () => {
        end();
        activePointers.clear();
        tapStarts.clear();
      };
      window.addEventListener('blur', releaseInputs);
      window.addEventListener('pagehide', releaseInputs);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') releaseInputs(); });
      bus.on('decorMode', (on) => { joy.classList.toggle('hidden', !!on); end(); });
      // 多指触控桥接：按住移动摇杆（或任意第一指）时，第二指点击任何按钮仍可靠触发 click，且防重入。
      const TAP_SEL = 'button, [role="button"], a[href], .quest, .slot, .mcell, .mgen, .lanekey';
      // 这些控件自行处理按下、移动和释放。多指补点会把已取消的手势重新提交。
      const POINTER_CONTROLS = '.joy, .dye-movezone, .kr-stickzone, .photo-pad, .dye-pbtn, [data-kr-act], [data-fl-board]';
      const findTapTarget = (node) => {
        for (let el = node instanceof Element ? node : null; el && el !== this.root; el = el.parentElement) {
          if (el.matches?.(TAP_SEL) || typeof el.onclick === 'function') return el;
        }
        return null;
      };
      window.addEventListener('pointerdown', (e) => { activePointers.add(e.pointerId); }, true);
      const dropPointer = (e) => { activePointers.delete(e.pointerId); };
      window.addEventListener('pointerup', dropPointer, true);
      window.addEventListener('pointercancel', (e) => { activePointers.delete(e.pointerId); tapStarts.delete(e.pointerId); }, true);
      this.root.addEventListener('pointerdown', (e) => {
        if ((e.button !== undefined && e.button !== 0) || e.target?.closest?.(POINTER_CONTROLS)) return;
        const btn = findTapTarget(e.target);
        if (!btn || btn.disabled) return;
        tapStarts.set(e.pointerId, { btn, x: e.clientX, y: e.clientY, t: performance.now(), multi: pid !== null || activePointers.size > 1 });
      }, true);
      this.root.addEventListener('click', (e) => {
        const btn = findTapTarget(e.target);
        if (!btn) return;
        const now = performance.now();
        if (!e._fromSynthTap && btn._synthClickGuard && now < btn._synthClickGuard) {
          e.stopImmediatePropagation(); e.stopPropagation(); e.preventDefault();
          return;
        }
        btn._lastClickAt = now;
      }, true);
      this.root.addEventListener('pointerup', (e) => {
        const rec = tapStarts.get(e.pointerId);
        tapStarts.delete(e.pointerId);
        if (!rec) return;
        const multiNow = rec.multi || pid !== null || activePointers.size >= 1;
        if (!multiNow) return;
        const endBtn = findTapTarget(e.target) || findTapTarget(document.elementFromPoint?.(e.clientX, e.clientY));
        if (endBtn !== rec.btn || rec.btn.disabled || !this.root.contains(rec.btn)) return;
        if (Math.hypot(e.clientX - rec.x, e.clientY - rec.y) > 32 || performance.now() - rec.t > 900) return;
        const cx = e.clientX, cy = e.clientY;
        queueMicrotask(() => {
          if (rec.btn.disabled || !this.root.contains(rec.btn) || (rec.btn._lastClickAt && rec.btn._lastClickAt >= rec.t)) return;
          rec.btn._synthClickGuard = performance.now() + 360;
          const ev = new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy });
          ev._fromSynthTap = true;
          rec.btn.dispatchEvent(ev);
        });
      });
    }
    setInterval(() => { this.refreshReap(); this.refreshPlant(); }, 1000);
    for (const event of ['harvestLookChanged', 'plantLookChanged', 'collection', 'stateReplaced']) bus.on(event, () => { this.refreshReap(); this.refreshPlant(); this.syncFpsVisibility(); });
    bus.on('reset', () => this.syncFpsVisibility());
    // 任何一类任务有变化都重画任务栏；同一帧里的多次变化合并成一次
    let questQueued = false;
    const queueQuest = () => { if (questQueued) return; questQueued = true; queueMicrotask(() => { questQueued = false; this.refreshQuest(); }); };
    for (const ev of ['quest', 'req', 'residentActivity', 'liveDaily', 'canon', 'reset']) bus.on(ev, queueQuest);
    for (const ev of ['coins','zoneChanged','decorChanged']) bus.on(ev, () => {
      const key = this.tracked?.key;
      if (/^(guide|req:|room:|craft:)/.test(key) && !this.game.town?.decor?.active) queueQuest();
    });
    for (const ev of ['played', 'collection', 'liveProject']) bus.on(ev, () => {
      if (this.tracked?.key?.startsWith('craft:')) queueQuest();
    });
    bus.on('roomSetReady', set => {
      audio.sfx('success');
      this.toast('「' + set.name + '」共鸣 · 美化度 +' + set.bonus, { kind:'quest', life:3500 });
    });
    bus.on('questDone', q => {
      audio.sfx('quest');
      const { count, lights } = stationProgress(S);
      const progress = q.after ? '返场' : `点灯 ${count}/${lights.length}`;
      this.toast(`${progress} · ${q.lamp} +${q.reward}`, { kind: 'quest', icon: coinIco(), life: 3600 });
      this.quest.classList.remove('flash');
      void this.quest.offsetWidth;
      this.quest.classList.add('flash');
    });
    bus.on('float', (f) => this.float(f));
    bus.on('toast', (t, o) => this.toast(t, { kind: 'warn', dedupeKey: o?.dedupeKey }));
    bus.on('giantCrop', () => this.tutorial('giantCrops', false, { valid: () => !!this.game?.town?.farm?.hasGiant() }));
    bus.on('giantCarryChanged', () => this.refreshGiantCarry());
    bus.on('decorMode', (on) => this.setDecorMode(on));
    bus.on('decorSel', () => this.refreshDecor());
    bus.on('decorFocus', (rec) => this.setDecorFocus(rec));
    bus.on('decorChanged', () => { this.refreshDecor(); this.refreshBeauty(); });
    bus.on('decorHistoryChanged', () => this.refreshDecor());
    // 预览/相机不会提交经济变化；同一动作内的选择、历史或交易事件仍同步完整刷新。
    bus.on('decorPreview', () => this.refreshDecorPreview());
    bus.on('partitionPreview', () => this.refreshDecorPreview());
    bus.on('decorCamera', () => this.refreshDecorCamera());
    this.refreshAll();
    this.syncFpsVisibility();
  }

  // 游戏 HUD、任务指引、触屏控制显示与种子栏。由 UI 显式转发，this 始终是原来的 ui 单例。
  applyControls() { return hud.applyControls.apply(this, arguments); }
  buildHUD() { return hud.buildHUD.apply(this, arguments); }
  showHUD(on) { return hud.showHUD.apply(this, arguments); }
  refreshDecorAccess() { return hud.refreshDecorAccess.apply(this, arguments); }
  refreshReqs() { return hud.refreshReqs.apply(this, arguments); }
  setCamMode(on) { return hud.setCamMode.apply(this, arguments); }
  showHint() { return hud.showHint.apply(this, arguments); }
  refreshAll() { return hud.refreshAll.apply(this, arguments); }
  refreshReap() { return hud.refreshReap.apply(this, arguments); }
  refreshPlant() { return hud.refreshPlant.apply(this, arguments); }
  refreshMomo() { return hud.refreshMomo.apply(this, arguments); }
  refreshAvatar() { return hud.refreshAvatar.apply(this, arguments); }
  setCoins(total, delta) { return hud.setCoins.apply(this, arguments); }
  refreshBeauty() { return hud.refreshBeauty.apply(this, arguments); }
  setQuestOff(off) { return hud.setQuestOff.apply(this, arguments); }
  refreshQuest() { return hud.refreshQuest.apply(this, arguments); }
  updateGuide() { return hud.updateGuide.apply(this, arguments); }
  setClock(t, night) { return hud.setClock.apply(this, arguments); }
  setPrompt(p) { return hud.setPrompt.apply(this, arguments); }
  updateFpsReadout() { return hud.updateFpsReadout.apply(this, arguments); }
  syncFpsVisibility() { return hud.syncFpsVisibility.apply(this, arguments); }
  setBedMode(mode) { return hud.setBedMode.apply(this, arguments); }
  buildSeeds() { return hud.buildSeeds.apply(this, arguments); }
  tapSeed(i, tree) { return hud.tapSeed.apply(this, arguments); }
  refreshSeeds() { return hud.refreshSeeds.apply(this, arguments); }
  refreshGiantCarry() { return hud.refreshGiantCarry.apply(this, arguments); }

  // 装修工具栏与目录显示；装修规则仍由 game.town.decor 提供。
  buildDecorList() { return decorToolbar.buildDecorList.apply(this, arguments); }
  setDecorTab(tab) { return decorToolbar.setDecorTab.apply(this, arguments); }
  toggleDecorCameraPanel() { return decorToolbar.toggleDecorCameraPanel.apply(this, arguments); }
  buildWallReplacePanel() { return decorToolbar.buildWallReplacePanel.apply(this, arguments); }
  setDecorFocus(rec) { return decorToolbar.setDecorFocus.apply(this, arguments); }
  setDecorCollapsed(collapsed) { return decorToolbar.setDecorCollapsed.apply(this, arguments); }
  refreshDecor() { return decorToolbar.refreshDecor.apply(this, arguments); }
  refreshDecorPreview() { return decorToolbar.refreshDecorPreview.apply(this, arguments); }
  refreshDecorCamera() { return decorToolbar.refreshDecorCamera.apply(this, arguments); }
  setDecorMode(on) { return decorToolbar.setDecorMode.apply(this, arguments); }

  // 转场、气泡、提示与通用弹窗；保留原来的事件、计时器和关闭顺序。
  async iris(fn) { return overlays.iris.apply(this, arguments); }
  bubble(b) { return overlays.bubble.apply(this, arguments); }
  updateBubbles(dt) { return overlays.updateBubbles.apply(this, arguments); }
  float(options) { return overlays.float.apply(this, arguments); }
  toast(text, o = {}) { return overlays.toast.apply(this, arguments); }
  flyCoins(x, y, n = 6) { return overlays.flyCoins.apply(this, arguments); }
  confirm(title, text, okLabel = '确定') { return overlays.confirm.apply(this, arguments); }
  withBack(onBack, backLabel, fn) { return overlays.withBack.apply(this, arguments); }
  modal(content, o = {}) { return overlays.modal.apply(this, arguments); }

  // 居民委托、成就、商店、家园、结算和回收面板；不另建玩法状态。
  reqPanel(id) { return activityPanels.reqPanel.apply(this, arguments); }
  refreshAch() { return activityPanels.refreshAch.apply(this, arguments); }
  achPanel() { return activityPanels.achPanel.apply(this, arguments); }
  shopPanel(id) { return activityPanels.shopPanel.apply(this, arguments); }
  homePanel() { return activityPanels.homePanel.apply(this, arguments); }
  giantCropPanel(opts) { return giantCropPanel(this, opts); }
  resultPanel(r) { return activityPanels.resultPanel.apply(this, arguments); }
  hotCrop() { return activityPanels.hotCrop.apply(this, arguments); }
  visitRecycle(back, label) { return visitRecycle(this, back, label); }
  recyclePanel() { return activityPanels.recyclePanel.apply(this, arguments); }

  // 账号、云冲突与邮件面板；保留原会话归属检查和关闭清理。
  refreshAccountUi() { return accountPanels.refreshAccountUi.apply(this, arguments); }
  canShowMailNotice() { return accountPanels.canShowMailNotice.apply(this, arguments); }
  mailNotice(summary) { return accountPanels.mailNotice.apply(this, arguments); }
  async refreshMailBadge(summary) { return accountPanels.refreshMailBadge.apply(this, arguments); }
  accountSessionPanel(kind) { return accountPanels.accountSessionPanel.apply(this, arguments); }
  mailPanel() { return accountPanels.mailPanel.apply(this, arguments); }
  showMailPanel() { return accountPanels.showMailPanel.apply(this, arguments); }
  accountSummary(data) { return accountPanels.accountSummary.apply(this, arguments); }
  accountConflictPanel(result) { return accountPanels.accountConflictPanel.apply(this, arguments); }
  handleSyncResult(result) { return accountPanels.handleSyncResult.apply(this, arguments); }
  accountPanel() { return accountPanels.accountPanel.apply(this, arguments); }
  localPlayPanel() { return accountPanels.localPlayPanel.apply(this, arguments); }
  showAccountPanel(opts) { return accountPanels.showAccountPanel.apply(this, arguments); }
  memberShopPanel() { return memberShopPanel(this); }

  // 设置、帮助、教程入口与标题画面。
  settingsPanel() { return menus.settingsPanel.apply(this, arguments); }
  tutorial(id, force = false, options = {}) { return menus.tutorial.apply(this, arguments); }
  cancelTutorials(reason) { return menus.cancelTutorials.apply(this, arguments); }
  helpPanel() { return menus.helpPanel.apply(this, arguments); }
  showTitle() { return menus.showTitle.apply(this, arguments); }
  refreshTitle() { return menus.refreshTitle.apply(this, arguments); }
  hideTitle() { return menus.hideTitle.apply(this, arguments); }

  // 头像侧栏主菜单与背包面板。
  openSidebarMenu() { return sidebarMenu.openSidebarMenu.apply(this, arguments); }
  registerMenuEntry(entry) { return sidebarMenu.registerMenuEntry.apply(this, arguments); }
  setMenuBadge(on) { return sidebarMenu.setMenuBadge.apply(this, arguments); }
  backpackPanel() { return backpackPanel.apply(this, arguments); }
  refreshBackpackBadge() {
    const hot = this.hotCrop?.();
    const hasHot = !!(hot && (S.crops?.[hot] || 0) > 0);
    this.backpackBtn?.classList.toggle('has', hasHot);
  }

}

export const ui = new UI();
