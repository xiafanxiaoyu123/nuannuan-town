// 名录、请求与私聊共享同一组会话。切换面板不会把草稿递给另一位收件人。
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { account } from '../core/account.js';
import { SHOP_ROOM_SHOPS } from '../shared/shop-room-protocol.js';
import { joinShopRoomByCode } from '../live/shop-net-panel.js';
import { requireRemoteHost } from './member-notice.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';
import { friendAction, friendList, guestFriends, requestsTab } from './chat/friends-cards.js';
import { chatComposer, deferTyping } from './chat/composer.js';
import { invitableRoom } from './chat/room.js';
import { conversations, pickDish } from './chat/dishes.js';
import { readPrivateChat, recordSentMessage } from './chat/session.js';
import { QUICK_PHRASES, MOMO_STICKERS, friendRoster, messageLog, repaintChat } from './chat/messages.js';
export { QUICK_PHRASES, MOMO_STICKERS, renderChatMessageNode, formatChatTime } from './chat/messages.js';

const invitations = new WeakSet();

function validRoom(room) {
  if (room?.lan || !/^\d{6}$/.test(String(room?.code || ''))) return false;
  return room.kind === 'visit' || room.kind === 'dye' || (room.kind === 'shop' && SHOP_ROOM_SHOPS.includes(room.shop));
}

function roomKey(room) {
  return room ? JSON.stringify([room.kind, room.code, room.shop]) : '';
}

function warn(ui, error) {
  ui.toast(error, { kind: 'warn' });
  return { ok: false, error };
}

function canLeave(game) {
  return !game.busy && !game.town?.decor?.active && !game.town?.photoOn &&
    (!game.visitSession || game.visitSession.mode === 'idle') && !account.activeRoom;
}

export async function joinFriendRoom(ui, game, room, modalToClose = null) {
  if (!validRoom(room)) return warn(ui, '房间码已失效或不支持该活动。');
  if (!canLeave(game)) return warn(ui, '请先结束当前活动或房间，再加入好友。');
  const { kind, code, shop } = room;
  if (kind === 'visit' && !game.visitSession) return warn(ui, '做客模块还在准备。');
  if (kind === 'dye' && !ui.dyePanel) return warn(ui, '染坊还在准备。');
  modalToClose?.close?.(true);
  ui.closeInGameChat?.();
  if (kind === 'visit') return game.visitSession.startJoining(String(code));
  if (kind === 'shop') return joinShopRoomByCode(ui, game, shop, String(code));
  ui.dyePanel({ joinCode: String(code) });
  return { ok: true };
}

async function prepareVisit(ui, game, current) {
  if (!canLeave(game) || !game.visitSession) return warn(ui, '请先结束当前活动，再开门迎客。');
  if (!await requireRemoteHost(ui) || !current() || !canLeave(game)) return { ok: false };
  ui._friendsModal?.close(true);
  ui.closeInGameChat?.();
  if (game.town.zone !== 'home') game.town.setZone('home');
  return game.visitSession.startHosting();
}

export async function sendRoomInviteToFriend(ui, game, friend, current = () => true) {
  const book = conversations(ui), me = account.profile?.id;
  if (!me || !friend?.userId || invitations.has(book) || !current()) return { ok: false };
  const active = account.activeRoom, key = roomKey(active);
  if (active && (!validRoom(active) || !invitableRoom(game, active))) return warn(ui, '当前房间已经有人或不支持邀请。');
  if (!active && !canLeave(game)) return warn(ui, '先结束当前活动，再邀请好友串门。');
  const valid = () => book === conversations(ui) && current() && key === roomKey(account.activeRoom) &&
    (!active || !!invitableRoom(game));
  invitations.add(book);
  try {
    const accepted = await ui.confirm(`邀请「${friend.username}」？`,
      active ? `私聊会发出「${active.label || '联机房间'}」的房间码 ${active.code}。` :
        '将回后院开门，所有好友能看到房号。只向这位好友发私聊邀请，限接待一位。',
      active ? '发送邀请' : '开门并邀请', { focusCancel: true });
    if (!accepted || !valid()) return { ok: false };
    if (!active) {
      const result = await prepareVisit(ui, game, valid);
      if (!result?.ok || book !== conversations(ui)) return { ok: false };
      if (account.activeRoom?.kind !== 'visit' || game.visitSession.mode !== 'hosting') return warn(ui, '迎客状态已变，请重新确认。');
    }
    const room = invitableRoom(game);
    if (!validRoom(room)) return warn(ui, '还没有拿到房间码，请稍后再试。');
    const meta = { kind: room.kind, code: room.code, shop: room.shop || '', mode: room.mode || '', label: room.label || '联机房间' };
    const result = await account.friendSendMessage({ friendId: friend.userId, kind: 'invite',
      text: `邀请你加入「${meta.label}」（房间码 ${meta.code}）`, meta });
    if (book !== conversations(ui)) return { ok: false };
    if (!result?.ok || !recordSentMessage(book.privateChat(friend.userId), me, result.message)) return warn(ui, '邀请未确认，请先查看私聊。');
    audio.sfx('quest');
    ui.toast('已邀请「' + friend.username + '」加入 ' + meta.code + '。');
    return result;
  } catch (err) {
    if (book === conversations(ui)) warn(ui, err.message || '邀请发送失败。');
    return { ok: false };
  } finally {
    invitations.delete(book);
  }
}

export function privateStage(options) {
  const { ui, book, friend, current, refresh, escape, drawer, close, join, preferred, retry } = options;
  const chat = book.privateChat(friend.userId);
  const me = account.profile.id;
  const ready = () => book === conversations(ui) && !chat.retired && current();
  const compose = chatComposer({
    chat, current: ready, refresh, escape, stickers: MOMO_STICKERS, phrases: QUICK_PHRASES,
    target: '发给「' + friend.username + '」', placeholder: '私聊 ' + friend.username,
    inputAttr: drawer ? 'data-ig-chat-input' : 'data-friends-chat-input',
    sendAttr: drawer ? 'data-ig-chat-send' : 'data-friends-chat-send',
    quickAttr: drawer ? 'data-ig-quick' : 'data-friends-quick',
    send: async text => {
      const res = await account.friendSendMessage({ friendId: chat.id, kind: 'text', text });
      return book === conversations(ui) && res?.ok && recordSentMessage(chat, me, res.message);
    },
    extra: h('button', { class: 'ig-quick-chip ig-send-dish', 'data-friends-share-dish': '',
      onclick: click(() => { if (ready()) pickDish(ui, friend, preferred, ready, refresh); }) }, svg('gift'), '送食盒'),
  });
  async function invite() {
    await sendRoomInviteToFriend(ui, ui.game, friend, ready);
    if (ready()) refresh();
  }
  return h('div', { class: 'ig-stage' },
    h('div', { class: 'ig-chat-head', onkeydown: navigateButtonGrid },
      h('div', { class: 'ig-chat-recipient' }, h('b', { title: friend.username }, '私聊 · ' + friend.username),
        h('span', {}, friend.online ? friend.statusText || '在线' : '离线 · 可以留言')),
      friend.activeRoom && friendAction('加入', 'data-friend-join', friend.userId, () => { if (ready()) join(friend.activeRoom); }),
      friendAction('邀请', drawer ? 'data-ig-invite-friend' : 'data-friends-chat-invite', '', invite),
      h('button', { class: 'ig-icon-btn', 'data-chat-reload': '', 'aria-label': '更新私聊', title: '更新私聊',
        onclick: click(() => { if (ready()) retry(); }) }, svg('rotate')), close),
    messageLog({ ui, chat, friend, drawer, join, current: ready, refresh, empty: '选一句短语或贴纸，检查后再发送。' }),
    compose.quicks, compose.form);
}

function friendRequests(ui, current, render, refresh, cancel, book) {
  const form = { search: '', direct: '', last: '', results: [], loading: false, cancel };
  let serial = 0, pending = false;

  async function search() {
    const query = form.search.trim(), attempt = ++serial;
    form.last = '';
    form.loading = !!query;
    form.results = [];
    render();
    if (!query) return;
    try {
      const result = await account.friendsSearch(query);
      if (!current() || attempt !== serial || query !== form.search.trim()) return;
      form.results = result.users || [];
      form.last = query;
    } catch (err) {
      if (current() && attempt === serial) warn(ui, err.message || '搜索失败。');
    } finally {
      if (current() && attempt === serial) { form.loading = false; render(); }
    }
  }

  async function perform(run) {
    if (!current() || pending) return;
    pending = true;
    try {
      const notice = await run();
      if (!current() || !notice) return;
      ui.toast(notice);
      await refresh();
      if (current() && form.last && form.last === form.search.trim()) await search();
    } catch (err) {
      if (current()) warn(ui, err.message || '还没有收到回执，请先刷新。');
    } finally {
      pending = false;
    }
  }

  function submit(target) {
    if (!target.username) return warn(ui, '请填写好友的完整用户名。');
    if (target.username === account.profile?.username) return warn(ui, '这是你自己的用户名。');
    return perform(async () => {
      const ok = await ui.confirm('申请结伴', '向「' + target.username + '」发送好友申请？对方已申请时会直接结伴。', '发送申请', { focusCancel: true });
      if (!ok || !current()) return;
      const result = await account.friendRequest(target);
      if (!result?.ok) throw new Error('申请暂未确认。');
      if (!target.userId && form.direct.trim() === target.username) form.direct = '';
      if (result.alreadyFriends) return '你们已经是好友啦。';
      if (result.autoAccepted) return '对方也发过申请，已经结伴。';
      return '已向「' + target.username + '」发送申请。';
    });
  }

  function respond(user, action, revoke) {
    return perform(async () => {
      const result = await account.friendRespond({ userId: user.userId, action });
      if (!result?.ok) throw new Error('还没有收到回执，请先刷新。');
      if (revoke) return '已撤回申请。';
      return action === 'accept' ? '已与「' + user.username + '」结伴。' : '已忽略申请。';
    });
  }

  function remove(friend) {
    return perform(async () => {
      const ok = await ui.confirm('解除好友', '确定与「' + friend.username + '」解除好友关系吗？', '解除好友', { focusCancel: true });
      if (!ok || !current()) return;
      const result = await account.friendRemove(friend.userId);
      if (!result?.ok) throw new Error('解除未确认，请先刷新。');
      return '已与「' + friend.username + '」解除好友关系。';
    });
  }

  function blockContact(person, blocked) {
    return perform(async () => {
      const who = '「' + person.username + '」';
      const prompt = blocked ? '屏蔽' + who + '？' : '解除对' + who + '的屏蔽？';
      const effect = person.requestId ? '这条申请会被忽略。' : '原有好友关系和记录会保留，礼盒暂停收发。';
      const note = blocked ? effect + '双方不能私聊、互邀或申请好友。当前房间不变。可在「申请与查找」解除。'
        : '现有好友可以恢复联系。已忽略的申请不会自动同意。';
      const ok = await ui.confirm(prompt, note, blocked ? '确认屏蔽' : '解除屏蔽', { focusCancel:true });
      if (!ok || !current()) return;
      const { userId, friendshipId, requestId, blockId } = person;
      const result = await account.friendBlock({userId,blocked,friendshipId,requestId,blockId});
      if (!current()) return;
      const list = result?.summary?.blocked;
      if (!result?.ok || result.userId !== userId || result.blocked !== blocked || !Array.isArray(list) ||
        list.some(p => p.userId === userId) !== blocked || !book.applySummary(result.summary, account.profile.id)) {
        throw new Error('屏蔽状态还未确认，请刷新好友列表。');
      }
      ++serial;
      form.results = [];
      form.last = '';
      form.loading = false;
      render();
      return blocked ? '已屏蔽' + who + '，可在「申请与查找」管理。' : '已解除对' + who + '的屏蔽。';
    });
  }

  return { form, search, submit, respond, remove, blockContact };
}

export function friendsPanel(ui, initialOpts = {}) {
  if (!initialOpts.onBack && ui._pendingModalBack) {
    initialOpts = { ...initialOpts, ...ui._pendingModalBack };
    ui._pendingModalBack = null;
  }
  if (ui._friendsModal && !ui._friendsModal.veil._closed) {
    if (initialOpts.tab || initialOpts.shareDishKey) ui._friendsModal._switchTab?.(initialOpts.tab, initialOpts.friendId, initialOpts.shareDishKey);
    return ui._friendsModal;
  }
  ui.closeInGameChat?.();
  const book = conversations(ui);
  const body = h('div', { class: 'friends-panel', 'data-friends-panel': '' });
  let m, closed = false, loading = !!account.profile;
  let tab = initialOpts.tab || 'list', selected = initialOpts.friendId || '', preferred = initialOpts.shareDishKey || '';
  const current = () => !closed && book === conversations(ui);
  const actions = friendRequests(ui, current, render, reload, escape, book);
  const join = room => current() && joinFriendRoom(ui, ui.game, room, m);
  const invite = friend => sendRoomInviteToFriend(ui, ui.game, friend, current);

  function open(next) {
    if (!current()) return;
    m.close(true);
    ui.withBack(() => friendsPanel(ui, { ...initialOpts, tab, friendId: selected }), '小镇好友', next);
  }

  function nearby() {
    open(() => ui.openInGameChat?.('room'));
  }

  function guest() {
    return guestFriends({ game: ui.game, nearby, residents: () => open(() => ui.residentHub?.()),
      visit: () => open(() => ui.visitPanel?.()), login: () => open(() => ui.accountPanel?.()) });
  }

  async function reload(read = false) {
    if (!current() || !account.profile) return;
    await book.refresh(account);
    if (!current()) return;
    loading = false;
    ui.refreshFriendsBadge?.(book.summary);
    ui.syncInGameChatBadge?.();
    if (read && tab === 'chat' && selected) { void selectChat(selected); return; }
    render();
  }

  async function selectChat(id) {
    if (!current()) return;
    const friend = book.summary.friends.find(f => f.userId === id);
    if (!friend) { selected = ''; render(); return; }
    selected = friend.userId;
    tab = 'chat';
    const result = readPrivateChat(book.privateChat(selected), account);
    render();
    await result;
    if (current() && tab === 'chat' && selected === id) render();
  }

  function switchTab(next = 'list', id, dish) {
    if (!current()) return;
    tab = next;
    if (id !== undefined) selected = id;
    if (dish !== undefined) preferred = dish;
    if (tab === 'chat' && selected) { void selectChat(selected); return; }
    render();
  }

  function escape() {
    if (tab === 'add' && (actions.form.search || actions.form.last)) {
      actions.form.search = '';
      void actions.search();
      return true;
    }
    if (tab === 'list') return false;
    switchTab('list');
    body.querySelector('[data-friends-tab="list"]')?.focus({ preventScroll: true });
    return true;
  }

  function content() {
    const { summary, summaryIssue } = book;
    if (tab === 'add') return requestsTab({ summary, ...actions });
    if (tab !== 'chat' || !summary.friends.length) return friendList({
      friends: summary.friends, chat: selectChat, invite, join, nearby, remove: actions.remove, loading, issue: summaryIssue,
      block: summary.blocked && actions.blockContact,
      search() {
        switchTab('add');
        body.querySelector('[data-friends-search-input]')?.focus({ preventScroll: true });
      },
    });
    const friend = summary.friends.find(f => f.userId === selected);
    const openChat = () => current() && tab === 'chat' && selected === friend?.userId;
    return h('div', { class: 'friends-chat-split' }, friendRoster(summary.friends, selected, selectChat),
      friend ? privateStage({ ui, book, friend, join, current: openChat, refresh: render, escape, preferred,
        retry: () => selectChat(friend.userId) }) : h('div', { class: 'ig-chat-empty' }, '点选左侧好友后，再写私聊。'));
  }

  function tabBar() {
    const { summary, summaryIssue } = book;
    const items = [['list', '好友', summary.friends.length], ['add', '申请与查找', summary.incomingCount], ['chat', '私聊', summary.unreadTotal]];
    return h('div', { class: 'friends-top' },
      h('div', { class: 'friends-tabs', role: 'group', 'aria-label': '好友页签', onkeydown: navigateButtonGrid },
        items.map(([id, label, count]) => h('button', { class: 'friends-tab' + (tab === id ? ' on' : ''),
          'data-friends-tab': id, 'aria-pressed': String(tab === id), onclick: click(() => switchTab(id)) },
          label, count > 0 && h('em', { class: 'ig-unread-count' }, count)))),
      h('span', { class: 'friends-status', role: 'status' }, summaryIssue || '在线 ' + summary.friends.filter(f => f.online).length),
      h('button', { class: 'ig-icon-btn', 'data-friends-refresh': '', title: '更新好友', 'aria-label': '更新好友',
        onclick: click(() => reload(true)) }, svg('rotate')),
      friendAction('联机做客', 'data-friends-visit', '', () => open(() => ui.visitPanel?.()), 'accent'));
  }

  function render() {
    if (!current() || deferTyping(body, render)) return;
    if (!account.profile) { repaintChat(body, guest()); return; }
    repaintChat(body, tabBar(), content());
  }

  const onFriendEvent = () => { if (current()) void reload(); };
  const onAccount = () => { if (!current()) m?.close(true); else void reload(); };
  render();
  m = ui.modal(body, {
    ribbon: '小镇好友', cls: 'live-modal friends-modal',
    onBack: initialOpts.onBack, backLabel: initialOpts.backLabel, onEscape: escape,
    onClose: () => {
      closed = true;
      window.removeEventListener('nuannuan:friends', onFriendEvent);
      globalThis.removeEventListener?.('nuannuan:account', onAccount);
      if (ui._friendsModal === m) ui._friendsModal = null;
    },
  });
  m._refreshPreviews = render;
  m._switchTab = switchTab;
  m._receive = id => {
    if (!current() || tab !== 'chat' || selected !== id) return false;
    void selectChat(id);
    return true;
  };
  ui._friendsModal = m;
  window.addEventListener('nuannuan:friends', onFriendEvent);
  globalThis.addEventListener?.('nuannuan:account', onAccount);
  void reload(true);
  return m;
}
