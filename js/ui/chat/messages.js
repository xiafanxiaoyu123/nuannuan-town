import { h } from '../../core/util.js';
import { avatarIcon, npcIco } from '../../core/icons.js';
import { account } from '../../core/account.js';
import { S } from '../../core/state.js';
import { privateAlerts } from '../../core/preferences.js';
import { validGift, giftContent } from './dishes.js';
import { click, navigateButtonGrid } from '../components/actions.js';

export const QUICK_PHRASES = Object.freeze(['你好呀！', '衣服真好看！', '拍张合影吧！', '来我家做客！', '一起去染坊！', '配合太默契啦！', '干得漂亮！', '先走啦，回见！']);
export const MOMO_STICKERS = Object.freeze([
  { code: '[大喵点赞]', icon: '😺👍', label: '大喵点赞' },
  { code: '[暖暖比心]', icon: '🌸💖', label: '暖暖比心' },
  { code: '[撒花庆贺]', icon: '🎉✨', label: '撒花庆贺' },
  { code: '[喝茶看戏]', icon: '🍵😼', label: '喝茶看戏' },
  { code: '[冲鸭干活]', icon: '🐾🔥', label: '冲鸭干活' },
  { code: '[困困晚安]', icon: '🌙💤', label: '困困晚安' },
]);

const OLD_GIFT = /^\[料理礼盒:([a-z0-9_:]+):([^\]]+)\]\s*(.*)$/i;

// 旧礼盒只有普通消息和本地回执。仅复用原有标识展示历史状态，不能再次发放。
function oldGift(message, match) {
  const scope = String(account.profile?.id || '').trim().replace(/[^a-zA-Z0-9_.-]/g, '_');
  const id = 'fg_' + (message.senderId + '_' + message.id).replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 84);
  let claimed = S.homestead?.receipts?.includes(id);
  try {
    const past = JSON.parse(localStorage.getItem('nuannuan_claimed_dish_gifts_v1:' + scope) || '[]');
    if (Array.isArray(past) && past.includes(id)) claimed = true;
  } catch { /* 无本机回执时只显示纪念 */ }
  return h('div', { class: 'ig-gift-history' }, h('b', {}, '旧版食盒纪念 · ' + match[2].slice(0, 32)),
    h('span', {}, claimed ? '旧回执已收取' : '仅保留留言，无法领取'), h('span', {}, match[3]));
}

export function previewMessage(message) {
  if (message && privateAlerts() !== 'preview') return '消息内容已隐藏';
  if (validGift(message)) return '好友食盒 · ' + message.meta.dishName;
  return String(message?.text || '').replace(OLD_GIFT, '旧版食盒纪念 · $2');
}

export function renderChatMessageNode(text) {
  const clean = String(text || '');
  const sticker = MOMO_STICKERS.find((s) => s.code === clean);
  if (sticker) {
    return h('div', { class: 'ig-sticker-card', 'data-chat-sticker': sticker.label },
      h('span', { class: 'ig-sticker-ico', 'aria-hidden': 'true' }, sticker.icon),
      h('b', { class: 'ig-sticker-lbl' }, sticker.label));
  }
  return h('div', { class: 'ig-msg-text' }, clean);
}

export function formatChatTime(ts) {
  const date = new Date(ts);
  if (!ts || !Number.isFinite(+date)) return '';
  const day = date.toDateString() === new Date().toDateString() ? '' : `${date.getMonth() + 1}/${date.getDate()} `;
  return day + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}

export function portrait(user) {
  const outfit = user?.outfit;
  if (!outfit) return h('span', { class: 'friend-initial', 'aria-hidden': 'true' }, Array.from(user?.username || '友')[0]);
  const key = 'chat:' + [outfit.hair, outfit.acc].join(':');
  return h('img', { class: 'friend-ava', src: avatarIcon(outfit, key), alt: '' });
}

export function friendRoster(friends, selected, choose) {
  return h('div', { class: 'friends-chat-roster', role: 'group', 'aria-label': '选择私聊好友', onkeydown: navigateButtonGrid },
    friends.map(friend => h('button', { class: 'friends-roster-item' + (friend.userId === selected ? ' on' : ''),
      'data-chat-select-friend': friend.userId, 'data-ig-friend-chip': friend.username,
      'aria-pressed': String(friend.userId === selected), onclick: click(() => choose(friend.userId)) },
      h('span', { class: 'friend-avatar' }, portrait(friend), friend.online && h('i', { 'aria-label': '在线' })),
      h('span', { class: 'ig-roster-info' }, h('b', {}, friend.username),
        h('span', {}, previewMessage(friend.lastMessage) || (friend.online ? friend.statusText || '在线' : '离线'))),
      friend.unreadCount > 0 && h('em', { class: 'ig-unread-count' }, friend.unreadCount))));
}

function privateContent(options, message) {
  if (validGift(message)) return giftContent({ ...options, message });
  const old = message.text?.match(OLD_GIFT);
  if (old) return oldGift(message, old);
  return renderChatMessageNode(message.text);
}

function renderLine(options, message) {
  const { chat, friend, join, current, drawer } = options;
  const privateRoom = chat.kind === 'friend';
  const mine = privateRoom ? message.senderId === account.profile?.id : message.isSelf;
  const name = mine ? '我' : privateRoom ? friend.username : message.name || '同伴';
  const user = mine ? { outfit: S.outfit } : friend || { username: name };
  const msgAttr = privateRoom ? drawer ? 'data-ig-friend-msg' : 'data-friend-msg' : 'data-ig-msg';
  const invite = privateRoom && !mine && message.kind === 'invite' && /^\d{6}$/.test(message.meta?.code);
  const time = formatChatTime(message.createdAt || message.at);
  return h('div', { class: 'ig-msg' + (mine ? ' self' : ''), [msgAttr]: message.id || '' },
    message.npcId && !privateRoom ? h('img', { class: 'friend-ava', src: npcIco(message.npcId), alt: '' }) : portrait(user),
    h('div', { class: 'ig-msg-col' }, h('span', { class: 'ig-msg-meta' }, name + (time ? ' · ' + time : '')),
      h('div', { class: 'ig-msg-bubble' }, privateRoom ? privateContent(options, message) : renderChatMessageNode(message.text),
        invite && h('button', { class: 'ig-msg-invite-btn', [drawer ? 'data-ig-invite-join' : 'data-friend-invite-join']: message.meta.code,
          onclick: click(e => { if (current() && e.currentTarget.isConnected) join(message.meta); }) }, '加入房间 · ' + message.meta.code))));
}

export function messageLog(options) {
  const { chat, drawer, empty } = options;
  const attr = chat.kind === 'room' ? 'data-ig-room-log' : drawer ? 'data-ig-friend-log' : 'data-friends-chat-log';
  return h('div', { class: 'ig-chat-log', 'data-chat-log': chat.id, [attr]: '', role: 'log', tabindex: '0', 'aria-label': '聊天记录' },
    chat.messages.length ? chat.messages.map(message => renderLine(options, message)) :
      h('div', { class: 'ig-chat-empty' }, chat.loading ? '正在读取私聊…' : empty));
}

// 更新会话时保留焦点和当前阅读位置。输入文本只从会话本身恢复。
export function repaintChat(host, ...content) {
  const active = host.contains(document.activeElement) ? document.activeElement : null;
  const key = active?.getAttributeNames().find(a => a.startsWith('data-'));
  const value = key && active.getAttribute(key);
  const start = active?.selectionStart, end = active?.selectionEnd;
  const previous = host.querySelector('[data-chat-log]');
  const position = previous?.scrollTop || 0;
  const follow = !previous || previous.scrollHeight - position - previous.clientHeight < 26;
  const scroll = ['.friends-chat-roster', '.friends-body', '.ig-chat-quicks'].map(selector => {
    const element = host.querySelector(selector);
    return [selector, element?.scrollTop || 0, element?.scrollLeft || 0];
  });
  host.replaceChildren(...content);
  const log = host.querySelector('[data-chat-log]');
  const same = log && previous?.dataset.chatLog === log.dataset.chatLog;
  if (log) log.scrollTop = follow || !same ? log.scrollHeight : position;
  for (const [selector, top, left] of scroll) {
    if (selector === '.ig-chat-quicks' && !same) continue;
    const el = host.querySelector(selector);
    if (el) { el.scrollTop = top; el.scrollLeft = left; }
  }
  if (!key || (log && !same && active?.matches('.ig-chat-input'))) return;
  const next = [...host.querySelectorAll('[' + key + ']')].find(el => el.getAttribute(key) === value);
  next?.focus({ preventScroll: true });
  if (start != null && next?.setSelectionRange) next.setSelectionRange(start, end);
}
