// 仅离线保卫战使用。居民和玩家都提交普通方向与射击输入，胜负只读取原始订单区着色和完整度。
import { DEFENSE_ZONES, FIELD, TOOLS, canyonWaypoint, paintBlob } from './dye.js';

export const DEFENSE_POSTS = DEFENSE_ZONES.map((zone, i) => ({
  ...zone, id: i, name: ['左上', '右上', '下方'][i],
}));
export const GUARD_DUTY = Object.freeze({ seconds: 8, enemies: 3 });
export const guardQualified = p => p.onDuty >= GUARD_DUTY.seconds || p.guards >= GUARD_DUTY.enemies;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// 最后一帧也要在冻结回执前登记。先有一次真实上色或驱散，才开始计算圈边喷涂次数。
export function creditGuardStroke(p, time) {
  if (p.seq === (p.dutySeq || 0)) return;
  p.dutySeq = p.seq;
  p.lastSpray = time;
  if ((!p.painted && !p.guards) || time < (p.nextDutyAt || 0)) return;
  if (!DEFENSE_POSTS.some(z => dist(z, p) <= z.r + 3)) return;
  p.onDuty++;
  p.nextDutyAt = time + 1;
}

function weakSpot(grid, zone, player) {
  let aim = null, best = Infinity;
  for (let z = zone.z - zone.r; z <= zone.z + zone.r; z++) {
    for (let x = zone.x - zone.r; x <= zone.x + zone.r; x++) {
      if (grid.own[z * FIELD.cols + x]) continue;
      const center = (x - zone.x) ** 2 + (z - zone.z) ** 2;
      if (center > zone.r ** 2) continue;
      const d = player ? (x + .5 - player.x) ** 2 + (z + .5 - player.z) ** 2 : center;
      if (d >= best) continue;
      best = d;
      aim = { x: x + .5, z: z + .5 };
    }
  }
  return aim;
}

export class DefensePatrol {
  constructor(session, post) {
    this.session = session;
    this.casual = session.defenseDifficulty === 'casual';
    this.post = Number.isInteger(post) && DEFENSE_POSTS[post] ? post : 0;
    this.duty = new Map();
    this.helpers = [];
    this.helper = null;
    this.until = this.readyAt = this.swapAt = this.calls = 0;
    for (const [i, p] of session.match.players.entries()) {
      const id = (this.post + i) % 3, zone = DEFENSE_POSTS[id];
      if (i) this.helpers.push(p);
      else { this.lead = p; p.onDuty = 0; }
      this.duty.set(p.i, id);
      p.x = zone.x + .5;
      p.z = zone.z + (id === 2 ? -3.4 : 3.4);
      const edge = weakSpot(session.match.grid, zone, p) || zone;
      p.a = Math.atan2(edge.z - p.z, edge.x - p.x);
      // 调整初始色号以对应站位，仍然预涂三块同样大小的布，不计入亲自染色。
      if (i < 3 && this.post) paintBlob(session.match.grid, zone.x, zone.z, zone.r, p.i);
    }
  }

  get active() { return this.session.time < this.until; }
  get qualified() { return guardQualified(this.lead); }
  get playable() { return this.session.phase === 'play' && !this.session.pauseOwners.size; }
  get home() { return DEFENSE_POSTS[this.post]; }

  step() {
    const { time, match } = this.session;
    creditGuardStroke(this.lead, time);
    if (!this.casual || this.active || time < this.readyAt || time - (this.lead.lastSpray ?? -10) > 6) return;
    if (match.defense.zones[this.post] < 53) this.call(true);
  }

  call(auto = false) {
    const { time, match } = this.session;
    if (!this.playable || !this.helpers.length || time < this.readyAt || this.active) return false;
    const strength = p => (match.defense.zones[this.duty.get(p.i)] || 0) - dist(p, this.home) * .45;
    this.helper = this.helpers.slice().sort((a, b) => strength(b) - strength(a))[0];
    this.until = time + 8;
    this.readyAt = time + (this.casual ? 19 : 28);
    this.calls++;
    this.auto = auto;
    return true;
  }

  swap() {
    const { time } = this.session;
    if (!this.playable || this.active || time < this.swapAt) return false;
    const next = (this.post + 1) % 3;
    const peer = this.helpers.find(p => this.duty.get(p.i) === next);
    if (!peer) return false;
    this.duty.set(peer.i, this.post);
    this.duty.set(this.lead.i, next);
    this.post = next;
    this.swapAt = time + 9;
    return true;
  }

  aimFor(zone, player) {
    const { defense, grid } = this.session.match;
    let target, range = zone.r + 7;
    for (const e of defense.enemies) {
      if (e.target !== zone.id) continue;
      const d = dist(e, zone);
      if (d < range) { target = e; range = d; }
    }
    if (target) return target;
    if (defense.zones[zone.id] >= 94) return null;
    return weakSpot(grid, zone, player);
  }

  assist() {
    if (!this.casual) return null;
    const p = this.lead, aim = this.aimFor(this.home, p);
    if (!aim || dist(p, aim) > TOOLS[p.tool].range + 1) return null;
    return { a: Math.atan2(aim.z - p.z, aim.x - p.x), d: Math.max(.5, dist(p, aim)) };
  }

  input(p) {
    const post = this.active && p === this.helper ? this.post : this.duty.get(p.i);
    const zone = DEFENSE_POSTS[post], aim = this.aimFor(zone);
    const destination = aim && dist(aim, zone) < zone.r + 3 ? aim : zone;
    const via = canyonWaypoint(p, destination, this.session.match.effect);
    const dest = via || destination;
    const len = Math.max(1, dist(dest, p));
    const move = via || len > (aim ? 2.2 : 1.1);
    const target = aim || dest;
    const range = dist(p, target);
    return {
      mx: move ? (dest.x - p.x) / len : 0,
      mz: move ? (dest.z - p.z) / len : 0,
      a: Math.atan2(target.z - p.z, target.x - p.x),
      d: Math.max(.5, Math.min(TOOLS.spray.range, range)),
      tool: 'spray', fire: !!aim && range <= TOOLS.spray.range + .5, sprint: false,
    };
  }
}
