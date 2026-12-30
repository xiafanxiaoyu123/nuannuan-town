import { DECO } from './furniture.js';
import { ROOM_SETS } from './home-themes.js';

export const roomSetKey = set => 'room:' + set.id;
export const trackedRoomSet = state => ROOM_SETS.find(set => roomSetKey(set) === state.settings?.track);
export function roomForZone(state, zone) {
  const set = trackedRoomSet(state);
  return set?.zone === zone ? set : null;
}

// 海风岛可以同时摆室内家具和庭院家具，旧岛上的成套进度照常计入。每种只算一次。
export function roomPlacements(state) {
  const island = (state.buildPlaced || []).map(p => p.id);
  const combined = area => new Set(island.concat((area || []).map(p => p.id)));
  return { house: combined(state.placedIn), home: combined(state.placed) };
}

export function roomSetActive(set, placed) {
  return set.items.every(id => placed[set.zone].has(id));
}

export function roomProgress(state, set, free = false, placed = roomPlacements(state)) {
  const pieces = set.items.map(id => {
    const def = DECO[id], installed = placed[set.zone].has(id);
    const stock = state.decor?.[id] || 0;
    return { def, installed, stock, cost: free || installed || stock > 0 ? 0 : def.price };
  });
  const left = pieces.filter(p => !p.installed).sort((a, b) => a.cost - b.cost);
  const cost = left.reduce((sum, item) => sum + item.cost, 0);
  const furnishing = left.reduce((sum, item) => sum + item.def.beauty, 0);
  // 一盏落地灯能同时补全书桌和卧室。按摆齐后的实际差值预估，避免漏报另一套的加分。
  const completes = other => other.zone === set.zone && !roomSetActive(other, placed)
    && other.items.every(id => placed[other.zone].has(id) || set.items.includes(id));
  const bonus = left.length ? ROOM_SETS.filter(completes).reduce((sum, other) => sum + other.bonus, 0) : 0;
  const next = left[0];
  return {
    set, pieces, next, cost, have: pieces.length - left.length, done: !left.length,
    gain: furnishing + bonus, bonus,
    gap: Math.max(0, cost - state.coins), short: next ? Math.max(0, next.cost - state.coins) : 0,
  };
}

export function roomCollection(state, free = false) {
  const placed = roomPlacements(state);
  return ROOM_SETS.map(set => roomProgress(state, set, free, placed));
}

export function suggestRoom(rooms, points = 0) {
  if (points > 0) {
    // 先找能一步达到目标的低预算方案。多套才够时，按每点美化的花费排序，优先用库存。
    const costPerPoint = room => room.cost / Math.min(points, room.gain);
    const available = rooms.filter(room => !room.done && !room.short);
    const finish = available.filter(room => room.gain >= points && !room.gap);
    const choices = finish.length ? finish : available;
    if (choices.length) return choices.sort((a, b) => costPerPoint(a) - costPerPoint(b) || b.have - a.have || a.cost - b.cost)[0];
  }
  return rooms.filter(item => !item.done).sort((a, b) =>
    a.short - b.short || b.have - a.have || a.cost - b.cost)[0];
}
