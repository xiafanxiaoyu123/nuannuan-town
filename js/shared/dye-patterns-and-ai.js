// 奇想染坊 · 布艺展台、护布挑战、人机 AI、缩略图存档与合作印花子模块
// 单向依赖底层 ./dye-workshop-mech.js，不反向引用顶层门面 dye.js。

import {
  FIELD, MATCH, DYE_MODES, DEFENSE_ZONES, TOOLS, ITEMS,
  hash32, makeRng, ownerAt, paintBlob, machinesOpenAt, dyeFinale,
  CANYON, ZIP, CANYON_BUTTONS, BUTTON, CRANK, yarnSpot,
  ZIPLINE_TOWERS, ZIPLINE_ROUTES, SPONGE_PADS, lineEnds,
  canyonWaypoint, blockedByWrinkle, bindStepDefense,
} from './dye-workshop-mech.js';

export { DEFENSE_ZONES };

export const FABRIC_DECOR_MAP = Object.freeze({ photo_frame: 'photo_frame', rug: 'rug', picnic: 'picnic', dye_exhibit_frame: 'photo_frame', dye_partner_rug: 'rug', dye_guard_picnic: 'picnic' });
export const FABRIC_DECOR_IDS = Object.freeze(Object.keys(FABRIC_DECOR_MAP));
export function dyeDecorPreset(id) {
  if (!['dye_exhibit_frame', 'dye_partner_rug', 'dye_guard_picnic'].includes(id)) return '';
  let thumb = '';
  for (let z = 0; z < 12; z++) for (let x = 0; x < 16; x++) {
    const edge = x === 0 || x === 15 || z === 0 || z === 11;
    let color;
    if (id === 'dye_exhibit_frame') color = edge ? 3 : (Math.abs(x - 7.5) < 1.5 || Math.abs(z - 5.5) < 1) ? 3 : 5;
    else if (id === 'dye_partner_rug') color = edge ? 3 : x + z < 13 ? 1 : 2;
    else color = edge ? 7 : Math.hypot(x - 7.5, (z - 5.5) * 1.3) < 2.8 ? 3 : (x + z) % 3 ? 4 : 7;
    thumb += String(color);
  }
  return thumb;
}
export const DYE_COLLECTION_REWARDS = Object.freeze([
  { id: 'first-frame', name: '第一块布的纪念', stat: 'dye_active_plays', label: '有效染布', need: 1, item: 'photo_frame' },
  { id: 'teams-rug', name: '搭档织出的地毯', stat: 'dye_teams_wins', need: 5, item: 'rug' },
  { id: 'guard-picnic', name: '守护者的野餐布', stat: 'dye_defense_wins', need: 5, item: 'picnic' },
  { id: 'exhibit-star', name: '布艺展新星', stat: 'dye_exhibits', label: '不同日期参展', need: 3, item: 'dye_exhibit_frame' },
  { id: 'partner-limited', name: '两色合奏纪念', stat: 'dye_teams_wins', label: '双队获胜', need: 10, item: 'dye_partner_rug' },
  { id: 'guardian-limited', name: '布料守护纪念', stat: 'dye_defense_wins', label: '守护成功', need: 10, item: 'dye_guard_picnic' },
]);
export function grantDyeCollectionRewards(data) {
  const dye = data.dye || createDyeState(), claimed = dye.collectionRewards || [];
  const rewards = DYE_COLLECTION_REWARDS.filter(r => !claimed.includes(r.id) && (data.stats?.[r.stat] || 0) >= r.need);
  const updates = new Map();
  for (const r of rewards) {
    const count = (updates.get(r.item) ?? data.decor?.[r.item] ?? 0) + 1;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('收藏奖励库存超出范围');
    updates.set(r.item, count);
  }
  if (!rewards.length) return [];
  data.dye = dye; data.decor ||= {}; dye.collectionRewards = [...claimed, ...rewards.map(r => r.id)];
  for (const [id, count] of updates) data.decor[id] = count;
  return rewards.map(r => r.item);
}
export const EXHIBITION_THEMES = Object.freeze([
  { id: 'garden', name: '春日花园', colors: [3, 4, 7], hint: '蜜金、新绿与薄荷，像一块春天的野餐布' },
  { id: 'starlight', name: '星空晚风', colors: [2, 5, 7], hint: '晴蓝、丁香紫与薄荷，留一点轻柔夜色' },
  { id: 'celebration', name: '小镇庆典', colors: [1, 3, 6, 8], hint: '樱粉、蜜金、杏橙与莓红，热闹又明亮' },
]);
export function exhibitionTheme(day) {
  const seed = [...String(day)].reduce((v, c) => Math.imul(v, 31) + c.charCodeAt(0), 17);
  return EXHIBITION_THEMES[hash32(seed) % EXHIBITION_THEMES.length];
}
export function exhibitionScore(thumb, day) {
  if (typeof thumb !== 'string' || !/^[0-8]{192}$/.test(thumb)) return { score: 0, coverage: 0, theme: 0, colors: 0 };
  const wanted = exhibitionTheme(day).colors;
  let painted = 0, matched = 0;
  const colors = new Set();
  for (const c of thumb) {
    const n = Number(c);
    if (n) { painted++; colors.add(n); if (wanted.includes(n)) matched++; }
  }
  const coverage = Math.round(painted / 192 * 100), theme = painted ? Math.round(matched / painted * 100) : 0;
  return { coverage, theme, colors: colors.size, score: Math.round(coverage * 0.4 + theme * 0.4 + Math.min(1, colors.size / 3) * 20) };
}
function validExhibitionEntry(e) {
  return !!e && typeof e === 'object' && !Array.isArray(e) && typeof e.thumb === 'string' && /^[0-8]{192}$/.test(e.thumb) && typeof e.name === 'string' && e.name.length <= 40 && Object.hasOwn(DYE_MODES, e.mode) && Number.isSafeInteger(e.at) && e.at >= 0;
}

// —— 布料守护（第 10 组）：两种敌人职责、三段节奏、预警、清洁包、修补、目标与救援 ——
export const DEFENSE_KINDS = Object.freeze({
  stain: Object.freeze({ id: 'stain', name: '污渍兽', icon: '🟣', speed: 1.75, hp: 2, radius: 2.2, paintEvery: 0.72, fly: false,
    note: '慢，一次铺开一大片污渍；地面单位，要绕拉链头或合拢的裂谷才能过河。' }),
  thief: Object.freeze({ id: 'thief', name: '偷染贼', icon: '🟡', speed: 2.65, hp: 1, radius: 1.5, paintEvery: 1.5, fly: true,
    note: '快，靠近订单后把已经染好的颜色偷走；悬浮飞行，能直接飞过峡谷。' }),
});
export const DEFENSE_PHASES = Object.freeze([
  Object.freeze({ id: 'open', name: '前段 · 铺防', from: 0, to: 60, hint: '先把三块订单各染开一层，别急着追怪。' }),
  Object.freeze({ id: 'press', name: '中段 · 压力', from: 60, to: 120, hint: '偷染贼会混进来，脚步尽量别离开订单。' }),
  Object.freeze({ id: 'close', name: '尾段 · 收束', from: 120, to: 180, hint: '守住三圈门槛，近处的怪优先，远处的可以放。' }),
]);
// 胜利条件必须与 DyeSession 的最终结算和场景金圈颜色保持一致：完整度至少 30%，三块订单区各至少 60%。
export const DEFENSE_GOALS = Object.freeze([{ id: 'integrity', label: '完整度 ≥30%', min: 30 }, { id: 'zones', label: '三块订单各 ≥60%', min: 60 }]);
export const DEFENSE_DIFFICULTY = Object.freeze({
  casual: Object.freeze({ id: 'casual', name: '休闲', waveGap: 11, countScale: 0.7, heal: 0.46, rest: 4.2, supply: 1.5, note: '波次更疏、敌人更少，段间补料更长。' }),
  standard: Object.freeze({ id: 'standard', name: '标准', waveGap: 9, countScale: 1, heal: 0.32, rest: 3.2, supply: 1, note: '原本的节奏。' }),
});
export function defenseDifficultyOf(state) {
  return DEFENSE_DIFFICULTY[state?.defenseDifficulty] || DEFENSE_DIFFICULTY.standard;
}
export function defensePhaseAt(t) {
  const time = Number.isFinite(t) ? Math.max(0, t) : 0;
  return DEFENSE_PHASES.find((phase) => time >= phase.from && time < phase.to) || DEFENSE_PHASES[DEFENSE_PHASES.length - 1];
}
export function defenseKindOf(id) { return DEFENSE_KINDS[id] || DEFENSE_KINDS.stain; }
export function defenseWavePlan(wave, difficulty = 'standard') {
  const diff = DEFENSE_DIFFICULTY[difficulty] || DEFENSE_DIFFICULTY.standard;
  const base = Math.min(7, 2 + Math.floor(wave / 3));
  const count = Math.max(1, Math.round(base * diff.countScale));
  const thieves = wave < 3 ? 0 : Math.min(count, Math.floor((wave - 2) / 2));
  return { wave, count, thieves, stains: count - thieves };
}
export function defenseIncomingText(d) {
  const inc = d?.incoming;
  if (!inc) return '';
  const side = ['西侧', '东侧', '北侧', '南侧'][inc.side] || '边缘';
  const parts = [];
  if (inc.stains) parts.push(`污渍兽×${inc.stains}`);
  if (inc.thieves) parts.push(`偷染贼×${inc.thieves}`);
  return `下一波从${side}来：${parts.join(' + ')}，冲向订单${(inc.target || 0) + 1}。`;
}
export function defenseGoals(d) {
  return DEFENSE_GOALS.map((goal) => ({
    ...goal,
    done: goal.id === 'integrity' ? (d?.integrity || 0) >= goal.min : (d?.zones || [0, 0, 0]).every((value) => value >= goal.min),
  }));
}
export function defenseGoalText(d) {
  return defenseGoals(d).map((goal) => `${goal.done ? '✅' : '⬜'} ${goal.label}${goal.done ? '' : `（当前${goal.id === 'integrity' ? Math.round(d?.integrity || 0) + '%' : '未达标'}）`}`).join(' · ');
}
export function defenseMarks(d) {
  const zones = d?.zones || [0, 0, 0];
  const lowest = zones.indexOf(Math.min(...zones));
  return zones.map((ratio, index) => {
    if (index === lowest) return { zone: index, kind: 'guard', why: `订单${index + 1} 最低（${ratio}%），先守这块。` };
    const near = (d?.enemies || []).some((enemy) => enemy.target === index && Math.hypot(enemy.x - DEFENSE_ZONES[index].x, enemy.z - DEFENSE_ZONES[index].z) < 9);
    return near ? { zone: index, kind: 'chase', why: `订单${index + 1} 有敌靠近，可以分一个人去追。` } : { zone: index, kind: 'hold', why: `订单${index + 1} 暂时稳，别离开。` };
  });
}
export function defenseCheckRescue(d, previousZones, at) {
  const zones = d?.zones || [];
  const time = Number.isFinite(at) ? at : 0;
  for (let i = 0; i < zones.length; i++) {
    if ((previousZones[i] || 0) < 35 && zones[i] >= 50 && time > 0) {
      d.rescues.push({ zone: i, at: Math.round(time * 10) / 10, from: previousZones[i] });
      d.rescueCount = d.rescues.length;
    }
  }
  return d.rescues;
}
export function defenseZoneCoverage(grid) {
  return DEFENSE_ZONES.map(zone => {
    let total = 0, clean = 0;
    for (let z = zone.z - zone.r; z <= zone.z + zone.r; z++) for (let x = zone.x - zone.r; x <= zone.x + zone.r; x++) if (Math.hypot(x - zone.x, z - zone.z) <= zone.r) { total++; if (ownerAt(grid, x, z)) clean++; }
    return Math.round(clean / Math.max(1, total) * 100);
  });
}
export function defenseCoverage(grid) {
  let total = 0, clean = 0;
  for (const zone of DEFENSE_ZONES) for (let z = zone.z - zone.r; z <= zone.z + zone.r; z++) for (let x = zone.x - zone.r; x <= zone.x + zone.r; x++) {
    if (Math.hypot(x - zone.x, z - zone.z) > zone.r) continue;
    total++; if (ownerAt(grid, x, z)) clean++;
  }
  return Math.round(clean / Math.max(1, total) * 100);
}
export function stepDefense(state, dt) {
  if (state.mode !== 'defense') return;
  const d = (state.defense ||= { integrity: 100, ratio: 100, defeated: 0, wave: 0, nextWave: 8, enemies: [], serial: 0, paintClock: 0 });
  const time = Number.isFinite(state.time) ? state.time : 0;
  const sec = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0));
  const diff = defenseDifficultyOf(state);
  d.kits ||= []; d.patches ||= []; d.rescues ||= []; d.marks ||= [];
  d.kitsUsed ||= 0; d.repairs ||= 0; d.thieved ||= 0;
  d.zoneBest = Array.isArray(d.zoneBest) && d.zoneBest.length === 3 ? d.zoneBest : [0, 0, 0];
  const phase = defensePhaseAt(time);
  d.phase = phase.id; d.phaseName = phase.name; d.phaseHint = phase.hint;
  if (d.phaseSeen !== phase.id) {
    d.phaseSeen = phase.id;
    d.restUntil = time + diff.rest;
    d.nextWave = Math.max(d.nextWave || 0, d.restUntil + 1);
    if (d.kits.length < 2) { const spot = defenseKitSpot(state, d); if (spot) d.kits.push({ id: ++d.serial, x: spot.x, z: spot.z, at: time }); }
  }
  const resting = time < (d.restUntil || 0);
  d.resting = resting;
  if (!resting && time >= (d.nextWave || 0) - 3.5 && !d.incoming) {
    const wave = (d.wave || 0) + 1, plan = defenseWavePlan(wave, diff.id), rng = makeRng(state.seed + wave * 131);
    d.incoming = { wave, side: Math.floor(rng() * 4), target: wave % 3, stains: plan.stains, thieves: plan.thieves, at: time };
  }
  if (time >= (d.nextWave || 0)) {
    const wave = d.wave = (d.wave || 0) + 1;
    d.nextWave = time + diff.waveGap;
    d.incoming = null;
    const plan = defenseWavePlan(wave, diff.id), rng = makeRng(state.seed + wave * 131);
    for (let j = 0; j < plan.count && d.enemies.length < 18; j++) {
      const kind = j < plan.thieves ? 'thief' : 'stain';
      const def = defenseKindOf(kind), side = Math.floor(rng() * 4), k = rng();
      d.enemies.push({
        id: ++d.serial, kind, fly: !!def.fly, hp: def.hp + Math.floor(wave / 8),
        x: side === 0 ? 1 : side === 1 ? FIELD.cols - 1 : 2 + k * (FIELD.cols - 4),
        z: side === 2 ? 1 : side === 3 ? FIELD.rows - 1 : 2 + k * (FIELD.rows - 4),
        target: (wave + j) % 3,
      });
    }
  }
  if (time >= (state.duration || MATCH.duration) - 35 && !d.bossSpawned && d.enemies.length) { d.bossSpawned = true; d.enemies[0].boss = true; d.enemies[0].hp = Math.max(d.enemies[0].hp || 3, 5); }
  const previousZones = (d.zones || [0, 0, 0]).slice();
  const stainTick = (d.paintClock += sec) >= 0.6; if (stainTick) d.paintClock %= 0.6;
  for (const e of d.enemies) {
    const def = defenseKindOf(e.kind);
    const goal = DEFENSE_ZONES[e.target] || DEFENSE_ZONES[0];
    const angle = time * 0.9 + e.id * 2.1;
    const reach = e.kind === 'thief' ? Math.min(2.2, goal.r * 0.4) : Math.min(2.6, goal.r * 0.5);
    const gx = goal.x + Math.cos(angle) * reach, gz = goal.z + Math.sin(angle) * reach;
    const via = e.fly ? null : canyonWaypoint(e, { x: gx, z: gz }, state.effect);
    const tx = via ? via.x : gx, tz = via ? via.z : gz;
    const dx = tx - e.x, dz = tz - e.z, dist = Math.hypot(dx, dz) || 0.0001;
    if (dist > 0.35) {
      const speed = (def.speed + (d.wave || 0) * 0.06) * sec * (resting ? 0.5 : 1);
      const stepX = (dx / dist) * Math.min(dist, speed), stepZ = (dz / dist) * Math.min(dist, speed);
      if (!e.fly && blockedByWrinkle(e.x + stepX, e.z + stepZ, time, state.effect)) {
        e.blocked = (e.blocked || 0) + 1;
        const slide = Math.min(dist, speed) * 0.6;
        if (!blockedByWrinkle(e.x - (dx / dist) * slide, e.z, time, state.effect)) e.x -= (dx / dist) * slide;
        else if (!blockedByWrinkle(e.x, e.z + (dz / dist) * slide, time, state.effect)) e.z += (dz / dist) * slide;
      } else {
        e.x += stepX; e.z += stepZ; e.blocked = 0;
      }
      e.x = Math.max(0.5, Math.min(FIELD.cols - 0.5, e.x)); e.z = Math.max(0.5, Math.min(FIELD.rows - 0.5, e.z));
    }
    if (!stainTick) continue;
    const stamp = Math.round(time * 1000) * 16 + 10;
    if (e.kind === 'thief') {
      if (!via && Math.hypot(gx - e.x, gz - e.z) <= 2.6) { paintBlob(state.grid, e.x, e.z, def.radius, null, null, stamp); d.thieved += 1; d.lastThiefAt = time; }
    } else {
      paintBlob(state.grid, e.x, e.z, def.radius, null, null, stamp);
    }
  }
  const players = state.players || [];
  for (const kit of d.kits.slice()) {
    if (time - (kit.at || 0) > 60) { d.kits.splice(d.kits.indexOf(kit), 1); continue; }
    const near = players.some((p) => Math.hypot((p.x || 0) - kit.x, (p.z || 0) - kit.z) < 1.8);
    if (!near) continue;
    d.kits.splice(d.kits.indexOf(kit), 1);
    d.kitsUsed += 1;
    d.integrity = Math.min(100, (d.integrity || 0) + 8 * diff.supply);
    for (let z = Math.floor(kit.z - 3); z <= kit.z + 3; z++) for (let x = Math.floor(kit.x - 3); x <= kit.x + 3; x++) if (Math.hypot(x - kit.x, z - kit.z) <= 3) paintBlob(state.grid, x, z, 0.5, 0, null, Math.round(time * 1000) * 16 + 10);
    d.lastKitAt = time;
  }
  if (d.patches.length === 0 && players.length && time > 8 && time - (d.lastPatchAt || -99) > 18) {
    const spot = defenseKitSpot(state, d);
    if (spot) d.patches.push({ id: ++d.serial, x: spot.x, z: spot.z, at: time });
  }
  for (const patch of d.patches.slice()) {
    const near = players.find((p) => (p.ink || 0) >= 15 && Math.hypot((p.x || 0) - patch.x, (p.z || 0) - patch.z) < 2.2);
    if (!near) continue;
    d.patches.splice(d.patches.indexOf(patch), 1);
    near.ink -= 15;
    d.repairs += 1;
    d.integrity = Math.min(100, (d.integrity || 0) + 5);
    d.lastPatchAt = time;
    for (let z = Math.floor(patch.z - 2.5); z <= patch.z + 2.5; z++) for (let x = Math.floor(patch.x - 2.5); x <= patch.x + 2.5; x++) if (Math.hypot(x - patch.x, z - patch.z) <= 2.5) paintBlob(state.grid, x, z, 0.5, near.i || 1, null, Math.round(time * 1000) * 16 + 10);
    d.patchAt = time;
  }
  d.ratio = defenseCoverage(state.grid);
  d.zones = defenseZoneCoverage(state.grid);
  for (let i = 0; i < 3; i++) d.zoneBest[i] = Math.max(d.zoneBest[i], d.zones[i]);
  d.integrity = Math.max(0, Math.min(100, (d.integrity || 0) + (d.ratio >= 65 ? diff.heal : -(65 - d.ratio) * 0.085) * sec));
  d.goals = defenseGoals(d);
  d.goalText = defenseGoalText(d);
  defenseCheckRescue(d, previousZones, time);
  d.marks = defenseMarks(d);
  d.incomingText = defenseIncomingText(d);
  d.warning = (state.duration || MATCH.duration) - time <= 20 ? defenseGoalText(d) : '';
}
function defenseKitSpot(state, d) {
  const time = Number.isFinite(state?.time) ? state.time : 0;
  for (const zone of DEFENSE_ZONES) {
    for (const [ox, oz] of [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) {
      const x = zone.x + ox, z = zone.z + oz;
      if (blockedByWrinkle(x, z, time, state?.effect)) continue;
      if ((d?.kits || []).some((kit) => Math.hypot(kit.x - x, kit.z - z) < 2)) continue;
      if ((d?.patches || []).some((patch) => Math.hypot(patch.x - x, patch.z - z) < 2)) continue;
      return { x, z };
    }
  }
  return null;
}

bindStepDefense(stepDefense);

// ——— 信号、个人技能与 AI ———
export const PINGS = Object.freeze({
  paint: { id: 'paint', key: 'Z', icon: '🎨', label: '这里需要颜色', color: '#ff8fb1' },
  bridge: { id: 'bridge', key: 'X', icon: '🌉', label: '一起过河', color: '#7fc7ff' },
  guard: { id: 'guard', key: 'C', icon: '🛡️', label: '守这里', color: '#ffd166' },
});
export const PING_COOLDOWN = 2.2;
export const PING_LIFE = 2.6;

export const SKILL = Object.freeze({
  id: 'surge', name: '奇想涌动', max: 100, gainPerCell: 0.45,
  duration: 3, rangeMul: 1.4, inkBack: 0.75, cooldownMul: 0.6,
});

export const PRACTICE_STEPS = Object.freeze([
  { id: 'move', name: '移动喷染', bots: 0, duration: 60, terrainLayout: 'flat', note: '先学会走和喷' },
  { id: 'terrain', name: '跨越机关', bots: 0, duration: 90, terrainLayout: 'forked', machineOpenAt: 0, note: '按住拉骑上拉链头合拢裂谷，踩大纽扣飞到对岸' },
  { id: 'rival', name: '覆盖对手', bots: 1, botLevel: 'easy', duration: 90, terrainLayout: 'flat', note: '一个轻松对手，试着抢它的颜色' },
  { id: 'full', name: '完整一局', bots: 2, duration: 180, note: '正常的三分钟比赛' },
]);

export const BOT_LEVELS = Object.freeze({
  easy: { id: 'easy', name: '轻松', think: 0.85, cands: 5, rival: 0, chase: false, swap: false },
  normal: { id: 'normal', name: '普通', think: 0.45, cands: 8, rival: 1.2, chase: true, swap: true },
});

export function botThink(state, p, dt, rng, level = 'normal') {
  const cfg = BOT_LEVELS[level] || BOT_LEVELS.normal;
  const easy = cfg.id === 'easy';
  const theme = state?.mapTheme || state?.effect?.mapTheme || 'canyon';
  p.bot = p.bot || { goal: null, think: 0 };
  const b = p.bot;
  b.think -= dt;
  if (b.think <= 0 || !b.goal) {
    b.think = cfg.think;
    const r = rng || makeRng(hash32((state.time * 60 | 0) + p.i * 977));
    const mineArea = p.area || 0;
    const leaderArea = Array.isArray(state.players) ? Math.max(0, ...state.players.filter((q) => q.i !== p.i).map((q) => q.area || 0)) : 0;
    const behind = leaderArea > mineArea + 40;
    const rivalWeight = easy ? 0 : behind ? cfg.rival * 1.6 : cfg.rival;
    let best = { x: FIELD.cols / 2, z: FIELD.rows / 2 }, bestScore = -Infinity;
    for (let k = 0; k < cfg.cands; k++) {
      const gx = 4 + r() * (FIELD.cols - 8), gz = 4 + r() * (FIELD.rows - 8);
      if (theme !== 'canyon' && blockedByWrinkle(gx, gz, state.time || 0, state.effect)) continue;
      let score = 0;
      for (let dz = -3; dz <= 3; dz += 3) for (let dx = -3; dx <= 3; dx += 3) {
        const o = ownerAt(state.grid, gx + dx, gz + dz);
        const sameTeam = o === p.i || (p.team && state.effect?.teams?.[o] === p.team);
        if (o === 0) score += 2; else if (!sameTeam && o > 0) score += rivalWeight;
      }
      score -= Math.hypot(gx - p.x, gz - p.z) * 0.055;
      if (score > bestScore) { bestScore = score; best = { x: gx, z: gz }; }
    }
    b.goal = best;
    const zip = state.effect?.zip;
    if (b.mech && ((state.time || 0) > b.mech.until || !botMechValid(state, b.mech, p))) b.mech = null;
    if (b.mech) b.goal = { x: b.mech.x, z: b.mech.z };
    else if (cfg.chase && theme !== 'canyon' && state.effect?.mech && !p.task && (state.time || 0) >= machinesOpenAt(state) && (state.time || 0) >= (b.mechNext || 0) && state.mode !== 'pattern' && r() < 0.12) {
      b.mech = botPickMech(state, p, r);
      if (b.mech) {
        b.mech.until = (state.time || 0) + 8;
        b.mechNext = (state.time || 0) + 16;
        b.goal = { x: b.mech.x, z: b.mech.z };
      }
    }
    if (b.zipGoal && (b.zipGoal.by || b.zipGoal.ready > (state.time || 0))) b.zipGoal = null;
    if (b.zipGoal) b.goal = { x: b.zipGoal.x, z: CANYON.z + (p.z < CANYON.z ? -1.8 : 1.8) };
    else if (cfg.chase && zip && (state.time || 0) >= machinesOpenAt(state) && state.mode !== 'pattern' && r() < 0.06) {
      for (const s of zip.sliders) {
        if (s.by || s.ready > (state.time || 0) || Math.hypot(s.x - p.x, CANYON.z - p.z) > 12) continue;
        const open = zip.teeth.filter((t) => t !== p.i).length;
        if (open >= 10) { b.zipGoal = s; b.goal = { x: s.x, z: CANYON.z + (p.z < CANYON.z ? -1.8 : 1.8) }; break; }
      }
    }
    if (!b.zipGoal && cfg.chase && (!p.team || p.team === 1) && Array.isArray(state.items) && state.items.length) {
      for (const it of state.items) {
        if ((it.z - 22) * (p.z - 22) > 0 && Math.hypot(it.x - p.x, it.z - p.z) < 9.5) {
          b.goal = { x: it.x, z: it.z };
          break;
        }
      }
    }
    if (cfg.swap) {
      const def = TOOLS[p.tool];
      if (def.id !== 'bubble' && Math.hypot((b.goal?.x ?? p.x) - p.x, (b.goal?.z ?? p.z) - p.z) > (p.team === 1 ? 6 : 8) && r() < (p.team === 1 ? 0.6 : 0.25)) p.tool = 'roller';
      if (def.id === 'roller' && r() < (p.team === 1 ? 0.1 : 0.25)) p.tool = 'spray';
    }
  }
  const g = b.goal || { x: FIELD.cols / 2, z: FIELD.rows / 2 };
  const dx = g.x - p.x, dz = g.z - p.z, dist = Math.hypot(dx, dz);
  if (p.tool === 'stamp') p.tool = b.prevTool || 'spray';
  if (!easy && dyeFinale(state.mode, state.time, state.duration) && !(p.stampCd > 0) && dist < 6) {
    b.prevTool = p.tool; p.tool = 'stamp';
  }
  const tool = TOOLS[p.tool];
  botItemAndZip(state, p, b, g, dist, easy);
  let via = canyonWaypoint(p, g, state.effect);
  if (via && !easy && !state.effect?.flat && theme === 'canyon' && !((p.buttonCd || 0) > (state.time || 0))) {
    const walk = Math.hypot(via.x - p.x, via.z - p.z) + Math.hypot(via.x - g.x, via.z - g.z);
    for (const [bx, bz] of CANYON_BUTTONS) {
      if ((bz - CANYON.z) * (p.z - CANYON.z) <= 0) continue;
      const landZ = bz + (bz < CANYON.z ? 1 : -1) * BUTTON.hop;
      if (Math.hypot(bx - p.x, bz - p.z) + Math.hypot(bx - g.x, landZ - g.z) < walk - 10) via = { x: bx, z: bz };
    }
  }
  const wx = via ? via.x - p.x : dx, wz = via ? via.z - p.z : dz, wd = Math.hypot(wx, wz);
  p.input.mx = wd > 0.8 ? wx / wd : via ? wx / Math.max(wd, 0.001) : 0;
  p.input.mz = wd > 0.8 ? wz / wd : via ? wz / Math.max(wd, 0.001) : 0;
  if (theme !== 'canyon' && (p.input.mx || p.input.mz)) {
    const nowT = state.time || 0;
    if (blockedByWrinkle(p.x + p.input.mx * 1.15, p.z + p.input.mz * 1.15, nowT, state.effect)) {
      const baseAng = Math.atan2(p.input.mz, p.input.mx);
      const side = (p.i % 2 === 0 ? 1 : -1);
      for (const delta of [0.85 * side, -0.85 * side, 1.45 * side, -1.45 * side, 2.1 * side, -2.1 * side]) {
        const testAng = baseAng + delta;
        const tx = Math.cos(testAng), tz = Math.sin(testAng);
        if (!blockedByWrinkle(p.x + tx * 1.25, p.z + tz * 1.25, nowT, state.effect)) {
          p.input.mx = tx; p.input.mz = tz; break;
        }
      }
    }
  }
  p.input.aim = b.throwAim || null;
  b.throwAim = null;
  if (dist > 0.6) p.a = Math.atan2(dz, dx);
  p.input.paint = dist < tool.range + 2.4;
  if (p.input.paint && p.tool === 'bubble') p.input.aim = p.input.aim || { a: Math.atan2(dz, dx) };
  if (p.ride != null || p.task?.kind === 'crank' || p.task?.kind === 'hanger') p.input.mx = p.input.mz = 0;
  if (b.mech?.kind === 'charge') {
    const pad = state.effect.mech.pads[b.mech.id], [sx, sz] = SPONGE_PADS[b.mech.id], d = Math.hypot(sx - p.x, sz - p.z);
    if (pad.c >= 1 && pad.by === p.i) b.mech = { kind: 'stomp', id: b.mech.id, x: sx, z: sz, until: (state.time || 0) + 4 };
    else if (d < 4.6) {
      p.input.mx = p.input.mz = 0;
      p.a = Math.atan2(sz - p.z, sx - p.x);
      p.input.paint = true;
      p.input.aim = { a: p.a, d: Math.max(0.5, d) };
    }
  }
  return p.input;
}

function botMechValid(state, m, p) {
  const mech = state.effect?.mech, time = state.time || 0;
  if (!mech) return false;
  if (m.kind === 'crank') return !mech.crank.by && mech.crank.ready <= time;
  if (m.kind === 'hanger') return !mech.lines[m.id].by && mech.lines[m.id].ready <= time;
  if (m.kind === 'yarn') return mech.towers[m.id] <= time;
  if (m.kind === 'iron') { const iron = mech.irons[m.id]; m.x = iron.x; m.z = iron.z + (iron.z < 22 ? 1.8 : -1.8); return !iron.by && iron.ready <= time; }
  if (m.kind === 'charge') return mech.pads[m.id].ready <= time;
  if (m.kind === 'stomp') return mech.pads[m.id].c >= 1 && mech.pads[m.id].by === p.i;
  return false;
}
function botPickMech(state, p) {
  const mech = state.effect.mech, time = state.time || 0, near = (x, z, d) => Math.hypot(x - p.x, z - p.z) <= d;
  if (mech.crank) {
    if (mech.crank.by || mech.crank.ready > time || !near(CRANK.x, CRANK.z, 15)) return null;
    return { kind: 'crank', x: CRANK.x + (p.x < 32 ? -2.4 : 2.4), z: CRANK.z };
  }
  if (mech.lines) {
    for (let id = 0; id < mech.lines.length; id++) {
      const line = mech.lines[id];
      if (line.by || line.ready > time) continue;
      for (const [x, z] of lineEnds(ZIPLINE_ROUTES[id])) if (near(x, z, 11)) return { kind: 'hanger', id, x, z };
    }
    const i = ZIPLINE_TOWERS.findIndex((_, k) => { const [x, z] = yarnSpot(k); return mech.towers[k] <= time && near(x, z, 11); });
    if (i >= 0) { const [x, z] = yarnSpot(i); return { kind: 'yarn', id: i, x, z }; }
    return null;
  }
  if (mech.irons) {
    const id = mech.irons.findIndex((iron) => !iron.by && iron.ready <= time && near(iron.x, iron.z, 12));
    if (id < 0) return null;
    return { kind: 'iron', id, x: mech.irons[id].x, z: mech.irons[id].z + (mech.irons[id].z < 22 ? 1.8 : -1.8) };
  }
  if (mech.pads) {
    const id = mech.pads.findIndex((pad, k) => pad.ready <= time && near(SPONGE_PADS[k][0], SPONGE_PADS[k][1], 14));
    if (id < 0) return null;
    const [x, z] = SPONGE_PADS[id], d = Math.hypot(x - p.x, z - p.z) || 1;
    if (mech.pads[id].c >= 1 && mech.pads[id].by === p.i) return { kind: 'stomp', id, x, z };
    return { kind: 'charge', id, x: x + ((p.x - x) / d) * 3.4, z: z + ((p.z - z) / d) * 3.4 };
  }
  return null;
}
function botItemAndZip(state, p, b, g, dist, easy) {
  const time = state.time || 0;
  p.input.interact = false;
  if (p.ride != null) { p.input.interact = time < (b.rideUntil || 0); return; }
  if (p.task) { p.input.interact = p.task.kind === 'crank' && time - p.task.at < (b.holdFor || 1.5); return; }
  if (b.mech && b.mech.kind !== 'charge' && b.mech.kind !== 'stomp' && Math.hypot(b.mech.x - p.x, b.mech.z - p.z) <= 1.8) {
    p.input.interact = true; b.holdFor = 1.2 + (p.i % 3) * 0.7; b.mech = null;
  }
  if (b.zipGoal) {
    const s = b.zipGoal;
    if (s.by || s.ready > time) b.zipGoal = null;
    else if (Math.hypot(s.x - p.x, CANYON.z - p.z) <= ZIP.reach - 0.3) { p.input.interact = true; b.rideUntil = time + 2.5 + (p.i % 3); b.zipGoal = null; }
  }
  p.input.item = false;
  if (!p.item) { b.itemAt = 0; return; }
  b.itemAt ||= time + (easy ? 3 : 1);
  if (time < b.itemAt) return;
  if (p.item === 'bomb') {
    if (!b.aiming) { b.aiming = time + 0.25; p.input.item = true; }
    else if (time < b.aiming) p.input.item = true;
    else { b.aiming = 0; b.itemAt = 0; b.throwAim = { a: Math.atan2(g.z - p.z, g.x - p.x), d: Math.min(ITEMS.bomb.max, Math.max(ITEMS.bomb.min, dist)) }; }
    return;
  }
  const useNow = p.item === 'boot' ? dist > 7 : p.item === 'star' ? dist < 12 : (ownerAt(state.grid, p.x, p.z) > 0 && ownerAt(state.grid, p.x, p.z) !== p.i) || p.mess > 0;
  if (useNow) { p.input.item = !p.itemHeld; if (p.input.item) b.itemAt = time + 1.2; }
}

// ——— 作品：把最终布料压成 16×12 色号，存档里只存这 192 个字符 ———
export const THUMB = Object.freeze({ cols: 16, rows: 12 });
export function compressThumb(grid) {
  let out = '';
  for (let bz = 0; bz < THUMB.rows; bz++) {
    const z0 = Math.floor((bz * FIELD.rows) / THUMB.rows), z1 = Math.floor(((bz + 1) * FIELD.rows) / THUMB.rows);
    for (let bx = 0; bx < THUMB.cols; bx++) {
      const x0 = Math.floor((bx * FIELD.cols) / THUMB.cols), x1 = Math.floor(((bx + 1) * FIELD.cols) / THUMB.cols);
      const tally = new Int32Array(MATCH.maxPlayers + 1);
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) tally[grid.own[z * FIELD.cols + x]]++;
      let best = 0, n = 0;
      for (let c = 0; c <= MATCH.maxPlayers; c++) if (tally[c] > n) { n = tally[c]; best = c; }
      out += String(best);
    }
  }
  return out;
}
export function expandThumb(thumb) {
  const out = new Uint8Array(THUMB.cols * THUMB.rows);
  for (let i = 0; i < out.length; i++) out[i] = thumb && thumb[i] >= '0' && thumb[i] <= '8' ? Number(thumb[i]) : 0;
  return out;
}

// ——— 存档 ———
export const DYE_VERSION = 1;
export const CLOTH_LIMIT = 24;
export function createDyeState() {
  return {
    v: DYE_VERSION,
    plays: 0, wins: 0, bestArea: 0, totalArea: 0,
    messes: 0, cats: 0, stamps: 0, rainbow: 0, cloths: 0,
    streak: 0, bestStreak: 0,
    clothsList: [],
    settledRounds: [],
    dressPrints: {},
    collectionRewards: [],
    exhibition: { day: '', score: 0, entry: null, pins: [], countedDay: '', week: '' },
    daily: { day: '', pattern: '', cleared: false, best: 0 },
    tutorial: 0,
  };
}

export function normalizeDyeState(raw) {
  const f = createDyeState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return f;
  const next = { ...f, ...raw };
  next.v = DYE_VERSION;
  for (const k of ['plays', 'wins', 'bestArea', 'totalArea', 'messes', 'cats', 'stamps', 'rainbow', 'cloths', 'streak', 'bestStreak', 'tutorial']) {
    next[k] = Number.isFinite(raw[k]) && raw[k] >= 0 ? Math.floor(raw[k]) : f[k];
  }
  const daily = raw.daily && typeof raw.daily === 'object' && !Array.isArray(raw.daily) ? raw.daily : {};
  next.daily = {
    day: typeof daily.day === 'string' && daily.day.length <= 12 ? daily.day : '',
    pattern: typeof daily.pattern === 'string' && daily.pattern.length <= 16 ? daily.pattern : '',
    cleared: daily.cleared === true,
    best: Number.isFinite(daily.best) && daily.best >= 0 && daily.best <= 100 ? Math.round(daily.best) : 0,
  };
  next.clothsList = Array.isArray(raw.clothsList) ? raw.clothsList.filter((c) => c && typeof c === 'object' && typeof c.thumb === 'string').slice(0, CLOTH_LIMIT).map((c) => {
    const item = { ...c };
    if (item.name !== undefined) {
      if (typeof item.name === 'string' && item.name.trim()) item.name = item.name.trim().slice(0, 40);
      else delete item.name;
    }
    if (item.gifted !== undefined) item.gifted = item.gifted === true;
    return item;
  }) : [];
  next.settledRounds = Array.isArray(raw.settledRounds) ? [...new Set(raw.settledRounds.filter(v => typeof v === 'string' && v.length > 0 && v.length <= 80))].slice(-64) : [];
  next.dressPrints = {};
  const exhibit = raw.exhibition;
  if (exhibit && typeof exhibit === 'object' && !Array.isArray(exhibit)) {
    next.exhibition = {
      day: typeof exhibit.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(exhibit.day) ? exhibit.day : '',
      score: Number.isSafeInteger(exhibit.score) && exhibit.score >= 0 && exhibit.score <= 100 ? exhibit.score : 0,
      entry: validExhibitionEntry(exhibit.entry) ? { ...exhibit.entry } : null,
      pins: Array.isArray(exhibit.pins) ? exhibit.pins.filter(validExhibitionEntry).slice(0, 3).map(e => ({ ...e })) : [],
      countedDay: typeof exhibit.countedDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(exhibit.countedDay) ? exhibit.countedDay : '',
      week: typeof exhibit.week === 'string' && /^\d{4}-W\d{2}$/.test(exhibit.week) ? exhibit.week : '',
    };
  }
  next.collectionRewards = Array.isArray(raw.collectionRewards) ? [...new Set(raw.collectionRewards.filter(id => DYE_COLLECTION_REWARDS.some(r => r.id === id)))] : [];
  if (raw.dressPrints && typeof raw.dressPrints === 'object' && !Array.isArray(raw.dressPrints)) for (const [id, p] of Object.entries(raw.dressPrints).slice(0, 400)) {
    if (/^d_[a-zA-Z0-9_-]{1,48}$/.test(id) && p && typeof p.thumb === 'string' && /^[0-8]{192}$/.test(p.thumb)) next.dressPrints[id] = { thumb: p.thumb, name: typeof p.name === 'string' ? p.name.slice(0, 40) : '染坊印花' };
  }
  next.cloths = next.clothsList.length;
  return next;
}

export function validateDyeState(d) {
  const dye = d?.dye;
  if (dye === undefined) return [];
  const errors = [];
  if (!dye || typeof dye !== 'object' || Array.isArray(dye)) return ['奇想染坊记录应为对象'];
  if (dye.v !== undefined && dye.v !== DYE_VERSION) errors.push('奇想染坊记录版本不支持');
  for (const k of ['plays', 'wins', 'bestArea', 'totalArea', 'messes', 'cats', 'stamps', 'rainbow', 'cloths', 'streak', 'bestStreak', 'tutorial']) {
    if (dye[k] === undefined) continue;
    if (!Number.isSafeInteger(dye[k]) || dye[k] < 0) errors.push(`奇想染坊记录 ${k} 无效`);
  }
  if (dye.bestArea !== undefined && dye.bestArea > 100) errors.push('奇想染坊最佳占比超出范围');
  if (dye.exhibition !== undefined) {
    const e = dye.exhibition;
    if (!e || typeof e !== 'object' || Array.isArray(e) || typeof e.day !== 'string' || (e.day !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(e.day)) || !Number.isSafeInteger(e.score) || e.score < 0 || e.score > 100 || (e.entry !== null && !validExhibitionEntry(e.entry)) || !Array.isArray(e.pins) || e.pins.length > 3 || e.pins.some(p => !validExhibitionEntry(p))) errors.push('布艺展台记录无效');
    else if (e.entry && e.score !== exhibitionScore(e.entry.thumb, e.day).score) errors.push('布艺展台分数与作品不一致');
    if (e?.countedDay !== undefined && (typeof e.countedDay !== 'string' || (e.countedDay !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(e.countedDay)))) errors.push('布艺展参展日期无效');
    if (e?.week !== undefined && (typeof e.week !== 'string' || (e.week !== '' && !/^\d{4}-W\d{2}$/.test(e.week)))) errors.push('布艺展周键无效');
  }
  if (dye.dressPrints !== undefined) {
    const prints = dye.dressPrints;
    if (!prints || typeof prints !== 'object' || Array.isArray(prints) || Object.keys(prints).length > 400) errors.push('服装印花列表无效');
    else for (const [id, p] of Object.entries(prints)) if (!/^d_[a-zA-Z0-9_-]{1,48}$/.test(id) || !p || typeof p !== 'object' || typeof p.thumb !== 'string' || !/^[0-8]{192}$/.test(p.thumb) || typeof p.name !== 'string' || p.name.length > 40) errors.push('服装印花无效');
  }
  if (dye.collectionRewards !== undefined && (!Array.isArray(dye.collectionRewards) || dye.collectionRewards.length > DYE_COLLECTION_REWARDS.length || new Set(dye.collectionRewards).size !== dye.collectionRewards.length || dye.collectionRewards.some(id => !DYE_COLLECTION_REWARDS.some(r => r.id === id)))) errors.push('布料收藏奖励记录无效');
  if (dye.settledRounds !== undefined && (!Array.isArray(dye.settledRounds) || dye.settledRounds.length > 64 ||
      dye.settledRounds.some(v => typeof v !== 'string' || !v || v.length > 80) ||
      new Set(dye.settledRounds).size !== dye.settledRounds.length)) errors.push('染坊结算回执无效');
  if (dye.clothsList !== undefined) {
    if (!Array.isArray(dye.clothsList) || dye.clothsList.length > CLOTH_LIMIT) errors.push('布料作品数量超出上限');
    else dye.clothsList.forEach((c, i) => {
      const at = `dye.clothsList[${i}]`;
      if (!c || typeof c !== 'object') { errors.push(`${at} 应为对象`); return; }
      if (typeof c.thumb !== 'string' || c.thumb.length !== THUMB.cols * THUMB.rows || !/^[0-8]+$/.test(c.thumb)) errors.push(`${at}.thumb 无效`);
      if (c.id !== undefined && (typeof c.id !== 'string' || c.id.length > 64)) errors.push(`${at}.id 无效`);
      if (c.round !== undefined && (typeof c.round !== 'string' || !c.round || c.round.length > 80)) errors.push(`${at}.round 无效`);
      if (c.at !== undefined && (!Number.isFinite(c.at) || c.at < 0)) errors.push(`${at}.at 无效`);
      if (c.name !== undefined && (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 40)) errors.push(`${at}.name 无效`);
      if (c.observed !== undefined && typeof c.observed !== 'boolean') errors.push(`${at}.observed 无效`);
      if (c.gifted !== undefined && typeof c.gifted !== 'boolean') errors.push(`${at}.gifted 无效`);
      if (c.mode !== undefined && !Object.hasOwn(DYE_MODES, c.mode)) errors.push(`${at}.mode 无效`);
      if (c.pattern !== undefined && !Object.hasOwn(PATTERNS, c.pattern)) errors.push(`${at}.pattern 无效`);
      if (c.patternRatio !== undefined && (!Number.isSafeInteger(c.patternRatio) || c.patternRatio < 0 || c.patternRatio > 100)) errors.push(`${at}.patternRatio 无效`);
      if (c.defense !== undefined) {
        const d = c.defense;
        if (!d || typeof d !== 'object' || !Number.isSafeInteger(d.integrity) || d.integrity < 0 || d.integrity > 100 || !Number.isSafeInteger(d.ratio) || d.ratio < 0 || d.ratio > 100 || !Number.isSafeInteger(d.defeated) || d.defeated < 0 || d.defeated > 1000 || typeof d.cleared !== 'boolean' || !Array.isArray(d.zones) || d.zones.length !== 3 || d.zones.some(n => !Number.isSafeInteger(n) || n < 0 || n > 100)) errors.push(`${at}.defense 无效`);
      }
      if (c.players !== undefined) {
        if (!Array.isArray(c.players) || c.players.length > MATCH.maxPlayers) errors.push(`${at}.players 超出上限`);
        else c.players.forEach((p, j) => {
          if (!p || typeof p.name !== 'string' || p.name.length > 12) errors.push(`${at}.players[${j}].name 无效`);
          if (!Number.isSafeInteger(p.color) || p.color < 1 || p.color > MATCH.maxPlayers) errors.push(`${at}.players[${j}].color 无效`);
          if (p.area !== undefined && (!Number.isSafeInteger(p.area) || p.area < 0)) errors.push(`${at}.players[${j}].area 无效`);
          if (p.team !== undefined && (!Number.isSafeInteger(p.team) || p.team < 0 || p.team > 2)) errors.push(`${at}.players[${j}].team 无效`);
        });
      }
      if (c.scores !== undefined) {
        if (!Array.isArray(c.scores) || c.scores.length > MATCH.maxPlayers) errors.push(`${at}.scores 超出上限`);
        else c.scores.forEach((n, j) => { if (!Number.isSafeInteger(n) || n < 0 || n > FIELD.cols * FIELD.rows) errors.push(`${at}.scores[${j}] 无效`); });
      }
      if (c.day !== undefined && (typeof c.day !== 'string' || c.day.length > 12)) errors.push(`${at}.day 无效`);
    });
  }
  if (dye.daily !== undefined) {
    const day = dye.daily;
    if (!day || typeof day !== 'object' || Array.isArray(day)) errors.push('dye.daily 应为对象');
    else {
      if (day.day !== undefined && (typeof day.day !== 'string' || day.day.length > 12)) errors.push('dye.daily.day 无效');
      if (day.pattern !== undefined && (typeof day.pattern !== 'string' || day.pattern.length > 16)) errors.push('dye.daily.pattern 无效');
      if (day.cleared !== undefined && typeof day.cleared !== 'boolean') errors.push('dye.daily.cleared 无效');
      if (day.best !== undefined && (!Number.isSafeInteger(day.best) || day.best < 0 || day.best > 100)) errors.push('dye.daily.best 无效');
    }
  }
  return errors;
}

// ——— 印花挑战（合作模式）图案 ———
export const PATTERN_GROUPS = Object.freeze({
  town: Object.freeze(['flower', 'star', 'cat']),
  festival: Object.freeze(['lantern', 'moon', 'gift']),
  scenery: Object.freeze(['house', 'wave', 'windmill']),
});
export const PATTERNS = Object.freeze({
  flower: { id: 'flower', name: '大花朵', icon: '🌼', size: 'small', cells: [[7, 3], [8, 2], [9, 3], [6, 5], [10, 5], [7, 7], [9, 7], [8, 8], [8, 5]] },
  star: { id: 'star', name: '星星', icon: '⭐', size: 'small', cells: [[8, 2], [8, 3], [7, 4], [8, 4], [9, 4], [8, 5], [6, 6], [8, 6], [10, 6], [7, 7], [9, 7], [8, 8]] },
  cat: { id: 'cat', name: '大喵', icon: '🐱', size: 'small', cells: [[5, 4], [6, 3], [10, 3], [11, 4], [7, 5], [9, 5], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6], [6, 7], [10, 7]] },
  lantern: { id: 'lantern', name: '花灯', icon: '🏮', size: 'small', cells: [[8, 2], [7, 3], [8, 3], [9, 3], [8, 4], [8, 5], [7, 6], [8, 6], [9, 6], [8, 7]] },
  moon: { id: 'moon', name: '月牙', icon: '🌙', size: 'small', cells: [[9, 2], [8, 3], [7, 4], [7, 5], [7, 6], [7, 7], [8, 8], [9, 8]] },
  gift: { id: 'gift', name: '礼物盒', icon: '🎁', size: 'small', cells: [[8, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [7, 5], [9, 5], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6]] },
  house: {
    id: 'house', name: '小屋', icon: '🏠', size: 'large',
    cells: [[8, 2], [7, 3], [8, 3], [9, 3], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [6, 5], [7, 5], [9, 5], [10, 5], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6], [6, 7], [10, 7]],
  },
  wave: {
    id: 'wave', name: '海浪', icon: '🌊', size: 'large',
    cells: [[5, 5], [6, 5], [7, 4], [8, 4], [9, 5], [10, 5], [11, 5], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6], [5, 7], [6, 7], [9, 7], [10, 7], [11, 7]],
  },
  windmill: {
    id: 'windmill', name: '风车', icon: '🌾', size: 'large',
    cells: [[8, 2], [8, 3], [8, 4], [8, 5], [8, 6], [8, 7], [7, 4], [6, 3], [5, 2], [9, 4], [10, 3], [11, 2], [7, 7], [6, 8], [9, 7], [10, 8]],
  },
});
export const PATTERN_ORDER = Object.freeze(Object.keys(PATTERNS));
export function patternIds(group) { return group && PATTERN_GROUPS[group] ? [...PATTERN_GROUPS[group]] : [...PATTERN_ORDER]; }
export function patternById(id) { return PATTERNS[id] || PATTERNS.flower; }
export function patternGroupOf(id) { return Object.keys(PATTERN_GROUPS).find((group) => PATTERN_GROUPS[group].includes(id)) || 'town'; }
export function patternScore(thumb, pattern = PATTERNS.flower) {
  const cells = expandThumb(thumb);
  let hit = 0, painted = 0;
  const target = patternById(pattern?.id);
  const set = new Set(target.cells.map(([x, z]) => z * THUMB.cols + x));
  for (let i = 0; i < cells.length; i++) {
    if (cells[i]) painted++;
    if (set.has(i) && cells[i]) hit++;
  }
  const extra = painted - hit;
  const perCell = target.cells.map(([x, z]) => ({ x, z, index: z * THUMB.cols + x, filled: !!cells[z * THUMB.cols + x] }));
  const missingCells = perCell.filter((cell) => !cell.filled).map(({ x, z, index }) => ({ x, z, index }));
  const extraCells = [];
  for (let i = 0; i < cells.length; i++) if (cells[i] && !set.has(i)) extraCells.push({ x: i % THUMB.cols, z: Math.floor(i / THUMB.cols), index: i });
  return { hit, painted, extra, missed: set.size - hit, target: set.size,
    ratio: Math.round((hit / Math.max(1, set.size + extra)) * 100),
    coverage: Math.round((hit / Math.max(1, set.size)) * 100), perCell, missingCells, extraCells };
}
export function patternCellCoverage(grid, pattern) {
  const target = patternById(pattern?.id);
  return target.cells.map(([x, z]) => {
    const x0 = Math.floor(x * FIELD.cols / THUMB.cols), x1 = Math.ceil((x + 1) * FIELD.cols / THUMB.cols);
    const z0 = Math.floor(z * FIELD.rows / THUMB.rows), z1 = Math.ceil((z + 1) * FIELD.rows / THUMB.rows);
    let total = 0, owned = 0;
    for (let gz = z0; gz < z1; gz++) for (let gx = x0; gx < x1; gx++) { total++; if (grid.own[gz * FIELD.cols + gx]) owned++; }
    const cover = total ? Math.round((owned / total) * 100) : 0;
    return { x, z, cover, done: cover >= 60 };
  });
}
export function dailyPattern(dayKey) {
  const day = String(dayKey);
  const groups = Object.keys(PATTERN_GROUPS);
  const weekIndex = Math.floor(hash32(day) / 7) % groups.length;
  const ids = patternIds(groups[weekIndex]);
  const seed = hash32([...day].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7));
  return PATTERNS[ids[seed % ids.length]];
}

// ——— 第 9 组「合作印花」切片 ———
export const PATTERN_TOOLS = Object.freeze({
  spray: { id: 'spray', name: '喷壶', radius: 1, ink: 2, hint: '面积大，适合铺底' },
  brush: { id: 'brush', name: '细笔', radius: 0.55, ink: 1, hint: '收边细，适合补轮廓' },
  eraser: { id: 'eraser', name: '擦除笔', radius: 0.8, ink: 1, hint: '只擦掉自己多涂的格子' },
});
export const PATTERN_TOOL_ORDER = Object.freeze(['spray', 'brush', 'eraser']);
export function patternTool(id) { return PATTERN_TOOLS[id] || PATTERN_TOOLS.spray; }
export const PATTERN_ROLES = Object.freeze([
  { id: 'free', name: '自由补色', hint: '整张布都能涂' },
  { id: 'left', name: '左半边', hint: '只负责左半边，右半边交给居民' },
  { id: 'right', name: '右半边', hint: '只负责右半边，左半边交给居民' },
]);
export function patternRole(id) { return PATTERN_ROLES.find((role) => role.id === id) || PATTERN_ROLES[0]; }
export function roleAllows(role, x) {
  if (role === 'left') return x < FIELD.cols / 2;
  if (role === 'right') return x >= FIELD.cols / 2;
  return true;
}
export const PATTERN_MODES = Object.freeze({
  challenge: { id: 'challenge', name: '每日挑战', seconds: 120, reward: true, hint: '计 120 秒，领取每日达标与噗灵' },
  practice: { id: 'practice', name: '无计时练习', seconds: 0, reward: false, hint: '不计时、不领奖，练熟图案再来挑战' },
  delayed: { id: 'delayed', name: '延时挑战', seconds: 180, reward: true, hint: '180 秒，达标奖励照旧' },
});
export function patternMode(id) { return PATTERN_MODES[id] || PATTERN_MODES.challenge; }
export const PATTERN_GOAL = 60;
export function patternGoal(ratio) { return (Number(ratio) || 0) >= PATTERN_GOAL; }
export function patternStopHint(ratio) {
  const value = Math.max(0, Math.min(100, Math.round(Number(ratio) || 0)));
  return value >= PATTERN_GOAL ? '已完成，可以停笔；想更好可以再修边' : `还差 ${PATTERN_GOAL - value}% 达标，先补虚线缺色`;
}
export function patternContribution(players = [], events = []) {
  const rows = players.map((player) => ({ name: player.name, color: player.i ?? player.color, hit: 0, erased: 0, filled: 0 }));
  for (const event of events) {
    const row = rows.find((item) => item.color === event.p);
    if (!row) continue;
    if (event.kind === 'hit') row.hit += event.n || 1;
    else if (event.kind === 'erase') row.erased += event.n || 1;
    else if (event.kind === 'fill') row.filled += event.n || 1;
  }
  return rows.map((row) => ({ ...row, score: row.hit + row.filled + row.erased * 2 }));
}
export function patternCopy(cloth, pattern) {
  const target = patternById(pattern?.id || cloth?.pattern);
  return { ...cloth, kind: 'copy', id: `c${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`, pattern: target.id, name: `创作副本 · ${target.name}` };
}
export const PATTERN_CLOTH_KINDS = Object.freeze({ challenge: '挑战原件', copy: '创作副本' });
export function clothKind(cloth) { return PATTERN_CLOTH_KINDS[cloth?.kind] ? cloth.kind : 'challenge'; }
