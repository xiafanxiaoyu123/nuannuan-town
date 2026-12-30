// 钢琴的纯规则层：音色预设、曲谱、练习切段、拍点、力度与错误分层。
// 不 import 运行时模块、不读 DOM；QA 可直接断言。
export const TIMBRES = [
  { id: 'piano', label: '🎹 暖木钢琴', instrument: 'piano' },
  { id: 'musicbox', label: '🔔 水晶八音盒', instrument: 'box' },
  { id: 'cloud', label: '☁️ 云朵拨弦', instrument: 'harp' },
];

export const SONGS = [
  { id: 'morning', name: '🌅 小镇的清晨', keys: ['A', 'S', 'D', 'G', 'D', 'S', 'A', 'D', 'G', 'H', 'G', 'D', 'S', 'A'] },
  { id: 'twinkle', name: '✨ 小星星变奏', keys: ['A', 'A', 'G', 'G', 'H', 'H', 'G', 'F', 'F', 'D', 'D', 'S', 'S', 'A'] },
  { id: 'lullaby', name: '🌙 星光摇篮曲', keys: ['D', 'G', 'Q', 'J', 'G', 'D', 'S', 'F', 'H', 'G', 'D', 'A'] },
  { id: 'waltz', name: '🌸 花语圆舞曲', keys: ['A', 'D', 'G', 'Q', 'J', 'H', 'G', 'D', 'F', 'H', 'G', 'S', 'D', 'A'] },
  { id: 'windmill', name: '🌾 风车午后', keys: ['A', 'S', 'D', 'S', 'A', 'Q', 'W', 'E', 'W', 'Q', 'S', 'D', 'A'] },
  { id: 'firstsnow', name: '❄️ 初雪来信', keys: ['Z', 'X', 'C', 'V', 'C', 'X', 'Z', 'A', 'S', 'D', 'S', 'A'] },
  // 与夏日祭鼓乐共用同一支小镇旋律：鼓点版本在海风太鼓台。
  { id: 'seabreeze', name: '🌊 海风小调', keys: ['A', 'D', 'G', 'J', 'H', 'D', 'S', 'A', 'D', 'G'] },
];
// 分段练习：整首、前半段、后半段；慢速只放慢自动试听与节拍器，不改变手动判定。
export const PRACTICE_MODES = Object.freeze({
  full: Object.freeze({ id: 'full', name: '整首', desc: '从头到尾完整跟弹。' }),
  first: Object.freeze({ id: 'first', name: '前半段', desc: '只练前半段，先把开头摸熟。' }),
  second: Object.freeze({ id: 'second', name: '后半段', desc: '只练后半段，接着把结尾收好。' }),
});
export function practiceSlice(keys, mode = 'full') {
  const list = Array.isArray(keys) ? keys : [];
  const half = Math.ceil(list.length / 2);
  if (mode === 'first') return list.slice(0, half);
  if (mode === 'second') return list.slice(half);
  return [...list];
}
export const PRACTICE_SPEED = Object.freeze({ normal: 1, slow: 1.8 });
export const practiceInterval = (base, slow) => Math.round((Number(base) || 420) * (slow ? PRACTICE_SPEED.slow : PRACTICE_SPEED.normal));

// ————— 《光·遇 (Sky)》泛音和弦与双人合奏共鸣 —————
const CHORD_HARMONIES = Object.freeze({
  c_maj_triad: Object.freeze({ id: 'c_maj_triad', shortId: 'C_maj', notes: Object.freeze(['C4', 'E4', 'G4']), name: '🎵澄澈大三和弦', mult: 1.25 }),
  f_maj7_dream: Object.freeze({ id: 'f_maj7_dream', shortId: 'F_maj7', notes: Object.freeze(['F4', 'A4', 'C5', 'E5']), name: '✨梦幻大七泛音', mult: 1.4 }),
  g_sus4_sky: Object.freeze({ id: 'g_sus4_sky', shortId: 'G_sus4', notes: Object.freeze(['G4', 'C5', 'D5']), name: '🌌云海挂四共鸣', mult: 1.35 }),
});

const CHORD_ALIAS_MAP = Object.freeze({
  c_maj_triad: 'c_maj_triad', c_maj: 'c_maj_triad', cmaj: 'c_maj_triad',
  f_maj7_dream: 'f_maj7_dream', f_maj7: 'f_maj7_dream', fmaj7: 'f_maj7_dream',
  g_sus4_sky: 'g_sus4_sky', g_sus4: 'g_sus4_sky', gsus4: 'g_sus4_sky',
});

const AURORA_TIERS = Object.freeze([
  Object.freeze({ tier: 1, label: '✨一阶·微光泛音极光', bonus: 0 }),
  Object.freeze({ tier: 2, label: '🌌二阶·流光泛音极光', bonus: 25 }),
  Object.freeze({ tier: 3, label: '🌈三阶·天籁圣咏极光盛景', bonus: 50 }),
]);

function resolveChordByToken(token) {
  if (!token) return null;
  if (typeof token === 'string') {
    const key = CHORD_ALIAS_MAP[token.trim().toLowerCase()];
    return key ? CHORD_HARMONIES[key] : null;
  }
  if (Array.isArray(token)) {
    const set = new Set(token.map(n => String(n || '').trim().toUpperCase()));
    let best = null;
    for (const c of Object.values(CHORD_HARMONIES)) {
      if (c.notes.every(note => set.has(note)) && (!best || c.mult > best.mult)) best = c;
    }
    return best;
  }
  if (typeof token === 'object') {
    const id = token.chordId || token.id || token.chord;
    return resolveChordByToken(id) || resolveChordByToken(token.notes);
  }
  return null;
}

function evalPianoHarmony(playedNotes = [], partnerSyncOffsetMs = undefined, progressionCtx = undefined) {
  let rawNotes = playedNotes;
  let rawOffset = partnerSyncOffsetMs;
  let rawHistory = progressionCtx;
  if (playedNotes && typeof playedNotes === 'object' && !Array.isArray(playedNotes)) {
    rawNotes = playedNotes.playedNotes || playedNotes.notes || playedNotes.chord || [];
    if (rawOffset === undefined) rawOffset = playedNotes.partnerSyncOffsetMs ?? playedNotes.syncOffsetMs;
    if (rawHistory === undefined) rawHistory = playedNotes.previousChords || playedNotes.progression || playedNotes.history;
  } else if (partnerSyncOffsetMs && typeof partnerSyncOffsetMs === 'object' && !Array.isArray(partnerSyncOffsetMs)) {
    rawOffset = partnerSyncOffsetMs.partnerSyncOffsetMs ?? partnerSyncOffsetMs.syncOffsetMs;
    rawHistory = partnerSyncOffsetMs.previousChords || partnerSyncOffsetMs.progression || partnerSyncOffsetMs.history;
  } else if (Array.isArray(partnerSyncOffsetMs) && rawHistory === undefined) {
    rawHistory = partnerSyncOffsetMs;
    rawOffset = undefined;
  }

  // 支持直接传入连续和弦序列如 ['C_maj', 'F_maj7', 'G_sus4']
  let sequenceFromInput = null;
  if (Array.isArray(rawNotes) && rawNotes.length >= 2 && rawNotes.every(item => resolveChordByToken(item))) {
    sequenceFromInput = rawNotes.map(item => resolveChordByToken(item));
  }

  let matchedChord = null;
  let normalizedNotes = [];
  if (sequenceFromInput) {
    matchedChord = sequenceFromInput[sequenceFromInput.length - 1];
    normalizedNotes = [...matchedChord.notes];
  } else {
    normalizedNotes = (Array.isArray(rawNotes) ? rawNotes : typeof rawNotes === 'string' ? [rawNotes] : [])
      .map(n => (typeof n === 'string' ? n.trim().toUpperCase() : String(n?.note || n?.id || '').trim().toUpperCase()))
      .filter(Boolean);
    const noteSet = new Set(normalizedNotes);
    if (typeof rawNotes === 'string' && resolveChordByToken(rawNotes)) {
      matchedChord = resolveChordByToken(rawNotes);
      normalizedNotes = [...matchedChord.notes];
    } else if (normalizedNotes.length === 1 && resolveChordByToken(normalizedNotes[0])) {
      matchedChord = resolveChordByToken(normalizedNotes[0]);
      normalizedNotes = [...matchedChord.notes];
    } else {
      for (const chord of Object.values(CHORD_HARMONIES)) {
        if (chord.notes.every(note => noteSet.has(note.toUpperCase()))) {
          if (!matchedChord || chord.mult > matchedChord.mult) matchedChord = chord;
        }
      }
    }
  }

  const prevList = sequenceFromInput
    ? sequenceFromInput.slice(0, -1)
    : (Array.isArray(rawHistory) ? rawHistory : (rawHistory?.previousChords || rawHistory?.progression || []))
        .map(item => resolveChordByToken(item))
        .filter(Boolean);
  const fullChain = matchedChord ? [...prevList, matchedChord] : prevList;
  const chainIds = fullChain.map(c => c.id);
  const chainShort = fullChain.map(c => c.shortId).join(' -> ');
  const isFullCadence = chainIds.length >= 3 &&
    chainIds.slice(-3)[0] === 'c_maj_triad' &&
    chainIds.slice(-3)[1] === 'f_maj7_dream' &&
    chainIds.slice(-3)[2] === 'g_sus4_sky';
  const auroraTier = isFullCadence ? 3 : (fullChain.length >= 3 ? 3 : fullChain.length === 2 ? 2 : (matchedChord ? 1 : 0));
  const cadenceBonus = isFullCadence ? 50 : (fullChain.length >= 3 ? 40 : fullChain.length === 2 ? 25 : 0);
  const auroraStage = auroraTier > 0 ? AURORA_TIERS[auroraTier - 1].label : '';

  const hasOffset = rawOffset !== undefined && rawOffset !== null && rawOffset !== '' && Number.isFinite(Number(rawOffset));
  const absOffset = hasOffset ? Math.abs(Number(rawOffset)) : Infinity;
  const duetResonance = hasOffset && absOffset <= 90;
  const chordMult = matchedChord ? matchedChord.mult : 1;
  const duetMult = duetResonance ? 1.5 : 1;
  const totalMult = Math.round(chordMult * duetMult * 1000) / 1000;
  const baseScore = 80;
  const chordScore = Math.round(baseScore * chordMult);
  const totalScore = Math.round(chordScore * duetMult) + cadenceBonus;
  const auroraTag = duetResonance ? '🌈天籁合奏极光' : auroraStage;

  return {
    matched: Boolean(matchedChord),
    chordId: matchedChord ? matchedChord.id : null,
    chord: matchedChord,
    name: matchedChord ? matchedChord.name : '🎶自由泛音',
    chordName: matchedChord ? matchedChord.name : '🎶自由泛音',
    notes: normalizedNotes,
    chordMult,
    duetResonance,
    duetMult,
    partnerSyncOffsetMs: hasOffset ? Number(rawOffset) : null,
    cadenceMatched: isFullCadence,
    cadenceBonus,
    chordProgression: chainShort || (matchedChord ? matchedChord.shortId : ''),
    auroraTier,
    auroraStage,
    mult: totalMult,
    totalMult,
    baseScore,
    chordScore,
    score: totalScore,
    totalScore,
    aurora: auroraTag,
    effect: auroraTag,
    banner: duetResonance
      ? `${matchedChord ? matchedChord.name + ' · ' : ''}${isFullCadence ? auroraStage + ' · ' : ''}🌈天籁合奏极光`
      : (isFullCadence ? `${matchedChord.name} · ${auroraStage}` : (matchedChord ? matchedChord.name : '🎶自由泛音')),
  };
}

const PIANO_RULES = Object.freeze({
  CHORD_HARMONIES,
  AURORA_TIERS,
  evalPianoHarmony,
  TIMBRES,
  SONGS,
  PRACTICE_MODES,
  PRACTICE_SPEED,
  practiceSlice,
  practiceInterval,
  beatPhase,
  errorHint,
});
if (typeof globalThis !== 'undefined') globalThis.PIANO_RULES = PIANO_RULES;
for (const fn of [practiceSlice, practiceInterval, beatPhase, errorHint]) {
  Object.assign(fn, { CHORD_HARMONIES, AURORA_TIERS, evalPianoHarmony, PIANO_RULES });
}
for (const arr of [TIMBRES, SONGS]) {
  Object.defineProperties(arr, {
    CHORD_HARMONIES: { value: CHORD_HARMONIES },
    evalPianoHarmony: { value: evalPianoHarmony },
    PIANO_RULES: { value: PIANO_RULES },
  });
}

// 拍点相位：0 在拍上、0.5 在两拍之间；偏移可做听看对齐。
export function beatPhase(nowMs, bpm = 100, offsetMs = 0) {
  const ms = 60000 / Math.max(30, Math.min(240, Number(bpm) || 100));
  const t = (Number(nowMs) || 0) - (Number(offsetMs) || 0);
  return (((t % ms) + ms) % ms) / ms;
}
// 力度层：上排轻、中排标准、下排稍重，让同一音色有可听出的强弱差别。
export const velocityForRow = rowIndex => (rowIndex === 0 ? 1.15 : rowIndex === 2 ? 0.85 : 1);
export const takeText = take => (Array.isArray(take) ? take : []).map(step => step.code.replace(/^Key/, '')).join(' ');
export const duetTurn = stepIndex => (Math.trunc(Number(stepIndex) || 0) % 2 === 0 ? 'A' : 'B');
// 跟弹错误分层：错音、漏音、时值偏短。
export function errorHint(expected, actual, index, keys) {
  const list = Array.isArray(keys) ? keys : [], at = Math.trunc(Number(index) || 0);
  const pos = list.indexOf(actual);
  if (pos > at) return { kind: 'missed', text: `漏掉了第 ${at + 1} 音「${expected}」，先补上它再继续。` };
  if (pos >= 0 && pos < at) return { kind: 'repeat', text: `第 ${at + 1} 音该按「${expected}」，刚才按的是前面的「${actual}」。` };
  return { kind: 'wrong', text: `第 ${at + 1} 音该按「${expected}」，刚才按的是「${actual}」。` };
}
export const sheetText = song => `《${song.name}》\n${song.keys.join(' ')}`;


// 每个音只有4个渐弱泛音，同时最多16个音；关闭面板/失焦立即回收全部声音节点。
