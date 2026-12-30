// 日常生活中的小发现：不发放货币或物品，只留下真实完成过的回忆。
import { RECIPE, parseDishKey, getTeaMenuPreview } from './homestead.js';
import { animalWalkEventError } from './animal-walk.js';

export const MUSICBOX_ECHO_KEYS = 'DGQJGHQEWJ';
export const LIFE_DISCOVERIES = Object.freeze([
  { id: 'soft_paws', name: '慢慢靠近的小爪子', category: '动物', hint: '害羞的小动物，需要一点耐心。', detail: '亲手完成一次害羞动物的陪伴或抚摸小游戏。', memory: '你没有催促，它终于放心地靠了过来。',
    story: '刚来牧场的小家伙总是习惯躲在草垛后面，哪怕看见谷物饲料也会先怯生生地退後半步。那天你没有急着伸手，只是蹲在原地静静等它嗅闻你的指尖。当温热毛茸茸的小脑袋终于主动蹭上你掌心的那一刻，风吹过草坪的声音都变得格外轻柔。' },
  { id: 'animal_stroll', name: '一起走过的小路', category: '动物', hint: '邀请伙伴一起走走，再找个熟悉的角落歇歇。', detail: '在家园邀请动物散步，一起走一小段，在住处或牧场摆件旁安静停留。', memory: '你放慢了脚步，它也把这一小段路走进了心里。',
    story: '平日里匆匆忙忙赶着收菜、送单，很少有机会低头看看身旁摇摇晃晃的小步伐。当你特意放慢速度，配合着它一颠一颠的节奏走过庭院小径，又在熟悉的屋檐下并肩歇脚时，才发现最好的散步根本不需要目的地。' },
  { id: 'animal_garden_walk', name: '它也喜欢这座小院', category: '动物', hint: '你为家园准备的小角落，也想让伙伴看看。', detail: '在同一次散步中，和伙伴在干草堆、食水槽、雏菊花箱中的两类摆件旁分别停留。', memory: '原来你认真布置的家，也是它愿意陪你慢慢逛的地方。',
    story: '从蓬松芳香的干草堆，到盛满清泉的食水槽，再到开满白瓣黄心的雏菊花箱——它每走几步就要停下来用鼻尖碰一碰你亲手摆好的家具。那认真的小模样，仿佛是一位正在验收新家的荣誉小监工。' },
  { id: 'pudding_jiggle', name: '布丁轻轻晃', category: '料理', hint: '有一份奶香甜点，想把每一步都做好。', detail: '亲手做出一份精致品质的鲜奶布丁。', memory: '布丁轻轻晃了一下，像在夸奖刚才认真的你。',
    story: '火候多一秒会起蜂窝，少一秒又无法凝结成形。当你屏住呼吸翻转模具，看着琥珀色焦糖顺着嫩黄的布丁滑落、整座布丁在白瓷盘中央duang地轻轻一颤时，连窗外路过的小鸟都仿佛在为你鼓掌。' },
  { id: 'moonlit_recipe', name: '把月光端上桌', category: '料理', hint: '夜晚的厨房，和月亮有关的食谱会留下什么回忆？', detail: '在小镇夜晚（18时至次日5时前），亲手完成月见星光糕或月光山羊奶。', memory: '灶台暖暖的，月光也在这份料理里留了一个座位。',
    story: '白昼的喧嚣已经沉睡，只有厨房的窗格透出融融暖光。当月见花的淡紫花香随着蒸汽袅袅升起，窗外的银白月色恰好越过窗台落在餐盘边缘。这一夜的宵夜，是独属于你与月亮的秘密。' },
  { id: 'thoughtful_table', name: '每个人都喜欢的一桌', category: '招待', hint: '记住客人的口味，再多准备一道不一样的料理。', detail: '用至少两道不同食谱完成招待，让每位来客都吃到喜欢的味型。', memory: '桌边的每个人都找到了喜欢的味道，也看见了你的用心。',
    story: '有人嗜甜，有人偏爱热汤，有人钟情果香。在客人敲响院门之前，你便已经把他们平日里随口提过的喜好一一记在心里，化作餐桌上冷热相宜的两道佳肴。看着朋友们眼睛发亮地拿起餐具，便是主厨最骄傲的瞬间。' },
  { id: 'musicbox_echo', name: '八音盒的回声', category: '音乐', hint: '先完整听一遍海边八音盒，再去钢琴旁寻找那段旋律。', detail: '完整聆听海边八音盒后，在钢琴选择“海岸回声”，亲手弹完完整曲谱。', memory: '最后一个音落下时，熟悉的旋律把两个小小的角落连在了一起。',
    story: '海边八音盒随海风转出的清脆单音，被你悄悄装进了耳朵里带回家中。当你的手指在黑白琴键上将那串音符重新唤醒，远方海岸的潮声仿佛顺着琴箱共鸣流淌进屋——两处相隔的风景，因同一首曲子而紧紧相连。' },
  { id: 'last_second_fish', name: '差一点溜走', category: '钓鱼', hint: '钩子缠上水草的时候，先别松劲。', detail: '收钩途中缠上过水草，最后仍成功把这条鱼钓了上来。', memory: '那一刻几乎就要松手了，好在你又稳稳地把它带了回来。',
    story: '鱼线紧绷到发出嗡鸣，进度条退到岌岌可危的红线边缘，连岸边的石头都替你捏了一把汗。但你没有慌乱弃竿，而是顺着水流的力道一收一放，硬生生在脱钩前的最后一瞬将它请上了岸。这份绝地翻盘的畅快，够吹上整整三天。' },
  { id: 'fish_and_treasure', name: '水面下的双份惊喜', category: '钓鱼', hint: '顾好鱼儿的时候，也留意水里的小宝箱。', detail: '在同一次成功收鱼中带回至少一个宝箱。', memory: '鱼篓里多了一条鱼，口袋里也装进了一份意外的惊喜。',
    story: '贪心有时候也是一种本事！既要在游移不定的鱼影间稳住阵脚，又要分神将水底沉睡的小木箱一并揽入怀中。当破水而出的浪花同时溅在鱼鳞与宝箱铜锁上时，连大喵都忍不住高呼了一声漂亮。' },
  { id: 'starlit_wish', name: '星光听见了', category: '探索', hint: '夜色降下来后，去海岸观星石旁停一停。', detail: '在小镇夜晚（18时至次日5时前），与海岸观星石互动许愿。', memory: '愿望很轻，星光很暖。你把这一小会儿认真地留了下来。',
    story: '不同于白日里人来人往的中心喷泉，夜晚的海岸观星石只有潮水与漫天星斗作伴。当你站在微凉的海风里轻轻闭上眼，不说给任何人听的小小心事，都被沉默的礁石与闪烁的银河温柔地收进了口袋。' },
].map(Object.freeze));

const IDS = new Set(LIFE_DISCOVERIES.map(item => item.id));
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const record = value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || (Object.getPrototypeOf(proto) === null && Object.prototype.toString.call(value) === '[object Object]');
};
const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
const night = hour => hour >= 18 || hour < 5;
const unchanged = () => ({ ok: true, changed: false, unlocked: [], clueChanged: false, message: '' });

export function createLifeDiscoveries() { return { version: 1, musicboxHeard: false, found: {} }; }
export function getLifeDiscoveries(state) { return state?.lifeDiscoveries ?? createLifeDiscoveries(); }

// 缺省仅用于兼容旧档；存在但损坏的字段由启动、导入及云端共同拒绝。
export function validateLifeDiscoveries(state) {
  const value = state?.lifeDiscoveries, errors = [];
  if (value === undefined) return errors;
  const bad = (key, text) => errors.push(`lifeDiscoveries.${key}: ${text}`);
  if (!record(value)) return ['lifeDiscoveries: 应为对象'];
  const fields = ['version', 'musicboxHeard', 'found'];
  for (const key of Object.keys(value)) if (!fields.includes(key)) bad(key, '未知字段');
  for (const key of fields) if (!own(value, key)) bad(key, '缺少字段');
  if (value.version !== 1) bad('version', '版本无效');
  if (typeof value.musicboxHeard !== 'boolean') bad('musicboxHeard', '应为布尔值');
  if (!record(value.found)) bad('found', '应为对象');
  else {
    for (const [id, at] of Object.entries(value.found)) {
      if (!IDS.has(id)) bad('found.' + id, '未知发现');
      if (!integer(at, 1)) bad('found.' + id, '时间无效');
    }
    if (own(value.found, 'musicbox_echo') && value.musicboxHeard !== true) bad('found.musicbox_echo', '尚未听过八音盒');
  }
  return errors;
}

function discover(event, current) {
  const require = (condition, message = '这次生活事件无效') => { if (!condition) throw new Error(message); };
  require(record(event) && typeof event.type === 'string');
  switch (event.type) {
    case 'animal_walk':
      require(!animalWalkEventError(event));
      return ['animal_stroll', ...(event.stopKinds.filter(kind => kind !== 'home').length >= 2 ? ['animal_garden_walk'] : [])];
    case 'animal_care':
      require(['shy', 'friendly', 'lively'].includes(event.personality) && typeof event.manual === 'boolean' && typeof event.completed === 'boolean');
      return event.personality === 'shy' && event.manual && event.completed ? ['soft_paws'] : [];
    case 'cook': {
      require(typeof event.recipe === 'string' && own(RECIPE, event.recipe) && typeof event.manual === 'boolean');
      if (event.quality !== undefined) require(['normal', 'tasty', 'fine'].includes(event.quality));
      if (event.hour !== undefined) require(integer(event.hour, 0, 23));
      if (!event.manual) return [];
      if (event.recipe === 'milk_pudding' && event.quality === 'fine') return ['pudding_jiggle'];
      return ['moon_cake', 'goat_moon_milk'].includes(event.recipe) && event.hour !== undefined && night(event.hour) ? ['moonlit_recipe'] : [];
    }
    case 'tea': {
      require(Array.isArray(event.keys) && event.keys.length >= 1 && event.keys.length <= 3 && event.keys.every(key => parseDishKey(key)));
      require(Array.isArray(event.guests) && event.guests.length >= 1 && event.guests.length <= 2 && event.guests.every(id => typeof id === 'string') && new Set(event.guests).size === event.guests.length);
      if (own(event, 'served')) require(record(event.served) && Object.entries(event.served).every(([guest, key]) => event.guests.includes(guest) && typeof key === 'string' && parseDishKey(key) && event.keys.includes(key)));
      const menu = getTeaMenuPreview(event.keys, event.guests, event.served);
      require(menu.guests.length === event.guests.length);
      return new Set(menu.dishes.map(dish => dish.recipe)).size >= 2 && menu.guests.every(guest => guest.liked) ? ['thoughtful_table'] : [];
    }
    case 'musicbox_heard': return [];
    case 'piano':
      require(typeof event.melody === 'string' && typeof event.notes === 'string' && event.notes.length <= 64 && typeof event.manual === 'boolean');
      return current.musicboxHeard && event.manual && event.melody === 'musicbox_echo' && event.notes === MUSICBOX_ECHO_KEYS ? ['musicbox_echo'] : [];
    case 'fish_caught': {
      require(Number.isFinite(event.minProgress) && event.minProgress >= 0 && event.minProgress <= 1 && integer(event.treasure));
      return [...(event.minProgress <= 0.12 ? ['last_second_fish'] : []), ...(event.treasure > 0 ? ['fish_and_treasure'] : [])];
    }
    case 'star_wish':
      require(integer(event.hour, 0, 23));
      return night(event.hour) ? ['starlit_wish'] : [];
    default: throw new Error('未知的生活事件');
  }
}

export function applyLifeDiscovery(state, event, now = Date.now()) {
  try {
    if (!record(state) || !integer(now, 1)) throw new Error('生活回忆暂时无法记录');
    const errors = validateLifeDiscoveries(state);
    if (errors.length) throw new Error(errors[0]);
    const current = getLifeDiscoveries(state), matches = discover(event, current);
    const unlocked = matches.filter(id => !own(current.found, id));
    const clueChanged = event.type === 'musicbox_heard' && !current.musicboxHeard;
    if (!unlocked.length && !clueChanged) return unchanged();
    const draft = { ...current, musicboxHeard: current.musicboxHeard || clueChanged, found: { ...current.found } };
    for (const id of unlocked) draft.found[id] = now;
    const finalErrors = validateLifeDiscoveries({ lifeDiscoveries: draft });
    if (finalErrors.length) throw new Error(finalErrors[0]);
    state.lifeDiscoveries = draft;
    return { ok: true, changed: true, unlocked, clueChanged, message: '' };
  } catch (error) { return { ok: false, changed: false, unlocked: [], clueChanged: false, message: error.message || '生活回忆暂时无法记录' }; }
}

// —————————— 第 40 组「探索、生活发现与小镇观光」切片：纯规则（不改存档校验，进度走 S.travelLog） ——————————

// 1. 环境线索小路径：从环境里的细节推断下一处可看的东西，而不是直接标答案。
export const CLUE_SPOTS = Object.freeze([
  { id: 'bottle', name: '漂来的玻璃瓶', zone: 'beach', x: 26, z: -12, clue: '瓶口的细沙里有半枚贝壳印，像被谁特意按进去的。', next: 'shell' },
  { id: 'shell', name: '退潮后的贝壳', zone: 'beach', x: 18, z: -16, clue: '贝壳内壁映着一小片晚霞，纹路朝向小镇的方向。', next: 'butterfly' },
  { id: 'butterfly', name: '停在花上的蝴蝶', zone: 'town', x: -8, z: 14, clue: '蝴蝶飞走时在花箱上留下一点金粉，落在旧门牌旁边。', next: 'stargaze' },
  { id: 'stargaze', name: '海岸观星石', zone: 'beach', x: 34, z: -4, clue: '石面上刻着一行很浅的字：把今天记下来。', next: null },
]);
export function clueSpot(id) { return CLUE_SPOTS.find(value => value.id === id) || null; }
export function nextClue(currentId, seen = []) {
  const spot = clueSpot(currentId);
  if (!spot) return CLUE_SPOTS.find(value => !seen.includes(value.id)) || null;
  const next = spot.next ? clueSpot(spot.next) : null;
  if (next && seen.includes(next.id)) return CLUE_SPOTS.find(value => !seen.includes(value.id)) || null;
  return next;
}

// 3. 发现之间的链式因果：漂流瓶 → 地点 → 人物 → 下一件可观察的事。
export const DISCOVERY_CHAIN = Object.freeze([
  { step: 0, id: 'bottle', title: '把瓶子里的纸条读出来', place: '海岸', person: null, next: '去贝壳常被冲上来的地方' },
  { step: 1, id: 'shell', title: '找一枚纹路朝小镇的贝壳', place: '退潮的沙滩', person: '青禾', next: '问问她蝴蝶最近停在哪' },
  { step: 2, id: 'butterfly', title: '在花箱边等到那只蝴蝶', place: '旧门牌旁', person: '青禾', next: '把今天看到的三件事记进手账' },
  { step: 3, id: 'stargaze', title: '在观星石上把今天记下来', place: '海岸观星石', person: null, next: null },
]);
export function chainStep(index) { return DISCOVERY_CHAIN[Math.max(0, Math.min(DISCOVERY_CHAIN.length - 1, Number(index) || 0))]; }
export function chainProgress(seen = []) {
  const done = DISCOVERY_CHAIN.filter(value => seen.includes(value.id)).length;
  return { done, total: DISCOVERY_CHAIN.length, next: DISCOVERY_CHAIN.find(value => !seen.includes(value.id)) || null, complete: done === DISCOVERY_CHAIN.length };
}

// 4. 同一发现按季节与已知线索给新结果（只换说法，不重复发奖励）。
const SEASONAL = {
  bottle: { spring: '纸条上的字被春雨洇开了一点，像谁匆匆写下又收起。', summer: '瓶子晒得温热，纸条带着一点海盐味。', autumn: '瓶里落进一片小小的红叶，像被风顺手夹进去的。', winter: '瓶身结着薄薄的白霜，纸条却还是干的。' },
  shell: { spring: '贝壳边沿有一道新长出的浅纹。', summer: '贝壳被晒得发亮，贴在耳边能听见很远的潮声。', autumn: '贝壳里侧沾着一粒细沙，像半颗小星。', winter: '贝壳冰凉，纹路里藏着一点没化开的霜。' },
  butterfly: { spring: '蝴蝶刚破蛹，翅膀还是软的。', summer: '它在花箱上停了很久，像在等谁。', autumn: '它飞得比夏天慢，翅膀边缘有些旧了。', winter: '花箱边只剩一点金粉，蝴蝶已经不在了。' },
  stargaze: { spring: '今晚的星星很淡，像刚醒来的样子。', summer: '银河横在头顶，海风是温的。', autumn: '星子格外亮，像被秋风吹干净了。', winter: '星星很冷，呼出的白气把愿望遮住了一瞬。' },
};
export function seasonalVariant(id, season) {
  const table = SEASONAL[id];
  if (!table) return null;
  return table[season] || table.spring;
}

// 7. 贝壳/蝴蝶的生态辨识度：少数个体有不同出现条件与行为。
export const CRITTER_VARIANTS = Object.freeze([
  { id: 'shell_spiral', base: 'shell', name: '螺旋纹贝壳', season: 'autumn', hour: 'any', behavior: '只在退潮后的沙纹里出现，翻过来会有一道螺旋。' },
  { id: 'shell_blue', base: 'shell', name: '淡蓝贝壳', season: 'winter', hour: 'morning', behavior: '清晨的冷光里才显色，太阳升高就变回灰白。' },
  { id: 'butterfly_gold', base: 'butterfly', name: '金边蝴蝶', season: 'summer', hour: 'dusk', behavior: '傍晚才飞出来，翅尖的金边会反光。' },
  { id: 'butterfly_pale', base: 'butterfly', name: '浅色蝴蝶', season: 'spring', hour: 'any', behavior: '停在花箱最外侧，风大时会贴地飞。' },
]);
export function critterVariant(base, { season = 'spring', hour = 12 } = {}) {
  const period = hour >= 5 && hour < 11 ? 'morning' : hour >= 16 && hour < 19 ? 'dusk' : 'any';
  return CRITTER_VARIANTS.find(value => value.base === base && value.season === season && (value.hour === 'any' || value.hour === period)) || null;
}

// 8. 手账与地图互相定位：已知线索只标大致区域，不给精确答案。
export const REGION_HINTS = Object.freeze({
  soft_paws: '牧场 · 住处附近', animal_stroll: '家园 · 小径', animal_garden_walk: '家园 · 摆件旁',
  pudding_jiggle: '家园厨房', moonlit_recipe: '家园厨房（夜里）', thoughtful_table: '家园餐桌',
  musicbox_echo: '海边 → 钢琴', last_second_fish: '钓鱼点', fish_and_treasure: '钓鱼点',
  starlit_wish: '海岸观星石', bottle: '海岸 · 漂流物', shell: '海岸 · 退潮处', butterfly: '小镇 · 花箱', stargaze: '海岸观星石',
});
export function hintRegion(id) { return REGION_HINTS[id] || '小镇附近'; }

// 9. 发现回流到小镇生活：居民提及、装饰与曲谱，而不是只发货币。
export const ECHO_REWARDS = Object.freeze([
  { id: 'soft_paws', kind: 'resident', line: '小满提起：那只小家伙现在会主动蹭人了。' },
  { id: 'animal_stroll', kind: 'resident', line: '青禾说：看见你陪它慢慢走，院子都变温柔了。' },
  { id: 'pudding_jiggle', kind: 'decor', line: '厨房多了一只布丁形状的小碟（装饰图鉴记录）。' },
  { id: 'musicbox_echo', kind: 'music', line: '钢琴曲谱里多了一条「海岸回声」的标记。' },
  { id: 'starlit_wish', kind: 'resident', line: '七弦说：昨晚的星星像被谁认真看过。' },
  { id: 'bottle', kind: 'resident', line: '阿絮问：那张被海风洇开的纸条写了什么？' },
  { id: 'shell', kind: 'decor', line: '手账里夹进一枚贝壳拓印。' },
  { id: 'butterfly', kind: 'resident', line: '青禾说：金边蝴蝶今年来得比往年早。' },
]);
export function echoFor(id) { return ECHO_REWARDS.find(value => value.id === id) || null; }

// 10. 首个 15 分钟发现链：按顺序完成四步，节奏明确、不强制打卡。
export const FIRST_CHAIN = Object.freeze({ id: 'first_chain', title: '海风带来的第一串线索', minutes: 15, steps: DISCOVERY_CHAIN.map(value => value.id) });
export function firstChainProgress(seen = []) {
  const progress = chainProgress(seen);
  return { ...progress, title: FIRST_CHAIN.title, minutes: FIRST_CHAIN.minutes };
}

// 2. 可学会的移动技巧：改变回访路线，而不是一次性动作。
export const TRAIL_SKILLS = Object.freeze([
  { id: 'hop', name: '轻跳', hint: '在矮台边缘按一下跳，能落到平时走不到的角落。', unlocks: '海岸矮岩' },
  { id: 'glide', name: '顺风滑步', hint: '沿着风向按住前进，会滑过一小段沙地。', unlocks: '退潮沙脊' },
  { id: 'balance', name: '平衡走', hint: '在窄石上放慢脚步，就不会掉下来。', unlocks: '观星石小径' },
]);
export function trailSkill(id) { return TRAIL_SKILLS.find(value => value.id === id) || null; }
export function learnedSkills(list = []) { return TRAIL_SKILLS.filter(value => list.includes(value.id)); }

// 6. 轻平台路线（原「弹蘑菇」入口在 js/live/fun.js，本轮不越界修改，改由小镇提供可选落点）。
export const PLATFORM_ROUTE = Object.freeze([
  { id: 'p1', x: 12, z: 8, label: '矮石台', reward: '看到花箱背面' },
  { id: 'p2', x: 16, z: 10, label: '木箱', reward: '摸到屋檐下的风铃' },
  { id: 'p3', x: 21, z: 7, label: '矮墙', reward: '望到海岸的方向' },
]);
export function platformAt(x, z, radius = 1.2) {
  return PLATFORM_ROUTE.find(value => Math.hypot(value.x - x, value.z - z) <= radius) || null;
}
