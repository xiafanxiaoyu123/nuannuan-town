// 原六位居民的常驻活动。与旧委托/好友/剧情分账，不伪造原作角色内容。
import { S, bus, save, flushSave, getStat, styleBonus, checkAch } from '../core/state.js';
import { CLOTH, SETS, STYLES, SHOPS, CROP, FRUIT } from '../data.js';
import { FISH } from '../shared/fish-catalog.js';
import { createFishingJournal, fishingFocus, fishingOutcomeError, fishingJournalView } from '../shared/fishing-journal.js';
import { plotStage, plotRemain, treeInfo } from '../world/farm.js';
import { PROJECT } from './data.js';
import { RESIDENTS, residentById } from './people.js';
import { gameDate, gameDayKey } from '../core/gametime.js';
import { ACHS } from '../shared/progression.js';
import { LISTEN_DURATION_MS, performanceThemeFor, createPerformanceSession, advancePerformanceSession, respondPerformanceSession, performanceSessionView, performancePoem, performanceRevisit } from '../shared/resident-performance.js';
import { createFieldPlan, advanceFieldPlan, fieldworkView } from '../shared/resident-fieldwork.js';
import { observationView, editObservation } from '../shared/resident-observation.js';
import { festivalAtMonthDay } from '../shared/festival-calendar.js';
import { scrapbookView, editScrapbook } from '../shared/resident-scrapbook.js';
import { bakingSample, bakingView, recordBakingCard } from '../shared/resident-baking.js';
import * as SLICE from '../shared/resident-slices.js';

const DAY_STATS = ['plays', 'watered', 'harvested', 'fish_caught', 'npc_talk', 'reqs', 'bread_perfect', 'photos'];
const dayKey = gameDayKey; // 居民日常按小镇的日子算
const TASKS = {
  man: { title: '小满的试烤记录', intro: '不必抢着出炉。先把两份面包烤到金色区间，我帮你记下今天的手感。', steps: [{ key: 'bread_perfect', need: 2, text: '完美出炉两份面包' }], reward: { coins: 90 } },
  he: { title: '青禾的巡田手记', intro: '先看看哪块田渴了，再收一回成熟的作物或果子。照顾好它们，下一茬会更有盼头。', steps: [{ key: 'watered', need: 2, text: '完成两次浇水' }, { key: 'harvested', need: 1, text: '收获一次作物或果子' }], reward: { seed: 'tulip', n: 2, coins: 0 } },
  shi: { title: '石头的今日鱼讯', intro: '先钓两条。下次见面，聊聊今天的收获。', steps: [{ key: 'fish_caught', need: 2, text: '成功钓到两条鱼' }], reward: { coins: 70 } },
};
const TITLES = { xu: '阿絮的搭配点评', nuo: '小桃的穿搭剪报册', qi: '七弦的月下小演出' };
export const PERFORMANCE_SECONDS = LISTEN_DURATION_MS / 1000;
let performing = null, installed = false, emptyTarget = null;
let fishingTokens = new WeakMap(), fishingSequence = 0;
function activeFishingObservation(token) {
  if (!token || typeof token !== 'object') return null;
  const session = fishingTokens.get(token);
  if (!session || session.source !== S || session.day !== dayKey()) return null;
  const task = current().tasks.shi;
  return !task?.claimed && task?.journal?.id === session.id && task.journal.catches.length < 2 ? { session, task } : null;
}

function current() {
  const r = S.live.residents, day = dayKey();
  if (r.day !== day) {
    r.day = day; r.base = Object.fromEntries(DAY_STATS.map((key) => [key, getStat(key)])); r.tasks = {};
    save();
  }
  return r;
}
const delta = (key) => Math.max(0, getStat(key) - (current().base[key] || 0));
const night = () => S.clock >= 0.75 && S.clock < 0.95;
const outfitCopy = () => ({ ...S.outfit });
function wornSet() {
  const cats = ['hair', 'dress', 'shoes'], parts = cats.map((cat) => CLOTH[S.outfit[cat]]);
  if (!parts.every((c, i) => c && c.cat === cats[i] && S.owned.includes(c.id))) return null;
  const id = parts[0].set;
  return id && SETS[id] && parts.every((c) => c.set === id) ? id : null;
}
function fieldNotes() {
  const plots = S.placed.filter((p) => p.id === 'plot' || p.id === 'bigplot');
  let empty = 0, thirsty = 0, ripe = 0;
  for (const e of plots) {
    const p = S.farm[e.gx + ',' + e.gz];
    if (!p) { empty++; continue; }
    if (p.tree) { const t = treeInfo(p); if (t.ripe) ripe++; else if (t.thirsty) thirsty++; }
    else if (plotStage(p) >= 3) ripe++;
    else if (!p.watered) thirsty++;
  }
  return { plots: plots.length, empty, thirsty, ripe };
}
function fieldSnapshots() {
  return S.placed.filter(p => p.id === 'plot' || p.id === 'bigplot').map((e, index) => {
    const plotKey = e.gx + ',' + e.gz, p = S.farm[plotKey];
    let action = e.id === 'bigplot' ? 'plantTree' : 'plant', remain = 0;
    if (p?.tree) { const info = treeInfo(p); remain = info.remain; action = info.ripe ? 'pickFruit' : info.thirsty ? 'water' : 'wait'; }
    else if (p) { remain = plotRemain(p); action = plotStage(p) >= 3 ? 'harvest' : !p.watered ? 'water' : 'wait'; }
    let planting;
    if (!p) {
      const item = e.id === 'bigplot' ? FRUIT[S.sapling] || FRUIT.apple : CROP[S.seed] || CROP.radish;
      const free = e.id === 'plot' && (S.seeds[item.id] || 0) > 0, cost = free ? 0 : e.id === 'bigplot' ? item.price : item.seed;
      planting = { name: item.name + (e.id === 'bigplot' ? '树苗' : ''), free, cost, shortage: Math.max(0, cost - S.coins) };
    }
    return { plotKey, plotId: e.id, ordinal: index + 1, plantId: p?.tree || p?.crop || null, plantedAt: p?.t0 ?? null, action, remain, planting };
  });
}
function rememberEmptyTarget(force = false) {
  const task = S.live.residents.tasks.he, plan = task?.plan;
  if (!plan || task.claimed || plan.invalid || plan.route !== 'empty' || plan.phase !== 'active') { emptyTarget = null; return; }
  if (!force && emptyTarget?.source === S && emptyTarget.key === plan.target.plotKey && emptyTarget.plotId === plan.target.plotId) return;
  emptyTarget = { source: S, key: plan.target.plotKey, plotId: plan.target.plotId, entry: S.placed.find(e => e.id === plan.target.plotId && e.gx + ',' + e.gz === plan.target.plotKey) };
}
const activityFailure = (reason, message) => ({ ok: false, reason, message, note: message });
// 日常记录和已有奖励在同一份存档里提交，反馈必须排在落盘之后。
function commitActivity(change, reward = false) {
  const source = S, fields = ['live', 'coins', 'stats', 'ach', 'seeds'];
  const before = fields.map(key => ({ key, value: source[key], exists: Object.hasOwn(source, key) }));
  const draft = { live: { ...source.live, residents: JSON.parse(JSON.stringify(source.live.residents)) }, coins: source.coins, stats: { ...source.stats }, ach: { ...source.ach }, seeds: { ...source.seeds } };
  const result = change(draft); if (!result?.ok) return result;
  for (const key of fields) source[key] = draft[key];
  let saved = false;
  try { if (reward) checkAch(true); saved = flushSave(); } catch (_) { saved = false; }
  if (!saved) {
    for (const { key, value, exists } of before) { if (exists) source[key] = value; else delete source[key]; }
    return activityFailure('save', '这次记录还没有保存成功。可以释放设备空间或结束装修后，再试一次；反馈还没有领取。');
  }
  if (result.coins) bus.emit('coins', source.coins, result.coins, 'live');
  if (source === S && result.seed) bus.emit('seed', source.seed);
  const previousAch = before.find(x => x.key === 'ach')?.value;
  for (const a of ACHS) if (source === S && !previousAch?.[a.id] && source.ach[a.id]) bus.emit('ach', a);
  if (source === S) bus.emit('residentActivity');
  return result;
}
function applyActivityReward(draft, reward) {
  const coins = draft.coins + (reward.coins || 0), earned = (draft.stats.earned || 0) + (reward.coins || 0), activities = (draft.stats.resident_activities || 0) + 1;
  const seeds = reward.seed ? (draft.seeds[reward.seed] || 0) + reward.n : 0;
  if (![coins, earned, activities, seeds].every(n => Number.isSafeInteger(n) && n >= 0)) return false;
  draft.coins = coins; if (reward.coins) draft.stats.earned = earned;
  draft.stats.resident_activities = activities; if (reward.seed) draft.seeds[reward.seed] = seeds;
  return true;
}
function review() {
  const counts = Object.fromEntries(Object.keys(STYLES).map((key) => [key, 0]));
  for (const id of Object.values(S.outfit)) if (id !== 'a_none' && id !== 'b_none' && CLOTH[id]) counts[CLOTH[id].style]++;
  const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const shops = Object.values(SHOPS).filter((sh) => sh.id !== 'bakery' || S.live.project.phase >= PROJECT.phases.length).map((sh) => ({ id: sh.id, name: sh.name, pct: styleBonus(sh.id).pct }));
  const best = [...shops].sort((a, b) => b.pct - a.pct)[0], set = wornSet();
  const lines = [`这身以${STYLES[top].name}为主，${counts[top]}件单品在呼应同一种风格。`];
  if (best?.pct) lines.push(`若今天去${best.name}，现有服饰加成为 +${best.pct}%。`);
  else lines.push('混搭也有自己的意思，不必为了点评硬买一整套。');
  lines.push(set ? `发型、衣裙和鞋组成了「${SETS[set].name}」。` : '主件还不是同一套；喜欢混搭的话，也不用急着换。');
  return { counts, shops, set, outfit: outfitCopy(), lines };
}
function poem() {
  const counts = Object.fromEntries(DAY_STATS.map((key) => [key, delta(key)]));
  let lines;
  if (counts.harvested || counts.watered) lines = ['你把一滴水递给泥土，', '泥土把明天轻轻收好。', '月光不催促花开，', '也请你不必赶路。'];
  else if (counts.fish_caught) lines = ['浮漂把水面的光拨开，', '你把耐心留在岸边。', '今晚不必追赶星星，', '它们正沿着涟漪走来。'];
  else if (counts.plays) lines = ['灯火记下忙碌的脚步，', '晚风替你翻过一页。', '把今天的掌声收进口袋，', '明天再慢慢启程。'];
  else lines = ['还没写完的愿望，', '可以先放在月光下。', '没有赶路的这个晚上，', '也值得留下一首歌。'];
  return { day: dayKey(), counts, lines };
}

// ————————— 六位居民各自的小玩法：可选存档子表 live.residents.slices —————————
// 每位一个子对象，读取侧全部裁剪；旧档没有这个键时按空记录处理，不补键也不报错。
const SLICE_LIMIT = 12;
const sliceList = (value, cap = SLICE_LIMIT) => (Array.isArray(value) ? value.filter(x => x && typeof x === 'object').slice(0, cap) : []);
const sliceStrs = (value, cap = SLICE_LIMIT) => (Array.isArray(value) ? value.filter(x => typeof x === 'string').slice(0, cap) : []);
function sliceStore(create = false) {
  const residents = S.live?.residents;
  if (!residents) return {};
  if (!residents.slices || typeof residents.slices !== 'object' || Array.isArray(residents.slices)) {
    if (!create) return {};
    residents.slices = {};
  }
  return residents.slices;
}
function sliceOf(id, create = false) {
  const all = sliceStore(create);
  if (!all[id] || typeof all[id] !== 'object' || Array.isArray(all[id])) {
    if (!create) return null;
    all[id] = {};
  }
  return all[id];
}
function onBakeryAction({ source, kind, id }) {
  if (source !== S || !S.live?.residents) return;
  const previous = sliceOf('man')?.today;
  const sample = bakingSample(previous, dayKey(), kind, id);
  if (!sample) return;
  current();
  sliceOf('man', true).today = sample;
  save();
}
function sliceView(id) {
  const r = current(), s = sliceOf(id) || {}, day = r.day;
  if (id === 'man') return bakingView(S, s, sliceList(s.cards), delta('bread_perfect'));
  const plantLabel = pid => CROP[pid]?.name || FRUIT[pid]?.name || pid || '这块田';
  const actionLabel = act => ({ water: '需浇水', harvest: '已成熟', pickFruit: '可摘果', plant: '待播种', plantTree: '待种树', grow: '生长中' }[act] || act || '生长中');
  const styleLabel = st => STYLES[st]?.name || st || '';
  if (id === 'he') {
    const notes = sliceList(s.notes, 7);
    const cropCounts = Object.fromEntries(Object.entries(S.crops || {}).map(([k, v]) => [plantLabel(k), v]));
    return {
      kind: 'field', day, topics: SLICE.HE_TOPICS, theme: String(s.theme || 'season'),
      noteBook: notes, pinned: sliceStrs(s.pinned, 3), streak: Number(s.streak) || 0,
      pinnedToday: sliceStrs(s.pinned, 3).includes(day), noted: notes.some(note => note.day === day),
      beforeAfter: notes.length ? SLICE.heBeforeAfter(notes[0].before, notes[0].after) : SLICE.heBeforeAfter(null, null),
      kitchen: SLICE.heKitchenLink(cropCounts), revisit: SLICE.heRevisit(notes[0]), talk: SLICE.heThemeTalk(String(s.theme || 'season')),
      routes: SLICE.heTargets(fieldSnapshots()), diagnose: fieldSnapshots().map(snap => ({ ...snap, ...SLICE.heDiagnose({ name: plantLabel(snap.plantId), stage: snap.action === 'harvest' ? 3 : 1, thirsty: snap.action === 'water', tree: snap.action === 'pickFruit' || snap.action === 'plantTree', ripe: snap.action === 'pickFruit' }) })),
    };
  }
  if (id === 'xu') {
    const parts = Object.values(S.outfit).map(cid => CLOTH[cid]).filter(c => c && c.id !== 'a_none' && c.id !== 'b_none');
    const brief = SLICE.XU_BRIEFS.find(b => b.id === s.brief) || SLICE.xuBriefFor(day);
    const notes = sliceList(s.notes, 7), last = notes[0] || null;
    const stage = SLICE.xuStage(notes.length);
    const observation = SLICE.xuObserve({ items: parts, brief });
    const taste = SLICE.xuTaste(parts);
    return {
      kind: 'styling', day, brief, briefs: SLICE.XU_BRIEFS, stage, stages: SLICE.XU_STAGES, notes,
      observation, taste, compare: last ? SLICE.xuCompare({ ...last, top: styleLabel(last.top || last.score) }, { ...observation, top: styleLabel(observation.top) }) : SLICE.xuCompare(null, null),
      noted: !!last && last.day === day && last.theme === brief.theme && last.color === observation.color && last.material === observation.material
        && (last.top || last.score) === (styleLabel(observation.top) || ''),
      alternatives: SLICE.xuAlternatives(S.owned.map(cid => CLOTH[cid]).filter(Boolean), parts[0]?.style || ''),
      open: SLICE.xuScore({ items: parts, brief }),
    };
  }
  if (id === 'shi') return observationView(s, r.fishingNotes, festivalAtMonthDay(gameDate().md)?.id);
  if (id === 'nuo') {
    const counts = Object.fromEntries(['plays', 'harvested', 'watered', 'fish_caught', 'photos'].map(key =>
      [key, Number.isFinite(r.base?.[key]) ? delta(key) : 0]));
    return scrapbookView(S, s, day, counts);
  }
  const theme = SLICE.qiMelodyFor({ theme: String(s.theme || 'quiet'), festival: false });
  const poems = sliceList(r.poems, 7);
  return {
    kind: 'poem', day, melodies: SLICE.QI_MELODIES, melody: theme, beat: SLICE.qiBeatFor(theme),
    sentence: SLICE.qiSentence(theme.id, Number(s.round) || 0), words: SLICE.QI_WORD_CHOICES,
    endings: SLICE.qiEndings(theme.id, delta('harvested') || delta('watered') ? { harvested: 1 } : { fish_caught: delta('fish_caught') }),
    wall: sliceStrs(s.wall, 6), lines: sliceList(s.lines, 6), duet: Boolean(s.duet),
    judges: ['on', 'early', 'late'].map(grade => ({ grade, ...SLICE.qiJudge(grade === 'on' ? 0.5 : grade === 'early' ? 0.2 : 0.85, SLICE.qiBeatFor(theme)) })),
    causality: SLICE.qiCausality(sliceStrs(s.picked, 3), poems[0]?.lines || []),
  };
}

const sliceFailure = (reason, message) => ({ ok: false, reason, message });
function sliceWrite(id, action, mutate) {
  return commitActivity(draft => {
    const residents = draft.live.residents;
    if (!residents.slices || typeof residents.slices !== 'object') residents.slices = {};
    if (!residents.slices[id] || typeof residents.slices[id] !== 'object') residents.slices[id] = {};
    const box = residents.slices[id], result = mutate(box, residents);
    if (!result?.ok) return result;
    return { ...result, message: result.message || '记下了。' };
  });
}
function pushCapped(list, value, cap = SLICE_LIMIT) {
  const next = [value, ...(Array.isArray(list) ? list : [])].slice(0, cap);
  return next;
}
function sliceAction(id, action = {}) {
  const r = current(), s = sliceOf(id) || {}, day = r.day;
  if (!action || typeof action !== 'object') return sliceFailure('action', '这次没有可用的操作。');
  if (id === 'man') {
    if (action.type === 'drill') {
      const drill = SLICE.MAN_DRILLS.find(d => d.id === action.id);
      if (!drill) return sliceFailure('drill', '没有这项练习。');
      return sliceWrite('man', action, (box) => { box.drill = drill.id; box.day = day; return { ok: true, message: `今天改成「${drill.name}」：${drill.desc}` }; });
    }
    if (action.type === 'bake') {
      const view = sliceView('man');
      if (action.day && action.day !== day) return sliceFailure('day', '已经是小镇新的一天，请再看一下今天的记录。');
      return sliceWrite('man', action, box => recordBakingCard(box, view, SLICE_LIMIT));
    }
    return sliceFailure('action', '小满这里只接受练习方向或记录一炉。');
  }
  if (id === 'he') {
    if (action.type === 'theme') {
      const theme = SLICE.HE_TOPICS.find(t => t.id === action.id);
      if (!theme) return sliceFailure('theme', '没有这个观察主题。');
      return sliceWrite('he', action, (box) => { box.theme = theme.id; box.day = day; return { ok: true, message: theme.question + ' ' + SLICE.heThemeTalk(theme.id) }; });
    }
    if (action.type === 'pin') {
      const target = String(action.day || day);
      return sliceWrite('he', action, (box) => {
        const pinned = sliceStrs(box.pinned, 3);
        if (pinned.includes(target)) { box.pinned = pinned.filter(d => d !== target); return { ok: true, message: '从精选里拿下来了。' }; }
        if (pinned.length >= 3) return { ok: false, reason: 'pin', message: '精选最多三页，点下面的日期取下一页。' };
        box.pinned = [target, ...pinned];
        return { ok: true, message: '收进精选了，新的一页不会再挤掉它。' };
      });
    }
    if (action.type === 'note') {
      const notes = sliceList(s.notes, 7);
      if (notes.some(note => note.day === day)) return sliceFailure('note', '今天的对照已经记过了。');
      const snap = fieldSnapshots().find(item => item.plotKey === action.key) || fieldSnapshots()[0];
      const cropName = snap?.plantId ? (CROP[snap.plantId]?.name || FRUIT[snap.plantId]?.name || snap.plantId) : '这块田';
      const stageName = ({ water: '需浇水', harvest: '已成熟', pickFruit: '可摘果', plant: '待播种', plantTree: '待种树', grow: '生长中' }[snap?.action] || snap?.action || '');
      const note = SLICE.heNote({ day, route: action.route || 'water', title: cropName, crop: cropName, stage: stageName, result: action.result || '按你说的照顾了一次。' });
      return sliceWrite('he', action, (box) => {
        box.notes = pushCapped(box.notes, { ...note, before: action.before || null, after: action.after || null }, 7);
        box.streak = (Number(box.streak) || 0) + 1;
        return { ok: true, message: '今天的对照记好了。' };
      });
    }
    return sliceFailure('action', '青禾这里只接受主题、精选或一页对照。');
  }
  if (id === 'xu') {
    if (action.type === 'brief') {
      const brief = SLICE.XU_BRIEFS.find(b => b.id === action.id);
      if (!brief) return sliceFailure('brief', '没有这个情境。');
      return sliceWrite('xu', action, (box) => { box.brief = brief.id; box.day = day; return { ok: true, message: `${brief.theme}：${brief.occasion}` }; });
    }
    if (action.type === 'note') {
      const parts = Object.values(S.outfit).map(cid => CLOTH[cid]).filter(c => c && c.id !== 'a_none' && c.id !== 'b_none');
      const brief = SLICE.XU_BRIEFS.find(b => b.id === s.brief) || SLICE.xuBriefFor(day);
      const observation = SLICE.xuObserve({ items: parts, brief });
      const topName = STYLES[observation.top]?.name || observation.top || '';
      const note = SLICE.xuNote({ day, theme: brief.theme, color: observation.color, material: observation.material, score: topName });
      const previous = sliceList(s.notes, 7)[0] || null;
      const compare = SLICE.xuCompare(previous ? { ...previous, top: STYLES[previous.top || previous.score]?.name || previous.top || previous.score } : null, { ...observation, top: topName });
      return sliceWrite('xu', action, (box) => {
        box.notes = pushCapped(box.notes, { ...note, top: topName }, 7);
        box.lastCompare = compare.text;
        return { ok: true, message: '记进搭配手记了。' };
      });
    }
    return sliceFailure('action', '阿絮这里只接受情境或一次点评。');
  }
  if (id === 'shi') return sliceWrite('shi', action, box => editObservation(box, action, r.fishingNotes));
  if (id === 'nuo') {
    const view = sliceView('nuo');
    return sliceWrite('nuo', action, box => editScrapbook(box, action, view));
  }
  if (id === 'qi') {
    if (action.type === 'melody') {
      const melody = SLICE.QI_MELODIES.find(m => m.id === action.id);
      if (!melody) return sliceFailure('melody', '没有这段旋律。');
      return sliceWrite('qi', action, (box) => { box.theme = melody.id; box.day = day; return { ok: true, message: `${melody.name}（${melody.beat}）：${SLICE.qiSentence(melody.id, 0)}` }; });
    }
    if (action.type === 'duet') {
      return sliceWrite('qi', action, (box) => { box.duet = !box.duet; return { ok: true, message: box.duet ? `同屏轮流接句：${SLICE.qiDuetTurn(0)} 先起` : '回到一个人接完全程。' }; });
    }
    if (action.type === 'line') {
      const text = String(action.text || '').slice(0, 40);
      if (!text) return sliceFailure('line', '还没选要留下的句子。');
      return sliceWrite('qi', action, (box) => {
        box.lines = pushCapped(box.lines, { day, text }, 6);
        box.picked = pushCapped(box.picked, text, 3);
        return { ok: true, message: SLICE.qiCausality(box.picked, [text]).text };
      });
    }
    if (action.type === 'wall') {
      return sliceWrite('qi', action, (box) => {
        const wall = sliceStrs(box.wall, 6);
        box.wall = wall.includes(day) ? wall.filter(d => d !== day) : [day, ...wall].slice(0, 6);
        return { ok: true, message: box.wall.includes(day) ? '诗签挂到书架边了。' : '从书架边取下来了。' };
      });
    }
    return sliceFailure('action', '七弦这里只接受旋律、轮流接句、留句或上墙。');
  }
  return sliceFailure('id', '没有这位居民的小玩法。');
}

const performanceVisible = () => (typeof document === 'undefined' || !document.hidden && (!document.hasFocus || document.hasFocus()))
  && (typeof window === 'undefined' || !(window.innerHeight > window.innerWidth));
const performanceFailure = (reason, message, retryable = false) => ({ ok: false, reason, retryable, message });
function activePerformance(token) {
  if (!token || performing?.token !== token) return null;
  if (performing.source !== S || performing.day !== dayKey()) { performing = null; return null; }
  return performing;
}
function tickPerformanceSession(session, active) {
  const now = performance.now(), visible = active === true && performanceVisible();
  session.play = advancePerformanceSession(session.play, now - session.last, session.active && visible);
  session.last = now; session.active = visible;
}
function viewPerformance(session) {
  const view = performanceSessionView(session.play), poemView = session.play.phase === 'ready' ? performancePoem(session.poem, session.play) : JSON.parse(JSON.stringify(session.poem));
  return { ...view, active: session.active && performanceVisible(), replay: session.replay, poem: poemView, lines: [...poemView.lines] };
}
function commitPerformance(session) {
  const source = session.source, r = source.live.residents, resultPoem = performancePoem(session.poem, session.play);
  if (r.performed === session.day) return { ok: true, coins: 0, replay: true, poem: resultPoem };
  const coins = source.coins + 50, earned = (source.stats.earned || 0) + 50, activities = (source.stats.resident_activities || 0) + 1;
  if (![coins, earned, activities].every(value => Number.isSafeInteger(value) && value >= 0)) return performanceFailure('capacity', '当前数值已到存档上限，这段演出还没有结算。', true);
  const fields = ['live', 'coins', 'stats', 'ach'], before = fields.map(key => ({ key, value: source[key], exists: Object.hasOwn(source, key) })), previousAch = source.ach;
  source.live = { ...source.live, residents: { ...r, performed: session.day, poems: [resultPoem, ...r.poems].slice(0, 7) } };
  source.coins = coins; source.stats = { ...source.stats, earned, resident_activities: activities }; source.ach = { ...source.ach };
  let saved = false;
  try { checkAch(true); saved = flushSave(); } catch (_) { saved = false; }
  if (!saved) {
    for (const { key, value, exists } of before) { if (exists) source[key] = value; else delete source[key]; }
    return performanceFailure('save', '这张诗签还没有保存成功。演出已听完，释放设备空间或结束装修后，可以再试着收好。', true);
  }
  bus.emit('coins', source.coins, 50, 'live');
  for (const achievement of ACHS) if (source === S && !previousAch?.[achievement.id] && source.ach[achievement.id]) bus.emit('ach', achievement);
  if (source === S) bus.emit('residentActivity');
  return { ok: true, coins: 50, replay: false, poem: resultPoem };
}

export function initResidents() {
  if (performing && performing.source !== S) performing = null;
  current();
  rememberEmptyTarget();
  if (installed) return;
  installed = true;
  bus.on('bakeryAction', onBakeryAction);
  bus.on('beforeStat', key => {
    const r = current();
    // 旧档没有照片的当日起点。第一张新照片只从本次操作前的计数算起。
    if (key === 'photos' && !Number.isFinite(r.base.photos)) r.base.photos = getStat('photos');
  });
  bus.on('reset', () => { performing = null; fishingTokens = new WeakMap(); current(); rememberEmptyTarget(true); });
  bus.on('stateReplaced', () => { performing = null; fishingTokens = new WeakMap(); rememberEmptyTarget(true); });
  // 做客结束后原布局会深拷贝重建，只重新绑定手记指定的那块空田。
  bus.on('visitHomeRestored', source => { if (source === S) rememberEmptyTarget(true); });
  bus.on('farmAction', event => {
    if (event?.source !== S) return;
    const r = current(), task = r.tasks.he;
    if (!task?.plan || task.claimed) return;
    const next = advanceFieldPlan(task.plan, event);
    if (next === task.plan) return;
    // 农田动作已经修改同一个S；与原动作共用延迟存档，不单独回滚手记进度。
    task.plan = next; save(); bus.emit('residentActivity');
  });
  bus.on('decorChanged', () => {
    const task = current().tasks.he;
    if (task?.plan?.route !== 'empty' || task.plan.phase !== 'active' || task.claimed || task.plan.invalid) return;
    rememberEmptyTarget();
    const target = S.placed.find(e => e.id === task.plan.target.plotId && e.gx + ',' + e.gz === task.plan.target.plotKey);
    if (!target || target !== emptyTarget?.entry) { task.plan.invalid = true; save(); bus.emit('residentActivity'); }
  });
}
export const residentLife = {
  pending() { return Object.keys(TASKS).filter((id) => this.data(id).state === 'ready').length; },
  list() { return RESIDENTS.map((n) => ({ id: n.id, name: n.name, title: TASKS[n.id]?.title || TITLES[n.id] })); },
  data(id) {
    const npc = residentById(id); if (!npc) return null;
    const r = current(), d = TASKS[id], out = { id, npc, day: r.day, title: d?.title || TITLES[id] };
    if (d) {
      const task = r.tasks[id], locked = id === 'man' && S.live.project.phase < PROJECT.phases.length;
      const steps = d.steps.map((s) => ({ ...s, cur: task ? Math.min(s.need, Math.max(0, getStat(s.key) - (task.base?.[s.key] ?? getStat(s.key)))) : 0 }));
      const done = steps.every((s) => s.cur >= s.need);
      Object.assign(out, { kind: 'task', intro: d.intro, steps, reward: { ...d.reward }, state: locked ? 'locked' : task?.claimed ? 'claimed' : task ? done ? 'ready' : 'doing' : 'offer' });
      if (id === 'he') {
        rememberEmptyTarget();
        out.field = fieldNotes(); out.fieldwork = fieldworkView(task, fieldSnapshots(), r.fieldNotes || []);
        if (task?.plan) { out.steps = out.fieldwork.plan.steps; out.state = out.fieldwork.plan.state; }
      }
      if (id === 'shi') {
        out.fish = FISH.map((f) => ({ id: f.id, name: f.name, count: S.live.book.fish[f.id] || 0 }));
        out.fishingJournal = fishingJournalView(task, r.fishingNotes || []);
        if (task?.journal) { out.state = out.fishingJournal.plan.state; out.steps = [{ key: 'fish_caught', need: 2, cur: task.journal.catches.length, text: '观察并成功收回两条鱼' }]; }
      }
      if (id === 'man') out.shop = { ...S.shops.bakery, todayPerfect: delta('bread_perfect') };
      return out;
    }
    if (id === 'xu') return { ...out, kind: 'review', review: review(), history: [...r.reviews] };
    if (id === 'nuo') { const set = wornSet(); return { ...out, kind: 'album', set, recorded: !!(set && r.album[set]), items: Object.entries(r.album).map(([id, item]) => ({ id, name: SETS[id]?.name || id, ...item })) }; }
    return { ...out, kind: 'poem', night: night(), completed: r.performed === r.day, preview: poem(), history: [...r.poems], duration: PERFORMANCE_SECONDS, recentResponse: performanceRevisit(r.poems[0]) };
  },
  start(id) {
    const d = this.data(id); if (!d || d.kind !== 'task' || d.state !== 'offer') return activityFailure('state', '这份记录当前不能重新开始。');
    if (id === 'he') return activityFailure('target', '先选一种巡田路线和一块真实的田，再开始记录。');
    if (id === 'shi') return activityFailure('focus', '先选一个观察方向，再开始今天的真实鱼讯。');
    return commitActivity(draft => { draft.live.residents.tasks[id] = { base: Object.fromEntries(TASKS[id].steps.map(s => [s.key, getStat(s.key)])), claimed: false }; return { ok: true, message: '今天的记录已经开始。' }; });
  },
  startFieldwork(route, key) {
    const d = this.data('he');
    if (!['offer', 'doing'].includes(d.state) || d.fieldwork.legacy) return activityFailure('state', d.fieldwork.legacy ? '这份旧巡田记录仍按两次浇水、一次收获完成；下一天再选新路线。' : '这页手记已经完成，先收好今天的反馈。');
    const plan = createFieldPlan(route, key, fieldSnapshots());
    if (!plan) return activityFailure('target', '这块田已经变化，请重新选一块适合当前路线的田。');
    const result = commitActivity(draft => { draft.live.residents.tasks.he = { base: {}, claimed: false, plan }; return { ok: true, message: '青禾记下了这块田，先前的动作不会计入这页新手记。' }; });
    if (result.ok) rememberEmptyTarget(true);
    return result;
  },
  startFishingJournal(focus) {
    const d = this.data('shi');
    if (!['offer', 'doing'].includes(d.state) || d.fishingJournal.legacy) return activityFailure('state', d.fishingJournal.legacy ? '这份旧鱼讯仍按两条鱼完成；下一天再选择观察方向。' : '今天的鱼讯已经完成，先收好见闻。');
    const journal = createFishingJournal(focus, `fj_${Date.now().toString(36)}_${(++fishingSequence).toString(36)}`);
    if (!journal) return activityFailure('focus', '请选择有效的观察方向。');
    return commitActivity(draft => { draft.live.residents.tasks.shi = { base: {}, claimed: false, journal }; return { ok: true, message: '石头记下了这个方向，从下一钩出水开始观察；之前的鱼不会补进这页。' }; });
  },
  beginFishingObservation(expectedSource = S) {
    if (expectedSource !== S) return null;
    const r = current(), task = r.tasks.shi;
    if (!task?.journal || task.claimed || task.journal.catches.length >= 2) return null;
    const token = Object.freeze({});
    fishingTokens.set(token, { source: S, day: r.day, id: task.journal.id });
    return token;
  },
  fishingObservationState(token) {
    const active = activeFishingObservation(token);
    if (!active) return null;
    const { focus } = active.task.journal; return { focus, title: fishingFocus(focus).title };
  },
  cancelFishingObservation(token) { return !!token && typeof token === 'object' && fishingTokens.delete(token); },
  finishFishingObservation(token, outcome) {
    const active = activeFishingObservation(token);
    if (!active) return { ...activityFailure('stale', '观察方向、日期或存档已经变化，这条见闻不会串到新记录。'), changed: false };
    const error = fishingOutcomeError(outcome);
    if (error) return { ...activityFailure('outcome', error), changed: false };
    fishingTokens.delete(token);
    active.task.journal.catches.push({ ...outcome });
    // 成功收鱼已经发生；与鱼数、图鉴和发现一起保存，不能单独回滚见闻。
    save();
    return { ok: true, changed: true, message: '这条收线见闻已加入当前记录。' };
  },
  // 六位各自的小玩法：派生视图与写入都走同一份可选子表。
  slice(id) { return sliceView(id); },
  sliceAction(id, action) { return sliceAction(id, action); },
  claim(id, options) {
    const d = this.data(id); if (!d || d.kind !== 'task' || d.state !== 'ready') return activityFailure('state', '这份记录还没有完成，或今天已经领取。');
    const r = current(), task = r.tasks[id];
    if (!task || d.day !== r.day || task.claimed) return activityFailure('state', '记录已经变化，请重新查看。');
    const sample = options?.sample;
    if (id === 'shi' && task.journal && (!Number.isInteger(sample) || sample < 0 || sample >= task.journal.catches.length)) return activityFailure('sample', '请明确选一条想留给石头的见闻。');
    return commitActivity(draft => {
      if (!applyActivityReward(draft, d.reward)) return activityFailure('capacity', '当前数值已到存档上限，这次反馈还没有领取。');
      const resident = draft.live.residents, done = resident.tasks[id]; done.claimed = true;
      if (id === 'shi' && done.journal) resident.fishingNotes = [{ day: resident.day, focus: done.journal.focus, catch: { ...done.journal.catches[sample] } }, ...(resident.fishingNotes || []).filter(n => n.day !== resident.day)].slice(0, 7);
      if (id === 'he' && done.plan) resident.fieldNotes = [{ day: resident.day, route: done.plan.route, target: done.plan.target, result: done.plan.result }, ...(resident.fieldNotes || []).filter(n => n.day !== resident.day)].slice(0, 7);
      return { ok: true, ...d.reward, name: d.reward.seed ? `${CROP[d.reward.seed].name}种子 ×${d.reward.n}` : `${d.reward.coins} 噗灵`, message: '今日记录与反馈已经收好。' };
    }, true);
  },
  saveReview() {
    const r = current(), data = review(), entry = { day: r.day, outfit: data.outfit, lines: data.lines };
    return commitActivity(draft => { const reviews = draft.live.residents.reviews, i = reviews.findIndex(x => x.day === r.day);
      if (i >= 0) reviews[i] = entry; else reviews.unshift(entry);
      draft.live.residents.reviews = reviews.slice(0, 7); return { ok: true, ...entry, message: '阿絮记下了今天这身搭配，稍后也可以再来更新点评。' }; });
  },
  showOutfit() {
    const r = current(), id = wornSet();
    if (!id) return activityFailure('outfit', '还不是完整的三件套；可以先把初始套装展示给小桃。');
    if (r.album[id]) return activityFailure('recorded', '这一套已经贴进剪报册啦，不会重复发奖励。');
    return commitActivity(draft => {
      if (!applyActivityReward(draft, { coins: 40 })) return activityFailure('capacity', '当前数值已到存档上限，这页剪报还没有收好。');
      draft.live.residents.album[id] = { day: r.day, outfit: outfitCopy() };
      const note = `小桃记下了「${SETS[id].name}」：+40 噗灵`;
      return { ok: true, coins: 40, note, message: note };
    }, true);
  },
  beginPerformance(mode = 'listen') {
    if (performing && (performing.source !== S || performing.day !== dayKey())) performing = null;
    const r = current(); if (!night() || performing) return null;
    const base = poem(), play = createPerformanceSession(mode, performanceThemeFor(base.counts));
    if (!play) return null;
    const token = Object.freeze({});
    performing = { token, source: S, day: r.day, last: performance.now(), active: false, poem: base, replay: r.performed === r.day, play };
    return token;
  },
  cancelPerformance(token) { if (token && performing?.token === token) performing = null; },
  performanceState(token) { const session = activePerformance(token); return session ? viewPerformance(session) : null; },
  tickPerformance(token, { active = false } = {}) {
    const session = activePerformance(token); if (!session) return null;
    tickPerformanceSession(session, active); return viewPerformance(session);
  },
  respondPerformance(token, action) {
    const session = activePerformance(token);
    if (!session) return performanceFailure('stale', '进度或日期已变化，请重新开始这段夜曲。');
    tickPerformanceSession(session, session.active);
    if (!session.active) return { ...performanceFailure('paused', '回到夜曲里，再慢慢回应。'), accepted: false, state: viewPerformance(session) };
    const result = respondPerformanceSession(session.play, action); session.play = result.state;
    return { ok: true, accepted: result.accepted, message: result.message, state: viewPerformance(session) };
  },
  finishPerformance(token) {
    const session = activePerformance(token);
    if (!session) return performanceFailure('stale', '进度或日期已变化，请重新开始这段夜曲。');
    if (session.play.phase !== 'ready') return performanceFailure('incomplete', '这一段还没听完，慢慢来就好。');
    const result = commitPerformance(session);
    if (result.ok && performing === session) performing = null;
    return result;
  },
};
