// 只读当前生产轮、待用料槽和一份备餐。结算由牧场与手作规则负责。
import { ANIMAL, PANTRY, RECIPE, HOUSING, availableIngredient, getAnimalHousing, homesteadDay, recipeCost } from './homestead.js';
import { CROP } from './farming.js';
import { goodInputs } from './ranch-life.js';

const count = (state, id) => availableIngredient(state, id) + (PANTRY[id + '_prime'] ? availableIngredient(state, id + '_prime') : 0);
const milkFor = { yogurt: 1, cheese: 2 };
const base = id => id.replace(/_prime$/, '');

export function mealReserve(state) {
  const prep = state.homestead?.prep;
  if (!prep || !RECIPE[prep.recipe]) return null;
  const needs = new Map();
  for (const [id, n] of recipeCost(prep.recipe, prep.variant)) needs.set(id, (needs.get(id) || 0) + n);
  // 仅为尚未加工的乳制品保留鲜奶。优选和普通鲜奶都可用，各份不能重复计算。
  for (const [item, quantity] of Object.entries(milkFor)) {
    const missing = (needs.get(item) || 0) - count(state, item);
    if (missing > 0) needs.set('milk', (needs.get('milk') || 0) + missing * quantity);
  }
  const need = id => needs.get(base(id)) || 0;
  const spare = id => Math.max(0, count(state, base(id)) - need(id));
  const lack = id => Math.max(0, need(id) - count(state, base(id)));
  return { ...prep, name: RECIPE[prep.recipe].name, need, spare, lack };
}

// 阻止无意用掉已追踪材料，同时保留玩家临时改主意的选择。
export function mealConflict(state, action) {
  const reserve = mealReserve(state);
  if (!reserve) return null;
  const n = action.count || 1;
  let inputs;
  switch (action.type) {
    case 'sellIngredient': inputs = [[base(action.item), n]]; break;
    case 'makeFeed': inputs = [['wheat', n]]; break;
    case 'craft': inputs = goodInputs(state, action.good) || []; break;
    case 'process': inputs = [['milk', Math.max(0, n - reserve.lack(action.item)) * milkFor[action.item]]]; break;
    case 'quickCook':
    case 'cookStart':
      if (action.recipe === reserve.recipe && action.variant === reserve.variant) return null;
      inputs = recipeCost(action.recipe, action.variant).map(([id, amount]) => [id, amount * n]);
      break;
    default: return null;
  }
  // 普通和优选共用同一份可用余量，拆成多行逐项比较会重复使用这份余量。
  const totals = new Map();
  for (const [id, amount] of inputs) {
    const kind = base(id);
    totals.set(kind, (totals.get(kind) || 0) + amount);
  }
  const items = [...totals].filter(([id, amount]) => reserve.need(id) && amount > reserve.spare(id))
    .map(([id, amount]) => ({ id, name: PANTRY[id]?.name || CROP[id].name, amount: amount - reserve.spare(id) }));
  if (!items.length) return null;
  // 占用量不变时，普通奶换成优选奶仍需让玩家重新确认。
  const stock = [...totals.keys()].map(id => [id, availableIngredient(state, id), availableIngredient(state, id + '_prime')]);
  return { recipe: reserve.recipe, variant: reserve.variant, name: reserve.name, items, stock };
}

function careStep(row, hasFeed) {
  if (!row.housed && !row.ready) return 'house';
  // 产物满仓时下一轮会在收取后立刻开始。先陪伴，才能让已排队的普通饲料带上优选。
  if (row.ready === 4 && row.waiting && row.canPrime && row.housed) return 'pet';
  if (row.ready) return 'collect';
  if (row.canPrime) return 'pet';
  if (row.hungry || row.needsRation) return hasFeed ? 'feed' : 'supply';
  return 'wait';
}

const cycleRank = { collect: 0, pet: 1, feed: 2, supply: 3, house: 4, wait: 5 };

export function animalCarePlan(state, animals = state.homestead?.animals || [], now = Date.now()) {
  const housing = getAnimalHousing(state), reserve = mealReserve(state);
  const day = homesteadDay(Math.max(now, state.homestead?.lastNow || 0));
  const food = count(state, 'feed');
  const rows = animals.map(animal => {
    const def = ANIMAL[animal.kind], product = def.product;
    const ready = animal.ready + animal.readyPrime, housed = !!housing.assignments[animal.id];
    const waiting = animal.feed, grass = animal.emergency, active = animal.cycleAt > 0;
    const cared = animal.petDay === day, pending = animal.carePending;
    const row = {
      id: animal.id, name: animal.name, kind: animal.kind, product, ready, housed, waiting, grass, active, cared, pending,
      prime: animal.readyPrime, cyclePrime: animal.cyclePrime, cycleGrass: animal.cycleEmergency, end: animal.cycleAt,
      home: Object.values(HOUSING).find(home => home.kinds.includes(animal.kind)),
      needed: reserve?.lack(product) || 0, canPrime: !pending && !cared,
      hungry: housed && !active && !animal.pausedMs && !waiting && !grass && ready < 4,
      needsRation: pending && !waiting && ready < 4,
    };
    row.action = careStep(row, food > 0);
    return row;
  });
  const priority = (a, b) => Number(!!b.needed) - Number(!!a.needed) || Number(b.pending) - Number(a.pending);
  const schedule = rows.slice().sort((a, b) => cycleRank[a.action] - cycleRank[b.action] || priority(a, b) || a.end - b.end);
  const hungry = rows.filter(row => row.hungry).sort(priority);
  const ration = hungry.slice(0, food).map(row => row.id);
  const closest = rows.filter(row => row.active).sort((a, b) => a.end - b.end)[0];
  return { rows, schedule, hungry, ration, closest, food, reserve, day };
}
