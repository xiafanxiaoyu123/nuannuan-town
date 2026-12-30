// 单炉区间会受火力、整形和设备影响。指针、读屏和教练使用同一个边界。
export const BURN = 1.28;
export const HEAT_CUES = Object.freeze({
  raw: '还在烤，等对勾亮起',
  good: '正好，点对勾出炉',
  over: '将焦，立即出炉',
  burnt: '已焦，清理烤炉',
});

export function ovenHeat(k, lo, hi, burn = BURN) {
  if (k >= burn) return 'burnt';
  if (k > hi) return 'over';
  return k >= lo ? 'good' : 'raw';
}

export function ovenSpeed(oven, hi) {
  return oven.ovenMatch && oven.k > hi ? 0.78 : 1;
}

// 优先救还能上架的面包。同一阶段先指向更早越过下一条边界的炉子。
export function urgentOven(ovens, rangeFor) {
  let best = null;
  for (const [index, oven] of ovens.entries()) {
    if (!oven) continue;
    const [lo, hi] = rangeFor(oven);
    const state = ovenHeat(oven.k, lo, hi);
    if (state === 'raw') continue;
    const rank = state === 'over' ? 0 : state === 'good' ? 1 : 2;
    const left = ((state === 'good' ? hi : BURN) - oven.k) * oven.need / ovenSpeed(oven, hi);
    if (!best || rank < best.rank || (rank === best.rank && left < best.left)) {
      best = { index, state, rank, left };
    }
  }
  return best;
}
