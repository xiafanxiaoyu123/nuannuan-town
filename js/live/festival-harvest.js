// 丰收节：三位居民的野餐订单。纯规则，不消耗背包、不发经济奖励。
export const BASKET_WEIGHTS = { pumpkin: 3, apple: 2, wheat: 1 };
export const HARVEST_INGREDIENTS = {
  pumpkin: { name: '南瓜', unit: '个', symbol: '🎃', note: '熬一锅暖暖的浓汤', story: '后院的南瓜今年长得圆，切开来是蜜一样的橙色。' },
  apple: { name: '苹果', unit: '个', symbol: '🍎', note: '清甜的饭后水果', story: '果树下铺了草席，落下来的苹果一个都没摔坏。' },
  wheat: { name: '麦穗', unit: '束', symbol: '🌾', note: '给长桌添一份麦香', story: '麦穗是青禾亲手割的，穗尖还带着晒过的温度。' },
};
export const HARVEST_ORDERS = [
  { id: 'man', name: '小满', dish: '热汤与面包篮', target: 8, minimum: { pumpkin: 1, wheat: 1 }, forbidden: [],
    request: '“我想煮一锅南瓜汤，再烤几块小面包。请给我南瓜和麦穗，苹果也能放一点。”',
    thanks: '小满把南瓜搬到锅边，又捧起麦穗：“热汤和面包都有着落了！等香味飘出来，就叫大家来坐。”' },
  { id: 'he', name: '青禾', dish: '果香小点篮', target: 7, minimum: { apple: 2, wheat: 1 }, forbidden: ['pumpkin'],
    request: '“我要做苹果小点，至少放两个苹果和一束麦穗吧。南瓜留给小满，这一篮清清甜甜的就好。”',
    thanks: '青禾把苹果摆成一圈：“等会儿把小点装在花边盘里，每个人都能分到甜甜的一块。”' },
  { id: 'qi', name: '七弦', dish: '长桌分享篮', target: 10, minimum: { pumpkin: 1, apple: 1, wheat: 1 }, forbidden: [],
    request: '“最后一篮留给长桌。南瓜、苹果、麦穗都放一些吧，把这座小镇的秋天分给大家。”',
    thanks: '七弦接过最后一篮：“有暖色的汤，有清甜的果，还有麦香。今晚的诗，就从‘请再坐一会儿’开始。”' },
];
// 第二组轮次订单：同一张长桌，换一组更有生活意味的约束。
export const HARVEST_ORDERS_SWEET = [
  { id: 'man', name: '小满', dish: '苹果肉桂篮', target: 9, minimum: { apple: 2, wheat: 1 }, forbidden: [],
    request: '“今天是甜香日。我想烤苹果肉桂卷，至少两个苹果和一束麦穗，南瓜可以少放一点。”',
    thanks: '小满把苹果切成薄片：“肉桂的香味一起，这条长桌就知道秋天来了。”' },
  { id: 'he', name: '青禾', dish: '南瓜花篮', target: 8, minimum: { pumpkin: 1, wheat: 2 }, forbidden: ['apple'],
    request: '“花篮里只放南瓜和麦穗吧，苹果会压坏花瓣。重量不用太满，稳稳的就好。”',
    thanks: '青禾把花篮摆正：“这样一路走过去，南瓜和麦穗都不会滚出来。”' },
  { id: 'qi', name: '七弦', dish: '暮色甜点篮', target: 11, minimum: { pumpkin: 1, apple: 2, wheat: 1 }, forbidden: [],
    request: '“最后一篮留到暮色里。南瓜、苹果、麦穗都要，甜一点也没关系。”',
    thanks: '七弦把篮子放到长桌正中：“三种颜色都齐了，今晚的句子也会是甜的。”' },
];
export const HARVEST_ROTATIONS = Object.freeze([
  Object.freeze({ id: 'classic', name: '秋日长桌', orders: HARVEST_ORDERS }),
  Object.freeze({ id: 'sweet', name: '甜香长桌', orders: HARVEST_ORDERS_SWEET }),
]);
// 重玩目标：同样的重量，换一种解题口味。
export const CHALLENGE_MODES = Object.freeze({
  standard: Object.freeze({ id: 'standard', name: '普通装篮', desc: '按小纸条配好重量和材料即可。' }),
  lean: Object.freeze({ id: 'lean', name: '少食材', desc: '每篮最多 5 件，目标达到 12 份重量时最多 6 件。' }),
  orchard: Object.freeze({ id: 'orchard', name: '果园风', desc: '这一篮不放南瓜，只用苹果和麦穗。' }),
});
export const config = {
  title: '秋收称篮摊', host: '小满', scene: '南瓜摊与丰收长桌',
  intro: '长桌还差三篮食材，小满把居民写好的小纸条摊在秤旁：“每个人想做的菜不一样，帮我们按心意装好，一会儿一起开饭！”',
  instruction: '依次为小满、青禾和七弦配篮。既要达到目标重量，也要满足各自的材料要求。南瓜3份、苹果2份、麦穗1份；点篮中食材可逐件取回，称对后亲手交付。每一轮可以挑普通、少食材或果园风。',
  steps: ['小满的热汤篮', '青禾的果香篮', '七弦的分享篮'],
  done: '三篮都送到了长桌，大家为暖暖留好了座位。',
};
const own = (map, key) => typeof key === 'string' && Object.hasOwn(map, key);
const rotation = seed => Number.isFinite(Number(seed)) ? Math.abs(Math.trunc(Number(seed))) % 2 : 0;
const groupOf = seed => Number.isFinite(Number(seed)) ? Math.abs(Math.trunc(Number(seed) / 2)) % HARVEST_ROTATIONS.length : 0;
function requirements(order, challenge) {
  if (challenge !== 'orchard') return { minimum: { ...order.minimum }, forbidden: [...order.forbidden] };
  const minimum = Object.fromEntries(Object.entries(order.minimum).filter(([id]) => id !== 'pumpkin'));
  return { minimum, forbidden: ['pumpkin'] };
}

const orchardNotes = {
  man: ['麦香野餐篮', '小满把麦穗抱在怀里，“面包出炉啦。第一块留给你！”'],
  he: ['果园花篮', '青禾给篮子系上秋叶，“正好，给大家添一篮果园的香气。”'],
  qi: ['暮色分享篮', '七弦把篮子放到桌上，“这一抹果香和麦香，我要写进今晚的诗里。”'],
};

// 切换模式时从原始纸条重算，来回切换也不会丢掉普通模式的约束。
function ordersFor(group, delta, challenge) {
  return group.orders.map(base => {
    const order = { ...base, target: base.target + delta, ...requirements(base, challenge) };
    if (challenge !== 'orchard') return order;
    const [dish, thanks] = orchardNotes[base.id];
    const needs = Object.entries(order.minimum).map(([id,n]) => n + HARVEST_INGREDIENTS[id].unit + HARVEST_INGREDIENTS[id].name);
    return { ...order, dish, thanks, request: '“这份' + dish + '只用苹果和麦穗。至少留' + needs.join('和') + '，总重凑到 ' + order.target + ' 份。”' };
  });
}

export function create(seed = 0, challenge = 'standard') {
  const n = rotation(seed), group = HARVEST_ROTATIONS[groupOf(seed)];
  return { kind: 'harvest', phase: 0, done: false, ready: false, message: '', seed: n,
    basket: [], delivered: [], hintOpen: false, weighings: 0, hintProblem: false, duet: false, memories: [],
    challenge: own(CHALLENGE_MODES, challenge) ? challenge : 'standard', rotation: group.id,
    orders: ordersFor(group, n, challenge) };
}
export const basketWeight = basket => basket.reduce((sum, id) => sum + (BASKET_WEIGHTS[id] || 0), 0);
export function weightGauge(order, basket) {
  const now = basketWeight(basket), target = order.target;
  return { now, target, pct: target ? Math.min(1.5, now / target) : 0, over: Math.max(0, now - target), under: Math.max(0, target - now) };
}
export function assess(order, basket, challenge = 'standard') {
  const counts = Object.fromEntries(Object.keys(BASKET_WEIGHTS).map(id => [id, basket.filter(a => a === id).length]));
  const weight = basketWeight(basket);
  const { minimum: minMap, forbidden: forbidList } = requirements(order, challenge);
  const missing = Object.entries(minMap).filter(([id, n]) => counts[id] < n).map(([id, n]) => ({ id, count: n - counts[id] }));
  const unwanted = forbidList.filter(id => counts[id] > 0);
  const baseOk = weight === order.target && !missing.length && !unwanted.length;
  const leanCap = order.target >= 12 ? 6 : 5;
  const challengeOk = challenge === 'lean' ? basket.length <= leanCap : challenge === 'orchard' ? counts.pumpkin === 0 : true;
  return { counts, weight, missing, unwanted, challengeOk, challenge, limit: challenge === 'lean' ? leanCap : 12, ok: baseOk && challengeOk };
}
// 给提示和检查共用的所有计数组合；材料摆放顺序不影响菜篮。
export function solutions(order, challenge = 'standard') {
  const found = [];
  for (let p = 0; p <= Math.floor(order.target / 3); p++) for (let a = 0; a <= Math.floor(order.target / 2); a++) {
    const w = order.target - p * 3 - a * 2;
    if (w < 0) continue;
    const basket = [...Array(p).fill('pumpkin'), ...Array(a).fill('apple'), ...Array(w).fill('wheat')];
    if (basket.length <= 12 && assess(order, basket, challenge).ok) found.push(basket);
  }
  return found.sort((a, b) => a.length - b.length);
}
// 两级提示：先指出哪里不合适，再给一份示例。
export function problemsOf(order, basket, challenge = 'standard') {
  const r = assess(order, basket, challenge), list = [];
  if (r.weight < order.target) list.push('还差 ' + (order.target - r.weight) + ' 份重量');
  if (r.weight > order.target) list.push('重了 ' + (r.weight - order.target) + ' 份');
  if (r.unwanted.length && challenge !== 'orchard') list.push('这一篮不需要' + r.unwanted.map(id => HARVEST_INGREDIENTS[id].name).join('、'));
  if (r.missing.length) list.push('还需要' + r.missing.map(({ id, count }) => '至少再添 ' + count + ' ' + HARVEST_INGREDIENTS[id].unit + HARVEST_INGREDIENTS[id].name).join('、'));
  if (challenge === 'lean' && !r.challengeOk) list.push('少食材挑战最多 ' + r.limit + ' 件，现在是 ' + basket.length + ' 件');
  if (challenge === 'orchard' && r.counts.pumpkin > 0) list.push('果园风这一篮不放南瓜');
  return list;
}
// 居民根据实际组合说不同的话：不是只回一句通用感谢。
export function reaction(order, basket, challenge = 'standard') {
  if (!basket.length) return order.name + '：“篮子还是空的，慢慢挑。”';
  const r = assess(order, basket, challenge);
  if (r.ok) return order.name + '：“' + describe(basket) + '，分量刚刚好，这一篮我要亲手接过去。”';
  if (challenge === 'lean' && !r.challengeOk) return order.name + '：“这篮最多装 ' + r.limit + ' 件，试试分量重一点的食材吧。”';
  if (r.unwanted.length) return order.name + '：“' + r.unwanted.map(id => HARVEST_INGREDIENTS[id].name).join('、') + '先别放，换点别的更合这一篮。”';
  if (r.missing.length) return order.name + '：“还差' + r.missing.map(({ id, count }) => count + ' ' + HARVEST_INGREDIENTS[id].unit + HARVEST_INGREDIENTS[id].name).join('和') + '呢。”';
  if (r.weight > order.target) return order.name + '：“篮子有点满了，先取回一件再称一次吧。”';
  return order.name + '：“再添一点就到 ' + order.target + ' 份了。”';
}
// 原料来源故事联动：只读玩家真实种过的作物，不消耗材料。
export function sourceNote(id, crops) {
  const item = HARVEST_INGREDIENTS[id]; if (!item) return '';
  const grown = crops && typeof crops === 'object' && crops[id] > 0;
  return grown ? '你今年收过' + item.name + '：' + item.story : '摊上的' + item.name + '：' + item.story;
}
// 同屏分工：一人核对小纸条，一人装篮。
export const roleHint = state => state?.duet ? '双人手作：小满念条件，暖暖装篮；两个人一起称一称。' : '一个人慢慢装，点篮中食材可以逐件取回。';
const describe = basket => Object.keys(BASKET_WEIGHTS).map(id => [id, basket.filter(a => a === id).length]).filter(([, n]) => n).map(([id, n]) => n + HARVEST_INGREDIENTS[id].unit + HARVEST_INGREDIENTS[id].name).join('、');
export function step(s, action) {
  if (!s || s.kind !== 'harvest' || s.done || !action || typeof action !== 'object') return false;
  const order = s.orders[s.phase];
  if (!order) return false;
  if (action.type === 'mode') {
    if (!own(CHALLENGE_MODES, action.id) || s.basket.length || s.phase > 0 || s.delivered.length) return false;
    s.challenge = action.id; s.ready = false;
    s.orders = ordersFor(HARVEST_ROTATIONS.find(group => group.id === s.rotation), s.seed, action.id);
    s.message = '换成' + CHALLENGE_MODES[action.id].name + '：' + CHALLENGE_MODES[action.id].desc;
    return true;
  }
  if (action.type === 'duet') {
    s.duet = !s.duet; s.message = s.duet ? '两个人来装这一篮：一个人念小纸条，一个人把食材放进去，最后一起称。' : '回到一个人装篮。已经放好的食材都保留。';
    return true;
  }
  if (action.type === 'hintProblem') {
    s.hintProblem = !s.hintProblem;
    const problems = problemsOf(order, s.basket, s.challenge);
    s.message = s.hintProblem ? (problems.length ? '先看看哪里不合适：' + problems.join('；') + '。' : '这一篮的条件都满足了，可以称一称再交付。') : '问题提示收起来了，小纸条还在上面。';
    return true;
  }
  if (action.type === 'basket') {
    if (!own(BASKET_WEIGHTS, action.id) || s.basket.length >= 12) return false;
    s.basket.push(action.id); s.ready = false;
    const gauge = weightGauge(order, s.basket);
    s.message = gauge.over > 0 ? '篮子重了 ' + gauge.over + ' 份。点篮中的食材就能逐件取回，不用全部重装。' : '放入' + HARVEST_INGREDIENTS[action.id].name + '。装好后点“称一称”，一起核对小纸条。'; return true;
  }
  if (action.type === 'remove' || action.type === 'undo') {
    const index = action.type === 'undo' ? s.basket.length - 1 : action.index;
    if (!Number.isInteger(index) || index < 0 || index >= s.basket.length) return false;
    const id = s.basket.splice(index, 1)[0]; s.ready = false;
    s.message = '取回一份' + HARVEST_INGREDIENTS[id].name + '，其余食材都留在篮中。'; return true;
  }
  if (action.type === 'hint') {
    s.hintOpen = !s.hintOpen;
    const choices = solutions(order, s.challenge);
    s.message = s.hintOpen ? '一种配法是：' + describe(choices[s.seed % Math.max(1, choices.length)] || []) + (choices.length > 1 ? '。也可以试其他配法。' : '。') : '配法提示收起来了，订单要求还在上面。'; return true;
  }
  if (action.type === 'weigh') {
    s.weighings++; const result = assess(order, s.basket, s.challenge); s.ready = result.ok;
    if (s.ready) { s.message = '刚好 ' + order.target + ' 份，材料也齐了！' + order.name + '已经在长桌边等你，准备好就亲手把篮子交过去。'; return true; }
    s.message = (result.weight === order.target ? '重量刚好，不过还有条件要看看：' : '') + problemsOf(order, s.basket, s.challenge).join('；') + '。篮子保留，可以慢慢调整。'; return false;
  }
  if (action.type === 'next' && s.ready) {
    const gauge = weightGauge(order, s.basket);
    s.memories.push({ orderId: order.id, name: order.name, dish: order.dish, basket: [...s.basket], reaction: reaction(order, s.basket, s.challenge), weight: gauge.now, target: gauge.target });
    s.delivered.push({ id: order.id, name: order.name, dish: order.dish, target: order.target, basket: [...s.basket], reaction: reaction(order, s.basket, s.challenge) });
    if (s.phase === 2) { s.done = true; s.message = '小满端来热汤，青禾摆好小点，七弦把诗纸折在杯旁。三个人同时往旁边挪了挪：“暖暖，这个位置留给你！”长桌终于开席了。'; return true; }
    const thanks = order.thanks; s.phase++; s.basket = []; s.ready = false; s.hintOpen = false; s.hintProblem = false;
    s.message = thanks + ' 接下来看看' + s.orders[s.phase].name + '的小纸条。'; return true;
  }
  return false;
}
export function keepsake(s) {
  return { memories: s.memories.map(m => ({ ...m })), challenge: s.challenge, rotation: s.rotation };
}
export function summary(s) {
  const details = s.delivered.map(o => o.name + ' · ' + o.dish + '：' + describe(o.basket) + '，共 ' + o.target + ' 份重量。');
  if (s.challenge !== 'standard') details.push('这一轮用了' + CHALLENGE_MODES[s.challenge].name + '：' + CHALLENGE_MODES[s.challenge].desc);
  for (const memory of s.memories) details.push(memory.name + '的评价：' + memory.reaction);
  const stories = [...new Set(s.memories.flatMap(memory => memory.basket.map(id => HARVEST_INGREDIENTS[id]?.story)).filter(Boolean))];
  if (stories.length) details.push('长桌上的来历：' + stories[0]);
  if (s.memories.length >= 3) details.push('三篮一起开席，长桌从这头热闹到那头。');
  return { title: '今晚的长桌，已经坐满了秋天', text: s.done ? s.message : config.done, details };
}
function food(h, id) { return h('span', { class: 'fa-harvest-food', 'aria-hidden': 'true' }, HARVEST_INGREDIENTS[id].symbol); }
function displayBasket(h, basket) { return h('div', { class: 'fa-harvest-basket fa-visual bento-row-card', role: 'img', 'aria-label': describe(basket) || '空篮子' }, basket.length ? basket.map(id => food(h, id)) : h('span', { class: 'fa-note' }, '等一篮秋天')); }
function gaugeBar(h, order, basket) {
  const gauge = weightGauge(order, basket);
  return h('div', { class: 'fa-harvest-gauge bento-stat-bar', role: 'meter', 'aria-label': '篮子重量 ' + gauge.now + ' / ' + order.target, 'aria-valuemin': '0', 'aria-valuemax': String(order.target), 'aria-valuenow': String(gauge.now) },
    h('span', { class: 'fa-harvest-gauge-fill' + (gauge.over ? ' over' : gauge.now === order.target ? ' full' : ''), style: { width: Math.min(100, gauge.pct * 100) + '%' } }),
    h('i', { class: 'fa-harvest-gauge-mark', style: { left: '100%' } }),
    h('b', {}, gauge.now + ' / ' + order.target + ' 份'));
}
export function render(s, { h, button, crops = null }) {
  const root = h('div', { class: 'fa-stage fa-harvest', 'data-harvest-phase': s.phase, 'data-challenge': s.challenge });
  if (s.done) {
    root.append(h('h3', {}, '长桌开席了'), h('div', { class: 'fa-harvest-table bento-row-card' }, s.delivered.map((o, i) => h('section', {}, h('b', {}, o.name + '的' + o.dish), displayBasket(h, o.basket), h('span', { class: 'fa-note' }, o.target + ' 份重量')))));
    root.append(h('p', { class: 'fa-harvest-feast bento-row-card' }, '三篮并排放在长桌上，汤的热气、果香和麦香混在一起。大家真的一起开席了。'));
    return root;
  }
  const order = s.orders[s.phase], result = assess(order, s.basket, s.challenge);
  root.append(h('h3', {}, order.name + '的小纸条'), h('p', { class: 'fa-task bento-stat-bar' }, order.request), h('div', { class: 'fa-harvest-order bento-row-card' },
    h('b', { class: 'fa-counter' }, result.weight + ' / ' + order.target + ' 份重量 · ' + s.basket.length + ' / ' + result.limit + ' 件'),
    h('span', { class: 'fa-note' }, '摊位供料，不扣背包。'),
    gaugeBar(h, order, s.basket),
    h('ul', { class: 'fa-harvest-needs' }, Object.entries(order.minimum).map(([id, n]) => h('li', { class: result.counts[id] >= n ? 'met' : '' }, (result.counts[id] >= n ? '✓ ' : '○ ') + '至少 ' + n + ' ' + HARVEST_INGREDIENTS[id].unit + HARVEST_INGREDIENTS[id].name)),
      order.forbidden.map(id => h('li', { class: result.counts[id] === 0 ? 'met' : '' }, (result.counts[id] === 0 ? '✓ ' : '○ ') + '不放' + HARVEST_INGREDIENTS[id].name)))));
  root.append(h('div', { class: 'fa-harvest-basket fa-visual bento-row-card', 'aria-label': '篮中食材，点击可逐件取回' }, s.basket.length ? s.basket.map((id, index) => button(HARVEST_INGREDIENTS[id].symbol + ' ' + HARVEST_INGREDIENTS[id].name + ' −', 'harvest-remove-' + index, { type: 'remove', index }, { class: 'btn alt sm fa-harvest-piece bento-tile', 'aria-label': '取回第 ' + (index + 1) + ' 份' + HARVEST_INGREDIENTS[id].name })) : h('p', { class: 'fa-note' }, '篮子还空着。点下方食材放入，点篮中食材取回。')),
    h('div', { class: 'fa-row bento-row-card' }, Object.entries(BASKET_WEIGHTS).map(([id, weight]) => button(HARVEST_INGREDIENTS[id].symbol + ' ' + HARVEST_INGREDIENTS[id].name + ' +' + weight + '重量', 'harvest-add-' + id, { type: 'basket', id }, { disabled: s.basket.length >= 12 }))),
    h('div', { class: 'fa-row' },
      button('撤回最后一份', 'harvest-undo', { type: 'undo' }, { disabled: !s.basket.length }),
      button(s.hintProblem ? '收起问题提示' : '哪里不合适？', 'harvest-problem', { type: 'hintProblem' }, { 'aria-pressed': String(s.hintProblem) }),
      button(s.hintOpen ? '收起配篮提示' : '看看一种配法', 'harvest-hint', { type: 'hint' }, { 'aria-pressed': String(s.hintOpen) })));
  if (s.hintProblem) { const problems = problemsOf(order, s.basket, s.challenge); root.append(h('p', { class: 'fa-harvest-hint fa-harvest-problems bento-row-card' }, problems.length ? '哪里不合适：' + problems.join('；') + '。' : '这一篮的条件都满足了，可以称一称再交付。')); }
  if (s.hintOpen) { const choices = solutions(order, s.challenge); root.append(h('p', { class: 'fa-harvest-hint bento-row-card' }, '可以试试：' + describe(choices[s.seed % Math.max(1, choices.length)] || []) + (choices.length > 1 ? '。还有别的正确配法。' : '。'))); }
  root.append(h('p', { class: 'fa-harvest-source' }, Object.keys(order.minimum).map(id => sourceNote(id, crops)).join(' ') || ''));
  if (s.ready) root.append(h('p', { class: 'fa-note bento-row-card' }, order.thanks), button(s.phase === 2 ? '交给七弦 · 一起入席' : '交给' + order.name + ' · 下一篮', 'harvest-next', { type: 'next' }, { class: 'btn bento-tile' }));
  else root.append(button('称一称，核对小纸条', 'harvest-weigh', { type: 'weigh' }, { class: 'btn bento-tile', disabled: !s.basket.length }));
  root.append(h('p', { class: 'fa-harvest-role' }, roleHint(s)));
  if (s.delivered.length) root.append(h('p', { class: 'fa-note' }, '长桌已收到：' + s.delivered.map(o => o.name + '的' + o.dish).join('、')));
  return root;
}
export const css = `
  .fa-harvest button{min-height:44px;touch-action:manipulation}.fa-harvest h3{margin:0 0 8px}.fa-harvest-order{padding:12px;background:#fffdf9;border:1px dashed #f6d8e5;border-radius:12px}.fa-harvest-needs{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;justify-content:center;gap:7px 13px;font-size:13px}.fa-harvest-needs .met{color:#437947}
  .fa-harvest-basket{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px;min-height:68px;margin:12px 0;padding:12px 8px;background:repeating-linear-gradient(0deg,#fff3f7 0px,#fff3f7 5px,#ffeaf2 6px,#fff3f7 8px);border:3px solid #efb8cf;border-top:6px double #dc8eb0;border-radius:10px 10px 25px 25px}.fa-harvest-basket .fa-harvest-piece{flex:0 1 auto;min-width:78px;padding:7px 9px;background:#fffdf9;color:#88355a;font-size:12px}.fa-harvest-food{font-size:26px}.fa-harvest-hint{padding:9px;background:#edf4e7;border-radius:10px;color:#567447;font-size:13px}
  .fa-harvest-table{display:grid;gap:12px}.fa-harvest-table section{border-bottom:2px dashed #f6d8e5;padding-bottom:9px}.fa-harvest-table .fa-harvest-basket{margin:7px auto;max-width:270px;min-height:48px}.fa-harvest .fa-note{line-height:1.6}
  .fa-harvest-gauge{position:relative;height:14px;margin:10px 0 2px;border-radius:8px;background:#ffeaf2;overflow:hidden;box-shadow:inset 0 0 0 1px #f6d8e5}
  .fa-harvest-gauge-fill{position:absolute;left:0;top:0;bottom:0;background:#a9c48e;transition:width .15s}.fa-harvest-gauge-fill.over{background:#d9946f}.fa-harvest-gauge-fill.full{background:#7bb37a}
  .fa-harvest-gauge b{position:relative;display:block;text-align:center;font-size:11px;line-height:14px;color:#912d58;text-shadow:0 1px 0 #fff8}
  .fa-harvest-gauge-mark{position:absolute;top:-2px;bottom:-2px;width:2px;background:#9c3b4e}
  .fa-harvest-source{font-size:12px;color:#a34870;line-height:1.6;margin:6px 0}
  .fa-harvest-role{font-size:12px;color:#a34870;margin:6px 0}
  .fa-harvest-problems{background:#ffeaf2;color:#9c3b4e}
  .fa-harvest-feast{margin-top:10px;padding:10px 12px;border-radius:12px;background:#fff3f7;color:#88355a;line-height:1.7}
`;
