// 星梦裁缝铺的四轨、曲库、手工教学谱与判定纯逻辑。
// 轨道只负责呈现；谱面、判定与结算数据全部由这里的确定性函数生成，不读取运行时随机数。
export const TAILOR_LANES = [
  { key: 'D', code: 'KeyD', arrow: 'ArrowLeft', name: '粉色', color: '#f38eb3' },
  { key: 'F', code: 'KeyF', arrow: 'ArrowDown', name: '蓝色', color: '#79bde8' },
  { key: 'J', code: 'KeyJ', arrow: 'ArrowUp', name: '薄荷', color: '#7bc9ac' },
  { key: 'K', code: 'KeyK', arrow: 'ArrowRight', name: '紫色', color: '#b69ae5' },
];

export function tailorKeyLane(code) {
  return TAILOR_LANES.findIndex(lane => lane.code === code || lane.arrow === code);
}

export function fourLaneChart(chart, mirror = false) {
  const next = [0, 0];
  return chart.map(note => {
    const side = note.lane;
    const lane = side * 2 + next[side];
    next[side] = 1 - next[side];
    return { ...note, lane: mirror ? 3 - lane : lane };
  });
}

// ————————————————— 基础节拍 —————————————————
// 母曲固定 104 BPM；各短曲以编曲速率区分，stepDur 与实际音乐一致。
export const TAILOR_BASE_BPM = 104;
export const TAILOR_BASE_STEP = 60 / TAILOR_BASE_BPM / 2; // 八分音符 0.28846… 秒
export const CALIB_LIMIT_MS = 200;

const TAILOR_FABRICS = Object.freeze({
  velvet: Object.freeze({
    id: 'velvet', name: '丝绒华丽', tag: '✨华丽+15%', color: '#d95b82', bonus: 15,
    style: 'cool', favoredSongs: Object.freeze(['star', 'noon', 'gala']), crestTitle: '绯夜丝绒·华彩高定印',
  }),
  organza: Object.freeze({
    id: 'organza', name: '欧根纱清新', tag: '🍃清新+15%', color: '#7bc9ac', bonus: 15,
    style: 'fresh', favoredSongs: Object.freeze(['dawn', 'tutorial', 'rain']), crestTitle: '晨露欧根纱·森风轻羽印',
  }),
  brocade: Object.freeze({
    id: 'brocade', name: '云锦典雅', tag: '🌙典雅+18%', color: '#d4a64a', bonus: 18,
    style: 'elegant', favoredSongs: Object.freeze(['noon', 'star', 'rain', 'gala']), crestTitle: '流金云锦·宫廷典雅印',
  }),
  lace: Object.freeze({
    id: 'lace', name: '蕾丝甜美', tag: '🎀甜美+15%', color: '#f38eb3', bonus: 15,
    style: 'sweet', favoredSongs: Object.freeze(['dawn', 'noon', 'market']), crestTitle: '蜜糖蕾丝·星梦甜心印',
  }),
});

const COUTURE_STAGES = Object.freeze([
  Object.freeze({ id: 'pattern', step: 1, min: 0, max: 0.25, name: '① 裁剪打版', rangeText: '0~25%', banner: '① 裁剪打版 · 省道对位与胚布立裁' }),
  Object.freeze({ id: 'stitch', step: 2, min: 0.25, max: 0.55, name: '② 金针缝合', rangeText: '25~55%', banner: '② 金针缝合 · 腰封收拢与裙摆拼接' }),
  Object.freeze({ id: 'embroidery', step: 3, min: 0.55, max: 0.80, name: '③ 珠绣缀饰', rangeText: '55~80%', banner: '③ 珠绣缀饰 · 蕾丝锁边与星芒珠绣' }),
  Object.freeze({ id: 'couture', step: 4, min: 0.80, max: 1.0, name: '④ 副歌闪耀成衣', rangeText: '80~100%', banner: '④ 副歌闪耀成衣 · 金线流光高定礼服' }),
]);

const finiteNum = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };

function evalCoutureStage(stateOrProgress = 0, opts = {}) {
  const isObj = stateOrProgress && typeof stateOrProgress === 'object';
  let ratio = 0;
  if (typeof stateOrProgress === 'number' && Number.isFinite(stateOrProgress)) {
    ratio = stateOrProgress > 1 ? stateOrProgress / 100 : stateOrProgress;
  } else if (isObj) {
    if (typeof stateOrProgress.progress === 'number' && Number.isFinite(stateOrProgress.progress)) {
      ratio = stateOrProgress.progress > 1 ? stateOrProgress.progress / 100 : stateOrProgress.progress;
    } else {
      const sewn = Math.max(0, finiteNum(stateOrProgress.sewn, 0));
      const total = Math.max(0, finiteNum(stateOrProgress.total, 0));
      ratio = total > 0 ? sewn / total : (sewn > 0 ? Math.min(1, sewn / 28) : 0);
    }
  }
  const progress = Math.max(0, Math.min(1, ratio));
  const stage = progress < 0.25 ? COUTURE_STAGES[0]
    : progress < 0.55 ? COUTURE_STAGES[1]
    : progress < 0.80 ? COUTURE_STAGES[2]
    : COUTURE_STAGES[3];
  const marvelousCount = Math.max(0, finiteNum(isObj ? (stateOrProgress.stats?.marvelous ?? stateOrProgress.marvelous ?? 0) : (opts?.marvelous ?? 0), 0));
  const combo = Math.max(0, finiteNum(isObj ? (stateOrProgress.combo ?? stateOrProgress.maxCombo ?? 0) : (opts?.combo ?? 0), 0));
  const feverActive = Boolean((isObj && (stateOrProgress.feverActive || stateOrProgress.fever)) || opts?.fever);
  const encoreActive = Boolean((isObj && stateOrProgress.encoreTransformed) || opts?.encore);
  const lusterTier = encoreActive ? 'encore_radiance'
    : feverActive ? 'fever_gold'
    : (marvelousCount >= 3 || combo >= 6) ? 'marvelous_shimmer' : 'base_craft';
  return {
    id: stage.id,
    step: stage.step,
    index: stage.step - 1,
    name: stage.name,
    rangeText: stage.rangeText,
    banner: stage.banner,
    progress: Number(progress.toFixed(3)),
    pct: Math.round(progress * 100),
    marvelousCount,
    combo,
    feverActive,
    encoreActive,
    lusterTier,
    label: `${stage.name} (${stage.rangeText})`,
  };
}

function evalFabricSongHarmony(fabricOrState = 'velvet', songIdArg = 'dawn', statsArg = {}) {
  const fromGameObj = fabricOrState && typeof fabricOrState === 'object' && ('fabricId' in fabricOrState || 'songId' in fabricOrState);
  const rawFabId = fromGameObj ? fabricOrState.fabricId : (typeof fabricOrState === 'object' ? fabricOrState?.id : fabricOrState);
  const rawSongId = fromGameObj ? (fabricOrState.songId || songIdArg) : (typeof songIdArg === 'object' ? songIdArg?.id : songIdArg);
  const ctx = fromGameObj ? fabricOrState : (statsArg && typeof statsArg === 'object' ? statsArg : {});
  const fab = TAILOR_FABRICS[rawFabId] || TAILOR_FABRICS.velvet;
  const sId = rawSongId || 'dawn';
  const songName = ctx.endless ? '无尽营业曲' : sId === 'tutorial' ? '手工教学谱'
    : tailorSong(sId).name;
  const matched = fab.favoredSongs.includes(sId);
  const tier = matched ? 'signature' : 'harmonious';
  const harmonyLabel = matched ? '🌟天作之合' : '✨匠心混搭';
  const harmonyMult = matched ? 1.2 : 1.1;
  const harmonyBonus = fab.bonus + (matched ? 12 : 5);
  const marvelousCount = Math.max(0, finiteNum(ctx?.stats?.marvelous ?? ctx?.marvelous ?? 0, 0));
  const encoreActive = Boolean(ctx?.encoreTransformed);
  const grade = ctx?.grade || 'S';
  const craftBonus = Math.min(25, marvelousCount * 2 + (encoreActive ? 8 : 0));
  const totalBonus = harmonyBonus + craftBonus;
  const coutureCrest = Object.freeze({
    id: `${fab.id}_${sId}_${grade}`,
    title: fab.crestTitle,
    fabricId: fab.id,
    fabricName: fab.name,
    fabricTag: fab.tag,
    style: fab.style,
    songId: sId,
    songName,
    grade,
    matched,
    harmonyLabel,
    harmonyMult,
    bonusScore: totalBonus,
    marvelousCount,
    inscription: `${fab.name}×《${songName}》${harmonyLabel}（${fab.tag} · 匠心共鸣+${totalBonus}）`,
  });
  return {
    fabricId: fab.id,
    fabricName: fab.name,
    fabricTag: fab.tag,
    style: fab.style,
    songId: sId,
    songName,
    matched,
    tier,
    harmonyLabel,
    harmonyMult,
    multiplier: harmonyMult,
    bonus: totalBonus,
    bonusScore: totalBonus,
    harmonyBonus,
    craftBonus,
    coutureCrest,
    label: `${fab.name} × ${songName} · ${harmonyLabel} (+${totalBonus})`,
  };
}

function forgeCoutureCrest(stateOrOpts = {}, songIdArg, statsArg) {
  return evalFabricSongHarmony(stateOrOpts, songIdArg, statsArg).coutureCrest;
}

// 《世界计划 / 闪耀暖暖》副歌闪耀变装演出（Encore Runway Transformation）与返场交响加分小节
function triggerEncoreTransformation(state = {}, opts = {}) {
  const target = state && typeof state === 'object' ? state : {};
  const combo = Math.max(0, finiteNum(target.combo ?? target.maxCombo ?? 0, 0));
  const explicitNonClimax = (target.fever === false || target.feverActive === false) &&
    (target.section === 'verse' || target.sectionId === 'verse' || target.section === 'bridge' || target.sectionId === 'bridge') &&
    !target.climax && !target.isClimax && !opts?.force;
  const inClimaxOrFever = Boolean(
    opts?.force ||
    target.fever ||
    target.feverActive ||
    target.climax ||
    target.isClimax ||
    target.section === 'chorus' ||
    target.section === 'climax' ||
    target.sectionId === 'chorus' ||
    target.sectionId === 'climax' ||
    target.moodId === 'chorus' ||
    !explicitNonClimax
  );
  const active = Boolean(opts?.force || (combo >= 8 && inClimaxOrFever));
  target.encoreTransformed = active;
  target.scoreMult = active ? 1.35 : 1.0;
  target.encoreScoreMult = target.scoreMult;
  target.runwaySpotlight = active;
  target.aura = active ? 'runway_spotlight' : 'none';
  target.encoreAura = target.aura;
  target.encoreBanner = active ? '✨副歌闪耀变装 (Encore Runway Transformation)' : '';
  if (active) {
    if (target.mqHalo) target.mqHalo.visible = true;
    if (target.skirtGoldTrim) target.skirtGoldTrim.visible = true;
    if (target.mannequinParts?.[1]) target.mannequinParts[1].visible = true;
    if (target.encoreEl) {
      target.encoreEl.dataset.tailorEncore = 'active';
      target.encoreEl.classList.add('active');
      target.encoreEl.style.opacity = '1';
      target.encoreEl.lastChild.textContent = '✨副歌闪耀变装 · 👑返场闪耀大奖 演出评价 +120';
    }
  }
  return {
    transformed: active,
    encoreTransformed: active,
    scoreMult: target.scoreMult,
    aura: target.aura,
    runwaySpotlight: active,
    title: target.encoreBanner,
    banner: active ? '✨副歌闪耀变装 ×1.35' : '',
  };
}

function evalEncoreBonusBar(stats = {}) {
  const target = stats && typeof stats === 'object' ? stats : {};
  const bonus = 120;
  const badge = '👑返场闪耀大奖';
  const res = {
    passed: true,
    unlocked: true,
    bonus,
    bonusPoints: bonus,
    points: bonus,
    scoreBonus: bonus,
    scoreMult: 1.35,
    badge,
    label: `${badge} +${bonus}`,
    banner: `✨副歌闪耀变装 · ${badge} +${bonus}`,
  };
  target.encoreBonusPoints = bonus;
  target.encoreBadge = badge;
  if (target.encoreEl) {
    target.encoreEl.dataset.tailorEncore = 'bonus';
    target.encoreEl.classList.add('active');
    target.encoreEl.style.opacity = '1';
    target.encoreEl.lastChild.textContent = `✨副歌闪耀变装 · ${badge} 演出评价 +${bonus}`;
  }
  return res;
}

const _tailorDiffs = {
  standard: Object.freeze({
    id: 'standard', name: '标准', tone: '#f0679a',
    hitWindow: 0.27, perfectWindow: 0.1, longTolerance: 0.22,
    blurb: '判定窗 ±0.27 秒，双声部按谱面全手打',
  }),
  easy: Object.freeze({
    id: 'easy', name: '轻松', tone: '#7fc4f5',
    hitWindow: 0.34, perfectWindow: 0.15, longTolerance: 0.34,
    blurb: '判定窗 ±0.34 秒，AI 固定 Good 级补位，长按松手更宽容',
  }),
  master: Object.freeze({
    id: 'master', name: '大师', tone: '#b685f0',
    hitWindow: 0.22, perfectWindow: 0.08, longTolerance: 0.18,
    blurb: '判定窗 ±0.22 秒，四轨加密针脚与长针脚包边挑战',
  }),
};
for (const [k, v] of Object.entries({
  fabrics: TAILOR_FABRICS,
  coutureStages: COUTURE_STAGES,
  evalCoutureStage,
  evalFabricSongHarmony,
  forgeCoutureCrest,
  triggerEncoreTransformation,
  evalEncoreBonusBar,
})) {
  Object.defineProperty(_tailorDiffs, k, { value: v, enumerable: false });
  if (k !== 'fabrics') Object.defineProperty(TAILOR_LANES, k, { value: v, enumerable: false });
}
export const TAILOR_DIFFICULTIES = Object.freeze(_tailorDiffs);
export const DEFAULT_DIFFICULTY = 'standard';

// 声部选择的是「自己要练哪一边」，AI 只接手另一侧；全轨表示不用 AI。
export const TAILOR_VOICES = Object.freeze({
  left: Object.freeze({ id: 'left', name: '左声部', aiSide: 'right', desc: '只按左 2 轨，AI 缝右 2 轨' }),
  right: Object.freeze({ id: 'right', name: '右声部', aiSide: 'left', desc: '只按右 2 轨，AI 缝左 2 轨' }),
  both: Object.freeze({ id: 'both', name: '全轨', aiSide: null, desc: '左右都自己按，不用 AI' }),
});
export const DEFAULT_VOICE = 'left';
export const VOICE_ORDER = Object.freeze(['left', 'right', 'both']);

export function aiLanesFor(voiceId) {
  const voice = TAILOR_VOICES[voiceId] || TAILOR_VOICES[DEFAULT_VOICE];
  if (voice.aiSide === 'right') return [2, 3];
  if (voice.aiSide === 'left') return [0, 1];
  return [];
}

export function voiceLabel(voiceId, coop) {
  const voice = TAILOR_VOICES[voiceId] || TAILOR_VOICES[DEFAULT_VOICE];
  if (coop) return '双人同屏（无 AI）';
  if (voice.aiSide === 'right') return 'AI 右2轨 · 固定 Good 级';
  if (voice.aiSide === 'left') return 'AI 左2轨 · 固定 Good 级';
  return '无辅助 · 全轨手动';
}

// ————————————————— 手工曲库 —————————————————
// 记谱：每小节 8 个八分音符槽位。
//   '-' 空；'0'..'3' 普通音符（轨道号）；'a'..'d' 4 步长按起点（轨道 0..3）；'A'..'D' 8 步长按起点
// 小节可以写成字符串，也可以写成 { s, add, sec, duet }：
//   add 是 [[槽位, 轨道], …] 的同刻补音，用来写左右同步和弦；duet 标记轮答/和弦组。
const LONG_4 = { a: 0, b: 1, c: 2, d: 3 };
const LONG_8 = { A: 0, B: 1, C: 2, D: 3 };

export const TAILOR_SONGS = Object.freeze([
  Object.freeze({
    id: 'dawn', name: '晨光缝纫曲', style: '轻快 4/4 · 稳拍与长针脚', track: 'tailor',
    rate: 1, bpm: TAILOR_BASE_BPM, duration: 36,
    corePoints: '第 3 小节稳拍四连点；第 7 小节副歌加密；第 11 小节双手长针脚',
    sections: Object.freeze([
      Object.freeze({ id: 'intro', name: '前奏', from: 0, to: 2 }),
      Object.freeze({ id: 'verse', name: '主歌', from: 2, to: 6 }),
      Object.freeze({ id: 'chorus', name: '副歌', from: 6, to: 10 }),
      Object.freeze({ id: 'bridge', name: '过门', from: 10, to: 12 }),
      Object.freeze({ id: 'outro', name: '收尾', from: 12, to: 15 }),
    ]),
    bars: Object.freeze([
      '0---1---', '0---1---',
      '0-1-0-1-', '01--1-0-', '0-1-2-3-', '01--12--',
      '0-1-3-2-', '01-2-3-0', '0-2-1-3-', { s: '0-------', add: [[0, 1], [0, 2], [0, 3]] },
      'a---b---', 'd---c---',
      '0---1---', '0---1---', '--------',
    ]),
  }),
  Object.freeze({
    id: 'noon', name: '午后圆舞线', style: '舒缓 3 连音感 · 切分与双声部和弦', track: 'tailor_waltz',
    rate: 0.92, bpm: Math.round(TAILOR_BASE_BPM * 0.92), duration: 42,
    corePoints: '第 3 小节切分错拍；第 7 小节副歌左右同拍和弦；第 12 小节左右分开长针脚',
    sections: Object.freeze([
      Object.freeze({ id: 'intro', name: '前奏', from: 0, to: 2 }),
      Object.freeze({ id: 'verse', name: '主歌', from: 2, to: 6 }),
      Object.freeze({ id: 'chorus', name: '副歌', from: 6, to: 11 }),
      Object.freeze({ id: 'bridge', name: '过门', from: 11, to: 13 }),
      Object.freeze({ id: 'outro', name: '收尾', from: 13, to: 16 }),
    ]),
    bars: Object.freeze([
      '1---0---', '1---0---',
      '-0--1---', '0-1--0-1', '--0-1---', '0--1-0--',
      { s: '0-----1-', add: [[0, 2], [4, 3]], duet: { kind: 'chord', id: 'noon-c1', part: 'both' } },
      { s: '0-----1-', add: [[0, 2], [4, 3]], duet: { kind: 'chord', id: 'noon-c1', part: 'both' } },
      '0-2-1-3-',
      { s: '0-----1-', add: [[0, 2], [4, 3]], duet: { kind: 'chord', id: 'noon-c2', part: 'both' } },
      { s: '0-------', add: [[0, 1], [0, 2], [0, 3]], duet: { kind: 'chord', id: 'noon-c2', part: 'both' } },
      'a---c---', 'b---d---',
      '1---0---', '1---0---', '--------',
    ]),
  }),
  Object.freeze({
    id: 'star', name: '星夜双声部', style: '快板对唱 · 左右轮答与同步和弦', track: 'tailor_star',
    rate: 1.16, bpm: Math.round(TAILOR_BASE_BPM * 1.16), duration: 34,
    corePoints: '第 6 小节左句先行、第 8 小节右句接答；第 10 小节副歌左右同拍和弦；第 13 小节双手长针脚',
    sections: Object.freeze([
      Object.freeze({ id: 'intro', name: '前奏', from: 0, to: 2 }),
      Object.freeze({ id: 'verse', name: '主歌', from: 2, to: 5 }),
      Object.freeze({ id: 'call', name: '轮答段', from: 5, to: 9 }),
      Object.freeze({ id: 'chorus', name: '副歌', from: 9, to: 13 }),
      Object.freeze({ id: 'outro', name: '收尾', from: 13, to: 16 }),
    ]),
    bars: Object.freeze([
      '0---1---', '0---1---',
      '0-1-0-1-', '01--10--', 'a---2-3-',
      { s: '0-1-0-1-', duet: { kind: 'call', id: 'star-k1', part: 'left' } },
      { s: '01--1-0-', duet: { kind: 'call', id: 'star-k1', part: 'left' } },
      { s: '2-3-2-3-', duet: { kind: 'call', id: 'star-k1', part: 'right' } },
      { s: '23--3-2-', duet: { kind: 'call', id: 'star-k1', part: 'right' } },
      { s: '0-----1-', add: [[0, 2], [4, 3]], duet: { kind: 'chord', id: 'star-ch1', part: 'both' } },
      { s: '0-----1-', add: [[0, 2], [4, 3]], duet: { kind: 'chord', id: 'star-ch1', part: 'both' } },
      { s: '0-------', add: [[0, 1], [0, 2], [0, 3]], duet: { kind: 'chord', id: 'star-ch1', part: 'both' } },
      '--------',
      'c-------', '1---0---', '--------',
    ]),
  }),
  Object.freeze({
    id: 'rain', name: '雨檐长线', style: '慢板抒情 · 长针脚与左右换手', track: 'tailor_rain',
    rate: 0.85, bpm: Math.round(TAILOR_BASE_BPM * 0.85), duration: 48,
    corePoints: '开头左右各一段长针脚；第 7 小节长短交替；第 12 小节左右轮答；结尾双手换长线',
    sections: Object.freeze([
      Object.freeze({ id: 'intro', name: '前奏', from: 0, to: 2 }),
      Object.freeze({ id: 'verse', name: '主歌', from: 2, to: 6 }),
      Object.freeze({ id: 'chorus', name: '副歌', from: 6, to: 11 }),
      Object.freeze({ id: 'bridge', name: '过门', from: 11, to: 14 }),
      Object.freeze({ id: 'outro', name: '收尾', from: 14, to: 17 }),
    ]),
    bars: Object.freeze([
      'a-------', 'c-------',
      '0---1---', 'c---2---', '0-1-b---', 'd-------',
      '0-2-c---', 'b---3---', '1-2-3-2-', 'a---c---',
      { s: '0-------', add: [[0, 3]], duet: { kind: 'chord', id: 'rain-c1', part: 'both' } },
      { s: 'b---1-0-', duet: { kind: 'call', id: 'rain-k1', part: 'left' } },
      { s: 'c---2-3-', duet: { kind: 'call', id: 'rain-k1', part: 'right' } },
      { s: '0-----1-', add: [[0, 2], [6, 3]], duet: { kind: 'chord', id: 'rain-c2', part: 'both' } },
      'a---2---', '0---3---', '--------',
    ]),
  }),
  Object.freeze({
    id: 'market', name: '花市小步舞', style: '俏皮切分 · 附点跳步', track: 'tailor_market',
    rate: 1.08, bpm: Math.round(TAILOR_BASE_BPM * 1.08), duration: 44,
    corePoints: '开头就是附点跳步；第 3 小节踩后半拍；第 9 小节左右来回跳；第 15 小节左右轮答',
    sections: Object.freeze([
      Object.freeze({ id: 'intro', name: '前奏', from: 0, to: 2 }),
      Object.freeze({ id: 'verse', name: '主歌', from: 2, to: 8 }),
      Object.freeze({ id: 'chorus', name: '副歌', from: 8, to: 14 }),
      Object.freeze({ id: 'bridge', name: '过门', from: 14, to: 17 }),
      Object.freeze({ id: 'outro', name: '收尾', from: 17, to: 20 }),
    ]),
    bars: Object.freeze([
      '0--0-1--', '2--2-3--',
      '0--0-1-2', '--2-1-0-', '3--3-2-1', '--1-2-3-', '0--0-1-2', '--3-2-0-',
      '0-2-0-1-', '3---3-2-', '1-3-1-2-', '2---a---', '0--1--2-',
      { s: '0-------', add: [[0, 1], [0, 2], [0, 3]], duet: { kind: 'chord', id: 'market-c1', part: 'both' } },
      { s: '0-1-0---', duet: { kind: 'call', id: 'market-k1', part: 'left' } },
      { s: '2-3-2---', duet: { kind: 'call', id: 'market-k1', part: 'right' } },
      'b---d---',
      '0--0-1--', '2--2-3--', '--------',
    ]),
  }),
  Object.freeze({
    id: 'gala', name: '谢幕星光', style: '全曲最快 · 连奏、轮答与和弦', track: 'tailor_gala',
    rate: 1.28, bpm: Math.round(TAILOR_BASE_BPM * 1.28), duration: 44,
    corePoints: '第 3 小节四轨连奏；第 9 小节两轮左右轮答；第 13 小节副歌和弦；第 20 小节双手长针脚谢幕',
    sections: Object.freeze([
      Object.freeze({ id: 'intro', name: '前奏', from: 0, to: 2 }),
      Object.freeze({ id: 'verse', name: '主歌', from: 2, to: 8 }),
      Object.freeze({ id: 'call', name: '轮答段', from: 8, to: 12 }),
      Object.freeze({ id: 'chorus', name: '副歌', from: 12, to: 19 }),
      Object.freeze({ id: 'bridge', name: '过门', from: 19, to: 21 }),
      Object.freeze({ id: 'outro', name: '收尾', from: 21, to: 24 }),
    ]),
    bars: Object.freeze([
      '0-0-1---', '2-2-3---',
      '0-1-2-3-', '2---2-1-', '3-2-1-0-', '1---a---', '0-1-2-3-', '3---1-2-',
      { s: '0-1-0-1-', duet: { kind: 'call', id: 'gala-k1', part: 'left' } },
      { s: '2-3-2-3-', duet: { kind: 'call', id: 'gala-k1', part: 'right' } },
      { s: '01--1-0-', duet: { kind: 'call', id: 'gala-k2', part: 'left' } },
      { s: '23--3-2-', duet: { kind: 'call', id: 'gala-k2', part: 'right' } },
      { s: '0---1---', add: [[0, 2], [4, 3]], duet: { kind: 'chord', id: 'gala-c1', part: 'both' } },
      { s: '0---1---', add: [[0, 2], [4, 3]], duet: { kind: 'chord', id: 'gala-c1', part: 'both' } },
      '0-2-1-3-', '3-1-2-0-',
      { s: '0-1-0-1-', add: [[0, 3], [4, 2]], duet: { kind: 'chord', id: 'gala-c2', part: 'both' } },
      'a---c---',
      { s: '0-------', add: [[0, 1], [0, 2], [0, 3]], duet: { kind: 'chord', id: 'gala-c3', part: 'both' } },
      'b---d---', 'c---a---',
      '0---3---', '1---2---', '--------',
    ]),
  }),
]);
export const TAILOR_SONG_ORDER = Object.freeze(TAILOR_SONGS.map(song => song.id));
export function tailorSong(id) {
  return TAILOR_SONGS.find(song => song.id === id) || TAILOR_SONGS[0];
}
Object.assign(tailorSong, {
  fabrics: TAILOR_FABRICS,
  coutureStages: COUTURE_STAGES,
  evalCoutureStage,
  evalFabricSongHarmony,
  forgeCoutureCrest,
  triggerEncoreTransformation,
  evalEncoreBonusBar,
});

// 一首完整手工教学谱：稳拍 → 切分 → 长按 → 双声部，每课 4 小节，中间留一拍空档读提示。
export const TAILOR_LESSONS = Object.freeze([
  Object.freeze({
    id: 'steady', name: '第一课 · 稳拍', tip: '每拍一下，左右手交替按，不用抢速度', from: 0, to: 4,
    bars: Object.freeze(['0-1-0-1-', '1-0-1-0-', '0-0-1-1-', '0---1---']),
  }),
  Object.freeze({
    id: 'sync', name: '第二课 · 切分', tip: '把重音落在拍与拍之间，跟着音乐摆一下', from: 5, to: 9,
    bars: Object.freeze(['-0--1---', '--0-1-0-', '-0-1--0-', '--0--1--']),
  }),
  Object.freeze({
    id: 'long', name: '第三课 · 长按', tip: '按住针脚到虚线尾端再松手，松早了会断线', from: 10, to: 14,
    bars: Object.freeze(['a-------', 'b-------', 'a---b---', 'c-------']),
  }),
  Object.freeze({
    id: 'duet', name: '第四课 · 双声部', tip: '左右同拍就是双声部；一前一后就是轮答', from: 15, to: 19,
    bars: Object.freeze([
      { s: '0-------', add: [[0, 2]] },
      { s: '1-------', add: [[0, 3]] },
      '-0--2---',
      { s: '0-------', add: [[0, 1], [0, 2], [0, 3]] },
    ]),
  }),
]);
export const TAILOR_TUTORIAL_DURATION = 47;
export const TAILOR_TUTORIAL_ID = 'tutorial';

// ————————————————— 谱面生成 —————————————————
function laneOfSymbol(ch) {
  if (ch >= '0' && ch <= '3') return Number(ch);
  return -1;
}

function parseBar(bar, barIndex, stepDur, section) {
  const text = typeof bar === 'string' ? bar : bar.s;
  const meta = typeof bar === 'string' ? null : bar;
  const notes = [];
  if (typeof text !== 'string' || text.length !== 8) throw new Error('裁缝谱小节必须是 8 个槽位：' + text);
  const occupied = new Set();
  const push = (step, lane, durSteps) => {
    const key = step + ':' + lane;
    if (occupied.has(key)) throw new Error('裁缝谱同槽同轨重复：' + text);
    occupied.add(key);
    notes.push(makeNote(step, lane, durSteps, barIndex, stepDur, section, meta));
  };
  for (let step = 0; step < 8; step++) {
    const ch = text[step];
    if (!ch || ch === '-') continue;
    const lane = laneOfSymbol(ch);
    if (lane >= 0) { push(step, lane, 0); continue; }
    const long4 = Object.hasOwn(LONG_4, ch), long8 = Object.hasOwn(LONG_8, ch);
    if (!long4 && !long8) throw new Error('裁缝谱含有未知音符：' + ch);
    const length = long4 ? 4 : 8;
    if (step + length > 8) throw new Error('长针脚不能跨小节：' + text);
    for (let i = 1; i < length; i++) if (text[step + i] !== '-') throw new Error('长针脚占用槽位必须留空：' + text);
    push(step, long4 ? LONG_4[ch] : LONG_8[ch], length);
  }
  for (const pair of meta?.add || []) {
    const [step, lane] = pair;
    if (!Number.isInteger(step) || step < 0 || step > 7 || !Number.isInteger(lane) || lane < 0 || lane > 3) throw new Error('裁缝谱同刻补音无效：' + text);
    push(step, lane, 0);
  }
  return notes;
}

function makeNote(step, lane, durSteps, barIndex, stepDur, section, meta) {
  const note = {
    time: (barIndex * 8 + step) * stepDur,
    lane,
    dur: durSteps * stepDur,
    durSteps,
    bar: barIndex,
    step,
    section,
    part: lane < 2 ? 'left' : 'right',
  };
  if (meta?.duet) {
    note.duet = meta.duet.id;
    note.duetKind = meta.duet.kind;
    note.duetPart = meta.duet.part || note.part;
  }
  return note;
}

function sectionsOf(song) {
  return song.sections || [];
}
export function sectionIdAtBar(song, barIndex) {
  for (const section of sectionsOf(song)) if (barIndex >= section.from && barIndex < section.to) return section.id;
  return 'verse';
}
export function sectionName(song, id) {
  return sectionsOf(song).find(section => section.id === id)?.name || id;
}

export function songStepDur(song) {
  return TAILOR_BASE_STEP / (song?.rate || 1);
}

function enrichMasterBar(notes, barIndex, stepDur, section) {
  if (!notes.length || section === 'outro') return notes;
  const busy = Array.from({ length: 8 }, () => new Set());
  for (const n of notes) {
    const span = Math.max(1, n.durSteps || 0);
    for (let s = n.step; s < Math.min(8, n.step + span); s++) busy[s].add(n.lane);
  }
  const out = [...notes];
  const holdStart = barIndex % 2 === 0 ? 0 : 4;
  const holdLane = (barIndex + 2) % 4;
  if ([0, 1, 2, 3].every((d) => !busy[holdStart + d].has(holdLane))) {
    for (let d = 0; d < 4; d++) busy[holdStart + d].add(holdLane);
    out.push(makeNote(holdStart, holdLane, 4, barIndex, stepDur, section, null));
  }
  const extraSteps = section === 'chorus' || section === 'call' ? [1, 2, 3, 5, 6, 7] : [2, 4, 6];
  for (const step of extraSteps) {
    if (busy[step].size >= 2) continue;
    const lane = (barIndex + step) % 4;
    if (!busy[step].has(lane)) {
      busy[step].add(lane);
      out.push(makeNote(step, lane, 0, barIndex, stepDur, section, null));
    }
  }
  return out;
}

// 加密谱的长按尾端可能恰好碰到同轨下一颗。留出一个八分音符给玩家松手再按。
function finishTailorChart(chart, stepDur) {
  chart.sort((a, b) => a.time - b.time || a.lane - b.lane);
  const previous = [];
  for (const note of chart) {
    const last = previous[note.lane];
    if (last?.dur && last.time + last.dur >= note.time - 1e-6) {
      last.durSteps = Math.max(1, Math.round((note.time - last.time) / stepDur) - 1);
      last.dur = last.durSteps * stepDur;
    }
    previous[note.lane] = note;
  }
  return chart;
}

export function buildSongChart(songId, difficultyId = DEFAULT_DIFFICULTY) {
  const song = tailorSong(songId);
  const stepDur = songStepDur(song);
  const isMaster = difficultyId === 'master';
  const chart = [];
  song.bars.forEach((bar, barIndex) => {
    const sec = sectionIdAtBar(song, barIndex);
    const parsed = parseBar(bar, barIndex, stepDur, sec);
    chart.push(...(isMaster ? enrichMasterBar(parsed, barIndex, stepDur, sec) : parsed));
  });
  return finishTailorChart(chart, stepDur);
}

// 教学谱按四课拼成一整首，音符带 lesson 标记；课与课之间是 1 小节空档。
export function buildTutorialChart(difficultyId = DEFAULT_DIFFICULTY) {
  const stepDur = TAILOR_BASE_STEP;
  const isMaster = difficultyId === 'master';
  const chart = [];
  let barIndex = 0;
  TAILOR_LESSONS.forEach((lesson, lessonIndex) => {
    lesson.bars.forEach((bar) => {
      const base = parseBar(bar, barIndex, stepDur, 'lesson');
      const notes = isMaster ? enrichMasterBar(base, barIndex, stepDur, 'lesson') : base;
      notes.forEach((note) => { note.lesson = lesson.id; note.lessonIndex = lessonIndex; note.lessonName = lesson.name; });
      chart.push(...notes);
      barIndex++;
    });
    barIndex++; // 课间空小节
  });
  return finishTailorChart(chart, stepDur);
}

export function tutorialLessonAt(chart, time) {
  let current = null;
  for (const note of chart) {
    if (note.time > time + 1e-6) break;
    current = note.lessonIndex;
  }
  return current;
}

export function chartDuration(chart, fallback = 30) {
  let last = 0;
  for (const note of chart) last = Math.max(last, note.time + (note.dur || 0));
  return last || fallback;
}

export function chartSection(chart, time) {
  let id = chart.length ? chart[0].section : 'intro';
  for (const note of chart) {
    if (note.time > time + 1e-6) break;
    id = note.section;
  }
  return id;
}

// 轮答与同步和弦的组：组内每个音符都必须命中，双声部才成立。
export function duetGroups(chart) {
  const groups = new Map();
  for (const note of chart) {
    if (!note.duet) continue;
    let group = groups.get(note.duet);
    if (!group) {
      group = { id: note.duet, kind: note.duetKind, notes: [], done: false };
      groups.set(note.duet, group);
    }
    group.notes.push(note);
  }
  for (const group of groups.values()) group.notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  return [...groups.values()];
}

// ————————————————— 判定 —————————————————
export function offsetOf(pressSeconds, noteSeconds, calibMs = 0) {
  return Math.round(((pressSeconds - noteSeconds) * 1000) - calibMs);
}

export function judgeOffset(offsetMs, difficultyId = DEFAULT_DIFFICULTY) {
  const norm = difficultyId === 'normal' ? 'standard' : difficultyId;
  const diff = TAILOR_DIFFICULTIES[norm] || TAILOR_DIFFICULTIES[DEFAULT_DIFFICULTY];
  const abs = Math.abs(offsetMs);
  const grade = abs < diff.perfectWindow * 1000 ? 'perfect' : abs < diff.hitWindow * 1000 ? 'good' : 'miss';
  return { grade, marvelous: abs <= 45, early: offsetMs < 0, offsetMs };
}

export function sanitizeCalibration(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const clamped = Math.max(-CALIB_LIMIT_MS, Math.min(CALIB_LIMIT_MS, value));
  return Math.round(clamped);
}

export function medianOffset(samples) {
  const clean = (Array.isArray(samples) ? samples : []).map(sanitizeCalibration).filter((v) => v !== null).sort((a, b) => a - b);
  if (!clean.length) return null;
  const mid = clean.length >> 1;
  return clean.length % 2 ? clean[mid] : Math.round((clean[mid - 1] + clean[mid]) / 2);
}

export const CALIBRATION_TAPS = 10;
export const CALIBRATION_PERIOD = 620;

// 切回前台后重排下一拍，保留已经完成的样本，丢掉未发声的预点。
export function rearmCalibration(calib, now) {
  calib.beatAt = null;
  calib.pendingAt = null;
  calib.tapped = false;
  calib.nextAt = now + CALIBRATION_PERIOD;
}

export function calibrationOffset(calib, now) {
  if (!calib?.active || calib.beatAt === null || !Number.isFinite(now)) return null;
  if (calib.samples.length >= CALIBRATION_TAPS) return null;
  // 后半拍的预点等到下一拍实际发出再记，以便得到负偏移。
  if (now > (calib.beatAt + calib.nextAt) / 2) {
    if (now <= calib.nextAt && calib.pendingAt == null) calib.pendingAt = now;
    return null;
  }
  const offset = Math.round(now - calib.beatAt);
  if (calib.tapped || Math.abs(offset) > 320) return null;
  calib.tapped = true;
  calib.samples.push(offset);
  return offset;
}

// 结算用：早/晚倾向与 7 段误差分布。
export function summarizeTiming(offsets) {
  const clean = (Array.isArray(offsets) ? offsets : []).map((v) => Math.round(Number(v))).filter(Number.isFinite).map((v) => Math.max(-400, Math.min(400, v)));
  const count = clean.length;
  const bins = [0, 0, 0, 0, 0, 0, 0];
  const edges = [-Infinity, -120, -60, -30, 30, 60, 120, Infinity];
  let early = 0, late = 0, sum = 0;
  for (const value of clean) {
    sum += value;
    if (value < -30) early++;
    else if (value > 30) late++;
    let bin = 0;
    while (bin < 6 && value >= edges[bin + 1]) bin++;
    bins[bin]++;
  }
  const mean = count ? Math.round(sum / count) : 0;
  const earlyPct = count ? Math.round((early / count) * 100) : 0;
  const latePct = count ? Math.round((late / count) * 100) : 0;
  const mixed = count >= 5 && earlyPct >= 25 && latePct >= 25;
  const label = mixed ? '忽早忽晚' : !count ? '暂无判定' : Math.abs(mean) <= 20 ? '节奏均衡' : mean < 0 ? '偏早' : '偏晚';
  return { count, mean, early, late, earlyPct, latePct, bins, label };
}

// 诊断只作提示。合奏和漏拍不提供手动按键偏移，不能推算设备延迟。
export function timingCoach(summary, missed, judged) {
  if (missed >= 3 && missed * 4 >= judged) return '先选轻松难度，开练习重试副歌或长按小节。';
  if (summary.count < 5) return summary.count ? '再手动按几拍，样本少时先保留原校准。' : '';
  if (summary.label === '忽早忽晚') return '先用教学谱练稳拍，等每拍间隔接近再校准。';
  if (summary.earlyPct >= 60 && summary.mean < -20) return '下针稍晚一点。换过耳机可回选曲页做跟拍校准。';
  if (summary.latePct >= 60 && summary.mean > 20) return '下针稍早一点。换过耳机可回选曲页做跟拍校准。';
  return '';
}

const BARS = '▁▂▃▄▅▆▇█';
export function timingBar(summary) {
  const bins = summary?.bins || [0, 0, 0, 0, 0, 0, 0];
  const peak = Math.max(1, ...bins);
  const blocks = bins.map((n) => (n === 0 ? '·' : BARS[Math.min(BARS.length - 1, Math.max(0, Math.round((n / peak) * (BARS.length - 1))))])).join('');
  return `早${blocks}晚`;
}

export function timingLine(summary) {
  if (!summary?.count) return null;
  const bias = summary.mean === 0 ? '±0ms' : `${summary.mean > 0 ? '+' : ''}${summary.mean}ms`;
  return `平均 ${bias} · 早${summary.earlyPct}% / 晚${summary.latePct}%`;
}

// 练习模式的分段重试锚点：副歌第一颗音符 / 第一颗长针脚所在小节。
export function retryAnchor(chart, kind) {
  if (!Array.isArray(chart) || !chart.length) return null;
  if (kind === 'long') {
    const note = chart.find((n) => n.dur > 0);
    if (!note) return null;
    return { kind, label: '长按小节', index: chart.indexOf(note), bar: note.bar, time: Math.max(0, note.time - 0.35) };
  }
  const note = chart.find((n) => n.section === 'chorus') || chart.find((n) => n.section === 'call');
  if (!note) return null;
  return { kind: 'chorus', label: note.section === 'call' ? '轮答段' : '副歌', index: chart.indexOf(note), bar: note.bar, time: Math.max(0, note.time - 0.35) };
}

export function countLongNotes(chart) {
  return Array.isArray(chart) ? chart.filter((n) => n.dur > 0).length : 0;
}

// 12 关星梦裁缝铺高定成衣阶梯课程与试炼（遵循 nuannuan-level-design 技能与 Bemuse 谱面进阶规范）
export const TAILOR_STAGE_CURRICULUM = Object.freeze([
  Object.freeze({ stage: 1, title: '晨光初绽·学徒衬裙', garmentTheme: '纯棉学徒衬裙', recSong: 'dawn', recVoice: 'left', trialKind: 'perfect', trialGoal: 8, trialLabel: '达成 8 次 Perfect 针脚', bonus: 16 }),
  Object.freeze({ stage: 2, title: '微风折边·百褶短裙', garmentTheme: '学院百褶短裙', recSong: 'dawn', recVoice: 'right', trialKind: 'combo', trialGoal: 10, trialLabel: '最高连击达到 10', bonus: 18 }),
  Object.freeze({ stage: 3, title: '长线锁边·丝绸披肩', garmentTheme: '珍珠丝绸披肩', recSong: 'dawn', recVoice: 'both', trialKind: 'long', trialGoal: 2, trialLabel: '完成 2 段长针脚刺绣', bonus: 20 }),
  Object.freeze({ stage: 4, title: '午后切分·圆舞茶歇裙', garmentTheme: '焦糖圆舞茶歇裙', recSong: 'noon', recVoice: 'left', trialKind: 'perfect', trialGoal: 12, trialLabel: '达成 12 次 Perfect 针脚', bonus: 22 }),
  Object.freeze({ stage: 5, title: '金梭压脚·天鹅绒马甲', garmentTheme: '复古天鹅绒马甲', recSong: 'market', recVoice: 'right', trialKind: 'gold', trialGoal: 2, trialLabel: '命中 2 颗金线合奏扣', bonus: 24 }),
  Object.freeze({ stage: 6, title: '双弦共鸣·花瓣蓬蓬裙', garmentTheme: '蔷薇花瓣蓬蓬裙', recSong: 'noon', recVoice: 'both', trialKind: 'garment', trialGoal: 1, trialLabel: '缝制完成 1 件高定成衣', bonus: 26 }),
  Object.freeze({ stage: 7, title: '星夜轮答·月光斗篷', garmentTheme: '星辉月光斗篷', recSong: 'star', recVoice: 'left', trialKind: 'combo', trialGoal: 15, trialLabel: '最高连击达到 15', bonus: 28 }),
  Object.freeze({ stage: 8, title: '极光交织·流苏晚礼服', garmentTheme: '极光流苏晚礼服', recSong: 'rain', recVoice: 'right', trialKind: 'long', trialGoal: 2, trialLabel: '完成 2 段长针脚刺绣', bonus: 30 }),
  Object.freeze({ stage: 9, title: '四手联弹·皇家舞会裙', garmentTheme: '鎏金皇家舞会裙', recSong: 'star', recVoice: 'both', trialKind: 'perfect', trialGoal: 16, trialLabel: '达成 16 次 Perfect 针脚', bonus: 32 }),
  Object.freeze({ stage: 10, title: '金线密绣·天鹅湖芭蕾裙', garmentTheme: '天鹅湖羽翼芭蕾裙', recSong: 'noon', recVoice: 'both', trialKind: 'gold', trialGoal: 3, trialLabel: '命中 3 颗金线合奏扣', bonus: 34 }),
  Object.freeze({ stage: 11, title: '幻梦巡演·星河拖尾纱', garmentTheme: '璀璨星河拖尾纱', recSong: 'star', recVoice: 'both', trialKind: 'garment', trialGoal: 2, trialLabel: '缝制完成 2 件高定成衣', bonus: 36 }),
  Object.freeze({ stage: 12, title: '星梦大秀·冕冠主婚纱', garmentTheme: '星梦冕冠主婚纱', recSong: 'gala', recVoice: 'both', trialKind: 'combo', trialGoal: 20, trialLabel: '最高连击达到 20', bonus: 40 }),
]);
export function tailorStageCurriculum(stage = 1) {
  const idx = Math.max(0, Math.min(TAILOR_STAGE_CURRICULUM.length - 1, (Number(stage) || 1) - 1));
  return TAILOR_STAGE_CURRICULUM[idx];
}
