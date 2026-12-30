import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { npcIco } from '../core/icons.js';
import { app } from '../core/app.js';
import { S } from '../core/state.js';
import { residentLife } from './residents.js';

const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };

function cueText(state, message) {
  if (state.cue === 'open') return state.patient ? '这句会等你，准备好再接。' : '轮到你了，轻敲一下，把这一句接住。';
  if (message) return message;
  if (state.cue === 'late') return '下一圈还是这句，也可以打开「等我回应」。';
  if (state.cue === 'early') return '先听七弦这一句，看到「现在回应」再点。';
  if (state.phase === 'ending') return '挑一句你想留下的话。';
  if (state.phase === 'ready') return state.replay ? '今天的诗签已收好，这一遍不改写收藏。' : '你们一起留下的这一页，可以收进诗签册了。';
  return '不用赶拍，听完这一小段就好。';
}
const cueLabels = { early: '听七弦唱…', open: '现在回应', late: '等下一圈' };

// Rendering owns no completion counters: the source-bound resident session keeps
// visible time, the three responses, and the chosen ending together.
export function mountResidentPerformance(host, { token, isCurrent, onFinish, onInvalid }) {
  let disposed = false, paused = false, focused = document.hasFocus(), pending = false;
  let attempted = false, message = '', messageUntil = 0, lastRound = -1, lastBeat = -1;
  let callTimer = 0, answerUntil = 0;
  const current = () => !disposed && isCurrent();
  const visible = () => current() && !paused && focused && !document.hidden && !app.suspended && !app.orientationBlocked && innerWidth >= innerHeight;
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const loveLv = Math.max(1, (Math.trunc(Number(S.npc?.qi?.t) || 0)) + 1);
  const root = h('section', { class: 'res-performance bento-row-card', 'data-res-performance': '', 'aria-label': '七弦的月下小演出' });
  const portrait = h('img', { src: npcIco('qi'), alt: '七弦' });
  const title = h('strong'), line = h('p', { class: 'res-performance-line' });
  const rewardBadge = h('span', { class: 'res-performance-reward' });
  const phrase = h('div', { class: 'res-performance-phrase' },
    h('div', { class: 'res-performance-meta' },
      h('span', { class: 'res-performance-speaker' }, `七弦 · ♥ Lv.${loveLv}`),
      rewardBadge,
      title),
    line);
  const notes = h('span', { class: 'res-performance-notes', 'aria-hidden': 'true' }, '♪  ♫  ♪');
  const track = h('div', { class: 'res-performance-track res-listen', 'aria-hidden': 'true' }, h('span', { class: 'res-performance-window' }));
  const marker = h('i', { class: 'res-performance-marker' }); track.append(marker);
  const progress = h('p', { class: 'res-performance-progress' });
  const status = h('p', { class: 'res-performance-status', role: 'status', 'aria-live': 'polite' });
  const echo = h('button', { type: 'button', class: 'btn res-performance-echo', 'data-performance-echo': '', onclick: () => respond({ type: 'echo' }) }, '轻敲回应');
  const pace = h('button', { type: 'button', class: 'btn alt sm', 'data-performance-pace': '', 'aria-pressed': 'false',
    onclick: () => respond({ type: 'pace', patient: !residentLife.performanceState(token)?.patient }) });
  const endingArea = h('div', { class: 'res-performance-endings', 'data-performance-endings': '' });
  const saveButton = h('button', { type: 'button', class: 'btn gold', 'data-performance-finish': '', onclick: complete }, '收好这张诗签');
  const pauseButton = h('button', { type: 'button', class: 'btn alt sm', 'data-performance-pause': '', 'aria-pressed': 'false', onclick: () => {
    if (!current() || pending) return;
    paused = !paused; audio.sfx('click'); clearTimeout(callTimer); render(residentLife.tickPerformance(token, { active: visible() }));
  } }, '暂停一会儿');
  const hint = h('p', { class: 'res-note res-performance-help' });
  root.append(h('div', { class: 'res-performance-scene bento-stat-bar' }, h('div', { class: 'res-performance-portrait' }, portrait, notes), phrase),
    progress, track, echo, endingArea, status, h('div', { class: 'row res-performance-actions' }, saveButton, pace, pauseButton), hint);
  host.append(root);
  let endingsIdentity = '', lastPhase = '';
  function chime(notesToPlay, answer = false) {
    if (!visible() || !audio.running) return;
    const at = audio.ctx.currentTime;
    notesToPlay.slice(0, 3).forEach((midi, i) => audio.tone({ f: 440 * 2 ** ((midi - 69) / 12), t: at + i * .13, dur: .23, vol: answer ? .055 : .035, instrument: 'harp' }));
  }
  function respond(action) {
    if (!visible() || pending) return;
    const before = residentLife.performanceState(token);
    const result = residentLife.respondPerformance(token, action);
    if (!result) return;
    message = result.message || ''; messageUntil = performance.now() + 1500;
    if (action.type === 'echo' && result.accepted) {
      chime(before?.callNotes || [72, 76], true);
      answerUntil = performance.now() + 500;
      root.dataset.answer = String(result.state?.round || 0);
      if (!motion?.matches) portrait.animate?.([{ transform: 'translateY(0) rotate(0)' }, { transform: 'translateY(-5px) rotate(-5deg)' }, { transform: 'translateY(0) rotate(0)' }], { duration: 420 });
    }
    render(result.state || residentLife.performanceState(token));
    if (action.type === 'pace' && result.accepted) echo.focus({ preventScroll: true });
  }
  function complete() {
    if (!visible() || pending) return;
    pending = true; attempted = true; audio.sfx('click'); render(residentLife.performanceState(token));
    const result = onFinish();
    if (!current()) return;
    pending = false;
    if (!result?.ok) { message = result?.message || '诗签暂时没有收好，可以再试一次。'; messageUntil = Infinity; }
    render(residentLife.performanceState(token));
  }
  function render(state) {
    if (!current()) return;
    if (!state) { onInvalid(); return; }
    if (audio.mode === 'resident_qi') {
      if (visible() && audio.musicPaused) audio.resumeMusic();
      else if (!visible() && !audio.musicPaused) audio.pauseMusic();
    }
    const hadFocus = !lastPhase || root.contains(document.activeElement);
    const active = visible() && !pending;
    root.dataset.phase = state.phase; root.dataset.mode = state.mode;
    root.dataset.round = String(state.round); root.dataset.paused = String(!visible());
    root.dataset.accepting = String(active && state.cue === 'open');
    text(rewardBadge, state.replay ? '今日回礼已领 · 重听' : '诗签回礼 +50 噗灵');
    text(echo, active ? cueLabels[state.cue] || '轻敲回应' : '已暂停');
    text(pace, state.patient ? '等我回应 · 已开' : '等我回应 · 关');
    pace.setAttribute('aria-pressed', String(state.patient));
    text(title, state.title || '把今天唱进夜色里');
    text(line, state.phase === 'ending' ? '前三句已经接上了，最后一句交给你。' : state.phase === 'ready' ? state.lines[3] : state.lines[Math.min(2, state.mode === 'listen' ? Math.floor(state.activeMs / 2000) : state.round)] || '晚风正轻轻经过。');
    text(progress, state.mode === 'listen' ? `静静听曲 · ${Math.min(6, Math.floor(state.activeMs / 1000))} / 6 秒` : `共同完成 · ${state.round} / 3 句`);
    const beat = Math.max(0, Math.min(1, state.cycleProgress || 0));
    const step = state.cue === 'open' ? (state.acceptLow + state.acceptHigh) / 2 : state.cue === 'late' ? .94 : .15;
    marker.style.left = `${(motion?.matches ? step : beat) * 100}%`;
    track.style.setProperty('--accept-low', `${state.acceptLow * 100}%`);
    track.style.setProperty('--accept-size', `${(state.acceptHigh - state.acceptLow) * 100}%`);
    const endKey = state.endings.map(e => e.id).join(':');
    if (endingsIdentity !== endKey) {
      endingsIdentity = endKey;
      endingArea.replaceChildren(...state.endings.map(ending => h('button', { type: 'button', class: 'btn alt bento-tile', 'data-performance-ending': ending.id, onclick: () => { audio.sfx('click'); respond({ type: 'ending', id: ending.id }); } }, ending.text)));
    }
    track.hidden = echo.hidden = pace.hidden = state.phase !== 'echo';
    endingArea.hidden = state.phase !== 'ending'; saveButton.hidden = state.phase !== 'ready';
    echo.disabled = pace.disabled = !active;
    endingArea.querySelectorAll('button').forEach(b => { b.disabled = !visible() || pending; });
    saveButton.disabled = !visible() || pending;
    if (state.phase !== lastPhase) {
      lastPhase = state.phase;
      if (hadFocus && visible()) {
        if (state.phase === 'listen') pauseButton.focus({ preventScroll: true });
        else if (state.phase === 'echo') echo.focus({ preventScroll: true });
        else if (state.phase === 'ending') endingArea.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
        else if (state.phase === 'ready' && state.mode !== 'listen') saveButton.focus({ preventScroll: true });
      }
    }
    text(saveButton, pending ? '正在收好…' : attempted && message ? '再试一次 · 收好诗签' : state.replay ? '结束这段夜曲' : '收好这张诗签');
    text(pauseButton, paused ? '继续这段夜曲' : '暂停一会儿');
    pauseButton.setAttribute('aria-pressed', String(paused));
    text(status, visible() ? cueText(state, performance.now() < messageUntil ? message : '') : '夜曲暂停了，回来后接着听。');
    const help = state.mode === 'echo' ? '可用空格或 Enter 接句。打开「等我回应」后，每句会停下来等你。' : '离开窗口、切到后台或转为竖屏时暂停。听完整段，收好今天的见闻。';
    text(hint, state.replay ? '重听不重复发奖，也不会覆盖今天收藏的结尾。' : state.phase === 'ending' ? '左右方向键也能换句，按 Enter 选定。' : state.phase === 'ready' ? '收好后，可在七弦的诗签册里重读。' : help);
    notes.style.opacity = active && !motion?.matches && state.phase === 'echo' ? String(.35 + .65 * Math.sin(beat * Math.PI)) : '.35';
    if (visible() && state.phase === 'echo') {
      if (state.round !== lastRound || beat < lastBeat - .5) {
        clearTimeout(callTimer);
        const round = state.round, callNotes = state.callNotes || [72, 76];
        callTimer = setTimeout(() => {
          const live = current() && residentLife.performanceState(token);
          if (live?.phase === 'echo' && live.round === round) chime(callNotes);
        }, Math.max(0, answerUntil - performance.now()));
      }
      lastRound = state.round; lastBeat = beat;
    }
    if (state.phase === 'ready' && state.mode === 'listen' && !attempted && visible()) complete();
  }
  const stop = () => { clearTimeout(callTimer); residentLife.tickPerformance(token, { active: false }); render(residentLife.performanceState(token)); };
  const blur = () => { focused = false; stop(); };
  const focus = () => { focused = document.hasFocus(); stop(); };
  // The landscape gate emits a synthetic blur on portrait entry. Returning to
  // landscape need not emit window focus, so re-read the actual browser focus.
  const resize = () => { focused = document.hasFocus(); stop(); };
  const visibility = () => { if (!document.hidden) focused = document.hasFocus(); stop(); };
  const repeat = e => {
    if (e.repeat && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const row = e.target?.closest?.('.res-performance-endings, .res-performance-actions');
      if (!row) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')].filter(b => !b.hidden);
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
    }
  };
  window.addEventListener('blur', blur); window.addEventListener('focus', focus);
  window.addEventListener('resize', resize); document.addEventListener('visibilitychange', visibility);
  root.addEventListener('keydown', repeat);
  const interval = setInterval(() => {
    if (disposed) return;
    // Some WebViews restore landscape on orientationchange/pageshow without a
    // resize or window-focus event. Actual focus plus the app gates stays valid.
    focused = document.hasFocus();
    const state = residentLife.tickPerformance(token, { active: visible() });
    if (current()) render(state);
  }, 50);
  render(residentLife.tickPerformance(token, { active: visible() }));
  return { dispose() {
    if (disposed) return; disposed = true; clearInterval(interval); clearTimeout(callTimer);
    window.removeEventListener('blur', blur); window.removeEventListener('focus', focus); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', visibility);
    root.removeEventListener('keydown', repeat); root.querySelectorAll('button').forEach(b => { b.disabled = true; });
  } };
}
