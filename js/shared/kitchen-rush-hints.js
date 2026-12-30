import { KR_INGREDIENTS } from './kitchen-rush-levels.js';
import { canCombine, isPotFull, isSoupIngredient, potReadyCount } from './kitchen-rush-core.js';

const HELP = {
  '拿/放':'靠近并面向食材箱或台面，再按拿放。',
  '先放下':'两手正忙，先把手里的东西放到空台面。',
  '空台面':'台面上没有东西。到食材箱拿原料，或捡起地上的物品。',
  '等回盘':'盘架空了，等客人用完，或去水槽拿洗好的盘子。',
  '先洗碗':'水槽里是脏盘。面向水槽按住操作键洗碗。',
  '放脏盘':'这里只收脏盘。把脏盘放入水槽，再按住操作键。',
  '先装盘':'出餐口收装好菜的盘子。先拿干净盘子盛菜。',
  '先拿菜':'先取装好菜的盘子，再来出餐。',
  '先切菜':'把食材放到案板上，按住操作键切好再用。',
  '先下锅':'这份食材要先在锅里煮熟，再用干净盘子盛出。',
  '换口锅':'这口锅里已有其他食材，换空锅或补同一种。',
  '锅已满':'这口锅不再收食材。等煮熟后，用干净盘子盛出。',
  '先倒掉':'锅里的菜已糊，端到垃圾桶清空再煮。',
  '先加料':'米饭放 1 份生米，汤放 3 份同种切好的食材。',
  '还缺料':'先凑够同一种切好的食材，再开煮。',
  '等煮熟':'放在灶上，等进度条满后再盛出。',
  '先放锅':'空灶只放锅。先取锅放上灶台，再放食材。',
  '换盘子':'换个干净、有空位的盘子再盛菜。',
  '放盘架':'盘架只放干净空盘。脏盘送水槽，菜送出餐口。',
  '先灭火':'拿起灭火器，面向火焰按住操作键。',
  '去水槽':'把脏盘放入水槽，按住操作键洗碗。',
  '看菜票':'这份食材不能这样组合。查看菜票上的配方。',
  '换台面':'台面已经占用。换个空台面，或先拿走台上的物品。',
};

export const kitchenPickHelp = label => HELP[label] || '';

function emptyHand(t, floor) {
  if (t.kind === 'crate') return '拿' + KR_INGREDIENTS[t.ing].name;
  if (t.kind === 'plates') return t.clean ? '拿盘子' : t.dirty ? '拿脏盘' : '等回盘';
  if (t.kind === 'sink') return t.clean ? '拿盘子' : t.dirty ? '先洗碗' : '放脏盘';
  if (t.kind === 'delivery') return '先拿菜';
  if (t.item) return floor ? '捡起' : '拿起';
  return t.kind === 'board' || t.kind === 'counter' ? '空台面' : '拿/放';
}

function addIngredient(pot, ing) {
  if (pot.burnt) return '先倒掉';
  if (ing.id !== 'rice' && !isSoupIngredient(ing.id)) return '看菜票';
  if (isPotFull(pot)) return '锅已满';
  if (pot.items.length && pot.items[0] !== ing.id) return '换口锅';
  if (canCombine(ing, pot)) return ing.id === 'rice' ? '下锅' : '下锅(' + (pot.items.length + 1) + '/' + potReadyCount(pot) + ')';
  return !ing.chopped && KR_INGREDIENTS[ing.id]?.chop ? '先切菜' : '看菜票';
}

function servePot(pot, plate) {
  if (pot.burnt) return '先倒掉';
  if (!pot.items.length) return '先加料';
  if (!isPotFull(pot)) return '还缺料';
  if (!pot.done) return '等煮熟';
  return canCombine(pot, plate) ? '盛出' : '换盘子';
}

function combineLabel(h, item) {
  if (item.t === 'pot' && h.t === 'ing') return addIngredient(item, h);
  if (item.t === 'pot' && h.t === 'plate') return servePot(item, h);
  if (item.t === 'plate' && h.t === 'pot') return servePot(h, item);
  if (canCombine(h, item)) return h.t === 'plate' || item.t === 'plate' ? '装盘' : '组合';
  const ing = h.t === 'ing' ? h : item;
  const plate = h.t === 'plate' ? h : item;
  if (ing.t !== 'ing' || plate.t !== 'plate') return '换台面';
  if (plate.dirty || plate.items.length >= 3) return '换盘子';
  return !ing.chopped && KR_INGREDIENTS[ing.id]?.chop ? '先切菜' : '先下锅';
}

export function kitchenPickLabel(h, t) {
  if (!t) return h ? '丢地上' : '拿/放';
  if (t.fire > 0) return '先灭火';
  const floor = t.kind === 'floor' || t.kind === 'ice' || t.kind === 'gang' || t.crossing;
  if (!h) return emptyHand(t, floor);
  if (t.kind === 'delivery') return h.t === 'plate' && !h.dirty && h.items.length ? '出餐' : '先装盘';
  if (t.kind === 'trash' && (h.t === 'ing' || h.t === 'pot' || h.t === 'plate')) return h.burnt || h.spoiled ? '再生' : '倒掉';
  if (t.kind === 'sink') return h.t === 'dirty' || h.dirty ? '放水槽' : '放脏盘';
  if (t.kind === 'plates' && h.t === 'dirty') return '去水槽';
  if (t.kind === 'plates') return h.t === 'plate' && !h.dirty && !h.items.length ? '放回盘架' : '放盘架';
  if (t.kind === 'crate') return '先放下';
  if (floor && !canCombine(h, t.item)) return '丢地上';
  if (t.item) return combineLabel(h, t.item);
  if (t.kind === 'stove') return h.t === 'pot' ? '放下' : '先放锅';
  if (t.kind === 'board' || t.kind === 'counter' || t.kind === 'belt') return '放下';
  return h.t === 'dirty' ? '去水槽' : '拿/放';
}
