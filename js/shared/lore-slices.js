// 小镇图鉴 · 发现 → 收录 → 解释 → 陈列 的规则层
//
// 只做纯逻辑：不读 DOM、不碰 S、不写存档、不触发奖励。浏览器与 Node QA 同时加载。
// 条目数据由 js/live/api.js 传进来（BOOK_TABS / 家园收藏），这里只负责：
//   来源分组、季节、稀有度、馆长点评、四阶段、陈列槽、收集目标、专题、进度、回声。
//
// 存档契约：全部落在 S.live.lore（新命名空间）。
//   js/core/save-format.js 对 live.book 的每个键都要求 numberMap，新结构不能塞进那里；
//   live 的未知键由 save-format 与 migrateSave 原样保留，所以 lora 用独立命名空间，
//   旧档没有这个键时一切按默认值走，不改任何既有字段。
import { catalogText, catalogTerms, matchesCatalog } from './catalog-search.js';

export const LORE_VERSION = 1;
export const LORE = Object.freeze({
  version: LORE_VERSION,
  exhibitSlots: 3,     // 图鉴顶部陈列位
  goalSlots: 3,        // 私人收集目标上限
  sliceMin: 3,         // 一个专题至少串几件
  inboxMax: 8,         // 待读馆长点评的排队上限
  recentMax: 6,        // "最近收录"最多显示几条
});

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const safeText = (v, max) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : '');

// 来源分组：每一项都能落到镇上真实存在的入口，不虚构尚未实现的导航。
//   panel 是打开方式的标识，js/live/panels.js 负责翻译成 bus 事件（openShop:fish / openCloset / …）。
const SOURCES = Object.freeze({
  fishing: { label: '悠然钓场', panel: 'openShop:fish', hint: '在小镇西侧的水岸进入钓场' },
  festival: { label: '节日限定', panel: 'openShop:fish', hint: '只在对应节日期间出现在钓场' },
  farm: { label: '晴风农庄', panel: 'openYard', hint: '回到小镇后院，播种、浇水、等它长熟' },
  shop: { label: '搭配小屋', panel: 'openBoutique', hint: '收齐同一套的发型、衣裙和鞋袜' },
  resident: { label: '居民往来', panel: 'openReq', hint: '在小镇里多聊聊，把好感养到 8 点' },
  flower: { label: '花语小筑', panel: 'openShop:flower', hint: '在花盘达成同色 4 连条纹花束或 5 连花篮花冠' },
  home: { label: '家园摆设', panel: 'openHome', hint: '获得家具、铺设地面或领取相应奖励' },
});
export const LORE_SOURCES = SOURCES;
export const LORE_SOURCE_ORDER = Object.freeze(['fishing', 'festival', 'farm', 'shop', 'resident', 'flower', 'home']);

// 与 people.js 中的居民对应。
const CURATOR = Object.freeze({
  fishing: { who: '石头', id: 'shi', role: '钓鱼佬' },
  festival: { who: '石头', id: 'shi', role: '钓鱼佬' },
  farm: { who: '青禾', id: 'he', role: '花农' },
  flower: { who: '青禾', id: 'he', role: '花农' },
  shop: { who: '阿絮', id: 'xu', role: '裁缝铺常客' },
  resident: { who: '小桃', id: 'nuo', role: '暖暖的小粉丝' },
  home: { who: '七弦', id: 'qi', role: '云游诗人' },
});

export const LORE_STAGES = Object.freeze(['unknown', 'found', 'explained', 'exhibited']);
export const LORE_STAGE_LABEL = Object.freeze({
  unknown: '未点亮', found: '已获得', explained: '已读故事', exhibited: '陈列中',
});
export const LORE_RARITY_LABEL = Object.freeze({ common: '常见', rare: '稀有', legend: '传说' });

// ——— 存档 ——
export function defaultLore() {
  return { v: LORE_VERSION, found: {}, told: {}, exhibit: [], goals: [], goalDone: {}, slices: {}, inbox: [] };
}

// 只保留认得的部分：旧档没有 live.lore 时得到全默认；被改坏的字段单独丢弃，不牵连其它字段与条目。
export function normalizeLore(raw) {
  const out = defaultLore();
  if (!plain(raw)) return out;
  if (plain(raw.found)) {
    for (const [key, value] of Object.entries(raw.found)) {
      if (!validKey(key) || !plain(value)) continue;
      const day = safeText(value.day, 10), src = safeText(value.src, 24);
      if (!day && !src) continue;
      out.found[key] = { day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '', src };
    }
  }
  for (const key of ['told', 'goalDone', 'slices']) {
    if (!plain(raw[key])) continue;
    for (const [id, value] of Object.entries(raw[key])) {
      // told / goalDone 是条目键（kind:id），slices 是专题 id（没有冒号），两者校验口径不同
      if (key !== 'slices' && !validKey(id)) continue;
      if (!safeText(id, 64)) continue;
      if (value === 1 || value === true) out[key][id] = 1;
    }
  }
  if (Array.isArray(raw.exhibit)) {
    out.exhibit = raw.exhibit.slice(0, LORE.exhibitSlots).map((key) => (validKey(key) ? key : null));
  }
  if (Array.isArray(raw.goals)) {
    out.goals = [...new Set(raw.goals.filter(validKey))].slice(0, LORE.goalSlots);
  }
  if (Array.isArray(raw.inbox)) {
    out.inbox = [...new Set(raw.inbox.filter(validKey))].slice(0, LORE.inboxMax);
  }
  return out;
}

const validKey = (key) => typeof key === 'string' && key.length >= 3 && key.length <= 64 && key.includes(':');
export const loreKey = (kind, id) => `${kind}:${id}`;
// 统一取键：家园收藏（home-collection.js）的 id 本身已经是 'decor:xxx' / 'floor:xxx'，
// 其余页是普通 id，需要拼上 kind。所有对外函数都走这里，避免出现 'decor:decor:xxx'。
export function itemKey(item) {
  if (safeText(item?.key, 64)) return item.key;
  if ((item?.kind === 'decor' || item?.kind === 'floor') && safeText(item?.id, 64)) return item.id;
  return item?.kind && item?.id ? loreKey(item.kind, item.id) : '';
}
export function parseLoreKey(key) {
  if (!validKey(key)) return null;
  const at = key.indexOf(':');
  return { kind: key.slice(0, at), id: key.slice(at + 1) };
}

// ——— 来源 / 季节 / 稀有度 ———
// item 是 api.js 组装好的图鉴条目：{ id, kind, name, hint, found, optional, fest, festName, star, price, sell, lv, mile, dyeReward, beauty }
export function loreSource(item) {
  const kind = item?.kind || '';
  if (kind === 'fish') return SOURCES[item.fest ? 'festival' : 'fishing'];
  if (kind === 'crop') return SOURCES.farm;
  if (kind === 'set') return SOURCES.shop;
  if (kind === 'npc') return SOURCES.resident;
  if (kind === 'flower') return SOURCES.flower;
  if (kind === 'decor' || kind === 'floor') return SOURCES.home;
  return SOURCES.home;
}
export function loreSourceId(item) {
  const kind = item?.kind || '';
  if (kind === 'fish') return item.fest ? 'festival' : 'fishing';
  if (kind === 'crop') return 'farm';
  if (kind === 'set') return 'shop';
  if (kind === 'npc') return 'resident';
  if (kind === 'flower') return 'flower';
  return 'home';
}
// 只有真有季节依据的条目才标季节：节日鱼按节日；其余标常驻，不硬凑四季。
export function loreSeason(item) {
  if (item?.kind === 'fish' && item.fest) return { id: 'festival', label: item.festName || '节日', fest: item.fest };
  return { id: 'all', label: '常驻', fest: '' };
}
export function loreRarity(item) {
  const kind = item?.kind || '';
  if (kind === 'set' && (item.star || 3) >= 4) return 'legend';
  if (kind === 'fish' && item.fest) return 'legend';
  if ((kind === 'decor' || kind === 'floor') && (item.mile !== undefined || item.dyeReward)) return 'legend';
  if (kind === 'flower' && /:5$/.test(item.id || '')) return 'rare';
  if (kind === 'fish' && (item.price || 0) >= 200) return 'rare';
  if (kind === 'crop' && (item.sell || 0) >= 90) return 'rare';
  if (kind === 'set' && (item.star || 3) >= 3) return 'rare';
  if (kind === 'npc') return 'rare';
  return 'common';
}

// 居民对不同发现留下的短评，刻意保留手记口吻。价钱、日期和实际进度由面板单独列出。
const FISH_NOTES = {
  silver: '第一尾常常小得能从指缝里溜走。别嫌它小，认准它转弯时那点白光，下一竿就有把握了。',
  whisker: '看着慢，胡子却很灵。第一次跟小满出海，她说这对胡子一动，就像有谁在给海面挠痒。',
  blue: '鱼背蓝得跟晴天一样。钩子落下还要一会儿，往它游去的方向多留一点位置就好。',
  puffer: '它一鼓肚子，船上几个孩子也跟着鼓起腮帮子。等它缓过来再下钩，连我都忍不住笑了。',
  koi: '我认得尾巴上那块小红斑。每次从船底游过去，都像有人在水面上轻轻点了个朱砂印。',
  stripe: '它会突然加速。等它刚冲过一段再下钩，比紧追着尾巴跑省事得多。',
  lantern: '深水里那点光，一晃就能照出小半个浪尖。我总想着，鱼群回家会不会也跟着它走。',
  gold: '头一次见到它，我把那点金光当成了沉下去的硬币。直到金光掉了个头，朝海沟游去。',
  moon: '看它展开两翼，一整片海水都像慢了下来。给回收的绳子留足时间，别让铃声抢了先。',
};
const RESIDENT_NOTES = {
  man: '她总把烤得最匀的那只面包留给最后来的客人。下回打烊前路过，记得跟她道声辛苦。',
  he: '他走路时老低头看路边的小芽。要是手里有一把新采的花，他能和你聊到浇完最后一垄地。',
  xu: '她随身带的针线包里，连线头也分得清清楚楚。你的新衣要是换了颗扣子，她准能一眼看出来。',
  shi: '他讲起海沟里那条大鱼，两只胳膊就张得越来越开。我在旁边偷偷比过，比昨天又长了一点。',
  nuo: '这张轮到我自己写啦。最想把你停下脚步听我讲故事的那一天，也画进这本小册子里。',
  qi: '他念诗总会在最后一句停一停。后来我才知道，那一点空白是留给树叶和海风的。',
};
function decorComment(item) {
  if (item.kind === 'floor') return '同样一把椅子，铺在木纹上像是等人吃饭，挪到小径上又像在等人回家。脚下这一格，值得慢慢选。';
  if (item.mile !== undefined || item.hint?.includes('阶段奖励')) return '家园一点点变漂亮的时候，这件礼物也来了。往后再看见它，还能想起院子最早的样子。';
  if (item.dyeReward || item.hint?.includes('染坊')) return '从染坊带回来的颜色最怕孤单。给它配一件同色的小摆设，远远看去就像一句有了下句的诗。';
  if (/[椅凳床榻沙发]/.test(item.name)) return '把它安在能看见窗外的地方吧。闲下来的时候，连一只停在窗台上的小鸟也值得看很久。';
  if (/灯|烛|光/.test(item.name)) return '夜色落下来才看得清它的脾气。别把光都挤在一处，在门边留一盏，也给回家的人留个方向。';
  if (/花|树|草|藤|竹|叶/.test(item.name)) return '给枝叶留一点呼吸的位置，路过时就能看见它的轮廓。我喜欢把这样的绿意放在小径转弯的地方。';
  if (/桌|柜|架|台/.test(item.name)) return '摆正以后别急着把四周填满，给常用的小物留一角，日子过起来会顺手许多。';
  return '我把它最初的样子记在了这里。就算以后挪动位置，或暂时收到仓库里，这一页也会替你留着。';
}

export function loreCurator(item) {
  const who = CURATOR[loreSourceId(item)] || CURATOR.home;
  const name = item?.found === false ? '' : item?.name || '';
  const say = text => ({ who: who.who, role: who.role, line: (name ? `「${name}」` : '') + text });
  switch (item?.kind) {
    case 'fish':
      if (item.fest) return say(`趁着${item.festName || '节日'}出海，连水下也有了过节的颜色。收竿前我总会再往深处看一眼。`);
      return say(FISH_NOTES[item.id] || '我在悠然钓场等了它好久。看清水层和游动的方向，慢一点出钩，往往更有收获。');
    case 'crop':
      return item.tree
        ? say(`这棵${item.tree}结果后还能再长出新的一茬。上回我在枝头系了一根细绳，方便记住最先挂果的那一枝。`)
        : say('我总会从收成里挑出最好看的一份，放在窗边画进种植簿。等到下回播种，就能认出它发芽时的样子了。');
    case 'set':
      return say('发型、衣裙和鞋袜都收齐了，我才给它缝上这枚书签。想换个心情，也可以挑一件出来和别的衣服搭。');
    case 'npc':
      return say(RESIDENT_NOTES[item.id] || '从点头招呼到愿意分享自己的小秘密，需要好几次相遇。记得闲下来的时候再去聊聊。');
    case 'flower':
      return say(/:5$/.test(item.id) ? '五朵花碰在一起的那一刻，我连彩带都忘了剪。留下一朵同色的花，下一次或许还能排出漂亮的一行。'
        : '凑出四朵花，要先替最后一朵留好位置。我把这束花的配色画了下来，想等春天再包一回。');
    default:
      return say(decorComment(item || {}));
  }
}

// ——— 四阶段：未点亮 → 已获得 → 已读故事 → 陈列中 ———
export function loreStage(item, lore) {
  if (!item || !item.found) return 'unknown';
  const key = itemKey(item);
  const state = lore && typeof lore === 'object' ? lore : defaultLore();
  if (Array.isArray(state.exhibit) && state.exhibit.includes(key)) return 'exhibited';
  if (state.told && state.told[key]) return 'explained';
  return 'found';
}
export function loreStageDone(item, lore, stage) {
  const order = LORE_STAGES.indexOf(loreStage(item, lore));
  return order >= LORE_STAGES.indexOf(stage);
}

// ——— 收录 / 解释 / 陈列 ———
export function recordLoreFound(lore, item, day, srcId) {
  const key = itemKey(item);
  if (!lore.found[key]) lore.found[key] = { day: /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day : '', src: srcId || loreSourceId(item) };
  if (!lore.inbox.includes(key)) lore.inbox = [...lore.inbox, key].slice(-LORE.inboxMax);
  return key;
}
export function markExplained(lore, key) {
  if (!validKey(key)) return false;
  const was = !!lore.told[key];
  lore.told[key] = 1;
  lore.inbox = (lore.inbox || []).filter((k) => k !== key);
  return !was;
}
export function exhibitSlots(lore) {
  const slots = Array.isArray(lore?.exhibit) ? lore.exhibit.slice(0, LORE.exhibitSlots) : [];
  while (slots.length < LORE.exhibitSlots) slots.push(null);
  return slots;
}
export function setExhibit(lore, index, key) {
  if (!Number.isInteger(index) || index < 0 || index >= LORE.exhibitSlots) return false;
  if (key !== null && !validKey(key)) return false;
  const slots = exhibitSlots(lore);
  const at = key === null ? -1 : slots.indexOf(key);
  if (at >= 0) slots[at] = null;          // 同一件不重复陈列
  slots[index] = key;
  lore.exhibit = slots;
  return true;
}
export function clearExhibit(lore, index) { return setExhibit(lore, index, null); }
export function exhibitedKeys(lore) { return exhibitSlots(lore).filter(Boolean); }

// ——— 收集目标 ———
export function loreGoals(lore) { return Array.isArray(lore?.goals) ? lore.goals.filter(validKey).slice(0, LORE.goalSlots) : []; }
export function addGoal(lore, key) {
  if (!validKey(key)) return false;
  const goals = loreGoals(lore);
  if (goals.length >= LORE.goalSlots || goals.includes(key)) return false;
  lore.goals = [...goals, key];
  return true;
}
export function removeGoal(lore, key) {
  const goals = loreGoals(lore);
  if (!goals.includes(key)) return false;
  lore.goals = goals.filter((k) => k !== key);
  delete lore.goalDone[key];
  return true;
}
// 完成提醒只提醒一次：返回刚刚完成的目标键，调用方负责 toast。
export function takeGoalJustDone(lore, items) {
  const byKey = new Map((items || []).map((it) => [itemKey(it), it]));
  const done = [];
  for (const key of loreGoals(lore)) {
    const item = byKey.get(key);
    if (!item || !item.found || lore.goalDone[key]) continue;
    lore.goalDone[key] = 1;
    done.push(item);
  }
  return done;
}

// ——— 专题：把已有条目串成可以逛完的小主题 ———
// 每个专题都从当前真实条目里取，数据没有的不会凭空出现。
export function loreSlices(items) {
  const of = (kind) => (items || []).filter((it) => it.kind === kind && !it.optional);
  const cheapest = [...of('fish')].sort((a, b) => (a.price || 0) - (b.price || 0)).slice(0, 4);
  const dearest = [...of('fish')].sort((a, b) => (b.price || 0) - (a.price || 0)).slice(0, 3);
  const trees = of('crop').filter((it) => it.tree).slice(0, 5);
  const soil = of('crop').filter((it) => !it.tree).slice(0, 4);
  const petals = of('flower').slice(0, 4);
  const friends = of('npc').slice(0, 4);
  const corners = [...of('decor')].sort((a, b) => (b.beauty || 0) - (a.beauty || 0)).slice(0, 4);
  const byKey = new Map((items || []).map(it => [itemKey(it), it]));
  const gather = (...keys) => keys.map(key => byKey.get(key)).filter(Boolean);
  const list = [
    {
      id: 'first-cast', name: '第一竿的水色', items: cheapest,
      line: '石头给鱼护缝了四个口袋。第一天，里面只有一只湿袜子。如今每个口袋都装过鱼了，他还留着那只袜子，专门擦你放在岸边的眼镜。',
    },
    {
      id: 'deep-water', name: '深水的价钱', items: dearest,
      line: '收鱼的人报了个好价钱，石头却想起下潜时那几盏忽明忽暗的灯。他拆下旧鱼篓上的铜丝，弯成三条小鱼，挂在窗前。海风一吹，整面墙都在游。',
    },
    {
      id: 'orchard', name: '果树的一年', items: trees,
      line: '青禾在树下摆了把旧椅子。果子还小，树影也小，刚够遮住椅背。后来果实摘了一篮又一篮，你才发现，椅子旁边还能放一把。',
    },
    {
      id: 'soil', name: '地里的五十厘米', items: soil,
      line: '从萝卜到南瓜，青禾用一根细绳丈量过这块地。那天风大，绳子勾住一朵郁金香。等你们把结解开，指尖都沾上了草莓的甜味。',
    },
    {
      id: 'petal', name: '连消绽放的花礼', items: petals,
      line: '花店打烊前，最后两束玫瑰和雏菊挤在同一只水桶里。阿絮给它们各系了一小截丝带。第二天清早，一束在她的窗台上，另一束在你门口。',
    },
    {
      id: 'faces', name: '镇上的脸', items: friends,
      line: '小满认得你敲门的节奏，青禾从脚步声就知道你来了。阿絮偏要隔着门问一句「谁呀」。你学石头的粗嗓子回答，门里门外一起笑出了声。',
    },
    {
      id: 'corner', name: '院里的四个角落', items: corners,
      line: '喷头转过来，白栅栏上亮起一串水珠。你蹲下看了好久。每一颗小水珠里，都有一片倒过来的菜田、两棵果树，还有蹲在院子里的你。',
    },
    {
      id: 'morning', name: '长椅上的面包屑', items: gather('npc:man', 'crop:wheat', 'decor:bench', 'set:sun'),
      line: '小满抱着刚烤好的面包坐到长椅那头，先掰下一半给你。等太阳晒暖裙摆，小鸟已经排好队，一只一只来啄你们膝上的面包屑。',
    },
    {
      id: 'postcard', name: '收件人是明天', items: gather('npc:nuo', 'npc:qi', 'decor:mailbox', 'set:reunion'),
      line: '七弦画了一张明信片，画上是你初到小镇那天的衣裳。小桃替你写好地址，把日期空着。你站在邮箱前想了想，写下「下一次想家的时候」。',
    },
    {
      id: 'garden', name: '开往窗边的花', items: gather('flower:tulip:4', 'flower:lavender:5', 'decor:tulips', 'crop:tulip'),
      line: '第一朵郁金香开在田里，第二朵挨着窗台，第三朵跟着花束上了楼。你给它们画了一张小地图，紫色的薰衣草正好做沿途的路标。',
    },
    {
      id: 'dressing', name: '出门前的五分钟', items: gather('set:reunion', 'set:far', 'set:bubble', 'npc:xu'),
      line: '阿絮把三条裙子都挂在门背后，说五分钟准能选好。等镇上的钟又响了一回，你们终于穿好鞋。她从兜里摸出一颗珠子，原来连纽扣都挑了半天。',
    },
  ];
  return list
    .filter(slice => slice.items.length >= LORE.sliceMin)
    .map(({ id, name, line, items }) => ({
      id, name, line,
      keys: items.map(itemKey),
      collected: items.filter(it => it.found).map(itemKey),
      names: items.map(it => it.name),
    }));
}
export function sliceProgress(lore, slices) {
  return (slices || []).map((slice) => {
    const total = slice.keys.length;
    // 旧档可能已经收录，但还没有独立的初次发现记录。
    const got = slice.keys.filter(key => slice.collected?.includes(key) || lore?.told?.[key] || lore?.found?.[key]).length;
    return { ...slice, total, got, complete: total > 0 && got >= total, read: !!lore?.slices?.[slice.id] };
  });
}
export function markSliceRead(lore, sliceId) {
  if (!safeText(sliceId, 32)) return false;
  const was = !!lore.slices[sliceId];
  lore.slices[sliceId] = 1;
  return !was;
}

// ——— 进度与下一步 ———
export function loreProgress(items) {
  const list = items || [];
  const total = list.length;
  const found = list.filter((it) => it.found).length;
  const bySource = LORE_SOURCE_ORDER.map((id) => {
    const group = list.filter((it) => loreSourceId(it) === id);
    const got = group.filter((it) => it.found).length;
    const next = group.find((it) => !it.found && !it.optional) || null;
    return { id, label: SOURCES[id].label, total: group.length, found: got, complete: group.length > 0 && got >= group.length, next };
  }).filter((row) => row.total > 0);
  const missing = list.filter((it) => !it.found && !it.optional);
  const routes = bySource.map(row => row.next).filter(Boolean);
  return {
    total, found,
    percent: total ? Math.round((found / total) * 100) : 0,
    missing: missing.length,
    bySource,
    nextUp: [...new Set([...routes, ...missing.slice(0, 3)])].slice(0, 3),
  };
}

// ——— 筛选：来源 / 季节 / 阶段 ———
export const LORE_STAGE_FILTERS = Object.freeze([
  { id: 'all', label: '全部' },
  { id: 'found', label: '已点亮' },
  { id: 'unk', label: '未点亮' },
  { id: 'unread', label: '新故事' },
  { id: 'goal', label: '收集目标' },
  { id: 'explained', label: '读过故事' },
  { id: 'exhibited', label: '陈列中' },
]);
// item 由 api.js 组装时已经带 stage；lore 只在没预计算时兜底，面板可以只传条目。
export function matchLoreFilter(item, lore, filter) {
  if (!filter || filter.id === 'all') return true;
  if (filter.id === 'found') return !!item.found;
  if (filter.id === 'unk') return !item.found;
  const stage = item?.stage || (item?.found ? loreStage(item, lore) : 'unknown');
  if (filter.id === 'unread') return stage === 'found';
  if (filter.id === 'goal') return !!item?.goal;
  if (filter.id === 'explained') return stage === 'explained' || stage === 'exhibited';
  if (filter.id === 'exhibited') return stage === 'exhibited';
  // 来源与季节是「分类」而不是「进度」：未点亮的条目也要留在该来源里，
  // 否则筛完只剩已拿到的，看不出这一类还差什么。
  if (filter.source) return loreSourceId(item) === filter.source;
  if (filter.season) return loreSeason(item).id === filter.season;
  return true;
}
export function normalizeFilter(filter) {
  if (!plain(filter)) return { id: 'all' };
  if (filter.source && SOURCES[filter.source]) return { id: 'source', source: filter.source };
  if (filter.id === 'festival') return { id: 'season', season: 'festival' };
  if (filter.id === 'all') return { id: 'all' };
  if (LORE_STAGE_FILTERS.some((f) => f.id === filter.id)) return { id: filter.id };
  return { id: 'all' };
}
// 搜索：名称、来源、线索、居民名与简介都能命中；空串不过滤。
export function matchLoreSearch(item, query, guide = null) {
  const words = Array.isArray(query) ? query : catalogTerms(query);
  if (!words.length) return true;
  const src = loreSource(item);
  const parts = [item.name, item.kind, item.hint, item.clue, item.desc, src.label, ...(Array.isArray(item.story) ? item.story : item.story ? [item.story] : [])];
  if (item.kind === 'npc') parts.push(item.title, item.job);
  if (guide) parts.push(guide.short, guide.lead, guide.note);
  if (guide?.fishing) {
    const { quality, rare } = guide.fishing;
    parts.push('鱼获品质', quality);
    if (rare) parts.push('异色 星夜奇珍 异变', rare.name, rare.dyeName);
  }
  return matchesCatalog(catalogText(parts.join(' ')), words);
}

// ——— 跨系统回声：图鉴收录对别的玩法意味着什么 ———
// 口径只用真实条目统计：料理看鱼与作物/果子，装修看家具与地面，委托看居民。
// 数值不是新经济，只是把"已经拥有的东西能做什么"说清楚。
export function loreEchoes(items) {
  const list = items || [];
  const got = (kind) => list.filter((it) => it.kind === kind && it.found);
  const sea = got('fish').length;
  const soil = got('crop').length;
  const dress = got('decor').length;
  const floor = got('floor').length;
  const residents = got('npc').length;
  const clothes = got('set').length;
  const cooking = sea + soil, furniture = dress + floor;
  return [
    { id: 'cooking', label: '钓场与农庄', value: cooking, unit: '种', detail: `共收录 ${cooking} 种，其中水产 ${sea} 种、作物与果实 ${soil} 种。` },
    { id: 'decor', label: '家园装修', value: furniture, unit: '种', detail: `共收录 ${furniture} 种，其中家具 ${dress} 件、地面 ${floor} 种。移出仓库后依旧保留记录。` },
    { id: 'orders', label: '小镇朋友', value: residents, unit: '位', detail: `已经和 ${residents} 位居民成为好朋友，点开条目可以重温各自的故事。` },
    { id: 'wardrobe', label: '衣橱搭配', value: clothes, unit: '套', detail: `已收齐 ${clothes} 套发型、衣裙和鞋袜，可以在衣橱中穿整套。` },
  ].filter((row) => row.value > 0);
}

// ——— 最近收录 / 待读点评 ———
export function recentFound(lore, items, count = LORE.recentMax) {
  const byKey = new Map((items || []).map((it) => [itemKey(it), it]));
  return Object.entries(lore?.found || {})
    .reverse()
    .map(([key, value]) => ({ key, ...value, item: byKey.get(key) }))
    .filter((row) => row.item)
    .sort((a, b) => String(b.day || '').localeCompare(String(a.day || '')))
    .slice(0, count);
}
export function pendingCurator(lore, items) {
  const byKey = new Map((items || []).map((it) => [itemKey(it), it]));
  return (lore?.inbox || []).map((key) => byKey.get(key)).filter(Boolean);
}

// ——— 给别的玩法调用的一根针 ———
// 别的系统想知道"这位玩家在图鉴里到底收了多少"，只读这里，不自己翻 live.book。
export function loreEchoBonus(items, kind) {
  const list = items || [];
  if (kind === 'cooking') return list.filter((it) => (it.kind === 'fish' || it.kind === 'crop') && it.found).length;
  if (kind === 'decor') return list.filter((it) => (it.kind === 'decor' || it.kind === 'floor') && it.found).length;
  if (kind === 'orders') return list.filter((it) => it.kind === 'npc' && it.found).length;
  if (kind === 'wardrobe') return list.filter((it) => it.kind === 'set' && it.found).length;
  return 0;
}
