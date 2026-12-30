// 仅当前做客会话共享室内。访客在存档锁内重建家具，绝不调用会退还物品的装修载入流程。
import { S } from '../../core/state.js';
import { h } from '../../core/util.js';
import { DECO } from '../../data.js';
import { buildSnapshot, SNAPSHOT_MAX_BYTES } from '../../net/mp-protocol.js';
import { housePlan } from '../../world/house-plan.js';
import { navigateButtonGrid } from '../../ui/components/actions.js';

export function rebuildVisitHome(town, room) {
  // 房型变化时，房间尺寸更新会立即读取地板和隔断，须先换成同一房型的数据。
  S.placedIn = room?.placedIn || [];
  S.floorIn = room?.floorIn || {};
  S.wallsIn = room?.wallsIn || [];
  town.rebuildYard(false);
  town.rebuildHouse();
  town.decors.home.rebuildObjects(S.placed, S.floor, []);
  town.decors.house?.rebuildObjects(S.placedIn, S.floorIn, S.wallsIn);
}

export function sameVisitArea(session) {
  // v2 位姿已包含世界坐标，室内与后院在不同的坐标区间，旧端仍按原消息收发。
  const plan = housePlan(S.house);
  const x = session.peerPose?.x;
  const inside = x >= plan.x0 && x <= plan.x0 + plan.cols;
  return session.town.zone === (inside ? 'house' : 'home');
}

export function receiveVisitRoom(session, snap) {
  if (snap.house !== S.house) throw new Error('小屋等级已变化');
  const next = session.delivery.roomFor(snap);
  if (JSON.stringify(next) === JSON.stringify(session._interior)) return;
  if (session.town.zone === 'house') moveVisitPlayer(session, 'home');
  session.town.decors.house.rebuildObjects(next?.placedIn || [], next?.floorIn || {}, next?.wallsIn || []);
  session._interior = next;
  session._interactPanel?.refreshInterior();
  session._panelRefresh?.();
  session._syncBanner();
  session._visitHint(next ? '主人开放了小屋，在「互动」里选「进屋参观」。' : '主人收起了小屋，可以继续逛后院。', { life: 4000 });
}

export function sendVisitSnapshot(session, { close = false } = {}) {
  const { mp, delivery } = session;
  if (session.mode !== 'hosting' || !mp?.handshakeDone || mp.role !== 'host') return false;
  const snap = buildSnapshot(S, DECO, session._interior);
  if (session._interior && !snap.interior) {
    session.ui.toast('小屋布置已变化，正在结束做客。', { kind: 'warn' });
    void session.leave('小屋布置已变化');
    return false;
  }
  const rev = delivery.begin();
  if (close) mp.hideRoom(rev);
  if (mp.sendSnapshot({ ...snap, rev })) return true;
  if (session.mp === mp && session.mode === 'hosting') {
    session.ui.toast('未能发出家园布置，正在结束做客。', { kind: 'warn' });
    void session.leave('传输失败');
  }
  return false;
}

function deliveryNote(session) {
  const area = session._interior ? '后院和小屋' : '仅后院';
  switch (session.delivery.status) {
    case 'sending': return `${area} · 正在发送布置`;
    case 'waiting': return `${area} · 已发出，等待对方加载`;
    case 'confirmed': return `${area} · 朋友那边已加载`;
    case 'unconfirmed':
      if (session.delivery.legacyVisit && !session._memo?.peer) return `${area} · 旧版可能没有回执。朋友打招呼或点赞后会留下来访记录。`;
      return `${area} · 暂无回执，可询问朋友或再发一次。`;
    default: return '朋友正在连接，暂时只开放后院。';
  }
}

// 两端即使同时进门、还没收到对方新坐标，也约定由访客让出门口。
// 沿短路径逐段查碰撞，不跨过家具或隔断；过道太窄则保留导航找到的安全落点。
const ENTRY_STEPS = [[-1.5, 1], [1.8, 0], [-1.8, 0], [0, 1.8], [-1, 0], [1, 0]];

export function separateVisitPlayers(session) {
  if (!session.avatar) return;
  const { town, peerPose } = session;
  const { x, z } = town.pos;
  const peer = peerPose && sameVisitArea(session) ? peerPose : null;
  if (peer ? Math.hypot(x - peer.x, z - peer.z) >= 1.35 : session.mode !== 'visiting') return;
  const step = ENTRY_STEPS.find(([dx, dz]) => {
    if (peer && Math.hypot(x + dx - peer.x, z + dz - peer.z) < .95) return false;
    for (let i = 1; i <= 9; i++) {
      if (town.blocked(x + dx * i / 9, z + dz * i / 9, .36)) return false;
    }
    return true;
  });
  if (!step) return;
  const [dx, dz] = step;
  town.pos.x += dx;
  town.pos.z += dz;
  town.momo.root.position.x += dx;
  town.momo.root.position.z += dz;
}

function moveVisitPlayer(session, zone) {
  if (session._photoOn) session.stopJointPhoto();
  const town = session.town;
  // 访客的常规传送仍只允许回院，进屋只能从已获准的做客面板触发。
  const setZone = session._savedSetZone || town.setZone;
  if (setZone.call(town, zone) === false) throw new Error('当前无法切换场景');
  separateVisitPlayers(session);
  session._visitHint();
  session._updateAvatar(0);
  session._syncBanner();
}

function toggleSharing(session) {
  if (session.mode !== 'hosting' || session.mp?.role !== 'host') return;
  const opening = !session._interior;
  if (opening) {
    const snapshot = buildSnapshot(S, DECO, S);
    if (!snapshot.interior) return session.ui.toast('这间小屋的布置暂时无法共享。', { kind: 'warn' });
    // 给后续添加的四处路线标记预留空间，超限时保留原来的后院会话。
    if (new TextEncoder().encode(JSON.stringify(snapshot)).length > SNAPSHOT_MAX_BYTES - 512) {
      return session.ui.toast('家园布置太多，暂时只能参观后院。', { kind: 'warn' });
    }
    session._interior = snapshot.interior;
  } else {
    if (session.town.zone === 'house') moveVisitPlayer(session, 'home');
    session._interior = null;
  }
  if (!sendVisitSnapshot(session, { close: !opening })) return;
  session._syncBanner();
  session._visitHint(opening ? '正在分享小屋，等朋友那边加载好再进屋。' : '本地已收起小屋，正在通知朋友回院。');
}

export function visitRoomControls(session, { action, exit, note }) {
  const owner = session.mode === 'hosting';
  const row = h('div', { class: 'visit-interior', onkeydown: navigateButtonGrid });
  const change = fn => exit(() => {
    if (session.game.busy || session.town.photoOn || session.town.decor?.active) {
      session.ui.toast('请先结束当前操作。'); return;
    }
    try { fn(); }
    catch { session.ui.toast('小屋加载失败，正在结束做客。', { kind: 'warn' }); void session.leave('小屋加载失败'); }
  });
  const progress = h('p', { role: 'status', class: 'visit-note', 'data-visit-delivery': '' });
  const retry = owner && action('再发一次', 'data-visit-resend', '', change(() => {
    if (session.delivery.status !== 'unconfirmed') return;
    sendVisitSnapshot(session, { close: !session._interior });
  }));
  const sync = () => {
    if (!owner) return;
    progress.textContent = deliveryNote(session);
    if (session.delivery.status === 'unconfirmed') row.append(retry);
    else if (retry.isConnected) {
      if (document.activeElement === retry) row.querySelector('[data-visit-share-house]')?.focus({ preventScroll: true });
      retry.remove();
    }
  };
  const refresh = () => {
    const inside = session.town.zone === 'house';
    const description = owner ? '只在这次做客中展示家具、地板和隔断，不分享照片与自定义内容。'
      : session._interior ? '可以自由走动、看布置，不能移动或带走家具。' : '等主人开放小屋后，就可以进屋参观了。';
    const focused = row.contains(document.activeElement);
    row.replaceChildren(note(description));
    if (owner) row.append(progress, action(session._interior ? '收起小屋' : '开放小屋', 'data-visit-share-house', '', change(() => toggleSharing(session))));
    if (session._interior) row.append(action(inside ? '回到后院' : '进屋参观', 'data-visit-enter-house', '', change(() => {
      if (session._interior) moveVisitPlayer(session, inside ? 'home' : 'house');
    })));
    sync();
    if (focused) (row.querySelector('button') || session._interactPanel?.content.querySelector('[data-visit-gesture]'))?.focus();
  };
  refresh();
  return { row, refresh, sync };
}
