// 悠然钓场 v4.1 纯正《黄金矿工（Gold Miner）》物理与水下生态引擎
// 架构约束：纯规则与数据层，0 DOM 依赖、0 Three.js 依赖，通过合法 13 种 FISH id 与图鉴/鱼讯/存档衔接。
import { FISH } from './fish-catalog.js';

export const FISH_BY_ID = Object.freeze(Object.fromEntries(FISH.map((f) => [f.id, f])));

export const MINER_BOUNDS = Object.freeze({
  minAngle: -68, maxAngle: 68, minX: -0.9, maxX: 0.9, minY: 0.14, maxY: 0.94, seabedY: 0.95, maxLen: 1.26,
  maxBoatX: 0.62, boatMaxSpeed: 0.78,
  baseSwingDeg: 66, baseShootSpeed: 1.68, baseRetractSpeed: 2.45, baseHaulSpeed: 0.96, baseClawRadius: 0.038,
});

// 水下生态物种表：所有真鱼（isFish: true）均严格绑定 fish-catalog.js 的 13 个合法 id
export const MINER_SPECIES = Object.freeze({
  // 浅水轻快高敏层（y: 0.18 ~ 0.36）
  silver: { specId: 'silver', isFish: true, fishId: 'silver', name: '小银鱼', icon: '🐟', layer: 'shallow', weight: 0.62, value: 14, radius: 0.056, speed: 0.28, move: 'cruise' },
  spot: { specId: 'spot', isFish: true, fishId: 'silver', name: '斑点银鱼', icon: '🐟', layer: 'shallow', weight: 0.72, value: 18, radius: 0.058, speed: 0.34, move: 'cruise' },
  whisker: { specId: 'whisker', isFish: true, fishId: 'whisker', name: '胡须鱼', icon: '🐠', layer: 'shallow', weight: 0.82, value: 22, radius: 0.064, speed: 0.24, move: 'cruise' },
  // 中层珍稀游鱼层（y: 0.40 ~ 0.64）
  blue: { specId: 'blue', isFish: true, fishId: 'blue', name: '蓝鳍鱼', icon: '🐟', layer: 'mid', weight: 1.15, value: 32, radius: 0.072, speed: 0.26, move: 'cruise' },
  ribbon_f: { specId: 'ribbon_f', isFish: true, fishId: 'stripe', name: '丝带彩鱼', icon: '🎗️', layer: 'mid', weight: 1.22, value: 40, radius: 0.074, speed: 0.3, move: 'wave' },
  koi: { specId: 'koi', isFish: true, fishId: 'koi', name: '锦鲤', icon: '🎏', layer: 'mid', weight: 1.35, value: 42, radius: 0.078, speed: 0.24, move: 'cruise' },
  stripe: { specId: 'stripe', isFish: true, fishId: 'stripe', name: '彩纹鱼', icon: '🐠', layer: 'mid', weight: 1.42, value: 48, radius: 0.076, speed: 0.28, move: 'dart' },
  puffer: { specId: 'puffer', isFish: true, fishId: 'puffer', name: '泡泡河豚', icon: '🐡', layer: 'mid', weight: 0.92, value: 28, radius: 0.072, speed: 0.2, move: 'puff' },
  // 深海重宝与鱼王层（y: 0.68 ~ 0.90）
  lantern: { specId: 'lantern', isFish: true, fishId: 'lantern', name: '灯笼鱼', icon: '🏮', layer: 'deep', weight: 1.85, value: 60, radius: 0.084, speed: 0.19, move: 'wave' },
  sakura: { specId: 'sakura', isFish: true, fishId: 'f_sakura', name: '樱花鲷', icon: '🌸', layer: 'deep', weight: 1.95, value: 66, radius: 0.086, speed: 0.21, move: 'cruise' },
  gold: { specId: 'gold', isFish: true, fishId: 'gold', name: '金鳞鱼', icon: '✨', layer: 'deep', weight: 2.25, value: 78, radius: 0.092, speed: 0.18, move: 'cruise' },
  moon: { specId: 'moon', isFish: true, fishId: 'moon', name: '月光鳐', icon: '🌙', layer: 'deep', weight: 2.65, value: 98, radius: 0.104, speed: 0.16, move: 'glide' },
  legendary: { specId: 'legendary', isFish: true, fishId: 'moon', king: true, name: '传说海湾鱼王', icon: '👑', layer: 'deep', weight: 3.2, value: 145, radius: 0.118, speed: 0.22, move: 'glide' },
  // 深海秘宝、星钻与水下趣味干扰物（非鱼实体：isFish: false, fishId: null）
  pearl_chest: { specId: 'pearl_chest', isFish: false, fishId: null, kind: 'chest', name: '珍珠秘宝箱', icon: '🧰', layer: 'deep', weight: 2.45, value: 88, radius: 0.088, speed: 0, move: 'static', cuttable: true },
  star_diamond: { specId: 'star_diamond', isFish: false, fishId: null, kind: 'diamond', name: '深海星钻', icon: '💎', layer: 'deep', weight: 0.45, value: 95, radius: 0.044, speed: 0, move: 'static' },
  jellyfish: { specId: 'jellyfish', isFish: false, fishId: null, kind: 'jellyfish', name: '水母', icon: '🪼', layer: 'mid', weight: 0.5, value: 0, radius: 0.068, speed: 0.16, move: 'pulse', bounceSec: 0.8 },
  old_boot: { specId: 'old_boot', isFish: false, fishId: null, kind: 'junk', name: '旧靴子', icon: '👢', layer: 'shallow', weight: 2.85, value: 3, radius: 0.072, speed: 0.03, move: 'drift', cuttable: true },
  coral_rock: { specId: 'coral_rock', isFish: false, fishId: null, kind: 'junk', name: '沉重礁石', icon: '🪨', layer: 'deep', weight: 3.45, value: 3, radius: 0.094, speed: 0, move: 'static', cuttable: true },
});

export const MINER_SPOTS = Object.freeze([
  { id: 'dock', name: '珊瑚浅滩', desc: '浅水鱼多，先从小银鱼练手', shallowBias: 1.25, deepBias: 0.9, bonusFish: ['silver', 'koi', 'puffer'] },
  { id: 'reed', name: '星渊海沟', desc: '瞄准深水的金鳞鱼和月光鳐', shallowBias: 0.85, deepBias: 1.35, bonusFish: ['gold', 'lantern', 'moon'] },
]);

export const MINER_PREP_TOOLS = Object.freeze([
  { id: 'float', name: '加宽金爪', desc: '抓取半径 +16%，更好瞄准', clawMult: 1.16, toolMult: 1.0 },
  { id: 'sinker', name: '疾速绞盘', desc: '收钩提速 22%，适合拉重物', clawMult: 1.0, toolMult: 1.22 },
]);

export const MINER_TACKLES = Object.freeze({
  scissors: { id: 'scissors', name: '爆竹剪线', icon: '🧨', cost: 14, desc: '抓中重靴/礁石一键炸断秒回钩；闲置炸散水草惊走水母' },
  reel_boost: { id: 'reel_boost', name: '大力卷线', icon: '⚡', cost: 20, reelMult: 1.48, desc: '绞盘马力全开，拉回速度永久提升 +48%' },
  clover: { id: 'clover', name: '幸运四叶草', icon: '🍀', cost: 22, desc: '秘宝箱必出高倍皇冠珍珠星钻，渔获品质跃迁一档' },
});

export const MINER_BOBBERS = Object.freeze({
  trap_bobber: { id: 'trap_bobber', name: '稳重抓钩', icon: '⚓', clawMult: 1.18, magnetRadius: 0, sonar: false, desc: '抓爪判定半径扩大 +18%' },
  sonar_bobber: { id: 'sonar_bobber', name: '声呐瞄准', icon: '📡', clawMult: 1.04, magnetRadius: 0, sonar: true, desc: '瞄准线实时探出目标名称与估值' },
  treasure_bobber: { id: 'treasure_bobber', name: '寻宝磁铁', icon: '🧲', clawMult: 1.06, magnetRadius: 0.165, sonar: false, desc: '拉回大鱼时顺带磁吸沿途星钻、秘宝与小银鱼' },
});

export const QUALITY_TIERS = Object.freeze({
  normal: { id: 'normal', label: '普通', badge: '', mult: 1.0 },
  silver: { id: 'silver', label: '银星', badge: '🥈银星', mult: 1.18 },
  gold: { id: 'gold', label: '金星', badge: '⭐金星', mult: 1.35 },
  iridium: { id: 'iridium', label: '铱星', badge: '🌟铱星', mult: 1.6 },
});

const QUALITY_ORDER = ['normal', 'silver', 'gold', 'iridium'];

// 跨过小镇日界，图鉴提示与收竿判定共用这两个端点。
export const ASTRAL_WINDOW = Object.freeze({ from: 0.72, to: 0.18 });
export const astralFishingActive = (clock) =>
  Number(clock) >= ASTRAL_WINDOW.from || Number(clock) <= ASTRAL_WINDOW.to;

export const ABERRATION_CATALOG = Object.freeze({
  koi: { id: 'nebula_koi', name: '星云幻锦', badge: '🌌星夜奇珍', dyeId: 'nebula_pink', dyeName: '星云粉染膏', bonusMult: 1.35 },
  puffer: { id: 'aurora_puffer', name: '极光星豚', badge: '🌌星夜奇珍', dyeId: 'aurora_mint', dyeName: '极光薄荷膏', bonusMult: 1.35 },
  lantern: { id: 'void_lantern', name: '星渊提灯', badge: '🌌星夜奇珍', dyeId: 'astral_gold', dyeName: '星辉金染膏', bonusMult: 1.4 },
  gold: { id: 'solar_scale', name: '曜金流鳞', badge: '🌌星夜奇珍', dyeId: 'astral_gold', dyeName: '星辉金染膏', bonusMult: 1.42 },
  moon: { id: 'astral_ray', name: '星穹月鳐', badge: '🌌星夜奇珍', dyeId: 'moon_violet', dyeName: '月影紫染膏', bonusMult: 1.5 },
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function makeRng(seed = 1) {
  let s = ((Number(seed) || 1) * 1664525 + 1013904223) >>> 0 || 2463534242;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s & 0x0fffffff) / 0x10000000;
  };
}

// 每波保留一个洄游位。节日期间只让图鉴标明的当期鱼进入，平日依钓位轮流加一条预告鱼。
function tideGuest(spotId, seasonKey, seed, wave) {
  const festivalFish = seasonKey && FISH.find(f => f.fest === seasonKey);
  if (festivalFish) return { spec: 'sakura', id: festivalFish.id };
  const { bonusFish } = MINER_SPOTS.find(spot => spot.id === spotId) || MINER_SPOTS[0];
  const id = bonusFish[(Math.abs(Math.trunc(seed)) + wave - 1) % bonusFish.length];
  return { spec: id, id };
}

export function spawnSpecTarget(specKey, overrides = {}) {
  const base = MINER_SPECIES[specKey] || MINER_SPECIES.silver;
  const fishId = specKey === 'sakura' && overrides.seasonalFishId ? overrides.seasonalFishId : base.fishId;
  const cat = fishId ? FISH_BY_ID[fishId] : null;
  return {
    uid: overrides.uid || `${specKey}_${Math.random().toString(36).slice(2, 7)}`,
    specId: base.specId, isFish: Boolean(base.isFish), fishId: fishId || null,
    kind: base.kind || (base.king ? 'legendary' : 'fish'), king: Boolean(overrides.king ?? base.king),
    name: overrides.name || (specKey === 'sakura' && cat ? cat.name : base.name),
    icon: cat?.fest ? { sakura: '🌸', summer: '🍉', harvest: '🎃', snow: '❄️' }[cat.fest] : base.icon, layer: base.layer,
    x: clamp(overrides.x ?? 0, MINER_BOUNDS.minX + 0.06, MINER_BOUNDS.maxX - 0.06),
    y: clamp(overrides.y ?? 0.5, MINER_BOUNDS.minY, MINER_BOUNDS.maxY),
    dir: overrides.dir || 1, speed: overrides.speed ?? base.speed, move: base.move, phase: overrides.phase ?? 0,
    weight: overrides.weight ?? base.weight, value: overrides.value ?? base.value, radius: overrides.radius ?? base.radius,
    cuttable: Boolean(base.cuttable), bounceSec: base.bounceSec || 0,
    inflated: Boolean(overrides.inflated), puffTimer: overrides.puffTimer ?? 1.8, dartBoost: 1,
    caught: false, fled: false, hooked: false, astralAura: Boolean(overrides.astralAura),
  };
}

// 主题只改变航线、速度和拉力，保留物种、数量、图鉴与每钩价值。
function arrangeTide(list, tide, wave) {
  const side = wave % 2 ? 1 : -1;
  if (tide === 'deep') {
    for (const t of list) {
      if (t.layer !== 'deep') continue;
      if (t.kind === 'junk') { t.x = 0; t.y = 0.7; continue; }
      t.weight *= 1.3;
      if (t.kind === 'chest') t.x = -0.58 * side;
      if (t.kind === 'diamond') t.x = 0.56 * side;
    }
  }
  if (tide === 'shallow') {
    let lane = 0;
    for (const t of list) {
      if (!t.isFish || t.layer !== 'shallow') continue;
      t.weight *= 0.7;
      t.speed *= 1.48;
      t.dir = lane % 2 ? -side : side;
      t.y = 0.18 + lane++ * 0.055;
    }
  }
}

export function buildTideTargets({ stage = 1, wave = 1, spotId = 'dock', seasonKey = '', seed = 1, tide, extraTreasure = 0, extraJelly = 0 } = {}) {
  const rand = makeRng(stage * 193 + wave * 977 + (spotId === 'reed' ? 61 : 17) + seed);
  const guest = tideGuest(spotId, seasonKey, seed, wave);
  const deepRich = spotId === 'reed' || stage >= 4;
  const list = [];
  let seq = 0;
  const put = (specKey, x, y, extra = {}) => {
    seq += 1;
    const target = spawnSpecTarget(specKey, {
      uid: `w${wave}_${seq}_${specKey}`, x, y, dir: rand() > 0.5 ? 1 : -1, phase: rand() * Math.PI * 2,
      astralAura: Boolean(ABERRATION_CATALOG[MINER_SPECIES[specKey]?.fishId]) && rand() < 0.45,
      ...extra,
    });
    list.push(target);
    return target;
  };

  put('silver', -0.62 + rand() * 0.25, 0.2 + rand() * 0.05);
  put('spot', 0.28 + rand() * 0.35, 0.24 + rand() * 0.05);
  put('whisker', -0.15 + rand() * 0.3, 0.31 + rand() * 0.05);
  if (!deepRich) put('silver', 0.52 - rand() * 0.2, 0.19 + rand() * 0.04);

  put('blue', -0.54 + rand() * 0.25, 0.43 + rand() * 0.05);
  put('koi', 0.18 + rand() * 0.36, 0.48 + rand() * 0.06);
  put('stripe', -0.24 + rand() * 0.34, 0.55 + rand() * 0.05);
  put('puffer', 0.04 + (rand() - 0.5) * 0.4, 0.46 + rand() * 0.06, { inflated: false, puffTimer: 2.1 });
  put('ribbon_f', -0.65 + rand() * 0.3, 0.58 + rand() * 0.05);

  put('gold', -0.44 + rand() * 0.28, 0.74 + rand() * 0.06);
  put('lantern', 0.32 + rand() * 0.3, 0.71 + rand() * 0.06);
  const guestLayer = MINER_SPECIES[guest.spec].layer;
  const guestDepth = { shallow: 0.13, mid: 0.59, deep: 0.78 }[guestLayer];
  const migrant = put(guest.spec, -0.12 + rand() * 0.28, guestDepth + rand() * 0.05, { seasonalFishId: guest.id });
  migrant.tideGuest = true;
  if (deepRich) put('moon', 0.22 + rand() * 0.32, 0.84 + rand() * 0.05);
  put('legendary', (rand() - 0.5) * 0.36, 0.88 + rand() * 0.04);
  put('pearl_chest', -0.32 + (rand() - 0.5) * 0.22, 0.85 + rand() * 0.05);
  put('star_diamond', 0.26 + (rand() - 0.5) * 0.28, 0.81 + rand() * 0.06);

  put('jellyfish', -0.36 + rand() * 0.22, 0.38 + rand() * 0.05);
  put('old_boot', 0.42 + (rand() - 0.5) * 0.2, 0.35 + rand() * 0.04);
  put('coral_rock', 0.02 + (rand() - 0.5) * 0.44, 0.86 + rand() * 0.05);
  // 追加目标放在最后，普通水域的随机序列与摆位保持原样。
  for (let i = 0; i < extraTreasure; i++) {
    const side = i % 2 ? -1 : 1;
    put('pearl_chest', side * (0.5 + rand() * 0.16), 0.8 + rand() * 0.06);
    put('star_diamond', -side * (0.56 + rand() * 0.14), 0.68 + rand() * 0.08);
  }
  for (let i = 0; i < extraJelly; i++) put('jellyfish', (i % 2 ? -1 : 1) * (0.2 + rand() * 0.45), 0.36 + (i % 3) * 0.12 + rand() * 0.05);
  if (tide) arrangeTide(list, tide, wave);
  return list;
}

export function createCrabPot() { return { casts: 0, needed: 3, ready: false, rewardCoins: 28, harvestedCount: 0 }; }

export function advanceCrabPot(pot) {
  if (!pot) return null;
  if (!pot.ready) { pot.casts = Math.min(pot.needed, pot.casts + 1); pot.ready = pot.casts >= pot.needed; }
  return pot;
}

export function harvestCrabPot(pot) {
  if (!pot || !pot.ready) return { ok: false, coins: 0 };
  pot.casts = 0; pot.ready = false; pot.harvestedCount += 1;
  return { ok: true, coins: pot.rewardCoins };
}

export function createMinerState(opts = {}) {
  const stage = Math.max(1, Number(opts.stage) || 1), spotId = opts.spotId || 'dock', seasonKey = opts.seasonKey || '';
  const tide = ['deep', 'shallow'].includes(opts.tide) ? opts.tide : null;
  return {
    stage, spotId, seasonKey, seed: opts.seed || 1, ...(tide && { tide }), wave: 1, state: 'swing',
    originX: 0, originY: 0, boatVx: 0, rowDir: 0, rowLastDir: 1, rowStroke: 0, rowEnergy: 0, rowSplashSeq: 0,
    angle: 0, swingDir: 1, length: 0,
    haulStartLen: 0, haulElapsedMs: 0, minProgress: 1, stunLeft: 0, retractBoost: 1, idleSwingSec: 0, quickCast: false,
    grabbed: null, magnetLoot: [], sideChestTriggered: false, sideChestMode: 'none',
    tempo: Number(opts.tempo) > 0 ? Number(opts.tempo) : 1, extraTreasure: Math.max(0, opts.extraTreasure | 0), extraJelly: 0,
    targets: buildTideTargets({ stage, wave: 1, spotId, seasonKey, seed: opts.seed || 1, tide, extraTreasure: Math.max(0, opts.extraTreasure | 0) }),
    seaweeds: [{ id: 'kelp_l', x: -0.34, y: 0.52, radius: 0.075, cleared: false }, { id: 'kelp_r', x: 0.36, y: 0.56, radius: 0.075, cleared: false }],
    crabPot: createCrabPot(),
  };
}

export function clawTipPosition(miner) {
  const rad = ((miner.angle || 0) * Math.PI) / 180;
  return { x: miner.originX + Math.sin(rad) * miner.length, y: miner.originY + Math.cos(rad) * miner.length, rad };
}

export function effectiveTargetRadius(target) {
  return !target ? 0.05 : (target.specId === 'puffer' && target.inflated ? target.radius * 1.45 : target.radius);
}

export function effectiveTargetWeight(target, sideChestMode = 'none') {
  if (!target) return 1;
  let w = (target.weight || 1) * (target.specId === 'puffer' && target.inflated ? 2.0 : 1);
  if (sideChestMode === 'try') w += 0.65;
  else if (sideChestMode === 'skip') w *= 0.86;
  return Math.max(0.35, w);
}

export function effectiveClawRadius(gear = {}) {
  const barH = Number.isFinite(gear.barH) ? gear.barH : 0.4;
  // baseBarH 是店铺等级给的底子；套装和强化在它之上按百分比放大，写多少就生效多少。
  const base = Number.isFinite(gear.baseBarH) ? gear.baseBarH : barH;
  const barScale = (1 + Math.max(0, base - 0.38) * 1.35) * (barH / base);
  const bobber = MINER_BOBBERS[gear.bobber] || MINER_BOBBERS.trap_bobber;
  const prepClaw = Number.isFinite(gear.prepClawMult) ? gear.prepClawMult : 1;
  return MINER_BOUNDS.baseClawRadius * barScale * bobber.clawMult * prepClaw;
}

export function computeHaulSpeed(target, gear = {}, sideChestMode = 'none', snagged = false) {
  const weight = effectiveTargetWeight(target, sideChestMode);
  const barH = Number.isFinite(gear.barH) ? gear.barH : 0.4;
  const base = Number.isFinite(gear.baseBarH) ? gear.baseBarH : barH;
  const toolMult = (Number(gear.toolMult) || 1) * (1 + Math.max(0, base - 0.38) * 0.65) * (barH / base);
  const reelBoost = (Number(gear.reelBoost) || 1) * (gear.momoTurbo > 0 ? 2.0 : 1) * (gear.coopBoost > 0 ? 1.35 : 1);
  return (MINER_BOUNDS.baseHaulSpeed * toolMult * reelBoost * (snagged ? 0.78 : 1)) / weight;
}

const CAST_START = 0.05;
export function probeAimTarget(miner, gear = {}) {
  const rad = ((miner.angle || 0) * Math.PI) / 180;
  const sx = Math.sin(rad), sy = Math.cos(rad);
  const clawR = effectiveClawRadius(gear);
  const dt = 1 / 60;
  const step = MINER_BOUNDS.baseShootSpeed * (gear.shootMult || 1) * dt;
  const edge = sx ? ((sx > 0 ? 0.92 : -0.92) - miner.originX) / sx : Infinity;
  const limit = Math.min(edge, (MINER_BOUNDS.seabedY - miner.originY) / sy, MINER_BOUNDS.maxLen);
  let steps = Math.min(90, Math.ceil((limit - CAST_START) / step));
  let target = null, distance = null;
  // 预演一次钩爪下潜。鱼在途中会转向、冲刺或鼓起；只移动副本，不消费游戏时间。
  for (const item of miner.targets) {
    if (item.caught || item.fled || item.hooked) continue;
    const t = { ...item };
    for (let frame = 1; frame <= steps; frame++) {
      moveTarget(t, dt, miner.tempo);
      const d = CAST_START + frame * step;
      const dx = miner.originX + d * sx - t.x, dy = miner.originY + d * sy - t.y;
      if (dx * dx + dy * dy > (clawR + effectiveTargetRadius(t)) ** 2) continue;
      target = item;
      distance = d;
      steps = frame - 1;
      break;
    }
  }
  return { hit: !!target, target, distance };
}

export function angleFromStagePoint(miner, normX, normY) {
  const deg = (Math.atan2(normX - miner.originX, Math.max(0.16, normY - miner.originY)) * 180) / Math.PI;
  return clamp(deg, MINER_BOUNDS.minAngle, MINER_BOUNDS.maxAngle);
}

export function launchMinerHook(miner, angleDeg) {
  if (!miner || miner.state !== 'swing') return false;
  if (Number.isFinite(angleDeg)) miner.angle = clamp(angleDeg, MINER_BOUNDS.minAngle, MINER_BOUNDS.maxAngle);
  miner.quickCast = miner.idleSwingSec <= 0.85;
  miner.state = 'shoot';
  miner.length = CAST_START;
  miner.grabbed = null;
  miner.magnetLoot = [];
  miner.haulElapsedMs = 0;
  miner.minProgress = 1;
  miner.retractBoost = 1;
  miner.sideChestTriggered = false;
  miner.sideChestMode = 'none';
  return true;
}

// tempo 只改游动快慢，不改冲刺、鼓气的节拍；预演和真实水域必须用同一个值。
function moveTarget(t, dt, tempo = 1) {
  t.phase += dt * 2.4;
  if (t.move === 'puff') {
    t.puffTimer -= dt;
    if (t.puffTimer <= 0) {
      t.inflated = !t.inflated;
      t.puffTimer = t.inflated ? 2.4 : 2.8;
    }
  }
  if (t.speed <= 0) return;
  const mult = t.move === 'dart'
    ? (Math.sin(t.phase * 1.4) > 0.55 ? 2.05 : 0.78)
    : (t.move === 'pulse' ? 0.65 + Math.abs(Math.sin(t.phase)) * 0.7 : 1);
  t.x += t.dir * t.speed * mult * tempo * dt;
  if (t.move === 'wave' || t.move === 'pulse') {
    t.y = clamp(t.y + Math.sin(t.phase * 1.3) * 0.035 * dt, MINER_BOUNDS.minY, MINER_BOUNDS.maxY);
  }
  const margin = effectiveTargetRadius(t) + 0.03;
  if (t.x > MINER_BOUNDS.maxX - margin) { t.x = MINER_BOUNDS.maxX - margin; t.dir = -1; }
  if (t.x < MINER_BOUNDS.minX + margin) { t.x = MINER_BOUNDS.minX + margin; t.dir = 1; }
}

function stepUnderwaterEcology(miner, dt) {
  for (const t of miner.targets) {
    if (!t.caught && !t.fled && !t.hooked) moveTarget(t, dt, miner.tempo);
  }
}

export function refillTideIfNeeded(miner, force = false) {
  const valuableLeft = miner.targets.filter((t) => !t.caught && !t.fled && t.value >= 14).length;
  if (!force && valuableLeft > 3) return false;
  miner.wave += 1;
  const fresh = buildTideTargets({
    stage: miner.stage, wave: miner.wave, spotId: miner.spotId, seasonKey: miner.seasonKey, seed: miner.seed, tide: miner.tide,
    extraTreasure: miner.extraTreasure, extraJelly: miner.extraJelly,
  });
  miner.targets = miner.targets.filter((t) => t.hooked).concat(fresh);
  return true;
}

export function useDynamiteCut(miner) {
  if (!miner) return { ok: false, mode: 'none' };
  if (miner.state === 'haul' && miner.grabbed && miner.grabbed.cuttable) {
    const dropped = miner.grabbed;
    dropped.hooked = false;
    dropped.caught = true;
    dropped.blasted = true;
    miner.grabbed = null;
    miner.magnetLoot = [];
    miner.state = 'retract';
    miner.retractBoost = 2.5;
    refillTideIfNeeded(miner, false);
    return { ok: true, mode: 'cut_haul', dropped };
  }
  if (miner.state === 'swing') {
    let cleared = 0;
    for (const sw of miner.seaweeds) if (!sw.cleared) { sw.cleared = true; cleared += 1; }
    for (const t of miner.targets) if (!t.caught && !t.fled && t.kind === 'jellyfish') { t.fled = true; cleared += 1; }
    return { ok: true, mode: 'clear_water', cleared };
  }
  return { ok: false, mode: 'none' };
}

export function gatherHighValueFishToCenter(miner, spread = false) {
  const ox = Number(miner.originX) || 0;
  const school = miner.targets.filter(t => !t.caught && !t.fled && !t.hooked && t.isFish && t.value >= 38);
  if (spread) {
    // 按水层把大鱼聚到船下再向两侧散开，避免宝箱与鱼群重叠成一个无法分辨的目标。
    for (const layer of ['shallow', 'mid', 'deep']) {
      const lane = school.filter(t => t.layer === layer).sort((a, b) => a.x - b.x);
      if (!lane.length) continue;
      // 不同深度可以错开排布，同一高度则为两条鱼的轮廓留出间距。
      const offsets = [0];
      for (let i = 1; i < lane.length; i++) {
        const a = lane[i-1], b = lane[i];
        const gap = a.radius + b.radius + .014;
        const dx = Math.sqrt(Math.max(.14 ** 2, gap ** 2 - (a.y - b.y) ** 2));
        offsets.push(offsets[i-1] + dx);
      }
      const width = offsets[lane.length - 1];
      const half = Math.min(.74, width/2);
      const center = clamp(ox, -0.74 + half, 0.74 - half);
      lane.forEach((t, i) => {
        t.x = center - half + offsets[i] * (width ? 2*half/width : 1);
        t.dir = t.x >= center ? 1 : -1;
      });
    }
    return school.length;
  }
  for (const t of school) {
    t.x = clamp(ox + (t.x - ox) * 0.32, -0.78, 0.78);
    t.dir = t.x >= ox ? -1 : 1;
  }
  return school.length;
}

function pickAutoRowInput(miner) {
  let best = null, bestScore = -1;
  for (const t of miner.targets) {
    if (t.caught || t.fled || t.hooked || t.value < 32) continue;
    const bonus = t.kind === 'diamond' || t.kind === 'chest' ? 35 : (t.king ? 45 : 0);
    const score = t.value + bonus - Math.abs(t.x - miner.originX) * 18;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  if (!best) return 0;
  const targetX = clamp(best.x, -MINER_BOUNDS.maxBoatX, MINER_BOUNDS.maxBoatX);
  const diff = targetX - miner.originX;
  return Math.abs(diff) > 0.11 ? (diff > 0 ? 0.78 : -0.78) : 0;
}

function stepBoatRowing(miner, stepDt, gear) {
  if (miner.state !== 'swing') {
    miner.boatVx = 0;
    miner.rowDir = 0;
    miner.rowEnergy = Math.max(0, (miner.rowEnergy || 0) - stepDt * 4.5);
    return;
  }
  const manual = clamp(Number(gear.rowInput) || 0, -1, 1);
  const active = Math.abs(manual) > 0.05 ? manual : (gear.autoRow ? pickAutoRowInput(miner) : 0);
  if (Math.abs(active) > 0.05) {
    const dir = active > 0 ? 1 : -1;
    if ((miner.rowEnergy || 0) < 0.12 || miner.rowDir !== dir) {
      miner.rowStroke = 0.2;
      miner.rowSplashSeq = (miner.rowSplashSeq || 0) + 1;
    }
    const prevSin = Math.sin(miner.rowStroke || 0);
    miner.rowDir = dir;
    miner.rowLastDir = dir;
    miner.rowEnergy = Math.min(1, (miner.rowEnergy || 0) + stepDt * 7.2);
    miner.rowStroke = ((miner.rowStroke || 0) + stepDt * 6.8) % (Math.PI * 2);
    const curSin = Math.sin(miner.rowStroke);
    if (prevSin <= 0.08 && curSin > 0.08) miner.rowSplashSeq = (miner.rowSplashSeq || 0) + 1;
    const drive = 0.56 + 0.78 * Math.max(0, curSin);
    miner.boatVx = clamp(
      (miner.boatVx || 0) + dir * 2.85 * drive * Math.abs(active) * stepDt,
      -MINER_BOUNDS.boatMaxSpeed,
      MINER_BOUNDS.boatMaxSpeed,
    );
  } else {
    miner.rowDir = 0;
    miner.rowEnergy = Math.max(0, (miner.rowEnergy || 0) - stepDt * 4.2);
    if (miner.rowEnergy > 0.01) {
      miner.rowStroke = ((miner.rowStroke || 0) + stepDt * 4.6) % (Math.PI * 2);
    }
  }
  miner.boatVx = (miner.boatVx || 0) * Math.exp(-3.3 * stepDt);
  if (Math.abs(miner.boatVx) < 0.001 && Math.abs(active) <= 0.05) miner.boatVx = 0;
  if (miner.boatVx !== 0) {
    const nextX = clamp(miner.originX + miner.boatVx * stepDt, -MINER_BOUNDS.maxBoatX, MINER_BOUNDS.maxBoatX);
    if (Math.abs(nextX) >= MINER_BOUNDS.maxBoatX - 1e-4 && Math.sign(miner.boatVx) === Math.sign(nextX)) {
      miner.boatVx = 0;
    }
    miner.originX = nextX;
  }
}

export function stepMiner(miner, dt, gear = {}) {
  const stepDt = clamp(Number(dt) || 0, 0, 0.1);
  const events = [];
  if (stepDt <= 0) return events;

  stepUnderwaterEcology(miner, stepDt);
  stepBoatRowing(miner, stepDt, gear);

  if (miner.state === 'swing') {
    miner.idleSwingSec += stepDt;
    const edgeSlow = 0.7 + 0.3 * Math.cos((miner.angle / MINER_BOUNDS.maxAngle) * 1.15);
    miner.angle += miner.swingDir * MINER_BOUNDS.baseSwingDeg * edgeSlow * (gear.swingMult || 1) * stepDt;
    if (miner.angle >= MINER_BOUNDS.maxAngle) { miner.angle = MINER_BOUNDS.maxAngle; miner.swingDir = -1; }
    if (miner.angle <= MINER_BOUNDS.minAngle) { miner.angle = MINER_BOUNDS.minAngle; miner.swingDir = 1; }
    return events;
  }

  if (miner.state === 'shoot') {
    miner.length += MINER_BOUNDS.baseShootSpeed * (gear.shootMult || 1) * stepDt;
    const tip = clawTipPosition(miner);
    const clawR = effectiveClawRadius(gear);
    for (const t of miner.targets) {
      if (t.caught || t.fled) continue;
      if (Math.hypot(tip.x - t.x, tip.y - t.y) > clawR + effectiveTargetRadius(t)) continue;
      if (t.kind === 'jellyfish') {
        t.fled = true;
        miner.state = 'retract';
        miner.stunLeft = t.bounceSec || 0.8;
        miner.retractBoost = 0.85;
        events.push({ type: 'jelly_bounce', target: t, stunSec: miner.stunLeft });
        return events;
      }
      t.hooked = true;
      miner.grabbed = t;
      miner.state = 'haul';
      miner.haulStartLen = Math.max(0.08, miner.length);
      miner.haulElapsedMs = 0;
      miner.minProgress = 1;
      events.push({ type: 'hooked', target: t });
      return events;
    }
    if (Math.abs(tip.x) >= 0.92 || tip.y >= MINER_BOUNDS.seabedY || miner.length >= MINER_BOUNDS.maxLen) {
      miner.state = 'retract';
      miner.retractBoost = 1;
      events.push({ type: 'missed' });
    }
    return events;
  }

  if (miner.state === 'retract') {
    if (miner.stunLeft > 0) {
      miner.stunLeft = Math.max(0, miner.stunLeft - stepDt);
      miner.length = Math.max(0.04, miner.length - MINER_BOUNDS.baseRetractSpeed * 0.35 * stepDt);
      return events;
    }
    miner.length -= MINER_BOUNDS.baseRetractSpeed * (gear.toolMult || 1) * (miner.retractBoost || 1) * stepDt;
    if (miner.length <= 0.03) {
      miner.length = 0;
      miner.state = 'swing';
      miner.idleSwingSec = 0;
      miner.retractBoost = 1;
      advanceCrabPot(miner.crabPot);
      events.push({ type: 'returned_empty', refilled: refillTideIfNeeded(miner, false) });
    }
    return events;
  }

  if (miner.state === 'haul') {
    const grabbed = miner.grabbed;
    if (!grabbed) { miner.state = 'retract'; return events; }
    miner.haulElapsedMs += stepDt * 1000;
    const tip = clawTipPosition(miner);
    const snagged = miner.seaweeds.some((sw) => !sw.cleared && Math.hypot(tip.x - sw.x, tip.y - sw.y) <= sw.radius);
    if (snagged) miner.minProgress = Math.min(miner.minProgress, 0.78);
    if (effectiveTargetWeight(grabbed, miner.sideChestMode) >= 2.2) miner.minProgress = Math.min(miner.minProgress, 0.9);

    const bobber = MINER_BOBBERS[gear.bobber] || MINER_BOBBERS.trap_bobber;
    if (bobber.magnetRadius > 0 && grabbed.isFish && grabbed.weight >= 1.1 && miner.magnetLoot.length < 2) {
      for (const other of miner.targets) {
        if (other === grabbed || other.caught || other.fled || other.hooked) continue;
        const canAttract = other.kind === 'diamond' || other.kind === 'chest' || other.specId === 'silver' || other.specId === 'spot';
        if (canAttract && Math.hypot(tip.x - other.x, tip.y - other.y) <= bobber.magnetRadius) {
          other.caught = true;
          miner.magnetLoot.push(other);
          events.push({ type: 'magnet_loot', item: other });
          if (miner.magnetLoot.length >= 2) break;
        }
      }
    }

    if (gear.observationActive && grabbed.isFish && !miner.sideChestTriggered && miner.length < miner.haulStartLen * 0.82) {
      miner.sideChestTriggered = true;
      events.push({ type: 'side_chest_seen', target: grabbed });
    }

    miner.length -= computeHaulSpeed(grabbed, gear, miner.sideChestMode, snagged) * stepDt;
    const nextTip = clawTipPosition(miner);
    grabbed.x = nextTip.x;
    grabbed.y = nextTip.y;

    if (miner.length <= 0.035) {
      miner.length = 0;
      miner.state = 'swing';
      miner.idleSwingSec = 0;
      grabbed.hooked = false;
      grabbed.caught = true;
      const loot = miner.magnetLoot.slice();
      const reelMs = Math.max(1, Math.round(miner.haulElapsedMs));
      const minProg = Number(clamp(miner.minProgress, 0, 1).toFixed(2));
      const sideMode = miner.sideChestMode;
      const quickHook = Boolean(miner.quickCast);
      miner.grabbed = null;
      miner.magnetLoot = [];
      miner.sideChestTriggered = false;
      miner.sideChestMode = 'none';
      advanceCrabPot(miner.crabPot);
      events.push({
        type: 'hauled', target: grabbed, magnetLoot: loot, reelMs, minProgress: minProg,
        quickHook, sideChestMode: sideMode, refilled: refillTideIfNeeded(miner, false),
      });
    }
  }
  return events;
}

export function evalMinerQuality({ perfectHaul = false, cloverActive = false, king = false, value = 20 } = {}) {
  let idx = 0;
  if (perfectHaul && value >= 36) idx = 2;
  else if (perfectHaul || value >= 55) idx = 1;
  if (king) idx = Math.max(idx, 2);
  if (cloverActive) idx = Math.min(QUALITY_ORDER.length - 1, idx + 1);
  return QUALITY_TIERS[QUALITY_ORDER[idx]];
}

export function rollMinerAberration(target, astralActive = false) {
  if (!target?.isFish || !target.fishId) return null;
  const entry = ABERRATION_CATALOG[target.fishId];
  if (!entry || (!astralActive && !target.astralAura && !target.king)) return null;
  return entry;
}
