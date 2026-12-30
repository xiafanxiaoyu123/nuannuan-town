// 点地面 / 点指路箭头 / 点互动点的自动走路：直线被树、房子、摊位挡住时绕过去。
// 不维护第二份碰撞数据：某个点能不能站，直接问 town.resolve（和手动走路同一套矩形/圆/岛屿边界判定）。
// 直线走得通就返回 null（沿用原来的直线走法）；否则在以起点为原点的 0.5 格网格上做 A*，再把折线拉直。

const BODY = 0.36;   // 与 updatePlayer 里的碰撞半径一致
const CELL = 0.5;
const NEIGHBORS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

export function planPath(town, sx, sz, tx, tz, { reach = 0.2, maxNodes = 7000 } = {}) {
  if (typeof town.resolve !== 'function') return null;
  const probe = { x: 0, y: town.pos?.y || 0, z: 0 };
  const free = (x, z) => { probe.x = x; probe.z = z; town.resolve(probe, BODY); return Math.abs(probe.x - x) + Math.abs(probe.z - z) < 0.04; };
  // 两点之间每 0.3 取一个样，都能站才算看得见；终点附近 reach 以内不查（互动点本身常在障碍里）
  const clear = (ax, az, bx, bz, skipEnd = 0) => {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (d * (1 - t) < skipEnd) break;
      if (!free(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  };
  const total = Math.hypot(tx - sx, tz - sz);
  if (total < 1 || clear(sx, sz, tx, tz, reach)) return null;

  // 目标常在障碍里（互动点）：能站的那圈可能比一格还窄，所以到达半径放宽半格，并记下搜索中离目标最近的格子兜底
  const limit = Math.ceil((total + 14) / CELL), goalR = Math.max(reach, CELL * 0.8) + CELL * 0.5;
  const key = (i, j) => (i + 512) * 1024 + (j + 512);
  const memo = new Map();
  const cellFree = (i, j) => {
    const k = key(i, j);
    let v = memo.get(k);
    if (v === undefined) { v = (i === 0 && j === 0) || free(sx + i * CELL, sz + j * CELL); memo.set(k, v); }
    return v;
  };
  const h = (i, j) => Math.hypot(tx - (sx + i * CELL), tz - (sz + j * CELL));
  // 小顶堆：[f, g, i, j]
  const heap = [[h(0, 0), 0, 0, 0]], best = new Map([[key(0, 0), 0]]), from = new Map();
  const push = (n) => { let c = heap.push(n) - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let c = 0; ;) {
        const l = c * 2 + 1, r = l + 1; let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]]; c = m;
      }
    }
    return top;
  };
  let end = null, seen = 0, near = null, nearH = Infinity;
  while (heap.length && seen++ < maxNodes) {
    const [, g, i, j] = pop();
    if (g > (best.get(key(i, j)) ?? Infinity)) continue;
    const hh = h(i, j);
    if (hh <= goalR) { end = [i, j]; break; }
    if (hh < nearH) { nearH = hh; near = [i, j]; }
    for (const [di, dj, cost] of NEIGHBORS) {
      const ni = i + di, nj = j + dj;
      if (Math.abs(ni) > limit || Math.abs(nj) > limit || !cellFree(ni, nj)) continue;
      if (di && dj && (!cellFree(i + di, j) || !cellFree(i, j + dj))) continue; // 不斜穿墙角
      const ng = g + cost * CELL, k = key(ni, nj);
      if (ng >= (best.get(k) ?? Infinity)) continue;
      best.set(k, ng); from.set(k, [i, j]);
      push([ng + h(ni, nj), ng, ni, nj]);
    }
  }
  if (!end && near && nearH <= goalR + 1) end = near; // 到不了规定半径，但能走到很近
  if (!end) return null; // 找不到路：交回原来的直线逻辑（走到挡住为止）
  const cells = [];
  for (let c = end; c; c = from.get(key(c[0], c[1]))) cells.push({ x: sx + c[0] * CELL, z: sz + c[1] * CELL });
  cells.reverse();
  // 拉直：从当前锚点出发，尽量直奔最远的那个看得见的节点
  const path = [];
  for (let a = 0; a < cells.length - 1;) {
    let b = cells.length - 1;
    while (b > a + 1 && !clear(cells[a].x, cells[a].z, cells[b].x, cells[b].z)) b--;
    path.push(cells[b]); a = b;
  }
  return path.length ? path : null;
}
