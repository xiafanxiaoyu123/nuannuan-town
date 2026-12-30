// 进度仅在本人到达门前时才能修改。两张已完成的作品可重复换展，不发放道具。
import { S, bus, save, visitLocked } from './state.js';
import { defaultQuestLife } from '../shared/quest-slices.js';
import { cornerView, cornerSite, cornerInvitation } from '../shared/resident-corners.js';
import { swapPlaces } from '../shared/corner-designs.js';

export function atCorner(town, id) {
  const door = cornerSite(id)?.door;
  return !!door && town?.zone === 'town' && !!town.pos && Math.hypot(door.x - town.pos.x, door.z - town.pos.z) < door.radius;
}

export function applyCornerAction(source, town, view, action) {
  if (source !== S || visitLocked() || globalThis.__nuannuanDecorTransaction || town?.decor?.active || !atCorner(town, view?.id)) return false;
  const current = cornerView(S, view.id, view.style);
  if (!current || current.locked || current.done !== view.done || current.layout !== view.layout || current.shown !== view.shown) return false;
  const { id, style, layout, done } = current;
  let next;
  switch (action?.type) {
    case 'swap': next = swapPlaces(layout, action.a, action.b); break;
    case 'reset': next = current.initial; break;
    case 'place':
      if (!current.solved || current.shown === style) return false;
      next = 'built';
      break;
    default: return false;
  }
  if (next === layout || (done && next !== 'built')) return false;
  const life = S.live.questLife ||= defaultQuestLife();
  const record = cornerInvitation(life.req ||= defaultQuestLife().req, id, current.first);
  record[style] = next;
  if (next === 'built') {
    record.shown = style;
    if (S.settings.track === 'corner:' + id) S.settings.track = '';
  }
  save();
  if (next === 'built') {
    bus.emit('cornerChanged', id);
    bus.emit('quest');
  }
  return true;
}
