// 开园方案沿用现有蓝图与计价。不记“选过哪条路线”，改建、拆除或装入旧档后重新看场地。
import {
  applyBlueprint, buildStarterStreet, validateParkState, parkStar, rideUnlocked, setRideConfig, gradeOf, GRADE_NAMES,
  evaluateChallenges, rideOf, judgeRing, RING_WINDOW, PARK_STARS,
} from './seaside-park.js';
import {
  allPathTiles, connectedPathTiles, placementIssue, ridePathConnected, rideRating, rideBody,
  sceneryOf, themeOf, RIDE_SEQUENCES, sequenceOf,
} from './park-scenery.js';
import { planParkBlueprint } from './park-flow.js';
import { rideWearPerCycle } from './park-crowd.js';

const PROJECTS = [
  {
    id: 'garden', name: '木马花径', benefit: '给木马添花坛，直通候车区。',
    items: [['mc_flower', -7.7, 9.3, 0]], near: 'carousel',
    paths: [
      [-7, 11, 'path_brick', 6], [-8, 11, 'path_brick', 6], [-9, 11, 'path_brick', 6], [-10, 11, 'path_brick', 4],
      [-10, 10, 'path_brick', 4], [-10, 9, 'path_brick', 4], [-10, 8, 'path_brick', 4], [-10, 7, 'path_brick', 4],
    ],
  },
  {
    id: 'lemon', name: '海盐水吧', benefit: '卖冷饮解渴，减少路边垃圾。',
    items: [['fc_lemon', -4.6, 13.2, Math.PI], ['sv_bin', -2.5, 12.6, Math.PI]], paths: [],
  },
  {
    id: 'candy', name: '棉花糖栈道', benefit: '卖甜食充饥，延长东侧栈道。',
    items: [['fc_cotton', 4.5, 13.2, Math.PI]],
    paths: [[7, 11, 'path_wood', 2], [8, 11, 'path_wood', 2], [9, 11, 'path_wood', 2], [10, 11, 'path_wood', 4]],
  },
  {
    id: 'rest', name: '海风长椅', benefit: '入口留个歇脚处，帮走累的游客恢复。',
    items: [['fc_bench', -2.4, 16.2, Math.PI / 2]], paths: [],
  },
  {
    id: 'comfort', name: '贝壳驿站', benefit: '给过往游客提供洗手间，记得保洁。',
    items: [['sv_toilet', 3.1, 16.2, -Math.PI / 2]], paths: [],
  },
];

function inspectProject(park, def, tracks) {
  const [primary] = def.items[0];
  if (park.scenery.some(([id]) => id === primary)) return { done: true };
  const items = def.items.filter(([id]) => !park.scenery.some(([built]) => built === id));
  const existing = allPathTiles(park);
  const paths = def.paths.filter(([x, z]) => !existing.some(([px, pz]) => px === x && pz === z));
  const blueprint = { name: def.name, items, paths };
  const plan = planParkBlueprint(park, blueprint, 0, 0);
  if (!plan.ok) return { reason: plan.reason };
  for (const [id, x, z] of plan.items) {
    if (parkStar(park) < themeOf(sceneryOf(id).theme).star) return { reason: '星级不足，暂未解锁' };
    const issue = placementIssue(park, id, x, z, tracks);
    if (issue) return { reason: issue };
  }
  // 已经铺好的地砖原样保留；员工道和被挡住的地砖不算游客通路。
  const after = { ...park, scenery: [...park.scenery, ...plan.items], paths: [...(park.paths || []), ...plan.paths] };
  const access = connectedPathTiles(after);
  if (def.paths.some(([x, z]) => !access.some(([px, pz]) => px === x && pz === z))) return { reason: '步道受阻，请手动规划' };
  if (def.near) {
    const [x, z] = rideBody(def.near, tracks, park).queue;
    if (!access.some(([px, pz]) => Math.hypot(px - x, pz - z) <= 2)) return { reason: '木马入口已移动，请手动铺路' };
  }
  for (const [id, x, z, ry] of plan.items) {
    const obj = sceneryOf(id);
    if (obj.shop && !ridePathConnected.shop(after, x, z, obj.r, ry)) return { reason: '摊位与主路不通' };
  }
  return { blueprint, cost: plan.cost, extraItems: items.slice(1).map(([id]) => id), addedPaths: paths.length };
}

export function parkOpeningProjects(park, tracks = {}) {
  return PROJECTS.map((def) => {
    const { blueprint, ...info } = inspectProject(park, def, tracks);
    return { id: def.id, name: def.name, benefit: def.benefit, icon: def.items[0][0], ...info };
  });
}

// 整街老工具会逐件扣款，先在独立副本算足可以放下的全部设施，余额不足时禁止只买前几件。
export function streetQuote(park, tracks = {}) {
  const draft = { park, coins: Number.MAX_SAFE_INTEGER };
  const { placed, pathsAdded } = buildStarterStreet(draft, tracks);
  return { cost: Number.MAX_SAFE_INTEGER - draft.coins, placed, pathsAdded };
}

export function buildParkStreet(data, tracks = {}) {
  const quote = streetQuote(data.park, tracks);
  if (!(quote.placed || quote.pathsAdded)) return { ok: false, message: '这里没有可补建的街景了' };
  if (!Number.isSafeInteger(data.coins) || data.coins < quote.cost) {
    const need = quote.cost - (Number.isSafeInteger(data.coins) ? data.coins : 0);
    return { ok: false, message: `整街还差 ${need} 噗灵，先去「园长手记」选小方案吧` };
  }
  const draft = { park: data.park, coins: data.coins };
  const result = buildStarterStreet(draft, tracks);
  if (!result.ok || draft.coins !== data.coins - quote.cost || validateParkState(draft).length) {
    return { ok: false, message: '场地复核失败，尚未动工' };
  }
  data.park = draft.park;
  data.coins = draft.coins;
  return { ...result, cost: quote.cost };
}

export function buildParkProject(data, id, quotedCost, tracks = {}) {
  const def = PROJECTS.find(project => project.id === id);
  if (!def || !data?.park || validateParkState(data).length) return { ok: false, message: '场地记录有误，请重新进园' };
  const plan = inspectProject(data.park, def, tracks);
  if (!plan.blueprint) return { ok: false, message: plan.reason || '园里已有这项设施' };
  if (plan.cost !== quotedCost) return { ok: false, message: '场地已变化，请确认新报价' };
  if (!Number.isSafeInteger(data.coins) || data.coins < plan.cost) return { ok: false, message: '噗灵不足，尚未动工' };
  // 在副本上完整验收再提交。失败时不能扣费、替换道路或留下半套设施。
  const draft = { park: data.park, coins: data.coins };
  const applied = applyBlueprint(draft, plan.blueprint, 0, 0);
  if (!applied.ok) return applied;
  if (applied.cost !== plan.cost || validateParkState(draft).length) return { ok: false, message: '场地复核失败，尚未动工' };
  data.park = draft.park;
  data.coins = draft.coins;
  return { ok: true, name: def.name, cost: applied.cost, items: applied.addedItems, paths: applied.addedPaths };
}

// 试乘与营业使用同一档位。亲自游玩的节奏变化较小，保留普通档时长、得分与评级线。
const PACES = {
  gentle: { name: '舒缓', pace: 0.84, sway: 0.35 },
  standard: { name: '标准', pace: 1, sway: 0.74 },
  turbo: { name: '冲刺', pace: 1.18, sway: 1.02 },
};

export function ridePace(park, id) {
  return PACES[sequenceOf(park?.ops?.sequences?.[id]).id];
}

export function parkRideRequirement(park, ride) {
  const left = Math.max(0, PARK_STARS[ride.star - 1] - park.earned);
  const zone = ride.zone > 1 ? ' 或扩建到 ' + ride.zone + ' 期' : '';
  return `再赚 ${left} 券升 ★${ride.star}${zone}`;
}

// 同一个入口可从设施卡、场景或附近提示打开。真正行动前仍需按现场状态再判断。
export function parkRideAccess(park, ride, track, showing) {
  if (!rideUnlocked(park, ride.id)) return { id: 'locked', label: '未开放', reason: parkRideRequirement(park, ride) };
  if (showing) return { id: 'show', label: '演出中', reason: '夜间大秀结束后再来游玩' };
  if (ride.custom && !track?.ok) return { id: 'test', label: '去试车', reason: '轨道改过了，先试车通过再上座' };
  return { id: 'ready', label: '上座', reason: '' };
}

// 每圈在金环附近升到高点。相邻两圈的高点略偏前、偏后，画面和按键共用相位。
export const carouselPhase = (angle, sway) => 2 * angle + sway * Math.cos(0.5 * angle);

export function carouselWindow(lap, sway) {
  const spans = { good: [], perfect: [] };
  for (let i = -40; i <= 40; i++) {
    const gap = i / 40 * RING_WINDOW;
    const grade = judgeRing(gap, Math.cos(carouselPhase(lap * Math.PI * 2 + gap, sway)));
    if (grade !== 'miss') spans.good.push(gap);
    if (grade === 'perfect') spans.perfect.push(gap);
  }
  return Object.values(spans).map(zone => [zone[0], zone[zone.length - 1]]);
}

// 彩虹气球同时清一排，同排的第二个彩虹不能再次引爆已计过分的气球。
export function balloonBurstTargets(live, first, cols) {
  if (!live.has(first)) return [];
  if (first.kind !== 'rainbow' || first.slot == null) return [first];
  const row = Math.floor(first.slot / cols);
  return [first, ...[...live].filter(b => b !== first && b.slot != null && Math.floor(b.slot / cols) === row)];
}

export function rideTrialModes(park, id, tracks = {}, reprice = false) {
  if (id !== 'carousel' && id !== 'balloon') return [];
  const active = sequenceOf(park.ops?.sequences?.[id]).id;
  return RIDE_SEQUENCES.map((seq) => {
    const trial = { park };
    setRideConfig(trial, id, { sequence: seq.id, price: reprice ? 0 : undefined });
    const rate = rideRating(trial.park, id, tracks);
    return {
      id: seq.id, active: seq.id === active, ...PACES[seq.id], ticket: rate.ticketPrice,
      nausea: rate.efn.nausea, wear: rideWearPerCycle(seq.id),
      postPrice: !park.ops || !trial.park.ops || reprice,
    };
  });
}

export function launchParkTrial(data, id, sequence, ticket, tracks = {}, reprice = false) {
  const mode = rideTrialModes(data.park, id, tracks, reprice).find(m => m.id === sequence);
  if (!mode || mode.ticket !== ticket) return { ok: false, message: '票价有变化，请核对后再试乘' };
  // 新园开售前没有 ops；标准档本身会被规范化省略，须发布手记上的票价才能实际售票。
  return setRideConfig(data, id, { sequence, price: mode.postPrice ? ticket : undefined });
}

export function parkRideProgress(id, score, potential = 0) {
  const { grade, level } = gradeOf(id, score, potential);
  const def = rideOf(id);
  if (level === def.grades.length) return { grade, gap: 0 };
  const need = def.grades[level];
  const total = def.custom ? Math.max(1, potential) : 1;
  // 与 gradeOf 的除法同向校准，避免百分比乘回整数时多显示一分。
  const raw = Math.floor(need * total);
  const goal = raw / total >= need ? raw : raw + 1;
  return { grade, next: GRADE_NAMES[level + 1], goal, gap: goal - Math.floor(score) };
}

export function parkAgenda(park, tracks = {}) {
  const tasks = evaluateChallenges(park, tracks).filter(c => !c.claimed);
  const ready = tasks.filter(c => c.done);
  const plays = Object.values(park.plays || {}).reduce((a, b) => a + b, 0);
  if (ready.length) return { tab: 'goals', label: '可领奖 ×' + ready.length, tasks };
  if (!park.scenery.length && !park.paths?.length) return { tab: 'build', label: '挑开园方案', tasks };
  if (!park.ops) return { tab: 'try', label: '开售试乘', tasks };
  if (plays < 3) return { tab: 'try', label: '亲自试乘 ' + plays + '/3', tasks };
  return { tab: 'goals', label: tasks.length ? '看里程碑' : '看园长生涯', tasks };
}
