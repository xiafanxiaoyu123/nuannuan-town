// 花房一次手动交换是一份花艺作品。落花连消全部入单，品质分与充能按这一手结算。
import { TILE_SCORE, WEED_SCORE } from './flower-match3.js';

export const FLOWER_PREP_BONUS = 12;

export function flowerOrderReady(customer) {
  return customer?.state === 'wait' && Boolean(customer.reqs?.length)
    && customer.reqs.every(r => r.got >= r.need);
}

export function flowerOrderRate(rule, wrap) {
  if (rule === 'wedding') return 1.5;
  return rule === 'gift' && wrap === 'box' ? 1.3 : 1;
}

export function flowerTurn(res, source, customers = [], rule = null) {
  const manual = source === 'swap' && res.matched > 0;
  if (!manual) return { manual, points: 0, charge: 0, prepared: 0, morning: 0 };
  const prepared = customers.filter(flowerOrderReady).length;
  const petals = Math.min(3, res.matched) * TILE_SCORE + Math.min(6, Math.max(0, res.matched - 3) * 2);
  const chain = Math.min(8, Math.max(0, (res.cascades || 1) - 1) * 2);
  const design = Math.min(4, (res.specialsCreated?.length || 0) * 2);
  const morning = rule === 'dew' ? design : 0;
  const obstacles = (res.dewsBroken || 0) * 3 + (res.weedsCleared || 0) * WEED_SCORE;
  return {
    manual, prepared, morning,
    points: petals + chain + design + morning + obstacles + prepared * FLOWER_PREP_BONUS,
    charge: Math.min(6, res.dewChargeGained || 0),
  };
}
