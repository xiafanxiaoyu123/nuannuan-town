// 星梦海湾游乐园：设施表、四期岛域扩建、评级、欢庆奖券、乐园星级、兑奖、自建轨道、景物与游园步道的存档与校验。
// 纯数据与规则，不读写 S、不碰场景；静态目录由 ./park-ops-catalog.js 提供，经营运行与账本辅助由 ./park-economy.js 提供并统一导出。
import { TRACK_KINDS, DEFAULT_TRACKS, defaultTrack, validTrackShape, checkTrack, evalTrackAirtimeAndGForce, nodeBank, setBank, autoBankTrack } from './park-tracks.js';
import {
  SCENERY_IDS, MAX_SCENERY, MAX_PATHS, PARK_RADIUS, sceneryOf, themeOf, placementIssue, isTrigger,
  PATH_GRID, PATH_TILE_SIZE, PATH_DIRS, normalizePathDir, normalizePathKind, pathDirOf, pathDirVec, dirFromDelta,
  walkablePathTiles, connectedPathTiles, clampToPathTile, sceneryShieldAt, negativeRadiationAt,
  pathOf, snapPath, validPaths, normalizePaths, RIDE_SEQUENCES, sequenceOf,
  PARK_LAYOUT, MOVABLE_RIDE_IDS, PARK_LAYOUT_PRESETS, layoutPresetOf, rideSpot, ridePlacementIssue,
  RIDE_LIVERIES, liveryOf, PARK_WEATHERS, weatherOf, rideRating,
} from './park-scenery.js';
import { createShow, validShow, routeOnTiles, spawnGroup, thoughtSummaryTop3 } from './park-crowd.js';
import {
  STAFF_ROLES, staffRoleOf, PARK_LOANS, loanOf, PARK_CHALLENGES, challengeOf,
  STAFFROOM_ADDONS, staffroomAddonOf, WORK_ROSTERS, workRosterOf,
  SHOW_FX_NODES, showFxNodeOf, CAREER_TIERS, careerTierOf, STAFF_STATES,
  PATH_KINDS, PATH_KIND_IDS, CORE_SHELL_COST, CORE_SHELL_THEMES, CORE_SHELL_SOCKETS, CORE_SHELL_LABELS,
  GROUP_ARCHETYPES, groupArchetypeOf, crowdCapForQuality, THOUGHT_ACTIONS,
  PARK_COMPANIONS, companionOf, PARK_ARCADE_GAMES, arcadeOf,
  RING_WINDOW, judgeRing, RING_POINTS, SWING, createSwing, stepSwing, canRingBell, ringBell,
  CUP_CATCH, angleGap, SWEETS, pickSweet, BALLOONS, comboMult,
  SWAN_BOAT, HIGH_SWING, BUMPER_BOAT, PARK_SIGHTS,
} from './park-ops-catalog.js';
import {
  HEAT_CELL_SIZE, isShellEligible as rawIsShellEligible, normalizeShellConfig, validShellConfig,
  BUILT_IN_BLUEPRINTS, exportParkBlueprint, validateParkBlueprint, rotateParkBlueprint,
  blueprintCost, planParkBlueprint, evalRideQueue, createSpatialHeatGrid,
  computeTileCongestion, createFlowFieldCache, scoreTargetUtility, softmaxPick,
} from './park-flow.js';
import {
  SHOP_CONDIMENTS, sceneryUid, ensureShopStat, shopStatOf, syncShopRemoved,
  createFinanceLedger, normalizeFinanceLedger, validFinanceLedger,
  normalizeRideLife, validRideLife, normalizeOps, validOps,
  recordParkLedger, calcParkNetSummary, takeParkLoan, repayParkLoan, advanceParkDay,
  gateElasticity, triggerDroneShow, dispatchMascot,
  startMarketingCampaign, evalVistaSpot, tickParkOps, stepParkEconomy,
} from './park-economy.js';
import {
  syncStaffListFromLegacy, syncLegacyStaffCounts, normalizeStaffList, validStaffList,
  normalizeStaffroomAddons, validStaffroomAddons, normalizeDamagedScenery, validDamagedScenery,
  normalizeCareerClaims, validCareerClaims, normalizeCustomRosters, validCustomRosters,
  rosterContains, staffroomAddonAt, bestStaffroomAddonMults, shopOpenStatus,
  hireStaffMember, trainStaffMember, fireStaffMember, assignStaffRoster, setStaffroomAddon,
  spawnSecurityThreat, securitySafetyScore, stepParkStaff, showCost, evaluateCareerTiers, claimCareerTier,
} from './park-staff.js';
export const isShellEligible = (id) => id !== 'sv_cctv' && rawIsShellEligible(id);
export {
  MOVABLE_RIDE_IDS, PARK_LAYOUT_PRESETS, RIDE_LIVERIES, PARK_WEATHERS, MAX_PATHS,
  PATH_GRID, PATH_TILE_SIZE, PATH_DIRS, normalizePathDir, normalizePathKind, pathDirOf, pathDirVec, dirFromDelta,
  walkablePathTiles, connectedPathTiles, clampToPathTile, sceneryShieldAt, negativeRadiationAt, routeOnTiles,
  spawnGroup, thoughtSummaryTop3,
  STAFF_ROLES, staffRoleOf, PARK_LOANS, loanOf, SHOP_CONDIMENTS, PARK_CHALLENGES, challengeOf,
  STAFFROOM_ADDONS, staffroomAddonOf, WORK_ROSTERS, workRosterOf,
  SHOW_FX_NODES, showFxNodeOf, CAREER_TIERS, careerTierOf, STAFF_STATES,
  PATH_KINDS, PATH_KIND_IDS, CORE_SHELL_COST, CORE_SHELL_THEMES, CORE_SHELL_SOCKETS, CORE_SHELL_LABELS,
  GROUP_ARCHETYPES, groupArchetypeOf, crowdCapForQuality, THOUGHT_ACTIONS,
  HEAT_CELL_SIZE, normalizeShellConfig, validShellConfig,
  BUILT_IN_BLUEPRINTS, exportParkBlueprint, validateParkBlueprint, rotateParkBlueprint,
  blueprintCost, planParkBlueprint, evalRideQueue, createSpatialHeatGrid,
  computeTileCongestion, createFlowFieldCache, scoreTargetUtility, softmaxPick,
  PARK_COMPANIONS, companionOf, PARK_ARCADE_GAMES, arcadeOf,
  RING_WINDOW, judgeRing, RING_POINTS, SWING, createSwing, stepSwing, canRingBell, ringBell,
  CUP_CATCH, angleGap, SWEETS, pickSweet, BALLOONS, comboMult,
  SWAN_BOAT, HIGH_SWING, BUMPER_BOAT, PARK_SIGHTS,
  sceneryUid, ensureShopStat, shopStatOf, syncShopRemoved, evalTrackAirtimeAndGForce,
  nodeBank, setBank, autoBankTrack,
  createFinanceLedger, normalizeFinanceLedger, validFinanceLedger,
  normalizeRideLife, validRideLife, normalizeOps, validOps,
  recordParkLedger, calcParkNetSummary, takeParkLoan, repayParkLoan, advanceParkDay,
  gateElasticity, triggerDroneShow, dispatchMascot,
  startMarketingCampaign, evalVistaSpot, tickParkOps, stepParkEconomy,
  syncStaffListFromLegacy, syncLegacyStaffCounts, normalizeStaffList, validStaffList,
  normalizeStaffroomAddons, validStaffroomAddons, normalizeDamagedScenery, validDamagedScenery,
  normalizeCareerClaims, validCareerClaims, normalizeCustomRosters, validCustomRosters,
  rosterContains, staffroomAddonAt, bestStaffroomAddonMults, shopOpenStatus,
  hireStaffMember, trainStaffMember, fireStaffMember, assignStaffRoster, setStaffroomAddon,
  spawnSecurityThreat, securitySafetyScore, stepParkStaff, showCost, evaluateCareerTiers, claimCareerTier,
};
export const PARK_VERSION = 1;

// —— 四期海上群岛扩建配置（赚噗灵升级扩张游乐园，同时解锁分岛与新游乐设施） ——
export const PARK_ZONES = Object.freeze([
  Object.freeze({ zone: 1, level: 1, id: 'core', name: '初星童话主岛', cost: 0,
    rides: Object.freeze(['carousel', 'balloon', 'teacup', 'pirate', 'ferris']), unlocked: Object.freeze(['carousel', 'balloon', 'teacup', 'pirate', 'ferris']),
    desc: '中央星梦童话城堡广场、迎宾彩虹大道与五大经典游乐设施。' }),
  Object.freeze({ zone: 2, level: 2, id: 'lagoon', name: '翡翠天鹅湖岛（北岛扩建）', cost: 800,
    rides: Object.freeze(['swan']), unlocked: Object.freeze(['swan']),
    desc: '架设北跨海白玉拱桥，开辟翡翠天鹅湖岛，立即解锁新游乐设施「翡翠天鹅船」与湖畔商业街！' }),
  Object.freeze({ zone: 3, level: 3, id: 'sky', name: '蔚蓝星际西岛（西岛扩建）', cost: 1600,
    rides: Object.freeze(['swing']), unlocked: Object.freeze(['swing']),
    desc: '打通西侧跨海星光廊桥，建成蔚蓝星际西岛，立即解锁高空旋转游乐设施「星际高空飞椅塔」！' }),
  Object.freeze({ zone: 4, level: 4, id: 'aurora', name: '极光奇想东岛（东岛扩建）', cost: 2800,
    rides: Object.freeze(['bumper']), unlocked: Object.freeze(['bumper']),
    desc: '贯通东侧极光海湾岛，立即解锁水上竞技游乐设施「海湾碰碰船」与环岛全境建设版图！' }),
]);

export const zoneOf = (z) => PARK_ZONES.find((x) => x.zone === z) || PARK_ZONES[0];
export const parkZone = (state) => {
  const z = Number(state?.zone);
  return Number.isSafeInteger(z) && z >= 1 && z <= PARK_ZONES.length ? z : 1;
};
export const nextZone = (state) => PARK_ZONES.find((x) => x.zone === parkZone(state) + 1) || null;

// grades：B / A / S 三档的最低分；低于 B 记 C。tickets 依次对应 C / B / A / S。
export const PARK_RIDES = Object.freeze([
  { id: 'carousel', name: '童话旋转木马', play: '伸手摘金环', star: 1, zone: 1, secs: 50, grades: [180, 360, 540], tickets: [4, 8, 14, 22],
    how: '木马每转一圈会经过金环臂。木马升到高处、正好经过金环时按「摘金环」。', keys: '空格 / J' },
  { id: 'balloon', name: '海上神射手', play: '打气球', star: 1, zone: 1, secs: 40, grades: [220, 420, 640], tickets: [4, 8, 14, 22],
    how: '点气球就能打破。金色气球会跑，彩虹气球能炸掉一整排；连着打中有连击。', keys: '鼠标 / 点屏幕' },
  { id: 'teacup', name: '蜜糖转转杯', play: '转杯接甜品', star: 2, zone: 1, secs: 45, grades: [260, 520, 780], tickets: [6, 10, 18, 28],
    how: '茶壶会把甜品抛到转盘上，地上的影子是落点。用左右键把茶杯转到影子那里接住。', keys: 'A / D 或 ← →' },
  { id: 'pirate', name: '海风摇摆海盗船', play: '荡高敲铜钟', star: 2, zone: 1, secs: 50, grades: [2, 4, 6], tickets: [6, 10, 18, 28], unit: '次敲钟',
    how: '船往哪边荡就按住哪边，越荡越高。摆过 80° 冲到最高点时按「敲钟」。', keys: 'A / D 蓄力 · 空格敲钟' },
  { id: 'swan', name: '翡翠天鹅船', play: '采莲灯召小黄鸭', star: 2, zone: 2, secs: 45, grades: [240, 480, 720], tickets: [8, 14, 22, 32],
    how: '驾驶天鹅脚踏船漫游北岛翡翠湖，采摘许愿莲灯并召集小黄鸭跟船伴游，按「吹号角加速」冲一段。', keys: 'A / D 转向 · 空格加速' },
  { id: 'ferris', name: '星梦摩天轮', play: '望远镜寻宝', star: 3, zone: 1, secs: 60, grades: [3, 5, 7], tickets: [8, 14, 22, 34], unit: '处彩蛋',
    how: '座舱慢慢升高。拖动画面转望远镜，看到海上的小彩蛋就点它拍下来。', keys: '拖动 · 点击' },
  { id: 'swing', name: '星际高空飞椅塔', play: '离心高飞穿星环', star: 3, zone: 3, secs: 45, grades: [260, 520, 780], tickets: [8, 15, 24, 36],
    how: '西岛高空飞椅旋转升空，按住「离心高飞」借离心力甩向外圈穿星环，松开收回内圈躲开雷云。', keys: '按住空格飞外圈 · 松开回内圈' },
  // 自建轨道：跑两圈，分数线按这条轨道能拿到的满分比例算（轨道越精彩，上限越高）。
  { id: 'flume', name: '星光贝壳水道漂流', play: '浪花激流射击', star: 3, zone: 1, laps: 2, custom: true, grades: [0.35, 0.6, 0.8], tickets: [8, 14, 24, 36],
    how: '左右变道吃珍珠、躲小章鱼；点岸边的景物射水花；冲下大坡落水那一下按「压水花」。', keys: 'A / D 变道 · 点击射击 · 空格压水花' },
  { id: 'bumper', name: '海湾碰碰船', play: '涡轮冲撞抢礼盒', star: 4, zone: 4, secs: 45, grades: [260, 520, 820], tickets: [10, 16, 26, 38],
    how: '东岛霓虹水上竞技场，驾驶大喵碰碰船，按「涡轮冲撞」弹飞对手，争抢海面漂流礼盒。', keys: 'A / D 转向 · 空格涡轮冲撞' },
  { id: 'coaster', name: '海豚海上过山车', play: '海湾音律冲浪', star: 4, zone: 1, laps: 2, custom: true, grades: [0.35, 0.6, 0.8], tickets: [8, 14, 24, 36],
    how: '俯冲时按住「欢呼」；急弯顺着倾斜按 ◀ ▶；贴海、水母和彩虹段按「触浪」；快门亮起时按「摆Pose」。', keys: '空格欢呼 · A / D 压弯 · J 触浪 · K 摆Pose' },
]);
export const PARK_RIDE_IDS = Object.freeze(PARK_RIDES.map((r) => r.id));
export const rideOf = (id) => PARK_RIDES.find((r) => r.id === id) || null;

// 乐园星级只看累计赚到的奖券，兑换花掉不会掉星。分岛新设施可通过扩建岛屿提前解锁，也可随星级解锁。
export const PARK_STARS = Object.freeze([0, 60, 180, 360, 640]);
export const parkStar = (state) => PARK_STARS.filter((need) => (state?.earned || 0) >= need).length;
export const nextStarNeed = (state) => PARK_STARS.find((need) => (state?.earned || 0) < need) ?? null;
export const rideUnlocked = (state, id) => {
  const ride = rideOf(id);
  if (!ride) return false;
  if (ride.zone > 1 && parkZone(state) >= ride.zone) return true;
  return parkStar(state) >= ride.star;
};

// 看报价时不能改写或规范化现有园区。真正扩建时再核对一次当前区域和余额。
export function parkExpansionQuote(data) {
  if (!data || typeof data !== 'object') return { ok: false, message: '存档无效' };
  const zone = nextZone(data.park);
  if (!zone) return { ok: false, message: '全部四期海湾群岛已扩建完毕' };
  const coins = data.coins || 0;
  if (coins < zone.cost) return { ok: false, message: `噗灵不够，扩建「${zone.name}」还差 ${zone.cost - coins} 噗灵` };
  return { ok: true, zone: zone.zone, name: zone.name, unlocked: zone.unlocked, cost: zone.cost, coins: coins - zone.cost };
}

export function expandParkZone(data) {
  const offer = parkExpansionQuote(data);
  if (!offer.ok) return offer;
  data.park = normalizeParkState(data.park);
  data.park.zone = offer.zone;
  data.coins = offer.coins;
  return offer;
}

export const GRADE_NAMES = Object.freeze(['C', 'B', 'A', 'S']);
// 自建轨道传入 potential（这条轨道一局能拿到的满分），按比例评级。
export function gradeOf(id, score, potential = 0) {
  const ride = rideOf(id);
  if (!ride) throw new Error('未知游乐设施：' + id);
  const n = Math.max(0, Math.floor(Number(score) || 0));
  const value = ride.custom ? n / Math.max(1, potential) : n;
  const level = ride.grades.filter((need) => value >= need).length;
  return { grade: GRADE_NAMES[level], level, tickets: ride.tickets[level] };
}

// 兑奖亭：只放「星梦游乐园」套装家具，奖券是唯一价钱。
export const PARK_PRIZES = Object.freeze([
  { id: 'pk_lamp', cost: 40 }, { id: 'pk_cotton', cost: 60 }, { id: 'pk_ferris', cost: 90 },
  { id: 'pk_swing', cost: 110 }, { id: 'pk_coaster', cost: 140 }, { id: 'pk_shell', cost: 180 },
]);
export const prizeOf = (id) => PARK_PRIZES.find((p) => p.id === id) || null;

// show 是 20:00 夜间大秀的编排；showDay 记哪一个小镇日已经领过大秀奖券；dividendDay 记哪一个现实日已经领过门票分红；
// rep 是离园游客的累计人数与满意度滑动平均（分红按它算）；zone 是四期群岛扩建等级；paths 是玩家铺设的游园步道。
export function createParkState() {
  return { v: PARK_VERSION, tickets: 0, earned: 0, best: {}, plays: {}, tracks: Object.fromEntries(TRACK_KINDS.map((k) => [k, defaultTrack(k)])), scenery: [],
    show: createShow(), showDay: -1, dividendDay: '', parade: false, rep: { visitors: 0, mood: 60 } };
}

const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);
const isDict = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const rideMap = (raw) => isDict(raw) ? Object.fromEntries(PARK_RIDE_IDS.filter((id) => count(raw[id]) > 0).map((id) => [id, count(raw[id])])) : {};
function cloneSceneryCfg(id, rawCfg) {
  if (!isDict(rawCfg)) return null;
  const out = {};
  const keys = isTrigger(id) ? ['k', 'n', 'd'] : ['p', 'ice', 'salt', 'tier', 'clean'];
  for (const k of keys) if (rawCfg[k] !== undefined) out[k] = rawCfg[k];
  if (!isTrigger(id) && isShellEligible(id)) {
    const sh = normalizeShellConfig(rawCfg);
    if (sh) Object.assign(out, sh);
  }
  return Object.keys(out).length ? out : null;
}
export function normalizeParkState(raw) {
  if (!isDict(raw)) return createParkState();
  const tracks = Object.fromEntries(TRACK_KINDS.map((k) => [k, validTrackShape(k, raw.tracks?.[k]) ? { nodes: raw.tracks[k].nodes.map((n) => [...n]), ok: raw.tracks[k].ok } : defaultTrack(k)]));
  const scenery = (Array.isArray(raw.scenery) ? raw.scenery : []).filter(validScenery).slice(0, MAX_SCENERY).map((e) => {
    const cfg = e[4] ? cloneSceneryCfg(e[0], e[4]) : null;
    return cfg ? [e[0], e[1], e[2], e[3], cfg] : [e[0], e[1], e[2], e[3]];
  });
  const rep = isDict(raw.rep) ? { visitors: count(raw.rep.visitors), mood: Math.min(100, count(raw.rep.mood)) } : { visitors: 0, mood: 60 };
  const out = {
    v: PARK_VERSION, tickets: count(raw.tickets), earned: Math.max(count(raw.earned), count(raw.tickets)),
    best: rideMap(raw.best), plays: rideMap(raw.plays), tracks, scenery,
    show: validShow(raw.show) ? JSON.parse(JSON.stringify(raw.show)) : createShow(),
    showDay: Number.isSafeInteger(raw.showDay) && raw.showDay >= -1 ? raw.showDay : -1,
    dividendDay: typeof raw.dividendDay === 'string' && raw.dividendDay.length <= 12 ? raw.dividendDay : '',
    parade: raw.parade === true, rep,
  };
  if (parkZone(raw) > 1) out.zone = parkZone(raw);
  if (count(raw.shopRevenue) > 0) out.shopRevenue = count(raw.shopRevenue);
  const paths = normalizePaths(raw.paths);
  if (paths.length > 0) out.paths = paths;
  const ops = normalizeOps(raw.ops);
  if (ops) out.ops = ops;
  const fin = normalizeFinanceLedger(raw.fin);
  if (fin) out.fin = fin;
  const rideLife = normalizeRideLife(raw.rideLife);
  if (rideLife) out.rideLife = rideLife;
  return out;
}

const SEQ_IDS = RIDE_SEQUENCES.map((s) => s.id);
const LIVERY_IDS = RIDE_LIVERIES.map((l) => l.id);
const WEATHER_IDS = PARK_WEATHERS.map((w) => w.id);
const SHOP_CFG_KEYS = new Set(['p', 'ice', 'salt', 'tier', 'clean', 'sh', 'sk']);
// 机关绑定：{ k: 哪条轨道, n: 第几根桩, d: 延迟秒数 }；商业服务与休息室配置：{ p, ice, salt, tier, clean, sh, sk }。
const validBinding = (b) => isDict(b) && TRACK_KINDS.includes(b.k) && Number.isSafeInteger(b.n) && b.n >= 0 && b.n < 24 && Number.isFinite(b.d) && b.d >= 0 && b.d <= 2;
const validShopCfg = (c) => Boolean(isDict(c)
  && Object.keys(c).every((k) => SHOP_CFG_KEYS.has(k))
  && (c.p === undefined || (Number.isSafeInteger(c.p) && c.p >= 0 && c.p <= 120))
  && (c.ice === undefined || [0, 1, 2].includes(c.ice))
  && (c.salt === undefined || [0, 1, 2].includes(c.salt))
  && (c.tier === undefined || [0, 1, 2].includes(c.tier))
  && (c.clean === undefined || [1, 2].includes(c.clean))
  && ((c.sh === undefined && c.sk === undefined) || validShellConfig({ ...(c.sh !== undefined ? { sh: c.sh } : {}), ...(c.sk !== undefined ? { sk: c.sk } : {}) })));
const validScenery = (e) => Array.isArray(e) && (e.length === 4 || (e.length === 5 && ((isTrigger(e[0]) && validBinding(e[4])) || (isShellEligible(e[0]) && validShopCfg(e[4]))))) && SCENERY_IDS.includes(e[0]) && [e[1], e[2], e[3]].every(Number.isFinite) && Math.hypot(e[1], e[2] + 2) <= PARK_RADIUS;

function validateParkRideMap(map, key, errors) {
  if (!isDict(map)) { errors.push('游乐园' + key + '应为对象'); return; }
  for (const [id, value] of Object.entries(map)) {
    if (!PARK_RIDE_IDS.includes(id)) errors.push('游乐园' + key + '含有未知设施');
    else if (!Number.isSafeInteger(value) || value < 0 || value > 1e7) errors.push('游乐园' + key + '.' + id + '应为非负整数');
  }
}

export function validateParkState(d) {
  const park = d?.park;
  if (park === undefined) return [];
  if (!isDict(park)) return ['游乐园记录应为对象'];
  const errors = [];
  if (park.v !== undefined && park.v !== PARK_VERSION) errors.push('游乐园记录版本不支持');
  if (park.zone !== undefined && (!Number.isSafeInteger(park.zone) || park.zone < 1 || park.zone > PARK_ZONES.length)) errors.push('游乐园扩建等级不正确');
  for (const key of ['tickets', 'earned', 'shopRevenue']) {
    if (park[key] !== undefined && (!Number.isSafeInteger(park[key]) || park[key] < 0 || park[key] > 1e7)) errors.push('游乐园' + key + '应为非负整数');
  }
  for (const key of ['best', 'plays']) if (park[key] !== undefined) validateParkRideMap(park[key], key, errors);
  if (park.tracks !== undefined && !isDict(park.tracks)) errors.push('游乐园轨道应为对象');
  else if (park.tracks) for (const [kind, track] of Object.entries(park.tracks)) {
    if (!TRACK_KINDS.includes(kind)) errors.push('游乐园轨道含有未知类型');
    else if (!validTrackShape(kind, track)) errors.push('游乐园轨道' + kind + '格式不正确');
  }
  if (park.scenery !== undefined && (!Array.isArray(park.scenery) || park.scenery.length > MAX_SCENERY || !park.scenery.every(validScenery))) {
    errors.push(Array.isArray(park.scenery) && park.scenery.length <= MAX_SCENERY ? '游乐园景物格式不正确' : '游乐园景物应为不超过 ' + MAX_SCENERY + ' 件的列表');
  }
  if (park.paths !== undefined && !validPaths(park.paths)) errors.push('游乐园步道格式不正确');
  if (park.ops !== undefined && !validOps(park.ops)) errors.push('游乐园运营配置格式不正确');
  if (park.show !== undefined && !validShow(park.show)) errors.push('游乐园夜间大秀编排格式不正确');
  if (park.showDay !== undefined && (!Number.isSafeInteger(park.showDay) || park.showDay < -1)) errors.push('游乐园大秀日期不正确');
  if (park.dividendDay !== undefined && (typeof park.dividendDay !== 'string' || park.dividendDay.length > 12)) errors.push('游乐园分红日期不正确');
  if (park.parade !== undefined && typeof park.parade !== 'boolean') errors.push('游乐园巡游开关应为布尔值');
  if (park.rep !== undefined && (!isDict(park.rep) || !Number.isSafeInteger(park.rep.visitors) || park.rep.visitors < 0 || !Number.isFinite(park.rep.mood) || park.rep.mood < 0 || park.rep.mood > 100)) errors.push('游乐园口碑记录不正确');
  if (park.fin !== undefined && !validFinanceLedger(park.fin)) errors.push('游乐园财务账本格式不正确');
  if (park.rideLife !== undefined && !validRideLife(park.rideLife)) errors.push('游乐园设施生命周期记录不正确');
  return errors;
}

// 项目卡与结算共用同一套倍率上限、四舍五入和同乘加成。
export function rideTicketAward(id, base, mult, comp) {
  const companionBonus = comp ? (comp.fav.includes(id) ? comp.favBonus : comp.bonusTickets) : 0;
  const tickets = Math.round(base * Math.max(1, Math.min(2.5, Number(mult) || 1))) + companionBonus;
  return { tickets, companionBonus };
}

// 一局结算：直接改传入的存档对象，返回给结算面板用的摘要。
// mult 是设施三维评级给的奖券倍率；potential 只对自建轨道有意义；若有邀请小镇常住居民同乘，额外获得羁绊奖券与好感。
export function settleRide(data, id, score, { potential = 0, mult = 1 } = {}) {
  const { grade, level, tickets: base } = gradeOf(id, score, potential);
  const park = data.park = normalizeParkState(data.park);
  const comp = companionOf(park.ops?.companion);
  const { tickets, companionBonus } = rideTicketAward(id, base, mult, comp);
  const starBefore = parkStar(park);
  const n = Math.max(0, Math.floor(Number(score) || 0));
  const newBest = n > (park.best[id] || 0);
  if (newBest) park.best[id] = n;
  park.plays[id] = (park.plays[id] || 0) + 1;
  park.tickets += tickets;
  park.earned += tickets;
  if (comp && data.npc && typeof data.npc === 'object') {
    const current = data.npc[comp.id];
    const friend = current && typeof current === 'object' ? current : { t: Number.isSafeInteger(current) ? Math.max(0, current) : 0 };
    friend.t = Math.min(999, (friend.t || 0) + 1);
    data.npc[comp.id] = friend;
  }
  const mayorCert = level >= 2;
  const mayorCertBonus = mayorCert ? (grade === 'S' ? 15 : 10) : 0;
  if (mayorCert) {
    park.rideLife ||= {};
    const curLife = park.rideLife[id] || {};
    park.rideLife[id] = {
      ageDays: curLife.ageDays || 0, builtDay: curLife.builtDay || 0,
      prestigeBonus: Math.max(curLife.prestigeBonus || 0, mayorCertBonus),
      breakdownRisk: curLife.breakdownRisk || 0, lastMaintDay: curLife.lastMaintDay || 0, certLeft: 2,
    };
  }
  const starAfter = parkStar(park);
  const unlocked = PARK_RIDES.filter((r) => r.star > starBefore && r.star <= starAfter
    && !(r.zone > 1 && parkZone(park) >= r.zone)).map((r) => r.id);
  return {
    id, score: n, grade, level, tickets, base, mult,
    companion: comp ? comp.id : null, companionName: comp ? comp.name : null, companionBonus,
    newBest, best: park.best[id], starBefore, starAfter, unlocked, mayorCert, mayorCertBonus,
  };
}

// —— 外场建造 ——
// 轨道改动后要重新试车；检定通过才写 ok:true。
export function saveTrack(data, kind, nodes, tested) {
  const park = data.park = normalizeParkState(data.park), chk = checkTrack(kind, nodes), ok = !!tested && chk.ok;
  const next = { nodes: nodes.map((n) => [...n]), ok };
  if (!validTrackShape(kind, next)) return { ok: false, message: '轨道格式不正确' };
  const gForce = chk.gForce || evalTrackAirtimeAndGForce(next.nodes);
  Object.defineProperty(next, 'gForce', { value: gForce, configurable: true, writable: true, enumerable: false });
  park.tracks[kind] = next;
  return { ...gForce, gForce, ok: true, tested: ok };
}
// 景物用噗灵买，收回时全额退。samples 是当前两条轨道的采样点，用来避让。
export function placeScenery(data, id, x, z, rot = 0, samples = {}) {
  const def = sceneryOf(id), park = data.park = normalizeParkState(data.park);
  if (!def) return { ok: false, message: '没有这件景物' };
  const theme = themeOf(def.theme);
  if (parkStar(park) < theme.star) return { ok: false, message: `乐园到 ★${theme.star} 才能摆「${theme.name}」` };
  if (park.scenery.length >= MAX_SCENERY) return { ok: false, message: `景物最多摆 ${MAX_SCENERY} 件` };
  const issue = placementIssue(park, id, x, z, samples);
  if (issue) return { ok: false, message: issue };
  if ((data.coins || 0) < def.cost) return { ok: false, message: `噗灵不够，还差 ${def.cost - (data.coins || 0)}` };
  data.coins -= def.cost;
  park.scenery.push([id, Math.round(x * 10) / 10, Math.round(z * 10) / 10, rot]);
  return { ok: true, index: park.scenery.length - 1, cost: def.cost };
}
export function removeScenery(data, index) {
  const park = data.park = normalizeParkState(data.park);
  const entry = park.scenery[index];
  if (!entry) return { ok: false, message: '这里没有景物' };
  park.scenery.splice(index, 1);
  const depreciated = (park.fin?.days || 0) >= 1;
  const fullCost = sceneryOf(entry[0]).cost;
  const refund = depreciated ? Math.max(1, Math.round(fullCost * 0.5)) : fullCost;
  data.coins = (data.coins || 0) + refund;
  return { ok: true, refund, depreciated };
}
// 机关绑定到某条轨道的某根桩；轨道桩数变少后超出的绑定在运行时忽略，不会报错。
export function bindTrigger(data, index, kind, node, delay = 0) {
  const park = data.park = normalizeParkState(data.park), e = park.scenery[index];
  if (!e || !isTrigger(e[0])) return { ok: false, message: '只有机关能绑定轨道' };
  const binding = { k: kind, n: Math.round(node), d: Math.round(Math.max(0, Math.min(2, delay)) * 10) / 10 };
  if (!validBinding(binding) || binding.n >= park.tracks[kind].nodes.length) return { ok: false, message: '这根桩不存在' };
  e[4] = binding; e.length = 5;
  return { ok: true, binding };
}
export function unbindTrigger(data, index) {
  const park = data.park = normalizeParkState(data.park), e = park.scenery[index];
  if (!e) return { ok: false };
  e.length = 4;
  return { ok: true };
}
export function rotateScenery(data, index) {
  const park = data.park = normalizeParkState(data.park);
  if (!park.scenery[index]) return { ok: false };
  park.scenery[index][3] = (Math.round(park.scenery[index][3] / (Math.PI / 4)) + 1) % 8 * (Math.PI / 4);
  return { ok: true };
}
export function setSceneryShell(data, index, shellCfg) {
  const park = (data.park = normalizeParkState(data.park));
  const entry = park.scenery[index];
  if (!entry) return { ok: false, message: '找不到该设施或景物' };
  if (!isShellEligible(entry[0])) return { ok: false, message: '该景物暂不支持 Core & Shell 拼搭外壳' };
  if (shellCfg === null) {
    if (isDict(entry[4])) {
      delete entry[4].sh; delete entry[4].sk;
      if (Object.keys(entry[4]).length === 0) entry.length = 4;
    }
    return { ok: true, removed: true, cost: 0, entry, coins: data.coins };
  }
  const merged = isDict(shellCfg) ? { ...(shellCfg.sh === undefined && entry[4]?.sh ? { sh: entry[4].sh } : {}), ...shellCfg } : null;
  if (!merged || !validShellConfig(merged)) return { ok: false, message: '外壳或挂件配置无效' };
  const clean = normalizeShellConfig(merged);
  if (!clean) return { ok: false, message: '外壳或挂件配置无效' };
  const hadShell = Boolean(entry[4]?.sh || entry[4]?.sk);
  const cost = hadShell ? 0 : CORE_SHELL_COST;
  if (cost > 0 && (data.coins || 0) < cost) return { ok: false, message: `噗灵不够，加装外壳需要 ${cost} 噗灵` };
  data.coins = (data.coins || 0) - cost;
  const nextCfg = {};
  if (isDict(entry[4])) for (const k of ['p', 'ice', 'salt', 'tier', 'clean']) if (entry[4][k] !== undefined) nextCfg[k] = entry[4][k];
  Object.assign(nextCfg, clean);
  entry[4] = nextCfg;
  return { ok: true, entry, cfg: nextCfg, cost, coins: data.coins };
}

// —— 游乐园之星式步道铺设（1m×1m 四分之一精细砖、8向箭头引导、四分道路类型）、拆除与蓝图拼搭 ——
const packPathTile = (gx, gz, style, dir, kind) => {
  const k = normalizePathKind(kind), d = normalizePathDir(dir);
  return k !== 'normal' ? [gx, gz, style, d, k] : (d ? [gx, gz, style, d] : [gx, gz, style]);
};
export function placePath(data, x, z, style = 'path_brick', dir = undefined, kind = 'normal') {
  const st = pathOf(style);
  if (!st) return { ok: false, message: '未知步道样式' };
  const park = (data.park = normalizeParkState(data.park));
  const [gx, gz] = snapPath(x, z, park);
  if (gx === null) return { ok: false, message: '只能铺在已开放的浮岛陆地上' };
  const nextDir = dir !== undefined ? normalizePathDir(dir) : 0;
  const nextKind = normalizePathKind(kind);
  park.paths ||= [];
  const idx = park.paths.findIndex((p) => Math.hypot(p[0] - gx, p[1] - gz) < 0.45);
  if (idx >= 0) {
    const curStyle = park.paths[idx][2];
    const curDir = normalizePathDir(park.paths[idx][3] ?? 0);
    const curKind = normalizePathKind(park.paths[idx][4]);
    if (curStyle === style && (dir === undefined || curDir === nextDir) && curKind === nextKind) {
      return { ok: false, message: '这里已经铺过同款步道了' };
    }
    const finalDir = dir !== undefined ? nextDir : curDir;
    park.paths[idx] = packPathTile(gx, gz, style, finalDir, nextKind);
    return { ok: true, replaced: true, rotated: curStyle === style && curKind === nextKind && curDir !== finalDir, tile: park.paths[idx], dir: finalDir, kind: nextKind, coins: data.coins };
  }
  if (park.paths.length >= MAX_PATHS) return { ok: false, message: '步道铺设数量已达上限' };
  if ((data.coins || 0) < st.cost) return { ok: false, message: `噗灵不够，铺设步道需要 ${st.cost} 噗灵` };
  data.coins = (data.coins || 0) - st.cost;
  const tile = packPathTile(gx, gz, style, nextDir, nextKind);
  park.paths.push(tile);
  return { ok: true, tile, dir: nextDir, kind: nextKind, coins: data.coins };
}

export function setPathKind(data, x, z, kind = 'normal') {
  if (!PATH_KIND_IDS.includes(kind)) return { ok: false, message: '未知步道类型' };
  const park = (data.park = normalizeParkState(data.park));
  park.paths ||= [];
  const [gx, gz] = snapPath(x, z, park);
  if (gx === null) return { ok: false, message: '这里没有自铺步道' };
  const idx = park.paths.findIndex((p) => Math.hypot(p[0] - gx, p[1] - gz) < 0.45);
  if (idx < 0) return { ok: false, message: '这里没有自铺步道' };
  const [px, pz, st, dir = 0] = park.paths[idx];
  park.paths[idx] = packPathTile(px, pz, st, dir, kind);
  return { ok: true, tile: park.paths[idx], kind, coins: data.coins };
}

export function rotatePath(data, x, z, step = 2) {
  const park = (data.park = normalizeParkState(data.park));
  park.paths ||= [];
  const [gx, gz] = snapPath(x, z, park);
  if (gx === null) return { ok: false, message: '这里没有自铺步道' };
  const idx = park.paths.findIndex((p) => Math.hypot(p[0] - gx, p[1] - gz) < 0.45);
  if (idx < 0) return { ok: false, message: '这里没有自铺步道' };
  const [px, pz, st, curDir = 0, rawKind] = park.paths[idx];
  const nextDir = normalizePathDir((curDir || 0) + step);
  park.paths[idx] = packPathTile(px, pz, st, nextDir, rawKind);
  return { ok: true, tile: park.paths[idx], dir: nextDir, dirInfo: pathDirOf(nextDir) };
}

export function removePath(data, x, z) {
  const park = (data.park = normalizeParkState(data.park));
  park.paths ||= [];
  const [gx, gz] = snapPath(x, z, park);
  if (gx === null) return { ok: false, message: '这里没有自铺步道' };
  let idx = park.paths.findIndex((p) => Math.hypot(p[0] - gx, p[1] - gz) < 0.45);
  if (idx < 0) idx = park.paths.findIndex((p) => Math.hypot(p[0] - gx, p[1] - gz) < 0.95);
  if (idx < 0) return { ok: false, message: '这里没有自铺步道' };
  const [rx, rz, st, dir, rawKind] = park.paths.splice(idx, 1)[0];
  const refund = pathOf(st)?.cost || 0;
  data.coins = (data.coins || 0) + refund;
  return { ok: true, removed: packPathTile(rx, rz, st, dir, rawKind), refund, coins: data.coins };
}

export function applyPathPreset(data, preset = 'ring') {
  const park = (data.park = normalizeParkState(data.park));
  park.paths ||= [];
  const points = [];
  if (preset === 'ring') {
    for (let z = 20; z >= 7; z -= 1) {
      points.push([0, z, z % 2 ? 'path_brick' : 'path_shell', 0]);
    }
    for (let x = 1; x <= 6; x += 1) {
      const st = x % 2 ? 'path_shell' : 'path_brick';
      points.push([-x, 11, st, 6], [x, 11, st, 2]);
    }
  } else if (preset === 'rainbow') {
    for (let z = 20; z >= 9; z -= 1) points.push([-1, z, 'path_rainbow', 0], [1, z, 'path_rainbow', 4]);
  }
  let added = 0;
  for (const [x, z, st, dir] of points) {
    if (placePath(data, x, z, st, dir).ok) added++;
  }
  return { ok: true, added, total: park.paths.length };
}

export function buildStarterStreet(data, samples = {}) {
  const park = (data.park = normalizeParkState(data.park));
  const blueprints = [
    ['sh_burger', -4.8, 18.2, Math.PI / 2], ['sh_boba', 4.8, 18.2, -Math.PI / 2],
    ['sh_souvenir', -4.8, 14.4, Math.PI / 2], ['sh_icecream', 4.8, 14.4, -Math.PI / 2],
    ['sh_takoyaki', -4.8, 10.8, Math.PI / 2], ['fc_cotton', 4.8, 10.8, -Math.PI / 2],
    ['sv_toilet', -18.5, -5.2, 0], ['sv_firstaid', 18.5, -5.2, 0],
    ['sv_bin', -3.4, 20.2, 0], ['sv_bin', 3.4, 20.2, 0],
  ];
  let placed = 0;
  for (const [id, x, z, ry] of blueprints) {
    if (park.scenery.some((e) => e[0] === id)) continue;
    if (placeScenery(data, id, x, z, ry, samples).ok) placed++;
  }
  const pathRes = applyPathPreset(data, 'ring');
  return { ok: true, placed, pathsAdded: pathRes.added };
}

export function exportBlueprint(data, centerX, centerZ, radius = 8, opts = {}) {
  const park = data?.park ? data.park : data;
  return exportParkBlueprint(park, centerX, centerZ, radius, opts);
}

export function applyBlueprint(data, rawBp, x, z, { rot = 0 } = {}) {
  const park = (data.park = normalizeParkState(data.park));
  const plan = planParkBlueprint(park, rawBp, x, z, { rot });
  if (!plan.ok) return { ok: false, message: plan.reason, reason: plan.reason };
  if ((data.coins || 0) < plan.cost) return { ok: false, message: `噗灵不够，套用蓝图需要 ${plan.cost} 噗灵` };
  data.coins = (data.coins || 0) - plan.cost;
  for (const e of plan.items) {
    const cfg = e[4] ? cloneSceneryCfg(e[0], e[4]) : null;
    park.scenery.push(cfg ? [e[0], e[1], e[2], e[3], cfg] : [e[0], e[1], e[2], e[3]]);
  }
  park.paths ||= [];
  for (const p of plan.paths) {
    const idx = park.paths.findIndex((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 0.45);
    if (idx >= 0) park.paths[idx] = [...p];
    else park.paths.push([...p]);
  }
  return {
    ok: true, addedItems: plan.items.length, addedPaths: plan.paths.length,
    cost: plan.cost, coins: data.coins, blueprint: plan.blueprint,
  };
}

// —— 《游乐园之星》操作：设施运转序列/P35定价/优速通、全面翻新、小卖部配料、员工雇佣与培训 ——
function mutateOps(data, fn) {
  const park = (data.park = normalizeParkState(data.park));
  const rawOps = park.ops ? JSON.parse(JSON.stringify(park.ops)) : {};
  const res = fn(rawOps, park);
  if (res && res.ok === false) return res;
  const next = normalizeOps(rawOps);
  if (next) park.ops = next; else delete park.ops;
  return typeof res === 'function' ? res(park) : res;
}

export function setRideConfig(data, rideId, { sequence, price, fastPass, entranceFee } = {}) {
  const ride = rideId === 'all' ? null : rideOf(rideId);
  if (rideId !== 'all' && !ride) return { ok: false, message: '未知游乐设施' };
  return mutateOps(data, (rawOps) => {
    if (entranceFee !== undefined) {
      const ef = Math.max(0, Math.min(100, Math.round(Number(entranceFee) || 0)));
      if (ef > 0) rawOps.entranceFee = ef; else delete rawOps.entranceFee;
    }
    if (rideId === 'all') {
      if (price === 0) delete rawOps.prices;
    } else {
      if (sequence !== undefined) {
        if (!SEQ_IDS.includes(sequence)) return { ok: false, message: '未知运转序列档位' };
        rawOps.sequences ||= {};
        if (sequence === 'standard') delete rawOps.sequences[rideId];
        else rawOps.sequences[rideId] = sequence;
      }
      if (price !== undefined) {
        const p = Math.round(Number(price) || 0);
        if (p < 0 || p > 120) return { ok: false, message: '票价需在 0～120 噗灵之间' };
        rawOps.prices ||= {};
        if (p === 0) delete rawOps.prices[rideId];
        else rawOps.prices[rideId] = p;
      }
      if (fastPass !== undefined) {
        rawOps.fastPass ||= {};
        if (fastPass) rawOps.fastPass[rideId] = true;
        else delete rawOps.fastPass[rideId];
      }
    }
    return (park) => ({ ok: true, rideId, ops: park.ops || {} });
  });
}

export function overhaulRide(data, rideId = 'all') {
  const cost = rideId === 'all' ? 150 : 60;
  return mutateOps(data, (rawOps, park) => {
    if ((data.coins || 0) < cost) return { ok: false, message: `噗灵不够，检修翻新需要 ${cost} 噗灵` };
    data.coins -= cost;
    rawOps.wear ||= {};
    rawOps.overhauled ||= {};
    const day = park.fin?.days || 0;
    for (const id of (rideId === 'all' ? PARK_RIDE_IDS : [rideId])) {
      if (!PARK_RIDE_IDS.includes(id)) continue;
      delete rawOps.wear[id];
      rawOps.overhauled[id] = true;
      if (park.rideLife?.[id]) {
        park.rideLife[id].lastMaintDay = day;
        park.rideLife[id].breakdownRisk = 0;
      }
    }
    recordParkLedger(park, 'upkeepCost', cost);
    return { ok: true, rideId, cost, coins: data.coins };
  });
}

export function setShopCondiments(data, { index, price, tier, clean, x, z, samples, reset, salt, ice, priceTier, entranceFee, syncSameServe } = {}) {
  const park = (data.park = normalizeParkState(data.park));
  if (!Number.isInteger(index)) return mutateOps(data, (rawOps) => {
    if (entranceFee !== undefined) {
      const ef = Math.max(0, Math.min(100, Math.round(Number(entranceFee) || 0)));
      if (ef > 0) rawOps.entranceFee = ef; else delete rawOps.entranceFee;
    }
    const cur = rawOps.condiments || { salt: 1, ice: 1, priceTier: 1 };
    for (const [k, v] of [['salt', salt], ['ice', ice], ['priceTier', priceTier]]) if ([0, 1, 2].includes(v)) cur[k] = v;
    rawOps.condiments = cur;
    return (p) => ({ ok: true, condiments: p.ops?.condiments || { salt: 1, ice: 1, priceTier: 1 }, entranceFee: p.ops?.entranceFee || 0 });
  });
  const entry = park.scenery?.[index];
  const def = entry && sceneryOf(entry[0]);
  if (!def) return { ok: false, message: '未找到该景物或店铺' };
  if (Number.isFinite(x) && Number.isFinite(z)) {
    const issue = placementIssue(park, entry[0], x, z, samples || {}, index);
    if (issue) return { ok: false, message: issue };
    entry[1] = Math.round(x * 10) / 10; entry[2] = Math.round(z * 10) / 10;
  }
  if (!def.shop) return { ok: true, index, entry, config: null, syncedCount: 0 };
  if (reset) entry.length = 4;
  else {
    const cur = (entry[4] && typeof entry[4] === 'object' && !entry[4].k) ? { ...entry[4] } : {};
    if (price !== undefined) {
      const p = Math.round(Number(price) || 0);
      if (p < 0 || p > 120) return { ok: false, message: '单价需在 0～120 噗灵之间' };
      cur.p = p;
    }
    for (const [k, v] of [['salt', salt], ['ice', ice], ['tier', tier]]) if ([0, 1, 2].includes(v)) cur[k] = v;
    if ([1, 2].includes(clean)) cur.clean = clean;
    if (Object.keys(cur).length) { entry[4] = cur; entry.length = 5; } else entry.length = 4;
  }
  let syncedCount = 1;
  if (syncSameServe && def.shop.serve) {
    syncedCount = 0;
    for (const e of (park.scenery || [])) if (sceneryOf(e[0])?.shop?.serve === def.shop.serve) {
      if (e !== entry) { if (entry.length === 5 && entry[4]) { e[4] = { ...entry[4] }; e.length = 5; } else e.length = 4; }
      syncedCount++;
    }
  }
  return { ok: true, index, entry, config: SHOP_CONDIMENTS.resolve(park, def, entry[4]), syncedCount };
}

export function hireOrTrainStaff(data, roleId) {
  const role = staffRoleOf(roleId);
  if (!role) return { ok: false, message: '未知员工岗位' };
  return mutateOps(data, (rawOps) => {
    rawOps.staff ||= {};
    const curLv = rawOps.staff[roleId] || 0;
    if (curLv >= role.maxLevel) return { ok: false, message: `「${role.name}」已达最高 ★${role.maxLevel} 级大师` };
    const cost = curLv === 0 ? role.hireCost : role.trainCost * curLv;
    if ((data.coins || 0) < cost) return { ok: false, message: `噗灵不够，${curLv === 0 ? '雇佣' : '培训'}「${role.name}」还差 ${cost - (data.coins || 0)} 噗灵` };
    data.coins -= cost;
    const nextLv = curLv + 1;
    rawOps.staff[roleId] = nextLv;
    const list = syncStaffListFromLegacy(rawOps);
    const existing = list.find((m) => m.role === roleId && m.state !== 'resigned');
    if (existing) existing.lv = nextLv;
    else if (list.length < 24) {
      let idx = list.filter((m) => m.role === roleId).length + 1;
      let uid = `staff_${roleId}_${idx}`;
      while (list.some((m) => m.uid === uid)) { idx++; uid = `staff_${roleId}_${idx}`; }
      list.push({ uid, role: roleId, lv: nextLv, energy: 100, happy: 88, rosterId: 'all', state: 'working', shopUid: null });
    }
    rawOps.staffList = list;
    return { ok: true, roleId, name: role.name, level: nextLv, cost, coins: data.coins };
  });
}

// —— 游乐设施自由选址、8向旋转、大师布局蓝图、霓虹涂装、动态天象与大亨挑战引擎 ——
export function moveRide(data, rideId, x, z, ry = undefined, samples = {}) {
  if (!MOVABLE_RIDE_IDS.includes(rideId)) return { ok: false, message: '自建长轨道设施请用轨道工坊调整路线' };
  return mutateOps(data, (rawOps, park) => {
    const issue = ridePlacementIssue(park, rideId, x, z, samples);
    if (issue) return { ok: false, message: issue };
    rawOps.layout ||= {};
    const cur = rideSpot(park, rideId);
    const rx = Math.round(x * 10) / 10, rz = Math.round(z * 10) / 10;
    const rry = Number.isFinite(ry) ? Math.round(ry * 100) / 100 : cur.ry;
    rawOps.layout[rideId] = [rx, rz, rry];
    return (p) => ({ ok: true, rideId, spot: rideSpot(p, rideId) });
  });
}

export function rotateRide(data, rideId, step = Math.PI / 4) {
  if (!MOVABLE_RIDE_IDS.includes(rideId)) return { ok: false, message: '自建轨道不可整体旋转' };
  return mutateOps(data, (rawOps, park) => {
    const cur = rideSpot(park, rideId);
    const stepRad = Number.isFinite(step) ? step : Math.PI / 4;
    const nextRy = (((Math.round((cur.ry + stepRad) / (Math.PI / 4)) % 8) + 8) % 8) * (Math.PI / 4);
    rawOps.layout ||= {};
    rawOps.layout[rideId] = [cur.at[0], cur.at[2], Math.round(nextRy * 100) / 100];
    return (p) => ({ ok: true, rideId, ry: rideSpot(p, rideId).ry, spot: rideSpot(p, rideId) });
  });
}

export function applyParkLayoutPreset(data, presetId = 'default') {
  const preset = layoutPresetOf(presetId) || PARK_LAYOUT_PRESETS[0];
  return mutateOps(data, (rawOps) => {
    const map = preset.layout || preset.spots || {};
    if (preset.id === 'default') delete rawOps.layout;
    else {
      rawOps.layout = {};
      for (const id of MOVABLE_RIDE_IDS) if (map[id]) rawOps.layout[id] = [...map[id]];
    }
    return { ok: true, preset: preset.id, name: preset.name, moved: MOVABLE_RIDE_IDS.length };
  });
}

export function setRideLivery(data, rideId, liveryId = 'default') {
  if (!PARK_RIDE_IDS.includes(rideId)) return { ok: false, message: '未知游乐设施' };
  if (!LIVERY_IDS.includes(liveryId)) return { ok: false, message: '未知涂装款式' };
  return mutateOps(data, (rawOps) => {
    rawOps.liveries ||= {};
    if (liveryId === 'default') delete rawOps.liveries[rideId];
    else rawOps.liveries[rideId] = liveryId;
    return { ok: true, rideId, livery: liveryOf(liveryId) };
  });
}

export function setParkWeather(data, weatherId = 'sunny') {
  if (!WEATHER_IDS.includes(weatherId)) return { ok: false, message: '未知海湾天象' };
  return mutateOps(data, (rawOps) => {
    if (weatherId === 'sunny') delete rawOps.weather;
    else rawOps.weather = weatherId;
    return { ok: true, weather: weatherOf(weatherId) };
  });
}

function certifiedCustomTrack(park, kind) {
  const track = park.tracks[kind], basic = DEFAULT_TRACKS[kind];
  if (!track.ok) return false;
  // 样板轨默认通过安全检定，可直接乘坐；它不代表园长已经自建并试车。
  const changed = track.nodes.length !== basic.length || track.nodes.some((node, i) =>
    nodeBank(node) !== nodeBank(basic[i]) || basic[i].some((part, j) => node[j] !== part));
  return changed && checkTrack(kind, track.nodes).ok;
}

export function evaluateChallenges(rawPark, samples = {}) {
  const park = normalizeParkState(rawPark);
  const ops = park.ops || {};
  const claims = new Set(ops.claims || []);
  const layoutCount = Object.keys(ops.layout || {}).length;
  const pathCount = (park.paths || []).length;
  const shopCount = (park.scenery || []).filter(([id]) => {
    const k = sceneryOf(id)?.shop?.serve || sceneryOf(id)?.kind;
    return k && ['food', 'drink', 'gift', 'toilet', 'firstaid', 'bench', 'bin', 'rest', 'clean', 'atm'].includes(k);
  }).length;
  const hasCondimentOrLivery = Boolean(ops.condiments || Object.keys(ops.liveries || {}).length > 0 || (park.scenery || []).some((e) => e[4] && sceneryOf(e[0])?.shop));
  const sceneryCount = (park.scenery || []).length;
  const maxRating = Math.max(0, ...PARK_RIDE_IDS.map((id) => rideRating(park, id, samples).avg || 0));
  const staffCount = Object.values(ops.staff || {}).reduce((n, lv) => n + (lv > 0 ? 1 : 0), 0);
  const hasOpsTune = Boolean(Object.keys(ops.fastPass || {}).length > 0 || Object.keys(ops.sequences || {}).length > 0);
  const totalPlays = Object.values(park.plays || {}).reduce((a, b) => a + b, 0);
  const trackReady = TRACK_KINDS.some(kind => certifiedCustomTrack(park, kind));
  const star = parkStar(park), zone = parkZone(park), mood = park.rep?.mood || 60;

  const progressMap = {
    ch_layout: { done: layoutCount >= 1 && pathCount >= 8, progress: `设施移位 ${layoutCount}/1 · 步道 ${Math.min(8, pathCount)}/8` },
    ch_street: { done: shopCount >= 4 && hasCondimentOrLivery, progress: `商业服务设施 ${Math.min(4, shopCount)}/4 · 配方/涂装 ${hasCondimentOrLivery ? '已启用' : '未启用'}` },
    ch_scenery: { done: sceneryCount >= 10 && maxRating >= 65, progress: `造景 ${Math.min(10, sceneryCount)}/10 · 最高评级 ${maxRating}/65` },
    ch_ops: { done: staffCount >= 2 && hasOpsTune, progress: `在岗员工 ${Math.min(2, staffCount)}/2 · 档位/优速通 ${hasOpsTune ? '已调校' : '未调校'}` },
    ch_tracks: { done: totalPlays >= 3 || trackReady, progress: `累计游玩 ${Math.min(3, totalPlays)}/3 或自建轨道${trackReady ? '已认证' : '试车'}` },
    ch_empire: { done: (zone >= 2 || star >= 3) && mood >= 65, progress: `群岛 ${zone}期/★${star} · 满意度 ${mood}%/65%` },
  };

  return PARK_CHALLENGES.map((c) => ({
    ...c,
    done: Boolean(progressMap[c.id]?.done),
    claimed: claims.has(c.id),
    progress: progressMap[c.id]?.progress || '',
  }));
}

export function claimChallenge(data, challengeId, samples = {}) {
  const ch = challengeOf(challengeId);
  if (!ch) return { ok: false, message: '未知挑战里程碑' };
  return mutateOps(data, (rawOps, park) => {
    const status = evaluateChallenges(park, samples).find((x) => x.id === challengeId);
    if (!status?.done) return { ok: false, message: `尚未达成「${ch.name}」条件（${status?.progress || ''}）` };
    if (status.claimed) return { ok: false, message: `「${ch.name}」奖励已领取` };
    rawOps.claims = [...new Set([...(rawOps.claims || []), challengeId])];
    data.coins = (data.coins || 0) + ch.coins;
    park.tickets += ch.tickets;
    park.earned += ch.tickets;
    return { ok: true, id: ch.id, name: ch.name, coins: ch.coins, tickets: ch.tickets, totalCoins: data.coins, totalTickets: park.tickets };
  });
}

// 邀请小镇常住居民作为游园同乘伙伴（传 '' 或 null 可取消同行）
export function setParkCompanion(data, residentId = '') {
  return mutateOps(data, (rawOps) => {
    if (!residentId) {
      delete rawOps.companion;
      return { ok: true, companion: null };
    }
    const comp = companionOf(residentId);
    if (!comp) return { ok: false, message: '未找到该小镇常住居民' };
    rawOps.companion = comp.id;
    return { ok: true, companion: comp };
  });
}

// 厨神甜品直送冷链专列：打通小镇家庭厨房料理/果园食材与游乐园甜品摊库存
export function dispatchKitchenSupply(data, mode = 'auto') {
  return mutateOps(data, (rawOps, park) => {
    const cur = Math.max(0, Number(rawOps.kitchenSupply) || 0);
    if (cur >= 900) return { ok: false, message: '园区冷链甜品柜已满载（900+ 份），无需重复补货' };
    const dishes = data?.homestead?.dishes;
    const dishKey = mode !== 'coins' && isDict(dishes) ? Object.keys(dishes).find((k) => Number.isSafeInteger(dishes[k]) && dishes[k] > 0) : null;
    if (dishKey) {
      if (--dishes[dishKey] <= 0) delete dishes[dishKey];
      rawOps.kitchenSupply = Math.min(999, cur + 36); park.tickets += 12; park.earned += 12;
      return { ok: true, source: 'dish', itemKey: dishKey, added: 36, supply: rawOps.kitchenSupply, bonusTickets: 12,
        message: '已从家庭厨房直送 1 道手作料理（转化为 36 份星梦甜品，额外获赠 +12 张奖券）！' };
    }
    const sweetCrops = ['strawberry', 'blueberry', 'peach', 'cherry', 'apple', 'orange', 'lemon'];
    const cropId = mode !== 'coins' && isDict(data?.crops) ? sweetCrops.find((id) => Number.isSafeInteger(data.crops[id]) && data.crops[id] >= 2) : null;
    if (cropId) {
      data.crops[cropId] -= 2; if (data.crops[cropId] <= 0) delete data.crops[cropId];
      rawOps.kitchenSupply = Math.min(999, cur + 28); park.tickets += 8; park.earned += 8;
      return { ok: true, source: 'crop', itemKey: cropId, added: 28, supply: rawOps.kitchenSupply, bonusTickets: 8,
        message: '已从后院果园直送 2 份鲜果原料（转化为 28 份星梦甜品，额外获赠 +8 张奖券）！' };
    }
    const cost = 120;
    if ((data.coins || 0) < cost) return { ok: false, message: `家庭厨房暂无现成甜品，委托小满面包房冷链直送需要 ${cost} 噗灵` };
    data.coins = (data.coins || 0) - cost;
    rawOps.kitchenSupply = Math.min(999, cur + 30);
    return { ok: true, source: 'coins', cost, added: 30, supply: rawOps.kitchenSupply, bonusTickets: 0,
      message: `已委托小满面包房冷链专列直送 +30 份星梦甜品（当前库存 ${rawOps.kitchenSupply} 份）！` };
  });
}

// 记录星梦游园拍立得纪念照（最多保留最近 8 张精选快照，首次抓拍不同主题赠送 +5 张欢庆奖券）
export function recordParkPhoto(data, { title = '星梦海湾留影', sub = '美好瞬间', ride = 'hub' } = {}) {
  return mutateOps(data, (rawOps, park) => {
    const list = Array.isArray(rawOps.photos) ? rawOps.photos : [];
    const safeTitle = String(title || '星梦海湾留影').slice(0, 60), safeSub = String(sub || '美好瞬间').slice(0, 80);
    const isNewTopic = !list.some((p) => p.title === safeTitle);
    const entry = { title: safeTitle, sub: safeSub, ride: PARK_RIDE_IDS.includes(ride) ? ride : 'hub', weather: rawOps.weather || 'sunny', companion: rawOps.companion || '' };
    rawOps.photos = [entry, ...list.filter((p) => !(p.title === safeTitle && p.sub === safeSub))].slice(0, 8);
    const bonusTickets = isNewTopic ? 5 : 0;
    if (bonusTickets > 0) { park.tickets += bonusTickets; park.earned += bonusTickets; }
    return (p) => ({ ok: true, entry, photos: p.ops?.photos || [], bonusTickets, totalTickets: p.tickets });
  });
}

// 供暖暖的家、随身背包、小镇日历与公共建设读取的跨系统游乐园生态快照（纯函数，不修改入参）
export function townParkBrief(rawState = {}) {
  const park = normalizeParkState(rawState?.park ?? rawState);
  const star = parkStar(park), zone = parkZone(park), zoneDef = zoneOf(zone), comp = companionOf(park.ops?.companion);
  const kitchenSupply = Number(park.ops?.kitchenSupply) || 0, photoCount = Array.isArray(park.ops?.photos) ? park.ops.photos.length : 0;
  const mood = Math.round(Number(park.rep?.mood ?? 60)), visitors = Number(park.rep?.visitors) || 0;
  const parts = [`★${star}`, `${zone}/${PARK_ZONES.length}期 · ${zoneDef.name}`, `奖券 ${park.tickets} 张`];
  if (kitchenSupply > 0) parts.push(`甜品冷链 ${kitchenSupply} 份`);
  if (comp) parts.push(`同游：${comp.name}`);
  return {
    star, zone, zoneName: zoneDef.name, tickets: park.tickets, earned: park.earned, companion: comp, kitchenSupply, photoCount, mood, visitors,
    summaryLine: parts.join(' · '), nightShowLine: '每晚 20:00—23:00 入园可遇烟花激光水幕大秀 · 大喵花车巡游全天可开',
  };
}

// 游玩嘉年华街机游艺擂台（套圈王 · 海盗打地鼠 · 大喵幸运转盘）
export function playArcadeGame(data, gameId, roll = null) {
  const game = arcadeOf(gameId);
  if (!game) return { ok: false, message: '未知嘉年华游艺项目' };
  return mutateOps(data, (rawOps, park) => {
    if ((data.coins || 0) < game.cost) return { ok: false, message: `噗灵不够，游玩「${game.name}」需要 ${game.cost} 噗灵` };
    data.coins = (data.coins || 0) - game.cost;
    const plays = (rawOps.arcadePlays || 0) + 1;
    rawOps.arcadePlays = plays;
    const r = Number.isFinite(roll) ? Math.max(0, Math.min(1, roll)) : ((plays * 0.61803398875) % 1);
    const tickets = game.minTickets + Math.round((game.maxTickets - game.minTickets) * r);
    park.tickets += tickets; park.earned += tickets;
    return { ok: true, id: game.id, name: game.name, cost: game.cost, tickets, jackpot: tickets >= game.maxTickets - 3, plays, totalCoins: data.coins, totalTickets: park.tickets };
  });
}

export function parkPrizeQuote(data, id) {
  const prize = prizeOf(id);
  if (!prize) return { ok: false, message: '兑奖亭没有这件奖品' };
  const tickets = count(data.park?.tickets);
  const owned = data.decor?.[id] ?? 0;
  const cost = prize.cost;
  const quote = { id, cost, tickets, owned, left: tickets - cost };
  if (!Number.isSafeInteger(owned) || owned < 0 || !Number.isSafeInteger(owned + 1)) {
    return { ...quote, ok: false, message: '仓库暂时放不下这件奖品' };
  }
  if (tickets < cost) return { ...quote, ok: false, missing: cost - tickets, message: '还差 ' + (cost - tickets) + ' 张奖券' };
  return { ...quote, ok: true };
}

export function redeemPrize(data, id, expected) {
  const offer = parkPrizeQuote(data, id);
  if (!offer.ok) return offer;
  if (expected && ['id', 'cost', 'tickets', 'owned'].some(key => expected[key] !== offer[key])) {
    return { ok: false, message: '奖券或库存变了，请核对后再兑换。' };
  }
  const park = normalizeParkState(data.park);
  park.tickets = offer.left;
  data.park = park;
  data.decor = { ...data.decor, [id]: offer.owned + 1 };
  return { ok: true, id, left: park.tickets, owned: data.decor[id] };
}
