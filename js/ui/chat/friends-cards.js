import { h } from '../../core/util.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { npcIco } from '../../core/icons.js';
import { closestResident } from './room.js';
import { click, navigateButtonGrid } from '../components/actions.js';
import { portrait, previewMessage } from './messages.js';
import { svg } from '../components/svg.js';
import { panelArt } from '../components/panel-art.js';

export function friendAction(label, attr, value, perform, mode = '') {
  return h('button', { class: 'friend-action ' + mode, [attr]: value, onclick: click(e => {
    if (e.currentTarget.isConnected && !e.currentTarget.closest('[inert]')) perform();
  }) }, label);
}

export function guestFriends({ game, nearby, residents, visit, login }) {
  const neighbor = closestResident(game);
  const face = neighbor ? h('img', { class: 'friends-neighbor', src: npcIco(neighbor.npc.def.id), alt: '' }) : svg('chat');
  const text = neighbor ? neighbor.near ? neighbor.name + '就在附近' : '去找' + neighbor.name + '说说话' : '先和附近的人打个招呼';
  return h('div', { class: 'friend-welcome' },
    h('section', { class: 'friend-welcome-hero' }, h('div', { class: 'friend-welcome-art' }, panelArt('friend-near'), face), h('div', {}, h('span', {}, '本机 · 街坊来往'),
      h('h2', {}, text),
      h('p', {}, '走到居民身边，用短语或自己的话问候。闲聊只在本机显示。')),
      h('div', { class: 'friend-card-acts', onkeydown: navigateButtonGrid },
        friendAction('附近闲聊', 'data-friends-nearby', '', nearby, 'primary'),
        friendAction('居民手账', 'data-friends-residents', '', residents))),
    h('section', { class: 'friend-welcome-online' }, h('div', { class: 'friend-welcome-art' }, panelArt('friend-far')), h('div', {},
      h('h2', {}, LOCAL_PLAY ? '自由试玩档' : '和朋友相约'),
      h('p', {}, LOCAL_PLAY ? '好友私聊和做客使用正式存档。' : '登录后，用用户名添加好友。私聊、互送食盒，或用房间码串门。')),
      !LOCAL_PLAY && h('div', { class: 'friend-card-acts', onkeydown: navigateButtonGrid },
        friendAction('登录或注册', 'data-friends-login', '', login, 'accent'),
        friendAction('联机做客', 'data-friends-visit', '', visit))));
}

function card(person, label, actions, attr) {
  return h('article', { class: 'friend-card', [attr]: person.username },
    h('div', { class: 'friend-card-main' },
      h('span', { class: 'friend-avatar' }, portrait(person), person.online && h('i', { 'aria-label': '在线' })),
      h('div', { class: 'friend-info' }, h('div', { class: 'friend-name-row' },
        h('b', { title: person.username }, person.username),
        person.unreadCount > 0 && h('em', { class: 'ig-unread-count' }, person.unreadCount)),
        h('span', { title: label }, label))),
    h('div', { class: 'friend-card-acts', onkeydown: navigateButtonGrid }, actions));
}

export function friendList({ friends, search, nearby, chat, invite, join, remove, block, loading, issue }) {
  if (!friends.length) return h('div', { class: 'friends-body friends-list-empty' }, svg('mail'),
    h('h2', {}, loading ? '正在查找好友…' : issue || '用用户名和朋友结伴'),
    !loading && h('p', {}, '添加后，好友申请和联机邀请就能在这里查看。'),
    h('div', { class: 'friend-card-acts', onkeydown: navigateButtonGrid },
      friendAction('添加好友', 'data-friends-new', '', search, 'primary'),
      friendAction('附近闲聊', 'data-friends-nearby', '', nearby)));
  return h('div', { class: 'friends-body friends-list' }, friends.map(friend => {
    const id = friend.userId;
    const status = friend.online ? friend.statusText || '在线' : '离线';
    const preview = previewMessage(friend.lastMessage);
    return card(friend, preview ? status + ' · ' + preview : status,
      [friendAction('私聊', 'data-friend-chat', id, () => chat(id), 'primary'),
        friend.activeRoom && friendAction('加入', 'data-friend-join', id, () => join(friend.activeRoom), 'accent'),
        friendAction('邀请', 'data-friend-invite', id, () => invite(friend)),
        block && friendAction('屏蔽', 'data-friend-block', id, () => block(friend, true), 'muted'),
        friendAction('解除', 'data-friend-remove', id, () => remove(friend), 'muted')], 'data-friend-row');
  }));
}

function searchField(form, key, label, submitLabel, submit) {
  const input = h('input', {
    type: 'text', class: 'friends-search-input', ['data-friends-' + key + '-input']: '',
    maxLength: 32, value: form[key], placeholder: label, 'aria-label': label, autocomplete: 'off',
    onkeydown(e) {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (!input.value) { form.cancel(); return; }
      input.value = '';
      form[key] = '';
      if (key === 'search') submit();
    },
    oninput: e => { form[key] = e.currentTarget.value; },
    oncompositionstart: () => input.setAttribute('data-chat-composing', ''),
    oncompositionend: () => { input.removeAttribute('data-chat-composing'); form[key] = input.value; },
  });
  return h('div', { class: 'friends-search-bar' }, input,
    friendAction(submitLabel, 'data-friends-' + key + '-btn', '', submit, key === 'search' ? 'primary' : ''));
}

function searchUser(user, submit, respond) {
  const label = { friend: '已是好友', incoming: '对方已申请', outgoing: '申请已发出' }[user.relation];
  const action = user.relation === 'incoming'
    ? friendAction('同意申请', 'data-friend-accept', user.userId, () => respond(user, 'accept'), 'primary')
    : !label && friendAction('申请结伴', 'data-friend-add', user.username,
      () => submit({ userId: user.userId, username: user.username }), 'primary');
  return card(user, label || (user.online ? user.statusText || '在线' : '离线'), action, 'data-search-user');
}

export function requestsTab({ summary, form, search, submit, respond, blockContact }) {
  const incoming = summary.incoming, outgoing = summary.outgoing;
  return h('div', { class: 'friends-body friends-inbox' },
    h('section', { class: 'friends-search-fields' },
      searchField(form, 'search', '搜索用户名', form.loading ? '搜索中…' : '查找', search),
      searchField(form, 'direct', '完整用户名', '申请结伴', () => submit({ username: form.direct.trim() }))),
    form.last && h('h3', {}, '“' + form.last + '” · ' + (form.results.length ? '找到 ' + form.results.length + ' 位' : '没有找到，核对下用户名吧')),
    form.results.map(user => searchUser(user, submit, respond)),
    h('h3', {}, incoming.length ? '等我回复 · ' + incoming.length : '暂无待处理申请'),
    incoming.map(user => card(user, user.note || '想与你结伴', [
      friendAction('同意', 'data-friend-accept', user.userId, () => respond(user, 'accept'), 'primary'),
      summary.blocked && friendAction('屏蔽', 'data-friend-block', user.userId, () => blockContact(user,true), 'muted'),
      friendAction('忽略', 'data-friend-reject', user.userId, () => respond(user, 'reject'))], 'data-incoming-user')),
    outgoing.length > 0 && h('h3', {}, '已发出 · ' + outgoing.length),
    outgoing.map(user => card(user, '等对方回复', friendAction('撤回', 'data-friend-revoke', user.userId,
      () => respond(user, 'reject', true)), 'data-outgoing-user')),
    summary.blocked?.length > 0 && h('h3', {}, '已屏蔽 · ' + summary.blocked.length),
    summary.blocked?.map(user => card(user, '暂停好友联系', friendAction('解除屏蔽', 'data-friend-unblock', user.userId,
      () => blockContact(user,false)), 'data-blocked-user')));
}
