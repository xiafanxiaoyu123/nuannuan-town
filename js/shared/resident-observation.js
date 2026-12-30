import { FISH } from './fish-catalog.js';
import { fishingOutcomeError } from './fishing-journal.js';
import { fishConditions, WATER_LAYERS } from './fish-conditions.js';
import { FESTIVALS } from './festival-calendar.js';
import { SHI_QUESTIONS, shiBadge, shiCompare, shiDish, shiEcology, shiRhythm, shiAdvice } from './resident-slices.js';

const byId = new Map(FISH.map(f => [f.id, f]));
const recent = list => Array.isArray(list) ? list.filter(note => note && typeof note.day === 'string' && !fishingOutcomeError(note.catch)).slice(0, 7) : [];
const sameSample = (a, b) => a?.day === b?.day && !!a?.catch && !!b?.catch &&
  Object.keys(a.catch).every(key => a.catch[key] === b.catch[key]);
const seconds = v => (v / 1000).toFixed(1);
// 可回看最近七条，整理的先后顺序由玩家决定。重复保护跟随原鱼讯窗口，不能只看观察册首条。
function studiedDays(box, notes, source) {
  const seen = new Set(Array.isArray(box.studiedDays) ? box.studiedDays : []);
  return source.filter(item => seen.has(item.day) || notes.some(note => sameSample(note, item))).map(item => item.day);
}

export function observationQuestions(note) {
  if (!note || fishingOutcomeError(note.catch)) return [];
  const fish = byId.get(note.catch.fishId);
  const rule = fishConditions(fish);
  const motion = [...new Set(FISH.map(f => fishConditions(f).motion))];
  const seasons = ['不用等节庆', ...FESTIVALS.map(f => f.name)];
  const answers = {
    motion: [rule.motion, motion, rule.tip],
    rare: [note.catch.treasureSeen ? '遇到了' : '没遇到', ['遇到了', '没遇到'],
      note.catch.treasureGot ? '还把宝箱带回来了。' : note.catch.decision === 'skip' ? '当时你选择了专心收鱼。' : '收线见闻里能回看这一竿。'],
    water: [rule.where, Object.values(WATER_LAYERS), '下次可以留意' + rule.lead + '。'],
    season: [rule.festival || seasons[0], seasons, rule.festival ? rule.lead : '平常出航也能遇见它。'],
  };
  return SHI_QUESTIONS.map(q => {
    const [correct, choices, reason] = answers[q.id];
    return { ...q, correct, choices, reason };
  });
}

export function observationView(box, history, activeFestival) {
  const notes = recent(box.notes);
  const source = recent(history);
  const seen = studiedDays(box, notes, source);
  const samples = source.map(note => ({
    ...note, name: byId.get(note.catch.fishId).name, time: seconds(note.catch.reelMs),
    studied: seen.includes(note.day),
  }));
  const study = notes.map(n => ({
    ...n, fishName: byId.get(n.catch.fishId).name, time: seconds(n.catch.reelMs),
    tier: shiEcology(byId.get(n.catch.fishId)).tier,
  }));
  const latest = study[0]?.catch;
  const compare = n => n && { ...n.catch, fishName: n.fishName };
  const total = Math.max(notes.length, Number.isSafeInteger(box.total) ? box.total : 0);
  const selected = byId.get(box.track);
  const track = selected && { ...fishConditions(selected, activeFestival), id: selected.id, name: selected.name };
  return {
    kind: 'fish', study, total, samples, badge: shiBadge(total), track, fishes: FISH, questions: SHI_QUESTIONS,
    rhythm: latest && shiRhythm(latest), advice: latest && shiAdvice(latest),
    compare: shiCompare(compare(study[1]), compare(study[0])), dish: latest && shiDish(latest.fishId),
  };
}

export function editObservation(box, action, history) {
  if (action.type === 'track') {
    const fish = byId.get(action.id);
    if (!fish) return { ok: false, reason: 'track', message: '图鉴里还没有这种鱼。' };
    const removing = box.track === fish.id;
    box.track = removing ? '' : fish.id;
    return { ok: true, message: removing ? '已取消关注。' : '下次留意' + fish.name + '。' };
  }
  if (action.type !== 'study') return { ok: false, reason: 'action', message: '请选择鱼种或整理样本。' };
  const source = recent(history);
  const note = action.day ? source.find(row => row.day === action.day) : source[0];
  if (!note || action.sample && !sameSample(note, action.sample)) {
    return { ok: false, reason: 'stale', message: '这条鱼讯已变化，请从已交付的见闻里重新选择。' };
  }
  const notes = recent(box.notes);
  const seen = studiedDays(box, notes, source);
  if (seen.includes(note.day)) return { ok: false, reason: 'duplicate', message: '这一竿已经整理过了。' };
  const fish = byId.get(note.catch.fishId);
  const entry = {
    day: note.day, fishId: fish.id, tier: shiEcology(fish).tier,
    time: seconds(note.catch.reelMs), catch: { ...note.catch },
  };
  box.notes = [entry, ...notes].slice(0, 7);
  box.studiedDays = [note.day, ...seen].slice(0, 7);
  box.total = Math.min(999999, Math.max(notes.length, Number.isSafeInteger(box.total) ? box.total : 0) + 1);
  return { ok: true, message: note.day + '的' + fish.name + '已贴进观察册。' };
}
