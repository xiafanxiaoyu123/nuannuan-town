// 聊天抽屉与好友页共用会话，开放本机居民闲聊、当次房间和指定好友三个明确去向。
import { h } from '../core/util.js';
import { app } from '../core/app.js';
import { S } from '../core/state.js';
import { account } from '../core/account.js';
import { PRIVATE_ALERT_KEY, privateAlerts } from '../core/preferences.js';
import { removeToast } from './toast-lifetime.js';
import { guideToPerson } from '../live/story-meetups.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';
import { chatComposer, deferTyping } from './chat/composer.js';
import { readPrivateChat, appendRoomMessage } from './chat/session.js';
import { roomChannel, closestResident, nearbyReply, invitableRoom } from './chat/room.js';
import { QUICK_PHRASES, MOMO_STICKERS, friendRoster, messageLog, repaintChat, previewMessage } from './chat/messages.js';
import { conversations } from './chat/dishes.js';
import { friendsPanel, joinFriendRoom, privateStage } from './friends-panel.js';

const ZONE_LABELS = {
  town: '在小镇广场漫步',
  home: '在自家后院',
  house: '在温馨小屋里',
  farm: '在菜地劳作',
  orchard: '在果园散步',
  build: '在建造岛施工',
  nhome: '在诺诺伊家做客',
};

export function installInGameChat(game, ui, nowRow) {
  if (game._inGameChatInstalled) return;
  game._inGameChatInstalled = true;
  let book = conversations(ui), back = null, lastNotifiedAt = Date.now(), contactVersion = 0;
  let isOpen = false, tab = 'room', selected = '', unreadRoom = 0;
  let room = book.room(roomChannel(game).key);

  const badgeEl = h('em', { class: 'ig-chat-badge hide', 'data-ig-chat-badge': '', 'aria-hidden': 'true' });
  const toggleBtn = h('button', {
    type: 'button',
    class: 'ig-chat-pill',
    'data-ig-chat-toggle': '',
    title: '展开局内对话与好友私聊',
    'aria-label': '展开局内对话',
    'aria-expanded': 'false',
    onclick: click(() => toggleDrawer()),
  }, h('span', { class: 'ig-chat-ico', 'aria-hidden': 'true' }, svg('chat')), badgeEl);

  (ui.hud || nowRow)?.append(toggleBtn);

  const stopBubble = e => e.stopPropagation();
  const drawer = h('section', {
    class: 'ig-chat-drawer hide', 'data-ig-chat-drawer': '', role: 'region', 'aria-label': '局内对话与好友私聊',
    onpointerdown: stopBubble, onmousedown: stopBubble, ontouchstart: stopBubble, onclick: stopBubble,
    onkeydown(e) {
      if (e.defaultPrevented || e.isComposing || e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      if (!e.repeat) closeDrawer(true);
    },
  });
  ui.root.append(drawer);

  function syncBadge() {
    const friendSummary = book.summary;
    const total = unreadRoom + (friendSummary.unreadTotal || 0) + (friendSummary.incomingCount || 0);
    badgeEl.textContent = '';
    badgeEl.classList.toggle('hide', total <= 0);
    toggleBtn.classList.toggle('has-unread', total > 0);
    toggleBtn.classList.toggle('open', isOpen);
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
    toggleBtn.setAttribute('aria-label', total > 0 ? `展开局内对话，有 ${total} 条新消息` : '展开局内对话');
    for (const mirror of document.querySelectorAll?.('[data-park-chat-toggle]') || []) {
      mirror.classList.toggle('has-unread', total > 0);
      mirror.classList.toggle('open', isOpen);
      mirror.setAttribute('aria-expanded', String(isOpen));
      mirror.setAttribute('aria-label', total > 0 ? `展开局内对话，有 ${total} 条新消息` : '展开局内对话');
      mirror.querySelector('[data-park-chat-badge]')?.classList.toggle('hide', total <= 0);
    }
  }

  function updateRoom() {
    const channel = roomChannel(game);
    if (room?.id !== channel.key || room?.retired) {
      room = book.room(channel.key);
      unreadRoom = 0;
      syncBadge();
    }
    return channel;
  }

  function sendRoomMessage(rawText, target = room) {
    const channel = updateRoom();
    const clean = typeof rawText === 'string' ? rawText.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
    if (!clean || target !== room || channel.blocked || book !== conversations(ui)) return false;
    if (channel.send) {
      const result = channel.send(clean);
      return result?.then ? result.then(r => r !== false && r?.ok !== false) : result !== false && result?.ok !== false;
    }
    const name = account.profile?.username || '暖暖';
    const obj = channel.town ? game.town?.player?.root : app.view?.hubPlayer?.root;
    if (!obj) return false;
    if (channel.town) ui.bubble({ name, text: clean, tone: '#ff8fb1', obj, life: 3.8, zone: game.town.zone });
    account.onRoomChat({ roomKind: channel.kind, name, text: clean, isSelf: true, at: Date.now() });
    if (channel.town) nearbyReply(game, target, clean, () => room === target && book === conversations(ui) && roomChannel(game).key === target.id);
    return true;
  }

  function closeButton() {
    return h('button', { class: 'ig-icon-btn ig-chat-close', 'data-ig-chat-close': '', 'aria-label': '收起对话面板',
      onclick: click(() => closeDrawer(true)) }, svg('close'));
  }

  function roomStage(channel) {
    const chat = room;
    const near = channel.town ? closestResident(game) : null;
    const phrases = channel.town ? ['你好呀！', '在忙什么？', '需要帮忙吗？', '拍张合影吧！', '回见！'] : QUICK_PHRASES;
    const current = () => isOpen && tab === 'room' && book === conversations(ui) && chat === room && roomChannel(game).key === chat.id;
    const target = channel.local ? '本机说话' : '发到「' + channel.name + '」';
    const composer = chatComposer({
      chat, current, phrases, target, refresh: renderDrawer, send: text => sendRoomMessage(text, chat),
      escape: () => closeDrawer(true), stickers: MOMO_STICKERS, blocked: channel.blocked,
      placeholder: channel.blocked ? '当前暂时无法说话' : channel.local ? '说点什么吧' : '发给本局伙伴',
      submitLabel: channel.local ? '说话' : '发送', inputAttr: 'data-ig-chat-input', sendAttr: 'data-ig-chat-send', quickAttr: 'data-ig-quick',
    });
    const hint = near?.near ? `${near.name}就在附近。试试问「在忙什么？」` : near ?
      `走近${near.name}，再说一句话，听听对方的回应。` : channel.local ? '短语和贴纸都会先放入草稿。' : channel.note;
    function meet() {
      if (!current()) return;
      if (guideToPerson(game, near.npc.def)) closeDrawer();
    }
    return h('div', { class: 'ig-stage' },
      h('div', { class: 'ig-chat-head', onkeydown: navigateButtonGrid },
        h('div', { class: 'ig-chat-recipient' }, h('b', {}, channel.name), h('span', {}, channel.note)),
        near && h('button', { class: 'friend-action', 'data-ig-locate': near.npc.def.id, onclick: click(meet) },
          svg('mapPin'), near.near ? near.name + '在附近' : '去找' + near.name), closeButton()),
      messageLog({ ui, chat, drawer: true, empty: hint }), composer.quicks, composer.form);
  }

  function showFriends(target) {
    const was = tab, id = selected;
    closeDrawer(true);
    ui.withBack(() => openDrawer(was, id), '局内对话', () => ui.friendsPanel({ tab: target, friendId: id }));
  }

  function privateTab() {
    const friend = book.summary.friends.find(f => f.userId === selected);
    if (friend) return privateStage({
      ui, book, friend, drawer: true, refresh: renderDrawer, close: closeButton(),
      escape: () => closeDrawer(true), join: meta => joinFriendRoom(ui, game, meta),
      retry: () => selectFriend(friend.userId), current: () => isOpen && tab === 'friend' && selected === friend.userId,
    });
    const empty = !book.summary.friends.length;
    const text = account.profile ? empty ? '输入好友的用户名，申请结伴。' : '请点选左侧的一位好友。' :
      '登录后可私聊好友。想和街坊说说话，切换到附近。';
    return h('div', { class: 'ig-blank-stage' }, closeButton(), svg('mail'), h('b', {}, '好友私聊'),
      h('p', {}, book.summaryIssue || text), h('button', { class: 'friend-action primary',
        'data-ig-add-friend': '', onclick: click(() => showFriends(empty ? 'add' : 'list')) }, empty ? '查找好友' : '好友名录'));
  }

  function selectTab(next) {
    tab = next;
    if (next === 'room') { unreadRoom = 0; syncBadge(); }
    renderDrawer();
    if (next === 'friend') void refreshFriendsList(true);
  }

  function sidebar(channel) {
    const { friends, unreadTotal } = book.summary;
    const entry = (id, label, count) => h('button', { class: 'ig-chat-tab' + (tab === id ? ' on' : ''),
      'data-ig-tab': id, 'aria-pressed': String(tab === id), onclick: click(() => selectTab(id), 'tab') },
      label, count > 0 && h('em', { class: 'ig-unread-count' }, count));
    const blank = h('div', { class: 'ig-scope-card' }, svg(channel.local ? 'sprout' : 'door'),
      h('b', {}, channel.local ? '花愿镇' : '伙伴频道'), h('span', {}, channel.local ? '仅本机可见' : channel.note));
    return h('aside', { class: 'ig-chat-sidebar' },
      h('div', { class: 'ig-chat-tabs', onkeydown: navigateButtonGrid, role: 'group', 'aria-label': '聊天去向' },
        entry('room', channel.local ? '附近' : '房间', unreadRoom), entry('friend', '私聊', unreadTotal)),
      friends.length ? friendRoster(friends, tab === 'friend' ? selected : '', selectFriend) : blank,
      h('div', { class: 'ig-side-actions', onkeydown: navigateButtonGrid },
        back?.onBack && h('button', { class: 'ig-icon-btn', 'aria-label': '返回' + (back.backLabel || '上一页'),
          'data-ig-back': '', onclick: click(() => { const fn = back?.onBack; closeDrawer(); fn?.(); }) }, svg('back')),
        h('button', { class: 'friend-action', 'data-ig-open-friends': '',
          onclick: click(() => showFriends(tab === 'friend' && selected ? 'chat' : 'list')) }, svg('user'), '好友')));
  }

  function renderDrawer() {
    if (!isOpen || book !== conversations(ui) || deferTyping(drawer, renderDrawer)) return;
    const channel = updateRoom();
    repaintChat(drawer, sidebar(channel), tab === 'room' ? roomStage(channel) : privateTab());
  }

  async function selectFriend(id) {
    if (!isOpen || book !== conversations(ui)) return;
    const friend = book.summary.friends.find(f => f.userId === id);
    if (!friend) { selected = ''; renderDrawer(); return; }
    tab = 'friend';
    selected = id;
    const active = book;
    const result = readPrivateChat(book.privateChat(id), account);
    renderDrawer();
    await result;
    if (active === book && tab === 'friend' && selected === id) renderDrawer();
  }

  async function refreshFriendsList(read = false) {
    if (!account.profile || book !== conversations(ui)) return;
    const active = book;
    await active.refresh(account);
    if (active !== book || active !== conversations(ui)) return;
    ui.refreshFriendsBadge?.(active.summary);
    syncBadge();
    if (read && tab === 'friend' && selected) { void selectFriend(selected); return; }
    renderDrawer();
  }

  function openDrawer(next = null, id = null) {
    if (next) tab = next;
    if (id) selected = id;
    if (ui._pendingModalBack) { back = ui._pendingModalBack; ui._pendingModalBack = null; }
    isOpen = true;
    if (tab === 'room') unreadRoom = 0;
    drawer.classList.remove('hide');
    syncBadge();
    renderDrawer();
    if (!drawer.contains(document.activeElement)) {
      const focus = matchMedia('(hover: hover)').matches && drawer.querySelector('.ig-chat-input');
      (focus || drawer.querySelector('[data-ig-tab].on'))?.focus({ preventScroll: true });
    }
    if (tab === 'friend') void refreshFriendsList(true);
  }

  function closeDrawer(restoreFocus = false) {
    if (!isOpen) return;
    isOpen = false;
    back = null;
    drawer.classList.add('hide');
    drawer.replaceChildren();
    syncBadge();
    if (restoreFocus) toggleBtn.focus?.({ preventScroll: true });
  }

  const toggleDrawer = force => (typeof force === 'boolean' ? force : !isOpen) ? openDrawer() : closeDrawer();
  window.addEventListener('pointerdown', e => {
    if (!isOpen || ui.modals > 0 || toggleBtn.contains(e.target) || drawer.contains(e.target)) return;
    closeDrawer();
  });
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' && !e.repeat && !e.defaultPrevented && !e.isComposing && isOpen && ui.modals === 0) {
      e.stopImmediatePropagation();
      closeDrawer(true);
    }
  });

  globalThis.addEventListener?.('nuannuan:room-chat', ev => {
    const msg = ev.detail, channel = updateRoom();
    if (!msg?.text || channel.kind !== msg.roomKind || book !== conversations(ui)) return;
    if (msg.shop && channel.shop && msg.shop !== channel.shop || msg.code && channel.code && msg.code !== channel.code) return;
    if (!appendRoomMessage(room, msg)) return;
    if (!msg.isSelf && (!isOpen || tab !== 'room')) {
      if (msg.roomKind === 'shop') ui.toast(`${msg.name || '搭档'} · ${msg.text}`, { life: 3200 });
      unreadRoom++;
      syncBadge();
    }
    if (isOpen && tab === 'room') renderDrawer();
  });

  function clearPrivateAlerts(peerId) {
    ui.toasts?.querySelectorAll('[data-private-alert]').forEach(toast => {
      if (!peerId || toast.dataset.privateAlert === peerId) removeToast(toast);
    });
  }

  function refreshPrivateAlerts() {
    clearPrivateAlerts();
    ui._friendsModal?._refreshPreviews();
    if (tab === 'friend') renderDrawer();
  }

  function received(messages, source) {
    for (const msg of messages) {
      if (msg.createdAt > lastNotifiedAt) lastNotifiedAt = msg.createdAt;
    }
    const incoming = messages.filter(m => m.senderId && m.senderId !== account.profile?.id);
    const fromOpen = incoming.find(m => m.senderId === selected);
    if (fromOpen && isOpen && tab === 'friend') void selectFriend(selected);
    const latest = incoming.at(-1);
    if (!latest || (isOpen && tab === 'friend' && latest.senderId === selected)) return;
    if (ui._friendsModal?._receive(latest.senderId)) return;
    const mode = privateAlerts();
    if (mode === 'silent') return;
    const preview = mode === 'preview';
    const text = preview ? (latest.senderName || '好友') + ' · ' + previewMessage(latest).slice(0, 28) : '你有新的好友私聊';
    const alert = ui.toast(text, {
      kind: 'quest', life: 4200, action: preview && latest.kind === 'invite' ? '查看邀请' : '查看私聊',
      onAction: () => {
        if (source !== conversations(ui)) return;
        if (ui._friendsModal) ui._friendsModal._switchTab('chat', latest.senderId);
        else if (!ui.modals) openDrawer('friend', latest.senderId);
        else ui.toast('结束当前操作后，到好友页查看私聊。');
      },
    });
    if (alert) alert.dataset.privateAlert = latest.senderId;
  }

  // 在线状态 + 好友新消息轮询：切到后台不发（手机省电省流量，回到前台立刻补一次）；
  // 连续失败（多为离线）按 8→16→32→60 秒退避，成功后恢复；上一次没回来不叠发。
  let beatBusy = false, beatFails = 0, beatResumeAt = 0;
  const heartbeat = async () => {
    if (!account.profile || beatBusy || globalThis.document?.hidden || Date.now() < beatResumeAt) return;
    beatBusy = true;
    let ok = false;
    try { ok = await sendHeartbeat(); } finally {
      beatBusy = false;
      beatFails = ok ? 0 : beatFails + 1;
      beatResumeAt = ok ? 0 : Date.now() + Math.min(60000, 8000 * 2 ** (beatFails - 1));
    }
  };
  const sendHeartbeat = async () => {
    const source = book, version = contactVersion;
    const visible = invitableRoom(game);
    const zone = typeof app.view?.sendChat === 'function' ? 'dye' : (game.town?.zone || 'town');
    const statusText = typeof app.view?.sendChat === 'function'
      ? '在奇想染坊比赛中'
      : game.visitSession && game.visitSession.mode !== 'idle'
        ? (game.visitSession.mode === 'visiting' ? '在朋友家做客' : '在后院开门迎客')
        : (ZONE_LABELS[zone] || '在小镇漫步');
    try {
      const r = await account.friendPresence({
        zone,
        statusText,
        outfit: S.outfit,
        activeRoom: visible ? {
          kind: visible.kind,
          code: visible.code,
          shop: visible.shop || '',
          mode: visible.mode || '',
          label: visible.label || '联机房间',
        } : null,
        afterMessageAt: lastNotifiedAt,
      });
      if (!r?.ok || version !== contactVersion || source !== book || source !== conversations(ui)) return false;
      source.summary.unreadTotal = r.unreadTotal || 0;
      source.summary.incomingCount = r.incomingCount || 0;
      ui.refreshFriendsBadge?.(source.summary);
      syncBadge();
      if (Array.isArray(r.recentMessages)) received(r.recentMessages, source);
      return true;
    } catch { return false; }
  };

  globalThis.addEventListener?.('storage', event => {
    if (event.key === PRIVATE_ALERT_KEY || event.key === null) refreshPrivateAlerts();
  });
  globalThis.document?.addEventListener?.('visibilitychange', () => {
    if (!globalThis.document.hidden) { beatResumeAt = 0; void heartbeat(); }
  });
  globalThis.addEventListener?.('nuannuan:account', () => {
    const active = conversations(ui);
    if (book !== active) {
      clearPrivateAlerts();
      book = active;
      selected = '';
      tab = 'room';
      lastNotifiedAt = Date.now();
      closeDrawer();
      updateRoom();
      ui.refreshFriendsBadge?.(book.summary);
    }
    beatResumeAt = 0;
    void refreshFriendsList();
    void heartbeat();
  });
  globalThis.addEventListener?.('nuannuan:friends', ({detail}) => {
    if (detail?.peerChanged && detail.ownerId === account.profile?.id && book === conversations(ui)) {
      contactVersion++;
      clearPrivateAlerts(detail.peerChanged);
      if (selected === detail.peerChanged) selected = '';
      if (book.contactChanged(detail)) {
        ui.refreshFriendsBadge?.(book.summary);
        syncBadge();
        renderDrawer();
        return;
      }
    }
    void refreshFriendsList();
  });
  globalThis.addEventListener?.('nuannuan:room', () => {
    const before = room;
    updateRoom();
    if (before === room) return;
    if (isOpen && tab === 'room') renderDrawer();
    void heartbeat();
  });

  setInterval(() => { void heartbeat(); }, 8000);
  setTimeout(() => { void refreshFriendsList(); void heartbeat(); }, 1200);

  ui.openInGameChat = (targetTab = 'room', friendId = null) => openDrawer(targetTab, friendId);
  ui.closeInGameChat = () => {
    // 确认邀请和挑选食盒在当前私聊上方完成。通用弹窗默认收起聊天，会让这两个操作提前丢失收件人。
    const prompt = isOpen && tab === 'friend' && ui.root.querySelector(':scope > .veil:not(.out) > :is(.confirm-modal, .ig-dish-modal)');
    if (!prompt) closeDrawer();
  };
  ui.toggleInGameChat = () => toggleDrawer();
  ui.syncInGameChatBadge = () => syncBadge();
  ui.refreshPrivateAlerts = refreshPrivateAlerts;
  ui.sendInGameChat = text => {
    updateRoom();
    const result = sendRoomMessage(text);
    if (!result?.then) return result;
    void result.catch(() => ui.toast('房间消息未确认。', { kind: 'warn' }));
    return true;
  };
  ui.friendsPanel = (opts) => friendsPanel(ui, opts);

  return { openDrawer, closeDrawer, toggleDrawer, sendRoomMessage };
}
