import { gameDate } from './calendar.js';
import { BREADS, unlockedBreads } from './bakery-menu.js';
import {
  MAN_DRILLS, MAN_RECIPE_STORIES, manAdvice, manBakeCard, manBreadFor, manDrillFor, manLine,
  manProgress, manTeaRequest,
} from './resident-slices.js';

const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const byId = new Map(BREADS.map(b => [b.id, b]));
const bakeKinds = new Set(['raw', 'good', 'over', 'burnt']);
const guestKinds = new Set(['hot', 'cold', 'lost']);

export function bakingLesson(state) {
  const box = state.live?.residents?.slices?.man;
  const day = gameDate(state.gday).key;
  const picked = box?.day === day && MAN_DRILLS.find(item => item.id === box.drill);
  const drill = picked || manDrillFor(day);
  const choices = unlockedBreads(state.shops?.bakery?.lv);
  const bread = manBreadFor(day, choices);
  return { day, drill, bread, reserved: picked?.id === 'bread' };
}

// 一天只保留一个有界摘要。炉中鼓风不会造成失败，实际出炉过火才打断连贯火候。
export function bakingSample(previous, day, kind, id) {
  const oven = bakeKinds.has(kind);
  if (oven ? !byId.has(id) : !guestKinds.has(kind)) return null;
  const same = previous?.day === day ? previous : {};
  const good = kind === 'good';
  const chain = good ? count(same.chain) + 1 : kind === 'burnt' || kind === 'over' ? 0 : count(same.chain);
  return {
    day, chain, bestChain: Math.max(chain, count(same.bestChain)),
    last: oven ? kind : same.last || null, lastBread: oven ? id : same.lastBread || null,
    perfectBread: good ? id : same.perfectBread || null,
    service: oven ? same.service || null : kind, hot: count(same.hot) + Number(kind === 'hot'),
  };
}

function bakeAdvice(lesson, sample, perfect) {
  if (lesson.drill.id === 'guest') {
    if (sample.service === 'lost') return '有客人等太久离开了。先查看耐心快用尽的订单，备齐后马上交付。';
    if (sample.service === 'cold') return '这单送到时已经凉了。看准订单，刚出炉就送到客人手上。';
    if (sample.service === 'hot') return '这单趁热送到了，下一单也先看客人在等什么。';
  }
  if (sample.last === 'burnt') return manAdvice({ burnt: 1 });
  if (sample.last === 'raw') return manAdvice({ raw: 1 });
  if (sample.last === 'over') return '这炉上色太深了。看准金色带的对勾，别等到提示「将焦」才出炉。';
  if (lesson.drill.id === 'bread' && sample.last === 'good') {
    const actual = byId.get(sample.lastBread);
    if (actual && actual.id !== lesson.bread.id) return actual.name + '的火候正好。今天点名的是' + lesson.bread.name + '，下次备烤记得选它。';
    if (actual) return actual.name + '品种和火候都对了，记下这一炉吧。';
  }
  if (lesson.drill.id === 'heat' && sample.last === 'good') {
    return sample.chain >= 3 ? '连着 ' + sample.chain + ' 份完美出炉，火候很稳。' : '已连着 ' + sample.chain + ' 份完美出炉，再稳住 ' + (3 - sample.chain) + ' 份。';
  }
  return manAdvice({ perfect });
}

function cardCount(card) {
  if (Number.isSafeInteger(card?.count)) return count(card.count);
  if (typeof card?.heat !== 'string') return 0;
  const old = /^金色区间(?: ×(\d+))?$/.exec(card.heat);
  return old ? Number(old[1] || 1) : 0;
}

export function bakingView(state, box, cards, perfect) {
  const lesson = bakingLesson(state), { day, drill, bread, reserved } = lesson;
  const { n } = gameDate(state.gday);
  const lastDay = n > 0 && gameDate(n - 1).key;
  const sameDay = box.lastBakeDay === day || cards.some(card => card.day === day);
  const adjacent = lastDay && (box.lastBakeDay === lastDay || cards.some(card => card.day === lastDay));
  const sample = box.today?.day === day ? box.today : {};
  const streak = sameDay || adjacent ? count(box.streak) : 0;
  const yesterday = lastDay && cards.find(card => card.day === lastDay);
  const stories = Array.isArray(box.stories) ? box.stories : [];
  const unlocked = MAN_RECIPE_STORIES.filter(story => count(box.streak) >= story.at || stories.includes(story.title));
  return {
    kind: 'bake', day, drill, drills: MAN_DRILLS, bread: bread.name, reserved, cards, perfect,
    previous: cardCount(yesterday), best: count(box.best), bestDay: String(box.bestDay || ''),
    recorded: perfect > 0 && cards.some(card => card.day === day && cardCount(card) >= perfect),
    sameDay, streak, stories: unlocked.map(story => story.title), story: unlocked.at(-1),
    advice: bakeAdvice(lesson, sample, perfect), line: manLine({ streak, last: box.lastResult }),
    progress: manProgress({ best: perfect, yesterday: cardCount(yesterday) || null }),
    actual: byId.get(sample.perfectBread)?.name || '完美出炉',
    bestChain: count(sample.bestChain), hot: count(sample.hot), tea: manTeaRequest(day),
  };
}

export function recordBakingCard(box, view, cap) {
  if (!view.perfect) return { ok: false, reason: 'bake', message: '今天还没有完美出炉的一份，先烤一炉再来记。' };
  if (view.recorded) return { ok: false, reason: 'recorded', message: '这一炉已经记下了。下次完美出炉后可以更新。' };
  const { day, perfect, actual } = view;
  const card = manBakeCard({ day, bread: actual, heat: '金色区间 ×' + perfect });
  const line = '今日完美 ×' + perfect + (actual !== '完美出炉' ? ' · 最近一份 ' + actual : '');
  box.cards = [{ ...card, day, count: perfect, line }, ...view.cards.filter(item => item.day !== day)].slice(0, cap);
  if (perfect > view.best) { box.best = perfect; box.bestDay = day; }
  box.streak = view.sameDay ? Math.max(1, view.streak) : view.streak + 1;
  box.lastBakeDay = day;
  box.lastResult = 'ok';
  box.stories = MAN_RECIPE_STORIES.filter(story => view.stories.includes(story.title) || box.streak >= story.at).map(story => story.title);
  return { ok: true, message: (view.sameDay ? '更新了' : '记下了') + '，' + line };
}
