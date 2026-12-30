// 无尽营业与三选一强化 · 规则层
//
// 只做纯数据与纯函数：不读 DOM、不碰 S、不写存档、不读时钟。
// 所有数值都只喂给「本局」的 MiniGame 实例（this.plan / this.perks），
// 永久存档里只留一行「解锁过哪些组合」的字符串键（S.live.endlessKeys），不留任何数值。
export const ENDLESS_VERSION = 1;

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '');
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ——— 1) 两种改变分工的组合（本局生效，不进永久数值）———
export const ENDLESS_PLANS = Object.freeze([
  Object.freeze({
    id: 'duo', name: '高峰班', tone: '#e9a520', risk: 'high',
    line: '每分钟再加 12%，最高 60%。',
    short: '收入 +15% · 失误扣 2 心',
    income: 1.15, lives: 0, pressure: 1.05, missCost: 2, assist: 'momo',
  }),
  Object.freeze({
    id: 'solo', name: '悠闲班', tone: '#7fc4f5', risk: 'low',
    line: '每分钟再加 4%，最高 25%。',
    short: '收入 -10% · 开局多 1 心',
    income: 0.9, lives: 1, pressure: 0.92, missCost: 1, assist: 'none',
  }),
]);
export const planOf = (id) => ENDLESS_PLANS.find((p) => p.id === id) || ENDLESS_PLANS[0];
// 副手专长：开局一次明确的取舍（5）
export const ENDLESS_ASSISTS = Object.freeze([
  Object.freeze({ id: 'momo', name: '大喵帮忙', line: '每轮强化收入 +6%，上限 30%' }),
  Object.freeze({ id: 'none', name: '自己来', line: '开局再多 1 颗爱心' }),
]);
export const assistOf = (id) => ENDLESS_ASSISTS.find((a) => a.id === id) || ENDLESS_ASSISTS[0];

// ——— 3)+7) 压力源轮流与特殊营业波次 ———
// 每 36 秒换一个波次，客流 / 复杂度 / 资源 / 喘口气 轮流当压力源，不是一路同速叠压。
export const ENDLESS_WAVES = Object.freeze([
  Object.freeze({ id: 'crowd', name: '客流潮', tone: '#ff8fb1', pressure: 1.18, line: '节奏加快 18%，先接待等得最久的客人。' }),
  Object.freeze({ id: 'complex', name: '复杂订单潮', tone: '#a58bea', pressure: 1.12, line: '节奏加快 12%，先做快到时的单。' }),
  Object.freeze({ id: 'resource', name: '补给紧张', tone: '#6fcf9f', pressure: 1.1, line: '节奏加快 10%，留点空当补给。' }),
  Object.freeze({ id: 'calm', name: '喘口气', tone: '#7fc4f5', pressure: 0.88, line: '节奏放慢 12%，正好整理手边。' }),
]);
export const WAVE_SECONDS = 36;
export const waveIndexAt = (elapsed) => Math.max(0, Math.floor((Number(elapsed) || 0) / WAVE_SECONDS)) % ENDLESS_WAVES.length;
export const waveAt = (elapsed) => {
  const index = waveIndexAt(elapsed);
  const secondsIn = (Number(elapsed) || 0) % WAVE_SECONDS;
  return { ...ENDLESS_WAVES[index], index, left: Math.max(0, Math.ceil(WAVE_SECONDS - secondsIn)) };
};

// ——— 3) 压力合成：基础递增 × 本局组合 × 当前波次 ———
export function planPressure({ elapsed = 0, plan = 'duo', slow = false } = {}) {
  const base = 1 + Math.min(elapsed, 360) / 150;
  const wave = waveAt(elapsed);
  const value = base * planOf(plan).pressure * wave.pressure * (slow ? 0.8 : 1);
  return { value, base, wave, plan: planOf(plan).id };
}

// ——— 8) 低/高风险路线的收益区分 ———
export function planRisk({ plan = 'duo', elapsed = 0, score = 0 } = {}) {
  const picked = planOf(plan);
  const minutes = Math.max(0, elapsed) / 60;
  if (picked.risk === 'high') {
    // 时间加成按实际营业秒数连续计算，打烊入账时统一取整。
    const mult = 1 + Math.min(0.6, minutes * 0.12);
    return { route: 'high', mult, line: `高风险路线：已撑 ${minutes.toFixed(1)} 分钟，本局结算 ×${mult.toFixed(2)}` };
  }
  const mult = 1 + Math.min(0.25, minutes * 0.04);
  return { route: 'low', mult, line: `稳健路线：${minutes.toFixed(1)} 分钟，结算 ×${mult.toFixed(2)}（不随失误清零）` };
}

// ——— 2) 当前瓶颈：告诉玩家"现在最该补什么"，而不是只看一句描述 ———
export function planBottleneck({ lives = 3, maxLives = 3, combo = 0, misses = 0, elapsed = 0, score = 0, plan = 'duo' } = {}) {
  const picked = planOf(plan);
  if (lives <= 1) return { kind: 'lives', title: '爱心见底', line: '先补容错：定心丸或回一口气，别再赌连击。' };
  if (misses >= 3 && combo === 0) return { kind: 'miss', title: '连击一直断', line: '先解决节奏：慢一点或连击护符，比加收入划算。' };
  if (elapsed > 60 && score < 40) return { kind: 'income', title: '收入起不来', line: '该补产出：金手指或利滚利，把每分钟收益抬起来。' };
  if (picked.risk === 'high' && lives === maxLives) return { kind: 'push', title: '还有余量', line: '满血又稳：可以继续押高风险路线，撑久一点。' };
  return { kind: 'ok', title: '暂时稳', line: '没有明显短板，按想走的流派挑。' };
}

// 三选一与实际生效用同一组曲线。一次性道具按剩余次数判断，不能按历史领取数排除。
export const fullShelfInterval = (rank) => Math.max(1, 5 - rank);
export const threadPerfectCount = (rank) => Math.max(10, 25 - rank * 5);
export const heatWindowFactor = (rank) => Math.min(1.6, Math.pow(1.2, rank));
export const cheerFraction = (rank) => Math.min(1, 0.12 * rank);
export const clawAfterUpgrade = (size) => Math.min(1, size * 1.2);

const rankValues = {
  fullshelf: fullShelfInterval,
  goldthread: threadPerfectCount,
  evenheat: heatWindowFactor,
  chatter: cheerFraction,
};

function hasWaitingGuests({ customers, orders }) {
  const needsPatience = (c) => c?.state === 'wait' && (c.patience < c.max || c.pat < c.patMax);
  return !!(customers?.some(needsPatience) || orders?.some((o) => o && o.patience < o.max));
}

const canUseNow = {
  heal: (g) => g.lives < g.maxLives,
  shield: (g) => !g.shield,
  combo: (g) => !g.comboGuard,
  interest: (g) => !g.perks?.interest,
  bigbar: (g) => g.barH < clawAfterUpgrade(g.barH),
  lure: (g) => g.lure < 3,
  patient: hasWaitingGuests,
};

export function canOfferPerk(id, state) {
  if (!state) return true;
  if (canUseNow[id]) return canUseNow[id](state);
  const value = rankValues[id];
  const rank = state.perks?.[id] || 0;
  return !value || value(rank + 1) !== value(rank);
}

const pct = (rate) => Math.round(rate * 100) + '%';
const perkPreviews = {
  heal: (g) => `爱心 ${g.lives} → ${Math.min(g.lives + 1, g.maxLives)}，上限 ${g.maxLives}`,
  bigbar: (g) => `抓钩范围和牵引力 +${pct(clawAfterUpgrade(g.barH) / g.barH - 1)}${clawAfterUpgrade(g.barH) === 1 ? '，本次升满' : ''}`,
  lure: (g) => `香饵 ${g.lure} → 3 钩，引来高价大鱼`,
  chestmap: (_, n) => n >= 3 ? '马上浮出宝箱和星钻，后续每波加成已满' : '马上浮出宝箱和星钻，后续每波再多一份',
  fullshelf: (_, n) => `每送出 ${fullShelfInterval(n + 1)} 单补满甜点架`,
  goldthread: (_, n) => `连续 ${threadPerfectCount(n + 1)} 次完美判定回 1 颗心`,
  chatter: (_, n) => `每送对一单，其他客人耐心回复 ${pct(cheerFraction(n + 1))}`,
  longtail: (_, n) => `长针收尾得分 ×${n + 1} → ×${n + 2}`,
  evenheat: (_, n) => `金黄区间倍率 ${pct(heatWindowFactor(n))} → ${pct(heatWindowFactor(n + 1))}`,
  petal: (_, n) => `每次消除，采到的花各多算 ${n + 1} 朵`,
};

export function perkPreview(perk, state) {
  const preview = perkPreviews[perk.id];
  return state && preview ? preview(state, state.perks?.[perk.id] || 0) : perk.desc;
}

const priorityPicks = {
  lives: ['shield', 'heal', 'goldthread', 'slow'],
  miss: ['slow', 'combo', 'patient', 'wide', 'evenheat'],
  income: ['gold', 'interest', 'longtail', 'lure', 'chestmap'],
};

export function perkAdvice(need, choices) {
  const priorities = priorityPicks[need.kind];
  if (!priorities) return need.line;
  const pick = priorities.map((id) => choices.find((p) => p.id === id)).find(Boolean);
  if (pick) return `这轮可选「${pick.name}」`;
  if (need.kind === 'lives') return '这轮没有回心或护盾，先求稳';
  return '先用本店专属强化稳住节奏';
}

// ——— 4) 本局已经成形的玩法方向 ———
const PERK_TAG = {
  shield: 'calm', heal: 'calm', patient: 'calm', combo: 'calm',
  gold: 'money', interest: 'money', lure: 'money',
  slow: 'pace', restock: 'pace', wide: 'pace', bigbar: 'pace', seedrain: 'pace',
  chatter: 'calm', vase: 'calm', goldthread: 'calm', evenheat: 'calm', fuse: 'calm',
  longtail: 'money', chestmap: 'money',
  fullshelf: 'pace', petal: 'pace', fastbake: 'pace', quickhands: 'pace',
};
export function planArchetype(perks = {}, picked = []) {
  const counts = { money: 0, calm: 0, pace: 0 };
  for (const id of picked) {
    const tag = PERK_TAG[id];
    if (tag) counts[tag]++;
  }
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  if (!top || top[1] === 0) return { id: 'none', name: '还没成形', line: '再选一两次就能看出方向。', counts };
  const names = { money: '收入流', calm: '容错流', pace: '节奏流' };
  const lines = {
    money: '偏重提高产出，留意剩余爱心。',
    calm: '偏重保护爱心和连击。',
    pace: '偏重调整节奏和操作难度。',
  };
  return { id: top[0], name: names[top[0]], line: lines[top[0]], counts, perkCount: picked.length };
}

// ——— 5) 副手专长的实际收益（一次明确选择，本局有效）———
export function assistEffect({ assist = 'none', perks = {}, perkRounds } = {}) {
  if (assist === 'none') return { incomePerPick: 0, bonusLives: 1, income: 1, line: '自己来 · 开局多 1 心' };
  // 同一强化可以重复选，只统计已经落在本局的层数，打开选项或取消不会产生收入。
  const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
  const rounds = perkRounds === undefined
    ? Object.values(perks).reduce((sum, n) => sum + count(n), 0)
    : count(perkRounds);
  const pct = Math.min(30, rounds * 6);
  return { incomePerPick: 0.06, bonusLives: 0, income: 1 + pct / 100, line: `大喵补货 ${rounds} 轮 · 收入 +${pct}%` };
}

// ——— 6) 最后一段失误时间线 ———
export function planFailureTimeline(log = [], limit = 5) {
  const list = (Array.isArray(log) ? log : []).filter((e) => plain(e) && Number.isFinite(e.t)).slice(-limit);
  if (!list.length) return { count: 0, line: '这一局没有记录到失误。', rows: [] };
  const rows = list.map((e) => ({
    at: `${Math.floor(e.t / 60)}:${String(Math.floor(e.t) % 60).padStart(2, '0')}`,
    why: text(e.why, 24) || '漏单',
  }));
  return { count: rows.length, line: `最后 ${rows.length} 次失误：${rows.map((r) => `${r.at} ${r.why}`).join('；')}`, rows };
}

// 小票上的纪念插画名不表示交付、获赠或持有过特定物品。
const KEEPSAKES = {
  cafe: ['杯底余温', '午后小憩', '街角咖啡香'],
  bakery: ['炉火微光', '麦香小路', '面包店的清晨'],
  flower: ['窗台春色', '花影摇曳', '开满花的信'],
  tailor: ['织机小调', '金线流光', '舞台谢幕'],
  fish: ['微风入湾', '涟漪倒影', '潮汐相伴'],
  bistro: ['烟火人间', '巷口暖灯', '今晚好味道'],
};
export function planKeepsakes({ shop = 'cafe', score = 0, elapsed = 0 } = {}) {
  const pool = KEEPSAKES[shop] || KEEPSAKES.cafe;
  const count = score >= 200 || elapsed >= 180 ? 3 : score >= 80 || elapsed >= 90 ? 2 : 1;
  const items = pool.slice(0, count);
  return {
    items, count,
    line: count === 1 ? `打烊也有成果：${items[0]}留在了店里。` : `打烊也有成果：${items.join('、')}都留在了店里。`,
    note: '代表作只在结算里出现，折算成一句记录，不改营业额。',
  };
}

// ——— 10) 长期回访：收藏解锁过的组合与完成过的阶段（不要求打卡）———
export function planCollection(seen = {}, { plan = 'duo', stage = 0, wave = '' } = {}) {
  const keys = plain(seen) ? seen : {};
  const combos = ENDLESS_PLANS.map(p => 'plan:' + p.id).filter(key => keys[key] === 1);
  const stages = ENDLESS_WAVES.map(w => 'wave:' + w.id).filter(key => keys[key] === 1);
  const next = { [`plan:${planOf(plan).id}`]: 1 };
  if (ENDLESS_WAVES.some(w => w.id === wave)) next[`wave:${wave}`] = 1;
  if (stage > 0) next[`stage:${stage}`] = 1;
  return {
    combos, stages,
    add: next,
    line: combos.length ? `已经玩过 ${combos.length} 种分工组合` : '还没试过另一种分工',
    note: '只记"玩过哪些"，不记数值、不需要每天来一次。',
  };
}
// 可选字段：S.live.endlessKeys（只有字符串键，无数值）
export function normalizeEndlessKeys(raw) {
  if (!plain(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!text(key, 24) || key.length > 24) continue;
    if (!/^(plan|wave|stage):[a-z0-9_:-]+$/i.test(key)) continue;
    if (value !== 1) continue;
    out[key] = 1;
  }
  return out;
}
export const ENDLESS_ITEM_COUNT = 10;
