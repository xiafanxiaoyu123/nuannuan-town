import { S, bus, save, visitLocked } from './state.js';
import { JOURNEY_ROUTES, OPEN_LESSONS, routeLessons } from '../shared/town-journey.js';
import { SYSTEM_GUIDES, QUESTS } from '../shared/progression.js';
import { ROOM_SETS } from '../shared/home-themes.js';
import { roomSetKey, roomPlacements, roomSetActive } from '../shared/room-resonance.js';

function availableStop(key) {
  const route = JOURNEY_ROUTES.find(item => 'guide:' + item.id === key);
  if (route) return routeLessons(S, route).some(q => !q.done);
  const side = SYSTEM_GUIDES.find(item => 'encore:' + item.id === key);
  if (side) return S.quest >= side.after && !S.stats['guide_' + side.id];
  const room = ROOM_SETS.find(set => roomSetKey(set) === key);
  if (room) return !roomSetActive(room, roomPlacements(S));
  return key === 'guide' && S.quest >= OPEN_LESSONS && !!QUESTS[S.quest];
}

// 跟随目标只改既有设置。完成与结算始终由 checkQuest 读取实际统计。
export function followJourney(source, key) {
  if (source !== S || visitLocked() || globalThis.__nuannuanDecorTransaction) return false;
  if (!availableStop(key)) return false;
  S.settings.track = key;
  S.settings.questOff = false;
  save();
  bus.emit('quest');
  return true;
}
