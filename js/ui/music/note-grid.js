// 按住滑过多个格子只留一条撤销记录。拖动限制在起笔的声部，避免滑到下一排误写。
import { h } from '../../core/util.js';
import { BAND_VOICES, BEATS, BAR, DRUMS, songOf, putNote } from '../../shared/band-music.js';
import { BANDSTAND_UNLOCKS } from '../../shared/bandstand-site.js';

export function makeGrid(ctx, edit, select, count) {
  const { draft, active, player, follow } = ctx;
  const board = h('div', { class:'score-grid', 'data-band-grid':'' });
  const cells = [];
  let gesture, lastBeat = -1;
  function tile(row, step) {
    const cell = h('button', { class:'score-cell', 'data-band-cell':row + '-' + step,
      'data-bar':Math.floor(step / BAR), 'data-step':step,
      onclick:e => {
        if (!active() || e.detail !== 0 || gesture) return;
        begin(row,step);
        finish(null, true);
      },
      onpointerdown:e => {
        if (!active() || !e.isPrimary || e.button !== 0 || gesture) return;
        e.preventDefault();
        cell.focus({ preventScroll:true });
        try { board.setPointerCapture?.(e.pointerId); } catch { return; }
        begin(row,step,e.pointerId);
      } });
    cells.push({ cell,row,step });
    return cell;
  }
  const rows = BAND_VOICES.map(({name, hue, symbol}, row) => {
    const locked = !draft.demo && count < BANDSTAND_UNLOCKS[row];
    const choose = h('button', { class:'score-voice', 'data-band-voice':row, disabled:locked,
      'aria-label':name + (locked ? '未开启' : '选为当前声部'), onclick:() => {
        if (active()) select(row);
      } }, h('i', { 'aria-hidden':'true' }, symbol), name);
    const notes = locked
      ? h('button', { class:'score-unlock', 'data-band-unlock':row,
        onclick:() => { if (active()) follow(); } }, '再点亮 ' + (BANDSTAND_UNLOCKS[row] - count) + ' 盏花灯 · 去旅程 ›')
      : Array.from({length:BEATS}, (_,i) => tile(row,i));
    return h('div', { class:'score-row ' + hue, 'data-part':row }, choose, notes);
  });
  board.append(...rows);
  function begin(row, step, pointer) {
    if (draft.demo) return ctx.game.ui.toast('正试听全声部，点「改编」就能开始创作。');
    select(row);
    const value = row === 3 ? draft.drum : draft.pitch;
    const erase = Number(draft.score.lanes[row][step]) === value;
    gesture = { row, pointer, value:erase ? 0 : value, last:step, start:draft.score, preview:draft.score };
    paint(step);
  }
  function paint(step) {
    const { row, value } = gesture;
    const score = putNote(draft.score,row,step,value);
    if (score === draft.score) return;
    // 划过的格子暂时预览，抬手才记一次撤销。系统取消手势时仍能回到起笔前。
    gesture.preview = score;
    edit(score, null);
    if (value && !player.playing) player.cue(score,row,step);
  }
  board.addEventListener('pointermove', e => {
    if (!gesture || gesture.pointer !== e.pointerId || !active() || gesture.preview !== draft.score) return;
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-band-cell]');
    if (!cell || !board.contains(cell) || cell.parentElement !== rows[gesture.row]) return;
    const step = Number(cell.dataset.step);
    const direction = Math.sign(step - gesture.last);
    while (step !== gesture.last) {
      gesture.last += direction;
      paint(gesture.last);
    }
  });
  function finish(e, commit = false) {
    if (!gesture || (e && gesture.pointer !== e.pointerId)) return;
    const { start, preview, pointer } = gesture;
    gesture = null;
    if (pointer != null && board.hasPointerCapture?.(pointer)) board.releasePointerCapture(pointer);
    if (draft.score !== preview || start === preview) return;
    if (commit) edit(preview, start);
    else edit(start, null);
  }
  const interrupt = () => finish();
  function dispose() {
    interrupt();
    window.removeEventListener('blur', interrupt);
    window.removeEventListener('nn:app-suspend', interrupt);
  }
  board.addEventListener('pointerup', e => finish(e, true));
  for (const event of ['pointercancel','lostpointercapture']) board.addEventListener(event, e => finish(e));
  window.addEventListener('blur', interrupt);
  window.addEventListener('nn:app-suspend', interrupt);
  function paintBoard() {
    const { score, row, half } = draft;
    const { notes } = songOf(score.theme);
    board.dataset.half = half;
    rows.forEach((line,i) => line.firstElementChild.setAttribute('aria-pressed', String(row === i)));
    for (const { cell, row:i, step } of cells) {
      const key = Number(score.lanes[i][step]);
      const label = key ? (i === 3 ? DRUMS : notes)[key-1] : '';
      if (cell.dataset.note === label) continue;
      cell.dataset.note = label;
      cell.setAttribute('aria-label', BAND_VOICES[i].name + ' 第' + (step+1) + '拍 ' + (label || '休止'));
      cell.setAttribute('aria-pressed', String(!!key));
      cell.textContent = label || '·';
    }
  }
  function playHead(beat) {
    if (lastBeat === beat) return;
    for (const {cell,step} of cells) {
      if (step === beat || step === lastBeat) cell.classList.toggle('playing', step === beat);
    }
    lastBeat = beat;
  }
  return { board, paintBoard, playHead, dispose };
}
