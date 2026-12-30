// 花语小筑 · 纯正消消乐（Match-3）主控制器
// 玩法闭环：7×7 马卡龙花盘滑动/点选三消 → 花瓣飞入左侧心愿单集满交单 → 充能右侧三大园艺道具 / 双人联机协同包装。
import { THREE, disposeSceneResources } from '../core/kit.js';
import { S, bus, stat, getStat, checkAch } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { app } from '../core/app.js';
import { h, clamp, pick, rand } from '../core/util.js';
import { Character, Momo, outfitToLook, randomNpcLook } from '../models/character.js';
import { bindFlowerBoard, dropFlowerGesture } from '../live/flower-input.js';
import { MiniGame } from './common.js';
import {
  BOARD_COLS, BOARD_ROWS, BOARD_SIZE, FLOWER_IDS, BOOK_FLOWER_IDS, FLOWER_META, DEW_JAR_MAX, WEED_SCORE,
  speciesForStage, isWeed, isFlower, areAdjacent,
  createInitialBoard, applyGravityAndRefill, findBestMove, ensurePlayableBoard,
  executeSwap, runRainbowBooster, runShovelBooster, runShuffleBooster,
} from '../shared/flower-match3.js';
import { flowerOrderRate, flowerOrderReady, flowerTurn } from '../shared/flower-service.js';
import {
  SPOTS, PACK_CAP, SHEARS_CD, USES, FLOWER_RESIDENTS, useOf, lovedFlowersForUse,
  buildFlowerScene, mountFlowerHudElements, syncFlowerHud, renderFlowerCell,
  renderFlowerTip, syncFlowerShearsBtn, closeFlowerPanel, considerFlowerMemorial,
  showFlowerReply, computeFlowerPackNeedle, renderFlowerPack, queueFlowerPack,
  tieFlowerPack, buildFlowerNetHostState, handleFlowerNetEvent, flushFlowerPacks,
  showFlowerBubble, computeFlowerStageTrialStatus, buildFlowerResultLines,
} from '../live/flower-scene-and-panels.js';

export const FLOWER_STAGE_DIRECTORS = Object.freeze({
  1: { stage: 1, title: '晨露初绽', rule: null, weeds: 0, dews: 3, note: '点相邻两格或滑动，凑 3 连收集花瓣', trial: { metric: 'totalMatched', need: 15, label: '消除花朵' } },
  2: { stage: 2, title: '心愿花束', rule: null, weeds: 0, dews: 4, note: '消除对应花材填满左侧顾客心愿单即可成束交单', trial: { metric: 'delivered', need: 2, label: '完成花束单' } },
  3: { stage: 3, title: '纯白花嫁', rule: 'wedding', bundle: 4, interval: 8, weeds: 0, dews: 4, note: '新人分批入场。每束要 12 朵主花、8 朵配花，婚礼报酬 ×1.5', trial: { metric: 'specialsMade', need: 2, label: '合成特殊花束' } },
  4: { stage: 4, title: '丝带花语', rule: null, weeds: 2, dews: 4, note: '4 连直线合成条纹花束，一次清扫整行或整列', trial: { metric: 'specialsMade', need: 2, label: '合成特殊花束' } },
  5: { stage: 5, title: '街坊茶叙', rule: null, weeds: 2, dews: 5, note: '对上顾客用途偏爱花色可获 +25% 心意奖赏', trial: { metric: 'delivered', need: 3, label: '完成花束单' } },
  6: { stage: 6, title: '庭院除草', rule: 'weeds', weeds: 6, dews: 4, note: '消除杂草相邻花朵即可破草 +6 分，也能用园艺金剪', trial: { metric: 'weeded', need: 4, label: '清理杂草' } },
  7: { stage: 7, title: '晶莹晨露', rule: null, weeds: 3, dews: 8, note: '消除带💧晨露的花朵可获双倍七彩花露充能', trial: { metric: 'dewsCleared', need: 5, label: '破除晨露' } },
  8: { stage: 8, title: '微风连消', rule: null, weeds: 4, dews: 6, note: '花朵自然下落触发连消，前 4 次连消各加 2 分', trial: { metric: 'cascadeWaves', need: 3, label: '触发连消波' } },
  9: { stage: 9, title: '礼盒花季', rule: 'gift', weeds: 4, dews: 6, note: 'T/L 型 5 格合成盛放花篮，复合心愿单礼盒报酬 ×1.3', trial: { metric: 'specialsMade', need: 3, label: '合成特殊花束' } },
  10: { stage: 10, title: '缎带心意', rule: null, weeds: 5, dews: 7, note: '双特效相邻互换可触发十字或三行三列华丽清场', trial: { metric: 'delivered', need: 4, label: '完成花束单' } },
  11: { stage: 11, title: '七彩花冠', rule: null, weeds: 5, dews: 8, note: '5 连直线合成七彩花冠，与任意花互换清扫全盘同色', trial: { metric: 'totalMatched', need: 36, label: '消除花朵' } },
  12: { stage: 12, title: '皇家花艺盛典', rule: 'dew', weeds: 6, dews: 9, note: '晨露花期手动合成特效花，每束额外 +2 分，每手最多 +4 分', trial: { metric: 'delivered', need: 5, label: '完成花束单' } },
});

export class FlowerGame extends MiniGame {
  constructor(game) {
    super(game, 'flower', { duration: 75, fov: 40 });
    this.lv = S.shops.flower?.lv || 1;
    this.net = game?.playOpts?.net || null;
    if (this.net) this.coop = false;

    const dir = FLOWER_STAGE_DIRECTORS[this.stage] || FLOWER_STAGE_DIRECTORS[1];
    this.director = dir;
    const modId = this.modifier?.id || null;
    this.activeRule = modId || dir.rule;
    this.species = speciesForStage({ stageNo: this.stage, rule: this.activeRule, lv: this.lv });
    this.windowColors = this.shiftTheme?.id === 'window' ? new Set() : null;
    this.rng = () => Math.random();

    const hasWind = Boolean(this.fx('wind'));
    this.boosterCap = 3 + (hasWind ? 2 : 0);
    this.boosters = {
      rainbow: 1 + (hasWind ? 1 : 0),
      shovel: 1,
      shuffle: 1,
    };
    this.dewCharge = 0;
    this.shearsCd = 0;
    this.armedShovel = false;

    const initWeeds = this.activeRule === 'weeds' ? Math.max(6, dir.weeds) : (this.endless ? 3 : dir.weeds);
    const initDews = this.endless ? 5 : dir.dews;
    this.board = createInitialBoard({
      cols: BOARD_COLS, rows: BOARD_ROWS, species: this.species,
      weeds: initWeeds, dews: initDews, rng: this.rng,
    });

    this.sel = -1;
    this.priorityOrder = null;
    this.hintPair = null;
    this.idleT = 0;
    this.dragState = null;

    this.customers = [];
    this.spawnT = 0.8;
    this.nextJobId = 0;
    this.packQueue = [];
    this.packWrap = 'paper';
    this.ribbonStock = 5;

    this.netJobs = [];
    this.netDoneIds = [];
    this.netDoneSet = new Set();
    this.netShearsSeq = 0;
    this.netPackedCount = 0;
    this.netPacks = 0;
    this.netBonusCoins = 0;

    this.totalMatched = 0;
    this.specialsMade = 0;
    this.handCount = 0;
    this.delivered = 0;
    this.preparedCount = 0;
    this.weeded = 0;
    this.dewsCleared = 0;
    this.cascadeWaves = 0;
    this.maxCascade = 1;
    this.best = 1;
    this.bestFlowerSpecies = null;
    this.bestCard = null;
    this.replies = [];

    this.build();
  }

  get cells() { return this.board; }
  set cells(v) { if (Array.isArray(v)) this.board = v; }
  get timeLeft() { return this.time; }

  build() {
    buildFlowerScene(this);

    this.nikki = new Character(outfitToLook(S.outfit));
    this.nikki.root.position.set(-1.25, 0, -1.02);
    this.scene.add(this.nikki.root);

    this.momo = new Momo();
    this.momo.root.position.set(1.25, 0, -1.06);
    this.scene.add(this.momo.root);

    if (this.coop || this.net) {
      this.partner = new Character(randomNpcLook(this.stage + 3));
      this.partner.root.position.set(2.45, 0, -0.82);
      this.partner.root.rotation.y = -0.35;
      this.scene.add(this.partner.root);
    }

    this.bubblesEl = h('div', { class: 'gbubbles' });
    this.mountHUD([this.bubblesEl]);
    mountFlowerHudElements(this);
    if (this.stageNoteEl) this.stageNoteEl.textContent = this.orderBrief();

    bindFlowerBoard(this);
    this.bindCoopKeys();

    // 开局预置 2 位顾客心愿单，保证第 0 秒左侧订单架饱满可读且强化卡即时有效
    this.spawnCustomer();
    this.spawnCustomer();
    syncFlowerHud(this);

    if (this.net) {
      this.coopEl?.remove();
      this.net.setHandler((ev) => handleFlowerNetEvent(this, ev));
      this.publishNet(true);
    }
  }

  onCoopToggle(enabled) {
    if (this.net) return;
    if (this.priorityOrder) this.clearHint();
    this.priorityOrder = null;
    renderFlowerTip(this);
    if (this.packEl) {
      this.packEl.hidden = !enabled;
      if (enabled && !this.packEl.parentElement) this.rightShelfEl?.append(this.packEl);
    }
    if (!enabled) flushFlowerPacks(this);
    if (this.packStand3D) this.packStand3D.visible = enabled;
    renderFlowerPack(this);
    syncFlowerShearsBtn(this);
  }

  bannerText(txt) {
    const tag = this.bannerEl?.querySelector?.('[data-fl-banner]');
    if (tag) tag.textContent = txt;
  }

  cancelDrag() {
    dropFlowerGesture(this);
    this.armedShovel = false;
    if (this.sel >= 0) {
      const prev = this.sel;
      this.sel = -1;
      renderFlowerCell(this, prev);
    }
    syncFlowerShearsBtn(this);
  }

  clearHint() {
    if (!this.hintPair) return;
    const { a, b } = this.hintPair;
    this.hintPair = null;
    renderFlowerCell(this, a);
    renderFlowerCell(this, b);
  }

  prioritizeOrder(c) {
    if (!this.playing || this.net || this.coop || c?.state !== 'wait' || flowerOrderReady(c) || !this.customers.includes(c)) return;
    this.priorityOrder = this.priorityOrder === c ? null : c;
    this.clearHint();
    this.idleT = 0;
    renderFlowerTip(this);
    syncFlowerShearsBtn(this);
    const tip = this.toolLocked('rainbow') ? '提示会优先找需要的花色' : '花露会清扫缺少的花色';
    this.bannerText(this.priorityOrder ? `先给${c.who}配花，${tip}` : '恢复按进店顺序配花');
    audio.sfx('tab');
  }
  recommendedSwap() {
    return findBestMove(this.board, BOARD_COLS, BOARD_ROWS, this.priorityOrder?.reqs);
  }
  priorityFlower() {
    if (!this.priorityOrder) return null;
    const counts = {};
    for (const tile of this.board) if (isFlower(tile)) counts[tile.t] = (counts[tile.t] || 0) + 1;
    let choice = null, most = 0;
    for (const r of this.priorityOrder.reqs) {
      const useful = Math.min(r.need - r.got, counts[r.t] || 0);
      if (useful > most) { most = useful; choice = r.t; }
    }
    return choice;
  }

  tapBoardCell(idx) {
    if (!this.playing || idx < 0 || idx >= BOARD_SIZE) return;
    this.idleT = 0;
    this.clearHint();
    if (this.armedShovel) {
      this.useBooster('shovel', idx);
      return;
    }
    if (isWeed(this.board[idx])) {
      this.pulseCells([idx], 'is-shake');
      this.bannerText('🌿 消除杂草旁边的花朵，或点右侧园艺金剪即可清除杂草');
      audio.sfx('tick');
      return;
    }
    const prev = this.sel;
    if (areAdjacent(prev, idx)) {
      this.swapCells(prev, idx);
      return;
    }
    this.sel = prev === idx ? -1 : idx;
    if (prev >= 0) renderFlowerCell(this, prev);
    renderFlowerCell(this, idx);
  }

  bindCoopKeys() {
    this.on(window, 'keydown', (e) => {
      if (!this.playing || e.repeat) return;
      const k = e.key.toLowerCase();
      if (this.coop) {
        if (k === 'j') { this.duo.actor = 'p2'; this.duo.actorAt = this.elapsed; this.packWrap = 'paper'; renderFlowerPack(this); }
        else if (k === 'k') { this.duo.actor = 'p2'; this.duo.actorAt = this.elapsed; this.packWrap = 'box'; renderFlowerPack(this); }
        else if (k === 'l') { this.duo.actor = 'p2'; this.duo.actorAt = this.elapsed; tieFlowerPack(this); }
      }
      const booster = { 1: 'rainbow', 2: 'shovel', 3: 'shuffle' }[k];
      if (booster) this.handleBoosterTap(booster);
    });
  }

  pulseCells(indices, cls, ms = 260) {
    if (!this.cellEls) return;
    for (const i of indices) {
      const el = this.cellEls[i];
      if (!el) continue;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), ms);
    }
  }

  recordBook(species, lv) {
    if (!species) return;
    if (lv >= 4 && BOOK_FLOWER_IDS.includes(species)) {
      bus.emit('found', 'flower', `${species}:4`);
      this.best = Math.max(this.best || 1, 4);
      if (4 > getStat('best_merge')) { S.stats.best_merge = 4; checkAch(); }
    }
    if (lv >= 5) {
      const bookSp = BOOK_FLOWER_IDS.includes(species) ? species : 'rose';
      bus.emit('found', 'flower', `${bookSp}:5`);
      this.best = 5;
      if (5 > getStat('best_merge')) { S.stats.best_merge = 5; checkAch(); }
    }
  }

  syncBoosterShelf() {
    syncFlowerShearsBtn(this);
  }

  // 在盘面绽放 count 朵特殊花束（供无尽 seedrain 强化与大喵应援共用）
  spawnSpecialTiles(count = 2) {
    if (!Array.isArray(this.board)) return [];
    const normals = [];
    const fallbacks = [];
    this.board.forEach((c, i) => {
      if (!isFlower(c)) return;
      if (!c.special) normals.push(i);
      else fallbacks.push(i);
    });
    const rng = this.rng || Math.random;
    const pool = [...normals, ...fallbacks];
    const picked = [];
    const kinds = ['striped_h', 'basket', 'striped_v'];
    for (let k = 0; k < count && pool.length > 0; k++) {
      const rIdx = Math.floor(rng() * pool.length);
      const [cellIdx] = pool.splice(rIdx, 1);
      const spec = kinds[k % kinds.length];
      this.board[cellIdx].special = spec;
      this.specialsMade = (this.specialsMade || 0) + 1;
      renderFlowerCell(this, cellIdx);
      picked.push(cellIdx);
    }
    if (picked.length) this.pulseCells(picked, 'is-pop', 320);
    return picked;
  }

  // Agent 8 无尽强化契约：花种雨
  applySeedRainPerk() {
    this.boosterCap = (this.boosterCap ?? 3) + 2;
    this.boosters ||= { rainbow: 0, shovel: 1, shuffle: 1 };
    this.boosters.rainbow = this.boosterCap;
    this.dewCharge = 0;
    this.spawnSpecialTiles(2);
    this.syncBoosterShelf();
    this.bannerText('🌈 春雨降临：花露瓶上限 +2 并补满，盘面绽放 2 束特效花！');
  }

  // Agent 8 核心交换契约
  swapCells(a, b, { instant = false } = {}) {
    if (this.paused || this.dead || (this.state && this.state !== 'play') || !Array.isArray(this.board)) return { ok: false };
    this.clearHint();
    this.armedShovel = false;
    const prevSel = this.sel ?? -1;
    this.sel = -1;
    if (prevSel >= 0) renderFlowerCell(this, prevSel);

    const res = executeSwap(this.board, a, b, {
      cols: BOARD_COLS, rows: BOARD_ROWS, species: this.species || FLOWER_IDS, rng: this.rng || Math.random,
    });
    if (!res.ok) {
      renderFlowerCell(this, a);
      renderFlowerCell(this, b);
      if (!instant) {
        this.pulseCells([a, b], 'is-shake', 240);
        audio.sfx('error');
      }
      return { ok: false };
    }

    this.idleT = 0;
    const scoreGained = this.applyResolution(res, { pivot: b, instant, actor: 'p1' });
    return {
      ok: true,
      matched: res.matched,
      specialsCreated: res.specialsCreated,
      cascades: res.cascades,
      scoreGained,
    };
  }

  handleBoosterTap(kind) {
    if (!this.playing || this.toolLocked(kind)) return { ok: false };
    if (kind === 'shovel' && !this.armedShovel) {
      const avail = (this.boosters.shovel || 0) > 0 || ((this.coop || this.net) && (this.shearsCd || 0) <= 0);
      if (!avail) { audio.sfx('error'); return { ok: false }; }
      this.armedShovel = true;
      this.bannerText('✂️ 请点选要修剪的棋盘格（再次点击金剪按钮可自动瞄准杂草）');
      audio.sfx('click');
      this.syncBoosterShelf();
      return { ok: true, armed: true };
    }
    return this.useBooster(kind);
  }

  // Agent 8 右侧三大园艺道具契约
  useBooster(kind, targetIdx) {
    if (!this.playing || this.toolLocked(kind) || !Array.isArray(this.board)) return { ok: false };
    this.boosters ||= { rainbow: 0, shovel: 0, shuffle: 0 };
    const species = this.species || FLOWER_IDS, rng = this.rng || Math.random;
    this.clearHint();
    this.idleT = 0;

    if (kind === 'rainbow') {
      const stocked = this.boosters.rainbow > 0;
      if (!stocked && !(this.dewCharge >= DEW_JAR_MAX)) return { ok: false };
      const res = runRainbowBooster(this.board, { cols: BOARD_COLS, rows: BOARD_ROWS, species, rng, targetSpecies: this.priorityFlower() });
      if (!res.ok) return { ok: false };
      if (stocked) this.boosters.rainbow--;
      else this.dewCharge = 0;
      this.armedShovel = false;
      // 花冠仍是本场最高花级。图鉴和合成成绩等手动做出花束再记录。
      this.best = 5;
      const scoreGained = this.applyResolution(res, { source: kind });
      const name = FLOWER_META[res.targetSpecies]?.name || '鲜花';
      this.bannerText(`🌈 清扫${name}，采下 ${res.matched} 朵 · 再做三连交单`);
      audio.sfx('fanfare');
      return { ok: true, kind, matched: res.matched, scoreGained };
    }

    if (kind === 'shovel') {
      const stocked = this.boosters.shovel > 0;
      this.armedShovel = false;
      if (!stocked && (!(this.coop || this.net) || this.shearsCd > 0)) {
        this.syncBoosterShelf();
        return { ok: false };
      }
      const res = runShovelBooster(this.board, targetIdx, { cols: BOARD_COLS, rows: BOARD_ROWS, species, rng });
      if (!res.ok) return { ok: false };
      if (stocked) this.boosters.shovel--;
      else this.shearsCd = SHEARS_CD;
      const scoreGained = this.applyResolution(res, { pivot: res.targetIdx, source: kind });
      if (!stocked && this.net) this.publishNet(true);
      this.bannerText(`✂️ 金剪清障，采下 ${res.matched} 朵 · 再做三连交单`);
      audio.sfx('harvest');
      return { ok: true, kind, targetIdx: res.targetIdx, matched: res.matched, scoreGained };
    }

    if (kind === 'shuffle') {
      if ((this.boosters.shuffle || 0) <= 0) return { ok: false };
      this.boosters.shuffle--;
      this.armedShovel = false;
      const res = runShuffleBooster(this.board, { cols: BOARD_COLS, rows: BOARD_ROWS, species, rng });
      if (res.litSpecies) this.specialsMade = (this.specialsMade || 0) + 1;
      syncFlowerHud(this);
      if (res.litIdx >= 0) this.pulseCells([res.litIdx], 'is-pop', 320);
      this.bannerText('🌬️ 微风拂过，花朵重新排列并点亮 1 束条纹花～');
      audio.sfx('pop', 3);
      return { ok: true, kind, litIdx: res.litIdx };
    }

    return { ok: false };
  }

  runSharedShearsBurst() {
    const res = runShovelBooster(this.board, undefined, { cols: BOARD_COLS, rows: BOARD_ROWS, species: this.species, rng: this.rng });
    if (res.ok) {
      this.spawnSpecialTiles(1);
      this.applyResolution(res, { pivot: res.targetIdx, source: 'shovel', actor: 'p2' });
      this.bannerText('✂️ 搭档已清障并点亮条纹花 · 再做三连打包');
    }
  }

  scoreHand(turn, waves) {
    this.handCount = (this.handCount || 0) + 1;
    this.preparedCount = (this.preparedCount || 0) + turn.prepared;
    this.dewCharge = (this.dewCharge || 0) + turn.charge;
    if (this.dewCharge >= DEW_JAR_MAX && this.boosters.rainbow < this.boosterCap) {
      this.boosters.rainbow++;
      this.dewCharge -= DEW_JAR_MAX;
    }
    this.dewCharge = Math.min(DEW_JAR_MAX, this.dewCharge);
    const before = this.score;
    this.addScore(turn.points);
    this.setCombo((this.combo || 0) + Math.min(3, waves || 1));
    return this.score - before;
  }

  // 道具可以填满心愿单。下一次手动消除才提交订单，避免工具连消反复充能或交货。
  applyResolution(res, { pivot = 24, instant = false, actor = 'p1', source = 'swap' } = {}) {
    const turn = flowerTurn(res, source, this.customers, this.activeRule);
    this.duo ||= { chain: 0, max: 0, last: null, lastAt: -99, bonus: 0, actor: null, actorAt: -99 };
    this.boosters ||= { rainbow: 0, shovel: 0, shuffle: 0 };
    this.customers ||= [];
    this.duo.actor = actor;
    this.duo.actorAt = this.elapsed || 0;

    this.totalMatched = (this.totalMatched || 0) + (res.matched || 0);
    this.weeded = (this.weeded || 0) + (res.weedsCleared || 0);
    this.dewsCleared = (this.dewsCleared || 0) + (res.dewsBroken || 0);
    if ((res.cascades || 0) > 1) this.cascadeWaves = (this.cascadeWaves || 0) + (res.cascades - 1);
    this.maxCascade = Math.max(this.maxCascade || 1, res.cascades || 1);

    for (const sp of res.specialsCreated || []) {
      this.specialsMade = (this.specialsMade || 0) + 1;
      const lv = sp.special === 'basket' || sp.special === 'rainbow' ? 5 : 4;
      if (turn.manual) this.recordBook(sp.t, lv);
    }

    const gained = turn.manual ? this.scoreHand(turn, res.cascades) : 0;
    this.feedCustomersWithHarvest(res.harvested || {}, { defer: !turn.manual });
    if (turn.manual) {
      const topHarvest = Object.entries(res.harvested || {}).sort((a, b) => b[1] - a[1])[0];
      if (topHarvest && !this.bestFlowerSpecies) this.bestFlowerSpecies = topHarvest[0];
      const chain = turn.prepared ? `备齐 ${turn.prepared} 束` : res.cascades > 1 ? `连消 ×${res.cascades}` : '成束';
      const full = this.boosters.rainbow >= this.boosterCap && this.dewCharge === DEW_JAR_MAX;
      const dew = this.toolLocked('rainbow') ? '' : full ? ' · 花露已满' : ` · 花露 +${turn.charge}`;
      const design = turn.morning ? ` · 含花期 +${turn.morning}` : res.specialsCreated?.length ? ' · 交换特效花可清场' : '';
      this.bannerText(`✨ ${chain} +${gained} 分${dew}${design}`);
    }
    if (res.reshuffled) this.bannerText('🌬️ 微风拂过，花朵重新排列～');

    syncFlowerHud(this);

    if (!instant) {
      const popCells = (res.steps?.[0]?.clearedIndices || [pivot]).slice(0, 12);
      this.pulseCells(popCells, 'is-pop', 260);
      audio.sfx((res.cascades || 1) >= 2 ? 'good' : 'pop', Math.min(6, res.cascades || 1));
      if (this.nikki) {
        this.nikki.setPose?.('wave');
        fx.petals?.(this.scene, new THREE.Vector3(0, 1.35, -1.25), Math.min(8, 3 + (res.cascades || 1)));
      }
    }
    if (this.net) this.publishNet(false);
    return gained;
  }

  // ——— 顾客订单生成、花瓣收集与交单闭环 ———
  orderBrief() {
    if (this.net && ['wedding', 'gift'].includes(this.activeRule)) return '优先凑齐心愿单，交给搭档选包装、系丝带，按包装品质加分';
    if (this.windowColors) return '帮橱窗收集不同颜色的单色花束，点选还缺的花色优先配花';
    return this.director.note;
  }

  // 关卡看关号；无尽每撑 45 秒，花束就像往后走了一关。
  get orderDepth() { return this.endless ? 1 + Math.min(11, Math.floor(this.elapsed / 45)) : this.stage; }

  bouquetRequests(use, slot) {
    const depth = this.orderDepth;
    const needMain = clamp(3 + Math.floor(depth / 4), 3, 5);
    const needAccent = clamp(2 + Math.floor(depth / 5), 2, 4);
    if (this.windowColors) {
      // 同时进店的客人尽量各取一种新花色，最后一色不会迟迟抽不到。
      const waiting = new Set(this.customers.map(c => c.reqs[0].t));
      const free = this.species.filter(t => !waiting.has(t));
      const fresh = free.filter(t => !this.windowColors.has(t));
      const color = pick(fresh.length ? fresh : free.length ? free : this.species);
      return [{ t: color, need: needMain + 1, got: 0 }];
    }
    if (this.shiftTheme?.id === 'wedding') {
      const pair = (this.delivered + slot) % 2 ? ['daisy', 'rose'] : ['rose', 'daisy'];
      return [{ t: pair[0], need: needMain, got: 0 }, { t: pair[1], need: needAccent, got: 0 }];
    }
    const favPool = this.species.filter(s => use.loved.includes(s));
    const mainSp = favPool.length && this.rng() < 0.72 ? pick(favPool) : pick(this.species);
    const reqs = [{ t: mainSp, need: needMain, got: 0 }];
    const simple = this.stage === 1 && !this.endless && this.activeRule !== 'gift' && this.delivered < 4;
    if (!simple && this.species.length >= 2) {
      const others = this.species.filter(s => s !== mainSp);
      const secSp = others[Math.floor(this.rng() * others.length)] || others[0];
      reqs.push({ t: secSp, need: needAccent, got: 0 });
    }
    return reqs;
  }
  spawnCustomer() {
    const usedSlots = new Set(this.customers.map((c) => c.slot));
    const slot = [0, 1, 2].find((s) => !usedSlots.has(s));
    if (slot === undefined) return null;

    const baseIdx = Math.abs((this.delivered | 0) + slot + (this.stage | 0));
    const resident = FLOWER_RESIDENTS[baseIdx % FLOWER_RESIDENTS.length] || FLOWER_RESIDENTS[0];
    const use = USES[Math.abs((this.delivered | 0) + slot) % USES.length] || USES[0];
    const reqs = this.bouquetRequests(use, slot);

    // 无尽的耐心随压力一直缩短，但给凑齐大花束留出最少 13 秒。
    const patMax = this.endless
      ? Math.round(Math.max(13, 38 / Math.pow(Math.max(0.85, this.pressure || 1), 0.8)) * Math.pow(1.25, this.perks.vase || 0))
      : Math.max(22, Math.round((38 - this.stage * 0.8) / Math.max(0.85, this.pressure || 1)));
    const ch = new Character(randomNpcLook(this.delivered + slot + 1));
    ch.root.position.set(SPOTS[slot], 0, 1.15);
    ch.root.rotation.y = Math.PI;
    this.scene.add(ch.root);

    // 婚礼捧花每份扎成四支小束，按束定价，花季倍率在交付时只乘一次。
    const totalNeed = reqs.reduce((s, r) => s + r.need, 0);
    if (!this.net && !this.windowColors && this.director?.bundle) {
      for (const r of reqs) r.need *= this.director.bundle;
    }
    const c = {
      slot,
      state: 'wait',
      pat: patMax,
      patMax,
      pt: null,
      reqs,
      items: reqs.map((r) => r.t),
      use: use.id,
      who: resident.name,
      residentId: resident.id,
      icon: resident.icon,
      baseCoins: 14 + totalNeed * 3,
      ch,
      bubble: null,
    };
    this.customers.push(c);
    showFlowerBubble(this, c);
    renderFlowerTip(this);
    return c;
  }

  feedCustomersWithHarvest(harvested, { defer = false } = {}) {
    const pool = { ...harvested };
    const extra = this.endless ? this.perks?.petal || 0 : 0;
    if (extra) for (const t of Object.keys(pool)) if (pool[t] > 0) pool[t] += extra;
    const readyList = [];
    const first = this.priorityOrder;
    const queue = first ? [first, ...this.customers.filter(c => c !== first)] : this.customers;
    for (const c of queue) {
      if (c.state !== 'wait') continue;
      let fed = false;
      for (const rq of c.reqs || []) {
        const avail = pool[rq.t] || 0;
        if (avail <= 0 || rq.got >= rq.need) continue;
        const take = Math.min(avail, rq.need - rq.got);
        rq.got += take;
        pool[rq.t] -= take;
        fed = true;
      }
      if (fed) c.justFed = true;
      if (flowerOrderReady(c)) readyList.push(c);
    }
    if (defer) {
      if (readyList.includes(this.priorityOrder)) this.priorityOrder = null;
      return;
    }
    for (const c of readyList) this.onCustomerReadyToServe(c);
  }

  onCustomerReadyToServe(c) {
    if (!c || c.state !== 'wait') return;
    if (this.net) {
      if (this.netJobs.length < PACK_CAP) {
        const job = {
          id: `j${++this.nextJobId}`,
          items: c.reqs.map((r) => ({ t: r.t, lv: 4 })).slice(0, 3),
          use: c.use,
          who: c.who || '',
          customer: c,
        };
        c.state = 'pack';
        this.netJobs.push(job);
        renderFlowerTip(this);
        this.bannerText(`📦 ${c.who}的花材已集齐，已传往搭档 3D 包装台！`);
        this.publishNet(true);
        return;
      }
    }
    if (this.coop) {
      if (queueFlowerPack(this, c)) {
        this.bannerText(`📦 ${c.who}的花束已送入右侧 P2 包装筐！`);
        return;
      }
    }
    const isGift = this.activeRule === 'gift';
    const preferWrap = isGift ? 'box' : useOf(c.use).preferWrap;
    this.completeCustomerOrder(c, { wrap: preferWrap });
  }

  completeCustomerOrder(c, { wrap = 'paper', packMult = 1, silent = false } = {}) {
    if (!c || c.state === 'done') return 0;
    c.state = 'done';
    const mainSp = c.reqs?.[0]?.t || 'rose';
    const loved = lovedFlowersForUse(c.use);
    const matchLoved = c.reqs?.some((r) => loved.includes(r.t));
    const loveMult = matchLoved ? 1.25 : 1;
    const speedBonus = c.patMax > 0 && c.pat / c.patMax > 0.6 ? 4 : 0;
    const baseEarned = Math.max(8, Math.round(((c.baseCoins || 24) + speedBonus) * loveMult));
    // 双机的五步包装已经按品质与配合结算，保持原有回执分值。
    const rate = this.net ? 1 : flowerOrderRate(this.activeRule, wrap);
    const earned = Math.max(8, Math.round(baseEarned * packMult * rate));

    this.delivered = (this.delivered || 0) + 1;
    if (this.shiftTheme && c.reqs?.length && c.reqs.every(r => r.got >= r.need)) {
      if (this.windowColors && c.reqs.length === 1) this.shiftCount = this.windowColors.add(mainSp).size;
      if (this.shiftTheme.id === 'wedding' && c.items.includes('rose') && c.items.includes('daisy')) this.shiftCount++;
    }
    stat('flower_orders', 1);
    this.recordBook(mainSp, 4);
    if ((c.reqs?.length || 0) >= 2 || wrap === 'box' || packMult > 1.05) this.recordBook(mainSp, 5);

    this.addScore(earned);
    considerFlowerMemorial(this, {
      flower: mainSp,
      lv: (this.best || 1) >= 5 ? 5 : 4,
      use: c.use,
      wrap,
      resident: c.who,
      score: earned,
    });

    if (!silent) {
      showFlowerReply(this, c.residentId || c.who, mainSp);
      audio.sfx('coin');
      if (c.ch?.root) {
        this.floatAt(c.ch.root.position.clone().add(new THREE.Vector3(0, 1.8, 0)), `+${earned}`, 'coin');
        fx.hearts(this.scene, c.ch.root.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 4);
      }
    }
    this.dismissCustomer(c);
    return earned;
  }

  newOrder() {
    return this.spawnCustomer();
  }

  dismissCustomer(c) {
    if (this.priorityOrder === c) {
      this.priorityOrder = null;
      this.clearHint();
      syncFlowerShearsBtn(this);
    }
    c.bubble?.remove();
    c.bubble = null;
    if (c.ch?.root) {
      this.scene.remove(c.ch.root);
      disposeSceneResources(c.ch.root);
    }
    this.customers = (this.customers || []).filter((x) => x !== c);
    renderFlowerTip(this);
  }

  // ——— 大喵应援技能（清光杂草 + 全员回满耐心 + 绽放 2 朵特殊花束并连消）———
  canMomoSkill() {
    const hasBoard = Array.isArray(this.board) && this.board.some(Boolean);
    const needPat = (this.customers || []).some((c) => c?.state === 'wait' && c.pat < c.patMax);
    return hasBoard || needPat;
  }

  onMomoSkill() {
    if (!this.canMomoSkill()) return false;
    this.cancelDrag?.();

    let clearedWeeds = 0;
    const isFullBoard = Array.isArray(this.board) && this.board.length === BOARD_SIZE;
    if (Array.isArray(this.board) && this.board.length) {
      for (let i = 0; i < this.board.length; i++) {
        if (isWeed(this.board[i])) {
          this.board[i] = null;
          clearedWeeds++;
        } else if (isFlower(this.board[i]) && this.board[i].dew) {
          this.board[i].dew = false;
          this.dewsCleared = (this.dewsCleared || 0) + 1;
        }
      }
      if (clearedWeeds > 0) {
        this.weeded = (this.weeded || 0) + clearedWeeds;
        if (isFullBoard) {
          applyGravityAndRefill(this.board, { cols: BOARD_COLS, rows: BOARD_ROWS, species: this.species, rng: this.rng });
        }
      }
    }

    for (const c of this.customers || []) {
      if (c?.state === 'wait' && Number.isFinite(c.patMax)) {
        c.pat = c.patMax;
        if (c.pt) c.pt.style.transform = 'scaleX(1)';
      }
    }

    if (isFullBoard) {
      const spawned = this.spawnSpecialTiles(2);
      const burst = runShovelBooster(this.board, spawned[0] ?? 24, { cols: BOARD_COLS, rows: BOARD_ROWS, species: this.species || ['rose', 'daisy', 'tulip', 'lavender'], rng: this.rng || Math.random });
      if (burst.ok) this.applyResolution(burst, { instant: true, source: 'momo' });
    } else {
      this.spawnSpecialTiles(2);
    }

    const bonus = clearedWeeds * WEED_SCORE;
    if (bonus) this.addScore(bonus);
    syncFlowerHud(this);
    const weed = bonus ? `除草 +${bonus}，` : '';
    this.bannerText(`🐾 大喵${weed}回满耐心 · 再做三连交单`);
    return true;
  }

  publishNet(immediate = false) {
    if (!this.net) return;
    const host = buildFlowerNetHostState(this);
    if (immediate && this.net.publishNow) void this.net.publishNow(host);
    else this.net.publish?.(host);
  }

  stageTrialStatus() {
    return computeFlowerStageTrialStatus(this, this.director);
  }

  resultLines() {
    const lines = buildFlowerResultLines(this);
    const trial = this.stageTrialStatus();
    if (!this.endless && trial) lines.push(['本关花艺试炼', trial.text + (trial.done ? ' · 已达成' : '')]);
    return lines;
  }

  coachDoneCount() {
    return Math.max(this.delivered || 0, this.handCount || 0);
  }
  coachStep() {
    const mv = this.hintPair || this.recommendedSwap();
    if (this.sel >= 0 && mv && (this.sel === mv.a || this.sel === mv.b)) {
      const to = this.sel === mv.a ? mv.b : mv.a;
      return { text: '再点发光的邻格，交换这两朵花。', el: this.cellEls?.[to] || null };
    }
    if (mv) return { text: '点发光的花，换到邻格凑同色三连。', el: this.cellEls?.[mv.a] || null };
    return { text: '交换邻格，凑三朵同色花。', el: this.boardEl || null };
  }

  tick(dt) {
    this.nikki?.update?.(dt);
    this.momo?.update?.(dt);
    this.partner?.update?.(dt);

    if (this.shearsCd > 0) {
      const prev = Math.ceil(this.shearsCd);
      this.shearsCd = Math.max(0, this.shearsCd - dt);
      if (Math.ceil(this.shearsCd) !== prev) syncFlowerShearsBtn(this);
    }

    if (this.replyToastEl && !this.replyToastEl.hidden && this.elapsed >= (this.replyHideAt || 0)) {
      this.replyToastEl.hidden = true;
    }

    if (this.coop && this.packNeedleEl) {
      const pos = computeFlowerPackNeedle(this.elapsed);
      this.packNeedleEl.style.left = `${(pos * 100).toFixed(1)}%`;
    }

    if (!this.playing) return;

    // 顾客补充与耐心衰减
    if (this.customers.length < 3) {
      const before = Math.ceil(this.spawnT);
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnCustomer();
        const interval = !this.net && this.director?.interval;
        this.spawnT = interval || rand(2.7, 4.5) / clamp(this.pressure || 1, 0.85, this.endless ? 2 : 1.15);
      } else if (!this.customers.length && Math.ceil(this.spawnT) !== before) {
        renderFlowerTip(this);
      }
    }

    const expired = [], walkedOut = [];
    for (const c of this.customers) {
      if (c.state === 'out') {
        if (c.ch?.root) c.ch.root.position.x -= 5.2 * dt;
        if (!c.ch?.root || c.ch.root.position.x <= -13.5) walkedOut.push(c);
        continue;
      }
      if (c.bubble && c.ch?.root) {
        const p = app.project(c.ch.root.position.clone().add(new THREE.Vector3(0, 2.05, 0)), this.camera);
        const safeX = this.dodgeSideHud ? this.dodgeSideHud(p.x, p.y, 118, 36) : p.x;
        c.bubble.style.left = `${safeX}px`;
        c.bubble.style.top = `${p.y}px`;
      }
      if (c.state !== 'wait' || flowerOrderReady(c)) continue;
      c.pat = Math.max(0, c.pat - dt);
      if (c.pt && c.patMax > 0) c.pt.style.transform = `scaleX(${clamp(c.pat / c.patMax, 0, 1).toFixed(3)})`;
      if (c.pat <= 0) expired.push(c);
    }
    for (const c of walkedOut) this.dismissCustomer(c);
    for (const c of expired) {
      c.state = 'done';
      this.lastMissWhy = `${c.who}等候超时离开`;
      this.setCombo(0);
      this.loseLife();
      audio.sfx('error');
      this.dismissCustomer(c);
    }

    // 5 秒无操作智能呼吸提示（若盘面陷入无解死局则先温和重排保底）
    this.idleT += dt;
    if (this.idleT >= 5 && !this.hintPair) {
      let mv = this.recommendedSwap();
      if (!mv && ensurePlayableBoard(this.board, { cols: BOARD_COLS, rows: BOARD_ROWS, species: this.species, rng: this.rng })) {
        for (let i = 0; i < this.board.length; i++) renderFlowerCell(this, i);
        mv = this.recommendedSwap();
      }
      if (mv) {
        this.hintPair = { a: mv.a, b: mv.b };
        renderFlowerCell(this, mv.a);
        renderFlowerCell(this, mv.b);
      }
    }

    // 单人 AI 搭档轻度协助（不代消棋盘，仅定期帮忙安抚耐心低谷顾客）
    if (!this.coop && !this.net) {
      this.partnerAITime = (this.partnerAITime || 0) + dt;
      if (this.partnerAITime >= 10) {
        this.partnerAITime = 0;
        const urgent = this.customers.find((c) => c.state === 'wait' && c.pat / c.patMax < 0.45);
        if (urgent) {
          urgent.pat = Math.min(urgent.patMax, urgent.pat + urgent.patMax * 0.25);
          if (urgent.pt) urgent.pt.style.transform = `scaleX(${clamp(urgent.pat / urgent.patMax, 0, 1).toFixed(3)})`;
        }
      }
    }

    if (this.net) {
      this._netSyncAcc = (this._netSyncAcc || 0) + dt;
      if (this._netSyncAcc >= 0.5) {
        this._netSyncAcc = 0;
        this.publishNet(false);
      }
    }
  }

  onFinish() {
    closeFlowerPanel(this);
    flushFlowerPacks(this);
    if (!this.handCount && !this.delivered && this.score) this.addScore(-this.score);

    const fallbackSpecies = this.bestFlowerSpecies || this.species[0] || 'rose';
    if (!this.bestCard && (this.handCount > 0 || this.delivered > 0)) {
      considerFlowerMemorial(this, {
        flower: fallbackSpecies,
        lv: this.best >= 5 ? 5 : 4,
        use: 'birthday',
        wrap: 'paper',
        resident: '诺诺伊',
        score: Math.max(12, this.score || 12),
      });
    }

    if (this.bestCard) {
      S.flowerVase = this.bestCard.flower || fallbackSpecies;
      S.flowerCard = { ...this.bestCard };
    }
    if (this.replies?.length) S.flowerReplies = this.replies.slice(-6);

    if (this.net) this.publishNet(true);
  }

  onExit() {
    closeFlowerPanel(this);
    for (const c of this.customers || []) c.bubble?.remove();
    if (this.net) {
      this.net.setHandler?.(null);
      void this.net.leave?.();
    }
    super.onExit();
  }
}
