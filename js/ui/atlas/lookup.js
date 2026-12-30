import { h } from '../../core/util.js';
import { findAtlasStops } from '../../shared/town-atlas.js';
import { svg } from '../components/svg.js';

export function atlasLookup({ currentPage, describe, invoke, preview }) {
  const input = h('input', {
    type: 'search', maxlength: '42', autocomplete: 'off', 'aria-label': '找地点、居民或想做的事',
    placeholder: '试试「钓鱼」「种菜」「阿絮」', enterkeyhint: 'search', 'data-atlas-query': '',
  });
  const summary = h('span', { role: 'status', 'aria-atomic': 'true' });
  const results = h('div', { class: 'atlas-results' });
  const clear = h('button', { type: 'button', 'data-atlas-clear': '', onclick: invoke(() => {
    input.value = '';
    update();
    input.focus({ preventScroll: true });
  }) }, '清空');
  const body = h('section', { class: 'atlas-lookup', 'aria-label': '地点索引' },
    h('div', { class: 'atlas-query' }, input, clear, summary), results);
  function result({ stop, page }) {
    const place = describe(stop);
    return h('button', {
      type: 'button', 'data-atlas-result': stop.id,
      onclick: invoke(() => preview(page, stop.id)),
    }, svg(place.icon), h('span', {}, h('b', {}, place.title), h('small', {}, page.name)));
  }
  function update() {
    const list = findAtlasStops(input.value, currentPage.id);
    summary.textContent = list.length + ' 个地点';
    clear.disabled = !input.value;
    const empty = h('p', {}, '没有找到相符的地点。换个短词，或清空查看全部。');
    results.replaceChildren(...(list.length ? list.map(result) : [empty]));
    results.scrollTop = 0;
  }
  input.addEventListener('input', event => { if (!event.isComposing) update(); });
  input.addEventListener('compositionend', update);
  input.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    const first = results.querySelector('button');
    if (event.key === 'ArrowDown' || event.key === 'Enter') {
      event.preventDefault();
      if (event.key === 'Enter') first?.click();
      else first?.focus();
    }
  });
  update();
  return body;
}
