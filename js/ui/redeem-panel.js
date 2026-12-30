// 兑换码面板：登录引导 → 输入（自动大写）→ busy 锁 → 错误码转人话 → 成功回执。
// 由 menus.js 的设置入口直接调用；结构照 account-panels.showMailPanel：
// 会话归属守卫（account.profile?.id）、nuannuan:account 关闭清理、单例复用。
import { panelArt } from './components/panel-art.js';
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { account } from '../core/account.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { click } from './components/actions.js';
import { memberShopPanel } from './member-shop-panel.js';

// 还没有兑换码的玩家统一导流到会员商城（官方支付宝为主、链动小铺备用）。
const buyButton = (ui, close, opts) => h('button', { class: 'btn alt sm', type: 'button', 'data-redeem-buy': '', onclick: click((e) => { feel.cue('ui_open', { sfx: '', el: e?.currentTarget }); close(); memberShopPanel(ui, { onBack: () => redeemPanel(ui, { ...opts, focusBuy: true }), backLabel: '兑换码' }); }) }, '去会员商城购买');

// 错误码与后端 server/redeem-codes.js 的 fail(...) 一一对应；缺省回退服务器消息。
const ERROR_TEXT = {
  REDEEM_CODE_INVALID: '兑换码不存在或输入有误，请核对后重试',
  REDEEM_CODE_DISABLED: '兑换码已停用，请联系发放方',
  REDEEM_CODE_EXPIRED: '兑换码已过期，超过核销期限',
  REDEEM_CODE_EXHAUSTED: '兑换码已被领完',
  REDEEM_ALREADY_USED: '你已经使用过这个兑换码',
  REDEEM_IDEMPOTENCY_CONFLICT: '这个兑换编号已用于其他账号，请勿重复使用',
  REDEEM_IDEMPOTENCY_KEY_REQUIRED: '兑换请求缺少幂等编号，请刷新页面后重试',
  REDEEM_CODE_CORRUPTED: '这个兑换码的礼包配置无效，请联系管理员',
  SAVE_REVISION_REQUIRED: '兑换前需要有效的云存档版本，请先在账号面板完成一次云同步',
  SAVE_NOT_FOUND: '请先完成一次云存档同步，再使用含礼包物品的兑换码',
  SAVE_REVISION_CONFLICT: '存档在兑换前发生了变化，请先处理云存档冲突，稍后再试',
  REDEEM_CONTENT_TYPE_REQUIRED: '兑换请求格式不正确，请刷新页面后重试',
};
const friendlyError = (error) => ERROR_TEXT[error?.body?.code || error?.code] || error?.message || '兑换暂时未完成，请稍后重试';
const formatValidUntil = (value) => {
  const time = Number(value);
  return Number.isFinite(time) && time > 0 ? new Date(time).toLocaleString('zh-CN', { hour12: false }) : '';
};

// 回执以后端 POST /api/redeem 真实字段为准：label、days、itemsCount、membership.validUntil。
function renderReceipt(node, receipt, awaitingReview = false) {
  const days = Number(receipt?.days) || 0;
  const items = Number(receipt?.itemsCount) || 0;
  const until = formatValidUntil(receipt?.membership?.validUntil);
  const lines = [];
  if (days > 0) lines.push(h('p', {}, `会员天数 +${fmt(days)}${until ? `（有效期至 ${until}，限免期间不扣天数、到期自然顺延）` : ''}`));
  if (items > 0) {
    const state = awaitingReview ? '已核销。物品随所选进度保留，可在存档迁移中核对冲突副本' : '已写入云存档';
    lines.push(h('p', {}, `礼包物品 ${fmt(items)} 份，${state}`));
  }
  if (!lines.length) lines.push(h('p', {}, '兑换内容已发放到当前账号。'));
  node.replaceChildren(
    h('div', { class: 'mail-row-icon redeem-receipt-icon', 'aria-hidden': 'true' }, '🎉'),
    h('div', { class: 'mail-row-main' },
      h('span', { class: 'redeem-receipt-badge' }, '✦ 礼盒核销回执'),
      h('b', {}, `已兑换：${receipt?.label || '兑换码'}`),
      ...lines));
  node.hidden = false;
}

// 未登录 / 断网时的引导层：确认会话，登录后自动进入兑换面板。
function redeemSessionGate(ui, opts = {}) {
  if (ui._redeemGate && !ui._redeemGate.veil._closed) return ui._redeemGate;
  let modal, verifying = false;
  const status = h('p', { class: 'fine', 'aria-live': 'polite' }, '正在确认登录状态…');
  const login = h('button', { type: 'button', class: 'btn', hidden: true, onclick: click(() => { modal.close(true); ui.accountPanel({ onBack: () => redeemPanel(ui, opts), backLabel: '兑换码' }); }) }, '登录 / 注册账号');
  const retry = h('button', { type: 'button', class: 'btn', hidden: true, onclick: click(() => verify()) }, '重新连接');
  const verify = async () => {
    if (verifying || modal.veil._closed) return;
    verifying = true;
    login.hidden = retry.hidden = true;
    status.textContent = '正在确认登录状态…';
    try {
      const user = await account.ensureSession();
      if (modal.veil._closed) return;
      if (user) {
        modal.close(true);
        ui._redeemPanel = openRedeemPanel(ui, opts);
        return;
      }
      status.textContent = '兑换码需要登录后使用；当前未登录，本机进度仍会保留。';
      login.hidden = false; login.focus({ preventScroll: true });
    } catch (error) {
      if (modal.veil._closed) return;
      status.textContent = `暂时无法连接账号服务，本机进度已保留。${error.message || '请检查网络后重试。'}`;
      retry.hidden = false; retry.focus({ preventScroll: true });
    } finally { verifying = false; }
  };
  modal = ui.modal(h('div', { class: 'account account-login' },
    panelArt('ticket', 'panel-hero'), h('h2', {}, '兑换码'),
    status, login, retry,
    h('p', { class: 'fine' }, '登录后即可输入兑换码，会员天数与礼包物品只发放到登录账号。'),
    h('p', { class: 'fine' }, '还没有兑换码？', buyButton(ui, () => modal.close(true), opts))), {
    ribbon: '礼包兑换',
    onBack: opts.onBack, backLabel: opts.backLabel,
    onClose: () => { if (ui._redeemGate === modal) ui._redeemGate = null; }
  });
  ui._redeemGate = modal;
  verify();
  return modal;
}

function openRedeemPanel(ui, opts = {}) {
  const owner = account.profile?.id;
  if (!owner) return ui.accountPanel({ onBack: () => redeemPanel(ui, opts), backLabel: '兑换码' });
  let modal, busy = false;
  const status = h('p', { class: 'mail-status', role: 'status', 'aria-live': 'polite' });
  const receipt = h('div', { class: 'mail-item bento-row-card redeem-receipt', hidden: true });
  const input = h('input', {
    class: 'account-input redeem-code-input', type: 'text', maxlength: '32', autocomplete: 'off', spellcheck: 'false',
    placeholder: '例如：AB2C-3DEF-4GH2', 'aria-label': '兑换码',
    oninput: (e) => { e.target.value = e.target.value.toUpperCase(); },
  });
  const setStatus = (text, warning = false) => { status.textContent = text; status.setAttribute('role', warning ? 'alert' : 'status'); };
  const updateButtons = () => {
    if (!modal) return;
    input.disabled = submitBtn.disabled = busy;
    input.setAttribute('aria-busy', String(busy));
  };
  const submit = async () => {
    if (!active() || busy) return;
    const code = input.value.trim();
    if (!code) { setStatus('请输入兑换码。', true); input.focus(); return; }
    busy = true; updateButtons(); receipt.hidden = true; setStatus('正在核销兑换码，请稍候…');
    try {
      const result = await account.redeemCode(code);
      if (!active()) return;
      input.value = '';
      renderReceipt(receipt, result);
      feel.cue('collect_pop', { sfx: 'pop', el: receipt });
      setStatus('兑换成功！内容已发放到当前账号。');
    } catch (error) {
      if (!active()) return;
      if (error.claimed) {
        input.value = '';
        renderReceipt(receipt, error.claimed, true);
        setStatus('兑换成功，无需重提。请在账号页核对云存档。');
        return;
      }
      setStatus(friendlyError(error), true);
      requestAnimationFrame(() => { if (active() && !ui._accountConflict && !input.disabled) input.focus({ preventScroll: true }); });
    } finally { if (active()) { busy = false; updateButtons(); } }
  };
  const submitBtn = h('button', { class: 'btn', type: 'button', 'data-redeem-action': 'submit', onclick: click(() => submit()) }, '🎁 立即兑换');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } else if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); audio.sfx('tab'); input.value = ''; } });
  const active = () => !!modal && !modal.veil._closed && account.profile?.id === owner;
  const onAccount = () => { if (account.profile?.id !== owner) modal.close(true); };
  modal = ui.modal(h('div', { class: 'mailbox redeem-body' },
    panelArt('ticket', 'panel-hero'), h('h2', {}, '兑换码'),
    h('div', { class: 'bento-row-card redeem-gift-hero' },
      h('div', { class: 'mail-row-icon redeem-gift-icon', 'aria-hidden': 'true' }, '🎀'),
      h('div', { class: 'mail-row-main' },
        h('div', { class: 'mail-head-row' },
          h('b', {}, '小镇心意礼盒核销台'),
          h('span', { class: 'redeem-gift-tag' }, '即时到账')),
        h('p', { class: 'fine' }, '输入运营发放的兑换码，会员天数自动叠加到当前账号（限免期间不会扣除付费/兑换会员天数，到期时间自然顺延）。每个兑换码每个账号限用一次。'))),
    h('p', { class: 'fine' }, '还没有兑换码？', buyButton(ui, () => modal.close(true), opts)),
    h('div', { class: 'mail-toolbar redeem-input-bar', style: { justifyContent: 'flex-start', alignItems: 'stretch' } },
      h('div', { style: { flex: '1 1 14rem' } }, input), submitBtn),
    status, receipt,
    h('p', { class: 'fine' }, '兑换成功后权益立即生效；含礼包物品的兑换码会同步写入云存档。')), {
    ribbon: '礼包兑换', cls: 'mail-modal redeem-modal',
    onBack: opts.onBack, backLabel: opts.backLabel,
    onClose: () => {
      globalThis.removeEventListener?.('nuannuan:account', onAccount);
      if (ui._redeemPanel === modal) ui._redeemPanel = null;
    }
  });
  ui._redeemPanel = modal;
  globalThis.addEventListener?.('nuannuan:account', onAccount);
  requestAnimationFrame(() => {
    // 首帧可能晚于玩家的操作或云档确认。只接手面板自身的初始焦点。
    if (!active() || document.activeElement !== modal.box) return;
    const target = opts.focusBuy ? modal.box.querySelector('[data-redeem-buy]') : input;
    if (target && !target.disabled) target.focus({ preventScroll: true });
  });
  return modal;
}

export function redeemPanel(ui, opts = {}) {
  if (!opts.onBack && ui?._pendingModalBack) {
    opts = { ...ui._pendingModalBack, ...opts };
    ui._pendingModalBack = null;
  }
  // 本地自由试玩没有账号体系：不发起任何请求，只提示。
  if (LOCAL_PLAY) {
    return ui.modal(h('div', { class: 'account account-login' },
      panelArt('ticket', 'panel-hero'), h('h2', {}, '兑换码'),
      h('p', {}, '本地自由试玩不使用账号与会员权益，因此没有可用的兑换码。'),
      h('p', { class: 'fine' }, '想使用兑换码，请用正式账号登录后，再从 设置 → 兑换码 打开。')), { ribbon: '礼包兑换', onBack: opts.onBack, backLabel: opts.backLabel });
  }
  if (ui._redeemPanel && !ui._redeemPanel.veil._closed) return ui._redeemPanel;
  return redeemSessionGate(ui, opts);
}
