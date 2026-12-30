// 按钮共用输入。键盘网格导航只移动焦点，不代替玩家提交或切换。
import { audio } from '../../core/audio.js';

const MOVE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

export function navigateButtonGrid(event, host = event.currentTarget, selector = 'button') {
  const { key } = event;
  if (!MOVE_KEYS.has(key) || event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return false;
  const current = event.target?.closest?.(selector);
  if (!current || !host?.contains(current)) return false;
  const buttons = [...host.querySelectorAll(selector)].filter(button => !button.matches(':disabled')
    && !button.closest('[inert], [hidden]') && button.getClientRects().length && getComputedStyle(button).visibility === 'visible');
  const index = buttons.indexOf(current);
  if (index < 0 || buttons.length < 2) return false;
  const target = nextButton(buttons, index, key);
  event.preventDefault();
  audio.sfx('tab');
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return true;
}

function nextButton(buttons, index, key) {
  if (key === 'Home') return buttons[0];
  if (key === 'End') return buttons.at(-1);
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
  const adjacent = buttons[(index + step + buttons.length) % buttons.length];
  if (key === 'ArrowLeft' || key === 'ArrowRight') return adjacent;

  // 宽磁贴和小磁贴的列数不同。先找相邻行，再取横向最接近的入口。
  const cells = buttons.map(button => {
    const r = button.getBoundingClientRect();
    return { button, x: r.left + r.width / 2, y: r.top + r.height / 2, height: r.height };
  });
  const origin = cells[index];
  const otherRows = cells.filter(cell => Math.abs(cell.y - origin.y) > (cell.height + origin.height) / 4);
  if (!otherRows.length) return adjacent;
  const ahead = otherRows.filter(cell => step * (cell.y - origin.y) > 0);
  const candidates = ahead.length ? ahead : otherRows;
  const nearestY = Math.min(...candidates.map(cell => cell.y * step));
  const row = candidates.filter(cell => cell.y * step - nearestY < cell.height / 2);
  return row.reduce((best, cell) => Math.abs(cell.x - origin.x) < Math.abs(best.x - origin.x) ? cell : best).button;
}

export const click = (fn, snd = 'click') => (e) => { audio.init(); audio.sfx(snd); fn(e); };
