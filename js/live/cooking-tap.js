// 只转换手势。放置坐标、每圈火力、翻面时机和计分仍由同一工作台判断。
import { h } from '../core/util.js';

const DROP = '[data-cook-drop],[data-cook-slot]';
const STEP = '[data-stir-step]';
const POINT = '[data-cook-draggable]';
const HINTS = {
  prep: '先点亮起的食材，再点料理碗。再点一次食材可放回。',
  assemble: '先点食材，再点同号格。对准圆心叠得更整齐。',
  plate: '先点小点缀，再点盘子中间。',
  stir: '点火力条调到绿色区，再按 1 → 2 → 3 → 4 搅一圈。',
  flip: '等指针进入金黄区，点一下锅翻面。亮金时机更细腻。',
  bake: '等指针进入金黄区，点一下烤盘。亮金时机更细腻。'
};

export function createCookingTap(board, { blocked, targetFor, place, turn, flip, tell, update, center }) {
  const toggle = h('button', { type: 'button', class: 'hs-button subtle hs-cook-tap-toggle bento-tile',
    'data-cook-tap': '', 'aria-pressed': 'false', 'aria-label': '点按操作' }, '用点按');
  let picked = null;
  const active = () => toggle.getAttribute('aria-pressed') === 'true';

  function switchMode() {
    const next = !active();
    toggle.setAttribute('aria-pressed', String(next));
    toggle.textContent = next ? '用拖动' : '用点按';
    board.classList.toggle('use-taps', next);
    tell(next ? '已切换到点按，手法评分规则相同。' : '已切换到拖动，当前进度保留。');
  }

  function reset() {
    if (!picked) return;
    picked.setAttribute('aria-pressed', 'false');
    targetFor(picked)?.classList.remove('is-destination');
    picked = null;
  }

  function choose(piece) {
    const target = targetFor(piece);
    if (!target || piece.disabled) return;
    const cancel = piece === picked;
    reset();
    if (cancel) return tell('已放回原位。');
    picked = piece;
    piece.setAttribute('aria-pressed', 'true');
    target.classList.add('is-destination');
    tell('点一下描边处放好，再点食材可取消。');
  }

  function drop(target, point) {
    if (!picked) return tell('先点左边的食材或点缀。');
    if (targetFor(picked) !== target) return tell('看一看编号，点描边的格子。');
    const from = picked, start = center(from);
    reset();
    place(from, point.x, point.y, Math.hypot(point.x - start.x, point.y - start.y));
  }

  // 仅响应完整点击。按下时不加进度，移出取消及第二根手指不会提交。
  function activate(event) {
    if (!active() || blocked()) return;
    const node = event.target.closest([POINT, DROP, STEP, '[data-cook-pan]'].join(','));
    if (!node || !board.contains(node)) return;
    event.stopPropagation();
    if (node.matches(POINT)) choose(node);
    else if (node.matches(DROP)) drop(node, event.detail ? { x: event.clientX, y: event.clientY } : center(node));
    else if (node.matches(STEP)) turn(Number(node.dataset.stirStep));
    else flip();
    update();
  }

  function key(event) {
    if (!active() || blocked()) return false;
    const cancel = event.key === 'Escape' && !!picked;
    const confirm = [' ', 'Enter'].includes(event.key) && event.target.matches(DROP + ',[data-cook-pan]');
    if (!cancel && !confirm) return false;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return true;
    if (cancel) { reset(); tell('已放回原位。'); update(); }
    else event.target.click();
    return true;
  }

  function markStep(index) {
    for (const dot of board.querySelectorAll(STEP)) {
      const i = Number(dot.dataset.stirStep);
      dot.setAttribute('aria-current', i === index ? 'step' : 'false');
      dot.classList.toggle('is-done', i < index);
    }
  }

  function render(method, instruction) {
    toggle.hidden = method === 'ready';
    if (!active() || toggle.hidden) return;
    instruction.textContent = HINTS[method];
    const source = board.querySelector(POINT + ':not(:disabled)');
    if (source) {
      source.removeAttribute('aria-grabbed');
      source.setAttribute('aria-pressed', 'false');
      source.setAttribute('aria-label', '选择' + source.textContent.trim());
    }
    const target = source ? targetFor(source) : board.querySelector('[data-cook-pan]');
    if (target) {
      target.setAttribute('role', 'button');
      target.tabIndex = 0;
      if (!source) target.setAttribute('aria-label', method === 'bake' ? '调整烤盘' : '点锅翻面');
    }
    if (method !== 'stir') return;
    board.querySelector('[data-cook-pot]').setAttribute('aria-label', '搅拌锅，依次点一、二、三、四，或按右下左上');
    const dial = h('div', { class: 'hs-cook-turn', role: 'group', 'aria-label': '按顺序轻搅一圈' });
    for (let i = 0; i < 4; i++) {
      dial.append(h('button', { type: 'button', class: 'hs-button bento-tile', 'data-stir-step': i,
        'aria-label': '轻搅第 ' + (i + 1) + ' 步' }, String(i + 1)));
    }
    board.querySelector('[data-cook-pot]').after(dial);
    markStep(0);
  }

  board.addEventListener('click', activate);
  return { toggle, active, switchMode, reset, key, markStep, render, dispose: () => board.removeEventListener('click', activate) };
}
