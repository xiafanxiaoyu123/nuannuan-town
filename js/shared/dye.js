// 奇想染坊 · 共享规则层门面与核心循环
// 纯逻辑：染色网格、工具参数、笔触应用、地形起伏、AI、时间轴事件、作品压缩与存档校验。
// 被浏览器（js/games/dye/*）与 Node QA（tools/qa）同时加载，不读写 DOM、存储或运行时单例。
// 联机确定性：任何一方的笔触都只用 (seq, owner, tool, x, z, angle) 作为种子，
// 双端各自应用得到同一张布，避免把整张网格在网络上传来传去。

import {
  FIELD, MATCH, PALETTE, COLOR_NAMES, DYE_MODES, DEFENSE_ZONES, POOL_LIFE,
  MACHINE_OPEN_AT, machineOpenFor, machinesOpenAt,
  TOOLS as RAW_TOOLS, PLAYER_TOOLS, TOOL_COUNTERS, TOOL_COUNTER_MESS,
  PHASES, phaseAt, phaseProgress, finaleStart, dyeFinale, EVENTS, RANDOM_EVENTS,
  hash32, makeRng, createGrid, gridIndex, ownerAt, paintBlob, recordPaintCoverage, paintLine,
  CANYON, ZIP, zipToothAt, zipToothX, createZip, CANYON_BUTTONS, BUTTON,
  TURNTABLE_HOOPS, ZIPLINE_TOWERS, ZIPLINE_ROUTES, RIBBON_BOILERS,
  CRANK, PETAL, petalSpot, HANGER, YARN, yarnSpot, IRON, ironPatrolX, BELT, PAD, GATE,
  VELCRO_GATES, SPONGE_PADS, SPONGE_PILLARS, ITEM_SPOTS,
  canyonCrossingAt, canyonBlocks, canyonWaypoint, clearOfCanyon,
  wrinkleHeight, blockedByWrinkle,
  ITEMS, strokeOnMech, mechPrompt, stepWorkshop,
} from './dye-workshop-mech.js';

import {
  FABRIC_DECOR_MAP, FABRIC_DECOR_IDS, dyeDecorPreset, DYE_COLLECTION_REWARDS, grantDyeCollectionRewards,
  EXHIBITION_THEMES, exhibitionTheme, exhibitionScore,
  DEFENSE_KINDS, DEFENSE_PHASES, DEFENSE_GOALS, DEFENSE_DIFFICULTY,
  defenseDifficultyOf, defensePhaseAt, defenseKindOf, defenseWavePlan,
  defenseIncomingText, defenseGoals, defenseGoalText, defenseMarks,
  defenseCheckRescue, defenseZoneCoverage, defenseCoverage, stepDefense,
  PINGS, PING_COOLDOWN, PING_LIFE, SKILL, PRACTICE_STEPS, BOT_LEVELS, botThink,
  THUMB, compressThumb, expandThumb,
  DYE_VERSION, CLOTH_LIMIT, createDyeState, normalizeDyeState, validateDyeState,
  PATTERN_GROUPS, PATTERNS, PATTERN_ORDER, patternIds, patternById, patternGroupOf,
  patternScore, patternCellCoverage, dailyPattern,
  PATTERN_TOOLS, PATTERN_TOOL_ORDER, patternTool, PATTERN_ROLES, patternRole, roleAllows,
  PATTERN_MODES, patternMode, PATTERN_GOAL, patternGoal, patternStopHint,
  patternContribution, patternCopy, PATTERN_CLOTH_KINDS, clothKind,
} from './dye-patterns-and-ai.js';

export {
  FIELD, MATCH, PALETTE, COLOR_NAMES, DYE_MODES, DEFENSE_ZONES, POOL_LIFE,
  MACHINE_OPEN_AT, machineOpenFor, machinesOpenAt,
  TOOLS, PLAYER_TOOLS, TOOL_COUNTERS, TOOL_COUNTER_MESS,
  PHASES, phaseAt, phaseProgress, finaleStart, dyeFinale, EVENTS, RANDOM_EVENTS,
  hash32, makeRng, createGrid, gridIndex, ownerAt, paintBlob, paintLine,
  CANYON, ZIP, zipToothAt, zipToothX, createZip, CANYON_BUTTONS, BUTTON,
  CRANK, PETAL, petalSpot, HANGER, YARN, yarnSpot, IRON, ironPatrolX, BELT, PAD, GATE,
  canyonCrossingAt, canyonBlocks, canyonWaypoint, clearOfCanyon,
  wrinkleHeight, blockedByWrinkle,
  ITEMS, mechPrompt, stepWorkshop,
  FABRIC_DECOR_MAP, FABRIC_DECOR_IDS, dyeDecorPreset, DYE_COLLECTION_REWARDS, grantDyeCollectionRewards,
  EXHIBITION_THEMES, exhibitionTheme, exhibitionScore,
  DEFENSE_KINDS, DEFENSE_PHASES, DEFENSE_GOALS, DEFENSE_DIFFICULTY,
  defenseDifficultyOf, defensePhaseAt, defenseKindOf, defenseWavePlan,
  defenseIncomingText, defenseGoals, defenseGoalText, defenseMarks,
  defenseCheckRescue, defenseZoneCoverage, defenseCoverage, stepDefense,
  PINGS, PING_COOLDOWN, PING_LIFE, SKILL, PRACTICE_STEPS, BOT_LEVELS, botThink,
  THUMB, compressThumb, expandThumb,
  DYE_VERSION, CLOTH_LIMIT, createDyeState, normalizeDyeState, validateDyeState,
  PATTERN_GROUPS, PATTERNS, PATTERN_ORDER, patternIds, patternById, patternGroupOf,
  patternScore, patternCellCoverage, dailyPattern,
  PATTERN_TOOLS, PATTERN_TOOL_ORDER, patternTool, PATTERN_ROLES, patternRole, roleAllows,
  PATTERN_MODES, patternMode, PATTERN_GOAL, patternGoal, patternStopHint,
  patternContribution, patternCopy, PATTERN_CLOTH_KINDS, clothKind,
};

// ——— 玩家 ———
export function createPlayer(i, name, opts = {}) {
  const x = Number.isFinite(opts.x) ? opts.x : FIELD.cols / 2;
  const z = clearOfCanyon(x, Number.isFinite(opts.z) ? opts.z : FIELD.rows / 2);
  return {
    i, name: String(name || `玩家${i}`).slice(0, 12), isBot: !!opts.isBot, team: opts.team || 0,
    x, z, a: Number.isFinite(opts.a) ? opts.a : 0, ink: MATCH.inkMax, mess: 0, bounce: 0,
    tool: 'spray', cooldown: 0, stampCd: 0, seq: 0, area: 0, painted: 0, stamps: 0, cats: 0,
    guards: 0, messes: 0, overwritten: 0, maxDeficit: 0, item: null, uses: 0, ride: null,
    task: null, air: null, stunUntil: 0, input: { mx: 0, mz: 0, paint: false, aim: null },
    bot: opts.isBot ? { goal: null, think: 0 } : null,
  };
}

export function speedFactor(grid, p, effect) {
  const owner = ownerAt(grid, p.x, p.z);
  const allied = owner === p.i || (p.team && effect?.teams?.[owner] === p.team);
  const hasShield = (p.shieldUntil || 0) > (effect?.time || 0);
  const swim = evalInkSwim(allied ? (p.team || p.i || 1) : owner, p.team || p.i || 1, !p.input?.paint);
  let f = swim.onOwnInk ? (swim.submerging ? swim.speedMult : MATCH.ownSlow) : (owner === 0 || hasShield) ? 1 : MATCH.enemySlow;
  if (p.mess > 0 && !hasShield && !swim.cleansed) f *= MATCH.messSlow;
  if (p.bounce > 0) f *= 1.18;
  if (effect?.wind) f *= 1.04;
  return f;
}
// 落后追赶：个人（双队模式按队伍）涂地面积落后领先者超过 6 个百分点后，墨量恢复额外加速，最多 +35%；
// 领先或持平为 0。纯规则、只读 p.area/p.team，权威端与离线端都调用，不新增联机字段。
export const CATCHUP = Object.freeze({ gap: 0.06, slope: 3, max: 0.35, stampCooldown: 0.75 });
export function catchUpRate(state, p) {
  const players = state?.players;
  if (!players || players.length < 2 || (state.mode !== 'brawl' && state.mode !== 'teams')) return 0;
  const teamed = players.some((q) => q.team);
  const key = (q) => (teamed ? (q.team || 0) : q.i);
  const sums = new Map();
  for (const q of players) sums.set(key(q), (sums.get(key(q)) || 0) + (q.area || 0));
  let lead = 0;
  for (const v of sums.values()) if (v > lead) lead = v;
  const gap = (lead - (sums.get(key(p)) || 0)) / (FIELD.cols * FIELD.rows);
  return gap > CATCHUP.gap ? Math.min(CATCHUP.max, (gap - CATCHUP.gap) * CATCHUP.slope) : 0;
}
export function applyCatchUp(state, p, dt) {
  const r = catchUpRate(state, p);
  if (r > 0) p.ink = Math.min(MATCH.inkMax, p.ink + MATCH.inkRegen * r * dt);
  return r;
}

// 把玩家往前推一步；返回实际位移（用于联机和动画）。
export function stepPlayer(grid, p, dt, effect) {
  const tool = TOOLS[p.tool] || TOOLS.spray;
  const owner = ownerAt(grid, p.x, p.z);
  const allied = owner === p.i || (p.team && effect?.teams?.[owner] === p.team);
  const swim = evalInkSwim(allied ? (p.team || p.i || 1) : owner, p.team || p.i || 1, !p.input?.paint);
  p.inkSwim = swim; p.inkSwimState = swim.state;
  if (swim.cleansed && swim.submerging && p.mess > 0) { p.mess = 0; p.cleansed = (p.cleansed || 0) + 1; }
  if (p.mess > 0) p.mess = Math.max(0, p.mess - dt);
  if (p.bounce > 0) p.bounce = Math.max(0, p.bounce - dt);
  // 出手间隔保留零头（最多欠 0.1 秒），不同帧率/服务器节拍下实际出手频率一致
  if (p.cooldown > -0.1) p.cooldown = Math.max(-0.1, p.cooldown - dt);
  if (p.stampCd > 0) p.stampCd = Math.max(0, p.stampCd - dt);   // 印章单独冷却，盖完不卡其他工具
  // 停笔（不喷）越久回墨越快：先攒 1.2 秒，之后按 idleRegen 提速；己方色块潜彩疾行立即享 2.2x 极速回墨
  p.idle = p.input.paint ? 0 : (p.idle || 0) + dt;
  p.resting = p.idle >= MATCH.idleAfter && p.ink < MATCH.inkMax;
  const idleBoost = p.resting ? MATCH.idleRegen : 1;
  const swimBoost = swim.submerging ? swim.refillMult : 1;
  const inkRate = MATCH.inkRegen * Math.max(idleBoost, swimBoost, effect?.finale ? MATCH.inkBoost : 1);
  p.ink = Math.min(MATCH.inkMax, p.ink + inkRate * dt);
  const now = effect?.time || 0;
  // 腾空、骑拉链头、被打晕时不受摇杆控制（位置由 stepWorkshop 决定）
  if (p.air || p.ride != null || p.task || (p.stunUntil || 0) > now) { p.sprinting = false; return { dx: 0, dz: 0 }; }
  const ix = p.input.mx || 0, iz = p.input.mz || 0;
  const len = Math.hypot(ix, iz);
  p.sprinting = !!p.sprint && len >= 0.08 && p.ink >= MATCH.sprintMinimum && !((p.starUntil || 0) > now);
  if (len < 0.08) return { dx: 0, dz: 0 };
  if (p.sprinting) p.ink = Math.max(0, p.ink - MATCH.sprintInk * dt);
  const base = tool.speed * speedFactor(grid, p, effect) * (p.sprinting ? MATCH.sprintSpeed : 1);
  const dash = p.activeSkillEffect?.kind === 'dash' && p.activeSkillEffect.until > now;
  const speed = base * Math.min(1, len) * (dash ? p.activeSkillEffect.speedMul : 1);
  const dx = (ix / len) * speed * dt, dz = (iz / len) * speed * dt;
  let moved = 0;
  const tryAxis = (nx, nz) => {
    const cx = Math.max(0.6, Math.min(FIELD.cols - 0.6, nx));
    const cz = Math.max(0.6, Math.min(FIELD.rows - 0.6, nz));
    if (blockedByWrinkle(cx, cz, effect?.time || 0, effect)) return false;
    moved = Math.max(moved, Math.hypot(cx - p.x, cz - p.z));
    p.x = cx; p.z = cz;
    return true;
  };
  // 先整步；被褶皱挡住就分轴滑动，避免贴着脊线卡死。
  if (!tryAxis(p.x + dx, p.z + dz)) { tryAxis(p.x + dx, p.z); tryAxis(p.x, p.z + dz); }
  if (swim.submerging && moved > 0) p.swimDist = Math.round(((p.swimDist || 0) + moved) * 100) / 100;
  if (Math.hypot(dx, dz) > 0.0001) p.a = Math.atan2(dz, dx);
  return { dx: p.x, dz: p.z, moved };
}

export function aimAngle(p, input) {
  if (input.aim && Number.isFinite(input.aim.a)) return input.aim.a;
  return p.a;
}

// 射线从布面上方出发；泡泡有抛物弧，普通喷射会落在挡住它的高坡前。
export function clothRayEnd(state, x, z, tx, tz, bubble = false) {
  const effect = state.effect || {}, time = state.time || 0;
  const start = wrinkleHeight(x, z, time, effect) + 0.65, end = wrinkleHeight(tx, tz, time, effect) + 0.1;
  const steps = Math.max(2, Math.ceil(Math.hypot(tx - x, tz - z) * 1.5));
  let safe = { x, z };
  for (let j = 1; j <= steps; j++) {
    const k = j / steps, px = x + (tx - x) * k, pz = z + (tz - z) * k;
    const ray = start + (end - start) * k + Math.sin(k * Math.PI) * (bubble ? 3.2 : 0.25);
    if (j < steps && wrinkleHeight(px, pz, time, effect) > ray + 0.1) return safe;
    safe = { x: px, z: pz };
  }
  return safe;
}

// 生成一次笔触（本地立即应用，同时发到对端）。返回 null 表示墨水/冷却不够。
export function makeStroke(state, p, opts = {}) {
  const tool = TOOLS[p.tool];
  if (!tool) return null;
  if (p.tool === 'stamp' ? p.stampCd > 0 : p.cooldown > 0) return null;
  if ((p.stunUntil || 0) > (state?.time || 0)) return null;
  const starActive = (p.starUntil || 0) > (state?.time || 0);
  if (!starActive && tool.ink > 0 && p.ink < tool.ink) return null;
  const angle = Number.isFinite(opts.a) ? opts.a : aimAngle(p, p.input);
  const loftRange = (state?.mapTheme === 'zipline' || state?.effect?.mapTheme === 'zipline') && p.tool === 'bubble' && (p.z < 12 || p.z > 32) ? 1.25 : 1;
  const range = tool.range * loftRange;
  const dist = opts.dist ?? p.input.aim?.d ?? range;
  const seq = ++p.seq;
  if (p.tool === 'stamp') { p.stampCd = tool.rate * (catchUpRate(state, p) > 0 ? CATCHUP.stampCooldown : 1); p.cooldown = Math.max(p.cooldown || 0, 0.25); }
  else p.cooldown = Math.min(0, p.cooldown || 0) + tool.rate;
  if (tool.ink > 0 && !starActive) p.ink = Math.max(0, p.ink - tool.ink);
  const stroke = {
    t: p.tool,
    p: p.i,
    s: seq,
    x: Math.round(p.x * 4) / 4,
    z: Math.round(p.z * 4) / 4,
    a: Math.round(angle * 1000) / 1000,
    d: Math.round(Math.max(0.5, Math.min(range, dist)) * 4) / 4,
    at: Math.round((state?.time || 0) * 100) / 100,
  };
  if (p.tool === 'stamp') p.stamps++;
  else if (starActive) stroke.fan = 1;
  return stroke;
}

// 应用一次笔触；双端确定性（种子只由 seq/owner/tool 决定）。
// 返回 { changed, hits: [被颜料花脸的玩家下标], taken: [被覆盖掉的对手颜色] }。
export function applyStroke(state, stroke, opts = {}) {
  if (!stroke || typeof stroke !== 'object') return { changed: 0, hits: [], taken: [] };
  if (stroke.fan) {
    // 彩虹喷罐：同一笔朝三个方向各落一次
    const out = { changed: 0, hits: [], taken: [], lostAt: {} }, base = Number(stroke.a) || 0;
    [-1, 0, 1].forEach((k, j) => {
      const r = applyStroke(state, { ...stroke, fan: 0, a: base + k * ITEMS.star.fan, s: (stroke.s | 0) * 3 + j }, opts);
      out.changed += r.changed;
      for (const i of r.hits) if (!out.hits.includes(i)) out.hits.push(i);
      for (const c of r.taken) if (!out.taken.includes(c)) out.taken.push(c);
      for (const [o, rec] of Object.entries(r.lostAt || {})) {
        const m = out.lostAt[o] ||= { n: 0, sx: 0, sz: 0 };
        m.n += rec.n; m.sx += rec.sx; m.sz += rec.sz;
      }
    });
    return out;
  }
  const tool = TOOLS[stroke.t];
  if (!tool) return { changed: 0, hits: [], taken: [] };
  const owner = stroke.p | 0;
  const grid = state.grid;
  const taken = new Set();
  const lost = {};
  const lostAt = {};
  const seq = Math.max(1, stroke.s | 0) >>> 0;
  const rng = makeRng(hash32(seq * 2246822519 + owner * 3266489917 + (tool.dots || 1)));
  const x = Number(stroke.x), z = Number(stroke.z), a = Number(stroke.a) || 0;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return { changed: 0, hits: [], taken: [] };
  const cx = Math.max(0, Math.min(FIELD.cols, x)), cz = Math.max(0, Math.min(FIELD.rows, z));
  let changed = 0;
  // 逻辑时间戳：同一格以"更晚的笔触"为准，双端的到达顺序就不会改变最终颜色
  const atMs = Math.max(0, Math.round((Number(stroke.at) || 0) * 1000));
  const stamp = Number.isFinite(stroke.at) ? ((atMs * 16 + owner) >>> 0) : 0;
  // 风力偏移必须按“这一笔自己的时间”算：用本地 state.time 会让两端喷雾散开的角度不同，边界格归属对不上
  const windAt = Number.isFinite(Number(stroke.at)) ? Number(stroke.at) : state.time;
  // 按同一局种子与这一笔的时间确定风力；收到晚包时本机风暴可能已结束。
  const wind = state.mode !== 'pattern' && eventSchedule(state.seed).some(e =>
    e.id === 'wind' && windAt >= e.at && windAt < e.at + MATCH.windTime);
  const windDrift = wind ? Math.sin(windAt * 2.3) * 0.34 : 0;
  if (stroke.t === 'roller') {
    // 滚筒：从身后 strip 格到身前 d 格刷一整条宽色带
    const dist = Math.max(0.6, Number(stroke.d) || tool.range);
    const bx = cx - Math.cos(a) * tool.strip, bz = cz - Math.sin(a) * tool.strip;
    const end = clothRayEnd(state, cx, cz, cx + Math.cos(a) * dist, cz + Math.sin(a) * dist);
    const len = Math.hypot(end.x - bx, end.z - bz), steps = Math.max(1, Math.ceil(len / 0.5));
    for (let k = 0; k <= steps; k++) changed += paintBlob(grid, bx + (end.x - bx) * k / steps, bz + (end.z - bz) * k / steps, tool.dotR, owner, taken, stamp, lost, lostAt);
    if (state.fx) state.fx.push({ t: 'spray', x: cx + Math.cos(a) * 0.8, z: cz + Math.sin(a) * 0.8, r: tool.dotR * 1.6, c: owner, at: state.time });
  } else if (tool.dots === 1) {
    const dist = Math.max(0.4, Number(stroke.d) || tool.range);
    const { x: px, z: pz } = clothRayEnd(state, cx, cz, cx + Math.cos(a) * dist, cz + Math.sin(a) * dist, stroke.t === 'bubble');
    changed = paintBlob(grid, px, pz, tool.dotR, owner, taken, stamp, lost, lostAt);
    if (state.fx) state.fx.push({ t: 'pop', x: px, z: pz, r: tool.dotR, c: owner, at: state.time });
  } else {
    for (let i = 0; i < tool.dots; i++) {
      const spread = (rng() - 0.5) * (tool.cone || 0.1) * 2 + windDrift * (rng() - 0.3);
      const dist = Math.max(0.3, (Number(stroke.d) || tool.range) * (0.25 + rng() * 0.8));
      const aa = a + spread;
      const { x: px, z: pz } = clothRayEnd(state, cx, cz, cx + Math.cos(aa) * dist, cz + Math.sin(aa) * dist);
      changed += paintBlob(grid, px, pz, tool.dotR * (0.7 + rng() * 0.55), owner, taken, stamp, lost, lostAt);
    }
    if (state.fx) state.fx.push({ t: 'spray', x: cx + Math.cos(a) * 1.4, z: cz + Math.sin(a) * 1.4, r: tool.dotR * 1.9, c: owner, at: state.time });
  }
  {
    const strokeDist = Math.max(0.4, Number(stroke.d) || tool.range);
    const endPt = clothRayEnd(state, cx, cz, cx + Math.cos(a) * strokeDist, cz + Math.sin(a) * strokeDist, stroke.t === 'bubble');
    const nowAt = Number.isFinite(Number(stroke.at)) ? Number(stroke.at) : (state.time || 0);
    strokeOnMech(state, owner, tool, [[cx + Math.cos(a) * Math.min(strokeDist, 4.2), cz + Math.sin(a) * Math.min(strokeDist, 4.2)], [endPt.x, endPt.z]], nowAt);
  }
  recordPaintCoverage(state, owner, changed, lost);
  if (changed > 0 && Array.isArray(state.players)) {
    const painter = state.players.find((p) => p.i === owner);
    if (painter) chargeSpecialGauge(painter, changed);
  }
  const hits = [];
  if (state.defense) {
    const d = state.defense;
    for (const enemy of d.enemies) {
      const dx = enemy.x - cx, dz = enemy.z - cz, along = dx * Math.cos(a) + dz * Math.sin(a), across = Math.abs(dx * Math.sin(a) - dz * Math.cos(a));
      if (along >= -1 && along <= stroke.d + tool.dotR + 1 && across < tool.dotR + 0.8) enemy.hp -= stroke.t === 'bubble' ? 2 : 1;
    }
    const remaining = d.enemies.filter(e => e.hp > 0), cleared = d.enemies.length - remaining.length;
    d.defeated += cleared; d.enemies = remaining;
    const defender = state.players.find(p => p.i === owner);
    if (defender) defender.guards = (defender.guards || 0) + cleared;
  }
  if (stroke.t === 'bubble') {
    state.pools ||= [];
    const end = clothRayEnd(state, cx, cz, cx + Math.cos(a) * stroke.d, cz + Math.sin(a) * stroke.d, true);
    state.pools.push({ x: Math.max(1, Math.min(FIELD.cols - 1, end.x)),
      z: Math.max(1, Math.min(FIELD.rows - 1, end.z)), owner, at: state.time || 0, until: (state.time || 0) + POOL_LIFE });
    if (state.pools.length > 48) state.pools.shift();
  }
  for (const pl of state.players) {
    if (pl.i === owner) continue;
    const shooter = state.players.find(p => p.i === owner);
    if (shooter?.team && shooter.team === pl.team) continue;
    if ((pl.shieldUntil || 0) > (state.time || 0)) continue;
    const rr = Math.max(2.2, tool.dotR + 1.1);
    const px = tool.dots === 1 ? cx + Math.cos(a) * (Number(stroke.d) || tool.range) : cx + Math.cos(a) * 1.8;
    const pz = tool.dots === 1 ? cz + Math.sin(a) * (Number(stroke.d) || tool.range) : cz + Math.sin(a) * 1.8;
    const reach = tool.dots === 1 ? rr + (Number(stroke.d) || tool.range) * 0.08 : rr;
    if (Math.hypot(pl.x - px, pl.z - pz) <= reach) {
      hits.push(pl.i);
      const counter = TOOL_COUNTERS[stroke.t] === pl.tool;
      pl.mess = Math.max(pl.mess || 0, MATCH.messTime * (counter ? TOOL_COUNTER_MESS : 1));
      pl.messBy = owner;   // 记住是谁糊的，脸的颜色跟着那个人
      if (counter) {
        const shooter = state.players.find((q) => q.i === owner);
        shooter && (shooter.counterHits = (shooter.counterHits || 0) + 1);
      }
      if (state.time !== undefined) state.messCount = (state.messCount || 0) + 1;
      const me = state.players.find((q) => q.i === owner);
      if (me) me.messes++;
    }
  }
  return { changed, hits, taken: [...taken], lostAt };
}

// ——— 面积统计 ———
export function tallyArea(grid, players) {
  const counts = new Int32Array(MATCH.maxPlayers + 1);
  let painted = 0;
  for (let i = 0; i < grid.own.length; i++) {
    const o = grid.own[i];
    if (!o) continue;
    counts[o]++;
    painted++;
  }
  const total = FIELD.cols * FIELD.rows;
  for (const p of players) p.area = counts[p.i] || 0;
  return { counts, painted, total, blank: total - painted };
}

export function ranking(players) {
  return [...players].sort((a, b) => (b.area - a.area) || (a.i - b.i));
}

const BRAWL_PRIZES = Object.freeze([200, 150, 120, 90]);

// 编号只稳定展示顺序。并列者平分占用名次的基础奖金，个人的面积加成另算。
export function brawlStanding(players, mine) {
  let ahead = 0, equal = 0;
  for (const p of players) {
    if (p.area > mine.area) ahead++;
    if (p.area === mine.area) equal++;
  }
  let pool = 0;
  for (let i = ahead; i < ahead + equal; i++) pool += BRAWL_PRIZES[i] ?? 75;
  const won = players.length > 1 && ahead === 0 && equal === 1 && mine.area > 0;
  return { place: ahead + 1, tied: equal > 1, won, lost: ahead > 0, base: Math.floor(pool / Math.max(1, equal)) };
}

// 最优可能：一局能不能算"彩虹"（覆盖了另外 3 名玩家的颜色）
export function coveredOthers(players) {
  const best = ranking(players)[0];
  return best ? best.i : 0;
}

// ——— 事件 ———
export function createEventState(id, at) {
  const def = EVENTS[id];
  if (!def) return null;
  return { id, at, until: def.dur ? at + def.dur : at, done: false, data: {} };
}

// 主机决定事件序列；guest 收到 {id, at} 后原样应用。
export function eventSchedule(seed, duration = MATCH.duration) {
  const rng = makeRng(hash32(seed || 1));
  const list = [];
  const order = [...RANDOM_EVENTS];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // 保留随机事件次序与种子，短局只提前与阶段绑定的印章。
  for (let k = 0; k < 3; k++) list.push({ id: order[k % order.length], at: 62 + k * 19, seed: Math.floor(rng() * 1e9) });
  list.push({ id: 'tailor', at: 124, seed: Math.floor(rng() * 1e9) });
  list.push({ id: 'cat', at: 101, seed: Math.floor(rng() * 1e9) });
  list.push({ id: 'stamp', at: finaleStart(duration), seed: Math.floor(rng() * 1e9) });
  return list.filter(event => event.at < duration).sort((a, b) => a.at - b.at);
}

// 事件对布面的影响：猫爪与喷泉会蹭白（覆盖无归属），并产生特效。
export function catPawPoints(seed) {
  const rng = makeRng(hash32(seed || 7));
  let x = 2, z = 6 + Math.floor(rng() * 12);
  const points = [];
  while (x < FIELD.cols - 2) {
    x += 3.1;
    z = Math.max(3, Math.min(FIELD.rows - 3, z + (rng() - 0.5) * 3.2));
    points.push({ x, z });
  }
  return points;
}
export function applyEventGrid(grid, id, seed, players, at = 0) {
  const rng = makeRng(hash32(seed || 7));
  const stamp = at > 0 ? ((Math.round(at * 1000) * 16) >>> 0) : 0;
  let changed = 0;
  if (id === 'cat' || id === 'paws') {
    const points = catPawPoints(seed);
    for (const { x, z } of points) changed += paintBlob(grid, x, z, 2.35, 0, null, stamp);
    for (const p of players) if (points.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 2.6)) p.cats = (p.cats || 0) + 1;
  } else if (id === 'fountain') {
    const n = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const x = 4 + rng() * (FIELD.cols - 8), z = 4 + rng() * (FIELD.rows - 8);
      const a = rng() * Math.PI * 2;
      changed += paintLine(grid, x, z, x + Math.cos(a) * (10 + rng() * 10), z + Math.sin(a) * (10 + rng() * 10), 1.7, 0, stamp);
    }
  } else if (id === 'buttons') {
    for (const p of players) p.bounce = MATCH.bounceTime;
  } else if (id === 'wind') {
    // 风只影响喷射漂移（见 applyStroke），不改归属。
  } else if (id === 'tailor') {
    // 缝线弹跳：中央缝线绷紧，把布面清白一小块，并让中央 9 格内的玩家被纽扣弹起（跳得高、跑得快）。
    changed += paintBlob(grid, FIELD.cols / 2, FIELD.rows / 2, 2.4, 0, null, stamp);
    for (const p of players) if (Math.hypot(p.x - FIELD.cols / 2, p.z - FIELD.rows / 2) < 9) p.bounce = Math.max(p.bounce || 0, MATCH.bounceTime);
  }
  return changed;
}

// ——— 工具主动技与地图中心争夺点 ———
const TOOL_SKILL_ALIASES = Object.freeze({
  spray: 'spray', '喷枪': 'spray', '染料喷壶': 'spray',
  roller: 'roller', '滚筒': 'roller', '滚筒刷': 'roller',
  bubble: 'bubble', '泡泡': 'bubble', '泡泡染枪': 'bubble',
});

const TOOL_ACTIVE_SKILLS = Object.freeze({
  spray: Object.freeze({
    id: 'spray_snipe', toolId: 'spray', toolName: '喷枪',
    name: '🎯 极彩远射', title: '极彩远射', icon: '🎯',
    cooldown: 8, range: 2.2, rangeMul: 2.2, duration: 0.6, beamWidth: 1.35,
    desc: '高压远射彩束，射程提升至 2.2x，瞬间贯穿远距离色带',
  }),
  roller: Object.freeze({
    id: 'roller_charge', toolId: 'roller', toolName: '滚筒',
    name: '⚡ 旋风冲锋', title: '旋风冲锋', icon: '⚡',
    cooldown: 9, speed: 1.65, speedMul: 1.65, duration: 1.8, trailWidth: 2.4,
    desc: '向前旋风冲锋 1.8s，移速 1.65x 并留下加宽涂刷轨迹',
  }),
  bubble: Object.freeze({
    id: 'bubble_barrage', toolId: 'bubble', toolName: '泡泡',
    name: '🫧 虹彩封路', title: '虹彩封路', icon: '🫧',
    cooldown: 10, count: 3, bubbles: 3, bubbleCount: 3, duration: 3, burstAfter: 3, burstOnContact: true,
    desc: '释放 3 颗弹跳颜料泡泡封路，触碰对手或 3s 后爆裂染片',
  }),
});

function triggerToolSkill(toolId, state = null, now = 0) {
  const id = TOOL_SKILL_ALIASES[String(toolId || '').trim()] || null;
  const skill = id ? TOOL_ACTIVE_SKILLS[id] : null;
  const tNow = Number.isFinite(Number(now)) ? Number(now) : (Number.isFinite(Number(state?.time)) ? Number(state.time) : 0);
  if (!skill) return { ok: false, reason: 'invalid_tool', skill: null, effect: null, cooldownUntil: 0, remaining: 0 };
  const cdStore = (state && typeof state === 'object') ? (state.toolSkillCd || state.skillCooldowns || null) : null;
  const prevUntil = Math.max(
    Number(cdStore?.[id]) || 0, Number(state?.[id]) || 0,
    (state?.lastSkillTool === id && Number.isFinite(Number(state?.cooldownUntil))) ? Number(state.cooldownUntil) : 0,
  );
  if (tNow < prevUntil) {
    return { ok: false, reason: 'cooldown', skill, effect: null, cooldownUntil: prevUntil, remaining: Math.max(0, Math.round((prevUntil - tNow) * 100) / 100) };
  }
  const cooldownUntil = Math.round((tNow + skill.cooldown) * 100) / 100;
  const baseTool = RAW_TOOLS[id] || RAW_TOOLS.spray;
  const until = Math.round((tNow + skill.duration) * 100) / 100;
  const effect = id === 'spray'
    ? { kind: 'beam', type: 'beam', toolId: 'spray', name: skill.name, range: Math.round(baseTool.range * skill.rangeMul * 100) / 100, rangeMul: skill.rangeMul, beamWidth: skill.beamWidth, duration: skill.duration, until }
    : id === 'roller'
      ? { kind: 'dash', type: 'dash', toolId: 'roller', name: skill.name, speed: Math.round(baseTool.speed * skill.speedMul * 100) / 100, speedMul: skill.speedMul, duration: skill.duration, trailWidth: skill.trailWidth, wideTrail: true, until }
      : { kind: 'bubbles', type: 'barrage', toolId: 'bubble', name: skill.name, count: skill.bubbleCount, bubbles: skill.bubbleCount, bubbleCount: skill.bubbleCount, duration: skill.duration, burstAfter: skill.burstAfter, burstOnContact: true, angles: [-0.28, 0, 0.28], until };
  if (state && typeof state === 'object' && !Object.isFrozen(state)) {
    const nextCd = { ...(state.toolSkillCd || state.skillCooldowns || {}), [id]: cooldownUntil };
    state.toolSkillCd = nextCd; state.skillCooldowns = nextCd;
    state.lastSkillTool = id; state.cooldownUntil = cooldownUntil; state.activeSkillEffect = effect;
  }
  return { ok: true, skill, effect, cooldownUntil, remaining: skill.cooldown };
}

for (const id of ['spray', 'roller', 'bubble']) {
  if (RAW_TOOLS[id] && !Object.isFrozen(RAW_TOOLS[id])) {
    RAW_TOOLS[id].activeSkill = TOOL_ACTIVE_SKILLS[id];
  }
}

const TOOLS = Object.assign({}, RAW_TOOLS);
Object.defineProperties(TOOLS, {
  toolSkills: { value: TOOL_ACTIVE_SKILLS, enumerable: false },
  activeSkills: { value: TOOL_ACTIVE_SKILLS, enumerable: false },
  triggerToolSkill: { value: triggerToolSkill, enumerable: false },
});

// ——— 名字与配色 ———
export function colorOf(i) { return PALETTE[i] || PALETTE[1]; }
export function colorName(i) { return COLOR_NAMES[i] || '樱粉'; }

const CONTROL_POINT_BUFF = '占领方染色半径+20%与回墨加速';
const makeControlPoint = (id, mapId, name) => Object.freeze({
  id, mapId, name, x: 0, z: 0, gridX: FIELD.cols / 2, gridZ: FIELD.rows / 2, radius: 3.2,
  buff: CONTROL_POINT_BUFF, radiusMul: 1.2, inkRegenMul: 1.25,
});
const MAP_CONTROL_POINTS = Object.freeze({
  canyon: makeControlPoint('canyon_beacon', 'canyon', '峡谷高台信标'),
  turntable: makeControlPoint('turntable_fountain', 'turntable', '转盘中心喷泉'),
  zipline: makeControlPoint('zipline_hub', 'zipline', '滑索中枢塔'),
  ribbon: makeControlPoint('ribbon_altar', 'ribbon', '丝带交汇坛'),
  sponge: makeControlPoint('sponge_core', 'sponge', '海绵弹跳芯'),
});

const MAP_ID_ALIASES = Object.freeze({
  canyon: 'canyon', '峡谷': 'canyon', '拉链大峡谷': 'canyon',
  turntable: 'turntable', '转盘': 'turntable', '旋转百褶舞台': 'turntable',
  zipline: 'zipline', '滑索': 'zipline', '毛线滑索阁楼': 'zipline',
  ribbon: 'ribbon', '丝带': 'ribbon', '蒸汽传送工坊': 'ribbon',
  sponge: 'sponge', '海绵': 'sponge', '海绵魔术贴迷宫': 'sponge',
});

const RAW_DYE_MAPS = {
  canyon: Object.freeze({
    id: 'canyon', name: '拉链大峡谷', icon: '🤐', layout: 'forked', buttons: CANYON_BUTTONS, itemSpots: ITEM_SPOTS,
    controlPoint: MAP_CONTROL_POINTS.canyon, hint: '骑拉链头合拢裂谷染一路，踩大纽扣飞到对岸',
  }),
  turntable: Object.freeze({
    id: 'turntable', name: '旋转百褶舞台', icon: '🎡', layout: 'forked', hoops: TURNTABLE_HOOPS, innerRadius: 5.2, outerRadius: 10.8, petalRadius: 11.2, itemSpots: ITEM_SPOTS,
    controlPoint: MAP_CONTROL_POINTS.turntable, hint: '站到中央摇曲柄甩出一圈颜色，先染花瓣地垫开花',
  }),
  zipline: Object.freeze({
    id: 'zipline', name: '毛线滑索阁楼', icon: '🧶', layout: 'forked', towers: ZIPLINE_TOWERS, routes: ZIPLINE_ROUTES, itemSpots: ITEM_SPOTS,
    controlPoint: MAP_CONTROL_POINTS.zipline, hint: '挂上衣架滑到对面一路滴色，塔背面能推毛线球',
  }),
  ribbon: Object.freeze({
    id: 'ribbon', name: '蒸汽传送工坊', icon: '🎀', layout: 'forked', boilers: RIBBON_BOILERS, beltNorthZ: 13.6, beltSouthZ: 30.4, ironFreq: IRON.freq, ironSpan: IRON.span, itemSpots: ITEM_SPOTS,
    controlPoint: MAP_CONTROL_POINTS.ribbon, hint: '上车开熨斗烫出一路颜色，喷传送带把颜色送远',
  }),
  sponge: Object.freeze({
    id: 'sponge', name: '海绵魔术贴迷宫', icon: '🧽', layout: 'forked', gates: VELCRO_GATES, pads: SPONGE_PADS, pillars: SPONGE_PILLARS, itemSpots: ITEM_SPOTS,
    controlPoint: MAP_CONTROL_POINTS.sponge, hint: '喷饱海绵垫再踩爆，走到门前按住撕开改路线',
  }),
};

const ULTRA_SIGNAL = Object.freeze({ id: 'ultra_signal', name: '📡祭典超级信号', sprinklerRadius: 1, tickBonus: 25, durationSec: 12 });

function paintGridOffsets(grid, offsets, team) {
  let cx = Math.floor(FIELD.cols / 2), cz = Math.floor(FIELD.rows / 2), newlyPainted = 0;
  const paintedCells = [];
  if (grid && grid.own) {
    const cols = grid.cols || FIELD.cols, rows = grid.rows || FIELD.rows;
    cx = Math.floor(cols / 2); cz = Math.floor(rows / 2);
    const numOwner = Number.isFinite(Number(team)) && Number(team) > 0 ? Number(team) : 1;
    for (const [dx, dz] of offsets) {
      const gx = cx + dx, gz = cz + dz;
      if (gx >= 0 && gx < cols && gz >= 0 && gz < rows) {
        const idx = gz * cols + gx;
        if (grid.own[idx] !== numOwner) newlyPainted++;
        grid.own[idx] = numOwner;
        paintedCells.push({ x: gx, z: gz, team });
      }
    }
    grid.version = (grid.version || 0) + 1;
  } else if (Array.isArray(grid) && Array.isArray(grid[0])) {
    const rows = grid.length, cols = grid[0].length;
    cz = Math.floor(rows / 2); cx = Math.floor(cols / 2);
    for (const [dx, dz] of offsets) {
      const gx = cx + dx, gz = cz + dz;
      if (gz >= 0 && gz < rows && gx >= 0 && gx < cols) {
        if (grid[gz][gx] !== team) newlyPainted++;
        grid[gz][gx] = team; paintedCells.push({ x: gx, z: gz, team });
      }
    }
  } else if (Array.isArray(grid)) {
    const cols = Math.max(3, Math.round(Math.sqrt(grid.length)) || FIELD.cols), rows = Math.max(3, Math.floor(grid.length / cols));
    cx = Math.floor(cols / 2); cz = Math.floor(rows / 2);
    for (const [dx, dz] of offsets) {
      const gx = cx + dx, gz = cz + dz;
      if (gz >= 0 && gz < rows && gx >= 0 && gx < cols) {
        if (grid[gz * cols + gx] !== team) newlyPainted++;
        grid[gz * cols + gx] = team; paintedCells.push({ x: gx, z: gz, team });
      }
    }
  } else {
    for (const [dx, dz] of offsets) paintedCells.push({ x: cx + dx, z: cz + dz, team });
    newlyPainted = paintedCells.length;
  }
  return { cx, cz, paintedCells, newlyPainted };
}

function claimUltraSignal(state = null, teamId = 1) {
  const team = teamId ?? state?.teamId ?? state?.team ?? state?.owner ?? 1;
  const r = ULTRA_SIGNAL.sprinklerRadius;
  const grid = state?.grid || (state?.own ? state : null);
  const baseOffsets = [];
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) baseOffsets.push([dx, dz]);
  const { cx, cz, paintedCells } = paintGridOffsets(grid, baseOffsets, team);
  const sprinkler = {
    id: 'matoi_sprinkler', signalId: ULTRA_SIGNAL.id, name: '💦缠绕彩虹喷泉 Matoi', label: '💦缠绕彩虹喷泉 Matoi',
    signalName: ULTRA_SIGNAL.name, teamId: team, team, owner: team, color: team, x: cx, z: cz,
    radius: r, sprinklerRadius: r, area: '3x3', size: 3, paintedTiles: 9, tilesPainted: 9,
    tickBonus: ULTRA_SIGNAL.tickBonus, scoreBonus: ULTRA_SIGNAL.tickBonus,
    durationSec: ULTRA_SIGNAL.durationSec, duration: ULTRA_SIGNAL.durationSec, remainingSec: ULTRA_SIGNAL.durationSec, ticks: 0, active: true,
  };
  if (state && typeof state === 'object' && !Object.isFrozen(state)) {
    state.ultraSignalsClaimed = (Number(state.ultraSignalsClaimed) || 0) + 1;
    state.score = (Number(state.score) || 0) + ULTRA_SIGNAL.tickBonus;
    state.paintedTiles = (Number(state.paintedTiles) || 0) + 9;
    state.ultraSignalOwner = team; state.ultraSignal = sprinkler; state.sprinkler = sprinkler; state.matoi = sprinkler;
    if (state.scores && typeof state.scores === 'object') state.scores[team] = (Number(state.scores[team]) || 0) + ULTRA_SIGNAL.tickBonus;
    if (state.teamScores && typeof state.teamScores === 'object') state.teamScores[team] = (Number(state.teamScores[team]) || 0) + ULTRA_SIGNAL.tickBonus;
  }
  return {
    ok: true, claimed: true, active: true, id: ULTRA_SIGNAL.id, name: ULTRA_SIGNAL.name,
    teamId: team, team, owner: team, color: team,
    sprinklerName: '💦缠绕彩虹喷泉 Matoi', matoiName: '💦缠绕彩虹喷泉 Matoi', sprinkler, matoi: sprinkler,
    sprinklerRadius: r, radius: r, area: '3x3', paintedTiles: 9, tilesPainted: 9, paintedCells,
    tickBonus: ULTRA_SIGNAL.tickBonus, scoreBonus: ULTRA_SIGNAL.tickBonus,
    score: state && typeof state === 'object' ? state.score : ULTRA_SIGNAL.tickBonus,
    durationSec: ULTRA_SIGNAL.durationSec, duration: ULTRA_SIGNAL.durationSec,
    ultraSignalsClaimed: state && typeof state === 'object' ? state.ultraSignalsClaimed : 1,
  };
}

function tickUltraSignalSprinkler(state = null, grid = null, dt = 1) {
  const sp = state?.ultraSignal || state?.sprinkler || state?.matoi || null;
  const team = sp?.teamId ?? sp?.owner ?? state?.ultraSignalOwner ?? state?.teamId ?? state?.team ?? state?.owner ?? null;
  if (!team || (sp && sp.active === false)) {
    return { ok: false, active: false, tick: 0, teamId: null, owner: null, paintedTiles: 0, newlyPainted: 0, paintedCells: [] };
  }
  const targetGrid = (grid && (grid.own || Array.isArray(grid))) ? grid : (state?.grid || (state?.own ? state : null));
  const tickIndex = (Number(sp?.ticks ?? state?.sprinklerTicks ?? 0) || 0) + 1;
  const r = ULTRA_SIGNAL.sprinklerRadius;
  const offsets = [];
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) offsets.push([dx, dz]);
  const outerRing = [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -1], [2, 1], [-1, 2], [1, -2], [-2, -2], [2, 2], [-2, 2], [2, -2]];
  const spreadCount = Math.min(outerRing.length, 4 + (tickIndex % 3) * 4);
  for (let i = 0; i < spreadCount; i++) offsets.push(outerRing[(tickIndex * 3 + i) % outerRing.length]);
  const { paintedCells, newlyPainted } = paintGridOffsets(targetGrid, offsets, team);
  const stepSec = Number.isFinite(Number(dt)) && Number(dt) > 0 ? Number(dt) : 1;
  const rem = Math.max(0, Math.round(((sp?.remainingSec ?? ULTRA_SIGNAL.durationSec) - stepSec) * 100) / 100);
  if (sp && typeof sp === 'object' && !Object.isFrozen(sp)) {
    sp.ticks = tickIndex; sp.remainingSec = rem; sp.active = rem > 0;
    sp.paintedTiles = (Number(sp.paintedTiles) || 9) + paintedCells.length;
  }
  let surge = null;
  if (state && typeof state === 'object' && !Object.isFrozen(state)) {
    state.sprinklerTicks = tickIndex;
    state.paintedTiles = (Number(state.paintedTiles) || 0) + paintedCells.length;
    state.score = (Number(state.score) || 0) + 5;
    state.streakCount = Math.max(Number(state.streakCount) || 0, tickIndex);
    surge = evalTurfSurge(state, state.streakCount);
  }
  return {
    ok: true, pulsed: true, active: sp ? sp.active : rem > 0, tick: tickIndex,
    teamId: team, team, owner: team, sprinklerName: '💦缠绕彩虹喷泉 Matoi',
    radius: r, spreadRadius: 2, area: '3x3', paintedTiles: paintedCells.length, newlyPainted, paintedCells, remainingSec: rem, surge,
  };
}

function evalTurfSurge(state = null, streakCount = undefined) {
  const raw = streakCount !== undefined ? Number(streakCount) : (typeof state === 'number' ? state : Number(state?.streakCount ?? state?.streak ?? state?.combo ?? 0));
  const count = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  const active = count >= 3;
  const res = {
    active, triggered: active, streakCount: count, threshold: 3,
    inkRadiusBonus: active ? 1 : 0, speedMult: active ? 1.15 : 1, speedMul: active ? 1.15 : 1,
    inkSaverMult: active ? 0.8 : 1, inkSaverMul: active ? 0.8 : 1,
    label: active ? '🌊色彩潮涌觉醒' : '常态涂地', name: '🌊色彩潮涌',
  };
  if (state && typeof state === 'object' && !Object.isFrozen(state)) {
    state.streakCount = count; state.turfSurge = res; state.turfSurgeActive = active;
  }
  return res;
}

function normalizeInkTeam(raw) {
  const v = (raw && typeof raw === 'object') ? (raw.team ?? raw.owner ?? raw.color ?? raw.i ?? null) : raw;
  return (v === null || v === undefined || v === '' || v === 0 || v === '0' || v === 'neutral' || v === 'none' || v === false) ? null : v;
}

function evalInkSwim(tileTeam, myTeam, submerging = true) {
  const tTeam = normalizeInkTeam(tileTeam), mTeam = normalizeInkTeam(myTeam);
  const isOwn = tTeam !== null && mTeam !== null && String(tTeam) === String(mTeam);
  if (isOwn) {
    const sub = Boolean(submerging);
    return {
      state: sub ? 'swim' : 'own', tileTeam: tTeam, myTeam: mTeam, onOwnInk: true, onEnemyInk: false,
      submerging: sub, swimming: sub, speedMult: sub ? 1.28 : 1, speedMul: sub ? 1.28 : 1,
      refillMult: sub ? 2.2 : 1, refillMul: sub ? 2.2 : 1, cleansed: true, label: sub ? '🦑 潜彩疾行' : '己方色块',
    };
  }
  if (tTeam !== null) {
    return {
      state: 'enemy', tileTeam: tTeam, myTeam: mTeam, onOwnInk: false, onEnemyInk: true,
      submerging: false, swimming: false, speedMult: 0.82, speedMul: 0.82,
      refillMult: 0.75, refillMul: 0.75, cleansed: false, label: '敌方色块阻滞',
    };
  }
  return {
    state: 'neutral', tileTeam: null, myTeam: mTeam, onOwnInk: false, onEnemyInk: false,
    submerging: false, swimming: false, speedMult: 1, speedMul: 1,
    refillMult: 1, refillMul: 1, cleansed: false, label: '原布空白',
  };
}

const DYE_ULTIMATES = Object.freeze({
  ink_tornado: Object.freeze({ id: 'ink_tornado', name: '🌪️极彩墨龙卷', cost: 100, radius: 5, bonusTiles: 16, desc: '召唤远距离巨型颜料龙卷风暴' }),
  bubbler_shield: Object.freeze({ id: 'bubbler_shield', name: '🛡️虹彩波纹屏障', cost: 100, duration: 5, shieldHp: 100, bonusTiles: 10, desc: '展开全队360°虹彩护盾并脚下脉冲涂地' }),
  color_jet: Object.freeze({ id: 'color_jet', name: '🚀极彩喷射背包', cost: 100, duration: 4.5, bonusTiles: 14, desc: '升空俯瞰轰炸地面色块' }),
});

const ULTIMATE_ALIASES = Object.freeze({
  ink_tornado: 'ink_tornado', tornado: 'ink_tornado', spray: 'ink_tornado', '喷枪': 'ink_tornado', '🌪️极彩墨龙卷': 'ink_tornado', '极彩墨龙卷': 'ink_tornado',
  bubbler_shield: 'bubbler_shield', shield: 'bubbler_shield', bubble: 'bubbler_shield', '泡泡': 'bubbler_shield', '🛡️虹彩波纹屏障': 'bubbler_shield', '虹彩波纹屏障': 'bubbler_shield',
  color_jet: 'color_jet', jet: 'color_jet', roller: 'color_jet', '滚筒': 'color_jet', '🚀极彩喷射背包': 'color_jet', '极彩喷射背包': 'color_jet',
});

function chargeSpecialGauge(curGauge, paintedTiles = 0) {
  const base = (curGauge && typeof curGauge === 'object')
    ? Number(curGauge.specialGauge ?? curGauge.gauge ?? curGauge.ultGauge ?? 0)
    : Number(curGauge);
  const start = Number.isFinite(base) ? Math.max(0, Math.min(100, base)) : 0;
  const gain = Number.isFinite(Number(paintedTiles)) ? Math.max(0, Number(paintedTiles)) : 0;
  const next = Math.max(0, Math.min(100, Math.round((start + gain) * 100) / 100));
  if (curGauge && typeof curGauge === 'object' && !Object.isFrozen(curGauge)) {
    curGauge.specialGauge = next; curGauge.gauge = next; curGauge.specialReady = next >= 100;
  }
  return next;
}

function triggerUltimate(ultId, state = null, grid = null) {
  const key = ULTIMATE_ALIASES[String(ultId || '').trim()] || null;
  const ult = key ? DYE_ULTIMATES[key] : null;
  if (!ult) return { ok: false, triggered: false, reason: 'invalid_ultimate', ultId: null, id: null, ultimate: null, bonusTiles: 0, gauge: 0 };
  const hasExplicitGauge = typeof state === 'number'
    || (state && typeof state === 'object' && (state.specialGauge !== undefined || state.gauge !== undefined || state.ultGauge !== undefined || state.specialPoints !== undefined));
  const rawGauge = typeof state === 'number' ? state : hasExplicitGauge ? Number(state.specialGauge ?? state.gauge ?? state.ultGauge ?? state.specialPoints) : ult.cost;
  const curGauge = Number.isFinite(rawGauge) ? Math.max(0, rawGauge) : 0;
  if (curGauge < ult.cost) {
    return {
      ok: false, triggered: false, reason: 'insufficient_gauge', ultId: ult.id, id: ult.id,
      name: ult.name, cost: ult.cost, ultimate: ult, bonusTiles: 0, gauge: curGauge, specialGauge: curGauge,
    };
  }
  const nextGauge = Math.max(0, Math.min(100, curGauge - ult.cost));
  const targetGrid = (grid && (grid.own || Array.isArray(grid))) ? grid : (state?.grid || state?.match?.grid || null);
  const owner = Number(state?.i ?? state?.owner ?? state?.team ?? state?.teamId ?? 1) || 1;
  let boardPainted = 0;
  const paintedCells = [];
  if (targetGrid && targetGrid.own) {
    const px = Number.isFinite(Number(state?.x)) ? Number(state.x) : FIELD.cols / 2;
    const pz = Number.isFinite(Number(state?.z)) ? Number(state.z) : FIELD.rows / 2;
    const ang = Number.isFinite(Number(state?.a)) ? Number(state.a) : 0;
    const r = ult.id === 'ink_tornado' ? 3.2 : ult.id === 'color_jet' ? 2.6 : 2.4;
    const tx = ult.id === 'ink_tornado' ? Math.max(3, Math.min(FIELD.cols - 3, px + Math.cos(ang) * 5)) : px;
    const tz = ult.id === 'ink_tornado' ? Math.max(3, Math.min(FIELD.rows - 3, pz + Math.sin(ang) * 5)) : pz;
    boardPainted += paintBlob(targetGrid, tx, tz, r, owner);
    if (ult.id === 'color_jet') {
      boardPainted += paintBlob(targetGrid, Math.max(2, Math.min(FIELD.cols - 2, px + Math.cos(ang) * 4)), Math.max(2, Math.min(FIELD.rows - 2, pz + Math.sin(ang) * 4)), 2.1, owner);
    }
    paintedCells.push({ x: Math.round(tx), z: Math.round(tz), radius: r, owner });
  }
  const effect = { id: ult.id, name: ult.name, desc: ult.desc, bonusTiles: ult.bonusTiles, boardPainted, radius: ult.radius ?? null, duration: ult.duration ?? 0, shieldHp: ult.shieldHp ?? 0 };
  if (state && typeof state === 'object' && !Object.isFrozen(state)) {
    state.gauge = nextGauge; state.specialGauge = nextGauge; state.specialReady = false;
    state.lastUltimate = ult.id; state.activeUltimate = effect;
    state.ultimatesUsed = (Number(state.ultimatesUsed) || 0) + 1;
    state.paintedTiles = (Number(state.paintedTiles) || 0) + ult.bonusTiles;
    if (ult.shieldHp) {
      state.shieldHp = Math.max(Number(state.shieldHp) || 0, ult.shieldHp);
      if (state.time !== undefined) state.shieldUntil = Math.max(Number(state.shieldUntil) || 0, Number(state.time) + (ult.duration || 5));
    }
  }
  return {
    ok: true, triggered: true, ultId: ult.id, id: ult.id, name: ult.name, desc: ult.desc, cost: ult.cost, ultimate: ult,
    bonusTiles: ult.bonusTiles, boardPainted, paintedCells, radius: ult.radius ?? null, duration: ult.duration ?? 0, shieldHp: ult.shieldHp ?? 0,
    gaugeBefore: curGauge, gauge: nextGauge, specialGauge: nextGauge, effect,
  };
}

const MATCH_MEDAL_DEFS = Object.freeze([
  Object.freeze({ id: 'turf_pioneer', name: '🏅 #1 涂地先锋', icon: '🏅', title: '#1 涂地先锋', desc: '全队染布铺色面积第一' }),
  Object.freeze({ id: 'hub_commander', name: '🏅 #1 中枢统领', icon: '🏅', title: '#1 中枢统领', desc: '中央争夺点驻守与控制贡献第一' }),
  Object.freeze({ id: 'swim_ranger', name: '🏅 #1 潜彩游侠', icon: '🏅', title: '#1 潜彩游侠', desc: '潜彩疾行与己方色块回墨里程第一' }),
  Object.freeze({ id: 'ultimate_storm', name: '🏅 #1 终极风暴', icon: '🏅', title: '#1 终极风暴', desc: '100p 终极特殊武器释放与爆发第一' }),
]);

const COUTURE_PALETTES = Object.freeze({
  morning_pink: Object.freeze({ id: 'morning_pink', name: '🌸朝露粉霞色卡', icon: '🌸', title: '朝露粉霞色卡', colors: Object.freeze(['#ff7fb0', '#ffc2d9', '#fff0f6']), theme: 'sweet', outfitBuff: '高定染布 · 甜美朝露流光' }),
  star_glaze: Object.freeze({ id: 'star_glaze', name: '🌌星海琉璃色卡', icon: '🌌', title: '星海琉璃色卡', colors: Object.freeze(['#8b6cff', '#5ce1e6', '#1e2246']), theme: 'mystic', outfitBuff: '高定染布 · 星海极彩幻光' }),
  summer_sky: Object.freeze({ id: 'summer_sky', name: '🍋盛夏晴空色卡', icon: '🍋', title: '盛夏晴空色卡', colors: Object.freeze(['#3aa8ee', '#ffe066', '#e8f8ff']), theme: 'fresh', outfitBuff: '高定染布 · 晴空柠檬织纹' }),
});

function couturePaletteReward(stats = {}, medals = null) {
  const s = (stats && typeof stats === 'object') ? (stats.mine && typeof stats.mine === 'object' ? { ...stats, ...stats.mine } : stats) : {};
  const list = Array.isArray(medals) ? medals : [];
  const topId = list[0]?.id || '', signals = Number(s.ultraSignalsClaimed ?? 0) || 0, ults = Number(s.ultimatesUsed ?? s.ultimates ?? 0) || 0;
  const dom = s.dominantColor ?? s.team ?? s.color ?? s.i ?? 1;
  const pal = (signals > 0 || ults >= 2 || topId === 'ultimate_storm' || dom === 3 || dom === 4 || dom === 'star')
    ? COUTURE_PALETTES.star_glaze
    : (dom === 2 || dom === 'sky' || topId === 'hub_commander' || topId === 'swim_ranger') ? COUTURE_PALETTES.summer_sky : COUTURE_PALETTES.morning_pink;
  return Object.freeze({
    id: pal.id, name: pal.name, title: pal.title, label: pal.name, icon: pal.icon, colors: pal.colors, theme: pal.theme, outfitBuff: pal.outfitBuff,
    share: Math.round((Number(s.share ?? s.ratio ?? 35) || 35) * 10) / 10, medalId: topId || 'turf_pioneer', toString() { return pal.name; },
  });
}

function computeMatchMedals(stats = {}) {
  const s = (stats && typeof stats === 'object') ? (stats.mine && typeof stats.mine === 'object' ? stats.mine : stats) : {};
  const turfVal = Math.max(0, Number(s.paintedTiles ?? s.turf ?? s.painted ?? s.area ?? s.tiles ?? 0) || 0);
  const hubVal = Math.max(0, Number(s.controlPoints ?? s.controlTime ?? s.controlTicks ?? s.centerTiles ?? s.hubScore ?? s.centerControl ?? s.zoneTime ?? s.guards ?? s.overwritten ?? 0) || 0);
  const swimVal = Math.max(0, Number(s.swimDist ?? s.swimDistance ?? s.swimTiles ?? s.inkSwim ?? s.inkSwimTime ?? s.swimTime ?? s.cleansed ?? s.uses ?? 0) || 0);
  const ultVal = Math.max(0, Number(s.ultimatesUsed ?? s.ultimates ?? s.specialsUsed ?? s.specials ?? s.ultCount ?? s.stamps ?? s.messes ?? 0) || 0);
  const candidates = [
    { def: MATCH_MEDAL_DEFS[0], raw: turfVal, weight: turfVal > 0 ? 1 + turfVal / 70 : 0 },
    { def: MATCH_MEDAL_DEFS[1], raw: hubVal, weight: hubVal > 0 ? 1 + hubVal / 12 : 0 },
    { def: MATCH_MEDAL_DEFS[2], raw: swimVal, weight: swimVal > 0 ? 1 + swimVal / 25 : 0 },
    { def: MATCH_MEDAL_DEFS[3], raw: ultVal, weight: ultVal > 0 ? 1 + ultVal * 0.9 : 0 },
  ];
  let earned = candidates.filter((c) => c.raw > 0).sort((a, b) => b.weight - a.weight);
  if (!earned.length) earned = [candidates[0]];
  const medals = earned.slice(0, 3).map(({ def, raw }) => Object.freeze({
    id: def.id, name: def.name, title: def.name, label: def.name, icon: def.icon, desc: def.desc, value: raw, toString() { return def.name; },
  }));
  const palette = couturePaletteReward(stats, medals);
  Object.defineProperty(medals, 'couturePaletteReward', { value: palette, enumerable: false });
  if (stats && typeof stats === 'object' && !Object.isFrozen(stats)) stats.couturePaletteReward = palette;
  return medals;
}

const DYE_RULES = {};
Object.assign(DYE_RULES, {
  evalInkSwim, ultimates: DYE_ULTIMATES, chargeSpecialGauge, triggerUltimate, computeMatchMedals,
  couturePaletteReward, couturePalettes: COUTURE_PALETTES, medalDefs: MATCH_MEDAL_DEFS,
  toolSkills: TOOL_ACTIVE_SKILLS, activeSkills: TOOL_ACTIVE_SKILLS, triggerToolSkill,
  evalControlPoint, controlPoints: MAP_CONTROL_POINTS, ultraSignal: ULTRA_SIGNAL, claimUltraSignal, tickUltraSignalSprinkler, evalTurfSurge,
});
Object.defineProperty(DYE_RULES, 'DYE_RULES', { value: DYE_RULES, enumerable: false });
Object.freeze(DYE_RULES);

const SHARED_RULE_DESCRIPTORS = {
  DYE_RULES: { value: DYE_RULES, enumerable: false }, evalInkSwim: { value: evalInkSwim, enumerable: false },
  ultimates: { value: DYE_ULTIMATES, enumerable: false }, chargeSpecialGauge: { value: chargeSpecialGauge, enumerable: false },
  triggerUltimate: { value: triggerUltimate, enumerable: false }, computeMatchMedals: { value: computeMatchMedals, enumerable: false },
  couturePaletteReward: { value: couturePaletteReward, enumerable: false }, couturePalettes: { value: COUTURE_PALETTES, enumerable: false },
  evalControlPoint: { value: evalControlPoint, enumerable: false }, controlPoints: { value: MAP_CONTROL_POINTS, enumerable: false },
  ultraSignal: { value: ULTRA_SIGNAL, enumerable: false }, claimUltraSignal: { value: claimUltraSignal, enumerable: false },
  tickUltraSignalSprinkler: { value: tickUltraSignalSprinkler, enumerable: false }, evalTurfSurge: { value: evalTurfSurge, enumerable: false },
};
Object.defineProperties(TOOLS, SHARED_RULE_DESCRIPTORS);
Object.freeze(TOOLS);

Object.defineProperties(RAW_DYE_MAPS, {
  ...SHARED_RULE_DESCRIPTORS, DYE_TOOLS: { value: TOOLS, enumerable: false },
  toolSkills: { value: TOOL_ACTIVE_SKILLS, enumerable: false }, activeSkills: { value: TOOL_ACTIVE_SKILLS, enumerable: false },
  triggerToolSkill: { value: triggerToolSkill, enumerable: false },
});

export const DYE_MAPS = Object.freeze(RAW_DYE_MAPS);
export const DYE_MAP_ORDER = Object.freeze(Object.keys(DYE_MAPS));
export function dyeMapOf(id) { return resolveDyeMap(id); }
Object.assign(dyeMapOf, {
  DYE_RULES, evalInkSwim, ultimates: DYE_ULTIMATES, chargeSpecialGauge, triggerUltimate, computeMatchMedals,
  couturePaletteReward, couturePalettes: COUTURE_PALETTES, evalControlPoint, triggerToolSkill, toolSkills: TOOL_ACTIVE_SKILLS,
  ultraSignal: ULTRA_SIGNAL, claimUltraSignal, tickUltraSignalSprinkler, evalTurfSurge,
});

function resolveDyeMap(mapId) {
  const key = MAP_ID_ALIASES[String(mapId || '').trim()] || 'canyon';
  return RAW_DYE_MAPS[key] || RAW_DYE_MAPS.canyon;
}

function evalControlPoint(mapId, samples = []) {
  const map = resolveDyeMap(mapId), cp = map.controlPoint, scores = new Map(), counts = {};
  let total = 0;
  const addVote = (rawTeam, weight = 1) => {
    if (rawTeam === null || rawTeam === undefined || rawTeam === '' || rawTeam === 0 || rawTeam === '0' || rawTeam === 'neutral' || rawTeam === 'none') return;
    const w = Number.isFinite(Number(weight)) ? Number(weight) : 1;
    if (w > 0) { scores.set(rawTeam, (scores.get(rawTeam) || 0) + w); counts[rawTeam] = (counts[rawTeam] || 0) + w; total += w; }
  };
  const inRadius = (sx, sz) => (!Number.isFinite(sx) || !Number.isFinite(sz)) || Math.hypot(sx - cp.x, sz - cp.z) <= cp.radius || Math.hypot(sx - cp.gridX, sz - cp.gridZ) <= cp.radius;
  if (Array.isArray(samples)) {
    for (const s of samples) {
      if (s === null || s === undefined) continue;
      if (typeof s === 'object') {
        const sx = Number(s.x), sz = Number(s.z);
        if ((Number.isFinite(sx) || Number.isFinite(sz)) && !inRadius(sx, sz)) continue;
        addVote(s.team ?? s.owner ?? s.color ?? s.controller ?? s.player ?? null, s.weight ?? s.count ?? 1);
      } else addVote(s, 1);
    }
  } else if (samples && typeof samples === 'object') {
    const grid = samples.own ? samples : samples.grid?.own ? samples.grid : null;
    if (grid) {
      const players = Array.isArray(samples.players) ? samples.players : [], teamByPlayer = new Map(players.map((p) => [p.i, p.team || p.i]));
      const rCeil = Math.ceil(cp.radius), cols = grid.cols || FIELD.cols;
      const c0 = Math.max(0, Math.floor(cp.gridX - rCeil)), c1 = Math.min(cols - 1, Math.ceil(cp.gridX + rCeil));
      const r0 = Math.max(0, Math.floor(cp.gridZ - rCeil)), r1 = Math.min((grid.rows || FIELD.rows) - 1, Math.ceil(cp.gridZ + rCeil));
      for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
        if (Math.hypot(col + 0.5 - cp.gridX, row + 0.5 - cp.gridZ) > cp.radius) continue;
        const own = grid.own[row * cols + col] || 0;
        if (own > 0) addVote(teamByPlayer.get(own) ?? own, 1);
      }
    } else for (const [k, v] of Object.entries(samples)) addVote(/^[1-9]\d*$/.test(k) ? Number(k) : k, v);
  }
  let topTeam = null, topScore = 0, secondScore = 0;
  for (const [team, sc] of scores.entries()) {
    if (sc > topScore) { secondScore = topScore; topScore = sc; topTeam = team; }
    else if (sc > secondScore) secondScore = sc;
  }
  const isTie = topScore > 0 && topScore === secondScore, winner = (topScore > 0 && !isTie) ? topTeam : null;
  const share = (winner !== null && total > 0) ? Math.round((topScore / total) * 10000) / 10000 : 0;
  return {
    mapId: map.id, id: cp.id, name: cp.name, controlPoint: cp, team: winner, owner: winner, controller: winner,
    controlled: winner !== null, contested: isTie, counts, total, share, ratio: share,
    buff: winner !== null ? cp.buff : null, radiusMul: winner !== null ? cp.radiusMul : 1, inkRegenMul: winner !== null ? cp.inkRegenMul : 1,
  };
}

// ——— 单局状态 ————
export function createMatchState(opts = {}) {
  const players = (opts.players || []).slice(0, MATCH.maxPlayers);
  const mapTheme = DYE_MAP_ORDER.includes(opts.mapTheme) ? opts.mapTheme : 'canyon';
  return {
    seed: opts.seed || 1, mode: Object.hasOwn(DYE_MODES, opts.mode) ? opts.mode : 'brawl', mapTheme,
    defenseDifficulty: Object.hasOwn(DEFENSE_DIFFICULTY, opts.defenseDifficulty) ? opts.defenseDifficulty : 'standard',
    layout: opts.layout === 'flat' ? 'flat' : 'forked',
    machineOpenAt: Number.isFinite(opts.machineOpenAt) ? Math.max(0, opts.machineOpenAt) : null,
    grid: createGrid(), players, time: 0, duration: Number.isFinite(opts.duration) && opts.duration > 0 ? opts.duration : MATCH.duration,
    effect: { time: 0, mapTheme, wind: false, buttons: false, tailorLift: false, finale: false, velcroMask: 12, flat: opts.layout === 'flat' },
    events: [], items: [], lastItem: null, done: false, fx: [], messCount: 0, paintCount: 0,
  };
}
