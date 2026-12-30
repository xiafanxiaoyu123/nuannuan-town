import { canOfferPerk, clawAfterUpgrade } from '../shared/endless-slices.js';
import { projectStage, projectPayment } from '../shared/community-projects.js';
import { homeCollection, rememberHomeCollection } from '../shared/home-collection.js';
import * as Lore from '../shared/lore-slices.js';
// 新系统接口层：长期进度在 S.live，规则与强化在本局小游戏实例中。
// 界面只通过 live 查询和操作；保留原交接文档定义的返回结构。
// 全部奖励入真实存档；阶段奖励和签到送的都是能摆、能穿的实物。
import { S, bus, save, getStat, addCoins, checkQuest, FRIEND_AT, beauty, spend, visitLocked } from '../core/state.js';
import { SIGNIN, MODIFIERS, PERKS, SET_EFFECTS, BEAUTY_REWARDS, PROJECT, STORIES, VISIT_LINES, FESTIVALS } from './data.js';
import { createDailyService } from '../features/daily/service.js';
import { createPlanner } from '../features/daily/planner.js';
import { playsOf, tierCoins } from '../shared/daily.js';
import { SETS, CLOTH, CLOTHES, CROPS, FRUITS, DECOR } from '../data.js';
import { RESIDENTS as NPCS } from './people.js';
import { FISH, FLOWERS } from '../models/items.js';
import { outfitFx, festivalAt } from './effects.js';
import { gameDayKey, gameDayNo } from '../core/gametime.js';
import { addFertilizer, migrateMarketOrders } from '../shared/save-compat.js';

// 日期按本地日历计算，不能用 UTC 截日期；昨天也用日历减一天，兼容夏令时
const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => dateKey(new Date());
// 保留旧接口入口；服务每次从 live binding 读取 S，换档后不会继续写旧对象。
// 宝箱附赠只有种子与花肥两类，与集市订单、迎宾补给用同一发放方式
const grantDailyItem = (bonus) => {
  if (bonus?.kind === 'seed') { S.seeds[bonus.id] = (S.seeds[bonus.id] || 0) + bonus.n; bus.emit('seed', S.seed); }
  else if (bonus?.kind === 'fertilizer') addFertilizer(S, bonus.n);
};
const dailyLock = () => visitLocked() || Boolean(globalThis.__nuannuanDecorTransaction);
const planner = createPlanner({ getState: () => S, getStat, save, bus, locked: dailyLock });
const dailyService = createDailyService({ getState: () => S, getStat, save, addCoins, grantItem: grantDailyItem, planner, bus,
  isOpen: (id, state) => id !== 'bakery' || (state.live?.project?.phase || 0) >= PROJECT.phases.length });
export function initDaily() { dailyService.init(); }

const FLOWER_BOOK_LORE = {
  'rose:4': {
    clue: '在花语小筑用红玫瑰结出 4 连条纹花束，收录第 4 阶精致捧花。',
    desc: '四枝带露红玫瑰以雾面衬纸与丝带束拢的经典捧花，花瓣如红丝绒般层叠饱满。',
    story: '用雾面牛皮纸与浅粉丝带精心束拢的四枝红玫瑰。青禾在清晨剪下它们时特意多留了半寸花茎，好让收花的人插进净水瓶里还能再开上整整七天。小镇上那些不好意思当面说出口的郑重谢意，大多都藏在这束红玫瑰的香气里。',
  },
  'rose:5': {
    clue: '在花语小筑用红玫瑰结出 5 连盛放花篮或七彩花冠，收录第 5 阶皇家花篮。',
    desc: '盛满顶礼级绯红玫瑰的手工藤编提篮，提手系着熨烫平整的绸缎蝴蝶结。',
    story: '藤编提篮中盛放着如红丝绒般的层叠玫瑰，提手系着阿絮亲手熨平的缎带。在花愿镇，提着这样一篮玫瑰去赴约，意味着你把整座花园最热烈的心跳都捧到了对方眼前。',
  },
  'daisy:4': {
    clue: '在花语小筑用白雏菊结出 4 连条纹花束，收录第 4 阶清新捧花。',
    desc: '雪白花瓣围着鹅黄花心的田园雏菊捧花，散发着阳光晒过青草的干净气息。',
    story: '雪白花瓣围着鹅黄花心，像把一捧刚洗净的晨光拢在了绿色包装纸里。镇上街坊若有搬家乔迁或是小矛盾和解，最爱送上一束毫无负担的雏菊——「今天也是重新开始的好天气。」',
  },
  'daisy:5': {
    clue: '在花语小筑用白雏菊结出 5 连盛放花篮或七彩花冠，收录第 5 阶满溢花篮。',
    desc: '满满一竹篮摇头晃脑的白色小雏菊，摆在窗边便是一整片微缩的春日草坡。',
    story: '满满一竹篮摇头晃脑的白色小雏菊，连挑剔的莱拉每次路过花店都要对着它按两张快门。摆在窗台或茶桌上，哪怕外面下着滂沱大雨，屋里也像守着一片晴朗的草坡。',
  },
  'tulip:4': {
    clue: '在花语小筑用郁金香结出 4 连条纹花束，收录第 4 阶温雅捧花。',
    desc: '琥珀橙与蜜桃粉交错搭配的郁金香捧花，半拢的花苞端庄而温柔。',
    story: '琥珀橙与蜜桃粉交错搭配的郁金香捧花。半拢的花苞像一个个盛满祝福的小酒杯，是达达采购协会表彰花礼时的首选款式。',
  },
  'tulip:5': {
    clue: '在花语小筑用郁金香结出 5 连盛放花篮或七彩花冠，收录第 5 阶典雅花篮。',
    desc: '甄选挺拔郁金香错落插制的丰盛花篮，兼具油画般的古典美感与田园生机。',
    story: '只有喝足了晨露、茎秆最挺拔的郁金香才有资格入选这只花篮。高低错落的花冠在篮中舒展，既有宫廷油画般的端庄，又不失田园泥土的亲切。',
  },
  'lavender:4': {
    clue: '在花语小筑用薰衣草结出 4 连条纹花束，收录第 4 阶安神捧花。',
    desc: '细密紫穗散发出宁静草本清香的薰衣草花束，能轻轻抚平一天的疲惫。',
    story: '阿絮最钟爱的紫色花束。细密的紫穗带着微凉的草木清香，据说小满有阵子为了试新配方熬夜失眠，阿絮便悄悄在她枕边放了这样一束薰衣草，当晚就换来了一夜好梦。',
  },
  'lavender:5': {
    clue: '在花语小筑用薰衣草结出 5 连盛放花篮或七彩花冠，收录第 5 阶梦幻花篮。',
    desc: '汇集整片紫雾花田芬芳的薰衣草提篮，经久不散的幽香是时光留下的礼物。',
    story: '宛如将普罗旺斯的晚霞与海湾的夜雾一同装进了藤篮。即使过了盛花期，篮中的薰衣草依然能保持数月不褪色、不散香，是时间也舍不得带走的温柔。',
  },
};

const MARKET_ORDER_LORE = {
  mk_work: {
    poster: '周末集市筹委会 · 值日排班表',
    story: '每逢周末集市开张，甜心咖啡屋的奶泡机、花语小筑的心愿花单、星梦裁缝铺的脚踏板与悠然钓场的黄金抓钩便会同时热闹起来。去任意店铺搭把手满五场，青禾特意留了两袋沉甸甸的金穗小麦种子犒劳最勤快的帮工。',
  },
  mk_harvest: {
    poster: '果蔬联席摊位 · 鲜货征集令',
    story: '周末集市最抢手的就是刚从自家后院摘下来、还挂着晨露的鲜果与时蔬。只要在本周攒够八次收获，花农青禾就会从他的私人温室里匀出一粒珍贵的「月见花」花种相赠——那可是只在月光下盛开的浪漫。',
  },
  mk_fish: {
    poster: '河畔渔歌摊位 · 石头的备忘条',
    story: '石头在集市角落支起了一口铸铁鱼汤锅，正等着用本周新钓上来的四尾鲜鱼吊出奶白浓汤。作为回礼，他会把从溪涧上游摸回来的「青苔汀步石」分你一块，铺在院子草地上既有山野古意，又不会踩湿鞋尖。',
  },
};

const BOOK_TABS = [
  { id: 'fish', name: '鱼', reward: 500, items: FISH.map((f) => ({ id: f.id, name: f.name, kind: 'fish', hint: f.fest ? `${FESTIVALS.find((x) => x.id === f.fest).name}期间在钓场钓到` : '在悠然钓场钓到', clue: f.hint, desc: f.desc, story: f.story, price: f.price, fest: f.fest, festName: f.fest ? ((FESTIVALS.find((x) => x.id === f.fest) || {}).name || '') : '', optional: !!f.fest })) },
  { id: 'crop', name: '作物与果子', reward: 600, items: [...CROPS, ...FRUITS].map((c) => ({ id: c.id, name: c.name, kind: 'crop', hint: '在后院收获', clue: c.hint, desc: c.desc, story: c.story, tip: c.tip, sell: c.sell, tree: c.tree })) },
  { id: 'set', name: '套装', reward: 1500, items: Object.entries(SETS).map(([id, s]) => ({ id, name: s.name, kind: 'set', hint: '集齐发型、裙装、鞋', clue: s.hint, desc: s.anchor, story: s.story, note: s.note, star: s.star, effect: SET_EFFECTS[id] || s.ability || '', optional: !!s.extra, optionalNote: s.extra ? '附加收藏，不影响领取集齐奖励' : '' })) },
  { id: 'npc', name: '居民', reward: 800, items: NPCS.map((n) => ({ id: n.id, name: n.name, kind: 'npc', hint: '成为好朋友', clue: n.hint, title: n.title, job: n.job, desc: n.desc, story: n.story, like: n.like })) },
  { id: 'flower', name: '花', reward: 600, items: FLOWERS.slice(0, 4).flatMap((f) => [4, 5].map((lv) => { const key = f.id + ':' + lv, lore = FLOWER_BOOK_LORE[key] || {}; return { id: key, name: f.name + (lv === 4 ? '花束' : '花篮'), kind: 'flower', hint: lv === 4 ? '在花语小筑达成 4 连条纹花束' : '在花语小筑达成 5 连盛放花篮或七彩花冠', clue: lore.clue, desc: lore.desc, story: lore.story }; })) },
];
// 图鉴的「发现→收录→解释→陈列」状态在独立命名空间 S.live.lore。
// save-format 要求 live.book 下每个键都是 numberMap，新结构不能塞进那里；
// live 的未知键由 save-format 与 migrateSave 原样保留，旧档没有它时按默认值走。
function ensureLore() {
  const raw = S.live.lore;
  if (!raw || raw.v !== Lore.LORE_VERSION || !raw.found || !Array.isArray(raw.exhibit)) {
    S.live.lore = Lore.normalizeLore(raw);
  }
  return S.live.lore;
}
// 菜单每秒更新，奖励只看常设条目，不为红点构造家居、点评和陈列数据。
function bookRewardReady(tab) {
  if (!tab || tab.collectionOnly || !(tab.reward > 0) || S.live.book.claimed[tab.id]) return false;
  const found = S.live.book[tab.id];
  return tab.items.every(item => item.optional || !!found?.[item.id]);
}
function recordFound(kind, id, n = 1, silent = false) {
  if (visitLocked()) return false;
  const tab = BOOK_TABS.find((t) => t.id === kind), item = tab && tab.items.find((i) => i.id === id);
  if (!item || !Number.isFinite(n) || n <= 0) return false;
  const found = S.live.book[kind], first = !found[id];
  found[id] = (found[id] || 0) + n;
  // 旧档补记（silent）不编造首次日期，留给界面显示「早期收藏」
  if (first) Lore.recordLoreFound(ensureLore(), item, silent ? '' : today(), Lore.loreSourceId(item));
  save();
  if (first && !silent) bus.emit('bookFound', item.name);
  bus.emit('liveBook');
  return first;
}
function syncHomeCollection() {
  // 做客时院子属于主人，装修中的摆件还没有结账。
  if (dailyLock()) return;
  const list = homeCollection(S).items;
  const before = new Set(Object.keys(S.live.book.home || {}));
  const added = rememberHomeCollection(S, list);
  const discovered = recordHomeDiscoveries(list, before);
  if (added || discovered) save();
}
function syncBook(silent = false) {
  if (visitLocked()) return;
  for (const id of Object.keys(SETS)) {
    if (!S.live.book.set[id] && ['hair', 'dress', 'shoes'].every((cat) => CLOTHES.some((c) => c.set === id && c.cat === cat && S.owned.includes(c.id)))) recordFound('set', id, 1, silent);
  }
  for (const n of NPCS) if (!S.live.book.npc[n.id] && (S.npc[n.id]?.t || 0) >= FRIEND_AT) recordFound('npc', n.id, 1, silent);
  // 老档无法还原已经卖掉的收获，只补记仍在背包中的、能确认拥有的作物
  for (const [id, n] of Object.entries(S.crops)) if (n > 0 && !S.live.book.crop[id]) recordFound('crop', id, n, silent);
  syncHomeCollection();
}
let bookReady = false;
export function initBook() {
  syncBook(true);
  if (bookReady) return;
  bookReady = true;
  bus.on('found', recordFound);
  bus.on('collection', () => syncBook());
  bus.on('quest', () => syncBook()); // 聊天/委托改变好感后，沿原统计刷新链检查朋友
  bus.on('decorChanged', syncHomeCollection);
  bus.on('decorMode', on => { if (!on) syncHomeCollection(); });
}

// 每条图鉴条目补上「来源 / 季节 / 稀有度 / 馆长点评 / 四阶段 / 首次发现」。
// 只加字段，不动 id、name、found——其它调用方（含旧 QA）读到的仍然是原结构。
function buildBook() {
  syncBook();
  const home = homeCollection(visitLocked() ? { ...S, placed: [], floor: {} } : S);
  const lore = ensureLore();
  const decorate = (item) => {
    const key = Lore.itemKey(item);
    const first = lore.found[key] || null;
    return {
      ...item,
      key,
      stage: Lore.loreStage(item, lore),
      rarity: Lore.loreRarity(item),
      source: { id: Lore.loreSourceId(item), ...Lore.loreSource(item) },
      season: Lore.loreSeason(item),
      // 未点亮的条目不给点评，免得提前漏掉悬念
      curator: item.found ? Lore.loreCurator(item) : null,
      firstFound: first ? { day: first.day || '', src: first.src || '' } : null,
      exhibited: Array.isArray(lore.exhibit) && lore.exhibit.includes(key),
      goal: Array.isArray(lore.goals) && lore.goals.includes(key),
    };
  };
  return [
    ...BOOK_TABS.map((t) => ({
      ...t,
      items: t.items.map((i) => decorate({ ...i, found: !!S.live.book[t.id][i.id] })),
      claimed: !!S.live.book.claimed[t.id],
    })),
    { ...home, items: home.items.map((i) => decorate(i)) },
  ];
}

// 面板一次拿全：进度、专题、回声、最近收录、待读点评、目标、陈列槽。
function liveLoreState() {
  const items = live.book().flatMap((t) => t.items);
  const lore = ensureLore();
  const byKey = new Map(items.map((it) => [it.key, it]));
  return {
    progress: Lore.loreProgress(items),
    slices: Lore.sliceProgress(lore, Lore.loreSlices(items)),
    echoes: Lore.loreEchoes(items),
    recent: Lore.recentFound(lore, items),
    pending: Lore.pendingCurator(lore, items),
    goals: Lore.loreGoals(lore).map((key) => byKey.get(key)).filter(Boolean),
    exhibit: Lore.exhibitSlots(lore).map((key) => (key ? byKey.get(key) || null : null)),
    stages: Lore.LORE_STAGE_LABEL,
    rarities: Lore.LORE_RARITY_LABEL,
    sources: Lore.LORE_SOURCES,
    sourceOrder: Lore.LORE_SOURCE_ORDER,
    stageFilters: Lore.LORE_STAGE_FILTERS,
    slotCount: Lore.LORE.exhibitSlots,
    goalSlots: Lore.LORE.goalSlots,
  };
}


function recordHomeDiscoveries(list, before) {
  const lore = ensureLore();
  let touched = false;
  for (const item of list) {
    if (!item.found || lore.found[item.id]) continue;
    // 只有本次真的新记进 home 的才算「今天发现」；旧档推导出来的标早期收藏
    const fresh = !before.has(item.id) && !!S.live.book.home?.[item.id];
    lore.found[item.id] = { day: fresh ? today() : '', src: 'home' };
    touched = true;
  }
  return touched;
}

// 阶段奖励里的实物：摆设直接进仓库；地面材质靠「已领取」解锁。每个阶段只补发一次
function grantMile(i) {
  const m = BEAUTY_REWARDS[i], g = S.live.granted;
  if (!m || !m.decor || g['mile' + i]) return false;
  g['mile' + i] = 1;
  S.decor[m.decor] = (S.decor[m.decor] || 0) + 1;
  bus.emit('decorChanged');
  return true;
}
// 上个版本先发了噗灵、没给实物的老存档：进游戏时补上
export function initGrants() {
  let n = 0;
  for (const i of S.live.miles) if (grantMile(i)) n++;
  if (n) { save(); bus.emit('note', `补发了 ${n} 件阶段奖励的摆设，已放进装修仓库`); }
}
export const floorUnlocked = (f) => f.mile === undefined || S.live.miles.includes(f.mile);

function syncStory(id) {
  const s = STORIES[id];
  if (!s) return null;
  const was = S.live.story[id] || 0;
  const cur = Math.min(s.chapters.length, Math.max(was, Math.floor((S.req?.[id]?.done || 0) / 2)));
  if (cur !== was) {
    S.live.story[id] = cur;
    save();
    if (cur < s.chapters.length) bus.emit('storyProgress', { id, title: s.title, chapter: s.chapters[cur - 1] });
  }
  if (cur >= s.chapters.length && !S.live.storyClaimed[id]) {
    S.live.storyClaimed[id] = true; // 发奖前记账，打开面板或刷新都不能再次领取
    addCoins(500, 'live');
    save();
    bus.emit('storyReward', { id, title: s.title, coins: 500 });
  }
  return { ...s, reward: '500 噗灵', cur };
}
let storiesReady = false;
export function initStories() {
  for (const id of Object.keys(STORIES)) syncStory(id);
  if (storiesReady) return;
  storiesReady = true;
  bus.on('req', () => { for (const id of Object.keys(STORIES)) syncStory(id); });
}

const bakeryPayments = new WeakSet();
export const live = {
  // ——— 每日订单 ———
  daily() { return dailyService.daily(); },
  claimDaily(id) { return dailyLock() ? 0 : dailyService.claimDaily(id); },
  claimChest() { return dailyLock() ? 0 : dailyService.claimChest(); },
  dailyPlan() { dailyService.daily(); return planner.view(); },
  editDayPlan(id, action, date) {
    if (dailyLock()) return false;
    dailyService.daily();
    return planner.edit(id, action, date);
  },

  // ——— 七日签到 ———
  signin() {
    const now = new Date(), date = dateKey(now), sign = S.live.sign;
    now.setDate(now.getDate() - 1);
    const claimedToday = sign.last === date;
    const day = claimedToday ? sign.streak : sign.last === dateKey(now) ? sign.streak % 7 + 1 : 1;
    // 噗灵随难度档位上调（×1 / ×1.5 / ×2），实物奖励不变
    const plays = playsOf(S, getStat);
    const rewards = SIGNIN.map((r) => {
      if (!r.coins) return r;
      const coins = tierCoins(r.coins, plays);
      return { ...r, coins, name: r.name?.replace(/^\d+ 噗灵/, `${coins} 噗灵`) }; // 第 7 天名称里写着噗灵数
    });
    return { day, claimedToday, rewards };
  },
  claimSignin() {
    if (dailyLock()) return null;
    const s = this.signin();
    if (s.claimedToday) return null;
    const r = s.rewards[s.day - 1];
    S.live.sign = { last: today(), streak: s.day };
    if (r.item === 'seed') { S.seeds.rose = (S.seeds.rose || 0) + 2; bus.emit('seed', S.seed); }
    if (r.item === 'decor') { S.decor.sakura = (S.decor.sakura || 0) + 1; bus.emit('decorChanged'); }
    // 七日星发夹只送一次，不替玩家自动换装；以后再签满七天，这一格只发噗灵
    if (r.item === 'cloth' && !S.owned.includes('a_seven')) { S.owned.push('a_seven'); bus.emit('collection'); }
    addCoins(r.coins, 'live');
    if (r.item === 'cloth') checkQuest();
    save();
    bus.emit('liveDaily');
    return r;
  },

  // ——— 关卡特殊规则 ———
  // 这里只选择规则，各小游戏在开局固定规则后读取相应参数
  modifierFor(shopId, stage) {
    const list = MODIFIERS[shopId];
    if (!list || !stage) return null;
    if (stage % 3 === 0) return list[(stage / 3 - 1) % list.length];
    const seed = gameDayNo() + stage * 7 + shopId.length;
    return seed % 3 === 0 ? list[seed % list.length] : null;
  },

  // ——— 无尽模式强化 ———
  rollPerks(shopId, state = null) {
    const all = PERKS.filter((p) =>
      (p.shops === 'all' || p.shops.includes(shopId)) && canOfferPerk(p.id, state));
    const out = [];
    const draw = (pool) => {
      let r = Math.random() * pool.reduce((n, p) => n + (p.rare ? 0.25 : 1), 0), i = 0;
      for (; i < pool.length - 1; i++) { r -= pool[i].rare ? 0.25 : 1; if (r < 0) break; }
      const picked = pool[i];
      all.splice(all.indexOf(picked), 1);
      return picked;
    };
    // 三张里至少一张是本店专属，再放到随机位置，免得总在第一格。
    const own = all.filter((p) => p.shops !== 'all');
    if (own.length) out.push(draw(own));
    while (out.length < 3 && all.length) out.push(draw(all));
    out.push(...out.splice(0, Math.floor(Math.random() * out.length)));
    return out;
  },
  applyPerk(g, perk) {
    const p = PERKS.find((x) => x.id === perk?.id);
    if (!g || g.dead || !g.endless || g.state !== 'play' || !p || (p.shops !== 'all' && !p.shops.includes(g.id))) return false;
    if (g.perks.interest) g.addScore(g.score * 0.05); // 先结算之前选到的利息，本次首次选择不立刻生息
    g.slow = p.id === 'slow'; // 放慢只持续到下一次选择
    g.perks[p.id] = (g.perks[p.id] || 0) + 1;
    if (p.id === 'shield') g.shield = 1;
    if (p.id === 'heal') { g.lives = Math.min(g.maxLives, g.lives + 1); g.renderLives(); }
    if (p.id === 'gold') g.goldUntil = g.elapsed + 30;
    if (p.id === 'combo') g.comboGuard = 1;
    if (p.id === 'patient') for (const c of g.customers) {
      if (!c || c.state !== 'wait') continue;
      if (Number.isFinite(c.max)) c.patience = c.max;
      if (Number.isFinite(c.patMax)) c.pat = c.patMax;
      if (c.pt) c.pt.style.transform = 'scaleX(1)';
    }
    if (p.id === 'patient') for (const o of g.orders || []) if (Number.isFinite(o?.max)) o.patience = o.max;
    if (p.id === 'quickhands' && g.rogueliteMods) for (const k of ['chopSpeed', 'cookSpeed']) g.rogueliteMods[k] = +((g.rogueliteMods[k] || 1) * 1.15).toFixed(4);
    if (p.id === 'chestmap' || p.id === 'fuse') g.applyTidePerk?.(p.id);
    if (p.id === 'seedrain') {
      if (typeof g.applySeedRainPerk === 'function') g.applySeedRainPerk();
      else if (g.boosters) { g.boosterCap = (g.boosterCap || 3) + 2; g.boosters.rainbow = g.boosterCap; }
    }
    if (p.id === 'bigbar') g.barH = clawAfterUpgrade(g.barH); // 黄金巨爪：抓钩判定范围与重物牵引力上限封顶为 1
    if (p.id === 'lure') g.lure = 3;
    g.setRhythmRate?.(g.slow ? 0.8 : 1); // 裁缝不用压力驱动音符，音乐与谱面必须一起降速
    return true;
  },

  // ——— 图鉴 ———
  book() { return buildBook(); },
  bookRewardPending() { return !dailyLock() && BOOK_TABS.some(bookRewardReady); },
  // 图鉴的四步：发现→收录→解释→陈列，全部状态在 S.live.lore
  loreState() { return liveLoreState(); },
  loreRead(key) {
    if (dailyLock()) return false;
    const lore = ensureLore();
    if (!Lore.markExplained(lore, key)) return false;
    save(); bus.emit('liveBook'); return true;
  },
  loreExhibit(index, key = null) {
    if (dailyLock()) return false;
    const lore = ensureLore();
    if (!Lore.setExhibit(lore, index, key)) return false;
    save(); bus.emit('liveBook'); return true;
  },
  loreGoal(key, on = true) {
    if (dailyLock()) return false;
    const lore = ensureLore();
    const ok = on ? Lore.addGoal(lore, key) : Lore.removeGoal(lore, key);
    if (ok) { save(); bus.emit('liveBook'); }
    return ok;
  },
  // 已收集目标只提醒一次，然后自动从目标位收下
  loreGoalsReady() {
    if (dailyLock()) return [];
    const lore = ensureLore();
    if (!lore.goals?.length) return [];
    const done = Lore.takeGoalJustDone(lore, live.book().flatMap((t) => t.items));
    if (!done.length) return [];
    for (const item of done) Lore.removeGoal(lore, item.key);
    save(); bus.emit('liveBook');
    return done.map((it) => it.name);
  },
  loreSliceRead(id) {
    if (dailyLock()) return false;
    const lore = ensureLore();
    if (!Lore.markSliceRead(lore, id)) return false;
    save(); bus.emit('liveBook'); return true;
  },
  claimBook(tabId) {
    if (dailyLock()) return 0;
    const t = BOOK_TABS.find(tab => tab.id === tabId);
    if (!t) return 0;
    syncBook();
    if (!bookRewardReady(t)) return 0;
    S.live.book.claimed[tabId] = true;
    addCoins(t.reward, 'live');
    save();
    bus.emit('liveBook');
    return t.reward;
  },

  // ——— 套装效果 ———
  fx(key, outfit = S.outfit) { return outfitFx(outfit, key); },
  setEffect(outfit = S.outfit) {
    const parts = ['hair', 'dress', 'shoes'].map((k) => CLOTH[outfit[k]]).filter(Boolean);
    const cnt = {};
    for (const c of parts) if (c.set) cnt[c.set] = (cnt[c.set] || 0) + 1;
    const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    if (!best || !SET_EFFECTS[best[0]]) return null;
    return { set: best[0], name: SETS[best[0]].name, pieces: best[1], need: 3, active: best[1] >= 3, effect: SET_EFFECTS[best[0]] };
  },

  // ——— 美化度阶段奖励 ———
  milestones(beautyNow = beauty()) { return BEAUTY_REWARDS.map((m, i) => ({ ...m, reached: beautyNow >= m.need, claimed: S.live.miles.includes(i) })); },
  claimMilestone(i) {
    if (visitLocked()) return 0;
    const m = Number.isInteger(i) && BEAUTY_REWARDS[i];
    if (!m || S.live.miles.includes(i) || beauty() < m.need) return 0;
    S.live.miles.push(i);
    grantMile(i);
    addCoins(m.coins, 'live');
    save();
    bus.emit('liveMilestones');
    return m.coins;
  },

  // ——— 新店建造 ———
  project() {
    const row = S.live.project, stage = projectStage(PROJECT, row);
    if (!visitLocked() && (row?.phase !== stage.phase || row?.paid !== stage.paid)) {
      S.live.project = { phase: stage.phase, paid: stage.paid };
    }
    return { ...PROJECT, ...stage };
  },
  fund(amount, expected = null) {
    const p = this.project(), row = S.live.project;
    if (visitLocked() || globalThis.__nuannuanDecorTransaction || bakeryPayments.has(row)) return p;
    if (expected && (expected.source !== S || expected.row !== row || expected.phase !== p.phase
      || expected.paid !== p.paid || expected.coins !== S.coins || expected.amount !== amount)) return p;
    const payment = projectPayment(p, amount);
    if (!payment) return p;
    // spend 会同步通知钱包监听器，期间相同工程不能再次扣款。
    bakeryPayments.add(row);
    try {
      if (!spend(payment.value)) return p;
      row.paid = payment.paid;
      row.phase = payment.phase;
      save();
      bus.emit('liveProject');
      return this.project();
    } finally { bakeryPayments.delete(row); }
  },
  // ——— 节日 ———
  festival(md) { return festivalAt(md); },

  // ——— 居民来访 ———
  // 查询不抽签；只有真正进入后院时才传 entering，避免每帧/开面板反复抽30%概率
  visit(beautyNow = beauty(), entering = false) {
    if (visitLocked()) return null;
    const unlock = BEAUTY_REWARDS.findIndex((m) => m.unlock === 'visit');
    if (!S.live.miles.includes(unlock)) return null;
    const day = gameDayKey(); // 来访按小镇的日子算
    if (S.live.visit.day !== day) {
      if (!entering || Math.random() >= 0.3) return null;
      const top = [...NPCS].sort((a, b) => (S.npc[b.id]?.t || 0) - (S.npc[a.id]?.t || 0)).slice(0, 3);
      const npc = top[Math.floor(Math.random() * top.length)];
      S.live.visit = { day, npc: npc.id, claimed: false, beauty: Math.max(0, beautyNow) };
      save();
    }
    const v = S.live.visit, npc = NPCS.find((n) => n.id === v.npc);
    if (v.claimed || !npc) return null;
    const line = [...VISIT_LINES].reverse().find((l) => v.beauty >= l.min) || VISIT_LINES[0];
    return { npc, line: line.text, score: Math.min(5, 1 + Math.floor(v.beauty / 200)), gift: { name: '噗灵小礼物', coins: 120 } };
  },
  acceptVisit() {
    if (!this.visit()) return false;
    S.live.visit.claimed = true;
    addCoins(120, 'live');
    save();
    return true;
  },

  // ——— 居民剧情 ———
  story(npcId) { return syncStory(npcId); },

  // ——— 大喵今日迎宾礼 (H5) ———
  welcome() {
    const d = today();
    if (!S.live.welcome || S.live.welcome.date !== d) {
      const seedPool = CROPS.slice(0, 6);
      const dayHash = Number(d.replace(/-/g, '')) || 1;
      const seed = seedPool[dayHash % seedPool.length];
      S.live.welcome = { date: d, claimed: false, coins: 80, seedId: seed.id, seedName: `${seed.name}种子 ×1` };
    }
    return S.live.welcome;
  },
  claimWelcome() {
    if (dailyLock()) return null;
    const w = this.welcome();
    if (w.claimed) return null;
    w.claimed = true;
    addCoins(w.coins, 'live');
    if (w.seedId) {
      S.seeds[w.seedId] = (S.seeds[w.seedId] || 0) + 1;
      bus.emit('seed', S.seed);
    }
    addFertilizer(S);
    save();
    bus.emit('liveDaily');
    return w;
  },

  // ——— 每日闪购橱窗 (H1) ———
  spotlight() {
    const d = today();
    if (!S.live.spotlight || S.live.spotlight.date !== d || !Array.isArray(S.live.spotlight.items)) {
      const daySeed = Number(d.replace(/-/g, '')) || 20261017;
      const buyableClothes = CLOTHES.filter((c) => c.price > 0 && !c.only);
      const clothPool = buyableClothes.filter((c) => !S.owned.includes(c.id));
      const cPool = clothPool.length ? clothPool : buyableClothes;
      const cPick = cPool[daySeed % Math.max(1, cPool.length)];
      const decorPool = DECOR.filter((x) => x.price > 0 && !x.mile && !x.only);
      const dPick = decorPool[(daySeed * 3 + 7) % decorPool.length];
      const sPick = CROPS[(daySeed * 5 + 2) % CROPS.length];
      const items = [];
      if (cPick) items.push({ kind: 'cloth', id: cPick.id, name: cPick.name, orig: cPick.price, price: Math.max(40, Math.round(cPick.price * 0.78)), bought: S.owned.includes(cPick.id) });
      if (dPick) items.push({ kind: 'decor', id: dPick.id, name: dPick.name, orig: dPick.price, price: Math.max(30, Math.round(dPick.price * 0.8)), bought: false });
      if (sPick) items.push({ kind: 'seed', id: sPick.id, name: `${sPick.name}种子 ×3`, count: 3, orig: sPick.seed * 3, price: Math.max(12, Math.round(sPick.seed * 3 * 0.75)), bought: false });
      S.live.spotlight = { date: d, items };
    } else {
      for (const it of S.live.spotlight.items) {
        if (it.kind === 'cloth' && S.owned.includes(it.id)) it.bought = true;
      }
    }
    return S.live.spotlight;
  },
  buySpotlight(idx) {
    if (dailyLock()) return null;
    const sp = this.spotlight();
    const it = sp.items[idx];
    if (!it || it.bought) return null;
    if (it.kind === 'cloth' && S.owned.includes(it.id)) { it.bought = true; return null; }
    if (!spend(it.price)) return null;
    it.bought = true;
    if (it.kind === 'cloth') {
      if (!S.owned.includes(it.id)) S.owned.push(it.id);
      bus.emit('collection');
      checkQuest();
    } else if (it.kind === 'decor') {
      S.decor[it.id] = (S.decor[it.id] || 0) + 1;
      bus.emit('decorChanged');
    } else if (it.kind === 'seed') {
      S.seeds[it.id] = (S.seeds[it.id] || 0) + (it.count || 3);
      bus.emit('seed', S.seed);
    }
    save();
    bus.emit('liveDaily');
    return it;
  },

  // ——— 周末小镇集市周常单 (H4) ———
  market() {
    dailyService.daily();
    const weekKey = S.live.market.week;
    // 同一会话里恢复/替换旧数据后也沿用幂等迁移，不必等重启才修正别名。
    const compatible = migrateMarketOrders(S);
    if (compatible !== S) S.live.market = compatible.live.market;
    const plays = playsOf(S, getStat);
    const orders = S.live.market.orders.map((o) => {
      const cur = (o.carriedProgress || 0) + Math.max(0, getStat(o.stat) - (o.base || 0));
      const lore = MARKET_ORDER_LORE[o.id] || {};
      return { ...lore, ...o, coins: tierCoins(o.coins, plays), cur, done: cur >= o.need }; // 噗灵按领取时的档位上调
    });
    return { week: weekKey, orders };
  },
  claimMarket(id) {
    if (dailyLock()) return null;
    const m = this.market();
    const idx = S.live.market.orders.findIndex((o) => o.id === id);
    const view = m.orders[idx];
    if (!view || !view.done || view.claimed) return null;
    S.live.market.orders[idx].claimed = true;
    addCoins(view.coins, 'live');
    if (view.seed) {
      S.seeds[view.seed] = (S.seeds[view.seed] || 0) + (view.seedCount || 1);
      bus.emit('seed', S.seed);
    }
    if (view.decor) {
      S.decor[view.decor] = (S.decor[view.decor] || 0) + 1;
      bus.emit('decorChanged');
    }
    save();
    bus.emit('liveDaily');
    return view;
  },
};
