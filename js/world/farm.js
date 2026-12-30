// 后院菜地：田地本身是装修里的一种"家具"，想开垦在哪就摆在哪。
// 这里负责田里的东西：普通田（plot）种作物，果树田（bigplot）种果树；按真实时间生长，离开去打工时也在长。
// 另外还有两位帮手：自动喷水器（给紧挨着的一圈浇水）和大喵（在后院会自己找没浇水的田去浇）。
import { THREE, cbox, box, group, mat, disposeSceneResources } from '../core/kit.js';
import { cropModel, plotMarker } from '../models/items.js';
import { CROP, CROPS, FRUIT, FRUITS, CLOTHES } from '../data.js';
import { S, bus, spend, stat, save, addCoins, visitLocked } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { popIn, tween, ease, squashPulse } from '../core/util.js';
import { outfitFx } from '../live/effects.js';
import { useFertilizer } from '../shared/save-compat.js';
import { getMealPrep } from '../shared/meal-prep.js';
import {
  farmClock, farmDuration, cropDemandFor, seasonCropFor, auraRewards, giantClue,
  FARM_STAGES, farmStageFor, marketChoice, productionBoard, growJournalSummary,
  dailyHighPriceCrops,
  createMarketBoard3D, syncMarketBoard3D,
  getSeasonGoal, bumpFarmSeasonGoal, getFarmStageGoal, getFarmProductionBoard,
  getFarmGrowEstimate, getFarmFieldEta, getFarmNextAction, readFarmJournal,
  recordFarmJournal, readPriorityFields, isPriorityField, togglePriorityField,
  describeFarmPlot, buildFarmPlotInter, withFarmPlotRhythm, getFarmInteractables, farmGlowMat, sharedGeo,
} from './farm-market-board.js';

export {
  farmClock, farmDuration, cropDemandFor, seasonCropFor, auraRewards, giantClue,
  FARM_STAGES, farmStageFor, marketChoice, productionBoard, growJournalSummary,
  dailyHighPriceCrops,
};

const SOIL = mat('#b08566'), SOIL_WET = mat('#8a6048');
const IND_GEO = sharedGeo(new THREE.OctahedronGeometry(0.2)), HALO_GEO = sharedGeo(new THREE.RingGeometry(0.42, 0.88, 32)), SPRINKLER_MIST_GEO = sharedGeo(new THREE.RingGeometry(0.26, 0.78, 24));
const IND_RIPE_MAT = mat('#ffd24f', { emissive: '#ffd24f', ei: 0.95, rough: 0.28 }), IND_SHINY_MAT = mat('#ffe885', { emissive: '#ffd24f', ei: 1.25, rough: 0.2 }), IND_THIRSTY_MAT = mat('#7fd0ff', { emissive: '#7fd0ff', ei: 0.88, rough: 0.3 });
const HALO_RIPE_MAT = farmGlowMat('#ffd86b', 0.32), HALO_SHINY_MAT = farmGlowMat('#ffe47a', 0.44), HALO_GIANT_MAT = farmGlowMat('#ffca45', 0.56);
const SPRINKLER_MIST_MAT = farmGlowMat('#9be7ff', 0.28), SPRINKLER_DROP_MAT = farmGlowMat('#d8f6ff', 0.46);
// 光晕高于田垄顶面（普通田 0.24、果树田树坑 0.27），不再与土面/垄沟共面。
const HALO_Y = { plot: 0.26, bigplot: 0.29 };
const GIANT_SPARKLE_COLORS = Object.freeze(['#ffd24f', '#ffe9a8', '#ffffff']), SHINY_SPARKLE_COLORS = Object.freeze(['#ffe27a', '#fff6c2', '#ffd24f', '#ffffff']);
const WATER_FX_COLORS = Object.freeze(['#9be0f0', '#cfeaff', '#ffffff']), FERTILIZE_FX_COLORS = Object.freeze(['#ffe27a', '#a8e380', '#ffffff']);
const FERTILIZE_BURST_COLORS = Object.freeze(['#b08566', '#d8b467', '#a8e380']), PLANT_FX_COLORS = Object.freeze(['#b08566', '#8a6048']), REMOVE_TREE_COLORS = Object.freeze(['#b08566', '#8a6048', '#7fbf6a']);
const _fxPos = new THREE.Vector3();
const keyOf = (e) => e.gx + ',' + e.gz;
const plantStamp = p => p ? { plantId: p.tree || p.crop, plantedAt: p.t0 } : null;

function reportPrepHarvest(item) {
  if (!S.homestead?.prep || item?.kind !== 'crop') return;
  const plan = getMealPrep(S), row = plan?.rows.find(value => value.id === item.itemId);
  if (!row || row.have - item.count >= row.need) return;
  const next = plan.ready ? '备料齐了，回厨房做菜吧' : `已备 ${plan.cur}/${plan.need} · ${plan.next.label}`;
  bus.emit('toast', `${plan.name} · ${next}`);
}

// 沿用原能力套装的三件门槛；花环是可选饰品，未拥有时不会临时借用。
const HARVEST_PARTS = ['hair', 'dress', 'shoes'].map(cat => CLOTHES.find(c => c.set === 'basket' && c.cat === cat));
const HARVEST_HAT = CLOTHES.find(c => c.set === 'basket' && c.cat === 'acc');
// 一键种植沿用同一套门槛规则，绑在「午后暖阳」：发型、裙装、鞋三件即可解锁，捕虫网只是可选背饰。
const PLANT_PARTS = ['hair', 'dress', 'shoes'].map(cat => CLOTHES.find(c => c.set === 'sun' && c.cat === cat));
const PLANT_BACK = CLOTHES.find(c => c.set === 'sun' && c.cat === 'back');
const isBig = (rec) => rec.e.id === 'bigplot';
const SPRINKLER_RANGE = 1; // 喷水器占 2×2，能照顾到紧挨着它的一圈

export function plotStage(p) {
  if (!p) return -1;
  const k = (Date.now() - p.t0) / p.dur;
  return k >= 1 ? 3 : k >= 0.5 ? 2 : k >= 0.15 ? 1 : 0;
}
export const plotRemain = (p) => Math.max(0, Math.ceil((p.t0 + p.dur - Date.now()) / 1000));

// 2026-11-05 农时改版的一次性迁移：旧档果树的 t0/last 按旧时长写入，
// 直接用新阈值判年龄会让已成大树/小树回退。这里按旧常量把「年龄」映射到新时长，
// 保住原阶段（幼苗按进度、小树保持小树、大树保持大树）与是否已成熟。
const LEGACY_TREE_TIMES = {
  apple: { grow: 150, big: 600, cycle: 150 },
  peach: { grow: 210, big: 840, cycle: 200 },
  orange: { grow: 280, big: 1100, cycle: 250 },
  cherry: { grow: 240, big: 960, cycle: 220 },
  lemon: { grow: 260, big: 1020, cycle: 235 },
};
export function migrateTreeGrowthTimes(farmState = S.farm, now = Date.now()) {
  if (!farmState || Number(S.live?.farmTimes || 0) >= 2) return 0;
  let migrated = 0;
  for (const p of Object.values(farmState)) {
    if (!p || typeof p !== 'object' || !p.tree || !LEGACY_TREE_TIMES[p.tree] || !Number.isFinite(p.t0)) continue;
    const old = LEGACY_TREE_TIMES[p.tree], f = FRUIT[p.tree];
    if (!f) continue;
    const age = Math.max(0, (now - p.t0) / 1000);
    const oldStage = age < old.grow ? 0 : age < old.big ? 1 : 2;
    let nextAge;
    if (oldStage === 0) nextAge = (age / old.grow) * f.grow;
    else if (oldStage === 1) nextAge = f.grow + ((age - old.grow) / (old.big - old.grow)) * (f.big - f.grow);
    else nextAge = f.big + Math.min(f.cycle, Math.max(0, age - old.big) * (f.cycle / old.cycle));
    if (Number.isFinite(p.last) && p.last > 0) {
      const sinceOld = Math.max(0, (now - Math.max(p.last, p.t0 + old.grow * 1000)) / 1000);
      const ratio = Math.min(1, sinceOld / old.cycle);
      const t0Next = now - nextAge * 1000;
      p.last = Math.max(t0Next + f.grow * 1000, now - ratio * f.cycle * 1000);
    }
    p.t0 = now - nextAge * 1000;
    migrated++;
  }
  S.live = S.live || {};
  S.live.farmTimes = 2;
  return migrated;
}

// 果树现在的状态：stage 0 幼苗 / 1 小树 / 2 大树；ripe 有没有果子可摘；n 这一轮能摘几个；remain 距离下一件事还有几秒
export function treeInfo(p) {
  const f = FRUIT[p?.tree] || FRUITS[0], now = Date.now(), age = (now - (p?.t0 || now)) / 1000;
  const stage = age < f.grow ? 0 : age < f.big ? 1 : 2;
  let ripe = false, remain;
  if (stage === 0) remain = f.grow - age;
  else {
    // 首轮浇水会把本轮起点前移到长成小树之前。再次夹回长成时刻会吞掉这次加速。
    const watered = p.last > 0 && p.wep === stage + ':' + p.last;
    const start = watered ? p.last : Math.max(p.last || 0, p.t0 + f.grow * 1000);
    const since = (now - start) / 1000;
    const cycle = f.cycle * (1 - outfitFx(S.outfit, 'dawn'));
    ripe = since >= cycle;
    remain = cycle - since;
  }
  const ep = stage + ':' + (p.last || 0); // 每个阶段、每一轮果子只能浇一次水
  return { f, stage, ripe, n: stage === 2 ? 3 : 1, remain: Math.max(0, Math.ceil(remain)), thirsty: !ripe && p.wep !== ep, ep };
}

const PLOT_HELPERS = Object.freeze({ treeInfo, plotStage, plotRemain });

// 果树模型：幼苗一根小杆两片叶；小树一团树冠；大树三团树冠。熟了挂果，大树的果子更大
// 果树：stage 0 树苗 / 1 小树 / 2 大树。ripe 时果位是饱满的彩色果子；未熟时同一果位挂着小青果，
// 能看出“这棵树会结几个、还没熟”。thirsty（缺水）时树冠朝枯黄偏色、树下落几片黄叶，浇水后恢复。
const TREE_DRY = '#d6c46a';
const dryTone = (hex) => '#' + new THREE.Color(hex).lerp(new THREE.Color(TREE_DRY), 0.45).getHexString();
function treeModel(f, stage, ripe, thirsty = false) {
  const g = group();
  const leaf = thirsty ? dryTone(f.leaf) : f.leaf;
  if (stage === 0) {
    g.add(box(0.1, 0.7, 0.1, '#b98b6b', 0, 0, 0, { r: 0.03 }));
    const droop = thirsty ? 0.35 : 0;
    g.add(cbox(0.36, 0.14, 0.2, leaf, 0.16, 0.62 - droop * 0.2, 0, { r: 0.06, rz: 0.4 - droop }), cbox(0.36, 0.14, 0.2, leaf, -0.16, 0.5 - droop * 0.2, 0, { r: 0.06, rz: -0.4 + droop }));
    g.add(cbox(0.2, 0.2, 0.2, thirsty ? dryTone('#a9e3a0') : '#a9e3a0', 0, 0.8, 0, { r: 0.07 }));
    if (thirsty) fallenLeaves(g, 0.35);
    return g;
  }
  const big = stage === 2, th = big ? 1.5 : 0.95, tw = big ? 0.36 : 0.24;
  g.add(box(tw, th, tw, '#b98b6b', 0, 0, 0, { r: 0.07 }));
  const blobs = big ? [[0, th + 0.55, 0, 1.9, 1.5], [-0.7, th + 0.25, 0.3, 1.2, 1.0], [0.72, th + 0.3, -0.25, 1.25, 1.05], [0.1, th + 1.25, 0.1, 1.2, 0.9]] : [[0, th + 0.4, 0, 1.25, 1.05], [0.3, th + 0.85, -0.1, 0.8, 0.65]];
  for (const [x, y, z, w, hh] of blobs) g.add(cbox(w, hh, w, leaf, x, y, z, { r: Math.min(w, hh) * 0.38 }));
  const spots = big ? [[-0.85, th + 0.2, 0.75], [0.2, th + 0.1, 0.98], [0.95, th + 0.35, 0.45]] : [[0.1, th + 0.2, 0.66]];
  if (ripe) {
    const s = big ? 0.34 : 0.24;
    for (const [x, y, z] of spots) {
      g.add(cbox(s, s, s, mat(f.color, { emissive: f.color, ei: 0.18 }), x, y, z, { r: s * 0.4 }));
      g.add(cbox(0.04, 0.08, 0.04, '#8a5a2b', x, y + s * 0.55, z, { r: 0.01, cast: false }));
      g.add(cbox(s * 0.45, 0.03, s * 0.25, '#6fbf5f', x + s * 0.2, y + s * 0.55, z, { r: 0.01, rz: -0.4, cast: false }));
      g.add(cbox(s * 0.22, s * 0.22, 0.02, '#ffffff', x - s * 0.18, y + s * 0.15, z + s * 0.49, { r: s * 0.08, cast: false, receive: false }));
    }
  } else {
    // 小青果：同一果位、个头只有熟果的四成
    const s = big ? 0.14 : 0.1;
    for (const [x, y, z] of spots) g.add(cbox(s, s, s, '#e3f29a', x, y, z - 0.02, { r: s * 0.4, cast: false }));
  }
  if (thirsty) fallenLeaves(g, big ? 1.1 : 0.7);
  return g;
}
function fallenLeaves(g, r) {
  for (const [a, k] of [[0.6, 0.9], [2.3, 0.7], [4.1, 1]]) g.add(cbox(0.14, 0.02, 0.09, '#d9b452', Math.cos(a) * r * k, 0.012, Math.sin(a) * r * k, { r: 0.01, ry: a * 2, cast: false }));
}

export class Farm {
  constructor(town) {
    this.town = town;
    this.acc = this.sprT = 0;
    this.carry = this._harvestLook = this._harvestTimer = this._plantLook = this._plantTimer = null;
    this._harvesting = this._planting = false;
    if (!S.farm) S.farm = {};
    migrateTreeGrowthTimes(S.farm);
    if (!S.sapling) S.sapling = 'apple';
    if (!CROP[S.seed]) S.seed = CROPS[0].id;
    // 当前选中的田块高亮框
    this.hl = group();
    const hm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    for (const [w, d, x, z] of [[2.1, 0.08, 0, -1.02], [2.1, 0.08, 0, 1.02], [0.08, 2.1, -1.02, 0], [0.08, 2.1, 1.02, 0]]) this.hl.add(cbox(w, 0.06, d, hm, x, 0.3, z, { r: 0.02, cast: false, receive: false }));
    this.hl.visible = false;
    town.scene.add(this.hl);
    // 地脉光环：蜂箱金圈、稻草人橙圈、喷水器蓝圈、重点田粉圈；不同圈可叠加。
    this.auraRing = group();
    const auraMesh = (r0, r1, color) => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.07;
      return mesh;
    };
    this.auraParts = { beehive: auraMesh(1.5, 1.62, 0xffd24f), scarecrow: auraMesh(1.9, 2.0, 0xffa53d), sprinkler: auraMesh(2.3, 2.42, 0x7fd0ff), priority: auraMesh(1.12, 1.2, 0xff9fbd) };
    this.auraList = Object.values(this.auraParts);
    for (const part of this.auraList) { part.visible = false; this.auraRing.add(part); }
    this.auraRing.visible = false;
    town.scene.add(this.auraRing);
    this.marketBoard = createMarketBoard3D();
    town.scene.add(this.marketBoard);
    const resetBoard = () => { this.marketBoard.userData.anchored = null; };
    for (const event of ['decorChanged', 'decorHistoryChanged']) bus.on(event, resetBoard);
    // 标题页已创建 Farm。新开游戏与换档都会替换 S，也要在第一次种树前标明当前农时。
    for (const event of ['stateReplaced', 'reset']) bus.on(event, () => {
      migrateTreeGrowthTimes(S.farm);
      resetBoard();
      this.clearCarry(); this.clearHarvestLook(); this.clearPlantLook();
    });
    bus.on('decorMode', (active) => { if (active) { this.clearCarry(); this.clearHarvestLook(); this.clearPlantLook(); } });
    bus.on('zoneChanged', () => { this.clearHarvestLook(); this.clearPlantLook(); });
    globalThis.addEventListener?.('nuannuan:clean-screenshot', () => { this.clearHarvestLook(); this.clearPlantLook(); });
  }

  // 做客快照只包含摆件。访客作物按坐标保存，不能绑定到主人恰好同坐标的田地。
  get visiting() { return !!this.town.visitMode || visitLocked(); }
  recs() {
    if (this.visiting) return [];
    const d = this.town.decors && this.town.decors.home;
    return d ? d.entries.filter((r) => r.e.id === 'plot' || r.e.id === 'bigplot') : [];
  }
  state(rec) { return this.visiting ? null : S.farm[keyOf(rec.e)] || null; }
  currentPlot(rec) { return !!rec?.obj?.position && this.recs().includes(rec) && S.placed.includes(rec.e); }
  // 只发布已成功发生的实际动作；自动浇水共用 applyWater，但不冒充玩家的主目标。
  reportAction(source, rec, kind, before, details = {}) {
    if (source !== S || !this.currentPlot(rec)) return;
    if (kind === 'harvest') reportPrepHarvest(details.yield);
    bus.emit('farmAction', {
      source, kind, actor: this._harvesting ? 'harvestAll' : this._planting ? 'plantAll' : 'manual', at: Date.now(),
      plot: { key: keyOf(rec.e), plotId: rec.e.id, gx: rec.e.gx, gz: rec.e.gz },
      before, after: plantStamp(this.state(rec)), ...details,
    });
  }
  hasCrop(e) { return !!S.farm[keyOf(e)]; }
  // ——— 第 14 组：作物需求 / 成熟现实时间 / 当季培育目标 / 生产看板 / 栽培手记 ———
  demandFor(cropId) { return cropDemandFor(cropId); }
  seasonGoal(now = Date.now()) { return getSeasonGoal(this, now); }
  bumpSeasonGoal(cropId) { return bumpFarmSeasonGoal(this, cropId); }
  stageGoal() { return getFarmStageGoal(this); }
  marketChoice(cropId) { return marketChoice(cropId); }
  productionBoard() { return getFarmProductionBoard(this, PLOT_HELPERS); }
  growJournal() { return growJournalSummary(this.journal()); }
  growEstimate(rec) { return getFarmGrowEstimate(this, rec); }
  fieldEta(rec) { return getFarmFieldEta(this, rec, PLOT_HELPERS); }
  nextAction(rec) { return getFarmNextAction(this, rec, PLOT_HELPERS); }
  journal() { return readFarmJournal(); }
  recordJournal(kind, payload = {}) { return recordFarmJournal(this, kind, payload); }
  giantIds() {
    return Object.keys(S.decor || {}).filter((id) => /^giant_/.test(id) && CROP[id.slice(6)]?.giant && (S.decor[id] || 0) > 0);
  }
  hasGiant() { return this.giantIds().length > 0; }
  // 巨大作物既进入装修仓库，也可以挂在暖暖手上随行展示；展示不会消耗仓库数量。
  clearCarry() {
    if (!this.carry) return false;
    const model = this.carry.model;
    if (model?.parent) model.parent.remove(model);
    if (model) disposeSceneResources(model);
    this.carry = null;
    // 拍照或睡觉已经切好姿势时，仅移除作物，避免重新覆盖为站立。
    if (this.town.player?.pose === 'carry') this.town.player.setPose('idle');
    bus.emit('giantCarryChanged', null);
    return true;
  }
  stowCarry() {
    if (!this.clearCarry()) return false;
    bus.emit('toast', '已收起巨大作物，摆件仍保留在装修仓库');
    return true;
  }
  syncCarry() {
    if (!this.carry) return;
    // 出售最后一件或将其摆放后，展示不能继续持有已经离开仓库的物品。
    if (!(S.decor?.[this.carry.id] > 0) || this.town.decor?.active || this.town.photoOn ||
      this.town.homeInteractions?.bedState || this.town.homeInteractions?.seated || this.town.camMode === 'title') this.clearCarry();
  }
  showOff(id = this.giantIds()[0], { toggle = true } = {}) {
    if (!id || !/^giant_/.test(id) || !(S.decor?.[id] > 0) || !this.town.player?.root) return false;
    const cropId = id.replace(/^giant_/, '');
    if (!CROP[cropId]?.giant) return false;
    if (this.carry?.id === id && toggle) return this.stowCarry();
    if (this.town.decor?.active || this.town.photoOn || this.town.homeInteractions?.bedState || this.town.homeInteractions?.seated) return false;
    this.clearCarry();
    const model = cropModel(cropId, 3, { fine: true });
    model.scale.setScalar(0.88);
    model.position.set(0.42, 1.06, 0.34);
    model.rotation.y = -0.3;
    model.userData.giantCarry = true;
    this.town.player.root.add(model);
    this.carry = { id, model };
    this.town.player.setPose('carry');
    this.town.player?.emote?.('sparkle', { force: true });
    this.town.player?.expression?.('joy', 2.0);
    this.town.momo?.emote?.('heart');
    bus.emit('giantCarryChanged', { id, name: CROP[cropId].name });
    bus.emit('toast', `拿起${CROP[cropId].name}，到处炫耀一下吧！点击“收起巨大作物”可结束展示`);
    return true;
  }
  // 检查田块周围是否有蜂箱、大喵稻草人或喷水器（位置规划的真实收益来源）
  fieldAura(rec) {
    const entries = this.town.decors?.home?.entries || [];
    let beehive = false, scarecrow = false, sprinkler = false;
    const rx = rec.obj.position.x, rz = rec.obj.position.z;
    for (const s of entries) {
      if (s.e.id === 'beehive' || s.e.id === 'scarecrow') {
        if (Math.hypot(s.obj.position.x - rx, s.obj.position.z - rz) <= 5.2) {
          if (s.e.id === 'beehive') beehive = true;
          if (s.e.id === 'scarecrow') scarecrow = true;
        }
      } else if (s.e.id === 'sprinkler') {
        // 与 runSprinklers 同一套“相邻田块”判定，保证屏上说明和实际浇水范围一致。
        const sz = isBig(rec) ? 3 : 2;
        const gapX = Math.max(rec.e.gx - (s.e.gx + 2), s.e.gx - (rec.e.gx + sz), 0), gapZ = Math.max(rec.e.gz - (s.e.gz + 2), s.e.gz - (rec.e.gz + sz), 0);
        if (Math.max(gapX, gapZ) < SPRINKLER_RANGE) sprinkler = true;
      }
    }
    return { beehive, scarecrow, sprinkler };
  }
  // 地脉可视化：选中田块时把蜂箱/稻草人/喷水器/重点田的覆盖圈画在地上，圈与收益一一对应。
  syncAura(rec) {
    const parts = this.auraParts;
    if (!parts) return;
    if (!rec || this.town.zone !== 'home') { this.auraRing.visible = false; return; }
    const aura = this.fieldAura(rec);
    const on = { beehive: aura.beehive, scarecrow: aura.scarecrow, sprinkler: aura.sprinkler, priority: this.isPriority(rec) };
    let any = false;
    for (const [key, part] of Object.entries(parts)) { part.visible = !!on[key]; any = any || part.visible; }
    this.auraRing.position.set(rec.obj.position.x, 0, rec.obj.position.z);
    this.auraRing.visible = any;
  }
  // ——— 第 14 组第 5 项：重点田。只记本机偏好，自动灌溉与手动浇水都会照顾它。 ———
  priorityFields() { return readPriorityFields(); }
  isPriority(rec) { return isPriorityField(this, rec); }
  togglePriority(rec) { return togglePriorityField(this, rec); }

  // 这块田现在缺不缺水（喷水器和大喵用）
  thirsty(rec) {
    const p = this.state(rec);
    if (!p) return false;
    return p.tree ? treeInfo(p).thirsty : plotStage(p) < 3 && !p.watered;
  }
  ensure(rec) {
    if (rec.farm) return rec.farm;
    const holder = group(0, 0.22, 0);
    const ind = new THREE.Mesh(IND_GEO, IND_RIPE_MAT);
    ind.position.y = 1.6;
    const halo = new THREE.Mesh(HALO_GEO, HALO_RIPE_MAT);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = HALO_Y[rec.e.id] ?? HALO_Y.plot;
    halo.renderOrder = 1;
    halo.visible = false;
    rec.obj.add(holder, ind, halo);
    rec.farm = { holder, ind, halo, key: null };
    return rec.farm;
  }
  refresh(rec, force) {
    const f = this.ensure(rec);
    const p = this.state(rec);
    let key = '', wet = false, build = null;
    if (p && p.tree) {
      const t = treeInfo(p);
      key = p.tree + t.stage + (t.ripe ? 'r' : '') + (t.thirsty ? '' : 'w');
      wet = !t.thirsty && !t.ripe;
      build = () => {
        const tm = treeModel(t.f, t.stage, t.ripe, t.thirsty);
        tm.userData.baseScale = 1;
        tm.userData.phase = rec.e.gx * 1.31 + rec.e.gz * 1.93;
        f.holder.add(tm);
      };
    } else if (p) {
      const st = plotStage(p);
      key = p.crop + st + (p.giant ? 'G' : '') + (p.shiny ? 'S' : '') + (p.watered ? 'w' : '');
      wet = p.watered;
      build = () => {
        // 一块田种 4 株（南瓜长大后只留一个大的）
        const one = st >= 2 && p.crop === 'pumpkin';
        const coords = one ? [[0, 0]] : [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]];
        const baseScale = p.giant ? (st >= 3 ? 3.25 : 1.8) : (one ? 2.3 : p.shiny && st >= 2 ? 1.38 : 1.25);
        for (let idx = 0; idx < coords.length; idx++) {
          const [ox, oz] = coords[idx];
          const m = cropModel(p.crop, st, { thirsty: !p.watered, fine: !!p.giant });
          m.position.set(ox, 0, oz);
          m.scale.setScalar(baseScale);
          m.rotation.y = (ox * 7 + oz * 3) % 1;
          m.userData.baseScale = baseScale;
          m.userData.phase = rec.e.gx * 1.31 + rec.e.gz * 1.93 + idx * 1.47;
          f.holder.add(m);
        }
        if (st <= 1) {
          const tag = plotMarker(p.crop);
          tag.position.set(0.82, 0, 0.82);
          tag.rotation.y = -0.6;
          tag.scale.setScalar(1.4);
          tag.userData.still = true;
          f.holder.add(tag);
        }
      };
    }
    if (key === f.key && !force) return;
    const grew = f.key !== null && f.key !== '' && key !== '' && !force && f.key.replace('w', '') !== key.replace('w', '');
    f.key = key;
    const soil = rec.obj.userData.soil;
    if (soil) soil.material = wet ? SOIL_WET : SOIL;
    while (f.holder.children.length) f.holder.remove(f.holder.children[0]);
    if (!build) { if (f.halo) f.halo.visible = false; return; }
    build();
    if (grew) {
      f.holder.scale.setScalar(0.7);
      tween({ dur: 0.45, ease: ease.outBack, update: (k) => f.holder.scale.setScalar(0.7 + 0.3 * k) });
    }
  }
  refreshAll() { for (const r of this.recs()) this.refresh(r, true); }

  nearest(px, pz, range) {
    let best = null, bd = 1e9;
    for (const r of this.recs()) {
      const d = Math.hypot(r.obj.position.x - px, r.obj.position.z - pz) - (isBig(r) ? 0.6 : 0);
      if (d < range && d < bd) { bd = d; best = r; }
    }
    return best;
  }
  // 站在哪种田边：farm 普通田 / orchard 果树田（界面据此切换种子栏）
  zoneAt(x, z) {
    if (this.town.zone !== 'home') return null;
    const r = this.nearest(x, z, 3);
    return r ? (isBig(r) ? 'orchard' : 'farm') : null;
  }
  inZone(x, z) { return !!this.zoneAt(x, z); }
  pickSeed(idx) {
    if (this.visiting || !CROPS[idx]) return;
    S.seed = CROPS[idx].id;
    audio.sfx('tab');
    bus.emit('seed', S.seed);
    save();
  }
  pickSapling(idx) {
    if (this.visiting || !FRUITS[idx]) return;
    S.sapling = FRUITS[idx].id;
    audio.sfx('tab');
    bus.emit('seed', S.seed);
    save();
  }

  describePlot(rec) { return describeFarmPlot(this, rec, PLOT_HELPERS); }
  buildPlotInter(rec) { return buildFarmPlotInter(this, rec, PLOT_HELPERS); }
  withPlotRhythm(it, rec) { return withFarmPlotRhythm(this, it, rec); }
  interactable(px, pz) {
    const rec = this.town.zone === 'home' ? this.nearest(px, pz, 1.7) : null;
    if (!rec) { this.hl.visible = false; this.syncAura(null); return null; }
    this.hl.visible = true;
    this.hl.position.set(rec.obj.position.x, 0, rec.obj.position.z);
    this.hlBase = isBig(rec) ? 1.5 : 1;
    this.syncAura(rec);
    return this.buildPlotInter(rec);
  }
  interactables(px, pz) { return getFarmInteractables(this, px, pz); }

  fertilize(rec) {
    const p = this.state(rec);
    if (!p || p.tree || p.fertilized || plotStage(p) >= 3 || !useFertilizer(S)) return false;
    const now = Date.now(), remain = Math.max(0, p.t0 + p.dur - now);
    const savedSec = Math.max(1, Math.round((remain * 0.28) / 1000));
    p.dur = now - p.t0 + Math.round(remain * 0.72);
    p.fertilized = true;
    if (!p.shiny && Math.random() < 0.35) p.shiny = true;
    const pos = rec.obj.position, cropName = CROP[p.crop]?.name || '作物';
    this.town.face(pos.x, pos.z);
    this.town.act('pick', 0.45);
    audio.sfx('plant');
    audio.sfx('sparkle');
    fx.burst?.(this.town.scene, _fxPos.set(pos.x, 0.45, pos.z), { n: 8, colors: FERTILIZE_BURST_COLORS, speed: 1.25, up: 1.8, life: 0.5, size: 0.52 });
    fx.sparkle(this.town.scene, _fxPos.set(pos.x, 0.85, pos.z), p.shiny ? 12 : 8, FERTILIZE_FX_COLORS);
    bus.emit('float', { x: pos.x, y: 1.55, z: pos.z, text: p.shiny ? `✨ 有机花肥 · ${cropName}激发闪耀金星（提速 ${farmDuration(savedSec)}）！` : `🌿 有机花肥 · ${cropName}加速生长（提速 ${farmDuration(savedSec)}）！`, cls: 'good' });
    this.refresh(rec, true);
    if (rec.farm?.holder) popIn(rec.farm.holder, 0.28);
    squashPulse(rec.obj, 0.14, 0.28);
    save();
    return true;
  }

  plant(rec) {
    if (!this.currentPlot(rec) || isBig(rec) || this.state(rec)) return false;
    const source = S, c = CROP[S.seed];
    if (!c) return false;
    if (S.seeds[c.id] > 0) {
      S.seeds[c.id]--;
      save();
      bus.emit('seed', S.seed);
    } else if (!spend(c.seed)) return;
    const pos = rec.obj.position, aura = this.fieldAura(rec);
    const inSeason = c.season && c.season === this.town.seasons?.current;
    const reward = auraRewards(aura, inSeason, this.isPriority(rec));
    // 只在播种时抽一次签，避免每帧或每次浇水改变结果；未标记 giant 的作物永远不会变大。
    S.farm[keyOf(rec.e)] = {
      crop: c.id, t0: Date.now(), dur: Math.round(c.grow * reward.growMul * 1000),
      watered: false, giant: !!c.giant && Math.random() < reward.giantChance, shiny: Math.random() < reward.shinyChance,
    };
    this.town.face(pos.x, pos.z);
    this.town.act('pick', 0.45);
    audio.sfx('plant');
    fx.burst(this.town.scene, _fxPos.set(pos.x, 0.3, pos.z), { n: 6, colors: PLANT_FX_COLORS, speed: 1.2, up: 2, life: 0.5, size: 0.6 });
    this.refresh(rec, true);
    popIn(rec.farm.holder, 0.35);
    squashPulse(rec.obj, 0.14, 0.28);
    this.reportAction(source, rec, 'plant', null, { name: c.name });
    stat('planted');
    return true;
  }
  // 铲除果树：树没了，田空出来，可以重新种或搬动。种树的钱不退
  removeTree(rec) {
    const p = this.state(rec);
    if (!p || !p.tree) return false;
    const pos = rec.obj.position;
    delete S.farm[keyOf(rec.e)];
    audio.sfx('plant');
    fx.burst(this.town.scene, _fxPos.set(pos.x, 0.5, pos.z), { n: 10, colors: REMOVE_TREE_COLORS, speed: 1.4, up: 2, life: 0.55, size: 0.6 });
    this.refresh(rec, true);
    save();
    return true;
  }
  plantTree(rec) {
    if (!this.currentPlot(rec) || !isBig(rec) || this.state(rec)) return false;
    const source = S, f = FRUIT[S.sapling] || FRUITS[0];
    if (!spend(f.price)) return;
    const pos = rec.obj.position;
    S.farm[keyOf(rec.e)] = { tree: f.id, t0: Date.now(), last: 0 };
    this.town.face(pos.x, pos.z);
    this.town.act('pick', 0.45);
    audio.sfx('plant');
    fx.burst(this.town.scene, _fxPos.set(pos.x, 0.3, pos.z), { n: 8, colors: ['#b08566', '#8a6048', f.leaf], speed: 1.3, up: 2.2, life: 0.55, size: 0.6 });
    this.refresh(rec, true);
    popIn(rec.farm.holder, 0.35);
    squashPulse(rec.obj, 0.14, 0.28);
    this.reportAction(source, rec, 'plant', null, { name: f.name });
    stat('planted');
    stat('trees');
    return true;
  }
  // 浇水的实际效果（玩家、喷水器、大喵共用）；返回是否真的浇了
  applyWater(rec) {
    if (!this.currentPlot(rec)) return false;
    const p = this.state(rec);
    if (!p) return false;
    const now = Date.now();
    if (p.tree) {
      const t = treeInfo(p);
      if (!t.thirsty) return false;
      // 幼苗：成长时间缩短三成；结果期：这一轮缩短四成；重点田再多照顾 10%
      const care = this.isPriority(rec) ? 1.1 : 1;
      const cut = t.remain * 1000 * (t.stage === 0 ? 0.3 : 0.4) * care;
      if (t.stage === 0) p.t0 -= cut;
      else p.last = Math.max(p.last || 0, p.t0 + t.f.grow * 1000) - cut;
      p.wep = treeInfo(p).ep;
    } else {
      if (p.watered || plotStage(p) >= 3) return false;
      const remain = Math.max(0, p.t0 + p.dur - now);
      p.dur = now - p.t0 + remain * (CROP[p.crop]?.water ?? 0.6) * (this.isPriority(rec) ? 0.9 : 1);
      p.watered = true;
    }
    const pos = rec.obj.position;
    fx.burst(this.town.scene, _fxPos.set(pos.x, 1.0, pos.z), { n: 12, colors: WATER_FX_COLORS, speed: 1.1, up: 0.6, gravity: 6, life: 0.6, size: 0.55, spread: isBig(rec) ? 5 : 3.4 });
    this.refresh(rec, true);
    squashPulse(rec.obj, 0.12, 0.25);
    save();
    return true;
  }
  water(rec) {
    if (!this.currentPlot(rec)) return false;
    const source = S, plant = this.state(rec), before = plantStamp(plant), pos = rec.obj.position;
    if (!plant) return false;
    const remainBefore = plant.tree ? treeInfo(plant).remain : plotRemain(plant);
    if (!this.applyWater(rec)) return false;
    const remainAfter = plant.tree ? treeInfo(plant).remain : plotRemain(plant);
    const cropName = (FRUIT[plant.tree] || CROP[plant.crop])?.name || plant.tree || plant.crop || '作物';
    this.reportAction(source, rec, 'water', before, { name: cropName, remainBefore, remainAfter });
    // 解锁故乡的风后，手动浇水会顺带滋润紧邻的缺水田块 (I4)
    let splashCount = 0;
    if (this.harvestUnlocked()) {
      for (const other of this.recs()) {
        if (other === rec || !this.thirsty(other)) continue;
        if (Math.hypot(other.obj.position.x - pos.x, other.obj.position.z - pos.z) <= 2.4 && this.applyWater(other)) {
          splashCount++;
          stat('watered');
        }
      }
    }
    const savedSec = Math.max(0, remainBefore - remainAfter);
    const gain = savedSec ? `提速 ${farmDuration(savedSec)}` : '已浇水';
    fx.sparkle(this.town.scene, _fxPos.set(pos.x, 0.95, pos.z), 6, WATER_FX_COLORS);
    bus.emit('float', { x: pos.x, y: 1.45, z: pos.z, text: `💧 清泉滋润 · ${cropName}${gain}${splashCount ? `（顺带滋润 +${splashCount} 块）` : ''}`, cls: 'good' });
    this.town.face(pos.x, pos.z);
    this.town.act('water', 0.7);
    audio.sfx('water');
    stat('watered');
    return true;
  }
  harvest(rec) {
    if (!this.currentPlot(rec)) return false;
    const source = S, p = this.state(rec), pos = rec.obj.position;
    if (!p || p.tree || !CROP[p.crop] || plotStage(p) < 3) return false;
    const before = plantStamp(p), c = CROP[p.crop], chance = outfitFx(S.outfit, 'sun');
    const aura = this.fieldAura(rec), inSeason = c.season && c.season === this.town.seasons?.current;
    const bonusYield = (chance > 0 && Math.random() < chance ? 1 : 0) + (aura.beehive && Math.random() < 0.25 ? 1 : 0) + (inSeason && Math.random() < 0.25 ? 1 : 0) + (p.shiny ? 1 : 0);
    const n = (c.yield || 1) + bonusYield, giantId = p.giant ? 'giant_' + p.crop : null;
    if (giantId) {
      // 巨大作物以独立摆件入库，保留普通作物背包不被重复增加。
      S.decor[giantId] = (S.decor[giantId] || 0) + 1;
      bus.emit('found', 'decor', giantId, 1);
      bus.emit('decorChanged');
      bus.emit('note', `收获了${c.name}！这是罕见的巨大作物，可摆放、展示或卖出普通售价的 20 倍`);
      this.recordJournal('giant', { crop: p.crop, name: c.name, decorId: giantId, season: c.season || null });
    } else {
      S.crops[p.crop] = (S.crops[p.crop] || 0) + n;
      bus.emit('found', 'crop', p.crop, n);
      if (p.shiny) addCoins(15, 'farm');
      // 当季培育目标：收获当季指定作物推进进度，第三次给免费种子；失败不扣任何东西。
      const goal = this.bumpSeasonGoal(p.crop);
      if (goal?.rewarded) bus.emit('float', { x: pos.x, y: 2.1, z: pos.z, text: `当季目标达成 · 免费种子 +${goal.rewarded}`, cls: 'good' });
      this.recordJournal('harvest', { crop: p.crop, name: c.name, amount: n, shiny: !!p.shiny, season: c.season || null });
    }
    delete S.farm[keyOf(rec.e)];
    this.town.face(pos.x, pos.z);
    this.town.act('pick', 0.45);
    audio.sfx('harvest');
    if (giantId) {
      audio.sfx('unlock');
      this.town.player?.emote?.('sparkle', { force: true });
      this.town.player?.expression?.('surprise', 1.8);
      this.town.momo?.emote?.('exclaim', { force: true });
    } else {
      if (p.shiny) audio.sfx('coin');
      if (p.shiny || bonusYield > 0) {
        this.town.player?.emote?.('note');
        this.town.player?.expression?.('joy', 1.4);
      }
    }
    fx.burst(this.town.scene, _fxPos.set(pos.x, 0.55, pos.z), { n: giantId ? 14 : 7, colors: [c.color, '#ffd24f', '#a8e380'], speed: giantId ? 2.1 : 1.35, up: 2.1, life: 0.6, size: 0.55 });
    fx.sparkle(this.town.scene, _fxPos.set(pos.x, 0.85, pos.z), giantId ? 16 : p.shiny ? 14 : 10, [c.color, '#fff3a8', '#ffffff']);
    bus.emit('float', { x: pos.x, y: 1.6, z: pos.z, text: giantId ? `🌟 巨大${c.name}！` : p.shiny ? `✨ 闪耀${c.name} +${n} (+15噗灵)` : `${c.name} +${n}`, cls: 'good' });
    // 收获只入装修仓库；手持展示由玩家在家园面板主动选择。
    if (giantId) bus.emit('giantCrop', giantId);
    this.refresh(rec, true);
    squashPulse(rec.obj, 0.16, 0.3);
    this.reportAction(source, rec, 'harvest', before, { name: c.name, yield: { itemId: giantId || c.id, count: giantId ? 1 : n, kind: giantId ? 'decor' : 'crop' } });
    stat('harvested');
    return true;
  }
  pickFruit(rec) {
    if (!this.currentPlot(rec)) return false;
    const source = S, p = this.state(rec), pos = rec.obj.position;
    if (!p?.tree || !FRUIT[p.tree]) return false;
    const t = treeInfo(p);
    if (!t.ripe) return;
    const before = plantStamp(p);
    S.crops[p.tree] = (S.crops[p.tree] || 0) + t.n;
    bus.emit('found', 'crop', p.tree, t.n);
    p.last = Date.now();
    // 摘果子也留在栽培手记里；果树不参与当季目标，避免逼玩家只种短期作物。
    this.recordJournal('fruit', { crop: p.tree, name: t.f.name, amount: t.n });
    this.town.face(pos.x, pos.z);
    this.town.act('pick', 0.45);
    audio.sfx('harvest');
    fx.burst(this.town.scene, _fxPos.set(pos.x, 1.6, pos.z), { n: 8, colors: [t.f.color, t.f.leaf, '#fff3a8'], speed: 1.4, up: 1.8, life: 0.55, size: 0.5 });
    fx.sparkle(this.town.scene, _fxPos.set(pos.x, 2, pos.z), 12, [t.f.color, '#fff3a8', '#ffffff']);
    bus.emit('float', { x: pos.x, y: 2.4, z: pos.z, text: `🍎 ${t.f.name} +${t.n}`, cls: 'good' });
    this.refresh(rec, true);
    squashPulse(rec.obj, 0.15, 0.28);
    this.reportAction(source, rec, 'harvest', before, { name: t.f.name, yield: { itemId: p.tree, count: t.n, kind: 'crop' } });
    stat('harvested');
    stat('fruits', t.n);
    save();
    return true;
  }

  // 一键采集能力只检查拥有的三件衣物，不依赖玩家当前穿搭。
  harvestUnlocked() { return HARVEST_PARTS.every(c => c && S.owned?.includes(c.id)); }
  get harvestLook() {
    if (this._harvestLook && (this._harvestState !== S || this._harvestOutfit !== JSON.stringify(S.outfit) || !this.harvestUnlocked())) this.clearHarvestLook();
    return this._harvestLook;
  }
  clearHarvestLook(refresh = true) {
    clearTimeout(this._harvestTimer);
    this._harvestTimer = null;
    if (!this._harvestLook) return false;
    this._harvestLook = this._harvestState = this._harvestOutfit = null;
    if (refresh) this.town.refreshOutfit?.();
    bus.emit('harvestLookChanged');
    return true;
  }
  startHarvestLook() {
    if (this.harvestLook || !this.harvestUnlocked()) return false;
    this._harvestState = S;
    this._harvestOutfit = JSON.stringify(S.outfit);
    this._harvestLook = { ...S.outfit, ...Object.fromEntries(HARVEST_PARTS.map(c => [c.cat, c.id])) };
    if (HARVEST_HAT && S.owned.includes(HARVEST_HAT.id)) this._harvestLook.acc = HARVEST_HAT.id;
    // 只替换角色模型，不写 S.outfit；自动/云端存档永远保存玩家真实搭配。
    this.town.refreshOutfit?.();
    const look = this._harvestLook;
    this._harvestTimer = setTimeout(() => { if (this._harvestLook === look) this.clearHarvestLook(); }, 5000);
    bus.emit('harvestLookChanged');
    return true;
  }
  // 数字按田块统计，一次收完其中所有成熟作物与果子。
  ripeCount() {
    let n = 0;
    for (const rec of this.recs()) { const p = this.state(rec); if (p && (p.tree ? treeInfo(p).ripe : plotStage(p) >= 3)) n++; }
    return n;
  }
  harvestAll() {
    if (!this.harvestUnlocked() || this._harvesting || this.harvestLook || this.town.zone !== 'home' ||
      !this.town.active || this.town.camMode !== 'play' || this.town.modal || this.town.decor.active || this.town.photoOn ||
      globalThis.document?.body?.classList.contains('clean-screenshot') || !this.ripeCount()) return 0;
    this._harvesting = true;
    let n = 0;
    try {
      this.startHarvestLook();
      for (const rec of this.recs()) {
        const p = this.state(rec);
        if (!p) continue;
        if (p.tree) { if (treeInfo(p).ripe) { this.pickFruit(rec); n++; } }
        else if (plotStage(p) >= 3) { this.harvest(rec); n++; }
      }
      if (n) save();
      return n;
    } finally {
      this._harvesting = false;
      if (!n) this.clearHarvestLook();
    }
  }

  // 一键种植（午后暖阳）：和采集一样只检查拥有的三件衣物，不依赖当前穿搭。
  plantUnlocked() { return PLANT_PARTS.every(c => c && S.owned?.includes(c.id)); }
  get plantLook() {
    if (this._plantLook && (this._plantState !== S || this._plantOutfit !== JSON.stringify(S.outfit) || !this.plantUnlocked())) this.clearPlantLook();
    return this._plantLook;
  }
  clearPlantLook(refresh = true) {
    clearTimeout(this._plantTimer);
    this._plantTimer = null;
    if (!this._plantLook) return false;
    this._plantLook = this._plantState = this._plantOutfit = null;
    if (refresh) this.town.refreshOutfit?.();
    bus.emit('plantLookChanged');
    return true;
  }
  startPlantLook() {
    if (this.plantLook || !this.plantUnlocked()) return false;
    this._plantState = S;
    this._plantOutfit = JSON.stringify(S.outfit);
    this._plantLook = { ...S.outfit, ...Object.fromEntries(PLANT_PARTS.map(c => [c.cat, c.id])) };
    if (PLANT_BACK && S.owned.includes(PLANT_BACK.id)) this._plantLook.back = PLANT_BACK.id;
    this.town.refreshOutfit?.();
    const look = this._plantLook;
    this._plantTimer = setTimeout(() => { if (this._plantLook === look) this.clearPlantLook(); }, 5000);
    bus.emit('plantLookChanged');
    return true;
  }
  // 空田按块统计：普通田、且当前没有作物。
  emptyCount() {
    let n = 0;
    for (const rec of this.recs()) if (!isBig(rec) && !this.state(rec)) n++;
    return n;
  }
  plantAll() {
    const seed = CROP[S.seed];
    // 只支持在普通田里种作物；选中的是果树苗时不去占用菜地。
    if (!seed || seed.tree || !this.plantUnlocked() || this._planting || this.plantLook || this.town.zone !== 'home' ||
      !this.town.active || this.town.camMode !== 'play' || this.town.modal || this.town.decor.active || this.town.photoOn ||
      globalThis.document?.body?.classList.contains('clean-screenshot') || !this.emptyCount()) return 0;
    this._planting = true;
    let n = 0;
    try {
      this.startPlantLook();
      for (const rec of this.recs()) {
        if (isBig(rec) || this.state(rec)) continue;
        if (!this.plant(rec)) break; // 种子与钱都不够时立刻停手
        n++;
      }
      if (n) save();
      return n;
    } finally {
      this._planting = false;
      if (!n) this.clearPlantLook();
    }
  }

  // 自动喷水器柔和旋转水雾组件（首次访问时挂载，零每帧分配）
  ensureSprinkler(s) {
    if (s._sprinklerMist || !s?.obj) return s._sprinklerMist;
    const mist = group(0, 0.68, 0), ring = new THREE.Mesh(SPRINKLER_MIST_GEO, SPRINKLER_MIST_MAT);
    ring.rotation.x = -Math.PI / 2;
    mist.add(ring);
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      mist.add(cbox(0.07, 0.04, 0.26, SPRINKLER_DROP_MAT, Math.cos(ang) * 0.42, 0.08, Math.sin(ang) * 0.42, { r: 0.02, ry: -ang, rx: 0.28, cast: false, receive: false }));
    }
    s.obj.add(mist);
    return (s._sprinklerMist = mist);
  }

  // 喷水器：每隔几秒给紧挨着它一圈的、缺水的田浇水
  runSprinklers() {
    const d = this.town.decors && this.town.decors.home;
    if (!d || this.visiting) return;
    const recs = this.recs();
    for (const s of d.entries) {
      if (s.e.id !== 'sprinkler') continue;
      let did = false;
      for (const r of recs) {
        const sz = isBig(r) ? 3 : 2;
        const gapX = Math.max(r.e.gx - (s.e.gx + 2), s.e.gx - (r.e.gx + sz), 0), gapZ = Math.max(r.e.gz - (s.e.gz + 2), s.e.gz - (r.e.gz + sz), 0);
        if (Math.max(gapX, gapZ) >= SPRINKLER_RANGE || !this.thirsty(r)) continue;
        if (this.applyWater(r)) { did = true; stat('watered'); } // 喷水器浇的也计入任务进度
      }
      if (did && this.town.zone === 'home') {
        const p = s.obj.position;
        fx.burst(this.town.scene, _fxPos.set(p.x, 1.1, p.z), { n: 18, colors: WATER_FX_COLORS, speed: 3.2, up: 2.4, gravity: 7, life: 0.8, size: 0.5, spread: 6.3 });
        fx.sparkle(this.town.scene, _fxPos.set(p.x, 1.25, p.z), 6, WATER_FX_COLORS);
        squashPulse(s.obj, 0.1, 0.24);
        bus.emit('float', { x: p.x, y: 1.5, z: p.z, text: '💧 自动喷淋 · 滋润周围农田', cls: 'good' });
        audio.sfx('water');
      }
    }
  }
  // 大喵找活干：离它最近、缺水的田（重点田优先放宽 1.2m）
  thirstyNear(x, z, range) {
    let best = null, bd = range;
    for (const r of this.recs()) {
      if (!this.thirsty(r)) continue;
      const d = Math.hypot(r.obj.position.x - x, r.obj.position.z - z) - (this.isPriority(r) ? 1.2 : 0);
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }

  update(dt, time) {
    if (this._harvestLook && (this.town.zone !== 'home' || !this.town.active || this.town.camMode !== 'play' ||
      this.town.decor.active || this.town.photoOn || globalThis.document?.body?.classList.contains('clean-screenshot') ||
      this._harvestState !== S || this._harvestOutfit !== JSON.stringify(S.outfit) || !this.harvestUnlocked())) this.clearHarvestLook();
    if (this._plantLook && (this.town.zone !== 'home' || !this.town.active || this.town.camMode !== 'play' ||
      this.town.decor.active || this.town.photoOn || globalThis.document?.body?.classList.contains('clean-screenshot') ||
      this._plantState !== S || this._plantOutfit !== JSON.stringify(S.outfit) || !this.plantUnlocked())) this.clearPlantLook();
    this.syncCarry();
    const recs = this.recs();
    if ((this.acc += dt) > 0.4) { this.acc = 0; for (let i = 0; i < recs.length; i++) this.refresh(recs[i]); }
    if ((this.sprT += dt) > 2.5) { this.sprT = 0; this.runSprinklers(); }
    const editing = this.town.decor.active, inHome = this.town.zone === 'home';
    syncMarketBoard3D(this, time, recs);
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i], f = this.ensure(r), p = this.state(r);
      let ripe = false, thirsty = false, top = 1.75, st = -1;
      if (p && p.tree) { const t = treeInfo(p); ripe = t.ripe; thirsty = t.thirsty; top = t.stage === 2 ? 3.9 : t.stage === 1 ? 2.7 : 1.5; }
      else if (p) { st = plotStage(p); ripe = st >= 3; thirsty = !ripe && !p.watered; }
      const isShiny = !!p?.shiny, isGiant = !!p?.giant, kids = f.holder.children;
      // 叶片随风轻摆相位差与成熟/闪耀/巨大作物暖金呼吸
      for (let j = 0; j < kids.length; j++) {
        const m = kids[j], ph = m.userData.phase || (i * 0.8 + j * 1.4), sway = p?.tree ? 0.022 : (ripe ? 0.046 : 0.032);
        if (m.userData.still) continue; // 田边木牌不随风摆
        m.rotation.z = Math.sin(time * 2.15 + ph) * sway;
        m.rotation.x = Math.cos(time * 1.65 + ph * 0.75) * (sway * 0.65);
        if (!editing && (ripe || isShiny || isGiant)) {
          m.scale.setScalar((m.userData.baseScale || 1) * (1 + Math.sin(time * 3.1 + ph) * (isGiant ? 0.045 : isShiny ? 0.032 : 0.016)));
        }
      }
      if (f.halo) {
        const showHalo = !editing && !!p && (ripe || (isShiny && st >= 2) || (isGiant && st >= 1));
        f.halo.visible = showHalo;
        if (showHalo) {
          f.halo.material = isGiant ? HALO_GIANT_MAT : isShiny ? HALO_SHINY_MAT : HALO_RIPE_MAT;
          f.halo.scale.setScalar((isGiant ? 1.32 : isShiny ? 1.08 : 0.88) * (1 + Math.sin(time * 2.8 + i * 0.9) * (isGiant ? 0.11 : isShiny ? 0.08 : 0.045)));
        }
      }
      f.ind.visible = (ripe || thirsty) && !editing;
      if (f.ind.visible) {
        f.ind.material = ripe ? (isGiant || isShiny ? IND_SHINY_MAT : IND_RIPE_MAT) : IND_THIRSTY_MAT;
        f.ind.position.y = (ripe ? top : top - 0.4) + Math.sin(time * 3 + i) * 0.1;
        f.ind.rotation.y = time * (isShiny || isGiant ? 2.8 : 2);
        f.ind.scale.setScalar(ripe ? (isGiant ? 1.18 : isShiny ? 1.08 : 1) : 0.7);
      }
      if (!editing && inHome && p && !p.tree) {
        if (isGiant && (!r._giantFxAt || time - r._giantFxAt > (ripe ? 1.9 : 2.4))) {
          r._giantFxAt = time;
          fx.sparkle(this.town.scene, _fxPos.set(r.obj.position.x, ripe ? 1.55 : 1.35, r.obj.position.z), ripe ? 5 : 4, GIANT_SPARKLE_COLORS);
        } else if (isShiny && st >= 2 && (!r._shinyFxAt || time - r._shinyFxAt > 2.2)) {
          r._shinyFxAt = time;
          fx.sparkle(this.town.scene, _fxPos.set(r.obj.position.x, 1.05, r.obj.position.z), 3, SHINY_SPARKLE_COLORS);
        }
      }
    }
    // 自动喷水器柔和旋转水雾表现
    const entries = this.town.decors?.home?.entries;
    if (entries) {
      for (let i = 0; i < entries.length; i++) {
        const s = entries[i];
        if (s.e.id !== 'sprinkler') continue;
        const mist = this.ensureSprinkler(s);
        if (!mist) continue;
        mist.visible = inHome && !editing;
        if (!mist.visible) continue;
        mist.rotation.y = time * 2.8 + s.e.gx * 0.7;
        const mw = 1 + Math.sin(time * 4.4 + s.e.gz) * 0.12;
        mist.scale.set(mw, 1 + Math.cos(time * 5.2) * 0.08, mw);
      }
    }
    if (this.town.frozen || this.visiting) this.hl.visible = false;
    this.hl.scale.setScalar((this.hlBase || 1) * (1 + Math.sin(time * 5) * 0.02));
    if (this.auraRing) {
      this.auraRing.rotation.y = time * 0.32;
      const pulse = 1 + Math.sin(time * 2.2) * 0.03;
      for (let i = 0; i < this.auraList.length; i++) this.auraList[i].scale.setScalar(pulse);
      if (!this.hl.visible || editing) this.auraRing.visible = false;
    }
  }
}
