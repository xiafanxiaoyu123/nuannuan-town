import { S, addCoins, stat, flushSave } from '../core/state.js';
import { audio } from '../core/audio.js';
import { wait } from '../core/util.js';
import { ui } from '../ui/ui.js';
import { rollCraftDrops, craftDropLines } from '../shared/craft-mats.js';
import { acceptKitchenDish } from '../shared/kitchen-rush-room.js';
import { Z0 } from './kitchen-rush-scene.js';

export function receiveKitchenRoom(g, event) {
  if (!g.net || g.dead || g.state === 'over') return;
  if (event?.type === 'closed') {
    ui.toast(event.error || '联机房间已关闭', { kind: 'warn', life: 2000 });
    if (g.partnerTickets) {
      g.partnerTickets.phase = 'over';
      if (g.resolve) void g.finish();
    }
    return;
  }
  const state = event?.state;
  if (event?.type !== 'state' || !state) return;
  if (g.partnerTickets) return syncPartner(g, state);
  if (!g.isNetHost() || g.state !== 'play' || state.host?.phase !== 'play' || state.revision < g._netRevision) return;
  g._netRevision = state.revision;
  let changed = false;
  for (const result of state.results || []) {
    if (state.host.done?.includes(result.id) || !state.host.jobs?.some(job => job.id === result.id && job.recipe === result.dish)) continue;
    const order = acceptKitchenDish(g.k, result, g._netDoneIds);
    if (!order) continue;
    g.ticketOut(order.recipe, 'done', order.id);
    g._netPacks++;
    const before = g.score;
    g.addScore(18);
    const delta = g.score - before;
    g._netBonus += delta;
    g.floatAt({ x: 0, y: 2.1, z: Z0 }, `副厨完成 #${order.id} · +${delta}`, 'coin');
    changed = true;
  }
  for (const action of state.actions || []) {
    if (action?.type !== 'shears' || !(action.seq > g._netSeq)) continue;
    g._netSeq = action.seq;
    if (g.k.candyStock > 0 && g.k.candyCd <= 0 && g.k.orders.length) g.givePatienceCandy();
  }
  if (changed) {
    g.renderOrders();
    g.publishNet();
  }
}

function syncCandyAccess(game, host) {
  if (host.phase !== 'play') return;
  // 老房间只有数量和冷却。已在本局见过可用库存时，不能把耗尽当成锁定。
  const unlocked = host.candyUnlocked ?? (host.ribbon > 0 || host.shearsCd > 0 || !game.lockedTools.has('candy'));
  if (unlocked && game.lockedTools.delete('candy')) game.syncKeyHint();
  if (!unlocked && !game.lockedTools.has('candy')) {
    game.lockedTools.add('candy');
    game.syncKeyHint();
  }
}

function syncPartner(g, state) {
  const receipt = g.partnerTickets.sync(g.k, state);
  if (!receipt) return;
  syncCandyAccess(g, state.host);
  if (receipt.paid) {
    g.score = g.partnerTickets.earnings;
    g.addScore(0);
    g.floatAt({ x: 0, y: 2.1, z: Z0 }, `房主已确认 · +${receipt.paid}`, 'coin');
    audio.sfx('serve');
  }
  if (receipt.missed) g.toastOnce('net-missed', '这票已出餐或超时，换一份新单吧。');
  if (!receipt.paid) g.syncGoalProgress();
  g.renderOrders();
  if (state.host.phase === 'over' && g.resolve) void g.finish();
}

export function sendKitchenDish(g, event) {
  const result = g.partnerTickets.take(g.k, event);
  if (!result) return;
  g.floatAt({ x: 0, y: 2.1, z: Z0 }, `已送 #${result.id.slice(3)} · 等待确认`, 'good');
  void Promise.resolve().then(() => g.net?.submit(result)).catch(() => {
    if (!g.net || g.dead || g.state === 'over') return;
    const latest = g.net.state;
    // 超时并不等于对方未收单，先以最新快照中的待确认结果与回执为准。
    if (latest?.results?.some(r => r.id === result.id) || latest?.host?.done?.includes(result.id)) return;
    if (!g.partnerTickets.pending.delete(result.id)) return;
    if (latest) syncPartner(g, latest);
    g.toastOnce('net-submit', '这票未送达，请核对稍后刷新的菜单。');
  });
}

export function assistKitchenPatience(g) {
  if (g._askingCandy || !g.k.orders.length || !g.k.candyStock || g.k.candyCd > 0) return false;
  const room = g.net;
  g._askingCandy = true;
  void Promise.resolve().then(() => {
    if (g.net === room && g.playing) return room.shears();
  }).then(result => {
    if (g.net !== room || !g.playing || !result || result.ok === false) return;
    ui.toast('已请主厨送糖。按主厨选票，未选时先照顾最着急的客人。', { life: 2400 });
  }).catch(() => {
    if (g.net === room && g.playing) g.toastOnce('net-candy', '送糖请求未确认，请查看主厨的余糖和冷却后再试。');
  }).finally(() => { g._askingCandy = false; });
  return true;
}

export function syncKitchenClock(g) {
  const state = g.net?.state, host = state?.host;
  const waiting = g.partnerTickets.phase === 'lobby';
  // 副厨的出餐、堆肥和本地计时不能给共享库存加糖或提前结束冷却。
  if (host && state.revision === g.partnerTickets.revision) {
    g.k.candyStock = host.ribbon;
    g.k.candyCd = host.shearsCd;
  }
  // 只有房主能决定是否打烊。网速较慢时可以等最后一次回执。
  g.time = waiting ? g.duration : Math.max(1, host?.time ?? g.time);
  if (g.timerNum) g.timerNum.textContent = waiting ? '候场' : String(Math.ceil(host?.time ?? g.time));
  if (g.timerFill) g.timerFill.style.transform = `scaleX(${Math.min(1, g.time / g.duration)})`;
}

export async function finishKitchenPartner(g) {
  if (g.state === 'over' || g.dead) return;
  g.state = 'over';
  g.stopMomoCheer();
  g.syncMomoSkill();
  g.onFinish();
  const tickets = g.partnerTickets, total = tickets.earnings;
  if (total) addCoins(total, 'game');
  const craft = rollCraftDrops(S, { shop: g.id, partner: true, packs: tickets.count });
  if (tickets.count) stat('bistro_partner');
  flushSave();
  const lines = [
    ['共同营业额', tickets.shared],
    ['我的出餐', `房主确认 ${tickets.count} 单`],
    ['我的报酬', total],
    ['关卡进度', '记录在房主的料理屋'],
  ];
  if (tickets.summary) lines.push(['协作加成', `房主收到 ${tickets.summary.packs} 单 · +${tickets.summary.bonus}`]);
  lines.push(...craftDropLines(S, craft));
  audio.sfx('bell');
  await wait(.6);
  if (g.dead) return;
  const choice = await ui.resultPanel({
    title: tickets.count ? '副厨出餐完成！' : '副厨收工', ribbon: '奇妙料理屋 · 联机',
    stars: 0, record: false, lv: g.lv, mult: 1, bonus: { ...g.bonus, pct: 0, n: 0 }, total, lines,
    next: false, again: false, extraActions: [],
  });
  g.resolve?.(choice === 'again' ? 'exit' : choice);
}
