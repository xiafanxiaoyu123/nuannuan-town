import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { getTeaMenuPreview, RECIPE, homesteadDay } from '../shared/homestead.js';
import { dishName, teaDay, teaReward } from '../shared/dining-summary.js';
import { describeTeaGuest, teaGuestLine, TEA_TASTES } from '../shared/tea-hospitality.js';
import { S, save } from '../core/state.js';

// —————————— 第 18 组「茶会」切片：纯逻辑（不改递菜/库存契约） ——————————
export const TEA_TOPICS = Object.freeze([
  { id: 'garden', resonanceId: 'garden_blooms', name: '聊聊花园', open: '先说说最近开得最好的花吧。', reply: '窗外的风一吹，桌上的花香也跟着动了。' },
  { id: 'kitchen', resonanceId: 'baking_secrets', name: '聊聊新菜', open: '今天这道菜，是我最近最想给你尝的。', reply: '原来火候和耐心，真的能吃出来。' },
  { id: 'daily', resonanceId: 'cozy_memories', name: '聊聊近况', open: '这阵子小镇里有什么新鲜事吗？', reply: '慢慢说，今天下午没有别的安排。' },
]);
export function topicFor(id) {
  const sharedTopic = TEA_TASTES.TEA_TOPICS?.[id];
  if (sharedTopic) return sharedTopic;
  return TEA_TOPICS.find(value => value.id === id) || TEA_TOPICS[0];
}
function evalLiveTeaTopicResonance(guests = [], topicId = '', dishes = [], options = {}) {
  const evalFn = TEA_TASTES.evalTeaConversation;
  if (typeof evalFn !== 'function' || !topicId) return null;
  const guestId = guests[0]?.id || guests[0] || 'man';
  const dishKey = dishes[0]?.key || dishes[0]?.recipe || 'lemon_tea';
  return evalFn(guestId, topicId, dishKey, options);
}
Object.assign(topicFor, { evalLiveTeaTopicResonance, TEA_HOSPITALITY: TEA_TASTES.TEA_HOSPITALITY });

// 1. 两位来宾的组合对话：邀请名单本身也有意义。
const PAIR_NAMES = { momo: '大喵', man: '小满', he: '青禾', xu: '阿絮', shi: '石头', nuo: '诺诺伊', qi: '七弦' };
const PAIR_LINES = {
  'he|man': '一个种花、一个烤面包，这桌正好凑成一整个下午。',
  'man|xu': '甜点配好看的杯子，你们俩真会挑。',
  'he|xu': '花材和布料都是讲究手感的东西，难怪聊得来。',
  'qi|shi': '一个等鱼、一个等曲，安静也热闹。',
  'man|momo': '大喵已经在桌边转第三圈了，尾巴都翘起来。',
  'nuo|qi': '小本子和曲子都在桌上，今天的故事有人记了。',
  'he|shi': '一个惦记土，一个惦记水，桌上全是自然的味道。',
  'nuo|xu': '一个看针脚、一个记味道，细节控坐到了一起。',
};
export function pairLine(guests = []) {
  const ids = [...new Set(guests.filter(id => PAIR_NAMES[id]))].slice(0, 2);
  if (ids.length < 2) return null;
  const key = [...ids].sort().join('|');
  const line = PAIR_LINES[key];
  return line ? { key, guests: ids, line, names: ids.map(id => PAIR_NAMES[id]) } : null;
}

// 2. 主菜与点心的轻量搭配：只给可读反馈，不改经济。
export function menuPairing(dishes = []) {
  const categories = dishes.map(dish => RECIPE[dish?.recipe]?.category).filter(Boolean);
  const hasMain = categories.some(category => category === 'soup' || category === 'breakfast');
  const hasDessert = categories.includes('dessert');
  const hasDrink = categories.includes('drink');
  const notes = [];
  if (hasMain && hasDessert) notes.push('主菜配点心：一咸一甜，桌上不单调');
  if (hasDessert && hasDrink) notes.push('点心配茶饮：慢慢喝，甜味更清楚');
  if (hasMain && hasDrink) notes.push('热食配茶饮：先暖胃，再润口');
  return { notes, bonus: notes.length ? Math.min(2, notes.length) : 0 };
}

// 3. 座次：把座位与接盘演出放到来宾卡片上。
export function seatPlan(guests = []) {
  const seats = ['左席', '右席'];
  return [...new Set(guests)].slice(0, 2).map((id, index) => ({ id, seat: seats[index] || '边席', side: index === 0 ? 'left' : 'right' }));
}
export function seatOf(guests, id) { return seatPlan(guests).find(seat => seat.id === id) || null; }

// 5. 往次记忆：用"上次夸过什么"代替照表投喂。
export function guestMemoryLine(memory, id) {
  const record = memory?.[id];
  if (!record || typeof record !== 'object') return '';
  const name = record.dish || RECIPE[String(record.recipe || '')]?.name || '';
  return name ? `上次夸过：${name}` : '';
}

// 6. 即时反应：接盘、品尝、交换眼神。
const REACTION = {
  liked: ['接过盘子先闻了一下，眼睛弯起来。', '小心地舀起第一口，点了点头。'],
  normal: ['接过盘子，认真尝了一口。', '先看了看颜色，再慢慢尝。'],
  pass: ['把盘子往旁边轻轻推了推，笑着继续聊。', '尝过之后，和身边的人交换了一个眼神。'],
};
export function reactionLine(guest, dish, seed = 0) {
  const kind = !guest || !dish ? 'pass' : guest.liked ? 'liked' : 'normal';
  const list = REACTION[kind];
  return { kind, line: list[Math.abs(seed) % list.length], name: PAIR_NAMES[guest?.id] || '朋友' };
}

// 7. 生活话题池：同一组合也有变化。
const LIFE_TOPICS = [
  '今天的风把窗帘吹得鼓鼓的，像一张慢慢展开的信纸。',
  '刚才路过花圃，闻到一股很淡的甜味，不知道是哪一朵开了。',
  '雨停之后，石板路反着光，走起来像踩在浅浅的镜子上。',
  '厨房里还留着一点火候的香气，和茶味混在一起刚刚好。',
  '有人说傍晚的云像烤好的棉花糖，今天终于信了。',
  '桌上这几只杯子花纹都不一样，凑在一起倒挺好看。',
];
export function dailyTopic(day, guests = []) {
  const seed = String(day || '') + '|' + [...new Set(guests)].join(',');
  let hash = 0;
  for (let index = 0; index < seed.length; index++) hash = (hash * 31 + seed.charCodeAt(index)) % 100000;
  return LIFE_TOPICS[hash % LIFE_TOPICS.length];
}

// 8. 次日提及：上次的菜与话题会留到下一次。
export function lastTeaLine(last, today) {
  if (!last || typeof last !== 'object' || last.day === today) return '';
  const dishName = RECIPE[String(last.dish || '').split(':')[0]]?.name || '';
  const topic = last.topic ? topicFor(last.topic).name.replace('聊聊', '') : '';
  if (!dishName && !topic) return '';
  if (topic && dishName) return `上次聊到${topic}、还念叨那道${dishName}，今天又添了新茶。`;
  if (topic) return `上次聊到${topic}，今天接着往下说。`;
  return `上次那道${dishName}，今天又摆上桌了。`;
}

// 9. 舒适条件：用可解释的条件代替家具分数。
export function comfortConditions(state, dishCount = 0) {
  const placed = [...(Array.isArray(state?.placed) ? state.placed : []), ...(Array.isArray(state?.placedIn) ? state.placedIn : [])];
  const countOf = pattern => placed.filter(entry => pattern.test(String(entry?.id || ''))).length;
  const flowers = countOf(/flower|vase|bloom|plant/i);
  const lamps = countOf(/lamp|light|candle|lantern/i);
  const rows = [];
  if (dishCount >= 2) rows.push({ id: 'share', text: `桌上有 ${dishCount} 道菜：一起分享，话题自然多` });
  if (flowers > 0) rows.push({ id: 'flowers', text: `家里摆了 ${flowers} 盆花：花香让茶会松下来` });
  if (lamps > 0) rows.push({ id: 'lamps', text: `有 ${lamps} 盏灯：光线柔和，适合慢慢聊` });
  return rows.slice(0, 3);
}

// 10. 纪念页：菜单、座位、一次对白与来宾。
export function memoryPage({ keys = [], seats = [], line = '', guests = [], topic = '', day = '' } = {}) {
  return {
    day,
    dishes: keys.map(key => RECIPE[String(key).split(':')[0]]?.name).filter(Boolean),
    seats: seats.map(seat => `${PAIR_NAMES[seat.id] || '朋友'}（${seat.seat}）`),
    line: String(line || '').slice(0, 120),
    guests: guests.map(id => PAIR_NAMES[id] || '朋友'),
    topic: topic ? topicFor(topic).name : '',
  };
}

// 可选存档：只记摘要，不复制菜单/库存。
function teaExt() {
  if (!S.homesteadExt || typeof S.homesteadExt !== 'object') S.homesteadExt = { v: 1, cooking: {}, tea: {} };
  const ext = S.homesteadExt;
  if (!ext.tea || typeof ext.tea !== 'object') ext.tea = {};
  const tea = ext.tea;
  if (!tea.memory || typeof tea.memory !== 'object') tea.memory = {};
  if (typeof tea.topic !== 'string') tea.topic = '';
  return tea;
}
export function readTeaExt() { return teaExt(); }

const setText = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const button = (text, attrs = {}) => h('button', { type: 'button', class: 'hs-button', ...attrs }, text);

// 递菜只确定这位朋友先品尝哪一道。库存仍由开始/取消/结束招待统一处理。
export function mountTeaPlay(host, options) {
  const { taskId, getTask, getState, isCurrent, onServe, onFinish, onCancel, onVisit, dishIcon, portrait } = options;
  const task = getTask(), menu = getTeaMenuPreview(task.keys, task.guests, task.served);
  const section = h('section', { class: 'hs-tea-session hs-tea-host hs-scroll bento-row-card', 'aria-label': '桌边递菜', 'data-tea-play': '' });
  const instruction = h('p', { class: 'hs-muted hs-tea-instruction bento-stat-bar', 'data-tea-cost': '' },
    `预留 ${task.keys.length} 份，完成时用完，取消全退。拖给朋友或先点菜再点人，递菜不再扣。`);
  const guestRow = h('div', { class: 'hs-tea-serving-guests' });
  const tray = h('div', { class: 'hs-tea-serving-tray', role: 'group', 'aria-label': '选择要递给朋友的料理' });
  const status = h('p', { class: 'hs-tea-serving-status bento-stat-bar', role: 'status', 'aria-live': 'polite' });
  const line = h('p', { class: 'hs-tea-line bento-row-card' });
  // 第 18 组切片：开场话题 / 组合对话 / 主菜点心搭配 / 舒适条件 / 上次余韵 / 即时反应 / 纪念页。
  const topicBar = h('div', { class: 'hs-tea-topics bento-row-card', 'data-tea-topics': '' });
  const lastNote = h('p', { class: 'hs-tea-last bento-row-card', 'data-tea-last': '' });
  const pairNote = h('p', { class: 'hs-tea-pair bento-row-card', 'data-tea-pair': '' });
  const comboNote = h('p', { class: 'hs-tea-combo bento-row-card', 'data-tea-combo': '' });
  const comfortNote = h('p', { class: 'hs-tea-comfort bento-row-card', 'data-tea-comfort': '' });
  const reactionNote = h('p', { class: 'hs-tea-reaction bento-row-card', 'data-tea-reaction': '' });
  const memoryCard = h('div', { class: 'hs-tea-memory-card bento-row-card', 'data-tea-memory': '' });
  const progress = h('div', { class: 'hs-progress-fill' });
  const finish = button('收好这一刻', { class: 'hs-button primary', 'data-tea-finish': '', onclick: () => complete(false) });
  const skip = button('跳过演出并完成', { class: 'hs-button subtle', 'data-tea-skip': '', onclick: () => complete(true) });
  const visit = button('到餐桌旁看看', { onclick: () => { if (playable()) { audio.sfx?.('tab'); onVisit(); } } });
  const cancel = button('取消招待并退回料理', { class: 'hs-button subtle', 'data-tea-cancel': '', onclick: () => { if (playable()) { audio.sfx?.('remove'); onCancel(); } } });
  const resume = button('继续递菜', { class: 'hs-button primary', 'data-tea-resume': '', onclick: () => { if (current() && landscape() && !document.hidden) { audio.sfx?.('click'); paused = false; feedback = ''; update(); (section.querySelector('[data-tea-dish]:not(:disabled), [data-tea-finish]:not(:disabled), [data-tea-topic]:not(:disabled)'))?.focus?.({ preventScroll: true }); } } });
  resume.hidden = true;
  const guests = new Map(), dishes = new Map(), listeners = [];
  let disposed = false, paused = false, pending = false, selected = null, pointer = null, ghost = null, suppressClickUntil = 0;
  let feedback = '', lastGuest = '', responseUntil = 0;
  let topic = teaExt().topic || '', reaction = '', page = null, teaStreak = 0, lastResonance = null;
  const current = () => !disposed && isCurrent() && getTask()?.id === taskId;
  const landscape = () => innerWidth >= innerHeight && !document.documentElement.classList.contains('landscape-required');
  const playable = () => current() && !pending && !paused && !document.hidden && landscape();
  const listen = (element, type, fn, opts) => { element.addEventListener(type, fn, opts); listeners.push(() => element.removeEventListener(type, fn, opts)); };
  const release = () => {
    const old = pointer; pointer = null; ghost?.remove(); ghost = null;
    if (old) { try { old.element.releasePointerCapture(old.id); } catch {} }
    guestRow.querySelectorAll('.is-over').forEach(el => el.classList.remove('is-over'));
  };
  function choose(key) {
    if (!playable()) return;
    audio.sfx?.('tab');
    selected = key; feedback = ''; update();
  }
  function serve(id, key) {
    if (!playable() || !key) return;
    const live = getTask();
    if (live.served?.[id]) { feedback = '这位朋友已经接到了第一道菜，剩下的大家一起分享。'; update(); return; }
    pending = true;
    let result;
    try { result = onServe(id, key); } catch { result = { ok: false, message: '这次没有递出，料理仍在桌上，可以再试。' }; }
    pending = false;
    if (!current()) return;
    if (result?.ok) {
      lastGuest = id; responseUntil = performance.now() + 8000; selected = null; feedback = '';
      // 第 18 组：记住这位朋友这次夸过的菜，下次用"上次夸过"代替照表投喂。
      const dish = menu.dishes.find(value => value.key === key);
      const guest = menu.guests.find(value => value.id === id);
      const liked = !!dish?.tags.includes(guest?.preference);
      audio.sfx?.(liked ? 'sparkle' : 'serve');
      const ext = teaExt();
      ext.memory[id] = { dish: dish?.name || '', recipe: dish?.recipe || '', day: homesteadDay() };
      reaction = reactionLine({ id, liked }, dish, Date.now());
      if (liked) {
        teaStreak = Math.min(3, teaStreak + 1);
        lastResonance = evalLiveTeaTopicResonance([id], topic || 'cozy_memories', [dish], { streak: Math.max(0, teaStreak - 1), multiRound: true });
      }
      try { save(); } catch (_) { /* 摘要写不进去也不影响递菜 */ }
    }
    else {
      audio.sfx?.('error');
      feedback = result?.message || '这次没有递出，料理仍在桌上，可以再试。';
    }
    update();
  }
  for (const guest of menu.guests) {
    const description = describeTeaGuest(getState(), task, guest.id);
    const name = h('strong', {}, description.name), hint = h('span', { class: 'hs-tea-guest-hint' });
    const reward = h('span', { class: 'hs-tea-guest-hint', 'data-tea-reward': guest.id });
    const seat = seatOf(task.guests, guest.id);
    if (seat) name.append(h('em', { class: 'hs-tea-seat', 'data-tea-seat': seat.seat }, seat.seat));
    const memoryText = guestMemoryLine(teaExt().memory, guest.id);
    const card = button('', { class: 'hs-button hs-tea-recipient bento-row-card', 'data-tea-guest': guest.id, onclick: () => {
      if (!playable()) return;
      if (getTask().served?.[guest.id]) { lastGuest = guest.id; responseUntil = performance.now() + 8000; update(); }
      else if (selected) serve(guest.id, selected);
      else { feedback = '先从桌上选一道料理，再递给这位朋友。'; update(); }
    } });
    card.append(portrait(guest.id), h('span', { class: 'hs-tea-recipient-copy' }, name, hint, reward,
      memoryText ? h('small', { class: 'hs-tea-guest-memory', 'data-tea-guest-memory': guest.id }, memoryText) : null));
    guests.set(guest.id, { card, hint, reward }); guestRow.append(card);
  }
  for (const dish of menu.dishes) {
    if (dishes.has(dish.key)) continue;
    const card = button('', { class: 'hs-button hs-tea-serving-dish bento-tile', 'data-tea-dish': dish.key,
      'aria-label': `选择${dishName(dish.key)}`, onclick: () => { if (performance.now() >= suppressClickUntil) choose(dish.key); } });
    const image = h('img', { src: dishIcon(dish.recipe, dish.quality, dish.variant), alt: '', draggable: 'false' });
    card.append(image, h('strong', {}, dish.name), h('small', {}, `${({ normal: '家常', tasty: '可口', fine: '精致' })[dish.quality]} · ${dish.tags.map(tag => TEA_TASTES[tag]).join(' / ')}`));
    dishes.set(dish.key, card); tray.append(card);
  }
  section.append(instruction, guestRow, tray, status, resume, lastNote, topicBar, line, pairNote, comboNote, comfortNote, reactionNote, memoryCard);
  if (menu.theme) section.append(h('div', { class: 'hs-tea-theme bento-row-card', 'data-tea-theme': menu.theme.id }, h('strong', {}, `小彩蛋 · ${menu.theme.title}`), h('span', {}, menu.theme.line)));
  section.append(h('div', { class: 'hs-progress' }, progress), h('div', { class: 'hs-actions hs-tea-host-actions' }, finish, visit, skip), cancel,
    h('p', { class: 'hs-muted' }, '不递菜也可以自在品尝，朋友会先找合口味的菜。亲手递菜决定这一口的口味反馈，不额外消耗料理。关闭可续接，取消全数退回。'));
  host.append(section);
  function update() {
    if (!current()) return;
    const live = getTask(), actual = getTeaMenuPreview(live.keys, live.guests, live.served), active = playable();
    section.dataset.state = paused || !landscape() || document.hidden ? 'paused' : pending ? 'committing' : 'playing';
    section.dataset.served = String(actual.guests.filter(g => g.served).length);
    for (const guest of actual.guests) {
      const { card, hint, reward } = guests.get(guest.id), dish = actual.dishes.find(d => d.key === (guest.served ? guest.key : selected));
      card.disabled = !active;
      card.classList.toggle('is-served', guest.served);
      card.classList.toggle('is-liked', !!dish?.tags.includes(guest.preference));
      const wording = guest.served ? `已接过${dish?.name} · ${guest.liked ? '合口味' : '尝尝新味道'}`
        : dish ? `${dish.tags.includes(guest.preference) ? '正合口味' : `更喜欢${TEA_TASTES[guest.preference]}`} · 递给朋友`
          : `喜欢${TEA_TASTES[guest.preference]} · 等你递菜`;
      setText(hint, wording);
      setText(reward, teaReward(getState().homestead, guest, dish));
    }
    for (const [key, card] of dishes) { card.disabled = !active; card.classList.toggle('selected', key === selected); card.setAttribute('aria-pressed', String(key === selected)); }
    const fraction = Math.max(0, Math.min(1, (Date.now() - live.startedAt) / Math.max(1, live.readyAt - live.startedAt)));
    section.dataset.ready = String(fraction >= 1);
    section.style.setProperty('--tea-progress', `${Math.round(fraction * 100)}%`);
    progress.style.width = `${fraction * 100}%`; finish.disabled = !active || fraction < 1; skip.disabled = visit.disabled = cancel.disabled = !active;
    resume.hidden = !paused; resume.disabled = !current() || !landscape() || document.hidden;
    if (!resume.hidden && !resume.disabled && section.contains?.(document.activeElement) && document.activeElement?.disabled) resume.focus({ preventScroll: true });
    const count = actual.guests.filter(g => g.served).length;
    const selectedDish = actual.dishes.find(d => d.key === selected);
    setText(status, !active ? '先歇一下，回来再继续。料理仍好好地放在桌上。' : feedback || (selectedDish ? `端起了「${selectedDish.name}」，看看哪位朋友喜欢。` : count === actual.guests.length ? '大家都接到了第一道菜，慢慢聊一会儿吧。' : '拖动递菜没有时间惩罚，朋友们会等你。'));
    const cafeVisit = (getState().cafeSpecials?.regularVisits || 0) >= 3 && live.guests.includes('man') && actual.dishes.some(d => ['milk_pudding', 'cherry_yogurt', 'egg_sandwich'].includes(d.recipe));
    const shownGuest = lastGuest && performance.now() < responseUntil ? lastGuest : actual.guests.find(g => g.served)?.id;
    let text;
    if (shownGuest && (performance.now() < responseUntil || fraction < .65)) text = teaGuestLine(getState(), live, shownGuest);
    else if (fraction < .15) text = teaGuestLine(getState(), live, actual.guests[0].id, 0);
    else if (fraction < .65) text = teaGuestLine(getState(), live, actual.guests[fraction < .4 ? 0 : actual.guests.length - 1].id);
    else if (fraction < .85) text = cafeVisit ? '小满：“原来店里的招牌，是在这样的小厨房里慢慢做出来的呀。”' : actual.theme?.line || '大家慢慢交换了盘子，想把每一道都尝一小口。';
    else text = fraction < 1 ? teaGuestLine(getState(), live, actual.guests[actual.guests.length - 1].id, 3) : '大家已经品尝完啦。收好这一刻，让今天的小故事留在手账里。';
    setText(line, text);
    renderSlices(actual);
  }
  // 第 18 组切片的可读反馈：话题、组合对话、搭配、舒适条件、上次余韵、即时反应与纪念页。
  function renderSlices(actual) {
    const live = getTask();
    if (!live) return;
    const today = homesteadDay();
    const lastText = lastTeaLine(teaExt().last, today);
    setText(lastNote, lastText); lastNote.hidden = !lastText;
    const stampKey = `${topic}:${teaStreak}`;
    if (topicBar.dataset.topicStamp !== stampKey) {
      const hadTopicFocus = topicBar.contains(document.activeElement);
      topicBar.dataset.topicStamp = stampKey;
      const res = lastResonance || evalLiveTeaTopicResonance(actual.guests, topic, actual.dishes, { streak: Math.max(0, teaStreak - 1), multiRound: teaStreak > 0 });
      const stageBadge = res?.teaStageLabel ? ` · ${res.teaStageLabel}` : '';
      const moodBadge = res?.moodLabel ? `（心情：${res.moodLabel}）` : '';
      const badgeText = res?.resonanceGrade === 'PERFECT' || teaStreak >= 3
        ? ` · 🍵初品清香 → 🌸再叙知心 → 💖完美茶会共鸣${moodBadge}`
        : (res ? `${stageBadge}${moodBadge}` : '');
      topicBar.replaceChildren(h('span', { class: 'hs-tea-topic-label bento-stat-bar' }, topic ? `今天的话题 · ${topicFor(topic).name}${badgeText}` : '开场话题'),
        ...TEA_TOPICS.map(value => button(value.name, {
          class: 'hs-button ' + (value.id === topic ? 'primary' : 'subtle') + ' hs-tea-topic bento-tile', 'data-tea-topic': value.id,
          'aria-pressed': String(value.id === topic),
          onclick: () => {
            if (!playable()) return;
            audio.sfx?.('page');
            topic = value.id; teaExt().topic = topic;
            const topicRes = evalLiveTeaTopicResonance(actual.guests, value.resonanceId || topic, actual.dishes, { streak: teaStreak, multiRound: true });
            if (topicRes) {
              teaStreak = topicRes.streak || Math.min(3, teaStreak + 1);
              lastResonance = topicRes;
              feedback = teaStreak >= 3 || topicRes.resonanceGrade === 'PERFECT'
                ? `${topicRes.stageProgression} · ${topicRes.heartfeltLine}`
                : `${topicRes.teaStageLabel} · ${topicRes.guestReaction}`;
            }
            try { save(); } catch (_) { /* 摘要失败不阻断 */ }
            update();
          },
        })));
      if (hadTopicFocus) topicBar.querySelector(`[data-tea-topic="${topic}"]`)?.focus?.({ preventScroll: true });
    }
    const pair = pairLine(actual.guests.map(guest => guest.id));
    setText(pairNote, pair ? `${pair.names.join(' × ')}：${pair.line}` : '');
    pairNote.hidden = !pair;
    const combo = menuPairing(actual.dishes);
    setText(comboNote, combo.notes.join(' · '));
    comboNote.hidden = !combo.notes.length;
    const comfort = comfortConditions(getState(), actual.dishes.length);
    setText(comfortNote, comfort.map(row => row.text).join(' · '));
    comfortNote.hidden = !comfort.length;
    setText(reactionNote, reaction ? `${reaction.name}${reaction.line}` : '');
    reactionNote.hidden = !reaction;
    const fraction = Math.max(0, Math.min(1, (Date.now() - live.startedAt) / Math.max(1, live.readyAt - live.startedAt)));
    if (fraction >= 1) {
      if (!page) page = memoryPage({ keys: live.keys, seats: seatPlan(live.guests), line: line.textContent, guests: live.guests, topic, day: today });
      const stamp = JSON.stringify(page);
      if (memoryCard.dataset.pageStamp !== stamp) {
        memoryCard.dataset.pageStamp = stamp;
        memoryCard.replaceChildren(
          h('strong', {}, '本场回忆'),
          h('span', {}, `菜单：${page.dishes.join('、') || '还没记下'}`),
          h('span', {}, `座位：${page.seats.join('、') || '还没排座'}`),
          h('span', {}, `话题：${page.topic || '还没选开场话题'}`),
          h('span', {}, `一句：${page.line || '大家安静地喝了口茶。'}`));
      }
      memoryCard.hidden = false;
    } else { memoryCard.hidden = true; memoryCard.dataset.pageStamp = ''; page = null; }
  }
  function complete(skipShow) {
    if (!playable()) return;
    const live = getTask(), day = teaDay(getState().homestead);
    const before = teaExt(), owner = S.homesteadExt;
    // 让原结算一次写入纪念页。结算落盘失败时，不能让下一次取消顺带保存本场回忆。
    const last = { day, keys: [...live.keys], topic, guests: [...live.guests], dish: live.keys[0] || '' };
    const card = memoryPage({ keys: live.keys, seats: seatPlan(live.guests), line: line.textContent, guests: live.guests, topic, day });
    pending = true;
    owner.tea = { ...before, last, card };
    let result;
    try { result = onFinish(skipShow); }
    finally {
      if (!result?.ok) owner.tea = before;
      pending = false;
    }
    if (result?.ok) audio.sfx?.('bell');
  }
  listen(section, 'pointerdown', event => {
    const element = event.target.closest('[data-tea-dish]');
    if (!element || !playable() || pointer || event.isPrimary === false || event.button !== 0) return;
    // Suppress only the compatibility click from the previous drag, not a fresh tap.
    suppressClickUntil = 0;
    pointer = { id: event.pointerId, element, key: element.dataset.teaDish, x: event.clientX, y: event.clientY, moved: false };
    try { element.setPointerCapture(event.pointerId); } catch {}
  });
  listen(section, 'pointermove', event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    if (!playable()) { release(); return; }
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 7) pointer.moved = true;
    if (!pointer.moved) return;
    event.preventDefault();
    const uiHost = section.closest('#ui') || document.getElementById('ui') || document.body;
    if (!ghost) {
      ghost = h('div', { class: 'hs-tea-drag-ghost', 'aria-hidden': 'true' }, pointer.element.querySelector('img').cloneNode(true));
      uiHost.append(ghost);
    }
    if (uiHost !== document.body) {
      const rect = uiHost.getBoundingClientRect();
      const scaleX = rect.width / (uiHost.offsetWidth || rect.width || 1) || 1;
      const scaleY = rect.height / (uiHost.offsetHeight || rect.height || 1) || 1;
      ghost.style.left = `${(event.clientX - rect.left) / scaleX}px`;
      ghost.style.top = `${(event.clientY - rect.top) / scaleY}px`;
    } else {
      ghost.style.left = `${event.clientX}px`;
      ghost.style.top = `${event.clientY}px`;
    }
    const over = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-tea-guest]');
    guests.forEach(({ card }) => card.classList.toggle('is-over', card === over && !getTask()?.served?.[card.dataset.teaGuest]));
  }, { passive: false });
  listen(section, 'pointerup', event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const record = pointer, over = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-tea-guest]');
    release();
    if (!record.moved) return;
    suppressClickUntil = performance.now() + 500; event.preventDefault();
    if (!playable()) return;
    if (over && section.contains(over)) serve(over.dataset.teaGuest, record.key);
    else { feedback = '还没递到朋友面前，料理已放回桌上。'; update(); }
  });
  listen(tray, 'touchstart', event => { if (event.target.closest('[data-tea-dish]') && event.cancelable) event.preventDefault(); }, { passive: false });
  listen(section, 'pointercancel', release);
  listen(section, 'keydown', event => {
    if (event.key === 'Escape') { if (pointer || selected !== null) { event.preventDefault(); event.stopPropagation(); } release(); selected = null; feedback = ''; update(); return; }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const grp = event.target?.closest?.('[data-tea-topics], .hs-tea-serving-guests, .hs-tea-guests, .hs-tea-serving-tray, .hs-tea-host-actions');
      if (!grp) return;
      const btns = [...grp.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(event.target?.closest?.('button'));
      if (idx >= 0 && btns.length > 1) {
        event.preventDefault(); event.stopPropagation();
        btns[(idx + (event.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx?.('tab');
      }
    }
  });
  const pause = () => { if (!current()) return; release(); paused = true; update(); };
  listen(window, 'blur', pause); listen(document, 'visibilitychange', () => { if (document.hidden) pause(); else update(); });
  listen(window, 'resize', () => { if (!landscape()) pause(); else { release(); update(); } });
  const timer = setInterval(update, 250); update();
  return { element: section, dispose() { if (disposed) return; disposed = true; release(); clearInterval(timer); listeners.forEach(off => off()); section.querySelectorAll('button').forEach(el => { el.disabled = true; }); } };
}
