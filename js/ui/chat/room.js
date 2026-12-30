import { app } from '../../core/app.js';
import { account } from '../../core/account.js';
import { S } from '../../core/state.js';
import { canMeet } from '../../live/story-meetups.js';

const sessions = new WeakMap();
let serial = 0;

function id(instance) {
  if (!instance) return '';
  if (!sessions.has(instance)) sessions.set(instance, ++serial);
  return sessions.get(instance);
}

// 做客限一位访客，只有还在等人的主人可以把房号展示给好友。
export function invitableRoom(game, room = account.activeRoom) {
  if (!room || room.lan || !/^\d{6}$/.test(String(room.code || ''))) return null;
  if (room.kind !== 'visit') return room;
  const session = game.visitSession, mp = session?.mp;
  if (session?.mode !== 'hosting' || session.lanMode || !mp || mp.peer || mp.handshakeDone) return null;
  return String(mp.roomCode) === String(room.code) ? room : null;
}

export function roomChannel(game) {
  const view = app.view, visit = game.visitSession, room = account.activeRoom;
  if (typeof view?.sendChat === 'function') {
    const local = !view.net || view.net.local && !view.net.lan;
    return { key: 'dye:' + id(view), kind: 'dye', name: '奇想染坊', local,
      note: local ? '本机 · 对局气泡' : '本局伙伴可见', send: text => view.sendChat(text) };
  }
  if (visit && ['hosting', 'joining', 'visiting'].includes(visit.mode)) {
    const host = visit.mode === 'hosting', connected = !!visit.mp?.peer && (host || visit.mode === 'visiting');
    const peer = connected && (visit.mp.peer.name || visit.mp.peer.username);
    return { key: 'visit:' + visit._generation + ':' + id(visit.mp), kind: 'visit', blocked: !connected,
      name: host ? '在我家后院' : '联机做客', note: connected ? (peer ? peer + ' 可见' : '做客双方可见') : '等待另一位玩家连入',
      send: text => visit.sendChat(text) };
  }
  if (room) {
    return { key: [room.kind, room.shop, room.code].join(':'), kind: room.kind, shop: room.shop, code: room.code,
      name: room.label || '联机房间', note: '房间 ' + room.code + ' · 伙伴可见',
      blocked: typeof room.sendChat !== 'function', send: text => room.sendChat(text) };
  }
  if (typeof view?.net?.chat === 'function' && view.net.active) {
    return { key: 'shop:' + id(view.net), kind: 'shop', name: '双人开店', note: '本局搭档可见',
      send: text => view.net.chat(text) };
  }
  const town = view === game.town, park = !!view?.hubPlayer?.root;
  return { key: park ? 'park:' + id(view) : 'town:' + (game.town?.zone || 'town'), kind: 'town', local: true, town,
    name: park ? '海湾漫步' : '附近闲聊', note: '本机 · 仅自己可见', blocked: !town && !park };
}

function distance(town, npc) {
  const point = npc.ch?.root?.position;
  if (!point || (npc.zone || 'town') !== town.zone) return Infinity;
  return Math.hypot(point.x - town.pos.x, point.z - town.pos.z);
}

export function closestResident(game) {
  if (!canMeet(game) || game.town.zone !== 'town') return null;
  const { town } = game;
  let nearest = null, range = Infinity;
  for (const npc of town.npcs || []) {
    const d = distance(town, npc);
    if (!npc.def || d >= range) continue;
    nearest = npc;
    range = d;
  }
  return nearest && { npc: nearest, near: range < 5.2, name: nearest.def.name };
}

const HOBBIES = {
  man: '奶泡今天肯听话了，倒出来像一朵歪歪的云。', he: '刚绕过回收小铺，限时高价每五分钟换一轮。',
  xu: '刚看中一枚贝壳纽扣，等我把它画进样衣里。', shi: '等鱼转身，别急着下钩。',
  nuo: '我在画小镇剪报，头一页还差你的笑脸！', qi: '风吹过栏杆，给我留了半句旋律。'
};

function answer(npc, text, repeat) {
  const { def, rs } = npc;
  if (/帮忙|需要|委托|有什么事/.test(text)) {
    if (rs === 'offer') return '正有件事想拜托你，走近些，听我慢慢说。';
    if (rs === 'ready') return '你带来我要的东西了吗？到我跟前再一起核对吧。';
    return '手头的事还忙得过来，谢谢你呀。';
  }
  if (/在忙|做什么|在干/.test(text)) return HOBBIES[def.id] || def.lines?.[0] || def.hello;
  if (/拍照|合影/.test(text)) return '好啊，等我理一理头发。';
  if (/回见|再见|拜拜|晚安/.test(text)) return '回见！路上慢一些。';
  if (!repeat && !S.npc?.[def.id]?.t && def.hello) return def.hello;
  const lines = def.lines || [];
  return lines[repeat % lines.length] || HOBBIES[def.id] || def.hello;
}

export function nearbyReply(game, chat, text, current) {
  const neighbor = closestResident(game);
  if (!neighbor?.near) return;
  const { npc } = neighbor;
  const source = S;
  setTimeout(() => {
    if (!current() || S !== source || !canMeet(game) || !game.town.npcs.includes(npc) || distance(game.town, npc) >= 5.2) return;
    const count = chat.messages.filter(m => m.npcId === npc.def.id).length;
    const reply = answer(npc, text, count);
    if (!reply) return;
    game.ui.bubble({ name: npc.def.name, text: reply, tone: '#6fa58f', obj: npc.ch.root, life: 4.8, zone: game.town.zone });
    account.onRoomChat({ roomKind: 'town', npcId: npc.def.id, name: npc.def.name, text: reply, isSelf: false, at: Date.now() });
  }, 580);
}
