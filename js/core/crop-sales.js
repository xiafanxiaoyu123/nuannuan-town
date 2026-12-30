// 收购只读当前存档中的正式库存。备餐和已接委托各留一份需求量，不能把同一颗果子算给两个人。
import { S, addCoins, cropSellPrice, stat, visitLocked } from './state.js';
import { activeReqs } from './requests.js';
import { CROP, currentHotCrop } from '../shared/farming.js';
import { mealReserve } from '../shared/animal-care-plan.js';

function cropRequests() {
  const byCrop = new Map();
  if (!Object.values(S.req || {}).some(row => row?.acc)) return byCrop;
  for (const { def, npc, need } of activeReqs()) {
    if (def.type !== 'deliver') continue;
    const demands = byCrop.get(def.crop) || [];
    demands.push({ name: npc.name, count: need });
    byCrop.set(def.crop, demands);
  }
  return byCrop;
}

function stockRow(id, have, hot, prep, requests) {
  const needs = requests.get(id) || [];
  const cooking = prep?.need(id) || 0;
  const held = needs.reduce((n, r) => n + r.count, cooking);
  const labels = needs.map(r => r.name + ' ' + r.count + ' 份');
  if (cooking) labels.unshift(prep.name + ' ' + cooking + ' 份');
  return { id, have, held, unit: cropSellPrice(id, hot === id), use: labels.join('、') };
}

// 单品、保留固定数量和按实际用料出售，共用同一份报价。
export function cropMarket() {
  const hot = currentHotCrop(), prep = mealReserve(S), requests = cropRequests();
  const rows = Object.entries(S.crops || {}).filter(([id, n]) => CROP[id]?.id === id && Number.isSafeInteger(n) && n > 0)
    .map(([id, n]) => stockRow(id, n, hot, prep, requests));
  return { source: S, hot, rows, key: JSON.stringify([hot, rows]) };
}

export function cropSaleOffer(market, mode, id = '', count = null) {
  const entries = [], conflicts = [];
  let quantity = 0, coins = 0;
  for (const row of market.rows) {
    let n;
    switch (mode) {
      case 'all': n = row.have; break;
      case 'spare': n = row.have - row.held; break;
      case 'keep2': n = row.have - 2; break;
      case 'stack': n = row.id === id ? count ?? row.have : 0; break;
      default: return null;
    }
    if (!Number.isSafeInteger(n) || n < 1 || n > row.have) continue;
    entries.push({ id: row.id, left: row.have - n });
    coins += n * row.unit;
    quantity += n;
    if (row.have - n < row.held) conflicts.push(CROP[row.id].name + '（' + row.use + '）');
  }
  if (!quantity) return null;
  return { mode, id, count, source: market.source, key: market.key, quantity, coins, entries, conflicts };
}

export function commitCropSale(offer, confirmed = false) {
  if (!offer || offer.source !== S || visitLocked() || globalThis.__nuannuanDecorTransaction) return null;
  const market = cropMarket();
  if (offer.key !== market.key) return null;
  const sale = cropSaleOffer(market, offer.mode, offer.id, offer.count);
  if (!sale || sale.coins !== offer.coins || sale.quantity !== offer.quantity || (sale.conflicts.length && !confirmed)) return null;
  // 先统一扣货再触发公告和任务，即使回调中重入也已无法复用这笔报价。
  for (const row of sale.entries) {
    if (row.left) S.crops[row.id] = row.left;
    else delete S.crops[row.id];
  }
  addCoins(sale.coins, 'sell');
  stat('sold', sale.quantity);
  return sale;
}
