// 农田生产看板、当季目标、栽培手记、农夫市集黑板 3D 造型与田块详情交互提示子模块
// 显式接收 Farm 实例与农时状态计算器，保持与 farm.js 单向 0 循环依赖。
import { THREE, box, cbox, group, mat, glow } from '../core/kit.js';
import { CROP, CROPS, FRUIT, FRUITS, DECO, YARDS } from '../data.js';
import { HOME_LOT } from '../shared/world.js';
import { RECIPES, RECIPE, PANTRY, recipeCost, dishPrice } from '../shared/homestead.js';
import { currentHotCrop, FARM_MARKET_PERIOD_MS } from '../shared/farming.js';
import { S, bus, save, cropSellPrice } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fertilizerCount } from '../shared/save-compat.js';

const keyOf = (e) => e.gx + ',' + e.gz;
const isBig = (rec) => rec.e.id === 'bigplot';

// —— 农场三部曲切片（对比报告第 14 组）：只写本机偏好/手记，不新增存档字段。 ——
const FARM_JOURNAL_KEY = 'nikki-farm-journal-v1';
const SEASON_GOAL_KEY = 'nikki-farm-season-goal-v1';
const PRIORITY_KEY = 'nikki-farm-priority-v1';
const SEASON_NAMES = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

const readPref = (key, fallback) => {
  try { const raw = globalThis.localStorage?.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
};
const writePref = (key, value) => {
  try { globalThis.localStorage?.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};
const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');

export const farmClock = (ms) => {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

// 成熟倒计时现在以分钟/小时计：秒级只保留在 1 分钟内，避免「1800 秒」这种读不出来的文案。
export const farmDuration = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s} 秒`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} 分钟`;
  const h = Math.round((m / 60) * 10) / 10;
  return `${h % 1 === 0 ? h.toFixed(0) : h.toFixed(1)} 小时`;
};

// 每帧都会刷新田边提示，只缓存固定配方，仓库与回收价始终取当前值。
const standardDemand = new Map();
export function cropDemandFor(cropId, recipes = RECIPES) {
  if (!cropId) return [];
  if (recipes === RECIPES && standardDemand.has(cropId)) return standardDemand.get(cropId);
  const demand = recipes
    .map((recipe) => {
      const amount = (recipe.cost || []).filter(([id]) => id === cropId).reduce((sum, [, n]) => sum + n, 0);
      return amount ? { id: recipe.id, name: recipe.name, category: recipe.category, amount } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  if (recipes === RECIPES && Object.hasOwn(CROP, cropId)) standardDemand.set(cropId, Object.freeze(demand.map(Object.freeze)));
  return demand;
}

// 当季培育目标：本季作物里料理需求最高的一种；同需求时挑生长更慢、更值得守候的。
export function seasonCropFor(season, crops = CROPS, recipes = RECIPES) {
  const pool = crops.filter((c) => c.season === season && !c.giant);
  const score = (c) => cropDemandFor(c.id, recipes).reduce((sum, item) => sum + item.amount, 0) * 100 + (c.grow || 0) / 100;
  return pool.slice().sort((a, b) => score(b) - score(a))[0] || null;
}

// 范围收益：蜂箱/稻草人/喷水器/当季/重点田叠成可读的地脉评星与真实概率。
// 位置规划因此有可比较的收益，而不只是“放旁边就行”。
export function auraRewards(aura = {}, inSeason = false, priority = false) {
  const beehive = !!aura.beehive, scarecrow = !!aura.scarecrow, sprinkler = !!aura.sprinkler;
  const stars = 1 + (beehive ? 1 : 0) + (scarecrow ? 1 : 0) + (inSeason ? 1 : 0) + (priority && beehive && scarecrow ? 1 : 0);
  const growMul = (inSeason ? 0.85 : 1) * (beehive ? 0.9 : 1) * (priority ? 0.9 : 1);
  const giantChance = Math.min(0.018, 0.005 + (scarecrow ? 0.007 : 0) + (beehive ? 0.002 : 0) + (inSeason ? 0.002 : 0) + (priority ? 0.001 : 0));
  const shinyChance = Math.min(0.2, 0.06 + (scarecrow ? 0.08 : 0) + (beehive ? 0.02 : 0) + (priority ? 0.01 : 0));
  const bits = [];
  if (beehive) bits.push('蜂箱 -10% 生长');
  if (scarecrow) bits.push('稻草人 巨物 1.2% · 闪耀 14%');
  if (sprinkler) bits.push('喷水器 自动浇水');
  if (inSeason) bits.push('当季 -15% 生长');
  if (priority) bits.push('重点田 手动浇水再快 10%');
  return { beehive, scarecrow, sprinkler, stars, growMul, giantChance, shinyChance, label: bits.join(' · ') || '普通田块' };
}

// 巨大作物的可追踪培育线索：越接近成熟，线索越具体；普通田块也有“值得守候”的提示。
export function giantClue(p, aura = {}, inSeason = false, priority = false) {
  if (!p || p.tree) return null;
  const reward = auraRewards(aura, inSeason, priority);
  const remain = Math.max(0, (p.t0 + p.dur - Date.now()) / 1000);
  const ratio = p.dur > 0 ? Math.max(0, Math.min(1, 1 - remain / (p.dur / 1000))) : 1;
  if (p.giant) {
    if (ratio < 0.35) return { kind: 'giant', text: '🌱 地脉线索：这株的藤蔓比同伴粗一圈，土里偶尔透出金光。', level: 1 };
    if (ratio < 0.8) return { kind: 'giant', text: '🌿 地脉线索：叶片边缘浮起细碎金点，它正把整块田的养分攒进体内。', level: 2 };
    return { kind: 'giant', text: '✨ 地脉线索：金色光晕已经藏不住了——这株一定会长成巨大作物！', level: 3 };
  }
  if (reward.stars >= 4) return { kind: 'hint', text: '✨ 地脉在发亮：蜂箱与稻草人都在照看这块田，值得守着看它成熟。', level: 1 };
  return null;
}

// ——— 第 14 组第 7 项：三段生产结构（初耕 → 轮作 → 育种）———
// 每段的门槛与建议都由田数/果树/巨物决定，不再用“再多种几块”当唯一目标。
export const FARM_STAGES = Object.freeze([
  { stage: 1, name: '初耕', title: '先把一块田种熟', plots: 1, trees: 0, giants: 0,
    need: '1 块田', advice: '这一段的重点不是数量：先记住一块田从播种、浇水到收获的完整节奏。' },
  { stage: 2, name: '轮作', title: '同时照顾几块田', plots: 4, trees: 1, giants: 0,
    need: '4 块田 + 1 棵果树', advice: '轮作段开始比较“种什么更值”：当季作物、料理需求、地脉范围要一起看。' },
  { stage: 3, name: '育种', title: '把地脉攒成巨大作物', plots: 8, trees: 2, giants: 1,
    need: '8 块田 + 2 棵果树 + 1 个巨大作物', advice: '育种段的目标从产量转向概率：蜂箱、稻草人、重点田一起把巨物概率推上去。' },
]);

export function farmStageFor(counts = {}) {
  const plots = Math.max(0, Math.floor(Number(counts.plots) || 0));
  const trees = Math.max(0, Math.floor(Number(counts.trees) || 0));
  const giants = Math.max(0, Math.floor(Number(counts.giants) || 0));
  let current = FARM_STAGES[0];
  for (const stage of FARM_STAGES) if (plots >= stage.plots && trees >= stage.trees && giants >= stage.giants) current = stage;
  const next = FARM_STAGES.find((stage) => stage.stage === current.stage + 1) || null;
  const missing = next ? {
    plots: Math.max(0, next.plots - plots), trees: Math.max(0, next.trees - trees), giants: Math.max(0, next.giants - giants),
  } : null;
  return {
    stage: current.stage, name: current.name, title: current.title, advice: current.advice,
    counts: { plots, trees, giants }, next, missing, max: !next,
    line: `第 ${current.stage} 段 · ${current.name}：${current.title}`,
    nextText: next ? `下一段 ${next.name} 需要 ${next.need}` : '三段生产结构已全部走完',
  };
}

// 扣除其他配料的基础售价后，剩余部分按该作物实际用量均摊。这个对比不计熟练度和优选加成。
function mealValue(cropId, demand) {
  let best = 0;
  for (const row of demand) {
    if (!RECIPE[row.id]) continue;
    const other = RECIPE[row.id].cost.reduce((total, [id, n]) =>
      id === cropId ? total : total + n * (PANTRY[id]?.sell ?? CROP[id]?.sell ?? 0), 0);
    best = Math.max(best, Math.floor((dishPrice(row.id) - other) / row.amount));
  }
  return best;
}

const mealValues = new Map();
export function marketChoice(cropId, crops = CROPS, recipes = RECIPES, now = Date.now()) {
  const standard = crops === CROPS && recipes === RECIPES;
  const crop = standard ? CROP[cropId] : crops.find(item => item.id === cropId);
  if (typeof cropId !== 'string' || crop?.id !== cropId) return null;
  const demand = cropDemandFor(cropId, recipes);
  const baseSell = Math.max(0, Math.floor(Number(crop.sell) || 0));
  const sell = standard ? cropSellPrice(cropId, false) : baseSell;
  const highPrice = currentHotCrop(now, crops) === cropId;
  const hotSell = !highPrice ? sell : standard ? cropSellPrice(cropId, true) : Math.round(sell * 1.5);
  const hotBonus = hotSell - sell;
  if (standard && !mealValues.has(cropId)) mealValues.set(cropId, mealValue(cropId, demand));
  const keep = standard ? mealValues.get(cropId) : mealValue(cropId, demand);
  const prep = standard && S.homestead?.prep;
  const reserve = prep ? recipeCost(prep.recipe, prep.variant).find(([id]) => id === cropId)?.[1] || 0 : 0;
  const badge = highPrice ? '限时回收 ×1.5' : reserve ? '备餐中' : demand.length ? '料理食材' : '常规回收';
  const stock = standard ? Math.max(0, S.crops?.[cropId] || 0) : 0;
  const verdict = keep > sell ? '留作料理更值' : '直接卖原料更省事';
  const samples = demand.slice(0, 2).map(row => `${row.name}×${row.amount}`).join('、');
  const demandLine = demand.length ? `${demand.length} 道料理可用（${samples}）` : '暂无料理需要';
  const note = reserve ? `${RECIPE[prep.recipe].name}备餐留 ${reserve} 份` : '';
  const detail = [note, highPrice ? badge : '', hotSell !== baseSell ? `基础价 ${baseSell}` : '', demandLine].filter(Boolean).join(' · ');
  const readableHighlight = `${crop.name}回收 ${hotSell} 噗灵 · ${detail}`;
  return { id: crop.id, name: crop.name, baseSell, sell, keep, recipes: demand, reserve, stock,
    verdict, detail, highPrice, hotSell, hotBonus, badge, highlightColor: highPrice ? '#a95318' : '#326b54', readableHighlight };
}

// 兼容旧看板接口，限时高价每五分钟只有一种，时间和倍率与回收小铺同源。
export function dailyHighPriceCrops(now = Date.now(), _season = null, crops = CROPS, recipes = RECIPES) {
  const id = currentHotCrop(now, crops);
  if (!id) return [];
  const item = marketChoice(id, crops, recipes, now);
  if (!item?.hotSell) return [];
  return [{ ...item, bonusCoins: item.hotBonus, rate: 1.5, isTopStar: true,
    until: now + FARM_MARKET_PERIOD_MS - now % FARM_MARKET_PERIOD_MS,
    demandCount: item.recipes.length, keepVal: item.keep, readableLine: item.readableHighlight }];
}
export function productionBoard(rows = [], goal = null) {
  const list = Array.isArray(rows) ? rows : [];
  const empty = list.filter((row) => row.kind === 'empty').length;
  const ripe = list.filter((row) => row.kind !== 'empty' && row.ripe).length;
  const thirsty = list.filter((row) => row.thirsty).length;
  const growing = list.filter((row) => row.kind !== 'empty' && !row.ripe).length;
  const waiting = list.filter((row) => Number(row.remain) > 0).sort((a, b) => a.remain - b.remain)[0] || null;
  const nextClock = waiting ? farmClock(Date.now() + waiting.remain * 1000) : '';
  const parts = [];
  if (ripe) parts.push(`可收 ${ripe} 块`);
  if (thirsty) parts.push(`缺水 ${thirsty} 块`);
  if (growing) parts.push(`生长中 ${growing} 块`);
  if (empty) parts.push(`空田 ${empty} 块`);
  if (!parts.length) parts.push('田里还没有作物');
  const hotCrops = dailyHighPriceCrops(Date.now(), goal?.season || null);
  const hotBanner = hotCrops.length
    ? `${hotCrops[0].name} · 限时回收 ${hotCrops[0].hotSell} 噗灵 · ${farmClock(hotCrops[0].until)} 换价`
    : '市集平价收购中';
  return {
    total: list.length, empty, ripe, thirsty, growing,
    nextRemain: waiting ? Math.max(0, Math.floor(waiting.remain)) : 0,
    nextName: waiting ? (waiting.name || '') : '',
    nextClock,
    goal: goal ? { name: goal.name, progress: goal.progress, target: goal.target, done: !!goal.done } : null,
    line: parts.join(' · '),
    nextText: waiting ? `${waiting.seedling ? '长成小树' : '最近成熟'}：${waiting.name || '作物'} ${nextClock}` : '暂时没有在长的作物',
    hotCrops,
    hotBanner,
  };
}

// ——— 第 14 组第 10 项：栽培手记（巨物 / 丰收 / 当季目标 → 可回看的作品）———
export function growJournalSummary(journal = []) {
  const list = (Array.isArray(journal) ? journal : []).slice(0, 12);
  const harvests = list.filter((entry) => entry.kind === 'harvest');
  const giants = list.filter((entry) => entry.kind === 'giant');
  const goals = list.filter((entry) => entry.kind === 'seasonGoal');
  const total = harvests.reduce((sum, entry) => sum + Math.max(1, Math.floor(Number(entry.amount) || 1)), 0);
  const best = harvests.reduce((max, entry) => Math.max(max, Math.floor(Number(entry.amount) || 1)), 0);
  const shiny = harvests.filter((entry) => entry.shiny).length;
  return {
    entries: list.length, harvests: harvests.length, total, best, shiny,
    giants: giants.length, goals: goals.length, recent: list.slice(0, 3), empty: list.length === 0,
    line: list.length ? `手记 ${list.length} 条 · 丰收 ${harvests.length} 次（共 ${total} 份）· 巨物 ${giants.length} 个 · 当季目标 ${goals.length} 次` : '手记还是空的：收获第一茬作物就会开始记',
    photoRoom: giants.length ? '可以把巨大作物摆到院子里，拍一张丰收合影' : '收到第一个巨大作物后，庭院会多一个合影位',
  };
}

// ——— Farm 实例委托方法（显式接收 farm 实例与农时计算器）———
export function getSeasonGoal(farm, now = Date.now()) {
  const season = farm.town.seasons?.current || 'spring';
  const crop = seasonCropFor(season);
  if (!crop) return null;
  const saved = readPref(SEASON_GOAL_KEY, null);
  const same = !!saved && saved.season === season && saved.crop === crop.id;
  const progress = same ? Math.max(0, Math.floor(Number(saved.progress) || 0)) : 0;
  const target = 3;
  return { season, seasonName: SEASON_NAMES[season] || season, crop, name: crop.name, target, progress, done: progress >= target, now };
}

export function bumpFarmSeasonGoal(farm, cropId) {
  const goal = farm.seasonGoal();
  if (!goal || goal.crop.id !== cropId) return null;
  const next = { season: goal.season, crop: goal.crop.id, progress: goal.progress + 1 };
  writePref(SEASON_GOAL_KEY, next);
  if (next.progress !== goal.target) return next;
  // 达成奖励用既有的免费种子账本，不新增存档字段、不扣金币。
  const bonus = 2;
  S.seeds[cropId] = (S.seeds[cropId] || 0) + bonus;
  save();
  bus.emit('seed', S.seed);
  bus.emit('note', `当季培育目标达成：${goal.seasonName}季${goal.name}收获 ${goal.target} 次，奖励 ${bonus} 份免费种子`);
  bus.emit('float', { x: 0, y: 2.6, z: 0, text: `当季目标达成 · 免费种子 +${bonus}`, cls: 'good' });
  farm.recordJournal('seasonGoal', { crop: cropId, name: goal.name, season: goal.seasonName });
  return { ...next, rewarded: bonus };
}

export function getFarmStageGoal(farm) {
  const recs = farm.recs();
  const trees = recs.filter((rec) => isBig(rec) && farm.state(rec)).length;
  const plots = recs.filter((rec) => !isBig(rec)).length;
  return farmStageFor({ plots, trees, giants: farm.giantIds().length });
}

export function getFarmProductionBoard(farm, { treeInfo, plotStage, plotRemain }) {
  const rows = [];
  for (const rec of farm.recs()) {
    const p = farm.state(rec);
    if (!p) { rows.push({ kind: 'empty' }); continue; }
    if (p.tree) {
      const t = treeInfo(p);
      rows.push({ kind: 'tree', name: t.f.tree, seedling: t.stage === 0, ripe: t.ripe, remain: t.remain, thirsty: t.thirsty });
      continue;
    }
    rows.push({
      kind: 'crop', name: CROP[p.crop]?.name || p.crop,
      ripe: plotStage(p) >= 3, remain: plotRemain(p), thirsty: !p.watered && plotStage(p) < 3,
    });
  }
  return productionBoard(rows, farm.seasonGoal());
}

export function getFarmGrowEstimate(farm, rec) {
  const tree = isBig(rec), c = tree ? FRUIT[S.sapling] || FRUITS[0] : CROP[S.seed] || CROPS[0];
  const aura = farm.fieldAura(rec), priority = farm.isPriority(rec);
  const inSeason = !!(c?.season && c.season === farm.town.seasons?.current);
  const reward = auraRewards(aura, inSeason, priority);
  const mul = tree ? 1 : reward.growMul;
  const eta = Date.now() + Math.round((c?.grow || 0) * mul * 1000);
  return { eta, clock: farmClock(eta), minutes: Math.max(1, Math.round(((c?.grow || 0) * mul) / 60)), seedling: tree, inSeason, aura, priority };
}

export function getFarmFieldEta(farm, rec, { treeInfo, plotStage, plotRemain }) {
  const p = farm.state(rec);
  if (!p) return farm.growEstimate(rec);
  if (p.tree) {
    const t = treeInfo(p);
    const eta = Date.now() + t.remain * 1000;
    return { eta, clock: farmClock(eta), minutes: Math.max(1, Math.round(t.remain / 60)), seedling: t.stage === 0, thirsty: t.thirsty, ripe: t.ripe };
  }
  const remain = plotRemain(p), eta = Date.now() + remain * 1000;
  return { eta, clock: farmClock(eta), minutes: Math.max(1, Math.round(remain / 60)), thirsty: !p.watered, ripe: plotStage(p) >= 3 };
}

export function getFarmNextAction(farm, rec, { treeInfo, plotStage }) {
  const p = farm.state(rec);
  if (!p) return isBig(rec) ? '种树' : '播种';
  if (p.tree) {
    const t = treeInfo(p);
    if (t.ripe) return `摘${t.f.name}`;
    if (t.thirsty) return '浇水加速';
    return t.stage === 0 ? '等长成小树' : '等结果';
  }
  const st = plotStage(p);
  if (st >= 3) return `收${CROP[p.crop]?.name || p.crop || '作物'}`;
  if (!p.watered) return '浇水加速';
  if (!p.fertilized && fertilizerCount(S) > 0) return '撒有机花肥';
  return '等成熟';
}

export function readFarmJournal() {
  const list = readPref(FARM_JOURNAL_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function recordFarmJournal(farm, kind, payload = {}) {
  const list = farm.journal();
  const at = Date.now();
  const entry = { kind, at, ...payload };
  const dedupe = kind === 'harvest' ? list[0]?.kind === 'harvest' && list[0]?.crop === payload.crop && at - list[0].at < 60 * 1000 : false;
  if (!dedupe) list.unshift(entry);
  const trimmed = list.slice(0, 12);
  return writePref(FARM_JOURNAL_KEY, trimmed) ? trimmed : list;
}

export function readPriorityFields() {
  const list = readPref(PRIORITY_KEY, []);
  return Array.isArray(list) ? list.filter((key) => typeof key === 'string') : [];
}

export function isPriorityField(farm, rec) {
  return !!rec && farm.priorityFields().includes(keyOf(rec.e));
}

export function togglePriorityField(farm, rec) {
  if (!farm.currentPlot(rec)) return false;
  const key = keyOf(rec.e), list = farm.priorityFields(), has = list.includes(key);
  const next = has ? list.filter((item) => item !== key) : [...list, key].slice(-6);
  writePref(PRIORITY_KEY, next);
  audio.sfx(has ? 'remove' : 'click');
  const pos = rec.obj.position;
  bus.emit('float', { x: pos.x, y: 1.4, z: pos.z, text: has ? '取消重点田' : '★ 重点田 · 浇水更快、自动灌溉优先', cls: has ? '' : 'good' });
  farm.syncAura(rec);
  return !has;
}

// 寻路只需地块本身的交互。市场、地脉及培育手记在玩家走近时再计算。
export function describeFarmPlot(farm, rec, { treeInfo, plotStage, plotRemain }) {
  const x = rec.obj.position.x, z = rec.obj.position.z, big = isBig(rec);
  const p = farm.state(rec);
  const it = { id: 'plot' + keyOf(rec.e), target: rec, targetState: p, x, z, r: big ? 2.4 : 1.7, prio: 0.6 };
  if (big) {
    if (!p) {
      const f = FRUIT[S.sapling] || FRUITS[0];
      it.label = `种下 · ${f.tree}苗 (${f.price})`;
      it.sub = '果树种下后不用重种，会一直结果';
      it.action = 'plantTree';
      it.act = () => farm.plantTree(rec);
    } else {
      const t = treeInfo(p), name = ['幼苗', '小树', '大树'][t.stage];
      if (t.ripe) { it.label = `摘果子 · ${t.f.name} ×${t.n}`; it.action = 'pickFruit'; it.act = () => farm.pickFruit(rec); }
      else if (t.thirsty) { it.label = '浇水 · 长得更快'; it.sub = t.stage === 0 ? `${t.f.tree}${name} · ${farmDuration(t.remain)}后长成小树` : `${t.f.tree}（${name}）· ${farmDuration(t.remain)}后结果`; it.action = 'water'; it.act = () => farm.water(rec); }
      else { it.label = t.stage === 0 ? `${t.f.tree}${name} · ${farmDuration(t.remain)}后长成小树` : `${t.f.tree}（${name}）· ${farmDuration(t.remain)}后结果`; it.act = null; }
    }
    return it;
  }
  if (!p) {
    const c = CROP[S.seed] || CROPS[0];
    it.label = `播种 · ${c.name} (${S.seeds[c.id] > 0 ? '免费种子 ×' + S.seeds[c.id] : c.seed})`;
    it.sub = c.tip;
    it.action = 'plant';
    it.act = () => farm.plant(rec);
  } else {
    const st = plotStage(p), c = CROP[p.crop] || CROPS[0];
    if (st >= 3) {
      it.label = `收获 · ${p.shiny ? '闪耀' : ''}${c.name}${(c.yield || 1) > 1 ? ' ×' + c.yield : ''}`;
      it.action = 'harvest';
      it.act = () => farm.harvest(rec);
    } else if (!p.watered) {
      it.label = '浇水 · 加速生长';
      it.sub = `${c.name} 还需 ${farmDuration(plotRemain(p))}`;
      it.action = 'water';
      it.act = () => farm.water(rec);
    } else if (!p.fertilized && fertilizerCount(S) > 0) {
      it.label = `撒有机花肥 (剩 ${fertilizerCount(S)} 袋)`;
      it.sub = `加速成熟并提高闪耀金星产出率 · 还需 ${farmDuration(plotRemain(p))}`;
      it.action = 'fertilize';
      it.act = () => farm.fertilize(rec);
    } else {
      it.label = `${p.fertilized ? '已施肥 · ' : ''}${c.name} 生长中 · 还需 ${farmDuration(plotRemain(p))}`;
      it.act = null;
    }
  }
  return it;
}

export function buildFarmPlotInter(farm, rec, helpers) {
  return farm.withPlotRhythm(describeFarmPlot(farm, rec, helpers), rec);
}

// 备餐缺口和真实时间放在田边短提示前部，完整详情再解释条件与下一步。
export function withFarmPlotRhythm(farm, it, rec) {
  const eta = farm.fieldEta(rec), p = farm.state(rec), tree = isBig(rec);
  const cropId = p?.tree || p?.crop || (tree ? S.sapling : S.seed);
  const choice = marketChoice(cropId), bits = [];
  if (choice?.reserve) {
    const need = Math.max(0, choice.reserve - choice.stock);
    bits.push(need ? `备餐还差${choice.name} ×${need}` : `备餐留 ${choice.reserve} 份`);
  }
  bits.push(eta.ripe ? `✓ ${eta.clock} 已可收` : `预计 ${eta.clock} ${eta.seedling ? '长成小树' : '成熟'}`);
  if (choice?.highPrice) bits.push(`${choice.badge}（收购 ${choice.hotSell} 噗灵）`);
  if (it.sub) bits.push(it.sub);
  if (!p && choice) {
    const demand = choice.recipes;
    bits.push(demand.length ? `${demand.length} 道料理要用（${demand.slice(0, 2).map(d => d.name).join('、')}）` : '料理暂不需要它');
  }
  if (!tree) {
    const inSeason = CROP[cropId]?.season === farm.town.seasons?.current && !!CROP[cropId]?.season;
    const aura = eta.aura || farm.fieldAura(rec), priority = eta.priority ?? farm.isPriority(rec);
    const reward = auraRewards(aura, inSeason, priority), goal = farm.seasonGoal();
    bits.push(`地脉 ${'★'.repeat(reward.stars)}${reward.label !== '普通田块' ? `（${reward.label}）` : ''}`);
    const clue = giantClue(p, aura, inSeason, priority);
    if (clue) bits.push(clue.text);
    if (goal?.crop.id === cropId) bits.push(`🎯当季 ${goal.progress}/${goal.target}`);
  }
  bits.push(`下次上线：${farm.nextAction(rec)}`);
  it.sub = bits.join(' · ');
  if (choice) it.marketChoice = choice;
  return it;
}

export function getFarmInteractables(farm, px, pz) {
  const primary = farm.interactable(px, pz);
  if (!primary || farm.town.zone !== 'home') return primary ? [primary] : [];
  const out = [primary];
  const seenLabels = new Set([primary.label]);
  const extra = [];
  // HUD 的农田提示最多展示三项。重点田是当前田块的附加动作，
  // 因此需要先为它预留一个位置，不能在取满三块田后再无上限追加。
  const plotLimit = primary.target ? 2 : 3;
  for (const r of farm.recs()) {
    const id = 'plot' + keyOf(r.e);
    if (id === primary.id) continue;
    const distance = Math.hypot(r.obj.position.x - px, r.obj.position.z - pz);
    const d = distance - (isBig(r) ? 0.6 : 0);
    if (distance < (isBig(r) ? 2.4 : 1.7)) extra.push({ r, d });
  }
  extra.sort((a, b) => a.d - b.d);
  for (const { r } of extra) {
    const it = farm.buildPlotInter(r);
    if (!it.act || seenLabels.has(it.label)) continue;
    seenLabels.add(it.label);
    out.push(it);
    if (out.length >= plotLimit) break;
  }
  // 第 14 组第 5 项：重点田 = 自动灌溉与手动浇水的取舍，不额外收费。
  if (primary.target && out.length < 3) {
    const on = farm.isPriority(primary.target);
    out.push({
      id: 'priority' + keyOf(primary.target.e), target: primary.target, targetState: primary.targetState,
      x: primary.x, z: primary.z, r: primary.r, prio: 0.2,
      label: on ? '取消重点田' : '★ 标记重点田',
      sub: on ? '已标记：手动浇水再快 10%，大喵/喷水器优先照顾' : '标记后手动浇水再快 10%，大喵/喷水器优先照顾这块',
      action: 'priority',
      act: () => farm.togglePriority(primary.target),
    });
  }
  return out;
}


// ——— 农夫市集黑板 3D 造型（A 字杉木画架 + 森林石板黑板 + 粉笔槽 + 今日高价金星灯牌 + 丰收木箱）———
// 贴地光晕：半透明、不写深度并向镜头偏移，避免与土面/地板共面闪烁；
// 模块级共享资源标记 shared，拆田或换存档时不被 disposeSceneResources 释放。
export function farmGlowMat(color, opacity) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  m.userData.shared = true;
  return m;
}
export function sharedGeo(geometry) { geometry.userData.shared = true; return geometry; }
const BOARD_AURA_GEO = sharedGeo(new THREE.RingGeometry(0.36, 0.64, 24));
const BOARD_AURA_MAT = farmGlowMat('#ffd86b', 0.42);
const BOARD_LAMP_MAT = glow('#ffe596', '#ffd76a', 0.48, 1.6);
const BOARD_STAR_MAT = mat('#ffd24f', { emissive: '#ffd24f', ei: 0.9, rough: 0.25 });

export function createMarketBoard3D() {
  const root = group();
  root.name = 'farmMarketBlackboard';
  // 地面暖金光晕圈
  const groundHalo = new THREE.Mesh(BOARD_AURA_GEO, BOARD_AURA_MAT);
  groundHalo.rotation.x = -Math.PI / 2;
  groundHalo.position.y = 0.05;
  groundHalo.renderOrder = 1;
  root.add(groundHalo);
  // A 字杉木支腿与黄铜连接件
  root.add(
    cbox(0.08, 1.38, 0.08, '#8b5a3c', -0.44, 0.66, 0.16, { r: 0.02, rx: -0.14 }),
    cbox(0.08, 1.38, 0.08, '#8b5a3c', 0.44, 0.66, 0.16, { r: 0.02, rx: -0.14 }),
    cbox(0.07, 1.32, 0.07, '#75492e', -0.42, 0.63, -0.22, { r: 0.02, rx: 0.2 }),
    cbox(0.07, 1.32, 0.07, '#75492e', 0.42, 0.63, -0.22, { r: 0.02, rx: 0.2 }),
    cbox(0.96, 0.06, 0.06, '#6e4427', 0, 0.28, -0.02, { r: 0.02 }),
    cbox(0.1, 0.06, 0.12, '#e6b85c', -0.43, 1.28, -0.01, { r: 0.02 }),
    cbox(0.1, 0.06, 0.12, '#e6b85c', 0.43, 1.28, -0.01, { r: 0.02 }),
  );
  // 森林墨绿石板黑板与橡木边框
  const slateGroup = group(0, 0.86, 0.09);
  slateGroup.rotation.x = -0.14;
  slateGroup.add(
    cbox(1.06, 0.78, 0.06, '#a67249', 0, 0, 0, { r: 0.03 }),
    cbox(0.94, 0.66, 0.04, '#213b31', 0, 0, 0.02, { r: 0.02 }),
    // 顶部「今日高价收购」木质楣牌與暖金高亮横幅
    cbox(0.82, 0.16, 0.07, '#593722', 0, 0.43, 0.01, { r: 0.03 }),
    cbox(0.76, 0.1, 0.02, '#ffd24f', 0, 0.22, 0.045, { r: 0.01 }),
    // 黑板上的三行粉笔行情条（草莓红 / 南瓜橙 / 蓝白粉笔字）
    cbox(0.1, 0.08, 0.02, '#ff6b81', -0.32, 0.06, 0.045, { r: 0.02 }),
    cbox(0.46, 0.045, 0.015, '#fff6d6', 0.02, 0.06, 0.045, { r: 0.01 }),
    cbox(0.14, 0.05, 0.02, '#ffd24f', 0.35, 0.06, 0.045, { r: 0.01 }),
    cbox(0.1, 0.08, 0.02, '#ff9f43', -0.32, -0.08, 0.045, { r: 0.02 }),
    cbox(0.42, 0.045, 0.015, '#e2f1ff', 0.0, -0.08, 0.045, { r: 0.01 }),
    cbox(0.14, 0.05, 0.02, '#ffd24f', 0.35, -0.08, 0.045, { r: 0.01 }),
    cbox(0.1, 0.08, 0.02, '#7bed9f', -0.32, -0.22, 0.045, { r: 0.02 }),
    cbox(0.38, 0.04, 0.015, '#fff8e7', -0.02, -0.22, 0.045, { r: 0.01 }),
    // 底部粉笔托槽、彩色粉笔与毛毡黑板擦
    cbox(0.98, 0.05, 0.12, '#6e4427', 0, -0.37, 0.05, { r: 0.015 }),
    cbox(0.14, 0.05, 0.06, '#d99b66', -0.28, -0.33, 0.07, { r: 0.01 }),
    cbox(0.08, 0.022, 0.022, '#fff8e7', 0.06, -0.34, 0.07, { r: 0.006, rz: 0.12 }),
    cbox(0.08, 0.022, 0.022, '#ffd24f', 0.18, -0.34, 0.07, { r: 0.006, rz: -0.08 }),
    cbox(0.08, 0.022, 0.022, '#ff9eb5', 0.29, -0.34, 0.07, { r: 0.006, rz: 0.2 }),
  );
  // 楣牌中央暖金星章与两侧小暖灯
  const starBadge = cbox(0.14, 0.14, 0.04, BOARD_STAR_MAT, 0, 0.43, 0.05, { r: 0.03, rz: Math.PI / 4 });
  const lampL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), BOARD_LAMP_MAT);
  const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), BOARD_LAMP_MAT);
  lampL.position.set(-0.34, 0.43, 0.06);
  lampR.position.set(0.34, 0.43, 0.06);
  slateGroup.add(starBadge, lampL, lampR);
  root.add(slateGroup);
  // 画架旁的小木箱与当季鲜果样品
  const crate = group(0.62, 0, 0.14);
  crate.add(
    box(0.38, 0.22, 0.32, '#c68b59', 0, 0, 0, { r: 0.02 }),
    cbox(0.11, 0.11, 0.11, '#ff6b6b', -0.08, 0.24, -0.04, { r: 0.04 }),
    cbox(0.12, 0.12, 0.12, '#ffd24f', 0.07, 0.25, 0.03, { r: 0.04 }),
    cbox(0.1, 0.1, 0.1, '#7ed957', 0.0, 0.23, -0.08, { r: 0.03 }),
  );
  root.add(crate);
  root.userData.starBadge = starBadge;
  root.userData.groundHalo = groundHalo;
  root.visible = false;
  return root;
}

// 只在进入后院或布局变化时试摆。田块可以自由搬动，黑板不侵占装修格或挡住其他设施。
function placeMarketBoard(farm, recs) {
  const yard = YARDS[(S.yardLv || 1) - 1], entries = farm.town.decors.home.entries;
  const occupied = entries.map(({ e, obj }) => {
    const [width, depth] = DECO[e.id]?.size || [1, 1];
    return { x: obj.position.x, z: obj.position.z, w: (e.rot % 2 ? depth : width) / 2, d: (e.rot % 2 ? width : depth) / 2 };
  });
  const byFront = recs.slice().sort((a, b) => b.obj.position.z - a.obj.position.z || b.obj.position.x - a.obj.position.x);
  for (const rec of byFront) {
    const { x: cx, z: cz } = rec.obj.position, gap = isBig(rec) ? 2.6 : 2.1;
    for (const [x, z] of [[cx + gap, cz + .25], [cx, cz + gap], [cx - gap, cz], [cx, cz - gap]]) {
      if (x < HOME_LOT.x0 + .9 || z < HOME_LOT.z0 + .7 || x > HOME_LOT.x0 + yard.x1 || z > HOME_LOT.z0 + yard.z1) continue;
      if (farm.town.blocked?.(x, z, .85)) continue;
      if (occupied.some(item => Math.abs(x - item.x) < item.w + .86 && Math.abs(z - item.z) < item.d + .65)) continue;
      farm.marketBoard.position.set(x, 0, z);
      farm.marketBoard.rotation.y = .35;
      return true;
    }
  }
  return false;
}

export function syncMarketBoard3D(farm, time = 0, recs = farm?.recs?.() || []) {
  const board = farm?.marketBoard;
  if (!board) return;
  const active = farm.town?.zone === 'home' && !farm.town?.decor?.active && recs.length > 0;
  if (!active) { board.visible = false; board.userData.anchored = null; return; }
  board.userData.anchored ??= placeMarketBoard(farm, recs);
  board.visible = board.userData.anchored;
  if (!board.visible) return;
  const pulse = 1 + Math.sin(time * 3.2) * 0.08;
  if (board.userData.starBadge) {
    board.userData.starBadge.scale.setScalar(pulse);
    board.userData.starBadge.rotation.z = Math.PI / 4 + Math.sin(time * 2.0) * 0.12;
  }
  if (board.userData.groundHalo) {
    board.userData.groundHalo.scale.setScalar(1 + Math.sin(time * 2.4) * 0.06);
  }
}
