// 居民委托：每位居民同一时间有一个委托，接下 → 完成条件 → 回去交付，冷却一会儿后换下一个
import { S, bus, save, addCoins, stat, getStat, FRIEND_AT, visitLocked } from './state.js';
import { cornerInvitation, cornerProgress } from '../shared/resident-corners.js';
import { gameDayKey } from './gametime.js';
import { normalizeQuestLife, defaultQuestLife, QUEST_LIFE_VERSION, reqWorldDetail, reqThemeChain, reqVariant, reqSouvenir, reqHandoverScene, reqTimelinePush, reqChoices, reqGoal, reqTrack } from '../shared/quest-slices.js';
import { REQS, SPECIAL_REQS, CLOTH, SHOPS } from '../data.js';
import { PROJECT } from '../live/data.js';
// 面板从 requests.js 取 reqChoices，这里把规则层的实现转出（此前只 import 未 re-export，模块图整条崩）
export { reqChoices };
import { RESIDENTS as NPCS } from '../live/people.js';
import { outfitFx } from '../live/effects.js';

const COOL = 90 * 1000; // 交付后隔这么久（真实时间）出现下一个委托
const isNight = () => S.clock >= 0.75 && S.clock < 0.95;
const R = () => (S.req = S.req || {});

// 委托与来访的增量状态放 S.live.questLife（可选字段：旧档没有就走默认值）。
function questLife() {
  const raw = S.live.questLife;
  if (!raw || raw.v !== QUEST_LIFE_VERSION || !raw.req) S.live.questLife = normalizeQuestLife(raw || defaultQuestLife());
  return S.live.questLife;
}
// 历史上每次给 REQS 追加条目都会让旧档的 i 与新列表错位；这几个数是 layout 迁移基准，不要跟着改
const LEGACY_LENGTHS={man:4,he:6,xu:4,shi:4,nuo:4,qi:4};

// ——— 作品订单（type:'fabric'）———
// 居民按玩家染出的布下单，条件只有两种：主色（thumb 里出现次数最多的色号）或图案（cloth.mode / cloth.pattern）。
// 判定只读 S.dye.clothsList；交付过的布在自身对象上留 gifted 标记，不新增存档字段。
const FABRIC_COLORS = 8; // PALETTE 只有 1..8；0 表示这一格没染上，不参与主色统计
export function clothMainColor(thumb) {
  if (typeof thumb !== 'string' || !thumb) return 0;
  const tally = new Array(FABRIC_COLORS + 1).fill(0);
  for (let i = 0; i < thumb.length; i++) {
    const n = thumb.charCodeAt(i) - 48;
    if (n >= 1 && n <= FABRIC_COLORS) tally[n]++;
  }
  let best = 0, max = 0;
  for (let c = 1; c <= FABRIC_COLORS; c++) if (tally[c] > max) { max = tally[c]; best = c; }
  return best;
}
// 单块布是否满足一条作品订单：已交付(gifted)的布永远不再满足
export function fabricClothMatches(cloth, def) {
  if (!cloth || typeof cloth !== 'object' || typeof cloth.thumb !== 'string') return false;
  if (cloth.gifted || cloth.observed) return false;
  if (def?.by === 'color') return Number.isSafeInteger(def.color) && clothMainColor(cloth.thumb) === def.color;
  if (def?.by === 'pattern') {
    if (typeof def.pattern === 'string' && def.pattern && cloth.pattern === def.pattern) return true;
    if (typeof def.mode === 'string' && def.mode && cloth.mode === def.mode) return true;
    return false;
  }
  return false;
}
// 旧档没有 dye / clothsList 时返回空列表，不报错
export function fabricClothsFor(def, list = S.dye?.clothsList) {
  if (!Array.isArray(list)) return [];
  return list.filter((cloth) => fabricClothMatches(cloth, def));
}
// 交付时选哪一块：优先玩家点的那块（对象引用或 id），否则第一块符合的布
function pickFabricCloth(pool, opts) {
  if (!pool.length) return null;
  const ref = opts && typeof opts === 'object' ? opts.cloth : null;
  if (ref) return pool.includes(ref) ? ref : null;
  const id = typeof opts === 'string' ? opts : opts?.clothId;
  if (typeof id === 'string' && id) {
    const hit = pool.find((cloth) => cloth.id === id);
    if (hit) return hit;
  }
  return pool[0];
}

// ——— 委托轮转 ———
// 作品订单不占轮转位：基础委托（REQS 里去掉 type:'fabric' 的那些）仍按 st.i % 基础长度 走，
// 所以给 REQS 追加 fabric 定义既不会改变玩家当前正在做的委托，也不会挪动任何旧索引。
// 作品订单在「该居民已交付满 FABRIC_EVERY 次、且布料柜里至少有一块布」时出现一条，
// 交付后 done+1 自动退回基础轮转（st.i 不动）。
const FABRIC_EVERY = 3;
const SPLIT = new Map();
function reqSplit(id) {
  const list = REQS[id] || [];
  let entry = SPLIT.get(id);
  if (!entry || entry.size !== list.length) {
    const base = [], fabric = [];
    for (const def of list) (def.type === 'fabric' ? fabric : base).push(def);
    // 特别委托（新店、乐园）与作品订单共用这个位置，同样不占轮转位。
    fabric.push(...(SPECIAL_REQS[id] || []));
    entry = { base, fabric, size: list.length };
    SPLIT.set(id, entry);
  }
  return entry;
}

const isSpecial = (def) => def.type === 'fabric' || !!def.id?.startsWith('special_');
function specialOpen(def) {
  if (def.type === 'fabric') return !!S.dye?.clothsList?.length;
  return def.needs !== 'bakery' || (S.live?.project?.phase || 0) >= PROJECT.phases.length;
}
function canChangeOrder(id, st) {
  return reqSplit(id).fabric.length > 0 && st.done > 0 && st.done % FABRIC_EVERY === 0;
}

function requestDefinition(id, st) {
  const list = REQS[id] || [];
  const { base, fabric } = reqSplit(id);
  const baseLen = base.length || list.length || 1;
  if(st.layout!==1) {
    // 旧档：按当时的长度换算到「同一轮同一位置」；公式里的长度一律用基础长度（不含作品订单）
    const old=LEGACY_LENGTHS[id]||baseLen,slot=st.i%old,round=Math.floor(st.i/old);
    const translated=round*baseLen+slot;
    st.i=Number.isSafeInteger(translated)?translated:(Math.floor(Number.MAX_SAFE_INTEGER/baseLen)-1)*baseLen+slot;
    st.layout=1;
  }
  const regular = base[st.i % baseLen];
  if (!canChangeOrder(id, st)) return regular;
  // 此轮有两个合法来源，接下之后按原单走。无标记的在途旧单首次读取时沿用原算法。
  const turn = Math.floor(st.done / FABRIC_EVERY - 1);
  if (st.acc) {
    // 接单时记下 id，之后新开了店或多了布也不会换单；没有 id 的是旧版接下的作品订单。
    const cloths = fabric.filter((d) => d.type === 'fabric');
    if (!st.order) st.order = cloths.some(specialOpen) ? 'fabric' : 'base';
    if (st.order !== 'fabric') return regular;
    return fabric.find((d) => d.id === st.special) || cloths[turn % cloths.length] || regular;
  }
  const open = fabric.filter(specialOpen);
  return open[turn % open.length] || regular;
}

function shoppingOrder(def, st) {
  if (def.stat !== 'bought_clothes') return def;
  // 旧档没有接单基数时，历史购买不能证明接单后买过最后一件。
  if (st.acc && Number.isSafeInteger(st.base) && getStat(def.stat) - st.base >= def.n) return def;
  if (Object.values(CLOTH).some(c => !c.only && c.price > 0 && !S.owned.includes(c.id))) return def;
  // 仅在常规货架已买空时承认已有收藏。走原交付和冷却，不伪造购买记录。
  return { type: 'collection', n: 1, title: '满满的衣橱', text: '店里的新衣已集齐，和阿絮聊聊就能交付',
    say: '这一季的衣服你都有了！跟我说说，你最喜欢哪一件？',
    story: '阿絮翻完了新款目录，每一页都画着小小的勾。', afterword: '阿絮把你的心头好画进了手稿。', reward: def.reward };
}

// 通讯录只做预览，不能创建空进度或提前改变旧档轮次。
export function peekRequest(id) {
  return currentRequest(id, { ...S.req?.[id] });
}

export function reqOf(id) {
  return currentRequest(id);
}

function currentRequest(id, snapshot) {
  if (!Object.hasOwn(REQS, id) || !Array.isArray(REQS[id])) return { id, state: 'unavailable', npc: null };
  const st = snapshot || (R()[id] ||= { i: 0, done: 0 });
  st.i ??= 0;
  st.done ??= 0;
  const list = REQS[id], original = requestDefinition(id, st);
  if (!original) return { id, state: 'unavailable', npc: null };
  const def = shoppingOrder(original, st);
  // 轮次加成只跟基础轮转走，作品订单不参与
  const baseLen = reqSplit(id).base.length || list.length || 1;
  const round = Math.floor(st.i / baseLen);
  const base = Math.round((def.reward * (1 + round * 0.2)) / 10) * 10;
  const reward = Math.round(base * (1 + outfitFx(S.outfit, 'floral')));
  // 作品订单一次只交一块布，need 固定 1，避免定义里写错的 n 与「交一块」不一致
  const need = def.type === 'fabric' ? 1 : def.n || 1;
  let cur = 0, state = 'offer';
  if (st.until && Date.now() < st.until) state = 'cool';
  else if (st.acc) {
    if (def.type === 'deliver') cur = S.crops[def.crop] || 0;
    else if (def.type === 'stat') cur = getStat(def.stat) - (st.base || 0);
    else if (def.type === 'score') cur = st.prog || 0;
    else if (def.type === 'collection') cur = need;
    else if (def.type === 'wear') cur = Object.values(S.outfit).filter((c) => CLOTH[c] && CLOTH[c].style === def.style).length;
    else if (def.type === 'night') cur = isNight() ? 1 : 0;
    else if (def.type === 'fabric') cur = fabricClothsFor(def).length;
    state = cur >= need ? 'ready' : 'active';
  }
  const variant = reqVariant(id, st.done, def);
  const friendship = S.npc?.[id]?.t || 0;
  const baseGain = 2 * (1 + outfitFx(S.outfit, 'heart'));
  const gain = friendship < FRIEND_AT ? Math.max(0, Math.min(FRIEND_AT - 1 - friendship, baseGain)) : baseGain;
  return { id, npc: NPCS.find((n) => n.id === id), def, st, state, cur: Math.max(0, Math.min(cur, need)), need, reward, wait: st.until ? Math.max(0, Math.ceil((st.until - Date.now()) / 1000)) : 0,
    gain, goal: variant.goal, method: variant.method, goalLabel: reqGoal(variant.goal).label, goalLine: reqGoal(variant.goal).line,
    theme: reqThemeChain(id, st.done || 0), choices: reqChoices(id) };
}
export function acceptReq(id) {
  if (visitLocked() || globalThis.__nuannuanDecorTransaction) return false;
  const r = reqOf(id);
  if (r.state !== 'offer') return false;
  if (canChangeOrder(id, r.st)) {
    r.st.order = isSpecial(r.def) ? 'fabric' : 'base';
    if (isSpecial(r.def)) r.st.special = r.def.id;
  }
  r.st.acc = 1;
  r.st.prog = 0;
  if (r.def.type === 'stat') r.st.base = getStat(r.def.stat);
  if (r.def.type === 'collection') r.st.base = getStat('bought_clothes');
  save();
  bus.emit('req');
  return true;
}
// opts: 作品订单可选 { cloth }（布料对象引用）或 { clothId }；不传就交第一块符合的布
export function turnInReq(id, opts) {
  if (visitLocked() || globalThis.__nuannuanDecorTransaction) return 0;
  const r = reqOf(id);
  if (r.state !== 'ready') return 0;
  let cloth = null;
  if (r.def.type === 'fabric') {
    cloth = pickFabricCloth(fabricClothsFor(r.def), opts);
    if (!cloth) return 0; // 没有合格的布：状态、报酬和冷却都不动
  }
  if (r.def.type === 'deliver') { S.crops[r.def.crop] -= r.need; if (S.crops[r.def.crop] <= 0) delete S.crops[r.def.crop]; }
  if (cloth) cloth.gifted = true; // 同一块布只能交一次；gifted 是 cloth 对象内的可选标记，旧档没有也照常工作
  const st = r.st;
  delete st.order; delete st.special;
  st.acc = 0; st.prog = 0; st.base = 0;
  st.done++;
  if (!isSpecial(r.def)) st.i++; // 作品订单与特别委托不占轮转位：只加 done，不动 st.i
  st.until = Date.now() + COOL;
  // 帮忙会拉近关系：相当于多聊了两次；刚好跨过「好朋友」的门槛时，留到下次聊天再触发那份礼物
  const f = (S.npc[id] = S.npc[id] || { t: 0 });
  f.t = (f.t || 0) + r.gain;
  // 在奖励触发其他系统的自动保存前，先把同一次交付的标题、回应和橱窗草图记全。
  const history = questLife().req;
  const choice = typeof opts?.choice === 'string' && Object.hasOwn(r.choices, opts.choice) ? opts.choice : '';
  const record = cornerInvitation(history, id, choice);
  const corner = cornerProgress(S, id);
  const style = choice || corner.todo || corner.shown || record.first;
  const detail = corner.todo ? reqWorldDetail(id, r.goal, corner.todo)
    : '两张草图都摆好啦。到' + corner.kit.name + '家门前，可以随时换展。';
  const scene = { ...reqHandoverScene(id), line: r.choices[style].reply };
  history.timeline = reqTimelinePush(history.timeline, { npc: id, day: gameDayKey(), what: r.def.title, choice });
  let souvenir = null;
  if (st.done % 3 === 0) {
    const item = reqSouvenir(id);
    history.souvenirs ||= {};
    if (!history.souvenirs[item.id]) { history.souvenirs[item.id] = item.name; souvenir = item; }
  }
  addCoins(r.reward, 'req');
  stat('reqs');
  save();
  bus.emit('req');
  bus.emit('reqTurnedIn', { id, reward: r.reward, gain: r.gain, title: r.def.title, detail, scene, souvenir,
    choice: choice ? r.choices[choice] : null, goal: r.goal, style, afterword: r.def.afterword });
  return r.reward;
}

function requestPlace(r) {
  const d = r.def;
  const shop = d.shop || (d.stat?.startsWith('play_') ? d.stat.slice(5) : null);
  if (shop && SHOPS[shop]) return SHOPS[shop].name;
  const byType = { wear: '衣橱', fabric: '奇想染坊', night: '小镇夜晚', deliver: '后院' };
  const byStat = { watered: '菜地', harvested: '菜地', bought_clothes: '搭配小屋', wishes: '许愿喷泉', placed: '家园', npc_talk: '街坊身边', plays: '各家店铺', park_rides: '星梦游乐园', dye_plays: '奇想染坊' };
  return byType[d.type] || byStat[d.stat] || '小镇';
}

export const reqTrackList = () => reqTrack(activeReqs().map(r => ({ ...r, place: requestPlace(r) })));
// 已完成任务的人物时间线（最近 40 条）
export const reqTimeline = () => (questLife().req.timeline || []).slice(-40);
// 已收到的专属纪念
export const reqSouvenirs = () => Object.entries(questLife().req.souvenirs || {}).map(([id, name]) => ({ id, name }));
// 交付时选一种回应；不传 choice 时行为和以前完全一样
export const reqReply = (id, choice) => reqChoices(id)[choice] || reqChoices(id).warm;

// 打完一局工：更新「单局营业额」类委托的进度
bus.on('played', ({ id, total }) => {
  if (visitLocked() || globalThis.__nuannuanDecorTransaction || !Number.isFinite(total) || total < 0) return;
  let hit = false;
  for (const n of NPCS) {
    const st = R()[n.id];
    if (!st || !st.acc) continue;
    const def = requestDefinition(n.id,st);
    if (def && def.type === 'score' && def.shop === id && total > (st.prog || 0)) { st.prog = total; hit = true; }
  }
  if (hit) { save(); bus.emit('req'); }
});
// 任务栏查询只读取已接单者，避免刷新时为未接单的人建档或换算旧轮次。
export const activeReqs = () => NPCS
  .filter((n) => S.req?.[n.id]?.acc)
  .map((n) => reqOf(n.id))
  .filter((r) => r.state === 'active' || r.state === 'ready');
export const reqPeople = () => NPCS.filter((n) => R()[n.id] && R()[n.id].done > 0).length;
