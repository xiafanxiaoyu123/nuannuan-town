// 暖暖小镇 · Galgame 剧情系统核心状态与规则引擎（纯逻辑层，无 DOM/WebGL 依赖）
// 负责：章节解锁判定（绑定任务、委托、居民亲密度、访客进度）、分支选项记录、首通奖励结算。
// 存档结构：复用 S.live.story (numberMap) 与 S.live.storyClaimed (flagMap)，100% 兼容云存档契约。
// 所有解锁条件只读真实存在的存档字段；本文件不新增存档字段、不改 save-format.js。

import { S, bus, save, addCoins, getStat, FRIEND_AT } from '../core/state.js';
import { RESIDENTS } from '../live/people.js';
import { CLOTH } from './clothing.js';
import { TUTORIALS } from './progression.js';
import {
  SPEAKERS, SCENES, STORY_ARCS,
  NPC_DEEP_PROFILES, NPC_RELATIONSHIPS, BOND_STORY_ARCS,
  buildResidentRequestGalScene,
} from './story-galgame-scripts.js';
import {
  STORY_SLICES, SLICE_ITEM_MAP, getSliceArc,
  sliceLinesFor, sliceChapterNote, sliceChoicePick,
  sliceWorkFact, sliceRecallKind, sliceDailyObjectStage, sliceMemoryLabel,
  SLICE_RECALL_KIND, SLICE_MEMORY_TAGS, DAILY_OBJECT_STAGES,
} from './story-galgame-slices.js';

export {
  SPEAKERS, SCENES, STORY_ARCS,
  NPC_DEEP_PROFILES, NPC_RELATIONSHIPS, BOND_STORY_ARCS,
  buildResidentRequestGalScene,
  // 关系切片（对比报告第 11 组 1–10 项）：同一套 arc/chapters/lines 结构与同一个运行器，
  // 但不并入 STORY_ARCS，既有 18 条线 / 74 章 / 222 处抉择 / 666 选项的基线保持不变。
  STORY_SLICES, SLICE_ITEM_MAP, getSliceArc,
  sliceLinesFor, sliceChapterNote, sliceChoicePick,
  sliceWorkFact, sliceRecallKind, sliceDailyObjectStage, sliceMemoryLabel,
  SLICE_RECALL_KIND, SLICE_MEMORY_TAGS, DAILY_OBJECT_STAGES,
};

const ARC_MAP = new Map([
  ...STORY_ARCS,
  ...(Array.isArray(STORY_ARCS.extraMainArcs) ? STORY_ARCS.extraMainArcs : []),
  ...STORY_SLICES,
].map((a) => [a.id, a]));

export const getStoryArc = (arcId) => (typeof arcId === 'string' ? ARC_MAP.get(arcId) || null : null);

// 诺诺伊好感上限：与 js/live/visitors.js 的 LOVE_MAX 保持同步（该模块带场景/渲染依赖，这里不 import）。
const NONOY_LOVE_MAX = 15;
// 拥有付费服饰数 = getStat('wardrobe') 的基数 3（见 js/core/state.js）；已购付费服饰 = wardrobe - 3。
const WARDROBE_BASE = 3;
// 每章 heartBonus 选项最多折算的亲密度（只在本章首通时结算一次）。
const HEART_BONUS_MAX = 2;

export const readKey = (arcId, chIdx) => `gal_read_${arcId}_${chIdx}`;
// 旧存档的单键：每章只有一个抉择值，最后一次选择会覆盖前面的。
export const choiceKey = (arcId, chIdx) => `gal_ch_${arcId}_${chIdx}`;
// 新存档按抉择点分键：stepIdx 是该章 lines 里第几个含 choices 的台词行（0 起）。
export const choiceStepKey = (arcId, chIdx, stepIdx) => `gal_ch_${arcId}_${chIdx}_${stepIdx}`;
export const claimKey = (arcId, chIdx) => `gal_rw_${arcId}_${chIdx}`;

function ensureStoryStore(state = S) {
  const live = (state.live = state.live || {});
  live.story = live.story || {};
  live.storyClaimed = live.storyClaimed || {};
  return live;
}

const intOf = (v) => {
  const n = Math.floor(Number(v) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function residentIntimacy(npcId, state = S) {
  return Math.max(0, Math.floor(Number(state?.npc?.[npcId]?.t) || 0));
}

export function residentReqDone(npcId, state = S) {
  return Math.max(0, Math.floor(Number(state?.req?.[npcId]?.done) || 0));
}

export function totalResidentIntimacy(state = S) {
  return RESIDENTS.reduce((sum, n) => sum + residentIntimacy(n.id, state), 0);
}

export function friendResidentCount(state = S) {
  return RESIDENTS.filter((n) => residentIntimacy(n.id, state) >= FRIEND_AT).length;
}

export function reqPeopleCount(state = S) {
  return RESIDENTS.filter((n) => residentReqDone(n.id, state) > 0).length;
}

// —— 来访角色进度（全部读真实累计字段，不读每日重置的临时状态）——
// 达达：只有一个「来访搭配记录」课题，归档后 record.archivedAt 为时间戳（js/live/canon-record.js 的 status()）。
export function canonArchived(state = S) {
  const rec = state?.live?.canon?.dada;
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return false;
  return Number(rec.archivedAt) > 0;
}
// 诺诺伊的大纸鹤：交付零件后 stat('crane_fixed') 累计（js/live/visitors.js）。
export const nonoyCraneFixed = (state = S) => intOf(getSafeStat('crane_fixed', state));
// 乔万尼的愿望翱翔纸：每放飞一张 stat('papers') +1（js/live/visitors.js）。
export const wishPapersSent = (state = S) => intOf(getSafeStat('papers', state));
// 小马尔克斯服装店：只统计在店里买到的付费服饰（排除制作/赞助等免费服饰）。
export function marquesPurchases(state = S) {
  if (Array.isArray(state?.owned)) {
    return state.owned.filter((id) => (CLOTH[id]?.price || 0) > 0).length;
  }
  const w = intOf(getSafeStat('wardrobe', state));
  return Math.max(0, w - WARDROBE_BASE);
}
export const nonoyLoveLevel = (state = S) =>
  Math.min(NONOY_LOVE_MAX, Math.max(0, Math.floor(Number(state?.live?.nonoy?.love) || 0)));

// getStat 依赖 state 上的多个字段；外部传入的残缺对象按 0 处理，不让判定抛错。
function getSafeStat(key, state) {
  try { return getStat(key, state); } catch (_) { return 0; }
}

// 本阶段真正要播的台词：普通章节 = 静态 lines；关系切片可以由 build(state) 按已发生事件换文字，
// 但 choices 所在的行号固定，所以 gal_ch_<arc>_<ch>_<lineIdx> 这些稳定选择键不会漂移。
export function storyLinesFor(arcId, chIdx, state = S) {
  const arc = getStoryArc(arcId);
  if (!arc || !Number.isInteger(chIdx) || chIdx < 0 || chIdx >= arc.chapters.length) return [];
  const ch = arc.chapters[chIdx];
  if (typeof ch?.build === 'function') {
    const lines = sliceLinesFor(arcId, chIdx, state);
    if (Array.isArray(lines) && lines.length) return lines;
  }
  return Array.isArray(ch?.lines) ? ch.lines : [];
}

export const isStorySlice = (arcId) => !!getSliceArc(arcId);
export const sliceArcSummaries = (state = S) => STORY_SLICES.map((a) => storyArcSummary(a.id, state));
export function pendingSliceCount(state = S) {
  return STORY_SLICES.reduce((sum, arc) => {
    const s = storyArcSummary(arc.id, state);
    return sum + (s ? s.chapters.filter((c) => c.unlocked && !c.read).length : 0);
  }, 0);
}

// 该章里含 choices 的台词行索引（按出场顺序），与剧场的抉择点顺序一致。
export function chapterChoicePoints(arcId, chIdx, state = S) {
  const arc = getStoryArc(arcId);
  if (!arc || !Number.isInteger(chIdx) || chIdx < 0 || chIdx >= arc.chapters.length) return [];
  const lines = storyLinesFor(arcId, chIdx, state);
  const points = [];
  for (let i = 0; i < lines.length; i++) if (Array.isArray(lines[i]?.choices) && lines[i].choices.length) points.push(i);
  return points;
}

// 评估单章的各项解锁条件，返回结构化的条件进度列表与整体是否解锁
export function evaluateChapterReqs(arc, ch, state = S) {
  const req = ch?.req || {};
  const checks = [];
  // 目录按尚未达成的条件逐项找人。群像中的访客和主角常常是不同的人。
  const add = (label, cur, need, target) => {
    const c = Math.max(0, Math.floor(Number(cur) || 0));
    const n = Math.max(1, Math.floor(Number(need) || 1));
    checks.push({ label, cur: Math.min(c, n), rawCur: c, need: n, ok: c >= n, target });
  };

  if (req.quest !== undefined) {
    const qCur = Math.max(0, Math.floor(Number(state?.quest) || 0));
    if (req.quest <= 0) checks.push({ label: '初抵花愿镇', cur: 1, rawCur: 1, need: 1, ok: true });
    else add(`推进引导任务`, qCur, req.quest, 'tasks');
  }
  if (req.intimacy !== undefined && arc?.npcId) {
    const spName = SPEAKERS[arc.npcId]?.name || 'TA';
    add(`与${spName}亲密度`, residentIntimacy(arc.npcId, state), req.intimacy, arc.npcId);
  }
  if (req.pairIntimacy && typeof req.pairIntimacy === 'object') {
    for (const [npcId, needVal] of Object.entries(req.pairIntimacy)) {
      const spName = SPEAKERS[npcId]?.name || npcId;
      add(`${spName}亲密度`, residentIntimacy(npcId, state), needVal, npcId);
    }
  }
  if (req.reqs !== undefined && arc?.npcId) {
    add(`完成TA的委托`, residentReqDone(arc.npcId, state), req.reqs, arc.npcId);
  }
  if (req.reqPeople !== undefined) {
    add(`帮过的居民数`, reqPeopleCount(state), req.reqPeople, 'residents');
  }
  if (req.totalIntimacy !== undefined) {
    add(`全镇居民总亲密度`, totalResidentIntimacy(state), req.totalIntimacy, 'residents');
  }
  if (req.friends !== undefined) {
    add(`结交好朋友数`, friendResidentCount(state), req.friends, 'residents');
  }
  // 达达的「来访搭配记录」：游戏里只有这一份课题，canonAll 与 canonDone 指向同一份记录。
  if (req.canonDone !== undefined || req.canonAll) {
    const done = canonArchived(state) ? 1 : 0;
    if (req.canonAll && req.canonDone === undefined) add(`把达达的来访搭配记录交给达达归档`, done, 1, 'dada');
    else add(`完成达达的来访搭配记录`, done, req.canonDone ?? 1, 'dada');
  }
  if (req.nonoyGear) {
    add(`帮诺诺伊修好大纸鹤`, nonoyCraneFixed(state), 1, 'nonoy');
  }
  if (req.nonoyLove !== undefined) {
    add(`与诺诺伊的好感度`, nonoyLoveLevel(state), Math.min(NONOY_LOVE_MAX, Math.max(1, intOf(req.nonoyLove) || 1)), 'nonoy');
  }
  if (req.marquesBought !== undefined) {
    add(`在马尔克斯服装店购入服饰`, marquesPurchases(state), req.marquesBought, 'marques');
  }
  if (req.marquesAll) {
    add(`在马尔克斯服装店购入 3 件服饰`, marquesPurchases(state), 3, 'marques');
  }
  if (req.giovanniCrane !== undefined) {
    add(`在乔万尼处放飞愿望翱翔纸`, wishPapersSent(state), req.giovanniCrane, 'giovanni');
  }
  if (req.hasCamera) {
    add(`在莱拉处购入小镇相机`, state?.live?.photo?.camera ? 1 : 0, 1, 'laila');
  }
  if (req.photoMaster) {
    const p = state?.live?.photo || {};
    const score = (p.camera ? 1 : 0) + (p.stick ? 1 : 0) + (p.tripod ? 1 : 0) + Math.min(2, (p.poses || []).length);
    add(`收集莱拉摄影道具与动作`, score, 2, 'laila');
  }

  if (!checks.length) checks.push({ label: '随时可阅读', cur: 1, rawCur: 1, need: 1, ok: true });
  const unlocked = checks.every((c) => c.ok);
  const curSum = checks.reduce((a, c) => a + c.cur, 0);
  const needSum = checks.reduce((a, c) => a + c.need, 0);
  return {
    unlocked,
    checks,
    cur: curSum,
    need: needSum,
    summaryText: checks.map((c) => `${c.label} ${c.cur}/${c.need}`).join(' · '),
  };
}

// 读出本章各抉择点的选择：{ [stepIdx]: choiceIdx }。
// 旧档只有单键 gal_ch_<arc>_<ch>：旧实现每处抉择都覆盖同一个键，最终值就是「最后一个抉择点」的选择，
// 因此只在最后抉择点缺失时把它映射过去，不因新键缺失而丢进度。
export function chapterChoices(arcId, chIdx, state = S) {
  const points = chapterChoicePoints(arcId, chIdx, state);
  const stMap = state?.live?.story || {};
  const choices = {};
  for (const stepIdx of points) {
    const v = Number(stMap[choiceStepKey(arcId, chIdx, stepIdx)]) || 0;
    if (v > 0) choices[stepIdx] = v - 1;
  }
  const legacy = Number(stMap[choiceKey(arcId, chIdx)]) || 0;
  const lastStep = points.length ? points[points.length - 1] : null;
  if (legacy > 0 && lastStep !== null && choices[lastStep] === undefined) choices[lastStep] = legacy - 1;
  return choices;
}

export function storyChapterState(arcId, chIdx, state = S) {
  const arc = getStoryArc(arcId);
  if (!arc || !Number.isInteger(chIdx) || chIdx < 0 || chIdx >= arc.chapters.length) return null;
  const ch = arc.chapters[chIdx];
  const stMap = state?.live?.story || {};
  const clMap = state?.live?.storyClaimed || {};
  const evalRes = evaluateChapterReqs(arc, ch, state);
  const read = (Number(stMap[readKey(arcId, chIdx)]) || 0) > 0;
  const claimed = !!clMap[claimKey(arcId, chIdx)];
  const rawChoice = Number(stMap[choiceKey(arcId, chIdx)]) || 0;
  const choice = rawChoice > 0 ? rawChoice - 1 : null;
  const choicePoints = chapterChoicePoints(arcId, chIdx, state);
  const choices = chapterChoices(arcId, chIdx, state);
  // 兼容旧 UI 的单个「高亮」值：取最后一个已作答的抉择点；一处都没作答时沿用旧单键。
  const answered = choicePoints.filter((s) => Object.hasOwn(choices, s));
  const lastAnswered = answered.length ? choices[answered[answered.length - 1]] : null;
  return {
    arcId,
    chIdx,
    id: ch.id,
    questId: ch.questId || null,
    tutorialId: ch.tutorialId || null,
    textExplainNote: ch.textExplainNote || null,
    title: ch.title,
    scene: SCENES[ch.scene] || SCENES.plaza,
    summary: ch.summary,
    reward: ch.reward || { coins: 60 },
    unlocked: evalRes.unlocked,
    read,
    claimed,
    choice: lastAnswered !== null ? lastAnswered : choice,
    choices,
    choicePoints,
    checks: evalRes.checks,
    progressCur: evalRes.cur,
    progressNeed: evalRes.need,
    reqText: evalRes.summaryText,
  };
}

export function storyArcSummary(arcId, state = S) {
  const arc = getStoryArc(arcId);
  if (!arc) return null;
  const chapters = arc.chapters.map((_, idx) => storyChapterState(arc.id, idx, state));
  const unlockedCount = chapters.filter((c) => c.unlocked).length;
  const readCount = chapters.filter((c) => c.read).length;
  const nextUnread = chapters.find((c) => c.unlocked && !c.read) || null;
  const nextLocked = chapters.find((c) => !c.unlocked) || null;
  const activeChapter = nextUnread || nextLocked || chapters[chapters.length - 1];
  const intimacy = arc.group === 'resident' || arc.group === 'bond' ? residentIntimacy(arc.npcId, state)
    : arc.id === 'nonoy' ? nonoyLoveLevel(state) : null;
  const reqsDone = arc.group === 'resident' ? residentReqDone(arc.npcId, state) : null;
  return {
    arc,
    chapters,
    totalCount: chapters.length,
    unlockedCount,
    readCount,
    allRead: readCount === chapters.length,
    hasUnread: !!nextUnread,
    nextUnread,
    nextLocked,
    activeChapter,
    intimacy,
    reqsDone,
  };
}

export function allStorySummaries(state = S) {
  return STORY_ARCS.map((a) => storyArcSummary(a.id, state));
}

export function pendingStoryCount(state = S) {
  return STORY_ARCS.reduce((sum, a) => {
    const s = storyArcSummary(a.id, state);
    return sum + (s ? s.chapters.filter((c) => c.unlocked && !c.read).length : 0);
  }, 0);
}

// 记录玩家在某一处抉择点做出的选择（存入 S.live.story 的非负整数，按抉择点分键）。
// stepIdx：该章第几处抉择（0 起，与剧场里「剧情抉择 1/3」的序号一致）。
// 正式签名 recordStoryChoice(arcId, chIdx, stepIdx, choiceIdx, state = S)。
// 兼容旧四参 recordStoryChoice(arcId, chIdx, choiceIdx, state)：state 为对象时按旧顺序解释。
export function recordStoryChoice(arcId, chIdx, stepIdx, choiceIdx, state = S) {
  const arc = getStoryArc(arcId);
  if (!arc || !Number.isInteger(chIdx) || chIdx < 0 || chIdx >= arc.chapters.length) return false;
  let step = stepIdx;
  let picked = choiceIdx;
  let target = state;
  // 旧写法把 state 传在第 4 个位置（choiceIdx 位置），此时 choiceIdx 是对象。
  if (choiceIdx !== null && typeof choiceIdx === 'object') { target = choiceIdx; picked = stepIdx; step = 0; }
  else if (stepIdx !== null && typeof stepIdx === 'object') { target = stepIdx; picked = 0; step = 0; }
  if (!Number.isInteger(step) || step < 0) return false;
  if (!Number.isInteger(picked) || picked < 0 || picked > 9) return false;
  const points = chapterChoicePoints(arcId, chIdx, target && typeof target === 'object' ? target : S);
  if (!points.length) return false;
  // 既接受「第 N 处抉择」，也接受 lines 行索引；两种都以 choices[lineIndex] 落库。
  const lineIndex = step < points.length ? points[step] : points.find((p) => p === step);
  if (lineIndex === undefined) return false;
  const live = ensureStoryStore(target && typeof target === 'object' ? target : S);
  live.story[choiceStepKey(arcId, chIdx, lineIndex)] = picked + 1;
  if (target === S) save();
  return true;
}

// 亲密度增量与 js/core/requests.js 的委托交付同一规则：跨过「好朋友」门槛时留到下次聊天再触发那份礼物。
function intimacyGain(npcId, delta, state) {
  const gain = Math.max(0, Math.floor(Number(delta) || 0));
  if (!gain) return 0;
  state.npc = state.npc || {};
  const npcSt = (state.npc[npcId] = state.npc[npcId] || { t: 0 });
  const t = Math.max(0, Math.floor(Number(npcSt.t) || 0));
  npcSt.t = t < FRIEND_AT ? Math.min(FRIEND_AT - 1, t + gain) : t + gain;
  return npcSt.t - t;
}

// 本章的 heartBonus 折算：只看已选中的选项，按已作答的抉择点算，返回应发的亲密度（0..HEART_BONUS_MAX）。
// 台词取自 storyLinesFor，关系切片的动态变体也能正确读到 choices[lineIdx].choices[sel].heartBonus。
function heartBonusCount(arcId, chIdx, choices, state = S) {
  const lines = storyLinesFor(arcId, chIdx, state);
  let n = 0;
  for (const [key, sel] of Object.entries(choices || {})) {
    const opt = lines[Number(key)]?.choices?.[Number(sel)];
    if (opt?.heartBonus) n++;
  }
  return Math.min(HEART_BONUS_MAX, n);
}

const TUTORIAL_VERSIONS = {
  farm: 3, giantCrops: 2, decor: 4, wardrobe: 2, cafe: 2, flower: 2,
  tailor: 4, bakery: 3, fish: 3, ranch: 3, homeCooking: 2, festival: 3, dye: 2,
};

// 完成章节演出并领取首通奖励（噗灵 + 居民亲密度 / 访客好感 + heartBonus 折算）
// 幂等：重复调用只更新阅读标记，不再发任何奖励。
export function completeStoryChapter(arcId, chIdx, state = S, opts = {}) {
  const st = storyChapterState(arcId, chIdx, state);
  if (!st || !st.unlocked) return { ok: false, reason: 'locked' };
  const arc = getStoryArc(arcId);
  const live = ensureStoryStore(state);
  const rKey = readKey(arcId, chIdx);
  const cKey = claimKey(arcId, chIdx);
  const firstRead = !live.story[rKey];
  const firstClaim = !live.storyClaimed[cKey];
  live.story[rKey] = 1;
  // 当完成带有剧情引导的教程章节时，自动标记对应教程为已完成，直接汰换重复的弹窗式教程
  let tutorialReplaced = null;
  const tutTarget = opts?.fromTutorialId && opts.fromTutorialId !== st.tutorialId ? opts.fromTutorialId : st.tutorialId;
  if (tutTarget && state && typeof state === 'object') {
    const ver = TUTORIALS?.[tutTarget]?.version || TUTORIAL_VERSIONS[tutTarget] || 1;
    state.tut = state.tut || {};
    if ((Number(state.tut[tutTarget]) || 0) < ver) state.tut[tutTarget] = ver;
    if (state.settings && typeof state.settings === 'object') {
      state.settings.tutorialSeen = state.settings.tutorialSeen || {};
      state.settings.tutorialSeen[tutTarget] = ver;
    }
    tutorialReplaced = tutTarget;
  }
  let coinsGranted = 0;
  let intimacyGranted = 0;
  let nonoyLoveGranted = 0;
  let heartBonusGranted = 0;
  const bondIntimacyGranted = [];
  const bondIntimacyActual = {};
  if (firstClaim) {
    live.storyClaimed[cKey] = true;
    const rw = st.reward || {};
    if (rw.coins && state === S) {
      addCoins(rw.coins, 'story_galgame');
      coinsGranted = rw.coins;
    } else if (rw.coins) {
      state.coins = (state.coins || 0) + rw.coins;
      coinsGranted = rw.coins;
    }
    if (rw.intimacy && arc.group === 'resident' && arc.npcId) {
      const actual = intimacyGain(arc.npcId, rw.intimacy, state);
      intimacyGranted = actual;
    }
    if (rw.bondIntimacy && typeof rw.bondIntimacy === 'object') {
      for (const [npcId, addVal] of Object.entries(rw.bondIntimacy)) {
        const actual = intimacyGain(npcId, addVal, state);
        if (!actual) continue;
        intimacyGranted += actual;
        bondIntimacyActual[npcId] = actual;
        bondIntimacyGranted.push({ id: npcId, name: SPEAKERS[npcId]?.name || npcId, amount: actual });
      }
    }
    if (rw.nonoyLove) {
      state.live = state.live || {};
      const nonoy = (state.live.nonoy = state.live.nonoy || { love: 0, last: '', got: [] });
      const before = Math.min(NONOY_LOVE_MAX, Math.max(0, Math.floor(Number(nonoy.love) || 0)));
      nonoy.love = Math.min(NONOY_LOVE_MAX, before + Math.max(0, Math.floor(Number(rw.nonoyLove) || 0)));
      nonoyLoveGranted = nonoy.love - before;
    }
    // heartBonus：剧本里标记「暖心选项」的抉择，首通时按已选中数量折算亲密度，每章最多 +2，只结算一次。
    const bonus = heartBonusCount(arcId, chIdx, st.choices || {}, state);
    if (bonus > 0 && arc.npcId) {
      heartBonusGranted = intimacyGain(arc.npcId, bonus, state);
      intimacyGranted += heartBonusGranted;
    }
  }
  if (state === S) {
    save();
    bus.emit('galStoryUpdated', {
      arcId, chIdx, firstRead, firstClaim, coinsGranted, intimacyGranted,
      bondIntimacyGranted, nonoyLoveGranted, heartBonusGranted,
    });
  }
  return {
    ok: true,
    firstRead,
    firstClaim,
    coinsGranted,
    intimacyGranted,
    bondIntimacyGranted,
    nonoyLoveGranted,
    heartBonusGranted,
    bondIntimacyActual,
    tutorialReplaced,
    chapter: storyChapterState(arcId, chIdx, state),
  };
}

// 查询指定角色的深层档案与关联的所有双向人物关系（含对应羁绊剧场进度）
export function getNpcRelationshipView(npcId, state = S) {
  const sp = SPEAKERS[npcId] || SPEAKERS.man;
  const profile = NPC_DEEP_PROFILES[npcId] || null;
  const links = NPC_RELATIONSHIPS
    .filter((r) => r.from === npcId || r.to === npcId)
    .map((r) => {
      const isFrom = r.from === npcId;
      const otherId = isFrom ? r.to : r.from;
      const otherSp = SPEAKERS[otherId] || SPEAKERS.man;
      const bondSum = r.bondArcId ? storyArcSummary(r.bondArcId, state) : null;
      return {
        id: r.id,
        selfId: npcId,
        otherId,
        otherName: otherSp.name,
        otherRole: otherSp.role,
        otherColor: otherSp.color,
        tag: r.tag,
        desc: r.desc,
        selfQuote: isFrom ? r.fromQuote : r.toQuote,
        otherQuote: isFrom ? r.toQuote : r.fromQuote,
        bondArcId: r.bondArcId || null,
        bondSummary: bondSum,
      };
    });
  return { speaker: sp, profile, links };
}
