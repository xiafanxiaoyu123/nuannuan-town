import { areAdjacent, BOARD_COLS, BOARD_SIZE, isWeed } from '../shared/flower-match3.js';

const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -BOARD_COLS, ArrowDown: BOARD_COLS };
const indexOf = (el) => Number(el?.closest?.('[data-fl-cell]')?.dataset.flCell ?? -1);

function moveFocus(from, key, ctrl) {
  const first = from - from % BOARD_COLS;
  if (key === 'Home') return ctrl ? 0 : first;
  if (key === 'End') return ctrl ? BOARD_SIZE - 1 : first + BOARD_COLS - 1;
  const next = from + STEPS[key];
  return areAdjacent(from, next) ? next : from;
}

function focusCell(fl, idx) {
  const cell = fl.cellEls[idx];
  if (!cell) return;
  const last = fl.boardEl.querySelector('[tabindex="0"]');
  if (last && last !== cell) last.tabIndex = -1;
  cell.tabIndex = 0;
  cell.focus({ preventScroll: true });
}

function keyboard(fl, event) {
  if (!fl.playing || event.altKey || event.isComposing || event.metaKey) return;
  const idx = indexOf(event.target), key = event.key;
  if (idx < 0) return;
  const cancel = key === 'Escape' && (fl.dragState || fl.sel >= 0 || fl.armedShovel);
  const activate = key === ' ' || key === 'Enter';
  const move = Object.hasOwn(STEPS, key) || key === 'Home' || key === 'End';
  if (!move && !cancel && !activate) return;
  event.stopPropagation();
  event.preventDefault();
  if (cancel) return fl.cancelDrag();
  if (fl.dragState) return;
  if (move) focusCell(fl, moveFocus(idx, key, event.ctrlKey));
  else if (!event.repeat) fl.tapBoardCell(idx);
}

function begin(fl, e) {
  if (!fl.playing || fl.dragState || !e.isPrimary || e.button !== 0) return;
  const start = indexOf(e.target);
  if (start < 0) return;
  e.preventDefault();
  fl.idleT = 0;
  fl.clearHint();
  fl.dragState = {
    pointerId: e.pointerId, start, x: e.clientX, y: e.clientY,
    swiped: false, target: -1, tile: fl.board[start], shovel: fl.armedShovel,
  };
  fl.cellEls[start].classList.add('is-pressing');
  if (e.isTrusted) fl.boardEl.setPointerCapture?.(e.pointerId);
}

function aim(fl, e) {
  const drag = fl.dragState;
  if (!drag || drag.pointerId !== e.pointerId || drag.shovel || isWeed(drag.tile)) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  const far = Math.hypot(dx, dy) >= 14;
  drag.swiped ||= far;
  const step = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * BOARD_COLS;
  const dest = far && areAdjacent(drag.start, drag.start + step) ? drag.start + step : -1;
  if (dest === drag.target) return;
  fl.cellEls[drag.target]?.classList.remove('is-aimed');
  drag.target = dest;
  fl.cellEls[dest]?.classList.add('is-aimed');
}

export function dropFlowerGesture(fl) {
  const drag = fl.dragState;
  if (!drag) return;
  fl.dragState = null;
  fl.cellEls[drag.start]?.classList.remove('is-pressing');
  fl.cellEls[drag.target]?.classList.remove('is-aimed');
  if (fl.boardEl.hasPointerCapture?.(drag.pointerId)) fl.boardEl.releasePointerCapture(drag.pointerId);
}

function release(fl, e) {
  const drag = fl.dragState;
  if (!drag || drag.pointerId !== e.pointerId) return;
  aim(fl, e);
  dropFlowerGesture(fl);
  const over = document.elementFromPoint(e.clientX, e.clientY);
  const stale = drag.tile !== fl.board[drag.start] || drag.shovel !== fl.armedShovel;
  if (!fl.playing || stale || !fl.boardEl.contains(over)) return fl.cancelDrag();
  if (drag.swiped) {
    if (drag.target < 0) return fl.cancelDrag();
    fl.swapCells(drag.start, drag.target);
    return;
  }
  if (indexOf(over) !== drag.start) return fl.cancelDrag();
  fl.tapBoardCell(drag.start);
}

// 点按、拖动都在松手后结算。系统接管手势或离开窗口时，预览失效。
export function bindFlowerBoard(fl) {
  const board = fl.boardEl;
  const cancel = (e) => {
    if (fl.dragState?.pointerId === e.pointerId) fl.cancelDrag();
  };
  fl.on(board, 'pointerdown', (e) => begin(fl, e));
  fl.on(board, 'pointermove', (e) => aim(fl, e));
  fl.on(board, 'pointerup', (e) => release(fl, e));
  fl.on(board, 'pointercancel', cancel);
  fl.on(board, 'lostpointercapture', cancel);
  fl.on(window, 'blur', () => {
    if (fl.dragState || fl.sel >= 0 || fl.armedShovel) fl.cancelDrag();
  });
  fl.on(board, 'keydown', (e) => keyboard(fl, e));
  fl.on(board, 'click', (e) => {
    if (e.detail || e.pointerType || fl.dragState || !fl.playing) return;
    const idx = indexOf(e.target);
    if (idx >= 0) fl.tapBoardCell(idx);
  });
}
