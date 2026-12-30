// 第六家商店：奇妙料理屋 (BistroGame) —— 胡闹厨房 Overcooked! 2 × 速速上菜 PlateUp!
import { S } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, rand, pick, clamp, squashPulse } from '../core/util.js';
import { ui, svg } from '../ui/ui.js';
import { MiniGame } from './common.js';
import { BISTRO_LEVELS, bistroLevel, bistroMap } from '../shared/bistro-levels.js';
import { enhanceBistroStageCraft, fitBistroCamera, bistroStationScreenPoint } from './bistro-decor.js';
import { buildBistroCounter, mountBistroCounter, updateBistroCounter, fitBistroCounter, tapBistroCounter, dropBistroCounter, counterScreenPoint, counterFloat, togglePrep, closePrep } from './bistro-counter.js';
import {
  BISTRO_REROLL_COST, lockBistroDraftCard, rerollBistroDraft, draftBistroRogueliteCard,
  ringBistroCallBell, recordBistroStrike, chooseBistroFranchisePerk, syncBistroRogueliteMods,
} from './bistro-rogue.js';
import {
  buildBistroScene, getStationSpot, getStationAt, isNearStation, isStationStaffed,
  getBoardWorldPos, getPotWorldPos, syncBistro3DKitchen, spawnBistroProjectile,
  landBistroProjectile, clearBistroProjectiles, stepBistroMapExtras,
  stepBistroActorsAndScene, stepBistroVisualGizmos,
} from './bistro-scene.js';
import {
  BISTRO_INGS, BISTRO_RECIPES, BISTRO_COLD, BISTRO_SAUCE, BISTRO_CRAFT_RECIPES,
  BISTRO_GATE, BISTRO_PARTY_WINDOW, BISTRO_THEMES, AI_ROLES, mountBistroHud,
  syncBistroCoopPill, syncBistroCandyHud, chooseBistroAuto,
  markBistroPriority, toggleBistroChallenge, endBistroChallengeDay, cycleBistroAiRole,
  nextBistroUpgrade, buyBistroUpgrade, mountBistroWorldTags, updateBistroWorldTags,
  tapBistroStation, dropBistroStation, renderBistroOrders, renderBistroStations,
  computeNextRecommendation, formatBistroBlockSummary, buildBistroResultLines,
} from './bistro-panels.js';

export class BistroGame extends MiniGame {
  constructor(game, netRoom = null) {
    super(game, 'bistro', { duration: 80, stars: [110, 220, 340], fov: 42 });
    this.refAspect = 1.75;
    this.net = netRoom || game?.playOpts?.net || null;
    if (!this.net && game?.playOpts?.coop !== true && this.coop && (window.NikkiNative || (window.matchMedia?.('(pointer: coarse)')?.matches && !window.matchMedia?.('(any-pointer: fine)')?.matches))) this.coop = false;
    this.candyStock = 3; this.candyMax = 5; this.candyCd = 0; this.candyUsed = 0;
    this.ings = BISTRO_INGS;
    // 关卡模式按 10 关关卡表固定厨房、菜单与机关；无尽模式沿用原轮换
    this.level = bistroLevel(this.stage, this.endless);
    this.map = bistroMap(this.level);
    this.pendingAct = { nikki: null, partner: null };
    this.stuckT = { nikki: 0, partner: 0 };
    this.portalCd = { nikki: 0, partner: 0 };
    this.theme = BISTRO_THEMES[((this.stage || 1) - 1) % BISTRO_THEMES.length];
    if (this.modifier?.id === 'windmill') this.theme = BISTRO_THEMES[1];
    if (this.level) this.theme = BISTRO_THEMES.find((t) => t.id === this.level.theme) || this.theme;
    if (this.level) {
      this.recipes = [
        ...BISTRO_RECIPES.filter((r) => this.level.recipes.includes(r.id)),
        ...(this.level.cold ? [BISTRO_COLD] : []),
        ...(this.level.sauce ? [BISTRO_SAUCE] : []),
      ];
      const starMul = this.level.n === 1 ? 0.75 : this.level.n === 2 ? 0.88 : 1;
      this.starAt = this.starAt.map((v) => Math.round(v * starMul));
    } else {
      const hotRecipes = BISTRO_RECIPES.slice(0, Math.min(BISTRO_RECIPES.length, 2 + Math.floor(this.lv / 2)));
      this.recipes = [...hotRecipes, ...BISTRO_CRAFT_RECIPES];
    }
    // 6步空间工序链状态：备菜篮 -> 案板(2) -> 炉灶(2) -> 净盘装盘台 -> 传菜窗订单(3) -> 水槽脏盘回收
    this.boards = [
      { ing: null, prog: 0, need: 1.5, done: false },
      { ing: null, prog: 0, need: 1.5, done: false },
    ];
    this.pots = [
      { ings: [], prog: 0, need: 3.4, state: 'idle', overT: 0 },
      { ings: [], prog: 0, need: 3.4, state: 'idle', overT: 0 },
    ];
    this.cleanPlates = this.level?.plates ?? 3;
    this.dirtyPlates = 0;
    this.washProg = 0;
    this.platedDishes = [];
    this.maxOrders = 3;
    this.orders = [null, null, null];
    this.spawnT = 0.4;
    this.aiRoleIdx = 0;
    this.aiTickT = 0.6;
    this.kitchenBudget = 20; // 仅本局使用，正确交单补12；与正式噗灵分离
    this.chopCd = 0;
    // 设备二选一：本局只能在自动切菜 / 自动洗碗里选一个；起火关不给防糊锅
    this.upgrades = { autoChop: false, smartPot: this.lv >= 4 && !this.level?.fire, turboSink: false };
    this.fireCount = 0;
    this.extinguished = 0;
    this.autoChoice = null;
    this.gateOpen = true;
    this.gateLeft = BISTRO_GATE.open;
    this.projectiles = [];
    this.prioritySlot = -1;
    this.challenge = null;
    this.prepPending = false;
    this.challengeBonus = 0;
    // PlateUp 式肉鸽三选一抽卡、传承三选一锁定与差评满 3 次机制
    this.strikes = 0;
    this.maxStrikes = 3;
    this.strikeOut = false;
    this.rogueliteDay = 1;
    this.rogueliteCards = [];
    this.activeRogueliteCards = this.rogueliteCards;
    this.franchiseChoice = null;
    this.activeFranchisePerks = [];
    this.coins = 0;
    this.deliveryCoins = 0;
    this.tipsEarned = 0;
    this.rogueliteMods = { chopSpeed: 1, cookSpeed: 1, revenueMul: 1, patienceBonus: 0, patienceDecay: 1, tipBonusCoins: 0 };
    this.rogueliteDraft = BISTRO_LEVELS.rollDraft(1, this.stage || 1);
    this.lockedCard = null;
    this.rerollCount = 0;
    this.bellRings = 0;
    this.cartCombo = 0;
    this.maxCartCombo = 0;
    this.cartComboT = 0;
    this.lastServeAt = -99;
    this.blockLog = {};
    this.relayCount = 0;
    this.potWait = 0;
    this.partyServed = 0;
    this.unsaucedServed = 0;
    this.sauceAdded = 0;
    this.coldServed = 0;
    this.served = 0;
    this.throwHits = 0;
    this.burntCount = 0;
    this.washedCount = 0;
    this.lost = 0;
    this.p1Keys = {};
    this.p2Keys = {};
    this.islandAngle = 0;
    this.build();
    this.mount();
  }
  // 局内小费与厨房预算另算。只有无尽厨房已经送达的急单在打烊时兑现。
  get serviceAward() {
    if (!this.endless || this.net || this.practice || this.isCamp) return null;
    return this.deliveryCoins > 0 ? { label: '闪送急单奖金', amount: this.deliveryCoins } : null;
  }
  onEnter() {
    this.momo?.setCloak?.(S.momoCloak);
    this.enterT = performance.now();
    audio.startMusic('bistro');
  }
  build() {
    this.counter = !this.level;
    if (this.counter) { buildBistroCounter(this); return; }
    buildBistroScene(this); enhanceBistroStageCraft(this);
  }
  mount() {
    mountBistroHud(this);
    if (this.net) this.coopEl?.remove?.();
    this.candyBtn = h('button', {
      type: 'button', class: 'bistro-adv bistro-candy-btn bento-tile', 'data-bistro-candy': '1',
      title: '派发暖心迎宾水果糖（快捷键 H）：恢复焦急食客 +45% 耐心、全店 +15% 耐心，甜蜜好感 +10',
      onclick: () => this.giveCandy(),
    }, svg('candy'), `迎宾糖果 ×${this.candyStock ?? 3} (H)`);
    (this.controls?.querySelector('.bistro-dock') || this.hudEl)?.append?.(this.candyBtn);
    this.on?.(window, 'keydown', (e) => {
      if (!e.repeat && this.playing && !this.prepPending && ui.modals === 0 && e.code === 'KeyH' && !e.target?.closest?.('input,textarea,select,[contenteditable="true"]')) {
        this.giveCandy();
      }
    });
    this.syncCandyHud();
    if (this.counter) mountBistroCounter(this);
  }
  onResize() { (this.counter ? fitBistroCounter : fitBistroCamera)(this); }
  tapStation(pick) { return (this.counter ? tapBistroCounter : tapBistroStation)(this, pick); }
  dropStation(src, target) { return (this.counter ? dropBistroCounter : dropBistroStation)(this, src, target); }
  stationScreenPoint(kind, index = 0) { return (this.counter ? counterScreenPoint : bistroStationScreenPoint)(this, kind, index); }
  floatAt(v3, text, cls) {
    if (!this.counter) return super.floatAt(v3, text, cls);
    const s = counterFloat(text, cls);
    return s ? super.floatAt(v3, s, cls) : undefined;
  }
  lockDraftCard(cardIdOrIdx = 0) { return lockBistroDraftCard(this, cardIdOrIdx); }
  rerollDraft(cost = BISTRO_REROLL_COST) { return rerollBistroDraft(this, cost); }
  draftRogueliteCard(cardId) { return draftBistroRogueliteCard(this, cardId); }
  activateFranchisePerk(perkId) { return chooseBistroFranchisePerk(this, perkId); }
  ringCallBell() { return ringBistroCallBell(this); }
  recordStrike(reason = 'miss') { return recordBistroStrike(this, reason); }
  clearMovement() { this.p1Keys = {}; this.p2Keys = {}; this.nikkiTarget = null; this.partnerTarget = null; }
  onPause() { this.clearMovement(); }
  chooseAuto(kind) { return chooseBistroAuto(this, kind); }
  stationSpots(kind) { return this.counterSpots ? this.counterSpots[kind] : getStationSpot(this, kind); }
  at(kind, y) { return getStationAt(this, kind, y); }
  actorFor(kind) {
    if (!this.coop) return 'nikki';
    return kind === 'prep' || kind === 'crate' ? 'nikki' : 'partner';
  }
  nearStation(kind, who = 'nikki') { return isNearStation(this, kind, who); }
  requireNear(kind, byAi = false, retry = null) {
    if (byAi) return true;
    if (this.level && retry) {
      const who = this.actorFor(kind);
      if (this.nearStation(kind, who)) return true;
      const spot = this.stationSpots(kind);
      if (!spot) return true;
      this[who === 'partner' ? 'partnerTarget' : 'nikkiTarget'] = spot;
      this.pendingAct[who] = { kind, retry };
      this.stuckT[who] = 0;
      return false;
    }
    return true;
  }
  gateState() {
    const phase = (this.elapsed || 0) % BISTRO_GATE.period;
    const open = phase < BISTRO_GATE.open;
    return { open, left: open ? BISTRO_GATE.open - phase : BISTRO_GATE.period - phase };
  }
  markPriority(slot) { return markBistroPriority(this, slot); }
  toggleChallenge() { return toggleBistroChallenge(this); }
  togglePrep() { return togglePrep(this); }
  closePrep() { return closePrep(this); }
  endChallengeDay() { return endBistroChallengeDay(this); }
  // ---------- 冷拼 ----------
  plateColdDish(byAi = false) {
    if (!this.playing) return false;
    if (!this.requireNear('prep', byAi, () => this.plateColdDish())) return false;
    const doneBoards = this.boards.filter((b) => b.ing && b.done);
    const cold = this.recipes.find((r) => r.craft === 'cold');
    const ings = doneBoards.map((b) => b.ing);
    const match = cold && [...cold.ings].sort().join('+') === [...ings].sort().join('+');
    if (!match) {
      this.noteBlock('切配', '冷拼', byAi);
      if (!byAi) {
        audio.sfx('error');
        this.floatAt(this.at('chop', 2.4), '冷拼要在两块案板上都切好（芝士 + 生菜）才能装盘', 'bad');
      }
      return false;
    }
    if (this.cleanPlates <= 0) {
      this.noteBlock('洗碗', '冷拼', byAi);
      if (!byAi) { audio.sfx('error'); this.floatAt(this.at('pass', 2.4), '没有干净餐盘了！先按 V 洗碗', 'bad'); }
      return false;
    }
    this.cleanPlates--;
    for (const b of doneBoards) { b.ing = null; b.prog = 0; b.done = false; b.autoFinished = false; b.autoGrabT = 0; }
    this.platedDishes.push({ recipe: cold, hotT: 0, sauce: true, sauceHot: false, cold: true });
    this.coldMade = (this.coldMade || 0) + 1;
    this.focusStation('prep', byAi);
    audio.sfx('perfect');
    this.floatAt(this.at('chop', 2.5), `装好冷盘：${cold.name}（免火）`, 'good');
    this.renderStations(); this.renderOrders();
    return true;
  }
  // ---------- 最后淋酱 ----------
  sauceDish(byAi = false) {
    if (!this.playing) return false;
    if (!this.requireNear('serve', byAi, () => this.sauceDish())) return false;
    const dish = this.platedDishes.find((d) => d.recipe?.craft === 'sauce' && !d.sauce);
    if (!dish) {
      this.noteBlock('装盘', '淋酱', byAi);
      if (!byAi) { audio.sfx('error'); this.floatAt(this.at('pass', 2.6), '架上没有可淋酱的菜（酱香炙肉要先装盘）', 'bad'); }
      return false;
    }
    dish.sauce = true;
    dish.sauceHot = (dish.hotT || 0) > 0;
    this.sauceAdded++;
    audio.sfx('perfect');
    this.floatAt(this.at('pass', 2.8), dish.sauceHot ? '最后淋酱完成：趁热上菜价值更高' : '已淋酱（凉了，只加一点价值）', 'good');
    this.renderStations();
    return true;
  }
  noteBlock(from, to, byAi = false) {
    const key = `${from}>${to}`;
    const rec = this.blockLog[key] || { you: 0, ai: 0 };
    rec[byAi ? 'ai' : 'you']++;
    this.blockLog[key] = rec;
  }
  blockSummary() { return formatBistroBlockSummary(this); }
  focusStation(kind, byAi = false) {
    const target = this.counterStand && kind === 'prep' ? this.counterStand[byAi ? 'partner' : 'nikki'] : this.stationSpots(kind);
    if (!target || (this.level && !byAi)) return;
    if (kind === 'prep' && !byAi) this.nikkiTarget = target;
    else this.partnerTarget = target;
  }
  stationStaffed(kind) { return isStationStaffed(this, kind); }
  blockedAt(x, z, r = 0.32) {
    const [x0, x1, z0, z1] = this.map.bounds;
    if (x < x0 || x > x1 || z < z0 || z > z1) return true;
    const hit = (b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r;
    for (const b of this.blocks) if (hit(b)) return true;
    const isl = this.map.island;
    if (isl && this.islandGroup?.position) {
      const turned = Math.abs(Math.round((this.islandGroup.rotation?.y || 0) / (Math.PI / 2))) % 2 === 1;
      if (hit({ x: this.islandGroup.position.x, z: this.islandGroup.position.z, w: turned ? isl.d : isl.w, d: turned ? isl.w : isl.d })) return true;
    }
    for (const w of this.waters) {
      if (Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2) {
        const pl = this.plank, pz = pl?.mesh?.position?.z ?? 0;
        if (!pl || !(Math.abs(z - pz) < pl.d / 2 - 0.1)) return true;
      }
    }
    return false;
  }
  moveActor(actor, dx, dz) {
    const pos = actor?.root?.position;
    if (!pos) return 0;
    const x0 = pos.x, z0 = pos.z;
    if (!this.blockedAt(pos.x + dx, pos.z)) pos.x += dx;
    if (!this.blockedAt(pos.x, pos.z + dz)) pos.z += dz;
    return Math.hypot(pos.x - x0, pos.z - z0);
  }
  lineClear(x0, z0, x1, z1) {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(dist / 0.25));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.blockedAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.26)) return false;
    }
    return true;
  }
  findKitchenPath(sx, sz, tx, tz) {
    if (this.lineClear(sx, sz, tx, tz)) return [[tx, tz]];
    const [bx0, bx1, bz0, bz1] = this.map.bounds;
    const step = 0.45, cols = Math.max(4, Math.round((bx1 - bx0) / step)), rows = Math.max(4, Math.round((bz1 - bz0) / step));
    const toCell = (x, z) => [clamp(Math.round((x - bx0) / step), 0, cols), clamp(Math.round((z - bz0) / step), 0, rows)];
    const toWorld = (c, r) => [bx0 + c * step, bz0 + r * step];
    const [sc, sr] = toCell(sx, sz), [tc, tr] = toCell(tx, tz);
    const key = (c, r) => c * 64 + r;
    const open = [{ c: sc, r: sr, g: 0, f: Math.hypot(tc - sc, tr - sr) }];
    const gScore = new Map([[key(sc, sr), 0]]), came = new Map(), closed = new Set();
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    let bestKey = key(sc, sr), bestDist = Math.hypot(tc - sc, tr - sr), iter = 0;
    while (open.length && iter++ < 480) {
      open.sort((a, b) => a.f - b.f);
      const cur = open.shift(), k = key(cur.c, cur.r);
      if (closed.has(k)) continue;
      closed.add(k);
      const dGoal = Math.hypot(tc - cur.c, tr - cur.r);
      if (dGoal < bestDist) { bestDist = dGoal; bestKey = k; }
      if (cur.c === tc && cur.r === tr) { bestKey = k; break; }
      for (const [dc, dr, cost] of dirs) {
        const nc = cur.c + dc, nr = cur.r + dr;
        if (nc < 0 || nc > cols || nr < 0 || nr > rows) continue;
        const nk = key(nc, nr);
        if (closed.has(nk)) continue;
        const [wx, wz] = toWorld(nc, nr);
        if (!(nc === tc && nr === tr) && this.blockedAt(wx, wz, 0.25)) continue;
        const ng = cur.g + cost;
        if (ng < (gScore.get(nk) ?? 1e9)) {
          gScore.set(nk, ng); came.set(nk, k);
          open.push({ c: nc, r: nr, g: ng, f: ng + Math.hypot(tc - nc, tr - nr) });
        }
      }
    }
    const raw = [[tx, tz]], startK = key(sc, sr);
    let curK = bestKey;
    while (curK !== undefined && curK !== startK) {
      raw.unshift(toWorld(Math.floor(curK / 64), curK % 64));
      curK = came.get(curK);
    }
    const pts = [];
    let ax = sx, az = sz;
    for (let i = 0; i < raw.length; i++) {
      if (i < raw.length - 1 && this.lineClear(ax, az, raw[i + 1][0], raw[i + 1][1])) continue;
      pts.push(raw[i]);
      ax = raw[i][0]; az = raw[i][1];
    }
    return pts.length ? pts : [[tx, tz]];
  }
  stepMapExtras(dt) { stepBistroMapExtras(this, dt); }
  mountWorldTags() { if (!this.counter) mountBistroWorldTags(this); }
  updateWorldTags() { if (!this.counter) updateBistroWorldTags(this); }
  syncCardAndPerkMods() { return syncBistroRogueliteMods(this); }
  kitchenFlow() {
    const mods = this.syncCardAndPerkMods();
    const prepTurn = Math.floor((this.elapsed || 0) / 6) % 2 === 0;
    const steady = Math.sin((this.elapsed || 0) * 1.4) >= 0;
    const basePrep = this.theme.id === 'windmill' ? (prepTurn ? 1.3 : 0.8) : this.level?.surge && !steady ? 0.6 : 1;
    const baseCook = this.theme.id === 'windmill' ? (prepTurn ? 0.8 : 1.3) : 1;
    return {
      prep: +(basePrep * (mods.chopSpeed || 1)).toFixed(4),
      cook: +(baseCook * (mods.cookSpeed || 1)).toFixed(4),
      patienceDecay: +(mods.patienceDecay || 1).toFixed(4),
      cleanSpeed: +(this.cleanSpeedMult || mods.cleanSpeedMult || 1).toFixed(4),
      tossBonus: this.theme.id === 'harbor' && steady ? 4 : 0,
      note: this.theme.id === 'windmill' ? (prepTurn ? '切配加速' : '烹饪加速') : this.theme.id === 'harbor' ? (steady ? '平稳窗口·抛投+4' : this.level?.surge ? '浪涌·切配变慢' : '浪涌·等待平稳') : this.theme.id === 'magic' ? '自动切配·保温' : '分站接力·抛投+4',
    };
  }
  cycleAiRole() { return cycleBistroAiRole(this); }
  nextKitchenUpgrade() { return nextBistroUpgrade(this); }
  buyKitchenUpgrade() { return buyBistroUpgrade(this); }
  // 工序 1：取生鲜上案板
  takeIngredient(idx, byAi = false) {
    if (!this.playing || !BISTRO_INGS[idx]) return false;
    if (!this.requireNear(this.level ? 'crate' : 'prep', byAi, () => this.takeIngredient(idx))) return false;
    const ing = BISTRO_INGS[idx];
    const b = this.boards.find((x) => !x.ing);
    if (!b) {
      audio.sfx('error');
      this.floatAt(this.at('chop', 2.3), '案板已满，先点案板切配，切好再点一下下锅！', 'bad');
      return false;
    }
    b.ing = ing.id; b.prog = 0; b.done = false; b.autoFinished = false; b.autoGrabT = 0;
    this.nikki?.setPose?.('work');
    this.poseT = 0.35;
    this.focusStation('prep', byAi);
    audio.sfx('pop');
    this.renderStations();
    return true;
  }
  // 工序 2：切配案板
  chopAction(byAi = false, at = -1) {
    if (!this.playing || this.chopCd > 0) return false;
    if (!this.requireNear('prep', byAi, () => this.chopAction())) return false;
    const b = this.boards[at]?.ing && !this.boards[at].done ? this.boards[at] : this.boards.find((x) => x.ing && !x.done);
    if (!b) {
      if (this.boards.some((x) => x.ing && x.done)) return false;
      const needIng = this.findNeededIngredient();
      if (needIng >= 0) return this.takeIngredient(needIng, byAi);
      this.noteBlock('备菜', '切配', byAi);
      audio.sfx('error');
      return false;
    }
    this.chopCd = 0.3;
    this.focusStation('prep', byAi);
    const bIdx = this.boards.indexOf(b);
    if (this.boardHolders?.[bIdx]) squashPulse(this.boardHolders[bIdx], 0.22, 0.18, 1);
    b.prog = Math.min(b.need, b.prog + 0.65 * this.kitchenFlow().prep * (this.stationStaffed('prep') ? 1.2 : 1));
    if (b.prog >= b.need) {
      b.done = true;
      audio.sfx('chop');
      audio.sfx('perfect');
      this.floatAt(this.at('chop', 2.4), '切配完成！再点一下下锅', 'good');
    } else {
      audio.sfx('chop');
    }
    this.nikki?.setPose?.('work');
    this.poseT = 0.3;
    this.renderStations();
    return true;
  }
  // 工序 3：隔空抛投切好的食材入锅
  throwToPot(byAi = false, at = -1, potAt = -1) {
    if (!this.playing) return false;
    if (!this.requireNear(this.level ? 'prep' : 'cook', byAi, () => this.throwToPot())) return false;
    const b = this.boards[at]?.ing && this.boards[at].done ? this.boards[at] : this.boards.find((x) => x.ing && x.done);
    if (!b) {
      this.noteBlock('切配', '抛投', byAi);
      if (!byAi) {
        audio.sfx('error');
        this.floatAt(this.at('chop', 2.4), '先点案板把食材切好，再下锅', 'bad');
      }
      return false;
    }
    const open = this.pots[potAt];
    let pot = open && open.ings.length < 2 && open.state !== 'burnt' && open.state !== 'fire' ? open : null;
    if (!pot) pot = this.pots.find((p) => p.ings.length === 1 && p.state !== 'burnt' && this.canCombineInPot(p.ings[0], b.ing));
    if (!pot) pot = this.pots.find((p) => p.ings.length < 2 && p.state !== 'burnt');
    if (!pot) {
      this.noteBlock('装盘', '抛投', byAi);
      if (!byAi) {
        audio.sfx('error');
        this.floatAt(this.at('stove', 2.4), '两口锅都满了，先点熟了的锅装盘！', 'bad');
      }
      return false;
    }
    const ingId = b.ing, from = this.boardWorldPos(b), to = this.potWorldPos(pot);
    b.ing = null; b.prog = 0; b.done = false; b.autoFinished = false; b.autoGrabT = 0;
    pot.ings.push(ingId);
    if (pot.state === 'idle' || pot.state === 'cooked') {
      pot.state = 'cooking';
      pot.prog = Math.min(pot.prog, pot.need * 0.45);
      pot.overT = 0;
    }
    const flow = this.kitchenFlow();
    const tailwind = flow.tossBonus > 0;
    if (tailwind && pot.state === 'cooking') {
      pot.prog = Math.min(pot.need * 0.85, pot.prog + pot.need * 0.35);
    }
    this.throwHits++;
    const relay = this.stationStaffed('prep') && this.stationStaffed('cook');
    if (relay) this.relayCount++;
    const portalCross = !!(this.portals && Math.sign(from[0]) !== Math.sign(to[0]));
    const bonus = (this.modifier?.id === 'throw_bonus' ? 16 : 10) + flow.tossBonus + (relay ? 4 : 0);
    this.addScore(bonus);
    spawnBistroProjectile(this, { ingId, from, to, pot, bonus, relay, byAi, portalCross });
    this.focusStation('cook', byAi);
    audio.sfx('whoosh');
    const p = { x: to[0], y: 2.6, z: to[2] };
    this.floatAt(p, `空中妙传 +${bonus}${tailwind ? ' · 顺风暴击' : ''}${relay ? ' · 分站接力' : ''}${portalCross ? ' · 穿门闪送' : ''}`, 'good');
    fx.sparkle(this.scene, p, 7, ['#ff9a62', '#ffd24f', '#ffffff']);
    this.renderStations();
    return true;
  }
  boardWorldPos(b) { const g = this.counter && this.boardNodes[this.boards.indexOf(b)]; return g ? [g.position.x, 1.4, g.position.z] : getBoardWorldPos(this, b); }
  potWorldPos(pot) { const g = this.counter && this.stoveNodes[this.pots.indexOf(pot)]; return g ? [g.position.x, 1.5, this.map.stove.z] : getPotWorldPos(this, pot); }
  landProjectile(pj) { return landBistroProjectile(this, pj); }
  canCombineInPot(ingA, ingB) {
    return this.recipes.some((r) => r.craft !== 'cold' && r.ings.includes(ingA) && r.ings.includes(ingB) && (ingA !== ingB || r.ings[0] === r.ings[1]));
  }
  // 工序 4：看火与净盘装盘
  plateFromPot(byAi = false, at = -1) {
    if (!this.playing) return false;
    if (!this.requireNear('cook', byAi, () => this.plateFromPot())) return false;
    this.focusStation('cook', byAi);
    const only = this.pots[at] ? [this.pots[at]] : this.pots;
    const firePot = only.find((p) => p.state === 'fire');
    if (firePot) {
      firePot.state = 'burnt'; firePot.fireT = 0;
      this.extinguished++;
      audio.sfx('water');
      fx.sparkle(this.scene, this.at('stove', 2.0), 10, ['#bfe6ff', '#ffffff']);
      this.floatAt(this.at('stove', 2.4), '火灭了！再按一次清理焦锅', 'good');
      this.renderStations();
      return true;
    }
    const burntPot = only.find((p) => p.state === 'burnt');
    if (burntPot) {
      burntPot.ings = []; burntPot.prog = 0; burntPot.state = 'idle'; burntPot.overT = 0;
      audio.sfx('remove');
      this.floatAt(this.at('stove', 2.4), '已清理焦锅，重新下锅吧', 'good');
      this.renderStations();
      return true;
    }
    const pot = only.find((p) => p.ings.length >= 2 && (p.state === 'cooked' || p.state === 'over'));
    if (!pot) {
      this.noteBlock('看火', '装盘', byAi);
      if (!byAi) {
        audio.sfx('error');
        this.floatAt(this.at('stove', 2.3), '让料理自然煮熟；靠近炉灶可加速看火', 'bad');
      }
      return false;
    }
    if (this.cleanPlates <= 0) {
      this.noteBlock('洗碗', '装盘', byAi);
      if (!byAi) {
        audio.sfx('error');
        this.floatAt(this.at('pass', 2.4), '没有干净餐盘了！先按 V 洗碗', 'bad');
      }
      return false;
    }
    const recipe = this.matchRecipe(pot.ings);
    this.cleanPlates--;
    pot.ings = []; pot.prog = 0; pot.state = 'idle'; pot.overT = 0;
    this.platedDishes.push({ recipe, hotT: this.theme.id === 'magic' ? 13 : 9, sauce: recipe.craft !== 'sauce', sauceHot: false, cold: false });
    this.partnerCh?.setPose?.('cheer');
    this.partnerPoseT = 0.5;
    audio.sfx('perfect');
    this.floatAt({ x: 3.2, y: 2.5, z: -2.5 }, recipe.craft === 'sauce' ? `装盘完成：${recipe.name}！记得按 K 淋酱` : `装盘完成：${recipe.name}！`, 'good');
    this.renderStations();
    this.renderOrders();
    return true;
  }
  matchRecipe(ings) {
    const sorted = [...ings].sort().join('+');
    return this.recipes.find((r) => r.craft !== 'cold' && [...r.ings].sort().join('+') === sorted)
      || { id: 'custom_stew', name: '暖暖秘制乱炖', icon: '🍲✨', foodKey: 'tea', ings, price: 26, color: '#ff9a62' };
  }
  // 工序 5：水槽洗净脏盘
  washPlate(byAi = false) {
    if (!this.playing || this.dirtyPlates <= 0) { if (!byAi) audio.sfx('error'); return false; }
    if (!this.requireNear('wash', byAi, () => this.washPlate())) return false;
    const cleanMult = this.cleanSpeedMult || (this.activeFranchisePerks?.includes('auto_busser') ? 1.5 : 1);
    this.dirtyPlates--;
    this.focusStation('wash', byAi);
    this.cleanPlates++;
    this.washedCount++;
    this.addScore(Math.round(4 * cleanMult));
    this.partnerCh?.setPose?.('work'); this.partnerPoseT = 0.4;
    audio.sfx('pop');
    this.floatAt(this.at('pass', 2.3), '餐盘洗净 +1！', 'good');
    this.renderStations();
    return true;
  }
  orderNeed(order) {
    const list = order.party ? order.recipes : [order.recipe];
    return list[Math.min(order.part || 0, list.length - 1)];
  }
  get deliveryRecipe() {
    const order = this.deliveryOrder;
    return order?.status === 'active' && order.left > 0 ? this.recipes.find(r => r.id === order.dishId) : null;
  }
  // 智能按钮与实际出餐共用同一选择。指定桌只接自己的菜，未指定时按标星、急单、堂食排序。
  servingTarget(preferredSlot = -1) {
    const recipe = this.deliveryRecipe;
    const delivery = recipe ? this.platedDishes.find(d => d.recipe === recipe) : null;
    const table = orderSlot => {
      const order = this.orders[orderSlot];
      if (!order) return null;
      const id = this.orderNeed(order).id;
      const dish = this.platedDishes.find(d => d.recipe?.id === id);
      return dish ? { dish, orderSlot, express: dish === delivery } : null;
    };
    if (preferredSlot >= 0) return table(preferredSlot);
    const marked = table(this.prioritySlot);
    if (marked) return marked;
    if (delivery) {
      const orderSlot = this.orders.findIndex(order => order && this.orderNeed(order).id === recipe.id);
      return { dish: delivery, orderSlot, express: true };
    }
    for (let i = 0; i < this.orders.length; i++) {
      const target = table(i);
      if (target) return target;
    }
    return null;
  }
  // 工序 6：传菜窗交付订单（客人吃完后产生脏盘）
  serveOrder(preferredSlot = -1, byAi = false) {
    if (!this.playing) return false;
    if (!this.requireNear('serve', byAi, () => this.serveOrder(preferredSlot))) return false;
    const mods = this.syncCardAndPerkMods();
    const gate = this.gateState();
    if (!gate.open && this.level?.gate) {
      this.noteBlock('传菜口闸门', '上菜');
      audio.sfx('error');
      this.floatAt(this.at('pass', 2.9), `传菜口闸门关闭中，${gate.left.toFixed(1)}s 后开门`, 'bad');
      return false;
    }
    if (!this.platedDishes.length) { this.noteBlock('装盘', '上菜'); audio.sfx('error'); return false; }
    const target = this.servingTarget(preferredSlot);
    if (!target) {
      this.noteBlock('装盘', '上菜');
      audio.sfx('error');
      this.floatAt(this.at('pass', 2.8), '配方与这张订单不符，成品保留；多余料理按 X 回收', 'bad');
      return false;
    }
    const { dish, orderSlot, express } = target;
    const deliv = this.deliveryOrder;
    if (orderSlot < 0) {
      if (!BISTRO_LEVELS.completeDeliveryOrder(this, deliv.id, dish)) return false;
      this.served++; this.dirtyPlates++; this.setCombo(this.combo + 1);
      const cBonus = 10 * Math.max(0, (this.cartCombo || 1) - 1);
      if (cBonus > 0) this.addScore(cBonus);
      audio.sfx('serve');
      this.floatAt(this.at('pass', 2.8), `闪送急单送达 +${deliv.bonusScore + cBonus} · +${deliv.rewardCoins}`, 'coin');
      this.renderStations(); this.renderOrders();
      return true;
    }
    const ord = this.orders[orderSlot];
    const need = this.orderNeed(ord);
    const hotMul = (dish.hotT || 0) > 0 ? 1.25 : 1;
    const sauceMul = dish.sauce ? ((dish.recipe?.craft === 'sauce' && dish.sauceHot) ? 1.35 : 1.1) : 1;
    const gateMul = gate.open ? 1.06 : 1;
    const speedBonus = ord.patience / ord.max > 0.6 ? 8 : 0;
    const revMul = mods.revenueMul || 1;
    const base = Math.round((need.price * hotMul * sauceMul * gateMul + speedBonus + (ord.tipBonus || 0) + Math.min(this.combo * 2, 14)) * revMul);
    const tipCoinMul = ((this.activeFranchisePerks?.includes('golden_menu') || (this.tipMult || 1) > 1) ? (this.tipMult || 1.25) : 1) * (this.rogueliteCards?.includes('tip_jar') ? 1.25 : 1);
    const earnedCoins = Math.round((Math.max(6, Math.round(need.price * 0.25)) + (ord.bonusCoins || 0) + (mods.tipBonusCoins || 0)) * tipCoinMul);
    this.coins = (this.coins || 0) + earnedCoins;
    this.tipsEarned = (this.tipsEarned || 0) + Math.max(0, base - need.price) + earnedCoins;
    if (dish.recipe?.craft === 'sauce' && !dish.sauce) this.unsaucedServed++;
    if (dish.recipe?.craft === 'cold') this.coldServed++;
    const now = Number.isFinite(this.elapsed) ? this.elapsed : 0;
    const dtServe = this.lastServeAt >= 0 ? (now - this.lastServeAt) : Infinity;
    const withinWindow = dtServe === 0 ? (this.cartCombo > 0 && this.cartComboT > 0) : (dtServe > 0 && dtServe <= 6);
    this.cartCombo = withinWindow ? (this.cartCombo || 1) + 1 : 1;
    this.maxCartCombo = Math.max(this.maxCartCombo || 0, this.cartCombo);
    this.cartComboT = 6;
    this.lastServeAt = now;
    const cartBonus = 10 * (this.cartCombo - 1);
    this.addScore(base + cartBonus);
    this.kitchenBudget += 12;
    // 堂食与急单同菜时仍可兼送，装盘台只扣一次。
    const delivered = express && BISTRO_LEVELS.completeDeliveryOrder(this, deliv.id, dish);
    if (!delivered) this.platedDishes.splice(this.platedDishes.indexOf(dish), 1);
    this.focusStation('serve');
    this.setCombo(this.combo + 1);
    this.dirtyPlates++;
    const p = this.at('pass', 2.8);
    if (ord.party && (ord.part || 0) < 1) {
      ord.part = 1; ord.patience = BISTRO_PARTY_WINDOW; ord.max = BISTRO_PARTY_WINDOW; ord.stage2 = true;
      audio.sfx('serve');
      this.floatAt(p, `双人桌第 1 道 +${base + cartBonus} · ${BISTRO_PARTY_WINDOW}s 内上齐第二道`, 'coin');
      fx.hearts(this.scene, p, 4);
      this.renderStations(); this.renderOrders();
      return true;
    }
    const partyBonus = ord.party ? 18 : 0, candyBonus = ord.candySweetened ? 10 : 0;
    if (partyBonus) { this.addScore(partyBonus); this.partyServed++; }
    if (candyBonus) this.addScore(candyBonus);
    this.served++;
    if (this.served % 2 === 0) this.candyStock = Math.min(this.candyMax || 5, (this.candyStock ?? 3) + 1);
    this.orders[orderSlot] = null;
    if (this.prioritySlot === orderSlot) this.prioritySlot = -1;
    audio.sfx('serve');
    const cartTag = cartBonus > 0 ? ` · 推车连送×${this.cartCombo} +${cartBonus}` : '';
    const candyTag = candyBonus ? ` · 甜蜜招待+${candyBonus}` : '';
    const tag = partyBonus ? ' · 双人桌上齐 +18' : sauceMul > 1.1 ? ' · 淋酱加分' : (gate.open ? ' · 顺风出餐' : '');
    this.floatAt(p, `出餐 +${base + cartBonus + partyBonus + candyBonus}${hotMul > 1 ? ' 趁热' : ''}${tag}${candyTag}${cartTag}`, 'coin');
    fx.hearts(this.scene, p, 5);
    this.cheerWaiting();
    this.spawnOrder(orderSlot);
    this.renderStations();
    this.renderOrders();
    return true;
  }
  syncCandyHud() { syncBistroCandyHud(this); }
  giveCandy(custIndex = -1) {
    const liveUi = typeof document !== 'undefined' && this.hudEl?.isConnected;
    const sfx = (id) => { if (typeof window !== 'undefined') audio?.sfx?.(id); };
    if (this.playing === false) { sfx('error'); return false; }
    if ((this.candyStock ?? 3) <= 0 || (this.candyCd || 0) > 0) {
      sfx('error');
      if (liveUi) ui.toast((this.candyStock ?? 3) <= 0 ? '迎宾糖果已派完（每出餐2单自动补糖+1）' : `糖果派发冷却中（${Math.ceil(this.candyCd)}s）`, { kind: 'warn', life: 1600 });
      return false;
    }
    const list = (Array.isArray(this.customers) && this.customers.length ? this.customers : (this.orders || [])).filter((c) => c && (c.t ?? c.patience ?? 1) > 0);
    if (!list.length) {
      sfx('error');
      if (liveUi) ui.toast('当前没有等候的客人', { kind: 'warn', life: 1600 });
      if (this.scene && this.at) this.floatAt?.(this.at('pass', 2.8), '当前没有等候的客人', 'bad');
      return false;
    }
    const target = (custIndex >= 0 ? (this.customers?.[custIndex] || this.orders?.[custIndex]) : null)
      || [...list].sort((a, b) => ((a.t ?? a.patience ?? 20) / (a.maxPatience || a.maxT || a.max || 30)) - ((b.t ?? b.patience ?? 20) / (b.maxPatience || b.maxT || b.max || 30)))[0];
    if (!target) return false;
    const boost = (c, r) => {
      const mT = c.maxPatience || c.maxT || c.max || 30, mP = c.maxPatience || c.max || c.maxT || 30;
      if (typeof c.maxT === 'number' || typeof c.t === 'number') c.t = Math.min(mT, Math.max(0, (c.t ?? mT) + mT * r));
      if (typeof c.max === 'number' || typeof c.patience === 'number') c.patience = Math.min(mP, Math.max(0, (c.patience ?? mP) + mP * r));
    };
    boost(target, 0.45); target.candySweetened = true;
    for (const c of list) if (c && c !== target) boost(c, 0.15);
    this.candyStock = Math.max(0, (this.candyStock ?? 3) - 1); this.candyCd = 4; this.candyUsed = (this.candyUsed || 0) + 1;
    if (typeof this.addScore === 'function') this.addScore(10); else this.score = (this.score || 0) + 10;
    sfx('sparkle');
    if (this.scene && this.at) {
      const p = this.at('pass', 2.8);
      fx.hearts?.(this.scene, p, 5);
      this.floatAt?.(p, '迎宾水果糖：食客耐心 +45% · 全店 +15% · 好感 +10！', 'coin');
    }
    this.syncCandyHud?.(); this.renderOrders?.();
    return { ok: true, stock: this.candyStock, bonus: 10, target };
  }
  discardKitchenItem() {
    if (!this.playing) return false;
    if (this.platedDishes.length) { this.platedDishes.shift(); this.dirtyPlates++; }
    else {
      const pot = this.pots.find((p) => p.ings.length);
      const board = this.boards.find((b) => b.ing);
      if (pot) { pot.ings = []; pot.prog = 0; pot.state = 'idle'; pot.overT = 0; }
      else if (board) { board.ing = null; board.prog = 0; board.done = false; board.autoFinished = false; board.autoGrabT = 0; }
      else return false;
    }
    audio.sfx('remove');
    this.renderStations(); this.renderOrders();
    return true;
  }
  findNeededIngredient() {
    const activeBoardIngs = this.boards.map((b) => b.ing).filter(Boolean);
    const activePotIngs = this.pots.flatMap((p) => p.ings);
    const pool = [...activeBoardIngs, ...activePotIngs];
    const urgent = this.prioritySlot < 0 && this.deliveryRecipe;
    if (urgent && !this.platedDishes.some(d => d.recipe === urgent)) {
      const missing = urgent.ings.find(id => !pool.includes(id));
      if (missing) return BISTRO_INGS.findIndex(item => item.id === missing);
    }
    const slots = [...(this.prioritySlot >= 0 ? [this.prioritySlot] : []), 0, 1, 2].filter((v, i, a) => a.indexOf(v) === i);
    for (const slot of slots) {
      const ord = this.orders[slot];
      if (!ord) continue;
      const need = this.orderNeed(ord);
      for (const ingId of need.ings) {
        const idx = pool.indexOf(ingId);
        if (idx >= 0) pool.splice(idx, 1);
        else return BISTRO_INGS.findIndex((x) => x.id === ingId);
      }
    }
    return 0;
  }
  spawnOrder(slot = this.orders.findIndex((o) => !o)) {
    if (!this.playing || slot < 0 || slot >= this.orders.length || this.orders[slot]) return false;
    const patMul = this.patienceMult || this.franchiseMods?.patienceMult || 1;
    const maxBase = Math.max(14, (Math.max(22, (34 / Math.sqrt(this.pressure)) * (this.modifier?.id === 'rush_hour' ? 0.85 : 1)) + (this.rogueliteMods?.patienceBonus || 0)) * patMul);
    const partyChance = this.level ? this.level.party : 0.3;
    const partyAfter = this.level?.boss ? 0 : this.level ? 8 : 12;
    const hotList = this.recipes.filter((r) => r.craft !== 'cold');
    if (hotList.length >= 2 && this.elapsed >= partyAfter && Math.random() < partyChance) {
      const a = pick(hotList), b = pick(hotList.filter((r) => r.id !== a.id));
      this.orders[slot] = { recipe: a, recipes: [a, b], party: 2, part: 0, patience: maxBase * 1.15, max: maxBase * 1.15 };
      this.renderOrders();
      return true;
    }
    const recipe = pick(this.recipes.filter((r) => r.craft !== 'cold' || (this.elapsed || 0) > 6));
    this.orders[slot] = { recipe, patience: maxBase, max: maxBase };
    this.renderOrders();
    return true;
  }
  renderOrders() { renderBistroOrders(this); }
  renderStations() { renderBistroStations(this); this.syncCandyHud?.(); }
  nextRecommendation() { return computeNextRecommendation(this); }
  smartAction() { return this.playing && (this.nextRecommendation()?.run?.() || false); }
  sync3DKitchen() { syncBistro3DKitchen(this); }
  onCoopToggle() { this.aiTickT = 0.6; this.clearMovement(); syncBistroCoopPill(this); this.renderStations(); }
  canMomoSkill() {
    return this.boards.some((b) => b.ing && !b.done)
      || this.pots.some((p) => (p.ings.length > 0 && p.state !== 'cooked') || p.state === 'fire' || p.state === 'burnt')
      || this.dirtyPlates > 0 || this.orders.some((o) => o && o.patience < o.max * 0.85);
  }
  onMomoSkill() {
    if (!this.playing || !this.canMomoSkill()) return false;
    for (const b of this.boards) if (b.ing) { b.prog = b.need; b.done = true; }
    for (const p of this.pots) {
      if (p.ings.length >= 2) { p.prog = p.need; p.state = 'cooked'; p.overT = 0; p.fireT = 0; }
      else if (p.ings.length === 1) { p.prog = p.need * 0.85; p.state = 'cooking'; p.overT = 0; p.fireT = 0; }
      else if (p.state === 'fire' || p.state === 'burnt') { p.prog = 0; p.state = 'idle'; p.overT = 0; p.fireT = 0; }
    }
    if (this.dirtyPlates > 0) { this.cleanPlates += this.dirtyPlates; this.washedCount += this.dirtyPlates; this.dirtyPlates = 0; }
    for (const ord of this.orders) if (ord) ord.patience = Math.min(ord.max, ord.patience + ord.max * 0.35);
    this.renderStations(); this.renderOrders();
    this.floatAt({ x: 0, y: 3.2, z: -1 }, '🐾 大喵总厨支援：秒切秒熟 + 餐盘全净 + 耐心恢复！', 'good');
    return true;
  }
  onFinish() { clearBistroProjectiles(this); this.net?.setHandler?.(null); this.nikki?.setPose?.('cheer'); this.partnerCh?.setPose?.('cheer'); }
  onExit() { if (this.net) { const n = this.net; this.net = null; n.setHandler?.(null); n.leave?.(); } super.onExit(); }
  tick(dt) {
    this.nikki?.update?.(dt); this.partnerCh?.update?.(dt); this.momo?.update?.(dt);
    if (this.scene.userData.bistroSpin) {
      this._spinT = (this._spinT || 0) + dt;
      for (const g of this.scene.userData.bistroSpin) g.userData.spin?.(this._spinT);
    }
    if (this.counter) updateBistroCounter(this, dt);
    if (!this.playing || this.prepPending) return;
    if (this.candyCd > 0) { const pCd = Math.ceil(this.candyCd); this.candyCd = Math.max(0, this.candyCd - dt); if (Math.ceil(this.candyCd) !== pCd) this.syncCandyHud?.(); }
    this.chopCd = Math.max(0, (this.chopCd || 0) - dt);
    if (this.cartComboT > 0 && (this.cartComboT = Math.max(0, this.cartComboT - dt)) <= 0) this.cartCombo = 0;
    const flow = this.kitchenFlow();
    stepBistroActorsAndScene(this, dt);
    const gateNow = this.gateState().open;
    if (gateNow !== this.gateOpen) { this.gateOpen = gateNow; this.renderStations(); }
    stepBistroVisualGizmos(this, dt);
    if (this.challenge && !this.challenge.finished && (this.challenge.left -= dt) <= 0) this.endChallengeDay();
    for (const p of this.pots) if (p.state === 'cooked' || p.state === 'over') this.potWait += dt;

    let stationDirty = this.lastFlowNote !== flow.note;
    this.lastFlowNote = flow.note;
    if (!this.momoMidShiftDone && (this.elapsed || 0) >= (this.duration || 85) * 0.5) {
      this.momoMidShiftDone = true;
      this.momo?.cheer?.();
      for (const ord of this.orders) if (ord) ord.patience = Math.min(ord.max, ord.patience + 2.5);
      this.floatAt({ x: -4.2, y: 2.2, z: 1.4 }, '🐾大喵闻香助威：全桌客人耐心 +2.5s！', 'good');
    }

    if (this.upgrades.autoChop || this.theme.id === 'magic') {
      const needColdNow = this.orders.some((o) => o && this.orderNeed(o)?.craft === 'cold');
      for (const b of this.boards) {
        if (b.ing && !b.done) {
          b.prog = Math.min(b.need, b.prog + dt * 0.65 * flow.prep * (this.stationStaffed('prep') ? 1.2 : 1));
          if (b.prog >= b.need) { b.done = true; b.autoFinished = true; b.autoGrabT = 0; }
          stationDirty = true;
        } else if (b.ing && b.done && b.autoFinished && this.upgrades.autoChop && !needColdNow && !this.level) {
          const isColdIng = this.recipes.some((r) => r.craft === 'cold' && r.ings.includes(b.ing));
          if (!isColdIng) {
            b.autoGrabT = (b.autoGrabT || 0) + dt;
            if (b.autoGrabT >= 0.65 && this.pots.some((p) => p.ings.length < 2 && p.state !== 'burnt')) {
              b.autoGrabT = 0; b.autoFinished = false;
              this.throwToPot(true);
              stationDirty = true;
            }
          }
        }
      }
    }
    const cleanMult = flow.cleanSpeed || 1;
    if ((this.upgrades.turboSink || cleanMult > 1) && this.dirtyPlates > 0) {
      this.washProg += dt * (this.upgrades.turboSink ? cleanMult : (cleanMult - 0.5));
      if (this.washProg >= 2.2) { this.washProg = 0; this.washPlate(true); }
    }
    if (this.deliveryOrder && !this.deliveryOrder.completed && !this.deliveryOrder.expired) {
      const prevSec = Math.ceil(this.deliveryOrder.left ?? 18);
      this.deliveryOrder.left = Math.max(0, (this.deliveryOrder.left ?? 18) - dt);
      this.deliveryOrder.remaining = this.deliveryOrder.left;
      if (Math.ceil(this.deliveryOrder.left) !== prevSec) stationDirty = true;
      if (this.deliveryOrder.left <= 0) {
        this.deliveryOrder.expired = true; this.deliveryOrder.status = 'expired';
        this.lost++; this.recordStrike('delivery_timeout');
        this.setCombo(0); this.cartCombo = 0; this.cartComboT = 0; stationDirty = true;
      }
    }

    const anyFire = this.pots.some((p) => p.state === 'fire');
    this.pots.forEach((p, idx) => {
      const pm = this.potMeshes?.[idx];
      if (pm?.fire) {
        pm.fire.visible = p.state === 'fire' || (p.ings.length > 0 && p.state !== 'burnt');
        pm.fire.scale?.setScalar?.(p.state === 'fire' ? 1.5 + Math.sin(this.elapsed * 12) * 0.15 : 1);
      }
      if (this.level?.fire && p.state === 'burnt') {
        p.fireT = (p.fireT || 0) + dt;
        if (p.fireT > 3) {
          p.state = 'fire'; p.fireT = 0; this.fireCount++;
          audio.sfx('fail');
          this.floatAt(this.at('stove', 2.7), '焦锅起火了！快按清锅键灭火', 'bad');
          stationDirty = true;
        }
        return;
      }
      if (p.state === 'fire') {
        p.fireT = (p.fireT || 0) + dt;
        if (p.fireT > 4) {
          p.fireT = 0;
          const other = this.pots.find((q) => q !== p && q.ings.length && q.state !== 'burnt' && q.state !== 'fire');
          if (other) { other.state = 'burnt'; other.fireT = 0; this.burntCount++; this.recordStrike('burnt'); this.floatAt(this.at('stove', 2.7), '火烧到隔壁锅了！', 'bad'); stationDirty = true; }
        }
        return;
      }
      if (!p.ings.length || p.state === 'burnt') return;
      if (p.state === 'cooking') {
        if (anyFire) return;
        const cookBoost = this.stationStaffed('cook') ? (this.level?.fire ? 1.55 : 1.25) : 1;
        p.prog += dt * (p.ings.length >= 2 ? 1 : 0.65) * flow.cook * cookBoost;
        stationDirty = true;
        if (p.prog >= p.need && p.ings.length >= 2) { p.state = 'cooked'; audio.sfx('pop', 3); }
      } else if (p.state === 'cooked' || p.state === 'over') {
        if (this.upgrades.smartPot) return;
        p.overT += dt;
        if (p.overT > 4.5 && p.state === 'cooked') { p.state = 'over'; stationDirty = true; }
        if (p.state === 'over' && Math.floor((p.overT - dt) * 2.5) !== Math.floor(p.overT * 2.5)) {
          const [px, py, pz] = this.potWorldPos(p);
          fx.sparkle(this.scene, { x: px, y: py + 0.55, z: pz }, 3, ['#6e625e', '#ff6448', '#ffba49']);
        }
        if (p.overT > 9.0) {
          p.state = 'burnt';
          this.burntCount++;
          this.recordStrike('burnt');
          this.setCombo(0);
          this.loseLife('汤锅烧焦');
          audio.sfx('fail');
          this.floatAt(this.at('stove', 2.6), '汤锅烧焦了！按 F 清锅', 'bad');
          stationDirty = true;
        }
      }
    });

    const hotDecay = (this.theme.id === 'harbor' || this.theme.id === 'magic' || this.upgrades.smartPot) ? 0.5 : 1;
    for (const d of this.platedDishes) if (d.hotT > 0) d.hotT = Math.max(0, d.hotT - dt * hotDecay);

    if (!this.coop && !this.net) {
      this.aiTickT -= dt;
      if (this.aiTickT <= 0) {
        this.aiTickT = 1.35;
        const role = AI_ROLES[this.aiRoleIdx].id;
        if (role === 'prep') {
          const cold = this.recipes.find((r) => r.craft === 'cold');
          const doneIngs = this.boards.filter((b) => b.ing && b.done).map((b) => b.ing);
          if (cold && [...doneIngs].sort().join('+') === [...cold.ings].sort().join('+')) this.plateColdDish(true);
          else if (!this.boards.some((b) => b.ing && !b.done)) {
            const needIdx = this.findNeededIngredient();
            if (needIdx >= 0 && this.boards.some((b) => !b.ing)) this.takeIngredient(needIdx, true);
          } else {
            this.chopAction(true);
          }
        } else if (role === 'cook') {
          const canPlate = this.pots.some((p) => p.state === 'fire' || p.state === 'burnt' || (p.ings.length >= 2 && (p.state === 'cooked' || p.state === 'over') && this.cleanPlates > 0));
          const canSauce = this.platedDishes.some((d) => d.recipe?.craft === 'sauce' && !d.sauce);
          if (canPlate && this.plateFromPot(true)) { /* 优先灭火、刷锅或装盘 */ }
          else if (canSauce && this.sauceDish(true)) { /* 其次淋酱 */ }
          else if (this.boards.some((b) => b.ing && b.done)) this.throwToPot(true);
        } else if (role === 'wash') {
          if (this.dirtyPlates > 0) this.washPlate(true);
          else if (this.platedDishes.length > 0) this.serveOrder(-1, true);
        }
      }
    }

    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnOrder();
      this.spawnT = rand(4.5, 6.2) / this.pressure * (this.level?.pace ?? 1);
    }
    let orderChanged = false;
    const patDecay = flow.patienceDecay || 1;
    this.orders.forEach((ord, slot) => {
      if (!ord) return;
      ord.patience -= dt * patDecay;
      if (ord.patience <= 0) {
        this.orders[slot] = null;
        this.lost++;
        this.recordStrike(ord.bellSummoned ? 'bell_timeout' : 'timeout');
        this.setCombo(0);
        this.cartCombo = 0;
        this.cartComboT = 0;
        this.loseLife(ord.bellSummoned ? '催单超时' : '出餐超时');
        audio.sfx('fail');
        if (ord.party && ord.stage2) {
          this.noteBlock('上菜窗口', '双人桌');
          this.floatAt(this.at('pass', 2.9), '双人桌第二道没跟上，退单了', 'bad');
        }
        if (this.prioritySlot === slot) this.prioritySlot = -1;
        this.spawnOrder(slot);
      }
      orderChanged = true;
    });
    if (stationDirty) this.renderStations();
    if (orderChanged) this.renderOrders();
    this.updateWorldTags();
  }
  resultLines() { return buildBistroResultLines(this); }
}
