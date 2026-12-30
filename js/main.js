// 暖暖的方块小镇 · 入口与流程控制
import { app } from './core/app.js';
import { kernel } from './core/kernel.js';
import { audio } from './core/audio.js';
import { fx } from './core/fx.js';
import { S, bus, load, save, flushSave, autosave, resetSave, addCoins, spend, stat, checkQuest, checkAch, shopUpgradePrice, visitLocked } from './core/state.js';
import { cropMarket, cropSaleOffer, commitCropSale } from './core/crop-sales.js';
import { homeUpgradeOffer, commitHomeUpgrade } from './core/home-upgrade.js';
import { CLOTH, SHOPS, SHOP_MAX_LV, firstShiftEver } from './data.js';
import { Town, DOORS } from './world/town.js';
import { Wardrobe } from './ui/wardrobe.js';
import { openCafePreparation } from './live/cafe-specials-panel.js';
import { applyCafeSpecialAction } from './core/cafe-specials-actions.js';
import { ui } from './ui/ui.js';
import { coinIco, clothIcon } from './core/icons.js';
import { fmt, pick, tween, ease } from './core/util.js';
import { installLandscapeGate } from './ui/landscape-gate.js';
import { installLive } from './live/install.js';
import { live } from './live/api.js';
import { THREE } from './core/kit.js';
import { installCompanionEvents } from './live/companion-events.js';
import { installCommunity } from './live/community.js';
import { installHomeInteractions } from './live/home-interactions.js';
import { installHomestead } from './world/homestead.js';
import { installVisit, recoverVisitBackup } from './live/visit/install.js';
import { installDye } from './live/dye/install.js';
import { tutorialRead } from './ui/tutorials.js';
import { account } from './core/account.js';
import { installCleanScreenshot } from './ui/clean-screenshot.js';
import { buildIslandPanel } from './ui/build-island-panel.js';
import { markTownStop } from './ui/atlas/panel.js';
import { advanceBuildQuest } from './world/build-island-rules.js';
import { BUILD_HOME_DOCK, BUILD_DOCK, BUILD_SPAWN } from './world/build-constants.js';
import { LOCAL_PLAY } from './core/local-play-mode.js';
import { saveDiagnostics } from './core/state.js';
import { installDiagnostics } from './devtools/install.js';

// 各店对局（连同料理屋、面包房合计约 1.1MB）开店时才下载：load(game) 返回构造函数，
// openShop 在转场黑场期间等它；entry 只是登记到 kernel 的名字。
const GAMES = {
  cafe: { entry: 'CafeGame', load: () => import('./games/cafe.js').then((m) => m.CafeGame) },
  flower: { entry: 'FlowerGame', load: () => import('./games/flower.js').then((m) => m.FlowerGame) },
  tailor: { entry: 'TailorGame', load: () => import('./games/tailor.js').then((m) => m.TailorGame) },
  fish: { entry: 'FishGame', load: () => import('./games/fish.js').then((m) => m.FishGame) },
};
// 两台设备联机时搭档端进的工作台，同样进场时才下载
const PARTNER_STATIONS = {
  bistro: () => import('./games/kitchen-rush.js').then((m) => m.KitchenRushGame),
  bakery: () => import('./games/bakery-decor.js').then((m) => m.BakeryDecorGame),
  fish: () => import('./games/fish-deck.js').then((m) => m.FishDeckGame),
  flower: () => import('./games/flower-pack.js').then((m) => m.FlowerPackGame),
};
const WISHES = ['愿今天的客人都带着笑容离开', '愿菜地里的草莓又大又甜', '愿衣橱里永远少一件新裙子', '愿大喵今天不偷吃蛋糕', '愿小镇的每个夜晚都有星星', '愿下一位客人给双倍小费'];

const roundPos = (v) => Math.round((Number(v) || 0) * 100) / 100;

const game = {
  kernel,
  town: null,
  wardrobe: null,
  activePark: null,
  busy: false,
  captureLastPos() {
    if (!S.started || visitLocked() || this.visitSession?.active) return;
    if (this._pendingParkPos) { S.lastPos = { ...this._pendingParkPos }; return; }
    if (this.activePark && !this.activePark.dead && app.view === this.activePark) {
      const p = this.activePark.hubPlayer?.root?.position;
      if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) {
        S.lastPos = { zone: 'park', x: roundPos(p.x), y: 0.2, z: roundPos(p.z), ry: roundPos(this.activePark.hubPlayer?.root?.rotation?.y || 0) };
      }
      return;
    }
    const t = this.town;
    if (!t || (t.camMode !== 'play' && !this.busy)) return;
    if (t.rooms && t.rooms[t.zone]) {
      const dr = DOORS[t.zone]?.town;
      if (dr) S.lastPos = { zone: 'town', x: roundPos(dr.x), y: 0, z: roundPos(dr.z), ry: 0 };
      return;
    }
    if (['town', 'home', 'house', 'build'].includes(t.zone) && t.pos && Number.isFinite(t.pos.x) && Number.isFinite(t.pos.z)) {
      S.lastPos = { zone: t.zone, x: roundPos(t.pos.x), y: roundPos(t.pos.y || 0), z: roundPos(t.pos.z), ry: roundPos(t.player?.root?.rotation?.y || 0) };
    }
  },
  localPlayTravel(zone) {
    if (!LOCAL_PLAY || this.busy || !['town', 'home', 'house', 'build'].includes(zone)) return false;
    if (this.town.decor.active && this.town.decor.exit() === false) return false;
    this.cancelGuidance();
    audio.init();
    if (ui.title) this.begin(false);
    this.town.setZone(zone);
    this.town.setMode('play');
    ui.showHUD(true);
    save();
    return true;
  },
  cancelGuidance() {
    this._tutorialFlow = (this._tutorialFlow || 0) + 1;
    clearTimeout(this._welcomeTimer);
    clearTimeout(this._hintTimer);
    clearTimeout(ui._hintHideTimer);
    ui.hint?.classList.add('out');
    ui.cancelTutorials('transition');
  },

  onModal(open) {
    if (this.town) this.town.setModal(open);
  },

  // ——— 流程 ———
  begin(fresh, opts = {}) {
    this.cancelGuidance();
    audio.init();
    const savedPos = !fresh && S.lastPos && typeof S.lastPos === 'object' ? { ...S.lastPos } : null;
    if (fresh) {
      resetSave();
      for (const d of Object.values(this.town.decors)) d.reload();
      this.town.farm.refreshAll();
      this.town.rebuildHouse();
      this.town.rebuildYard();
      this.town.decors.home.rebuildGrid();
      this.town.refreshOutfit();
    }
    if (opts.skipTutorials) S.settings.autoTutorials = false;
    const resumePark = savedPos?.zone === 'park';
    if (resumePark) {
      this.town.setZone('town', -12.5, 18.5);
    } else if (savedPos && ['town', 'home', 'house', 'build'].includes(savedPos.zone) && Number.isFinite(savedPos.x) && Number.isFinite(savedPos.z)) {
      const canBuild = S.buildQuest?.stage === 3 && S.buildQuest?.rewarded === true;
      const z = savedPos.zone === 'build' && !canBuild ? 'home' : savedPos.zone;
      if (z !== savedPos.zone) this.town.setZone(z);
      else {
        this.town.setZone(z, savedPos.x, savedPos.z);
        if (z === 'build') this.town.pos.y = this.town.yardHeightAt(this.town.pos.x, this.town.pos.z, savedPos.y || 0);
        else this.town.resolve(this.town.pos, 0.36);
        if (Number.isFinite(savedPos.ry)) {
          this.town.faceTarget = savedPos.ry;
          if (this.town.player?.root) this.town.player.root.rotation.y = savedPos.ry;
        }
        this.town.player?.root?.position?.copy?.(this.town.pos);
        this.town.momo?.root?.position?.set?.(this.town.pos.x + 1, this.town.pos.y || 0, this.town.pos.z + 0.4);
        this.town.camSnap = true;
      }
    } else {
      this.town.setZone('town', -20, -5.1);
    }
    this.town.setMode('play');
    S.started = true;
    if (resumePark) S.lastPos = savedPos;
    save();
    ui.refreshAll();
    ui.hideTitle();
    ui.showHUD(true);
    checkQuest();
    if (resumePark && !new URLSearchParams(globalThis.location?.search || '').has('preview')) {
      void this.openPark({ restorePos: savedPos });
      return;
    }
    const flow = this._tutorialFlow, source=S;
    const guidanceValid=()=>source===S&&flow===this._tutorialFlow&&!this.busy&&app.view===this.town&&this.town.camMode==='play';
    this._hintTimer=setTimeout(()=>{
      if(guidanceValid())ui.showHint();
    },900);
    this._welcomeTimer = setTimeout(() => {
      if (!guidanceValid() || ui.modals) return;
      ui.tutorial('welcome', false, { valid: guidanceValid }).then(()=>{
        if(guidanceValid())ui.showHint();
      });
    }, 700);
  },
  async toTitle() {
    await this.visitSession?.leave('返回标题');
    this.cancelGuidance();
    ui.showHUD(false);
    this.town.setMode('title');
    ui.showTitle();
  },
  async resetAll() {
    this.cancelGuidance();
    await ui.iris(async () => {
      resetSave();
      location.reload();
    });
  },

  // ——— 店铺 ———
  // fromPlayer 表示进店打工，查图鉴等只浏览大厅的入口不触发首局。
  // 店铺大厅（关卡画廊/无尽/联机/手账）与咖啡屋开店选择留到第二次再展示。
  openShop(id, { fromPlayer = false } = {}) {
    if (this.busy || this.town?.decor?.active) return;
    if (fromPlayer && firstShiftEver(S, id, { localPlay: LOCAL_PLAY })) { this.startGame(id, { quickFirstShift: true }); return; }
    ui.shopPanel(id);
  },
  guideToBakerySite() {
    if (ui.modals || !this.town || live.project().done) return;
    markTownStop(this, { id: 'buildSite', title: '新店工地' });
  },
  upgradeShop(id, done) {
    if (visitLocked() || globalThis.__nuannuanDecorTransaction || !SHOPS[id] || !S.shops[id]) return;
    if (id === 'bakery' && !live.project().done) { ui.toast('面包房还在建设中，先完成工地出资', { action: '带我去工地', onAction: () => this.guideToBakerySite(), life: 4500 }); return; }
    const st = S.shops[id];
    if (st.lv >= SHOP_MAX_LV) return;
    if (!spend(shopUpgradePrice(id))) return;
    st.lv++;
    audio.sfx('buy');
    ui.toast(`${SHOPS[id].name} 升到了 Lv.${st.lv}！`, { icon: coinIco() });
    stat('upgrades');
    done && done();
  },
  async startGame(id, opts) {
    if (id === 'bakery' && !live.project().done) { ui.toast('面包房还在建设中，先完成工地出资', { action: '带我去工地', onAction: () => this.guideToBakerySite(), life: 4500 }); return; }
    let g0 = null;
    if (this.busy || this.town?.decor?.active) return;
    this.cancelGuidance();
    this.busy = true;
    const runSource = S;
    this.town.setModal(true);
    ui.showHUD(false);
    this.playOpts = { mode: 'level', ...(opts || {}) };
    // 上班方案：这家店存过预设就先换上（只换已经拥有的），打烊后换回原来那身
    const plan = S.work && S.work[id];
    if (plan) {
      const next = { ...S.outfit };
      for (const k of Object.keys(next)) if (CLOTH[plan[k]] && CLOTH[plan[k]].cat === k && S.owned.includes(plan[k])) next[k] = plan[k];
      if (Object.keys(next).some((k) => next[k] !== S.outfit[k])) {
        S.workPrev = { ...S.outfit };
        S.outfit = next;
        this.town.refreshOutfit();
        save();
        ui.toast(`换上了${SHOPS[id].name}的上班穿搭`, { icon: clothIcon(next.dress) });
      }
    }
    let choice = 'again';
    while (choice === 'again' || choice === 'next') {
      if (choice === 'next') {
        // 再来一次沿用主题，推进常规关卡时结束这一场主题营业。
        this.playOpts = { ...this.playOpts, mode: 'level', stage: (g0 ? g0.stage : 0) + 1 };
        delete this.playOpts.variant;
      } else if (g0 && !this.playOpts.stage && this.playOpts.mode === 'level') this.playOpts.stage = g0.stage;
      if (S !== runSource) break;
      if (id === 'cafe') {
        // 每一局重新选择；再次营业与下一关都不能悄悄沿用上一份备货。
        const recovered = applyCafeSpecialAction({ type: 'recover' }, runSource);
        if (!recovered.ok) { ui.toast(recovered.message, { kind: 'warn' }); break; }
        // 第一次打工用常规菜单直接开店（CafeGame 缺省即悠闲下午茶 + 不带招牌）；之后每局照常选择。
        const selection = this.playOpts.quickFirstShift ? { style: 'teatime', recipeId: null } : await openCafePreparation(ui, { onCook: () => setTimeout(() => this.homesteadUI?.openKitchen?.(), 60) });
        if (!selection || S !== runSource) break;
        this.playOpts.cafeSpecials = selection;
      }
      let g;
      const loading = GAMES[id].load(this); // 与转场黑场并行下载这家店的对局
      let loadFailed = false;
      loading.catch(() => { loadFailed = true; }); // 先于 iris 内的 await 登记，出错时标记已就位
      try {
        await ui.iris(async () => {
          const Game = await loading;
          g = new Game(this);
          app.setView(g);
        });
      } catch (error) {
        if (id !== 'cafe' && !loadFailed) throw error;
        // 咖啡店开局前已扣好备货，无论哪种失败都要退回
        const recovered = id === 'cafe' ? applyCafeSpecialAction({ type: 'recover' }, runSource) : { ok: true };
        const reason = loadFailed ? '这家店暂时没能打开，请稍后再试' : (error.message || '营业暂时无法开始，请重新选择。');
        ui.toast(recovered.ok ? reason : recovered.message, { kind: 'warn' }); // 下载失败多为离线或资源没下载完
        break;
      }
      choice = await g.run();
      g0 = g;
      this.playOpts.quickFirstShift = false; // 只有整局第一局跳过开局选择，「再来/下一关」照常
    }
    this.playOpts = null;
    if (S === runSource && S.workPrev) { S.outfit = { ...S.outfit, ...S.workPrev }; S.workPrev = null; this.town.refreshOutfit(); save(); }
    await ui.iris(async () => {
      app.setView(this.town);
      this.town.camSnap = true;
    });
    this.town.setModal(false);
    ui.showHUD(true);
    ui.refreshAll();
    this.busy = false;
    checkQuest();
  },

  // 两台设备联机：搭档端只进本店的 3D 工作台（花店包装台 / 面包房裱花台），结束后回小镇
  async startFlowerPack(room) { return this.startShopPartner(room); },
  async startShopPartner(room) {
    if (this.busy) { void room.leave(); return; }
    this.cancelGuidance();
    this.busy = true;
    this.town.setModal(true);
    ui.showHUD(false);
    let g;
    try {
      const loading = (PARTNER_STATIONS[room.shop] || PARTNER_STATIONS.flower)();
      loading.catch(() => {}); // 失败由 iris 抛出，finally 送回小镇
      await ui.iris(async () => { const Station = await loading; g = new Station(this, room); app.setView(g); });
      await g.run();
    } finally {
      void room.leave();
      await ui.iris(async () => { app.setView(this.town); this.town.camSnap = true; });
      this.town.setModal(false);
      ui.showHUD(true);
      ui.refreshAll();
      this.busy = false;
    }
  },

  // ——— 星梦海湾游乐园：走过南岸彩虹栈桥进入，回小镇时结束 ———
  // 园内玩法与美术约 500KB，进园时才加载；存档校验要用的 shared/park-* 与小镇远景仍随启动加载。
  async openPark(opts = {}) {
    if (this.busy || this.town?.decor?.active) return;
    this.cancelGuidance();
    this.busy = true;
    const parkModule = import('./games/park/park-view.js'); // 与过桥动画并行下载
    parkModule.catch(() => {}); // 失败在下方 await 处统一提示，避免过桥期间报未处理的拒绝
    this._pendingParkPos = opts?.restorePos || null;
    const t = this.town, oldCine = t.cine;
    t.setModal(true);
    ui.showHUD(false);
    let park;
    try {
      if (opts?.viaBridge && app.view === t && t.zone === 'town') {
        t.moveTo = null;
        ui.toast('🌈 踏上星梦彩虹桥，正在前往星梦海湾游乐园…', { life: 2000 });
        const startZ = Math.max(19.6, t.pos.z);
        t.cine = (_time, _dt, camera) => {
          camera.position.set(-12.5, 4.6, t.pos.z - 6.8);
          camera.lookAt(-12.5, 3.2, 58);
        };
        await new Promise((resolve) => {
          tween({
            dur: 0.46,
            update: (k) => {
              const z = startZ + (24.6 - startZ) * k;
              t.pos.set(-12.5, 0.18, z);
              t.player?.root.position.set(-12.5, 0.18, z);
              if (t.player) { t.player.root.rotation.y = 0; t.player.targetMove = 1; t.player.update(0.025); }
              t.momo?.root.position.set(-11.75, 0.18, z - 0.7);
              if (t.momo) { t.momo.root.rotation.y = 0; t.momo.targetMove = 1; t.momo.update(0.025); }
            },
            done: resolve,
          });
        });
        t.cine = oldCine;
      }
      const { ParkView } = await parkModule;
      await ui.iris(async () => { park = new ParkView(this, opts); this.activePark = park; this._pendingParkPos = null; app.setView(park); });
      save();
      await park.run();
    } catch (error) {
      if (park) throw error;
      ui.toast('游乐园暂时没能打开，请稍后再试', { kind: 'warn' }); // 多为离线或资源没下载完；finally 会送回小镇
    } finally {
      this._pendingParkPos = null;
      this.activePark = null;
      t.cine = oldCine;
      await ui.iris(async () => {
        if (t.zone === 'town') {
          t.pos.set(-12.5, 0, 18.5);
          t.player?.root.position.set(-12.5, 0, 18.5);
          if (t.player) t.player.root.rotation.y = Math.PI;
          t.momo?.root.position.set(-11.6, 0, 18.8);
        }
        app.setView(t);
        t.camSnap = true;
      });
      t.setModal(false);
      ui.showHUD(true);
      ui.refreshAll();
      this.busy = false;
      save();
    }
  },

  // ——— 衣橱 ———
  async openWardrobe(mode) {
    const pending = ui._pendingModalBack;
    if (pending) delete ui._pendingModalBack;
    const parentBack = ui._closingModalBack;
    if (parentBack) delete ui._closingModalBack;
    if (this.busy || this.town.decor.active) return;
    const onBack = pending
      ? (parentBack && typeof parentBack.onBack === 'function' && parentBack.backLabel !== pending.backLabel
        ? () => ui.withBack(parentBack.onBack, parentBack.backLabel, pending.onBack)
        : pending.onBack)
      : null;
    this.wardrobe._returnBack = onBack ? { onBack, backLabel: pending.backLabel || "上一页" } : null;
    this.cancelGuidance();
    this.busy = true;
    this.town.setModal(true);
    ui.showHUD(false);
    await ui.iris(async () => {
      app.setView(this.wardrobe);
      this.wardrobe.open(mode);
    });
    ui.tutorial('wardrobe', false, { valid: () => this.wardrobe.active });
  },
  async closeWardrobe(opts = {}) {
    const ret = this.wardrobe._returnBack;
    this.wardrobe._returnBack = null;
    const validReturn = !opts?.skipReturn && this.wardrobe.saveIdentity === S;
    this.cancelGuidance();
    this.wardrobe.commit();
    await ui.iris(async () => {
      app.setView(this.town);
      this.town.camSnap = true;
    });
    this.town.setModal(false);
    ui.showHUD(true);
    ui.refreshAll();
    this.busy = false;
    checkQuest();
    if (validReturn && typeof ret?.onBack === 'function') ret.onBack(); else if (!ui.modals && ui.wardrobeBtn && !ui.wardrobeBtn.disabled) ui.wardrobeBtn.focus({ preventScroll: true });
  },

  // ——— 家园 ———
  async buildIslandAction(action, beforeDepart) {
    const t = this.town, source = S, zone = t.zone;
    if (this.busy || t.decor.active) return { ok: false };
    const returning = action === 'return';
    const dock = returning ? BUILD_DOCK : BUILD_HOME_DOCK;
    if (zone !== (returning ? 'build' : 'home') || Math.hypot(t.pos.x - dock.x, t.pos.z - dock.z) > 5) {
      ui.toast(returning ? '先走到海风岛岸边的小船旁' : '先到后院西边的小船旁'); return { ok: false };
    }
    const result = returning ? { ok: true, depart: true, patch: {} } : advanceBuildQuest(S, action);
    if (!result.ok) { ui.toast(result.error, { kind: 'warn' }); return result; }
    if (result.changed) {
      const previous = Object.fromEntries(Object.keys(result.patch).map(k => [k, S[k]]));
      Object.assign(S, result.patch);
      if (!flushSave()) {
        Object.assign(S, previous); ui.toast('进度暂未保存成功，请检查设备存储后再试', { kind: 'warn' }); return { ok: false };
      }
      if (result.patch.decor) bus.emit('decorChanged');
      bus.emit('quest'); ui.refreshAll();
    }
    if (!result.depart) return result;
    this.busy = true;
    this.cancelGuidance();
    const oldCine = t.cine;
    try {
      beforeDepart?.(); t.setModal(true);
      t.cine = (_time, _dt, camera) => {
        const view = t.buildIslandPort.travelView();
        if (view) { camera.position.copy(view.position); camera.lookAt(view.target); }
      };
      const arrived = await t.buildIslandPort.travel(zone);
      if (!arrived || S !== source || t.zone !== zone) return { ok: false, depart: true };
      t.cine = oldCine;
      await ui.iris(() => {
        if (S !== source || t.zone !== zone) return;
        if (returning) t.setZone('home', BUILD_HOME_DOCK.x + 1, BUILD_HOME_DOCK.z);
        else t.setZone('build', BUILD_SPAWN.x, BUILD_SPAWN.z);
      });
      if (S !== source) return { ok: false, depart: true };
      if (S.settings.track === 'build-travel' || S.settings.track === 'build-island') {
        // 乘船会自动结束码头追踪，玩家另外在地图上选的目的地仍然有效。
        const marker = ui._tempGuide;
        if (marker?.source === source && marker.track === S.settings.track) marker.track = 'homestead';
        S.settings.track = 'homestead';
        save();
      }
      ui.toast(returning ? '回到后院了' : result.rewards ? '海风岛已解锁，入门建材已放入仓库！' : '欢迎回到海风工坊岛', { life: 4200 });
      ui.refreshAll();
      return result;
    } finally { t.cine = oldCine; this.busy = false; t.setModal(ui.modals > 0); }
  },
  async travel(zone) {
    if (this.busy || this.town?.decor?.active) return;
    if (zone === 'build') return this.buildIslandAction('depart');
    if (this.town.zone === 'build') return this.buildIslandAction('return');
    this.cancelGuidance();
    this.busy = true;
    this.town.setModal(true);
    let moved = false;
    await ui.iris(async () => { moved = this.town.setZone(zone) !== false; });
    this.town.setModal(false);
    this.busy = false;
    if (!moved) return;
    ui.toast(zone === 'home' ? '来到了后院' : zone === 'house' ? '回到了小屋' : '来到了花愿小镇');
    if (zone === 'house') ui.tutorial('house');
    // 第一次进后院时，几步之外走进菜地还会弹「种田」引导（引导任务正是种地）：两段相隔几秒连播太累，
    // 先只放更有用的种田引导，后院风景介绍留到下次进后院
    if (zone === 'home' && (tutorialRead('farm') || S.settings?.tutorialSeen?.farm)) ui.tutorial('yard');
  },
  // 去一个指定位置（额外的室内区域用）
  async travelTo(zone, x, z, msg) {
    if (this.busy || this.town?.decor?.active) return;
    if (zone === 'build' || this.town.zone === 'build') { ui.toast('请从岸边的小船往返海风工坊岛'); return; }
    this.cancelGuidance();
    this.busy = true;
    this.town.setModal(true);
    let moved = false;
    await ui.iris(async () => { moved = this.town.setZone(zone, x, z) !== false; });
    this.town.setModal(false);
    this.busy = false;
    if (!moved) return;
    if (msg) ui.toast(msg);
  },
  async openDecor() {
    if (ui._pendingModalBack) delete ui._pendingModalBack; if (ui._closingModalBack) delete ui._closingModalBack;
    if (this.busy || !this.town.canDecorate || this.town.decor.active) return;
    this.cancelGuidance();
    this.town.decor.enter();
    ui.tutorial('decor', false, { valid: () => this.town.decor.active });
  },
  upgradeHouse(done, offer = homeUpgradeOffer('house')) {
    const result = commitHomeUpgrade('house', offer, this.town.decor);
    if (result?.error) return ui.toast(result.error, { kind: 'warn' });
    if (!result || S !== result.source) return;
    const { next } = result;
    done?.();
    audio.sfx('fanfare');
    this.town.rebuildHouse();
    const hh = this.town.townHouseHolder;
    hh.scale.setScalar(0.01);
    tween({ dur: 0.9, ease: ease.outElastic, update: (k) => hh.scale.setScalar(Math.max(0.01, k)) });
    fx.confetti(this.town.scene, this.town.pos.clone().setY(3), 60);
    ui.toast(`新家落成：${next.name}！`, { kind: 'quest', life: 3600 });
    ui.refreshBeauty();
    checkQuest();
  },
  // 扩建院子：栅栏向外推，荒地变成可以布置的草地
  async upgradeYard(done, offer = homeUpgradeOffer('yard')) {
    const result = commitHomeUpgrade('yard', offer, this.town.decor);
    if (result?.error) return ui.toast(result.error, { kind: 'warn' });
    if (!result || S !== result.source) return;
    const { source, next } = result, t = this.town;
    done?.();
    const onIsland = t.zone === 'build';
    if (!onIsland && t.zone !== 'home') await this.travel('home');
    if (S !== source || this.town !== t || visitLocked()) return;
    audio.sfx('fanfare');
    t.rebuildYard(!onIsland);
    t.decors.home.rebuildGrid();
    t.act('cheer', 1.1);
    fx.confetti(t.scene, t.pos.clone().setY(3), 70);
    const message = onIsland ? '后院已扩建，乘船返航后查看。' : `院子扩建完成：${next.name}！可布置的范围变大了`;
    ui.toast(message, { kind: 'quest', life: 4000 });
    ui.refreshBeauty();
    checkQuest();
    checkAch();
  },
  sellCrops(offer = cropSaleOffer(cropMarket(), 'all'), confirmed = false) {
    if (visitLocked() || globalThis.__nuannuanDecorTransaction) return;
    if (!offer) {
      audio.sfx('error');
      ui.toast('背包里还没有作物，先去菜地收获吧', { kind: 'warn' });
      return;
    }
    const sale = commitCropSale(offer, confirmed);
    if (!sale) { ui.toast('价格、库存或预留材料有变化，请核对新报价。'); return; }
    this.town.act('cheer', 0.9);
    ui.flyCoins(app.width / 2, app.height / 2, Math.min(12, 4 + sale.quantity));
    ui.float({ sx: app.width / 2, sy: app.height / 2 - 30, text: `+${fmt(sale.coins)}`, cls: 'coin big' });
    return sale;
  },
  wish() {
    if (!spend(5)) return;
    const t = this.town, source = S;
    t.face(6, 4);
    t.act('wave', 1);
    audio.sfx('water');
    fx.hearts(t.scene, new THREE.Vector3(6, 3.4, 4), 8);
    fx.sparkle(t.scene, new THREE.Vector3(6, 2.2, 4), 14, ['#9be0f0', '#ffffff', '#ffd24f']);
    // 彩蛋：七弦说的秘密是真的——每到第七次许愿，喷泉一定回礼。奖励与扣款同步入账，防关页丢失或切档串档。
    const seventh = ((S.stats.wishes || 0) + 1) % 7 === 0;
    const lucky = !seventh && Math.random() < 0.18;
    stat('wishes');
    if (seventh) {
      addCoins(77, 'wish');
      stat('egg_seven');
      flushSave();
      setTimeout(() => { if (S !== source) return; audio.sfx('fanfare'); fx.confetti(t.scene, new THREE.Vector3(6, 3.6, 4), 50); ui.toast('第七次许愿——喷泉回赠了 77 噗灵！', { kind: 'quest', icon: coinIco(), life: 3800 }); }, 700);
    } else if (lucky) {
      addCoins(40, 'wish');
      flushSave();
      setTimeout(() => { if (S !== source) return; audio.sfx('coin'); ui.toast('喷泉回赠了 40 噗灵！', { icon: coinIco() }); }, 700);
    } else { flushSave(); ui.toast(pick(WISHES)); }
  },
};

async function boot() {
  load();
  const recoveredCafe = S.cafeSpecials?.pending ? applyCafeSpecialAction({ type: 'recover' }) : null;

  // iPhone 上双指捏合会缩放整个网页：拦掉（游戏里的捏合缩放是自己处理的）
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  app.init(document.getElementById('stage'));
  installLandscapeGate(app);
  audio.setVolumes(S.settings.music, S.settings.sfx);
  game.town = new Town();
  // 衣橱有自己的 3D 场景与两个角色（约 170 个网格），第一次打开时才建；读法不变，测试可直接替换
  let wardrobe = null;
  Object.defineProperty(game, 'wardrobe', { configurable: true, get: () => (wardrobe ??= new Wardrobe(game)), set: (next) => { wardrobe = next; } });
  ui.init(game);
  // 完成归属确认与恢复后再启动后台账号同步。
  await recoverVisitBackup({ ui, game });
  if (recoveredCafe?.message) ui.toast(recoveredCafe.message, { kind: recoveredCafe.ok ? 'quest' : 'warn' });
  installDiagnostics({ app, ui, bus, account, saveInfo: saveDiagnostics, localPlay: LOCAL_PLAY });

  bus.on('openShop', (id, options = { fromPlayer: true }) => game.openShop(id, options));
  bus.on('openBoutique', () => game.openWardrobe('shop'));
  bus.on('openHome', () => !game.busy && ui.homePanel());
  bus.on('buildIslandPanel', (opts) => !game.busy && !game.town?.decor?.active && buildIslandPanel(game, opts));
  bus.on('travel', (z) => game.travel(z));
  bus.on('openCloset', () => game.openWardrobe('closet'));
  bus.on('openRecycle', () => { if (!game.busy) ui.recyclePanel(); });
  // 弹窗会清掉行走目标。等人走到田边站定再讲播种，讲完按 E 才正对着田。
  bus.on('zone', (z) => ['farm','orchard'].includes(z) && ui.tutorial('farm', false, {
    valid: () => game.town.zone === 'home' && !game.town.decor.active, hold: () => !!game.town.moveTo,
  }));
  bus.on('wish', () => game.wish());
  bus.on('openYard', () => !game.busy && ui.homePanel());
  bus.on('shovelTree', async (rec) => {
    const t = game.town.farm.state(rec);
    if (!t || !t.tree) return;
    if (await ui.confirm('铲除果树', '铲掉这棵果树后，田会空出来，可以重新种或搬到别处。种树花的噗灵不会退回。', '铲除')) {
      if (game.town.farm.removeTree(rec)) ui.toast('果树已铲除，这块田可以搬动了');
    }
  });
  bus.on('openReq', (id) => !game.busy && ui.reqPanel(id));
  bus.on('openDye', (opts) => !game.busy && !game.town?.decor?.active && ui.dyePanel(opts && typeof opts === 'object' ? opts : null));
  let displayedSave = S, rebuildingSave = false;
  bus.on('reset', () => { displayedSave = S; });
  bus.on('beforeSave', () => {
    // 导入或恢复先换存档再刷新，卸载时旧场景不能覆盖新档的落点。
    if (displayedSave === S) game.captureLastPos();
  });
  bus.on('zoneChanged', () => { if (S.started && game.town?.camMode === 'play' && !visitLocked()) save(); });
  bus.on('req', () => { ui.refreshReqs(); game.town.refreshReqMarks(); });
  bus.on('stateReplaced', () => {
    game.cancelGuidance();
    // Rebind once per replacement; scene notifications must not replay rewards.
    if (displayedSave === S || rebuildingSave) return;
    displayedSave = S; rebuildingSave = true;
    try {
      if (S.cafeSpecials?.pending) {
        const recovery = applyCafeSpecialAction({ type: 'recover' });
        if (recovery.message) ui.toast(recovery.message, { kind: recovery.ok ? 'quest' : 'warn' });
      }
      for (const d of Object.values(game.town.decors)) d.reload();
      game.town.farm.refreshAll();
      game.town.rebuildHouse();
      game.town.rebuildYard();
      game.town.decors.home.rebuildGrid();
      if (game.town.zone === 'build' && (S.buildQuest?.stage !== 3 || S.buildQuest?.rewarded !== true)) game.town.setZone('home', BUILD_HOME_DOCK.x + 1, BUILD_HOME_DOCK.z);
      game.town.refreshOutfit();
      game.rebuildCommunity?.();
      ui.refreshAll();
      game.town.refreshReqMarks();
    } finally { rebuildingSave = false; }
  });
  // 昼夜时钟
  setInterval(() => ui.setClock(S.clock), 1000);
  setInterval(save, 15000);
  // 每 5 分钟自动存档一次（同时留一份备份）；小镇内仅右上角闪一下小图标，小游戏进行中不打扰
  setInterval(() => { if (S.started && autosave() && app.view === game.town) ui.toast('', { kind: 'autosave-dot', life: 1400 }); }, 5 * 60 * 1000);
  audio.installRecovery();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { flushSave(); account.syncNow(); } });
  window.addEventListener('pagehide', () => { flushSave(); account.syncNow(); });
  // 云同步与本机自动存档分开节流，避免每 15 秒的本地保存都上传完整存档。
  setInterval(() => { if (S.started) account.syncNow(); }, 30 * 1000);

  app.isUiOpen = () => ui.modals > 0 && app.modalThrottled !== false;
  app.setView(game.town);
  game.town.camSnap = true;
  ui.showTitle();
  // 先让游戏按本机存档启动，再后台恢复登录并处理云端冲突，不阻塞首屏 WebGL。
  account.restore().then(async (profile) => {
    if (!profile) return;
    try {
      const result = await account.prepareSync();
      ui.handleSyncResult(result);
    } catch (error) {
      ui.toast(`云同步暂不可用：${error.message || '请检查服务器'}`, { kind: 'warn', life: 5000 });
    }
  });
  game.registerGame = (id, spec) => { GAMES[id] = spec; kernel.registerDomain(`game:${id}`, { name: SHOPS[id]?.name || id, entry: spec.entry || id }); };
  for (const [id, spec] of Object.entries(GAMES)) kernel.registerDomain(`game:${id}`, { name: SHOPS[id]?.name || id, entry: spec.entry || id });
  for (const [id, name] of [
    ['domain:core-shared', '核心微内核与纯规则契约'],
    ['domain:world-models', '3D大世界、光影与模型资产'],
    ['domain:homestead-decor', '家园建造、装修与居家交互'],
    ['domain:workshops', '六大常驻工坊与胡闹厨房'],
    ['domain:dye-park', '奇想染坊与星梦海湾游乐园'],
    ['domain:ui-wardrobe', '全局UI壳层与3D衣橱搭配'],
    ['domain:live-story-fun', '小镇日常、居民剧场与休闲互动'],
    ['domain:net-server-admin', '联机网络、云存档与运营工作台'],
  ]) kernel.registerDomain(id, { name });
  installLive(game, ui); // 新系统默认启用，所有状态来自真实存档
  installCompanionEvents(game, ui);
  installCommunity(game, ui);
  installHomeInteractions(game, ui);
  installHomestead(game, ui);
  installVisit(game, ui);
  installDye(game, ui);
  installCleanScreenshot(game, ui);
  // 小玩具没有自己的设置面板，在真正互动时介绍；快速重复点击只预约一次动作。
  for (const it of game.town.inter.filter(it => ['capsule','musicbox','shroom','fortune','fountain'].includes(it.id))) {
    const act = it.act; let waiting = false;
    it.act = () => {
      if (tutorialRead('fun')) return act();
      if (waiting) return;
      waiting = true;
      const source = S, flow = game._tutorialFlow;
      ui.tutorial('fun', false, { valid: () => game.town.zone === 'town' && game.town.camMode === 'play' && !game.busy }).then(r => {
        if (r.completed && S === source && flow === game._tutorialFlow && app.view === game.town && game.town.zone === 'town' && game.town.camMode === 'play' && !game.busy) act();
      }).finally(() => { waiting = false; });
    };
  }
  game.town.seasons.scanTrees(game.town.scene);
  window.__game = game; // 调试用

  // 只有全部初始化成功后才移除启动遮罩。此前这里在 120ms 后无条件移除，
  // 慢设备或后续模块出错时会留下空白页面，用户也看不到真正的错误。
  const bootEl = document.getElementById('boot');
  if (bootEl) {
    bootEl.classList.add('out');
    setTimeout(() => bootEl.remove(), 700);
  }
}

boot().catch((e) => {
  console.error(e);
  window.__showBootError?.('启动失败：' + (e.message || '未知错误'), true);
  const el = document.querySelector('#boot p');
  if (el) el.textContent = '启动失败：' + (e.message || '未知错误');
});
