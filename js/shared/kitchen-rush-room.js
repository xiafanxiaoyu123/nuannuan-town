import { KR_RECIPES, krLevel } from './kitchen-rush-levels.js';
import { PACK_MAX_JOBS, PACK_MAX_RESULTS } from './shop-room-protocol.js';

// 房间协议只同步菜票、回执和营业额。副厨使用学徒厨房的动线和完整料架，无需猜测房主选的关卡。
const apprentice = krLevel(1);
export const KR_PARTNER_KITCHEN = Object.freeze({
  ...apprentice, name: '副厨工作台', mech: ['sink'], recipes: Object.keys(KR_RECIPES),
  hint: '点票选菜，按同一票号分工。房主确认后计入报酬。',
  map: apprentice.map.map((row, r) => ({
    0: '#T#O#M#L#R#D#', 1: 'F...........#', 7: 'k##B##P#WX#k#',
  })[r] || row),
});
const jobId = order => 'ord' + order.id;
const validJob = j => /^ord[1-9]\d{0,11}$/.test(j?.id) && Object.hasOwn(KR_RECIPES, j.recipe);
const available = o => o.left > 0 && Number.isSafeInteger(o.id) && o.id > 0;
export const krRoomJobs = k => k.orders.filter(available).slice(0, PACK_MAX_JOBS).map(o => ({
  id: jobId(o), recipe: o.recipe, vip: !!o.vip, who: String(o.resident || '').slice(0, 12),
}));

// 房主交付与回执处理都消耗同一张真实菜票。过期、重放、同名错票均不能挪用下一单。
export function acceptKitchenDish(k, result, done) {
  if (!result || done.includes(result.id) || result.steps?.plate !== 1 || result.steps?.serve !== 1) return null;
  const index = k.orders.findIndex(o => available(o) && jobId(o) === result.id && o.recipe === result.dish);
  if (index < 0 || index >= PACK_MAX_JOBS) return null;
  const [order] = k.orders.splice(index, 1);
  done.push(result.id);
  if (done.length > PACK_MAX_RESULTS) done.shift();
  if (k.focusOrderId === order.id) k.focusOrderId = null;
  return order;
}

export class KitchenPartnerTickets {
  constructor() {
    this.pending = new Map();
    this.orders = new Map();
    this.confirmed = new Set();
    this.revision = -1;
    this.count = 0;
    this.earnings = 0;
    this.shared = 0;
    this.phase = 'lobby';
  }
  take(k, event) {
    if (event?.t !== 'deliver' || k.orders.some(o => o.id === event.orderId)) return null;
    const order = this.orders.get(event.orderId);
    if (!order || this.phase !== 'play' || this.pending.has(order.id) || this.confirmed.has(order.id) || order.recipe !== event.recipe) return null;
    const rec = KR_RECIPES[order.recipe];
    const amount = rec.price + (rec.plate.length > 1 && event.stackBonus === 2 ? 2 : 0) + (event.garnished && event.garnishBonus === 6 ? 6 : 0);
    this.pending.set(order.id, { amount, recipe: order.recipe });
    return {
      id: order.id, dish: order.recipe, candy: !!event.candyTip,
      steps: { catch: 1, chop: Number(k.stats.chopped > 0), wash: Number(k.stats.washed > 0), plate: 1, serve: 1 },
    };
  }
  // 房间已在传输本票时，重连的副厨只能等房主确认，不重复交付，也不重领上一台的报酬。
  sync(k, state) {
    const host = state?.host;
    if (!host || this.phase === 'over' || state.revision < this.revision) return null;
    if (this.phase === 'play' && host.phase === 'lobby') return null;
    this.revision = state.revision ?? this.revision;
    this.phase = host.phase;
    this.shared = host.score;
    this.summary = host.summary;
    k.candyStock = host.ribbon;
    k.candyCd = host.shearsCd;
    for (const id of host.done || []) this.confirmed.add(id);
    const inFlight = new Set((state.results || []).map(r => r.id));
    const jobs = host.phase === 'play' ? (host.jobs || []).filter(validJob) : [];
    const fresh = new Map();
    let paid = 0, missed = 0;
    for (const [id, { amount, recipe }] of this.pending) {
      if (this.confirmed.has(id)) {
        paid += amount;
        this.count++;
      } else if (jobs.some(j => j.id === id && j.recipe === recipe)) continue;
      else missed++;
      this.pending.delete(id);
    }
    this.earnings += paid;
    for (const j of jobs) {
      if (fresh.has(j.id) || this.confirmed.has(j.id) || inFlight.has(j.id) || this.pending.has(j.id)) continue;
      const old = this.orders.get(j.id);
      if (old && old.recipe !== j.recipe) continue;
      fresh.set(j.id, old || {
        id: j.id, recipe: j.recipe, resident: j.who, vip: j.vip,
        // 协议不携带逐票耐心。客机只显示房主的营业倒计时，绝不独立催单。
        left: 1, limit: 1,
      });
    }
    this.orders = fresh;
    k.orders = [...fresh.values()];
    if (!fresh.has(k.focusOrderId)) k.focusOrderId = null;
    return { paid, missed };
  }
}
