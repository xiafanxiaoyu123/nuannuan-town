// 公开源码不预设支付服务或外部购买渠道。
// 面板生命周期照 redeem-panel：单例 + 账号归属守卫 + 关闭清理；轮询用可取消递归 setTimeout。
import { h } from '../core/util.js';
import { account } from '../core/account.js';
import { audio } from '../core/audio.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { click } from './components/actions.js';
import { memberOrders, TERMINAL, statusOf, expired } from './member-orders.js';
import { memberNote } from './member-note.js';

// 接入自托管服务前应填写对应的 HTTPS 服务说明页。
const TERMS_URL = '';
// 后端 plans 不可用时的静态兜底（与 server/billing.js 默认值一致）。
const FALLBACK_PLANS = [
  { sku: 'portal_member_30d', name: '月卡', days: 30, amountFen: 300 },
  { sku: 'portal_member_365d', name: '年卡', days: 365, amountFen: 3000 },
];
const STATUS_LABELS = { PENDING: '等待支付', PAID: '支付成功', CLOSED: '已关闭', CREATE_FAILED: '下单失败', REFUNDED: '已退款', REFUND_REVIEW: '退款待核对', CANCELLED: '已取消', EXPIRED: '已失效' };
const ORDER_ERRORS = {
  PUBLIC_FREE_ACCESS: '当前统一限免，无需购买。',
  PAYMENT_NOT_CONFIGURED: '此服务未配置支付。',
  PAYMENT_TEST_ACCOUNT_REQUIRED: '当前为小额验证阶段，你的账号不在测试名单内。',
  PAYMENT_TERMS_REQUIRED: '请先勾选同意会员服务说明。',
  PAYMENT_SKU_INVALID: '套餐暂不可用，请刷新后重试。',
  PAYMENT_ENVIRONMENT_CHANGED: '支付环境已变更，请刷新后重新下单。',
};

const amount = (fen) => { const n = Number(fen); return Number.isSafeInteger(n) && n > 0 ? `¥${(n / 100).toFixed(2)}` : '¥—'; };
// 服务端未配置价格时展示标准价兜底（此时下单开关必然关闭），避免出现 ¥— 像故障。
const priceText = (plan, fallback) => Number(plan?.amountFen) > 0 ? amount(plan.amountFen) : fallback;
const dateText = (value) => { const t = Number(value); return t > 0 ? new Date(t).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—'; };
const friendly = (error) => ORDER_ERRORS[error?.body?.code || error?.code] || error?.message || '操作暂时未完成，请稍后重试。';

// 只允许打开支付宝官方网关（生产/沙箱），服务端返回的其他地址一律不跳转。
function safePaymentUrl(order, status) {
  if (!status || !order) return null;
  const provider = order.provider || status.provider;
  if (provider !== 'alipay_page' || (status.provider && provider !== status.provider)) return null;
  if (typeof order.sandbox === 'boolean' && typeof status.sandbox === 'boolean' && order.sandbox !== status.sandbox) return null;
  try {
    const url = new URL(order.paymentUrl);
    const sandbox = typeof order.sandbox === 'boolean' ? order.sandbox : status.sandbox === true;
    const host = sandbox ? 'openapi-sandbox.dl.alipaydev.com' : 'openapi.alipay.com';
    if (url.protocol === 'https:' && url.hostname === host && !url.port && !url.username && !url.password && url.pathname === '/gateway.do') return url.href;
  } catch { /* 不信任的链接直接丢弃。 */ }
  return null;
}

export function memberShopPanel(ui, opts = {}) {
  if (!opts.onBack && ui._pendingModalBack) { opts = { ...opts, ...ui._pendingModalBack }; ui._pendingModalBack = null; }
  if (LOCAL_PLAY) {
    return ui.modal(h('div', { class: 'account bento-row-card' },
      h('h2', {}, '会员商城'),
      h('p', { class: 'bento-stat-bar' }, '本地自由试玩不使用账号与会员权益，因此不能购买会员。'),
      h('p', { class: 'fine' }, '账号权益与兑换码请登录自托管服务后查看。')), { ribbon: '会员商城', onBack: opts.onBack, backLabel: opts.backLabel });
  }
  if (ui._memberShopPanel && !ui._memberShopPanel.veil._closed) return ui._memberShopPanel;

  const owner = account.profile?.id || '';
  const orders = memberOrders(owner);
  let modal, status = null, busy = false, queryBusy = false;
  let selectedKind = 'month', pollTimer = null, pollUntil = 0;
  const current = () => !!modal && !modal.veil._closed && (account.profile?.id || '') === owner;
  const statusLine = h('p', { class: 'mail-status bento-stat-bar', role: 'status', 'aria-live': 'polite' });
  const memberLine = h('p', { class: 'fine member-shop-summary-line bento-stat-bar' });
  const selectedNote = h('p', { class: 'fine member-shop-selected-line bento-stat-bar' });
  const officialHint = h('p', { class: 'fine' });
  const privilegeCapsule = h('span', { class: 'member-shop-capsule bento-tile' }, '✦ 星使黑金特权');
  const picker = h('select', { 'aria-label': '选择最近订单', onchange: () => selectRecord(picker.value) });
  const records = h('label', { class: 'member-shop-records', hidden: true }, '最近订单 · 选一笔核对', picker);
  const retry = h('button', { class: 'btn alt sm member-shop-refresh', type: 'button', hidden: true,
    onclick: click(() => refreshShop()) }, '重新读取会员与订单');
  const orderBox = h('div', { class: 'member-shop-order bento-row-card', hidden: true });
  const terms = h('input', { type: 'checkbox', 'aria-label': '同意会员服务说明' });
  const payBtn = h('button', { class: 'btn bento-tile', type: 'button', 'data-member-create': '', onclick: click(() => checkout()) });
  const planCards = { month: planCard('month'), year: planCard('year') };

  function setStatus(text, warning = false) {
    statusLine.textContent = text;
    statusLine.setAttribute('role', warning ? 'alert' : 'status');
    statusLine.dataset.kind = warning ? 'error' : '';
  }

  function planCard(kind) {
    const isYear = kind === 'year';
    const price = h('span', { class: 'member-shop-price' });
    const badge = h('span', { class: 'member-shop-plan-badge bento-tile' }, isYear ? '👑 年度典藏 · 省 ¥6' : '✦ 月度尊享 · 灵活');
    const pill = h('span', { class: 'member-shop-plan-pill bento-tile' }, isYear ? '365 天特权' : '30 天特权');
    const perks = h('div', { class: 'member-shop-perks' },
      h('span', { class: 'member-shop-perk' }, '☁️ 多端云存档'),
      h('span', { class: 'member-shop-perk' }, '🌐 远程联机房主'),
      h('span', { class: 'member-shop-perk' }, isYear ? '🛡️ 限免顺延保值' : '⚡ 自动更新服务'));
    const el = h('button', {
      class: `member-shop-plan member-shop-plan--${kind} bento-row-card bento-tile`, type: 'button', 'data-plan': kind,
      onclick: click(() => {
        if (el.disabled || selectedKind === kind) return;
        selectedKind = kind;
        terms.checked = false;
        const pending = orders.pending(selectedPlan()?.sku);
        if (pending) selectRecord(pending.outTradeNo);
        else update();
      }),
    },
      h('div', { class: 'member-shop-plan-top' }, badge, pill),
      h('div', { class: 'member-shop-plan-main' }, h('b', {}, isYear ? '年卡' : '月卡'), price),
      perks);
    return { el, price };
  }

  function plans() {
    const list = Array.isArray(status?.plans) ? status.plans : [status?.plan];
    const priced = plan => plan?.sku && Number.isSafeInteger(plan.amountFen) && plan.amountFen > 0;
    // 旧环境有时只配置了月卡。展示用的默认价格不得用于创建未开通的套餐。
    if (!priced(list[0]) && !status?.checkoutEnabled) return FALLBACK_PLANS;
    return [priced(list[0]) ? list[0] : null, priced(list[1]) ? list[1] : null];
  }
  function selectedPlan() {
    const list = plans();
    return (selectedKind === 'year' ? list[1] : list[0]) || list[0];
  }
  function paymentEnabled() {
    return !!TERMS_URL && !!status && status.checkoutEnabled === true && status.checkoutPaused !== true && !!selectedPlan();
  }
  function pendingBlocks() {
    return !!orders.pending(selectedPlan()?.sku);
  }
  function memberText() {
    const freeRule = '限免期间不会扣除付费会员天数，到期时间自然顺延';
    if (!account.profile) return `登录后可查看会员有效期与订单；${freeRule}。`;
    if (orders.phase === 'loading') return '正在核对当前账号的会员与最近订单…';
    if (orders.phase === 'failed') return '会员和订单暂未确认，请重新读取。如已付款，请勿重复支付。';
    const membership = orders.snapshot;
    const entries = Array.isArray(membership?.entitlements?.entitlements) ? membership.entitlements.entitlements
      : Array.isArray(membership?.entitlements) ? membership.entitlements : [];
    const member = entries.find((entry) => entry.feature === 'portal_member');
    const until = membership?.membership?.validUntil ?? member?.validUntil ?? null;
    if (member || until) {
      return until ? `当前会员有效期至 ${dateText(until)}（${freeRule}）。` : '当前账号已拥有长期会员权益。';
    }
    if (membership?.membership?.status === 'free-public' || status?.freeEntitlements === true) {
      return `当前享有限免权益。云同步、更新和远程做客可用性取决于服务配置。`;
    }
    return `当前账号暂无付费会员。`;
  }

  function update() {
    const list = plans(), month = list[0], year = list[1];
    planCards.month.price.textContent = month ? `${priceText(month, '¥3.00')} / ${Number(month.days) || 30} 天` : '暂未开放';
    planCards.year.price.textContent = year ? `${priceText(year, '¥30.00')} / ${Number(year.days) || 365} 天` : '暂未开放';
    planCards.month.el.disabled = !month || busy;
    planCards.year.el.disabled = !year || busy;
    planCards.month.el.setAttribute('aria-pressed', String(!!month && selectedKind === 'month'));
    planCards.year.el.setAttribute('aria-pressed', String(!!year && selectedKind === 'year'));
    if (selectedKind === 'year' && !year) { selectedKind = 'month'; if (document.activeElement === planCards.year.el) planCards.month.el.focus({ preventScroll: true }); }
    const chosen = selectedPlan();
    selectedNote.textContent = chosen
      ? `已选：${chosen.name || (selectedKind === 'year' ? '年卡' : '月卡')} ${priceText(chosen, selectedKind === 'year' ? '¥30.00' : '¥3.00')} / ${Number(chosen.days) || 30} 天`
      : '暂无可购买套餐。';
    memberLine.textContent = (owner ? '当前账号「' + account.profile.username + '」。' : '') + memberText();
    const membership = orders.phase === 'ready' ? orders.snapshot : null;
    const grants = membership?.entitlements?.entitlements || membership?.entitlements;
    const hasMember = !!(membership?.membership?.validUntil || (Array.isArray(grants) && grants.some(e => e.feature === 'portal_member')));
    privilegeCapsule.textContent = hasMember
      ? '👑 星使会员权益生效中'
      : (membership?.membership?.status === 'free-public' || status?.freeEntitlements === true)
        ? '✨ 全镇限免畅享中'
        : '✦ 云同步 · 远程联机';
    const ready = !owner || orders.phase === 'ready';
    const activeOrder = orders.active();
    retry.hidden = !!status && orders.phase !== 'failed';
    retry.disabled = busy || queryBusy || orders.phase === 'loading';
    terms.disabled = !ready || !paymentEnabled() || busy || pendingBlocks();
    payBtn.disabled = terms.disabled || queryBusy || (!!owner && !terms.checked);
    if (document.activeElement === payBtn && payBtn.disabled && !activeOrder) {
      (terms.disabled ? planCards[selectedKind]?.el : terms)?.focus?.({ preventScroll: true });
    }
    if (!status || !ready) {
      terms.checked = false;
      const failed = orders.phase === 'failed' || (!status && !retry.disabled);
      officialHint.textContent = failed ? '尚未核对订单，暂不创建新订单。' : '正在读取购买状态…';
      payBtn.textContent = failed ? '请先刷新状态' : '正在读取状态';
    }
    else if (!paymentEnabled()) {
      officialHint.textContent = '此服务未开放购买，已有兑换码可在下方兑换。';
      payBtn.textContent = '本服务未开放购买';
    }
    else if (!account.profile) { officialHint.textContent = '登录后可以查看本服务支持的套餐。'; payBtn.textContent = '登录后购买'; }
    else if (pendingBlocks()) { officialHint.textContent = '这个套餐已有待支付订单。若已扣款，请在最近订单中核对，勿重复支付。'; payBtn.textContent = '已有待支付订单'; }
    else {
      officialHint.textContent = status.sandbox
        ? '沙箱验证：不会产生真实扣款，也不发放正式权益。'
        : '核对账号和金额，勾选下方服务说明后可创建订单，再前往收银台。';
      payBtn.textContent = busy ? '正在创建订单…' : `使用支付宝支付 ${priceText(chosen, selectedKind === 'year' ? '¥30.00' : '¥3.00')}`;
    }
  }

  function selectRecord(number) {
    if (!current() || busy) return;
    orders.select(number);
    pollUntil = Date.now() + 3 * 60 * 1000;
    setStatus('');
    update(); renderOrder(); schedulePoll();
  }

  function renderRecords() {
    records.hidden = !orders.rows().length;
    picker.disabled = busy || orders.phase !== 'ready';
    const options = orders.rows().map(order => {
      const plan = plans().find(p => p?.sku === order.sku);
      const label = expired(order) ? '链接到期' : STATUS_LABELS[statusOf(order)] || '待核对';
      const text = [plan?.name || order.description, amount(order.amountFen), label, '尾号 ' + order.outTradeNo.slice(-6)].join(' · ');
      return h('option', { value: order.outTradeNo }, text);
    });
    const same = options.length === picker.options.length && options.every((o, i) =>
      picker.options[i].value === o.value && picker.options[i].textContent === o.textContent);
    if (!same) picker.replaceChildren(...options);
    picker.value = orders.active()?.outTradeNo || '';
  }

  function renderOrder() {
    renderRecords();
    const activeOrder = orders.active();
    const hadOrderFocus = orderBox.contains?.(document.activeElement);
    orderBox.replaceChildren();
    orderBox.hidden = !activeOrder;
    if (!activeOrder) return;
    const order = activeOrder;
    orderBox.append(h('b', {}, STATUS_LABELS[statusOf(order)] || '订单状态确认中'));
    orderBox.append(h('p', { class: 'fine' }, `订单号：${order.outTradeNo}`));
    orderBox.append(h('p', { class: 'fine' }, `${order.description || '门户会员'} · ${amount(order.amountFen)}${order.sandbox ? '（沙箱测试）' : ''}`));
    if (statusOf(order) === 'PAID') {
      orderBox.append(h('p', { class: 'fine' }, order.sandbox ? '沙箱订单已确认，没有真实扣款。' : '已收到付款回执，权益以最新会员记录为准。'));
    } else if (statusOf(order) === 'REFUND_REVIEW') {
      orderBox.append(h('p', { class: 'fine' }, '退款待核对，请保留订单号，权益以账号记录为准。'));
    } else if (expired(order)) {
      orderBox.append(h('p', { class: 'fine' }, '付款链接已失效。如曾付款请先核对原订单，确认未付款后再重新下单。'));
    } else if (TERMINAL.has(statusOf(order))) {
      orderBox.append(h('p', { class: 'fine' }, '此订单已结束；如已扣款请保留订单号核对。'));
    } else if (paymentEnabled() && orders.phase === 'ready' && !busy) {
      const href = safePaymentUrl(order, status);
      if (href) orderBox.append(h('a', { class: 'btn bento-tile', href, target: '_blank', rel: 'noopener', style: { 'text-decoration': 'none', 'text-align': 'center' } }, '前往支付宝付款'));
      else orderBox.append(h('p', { class: 'fine' }, '收银台链接暂不可用，请稍后刷新订单。'));
      orderBox.append(h('p', { class: 'fine' }, `请在 ${dateText(order.expiresAt)} 前完成付款。`));
    }
    const refresh = h('button', { class: 'btn alt sm bento-tile', type: 'button', 'data-member-check': '',
      onclick: click(() => queryOrder(order.outTradeNo)) }, queryBusy ? '正在核对…' : '核对这笔订单');
    refresh.disabled = queryBusy || busy || !owner || orders.phase !== 'ready';
    orderBox.append(refresh);
    if (hadOrderFocus || (document.activeElement === payBtn && payBtn.disabled)) {
      (refresh.disabled ? picker : refresh).focus?.({ preventScroll: true });
    }
  }

  function schedulePoll() {
    clearTimeout(pollTimer); pollTimer = null;
    const activeOrder = orders.active();
    if (!current() || orders.phase !== 'ready' || !activeOrder || busy || queryBusy) return;
    if (TERMINAL.has(statusOf(activeOrder)) || expired(activeOrder) || Date.now() >= pollUntil) return;
    pollTimer = setTimeout(() => {
      if (document.hidden) { schedulePoll(); return; }
      queryOrder(activeOrder.outTradeNo).catch(() => {});
    }, 5000);
  }

  function resumeCheck() {
    const order = orders.active();
    if (document.hidden || !order || statusOf(order) !== 'PENDING') return;
    void queryOrder(order.outTradeNo);
  }

  async function showReceipt(order, message) {
    if (statusOf(order) === 'PAID') {
      pollUntil = 0;
      clearTimeout(pollTimer);
      setStatus(order.sandbox ? '沙箱订单已确认，没有真实扣款。' : '已收到付款回执，正在刷新权益。');
      try { await account.refreshMemberEntitlements(); } catch { /* 继续单独查询服务端权益记录。 */ }
      if (!current()) return;
      await loadMembership();
      if (current() && orders.phase === 'ready' && orders.active()?.outTradeNo === order.outTradeNo) {
        setStatus(order.sandbox ? '沙箱订单已确认，没有真实扣款。' : '付款已确认，会员记录已刷新。');
      }
      return;
    }
    if (statusOf(order) === 'REFUND_REVIEW') return setStatus('退款待核对，请保留订单号。', true);
    if (TERMINAL.has(statusOf(order)) || expired(order)) return setStatus('订单已结束或链接已失效。已付款时请核对原订单。');
    setStatus(message || '暂未确认付款。若已扣款，请稍候核对原订单。');
  }

  async function queryOrder(orderNo) {
    const original = orders.active();
    if (!current() || queryBusy || busy || orders.phase !== 'ready' || original?.outTradeNo !== orderNo) return;
    queryBusy = true;
    update(); renderOrder();
    try {
      const result = await account.billingOrder(orderNo);
      if (!current() || orders.active() !== original) return;
      orders.remember(result?.order, original);
      await showReceipt(result.order, typeof result.queryMessage === 'string' ? result.queryMessage : '');
    } catch (error) {
      if (current() && orders.active() === original) setStatus('未能核对付款。' + friendly(error), true);
    } finally {
      queryBusy = false;
      if (current()) { update(); renderOrder(); schedulePoll(); }
    }
  }

  function requestIdFor(sku) {
    const key = `nuannuan.member-shop.request.v1:${account.profile?.id || 'guest'}:${sku}`;
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { /* 存储不可用时退化为新键。 */ }
    if (saved && typeof saved.id === 'string' && Date.now() - Number(saved.createdAt) < 10 * 60 * 1000) return saved.id;
    const id = `member-${Date.now()}-${globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2, 12)}`;
    try { sessionStorage.setItem(key, JSON.stringify({ id, createdAt: Date.now() })); } catch { /* 忽略存储失败。 */ }
    return id;
  }

  async function checkout() {
    if (!current() || busy || queryBusy) return;
    if (!account.profile) { modal.close(true); ui.accountPanel({ onBack: () => memberShopPanel(ui, { ...opts, focusPay: true }), backLabel: '会员商城' }); return; }
    const chosen = selectedPlan();
    if (!chosen?.sku || !paymentEnabled() || orders.phase !== 'ready' || pendingBlocks()) return;
    if (!terms.checked) { setStatus('请先勾选同意会员服务说明。', true); return; }
    busy = true; update(); renderOrder();
    try {
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      const result = await account.billingCheckout({
        clientRequestId: requestIdFor(chosen.sku), sku: chosen.sku,
        channel: mobile ? 'wap' : 'page', acceptedTerms: true,
      });
      if (!current()) return;
      orders.remember(result?.order, chosen);
      terms.checked = false;
      pollUntil = Date.now() + 3 * 60 * 1000;
      const hint = result.idempotent ? '找回了已有订单。如已付款，只需核对原订单。' : '已创建订单。确认套餐、金额和账号后再前往收银台。';
      await showReceipt(result.order, hint);
    } catch (error) {
      if (!current()) return;
      orders.fail();
      terms.checked = false;
      setStatus(friendly(error) + ' 请先刷新最近订单，避免重复付款。', true);
    } finally {
      busy = false;
      if (current()) { update(); renderOrder(); schedulePoll(); }
    }
  }

  async function loadMembership() {
    if (!owner || !current()) return;
    orders.begin();
    update(); renderOrder();
    try {
      const snapshot = await account.billingMembership();
      if (!current()) return;
      orders.restore(snapshot, selectedPlan()?.sku);
      pollUntil = Date.now() + 3 * 60 * 1000;
    } catch (error) {
      if (!current()) return;
      orders.fail();
      setStatus('会员与订单暂未确认，请刷新后再核对原订单。', true);
    }
    update(); renderOrder(); schedulePoll();
  }

  async function refreshShop() {
    if (!current() || busy || queryBusy) return;
    retry.disabled = true;
    terms.checked = false;
    setStatus('正在读取会员商城状态…');
    try { status = await account.billingStatus(); }
    catch { status = null; }
    if (!current()) return;
    if (!status) setStatus('暂时无法读取支付状态，请检查网络后重试。', true);
    else setStatus(status.checkoutPaused && status.message ? status.message : '');
    if (owner) await loadMembership();
    else update();
  }

  const body = h('div', { class: 'mailbox member-shop' },
    h('h2', { class: 'member-shop-title bento-stat-bar' }, h('span', {}, '会员商城'), privilegeCapsule),
    TERMS_URL && memberNote({ folded: true }),
    statusLine,
    memberLine, retry,
    TERMS_URL && h('div', { class: 'member-shop-plans', onkeydown: (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const btns = [planCards.month.el, planCards.year.el].filter((b) => !b.disabled); const idx = btns.indexOf(e.target?.closest?.('button')); if (idx < 0 || btns.length < 2) return; e.preventDefault(); const next = btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]; next?.focus({ preventScroll: true }); next?.click(); } }, planCards.month.el, planCards.year.el),
    TERMS_URL && selectedNote,
    h('div', { class: 'member-shop-official bento-row-card' },
      h('div', { class: 'member-shop-tile-head' },
        h('b', {}, '最近订单'),
        h('span', { class: 'member-shop-tile-tag bento-tile' }, '按单查询')),
      TERMS_URL ? officialHint : h('p', { class: 'fine' }, '本服务未开放购买。已有兑换码可在下方兑换。'),
      TERMS_URL && h('div', { class: 'member-shop-terms-row' },
        h('label', { class: 'member-shop-terms' }, terms,
          h('span', {}, '我已阅读并同意会员服务说明，并确认购买账号、套餐与金额。')),
        h('a', { class: 'btn alt sm member-shop-terms-link', href: TERMS_URL, target: '_blank', rel: 'noopener' }, '查看会员服务说明')),
      TERMS_URL && payBtn,
      records, orderBox),
    h('div', { class: 'member-shop-backup bento-row-card' },
      h('div', { class: 'row' }, h('button', { class: 'btn alt sm bento-tile', type: 'button', 'data-member-shop-redeem': '', onclick: click(() => { modal.close(true); ui.redeemPanel?.({ onBack: () => memberShopPanel(ui, { ...opts, focusRedeem: true }), backLabel: '会员商城' }); }) }, '去兑换码面板兑换'))));

  const onAccount = () => { if ((account.profile?.id || '') !== owner) modal.close(true); };
  modal = ui.modal(body, {
    ribbon: '会员商城', cls: 'mail-modal member-shop-modal',
    onBack: opts.onBack, backLabel: opts.backLabel,
    onClose: () => {
      clearTimeout(pollTimer); pollTimer = null; pollUntil = 0;
      globalThis.removeEventListener?.('nuannuan:account', onAccount);
      document.removeEventListener('visibilitychange', resumeCheck);
      globalThis.removeEventListener?.('focus', resumeCheck);
      if (ui._memberShopPanel === modal) ui._memberShopPanel = null;
    },
  });
  ui._memberShopPanel = modal; if (opts.focusRedeem || (opts.focusPay && !TERMS_URL)) body.querySelector('[data-member-shop-redeem]')?.focus?.({ preventScroll: true }); else if (opts.focusPay) (terms.disabled ? payBtn : terms)?.focus?.({ preventScroll: true });
  globalThis.addEventListener?.('nuannuan:account', onAccount);
  terms.addEventListener('change', () => update());
  document.addEventListener('visibilitychange', resumeCheck);
  globalThis.addEventListener?.('focus', resumeCheck);
  update(); renderOrder();
  void refreshShop();

  return modal;
}
