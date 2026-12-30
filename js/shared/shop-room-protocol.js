// 商店两台设备联机：房主在自己设备上玩主线（花店找材料 / 面包房烤面包），搭档在自己设备上 3D 打包或裱花。
// 钓场：房主钓鱼，搭档在自己设备的 3D 船甲板上处理上钩的鱼。
// 房主是本局的权威：订单、计分都在房主设备上算；服务器只做两人房间与小消息中转，
// 并按本文件的规则截断与校验字段。服务端与浏览器共用这一份校验，丢弃未知字段。
export const SHOP_ROOM_PROTOCOL = 1;
import { FISH } from './fish-catalog.js';
export const SHOP_ROOM_SHOPS = Object.freeze(['flower', 'bakery', 'fish', 'bistro']);
export const PACK_FLOWERS = Object.freeze(['rose', 'daisy', 'tulip', 'sunflower', 'lavender', 'bluebell']);
export const PACK_USES = Object.freeze(['birthday', 'visit', 'confess']);
export const PACK_WRAPS = Object.freeze(['paper', 'box']);
export const BAKE_BREADS = Object.freeze(['bun', 'croissant', 'toast', 'baguette', 'roll']);
export const BAKE_FLAVORS = Object.freeze(['berry', 'lemon', 'matcha']);
export const BAKE_BAGS = Object.freeze(['kraft', 'gift']);
export const DECK_FISH = Object.freeze(FISH.map((f) => f.id));
export const DECK_HOLDS = Object.freeze(['live', 'ice']);
// 活水舱养的是要活着送去展示/放生的名贵鱼，其余进冰鲜舱
export const LIVE_FISH = Object.freeze(['koi', 'gold', 'moon', 'f_sakura', 'f_snow']);
// 各店搭档端五步。花店：理花 / 修剪 / 包纸 / 系丝带 / 贴卡；面包房：抹糖霜 / 挤花线 / 割刀口 / 装袋 / 封口贴
export const SHOP_STEPS = Object.freeze({
  flower: Object.freeze(['arrange', 'trim', 'wrap', 'tie', 'card']),
  bakery: Object.freeze(['glaze', 'pipe', 'cut', 'bag', 'seal']),
  fish: Object.freeze(['net', 'unhook', 'measure', 'hold', 'log']),
  bistro: Object.freeze(['catch', 'chop', 'wash', 'plate', 'serve']),
});
export const PACK_STEPS = SHOP_STEPS.flower;
export const PACK_MAX_JOBS = 3;
export const PACK_MAX_RESULTS = 16;

const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const jobId = (v) => typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v);
const shortName = (v) => typeof v === 'string' && v.length <= 12;

// 一份待处理的活：花店是一束花礼（花材 + 用途），面包房是一份出炉面包（面包种类 + 客人想要的糖霜口味）
export function cleanPackJob(j, shop = 'flower') {
  if (!obj(j) || !jobId(j.id)) return null;
  const who = shortName(j.who) ? j.who : '';
  if (shop === 'bistro') {
    if (typeof j.recipe !== 'string' || !/^[a-z0-9_]{1,24}$/.test(j.recipe)) return null;
    return { id: j.id, recipe: j.recipe, vip: j.vip === true, who };
  }
  if (shop === 'fish') {
    if (!DECK_FISH.includes(j.fish) || !num(j.len, 1, 200)) return null;
    return { id: j.id, fish: j.fish, king: j.king === true, len: Math.round(j.len * 10) / 10, who };
  }
  if (shop === 'bakery') {
    if (!BAKE_BREADS.includes(j.bread) || !(j.want === null || j.want === undefined || BAKE_FLAVORS.includes(j.want))) return null;
    return { id: j.id, bread: j.bread, want: j.want || null, vip: j.vip === true, who };
  }
  if (!Array.isArray(j.items) || j.items.length < 1 || j.items.length > 3 || !PACK_USES.includes(j.use)) return null;
  const items = [];
  for (const it of j.items) {
    if (!obj(it)) return null;
    if (it.t === 'ribbon' ? !int(it.lv, 1, 3) : !(PACK_FLOWERS.includes(it.t) && int(it.lv, 1, 5))) return null;
    items.push({ t: it.t, lv: it.lv });
  }
  if (!items.some((it) => it.t !== 'ribbon')) return null;
  return { id: j.id, items, use: j.use, who };
}

// 搭档端上报的一份结果：五步完成度 + 本店的选择（花店：包装纸、祝福卡；面包房：糖霜口味、袋子）
export function cleanPackResult(r, shop = 'flower') {
  if (!obj(r) || !jobId(r.id) || !obj(r.steps)) return null;
  const steps = {};
  for (const k of SHOP_STEPS[shop] || PACK_STEPS) { if (!num(r.steps[k], 0, 1)) return null; steps[k] = Math.round(r.steps[k] * 100) / 100; }
  if (shop === 'bistro') {
    if (typeof r.dish !== 'string' || !/^[a-z0-9_]{1,24}$/.test(r.dish)) return null;
    return { id: r.id, dish: r.dish, candy: r.candy === true, steps };
  }
  if (shop === 'fish') {
    if (!DECK_HOLDS.includes(r.hold) || !DECK_FISH.includes(r.name)) return null;
    return { id: r.id, hold: r.hold, name: r.name, steps };
  }
  if (shop === 'bakery') {
    if (!BAKE_FLAVORS.includes(r.flavor) || !BAKE_BAGS.includes(r.bag)) return null;
    return { id: r.id, flavor: r.flavor, bag: r.bag, steps };
  }
  if (!PACK_WRAPS.includes(r.wrap)) return null;
  return { id: r.id, wrap: r.wrap, steps, card: PACK_USES.includes(r.card) ? r.card : null };
}

// 房主发布的局面（搭档端只看得到这些，看不到房主的棋盘/炉子）。
// shearsCd 是“两人共用的搭档技能”冷却：花店为园艺金剪，面包房为水雾降温。
export function cleanHostState(h, shop = 'flower') {
  if (!obj(h)) return null;
  const jobs = Array.isArray(h.jobs) ? h.jobs.slice(0, PACK_MAX_JOBS).map((j) => cleanPackJob(j, shop)) : [];
  if (jobs.some((j) => !j)) return null;
  if (!['lobby', 'play', 'over'].includes(h.phase) || !num(h.time, 0, 600) || !int(h.ribbon, 0, 9) || !num(h.shearsCd, 0, 60) || !int(h.score, 0, 1e7)) return null;
  const done = Array.isArray(h.done) ? h.done.filter(jobId).slice(-PACK_MAX_RESULTS) : [];
  const summary = h.summary === undefined || h.summary === null ? null
    : obj(h.summary) && int(h.summary.packs, 0, 999) && int(h.summary.bonus, 0, 1e6) ? { packs: h.summary.packs, bonus: h.summary.bonus } : undefined;
  if (summary === undefined) return null;
  const state = { phase: h.phase, time: Math.round(h.time * 10) / 10, ribbon: h.ribbon, shearsCd: Math.round(h.shearsCd), score: h.score, jobs, done, summary };
  // 首次接入可能正好零库存。只在料理房保留可选解锁状态，旧房间仍使用原格式。
  if (shop === 'bistro' && typeof h.candyUnlocked === 'boolean') {
    state.candyUnlocked = h.candyUnlocked;
    if (!h.candyUnlocked) { state.ribbon = 0; state.shearsCd = 0; }
  }
  return state;
}

const avgSteps = (result, shop) => { const ks = SHOP_STEPS[shop] || PACK_STEPS; return ks.reduce((s, k) => s + result.steps[k], 0) / ks.length; };

// 花店：打包品质 → 交付倍率（房主用）。基础最高 1.50x；当开启联机默契加成（opts.synergy）且全满星/连单时最高可达 1.80x。
export function packMultiplier(result, preferWrap, use, opts = null) {
  const avg = avgSteps(result, 'flower');
  const wrapHit = result.wrap === preferWrap;
  const cardHit = result.card === use;
  const base = 1 + avg * 0.35 + (wrapHit ? 0.1 : 0) + (cardHit ? 0.05 : 0);
  if (!opts || !opts.synergy) return base;
  const masterBonus = avg >= 0.96 ? 0.2 + (wrapHit ? 0.05 : 0) + (cardHit ? 0.05 : 0) : Math.min(0.2, (opts.streak || 0) * 0.06);
  return Math.min(1.8, base + masterBonus);
}
// 面包房：裱花品质 → 这份面包的糖霜倍率（房主用）。基础同旧糖霜（甜卷 1.4 / 其他 1.15），五步平均再 +35%；
// 熟客配礼盒、普通客配牛皮纸袋 +5%。当开启联机默契加成（opts.synergy）时最高再抬升 +0.20。
export function bakeGlazeMultiplier(result, decor, vip, opts = null) {
  const avg = avgSteps(result, 'bakery');
  const bagHit = vip ? result.bag === 'gift' : result.bag === 'kraft';
  const base = (decor ? 1.4 : 1.15) + avg * 0.35 + (bagHit ? 0.05 : 0);
  if (!opts || !opts.synergy) return base;
  const synergyBonus = avg >= 0.96 ? 0.16 + (bagHit ? 0.04 : 0) : Math.min(0.16, (opts.streak || 0) * 0.05);
  return Math.round((base + synergyBonus) * 100) / 100;
}

// 钓场：船夫处理品质 → 这条鱼的追加收入比例（房主用）。五步平均最高 +35%，分对舱 +10%，鱼谱记对 +5%；鱼王再 ×1.5。
// 开启联机默契加成（opts.synergy）时全满星/连单额外追加最高 +18%。
export function deckCareBonus(result, fishId, king, opts = null) {
  const hold = LIVE_FISH.includes(fishId) ? 'live' : 'ice';
  const avg = avgSteps(result, 'fish');
  const frac = avg * 0.35 + (result.hold === hold ? 0.1 : 0) + (result.name === fishId ? 0.05 : 0);
  const syn = opts && opts.synergy ? (avg >= 0.96 ? 0.12 : Math.min(0.12, (opts.streak || 0) * 0.04)) : 0;
  return Math.round((frac + syn) * (king ? 1.5 : 1) * 1000) / 1000; // 去掉浮点尾差，双端一致
}

// 浏览器接收边界：服务器返回的房间快照
export function readShopRoom(s) {
  const bad = () => { throw new Error('联机房间状态不完整，请重新进房'); };
  if (!obj(s) || s.protocol !== SHOP_ROOM_PROTOCOL || !/^\d{6}$/.test(s.code) || !SHOP_ROOM_SHOPS.includes(s.shop) || !int(s.revision, 0, 1e9)) return bad();
  if (!obj(s.you) || !['host', 'guest'].includes(s.you.role)) return bad();
  const host = cleanHostState(s.host, s.shop);
  if (!host) return bad();
  const results = Array.isArray(s.results) ? s.results.slice(-PACK_MAX_RESULTS).map((r) => cleanPackResult(r, s.shop)) : [];
  if (results.some((r) => !r)) return bad();
  const actions = Array.isArray(s.actions) ? s.actions.filter((a) => obj(a) && a.type === 'shears' && int(a.seq, 1, 1e9)).map((a) => ({ type: 'shears', seq: a.seq })).slice(-8) : [];
  const chat = Array.isArray(s.chat) ? s.chat.slice(-20).filter((c) => obj(c) && int(c.seq, 1, 1e9) && ['host', 'guest'].includes(c.role) && shortName(c.name) && typeof c.text === 'string' && c.text.length > 0 && c.text.length <= 120).map((c) => ({ seq: c.seq, role: c.role, name: c.name, text: c.text, at: Number.isFinite(c.at) ? Math.trunc(c.at) : 0 })) : [];
  return {
    protocol: 1, code: s.code, shop: s.shop, revision: s.revision,
    hostName: shortName(s.hostName) ? s.hostName : '房主',
    guestName: s.guestName === null ? null : shortName(s.guestName) ? s.guestName : '搭档',
    you: { role: s.you.role }, host, results, actions, chat,
  };
}
