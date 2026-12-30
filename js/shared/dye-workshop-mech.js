// 奇想染坊 · 场地网格、随机与机关道具底层规则（0 外部依赖）
// 被 dye-patterns-and-ai.js 与 dye.js 单向引用，不读写 DOM、存储或运行时单例。

// ——— 场地 ———
// 1 格 = FIELD.cell 个世界单位；地图 64×44 格 = 32×22 世界单位。
export const FIELD = Object.freeze({ cols: 64, rows: 44, cell: 1.0, wrinkleBand: 0.72 });
export const MATCH = Object.freeze({
  duration: 180, maxPlayers: 8, inkMax: 100,
  // 2026-10-28 平衡：回墨从 13 降到 10，持续出手会慢慢见底，停笔回墨与选工具才有取舍
  inkRegen: 10, inkLow: 22, sprintMinimum: 6,
  // 第 7 组第 7 项：停笔回墨——连续不喷 1.2 秒后恢复提速，给"何时停手"一个选择
  idleAfter: 1.2, idleRegen: 1.55,
  inkBoost: 1.6, // 最后 30 秒补给速度
  messTime: 2.2, messSlow: 0.78, ownSlow: 1.32, enemySlow: 0.86,
  bounceTime: 5, windTime: 9, sprintSpeed: 1.4, sprintInk: 21,
});
export const PALETTE = Object.freeze([null, '#ff7fb0', '#5ec8f2', '#ffd24f', '#7ed957', '#b18cff', '#ff9a4d', '#57e0c8', '#ff5f6d']);
export const COLOR_NAMES = Object.freeze([null, '樱粉', '晴蓝', '蜜金', '新绿', '丁香紫', '杏橙', '薄荷', '莓红']);
export const DYE_MODES = Object.freeze({ brawl: '染色大乱斗', teams: '双队抢染', pattern: '合作印花', defense: '魔法布料保卫战' });
export const DEFENSE_ZONES = Object.freeze([{ x: 20, z: 14, r: 5 }, { x: 44, z: 14, r: 5 }, { x: 32, z: 32, r: 5 }]);
export const POOL_LIFE = 8;
// 开局先抢一会儿布，约 15 秒后机关开放（短局按比例提前）；练习局可用 machineOpenAt 另定。
export const MACHINE_OPEN_AT = 15;
export function machineOpenFor(duration) {
  const d = Number(duration) > 0 ? Number(duration) : MATCH.duration;
  return (MACHINE_OPEN_AT / MATCH.duration) * d;
}
export function machinesOpenAt(state) {
  return Number.isFinite(state?.machineOpenAt) ? state.machineOpenAt : machineOpenFor(state?.duration);
}

// ——— 工具 ———
// 数值只表达玩法定位；射程/半径单位是格，速度单位是格/秒。
export const TOOLS = Object.freeze({
  // 2026-10-28 平衡：三件工具各有定位——喷壶机动抢点、滚筒贴身铺大面、泡泡远程留池子持续扩散
  spray: {
    id: 'spray', name: '染料喷壶', icon: '🫖', key: '1',
    hint: '长按喷出扇形色点，跑得最快，适合到处抢点、补边角。',
    range: 5.6, cone: 0.22, rate: 0.075, ink: 1.0, dots: 4, dotR: 0.85, speed: 8.6,
    tip: '覆盖率 3/5 · 射程 3/5 · 机动 5/5',
  },
  roller: {
    id: 'roller', name: '滚筒刷', icon: '🖌️', key: '2',
    hint: '从身后到身前刷出一整条宽色带，走到哪刷到哪，铺大面最快、最省墨。',
    range: 2.4, cone: 0, rate: 0.2, ink: 2.4, dots: 5, dotR: 1.6, speed: 7.6, strip: 1.6,
    tip: '覆盖率 5/5 · 射程 1/5 · 机动 4/5',
  },
  bubble: {
    id: 'bubble', name: '泡泡染枪', icon: '🫧', key: '3',
    hint: '远处炸开一大片，并留下一个会持续向外扩散 8 秒的染料池；能越过峡谷打到对岸。',
    range: 13.5, cone: 0, rate: 0.95, ink: 8, dots: 1, dotR: 2.2, speed: 7.4, poolFrom: 1.2, poolTo: 4.0,
    tip: '覆盖率 4/5 · 射程 5/5 · 机动 3/5',
  },
  stamp: {
    id: 'stamp', name: '巨型印章', icon: '🎀', key: '4',
    hint: '进入染色狂欢后点按盖章，随后自动切回原工具。通常冷却 5.5 秒，落后时可能缩短。',
    range: 3.2, cone: 0, rate: 5.5, ink: 0, dots: 1, dotR: 5.4, speed: 7.2,
    tip: '覆盖率 5/5 · 狂欢阶段 · 通常冷却 5.5 秒',
  },
});
export const PLAYER_TOOLS = Object.freeze(['spray', 'roller', 'bubble']);
// 工具克制只在命中对手角色时生效，不改变落笔协议或存档结构
export const TOOL_COUNTERS = Object.freeze({ spray: 'bubble', roller: 'spray', bubble: 'roller' });
export const TOOL_COUNTER_MESS = 1.35;

// ——— 时间轴 ———
export const PHASES = Object.freeze([
  { id: 'open', from: 0, to: 54, name: '抢占布料', hint: '布料还是一片白，快把身边染成自己的颜色。' },
  { id: 'machines', from: 54, to: 120, name: '奇想机关启动', hint: '随机事件开始出现，留意地图变化。' },
  { id: 'special', from: 120, to: 150, name: '特别事件', hint: '魔法裁缝正在拉紧中央的缝线。' },
  { id: 'finale', from: 150, to: 180, name: '染色狂欢', hint: '墨水补给加快，公共巨型印章出现了！' },
]);
export function phaseAt(t, duration = MATCH.duration) {
  const span = Math.max(1, duration);
  const time = Math.max(0, Math.min(1, t / span)) * MATCH.duration;
  for (const p of PHASES) if (time >= p.from && time < p.to) return p;
  return PHASES[PHASES.length - 1];
}
// 短局沿用同一阶段比例，HUD、输入判定和补给不能各自数秒。
export function finaleStart(duration = MATCH.duration) {
  return PHASES[PHASES.length - 1].from * duration / MATCH.duration;
}
export function dyeFinale(mode, time, duration = MATCH.duration) {
  return mode !== 'pattern' && time >= finaleStart(duration);
}

export function phaseProgress(t, duration = MATCH.duration) {
  const p = phaseAt(t, duration), span = Math.max(1, duration);
  return Math.max(0, Math.min(1, (t - (p.from / MATCH.duration) * span) / Math.max(1, ((p.to - p.from) / MATCH.duration) * span)));
}

// 事件定义：host 决定 id 与发生时间，广播给所有端，双端用同一规则应用。
export const EVENTS = Object.freeze({
  cat: { id: 'cat', name: '大喵捣乱', icon: '🐾', hint: '大喵跑过竞技场，踩着的地方会被蹭白！', dur: 0 },
  wind: { id: 'wind', name: '奇想风暴', icon: '🌪️', hint: '风吹起布料，喷射轨迹会偏移。', dur: MATCH.windTime },
  buttons: { id: 'buttons', name: '钮扣弹弹乐', icon: '🔘', hint: '巨型纽扣弹起来，大家跳得更高、跑得更快。', dur: MATCH.bounceTime },
  fountain: { id: 'fountain', name: '染料大混乱', icon: '⛲', hint: '地图喷泉朝随机方向喷出无归属染料。', dur: 0 },
  tailor: { id: 'tailor', name: '魔法裁缝', icon: '🧵', hint: '中央缝线绷紧，纽扣把附近的人弹了起来！', dur: 0 },
  paws: { id: 'paws', name: '猫爪印', icon: '🐾', hint: '', dur: 0 },
  stamp: { id: 'stamp', name: '巨型印章登场', icon: '🎀', hint: '染色狂欢开始，可以用巨型印章抢染布料啦！', dur: 0 },
});
export const RANDOM_EVENTS = Object.freeze(['cat', 'wind', 'buttons', 'fountain']);

// ——— 确定性随机 ———
export function hash32(n) {
  let x = n >>> 0;
  x = Math.imul(x ^ (x >>> 16), 2246822507);
  x = Math.imul(x ^ (x >>> 13), 3266489909);
  return (x ^ (x >>> 16)) >>> 0;
}
export function makeRng(seed) {
  let s = hash32(seed) || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// ——— 网格 ———
export function createGrid() {
  return {
    cols: FIELD.cols, rows: FIELD.rows,
    own: new Uint8Array(FIELD.cols * FIELD.rows),
    stamp: new Uint32Array(FIELD.cols * FIELD.rows),
    version: 0,
  };
}
export function gridIndex(x, z) {
  const gx = Math.floor(x), gz = Math.floor(z);
  if (gx < 0 || gz < 0 || gx >= FIELD.cols || gz >= FIELD.rows) return -1;
  return gz * FIELD.cols + gx;
}
export function ownerAt(grid, x, z) {
  const i = gridIndex(x, z);
  return i < 0 ? -1 : grid.own[i];
}

// 在圆内刷成 owner；owner=0 表示蹭白（事件用）。返回实际改变的格数。
export function paintBlob(grid, cx, cz, radius, owner, taken = null, stamp = 0, lost = null, lostAt = null) {
  const r = Math.max(0.5, radius);
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(FIELD.cols - 1, Math.ceil(cx + r));
  const z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(FIELD.rows - 1, Math.ceil(cz + r));
  const r2 = r * r;
  let changed = 0;
  for (let z = z0; z <= z1; z++) {
    const dz = z + 0.5 - cz;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx + dz * dz > r2) continue;
      const i = z * FIELD.cols + x, prev = grid.own[i];
      if (stamp && grid.stamp && stamp < grid.stamp[i]) continue;
      if (stamp && grid.stamp) grid.stamp[i] = stamp;
      if (prev === owner) continue;
      if (prev && prev !== owner) {
        if (taken) taken.add(prev);
        if (lost && owner > 0) lost[prev] = (lost[prev] || 0) + 1;
        if (lostAt && owner > 0) {
          const rec = lostAt[prev] || (lostAt[prev] = { n: 0, sx: 0, sz: 0 });
          rec.n++; rec.sx += x + 0.5; rec.sz += z + 0.5;
        }
      }
      grid.own[i] = owner;
      changed++;
    }
  }
  if (changed) grid.version++;
  return changed;
}

// 所有染色来源共用覆盖记账，避免道具/流池有面积却漏掉覆盖颜色与成就。
export function recordPaintCoverage(state, owner, changed, lost) {
  const painter = state.players.find(p => p.i === owner);
  if (!painter || changed <= 0) return;
  state.paintCount = (state.paintCount || 0) + changed;
  painter.painted = (painter.painted || 0) + changed;
  painter.coveredColors ||= new Set();
  for (const [key, count] of Object.entries(lost)) {
    const victim = state.players.find(p => p.i === Number(key));
    if (!victim || victim.i === owner || (painter.team && victim.team === painter.team)) continue;
    painter.coveredColors.add(victim.i);
    victim.overwritten = (victim.overwritten || 0) + count;
  }
}

// 一格一格地画一条粗线（喷壶连喷、滚筒拖动、布料缝合痕迹）
export function paintLine(grid, x0, z0, x1, z1, radius, owner, stamp = 0, lost = null) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), steps = Math.max(1, Math.ceil(len / 0.5));
  let changed = 0;
  for (let s = 0; s <= steps; s++) {
    const k = s / steps;
    changed += paintBlob(grid, x0 + dx * k, z0 + dz * k, radius, owner, null, stamp, lost);
  }
  return changed;
}

// ——— 拉链峡谷：横穿全图的不可通行深槽 ———
export const CANYON = Object.freeze({
  z: 22, half: 1.55,
  heads: Object.freeze([Object.freeze({ id: 'west', x: 20, half: 1.4 }), Object.freeze({ id: 'east', x: 44, half: 1.4 })]),
});
export const ZIP = Object.freeze({
  x0: 2, x1: 62, pitch: 2, teeth: 30, speed: 7.5, reach: 3, sliderHalf: 1.6,
  strip: 2.5, stealStrip: 1.5, hold: 15, popEvery: 0.4, cooldown: 3, returnSpeed: 5,
});
export function zipToothAt(x) {
  const k = Math.floor((x - ZIP.x0) / ZIP.pitch);
  return k >= 0 && k < ZIP.teeth ? k : -1;
}
export const zipToothX = (k) => ZIP.x0 + (k + 0.5) * ZIP.pitch;
export function createZip() {
  return {
    teeth: new Array(ZIP.teeth).fill(0),
    sliders: CANYON.heads.map((h, i) => ({ x: h.x, home: h.x, dir: i ? -1 : 1, by: 0, ready: 0, run: 0 })),
  };
}
export const CANYON_BUTTONS = Object.freeze([[12, 15], [52, 15], [18, 29], [46, 29]].map(Object.freeze));
export const BUTTON = Object.freeze({ reach: 1.7, rearm: 2.4, hop: 12, flight: 0.7, height: 4.6, splash: 3, cooldown: 4 });
export const TURNTABLE_HOOPS = Object.freeze([[13, 10], [51, 10], [13, 34], [51, 34]]);
export const ZIPLINE_TOWERS = Object.freeze([[13, 10], [51, 10], [13, 34], [51, 34]]);
export const ZIPLINE_ROUTES = Object.freeze([
  Object.freeze({ x0: 13, z0: 12.2, x1: 13, z1: 31.8 }),
  Object.freeze({ x0: 51, z0: 12.2, x1: 51, z1: 31.8 }),
  Object.freeze({ x0: 15.2, z0: 11.8, x1: 48.8, z1: 32.2 }),
  Object.freeze({ x0: 15.2, z0: 32.2, x1: 48.8, z1: 11.8 }),
]);
export const RIBBON_BOILERS = Object.freeze([[20, 22], [44, 22], [32, 7], [32, 37]]);
// ——— 四张图的专属机关（一图一套，互不串台）———
export const CRANK = Object.freeze({ x: 32, z: 22, reach: 3.4, minHold: 0.35, full: 3, auto: 4, rMin: 8, rMax: 14, band: 1.9, cooldown: 20 });
export const PETAL = Object.freeze({ every: 6, radius: 11.2, bloom: 3.1 });
export function petalSpot(k) {
  const ang = k * Math.PI * 0.25 + (k % 4 === 2 ? 0.32 : 0);
  return [32 + Math.cos(ang) * PETAL.radius, 22 + Math.sin(ang) * PETAL.radius];
}
export const HANGER = Object.freeze({ speed: 14, reach: 2.4, strip: 1.5, cooldown: 6 });
export const YARN = Object.freeze({ reach: 2.2, speed: 12, strip: 2.5, cooldown: 25, bump: 2.2 });
export const yarnSpot = (i) => { const [tx, tz] = ZIPLINE_TOWERS[i]; return [tx + Math.sign(tx - 32) * 2.6, tz + Math.sign(tz - 22) * 2]; };
export const IRON = Object.freeze({ rails: Object.freeze([13.6, 30.4]), span: 18, freq: 0.22, reach: 3, speed: 8, drive: 5, strip: 2.5, cooldown: 40, returnSpeed: 6, bump: 2.4 });
export const ironPatrolX = (i, t) => 32 + (i ? -1 : 1) * Math.sin(t * IRON.freq) * IRON.span;
export const BELT = Object.freeze({ x0: 8, x1: 56, bands: Object.freeze([[11.8, 16.5, 1], [27.5, 32.2, -1]]), carry: 3.5, globSpeed: 6, globR: 0.8, overflow: 2.8, every: 8, max: 2 });
export const PAD = Object.freeze({ fill: 3, reach: 2.2, burst: 7, rest: 5 });
export const GATE = Object.freeze({ reach: 3, hold: 0.6, fling: 3.6, cooldown: 1.2 });
export const VELCRO_GATES = Object.freeze([
  Object.freeze([32, 11.5]), Object.freeze([32, 32.5]), Object.freeze([18, 22]),
  Object.freeze([46, 22]), Object.freeze([23.6, 16.5]), Object.freeze([40.4, 27.5]),
]);
export const SPONGE_PADS = Object.freeze([
  Object.freeze([22, 11.5]), Object.freeze([42, 11.5]), Object.freeze([22, 32.5]), Object.freeze([42, 32.5]),
  Object.freeze([32, 22]), Object.freeze([11.5, 22]), Object.freeze([52.5, 22]),
]);
export const SPONGE_PILLARS = Object.freeze([[14, 12], [50, 12], [14, 32], [50, 32]]);
export const ITEM_SPOTS = Object.freeze([
  Object.freeze([14, 10]), Object.freeze([50, 10]), Object.freeze([32, 14]),
  Object.freeze([32, 30]), Object.freeze([14, 34]), Object.freeze([50, 34]),
]);

function mapObstacleBlocks(x, z, t, effect) {
  if (effect?.flat) return false;
  const theme = effect?.mapTheme || 'canyon';
  if (theme === 'canyon') return false;
  const time = Number.isFinite(t) ? t : (effect?.time || 0);
  if (theme === 'turntable') {
    if (Math.hypot(x - 32, z - 22) < 1.5) return true;
    const phase = Math.floor(Math.max(0, time) / 6) % 2;
    for (let k = 0; k < 8; k++) {
      if ((k % 2) !== phase) continue;
      const ang = k * Math.PI * 0.25 + (k % 4 === 2 ? 0.32 : 0);
      if (Math.hypot(x - (32 + Math.cos(ang) * 11.2), z - (22 + Math.sin(ang) * 11.2)) < 1.15) return true;
    }
    return false;
  }
  if (theme === 'zipline') return ZIPLINE_TOWERS.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 1.05);
  if (theme === 'ribbon') {
    if (RIBBON_BOILERS.some(([bx, bz]) => Math.hypot(x - bx, z - bz) < 1.15)) return true;
    const irons = effect?.mech?.irons || [{ x: ironPatrolX(0, time), z: IRON.rails[0] }, { x: ironPatrolX(1, time), z: IRON.rails[1] }];
    return irons.some((iron) => !iron.by && Math.abs(x - iron.x) < 1.45 && Math.abs(z - iron.z) < 0.9);
  }
  if (theme === 'sponge') {
    if (SPONGE_PILLARS.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.05)) return true;
    const mask = Number.isInteger(effect?.velcroMask) ? effect.velcroMask : 12;
    for (let i = 0; i < VELCRO_GATES.length; i++) {
      const [gx, gz] = VELCRO_GATES[i], ewBlock = ((mask >> i) & 1) === 1;
      if (Math.abs(x - gx) < (ewBlock ? 0.58 : 2.35) && Math.abs(z - gz) < (ewBlock ? 2.35 : 0.58)) return true;
    }
    return false;
  }
  return false;
}

export function canyonCrossingAt(x, effect) {
  if (effect?.mapTheme && effect.mapTheme !== 'canyon') return 'open';
  if (CANYON.heads.some((c) => Math.abs(x - c.x) < c.half)) return 'head';
  const zip = effect?.zip;
  if (zip) {
    if (zip.sliders.some((s) => Math.abs(x - s.x) < ZIP.sliderHalf)) return 'slider';
    const k = zipToothAt(x);
    if (k >= 0 && zip.teeth[k]) return 'zip';
  }
  return null;
}
export function canyonBlocks(x, z, effect) {
  if (effect?.flat || (effect?.mapTheme && effect.mapTheme !== 'canyon')) return false;
  return Math.abs(z - CANYON.z) < CANYON.half && !canyonCrossingAt(x, effect);
}
export function canyonWaypoint(p, goal, effect) {
  if (effect?.flat || !goal || (effect?.mapTheme && effect.mapTheme !== 'canyon')) return null;
  const side = (z) => (z < CANYON.z ? -1 : 1);
  if (side(p.z) === side(goal.z)) return null;
  if (canyonCrossingAt(p.x, effect) && Math.abs(p.z - CANYON.z) < 3.2) return { x: p.x, z: CANYON.z + side(goal.z) * 3 };
  const xs = CANYON.heads.map((c) => c.x);
  if (effect?.zip) {
    for (const s of effect.zip.sliders) xs.push(s.x);
    effect.zip.teeth.forEach((t, k) => { if (t) xs.push(zipToothX(k)); });
  }
  let best = xs[0], cost = Infinity;
  for (const x of xs) { const c = Math.abs(x - p.x) + Math.abs(x - goal.x); if (c < cost) { cost = c; best = x; } }
  return { x: best, z: CANYON.z + side(p.z) * 2.6 };
}
export function clearOfCanyon(x, z) {
  if (Math.abs(z - CANYON.z) >= CANYON.half + 0.2) return z;
  return z <= CANYON.z ? CANYON.z - CANYON.half - 0.45 : CANYON.z + CANYON.half + 0.45;
}

// ——— 地形：布料褶皱与抬升 ———
export function wrinkleHeight(x, z, t, effect) {
  let h = 0;
  const theme = effect?.mapTheme || 'canyon';
  if (!effect?.flat && theme === 'canyon' && Math.abs(z - CANYON.z) < 2.65) {
    const seam = Math.max(0, 1 - Math.abs(z - CANYON.z) / 2.65);
    if (!canyonCrossingAt(x, effect)) h -= seam * (x > 22 && x < 42 ? 1.75 : 1.1);
  }
  if (!effect?.flat && theme !== 'canyon') {
    if (mapObstacleBlocks(x, z, t, effect)) h += 1.35;
    else if (theme === 'turntable') {
      const d = Math.hypot(x - 32, z - 22);
      if (d <= 5.2) h += 0.65;
      else if (d <= 10.8) h += 0.22;
    } else if (theme === 'zipline') {
      for (const [tx, tz] of ZIPLINE_TOWERS) if (Math.hypot(x - tx, z - tz) <= 3.0) { h += 0.72; break; }
    }
  }
  return h;
}
export function blockedByWrinkle(x, z, t, effect) {
  if (effect?.flat) return false;
  const theme = effect?.mapTheme || 'canyon';
  return theme === 'canyon' ? canyonBlocks(x, z, effect) : mapObstacleBlocks(x, z, t, effect);
}

// ——— 奇想道具 ———
export const ITEMS = Object.freeze({
  spawnEvery: 14, maxOnField: 3, warn: 2, life: 26, pickup: 2.25,
  bomb: Object.freeze({ kind: 'bomb', name: '颜料水球', icon: '💣', verb: '投', howTo: '按住瞄准，松手投出', uses: 1, range: 12, min: 4, max: 14, radius: 6, flight: 0.6, height: 5, stun: 2 }),
  boot: Object.freeze({ kind: 'boot', name: '弹簧靴', icon: '👟', verb: '跳', howTo: '按一下向前跳，能跳过裂谷，共两跳', uses: 2, hop: 8, flight: 0.5, height: 3.4, splash: 3.6 }),
  star: Object.freeze({ kind: 'star', name: '彩虹喷罐', icon: '🌟', verb: '喷', howTo: '按下后 5 秒三倍宽、不耗墨，不能冲刺', uses: 1, time: 5, fan: 0.42 }),
  shield: Object.freeze({ kind: 'shield', name: '泡泡护盾', icon: '🛡️', verb: '罩', howTo: '按下后 6 秒不被减速和打晕，结束时炸开', uses: 1, time: 6, burst: 4 }),
});
const WORKSHOP_ITEMS = Object.freeze([ITEMS.bomb, ITEMS.boot, ITEMS.star, ITEMS.shield]);
const zipPaints = (state) => state.mode !== 'pattern' && state.mode !== 'defense';
const allied = (state, a, b) => a === b || !!(a.team && a.team === b.team);
function pushBlast(state, kind, x, z, r, by, time) {
  state.blasts ||= [];
  state.blastSerial = (state.blastSerial || 0) + 1;
  state.blasts.push({ id: state.blastSerial, kind, x, z, r, by, at: time });
  if (state.blasts.length > 12) state.blasts.shift();
}
function burstPaint(state, owner, x, z, r, time, tag) {
  const lost = {};
  const changed = paintBlob(state.grid, x, z, r, owner, null, (Math.round(time * 1000) * 16 + tag) >>> 0, lost);
  recordPaintCoverage(state, owner, changed, lost);
  return changed;
}
function clearEnemies(state, owner, x, z, r) {
  if (!state.defense) return;
  const before = state.defense.enemies.length;
  state.defense.enemies = state.defense.enemies.filter((e) => Math.hypot(e.x - x, e.z - z) > r);
  const cleared = before - state.defense.enemies.length;
  if (cleared <= 0) return;
  state.defense.defeated += cleared;
  owner.guards = (owner.guards || 0) + cleared;
}
function clearLanding(x0, z0, x1, z1, time, effect) {
  const clampX = (v) => Math.max(0.6, Math.min(FIELD.cols - 0.6, v)), clampZ = (v) => Math.max(0.6, Math.min(FIELD.rows - 0.6, v));
  const len = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / len, uz = (z1 - z0) / len;
  const canyon = !effect?.flat && (effect?.mapTheme || 'canyon') === 'canyon';
  const free = (x, z) => !blockedByWrinkle(x, z, time, effect) && !(canyon && Math.abs(z - CANYON.z) < CANYON.half + 0.3 && !canyonCrossingAt(x, effect));
  for (let s = 0; s <= 6; s += 0.5) { const x = clampX(x1 + ux * s), z = clampZ(z1 + uz * s); if (free(x, z)) return { x, z }; }
  for (let s = 0.5; s <= len; s += 0.5) { const x = clampX(x1 - ux * s), z = clampZ(z1 - uz * s); if (free(x, z)) return { x, z }; }
  return { x: x0, z: z0 };
}
function launchPlayer(p, tx, tz, time, effect, kind, flight, height) {
  const end = clearLanding(p.x, p.z, tx, tz, time + flight, effect);
  p.air = { kind, x0: p.x, z0: p.z, x1: end.x, z1: end.z, at: time, dur: flight, h: height };
  p.sprinting = false;
}
function stepAirborne(state, time) {
  for (const p of state.players) {
    const a = p.air;
    if (!a) continue;
    const k = (time - a.at) / a.dur;
    if (k < 1) { p.x = a.x0 + (a.x1 - a.x0) * k; p.z = a.z0 + (a.z1 - a.z0) * k; continue; }
    p.x = a.x1; p.z = a.z1; p.air = null;
    if (a.kind === 'boot') {
      if (state.mode !== 'pattern') burstPaint(state, p.i, p.x, p.z, ITEMS.boot.splash, time, 12);
      pushBlast(state, 'boot', p.x, p.z, ITEMS.boot.splash, p.i, time);
    } else if (a.kind === 'button') {
      if (zipPaints(state)) burstPaint(state, p.i, p.x, p.z, BUTTON.splash, time, 12);
      pushBlast(state, 'button', p.x, p.z, BUTTON.splash, p.i, time);
    }
  }
}
function stepButtons(state, time) {
  for (const p of state.players) {
    let on = -1;
    CANYON_BUTTONS.forEach(([bx, bz], k) => { if (Math.hypot(p.x - bx, p.z - bz) <= BUTTON.rearm) on = k; });
    if (on < 0) { p.buttonArmed = true; continue; }
    const [bx, bz] = CANYON_BUTTONS[on];
    if (p.air || p.ride != null || p.buttonArmed === false || (p.buttonCd || 0) > time || (p.stunUntil || 0) > time) continue;
    if (Math.hypot(p.x - bx, p.z - bz) > BUTTON.reach) continue;
    p.buttonArmed = false;
    p.buttonCd = time + BUTTON.cooldown;
    launchPlayer(p, bx, bz + (bz < CANYON.z ? 1 : -1) * BUTTON.hop, time, state.effect, 'button', BUTTON.flight, BUTTON.height);
    pushBlast(state, 'launch', bx, bz, on, p.i, time);
  }
}
function zipBestDir(state, s, p) {
  const zip = state.zip, count = (from, to) => {
    let n = 0;
    for (let k = from; k <= to; k++) { const owner = zip.teeth[k], q = owner && state.players.find((o) => o.i === owner); if (!q || !allied(state, q, p)) n++; }
    return n;
  };
  const at = Math.max(0, Math.min(ZIP.teeth - 1, zipToothAt(s.x)));
  return count(at, ZIP.teeth - 1) >= count(0, at) ? 1 : -1;
}
function releaseZip(state, p, time) {
  const s = state.zip.sliders[p.ride];
  p.ride = null;
  if (!s) return;
  s.by = 0; s.ready = time + ZIP.cooldown; s.idleAt = time;
}
function stepZip(state, dt, time, open) {
  const zip = state.zip, effect = state.effect;
  state.zipAt ||= new Array(ZIP.teeth).fill(0);
  for (const p of state.players) {
    const pressed = !!p.input.interact;
    if (p.ride != null) {
      if (!pressed || (p.stunUntil || 0) > time) releaseZip(state, p, time);
    } else if (pressed && !p.machineHeld && open && !p.air && !((p.stunUntil || 0) > time)) {
      let best = null, bestD = ZIP.reach;
      for (const s of zip.sliders) {
        const d = Math.hypot(s.x - p.x, CANYON.z - p.z);
        if (!s.by && s.ready <= time && d <= bestD) { best = s; bestD = d; }
      }
      if (best) {
        p.ride = zip.sliders.indexOf(best);
        best.by = p.i; best.run = 0;
        const mx = p.input.mx || 0;
        best.dir = Math.abs(mx) > 0.35 ? Math.sign(mx) : zipBestDir(state, best, p);
        p.x = best.x; p.z = CANYON.z;
        state.lastZip = { by: p.i, at: time };
      }
    }
    p.machineHeld = pressed;
  }
  const paints = zipPaints(state);
  zip.sliders.forEach((s) => {
    const p = s.by ? state.players.find((q) => q.i === s.by) : null;
    if (!p) {
      if (s.x !== s.home && time - (s.idleAt ?? 0) >= ZIP.hold) {
        const step = ZIP.returnSpeed * dt;
        s.x = Math.abs(s.home - s.x) <= step ? s.home : s.x + Math.sign(s.home - s.x) * step;
      }
      return;
    }
    if (Math.abs(p.input.mx || 0) > 0.5) s.dir = Math.sign(p.input.mx);
    const from = s.x, to = Math.max(ZIP.x0, Math.min(ZIP.x1, from + s.dir * ZIP.speed * dt));
    s.x = to; p.x = to; p.z = CANYON.z;
    if (!p.input.paint) p.a = s.dir > 0 ? 0 : Math.PI;
    p.bounce = 0;
    for (let k = 0; k < ZIP.teeth; k++) {
      const c = zipToothX(k);
      if (!((from < c && c <= to) || (to <= c && c < from))) continue;
      const owner = zip.teeth[k], holder = owner ? state.players.find((q) => q.i === owner) : null;
      if (holder && allied(state, holder, p)) { state.zipAt[k] = time; continue; }
      const stamp = (Math.round(time * 1000) * 16 + 7) >>> 0, lost = {};
      if (!holder) {
        zip.teeth[k] = p.i; state.zipAt[k] = time; s.run++;
        if (paints) recordPaintCoverage(state, p.i, paintLine(state.grid, c - 1, CANYON.z, c + 1, CANYON.z, ZIP.strip, p.i, stamp, lost), lost);
      } else {
        zip.teeth[k] = 0; s.run++;
        if (paints) recordPaintCoverage(state, p.i, paintLine(state.grid, c - 1, CANYON.z, c + 1, CANYON.z, ZIP.stealStrip, p.i, stamp, lost), lost);
      }
      if (zip.teeth.every(Boolean)) pushBlast(state, 'zipfull', s.x, CANYON.z, 0, p.i, time);
    }
    if ((s.dir > 0 && to >= ZIP.x1) || (s.dir < 0 && to <= ZIP.x0)) {
      pushBlast(state, 'zipend', to, CANYON.z, 3, p.i, time);
      releaseZip(state, p, time);
    }
  });
  state.zipClock = (state.zipClock || 0) + dt;
  if (state.zipClock >= ZIP.popEvery) {
    state.zipClock %= ZIP.popEvery;
    for (let a = 0; a < ZIP.teeth; a++) {
      if (!zip.teeth[a]) continue;
      let b = a;
      while (b + 1 < ZIP.teeth && zip.teeth[b + 1]) b++;
      if (time - state.zipAt[a] >= ZIP.hold) zip.teeth[a] = 0;
      if (b > a && time - state.zipAt[b] >= ZIP.hold) zip.teeth[b] = 0;
      a = b;
    }
  }
  effect.zip = zip;
}
function createMech(theme) {
  if (theme === 'turntable') return { crank: { by: 0, at: 0, ready: 0 }, step: 0 };
  if (theme === 'zipline') return { lines: ZIPLINE_ROUTES.map(() => ({ by: 0, dir: 1, k: 0, ready: 0 })), towers: ZIPLINE_TOWERS.map(() => 0), balls: [] };
  if (theme === 'ribbon') return { irons: IRON.rails.map((z, i) => ({ x: ironPatrolX(i, 0), z, a: 0, by: 0, until: 0, ready: 0 })), globs: [] };
  if (theme === 'sponge') return { gateReady: VELCRO_GATES.map(() => 0), pads: SPONGE_PADS.map(() => ({ c: 0, by: 0, ready: 0 })) };
  return null;
}
const mechStamp = (time, tag) => (Math.round(time * 1000) * 16 + tag) >>> 0;
function mechLine(state, owner, x0, z0, x1, z1, r, time) {
  if (!zipPaints(state)) return;
  const lost = {};
  recordPaintCoverage(state, owner, paintLine(state.grid, x0, z0, x1, z1, r, owner, mechStamp(time, 7), lost), lost);
}
function mechBurst(state, owner, x, z, r, time) { if (zipPaints(state)) burstPaint(state, owner, x, z, r, time, 7); }
function bumpPlayer(state, q, fromX, fromZ, time) {
  if (q.air || q.ride != null || q.task || (q.shieldUntil || 0) > time) return;
  const dx = q.x - fromX, dz = q.z - fromZ, d = Math.hypot(dx, dz) || 1;
  launchPlayer(q, q.x + (dx / d) * 3.4, q.z + (dz / d) * 3.4, time, state.effect, 'bump', 0.32, 1.2);
}
export const lineEnds = (r) => [[r.x0, r.z0], [r.x1, r.z1]];
function flingCrank(state, p, time) {
  const crank = state.mech.crank, hold = time - p.task.at;
  crank.by = 0; p.task = null;
  if (hold < CRANK.minHold) { crank.ready = time + 1; return; }
  crank.ready = time + CRANK.cooldown;
  const R = CRANK.rMin + (CRANK.rMax - CRANK.rMin) * Math.min(1, hold / CRANK.full);
  if (zipPaints(state)) {
    const n = Math.ceil(Math.PI * 2 * R / 1.5), lost = {};
    let changed = 0;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      changed += paintBlob(state.grid, CRANK.x + Math.cos(a) * R, CRANK.z + Math.sin(a) * R, CRANK.band, p.i, null, mechStamp(time, 7), lost);
    }
    recordPaintCoverage(state, p.i, changed, lost);
  }
  pushBlast(state, 'fling', CRANK.x, CRANK.z, R, p.i, time);
}
function endHanger(state, p, time) {
  const line = state.mech.lines[p.task.id];
  line.by = 0; line.ready = time + HANGER.cooldown; p.task = null;
  pushBlast(state, 'hangend', p.x, p.z, 2, p.i, time);
}
function endIron(state, p, time) {
  const iron = state.mech.irons[p.task.id];
  iron.by = 0; iron.ready = time + IRON.cooldown; p.task = null;
  const end = clearLanding(p.x, p.z, p.x, p.z + (p.z < 22 ? 2.4 : -2.4), time, state.effect);
  p.x = end.x; p.z = end.z;
  pushBlast(state, 'steam', iron.x, iron.z, 2.4, p.i, time);
}
// 同一座塔可能够到两根滑索。文字、落点和实际操作都先选最近可用的一根。
function hangerChoice(mech, p, time) {
  let available, waiting;
  ZIPLINE_ROUTES.forEach((route, id) => {
    const line = mech.lines[id];
    lineEnds(route).forEach(([x, z], end) => {
      const distance = Math.hypot(p.x - x, p.z - z);
      if (distance > HANGER.reach) return;
      const blocked = !!line.by || line.ready > time;
      const best = blocked ? waiting : available;
      if (best && best.distance < distance) return;
      const choice = { id, end, line, distance, blocked };
      if (blocked) waiting = choice;
      else available = choice;
    });
  });
  return available || waiting;
}

function hangerHint(id, end, riding = false) {
  const ends = lineEnds(ZIPLINE_ROUTES[id]);
  const [x, z] = ends[1 - end];
  const direction = (x < 32 ? '左' : '右') + (z < 22 ? '上' : '下');
  const tip = riding ? `滑向${direction}，按 F 跳下` : `按 F 滑到${direction}角`;
  return { verb: riding ? '跳' : '滑', name: riding ? '点按跳下' : '去' + direction, tip, ready: true, destination: { x, z } };
}

function nearbyGate(p) {
  return VELCRO_GATES.findIndex(([x, z]) => Math.hypot(p.x - x, p.z - z) <= GATE.reach);
}

function gateUser(state, id) {
  return state.players?.find(p => p.task?.kind === 'tear' && p.task.id === id)?.i || 0;
}

function stepGate(state, p, time, { held, start }) {
  const { mech, effect } = state;
  const id = nearbyGate(p);
  if (!p.task) {
    if (!start || id < 0 || mech.gateReady[id] > time || gateUser(state, id)) return;
    p.task = { kind: 'tear', id, at: time };
    return;
  }
  if (!held || id !== p.task.id || mech.gateReady[id] > time) { p.task = null; return; }
  if (time - p.task.at < GATE.hold) return;
  const [gx, gz] = VELCRO_GATES[id];
  p.task = null;
  effect.velcroMask = ((effect.velcroMask ?? 12) ^ (1 << id)) & 63;
  mech.gateReady[id] = time + GATE.cooldown;
  const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz) || 1;
  mechBurst(state, p.i, gx + (dx / d) * 2, gz + (dz / d) * 2, GATE.fling, time);
  pushBlast(state, 'tear', gx, gz, GATE.fling, p.i, time);
}

function stepMech(state, dt, time, open, theme) {
  const mech = state.mech ||= createMech(theme), effect = state.effect;
  effect.mech = mech;
  for (const p of state.players) {
    const pressed = !!p.input.interact, edge = pressed && !p.machineHeld, stunned = (p.stunUntil || 0) > time;
    p.machineHeld = pressed;
    if (p.air) continue;
    const free = open && !stunned && !p.task;
    if (theme === 'turntable') {
      const crank = mech.crank;
      if (p.task) {
        if (stunned) { crank.by = 0; crank.ready = time + CRANK.cooldown / 2; p.task = null; }
        else if (!pressed || time - p.task.at >= CRANK.auto) flingCrank(state, p, time);
      } else if (free && edge && !crank.by && crank.ready <= time && Math.hypot(p.x - CRANK.x, p.z - CRANK.z) <= CRANK.reach) {
        crank.by = p.i; crank.at = time; p.task = { kind: 'crank', id: 0, at: time };
      }
    } else if (theme === 'zipline') {
      if (p.task) {
        if (edge) endHanger(state, p, time);
      } else if (free && edge) {
        const best = hangerChoice(mech, p, time);
        if (best && !best.blocked) {
          const line = mech.lines[best.id];
          line.by = p.i; line.dir = best.end ? -1 : 1; line.k = best.end ? 1 : 0;
          p.task = { kind: 'hanger', id: best.id, at: time };
        } else {
          ZIPLINE_TOWERS.forEach(([tx, tz], i) => {
            const [sx, sz] = yarnSpot(i);
            if (p.task || mech.towers[i] > time || Math.hypot(p.x - sx, p.z - sz) > YARN.reach) return;
            const [ox, oz] = ZIPLINE_TOWERS[ZIPLINE_TOWERS.length - 1 - i];
            const len = Math.hypot(ox - tx, oz - tz), ux = (ox - tx) / len, uz = (oz - tz) / len;
            mech.towers[i] = time + YARN.cooldown;
            state.ballSerial = (state.ballSerial || 0) + 1;
            mech.balls.push({ id: state.ballSerial, by: p.i, x0: tx + ux * 2, z0: tz + uz * 2, x1: ox - ux * 2, z1: oz - uz * 2, at: time, dur: (len - 4) / YARN.speed, lx: tx + ux * 2, lz: tz + uz * 2 });
            pushBlast(state, 'yarn', sx, sz, 2, p.i, time);
          });
        }
      }
    } else if (theme === 'ribbon') {
      if (p.task) {
        const iron = mech.irons[p.task.id];
        if (edge || stunned || time >= iron.until) endIron(state, p, time);
      } else if (free && edge) {
        const id = mech.irons.findIndex((iron) => !iron.by && iron.ready <= time && Math.hypot(p.x - iron.x, p.z - iron.z) <= IRON.reach);
        if (id >= 0) {
          const iron = mech.irons[id];
          iron.by = p.i; iron.until = time + IRON.drive; p.task = { kind: 'iron', id, at: time };
        }
      }
    } else if (theme === 'sponge') {
      stepGate(state, p, time, { held: pressed && !stunned, start: edge && free });
      if (open && !stunned && !p.task && p.ride == null) {
        SPONGE_PADS.forEach(([sx, sz], id) => {
          const pad = mech.pads[id];
          if (pad.c < 1 || pad.ready > time || Math.hypot(p.x - sx, p.z - sz) > PAD.reach) return;
          const holder = state.players.find((q) => q.i === pad.by);
          if (!holder || !allied(state, holder, p)) return;
          pad.c = 0; pad.by = 0; pad.ready = time + PAD.rest;
          mechBurst(state, p.i, sx, sz, PAD.burst, time);
          pushBlast(state, 'pad', sx, sz, PAD.burst, p.i, time);
          p.bounce = Math.max(p.bounce || 0, 2.4);
          const a = Math.hypot(p.input.mx || 0, p.input.mz || 0) > 0.1 ? Math.atan2(p.input.mz, p.input.mx) : p.a;
          launchPlayer(p, p.x + Math.cos(a) * 3, p.z + Math.sin(a) * 3, time, effect, 'bump', 0.45, 2.6);
        });
      }
    }
  }
  if (theme === 'turntable') {
    const step = Math.floor(Math.max(0, time) / PETAL.every);
    if (step !== mech.step) {
      mech.step = step;
      for (let k = 0; k < 8; k++) {
        if (k % 2 !== step % 2) continue;
        const [px, pz] = petalSpot(k), owner = ownerAt(state.grid, px, pz);
        if (owner <= 0 || !state.players.some((q) => q.i === owner)) continue;
        mechBurst(state, owner, px, pz, PETAL.bloom, time);
        pushBlast(state, 'bloom', px, pz, PETAL.bloom, owner, time);
      }
    }
  } else if (theme === 'zipline') {
    mech.lines.forEach((line, id) => {
      const p = line.by ? state.players.find((q) => q.i === line.by) : null;
      if (!p || p.task?.kind !== 'hanger' || p.task.id !== id) return;
      const r = ZIPLINE_ROUTES[id], len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
      const fromX = p.x, fromZ = p.z;
      line.k = Math.max(0, Math.min(1, line.k + (line.dir * HANGER.speed * dt) / len));
      p.x = r.x0 + (r.x1 - r.x0) * line.k; p.z = r.z0 + (r.z1 - r.z0) * line.k;
      if (!p.input.paint) p.a = Math.atan2((r.z1 - r.z0) * line.dir, (r.x1 - r.x0) * line.dir);
      mechLine(state, p.i, fromX, fromZ, p.x, p.z, HANGER.strip, time);
      if ((line.dir > 0 && line.k >= 1) || (line.dir < 0 && line.k <= 0)) endHanger(state, p, time);
    });
    for (const ball of mech.balls.slice()) {
      const k = Math.min(1, (time - ball.at) / ball.dur), x = ball.x0 + (ball.x1 - ball.x0) * k, z = ball.z0 + (ball.z1 - ball.z0) * k;
      mechLine(state, ball.by, ball.lx, ball.lz, x, z, YARN.strip, time);
      ball.lx = x; ball.lz = z;
      const owner = state.players.find((q) => q.i === ball.by);
      for (const q of state.players) if (owner && !allied(state, q, owner) && Math.hypot(q.x - x, q.z - z) <= YARN.bump) bumpPlayer(state, q, x, z, time);
      if (k >= 1) mech.balls.splice(mech.balls.indexOf(ball), 1);
    }
  } else if (theme === 'ribbon') {
    mech.irons.forEach((iron, id) => {
      const p = iron.by ? state.players.find((q) => q.i === iron.by) : null;
      if (p?.task?.kind === 'iron' && p.task.id === id) {
        const mx = p.input.mx || 0, mz = p.input.mz || 0;
        if (Math.hypot(mx, mz) > 0.2) iron.a = Math.atan2(mz, mx);
        const fromX = iron.x, fromZ = iron.z;
        const nx = Math.max(2, Math.min(FIELD.cols - 2, iron.x + Math.cos(iron.a) * IRON.speed * dt));
        const nz = Math.max(2, Math.min(FIELD.rows - 2, iron.z + Math.sin(iron.a) * IRON.speed * dt));
        if (!RIBBON_BOILERS.some(([bx, bz]) => Math.hypot(nx - bx, nz - bz) < 2.1)) { iron.x = nx; iron.z = nz; }
        p.x = iron.x; p.z = iron.z;
        if (!p.input.paint) p.a = iron.a;
        mechLine(state, p.i, fromX, fromZ, iron.x, iron.z, IRON.strip, time);
        for (const q of state.players) if (q !== p && !allied(state, q, p) && Math.hypot(q.x - iron.x, q.z - iron.z) <= IRON.bump) bumpPlayer(state, q, iron.x, iron.z, time);
      } else if (iron.ready <= time) {
        const tx = ironPatrolX(id, time), tz = IRON.rails[id], d = Math.hypot(tx - iron.x, tz - iron.z);
        if (d <= IRON.returnSpeed * dt + 0.25) { iron.a = tx >= iron.x ? 0 : Math.PI; iron.x = tx; iron.z = tz; }
        else { iron.a = Math.atan2(tz - iron.z, tx - iron.x); iron.x += ((tx - iron.x) / d) * IRON.returnSpeed * dt; iron.z += ((tz - iron.z) / d) * IRON.returnSpeed * dt; }
      }
    });
    for (const glob of mech.globs.slice()) {
      const fromX = glob.x;
      glob.x += glob.dir * BELT.globSpeed * dt;
      const done = glob.x >= BELT.x1 || glob.x <= BELT.x0;
      glob.x = Math.max(BELT.x0, Math.min(BELT.x1, glob.x));
      mechLine(state, glob.by, fromX, glob.z, glob.x, glob.z, BELT.globR, time);
      if (done) {
        mech.globs.splice(mech.globs.indexOf(glob), 1);
        mechBurst(state, glob.by, glob.x, glob.z, BELT.overflow, time);
        pushBlast(state, 'glob', glob.x, glob.z, BELT.overflow, glob.by, time);
      }
    }
  }
  for (const p of state.players) {
    if (p.air || p.task || !blockedByWrinkle(p.x, p.z, time, effect)) continue;
    search: for (let r = 0.5; r <= 5; r += 0.5) {
      for (let a = 0; a < 8; a++) {
        const x = p.x + Math.cos(a * Math.PI / 4) * r, z = p.z + Math.sin(a * Math.PI / 4) * r;
        if (x < 0.6 || z < 0.6 || x > FIELD.cols - 0.6 || z > FIELD.rows - 0.6 || blockedByWrinkle(x, z, time, effect)) continue;
        const step = Math.min(r, 9 * dt);
        p.x += ((x - p.x) / r) * step; p.z += ((z - p.z) / r) * step;
        break search;
      }
    }
  }
}
export function strokeOnMech(state, owner, tool, hits, at) {
  const mech = state.mech, painter = state.players.find((q) => q.i === owner);
  if (!mech || !painter || !zipPaints(state)) return;
  if (mech.pads) {
    SPONGE_PADS.forEach(([sx, sz], id) => {
      const pad = mech.pads[id];
      if (pad.ready > at || !hits.some(([x, z]) => Math.hypot(x - sx, z - sz) <= 2.5)) return;
      const amount = tool.rate / PAD.fill, holder = pad.by ? state.players.find((q) => q.i === pad.by) : null;
      if (holder && !allied(state, holder, painter)) {
        pad.c -= amount;
        if (pad.c <= 0) { pad.c = 0; pad.by = 0; }
      } else { pad.by = owner; pad.c = Math.min(1, pad.c + amount); }
    });
  }
  if (mech.globs) {
    const [hx, hz] = hits[hits.length - 1];
    const band = BELT.bands.find(([z0, z1]) => hz >= z0 && hz <= z1);
    if (!band || hx <= BELT.x0 || hx >= BELT.x1 || mech.globs.some((g) => g.dir === band[2]) || (painter.globAt || 0) > at) return;
    painter.globAt = at + BELT.every;
    state.globSerial = (state.globSerial || 0) + 1;
    mech.globs.push({ id: state.globSerial, by: owner, x: hx, z: (band[0] + band[1]) / 2, dir: band[2] });
  }
}
export function mechPrompt(state, p, time, openAt) {
  const effect = state?.effect, theme = effect?.mapTheme || state?.mapTheme || 'canyon';
  if (!p || effect?.flat) return null;
  const wait = (verb, name, readyAt, span, busyBy) => {
    if (time < openAt) return { verb, name, ready: false, secs: Math.ceil(openAt - time), span: openAt, tip: `${name} ${Math.ceil(openAt - time)} 秒后开放` };
    if (busyBy) return { verb, name: '有人在用', ready: false, busyBy, tip: `${name}有人在用` };
    if (readyAt > time) {
      const left = readyAt - time;
      const secs = left < 2 ? Math.max(0.1, Math.ceil(left * 10 - 1e-8) / 10) : Math.ceil(left);
      return { verb, name, ready: false, secs, span, tip: `${name} ${secs} 秒后可用` };
    }
    return null;
  };
  if (theme === 'canyon') {
    const zip = effect.zip;
    if (!zip) return null;
    if ((p.ride ?? -1) >= 0) {
      const s = zip.sliders[p.ride], left = s.dir > 0 ? ZIP.x1 - s.x : s.x - ZIP.x0;
      return { verb: '拉', name: '松手停', ready: true, riding: true, hold: 1 - left / (ZIP.x1 - ZIP.x0), tip: '松手就停' };
    }
    const s = zip.sliders.filter((q) => Math.hypot(q.x - p.x, CANYON.z - p.z) <= ZIP.reach).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (!s) return null;
    return wait('拉', '拉链头', s.ready || 0, ZIP.cooldown, s.by) || { verb: '拉', name: '按住', ready: true, tip: '按住 F 骑拉链头，摇杆定方向' };
  }
  const mech = effect.mech;
  if (!mech) return null;
  if (theme === 'turntable') {
    if (p.task?.kind === 'crank') return { verb: '摇', name: '松手甩', ready: true, riding: true, hold: Math.min(1, (time - p.task.at) / CRANK.full), tip: '松手甩出颜色，蓄得越久甩得越远' };
    if (Math.hypot(p.x - CRANK.x, p.z - CRANK.z) > CRANK.reach) return null;
    return wait('摇', '曲柄', mech.crank.ready, CRANK.cooldown, mech.crank.by) || { verb: '摇', name: '按住', ready: true, tip: '按住 F 摇曲柄，松手甩出颜色' };
  }
  if (theme === 'zipline') {
    if (p.task?.kind === 'hanger') {
      const line = mech.lines[p.task.id];
      if (!line) return null;
      const hint = hangerHint(p.task.id, line.dir > 0 ? 0 : 1, true);
      return { ...hint, riding: true, hold: line.dir > 0 ? line.k : 1 - line.k };
    }
    const near = hangerChoice(mech, p, time);
    if (near && !near.blocked) return wait('滑', '滑索', 0, HANGER.cooldown, 0) || hangerHint(near.id, near.end);
    const i = ZIPLINE_TOWERS.findIndex((_, k) => { const [sx, sz] = yarnSpot(k); return Math.hypot(p.x - sx, p.z - sz) <= YARN.reach; });
    if (near && (i < 0 || mech.towers[i] > time)) return wait('滑', '滑索', near.line.ready, HANGER.cooldown, near.line.by);
    if (i < 0) return null;
    return wait('推', '毛线球', mech.towers[i], YARN.cooldown, 0) || { verb: '推', name: '点按', ready: true, tip: '按 F 推下毛线球' };
  }
  if (theme === 'ribbon') {
    if (p.task?.kind === 'iron') { const iron = mech.irons[p.task.id]; return { verb: '开', name: '点按下车', ready: true, riding: true, hold: 1 - Math.max(0, iron.until - time) / IRON.drive, tip: '摇杆转向，按 F 下车' }; }
    const iron = mech.irons.filter((q) => Math.hypot(p.x - q.x, p.z - q.z) <= IRON.reach)[0];
    if (!iron) return null;
    return wait('开', '熨斗', iron.ready, IRON.cooldown, iron.by) || { verb: '开', name: '点按', ready: true, tip: '按 F 开熨斗' };
  }
  if (theme === 'sponge') {
    if (p.task?.kind === 'tear') return { verb: '撕', name: '按住', ready: true, riding: true, hold: Math.min(1, (time - p.task.at) / GATE.hold), tip: '按住撕开' };
    const id = nearbyGate(p);
    if (id < 0) return null;
    const blocked = wait('撕', '魔术贴门', mech.gateReady?.[id] || 0, GATE.cooldown, gateUser(state, id));
    if (blocked) return blocked;
    const orientation = ((effect.velcroMask ?? 12) >> id) & 1 ? '横' : '竖';
    return { verb: '撕', name: '转' + orientation + '门', ready: true, tip: `按住 F 把门转成${orientation}向` };
  }
  return null;
}
function throwBomb(state, p, time) {
  const def = ITEMS.bomb, aim = p.input.aim, a = Number.isFinite(aim?.a) ? aim.a : p.a;
  const d = Math.max(def.min, Math.min(def.max, Number.isFinite(aim?.d) ? aim.d : def.range));
  state.shots ||= []; state.shotSerial = (state.shotSerial || 0) + 1;
  state.shots.push({ id: state.shotSerial, by: p.i, x0: p.x, z0: p.z,
    x1: Math.max(1, Math.min(FIELD.cols - 1, p.x + Math.cos(a) * d)), z1: Math.max(1, Math.min(FIELD.rows - 1, p.z + Math.sin(a) * d)),
    at: time, dur: def.flight, h: def.height });
  p.a = a;
}
function landBomb(state, shot, time) {
  const def = ITEMS.bomb, owner = state.players.find((q) => q.i === shot.by);
  if (!owner) return;
  if (state.mode !== 'pattern') burstPaint(state, owner.i, shot.x1, shot.z1, def.radius, time, 13);
  clearEnemies(state, owner, shot.x1, shot.z1, def.radius + 0.2);
  for (const q of state.players) {
    if (allied(state, q, owner) || q.air || q.task?.kind === 'hanger' || (q.shieldUntil || 0) > time) continue;
    if (Math.hypot(q.x - shot.x1, q.z - shot.z1) > def.radius) continue;
    q.stunUntil = time + def.stun; q.mess = Math.max(q.mess || 0, def.stun); q.messBy = owner.i;
    owner.messes = (owner.messes || 0) + 1;
  }
  pushBlast(state, 'bomb', shot.x1, shot.z1, def.radius, owner.i, time);
}
function useHeldItem(state, p, time) {
  const def = ITEMS[p.item];
  if (!def) return;
  if (p.item === 'bomb') throwBomb(state, p, time);
  else if (p.item === 'boot') {
    const mx = p.input.mx || 0, mz = p.input.mz || 0, a = Math.hypot(mx, mz) > 0.1 ? Math.atan2(mz, mx) : p.a;
    launchPlayer(p, p.x + Math.cos(a) * def.hop, p.z + Math.sin(a) * def.hop, time, state.effect, 'boot', def.flight, def.height);
  } else if (p.item === 'star') p.starUntil = time + def.time;
  else if (p.item === 'shield') { p.shieldUntil = time + def.time; p.mess = 0; p.stunUntil = 0; }
  p.uses = Math.max(0, (p.uses || 1) - 1);
  if (!p.uses) p.item = null;
  state.lastUse = { kind: def.kind, by: p.i, x: p.x, z: p.z, at: time };
}
function stepItems(state, dt, time) {
  state.items ||= [];
  state.items = state.items.filter((it) => time < it.until);
  state.itemClock = (state.itemClock || 0) + dt;
  while (state.items.length < ITEMS.maxOnField && (state.itemClock >= ITEMS.spawnEvery || (time >= 0.8 && (state.itemSerial || 0) < 2))) {
    if (state.itemClock >= ITEMS.spawnEvery) state.itemClock -= ITEMS.spawnEvery;
    state.itemSerial = (state.itemSerial || 0) + 1;
    const rng = makeRng(hash32((state.seed || 1) * 131071 + state.itemSerial * 8191));
    const def = WORKSHOP_ITEMS[(state.itemSerial - 1 + Math.floor(rng() * WORKSHOP_ITEMS.length)) % WORKSHOP_ITEMS.length];
    const freeSpots = ITEM_SPOTS.filter(([sx, sz]) => !state.items.some((it) => Math.hypot(it.x - sx, it.z - sz) < 2));
    const pool = freeSpots.length ? freeSpots : ITEM_SPOTS;
    const [ix, iz] = pool[(state.itemSerial - 1 + Math.floor(rng() * pool.length)) % pool.length];
    const at = Math.round((time + ITEMS.warn) * 10) / 10;
    state.items.push({ id: 'it-' + state.itemSerial, kind: def.kind, name: def.name, icon: def.icon, x: ix, z: iz, at, until: Math.round((at + ITEMS.life) * 10) / 10 });
  }
  for (let idx = state.items.length - 1; idx >= 0; idx--) {
    const it = state.items[idx];
    if ((it.at || 0) > time) continue;
    let picker = null, bestD = ITEMS.pickup;
    for (const p of state.players) {
      if (p.isBot && (p.team === 2 || Math.hypot(p.input?.mx || 0, p.input?.mz || 0) < 0.06)) continue;
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d <= bestD) { bestD = d; picker = p; }
    }
    if (!picker) continue;
    state.items.splice(idx, 1);
    picker.item = it.kind; picker.uses = ITEMS[it.kind]?.uses || 1; picker.itemHeld = !!picker.input.item;
    state.lastItem = { id: it.id, kind: it.kind, name: it.name, icon: it.icon, by: picker.i, x: it.x, z: it.z, at: time };
  }
  for (const p of state.players) {
    const pressed = !!p.input.item, was = !!p.itemHeld;
    p.itemHeld = pressed;
    const locked = p.air || (p.stunUntil || 0) > time || ((p.ride != null || p.task) && p.item === 'boot');
    if (p.item && !locked && (p.item === 'bomb' ? (was && !pressed) : (pressed && !was))) useHeldItem(state, p, time);
    if (p.shieldUntil && time >= p.shieldUntil) {
      p.shieldUntil = 0;
      if (state.mode !== 'pattern') burstPaint(state, p.i, p.x, p.z, ITEMS.shield.burst, time, 14);
      clearEnemies(state, p, p.x, p.z, ITEMS.shield.burst + 0.2);
      pushBlast(state, 'shield', p.x, p.z, ITEMS.shield.burst, p.i, time);
    }
  }
  if (state.shots?.length) {
    for (const shot of state.shots.slice()) {
      if (time - shot.at < shot.dur) continue;
      state.shots.splice(state.shots.indexOf(shot), 1);
      landBomb(state, shot, time);
    }
  }
}

let _stepDefense = null;
export function bindStepDefense(fn) { _stepDefense = fn; }

export function stepWorkshop(state, dt) {
  const time = state.time || 0, effect = state.effect;
  const theme = state.mapTheme || effect?.mapTheme || 'canyon';
  effect.mapTheme = theme;
  effect.time = time;
  if (_stepDefense) _stepDefense(state, dt);
  const machinesOpen = !effect.flat && time >= machinesOpenAt(state);
  const canyonRules = !effect.flat && theme === 'canyon';
  if (dt > 0) stepAirborne(state, time);
  if (canyonRules) {
    state.zip ||= createZip();
    effect.zip = state.zip;
    if (dt > 0) stepZip(state, dt, time, machinesOpen);
    if (dt > 0) stepButtons(state, time);
  } else if (!effect.flat && dt > 0) stepMech(state, dt, time, machinesOpen, theme);
  if (canyonRules) for (const p of state.players) {
    if (p.air || p.ride != null) continue;
    if (canyonBlocks(p.x, p.z, effect) || (Math.abs(p.z - CANYON.z) < CANYON.half + 0.1 && !canyonCrossingAt(p.x, effect))) {
      const step = 7 * Math.max(dt, 0);
      p.z = p.z < CANYON.z ? Math.max(20.25, p.z - step) : Math.min(23.75, p.z + step);
    }
  }
  if (dt > 0) stepItems(state, dt, time);
  state.blasts = (state.blasts || []).filter((b) => time - b.at < 2);
  if (theme === 'sponge' && !Number.isInteger(effect.velcroMask)) effect.velcroMask = 12;
  if (dt > 0 && !effect.flat && state.mode !== 'pattern') {
    for (const p of state.players) {
      if (p.air || p.ride != null || p.task) continue;
      const inDefZone = state.mode === 'defense' && DEFENSE_ZONES.some(z => Math.hypot(p.x - z.x, p.z - z.z) <= z.r + 1.2);
      if (inDefZone) continue;
      if (theme === 'turntable') {
        const dx = p.x - 32, dz = p.z - 22, r = Math.hypot(dx, dz);
        if (r > 1.55 && r <= 10.8) {
          const ang = Math.atan2(dz, dx) + (r <= 5.2 ? -0.45 : 0.38) * dt;
          const nx = 32 + Math.cos(ang) * r, nz = 22 + Math.sin(ang) * r;
          if (!blockedByWrinkle(nx, nz, time, effect)) { p.x = nx; p.z = nz; }
        }
      } else if (theme === 'ribbon' && p.x >= BELT.x0 && p.x <= BELT.x1) {
        const band = BELT.bands.find(([z0, z1]) => p.z >= z0 && p.z <= z1);
        if (band) p.x = Math.max(1, Math.min(FIELD.cols - 1, p.x + band[2] * BELT.carry * dt));
      }
    }
  }
  state.flowClock = (state.flowClock || 0) + dt;
  if (state.flowClock < 0.4) return;
  state.flowClock %= 0.4;
  const stamp = Math.round(time * 1000) * 16 + 9;
  if (theme === 'ribbon' && !effect.flat && state.mode !== 'pattern' && state.mode !== 'defense' && state.mech) {
    for (const iron of state.mech.irons) if (!iron.by && iron.ready <= time) paintBlob(state.grid, iron.x, iron.z, 1.35, 0, null, stamp);
  }
  state.pools = (state.pools || []).filter(pool => time < pool.until);
  for (const pool of state.pools) {
    const age = Math.max(0, Math.min(1, (time - (pool.at ?? (pool.until - POOL_LIFE))) / POOL_LIFE));
    const bub = TOOLS.bubble, rMax = bub.poolTo, grown = {};
    const grow = paintBlob(state.grid, pool.x, pool.z, bub.poolFrom + (rMax - bub.poolFrom) * age, pool.owner, null, stamp, grown);
    if (grow) recordPaintCoverage(state, pool.owner, grow, grown);
    let tx = pool.x, tz = pool.z, best = wrinkleHeight(tx, tz, time, effect);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = Math.max(1, Math.min(FIELD.cols - 1, pool.x + dx)), z = Math.max(1, Math.min(FIELD.rows - 1, pool.z + dz));
      const h = wrinkleHeight(x, z, time, effect);
      if (h < best - 0.015) { tx = x; tz = z; best = h; }
    }
    const lost = {};
    if (theme === 'ribbon' && pool.x >= 10 && pool.x <= 54) {
      if (pool.z >= 12.5 && pool.z <= 16.5) tx = Math.min(54, tx + 1.6);
      else if (pool.z >= 27.5 && pool.z <= 31.5) tx = Math.max(10, tx - 1.6);
    }
    const changed = paintLine(state.grid, pool.x, pool.z, tx, tz, 1.05, pool.owner, stamp, lost);
    pool.x = tx; pool.z = tz;
    recordPaintCoverage(state, pool.owner, changed, lost);
  }
}
