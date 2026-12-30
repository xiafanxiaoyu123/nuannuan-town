// 共享内容定义：保持稳定 ID 与原有数值；运行时玩家进度由 core/state.js 管理。
import { completedShifts } from './shift-progress.js';
import { ranchSupply } from './ranch-life.js';
// ——— 店铺（小游戏）———
export const SHOPS = {
  cafe: {
    id: 'cafe', name: '甜心咖啡屋', style: 'sweet', color: '#ff9fbd',
    tagline: '记住每位客人的口味，在耐心耗尽前把甜点端上桌。',
    how: ['甜点会自动补货，点一下放进托盘', '点击客人或气泡上菜（Q / W / E）', '备货有限，别让热门甜点断货'],
    upgrade: [600, 1500, 3200, 6000],
  },
  flower: {
    id: 'flower', name: '花语小筑', style: 'fresh', color: '#8fd9a8',
    tagline: '交换相邻花朵，凑成三朵同色花。照着客人的心愿单收集花材。',
    how: ['点选或拖动相邻两朵花，横竖连成三朵同色花即可采下', '四连结出能清整排的条纹花束，拐角五连合成花篮，直线五连绽放七彩花冠', '手动三连交单，工具备好的花束每份另加 12 分。金剪能除草，春风能重排'],
    upgrade: [600, 1500, 3200, 6000],
  },
  tailor: {
    id: 'tailor', name: '星梦裁缝铺', style: 'elegant', color: '#b9a4f2',
    tagline: '跟着节拍踩下缝纫机，纽扣滑到针下的瞬间就是最佳时机。',
    how: ['四列从左到右按 D / F / J / K，也可按 ← / ↓ / ↑ / →', '手机点对应布料列或下方纽扣，长针脚持续按住', '纽扣落到下方判定线时按下，踩准节拍获得 Perfect'],
    upgrade: [600, 1500, 3200, 6000],
  },
};
SHOPS.fish = {
  id: 'fish', name: '悠然钓场', style: 'cool', color: '#7fc4f5',
  tagline: '看准摆动锚钩角度一键抛钩，抓取水下可视游鱼、珍珠宝箱与深海星钻。',
  how: ['看准摆动锚钩角度一键抛钩（空格 / E / 点击画面）', '抓取水下可视游鱼、沉船珍珠宝箱与深海星钻赢取高额赏金', '巧用大力卷线器加速拉起大货，抓到沉重礁石可用爆竹剪线脱困'],
  upgrade: [600, 1500, 3200, 6000],
};
SHOPS.bakery = {
  id: 'bakery', name: '麦香面包房', style: 'sweet', color: '#f6a56b',
  tagline: '小满终于有了自己的店。看准火候把面包取出来，烤过头可就焦了。',
  how: ['点面团入炉，金色区间及时取出', '面包先放展示架，点客人交付订单', 'Lv.2/3解锁面包，Lv.4加烤炉，Lv.5加宽金色区间'],
  upgrade: [600, 1500, 3200, 6000],
};
SHOPS.bistro = {
  id: 'bistro', name: '奇妙料理屋', style: 'cool', color: '#ff7657',
  tagline: '备菜、切配、看火、装盘与洗碗！和搭档或大喵副厨隔空抛投食材，挑战胡闹厨房式协作狂欢。',
  how: [
    'WASD 走近食材箱按空格拿取 → 放案板长按 E 切配 → 下锅或入炉烹煮',
    '拿净盘装熟菜，送到出餐口按空格交单。有水槽的厨房，记得长按 E 洗净脏盘',
    '关卡模式两位厨师同屏跑动分工（1P WASD+空格/E/R · 2P 方向键+回车/右Shift/,/.）；无尽模式直接点拖 3D 工位并配合胶囊店务蓝图冲分！',
  ],
  upgrade: [600, 1500, 3200, 6000],
};
export const SHOP_MAX_LV = 5;
// 通用关卡倍率用于没有单店曲线的玩法。
export const MAX_STAGE = 12;
export const stageScale = (stage) => 0.7 + (stage - 1) * 0.09;
export const shopMult = (lv) => 1 + (lv - 1) * 0.28;

// 只列本级新增的玩法。单纯提高收入的等级沿用倍率说明。
const UPGRADE_BENEFITS = {
  cafe: { 2: '菜单增至 4 款，补货更快。', 3: '菜单增至 5 款，补货更快。', 4: '菜单增至 6 款，补货更快。', 5: '补货和冲泡更快，客流也更密。' },
  flower: { 3: '第 3 关会更早出现全部花色。' },
  tailor: { 2: '无尽曲谱有机会出现双键和弦。', 3: '无尽曲谱的起始节奏更密。', 5: '无尽曲谱更早进入高难段。' },
  bakery: { 2: '解锁法棍。', 3: '解锁草莓卷。', 4: '增加第 4 台烤炉。', 5: '出炉的金色区间变宽。' },
  bistro: { 2: '无尽模式解锁黄金鲜虾烩饭。', 4: '无尽模式解锁海陆双拼大餐，开局自带智能锅。' },
};

export function shopUpgradeOffer(id, lv, cost, balance) {
  const next = lv + 1, list = SHOPS[id].upgrade[lv - 1];
  const effect = id === 'fish' ? '用鱼饵更容易引来高价鱼。' : UPGRADE_BENEFITS[id]?.[next] || '';
  const savings = list > cost ? `套装已省 ${list - cost}，` : '';
  const income = `营业收入 ×${shopMult(lv).toFixed(2)} → ×${shopMult(next).toFixed(2)}。`;
  return {
    title: `${SHOPS[id].name} · 升到 Lv.${next}？`,
    message: `${income}${effect}${savings}扣款后余 ${balance - cost} 噗灵（未计奖励）。`,
    action: `支付 ${cost} 噗灵`,
  };
}

// 只对打烊收入折算一次。关内活动、评级与历史关卡回顾使用原始分。
export const SHOP_PAYOUT = Object.freeze({ cafe:.34, flower:.32, bakery:.32, fish:.18, tailor:.35, bistro:2.55 });

// 第 1、6、12 关对应初遇、熟悉、精通三档实玩节奏。首关一星保留短教学门槛。
// 各店客流上限不同，目标需分店插值。
const SCORE_STEPS = {
  cafe:   [[30,530,900], [230,630,960], [450,790,1110]],
  flower: [[42,930,1320],[175,580,1340],[260,730,1370]],
  bakery: [[40,650,1090],[300,935,1470],[520,1270,1760]],
  fish:   [[28,950,1700],[400,1520,2520],[800,2110,3550]]
};
export function shopStarTargets(id, stage, defaults=STAR_BASE) {
  const bands = SCORE_STEPS[id];
  if (!bands) return defaults.map(v=>Math.round(v*(stage ? stageScale(stage) : 1)));
  const n = Math.max(1, Math.min(MAX_STAGE, stage || 6));
  const part = n<=6 ? 0 : 1;
  const fraction = n<=6 ? (n-1)/5 : (n-6)/6;
  return bands[part].map((low,i)=>Math.round(low+(bands[part+1][i]-low)*fraction));
}

// ═══════════ 专项「店铺关卡与星级成长」10 项：纯数据 + 纯函数，不改星级写入 ═══════════
// 只读 S.shops[id]；新增内容统一放可选字段（records / variants / challenges / story），读取侧裁剪。
const fmtNum = (value) => Number(value || 0).toLocaleString('zh-CN');
// 六店名称兜底：bakery / bistro 由 data.js 追加，这里只用于文案，不重复定义玩法。
export const SHOP_NAMES = Object.freeze({
  cafe: '甜心咖啡屋', flower: '花语小筑', tailor: '星梦裁缝铺',
  fish: '悠然钓场', bakery: '麦香面包房', bistro: '奇妙料理屋',
});

// 技巧关由该关实得星级认定。练习建议不伪装成未被追踪的硬门槛。
export const SKILL_GOALS = Object.freeze({
  cafe: Object.freeze({ stage: 5, name: '四桌茶会', target: '先开饮品机，趁冲泡时拿甜点，再按桌上菜', check: '拿到 2 星' }),
  flower: Object.freeze({ stage: 7, name: '晨露花篮', target: '先找带晨露的花，攒满花露再对准心愿单清色', check: '拿到 2 星' }),
  tailor: Object.freeze({ stage: 9, name: '一线到底', target: '长针脚按到线尾，留一手补针救急', check: '拿到 2 星' }),
  fish: Object.freeze({ stage: 6, name: '海湾收获', target: '优先捞宝箱，等锚钩回到船上再收蟹笼', check: '拿到 2 星' }),
  bakery: Object.freeze({ stage: 8, name: '双馅品鉴', target: '在金色区间出炉，给展示架上的面包注馅再交单', check: '拿到 2 星' }),
  bistro: Object.freeze({ stage: 10, name: '主厨宴席', target: '用传送带送菜。冰面提前转向，熟锅优先装盘', check: '拿到 2 星' }),
});
export function skillGoal(id, st) {
  const goal = SKILL_GOALS[id];
  if (!goal) return null;
  const stars = Number((st?.stars || {})[goal.stage]) || 0;
  return {
    ...goal, stars, done: stars >= 2,
    line: stars >= 2 ? `技巧目标已达成 · ${goal.name}（第 ${goal.stage} 关 ${stars} 星）` : `技巧目标 · 第 ${goal.stage} 关拿到 2 星。试试${goal.target}`,
  };
}

// 2/3) 阶段教学与小节差异：「本关新学什么」「和上一关哪里不同」
export const STAGE_PHASES = Object.freeze([
  Object.freeze({ from: 1, to: 3, name: '上手', learn: '先把基础动作做顺：不漏单、不超时。', delta: '第 1–3 关只考基本功，节奏慢，允许试错。' }),
  Object.freeze({ from: 4, to: 6, name: '客流', learn: '客流变密，学会把相似订单排在一起。', delta: '第 4 关起客人常在同一时段扎堆，先做同款。' }),
  Object.freeze({ from: 7, to: 9, name: '组合', learn: '一单里出现组合要求，先拆步骤再动手。', delta: '第 7 关起订单带组合条件，看清再下料。' }),
  Object.freeze({ from: 10, to: 12, name: '收尾', learn: '最后三关拼稳定，不是手速。', delta: '第 10 关起失误更贵：宁可少做一单也别打翻。' }),
]);
export const stagePhase = (stage) => STAGE_PHASES.find(phase => stage >= phase.from && stage <= phase.to) || STAGE_PHASES[0];

const STAGE_PRACTICE = {
  cafe: ['点饮品机冲泡，外圈变金再点一次取杯，配齐了点客人上桌。', '排好急单，用饼干罐留出冲泡时间。', '留意外圈的金色段，连出两杯好拉花。', '外带单件快取，堂食优先照顾快离席的客人。'],
  flower: ['先看心愿单的颜色，再从棋盘底部连三朵。', '在杂草旁边三消，留金剪救角落。', '留一朵特效花，等相邻特效凑齐再交换。', '五朵排直线做花冠，换到订单缺的颜色。'],
  tailor: ['先看判定线，长针按到线尾。', '长短针交错时先按住长针，再接邻轨。', '双手分轨，副歌前留好金梭。', '密集段用接力保连击，空拍时松手。'],
  fish: ['顺着钩子摆向，瞄准浅水游鱼的前方。', '先划到目标上方，找准空隙再抛钩。', '用声呐聚鱼，卷线提速留给重物。', '先避开浅层杂物，留爆竹救失手的深钩。'],
  bakery: ['选两种面包，在金色区间出炉。', '用刚出炉的余温接下一批，预订单留好货。', '注馅和糖霜可以叠加，先看订单偏好再动手。', '错开各炉入炉时间，先交成品再腾展示架。'],
  bistro: ['三份同种切料煮成一锅，用净盘送出。', '把食材放在中间台面，两边厨师接力。', '备好净盘再开火，灶台冒烟先救锅。', '把长工序先开起来，等锅时准备下一道菜。'],
};

// 进阶操作分步解锁：第 1 关只留核心操作（STAGE_PHASES「上手」），之后按「到过的最高关」逐个出现，无尽全部开放。
// sel 是该店局内 HUD 的按钮选择器；面包房第 1 关没有局内进阶键，不在表里。
export const SHOP_STAGE_TOOLS = Object.freeze({
  cafe: Object.freeze([
    // 计划（今日风味 / AI 策略）第 1 关不出现，开局也不自动展开
    { key: 'plan', stage: 2, sel: '[data-cafe-plan-toggle], [data-cafe-plan-summary]', intro: '新功能 · 计划：开店前挑今日风味、定好搭档先送谁' },
    { key: 'topping', stage: 2, sel: '[data-cafe-topping]', intro: '新操作 · 酱瓶：先取餐进托盘，再点架子上的酱瓶，小费 +20%' },
    { key: 'driveThru', stage: 3, sel: '[data-cafe-drivethru]', intro: '新操作 · 快闪小车：托盘里有冲好的饮品时点小车，额外加分加金币' },
    { key: 'cheer', stage: 4, sel: '[data-cafe-cheer]', intro: '新操作 · 饼干罐：客人等急了点一下，全场恢复耐心，每局两块' },
  ]),
  flower: Object.freeze([
    { key: 'shuffle', stage: 2, sel: '[data-fl-booster="shuffle"]', intro: '新道具 · 春风：盘面卡住时洗一次牌，还会送条纹花' },
    { key: 'shovel', stage: 3, sel: '[data-fl-booster="shovel"]', intro: '新道具 · 金剪：点选 3×3 一起清掉，也能剪杂草' },
    { key: 'rainbow', stage: 4, sel: '[data-fl-booster="rainbow"]', intro: '花露先清同色，配齐后再做三连交单' },
  ]),
  // 第 5 关课名即「金梭压脚」
  tailor: Object.freeze([
    { key: 'relay', stage: 2, sel: '[data-tailor-relay]', intro: '新操作 · 接力补针（R）：漏掉的针脚可以请搭档补回来' },
    { key: 'shuttle', stage: 5, sel: '[data-tailor-shuttle]', intro: '新操作 · 金梭压脚（V）：5 秒内 Good 自动修成 Perfect' },
  ]),
  // 收线时爆竹仍会按需自动使用，这里只管按钮
  fish: Object.freeze([
    { key: 'reelBoost', stage: 2, sel: '[data-fish-tackle="reel_boost"]', intro: '新道具 · 卷线提速：拉重物时点一下，收线快一半' },
    { key: 'scissors', stage: 3, sel: '[data-fish-tackle="scissors"]', intro: '新道具 · 爆竹：钩到靴子石头时秒断，省下收线时间' },
    { key: 'magnet', stage: 4, sel: '[data-fish-bobber]', intro: '新道具 · 磁铁浮标：收线路上顺手吸走宝物' },
    { key: 'clover', stage: 5, sel: '[data-fish-tackle="clover"]', intro: '新道具 · 升星四叶草：这一钩捞到的秘宝价值更高' },
    { key: 'crabPot', stage: 6, sel: '[data-fish-crabpot]', intro: '新玩法 · 蟹笼：每抛一钩蟹笼 +1，攒满后点一下收一笼' },
    { key: 'partner', stage: 7, sel: '[data-fish-coop], [data-fish-ai]', intro: '新玩法 · 声呐副手：搭档帮你聚鱼或稳住重物，可切换策略' },
  ]),
  // 联机时由主厨的关卡进度决定是否可以送糖。
  bistro: Object.freeze([
    { key: 'candy', stage: 2, sel: '[data-kr-candy]', intro: '点菜票选客人，再按「送糖」或 C 恢复耐心。没选票时先照顾最着急的客人。' },
  ]),
});

// cleared 为该店已通过的最高关；返回本局锁住的操作与需要提示的新操作（刚好第一次来到解锁关）。
export function stageToolState(tools = [], { stage = 1, cleared = 0, endless = false } = {}) {
  if (endless) return { locked: new Set(), intros: [] };
  const reached = Math.max(stage || 1, cleared || 0);
  return {
    locked: new Set(tools.filter((tool) => reached < tool.stage).map((tool) => tool.key)),
    intros: tools.filter((tool) => stage === tool.stage && (cleared || 0) < tool.stage),
  };
}

// 整局第一次打工：自由试玩除外，全局与本店都还没营业过
export function firstShiftEver(state, shopId, { localPlay = false } = {}) {
  return !localPlay && (state?.stats?.plays || 0) === 0 && completedShifts(state, shopId) === 0;
}
export function stageBrief(id, stage) {
  const phase = stagePhase(stage), name = SHOP_NAMES[id] || SHOPS[id]?.name || id;
  const index = STAGE_PHASES.indexOf(phase);
  const learn = STAGE_PRACTICE[id]?.[index] || phase.learn;
  const delta = index ? `第 ${phase.from} 关起，${learn}` : learn;
  return { phase: phase.name, learn, delta, line: `${name} 第 ${stage} 关 · ${phase.name}段` };
}

// 4) 首次失败后的定向诊断
export const STAR_BASE = Object.freeze([100, 220, 360]);
export const starTargets = (stage) => STAR_BASE.map(value => Math.round(value * stageScale(stage)));
export function shopStageReview(run) {
  const { stage, score, starAt } = run || {};
  if (!Number.isSafeInteger(stage) || stage < 1 || stage > MAX_STAGE) return null;
  if (!Number.isSafeInteger(score) || score < 0 || !Array.isArray(starAt) || starAt.length !== 3) return null;
  if (![...starAt].every((n, i) => Number.isSafeInteger(n) && n > (i ? starAt[i - 1] : 0))) return null;
  return { stage, score, starAt: [...starAt] };
}
export function stageDiagnosis(id, st, stage) {
  const stars = Number(st?.stars?.[stage]) || 0;
  if (stars >= 3) return { kind: 'done', line: '这一关三星已经拿满，可以换下一关或试主题变体。' };
  // best 是含倍率的全店营收，可能来自无尽局。只能用同关的原始分数与当局门槛计算差距。
  const last = shopStageReview(st?.lastReview);
  if (!last || last.stage !== stage) return stars
    ? { kind: 'retry', line: `本关已拿 ${stars} 星。再试一次，冲刺第 ${stars + 1} 星。` }
    : { kind: 'start', line: '先完成这一关，打烊后这里会记录离下一颗星还有多远。' };
  const need = last.starAt[stars], gap = need - last.score;
  if (gap <= 0) return { kind: 'retry', line: `上次原始得分 ${fmtNum(last.score)}，达到了 ${stars + 1} 星线。` };
  const head = `上次 ${fmtNum(last.score)}/${fmtNum(need)}，距 ${stars + 1} 星`;
  const ratio = last.score / need;
  if (ratio < 0.6) return { kind: 'basics', line: `${head}还差 ${fmtNum(gap)} 分。${stageBrief(id, 1).learn}` };
  if (ratio < 0.85) return { kind: 'pace', line: `${head}还差 ${fmtNum(gap)} 分。${stageBrief(id, stage).learn}` };
  return { kind: 'edge', line: `${head}只差 ${fmtNum(gap)} 分。稳住最后几秒！` };
}

// 5) 成绩页保留不受等级/穿搭倍率放大的基本表现
export function basicPerformance(st, lv) {
  const level = Math.max(1, Math.min(SHOP_MAX_LV, Number(lv) || 1)), mult = shopMult(level);
  const best = Number(st?.best) || 0, endBest = Number(st?.endBest) || 0;
  return {
    mult, best, endBest,
    basicBest: Math.round(best / mult), basicEndBest: Math.round(endBest / mult),
    line: `基本表现 · 按当前 Lv.${level} 倍率 ×${mult.toFixed(2)} 折算历史营收，含其他加成。全店 ${fmtNum(Math.round(best / mult))} · 无尽 ${fmtNum(Math.round(endBest / mult))}`,
  };
}

// 6) 自选个人纪录：玩家自己在面板上记，不自动评分
export const RECORD_SLOTS = Object.freeze([
  Object.freeze({ id: 'fastest', name: '最快完整订单' }),
  Object.freeze({ id: 'steadiest', name: '最稳一次操作' }),
  Object.freeze({ id: 'cleanest', name: '最少失误的一局' }),
]);
export function shopRecords(st) {
  const raw = st?.records && typeof st.records === 'object' ? st.records : {};
  return RECORD_SLOTS.map(slot => {
    const item = raw[slot.id];
    const ok = !!(item && typeof item === 'object' && typeof item.note === 'string' && item.note);
    return { ...slot, note: ok ? item.note.slice(0, 40) : '', day: ok ? String(item.day || '').slice(0, 10) : '', filled: ok };
  });
}

// 7) 主题只改变本局的操作取舍。印章记录与星级、营收、实物掉落彼此独立。
const theme = (id, name, note, label, target, goal, rules) =>
  Object.freeze({ id, name, note, label, target, goal, ...rules });
export const SHOP_VARIANTS = Object.freeze({
  cafe: Object.freeze([
    theme('morning', '清晨赶班', '饮品客结伴到店，等不了太久', '快送', 4, '耐心还剩一半时送达 4 单', { patience: 0.8, pace: 0.95 }),
    theme('rain', '雨天慢座', '慢享现冲热饮，取杯别错过金色时机', '拉花', 2, '送出 2 单黄金拉花', { patience: 1.2, pace: 1.14 }),
  ]),
  flower: Object.freeze([
    theme('wedding', '婚礼花束', '每束都需要粉玫瑰和雏菊', '双色花束', 2, '交付 2 束玫瑰雏菊花礼'),
    theme('window', '橱窗小样', '收单色花束，橱窗要凑齐不同花色', '花色', 3, '交付 3 种不同颜色的花束'),
  ]),
  tailor: Object.freeze([
    theme('rush', '急单改衣', '纽扣更快滑到判定线，节拍不变', '手缝', 12, '亲手命中 12 枚纽扣', { lead: 0.54 }),
    theme('gown', '礼服定做', '纽扣提前出现，瞄准判定线下针', '精准', 6, '亲手打出 6 次 Perfect', { lead: 0.95 }),
  ]),
  fish: Object.freeze([
    theme('deep', '深海寻宝', '深水重物更沉，先划船找准空隙', '深海', 2, '钩起 2 条深水鱼或海底珍宝'),
    theme('shallow', '浅海轻抓', '浅水鱼游得更快，卷线更轻', '浅水鱼', 3, '钩起 3 条浅水鱼'),
  ]),
  bakery: Object.freeze([
    theme('fair', '集市出炉', '客人只买双份同款，留两格上架', '双份', 2, '交付 2 单双份同款面包'),
    theme('custom', '夹心定制', '每单指定糖霜，注馅后再交付', '定制', 2, '交付 2 单糖霜对味的夹心面包'),
  ]),
  bistro: Object.freeze([
    theme('date', '双人晚餐', '每桌同时点两道菜，交错备料', '最佳桌', 2, '亲手参与并按时上齐同桌 2 道菜'),
    theme('rush', '午市爆单', '每桌连下三单，优先开火备盘', '最佳桌', 3, '亲手参与并按时上齐同桌 3 道菜'),
  ]),
});
export function shopVariants(id, st) {
  const seen = new Set(Array.isArray(st?.variants) ? st.variants.slice(0, 12) : []);
  if (!Array.isArray(SHOP_VARIANTS[id])) return [];
  return SHOP_VARIANTS[id].map(variant => ({
    ...variant, used: seen.has(variant.id), mastered: seen.has('seal:' + variant.id),
  }));
}

// 旧档里的纯 id 只代表参与过，不能据此补发印章。只有打烊才记下本次参与和达成。
export function shopShiftResult(id, st, { variant, count = 0, stars = 0 } = {}) {
  const selected = shopVariants(id, st).find(v => v.id === variant);
  if (!selected) return null;
  const progress = Number.isSafeInteger(count) ? Math.max(0, Math.min(selected.target, count)) : 0;
  const complete = progress === selected.target;
  const earned = complete && Number.isInteger(stars) && stars >= 1 && stars <= 3;
  const history = Array.isArray(st?.variants) ? st.variants.filter(x => typeof x === 'string') : [];
  const variants = new Set([selected.id]);
  if (earned || selected.mastered) variants.add('seal:' + selected.id);
  for (const entry of history) variants.add(entry);
  const verdict = earned ? (selected.mastered ? '再次达成' : '新印章') : complete ? '还需本关 1 星' : '再试一次';
  return { earned, variants: [...variants].slice(0, 12), line: [selected.name, `${selected.label} ${progress}/${selected.target} · ${verdict}`] };
}

// 8) 跨店工匠故事：按真实通关进度解锁，店内人物回应学到的东西
export const CRAFT_STORY = Object.freeze({
  cafe: Object.freeze([Object.freeze({ at: 3, who: '小满', text: '你现在端三杯不会洒了，比我第一次上工稳。' }), Object.freeze({ at: 6, who: '小满', text: '客流最密那阵你也没乱，我开始敢把炉子交给你看。' }), Object.freeze({ at: 9, who: '小满', text: '组合单你会拆步骤了，这是厨房里最值钱的本事。' }), Object.freeze({ at: 12, who: '小满', text: '十二关全过了。以后这家店的名字，你想怎么写都行。' })]),
  flower: Object.freeze([Object.freeze({ at: 3, who: '青禾', text: '你换花时已经会顺手连出四朵条纹花束了，花台清爽多了。' }), Object.freeze({ at: 6, who: '青禾', text: '杂草长出来的时候你懂得借旁消顺带清掉，手一点不乱。' }), Object.freeze({ at: 9, who: '青禾', text: '五朵连成的七彩花冠留到关键心愿单再绽放，你真懂配花。' }), Object.freeze({ at: 12, who: '青禾', text: '这间花房以后可以挂你的名字了。' })]),
  tailor: Object.freeze([Object.freeze({ at: 3, who: '阿絮', text: '长针脚你现在能连三段不断，手比上周稳。' }), Object.freeze({ at: 6, who: '阿絮', text: '急单里你也没乱剪，记住这个手感。' }), Object.freeze({ at: 9, who: '阿絮', text: '会看料子再下针，你已经像个裁缝了。' }), Object.freeze({ at: 12, who: '阿絮', text: '十二关之后，我没什么可教你的了。' })]),
  fish: Object.freeze([Object.freeze({ at: 3, who: '石头', text: '你现在看锚钩摆角已经会提前半拍出手了，游鱼跑不掉。' }), Object.freeze({ at: 6, who: '石头', text: '海底珍珠宝箱这么沉你也能借卷线器稳稳拉上来，好眼力。' }), Object.freeze({ at: 9, who: '石头', text: '碰到礁石懂得果断用爆竹剪线抢抓深海星钻，比我当年果决。' }), Object.freeze({ at: 12, who: '石头', text: '这片深海宝域你算是摸透了，剩下的交给海风吧。' })]),
  bakery: Object.freeze([Object.freeze({ at: 3, who: '小满', text: '火候不会骗人，你已经能听出炉子急不急。' }), Object.freeze({ at: 6, who: '小满', text: '批量出炉也不手忙脚乱了，好。' }), Object.freeze({ at: 9, who: '小满', text: '定制蛋糕的步骤你自己能排了。' }), Object.freeze({ at: 12, who: '小满', text: '这家面包房的招牌，可以写你的名字。' })]),
  bistro: Object.freeze([Object.freeze({ at: 3, who: '七弦', text: '脏盘回来的时候你也没乱，水槽这一步已经做顺了。' }), Object.freeze({ at: 6, who: '七弦', text: '漂流甲板会分开，你已经学会提前找落脚点。' }), Object.freeze({ at: 9, who: '七弦', text: '厨房改造时还能把手里的事做完，这才是稳定。' }), Object.freeze({ at: 12, who: '七弦', text: '双子浮桥盛宴也守住了，料理屋的夜晚交给你我放心。' })]),
});
export function craftStory(id, stage) {
  const entries = CRAFT_STORY[id] || [];
  const cleared = Number(stage) || 0;
  const unlocked = entries.filter(entry => cleared >= entry.at);
  const next = entries.find(entry => cleared < entry.at) || null;
  return { unlocked, next, left: next ? next.at - cleared : 0, line: next ? `再通 ${next.at - cleared} 关，${next.who} 会说说你学到的东西` : '工匠故事已全部解锁' };
}

// 9) 同关不同模式的成绩口径：明写 AI / 双人 / 辅助
export function modeSummary(st, settings = {}) {
  const duet = settings?.shopCoop === true;
  return {
    duet,
    label: duet ? '双人同屏（P1 + P2）' : '单人 + AI 搭档',
    assistant: duet ? '无 AI 代打' : 'AI 只做辅助，不会替你完成订单',
    line: `本店成绩口径：${duet ? '双人同屏' : '单人 + AI 搭档'}${duet ? '，无 AI 代打' : '，AI 只辅助不代打'}；最高 ${fmtNum(Number(st?.best) || 0)}`,
  };
}

// 10) 阶段挑战看已过关数，精通挑战逐关查星，不能用最高通关数替代每关成绩。
function challengePair(id, tag, name, need, note) {
  return Object.freeze([
    Object.freeze({ id: id + '-' + tag, name: `${name} · 通过第 ${need} 关`, need, note }),
    Object.freeze({ id: id + '-full', name: '全部 12 关各拿 2 星', need: MAX_STAGE, stars: 2, note: '优先回到星数不足的关卡' }),
  ]);
}
export const CHALLENGE_BOOK = Object.freeze({
  cafe: challengePair('cafe', 'no-up', '外带好手', 6, '趁客人进门先开饮品机'),
  flower: challengePair('flower', 'clean', '花礼匠人', 9, '留一颗七彩花冠给下一单'),
  tailor: challengePair('tailor', 'pin', '针脚如歌', 9, '长针脚按到线尾'),
  fish: challengePair('fish', 'dry', '海湾向导', 8, '看准游向，提前半拍出钩'),
  bakery: challengePair('bakery', 'gold', '金麦出炉', 8, '先烤好一炉，再上糖霜注馅'),
  bistro: challengePair('bistro', 'order', '宴席主厨', 10, '传菜和洗盘错峰完成'),
});
export function challengeBook(id, st) {
  const cleared = Number(st?.stage) || 0;
  const taken = Array.isArray(st?.challenges) ? st.challenges.filter(item => typeof item === 'string') : [];
  return (CHALLENGE_BOOK[id] || []).map(item => {
    const stages = Array.from({ length: item.need }, (_, i) => i + 1);
    const left = stages.filter(n => n > cleared || (item.stars && (st?.stars?.[n] || 0) < item.stars));
    return { ...item, done: !left.length, taken: taken.includes(item.id),
      progress: `${item.need - left.length}/${item.need} 关`, nextStage: left[0] || null };
  });
}

// 七大工坊跨店供应链闭环（C1）：上家完美通关后为下家注入临时供应链增益（不污染永久存档契约）
export const SHOP_SUPPLY_CHAIN = Object.freeze({
  flower: { to: 'cafe', name: '花露茶包', bonus: 0.08, desc: '为甜心咖啡屋提供「花露茶包」，下局营收 +8%' },
  cafe:   { to: 'bakery', name: '浓缩咖啡液', bonus: 0.08, desc: '为麦香面包房提供「浓缩咖啡液」，下局营收 +8%' },
  bakery: { to: 'bistro', name: '现烤法棍脆片', bonus: 0.08, desc: '为奇妙料理屋提供「现烤法棍脆片」，下局营收 +8%' },
  bistro: { to: 'fish', name: '鲜香高汤饵', bonus: 0.08, desc: '为悠然钓场提供「鲜香高汤饵」，下局营收 +8%' },
  fish:   { to: 'dye', name: '深海虹彩贝粉', bonus: 0.08, desc: '为奇想染坊提供「深海虹彩贝粉」，下局染色结算 +8%' },
  dye:    { to: 'tailor', name: '定制彩染丝缎', bonus: 0.08, desc: '为星梦裁缝铺提供「定制彩染丝缎」，下局营收 +8%' },
  tailor: { to: 'flower', name: '金丝手工绸带', bonus: 0.08, desc: '为花语小筑提供「金丝手工绸带」，下局营收 +8%' },
});

const SUPPLY_CHAIN_MAP = new WeakMap();

export function recordSupplyChain(state, fromShopId, stars = 1) {
  if (!state || typeof state !== 'object' || stars < 1) return null;
  const link = SHOP_SUPPLY_CHAIN[fromShopId];
  if (!link) return null;
  let bag = SUPPLY_CHAIN_MAP.get(state);
  if (!bag) { bag = {}; SUPPLY_CHAIN_MAP.set(state, bag); }
  const entry = { from: fromShopId, to: link.to, name: link.name, bonus: link.bonus, desc: link.desc, stars };
  bag[link.to] = entry;
  return entry;
}

export function activeSupplyChain(state, shopId, consume = false) {
  if (!state || typeof state !== 'object') return null;
  const bag = SUPPLY_CHAIN_MAP.get(state);
  const entry = bag?.[shopId] || null;
  if (!entry) return ranchSupply(state, shopId, consume); // 没有上家的货时，用自家牧场做的
  if (entry && consume && bag) delete bag[shopId];
  return entry;
}

// 90秒三段式心流曲线（C2）：热身建立节奏 -> 中段双线调度 -> 终局冲刺高潮
export function flowStageAt(elapsed = 0, duration = 70) {
  const safeDur = Math.max(30, Number(duration) || 70);
  const t = Math.max(0, Number(elapsed) || 0);
  const rem = Math.max(0, safeDur - t);
  if (rem <= 15 && safeDur >= 45) {
    return { id: 'fever', name: '终局冲刺', fever: true, scoreMult: 1.15 };
  }
  if (t < safeDur * 0.33) {
    return { id: 'warmup', name: '热身迎客', fever: false, scoreMult: 1.0 };
  }
  return { id: 'flow', name: '高峰调度', fever: false, scoreMult: 1.0 };
}

// 聚合：面板一次取齐 10 项；QA 直接断言这一份。
export function shopHandbook(id, st = {}, { lv = 1, stage = 1, settings = {} } = {}) {
  return {
    id, name: SHOP_NAMES[id] || SHOPS[id]?.name || id,
    skill: skillGoal(id, st),
    brief: stageBrief(id, stage),
    phase: stagePhase(stage).name,
    diagnosis: stageDiagnosis(id, st, stage),
    basic: basicPerformance(st, lv),
    records: shopRecords(st),
    variants: shopVariants(id, st),
    story: craftStory(id, st?.stage || 0),
    modes: modeSummary(st, settings),
    challenges: challengeBook(id, st),
    supply: SHOP_SUPPLY_CHAIN[id] || null,
    cleared: Number(st?.stage) || 0,
  };
}

// ═══════════ 统一 AI 搭档卡（分工、工作策略、做事风格与营业中 1.5s 无损换工） ═══════════
const PARTNER_STRATEGIES = Object.freeze({
  urgent: Object.freeze({ id: 'urgent', name: '先救急', label: '先救急：优先快超时订单与防糊锅', desc: '优先快超时订单与防糊锅' }),
  profit: Object.freeze({ id: 'profit', name: '先赚钱', label: '先赚钱：优先高单价与连锁订单', desc: '优先高单价与连锁订单' }),
  assist: Object.freeze({ id: 'assist', name: '补位', label: '补位：紧跟玩家缺口备料洗碗', desc: '紧跟玩家缺口备料洗碗' }),
});

const PARTNER_STYLES = Object.freeze({
  proactive: Object.freeze({ id: 'proactive', name: '主动帮忙', label: '主动帮忙', desc: '跨区主动支援切洗与抛投递菜' }),
  steady: Object.freeze({ id: 'steady', name: '稳妥守位', label: '稳妥守位', desc: '稳守负责工位，零失误看火洗碗' }),
  bold: Object.freeze({ id: 'bold', name: '冲刺高分', label: '冲刺高分', desc: '积极抢单精修与合璧连锁冲分' }),
});

const PARTNER_SPLITS = Object.freeze({
  player_lead: Object.freeze({ id: 'player_lead', name: '玩家主掌·搭档备料', playerTask: 'cook_serve', aiTask: 'prep_wash' }),
  ai_lead: Object.freeze({ id: 'ai_lead', name: '搭档主掌·玩家策应', playerTask: 'prep_wash', aiTask: 'cook_serve' }),
  zone_split: Object.freeze({ id: 'zone_split', name: '左右分区·隔台接力', playerTask: 'left_zone', aiTask: 'right_zone' }),
});

function createDefaultPartnerCard(shopId = 'bistro') {
  const card = {
    split: 'player_lead',
    strategy: 'urgent',
    style: 'proactive',
    voiceCue: true,
    swapCooldown: 0,
  };
  Object.defineProperties(card, {
    shopId: { value: String(shopId || 'bistro'), enumerable: false, writable: true, configurable: true },
    playerTask: { value: 'cook_serve', enumerable: false, writable: true, configurable: true },
    aiTask: { value: 'prep_wash', enumerable: false, writable: true, configurable: true },
    handoverUntil: { value: 0, enumerable: false, writable: true, configurable: true },
  });
  return card;
}

function swapPartnerRole(card = {}, now = 0, stationState = null) {
  const tNow = Number(now) || 0;
  const prevSplit = card.split || 'player_lead';
  const nextSplit = prevSplit === 'player_lead' ? 'ai_lead' : prevSplit === 'ai_lead' ? 'player_lead' : (prevSplit === 'zone_split' ? 'zone_split_swapped' : 'zone_split');
  const prevPlayerTask = card.playerTask || PARTNER_SPLITS[prevSplit]?.playerTask || 'cook_serve';
  const prevAiTask = card.aiTask || PARTNER_SPLITS[prevSplit]?.aiTask || 'prep_wash';
  card.split = nextSplit;
  card.playerTask = prevAiTask;
  card.aiTask = prevPlayerTask;
  card.handoverUntil = Number((tNow + 1.5).toFixed(3));
  card.swapCooldown = 1.5;
  if (card.assignments && typeof card.assignments === 'object') {
    const tmp = card.assignments.player;
    card.assignments.player = card.assignments.ai;
    card.assignments.ai = tmp;
  }
  // 严格保留所有烤炉(oven)、汤锅(pot)、鱼钩(hook)等工位进度，绝不归零
  const srcProg = stationState || card.progress || card.stations || null;
  if (srcProg && typeof srcProg === 'object') {
    const kept = {};
    for (const [k, v] of Object.entries(srcProg)) {
      kept[k] = (v && typeof v === 'object') ? { ...v } : v;
    }
    if (stationState && typeof stationState === 'object') Object.assign(stationState, kept);
    card.progress = kept;
  }
  card.preservedProgress = true;
  return card;
}

const PARTNER_CARD_API = Object.freeze({
  createDefault: createDefaultPartnerCard,
  strategies: PARTNER_STRATEGIES,
  styles: PARTNER_STYLES,
  splits: PARTNER_SPLITS,
  swapRole: swapPartnerRole,
});

// ═══════════ 跨店差异化成长树（告别纯数值百分比，每店专属玩法机制解锁） ═══════════
const PLAYSTYLE_TREE = Object.freeze({
  kitchen: Object.freeze({
    shopId: 'kitchen',
    theme: '新厨具做法',
    summary: '解锁煎锅翻面黄金窗、烤箱免看管定时烘烤、汉堡/寿司按序组装与加辣/免辣调味台',
    unlocks: Object.freeze([
      Object.freeze({ lv: 2, id: 'pan_flip', name: '平底煎锅黄金窗翻面', desc: '煎制中途抓准黄金窗口翻面，提速并获脆香小费' }),
      Object.freeze({ lv: 3, id: 'oven_bake', name: '定时免看管烤箱', desc: '入炉后自动定时烘烤并带保温窗，解放双手切菜洗碗' }),
      Object.freeze({ lv: 4, id: 'ordered_stack', name: '汉堡与寿司按序组装台', desc: '按底层→主料→顶料顺序精准叠放获精装加分' }),
      Object.freeze({ lv: 5, id: 'spice_tag', name: '双味加辣/免辣调味架', desc: '按订单口味标签定制加辣或免辣，解锁老饕大单' }),
    ]),
  }),
  bistro: Object.freeze({
    shopId: 'bistro',
    theme: '肉鸽卡池与主题',
    summary: '解锁每日词缀肉鸽卡池、双人晚餐/午市爆单主题变体与新厨具做法联动',
    unlocks: Object.freeze([
      Object.freeze({ lv: 2, id: 'roguelite_pool_1', name: '顺风灶火肉鸽卡池', desc: '开局三选一营业词缀：顺风预热、连送翻倍、鲜汤保温' }),
      Object.freeze({ lv: 3, id: 'theme_banquet', name: '主题夜场与双人晚餐', desc: '解锁烛光双人同出单与夜市快闪主题菜单' }),
      Object.freeze({ lv: 4, id: 'roguelite_pool_2', name: '隔空神投进阶词缀', desc: '抛投直接入锅触发瞬时沸腾与搭档接球加速' }),
      Object.freeze({ lv: 5, id: 'master_feast', name: '四章主厨试炼圣殿', desc: '解锁全四章秘密目标徽章与传奇宴席主厨铭牌' }),
    ]),
  }),
  bakery: Object.freeze({
    shopId: 'bakery',
    theme: '三温炉与新面团工序',
    summary: '解锁低温醒发、中温酥皮、高温脆壳三温烤炉与注馅夹心新面团工序',
    unlocks: Object.freeze([
      Object.freeze({ lv: 2, id: 'dough_fold', name: '千层折叠新面团工序', desc: '面团入炉前折叠起酥，显著拓宽黄金出炉区间' }),
      Object.freeze({ lv: 3, id: 'tri_temp_oven', name: '三温独立控温烤炉', desc: '低/中/高三温分腔同烤，欧包与甜点互不串温' }),
      Object.freeze({ lv: 4, id: 'core_filling', name: '流心蛋黄与鲜奶注馅工序', desc: '出炉后注入热流心夹心，解锁高单价定制礼盒' }),
      Object.freeze({ lv: 5, id: 'steam_crust', name: '蒸汽脆壳黄金定型', desc: '高温段喷入水雾锁住麦香，出炉后长时间不焦边' }),
    ]),
  }),
  cafe: Object.freeze({
    shopId: 'cafe',
    theme: '桌型布局与外带窗',
    summary: '解锁吧台快饮座、双人慢座圆桌布局与街角极速外带窗分流客群',
    unlocks: Object.freeze([
      Object.freeze({ lv: 2, id: 'takeout_window', name: '街角极速外带窗', desc: '赶班熟客直接在窗边取杯，不占堂食桌位' }),
      Object.freeze({ lv: 3, id: 'table_layout', name: '双人圆桌与高脚吧台布局', desc: '堂食按慢聊与快饮自动分座，整体耐心延长' }),
      Object.freeze({ lv: 4, id: 'latte_art_station', name: '双头鲜奶拉花台', desc: '同步打发绵密奶泡，连续出品拿铁不降速' }),
      Object.freeze({ lv: 5, id: 'patio_lounge', name: '花园露台阳光座', desc: '桌花点缀露台雅座，解锁下午茶拼盘组合单' }),
    ]),
  }),
  flower: Object.freeze({
    shopId: 'flower',
    theme: '特殊花块连携',
    summary: '解锁四连条纹花束、五连七彩花冠、连消花露充能与双特效交换清屏连携',
    unlocks: Object.freeze([
      Object.freeze({ lv: 2, id: 'dew_tile', name: '四连条纹花束特效', desc: '横竖四朵同色连消生成条纹花束，引爆时扫清整行或整列花材与杂草' }),
      Object.freeze({ lv: 3, id: 'twin_bloom', name: '五连盛放花篮绽放', desc: 'L 型或 T 型五朵同色连消结出 3×3 盛放花篮，范围爆破采摘周圈鲜花配单' }),
      Object.freeze({ lv: 4, id: 'rainbow_graft', name: '五连七彩花冠共鸣', desc: '直线五朵连消绽放七彩花冠，与任意花朵交换即可采尽全场同色花材' }),
      Object.freeze({ lv: 5, id: 'eternal_dome', name: '花露甘露瓶满蓄槽', desc: '连击飞速充能右侧七彩花露、园艺金剪与春风重排道具，双特效互换触发全屏盛放' }),
    ]),
  }),
  fish: Object.freeze({
    shopId: 'fish',
    theme: '鱼具店道具槽',
    summary: '解锁摆动锚钩瞄准线、大力卷线器、爆竹剪线脱困与深海星钻探宝镜道具槽',
    unlocks: Object.freeze([
      Object.freeze({ lv: 2, id: 'tackle_slot_1', name: '鱼具店1号槽：深海折射瞄准线', desc: '摆动锚钩显示水下延伸预判轨迹，远距离小体型星钻也能稳准命中' }),
      Object.freeze({ lv: 3, id: 'tackle_slot_2', name: '鱼具店2号槽：发条大力卷线器', desc: '抓到沉船珍珠宝箱与巨型鱼王时大幅提升回收牵引速度' }),
      Object.freeze({ lv: 4, id: 'tackle_slot_3', name: '鱼具店3号槽：瞬发爆竹剪线器', desc: '误抓沉重礁石时一键引爆脱困秒回锚钩，绝不浪费黄金打捞时间' }),
      Object.freeze({ lv: 5, id: 'tackle_slot_4', name: '鱼具店4号槽：黄金声呐探宝镜', desc: '开局多刷深海星钻与高价彩纹鱼群，连抓命中赏金递增' }),
    ]),
  }),
  tailor: Object.freeze({
    shopId: 'tailor',
    theme: '大师谱面与金线包边',
    summary: '解锁变速华尔兹大师谱面、双轨交织长针脚与金线包边暴击工艺',
    unlocks: Object.freeze([
      Object.freeze({ lv: 2, id: 'gold_hem', name: '金线包边收针工艺', desc: '长针脚收尾踩准节拍触发金线包边额外完美赏金' }),
      Object.freeze({ lv: 3, id: 'master_chart_1', name: '华尔兹三拍子大师谱面', desc: '解锁优雅切分音与双押对称礼服谱面' }),
      Object.freeze({ lv: 4, id: 'silk_glider', name: '真丝流光连针滑轨', desc: '连续 Perfect 自动展开流光护盾，容错抵消一次断针' }),
      Object.freeze({ lv: 5, id: 'master_chart_2', name: '星梦高定终章大师谱面', desc: '解锁四轨交响金线压轴谱面与高定设计师冠冕' }),
    ]),
  }),
});

// ═══════════ 家园食材供应链连携（有库存即给加分与特殊菜，无库存绝不卡关） ═══════════
function hasHomesteadStock(homestead, keys) {
  if (!homestead) return false;
  if (Array.isArray(homestead)) return keys.some((k) => homestead.includes(k));
  if (typeof homestead !== 'object') return false;
  const pools = [homestead, homestead.inventory, homestead.stock, homestead.barn, homestead.storage, homestead.crops, homestead.items].filter(Boolean);
  for (const pool of pools) {
    if (Array.isArray(pool)) {
      if (keys.some((k) => pool.includes(k))) return true;
      continue;
    }
    if (typeof pool === 'object') {
      for (const k of keys) {
        const v = pool[k];
        if (v === true || (typeof v === 'number' && v > 0) || (typeof v === 'object' && v !== null && (v.count > 0 || v.ready))) return true;
      }
    }
  }
  return false;
}

function calcSupplySynergy(shopId, homestead = {}) {
  const id = String(shopId || '').toLowerCase();
  const hasWheat = hasHomesteadStock(homestead, ['wheat', 'flour', '小麦', '麦粉']);
  const hasEggsOrMilk = hasHomesteadStock(homestead, ['eggs', 'egg', 'milk', 'dairy', '鸡蛋', '牛奶', '鲜奶', 'eggs_milk']);
  const hasVeggies = hasHomesteadStock(homestead, ['veggies', 'veggie', 'vegetable', 'vegetables', 'tomato', 'onion', 'lettuce', 'mushroom', '鲜蔬', '蔬菜']);
  const hasCrops = hasHomesteadStock(homestead, ['crops', 'crop', 'grain', 'corn', 'bait_crop', '农作物', '作物', '谷物']);
  const hasBouquet = hasHomesteadStock(homestead, ['bouquet', 'bouquets', 'flowerBouquet', 'flower_bouquet', 'flowers', 'flower', '花束', '桌花', '鲜花']);

  const bonuses = [];
  if (id === 'bakery') {
    if (hasWheat) {
      bonuses.push({ id: 'wheat_flour', source: 'wheat', name: '自家麦粉', desc: '自家麦粉售价 +15%', stat: 'priceBonus', bonus: 0.15, pct: 15 });
    }
    if (hasEggsOrMilk) {
      bonuses.push({ id: 'dairy_egg_special', source: 'eggs_milk', name: '鲜奶拿铁与蛋黄夹心', desc: '解锁鲜奶拿铁与蛋黄夹心 +12%', stat: 'priceBonus', bonus: 0.12, pct: 12, unlocks: ['鲜奶拿铁', '蛋黄夹心'] });
    }
  } else if (id === 'cafe') {
    if (hasEggsOrMilk) {
      bonuses.push({ id: 'dairy_egg_special', source: 'eggs_milk', name: '鲜奶拿铁与蛋黄夹心', desc: '解锁鲜奶拿铁与蛋黄夹心 +12%', stat: 'priceBonus', bonus: 0.12, pct: 12, unlocks: ['鲜奶拿铁', '蛋黄夹心'] });
    }
    if (hasBouquet) {
      bonuses.push({ id: 'table_bouquet', source: 'flower_bouquet', name: '鲜切桌花', desc: '桌花延长客人耐心 +15%', stat: 'patienceBonus', bonus: 0.15, pct: 15 });
    }
  } else if (id === 'kitchen' || id === 'kitchen_rush' || id === 'bistro') {
    if (hasVeggies) {
      bonuses.push({ id: 'fresh_veggies', source: 'veggies', name: '当日鲜蔬', desc: '当日鲜蔬加价 +15%', stat: 'priceBonus', bonus: 0.15, pct: 15 });
    }
  } else if (id === 'fish') {
    if (hasCrops) {
      bonuses.push({ id: 'secret_bait', source: 'crops', name: '秘制香饵', desc: '秘制香饵大鱼率 +20%', stat: 'bigFishBonus', bonus: 0.2, pct: 20 });
    }
  }

  const totalBonus = Number(bonuses.reduce((sum, b) => sum + b.bonus, 0).toFixed(2));
  const priceBonus = Number(bonuses.filter((b) => b.stat === 'priceBonus').reduce((sum, b) => sum + b.bonus, 0).toFixed(2));
  const patienceBonus = Number(bonuses.filter((b) => b.stat === 'patienceBonus').reduce((sum, b) => sum + b.bonus, 0).toFixed(2));
  const bigFishBonus = Number(bonuses.filter((b) => b.stat === 'bigFishBonus').reduce((sum, b) => sum + b.bonus, 0).toFixed(2));

  return {
    shopId: id,
    optional: true,
    active: bonuses.length > 0,
    bonuses,
    totalBonus,
    priceBonus,
    priceMult: Number((1 + priceBonus).toFixed(2)),
    patienceBonus,
    patienceMult: Number((1 + patienceBonus).toFixed(2)),
    bigFishBonus,
    unlocks: bonuses.flatMap((b) => b.unlocks || []),
    summary: bonuses.length ? bonuses.map((b) => b.desc).join('；') : '无家园库存时正常营业（不卡关）',
  };
}

Object.defineProperties(SHOPS, {
  partnerCard: { value: PARTNER_CARD_API, enumerable: false, configurable: true, writable: true },
  playstyleTree: { value: PLAYSTYLE_TREE, enumerable: false, configurable: true, writable: true },
  calcSupplySynergy: { value: calcSupplySynergy, enumerable: false, configurable: true, writable: true },
});
