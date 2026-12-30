// 居民委托 / 每日成长 · 规则层
//
// 只做纯数据与纯函数：不读 DOM、不碰 S、不写存档、不读时钟。
// 两组各十项由下面这些文件接线：
//   31 组：js/core/requests.js、js/ui/activity-panels.js
//   38 组：js/live/panels.js
//
// 存档：S.live.questLife（可选字段；save-format 对 live 的未知键原样保留，旧档没有它时全走默认值）。
// 第 41 组（扭蛋/幸运签/休闲小物）已移交专项组，本文件不再包含它的规则。
import { CORNER_KITS } from './corner-designs.js';

export const QUEST_LIFE_VERSION = 1;

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '');
const int = (v, min, max) => (Number.isSafeInteger(v) && v >= min && v <= max ? v : null);
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ——— 三十项清单（QA 与面板按这张表核对）———
export const QUEST_GROUPS = Object.freeze([
  {
    id: 'req', name: '居民委托与来访人物任务',
    items: [
      { id: 'req.kind', label: '观察/选择/布置/共同完成的非交付目标' },
      { id: 'req.world', label: '完成后留下场景细节' },
      { id: 'req.track', label: '多任务统一追踪地点与下一步' },
      { id: 'req.theme', label: '几次小委托累积成短故事' },
      { id: 'req.choice', label: '选择带来可回访的不同回应' },
      { id: 'req.souvenir', label: '专属纪念替代通用货币' },
      { id: 'req.scene', label: '关键交付的人物动作与环境响应' },
      { id: 'req.timeline', label: '已完成任务的人物时间线' },
      { id: 'req.variant', label: '重复任务换目标组合与完成方法' },
      { id: 'req.pair', label: '一次来访触发两位人物共同参与' },
    ],
  },
  {
    id: 'daily', name: '每日订单、签到与阶段成长',
    items: [
      { id: 'daily.pick', label: '从不同玩法目标中挑选' },
      { id: 'daily.fit', label: '经营档位决定订单难度，库存决定日程建议' },
      { id: 'daily.signin', label: '签到用邮件/日记/邀请呈现' },
      { id: 'daily.focus', label: '自选活动也能拼出明信片' },
      { id: 'daily.clock', label: '每项标清刷新时钟与剩余时间' },
      { id: 'daily.claim', label: '统一可领取摘要且幂等' },
      { id: 'daily.weekly', label: '周常推进一个可见作品' },
      { id: 'daily.makeup', label: '签到连续计天，周内贴纸保留' },
      { id: 'daily.prefer', label: '每天自选三种不同玩法' },
      { id: 'daily.token', label: '主题纪念与创作素材' },
    ],
  },
]);
export const QUEST_ITEM_COUNT = QUEST_GROUPS.reduce((n, g) => n + g.items.length, 0);

// ——— 存档 ———
export function defaultQuestLife() {
  return {
    v: QUEST_LIFE_VERSION,
    req: { chosen: {}, souvenirs: {}, timeline: [], variants: {}, pairSeen: '' },
    daily: {
      picks: [], makeups: 0, weekly: { week: '', steps: 0 }, tokens: 0, digestSeen: '',
      plan: { date: '', base: {}, stamped: [] }, album: [],
    },
  };
}
export function normalizeQuestLife(raw) {
  const out = defaultQuestLife();
  if (!plain(raw)) return out;
  if (plain(raw.req)) {
    if (plain(raw.req.corners)) out.req.corners = Object.fromEntries(Object.entries(raw.req.corners)
      .filter(([id, record]) => Object.hasOwn(CORNER_KITS, id) && plain(record)).map(([id, record]) => [id, { ...record }]));
    out.req.chosen = plain(raw.req.chosen) ? Object.fromEntries(Object.entries(raw.req.chosen).filter(([k, v]) => text(k, 16) && ['observe', 'choose', 'decorate', 'together'].includes(v)).slice(-12)) : {};
    out.req.souvenirs = plain(raw.req.souvenirs) ? Object.fromEntries(Object.entries(raw.req.souvenirs).filter(([k, v]) => text(k, 16) && text(v, 40)).slice(-24)) : {};
    out.req.timeline = Array.isArray(raw.req.timeline) ? raw.req.timeline.filter((e) => plain(e) && text(e.npc, 16) && text(e.what, 60)).slice(-40) : [];
    out.req.variants = plain(raw.req.variants) ? Object.fromEntries(Object.entries(raw.req.variants).filter(([k, v]) => text(k, 16) && int(v, 0, 9999) !== null).slice(-12)) : {};
    out.req.pairSeen = text(raw.req.pairSeen, 12);
  }
  if (plain(raw.daily)) {
    const ids = DAILY_TRACKS.map(t => t.id);
    const unique = (list, keys, cap) => Array.isArray(list) ? [...new Set(list.filter(v => keys.includes(v)))].slice(0, cap) : [];
    const plan = raw.daily.plan;
    out.daily.picks = unique(raw.daily.picks, ids, 3);
    out.daily.album = unique(raw.daily.album, WEEK_CARDS.map(card => card.art), WEEK_CARDS.length);
    if (plain(plan)) {
      out.daily.plan.date = text(plan.date, 10);
      out.daily.plan.stamped = unique(plan.stamped, ids, 3);
      for (const id of ids) {
        const value = int(plan.base?.[id], 0, Number.MAX_SAFE_INTEGER);
        if (value !== null) out.daily.plan.base[id] = value;
      }
    }
    { const m = int(raw.daily.makeups, 0, 9999); out.daily.makeups = m === null ? 0 : Math.min(30, m); }
    out.daily.weekly = plain(raw.daily.weekly) ? { week: text(raw.daily.weekly.week, 12), steps: (() => { const v = int(raw.daily.weekly.steps, 0, 9999); return v === null ? 0 : Math.min(99, v); })() } : { week: '', steps: 0 };
    out.daily.tokens = int(raw.daily.tokens, 0, 999) ?? 0;
    out.daily.digestSeen = text(raw.daily.digestSeen, 12);
  }
  return out;
}
export const questLifeOf = (state) => (plain(state?.live?.questLife) ? state.live.questLife : defaultQuestLife());

// ——— 31 组：居民委托与来访人物任务 ———
// 进度条、追踪文字和交付回忆都按接下的实际条件生成。
export const REQ_GOALS = Object.freeze({
  observe: { id: 'observe', label: '去看看', verb: '观察', line: '留意时间与地点，找到约好的人。', next: '去约好的地方' },
  choose: { id: 'choose', label: '帮忙挑一挑', verb: '选择', line: '挑合适的物品带回来。', next: '准备委托物品' },
  decorate: { id: 'decorate', label: '一起摆一处', verb: '布置', line: '亲手把家具放到喜欢的位置。', next: '去家里装修' },
  together: { id: 'together', label: '一起做完', verb: '共同完成', line: '接下委托后，一起把这件事做完。', next: '照着委托开始吧' },
});
export const reqGoal = id => REQ_GOALS[id] || REQ_GOALS.observe;

export function reqWorldDetail(npcId, goal, style = 'warm') {
  const kit = CORNER_KITS[npcId];
  const title = kit?.[style]?.title;
  const line = title ? `到${kit.name}家门前，照着线索摆好「${title}」。` : '街坊邀请你去门前布置橱窗。';
  return goal === 'decorate' ? '这次的摆法已经记住了。' + line : line;
}

export function reqTrack(list) {
  return (list || []).filter(r => r && r.state !== 'done').map(r => {
    const ready = r.ready || r.state === 'ready';
    return { id: r.id, npc: r.npc, name: r.name || r.npc?.name || r.id,
      where: ready ? (r.npc?.name || r.name || '居民') + '身边' : r.place || r.where || '小镇',
      condition: r.need ? `${r.cur ?? 0}/${r.need}` : reqGoal(r.goal).next,
      next: ready ? '现在可以交付' : r.def?.text || r.method || reqGoal(r.goal).next };
  });
}

const REQUEST_ARCS = {
  man: ['小满想把第一炉面包分给街坊', '试吃的人排起了队，门口还少一张价签', '早班和晚班的邻居都有点心吃了'],
  he: ['青禾在窗边留了一排空花盆', '邻居们捎来了各家的种子', '这一季的花圃由整条巷子照料'],
  xu: ['阿絮在找旧衣服的新穿法', '一颗扣子换回一段旧时光', '橱窗里挂上了邻居们的得意搭配'],
  shi: ['石头想把涨潮的时间记下来', '有人从海里捡回来一封信', '栈桥边的见闻也有了一个家'],
  nuo: ['小桃把今天的好消息剪了下来', '巷口的人都来问下一期的头条', '小桃的剪报本快要装不下了'],
  qi: ['七弦想记住街上的风声', '风把一句小调吹进了窗子', '晚归的邻居都能哼起这段旋律'],
};

export function reqThemeChain(npcId, done) {
  const steps = REQUEST_ARCS[npcId] || ['街坊捎来一个小请求', '再次见面', '老朋友的问候'];
  const index = Math.min(steps.length - 1, Math.max(0, done || 0));
  return { step: index, total: steps.length, line: steps[index], done: done >= steps.length };
}

export function reqChoices(npcId) {
  const kit = CORNER_KITS[npcId] || CORNER_KITS.man;
  const choice = id => ({ id, label: kit[id].label, reply: kit[id].reply, title: kit[id].title });
  return { warm: choice('warm'), own: choice('own') };
}
// 专属纪念（替代通用货币的一部分）
export function reqSouvenir(npcId) {
  const map = {
    man: '半张写着配方的油纸', he: '一小袋混色花种', xu: '一段剩下的缎带',
    shi: '打磨过的浮漂', nuo: '剪报的一角', qi: '写了半句的石子',
  };
  return { id: 'souvenir:' + npcId, name: map[npcId] || '一件小小的纪念', note: '放在家里也说得清来历。' };
}
// 关键交付的演出：人物动作 + 环境响应
export const reqHandoverScene = (npcId) => ({
  act: npcId === 'shi' ? 'work' : 'cheer',
  ambient: npcId === 'man' ? '面包店的风铃响了一下' : npcId === 'shi' ? '水面被鱼尾带出一圈纹' : '周围安静了半秒',
  line: (CORNER_KITS[npcId] || CORNER_KITS.man).warm.reply,
});
// 已完成任务的时间线（人物 + 关键选择）
export function reqTimelinePush(timeline, entry) {
  const list = [...(timeline || [])];
  if (!entry || !entry.npc) return list;
  list.push({ npc: entry.npc, what: text(entry.what, 60) || '完成了一次委托', choice: text(entry.choice, 20), day: text(entry.day, 12) });
  return list.slice(-40);
}
const REQUEST_METHODS = {
  collection: ['together', '接下即可交付，无需买衣或换装'],
  score: ['together', '单局达标，取最高一次'], wear: ['choose', '穿好再来，不消耗服装'],
  night: ['observe', '夜里再来，留意小镇时钟'], deliver: ['choose', '带齐后交付，会用掉原料'],
  fabric: ['choose', '挑一块符合要求的布'], placed: ['decorate', '装修后确认摆放'],
  bought_clothes: ['choose', '买下未拥有的新衣服'], npc_talk: ['observe', '到街坊身边聊聊'],
  stat: ['together', '接下后累计，可分次完成'],
};

export function reqVariant(npcId, round, def = null) {
  const fallback = ['observe', 'choose', 'decorate', 'together'][(round + npcId.length) % 4];
  const [goal, method] = REQUEST_METHODS[def?.stat] || REQUEST_METHODS[def?.type] || [fallback, reqGoal(fallback).next];
  return { goal, method, line: reqGoal(goal).line };
}
// 一次来访触发两位人物共同参与
export function reqPairEvent(npcId, otherId) {
  return {
    id: 'pair:' + npcId + ':' + otherId,
    title: '两个人凑到一起的一件小事',
    line: `${otherId}路过时插了一句话，事情就变成了两个人的主意。`,
    goal: 'together',
  };
}

// ——— 38 组：每日订单、签到与阶段成长 ———
export const DAILY_TRACKS = Object.freeze([
  { id: 'farm', label: '农庄', hint: '收获 2 份作物或鲜果', stat: 'harvested', need: 2 },
  { id: 'fish', label: '钓场', hint: '钓起 2 条鱼', stat: 'fish_caught', need: 2 },
  { id: 'cook', label: '厨房', hint: '在家园厨房做好并收取 1 道菜', stat: 'kitchen', need: 1 },
  { id: 'decor', label: '家园', hint: '新摆 1 件家具并保存装修', stat: 'placed', need: 1 },
  { id: 'resident', label: '居民', hint: '和居民聊一次天', stat: 'npc_talk', need: 1 },
  { id: 'dye', label: '染坊', hint: '完成 1 局染坊对战', stat: 'dye_plays', need: 1 },
]);
export const WEEK_CARDS = Object.freeze([
  { art: 'dawn', name: '早安，小镇' }, { art: 'rain', name: '雨后蓝调' },
  { art: 'tide', name: '从码头来' }, { art: 'picnic', name: '花园午餐' },
  { art: 'dusk', name: '金色的街角' }, { art: 'wheel', name: '转一圈的风' },
  { art: 'bread', name: '炉火初暖' }, { art: 'night', name: '今夜星明' },
]);
// 选做日程和订单都可以为本周的明信片添一块图案。
export function dailyPickList(picks) {
  const chosen = (picks || []).filter((id) => DAILY_TRACKS.some((t) => t.id === id));
  return DAILY_TRACKS.map((t) => ({ ...t, picked: chosen.includes(t.id) })).slice(0, 6);
}
// 库存和经营经历用来推荐日程。订单档位由经营总局数决定。
export function dailyFit({ levels = {}, stock = 0 } = {}) {
  const opened = Object.keys(levels || {}).filter(k => (levels[k]?.plays ?? levels[k]) > 0);
  return {
    opened,
    scale: stock > 30 ? 'generous' : opened.length >= 3 ? 'normal' : 'gentle',
    note: stock > 30 ? '存粮很足，日程里可以选厨房' : opened.length >= 3 ? '想换个节奏？去日程挑一件小事' : '从日程选一次聊天，给明信片添色',
  };
}
// 签到与生活联系：邮件/日记/邀请
export function signinLife(day, item) {
  const mail = { day, from: '大喵', subject: `第 ${day} 天的信`, body: item ? `今天给你留了${item}，放在门口了。` : '今天没什么事，就想写封信。' };
  return { mail, invite: day % 3 === 0 ? '今天可以来家里喝杯茶' : '' };
}
export const chestAltPath = (focus) => ({
  ok: Boolean(focus),
  line: focus ? `${focus}日程可拼卡，开箱请领取今日订单` : '领取今日订单，累积开箱进度',
});
// 每项的刷新时钟与剩余时间
export function taskClock(kind, remainingSeconds) {
  const map = { daily: '现实日期 00:00 刷新', signin: '现实日期 00:00 刷新', weekly: '每周一刷新', town: '镇历换日刷新' };
  const left = int(remainingSeconds, 0, 25 * 3600);
  return { kind, refresh: map[kind] || map.daily, left: timeToRefresh(left) };
}

// 夏令时的结束日可能长达 25 小时。分钟按上界展示，最后一分钟不显示“0 分钟”。
function timeToRefresh(seconds) {
  if (seconds === null) return '';
  if (seconds < 60) return '不到 1 分钟后';
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const h = hours ? hours + ' 小时' : '';
  const m = minutes % 60 ? minutes % 60 + ' 分钟' : '';
  return [h, m].filter(Boolean).join(' ') + '后';
}
// 统一可领取摘要
export function claimDigest(rows) {
  const ready = (rows || []).filter((r) => r && r.ready && !r.claimed);
  return {
    count: ready.length,
    coins: ready.reduce((n, r) => n + (Number.isFinite(r.coins) ? r.coins : 0), 0),
    names: ready.map((r) => r.name).slice(0, 6),
    line: ready.length ? `${ready.length} 项可以领，共 ${ready.reduce((n, r) => n + (Number.isFinite(r.coins) ? r.coins : 0), 0)} 噗灵` : '暂时没有可领的',
  };
}
// 周常推进一个可见作品
export function weeklyWork(week, steps) {
  const total = 4;
  const done = Math.min(total, steps || 0);
  const stages = ['等待第一枚贴纸', '铺上底色', '画出轮廓', '还差一枚', '已收入图册'];
  return { week, done, total, stage: stages[done], complete: done >= total, line: `本周明信片 · ${stages[done]}` };
}
// 宽松累计：缺一天不算损失
export function makeupSignin(missedDays, makeups) {
  const usable = Math.min(missedDays, 2, Math.max(0, 3 - (makeups || 0)));
  return { usable, note: usable > 0 ? `本周还有 ${usable} 次补贴纸的机会` : '断签从首日重算，本周贴纸保留' };
}
// 常玩玩法给更有变化的目标
export function preferredTask(preferred) {
  const track = DAILY_TRACKS.find((t) => t.id === preferred) || DAILY_TRACKS[0];
  return { track: track.id, label: track.label, line: `今天去${track.label} · ${track.hint}` };
}
// 主题纪念与创作素材
export function themeToken(kind) {
  const map = { daily: '每日纪念章', signin: '签到小卡', weekly: '纪念贴纸' };
  return { id: 'token:' + kind, name: map[kind] || '纪念素材', use: '集齐四枚拼出本周明信片' };
}
