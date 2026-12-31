// 星梦裁缝铺：四列布料在透视平面上由远到近送入针脚线；沿用原音乐与判定时钟。
// 支持双声部四手联弹协作：左 2 轨主裁缝（D/F）+ 右 2 轨星芒刺绣（J/K 或 ←/↓/↑/→），含同心金线合奏与断针接力补针。
// 2026-10 曲库切片：六首手工短曲 + 一首四课教学谱、10 次跟拍校准、早/晚复盘、轻松/标准档、
// 副歌裙摆与长针脚刺绣边、左右轮答与同步和弦、练习声部、曲段演出与分段重试。
import { hudArt } from './hud-art.js';
import { THREE } from '../core/kit.js';
import { MiniGame } from './common.js';
import { S } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, seeded, squashPulse } from '../core/util.js';
import { threadPerfectCount } from '../shared/endless-slices.js';
import { arrangeTailorChart, tailorReprise, tailorStarTargets, tailorHandGoal, tailorAssistRate } from '../shared/tailor-service.js';
import { TAILOR_LANES, tailorKeyLane, fourLaneChart, TAILOR_SONG_ORDER, TAILOR_DIFFICULTIES, TAILOR_VOICES, DEFAULT_DIFFICULTY, DEFAULT_VOICE, TAILOR_LESSONS, TAILOR_TUTORIAL_ID, TAILOR_TUTORIAL_DURATION, buildSongChart, buildTutorialChart, tailorSong, songStepDur, chartDuration, chartSection, duetGroups, tutorialLessonAt, judgeOffset, offsetOf, rearmCalibration, sanitizeCalibration, countLongNotes, aiLanesFor, tailorStageCurriculum } from './tailor-lanes.js';
import { FABRIC, LANE_X, buildTailorStage, createStageNote, renderStageNote, animateTailorStage, fitTailorCamera, projectTailorInput, disposeTailorNotes, applyStageMood, revealSkirt, advanceEmbroidery, stageMoodSnapshot } from './tailor-stage.js';
import { buildTailorSongPanel, buildTailorCalibrationPanel, buildTailorRetryBar, syncTailorSongPanel, selectTailorSong, setTailorDifficulty, setTailorVoice, setTailorPractice, confirmTailorSong, pickTailorSong, runTailorFlow, openTailorCalibration, closeTailorCalibration, pumpTailorCalibration, tapTailorCalibration, finishTailorCalibration, renderTailorCalibration, syncTailorRelayBadge, useTailorGoldenShuttle, tailorStageTrialStatus, triggerTailorRelayStitch, onTailorCoopToggle, partnerTailorStitch, noteTailorDuetHit, noteTailorDuetMiss, syncTailorMannequin, finishTailorGarment, retryTailorSection, assistTailorScope, finishTailorSession, onTailorFinish, buildTailorResultLines } from './tailor-panels.js';

const LANE_COL = TAILOR_LANES.map(lane => lane.color);
const NOTE_EXIT_DELAY = 3 / 5.2; // 沿用旧谱面越过判定后的回收时机
const LEAD = 0.7; // 提前出现的秒数
const SECTION_NAMES = { intro: '前奏', verse: '主歌', chorus: '副歌', bridge: '过门', outro: '收尾', call: '轮答段', lesson: '教学' };
const TEMPLATES = [
  [[0, 4], [0, 4], [0, 2, 4], [0, 4, 6]],
  [[0, 2, 4, 6], [0, 4, 6], [0, 2, 4], [0, 3, 4, 6]],
  [[0, 2, 4, 6], [0, 2, 4, 5, 6], [0, 3, 4, 6], [0, 1, 2, 4, 6]],
  [[0, 2, 3, 4, 6], [0, 2, 4, 5, 6], [0, 1, 2, 4, 6, 7], [0, 2, 3, 4, 6, 7]],
];

function buttonNote() {
  return h('div', { class: 'tailor-note', 'aria-hidden': 'true' }, h('i', { class: 'tailor-thread' }), h('b', { class: 'tailor-button' }));
}

export class TailorGame extends MiniGame {
  constructor(game) {
    super(game, 'tailor', { duration: 62, stars: [0, 0, 0], lives: 8 });
    if (this.endless) this.duration = this.time = 420; // 无尽：谱面一直排下去，扣完爱心打烊
    this.notes = [];
    this.stats = { marvelous: 0, perfect: 0, good: 0, miss: 0 };
    this.feverActive = false;
    this.feverHits = 0;
    this.fabricId = 'velvet';
    this.mannequinTint = '#d95b82';
    this.garments = 0;
    this.sewn = 0;
    this.goldSyncs = 0;
    this.handCount = 0;
    this.handPerfect = 0;
    this.assistPoints = 0;
    this.assistPaid = 0;
    this.goldStitches = 0;
    this.cornerSnaps = 0;
    this.mannequinSpinT = 0;
    this.lastHitLane = -1;
    this.lastHitAt = -99;
    this.relayCharges = 2;
    this.relaySaves = 0;
    this.goldenShuttleCharges = 1;
    this.shuttleActiveT = 0;
    this.shuttlePolished = 0;
    this.curriculum = tailorStageCurriculum(this.stage);
    // 只调整提前看见纽扣的距离，谱面、音频与实际判定时窗保持一致。
    this.noteLead = this.shiftTheme?.lead ?? LEAD;
    this.comboShield = false;
    this.shieldCooldown = 0;
    this.holding = TAILOR_LANES.map(() => null);
    this.heldKeys = new Set();
    this.heldPointers = new Map();
    this.pointerTargets = new Map();
    this.heldTouches = new Map();
    this.awaitHoldResume = false;
    this.refAspect = 1.75;
    // —— 曲库切片状态 ——
    this.songId = this.endless ? TAILOR_SONG_ORDER[0] : this.curriculum.recSong;
    this.difficultyId = DEFAULT_DIFFICULTY;
    this.voiceId = this.endless ? DEFAULT_VOICE : this.curriculum.recVoice;
    this.practice = !this.endless && game.playOpts?.practice === true;
    this.calibMs = sanitizeCalibration(S.settings?.tailorCalib) ?? 0;
    this.timing = [];
    this.holdingTaps = 0;
    this.chordSyncs = 0;
    this.callAnswers = 0;
    this.longDone = 0;
    this.aiSewed = 0;
    this.retries = { chorus: 0, long: 0 };
    this.duetState = new Map();
    this.sectionId = null;
    this.skirtShown = false;
    this.lessonIdx = -1;
    this.moodSnapshot = null;
    this.grade = 'C';
    this.fullCombo = false;
    this.allPerfect = false;
    this.garmentQuality = '🧵 练习走线款';
    this.aiLanes = new Set(aiLanesFor(this.voiceId));
    this.calibClock = () => performance.now();
    // Key Override（在 mount 前设置以确保按钮 title 与初始文案同步为空格）
    this.momoSkillKey = 'Space'; // 音游专属：用空格
    this.build();
    this.mount();
  }

  build() {
    buildTailorStage(this);
    this.pool = TAILOR_LANES.map(() => []);
  }

  mount() {
    this.touchMode = !!(window.NikkiNative || matchMedia?.('(pointer: coarse)')?.matches);
    this.judgeEl = h('div', { class: 'judge' });
    this.bigCombo = h('div', { class: 'bigcombo', style: { opacity: 0 } }, h('b', {}, '0'), h('span', {}, '连击'));
    this.keyEls = TAILOR_LANES.map((lane, i) => h('button', {
      class: 'lanekey', style: { '--c': lane.color, '--lane-pressed': lane.color + '66' }, 'data-tailor-key': i, 'aria-label': `${lane.name}轨道 ${lane.key}`,
    }, h('i'), hudArt('paw'), h('span', { class: 'kbd' }, lane.key), h('span', { class: 'lane-name' }, lane.name), h('span', { class: 'lane-part' })));
    this.laneEls = TAILOR_LANES.map((lane, i) => h('div', {
      class: 'tailor-lane', style: { '--c': lane.color, '--lane-bg': lane.color + '33', '--lane-pressed': lane.color + '66' }, 'data-tailor-lane': i, 'aria-label': `${lane.name}布料谱道`,
    }));
    this.laneField = h('div', { class: 'tailor-lanes' }, ...this.laneEls,
      h('div', { class: 'tailor-judge-line', 'aria-hidden': 'true' }, h('span', {}, '针脚判定线')));
    this.relaySpan = h('span', { class: 'tailor-relay-badge', 'data-tailor-assist': '', 'data-tailor-relay': '', role: 'button', tabindex: '0', onclick: () => this.triggerRelayStitch(), title: '搭档接力补针：挽救漏拍针脚（快捷键 R）' }, hudArt('needle'), h('b', { class: 'tl-say' }), h('em', {}), h('small', { class: 'tl-caption' }, '补针'));
    this.shuttleSpan = h('span', { class: 'tailor-shuttle-badge', 'data-tailor-steady': '', 'data-tailor-shuttle': '', role: 'button', tabindex: '0', onclick: () => this.useGoldenShuttle(), title: '开启5秒金梭压脚稳针：将Good针脚自动精修为Perfect（快捷键 V）' }, hudArt('shuttle'), h('b', { class: 'tl-say' }), h('em', {}), h('small', { class: 'tl-caption' }, '稳针'));
    this.coopHintEl = h('span', { class: 'tailor-voice-guide' });
    this.sectionTipEl = h('div', { class: 'tailor-section-tip', 'aria-live': 'polite' });
    this.onCoopToggle();
    this.board = h('div', { class: 'tailor-board' },
      h('div', { class: 'tailor-board-title' }, this.relaySpan, this.coopHintEl, this.shuttleSpan),
      this.laneField, h('div', { class: 'lanekeys' }, ...this.keyEls));
    this.progFill = h('b', { class: 'tl-stitches' }, '0 / 14');
    this.progNum = h('span', { class: 'tailor-made', 'aria-label': '成衣 0 件' }, hudArt('dress'), h('b', {}, '0'));
    this.feverSpan = h('span', {
      class: 'tailor-fever-badge', 'data-tailor-fever': 'idle',
    }, hudArt('flame'), h('b', { class: 'tl-say' }, '🔥华彩金梭 ×1.25'));
    this.mountHUD([this.judgeEl, this.bigCombo, this.board]);
    this.hudEl.classList.add('tailor');
    this.hudEl.classList.toggle('tailor-touch', this.touchMode);
    // 暂停与提前打烊用各店同一个右上角「Ⅱ 暂停」：点或按 Esc 先停住乐曲再确认
    this.comboEl.replaceWith(h('div', { class: 'gprog' }, this.progFill, this.progNum), this.feverSpan);
    this.comboEl = h('div');
    this.buildSongPanel();
    this.selectFabric(this.fabricId, true);
    this.buildCalibrationPanel();
    this.buildRetryBar();
    this.syncRelayBadge();
    this.hudEl.append(this.sectionTipEl);
    // 暂停也记录物理按下/松开，但不进行命中判定；选卡的鼠标不会释放键盘长按
    this.on(window, 'keydown', (e) => {
      if (!e.repeat && (e.code === 'KeyR' || e.code === 'ShiftRight') && this.playing && !this.toolLocked('relay')) {
        e.preventDefault();
        this.triggerRelayStitch();
        return;
      }
      if (!e.repeat && e.code === 'KeyV' && this.playing && !this.toolLocked('shuttle')) {
        e.preventDefault();
        this.useGoldenShuttle();
        return;
      }
      if (!e.repeat && e.code === 'Space' && this.calib?.active) { e.preventDefault(); this.tapCalibration(); return; }
      this.keyInput(e, true);
    }, { whilePaused: true });
    this.on(window, 'keyup', (e) => this.keyInput(e, false), { whilePaused: true });
    this.on(window, 'pointerdown', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') this.setTouchMode(true); }, { whilePaused: true, capture: true });
    this.on(window, 'touchstart', () => this.setTouchMode(true), { whilePaused: true, passive: true, capture: true });
    this.touchInput = 'ontouchstart' in window;
    for (const [i, target] of [...this.keyEls, ...this.laneEls].entries()) {
      const lane = () => i % TAILOR_LANES.length;
      this.on(target, 'pointerdown', (e) => {
        if (this.touchInput && e.pointerType === 'touch') return;
        this.pointerDown(lane(e), e);
      }, { whilePaused: true });
      if (this.touchInput) {
        this.on(target, 'touchstart', (e) => this.touchDown(e, lane), { whilePaused: true, passive: false });
        this.on(target, 'touchmove', (e) => {
          if (e.cancelable && [...e.changedTouches].some((t) => this.heldTouches.has(t.identifier))) e.preventDefault();
        }, { whilePaused: true, passive: false });
      }
    }
    this.on(window, 'pointerup', (e) => this.pointerUp(e), { whilePaused: true, capture: true });
    this.on(window, 'pointercancel', (e) => {
      if (this.heldPointers.has(e.pointerId)) this.interruptInputs(() => this.pointerUp(e));
    }, { whilePaused: true, capture: true });
    this.on(window, 'lostpointercapture', (e) => {
      if (this.pointerTargets.get(e.pointerId) === e.target) this.interruptInputs(() => this.pointerUp(e));
    }, { whilePaused: true, capture: true });
    if (this.touchInput) for (const type of ['touchend', 'touchcancel']) {
      this.on(window, type, (e) => {
        if (type === 'touchcancel' && [...e.changedTouches].some((t) => this.heldTouches.has(t.identifier))) this.interruptInputs(() => this.touchUp(e));
        else this.touchUp(e);
      }, { whilePaused: true, passive: false, capture: true });
    }
    this.on(window, 'contextmenu', (e) => e.preventDefault(), { whilePaused: true });
    this.on(window, 'blur', () => this.interruptInputs(), { whilePaused: true });
    this.on(window, 'pagehide', () => this.interruptInputs(), { whilePaused: true });
    this.on(document, 'visibilitychange', () => { if (document.hidden) this.interruptInputs(); }, { whilePaused: true });
    if (typeof ResizeObserver === 'function') {
      this.laneObserver = new ResizeObserver(() => this.measureLanes());
      this.laneObserver.observe(this.board);
    }
    this.measureLanes();
  }

  // ————————————————— 选曲 / 难度 / 声部 / 练习 / 校准转发 —————————————————
  buildSongPanel() { return buildTailorSongPanel(this); }
  buildCalibrationPanel() { return buildTailorCalibrationPanel(this); }
  buildRetryBar() { return buildTailorRetryBar(this); }
  syncSongPanel() { return syncTailorSongPanel(this); }
  selectSong(id) { return selectTailorSong(this, id); }
  setDifficulty(id) { return setTailorDifficulty(this, id); }
  setVoice(id) { return setTailorVoice(this, id); }
  setPractice(on) { return setTailorPractice(this, on); }
  selectFabric(id, silent = false) {
    const fab = TAILOR_DIFFICULTIES.fabrics?.[id];
    if (!fab) return false;
    this.fabricId = id;
    this.mannequinTint = fab.color;
    this.mannequinParts?.[0]?.material?.color?.set?.(fab.color);
    this.mannequinParts?.[1]?.material?.color?.set?.(fab.color);
    this.fabricHarmony = TAILOR_DIFFICULTIES.evalFabricSongHarmony?.(this) || null;
    this.coutureCrest = this.fabricHarmony?.coutureCrest || null;
    this.syncSongPanel();
    if (!silent) audio.sfx('tab');
    return true;
  }
  triggerFever(on = true, silent = false) {
    const next = Boolean(on);
    const changed = this.feverActive !== next;
    this.feverActive = next;
    if (this.feverSpan) {
      this.feverSpan.classList.toggle('active', next);
      this.feverSpan.dataset.tailorFever = next ? 'active' : 'idle';
      this.feverSpan.lastChild.textContent = next ? '🔥华彩金梭 ×1.25 激活中' : '🔥华彩金梭 ×1.25';
    }
    if (next && changed && !silent && this.judgeEl) this.judge('🔥华彩金梭 ×1.25!', '#ffd76a');
    return this.feverActive;
  }
  confirmSong() { return confirmTailorSong(this); }
  pickSong(valid) { return pickTailorSong(this, valid); }
  run() { return runTailorFlow(this); }
  openCalibration() { return openTailorCalibration(this); }
  closeCalibration() { return closeTailorCalibration(this); }
  pumpCalibration() { return pumpTailorCalibration(this); }
  tapCalibration(now = this.calibClock()) { return tapTailorCalibration(this, now); }
  finishCalibration() { return finishTailorCalibration(this); }
  renderCalibration(done = false) { return renderTailorCalibration(this, done); }

  get calibSeconds() { return (this.calibMs || 0) / 1000; }
  judgeTime() { return this.songTime() - this.calibSeconds; }

  // ————————————————— 输入 —————————————————
  syncRelayBadge() { return syncTailorRelayBadge(this); }
  useGoldenShuttle() { return useTailorGoldenShuttle(this); }
  stageTrialStatus() { return tailorStageTrialStatus(this); }
  triggerRelayStitch() { return triggerTailorRelayStitch(this); }
  keyLane(code) { return tailorKeyLane(code); }
  onCoopToggle() { return onTailorCoopToggle(this); }
  partnerStitch() { return partnerTailorStitch(this); }
  laneHeld(lane) {
    return [...this.heldKeys].some((code) => this.keyLane(code) === lane) || [...this.heldPointers.values()].includes(lane) || [...this.heldTouches.values()].includes(lane);
  }
  keyInput(e, down) {
    const lane = this.keyLane(e.code);
    if (this.dead || lane < 0 || (down && e.repeat)) return;
    e.preventDefault();
    if (down) { this.heldKeys.add(e.code); this.pressLane(lane); }
    else { this.heldKeys.delete(e.code); if (!this.laneHeld(lane)) this.release(lane); this.refreshLaneInput(lane); }
  }
  pointerDown(lane, e) {
    if (this.dead || e.button > 0 || this.heldPointers.has(e.pointerId)) return;
    e.preventDefault();
    this.heldPointers.set(e.pointerId, lane);
    const target = e.currentTarget;
    try { target.setPointerCapture(e.pointerId); this.pointerTargets.set(e.pointerId, target); } catch (_) { /* 老浏览器 */ }
    this.pressLane(lane);
  }
  pointerUp(e) {
    const lane = this.heldPointers.get(e.pointerId);
    if (lane === undefined) return;
    this.heldPointers.delete(e.pointerId);
    const target = this.pointerTargets.get(e.pointerId);
    this.pointerTargets.delete(e.pointerId);
    try { if (target?.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId); } catch (_) { /* 已取消 */ }
    if (!this.laneHeld(lane)) this.release(lane);
    this.refreshLaneInput(lane);
  }
  touchDown(e, laneForTouch) {
    if (this.dead) return;
    if (e.cancelable) e.preventDefault();
    for (const touch of e.changedTouches) {
      if (this.heldTouches.has(touch.identifier)) continue;
      if (touch.target && !e.currentTarget.contains(touch.target)) continue;
      const lane = laneForTouch(touch);
      this.heldTouches.set(touch.identifier, lane);
      this.pressLane(lane);
    }
  }
  touchUp(e) {
    const released = new Set();
    for (const touch of e.changedTouches) {
      const lane = this.heldTouches.get(touch.identifier);
      if (lane === undefined) continue;
      this.heldTouches.delete(touch.identifier);
      released.add(lane);
    }
    if (released.size && e.cancelable) e.preventDefault();
    for (const lane of released) { if (!this.laneHeld(lane)) this.release(lane); this.refreshLaneInput(lane); }
  }
  interruptInputs(clear = () => this.clearInputs()) {
    if (this.calib?.active) rearmCalibration(this.calib, this.calibClock());
    const interruptedHold = this.playing && this.holding.some(n => n && !n.aiHeld);
    if (interruptedHold) this.pause();
    clear();
    if (this.holding.some(Boolean)) this.clearInputs();
    if (interruptedHold) this.resume();
  }
  clearInputs(judge = true) {
    this.heldKeys.clear(); this.heldPointers.clear(); this.heldTouches.clear();
    const targets = [...this.pointerTargets];
    this.pointerTargets.clear();
    for (const [id, target] of targets) {
      try { if (target.hasPointerCapture(id)) target.releasePointerCapture(id); } catch (_) { /* 已取消 */ }
    }
    if (judge) for (let lane = 0; lane < TAILOR_LANES.length; lane++) this.release(lane);
    else this.holding.fill(null);
    for (let lane = 0; lane < TAILOR_LANES.length; lane++) this.refreshLaneInput(lane);
  }
  refreshLaneInput(lane) {
    const held = this.laneHeld(lane) || !!this.holding[lane]?.aiHeld;
    this.keyEls[lane].classList.toggle('pressed', held);
    this.laneEls[lane].classList.toggle('pressed', held);
  }
  pressLane(lane) {
    this.refreshLaneInput(lane);
    if (this.paused) { if (this.awaitHoldResume) this.resume(); return; }
    this.hit(lane);
  }

  // ————————————————— 生命周期 —————————————————
  onEnter() {
    this.momo.setCloak(S.momoCloak);
    audio.stopMusic();
  }
  onExit() {
    if (this.dead) return;
    this.laneObserver?.disconnect();
    clearTimeout(this._tipTimer);
    clearInterval(this.calibTimer);
    this.clearInputs(false);
    this.clearNotes();
    disposeTailorNotes(this);
    super.onExit();
  }

  // 手工谱时间已含曲速，只校准伴奏的步长。额外慢速强化同时作用于伴奏与谱钟。
  startTailorTrack(from = 0) {
    audio.stopMusic();
    const trackId = this.endless ? 'tailor' : (this.song?.track || 'tailor');
    const info = audio.running ? audio.startMusic(trackId) : null;
    this.trackRate = info?.stepDur > 0 ? info.stepDur / this.stepDur : 1;
    if (info) audio.setMusicRate(this.trackRate * this.songRate);
    this.t0 = (info ? info.start : audio.now() + 0.1) - from / this.songRate;
    this._clockRunning = audio.running;
    this._clockContext = audio.ctx;
    this._clockWall = performance.now();
    this._lastSongTime = (audio.now() - this.t0) * this.songRate;
  }

  onStart() {
    this.songPanel.hidden = true;
    this.calibPanel.hidden = true;
    this.retryBar.hidden = !this.practice;
    // 判定文字从谱面上方弹出，首局提示跟按键放在同一排。
    if (this.coachEl) this.coopHintEl.after(this.coachEl);
    const tutorial = this.songId === TAILOR_TUTORIAL_ID;
    this.song = this.endless || tutorial ? null : tailorSong(this.songId);
    this.songRate = 1;
    this.stepDur = songStepDur(this.song);
    if (!this.endless) {
      this.duration = tutorial ? TAILOR_TUTORIAL_DURATION : this.song.duration;
      this.time = this.duration;
    }
    this.startTailorTrack();
    this.makeChart();
    this.applySection('intro', true);
    if (!this.endless) this.syncSongPanel();
  }
  setTouchMode(on) {
    if (this.touchMode === !!on) return;
    this.touchMode = !!on;
    this.hudEl?.classList.toggle('tailor-touch', this.touchMode);
    this.syncRelayBadge();
    this.syncMomoSkill?.();
    if (this.calibPanel && !this.calibPanel.hidden) renderTailorCalibration(this);
    if (this.awaitHoldResume && this.resumeHint) this.onResume(false);
  }
  onPause() {
    this.pausedSong = this.songTime();
  }
  onResume(force = false) {
    const need = this.holding.map((n, i) => n && !n.aiHeld && !this.laneHeld(i) ? i : -1).filter((i) => i >= 0);
    if (!force && need.length) {
      this.awaitHoldResume = true;
      if (!this.resumeHint) { this.resumeHint = h('div', { class: 'hold-resume' }); this.hudEl.append(this.resumeHint); }
      const labels = need.map((i) => this.touchMode ? TAILOR_LANES[i].name : `${TAILOR_LANES[i].name} ${TAILOR_LANES[i].key}`);
      this.resumeHint.textContent = `长针脚已暂停，按住${labels.join('、')}轨道继续`;
      return false;
    }
    this.awaitHoldResume = false;
    this.resumeHint?.remove(); this.resumeHint = null;
    this._clockRunning = audio.running;
    this._clockContext = audio.ctx;
    this._clockWall = performance.now();
    this._lastSongTime = this.pausedSong;
    this.t0 = audio.now() - this.pausedSong / this.songRate;
    if (force) this.clearInputs(false);
    return true;
  }
  songTime() {
    if (this.paused) return this.pausedSong;
    const wall = performance.now();
    if (this._clockRunning !== undefined && (audio.running !== this._clockRunning || audio.ctx !== this._clockContext)) {
      const elapsed = Math.max(0, wall - this._clockWall) / 1000;
      this._clockRunning = audio.running;
      this._clockContext = audio.ctx;
      this.t0 = audio.now() - ((this._lastSongTime || 0) / (this.songRate || 1) + elapsed);
    }
    const cur = (audio.now() - this.t0) * this.songRate;
    this._lastSongTime = cur;
    this._clockWall = wall;
    return cur;
  }
  setRhythmRate(rate) {
    const at = this.songTime();
    this.songRate = rate;
    this._clockRunning = audio.running;
    this._clockContext = audio.ctx;
    this._clockWall = performance.now();
    this._lastSongTime = at;
    this.t0 = audio.now() - at / rate;
    audio.setMusicRate((this.trackRate || 1) * rate);
  }
  get difficultyDef() { return TAILOR_DIFFICULTIES[this.difficultyId === 'normal' ? 'standard' : this.difficultyId] || TAILOR_DIFFICULTIES[DEFAULT_DIFFICULTY]; }
  get hitWindow() { return this._hitWindow ?? (this.difficultyDef.hitWindow * Math.pow(1.25, this.perks.wide || 0)); }
  set hitWindow(v) { this._hitWindow = v; }
  get perfectWindow() { return this._perfectWindow ?? (this.difficultyDef.perfectWindow * Math.pow(1.25, this.perks.wide || 0) * (1 + this.fx('strings'))); }
  set perfectWindow(v) { this._perfectWindow = v; }
  get longTolerance() { return this.difficultyDef.longTolerance; }

  // ————————————————— 谱面 —————————————————
  sewingPlan() {
    const tutorial = this.songId === TAILOR_TUTORIAL_ID;
    const stepDur = songStepDur(tutorial ? null : tailorSong(this.songId));
    const notes = tutorial ? buildTutorialChart(this.difficultyId) : buildSongChart(this.songId, this.difficultyId);
    const chart = arrangeTailorChart(notes, this.modifier?.id, stepDur);
    const baseChart = this.difficultyId !== 'master' ? notes
      : tutorial ? buildTutorialChart(DEFAULT_DIFFICULTY) : buildSongChart(this.songId, DEFAULT_DIFFICULTY);
    const handGoal = tailorHandGoal(chart, this.aiLanes);
    const starAt = tailorStarTargets(baseChart, this.stage, this.modifier?.id === 'strict' ? this.aiLanes : null);
    return { chart, tutorial, handGoal, starAt };
  }

  makeChart() {
    if (this.endless) { this.makeEndlessChart(); this.syncSewProgress(); return; }
    const { chart, tutorial, handGoal, starAt } = this.sewingPlan();
    this.chart = chart;
    this.tutorial = tutorial;
    this.total = chart.length;
    this.longTotal = countLongNotes(chart);
    this.chartEnd = chartDuration(chart, this.duration);
    // 金线仍是每 10 颗一次的合奏点，位置随手工谱固定。
    chart.forEach((n, idx) => { if (idx > 0 && idx % 10 === 0) n.gold = true; });
    this.maxScore = chart.length * 5 + this.longTotal * 6;
    this.handGoal = handGoal;
    this.starAt = starAt;
    this.syncSewProgress();
    this.syncGoalProgress?.();
    this.ci = 0;
    this.duetState = new Map(duetGroups(chart).map((group) => [group.id, { ...group, hit: new Set(), failed: false }]));
  }

  // 无尽模式保留旧的模板生成：营业到扣完爱心，没有选曲与分段重试。
  makeEndlessChart() {
    const seed = Math.floor(Math.random() * 1e6);
    const tier = Math.min(3, Math.floor((this.lv - 1) * 0.6));
    const bars = Math.floor((this.duration - 5) / (this.stepDur * 8));
    const make = (long) => {
      const rnd = seeded(seed), busy = [0, 0], chart = [];
      let lane = 0;
      for (let b = 1; b < bars; b++) {
        const prog = b / bars;
        const t = Math.min(3, Math.max(0, tier + Math.floor(prog * 8) - (b < 3 ? 1 : 0)));
        const tpl = TEMPLATES[t][Math.floor(rnd() * 4)];
        for (const s of tpl) {
          if (rnd() < 0.62) lane = 1 - lane;
          const time = (b * 8 + s) * this.stepDur;
          if (time < busy[lane]) lane = 1 - lane;
          if (time < busy[lane]) continue;
          const hold = b > 2 && s <= 4 && rnd() < (0.1 + tier * 0.025) * (long ? 2 : 1) ? (rnd() < 0.5 ? 3 : 4) : 0;
          chart.push({ time, lane, dur: hold * this.stepDur });
          if (hold) busy[lane] = time + (hold + 1) * this.stepDur;
          if (this.lv >= 2 && s === 0 && time >= busy[1 - lane] && rnd() < 0.08 + tier * 0.045) chart.push({ time, lane: 1 - lane, dur: 0 });
        }
      }
      return chart.map((note, idx) => ({ ...note, section: Math.floor(idx / 8) % 4 === 1 ? 'chorus' : 'verse' }));
    };
    const base = make(false);
    this.chart = fourLaneChart(this.modifier?.id === 'long' ? make(true) : base, this.modifier?.id === 'mirror');
    this.chart.forEach((n, idx) => { if (idx > 0 && idx % 8 === 0) n.gold = true; });
    this.total = this.chart.length;
    this.longTotal = countLongNotes(this.chart);
    this.maxScore = base.length * 5 + base.filter((n) => n.dur).length * 6;
    this.handGoal = tailorHandGoal(this.chart, this.aiLanes, true);
    this.starAt = [0.3, 0.5, 0.66].map(r => Math.round(this.maxScore * r * 0.25));
    this.syncGoalProgress?.();
    this.ci = 0;
    this.duetState = new Map();
    if (!this.game?.playOpts?.net) {
      this.reprise = { notes: tailorReprise(this.chart, this.duration, this.stepDur), counted: this.total };
    }
  }

  advanceReprise(st) {
    const { chart, reprise } = this;
    // 只预读一颗尚未出场的针。遇到长帧分批补发，漏拍仍由原判定处理。
    const limit = this.ci + 16;
    while (this.ci <= chart.length) {
      if (this.ci === chart.length) {
        const next = reprise.notes.next().value;
        if (!next) break;
        chart.push(next);
      }
      if (this.ci >= limit || chart[this.ci].time - st >= this.noteLead + 0.1) break;
      this.spawnNote(chart[this.ci++]);
    }
    // 续谱按到拍的针头与长按统计，预告不增加总数，星线和手缝目标沿用首段。
    if (st < this.duration) return;
    while (reprise.counted < this.ci && chart[reprise.counted].time <= st + 1e-6) {
      const note = chart[reprise.counted++];
      this.total++;
      if (note.dur) this.longTotal++;
    }
    // 保留最近到拍的一颗给 chartSection。场内音符、长按和释放独立由 notes 持有。
    if (reprise.counted > this.ci || reprise.counted <= 64) return;
    const cut = reprise.counted - 1;
    chart.splice(0, cut);
    this.ci -= cut;
    reprise.counted -= cut;
  }

  syncSewProgress() {
    if (!this.coopHintEl) return;
    const hands = this.handCount || 0;
    this.coopHintEl.dataset.stitches = this.handGoal ? `手缝 ${hands} / ${this.handGoal}` : (this.coop ? '左右合奏' : '跟拍缝制');
    this.coopHintEl.classList.toggle('full', !!this.handGoal && hands >= this.handGoal);
    const voice = TAILOR_VOICES[this.voiceId] || TAILOR_VOICES[DEFAULT_VOICE];
    const own = this.coop ? '1P 左 · 2P 右' : voice.name + ' · ' + voice.desc;
    if (!this.handGoal) {
      this.coopHintEl.textContent = own;
      return;
    }
    const share = Math.round(tailorAssistRate(hands, this.handGoal) * 100);
    const first = !hands && this.chart?.find(n => !this.aiLanes.has(n.lane));
    const wait = first?.time > 6 && !this.stats.miss ? `第 ${Math.floor(first.time)} 秒加入` : '';
    const detail = this.aiLanes.size && hands < this.handGoal ? `手缝 ${hands}/${this.handGoal} · 合奏 ${share}%` : `手缝 ${hands} 颗${this.aiLanes.size ? ' · 合奏已满' : ''}`;
    this.coopHintEl.textContent = `${own}\n${wait || detail}`;
  }

  syncMannequin() { return syncTailorMannequin(this); }

  // ————————————————— 曲段演出 —————————————————
  applySection(sectionId, instant = false) {
    this.sectionId = sectionId;
    const moodId = sectionId === 'lesson' ? 'verse' : sectionId;
    applyStageMood(this, moodId, instant);
    this.moodSnapshot = stageMoodSnapshot(this);
    if (!this.endless && sectionId !== 'lesson') this.showSectionTip(SECTION_NAMES[sectionId] || sectionId, 1500);
  }
  onSectionChange(prev, next) {
    if (prev === 'chorus' && !this.skirtShown) {
      this.skirtShown = true;
      if (revealSkirt(this)) {
        this.judge('👗副歌完成 · 裙摆成形!', '#ffb6d3');
        audio.sfx('success');
        fx.sparkle(this.scene, new THREE.Vector3(-4.65, 1.9, -3.2), 14, ['#ffb6d3', '#ffd76a', '#ffffff']);
      }
    }
    if (next === 'chorus') { this.triggerFever(true, true); this.showSectionTip('副歌 · 左右同拍点亮裙摆', 1800); }
    if (next === 'call') this.showSectionTip('轮答段 · 左句先答，右句接上', 2000);
    this.moodSnapshot = stageMoodSnapshot(this);
  }
  showSectionTip(text, ms = 1600) {
    if (!this.sectionTipEl) return;
    this.sectionTipEl.textContent = text;
    this.sectionTipEl.classList.add('show');
    clearTimeout(this._tipTimer);
    this._tipTimer = setTimeout(() => this.sectionTipEl?.classList.remove('show'), ms);
  }
  advanceEmbroidery() {
    const target = Math.min(4, this.longDone);
    if (advanceEmbroidery(this, target) > 0) this.moodSnapshot = stageMoodSnapshot(this);
  }
  coachDoneCount() { return this.handCount || 0; }
  coachStep() {
    const hold = this.notes.find((n) => n.state === 'hold' && !n.assisted);
    if (hold) {
      const lane = TAILOR_LANES[hold.lane];
      return { text: `按住「${lane.name}」，到线尾再松手`, el: this.keyEls?.[hold.lane] || null };
    }
    let next = null;
    for (const n of this.notes) {
      if (n.state !== 'fly' || this.aiLanes.has(n.lane)) continue;
      if (!next || n.time < next.time) next = n;
    }
    if (!next) return { text: '纽扣到线时，点同色键', el: null };
    const lane = TAILOR_LANES[next.lane], dtNote = next.time - this.judgeTime();
    if (dtNote <= 0.45) return { text: `${next.dur ? '按住' : '现在点'}「${lane.name}」！`, el: this.keyEls?.[next.lane] || null };
    return { text: `等「${lane.name}」纽扣落到线再点`, el: this.keyEls?.[next.lane] || null };
  }

  // ————————————————— 双声部呼应 —————————————————
  noteDuetHit(n) { return noteTailorDuetHit(this, n, LANE_COL); }
  noteDuetMiss(n) { return noteTailorDuetMiss(this, n); }

  // ————————————————— 判定 —————————————————
  measureLanes() {
    if (!this.laneField?.isConnected || this.dead) return;
    const stage = this.board.getBoundingClientRect();
    fitTailorCamera(this, stage.width, stage.height);
    projectTailorInput(this, stage.width, stage.height);
    this.noteSpeed = (this.judgeY - this.noteSize / 2) / this.noteLead;
    if (this.chart) this.renderNotes(this.songTime());
  }
  onResize() { this.measureLanes(); }
  clearNotes() {
    for (const n of this.notes) n.el.remove();
    this.notes.length = 0;
    this.noteGroup.clear();
    for (const pool of this.pool) pool.length = 0;
  }
  spawnNote(n) {
    const el = this.pool[n.lane].pop() || buttonNote();
    el.className = 'tailor-note' + (n.gold ? ' gold' : '');
    el.style.opacity = '';
    el.dataset.lane = n.lane;
    el.stageNote ||= createStageNote(this, n.lane);
    const note = { ...n, el, visual: el.stageNote, thread: el.firstChild, state: 'fly', fade: 1 };
    note.thread.hidden = !n.dur; // 长短针在一颗纽扣的生命周期内不变，复用池节点时设一次即可
    this.laneEls[n.lane].append(el);
    this.notes.push(note);
    this.renderNote(note, this.songTime());
  }
  renderNote(n, time) {
    const holding = n.state === 'hold';
    const y = holding ? this.judgeY : this.judgeY + (time - n.time) * this.noteSpeed;
    n.el.style.transform = `translate3d(0,${(y - this.noteSize / 2).toFixed(2)}px,0)`;
    n.el.classList.toggle('hold', holding);
    n.el.classList.toggle('sewn', n.state === 'sewn');
    const remaining = holding ? Math.max(0, n.time + n.dur - time) : n.dur;
    const tailLength = Math.max(0, Math.min(y, remaining * this.noteSpeed));
    n.thread.style.height = tailLength.toFixed(2) + 'px';
    renderStageNote(this, n, y, tailLength);
    if (n.state === 'miss') n.el.style.opacity = String(n.fade);
  }
  renderNotes(time) { for (const n of this.notes) this.renderNote(n, time); }

  stitchPoint(lane, above) {
    return this.workstation.localToWorld(new THREE.Vector3(LANE_X[lane], FABRIC.y + above, FABRIC.judgeZ));
  }

  hit(lane) {
    if (!this.playing) return;
    const kEl = this.keyEls[lane];
    kEl.classList.add('hit');
    setTimeout(() => kEl.classList.remove('hit'), 90);
    this.needles[lane].k = 1;
    if (this.holding[lane]) return;
    const t = this.judgeTime();
    let best = null, bd = this.hitWindow;
    for (const n of this.notes) {
      if (n.state !== 'fly' || n.lane !== lane) continue;
      const d = Math.abs(n.time - t);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best) { audio.sfx('step'); return; }
    const offsetMs = offsetOf(t, best.time, 0);
    // 「大号针脚」与「珠弦」套装放宽的是 perfectWindow，判定要读放宽后的值，不能只看难度表。
    const inPerfect = Math.abs(offsetMs) < this.perfectWindow * 1000;
    const verdict = inPerfect ? { grade: 'perfect' } : judgeOffset(offsetMs, this.difficultyId);
    const isCornerTurn = this.lastHitLane >= 0 && this.lastHitLane !== lane && Math.abs(t - this.lastHitAt) <= 0.45;
    const cornerSnap = isCornerTurn && verdict.grade === 'good' && Math.abs(offsetMs) <= this.perfectWindow * 1.28 * 1000;
    const shuttleSnap = (this.shuttleActiveT || 0) > 0 && verdict.grade === 'good' && Math.abs(offsetMs) <= 185;
    if (cornerSnap) this.cornerSnaps = (this.cornerSnaps || 0) + 1;
    if (shuttleSnap) { this.shuttlePolished = (this.shuttlePolished || 0) + 1; this.addScore(2); }
    this.lastHitLane = lane;
    this.lastHitAt = t;
    this.recordTiming(offsetMs);
    const perfect = verdict.grade === 'perfect' || cornerSnap || shuttleSnap;
    if (!this.stitch(best, perfect, offsetMs, cornerSnap || shuttleSnap)) return;
    // 搭档接力、AI 和大喵也会 stitch，只有这里才是玩家亲手下针。
    if (this.shiftTheme?.id === 'rush' || (this.shiftTheme?.id === 'gown' && perfect)) this.shiftCount++;
  }
  recordTiming(offsetMs) {
    if (!Number.isFinite(offsetMs)) return;
    this.timing.push(Math.round(offsetMs));
    if (this.timing.length > 600) this.timing.splice(0, this.timing.length - 600);
  }

  // 手缝、大喵的主动技能即时计分。AI 和接力缝制保留演出，合奏分随本人进度入账。
  scoreStitch(note, points) {
    const partner = note?.assisted && !this._momoCasting;
    if (partner) this.assistPoints = (this.assistPoints || 0) + Math.round(points);
    const share = tailorAssistRate(this.handCount, this.handGoal);
    const earned = Math.floor((this.assistPoints || 0) * share);
    const credit = Math.max(0, earned - (this.assistPaid || 0));
    if (credit) this.assistPaid = earned;
    const gain = (partner ? 0 : points) + credit;
    if (gain > 0) this.addScore(gain);
  }

  stitch(n, perfect, offsetMs = 0, cornerSnap = false) {
    if (!this.playing || n.state !== 'fly') return false;
    const lane = n.lane;
    const now = this.judgeTime();
    const diff = offsetMs || Math.round((now - (n.time || now)) * 1000);
    n.state = n.dur ? 'hold' : 'sewn';
    if (n.dur) {
      n.aiHeld = !!n.assisted;
      this.holding[lane] = n;
    }
    this.sewn++;
    if (!n.assisted) {
      this.handCount = (this.handCount || 0) + 1;
      if (perfect && this.endless) this.handPerfect++;
      this.syncSewProgress();
    }
    this.stats[perfect ? 'perfect' : 'good']++;
    if (!n.assisted && this.perks.goldthread) {
      this.goldRun = perfect ? (this.goldRun || 0) + 1 : 0;
      if (this.goldRun >= threadPerfectCount(this.perks.goldthread)) {
        this.goldRun = 0;
        if (this.lives < this.maxLives) { this.lives++; this.renderLives(); this.judge('金线护心 +1', '#ffd76a'); }
      }
    }
    if (perfect && Math.abs(diff) <= 45) this.stats.marvelous = (this.stats.marvelous || 0) + 1;
    this.setCombo(this.combo + 1);
    if (this.combo >= 10 && !this.feverActive) this.triggerFever(true, true);
    if (this.shieldCooldown > 0) this.shieldCooldown--;
    if (this.combo >= 20 && (this.shieldCooldown || 0) <= 0) this.comboShield = true;
    if (this.combo > 0 && this.combo % 12 === 0 && (this.relayCharges || 0) < 3) {
      this.relayCharges = (this.relayCharges || 0) + 1;
      this.syncRelayBadge();
    }
    const goldHit = !!(n.gold && perfect);
    if (goldHit) this.goldStitches = (this.goldStitches || 0) + 1;
    if (lane < 2) this.lastLeftHitAt = now; else this.lastRightHitAt = now;
    const otherSideAt = lane < 2 ? (this.lastRightHitAt ?? -99) : (this.lastLeftHitAt ?? -99);
    const duetChordHit = !!(this.coop && this.sewn >= 6 && Math.abs(now - otherSideAt) <= 0.065 && (now - (this.lastChordThreadAt || -99)) > 0.22);
    if (duetChordHit) {
      this.lastChordThreadAt = now;
      this.scoreStitch(n, 12);
      if (this.mannequin?.position) fx.sparkle(this.scene, this.mannequin.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 10, ['#ffd76a', '#ff9fbd', '#ffffff']);
    }
    const goldSync = !!((goldHit && this.coop) || duetChordHit);
    if (goldSync) this.goldSyncs = (this.goldSyncs || 0) + 1;
    const points = (perfect ? 5 : 3) + Math.min(3 + this.fx('ballet'), Math.floor(this.combo / 10)) + (goldHit ? 3 : 0);
    const rawScore = this.modifier?.id === 'strict' ? (perfect ? points * 1.6 : 0) : points;
    if (this.feverActive) this.feverHits = (this.feverHits || 0) + 1;
    this.scoreStitch(n, this.feverActive ? Math.round(rawScore * 1.25) : rawScore);
    audio.sfx(perfect ? 'perfect' : 'good');
    const judgeTxt = goldSync ? '🤝同心金线 Perfect!' : perfect ? (n.gold ? '✨Perfect!' : cornerSnap ? '✂️拐角顺裁 Perfect!' : 'Perfect!') : (diff < 0 ? 'Good · 偏快' : 'Good · 偏慢');
    this.judge(judgeTxt, n.gold && perfect ? '#ffd76a' : perfect ? '#f0679a' : '#6fcf9f');
    const p = this.stitchPoint(lane, 0.4);
    fx.sparkle(this.scene, p, n.gold ? 12 : perfect ? 9 : 4, [n.gold ? '#ffd76a' : LANE_COL[lane], '#ffffff', '#fff3a8']);
    this.renderNote(n, now);
    const ring = this.rings[lane];
    this.tween({ dur: 0.25, update: (k) => ring.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.3) });
    if (this.bobbins?.[lane]) squashPulse(this.bobbins[lane], 0.16, 0.2, this.bobbins[lane].scale?.x || 1);
    if (this.nikki?.root) squashPulse(this.nikki.root, 0.06, 0.16, this.nikki.root.scale?.x || 1.45);
    // 每缝 14 颗纽扣完成一件成衣，实时同步 3D 假人模台
    const per = 14;
    this.progFill.textContent = `${this.sewn % per} / ${per}`;
    this.syncMannequin();
    if (this.sewn % per === 0) this.finishGarment(n);
    this.noteDuetHit(n);
    return true;
  }
  release(lane) {
    if (this.paused) { if (this.awaitHoldResume) this.resume(); return; }
    const n = this.holding[lane];
    if (n?.aiHeld) return;
    if (!n || !this.playing) return;
    this.endHold(n, this.judgeTime() >= n.time + n.dur - this.longTolerance);
  }
  endHold(n, ok) {
    if (!this.playing || n.state !== 'hold' || this.holding[n.lane] !== n) return;
    this.holding[n.lane] = null;
    if (ok) {
      n.state = 'sewn';
      const points = (6 + Math.min(3 + this.fx('ballet'), Math.floor(this.combo / 10))) * (1 + (this.perks.longtail || 0));
      this.scoreStitch(n, this.modifier?.id === 'strict' ? points * 1.6 : points);
      if (this.modifier?.id === 'long') this.scoreStitch(n, 8);
      this.setCombo(this.combo + 1);
      this.stats.perfect++;
      this.longDone++;
      this.advanceEmbroidery();
      audio.sfx('perfect');
      this.judge(this.longDone > 0 ? `长针脚! · 刺绣边 ${Math.min(4, this.longDone)}/4` : '长针脚!', '#a58bea');
      fx.sparkle(this.scene, this.stitchPoint(n.lane, 0.4), 10, [LANE_COL[n.lane], '#ffffff', '#fff3a8']);
      this.noteDuetHit(n);
    } else {
      n.state = 'miss';
      this.goldRun = 0;
      this.stats.miss++;
      if (this.feverActive) this.triggerFever(false, true);
      this.loseLife('长针提前松手');
      if (this.comboShield && this.combo >= 6) {
        this.comboShield = false;
        this.shieldCooldown = 8;
        this.setCombo(Math.floor(this.combo / 2));
        this.judge('🛡️金针护盾 · 连击折半保留!', '#ffd76a');
      } else {
        this.setCombo(0);
        this.judge('断线了', '#9a8290');
      }
      audio.sfx('miss');
      this.noteDuetMiss(n);
    }
  }
  finishGarment(note) { return finishTailorGarment(this, note); }
  judge(text, color) {
    const el = this.judgeEl;
    el.textContent = text;
    el.style.setProperty('--c', color);
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
  setCombo(n) {
    super.setCombo(n);
    n = this.combo;
    if (n === 0 && this.feverActive) this.triggerFever(false, true);
    if (!this.bigCombo) return;
    this.bigCombo.style.opacity = n >= 3 ? 1 : 0;
    this.bigCombo.firstChild.textContent = n;
    this.bigCombo.classList.remove('pop');
    void this.bigCombo.offsetWidth;
    this.bigCombo.classList.add('pop');
  }
  momoNotes() {
    const t = this.judgeTime();
    return this.notes.filter((n) => (n.state === 'hold' && this.holding[n.lane] === n)
      || (n.state === 'fly' && !this.holding[n.lane] && n.time >= t - this.hitWindow && n.time <= t + 1))
      .sort((a, b) => a.time - b.time).slice(0, 4);
  }
  canMomoSkill() {
    if (!this.chart) return false;
    const t = this.judgeTime();
    return this.notes.some((n) => (n.state === 'hold' && this.holding[n.lane] === n)
      || (n.state === 'fly' && !this.holding[n.lane] && n.time >= t - this.hitWindow && n.time <= t + 1));
  }
  onMomoSkill() {
    if (!this.playing || !this.canMomoSkill()) return false;
    for (const n of this.momoNotes()) {
      if (n.state === 'fly') {
        n.assisted = true;
        this.stitch(n, true, 0);
      }
      if (n.state === 'hold') this.endHold(n, true);
    }
    this.judge('🐾 大喵巧手 · 自动缝制!', '#e9a520');
    return true;
  }

  // ————————————————— 练习重试与结算转发 —————————————————
  retrySection(kind) { return retryTailorSection(this, kind); }
  assistScope() { return assistTailorScope(this); }
  finish() { return finishTailorSession(this, () => super.finish()); }
  onFinish() { return onTailorFinish(this); }
  resultLines() { return buildTailorResultLines(this); }

  // ————————————————— 每帧 —————————————————
  tick(dt, time) {
    if (this.shuttleActiveT > 0 && this.playing) {
      this.shuttleActiveT = Math.max(0, this.shuttleActiveT - dt);
      this.syncRelayBadge();
    }
    this.nikki.update(dt);
    this.momo.update(dt);
    if (this.momoJump > 0) { this.momoJump = Math.max(0, this.momoJump - dt); this.momo.root.position.y = this.momoBaseY + Math.abs(Math.sin(this.momoJump * 10)) * 0.5; }
    if (this.mannequinSpinT > 0 && this.mannequin) {
      this.mannequinSpinT = Math.max(0, this.mannequinSpinT - dt);
      this.mannequin.rotation.y = 0.35 + (1 - this.mannequinSpinT / 0.85) * Math.PI * 2;
      if (this.mannequinSpinT === 0) this.mannequin.rotation.y = 0.35;
    }
    const st = this.state === 'play' && this.chart ? this.songTime() : null;
    const flow = st !== null ? st : time;
    const beat = st !== null ? (st / (this.stepDur * 2)) % 1 : 0;
    const pulse = st !== null ? Math.max(0, 1 - beat * 3) : 0;
    this.momo.body.position.y = pulse * 0.12;
    animateTailorStage(this, dt, flow, pulse);
    if (st === null) return;
    if (this.reprise) {
      if (!this.playing || this.failing) return;
      this.advanceReprise(st);
    } else {
      if (this.endless && this.chart.length && this.ci >= this.chart.length && st > this.chart[this.chart.length - 1].time + 3) { this.finish(); return; }
      while (this.ci < this.chart.length && this.chart[this.ci].time - st < this.noteLead + 0.1) this.spawnNote(this.chart[this.ci++]);
    }
    this.partnerStitch();
    // 曲段转折：只有换段才改灯光/布料/角色动作，并结算副歌裙摆。
    const sectionNow = chartSection(this.chart, st);
    if (sectionNow !== this.sectionId) {
      const prev = this.sectionId;
      this.applySection(sectionNow);
      if (prev) this.onSectionChange(prev, sectionNow);
    }
    // 教学谱按课给出提示。
    if (this.tutorial) {
      const lessonIdx = tutorialLessonAt(this.chart, st);
      if (lessonIdx !== null && lessonIdx !== this.lessonIdx) {
        this.lessonIdx = lessonIdx;
        const lesson = TAILOR_LESSONS[lessonIdx];
        if (lesson) { this.showSectionTip(`${lesson.name} · ${lesson.tip}`, 2600); this.judge(lesson.name, '#a58bea'); }
      }
    }
    for (let i = this.notes.length - 1; i >= 0; i--) {
      if (!this.playing) break;
      const n = this.notes[i];
      if (n.state === 'fly') {
        if (this.judgeTime() - n.time > this.hitWindow) {
          // 双人协作「断针接力补针」：若搭档补针次数充足，自动替队友挽救漏拍，守护连击不断！
          if ((this.relayCharges || 0) > 0) {
            this.relayCharges--;
            this.relaySaves = (this.relaySaves || 0) + 1;
            this.syncRelayBadge();
            n.assisted = true;
            this.stitch(n, false, 0);
            this.judge('🧵搭档补针救场!', '#6fcf9f');
          } else {
            n.state = 'miss';
            this.goldRun = 0;
            this.stats.miss++;
            if (!this.handCount) this.syncSewProgress();
            if (this.feverActive) this.triggerFever(false, true);
            this.loseLife('漏拍');
            if (this.comboShield && this.combo >= 6) {
              this.comboShield = false;
              this.shieldCooldown = 8;
              this.setCombo(Math.floor(this.combo / 2));
              this.judge('🛡️金针护盾 · 连击折半保留!', '#ffd76a');
            } else {
              this.setCombo(0);
              this.judge('漏拍 · Miss', '#9a8290');
            }
            audio.sfx('miss');
            this.noteDuetMiss(n);
          }
        }
      } else if (n.state === 'miss') {
        n.fade = Math.max(0.01, n.fade - dt * 3);
      } else if (n.state === 'hold') {
        this.needles[n.lane].k = 1;
        if (st >= n.time + n.dur) this.endHold(n, true);
        else if (Math.random() < dt * 12) fx.burst(this.scene, this.stitchPoint(n.lane, 0.3), { n: 1, colors: [LANE_COL[n.lane], '#ffffff'], speed: 1, up: 2, life: 0.4, size: 0.5 });
      }
      this.renderNote(n, st);
      // 掉帧后刚由补针接手的长按，须留到下一帧走完原来的收针分支再回收。
      if (this.reprise && n.state === 'hold' && this.holding[n.lane] === n) continue;
      if (st > n.time + (n.dur || 0) + NOTE_EXIT_DELAY || (n.state === 'miss' && n.fade <= 0.02)) {
        n.el.remove();
        n.visual.root.visible = false;
        this.pool[n.lane].push(n.el);
        this.notes.splice(i, 1);
      }
    }
    if (!this.reprise && this.ci >= this.chart.length && !this.notes.length && this.time > 1.5) this.time = 1.5;
  }
}
