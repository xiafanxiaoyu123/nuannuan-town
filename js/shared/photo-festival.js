// 拍照与四个节日活动的纯规则层：数据表、判定与派生，读写状态一律由调用方传入。
// 不 import 任何运行时模块，也不读 DOM；QA 可以直接在 node 里断言。
// ————— 摄影任务、自然瞬间、动作组与照片册 —————
export const PHOTO_TASKS = Object.freeze([
  Object.freeze({ id: 'laila-lens', name: '莱拉擦镜头', host: '莱拉', desc: '在小镇切到拍别人。试试把莱拉和摊位一起装进画面。', want: { mode: 'front', zone: 'town' }, reward: 30 }),
  Object.freeze({ id: 'momo-nap', name: '大喵的午后', host: '大喵', desc: '拍一张自拍。点合拍，叫上大喵一起晒太阳吧。', want: { mode: 'selfie' }, reward: 30 }),
  Object.freeze({ id: 'home-light', name: '窗边的光', host: '小屋', desc: '在小屋里拍一张。窗边的光很适合人像。', want: { zone: 'house' }, reward: 30 }),
  Object.freeze({ id: 'festival-color', name: '节日的颜色', host: '小镇', desc: '节日当天拍一张，把这一天的小镇留下来。', want: { festival: true }, reward: 40 }),
]);
export const NATURAL_MOMENTS = Object.freeze([
  Object.freeze({ id: 'momo-stretch', name: '大喵伸了个懒腰', zone: 'town' }),
  Object.freeze({ id: 'wind-chime', name: '风铃响了一声', zone: 'house' }),
  Object.freeze({ id: 'butterfly', name: '蝴蝶落在花上', zone: 'build' }),
  Object.freeze({ id: 'windmill', name: '风把风车吹转了', zone: 'town' }),
]);
export const RARE_MOMENTS = Object.freeze([
  Object.freeze({ id: 'sakura-rain', festival: 'sakura', name: '樱花祭的花雨' }),
  Object.freeze({ id: 'summer-drum', festival: 'summer', name: '夏日祭的鼓声余韵' }),
  Object.freeze({ id: 'harvest-dusk', festival: 'harvest', name: '丰收长桌的暮色' }),
  Object.freeze({ id: 'first-snow', festival: 'snow', name: '初雪的第一片雪' }),
]);
export const POSE_GROUPS = Object.freeze([
  Object.freeze({ id: 'wave', name: '打招呼组', poses: Object.freeze(['greeting', 'salute', 'happy']), period: 900 }),
  Object.freeze({ id: 'spin', name: '转圈组', poses: Object.freeze(['twirl', 'star', 'balance']), period: 1000 }),
  Object.freeze({ id: 'heart', name: '心意组', poses: Object.freeze(['heart', 'shy', 'curtsy']), period: 1100 }),
]);
export const PHOTO_EXPRESSIONS = Object.freeze([
  Object.freeze({ id: 'calm', name: '浅浅笑' }),
  Object.freeze({ id: 'wide', name: '睁大眼' }),
  Object.freeze({ id: 'soft', name: '眯眯眼' }),
]);
export const GROUP_FORMATIONS = Object.freeze([
  Object.freeze({ id: 'line', name: '并排', desc: '几个人并排站着，面向镜头。' }),
  Object.freeze({ id: 'stagger', name: '前后', desc: '一个在前一个在后，画面有层次。' }),
  Object.freeze({ id: 'arc', name: '半圆', desc: '围成半圆，把风景留在中间。' }),
]);
export const POSE_GROUP_TEXT = '动作组轮换已学姿势。看准喜欢的瞬间按快门，单选姿势可结束轮换。';
// 合影安全站位：相对暖暖的左右偏移，避免重叠和出画。
export function formationOffsets(formation, count = 2) {
  const list = [], n = Math.max(1, Math.trunc(Number(count) || 2));
  for (let i = 0; i < n; i++) {
    if (formation === 'stagger') list.push({ x: i % 2 ? 0.85 : -0.85, z: i % 2 ? 0.55 : 0 });
    else if (formation === 'arc') { const a = -0.55 + (n > 1 ? (i / (n - 1)) * 1.1 : 0); list.push({ x: Math.sin(a) * 1.25, z: Math.cos(a) * 1.1 - 1.1 }); }
    else list.push({ x: (i - (n - 1) / 2) * 0.72, z: 0 });
  }
  return list;
}
const starterMoves = { wave: ['stand', 'happy', 'stand'], spin: ['twirl', 'happy', 'stand'], heart: ['happy', 'stand', 'twirl'] };
export function poseGroupStep(group, tMs, owns) {
  const g = POSE_GROUPS.find(item => item.id === group) || POSE_GROUPS[0];
  const index = Math.floor(Math.max(0, Number(tMs) || 0) / g.period) % g.poses.length;
  const pose = g.poses[index];
  return !owns || owns(pose) ? pose : starterMoves[g.id][index];
}
export const todayNaturalMoment = (day, zone) => NATURAL_MOMENTS[Math.abs((Number(day) || 0) + (zone === 'house' ? 1 : zone === 'build' ? 2 : 0)) % NATURAL_MOMENTS.length];
export const rareMomentAt = (day, festivalId) => RARE_MOMENTS.find(moment => moment.festival === festivalId) || null;

// ————— 《无限暖暖·大喵相机 (Momo Camera)》三分法黄金构图与光圈景深检定 —————
const CAMERA_PRESETS = Object.freeze({
  portrait_bokeh: Object.freeze({ id: 'portrait_bokeh', name: '📷大光圈人像虚化 (f/1.4)', fStop: 1.4, bokehBonus: 25 }),
  golden_hour_vista: Object.freeze({ id: 'golden_hour_vista', name: '🌅夕照黄金时刻 (f/5.6)', fStop: 5.6, lightingBonus: 30 }),
  starry_long_exp: Object.freeze({ id: 'starry_long_exp', name: '🌌星轨慢门长曝 (f/2.8)', fStop: 2.8, astroBonus: 35 }),
});

const HIGHLIGHT_MOMENTS = Object.freeze({
  crane_cloud_sunset: Object.freeze({
    id: 'crane_cloud_sunset',
    name: '🌅千纸鹤御风云海日落',
    tag: '📸小镇绝景抓拍',
    bonusScore: 25,
    momoQuote: '大喵惊叹：“喵呜！千纸鹤掠过金红云海的这一秒，连晚霞都在给暖暖打反光板，绝景神片诞生啦！”',
  }),
  drone_galaxy_show: Object.freeze({
    id: 'drone_galaxy_show',
    name: '🌌游乐园星河无人机大秀',
    tag: '📸小镇绝景抓拍',
    bonusScore: 28,
    momoQuote: '大喵惊叹：“漫天无人机拼出星河鲸鱼的瞬间被你稳稳抓住了，这构图连莱拉看了都要鼓掌喵！”',
  }),
  tea_perfect_resonance: Object.freeze({
    id: 'tea_perfect_resonance',
    name: '💖茶会完美共鸣瞬间',
    tag: '📸小镇绝景抓拍',
    bonusScore: 22,
    momoQuote: '大喵惊叹：“茶香袅袅、眉眼弯弯，把朋友们最暖心的笑容定格下来，就是最珍贵的头版纪念喵！”',
  }),
  piano_aurora_duet: Object.freeze({
    id: 'piano_aurora_duet',
    name: '🌈琴音天籁极光共鸣',
    tag: '📸小镇绝景抓拍',
    bonusScore: 24,
    momoQuote: '大喵惊叹：“泛音化作极光漫过琴键的一刻拍得太梦幻了，仿佛能从照片里听见和弦回响喵！”',
  }),
});

function resolveHighlightMoment(params) {
  const raw = String(
    params.highlightMoment || params.specialMoment || params.momentId || params.sceneHighlight || params.highlight || ''
  ).trim().toLowerCase();
  if (!raw && !params.craneSunset && !params.droneShow && !params.teaResonance && !params.pianoAurora) return null;
  if (HIGHLIGHT_MOMENTS[raw]) return HIGHLIGHT_MOMENTS[raw];
  if (params.craneSunset || /crane|sunset|cloud|纸鹤|云海|日落/.test(raw)) return HIGHLIGHT_MOMENTS.crane_cloud_sunset;
  if (params.droneShow || /drone|galaxy|star|无人机|星河/.test(raw)) return HIGHLIGHT_MOMENTS.drone_galaxy_show;
  if (params.teaResonance || /tea|resonance|hospitality|茶会|共鸣/.test(raw)) return HIGHLIGHT_MOMENTS.tea_perfect_resonance;
  if (params.pianoAurora || /piano|aurora|duet|琴|极光/.test(raw)) return HIGHLIGHT_MOMENTS.piano_aurora_duet;
  return null;
}

function evalPhotoComposition(shotParams = {}) {
  const params = shotParams && typeof shotParams === 'object' ? shotParams : {};
  const presetKey = params.presetId || params.preset || params.cameraPreset || '';
  const byKey = CAMERA_PRESETS[presetKey] || null;
  const fStopRaw = Number(params.fStop ?? params.aperture ?? (byKey ? byKey.fStop : NaN));
  const matchedPreset = byKey || Object.values(CAMERA_PRESETS).find(p => Math.abs(p.fStop - fStopRaw) < 0.05) || null;

  // 1. 三分法黄金构图检定 (ruleOfThirds: 主体位于 1/3 黄金交点附近)
  let ruleOfThirdsHit = false;
  if (typeof params.ruleOfThirds === 'boolean') {
    ruleOfThirdsHit = params.ruleOfThirds;
  } else if (params.ruleOfThirds && typeof params.ruleOfThirds === 'object') {
    const sx = Number(params.ruleOfThirds.x ?? 0.5), sy = Number(params.ruleOfThirds.y ?? 0.5);
    const nearThird = v => Math.abs(v - 1 / 3) <= 0.12 || Math.abs(v - 2 / 3) <= 0.12;
    ruleOfThirdsHit = nearThird(sx) && nearThird(sy);
  } else if (Number.isFinite(Number(params.subjectX)) && Number.isFinite(Number(params.subjectY))) {
    const nearThird = v => Math.abs(v - 1 / 3) <= 0.12 || Math.abs(v - 2 / 3) <= 0.12;
    ruleOfThirdsHit = nearThird(Number(params.subjectX)) && nearThird(Number(params.subjectY));
  } else if (typeof params.ruleOfThirds === 'number') {
    ruleOfThirdsHit = params.ruleOfThirds > 0;
  } else if (params.grid === true) {
    ruleOfThirdsHit = true;
  }
  const ruleOfThirdsScore = ruleOfThirdsHit ? 30 : 10;

  // 2. 光圈景深检定 (fStop 景深虚化 / 慢门星轨 / 夕照进光)
  let apertureScore = 10;
  if (matchedPreset) {
    apertureScore = matchedPreset.bokehBonus || matchedPreset.lightingBonus || matchedPreset.astroBonus || 25;
  } else if (Number.isFinite(fStopRaw) && fStopRaw > 0) {
    apertureScore = fStopRaw <= 1.8 ? 25 : fStopRaw <= 3.2 ? 22 : fStopRaw <= 6.0 ? 18 : 12;
  }

  // 3. 黄金时刻与星夜光影检定 (goldenHour)
  const goldenHourHit = Boolean(params.goldenHour || params.lighting === 'golden_hour' || matchedPreset?.id === 'golden_hour_vista' || matchedPreset?.id === 'starry_long_exp');
  const goldenHourScore = goldenHourHit ? 30 : 0;

  // 4. 动作姿态检定 (poseId)
  const poseId = String(params.poseId || params.pose || '').trim();
  const hasActivePose = Boolean(poseId && poseId !== 'none' && poseId !== 'idle');
  const poseScore = hasActivePose ? 15 : (poseId ? 8 : 5);

  // 5. 特殊高光时刻检定 (千纸鹤云海日落 / 星河无人机大秀 / 茶会完美共鸣 / 钢琴天籁极光)
  const matchedHighlight = resolveHighlightMoment(params);
  const highlightHit = Boolean(matchedHighlight);
  const highlightBonus = matchedHighlight ? matchedHighlight.bonusScore : 0;
  const highlightTag = matchedHighlight ? matchedHighlight.tag : null;

  const totalScore = ruleOfThirdsScore + apertureScore + goldenHourScore + poseScore + highlightBonus;
  const rank = totalScore >= 85 ? 'SSR' : totalScore >= 68 ? 'SR' : totalScore >= 50 ? 'A' : 'B';
  const momoStamp = rank === 'SSR'
    ? '📸大喵金奖神作'
    : rank === 'SR'
      ? '✨大喵银奖佳作'
      : rank === 'A'
        ? '📷大喵优选留影'
        : '🐾大喵日常留念';
  const momoQuote = matchedHighlight
    ? matchedHighlight.momoQuote
    : (rank === 'SSR'
      ? '大喵点头称赞：“黄金交点配大光圈景深，暖暖简直是天生的小镇首席摄影师喵！”'
      : '大喵晃晃尾巴：“开启三分法网格并对准黄金时刻，还能拍出更惊艳的大片喵！”');

  const breakdown = {
    ruleOfThirds: ruleOfThirdsScore,
    ruleOfThirdsHit,
    aperture: apertureScore,
    fStop: Number.isFinite(fStopRaw) ? fStopRaw : (matchedPreset ? matchedPreset.fStop : null),
    bokehBonus: matchedPreset?.bokehBonus || (fStopRaw <= 2.0 ? apertureScore : 0),
    goldenHour: goldenHourScore,
    goldenHourHit,
    pose: poseScore,
    poseId: poseId || null,
    presetId: matchedPreset ? matchedPreset.id : null,
    presetName: matchedPreset ? matchedPreset.name : null,
    highlightHit,
    highlightId: matchedHighlight ? matchedHighlight.id : null,
    highlightName: matchedHighlight ? matchedHighlight.name : null,
    highlightBonus,
    highlightTag,
  };

  return {
    totalScore,
    score: totalScore,
    rank,
    momoStamp,
    highlightHit,
    highlightId: matchedHighlight ? matchedHighlight.id : null,
    highlightName: matchedHighlight ? matchedHighlight.name : null,
    highlightTag,
    highlightBonus,
    momoQuote,
    preset: matchedPreset,
    breakdown,
  };
}

const PHOTO_FESTIVAL = Object.freeze({
  CAMERA_PRESETS,
  HIGHLIGHT_MOMENTS,
  evalPhotoComposition,
  PHOTO_TASKS,
  NATURAL_MOMENTS,
  RARE_MOMENTS,
  POSE_GROUPS,
  PHOTO_EXPRESSIONS,
  GROUP_FORMATIONS,
  POSE_GROUP_TEXT,
  formationOffsets,
  poseGroupStep,
  todayNaturalMoment,
  rareMomentAt,
  evaluatePhotoTask,
  reviewShot,
  photoStamp,
  photoAlbum,
  rememberPhoto,
  photoTaskReward,
});
if (typeof globalThis !== 'undefined') globalThis.PHOTO_FESTIVAL = PHOTO_FESTIVAL;
for (const fn of [formationOffsets, poseGroupStep, todayNaturalMoment, rareMomentAt, evaluatePhotoTask, reviewShot, photoStamp, photoAlbum, rememberPhoto, photoTaskReward]) {
  Object.assign(fn, { CAMERA_PRESETS, HIGHLIGHT_MOMENTS, evalPhotoComposition, PHOTO_FESTIVAL });
}

export function evaluatePhotoTask(task, meta) {
  if (!task || !meta) return false;
  const want = task.want || {};
  if (want.mode && meta.mode !== want.mode) return false;
  if (want.zone && meta.zone !== want.zone) return false;
  if (want.festival && !meta.festival) return false;
  return true;
}
// 照片点评只给具体观察，不折算成分数，避免休闲摄影变成刷分。
export function reviewShot(meta) {
  const lines = [];
  if (!meta) return lines;
  const { main, momo } = meta.composition || {};
  const guide = meta.grid ? '九宫格辅助' : '九宫格已关';
  if (main === '画外') lines.push(guide + ' · 暖暖在画外，走回取景框看看。');
  else if (main === '靠边') lines.push(guide + ' · 暖暖靠边，试试留一点头顶空间。');
  else if (main?.endsWith('三分线')) lines.push(guide + ' · 暖暖在' + main + '，另一侧留给风景。');
  else if (main === '居中') lines.push(guide + ' · 暖暖居中，两侧能放进相同分量的景物。');
  else lines.push(guide + ' · 试试让街边的屋檐或海面贴近三分线。');
  if (meta.exposure === 0) lines.push('曝光偏暗，黄昏或室内可以调到「明亮」一档。');
  else if (meta.exposure === 2) lines.push('曝光偏亮，正午户外容易发白，试试「标准」。');
  else lines.push('曝光标准，颜色保留了当时的天气。');
  if (momo === '画外' || momo === '靠边') lines.push('大喵' + (momo === '画外' ? '在画外' : '靠近边缘') + '。打开合拍，邀请大喵站进来。');
  else if (meta.mode === 'front') lines.push('拍别人时，平视适合半身照，仰拍可以带进天空。');
  else lines.push('定格了「' + (meta.poseName || '自拍') + '」。换个表情或转动镜头再试一次。');
  if (meta.rare) lines.push('稀有瞬间 · ' + meta.rare.name + '，今天可以再找找它。');
  else if (meta.natural) lines.push('自然瞬间灵感 · ' + meta.natural.name + '。');
  return lines;
}
export function photoStamp(meta) {
  if (!meta) return '';
  const zone = ({ town: '小镇广场', home: '晴风后院', yard: '晴风后院', house: '小屋', build: '庭院', island: '建造岛', beach: '海岸', park: '海滨游乐园' })[meta.zone] || meta.zone || '小镇';
  const pose = meta.mode === 'front' ? '拍别人' : (meta.poseName || meta.pose || '自拍');
  const day = meta.day === 0 ? 1 : (meta.day ?? '?');
  return `${zone} · ${pose} · 第 ${day} 天${meta.rare ? ' · ' + meta.rare.name : ''}`;
}
export const albumLine = entry => (entry ? `${photoStamp(entry)} · 第 ${entry.n} 张${entry.task ? ' · ' + entry.task : ''}` : '');

const ALBUM_LIMIT = 24;
// 相册只留可核对的小字段；坏档或超长文本在读取时被丢弃，不把 dataURL 塞进存档。
function trimAlbumEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const stamp = typeof entry.stamp === 'string' ? entry.stamp.slice(0, 60) : '';
  if (!stamp) return null;
  const day = Number.isFinite(entry.day) ? Math.max(0, Math.trunc(entry.day)) : 0;
  const n = Number.isFinite(entry.n) ? Math.max(0, Math.trunc(entry.n)) : 0;
  const task = typeof entry.task === 'string' ? entry.task.slice(0, 24) : '';
  const zone = typeof entry.zone === 'string' ? entry.zone.slice(0, 12) : '';
  const pose = typeof entry.pose === 'string' ? entry.pose.slice(0, 24) : '';
  return { stamp, day, n, task, zone, pose };
}
export function photoAlbum(state) {
  const list = state?.live?.photo?.album;
  if (!Array.isArray(list)) return [];
  return list.map(trimAlbumEntry).filter(Boolean).slice(0, ALBUM_LIMIT);
}
export function rememberPhoto(state, entry) {
  if (!state?.live?.photo) return [];
  const clean = trimAlbumEntry(entry);
  if (!clean) return photoAlbum(state);
  const next = [clean, ...photoAlbum(state)].slice(0, ALBUM_LIMIT);
  state.live.photo.album = next;
  return next;
}
// 摄影任务奖励只发一次：完成记录写 stats（数字键，天然幂等），不重复给噗灵。
export function photoTaskReward(task, meta, state) {
  if (!task || !meta || !state?.stats) return 0;
  if (!evaluatePhotoTask(task, meta)) return 0;
  const key = 'photo_task_' + task.id.replace(/[^a-z0-9]+/gi, '_');
  if (state.stats[key]) return 0;
  state.stats[key] = 1;
  return Number(task.reward) || 0;
}
