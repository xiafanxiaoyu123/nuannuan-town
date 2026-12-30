// 背景曲、互动曲谱和短音效共用一个随系统手势恢复的音频上下文。
import { SOUND_CUES, TRACK_TEMPO } from '../shared/sound-cues.js';
import { decodeTrack, playSample } from './sample-player.js';
import { MODES, scorePlayer } from './score-player.js';

class AudioSys {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.6;
    this.sfxVol = 0.8;
    this.mode = null;
    this.timer = null;
    this.musicNodes = new Set();
    this.musicPaused = false;
  }
  // Touch pointerdown is not a user activation on every mobile WebView. Keep
  // retries on completed gestures so one refused first attempt cannot mute the
  // rest of the session. These listeners never change the player's volumes.
  installRecovery() {
    if (this.recoveryInstalled) return;
    this.recoveryInstalled = true;
    const gesture = (event) => { if (event.isTrusted) this.init(); };
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(type, gesture, { capture: true, passive: true });
    }
    const foreground = () => { if (!document.hidden && this.ctx) this.init(); };
    document.addEventListener('visibilitychange', foreground);
    window.addEventListener('pageshow', foreground);
    window.addEventListener('nn:app-suspend', () => this.setSuspended(true));
    window.addEventListener('nn:app-resume', () => this.setSuspended(false));
    window.addEventListener('nuannuan:app-resume', foreground);
  }
  setSuspended(suspended) {
    this.suspended = suspended;
    if (this.ctx) this.master.gain.setValueAtTime(suspended ? 0 : .9, this.ctx.currentTime);
  }
  init() {
    this.installRecovery();
    const wasPaused = this.musicPaused;
    if (this.ctx?.state === 'closed') {
      const mode = this.mode || this.pendingMode;
      this.stopMusic();
      this.pendingMode = mode;
      this.ctx = null;
    }
    if (this.ctx) {
      return this.resumeContext();
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve(false);
    let ctx;
    try { ctx = this.ctx = new AC(); }
    catch (error) { this.lastError = String(error?.message || error); return Promise.resolve(false); }
    this.master = ctx.createGain();
    this.master.gain.value = this.suspended ? 0 : .9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = this.musicVol * 0.5;
    this.music.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVol;
    this.sfxBus.connect(this.master);
    // 唱片机和乐队接管背景乐时仍受音乐滑块控制。
    this.performance = ctx.createGain();
    this.performance.gain.value = this.musicVol;
    this.performance.connect(this.master);
    if (this.pendingMode) {
      this.startMusic(this.pendingMode);
      if (wasPaused) this.pauseMusic();
    }
    // Also resume newly-created contexts: some Android WebViews start them
    // suspended even when the first call happens inside a pointer handler.
    return this.resumeContext();
  }
  resumeContext() {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return Promise.resolve(false);
    if (ctx.state === 'running') return Promise.resolve(true);
    // Do not cache a pending resume promise. Autoplay may leave it pending
    // until a later valid gesture, which must be able to invoke resume again.
    try {
      return Promise.resolve(ctx.resume()).then(() => {
        this.lastError = '';
        return ctx === this.ctx && ctx.state === 'running';
      }).catch(error => { this.lastError = String(error?.message || error); return false; });
    } catch (error) { this.lastError = String(error?.message || error); return Promise.resolve(false); }
  }
  get running() { return !!this.ctx && this.ctx.state === 'running'; }
  now() { return this.running ? this.ctx.currentTime : performance.now() / 1000; }
  // 供音游（星梦裁缝铺等）查询当前背景音乐拍点网格，实现严格音画对拍
  getBeatInfo() {
    if (!this.info || !this.running) return null;
    const now = this.ctx.currentTime;
    const stepDur = this.info.stepDur || 0.28;
    const beatDur = stepDur * 2;
    const elapsed = Math.max(0, (this.musicPaused ? this.musicPausedAt : now) - this.info.start);
    const stepFloat = elapsed / stepDur;
    const nextStepAt = this.info.start + Math.ceil(stepFloat) * stepDur;
    return { now, stepDur, beatDur, bpm: this.info.bpm, stepFloat, nextStepAt, untilNextStep: Math.max(0, nextStepAt - now) };
  }
  setVolumes(music, sfx) {
    const volume = (value, fallback) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(1, Number(value))) : fallback;
    this.musicVol = music = volume(music, this.musicVol);
    this.sfxVol = sfx = volume(sfx, this.sfxVol);
    if (this.ctx && this.ctx.state !== 'closed') {
      const at = this.ctx.currentTime;
      const set = (gain, value) => {
        gain.cancelScheduledValues(at);
        // Zero is an explicit mute, including while the audio clock is
        // suspended. Do not leave a fading automation tail to resume later.
        if (value === 0) gain.setValueAtTime(0, at);
        else gain.setTargetAtTime(value, at, 0.05);
      };
      set(this.music.gain, this.musicPaused ? 0 : music * 0.5);
      set(this.performance.gain, music);
      set(this.sfxBus.gain, sfx);
    }
  }

  tone(options) {
    if (!this.ctx || this.ctx.state === 'closed') return;
    const out = options.out || this.sfxBus;
    const instrument = options.sample ? null : options.instrument || 'piano';
    const src = playSample(this.ctx, { ...options, instrument, out });
    if (out === this.music) this.trackNode(src);
    return src;
  }

  sfx(name, p = 0) {
    this.lastSfxAt = performance.now();
    if (this.suspended) return;
    if (!this.running) this.init();
    if (!this.ctx || this.ctx.state === 'closed') return;
    const cue = Object.hasOwn(SOUND_CUES, name) ? SOUND_CUES[name] : SOUND_CUES.tap;
    const step = Number.isFinite(p) ? Math.max(-6, Math.min(12, p)) : 0;
    return this.tone({ ...cue, speed: cue.speed * 2 ** (step / 12) });
  }

  trackNode(node) {
    this.musicNodes.add(node);
    node.addEventListener('ended', () => this.musicNodes.delete(node), { once: true });
  }

  startMusic(mode) {
    if (!Object.hasOwn(MODES, mode) && !Object.hasOwn(TRACK_TEMPO, mode)) mode = 'town';
    if (!this.ctx) { this.pendingMode = mode; return null; }
    if (this.mode === mode) return this.info;
    this.stopMusic();
    this.mode = mode;
    const bpm = TRACK_TEMPO[mode] || MODES[mode].bpm;
    this.info = { start: this.ctx.currentTime + .12, stepDur: 30 / bpm, bpm, rate: 1 };
    if (Object.hasOwn(TRACK_TEMPO, mode)) this.loadTrack(mode, this.info);
    else {
      this.score = scorePlayer(mode, note => this.tone(note), this.music);
      this.schedule();
    }
    return this.info;
  }

  async loadTrack(mode, info) {
    try {
      const buffer = await decodeTrack(this.ctx, mode);
      // 解码时可能已经换场、切入演出或关闭了旧上下文。
      if (this.info !== info) return;
      this.recording = buffer;
      this.schedule();
    } catch (error) {
      if (this.info !== info) return;
      this.lastError = String(error?.message || error);
      this.stopMusic();
    }
  }

  schedule() {
    if (this.musicPaused || !this.info) return;
    const { start, stepDur, rate } = this.info;
    const ctx = this.ctx;
    if (this.recording) {
      const src = ctx.createBufferSource();
      src.buffer = this.recording;
      src.loop = true;
      src.playbackRate.value = rate;
      src.connect(this.music);
      this.trackNode(src);
      const offset = Math.max(0, ctx.currentTime - start) * rate;
      src.start(Math.max(start, ctx.currentTime), offset % src.buffer.duration);
      return;
    }
    if (!this.score) return;
    let step = Math.max(0, Math.ceil((ctx.currentTime - start) / stepDur));
    const tick = () => {
      if (!this.running || this.musicPaused) return;
      // 浏览器长帧只追到当前拍，不能把错过的鼓点挤到同一帧。
      step = Math.max(step, Math.floor((ctx.currentTime - start) / stepDur));
      while (start + step * stepDur < ctx.currentTime + .25) {
        this.score(step, start + step * stepDur, stepDur);
        step++;
      }
    };
    tick();
    this.timer = setInterval(tick, 60);
  }

  pauseMusic() {
    if (this.musicPaused) return;
    this.musicPaused = true;
    this.musicPausedAt = this.ctx?.currentTime || 0;
    this.stopMusicNodes();
    if (this.ctx) this.music.gain.setTargetAtTime(0, this.musicPausedAt, .01);
  }

  resumeMusic() {
    this.resumeContext();
    if (!this.musicPaused) return;
    this.musicPaused = false;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.info) this.info.start += now - this.musicPausedAt;
    this.music.gain.setTargetAtTime(this.musicVol * .5, now, .01);
    this.schedule();
  }

  setMusicRate(rate) {
    const info = this.info;
    if (!info || !Number.isFinite(rate) || rate <= 0 || rate === info.rate) return;
    const at = this.musicPaused ? this.musicPausedAt : this.ctx.currentTime;
    const ratio = rate / info.rate;
    info.start = at - (at - info.start) / ratio;
    info.stepDur /= ratio;
    info.bpm *= ratio;
    info.rate = rate;
    this.stopMusicNodes();
    this.schedule();
  }

  stopMusicNodes() {
    clearInterval(this.timer);
    this.timer = null;
    for (const node of this.musicNodes) node.stop();
    this.musicNodes.clear();
  }

  stopMusic() {
    this.stopMusicNodes();
    this.mode = this.pendingMode = null;
    this.info = this.score = this.recording = null;
    this.musicPaused = false;
    if (this.ctx) this.music.gain.setTargetAtTime(this.musicVol * .5, this.ctx.currentTime, .01);
  }
}

export const audio = new AudioSys();
