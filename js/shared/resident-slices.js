// 六位居民各自小玩法的纯规则层：数据表、判定与派生，读写状态由调用方传入。
// 不 import 任何运行时模块、不读 DOM；QA 可 node 直接断言。
// 设计原则：六位各有自己的主题、动作词与收藏物，不共用同一套模板换名字。

import { BREADS } from './bakery-menu.js';

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.trunc(Number(v) || 0)));
const pickBy = (list, seed) => list[Math.abs(clampInt(seed, 0, 1e9)) % list.length];
const dayIndex = (day) => {
  const text = String(day || '');
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits.slice(-4)) : 0;
};

// ————————— 第 25 组 · 小满试烤与烘焙日常 —————————
// 三种练习：指定面包、连贯火候、照顾客人。每天轮换，但玩家可以选别的难点。
export const MAN_DRILLS = Object.freeze([
  Object.freeze({ id: 'bread', name: '指定面包', desc: '把点名的面包烤到金色区间再出炉。', focus: '品种与火候' }),
  Object.freeze({ id: 'heat', name: '连贯火候', desc: '连续三份在金色区间出炉。鼓风不打断，过火会重新计数。', focus: '火候节奏' }),
  Object.freeze({ id: 'guest', name: '照顾客人', desc: '趁热送出一单，先留意快等不及的客人。', focus: '出餐顺序' }),
]);
export const MAN_BREADS = Object.freeze(BREADS.map(b => b.name));
export const MAN_RECIPE_STORIES = Object.freeze([
  Object.freeze({ at: 3, title: '老面种的第一封回信', text: '小满把陶瓮往你这边推了推：「它今天醒得早。你连着来三天，它也记住你的脚步声了。」' }),
  Object.freeze({ at: 7, title: '千愿花冠的十二股麦绳', text: '小满摊开一张旧配方：「十二股麦绳，一股都不能断。你要不要试试？断了我也不会笑你。」' }),
]);
export const manDrillFor = (day) => pickBy(MAN_DRILLS, dayIndex(day));
export const manBreadFor = (day, choices = MAN_BREADS) => pickBy(choices, dayIndex(day) + 2);
// 按真实失误给一条建议：焦边、夹生、还是节奏散了。
export function manAdvice({ burnt = 0, raw = 0, perfect = 0 } = {}) {
  if (burnt > 0) return '这炉焦边了。下次看到对勾就出炉，来不及时可用水雾降温。';
  if (raw > 0) return '还夹生，面团仍在炉里。等到对勾亮起再点出炉。';
  if (perfect > 0) return '这一炉正好。记住现在的手感，明天我们还照这个节奏来。';
  return '还没开炉也不急。先选两款面包和设备，把面团送进烤炉。';
}
export function manBakeCard({ day = '', bread = '', heat = '', tag = '' } = {}) {
  return Object.freeze({
    day: String(day).slice(0, 10), bread: String(bread).slice(0, 12),
    heat: String(heat).slice(0, 10), tag: String(tag).slice(0, 12),
    line: `出炉卡：${String(bread).slice(0, 12) || '今天这一炉'} · ${String(heat).slice(0, 10) || '火候未记'}${tag ? ' · ' + String(tag).slice(0, 12) : ''}`,
  });
}
export function manProgress({ best = 0, yesterday } = {}) {
  const now = clampInt(best, 0, 99999);
  if (yesterday == null) return { delta: null, text: '昨天没有留下记录，今天可以从第一炉开始。' };
  const delta = now - clampInt(yesterday, 0, 99999);
  const text = delta > 0 ? `比昨天的完美出炉记录多了 ${delta} 份，刷新这两天的最好成绩。`
    : delta === 0 ? '和昨天的记录一样稳。' : `比昨天的记录少了 ${-delta} 份，今天还可以接着练。`;
  return { delta, text };
}
export const manRecipeStory = (streak) => MAN_RECIPE_STORIES.filter(story => clampInt(streak, 0, 999) >= story.at).at(-1) || null;
export function manLine({ streak = 0, last = '' } = {}) {
  const n = clampInt(streak, 0, 999);
  if (last === 'fail') return n >= 3 ? '昨天那炉没成，今天还愿意来，我就更想教你了。' : '失败也算一炉。先把炉子擦干净，我们再试。';
  if (n >= 7) return '你已经能自己看火色了，我就在旁边看着。';
  if (n >= 3) return '连着几天，你手上开始有准头了。';
  return '慢慢来，面包比人耐心。';
}
export const manTeaRequest = (day) => Object.freeze({ id: 'tea-' + dayIndex(day), text: '青禾说茶会想配一款不太甜的：要不要试着把蜂蜜小圆面包的糖减一成？', bread: '蜂蜜小圆面包', guest: '青禾' });

// ————————— 第 26 组 · 青禾巡田手记 —————————
export const HE_TOPICS = Object.freeze([
  Object.freeze({ id: 'season', name: '季节的呼吸', question: '同样的田，这个季节该多浇水还是多晒？' }),
  Object.freeze({ id: 'fruit', name: '果树的耐心', question: '果树今年第一次结果，最该留意的是什么？' }),
  Object.freeze({ id: 'giant', name: '巨大作物的秘密', question: '巨大作物不是运气，它要哪几件事同时发生？' }),
  Object.freeze({ id: 'soil', name: '泥土的间隙', question: '连续种同一块地，土会累吗？' }),
]);
export const HE_ROUTE_DIFFICULTY = Object.freeze({
  water: Object.freeze({ id: 'water', name: '浇水', level: '轻', note: '只做一件事，适合第一次记手记。' }),
  harvest: Object.freeze({ id: 'harvest', name: '收获', level: '中', note: '要等作物真的成熟，急不来。' }),
  empty: Object.freeze({ id: 'empty', name: '空田播种', level: '重', note: '要先清出一块空田，再亲手种下。' }),
});
// 先判断这株作物需要什么，再决定动作；不做「通用浇水」。
export function heDiagnose(plot) {
  if (!plot) return { need: 'plant', text: '这块田空着：先想好这一茬种什么。' };
  if (plot.tree) {
    if (plot.ripe) return { need: 'pick', text: `${plot.name}的果子已经熟了，今天该摘，不是浇水。` };
    if (plot.thirsty) return { need: 'water', text: `${plot.name}的叶尖有点卷，先浇水再看。` };
    return { need: 'wait', text: `${plot.name}还在长，今天只需要看一眼。` };
  }
  if (plot.stage >= 3) return { need: 'harvest', text: `${plot.name}到了可以收的时候，别再浇水了。` };
  if (plot.thirsty) return { need: 'water', text: `${plot.name}的土面发白，这一株需要水。` };
  return { need: 'wait', text: `${plot.name}还在慢慢长，今天的照顾已经够了。` };
}
export function heTargets(snapshots = []) {
  const list = Array.isArray(snapshots) ? snapshots : [];
  return ['empty', 'water', 'harvest'].map((route) => {
    const targets = list.filter(s => route === 'empty' ? s.action === 'plant' : route === 'water' ? s.action === 'water' : s.action === 'harvest' || s.action === 'pickFruit');
    return { route, ...HE_ROUTE_DIFFICULTY[route], targets };
  }).filter(item => item.targets.length || item.route !== 'empty');
}
export function heNote({ day = '', route = '', title = '', crop = '', stage = '', result = '' } = {}) {
  const diff = HE_ROUTE_DIFFICULTY[route] || { level: '轻' };
  return Object.freeze({
    day: String(day).slice(0, 10), route, crop: String(crop).slice(0, 10), stage: String(stage).slice(0, 8),
    title: String(title).slice(0, 16),
    lines: [`第 ${String(day).slice(0, 10)} 天 · ${String(crop).slice(0, 10) || '这块田'}（${String(stage).slice(0, 8) || '生长中'}）`,
      `${diff.level}难度：${String(result).slice(0, 24) || '按你说的照顾了一次。'}`],
  });
}
export function heBeforeAfter(before, after) {
  if (!before || !after) return '还没有两次记录可以对照。';
  const parts = [];
  if (before.watered !== after.watered) parts.push(after.watered ? '土面从发白变成深色' : '土面又干了');
  if (before.stage !== after.stage) parts.push(`生长从 ${before.stage} 到了 ${after.stage}`);
  if (before.ripe !== after.ripe) parts.push(after.ripe ? '果子终于熟了' : '果子被摘下了');
  return parts.length ? `同一块田的对照：${parts.join('，')}。` : '同一块田，今天和上次看起来差不多——它也在休息。';
}
export const heThemeTalk = (theme) => ({
  season: '青禾把一片叶子翻过来给你看背面：「季节不在日历上，在叶脉里。」',
  fruit: '青禾：「果树第一年结果，最该留意的是别把它摇下来。它自己会松手。」',
  giant: '青禾：「巨大作物要三件事：好土、够水、还有人天天来看它。」',
  soil: '青禾：「同一块地连着种，土会累。让它歇一茬，它记你的好。」',
}[theme] || '青禾蹲下去摸了摸土：「今天这样就很好。」');
export function heKitchenLink(crops = {}) {
  const keys = Object.keys(crops || {}).filter(k => crops[k] > 0);
  if (!keys.length) return '今天后院还没有能下锅的菜。先看一眼田，再想菜单。';
  return `今天能做菜的原料有：${keys.slice(0, 4).join('、')}。青禾说，先看田再定菜单，菜会更甜。`;
}
export const heRevisit = (note) => (note ? `青禾还记得第 ${String(note.day).slice(0, 10)} 天那块田：${String(note.title).slice(0, 16)}。今天再去看看它。` : '还没有哪块田被记住。');

// ————————— 第 27 组 · 阿絮搭配点评 —————————
export const XU_BRIEFS = Object.freeze([
  Object.freeze({ id: 'market', theme: '逛集市', need: '轻便', occasion: '上午的集市人多，走得动比好看更难。', color: '暖' }),
  Object.freeze({ id: 'tea', theme: '茶会', need: '安静', occasion: '茶会要坐得久，衣料的垂感比装饰重要。', color: '素' }),
  Object.freeze({ id: 'dusk', theme: '黄昏散步', need: '柔和', occasion: '黄昏的光偏暖，深色会被吃掉一半。', color: '暖' }),
  Object.freeze({ id: 'workshop', theme: '裁缝工坊', need: '利落', occasion: '工坊里到处是针线，袖口别太长。', color: '冷' }),
  Object.freeze({ id: 'festival', theme: '节日广场', need: '明快', occasion: '节日要远远就能被认出来，颜色比细节重要。', color: '亮' }),
]);
export const XU_STAGES = Object.freeze([
  Object.freeze({ at: 0, id: 'color', name: '先看颜色', note: '先别急着堆配饰，主色统一就已经赢一半。' }),
  Object.freeze({ at: 3, id: 'layer', name: '再看层次', note: '同色系的深浅拉开，比多戴一件更有用。' }),
  Object.freeze({ at: 7, id: 'mix', name: '敢混搭', note: '两种风格各占一点，才是你自己的样子。' }),
]);
export const xuBriefFor = (day) => pickBy(XU_BRIEFS, dayIndex(day));
export const xuStage = (count) => XU_STAGES.filter(s => clampInt(count, 0, 999) >= s.at).at(-1);
// 阿絮有固定取舍：偏爱 elegantly 的剪裁，不喜欢全身都靠亮色抢戏。
export function xuTaste(items = []) {
  const list = Array.isArray(items) ? items : [];
  const elegant = list.filter(c => c && c.style === 'elegant').length;
  const sweet = list.filter(c => c && c.style === 'sweet').length;
  const loud = list.filter(c => c && (c.style === 'sport' || c.style === 'cool')).length;
  if (loud >= 2) return { like: false, text: '这一身有点抢。留一件热身单品就够，其余让剪裁说话。' };
  if (elegant >= 2) return { like: true, text: '我喜欢这一身。剪裁立住了，配饰只是收尾。' };
  if (sweet >= 2) return { like: true, text: '甜是甜的，但我更想看你怎么把甜收住。' };
  return { like: true, text: '没有明显偏向，反而好办：看场合调整就行。' };
}
export function xuObserve({ items = [], brief = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const counts = {};
  for (const item of list) if (item?.style) counts[item.style] = (counts[item.style] || 0) + 1;
  const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const first = list[0], second = list[1];
  const color = first ? `${first.name}的色` : '这一身的色';
  const material = first?.cat === 'dress' ? '主件的布料垂下来' : '上身的剪裁';
  const occasion = brief?.occasion || '今天的场合还不明确，先按舒服的来。';
  return { top, color, material, occasion, line: `${color}先定调，${material}接住了它；${occasion}` };
}
export function xuScore({ items = [], brief = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const styles = new Set(list.map(i => i?.style).filter(Boolean));
  const own = list.length >= 3 && styles.size >= 2;
  return { ok: true, open: true, own, text: own ? '这一身不是唯一解，但它有你自己的取舍。' : '还差一件能把颜色串起来的东西，不必买新的。' };
}
export function xuAlternatives(owned = [], style = '') {
  const list = (Array.isArray(owned) ? owned : []).filter(item => item && item.style === style && Number(item.price) > 0);
  return list.slice(0, 3).map(item => ({ id: item.id, name: item.name, note: '你已经拥有，直接换上就能试' }));
}
export function xuCompare(before, after) {
  if (!before || !after) return { text: '还没有可以并排比较的两次点评。', changed: [] };
  const changed = [];
  if (before.top !== after.top) changed.push(`主风格从 ${before.top || '未定'} 换成 ${after.top || '未定'}`);
  if (before.color !== after.color) changed.push(`主色从 ${before.color} 换成 ${after.color}`);
  return { text: changed.length ? `和上次相比：${changed.join('；')}。` : '和上次相比几乎没有改动——也可以，稳定本身是一种选择。', changed };
}
export const xuNote = ({ day = '', theme = '', color = '', material = '', score = '' } = {}) => Object.freeze({
  day: String(day).slice(0, 10), theme: String(theme).slice(0, 12),
  color: String(color).slice(0, 12), material: String(material).slice(0, 12), score: String(score).slice(0, 12),
});

// ————————— 第 28 组 · 石头钓鱼观察记录 —————————
export const SHI_QUESTIONS = Object.freeze([
  Object.freeze({ id: 'motion', name: '鱼怎么游', question: '图鉴里的这种鱼通常怎么游？' }),
  Object.freeze({ id: 'rare', name: '稀奇见闻', question: '这一竿遇到宝箱了吗？' }),
  Object.freeze({ id: 'water', name: '常见水域', question: '下次找它先看哪个水层？' }),
  Object.freeze({ id: 'season', name: '季节鱼讯', question: '这条鱼要等哪场节庆？' }),
]);
export const SHI_TIERS = Object.freeze([
  Object.freeze({ id: 'common', name: '常见', note: '先认识常来的几位。' }),
  Object.freeze({ id: 'uncommon', name: '少见', note: '已经开始看水色了。' }),
  Object.freeze({ id: 'rare', name: '稀有', note: '这一条值得写满一页。' }),
]);
// 收线节奏：把一次真实捕获的进度与用时压成可读的节奏卡，不虚构逐帧数据。
export function shiRhythm(catchInfo = {}) {
  const min = Number(catchInfo.minProgress), ms = Number(catchInfo.reelMs);
  if (!Number.isFinite(min) || !Number.isFinite(ms)) return { bars: [], steady: false, text: '这次没有留下节奏。' };
  const pct = Math.round(Math.max(0, Math.min(1, min)) * 100);
  const bars = [1 - Math.max(0, Math.min(1, min)), 0.5, Math.max(0, Math.min(1, min))].map((v, i) => ({ at: i, level: Math.max(0, Math.min(4, Math.round(v * 4))) }));
  return {
    bars, steady: min >= 0.5, pct, ms,
    text: min >= 0.5 ? `这一钩拉回得相当稳（最低 ${pct}%），用了 ${(ms / 1000).toFixed(1)} 秒。` : `这一钩进度一度掉到 ${pct}%，又用了 ${(ms / 1000).toFixed(1)} 秒稳稳拉回。`,
  };
}
export function shiCompare(a, b) {
  if (!a || !b) return { text: '还差一次捕获，才能并排比较。', diff: 0 };
  const quick = Number(a.reelMs) - Number(b.reelMs);
  const low = Math.round((Number(b.minProgress) - Number(a.minProgress)) * 100);
  const diff = Number.isFinite(quick) ? quick : 0;
  return {
    diff,
    text: `上一条 ${a.fishName || a.fishId} 用了 ${(Number(a.reelMs) / 1000).toFixed(1)} 秒，这一条 ${b.fishName || b.fishId} 用了 ${(Number(b.reelMs) / 1000).toFixed(1)} 秒；${diff > 0 ? '这次更快' : diff < 0 ? '这次更慢' : '用时一样'}，最低点${low >= 0 ? '抬高了 ' + low + '%' : '低了 ' + -low + '%'}。`,
  };
}
export function shiEcology(fish = {}) {
  const motion = ({ smooth: '平稳游动', sink: '沉在水下层', float: '在水面附近打转', dart: '一阵一阵地窜', mixed: '忽上忽下' })[fish.ai] || '在水里游';
  const w = Number(fish.w);
  const tier = Number.isFinite(w) ? (w <= 8 ? '稀有' : w <= 20 ? '少见' : '常见') : '常见';
  const festName = ({ spring: '樱花祭', sakura: '樱花祭', summer: '夏日祭', autumn: '丰收节', harvest: '丰收节', winter: '初雪祭', snow: '初雪祭' })[fish.fest] || fish.fest;
  const fest = fish.fest ? `（${festName}节日才出现）` : '';
  return { motion, tier, text: `${fish.name || '这条鱼'}${motion}，属于${tier}${fest}。` };
}
export function shiAdvice(catchInfo = {}) {
  const min = Number(catchInfo.minProgress), ms = Number(catchInfo.reelMs);
  if (!Number.isFinite(min)) return '下一次先别急着放钩，看准金爪摆角与鱼群提前量再出手。';
  if (min < 0.4) return `这一钩进度最低掉到 ${Math.round(min * 100)}%：下一次避开水母礁石，让副手开涡轮助拉会稳得多。`;
  if (Number.isFinite(ms) && ms > 12000) return '这一钩拉得很稳，就是慢了点：遇上重鱼和秘宝箱记得开大力卷线提速。';
  if (catchInfo.perfect) return '这一钩几乎完美。记住这个金爪摆角提前量，下一次照做。';
  return '下一次试试：等鱼头游进金爪瞄准线前半身位再放钩，命中更稳。';
}
export function shiBadge(count) {
  const n = clampInt(count, 0, 999);
  if (n >= 20) return { id: 'master', name: '潮汐听诊器', text: '二十条见闻：你已经听得懂水下的呼吸。' };
  if (n >= 10) return { id: 'reader', name: '识流金爪', text: '十条见闻：水下每一道游影的深浅快慢你都了然于心。' };
  if (n >= 3) return { id: 'beginner', name: '第一本观察册', text: '三条见闻：开始有册子的样子了。' };
  return null;
}
export const shiStudyTier = (seen = 0) => SHI_TIERS[clampInt(seen, 0, 2)] || SHI_TIERS[0];
export function shiDish(fishId = '') {
  const map = {
    silver: { dish: '香煎银鳞小鱼', npc: '小满', note: '小满说这个最适合配面包。' },
    whisker: { dish: '奶白鱼汤', npc: '青禾', note: '青禾说汤里放两片姜就够。' },
    blue: { dish: '炙烤厚切', npc: '七弦', note: '七弦只在庆功的时候做这个。' },
  };
  return map[fishId] || { dish: '当日鲜鱼料理', npc: '小满', note: '要不要想一想，配什么样的面包最香？' };
}

// ————————— 第 29 组 · 小桃剪报与相册 —————————
export const NUO_LAYOUTS = Object.freeze([
  Object.freeze({ id: 'classic', name: '经典剪报', note: '左边一张图，右边三行字。' }),
  Object.freeze({ id: 'sticker', name: '贴纸版', note: '标题压在照片角上，贴一圈小花。' }),
  Object.freeze({ id: 'wide', name: '横排日记', note: '一行日期、一行事、一行小感。' }),
]);
export const NUO_STICKERS = Object.freeze(['小雏菊', '大喵爪印', '海玻璃', '星星']);
export const NUO_BOOKS = Object.freeze([
  Object.freeze({ id: 'spring', name: '第一次春天', months: [3, 4, 5] }),
  Object.freeze({ id: 'summer', name: '最长的白天', months: [6, 7, 8] }),
  Object.freeze({ id: 'autumn', name: '收成的季节', months: [9, 10, 11] }),
  Object.freeze({ id: 'winter', name: '第一场雪', months: [12, 1, 2] }),
]);
export const NUO_WISHES = Object.freeze([
  Object.freeze({ id: 'momo-yawn', name: '大喵打哈欠', hint: '傍晚在广场上等一等。' }),
  Object.freeze({ id: 'rain-window', name: '雨天的窗', hint: '下雨天回小屋看看窗。' }),
  Object.freeze({ id: 'stall-light', name: '收摊前的灯', hint: '夜里去莱拉的摊位附近。' }),
]);
// 今天可以记的小事：从真实统计里给候选，玩家自己选一件。
export function nuoDailyPick(stats = {}) {
  const list = [];
  const s = stats || {};
  if (s.harvested > 0) list.push({ id: 'harvest', text: `今天收获了 ${s.harvested} 次，掌心有土味。` });
  if (s.fish_caught > 0) list.push({ id: 'fish', text: `今天钓到 ${s.fish_caught} 条鱼，海边风很大。` });
  if (s.plays > 0) list.push({ id: 'work', text: `今天打了 ${s.plays} 份工，围裙上还留着面粉。` });
  if (s.photos > 0) list.push({ id: 'photo', text: `今天拍了 ${s.photos} 张照片，有一张舍不得删。` });
  if (s.watered > 0) list.push({ id: 'water', text: `今天浇了 ${s.watered} 次水，叶子比昨天精神。` });
  return list;
}
export const nuoCover = (album = []) => (Array.isArray(album) && album[0]?.stamp ? String(album[0].stamp).slice(0, 60) : '');
export function nuoInfo({ day = '', zone = '', npc = '', event = '' } = {}) {
  const place = ({ town: '小镇广场', house: '小屋', build: '海风岛', home: '后院', beach: '海岸', daily: '小镇日常' })[zone] || zone || '小镇';
  return Object.freeze({ day: String(day).slice(0, 24), place: String(place).slice(0, 8), npc: String(npc).slice(0, 8), event: String(event).slice(0, 20) });
}
export function nuoTags(page = {}) {
  const tags = [];
  if (page.zone) tags.push(({ town: '广场', house: '小屋', build: '海风岛', home: '后院', beach: '海岸', daily: '小镇日常' })[page.zone] || page.zone);
  if (page.npc) tags.push(page.npc);
  if (page.event) tags.push('事件');
  return [...new Set(tags)].slice(0, 3);
}
export const nuoBookFor = (month) => NUO_BOOKS.find(book => book.months.includes(clampInt(month, 1, 12))) || NUO_BOOKS[0];
export function nuoStory(count) {
  const n = clampInt(count, 0, 999);
  if (n >= 10) return '翻到第十页，小桃把剪报本往你那边推：「这已经是我们一起写的东西了。」';
  if (n >= 5) return '第五页之后，小桃开始把你的事写成她的标题。';
  if (n >= 1) return '第一页贴好了，小桃说下次想听你讲照片背后那一小段。';
  return '剪报本还是空的。今天随便一件小事，都可以是开头。';
}
export function nuoCard(page = {}) {
  const info = page.info || nuoInfo(page);
  return `【小桃剪报】${info.day} · ${info.place}${info.npc ? ' · ' + info.npc : ''}\n${String(page.title || '今天的一页').slice(0, 24)}\n${String(page.text || '').slice(0, 80)}\n${NUO_STICKERS.includes(page.sticker) ? '贴纸：' + page.sticker : ''}${page.cover ? '\n照片题签 · ' + String(page.cover).slice(0, 60) : ''}`.trim();
}
export function nuoWishList(found = []) {
  const hit = new Set(Array.isArray(found) ? found : []);
  return NUO_WISHES.map(wish => ({ ...wish, found: hit.has(wish.id) }));
}

// ————————— 第 30 组 · 七弦诗签、倾听与接唱 —————————
export const QI_MELODIES = Object.freeze([
  Object.freeze({ id: 'harvest', name: '谷穗低语', event: '收获', beat: '3/4', notes: [0, 2, 4, 2, 0, -2, 0] }),
  Object.freeze({ id: 'fishing', name: '潮线', event: '钓鱼', beat: '4/4', notes: [0, 3, 5, 7, 5, 3, 0] }),
  Object.freeze({ id: 'work', name: '打烊之后', event: '打工', beat: '4/4', notes: [0, 1, 3, 5, 3, 1, -1] }),
  Object.freeze({ id: 'festival', name: '广场的风', event: '节日', beat: '6/8', notes: [0, 4, 7, 4, 0, -3, 0] }),
  Object.freeze({ id: 'quiet', name: '没有脚步的晚上', event: '安静', beat: '3/4', notes: [0, -2, -4, -2, 0, 2, 0] }),
]);
export const QI_WORD_CHOICES = Object.freeze([
  Object.freeze({ id: 'warm', name: '暖一点', line: '把今晚收进口袋，明天再慢慢拆。' }),
  Object.freeze({ id: 'light', name: '轻一点', line: '风把话吹散了，就不必再说一遍。' }),
  Object.freeze({ id: 'hold', name: '留住它', line: '这一句先别唱完，留一半给明天。' }),
]);
export const QI_SENTENCES = Object.freeze({
  harvest: ['泥土把明天轻轻收好。', '你把一整个下午，交给了田垄。'],
  fishing: ['浮漂把水面的光拨开。', '耐心比力气更适合这片海。'],
  work: ['灯火记下忙碌的脚步。', '晚风替你翻过一页。'],
  festival: ['广场把每个人的笑都放大了一点。', '鼓声停下时，风还在唱。'],
  quiet: ['没有赶路的这个晚上。', '也值得留下一首歌。'],
});
export function qiMelodyFor({ theme = 'quiet', festival = false } = {}) {
  if (festival) return QI_MELODIES.find(m => m.id === 'festival');
  return QI_MELODIES.find(m => m.id === theme) || QI_MELODIES.find(m => m.id === 'quiet');
}
export const qiBeatFor = (melody) => (melody?.beat ? String(melody.beat).slice(0, 4) : '4/4');
export const qiSentence = (theme, round) => {
  const lines = QI_SENTENCES[theme] || QI_SENTENCES.quiet;
  return lines[clampInt(round, 0, lines.length - 1)] || lines[0];
};
export function qiJudge(phase, beat = '4/4') {
  const p = Math.max(0, Math.min(0.999, Number(phase) || 0));
  const center = beat === '3/4' ? 1 / 3 : beat === '6/8' ? 0.5 : 0.5;
  const delta = p - center;
  if (Math.abs(delta) <= 0.12) return { grade: 'on', ok: true, text: '正好落在拍上。' };
  return { grade: delta < 0 ? 'early' : 'late', ok: false, text: delta < 0 ? '早了半拍——先听，再落手。' : '晚了半拍——光点走到中间就抬手。' };
}
export const qiEndings = (theme, counts = {}) => {
  const extra = (counts.harvested || counts.watered) ? { id: 'soil', text: '这一句留给泥土。' } : counts.fish_caught ? { id: 'sea', text: '这一句留给海。' } : { id: 'self', text: '这一句留给自己。' };
  return [extra, ...QI_WORD_CHOICES.map(c => ({ id: c.id, text: c.line }))].slice(0, 4);
};
export function qiCausality(chosen = [], lines = []) {
  const list = Array.isArray(chosen) ? chosen : [];
  if (!list.length) return { ok: false, text: '还没有你自己选的句子。' };
  const last = String(lines?.[lines.length - 1] || '');
  return { ok: true, text: `你选的「${String(list[list.length - 1]).slice(0, 16)}」正好接在「${last.slice(0, 16)}」后面，前文没有断。` };
}
export const qiWallItem = (poem = {}) => Object.freeze({
  day: String(poem.day || '').slice(0, 10),
  title: String(poem.lines?.[0] || '今晚的诗签').slice(0, 16),
  lines: (Array.isArray(poem.lines) ? poem.lines : []).slice(0, 4).map(line => String(line).slice(0, 24)),
});
export const qiDuetTurn = (round) => (clampInt(round, 0, 9) % 2 === 0 ? '七弦' : '你');
