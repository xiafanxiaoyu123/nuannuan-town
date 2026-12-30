// 日历、小聚和场景读取同一张纪念墙。一天只记第一次完成，重玩不覆盖首作。
import { S, bus, save } from '../core/state.js';
import { gameDayKey } from '../core/gametime.js';
import { festivalAt } from './effects.js';

const record = value => value && typeof value === 'object' && !Array.isArray(value);

export function festivalCompleted(kind) {
  const f = S.live?.fun;
  return f?.day === gameDayKey() && f.used?.['festival:' + kind] === 1;
}

export function festivalKeep(kind) {
  const item = S.live?.fun?.wall?.[kind];
  return record(item) ? item : null;
}

export function festivalAlbum(kind) {
  const items = S.live?.fun?.album?.[kind];
  if (Array.isArray(items)) {
    const recent = items.slice(-3).filter(record);
    if (recent.length) return recent;
  }
  const first = festivalKeep(kind);
  return first ? [first] : [];
}

export function finishFestival(kind, day, source, keeps = null) {
  if (source !== S || day !== gameDayKey() || festivalAt()?.id !== kind) return false;
  const f = S.live.fun;
  if (f.day !== day) { f.day = day; f.used = {}; f.capsule = 0; }
  if (f.used['festival:' + kind] === 1) return false;
  f.used['festival:' + kind] = 1;
  if (record(keeps)) {
    const recent = festivalAlbum(kind);
    if (!record(f.wall)) f.wall = {};
    if (!record(f.album)) f.album = {};
    f.wall[kind] = { ...keeps, day };
    f.album[kind] = [...recent, { ...keeps, day }].slice(-3);
  }
  save();
  bus.emit('festivalMemory', kind);
  return true;
}
