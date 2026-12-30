import { kitchenHeading } from './kitchen-rush-guide.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { ui } from '../ui/ui.js';
import { svg } from '../ui/components/svg.js';
import { KR, krServiceTask } from '../shared/kitchen-rush-core.js';
import { KR_INGREDIENTS, KR_RECIPES, krLevel } from '../shared/kitchen-rush-levels.js';
import { focusedOrder, focusOrder, kitchenProgress } from '../shared/kitchen-rush-service.js';
import { requestKitchenStep, kitchenStep, stopKitchenStep } from '../shared/kitchen-rush-routing.js';

const idText = order => '#' + String(order.id).replace(/^ord/, '');
const write = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const safe = g => g.playing && !g.isCamp && !ui.modals;
const describe = rec => {
  const first = rec.plate[0];
  if (first.startsWith('soup_')) return KR_INGREDIENTS[first.slice(5)].icon + '×3🍲 切好同锅';
  return rec.id === 'salad' ? '🥬切 + 🍅切 · 同盘' : '🐟切 + 🍚煮 · 同盘';
};

function selectTicket(g, order) {
  if (!safe(g) || !focusOrder(g.k, order.id)) return;
  for (const chef of g.k.chefs) if (kitchenStep(chef)?.orderId !== order.id) stopKitchenStep(chef);
  audio.sfx('tab');
  g.renderOrders();
  syncService(g, true);
}

function ticket(g, o) {
  const recipe = KR_RECIPES[o.recipe];
  const time = h('span', { class: 'kr-ticket-eta' });
  const fill = h('i');
  const name = (o.vip ? '👑' : '') + recipe.name;
  const detail = [idText(o), name, o.resident, o.wish, recipe.steps].filter(Boolean).join(' · ');
  const el = h(g.isCamp ? 'div' : 'button', {
    class: 'kr-ticket in bento-row-card' + (o.vip ? ' vip' : ''),
    'data-kr-order': o.recipe, 'data-kr-order-id': String(o.id),
    ...(o.vip && { 'data-kr-vip': '1' }),
    ...(o.resident && { 'data-kr-resident': o.resident }),
    'aria-label': (g.isCamp ? '' : '优先做 ') + detail,
    title: detail + (g.isCamp ? '' : ' · 点票优先做这单'),
    ...(!g.isCamp && { type: 'button', onclick: e => { e.stopPropagation(); selectTicket(g, o); } }),
  }, h('b', {}, h('span', { class: 'kr-ticket-no' }, idText(o)), name), time,
    h('small', {}, describe(recipe)), h('div', { class: 'kr-ticket-t', hidden: !!g.partnerTickets }, fill));
  g.orderBar.append(el);
  return { el, time, fill };
}

export function renderKitchenTickets(g) {
  const k = g.k, chosen = focusedOrder(k);
  for (const [id, v] of g.ticketEls) {
    if (k.orders.some(o => o.id === id)) continue;
    v.el.remove();
    g.ticketEls.delete(id);
  }
  for (const o of k.orders) {
    if (!g.ticketEls.has(o.id)) g.ticketEls.set(o.id, ticket(g, o));
    const { el, time, fill } = g.ticketEls.get(o.id);
    const focused = !g.isCamp && o === chosen;
    const fraction = Math.min(1, Math.max(0, o.left / (o.limit || o.maxTime || 80)));
    const secs = Math.ceil(o.left);
    if (!g.partnerTickets) fill.style.transform = `scaleX(${fraction.toFixed(3)})`;
    if (el._focused !== focused) {
      el._focused = focused;
      if (!g.isCamp) el.setAttribute('aria-pressed', String(focused));
    }
    if (el._secs === secs && el._sugar === !!o.candySweetened && !g.partnerTickets) continue;
    el._secs = secs;
    el._sugar = !!o.candySweetened;
    write(time, g.partnerTickets ? (focused ? '主做' : '可选') : g.isCamp ? '练习' : secs + '秒');
    el.dataset.krTip = g.partnerTickets ? '0' : String(krLevel.calcOrderTip(KR.tipMax * k.mod.tip, fraction));
    el.classList.toggle('sweetened', !!o.candySweetened);
    el.classList.toggle('hot', fraction >= .7);
    el.classList.toggle('mid', fraction >= .33 && fraction < .7);
    el.classList.toggle('warn', fraction < .33);
  }
  if (!g.isCamp) syncService(g);
  g.syncHudPills?.();
}

export function askKitchenStep(g, slot) {
  if (!safe(g) || (slot && !g.coop)) return;
  const i = g.coop ? slot : g.k.active, chef = g.k.chefs[i];
  if (kitchenStep(chef)) {
    stopKitchenStep(chef);
    syncService(g, true);
    return;
  }
  const job = krServiceTask(g.k, i);
  const shown = g.service.tasks[i];
  const same = job && shown && shown.tile === job.tile && shown.label === job.label && shown.orderId === job.orderId;
  if (same && job.action !== 'wait' && requestKitchenStep(g.k, i, job)) {
    audio.sfx('click');
  } else {
    const reason = chef.stun > 0 ? '厨师暂时动不了，站稳后再试。'
      : !job ? emptyTask(g, i)
      : job.action === 'wait' ? job.label : '工位或菜票已变化，下一步可' + job.label + '。';
    g.toastOnce('service-step-' + i, reason, 2);
  }
  syncService(g, true);
}

function changeRole(g) {
  if (!safe(g) || g.coop || g.net) return;
  g.k.assistantRole = g.k.assistantRole === 'prep' ? 'relay' : 'prep';
  audio.sfx('tab');
  syncService(g, true);
}

function actionButton(kind, data, apply) {
  const label = h('span'), job = h('strong');
  const el = h('button', {
    type: 'button', class: 'kr-task ' + kind, ...data,
    onclick: e => { e.stopPropagation(); apply(); },
  }, label, job);
  return { el, label, job };
}

export function createKitchenService(g) {
  const name = h('strong'), progress = h('span');
  const steps = [0, 1].map(i => actionButton('kr-step', { 'data-kr-step': String(i + 1) }, () => askKitchenStep(g, i)));
  const role = actionButton('kr-role', { 'data-kr-role': 'relay' }, () => changeRole(g));
  const heading = kitchenHeading(g, name, progress);
  const camp = !g.isCamp && !g.net && g.stage <= 2 && h('button', {
    type: 'button', class: 'kr-tip-camp-btn', 'data-kr-go-camp': '1', title: '前往主厨训练营', 'aria-label': '前往主厨训练营',
    onclick: () => { if (safe(g)) g.switchToOpts(g.campOptions(1)); },
  }, svg('book', 'i-svg'), h('span', {}, '训练营'));
  g.service = { heading, name, progress, steps, role, tasks: [], nextAt: -1 };
  g.tipSubEl = steps[0].job;
  g.tipEl = h('div', {
    class: 'kr-service', 'data-kr-level': String(g.level.n), hidden: g.isCamp,
  }, heading, ...steps.map(step => step.el), role.el, camp);
  if (!g.isCamp) syncService(g, true);
}

function emptyTask(g, i) {
  const k = g.k, peer = k.chefs[1 - i];
  if (g.partnerTickets?.phase === 'lobby') return '等房主开店';
  if (!k.orders.length) return g.partnerTickets?.pending.size ? '等房主确认' : '等客人点菜';
  if (k.drift?.apart) return '抛投或等靠岸';
  if (k.chefs[i].stun > 0) return '撞晕恢复中';
  if (peer.hold?.t === 'plate') return '搭档装盘中';
  if (k.level.mech.includes('split')) return i ? '接中间的菜' : '等右厨接菜';
  return peer.hold ? '搭档备菜中' : '等搭档接手';
}

function taskLabel(k, job, fallback, showNumber) {
  if (!job) return fallback;
  const ticket = k.orders.find(o => o.id === job.orderId && o.left > 0);
  if (!ticket || (!showNumber && ticket === focusedOrder(k))) return job.label;
  return idText(ticket) + ' ' + job.label;
}

function syncStep(g, slot) {
  const { k, service } = g;
  const btn = service.steps[slot], i = g.coop ? slot : k.active;
  btn.el.hidden = slot === 1 && !g.coop;
  if (btn.el.hidden) return;
  const job = service.tasks[i], active = !!kitchenStep(k.chefs[i]);
  const wait = !job || job.action === 'wait';
  const key = g.touchMode ? '' : slot ? ' K' : ' J';
  btn.el.disabled = wait && !active;
  btn.el.dataset.chef = String(i + 1);
  btn.el.classList.toggle('running', active);
  write(btn.label, (i + 1) + 'P · ' + (active ? '点此停下' : wait ? '留意工位' : '点做一步' + key));
  write(btn.job, taskLabel(k, job, emptyTask(g, i), false));
}

function syncService(g, force = false) {
  const { k, service } = g;
  const order = focusedOrder(k);
  const bot = g.coop || g.net ? -1 : 1 - k.active;
  const assignment = bot < 0 ? null : krServiceTask(k, bot);
  if (!force && (bot < 0 || service.tasks[bot] === assignment) && service.nextAt > k.time && order === service.order && service.active === k.active &&
    g.coop === service.coop && service.touch === g.touchMode) return;
  service.nextAt = k.time + .1;
  service.order = order;
  service.coop = g.coop;
  service.active = k.active;
  service.touch = g.touchMode;
  const selected = order ? idText(order) + ' ' + KR_RECIPES[order.recipe].name : g.level.name;
  write(service.name, selected);
  const status = order ? kitchenProgress(k, order).label : (g.net ? emptyTask(g, k.active) : '开档备菜');
  write(service.progress, status);
  service.tasks = k.chefs.map((_, i) => i === bot ? assignment : krServiceTask(k, i));
  syncStep(g, 0);
  syncStep(g, 1);
  service.role.el.hidden = !!(g.coop || g.net);
  if (service.role.el.hidden) return;
  const prep = k.assistantRole === 'prep';
  const role = prep ? 'prep' : 'relay';
  if (service.role.el.dataset.krRole !== role) service.role.el.dataset.krRole = role;
  service.role.el.title = prep ? '你装盘出餐。点击改为接力，副厨能替你完成亲手备过的菜。'
    : '副厨会接手你备过的菜。点击改为只备菜，留给你装盘出餐。';
  write(service.role.label, prep ? '副厨 · 只备菜 ⇄' : '副厨 · 接力 ⇄');
  const waiting = k.chefs[bot].stun > 0 ? '撞晕恢复中' : prep ? '等你装盘' : '等你搭手';
  write(service.role.job, taskLabel(k, service.tasks[bot], waiting, true));
}
