// 邮局只存当前阶段的必要凭据。拼图角度 → 接信时的计数 → 寄出日期，支线可同时推进。
import { POST_LETTERS } from './post-routes.js';
import { postPuzzle, validPostTurns } from './post-puzzle.js';

const routes = new Map();
POST_LETTERS.forEach((letter, chapter) => {
  for (const reply of letter.replies) routes.set(reply.id, { letter, chapter, reply });
});

const sent = record => record?.day !== undefined;
const completed = (records, chapter) => POST_LETTERS[chapter].replies.some(reply => sent(records[reply.id]));

export function postView(state, id) {
  const route = routes.get(id);
  if (!route) return null;
  const records = state.live?.postOffice?.records || {};
  const { chapter, reply } = route, entry = records[id];
  if (chapter && !completed(records, chapter - 1)) return { ...route, phase: 'locked' };
  if (sent(entry)) return { ...route, phase: 'sent', day: entry.day };
  if (!entry?.base) return { ...route, phase: entry ? 'sorting' : 'new', turns: entry?.turns };
  const goals = reply.goals.map((goal, i) => {
    const gained = (state.stats?.[goal.key] || 0) - entry.base[i];
    return { ...goal, cur: Math.min(goal.need, Math.max(0, gained)) };
  });
  const next = goals.find(goal => goal.cur < goal.need);
  return { ...route, goals, next, phase: next ? 'working' : 'ready' };
}

export function postSummary(state) {
  const book = state.live?.postOffice;
  const records = book?.records || {};
  const active = [], chapters = POST_LETTERS.map((_, i) => completed(records, i));
  let count = 0;
  for (const [id, record] of Object.entries(records)) {
    if (sent(record)) count++;
    else active.push(postView(state, id));
  }
  const selected = active.find(v => state.settings?.track === 'post:' + v.reply.id);
  const ready = active.filter(v => v.phase === 'ready');
  const next = chapters.indexOf(false);
  return {
    active, count, chapters, ready: ready.length,
    current: selected || ready[0] || active.at(-1),
    page: next < 0 ? chapters.length - 1 : next,
    featured: routes.get(book?.featured),
    total: routes.size,
  };
}

const recordObject = data => data && typeof data === 'object' && !Array.isArray(data);
const counter = n => Number.isSafeInteger(n) && n >= 0;

function entryValid(state, id, entry) {
  if (!recordObject(entry) || Object.keys(entry).length !== 1) return false;
  const { reply } = routes.get(id);
  if (sent(entry)) return counter(entry.day) && entry.day <= (state.gday || 0);
  if (entry.turns !== undefined) return validPostTurns(postPuzzle(reply), entry.turns);
  if (!Array.isArray(entry.base) || entry.base.length !== reply.goals.length) return false;
  return entry.base.every((value, i) => counter(value) && value <= (state.stats?.[reply.goals[i].key] || 0));
}

// 导入、客户端自动恢复、服务端校验共用，缺字段的旧存档在默认值合并时补齐。
export function postArchiveError(state) {
  const book = state.live?.postOffice;
  if (book === undefined) return '';
  if (!recordObject(book) || !recordObject(book.records) || typeof book.featured !== 'string') return '信匣格式不正确';
  if (Object.keys(book).some(key => key !== 'records' && key !== 'featured')) return '信匣字段不正确';
  for (const [id, entry] of Object.entries(book.records)) {
    const route = routes.get(id);
    if (!route || !entryValid(state, id, entry)) return '回信编号、邮路或进度不正确';
    if (route.chapter && !completed(book.records, route.chapter - 1)) return '尚未解锁这封来信';
  }
  if (book.featured && (!routes.has(book.featured) || !sent(book.records[book.featured]))) return '展出的回信还没有寄出';
  return '';
}
