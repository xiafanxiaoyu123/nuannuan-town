// 咖啡屋招牌与常客的共享纯规则。每局预留一份料理，首次真实招牌服务后才消耗。
import { RECIPE, parseDishKey, validateHomesteadState } from './homestead.js';
import { DECO } from './furniture.js';

const MAX = 999999;
const record = v => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === null || (Object.getPrototypeOf(p) === null && Object.prototype.toString.call(v) === '[object Object]');
};
const integer = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const copy = v => JSON.parse(JSON.stringify(v));
const GUEST_TYPES = Object.freeze([
  Object.freeze({ id: 'student', name: '学生客', ico: '📘', color: '#5fa8ff', outfit: '蓝装', desc: '学生客-蓝装耐心长', preferTrait: 'bar', preferTraitName: '快闪吧台座', preferTables: Object.freeze([4, 5]), patienceMul: 1.15, tipBonus: 0.2 }),
  Object.freeze({ id: 'office', name: '上班族', ico: '💼', color: '#b07d52', outfit: '咖装', desc: '上班族-咖装小费高节奏快', preferTrait: 'bar', preferTraitName: '快闪吧台座', preferTables: Object.freeze([4, 5]), patienceMul: 0.92, tipBonus: 0.2 }),
  Object.freeze({ id: 'couple', name: '情侣客', ico: '💗', color: '#ff85b3', outfit: '粉装', desc: '情侣客-粉装偏爱窗边桌', preferTrait: 'window', preferTraitName: '窗边粉座', preferTables: Object.freeze([0, 1]), patienceMul: 1.05, tipBonus: 0.2 }),
  Object.freeze({ id: 'group', name: '团客', ico: '🍀', color: '#6fcf9f', outfit: '绿装', desc: '团客-绿装偏爱大桌', preferTrait: 'booth', preferTraitName: '暖光卡座', preferTables: Object.freeze([2, 3]), patienceMul: 1.0, tipBonus: 0.2 }),
]);
const TABLE_TRAITS = Object.freeze([
  Object.freeze({ slot: 0, id: 'window', traitAlias: 'window', name: '窗边粉座', cozyName: '靠窗阳光座', ico: '🌸', color: '#ff85b3', tables: Object.freeze([0, 1]) }),
  Object.freeze({ slot: 1, id: 'window', traitAlias: 'window', name: '窗边粉座', cozyName: '靠窗阳光座', ico: '🌸', color: '#ff85b3', tables: Object.freeze([0, 1]) }),
  Object.freeze({ slot: 2, id: 'booth', traitAlias: 'sofa', name: '暖光卡座', cozyName: '软垫沙发座', ico: '🛋️', color: '#ffb347', tables: Object.freeze([2, 3]) }),
  Object.freeze({ slot: 3, id: 'booth', traitAlias: 'sofa', name: '暖光卡座', cozyName: '软垫沙发座', ico: '🛋️', color: '#ffb347', tables: Object.freeze([2, 3]) }),
  Object.freeze({ slot: 4, id: 'bar', traitAlias: 'bar', name: '快闪吧台座', cozyName: '吧台高脚座', ico: '⚡', color: '#5fa8ff', tables: Object.freeze([4, 5]) }),
  Object.freeze({ slot: 5, id: 'bar', traitAlias: 'bar', name: '快闪吧台座', cozyName: '吧台高脚座', ico: '⚡', color: '#5fa8ff', tables: Object.freeze([4, 5]) }),
]);
const TOWN_REGULARS = Object.freeze([
  Object.freeze({ id: 'man', alias: 'elin', name: '小满', residentName: '艾琳', fav: '拿铁', foodId: 'coffee', fallbackId: 'coffee', ico: '☕', bonus: 15, line: '小满 -> 拿铁', preferTrait: 'sofa', preferTraits: Object.freeze(['sofa', 'booth']), preferTraitName: '软垫沙发座', warmDrinkId: 'starry_cocoa', latteArtId: 'star', confession: '刚忙完烘焙工坊的晚班，想窝在软垫沙发座喝杯热饮放松心神…', giftLine: '小满分享暖心麦穗手札：「熟悉的香气最能安神，这束金麦穗送给你！」', giftTag: '🌾金麦穗手札' }),
  Object.freeze({ id: 'nuonuo', alias: 'nonoy', name: '诺诺', residentName: '诺诺伊', fav: '草莓马卡龙', foodId: 'macaron', fallbackId: 'cake', ico: '🍬', bonus: 15, line: '诺诺 -> 草莓马卡龙', preferTrait: 'window', preferTraits: Object.freeze(['window']), preferTraitName: '靠窗阳光座', warmDrinkId: 'rose_velvet', latteArtId: 'swan', confession: '打理温室花房一整个下午，想坐在靠窗阳光座品一杯玫瑰丝绒牛乳…', giftLine: '诺诺伊赠送花房蜂蜜：「谢谢你记住我的心意，这罐清晨花房蜂蜜送给你！」', giftTag: '🍯花房蜂蜜' }),
  Object.freeze({ id: 'laila', alias: 'laila', name: '莱拉', residentName: '莱拉', fav: '伯爵红茶', foodId: 'tea', fallbackId: 'tea', ico: '🍵', bonus: 15, line: '莱拉 -> 伯爵红茶', preferTrait: 'window', preferTraits: Object.freeze(['window']), preferTraitName: '靠窗阳光座', warmDrinkId: 'mint_breeze', latteArtId: 'tulip', confession: '追了一整天换季的街角光影，想靠窗喝杯抹茶薄荷清风唤醒快门灵感…', giftLine: '莱拉分享夕阳底片灵感：「这缕薄荷茶香太提神了，把今天最美的夕阳底片分享给你！」', giftTag: '🎞️夕阳底片灵感' }),
  Object.freeze({ id: 'momo', alias: 'bobo', name: '大喵', residentName: '波波', fav: '焦糖布丁', foodId: 'milk_pudding', fallbackId: 'cake', ico: '🍮', bonus: 15, line: '大喵 -> 焦糖布丁', preferTrait: 'bar', preferTraits: Object.freeze(['bar']), preferTraitName: '吧台高脚座', warmDrinkId: 'ginger_latte', latteArtId: 'momo', confession: '晚风微凉，刚从街角巡游回来，想在吧台高脚座来杯暖阳拿铁配布丁…', giftLine: '大喵送上私藏小鱼干礼盒：「满血复活喵！这份吧台特调太合本喵心意啦！」', giftTag: '🐾私藏小鱼干礼盒' }),
]);
const RESIDENT_REGULAR_LIST = [
  Object.freeze({ id: 'nonoy', alias: 'nuonuo', name: '诺诺伊', shortName: '诺诺', fav: '草莓马卡龙', foodId: 'macaron', fallbackId: 'cake', ico: '🌸', bonus: 15, line: '诺诺伊 -> 草莓马卡龙 · 玫瑰丝绒牛乳', preferTrait: 'window', preferTraits: Object.freeze(['window']), preferTraitName: '靠窗阳光座', warmDrinkId: 'rose_velvet', latteArtId: 'swan', confession: '打理温室花房一整个下午，想坐在靠窗阳光座品一杯玫瑰丝绒牛乳…', giftLine: '诺诺伊赠送花房蜂蜜：「谢谢你记住我的心意，这罐清晨花房蜂蜜送给你！」', giftTag: '🍯花房蜂蜜' }),
  Object.freeze({ id: 'laila', alias: 'laila', name: '莱拉', shortName: '莱拉', fav: '伯爵红茶', foodId: 'tea', fallbackId: 'tea', ico: '📷', bonus: 15, line: '莱拉 -> 伯爵红茶 · 抹茶薄荷清风', preferTrait: 'window', preferTraits: Object.freeze(['window']), preferTraitName: '靠窗阳光座', warmDrinkId: 'mint_breeze', latteArtId: 'tulip', confession: '追了一整天换季的街角光影，想靠窗喝杯抹茶薄荷清风唤醒快门灵感…', giftLine: '莱拉分享夕阳底片灵感：「这缕薄荷茶香太提神了，把今天最美的夕阳底片分享给你！」', giftTag: '🎞️夕阳底片灵感' }),
  Object.freeze({ id: 'elin', alias: 'man', name: '艾琳', shortName: '艾琳', fav: '拿铁', foodId: 'coffee', fallbackId: 'coffee', ico: '🌙', bonus: 15, line: '艾琳 -> 拿铁 · 星夜安神可可', preferTrait: 'sofa', preferTraits: Object.freeze(['sofa', 'booth']), preferTraitName: '软垫沙发座', warmDrinkId: 'starry_cocoa', latteArtId: 'star', confession: '昨晚整理钟楼旧信件到深夜，想窝在软垫沙发座喝杯星夜安神可可…', giftLine: '艾琳赠予星夜诗笺：「紧绷的心弦终于舒展开了，这页手写星夜诗笺留给你。」', giftTag: '📜星夜诗笺' }),
  Object.freeze({ id: 'bobo', alias: 'momo', name: '波波', shortName: '波波', fav: '焦糖布丁', foodId: 'milk_pudding', fallbackId: 'cake', ico: '🎶', bonus: 15, line: '波波 -> 焦糖布丁 · 姜汁暖阳拿铁', preferTrait: 'bar', preferTraits: Object.freeze(['bar']), preferTraitName: '吧台高脚座', warmDrinkId: 'ginger_latte', latteArtId: 'momo', confession: '刚从晚风微凉的码头排练回来，想在吧台高脚座喝杯姜汁暖阳拿铁暖嗓子…', giftLine: '波波分享旅途八音盒乐谱：「全身都暖起来啦！这段新写的暖心旋律送给你！」', giftTag: '🎵八音盒乐谱' }),
];
for (const r of RESIDENT_REGULAR_LIST) {
  Object.defineProperty(RESIDENT_REGULAR_LIST, r.id, { value: r, enumerable: false });
  Object.defineProperty(RESIDENT_REGULAR_LIST, r.name, { value: r, enumerable: false });
}
const RESIDENT_REGULARS = Object.freeze(RESIDENT_REGULAR_LIST);
const LATTE_ARTS = Object.freeze([
  Object.freeze({ id: 'swan', name: '天鹅心羽', icon: '🦢', bonus: 12, prefGuest: 'couple' }),
  Object.freeze({ id: 'momo', name: '大喵奶泡', icon: '🐱', bonus: 12, prefGuest: 'student' }),
  Object.freeze({ id: 'tulip', name: '郁金香叠叶', icon: '🌷', bonus: 12, prefGuest: 'office' }),
  Object.freeze({ id: 'star', name: '星芒花环', icon: '🌟', bonus: 14, prefGuest: 'group' }),
]);
const WARM_HEART_DRINK_LIST = [
  Object.freeze({ id: 'starry_cocoa', name: '🌙星夜安神可可', base: 'cocoa', warmth: 'hot', sweetness: 'sweet', bonusTip: 25, storyTag: '治愈失眠的旅人' }),
  Object.freeze({ id: 'ginger_latte', name: '🔥姜汁暖阳拿铁', base: 'espresso', warmth: 'hot', sweetness: 'spiced', bonusTip: 28, storyTag: '驱散雨夜的寒意' }),
  Object.freeze({ id: 'mint_breeze', name: '🍵抹茶薄荷清风', base: 'matcha', warmth: 'iced', sweetness: 'light', bonusTip: 24, storyTag: '唤醒午后的灵感' }),
  Object.freeze({ id: 'rose_velvet', name: '🌹玫瑰丝绒牛乳', base: 'milk', warmth: 'warm', sweetness: 'sweet', bonusTip: 26, storyTag: '重温旧日的浪漫' }),
];
for (const d of WARM_HEART_DRINK_LIST) {
  Object.defineProperty(WARM_HEART_DRINK_LIST, d.id, { value: d, enumerable: false });
  Object.defineProperty(WARM_HEART_DRINK_LIST, `${d.base}:${d.warmth}:${d.sweetness}`, { value: d, enumerable: false });
}
const WARM_HEART_DRINKS = Object.freeze(WARM_HEART_DRINK_LIST);
function brewWarmHeartRecipe(base, warmth, sweetness) {
  let b = base, w = warmth, s = sweetness, idHint = '';
  if (Array.isArray(base)) [b, w, s] = base;
  else if (base && typeof base === 'object') {
    idHint = String(base.id || base.drinkId || '').trim().toLowerCase();
    b = base.base; w = base.warmth; s = base.sweetness;
  } else if (typeof base === 'string' && warmth === undefined && sweetness === undefined) {
    const raw = base.trim();
    if (raw.includes(':')) [b, w, s] = raw.split(':');
    else {
      const byId = WARM_HEART_DRINKS.find((d) => d.id === raw || d.name === raw);
      if (byId) return { matched: true, exact: true, partial: false, drink: byId, scoreBonus: byId.bonusTip, tipBonus: byId.bonusTip, label: `${byId.name} · ${byId.storyTag}` };
    }
  }
  const nb = String(b || '').trim().toLowerCase();
  const nw = w !== undefined && w !== null ? String(w).trim().toLowerCase() : '';
  const ns = s !== undefined && s !== null ? String(s).trim().toLowerCase() : '';
  if (idHint) {
    const direct = WARM_HEART_DRINKS.find((d) => d.id === idHint);
    if (direct && (!nb || direct.base === nb) && (!nw || direct.warmth === nw) && (!ns || direct.sweetness === ns)) {
      return { matched: true, exact: true, partial: false, drink: direct, scoreBonus: direct.bonusTip, tipBonus: direct.bonusTip, label: `${direct.name} · ${direct.storyTag}` };
    }
  }
  const exact = WARM_HEART_DRINKS.find((d) => d.base === nb && d.warmth === nw && d.sweetness === ns);
  if (exact) {
    return { matched: true, exact: true, partial: false, drink: exact, scoreBonus: exact.bonusTip, tipBonus: exact.bonusTip, label: `${exact.name} · ${exact.storyTag}` };
  }
  let best = null, bestHits = 0;
  for (const d of WARM_HEART_DRINKS) {
    const hits = (d.base === nb ? 1 : 0) + (nw && d.warmth === nw ? 1 : 0) + (ns && d.sweetness === ns ? 1 : 0);
    if (hits > bestHits || (hits === bestHits && d.base === nb && best?.base !== nb)) { best = d; bestHits = hits; }
  }
  const provided = (nb ? 1 : 0) + (nw ? 1 : 0) + (ns ? 1 : 0);
  if (best && ((bestHits >= 2) || (provided > 0 && bestHits === provided && best.base === nb))) {
    const allProvidedMatched = provided > 0 && bestHits === provided;
    const tipBonus = allProvidedMatched ? best.bonusTip : Math.round(best.bonusTip * 0.5);
    const scoreBonus = tipBonus;
    return {
      matched: allProvidedMatched,
      exact: false,
      partial: true,
      drink: best,
      scoreBonus,
      tipBonus,
      label: `${best.name} · ${best.storyTag}`,
    };
  }
  return { matched: false, exact: false, partial: false, drink: null, scoreBonus: 0, tipBonus: 0, label: '未命中暖心配方' };
}
function evalExtraction(tampPct = 0.85, cremaPct = 0.88, artId = 'swan', guestType = 'couple', warmInput = null) {
  const norm = (v, d) => { const n = Number.isFinite(v) ? Number(v) : d; return n > 1 ? Math.min(1, n / 100) : Math.max(0, Math.min(1, n)); };
  const t = norm(tampPct, 0.85), c = norm(cremaPct, 0.88);
  const scorePct = Math.round(((t + c) * 0.5) * 100);
  const grade = scorePct >= 80 && t >= 0.72 && c >= 0.72 ? 'perfect' : 'good';
  const cremaZone = grade === 'perfect';
  const tempC = Math.round(88 + c * 4.5);
  const pressureBar = Math.round((7.7 + t * 1.5) * 10) / 10;
  const brewSpec = cremaZone ? '92°C·9bar' : `${tempC}°C·${pressureBar}bar`;
  const art = LATTE_ARTS.find((a) => a.id === artId || a.name === artId || a.prefGuest === artId) || LATTE_ARTS[0];
  const artMatched = !!(art && (!guestType || art.prefGuest === guestType));
  const bonus = artMatched ? art.bonus : 0;
  const warmRes = warmInput ? (warmInput.drink ? warmInput : brewWarmHeartRecipe(warmInput)) : null;
  const warmMatched = !!(warmRes && warmRes.matched && warmRes.drink);
  const warmBonus = warmMatched ? warmRes.tipBonus : 0;
  const moodBonus = cremaZone && (artMatched || warmMatched) ? 1 : 0;
  const craftSeal = `${brewSpec} · ${art.icon}${art.name}${warmRes?.drink ? ` · ${warmRes.drink.name}` : ''}`;
  return {
    grade, scorePct, artMatched, bonus, artId: art.id, artName: art.name, artIcon: art.icon,
    cremaZone, tempC, pressureBar, brewSpec, warmMatched, warmDrink: warmRes?.drink || null,
    warmBonus, moodBonus, totalCraftBonus: bonus + warmBonus, craftSeal,
  };
}
function evalRegularResonance(regInput, traitInput = '', warmInput = null, artId = '') {
  const all = [...RESIDENT_REGULARS, ...TOWN_REGULARS];
  const key = typeof regInput === 'object' && regInput ? (regInput.id || regInput.name || '') : String(regInput || '');
  const reg = all.find((r) => r.id === key || r.name === key || r.alias === key || r.residentName === key || r.shortName === key) || RESIDENT_REGULARS[0];
  const traitId = typeof traitInput === 'object' && traitInput ? (traitInput.traitAlias || traitInput.id || '') : String(traitInput || '');
  const seatMatched = !!(traitId && (reg.preferTrait === traitId || reg.preferTraits?.includes(traitId) || (traitId === 'booth' && reg.preferTrait === 'sofa') || (traitId === 'sofa' && reg.preferTrait === 'booth')));
  const warmRes = warmInput ? (warmInput.drink ? warmInput : brewWarmHeartRecipe(warmInput)) : null;
  const warmDrink = warmRes?.drink || WARM_HEART_DRINKS.find((d) => d.id === reg.warmDrinkId) || WARM_HEART_DRINKS[0];
  const warmMatched = !!(warmRes?.drink && warmRes.drink.id === reg.warmDrinkId);
  const artMatched = !!(artId && reg.latteArtId === artId);
  const resonated = seatMatched && warmMatched;
  const regularBonus = reg.bonus || 15;
  const warmBonus = warmMatched ? warmDrink.bonusTip : 0;
  return {
    regular: reg,
    seatMatched,
    warmMatched,
    artMatched,
    resonated,
    regularBonus,
    warmBonus,
    totalBonus: regularBonus + warmBonus,
    hearts: resonated || seatMatched || warmMatched ? 5 : 4,
    confession: reg.confession,
    giftLine: reg.giftLine,
    giftTag: reg.giftTag,
    warmDrink,
  };
}
const CHAIN_META = Object.freeze({
  guestTypes: GUEST_TYPES,
  tableTraits: TABLE_TRAITS,
  regulars: TOWN_REGULARS,
  residentRegulars: RESIDENT_REGULARS,
  latteArts: LATTE_ARTS,
  warmHeartDrinks: WARM_HEART_DRINKS,
  brewWarmHeartRecipe,
  evalExtraction,
  evalRegularResonance,
  seatBonus: 0.2,
  regularBonus: 15,
});
export const CAFE_SPECIALS = Object.freeze(Object.assign([
  { id: 'milk_pudding', name: RECIPE.milk_pudding.name, shortName: '鲜奶布丁', description: '奶香甜点，带来一段悠闲的下午茶。' },
  { id: 'cherry_yogurt', name: RECIPE.cherry_yogurt.name, shortName: '樱桃酸奶', description: '酸甜果香，给饮品搭配添一点清爽。' },
  { id: 'egg_sandwich', name: RECIPE.egg_sandwich.name, shortName: '蛋蔬三明治', description: '温暖早餐，适合一杯饮品配一份餐点。' },
].map(Object.freeze), CHAIN_META, { CAFE_FLAVORS: CHAIN_META, CAFE_PLANS: CHAIN_META }));
export const CAFE_STYLES = Object.freeze(Object.assign([
  { id: 'teatime', name: '悠闲下午茶', description: '客人更有耐心，慢慢搭配饮品和甜点。' },
  { id: 'breakfast', name: '暖心早餐铺', description: '组合订单更常见，提前安排准备顺序。' },
].map(Object.freeze), CHAIN_META, { CAFE_FLAVORS: CHAIN_META, CAFE_PLANS: CHAIN_META }));
const recipeOK = id => CAFE_SPECIALS.some(v => v.id === id);
const styleOK = id => CAFE_STYLES.some(v => v.id === id);

export function createCafeSpecials() {
  return { version: 1, style: 'teatime', recipeId: null, sequence: 0, pending: null, regularVisits: 0, storyComplete: false };
}
export function getCafeSpecials(state) { return state?.cafeSpecials ?? createCafeSpecials(); }
Object.assign(getCafeSpecials, CHAIN_META, { CAFE_FLAVORS: CHAIN_META, CAFE_PLANS: CHAIN_META });

// 与导入、启动、云档服务端共享；只允许旧档缺省，不修补存在但损坏的预留记录。
export function validateCafeSpecials(state) {
  const errors = [], raw = state?.cafeSpecials;
  if (raw === undefined) return errors;
  const bad = (at, message) => errors.push(`${at}: ${message}`);
  const object = (value, at, keys) => {
    if (!record(value)) { bad(at, '应为对象'); return false; }
    for (const key of Object.keys(value)) if (!keys.includes(key)) bad(`${at}.${key}`, '未知字段');
    for (const key of keys) if (!Object.hasOwn(value, key)) bad(`${at}.${key}`, '缺少字段');
    return true;
  };
  if (!object(raw, 'cafeSpecials', ['version', 'style', 'recipeId', 'sequence', 'pending', 'regularVisits', 'storyComplete'])) return errors;
  if (raw.version !== 1) bad('version', '版本无效');
  if (!styleOK(raw.style)) bad('style', '营业风格无效');
  if (raw.recipeId !== null && !recipeOK(raw.recipeId)) bad('recipeId', '招牌无效');
  if (!integer(raw.sequence)) bad('sequence', '序号无效');
  if (!integer(raw.regularVisits, 0, 3)) bad('regularVisits', '常客进度无效');
  if (typeof raw.storyComplete !== 'boolean') bad('storyComplete', '应为布尔值');
  if (raw.storyComplete && raw.regularVisits !== 3) bad('storyComplete', '常客故事进度不一致');
  const p = raw.pending;
  if (p !== null && object(p, 'pending', ['id', 'style', 'recipeId', 'dishKey', 'used', 'regularCounted'])) {
    if (!integer(raw.sequence, 1) || p.id !== `cafe_${raw.sequence}`) bad('pending.id', '预留序号无效');
    if (!styleOK(p.style) || p.style !== raw.style) bad('pending.style', '风格不一致');
    if (!recipeOK(p.recipeId) || p.recipeId !== raw.recipeId) bad('pending.recipeId', '招牌不一致');
    const dish = parseDishKey(p.dishKey);
    if (!dish || dish.recipe !== p.recipeId) bad('pending.dishKey', '预留料理无效');
    if (typeof p.used !== 'boolean' || typeof p.regularCounted !== 'boolean') bad('pending', '服务状态应为布尔值');
    if (p.regularCounted && (!p.used || raw.regularVisits < 1)) bad('pending.regularCounted', '常客服务状态不一致');
    if (!state?.homestead || state.homestead.version !== 2) bad('pending', '预留缺少有效厨房');
  }
  return errors;
}

function requireSession(cafe, id) {
  if (!cafe.pending || cafe.pending.id !== id) throw new Error('这场营业已经结束，请重新开店');
  return cafe.pending;
}
function release(draft) {
  const p = draft.cafeSpecials.pending;
  if (!p) return { changed: false, refunded: false, message: '' };
  if (!p.used) {
    const count = draft.homestead?.dishes?.[p.dishKey] || 0;
    if (!integer(count, 0, MAX - 1)) throw new Error('料理仓库暂时无法接收退回，备货仍为你保留');
    draft.homestead.dishes[p.dishKey] = count + 1;
  }
  draft.cafeSpecials.pending = null;
  return { changed: true, refunded: !p.used, dishKey: p.dishKey, message: p.used ? '这份招牌已供应本场营业' : '尚未送出的招牌料理已退回厨房' };
}

function execute(draft, action) {
  const cafe = draft.cafeSpecials;
  switch (action.type) {
    case 'choose': {
      if (cafe.pending) throw new Error('先结束当前营业，再更换菜单');
      if (!styleOK(action.style) || (action.recipeId !== null && !recipeOK(action.recipeId))) throw new Error('请选择有效的营业风格和招牌');
      const changed = cafe.style !== action.style || cafe.recipeId !== action.recipeId;
      cafe.style = action.style; cafe.recipeId = action.recipeId;
      return { changed, message: '营业菜单已记下' };
    }
    case 'begin': {
      if (cafe.pending) throw new Error('还有一场营业的备货未结算');
      const style = action.style ?? cafe.style, recipeId = Object.hasOwn(action, 'recipeId') ? action.recipeId : cafe.recipeId;
      if (!styleOK(style) || (recipeId !== null && !recipeOK(recipeId))) throw new Error('营业菜单无效');
      cafe.style = style; cafe.recipeId = recipeId;
      if (recipeId === null) {
        if (action.dishKey != null) throw new Error('常规营业不需要备货');
        return { changed: true, sessionId: null, recipeId: null, style, dishKey: null, message: '常规营业开始，无需消耗料理' };
      }
      const dishes = draft.homestead?.dishes;
      let key = action.dishKey;
      if (key === undefined) key = ['normal', 'tasty', 'fine'].map(q => `${recipeId}:${q}:plain`).find(k => (dishes?.[k] || 0) > 0);
      if (parseDishKey(key)?.recipe !== recipeId || !integer(dishes?.[key], 1, MAX)) throw new Error('厨房里还没有这道料理，可以先选择常规营业');
      if (!integer(cafe.sequence, 0, Number.MAX_SAFE_INTEGER - 1)) throw new Error('营业序号已达上限，备货未扣除');
      dishes[key]--; if (dishes[key] === 0) delete dishes[key];
      const id = `cafe_${++cafe.sequence}`;
      cafe.pending = { id, style, recipeId, dishKey: key, used: false, regularCounted: false };
      return { changed: true, sessionId: id, recipeId, style, dishKey: key, message: '一份料理已为整场营业备好' };
    }
    case 'serve': {
      const pending = requireSession(cafe, action.sessionId);
      let changed = !pending.used, regularAdvanced = false;
      pending.used = true;
      if (action.npcId === 'man' && !pending.regularCounted) {
        pending.regularCounted = true; changed = true;
        if (cafe.regularVisits < 3) { cafe.regularVisits++; regularAdvanced = true; }
        const old = draft.npc.man || { t: 0, last: '' };
        if (!integer(old.t ?? 0)) throw new Error('常客关系数据无效，未记录这次招待');
        draft.npc.man = { ...old, t: Math.max(1, old.t ?? 0) };
      }
      return { changed, regularAdvanced, regularVisits: cafe.regularVisits, inviteReady: cafe.regularVisits === 3 && !cafe.storyComplete,
        message: regularAdvanced ? cafe.regularVisits === 3 ? '小满想来你的家园，再尝一次招牌料理' : `小满记住了这次招待（${cafe.regularVisits}/3）` : '' };
    }
    case 'end': requireSession(cafe, action.sessionId); return release(draft);
    case 'recover': return release(draft);
    case 'host': {
      if (cafe.storyComplete || cafe.regularVisits < 3) return { changed: false, message: '' };
      const tea = action.tea;
      if (!record(tea) || !Array.isArray(tea.guests) || !tea.guests.includes('man') || !Array.isArray(tea.keys) || !tea.keys.some(k => recipeOK(parseDishKey(k)?.recipe))) return { changed: false, message: '' };
      // The caller snapshots the active tea before a successful teaFinish. A cancel,
      // pending tea, or stale completion cannot substitute for that finished meal.
      if (!/^tea_[1-9]\d*$/.test(tea.id) || !integer(action.beforeTeaCount, 0, MAX - 1) || draft.homestead?.tea !== null || draft.homestead?.teaCount !== action.beforeTeaCount + 1) throw new Error('这场招待尚未完成，常客故事进度已保留');
      const count = draft.decor.teaset || 0;
      if (!DECO.teaset || !integer(count, 0, Number.MAX_SAFE_INTEGER - 1)) throw new Error('下午茶桌暂时无法领取，故事进度已保留');
      draft.decor.teaset = count + 1; cafe.storyComplete = true;
      return { changed: true, storyCompleted: true, item: 'teaset', message: '小满把下午茶桌送给了你，约好以后常来做客' };
    }
    default: throw new Error('未知的咖啡屋操作');
  }
}

export function cafeSpecialAction(state, action) {
  if (!record(state) || !record(action)) return { ok: false, message: '咖啡屋操作参数无效' };
  try {
    const invalid = validateCafeSpecials(state);
    if (invalid.length) throw new Error('咖啡屋存档需要修复：' + invalid[0]);
    const draft = { cafeSpecials: copy(getCafeSpecials(state)), homestead: state.homestead === undefined ? undefined : copy(state.homestead), npc: copy(state.npc || {}), decor: copy(state.decor || {}) };
    if (draft.homestead !== undefined) { const issues = validateHomesteadState({ ...state, ...draft }); if (issues.length) throw new Error('厨房存档需要修复：' + issues[0]); }
    const result = execute(draft, action);
    const issues = [...validateCafeSpecials(draft), ...validateHomesteadState({ ...state, ...draft })];
    if (issues.length) throw new Error('无法保存这次咖啡屋操作：' + issues[0]);
    if (result.changed) {
      state.cafeSpecials = draft.cafeSpecials; state.npc = draft.npc; state.decor = draft.decor;
      if (draft.homestead !== undefined) state.homestead = draft.homestead;
    }
    return { ok: true, ...result };
  } catch (error) { return { ok: false, message: error.message || '这次操作没有完成，原物品已保留' }; }
}
