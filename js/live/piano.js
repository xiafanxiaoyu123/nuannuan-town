import { instrumentSource } from '../core/sample-player.js';
import { audio } from '../core/audio.js';
import { app } from '../core/app.js';
import { S, bus, save } from '../core/state.js';
import { h, squashPulse } from '../core/util.js';
import { fx } from '../core/fx.js';
import { createPianoPlayback } from './piano-playback.js';
import { PIANO_ROWS, pianoNote } from './piano-data.js';
import { getLifeDiscoveries, MUSICBOX_ECHO_KEYS } from '../shared/life-discoveries.js';
import { completePianoPerformance } from '../core/life-discoveries-actions.js';
import { createMelodyAttempt } from '../shared/life-session.js';
import { TIMBRES, SONGS, PRACTICE_MODES, practiceSlice, velocityForRow, takeText, duetTurn, errorHint, sheetText } from '../shared/piano-rules.js';

export class PianoVoices {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = output;
    this.voices = new Map();
    this.disposed = false;
    this.timbre = 'piano';
  }
  start(note, velocity = 1) {
    if (this.disposed || !note) return false;
    const level = Math.max(0.6, Math.min(1.4, Number(velocity) || 1));
    this.voices.get(note.code)?.stop();
    if (this.voices.size >= 16) this.voices.values().next().value.stop();
    const ctx = this.ctx, now = ctx.currentTime, envelope = ctx.createGain();
    const preset = TIMBRES.find(t => t.id === this.timbre) || TIMBRES[0];
    const source = instrumentSource(ctx, preset.instrument, note.hz);
    const volume = .24 * level;
    envelope.gain.setValueAtTime(volume, now);
    source.connect(envelope).connect(this.output);
    let released = false;
    const cleanup = () => {
      source.disconnect();
      envelope.disconnect();
      if (this.voices.get(note.code) === voice) this.voices.delete(note.code);
    };
    const voice = {
      note,
      release: () => {
        if (released) return;
        released = true;
        const t = ctx.currentTime;
        envelope.gain.setValueAtTime(volume, t);
        envelope.gain.exponentialRampToValueAtTime(.0001, t + .19 * level);
        source.stop(t + .2 * level);
      },
      stop: () => { source.stop(); cleanup(); },
    };
    source.onended = cleanup;
    this.voices.set(note.code, voice);
    source.start(now);
    return true;
  }
  release(code) { this.voices.get(code)?.release(); }
  clear() { for (const voice of [...this.voices.values()]) voice.stop(); }
  dispose() { this.clear(); this.disposed = true; }
}

// 触屏没有键盘，曲谱和提示改认发亮的琴键与唱名数字。
const touchPiano = () => !!globalThis.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches;

export function openPiano(game, rec, isPresent = () => true) {
  if (game.pianoSession || app.view !== game.town || !['house', 'build'].includes(game.town.zone) || game.busy || game.town.decor.active || game.town.photoOn || !isPresent()) return null;
  const ui = game.ui, town = game.town, wasPaused = audio.musicPaused, musicMode = audio.mode, sourceState = S;
  const zone = town.zone;
  audio.init(); audio.pauseMusic(); town.keys.clear(); town.stick.x = town.stick.y = 0; town.moveTo = null;
  const voices = audio.ctx ? new PianoVoices(audio.ctx, audio.sfxBus) : null;
  const abort = new AbortController(), buttons = new Map(), held = new Map(), pointers = new Map(), offs = [];
  let dialog, closed = false, latch = false, space = false, poseTimer;
  const echoKnown = getLifeDiscoveries(sourceState).musicboxHeard;
  const songs = echoKnown ? [...SONGS, { id: 'musicbox_echo', name: '🐚 海岸回声', keys: [...MUSICBOX_ECHO_KEYS] }] : SONGS;
  const savedPiano = S.live?.piano && typeof S.live.piano === 'object' ? S.live.piano : null;
  const lastSong = songs.find(song => song.id === savedPiano?.lastSong);
  let currentSong = lastSong || songs[0], stepIdx = 0, timbreIdx = 0;
  let attempt = createMelodyAttempt(currentSong.keys);
  const songDone = () => {
    const cur = S.live?.piano?.done;
    return cur && typeof cur === 'object' ? { ...cur } : {};
  };
  const take = [];
  let slow = false, bigKeys = false, practiceMode = 'full', duet = false;
  const persistPiano = (patch = {}) => {
    if (S !== sourceState) return false;
    const prev = S.live.piano && typeof S.live.piano === 'object' ? S.live.piano : {};
    S.live.piano = { ...prev, ...patch, lastTake: take.length ? take.slice(0, 120) : prev.lastTake, lastSong: currentSong?.id || prev.lastSong || '', day: S.gday };
    save(); return true;
  };
  const beatDots = [0, 1, 2, 3].map(() => h('i', { class: 'piano-beat' }));
  const replayTake = () => {
    if (playback.mode === 'replay') { playback.stop(); status.textContent = '回听停下了，可以继续弹。'; return; }
    if (!take.length) { status.textContent = '先亲手弹一小段，就能回听本次演奏。'; return; }
    let at = 0;
    status.textContent = `回听本次演奏：${takeText(take.slice(0, 40))}`;
    playback.play('replay', slow, () => take[at++]?.code, () => { status.textContent = '回听完了，跟弹仍从刚才那一音继续。'; });
  };
  const copySheet = async () => {
    const text = sheetText(currentSong);
    try { await navigator.clipboard.writeText(text); status.textContent = '谱面文本已复制：' + text; }
    catch { status.textContent = '谱面文本：' + text; }
  };

  const titleBadge = h('span', { class: 'piano-badge' }, `已奏响 ${Object.keys(songDone()).length}/${songs.length} 曲`);
  const body = h('div', {
    class: 'piano-player',
    onkeydown: (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const keyRow = e.target?.closest?.('.piano-keys');
        if (!keyRow || !body.contains(keyRow)) return;
        const allKeyRows = [...body.querySelectorAll('.piano-keys')].filter(r => r.offsetParent !== null);
        const rIdx = allKeyRows.indexOf(keyRow);
        if (rIdx < 0 || allKeyRows.length < 2) return;
        const cIdx = Math.max(0, [...keyRow.querySelectorAll('button.piano-key:not(:disabled)')].indexOf(e.target?.closest?.('button.piano-key')));
        const nextRow = allKeyRows[(rIdx + (e.key === 'ArrowDown' ? 1 : -1) + allKeyRows.length) % allKeyRows.length];
        const nextBtns = [...nextRow.querySelectorAll('button.piano-key:not(:disabled)')];
        if (!nextBtns.length) return;
        e.preventDefault();
        nextBtns[Math.min(cIdx, nextBtns.length - 1)]?.focus({ preventScroll: true }); audio.sfx('tab');
        return;
      }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const row = e.target?.closest?.('.piano-song-tabs, .piano-sheet-tools, .piano-tools, .piano-keys, .piano-actions');
      if (!row || !body.contains(row)) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
    },
  }, h('div', { class: 'piano-title bento-stat-bar' }, h('div', {}, h('h2', {}, '小屋钢琴'), h('p', {}, '三排七音 · 支持跟弹曲谱、自动试听与音色切换'))));
  const status = h('p', { class: 'piano-status bento-row-card', 'aria-live': 'polite' }, voices ? '跟着曲谱高亮的琴键弹奏，或自由发挥吧' : '当前设备无法发声，可以跟着琴键高亮练习。');
  const active = () => {
    if (closed || S !== sourceState || app.suspended || app.orientationBlocked || document.hidden) return false;
    if (app.view !== town || town.zone !== zone || !isPresent() || body.style.display === 'none') return false;
    if (!dialog || dialog.veil._closed || dialog.box.querySelector('.tutorial-guide')) return false;
    return [...ui.root.querySelectorAll(':scope > .veil:not(.out)')].at(-1) === dialog.veil;
  };
  const pedal = () => latch || space;

  // 曲谱架与跟弹高亮
  const sheetNotesEl = h('div', { class: 'piano-sheet-notes bento-row-card' });
  const songTabsEl = h('div', { class: 'piano-song-tabs' });
  const activeKeys = () => practiceSlice(currentSong?.keys || [], practiceMode);
  function fitPracticeKeys() {
    const needed = new Set(activeKeys().map(key => 'Key' + key));
    let count = 0;
    for (const row of rows.children) {
      row.hidden = bigKeys && ![...row.querySelectorAll('[data-piano-key]')].some(btn => needed.has(btn.dataset.pianoKey));
      if (!row.hidden) count++;
    }
    rows.dataset.ranges = count;
  }
  const syncSheetGuide = () => {
    for (const btn of buttons.values()) {
      btn.classList.remove('guide-next');
      btn.removeAttribute('aria-current');
    }
    if (!currentSong) { sheetNotesEl.replaceChildren(); return; }
    const keys = activeKeys();
    const targetKey = keys[stepIdx];
    if (targetKey) {
      const next = buttons.get('Key' + targetKey);
      next?.classList.add('guide-next');
      next?.setAttribute('aria-current', 'step');
    }
    titleBadge.textContent = `已奏响 ${Object.keys(songDone()).length}/${songs.length} 曲 · 进度 ${stepIdx}/${keys.length}`;
    sheetNotesEl.replaceChildren(...keys.map((k, i) => {
      const n = pianoNote('Key' + k);
      return h('span', { class: 'sheet-note' + (i < stepIdx ? ' done' : i === stepIdx ? ' cur' : '') },
        h('b', {}, k), h('small', {}, n ? String(n.degree) : ''));
    }));
    const curNoteEl = sheetNotesEl.querySelector('.sheet-note.cur');
    if (curNoteEl && sheetNotesEl.scrollWidth > sheetNotesEl.clientWidth) {
      sheetNotesEl.scrollLeft = Math.max(0, curNoteEl.offsetLeft - (sheetNotesEl.clientWidth - curNoteEl.offsetWidth) * 0.5);
    }
  };
  const selectSong = (song) => {
    playback.stop();
    currentSong = song;
    stepIdx = 0;
    const keys = activeKeys();
    attempt = createMelodyAttempt(keys);
    for (const b of songTabsEl.querySelectorAll('button')) {
      const on = b.dataset.song === song.id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    fitPracticeKeys();
    syncSheetGuide();
    status.textContent = `已切换曲谱《${song.name}》，按${touchPiano() ? '发亮的琴键' : `高亮键 ${keys[0]} `}开始跟弹`;
  };
  for (const song of songs) {
    songTabsEl.append(h('button', { type: 'button', class: 'btn alt sm bento-tile' + (song.id === currentSong.id ? ' on' : ''), 'aria-pressed': String(song.id === currentSong.id), 'data-song': song.id, onclick: () => { if (!active()) return; audio.sfx('tab'); selectSong(song); } }, song.name));
  }
  const autoBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-auto': '', 'aria-pressed': 'false', onclick: () => {
    if (!active()) return;
    audio.sfx('click');
    if (playback.mode === 'auto') { playback.stop(); status.textContent = '已停止自动试听，可继续自由弹奏。'; return; }
    stepIdx = 0;
    const keys = activeKeys();
    attempt = createMelodyAttempt(keys);
    syncSheetGuide();
    status.textContent = `正在自动演奏《${currentSong.name}》…`;
    playback.play('auto', slow, () => keys[stepIdx] && 'Key' + keys[stepIdx]);
  } }, '🎶 自动试听');

  const timbreBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => {
    if (!active()) return; audio.sfx('click');
    timbreIdx = (timbreIdx + 1) % TIMBRES.length;
    const t = TIMBRES[timbreIdx];
    if (voices) voices.timbre = t.id;
    timbreBtn.textContent = t.label;
    status.textContent = `已切换音色：${t.label}`;
  } }, TIMBRES[0].label);

  const slowBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-slow': '', 'aria-pressed': 'false', onclick: () => {
    if (!active()) return; audio.sfx('click');
    slow = !slow; slowBtn.setAttribute('aria-pressed', String(slow)); slowBtn.textContent = slow ? '慢速：开' : '慢速：关';
    playback.stop();
    if (playback.ticking) playback.beat(true, slow);
    status.textContent = slow ? '慢速模式：自动试听与节拍都会放慢，手动跟弹的判定不变。' : '回到正常速度。';
  } }, '慢速：关');
  const beatBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-metronome': '', 'aria-pressed': 'false', onclick: () => {
    if (!active()) return; audio.sfx('click');
    playback.beat(!playback.ticking, slow);
    status.textContent = playback.ticking ? '节拍器打开了，每次亮一点，四拍一组。' : '节拍器关了，可以按自己的速度弹。';
  } }, '节拍器：关');
  const sliceBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-slice': '', onclick: () => {
    if (!active()) return; audio.sfx('click');
    playback.stop();
    practiceMode = practiceMode === 'full' ? 'first' : practiceMode === 'first' ? 'second' : 'full';
    const slice = activeKeys();
    stepIdx = 0;
    attempt = createMelodyAttempt(slice);
    fitPracticeKeys();
    syncSheetGuide();
    sliceBtn.textContent = '练习：' + PRACTICE_MODES[practiceMode].name;
    status.textContent = PRACTICE_MODES[practiceMode].desc + ' 这一段共 ' + slice.length + ' 个音：' + slice.join(' ');
  } }, '练习：整首');
  const bigBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-big': '', 'aria-pressed': 'false', onclick: () => {
    if (!active()) return; audio.sfx('click');
    bigKeys = !bigKeys; body.classList.toggle('piano-big', bigKeys);
    fitPracticeKeys();
    bigBtn.setAttribute('aria-pressed', String(bigKeys));
    bigBtn.textContent = bigKeys ? '大键：开' : '大键：关';
    status.textContent = bigKeys ? '大键模式会保留这一段用到的音区。键盘仍可弹全部音。' : '回到三排琴键。';
  } }, '大键：关');
  const duetBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-duet': '', 'aria-pressed': 'false', onclick: () => {
    if (!active()) return; audio.sfx('click');
    duet = !duet; duetBtn.setAttribute('aria-pressed', String(duet));
    duetBtn.textContent = duet ? '合奏：开' : '合奏：关';
    status.textContent = duet ? '双人合奏：一个人弹 A 段，一个人接 B 段，跟着轮次提示交替。' : '回到一个人弹完整首。';
  } }, '合奏：关');
  const replayBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-replay': '', 'aria-pressed': 'false', onclick: () => { if (active()) { audio.sfx('click'); replayTake(); } } }, '回听本次');
  const exportBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-export': '', onclick: () => { if (active()) { audio.sfx('click'); void copySheet(); } } }, '复制谱面');
  const tools = h('div', { class: 'piano-tools' }, beatBtn, slowBtn, sliceBtn, bigBtn, duetBtn, replayBtn, exportBtn);
  for (const strip of [songTabsEl, tools, sheetNotesEl]) {
    strip.addEventListener('wheel', (e) => {
      if (strip.scrollWidth > strip.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        strip.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }, { passive: false, signal: abort.signal });
  }
  const beatRow = h('div', { class: 'piano-beats-row bento-stat-bar', 'aria-label': '拍点指示' }, h('span', {}, '拍点'), ...beatDots);
  const sheetStand = h('div', { class: 'piano-sheet card bento-row-card' },
    h('div', { class: 'piano-sheet-head bento-stat-bar' }, songTabsEl, h('div', { class: 'piano-sheet-tools' }, timbreBtn, autoBtn)),
    tools, beatRow, h('div', { class: 'piano-progress' }, sheetNotesEl, titleBadge),
    lastSong ? h('p', { class: 'piano-hint' }, '上次在这架钢琴弹过《' + lastSong.name.replace(/^\S+\s/, '') + '》，今天也可以接着弹。') : null);
  if (!echoKnown) sheetStand.append(h('p', { class: 'piano-hint' }, '海岸八音盒里的旋律，也许能带回这架钢琴。'));

  const refreshPedal = () => {
    sustain.setAttribute('aria-pressed', String(pedal()));
    sustain.textContent = pedal() ? '延音：开' : '延音：关';
    if (!pedal()) for (const code of voices?.voices?.keys?.() || []) if (!held.has(code)) voices.release(code);
  };
  const release = (code, source) => {
    const sources = held.get(code); if (!sources) return;
    sources.delete(source); if (sources.size) return;
    held.delete(code);
    buttons.get(code)?.setAttribute('aria-pressed', 'false');
    if (!pedal()) voices?.release(code);
  };
  const releaseAll = () => {
    playback.clear();
    held.clear();
    for (const [pointer, code] of pointers) {
      const button = buttons.get(code);
      if (button?.hasPointerCapture?.(pointer)) button.releasePointerCapture(pointer);
    }
    pointers.clear();
    space = false;
    latch = false;
    for (const button of buttons.values()) button.setAttribute('aria-pressed', 'false');
    voices?.clear();
    refreshPedal();
    clearTimeout(poseTimer);
    town.player.setPose('idle');
  };
  const interrupt = () => {
    if (!closed && (held.size || playback.mode || playback.ticking || pedal())) {
      status.textContent = '已暂停并止音。可以继续跟弹，或重新点试听。';
    }
    releaseAll();
  };
  const press = (code, source) => {
    const note = pianoNote(code);
    if (!note || !active()) return false;
    const manual = source !== 'auto' && source !== 'replay';
    if (manual) playback.stop();
    audio.init();
    let sources = held.get(code); if (sources?.has(source)) return false;
    if (!sources) {
      sources = new Set(); held.set(code, sources);
      const rowIdx = PIANO_ROWS.findIndex(row => row.notes.some(item => item.code === code));
      voices?.start(note, velocityForRow(rowIdx < 0 ? 1 : rowIdx));
    }
    sources.add(source);
    buttons.get(code)?.setAttribute('aria-pressed', 'true');
    status.textContent = `${note.name} · ${note.solfege} · ${note.hz.toFixed(1)} Hz`;
    if (rec?.obj) squashPulse(rec.obj, 0.025);
    if (source === 'replay') return true;
    if (manual) { take.push({ code, t: performance.now() }); if (take.length > 200) take.shift(); }
    const keys = activeKeys();
    const before = attempt.index, expectedKey = keys[before];
    const practice = attempt.press(code.replace(/^Key/, ''), manual);
    if (practice.matched && duet && manual) status.textContent += ` · 轮到 ${duetTurn(attempt.index)} 接着弹`;
    if (!practice.matched && manual) status.textContent = errorHint(expectedKey, code.replace(/^Key/, ''), before, keys).text;
    if (practice.matched) {
      stepIdx = attempt.index;
      if (rec?.obj && town?.scene) {
        fx.sparkle(town.scene, rec.obj.position.clone().setY(rec.obj.position.y + 1.15), 2, ['#ffe27a', '#ff9fbd', '#ffffff']);
      }
      if (practice.complete) {
        if (source === 'auto') playback.stop();
        if (practiceMode !== 'full') {
          stepIdx = 0;
          attempt = createMelodyAttempt(keys);
          status.textContent = practice.manual ? `✨ ${PRACTICE_MODES[practiceMode].name}练习完成！已经很顺手啦，切回「练习：整首」试试完整演奏吧。` : '这一段试听结束。按第一个高亮键亲手练一遍吧。';
          town.player.setPose('cheer');
          syncSheetGuide();
          clearTimeout(poseTimer);
          poseTimer = setTimeout(() => { if (!closed) town.player.setPose('idle'); }, 260);
          return true;
        }
        const result = completePianoPerformance({ melody: currentSong.id, notes: currentSong.keys.join(''), manual: practice.manual }, sourceState);
        const reward = result.ok ? result.coins || 0 : 0;
        if (reward > 0) ui.refreshAll?.();
        status.textContent = practice.manual ? `🎉 完整弹奏《${currentSong.name}》！${reward ? `获得今日演奏打赏 +${reward} 噗灵` : '大喵为你鼓掌！'}` : '试听结束。按第一个高亮键，从头亲手弹一遍吧。';
        if (town.momo) {
          town.momo.setPose?.('cheer', 1.4);
          if (town.momo.root && town.scene) fx.hearts(town.scene, town.momo.root.position.clone().setY(1.4), 3);
        }
        if (practice.manual && currentSong.id === 'musicbox_echo') {
          if (result.ok) {
            const point = town.momo.root.position.clone().setY(1.4);
            fx.hearts(town.scene, point, 4);
            fx.sparkle(town.scene, point, 7, ['#c9b6f2', '#ffd76a', '#ffffff']);
            status.textContent = `♪ 大喵听出来了：这是海岸的那支曲子！${reward ? ' 今日演奏打赏 +60 噗灵' : ''}`;
          } else status.textContent = '旋律弹完了，这次回忆还没存好。腾出设备空间后，可以再弹一遍。';
        }
        if (!result.ok) status.textContent = '旋律弹完了，这次打赏与回忆还没存好。释放设备空间或结束装修后，可以再弹一遍。';
        // 演奏对世界的回应：记录这首曲子，居民与灯光给一句具体回应。
        if (practice.manual && result.ok) {
          persistPiano({ done: { ...songDone(), [currentSong.id]: S.gday } });
          status.textContent += ' 门口路过的居民停下听了一会儿，窗里的灯也亮着。';
        }
        town.player.setPose('cheer');
      } else {
        town.player.setPose('work');
      }
      syncSheetGuide();
    } else {
      town.player.setPose('work');
    }
    clearTimeout(poseTimer);
    poseTimer = setTimeout(() => { if (!closed) town.player.setPose('idle'); }, 260);
    return true;
  };
  const playback = createPianoPlayback({
    active, press, release, autoBtn, replayBtn, beatBtn, dots: beatDots,
    tick: slow => audio.sfx('tick', slow ? -3 : 0)
  });
  const rows = h('div', { class: 'piano-rows' });
  for (const row of PIANO_ROWS) {
    const keys = h('div', { class: 'piano-keys', role: 'group', 'aria-label': row.label });
    for (const note of row.notes) {
      const button = h('button', { class: 'piano-key', 'data-piano-key': note.code, 'aria-label': `${row.label}${note.name}，${note.solfege}，键盘${note.key}`, 'aria-pressed': 'false', type: 'button' },
        h('span', { class: 'piano-degree' }, note.degree), h('span', { class: 'piano-note-name' }, note.name), h('kbd', {}, note.key));
      buttons.set(note.code, button);
      button.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); if (press(note.code, 'pointer:' + e.pointerId)) { pointers.set(e.pointerId, note.code); try { button.setPointerCapture(e.pointerId); } catch {} } });
      const end = (e) => { const code = pointers.get(e.pointerId); if (!code) return; pointers.delete(e.pointerId); release(code, 'pointer:' + e.pointerId); };
      button.addEventListener('pointerup', end); button.addEventListener('pointercancel', end); button.addEventListener('lostpointercapture', end);
      // 键盘焦点下的Enter/空格click也能奏响，避免只支持指针而漏掉辅助输入。
      button.addEventListener('click', (e) => { if (e.detail === 0 && press(note.code, 'accessibility')) release(note.code, 'accessibility'); });
      keys.append(button);
    }
    rows.append(h('section', { class: 'piano-row bento-row-card' }, h('div', { class: 'piano-row-label' }, h('b', {}, row.label), h('span', {}, `C${row.octave}—B${row.octave}`)), keys));
  }
  fitPracticeKeys();
  syncSheetGuide();
  const sustain = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-sustain': '', 'aria-pressed': 'false', onclick: () => { if (!active()) return; audio.sfx('click'); latch = !latch; refreshPedal(); } }, '延音：关');
  body.append(sheetStand, rows, status, h('div', { class: 'piano-actions' }, sustain, h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-piano-stop': '', onclick: () => { if (active()) audio.sfx('click'); releaseAll(); status.textContent = '声音已停止，随时可以继续弹'; } }, '全部止音'), h('button', { type: 'button', class: 'btn sm bento-tile', 'data-piano-close': '', onclick: () => { audio.sfx('cancel'); dialog.close(); } }, '离开钢琴')),
    h('p', { class: 'piano-hint' }, touchPiano() ? '跟着发亮的琴键，点一下弹一个音。' : '上排 Q W E R T Y U · 中排 A S D F G H J · 下排 Z X C V B N M。跟着金色高亮键可完整弹奏小镇曲目！'));
  const endKey = (e) => { if (e.code === 'Space') { space = false; refreshPedal(); } release(e.code, 'keyboard'); };
  window.addEventListener('keydown', (e) => {
    if (!active() || e.isComposing || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    if (e.code === 'Space' && e.target?.closest?.('button')) return;
    if (e.code !== 'Space' && !pianoNote(e.code)) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    if (e.code === 'Space') { space = true; refreshPedal(); } else press(e.code, 'keyboard');
  }, { capture: true, signal: abort.signal });
  window.addEventListener('keyup', (e) => { if ((e.code === 'Space' && space) || held.get(e.code)?.has('keyboard')) { endKey(e); if (!closed) { e.preventDefault(); e.stopImmediatePropagation(); } } }, { capture: true, signal: abort.signal });
  for (const event of ['blur', 'pagehide', 'nn:app-suspend']) window.addEventListener(event, interrupt, { signal: abort.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); }, { signal: abort.signal });
  document.addEventListener('focusin', () => { if (dialog && !active()) interrupt(); }, { signal: abort.signal });
  const close = () => {
    if (closed) return; closed = true; releaseAll(); persistPiano(); voices?.dispose(); abort.abort(); offs.forEach((off) => off()); clearInterval(contextTimer);
    if (game.pianoSession === session) delete game.pianoSession;
    if (S === sourceState && !wasPaused && audio.mode === musicMode && !app.suspended) audio.resumeMusic();
  };
  const backOpts = ui._pendingModalBack ? { ...ui._pendingModalBack } : {};
  if (ui._pendingModalBack) ui._pendingModalBack = null;
  dialog = ui.modal(body, {
    ariaLabel: '小屋钢琴 · 自由弹奏', cls: 'piano-modal', onBack: backOpts.onBack || backOpts.fn, backLabel: backOpts.backLabel,
    onEscape: () => {
      if (!playback.mode) return false;
      playback.stop();
      status.textContent = '已停止播放，可以继续跟弹。';
      return true;
    },
    onClose: close
  });
  const session = { press, release, releaseAll, close: () => dialog.close(true), voices, body, get held() { return held; }, get closed() { return closed; } };
  game.pianoSession = session;
  for (const event of ['zoneChanged', 'reset', 'stateReplaced', 'decorMode']) offs.push(bus.on(event, () => dialog.close(true)));
  offs.push(bus.on('decorChanged', () => { if (!isPresent()) dialog.close(true); }));
  const contextTimer = setInterval(() => { if (app.view !== town || town.zone !== zone || !isPresent()) dialog.close(true); }, 100);
  return session;
}
