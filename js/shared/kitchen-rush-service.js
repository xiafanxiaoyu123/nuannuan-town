// 同一份订单计划驱动手动指路和副厨。只选择现存工作台，不直接生成食物、扣料或发分。
import { KR_INGREDIENTS, KR_RECIPES, krLevel } from './kitchen-rush-levels.js';

const isClean = item => item?.t === 'plate' && !item.dirty;
const ready = item => item?.t === 'ing' && (item.chopped || item.id === 'rice');
const edible = item => item?.t === 'pot' && !item.burnt;
const needIds = recipe => recipe.plate.map(token => token.replace('soup_', ''));
const foodName = id => KR_INGREDIENTS[id]?.name || '食材';
const fits = (plate, rec) => isClean(plate) && plate.items.every(id => rec.plate.includes(id)) &&
  plate.items.length <= rec.plate.length && new Set(plate.items).size === plate.items.length;
const prepared = (plate, rec) => fits(plate, rec) && plate.items.length === rec.plate.length;

export function focusedOrder(k, candidates = k.orders) {
  const chosen = candidates.find(o => o.id === k.focusOrderId && o.left > 0);
  if (chosen) return chosen;
  const first = candidates.find(o => o.left > 0);
  if (!first) return null;
  return candidates.filter(o => o.left > 0 && o.recipe === first.recipe)
    .sort((a, b) => Number(!!b.vip) - Number(!!a.vip) || a.left - b.left)[0];
}

export function focusOrder(k, id) {
  if (!k || k.isCamp || !k.orders.some(o => o.id === id && o.left > 0)) return false;
  k.focusOrderId = id;
  return true;
}

function requirements(rec, things) {
  const ids = needIds(rec);
  const best = things.filter(item => fits(item, rec)).sort((a, b) => b.items.length - a.items.length)[0];
  return rec.plate.map((token, i) => {
    const id = ids[i], amount = token.startsWith('soup_') ? 3 : 1;
    const heat = amount === 3 || id === 'rice';
    const pots = heat ? things.filter(item => edible(item) && item.items[0] === id) : [];
    const pot = pots.sort((a, b) => b.items.length - a.items.length || b.prog - a.prog)[0];
    const loose = things.filter(item => item?.t === 'ing' && item.id === id);
    const plated = !!best?.items.includes(token);
    const inside = pot?.items.length || 0;
    const done = plated || (heat ? !!pot?.done : loose.some(ready));
    return { id, token, amount, heat, pot, loose, plated, inside, done, missing: plated ? 0 : Math.max(0, amount - inside - loose.length) };
  });
}

// 对于两碗同名浓汤，只看装得最多的一口锅，避免把分在两口锅里的食材合算。
export function kitchenProgress(k, order = focusedOrder(k)) {
  const recipe = KR_RECIPES[order?.recipe || k.level.recipes[0]];
  const items = k.tiles.map(t => t.item).concat(k.chefs.map(c => c.hold)).filter(Boolean);
  const needs = requirements(recipe, items);
  const complete = needs.every(n => n.plated);
  const label = needs.map(n => {
    if (n.plated) return foodName(n.id) + '已装';
    if (n.done) return foodName(n.id) + '✓';
    if (n.inside === n.amount) return foodName(n.id) + '煮中';
    if (n.heat && n.amount === 3) return `同锅 ${n.inside}/3`;
    return foodName(n.id) + (n.loose.length ? '备中' : '待取');
  }).join(' · ');
  return { order, recipe, needs, complete, label: complete ? '装好 · 可出餐' : label };
}

function task(tile, label, action = 'pick') {
  if (!tile) return null;
  return { tile, c: tile.c, r: tile.r, action, label };
}

// 全程目标必须等打烊后定案。过关前的状态只作进度提示，不发第二遍奖励。
export function kitchenSecret(k, score, closed) {
  if (k.isCamp || k.roomRole === 'guest') return null;
  const st = k.stats;
  const coop = k.coop || st.playedTogether || k.partnerNet;
  const goal = krLevel.checkSecretGoal(k.level.n, { ...st, served: k.served, coop, score, soloScore: score });
  const allDay = goal.kind !== 'hot_streak';
  const qualifies = !!(goal.done && k.served && (!allDay || closed));
  const hints = {
    no_burn: st.burnt || st.fires ? '本场有糊锅或起火' : '至少送 3 单并坚持到打烊',
    zero_drop: st.waterDrops || st.dropped ? '本场有落水或丢地' : '抛投 2 次、送 2 单并保持到打烊',
    solo_carry: coop || st.switches ? '单人全程不换厨师' : `同一位主厨拿到 ${goal.target} 分`,
    hot_streak: `热送 ${st.maxHotStreak || 0}/${goal.target} · 耐心至少 65%`,
  };
  return { ...goal, done: qualifies, passed: qualifies, bonus: qualifies ? goal.reward : 0, hint: hints[goal.kind] };
}

function needCleanPlate(k) {
  if (!k.level.mech.includes('sink')) return false;
  if (k.tiles.some(t => t.clean > 0 || isClean(t.item)) || k.chefs.some(c => isClean(c.hold))) return false;
  return k.tiles.some(t => t.dirty > 0 || t.item?.t === 'dirty') || k.chefs.some(c => c.hold?.t === 'dirty');
}

const CAMP_BY_NEED = {
  soup: { lesson: 1, name: '三份同锅' },
  plate: { lesson: 2, name: '配菜' },
  cross: { lesson: 3, name: '抛投' },
  wash: { lesson: 4, name: '洗盘' },
  fire: { lesson: 5, name: '灭火' },
};

export function kitchenPractice(k) {
  const { stats, level } = k;
  if (stats.fires || stats.burnt) return CAMP_BY_NEED.fire;
  if (stats.waterDrops) return CAMP_BY_NEED.cross;
  if (needCleanPlate(k)) return CAMP_BY_NEED.wash;
  if (stats.rejected) return CAMP_BY_NEED.plate;
  if (level.mech.includes('split')) return CAMP_BY_NEED.cross;
  if (level.mech.includes('belt')) return CAMP_BY_NEED.wash;
  return CAMP_BY_NEED.soup;
}

export function kitchenReview(k) {
  const st = k.stats;
  if (st.fires) return `起火 ${st.fires} 次，火苗出现时点灭火，再重新下锅。`;
  if (st.burnt) return `糊锅 ${st.burnt} 次，最后一份下锅前就取盘等熟。`;
  if (st.waterDrops) return `有 ${st.waterDrops} 份落水，先靠近船沿再抛投。`;
  if (needCleanPlate(k)) return '没有干净盘子了。把脏盘送到水槽，按住操作洗净，再取出装菜。';
  if (st.knocked) return `推车撞到 ${st.knocked} 次，看见预警先离开斑马线。`;
  if (st.rejected) return `有 ${st.rejected} 次没对上菜，点菜票核对同盘配料。`;
  if (!k.served) {
    const waiting = kitchenProgress(k);
    if (waiting.complete) return '装盘后送到餐铃处，按拿放完成出餐。';
    if (waiting.needs.some(n => n.done && n.heat)) return '汤煮好了，拿一只干净盘子到灶边盛出。';
    if (k.level.mech.includes('split')) return '左边切好放中间，右边接走，同锅放三份。';
    if (waiting.needs.some(n => n.inside > 0)) return '同一口锅装满三份切好的同种食材才会煮熟。';
    return '先点菜票，再跟着厨师颜色点做一步。';
  }
  if (k.failed) return `超时 ${k.failed} 单，先点红票赶做，送糖可延长耐心。`;
  if (k.level.mech.includes('sink') && !st.washed) return '等火候时把脏盘送进水槽，按住操作洗盘。';
  if (k.coop && !st.synergy) return '两人各切一份，合在同一锅可拿合璧小费。';
  return `最长连送 ${k.bestCombo} 单，趁热把成品放案板精修再出餐。`;
}

function workbench(k, chef, view) {
  const { ai, reach, blocked } = view;
  const usable = k.tiles.filter(t => t.fire <= 0 && !t.onFire && !blocked(t) && reach(t) < Infinity);
  function nearest(filter) {
    let best = null, cost = Infinity;
    for (const t of usable) {
      if (!filter(t)) continue;
      const d = reach(t);
      if (d < cost) { best = t; cost = d; }
    }
    return best;
  }
  const supply = () => nearest(t => (t.kind === 'plates' || t.kind === 'sink') && t.clean > 0)
    || nearest(t => isClean(t.item) && !t.item.items.length);
  const pan = id => usable.find(t => id !== 'rice' && t.kind === 'stove' && edible(t.item) && t.item.items[0] === id && t.item.items.length === 2)
    || usable.find(t => id !== 'rice' && t.kind === 'stove' && edible(t.item) && t.item.items[0] === id && t.item.items.length === 1)
    || usable.find(t => t.kind === 'stove' && edible(t.item) && t.item.items.length === 0);
  const board = () => nearest(t => t.kind === 'board' && !t.item);
  const free = () => nearest(t => t.kind === 'counter' && !t.item) || board();
  const pass = () => nearest(t => t.kind === 'counter' && t.c === 6 && t.r > 0 && t.r < k.rows - 1 && !t.item)
    || nearest(t => t.kind === 'belt' && !t.crossing && !t.item);
  const wash = () => task(nearest(t => t.kind === 'sink' && t.dirty > 0), '按住洗盘', 'act')
    || task(nearest(t => t.kind === 'plates' && t.dirty > 0 && !t.clean), '拿脏盘')
    || task(nearest(t => t.item?.t === 'dirty'), '拿脏盘');
  return { ai, chef, nearest, supply, pan, board, free, pass, wash, ...view };
}

function rescueTask(k, w) {
  const h = w.chef.hold;
  const fire = k.tiles.find(t => (t.fire > 0 || t.onFire) && w.reach(t) < Infinity);
  if (h?.t === 'ext') return fire ? task(fire, '按住灭火', 'act') : task(w.free(), '放回灭火器');
  if (fire && !h && !w.ai) return task(w.nearest(t => t.item?.t === 'ext'), '拿灭火器');
  if (h?.t === 'dirty') return task(w.nearest(t => t.kind === 'sink'), '放入水槽');
  if (h?.t !== 'pot') return null;
  if (h.burnt) return task(w.nearest(t => t.kind === 'trash'), '倒掉糊锅');
  return task(w.nearest(t => t.kind === 'stove' && !t.item), '放回灶台');
}

function deliverTask(k, w, plate) {
  const match = k.orders.some(o => prepared(plate, KR_RECIPES[o.recipe]));
  if (!match || !plate.items.length) return null;
  const exit = w.nearest(t => t.kind === 'delivery');
  if (k.level.n === 11 && w.allowFinish(plate)) {
    const bar = w.nearest(t => t.kind === 'belt' && !t.item && t.r === 2 && t.c >= 8);
    if (bar) return task(bar, '履带交单');
  }
  if (exit && w.allowFinish(plate)) return task(exit, '送到出餐口');
  if (k.drift?.apart) return task(k.tiles.find(t => t.kind === 'gang'), '等浮桥合拢', 'wait');
  return task(w.free(), '留给搭档出餐');
}

function nearlyCooked(n, peer) {
  return n.heat && n.inside > 0 && n.inside + 1 === n.amount &&
    peer.hold?.id === n.id && ready(peer.hold);
}

function fillPlate(k, w, p, plate) {
  const serve = deliverTask(k, w, plate);
  if (serve) return serve;
  if (plate.items.length && !fits(plate, p.recipe)) {
    const other = k.orders.find(o => fits(plate, KR_RECIPES[o.recipe]));
    if (!other) return task(w.nearest(t => t.kind === 'trash'), '回收错盘');
    return task(w.free(), '暂放另一单');
  }
  const peer = k.chefs.find(c => c !== w.chef);
  const hot = p.needs.find(n => n.heat && !n.plated && (n.inside === n.amount || nearlyCooked(n, peer)));
  if (hot) {
    const stove = w.nearest(t => t.item === hot.pot);
    if (stove) {
      const name = hot.id === 'rice' ? '米饭' : '浓汤';
      return hot.done ? task(stove, '盛' + name) : task(stove, '等熟盛' + name, 'pour');
    }
  }
  for (const n of p.needs) {
    if (plate.items.includes(n.token) || n.heat) continue;
    const t = w.nearest(t => ready(t.item) && t.item.id === n.id);
    if (t) return task(t, `装${foodName(n.id)}`);
  }
  if (k.drift?.apart && p.needs.every(n => !n.missing)) return task(k.tiles.find(t => t.kind === 'gang'), '等浮桥合拢', 'wait');
  return task(w.free(), '暂放餐盘');
}

function carryFood(w, p, h) {
  const id = h.id, name = foodName(id);
  if (!ready(h)) return task(w.board(), `按住切${name}`, 'act') || task(w.pass() || w.free(), '放在空台');
  const requested = p.needs.find(n => n.id === id);
  if (!requested && p.order) return task(w.free(), '暂放' + name);
  const heat = requested ? requested.heat : !['lettuce', 'fish'].includes(id);
  if (heat) {
    const pan = w.pan(id);
    if (pan) return task(pan, id === 'rice' ? '生米下锅' : `下锅 ${pan.item.items.length + 1}/3`);
  } else {
    const dish = w.nearest(t => fits(t.item, p.recipe) && !t.item.items.includes(id));
    if (dish) return task(dish, `装${name}`);
  }
  return task(w.pass() || w.free(), heat ? '交给搭档下锅' : '放下等装盘');
}

function plateTask(k, w, p) {
  const peer = k.chefs.find(c => c !== w.chef);
  if (w.peerPlating || (isClean(peer.hold) && fits(peer.hold, p.recipe))) return null;
  const full = w.nearest(t => prepared(t.item, p.recipe) && w.allowFinish(t.item));
  if (full) return task(full, '端起成品');
  const readyToPlate = p.needs.some(n => {
    if (n.plated || (!n.done && n.inside !== n.amount && !nearlyCooked(n, peer))) return false;
    return !!w.nearest(t => n.heat ? t.item === n.pot : ready(t.item) && t.item.id === n.id);
  });
  if (!readyToPlate || !p.needs.every(n => n.done || n.inside === n.amount || nearlyCooked(n, peer))) return null;
  const partial = w.nearest(t => fits(t.item, p.recipe) && t.item.items.length);
  if (w.ai && !w.canPlate(partial?.item, p.needs)) return null;
  const source = partial || w.supply();
  return source ? task(source, partial ? '接过餐盘' : '拿干净盘') : w.wash();
}

function prepTask(k, w, p) {
  // 两位厨师分头备第二种原料，优先接走已在台面上的食材。
  const second = w.chef === k.chefs[1];
  const needs = second && p.needs.length > 1 ? [...p.needs].reverse() : p.needs;
  for (const n of needs) {
    if (n.done || n.inside >= n.amount) continue;
    const board = w.nearest(t => t.kind === 'board' && t.item?.id === n.id && !t.item.chopped);
    if (board) return task(board, `按住切${foodName(n.id)}`, 'act');
    if (n.id !== 'rice' && w.board()) {
      const raw = w.nearest(t => t.item?.t === 'ing' && t.item.id === n.id && !ready(t.item));
      if (raw) return task(raw, `取回${foodName(n.id)}`);
    }
    if (!n.heat) continue;
    const stove = w.pan(n.id);
    const loose = w.nearest(t => ready(t.item) && t.item.id === n.id &&
      (stove || (t.kind !== 'belt' && !(t.kind === 'counter' && t.c === 6) && w.pass())));
    if (loose) return task(loose, n.id === 'rice' ? '拿起生米' : `拿起切好的${foodName(n.id)}`);
  }
  for (const n of needs) {
    if (n.missing <= 0 || !w.mayPrep(n, p)) continue;
    if (n.id === 'rice' ? !w.pan(n.id) && !w.pass() : !w.board()) continue;
    const source = w.nearest(t => t.kind === 'crate' && t.ing === n.id);
    if (source) return task(source, `拿${foodName(n.id)}`);
  }
  return null;
}

export function kitchenTask(k, chef, view, progress = kitchenProgress(k)) {
  const w = workbench(k, chef, view), h = chef.hold;
  const urgent = rescueTask(k, w);
  if (urgent) return urgent;
  if (h?.t === 'plate') return fillPlate(k, w, progress, h);
  if (h?.t === 'ing') return carryFood(w, progress, h);
  if (h) return null;
  const dish = plateTask(k, w, progress);
  if (dish) return dish;
  if (!w.ai) {
    const burnt = w.nearest(t => t.item?.t === 'pot' && t.item.burnt);
    if (burnt) return task(burnt, '端走糊锅');
  }
  const prep = prepTask(k, w, progress);
  if (prep) return prep;
  if (w.ai) return w.wash();
  const waiting = progress.needs.find(n => n.heat && n.inside === n.amount && !n.done);
  if (waiting && !isClean(k.chefs.find(c => c !== chef)?.hold)) return task(w.supply(), '取盘等煮熟');
  return w.wash();
}
