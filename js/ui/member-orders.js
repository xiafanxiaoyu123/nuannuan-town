// 每次打开商城只维护当前账号的一份订单列表。选择、拦重复下单、核对回执都从这份列表读取。
export const TERMINAL = new Set(['PAID','CLOSED','CREATE_FAILED','REFUNDED','REFUND_REVIEW','CANCELLED','EXPIRED']);
export const statusOf = order => String(order?.status || '').toUpperCase();
export const expired = order => !TERMINAL.has(statusOf(order)) && Number(order?.expiresAt) > 0 && Number(order.expiresAt) <= Date.now();

function valid(order) {
  return typeof order?.outTradeNo === 'string' && /^[A-Za-z0-9_-]{6,100}$/.test(order.outTradeNo)
    && typeof order.sku === 'string' && order.sku.length > 0
    && Number.isSafeInteger(order.amountFen) && order.amountFen > 0
    && (statusOf(order) === 'PENDING' || TERMINAL.has(statusOf(order)));
}

const incomplete = () => new Error('订单记录不完整，请刷新原订单，暂勿重复付款。');
const waiting = order => statusOf(order) === 'PENDING' && !expired(order);

export function memberOrders(owner) {
  let snapshot = null;
  let phase = owner ? 'loading' : 'guest';
  let selected = '';
  const rows = () => snapshot?.orders || [];
  const active = () => rows().find(o => o.outTradeNo === selected);
  const pending = sku => rows().find(o => o.sku === sku && waiting(o));

  function restore(data, sku) {
    const orders = data?.orders;
    if (!owner || (data?.user && data.user.id !== owner) || !Array.isArray(orders) ||
        !orders.every(valid) || new Set(orders.map(o => o.outTradeNo)).size !== orders.length) throw incomplete();
    snapshot = data;
    phase = 'ready';
    if (active()) return;
    const first = pending(sku) || orders.find(waiting) || orders[0];
    selected = first?.outTradeNo || '';
  }

  function select(number) {
    if (rows().some(o => o.outTradeNo === number)) selected = number;
  }

  function remember(order, expected) {
    if (!snapshot || !valid(order) || order.sku !== expected.sku || order.amountFen !== expected.amountFen) throw incomplete();
    if (expected.outTradeNo && (order.outTradeNo !== expected.outTradeNo || order.sandbox !== expected.sandbox)) throw incomplete();
    const previous = rows().find(o => o.outTradeNo === order.outTradeNo);
    if (previous && (previous.sku !== order.sku || previous.amountFen !== order.amountFen)) throw incomplete();
    const orders = previous ? rows().map(o => o === previous ? order : o) : [order, ...rows()];
    snapshot = { ...snapshot, orders };
    selected = order.outTradeNo;
  }

  return {
    get phase() { return phase; },
    get snapshot() { return snapshot; },
    rows, active, pending, restore, select, remember,
    begin() { phase = 'loading'; },
    fail() { phase = 'failed'; },
  };
}
