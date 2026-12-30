// 星梦海湾游乐园：经营运行规则、商铺稳定 UID 统计（SSOT）、v2 财务账本与设施生命周期校验、运营态规范化。
// 纯函数模块：零 DOM/Three/core 依赖，严格遵循单向 DAG，仅供 park-crowd.js 与 seaside-park.js 上层消费。
import {
  STAFF_ROLES, SHOP_CONDIMENTS as CATALOG_SHOP_CONDIMENTS,
  PARK_CHALLENGES, PARK_COMPANIONS, PARK_LOANS, loanOf,
  normalizeStaffList, validStaffList,
  normalizeStaffroomAddons, validStaffroomAddons,
  normalizeDamagedScenery, validDamagedScenery,
  normalizeCareerClaims, validCareerClaims,
  normalizeCustomRosters, validCustomRosters,
} from './park-ops-catalog.js';
export { PARK_LOANS, loanOf };
import { TRACK_KINDS, evalTrackAirtimeAndGForce } from './park-tracks.js';
import {
  PARK_RADIUS, RIDE_SEQUENCES, PARK_LAYOUT, MOVABLE_RIDE_IDS,
  RIDE_LIVERIES, PARK_WEATHERS, rideSpot,
} from './park-scenery.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const isDict = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));

const RIDE_IDS = Object.freeze([...MOVABLE_RIDE_IDS, ...TRACK_KINDS]);
const RIDE_ID_SET = new Set(RIDE_IDS);
const isRideId = (id) => RIDE_ID_SET.has(id);
const SEQ_IDS = RIDE_SEQUENCES.map((s) => s.id);
const STAFF_IDS = STAFF_ROLES.map((s) => s.id);
const LIVERY_IDS = RIDE_LIVERIES.map((l) => l.id);
const WEATHER_IDS = PARK_WEATHERS.map((w) => w.id);
const CHALLENGE_IDS = PARK_CHALLENGES.map((c) => c.id);
const COMPANION_IDS = PARK_COMPANIONS.map((c) => c.id);

// —— 1. 稳定景物 UID 与商铺统计 SSOT ——

export function sceneryUid(entry) {
  if (!Array.isArray(entry) || !entry[0]) return '';
  const gx10 = Math.round((Number(entry[1]) || 0) * 10);
  const gz10 = Math.round((Number(entry[2]) || 0) * 10);
  return 'sc_' + entry[0] + '_' + gx10 + '_' + gz10;
}

export function shopStatOf(crowd, park, idx) {
  if (!crowd || !Number.isInteger(idx) || idx < 0) return null;
  const entry = park?.scenery?.[idx];
  const uid = entry ? sceneryUid(entry) : '';
  if (uid && crowd.shopStatsByUid?.[uid]) return crowd.shopStatsByUid[uid];
  return crowd.shopStats?.[idx] || null;
}

// 同步写入 shopStatsByUid[uid] 与 shopStats[idx] 同一引用，确保外部读写兼容
export function ensureShopStat(crowd, park, idx) {
  if (!crowd || !Number.isInteger(idx) || idx < 0) return null;
  const stats = (crowd.shopStats ||= {});
  const byUid = (crowd.shopStatsByUid ||= {});
  const entry = park?.scenery?.[idx];
  const uid = entry ? sceneryUid(entry) : '';
  const existing = (uid && byUid[uid]) || stats[idx];
  const stat = isDict(existing) ? existing : { sales: 0, rev: 0, profit: 0, dirt: 0 };
  if (uid) byUid[uid] = stat;
  stats[idx] = stat;
  return stat;
}

function remapVisitorShopSlot(v, idxKey, uidKey, idKey, idxByUid, list, removedIdx) {
  const idx = v[idxKey];
  const uid = v[uidKey];
  if (Number.isInteger(removedIdx) && idx === removedIdx) {
    v[idxKey] = null;
    v[uidKey] = null;
    if (idKey) v[idKey] = null;
    return;
  }
  if (uid && idxByUid.has(uid)) {
    v[idxKey] = idxByUid.get(uid);
    return;
  }
  if (Number.isInteger(idx)) {
    const nextIdx = (Number.isInteger(removedIdx) && idx > removedIdx) ? idx - 1 : idx;
    v[idxKey] = nextIdx;
    v[uidKey] = list[nextIdx] ? sceneryUid(list[nextIdx]) : null;
    if (!v[uidKey] && idKey) v[idKey] = null;
    return;
  }
  v[idxKey] = null;
  v[uidKey] = null;
  if (idKey) v[idKey] = null;
}

export function syncShopRemoved(crowd, park, removedEntry, removedIdx) {
  if (!crowd || typeof crowd !== 'object') return;
  const list = Array.isArray(park?.scenery) ? park.scenery : [];
  const idxByUid = new Map();
  for (let i = 0; i < list.length; i++) {
    const uid = sceneryUid(list[i]);
    if (uid && !idxByUid.has(uid)) idxByUid.set(uid, i);
  }
  const removedUid = removedEntry ? sceneryUid(removedEntry) : '';
  const prevStats = isDict(crowd.shopStats) ? crowd.shopStats : {};
  const byUid = isDict(crowd.shopStatsByUid) ? crowd.shopStatsByUid : (crowd.shopStatsByUid = {});
  if (removedUid && !idxByUid.has(removedUid)) delete byUid[removedUid];

  const nextStats = {};
  for (let i = 0; i < list.length; i++) {
    const uid = sceneryUid(list[i]);
    if (!uid) continue;
    const oldIdx = (Number.isInteger(removedIdx) && removedIdx >= 0 && i >= removedIdx) ? i + 1 : i;
    const stat = byUid[uid] || (oldIdx !== removedIdx ? prevStats[oldIdx] : null);
    if (isDict(stat)) {
      byUid[uid] = stat;
      nextStats[i] = stat;
    }
  }
  crowd.shopStats = nextStats;

  for (const v of (Array.isArray(crowd.visitors) ? crowd.visitors : [])) {
    if (!isDict(v)) continue;
    if (v.shopUid || Number.isInteger(v.shopIdx)) {
      remapVisitorShopSlot(v, 'shopIdx', 'shopUid', 'shopId', idxByUid, list, removedIdx);
    }
    if (v.avoidShopUid || Number.isInteger(v.avoidShopIdx)) {
      remapVisitorShopSlot(v, 'avoidShopIdx', 'avoidShopUid', null, idxByUid, list, removedIdx);
    }
  }
}

// —— 2. v2 前向兼容可选账本、生命周期与 ops 规范化 ——

const STAR_THRESHOLDS = [0, 60, 180, 360, 640];
const RIDE_UNLOCK_RULES = Object.freeze({
  carousel: [1, 1], balloon: [1, 1], teacup: [2, 1], pirate: [2, 1], swan: [2, 2],
  ferris: [3, 1], swing: [3, 3], flume: [3, 1], bumper: [4, 4], coaster: [4, 1],
});
const parkStarOf = (park) => STAR_THRESHOLDS.filter((n) => (park?.earned || 0) >= n).length;
const parkZoneOf = (park) => clamp(Math.floor(Number(park?.zone) || 1), 1, 4);
const unlockedRidesOf = (park) => {
  const star = parkStarOf(park), zone = parkZoneOf(park);
  return RIDE_IDS.filter((id) => {
    const [reqStar, reqZone] = RIDE_UNLOCK_RULES[id] || [1, 1];
    return (reqZone > 1 && zone >= reqZone) || star >= reqStar;
  });
};

export const FIN_KEYS = Object.freeze([
  'rideIncome', 'shopIncome', 'gateIncome', 'cogsCost', 'staffCost',
  'upkeepCost', 'marketingCost', 'refundCost', 'loanInterest', 'loanBalance', 'days',
]);
const FIN_ALL_KEYS = new Set([...FIN_KEYS, 'loanRate']);
const RIDE_LIFE_KEYS = new Set(['ageDays', 'builtDay', 'prestigeBonus', 'breakdownRisk', 'lastMaintDay', 'certLeft']);

export function createFinanceLedger() {
  return { rideIncome: 0, shopIncome: 0, gateIncome: 0, cogsCost: 0, staffCost: 0, upkeepCost: 0, marketingCost: 0, refundCost: 0, loanInterest: 0, loanBalance: 0, days: 0, loanRate: 0 };
}

export function normalizeFinanceLedger(raw) {
  if (!isDict(raw)) return null;
  const out = createFinanceLedger();
  let hasNonZero = false;
  for (const k of FIN_KEYS) {
    const v = Number.isSafeInteger(raw[k]) && raw[k] >= 0
      ? raw[k]
      : (Number.isFinite(raw[k]) && raw[k] > 0 ? Math.min(Number.MAX_SAFE_INTEGER, Math.round(raw[k])) : 0);
    out[k] = v;
    if (v > 0) hasNonZero = true;
  }
  out.loanRate = Number.isFinite(raw.loanRate) ? clamp(raw.loanRate, 0, 1) : 0;
  if (out.loanRate > 0) hasNonZero = true;
  return hasNonZero ? out : null;
}

export function validFinanceLedger(raw) {
  if (raw === undefined) return true;
  if (!isDict(raw)) return false;
  if (Object.keys(raw).some((k) => !FIN_ALL_KEYS.has(k))) return false;
  for (const k of FIN_KEYS) {
    if (raw[k] !== undefined && (!Number.isSafeInteger(raw[k]) || raw[k] < 0)) return false;
  }
  if (raw.loanRate !== undefined && (!Number.isFinite(raw.loanRate) || raw.loanRate < 0 || raw.loanRate > 1)) return false;
  return true;
}

export function normalizeRideLife(raw) {
  if (!isDict(raw)) return null;
  const out = {};
  for (const id of Object.keys(raw)) {
    const item = raw[id];
    if (!isRideId(id) || !isDict(item)) continue;
    const norm = {
      ageDays: Number.isSafeInteger(item.ageDays) && item.ageDays >= 0 ? Math.min(1e6, item.ageDays) : 0,
      builtDay: Number.isSafeInteger(item.builtDay) && item.builtDay >= 0 ? Math.min(1e6, item.builtDay) : 0,
      prestigeBonus: Number.isFinite(item.prestigeBonus) && item.prestigeBonus >= 0 ? Math.min(1000, Math.round(item.prestigeBonus * 100) / 100) : 0,
      breakdownRisk: Number.isFinite(item.breakdownRisk) && item.breakdownRisk >= 0 ? Math.min(100, Math.round(item.breakdownRisk * 1000) / 1000) : 0,
      lastMaintDay: Number.isSafeInteger(item.lastMaintDay) && item.lastMaintDay >= 0 ? Math.min(1e6, item.lastMaintDay) : 0,
      certLeft: Number.isSafeInteger(item.certLeft) && item.certLeft >= 0 ? Math.min(365, item.certLeft) : 0,
    };
    if (Object.values(norm).some((v) => v > 0)) out[id] = norm;
  }
  return Object.keys(out).length ? out : null;
}

export function validRideLife(raw) {
  if (raw === undefined) return true;
  if (!isDict(raw)) return false;
  for (const [id, item] of Object.entries(raw)) {
    if (!isRideId(id) || !isDict(item)) return false;
    if (Object.keys(item).some((k) => !RIDE_LIFE_KEYS.has(k))) return false;
    if (item.ageDays !== undefined && (!Number.isSafeInteger(item.ageDays) || item.ageDays < 0 || item.ageDays > 1e6)) return false;
    if (item.builtDay !== undefined && (!Number.isSafeInteger(item.builtDay) || item.builtDay < 0 || item.builtDay > 1e6)) return false;
    if (item.lastMaintDay !== undefined && (!Number.isSafeInteger(item.lastMaintDay) || item.lastMaintDay < 0 || item.lastMaintDay > 1e6)) return false;
    if (item.certLeft !== undefined && (!Number.isSafeInteger(item.certLeft) || item.certLeft < 0 || item.certLeft > 365)) return false;
    if (item.prestigeBonus !== undefined && (!Number.isFinite(item.prestigeBonus) || item.prestigeBonus < 0 || item.prestigeBonus > 1000)) return false;
    if (item.breakdownRisk !== undefined && (!Number.isFinite(item.breakdownRisk) || item.breakdownRisk < 0 || item.breakdownRisk > 100)) return false;
  }
  return true;
}

export function recordParkLedger(park, key, amount) {
  if (!isDict(park) || !FIN_KEYS.includes(key)) return null;
  const add = Math.round(Number(amount) || 0);
  if (add <= 0) return park.fin || null;
  const fin = normalizeFinanceLedger(park.fin) || createFinanceLedger();
  fin[key] = Math.min(Number.MAX_SAFE_INTEGER, (fin[key] || 0) + add);
  park.fin = fin;
  return fin;
}

// 游客现金流按帧取走一次；游玩结果只展示这段时间的变化，不能再发一次噗灵。
export function settleCrowdSales(data, crowd) {
  const gate = crowd.gateCoins || 0, ride = crowd.rideCoins || 0, shop = crowd.shopCoins || 0;
  const cogs = crowd.cogsCoins || 0, refund = crowd.refundCoins || 0, net = crowd.earnedCoins || 0;
  if (!(gate || ride || shop || cogs || refund || net)) return null;
  const park = data.park;
  const first = ride > 0 && !park.fin?.rideIncome;
  crowd.gateCoins = crowd.rideCoins = crowd.shopCoins = crowd.cogsCoins = crowd.refundCoins = crowd.earnedCoins = 0;
  if (gate) recordParkLedger(park, 'gateIncome', gate);
  if (ride) recordParkLedger(park, 'rideIncome', ride);
  if (shop) recordParkLedger(park, 'shopIncome', shop);
  if (cogs) recordParkLedger(park, 'cogsCost', cogs);
  if (refund) recordParkLedger(park, 'refundCost', refund);
  const gross = gate + ride + shop;
  if (gross > 0) park.shopRevenue = Math.min(1e7, (park.shopRevenue || 0) + gross);
  if (net) data.coins = Math.max(0, Math.round((data.coins || 0) + net));
  return { first, ride, gross, net };
}

export function calcParkNetSummary(park) {
  const fin = isDict(park?.fin) ? park.fin : {}, val = (k) => Math.max(0, Math.round(Number(fin[k]) || 0));
  const gateIncome = val('gateIncome'), rideIncome = val('rideIncome'), shopIncome = val('shopIncome');
  const grossIncome = gateIncome + rideIncome + shopIncome;
  const cogsCost = val('cogsCost'), staffCost = val('staffCost'), upkeepCost = val('upkeepCost');
  const marketingCost = val('marketingCost'), refundCost = val('refundCost'), loanInterest = val('loanInterest');
  const totalExpense = cogsCost + staffCost + upkeepCost + marketingCost + refundCost + loanInterest;
  const netProfit = grossIncome - totalExpense;
  const profitMarginPct = grossIncome > 0 ? Math.round((netProfit / grossIncome) * 100) : 0;
  const staff = isDict(park?.ops?.staff) ? park.ops.staff : {}, seqs = isDict(park?.ops?.sequences) ? park.ops.sequences : {};
  const list = Array.isArray(park?.ops?.staffList) && park.ops.staffList.length
    ? park.ops.staffList.filter((m) => m && m.state !== 'resigned') : null;
  const dailyWageCost = list
    ? list.reduce((s, m) => s + Math.max(1, Number(m.lv) || 1) * (STAFF_ROLES.find((r) => r.id === m.role)?.dailyWage || 12), 0)
    : STAFF_ROLES.reduce((s, r) => s + Math.max(0, Number(staff[r.id]) || 0) * r.dailyWage, 0);
  const dailyUpkeepCost = unlockedRidesOf(park).reduce((s, id) => s + (seqs[id] === 'gentle' ? 4 : seqs[id] === 'turbo' ? 7 : 5), 0);
  const loanBalance = val('loanBalance'), loanRate = Number.isFinite(fin.loanRate) ? clamp(fin.loanRate, 0, 1) : 0;
  const days = val('days'), maxLoanLimit = clamp(1500 + parkStarOf(park) * 600 + (parkZoneOf(park) - 1) * 700, 2100, 5600);
  return {
    gateIncome, rideIncome, shopIncome, grossIncome, cogsCost, staffCost, upkeepCost, marketingCost, refundCost, loanInterest,
    totalExpense, netProfit, profitMarginPct, dailyWageCost, dailyUpkeepCost, loanBalance, loanRate, days, maxLoanLimit,
  };
}

const dailyInterest = (balance, rate) => balance > 0 ? Math.max(1, Math.round(balance * (rate || 0.02))) : 0;

export function parkLoanQuote(park, loanId) {
  const loan = loanOf(loanId);
  if (!loan) return { ok: false, message: '未知贷款产品' };
  if (parkStarOf(park) < loan.minStar && parkZoneOf(park) < loan.minZone) return { ok: false, message: `需乐园达到 ★${loan.minStar} 或 ${loan.minZone} 期海湾岛方可申请「${loan.name}」` };
  const summary = calcParkNetSummary(park);
  if (summary.loanBalance + loan.principal > summary.maxLoanLimit) return { ok: false, message: `超出当前授信上限（剩余可借 ${Math.max(0, summary.maxLoanLimit - summary.loanBalance)} 噗灵）` };
  const curBal = summary.loanBalance, loanBalance = curBal + loan.principal;
  const nextRate = +(((curBal * summary.loanRate + loan.principal * loan.dailyRate) / loanBalance).toFixed(4));
  return {
    ok: true, loanId: loan.id, name: loan.name, principal: loan.principal, loanBalance,
    loanRate: nextRate, maxLoanLimit: summary.maxLoanLimit,
    dailyCost: dailyInterest(loanBalance, nextRate)
  };
}

export function takeParkLoan(data, loanId = 'starter_micro') {
  if (!isDict(data)) return { ok: false, message: '存档无效' };
  const park = (data.park = isDict(data.park) ? data.park : {});
  const quote = parkLoanQuote(park, loanId);
  if (!quote.ok) return quote;
  data.coins = (data.coins || 0) + quote.principal;
  const fin = normalizeFinanceLedger(park.fin) || createFinanceLedger();
  fin.loanBalance = quote.loanBalance; fin.loanRate = quote.loanRate;
  park.fin = normalizeFinanceLedger(fin);
  return { ...quote, coins: data.coins };
}

export function repayParkLoan(data, amount = 'all') {
  if (!isDict(data) || !isDict(data.park)) return { ok: false, message: '当前没有未结清的运营贷款' };
  const fin = normalizeFinanceLedger(data.park.fin), curBal = fin?.loanBalance || 0;
  if (curBal <= 0) return { ok: false, message: '当前没有未结清的运营贷款' };
  const paid = Math.min(curBal, amount === 'all' ? curBal : Math.max(1, Math.round(Number(amount) || 0)), Math.floor(data.coins || 0));
  if (paid <= 0) return { ok: false, message: '噗灵不足，暂时无法归还贷款' };
  data.coins -= paid;
  const nextBalance = curBal - paid;
  fin.loanBalance = nextBalance;
  if (nextBalance === 0) fin.loanRate = 0;
  const norm = normalizeFinanceLedger(fin);
  if (norm) data.park.fin = norm; else delete data.park.fin;
  return { ok: true, paid, loanBalance: nextBalance, coins: data.coins };
}

export function advanceParkDay(data, opts = {}) {
  if (!isDict(data) || !isDict(data.park)) return { ok: false, message: '存档无效' };
  const park = data.park, pre = calcParkNetSummary(park);
  const noFlow = pre.days === 0 && pre.grossIncome === 0 && pre.totalExpense === 0 && pre.loanBalance === 0;
  const starterGrant = (noFlow && ((park.scenery?.length || 0) >= 3 || (park.earned || 0) >= 60)) ? 360 : 0;
  if (starterGrant > 0) data.coins = (data.coins || 0) + starterGrant;
  const wageCost = pre.dailyWageCost, upkeepCost = pre.dailyUpkeepCost;
  const interestCost = dailyInterest(pre.loanBalance, pre.loanRate);
  const totalCost = wageCost + upkeepCost + interestCost;
  data.coins = Math.max(0, (data.coins || 0) - Math.min(Math.max(0, data.coins || 0), totalCost));
  if (wageCost > 0) recordParkLedger(park, 'staffCost', wageCost);
  if (upkeepCost > 0) recordParkLedger(park, 'upkeepCost', upkeepCost);
  if (interestCost > 0) recordParkLedger(park, 'loanInterest', interestCost);
  recordParkLedger(park, 'days', 1);
  const rideIds = Array.isArray(opts.unlockedRideIds) ? opts.unlockedRideIds.filter(isRideId) : unlockedRidesOf(park);
  const lifeMap = normalizeRideLife(park.rideLife) || {};
  for (const id of rideIds) {
    const cur = lifeMap[id] || { ageDays: 0, builtDay: Math.max(0, (park.fin?.days || 1) - 1), prestigeBonus: 0, breakdownRisk: 0, lastMaintDay: 0, certLeft: 0 };
    cur.ageDays = Math.min(1e6, (cur.ageDays || 0) + 1);
    if ((cur.certLeft || 0) > 0 && --cur.certLeft === 0) cur.prestigeBonus = 0;
    lifeMap[id] = cur;
  }
  const normLife = normalizeRideLife(lifeMap);
  if (normLife) park.rideLife = normLife;
  return { ok: true, day: park.fin.days, starterGrant, wageCost, upkeepCost, interestCost, totalCost, coins: data.coins };
}

const validLayoutSpot = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) && Math.hypot(v[0], v[1] + 2) <= PARK_RADIUS;
const validPhotoItem = (p) => isDict(p) && typeof p.title === 'string' && p.title.length <= 60 && typeof p.sub === 'string' && p.sub.length <= 80;

const pickDict = (raw, keys, mapFn) => {
  if (!isDict(raw)) return null;
  const entries = [];
  for (const id of keys) {
    const val = mapFn(raw[id]);
    if (val !== undefined) entries.push([id, val]);
  }
  return entries.length ? Object.fromEntries(entries) : null;
};

const validDict = (obj, validKey, validVal) => (
  obj === undefined || (isDict(obj) && Object.entries(obj).every(([k, v]) => validKey(k) && validVal(v)))
);

export function normalizeOps(raw) {
  if (!isDict(raw)) return null;
  const out = {};
  const assign = (k, v) => { if (v) out[k] = v; };
  assign('sequences', pickDict(raw.sequences, RIDE_IDS, (v) => (SEQ_IDS.includes(v) && v !== 'standard' ? v : undefined)));
  assign('prices', pickDict(raw.prices, RIDE_IDS, (v) => (Number.isSafeInteger(v) && v > 0 && v <= 120 ? v : undefined)));
  assign('fastPass', pickDict(raw.fastPass, RIDE_IDS, (v) => (v === true ? true : undefined)));
  assign('wear', pickDict(raw.wear, RIDE_IDS, (v) => (Number.isFinite(v) && v > 0 ? Math.min(100, Math.round(v * 10) / 10) : undefined)));
  assign('overhauled', pickDict(raw.overhauled, RIDE_IDS, (v) => (v === true ? true : undefined)));
  assign('staff', pickDict(raw.staff, STAFF_IDS, (v) => (Number.isSafeInteger(v) && v >= 1 && v <= 5 ? v : undefined)));
  if (isDict(raw.condiments)) {
    const salt = [0, 1, 2].includes(raw.condiments.salt) ? raw.condiments.salt : 1;
    const ice = [0, 1, 2].includes(raw.condiments.ice) ? raw.condiments.ice : 1;
    const priceTier = [0, 1, 2].includes(raw.condiments.priceTier) ? raw.condiments.priceTier : 1;
    if (salt !== 1 || ice !== 1 || priceTier !== 1) out.condiments = { salt, ice, priceTier };
  }
  assign('layout', pickDict(raw.layout, MOVABLE_RIDE_IDS, (sp) => {
    if (!validLayoutSpot(sp)) return undefined;
    const rx = Math.round(sp[0] * 10) / 10, rz = Math.round(sp[1] * 10) / 10, rry = Math.round(sp[2] * 100) / 100;
    return [rx, rz, rry];
  }));
  if (out.layout) {
    for (const id of Object.keys(out.layout)) {
      const [rx, rz, rry] = out.layout[id];
      const base = PARK_LAYOUT[id];
      if (Math.abs(rx - base.at[0]) <= 0.05 && Math.abs(rz - base.at[2]) <= 0.05 && Math.abs(rry - (base.ry || 0)) <= 0.02) {
        delete out.layout[id];
      }
    }
    if (!Object.keys(out.layout).length) delete out.layout;
  }
  assign('liveries', pickDict(raw.liveries, RIDE_IDS, (v) => (LIVERY_IDS.includes(v) && v !== 'default' ? v : undefined)));
  if (typeof raw.weather === 'string' && WEATHER_IDS.includes(raw.weather) && raw.weather !== 'sunny') out.weather = raw.weather;
  if (Array.isArray(raw.claims)) {
    const cl = [...new Set(raw.claims.filter((id) => CHALLENGE_IDS.includes(id)))];
    if (cl.length) out.claims = cl;
  }
  if (typeof raw.companion === 'string' && COMPANION_IDS.includes(raw.companion)) out.companion = raw.companion;
  if (Number.isSafeInteger(raw.kitchenSupply) && raw.kitchenSupply > 0) out.kitchenSupply = Math.min(999, raw.kitchenSupply);
  if (Number.isSafeInteger(raw.arcadePlays) && raw.arcadePlays > 0) out.arcadePlays = Math.min(99999, raw.arcadePlays);
  if (Number.isSafeInteger(raw.entranceFee) && raw.entranceFee > 0 && raw.entranceFee <= 100) out.entranceFee = raw.entranceFee;
  if (typeof raw.campaign === 'string' && CATALOG_SHOP_CONDIMENTS.MARKETING_CAMPAIGNS[raw.campaign]) out.campaign = raw.campaign;
  if (Number.isSafeInteger(raw.campaignLeft) && raw.campaignLeft > 0 && raw.campaignLeft <= 300) out.campaignLeft = raw.campaignLeft;
  if (Array.isArray(raw.photos)) {
    const ph = raw.photos.filter(validPhotoItem).slice(0, 8).map((p) => ({
      title: p.title, sub: p.sub,
      ride: isRideId(p.ride) ? p.ride : 'hub',
      weather: WEATHER_IDS.includes(p.weather) ? p.weather : 'sunny',
      companion: COMPANION_IDS.includes(p.companion) ? p.companion : '',
    }));
    if (ph.length) out.photos = ph;
  }
  if (Array.isArray(raw.staffList)) {
    const sl = normalizeStaffList(raw.staffList);
    if (sl.length) out.staffList = sl;
  }
  assign('staffroomAddons', normalizeStaffroomAddons(raw.staffroomAddons));
  assign('damagedScenery', normalizeDamagedScenery(raw.damagedScenery));
  if (Array.isArray(raw.careerClaims)) {
    const cc = normalizeCareerClaims(raw.careerClaims);
    if (cc) out.careerClaims = cc;
  }
  if (Array.isArray(raw.customRosters)) {
    const cr = normalizeCustomRosters(raw.customRosters);
    if (cr) out.customRosters = cr;
  }
  if (raw.strictVendors === true) out.strictVendors = true;
  return Object.keys(out).length ? out : null;
}

export function validOps(ops) {
  if (ops === undefined) return true;
  if (!isDict(ops)) return false;
  if (!validDict(ops.sequences, isRideId, (v) => SEQ_IDS.includes(v))) return false;
  if (!validDict(ops.prices, isRideId, (v) => Number.isSafeInteger(v) && v >= 0 && v <= 120)) return false;
  if (!validDict(ops.fastPass, isRideId, (v) => typeof v === 'boolean')) return false;
  if (!validDict(ops.wear, isRideId, (v) => Number.isFinite(v) && v >= 0 && v <= 100)) return false;
  if (!validDict(ops.overhauled, isRideId, (v) => typeof v === 'boolean')) return false;
  if (!validDict(ops.staff, (k) => STAFF_IDS.includes(k), (v) => Number.isSafeInteger(v) && v >= 0 && v <= 5)) return false;
  if (ops.condiments !== undefined) {
    const c = ops.condiments;
    if (!isDict(c) || ![0, 1, 2].includes(c.salt) || ![0, 1, 2].includes(c.ice) || ![0, 1, 2].includes(c.priceTier)) return false;
  }
  if (!validDict(ops.layout, (k) => MOVABLE_RIDE_IDS.includes(k), validLayoutSpot)) return false;
  if (!validDict(ops.liveries, isRideId, (v) => LIVERY_IDS.includes(v))) return false;
  if (ops.weather !== undefined && !WEATHER_IDS.includes(ops.weather)) return false;
  if (ops.claims !== undefined && (!Array.isArray(ops.claims) || !ops.claims.every((id) => CHALLENGE_IDS.includes(id)))) return false;
  if (ops.companion !== undefined && !COMPANION_IDS.includes(ops.companion)) return false;
  if (ops.kitchenSupply !== undefined && (!Number.isSafeInteger(ops.kitchenSupply) || ops.kitchenSupply < 0 || ops.kitchenSupply > 999)) return false;
  if (ops.arcadePlays !== undefined && (!Number.isSafeInteger(ops.arcadePlays) || ops.arcadePlays < 0 || ops.arcadePlays > 99999)) return false;
  if (ops.entranceFee !== undefined && (!Number.isSafeInteger(ops.entranceFee) || ops.entranceFee < 0 || ops.entranceFee > 100)) return false;
  if (ops.campaign !== undefined && (typeof ops.campaign !== 'string' || !CATALOG_SHOP_CONDIMENTS.MARKETING_CAMPAIGNS[ops.campaign])) return false;
  if (ops.campaignLeft !== undefined && (!Number.isSafeInteger(ops.campaignLeft) || ops.campaignLeft < 0 || ops.campaignLeft > 300)) return false;
  if (ops.photos !== undefined && (!Array.isArray(ops.photos) || ops.photos.length > 8 || !ops.photos.every(validPhotoItem))) return false;
  if (ops.staffList !== undefined && !validStaffList(ops.staffList)) return false;
  if (ops.staffroomAddons !== undefined && !validStaffroomAddons(ops.staffroomAddons)) return false;
  if (ops.damagedScenery !== undefined && !validDamagedScenery(ops.damagedScenery)) return false;
  if (ops.careerClaims !== undefined && !validCareerClaims(ops.careerClaims)) return false;
  if (ops.customRosters !== undefined && !validCustomRosters(ops.customRosters)) return false;
  if (ops.strictVendors !== undefined && typeof ops.strictVendors !== 'boolean') return false;
  return true;
}

// —— 3. 商铺定价、大门票弹性与经营核心演进 ——

export function resolveShopConfig(park, def, rawCfg = null, extra = null) {
  const shop = def?.shop || { price: 15, cost: 5, mood: 6 };
  const kind = def?.shop?.serve || def?.kind || 'food';
  const cond = park?.ops?.condiments || { salt: 1, ice: 1, priceTier: 1 };
  const cfg = isDict(rawCfg) && !rawCfg.k ? rawCfg : {};
  const salt = [0, 1, 2].includes(cfg.salt) ? cfg.salt : ([0, 1, 2].includes(cond.salt) ? cond.salt : 1);
  const ice = [0, 1, 2].includes(cfg.ice) ? cfg.ice : ([0, 1, 2].includes(cond.ice) ? cond.ice : 1);
  const tier = [0, 1, 2].includes(cfg.tier) ? cfg.tier : 0;
  const clean = [1, 2].includes(cfg.clean) ? cfg.clean : 1;
  const pTier = CATALOG_SHOP_CONDIMENTS.portionTier[tier] || CATALOG_SHOP_CONDIMENTS.portionTier[0];
  const tierMult = [0.85, 1, 1.25][cond.priceTier] || 1;
  const kMult = (kind === 'food' || kind === 'drink') && (park?.ops?.kitchenSupply || 0) > 0 ? 1.35 : 1;
  const basePrice = kind === 'atm' ? 0 : (shop.price || (kind === 'toilet' ? 5 : 18));
  const add = kind === 'food' ? (salt === 2 ? 4 : 0) : kind === 'drink' ? (ice === 2 ? 4 : 0) : 0;
  const defaultPrice = kind === 'atm' ? 0 : kind === 'toilet'
    ? basePrice
    : Math.round((basePrice + add + (tier === 2 ? 10 : tier ? 6 : 0)) * tierMult * kMult);
  const price = Number.isSafeInteger(cfg.p) && cfg.p >= 0 && cfg.p <= 120 ? cfg.p : defaultPrice;
  const fairBase = kind === 'atm' ? 2 : kind === 'toilet'
    ? (clean === 2 ? 9 : 5)
    : Math.round((basePrice + add) * pTier.fairMult * kMult);
  const fairPrice = kind === 'atm' ? 2 : Math.max(4, fairBase);
  const ratio = price / Math.max(1, fairPrice);
  let willingness = kind === 'atm'
    ? (price <= 2 ? 100 : Math.max(15, 100 - (price - 2) * 8))
    : price <= 0 ? 100 : ratio <= 0.85 ? 100 : ratio <= 1.2
      ? Math.round(100 - ((ratio - 0.85) / 0.35) * 14)
      : Math.max(5, Math.round(86 - (ratio - 1.2) * 65));
  const dirt = Math.max(0, Math.min(100, Number(extra?.dirt) || 0));
  const cleanliness = Math.round(100 - dirt);
  if (kind === 'toilet' && cleanliness < 50) {
    willingness = Math.max(5, willingness - Math.round((50 - cleanliness) * 0.8));
  }
  if (kind === 'souvenir' && (park?.activeDroneShow || park?.ops?.campaign === 'hanabi_gala')) {
    willingness = clamp(willingness + 15, 5, 100);
  }
  const thirstGain = kind === 'food' ? (salt === 2 ? 0.65 : salt === 1 ? 0.24 : 0.08) : 0;
  const toiletGain = kind === 'drink'
    ? 0.45 + (ice === 2 ? 0.35 : ice === 0 ? -0.08 : 0.08) + pTier.toiletAdd
    : kind === 'food' ? 0.35 + pTier.toiletAdd : 0;
  const delayedToiletGain = kind === 'drink'
    ? Math.round((0.36 + tier * 0.14 + (ice === 2 ? 0.1 : 0)) * 100) / 100
    : kind === 'food' ? Math.round((0.18 + tier * 0.08) * 100) / 100 : 0;
  const energyRestore = (kind === 'drink' || kind === 'food') ? ([0.16, 0.28, 0.42][tier] || 0.16) : 0;
  const satietyDuration = kind === 'food' ? (36 + tier * 18) : kind === 'drink' ? (24 + tier * 12) : 0;
  const pickyIceRisk = kind === 'drink' && ice === 2 ? 0.32 : 0;
  const moodAdd = (shop.mood || 6) + (kind === 'food' && salt === 2 ? 2 : 0) + (kind === 'drink' && ice === 2 ? 4 : 0) + pTier.moodAdd + (clean === 2 ? 5 : 0) + (kMult > 1 ? 6 : 0);
  const iceDiscount = kind === 'drink' ? (ice === 2 ? 2 : ice === 1 ? 1 : 0) : 0;
  const rawCost = kind === 'toilet'
    ? (clean === 2 ? 2 : 1)
    : kind === 'atm' ? 0
      : kind === 'drink' ? Math.max(2, Math.round(basePrice * 0.3 + tier * 2) - iceDiscount)
        : Math.max(3, Math.round(basePrice * 0.3 + (add ? 1 : 0) + tier * 2));
  const coldChainActive = kMult > 1;
  const coldChainUnitCost = coldChainActive ? Math.floor(rawCost * 0.5) : rawCost;
  const unitProfit = price - coldChainUnitCost;
  return {
    kind, price, defaultPrice, fairPrice, willingness, salt, ice, tier, clean,
    thirstGain, toiletGain, delayedToiletGain, energyRestore, satietyDuration, pickyIceRisk,
    moodAdd, unitCost: rawCost, coldChainActive, coldChainUnitCost, unitProfit, cleanliness,
    customized: Boolean(isDict(rawCfg) && Object.keys(rawCfg).length),
  };
}

export function gateElasticity(park) {
  return Math.max(0.35, Math.round((1 - Math.max(0, Math.min(100, Number(park?.ops?.entranceFee) || 0)) / 90) * 100) / 100);
}

function collectGuestLists(state, opts = null) {
  const seen = new Set();
  const guests = [];
  for (const list of [state.visitors, state.guests, state.crowd?.visitors, opts?.visitors, opts?.crowd?.visitors]) {
    if (!Array.isArray(list)) continue;
    for (const g of list) {
      if (isDict(g) && !seen.has(g)) {
        seen.add(g);
        guests.push(g);
      }
    }
  }
  return guests;
}

export function triggerDroneShow(state, showId) {
  const show = CATALOG_SHOP_CONDIMENTS.DRONE_SHOWS[showId];
  if (!show || !state || typeof state !== 'object') return { ok: false, message: '未知无人机编队大秀' };
  if (Number.isFinite(state.coins)) {
    if (state.coins < show.cost) return { ok: false, message: `噗灵不够，开启「${show.name}」还差 ${show.cost - state.coins} 噗灵` };
    state.coins -= show.cost;
    if (isDict(state.park)) recordParkLedger(state.park, 'marketingCost', show.cost);
  } else if (state.park && Number.isFinite(state.park.coins)) {
    if (state.park.coins < show.cost) return { ok: false, message: `噗灵不够，开启「${show.name}」还差 ${show.cost - state.park.coins} 噗灵` };
    state.park.coins -= show.cost;
    recordParkLedger(state.park, 'marketingCost', show.cost);
  }
  const stayExtensionSec = 45;
  const souvenirSalesMult = +(show.ticketSurgeMult + 0.15).toFixed(2);
  const activeShow = { ...show, active: true, stayExtensionSec, souvenirSalesMult };
  state.activeDroneShow = activeShow;
  state.prestige = (Number(state.prestige) || 0) + show.prestigeBonus;
  const baseHappiness = Number.isFinite(state.happiness) ? state.happiness : (Number.isFinite(state.mood) ? state.mood : (Number(state.park?.rep?.mood) || 60));
  state.happiness = clamp(baseHappiness + show.happinessBonus, 0, 100);
  if (Number.isFinite(state.mood)) state.mood = clamp(state.mood + show.happinessBonus, 0, 100);
  if (isDict(state.rep)) state.rep.mood = clamp((Number(state.rep.mood) || 60) + show.happinessBonus, 0, 100);
  if (isDict(state.park)) {
    Object.defineProperty(state.park, 'activeDroneShow', { value: activeShow, configurable: true, writable: true, enumerable: false });
    if (isDict(state.park.rep)) state.park.rep.mood = clamp((Number(state.park.rep.mood) || 60) + show.happinessBonus, 0, 100);
  }
  for (const g of collectGuestLists(state)) {
    g.watchingDroneShow = true;
    if (Number.isFinite(g.happiness)) g.happiness = clamp(g.happiness + show.happinessBonus, 0, 100);
    if (Number.isFinite(g.mood)) g.mood = clamp(g.mood + show.happinessBonus, 0, 100);
    if (Number.isFinite(g.tired)) g.tired = clamp(+(g.tired - 0.2).toFixed(3), 0, 1);
    if (Number.isFinite(g.stamina)) g.stamina = g.stamina > 1 ? clamp(g.stamina + 20, 0, 100) : clamp(+(g.stamina + 0.2).toFixed(3), 0, 1);
    if (Number.isFinite(g.leaveAt)) g.leaveAt += stayExtensionSec;
    g.stayDuration = (Number(g.stayDuration) || 120) + stayExtensionSec;
  }
  return {
    ok: true, show, showId: show.id, cost: show.cost,
    prestigeGain: show.prestigeBonus, happinessGain: show.happinessBonus,
    ticketSurgeMult: show.ticketSurgeMult, souvenirSalesMult, stayExtensionSec,
    activeDroneShow: activeShow,
    coins: Number.isFinite(state.coins) ? state.coins : state.park?.coins,
  };
}

export function dispatchMascot(state, mascotId, zoneId = 'core') {
  const mascot = CATALOG_SHOP_CONDIMENTS.MASCOT_ENTERTAINERS[mascotId];
  if (!mascot || !state || typeof state !== 'object') return { ok: false, message: '未知吉祥物迎宾巡游' };
  const zone = zoneId || 'core';
  if (Number.isFinite(state.coins)) {
    if (state.coins < mascot.wage) return { ok: false, message: `噗灵不够，派驻「${mascot.name}」需要 ${mascot.wage} 噗灵` };
    state.coins = state.coins - mascot.wage + mascot.photoRevenue;
    if (isDict(state.park)) recordParkLedger(state.park, 'marketingCost', mascot.wage);
  }
  const boost = mascot.queuePatienceBoost;
  const frustrationRateMult = +(1 - boost).toFixed(2);
  state.mascots = isDict(state.mascots) ? state.mascots : {};
  state.mascots[zone] = mascot.id;
  state.mascots[mascot.id] = zone;
  state.activeMascot = { ...mascot, zoneId: zone, active: true, frustrationRateMult };
  state.queuePatienceBoost = boost;
  state.frustrationRateMult = frustrationRateMult;
  state.queuePatience = Number.isFinite(state.queuePatience)
    ? (state.queuePatience > 1 ? clamp(Math.round(state.queuePatience + boost * 100), 0, 100) : clamp(+(state.queuePatience + boost).toFixed(4), 0, 1))
    : clamp(+(0.65 + boost).toFixed(2), 0, 1);
  state.photoRevenue = (Number(state.photoRevenue) || 0) + mascot.photoRevenue;
  state.souvenirPhotoRevenue = (Number(state.souvenirPhotoRevenue) || 0) + mascot.photoRevenue;
  if (isDict(state.park)) {
    Object.defineProperty(state.park, 'activeMascot', { value: state.activeMascot, configurable: true, writable: true, enumerable: false });
    state.park.shopRevenue = (Number(state.park.shopRevenue) || 0) + mascot.photoRevenue;
  }
  for (const g of collectGuestLists(state)) {
    g.patienceDecayMult = frustrationRateMult;
    if (Number.isFinite(g.patience)) {
      g.patience = g.patience > 1 ? clamp(Math.round(g.patience + boost * 100), 0, 100) : clamp(+(g.patience + boost).toFixed(4), 0, 1);
    }
    if (Number.isFinite(g.queuePatience)) {
      g.queuePatience = g.queuePatience > 1 ? clamp(Math.round(g.queuePatience + boost * 100), 0, 100) : clamp(+(g.queuePatience + boost).toFixed(4), 0, 1);
    }
  }
  return {
    ok: true, mascot, mascotId: mascot.id, zoneId: zone, zone,
    wage: mascot.wage, queuePatienceBoost: boost, patienceBoost: boost,
    frustrationRateMult, frustrationReductionPct: Math.round(boost * 100),
    patienceGainPct: Math.round(boost * 100), queuePatience: state.queuePatience,
    photoRevenue: mascot.photoRevenue, souvenirPhotoRevenue: mascot.photoRevenue,
    coins: state.coins,
  };
}

export function startMarketingCampaign(parkState, campaignId) {
  const camp = CATALOG_SHOP_CONDIMENTS.MARKETING_CAMPAIGNS[campaignId];
  if (!camp || !isDict(parkState)) return { ok: false, message: '未知营销推广战役' };
  const isWrap = isDict(parkState.park);
  if (Number.isFinite(parkState.coins)) {
    if (parkState.coins < camp.cost) return { ok: false, message: `噗灵不够，发起「${camp.name}」还差 ${camp.cost - parkState.coins} 噗灵` };
    parkState.coins -= camp.cost;
    if (isWrap) recordParkLedger(parkState.park, 'marketingCost', camp.cost);
  }
  const park = isWrap ? parkState.park : parkState;
  park.ops = normalizeOps({ ...(park.ops || {}), campaign: camp.id, campaignLeft: camp.duration }) || { campaign: camp.id, campaignLeft: camp.duration };
  Object.defineProperty(park, 'activeCampaign', { value: camp, configurable: true, writable: true, enumerable: false });
  if (isWrap) Object.defineProperty(parkState, 'activeCampaign', { value: camp, configurable: true, writable: true, enumerable: false });
  return {
    ok: true, id: camp.id, campaignId: camp.id, name: camp.name, cost: camp.cost, duration: camp.duration,
    targetArchetype: camp.targetArchetype, spawnMult: camp.spawnMult,
    priceToleranceBonus: camp.priceToleranceBonus || 0, fastPassBoost: camp.fastPassBoost || 0,
    photoRevenueBoost: camp.photoRevenueBoost || 0, prestigeBonus: camp.prestigeBonus,
    gentleRideMult: camp.id === 'family_week' ? 1.38 : 1,
    fastPassRate: camp.id === 'thrill_night' ? 0.45 : 0.12,
    eveningEntryMult: camp.id === 'hanabi_gala' ? camp.spawnMult : 1,
    spendingWillingnessMult: camp.id === 'hanabi_gala' ? +(1 + (camp.photoRevenueBoost || 0.35)).toFixed(2) : 1,
    campaign: { ...camp, remaining: camp.duration, active: true }, coins: parkState.coins,
  };
}

export function evalVistaSpot(parkState, gx = 0, gz = 0) {
  const park = isDict(parkState?.park) ? parkState.park : (isDict(parkState) ? parkState : {});
  const x = Number(gx) || 0, z = Number(gz) || 0;
  const nearScenery = (park.scenery || []).filter((e) => Array.isArray(e) && Math.abs((Number(e[1]) || 0) - x) + Math.abs((Number(e[2]) || 0) - z) <= 6);
  const sceneryDiversity = new Set(nearScenery.map((e) => e[0])).size;
  const rideSet = new Set();
  for (const r of (Array.isArray(park.rides) ? park.rides : [])) {
    const rx = Number(r?.x ?? r?.[1]) || 0, rz = Number(r?.z ?? r?.[2]) || 0;
    if (Math.abs(rx - x) + Math.abs(rz - z) <= 6) rideSet.add(r?.id || r?.[0] || 'ride');
  }
  for (const id of MOVABLE_RIDE_IDS) {
    const sp = rideSpot(park, id), rad = sp.r || 0;
    if (Math.max(0, Math.abs(sp.at[0] - x) - rad) + Math.max(0, Math.abs(sp.at[2] - z) - rad) <= 6) rideSet.add(id);
  }
  const rideDiversity = rideSet.size, sceneryCount = nearScenery.length;
  const camp = CATALOG_SHOP_CONDIMENTS.MARKETING_CAMPAIGNS[park.ops?.campaign] || park.activeCampaign || null;
  const score = Math.min(100, sceneryCount * 12 + sceneryDiversity * 10 + rideDiversity * 22 + (camp?.id === 'hanabi_gala' && (sceneryCount || rideDiversity) ? 10 : 0));
  const happinessBonus = Math.round(score * 0.25);
  const photoCoinBonus = Math.round(score * 0.4 * (1 + (camp?.photoRevenueBoost || 0)));
  return {
    gx: x, gz: z, sceneryCount, sceneryDiversity, rideCount: rideDiversity, rideDiversity, score,
    isVistaSpot: score >= 40, certified: score >= 40, label: '📸网红打卡点',
    happinessBonus, moodBonus: happinessBonus, photoCoinBonus, coinBonus: photoCoinBonus,
  };
}

function applyCampaignTick(camp, allGuests, park, stepScale, dt, opts) {
  const archetypeWeights = { family: 1.0, thrill: 1.0, foodie: 1.0, couple: 1.0, vip: 0.45 };
  let gentleRideMult = 1.0, gentleRideTraffic = 0;
  let thrillRideMult = 1.0, thrillRideTraffic = 0;
  let fastPassRate = 0.12, fastPassSales = 0, fastPassRevenue = 0;
  let eveningEntryMult = 1.0, eveningArrivals = 0, spendingWillingnessMult = 1.0;

  if (camp?.id === 'family_week') {
    archetypeWeights.family = +(1.0 * camp.spawnMult + 0.95).toFixed(2);
    gentleRideMult = 1.38;
    gentleRideTraffic = Math.max(3, Math.round((allGuests.length || 6) * 0.65 * gentleRideMult * stepScale));
    for (const g of allGuests) {
      if (g.archetypeId && g.archetypeId !== 'family' && g.tolerance !== 'gentle') continue;
      g.priceTolerance = Math.max(Number(g.priceTolerance) || 0.85, +(0.85 + (camp.priceToleranceBonus || 0.2)).toFixed(2));
      g.preferGentle = true;
    }
  } else if (camp?.id === 'thrill_night') {
    archetypeWeights.thrill = +(1.0 * camp.spawnMult + 1.0).toFixed(2);
    archetypeWeights.vip = +(0.45 + (camp.fastPassBoost || 0.3)).toFixed(2);
    thrillRideMult = 1.42;
    thrillRideTraffic = Math.max(3, Math.round((allGuests.length || 6) * 0.7 * thrillRideMult * stepScale));
    fastPassRate = +(0.15 + (camp.fastPassBoost || 0.3)).toFixed(2);
    for (const g of allGuests) {
      if (g.archetypeId !== 'thrill' && g.tolerance !== 'thrill' && g.fastPass) continue;
      g.fastPass = true; g.vip = true; fastPassSales += 1;
    }
    if (fastPassSales === 0) fastPassSales = Math.max(2, Math.round(6 * fastPassRate * stepScale));
    fastPassRevenue = Math.round(fastPassSales * 18);
  } else if (camp?.id === 'hanabi_gala') {
    archetypeWeights.couple = +(1.0 * camp.spawnMult + 1.0).toFixed(2);
    eveningEntryMult = camp.spawnMult || 1.45;
    eveningArrivals = Math.max(3, Math.round(6 * eveningEntryMult * stepScale));
    spendingWillingnessMult = +(1 + (camp.photoRevenueBoost || 0.35)).toFixed(2);
    for (const g of allGuests) g.spendingWillingness = spendingWillingnessMult;
  }

  if (camp && isDict(park.ops) && park.ops.campaignLeft > 0 && opts.consumeDuration !== false) {
    park.ops.campaignLeft = Math.max(0, park.ops.campaignLeft - Math.max(1, Math.round(Number.isFinite(dt) && dt > 0 ? dt : 1)));
    if (park.ops.campaignLeft === 0) park.ops.campaign = '';
  }

  const weightTotal = Object.values(archetypeWeights).reduce((a, b) => a + b, 0) || 1;
  const archetypeShares = Object.fromEntries(
    Object.entries(archetypeWeights).map(([k, v]) => [k, +(v / weightTotal).toFixed(3)])
  );
  return {
    archetypeWeights, archetypeShares, gentleRideMult, gentleRideTraffic,
    thrillRideMult, thrillRideTraffic, fastPassRate, fastPassSales, fastPassRevenue,
    eveningEntryMult, eveningArrivals, spendingWillingnessMult,
  };
}

function applyMascotTick(state, park, allGuests, stepScale, spendingWillingnessMult) {
  const mascotObj = state.activeMascot || park.activeMascot
    || (state.mascots?.core && CATALOG_SHOP_CONDIMENTS.MASCOT_ENTERTAINERS[state.mascots.core]
      ? { ...CATALOG_SHOP_CONDIMENTS.MASCOT_ENTERTAINERS[state.mascots.core], zoneId: 'core', active: true }
      : null);
  if (!mascotObj || mascotObj.active === false) {
    return { patienceDecayMult: 1.0, mascotPhotoCount: 0, mascotPhotoRevenue: 0 };
  }
  const boost = mascotObj.queuePatienceBoost || 0.35;
  const patienceDecayMult = +(1 - boost).toFixed(2);
  const zone = mascotObj.zoneId || 'core';
  let mascotPhotoCount = 0;
  for (const g of allGuests) {
    if (g.zoneId && g.zoneId !== zone) continue;
    g.patienceDecayMult = patienceDecayMult;
    if (Number.isFinite(g.impatience)) g.impatience = +(g.impatience * patienceDecayMult).toFixed(3);
    if (Number.isFinite(g.frustration)) g.frustration = +(g.frustration * patienceDecayMult).toFixed(3);
    if (Number.isFinite(g.patience)) {
      g.patience = g.patience > 1
        ? clamp(Math.round(g.patience + boost * 22 * stepScale), 0, 100)
        : clamp(+(g.patience + boost * 0.22 * stepScale).toFixed(4), 0, 1);
    }
    if (Number.isFinite(g.queuePatience)) {
      g.queuePatience = g.queuePatience > 1
        ? clamp(Math.round(g.queuePatience + boost * 22 * stepScale), 0, 100)
        : clamp(+(g.queuePatience + boost * 0.22 * stepScale).toFixed(4), 0, 1);
    }
    g.mascotPhotoTaken = (Number(g.mascotPhotoTaken) || 0) + 1;
    mascotPhotoCount += 1;
  }
  if (mascotPhotoCount === 0) mascotPhotoCount = Math.max(1, Math.round(2 * stepScale));
  const mascotPhotoRevenue = Math.round((mascotObj.photoRevenue || 18) * mascotPhotoCount * spendingWillingnessMult);
  if (Number.isFinite(state.queuePatience)) {
    state.queuePatience = state.queuePatience > 1
      ? clamp(Math.round(state.queuePatience + boost * 18 * stepScale), 0, 100)
      : clamp(+(state.queuePatience + boost * 0.18 * stepScale).toFixed(4), 0, 1);
  }
  state.photoRevenue = (Number(state.photoRevenue) || 0) + mascotPhotoRevenue;
  state.souvenirPhotoRevenue = (Number(state.souvenirPhotoRevenue) || 0) + mascotPhotoRevenue;
  state.mascotPhotoCount = (Number(state.mascotPhotoCount) || 0) + mascotPhotoCount;
  state.frustrationRateMult = patienceDecayMult;
  return { patienceDecayMult, mascotPhotoCount, mascotPhotoRevenue };
}

function applyDroneShowTick(state, park, camp, allGuests, stepScale, spendingWillingnessMult) {
  const droneShow = state.activeDroneShow || park.activeDroneShow || null;
  if (!droneShow || droneShow.active === false) {
    return {
      hanabiSynergy: false, droneMoodRecover: 0, droneStaminaRecover: 0,
      stayExtensionSec: 0, souvenirSalesMult: 1.0, souvenirSales: 0, souvenirRevenue: 0,
    };
  }
  const hanabiSynergy = Boolean(
    (camp && camp.id === 'hanabi_gala')
    || droneShow.id === 'hanabi_symphony'
    || park.ops?.nightShow
    || state.fireworkActive
    || park.show?.phase === 'show'
  );
  const synMult = hanabiSynergy ? 1.25 : 1.0;
  const droneMoodRecover = Math.max(4, Math.round((6 + (droneShow.happinessBonus || 22) * 0.25) * synMult * stepScale));
  const droneStaminaRecover = +(0.18 * synMult * stepScale).toFixed(3);
  const stayExtensionSec = Math.round(45 * synMult * stepScale);
  const souvenirSalesMult = +((droneShow.ticketSurgeMult || 1.35) * synMult * spendingWillingnessMult).toFixed(2);
  for (const g of allGuests) {
    g.watchingDroneShow = true;
    if (Number.isFinite(g.mood)) g.mood = clamp(g.mood + droneMoodRecover, 0, 100);
    if (Number.isFinite(g.happiness)) g.happiness = clamp(g.happiness + droneMoodRecover, 0, 100);
    if (Number.isFinite(g.tired)) g.tired = clamp(+(g.tired - droneStaminaRecover).toFixed(3), 0, 1);
    if (Number.isFinite(g.stamina)) {
      g.stamina = g.stamina > 1
        ? clamp(Math.round(g.stamina + droneStaminaRecover * 100), 0, 100)
        : clamp(+(g.stamina + droneStaminaRecover).toFixed(3), 0, 1);
    } else {
      g.stamina = clamp(+(0.75 + droneStaminaRecover).toFixed(3), 0, 1);
    }
    if (Number.isFinite(g.leaveAt)) g.leaveAt += stayExtensionSec;
    else g.leaveAt = 120 + stayExtensionSec;
    g.stayDuration = (Number(g.stayDuration) || 120) + stayExtensionSec;
  }
  if (Number.isFinite(state.happiness)) state.happiness = clamp(state.happiness + droneMoodRecover, 0, 100);
  if (Number.isFinite(state.mood)) state.mood = clamp(state.mood + droneMoodRecover, 0, 100);
  if (isDict(park.rep)) park.rep.mood = clamp((Number(park.rep.mood) || 60) + Math.round(droneMoodRecover * 0.5), 0, 100);
  const souvenirSales = Math.max(2, Math.round((allGuests.length || 4) * 0.65 * souvenirSalesMult * stepScale));
  const souvenirRevenue = Math.round(souvenirSales * 15 * spendingWillingnessMult);
  state.souvenirSales = (Number(state.souvenirSales) || 0) + souvenirSales;
  state.souvenirRevenue = (Number(state.souvenirRevenue) || 0) + souvenirRevenue;
  state.stayExtensionSec = (Number(state.stayExtensionSec) || 0) + stayExtensionSec;
  return { hanabiSynergy, droneMoodRecover, droneStaminaRecover, stayExtensionSec, souvenirSalesMult, souvenirSales, souvenirRevenue };
}

function applyTrackGForceTick(park, allGuests, evalTrackFn) {
  const rideFairPrices = {}, rideQueueWillingness = {}, trackAlerts = {};
  if (typeof evalTrackFn !== 'function' || !isDict(park.tracks)) {
    return { rideFairPrices, rideQueueWillingness, trackAlerts };
  }
  for (const kind of TRACK_KINDS) {
    const tr = park.tracks[kind];
    if (!tr || !Array.isArray(tr.nodes)) continue;
    const gEval = evalTrackFn(tr.nodes);
    rideFairPrices[kind] = gEval.fairPrice;
    rideQueueWillingness[kind] = gEval.queueWillingness;
    if (!gEval.gForceExceeded) continue;
    trackAlerts[kind] = gEval.tip;
    for (const g of allGuests) {
      if (!g.target || g.target === kind || g.rideId === kind) {
        g.nausea = clamp(Math.round((Number(g.nausea) || 10) + gEval.nauseaRisk * 0.45), 0, 100);
        g.nauseaRisk = gEval.nauseaRisk;
      }
    }
  }
  return { rideFairPrices, rideQueueWillingness, trackAlerts };
}

export function tickParkOps(state, dt = 1, opts = {}) {
  if (!state || typeof state !== 'object') return { ok: false };
  const park = isDict(state.park) ? state.park : state;
  const stepScale = clamp(Number.isFinite(dt) && dt > 0 ? dt : 1, 0.2, 5);
  const allGuests = collectGuestLists(state, opts);
  const campId = state.activeCampaign?.id || park.activeCampaign?.id || park.ops?.campaign || '';
  const camp = CATALOG_SHOP_CONDIMENTS.campaignOf(campId) || state.activeCampaign || park.activeCampaign || null;

  const campRes = applyCampaignTick(camp, allGuests, park, stepScale, dt, opts);
  const mascotRes = applyMascotTick(state, park, allGuests, stepScale, campRes.spendingWillingnessMult);
  const droneRes = applyDroneShowTick(state, park, camp, allGuests, stepScale, campRes.spendingWillingnessMult);
  const trackRes = applyTrackGForceTick(park, allGuests, opts?.evalTrackAirtimeAndGForce || evalTrackAirtimeAndGForce);

  const campaignRideRev = campRes.gentleRideTraffic > 0 ? Math.round(campRes.gentleRideTraffic * 12) : 0;
  const campaignShopRev = camp?.id === 'hanabi_gala' ? Math.round(campRes.eveningArrivals * 14 * campRes.spendingWillingnessMult) : 0;
  const totalRideRevAdd = campRes.fastPassRevenue + campaignRideRev;
  const totalShopRevAdd = mascotRes.mascotPhotoRevenue + droneRes.souvenirRevenue + campaignShopRev;
  const totalCoinsAdd = totalRideRevAdd + totalShopRevAdd;
  if (totalRideRevAdd > 0 && typeof park === 'object') {
    park.rideRevenue = Math.min(1e7, (Number(park.rideRevenue) || 0) + totalRideRevAdd);
  }
  if (totalShopRevAdd > 0 && typeof park === 'object') {
    park.shopRevenue = Math.min(1e7, (Number(park.shopRevenue) || 0) + totalShopRevAdd);
  }
  if (totalCoinsAdd > 0) {
    if (Number.isFinite(state.coins)) state.coins += totalCoinsAdd;
    else if (Number.isFinite(park.coins)) park.coins += totalCoinsAdd;
  }

  return {
    ok: true,
    campaignId: camp?.id || '',
    ...campRes,
    patienceDecayMult: mascotRes.patienceDecayMult,
    frustrationReductionPct: Math.round((1 - mascotRes.patienceDecayMult) * 100),
    mascotPhotoLabel: mascotRes.mascotPhotoCount > 0 ? '大喵合影纪念照' : '',
    mascotPhotoCount: mascotRes.mascotPhotoCount,
    mascotPhotoRevenue: mascotRes.mascotPhotoRevenue,
    ...droneRes,
    ...trackRes,
    totalCoinsAdd,
  };
}

export function stepParkEconomy(state, dt = 1, opts = {}) {
  return tickParkOps(state, dt, opts);
}

// 兼容对象导出（不修改 park-ops-catalog.js 的冻结目录）
export const SHOP_CONDIMENTS = Object.freeze({
  ...CATALOG_SHOP_CONDIMENTS, PARK_LOANS, loanOf, resolve: resolveShopConfig, gateElasticity,
  triggerDroneShow, dispatchMascot, startMarketingCampaign, evalVistaSpot, tickParkOps, stepParkEconomy,
  recordParkLedger, calcParkNetSummary, takeParkLoan, repayParkLoan, advanceParkDay,
  sceneryUid, ensureShopStat, shopStatOf, syncShopRemoved, evalTrackAirtimeAndGForce,
});
