// 两次交付即可拿全一户的两张草图。旧档沿用该居民已完成的单数，时间线即使滚动也不会丢解锁。
import { CORNER_KITS, cornerClues } from './corner-designs.js';
import { HOMES } from './residents.js';

export const CORNER_STYLES = Object.freeze(['warm', 'own']);
export const CORNER_IDS = Object.freeze(Object.keys(CORNER_KITS));
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validStyle = style => CORNER_STYLES.includes(style);
const initialLayout = plan => plan.width === 2 ? '0123' : '012345';
const records = state => state?.live?.questLife?.req?.corners;
const completed = (state, id) => Math.max(0, state?.req?.[id]?.done || 0);

export function cornerSite(id) {
  if (!CORNER_IDS.includes(id)) return null;
  const h = HOMES[id], x = h.x + 1.07, z = h.z + 2.31;
  return { x, z, door: { x, z: z + 1.12, zone: 'town', atId: 'corner_' + id, radius: 1.5, reach: .7, manual: true, where: CORNER_KITS[id].name + '家门前' } };
}

export function cornerInvitation(req, id, choice) {
  const book = req.corners ||= {};
  if (!book[id]) book[id] = { first: validStyle(choice) ? choice : 'warm' };
  return book[id];
}

function firstStyle(state, id) {
  const saved = records(state)?.[id]?.first;
  if (validStyle(saved)) return saved;
  const timeline = state.live?.questLife?.req?.timeline;
  const legacy = Array.isArray(timeline) && timeline.find(row => row?.npc === id && validStyle(row.choice));
  return legacy?.choice || 'warm';
}

export function cornerProgress(state, id) {
  if (!CORNER_IDS.includes(id)) return null;
  const record = records(state)?.[id], first = firstStyle(state, id), count = completed(state, id);
  const unlocked = count > 1 ? [...CORNER_STYLES] : count === 1 ? [first] : [];
  const built = unlocked.filter(key => record?.[key] === 'built');
  const todo = unlocked.find(key => !built.includes(key));
  const shown = built.includes(record?.shown) ? record.shown : '';
  return { id, kit: CORNER_KITS[id], first, unlocked, built, todo, shown, count };
}

export function cornerView(state, id, style) {
  const progress = cornerProgress(state, id);
  if (!progress || !validStyle(style)) return null;
  const plan = progress.kit[style];
  const done = progress.built.includes(style), locked = !progress.unlocked.includes(style);
  const draft = records(state)?.[id]?.[style], initial = initialLayout(plan);
  const layout = done ? plan.layout : draft || initial;
  const clues = cornerClues(progress.kit, plan, layout);
  return { ...progress, plan, style, layout, initial, clues, solved: clues.every(c => c.match), done, locked };
}

export function streetProgress(state) {
  const homes = CORNER_IDS.map(id => cornerProgress(state, id));
  const opened = homes.filter(c => c.unlocked.length).length;
  const decorated = homes.filter(c => c.shown).length;
  const finished = homes.reduce((sum, c) => sum + c.built.length, 0);
  return { homes, opened, decorated, finished, complete: decorated === homes.length, total: homes.length * 2 };
}

function recordError(record, kit, count) {
  if (!object(record) || !validStyle(record.first) || Object.keys(record).some(k => !['first', 'shown', ...CORNER_STYLES].includes(k))) return '街坊草图字段损坏';
  if (!Number.isSafeInteger(count) || count < 1) return '没有这位居民的交付记录';
  let built = 0;
  for (const key of CORNER_STYLES) {
    if (!Object.hasOwn(record, key)) continue;
    if (key !== record.first && count < 2) return '第二张草图还未解锁';
    const value = record[key];
    if (value === 'built') { built++; continue; }
    const initial = initialLayout(kit[key]);
    if (typeof value !== 'string' || value.length !== initial.length || [...value].sort().join('') !== initial) return '架上物品重复或缺失';
  }
  if (!built) return Object.hasOwn(record, 'shown') ? '不能展示未完成的草图' : '';
  return !validStyle(record.shown) || record[record.shown] !== 'built' ? '橱窗没有对应的作品' : '';
}

export function cornerArchiveError(state) {
  const book = records(state);
  if (book === undefined) return '';
  if (!object(book)) return '缺少街坊档案';
  for (const [id, record] of Object.entries(book)) {
    if (!CORNER_IDS.includes(id)) return '陌生的橱窗住户';
    const error = recordError(record, CORNER_KITS[id], state.req?.[id]?.done);
    if (error) return error;
  }
  return '';
}
