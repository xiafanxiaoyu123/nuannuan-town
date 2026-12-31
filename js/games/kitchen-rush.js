// 奇妙料理屋 · 关卡模式（2026-10-29 重做）：两位厨师在格子厨房里亲手拿、切、煮、装、送、洗。
// 规则全部在 js/shared/kitchen-rush-core.js（Node QA 可直接跑），这里只负责画面、输入与 HUD。
// 每关的场景风格不只是换色：地面铺法、外圈环境（海面 / 雪地 / 夜市）、挡路的摆件格都跟着关卡走，
// 摆件模型与家园家具共用（js/models/kitchen-props.js）。无尽模式仍是 bakery.js 里的 BistroGame。
import { disposeSceneResources } from '../core/kit.js';
import { S, addCoins, stat, flushSave } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, fmt, wait } from '../core/util.js';
import { MiniGame } from './common.js';
import { KR_INGREDIENTS, KR_RECIPES, krLevel, KR_CAMP_LESSONS, krCampLesson } from '../shared/kitchen-rush-levels.js';
import { kitchenPickLabel, kitchenPickHelp } from '../shared/kitchen-rush-hints.js';
import { KR, krTile, createKitchen, stepKitchen, switchChef, reverseBelts, momoHelp, drainEvents, throwItem as coreThrowItem, krTrialStatus, krCampStatus } from '../shared/kitchen-rush-core.js';
import { askKitchenStep, createKitchenService, renderKitchenTickets } from './kitchen-rush-service.js';
import { placeKitchenModifier } from './kitchen-rush-guide.js';
import { kitchenPractice, kitchenReview, kitchenSecret } from '../shared/kitchen-rush-service.js';
import { KR_PARTNER_KITCHEN, KitchenPartnerTickets, krRoomJobs } from '../shared/kitchen-rush-room.js';
import { receiveKitchenRoom, sendKitchenDish, assistKitchenPatience, finishKitchenPartner, syncKitchenClock } from './kitchen-rush-room.js';
import { createKitchenPads, syncKitchenPads, clearKitchenInputs, kitchenInputs } from './kitchen-rush-controls.js';
import { ui } from '../ui/ui.js';
import { svg } from '../ui/components/svg.js';
import { buzz } from '../ui/press-feedback.js';
import {
  Z0, P_COLORS, KR_ENV, wx, wz,
  buildKitchenScene, buildKitchenSurround, kitchenFloorColor, buildKitchenTiles, createBeltTexture,
  syncKitchenGuideBeacon, updateKitchenDynamicCamera,
  setKitchenItem, setKitchenStacks, setKitchenBar, setKitchenPotBadge, setKitchenFlame, syncKitchenScene,
} from './kitchen-rush-scene.js';
import { itemMesh, sigOf } from '../models/kitchen-rush-items.js';


const icEl = (name) => { const el = svg(name, 'i-svg'); el?.setAttribute('aria-hidden', 'true'); return el; };

export class KitchenRushGame extends MiniGame {
  constructor(game, netRoom = null) {
    super(game, 'bistro', { duration: 150, stars: [60, 120, 180], fov: 39 });
    this.refAspect = 1.78;
    const po = game.playOpts || {};
    this.net = netRoom || po.net || null;
    if (this.net) { this.coop = this.localLevel = this.endless = false; this.mode = 'level'; }
    if (this.net?.role === 'guest') {
      this.partnerTickets = new KitchenPartnerTickets();
      this.lockedTools = new Set(['candy']);
      this.stage = 1;
    }
    this.isCamp = !this.net && (po.mode === 'camp' || Number.isFinite(po.camp));
    if (this.isCamp || this.net) this.shiftTheme = null;
    if (this.isCamp && !this.net && po.coop !== true && this.coop) this.coop = false;
    this.campId = this.isCamp ? Math.max(1, Math.min(KR_CAMP_LESSONS.length, po.camp | 0 || 1)) : 0;
    if (this.isCamp || this.partnerTickets) this.modifier = null;
    const from = po.practiceFrom;
    if (this.isCamp && Number.isInteger(from?.stage) && from.stage > 0 &&
        from.stage <= (S.shops.bistro.stage || 0) + 1 && krLevel(from.stage).n === from.stage) {
      this.practiceFrom = { stage: from.stage, variant: from.variant };
    }
    this.level = this.partnerTickets ? KR_PARTNER_KITCHEN : this.isCamp ? krCampLesson(this.campId) : krLevel(this.stage);
    this.duration = this.time = this.level.duration;
    this.starAt = [...this.level.stars];
    this.k = createKitchen(this.level, {
      camp: this.campId || undefined, coop: this.coop, partnerNet: !!this.net, tableSize: this.shiftTheme?.target,
      roomRole: this.net ? this.isNetHost() ? 'host' : 'guest' : null,
      candyStock: this.partnerTickets ? 0 : undefined,
      modifier: this.isCamp ? undefined : this.modifier?.id, seed: (Date.now() >>> 0) ^ ((this.campId || this.stage) * 7919),
    });
    this.k.aiPartnerActive = !this.coop && !this.net;
    if (this.isCamp && this.campId === 5) this.momoEnergy = 100;
    this.env = KR_ENV[this.level.n] || KR_ENV[1];
    this.keys = {};
    this.press = { p1Pick: false, p1Dash: false, p2Pick: false, p2Dash: false };
    this.itemViews = new Map();   // 格子序号 / 'hand0' / 'hand1' → { sig, mesh }
    this.bars = new Map();
    this.potBadges = new Map();
    this.flames = new Map();
    this.halfX = [0, 0];
    this.camFocus = { x: 0, z: -1.75, fov: 39, shake: 0 };
    this.stationedSet = new Set();
    if (this.net) {
      this._netDoneIds = []; this._netSeq = 0; this._netPacks = 0; this._netBonus = 0; this._netRevision = -1;
      if (this.partnerTickets) this.k.active = 1;
    }
    this.build();
    this.mount();
    if (this.net) {
      this.coopEl?.remove?.();
      this.net.setHandler?.((e) => this.onNet(e));
      if (this.isNetHost()) this.publishNet();
    }
  }
  onEnter() {
    ui.floats?.replaceChildren?.();
    this.momo?.setCloak?.(S.momoCloak);
    audio.startMusic('bakery');
  }

  // ---------- 场景 ----------
  build() { buildKitchenScene(this); }
  buildSurround(sc, env, ST) { buildKitchenSurround(this, sc, env, ST); }
  floorColor(t) { return kitchenFloorColor(this, t); }
  buildTiles() { buildKitchenTiles(this); }
  makeBeltTexture() { return createBeltTexture(); }

  // ---------- HUD 与输入 ----------
  mount() {
    this.orderBar = h('div', { class: 'kr-orders', 'data-kr-orders': '1', role: 'group', 'aria-label': this.isCamp ? '练习菜谱' : '菜票夹，点选优先制作的订单' });
    this.ticketEls = new Map();
    this.handEls = [0, 1].map((i) => h('span', { class: 'kr-hand', style: { '--c': P_COLORS[i] } }));
    this.throwPillBtn = h('button', { type: 'button', class: 'kr-action-pill', 'data-kr-throw': '1', onclick: (e) => { e.stopPropagation(); this.throwItem('p1'); } }, icEl('up'), h('span', {}, '抛投 (R)'));
    this.candyPillBtn = h('button', {
      type: 'button', class: 'kr-action-pill kr-candy-pill', 'data-kr-candy': '1',
      title: this.partnerTickets
        ? '请主厨送糖。点票决定你做哪道菜，送糖按主厨选票，主厨未选时先照顾最着急的客人。'
        : '点菜票选客人，再按「送糖」或 C。未选票时先照顾最着急的客人。耐心 +40%，其余客人 +15%，小费 +10。',
      onclick: (e) => { e.stopPropagation(); this.givePatienceCandy(); },
    }, icEl('candy'), h('span', {}, `迎宾糖果 ×${this.k?.candyStock ?? 3} (C)`));
    this.extinguishBadgeBtn = h('button', { type: 'button', class: 'kr-action-pill kr-extinguish-pill', 'data-kr-extinguish': '1', onclick: (e) => { e.stopPropagation(); this.extinguishHazard('p1'); } }, icEl('flame'), h('span', {}, '灭火抢险'));
    this.keyHint = h('span', { class: 'kr-keys' });
    this.bar = h('div', { class: 'kr-bar' }, ...this.handEls, this.throwPillBtn, this.candyPillBtn, this.extinguishBadgeBtn, this.keyHint);
    this.gadgets = h('div', { class: 'kr-gadgets', role: 'group', 'aria-label': '厨房设备' });
    createKitchenService(this);
    if (this.isCamp) {
      this.campStepEls = (this.level.steps || []).map((text, idx) => h('div', { class: 'kr-camp-step', 'data-camp-step': String(idx + 1) },
        h('i', { class: 'kr-camp-ic' }, String(idx + 1)), h('span', {}, text)));
      this.campHudEl = h('div', { class: 'kr-camp-hud', 'data-kr-camp': String(this.campId) },
        h('div', { class: 'kr-camp-hd' },
          h('span', { class: 'kr-camp-badge' }, icEl('chef'), `主厨训练营 · 第 ${this.campId}/${KR_CAMP_LESSONS.length} 课`),
          h('strong', { class: 'kr-camp-title' }, this.level.name),
          h('div', { class: 'kr-camp-nav', onkeydown: (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')], idx = btns.indexOf(e.target?.closest?.('button')); if (idx < 0 || btns.length < 2) return; e.preventDefault(); btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx('tab'); } },
            this.campId > 1 && h('button', { type: 'button', class: 'kr-camp-btn', 'data-camp-nav': 'prev', onclick: () => { audio.sfx('click'); this.switchToOpts(this.campOptions(this.campId - 1)); } }, '‹ 上一课'),
            this.campId < KR_CAMP_LESSONS.length && h('button', { type: 'button', class: 'kr-camp-btn', 'data-camp-nav': 'next', onclick: () => { audio.sfx('click'); this.switchToOpts(this.campOptions(this.campId + 1)); } }, '下一课 ›'),
            h('button', { type: 'button', class: 'kr-camp-btn primary', 'data-camp-nav': 'stage1', onclick: () => { audio.sfx('click'); this.switchToOpts(this.challengeOptions()); } }, icEl('flame'), this.challengeLabel()))),
        h('div', { class: 'kr-camp-steps' }, ...this.campStepEls));
    }
    createKitchenPads(this);
    this.mountHUD([this.orderBar, this.bar, this.gadgets, this.tipEl, this.campHudEl, this.touchPad].filter(Boolean));
    this.hudEl.classList.add('kr-hud');
    placeKitchenModifier(this);
    if (this.isCamp) this.hudEl.classList.add('kr-camp-mode');
    const nameEl = this.hudEl.querySelector('.gtop .name');
    if (nameEl) nameEl.textContent = this.partnerTickets ? '联机 · 副厨工作台' : this.isCamp
      ? `${this.shop.name} · 训练营第 ${this.campId} 课 · ${this.level.name}`
      : `${this.shiftTheme?.name || this.shop.name} · 第 ${this.stage} 关 · ${this.level.name}`;
    this.setTouchMode(!!(window.NikkiNative || matchMedia?.('(pointer: coarse)')?.matches));
    if (typeof ResizeObserver === 'function') {
      const bounds = new ResizeObserver(() => { if (!this.dead) this.fitCamera(); });
      bounds.observe(this.tipEl);
      bounds.observe(this.orderBar);
      this.abort.signal.addEventListener('abort', () => bounds.disconnect(), { once: true });
    }
    this.on(window, 'resize', () => this.fitCamera?.(), { whilePaused: true });
    this.on(window, 'pointerdown', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') this.setTouchMode(true); }, { whilePaused: true, capture: true });
    this.on(window, 'touchstart', () => this.setTouchMode(true), { whilePaused: true, passive: true, capture: true });

    const P2 = /^(Arrow(Up|Down|Left|Right)|Enter|NumpadEnter|ShiftRight|Period|Slash)$/;
    this.on(this.hudEl, 'click', (e) => {
      if (e.detail > 0) e.target?.closest?.('button')?.blur();
    }, { capture: true });
    this.on(window, 'keydown', (e) => {
      if (e.isComposing || ui.modals > 0 || e.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer]')) {
        this.clearInput();
        return;
      }
      if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && e.target?.closest?.('.kr-camp-hud button, .kr-service button, button.kr-ticket, .kr-action-pill, .gtop button, .gquit, .gmomo-skill, [role="button"]')) return;
      if (/^(Arrow|Space|Tab|Enter|NumpadEnter)/.test(e.code) && e.target !== this.coinPillEl) e.preventDefault();
      this.keys[e.code] = true;
      if (e.repeat || !this.playing) return;
      if (e.code === 'KeyM' && !e.altKey && !e.ctrlKey && !e.metaKey && this.localLevel) {
        this.service.heading.click();
        return;
      }
      if (e.code === 'Space') this.press.p1Pick = true;
      else if (e.code === 'ShiftLeft') this.press.p1Dash = true;
      else if (e.code === 'KeyR') this.press.p1Throw = true;
      else if (e.code === 'KeyB') reverseBelts(this.k);
      else if (e.code === 'KeyJ') askKitchenStep(this, 0);
      else if (e.code === 'KeyK') askKitchenStep(this, 1);
      else if (e.code === 'KeyC' && !this.toolLocked('candy')) this.givePatienceCandy();
      else if (e.code === 'KeyQ') {
        if (this.coop) this.press.p1Throw = true;
        else this.doSwitch();
      } else if (e.code === 'Tab') this.doSwitch();
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') this.press[this.coop ? 'p2Pick' : 'p1Pick'] = true;
      else if (e.code === 'Period') this.press[this.coop ? 'p2Dash' : 'p1Dash'] = true;
      else if (e.code === 'KeyU' || e.code === 'Comma') this.press[this.coop ? 'p2Throw' : 'p1Throw'] = true;
      if (this.coop) { this.duo.actor = P2.test(e.code) ? 'p2' : 'p1'; this.duo.actorAt = this.elapsed; }
    });
    this.on(window, 'keyup', (e) => { this.keys[e.code] = false; }, { whilePaused: true });
    this.on(window, 'blur', () => this.clearInput(), { whilePaused: true });
    this.syncKeyHint();
    this.syncHudPills?.();
    this.fitCamera?.();
  }
  onResize() { this.fitCamera?.(); }
  setTouchMode(on) {
    if (this.touchMode === !!on) return;
    this.touchMode = !!on;
    this.hudEl?.classList.toggle('kr-touch', this.touchMode);
    this.syncKeyHint();
    this.fitCamera?.();
  }
  applyStageTools() {
    super.applyStageTools();
    this.syncKeyHint();
  }
  syncKeyHint() {
    const maySwap = !this.coop && (!this.net || this.isNetHost());
    this.swapBtn.hidden = !maySwap;
    this.pads[1].wrap.hidden = !this.coop;
    this.hudEl.classList.toggle('kr-dual', !!this.coop);
    const candy = this.toolLocked('candy') ? '' : this.partnerTickets ? ' · C请主厨送糖' : ' · C送糖';
    const belt = this.level.mech.includes('belt') ? ' · B传送带换向' : '';
    const steps = this.isCamp ? '' : this.coop ? ' · J/K跟做' : ' · J跟做';
    this.keyHint.textContent = this.touchMode ? '' : this.coop
      ? `1P WASD·空格拿·E切·R抛·Shift冲 ｜ 2P 方向键·回车拿·右Shift切·,抛·.冲${steps}${belt}`
      : `WASD移动 · 空格拿放 · E切洗 · R抛投${candy} · Shift冲刺${maySwap ? ' · Q换人' : ''}${steps}${belt}`;
  }
  clearInput() { clearKitchenInputs(this); }
  onPause() { this.clearInput(); }
  update(dt, time) {
    // MiniGame.update 会在 paused 时提前返回，因此 modal 自动暂停/恢复必须在子类入口处理；
    // 不能只放在 tick，否则关闭好友/系统弹窗后局面会一直停住。
    if (ui.modals > 0) {
      if (this.playing) { this._modalPaused = true; this.pause(); }
      return;
    }
    if (this._modalPaused && this.paused && this.state === 'play') {
      this._modalPaused = false;
      this.resume(true);
    }
    if (this._campFinishPending && this.tryCampFinish()) return;
    super.update(dt, time);
  }
  doSwitch() {
    if (this.coop || !this.playing || (this.net && !this.isNetHost())) return;
    this.clearInput();
    this.stationedSet.add(this.k.active);
    switchChef(this.k);
    this.stationedSet.delete(this.k.active);
    audio.sfx('tab');
  }
  throwItem(whoKey = 'p1') {
    if (!this.k || !this.playing || ui.modals > 0) return false;
    const before = this.k.chefs.map((c) => c.hold);
    const previous = this.k.events.length;
    const result = KR.throwIngredient(this.k, whoKey) || coreThrowItem(this.k, whoKey);
    if (!result && this.k.events.length === previous) {
      const i = whoKey === 'p2' || whoKey === 1 ? 1 : this.coop ? 0 : this.k.active;
      this.blockedAction({ reason:this.k.chefs[i].stun > 0 ? 'stun' : 'throw', i });
    }
    this.handleEvents(drainEvents(this.k), before);
    return result;
  }
  extinguishHazard(whoKey = 'p1') {
    if (!this.k || !this.playing || ui.modals > 0) return false;
    const before = this.k.chefs.map((c) => c.hold);
    const res = KR.extinguishFire(this.k, whoKey);
    if (res) {
      this.handleEvents(drainEvents(this.k), before);
      if (this.extinguishBadgeBtn) this.extinguishBadgeBtn.classList.remove('urgent');
    }
    return res;
  }
  givePatienceCandy(orderId = this.k?.focusOrderId ?? null) {
    if (!this.k || !this.playing || this.toolLocked('candy')) return false;
    if (this.partnerTickets) return assistKitchenPatience(this);
    const before = this.k.chefs.map((c) => c.hold);
    const res = KR.givePatienceCandy(this.k, orderId);
    if (!res?.ok) {
      audio.sfx('error');
      const msg = res?.reason === 'empty' ? '🍬 迎宾糖果已派完（每送出2单或厨余再生自动补糖+1）'
        : res?.reason === 'cooldown' ? `🍬 糖果派发冷却中（${Math.ceil(this.k.candyCd || 1)}s）`
        : '🍬 当前没有等候的客人';
      this.toastOnce(`candy-${res?.reason || 'idle'}`, msg, 0.8);
      return false;
    }
    this.handleEvents(drainEvents(this.k), before);
    this.renderOrders();
    if (this.isNetHost()) this.publishNet();
    return res;
  }
  isNetHost() { return !!(this.net && (this.net.role === 'host' || this.net.isHost)); }
  netJobs() { return krRoomJobs(this.k); }
  netHostState(over = false) {
    const phase = over || this.state === 'over' ? 'over' : this.state === 'play' ? 'play' : 'lobby';
    const canShare = phase === 'play' && !this.toolLocked('candy');
    return {
      phase,
      time: Math.max(0, Math.min(600, Number(this.time) || 0)),
      candyUnlocked: !this.toolLocked('candy'),
      ribbon: canShare ? Math.max(0, Math.min(9, Math.round(this.k?.candyStock ?? 0))) : 0,
      shearsCd: canShare ? Math.max(0, Math.min(60, Math.ceil(this.k?.candyCd || 0))) : 0,
      score: Math.max(0, Math.min(1e7, Math.round(this.score || 0))),
      jobs: this.netJobs(),
      done: (this._netDoneIds || []).slice(-16),
      summary: over ? { packs: Math.min(999, this._netPacks | 0), bonus: Math.min(1e6, this._netBonus | 0) } : null,
    };
  }
  publishNet(over = false) {
    if (!this.isNetHost()) return;
    const send = over && this.net.publishNow || this.net.publish;
    void Promise.resolve(send?.call(this.net, this.netHostState(over))).catch(() => {});
  }
  closeNet() {
    if (!this.net) return;
    const n = this.net; this.net = null;
    n.setHandler?.(null);
    n.leave?.();
  }
  onNet(e) { receiveKitchenRoom(this, e); }
  syncGoalProgress() {
    const tickets = this.partnerTickets;
    if (!tickets) return super.syncGoalProgress();
    if (!this.goalEl) return;
    this.goalStarsEl.textContent = '';
    this.goalLabelEl.textContent = '共同 ' + fmt(tickets.shared) + ' · 我交 ';
    this.goalNumEl.textContent = tickets.count + ' 单';
    this.goalEl.classList.toggle('done', tickets.count > 0);
  }
  addScore(n) {
    if (!this.partnerTickets || n === 0) super.addScore(n);
  }
  run() {
    if (!this.partnerTickets) return super.run();
    if (!this._runPromise) {
      this._runPromise = new Promise(resolve => { this.resolve = resolve; });
      this.countEl.replaceChildren();
      this.bonusIntro.remove();
      this.state = 'play';
      if (this.net.state) this.onNet({ type: 'state', state: this.net.state });
      if (this.partnerTickets.phase === 'over') void this.finish();
    }
    return this._runPromise;
  }
  readInputs() { return kitchenInputs(this); }
  onCoopToggle() {
    this.k.coop = this.coop;
    this.k.twoPlayer = this.coop;
    this.k.aiPartnerEnabled = !this.coop && !this.net;
    this.k.aiPartnerActive = !this.coop && !this.net;
    if (this.coop) this.stationedSet.clear();
    this.clearInput();
    this.syncKeyHint();
  }

  // ---------- 订单票 ----------
  renderOrders() { renderKitchenTickets(this); }
  ticketOut(recipe, cls, orderId) {
    const v = orderId ? this.ticketEls.get(orderId) : [...this.ticketEls.values()].find((x) => x.el.dataset.krOrder === recipe && !x.el.classList.contains('out'));
    if (!v) return;
    v.el.classList.add('out', cls);
  }

  // ---------- 大喵 ----------
  canMomoSkill() {
    return this.k.orders.length > 0 || this.k.tiles.some((t) => t.kind === 'board' && t.item?.t === 'ing' && !t.item.chopped);
  }
  onMomoSkill() {
    if (!this.playing || !this.canMomoSkill()) return false;
    momoHelp(this.k);
    this.momo?.setPose?.('cheer', 1.2);
    this.floatAt({ x: 0, y: 3, z: Z0 }, '🐾 大喵帮厨：切好案板、看住热锅、洗净脏盘，订单多等 8 秒！', 'good');
    return true;
  }

  // ---------- 每帧 ----------
  tick(dt) {
    const k = this.k;
    this.chefs.forEach((c) => c.ch.update?.(dt));
    this.momo?.update?.(dt);
    this.animT = (this.animT || 0) + dt;
    for (const f of this.propTicks) f(this.animT);
    if (this.beltTex && this.level.mech.includes('belt')) {
      this.beltTex.offset.y = k.beltT / KR.beltStep;
    }
    if (this.throwArcs?.length) {
      for (let i = this.throwArcs.length - 1; i >= 0; i--) {
        const arc = this.throwArcs[i];
        arc.t += dt;
        const u = Math.min(1, arc.t / arc.dur);
        const x = arc.x0 + (arc.x1 - arc.x0) * u, z = arc.z0 + (arc.z1 - arc.z0) * u;
        const y0 = arc.y0 ?? 1.22, y1 = arc.y1 ?? 1.05;
        arc.mesh.position.set(x, y0 * (1 - u) + y1 * u + 1.15 * 4 * u * (1 - u), z);
        arc.mesh.rotation.y += dt * 9;
        if (u >= 1) {
          this.scene.remove(arc.mesh);
          disposeSceneResources(arc.mesh);
          this.throwArcs.splice(i, 1);
        }
      }
    }
    if (this.playing) {
      if (this.isCamp) {
        this.time = this.duration;
        if (this.timerFill) this.timerFill.style.transform = 'scaleX(1)';
        if (this.timerNum) this.timerNum.textContent = '教学';
      }
      const before = k.chefs.map((c) => c.hold);
      const beforeSig = k.chefs.map((c) => sigOf(c.hold));
      stepKitchen(k, Math.min(dt, 0.05), this.readInputs());
      if (this.partnerTickets) syncKitchenClock(this);
      // 拿起、放下或装盘合成要有手感：比较这一帧手上东西的签名变化
      k.chefs.forEach((c, i) => {
        if (beforeSig[i] === sigOf(c.hold)) return;
        audio.sfx(c.hold ? 'pick' : 'place'); buzz(c.hold ? 6 : 10);
      });
      this.handleEvents(drainEvents(k), before);
      this.renderOrders();
      if (this.isNetHost()) {
        this.netSyncT = (this.netSyncT || 0) + dt;
        if (this.netSyncT >= 0.8) { this.netSyncT = 0; this.publishNet(); }
      }
      if (this.isCamp) {
        this.syncCampHud();
        if (this._campFinishPending) this.tryCampFinish();
      }
    }
    this.syncScene(dt);
    this.updateDynamicCamera(dt);
  }
  campOptions(camp) {
    const opts = { mode: 'camp', camp, coop: this.coop };
    // 只携带本次重试要用的关卡与主题，训练中不启用正式班次规则。
    if (this.isCamp) {
      if (this.practiceFrom) opts.practiceFrom = this.practiceFrom;
    } else if (this.localLevel) {
      opts.practiceFrom = { stage: this.stage, variant: this.shiftTheme?.id };
    }
    return opts;
  }

  challengeOptions() {
    const opts = { mode: 'level', stage: this.practiceFrom?.stage || 1, coop: this.coop };
    if (this.practiceFrom?.variant) opts.variant = this.practiceFrom.variant;
    return opts;
  }

  challengeLabel() {
    return this.practiceFrom ? `重试第 ${this.practiceFrom.stage} 关` : '去闯第 1 关';
  }

  resultActions(stars) {
    if (!this.localLevel || this.isCamp || this.net || stars >= 2) return [];
    const { lesson, name } = kitchenPractice(this.k);
    return [{ id: 'go-camp', cls: 'alt', label: `练${name} · 第${lesson}课`, playOpts: this.campOptions(lesson) }];
  }

  switchToOpts(nextOpts) {
    if (!this.playing || this.net || this._campFinishing) return;
    this.state = 'over';
    this.game.playOpts = { coop: this.coop, ...nextOpts };
    this.resolve?.('again');
  }
  clearCampFinishPending() {
    if (this._campFinishTimer) clearTimeout(this._campFinishTimer);
    this._campFinishTimer = null;
    this._campFinishPending = false;
  }
  tryCampFinish() {
    if (!this.isCamp || !this._campFinishing || this.dead || this.state === 'over') return false;
    if (this.paused || ui.modals > 0 || this._quitAsk) { this._campFinishPending = true; return false; }
    this._campFinishPending = false;
    void this.finish();
    return true;
  }
  syncCampHud() {
    if (!this.isCamp || !this.campStepEls) return;
    const st = krCampStatus(this.k);
    if (!st) return;
    st.steps.forEach((step, idx) => {
      const el = this.campStepEls[idx];
      if (!el) return;
      const isAct = !step.done && idx === st.activeIndex;
      const becameActive = isAct && !el.classList.contains('active');
      el.classList.toggle('done', step.done);
      el.classList.toggle('active', isAct);
      if (becameActive && this.touchMode) el.scrollIntoView({ block: 'nearest' });
      const ic = el.firstChild;
      const mark = step.done ? '✓' : isAct ? '▸' : String(idx + 1);
      if (ic && ic._m !== mark) { ic._m = mark; ic.textContent = mark; }
    });
    this.campHudEl.querySelectorAll('[data-camp-nav]').forEach((button) => { button.disabled = !!this._campFinishing; });
    if (st.done && !this._campFinishing) {
      this._campFinishing = true;
      this.campHudEl.querySelectorAll('[data-camp-nav]').forEach((button) => { button.disabled = true; });
      this.campCompleted = true;
      audio.sfx('achieve');
      fx.sparkle(this.scene, { x: 0, y: 1.8, z: Z0 }, 24, ['#ffd76a', '#ff9fbd', '#ffffff']);
      ui.toast(`🎉 恭喜学会「${this.level.title}」！`, { kind: 'quest', life: 2200 });
      this.clearCampFinishPending();
      this._campFinishTimer = setTimeout(() => {
        this._campFinishTimer = null;
        this._campFinishPending = true;
        this.tryCampFinish();
      }, 550);
    }
  }
  syncGuideBeacon() { syncKitchenGuideBeacon(this); }
  updateDynamicCamera(dt) { updateKitchenDynamicCamera(this, dt); }
  blockedAction({ reason, i, c, r }) {
    const held = this.k.chefs[i].hold;
    const label = kitchenPickLabel(held, krTile(this.k, c, r));
    let tip = kitchenPickHelp(label) || '这里放不下，换个空台面试试。';
    if (reason === 'stun') tip = '厨师暂时动不了，站稳后再试。';
    if (reason === 'throw') tip = held ? '前方没有落点，转个方向再抛。' : '先拿起食材或干净空盘再抛。';
    const who = this.coop ? (i === 1 ? '2P · ' : '1P · ') : '';
    this.toastOnce('blocked-' + i + '-' + reason + '-' + label, who + tip, 4);
  }
  handleEvents(events, before) {
    const k = this.k;
    for (const e of events) {
      const at = e.c !== undefined ? { x: wx(e.c + 0.5), y: 1.8, z: wz(e.r + 0.5) } : null;
      switch (e.t) {
        case 'deliver': {
          const who = before.findIndex((h0, i) => h0?.t === 'plate' && !k.chefs[i].hold);
          if (this.coop && who >= 0) { this.duo.actor = who ? 'p2' : 'p1'; this.duo.actorAt = this.elapsed; }
          this.ticketOut(e.recipe, 'done', e.orderId);
          if (this.partnerTickets) { sendKitchenDish(this, e); break; }
          if (this.isNetHost()) this.netSyncT = 1;
          if (e.tableServed) this.shiftCount = Math.max(this.shiftCount, e.tableServed);
          this.addScore(e.gain);
          this.setCombo(e.combo);
          audio.sfx('serve');
          buzz([14, 40, 14]);
          const d = (e.c !== undefined && e.r !== undefined) ? { c: e.c, r: e.r } : k.tiles.find((t) => t.kind === 'delivery');
          const vipTxt = e.vip ? ` · ${e.title || '👑VIP加急'}+15` : (e.resident ? ` · ${e.resident}` : '');
          const synTxt = e.synergy ? ' · 🔥双厨合璧' : '';
          const garTxt = e.garnished ? ' · 🌿精修' : '';
          const turboTxt = e.turboBonus ? ` · ⚡涡轮+${e.turboBonus}` : '';
          const candyTxt = e.candyTip ? ` · 🍬甜蜜+${e.candyTip}` : '';
          const botTxt = e.partner ? ' · 副厨出餐' : '';
          const mthTxt = e.stackBonus ? ' · 🍱按序精装' : e.spiceBonus ? ' · 🌶️秘制调味' : '';
          if (d) {
            this.floatAt({ x: wx(d.c + 0.5), y: 1.9, z: wz(d.r + 0.5) }, `+${e.gain} ${KR_RECIPES[e.recipe].name}${e.tip ? ` · 小费 ${e.tip}` : ''}${vipTxt}${turboTxt}${candyTxt}${synTxt}${garTxt}${botTxt}${mthTxt}`, 'coin');
            if (this.anchors) fx.sparkle(this.scene, { x: wx(d.c + 0.5), y: 1.4, z: wz(d.r + 0.5) }, e.synergy || e.vip ? 18 : 10, ['#ffd76a', '#ff9fbd', '#ffffff']);
          }
          break;
        }
        case 'partner-deliver':
          audio.sfx('bell');
          if (at) this.floatAt(at, e.text ? String(e.text).replace(/^🤖\s*/, '') : '副厨已帮忙出餐！', 'good');
          break;
        case 'candy-soothe': {
          this.addScore(e.bonus || 8);
          audio.sfx('sparkle'); buzz([10, 25, 10]);
          const pos = { x: 0, y: 2.15, z: Z0 };
          this.floatAt(pos, `🍬 暖心水果糖：${e.resident || '客人'}耐心大幅回升 +40%！（+${e.bonus || 8}）`, 'coin');
          fx.sparkle(this.scene, pos, 16, ['#ffd76a', '#ff9fbd', '#ffffff']);
          break;
        }
        case 'compost-recycle':
          audio.sfx('sparkle');
          if (e.ecoBonus) this.addScore(e.ecoBonus);
          if (at) { this.floatAt(at, `♻️ 厨余再生 +${e.ecoBonus || 6} · 灶台提速12%(6s)`, 'good'); fx.sparkle(this.scene, at, 12, ['#6fcf9f', '#ffd76a', '#ffffff']); }
          break;
        case 'partner-guard': audio.sfx('bell'); if (at) this.floatAt(at, '🐾 大喵默契看锅：火候回稳防糊！', 'good'); break;
        case 'garnish':
          audio.sfx('sparkle');
          if (at) { this.floatAt(at, `🌿 主厨精修点缀（出餐小费+${KR.garnishBonus}）`, 'good'); fx.sparkle(this.scene, at, 10, ['#6fcf9f', '#ffd76a', '#ffffff']); }
          break;
        case 'trial-done':
          this.addScore(e.reward); audio.sfx('achieve');
          this.floatAt({ x: 0, y: 2.2, z: Z0 }, `🏅 主厨试炼达成：${e.title} +${e.reward}`, 'coin');
          fx.sparkle(this.scene, { x: 0, y: 1.8, z: Z0 }, 22, ['#ffd76a', '#ff9fbd', '#ffffff']);
          break;
        case 'reject': audio.sfx('error'); this.toastOnce('reject', `没有客人点「${e.label}」：看看订单票上要什么`); break;
        case 'expire': this.ticketOut(e.recipe, 'miss', e.orderId); this.addScore(-KR.failPenalty); this.setCombo(0); audio.sfx('fail'); ui.toast(`😢 ${KR_RECIPES[e.recipe].name} 等太久，客人走了（-${KR.failPenalty}）`, { kind: 'warn', life: 1800 }); break;
        case 'order': audio.sfx('paper'); break;
        case 'chop': audio.sfx('chop'); buzz(18); break;
        case 'wash': audio.sfx('water'); break;
        case 'pot-add': {
          const ing = KR_INGREDIENTS[e.id], ic = ing?.icon || '🍅', nm = ing?.name || '食材';
          if (at) {
            if (e.count < e.need) this.floatAt(at, `${ic} 已放 ${e.count}/${e.need}（再切 ${e.need - e.count} 份${nm}放进同一口锅）`, 'good');
            else { audio.sfx('sizzle'); this.floatAt(at, `🔥 ${ic} ${e.count}/${e.need} 集齐！开始熬煮浓汤…`, 'coin'); }
          }
          break;
        }
        case 'action-blocked': this.blockedAction(e); break;
        case 'need-chop': {
          audio.sfx('error');
          const ing = KR_INGREDIENTS[e.id];
          if (at) this.floatAt(at, `🔪 先放案板切碎${ing?.name || '食材'}再下锅！`, 'bad');
          this.toastOnce('need-chop', `把${ing?.name || '食材'}放到案板上，按住「操作」或 E 切好再用。`);
          break;
        }
        case 'pot-not-ready': {
          audio.sfx('error');
          if (at) {
            if (e.burnt) this.floatAt(at, '💥 锅糊了！端去垃圾桶倒掉', 'bad');
            else if (e.count === 0) this.toastOnce('empty-pot', kitchenPickHelp('先加料'));
            else if (e.count < e.need) this.floatAt(at, `🍲 还差 ${e.need - e.count} 份切好的${KR_INGREDIENTS[e.id]?.name || '食材'}（满${e.need}份才开煮）`, 'bad');
            else if (!e.done) this.floatAt(at, '⏳ 等煮熟再盛盘', 'bad');
            else this.toastOnce('plate-full', kitchenPickHelp('换盘子'));
          }
          break;
        }
        case 'pot-mismatch': {
          audio.sfx('error');
          if (at) this.floatAt(at, `🍲 这口锅正在煮${KR_INGREDIENTS[e.id]?.name || '同种食材'}，请放同种食材！`, 'bad');
          break;
        }
        case 'cooked': audio.sfx('bell'); if (at) this.floatAt(at, '✅ 熟了！拿干净盘子盛出', 'good'); break;
        case 'burnt': audio.sfx('fail'); buzz([30, 40, 30]); if (at) this.floatAt(at, '糊了！倒进垃圾桶', 'bad'); break;
        case 'fire': this.camFocus.shake = 1; audio.sfx('sizzle'); this.toastOnce('fire', '🔥 着火了！拿起灭火器对着火按住「操作」'); break;
        case 'extinguish':
          audio.sfx('water');
          if (e.bonus) this.addScore(e.bonus);
          if (at) { this.floatAt(at, `🧯 紧急扑灭灶火 +${e.bonus || 12}`, 'good'); fx.sparkle(this.scene, at, 12, ['#7fc4f5', '#ffffff', '#ffd76a']); }
          break;
        case 'blocked-fire': audio.sfx('error'); this.toastOnce('blocked', '着火的台面拿不了东西，先灭火'); break;
        case 'trash': audio.sfx('remove'); break;
        case 'drop-floor': break;
        case 'throw-heavy': audio.sfx('error'); this.toastOnce('throw-heavy', '🍲 汤锅和装菜盘较重不能隔空抛投，按【空格/拿放】可直接放地上或台面上'); break;
        case 'catch':
        case 'throw-pot':
        case 'throw-land':
        case 'throw-floor':
        case 'throw-water': {
          if (e.fromC !== undefined && e.c !== undefined) {
            this.throwArcs ||= [];
            const mesh = itemMesh(e.id === 'plate' ? { t: 'plate', dirty: false, items: [] } : { t: 'ing', id: e.id || 'tomato', chopped: e.t === 'throw-pot' || !!e.chopped });
            const x0 = wx(e.fromC + 0.5), z0 = wz(e.fromR + 0.5), x1 = wx(e.c + 0.5), z1 = wz(e.r + 0.5);
            const y1 = e.t === 'throw-floor' ? 0.12 : e.t === 'throw-water' ? -0.08 : 1.05;
            mesh.position.set(x0, 1.22, z0);
            this.scene.add(mesh);
            this.throwArcs.push({ mesh, x0, z0, x1, z1, y0: 1.22, y1, t: 0, dur: 0.3 });
          }
          if (e.t === 'catch') {
            if (e.bonus) this.addScore(e.bonus);
            audio.sfx('coin');
            if (at) { this.floatAt(at, `🤝 默契接球 +${e.bonus || 10}！移速+20%`, 'good'); fx.sparkle(this.scene, at, 12, ['#ffd76a', '#7fc4f5', '#ffffff']); }
          } else if (e.t === 'throw-pot') {
            this.addScore(e.bonus || 3); audio.sfx('coin');
            const potRatio = e.count && e.need ? `(${e.count}/${e.need})` : '';
            if (at) { this.floatAt(at, `🎯 神准入锅${potRatio} +${e.bonus || 8} · 顺风预热+35%!`, 'coin'); fx.sparkle(this.scene, at, 14, ['#ffd76a', '#ff9fbd', '#ffffff']); }
          } else if (e.t === 'throw-water') { audio.sfx('water'); if (at) this.floatAt(at, '💦 噗通掉进水里了！', 'bad'); }
          else if (e.t === 'throw-floor') { audio.sfx('place'); if (at) this.floatAt(at, '⤴ 抛落地面', 'good'); }
          else { audio.sfx('place'); if (at) this.floatAt(at, '⤴ 抛投到位', 'good'); }
          break;
        }
        case 'conveyor-shift':
          if (e.salvaged) {
            this.addScore(e.bonusScore);
            this.floatAt({ x: 0, y: 2.1, z: Z0 }, '抢救食材 +' + e.bonusScore, 'good');
          }
          break;
        case 'belt-reverse':
          audio.sfx('tab');
          if (this.anchors) {
            this.k.tiles.forEach((t, idx) => {
              const bm = this.anchors[idx]?.g?.userData?.beltMesh;
              if (bm && t.dir) bm.rotation.z = t.dir[0] > 0 ? -Math.PI / 2 : t.dir[0] < 0 ? Math.PI / 2 : t.dir[1] > 0 ? Math.PI : 0;
            });
          }
          if (!e.silent) ui.toast(e.rev ? '🔄 传送带已反转流向！' : '🔄 传送带已恢复正向！', { kind: 'quest', life: 1500 });
          break;
        case 'drift-warn': audio.sfx('whoosh'); ui.toast('🌊 甲板要漂开了，快离开跳板！', { kind: 'warn', life: 1600 }); break;
        case 'drift-apart': audio.sfx('whoosh'); break;
        case 'drift-join': audio.sfx('place'); break;
        case 'cart-warn': audio.sfx('tick'); ui.toast('🛒 推车要来了，离开红色那一行！', { kind: 'warn', life: 1500 }); break;
        case 'knocked': this.camFocus.shake = 0.8; audio.sfx('boing'); buzz([40, 30, 20]); break;
        case 'shift-warn': audio.sfx('tick'); ui.toast(`🔧 ${KR.shiftWarn} 秒后厨房改造：灶台和案板要换位置了`, { kind: 'warn', life: 2400 }); break;
        case 'shift':
          this.camFocus.shake = 1;
          audio.sfx('whoosh'); this.buildTiles();
          fx.sparkle(this.scene, { x: 0, y: 1.5, z: Z0 }, 24, ['#ffd76a', '#ff9fbd', '#ffffff']);
          ui.toast('厨房改造完成！灶台到左边、案板到右边了', { kind: 'quest', life: 2000 });
          break;
        case 'switch': break;
      }
    }
  }
  toastOnce(key, text, minGap = 6) {
    const now = this.elapsed;
    this._toastAt = this._toastAt || {};
    if (now - (this._toastAt[key] ?? -99) < minGap) return;
    this._toastAt[key] = now;
    ui.toast(text, { kind: 'warn', life: 1800 });
  }
  setItem(key, parent, it, extra = '', hint) { return setKitchenItem(this, key, parent, it, extra, hint); }
  setStacks(i, anchor, t) { setKitchenStacks(this, i, anchor, t); }
  setBar(i, anchor, show, frac, color) { setKitchenBar(this, i, anchor, show, frac, color); }
  setPotBadge(i, anchor, pot) { setKitchenPotBadge(this, i, anchor, pot); }
  stageTrialStatus() { return this.isCamp || this.partnerTickets ? null : krTrialStatus(this.k); }
  guideLabel(label) {
    if (!this.touchMode) return label;
    return label.replace('按空格', '点拿放，').replace('按住E', '按住操作，')
      .replace('按B键', '点换向，').replace('按Q键', '点换人，').replace('按R', '点抛投，').replace('按G键', '点爪印，');
  }

  setFlame(i, anchor, level) { setKitchenFlame(this, i, anchor, level); }
  syncScene(dt) {
    syncKitchenScene(this, dt);
    const h1 = this.handEls?.[1];
    if (h1 && h1._t && h1._botSig !== h1._t) {
      h1._botSig = h1._t;
      if (h1._t.startsWith('🤖')) h1.replaceChildren(icEl('bot'), ' ', h1._t.replace(/^🤖\s*/, ''));
    }
  }
  syncButtons() { syncKitchenPads(this); }

  onFinish() {
    this.clearCampFinishPending();
    this.clearInput();
    if (!this.secretResult) {
      this.secretResult = kitchenSecret(this.k, this.score, this.time <= 0);
      if (this.secretResult?.done) {
        const before = this.score;
        this.addScore(this.secretResult.reward);
        this.secretResult.bonus = this.score - before;
        this.floatAt({ x: 0, y: 2.35, z: Z0 }, `${this.secretResult.title} +${this.secretResult.bonus}`, 'coin');
      }
    }
    if (this.isNetHost()) this.publishNet(true);
    this.net?.setHandler?.(null);
    for (const guide of this.guides || []) guide.root.visible = false;
    if (this.throwArcs?.length) {
      for (const arc of this.throwArcs) { this.scene.remove(arc.mesh); disposeSceneResources(arc.mesh); }
      this.throwArcs = [];
    }
    for (const c of this.chefs || []) c.ch.setPose?.('cheer');
  }
  onExit() {
    this.clearCampFinishPending();
    this.closeNet();
    this.camera?.clearViewOffset?.();
    super.onExit();
  }
  async finish() {
    if (this.state === 'over' || this.dead) { this.clearCampFinishPending(); return; }
    if (this.partnerTickets) return finishKitchenPartner(this);
    if (!this.isCamp) return super.finish();
    if (this.paused) { this._campFinishPending = true; return; }
    this.clearCampFinishPending();
    this.state = 'over'; this.stopMomoCheer(); this.syncMomoSkill(); this.onFinish(); audio.sfx('bell');
    S.tut = S.tut || {};
    const tutKey = `kr_camp_${this.campId}`, firstClear = !S.tut[tutKey];
    const done = !!this.campCompleted || !!krCampStatus(this.k)?.done;
    if (done) { S.tut[tutKey] = 1; stat(tutKey); }
    const firstBonus = done && firstClear ? 50 : 0, total = Math.max(done ? 26 : 0, this.score);
    addCoins(total + firstBonus, 'game'); flushSave();
    await wait(0.6);
    if (this.dead) return;
    this.hudEl.style.opacity = 0; this.hudEl.style.transition = 'opacity .3s';
    const doneCount = KR_CAMP_LESSONS.filter((l) => S.tut?.['kr_camp_' + l.campId]).length;
    const lines = [['训练课程', `第 ${this.campId} 课 · ${this.level.name}`], ['掌握技巧', this.level.short], ['训练营总进度', `已掌握 ${doneCount} / ${KR_CAMP_LESSONS.length} 课`], ['练习得分', fmt(total)]];
    if (firstBonus) lines.push(['🎓 首次学会学费奖励', `+${firstBonus}`]);
    const hasNext = this.campId < KR_CAMP_LESSONS.length;
    const choice = await ui.resultPanel({
      title: done ? `🎓 第 ${this.campId} 课学会啦！` : '训练营练习结束', stars: done ? 3 : 1, record: false,
      lv: this.lv, mult: 1, bonus: this.bonus, total: total + firstBonus, lines,
      ribbon: `主厨训练营 · 第 ${this.campId} 课`, againLabel: '再练一遍', next: hasNext, nextLabel: '下一课 ›',
      extraActions: [{ id: 'go-stage1', cls: hasNext ? 'alt' : '', label: this.challengeLabel() }],
    });
    if (this.dead) return;
    if (choice === 'next' && hasNext) this.game.playOpts = this.campOptions(this.campId + 1);
    else if (choice === 'again') this.game.playOpts = this.campOptions(this.campId);
    else if (choice === 'go-stage1') this.game.playOpts = this.challengeOptions();
    else return this.resolve('exit');
    this.resolve('again');
  }
  resultLines() {
    const k = this.k, st = k.stats, tr = this.stageTrialStatus(), lines = [
      ['营业额', this.score],
      ['主厨复盘', kitchenReview(k)],
      ['关卡', this.isCamp ? `训练营第 ${this.campId} 课 · ${this.level.name}` : `第 ${this.stage} 关 · ${this.level.name}`],
      ['送出 / 超时', `${k.served} / ${k.failed} 单`],
      ['小费', k.tips],
      ['最长连送', `×${k.bestCombo}`],
      ['🔪切菜 / 🫧洗盘', `${st.chopped} / ${st.washed}`],
    ];
    if (this.isNetHost()) lines.push(['副厨联机出餐', `${this._netPacks} 单 · +${this._netBonus}`]);
    if (tr) lines.push(['🏅主厨试炼', `${tr.title}（${tr.done ? `已达成 +${tr.reward}` : `${tr.cur}/${tr.target}`}）`]);
    const sg = this.secretResult || kitchenSecret(k, this.score, false);
    if (sg) lines.push(['🔒秘密目标', `${sg.title} · ${this.secretResult?.bonus ? '已达成 +' + sg.bonus : sg.hint}`]);
    if (st.aiHelped) lines.push(['AI副厨协力', `${st.aiHelped} 次`]);
    if (st.candyUsed) lines.push(['🍬迎宾糖果安抚', `${st.candyUsed} 颗`]);
    if (st.garnished) lines.push(['🌿精修摆盘', `${st.garnished} 盘`]);
    if (k.vipServed) lines.push(['👑居民急单', `${k.vipServed} 单`]);
    if (k.compostRecycled) lines.push(['♻️厨余再生', `${k.compostRecycled} 次`]);
    if (st.burnt) lines.push(['糊锅', st.burnt]);
    if (this.level.mech.includes('fire')) lines.push(['🔥起火 / 🧯扑灭', `${st.fires} / ${st.extinguished}`]);
    if (this.level.mech.includes('cart')) lines.push(['🛒被推车撞到', `${st.knocked} 次`]);
    return lines;
  }
}
