// 奇想染坊 · 地形玩法规则层（机关开关 / 可开合便桥 / 染料扩散）
// 纯逻辑：不读写 DOM、存储或运行时单例，浏览器与 Node QA 同时加载，和 js/shared/dye.js 同族。
//
// 坐标系与 js/shared/dye.js、js/games/dye/dye-field.js 完全一致：
//   格坐标 x∈[0,FIELD.cols)、z∈[0,FIELD.rows)，格索引 i = z * FIELD.cols + x；
//   世界坐标 worldX = (x - FIELD.cols/2) * FIELD.cell，worldZ 同理。
//   createTerrain 只用 FIELD 的 cols/rows 做边界，与 createGrid 的索引规则一字不差。
//
// 确定性约定（联机与 QA 都靠这一条）：
//   1. 所有随机数都来自 seed 派生的 xorshift32，本文件不调用任何随机数或挂钟 API；
//   2. 扩散每 tick 用双缓冲推进（先读旧值铺满 next，再整体交换），结果与遍历顺序无关；
//   3. 同一 seed + 同一 dt 序列 = 逐字节相同的 spread 数组。
import { FIELD, DEFENSE_ZONES } from './dye.js';

export const TERRAIN = Object.freeze({
  liftTime: 2,           // 机关抬升持续秒数，到时自动落下
  liftRadius: 2,         // 抬升区半径：5×5 格去掉中心那一格（中心留给人踩）
  spreadInterval: 0.5,   // 染料每格蔓延间隔（秒）
  spreadMax: 3,          // 染料最高层数
  switchCount: 3,        // 机关开关数量
  bridgeCount: 2,        // 便桥数量
  bridgeLength: 7,       // 每座桥跨越的格数
  bridgeWidth: 2,        // 每座桥的格宽
  maxTicksPerStep: 8,    // 单次 stepTerrain 最多补的扩散 tick（防长卡顿后爆量）
});

const COLS = FIELD.cols;
const ROWS = FIELD.rows;
const COUNT = COLS * ROWS;
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];   // 固定顺序：左 右 上 下

const inBounds = (x, z) => x >= 0 && z >= 0 && x < COLS && z < ROWS;
const at = (x, z) => z * COLS + x;

// ——— seed 派生随机 ———
// xorshift32：与 dye.js 里的 makeRng 同一族，但本文件自持一份，地形结果不受他处改动牵连。
function makeRng(seed) {
  let s = seed >>> 0 || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
function seedOf(seed) {
  const n = Number.isFinite(seed) ? Math.floor(seed) : 1;
  return n >>> 0;
}
function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = list[i]; list[i] = list[j]; list[j] = t;
  }
  return list;
}

// ——— 机关、缝线、防御区的位置表（只读引用，避免新机关压到旧机关上）———
const MACHINE_SPOTS = [[32, 19.2], [32, 24.8], [32, 11], [32, 33], [10, 22], [54, 22]];
const ZONE_SPOTS = DEFENSE_ZONES.map((z) => [z.x, z.z, z.r]);
const nearSeam = (x, z) => x > 21 && x < 43 && Math.abs(z - 22) < 4.4;   // 布中央那道会下陷的缝
const nearMachine = (x, z, r) => MACHINE_SPOTS.some(([mx, mz]) => Math.hypot(mx - x, mz - z) < r);
const nearZone = (x, z, pad) => ZONE_SPOTS.some(([zx, zz, zr]) => Math.hypot(zx - x, zz - z) < zr + pad);

// 开关候选：规则网格，seed 打乱后按"离得开"的原则挑 3 个。
const SWITCH_POOL = (() => {
  const out = [];
  for (let z = 6; z <= 36; z += 6) for (let x = 8; x <= 52; x += 6) out.push([x, z]);
  return out;
})();

// 便桥候选：横桥（沿 x 长 7 格）与竖桥（沿 z 长 7 格）各一半。
const SPAN_POOL = (() => {
  const out = [];
  const xs = [6, 12, 18, 26, 34, 42, 48];
  const zs = [8, 12, 16, 26, 30, 34];
  for (const z0 of zs) for (const x0 of xs) {
    out.push({ vertical: false, x0, z0 });
    out.push({ vertical: true, x0, z0 });
  }
  return out;
})();

function liftCells(x, z) {
  const out = [];
  const r = TERRAIN.liftRadius;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (!dx && !dz) continue;                       // 中心格留给人站
    const nx = x + dx, nz = z + dz;
    if (inBounds(nx, nz)) out.push(at(nx, nz));
  }
  return out;
}

function spanCells(span) {
  const out = [];
  const { vertical, x0, z0 } = span;
  for (let k = 0; k < TERRAIN.bridgeLength; k++) {
    for (let w = 0; w < TERRAIN.bridgeWidth; w++) {
      const x = vertical ? x0 + w : x0 + k;
      const z = vertical ? z0 + k : z0 + w;
      if (inBounds(x, z)) out.push(at(x, z));
    }
  }
  return out;
}

function spanFits(cells, switches, taken) {
  for (const i of cells) {
    if (taken.has(i)) return false;
    const x = i % COLS, z = (i / COLS) | 0;
    if (nearSeam(x, z)) return false;
    if (nearMachine(x, z, 2.5)) return false;
    for (const sw of switches) if (Math.max(Math.abs(sw.x - x), Math.abs(sw.z - z)) <= 3) return false;
  }
  return true;
}

// ——— 创建 ———
// 返回 { seed, switches:[{id,x,z,on}], bridges:[{id,cells,open}], spread:Uint8Array }
// 额外字段（不是接口要求，给场景层与调试用）：tint / liftUntil / bridgeMask / clock / until / spreadVersion
// 第 7 组第 5 项：两张布面——平缓新手布（无机关无桥）与带岔路的进阶布（现有关卡配置）
export const TERRAIN_LAYOUTS = Object.freeze({
  flat: { id: 'flat', name: '平缓新手布', note: '没有裂谷和机关，专心练走位与喷染', switchCount: 0, bridgeCount: 0 },
  forked: { id: 'forked', name: '岔路进阶布', note: '横穿拉链裂谷，有便桥、高台、导流三类机关，路线可以绕也可以抢', switchCount: TERRAIN.switchCount, bridgeCount: TERRAIN.bridgeCount },
});

export function createTerrain(seed, layout = 'forked') {
  const cfg = TERRAIN_LAYOUTS[layout] || TERRAIN_LAYOUTS.forked;
  const s = seedOf(seed);
  const rng = makeRng(s ^ 0x85ebca6b);

  // 1) 3 个机关开关：彼此至少隔 9 格，抬升区不会叠在一起。
  const switches = [];
  const pool = shuffle(SWITCH_POOL.slice(), rng);
  for (const [x, z] of pool) {
    if (switches.length >= cfg.switchCount) break;
    if (nearSeam(x, z) || nearMachine(x, z, 7) || nearZone(x, z, 2)) continue;
    if (switches.some((sw) => Math.hypot(sw.x - x, sw.z - z) < 9)) continue;
    switches.push({ id: `switch-${switches.length + 1}`, x, z, on: false, armed: true, cells: liftCells(x, z) });
  }
  // 兜底：候选全被挤掉时也给足 3 个（固定位置，仍然确定）。
  const FALLBACK = [[12, 10], [50, 10], [12, 34], [50, 34]];
  for (const [x, z] of FALLBACK) {
    if (switches.length >= cfg.switchCount) break;
    if (switches.some((sw) => sw.x === x && sw.z === z)) continue;
    switches.push({ id: `switch-${switches.length + 1}`, x, z, on: false, armed: true, cells: liftCells(x, z) });
  }

  // 2) 2 座便桥：横桥由 switch-1 控制，竖桥由 switch-2 控制；switch-3 只管抬升不连桥。
  const bridges = [];
  const taken = new Set();
  const spans = shuffle(SPAN_POOL.slice(), rng);
  for (const span of spans) {
    if (bridges.length >= cfg.bridgeCount) break;
    const cells = spanCells(span);
    if (!cells.length || !spanFits(cells, switches, taken)) continue;
    for (const i of cells) taken.add(i);
    bridges.push({
      id: `bridge-${bridges.length + 1}`,
      cells,
      open: false,
      switchId: switches[bridges.length]?.id || switches[0]?.id || null,
      vertical: span.vertical,
    });
  }
  const SPAN_FALLBACK = [{ vertical: false, x0: 6, z0: 8 }, { vertical: true, x0: 48, z0: 30 }];
  for (const span of SPAN_FALLBACK) {
    if (bridges.length >= cfg.bridgeCount) break;
    const cells = spanCells(span);
    for (const i of cells) taken.add(i);
    bridges.push({
      id: `bridge-${bridges.length + 1}`,
      cells,
      open: false,
      switchId: switches[bridges.length]?.id || switches[0]?.id || null,
      vertical: span.vertical,
    });
  }

  const spread = new Uint8Array(COUNT);
  const tint = new Uint8Array(COUNT);
  const liftUntil = new Float64Array(COUNT);
  const bridgeMask = new Uint8Array(COUNT);
  bridges.forEach((b, k) => { for (const i of b.cells) bridgeMask[i] = k + 1; });

  const terrain = {
    seed: s,
    switches,
    bridges,
    spread,
    tint,
    liftUntil,
    bridgeMask,
    clock: 0,
    until: Object.create(null),
    spreadClock: 0,
    spreadVersion: 0,
    switchById: new Map(switches.map((sw) => [sw.id, sw])),
    _next: new Uint8Array(COUNT),
    _nextTint: new Uint8Array(COUNT),
  };

  // 3) 染料初始种：4~6 个高浓度斑块，位置同样只由 seed 决定。
  const blocked = new Set();
  for (const sw of switches) {
    blocked.add(at(sw.x, sw.z));
    for (const i of sw.cells) blocked.add(i);
  }
  for (const i of taken) blocked.add(i);
  const seedCount = 4 + Math.floor(rng() * 3);
  for (let k = 0; k < seedCount; k++) {
    for (let attempt = 0; attempt < 32; attempt++) {
      const x = 4 + Math.floor(rng() * (COLS - 8));
      const z = 4 + Math.floor(rng() * (ROWS - 8));
      const i = at(x, z);
      if (blocked.has(i) || spread[i]) continue;
      if (nearMachine(x, z, 2)) continue;
      spread[i] = TERRAIN.spreadMax;
      tint[i] = 1 + (k % 3);
      break;
    }
  }
  return terrain;
}

// ——— 可选扩展：往某格灌一口染料 ———
// 接口清单里没有它，是留给接线用的一根针：玩家在格子上落笔/踩到自己的颜色时调一下，
// 该格就变成高浓度染料源，之后每 0.5 秒自己往四邻长（每格最多 3 层）。
// 同一格重复灌同一色不涨版本号，可以每帧放心调。
export function seepTerrain(terrain, x, z, tint = 1, level = TERRAIN.spreadMax) {
  if (!terrain || !terrain.spread) return 0;
  const gx = Math.floor(x), gz = Math.floor(z);
  if (!inBounds(gx, gz)) return 0;
  const i = at(gx, gz);
  const t = tint >= 1 && tint <= 3 ? tint : 1;
  const v = Math.max(1, Math.min(TERRAIN.spreadMax, level | 0));
  if (terrain.spread[i] >= v && terrain.tint[i] === t) return 0;
  terrain.spread[i] = v;
  terrain.tint[i] = t;
  terrain.spreadVersion++;
  return v;
}

// ——— 查询 ———
export function spreadAt(terrain, x, z) {
  if (!terrain || !terrain.spread) return 0;
  const gx = Math.floor(x), gz = Math.floor(z);
  if (!inBounds(gx, gz)) return 0;              // 越界不读，返回 0（未染色）
  return terrain.spread[at(gx, gz)];
}

// true = 该格不可站立：桥没展开、或者正被机关抬起来。
export function terrainBlocks(terrain, x, z) {
  if (!terrain || !terrain.bridgeMask) return false;
  const gx = Math.floor(x), gz = Math.floor(z);
  if (!inBounds(gx, gz)) return true;           // 布面以外一律站不住
  const i = at(gx, gz);
  const mask = terrain.bridgeMask[i];
  if (mask && !terrain.bridges[mask - 1].open) return true;
  return terrain.liftUntil[i] > terrain.clock;
}

// 这一格上有没有机关开关（踩踏判定也用它）。
export function switchAt(terrain, x, z) {
  if (!terrain || !terrain.switches) return null;
  const gx = Math.floor(x), gz = Math.floor(z);
  for (const sw of terrain.switches) if (sw.x === gx && sw.z === gz) return sw;
  return null;
}

// ——— 机关开关 ———
// on 省略 = 取反；返回 { changed, lifted }，lifted 是这次被抬起来的格索引。
export function flipSwitch(terrain, id, on) {
  if (!terrain || !terrain.switches) return { changed: false, lifted: [] };
  const sw = typeof id === 'number' ? terrain.switches[id] : terrain.switchById.get(id);
  if (!sw) return { changed: false, lifted: [] };
  const want = on === undefined ? !sw.on : !!on;
  if (want === sw.on) return { changed: false, lifted: [] };
  sw.on = want;
  if (!want) {
    terrain.until[sw.id] = 0;
    for (const i of sw.cells) terrain.liftUntil[i] = 0;
    syncBridges(terrain);
    return { changed: true, lifted: [] };
  }
  const until = terrain.clock + TERRAIN.liftTime;
  terrain.until[sw.id] = until;
  for (const i of sw.cells) terrain.liftUntil[i] = until;
  syncBridges(terrain);
  return { changed: true, lifted: sw.cells.slice() };
}

function syncBridges(terrain) {
  for (const b of terrain.bridges) {
    const sw = terrain.switchById.get(b.switchId);
    const open = !!(sw && sw.on);
    if (b.open !== open) b.open = open;
  }
}

// ——— 推进 ———
// players 传 [{x,z}, ...]（格坐标，和 createPlayer 的 p.x/p.z 同一套）；不传就只走计时与扩散。
// 返回摘要（不影响调用方，调试/断言用）。
export function stepTerrain(terrain, dt, players) {
  if (!terrain || !terrain.spread) return null;
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  if (!step) return terrainSummary(terrain);
  terrain.clock += step;

  // 1) 抬升满 liftTime 秒自动落下
  for (const sw of terrain.switches) {
    if (!sw.on) continue;
    if (terrain.clock < (terrain.until[sw.id] || 0)) continue;
    sw.on = false;
    terrain.until[sw.id] = 0;
    for (const i of sw.cells) terrain.liftUntil[i] = 0;
  }

  // 2) 踩踏：只在"没人踩 → 有人踩"那一下扳动，站着不动不会反复重开
  const list = Array.isArray(players) ? players : [];
  for (const sw of terrain.switches) {
    let standing = false;
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      if (Math.floor(p.x) === sw.x && Math.floor(p.z) === sw.z) { standing = true; break; }
    }
    if (!standing) { sw.armed = true; continue; }
    if (!sw.armed) continue;
    sw.armed = false;
    flipSwitch(terrain, sw.id, true);
  }

  // 3) 被抬起的布把站在上面的角色挤到最近的落脚点（同 dye.js 里便桥收起时的处理风格）
  for (const p of list) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    pushOutOfLift(terrain, p);
  }

  // 4) 染料扩散：每 0.5 秒一个 tick，长卡顿一次最多补 maxTicksPerStep 个
  terrain.spreadClock += step;
  let ticks = 0;
  while (terrain.spreadClock >= TERRAIN.spreadInterval && ticks < TERRAIN.maxTicksPerStep) {
    terrain.spreadClock -= TERRAIN.spreadInterval;
    spreadTick(terrain);
    ticks++;
  }
  if (terrain.spreadClock >= TERRAIN.spreadInterval) terrain.spreadClock = TERRAIN.spreadInterval;

  syncBridges(terrain);
  return terrainSummary(terrain);
}

function pushOutOfLift(terrain, p) {
  const gx = Math.floor(p.x), gz = Math.floor(p.z);
  if (!inBounds(gx, gz)) return;
  if (terrain.liftUntil[at(gx, gz)] <= terrain.clock) return;
  let best = null, bestD = Infinity;
  for (const sw of terrain.switches) {
    if (!sw.on) continue;
    const d = Math.hypot(sw.x - gx, sw.z - gz);
    if (d < bestD) { bestD = d; best = sw; }
  }
  if (!best) return;
  const dx = Math.sign(gx - best.x) || 1;
  const dz = Math.sign(gz - best.z);
  for (let k = 1; k <= 4; k++) {
    const nx = gx + dx * k, nz = gz + dz * k;
    if (!inBounds(nx, nz)) break;
    if (terrainBlocks(terrain, nx, nz)) continue;   // 抬升区外还有没展开的桥挡着就继续找
    p.x = nx + 0.5; p.z = nz + 0.5;
    return;
  }
}

// 一个扩散 tick：每格向四邻推进一层，最高 spreadMax 层，越界不写。
// 双缓冲 + 固定判据 → 与遍历顺序无关：同 tick 内两片染料抢同一格时，先写入者占位。
function spreadTick(terrain) {
  const cur = terrain.spread, next = terrain._next;
  const tint = terrain.tint, nextTint = terrain._nextTint;
  next.set(cur);
  nextTint.set(tint);
  let grown = 0;
  for (let z = 0; z < ROWS; z++) {
    for (let x = 0; x < COLS; x++) {
      const i = z * COLS + x;
      const v = cur[i];
      if (v <= 1) continue;                      // 0 是没染，1 是最外层，都不再往外推
      const t = tint[i];
      if (!t) continue;
      const want = v - 1;                        // v≤3 ⇒ want≤2，永远写不出第 4 层
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d][0], nz = z + DIRS[d][1];
        if (!inBounds(nx, nz)) continue;         // 越界不写
        const j = nz * COLS + nx;
        if (nextTint[j] && nextTint[j] !== t) continue;   // 只往同色或空白格蔓延
        if (want <= next[j]) continue;                    // 已经有更浓的不覆盖
        next[j] = want;
        nextTint[j] = t;
        grown++;
      }
    }
  }
  cur.set(next);
  tint.set(nextTint);
  if (grown) terrain.spreadVersion++;
  return grown;
}

// ——— 摘要（调试 / 断言用，不含随机源）———
export function terrainSummary(terrain) {
  if (!terrain) return null;
  let painted = 0, dense = 0;
  for (let i = 0; i < COUNT; i++) {
    const v = terrain.spread[i];
    if (v > 0) { painted++; if (v >= TERRAIN.spreadMax) dense++; }
  }
  let liftedCount = 0;
  for (let i = 0; i < COUNT; i++) if (terrain.liftUntil[i] > terrain.clock) liftedCount++;
  return {
    seed: terrain.seed,
    clock: terrain.clock,
    switches: terrain.switches.map((sw) => ({ id: sw.id, x: sw.x, z: sw.z, on: sw.on })),
    bridges: terrain.bridges.map((b) => ({ id: b.id, open: b.open, switchId: b.switchId, cells: b.cells.length })),
    liftedCount,
    painted,
    dense,
    spreadVersion: terrain.spreadVersion,
  };
}
