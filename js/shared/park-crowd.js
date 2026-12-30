// 星梦海湾游乐园的游客与夜晚：渡轮 / 栈桥游客的状态机、步道寻路与小卖部消费、头顶心声、大喵团长巡游、20:00 夜间大秀编排与奖励、每日门票分红。
// 纯规则，带固定种子；场景只负责把游客画出来、把心声挂到头顶。
import {
  rideSpot, rideBody, sceneryAround, sceneryOf, prestige, allPathTiles, walkablePathTiles,
  connectedPathTiles, clampToPathTile, weatherOf, pathDirVec, normalizePathDir,
} from './park-scenery.js';
import {
  GROUP_ARCHETYPES, groupArchetypeOf, crowdCapForQuality, THOUGHT_ACTIONS, SHOW_FX_NODES,
} from './park-ops-catalog.js';
import { SHOP_CONDIMENTS, sceneryUid, ensureShopStat, shopStatOf, syncShopRemoved, gateElasticity } from './park-economy.js';
import { stepParkStaff, shopOpenStatus, spawnSecurityThreat } from './park-staff.js';
import {
  evalRideQueue, computeTileCongestion, createFlowFieldCache, scoreTargetUtility, softmaxPick,
} from './park-flow.js';
import { hourClock, clockHour } from './calendar.js';

export const CROWD = Object.freeze({
  max: 120, ferryEvery: 180, firstFerry: 8, ferrySize: [8, 14], residentEvery: 55, residentsAtOnce: 2, stay: [110, 200], speed: 1.7, rideSecs: 6,
  archetypes: SHOP_CONDIMENTS.guestArchetypes,
});
// 栈桥口在岛南边，海鸥号渡轮停西南角；看烟花的人都挤到摩天轮前面的南端观景岬。
export const DOCKS = Object.freeze({ bridge: [0, 21], ferry: [-17, 17], plaza: [0, -2], show: [1, -8] });
export const FERRY_FOLKS = Object.freeze([
  { kind: 'apprentice', name: '邻镇搭配师学徒' }, { kind: 'student', name: '戴草帽的郊游学生' }, { kind: 'traveler', name: '背相机的旅行家' },
]);

// —— 心声 ——
// 每条心声带一句游客的话和一条给玩家的造园建议；tip 为空说明是在夸你。
export const THOUGHTS = Object.freeze({
  wow: { icon: '🤩', name: '造景惊叹', line: (r) => `天呐！${r}周围也太好看了，快帮我拍张照！`, tip: '' },
  thirsty: { icon: '🥤', name: '口渴解馋', line: (r) => `刚从${r}上下来嗓子都喊干了，要是出口有杯冰镇海盐柠檬水或波霸奶茶就完美了~`, tip: (r) => `在${r}出口 12 米内放一座【海盐柠檬水吧】、【波霸茶铺】或【彩虹雪糕车】` },
  hungry: { icon: '🍔', name: '肚子饿了', line: () => '逛了半天肚子咕咕叫，好想吃噗灵芝士汉堡和海盐章鱼烧呀！', tip: () => '在商业街步道旁建造【噗灵芝士汉堡屋】或【海盐章鱼烧屋台】' },
  toilet: { icon: '🚻', name: '寻找洗手间', line: () => '喝完冰饮和奶茶，附近哪里有贝壳洗手间呀？', tip: () => '在游园主干道旁建造【贝壳童话洗手间】' },
  tired: { icon: '🪑', name: '疲惫找座', line: () => '走了好远，腿有点酸，附近有能坐着看海的长椅或医务休息站吗？', tip: () => '在主栈道转角或摩天轮下摆【贝壳双人看海长椅】或【星光医务休息站】' },
  queue: { icon: '⛱️', name: '排队无聊', line: (r) => `${r}好火呀，不过排队有点晒，要是有遮阳花棚和八音盒就好了。`, tip: (r) => `给${r}排队口加【紫藤花遮阳廊架】或几件主题景物` },
  souvenir: { icon: '🎈', name: '想要纪念品', line: () => '看别人手里都牵着发光气球、戴着大喵发箍，我也好想买一个！', tip: () => '在中央广场摆一座【星梦气球小摊】或【大喵耳朵纪念品屋】' },
  shop: { icon: '😋', name: '美食大满足', line: () => '乐园商业街的芝士汉堡和黑糖波霸奶茶太美味啦！', tip: '' },
  route: { icon: '🛤️', name: '漫步花砖道', line: () => '顺着铺好的花砖步道一路逛过去，每个项目都好顺路！', tip: '' },
  show: { icon: '🎆', name: '期待大秀', line: () => '听说今晚八点海湾有烟花秀，我要提前去占个前排位置！', tip: () => '在总控台检查今晚 20:00 的大秀编排' },
  momo: { icon: '🐱', name: '大喵团长', line: () => '大喵团长在跳舞！心情一下子就好起来了！', tip: '' },
  happy: { icon: '😊', name: '玩得开心', line: (r) => `${r}真好玩，再排一次！`, tip: '' },
  bargain: { icon: '💎', name: '票价超值', line: (r) => `${r}的门票比心理预期还划算，太超值啦！`, tip: '' },
  pricier: { icon: '💸', name: '门票太贵', line: (r) => `${r}的票价超出 P/35 心理价位太多了，换个项目玩吧~`, tip: (r) => `在总控台把${r}票价调回 P/35 黄金价，或摆景物拉高设施声望` },
  fastpass: { icon: '⚡', name: '优速通畅玩', line: (r) => `刷⚡优速通走快速通道直接坐上${r}，省下大半排队时间！`, tip: '' },
  nausea: { icon: '🤢', name: '天旋地转', line: (r) => `${r}极限档转得天旋地转，快找医务休息站或长椅缓一缓…`, tip: (r) => `在${r}出口摆【星光医务休息站】或把序列调回标准档` },
  salty: { icon: '🧂', name: '海盐咸香口渴', line: () => '双倍海盐芝士汉堡太香了，就是吃完好渴，快去买杯冰饮！', tip: () => '在汉堡屋旁配一座【波霸茶铺】或【柠檬水吧】承接加盐客流' },
  dirty: { icon: '🗑️', name: '地面有垃圾', line: () => '步道上有果皮纸杯，要是雇个星光清洁工或摆个分类垃圾桶就好了。', tip: () => '在总控台雇佣【🧹星光清洁工】或在步道旁摆【大喵分类垃圾桶】' },
  breakdown: { icon: '🔧', name: '设施待检修', line: (r) => `哎呀，${r}机械磨损需要检修了，希望发条机械师快点修好。`, tip: () => '在总控台雇佣【🔧发条机械师】或点击一键检修翻新' },
  classic: { icon: '👑', name: '传世经典', line: (r) => `不愧是乐园的👑传世经典项目${r}，百玩不厌！`, tip: '' },
  weather: { icon: '🌈', name: '奇观天象', line: (w) => `海湾天际出现了「${w}」，整个游乐园像童话梦境一样美！`, tip: '' },
  kitchen: { icon: '🍮', name: '厨神甜品', line: () => '吃到小镇家庭厨房直送的鲜果甜品，幸福感直接拉满！', tip: '' },
  gate_pricier: { icon: '💸', name: '入园门票太贵', line: () => '大门口的入园通票定价太高了，下次打折再来玩吧~', tip: () => '在总控台降低【入园大门票】价格，或提升乐园星级与口碑' },
  atm: { icon: '🏧', name: '贝壳提款机', line: () => '在星梦贝壳提款机取好噗灵啦，继续逛吃买买买！', tip: '' },
  dirty_toilet: { icon: '🚻', name: '洗手间待保洁', line: () => '贝壳洗手间有点脏了，要是清洁工勤打扫或开星级保洁就好了…', tip: () => '雇佣【🧹星光清洁工】或点选洗手间切换星级香氛保洁' },
  ugly: { icon: '😣', name: '周边太杂乱', line: (r) => `${r || '这里'}附近怎么能看到员工后勤区，好影响童话氛围…`, tip: () => '用【海风绿篱隔断屏】或建筑外壳遮挡员工休息室负向辐射' },
  messy: { icon: '🤢', name: '路面脏乱', line: () => '地上垃圾好多，路过觉得好难受！', tip: () => '增设【大喵分类垃圾桶】并雇佣【🧹星光清洁工】清理' },
  picky_ice: { icon: '🧊', name: '全冰偏凉', line: () => '今天海风不算炎热，全冰饮品喝着有点太凉了…', tip: () => '非酷暑天建议将饮品摊调回微冰或正常冰' },
  crowded: { icon: '👥', name: '步道太挤', line: () => '这段海边步道好挤呀，差点走不动啦！', tip: () => '建议并排加宽主干步道或铺设环形分流线' },
  no_cash: { icon: '🪙', name: '噗灵不够', line: () => '兜里噗灵快花完啦，先去贝壳提款机看看！', tip: () => '沿主路增设【星梦贝壳提款机】并维持乐园满意度' },
  closed: { icon: '🪧', name: '商铺暂闭', line: (r) => `${r || '这家店铺'}挂出了暂闭牌，等售货员休息回来再逛吧~`, tip: () => '增聘机动【🧋商铺售货员】或为休息室装茶吧加速员工回血' },
  pickpocket: { icon: '🚨', name: '小心扒手', line: () => '刚才人多好挤，感觉钱包被蹭了一下！快叫治安官来巡逻！', tip: () => '在人流密集区建【📹CCTV 监控桩】并雇佣【🛡️海湾治安官】追捕扒手' },
  vandal: { icon: '💥', name: '设施遭损', line: (r) => `${r || '路边设施'}被人砸坏了，看着好影响游园心情…`, tip: () => '增派【🛡️海湾治安官】防范破坏，并让【🔧发条机械师】修复受损景物' },
  resign: { icon: '😮‍💨', name: '员工离职', line: (r) => `听说${r || '员工'}过劳又找不到休息室，已经辞职离岗了…`, tip: () => '建造【🏠星湾员工休息室】并合理分配分岛排班，避免员工罢工离职' },
});

const near = (list, x, z, r) => list.some((e) => Math.hypot(e.x - x, e.z - z) <= r);
const sceneryOfKind = (park, ids) => (park?.scenery || [])
  .map(([id, x, z, ry, cfg], index) => ({ id, x, z, ry: ry || 0, cfg, index }))
  .filter((e) => ids.includes(e.id));

const PLAZA_NAV = [[6, 4], [9, -2], [6, -9], [0, -14], [0, -18], [-6, 4], [-9, -2], [-6, -9], [-13, -13], [13, -13]];

// 顺着地砖引导箭头（dir: 0..7）在相邻 1m 地砖（dist <= 1.55m）上追踪有向引导步道链，严禁跨出地砖范围。
export function traceGuidedPath(park, startX, startZ, maxSteps = 28) {
  const tiles = walkablePathTiles(park).filter((t) => t[4] !== 'staff');
  if (!tiles.length) return [];
  let cur = -1, bestD = Infinity;
  for (let i = 0; i < tiles.length; i++) {
    const [tx, tz, st] = tiles[i];
    const d = Math.hypot(startX - tx, startZ - tz) - (st !== 'base' ? 0.25 : 0);
    if (d < bestD) { bestD = d; cur = i; }
  }
  if (cur < 0) return [];
  const used = new Uint8Array(tiles.length);
  const chain = [];
  for (let step = 0; step < maxSteps && cur >= 0; step++) {
    used[cur] = 1;
    const [cx, cz, , rawDir] = tiles[cur];
    chain.push([cx, cz]);
    const [dx, dz] = pathDirVec(normalizePathDir(rawDir ?? 0));
    let nextIdx = -1, bestScore = Infinity;
    for (let j = 0; j < tiles.length; j++) {
      if (used[j]) continue;
      const vx = tiles[j][0] - cx, vz = tiles[j][1] - cz;
      const dist = Math.hypot(vx, vz);
      if (dist < 0.4 || dist > 1.55) continue;
      const align = (vx * dx + vz * dz) / dist;
      if (align < 0.35) continue;
      const score = dist * (1.28 - align * 0.55) * (tiles[j][2] === 'base' ? 1.12 : 0.78);
      if (score < bestScore) { bestScore = score; nextIdx = j; }
    }
    cur = nextIdx;
  }
  return chain;
}

function nearestTilePair(tiles, ax, az, bx, bz, maxDist = Infinity) {
  let sIdx = -1, gIdx = -1, ds = maxDist, dg = maxDist;
  for (let i = 0; i < tiles.length; i++) {
    const [tx, tz] = tiles[i];
    const d1 = Math.hypot(ax - tx, az - tz), d2 = Math.hypot(bx - tx, bz - tz);
    if (d1 < ds) { ds = d1; sIdx = i; }
    if (d2 < dg) { dg = d2; gIdx = i; }
  }
  return [sIdx, gIdx];
}

function runDijkstra(tiles, sIdx, gIdx, edgeCost, unreachableBoth = false) {
  const n = tiles.length;
  if (!n || sIdx < 0 || gIdx < 0) return [];
  if (sIdx === gIdx) return [[tiles[sIdx][0], tiles[sIdx][1]]];
  const distArr = new Float64Array(n).fill(Infinity), prev = new Int16Array(n).fill(-1), vis = new Uint8Array(n);
  distArr[sIdx] = 0;
  for (let step = 0; step < n; step++) {
    let cur = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!vis[i] && distArr[i] < best) { best = distArr[i]; cur = i; }
    if (cur < 0 || cur === gIdx) break;
    vis[cur] = 1;
    const [cx, cz, cStyle, rawDir] = tiles[cur];
    const [dx, dz] = pathDirVec(normalizePathDir(rawDir ?? 0));
    for (let j = 0; j < n; j++) {
      if (vis[j]) continue;
      const vx = tiles[j][0] - cx, vz = tiles[j][1] - cz;
      const cost = edgeCost(Math.hypot(vx, vz), vx, vz, dx, dz, cStyle, tiles[j][4] || 'normal');
      if (cost < Infinity && best + cost < distArr[j]) { distArr[j] = best + cost; prev[j] = cur; }
    }
  }
  if (!Number.isFinite(distArr[gIdx])) {
    return unreachableBoth ? [[tiles[sIdx][0], tiles[sIdx][1]], [tiles[gIdx][0], tiles[gIdx][1]]] : [[tiles[sIdx][0], tiles[sIdx][1]]];
  }
  const chain = [];
  for (let at = gIdx; at !== -1; at = prev[at]) chain.push([tiles[at][0], tiles[at][1]]);
  return chain.reverse();
}

function routeIndices(tiles, sIdx, gIdx, { preferStaff = false, avoidQueue = false } = {}) {
  return runDijkstra(tiles, sIdx, gIdx, (d, vx, vz, dx, dz, _cStyle, nextKind) => {
    if (d > 1.55 || d < 1e-4 || (!preferStaff && nextKind === 'staff')) return Infinity;
    const align = (vx * dx + vz * dz) / d;
    const dirF = align >= 0.35 ? 0.24 : align >= -0.25 ? 0.95 : 2.85;
    return d * dirF * ((preferStaff && nextKind === 'staff') ? 0.65 : (avoidQueue && nextKind === 'queue' ? 1.8 : 1.0));
  });
}

export function routeOnTiles(tiles, ax, az, bx, bz, opts = {}) {
  if (!tiles?.length) return [];
  const [sIdx, gIdx] = nearestTilePair(tiles, ax, az, bx, bz);
  return routeIndices(tiles, sIdx, gIdx, opts);
}

// 沿着步道网格与跨海桥寻路；strict=true 时严格限制在 1m 相邻连通地砖内；staffMode=true 时走员工路。
export function findRoute(park, ax, az, bx, bz, { strict = false, detour = false, staffMode = false, avoidQueue = false } = {}) {
  if (strict) {
    const tiles = connectedPathTiles(park, { includeStaff: Boolean(staffMode) });
    if (!tiles.length) return [];
    const [sIdx, gIdx] = nearestTilePair(tiles, ax, az, bx, bz), opts = { preferStaff: Boolean(staffMode), avoidQueue };
    let chain = routeIndices(tiles, sIdx, gIdx, opts);
    if (detour && chain.length < 13 && tiles.length > 4) {
      let midIdx = sIdx, bestScore = Infinity;
      for (let i = 0; i < tiles.length; i++) {
        const d = Math.hypot(tiles[i][0] - tiles[sIdx][0], tiles[i][1] - tiles[sIdx][1]);
        if (d >= 4 && Math.abs(d - 6) < bestScore) { bestScore = Math.abs(d - 6); midIdx = i; }
      }
      if (midIdx !== sIdx) chain = [...routeIndices(tiles, sIdx, midIdx, opts), ...routeIndices(tiles, midIdx, gIdx, opts).slice(1)];
    }
    return chain.slice(0, 48);
  }
  const crossIsland = Math.hypot(ax, az + 2) > 24 || Math.hypot(bx, bz + 2) > 24;
  if (!park?.paths?.length && !crossIsland) return [];
  const rawBase = staffMode ? allPathTiles(park) : allPathTiles(park).filter((t) => t[4] !== 'staff');
  if (!rawBase.length) return [];
  const tiles = crossIsland ? [...rawBase, ...PLAZA_NAV.map(([x, z]) => [x, z, 'nav', 0, 'normal'])] : rawBase;
  const [sIdx, gIdx] = nearestTilePair(tiles, ax, az, bx, bz, 9.5);
  if (sIdx < 0) return [];
  if (gIdx < 0 || sIdx === gIdx) { const g = traceGuidedPath(park, ax, az, 16); return g.length > 1 ? g : []; }
  return runDijkstra(tiles, sIdx, gIdx, (d, vx, vz, dx, dz, cStyle, nextKind) => {
    if (d > 8.2 || d < 1e-4 || (!staffMode && nextKind === 'staff')) return Infinity;
    const isC = cStyle && cStyle !== 'base' && cStyle !== 'nav', align = (vx * dx + vz * dz) / d;
    const dirF = isC ? (align >= 0.5 ? 0.25 : align >= 0.1 ? 0.65 : align <= -0.45 ? 4.5 : 1.05) : 1.0;
    const kM = (staffMode && nextKind === 'staff') ? 0.65 : (avoidQueue && nextKind === 'queue' ? 1.8 : 1.0);
    return d * dirF * (isC && d <= 1.6 ? 0.78 : 1.0) * kM;
  }, true).slice(0, 48);
}

// 设施的入口（排队口）：固定设施在本体朝广场一侧（随自定义摆放位置动态计算），自建轨道在站台靠岛那一头。
export function rideEntry(rideId, tracks = {}, park = null) {
  const spot = rideSpot(park, rideId);
  if (spot) {
    const custom = park?.ops?.layout?.[rideId];
    const hasRot = custom && (Array.isArray(custom) ? Boolean(custom[2]) : Boolean(custom.ry));
    if (hasRot) return rideBody(rideId, tracks, park).queue;
    // 入口铺通后，游客走到正门排队。未铺路的旧园仍沿用朝向中心广场的候车点。
    if (park?.paths?.length) {
      const [qx, qz] = rideBody(rideId, tracks, park).queue;
      if (connectedPathTiles(park).some(([x, z]) => Math.hypot(x - qx, z - qz) <= 2)) return [qx, qz];
    }
    const [x, , z] = spot.at, d = Math.hypot(x, z + 2) || 1;
    return [x - (x / d) * (spot.r + 1), z - ((z + 2) / d) * (spot.r + 1)];
  }
  const p = tracks[rideId]?.[0];
  return p ? [Math.sign(p.x) * 24.5, p.z] : null;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function createCrowd(seed = 1) {
  return {
    t: 0, rand: rng(seed), visitors: [], litter: [], nextId: 1, nextFerry: CROWD.firstFerry, nextResident: 12, ferryAt: -99,
    groups: new Map(), nextGroupId: 1, flowCache: createFlowFieldCache(), thoughtWindow: [], maxCap: 45,
    threats: [], nextThreatId: 1, securityStats: { arrests: 0, thefts: 0, vandalisms: 0 },
    staffRuntime: [], staffEvents: [], postShowBoostUntil: 0, _wasShow: false,
    earnedCoins: 0, gateRevenue: 0, rideRevenue: 0, shopRevenueDelta: 0,
    gateCoins: 0, rideCoins: 0, shopCoins: 0, cogsCoins: 0, refundCoins: 0,
    cashEvents: [], shopStats: {}, shopStatsByUid: {}, cleanTimer: 0,
    stats: { arrived: 0, left: 0, moodSum: 0, rides: 0, met: 0, unmet: 0, rejectedGate: 0 }, log: [],
  };
}

export function onSceneryRemoved(crowd, park, removedEntry, removedIdx) {
  return syncShopRemoved(crowd, park, removedEntry, removedIdx);
}

const pushCash = (crowd, x, z, text, kind = 'coin') => {
  if (!Array.isArray(crowd.cashEvents)) crowd.cashEvents = [];
  crowd.cashEvents.push({ x, z, text, kind, t: crowd.t });
  if (crowd.cashEvents.length > 12) crowd.cashEvents.shift();
};

const pickGroupArchetype = (r, env) => {
  if (env?.park?.ops?.companion && r() < 0.42) return groupArchetypeOf('vip_town');
  return GROUP_ARCHETYPES[Math.floor(r() * GROUP_ARCHETYPES.length)];
};

function spawn(crowd, at, who, env = null, groupMeta = null) {
  const cap = Math.min(CROWD.max, Number.isFinite(env?.crowdMax) ? env.crowdMax : (crowd.maxCap || 45));
  if (crowd.visitors.length >= cap) return null;
  const r = crowd.rand, id = crowd.nextId++, look = who.look ?? Math.floor(r() * 8);
  const rx = (r() - 0.5) * 0.22, rz = (r() - 0.5) * 0.22;
  r(); r();
  const gArch = groupMeta?.gArch || pickGroupArchetype(r, env);
  const arch = SHOP_CONDIMENTS.guestArchetypes[id % SHOP_CONDIMENTS.guestArchetypes.length];
  const gateFee = Number(env?.park?.ops?.entranceFee) || 0;
  const walletBase = arch.wallet[0] + Math.round(((id * 17) % 100) / 100 * (arch.wallet[1] - arch.wallet[0]));
  if (gateFee > 0 && gateFee > Math.round(58 * arch.priceTolerance * Math.max(0.8, (env?.park?.rep?.mood || 60) / 60)) && crowd.visitors.length >= 2) {
    const tip = THOUGHTS.gate_pricier.tip();
    crowd.log.push({ t: crowd.t, id: 'gate_pricier', ride: '乐园大门', tip, who: who.name });
    if (crowd.log.length > 160) crowd.log.shift();
    crowd.thoughtWindow.push({ t: crowd.t, id: 'gate_pricier', ride: '乐园大门', tip, who: who.name });
    crowd.stats.unmet++; crowd.stats.rejectedGate = (crowd.stats.rejectedGate || 0) + 1;
    return null;
  }
  const tiles = connectedPathTiles(env?.park);
  const startTile = tiles[0] ? [tiles[0][0], tiles[0][1]] : [0, 20];
  const laneOffset = groupMeta?.laneOffset ?? Math.max(-0.26, Math.min(0.26, (r() - 0.5) * 0.44));
  const [sx, sz] = tiles.length ? clampToPathTile(tiles, startTile[0] + rx + laneOffset * 0.35, startTile[1] + rz, 0.35) : [startTile[0] + rx, startTile[1] + rz];
  const initChain = traceGuidedPath(env?.park, startTile[0], startTile[1], 10);
  const firstStep = initChain[1] || initChain[0] || startTile, initEnd = initChain[initChain.length - 1] || startTile;
  const v = {
    id, kind: who.kind, name: who.name, resident: who.resident || null, look,
    groupId: groupMeta?.groupId || null, isLeader: Boolean(groupMeta?.isLeader),
    groupArchetype: gArch.id, companionTag: env?.park?.ops?.companion || null, laneOffset,
    archetype: arch.id, archetypeLabel: arch.label, archetypeIcon: arch.icon,
    x: sx, z: sz, tx: firstStep[0], tz: firstStep[1], goalX: initEnd[0], goalZ: initEnd[1], goalKey: null,
    waypoints: initChain.slice(2), state: 'walk', next: 'choose', timer: 0, mood: 75, walked: 0,
    thirst: arch.initThirst || 0, hunger: arch.initHunger || 0, toilet: 0, tired: 0, nausea: 0,
    tiredRate: arch.tiredRate || 1, thirstRate: arch.thirstRate || 1, pendingToilet: null,
    wallet: Math.max(20, walletBase - gateFee), spent: gateFee, vip: arch.vip,
    tolerance: arch.tolerance, priceTolerance: arch.priceTolerance, preferRides: arch.preferRides,
    patience: 100, atmUsed: false, bag: [], hat: null, holding: false, heldSnack: null,
    queuePos: 0, queueOrder: 0, paidRideFee: 0, rides: 0,
    shopId: null, shopIdx: null, shopUid: null, avoidShopIdx: null, avoidShopUid: null, thought: null,
    leaveAt: crowd.t + CROWD.stay[0] + r() * (CROWD.stay[1] - CROWD.stay[0]), home: startTile, saw: {},
  };
  if (gateFee > 0) {
    crowd.earnedCoins = (crowd.earnedCoins || 0) + gateFee; crowd.gateRevenue = (crowd.gateRevenue || 0) + gateFee;
    crowd.gateCoins = (crowd.gateCoins || 0) + gateFee; pushCash(crowd, v.x, v.z, `+${gateFee}`, 'gate');
  }
  crowd.visitors.push(v); crowd.stats.arrived++;
  return v;
}

const GROUP_LANES = [-0.24, 0.24, -0.08, 0.08];
export function spawnGroup(crowd, at, who, env = null, archId = null, maxCount = Infinity) {
  const r = crowd.rand, gArch = archId ? groupArchetypeOf(archId) : pickGroupArchetype(r, env);
  const count = Math.min(maxCount, gArch.size[0] + Math.floor(r() * (gArch.size[1] - gArch.size[0] + 1)));
  if (count <= 0) return [];
  const groupId = crowd.nextGroupId++, members = [];
  for (let i = 0; i < count; i++) {
    const m = spawn(crowd, at, who, env, { groupId, gArch, isLeader: i === 0, laneOffset: GROUP_LANES[i % GROUP_LANES.length] });
    if (m) members.push(m);
  }
  if (!members.length) return [];
  members[0].isLeader = true;
  if (!(crowd.groups instanceof Map)) crowd.groups = new Map();
  crowd.groups.set(groupId, { id: groupId, archetype: gArch.id, leaderId: members[0].id, memberIds: members.map((m) => m.id), target: null, targetType: null });
  return members;
}

const think = (crowd, v, id, ride = '', good = null) => {
  const def = THOUGHTS[id];
  if (!def) return;
  const tip = typeof def.tip === 'function' ? def.tip(ride) : '';
  v.thought = { id, icon: def.icon, line: def.line(ride), tip, until: crowd.t + 8 };
  crowd.log.push({ t: crowd.t, id, ride, tip, who: v.name });
  if (crowd.log.length > 160) crowd.log.shift();
  if (tip || THOUGHT_ACTIONS[id]) {
    (crowd.thoughtWindow ||= []).push({ t: crowd.t, id, ride, tip, who: v.name });
    while (crowd.thoughtWindow.length > 180 || (crowd.thoughtWindow[0] && crowd.t - crowd.thoughtWindow[0].t > 45)) {
      crowd.thoughtWindow.shift();
    }
  }
  if (good === true) crowd.stats.met++;
  if (good === false) crowd.stats.unmet++;
};

const goTo = (v, x, z, next, park = null, fbX = x, fbZ = z, goalKey = null) => {
  v.state = 'walk';
  v.goalX = x; v.goalZ = z; v.goalKey = goalKey;
  v.waypoints = [];
  const tiles = connectedPathTiles(park);
  const [tx, tz] = tiles.length ? clampToPathTile(tiles, x, z, 0.35) : [fbX, fbZ];
  v.tx = tx; v.tz = tz;
  v.next = next;
};

function applyChoiceTarget(v, pick, park, guidedHit, rand) {
  if (pick.type !== 'ride') {
    v.shopId = pick.id; v.shopIdx = pick.index; v.shopUid = pick.uid; v.target = null;
    return goTo(v, pick.x, pick.z, pick.type, park, pick.shop.x, pick.shop.z, pick.key);
  }
  v.target = pick.id; v.shopId = null; v.shopIdx = null; v.shopUid = null;
  if (pick.guided && guidedHit && guidedHit.chain.length >= 2) {
    v.waypoints = guidedHit.chain.slice(1);
    v.tx = guidedHit.chain[0][0]; v.tz = guidedHit.chain[0][1];
    v.goalX = guidedHit.end[0]; v.goalZ = guidedHit.end[1];
    v.goalKey = pick.key; v.state = 'walk'; v.next = 'queue';
    return;
  }
  const jx = rand ? (rand() - 0.5) * 0.8 : 0, jz = rand ? (rand() - 0.5) * 0.8 : 0;
  goTo(v, pick.x + jx, pick.z + jz, 'queue', park, pick.x, pick.z, pick.key);
}

// 选下一件事：Utility AI 综合评分 + Softmax 挑选；小队队长触发全队协同（各自保留独立生理状态）。
function choose(crowd, v, env, syncGroup = true) {
  const r = crowd.rand;
  if (crowd.t >= v.leaveAt && !env.show) return goTo(v, v.home[0], v.home[1], 'leave', env.park, v.home[0], v.home[1], 'dock:home');
  if (env.show) return goTo(v, DOCKS.show[0] + (r() - 0.5) * 10, DOCKS.show[1] + 6 + r() * 4, 'watch', env.park, DOCKS.show[0], DOCKS.show[1], 'dock:show');
  const atms = sceneryOfKind(env.park, ['sv_atm']);
  if ((v.wallet ?? 160) < 8 && (v.atmUsed || !atms.length || (v.mood ?? 70) < 42) && v.thirst < 0.7 && v.hunger < 0.7 && v.toilet < 0.7) {
    return goTo(v, v.home[0], v.home[1], 'leave', env.park, v.home[0], v.home[1], 'dock:home');
  }
  const qCounts = new Map();
  for (const o of crowd.visitors) {
    if (o.gone) continue;
    if (o.target && (o.state === 'queue' || o.state === 'ride')) qCounts.set('r:' + o.target, (qCounts.get('r:' + o.target) || 0) + 1);
    else if (o.shopIdx !== null && o.shopIdx !== undefined) qCounts.set('s:' + o.shopIdx, (qCounts.get('s:' + o.shopIdx) || 0) + 1);
  }
  const candidates = [], postShow = crowd.t < (crowd.postShowBoostUntil || 0);
  const pushShops = (ids, type) => {
    for (const b of sceneryOfKind(env.park, ids)) {
      const scEntry = env.park?.scenery?.[b.index], st = shopStatOf(crowd, env.park, b.index);
      const cfg = SHOP_CONDIMENTS.resolve(env.park, sceneryOf(b.id), b.cfg, st), ry = scEntry?.[3] || b.ry || 0;
      candidates.push({
        type, id: b.id, index: b.index, uid: scEntry ? sceneryUid(scEntry) : null, x: b.x + Math.sin(ry) * 0.65, z: b.z + Math.cos(ry) * 0.65,
        shop: b, cfg, stat: st, price: cfg.price, queueCount: qCounts.get('s:' + b.index) || 0, key: 'shop:' + b.index,
      });
    }
  };
  if ((v.wallet ?? 160) < 35 && !v.atmUsed && (v.mood ?? 70) >= 42 && crowd.t < v.leaveAt - 15) pushShops(['sv_atm'], 'atm');
  if ((v.toilet || 0) > 0.45) pushShops(['sv_toilet'], 'toilet');
  if ((v.hunger || 0) > 0.45) pushShops(['sh_burger', 'sh_takoyaki', 'fc_cotton'], 'eat');
  if ((v.thirst || 0) > 0.45) pushShops(['fc_lemon', 'fc_cotton', 'sh_boba', 'sh_icecream'], 'buy');
  if ((v.tired || 0) > 0.55 || (v.nausea || 0) > 0.45) pushShops(['fc_bench', 'sv_firstaid'], 'rest');
  if (!v.holding && v.mood >= (postShow ? 55 : 72)) pushShops(['fc_balloon', 'sh_souvenir'], 'balloon');

  const open = env.open.filter((id) => !v.avoidRides?.[id] && rideEntry(id, env.samples, env.park));
  let guidedHit = null;
  if (env.park?.paths?.length) {
    const chain = traceGuidedPath(env.park, v.x, v.z, 24);
    if (chain.length >= 2 && Math.hypot(chain[0][0] - v.x, chain[0][1] - v.z) <= 1.6) {
      const end = chain[chain.length - 1];
      const rideId = open.find((id) => { const ep = rideEntry(id, env.samples, env.park); return ep && Math.hypot(ep[0] - end[0], ep[1] - end[1]) <= 6.5; });
      if (rideId) guidedHit = { rideId, chain, end };
    }
  }
  for (const id of open) {
    const [ex, ez] = rideEntry(id, env.samples, env.park), rate = env.ratings?.[id];
    candidates.push({
      type: 'ride', id, x: ex, z: ez, rating: rate, price: rate?.ticketPrice || 0,
      queueInfo: evalRideQueue(env.park, id, env.heatGrid), queueCount: qCounts.get('r:' + id) || 0,
      guided: guidedHit?.rideId === id, key: 'ride:' + id,
    });
  }
  if (!candidates.length) {
    v.avoidRides = {};
    const far = connectedPathTiles(env.park).filter(([tx, tz]) => Math.hypot(tx - v.x, tz - v.z) >= 2.5);
    const pt = far.length ? far[Math.floor(r() * far.length)] : [DOCKS.plaza[0] + (v.x >= 0 ? -6 : 6), DOCKS.plaza[1] + (v.z >= 0 ? -8 : 11)];
    return goTo(v, pt[0], pt[1], 'choose', env.park, pt[0], pt[1], 'wander');
  }
  const utilCtx = { park: env.park, gateEta: gateElasticity(env.park), weather: weatherOf(env.park?.ops?.weather), show: env.show };
  const scores = candidates.map((c) => scoreTargetUtility(v, c, utilCtx) + (postShow && (c.type === 'buy' || c.type === 'eat' || c.type === 'balloon') ? 1.65 : 0));
  const winner = softmaxPick(candidates, scores, r, 0.32) || candidates[0];
  applyChoiceTarget(v, winner, env.park, guidedHit, r);
  if (syncGroup && v.groupId && v.isLeader && ['ride', 'buy', 'eat', 'balloon', 'rest'].includes(winner.type)) {
    const g = crowd.groups?.get(v.groupId);
    if (g) { g.target = winner.id; g.targetType = winner.type; }
    for (const o of crowd.visitors) {
      if (o === v || o.gone || o.groupId !== v.groupId || o.state !== 'walk') continue;
      if (o.next === 'leave' || o.next === 'toilet' || o.next === 'atm' || (o.toilet || 0) >= 0.7) continue;
      if ((o.wallet ?? 160) < (winner.price || 0) || (winner.type === 'ride' && o.avoidRides?.[winner.id])) continue;
      applyChoiceTarget(o, winner, env.park, null, r);
    }
  }
}

function rejectShop(crowd, v, env, sawKey, thoughtId, label, moodDrop = 4, rawEntry = null, clampNeeds = false) {
  if (!v.saw[sawKey]) { v.saw[sawKey] = true; think(crowd, v, thoughtId, label, false); }
  v.mood = Math.max(0, v.mood - moodDrop);
  if (clampNeeds) {
    if (v.next === 'buy') v.thirst = Math.min(v.thirst, 0.5);
    if (v.next === 'eat') v.hunger = Math.min(v.hunger, 0.5);
    if (v.next === 'toilet') v.toilet = Math.min(v.toilet, 0.5);
    v.avoidShopIdx = v.shopIdx;
    v.avoidShopUid = rawEntry ? sceneryUid(rawEntry) : (v.shopUid || null);
  }
  v.shopId = null; v.shopIdx = null; v.shopUid = null;
  return choose(crowd, v, env);
}

function arrive(crowd, v, env) {
  const next = v.next;
  if (next === 'leave') { v.gone = true; v.shopId = null; v.shopIdx = null; v.shopUid = null; crowd.stats.left++; crowd.stats.moodSum += v.mood; return; }
  if (next === 'choose') return choose(crowd, v, env);
  if (next === 'watch') { v.state = 'watch'; return; }
  if (next === 'rest') { v.state = 'rest'; v.timer = 6; return; }
  if (next === 'atm' || next === 'buy' || next === 'eat' || next === 'toilet' || next === 'balloon') {
    const rawEntry = Number.isInteger(v.shopIdx) ? env.park?.scenery?.[v.shopIdx] : null;
    const def = sceneryOf(rawEntry?.[0] || v.shopId);
    const cfg = SHOP_CONDIMENTS.resolve(env.park, def, rawEntry?.[4], shopStatOf(crowd, env.park, v.shopIdx));
    if (next === 'atm') {
      if (cfg.price > Math.round(15 * (v.priceTolerance || 1))) {
        v.atmUsed = true;
        return rejectShop(crowd, v, env, 'prs_' + (v.shopIdx ?? v.shopId), 'pricier', def?.name || '提款机');
      }
      const ahead = crowd.visitors.filter((o) => o !== v && o.state === 'atm' && (o.shopIdx ?? o.shopId) === (v.shopIdx ?? v.shopId)).length;
      v.state = 'atm'; v.queuePos = ahead; v.queueOrder = ++crowd.nextId; v.timer = 1.6 + ahead * 1.0;
      return;
    }
    const openRes = shopOpenStatus(env.park, crowd, v.shopIdx);
    if (!openRes.open) return rejectShop(crowd, v, env, 'cls_' + (v.shopIdx ?? v.shopId), 'closed', def?.name || '商铺', 4, rawEntry, true);
    const urgent = (next === 'toilet' && v.toilet >= 0.85) || (next === 'buy' && v.thirst >= 0.88) || (next === 'eat' && v.hunger >= 0.88);
    const maxWilling = cfg.fairPrice * (v.priceTolerance || 1) * 1.28;
    const noCash = cfg.price > 0 && (v.wallet ?? 160) < cfg.price;
    if (noCash || (cfg.price > 0 && cfg.price > maxWilling && !urgent)) {
      return rejectShop(crowd, v, env, (noCash ? 'nc_' : 'prs_') + (v.shopIdx ?? v.shopId), noCash ? 'no_cash' : 'pricier', def?.name || '商店', 4, rawEntry, true);
    }
    if (cfg.price > maxWilling && urgent) {
      const pKey = 'prs_' + (v.shopIdx ?? v.shopId);
      if (!v.saw[pKey]) { v.saw[pKey] = true; think(crowd, v, 'pricier', def?.name || '商店', false); }
      v.mood = Math.max(0, v.mood - 5);
    }
    const ahead = crowd.visitors.filter((o) => o !== v && o.state === next && (o.shopIdx ?? o.shopId) === (v.shopIdx ?? v.shopId)).length;
    v.state = next; v.queuePos = ahead; v.queueOrder = ++crowd.nextId;
    v.timer = (2.5 + ahead * 1.4) * (next === 'toilet' && cfg.clean === 2 ? 0.7 : 1);
    return;
  }
  if (next === 'queue') {
    const rate = env.ratings[v.target], name = env.names[v.target] || '';
    const abortRide = (id, key) => {
      if (!v.saw[key]) { v.saw[key] = true; think(crowd, v, id, name, false); }
      v.mood = Math.max(0, v.mood - (id === 'breakdown' ? 5 : 4));
      (v.avoidRides ||= {})[v.target] = true; v.lastRide = v.target;
      return choose(crowd, v, env);
    };
    if (rideNeedsRepair(env.park, v.target, rate)) return abortRide('breakdown', 'bd_' + v.target);
    const etaGate = gateElasticity(env.park);
    const effectiveGolden = rate ? Math.max(4, Math.round(rate.goldenPrice * etaGate)) : 999;
    const maxRidePrice = rate ? effectiveGolden * Math.min(1.35, 1.15 * (v.priceTolerance || 1)) : 999;
    const lowCash = rate && rate.ticketPrice > 0 && (v.wallet ?? 160) < rate.ticketPrice;
    const tooHigh = rate && rate.ticketPrice > 0 && (rate.ticketPrice > effectiveGolden * 1.35 || rate.ticketPrice > maxRidePrice);
    if (lowCash || tooHigh) return abortRide(lowCash ? 'no_cash' : 'pricier', (lowCash ? 'nc_' : 'prr_') + v.target);
    const ahead = rideQueueAhead(crowd.visitors, v.target, v);
    const qInfo = evalRideQueue(env.park, v.target, env.heatGrid), cap = qInfo.capacity || 6;
    const hasFp = Boolean(rate?.priorityPass || qInfo.hasFastpass), isPriority = Boolean(v.vip || (qInfo.hasFastpass && v.fastpass));
    if (ahead >= cap && !(isPriority && hasFp)) {
      if (!v.saw.queue) { v.saw.queue = true; think(crowd, v, 'queue', name, false); }
      v.lastRide = v.target;
      return choose(crowd, v, env);
    }
    v.state = 'queue'; v.patience = 100; v.queuePos = ahead; v.queueOrder = ++crowd.nextId; v.paidRideFee = 0;
    v.timer = rideQueueSeconds(ahead);
    if (isPriority && hasFp) {
      v.timer = Math.max(0.8, v.timer * 0.3); v.queuePos = 0;
      if (!v.saw.fastpass) { v.saw.fastpass = true; think(crowd, v, 'fastpass', name, true); v.mood = Math.min(100, v.mood + 5); }
    } else if (rate && rate.ticketPrice <= rate.goldenPrice * 0.9 && !v.saw.bargain && env.park?.ops?.prices?.[v.target]) {
      v.saw.bargain = true; think(crowd, v, 'bargain', name, true); v.mood = Math.min(100, v.mood + 4);
    }
    const [ex, ez] = rideEntry(v.target, env.samples, env.park);
    const qScore = Math.max(qInfo.queueScenery || 0, prestige(env.park, v.target, env.samples).score);
    if (ahead >= 2 && !near(sceneryOfKind(env.park, ['fc_canopy']), ex, ez, 8) && qScore < 40 && !v.saw.queue) { v.saw.queue = true; think(crowd, v, 'queue', name, false); v.mood -= 3; }
  }
}

// 坐完一个设施：评级越高越开心；造景好就夸，刺激的设施出口没喝的就喊渴；极限档高眩晕会引发头晕。
export function rideWearPerCycle(sequence) {
  return sequence === 'turbo' ? 2.4 : sequence === 'gentle' ? 0.8 : 1.4;
}

function afterRide(crowd, v, env) {
  const id = v.target, rate = env.ratings[id], name = env.names[id] || '';
  v.paidRideFee = 0;
  v.rides++; crowd.stats.rides++; v.lastRide = id;
  v.hunger = Math.min(1, (v.hunger || 0) + 0.35);
  v.mood = Math.max(0, Math.min(100, v.mood + ((rate?.avg || 40) - 45) / 4));
  if (env.park?.ops && v.leadRider !== false) {
    env.park.ops.wear ||= {};
    const wMult = rideWearPerCycle(rate?.sequence);
    env.park.ops.wear[id] = Math.min(85, Math.round(((env.park.ops.wear[id] || 0) + wMult) * 10) / 10);
  }
  v.leadRider = true;
  if (rate?.sequence === 'turbo' && (rate?.efn?.nausea || 0) >= 4.5) {
    v.nausea = Math.min(1, (v.nausea || 0) + 0.75);
    v.tired = Math.min(1, (v.tired || 0) + 0.55);
    const rests = sceneryAround(env.park, id, env.samples, 14).filter((e) => ['fc_bench', 'sv_firstaid'].includes(e.def.id));
    if (!rests.length && !v.saw.nausea) {
      v.saw.nausea = true;
      think(crowd, v, 'nausea', name, false);
      v.mood = Math.max(0, v.mood - 5);
      if ((crowd.litter?.length || 0) < 10) crowd.litter.push({ x: v.x, z: v.z, kind: 'mess' });
      return;
    }
  }
  const booths = sceneryAround(env.park, id, env.samples, 12).filter((e) => ['fc_lemon', 'fc_cotton', 'sh_boba', 'sh_icecream'].includes(e.def.id));
  if ((rate?.wonder || 0) >= 60) {
    v.thirst = Math.min(1, v.thirst + 0.7);
    if (!booths.length) { think(crowd, v, 'thirsty', name, false); v.mood -= 4; return; }
  }
  if (rate?.ageStage === 'classic' && !v.saw.classic) {
    v.saw.classic = true; think(crowd, v, 'classic', name, true); v.mood = Math.min(100, v.mood + 6); return;
  }
  const p = rate?.prestige;
  if (p && p.score >= 80 && p.bonus > 0) { think(crowd, v, 'wow', name, true); v.mood = Math.min(100, v.mood + 6); return; }
  if ((rate?.avg || 0) >= 60) think(crowd, v, 'happy', name, true);
}

export const SHOW_START = hourClock(20), SHOW_END = hourClock(23), SHOW_TEASE = hourClock(19);

function rideQueueAhead(visitors, id, except) {
  return visitors.filter(v => v !== except && v.target === id && (v.state === 'queue' || v.state === 'ride')).length;
}

function rideQueueSeconds(ahead) {
  return ahead === 0 ? 1.5 : 2 + ahead * 2.5;
}

// 采用普通游客进队时的初始计时。优速通与成批上座会改变实际等待。
export function rideQueueEstimate(park, id, visitors, heatGrid) {
  const queue = evalRideQueue(park, id, heatGrid);
  const ahead = rideQueueAhead(visitors, id);
  const delay = ahead >= queue.capacity ? '普通队已满' : '普通队约 ' + Math.ceil(rideQueueSeconds(ahead)) + ' 秒';
  return { ...queue, ahead, delay };
}

// 检修影响游客候乘和运营。园长自己试乘仍沿用星级、岛域和轨道检定条件。
export function rideNeedsRepair(park, id, rating) {
  return (park?.ops?.wear?.[id] || 0) > 75 || (rating?.reliability ?? 100) < 25;
}

export function showWindow(park, clock, day) {
  if (park.showDay === day) return 'played';
  if (clock >= SHOW_END) return 'closed';
  if (clock >= SHOW_START) return 'ready';
  return clock >= SHOW_TEASE ? 'soon' : 'later';
}

// 5 点换小镇日。凌晨的下一场已在当晚，避免误写成明晚。
export function showNotice(park, clock, day, postponedDay) {
  const phase = showWindow(park, clock, day);
  const hour = clockHour(clock);
  if (phase === 'played' || phase === 'closed') {
    const next = hour < 5 ? '今晚' : '明晚';
    return (phase === 'played' ? '本场已结算' : '本场已过开演时间') + ' · 下场' + next + ' 20:00';
  }
  if (phase === 'ready') return postponedDay === day ? '本场已暂停 · 23:00 前可重新开演' : '开演时间到了 · 23:00 前回到园区即可开演';
  const mins = Math.ceil((20 - hour) * 60 - 1e-8);
  const span = [Math.floor(mins / 60) && Math.floor(mins / 60) + ' 小时', mins % 60 && (mins % 60) + ' 分'].filter(Boolean).join(' ');
  return '今晚 20:00 · 还差 ' + (span || '不到 1 分') + '（小镇时间）';
}

function finishVisitorAction(crowd, v, env, recShop) {
  const rawShop = Number.isInteger(v.shopIdx) ? env.park?.scenery?.[v.shopIdx] : null;
  const shopDef = sceneryOf(rawShop?.[0] || v.shopId);
  const shopCfg = SHOP_CONDIMENTS.resolve(env.park, shopDef, rawShop?.[4], shopStatOf(crowd, env.park, v.shopIdx));
  const kMult = (env.park?.ops?.kitchenSupply || 0) > 0 ? 1.35 : 1;
  const chargeShop = (price, rawCost, isToilet = false, cleanLv = 1, cashKind = 'shop', cashText = null) => {
    const coldChain = (v.state === 'buy' || v.state === 'eat') && kMult > 1;
    const effCost = coldChain ? Math.floor((rawCost || 0) * 0.5) : Math.round(rawCost || 0);
    crowd.earnedCoins = (crowd.earnedCoins || 0) + (price - effCost);
    crowd.shopRevenueDelta = (crowd.shopRevenueDelta || 0) + price;
    crowd.shopCoins = (crowd.shopCoins || 0) + price; crowd.cogsCoins = (crowd.cogsCoins || 0) + effCost;
    v.spent = (v.spent || 0) + price;
    const st = recShop(v.shopIdx, price, effCost, isToilet, cleanLv);
    if (price > 0 || cashText) pushCash(crowd, v.x, v.z, cashText || `+${price}`, cashKind);
    return st;
  };
  if (v.state === 'ride') afterRide(crowd, v, env);
  else if (v.state === 'buy' || v.state === 'eat') {
    const price = shopCfg.price, isBuy = v.state === 'buy';
    const gArch = groupArchetypeOf(v.groupArchetype), weather = weatherOf(env.park?.ops?.weather);
    v.wallet = Math.max(0, (v.wallet || 160) - price);
    chargeShop(price, shopCfg.unitCost || 0);
    if (env.park?.ops?.kitchenSupply > 0 && --env.park.ops.kitchenSupply <= 0) delete env.park.ops.kitchenSupply;
    if (shopDef && !v.bag.includes(shopDef.name)) v.bag.push(shopDef.name);
    v.heldSnack = { kind: isBuy ? 'drink' : 'food', until: crowd.t + 28 };
    v.tired = Math.max(0, (v.tired || 0) - (shopCfg.energyRestore || 0));
    v.toilet = Math.min(1, (v.toilet || 0) + (shopCfg.toiletGain || 0) * 0.45);
    if ((shopCfg.delayedToiletGain || 0) > 0) v.pendingToilet = { at: crowd.t + 26, gain: shopCfg.delayedToiletGain };
    let pickyHit = false;
    if (isBuy) {
      v.thirst = 0;
      if (shopCfg.ice === 2 && weather.id !== 'heatwave' && gArch.pickyIce && !v.saw.picky_ice) {
        pickyHit = true; v.saw.picky_ice = true; v.mood = Math.max(0, v.mood - 3);
        think(crowd, v, 'picky_ice', shopDef?.name || '', false);
      } else if (weather.id === 'heatwave' && shopCfg.ice >= 1) v.mood = Math.min(100, v.mood + 4);
    } else { v.hunger = 0; v.thirst = Math.min(1, (v.thirst || 0) + shopCfg.thirstGain); }
    v.mood = Math.min(100, v.mood + shopCfg.moodAdd);
    if (!pickyHit) think(crowd, v, (!isBuy && shopCfg.salt === 2) ? 'salty' : (kMult > 1 ? 'kitchen' : 'shop'), '', true);
    if (!near(sceneryOfKind(env.park, ['sv_bin']), v.x, v.z, 10) && (crowd.litter?.length || 0) < 12 && crowd.rand() < (gArch.litterProb ?? 0.12)) {
      crowd.litter.push({ x: v.x, z: v.z, kind: isBuy ? 'cup' : 'wrap' });
    }
  } else if (v.state === 'toilet') {
    const price = shopCfg.price;
    v.wallet = Math.max(0, (v.wallet || 160) - price); v.toilet = 0;
    const st = chargeShop(price, shopCfg.unitCost || 0, true, shopCfg.clean);
    if (st && st.dirt >= 65) { think(crowd, v, 'dirty_toilet', '', false); v.mood = Math.max(0, v.mood - 3); }
    else v.mood = Math.min(100, v.mood + shopCfg.moodAdd);
  } else if (v.state === 'balloon') {
    const price = shopCfg.price;
    v.wallet = Math.max(0, (v.wallet || 160) - price);
    chargeShop(price, shopCfg.unitCost || 0);
    if (shopDef && !v.bag.includes(shopDef.name)) v.bag.push(shopDef.name);
    if (shopDef?.id === 'sh_souvenir') v.hat = v.id % 2 === 0 ? 'momo_ears' : 'star_crown';
    v.holding = true; v.mood = Math.min(100, v.mood + shopCfg.moodAdd);
  } else if (v.state === 'atm') {
    const fee = shopCfg.price || 0;
    v.wallet = (v.wallet || 0) + 120 - fee; v.atmUsed = true;
    chargeShop(fee, 0, false, 1, 'atm', fee > 0 ? `+${fee}` : '🏧+120');
    think(crowd, v, 'atm', '', true);
  } else if (v.state === 'rest') { v.tired = 0; v.nausea = 0; v.walked = 0; v.mood = Math.min(100, v.mood + 5); }
  v.shopId = null; v.shopIdx = null; v.shopUid = null; v.goalKey = null; v.queuePos = 0;
  if ((crowd.litter?.length || 0) >= 3 && !v.saw.dirty && !(env.park?.ops?.staff?.janitor > 0)) {
    v.saw.dirty = true; think(crowd, v, 'dirty', '', false); v.mood = Math.max(0, v.mood - 3);
  }
  if (v.toilet > 0.65 && !v.saw.toilet && !sceneryOfKind(env.park, ['sv_toilet']).length) { v.saw.toilet = true; think(crowd, v, 'toilet', '', false); }
  if (v.hunger > 0.65 && !v.saw.hungry && !sceneryOfKind(env.park, ['sh_burger', 'sh_takoyaki']).length) { v.saw.hungry = true; think(crowd, v, 'hungry', '', false); }
  if (!v.holding && v.mood >= 85 && !v.saw.souvenir && !sceneryOfKind(env.park, ['fc_balloon', 'sh_souvenir']).length) { v.saw.souvenir = true; think(crowd, v, 'souvenir', '', false); }
  choose(crowd, v, env);
}

function stepSecurityThreats(crowd, dt, env) {
  crowd.threats ||= []; crowd.securityStats ||= { arrests: 0, thefts: 0, vandalisms: 0 };
  if (!env.show && crowd.visitors.length >= 14) {
    crowd._threatCd = (crowd._threatCd ?? 20) - dt;
    if (crowd._threatCd <= 0) {
      crowd._threatCd = 24;
      const angry = crowd.visitors.find((v) => !v.gone && v.mood < 25 && !v._vandalSpawned);
      if (angry) { angry._vandalSpawned = true; spawnSecurityThreat(crowd, 'vandal', angry.x, angry.z); }
      else if (crowd.visitors.length >= 18 && crowd.threats.length < 2 && crowd.rand() < Math.min(0.45, (crowd.visitors.length - 14) / 50)) {
        const host = crowd.visitors[Math.floor(crowd.rand() * crowd.visitors.length)];
        if (host && !host.gone) spawnSecurityThreat(crowd, 'pickpocket', host.x, host.z);
      }
    }
  }
  const props = sceneryOfKind(env.park, ['fc_bench', 'sv_bin']);
  for (const th of crowd.threats) {
    if (th.active === false || (th._cd = (th._cd ?? 0) - dt) > 0) continue;
    th._cd = 4.5;
    if (th.kind === 'pickpocket') {
      const victim = crowd.visitors.find((v) => !v.gone && !v.vip && Math.hypot(v.x - th.x, v.z - th.z) <= 2.5);
      if (!victim) continue;
      victim.wallet = Math.max(0, (victim.wallet || 0) - Math.min(10, victim.wallet || 0));
      victim.mood = Math.max(0, victim.mood - 10);
      crowd.securityStats.thefts++;
      think(crowd, victim, 'pickpocket', '', false);
    } else if (th.kind === 'vandal' && !th.didDamage && env.park) {
      const target = props.find((p) => !env.park.ops?.damagedScenery?.[sceneryUid(env.park.scenery[p.index])] && Math.hypot(p.x - th.x, p.z - th.z) <= 6.5);
      if (!target) continue;
      const uid = sceneryUid(env.park.scenery[target.index]), label = sceneryOf(target.id)?.name || '设施';
      env.park.ops ||= {}; env.park.ops.damagedScenery ||= {}; env.park.ops.damagedScenery[uid] = 1;
      th.didDamage = true; crowd.securityStats.vandalisms++;
      const witness = crowd.visitors.find((v) => !v.gone && Math.hypot(v.x - target.x, v.z - target.z) <= 10);
      if (witness) { witness.mood = Math.max(0, witness.mood - 6); think(crowd, witness, 'vandal', label, false); }
      else { crowd.log.push({ t: crowd.t, id: 'vandal', ride: label, tip: THOUGHTS.vandal.tip(), who: '巡防播报' }); (crowd.thoughtWindow ||= []).push({ t: crowd.t, id: 'vandal', ride: label, tip: THOUGHTS.vandal.tip(), who: '巡防播报' }); }
    }
  }
  crowd.threats = crowd.threats.filter((t) => t.active !== false && (crowd.t - (t.t || 0)) <= 60);
}

function pickQueueBatch(crowd, rideId, cap, mergeEnabled) {
  const waiting = crowd.visitors.filter((o) => o.state === 'queue' && o.target === rideId).sort((a, b) => (a.queueOrder || a.id) - (b.queueOrder || b.id));
  if (!waiting.length || !mergeEnabled) return waiting.slice(0, cap);
  const fp = waiting.filter((o) => o.vip || o.fastpass), reg = waiting.filter((o) => !(o.vip || o.fastpass));
  const streaks = (crowd.fpStreak ||= {});
  let streak = streaks[rideId] || 0, out = [];
  while (out.length < cap && (fp.length || reg.length)) {
    if (!fp.length) { out.push(reg.shift()); streak = 0; }
    else if (!reg.length) { out.push(fp.shift()); streak = Math.min(3, streak + 1); }
    else if (streak < 3) { out.push(fp.shift()); streak += 1; }
    else { out.push(reg.shift()); streak = 0; }
  }
  streaks[rideId] = streak;
  return out;
}

export function boardRider(crowd, rider, rate, env, isLead = true, hasFastpass = false) {
  rider.state = 'ride'; rider.queuePos = 0; rider.leadRider = isLead;
  rider.timer = rate?.cycleDurationSec || CROWD.rideSecs;
  if (!rate || !env.park?.ops) return;
  const fee = rate.ticketPrice + ((rate.priorityPass || hasFastpass) && (rider.vip || rider.fastpass) ? 10 : 0);
  rider.wallet = Math.max(0, (rider.wallet || 160) - fee); rider.spent = (rider.spent || 0) + fee; rider.paidRideFee = fee;
  crowd.earnedCoins = (crowd.earnedCoins || 0) + fee; crowd.rideRevenue = (crowd.rideRevenue || 0) + fee; crowd.rideCoins = (crowd.rideCoins || 0) + fee;
  if (fee > 0) pushCash(crowd, rider.x, rider.z, `+${fee}`, 'ticket');
}

function stepVisitorWalk(crowd, v, dt, env, pathTiles, congMap, tease) {
  const archSpeed = groupArchetypeOf(v.groupArchetype).speedMult || 1;
  v.walked += dt;
  v.tired = Math.min(1, v.tired + (dt / 150) * (v.tiredRate || 1));
  if (v.walked > 90 && !v.saw.tired && !near(sceneryOfKind(env.park, ['fc_bench', 'sv_firstaid']), v.x, v.z, 15)) {
    v.saw.tired = true; think(crowd, v, 'tired', '', false); v.mood -= 3;
  }
  if (tease && !v.saw.show) { v.saw.show = true; think(crowd, v, 'show', ''); }
  if (pathTiles.length && !pathTiles.some(([tx, tz]) => Math.abs(v.x - tx) <= 0.5 && Math.abs(v.z - tz) <= 0.5)) {
    [v.x, v.z] = clampToPathTile(pathTiles, v.x, v.z, 0.35);
  }
  let rem = CROWD.speed * archSpeed * dt;
  if (v.waypoints?.length) {
    const dens = congMap.get(`${Math.round(v.x)},${Math.round(v.z)}`) || 0;
    let wRem = rem * (dens <= 2 ? 1 : Math.max(0.52, 1 - (dens - 2) * 0.08));
    while (wRem > 1e-4 && v.state === 'walk') {
      const dx = v.tx - v.x, dz = v.tz - v.z, d = Math.hypot(dx, dz);
      if (d > wRem) { v.x += (dx / d) * wRem; v.z += (dz / d) * wRem; break; }
      v.x = v.tx; v.z = v.tz; wRem -= d;
      if (v.waypoints.length) {
        const nxt = v.waypoints.shift(); v.tx = nxt[0]; v.tz = nxt[1];
        if (!v.saw.route && env.park?.paths?.length) { v.saw.route = true; think(crowd, v, 'route', '', true); }
      } else { arrive(crowd, v, env); break; }
    }
    if (pathTiles.length) [v.x, v.z] = clampToPathTile(pathTiles, v.x, v.z, 0.35);
    return;
  }
  const flow = (crowd.flowCache ||= createFlowFieldCache());
  for (let guard = 0; rem > 1e-4 && v.state === 'walk' && guard < 8; guard++) {
    const st = flow.step(v, Number.isFinite(v.goalX) ? v.goalX : v.home[0], Number.isFinite(v.goalZ) ? v.goalZ : v.home[1], pathTiles, congMap, v.goalKey);
    if (st.density >= 5 && !v.saw.crowded) { v.saw.crowded = true; think(crowd, v, 'crowded', '', false); v.mood = Math.max(0, v.mood - 2); }
    v.tx = st.tx; v.tz = st.tz;
    const lane = st.atGoal ? (v.laneOffset || 0) * 0.45 : (v.laneOffset || 0);
    const destX = st.tx + (st.perpX || 0) * lane, destZ = st.tz + (st.perpZ || 0) * lane;
    const dx = destX - v.x, dz = destZ - v.z, d = Math.hypot(dx, dz), maxMove = rem * st.crowdSpeedFactor;
    if (st.blocked || (st.atGoal && (d <= maxMove || Math.hypot(st.tx - v.x, st.tz - v.z) <= 0.45))) {
      if (Math.hypot(st.tx - v.x, st.tz - v.z) <= 0.45 || st.atGoal) {
        if (pathTiles.length && st.atGoal) [v.x, v.z] = clampToPathTile(pathTiles, destX, destZ, 0.35);
        arrive(crowd, v, env); break;
      }
      if (d > maxMove && d > 1e-4) { v.x += (dx / d) * maxMove; v.z += (dz / d) * maxMove; } else { v.x = destX; v.z = destZ; }
      break;
    }
    if (d < 1e-4) break;
    if (d > maxMove) { v.x += (dx / d) * maxMove; v.z += (dz / d) * maxMove; break; }
    v.x = destX; v.z = destZ; rem = Math.max(0, rem - d / st.crowdSpeedFactor);
  }
  if (pathTiles.length) [v.x, v.z] = clampToPathTile(pathTiles, v.x, v.z, 0.35);
}

function handleRideBreakdown(crowd, v, env, refund) {
  if (refund && (v.paidRideFee || 0) > 0) {
    const rf = v.paidRideFee; v.paidRideFee = 0;
    v.wallet = (v.wallet || 0) + rf; v.spent = Math.max(0, (v.spent || 0) - rf);
    crowd.refundCoins = (crowd.refundCoins || 0) + rf; crowd.earnedCoins = (crowd.earnedCoins || 0) - rf;
    pushCash(crowd, v.x, v.z, '-' + rf + ' 退票', 'warn');
  }
  if (refund || !v.saw['bd_' + v.target]) { v.saw['bd_' + v.target] = true; think(crowd, v, 'breakdown', env.names[v.target] || '', false); }
  v.mood = Math.max(0, v.mood - (refund ? 8 : 5));
  (v.avoidRides ||= {})[v.target] = true; v.lastRide = v.target; v.queuePos = 0;
  choose(crowd, v, env);
}

// env: { park, samples, ratings, names, open:[可坐的设施], clock, show:是否正在放大秀, parade:{x,z}|null }
export function stepCrowd(crowd, dt, env) {
  crowd.t += dt;
  const r = crowd.rand, qEst = env.parkQuality ?? (env.park?.rep?.mood ?? 60);
  crowd.maxCap = Number.isFinite(env.crowdMax) ? Math.min(CROWD.max, env.crowdMax) : crowdCapForQuality(qEst);
  if (crowd.t >= crowd.nextFerry) {
    crowd.nextFerry = crowd.t + CROWD.ferryEvery; crowd.ferryAt = crowd.t;
    let left = Math.min(CROWD.ferrySize[0] + Math.floor(r() * (CROWD.ferrySize[1] - CROWD.ferrySize[0] + 1)), Math.max(0, crowd.maxCap - crowd.visitors.length)), guard = 0;
    while (left > 0 && guard++ < 8) {
      const batch = spawnGroup(crowd, DOCKS.ferry, FERRY_FOLKS[Math.floor(r() * FERRY_FOLKS.length)], env, null, left);
      left -= batch.length || 2;
    }
  }
  if (crowd.t >= crowd.nextResident) {
    crowd.nextResident = crowd.t + CROWD.residentEvery;
    const here = new Set(crowd.visitors.map((v) => v.resident).filter(Boolean));
    const free = (env.residents || []).filter((p) => !here.has(p.id));
    if (here.size < CROWD.residentsAtOnce && free.length) { const p = free[Math.floor(r() * free.length)]; spawn(crowd, DOCKS.bridge, { kind: 'resident', name: p.name, resident: p.id, look: p.look }, env); }
  }
  const tease = env.clock >= SHOW_TEASE && env.clock < SHOW_START;
  if (env.show) crowd._wasShow = true;
  else if (crowd._wasShow) { crowd._wasShow = false; crowd.postShowBoostUntil = crowd.t + 120; }
  const weather = weatherOf(env.park?.ops?.weather), pathTiles = connectedPathTiles(env.park);
  const congMap = computeTileCongestion(crowd.visitors, crowd._congMap ||= new Map()), litterList = env.litter || crowd.litter || [];
  const qEvalCache = {}, boardedRides = new Set(), justBoarded = new Set(), qGroups = new Map();
  const getQEval = (rid) => (qEvalCache[rid] ||= evalRideQueue(env.park, rid, env.heatGrid));
  for (const v of crowd.visitors) {
    const key = (v.state === 'queue' && v.target) ? `ride:${v.target}` : (['buy', 'eat', 'toilet', 'balloon', 'atm'].includes(v.state) && (v.shopIdx !== null || v.shopId)) ? `shop:${v.shopIdx ?? v.shopId}` : null;
    if (!key) { v.queuePos = 0; continue; }
    (qGroups.get(key) || (qGroups.set(key, []), qGroups.get(key))).push(v);
  }
  for (const arr of qGroups.values()) { arr.sort((a, b) => (a.queueOrder || a.id) - (b.queueOrder || b.id)); arr.forEach((v, i) => { v.queuePos = i; }); }
  const recShop = (idx, price, cost = 0, isToilet = false, cleanLv = 1) => {
    const s = ensureShopStat(crowd, env.park, idx); if (!s) return null;
    s.sales++; s.rev += price; s.profit = (s.profit || 0) + (price - cost);
    if (isToilet) s.dirt = Math.min(100, (s.dirt || 0) + (cleanLv === 2 ? 7 : 13));
    return s;
  };
  for (const v of crowd.visitors) {
    if (v.thought && crowd.t > v.thought.until) v.thought = null;
    if (v.heldSnack && crowd.t > v.heldSnack.until) v.heldSnack = null;
    if (v.pendingToilet && crowd.t >= v.pendingToilet.at) { v.toilet = Math.min(1, (v.toilet || 0) + v.pendingToilet.gain); v.pendingToilet = null; }
    if (weather.moodRate > 0) v.mood = Math.min(100, v.mood + weather.moodRate * dt);
    if (weather.id === 'aurora') v.mood = Math.min(100, v.mood + 0.25 * dt);
    if (weather.id === 'sakura' && v.groupArchetype === 'couple') v.mood = Math.min(100, v.mood + 0.3 * dt);
    if (weather.id === 'heatwave' || weather.thirstMult > 1) v.thirst = Math.min(1, (v.thirst || 0) + (weather.id === 'heatwave' ? 1.55 : weather.thirstMult - 1) * 0.012 * dt * (v.thirstRate || 1));
    if (weather.id !== 'sunny' && !v.saw.weather && v.walked > 6) { v.saw.weather = true; think(crowd, v, 'weather', weather.name, true); }
    if (litterList.length && v.state !== 'ride' && litterList.some((lit) => Math.hypot(v.x - (lit?.x ?? lit?.[0] ?? 9e9), v.z - (lit?.z ?? lit?.[1] ?? 9e9)) <= 3.5)) {
      v.nausea = Math.min(1, (v.nausea || 0) + 0.08 * dt);
      if (!v.saw.messy) { v.saw.messy = true; think(crowd, v, 'messy', '', false); v.mood = Math.max(0, v.mood - 3); }
    }
    if (env.heatGrid && v.state === 'walk' && (env.heatGrid.getCell(v.x, v.z)?.neg || 0) <= -12 && !v.saw.ugly_walk) {
      v.saw.ugly_walk = true; think(crowd, v, 'ugly', '', false); v.mood = Math.max(0, v.mood - 3);
    }
    if (env.parade && Math.hypot(env.parade.x - v.x, env.parade.z - v.z) < 10 && v.mood < 100) { v.mood = 100; think(crowd, v, 'momo', '', true); }
    if (env.show && v.state !== 'watch' && v.next !== 'watch' && v.state !== 'ride') choose(crowd, v, env);
    if (v.state === 'walk') { stepVisitorWalk(crowd, v, dt, env, pathTiles, congMap, tease); continue; }
    if (pathTiles.length) [v.x, v.z] = clampToPathTile(pathTiles, v.x, v.z, 0.35);
    if (v.state === 'watch') { if (!env.show) choose(crowd, v, env); continue; }
    const broken = (v.state === 'queue' || v.state === 'ride') && rideNeedsRepair(env.park, v.target, env.ratings[v.target]);
    if (broken) { handleRideBreakdown(crowd, v, env, v.state === 'ride'); continue; }
    if (v.state === 'queue') {
      const qInfo = getQEval(v.target), qSc = Math.max(env.ratings[v.target]?.queueScenery || 0, qInfo.queueScenery || 0);
      if ((env.heatGrid ? (env.heatGrid.getCell(v.x, v.z)?.neg || 0) : (qInfo.negRadiation || 0)) <= -8 && !v.saw['ugly_' + v.target]) {
        v.saw['ugly_' + v.target] = true; think(crowd, v, 'ugly', env.names[v.target] || '', false); v.mood = Math.max(0, v.mood - 4);
      }
      if (v.queuePos >= 2) {
        v.patience = Math.max(0, (v.patience ?? 100) - dt * (qSc >= 50 ? 1.1 : (qInfo.tiles > 0 && qSc >= 30 ? 1.7 : 2.5)));
        if (v.patience <= 0) { think(crowd, v, 'queue', env.names[v.target] || '', false); v.mood = Math.max(0, v.mood - 4); v.lastRide = v.target; choose(crowd, v, env); continue; }
      }
    }
    if (justBoarded.has(v)) continue;
    if ((v.timer -= dt) > 0) continue;
    if (v.state === 'queue') {
      if (boardedRides.has(v.target)) { v.timer = 1.0; continue; }
      boardedRides.add(v.target);
      const rate = env.ratings[v.target], qInfo = getQEval(v.target);
      const batch = pickQueueBatch(crowd, v.target, Math.max(1, rate?.capacity || 4), Boolean(rate?.priorityPass || qInfo.hasFastpass));
      if (!batch.includes(v)) v.timer = 1.0;
      batch.forEach((o, i) => { justBoarded.add(o); boardRider(crowd, o, rate, env, i === 0, qInfo.hasFastpass); });
      continue;
    }
    finishVisitorAction(crowd, v, env, recShop);
  }
  stepSecurityThreats(crowd, dt, env);
  stepParkStaff(crowd, dt, env);
  const gone = crowd.visitors.filter((v) => v.gone);
  if (gone.length) {
    crowd.visitors = crowd.visitors.filter((v) => !v.gone);
    if (crowd.groups instanceof Map) {
      const alive = new Set(crowd.visitors.map((v) => v.groupId).filter(Boolean));
      for (const gid of crowd.groups.keys()) if (!alive.has(gid)) crowd.groups.delete(gid);
    }
  }
  return gone;
}

// 总控台的「游客心声」：最近的心声按类别合并，附上去重后的造园建议。
export function thoughtSummary(crowd, since = 90) {
  const recent = crowd.log.filter((e) => crowd.t - e.t <= since), out = {};
  for (const e of recent) { const o = (out[e.id] ||= { id: e.id, ...THOUGHTS[e.id], count: 0, tips: new Set(), sample: '' }); o.count++; if (e.tip) o.tips.add(e.tip); o.sample = THOUGHTS[e.id].line(e.ride); }
  return Object.values(out).map((o) => ({ ...o, tips: [...o.tips] })).sort((a, b) => b.count - a.count);
}

// 45s 滑动窗口聚合 Top 3 痛点心声，并挂载 THOUGHT_ACTIONS 可执行整改入口
export function thoughtSummaryTop3(crowd, windowSec = 45) {
  const src = crowd?.thoughtWindow?.length ? crowd.thoughtWindow : (crowd?.log || []);
  const out = {};
  for (const e of src) {
    if (crowd.t - e.t > windowSec) continue;
    const def = THOUGHTS[e.id], act = THOUGHT_ACTIONS[e.id];
    if (!def || (!e.tip && !act)) continue;
    const o = (out[e.id] ||= { id: e.id, icon: def.icon, name: def.name, count: 0, tips: new Set(), sample: '', ...(act || { tab: 'all', actionLabel: '前往总控台', category: 'ops', tip: '' }) });
    o.count++;
    if (e.tip) o.tips.add(e.tip);
    o.sample = def.line(e.ride);
  }
  return Object.values(out).map((o) => ({ ...o, tips: [...o.tips] })).sort((a, b) => b.count - a.count).slice(0, 3);
}
// 离园游客的满意度并入口碑：滑动平均，越近的游客权重越大。
export function recordLeavers(park, leavers) {
  for (const v of leavers) { park.rep.visitors++; park.rep.mood = Math.round((park.rep.mood * 0.9 + v.mood * 0.1) * 10) / 10; }
}

// —— 20:00 夜间大秀 ——
export const SHOW_MUSIC = Object.freeze([
  { id: 'waltz', name: '星梦圆舞曲（八音盒）', mode: 'park_waltz' }, { id: 'march', name: '海豚浪花进行曲（管弦乐）', mode: 'park_march' }, { id: 'piano', name: '仲夏夜花火（治愈钢琴）', mode: 'park_piano' },
]);
export const FIREWORKS = Object.freeze([
  { id: 'none', name: '（这一节不放烟花）' }, { id: 'momo', name: '大喵·猫耳兜帽线稿型物花火' }, { id: 'nikki', name: '暖暖·长发线稿型物花火' },
  { id: 'duo', name: '暖暖与大喵·同行线稿型物花火' }, { id: 'willow', name: '冠菊·金色垂柳' }, { id: 'macaron', name: '千轮菊·七彩连环' },
  { id: 'hearts', name: '双心型物花火' }, { id: 'kiku', name: '八重芯变化菊' }, { id: 'botan', name: '变色牡丹' },
]);
export const SHOW_LIGHTS = Object.freeze([
  { id: 'none', name: '（这一节不开灯光水幕）' }, { id: 'pink', name: '摩天轮霓虹 · 粉紫' }, { id: 'gold', name: '摩天轮霓虹 · 金蓝' },
  { id: 'rainbow', name: '摩天轮霓虹 · 彩虹' }, { id: 'water', name: '摇摆音乐水柱群' }, { id: 'stars', name: '海面漂浮星光灯全部点亮' },
]);
export const SHOW_SECTIONS = Object.freeze(['前奏', '副歌', '高潮', '谢幕']);
export const SECTION_SECS = 7;
export const SHOW_DURATION = SHOW_SECTIONS.length * SECTION_SECS + 3;
// 正式演出沿用四发齐放；手动预演只保留中间一发，给 Q 版五官留出完整的阅读空间。
export const showRockets = (kind, preview) => (kind === 'none' ? [] : preview ? [{ delay: 0, x: 0, kind }] : [-14, 0, 14].map((x, i) => ({ delay: i * 0.8, x, kind })).concat({ delay: 3.5, x: 0, kind }));
const VALID_FX_SET = new Set(SHOW_FX_NODES.map((f) => f.id));
export const createShow = () => ({ music: 'waltz', beats: [{ fw: 'willow', light: 'pink' }, { fw: 'nikki', light: 'water' }, { fw: 'momo', light: 'rainbow' }, { fw: 'duo', light: 'stars' }] });
export const validShow = (s) => !!s && typeof s === 'object' && SHOW_MUSIC.some((m) => m.id === s.music) && Array.isArray(s.beats) && s.beats.length === SHOW_SECTIONS.length
  && s.beats.every((b) => b && FIREWORKS.some((f) => f.id === b.fw) && SHOW_LIGHTS.some((l) => l.id === b.light) && (b.fx === undefined || VALID_FX_SET.has(b.fx)));
export const showVariety = (s) => new Set(s.beats.map((b) => b.fw).filter((x) => x !== 'none')).size + new Set(s.beats.map((b) => b.light).filter((x) => x !== 'none')).size;
export const showReward = (s, audience) => Math.min(30, 6 + 2 * showVariety(s) + Math.floor(audience / 3));
export function claimShow(park, gday, audience) {
  if (park.showDay === gday) return { ok: false, message: '今晚的大秀奖券已经领过了' };
  const tickets = showReward(park.show, audience);
  park.showDay = gday; park.tickets += tickets; park.earned += tickets;
  return { ok: true, tickets };
}

export const DIVIDEND = Object.freeze([120, 240, 400, 600, 800]);
export const dividendAmount = (star, mood) => Math.round(DIVIDEND[Math.max(1, Math.min(5, star)) - 1] * (0.5 + Math.max(0, Math.min(100, mood)) / 200));
export function claimDividend(data, star, today) {
  const park = data.park;
  if (park.dividendDay === today) return { ok: false, message: '今天的门票分红已经领过了，明天再来' };
  const coins = dividendAmount(star, park.rep.mood);
  park.dividendDay = today; data.coins = (data.coins || 0) + coins;
  return { ok: true, coins };
}
