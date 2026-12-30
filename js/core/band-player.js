// 乐谱计时不依赖 3D 渲染循环。弹窗可停渲染，切后台与旋转屏幕时仍须立即停声。
import { audio } from './audio.js';
import { app } from './app.js';
import { BAND_VOICES, BEATS, stepNotes } from '../shared/band-music.js';

export function createBandPlayer() {
  audio.init();
  const resumeBgm = !audio.musicPaused;
  if (resumeBgm) audio.pauseMusic();
  let mix, loop, held = false, disposed = false;
  const silence = () => { mix?.close(); mix = null; };
  function playSound(notes, delay, only) {
    if (disposed || held || app.suspended || !audio.running || !audio.musicVol) return;
    if (!mix || mix.ctx !== audio.ctx) {
      silence();
      mix = createMix(audio.ctx);
    }
    mix.play(notes, delay, only);
  }
  function cue(score, row, step) {
    if (held || disposed || app.suspended) return;
    audio.init();
    playSound(stepNotes(score, step), 0, row);
  }
  function play(read, { count = Infinity, progress, finish } = {}) {
    if (disposed || held || app.suspended) return false;
    stop();
    audio.init();
    const beat = 30 / read().tempo;
    loop = sequence({ read, beat, count, progress, playSound, end: () => {
      loop = null;
      finish?.();
    } });
    loop.start();
    return true;
  }
  function stop() {
    loop?.stop();
    loop = null;
    silence();
  }
  function suspend() {
    if (held) return;
    held = true;
    loop?.pause();
    silence();
  }
  function resume() {
    if (!held) return;
    held = false;
    if (resumeBgm) audio.pauseMusic();
    loop?.start();
  }
  window.addEventListener('nn:app-suspend', suspend);
  window.addEventListener('nn:app-resume', resume);
  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    window.removeEventListener('nn:app-suspend', suspend);
    window.removeEventListener('nn:app-resume', resume);
    if (!resumeBgm) return;
    if (app.suspended) app.backgroundMusic = true;
    else audio.resumeMusic();
  }
  return { cue, play, stop, dispose, get playing() { return !!loop; } };
}

function sequence({ read, beat, count, progress, playSound, end }) {
  let since, next, timer, animation, resumeAt = 0, active = false;
  const elapsed = () => performance.now() / 1000 - since;
  function start() {
    if (active) return;
    active = true;
    since = performance.now() / 1000 + .04 - resumeAt;
    next = Math.ceil(resumeAt / beat);
    pump();
    timer = window.setInterval(pump, 30);
    animation = requestAnimationFrame(frame);
  }
  // 每次只提前安排很短一段。卡帧时跳过已经错过的音，避免连续补奏。
  function pump() {
    if (!active || app.suspended) return;
    const t = elapsed();
    next = Math.max(next, Math.floor((t - .02) / beat));
    while (next < count && next * beat <= t + .12) {
      const delay = next * beat - t;
      if (delay > -.07) playSound(stepNotes(read(), next % BEATS), Math.max(0,delay));
      next++;
    }
  }
  function frame() {
    if (!active) return;
    const time = Math.max(0, elapsed()), step = time / beat, index = Math.floor(step);
    if (index >= count) { stop(); end(); return; }
    progress?.({ time, tick:index, beat:index % BEATS, phase:step - index });
    if (active) animation = requestAnimationFrame(frame);
  }
  function stop() {
    active = false;
    window.clearInterval(timer);
    cancelAnimationFrame(animation);
  }
  function pause() {
    if (active) resumeAt = Math.max(0, elapsed());
    stop();
  }
  return { start, stop, pause };
}

// 复用主混音器的限幅及音量，四种乐器略向左右分离。混响与延迟也随本次演奏一起退出。
function createMix(ctx) {
  const gain = ctx.createGain();
  gain.gain.value = .68;
  gain.connect(audio.performance);
  const echo = ctx.createDelay(1), wet = ctx.createGain();
  echo.delayTime.value = .225;
  wet.gain.value = .13;
  echo.connect(wet).connect(gain);
  const tracks = [-.1, .32, 0, -.26].map((pan, index) => {
    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (out.pan) out.pan.value = pan;
    out.connect(gain);
    if (index < 2) out.connect(echo);
    return out;
  });
  function play(notes, delay, only) {
    const t = ctx.currentTime + delay;
    notes.forEach((f, i) => {
      if (!f || (only != null && i !== only)) return;
      const out = tracks[i], vol = BAND_VOICES[i].gain;
      voices[i]({ f, t, out, vol });
    });
  }
  function close() {
    if (ctx.state === 'closed') return;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, .006);
    window.setTimeout(() => gain.disconnect(), 55);
  }
  return { play, close, ctx };
}

const drumSamples = [null, 'drum', 'block', 'silk'];
const voices = [
  opts => audio.tone({ ...opts, instrument: 'box', dur: .58 }),
  opts => audio.tone({ ...opts, instrument: 'harp', dur: .47 }),
  opts => audio.tone({ ...opts, instrument: 'bass', f: opts.f / 2, dur: .54 }),
  ({ f, t, out, vol }) => audio.tone({ sample: drumSamples[f], t, out, vol, dur: .19 }),
];
