// 甜心咖啡屋：多订单时间管理（玩法参考 Cooking Fever / Diner Dash）。
// 整店阳光花房堂食空间建模：内吧台萃饮师 P1 + 堂食跑堂侍应 P2，客人进店上桌点单，支持黄金温度接力上桌。
import { THREE, cbox, cyl, group, mat, disposeSceneResources } from '../core/kit.js';
import { Character, randomNpcLook } from '../models/character.js';
import { FOODS, FOOD_BUILD } from '../models/items.js';
import { MiniGame } from './common.js';
import { buildCafeStations, mountCafeStations, cafeStationScreenPoint } from './cafe-stations.js';
import { syncCafeStock, syncCafeTray, syncCafeTools, tickCafeCounter, tapCafeCounter, dropCafeCounter, counterFloat, AISLE } from './cafe-counter.js';
import { S, bus, addCoins, flushSave, visitLocked } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, rand, randInt, pick, angleLerp, clamp, squashPulse } from '../core/util.js';
import { foodIco } from '../core/icons.js';
import { ui } from '../ui/ui.js';
import { createDish, animateDish } from '../models/homestead.js';
import { fullShelfInterval } from '../shared/endless-slices.js';
import { parseDishKey } from '../shared/homestead.js';
import { CAFE_SPECIALS, CAFE_STYLES, getCafeSpecials } from '../shared/cafe-specials.js';
import { applyCafeSpecialAction } from '../core/cafe-specials-actions.js';
import { cafeDishIcon } from '../live/cafe-specials-panel.js';
import {
  KEYS, SLOTS, TZ, TABLE_N, FRONT_LANE, BACK_LANE, SIDE_LANE_X, seatZ, isBackRow, BREW, FLAVORS, flavorName, MIN_FEATURED, REGULARS, REST, DINING_TIME,
  CAFE_VARIANTS, MESS_NEED, MESS_AUTO_COOP, ROLE_KEY, CAFE_VARIANT_BY_STAGE, buildCafeScene, applyCafeVariantScene, placeCafeServedDishes, dropCafePile,
  makeCafeMess, mountCafeHud, pickCafeFlavor, renderCafeFlavors, cafeBrewNeedMul, cafeSnackNeedMul, cafePlanSummary, cafeForecastText, openCafePlan,
  closeCafePlan, toggleCafePlan, toggleCafeFeatured, chooseCafeStockPlan, applyCafeStockPlan, renderCafePlan, pickCafeOrderFood, readCafeThemePref,
  getCafeThemeDef, setCafeTheme, applyCafeThemeDecor, chooseCafeWave, getCafeWaveText, renderCafeWave, markCafePriority, syncCafePriority, getCafeTableState,
  beginCafeDining, updateCafeTableSignals, swapCafeRoles, renderCafeRoles, applyCafeCamera, toggleCafeCoopView, onCafeCoopToggle, showCafeBubble,
  buildCafeResultLines, setCafeAiStrategy, getCafeAiCustomerValue, getCafeAiCandidates, sortCafeAi, pickCafeAiCustomer, pickCafeAiPile, updateCafeServerMark,
  updateCafeAiTarget, renderCafeAi, runCafePartnerServe,
} from '../live/cafe-scene-and-ai.js';

export const CAFE_TOPPINGS = Object.freeze([
  { id: 'caramel', name: '焦糖淋酱', ico: '🍯', color: '#f0a53a' },
  { id: 'cream', name: '雪顶奶油', ico: '🍦', color: '#fff8ee' },
  { id: 'matcha', name: '宇治抹茶粉', ico: '🍵', color: '#6fcf9f' },
]);

export const CAFE_STAGE_DIRECTORS = Object.freeze({
  1: { n: 1, name: '晨间第一杯', topping: 'caramel', trial: { title: '招待 3 位堂食客人', metric: 'served', target: 3, reward: 16 } },
  2: { n: 2, name: '阳光四桌下午茶', topping: 'cream', trial: { title: '完成 1 次拉花或顶料精修', metric: 'craftCount', target: 1, reward: 18 } },
  3: { n: 3, name: '街角外带闪送', topping: 'caramel', trial: { title: '外带窗口达成 ×3 连击', metric: 'maxCombo', target: 3, reward: 20 } },
  4: { n: 4, name: '午后焦糖玛奇朵', topping: 'caramel', trial: { title: '送出 2 份特调顶料餐品', metric: 'toppingServed', target: 2, reward: 22 } },
  5: { n: 5, name: '闺蜜茶叙雅座', topping: 'matcha', trial: { title: '招待 4 位下午茶客人', metric: 'served', target: 4, reward: 24 } },
  6: { n: 6, name: '极速通勤窗口', topping: 'cream', trial: { title: '外带窗口招待 5 位客人', metric: 'served', target: 5, reward: 25 } },
  7: { n: 7, name: '露台黄金接力', topping: 'matcha', trial: { title: '完成 2 次拉花或顶料精修', metric: 'craftCount', target: 2, reward: 26 } },
  8: { n: 8, name: '甜品鉴赏沙龙', topping: 'cream', trial: { title: '送出 3 份特调顶料餐品', metric: 'toppingServed', target: 3, reward: 28 } },
  9: { n: 9, name: '黄昏外带高峰', topping: 'caramel', trial: { title: '达成 ×4 连击', metric: 'maxCombo', target: 4, reward: 30 } },
  10: { n: 10, name: '星夜花房晚茶', topping: 'matcha', trial: { title: '送出 2 份特调顶料餐品', metric: 'toppingServed', target: 2, reward: 32 } },
  11: { n: 11, name: '名媛双层茶会', topping: 'cream', trial: { title: '完成 3 次拉花或顶料精修', metric: 'craftCount', target: 3, reward: 35 } },
  12: { n: 12, name: '主理人冠军大赏', topping: 'caramel', trial: { title: '招待 6 位客人冲刺金杯', metric: 'served', target: 6, reward: 40 } },
});

function paysDriveThru(opts) {
  if (LOCAL_PLAY || opts?.net || opts?.practice || opts?.camp != null) return false;
  return ['level', 'endless'].includes(opts?.mode || 'level');
}

export class CafeGame extends MiniGame {
  constructor(game) {
    super(game, 'cafe', { duration:75, fov:39 });
    this.variantId = CAFE_VARIANT_BY_STAGE(this.stage, this.endless);
    this.variant = CAFE_VARIANTS[this.variantId];
    this.cafeSource = S;
    const selection = game.playOpts?.cafeSpecials || { style: 'teatime', recipeId: null };
    const begun = applyCafeSpecialAction({ type: 'begin', style: selection.style, recipeId: selection.recipeId }, this.cafeSource);
    if (!begun.ok) throw new Error(begun.message);
    this.cafeSession = begun.sessionId;
    this.cafeStyle = begun.style;
    this.signature = CAFE_SPECIALS.find((item) => item.id === begun.recipeId) || null;
    this.signatureDish = parseDishKey(begun.dishKey);
    this.signatureServed = 0; this.regularAdvanced = false; this.regularSpawned = false; this.breakfastPair = 0;
    const orderIds = this.cafeStyle === 'breakfast' ? ['coffee', 'donut', 'cake', 'tea', 'macaron', 'sundae'] : ['tea', 'cake', 'coffee', 'donut', 'macaron', 'sundae'];
    if (this.signature) {
      const partner = this.signature.id === 'milk_pudding' ? 'tea' : 'coffee';
      orderIds.splice(orderIds.indexOf(partner), 1); orderIds.unshift(partner);
    }
    const maxMenu = Math.min(6, 2 + this.lv);
    this.menu = orderIds.slice(0, maxMenu - (this.signature ? 1 : 0)).map((id) => FOODS.find((f) => f.id === id));
    if (this.signature) this.menu.push({ id: this.signature.id, name: this.signature.shortName, price: ({ milk_pudding: 10, cherry_yogurt: 11, egg_sandwich: 12 })[this.signature.id] });
    this.soldout = this.pickSoldOut();
    const avail = this.menu.filter((_, idx) => idx !== this.soldout);
    this.specialFood = this.signature ? this.menu.find((f) => f.id === this.signature.id) : pick(avail.length ? avail : this.menu);
    this.messy = Array(TABLE_N).fill(null); this.tidy = 1; this.wipes = 0;
    this.p1Hall = false;
    try { this.p1Hall = localStorage.getItem(ROLE_KEY) === 'p1hall'; } catch { /* 无本地存储时用默认分工 */ }
    this.tray = []; this.trayLatte = []; this.trayToppings = [];
    this.director = CAFE_STAGE_DIRECTORS[Math.max(1, Math.min(12, this.stage | 0 || 1))];
    this.toppingServed = 0;
    this.stock = this.menu.map(() => 2);
    this.brew = this.menu.map((f) => (BREW.has(f.id) ? { st: 'idle', t: 0 } : null));
    this.piles = Array(TABLE_N).fill(null);
    this.restock = this.menu.map(() => 0);
    this.featured = []; this.stockPlan = null;
    this.planOpen = false; this.planAuto = false; this.planLeft = 0; this.snacksTaken = 0;
    this.localPool = REGULARS
      .map((r) => ({ ...r, food: this.menu.find((f) => f.id === r.foodId) }))
      .filter((r) => r.food && this.menu.indexOf(r.food) !== this.soldout);
    this.localAt = [12, 30, 48]; this.localNext = 0; this.forceLocal = null; this.forecastShown = '';
    this.vaseBlooms = []; this.tableSigns = []; this.tableTags = [];
    this.tableTagState = Array(TABLE_N + 1).fill('');
    this.serverIdx = 1; this.theme = this.readThemePref();
    this.wave = null; this.waveLeft = 0; this.prioritySlot = null;
    this.lostReasons = { patience: 0, soldout: 0, wrong: 0 };
    this.servedCounts = {}; this.aiStrategy = 'urgent'; this.aiTargetSlot = null; this.aiShown = '';
    this.tableGroups = []; this.takeoutSpot = { x: 6.0, z: -0.9 };
    this.customers = []; this.spawnT = 0.3; this.served = 0; this.arrivals = 0;
    this.flavor = null; this.flavorHits = 0; this.flavorMiss = 0;
    this.latteCount = 0; this.relayCount = 0; this.hotRelayT = 0; this.freezeT = 0;
    this.napkinCharges = 0; this.sugarCd = 0; this.lost = 0;
    this.npcI = randInt(0, 5); this.steamT = 0;
    this.serverX = 3; this.serverZ = -0.55; this.serverTargetX = 3; this.serverTargetZ = -0.55; this.serverPoseT = 0;
    this.build();
    this.mount();
    this.stopCafeSource = bus.on('stateReplaced', () => this.onExit());
  }

  build() { buildCafeScene(this); buildCafeStations(this); }
  applyVariantScene(sc) { applyCafeVariantScene(this, sc); }

  mount() {
    mountCafeHud(this, CAFE_TOPPINGS);
    // 开局即固定资格，断线或移除练习标记不能把旧单变为本机收入。
    const credit = paysDriveThru(this.game.playOpts) ? (amount) => {
      if (!this.canServeDriveThru() || !paysDriveThru(this.game.playOpts)) return 0;
      if (this.net || this.isCamp || this.practice) return 0;
      addCoins(amount, 'cafeDriveThru');
      flushSave();
      return amount;
    } : null;
    mountCafeStations(this, credit);
    this.applyCamera();
    this.on(window, 'keydown', (e) => {
      if (!this.planOpen || !this.playing || ui.modals || e.isComposing) return;
      if (e.code === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        audio.sfx('tab');
        this.closePlan();
        return;
      }
      if (e.key === 'Tab') {
        const buttons = [...this.panelEl.querySelectorAll('button:not(:disabled)')].filter((el) => el.offsetWidth);
        const at = buttons.indexOf(document.activeElement);
        const next = at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        e.preventDefault();
        buttons[next]?.focus();
        return;
      }
      if (!/^(Digit[1-6]|Key[QWERTYBNCADFGX]|Arrow\w+|Enter|NumpadEnter|Space|Backspace)$/.test(e.code)) return;
      if (this.planAuto) this.closePlan();
      else if (e.code === 'KeyG' || !this.panelEl.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, { capture: true });
    this.on(window, 'keydown', (e) => {
      if (e.repeat || this.planOpen) return;
      const d = /^Digit([1-6])$/.exec(e.code);
      if (!this.playing || e.isComposing || e.defaultPrevented || ui.modals > 0) return;
      if (e.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer],[data-cafe-setup]')) return;
      if (d) this.add(Number(d[1]) - 1);
      if (e.code === 'KeyB') { e.preventDefault(); this.applyTopping(); return; }
      if (e.code === 'KeyN') { e.preventDefault(); this.foldNapkin(); return; }
      if (this.coop) {
        if (e.code === 'KeyC') { e.preventDefault(); this.toggleCoopView(); return; }
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); this.stepServer(-1); }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); this.stepServer(1); }
        if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); this.stepRow(); }
        if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'ArrowDown' || e.code === 'KeyF') && !((e.code === 'Enter' || e.code === 'NumpadEnter') && e.target?.closest?.('button,[role="button"]'))) { e.preventDefault(); this.serveHere(); }
        if (e.code === 'KeyX') this.clear();
        return;
      }
      const k = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY'].indexOf(e.code);
      if (k >= 0) this.tapGuest(k);
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.stepServer(-1);
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.stepServer(1);
      if ((e.code === 'Space' || e.code === 'Enter') && !e.target?.closest?.('button,[role="button"]')) { e.preventDefault(); this.smartServe(); }
      if (e.code === 'KeyX' || e.code === 'Backspace') this.clear();
    });
  }

  onResize() { this.applyCamera(); }
  applyStageTools() { super.applyStageTools(); syncCafeTools(this); }
  floatAt(v3, text, cls) {
    const digits = counterFloat(text, cls);
    return digits ? super.floatAt(v3, digits, cls) : undefined;
  }
  pickFlavor(id) { pickCafeFlavor(this, id); }
  renderFlavors() { renderCafeFlavors(this); }
  planLocked() { return this.served > 0 || this.snacksTaken > 0; }
  featuredActive() { return this.featured.length >= MIN_FEATURED; }
  get brewNeedMul() { return cafeBrewNeedMul(this); }
  get snackNeedMul() { return cafeSnackNeedMul(this); }
  planSummary() { return cafePlanSummary(this); }
  forecastText() { return cafeForecastText(this); }
  openPlan(auto = false) { openCafePlan(this, auto); }
  closePlan() { closeCafePlan(this); }
  togglePlan() { toggleCafePlan(this); }
  toggleFeatured(id) { toggleCafeFeatured(this, id); }
  chooseStockPlan(id) { chooseCafeStockPlan(this, id); }
  applyStockPlan() { applyCafeStockPlan(this); }
  renderPlan() { renderCafePlan(this); }
  pickSoldOut() {
    if (this.modifier?.id !== 'soldout') return -1;
    const last = this.menu.length - (this.signature ? 2 : 1);
    const index = randInt(0, last);
    // 当天的招牌菜可能占掉一个饮品位。饮品主题至少得留一台能用的机器。
    if (!this.shiftTheme || this.menu.some((f, i) => i !== index && BREW.has(f.id))) return index;
    return this.menu.findIndex((f, i) => i <= last && !BREW.has(f.id));
  }
  pickOrderFood(list) { return pickCafeOrderFood(this, list); }
  readThemePref() { return readCafeThemePref(); }
  themeDef() { return getCafeThemeDef(this); }
  setTheme(id, persist = true) { setCafeTheme(this, id, persist); }
  applyThemeDecor(theme) {
    applyCafeThemeDecor(this, theme);
    this.refreshShopSky();
  }
  chooseWave() { chooseCafeWave(this); }
  waveText() { return getCafeWaveText(this); }
  renderWave() { renderCafeWave(this); }
  markPriority(slot) { markCafePriority(this, slot); }
  clearPriority() { this.prioritySlot = null; this.syncPriority(); }
  syncPriority() { syncCafePriority(this); }
  tableState(slot) { return getCafeTableState(this, slot); }
  beginDining(c, dineT = DINING_TIME) { beginCafeDining(this, c, dineT); }
  updateTableSignals() { updateCafeTableSignals(this); }
  hallName() { return this.p1Hall ? 'P1' : 'P2'; }
  kitchenName() { return this.p1Hall ? 'P2' : 'P1'; }
  swapRoles() { swapCafeRoles(this); }
  renderRoles() { renderCafeRoles(this); }
  applyCamera() { applyCafeCamera(this); }
  toggleCoopView() { toggleCafeCoopView(this); }
  onCoopToggle() { onCafeCoopToggle(this); }

  serverSlot() {
    const tables = this.variant.tables;
    return tables.includes(this.serverIdx) ? this.serverIdx : tables[0];
  }
  serveHere() {
    if (!this.playing) return;
    const slot = this.serverSlot();
    if (this.piles[slot]) { this.collect(slot); return; }
    if (this.messy[slot] && !this.customers.some((x) => x.slot === slot && x.state === 'wait')) { this.wipe(slot); return; }
    this.serve(slot);
  }
  stepServer(dir) {
    if (!this.playing) return;
    const tables = this.variant.tables;
    if (this.coop && !this.coopTheaterView) dir = -dir;
    const curIdx = Math.max(0, tables.indexOf(this.serverSlot()));
    this.walkServerTo(tables[clamp(curIdx + dir, 0, tables.length - 1)]);
  }
  stepRow() {
    if (!this.playing) return;
    const tables = this.variant.tables, other = (this.serverSlot() + 3) % TABLE_N;
    if (tables.includes(other)) this.walkServerTo(other);
  }
  walkServerTo(slot) {
    this.serverIdx = slot;
    this.serverTargetX = SLOTS[slot];
    this.serverTargetZ = this.variantId === 'takeout' ? this.takeoutSpot.z - 0.15 : TZ[slot] + 0.77;
    if (this.piles[slot]) this.collect(slot);
    this.updateServerMark();
  }

  foodIcon(id) {
    return id === this.signature?.id ? cafeDishIcon(id, this.signatureDish?.quality, this.signatureDish?.variant) : foodIco(id);
  }
  buildFood(id) {
    if (id !== this.signature?.id) return FOOD_BUILD[id]();
    const wrapper = group();
    const dish = createDish(id, { quality: this.signatureDish?.quality || 'normal', variant: this.signatureDish?.variant === 'milky' ? 'milk' : 'base' });
    dish.scale.setScalar(1.6);
    wrapper.add(dish);
    return wrapper;
  }
  serviceText() {
    const name = CAFE_STYLES.find((style) => style.id === this.cafeStyle)?.name || '悠闲下午茶';
    return `${this.variant.ico}${this.variant.name} · ${name}${this.signature ? ` · ${this.signature.shortName}` : ''}`;
  }
  canServeDriveThru() {
    if (!this.playing || this.toolLocked('driveThru') || app.view !== this) return false;
    if (this.cafeSource !== S || visitLocked() || this.game.visitSession?.active) return false;
    return !globalThis.__nuannuanDecorTransaction;
  }
  closeCafeSession() {
    if (!this.cafeSession) return;
    const result = applyCafeSpecialAction({ type: 'end', sessionId: this.cafeSession }, this.cafeSource);
    if (result.ok) { this.cafeSession = null; this.cafeRefunded = result.refunded; }
    else ui.toast(result.message, { dedupeKey: 'cafe-session-save' });
  }
  cancelDrag() { if (typeof window !== 'undefined') window.dispatchEvent(new Event('blur')); this.worldEl?.querySelector?.('.touch-ghost')?.classList.add('hide'); }
  onExit() {
    this.cancelDrag(); this.stopCafeSource?.(); this.stopCafeSource = null;
    this.closeCafeSession(); super.onExit();
  }
  pulseHud(el, s = 1.08) {
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // 世界标签和订单由 transform 定位，临时动效不能覆盖位置，否则取杯时会跳到另一桌。
    el?.animate?.([{ transform: 'scale(1)' }, { transform: `scale(${s})` }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out', composite: 'add' });
  }

  smartServe() {
    if (!this.playing) return;
    if (this.tray.length) {
      const key = this.tray.slice().sort().join();
      const candidates = this.customers.filter((c) => c.state === 'wait' && c.soldWait === undefined && c.key === key);
      if (candidates.length) {
        candidates.sort((a, b) => a.patience - b.patience);
        this.serve(candidates[0].slot);
        return;
      }
    }
    const pileIdx = this.piles.findIndex((p) => !!p);
    if (pileIdx >= 0) { this.collect(pileIdx); return; }
    audio.sfx('error');
  }

  canMomoSkill() {
    return this.menu.some((_, i) => i !== this.soldout && (this.brew[i] ? this.brew[i].st !== 'ready' || this.brew[i].t > 0 : this.stock[i] < 3))
      || this.piles.some(Boolean) || this.customers.some((c) => c.state === 'wait' && c.patience < c.max);
  }
  onMomoSkill() {
    if (!this.playing || !this.canMomoSkill()) return false;
    this.menu.forEach((f, i) => {
      if (i === this.soldout) return;
      const br = this.brew[i];
      if (br) { br.st = 'ready'; br.t = 0; }
      else { this.stock[i] = 3; this.restock[i] = 0; }
    });
    this.syncStock();
    for (let i = 0; i < TABLE_N; i++) if (this.piles[i]) this.collect(i, false);
    for (const c of this.customers) {
      if (c.state === 'wait') {
        c.patience = Math.min(c.max, c.patience + c.max * 0.35);
        fx.hearts(this.scene, c.ch.root.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 4);
      }
    }
    this.floatAt(new THREE.Vector3(0, this.topY + 1.5, 0), '🐾 大喵拉花绝活：全满备货 + 耐心恢复！', 'good');
    return true;
  }

  removeTray(idx) {
    if (!this.playing || !this.tray[idx]) return;
    const removedId = this.tray.splice(idx, 1)[0];
    this.trayLatte.splice(idx, 1);
    if (this.trayToppings) this.trayToppings.splice(idx, 1);
    if (!this.trayLatte.some(Boolean)) this.cremaBoost = false;
    const menuIdx = this.menu.findIndex((f) => f.id === removedId);
    if (menuIdx >= 0 && !this.brew[menuIdx] && this.stock[menuIdx] < 3) { this.stock[menuIdx]++; this.syncStock(); }
    audio.sfx('remove');
    this.syncTray();
  }

  applyTopping(toppingId) {
    if (!this.playing || this.toolLocked('topping')) return false;
    if (!this.tray.length) {
      audio.sfx('error');
      return false;
    }
    if (!this.trayToppings) this.trayToppings = this.tray.map(() => null);
    let idx = this.tray.findIndex((_, i) => !this.trayToppings[i]);
    if (idx < 0) idx = this.tray.length - 1;
    const cur = this.trayToppings[idx];
    const nextIdx = toppingId ? Math.max(0, CAFE_TOPPINGS.findIndex((t) => t.id === toppingId)) : cur ? (CAFE_TOPPINGS.findIndex((t) => t.id === cur) + 1) % CAFE_TOPPINGS.length : 0;
    const chosen = CAFE_TOPPINGS[nextIdx] || CAFE_TOPPINGS[0];
    this.trayToppings[idx] = chosen.id;
    audio.sfx('pop', 3);
    this.showReceipt('淋酱', [`${chosen.name} · 小费 +20%`]);
    this.syncTray();
    squashPulse(this.sauceNodes[CAFE_TOPPINGS.indexOf(chosen)], 0.2, 0.26, 1);
    return true;
  }

  stageTrialStatus() {
    const d = this.director || CAFE_STAGE_DIRECTORS[Math.max(1, Math.min(12, this.stage | 0 || 1))] || CAFE_STAGE_DIRECTORS[1];
    const tr = d.trial || { title: '招待客人', metric: 'served', target: 3, reward: 20 };
    const m = tr.metric, goal = tr.target || 1;
    const cur = m === 'craftCount' ? (this.latteCount || 0) + (this.toppingServed || 0)
      : m === 'toppingServed' ? (this.toppingServed || 0)
      : m === 'maxCombo' ? (this.maxCombo || 0)
      : m === 'relay' ? (this.relayCount || 0)
      : m === 'terrace' ? (this.terraceServed || 0)
      : (this.served || 0);
    return { title: d.name, label: tr.title, cur, goal, bonus: tr.reward || 25, done: cur >= goal };
  }

  brewNeed() { return Math.max(0.85, 1.35 - this.lv * 0.06) * Math.pow(0.6, this.perks.restock || 0) * this.brewNeedMul; }
  restockNeed(i) {
    return (1.5 + i * 0.22 - this.lv * 0.06) * 0.75 * Math.pow(0.6, this.perks.restock || 0) * (this.cafeStyle === 'breakfast' ? 0.85 : 1) * this.snackNeedMul;
  }
  add(i) {
    if (!this.playing || !this.menu[i] || i === this.soldout) return;
    const br = this.brew[i];
    let isLatte = false;
    if (br) {
      if (br.st === 'idle') {
        br.st = 'brewing'; br.t = 0; audio.sfx('water');
        this.pulseHud(this.foodEls[i], 1.05);
        const st = this.brewStations[this.menu[i].id];
        if (st) squashPulse(st.root, 0.1, 0.24, 1);
        cafeStationScreenPoint.stepActionChain(this, 'brew');
      } else if (br.st === 'burnt') {
        br.st = 'idle'; br.t = 0; audio.sfx('remove');
      } else if (br.st === 'brewing') {
        if (br.t >= this.brewNeed() * 0.48 && this.tray.length < this.variant.trayMax) {
          br.st = 'ready'; br.t = 0; this.cremaBoost = true;
        } else { audio.sfx('error'); return; }
      } else if (this.tray.length >= this.variant.trayMax) {
        audio.sfx('error'); return;
      }
      this.syncStock();
      if (br.st !== 'ready') return;
      isLatte = br.t <= 3.5; br.st = 'idle'; br.t = 0;
      this.syncStock();
      if (isLatte) {
        this.latteCount++; this.hotRelayT = 3.5; audio.sfx('bell');
        this.pulseHud(this.foodEls[i], 1.08); this.pulseHud(this.serviceNote, 1.06);
        const st = this.brewStations[this.menu[i].id];
        if (st) { squashPulse(st.root, 0.08, 0.2, 1); fx.sparkle(this.scene, st.pos, 8, ['#ffd76a', '#ff9fbd', '#ffffff']); }
        this.showReceipt('黄金拉花', ['3.5 秒内上桌可接力']);
      }
    } else {
      if (this.tray.length >= this.variant.trayMax) return;
      if (this.stock[i] <= 0) { audio.sfx('error'); return; }
      this.stock[i]--; this.snacksTaken++;
      if (this.roleSwapBtn) this.roleSwapBtn.disabled = this.planLocked();
      this.syncStock(); this.pulseHud(this.foodEls[i], 1.05);
    }
    cafeStationScreenPoint.stepActionChain(this, 'brew');
    this.tray.push(this.menu[i].id);
    this.trayLatte.push(isLatte);
    if (this.trayToppings) this.trayToppings.push(null);
    audio.sfx('pop', this.tray.length + (isLatte ? 2 : 0));
    this.nikki.setPose('work'); squashPulse(this.nikki.root, 0.1, 0.22, 1.15); this.poseT = 0.28;
    this.nxTarget = this.foodStations[i].position.x < 0 ? -AISLE : AISLE;
    this.syncTray();
  }
  syncStock() {
    syncCafeStock(this);
    cafeStationScreenPoint.syncCupCraftStamp(this);
  }
  // 新手头几局第 1 关的「下一步」提示：盯着最着急的那位客人，告诉玩家现在该点哪里，并让那个按钮发光。
  // 这一局做成 4 单就收起；老玩家、无尽和联机不出现。
  coachStep() {
    const step = this.nextCoachStep();
    this.coachAim = step.aim || null; // 台面箭头指向哪里（cafe-counter.js 画）
    return step;
  }
  nextCoachStep() {
    const waiting = this.customers.filter((c) => c.state === 'wait' && c.soldWait === undefined);
    if (!waiting.length) return { text: this.customers.some((c) => c.state === 'dining') ? '客人正在用餐，等下一位入座…' : '等客人入座…', el: null };
    const c = waiting.reduce((a, b) => (a.patience <= b.patience ? a : b));
    const need = [...c.order], extra = [];
    for (const id of this.tray) { const k = need.indexOf(id); if (k >= 0) need.splice(k, 1); else extra.push(id); }
    const name = (id) => this.menu.find((f) => f?.id === id)?.name || '餐品';
    if (extra.length) return { text: `托盘里的「${name(extra[0])}」没人要：点一下绿色回收桶收走`, aim: { kind: 'bin' } };
    if (!need.length) return { text: '配齐了！点一下托盘或这桌客人，端上桌', el: c.el, aim: { kind: 'table', index: c.slot } };
    const i = this.menu.findIndex((f) => f?.id === need[0]), br = this.brew[i], aim = { kind: 'food', index: i }, n = name(need[0]);
    if (!br) return { text: `客人要「${n}」：点一下「${n}」放进托盘`, aim };
    if (br.st === 'brewing') return { text: `「${n}」冲泡中… 外圈变金色就再点一次取杯`, aim };
    if (br.st === 'ready') return { text: `「${n}」做好了！再点它一次，取到托盘上`, aim };
    if (br.st === 'burnt') return { text: `「${n}」放太久煮焦了：点一下倒掉，再重新冲`, aim };
    return { text: `客人要「${n}」：点一下「${n}」开始冲泡`, aim };
  }
  onStart() {
    this.syncStock(); this.chooseWave(); this.renderWave();
    this.setTheme(this.theme, false); this.renderAi();
    if (this.toolLocked('plan')) return;
    if (!this.endless && !this.net && !this.game.playOpts?.net && (S.shops.cafe.stage || 0) < 2) this.openPlan(true);
    else this.planToggleBtn.classList.add('hint');
  }
  clear() {
    if (!this.playing || !this.tray.length) return;
    this.tray.length = 0; this.trayLatte.length = 0;
    if (this.trayToppings) this.trayToppings.length = 0;
    this.cremaBoost = false; audio.sfx('remove'); this.syncTray();
  }
  syncTray() { syncCafeTray(this); }

  nextArrivalDelay() {
    const rush = this.modifier?.id === 'rush' && this.elapsed < 30;
    const pace = Math.max(2.4, (6.1 - this.lv * 0.4 - Math.min(this.elapsed, 75) * 0.02) / this.pressure) * (rush ? 0.5 : 1);
    const interval = rand(pace * 0.75, pace * 1.15) * (this.cafeStyle === 'teatime' ? 1.18 : 0.94) * this.variant.pace;
    const pair = this.shiftTheme?.id === 'morning' && this.variant.tables.length > 1;
    const gap = pair ? (this.arrivals % 2 ? 0.38 : 1.62) : 1;
    return interval * gap * (this.shiftTheme?.pace || 1);
  }
  spawn() {
    const used = new Set(this.customers.filter((c) => c.state !== 'out').map((c) => c.slot));
    this.piles.forEach((p, i) => p && used.add(i));
    this.messy.forEach((m, i) => m && used.add(i));
    const free = this.variant.tables.filter((s) => !used.has(s));
    if (!free.length) return false;
    const regularSlot = [1, 0, 2].find((s) => free.includes(s));
    const slot = this.signature && !this.regularSpawned && regularSlot !== undefined ? regularSlot : pick(free);
    const elapsed = this.elapsed;
    const regular = !!this.signature && !this.regularSpawned;
    const local = regular ? null : this.forceLocal || null;
    const available = this.menu.filter((_, index) => index !== this.soldout);
    const drinks = available.filter((food) => BREW.has(food.id));
    const meals = available.filter((food) => !BREW.has(food.id));
    let order;
    if (regular) {
      this.regularSpawned = true;
      const partner = this.signature.id === 'milk_pudding' ? 'tea' : 'coffee';
      const drink = drinks.find((food) => food.id === partner) || drinks[0];
      order = this.variantId === 'takeout' ? [this.signature.id]
        : (this.cafeStyle === 'breakfast' || this.signature.id === 'egg_sandwich') && drink ? [drink.id, this.signature.id] : [this.signature.id];
    } else if (local) {
      const fav = local.food.id;
      const partners = this.menu.filter((f, index) => f.id !== fav && index !== this.soldout);
      order = this.variantId !== 'takeout' && this.localNext > 0 && partners.length && Math.random() < 0.5 ? [fav, this.pickOrderFood(partners).id] : [fav];
    } else if (this.wave && this.waveLeft > 0) {
      const items = this.wave.items.filter((id) => this.menu.some((f, idx) => f.id === id && idx !== this.soldout));
      const n = this.variantId === 'takeout' ? 1 : Math.max(1, Math.min(items.length, elapsed < 12 ? 1 : 2));
      order = Array.from({ length: n }, (_, i) => items[i % items.length]);
      this.waveLeft = Math.max(0, this.waveLeft - 1);
      this.renderWave();
    } else if (this.shiftTheme && drinks.length) {
      order = [this.pickOrderFood(drinks).id];
      if (this.shiftTheme.id === 'rain' && this.variantId !== 'takeout' && meals.length) {
        order.push(this.pickOrderFood(meals).id);
      }
    } else if (this.variantId !== 'takeout' && this.cafeStyle === 'breakfast' && drinks.length && meals.length) {
      this.breakfastPair++;
      order = [this.pickOrderFood(drinks).id, this.pickOrderFood(meals).id];
    } else if (this.variantId !== 'takeout' && this.cafeStyle === 'teatime' && elapsed > 10 && drinks.length && meals.length && Math.random() < 0.7) {
      order = [this.pickOrderFood(drinks).id, this.pickOrderFood(meals).id];
    } else if (this.variantId === 'takeout') {
      order = [this.pickOrderFood(available).id];
    } else {
      const maxN = elapsed < 12 ? 1 : this.cafeStyle === 'teatime' ? 2 : 3;
      const n = Math.min(maxN, Math.random() < 0.35 ? 1 : Math.random() < 0.6 ? 2 : 3);
      order = Array.from({ length: n }, () => this.pickOrderFood(this.menu).id);
    }
    const n = order.length;
    const ch = new Character(randomNpcLook(regular ? 0 : this.npcI++));
    ch.root.scale.setScalar(1.25);
    ch.root.position.set(12.4, 0, -3.1);
    this.scene.add(ch.root);
    const vip = !regular && !local && (this.modifier?.id === 'vip' || (elapsed > 10 && Math.random() < 0.15));
    const critic = !regular && !local && !vip && elapsed > 14 && Math.random() < 0.14;
    const hurry = !regular && !local && !vip && !critic && elapsed > 8 && Math.random() < 0.14;
    const patience = (22.5 - this.lv * 0.8 + n * 4) * (vip ? 0.78 : hurry ? 0.82 : 1)
      * (1 + this.fx('bubble')) * (this.cafeStyle === 'teatime' ? 1.22 : 1.04) * this.variant.patience * (this.shiftTheme?.patience || 1);
    if (vip || critic) {
      const gm = mat(critic ? '#ff9fbd' : '#ffd76a', { rough: 0.3, metal: 0.5 });
      const cr = group(0, 0.72, 0, cyl(0.2, 0.2, 0.09, gm, 0, 0, 0, { seg: 12 }));
      for (let k = 0; k < 5; k++) cr.add(cbox(0.08, 0.14, 0.08, gm, Math.sin(k * 1.257) * 0.15, 0.13, Math.cos(k * 1.257) * 0.15, { r: 0.02 }));
      ch.head.add(cr);
    }
    const want = this.flavor && Math.random() < 0.45 ? pick(FLAVORS).id : null;
    const path = this.variantId === 'takeout'
      ? [[this.takeoutSpot.x, -3.1], [this.takeoutSpot.x, this.takeoutSpot.z]]
      : isBackRow(slot)
        ? [[SIDE_LANE_X, FRONT_LANE], [SIDE_LANE_X, BACK_LANE], [SLOTS[slot], BACK_LANE], [SLOTS[slot], seatZ(slot)]]
        : [[SLOTS[slot], FRONT_LANE], [SLOTS[slot], seatZ(slot)]];
    const c = { ch, slot, order, vip, critic, hurry, local, regular, want, key: order.slice().sort().join(), state: 'in', patience, max: patience, path, el: null };
    cafeStationScreenPoint.assignArchetype(this, c);
    this.customers.push(c);
    this.arrivals++;
    if (local) { this.localNext++; this.forceLocal = null; this.renderPlan(); }
    if (this.planOpen && this.planAuto) this.closePlan();
    this.updateAiTarget();
    return true;
  }
  showBubble(c) { showCafeBubble(this, c); }
  leave(c, happy) {
    if (this.prioritySlot === c.slot) this.clearPriority();
    c.state = 'out';
    c.el?.remove();
    c.el = null;
    c.path = this.variantId === 'takeout'
      ? [[this.takeoutSpot.x, -3.1], [12.4, -3.1]]
      : isBackRow(c.slot)
        ? [[SLOTS[c.slot], BACK_LANE], [SIDE_LANE_X, BACK_LANE], [SIDE_LANE_X, FRONT_LANE], [12.4, FRONT_LANE]]
        : [[SLOTS[c.slot], FRONT_LANE], [-12.4, FRONT_LANE]];
    c.ch.setPose(happy ? 'cheer' : 'sad');
    c.hold = happy ? 0.7 : 0.3;
    this.updateAiTarget();
  }
  showReceipt(title, tags) {
    if (!this.receiptEl || !tags.length || this.dead || this.state !== 'play') return;
    this.receiptEl.textContent = [title, ...tags].join(' · '); // 只给读屏听；画面上的加成图标在桌上的小费牌里
    this.receiptEl.hidden = false;
    this.receiptUntil = this.elapsed + (tags.length > 2 ? 3 : 2.2);
  }
  // 订单牌、小费牌、抹布牌都立在自己那张桌的前沿（位置由 cafe-counter.js 按镜头算好）
  placeCard(el, slot) {
    const spot = this.tableCards?.[slot];
    if (el && spot) { el.style.left = spot.left; el.style.top = spot.top; el.style.setProperty('--card-max', spot.max); }
    return spot;
  }
  // 点桌子、客人或订单牌：托盘空着就把这桌标成优先，托盘有东西就上这桌；没人等就收小费或擦桌
  tapGuest(slot) {
    if (!this.playing) return;
    const c = this.customers.find((x) => x.slot === slot && x.state === 'wait' && x.soldWait === undefined);
    if (c && !this.tray.length) this.markPriority(slot); else this.serve(slot);
  }
  serve(slot) {
    if (!this.playing) return;
    const c = this.customers.find((x) => x.slot === slot && x.state === 'wait');
    if (!c) { if (this.customers.some((x) => x.slot === slot && x.state === 'dining')) return; if (this.piles[slot]) this.collect(slot); else this.wipe(slot); return; }
    if (c.soldWait !== undefined) return;
    const key = this.tray.slice().sort().join();
    if (key !== c.key) {
      audio.sfx('error'); this.lostReasons.wrong++;
      c.el.classList.remove('shake'); void c.el.offsetWidth; c.el.classList.add('shake');
      c.ch?.emote?.('question'); c.ch?.expression?.('sad', 1.1); this.nikki?.emote?.('sweat');
      c.patience -= 0.9; return;
    }
    if (this.signature && c.order.includes(this.signature.id)) {
      const result = applyCafeSpecialAction({ type: 'serve', sessionId: this.cafeSession, npcId: c.regular ? 'man' : undefined }, this.cafeSource);
      if (!result.ok) { ui.toast(result.message, { dedupeKey: 'cafe-session-save' }); return; }
      this.signatureServed++;
      if (c.regular) {
        this.regularAdvanced = result.regularAdvanced;
        const lines = ['谢谢你，这个味道我会记住。', '又吃到了，今天也很开心。', '下次能去你家坐坐吗？', '像回到熟悉的地方一样。'];
        c.giftReceipt = `小满 · ${lines[getCafeSpecials(this.cafeSource).storyComplete ? 3 : Math.min(2, Math.max(0, (result.regularVisits || 1) - 1))]}`;
        this.serviceNote.textContent = this.serviceText();
      }
    }
    const base = c.order.reduce((s, id) => {
      const f = this.menu.find((x) => x.id === id);
      return s + Math.round(f.price * (id === this.specialFood.id ? 1.25 : 1));
    }, 0);
    const ratio = clamp(c.patience / c.max);
    const hasLatte = this.trayLatte.some(Boolean);
    const isHotRelay = hasLatte && this.hotRelayT > 0;
    const tipMul = ((this.modifier?.id === 'sweet_rush' ? 0.85 : 0.6) + (hasLatte ? 0.35 : 0)) * (isHotRelay ? 1.8 : 1);
    const mult = c.vip ? 2 : c.critic ? 1.4 : c.local ? 1.3 : 1;
    let earn = Math.round((base + Math.round(base * tipMul * ratio)) * mult) + Math.min(this.combo, 10) * (this.modifier?.id === 'combo' ? 2 : 1);
    const details = [];
    const p = c.ch.root.position;
    if (c.want) {
      if (this.flavor === c.want) {
        earn = Math.round(earn * 1.25);
        this.flavorHits++;
        this.renderFlavors();
        audio.sfx('bell');
        fx.hearts(this.scene, new THREE.Vector3(p.x, 2.3, p.z), 5);
        details.push(`${flavorName(c.want)}风味 +25%`);
      } else {
        this.flavorMiss++;
        details.push(`想要${flavorName(c.want)}`);
      }
    }
    if (isHotRelay) {
      this.relayCount = (this.relayCount || 0) + 1;
      this.freezeT = Math.max(this.freezeT || 0, 3.0);
      this.hotRelayT = 0;
      earn += 6;
      audio.sfx('bell');
      this.menu.forEach((f, idx) => {
        if (!this.brew[idx] && this.stock[idx] < 3) this.restock[idx] += 0.45;
      });
      details.push('黄金接力 ×1.8', '冻结 3 秒', '补货 +0.45 秒');
    } else if (c.critic && ratio > 0.5) {
      earn += 15;
      for (const other of this.customers) {
        if (other !== c && other.state === 'wait') other.patience = Math.min(other.max, other.patience + other.max * 0.25);
      }
      details.push('好评 · 全场耐心 +25%');
    } else if (c.hurry && ratio > 0.45) {
      earn += 12;
      if (!this.endless) this.time = Math.min(this.duration, this.time + 2);
      details.push(this.endless ? '急客 +12' : '准时 +2 秒');
    } else if (hasLatte) {
      details.push('黄金拉花 +35%');
    }
    earn = cafeStationScreenPoint.applyServeBonuses(this, c, slot, earn, details);
    if (this.prioritySlot === c.slot) {
      earn = Math.round(earn * 1.15);
      details.push('优先 +15%');
      this.clearPriority();
    }
    if (isBackRow(slot)) {
      this.terraceServed = (this.terraceServed || 0) + 1;
      if (this.coop) {
        earn = Math.round(earn * 1.25);
        details.push('露台 +25%');
      }
    }
    const hasTopping = (this.trayToppings || []).some(Boolean);
    if (hasTopping) {
      const topId = this.trayToppings.find(Boolean);
      const topDef = CAFE_TOPPINGS.find((t) => t.id === topId) || CAFE_TOPPINGS[0];
      earn = Math.round(earn * 1.2);
      this.toppingServed = (this.toppingServed || 0) + 1;
      details.push(`${topDef.name} +20%`);
    }
    const isTakeout = this.variantId === 'takeout';
    if (this.variant.tip !== 1) earn = Math.round(earn * this.variant.tip);
    if (this.coop) earn = Math.round(earn * (0.94 + 0.1 * this.tidy));
    c.order.forEach((id) => { this.servedCounts[id] = (this.servedCounts[id] || 0) + 1; });
    if (!isTakeout) {
      placeCafeServedDishes(this, slot, c, earn, details);
    } else {
      const before = this.score;
      this.addScore(earn);
      details.unshift(`+${this.score - before} 分`);
      this.floatAt(new THREE.Vector3(p.x, 2.4, p.z), details[0], 'coin');
      audio.sfx('coin');
      this.serverTargetX = this.takeoutSpot.x - 0.7;
      this.serverTargetZ = this.takeoutSpot.z - 0.15;
      this.serverPoseT = 0.4;
      this.serverCh?.setPose('cheer');
    }
    this.showReceipt(isTakeout ? '外带' : `${KEYS[slot]} 桌`, details);
    if (c.giftReceipt && details.length) this.giftReceipt = c.giftReceipt;
    else if (c.giftReceipt) this.showReceipt('常客回音', [c.giftReceipt]);
    this.setCombo(this.combo + 1);
    this.served++;
    this.cheerWaiting();
    if (this.perks?.fullshelf && this.served % fullShelfInterval(this.perks.fullshelf) === 0) {
      this.menu.forEach((f, k) => { if (k !== this.soldout && !this.brew[k]) { this.stock[k] = 3; this.restock[k] = 0; } });
      this.syncStock();
    }
    if (this.shiftTheme?.id === 'morning' && ratio >= 0.5) this.shiftCount++;
    if (this.shiftTheme?.id === 'rain' && hasLatte) this.shiftCount++;
    if (this.roleSwapBtn) this.roleSwapBtn.disabled = this.planLocked();
    audio.sfx('serve');
    if (hasLatte || isHotRelay || hasTopping) audio.sfx('pop', Math.min(6, 3 + this.combo));
    squashPulse(this.nikki.root, 0.09, 0.24, 1.15);
    fx.sparkle(this.scene, new THREE.Vector3(p.x, 1.9, p.z + 0.6), 10);
    if (ratio > 0.6 || hasLatte) fx.hearts(this.scene, new THREE.Vector3(p.x, 2.4, p.z), 4);
    c.ch?.emote?.(isHotRelay || hasLatte || c.want === this.flavor ? 'sparkle' : 'heart', { force: true }); c.ch?.expression?.('joy', 1.8);
    const dineDur = isTakeout ? 0 : this.variant.dining * (this.cremaBoost && hasLatte ? 0.78 : 1);
    this.cremaBoost = false;
    this.beginDining(c, dineDur);
    this.tray.length = 0; this.trayLatte.length = 0;
    if (this.trayToppings) this.trayToppings.length = 0;
    this.syncTray();
    this.nxTarget = SLOTS[slot] > 1 ? AISLE : -AISLE;
    this.nikki.setPose('cheer'); this.poseT = 0.7; this.nrot = 0.8;
    this.updateAiTarget();
  }
  dropPile(slot, earn, marks) { dropCafePile(this, slot, earn, marks); }
  collect(slot, auto) {
    if (this.paused || this.dead) return;
    const pl = this.piles[slot];
    if (!pl) return;
    this.piles[slot] = null;
    const holder = this.tableHolders?.[slot];
    if (holder) { holder.userData.craftStamp = ''; while (holder.children.length) { const old = holder.children[0]; holder.remove(old); disposeSceneResources(old); } }
    const chain = !auto ? cafeStationScreenPoint.stepActionChain(this, 'clean') : null;
    if (!auto) {
      this.serverTargetX = SLOTS[slot] + 0.45; this.serverTargetZ = TZ[slot] + 0.52;
      this.serverPoseT = 0.35; this.serverCh?.setPose('work');
    }
    const earn = Math.round((pl.earn + (!auto && pl.t < 2.5 ? 2 : 0)) * (chain?.mult || 1));
    this.addScore(earn);
    audio.sfx('coin');
    this.floatAt(new THREE.Vector3(SLOTS[slot], this.topY + 0.8, TZ[slot] + 1.42), `+${earn}`, 'coin');
    this.scene.remove(pl.mesh);
    disposeSceneResources(pl.mesh);
    pl.el.remove();
    this.makeMess(slot);
  }
  makeMess(slot) { makeCafeMess(this, slot); }
  foldNapkin() {
    if (!this.playing) return false;
    if ((this.napkinCharges || 0) >= 2) { audio.sfx('error'); return false; }
    this.napkinCharges = (this.napkinCharges || 0) + 1;
    this.syncNapkin();
    audio.sfx('click');
    this.pulseHud(this.napkinBtn, 1.08);
    return true;
  }
  syncNapkin() {
    if (!this.napkinBtn) return;
    this.napkinBtn.dataset.cafeNapkin = String(this.napkinCharges || 0);
    this.napkinBtn.setAttribute('aria-label', `叠餐巾（N），备好 ${this.napkinCharges || 0} 条，最多 2 条`);
  }
  wipe(slot) {
    if (this.paused || this.dead || !this.playing) return false;
    const m = this.messy[slot];
    if (!m) return false;
    cafeStationScreenPoint.stepActionChain(this, 'clean');
    this.serverIdx = slot;
    this.serverTargetX = SLOTS[slot] + 0.45; this.serverTargetZ = TZ[slot] + 0.52;
    this.serverPoseT = 0.3; this.serverCh?.setPose('work');
    audio.sfx('pop', 2);
    if ((this.napkinCharges || 0) > 0) {
      this.napkinCharges--;
      this.syncNapkin();
      m.p = MESS_NEED;
      this.addScore(3);
      this.clearMess(slot, false);
      this.floatAt(new THREE.Vector3(SLOTS[slot], this.topY + 1.05, TZ[slot] + 1.42), '🧺餐巾秒清 +3!', 'good');
      return true;
    }
    m.p++;
    if (m.p < MESS_NEED) { this.floatAt(new THREE.Vector3(SLOTS[slot], this.topY + 0.8, TZ[slot] + 1.42), '🧽擦…', 'coin'); return true; }
    this.clearMess(slot, false);
    return true;
  }
  clearMess(slot, auto) {
    if (!this.messy[slot]) return;
    this.messy[slot] = null;
    const holder = this.tableHolders?.[slot];
    if (holder) { holder.userData.craftStamp = ''; while (holder.children.length) { const old = holder.children[0]; holder.remove(old); disposeSceneResources(old); } }
    if (!auto) {
      this.wipes++;
      this.tidy = Math.min(1, this.tidy + 0.06);
      this.addScore(Math.round(this.actionChain?.kind === 'clean' ? this.actionChain.mult : 1));
      this.floatAt(new THREE.Vector3(SLOTS[slot], this.topY + 0.8, TZ[slot] + 1.42), '✨桌面焕然一新 +1', 'good');
    }
    fx.sparkle(this.scene, new THREE.Vector3(SLOTS[slot], 1.0, TZ[slot]), 6);
  }
  onFinish() {
    this.cancelDrag(); this.planOpen && this.closePlan();
    this.receiptEl.hidden = true;
    this.closeCafeSession();
    for (let i = 0; i < TABLE_N; i++) this.collect(i, true);
    for (const c of this.customers) if (c.state !== 'out') this.leave(c, true);
    this.nikki.setPose('cheer'); this.poseT = 9; this.nrot = 0.8;
  }
  resultLines() { return buildCafeResultLines(this); }
  setAiStrategy(id) { setCafeAiStrategy(this, id); }
  aiCustomerValue(c) { return getCafeAiCustomerValue(this, c); }
  aiCandidates() { return getCafeAiCandidates(this); }
  aiSort(a, b) { return sortCafeAi(this, a, b); }
  aiPickCustomer() { return pickCafeAiCustomer(this); }
  aiPickPile() { return pickCafeAiPile(this); }
  updateServerMark() { updateCafeServerMark(this); }
  updateAiTarget() { updateCafeAiTarget(this); }
  renderAi() { renderCafeAi(this); }
  partnerServe() { return runCafePartnerServe(this); }
  seatCustomerAt(fromIdx, toIdx) { return cafeStationScreenPoint.seatCustomerAt(this, fromIdx, toIdx); }
  isSeatMatched(c, slot) { return cafeStationScreenPoint.isSeatMatched(this, c, slot); }
  stepActionChain(kind, opts) { return cafeStationScreenPoint.stepActionChain(this, kind, opts); }
  renderActionChain() { cafeStationScreenPoint.renderActionChain(this); }
  spawnRegular(regId, slot) { return cafeStationScreenPoint.spawnRegular(this, regId, slot); }
  selectLatteArt(artId) { return cafeStationScreenPoint.selectLatteArt(this, artId); }
  cheerWaitingGuests() { return cafeStationScreenPoint.cheerWaitingGuests(this); }
  evalExtraction(tampPct, cremaPct, artId = this.activeLatteArt, guestType = 'couple') { return CAFE_SPECIALS.evalExtraction(tampPct, cremaPct, artId, guestType); }

  // ---------- 点和拖（cafe-counter.js 把指针翻译成来源与目标）----------
  tapStation(pick) { return tapCafeCounter(this, pick); }
  dropStation(src, target) { return dropCafeCounter(this, src, target); }
  // 把餐品拖到桌上：先放进托盘，托盘刚好凑齐这桌的单就直接上；把托盘拖到桌上 = 上这桌；把客人拖到空桌 = 换座排座
  dropOnTable(src, slot) {
    if (src.kind === 'table') return src.index === slot ? (this.tapGuest(slot), true) : this.seatCustomerAt(src.index, slot);
    if (src.kind === 'food') {
      const before = this.tray.length;
      this.add(src.index);
      const c = this.customers.find((x) => x.slot === slot && x.state === 'wait');
      if (this.tray.length === before || !c || c.key !== this.tray.slice().sort().join()) return false;
    }
    this.serve(slot);
    return true;
  }

  update(dt, time) {
    // 计划页只截住本地模拟，保留切后台、暂停确认和联机原有的时钟所有权。
    if (!this.planOpen || this.net || this.game.playOpts?.net || this.state !== 'play') return super.update(dt, time);
    if (!this.playing || !this.planAuto) return;
    const before = Math.ceil(this.planLeft);
    this.planLeft -= dt;
    if (this.planLeft <= 0) this.closePlan();
    else if (Math.ceil(this.planLeft) !== before) this.planClock.textContent = String(Math.ceil(this.planLeft));
  }
  tick(dt) {
    if (!this.receiptEl.hidden && this.elapsed >= this.receiptUntil) {
      this.receiptEl.hidden = true;
      if (this.giftReceipt) {
        this.showReceipt('常客回音', [this.giftReceipt]);
        this.giftReceipt = null;
      }
    }
    this.runPartnerAI(dt, () => this.partnerServe());
    if (this.poseT > 0) { this.poseT -= dt; if (this.poseT <= 0 && this.state === 'play') { this.nikki.setPose('idle'); this.nrot = REST; } }
    this.nikki.root.rotation.y += (this.nrot - this.nikki.root.rotation.y) * Math.min(1, dt * 10);
    if (this.nxTarget !== undefined) {
      const d = this.nxTarget - this.nx;
      this.nx += d * Math.min(1, dt * 9);
      this.nikki.targetMove = Math.abs(d) > 0.15 ? 1 : 0;
      this.nikki.root.position.x = this.nx;
    }
    this.nikki.update(dt);
    this.momo?.update(dt);
    if (this.serverCh) {
      if (this.serverPoseT > 0) {
        this.serverPoseT -= dt;
        if (this.serverPoseT <= 0 && this.state === 'play') {
          this.serverCh.setPose('idle');
          this.serverCh.setHandProp?.('R', null);
        }
      }
      const sdx = this.serverTargetX - this.serverX, sdz = this.serverTargetZ - this.serverZ, sd = Math.hypot(sdx, sdz);
      if (sd > 0.08) {
        this.serverX += (sdx / sd) * Math.min(sd, 7.5 * dt);
        this.serverZ += (sdz / sd) * Math.min(sd, 7.5 * dt);
        this.serverCh.root.position.set(this.serverX, 0, this.serverZ);
        this.serverCh.root.rotation.y = angleLerp(this.serverCh.root.rotation.y, Math.atan2(sdx, sdz), 1 - Math.exp(-12 * dt));
        this.serverCh.targetMove = 1;
        if (this.state === 'play' && this.served >= 2 && (this.sugarCd || 0) <= 0 && Math.hypot(this.serverX, this.serverZ - (-3.6)) < 1.55) {
          this.sugarCd = 8.0;
          this.addScore(5);
          this.floatAt(new THREE.Vector3(0, 1.45, -3.6), '🍬方糖伴侣捎带 +5!', 'good');
          fx.sparkle(this.scene, new THREE.Vector3(0, 1.0, -3.6), 6, ['#ffd76a', '#ff9fbd', '#ffffff']);
        }
      } else {
        this.serverCh.targetMove = 0;
        this.serverCh.root.rotation.y = angleLerp(this.serverCh.root.rotation.y, Math.PI, 1 - Math.exp(-8 * dt));
      }
      this.serverCh.update(dt);
    }
    this.trayItems?.traverse((part) => { if (part.userData?.kind === 'homestead-dish') animateDish(part, this.elapsed); });

    if (this.state === 'play') {
      this.steamT += dt;
      if (this.sugarCd > 0) this.sugarCd = Math.max(0, this.sugarCd - dt);
      if (this.hotRelayT > 0) this.hotRelayT = Math.max(0, this.hotRelayT - dt);
      if (this.freezeT > 0) this.freezeT = Math.max(0, this.freezeT - dt);
      this.piles.forEach((pl, i) => {
        if (!pl) return;
        pl.t += dt;
        if (pl.t > 6) this.collect(i, true);
      });
      this.menu.forEach((f, i) => {
        const br = this.brew[i];
        if (br) {
          if (br.st === 'idle') return;
          const prevGolden = br.st === 'ready' && br.t <= 3.5;
          br.t += dt;
          if (br.st === 'brewing') {
            if (br.t >= this.brewNeed()) {
              br.st = 'ready'; br.t = 0; audio.sfx('pop', 4); audio.sfx('bell'); this.syncStock();
              this.pulseHud(this.foodEls[i], 1.08);
              const st = this.brewStations[f.id];
              if (st) { squashPulse(st.root, 0.08, 0.2, 1); fx.sparkle(this.scene, st.pos, 6, ['#ffd76a', '#ff9fbd', '#ffffff']); }
            }
          } else if (br.st === 'ready') {
            if (prevGolden && br.t > 3.5) this.syncStock();
            if (br.t >= 9.5) { br.st = 'burnt'; audio.sfx('error'); this.syncStock(); }
          }
          return;
        }
        if (this.stock[i] >= 3) return;
        this.restock[i] += dt;
        if (this.restock[i] >= this.restockNeed(i)) { this.restock[i] = 0; this.stock[i]++; this.syncStock(); }
      });
      if (!this.forceLocal && this.localNext < this.localPool.length && this.elapsed >= this.localAt[this.localNext]) {
        this.forceLocal = this.localPool[this.localNext];
        audio.sfx('bell');
        this.floatAt(new THREE.Vector3(0, this.topY + 1.75, 0), `常客 ${this.forceLocal.name} 快到店了`, 'good');
      }
      this.forecastT = (this.forecastT || 0) + dt;
      if (this.forecastT > 0.4 && this.forecastEl) {
        this.forecastT = 0;
        const text = this.forecastText();
        if (text !== this.forecastShown) { this.forecastEl.textContent = text; this.forecastShown = text; }
      }
      this.aiT = (this.aiT || 0) + dt;
      if (this.aiT > 0.3) { this.aiT = 0; this.updateAiTarget(); }
      this.messy.forEach((m, i) => {
        if (!m) return;
        m.t += dt;
        if (m.t > 5) this.tidy = Math.max(0, this.tidy - dt * 0.02);
        if (m.t >= MESS_AUTO_COOP) {
          this.clearMess(i, true);
          this.floatAt(new THREE.Vector3(SLOTS[i], this.topY + 0.8, TZ[i] + 1.42), '桌子没人擦·整洁度↓', 'bad');
        }
      });
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = this.spawn() ? this.nextArrivalDelay() : 0.6;
      }
    }
    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i], p = c.ch.root.position;
      if (c.hold > 0) { c.hold -= dt; c.ch.targetMove = 0; }
      else if (c.path.length) {
        const [tx, tz] = c.path[0];
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        if (d < 0.12) c.path.shift();
        else {
          const sp = c.state === 'out' ? 5 : 5.5;
          p.x += (dx / d) * Math.min(d, sp * dt);
          p.z += (dz / d) * Math.min(d, sp * dt);
          c.ch.root.rotation.y = angleLerp(c.ch.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt));
          c.ch.targetMove = 1;
          if (c.state === 'out' && c.ch.pose !== 'sad') c.ch.setPose('idle');
        }
      } else if (c.state === 'in') {
        c.state = 'wait';
        c.ch.targetMove = 0;
        if (this.variantId !== 'takeout') c.ch.setPose('sit');
        this.showBubble(c);
      } else if (c.state === 'out') {
        this.scene.remove(c.ch.root);
        disposeSceneResources(c.ch.root);
        this.customers.splice(i, 1);
        continue;
      }
      if (c.state === 'dining') {
        c.dineT -= dt;
        if (!c.dineFx && c.dineT <= c.dineMax * 0.5) { c.dineFx = true; fx.hearts(this.scene, new THREE.Vector3(p.x, 1.95, p.z), 3); }
        if (c.dineT <= 0) { this.leave(c, true); continue; }
        c.ch.update(dt); continue;
      }
      if (c.state === 'wait') {
        c.ch.root.rotation.y = angleLerp(c.ch.root.rotation.y, this.variantId === 'takeout' ? 0.5 : 0, 1 - Math.exp(-10 * dt));
        if (c.soldWait !== undefined) {
          if (this.state === 'play') c.soldWait -= dt;
          if (c.soldWait <= 0) { this.lostReasons.soldout++; this.leave(c, true); continue; }
        } else if (this.state === 'play' && (this.freezeT || 0) <= 0) c.patience -= dt;
        const k = clamp(c.patience / c.max);
        c.pt.style.transform = `scaleX(${k})`;
        const mood = k > 0.5 ? 'ok' : k > 0.25 ? 'mid' : 'low';
        if (c.el.dataset.mood !== mood) c.el.dataset.mood = mood;
        if (k <= 0.25 && !c.warnEmote && c.patience > 0) { c.warnEmote = true; c.ch?.emote?.('sweat', { force: true }); c.ch?.expression?.('sad', 1.6); }
        if (c.at !== this.tableCards[c.slot]) c.at = this.placeCard(c.el, c.slot);
        if (c.patience <= 0) {
          this.lost++; this.lostReasons.patience++; this.loseLife(); this.setCombo(0);
          audio.sfx('fail'); this.floatAt(new THREE.Vector3(p.x, 2.7, p.z), '等太久啦…', 'bad');
          this.leave(c, false); c.ch?.emote?.('exclaim', { force: true }); c.ch?.expression?.('sad', 2.0);
        }
      }
      c.ch.update(dt);
    }
    this.updateTableSignals();
    this.tickCounter(dt);
  }
  // 台面上的动画和提示：火候圈、跳一跳、小车、新手箭头
  tickCounter(dt) { tickCafeCounter(this, dt); }
}
