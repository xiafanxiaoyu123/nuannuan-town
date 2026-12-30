// 奇想染坊 · 双队抢染专项规则（第 8 组 4/5/7/8/9/10）
// 纯数据与判定：队伍归属、职责标签、订单区变体、同队 AI 补位、出生侧轮换、协作徽记。
// 不读写存档、不碰 DOM；接线在 games/dye/dye.js 与 live/dye/dye-panel.js。
import { FIELD, TOOLS, BOT_LEVELS, ownerAt, makeRng, hash32, clearOfCanyon, canyonWaypoint, blockedByWrinkle } from './dye.js';

// —— 4. 开局职责标签：自愿选，不锁工具 ——
export const TEAM_ROLES = Object.freeze({
  spread: Object.freeze({ id: 'spread', name: '铺色', hint: '多铺空白，把大面先占住', icon: '🖌️' }),
  snipe: Object.freeze({ id: 'snipe', name: '远射', hint: '用泡泡往远处补，别和队友挤在一起', icon: '🫧' }),
  machine: Object.freeze({ id: 'machine', name: '机关', hint: '抢地图机关，给队伍开路、铺大片', icon: '⚙️' }),
});
export const TEAM_ROLE_LIST = Object.freeze(Object.values(TEAM_ROLES));
export function teamRoleOf(id) { return TEAM_ROLES[id] || TEAM_ROLES.spread; }

// —— 7. 短时争夺订单区域的变体（独立变体，不挤进基础抢染）——
export const TEAMS_ORDER_VARIANT = Object.freeze({
  id: 'order',
  name: '抢单短局',
  duration: 90,
  zones: Object.freeze([
    Object.freeze({ id: 'left', x: 16, z: 14, r: 5 }),
    Object.freeze({ id: 'mid', x: 32, z: 22, r: 5 }),
    Object.freeze({ id: 'right', x: 48, z: 12, r: 5 }),
  ]),
  note: '90 秒短局：三处订单区按队伍覆盖格数计入总分，先抢中央订单再补边角。',
});
export const TEAMS_VARIANTS = Object.freeze({ classic: Object.freeze({ id: 'classic', name: '常规抢染', note: '整块布按队伍总面积判胜。' }), order: TEAMS_ORDER_VARIANT });
export function teamsVariantOf(id) { return TEAMS_VARIANTS[id] || TEAMS_VARIANTS.classic; }
export function teamsDurationOf(variantId) { return teamsVariantOf(variantId).duration || 0; }

// —— 队伍归属与判胜 ——
export function teamOf(p) { return p?.team === 2 ? 2 : p?.team === 1 ? 1 : 0; }
export function teamTotals(players, counts) {
  const out = { 1: 0, 2: 0, none: 0 };
  for (const p of players || []) { const t = teamOf(p) || 'none'; out[t] += counts?.[p.i] ?? p.area ?? 0; }
  return out;
}
// 原始面积留给布样、个人奖和存档，只有队伍分差与胜负采用订单区加权。
export function teamScores(players, counts, order = null) {
  const t = teamTotals(players, counts);
  if (order) { t[1] += order[1] * 0.5; t[2] += order[2] * 0.5; }
  return t;
}
export function teamWinner(players, counts, order = null) {
  const t = teamScores(players, counts, order);
  return t[1] === t[2] ? 'tie' : t[1] > t[2] ? 'sakura' : 'sky';
}
export function orderZoneScores(grid, players, zones = TEAMS_ORDER_VARIANT.zones) {
  const teamBy = new Map((players || []).map(p => [p.i, teamOf(p)]));
  return (zones || []).map(zone => {
    const out = { zone: zone.id || `${Math.round(zone.x)},${Math.round(zone.z)}`, 1: 0, 2: 0, blank: 0 };
    const x0 = Math.max(0, Math.floor(zone.x - zone.r)), x1 = Math.min(FIELD.cols - 1, Math.ceil(zone.x + zone.r));
    const z0 = Math.max(0, Math.floor(zone.z - zone.r)), z1 = Math.min(FIELD.rows - 1, Math.ceil(zone.z + zone.r));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      if (Math.hypot(x - zone.x, z - zone.z) > zone.r) continue;
      const owner = grid?.own?.[z * FIELD.cols + x] || 0;
      if (!owner) out.blank++;
      else { const t = teamBy.get(owner) || 0; if (t) out[t]++; }
    }
    return out;
  });
}
export function orderZoneTotals(grid, players, zones) {
  const scores = orderZoneScores(grid, players, zones);
  return { zones: scores, 1: scores.reduce((n, z) => n + z[1], 0), 2: scores.reduce((n, z) => n + z[2], 0) };
}

// —— 9. 出生侧轮换：同一房间连续几局左右互换，队友不变 ——
export const SPAWN_SHIFT = 0.24;
export function nextSpawnSide(round = 0) { return Math.abs(Math.trunc(Number(round) || 0)) % 2 === 0 ? 'east' : 'west'; }
export function spawnForTeam(team, slotIndex = 0, round = 0) {
  const t = teamOf({ team });
  if (!t) return { x: FIELD.cols / 2, z: FIELD.rows / 2, a: 0, side: 'mid' };
  const east = nextSpawnSide(round) === 'east';
  const side = (t === 1) === east ? 'east' : 'west';
  const x = side === 'east' ? FIELD.cols * (1 - SPAWN_SHIFT) : FIELD.cols * SPAWN_SHIFT;
  const idx = Math.max(0, Math.trunc(Number(slotIndex) || 0));
  const rawZ = FIELD.rows * 0.5 + (idx - 1) * FIELD.rows * 0.09;
  const z = clearOfCanyon(x, idx >= 1 && Math.abs(rawZ - FIELD.rows * 0.5) < 0.5 ? rawZ + 0.25 : rawZ);
  return { x, z, a: side === 'east' ? Math.PI : 0, side };
}

// —— 10. 合作徽记与双方署名（不给永久数值）——
export function teamsMarkRecord({ round = 0, day = '', variant = 'classic', sakura = [], sky = [], scores = [0, 0], winner = 'tie' } = {}) {
  const names = list => (list || []).map(p => String(p?.name ?? p ?? '').slice(0, 12)).filter(Boolean).slice(0, 4);
  return {
    round: Math.trunc(Number(round) || 0),
    day: String(day || '').slice(0, 12),
    variant: teamsVariantOf(variant).id,
    sides: nextSpawnSide(round),
    sakura: names(sakura),
    sky: names(sky),
    scores: (scores || [0, 0]).slice(0, 2).map(n => Math.max(0, Math.trunc(Number(n) || 0))),
    winner: winner === 'sakura' || winner === 'sky' ? winner : 'tie',
  };
}
export function teamsMarkLine(mark) {
  if (!mark || typeof mark !== 'object') return '';
  const who = `🌸 ${(mark.sakura || []).join('、') || '樱花队'} vs ☁️ ${(mark.sky || []).join('、') || '晴空队'}`;
  const score = (mark.variant === 'order' ? '抢单原始格数 ' : '') + (mark.scores || [0, 0]).join(' : ');
  const side = mark.sides === 'east' ? '东侧起飞' : '西侧起飞';
  const result = { sakura: '樱花队胜', sky: '晴空队胜', tie: '平局' }[mark.winner];
  const verdict = result ? ' · ' + (mark.variant === 'order' ? '加权后' : '') + result : '';
  return `${who} · ${score}${verdict} · ${side}${mark.day ? ' · ' + mark.day : ''}`;
}

// —— 5. 同队 AI：优先补本队空白、照顾未覆盖半场 ——
function teamGoalFor(state, p, rng, cfg) {
  const myTeam = teamOf(p) || 1;
  const teamAt = new Map((state.players || []).map(q => [q.i, teamOf(q)]));
  const half = x => (x < FIELD.cols / 2 ? 0 : 1);
  const own = [0, 0], blank = [0, 0], mates = [0, 0];
  for (let z = 2; z < FIELD.rows - 1; z += 2) for (let x = 2; x < FIELD.cols - 1; x += 2) {
    const o = ownerAt(state.grid, x, z), h = half(x);
    if (!o) blank[h]++;
    else if ((teamAt.get(o) || 0) === myTeam) own[h]++;
  }
  for (const q of state.players || []) if (q.i !== p.i && teamOf(q) === myTeam) mates[half(q.x)]++;
  // 队友少、己队覆盖少、空白多的半场优先（照顾未覆盖半场）
  const weight = [0, 1].map(h => blank[h] - own[h] * 1.2 - mates[h] * 14);
  const prefer = weight[0] >= weight[1] ? 0 : 1;
  let best = null, bestScore = -1;
  for (let k = 0; k < Math.max(4, cfg.cands * 2); k++) {
    const zone = state.teamOrder && TEAMS_ORDER_VARIANT.zones[k];
    const gx = zone ? zone.x + (rng() - 0.5) * zone.r : (prefer * FIELD.cols / 2 + 4 + rng() * (FIELD.cols / 2 - 8));
    const gz = zone ? zone.z + (rng() - 0.5) * zone.r : 4 + rng() * (FIELD.rows - 8);
    if (blockedByWrinkle(gx, gz, state.time || 0, state.effect)) continue;
    let score = 0;
    for (let dz = -3; dz <= 3; dz += 3) for (let dx = -3; dx <= 3; dx += 3) {
      const o = ownerAt(state.grid, gx + dx, gz + dz);
      if (o === 0) score += 2;
      else if (o > 0 && (teamAt.get(o) || 0) !== myTeam) score += cfg.rival;
    }
    if (zone) score *= 1.5;
    score -= Math.hypot(gx - p.x, gz - p.z) * 0.055;
    if (score > bestScore) { bestScore = score; best = { x: gx, z: gz }; }
  }
  return best;
}
export function botTeamThink(state, p, dt, rng, level = 'normal') {
  const cfg = BOT_LEVELS[level] || BOT_LEVELS.normal;
  const theme = state?.mapTheme || state?.effect?.mapTheme || 'canyon';
  p.bot = p.bot || { goal: null, think: 0 };
  const b = p.bot;
  b.think -= dt;
  if (b.think <= 0 || !b.goal) {
    b.think = cfg.think;
    const r = rng || makeRng(hash32((state.time * 60 | 0) + p.i * 977));
    b.goal = teamGoalFor(state, p, r, cfg);
    if (cfg.swap) {
      const def = TOOLS[p.tool];
      if (def.id !== 'bubble' && Math.hypot((b.goal?.x ?? p.x) - p.x, (b.goal?.z ?? p.z) - p.z) > 8 && r() < 0.35) p.tool = 'roller';
      if (def.id === 'roller' && r() < 0.2) p.tool = 'spray';
    }
  }
  const g = b.goal || { x: FIELD.cols / 2, z: FIELD.rows * 0.35 };
  const via = canyonWaypoint(p, g, state.effect);
  const wx = (via ? via.x : g.x) - p.x, wz = (via ? via.z : g.z) - p.z, wd = Math.hypot(wx, wz);
  const dx = g.x - p.x, dz = g.z - p.z, dist = Math.hypot(dx, dz);
  const tool = TOOLS[p.tool];
  p.input.mx = wd > 0.8 ? wx / wd : via ? wx / Math.max(wd, 0.001) : 0;
  p.input.mz = wd > 0.8 ? wz / wd : via ? wz / Math.max(wd, 0.001) : 0;
  if (theme !== 'canyon' && (p.input.mx || p.input.mz)) {
    const nowT = state.time || 0;
    if (blockedByWrinkle(p.x + p.input.mx * 1.15, p.z + p.input.mz * 1.15, nowT, state.effect)) {
      const baseAng = Math.atan2(p.input.mz, p.input.mx), side = p.i % 2 === 0 ? 1 : -1;
      for (const delta of [0.85 * side, -0.85 * side, 1.45 * side, -1.45 * side, 2.1 * side, -2.1 * side]) {
        const tx = Math.cos(baseAng + delta), tz = Math.sin(baseAng + delta);
        if (!blockedByWrinkle(p.x + tx * 1.25, p.z + tz * 1.25, nowT, state.effect)) { p.input.mx = tx; p.input.mz = tz; break; }
      }
    }
  }
  p.input.aim = null;
  if (dist > 0.6) p.a = Math.atan2(dz, dx);
  p.input.paint = dist < tool.range + 2.4;
  if (p.input.paint && p.tool === 'bubble') p.input.aim = { a: Math.atan2(dz, dx) };
  return p.input;
}
