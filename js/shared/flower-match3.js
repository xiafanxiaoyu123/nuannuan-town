// 花语小筑 · 纯正消消乐（Match-3）纯规则引擎
// 架构边界：0 DOM / 0 Three.js / 0 上层模块导入，确定性可测，供 FlowerGame 与单测共用。

export const BOARD_COLS = 7;
export const BOARD_ROWS = 7;
export const BOARD_SIZE = BOARD_COLS * BOARD_ROWS;

export const MACARON_FLOWERS = Object.freeze([
  { id: 'rose', name: '粉玫瑰', tint: '#ffd9e8', accent: '#f278a4', trait: '馥郁主花 · 花束核心心意花材' },
  { id: 'daisy', name: '小雏菊', tint: '#fff5cf', accent: '#e5a93b', trait: '明朗晨露 · 轻快百搭探望花材' },
  { id: 'tulip', name: '郁金香', tint: '#ffe3d3', accent: '#f0825b', trait: '温柔祝愿 · 生日与庆典热门花材' },
  { id: 'lavender', name: '薰衣草', tint: '#ece2ff', accent: '#9c7ae8', trait: '舒缓芬芳 · 安神问候偏爱花材' },
  { id: 'sunflower', name: '向日葵', tint: '#fff0b8', accent: '#e59a24', trait: '晴日向阳 · 活力满载的元气花材' },
  { id: 'bluebell', name: '蓝风铃', tint: '#dcf1ff', accent: '#5aa6e8', trait: '清风信笺 · 纯净灵动的森林花材' },
]);

export const FLOWER_IDS = Object.freeze(MACARON_FLOWERS.map((f) => f.id));
export const BOOK_FLOWER_IDS = Object.freeze(['rose', 'daisy', 'tulip', 'lavender']);
export const FLOWER_META = Object.freeze(Object.fromEntries(MACARON_FLOWERS.map((f) => [f.id, f])));

export const SPECIAL_TYPES = Object.freeze({
  striped_h: { id: 'striped_h', badge: '━', icon: '🎀', name: '横纹花束', lv: 4, bonus: 10 },
  striped_v: { id: 'striped_v', badge: '┃', icon: '🎀', name: '竖纹花束', lv: 4, bonus: 10 },
  basket: { id: 'basket', badge: '✦', icon: '🧺', name: '盛放花篮', lv: 5, bonus: 18 },
  rainbow: { id: 'rainbow', badge: '🌈', icon: '👑', name: '七彩花冠', lv: 5, bonus: 26 },
});

export const DEW_JAR_MAX = 18;
export const WEED_SCORE = 6;
export const TILE_SCORE = 4;
const DIRS_4 = Object.freeze([[-1, 0], [1, 0], [0, -1], [0, 1]]);

export function speciesForStage({ stageNo = 1, rule = null, lv = 1 } = {}) {
  if (rule === 'wedding') return ['rose', 'daisy', 'tulip'];
  if (stageNo <= 1 && !rule) return FLOWER_IDS.slice(0, 4);
  if (stageNo === 2) return FLOWER_IDS.slice(0, 5);
  return stageNo >= 4 || lv >= 3 ? FLOWER_IDS.slice() : FLOWER_IDS.slice(0, 5);
}

export const makeTile = (t, special = null, dew = false) => ({
  t: FLOWER_META[t] ? t : 'rose',
  special: SPECIAL_TYPES[special] ? special : null,
  dew: Boolean(dew),
});
export const makeWeed = () => ({ weed: true });
export const isWeed = (c) => Boolean(c && c.weed);
export const isFlower = (c) => Boolean(c && !c.weed && typeof c.t === 'string');
export const cloneCell = (c) => (!c ? null : c.weed ? { weed: true } : { t: c.t, special: c.special || null, dew: Boolean(c.dew) });
export const cloneBoard = (board) => board.map(cloneCell);

const pickRng = (arr, rng = Math.random) => (arr.length ? arr[Math.min(arr.length - 1, Math.max(0, Math.floor(rng() * arr.length)))] : 'rose');
const matchableColor = (c) => (isFlower(c) && c.special !== 'rainbow' ? c.t : null);

function shuffleInPlace(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function areAdjacent(a, b, cols = BOARD_COLS, size = BOARD_SIZE) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= size || b >= size || a === b) return false;
  return Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols)) === 1;
}

export function canSwapCells(board, a, b, cols = BOARD_COLS) {
  return Array.isArray(board) && areAdjacent(a, b, cols, board.length) && isFlower(board[a]) && isFlower(board[b]);
}

function scanLineRuns(board, outerLen, innerLen, indexOf, dir) {
  const runs = [];
  for (let i = 0; i < outerLen; i++) {
    let j = 0;
    while (j < innerLen) {
      const color = matchableColor(board[indexOf(i, j)]);
      if (!color) { j++; continue; }
      let end = j + 1;
      while (end < innerLen && matchableColor(board[indexOf(i, end)]) === color) end++;
      if (end - j >= 3) runs.push({ dir, color, cells: Array.from({ length: end - j }, (_, k) => indexOf(i, j + k)) });
      j = end;
    }
  }
  return runs;
}

function classifyGroup(compRuns, cells, pivotList) {
  const cellSet = new Set(cells);
  const hasH = compRuns.some((rn) => rn.dir === 'h'), hasV = compRuns.some((rn) => rn.dir === 'v');
  const maxRunLen = Math.max(...compRuns.map((rn) => rn.cells.length));
  let special = null;
  if (maxRunLen >= 5) special = 'rainbow';
  else if (hasH && hasV && cells.length >= 5) special = 'basket';
  else if (maxRunLen === 4) special = compRuns.find((rn) => rn.cells.length === 4)?.dir === 'v' ? 'striped_v' : 'striped_h';

  let spawnIdx = pivotList.find((p) => cellSet.has(p));
  if (spawnIdx === undefined && hasH && hasV) {
    const hSet = new Set(compRuns.filter((rn) => rn.dir === 'h').flatMap((rn) => rn.cells));
    spawnIdx = compRuns.filter((rn) => rn.dir === 'v').flatMap((rn) => rn.cells).find((idx) => hSet.has(idx));
  }
  return { special, spawnIdx: spawnIdx ?? cells[Math.floor(cells.length / 2)] };
}

// 扫描全盘横纵连线并聚合交叉连通块，判定 3连 / 4连条纹 / T-L花篮 / 5连彩虹
export function findMatchGroups(board, cols = BOARD_COLS, rows = BOARD_ROWS, pivots = []) {
  const runs = [
    ...scanLineRuns(board, rows, cols, (r, c) => r * cols + c, 'h'),
    ...scanLineRuns(board, cols, rows, (c, r) => r * cols + c, 'v'),
  ];
  if (!runs.length) return { groups: [], matchedSet: new Set(), spawns: [] };

  const used = new Array(runs.length).fill(false), pivotList = pivots.filter((p) => Number.isInteger(p));
  const groups = [], matchedSet = new Set(), spawns = [];
  for (let i = 0; i < runs.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const compRuns = [runs[i]], cellSet = new Set(runs[i].cells);
    let merged = true;
    while (merged) {
      merged = false;
      for (let j = 0; j < runs.length; j++) {
        if (used[j] || runs[j].color !== runs[i].color || !runs[j].cells.some((idx) => cellSet.has(idx))) continue;
        used[j] = true; compRuns.push(runs[j]);
        runs[j].cells.forEach((idx) => cellSet.add(idx));
        merged = true;
      }
    }
    const cells = [...cellSet].sort((x, y) => x - y);
    cells.forEach((idx) => matchedSet.add(idx));
    const { special, spawnIdx } = classifyGroup(compRuns, cells, pivotList);
    if (special) spawns.push({ idx: spawnIdx, t: runs[i].color, special });
    groups.push({ color: runs[i].color, cells, special, spawnIdx });
  }
  return { groups, matchedSet, spawns };
}

function dominantSpecies(board, fallback = 'rose') {
  const counts = new Map();
  for (const c of board) if (isFlower(c)) counts.set(c.t, (counts.get(c.t) || 0) + 1);
  let best = fallback, bestN = -1;
  for (const [k, n] of counts) if (n > bestN) { best = k; bestN = n; }
  return best;
}

function addCrossIndices(target, idx, cols, rows, radius = 0) {
  const r0 = Math.floor(idx / cols), c0 = idx % cols;
  for (let dr = -radius; dr <= radius; dr++) {
    const r = r0 + dr;
    if (r >= 0 && r < rows) for (let c = 0; c < cols; c++) target.add(r * cols + c);
  }
  for (let dc = -radius; dc <= radius; dc++) {
    const c = c0 + dc;
    if (c >= 0 && c < cols) for (let r = 0; r < rows; r++) target.add(r * cols + c);
  }
}

function addBoxIndices(target, idx, cols, rows, radius = 1) {
  const r0 = Math.floor(idx / cols), c0 = idx % cols;
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      const r = r0 + dr, c = c0 + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) target.add(r * cols + c);
    }
  }
}

// 递归引爆被消除集合中的已有特殊花束
function expandSpecialChain(board, initialSet, cols, rows) {
  const hit = new Set(initialSet), triggered = new Set(), queue = [...initialSet];
  while (queue.length) {
    const idx = queue.shift(), cell = board[idx];
    if (!isFlower(cell) || !cell.special || triggered.has(idx)) continue;
    triggered.add(idx);
    const next = new Set();
    if (cell.special === 'striped_h') {
      const r = Math.floor(idx / cols);
      for (let c = 0; c < cols; c++) next.add(r * cols + c);
    } else if (cell.special === 'striped_v') {
      const c = idx % cols;
      for (let r = 0; r < rows; r++) next.add(r * cols + c);
    } else if (cell.special === 'basket') addBoxIndices(next, idx, cols, rows, 1);
    else if (cell.special === 'rainbow') {
      const sp = dominantSpecies(board, cell.t);
      board.forEach((it, i) => { if (isFlower(it) && it.t === sp) next.add(i); });
    }
    for (const nIdx of next) if (!hit.has(nIdx)) { hit.add(nIdx); queue.push(nIdx); }
  }
  return { hit, triggeredSpecials: [...triggered] };
}

function computeDirectComboSet(board, a, b, cols, rows) {
  const ca = board[a], cb = board[b];
  if (!isFlower(ca) || !isFlower(cb) || (!ca.special && !cb.special)) return null;
  const sa = ca.special, sb = cb.special;
  if (sa === 'rainbow' && sb === 'rainbow') {
    const seedSet = new Set();
    board.forEach((it, i) => { if (it) seedSet.add(i); });
    return { kind: 'rainbow_rainbow', seedSet, converted: [] };
  }
  if (sa === 'rainbow' || sb === 'rainbow') {
    const other = sa === 'rainbow' ? cb : ca, targetSp = other.t || dominantSpecies(board);
    const seedSet = new Set([a, b]), converted = [];
    if (!other.special) {
      board.forEach((it, idx) => { if (isFlower(it) && it.t === targetSp) seedSet.add(idx); });
      return { kind: 'rainbow_color', seedSet, converted };
    }
    board.forEach((it, idx) => {
      if (!isFlower(it) || it.t !== targetSp || idx === a || idx === b) return;
      const nextSpec = other.special === 'basket' ? 'basket' : (idx % 2 === 0 ? 'striped_h' : 'striped_v');
      board[idx] = makeTile(it.t, nextSpec, it.dew);
      converted.push({ idx, t: it.t, special: nextSpec });
      seedSet.add(idx);
    });
    return { kind: 'rainbow_special', seedSet, converted };
  }
  if (!sa || !sb) return null;
  const seedSet = new Set([a, b]), isStripeA = sa.startsWith('striped'), isStripeB = sb.startsWith('striped');
  if (isStripeA && isStripeB) addCrossIndices(seedSet, b, cols, rows, 0);
  else if ((isStripeA && sb === 'basket') || (isStripeB && sa === 'basket')) addCrossIndices(seedSet, b, cols, rows, 1);
  else if (sa === 'basket' && sb === 'basket') addBoxIndices(seedSet, b, cols, rows, 2);
  return { kind: 'dual_special', seedSet, converted: [] };
}

function adjacentWeedsOf(board, idx, cols, rows) {
  const out = [], r = Math.floor(idx / cols), c = idx % cols;
  for (const [dr, dc] of DIRS_4) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && isWeed(board[nr * cols + nc])) out.push(nr * cols + nc);
  }
  return out;
}

function applyClearWave(board, seedSet, spawns, wave, cols, rows) {
  const { hit, triggeredSpecials } = expandSpecialChain(board, seedSet, cols, rows);
  const flowerCleared = [], weedSet = new Set();
  for (const idx of hit) {
    if (isWeed(board[idx])) weedSet.add(idx);
    else if (isFlower(board[idx])) flowerCleared.push(idx);
  }
  for (const idx of flowerCleared) adjacentWeedsOf(board, idx, cols, rows).forEach((w) => weedSet.add(w));

  const harvested = {};
  let dewsBroken = 0, dewCharge = 0;
  for (const idx of flowerCleared) {
    const cell = board[idx];
    harvested[cell.t] = (harvested[cell.t] || 0) + 1;
    if (cell.dew) { dewsBroken++; dewCharge += 2; } else dewCharge += 1;
    board[idx] = null;
  }
  for (const wIdx of weedSet) board[wIdx] = null;

  const created = [];
  for (const sp of spawns) {
    if (isWeed(board[sp.idx])) continue;
    board[sp.idx] = makeTile(sp.t, sp.special, false);
    created.push(sp);
  }
  const mult = 1 + (wave - 1) * 0.25;
  const specialBonus = created.reduce((s, sp) => s + (SPECIAL_TYPES[sp.special]?.bonus || 8), 0) + triggeredSpecials.length * 6;
  const score = Math.round((flowerCleared.length * TILE_SCORE + dewsBroken * 3 + specialBonus) * mult) + weedSet.size * WEED_SCORE;
  return { wave, mult, clearedIndices: flowerCleared, weedIndices: [...weedSet], harvested, dewsBroken, dewCharge, created, triggeredSpecials, score };
}

// 三色花房前两波自由连消。第三波起，落下的旧花照常触发连消，补花优先避开会立刻自消的颜色。
function refillColor(board, idx, cols, pool, rng) {
  const c = idx % cols;
  const avoid = new Set();
  const pair = (a, b) => {
    const t = matchableColor(board[a]);
    if (t && t === matchableColor(board[b])) avoid.add(t);
  };
  if (c >= 2) pair(idx - 2, idx - 1);
  if (c > 0 && c < cols - 1) pair(idx - 1, idx + 1);
  if (c < cols - 2) pair(idx + 1, idx + 2);
  pair(idx - 2 * cols, idx - cols);
  pair(idx - cols, idx + cols);
  pair(idx + cols, idx + 2 * cols);
  const choices = pool.filter(t => !avoid.has(t));
  return pickRng(choices.length ? choices : pool, rng);
}

// 先让所有旧花落稳，再按原次序补齐空位，避免把相邻列尚未落下的花当成新邻居。
export function applyGravityAndRefill(board, { cols = BOARD_COLS, rows = BOARD_ROWS, species = FLOWER_IDS, rng = Math.random, waves = 0 } = {}) {
  const drops = [], pool = species.length ? species : FLOWER_IDS;
  for (let c = 0; c < cols; c++) {
    const openSlots = [], flowers = [];
    for (let r = rows - 1; r >= 0; r--) {
      const idx = r * cols + c;
      if (isWeed(board[idx])) continue;
      openSlots.push(idx);
      if (isFlower(board[idx])) flowers.push({ cell: board[idx], fromIdx: idx });
    }
    for (let i = 0; i < openSlots.length; i++) {
      const toIdx = openSlots[i];
      if (i < flowers.length) {
        board[toIdx] = flowers[i].cell;
        if (flowers[i].fromIdx !== toIdx) drops.push({ from: flowers[i].fromIdx, to: toIdx, spawned: false });
      } else {
        board[toIdx] = null;
        drops.push({ from: -1, to: toIdx, spawned: true });
      }
    }
  }
  const settle = pool.length === 3 && waves >= 2;
  for (const drop of drops) {
    if (!drop.spawned) continue;
    const color = settle ? refillColor(board, drop.to, cols, pool, rng) : pickRng(pool, rng);
    board[drop.to] = makeTile(color);
  }
  return drops;
}

export function resolveCascades(board, initialWave, opts = {}) {
  const cols = opts.cols || BOARD_COLS, rows = opts.rows || BOARD_ROWS;
  const species = opts.species?.length ? opts.species : FLOWER_IDS, rng = opts.rng || Math.random;
  const steps = [], specialsCreated = [], harvested = {};
  let totalMatched = 0, weedsCleared = 0, dewsBroken = 0, dewChargeGained = 0, scoreGained = 0;
  const recordWave = (w) => {
    steps.push({ ...w, drops: applyGravityAndRefill(board, { cols, rows, species, rng, waves: steps.length + 1 }) });
    totalMatched += w.clearedIndices.length; weedsCleared += w.weedIndices.length;
    dewsBroken += w.dewsBroken; dewChargeGained += w.dewCharge; scoreGained += w.score;
    specialsCreated.push(...w.created);
    for (const [k, v] of Object.entries(w.harvested)) harvested[k] = (harvested[k] || 0) + v;
  };
  if (initialWave) recordWave(initialWave);
  for (let wave = steps.length + 1; wave <= 24; wave++) {
    const { matchedSet, spawns } = findMatchGroups(board, cols, rows, []);
    if (!matchedSet.size) break;
    recordWave(applyClearWave(board, matchedSet, spawns, wave, cols, rows));
  }
  const unsettled = steps.length >= 24 && findMatchGroups(board, cols, rows).matchedSet.size > 0;
  const reshuffled = ensurePlayableBoard(board, { cols, rows, species, rng, force: unsettled });
  return { ok: steps.length > 0, matched: totalMatched, cascades: steps.length, steps, specialsCreated, harvested, weedsCleared, dewsBroken, dewChargeGained, scoreGained, reshuffled };
}

function evaluateSwapPair(board, a, b, cols, rows) {
  if (!canSwapCells(board, a, b, cols)) return null;
  const ca = board[a], cb = board[b];
  if (ca.special === 'rainbow' || cb.special === 'rainbow') return { a, b, weight: 120 + (ca.special && cb.special ? 40 : 0), createsSpecial: true, clearsWeed: false };
  if (ca.special && cb.special) return { a, b, weight: 95, createsSpecial: true, clearsWeed: false };
  board[a] = cb; board[b] = ca;
  const { matchedSet, spawns } = findMatchGroups(board, cols, rows, [b, a]);
  board[a] = ca; board[b] = cb;
  if (!matchedSet.size) return null;
  let weight = matchedSet.size * 10 + spawns.length * 25, clearsWeed = false;
  for (const idx of matchedSet) {
    if (board[idx]?.dew) weight += 6;
    if (adjacentWeedsOf(board, idx, cols, rows).length) { clearsWeed = true; weight += 12; }
  }
  return { a, b, weight, createsSpecial: spawns.length > 0, clearsWeed };
}

// 点名的顾客只改变选步排序。用副本预演首波，既不消耗补花随机数，也不提前拆掉特效。
function requestValue(board, move, requests, cols, rows) {
  const copy = board.slice(), { a, b } = move;
  [copy[a], copy[b]] = [copy[b], copy[a]];
  const direct = computeDirectComboSet(copy, a, b, cols, rows);
  const seeds = direct?.seedSet || findMatchGroups(copy, cols, rows, [b, a]).matchedSet;
  const { hit } = expandSpecialChain(copy, seeds, cols, rows);
  const flowers = {};
  for (const idx of hit) {
    const type = copy[idx]?.t;
    if (type) flowers[type] = (flowers[type] || 0) + 1;
  }
  let progress = 0, remaining = 0;
  for (const r of requests) {
    const need = Math.max(0, r.need - r.got);
    remaining += need;
    progress += Math.min(need, flowers[r.t] || 0);
  }
  return 35 * progress + (progress && progress === remaining ? 70 : 0);
}

export function findBestMove(board, cols = BOARD_COLS, rows = BOARD_ROWS, requests = null) {
  let best = null;
  const consider = (a, b) => {
    const move = evaluateSwapPair(board, a, b, cols, rows);
    if (!move) return;
    if (requests?.length) move.weight += requestValue(board, move, requests, cols, rows);
    if (!best || move.weight > best.weight) best = move;
  };
  for (let i = 0; i < cols * rows; i++) {
    if ((i % cols) + 1 < cols) consider(i, i + 1);
    if (Math.floor(i / cols) + 1 < rows) consider(i, i + cols);
  }
  return best;
}

function safeColorAt(board, idx, cols, pool, rng = null) {
  const r = Math.floor(idx / cols), c = idx % cols, avoid = new Set();
  if (c >= 2 && matchableColor(board[idx - 1]) && matchableColor(board[idx - 1]) === matchableColor(board[idx - 2])) avoid.add(board[idx - 1].t);
  if (r >= 2 && matchableColor(board[idx - cols]) && matchableColor(board[idx - cols]) === matchableColor(board[idx - 2 * cols])) avoid.add(board[idx - cols].t);
  const valid = pool.filter((s) => !avoid.has(s)), choices = valid.length ? valid : pool;
  return rng ? pickRng(choices, rng) : choices[(r * 3 + c) % choices.length];
}

export function ensurePlayableBoard(board, { cols = BOARD_COLS, rows = BOARD_ROWS, species = FLOWER_IDS, rng = Math.random, force = false } = {}) {
  if (!force && findBestMove(board, cols, rows)) return false;
  const movableIdx = [], tiles = [];
  board.forEach((c, i) => { if (isFlower(c) && !c.special) { movableIdx.push(i); tiles.push(cloneCell(c)); } });
  if (movableIdx.length < 3) return false;
  const pool = species.length ? species : FLOWER_IDS;
  for (let attempt = 0; attempt < 40; attempt++) {
    shuffleInPlace(tiles, rng);
    if (attempt >= 16) { const sp = pickRng(pool, rng); for (let k = 0; k < Math.min(3, tiles.length); k++) tiles[k].t = sp; }
    movableIdx.forEach((idx, k) => { board[idx] = cloneCell(tiles[k]); });
    if (!findMatchGroups(board, cols, rows).matchedSet.size && findBestMove(board, cols, rows)) return true;
  }
  // 洗牌保留特效原位。随机重排失败时，也要避开右方或下方固定的条纹和花篮。
  for (let attempt = 0; attempt < 8; attempt++) {
    for (const idx of movableIdx) board[idx] = null;
    movableIdx.forEach((idx, k) => {
      board[idx] = makeTile(refillColor(board, idx, cols, pool, rng), null, tiles[k].dew);
    });
    if (!findMatchGroups(board, cols, rows).matchedSet.size && findBestMove(board, cols, rows)) return true;
  }
  for (let i = 0; i < cols * (rows - 1); i++) {
    if ((i % cols) > cols - 3) continue;
    const quad = [i, i + 1, i + 2, i + 2 + cols];
    if (!quad.every((x) => isFlower(board[x]) && !board[x].special)) continue;
    const prev = quad.map((x) => board[x].t);
    for (let k = 0; k < pool.length; k++) {
      const sp = pool[k], alt = pool[(k + 1) % pool.length] === sp ? 'daisy' : pool[(k + 1) % pool.length];
      board[quad[0]].t = sp; board[quad[1]].t = sp; board[quad[2]].t = alt; board[quad[3]].t = sp;
      if (!findMatchGroups(board, cols, rows).matchedSet.size && findBestMove(board, cols, rows)) return true;
    }
    quad.forEach((x, idx) => { board[x].t = prev[idx]; });
  }
  return true;
}

export function createInitialBoard({ cols = BOARD_COLS, rows = BOARD_ROWS, species = FLOWER_IDS, weeds = 0, dews = 0, rng = Math.random } = {}) {
  const size = cols * rows, board = new Array(size).fill(null), pool = species.length ? species : FLOWER_IDS;
  const weedSlots = shuffleInPlace(Array.from({ length: Math.max(0, size - cols) }, (_, i) => i + cols), rng);
  for (let k = 0; k < Math.min(weeds, weedSlots.length); k++) board[weedSlots[k]] = makeWeed();
  for (let i = 0; i < size; i++) if (!isWeed(board[i])) board[i] = makeTile(safeColorAt(board, i, cols, pool, rng), null, false);
  if (dews > 0) {
    const flowerSlots = shuffleInPlace(board.map((c, i) => (isFlower(c) ? i : -1)).filter((i) => i >= 0), rng);
    for (let k = 0; k < Math.min(dews, flowerSlots.length); k++) board[flowerSlots[k]].dew = true;
  }
  ensurePlayableBoard(board, { cols, rows, species: pool, rng });
  return board;
}

export function executeSwap(board, a, b, opts = {}) {
  const cols = opts.cols || BOARD_COLS, rows = opts.rows || BOARD_ROWS;
  if (!canSwapCells(board, a, b, cols)) return { ok: false, reason: 'invalid-pair' };
  [board[a], board[b]] = [board[b], board[a]];
  const direct = computeDirectComboSet(board, a, b, cols, rows);
  if (direct) {
    const out = resolveCascades(board, applyClearWave(board, direct.seedSet, [], 1, cols, rows), opts);
    out.specialsCreated.unshift(...direct.converted);
    out.comboKind = direct.kind;
    return out;
  }
  const { matchedSet, spawns } = findMatchGroups(board, cols, rows, [b, a]);
  if (!matchedSet.size) { [board[a], board[b]] = [board[b], board[a]]; return { ok: false, reason: 'no-match' }; }
  return resolveCascades(board, applyClearWave(board, matchedSet, spawns, 1, cols, rows), opts);
}

export function runRainbowBooster(board, opts = {}) {
  const cols = opts.cols || BOARD_COLS, rows = opts.rows || BOARD_ROWS;
  const targetSp = opts.targetSpecies && board.some(c => isFlower(c) && c.t === opts.targetSpecies)
    ? opts.targetSpecies : dominantSpecies(board, opts.preferSpecies || 'rose');
  const seedSet = new Set();
  board.forEach((c, i) => { if (isFlower(c) && c.t === targetSp) seedSet.add(i); });
  let extraWeeds = 0;
  board.forEach((c, i) => { if (isWeed(c) && extraWeeds < 2) { seedSet.add(i); extraWeeds++; } });
  if (!seedSet.size) return { ok: false };
  return { ...resolveCascades(board, applyClearWave(board, seedSet, [], 1, cols, rows), opts), targetSpecies: targetSp };
}

export function runShovelBooster(board, targetIdx, opts = {}) {
  const cols = opts.cols || BOARD_COLS, rows = opts.rows || BOARD_ROWS;
  let idx = Number.isInteger(targetIdx) && targetIdx >= 0 && targetIdx < board.length && board[targetIdx] ? targetIdx : -1;
  if (idx < 0) idx = board.findIndex((c) => isWeed(c));
  if (idx < 0) idx = board.findIndex((c) => isFlower(c) && c.dew);
  if (idx < 0) idx = board[Math.floor(board.length / 2)] ? Math.floor(board.length / 2) : board.findIndex(Boolean);
  if (idx < 0) return { ok: false };
  const seedSet = new Set();
  addBoxIndices(seedSet, idx, cols, rows, 1);
  return { ...resolveCascades(board, applyClearWave(board, seedSet, [], 1, cols, rows), opts), targetIdx: idx };
}

export function runShuffleBooster(board, opts = {}) {
  const cols = opts.cols || BOARD_COLS, rows = opts.rows || BOARD_ROWS, rng = opts.rng || Math.random;
  ensurePlayableBoard(board, { cols, rows, species: opts.species || FLOWER_IDS, rng, force: true });
  const normals = board.map((c, i) => (isFlower(c) && !c.special ? i : -1)).filter((i) => i >= 0);
  if (!normals.length) return { ok: true, litIdx: -1, litSpecial: null, litSpecies: null };
  const litIdx = normals[Math.floor(rng() * normals.length)];
  const litSpecial = rng() < 0.5 ? 'striped_h' : 'striped_v';
  board[litIdx].special = litSpecial;
  return { ok: true, litIdx, litSpecial, litSpecies: board[litIdx].t };
}
