// 三拍自选演出使用试衣间已有的时钟、灯光与人物。暂停、转屏和后台不会推进拍点。
import { scoreStyleContest, styleContestOutfit, recordContestResult } from '../shared/style-contest.js';
import { CONTEST_BEAT, contestPerformance } from '../shared/style-contest-plan.js';

const steps = Object.values(scoreStyleContest.runwaySkills);
const names = ['亮相', '旋身', '定格'];
const { durationMs: beatMs, hitWindowMs } = CONTEST_BEAT;
const targetMs = beatMs / 2;

export function contestRunway(w, { S, h, THREE, fx, audio }, refresh) {
  let elapsed = 0, at = 0, running = false, beats = [], result = null;
  let cursor, prompt, tempo, pulse;
  const settle = () => {
    running = false;
    w.char.targetMove = 0;
    w.holder.position.z = 0;
    w.faceStage(.18);
    w.char.setPose('idle');
    w.poseT = 0;
  };
  const stop = () => {
    if (running) settle();
    result = null;
    beats = [];
  };
  const start = () => {
    if (running) return;
    w.faceStage(.08);
    elapsed = at = 0; result = null; running = true; beats = [];
    w.holder.position.z = -.65;
    w.char.setPose('idle');
    w.char.targetMove = .56; w.poseT = 1;
    audio.sfx('equip');
  };
  const finish = () => {
    settle();
    result = contestPerformance(S, w.preview, beats);
    const final = scoreStyleContest(S, w.preview);
    recordContestResult(final.themeId, final.pts, S, { ...result, outfit: styleContestOutfit(S, w.preview) });
    w.char.setPose(result.hits ? 'cheer' : 'photo_salute'); w.poseT = 1.6;
    audio.sfx(result.hits ? 'fanfare' : 'tab');
    refresh('walk');
  };
  const resolve = ms => {
    const hit = Number.isFinite(ms) && Math.abs(ms) <= hitWindowMs;
    const perfect = hit && Math.abs(ms) <= steps[at].perfectWindowMs;
    beats[at] = hit ? ms : null;
    w.char.targetMove = 0;
    if (at === 1) w.twirl();
    else { w.char.setPose(at ? 'photo_curtsy' : 'photo_salute'); w.poseT = at ? 1.25 : .74; }
    if (hit) fx.sparkle(w.scene, new THREE.Vector3(0, 1.95, .76), perfect ? 18 : 8, ['#ffd76a', '#ff9fbd', '#ffffff']);
    audio.sfx(perfect ? 'equip' : 'tab');
    const word = perfect ? '正中' : hit ? '踩中' : ms == null ? '错过' : ms < 0 ? '早了' : '晚了';
    prompt.textContent = `${names[at]} · ${word}`;
    pulse.children[at].textContent = word;
    pulse.children[at].className = perfect ? 'perfect' : hit ? 'good' : '';
  };
  const tap = () => {
    if (running && beats.length === at) resolve(Math.round(elapsed - targetMs));
  };
  const tick = dt => {
    if (!running || document.hidden) return;
    elapsed += Math.min(.08, dt) * 1000;
    if (at === 0) {
      const progress = Math.min(1, elapsed / targetMs);
      w.holder.position.z = -.65 * (1 - progress);
      if (progress >= 1) w.char.targetMove = 0;
    }
    if (elapsed >= beatMs) {
      if (beats.length === at) resolve(null);
      if (++at === steps.length) { finish(); return; }
      elapsed -= beatMs;
      prompt.textContent = `第 ${at + 1} 拍 · ${names[at]}`;
      tempo.style.setProperty('--window', 200 * steps[at].perfectWindowMs / beatMs + '%');
      audio.sfx('tab');
    }
    cursor.style.left = Math.min(100, 100 * elapsed / beatMs) + '%';
  };
  const live = activate => {
    cursor = h('i', { class: 'contest-cursor' });
    const style = { '--hit': 200 * hitWindowMs / beatMs + '%', '--window': 200 * steps[at].perfectWindowMs / beatMs + '%' };
    tempo = h('div', { class: 'contest-tempo', 'aria-hidden': 'true', style },
      h('span', { class: 'contest-hit' }), h('span', { class: 'contest-perfect' }), cursor);
    prompt = h('b', { 'aria-live': 'polite' }, `第 ${at + 1} 拍 · ${names[at]}`);
    pulse = h('div', { class: 'contest-pulses' }, names.map(name => h('span', {}, name)));
    return h('div', { class: 'contest-live' }, pulse, tempo,
      h('button', {
        type: 'button', class: 'contest-strike', 'data-contest-strike': '', onclick: activate(tap),
        onkeydown: activate(e => {
          if (![' ', 'Enter'].includes(e.key)) return;
          e.preventDefault();
          if (!e.repeat) tap();
        }),
      }, prompt, h('small', {}, '指针进绿色时按下 · 金色正中')),
    );
  };
  return { start, stop, tick, live, get running() { return running; }, get result() { return result; } };
}
