// 格子路径只考虑当前能踏上的地面。厨师仍按原有速度、碰撞和冰面惯性移动。
export const krTile = (k, c, r) => (c >= 0 && r >= 0 && c < k.cols && r < k.rows ? k.tiles[r * k.cols + c] : null);
export const walkable = (k, t) => !!t && (t.kind === 'floor' || t.kind === 'ice' || t.crossing === true || (t.kind === 'gang' && !k.drift?.apart));

const graphs = new WeakMap();
const neighbors = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function kitchenReach(k, bot) {
  const start = krTile(k, Math.floor(bot.x), Math.floor(bot.z));
  const cached = graphs.get(bot);
  if (cached && cached.start === start && cached.apart === k.drift?.apart &&
    cached.fires === k.stats.fires && cached.extinguished === k.stats.extinguished && cached.until > k.time) return cached;
  const dist = new Map(), prev = new Map();
  if (!start) return { dist, prev };
  const q = [start]; dist.set(start, 0);
  for (let i = 0; i < q.length; i++) {
    const cur = q[i], d = dist.get(cur);
    for (const [dc, dr] of neighbors) {
      const n = krTile(k, cur.c + dc, cur.r + dr);
      if (n && walkable(k, n) && !(n.fire > 0) && !dist.has(n)) { dist.set(n, d + 1); prev.set(n, cur); q.push(n); }
    }
  }
  const graph = { start, dist, prev, apart: k.drift?.apart, fires: k.stats.fires,
    extinguished: k.stats.extinguished, until: k.time + .32 };
  graphs.set(bot, graph);
  return graph;
}
export function bestAdjFor(k, t, distMap, bot) {
  if (!t) return null;
  let best = null, bd = Infinity;
  for (const [dc, dr] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const n = krTile(k, t.c + dc, t.r + dr);
    if (!n || !walkable(k, n) || n.fire > 0 || !distMap.has(n)) continue;
    const d = distMap.get(n) + Math.hypot(n.c + 0.5 - bot.x, n.r + 0.5 - bot.z) * 0.25;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

// 一次委托只对应一个具体工位和一个动作。换单、食材被取走或本人开始操控时即撤销。
const requests = new WeakMap();
export const kitchenStep = chef => requests.get(chef)?.job;
export const stopKitchenStep = chef => requests.delete(chef);

export function requestKitchenStep(k, index, job) {
  const chef = k.chefs[index], t = job?.tile;
  if (!chef || !t || k.isCamp || k.shopRoom || chef.stun > 0) return false;
  if (!k.coop && index !== k.active) return false;
  if (job.action === 'wait' || krTile(k, t.c, t.r) !== t) return false;
  requests.set(chef, {
    job, start: k.time, held: chef.hold, item: t.item, dirty: t.dirty, ingredient: t.item?.items?.[0],
    orderId: job.orderId, focus: k.focusOrderId, action: job.action, working: false,
  });
  return true;
}

function expired(k, chef, route) {
  const t = route.job.tile;
  if (krTile(k, t.c, t.r) !== t || k.time - route.start > 12) return true;
  if (route.focus !== k.focusOrderId || route.orderId && !k.orders.some(o => o.id === route.orderId)) return true;
  if (route.working && (t.item?.chopped || t.dirty < route.dirty || (t.fire <= 0 && t.item?.t !== 'ing' && t.kind !== 'sink'))) return true;
  if (route.working && t.kind === 'board' && t.item === route.held && !chef.hold) return false;
  return t.item !== route.item || chef.hold !== route.held;
}

function waypoint(k, chef, t) {
  const maps = kitchenReach(k, chef), current = krTile(k, Math.floor(chef.x), Math.floor(chef.z));
  const end = bestAdjFor(k, t, maps.dist, chef);
  if (!end) return null;
  if (end === current) return { mx: (t.c - end.c) * .25, mz: (t.r - end.r) * .25 };
  let next = end;
  while (maps.prev.get(next) && maps.prev.get(next) !== current) next = maps.prev.get(next);
  const cx = current.c + .5, cz = current.r + .5;
  const dx = next.c - current.c, dz = next.r - current.r;
  // 先横向对齐再拐弯，避免在砧板或中岛的外角连续蹭墙。
  const offAxis = dx ? Math.abs(cz - chef.z) : Math.abs(cx - chef.x);
  const move = offAxis < .176;
  const ice = current.kind === 'ice';
  const tx = cx + (move ? dx : 0) - chef.x - (ice ? chef.vx * .19 : 0);
  const tz = cz + (move ? dz : 0) - chef.z - (ice ? chef.vz * .19 : 0);
  const d = Math.max(.5, Math.hypot(tx, tz));
  return { mx: tx / d, mz: tz / d };
}

export function kitchenStepInput(k, chef, input, facing) {
  const route = requests.get(chef);
  if (!route) return input;
  if (!input || input.mx || input.mz || input.pick || input.act || input.throw || input.dash || expired(k, chef, route)) {
    stopKitchenStep(chef);
    return input;
  }
  const t = route.job.tile;
  if (facing(k, chef) !== t) {
    const step = waypoint(k, chef, t);
    if (!step) stopKitchenStep(chef);
    return step || input;
  }
  if (route.action === 'act') {
    route.working = true;
    return { act: true };
  }
  if (route.action === 'pour') {
    if (t.item?.burnt || !t.item?.items?.length || t.item.items[0] !== route.ingredient || t.fire) {
      stopKitchenStep(chef);
      return input;
    }
    if (!t.item.done) return input;
  }
  stopKitchenStep(chef);
  return { pick: true };
}
