// 奇妙料理屋 · 关卡模式规则核心（2026-10-29）：纯逻辑，不碰 DOM / three，浏览器与 Node QA 共用。
// 坐标单位为“格”：格 (c, r) 的中心在 (c + 0.5, r + 0.5)。随机数全部来自种子，同样输入得到同样结果。
import { KR_COLS, KR_ROWS, KR_INGREDIENTS, KR_CRATE, KR_RECIPES, krLevel, krStageTrial, krCampLesson } from './kitchen-rush-levels.js';
import { krTile as tileAt, walkable, kitchenReach, bestAdjFor, kitchenStep, stopKitchenStep, kitchenStepInput } from './kitchen-rush-routing.js';
import { focusedOrder, kitchenTask, kitchenProgress } from './kitchen-rush-service.js';

export { walkable };

export const KR = Object.freeze({
  radius: 0.32, speed: 3.6, dashMul: 2.4, dashTime: 0.22, dashCd: 0.8,
  chop: 1.2, garnish: 0.75, wash: 1.35, cookBase: 2.4, cookPer: 1.0, riceCook: 5, overSafe: 14, overFire: 4,
  fireSpread: 4, fireHp: 1.2, plateReturn: 6, plates: 4, maxOrders: 4, beltStep: 1.0,
  failPenalty: 8, tipMax: 10, garnishBonus: 6, drift: { together: 12, warn: 2, apart: 6 }, cart: { period: 12, warn: 1.6, travel: 2.4 },
  shiftWarn: 3, assistRate: 0.65, synergyBonus: 4,
  throwIngredient: (state, whoKey = 'p1') => {
    const idx = whoKey === 'p2' || whoKey === 1 ? 1 : (state?.coop ? 0 : (state?.active || 0));
    const chef = Array.isArray(state?.chefs) ? (state.chefs[idx] || state.chefs[0]) : null;
    const held = chef?.hold || chef?.hand;
    if (chef && held) markTouch(held, chefTouch(state, chef));
    const noPot = held && (held.id === 'rice' ? !!held.chopped : (!held.chopped || !SOUPS.has(held.id))), masked = [];
    if (noPot && Array.isArray(state?.tiles)) for (const st of state.tiles) if (st?.item?.t === 'pot' && !st.item.burnt) { st.item.burnt = true; masked.push(st.item); }
    let res;
    try { res = krLevel.throwIngredient(state, chef || whoKey); }
    finally { for (const p of masked) p.burnt = false; }
    if (res?.ok) {
      if (chef) chef.hand = null;
      if (res.target === 'pot' && res.pot && held) markTouch(res.pot, getTouch(held));
      else if (res.target === 'partner' && res.partner && held) {
        held.t = held.t || held.kind || 'ing';
        res.partner.hold = held; res.partner.hand = null; res.action = res.action || 'catch';
        markTouch(held, res.partner === state?.chefs?.[1] ? 2 : 1);
      }
    }
    return res;
  },
  igniteStove: (state, key = null) => krLevel.igniteStove(state, key),
  igniteCell: (state, key = null) => krLevel.igniteCell(state, key),
  extinguishFire: (state, whoKey = 'p1') => {
    if (Array.isArray(state?.tiles)) for (const st of state.tiles) if ((st.onFire || st.fire > 0 || st.burnt) && st.item?.t === 'pot') TOUCH_MAP.delete(st.item);
    return krLevel.extinguishFire(state, whoKey);
  },
  spawnVipOrder: (state, recipeId = null) => {
    const o = decorateOrder(krLevel.spawnVipOrder(state, recipeId)), ev = state?.events?.at?.(-1);
    if (ev && o) { ev.resident = o.resident; ev.title = o.title; ev.wish = o.wish; }
    return o;
  },
  stepPartner: (state, dt = 0.5) => stepPartner(state, dt, true, true),
  swapRole: (k) => switchChef(k),
  toggleAiPartner: (k, on) => (!k ? false : (k.aiPartnerEnabled = on !== undefined ? !!on : k.aiPartnerEnabled === false)),
  givePatienceCandy: (k, orderId = null, force = false) => givePatienceCandy(k, orderId, force),
  pickOrPlace: (k, chef) => pickPut(k, chef),
  holdWork: (k, chef, dt = 0.2) => actStep(k, chef, dt),
});

const KR_RESIDENTS = Object.freeze({
  tomato_soup: { id: 'nonoy', name: '诺诺伊', vipTitle: '👑诺诺伊·暖心浓汤急单', normalTitle: '诺诺伊·暖心番茄浓汤', wish: '花愿镇巡街归来，想喝热腾腾的番茄浓汤' },
  onion_soup: { id: 'dada', name: '达达', vipTitle: '👑达达·协会暖胃急单', normalTitle: '达达·醇香洋葱汤', wish: '搭配师协会夜班加餐，趁热送达小费更高' },
  mushroom_soup: { id: 'bebe', name: '贝贝', vipTitle: '👑贝贝·灵感鲜菇急单', normalTitle: '贝贝·森林蘑菇汤', wish: '采风归来急需鲜香蘑菇汤补充灵感' },
  salad: { id: 'aila', name: '艾琳', vipTitle: '👑艾琳·下午茶特供', normalTitle: '艾琳·花园田园沙拉', wish: '花园下午茶特供，生菜配番茄清爽解腻' },
  fish_rice: { id: 'laila', name: '莱拉', vipTitle: '👑莱拉·外拍能量餐', normalTitle: '莱拉·外拍鲜鱼饭', wish: '外拍赶场能量餐，米饭配鲜鱼要快准稳' },
});
function decorateOrder(order) {
  if (!order || typeof order !== 'object') return order;
  const prof = KR_RESIDENTS[order.recipe] || KR_RESIDENTS.tomato_soup;
  order.resident ||= prof.name; order.residentId ||= prof.id; order.title ||= order.vip ? prof.vipTitle : prof.normalTitle; order.wish ||= prof.wish;
  return order;
}

// 追踪菜品经过哪几位厨师之手（WeakMap 不影响 deepEqual 断言）与单人切人后的驻守状态
const TOUCH_MAP = new WeakMap(), STATIONED_SET = new WeakSet();
// 低两位表示厨师。切人会改变谁由玩家控制，手艺印章必须记住动作发生时的操作者。
const BOTH_CHEFS = 3, BY_PLAYER = 4;
function chefTouch(k, chef) {
  const bit = chef === k.chefs[1] ? 2 : 1;
  const manual = !k.partnerNet && !k.isCamp && (k.coop || k.twoPlayer || chef === k.chefs[k.active]);
  return manual ? bit | BY_PLAYER : bit;
}
const getTouch = (obj) => (obj && typeof obj === 'object' ? (TOUCH_MAP.get(obj) || 0) : 0);
const markTouch = (obj, mask) => { if (obj && typeof obj === 'object' && mask) TOUCH_MAP.set(obj, (TOUCH_MAP.get(obj) || 0) | mask); };
export const KR_MODS = Object.freeze({ rush_hour: { spawn: 0.8, tip: 1.5 }, hot_stove: { cook: 0.7, over: 0.7 }, combo_feast: { combo: 2 } });
const NO_MOD = Object.freeze({ spawn: 1, tip: 1, cook: 1, over: 1, combo: 1 });
const SOUPS = new Set(['tomato', 'onion', 'mushroom']);
export const isSoupIngredient = id => SOUPS.has(id);
const KIND = { '.': 'floor', '1': 'floor', '2': 'floor', i: 'ice', g: 'gang', '~': 'water', k: 'deco', '#': 'counter', B: 'board', S: 'stove', P: 'plates', W: 'sink', D: 'delivery', X: 'trash', E: 'counter', '>': 'belt', '<': 'belt', '^': 'belt', v: 'belt' };
const DIR = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] }, HOLDS = new Set(['counter', 'board', 'stove', 'belt']);

function rng(seed) { let s = (seed >>> 0) || 0x9e3779b9; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export const krTile = tileAt;

function buildTiles(map, crossings = []) {
  const tiles = [];
  for (let r = 0; r < KR_ROWS; r++) for (let c = 0; c < KR_COLS; c++) {
    const ch = map[r][c], kind = KIND[ch] || (KR_CRATE[ch] ? 'crate' : 'floor'), t = { c, r, ch, kind, item: null, prog: 0, fire: 0 };
    if (kind === 'crate') t.ing = KR_CRATE[ch];
    else if (kind === 'stove') t.item = { t: 'pot', items: [], prog: 0, done: false, over: 0, burnt: false };
    else if (kind === 'plates' || kind === 'sink') { t.clean = 0; t.dirty = 0; }
    else if (kind === 'belt') {
      t.dir = [...DIR[ch]];
      if (crossings.some(([x, z]) => x === c && z === r)) t.crossing = true;
    }
    if (ch === 'E') t.item = { t: 'ext' };
    tiles.push(t);
  }
  return tiles;
}

export function createKitchen(levelOrN, opts = {}) {
  const level = opts.camp ? krCampLesson(opts.camp) : (typeof levelOrN === 'object' ? levelOrN : krLevel(levelOrN));
  const isCamp = !!level.campId, coop = !!(opts.coop || opts.twoPlayer), partnerNet = !!(opts.partnerNet || opts.shopRoom);
  const tableSize = !isCamp && !partnerNet && [2, 3].includes(opts.tableSize) ? opts.tableSize : 0;
  const k = {
    level, isCamp, campId: level.campId || 0, roomRole: partnerNet ? opts.roomRole : null,
    cols: KR_COLS, rows: KR_ROWS, tiles: buildTiles(level.map, level.crossings), time: 0, duration: opts.duration ?? level.duration,
    rand: rng(opts.seed ?? ((level.campId || level.n) * 7919)), coop, partnerNet, active: 0, mod: { ...NO_MOD, ...(KR_MODS[opts.modifier] || {}) },
    chefs: [], orders: [], orderSeq: 0, spawnT: isCamp ? 999 : 2, score: 0, served: 0, failed: 0, tips: 0, combo: 0, bestCombo: 0,
    ...(tableSize && { table: { size: tableSize, served: 0, helped: false } }),
    returns: [], beltT: 0, fireT: 0, events: [],
    aiPartnerEnabled: opts.aiPartner !== undefined ? !!opts.aiPartner : !(coop || partnerNet),
    candyStock: opts.candyStock ?? 3, candyMax: 5, candyCd: 0,
    trial: isCamp ? null : krStageTrial(level.n), trialDone: false,
    campFlags: isCamp ? { tookIng: false, chopped: false, pot3: false, plated: false, combined: false, garnished: false, passed: false, switched: false, washed: false, beltRev: false, extinguished: false, trashed: false, momoUsed: false } : null,
    stats: { chopped: 0, washed: 0, fires: 0, extinguished: 0, burnt: 0, knocked: 0, thrownAway: 0, synergy: 0, throws: 0, beltServed: 0, garnished: 0, aiHelped: 0, candyUsed: 0 },
    drift: level.mech.includes('drift') ? { t: 0, apart: false, warned: false } : null,
    cart: level.mech.includes('cart') ? { t: 0, x: -2, running: false, warned: false } : null,
    shift: level.mech.includes('shift') ? { done: false, warned: false } : null,
  };
  for (const plates of k.tiles.filter((t) => t.kind === 'plates')) plates.clean = opts.plates ?? KR.plates;
  for (const ch of ['1', '2']) {
    const t = k.tiles.find((x) => x.ch === ch);
    k.chefs.push({ x: t.c + 0.5, z: t.r + 0.5, y: t.r + 0.5, vx: 0, vz: 0, fx: 0, fz: 1, moving: false, hold: null, stun: 0, dash: 0, dashCd: 0, act: false });
  }
  if (isCamp) {
    const stoves = k.tiles.filter((t) => t.kind === 'stove'), boards = k.tiles.filter((t) => t.kind === 'board'), plates = k.tiles.find((t) => t.kind === 'plates');
    for (const rec of level.recipes) k.orders.push(decorateOrder({ id: ++k.orderSeq, recipe: rec, left: 300, limit: 300 }));
    if (level.campId === 2 && stoves[1]) stoves[1].item = { t: 'pot', items: ['rice'], prog: 5, done: true, over: 0, burnt: false };
    else if (level.campId === 3) {
      const rightStove = stoves.find((s) => s.c >= 8 && s.r === 2) || stoves[1] || stoves[0];
      if (rightStove) rightStove.item = { t: 'pot', items: ['tomato', 'tomato'], prog: 2.5, done: false, over: 0, burnt: false };
    } else if (level.campId === 4) {
      if (plates) { plates.clean = 0; plates.dirty = 1; }
      if (stoves[0]) stoves[0].item = { t: 'pot', items: ['tomato', 'tomato', 'tomato'], prog: 6, done: true, over: 0, burnt: false };
    } else if (level.campId === 5) {
      if (stoves[0]) { stoves[0].item = { t: 'pot', items: ['tomato', 'tomato', 'tomato'], prog: 6, done: true, over: 5, burnt: true }; stoves[0].fire = 1; }
      if (stoves[1]) stoves[1].item = { t: 'pot', items: ['tomato', 'tomato'], prog: 2.5, done: false, over: 0, burnt: false };
      if (boards[0]) boards[0].item = { t: 'ing', id: 'tomato', chopped: false };
    }
  }
  return k;
}

function blockedAt(k, x, z, r = KR.radius) {
  for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) if (!walkable(k, tileAt(k, Math.floor(x + dx), Math.floor(z + dz)))) return true;
  return false;
}
function nearestFloor(k, x, z, avoid = null) {
  let best = null, bd = Infinity;
  for (const t of k.tiles) { if (!walkable(k, t) || (avoid && avoid(t))) continue; const d = Math.hypot(t.c + 0.5 - x, t.r + 0.5 - z); if (d < bd) { bd = d; best = t; } }
  return best;
}

// 面前那一格：优先取面朝方向的工位/台面，其次取面朝方向或脚下地板上的物品（模仿胡闹厨房：贴台面操作不误触脚下物，空手对地上物按空格直接捡起）
export function facingTile(k, chef) {
  const c = Math.floor(chef.x), r = Math.floor(chef.z);
  const ax = Math.abs(chef.fx), az = Math.abs(chef.fz);
  const sx = Math.sign(chef.fx) || 0, sz = Math.sign(chef.fz) || (sx ? 0 : 1);
  const order = ax >= az ? [[sx, 0], [0, sz]] : [[0, sz], [sx, 0]];
  const isStation = (t) => !!t && !walkable(k, t) && t.kind !== 'water' && t.kind !== 'deco';
  const [dc0, dr0] = order[0], t0 = (dc0 || dr0) ? tileAt(k, c + dc0, r + dr0) : null;
  if (t0 && (isStation(t0) || (walkable(k, t0) && t0.item))) return t0;
  const [dc1, dr1] = order[1], t1 = (dc1 || dr1) ? tileAt(k, c + dc1, r + dr1) : null;
  if (t1 && (isStation(t1) || (walkable(k, t1) && t1.item))) return t1;
  const under = tileAt(k, c, r);
  if (under && walkable(k, under) && under.item && !(chef.hold && t0 && walkable(k, t0) && !t0.item && t0.fire <= 0)) return under;
  return null;
}

const hasAdjacentWalkable = (k, t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => {
  const n = tileAt(k, t.c + dc, t.r + dr); return n && (walkable(k, n) || n.kind === 'gang');
});

// 找厨师面朝方向或脚下可放东西的空地板格（模仿胡闹厨房：面对空地按空格随手丢地上）
export function findDropFloorTile(k, chef) {
  const c = Math.floor(chef.x), r = Math.floor(chef.z), ax = Math.abs(chef.fx), az = Math.abs(chef.fz);
  const sx = Math.sign(chef.fx) || 0, sz = Math.sign(chef.fz) || (sx ? 0 : 1);
  const [dc0, dr0] = ax >= az ? [sx, 0] : [0, sz], [dc1, dr1] = ax >= az ? [0, sz] : [sx, 0];
  const candidates = [[c + dc0, r + dr0], [c, r], [c + dc1, r + dr1], [c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1], [c + 1, r + 1], [c - 1, r + 1], [c + 1, r - 1], [c - 1, r - 1]];
  for (const [tc, tr] of candidates) { const t = tileAt(k, tc, tr); if (t && walkable(k, t) && !t.item && t.fire <= 0) return t; }
  return null;
}

function findEmptyFloorNear(k, c, r, preferSide = 0) {
  const offsets = [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [1, 1], [-1, -1], [-1, 1], [2, 0], [-2, 0]];
  for (const [dc, dr] of offsets) {
    const t = tileAt(k, c + dc, r + dr);
    if (!t || !walkable(k, t) || t.item || t.fire > 0 || (preferSide < 0 && t.c > 5) || (preferSide > 0 && t.c < 7)) continue;
    return t;
  }
  for (const [dc, dr] of offsets) { const t = tileAt(k, c + dc, r + dr); if (t && walkable(k, t) && !t.item && t.fire <= 0) return t; }
  return null;
}

const ingName = (id) => KR_INGREDIENTS[id]?.name || id;
export const potReadyCount = (pot) => (pot?.items?.[0] === 'rice' ? 1 : 3);
export const isPotFull = (pot) => !!pot?.items?.length && pot.items.length >= potReadyCount(pot);
export function itemLabel(it) {
  if (!it) return '';
  if (it.t === 'ing') return (it.chopped ? '切好的' : '') + ingName(it.id);
  if (it.t === 'pot') {
    if (it.burnt) return '糊锅（端去垃圾桶倒掉）';
    if (!it.items.length) return '空锅';
    const first = it.items[0], n = it.items.length;
    if (first === 'rice') return `锅（米饭${it.done ? '·熟了' : '·煮饭中'}）`;
    return n < 3 ? `锅（${ingName(first)} ${n}/3·还差${3 - n}份）` : `锅（${ingName(first)}×3${it.done ? '·熟了' : '·熬汤中'}）`;
  }
  if (it.t === 'plate') return it.items.length ? `盘子（${it.items.map(tokenName).join('、')}${it.garnished ? '·🌿精修' : ''}）` : '干净盘子';
  if (it.t === 'dirty') return `脏盘子 ×${it.n}`;
  return it.t === 'ext' ? '灭火器' : '';
}
export const tokenName = (tok) => tok === 'soup_mixed' ? '杂蔬汤' : tok.startsWith('soup_') ? ingName(tok.slice(5)) + '汤' : tok === 'rice' ? '米饭' : ingName(tok);
const potToken = (pot) => (pot.items[0] === 'rice' ? 'rice' : pot.items.length === 3 && pot.items.every((x) => x === pot.items[0]) ? 'soup_' + pot.items[0] : 'soup_mixed');
const resetPot = (pot) => { TOUCH_MAP.delete(pot); return Object.assign(pot, { items: [], prog: 0, done: false, over: 0, burnt: false }); };

function canAddToPot(pot, ing) {
  if (pot.burnt || pot.items.length >= 3 || ing.t !== 'ing') return false;
  if (ing.id === 'rice') return !ing.chopped && pot.items.length === 0;
  if (!ing.chopped || !SOUPS.has(ing.id) || pot.items.includes('rice')) return false;
  return pot.items.length === 0 || pot.items[0] === ing.id;
}
function addToPot(pot, ing) { markTouch(pot, getTouch(ing)); pot.items.push(ing.id); pot.done = false; pot.over = 0; }
function pourPot(pot, plate) {
  if (!pot.done || pot.burnt || !isPotFull(pot) || plate.t !== 'plate' || plate.dirty || plate.items.length >= 3) return false;
  markTouch(plate, getTouch(pot)); plate.items.push(potToken(pot)); resetPot(pot); return true;
}
function addToPlate(plate, ing) {
  if (plate.t !== 'plate' || plate.dirty || ing.t !== 'ing' || !ing.chopped || ing.id === 'rice' || (SOUPS.has(ing.id) && ing.id !== 'tomato') || plate.items.length >= 3) return false;
  markTouch(plate, getTouch(ing)); plate.items.push(ing.id); return true;
}
export function canCombine(h, o) {
  if (!h || !o) return false;
  if (o.t === 'pot' && canAddToPot(o, h)) return true;
  if (h.t === 'pot' && o.t === 'plate') return !!(h.done && !h.burnt && isPotFull(h) && !o.dirty && o.items.length < 3);
  if (h.t === 'plate' && o.t === 'pot') return !!(o.done && !o.burnt && isPotFull(o) && !h.dirty && h.items.length < 3);
  if (h.t === 'plate' && o.t === 'ing') return !h.dirty && h.items.length < 3 && o.chopped && o.id !== 'rice' && (!SOUPS.has(o.id) || o.id === 'tomato');
  if (h.t === 'ing' && o.t === 'plate') return !o.dirty && o.items.length < 3 && h.chopped && h.id !== 'rice' && (!SOUPS.has(h.id) || h.id === 'tomato');
  return false;
}
// 两件东西能不能合在一起（手上的 h 与格子上的 o）：返回合成后格子上留下的东西与手上剩下的东西
function combine(h, o) {
  if (o.t === 'pot' && canAddToPot(o, h)) { addToPot(o, h); return { hand: null, tile: o }; }
  if (h.t === 'pot' && o.t === 'plate' && pourPot(h, o)) return { hand: h, tile: o };
  if (h.t === 'plate' && o.t === 'pot' && pourPot(o, h)) return { hand: h, tile: o };
  if (h.t === 'plate' && o.t === 'ing' && addToPlate(h, o)) return { hand: h, tile: null };
  if (h.t === 'ing' && o.t === 'plate' && addToPlate(o, h)) return { hand: null, tile: o };
  if (h.t === 'ing' && o.t === 'pot' && h.id === 'rice' && canAddToPot(o, h)) { addToPot(o, h); return { hand: null, tile: o }; }
  return null;
}

function matchOrder(k, plate) {
  const key = (a) => [...a].sort().join('|');
  const want = key(plate.items);
  const matching = k.orders.filter(o => key(KR_RECIPES[o.recipe].plate) === want);
  return focusedOrder(k, matching);
}
function deliver(k, plate, atTile = null) {
  if (plate.t !== 'plate' || plate.dirty || !plate.items.length) return false;
  const order = matchOrder(k, plate);
  if (!order) {
    k.stats.rejected = (k.stats.rejected || 0) + 1;
    k.events.push({ t: 'reject', label: itemLabel(plate) });
    return false;
  }
  decorateOrder(order);
  const rec = KR_RECIPES[order.recipe];
  const synergy = (getTouch(plate) & BOTH_CHEFS) === BOTH_CHEFS;
  if (synergy) k.stats.synergy = (k.stats.synergy || 0) + 1;
  const synBonus = synergy ? (k.coop ? KR.synergyBonus : 2) : 0;
  const garnishBonus = plate.garnished ? KR.garnishBonus : 0;
  const limitTime = order.limit || order.maxTime || k.level?.orderTime || 80;
  const ratioLeft = Math.max(0, (order.left ?? order.timeLeft ?? limitTime) / limitTime);
  const goldenWindow = ratioLeft > 0.7;
  const waitTip = krLevel.calcOrderTip ? krLevel.calcOrderTip(KR.tipMax * k.mod.tip, ratioLeft) : Math.round(KR.tipMax * k.mod.tip * ratioLeft);
  const stackBonus = plate.items.length > 1 && krLevel.cookingMethods?.ordered_stack(plate.items, rec.plate).ok ? 2 : 0;
  const spiceBonus = order.spiceTag ? Math.max(0, krLevel.cookingMethods?.spice_tag(order, plate).bonus || 0) : 0;
  const isVip = !!order.vip;
  const baseScore = isVip ? Math.round(rec.price * 1.5) : rec.price;
  const vipBonus = isVip ? 15 : 0;
  const isTurbo = k.conveyorMode === 'turbo' || (Number(k.conveyorSpeedMult) || 1) > 1.05 || (Number(k.conveyorTipBonus) || 0) > 0;
  const turboBonus = isTurbo ? Math.max(2, Math.round((baseScore + waitTip) * (Number(k.conveyorTipBonus) || 0.15))) : 0;
  const candyTip = order.candySweetened ? 10 : 0;
  const tip = waitTip + synBonus + garnishBonus + stackBonus + spiceBonus + turboBonus + candyTip;
  k.stats.hotStreak = (goldenWindow || ratioLeft >= 0.65) ? (k.stats.hotStreak || 0) + 1 : 0;
  k.stats.maxHotStreak = Math.max(k.stats.maxHotStreak || 0, k.stats.hotStreak);
  k.combo++; k.bestCombo = Math.max(k.bestCombo, k.combo);
  const comboBonus = Math.min(6, k.combo - 1) * 2 * k.mod.combo;
  const gain = baseScore + vipBonus + tip + comboBonus;
  k.score += gain; k.served++; k.tips += tip;
  if (k.table && ratioLeft > 0) {
    k.table.served++;
    // 副厨可以接手装盘和出餐。整桌完全由 AI 代劳时不能领手艺印章。
    k.table.helped ||= !!(getTouch(plate) & BY_PLAYER);
  }
  if (k.served % 2 === 0) k.candyStock = Math.min(k.candyMax || 5, (k.candyStock ?? 3) + 1);
  if (!k.coop && (k.stats.switches || 0) === 0) k.stats.soloScore = k.score;
  if (isVip) { k.vipServed = (k.vipServed || 0) + 1; if (k.stats) k.stats.vipServed = (k.stats.vipServed || 0) + 1; }
  k.orders.splice(k.orders.indexOf(order), 1);
  if (synergy && k.orders.length) {
    const urgent = [...k.orders].sort((a, b) => a.left - b.left)[0];
    if (urgent) urgent.left = Math.min(urgent.limit, urgent.left + 2.5);
  }
  k.returns.push({ at: k.time + KR.plateReturn });
  const secretStatus = (!k.isCamp && krLevel.checkSecretGoal && k.level?.n)
    ? krLevel.checkSecretGoal(k.level.n, { ...k.stats, served: k.served, score: k.score, bestCombo: k.bestCombo, combo: k.combo, coop: k.coop }) : null;
  if (secretStatus) k.secretGoalStatus = secretStatus;
  const secretGoals = [];
  if ((k.stats.burnt || 0) === 0 && (k.stats.fires || 0) === 0) secretGoals.push('no_burn');
  if ((k.stats.thrownAway || 0) === 0 && (k.stats.waterDrops || 0) === 0) secretGoals.push('zero_drop');
  if ((k.stats.hotStreak || 0) >= 1) secretGoals.push('hot_streak');
  if (!k.coop && (k.stats.switches || 0) === 0) secretGoals.push('solo_carry');
  k.events.push({
    t: 'deliver', type: 'deliver', recipe: order.recipe, resident: order.resident, title: order.title, wish: order.wish,
    orderId: order.id, ...(k.table && { tableServed: k.table.helped ? k.table.served : 0 }),
    gain, baseScore, vip: isVip, vipBonus, tip, waitTip, turboBonus, candyTip, comboBonus, ratioLeft, goldenWindow,
    stackBonus, spiceBonus, combo: k.combo, synergy, garnished: !!plate.garnished, garnishBonus, partner: !!k._botDelivering,
    secretGoalType: secretStatus?.kind || secretStatus?.id || null, secretGoalDone: !!secretStatus?.done, secretGoals, c: atTile?.c, r: atTile?.r,
  });
  return true;
}

// 🍬 暖心迎宾糖果：安抚最焦急食客 +40% 耐心，其余食客 +15%，并标记甜蜜招待小费加成
function givePatienceCandy(k, orderId = null, force = false) {
  const waiting = Array.isArray(k?.orders) ? k.orders.filter((o) => o && (o.left ?? o.timeLeft ?? 1) > 0) : [];
  if (!waiting.length) return { ok: false, reason: 'no_orders' };
  const stock = k.candyStock ?? 3;
  if (!force && (stock <= 0 || (k.candyCd || 0) > 0)) return { ok: false, reason: stock <= 0 ? 'empty' : 'cooldown' };
  const target = (orderId != null ? waiting.find((o) => o.id === orderId) : null)
    || [...waiting].sort((a, b) => ((a.left ?? 80) / (a.limit || a.maxTime || 80)) - ((b.left ?? 80) / (b.limit || b.maxTime || 80)))[0];
  if (!target) return { ok: false, reason: 'no_orders' };
  decorateOrder(target);
  const lim = Math.max(1, target.limit || target.maxTime || k.level?.orderTime || 80), boost = Math.round(lim * 0.4);
  target.left = Math.min(lim, Math.max(0, (target.left ?? lim) + boost));
  if ('timeLeft' in target) target.timeLeft = target.left;
  target.candySweetened = true;
  for (const o of waiting) if (o !== target) {
    const ol = Math.max(1, o.limit || o.maxTime || lim);
    o.left = Math.min(ol, Math.max(0, (o.left ?? ol) + Math.round(ol * 0.15)));
    if ('timeLeft' in o) o.timeLeft = o.left;
  }
  k.candyStock = Math.max(0, stock - 1); k.candyCd = 4; k.score = (k.score || 0) + 8;
  if (k.stats) k.stats.candyUsed = (k.stats.candyUsed || 0) + 1;
  const ev = { t: 'candy-soothe', type: 'candy-soothe', orderId: target.id, recipe: target.recipe, resident: target.resident, boost, left: target.left, stock: k.candyStock, bonus: 8 };
  k.events?.push(ev); return { ok: true, ...ev };
}

// 拿 / 放（一次按键，全面复刻胡闹厨房：贴台面操作台面，面对空地板按空格随手丢地上，空手对地上物按空格直接捡起）
export function pickPut(k, chef) {
  if (chef.stun > 0) return false;
  if (chef.hand && !chef.hold) chef.hold = chef.hand;
  chef.hand = null;
  const bit = chefTouch(k, chef), t = facingTile(k, chef), h = chef.hold;
  if (!h) {
    if (!t || t.fire > 0) { if (t?.fire > 0) k.events.push({ t: 'blocked-fire' }); return false; }
    if (t.kind === 'crate') { chef.hold = { t: 'ing', id: t.ing, chopped: false }; markTouch(chef.hold, bit); return true; }
    if (t.kind === 'plates') {
      if (t.clean > 0) { t.clean--; chef.hold = { t: 'plate', dirty: false, items: [] }; markTouch(chef.hold, bit); return true; }
      if (t.dirty > 0) { chef.hold = { t: 'dirty', n: t.dirty }; t.dirty = 0; return true; }
      return false;
    }
    if (t.kind === 'sink') { if (t.clean > 0) { t.clean--; chef.hold = { t: 'plate', dirty: false, items: [] }; markTouch(chef.hold, bit); return true; } return false; }
    if (t.item) { chef.hold = t.item; markTouch(chef.hold, bit); t.item = null; t.prog = 0; return true; }
    return false;
  }
  markTouch(h, bit);
  if (t?.fire > 0) { k.events.push({ t: 'blocked-fire' }); return false; }
  if (!t || walkable(k, t)) {
    if (t?.item) {
      const r = combine(h, t.item);
      if (r) { if (r.hand) markTouch(r.hand, bit); if (r.tile) markTouch(r.tile, bit); chef.hold = r.hand; t.item = r.tile; t.prog = 0; return true; }
    }
    const dropT = (t && walkable(k, t) && !t.item) ? t : findDropFloorTile(k, chef);
    if (dropT) { dropT.item = h; dropT.prog = 0; chef.hold = null; k.stats.dropped = (k.stats.dropped || 0) + 1; k.events.push({ t: 'drop-floor', c: dropT.c, r: dropT.r }); return true; }
    return false;
  }
  if (t.kind === 'trash') {
    if (h.burnt || h.spoiled) {
      krLevel.recycleCompost(k, h);
      const lastEv = k.events.at(-1);
      if (lastEv?.t === 'compost-recycle') { lastEv.bonus = lastEv.ecoBonus; lastEv.c = t.c; lastEv.r = t.r; k.candyStock = Math.min(k.candyMax || 5, (k.candyStock ?? 3) + 1); }
    }
    if (h.t === 'ing') chef.hold = null;
    else if (h.t === 'pot') resetPot(h);
    else if (h.t === 'plate') { h.items = []; h.garnished = false; TOUCH_MAP.delete(h); }
    else return false;
    k.stats.thrownAway++; k.events.push({ t: 'trash', c: t.c, r: t.r }); return true;
  }
  if (t.kind === 'delivery') { if (deliver(k, h, t)) { chef.hold = null; return true; } return false; }
  if (t.kind === 'sink') { if (h.t === 'dirty' || (h.t === 'plate' && h.dirty)) { t.dirty += (h.n || 1); chef.hold = null; return true; } return false; }
  if (t.kind === 'plates') { if (h.t === 'plate' && !h.dirty && !h.items?.length) { t.clean++; chef.hold = null; return true; } return false; }
  if (!HOLDS.has(t.kind)) return false;
  if (t.item) {
    const prevPotLen = t.item.t === 'pot' ? t.item.items.length : h.t === 'pot' ? h.items.length : -1, r = combine(h, t.item);
    if (!r) {
      if (t.item.t === 'pot' && h.t === 'ing' && !h.chopped && KR_INGREDIENTS[h.id]?.chop) k.events.push({ t: 'need-chop', c: t.c, r: t.r, id: h.id });
      else if ((t.item.t === 'pot' && h.t === 'plate') || (h.t === 'pot' && t.item.t === 'plate')) {
        const pot = t.item.t === 'pot' ? t.item : h, need = potReadyCount(pot);
        k.events.push({ t: 'pot-not-ready', c: t.c, r: t.r, count: pot.items.length, need, done: pot.done, burnt: pot.burnt, id: pot.items[0] || '' });
      } else if (t.item.t === 'pot' && h.t === 'ing' && t.item.items.length > 0 && t.item.items[0] !== h.id) k.events.push({ t: 'pot-mismatch', c: t.c, r: t.r, id: t.item.items[0] });
      return false;
    }
    if (r.hand) markTouch(r.hand, bit);
    if (r.tile) markTouch(r.tile, bit);
    const potAfter = r.tile?.t === 'pot' ? r.tile : r.hand?.t === 'pot' ? r.hand : null;
    if (potAfter && potAfter.items.length > prevPotLen) k.events.push({ t: 'pot-add', c: t.c, r: t.r, id: potAfter.items[0], count: potAfter.items.length, need: potReadyCount(potAfter) });
    chef.hold = r.hand; t.item = r.tile; t.prog = 0; return true;
  }
  if (t.kind === 'stove' && h.t !== 'pot') return false;
  t.item = h; t.prog = 0; chef.hold = null; return true;
}

// 隔空抛投（一次按键，全面复刻胡闹厨房2）：生/熟食材（ing）或干净空盘（plate）在任意位置均可朝面向抛出 2~3 格，可越过低矮隔台/水面并落在伙伴手中、锅/盘/案板/传送带或地板上
export function throwItem(k, chef = 'p1') {
  if (!chef || typeof chef !== 'object') {
    const idx = chef === 'p2' || chef === 1 ? 1 : (k.coop ? 0 : (k.active || 0));
    chef = k.chefs?.[idx] || k.chefs?.[0];
  }
  if (!chef || chef.stun > 0 || !(chef.hold || chef.hand)) return false;
  const h = chef.hold || chef.hand, canThrow = h.t === 'ing' || h.kind === 'ing' || (h.t === 'plate' && !h.dirty && !h.items.length);
  if (!canThrow) { k.events.push({ t: 'throw-heavy', c: Math.floor(chef.x), r: Math.floor(chef.z) }); return false; }
  const bit = chefTouch(k, chef); markTouch(h, bit);
  const ax = Math.abs(chef.fx), az = Math.abs(chef.fz);
  let dc = ax >= az ? (Math.sign(chef.fx) || 0) : 0, dr = ax >= az ? 0 : (Math.sign(chef.fz) || 1);
  if (!dc && !dr) dr = 1;
  const c0 = Math.floor(chef.x), r0 = Math.floor(chef.z), other = k.chefs.find((c) => c !== chef);
  if (k.roomRole !== 'guest' && other && !other.hold && other.stun <= 0) {
    const dx = other.x - chef.x, dz = other.z - chef.z, dist = Math.hypot(dx, dz);
    if (dist > 0.35 && dist <= 3.6 && (dx * dc + dz * dr) / dist >= 0.42) {
      other.hold = h; chef.hold = null; chef.hand = null; markTouch(other.hold, other === k.chefs[1] ? 2 : 1);
      other.catchBoost = 2.5; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1;
      k.events.push({ t: 'catch', type: 'throw-catch', target: 'partner', bonus: 10, c: Math.floor(other.x), r: Math.floor(other.z), fromC: c0, fromR: r0, id: h.id || 'plate', chopped: !!h.chopped });
      return true;
    }
  }
  const ray = [];
  for (const step of [1, 2, 3, 4]) { const t = tileAt(k, c0 + dc * step, r0 + dr * step); if (!t || t.kind === 'deco') break; ray.push({ step, t }); }
  const byStep = (order) => order.map((s) => ray.find((x) => x.step === s)?.t).filter(Boolean);
  if (h.t === 'ing' || h.kind === 'ing') {
    for (const t of byStep([2, 3, 1, 4])) {
      if (t.kind === 'stove' && t.fire <= 0 && !t.onFire && t.item?.t === 'pot' && canAddToPot(t.item, h)) {
        addToPot(t.item, h); const need = cookNeed(k, t.item);
        t.item.prog = Math.min(need, t.item.prog + Math.max(1.2, need * 0.35));
        chef.hold = null; chef.hand = null; k.score += 3; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1;
        k.events.push({ t: 'throw-pot', type: 'throw-catch', target: 'pot', bonus: 8, c: t.c, r: t.r, fromC: c0, fromR: r0, id: h.id, chopped: !!h.chopped, count: t.item.items.length, need: potReadyCount(t.item) });
        return true;
      }
      if (t.fire <= 0 && !t.onFire && t.item?.t === 'plate' && addToPlate(t.item, h)) {
        chef.hold = null; chef.hand = null; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1;
        k.events.push({ t: 'throw-land', c: t.c, r: t.r, fromC: c0, fromR: r0, id: h.id, chopped: !!h.chopped }); return true;
      }
    }
  }
  for (const t of byStep([2, 3, 1, 4])) {
    if (t.fire > 0 || t.onFire || t.item) continue;
    if (t.kind === 'belt' || (t.kind === 'board' && (h.t === 'ing' || h.kind === 'ing') && !h.chopped && KR_INGREDIENTS[h.id]?.chop)) {
      t.item = h; t.prog = 0; chef.hold = null; chef.hand = null; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1;
      k.events.push({ t: 'throw-land', c: t.c, r: t.r, fromC: c0, fromR: r0, id: h.id || 'plate', chopped: !!h.chopped }); return true;
    }
  }
  const step3Tile = ray.find((x) => x.step === 3)?.t, landOrder = (step3Tile && !walkable(k, step3Tile)) ? [3, 4, 2, 1] : [3, 2, 1, 4];
  for (const t of byStep(landOrder)) {
    if (t.fire > 0 || t.onFire) continue;
    if (walkable(k, t)) {
      const land = !t.item ? t : findEmptyFloorNear(k, t.c, t.r, t.c > 6 ? 1 : t.c < 6 ? -1 : 0);
      if (land) {
        land.item = h; land.prog = 0; chef.hold = null; chef.hand = null; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1;
        k.events.push({ t: 'throw-floor', c: land.c, r: land.r, fromC: c0, fromR: r0, id: h.id || 'plate', chopped: !!h.chopped }); return true;
      }
    }
    if (['counter', 'board', 'belt'].includes(t.kind) && !t.item && hasAdjacentWalkable(k, t)) {
      t.item = h; t.prog = 0; chef.hold = null; chef.hand = null; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1;
      k.events.push({ t: 'throw-land', c: t.c, r: t.r, fromC: c0, fromR: r0, id: h.id || 'plate', chopped: !!h.chopped }); return true;
    }
    if (t.kind === 'trash' && (h.t === 'ing' || h.kind === 'ing') && t === ray.at(-1)?.t) {
      if (h.burnt || h.spoiled) krLevel.recycleCompost(k, h);
      chef.hold = null; chef.hand = null; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1; k.stats.thrownAway++;
      k.events.push({ t: 'trash', c: t.c, r: t.r, fromC: c0, fromR: r0 }); return true;
    }
  }
  const last = ray.at(-1)?.t;
  if (last && (last.kind === 'water' || (last.kind === 'gang' && k.drift?.apart))) {
    chef.hold = null; chef.hand = null; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1; k.stats.waterDrops = (k.stats.waterDrops || 0) + 1;
    k.events.push({ t: 'throw-water', c: last.c, r: last.r, fromC: c0, fromR: r0, id: h.id || 'plate', chopped: !!h.chopped }); return true;
  }
  const fallbackFloor = findDropFloorTile(k, chef);
  if (fallbackFloor) {
    fallbackFloor.item = h; fallbackFloor.prog = 0; chef.hold = null; chef.hand = null; k.throwHits = (k.throwHits || 0) + 1; k.stats.throws = (k.stats.throws || 0) + 1;
    k.events.push({ t: 'throw-floor', c: fallbackFloor.c, r: fallbackFloor.r, fromC: c0, fromR: r0, id: h.id || 'plate', chopped: !!h.chopped }); return true;
  }
  return false;
}

// 按住操作：切菜 / 菜盘主厨精修点缀 / 洗碗 / 灭火
function actStep(k, chef, dt) {
  if (chef.stun > 0) return;
  const bit = chefTouch(k, chef);
  if (chef.hold?.t === 'ext') {
    for (const t of k.tiles) {
      if ((t.fire <= 0 && !t.onFire) || Math.hypot(t.c + 0.5 - chef.x, t.r + 0.5 - chef.z) > 1.9) continue;
      t.fire = Math.max(0, (t.fire || 1) - dt / KR.fireHp);
      if (t.fire <= 0) { t.fire = 0; t.onFire = false; k.firesExtinguished = (k.firesExtinguished || 0) + 1; k.stats.extinguished++; k.events.push({ t: 'extinguish', type: 'fire-extinguished', bonus: 12, c: t.c, r: t.r }); }
    }
    return;
  }
  const t = facingTile(k, chef); if (!t || t.fire > 0 || t.onFire) return;
  if (t.kind === 'board' && !t.item && chef.hold?.t === 'ing' && !chef.hold.chopped && KR_INGREDIENTS[chef.hold.id]?.chop) { t.item = chef.hold; t.prog = 0; chef.hold = null; }
  if (t.kind === 'board' && t.item?.t === 'ing' && !t.item.chopped && KR_INGREDIENTS[t.item.id].chop) {
    t.prog += dt; markTouch(t.item, bit);
    if (t.prog >= KR.chop) { t.item.chopped = true; t.prog = 0; k.stats.chopped++; k.events.push({ t: 'chop' }); }
  } else if (t.kind === 'board' && t.item?.t === 'plate' && !t.item.dirty && t.item.items.length > 0 && !t.item.garnished) {
    t.prog += dt; markTouch(t.item, bit);
    if (t.prog >= KR.garnish) { t.item.garnished = true; t.prog = 0; k.stats.garnished = (k.stats.garnished || 0) + 1; k.events.push({ t: 'garnish', c: t.c, r: t.r }); }
  } else if (t.kind === 'sink' && t.dirty > 0) {
    t.prog += dt;
    if (t.prog >= KR.wash) { t.dirty--; t.clean++; t.prog = 0; k.stats.washed++; k.events.push({ t: 'wash' }); }
  }
}

function moveChef(k, chef, input, dt) {
  chef.stun = Math.max(0, chef.stun - dt); chef.dash = Math.max(0, chef.dash - dt); chef.dashCd = Math.max(0, chef.dashCd - dt);
  if (chef.catchBoost) chef.catchBoost = Math.max(0, chef.catchBoost - dt);
  let mx = chef.stun > 0 ? 0 : input?.mx || 0, mz = chef.stun > 0 ? 0 : input?.mz || 0;
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  if (len > 0.15) { chef.fx = mx; chef.fz = mz; }
  chef.moving = len > 0.15;
  if (input?.dash && chef.dashCd <= 0 && len > 0.15) { chef.dash = KR.dashTime; chef.dashCd = KR.dashCd; }
  const onIce = tileAt(k, Math.floor(chef.x), Math.floor(chef.z))?.kind === 'ice';
  const top = KR.speed * (chef.dash > 0 ? KR.dashMul : 1) * (chef.catchBoost > 0 ? 1.2 : 1), accel = onIce ? 2.6 : 28;
  chef.vx += (mx * top - chef.vx) * Math.min(1, accel * dt);
  chef.vz += (mz * top - chef.vz) * Math.min(1, accel * dt);
  for (const axis of ['x', 'z']) {
    const v = axis === 'x' ? chef.vx : chef.vz, nx = axis === 'x' ? chef.x + v * dt : chef.x, nz = axis === 'z' ? chef.z + v * dt : chef.z;
    if (!blockedAt(k, nx, nz)) { chef.x = nx; chef.z = nz; } else if (axis === 'x') chef.vx *= onIce ? -0.3 : 0; else chef.vz *= onIce ? -0.3 : 0;
  }
  chef.y = chef.z;
}

export const cookNeed = (k, pot) => (pot.items[0] === 'rice' ? KR.riceCook : KR.cookBase + KR.cookPer * pot.items.length) * k.mod.cook;
export const overLimit = (k) => (k.level.mech.includes('fire') ? KR.overFire : (k.level.n <= 3 ? 18 : KR.overSafe)) * k.mod.over;
function stepCooking(k, dt) {
  const multi = !!(k.coop || k.twoPlayer || k.partnerNet || k.shopRoom);
  const fireLevel = k.level.mech.includes('fire'), guardChef = !multi ? k.chefs[1 - k.active] : null, hasGuard = guardChef && STATIONED_SET.has(guardChef);
  const stoveMult = Math.max(0.5, Number(k.stoveSpeedMult) || (k.compostBuffTimer > 0 ? 1.12 : 1)), cookDt = dt * stoveMult;
  if (k.compostBuffTimer > 0) { k.compostBuffTimer = Math.max(0, Number((k.compostBuffTimer - dt).toFixed(4))); if (k.compostBuffTimer <= 0) k.stoveSpeedMult = 1.0; }
  if (k.dishwasherCooldown > 0) k.dishwasherCooldown = Math.max(0, Number((k.dishwasherCooldown - dt).toFixed(4)));
  for (const t of k.tiles) {
    if (t.kind !== 'stove' || t.item?.t !== 'pot' || t.onFire || t.fire > 0) continue;
    const pot = t.item; if (!pot.items.length || pot.burnt) continue;
    const need = cookNeed(k, pot);
    if (!isPotFull(pot)) {
      const warmCap = need * (pot.items.length / potReadyCount(pot)) * 0.72;
      if (pot.prog < warmCap) pot.prog = Math.min(warmCap, pot.prog + cookDt);
      pot.done = false; pot.over = 0; continue;
    }
    if (!pot.done) { pot.prog += cookDt; if (pot.prog >= need) { pot.done = true; pot.over = 0; pot._idleTickedFromZero = true; k.events.push({ t: 'cooked', c: t.c, r: t.r }); } continue; }
    if (k.isCamp) { pot.over = 0; continue; }
    const watched = hasGuard && Math.hypot(t.c + 0.5 - guardChef.x, t.r + 0.5 - guardChef.z) <= 1.85;
    pot.over += watched ? dt * 0.5 : dt;
    if (pot.over >= overLimit(k)) {
      pot.burnt = true; k.stats.burnt++; k.events.push({ t: 'burnt', c: t.c, r: t.r });
      if (fireLevel && t.fire <= 0) { t.fire = 1; t.onFire = true; k.stats.fires++; k.events.push({ t: 'fire', c: t.c, r: t.r }); }
    }
  }
  if (!fireLevel || k.isCamp) return;
  k.fireT += dt; if (k.fireT < KR.fireSpread) return;
  k.fireT = 0;
  for (const t of k.tiles.filter((x) => x.fire > 0)) {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => tileAt(k, t.c + dc, t.r + dr))
      .filter((n) => n && n.fire <= 0 && ['counter', 'board', 'stove', 'belt', 'plates'].includes(n.kind) && hasAdjacentWalkable(k, n));
    if (near.length && k.rand() < 0.7) { const n = near[Math.floor(k.rand() * near.length)]; n.fire = 1; n.onFire = true; k.stats.fires++; k.events.push({ t: 'fire', c: n.c, r: n.r }); }
  }
}

function flipBeltDirs(k) {
  const belts = k?.tiles?.filter((t) => t.kind === 'belt' && Array.isArray(t.dir)) || [];
  if (!belts.length) return false;
  const snap = belts.map((t) => ({ t, c: t.c, r: t.r, dir: [...t.dir] }));
  for (const b of snap) {
    const pred = snap.find((p) => p !== b && p.c + p.dir[0] === b.c && p.r + p.dir[1] === b.r);
    b.t.dir = pred ? [pred.c - b.c, pred.r - b.r] : [-b.dir[0], -b.dir[1]];
  }
  k._beltDirReversed = !k._beltDirReversed; return true;
}

function stepBelts(k, dt) {
  if (!k.level.mech.includes('belt')) return;
  const speedMult = Number(k.conveyorSpeedMult) || (k.conveyorMode === 'turbo' ? 1.6 : k.conveyorMode === 'reverse' ? -1.0 : 1.0);
  const wantRev = speedMult < 0 || k.conveyorMode === 'reverse';
  if (wantRev !== !!k._beltDirReversed) {
    flipBeltDirs(k);
    k.beltRev = wantRev;
    k.events.push({ t: 'belt-reverse', rev: wantRev, silent: true });
  }
  const allBelts = k.tiles.filter((t) => t.kind === 'belt');
  k.aboutToFall = allBelts.some(t => t.item?.t === 'ing' && tileAt(k, t.c + t.dir[0], t.r + t.dir[1])?.kind === 'trash');
  k.edgeIngredient = k.aboutToFall;
  const absSpeed = Math.max(0.1, Math.abs(speedMult));
  k.beltT += dt * absSpeed; if (k.beltT < KR.beltStep) return;
  k.beltT = absSpeed > 1.01 ? Math.max(0, k.beltT - KR.beltStep) : 0;
  const moved = new Set();
  for (const t of allBelts) {
    if (!t.item || moved.has(t.item)) continue;
    if (k.level.n === 11 && t.r === 2 && t.c >= 8 && t.item.t === 'plate' && !t.item.dirty && t.item.items?.length > 0) {
      if (deliver(k, t.item, t)) { k.stats.beltServed = (k.stats.beltServed || 0) + 1; t.item = null; t.prog = 0; continue; }
    }
    const n = tileAt(k, t.c + t.dir[0], t.r + t.dir[1]); if (!n) continue;
    if (n.kind === 'delivery') { if (t.item.t === 'plate' && deliver(k, t.item, n)) { k.stats.beltServed = (k.stats.beltServed || 0) + 1; t.item = null; t.prog = 0; } continue; }
    if (n.kind === 'trash') {
      const item = t.item;
      if (item.t === 'pot' || item.t === 'ext') continue;
      if (item.t === 'plate' || item.t === 'dirty') {
        for (let i = 0; i < (item.n || 1); i++) k.returns.push({ at: k.time + KR.plateReturn });
      } else k.stats.thrownAway++;
      t.item = null;
      t.prog = 0;
      continue;
    }
  }
  let progress = true;
  while (progress) {
    progress = false;
    for (const t of allBelts) {
      if (!t.item || moved.has(t.item)) continue;
      const n = tileAt(k, t.c + t.dir[0], t.r + t.dir[1]);
      if (n && (n.kind === 'belt' || n.kind === 'counter') && !n.item) { n.item = t.item; n.prog = 0; t.item = null; t.prog = 0; moved.add(n.item); progress = true; }
    }
  }
  const remaining = allBelts.filter((t) => t.item && !moved.has(t.item));
  if (remaining.length > 1) {
    const remSet = new Set(remaining), visited = new Set();
    for (const start of remaining) {
      if (visited.has(start)) continue;
      const chain = []; let cur = start;
      while (cur && remSet.has(cur) && !visited.has(cur)) {
        visited.add(cur); chain.push(cur);
        const nx = tileAt(k, cur.c + cur.dir[0], cur.r + cur.dir[1]); cur = (nx && nx.kind === 'belt') ? nx : null;
      }
      if (cur && chain.includes(cur)) {
        const cycle = chain.slice(chain.indexOf(cur));
        if (cycle.length > 1) {
          const snap = cycle.map((t, idx) => [cycle[(idx + 1) % cycle.length], t.item]);
          for (const [n, it] of snap) { n.item = it; n.prog = 0; moved.add(it); }
        }
      }
    }
  }
}

function issueOrder(k, recipe) {
  const canVip = k.orderSeq >= 2 && (k.orderSeq + 1) % 4 === 0 && !k.orders.some(o => o.vip);
  if (canVip) return KR.spawnVipOrder(k, recipe);
  const ord = decorateOrder({ id: ++k.orderSeq, recipe, left: k.level.orderTime, limit: k.level.orderTime });
  k.orders.push(ord);
  k.events.push({ t: 'order', recipe, resident: ord.resident, title: ord.title });
  return ord;
}

function seatNextGuests(k, dt) {
  // 同桌的票同时挂上，全部上齐或过期后才翻台。不同桌的零散交付不能拼成一次达成。
  if (k.table && k.orders.length) return;
  k.spawnT -= dt;
  if (k.spawnT > 0 || k.orders.length >= KR.maxOrders || k.time >= k.duration - 8) return;
  const list = k.level.recipes, first = Math.floor(k.rand() * list.length);
  if (k.table) {
    k.table.served = 0;
    k.table.helped = false;
    for (let i = 0; i < k.table.size; i++) issueOrder(k, list[(first + i) % list.length]);
    k.spawnT = (2 + k.rand()) * k.mod.spawn;
    return;
  }
  issueOrder(k, list[first]);
  k.spawnT = k.level.spawn * k.mod.spawn * (0.85 + k.rand() * 0.3);
}

function stepOrders(k, dt) {
  if (k.candyCd > 0) k.candyCd = Math.max(0, Number((k.candyCd - dt).toFixed(4)));
  if (k.isCamp) {
    for (const o of k.orders) o.left = o.limit;
    if (!k.orders.length) k.orders.push(decorateOrder({ id: ++k.orderSeq, recipe: k.level.recipes[0], left: 300, limit: 300 }));
  } else if (k.roomRole !== 'guest') {
    for (const o of k.orders) o.left -= dt;
    for (const o of k.orders.filter((x) => x.left <= 0)) {
      k.orders.splice(k.orders.indexOf(o), 1);
      k.failed++; k.combo = 0; k.stats.hotStreak = 0; k.score = Math.max(0, k.score - KR.failPenalty);
      k.events.push({ t: 'expire', recipe: o.recipe, orderId: o.id });
    }
    seatNextGuests(k, dt);
  }
  const plates = k.tiles.find((t) => t.kind === 'plates');
  for (const r of k.returns.filter((x) => x.at <= k.time)) {
    k.returns.splice(k.returns.indexOf(r), 1);
    if (plates) { if (k.level.mech.includes('sink')) plates.dirty++; else plates.clean++; }
  }
}

function steerBotTo(k, bot, targetTile, reach, dt, fast = false) {
  const adj = bestAdjFor(k, targetTile, reach.dist, bot);
  if (!adj) { bot.moving = false; return false; }
  let rem = KR.speed * (fast ? 1.85 : 1.18) * Math.max(0.016, dt);
  for (let iter = 0; iter < 12 && rem > 0.001; iter++) {
    const cur = tileAt(k, Math.floor(bot.x), Math.floor(bot.z));
    let wp = adj;
    if (cur && cur !== adj && reach.prev.has(adj)) while (reach.prev.get(wp) && reach.prev.get(wp) !== cur) wp = reach.prev.get(wp);
    const tx = wp.c + 0.5, tz = wp.r + 0.5, dx = tx - bot.x, dz = tz - bot.z, d = Math.hypot(dx, dz);
    if (wp === adj && d <= 0.26) {
      bot.x = tx; bot.z = tz; bot.y = tz; bot.fx = Math.sign(targetTile.c - adj.c); bot.fz = Math.sign(targetTile.r - adj.r);
      bot.moving = false; return true;
    }
    if (d <= 0.04) { bot.x = tx; bot.z = tz; bot.y = tz; continue; }
    const step = Math.min(rem, d), nx = bot.x + (dx / d) * step, nz = bot.z + (dz / d) * step;
    bot.fx = dx / d; bot.fz = dz / d;
    if (!blockedAt(k, nx, nz)) { bot.x = nx; bot.z = nz; }
    else if (!blockedAt(k, nx, bot.z)) bot.x = nx;
    else if (!blockedAt(k, bot.x, nz)) bot.z = nz;
    else { bot.moving = false; return false; }
    bot.y = bot.z; bot.moving = true; rem -= step;
    if (wp === adj && Math.hypot(adj.c + 0.5 - bot.x, adj.r + 0.5 - bot.z) <= 0.26) {
      bot.x = adj.c + 0.5; bot.z = adj.r + 0.5; bot.y = bot.z; bot.fx = Math.sign(targetTile.c - adj.c); bot.fz = Math.sign(targetTile.r - adj.r);
      bot.moving = false; return true;
    }
  }
  return false;
}

const handled = item => (getTouch(item) & BY_PLAYER) !== 0;
const partnerTasks = new WeakMap();
const chefActivity = new WeakMap();

// 交付时依据盘中实物匹配订单。玩家刚切到下一张票，已经端起的成品仍属于上一单。
function servingOrder(k, chef) {
  const dish = chef.hold;
  return dish?.t === 'plate' && dish.items?.length ? matchOrder(k, dish) : null;
}

function currentPartnerPlan(k, chef, order = focusedOrder(k)) {
  const prior = partnerTasks.get(chef);
  if (!prior || prior.time <= k.time || prior.order !== order || prior.role !== k.assistantRole) return null;
  const { plan } = prior;
  if (prior.tiles !== k.tiles || prior.hold !== chef.hold || prior.item !== plan?.tile.item) return null;
  if (plan && plan.orderId !== (servingOrder(k, chef) || order)?.id) return null;
  return prior;
}

function servicePlan(k, chef, graph, ai = false, direct = false) {
  const live = ai && k.aiPartnerActive && !direct;
  const prep = live && k.assistantRole === 'prep';
  const peer = k.chefs.find(c => c !== chef);
  const reserve = kitchenStep(peer)?.tile || (!ai && !k.coop && k.aiPartnerEnabled && currentPartnerPlan(k, peer)?.plan?.tile);
  const near = ai && !direct ? facingTile(k, peer) : null;
  const working = !live || !!peer.hold || !!peer.act || (chefActivity.get(peer) || 0) + 1.6 > k.time;
  const costs = new Map();
  const reach = t => {
    if (costs.has(t)) return costs.get(t);
    const adj = bestAdjFor(k, t, graph.dist, chef);
    const d = adj ? graph.dist.get(adj) + Math.hypot(chef.x - adj.c - .5, chef.z - adj.r - .5) * .25 : Infinity;
    costs.set(t, d);
    return d;
  };
  const peerTile = t => {
    if (t.kind === 'stove' || t.kind === 'crate') return false;
    if (t === reserve) return true;
    if (t.kind === 'board' && peer.act && t === facingTile(k, peer)) return true;
    if (t.kind === 'counter' || t.kind === 'belt') return false;
    return ai && !direct && working && (t === near || Math.hypot(t.c + .5 - peer.x, t.r + .5 - peer.z) < 1.15);
  };
  const blocked = t => peerTile(t) || (ai && !live && !direct && !k.stats.chopped &&
    (t.kind === 'belt' || (k.level.n === 7 && t.kind === 'stove')));
  const mayPrep = (n, p) => {
    if (n.missing === 1 && reserve?.kind === 'crate' && reserve.ing === n.id) return false;
    if (!ai) return true;
    if (!live || !p.order || k.time < 1.8) return false;
    const started = p.needs.some(x => handled(x.pot) || x.loose.some(handled) || x.plated);
    if (n.id === 'rice' && !started) return false;
    if (prep) return true;
    if (n.amount === 3) {
      if (handled(n.pot) || n.loose.some(handled)) return true;
      return n.inside + n.loose.length < (k.level.n === 1 ? 2 : 1);
    }
    return p.needs.indexOf(n) === 1 || started;
  };
  // 副厨可以先备料；默认接力时须有玩家亲手加工的原料、锅或盘子，才能接管装盘与交单。
  const canPlate = (plate, needs) => !ai || direct || (live && !prep && (handled(plate) ||
    needs.some(n => handled(n.pot) || n.loose.some(handled))));
  const allowFinish = plate => !live || (!prep && handled(plate));
  const progress = kitchenProgress(k);
  const peerPlating = reserve && (reserve.kind === 'plates' || reserve.kind === 'sink' && reserve.clean || reserve.item?.t === 'plate');
  const plan = kitchenTask(k, chef, { ai, reach, blocked, mayPrep, canPlate, allowFinish, peerPlating }, progress);
  return plan && { ...plan, orderId: (servingOrder(k, chef) || progress.order)?.id };
}

export function krServiceTask(k, index = k.active) {
  const chef = k.chefs[index];
  if (!chef || k.isCamp || k.shopRoom) return null;
  if (k.partnerNet && !k.orders.length) return null;
  if (!k.coop && index !== k.active) {
    if (!k.aiPartnerEnabled || chef.stun > 0) return null;
    return currentPartnerPlan(k, chef)?.plan || null;
  }
  if (!k.orders.length && k.level.recipes.length > 1 && !chef.hold) return null;
  return kitchenStep(chef) || servicePlan(k, chef, kitchenReach(k, chef));
}

// 后背抵住窄道时，闲置副厨往空地让一个身位，不挤走正在切菜或装盘的玩家。
function yieldCounter(k, bot, dt) {
  const player = k.chefs[k.active];
  if (!player.moving || Math.hypot(player.x - bot.x, player.z - bot.z) > .83) return;
  const here = tileAt(k, Math.floor(bot.x), Math.floor(bot.z));
  const next = nearestFloor(k, bot.x, bot.z, t => t === here ||
    Math.hypot(t.c + .5 - player.x, t.r + .5 - player.z) < .95);
  if (!next) return;
  const dx = next.c + .5 - bot.x, dz = next.r + .5 - bot.z;
  const ratio = Math.min(1, KR.speed * dt / Math.max(.01, Math.hypot(dx, dz)));
  if (!blockedAt(k, bot.x + dx * ratio, bot.z)) bot.x += dx * ratio;
  if (!blockedAt(k, bot.x, bot.z + dz * ratio)) bot.z += dz * ratio;
  bot.y = bot.z;
  bot.moving = true;
}

function partnerWork(k, bot, dt, direct) {
  if (bot.hand && !bot.hold) bot.hold = bot.hand;
  bot.hand = null;
  if (bot.hold && !bot.hold.t && bot.hold.kind) bot.hold.t = bot.hold.kind;
  const ft = facingTile(k, bot);
  const stay = !bot.hold && STATIONED_SET.has(bot) && ft?.kind === 'board' && !(ft.fire > 0) &&
    ((ft.item?.t === 'ing' && !ft.item.chopped && KR_INGREDIENTS[ft.item.id]?.chop) ||
    (ft.item?.t === 'plate' && !ft.item.dirty && ft.item.items?.length > 0 && !ft.item.garnished));
  bot.act = false;
  if (stay) {
    bot.moving = false;
    bot.act = true;
    if (direct) actStep(k, bot, dt);
    return true;
  }
  const graph = kitchenReach(k, bot);
  const order = focusedOrder(k);
  const cached = !direct && currentPartnerPlan(k, bot, order);
  const plan = cached ? cached.plan : servicePlan(k, bot, graph, true, direct);
  if (!cached) {
    partnerTasks.set(bot, { plan, order, item: plan?.tile.item, hold: bot.hold, role: k.assistantRole, time: k.time + .12, tiles: k.tiles });
  }
  if (!plan) { bot.moving = false; if (k.aiPartnerActive) yieldCounter(k, bot, dt); return false; }
  const t = plan.tile;
  if (!steerBotTo(k, bot, t, graph, dt, direct)) return true;
  if (plan.action === 'wait') { yieldCounter(k, bot, dt); return true; }
  if (plan.action === 'pour' && !t.item?.done) return true;
  if (plan.action === 'act') {
    bot.act = true;
    const prev = k.stats.washed;
    actStep(k, bot, dt * (t.kind === 'sink' ? (direct ? 2.8 : 1.15) : .95));
    if (k.stats.washed > prev) {
      k.stats.partnerWashed = (k.stats.partnerWashed || 0) + 1;
      k.stats.aiHelped++;
    }
    return true;
  }
  partnerTasks.delete(bot);
  k._botDelivering = t.kind === 'delivery';
  const picked = pickPut(k, bot);
  k._botDelivering = false;
  if (!picked) return false;
  k.stats.aiHelped++;
  if (t.kind === 'delivery') k.events.push({ t: 'partner-deliver', type: 'partner-assist', role: 'deliver', partner: true, text: '副厨已帮忙出餐', c: t.c, r: t.r });
  return true;
}

function stepPartner(k, dt = 0.05, forceAssist = false, directCall = false) {
  if (!k || k.isCamp || k.coop || k.twoPlayer || k.partnerNet || k.shopRoom || (!directCall && k.aiPartnerEnabled === false)) return false;
  let assisted = false;
  const sink = k.tiles?.find((t) => t.kind === 'sink'), plates = k.tiles?.find((t) => t.kind === 'plates');
  const activeChef = k.chefs?.[k.active || 0], playerFacing = activeChef ? facingTile(k, activeChef) : null;
  const activeAtSink = activeChef && playerFacing?.kind === 'sink' && activeChef.act;
  const tileDirty = (sink?.dirty || 0) + (plates?.dirty || 0), propDirty = Number(k.dirtyPlates) || 0;
  if (Math.max(propDirty, tileDirty) >= 2 && !activeAtSink) {
    k._dirtySitT = (k._dirtySitT || 0) + dt;
    if (directCall || k.partnerAssist || propDirty >= 2 || k._dirtySitT >= 0.45) {
      if (plates?.dirty > 0 && sink) { sink.dirty += plates.dirty; plates.dirty = 0; }
      k._partnerWashProg = (k._partnerWashProg || 0) + dt * (directCall ? 1.0 : KR.assistRate);
      if (k._partnerWashProg >= KR.wash || (directCall && dt >= 0.4)) {
        const count = Math.max(1, Math.floor(k._partnerWashProg / KR.wash) || 1);
        k._partnerWashProg = Math.max(0, k._partnerWashProg - count * KR.wash);
        for (let i = 0; i < count; i++) {
          if (sink && sink.dirty > 0) { sink.dirty--; sink.clean = (sink.clean || 0) + 1; sink.prog = 0; }
          else if (plates && plates.dirty > 0) { plates.dirty--; plates.clean = (plates.clean || 0) + 1; }
          if (k.dirtyPlates > 0) k.dirtyPlates--;
          k.cleanPlates = (k.cleanPlates || 0) + 1;
          if (k.stats) { k.stats.washed = (k.stats.washed || 0) + 1; k.stats.partnerWashed = (k.stats.partnerWashed || 0) + 1; k.stats.aiHelped = (k.stats.aiHelped || 0) + 1; }
        }
        k.events?.push({ t: 'wash', type: 'partner-assist', role: 'wash', partner: true, c: sink?.c ?? plates?.c, r: sink?.r ?? plates?.r });
        assisted = true;
      }
    }
  } else k._dirtySitT = 0;
  const bot = k.aiPartnerEnabled !== false ? k.chefs?.[1 - (k.active || 0)] : null;
  if (bot && bot.stun <= 0 && Array.isArray(k.tiles)) assisted = partnerWork(k, bot, dt, directCall) || assisted;
  if (Array.isArray(k.tiles)) {
    const lim = overLimit(k);
    for (const t of k.tiles) {
      const pot = (t.kind === 'stove' && !t.onFire && !(t.fire > 0) && t.item?.t === 'pot') ? t.item : null;
      if (!pot || !pot.done || pot.burnt || pot.over < lim * 0.7) continue;
      if (forceAssist || k.partnerAssist || !k.level?.mech?.includes('fire') || !pot._idleTickedFromZero) {
        pot.over = Math.min(pot.over, lim * 0.15); pot._idleTickedFromZero = true;
        if (k.stats) { k.stats.partnerSaved = (k.stats.partnerSaved || 0) + 1; k.stats.aiHelped = (k.stats.aiHelped || 0) + 1; }
        k.events?.push({ t: 'partner-guard', type: 'partner-assist', role: 'guard-pot', c: t.c, r: t.r });
        assisted = true;
      }
    }
  }
  if (directCall && (k.candyStock ?? 0) > 0 && (k.candyCd || 0) <= 0 && Array.isArray(k.orders)) {
    const urgent = k.orders.find((o) => o.left > 1.2 && (o.left / (o.limit || 80)) < 0.28);
    if (urgent && givePatienceCandy(k, urgent.id).ok) { if (k.stats) k.stats.aiHelped = (k.stats.aiHelped || 0) + 1; assisted = true; }
  }
  return assisted;
}

function stepMechanics(k, dt) {
  if (k.drift) {
    const d = k.drift, D = KR.drift, cycle = D.together + D.apart;
    d.t = (d.t + dt) % cycle;
    const warn = d.t >= D.together - D.warn && d.t < D.together;
    if (warn && !d.warned) { d.warned = true; k.events.push({ t: 'drift-warn' }); }
    const apart = d.t >= D.together;
    if (apart && !d.apart) {
      d.apart = true;
      for (const ch of k.chefs) if (tileAt(k, Math.floor(ch.x), Math.floor(ch.z))?.kind === 'gang') { const f = nearestFloor(k, ch.x, ch.z); if (f) { ch.x = f.c + 0.5; ch.z = f.r + 0.5; } }
      for (const t of k.tiles) if (t.kind === 'gang' && t.item) { const dst = findEmptyFloorNear(k, t.c, t.r); if (dst) dst.item = t.item; t.item = null; }
      k.events.push({ t: 'drift-apart' });
    } else if (!apart && d.apart) { d.apart = false; d.warned = false; k.events.push({ t: 'drift-join' }); }
  }
  if (k.cart) {
    const c = k.cart, C = KR.cart, row = k.level.cartRow; c.t += dt;
    const phase = c.t % C.period;
    if (phase >= C.period - C.travel - C.warn && phase < C.period - C.travel && !c.warned) { c.warned = true; k.events.push({ t: 'cart-warn' }); }
    c.running = phase >= C.period - C.travel;
    if (c.running) {
      c.x = -1 + ((phase - (C.period - C.travel)) / C.travel) * (k.cols + 2);
      for (const ch of k.chefs) {
        if (Math.floor(ch.z) !== row || Math.abs(ch.x - c.x) > 0.9 || ch.stun > 0) continue;
        const f = nearestFloor(k, ch.x, ch.z, (t) => t.r === row);
        if (f) { ch.x = f.c + 0.5; ch.z = f.r + 0.5; }
        ch.stun = 0.8; k.stats.knocked++; k.events.push({ t: 'knocked' });
      }
    } else { c.x = -2; if (phase < 0.5) c.warned = false; }
  }
  if (k.shift && !k.shift.done) {
    const at = k.duration / 2;
    if (k.time >= at - KR.shiftWarn && !k.shift.warned) { k.shift.warned = true; k.events.push({ t: 'shift-warn' }); }
    if (k.time >= at) shiftKitchen(k);
  }
}

// 厨房改造：换成 mapB；各工位里的东西按种类与阅读顺序搬到新位置，台面与地板上的东西放到空台面或地板
export function shiftKitchen(k) {
  if (!k.level.mapB || k.shift?.done) return;
  const old = k.tiles, next = buildTiles(k.level.mapB), byKind = (tiles, kind) => tiles.filter((t) => t.kind === kind);
  for (const kind of ['board', 'stove', 'plates', 'sink']) {
    const from = byKind(old, kind), to = byKind(next, kind);
    from.forEach((t, i) => { const d = to[i]; if (!d) return; d.item = t.item; d.prog = t.prog; d.fire = t.fire; if ('clean' in t) { d.clean = t.clean; d.dirty = t.dirty; } });
  }
  if (k.chefs.some((ch) => ch.hold?.t === 'ext')) for (const t of next) if (t.ch === 'E' && t.item?.t === 'ext') t.item = null;
  const loose = old.filter((t) => ['counter', 'belt', 'floor', 'ice', 'gang'].includes(t.kind) && t.item && t.item.t !== 'ext').map((t) => t.item);
  k.tiles = next;
  for (const t of next) {
    if (!loose.length || t.item) continue;
    if ((t.kind === 'counter' && t.c > 0 && t.c < KR_COLS - 1 && t.r > 0 && t.r < KR_ROWS - 1 && hasAdjacentWalkable(k, t)) || walkable(k, t)) t.item = loose.shift();
  }
  for (const ch of k.chefs) if (blockedAt(k, ch.x, ch.z)) { const f = nearestFloor(k, ch.x, ch.z); if (f) { ch.x = f.c + 0.5; ch.z = f.r + 0.5; } }
  if (k.shift) k.shift.done = true;
  k.events.push({ t: 'shift' });
}

// 只有玩家主动按键且规则没有发过专门提示时才解释原因，自动移动与副厨不触发提示。
function manualAttempt(k, chef, i, action, manual) {
  const count = k.events.length;
  if (action(k, chef) || !manual || k.events.length !== count) return;
  const tile = facingTile(k, chef);
  const reason = chef.stun > 0 ? 'stun' : action === throwItem ? 'throw' : 'pick';
  k.events.push({ t:'action-blocked', reason, i, c:tile?.c, r:tile?.r });
}

export function stepKitchen(k, dt, inputs = []) {
  k.time += dt;
  const twoP = !!(k.coop || k.twoPlayer), multi = twoP || !!(k.partnerNet || k.shopRoom);
  if (twoP) k.stats.playedTogether = true;
  k.chefs.forEach((chef, i) => {
    const isControlled = twoP || i === k.active;
    const manual = isControlled ? (inputs[twoP ? i : 0] || {}) : null;
    const input = kitchenStepInput(k, chef, manual, facingTile);
    if (input && (input.mx || input.mz || input.pick || input.act || input.dash || input.throw)) chefActivity.set(chef, k.time);
    moveChef(k, chef, input, dt);
    if (input?.pick) manualAttempt(k, chef, i, pickPut, manual?.pick);
    if (input?.throw) manualAttempt(k, chef, i, throwItem, manual?.throw);
    chef.act = !!input?.act;
    if (chef.act) actStep(k, chef, dt);
    else if (!multi && !isControlled && STATIONED_SET.has(chef)) actStep(k, chef, dt * KR.assistRate);
  });
  // 两位厨师互相推开，冲刺时带有胡闹厨房式碰撞弹开冲量
  const [a, b] = k.chefs, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
  if (k.roomRole !== 'guest' && d > 0 && d < KR.radius * 2) {
    // 窄道跟做时以小步侧让，避免一次挤退超过行走距离。手动跑动和冲刺仍保留原碰撞。
    const passing = !a.dash && !b.dash && (kitchenStep(a) || kitchenStep(b) ||
      (k.aiPartnerActive && partnerTasks.get(k.chefs[1 - k.active])?.plan));
    const push = Math.min((KR.radius * 2 - d) / 2, passing ? dt * .45 : Infinity), ux = dx / d, uz = dz / d;
    if (!blockedAt(k, a.x - ux * push, a.z - uz * push)) { a.x -= ux * push; a.z -= uz * push; }
    if (!blockedAt(k, b.x + ux * push, b.z + uz * push)) { b.x += ux * push; b.z += uz * push; }
    if (a.dash > 0 && b.dash <= 0) { b.vx += ux * 4.2; b.vz += uz * 4.2; }
    else if (b.dash > 0 && a.dash <= 0) { a.vx -= ux * 4.2; a.vz -= uz * 4.2; }
  }
  const hasInput = k.chefs.some(kitchenStep) || inputs.some((inp) => inp && (inp.mx || inp.mz || inp.pick || inp.act || inp.dash || inp.throw));
  const guardChef = !multi ? k.chefs[1 - k.active] : null;
  stepCooking(k, dt); stepPartner(k, dt, hasInput || (guardChef && STATIONED_SET.has(guardChef)));
  stepBelts(k, dt); stepOrders(k, dt); stepMechanics(k, dt);
  if (k.isCamp) syncCampFlags(k);
  checkStageTrial(k);
}

function syncCampFlags(k) {
  const f = k.campFlags; if (!f) return;
  if (k.chefs.some((c) => c.hold?.t === 'ing') || k.stats.chopped > 0) f.tookIng = true;
  if (k.stats.chopped > 0) f.chopped = true;
  if (k.tiles.some((t) => t.kind === 'stove' && t.item?.t === 'pot' && t.item.items.length >= 3)) f.pot3 = true;
  // 每个勾选都必须对应玩家实际完成的教学动作。送出一道菜只代表最后一步，不能反向把未做过的工序一起判定完成。
  if (k.chefs.some((c) => c.hold?.t === 'plate' && c.hold.items.length > 0) || k.tiles.some((t) => t.item?.t === 'plate' && t.item.items.length > 0)) f.plated = true;
  if (k.chefs.some((c) => c.hold?.t === 'plate' && c.hold.items.length >= 2) || k.tiles.some((t) => t.item?.t === 'plate' && t.item.items.length >= 2)) f.combined = true;
  if ((k.stats.garnished || 0) > 0) f.garnished = true;
  if ((k.stats.throws || 0) > 0 || k.tiles.some((t) => t.c >= 6 && t.item && t.kind !== 'stove') || k.chefs[1]?.hold != null) f.passed = true;
  if (k.active === 1 || k.coop) f.switched = true;
  if ((k.stats.washed || 0) > 0) f.washed = true;
  if (k.beltRev !== undefined || (k.stats.beltServed || 0) > 0) f.beltRev = true;
  if ((k.stats.extinguished || 0) > 0) f.extinguished = true;
  if ((k.stats.thrownAway || 0) > 0) f.trashed = true;
  if (k.momoUsed) f.momoUsed = true;
}

export function krCampStatus(k) {
  if (!k?.isCamp) return null;
  syncCampFlags(k);
  const f = k.campFlags, rawSteps = k.level.steps || [];
  const doneFlags = k.campId === 1 ? [f.tookIng, f.chopped, f.pot3, k.served >= 1]
    : k.campId === 2 ? [f.chopped, f.combined, f.garnished, k.served >= 1]
      : k.campId === 3 ? [f.chopped, f.passed, f.switched, k.served >= 1]
        : k.campId === 4 ? [f.washed, f.beltRev, f.plated, k.served >= 1]
          : k.campId === 5 ? [f.extinguished, f.trashed, f.momoUsed, k.served >= 1 && f.extinguished]
            : rawSteps.map((_, i) => i < rawSteps.length - 1 ? f.chopped : k.served >= 1);
  const steps = rawSteps.map((text, i) => ({ index: i + 1, text, done: !!doneFlags[i] }));
  const activeIdx = steps.findIndex((s) => !s.done), idx = activeIdx === -1 ? steps.length - 1 : activeIdx;
  return { campId: k.campId, title: k.level.title, name: k.level.name, steps, activeIndex: idx, activeStep: steps[idx] || null, done: steps.every((s) => s.done) };
}

export function krGuideTarget(k) { return krLevel.guideTarget(k, { walkable, hasAdjacentWalkable, matchOrder, tileAt }); }
export function krTrialStatus(k) {
  const tr = k?.trial || krStageTrial(k?.level?.n || 1); if (!tr) return null;
  const st = k.stats || {}, map = { served: k.served, synergy: st.synergy || 0, washed: st.washed || 0, bestCombo: k.bestCombo || 0, throws: st.throws || 0, safeServed: (st.burnt || 0) === 0 ? k.served : 0, dodgeServed: (st.knocked || 0) === 0 ? k.served : 0, beltServed: st.beltServed || 0 };
  const cur = map[tr.metric] || 0, done = !!k.trialDone || cur >= tr.target;
  return { id: tr.id, title: tr.title, cur: Math.min(tr.target, cur), target: tr.target, reward: tr.reward, done };
}
function checkStageTrial(k) {
  if (!k || k.isCamp || k.roomRole === 'guest' || k.trialDone) return false;
  const st = krTrialStatus(k); if (!st?.done) return false;
  k.trialDone = true; k.score += st.reward; k.events.push({ t: 'trial-done', title: st.title, reward: st.reward }); return true;
}
export function switchChef(k) {
  if (!k.coop && !k.twoPlayer && ((!k.partnerNet && !k.shopRoom) || k.roomRole === 'host')) {
    k.chefs.forEach(stopKitchenStep);
    if (k.chefs[k.active]) STATIONED_SET.add(k.chefs[k.active]);
    k.active = 1 - k.active;
    if (k.chefs[k.active]) { STATIONED_SET.delete(k.chefs[k.active]); k.chefs[k.active].moving = false; }
    if (k.stats) k.stats.switches = (k.stats.switches || 0) + 1;
    if (k.campFlags) k.campFlags.switched = true;
    k.events.push({ t: 'switch', active: k.active });
  }
}
export function reverseBelts(k) {
  if (!k?.level?.mech?.includes('belt') || !k.tiles.some(t => t.kind === 'belt')) return false;
  krLevel.evalConveyorShift(k, k.beltRev ? 'normal' : 'reverse');
  if (k.beltRev !== !!k._beltDirReversed) flipBeltDirs(k);
  if (k.campFlags) k.campFlags.beltRev = true;
  k.events.push({ t: 'belt-reverse', rev: !!k.beltRev }); return true;
}
// 大喵帮厨：案板上的生食材全部切好、煮好的锅重新计糊锅时间、脏盘全部洗净，所有订单加 8 秒
export function momoHelp(k) {
  let n = 0;
  for (const t of k.tiles) {
    if (t.kind === 'board' && t.item?.t === 'ing' && !t.item.chopped && KR_INGREDIENTS[t.item.id].chop) { t.item.chopped = true; t.prog = 0; n++; k.stats.chopped++; }
    if (t.kind === 'stove' && t.item?.t === 'pot' && t.item.done && !t.item.burnt) t.item.over = 0;
    if ((t.kind === 'plates' || t.kind === 'sink') && t.dirty > 0) { t.clean += t.dirty; k.stats.washed += t.dirty; t.dirty = 0; t.prog = 0; }
  }
  for (const o of k.orders) o.left = Math.min(o.limit, o.left + 8);
  k.momoUsed = true; if (k.campFlags) k.campFlags.momoUsed = true;
  k.events.push({ t: 'momo', chopped: n }); return true;
}
export function drainEvents(k) { const e = k.events; k.events = []; return e; }
