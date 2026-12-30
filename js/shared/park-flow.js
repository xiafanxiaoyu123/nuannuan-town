// 星梦海湾游乐园的模块化 Core & Shell 拼搭、蓝图导入导出与旋转、蜿蜒排队检测、4m×4m 空间热力栅格，以及 Phase 3 流场寻路与 Utility AI 效用决策。
// 纯领域层：仅依赖 ./park-ops-catalog.js、./park-scenery.js、./park-economy.js，严禁引用 DOM/Three/core。
import {
  CORE_SHELL_COST, CORE_SHELL_THEMES, CORE_SHELL_SOCKETS, PATH_KIND_IDS,
  groupArchetypeOf,
} from './park-ops-catalog.js';
import {
  MAX_SCENERY, MAX_PATHS, SCENERY_IDS, sceneryOf, pathOf, snapPath, groundY,
  placementIssue, prestige, negativeRadiationAt, allPathTiles, rideSpot, rideBody,
  normalizePathDir, normalizePathKind, pathDirVec, weatherOf,
} from './park-scenery.js';
import { gateElasticity } from './park-economy.js';

export const HEAT_CELL_SIZE = 4;

const THEME_IDS = Object.freeze(CORE_SHELL_THEMES.map((t) => t.id));
const MAX_BP_ITEMS = 36;
const MAX_BP_PATHS = 64;
const MAX_BP_OFFSET = 24;
const HEAT_MIN = -44;
const HEAT_MAX = 44;

const isDict = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const r2 = (n) => Math.round(n * 100) / 100;

export const isShellEligible = (id) => Boolean(sceneryOf(id)?.shop) || id === 'sv_staffroom';

export function normalizeShellConfig(raw) {
  if (!isDict(raw)) return null;
  const sh = THEME_IDS.includes(raw.sh) ? raw.sh : undefined;
  let sk;
  if (isDict(raw.sk)) {
    const clean = {};
    if (CORE_SHELL_SOCKETS.roof.includes(raw.sk.r)) clean.r = raw.sk.r;
    if (CORE_SHELL_SOCKETS.sign.includes(raw.sk.s)) clean.s = raw.sk.s;
    if (CORE_SHELL_SOCKETS.trim.includes(raw.sk.t)) clean.t = raw.sk.t;
    if (raw.sk.w === 1) clean.w = 1;
    if (Object.keys(clean).length > 0) sk = clean;
  }
  if (!sh && !sk) return null;
  return { ...(sh ? { sh } : {}), ...(sk ? { sk } : {}) };
}

export function validShellConfig(raw) {
  if (!isDict(raw)) return false;
  if (!Object.keys(raw).every((k) => k === 'sh' || k === 'sk')) return false;
  if (raw.sh === undefined && raw.sk === undefined) return false;
  if (raw.sh !== undefined && !THEME_IDS.includes(raw.sh)) return false;
  if (raw.sk !== undefined) {
    if (!isDict(raw.sk)) return false;
    const keys = Object.keys(raw.sk);
    if (!keys.every((k) => k === 'r' || k === 's' || k === 't' || k === 'w')) return false;
    if (raw.sk.r !== undefined && !CORE_SHELL_SOCKETS.roof.includes(raw.sk.r)) return false;
    if (raw.sk.s !== undefined && !CORE_SHELL_SOCKETS.sign.includes(raw.sk.s)) return false;
    if (raw.sk.t !== undefined && !CORE_SHELL_SOCKETS.trim.includes(raw.sk.t)) return false;
    if (raw.sk.w !== undefined && raw.sk.w !== 0 && raw.sk.w !== 1) return false;
  }
  return true;
}

export const BUILT_IN_BLUEPRINTS = Object.freeze([
  Object.freeze({
    id: 'bp_candy_plaza',
    name: '糖果奶茶广场组',
    desc: '带马卡龙糖果外壳的波霸茶铺配花坛路灯与看海长椅。',
    items: Object.freeze([
      Object.freeze(['sh_boba', 0, 0, 0, Object.freeze({ sh: 'candy', sk: Object.freeze({ r: 'dome', s: 'neon', t: 'ribbon' }) })]),
      Object.freeze(['fc_bench', 3, 1, 0]),
      Object.freeze(['mc_flower', -3, 0, 0]),
      Object.freeze(['mc_lamp', 2, -2, 0]),
    ]),
    paths: Object.freeze([
      Object.freeze([0, 2, 'path_brick', 0]),
      Object.freeze([1, 2, 'path_brick', 6]),
      Object.freeze([-1, 2, 'path_brick', 2]),
    ]),
  }),
  Object.freeze({
    id: 'bp_backstage_hub',
    name: '隐蔽后勤休息区',
    desc: '海盗木桁架防雨员工休息室配双绿篱隔断屏与员工专用道。',
    items: Object.freeze([
      Object.freeze(['sv_staffroom', 0, 0, 0, Object.freeze({ sh: 'pirate', sk: Object.freeze({ r: 'gable', s: 'wood', t: 'lantern', w: 1 }) })]),
      Object.freeze(['fc_hedge', -2, 0, 0]),
      Object.freeze(['fc_hedge', 2, 0, 0]),
      Object.freeze(['fc_hedge', 0, 2, 0]),
    ]),
    paths: Object.freeze([
      Object.freeze([0, -2, 'path_wood', 0, 'staff']),
      Object.freeze([1, -2, 'path_wood', 6, 'staff']),
      Object.freeze([-1, -2, 'path_wood', 2, 'staff']),
    ]),
  }),
]);

function cloneItemCfg(cfg) {
  if (!isDict(cfg)) return null;
  const out = {};
  for (const k of ['p', 'ice', 'salt', 'tier', 'clean']) {
    if (cfg[k] !== undefined) out[k] = cfg[k];
  }
  const sh = normalizeShellConfig(cfg);
  if (sh) Object.assign(out, sh);
  return Object.keys(out).length ? out : null;
}

export function exportParkBlueprint(park, centerX, centerZ, radius = 8, { name = '我的拼搭蓝图', includePaths = true } = {}) {
  const cx = Number(centerX) || 0, cz = Number(centerZ) || 0;
  const r = Math.max(1, Math.min(MAX_BP_OFFSET, Number(radius) || 8));
  const items = [];
  for (const e of park?.scenery || []) {
    const dx = r2(e[1] - cx), dz = r2(e[2] - cz);
    if (Math.hypot(dx, dz) > r || Math.abs(dx) > MAX_BP_OFFSET || Math.abs(dz) > MAX_BP_OFFSET) continue;
    const cfg = cloneItemCfg(e[4]);
    items.push(cfg ? [e[0], dx, dz, r2(e[3] || 0), cfg] : [e[0], dx, dz, r2(e[3] || 0)]);
    if (items.length >= MAX_BP_ITEMS) break;
  }
  const paths = [];
  if (includePaths) {
    const rcx = Math.round(cx), rcz = Math.round(cz);
    for (const p of park?.paths || []) {
      const dx = Math.round(p[0] - rcx), dz = Math.round(p[1] - rcz);
      if (Math.hypot(dx, dz) > r || Math.abs(dx) > MAX_BP_OFFSET || Math.abs(dz) > MAX_BP_OFFSET) continue;
      const dir = normalizePathDir(p[3] ?? 0);
      const kind = normalizePathKind(p[4]);
      paths.push(kind !== 'normal' ? [dx, dz, p[2], dir, kind] : (dir ? [dx, dz, p[2], dir] : [dx, dz, p[2]]));
      if (paths.length >= MAX_BP_PATHS) break;
    }
  }
  const cleanName = String(name || '我的拼搭蓝图').trim().slice(0, 24) || '我的拼搭蓝图';
  return { name: cleanName, items, paths };
}

export function validateParkBlueprint(raw) {
  let obj = raw;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch { return { ok: false, reason: '蓝图 JSON 格式有误' }; }
  }
  if (!isDict(obj)) return { ok: false, reason: '蓝图应为对象' };
  if (!Array.isArray(obj.items) || obj.items.length < 1 || obj.items.length > MAX_BP_ITEMS) {
    return { ok: false, reason: `蓝图景物数量须在 1~${MAX_BP_ITEMS} 件之间` };
  }
  const items = [];
  for (const e of obj.items) {
    if (!Array.isArray(e) || e.length < 3 || e.length > 5) return { ok: false, reason: '蓝图景物条目格式不正确' };
    if (!SCENERY_IDS.includes(e[0])) return { ok: false, reason: `未知景物 ${e[0]}` };
    const dx = Number(e[1]), dz = Number(e[2]), ry = e[3] === undefined ? 0 : Number(e[3]);
    if (![dx, dz, ry].every(Number.isFinite) || Math.abs(dx) > MAX_BP_OFFSET || Math.abs(dz) > MAX_BP_OFFSET) {
      return { ok: false, reason: `蓝图偏移超出 ±${MAX_BP_OFFSET}m 范围` };
    }
    if (e[4] !== undefined) {
      if (!isDict(e[4])) return { ok: false, reason: '蓝图部件配置须为对象' };
      const shellPart = {};
      if (e[4].sh !== undefined) shellPart.sh = e[4].sh;
      if (e[4].sk !== undefined) shellPart.sk = e[4].sk;
      if ((shellPart.sh !== undefined || shellPart.sk !== undefined) && !validShellConfig(shellPart)) {
        return { ok: false, reason: '蓝图外壳配置无效' };
      }
      const cfg = cloneItemCfg(e[4]);
      items.push(cfg ? [e[0], r2(dx), r2(dz), r2(ry), cfg] : [e[0], r2(dx), r2(dz), r2(ry)]);
    } else {
      items.push([e[0], r2(dx), r2(dz), r2(ry)]);
    }
  }
  const rawPaths = obj.paths === undefined ? [] : obj.paths;
  if (!Array.isArray(rawPaths) || rawPaths.length > MAX_BP_PATHS) {
    return { ok: false, reason: `蓝图步道数量须不超过 ${MAX_BP_PATHS} 格` };
  }
  const paths = [];
  for (const p of rawPaths) {
    if (!Array.isArray(p) || p.length < 3 || p.length > 5 || !pathOf(p[2])) return { ok: false, reason: '蓝图步道格式无效' };
    const dx = Number(p[0]), dz = Number(p[1]);
    if (!Number.isFinite(dx) || !Number.isFinite(dz) || Math.abs(dx) > MAX_BP_OFFSET || Math.abs(dz) > MAX_BP_OFFSET) {
      return { ok: false, reason: `蓝图步道偏移超出 ±${MAX_BP_OFFSET}m 范围` };
    }
    if (p[3] !== undefined && (!Number.isSafeInteger(p[3]) || p[3] < 0 || p[3] > 7)) {
      return { ok: false, reason: '蓝图步道方向无效' };
    }
    if (p[4] !== undefined && !PATH_KIND_IDS.includes(p[4])) return { ok: false, reason: '蓝图步道类型无效' };
    const dir = normalizePathDir(p[3] ?? 0);
    const kind = normalizePathKind(p[4]);
    paths.push(kind !== 'normal' ? [Math.round(dx), Math.round(dz), p[2], dir, kind] : (dir ? [Math.round(dx), Math.round(dz), p[2], dir] : [Math.round(dx), Math.round(dz), p[2]]));
  }
  const name = String(obj.name || '自定义蓝图').trim().slice(0, 24) || '自定义蓝图';
  return { ok: true, blueprint: { ...(obj.id ? { id: String(obj.id) } : {}), name, items, paths } };
}

export function rotateParkBlueprint(bp, steps = 1) {
  const s = ((Math.round(steps) % 4) + 4) % 4;
  const rotPt = (x, z) => {
    let nx = x, nz = z;
    for (let i = 0; i < s; i++) { const tx = nx; nx = -nz; nz = tx; }
    return [r2(nx), r2(nz)];
  };
  const items = (bp?.items || []).map((e) => {
    const [nx, nz] = rotPt(e[1], e[2]);
    const nry = r2((e[3] || 0) - (s * Math.PI) / 2);
    const cfg = cloneItemCfg(e[4]);
    return cfg ? [e[0], nx, nz, nry, cfg] : [e[0], nx, nz, nry];
  });
  const paths = (bp?.paths || []).map((p) => {
    const [nx, nz] = rotPt(p[0], p[1]);
    const rx = Math.round(nx), rz = Math.round(nz);
    const dir = normalizePathDir((p[3] || 0) + s * 2);
    const kind = normalizePathKind(p[4]);
    return kind !== 'normal' ? [rx, rz, p[2], dir, kind] : (dir ? [rx, rz, p[2], dir] : [rx, rz, p[2]]);
  });
  return { ...(bp?.id ? { id: bp.id } : {}), name: bp?.name || '蓝图', items, paths };
}

export function blueprintCost(bp) {
  let total = 0;
  for (const e of bp?.items || []) {
    total += (sceneryOf(e[0])?.cost || 0) + (e[4]?.sh ? CORE_SHELL_COST : 0);
  }
  for (const p of bp?.paths || []) {
    total += pathOf(p[2])?.cost || 0;
  }
  return Math.round(total);
}

export function planParkBlueprint(park, rawBp, targetX, targetZ, { rot = 0 } = {}) {
  if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return { ok: false, reason: '目标坐标无效' };
  const val = validateParkBlueprint(rawBp);
  if (!val.ok) return { ok: false, reason: val.reason };
  const bp = rotateParkBlueprint(val.blueprint, rot);
  if ((park?.scenery?.length || 0) + bp.items.length > MAX_SCENERY) {
    return { ok: false, reason: '超出景物放置总数上限' };
  }
  if ((park?.paths?.length || 0) + bp.paths.length > MAX_PATHS) {
    return { ok: false, reason: '超出步道铺设总数上限' };
  }
  const items = [];
  for (const e of bp.items) {
    const wx = r2(targetX + e[1]), wz = r2(targetZ + e[2]);
    if (groundY(wx, wz, park?.zone || 1) < 0.15) return { ok: false, reason: '蓝图景物须全部落在已开放陆地上' };
    const issue = placementIssue(park, e[0], wx, wz, {}, -1);
    if (issue) return { ok: false, reason: issue };
    const def = sceneryOf(e[0]);
    for (const prev of items) {
      const oDef = sceneryOf(prev[0]);
      if (def && oDef && Math.hypot(wx - prev[1], wz - prev[2]) < def.r + oDef.r - 0.2) {
        return { ok: false, reason: `蓝图内部「${def.name}」与「${oDef.name}」重叠` };
      }
    }
    items.push(e[4] ? [e[0], wx, wz, e[3] || 0, e[4]] : [e[0], wx, wz, e[3] || 0]);
  }
  const paths = [];
  for (const p of bp.paths) {
    const [gx, gz] = snapPath(targetX + p[0], targetZ + p[1], park);
    if (gx === null) return { ok: false, reason: '蓝图步道超出可铺设陆地边界' };
    const dir = normalizePathDir(p[3] ?? 0);
    const kind = normalizePathKind(p[4]);
    paths.push(kind !== 'normal' ? [gx, gz, p[2], dir, kind] : (dir ? [gx, gz, p[2], dir] : [gx, gz, p[2]]));
  }
  return { ok: true, items, paths, cost: blueprintCost(bp), blueprint: bp };
}

function rideAnchors(park, rideId) {
  const out = [];
  const body = rideBody(rideId, {}, park);
  if (body?.queue) out.push(body.queue);
  const spot = rideSpot(park, rideId);
  if (spot) {
    const [x, , z] = spot.at, d = Math.hypot(x, z + 2) || 1;
    out.push([r2(x - (x / d) * (spot.r + 1)), r2(z - ((z + 2) / d) * (spot.r + 1))]);
  }
  return out;
}

export function evalRideQueue(park, rideId, heatGrid = null) {
  const anchors = rideAnchors(park, rideId);
  let anchor = anchors[0] || [0, 0];
  const allTiles = allPathTiles(park);
  const qTiles = allTiles.filter((t) => t[4] === 'queue');
  const fpTiles = allTiles.filter((t) => t[4] === 'fastpass');
  let seedIdx = [];
  for (const a of anchors) {
    const hits = [];
    for (let i = 0; i < qTiles.length; i++) {
      if (Math.hypot(qTiles[i][0] - a[0], qTiles[i][1] - a[1]) <= 1.8) hits.push(i);
    }
    if (hits.length) { anchor = a; seedIdx = hits; break; }
  }
  const seen = new Uint8Array(qTiles.length);
  const queuePoints = [];
  const bfs = [...seedIdx];
  for (const i of bfs) seen[i] = 1;
  for (let h = 0; h < bfs.length; h++) {
    const t = qTiles[bfs[h]];
    queuePoints.push([t[0], t[1], t[2], t[3]]);
    for (let j = 0; j < qTiles.length; j++) {
      if (seen[j]) continue;
      if (Math.abs(qTiles[j][0] - t[0]) + Math.abs(qTiles[j][1] - t[1]) <= 1.45) {
        seen[j] = 1;
        bfs.push(j);
      }
    }
  }
  const fastpassTiles = fpTiles.filter((f) => anchors.some((a) => Math.hypot(f[0] - a[0], f[1] - a[1]) <= 1.8)
    || queuePoints.some((q) => Math.abs(f[0] - q[0]) + Math.abs(f[1] - q[1]) <= 1.45));
  const tiles = queuePoints.length;
  const basePrestige = prestige(park, rideId);
  let negSum = 0, extraPos = 0;
  if (tiles > 0) {
    for (const [qx, qz] of queuePoints) {
      const cell = heatGrid ? heatGrid.getCell(qx, qz) : null;
      negSum += cell ? cell.neg : negativeRadiationAt(park, qx, qz).total;
    }
    for (const e of park?.scenery || []) {
      const def = sceneryOf(e[0]);
      if (def?.V > 0 && queuePoints.some(([qx, qz]) => Math.hypot(e[1] - qx, e[2] - qz) <= 6)) extraPos += 8;
    }
  } else {
    const cell = heatGrid ? heatGrid.getCell(anchor[0], anchor[1]) : null;
    negSum = cell ? cell.neg : negativeRadiationAt(park, anchor[0], anchor[1]).total;
  }
  const negRadiation = tiles > 0 ? r2(negSum / tiles) : r2(negSum);
  const queueScenery = Math.max(0, Math.min(100, Math.round(basePrestige.queueRating + Math.min(40, extraPos) + negRadiation * 0.8)));
  const hasFastpass = fastpassTiles.length > 0;
  const excitementBonus = r2(Math.min(1.0, tiles * 0.04 + (queueScenery >= 60 ? 0.2 : 0) + (hasFastpass ? 0.15 : 0)));
  return {
    rideId, anchor, tiles, queuePoints, fastpassTiles, hasFastpass,
    capacity: tiles > 0 ? Math.min(48, Math.max(6, Math.round(tiles * 2.5))) : 6,
    queueScenery, negRadiation, excitementBonus,
  };
}

export function createSpatialHeatGrid(cellSize = HEAT_CELL_SIZE) {
  const size = Math.max(1, Number(cellSize) || HEAT_CELL_SIZE);
  const minIdx = Math.floor(HEAT_MIN / size);
  const maxIdx = Math.floor((HEAT_MAX - 0.001) / size);
  const cols = maxIdx - minIdx + 1;
  const cells = new Array(cols * cols);
  for (let cz = minIdx; cz <= maxIdx; cz++) {
    for (let cx = minIdx; cx <= maxIdx; cx++) {
      cells[(cz - minIdx) * cols + (cx - minIdx)] = {
        cx, cz, wx: (cx + 0.5) * size, wz: (cz + 0.5) * size,
        pos: 0, neg: 0, net: 0, shield: 0, crowd: 0, queueLoad: 0,
      };
    }
  }
  const idxOf = (wx, wz) => {
    const cx = Math.max(minIdx, Math.min(maxIdx, Math.floor((Number(wx) || 0) / size)));
    const cz = Math.max(minIdx, Math.min(maxIdx, Math.floor((Number(wz) || 0) / size)));
    return (cz - minIdx) * cols + (cx - minIdx);
  };
  const dirty = new Set();
  let initialized = false, lastSig = '', prevItems = [], prevLitter = [], occupiedCrowd = [];

  const markDirty = (x, z, radius = 12) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const rad = Math.max(0, Number(radius) || 12);
    const c0x = Math.max(minIdx, Math.floor((x - rad) / size)), c1x = Math.min(maxIdx, Math.floor((x + rad) / size));
    const c0z = Math.max(minIdx, Math.floor((z - rad) / size)), c1z = Math.min(maxIdx, Math.floor((z + rad) / size));
    for (let cz = c0z; cz <= c1z; cz++) {
      for (let cx = c0x; cx <= c1x; cx++) {
        const idx = (cz - minIdx) * cols + (cx - minIdx);
        if (Math.hypot(cells[idx].wx - x, cells[idx].wz - z) <= rad + size) dirty.add(idx);
      }
    }
  };

  const computeCell = (cell, park, runtime) => {
    let pos = 0;
    for (const e of park?.scenery || []) {
      const def = sceneryOf(e[0]);
      if (!def || def.V <= 0) continue;
      const d = Math.hypot(cell.wx - e[1], cell.wz - e[2]);
      if (d < 16) pos += def.V * (1 - d / 16);
    }
    const negObj = negativeRadiationAt(park, cell.wx, cell.wz, runtime);
    cell.pos = r2(pos);
    cell.neg = negObj.total;
    cell.net = r2(cell.pos + cell.neg);
    cell.shield = negObj.shieldAvg;
  };

  const stateSig = (park, runtime) => {
    const sc = (park?.scenery || []).map((e) => `${e[0]}:${r2(e[1])},${r2(e[2])},${e[4]?.sh || ''},${e[4]?.sk?.w || 0}`).join(';');
    const rd = park?.ops?.restroomDirty ? JSON.stringify(park.ops.restroomDirty) : '';
    const lit = (runtime?.litter || []).map((l) => `${r2(l?.x ?? l?.[0] ?? 0)},${r2(l?.z ?? l?.[1] ?? 0)}`).join(';');
    const df = (runtime?.dirtyFacilities || []).map((d) => (Number.isInteger(d) ? d : `${d?.x ?? d?.[1]},${d?.z ?? d?.[2]}`)).join(';');
    return `${park?.zone || 1}|${sc}|${rd}|${lit}|${df}`;
  };

  const grid = {
    cellSize: size,
    lastRebuildMode: 'none',
    lastDirtyCount: 0,
    markDirty,
    sync(park, runtime = {}) {
      const sig = stateSig(park, runtime);
      const curItems = (park?.scenery || []).map((e) => [e[0], e[1], e[2], e[4]?.sh || '', e[4]?.sk?.w || 0]);
      const curLitter = (runtime?.litter || []).map((l) => [l?.x ?? l?.[0] ?? 0, l?.z ?? l?.[1] ?? 0]);
      if (initialized && sig !== lastSig && dirty.size === 0) {
        const maxLen = Math.max(prevItems.length, curItems.length);
        for (let i = 0; i < maxLen; i++) {
          const a = prevItems[i], b = curItems[i];
          if (!a || !b || a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[3] !== b[3] || a[4] !== b[4]) {
            if (a) markDirty(a[1], a[2], 16);
            if (b) markDirty(b[1], b[2], 16);
          }
        }
        for (let i = 0; i < Math.max(prevLitter.length, curLitter.length); i++) {
          if (prevLitter[i]) markDirty(prevLitter[i][0], prevLitter[i][1], 8);
          if (curLitter[i]) markDirty(curLitter[i][0], curLitter[i][1], 8);
        }
      }
      if (!initialized || (sig !== lastSig && (dirty.size === 0 || dirty.size >= cells.length))) {
        for (let i = 0; i < cells.length; i++) computeCell(cells[i], park, runtime);
        dirty.clear();
        initialized = true;
        grid.lastRebuildMode = 'full';
        grid.lastDirtyCount = cells.length;
      } else if (dirty.size > 0) {
        for (const idx of dirty) computeCell(cells[idx], park, runtime);
        grid.lastRebuildMode = 'incremental';
        grid.lastDirtyCount = dirty.size;
        dirty.clear();
      } else {
        grid.lastRebuildMode = 'none';
        grid.lastDirtyCount = 0;
      }
      for (const c of occupiedCrowd) { c.crowd = 0; c.queueLoad = 0; }
      occupiedCrowd = [];
      for (const v of runtime?.visitors || []) {
        if (!Number.isFinite(v?.x) || !Number.isFinite(v?.z)) continue;
        const c = cells[idxOf(v.x, v.z)];
        if (c.crowd === 0 && c.queueLoad === 0) occupiedCrowd.push(c);
        c.crowd += 1;
        if (v.state === 'queue') c.queueLoad += 1;
      }
      lastSig = sig; prevItems = curItems; prevLitter = curLitter;
      return grid;
    },
    getCell(wx, wz) {
      return cells[idxOf(wx, wz)];
    },
    listActive(mode = 'scenery') {
      if (mode === 'negative' || mode === 'neg') return cells.filter((c) => c.neg < 0);
      if (mode === 'positive' || mode === 'pos') return cells.filter((c) => c.pos > 0);
      if (mode === 'crowd') return cells.filter((c) => c.crowd > 0 || c.queueLoad > 0);
      return cells.filter((c) => c.pos > 0 || c.neg < 0);
    },
  };
  return grid;
}

// —— 5. Phase 3：热力流场寻路（Flow Field）与小队 Utility AI 连续效用评分 ——

const tileKey = (x, z) => `${Math.round(x)},${Math.round(z)}`;

// 复用 Map 统计 1m 步道地砖上的当前行人密度
export function computeTileCongestion(visitors, reuseMap = null) {
  const map = reuseMap instanceof Map ? reuseMap : new Map();
  map.clear();
  if (!Array.isArray(visitors)) return map;
  for (let i = 0; i < visitors.length; i++) {
    const v = visitors[i];
    if (!v || v.gone || v.state === 'ride') continue;
    if (!Number.isFinite(v.x) || !Number.isFinite(v.z)) continue;
    const k = tileKey(v.x, v.z);
    map.set(k, (map.get(k) || 0) + 1);
  }
  return map;
}

function buildTileTopology(tiles, allowStaff) {
  const n = tiles.length;
  const grid = new Map();
  for (let i = 0; i < n; i++) grid.set(tileKey(tiles[i][0], tiles[i][1]), i);
  const neighbors = new Array(n);
  for (let i = 0; i < n; i++) {
    const [tx, tz] = tiles[i];
    const rx = Math.round(tx), rz = Math.round(tz);
    const list = [];
    for (let ox = -2; ox <= 2; ox++) {
      for (let oz = -2; oz <= 2; oz++) {
        if (ox === 0 && oz === 0) continue;
        const j = grid.get(`${rx + ox},${rz + oz}`);
        if (j === undefined || j === i) continue;
        if (!allowStaff && tiles[j][4] === 'staff') continue;
        const vx = tiles[j][0] - tx, vz = tiles[j][1] - tz;
        const d = Math.hypot(vx, vz);
        if (d < 0.4 || d > 1.55) continue;
        list.push([j, d, vx, vz]);
      }
    }
    neighbors[i] = list;
  }
  return { grid, neighbors };
}

function heapPush(heap, dist, idx) {
  heap.push(idx);
  let pos = heap.length - 1;
  while (pos > 0) {
    const parent = (pos - 1) >> 1;
    if (dist[heap[parent]] <= dist[heap[pos]]) break;
    const tmp = heap[parent]; heap[parent] = heap[pos]; heap[pos] = tmp;
    pos = parent;
  }
}

function heapPop(heap, dist) {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length > 0) {
    heap[0] = last;
    let pos = 0;
    const len = heap.length;
    while (true) {
      const l = pos * 2 + 1, r = l + 1;
      let sm = pos;
      if (l < len && dist[heap[l]] < dist[heap[sm]]) sm = l;
      if (r < len && dist[heap[r]] < dist[heap[sm]]) sm = r;
      if (sm === pos) break;
      const tmp = heap[pos]; heap[pos] = heap[sm]; heap[sm] = tmp;
      pos = sm;
    }
  }
  return top;
}

function findNearestTileIndex(tiles, topo, x, z, allowStaff) {
  const direct = topo.grid.get(tileKey(x, z));
  if (direct !== undefined && (allowStaff || tiles[direct][4] !== 'staff')) return direct;
  let best = -1, bestD = Infinity;
  for (let i = 0; i < tiles.length; i++) {
    if (!allowStaff && tiles[i][4] === 'staff') continue;
    const d = Math.hypot(tiles[i][0] - x, tiles[i][1] - z);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function computeFlowField(tiles, topo, goalX, goalZ, congestionMap, allowStaff, avoidQueue) {
  const n = tiles.length;
  const gIdx = findNearestTileIndex(tiles, topo, goalX, goalZ, allowStaff);
  if (gIdx < 0) return null;
  const dist = new Float64Array(n).fill(Infinity);
  const nextIdx = new Int16Array(n).fill(-1);
  const done = new Uint8Array(n);
  dist[gIdx] = 0;
  nextIdx[gIdx] = gIdx;
  const heap = [];
  heapPush(heap, dist, gIdx);
  while (heap.length > 0) {
    const cur = heapPop(heap, dist);
    if (done[cur]) continue;
    done[cur] = 1;
    const [cx, cz, , , curKind] = tiles[cur];
    const curDens = congestionMap ? (congestionMap.get(tileKey(cx, cz)) || 0) : 0;
    const congPenalty = curDens >= 4 ? (curDens - 3) * 0.65 : curDens * 0.08;
    const adj = topo.neighbors[cur];
    for (let k = 0; k < adj.length; k++) {
      const [prev, d] = adj[k];
      if (done[prev]) continue;
      const [, , , rawDir, prevKind] = tiles[prev];
      if (!allowStaff && prevKind === 'staff') continue;
      const [pdx, pdz] = pathDirVec(normalizePathDir(rawDir ?? 0));
      const vx = cx - tiles[prev][0], vz = cz - tiles[prev][1];
      const align = (vx * pdx + vz * pdz) / d;
      const dirFactor = align >= 0.35 ? 0.58 : align >= -0.25 ? 1.0 : 2.1;
      const kindMult = (avoidQueue && curKind === 'queue') ? 1.65 : 1.0;
      const cand = dist[cur] + d * dirFactor * kindMult + congPenalty;
      if (cand < dist[prev]) {
        dist[prev] = cand;
        nextIdx[prev] = cur;
        heapPush(heap, dist, prev);
      }
    }
  }
  return { goalIdx: gIdx, gx: tiles[gIdx][0], gz: tiles[gIdx][1], dist, nextIdx };
}

// 目标势场缓存（相同目的地的多个小队共享势场，遇拥堵自动切绕行侧翼且保持保底速度 >= 0.52）
export function createFlowFieldCache(maxEntries = 36) {
  const fields = new Map();
  let topoCache = { sig: '', topo: null, allowStaff: false };
  const topoSignature = (tiles, allowStaff) => {
    const n = tiles.length;
    if (!n) return '0';
    const f = tiles[0], l = tiles[n - 1];
    return `${allowStaff ? 1 : 0}:${n}:${f[0]},${f[1]},${f[3] || 0}:${l[0]},${l[1]},${l[3] || 0}`;
  };
  const congestionSig = (congMap) => {
    if (!congMap || congMap.size === 0) return '0';
    let hot = 0;
    for (const d of congMap.values()) { if (d >= 4) hot += d * 31; }
    return `${hot}`;
  };
  const getTopo = (tiles, allowStaff) => {
    const sig = topoSignature(tiles, allowStaff);
    if (topoCache.sig !== sig) {
      topoCache = { sig, topo: buildTileTopology(tiles, allowStaff), allowStaff };
      fields.clear();
    }
    return { sig, topo: topoCache.topo };
  };
  const getField = (goalKey, gx, gz, tiles, congestionMap = null, opts = null) => {
    if (!tiles?.length) return null;
    const allowStaff = Boolean(opts?.allowStaff);
    const avoidQueue = Boolean(opts?.avoidQueue);
    const { sig, topo } = getTopo(tiles, allowStaff);
    const key = `${goalKey || tileKey(gx, gz)}|${sig}|${avoidQueue ? 1 : 0}|${congestionSig(congestionMap)}`;
    const hit = fields.get(key);
    if (hit) {
      fields.delete(key);
      fields.set(key, hit);
      return hit;
    }
    const built = computeFlowField(tiles, topo, gx, gz, congestionMap, allowStaff, avoidQueue);
    if (!built) return null;
    if (fields.size >= maxEntries) {
      const oldest = fields.keys().next().value;
      fields.delete(oldest);
    }
    fields.set(key, built);
    return built;
  };
  return {
    getField,
    clear() { fields.clear(); topoCache = { sig: '', topo: null, allowStaff: false }; },
    step(v, gx, gz, tiles, congestionMap = null, goalKey = null, opts = null) {
      if (!tiles?.length) {
        const dx = gx - (v?.x || 0), dz = gz - (v?.z || 0), d = Math.hypot(dx, dz) || 1;
        return { dx: dx / d, dz: dz / d, tx: gx, tz: gz, crowdSpeedFactor: 1, density: 0, blocked: true };
      }
      const allowStaff = Boolean(opts?.allowStaff);
      const { topo } = getTopo(tiles, allowStaff);
      const field = getField(goalKey, gx, gz, tiles, congestionMap, opts);
      const curIdx = findNearestTileIndex(tiles, topo, v.x, v.z, allowStaff);
      if (!field || curIdx < 0 || !Number.isFinite(field.dist[curIdx])) {
        const safe = curIdx >= 0 ? tiles[curIdx] : tiles[0];
        return { dx: 0, dz: 0, tx: safe[0], tz: safe[1], crowdSpeedFactor: 1, density: 0, blocked: true };
      }
      const nextI = field.nextIdx[curIdx];
      const [cx, cz] = tiles[curIdx];
      const targetTile = (nextI >= 0 && nextI !== curIdx) ? tiles[nextI] : tiles[field.goalIdx];
      const [tx, tz] = targetTile;
      const vx = tx - v.x, vz = tz - v.z, dist = Math.hypot(vx, vz) || 1;
      const sdx = tx - cx, sdz = tz - cz, sLen = Math.hypot(sdx, sdz);
      const perpX = sLen > 1e-4 ? -sdz / sLen : -vz / dist;
      const perpZ = sLen > 1e-4 ? sdx / sLen : vx / dist;
      const curDens = congestionMap ? (congestionMap.get(tileKey(cx, cz)) || 0) : 0;
      const nextDens = congestionMap ? (congestionMap.get(tileKey(tx, tz)) || 0) : 0;
      const density = Math.max(curDens, nextDens);
      const crowdSpeedFactor = density <= 2 ? 1 : Math.max(0.52, Math.round((1 - (density - 2) * 0.08) * 1000) / 1000);
      return {
        dx: vx / dist, dz: vz / dist, perpX, perpZ, tx, tz, crowdSpeedFactor, density,
        blocked: false, atGoal: curIdx === field.goalIdx,
      };
    },
  };
}

// 连续多维 Utility AI 评分：生理迫切度 × 门票价格弹性 × EFN 适配 × 队列耐心 × 距离引导 × 天象节庆
export function scoreTargetUtility(agent, candidate, ctx = {}) {
  if (!agent || !candidate) return -999;
  const arch = groupArchetypeOf(agent.groupArchetype || agent.archetype);
  const type = candidate.type || 'ride';
  const eta = Number.isFinite(ctx.gateEta) ? ctx.gateEta : gateElasticity(ctx.park);
  const weather = ctx.weather || weatherOf(ctx.park?.ops?.weather);
  const tol = Math.max(0.75, ((agent.priceTolerance || 1) + (arch.priceTol || 1)) * 0.5);
  const wallet = agent.wallet ?? 160;

  let urgency = 0.2;
  if (type === 'toilet') urgency = (agent.toilet || 0) >= 0.6 ? 4.8 + (agent.toilet - 0.6) * 6.8 : 0.08 + (agent.toilet || 0) * 0.65;
  else if (type === 'buy') urgency = (agent.thirst || 0) >= 0.58 ? 4.6 + (agent.thirst - 0.58) * 6.5 : 0.14 + (agent.thirst || 0) * 0.65;
  else if (type === 'eat') urgency = (agent.hunger || 0) >= 0.58 ? 4.5 + (agent.hunger - 0.58) * 6.2 : 0.14 + (agent.hunger || 0) * 0.62;
  else if (type === 'rest') urgency = ((agent.tired || 0) >= 0.68 || (agent.nausea || 0) >= 0.55) ? 4.6 + Math.max(agent.tired || 0, agent.nausea || 0) * 2.2 : 0.06 + (agent.tired || 0) * 0.45;
  else if (type === 'atm') urgency = (wallet < 35 && !agent.atmUsed && (agent.mood ?? 70) >= 42) ? 5.2 : -6.0;
  else if (type === 'balloon') urgency = (!agent.holding && (agent.mood ?? 70) >= 72) ? 2.1 * (arch.giftWeight || 1) : -4.5;
  else if (type === 'ride') urgency = 1.15 + Math.max(0, 1 - (agent.tired || 0) * 0.65) * 0.5;

  let efnScore = 0;
  let price = 0;
  let effFair = 15;
  let qWait = candidate.queueCount || 0;
  let qScenery = 0;

  if (type === 'ride') {
    const rate = candidate.rating || {};
    if (agent.avoidRides?.[candidate.id] || (rate.reliability ?? 100) < 25) return -999;
    const efn = rate.efn;
    if (efn) {
      const sc = (efn.excitement > 10 || efn.fear > 10 || efn.nausea > 10) ? 0.1 : 1;
      const e = (efn.excitement || 0) * sc, f = (efn.fear || 0) * sc, n = (efn.nausea || 0) * sc;
      const eMatch = Math.max(0, 1 - Math.abs(e - arch.efnTarget.e) / 6.5);
      const fPen = Math.max(0, f - arch.efnTarget.f * 1.15) * 0.35;
      const nPen = Math.max(0, n - arch.efnTarget.n * 1.15) * 0.32;
      efnScore += eMatch * 0.9 - fPen - nPen;
    }
    efnScore += ((rate.avg || 50) - 35) * 0.018;
    if (agent.lastRide === candidate.id) efnScore -= 1.35;
    if (agent.preferRides?.includes(candidate.id)) efnScore += 0.55;
    price = rate.ticketPrice || 0;
    effFair = Math.max(4, (rate.goldenPrice || 15) * eta);
    const hasFp = Boolean(agent.vip || (candidate.queueInfo?.hasFastpass && agent.fastpass));
    if (hasFp) qWait *= 0.25;
    qScenery = candidate.queueInfo?.queueScenery || rate.queueScenery || 0;
  } else {
    const cfg = candidate.cfg || {};
    const stat = candidate.stat;
    if ((agent.avoidShopIdx != null && agent.avoidShopIdx === candidate.index) || (agent.avoidShopUid && agent.avoidShopUid === candidate.uid)) return -999;
    price = cfg.price || 0;
    effFair = Math.max(2, (cfg.fairPrice || 12) * eta);
    efnScore += ((cfg.moodAdd || 6) * 0.045) - (type === 'toilet' ? ((stat?.dirt || 0) / 100) * 1.7 : 0);
  }

  let priceScore = 0;
  if (type !== 'rest') {
    if (wallet < price && type !== 'atm') return -999;
    if (price === 0) priceScore = 0.42;
    else {
      const ratio = price / Math.max(1, effFair * tol);
      priceScore = ratio <= 0.9 ? 0.55 : ratio <= 1.2 ? 0.25 - (ratio - 0.9) * 1.2 : Math.max(-2.4, -(ratio - 1.2) * 3.4);
    }
  }

  const patience = Math.max(0.5, arch.patience || 1);
  const queueScore = -(qWait / patience) * 0.24 + Math.min(0.45, (qScenery / 100) * 0.45);
  const dist = Number.isFinite(candidate.dist)
    ? candidate.dist
    : Math.hypot((candidate.x ?? 0) - (agent.x ?? 0), (candidate.z ?? 0) - (agent.z ?? 0));
  const distScore = -dist * 0.032 + (candidate.guided ? 0.62 : 0);

  let ecoBonus = 0;
  if (weather.id === 'heatwave') {
    if (type === 'buy') ecoBonus += 0.95 + ((candidate.cfg?.ice || 0) >= 1 ? 0.45 : 0);
    else if (type === 'ride') ecoBonus -= 0.16;
  } else if (weather.id === 'sakura' && (arch.id === 'couple' || type === 'balloon' || type === 'ride')) {
    ecoBonus += 0.35;
  } else if (weather.id === 'aurora' && (type === 'ride' || type === 'balloon')) {
    ecoBonus += 0.35;
  } else if (weather.id === 'rainbow' && type === 'ride') {
    ecoBonus += 0.2;
  }
  if (type === 'balloon' && (ctx.park?.activeDroneShow || ctx.park?.ops?.campaign === 'hanabi_gala')) {
    ecoBonus += 0.85 * (arch.giftWeight || 1);
  }

  const total = urgency + efnScore + priceScore + queueScore + distScore + ecoBonus;
  return Math.round(total * 1000) / 1000;
}

// 温度系数可控的稳定 Softmax 概率挑选器
export function softmaxPick(candidates, scores, rand = Math.random, temp = 0.32) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  if (candidates.length === 1) return candidates[0];
  const t = Math.max(0.05, Number(temp) || 0.32);
  let maxS = -Infinity, bestIdx = 0;
  for (let i = 0; i < candidates.length; i++) {
    const s = Number.isFinite(scores?.[i]) ? scores[i] : -999;
    if (s > maxS) { maxS = s; bestIdx = i; }
  }
  if (maxS <= -900) return candidates[bestIdx];
  const weights = new Float64Array(candidates.length);
  let sum = 0;
  for (let i = 0; i < candidates.length; i++) {
    const s = Number.isFinite(scores?.[i]) ? scores[i] : -999;
    if (s <= -900) continue;
    const w = Math.exp(Math.max(-20, Math.min(20, (s - maxS) / t)));
    weights[i] = w;
    sum += w;
  }
  if (sum <= 0) return candidates[bestIdx];
  let roll = (typeof rand === 'function' ? rand() : Math.random()) * sum;
  for (let i = 0; i < candidates.length; i++) {
    if (weights[i] <= 0) continue;
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[bestIdx];
}
