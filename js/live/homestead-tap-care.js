import { audio } from '../core/audio.js';

const TAP_ACTIONS = {
  calm: ['陪它', '安抚'], follow: ['拿起', '跟上', '轻刷'], brush: ['拿起', '轻刷'],
  fiber: ['拿起', '梳理'], egg: ['拿起', '放入'], milk: ['拿起', '接奶'], feed: ['舀料', '放入']
};

// 每次只激活一个落点。计时只负责让怕生的小动物放松，不推进照料或结算。
export function createTapCare(ctx) {
  const { stage, heading, feedback, instruction, keyboard, playable, route, advance } = ctx;
  const initialHint = keyboard.textContent;
  const toggle = ctx.node('button', 'hs-tap-mode', '点按照料');
  const point = ctx.node('button', 'hs-tap-point');
  toggle.type = point.type = 'button';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-label', '点按照料，不用拖动');
  ctx.listen(toggle, 'click', changeMode);
  ctx.listen(point, 'click', choose);
  ctx.listen(point, 'keydown', e => {
    if (e.repeat && ['Enter', ' '].includes(e.key)) e.preventDefault();
  });
  heading.append(toggle);
  stage.append(point);
  let index = 0, timer = 0;
  const active = () => stage.classList.contains('tap-care');
  const focus = () => (active() ? point : stage).focus({ preventScroll: true });

  function stop() {
    clearTimeout(timer);
    timer = 0;
    index = 0;
  }

  function sync() {
    toggle.disabled = !playable();
    point.hidden = !active() || !playable();
    stage.tabIndex = active() ? -1 : 0;
  }

  function changeMode() {
    if (!playable()) return;
    ctx.release();
    stage.classList.toggle('tap-care', !active());
    toggle.setAttribute('aria-pressed', String(active()));
    toggle.textContent = active() ? '改用拖动' : '点按照料';
    toggle.setAttribute('aria-label', active() ? '点按照料已开启，改用拖动' : '点按照料，不用拖动');
    keyboard.textContent = active() ? '依次点绿色圆点 · 键盘可用空格或回车一步一步操作' : initialHint;
    instruction.textContent = ctx.original;
    ctx.updateStep();
    focus();
  }

  function show() {
    const { kind, points, step } = route();
    const labels = TAP_ACTIONS[kind];
    const label = labels[index];
    const { x, y } = points[index];
    // 安抚的手势锚点在小动物的脸上。点按提示放在旁边，让玩家看见它放松。
    point.style.left = (kind === 'calm' ? .24 : x) * 100 + '%';
    point.style.top = y * 100 + '%';
    point.textContent = label;
    point.setAttribute('aria-label', '第 ' + (step + 1) + ' 步，' + label + '，第 ' + (index + 1) + ' 个点，共 ' + points.length + ' 个点');
    instruction.textContent = kind === 'calm' ? '先点「陪它」，等它放松后点「安抚」。不用按住。'
      : '沿线依次点「' + labels.join('」「') + '」，不用拖动。';
    feedback.textContent = '第 ' + (step + 1) + ' 步 · 点「' + label + '」';
  }

  function choose() {
    if (!active() || !playable() || timer) return;
    const { kind, points, delay } = route();
    if (++index === points.length) {
      stop();
      advance();
      return;
    }
    audio.sfx('tap');
    if (kind !== 'calm') return show();
    point.textContent = '稍等';
    feedback.textContent = '它在慢慢放松，不用按住。';
    timer = setTimeout(() => {
      timer = 0;
      if (active() && playable()) show();
    }, delay);
  }

  function startStep() {
    stop();
    sync();
    if (active() && playable()) show();
  }
  return { active, sync, focus, startStep, stop };
}
