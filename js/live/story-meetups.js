// 只设置 HUD 临时路标，走到身边后仍由玩家决定要不要说话。
import { RESIDENT_GREETING_RADIUS, residentPromptId } from '../shared/residents.js';
import { app } from '../core/app.js';
import { S, visitLocked } from '../core/state.js';

export function canMeet(game) {
  const town = game?.town;
  return !!town && app.view === town && !game.busy && !town.decor?.active && !town.photoOn && !visitLocked();
}

export function guideToPerson(game, person, visitor = null) {
  const { town, ui } = game;
  if (!canMeet(game)) {
    ui.toast('回到自己的小镇再去找人吧。');
    return false;
  }
  const resident = visitor ? null : town.npcs?.find(n => n.def.id === person.id);
  const point = visitor ? town.inter?.find(p => p.id === person.id) : resident?.ch.root.position;
  if (!point) {
    ui.toast('现在找不到这位伙伴，过一会儿再来看看。');
    return false;
  }
  // 居民会走动，来访者也可能回家。点击前读最新坐标，换区时仍走门口。
  const marker = {
    source: S, track: S.settings.track, where: person.name, manual: true,
    visitorId: visitor ? person.id : null, npcId: resident ? person.id : null,
    radius: resident ? RESIDENT_GREETING_RADIUS : point.r || 2.1, reach: 1.15,
    get zone() { return visitor?.zone || point.zone || 'town'; },
    get x() { return point.x; },
    get z() { return point.z; },
  };
  const near = town.zone === marker.zone && Math.hypot(town.pos.x - point.x, town.pos.z - point.z) < marker.radius;
  if (resident) town.arrivedAt = near ? residentPromptId(person.id) : null;
  ui._tempGuide = near ? null : marker;
  ui.toast(near ? `${person.name}就在附近，靠近后点交互按钮。` : `点路标去找${person.name}，到了再打招呼。`);
  return true;
}
