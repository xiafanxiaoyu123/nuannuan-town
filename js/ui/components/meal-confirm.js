// 牧场与背包共用同一份用量报价。等待玩家决定时，面板、存档和余量都可能变化。
import { mealConflict } from '../../shared/animal-care-plan.js';

export async function withMealReserve(ui, state, action, { isCurrent, onChange, commit }) {
  const offer = mealConflict(state, action);
  if (!offer) return commit();
  const items = offer.items.map(row => `${row.name} ×${row.amount}`).join('、');
  const note = `继续会用掉「${offer.name}」需要的${items}。清单会保留，你可以再补齐。`;
  const yes = await ui.confirm('这份食材留给了备餐', note, '仍然使用', { focusCancel: true });
  if (!yes || !isCurrent()) return null;
  if (JSON.stringify(mealConflict(state, action)) !== JSON.stringify(offer)) {
    onChange('清单或库存变了，请再看一眼用量。');
    return null;
  }
  return commit();
}
