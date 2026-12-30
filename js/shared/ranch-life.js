// 牧场的长期生活：过法、手作、个体纪念、陪坐和动物之间的关系。
// 只读写 state.live.ranch 与食材柜库存，不进 homestead 的严格字段表，旧版本读到新档会原样保留。
import { PANTRY, availableIngredient, homesteadDay } from './homestead.js';

export const RANCH_WAY_IDS = Object.freeze(['self_sufficient', 'small_dairy', 'fiber_studio']);
export const ANIMAL_MARKS = Object.freeze(['first_touch', 'first_best', 'first_company', 'first_walk']);
export const GOODS_MAX = 9;
const DAIRY_EVERY = 3;

// 做好的手作放在篮子里，下次去对应的店打工时自动带上一份（上家刚送来的货优先，不叠加）。
export const RANCH_GOODS = Object.freeze({
  butter: Object.freeze({ id: 'butter', name: '手作黄油', from: Object.freeze(['milk', 'goat_milk']), need: 2, shop: 'bakery', shopName: '面包房', dairy: true }),
  mayo: Object.freeze({ id: 'mayo', name: '蛋黄酱', from: Object.freeze(['egg', 'duck_egg']), need: 2, shop: 'bistro', shopName: '奇妙料理屋', dairy: true }),
  cloth: Object.freeze({ id: 'cloth', name: '手织布料', from: Object.freeze(['wool', 'rabbit_fur', 'alpaca_fiber']), need: 3, shop: 'tailor', shopName: '星梦裁缝铺', dairy: false }),
});

const int = (v, max) => Number.isSafeInteger(v) && v >= 0 ? Math.min(v, max) : 0;
const plain = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

/** 读取并整理；缺字段或坏字段都退回默认值，不改传入存档。 */
export function ranchLife(state) {
  const raw = plain(state?.live?.ranch), marks = {};
  for (const [id, row] of Object.entries(plain(raw.marks)).slice(0, 64)) {
    const kept = {};
    for (const key of ANIMAL_MARKS) if (typeof plain(row)[key] === 'string') kept[key] = plain(row)[key].slice(0, 10);
    marks[id] = { ...kept, sits: int(plain(row).sits, 1e6), minutes: int(plain(row).minutes, 1e7) };
  }
  return {
    v: 1, way: RANCH_WAY_IDS.includes(raw.way) ? raw.way : '', wayDay: typeof raw.wayDay === 'string' ? raw.wayDay.slice(0, 10) : '',
    dairy: int(raw.dairy, DAIRY_EVERY - 1),
    goods: Object.fromEntries(Object.keys(RANCH_GOODS).map(id => [id, int(plain(raw.goods)[id], GOODS_MAX)])), marks,
  };
}
const write = (state, life) => { (state.live ||= {}).ranch = life; };

/** 一天定一种过法；第一次随时可选。 */
export function chooseRanchWay(state, way, now = Date.now()) {
  if (!RANCH_WAY_IDS.includes(way)) return { ok: false, message: '没有这种过法' };
  const life = ranchLife(state), day = homesteadDay(now);
  if (life.way === way) return { ok: false, message: '现在就是这样过的' };
  if (life.way && life.wayDay === day) return { ok: false, message: '今天已经定好了，明天再换' };
  life.way = way; life.wayDay = day; write(state, life);
  return { ok: true, way };
}
export const canChangeRanchWay = (state, now = Date.now()) => { const life = ranchLife(state); return !life.way || life.wayDay !== homesteadDay(now); };

export const goodCost = (state, id) => RANCH_GOODS[id].need - (id === 'cloth' && ranchLife(state).way === 'fiber_studio' ? 1 : 0);
const stockOf = (state, id) => availableIngredient(state, id) + (PANTRY[`${id}_prime`] ? availableIngredient(state, `${id}_prime`) : 0);

/** 手作要用的原料：先挑存得最多的那种，普通的先用，优选留到最后。 */
export function goodInputs(state, id) {
  const good = RANCH_GOODS[id]; if (!good) return null;
  let left = goodCost(state, id); const inputs = [];
  const kinds = [...good.from].sort((a, b) => stockOf(state, b) - stockOf(state, a));
  for (const suffix of ['', '_prime']) for (const kind of kinds) {
    const item = kind + suffix, n = PANTRY[item] ? Math.min(left, availableIngredient(state, item)) : 0;
    if (n > 0) { inputs.push([item, n]); left -= n; }
  }
  return left ? null : inputs;
}
export function craftRanchGood(state, id) {
  const good = RANCH_GOODS[id]; if (!good) return { ok: false, message: '没有这种手作' };
  const life = ranchLife(state);
  if (life.goods[id] >= GOODS_MAX) return { ok: false, message: `篮子里已经有 ${GOODS_MAX} 份${good.name}了，先带去${good.shopName}用掉吧` };
  const inputs = goodInputs(state, id);
  if (!inputs) return { ok: false, message: '原料还不够' };
  const pantry = state.homestead.pantry;
  for (const [item, n] of inputs) { pantry[item] -= n; if (!pantry[item]) delete pantry[item]; }
  const extra = good.dairy ? dairyBonus(life) : 0, made = Math.min(GOODS_MAX - life.goods[id], 1 + extra);
  life.goods[id] += made; write(state, life);
  return { ok: true, id, inputs, count: made, extra: made > 1, message: `做好了${made}份${good.name}，下次去${good.shopName}会自动带上` };
}
function dairyBonus(life) {
  if (life.way !== 'small_dairy') return 0;
  life.dairy = (life.dairy + 1) % DAIRY_EVERY;
  return life.dairy === 0 ? 1 : 0;
}

/** 去打工前看一眼篮子；consume 只在真正结算时传 true。 */
export function ranchSupply(state, shopId, consume = false) {
  const good = Object.values(RANCH_GOODS).find(item => item.shop === shopId);
  if (!good) return null;
  const life = ranchLife(state);
  if (!life.goods[good.id]) return null;
  if (consume) { life.goods[good.id]--; write(state, life); }
  return { from: 'ranch', to: shopId, name: good.name, bonus: 0.08, desc: `家里牧场做的「${good.name}」，下局营收 +8%`, stars: 1 };
}

/** 第一次才返回纪念编号；动物离开后它的那页一并收走。 */
export function markAnimal(state, animalId, key, now = Date.now()) {
  const animals = state?.homestead?.animals || [];
  if (!ANIMAL_MARKS.includes(key) || !animals.some(a => a.id === animalId)) return null;
  const life = ranchLife(state), row = life.marks[animalId] || { sits: 0, minutes: 0 };
  if (row[key]) return null;
  row[key] = homesteadDay(now);
  life.marks[animalId] = row;
  for (const id of Object.keys(life.marks)) if (!animals.some(a => a.id === id)) delete life.marks[id];
  write(state, life);
  return key;
}
export function sitWithAnimal(state, animalId, seconds, now = Date.now()) {
  if (!Number.isFinite(seconds) || seconds < 5 || !(state?.homestead?.animals || []).some(a => a.id === animalId)) return { ok: false };
  const mark = markAnimal(state, animalId, 'first_company', now), life = ranchLife(state), row = life.marks[animalId];
  row.sits++; row.minutes += Math.max(1, Math.round(Math.min(seconds, 3600) / 60)); write(state, life);
  return { ok: true, mark, sits: row.sits, minutes: row.minutes };
}

/** 牧场原有动作成功后的补充：记纪念、按过法多给一点。调用方负责同一次保存。 */
export function afterRanchAction(state, action, result, before, now = Date.now()) {
  const marks = [], note = (id, key) => { if (markAnimal(state, id, key, now)) marks.push({ animalId: id, key }); };
  if (action.type === 'pet') note(action.animalId, 'first_touch');
  if (action.type === 'collect') for (const a of before) if (a.readyPrime > 0) note(a.id, 'first_best');
  const way = ranchLife(state).way, pantry = state.homestead?.pantry;
  if (action.type === 'makeFeed' && way === 'self_sufficient' && pantry) {
    pantry.feed = (pantry.feed || 0) + action.count;
    result.message = `${action.count}份小麦磨成了${action.count * 3}份饲料`;
  }
  if (action.type === 'process' && way === 'small_dairy' && pantry) {
    const life = ranchLife(state); let extra = 0;
    for (let i = 0; i < result.count; i++) extra += dairyBonus(life);
    write(state, life);
    if (extra) { pantry[action.item] += extra; result.message += `，还多出 ${extra} 份`; }
  }
  if (marks.length) result.marks = marks;
  return result;
}

// ——— 动物之间 ———
const PAIR_RULES = [
  { when: (a, b) => a.kind === b.kind, id: 'companion', line: (a, b) => `${a.name}和${b.name}并排待着，谁也没走开。` },
  { when: (a, b) => a.personality === 'shy' && b.personality === 'lively', id: 'avoid', line: (a, b) => `${a.name}往后退了半步，把干草让给${b.name}。` },
  { when: (a, b) => b.personality === 'shy' && a.personality === 'lively', id: 'avoid', line: (a, b) => `${b.name}往后退了半步，把干草让给${a.name}。` },
  { when: (a, b) => a.personality === b.personality, id: 'rest', line: (a, b) => `${a.name}和${b.name}一起趴下，呼吸慢慢对上。` },
  { when: () => true, id: 'greet', line: (a, b) => `${a.name}闻了闻${b.name}的鼻尖，算是打过招呼。` },
];
export const pairRule = (a, b) => PAIR_RULES.find(rule => rule.when(a, b));
export function animalBonds(list = []) {
  const animals = (Array.isArray(list) ? list : []).filter(a => a && typeof a.name === 'string').slice(0, 6), pairs = [];
  for (let i = 0; i < animals.length; i++) for (let j = i + 1; j < animals.length; j++) {
    const a = animals[i], b = animals[j], rule = pairRule(a, b);
    pairs.push({ a: a.name, b: b.name, kind: rule.id, line: rule.line(a, b) });
  }
  return { pairs, line: pairs.length ? pairs.slice(0, 2).map(pair => pair.line).join(' ') : '栏里只有一位住户，先让它熟悉你。' };
}
/**
 * 放出来吃草时往哪边走。homes 是 [{id, kind, personality, x, z}]，只在住得近的伙伴之间生效。
 * 同类并肩、同性格一起歇着、其余的隔一阵碰一次头；害羞的见到活泼的会往外让一步。
 */
export function roamSpot(self, homes, phase, reach = 7) {
  let best = null, gap = reach;
  for (const other of homes) {
    if (other.id === self.id) continue;
    const d = Math.hypot(other.x - self.x, other.z - self.z);
    if (d < gap || d === gap && best && other.id < best.id) { best = other; gap = d; }
  }
  const wander = { x: self.x + Math.sin(phase) * 1.1, z: self.z + Math.cos(phase) * 0.7 };
  if (!best) return wander;
  const kind = pairRule(self, best).id, side = self.id < best.id ? -1 : 1;
  const mid = { x: (self.x + best.x) / 2, z: (self.z + best.z) / 2 };
  if (kind === 'avoid') {
    if (self.personality !== 'shy') return wander;
    const away = gap > 0.01 ? 1.1 / gap : 0;
    return { x: self.x + (self.x - best.x) * away, z: self.z + (self.z - best.z) * away };
  }
  if (kind === 'greet' && Math.sin(phase * 0.5) < 0.2) return wander;
  const sway = kind === 'companion' ? Math.sin(phase) * 0.5 : 0;
  return { x: mid.x + side * 0.65, z: mid.z + sway };
}
