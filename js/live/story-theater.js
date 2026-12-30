// 暖暖小镇 · 原神风沉浸实景剧情剧场与章节总览面板
// 演出舞台采用原神式无框构图：实景 3D 运镜、底部羽化黑渐变底板 + 居中暖金姓名 + 对称菱扣金线 + 右侧渐变气泡选项。

import { THREE } from '../core/kit.js';
import { app } from '../core/app.js';
import { S, bus } from '../core/state.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { icon } from '../core/icons.js';
import { svg } from '../ui/components/svg.js';
import {
  Character, Momo, outfitToLook,
  DADA_LOOK, NONOY_LOOK, MARQUES_LOOK, LAILA_LOOK, GIOVANNI_LOOK,
} from '../models/character.js';
import { RESIDENT_LAYOUT } from './people.js';
import { reqOf, acceptReq, turnInReq, fabricClothsFor } from '../core/requests.js';
import {
  SPEAKERS, SCENES,
  getStoryArc, storyChapterState, recordStoryChoice, completeStoryChapter,
  buildResidentRequestGalScene, storyLinesFor,
} from '../shared/story-galgame.js';
import { readingPosition, bindStoryReading } from './story-reading-position.js';
import { renderStoryClearCard, openStoryHubPanel } from './story-hub-panel.js';
import { emoteImageURL } from '../models/character-emotes.js';

const B = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
const PORTRAIT_BOX = B(-0.54, 0.16, -0.48, 0.54, 1.74, 0.48);
const MOMO_BOX = B(-0.42, 0.02, -0.42, 0.42, 1.05, 0.42);

// 立绘允许的 pose：character.js 真正实现的姿势 + 剧本里习惯写的别名。
// 不在表里的 pose 会让 Character.update() 走默认 idle 分支，却仍生成一份不同的缓存键（白占内存），
// 所以统一归一：别名映射到正式姿势，未知姿势回退 idle（仍然只保留「一个有语义」的缓存键）。
const PORTRAIT_POSE_ALIAS = {
  normal: 'idle', default: 'idle', smile: 'happy', glad: 'happy', joy: 'happy',
  thoughtful: 'think', thinking: 'think', shyly: 'shy', embarrassed: 'shy',
  cheer_up: 'cheer', hello: 'wave',
};
const PORTRAIT_POSES = new Set([
  'idle',
  // character.js 里真正实现的姿势（新增姿势时同步这个列表，否则会被回退成 idle）
  'happy', 'think', 'shy', 'cheer', 'wave', 'sad', 'work', 'sleep',
  'carry', 'fish', 'reel', 'pick', 'twirl', 'water',
  'photo_greeting', 'photo_cheer', 'photo_happy', 'photo_think', 'photo_walk',
  'photo_balance', 'photo_curtsy', 'photo_heart', 'photo_salute',
  'photo_shy', 'photo_stand', 'photo_star', 'photo_twirl',
]);
export function normalizePortraitPose(pose) {
  const raw = typeof pose === 'string' ? pose.trim() : '';
  if (!raw) return 'idle';
  if (PORTRAIT_POSES.has(raw)) return raw;
  return PORTRAIT_POSE_ALIAS[raw] || 'idle';
}
// 大喵（Momo）只有 idle / cheer 两种姿态，其余回退 idle
const MOMO_POSE_ALIAS = { happy: 'cheer', wave: 'cheer', cheer_up: 'cheer' };
export function normalizeMomoPose(pose) {
  const raw = typeof pose === 'string' ? pose.trim() : '';
  return MOMO_POSE_ALIAS[raw] ? MOMO_POSE_ALIAS[raw] : raw === 'cheer' ? 'cheer' : 'idle';
}

// 立绘右上角的表情角标：和 3D 场景里的头顶符号同一套图，按说话人当前姿势挑
const STORY_EMOTES = {
  happy: 'sparkle', photo_happy: 'sparkle', cheer: 'sparkle', photo_cheer: 'sparkle', wave: 'note', photo_greeting: 'note',
  think: 'dots', photo_think: 'dots', shy: 'heart', photo_shy: 'heart', photo_heart: 'heart', sad: 'sweat', sleep: 'zzz',
};
export const storyEmoteFor = (pose, momo = false) => (momo ? (normalizeMomoPose(pose) === 'cheer' ? 'note' : null) : STORY_EMOTES[normalizePortraitPose(pose)] || null);

let boundGame = null, boundUi = null;
export function bindStoryTheater(game, ui) {
  boundGame = game;
  boundUi = ui;
  if (ui && !ui.storyScene) ui.storyScene = (arcId, chIdx, opts) => openStoryScene(arcId, chIdx, opts);
  if (ui && !ui.galPortrait) ui.galPortrait = (speakerId, pose, side) => galPortrait(speakerId, pose, side);
}

// 实景 3D 镜头锚点：采用平视微俯的电影感机位对准小镇地标与人物活动区，随台词 cam 指令切镜
const SCENE_3D_ANCHORS = {
  town: {
    plaza: { pos: [6.0, 4.9, 13.8], look: [6.0, 1.8, 3.6] },
    cafe: { pos: [-6.6, 4.7, -1.8], look: [-6.0, 2.0, -12.0] },
    flower: { pos: [4.6, 4.7, -1.8], look: [5.0, 2.0, -12.5] },
    tailor: { pos: [14.6, 4.7, -1.8], look: [15.0, 2.0, -12.5] },
    wardrobe: { pos: [21.5, 4.8, 8.2], look: [22.0, 1.8, 0.0] },
    dye: { pos: [35.5, 5.1, 8.2], look: [36.0, 1.9, -2.0] },
    bakery: { pos: [54.0, 5.1, 10.8], look: [55.0, 2.0, 1.5] },
    dock: { pos: [6.0, 4.6, 32.2], look: [6.0, 1.2, 24.0] },
    star: { pos: [-14.0, 7.6, -18.5], look: [-16.0, 3.4, -28.0] },
    crane: { pos: [26.0, 6.2, -10.5], look: [28.0, 2.2, -20.0] },
    home: { pos: [-20.0, 5.0, 3.6], look: [-20.0, 2.0, -8.5] },
    farm: { pos: [-20.0, 5.0, 3.6], look: [-20.0, 1.8, -8.5] },
  },
  house: {
    home: { pos: [500.0, 5.4, 6.8], look: [500.0, 1.5, -1.5] },
    farm: { pos: [500.0, 4.8, 3.6], look: [500.0, 1.5, -6.2] },
  },
  home: {
    farm: { pos: [-502.5, 5.4, 1.2], look: [-504.0, 1.2, -6.0] },
    home: { pos: [-499.0, 5.6, 1.8], look: [-502.0, 1.5, -8.5] },
  },
};
const CAM_DIRECTIVE_OFFSETS = {
  wide_establish: { pos: [0, 0.8, 2.0], look: [0, 0.2, 0] },
  pan_left: { pos: [-2.6, 0.2, 0.5], look: [-1.2, 0, 0] },
  pan_right: { pos: [2.6, 0.2, 0.5], look: [1.2, 0, 0] },
  focus_prop: { pos: [-0.5, -0.7, -2.0], look: [0, -0.1, -0.8] },
  zoom_in: { pos: [0.4, -0.9, -2.5], look: [0.2, -0.1, -1.0] },
  close_up: { pos: [0, -1.1, -3.0], look: [0, -0.1, -1.2] },
};
// 情绪灯光配色与姿态光晕过渡表（驱动 .gal-light-mood 与 .gal-backdrop-glow 柔和渐变）
const LIGHT_MOOD_STYLES = {
  warm: { '--mood-bg': 'radial-gradient(circle at 50% 28%, rgba(255,214,153,0.28), rgba(255,148,102,0.08) 68%, transparent)', '--mood-filter': 'sepia(0.08) brightness(1.03)' },
  dusk: { '--mood-bg': 'linear-gradient(180deg, rgba(255,136,102,0.26) 0%, rgba(126,87,194,0.18) 65%, transparent 100%)', '--mood-filter': 'contrast(1.03) saturate(1.08)' },
  lamp: { '--mood-bg': 'radial-gradient(circle at 32% 62%, rgba(255,206,115,0.34), rgba(38,28,46,0.24) 72%)', '--mood-filter': 'brightness(0.98) contrast(1.04)' },
  night: { '--mood-bg': 'linear-gradient(180deg, rgba(24,34,68,0.42) 0%, rgba(15,20,42,0.22) 75%, transparent 100%)', '--mood-filter': 'brightness(0.94) saturate(0.92)' },
  cold: { '--mood-bg': 'radial-gradient(circle at 50% 20%, rgba(144,202,249,0.26), rgba(55,71,95,0.2) 75%)', '--mood-filter': 'hue-rotate(-6deg) saturate(0.9)' },
};
const POSE_AURA_MAP = {
  happy: 'rgba(255,182,193,0.34)', cheer: 'rgba(255,213,128,0.36)', shy: 'rgba(255,158,181,0.36)',
  think: 'rgba(156,204,245,0.3)', sad: 'rgba(140,166,214,0.28)', wave: 'rgba(186,230,172,0.32)',
};
const getGame = () => boundGame || (typeof window !== 'undefined' ? window.__game : null);
const getUi = () => boundUi || getGame()?.ui || null;

const FALLBACK_HAIR = [['#6b4a3a', '#57392b'], ['#3d3550', '#2c2640'], ['#f3d08a', '#e3b85f'], ['#9ad0f5', '#74b6e6'], ['#c8e6a0', '#a8d07a'], ['#f2a65a', '#de8c3c']];
const FALLBACK_DRESS = [
  { top: '#ffffff', sleeve: '#ffffff', sleeveLen: 0.4, skirt: '#8ec5f2', skirtLen: 0.3, flare: 1, collar: '#8ec5f2' },
  { top: '#ffe9a8', sleeve: '#ffe9a8', sleeveLen: 0.5, pants: '#7a8fc9', pantsLen: 0.24 },
  { top: '#c9b6f2', sleeve: null, skirt: '#c9b6f2', skirtLen: 0.36, flare: 1.1, belt: '#ffffff' },
  { top: '#9fe0c5', sleeve: '#9fe0c5', sleeveLen: 0.8, pants: '#f5efe6', pantsLen: 0.2, stripes: '#ffffff' },
  { top: '#ffb38a', sleeve: '#ffb38a', sleeveLen: 0.4, skirt: '#fff3e2', skirtLen: 0.32, flare: 1.05, buttons: '#ffffff' },
  { top: '#f5efe6', sleeve: '#f5efe6', sleeveLen: 0.45, pants: '#9c7a5e', pantsLen: 0.26, bib: '#9c7a5e', buttons: '#ffe27a' },
];
const FALLBACK_SHOES = [{ color: '#8a6a55' }, { color: '#ffffff', sole: '#8ec5f2' }, { color: '#5c4558', sock: '#ffffff', sockH: 0.08 }, { color: '#e8a04a', boot: 0.14 }];
const FALLBACK_ACC = [{ acc: 'none' }, { acc: 'none' }, { acc: 'straw', color: '#f3d9a0', band: '#ff8fb1' }, { acc: 'beret', color: '#6f9ad8' }, { acc: 'bow', color: '#ffd84f' }, { acc: 'chef', color: '#ffffff' }];
const FALLBACK_SKIN = ['#ffe4d6', '#fbd5bd', '#ffe9dd', '#f2c3a2', '#ffe4d6', '#fbd5bd'];
const FALLBACK_EYE = ['#4a3b55', '#3f5a6b', '#5b4636', '#3f5a6b', '#4a3b55', '#5b4636'];

const CANON_LOOK_MAP = {
  dada: DADA_LOOK,
  nonoy: NONOY_LOOK,
  marques: MARQUES_LOOK,
  laila: LAILA_LOOK,
  giovanni: GIOVANNI_LOOK,
};

function deterministicResidentLook(id) {
  const liveNpc = getGame()?.town?.npcs?.find((n) => n.def?.id === id);
  if (liveNpc?.ch?.look) return liveNpc.ch.look;
  const idx = RESIDENT_LAYOUT[id]?.look ?? 0;
  const [hc, hs] = FALLBACK_HAIR[idx % FALLBACK_HAIR.length];
  return {
    skin: FALLBACK_SKIN[idx % FALLBACK_SKIN.length],
    eye: FALLBACK_EYE[idx % FALLBACK_EYE.length],
    hair: { hair: ['bob', 'twin', 'pony', 'bun', 'long', 'bob'][idx % 6], color: hc, shade: hs, tie: '#ffffff' },
    dress: FALLBACK_DRESS[idx % FALLBACK_DRESS.length],
    shoes: FALLBACK_SHOES[idx % FALLBACK_SHOES.length],
    acc: FALLBACK_ACC[(idx * 5 + 2) % FALLBACK_ACC.length],
    back: { back: 'none' },
  };
}

// 渲染角色半身/七分身 Galgame 立绘（自动保护 Math.random 序列，不干扰任何业务随机逻辑）
export function galPortrait(speakerId, pose = 'idle', side = 'left') {
  const safeCreate = (fn) => {
    const origRandom = Math.random;
    Math.random = () => 0.5;
    try { return fn(); } finally { Math.random = origRandom; }
  };
  if (speakerId === 'momo') {
    const cloak = S.momoCloak || 'classic';
    const yaw = side === 'left' ? -0.26 : 0.26;
    const mPose = normalizeMomoPose(pose);
    return icon(`gal2x:momo:${cloak}:${mPose}:${side}`, () => safeCreate(() => {
      const m = new Momo(cloak);
      m.t = 0.4;
      m.targetMove = mPose === 'cheer' ? 0.85 : 0.15;
      for (let i = 0; i < 18; i++) m.update(1 / 30);
      return m.root;
    }), { box: MOMO_BOX, yaw, pitch: 0.08, zoom: 1.12, size: 400 });
  }
  const isNikki = speakerId === 'nikki';
  const outfitSig = isNikki ? Object.values(S.outfit || {}).join('|') : speakerId;
  const yaw = side === 'left' ? -0.28 : 0.28;
  const chPose = normalizePortraitPose(pose);
  return icon(`gal2x:ch:${speakerId}:${outfitSig}:${chPose}:${side}`, () => safeCreate(() => {
    const look = isNikki ? outfitToLook(S.outfit,{fabricThumb:S.dye?.dressPrints?.[S.outfit.dress]?.thumb})
      : CANON_LOOK_MAP[speakerId] || deterministicResidentLook(speakerId);
    const ch = new Character(look);
    ch.noEmotes = true; // 立绘是静态图：不冒符号、不做闲站小动作，表情一步到位
    ch.t = 0;
    ch.phase = 0;
    ch.blinkT = 20;
    ch.setPose(chPose);
    for (let i = 0; i < 24; i++) ch.update(1 / 30);
    return ch.root;
  }), { box: PORTRAIT_BOX, yaw, pitch: 0.05, zoom: 1.12, size: 512 });
}

// 委托剧场的三种相位与演出脚本对齐（content-story 在剧本上标 kind，旧结构没有该字段时按 req.state 推断）
const REQ_PHASE_TEXT = {
  offer: {
    kindLabel: '委托接取',
    badge: '📜 委托接取',
    hint: '看完这段对话即可在剧场里接下这桩委托。',
  },
  active: {
    kindLabel: '委托进行中',
    badge: '⏳ 委托进行中',
    hint: '这段剧场只做进度提醒，不会结算；请先回到小镇完成委托目标，凑齐后再回来交付。',
  },
  turnin: {
    kindLabel: '委托交付',
    badge: '🎁 委托达成 · 待确认交付',
    hint: '演出结束只会展示达成卡，点「确认交付委托」后才会真正交付。',
  },
};

function reqPhaseOf(reqState, ch) {
  const kind = ch?.kind;
  if (kind === 'offer' || kind === 'active' || kind === 'turnin') return kind;
  // 兼容 content-story 尚未补 kind 的旧版剧本：按剧本 id 与委托状态推断
  const id = String(ch?.id || '');
  if (id.endsWith('_active')) return 'active';
  if (id.endsWith('_turnin')) return 'turnin';
  if (reqState?.state === 'ready') return 'turnin';
  if (reqState?.state === 'active') return 'active';
  return 'offer';
}

// 委托剧场里的「进行中」提示剧本：不需要额外台词，直接在舞台上给明确的去向说明
function buildRequestActiveScene(npcId, r, npcName) {
  const def = r.def;
  const need = Math.max(1, r.need || 1);
  const cur = Math.max(0, Math.min(r.cur || 0, need));
  return {
    id: `req_${npcId}_active`,
    kind: 'active',
    title: `委托进行中 · ${def.title}`,
    scene: null,
    cast: [npcId],
    summary: `「${def.title}」还在进行中：目标「${def.text}」已完成 ${cur}/${need}。请先回小镇把它办妥，达成后再回来交付。`,
    lines: [],
    reqProgress: { title: def.title, text: def.text, cur, need },
  };
}

// 打开居民日常委托（REQS）专属 Galgame 剧场演出（支持剧场内接取委托，交付需玩家二次确认）
export function openRequestStoryScene(npcId, opts = {}) {
  const ui = getUi();
  if (!ui) return null;
  const r = reqOf(npcId);
  if (!r?.def || r.state === 'cool') {
    ui.toast(r?.state === 'cool' ? '当前委托正在冷却中' : '暂时没有这位居民的委托', { kind: 'warn' });
    return null;
  }
  const sp = SPEAKERS[npcId] || SPEAKERS.man;
  const phase = r.state === 'ready' ? 'turnin' : r.state === 'active' ? 'active' : 'offer';
  // 委托状态对象会原位更新。此处只保留演出开始时的轮次和条款，不能在旧卡上交付下一单。
  const { done, i } = r.st;
  const sameOrder = current => current.st?.done === done && current.st?.i === i
    && current.def?.type === r.def.type && current.def.title === r.def.title && current.reward === r.reward;
  const script = buildResidentRequestGalScene(npcId, r);
  const chapter = phase === 'active' ? buildRequestActiveScene(npcId, r, sp.name) : script;
  const kind = reqPhaseOf(r, { ...chapter, kind: chapter.kind || script?.kind });
  const customArc = {
    id: `req_${npcId}`,
    group: 'resident',
    npcId,
    title: `${sp.name}的日常委托`,
    color: sp.color,
    cast: chapter.cast,
  };
  return openStoryScene(`req_${npcId}`, 0, {
    ...opts,
    customArc,
    customChapter: chapter,
    sameOrder,
    reqKind: kind,
    // 演出结束只结算「接取」，交付留给玩家在结算卡上确认
    onCustomFinish: () => {
      const curReq = reqOf(npcId);
      if (!sameOrder(curReq) || curReq.state === 'cool' || curReq.state === 'offer' && phase !== 'offer') {
        return { ok: false, reqKind: 'changed', reqTitle: r.def.title };
      }
      if (curReq.state === 'offer') {
        const accepted = acceptReq(npcId);
        if (!accepted) {
          const again = reqOf(npcId);
          return {
            ok: false, reqKind: 'active', firstClaim: false, reqAction: 'active',
            reqTitle: again.def.title, reqProgress: { title: again.def.title, text: again.def.text, cur: again.cur, need: again.need },
          };
        }
        ui.toast(`剧场接下了${sp.name}的委托：${curReq.def.title}`, { kind: 'quest', life: 3200 });
        return {
          ok: true, reqKind: 'offer', firstClaim: true, reqAction: 'accepted',
          reqTitle: curReq.def.title, reqGoal: curReq.def.text, coinsGranted: 0, intimacyGranted: 0,
        };
      }
      if (curReq.state === 'ready') {
        // 只展示达成卡；真正交付由结算卡上的「确认交付委托」按钮触发
        return {
          ok: true, reqKind: 'turnin', firstClaim: false, reqAction: 'turnin-pending',
          reqTitle: curReq.def.title, reqGoal: curReq.def.text,
          reqReward: curReq.reward, request: curReq, coinsGranted: 0, intimacyGranted: 0,
        };
      }
      return {
        ok: true, reqKind: 'active', firstClaim: false, reqAction: 'active',
        reqTitle: curReq.def.title, reqGoal: curReq.def.text,
        reqProgress: { title: curReq.def.title, text: curReq.def.text, cur: curReq.cur, need: curReq.need },
        coinsGranted: 0, intimacyGranted: 0,
      };
    },
  });
}

// 打开 Galgame 经典舞台进行单章剧情演出
export function openStoryScene(arcId, chIdx = 0, opts = {}) {
  const ui = getUi();
  if (!ui) return null;
  const pendingBack = ui._pendingModalBack;
  if (pendingBack) ui._pendingModalBack = null;
  const closingBack = ui._closingModalBack;
  if (closingBack) ui._closingModalBack = null;
  const rawDoneBack = opts.onDone || pendingBack?.onBack;
  const backLabel = opts.backLabel || pendingBack?.backLabel || '';
  const doneBack = typeof rawDoneBack === 'function'
    ? () => {
      ui._closingModalBack = null;
      return closingBack && typeof closingBack.onBack === 'function' && closingBack.backLabel !== backLabel && typeof ui.withBack === 'function'
        ? ui.withBack(closingBack.onBack, closingBack.backLabel, rawDoneBack)
        : rawDoneBack();
    }
    : null;
  const isCustom = !!(opts.customArc && opts.customChapter);
  const arc = isCustom ? opts.customArc : getStoryArc(arcId);
  const st0 = isCustom ? { unlocked: true, choice: null, choices: {}, choicePoints: [] } : storyChapterState(arcId, chIdx, S);
  if (!arc || !st0) return null;
  if (!st0.unlocked) {
    ui.toast(`尚未解锁：需达成「${st0.reqText}」`, { kind: 'warn', life: 3000 });
    return null;
  }

  const ch = isCustom ? opts.customChapter : arc.chapters[chIdx];
  const scene = SCENES[ch.scene] || SCENES.plaza;
  const source = S;
  let alive = true, modalRef = null, offKey = null, offReplace = null, timer = null;
  // 关系切片可以有 build(state) 生成的台词；普通章节仍然是静态 lines，行为不变
  const lines = isCustom ? (Array.isArray(ch.lines) ? ch.lines : []) : storyLinesFor(arcId, chIdx, S);
  const choiceStepIndices = lines.map((l, idx) => (l.choices?.length ? idx : -1)).filter((idx) => idx >= 0);
  const isReqScene = isCustom && !!opts.reqKind;
  const reqPhase = REQ_PHASE_TEXT[opts.reqKind] || null;

  const resume = opts.resume && !isCustom ? readingPosition(st0) : null;
  let stepIdx = resume?.index || 0;
  // 抉择按「抉择点」分别记录：键是台词行索引（与 storyChapterState().choices 一致）。
  // 旧实现用一个整章共用的 chosenOption，导致第 2/3 处抉择点提前高亮上一题的选项。
  const chosenByStep = isCustom ? {} : { ...(st0.choices || {}) };
  let extraReplyLine = null;
  let awaitingChoice = false;
  let finishedChapter = false;
  let rewardResult = null;
  let showingLog = false;
  // 退出确认层与强制关闭：内部跳章/回目录/跳下一章都用 forceClose 静默关闭，不弹确认
  let confirming = false, saveFailed = false;
  let forceClose = false;
  let turnInResult = null;
  let turnInBusy = false;
  const historyLog = [];

  let fullText = '';
  let typedLen = 0;
  let typing = false;
  let lineStartAt = 0; // 表情角标按这一句开始的时间续播，打字结束重绘时不会从头再弹一次

  let leftSpeakerId = arc.npcId || 'man';
  let leftPose = 'idle';
  let nikkiPose = 'idle';
  let momoPose = 'idle';
  // 切片专用氛围：灯光情绪（warm/dusk/lamp/night/cold）与雨层（soft/heavy），由台词行切换。
  // 普通章节不写 light/rain 字段，这两个变量保持空串，舞台与改动前一致。
  let lightMood = '';
  let prevLightMood = '';
  let rainMood = '';
  // hold：本句打完后的停顿，停顿期间点击不推进（只在切片台词里写）
  let holdTimer = null;
  let holding = false;
  const clearHold = () => {
    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    holding = false;
  };
  // 当前左侧受访角色（结算卡/委托交付文案都要用，不能只在 renderStage 里取）
  const leftSpNow = () => SPEAKERS[leftSpeakerId] || SPEAKERS[arc.npcId] || SPEAKERS.man;
  // 下一章状态（「继续下一章」按钮要用；自定义委托剧场没有下一章）
  const nextChStateNow = () => (isCustom ? null : storyChapterState(arcId, chIdx + 1, S));

  const stage = h('div', {
    class: 'gal-stage',
    'data-has-cam': lines.some((l) => l?.cam) ? '1' : null,
    style: { '--gal-bg': scene.bg, '--gal-accent': arc.color || scene.accent || '#ff85a8' },
    onkeydown: (e) => {
      if (e.defaultPrevented || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const row = e.target?.closest?.('.gal-choices, .gal-clear-actions, .gal-confirm-actions, .gal-top-btns');
      if (!row) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
      const target = btns[(idx + step + btns.length) % btns.length];
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
  });

  const onStage = () => alive && S === source && stage.isConnected;
  const reading = isCustom ? null : bindStoryReading(st0, () => {
    if (!onStage() || finishedChapter) return null;
    return { index: stepIdx, answer: extraReplyLine ? chosenByStep[stepIdx] : null };
  });

  // 实景 3D 背景运镜：当玩家在小镇/小屋/后院打开剧场时，按章节地标与每句 cam 指令同步切换 3D 镜头并单帧重绘背景
  const townView = getGame()?.town;
  const canDriveBgCam = Boolean(app?.view === townView && townView?.camera && townView?.scene && app?.renderer && !townView.decor?.active && !townView.photoOn);
  if (canDriveBgCam) stage.dataset.hasCam = '1';
  const origCamPos = canDriveBgCam ? townView.camera.position.clone() : null;
  const origCamQuat = canDriveBgCam ? townView.camera.quaternion.clone() : null;
  const origTownCine = canDriveBgCam ? townView.cine : null;
  const bgCamTarget = { px: 0, py: 0, pz: 0, lx: 0, ly: 0, lz: 0, ready: false };
  const bgCineFn = (_time, _dt, cam) => {
    if (!bgCamTarget.ready || !cam) return;
    cam.position.set(bgCamTarget.px, bgCamTarget.py, bgCamTarget.pz);
    cam.lookAt(bgCamTarget.lx, bgCamTarget.ly, bgCamTarget.lz);
  };
  if (canDriveBgCam) townView.cine = bgCineFn;
  const renderSingleBgFrame = () => {
    if (!canDriveBgCam) return;
    try {
      bgCineFn(0, 0.016, townView.camera);
      if (app.usePost && app.composer) app.composer.render(0.016);
      else app.renderer.render(townView.scene, townView.camera);
    } catch { /* 测试无 WebGL 上下文时忽略 */ }
  };
  const applyStageCamera3D = (line) => {
    if (!canDriveBgCam) return;
    const zoneKey = townView.zone || 'town';
    const zoneMap = SCENE_3D_ANCHORS[zoneKey] || SCENE_3D_ANCHORS.town;
    const anchor = zoneMap[ch.tutorialId] || zoneMap[scene.id] || zoneMap.plaza || SCENE_3D_ANCHORS.town.plaza;
    const camCode = line?.cam || 'wide_establish';
    const off = CAM_DIRECTIVE_OFFSETS[camCode] || CAM_DIRECTIVE_OFFSETS.wide_establish;
    const px = anchor.pos[0] + off.pos[0];
    const py = anchor.pos[1] + off.pos[1];
    const pz = anchor.pos[2] + off.pos[2];
    const lx = anchor.look[0] + off.look[0];
    const ly = anchor.look[1] + off.look[1];
    const lz = anchor.look[2] + off.look[2];
    bgCamTarget.px = px; bgCamTarget.py = py; bgCamTarget.pz = pz;
    bgCamTarget.lx = lx; bgCamTarget.ly = ly; bgCamTarget.lz = lz;
    bgCamTarget.ready = true;
    stage.dataset.cam3dCode = camCode;
    stage.dataset.cam3dPos = `${px.toFixed(1)},${py.toFixed(1)},${pz.toFixed(1)}`;
    stage.dataset.cam3dLook = `${lx.toFixed(1)},${ly.toFixed(1)},${lz.toFixed(1)}`;
    renderSingleBgFrame();
  };
  const restoreStageCamera3D = () => {
    if (!canDriveBgCam || !origCamPos || !origCamQuat) return;
    if (townView.cine === bgCineFn) townView.cine = origTownCine || null;
    townView.camera.position.copy(origCamPos);
    townView.camera.quaternion.copy(origCamQuat);
    try {
      if (app.usePost && app.composer) app.composer.render(0.016);
      else app.renderer.render(townView.scene, townView.camera);
    } catch { /* 测试无 WebGL 上下文时忽略 */ }
  };

  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };

  const currentLineObj = () => (extraReplyLine ? extraReplyLine : (lines[stepIdx] || null));

  const pushHistory = (speakerId, text) => {
    const sp = SPEAKERS[speakerId] || SPEAKERS.nikki;
    if (historyLog.at(-1)?.name !== sp.name || historyLog.at(-1)?.text !== text) {
      historyLog.push({ name: sp.name, color: sp.color, text });
    }
  };

  const finishChapter = () => {
    if (!onStage() || finishedChapter) return;
    finishedChapter = true;
    audio.sfx('fanfare');
    const res = isCustom
      ? (opts.onCustomFinish ? opts.onCustomFinish() : { ok: true, firstClaim: false })
      : completeStoryChapter(arcId, chIdx, S, { fromTutorialId: opts.fromTutorialId });
    if (res?.ok) reading?.complete();
    rewardResult = { ...(res || {}), reqKind: (res && res.reqKind) || opts.reqKind || null };
    renderStage();
  };

  const rememberLine = line => {
    const side = line.side || SPEAKERS[line.speaker]?.side || 'left';
    if (side === 'left') {
      leftSpeakerId = line.speaker;
      leftPose = line.pose || 'idle';
    } else if (line.speaker === 'momo') momoPose = line.pose || 'cheer';
    else nikkiPose = line.pose || 'idle';
    if (line.light && line.light !== lightMood) { prevLightMood = lightMood; lightMood = line.light; }
    if (Object.hasOwn(line, 'rain')) rainMood = line.rain || '';
    pushHistory(line.speaker, line.text || '');
  };
  const replyLine = (line, option) => ({
    speaker: line.speaker || leftSpeakerId, text: option.reply, pose: option.replyPose || 'cheer', side: 'left',
  });
  // 按本档选择重建前文和舞台，不重复触发音效、选项或结算。
  const recall = () => {
    const through = stepIdx + (resume.reply ? 1 : 0);
    for (let i = 0; i < through; i++) {
      const line = lines[i], option = line.choices?.[chosenByStep[i]];
      rememberLine(line);
      if (!option) continue;
      pushHistory('nikki', `▸ 选择：${option.label}`);
      if (!option.reply) continue;
      if (i === stepIdx) extraReplyLine = replyLine(line, option);
      else rememberLine(replyLine(line, option));
    }
  };
  const finishTyping = line => {
    stopTimer();
    typing = false;
    typedLen = fullText.length;
    awaitingChoice = !!line?.choices?.length && !extraReplyLine;
    if (!awaitingChoice && Number(line?.hold) > 0) {
      holding = true;
      holdTimer = setTimeout(() => {
        clearHold();
        if (onStage()) renderStage();
      }, Math.min(20000, Math.max(120, Number(line.hold))));
    }
    renderStage();
  };
  const startLine = () => {
    stopTimer();
    const line = currentLineObj();
    if (!line) { finishChapter(); return; }
    rememberLine(line);
    fullText = line.text || '';
    typedLen = 0;
    typing = true;
    lineStartAt = performance.now();
    awaitingChoice = false;
    clearHold();
    if (line.sfx) audio.sfx(line.sfx);
    applyStageCamera3D(line);
    renderStage();
    timer = setInterval(() => {
      if (!onStage()) { stopTimer(); return; }
      typedLen += 2;
      if (typedLen >= fullText.length) finishTyping(line);
      else {
        const textNode = stage.querySelector('.gal-dialogue-text');
        if (textNode) textNode.textContent = fullText.slice(0, typedLen);
        const activeFrame = stage.querySelector('.gal-char.speaking .gal-portrait-frame');
        if (activeFrame) {
          activeFrame.style.setProperty('--gal-talk-y', `${(Math.sin(typedLen * 0.9) * 2.4).toFixed(2)}px`);
          activeFrame.style.setProperty('--gal-talk-rot', `${(Math.cos(typedLen * 0.45) * 0.45).toFixed(2)}deg`);
        }
      }
    }, 24);
  };

  const advance = () => {
    if (!onStage() || showingLog || confirming || finishedChapter) return;
    if (holding) return;
    const line = currentLineObj();
    if (typing) {
      audio.sfx('pop', 1.2);
      finishTyping(line);
      return;
    }
    if (awaitingChoice) return;
    audio.sfx('click');
    extraReplyLine = null;
    stepIdx++;
    startLine();
  };

  const pickOption = (optIdx) => {
    if (!onStage() || !awaitingChoice || showingLog || confirming || finishedChapter) return;
    const line = currentLineObj();
    const opt = line?.choices?.[optIdx];
    if (!opt) return;
    audio.sfx('pick');
    const lineIdx = stepIdx;
    chosenByStep[lineIdx] = optIdx;
    if (!isCustom) recordStoryChoice(arcId, chIdx, choiceStepIndices.indexOf(lineIdx), optIdx, S);
    pushHistory('nikki', `▸ 选择：${opt.label}`);
    awaitingChoice = false;
    if (opt.reply) {
      extraReplyLine = replyLine(line, opt);
    } else {
      stepIdx++;
    }
    startLine();
  };

  // 快进：跳到下一处抉择点或结尾；委托交付不在这里结算（见结算卡的确认交付按钮）
  const skipLabel = () => {
    if (awaitingChoice) return '请先回应';
    const next = stepIdx + (extraReplyLine ? 1 : 0);
    return choiceStepIndices.some(i => i >= next) ? '快进到抉择' : '快进到结尾';
  };
  const skipToChoiceOrEnd = () => {
    if (!onStage() || finishedChapter || confirming || showingLog || awaitingChoice) return;
    stopTimer();
    clearHold();
    audio.sfx('click');
    if (extraReplyLine) {
      extraReplyLine = null;
      stepIdx++;
    }
    while (stepIdx < lines.length) {
      const l = lines[stepIdx];
      rememberLine(l);
      if (l.choices?.length) {
        lineStartAt = performance.now();
        applyStageCamera3D(l);
        fullText = l.text;
        typedLen = fullText.length;
        typing = false;
        awaitingChoice = true;
        renderStage();
        return;
      }
      stepIdx++;
    }
    extraReplyLine = null;
    finishChapter();
  };

  // 委托交付：只有玩家在结算卡上点「确认交付委托」才真正调用 turnInReq
  const confirmTurnIn = (event, choice, cloth) => {
    if (!alive || source !== S || turnInBusy || turnInResult || showingLog || confirming) return;
    if (!finishedChapter || !stage.contains(event.currentTarget) || !['warm', 'own'].includes(choice)) return;
    const npcId = arc.npcId;
    const cur = reqOf(npcId);
    if (cur.state !== 'ready' || !opts.sameOrder?.(cur)) {
      turnInResult = { ok: false, stale: true };
      renderStage();
      return;
    }
    if (cur.def.type === 'fabric' && !fabricClothsFor(cur.def).includes(cloth)) {
      ui.toast('这块布已经不在可交付的作品中，请重新挑一块。', { kind: 'warn' });
      renderStage();
      return;
    }
    turnInBusy = true;
    const tBefore = Math.max(0, Math.floor(Number(S.npc?.[npcId]?.t) || 0));
    const coins = turnInReq(npcId, { choice, cloth });
    const tAfter = Math.max(0, Math.floor(Number(S.npc?.[npcId]?.t) || 0));
    turnInBusy = false;
    turnInResult = { ok: !!coins, coins: coins || 0, intimacy: Math.max(0, tAfter - tBefore), tBefore, tAfter, response: cur.choices[choice].reply };
    audio.sfx(coins ? 'quest' : 'fail');
    renderStage();
  };

  const closeQuietly = () => { forceClose = true; modalRef?.close(true); };
  const toggleLog = (e) => {
    e?.stopPropagation();
    if (!onStage() || confirming || (e && !stage.contains(e.currentTarget))) return;
    audio.sfx('tab');
    showingLog = !showingLog;
    renderStage();
    stage.querySelector(showingLog ? '[data-gal-act="log-close"]' : '[data-gal-act="log"]')?.focus?.({ preventScroll: true });
  };

  const hasPosition = () => !!reading && (!!stepIdx || !!extraReplyLine);
  const exitMessage = () => {
    if (saveFailed) return '未能保存阅读位置。请释放一些空间后重试，也可以放弃这次位置退出。';
    if (isCustom) return '退出不会记录进度，也不会替你交付委托。';
    if (!hasPosition()) return '还在第一句，退出不会记录进度，也不发放回礼。';
    return `回到剧场可从第${stepIdx + 1}句续看。${st0.read ? '重温不重复发放回礼。' : '读完本幕再领取首读回礼。'}`;
  };
  const leaveStage = (event, discard = false) => {
    event.stopPropagation();
    if (!onStage() || !confirming || !stage.contains(event.currentTarget)) return;
    if (!discard && hasPosition() && !reading.save()) {
      saveFailed = true;
      renderStage();
      return;
    }
    audio.sfx('tab');
    closeQuietly();
    if (doneBack) doneBack();
    else if (opts.returnToHub) openStoryHub(arc.group, arc.id);
  };
  const renderStage = () => {
    const line = currentLineObj();
    const sp = line ? (SPEAKERS[line.speaker] || SPEAKERS.nikki) : SPEAKERS.nikki;
    const activeSide = finishedChapter ? 'none' : (line?.side || sp.side || 'left');
    const isMomoSpeaking = !finishedChapter && line?.speaker === 'momo';
    const leftSp = leftSpNow();
    const castIds = Array.isArray(ch.cast) && ch.cast.length ? ch.cast : (arc.cast || [arc.npcId].filter(Boolean));
    const curChoiceOrder = choiceStepIndices.indexOf(stepIdx) + 1;
    const pickedHere = awaitingChoice ? chosenByStep[stepIdx] ?? null : null;
    const totalLines = lines.length;
    const prevLogScroll = stage.querySelector('.gal-log-list')?.scrollTop;
    const activePoseKey = activeSide === 'left' ? normalizePortraitPose(leftPose) : (isMomoSpeaking ? normalizeMomoPose(momoPose) : normalizePortraitPose(nikkiPose));
    stage.dataset.activeSide = activeSide;
    const emoteBadge = (kind) => kind && emoteImageURL(kind)
      ? h('img', { class: 'gal-emote', 'data-gal-emote': kind, src: emoteImageURL(kind), alt: '', 'aria-hidden': 'true', style: { animationDelay: `-${Math.round(performance.now() - lineStartAt)}ms` } })
      : null;
    stage.style.setProperty('--gal-aura', POSE_AURA_MAP[activePoseKey] || 'rgba(255,196,214,0.24)');

    const roleText = finishedChapter ? (arc.subtitle || '') : (sp.role || '');
    stage.replaceChildren(
      h('header', { class: 'gal-top' },
        h('div', { class: 'gal-top-meta' },
          h('span', { class: 'gal-scene-pill' }, scene.name),
          isCustom ? h('span', { class: 'gal-req-badge ' + (reqPhase ? opts.reqKind : 'offer'), 'data-gal-req-badge': opts.reqKind || 'offer' }, reqPhase?.kindLabel || '委托剧场') : null,
          h('strong', { class: 'gal-ch-title' }, isCustom ? ch.title.replace(/^委托(?:交付|进行中|接取)\s*·\s*/, '') : `${arc.title} · ${ch.title}`),
          castIds.length > 1 && h('span', { class: 'gal-cast-strip' }, ...castIds.map((cid, i) => h('b', { class: 'gal-cast-name' + (cid === leftSpeakerId ? ' active' : '') }, (i > 0 ? ' · ' : '') + (SPEAKERS[cid]?.name || cid)))),
          h('span', { class: 'gal-step-num num' }, finishedChapter ? '完结' : totalLines ?
            `${isCustom ? '' : st0.read ? '重温 · ' : '首读 · '}${Math.min(stepIdx + 1, totalLines)} / ${totalLines}` : '提醒')),
        h('div', { class: 'gal-top-btns' },
          h('button', { type: 'button', class: 'btn sm alt', 'data-gal-act': 'log', 'aria-expanded': showingLog ? 'true' : 'false', disabled: confirming, onclick: toggleLog }, showingLog ? '返回舞台' : `回顾 ${historyLog.length}`),
          !finishedChapter && totalLines > 0 && h('button', {
            type: 'button', class: 'btn sm alt', 'data-gal-act': 'skip',
            disabled: showingLog || confirming || awaitingChoice,
            onclick: e => { e.stopPropagation(); if (stage.contains(e.currentTarget)) skipToChoiceOrEnd(); },
          }, skipLabel()),
          h('button', {
            type: 'button', class: 'btn sm alt', 'data-gal-act': 'close', disabled: showingLog || confirming,
            onclick: (e) => {
              e.stopPropagation();
              if (!onStage() || !stage.contains(e.currentTarget)) return;
              if (finishedChapter && (opts.returnToHub || doneBack)) {
                audio.sfx('tab');
                closeQuietly();
                if (doneBack) doneBack();
                else openStoryHub(arc.group, arc.id);
              } else {
                modalRef?.close();
              }
            },
          }, opts.fromHub ? '剧场目录' : (backLabel || '退出')))),

      h('div', { class: 'gal-arena', 'data-gal-cam': (!finishedChapter && line?.cam) ? line.cam : null, 'data-active-side': activeSide, onclick: () => { if (!awaitingChoice && !finishedChapter && !showingLog && !confirming && !holding) advance(); } },
        h('div', { class: 'gal-backdrop-glow', 'data-gal-pose-aura': activePoseKey }),
        lightMood && h('div', { class: 'gal-light-mood ' + lightMood, 'data-gal-light': lightMood, 'data-gal-light-prev': prevLightMood || null, style: LIGHT_MOOD_STYLES[lightMood] || null }),
        rainMood && h('div', { class: 'gal-weather ' + rainMood, 'data-gal-rain': rainMood }),
        !finishedChapter && line?.act && h('div', { class: 'gal-act-pill', 'data-gal-act-pill': line.act }, line.act),
        !finishedChapter && line?.camShot && h('div', { class: 'gal-cam-pill', 'data-gal-cam-pill': line.cam || 'shot' }, line.camShot),
        // 当前说话角色 3D 建模立绘（左侧受访居民/访客，右侧暖暖/大喵，非说话方自动隐去）
        h('div', { class: 'gal-char left' + (activeSide === 'left' ? ' speaking' : ' listening') + (activeSide === 'left' && typing ? ' is-talking' : ' is-breathing'), 'data-char-motion': activeSide === 'left' ? (typing ? 'talking' : 'breathing') : 'listening' },
          h('div', { class: 'gal-portrait-frame', style: { '--char-color': leftSp.color, '--gal-breath-amp': activeSide === 'left' ? '3.5px' : '1.8px', '--gal-talk-y': '0px', '--gal-talk-rot': '0deg' } },
            h('img', { class: 'gal-portrait-img', src: galPortrait(leftSpeakerId, leftPose, 'left'), alt: leftSp.name }),
            !finishedChapter && activeSide === 'left' ? emoteBadge(storyEmoteFor(leftPose)) : null),
          h('div', { class: 'gal-char-tag' }, h('b', {}, leftSp.name), h('small', {}, leftSp.role))),

        h('div', { class: 'gal-char right' + (activeSide === 'right' ? ' speaking' : ' listening') + (isMomoSpeaking ? ' momo-focus' : ' nikki-focus') + (activeSide === 'right' && typing ? ' is-talking' : ' is-breathing'), 'data-char-motion': activeSide === 'right' ? (typing ? 'talking' : 'breathing') : 'listening' },
          h('div', { class: 'gal-portrait-frame protagonist', style: { '--char-color': isMomoSpeaking ? SPEAKERS.momo.color : SPEAKERS.nikki.color, '--gal-breath-amp': activeSide === 'right' ? '3.5px' : '1.8px', '--gal-talk-y': '0px', '--gal-talk-rot': '0deg' } },
            h('img', { class: 'gal-portrait-img nikki-img', src: galPortrait('nikki', nikkiPose, 'right'), alt: '暖暖' }),
            h('img', { class: 'gal-portrait-img momo-img', src: galPortrait('momo', momoPose, 'right'), alt: '大喵' }),
            !finishedChapter && activeSide === 'right' ? emoteBadge(isMomoSpeaking ? storyEmoteFor(momoPose, true) : storyEmoteFor(nikkiPose)) : null),
          h('div', { class: 'gal-char-tag' },
            h('b', {}, isMomoSpeaking ? '大喵 & 暖暖' : '暖暖 & 大喵'),
            h('small', {}, isMomoSpeaking ? SPEAKERS.momo.role : SPEAKERS.nikki.role))),

        awaitingChoice && line?.choices && h('div', { class: 'gal-choices', 'data-gal-choice-step': String(stepIdx), onclick: (e) => e.stopPropagation() },
          h('div', { class: 'gal-choices-title' }, choiceStepIndices.length > 1
            ? `剧情抉择 (${curChoiceOrder}/${choiceStepIndices.length})`
            : '请选择回应'),
          ...line.choices.map((opt, idx) => h('button', {
            type: 'button', class: 'gal-choice-btn' + (pickedHere === idx ? ' chosen' : ''),
            'data-choice-idx': String(idx), 'aria-pressed': pickedHere === idx ? 'true' : 'false',
            onclick: e => { if (stage.contains(e.currentTarget)) pickOption(idx); },
          },
          h('span', { class: 'gal-choice-wing', 'aria-hidden': 'true' }, svg('genshinPointer')),
          h('span', { class: 'gal-choice-bubble', 'aria-hidden': 'true' }, svg('genshinBubble')),
          h('span', { class: 'gal-choice-label' }, opt.label)))),

        // 章节完成结算卡或委托进行中提示卡
        finishedChapter && renderStoryClearCard({
          arc, arcId, ch, chIdx, opts, ui, rewardResult, turnInResult,
          leftSp: leftSpNow(), nextChUnlocked: !!nextChStateNow()?.unlocked,
          doneBack, backLabel, confirmTurnIn, closeQuietly, openStoryScene, openStoryHub,
        }),

        // 对话历史回顾浮层
        showingLog && h('div', { class: 'gal-log gal-log-overlay', onclick: (e) => e.stopPropagation() },
          h('div', { class: 'gal-log-head' }, h('h4', {}, '对话回顾'), h('button', { type: 'button', class: 'btn sm alt', 'data-gal-act': 'log-close', onclick: toggleLog }, '关闭回顾')),
          h('div', { class: 'gal-log-list' }, ...historyLog.map((item) => h('div', { class: 'gal-log-row' },
            h('b', { style: { color: item.color } }, item.name),
            h('p', {}, item.text))))),

        // 退出确认层
        confirming && h('div', {
          class: 'gal-confirm-layer', 'data-gal-confirm': 'exit', role: 'dialog', 'aria-modal': 'true', 'aria-label': '确认退出演出',
          onclick: (e) => { e.stopPropagation(); if (e.target === e.currentTarget) { confirming = false; renderStage(); stage.querySelector('[data-gal-act="close"]')?.focus?.({ preventScroll: true }); } },
        },
          h('div', { class: 'gal-confirm-card' },
            h('h3', {}, '演出尚未结束'),
            h('p', { role: saveFailed ? 'alert' : 'status' }, exitMessage()),
            h('div', { class: 'gal-confirm-actions' },
              h('button', {
                type: 'button', class: 'btn gold sm', 'data-gal-act': 'confirm-stay',
                onclick: (e) => { e.stopPropagation(); confirming = false; audio.sfx('tab'); renderStage(); stage.querySelector('[data-gal-act="close"]')?.focus?.({ preventScroll: true }); },
              }, '继续观看'),
              saveFailed && h('button', {
                type: 'button', class: 'btn alt sm', 'data-gal-act': 'discard', onclick: e => leaveStage(e, true),
              }, '不保存退出'),
              h('button', {
                type: 'button', class: 'btn sm alt', 'data-gal-act': 'confirm-exit', onclick: e => leaveStage(e),
              }, saveFailed ? '重试保存' : hasPosition() ? '保留位置退出' : '退出演出'))))),

      h('section', {
        class: 'gal-box' + (awaitingChoice ? ' waiting-choice' : '') + (finishedChapter ? ' finished' : '') + (typing ? ' is-typing' : (!finishedChapter && !awaitingChoice && !holding ? ' line-ready' : '')),
        'data-active-side': activeSide,
        'data-line-state': finishedChapter ? 'finished' : awaitingChoice ? 'choice' : holding ? 'hold' : typing ? 'typing' : 'ready',
        onclick: () => { if (!awaitingChoice && !finishedChapter && !showingLog && !confirming) advance(); },
      },
        h('div', { class: 'gal-speaker-bar' },
          h('span', { class: 'gal-speaker-plate', style: { '--sp-color': sp.color } }, finishedChapter ? '章节落幕' : sp.name),
          roleText ? h('span', { class: 'gal-speaker-role' }, roleText) : null),
        h('div', { class: 'gal-divider-row', 'aria-hidden': 'true' }, svg('genshinDivider', 'gal-genshin-divider')),
        h('p', { class: 'gal-dialogue-text' }, finishedChapter
          ? (rewardResult?.reqKind === 'active' ? '「委托还在进行中，先去完成目标吧！」' : `「${ch.title}」演出圆满完成！`)
          : fullText.slice(0, typedLen)),
        !finishedChapter && h('div', { class: 'gal-box-foot', 'data-foot-ready': (!typing && !awaitingChoice && !holding) ? '1' : '0' },
          h('span', { class: 'gal-hint' }, awaitingChoice ? '请在右侧选择回应'
            : holding ? '角色沉吟中 · 请稍候'
            : typing ? '点击立显全文 · Space'
              : totalLines === 0 ? '点击对话框继续' : '点击对话框或按 Space 继续'),
          h('span', { class: 'gal-advance-caret' + (!typing && !awaitingChoice && !holding ? ' is-ready' : ''), 'data-caret-state': typing ? 'typing' : awaitingChoice ? 'choice' : holding ? 'hold' : 'ready', 'aria-hidden': 'true' }, svg('genshinCaret'))))
    );
    const overlay = showingLog || confirming;
    for (const hidden of stage.querySelectorAll('.gal-choices, .gal-clear-card, .gal-box')) hidden.inert = overlay;
    if (showingLog) {
      stage.querySelector('[data-gal-act="log-close"]')?.focus({ preventScroll: true });
      const logList = stage.querySelector('.gal-log-list');
      if (logList) logList.scrollTop = prevLogScroll !== undefined ? prevLogScroll : logList.scrollHeight;
    } else if (confirming) {
      stage.querySelector('[data-gal-act="confirm-stay"]')?.focus({ preventScroll: true });
    } else if (awaitingChoice) {
      const choicesEl = stage.querySelector('.gal-choices');
      if (choicesEl && !choicesEl.contains(document.activeElement)) {
        (choicesEl.querySelector('.gal-choice-btn.chosen') || choicesEl.querySelector('.gal-choice-btn'))?.focus({ preventScroll: true });
      }
    } else if (finishedChapter && !showingLog && !confirming) {
      const clearCard = stage.querySelector('.gal-clear-card');
      if (clearCard && !clearCard.contains(document.activeElement)) {
        (clearCard.querySelector('[data-gal-cloth], [data-gal-act="next-chapter"], [data-gal-act="finish"]') || clearCard.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
      }
    }
  };

  const onKeyDown = (e) => {
    if (!onStage() || e.isComposing) return;
    if (e.repeat && (e.code === 'Enter' || e.code === 'Space' || /^[1-9]$/.test(e.key))) {
      e.preventDefault();
      return;
    }
    if (confirming) {
      // 确认层打开时，空格/回车不再推进剧情（避免误触把演出继续下去）
      if (e.code === 'Space' || e.code === 'Enter') {
        if (e.target?.closest?.('button, input, textarea, select')) return;
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (awaitingChoice && !showingLog && e.key >= '1' && e.key <= '9') {
      if (e.target?.closest?.('input, textarea, select')) return;
      const idx = Number(e.key) - 1;
      if (currentLineObj()?.choices?.[idx]) {
        e.preventDefault();
        pickOption(idx);
        return;
      }
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (e.target?.closest?.('button, input, textarea, select')) return;
      e.preventDefault();
      advance();
    }
  };
  window.addEventListener('keydown', onKeyDown);
  offKey = () => window.removeEventListener('keydown', onKeyDown);
  // 舞台上任何没有自己用途的地方（顶栏空白、四周留白）点了都是下一句
  stage.addEventListener('click', (e) => {
    if (e.target?.closest?.('button, a, input, textarea, select, .gal-arena, .gal-box, .gal-choices, .gal-log-overlay, .gal-confirm-layer, .gal-clear-card')) return;
    advance();
  });

  // 整屏演出期间停掉 3D 循环，减少后台持续重绘开销
  const pauseWorld = () => { try { app?.setRenderPaused?.(true); } catch (e) { /* 老宿主无此方法时不影响演出 */ } };
  const resumeWorld = () => { try { app?.setRenderPaused?.(false); } catch (e) { /* 同上 */ } };
  pauseWorld();
  modalRef = ui.modal(stage, {
    cls: 'gal-modal',
    veilCls: 'gal-veil',
    onVeilPress: () => {
      if (showingLog || confirming) return true;
      if (finishedChapter) return false;
      advance(); return true;
    },
    onEscape: () => {
      if (showingLog) { audio.sfx('click'); showingLog = false; renderStage(); stage.querySelector('[data-gal-act="log"]')?.focus?.({ preventScroll: true }); return true; }
      if (confirming) { audio.sfx('click'); confirming = false; renderStage(); stage.querySelector('[data-gal-act="close"]')?.focus?.({ preventScroll: true }); return true; }
      return false;
    },
    // Esc / X 走 close()：演出未完结时先弹舞台内确认层
    beforeClose: () => {
      if (forceClose) return true;
      if (finishedChapter) return true;
      confirming = true;
      saveFailed = false;
      audio.sfx('tab');
      renderStage();
      return false;
    },
    onClose: () => {
      alive = false;
      stopTimer();
      clearHold();
      offKey?.();
      offReplace?.();
      reading?.dispose();
      restoreStageCamera3D();
      resumeWorld();
      opts.onClose?.();
      if (finishedChapter && !forceClose && source === S && (opts.returnToHub || doneBack)) {
        if (doneBack) doneBack();
        else openStoryHub(arc.group, arc.id);
      }
    },
  });
  offReplace = bus.on('stateReplaced', () => closeQuietly());
  if (resume) recall();
  startLine();
  return modalRef;
}

// 打开「海湾剧情剧场」总览面板（主线手账 / 6位常住居民 / 5位原作访客 / 6组羁绊群像 / 15组关系图谱）
export function openStoryHub(initialTab = 'auto', focusArcId = null, opts = {}) {
  return openStoryHubPanel(initialTab, focusArcId, opts, {
    getUi,
    galPortrait,
    openStoryScene,
    openStoryHub,
  });
}
