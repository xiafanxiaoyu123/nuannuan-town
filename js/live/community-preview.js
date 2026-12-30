import { ALL_LIT, circuitGroup } from '../shared/community-circuit.js';

// 预览只借用棋盘的影响范围，实走仍由 tapCircuit 处理。
export function createCircuitPreview({ state, tiles, response, actions, refresh }) {
  let pending = -1;
  const enabled = () => toggle.getAttribute('aria-pressed') === 'true';
  const toggle = actions.btn('preview', '先预览', () => {
    toggle.setAttribute('aria-pressed', String(!enabled()));
    refresh();
    if (enabled()) response.textContent = '点格子看变化，再点同一格才走。换一格可重新预览。';
  }, { 'aria-pressed': 'false', title: '开启后先显示会变化的格子，再按同一格才走一步' });

  function hover(index) {
    if (pending !== -1) return;
    const group = index < 0 || state.state === ALL_LIT ? [] : circuitGroup(state, index);
    tiles.forEach((tile, i) => tile.classList.toggle('preview', group.includes(i)));
  }

  function reset() {
    pending = -1;
    toggle.disabled = state.state === ALL_LIT;
    for (const tile of tiles) {
      tile.classList.remove('preview', 'pending');
      tile.removeAttribute('data-change');
    }
  }

  function stage(index) {
    if (!enabled() || index === pending) return false;
    reset();
    pending = index;
    const group = circuitGroup(state, index);
    const changes = [[], []];
    for (const i of group) {
      const lit = !!(state.state & (1 << i));
      const tile = tiles[i];
      tile.classList.add('preview');
      tile.classList.toggle('pending', i === index);
      tile.dataset.change = lit ? '−' : '＋';
      changes[Number(lit)].push(i + 1);
    }
    const labels = state.id === 'garden' ? ['开', '合'] : ['亮', '灭'];
    const summary = changes.map((ids, i) => ids.length ? labels[i] + ' ' + ids.join('、') : '').filter(Boolean);
    response.textContent = summary.join('，') + '。再按 ' + (index + 1) + ' 号格确认。';
    return true;
  }

  return { toggle, hover, stage, reset };
}
