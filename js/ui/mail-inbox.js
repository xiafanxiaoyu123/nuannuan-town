// 全箱统计由服务器提供。筛选列表和分页游标一同切换，失败时仍显示上次成功的一页。
import { h } from '../core/util.js';
import { account } from '../core/account.js';
import { click, navigateButtonGrid } from './components/actions.js';

const pendingGift = row => row.kind === 'gift' && !row.claimedAt;
const count = value => Math.max(0, Number(value) || 0);
function mailCard(item, attachmentText, mutate) {
  const isGift = item.kind === 'gift';
  return h('article', { class: `mail-item bento-row-card${item.readAt ? '' : ' unread'}${isGift ? ' is-gift' : ''}`, 'data-mail-id': item.id },
    h('div', { class: 'mail-row-icon', 'aria-hidden': 'true' }, isGift ? '🎁' : '💌'),
    h('div', { class: 'mail-row-main' },
      h('div', { class: 'mail-meta' }, h('b', {}, isGift ? '礼包邮件' : '公告'), h('small', {}, new Date(item.createdAt).toLocaleString('zh-CN'))),
      h('div', { class: 'mail-head-row' },
        h('h3', {}, item.title),
        h('div', { class: 'mail-tags' }, h('span', { class: `mail-tag ${item.readAt ? 'is-read' : 'is-unread'}` }, item.readAt ? '已读' : '未读'),
          isGift && h('span', { class: `mail-tag ${item.claimedAt ? 'is-claimed' : 'is-pending'}` }, item.claimedAt ? '已领取' : '待领取'))),
      h('p', {}, item.body),
      isGift && h('div', { class: 'mail-attachment' }, `附件：${attachmentText(item)}`)),
    (!item.readAt || pendingGift(item)) && h('div', { class: 'mail-actions', onkeydown: navigateButtonGrid },
      !item.readAt && h('button', { class: 'btn alt sm', type: 'button', 'data-mail-action': 'read', onclick: click(e => e.currentTarget.isConnected && mutate('read', item)) }, '标为已读'),
      isGift && !item.claimedAt && h('button', { class: 'btn sm', type: 'button', 'data-mail-action': 'claim', onclick: click(e => e.currentTarget.isConnected && mutate('claim', item)) }, '领取礼包')));
}

function receiptNote(result) {
  if (result.legacy) return '两端进度相同。旧服务暂时查不到单笔记录，请按邮件状态核对。';
  if (result.superseded) return '原单已领取，之后存档有变化。请以当前进度为准，已领礼包不能重领。';
  if (!result.recorded || !result.count) return '这笔请求没有查到新入账，请按邮件状态选择是否领取。';
  return `上次领取的 ${result.count} 份礼包已同步到本机。`;
}

export function openMailInbox(ui, opts, attachmentText) {
  if (ui._mailPanel && !ui._mailPanel.veil._closed) return ui._mailPanel;
  const owner = account.profile?.id;
  if (!owner) return ui.accountPanel(opts);
  let modal, busy = false, needsRefresh = false, summary = {};
  let page = { messages: [], cursor: null, filter: 'all' };
  const active = () => !!modal && !modal.veil._closed && account.profile?.id === owner;
  const list = h('div', { class: 'mail-list' }, h('div', { class: 'mail-loading bento-row-card' }, '正在收取邮件…'));
  const counts = h('p', { class: 'mail-counts bento-stat-bar', 'aria-live': 'polite' }, '正在确认邮件状态…');
  const status = h('p', { class: 'mail-status', role: 'status', 'aria-live': 'polite' });
  const refresh = h('button', { class: 'btn alt sm', type: 'button', 'data-mail-action': 'refresh', onclick: click(() => load()) }, '刷新');
  const filter = h('button', { class: 'btn alt sm', type: 'button', 'data-mail-action': 'filter', 'aria-pressed': 'false',
    onclick: click(() => load({ filter: page.filter === 'all' ? 'unclaimed' : 'all' })) }, '只看待领');
  const claimAll = h('button', { class: 'btn sm', type: 'button', 'data-mail-action': 'claim-all', onclick: click(() => mutate('all')) }, '一键领取');
  const review = h('button', { class: 'btn sm', type: 'button', 'data-mail-action': 'check',
    onclick: click(() => review.isConnected && checkPrevious()) }, '核对上次领取');
  const more = h('button', { class: 'btn alt sm', type: 'button', 'data-mail-action': 'more', hidden: true,
    onclick: click(() => load({ append: true })) }, '加载更多');
  const setStatus = (text, warning = false) => {
    status.setAttribute('role', warning ? 'alert' : 'status');
    status.textContent = text;
  };
  const update = () => {
    const pending = count(summary.unclaimed);
    const checking = account.mailNeedsCheck;
    if (checking && claimAll.parentElement) claimAll.replaceWith(review);
    if (!checking && review.parentElement) review.replaceWith(claimAll);
    review.disabled = busy;
    counts.textContent = needsRefresh ? '领取状态待核对 · 请刷新邮件' : `全箱 ${count(summary.total)} 封 · 未读 ${count(summary.unread)} 封 · 待领取 ${pending} 份`;
    filter.setAttribute('aria-pressed', String(page.filter === 'unclaimed'));
    filter.textContent = page.filter === 'all' ? '只看待领' : '只看待领 ✓';
    refresh.disabled = filter.disabled = busy;
    claimAll.disabled = busy || checking || needsRefresh || !pending;
    claimAll.textContent = needsRefresh ? '等待刷新' : pending ? `一键领取 · ${pending} 份` : '暂无待领';
    more.hidden = !page.cursor;
    more.disabled = busy || needsRefresh;
    list.setAttribute('aria-busy', String(busy));
    for (const b of list.querySelectorAll('button')) b.disabled = busy || needsRefresh || (checking && b.dataset.mailAction === 'claim');
  };
  const render = (reset = false) => {
    const rows = page.filter === 'all' ? page.messages : page.messages.filter(pendingGift);
    const empty = page.filter === 'all' ? '暂时没有新邮件' : page.cursor ? '这页已经领完，下方可继续加载。' : needsRefresh ? '请刷新确认剩余礼包。' : '暂时没有待领取的礼包';
    const cards = rows.map(item => mailCard(item, attachmentText, mutate));
    const scroll = reset ? 0 : list.scrollTop;
    list.replaceChildren(...(cards.length ? cards : [h('div', { class: 'mail-empty bento-row-card' }, empty)]));
    list.scrollTop = scroll;
    update();
  };
  const fetchPage = async ({ append = false, filter = page.filter } = {}) => {
    const cursor = append ? page.cursor : null;
    const result = await account.mailList({ limit: 20, filter, ...(cursor ? { cursor } : {}) });
    if (!active()) return;
    const rows = append ? page.messages.concat(result.messages || []) : result.messages || [];
    const messages = [...new Map(rows.map(x => [x.id, x])).values()];
    page = { filter, messages, cursor: result.nextCursor || null };
    needsRefresh = false;
    ui.refreshMailBadge(result);
    render(!append);
  };
  const start = text => { busy = true; update(); setStatus(text); };
  const finish = target => {
    if (!active()) return;
    busy = false;
    update();
    if (document.activeElement !== document.body && document.activeElement !== modal.box) return;
    const next = target?.isConnected && !target.disabled && !target.hidden ? target : refresh;
    next.focus({ preventScroll: true });
  };
  const checkPrevious = async () => {
    if (!active() || busy || !account.mailNeedsCheck) return;
    start('正在核对上次领取，不会领取新邮件…');
    try {
      const result = await account.mailCheckClaim();
      if (!active()) return;
      if (result?.skipped) throw new Error('账号状态已变，请刷新');
      const note = receiptNote(result);
      try {
        await fetchPage();
        if (active()) setStatus(note);
      } catch {
        if (!active()) return;
        needsRefresh = true;
        setStatus(note + '请刷新查看剩余邮件。', true);
      }
    } catch (error) {
      if (active()) setStatus((error.message || '暂时无法查到原单') + '。可稍后再核对。', true);
    } finally { finish(refresh); }
  };
  const load = async (request = {}) => {
    if (!active() || busy || (request.append && !page.cursor)) return;
    const anchor = document.activeElement;
    const before = new Set(page.messages.map(m => m.id));
    start(request.append ? '正在加载更多…' : '正在刷新邮件…');
    try {
      await fetchPage(request);
      if (!active()) return;
      const label = page.filter === 'all' ? '邮件' : '待领取';
      setStatus(account.mailNeedsCheck ? '有一笔领取还没核对。核对原单不会领取其他礼包。'
        : `${label}已显示 ${page.messages.length} 封${page.cursor ? '，下方可继续加载' : ''}`);
      if (request.append) {
        const next = [...list.children].find(card => card.dataset.mailId && !before.has(card.dataset.mailId));
        next?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    } catch (error) {
      if (!active()) return;
      setStatus(`${error.message || '暂时不能加载'}。保留原列表，可再试一次。`, true);
      if (!page.messages.length) list.replaceChildren(h('div', { class: 'mail-empty bento-row-card' }, '暂时无法收取邮件，本机进度已保留。'));
    } finally { finish(anchor); }
  };
  const acknowledge = ids => {
    const claimed = new Set(ids || []);
    for (const row of page.messages) if (claimed.has(row.id)) row.readAt = row.claimedAt = Date.now();
  };
  const recover = async (action, error) => {
    const partial = count(error.claimedCount);
    if (partial) acknowledge(error.claimedMessageIds);
    needsRefresh = true;
    render();
    const note = partial ? `已确认领取 ${partial} 份礼包。` : '';
    try {
      await fetchPage();
      if (!active()) return;
      const rest = count(summary.unclaimed);
      const next = account.mailNeedsCheck ? '请核对上次领取，确认本机进度。'
        : action === 'read' ? '已刷新邮件状态。' : rest ? `全箱还有 ${rest} 份待领取。可重试。` : '全箱没有待领取的礼包。';
      setStatus(`${note}${error.message || '操作暂时未完成'}。${next}`, true);
    } catch {
      if (active()) setStatus(`${note}${error.message || '网络中断'}。请先刷新，核对剩余邮件。`, true);
    }
  };
  const mutate = async (action, item) => {
    if (!active() || busy || needsRefresh || (item && !page.messages.includes(item))) return;
    if (action !== 'read' && account.mailNeedsCheck) { update(); review.focus(); return; }
    const anchor = document.activeElement;
    const index = [...list.children].findIndex(node => node.dataset.mailId === item?.id);
    start(action === 'read' ? '正在标记已读…' : '正在领取，请稍候…');
    try {
      const result = action === 'all' ? await account.mailClaimAll() : action === 'read' ? await account.mailRead(item.id) : await account.mailClaim(item.id);
      if (!active()) return;
      if (result?.skipped) throw new Error('账号状态已变，请刷新');
      if (action === 'read') item.readAt = result.readAt || Date.now();
      else acknowledge(item ? [item.id] : result.messageIds);
      const success = action === 'read' ? '已标为已读，未领取的礼包会继续提醒。' : action === 'all'
        ? `已领取 ${count(result.count)} 份礼包并同步到云存档。` : '礼包已领取并同步到云存档。';
      render();
      try {
        if (action === 'all') await fetchPage();
        else { const current = await account.mailSummary(); if (active()) ui.refreshMailBadge(current); }
        if (active()) setStatus(success);
      } catch {
        if (!active()) return;
        needsRefresh = true;
        render();
        setStatus(success + '请刷新核对剩余邮件。', true);
      }
    } catch (error) {
      if (active()) await recover(action, error);
    } finally {
      const row = list.children[Math.min(index, list.children.length - 1)];
      finish(row?.querySelector('button') || (action === 'all' ? claimAll : anchor));
    }
  };
  const onAccount = () => { if (account.profile?.id !== owner) modal.close(true); };
  const toolbar = h('div', { class: 'mail-toolbar', onkeydown: navigateButtonGrid }, refresh, filter, claimAll);
  modal = ui.modal(h('div', { class: 'mailbox' }, counts, toolbar, status, list, h('div', { class: 'mail-more' }, more)), {
    ribbon: '邮件中心', cls: 'mail-modal', onBack: opts.onBack, backLabel: opts.backLabel,
    onClose: () => {
      globalThis.removeEventListener?.('nuannuan:account', onAccount);
      if (ui._mailPanel === modal) { ui._mailPanel = null; ui._mailPanelSummary = null; }
    }
  });
  ui._mailPanel = modal;
  ui._mailPanelSummary = value => { if (active()) { summary = value; update(); } };
  globalThis.addEventListener?.('nuannuan:account', onAccount);
  load();
  return modal;
}
