// 只规划点击时列出的奖励。由这次收入或礼物新达成的成就需要下一次明确领取。
import { DECO } from './furniture.js';
import { CLOTH } from './clothing.js';

const valid = n => Number.isSafeInteger(n) && n>=0;
export function achievementGrant(state, awards, priceFor) {
  if (!awards.length) return null;
  const amount = awards.reduce((sum,a) => sum+priceFor(a),0);
  const coins = state.coins + amount, earned = (state.stats.earned || 0)+amount;
  if (!valid(amount) || !valid(coins) || !valid(earned)) return null;
  const patch = { coins, stats:{...state.stats,earned}, ach:{...state.ach} };
  const gifts = [];
  for (const { id,gift } of awards) {
    if (patch.ach[id]===2) return null;
    patch.ach[id]=2;
    if (!gift) continue;
    if (gift.decor && DECO[gift.decor]) {
      const bag = patch.decor ||= { ...state.decor };
      const count = (bag[gift.decor] || 0)+(gift.n || 1);
      if (!valid(count)) return null;
      bag[gift.decor]=count;
    } else if (gift.cloth && CLOTH[gift.cloth]) {
      if ((patch.owned || state.owned).includes(gift.cloth)) continue;
      (patch.owned ||= [...state.owned]).push(gift.cloth);
    } else return null;
    gifts.push(gift.label);
  }
  return { patch, amount, gifts };
}
