import { practiceInterval } from '../shared/piano-rules.js';

// 一个琴台同时只跑一个试听或回听。抬键定时器也属于本轮，不能误松下一轮的同名键。
export function createPianoPlayback({ active, press, release, autoBtn, replayBtn, beatBtn, dots, tick }) {
  const controls = {
    auto: { button: autoBtn, on: '⏹ 停止试听', off: '🎶 自动试听', interval: 420, duration: 320 },
    replay: { button: replayBtn, on: '⏹ 停止回听', off: '回听本次', interval: 300, duration: 260 },
  };
  let playing = null, clock = 0;
  function setPlaying(mode, on) {
    const control = controls[mode];
    control.button.textContent = on ? control.on : control.off;
    control.button.setAttribute('aria-pressed', String(on));
  }
  function releaseNote(part) {
    clearTimeout(part.lift);
    if (part.code) release(part.code, part.mode);
    part.code = null;
  }
  function stop() {
    if (!playing) return;
    clearInterval(playing.timer);
    releaseNote(playing);
    setPlaying(playing.mode, false);
    playing = null;
  }
  function play(mode, slow, next, finished) {
    stop();
    const part = { mode }, control = controls[mode];
    playing = part;
    setPlaying(mode, true);
    part.timer = setInterval(() => {
      if (playing !== part) return;
      if (!active()) { stop(); return; }
      releaseNote(part);
      const code = next();
      if (!code) { stop(); finished?.(); return; }
      part.code = code;
      press(code, mode);
      if (playing === part) part.lift = setTimeout(() => releaseNote(part), control.duration);
    }, practiceInterval(control.interval, slow));
  }
  function beat(on, slow) {
    clearInterval(clock);
    clock = 0;
    beatBtn.setAttribute('aria-pressed', String(on));
    beatBtn.textContent = on ? '节拍器：开' : '节拍器：关';
    dots.forEach(dot => dot.classList.remove('on'));
    if (!on) return;
    // 一拍前进一点，视觉与提示音共用同一拍。后台回来不追补错过的拍子。
    let index = 0;
    const strike = () => {
      if (!active()) { beat(false); return; }
      dots.forEach((dot, i) => dot.classList.toggle('on', i === index));
      tick(slow);
      index = (index + 1) % dots.length;
    };
    clock = setInterval(strike, slow ? 1000 : 600);
    strike();
  }
  return {
    play, stop, beat,
    get mode() { return playing?.mode; },
    get ticking() { return !!clock; },
    clear() { stop(); beat(false); }
  };
}
