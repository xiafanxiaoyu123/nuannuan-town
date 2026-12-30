import { S, save } from '../../core/state.js';
import { audio } from '../../core/audio.js';
import { h } from '../../core/util.js';
import { click } from './actions.js';
import { svg } from './svg.js';

const moves = [
  ['left', '左转', -.16, 0, 0], ['right', '右转', .16, 0, 0],
  ['up', '升高', 0, .1, 0], ['down', '降低', 0, -.1, 0],
  ['near', '拉近', 0, 0, -2], ['far', '拉远', 0, 0, 2],
];

export function setCameraTuning(bar, enabled) {
  const toggle = bar.querySelector('[data-cam-toggle]');
  bar.classList.toggle('tuning', enabled);
  toggle.setAttribute('aria-expanded', String(enabled));
  toggle.textContent = enabled ? '返回' : '微调';
}

function navigate(event) {
  const bar = event.currentTarget;
  if (event.key === 'Escape' && bar.classList.contains('tuning')) {
    event.preventDefault();
    setCameraTuning(bar, false);
    bar.querySelector('[data-cam-toggle]').focus({ preventScroll: true });
    return;
  }
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const buttons = [...bar.querySelectorAll('button:enabled')].filter(el => el.offsetWidth);
  const index = buttons.indexOf(event.target.closest('button'));
  if (index < 0 || buttons.length < 2) return;
  event.preventDefault();
  audio.sfx('tab');
  buttons[(index + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length].focus({ preventScroll: true });
}

export function buildCameraBar(ui, game) {
  const bar = h('div', { class: 'cambar', role: 'group', 'aria-label': '视角控制', onkeydown: navigate });
  const button = (label, run, attrs = {}) => h('button', {
    type: 'button', class: 'btn alt sm', onclick: click(run, 'tab'), ...attrs,
  }, label);
  function dismiss() {
    const focused = bar.contains(document.activeElement);
    bar.classList.remove('on');
    bar.classList.add('dismissed');
    if (focused && !ui.camBtn.disabled) ui.camBtn.focus({ preventScroll: true });
  }
  function fold(e) {
    setCameraTuning(bar, false);
    S.settings.camMin = !S.settings.camMin;
    save();
    bar.classList.toggle('min', !!S.settings.camMin);
    e.currentTarget.setAttribute('aria-expanded', String(!S.settings.camMin));
  }
  const steps = moves.map(([id, title, yaw, pitch, zoom]) =>
    button(title, () => game.town.nudgeCamera(yaw, pitch, zoom), {
      'data-cam-step': id, 'aria-label': '镜头' + title,
    }));
  bar.append(
    h('p', {}, h('b', {}, '视角模式'), '拖动转向 · 双指或滚轮缩放'),
    h('span', { class: 'cam-steps', role: 'group', 'aria-label': '点按调节镜头' }, ...steps),
    button('微调', () => setCameraTuning(bar, !bar.classList.contains('tuning')), {
      'data-cam-toggle': '', 'aria-expanded': 'false', title: '点按调节镜头方向和远近',
    }),
    button('恢复默认', () => game.town.resetCam(), { 'data-cam-reset': '' }),
    button('固定视角', () => ui.setCamMode(false), { class: 'btn sm cam-lock' }),
    button('自由视角', dismiss, { class: 'camclose btn alt sm', 'aria-label': '自由视角' }),
    h('button', { type: 'button', class: 'camx', 'aria-expanded': String(!S.settings.camMin),
      onclick: click(fold, 'tab'), 'aria-label': '收起或展开提示' }, svg('close')),
  );
  return bar;
}
