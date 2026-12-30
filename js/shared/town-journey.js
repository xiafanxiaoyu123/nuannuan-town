// 前十个体验可以交错完成。quest 仍是旧存档的连续进度，只记录超过游标、已经结算的零散站点。
import { QUESTS, SYSTEM_GUIDES } from './progression.js';
import { CLOTHES } from './clothing.js';
import { SHOPS } from './shops.js';

export const JOURNEY_ROUTES = Object.freeze([
  { id:'street', name:'初次营业', art:'bread', goals:['q1','q8','q9'], line:'煮咖啡、包花束，再缝一件新衣。' },
  { id:'garden', name:'我的菜园', art:'picnic', goals:['q2','q3','q4','q5'], line:'从一颗种子到小铺的第一笔收入。' },
  { id:'shore', name:'海边来信', art:'tide', goals:['q9b'], line:'去栈桥抛出第一竿，听听海浪的声音。' },
  { id:'home', name:'安家小屋', art:'dawn', goals:['q6','q7'], line:'给自己挑身衣服，再把屋里收拾得暖和些。' },
]);

export const OPEN_LESSONS = JOURNEY_ROUTES.reduce((sum,r) => sum + r.goals.length, 0);
export const lessonKey = id => 'guide_' + id;
export const lessonDone = (state, index) => index >= 0 && index < QUESTS.length
  && (index < state.quest || (index < OPEN_LESSONS && state.stats?.[lessonKey(QUESTS[index].id)] === 1));

export function journeyArchiveError(state) {
  const stats = state?.stats;
  if (!stats || typeof stats !== 'object') return '';
  for (const key of Object.keys(stats)) {
    if (!key.startsWith('guide_q')) continue;
    const index = QUESTS.findIndex(q => key === lessonKey(q.id)), q = QUESTS[index];
    if (!q || index >= OPEN_LESSONS || stats[key] !== 1) return '站点标记无效';
    if (!Number.isInteger(state.quest) || state.quest < 0 || state.quest >= index) return '已结算的连续站点不能重复登记';
    if (!Number.isFinite(stats[q.stat]) || stats[q.stat] < q.need) return '站点缺少完成记录';
  }
  return '';
}

export function stationProgress(state) {
  const lights = QUESTS.map((_, index) => lessonDone(state, index));
  return {
    count: lights.filter(Boolean).length, lights,
    encores: SYSTEM_GUIDES.filter(item => state.stats?.[lessonKey(item.id)]).length,
  };
}

const paidShelf = CLOTHES.filter(item => !item.only && item.price > 0);
function shelfComplete(state) {
  if (state.owned?.length < paidShelf.length) return false;
  const owned = new Set(state.owned);
  return paidShelf.length > 0 && paidShelf.every(item => owned.has(item.id));
}

// 旧档有成品、无行为计数。仅当游标来到此站时按实物补结，不伪造消费或超前收据。
export function existingLessonCredit(state, lesson) {
  if (lesson !== QUESTS[state.quest]) return '';
  if (lesson.id === 'q6' && shelfComplete(state)) return '搭配小屋的在售服饰已集齐';
  if (lesson.id === 'q10' && Object.keys(SHOPS).some(id => state.shops?.[id]?.lv > 1)) return '已有升级过的店铺';
  return '';
}

export function routeLessons(state, route) {
  const list = route.goals.map(id => {
    const index = QUESTS.findIndex(item => item.id === id);
    return { ...QUESTS[index], index, done:lessonDone(state, index) };
  });
  const full = list.find(item => item.id === 'q6' && !item.done && state.quest < item.index);
  if (!full || !shelfComplete(state)) return list;
  // 保留 q6 的站点身份和真实灯数。先指向还能做的家具站，随后补齐前面的灯。
  full.catchUp = state.quest;
  full.text = '在售服饰已齐，先' + QUESTS[state.quest].text;
  full.where = QUESTS[state.quest].where;
  return [...list.filter(item => item !== full), full];
}

export function guidedLesson(state) {
  const track = state.settings?.track;
  const route = JOURNEY_ROUTES.find(row => track === 'guide:' + row.id);
  const selected = route && routeLessons(state, route).find(item => !item.done);
  const index = selected?.catchUp ?? selected?.index ?? state.quest;
  const lesson = QUESTS[index];
  if (!lesson) return null;
  return { ...lesson, index, route:selected ? route.id : '', count:stationProgress(state).count };
}
