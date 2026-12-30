// 麦香面包房：点面团上案板 → 点一下刷油 → 拖进烤炉 → 火候到了点炉子出炉上架 → 点面包交给点单的客人（也可以拖给某位客人）
// 台面工具都是 3D 物件：点一下糖霜、注馅器、割包刀就用在最需要的那份上，也可以拖到指定的面包或炉子；水雾瓶点一下给所有过热的炉子降温。键盘只是加速方式。
// 支持双人同屏/搭档分工：P1 窑炉烘焙师 + P2 三色糖霜裱花师（R 撒三色糖霜 / F 水雾降温防焦）
// 同时重导出第六家协作料理餐厅「奇妙料理屋 (BistroGame)」（已迁移至 ./bistro.js）
import { THREE } from '../core/kit.js';
import { S, bus, stat } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { rand, randInt, pick, clamp, squashPulse } from '../core/util.js';
import { MiniGame } from './common.js';
import { BREADS, unlockedBreads } from '../shared/bakery-menu.js';
import { bakingLesson } from '../shared/resident-baking.js';
import { BURN, HEAT_CUES, ovenHeat, ovenSpeed, urgentOven } from '../shared/bakery-heat.js';
import { heatWindowFactor } from '../shared/endless-slices.js';
import { bakeGlazeMultiplier } from '../shared/shop-room-protocol.js';
import { ui } from '../ui/ui.js';
import {
  buildBakeryScene,
  mountBakeryHUD,
  renderBakeryPrep,
  renderBakeryDough,
  syncBakeryStationBtns,
  renderBakeryPreorder,
  clearBakeryOven,
  updateBakeryOven,
  renderBakeryDisplay,
  updateTastingSampleMesh,
  spawnCustomerActor,
  showCustomerOrderBubble,
  syncCustomerOrdersReady,
  tickCustomerActor3D,
  pulseHudEl,
} from './bakery-scene.js';
import { customerSpots, syncBakeryBoard, tickBakeryCues, DISPLAY_POS, QUEUE_Z, SERVE_Z, OVEN_Z, BENCH_Z, BENCH_TOP, SHELF_Y, BOARD_X } from './bakery-stations.js';

const _tickFloatPos = new THREE.Vector3();
const _fxPos = new THREE.Vector3();
const _fxPos2 = new THREE.Vector3();
// 飘字与星光的落点：出餐架、一排烤炉、案板的正上方
const overShelf = (v, lift = 0) => v.set(0, SHELF_Y + 0.6 + lift, SERVE_Z);
const overOvens = (v, lift = 0) => v.set(0, 2.5 + lift, OVEN_Z);
const overBoard = (v, sx = 1) => v.set(BOARD_X * sx, BENCH_TOP + 0.95, BENCH_Z);

const DISPLAY_MAX = 4;
const GLAZE_FLAVORS = [
  { id: 'berry', name: '🍓草莓粉霜', icon: '🍓', color: '#ff9fbd' },
  { id: 'lemon', name: '🍋柠檬金霜', icon: '🍋', color: '#ffe27a' },
  { id: 'matcha', name: '🍵抹茶绿霜', icon: '🍵', color: '#6fcf9f' },
];
// 面包工艺身份：法棍重看火（火候带更窄、完美更值钱），草莓卷重裱花（糖霜加成更高）
const BREAD_CRAFT = {
  baguette: { key: 'heat', tag: '🔥看火', tip: '火候带更窄，完美出炉 ×1.6' },
  roll: { key: 'decor', tag: '🍓裱花', tip: '糖霜加成 ×1.7（其他面包 ×1.3）' },
};
// 两档炉火：快烤更快但容错更低，温和更慢但火候带更宽
const FLAMES = {
  quick: { id: 'quick', name: '🔥快烤', needMul: 0.82, widthMul: 0.8, note: '熟得快 · 火候带更窄' },
  gentle: { id: 'gentle', name: '🌤温和', needMul: 1.18, widthMul: 1.12, note: '熟得慢 · 火候带更宽' },
};
const DOUGH_FREE = 6, DOUGH_COST = 6, BOARD_SLOTS = 2;
const PREORDER_COUNT = 3, PREORDER_TIME = 46;
// 兜底火候带：夹具/旧档没有 baseGood 时也能算出可取范围
const BASE_GOOD = [0.72, 1];
// 出炉夹心抹酱工坊：为展示架面包注入卡仕达奶酱或野莓果酱（售价+25%）
const BREAD_FILLINGS = [
  { id: 'custard', name: '香草卡仕达', ico: '🥛', color: '#fff3b8' },
  { id: 'berry_jam', name: '野莓果酱', ico: '🍓', color: '#ff8da8' },
];
// 12 关麦香面包房手工关卡蓝图与试炼（遵循 nuannuan-level-design 技能）
export const BAKERY_STAGE_DIRECTORS = [
  { stage: 1, title: '晨光温和初炉', trialKind: 'perfect', trialGoal: 2, trialLabel: '完美火候出炉 2 份', bonus: 18 },
  { stage: 2, title: '三色糖霜体验日', trialKind: 'glaze', trialGoal: 2, trialLabel: '抹上三色糖霜 2 份', bonus: 20 },
  { stage: 3, title: '法棍黄金看火课', trialKind: 'perfect', trialGoal: 3, trialLabel: '完美火候出炉 3 份', bonus: 22 },
  { stage: 4, title: '卡仕达夹心工坊', trialKind: 'filled', trialGoal: 1, trialLabel: '完成夹心注馅 1 份 (按V)', bonus: 24 },
  { stage: 5, title: '黄金余温接力赛', trialKind: 'thermal', trialGoal: 1, trialLabel: '触发黄金余温链 1 次', bonus: 25 },
  { stage: 6, title: '镇长预订茶歇篮', trialKind: 'preorder', trialGoal: 3, trialLabel: '交付预订单 3 份 (按Y)', bonus: 26 },
  { stage: 7, title: '烈火快烤挑战', trialKind: 'perfect', trialGoal: 4, trialLabel: '完美火候出炉 4 份', bonus: 28 },
  { stage: 8, title: '双馅甜点品鉴会', trialKind: 'filled', trialGoal: 2, trialLabel: '完成夹心注馅 2 份 (按V)', bonus: 30 },
  { stage: 9, title: '糖霜对味达人秀', trialKind: 'glaze', trialGoal: 3, trialLabel: '抹上三色糖霜 3 份', bonus: 32 },
  { stage: 10, title: '余温不息双炉行', trialKind: 'thermal', trialGoal: 2, trialLabel: '触发黄金余温链 2 次', bonus: 34 },
  { stage: 11, title: '皇家烘焙巡礼', trialKind: 'served', trialGoal: 5, trialLabel: '累计交付订单 5 单', bonus: 36 },
  { stage: 12, title: '金麦神厨满汉礼', trialKind: 'perfect', trialGoal: 5, trialLabel: '完美火候出炉 5 份', bonus: 40 },
];
export function bakeryStageDirector(stage = 1) {
  const idx = Math.max(0, Math.min(BAKERY_STAGE_DIRECTORS.length - 1, (Number(stage) || 1) - 1));
  return BAKERY_STAGE_DIRECTORS[idx];
}

export class BakeryGame extends MiniGame {
  constructor(game) {
    super(game, 'bakery', { duration:80, fov:42 });
    this.refAspect = 1.7;
    this.director = bakeryStageDirector(this.stage);
    this.baseGood = this.lv >= 5 ? [0.62, 1.08] : [0.72, 1];
    this.displayMax = DISPLAY_MAX;
    this.ovens = Array.from({ length: this.lv >= 4 ? 4 : 3 }, () => null);
    this.bakeSource = game.playOpts?.camp ? null : S;
    const lesson = this.localLevel && bakingLesson(S);
    this.lessonBread = lesson?.reserved ? lesson.bread : null;
    this.menuPool = this.pickMenuPool(unlockedBreads(this.lv));
    this.forecast = this.makeForecast(this.menuPool);
    this.openingOrders = [];
    this.menu = [];
    this.prepDone = false;
    this.upgrade = null; // 'shelf' 展示架扩容 | 'heat' 加宽火候，同一局只能选一个
    this.flame = FLAMES.gentle; // 快烤 / 温和两档炉火
    this.doughFree = DOUGH_FREE; // 一篮免费有限面团
    this.doughBought = 0;
    this.shapeUsed = false;
    this.display = [];
    this.customers = [null, null, null];
    this.npcI = randInt(0, 5);
    this.spawnT = 0.3;
    this.baked = 0; this.perfect = 0; this.burnt = 0; this.served = 0; this.lost = 0;
    this.glazeCd = 0;
    this.glazedCount = 0;
    this.glazeMatch = 0;
    this.glazeFlavorIdx = 0;
    this.coolCd = 0;
    this.cooledCount = 0;
    this.partnerPoseT = 0;
    this.aiPriority = 'decor'; // 'oven' 优先保炉 / 'decor' 优先裱花
    this.preorder = null; this.preorderState = 'offer'; this.preorderDone = 0; this.preorderBonus = 0; this.preorderT = 0;
    this.earlyTakes = 0; this.discarded = 0; this.shapedCount = 0;
    this.hotServes = 0; this.wasteCount = 0; this.ovenMatchCount = 0;
    this.warmerActive = false; this.lastCraftTicket = null; this.goldCraftCount = 0; this.appetizersServed = 0;
    this.ovenProfiles = syncBakeryBoard.ovenProfiles;
    this.activeSeason = syncBakeryBoard.seasonForStage(this.stage);
    this.dailyEvent = this.endless ? null : syncBakeryBoard.dailyEvents[((this.stage || 1) - 1) % syncBakeryBoard.dailyEvents.length];
    this.ovenThermal = this.ovens.map(() => 0);
    this.thermalChainCount = 0;
    this.doughProofT = [0, 0];
    this.proofedCount = 0; this.honeyCount = 0; this.filledCount = 0; this.fillIdx = 0;
    this.tastingLockBread = null;
    this.glazeFlavors = GLAZE_FLAVORS;
    this.board = Array.from({ length: BOARD_SLOTS }, () => null); // 案板上的面团 { mi, b, proofed, brushed }
    // 两台设备联机：本机是房主（P1 窑炉烘焙），出炉的面包送到搭档设备上的 3D 裱花台
    const net = game.playOpts?.net;
    this.net = net && net.role === 'host' && net.active && net.shop === 'bakery' && net.state?.host?.phase !== 'over' ? net : null;
    if (this.net) { this.coop = true; this.breadSerial = 0; this.decorDone = []; this.netPacks = 0; this.netBonus = 0; this.seenAssist = new Set(); }
    this.build();
    this.mount();
    if (this.net) {
      this.coopEl?.remove();
      this.syncGlazeBtn(); // 联机时糖霜由搭档在裱花台完成，台面上收起糖霜袋
      this.net.setHandler((e) => this.onNet(e));
      this.publishNet();
    }
  }
  recordBaking(kind, id) {
    if (this.bakeSource === S) bus.emit('bakeryAction', { source: this.bakeSource, kind, id });
  }
  // 只在主动点名的本机关卡保留一个候选，法棍和甜卷仍会出现。
  pickMenuPool(list) {
    const pool = [...list], out = [];
    for (const id of ['baguette', 'roll', this.lessonBread?.id]) {
      const i = pool.findIndex((b) => b.id === id);
      if (i >= 0) out.push(pool.splice(i, 1)[0]);
    }
    while (out.length < 3 && pool.length) out.push(pool.splice(randInt(0, pool.length - 1), 1)[0]);
    return out;
  }
  // 客流预估：便宜好做的面包更容易被多点，用来提示「可能的客人需求」
  makeForecast(list) {
    const out = {};
    for (const b of list) out[b.id] = (b.price <= 16 ? 2 : 1) + randInt(0, 1);
    return out;
  }
  build() { this._buildScene(); }
  _buildScene() { buildBakeryScene(this); }
  get prepPending() { return !this.net && !this.prepDone; }
  onEnter() { super.onEnter(); }
  onResize() { this.fitControls?.(); }
  mount() { mountBakeryHUD(this, BURN); }
  // ---------- 备烤组合 / 设备方案 ----------
  chooseBread(id) {
    if (!this.playing || this.prepDone) return false;
    if (this.menu.length >= 2) return false;
    if (this.menu.some((b) => b.id === id)) { audio.sfx('error'); return false; }
    const b = this.menuPool.find((x) => x.id === id);
    if (!b) return false;
    this.menu.push(b);
    audio.sfx('pop');
    this.finishPrep();
    this.renderPrep(); this.renderDough();
    return true;
  }
  // 两种面包和一样设备都选好才开店，避免设备还没选卡片就收走
  finishPrep() {
    if (this.prepDone || this.menu.length < 2 || !this.upgrade) return false;
    this.prepDone = true;
    if (!this.net) this.openingOrders = this.menu.flatMap(b => Array(this.forecast[b.id] || 1).fill(b.id));
    audio.sfx('perfect');
    this.makePreorder();
    ui.float({ sx: innerWidth / 2, sy: innerHeight * 0.57, text: `🧺 已备好 ${this.menu.map((x) => x.name).join(' + ')}`, cls: 'good' });
    return true;
  }
  chooseUpgrade(kind) {
    if (!this.playing) return false;
    if (this.upgrade) {
      audio.sfx('error');
      this.floatAt(overOvens(_fxPos, 0.3), `本局设备已定：${this.upgrade === 'shelf' ? '展示架扩容' : '加宽火候'}，不能再换`, 'bad');
      return false;
    }
    if (kind === 'shelf') { this.upgrade = 'shelf'; this.displayMax = (DISPLAY_MAX + 2) - (this.warmerActive ? 1 : 0); }
    else if (kind === 'heat') {
      this.upgrade = 'heat';
      // 立刻把正在烤的面团也换成加宽后的火候带
      for (const o of this.ovens) if (o) { const [lo, hi] = this.rangeFor(o.b, FLAMES[o.flame], 1.22); o.goodLo = lo; o.goodHi = hi; this.updateOven(this.ovens.indexOf(o)); }
    } else return false;
    audio.sfx('upgrade');
    this.finishPrep();
    this.floatAt(overOvens(_fxPos, 0.4), `🏗️本局设备：${kind === 'shelf' ? '展示架扩到 6 格' : '所有面包火候带加宽'}`, 'good');
    fx.sparkle(this.scene, overShelf(_fxPos2), 8, ['#ffd24f', '#6fcf9f', '#ffffff']);
    this.renderPrep(); this.renderDisplay(); this.syncGlazeBtn();
    return true;
  }
  renderPrep() { renderBakeryPrep(this, BREAD_CRAFT); }
  renderDough() { renderBakeryDough(this, BREAD_CRAFT); }
  // ---------- 炉火与面团 ----------
  // 单炉火候带：优先用入炉时算好的窗口，夹具/旧数据退回落级基准
  ovenRange(o) {
    const base = this.baseGood || BASE_GOOD;
    return [o?.goodLo ?? base[0], o?.goodHi ?? base[1]];
  }
  rangeFor(b, flame = this.flame, extra = 1) {
    const [lo, hi] = this.baseGood || BASE_GOOD, c = (lo + hi) / 2, w = hi - lo;
    const craft = BREAD_CRAFT[b.id]?.key === 'heat' ? 0.68 : 1;
    const widen = (this.upgrade === 'heat' ? 1.22 : 1) * extra * heatWindowFactor(this.perks?.evenheat || 0);
    const width = w * flame.widthMul * craft * widen;
    return [c - width / 2, c + width / 2];
  }
  toggleFlame() {
    if (!this.playing) return false;
    this.flame = this.flame.id === 'quick' ? FLAMES.gentle : FLAMES.quick;
    this.syncGlazeBtn(); audio.sfx('click');
    if (this.knobDial) squashPulse(this.knobDial, 0.18, 0.22, 1);
    this.floatAt(overOvens(_fxPos, 0.3), `${this.flame.name}：${this.flame.note}`, 'good');
    return true;
  }
  // 用掉一份面团：先用免费篮，用完自购扣分；返回是否自购
  useDough() {
    if (this.doughFree > 0) { this.doughFree--; return false; }
    this.doughBought++; this.addScore(-DOUGH_COST);
    return true;
  }
  // 余温且温区匹配优先，其次余温或最佳温区空炉，否则第一个空炉
  pickOven(breadId = null) { return syncBakeryBoard.pickBestOven(this, breadId); }
  takeProof(mi) {
    const proofed = (this.doughProofT?.[mi] || 0) >= 2.8;
    if (this.doughProofT) this.doughProofT[mi] = 0;
    return proofed;
  }
  // 键盘捷径：数字键直接把面团送进炉子（跳过案板）
  put(mi) {
    if (!this.playing || !Number.isInteger(mi) || !this.menu[mi]) return false;
    if (!this.prepDone) { audio.sfx('error'); this.floatAt(overOvens(_fxPos), '先选两种面包和一样设备', 'bad'); return false; }
    const i = this.pickOven(this.menu[mi]?.id);
    if (i < 0) { audio.sfx('error'); return false; }
    const bought = this.useDough();
    return this.loadOven(i, this.menu[mi], { proofed: this.takeProof(mi), bought });
  }
  // 点面团盆：取一份面团放到空着的案板格
  takeDough(mi) {
    if (!this.playing || !Number.isInteger(mi) || !this.menu[mi]) return false;
    if (!this.prepDone) { audio.sfx('error'); this.floatAt(overOvens(_fxPos), '先选两种面包和一样设备', 'bad'); return false; }
    const slot = this.board.findIndex((x) => !x);
    if (slot < 0) { audio.sfx('error'); this.floatAt(overBoard(_fxPos, this.sx), '案板满了，先把面团送进烤炉', 'bad'); return false; }
    const bought = this.useDough();
    const initProof = this.takeProof(mi);
    this.board[slot] = { mi, b: this.menu[mi], proof: initProof ? 1 : 0, proofed: initProof, goldenProof: false, brushed: false };
    this.syncBoard();
    audio.sfx('pop');
    if (bought) this.floatAt(overBoard(_fxPos, this.sx), `🪙-${DOUGH_COST}`, 'bad');
    return true;
  }
  // 刷蛋液：出炉价值 +25%，并触发金色醒发加成；不指定格子就刷第一份没刷的
  brushDough(slot = this.board.findIndex((x) => x && !x.brushed)) {
    const d = this.board[slot];
    if (!this.playing || !d || d.brushed) { audio.sfx('error'); return false; }
    d.brushed = true; d.proof = Math.min(1, Math.max(0.5, (d.proof || 0) + 0.35)); d.proofed = true; d.goldenProof = d.proof >= 0.8;
    this.honeyCount = (this.honeyCount || 0) + 1;
    this.syncBoard();
    audio.sfx('sparkle');
    this.floatAt(overBoard(_fxPos, this.sx), d.goldenProof ? '✨黄金醒发+刷好蛋液，出炉价值 +25%' : '🍯刷好蛋液，出炉价值 +25%', 'good');
    return true;
  }
  // 案板 → 烤炉：不指定炉子就按余温与最佳温区优先挑一个
  boardToOven(slot, ovenIdx = this.pickOven(this.board[slot]?.b?.id)) {
    const d = this.board[slot];
    if (!this.playing || !d) return false;
    if (ovenIdx < 0 || this.ovens[ovenIdx]) {
      audio.sfx('error');
      this.floatAt(overOvens(_fxPos), ovenIdx < 0 ? '烤炉都满了，先出炉' : '这个烤炉还在烤', 'bad');
      return false;
    }
    this.board[slot] = null;
    this.syncBoard();
    const isProofed = !!(d.proofed || (d.proof || 0) >= 0.5 || d.brushed);
    const isGolden = !!(d.goldenProof || (d.brushed && (d.proof || 0) >= 0.8));
    return this.loadOven(ovenIdx, d.b, { proofed: isProofed, goldenProof: isGolden, proof: d.proof || (isProofed ? 0.8 : 0), honey: d.brushed });
  }
  syncBoard() { syncBakeryBoard(this); }
  // 面团盆直接拖进某个空炉（不刷油）
  basinToOven(mi, i) {
    if (!this.playing || !this.menu[mi] || !this.prepDone || i < 0 || this.ovens[i]) { audio.sfx('error'); return false; }
    const bought = this.useDough();
    return this.loadOven(i, this.menu[mi], { proofed: this.takeProof(mi), bought });
  }
  loadOven(i, b, { proofed = false, goldenProof = false, proof = 0, honey = false, bought = false } = {}) {
    const flame = this.flame;
    const thermal = (this.ovenThermal?.[i] || 0) > 0;
    if (thermal) { this.ovenThermal[i] = 0; this.thermalChainCount = (this.thermalChainCount || 0) + 1; this.addScore(4); }
    const ovenMatch = syncBakeryBoard.isOvenMatch(i, b.id), ovenTemp = syncBakeryBoard.ovenProfile(i).temp;
    const traitSpeed = i === 2 ? 0.90 : i === 3 ? 1.06 : 1;
    const press = Number.isFinite(this.pressure) && this.pressure > 0 ? this.pressure : 1;
    const need = Math.max(0.1, ((Number(b.bake) || 4) * (Number(flame.needMul) || 1) * traitSpeed) / press * (this.modifier?.id === 'hotoven' ? 0.7 : 1) * (thermal ? 0.82 : 1) * Math.pow(0.8, this.perks?.fastbake || 0));
    let [lo, hi] = this.rangeFor(b, flame, (thermal ? 1.18 : 1) * (ovenMatch ? 1.12 : 1));
    if (i === 3) hi = Math.min(BURN - 0.03, hi + 0.04);
    const initK = thermal ? 0.18 : 0;
    this.ovens[i] = { b, t: need * initK, k: initK, fanned: 0, need, goodLo: lo, goodHi: hi, shaped: false, flame: flame.id, bought, thermal, proofed, goldenProof, proof: proof || (proofed ? 1 : 0), honey, ovenMatch, ovenTemp };
    this.ovenMeshes[i].fire.visible = true;
    squashPulse(this.ovenMeshes[i].g, 0.14, 0.24, 1);
    pulseHudEl(this.slotEls?.[i], 1.06, 200);
    if (this.nikki?.root?.rotation && this.nikki.root.position) {
      this.nikki.root.rotation.y = Math.atan2((this.ovenMeshes[i].g.position?.x || 0) - this.nikki.root.position.x, (this.ovenMeshes[i].g.position?.z || 0) - this.nikki.root.position.z);
    }
    this.updateOven(i);
    this.nikki.setPose?.('work'); this.poseT = 0.3;
    audio.sfx('pop');
    const op = this.ovenMeshes[i].g.position, ox = op?.x || 0, oz = op?.z || OVEN_Z;
    if (bought) this.floatAt(_fxPos.set(ox, 2.6, oz), `🪙-${DOUGH_COST}`, 'bad');
    else if (thermal) this.floatAt(_fxPos.set(ox, 2.9, oz), '🔥黄金余温链！提速且火候带加宽', 'good');
    else if (ovenMatch && goldenProof) this.floatAt(_fxPos.set(ox, 2.9, oz), `✨黄金醒发 + ${ovenTemp}精准温区！`, 'good');
    else if (proofed) this.floatAt(_fxPos.set(ox, 2.9, oz), '🥐恒温醒发饱满！出炉价值 +15%', 'good');
    return true;
  }
  shapeOven(target = null) {
    if (!this.playing) return false;
    if (this.shapeUsed) { audio.sfx('error'); this.floatAt(overOvens(_fxPos), '🔪本局只有一次整形/割包', 'bad'); return false; }
    const i = target != null ? (this.ovens[target] && this.ovens[target].k < 0.52 ? target : -1) : this.ovens.findIndex((o) => o && o.k < 0.52);
    if (i < 0) {
      if (!this.ovens.some((o) => o)) { audio.sfx('error'); this.floatAt(overOvens(_fxPos), '炉里还没有面团', 'bad'); return false; }
      this.shapeUsed = true;
      this.syncGlazeBtn(); audio.sfx('fail');
      this.floatAt(overOvens(_fxPos), '🔪割包太晚，面团已经定型了', 'bad');
      return false;
    }
    const o = this.ovens[i], c = (o.goodLo + o.goodHi) / 2, w = (o.goodHi - o.goodLo) * 1.14;
    o.goodLo = c - w / 2; o.goodHi = c + w / 2; o.shaped = true;
    this.shapeUsed = true; this.shapedCount++;
    this.addScore(3);
    const om = this.ovenMeshes[i], ox = om.g.position?.x || 0;
    squashPulse(om.g, 0.16, 0.26, 1);
    if (om.holder) squashPulse(om.holder, 0.18, 0.24, 1);
    this.updateOven(i); this.syncGlazeBtn();
    pulseHudEl(this.slotEls?.[i], 1.09, 240);
    audio.sfx('chop'); audio.sfx('perfect'); audio.sfx('sparkle');
    this.floatAt(_fxPos.set(ox, 2.9, OVEN_Z), `🔪割包整形到位：火候带加宽 +14% · ${o.b.name}`, 'good');
    fx.sparkle(this.scene, _fxPos2.set(ox, 2.4, OVEN_Z + 0.6), 7, ['#fffdf7', '#ffd24f', '#ffb347']);
    return true;
  }
  take(i) {
    const o = this.ovens[i];
    if (!this.playing || !o) return false;
    const om = this.ovenMeshes[i], p = _fxPos.set(om.g.position?.x || 0, 2.2, (om.g.position?.z || OVEN_Z) + 0.8);
    const [lo, hi] = this.ovenRange(o);
    const heat = ovenHeat(o.k, lo, hi);
    if (heat === 'raw') {
      this.earlyTakes++;
      this.recordBaking(heat, o.b.id);
      if ((o.fanned || 0) < 2 && o.k < lo - 0.08) {
        o.fanned = (o.fanned || 0) + 1; o.k = Math.min(lo - 0.02, o.k + 0.15); o.t = o.need * o.k;
        this.updateOven(i); pulseHudEl(this.slotEls?.[i], 1.06, 190); audio.sfx('whoosh');
        this.floatAt(p, '🔥鼓风助燃! 还没到火候', 'good'); fx.sparkle(this.scene, p, 4, ['#ffb347', '#ffe27a']);
        return false;
      }
      audio.sfx('error'); this.floatAt(p, '提前出炉：还没到金色火候带', 'bad'); return false;
    }
    const burnt = heat === 'burnt', perfect = heat === 'good';
    if (!burnt && this.display.length >= this.displayMax) { audio.sfx('error'); this.floatAt(p, '展示架满了，先交付订单', 'bad'); return false; }
    this.recordBaking(heat, o.b.id);
    if (burnt) {
      this.burnt++; this.wasteCount = (this.wasteCount || 0) + 1; this.setCombo(0); this.loseLife('面包烤焦'); audio.sfx('fail'); this.floatAt(p, '烤焦了…', 'bad');
      this.nikki?.emote?.('sweat', { force: true }); this.nikki?.expression?.('sad', 1.4);
    } else {
      const craft = BREAD_CRAFT[o.b.id]?.key;
      const mul = perfect ? (craft === 'heat' ? 1.6 : 1.3) : 0.8;
      const baseValue = Math.round(o.b.price * mul * (o.proofed ? 1.15 : 1) * (o.honey ? 1.25 : 1)) + (o.thermal ? 3 : 0) + (o.goldenProof ? 2 : 0);
      if (o.proofed) this.proofedCount = (this.proofedCount || 0) + 1;
      if (o.ovenMatch) this.ovenMatchCount = (this.ovenMatchCount || 0) + 1;
      const bakePct = perfect ? (o.ovenMatch ? 100 : (o.shaped || o.thermal ? 92 : 88)) : (o.ovenMatch ? 72 : 65);
      const proofPct = (o.goldenProof || o.proofed || o.honey) ? 100 : 80;
      this.display.push({ id: o.b.id, value: baseValue, perfect, overbaked: !perfect, hotT: 6.5, freshness: 1.0, inWarmer: !!this.warmerActive, ovenMatch: !!o.ovenMatch, ovenTemp: o.ovenTemp || syncBakeryBoard.ovenProfile(i).temp, bakePct, proofPct, glazed: false, glazeFlavor: null, shaped: !!o.shaped, flame: o.flame, thermal: !!o.thermal, proofed: !!o.proofed, goldenProof: !!o.goldenProof, proof: o.proof ?? (o.proofed ? 1 : 0), eggWashed: !!o.honey, honey: !!o.honey, uid: this.net ? `b${++this.breadSerial}` : null });
      if (this.net) this.floatAt(overShelf(_fxPos2), '🧁 面包已送到搭档的裱花台', 'good');
      this.baked++; stat('bread_baked');
      if (perfect) { this.perfect++; stat('bread_perfect'); }
      this.renderDisplay();
      const addedMesh = this.displayRoot?.children?.[this.display.length - 1];
      if (addedMesh) squashPulse(addedMesh, perfect ? 0.16 : 0.10, 0.25, 1);
      squashPulse(om.g, perfect ? 0.14 : 0.08, 0.22, 1);
      pulseHudEl(this.slotEls?.[i], perfect ? 1.10 : 1.05, 230);
      audio.sfx(perfect ? 'perfect' : 'serve');
      if (perfect) audio.sfx('coin');
      const extraTag = (o.ovenMatch ? ' · 🌡️对温+20%' : '') + (o.thermal ? ' · 🔥余温链+3' : o.goldenProof ? ' · ✨黄金醒发' : o.proofed ? ' · 🥐醒发+15%' : '') + (o.honey ? ' · 🍯刷蜜+25%' : '') + (o.shaped ? ' · 🔪割包' : '');
      this.floatAt(p, (perfect ? (craft === 'heat' ? '🔥法棍看火完美！' : '🔥火候刚好！趁热上架') : '已放进展示架') + extraTag, 'good');
      fx.sparkle(this.scene, p, perfect ? 10 : 5, [o.b.color, '#ffffff', '#fff3a8']);
      this.nikki.setPose?.('cheer'); this.poseT = 0.5;
      if (perfect) { this.nikki?.emote?.('sparkle', { force: true }); this.nikki?.expression?.('joy', 1.4); }
    }
    this.clear(i);
    if (perfect && this.ovenThermal) this.ovenThermal[i] = 5.5;
    return true;
  }
  // ---------- 糖霜与偏好 ----------
  selectFlavor(i) {
    if (!this.playing) return false;
    this.glazeFlavorIdx = i % GLAZE_FLAVORS.length;
    this.syncGlazeBtn(); audio.sfx('click');
    return true;
  }
  renderFlavorChips() { this.syncGlazeBtn(); }
  currentFlavor() { return GLAZE_FLAVORS[(this.glazeFlavorIdx || 0) % GLAZE_FLAVORS.length]; }
  glazeBread(forceFlavor, auto = false, target = null) {
    if (!this.playing || this.glazeCd > 0 || this.net) return false;
    const slotIdx = target != null ? (this.display[target] && !this.display[target].glazed ? target : -1) : this.display.findIndex((x) => x && !x.glazed);
    if (slotIdx < 0) { audio.sfx('error'); return false; }
    const item = this.display[slotIdx];
    const flavor = forceFlavor || this.currentFlavor();
    if (!auto) this.glazeFlavorIdx = (GLAZE_FLAVORS.findIndex((f) => f.id === flavor.id) + 1) % GLAZE_FLAVORS.length;
    const frostRes = syncBakeryBoard.applyFlavorHolidayFrosting(item, flavor, this.activeSeason);
    item.glazed = true; item.glazeFlavor = flavor;
    const decor = BREAD_CRAFT[item.id]?.key === 'decor';
    item.glazeMul = Math.max(decor ? 1.7 : 1.3, frostRes.bonusMult);
    if (!item.perfect) {
      item.perfect = true;
      const b = BREADS.find((x) => x.id === item.id);
      if (b) {
        const mul = BREAD_CRAFT[item.id]?.key === 'heat' ? 1.6 : 1.3;
        const baseVal = Math.round(b.price * mul * (item.proofed ? 1.15 : 1) * (item.honey ? 1.25 : 1)) + (item.thermal ? 3 : 0) + (item.goldenProof ? 2 : 0);
        item.value = item.filled ? Math.round(baseVal * 1.25) : baseVal;
      }
    }
    this.glazeCd = 4.5;
    this.glazedCount = (this.glazedCount || 0) + 1;
    this.partnerCh?.setPose?.('cheer'); this.partnerPoseT = 0.55;
    if (this.partnerCh?.root?.rotation) this.partnerCh.root.rotation.y = -0.35;
    this.renderDisplay(); this.syncGlazeBtn();
    const matchedCust = this.customers.find((c) => c && c.state === 'wait' && c.wantGlaze === flavor.id);
    if (matchedCust?.el) pulseHudEl(matchedCust.el.querySelector?.('.bake-want') || matchedCust.el, 1.14, 240);
    if (this.displayRoot) {
      squashPulse(this.displayRoot, 0.1, 0.24, 1);
      this.tween({ dur: 0.32, update: (p) => {
        if (this.displayRoot?.position && this.displayRoot?.rotation) {
          const arc = Math.sin(p * Math.PI);
          this.displayRoot.position.y = DISPLAY_POS[1] + arc * 0.32;
          this.displayRoot.rotation.y = arc * 0.18;
        }
      } });
    }
    audio.sfx('perfect'); audio.sfx('sparkle');
    const p = overShelf(_fxPos);
    this.floatAt(p, `✨${flavor.name} ${decor ? '甜卷裱花 ×1.7' : '+30%'}${frostRes.matchedSeason ? ` · ${frostRes.name}` : ''}${matchedCust ? ' · 🎯对准偏好' : ''}!`, 'good');
    fx.sparkle(this.scene, p, 8, [flavor.color, '#ffe27a', '#ffffff']);
    return true;
  }
  coolOvens(autoByAi = false) {
    if (!this.playing || this.coolCd > 0) return false;
    let rescued = 0;
    for (let i = 0; i < this.ovens.length; i++) {
      const o = this.ovens[i];
      if (!o || o.k >= BURN) continue;
      const [lo, hi] = this.ovenRange(o);
      if (o.k <= lo) continue;
      if (o.k > hi) {
        o.k = (lo + hi) / 2; o.t = o.need * o.k; this.updateOven(i); rescued++;
        pulseHudEl(this.slotEls?.[i], 1.07, 220);
      }
    }
    if (!rescued) { if (!autoByAi) audio.sfx('error'); return false; }
    this.coolCd = 8.0;
    this.cooledCount = (this.cooledCount || 0) + rescued;
    this.addScore(rescued * 4);
    this.partnerCh?.setPose?.('work'); this.partnerPoseT = 0.55;
    this.syncGlazeBtn(); audio.sfx('whoosh');
    const p = overOvens(_fxPos);
    this.floatAt(p, `💧水雾降温×${rescued} 防焦成功!`, 'good');
    fx.sparkle(this.scene, p, 8, ['#7fc4f5', '#ffffff', '#6fcf9f']);
    return true;
  }
  // 出炉夹心抹酱工坊（快捷键 V）：为展示架面包注入香草卡仕达或野莓果酱，售价 +25%
  fillBread(forceId, target = null) {
    if (!this.playing) return false;
    if (target == null && this.shiftTheme?.id === 'custom') {
      const ready = this.display.findIndex(b => !b.filled && b.glazed && this.customers.some(c =>
        c?.state === 'wait' && c.wantGlaze === b.glazeFlavor?.id && c.order.includes(b.id)));
      if (ready >= 0) target = ready;
    }
    const slotIdx = target != null ? (this.display[target] && !this.display[target].filled ? target : -1) : this.display.findIndex((x) => x && !x.filled);
    if (slotIdx < 0) { audio.sfx('error'); return false; }
    const item = this.display[slotIdx];
    const fillDef = forceId ? (BREAD_FILLINGS.find((f) => f.id === forceId) || BREAD_FILLINGS[0]) : BREAD_FILLINGS[(this.fillIdx || 0) % BREAD_FILLINGS.length];
    this.fillIdx = ((this.fillIdx || 0) + 1) % BREAD_FILLINGS.length;
    item.filled = true; item.filling = fillDef; item.value = Math.round(item.value * 1.25);
    this.filledCount = (this.filledCount || 0) + 1;
    this.partnerCh?.setPose?.('cheer'); this.partnerPoseT = 0.5;
    this.renderDisplay(); audio.sfx('sparkle');
    const p = overShelf(_fxPos);
    this.floatAt(p, `${fillDef.ico}夹心注馅：${fillDef.name} 售价+25%!`, 'good');
    fx.sparkle(this.scene, p, 8, [fillDef.color, '#ffffff', '#ffd24f']);
    return true;
  }
  stageTrialStatus() {
    if (this.endless) return null;
    const d = this.director || bakeryStageDirector(this.stage), kind = d.trialKind, goal = d.trialGoal || 1;
    const cur = kind === 'perfect' ? (this.perfect || 0) : kind === 'glaze' ? (this.glazedCount || 0) : kind === 'thermal' ? (this.thermalChainCount || 0) : kind === 'filled' ? (this.filledCount || 0) : kind === 'preorder' ? (this.preorderDone || 0) : (this.served || 0);
    return { title: d.title, label: d.trialLabel, cur, goal, bonus: d.bonus || 25, done: cur >= goal };
  }
  coachStep() {
    const step = this.nextCoachStep();
    this.coachAim = step.aim || null; // 台面上的箭头指向哪个工位（tickBakeryCues 画）
    return step;
  }
  nextCoachStep() {
    if (!this.prepDone) return { text: '先选两种面包，再选一样设备', el: this.prepEl };
    const ready = urgentOven(this.ovens, o => this.ovenRange(o));
    if (ready && (ready.state === 'burnt' || this.display.length < this.displayMax)) {
      const { index, state } = ready;
      return { text: `${index + 1} 号炉 · ${this.ovens[index].b.name}${HEAT_CUES[state]}`, el: this.slotEls[index] };
    }
    const readyCust = this.customers.find(c => c?.state === 'wait' && this.match(c.order));
    if (readyCust && this.shiftTheme?.id === 'custom' && !this.orderStatus(readyCust).qualifies) {
      return { text: '按气泡里的口味点糖霜，再点注馅器。气泡亮起绿勾就可以交付。', el: readyCust.el };
    }
    if (readyCust) return { text: '面包烤好啦！点客人头上的气泡交付收钱', el: readyCust.el };
    if (ready) {
      if (this.preorderState === 'accepted' && this.display.some(b => b.id === this.preorder.id)) {
        return { text: '展示架满了，先交预订单给面包腾个位置。', el: this.preorderEl };
      }
      return { text: '展示架满了，先交单，或把多余的面包拖到试吃台。', aim: { kind: 'tasting', index: 0 } };
    }
    const hungry = this.customers.find(c => this.lowPatience(c) && !c.appetizerGiven);
    if (hungry) return { text: '点着急的客人送一个牛角包，耐心恢复四成，交单小费加 20%。每人一次。', el: hungry.el };
    const bIdx = this.board.findIndex(Boolean), freeOven = this.ovens.findIndex((o) => !o);
    if (bIdx >= 0 && !this.board[bIdx].brushed) return { text: '点一下案板上的面团刷层蛋液，卖价更高！' };
    if (bIdx >= 0 && freeOven >= 0) return { text: '再点一下刷好的面团，送进空烤炉！', aim: { kind: 'board', index: bIdx } };
    const bakingIdx = this.ovens.findIndex(Boolean);
    if (bakingIdx >= 0 && freeOven < 0) return { text: '圆环上沙漏变对勾就出炉，出现叹号要赶快取！', el: this.slotEls[bakingIdx] };
    const waiting = this.customers.find(c => c?.state === 'wait');
    const missing = waiting?.order.find(id => !this.display.some(b => b.id === id));
    const needId = missing || waiting?.order[0] || this.menu[0]?.id;
    const mi = Math.max(0, this.menu.findIndex((m) => m?.id === needId));
    return { text: `客人想要「${this.menu[mi]?.name || '面包'}」：点一下面团盆，放一份到案板`, aim: { kind: 'basin', index: mi } };
  }
  // ——— 两台设备联机（房主端）———
  netJobs() {
    const jobs = [];
    for (const item of this.display) {
      if (!item?.uid || item.glazed || jobs.length >= 3) continue;
      const c = this.customers.find((x) => x && x.state === 'wait' && x.order.includes(item.id));
      jobs.push({ id: item.uid, bread: item.id, want: c?.wantGlaze || null, vip: !!c?.vip, who: '' });
    }
    return jobs;
  }
  netHostState() {
    return {
      phase: this.state === 'over' ? 'over' : this.state === 'play' ? 'play' : 'lobby',
      time: Math.max(0, Math.min(600, this.time || 0)), ribbon: 0, shearsCd: Math.max(0, Math.min(60, this.coolCd || 0)),
      score: Math.max(0, Math.round(this.score)), jobs: this.netJobs(), done: this.decorDone.slice(-16), summary: null,
    };
  }
  publishNet() { if (this.net) this.net.publish(this.netHostState()); }
  onNet(e) {
    if (e.type === 'closed') {
      if (this.net) { ui.toast('搭档的联机连接断开了，改为本机抹糖霜', { kind: 'warn' }); this.net = null; this.coop = false; this.syncGlazeBtn(); }
      return;
    }
    const s = e.state;
    if (this.state !== 'play') return;
    for (const r of s.results) {
      if (this.decorDone.includes(r.id)) continue;
      const item = this.display.find((x) => x?.uid === r.id && !x.glazed);
      this.decorDone.push(r.id);
      if (!item) continue;
      const c = this.customers.find((x) => x && x.state === 'wait' && x.order.includes(item.id));
      const decor = BREAD_CRAFT[item.id]?.key === 'decor';
      item.glazed = true; item.glazeFlavor = GLAZE_FLAVORS.find((f) => f.id === r.flavor);
      item.glazeMul = bakeGlazeMultiplier(r, decor, !!c?.vip, { synergy: this.netPacks >= 1, streak: this.netPacks });
      if (!item.perfect) {
        item.perfect = true;
        const b = BREADS.find((x) => x.id === item.id);
        if (b) {
          const mul = BREAD_CRAFT[item.id]?.key === 'heat' ? 1.6 : 1.3;
          const baseVal = Math.round(b.price * mul * (item.proofed ? 1.15 : 1) * (item.honey ? 1.25 : 1)) + (item.thermal ? 3 : 0);
          item.value = item.filled ? Math.round(baseVal * 1.25) : baseVal;
        }
      }
      this.glazedCount++; this.netPacks++; this.netBonus += item.value * (item.glazeMul - 1);
      if (this.coolCd > 0) { this.coolCd = Math.max(0, this.coolCd - 5); this.syncGlazeBtn(); }
      this.partnerCh?.setPose?.('cheer'); this.partnerPoseT = 0.55;
      this.floatAt(overShelf(_fxPos), `✨搭档裱好了：${item.glazeFlavor?.name || '糖霜'} ×${item.glazeMul.toFixed(2)}`, 'good');
      this.renderDisplay();
    }
    for (const a of s.actions) {
      if (this.seenAssist.has(a.seq)) continue;
      this.seenAssist.add(a.seq);
      if (this.coolOvens(true)) this.floatAt(overOvens(_fxPos, 0.3), `💧 ${s.guestName || '搭档'} 喷了水雾`, 'good');
    }
    this.publishNet();
  }
  cancelDrag() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('blur'));
    this.worldEl?.querySelector?.('.touch-ghost')?.classList.add('hide');
  }
  onExit() {
    this.cancelDrag();
    if (this.net) { const net = this.net; this.net = null; void net.leave(); }
    super.onExit();
  }
  onCoopToggle() { this.syncGlazeBtn(); }
  toggleAiPriority() {
    if (!this.playing) return false;
    if (this.coop) return false;
    this.aiPriority = this.aiPriority === 'oven' ? 'decor' : 'oven';
    this.syncGlazeBtn(); audio.sfx('click');
    if (this.partnerCh?.root) squashPulse(this.partnerCh.root, 0.1, 0.22, this.partnerCh.root.scale.x);
    const p = this.partnerCh?.root?.position || { x: 2, z: 0 };
    this.floatAt(_fxPos.set(p.x, 2.5, p.z), this.aiPriority === 'oven' ? '🔥搭档先保炉' : '🧁搭档先裱花', 'good');
    return true;
  }
  // AI 搭档按「优先保炉 / 优先裱花」决定这一拍做什么
  partnerPolicy() {
    const danger = this.ovens.some((o) => o && o.k > this.ovenRange(o)[1] && o.k < BURN);
    if (this.aiPriority === 'oven') {
      if (danger && this.coolCd <= 0 && this.coolOvens(true)) return true;
      return this.partnerGlaze();
    }
    if (this.partnerGlaze()) return true;
    if (danger && this.coolCd <= 0) return this.coolOvens(true);
    return false;
  }
  partnerGlaze() {
    if (this.glazeCd > 0) return false;
    if (!this.display.some(x => x && !x.glazed)) return false;
    if (this.shiftTheme?.id === 'custom') {
      // 同款同口味有两位客人时，已裱好的一份只能预留给其中一位。
      const reserved = new Set();
      const orders = this.customers.filter(c => c?.state === 'wait' && c.wantGlaze);
      orders.sort((a, b) => a.patience / a.max - b.patience / b.max);
      for (const c of orders) {
        const target = this.customSlot(c.order[0], c.wantGlaze, reserved);
        if (target < 0) continue;
        if (this.display[target].glazed) { reserved.add(target); continue; }
        const flavor = GLAZE_FLAVORS.find(f => f.id === c.wantGlaze);
        if (flavor) return this.glazeBread(flavor, true, target);
      }
      return false;
    }
    // 优先把等待客人的偏好颜色抹到架上，普通客仍然接受任意口味
    const want = this.customers.find((c) => c && c.state === 'wait' && c.wantGlaze)?.wantGlaze;
    const flavor = want ? GLAZE_FLAVORS.find((f) => f.id === want) : null;
    return this.glazeBread(flavor || this.currentFlavor(), true);
  }
  syncGlazeBtn() { syncBakeryStationBtns(this, BURN); }
  // ---------- 预订单 ----------
  makePreorder() {
    if (!this.menu.length) return;
    const b = pick(this.menu);
    this.preorder = { id: b.id, name: b.name, count: PREORDER_COUNT };
    this.preorderState = 'offer'; this.preorderDone = 0; this.preorderT = this.preorderMax = PREORDER_TIME;
    this.renderPreorder();
  }
  preorderPress() {
    if (!this.playing || !this.preorder) return false;
    if (this.preorderState === 'offer') {
      this.preorderState = 'accepted'; this.preorderT = this.preorderMax = PREORDER_TIME;
      audio.sfx('click'); audio.sfx('pop');
      this.renderPreorder();
      pulseHudEl(this.preorderEl, 1.06, 220);
      this.floatAt(overShelf(_fxPos), `🎟️接下预订单：${this.preorder.name} ×${this.preorder.count}`, 'good');
      return true;
    }
    if (this.preorderState !== 'accepted') { audio.sfx('error'); return false; }
    const i = this.display.findIndex((x) => x && x.id === this.preorder.id);
    if (i < 0) {
      audio.sfx('error');
      this.floatAt(overShelf(_fxPos), `预订单需要 ${this.preorder.name}，展示架上没有`, 'bad');
      return false;
    }
    const item = this.display.splice(i, 1)[0];
    const gain = Math.round(item.value * 1.25);
    this.addScore(gain);
    this.preorderDone++;
    if (this.preorderDone >= this.preorder.count) {
      const early = clamp(this.preorderT / PREORDER_TIME, 0, 1);
      const bonus = Math.round(30 + 30 * early);
      this.addScore(bonus);
      this.preorderBonus = bonus;
      this.preorderState = 'done';
      this.renderDisplay(); this.renderPreorder();
      pulseHudEl(this.preorderEl, 1.12, 280);
      if (this.displayRoot) squashPulse(this.displayRoot, 0.12, 0.25, 1);
      this.nikki?.setPose?.('cheer'); this.poseT = 0.65;
      this.partnerCh?.setPose?.('cheer'); this.partnerPoseT = 0.65;
      audio.sfx('perfect'); audio.sfx('coin'); audio.sfx('sparkle');
      this.floatAt(overShelf(_fxPos, 0.4), `🎟️预订单完成！提前备货额外认可 +${bonus}`, 'coin');
      fx.sparkle(this.scene, overShelf(_fxPos2), 10, ['#ffd24f', '#ff9fbd', '#ffffff']);
      return true;
    }
    this.renderDisplay(); this.renderPreorder();
    pulseHudEl(this.preorderEl, 1.08, 220);
    if (this.displayRoot) squashPulse(this.displayRoot, 0.08, 0.2, 1);
    this.nikki?.setPose?.('cheer'); this.poseT = 0.4;
    audio.sfx('serve'); audio.sfx('coin');
    this.floatAt(overShelf(_fxPos, 0.2), `🎟️预订单 ${this.preorderDone}/${this.preorder.count} · +${gain}`, 'coin');
    fx.sparkle(this.scene, overShelf(_fxPos2), 6, ['#ffd24f', '#fffdf7']);
    return true;
  }
  renderPreorder() { renderBakeryPreorder(this); }
  // ---------- 展示架 ----------
  clear(i) { clearBakeryOven(this, i); }
  updateOven(i) { updateBakeryOven(this, i, BURN); }
  renderDisplay() { renderBakeryDisplay(this, BREAD_CRAFT); }
  overTasting() { const p = this.tastingStand.position; return _fxPos.set(p.x, p.y + 0.35, p.z); }
  discard(i) {
    if (!this.playing || !this.display[i]) return false;
    const item = this.display.splice(i, 1)[0];
    this.discarded++; this.wasteCount = (this.wasteCount || 0) + 1;
    // 切片试吃招揽：摆上门口 3D 试吃台，奖励 +4 口碑分，全场等待客人耐心 +20%，下一位新客必点该款面包
    this.addScore(4);
    this.tastingLockBread = item.id;
    for (const c of this.customers) {
      if (c && c.state === 'wait') c.patience = Math.min(c.max, c.patience + c.max * 0.2);
    }
    updateTastingSampleMesh(this, item.id);
    this.floatAt(this.overTasting(), '😋切片试吃招揽 +4! 客人耐心+20%', 'good');
    this.renderDisplay(); audio.sfx('remove');
    return true;
  }
  // ---------- 点和拖（bakery-input.js 只负责把指针翻译成来源与目标）----------
  // 等这个口味的客人点了哪份还没抹的面包；没有返回 -1
  wantedGlazeTarget(flavorId) {
    for (const c of this.customers) {
      if (c?.state !== 'wait' || c.wantGlaze !== flavorId) continue;
      const i = this.display.findIndex((x) => x && !x.glazed && c.order.includes(x.id));
      if (i >= 0 && !this.display.some((x) => x?.glazed && x.glazeFlavor?.id === flavorId && c.order.includes(x.id))) return i;
    }
    return -1;
  }
  // 成了只飘图标和数字，没成（或没有图标可飘）才用文字说明
  floatAt(v3, text, cls = 'coin') {
    const brief = cls === 'bad' ? text : (text.match(/\p{Extended_Pictographic}\uFE0F?|[+×-]\d+(?:\.\d+)?%?/gu) || []).slice(0, 4).join(' ');
    super.floatAt(v3, brief || text, cls);
  }
  // 点展示架上的面包：交给第一位订单里有它、而且架上凑得齐的客人
  serveBread(i) {
    const item = this.display[i];
    if (!this.playing || !item) return false;
    const ready = c => c?.state === 'wait' && c.order.includes(item.id) && this.match(c.order);
    const custom = this.shiftTheme?.id === 'custom'
      ? this.customers.findIndex(c => ready(c) && this.isCustomBread(item, c.wantGlaze)) : -1;
    const slot = custom >= 0 ? custom : this.customers.findIndex(ready);
    if (slot >= 0) return this.serve(slot);
    audio.sfx('error');
    const want = this.customers.some((c) => c && c.state === 'wait' && c.order.includes(item.id));
    this.floatAt(overShelf(_fxPos), want ? '这位客人的订单还没凑齐' : '现在没有客人点这款', 'bad');
    return false;
  }
  tapStation(pick) {
    if (!this.playing || !pick) return false;
    switch (pick.kind) {
      case 'basin': return this.takeDough(pick.index);
      case 'board': {
        const d = this.board[pick.index];
        if (!d) { audio.sfx('error'); return false; }
        return d.brushed ? this.boardToOven(pick.index) : this.brushDough(pick.index);
      }
      case 'mist': return this.coolOvens();
      case 'warmer': return this.toggleWarmer();
      case 'knob': return this.toggleFlame();
      case 'oven': return this.take(pick.index);
      case 'bread': return this.serveBread(pick.index);
      case 'customer': return this.attendCustomer(pick.index);
      case 'partner': return this.toggleAiPriority();
      case 'glaze': { // 先给等这个口味的面包，没有就抹第一份没抹过的
        if (this.glazeCd > 0) { audio.sfx('error'); return false; }
        const flavor = GLAZE_FLAVORS[pick.index], want = this.wantedGlazeTarget(flavor.id);
        return this.glazeBread(flavor, false, want >= 0 ? want : null);
      }
      case 'filler': return this.fillBread();
      case 'knife': return this.shapeOven();
      case 'tasting':
        audio.sfx('click');
        this.floatAt(this.overTasting(), '把卖不掉的面包拖到这里切块试吃', 'bad');
        return false;
      default: return false;
    }
  }
  dropStation(src, target) {
    if (!this.playing || !src) return false;
    if (!target) { audio.sfx('click'); return false; }
    if (src.kind === 'basin') {
      if (target.kind === 'board') return this.takeDough(src.index);
      if (target.kind === 'oven') return this.basinToOven(src.index, target.index);
    }
    if (src.kind === 'board' && target.kind === 'oven') return this.boardToOven(src.index, target.index);
    if (src.kind === 'bread') {
      if (target.kind === 'customer') {
        const c = this.customers[target.index];
        if (c?.state === 'wait' && c.order.includes(this.display[src.index]?.id)) return this.serve(target.index) || (this.floatAt(overShelf(_fxPos), '这位客人的订单还没凑齐', 'bad'), false);
        audio.sfx('error'); return false;
      }
      if (target.kind === 'tasting') return this.discard(src.index);
      if (target.kind === 'glaze') return this.glazeBread(GLAZE_FLAVORS[target.index], false, src.index);
      if (target.kind === 'filler') return this.fillBread(null, src.index);
      if (target.kind === 'preorder') return this.preorderPress();
    }
    const used = src.kind === 'glaze' && target.kind === 'bread' ? this.glazeBread(GLAZE_FLAVORS[src.index], false, target.index)
      : src.kind === 'filler' && target.kind === 'bread' ? this.fillBread(null, target.index)
        : src.kind === 'knife' && target.kind === 'oven' ? this.shapeOven(target.index)
          : src.kind === 'mist' && target.kind === 'oven' && this.coolOvens();
    if (!used) audio.sfx('error');
    return used;
  }
  // ---------- 客人 ----------
  nextMainBread() {
    const locked = this.menu.find(m => m.id === this.tastingLockBread);
    if (locked) {
      this.tastingLockBread = null;
      const index = this.openingOrders.indexOf(locked.id);
      if (index >= 0) this.openingOrders.splice(index, 1);
      return locked.id;
    }
    // 开头几单兑现备烤卡上的客流预估。第二份加购、预订单不挤占主单名额。
    if (this.openingOrders.length) return this.openingOrders.splice(randInt(0, this.openingOrders.length - 1), 1)[0];
    return pick(this.menu).id;
  }
  nextOrder() {
    const fair = this.shiftTheme?.id === 'fair';
    const custom = this.shiftTheme?.id === 'custom';
    const pair = fair || this.modifier?.id === 'bigorder' || (!custom && Math.random() >= 0.55);
    const first = this.nextMainBread();
    if (!pair) return [first];
    return [first, fair ? first : pick(this.menu).id];
  }
  spawn(slot = this.customers.findIndex((c) => !c), opts = {}) {
    if (!this.playing || !Number.isInteger(slot) || slot < 0 || slot >= this.customers.length || this.customers[slot]) return false;
    if (!this.menu.length) return false;
    const isAutoCritic = Boolean(opts.critic || (!opts.order && !this.foodCritic && (this.combo >= 2 || this.served >= 2 || this.goldCraftCount >= 1)));
    const order = opts.order || this.nextOrder();
    const ch = spawnCustomerActor(this, this.npcI++);
    const vip = isAutoCritic || (this.elapsed > 8 && Math.random() < 0.18);
    const max = Math.max(18, (28 + order.length * 6) / Math.sqrt(this.pressure)) * (vip ? 0.88 : 1);
    const wantGlaze = opts.wantGlaze !== undefined ? opts.wantGlaze
      : (this.shiftTheme?.id === 'custom' || (this.elapsed > 4 && Math.random() < 0.45) ? pick(GLAZE_FLAVORS).id : null);
    this.customers[slot] = { ch, order, vip, wantGlaze, state: 'in', patience: max, max, el: null };
    if (isAutoCritic) syncBakeryBoard.spawnFoodCritic(this, { slot, cust: this.customers[slot] });
    return true;
  }
  showOrder(slot) { showCustomerOrderBubble(this, slot, GLAZE_FLAVORS); }
  isCustomBread(item, want) {
    return !!(want && item.glazed && item.filled && item.glazeFlavor?.id === want);
  }
  customSlot(id, want, used) {
    const free = (b, i) => b.id === id && !used.has(i);
    const matches = b => b.glazed && b.glazeFlavor?.id === want;
    for (const prefer of [b => this.isCustomBread(b, want), matches, b => !b.glazed && b.filled, b => !b.glazed]) {
      const i = this.display.findIndex((b, k) => free(b, k) && prefer(b));
      if (i >= 0) return i;
    }
    return -1;
  }
  match(order, want) {
    const used = new Set(), indices = [];
    for (const id of order) {
      const free = (b, k) => b.id === id && !used.has(k);
      const best = want ? this.customSlot(id, want, used) : -1;
      const i = best >= 0 ? best : this.display.findIndex(free);
      if (i < 0) return null;
      used.add(i); indices.push(i);
    }
    return indices;
  }
  lowPatience(c) {
    return c?.state === 'wait' && c.patience > 0 && c.patience <= c.max * 0.3;
  }
  orderStatus(c) {
    const custom = this.shiftTheme?.id === 'custom';
    const indices = this.match(c.order, custom ? c.wantGlaze : null);
    if (!indices) {
      const canOffer = this.lowPatience(c) && !c.appetizerGiven;
      return { indices, canOffer, cue: canOffer ? '点送牛角包' : `需要 ${c.order.length} 份面包` };
    }
    if (custom) {
      const qualifies = indices.some(i => this.isCustomBread(this.display[i], c.wantGlaze));
      if (qualifies) return { indices, qualifies, cue: '定制完成' };
      const item = this.display[indices[0]];
      const missing = item.glazed ? (item.glazeFlavor?.id === c.wantGlaze ? '缺夹心' : '口味不符') : '缺糖霜';
      return { indices, qualifies, cue: '可卖 · ' + missing };
    }
    const qualifies = this.shiftTheme?.id === 'fair' && c.order.length === 2 && c.order[0] === c.order[1];
    return { indices, qualifies, cue: qualifies ? '双份齐了' : '可以交付' };
  }
  syncReady() { syncCustomerOrdersReady(this); }
  toggleWarmer(on = !this.warmerActive) { return syncBakeryBoard.toggleWarmer(this, on); }
  // 只有直接招呼客人才能送点心。拖面包、点展示架都只尝试交付，避免错送。
  attendCustomer(slot) {
    const c = this.customers[slot];
    if (!this.playing || c?.state !== 'wait') return false;
    if (this.orderStatus(c).canOffer) return this.offerMiniCroissant(slot);
    return this.serve(slot);
  }
  offerMiniCroissant(custIdx = 0) { return syncBakeryBoard.offerMiniCroissant(this, custIdx); }
  leave(c) { c.state = 'out'; c.el?.remove(); c.el = null; }
  serve(slot) {
    const c = this.customers[slot];
    if (!this.playing || !c || c.state !== 'wait') return false;
    const { indices, qualifies } = this.orderStatus(c);
    if (!indices) { audio.sfx('error'); return false; }
    const { baseEarn, anyHot, anyGlazed, wantHit, anyOvenMatch, anyHolidayMatch, ticket, tipBonus, criticVerdict } = syncBakeryBoard.evalServeItems(this, c, indices);
    const preferBonus = wantHit ? Math.round(baseEarn * 0.2) : 0;
    if (wantHit) this.glazeMatch++;
    const earn = Math.round((baseEarn + preferBonus + tipBonus) * (c.vip ? 1.3 : 1)) + ticket.bonus;
    for (const i of [...indices].sort((a, b) => b - a)) this.display.splice(i, 1);
    this.addScore(earn); this.setCombo(this.combo + 1); this.served++;
    if (qualifies) this.shiftCount++;
    this.recordBaking(anyHot ? 'hot' : 'cold');
    this.leave(c); this.cheerWaiting(); c.ch.setPose?.('cheer');
    c.ch?.emote?.(wantHit || criticVerdict?.passed ? 'sparkle' : 'heart', { force: true }); c.ch?.expression?.('joy', 1.8);
    this.renderDisplay(); audio.sfx('serve');
    if (wantHit || criticVerdict?.passed) { audio.sfx('perfect'); audio.sfx('sparkle'); }
    const p = c.ch.root?.position || { x: 0, z: QUEUE_Z };
    const bonusTag = (wantHit ? ` ✨糖霜对味 (+${preferBonus})` : anyHolidayMatch ? ' 🌸当季糖霜' : anyGlazed ? ' ✨三色糖霜' : '') + (anyOvenMatch ? ' 🌡️对温' : '') + (anyHot ? ' 🔥趁热' : '') + (tipBonus ? ` 🥐安抚(+${tipBonus})` : '') + ` 🧾+${ticket.bonus}`;
    this.floatAt(_fxPos.set(p.x, 2.8, p.z), `+${earn}${bonusTag}`, 'coin');
    if (criticVerdict) {
      if (criticVerdict.passed) {
        this.nikki?.setPose?.('cheer'); this.poseT = 0.85;
        this.partnerCh?.setPose?.('cheer'); this.partnerPoseT = 0.85;
        audio.sfx('coin');
        this.floatAt(_fxPos2.set(p.x, 3.3, p.z), criticVerdict.label, 'good');
        fx.sparkle(this.scene, _fxPos2.set(p.x, 2.6, p.z), 12, ['#ffd24f', '#ff9fbd', '#ffffff']);
      } else {
        this.floatAt(_fxPos2.set(p.x, 3.2, p.z), criticVerdict.label, 'bad');
      }
    }
    fx.hearts(this.scene, _fxPos2.set(p.x, 2.5, p.z), wantHit || criticVerdict?.passed ? 6 : 4);
    if (wantHit) {
      const wantColor = GLAZE_FLAVORS.find((f) => f.id === c.wantGlaze)?.color || '#ff9fbd';
      fx.sparkle(this.scene, _fxPos2.set(p.x, 2.4, p.z), 9, [wantColor, '#ffd24f', '#ffffff']);
    }
    return true;
  }
  canMomoSkill() {
    return this.ovens.some((o) => o && o.k < BURN && Math.abs(o.k - (this.ovenRange(o)[0] + this.ovenRange(o)[1]) / 2) > 0.001)
      || this.customers.some((c) => c?.state === 'wait' && c.patience < c.max);
  }
  onMomoSkill() {
    if (!this.playing || !this.canMomoSkill()) return false;
    for (let i = 0; i < this.ovens.length; i++) {
      const o = this.ovens[i];
      if (!o || o.k >= BURN) continue;
      const [lo, hi] = this.ovenRange(o);
      o.k = (lo + hi) / 2; o.t = o.need * o.k; this.updateOven(i);
    }
    for (const c of this.customers) if (c?.state === 'wait') c.patience = Math.min(c.max, c.patience + c.max * 0.35);
    this.momo?.emote?.('sparkle', { force: true });
    this.floatAt(_fxPos.set(0, 3, -2.4), '🐾 大喵控温：完美火候 + 耐心恢复！', 'good');
    return true;
  }
  onFinish() {
    this.cancelDrag();
    if (this.net) {
      const net = this.net;
      void net.publishNow({ ...this.netHostState(), phase: 'over', jobs: [], summary: { packs: this.netPacks, bonus: Math.round(this.netBonus) } })
        .finally(() => setTimeout(() => net.leave(), 1500));
      if (this.game.playOpts) this.game.playOpts.net = null;
    }
    for (let i = 0; i < this.ovens.length; i++) if (this.ovens[i]) this.clear(i);
    for (const c of this.customers) if (c) this.leave(c);
    if (this.display.length > 0) this.addScore(this.display.length * 2);
    if (this.wasteCount === 0 && this.baked > 0 && !this._zeroWastePaid) { this._zeroWastePaid = true; this.addScore(15); }
    const trial = this.stageTrialStatus();
    if (trial?.done && !this._trialBonusPaid) { this._trialBonusPaid = true; this.addScore(trial.bonus); }
    this.nikki.setPose?.('cheer'); this.poseT = 9;
  }
  // 台面提示只管外观，和营业规则分开推进
  update(dt, time) {
    super.update(dt, time);
    if (!this.paused && !this.dead) tickBakeryCues(this, dt);
  }
  tick(dt) {
    if (this.net && this.state === 'play') {
      this.netT = (this.netT || 0) + dt;
      if (this.netT >= 0.5) { this.netT = 0; this.publishNet(); }
    }
    this.runPartnerAI(dt, () => this.partnerPolicy(), 1.1);
    if (this.poseT > 0 && (this.poseT -= dt) <= 0 && this.playing) this.nikki.setPose?.('idle');
    if (this.partnerPoseT > 0 && (this.partnerPoseT -= dt) <= 0 && this.playing) this.partnerCh?.setPose?.('idle');
    this.nikki.update?.(dt); this.partnerCh?.update?.(dt); this.momo.update?.(dt);
    if (this.playing && !this.prepPending) {
      if (this.glazeCd > 0 && (this.glazeCd = Math.max(0, this.glazeCd - dt)) === 0) this.syncGlazeBtn();
      if (this.coolCd > 0 && (this.coolCd = Math.max(0, this.coolCd - dt)) === 0) this.syncGlazeBtn();
      if (this.preorderState === 'accepted') {
        this.preorderT = Math.max(0, this.preorderT - dt);
        this.renderPreorder();
        if (this.preorderT === 0) { this.preorderState = 'expired'; this.renderPreorder(); audio.sfx('fail'); this.floatAt(overShelf(_tickFloatPos), '🎟️预订单超时未完成', 'bad'); }
      }
      syncBakeryBoard.tickPuzzle(this, dt);
      for (let i = 0; i < this.ovens.length; i++) {
        if (!this.ovens[i] && this.ovenThermal?.[i] > 0) this.ovenThermal[i] = Math.max(0, this.ovenThermal[i] - dt);
        const o = this.ovens[i]; if (!o) continue;
        const hi = this.ovenRange(o)[1];
        const dtEff = dt * ovenSpeed(o, hi);
        o.t += dtEff; o.k = o.t / o.need; this.updateOven(i);
        // 单人 AI 搭档：优先保炉时一过热就救；优先裱花时只在快焦时兜底
        const rescueAt = this.aiPriority === 'oven' ? hi : hi + 0.12;
        if (!this.coop && this.coolCd <= 0 && o.k > rescueAt && o.k < BURN) this.coolOvens(true);
        if (o.k > BURN + 0.5) {
          this.recordBaking('burnt', o.b.id);
          this.burnt++; this.wasteCount = (this.wasteCount || 0) + 1;
          this.setCombo(0); this.loseLife('面包烤焦'); audio.sfx('fail'); this.clear(i);
        }
        if (!this.playing) break;
      }
      if (this.playing) {
        this.spawnT -= dt;
        if (this.spawnT <= 0) {
          const spawned = this.spawn();
          this.spawnT = spawned ? rand(3.6, 5) / this.pressure : 0.5;
        }
      }
    }
    this.customers.forEach((c, slot) => {
      tickCustomerActor3D(this, c, slot, dt, this.spots || (this.spots = customerSpots(this.sx)));
    });
  }
  // 结算复盘：提前出炉 / 展示架回收 / 流失订单三项都要说清浪费来自哪里
  recapText() {
    const parts = [];
    if (this.earlyTakes >= 2) parts.push(`提前出炉 ${this.earlyTakes} 次：等圆环指针走到金色再取`);
    if (this.discarded >= 2) parts.push(`展示架回收 ${this.discarded} 份：备货前先看订单`);
    if (this.lost >= 1) parts.push(`流失 ${this.lost} 单：架上留一份应急面包`);
    if (!parts.length) {
      if (this.preorderState === 'done' && this.glazeMatch >= 1) {
        parts.push('火候与备货都稳，糖霜对味与预订单节奏完美，试试更高炉火或接下预订单');
      } else if (this.shapedCount > 0 || this.thermalChainCount > 0) {
        parts.push('火候与备货都稳，割包整形与余温控炉到位，试试更高炉火或接下预订单');
      } else {
        parts.push('火候与备货都稳，试试更高炉火或接下预订单');
      }
    }
    return parts.slice(0, 2).join(' · ');
  }
  get serviceAward() {
    return this.criticCoins > 0 ? { label: '金绶带奖金', amount: this.criticCoins } : null;
  }
  resultLines() {
    const trial = this.stageTrialStatus();
    const waste = this._zeroWastePaid ? '✨零浪费达成' : this.wasteCount || this.baked ? `损耗 ${this.wasteCount}` : '暂无出炉';
    const fresh = `🔥趁热 ${this.hotServes || 0} 份 · ${waste}`;
    const netLine = this.netPacks ? [['搭档联机裱花', `${this.netPacks} 份 · 裱花加成 +${Math.round(this.netBonus)}`]] : [];
    const craftLine = (this.thermalChainCount > 0 || this.proofedCount > 0 || this.filledCount > 0 || this.criticRibbons > 0)
      ? [['🔥余温链 / 🥐醒发 / 🥛夹心', `${this.thermalChainCount || 0} / ${this.proofedCount || 0} / ${this.filledCount || 0} 次${this.criticRibbons ? ` · 🏅金绶带×${this.criticRibbons}` : ''}`]]
      : [];
    const pre = this.preorderState === 'done' ? `完成 ×${this.preorder?.count || 0} · 认可 +${this.preorderBonus}`
      : this.preorderState === 'accepted' ? `未完成 ${this.preorderDone}/${this.preorder?.count || 0}`
        : this.preorderState === 'expired' ? '超时未完成' : this.preorderState === 'skipped' ? '本局跳过' : '未接';
    return [
      ['营业额', this.score],
      ...(trial ? [['本关试炼', `${trial.title} · ${trial.label}（${trial.cur}/${trial.goal}${trial.done ? ' · 已达成' : ''}）`]] : []),
      this.dailyEvent ? ['今日气象 / 趁热 / 零浪费', `${this.dailyEvent} · ${fresh}`] : ['趁热 / 零浪费', fresh],
      ['备烤组合 / 炉火', `${this.menu.map((b) => b.name).join('+') || '未选'} · ${this.flame.name}`],
      ['本局设备', this.upgrade === 'shelf' ? '展示架扩容 6 格' : this.upgrade === 'heat' ? '加宽火候带' : '未选'],
      ['交付订单', `${this.served} 单`],
      ...(this.appetizersServed ? [['候餐牛角包', `送出 ${this.appetizersServed} 份 · 每人恢复四成耐心`]] : []),
      ['出炉 / 火候刚好', `${this.baked} / ${this.perfect} 个`],
      ['糖霜对味 / 割包整形', `${this.glazeMatch} / ${this.shapedCount} 次`],
      ...craftLine,
      ...netLine,
      ['提前出炉 / 展示架回收 / 流失', `${this.earlyTakes} / ${this.discarded} / ${this.lost}`],
      ['预订单', pre],
      ['复盘', this.recapText()],
    ];
  }
}

export { BistroGame } from './bistro.js';
