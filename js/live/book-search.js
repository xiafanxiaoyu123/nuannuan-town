import { h } from '../core/util.js';
import { catalogTerms } from '../shared/catalog-search.js';
import { matchLoreSearch } from '../shared/lore-slices.js';

export function bookSearch({ initial, valid, focus, body, update, guideFor }) {
  let applied = initial;
  let words = catalogTerms(initial);
  const input = h('input', {
    type: 'search', class: 'bk-search', 'aria-label': '搜索图鉴，多个条件用空格分开',
    placeholder: '搜名称、线索或来源', maxlength: 64, value: initial, enterkeyhint: 'search', autocomplete: 'off',
    oninput: change, oncompositionend: change,
    onkeydown: event => {
      if (event.isComposing || event.keyCode === 229 || event.key !== 'Enter' || !valid(event)) return;
      event.preventDefault();
      const target = body.querySelector('.bk-item.sel, .bk-empty button');
      focus(target?.matches('.bk-item') ? '.bk-item.sel' : target ? '.bk-empty button' : '.bk3-cat.on');
    },
  });
  function change(event) {
    if (!valid(event) || event.isComposing || applied === input.value) return;
    applied = input.value;
    words = catalogTerms(applied);
    update();
  }
  function clear() {
    input.value = applied = '';
    words = [];
  }
  function matches(item) {
    return !words.length || matchLoreSearch(item, words, guideFor(item));
  }
  return { input, clear, matches, get query() { return applied; }, get active() { return !!words.length; } };
}

export function emptyShelf({ search, category, filtered, reset, on, render }) {
  const clearQuery = !!search.query;
  const clear = () => {
    if (clearQuery) search.clear();
    else reset();
    render(clearQuery ? '.bk-search' : '.bk3-cat.on', 'find');
  };
  const label = filtered ? '当前筛选下没有匹配项' : '本页没有匹配项';
  const hint = category === 'goal' && !clearQuery ? '本页还没有收集目标' : label;
  return h('div', { class: 'bk-empty' },
    h('p', { role: 'status' }, hint),
    h('button', { type: 'button', class: 'bk-read', onclick: on(clear) }, clearQuery ? '清除关键词' : '显示全部'));
}
