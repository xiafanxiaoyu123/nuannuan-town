// 设置页与各分项共用同一组输入。按住滑条时保留原节点，键盘仍用原生范围控件。
import { h } from '../../core/util.js';
import { S } from '../../core/state.js';
import { click } from './actions.js';

export function preferenceChoice(title, options, read, change, attr, hint = '') {
  function step(e) {
    if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    const current = buttons.indexOf(e.target);
    if (current < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const next = e.key === 'Home' ? buttons[0] : e.key === 'End' ? buttons.at(-1)
      : buttons[(current + delta + buttons.length) % buttons.length];
    if (next === e.target) return;
    next.focus({ preventScroll: true });
    next.click();
  }
  const buttons = options.map(([id, label]) => h('button', {
    [attr]: String(id), class: 'bento-tile', onclick: click(e => {
      if (!e.currentTarget.isConnected) return;
      change(id);
      render();
    }, 'tab'),
  }, label));
  const render = () => {
    const value = read();
    buttons.forEach((button, i) => {
      const selected = value === options[i][0];
      button.classList.toggle('on', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  };
  const row = h('div', { class: 'preference-group' }, h('b', {}, title),
    h('div', { class: 'seg graphics-options', role: 'group', 'aria-label': title, onkeydown: step }, buttons),
    hint && h('p', { class: 'fine graphics-hint' }, hint));
  render();
  return { row, render };
}

function bindRangePointer(range, [min, max, step]) {
  let drag;
  const move = e => {
    if (drag?.id !== e.pointerId) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - drag.left) / drag.width));
    const value = Number((min + Math.round(ratio * (max - min) / step) * step).toFixed(4));
    if (Number(range.value) === value) return;
    range.value = String(value);
    range.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const release = e => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    if (range.hasPointerCapture(e.pointerId)) range.releasePointerCapture(e.pointerId);
    range.dispatchEvent(new Event('change', { bubbles: true }));
  };
  range.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;
    const rect = range.getBoundingClientRect(), inset = Math.min(14, rect.width / 4);
    drag = { id: e.pointerId, left: rect.left + inset, width: Math.max(1, rect.width - inset * 2) };
    range.setPointerCapture(e.pointerId);
    range.focus({ preventScroll: true });
    move(e);
    e.preventDefault();
  });
  range.addEventListener('pointermove', move);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) range.addEventListener(event, release);
}

export function preferenceRange({ key, title, bounds, read, format, change, finish, attr = 'data-control' }) {
  const [min, max, step, normal] = bounds, output = h('output', { for: 'control-' + key });
  const range = h('input', { type: 'range', id: 'control-' + key, min, max, step, [attr]: key, 'aria-label': title,
    oninput: () => {
      if (!range.isConnected) return;
      change(Number(range.value));
      render();
    },
    onchange: () => { if (range.isConnected) finish?.(output); },
  });
  const render = () => {
    const value = read();
    range.value = value;
    output.textContent = format(value);
    range.setAttribute('aria-valuetext', format(value));
    range.style.setProperty('--range-fill', ((value - min) / (max - min) * 100) + '%');
    row.dataset.custom = String(value !== normal);
  };
  const row = h('div', { class: 'preference-control' },
    h('div', { class: 'preference-heading' }, h('label', { for: range.id }, title), output),
    h('div', { class: 'preference-range' }, range),
    h('div', { class: 'preference-limits', 'aria-hidden': 'true' }, h('span', {}, format(min)),
      h('span', {}, '默认 ' + format(normal)), h('span', {}, format(max))));
  bindRangePointer(range, bounds);
  render();
  return { row, render };
}

// 只撤销本次面板内的重置。重置后继续调整、换档或关闭面板，旧值自动失效。
export function preferenceDefaults(title, attr, keys, refresh) {
  const source = S;
  let previous;
  const forget = () => { previous = null; button.textContent = title; };
  const button = h('button', { class: 'btn alt sm pref-reset-btn', [attr]: '', onclick: click(() => {
    if (source !== S || !button.isConnected) return;
    if (previous) {
      Object.assign(S.settings, previous);
      forget();
    } else {
      previous = Object.fromEntries(keys.filter(k => Object.hasOwn(S.settings, k)).map(k => [k, S.settings[k]]));
      for (const key of keys) delete S.settings[key];
      button.textContent = '撤销这次重置';
    }
    refresh();
  }) }, title);
  return { button, forget };
}
