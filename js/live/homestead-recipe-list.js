import { h } from '../core/util.js';
import { navigateButtonGrid } from '../ui/components/actions.js';

const FILTERS = [['all', '全部'], ['ready', '能做'], ['one', '差一种'], ['favorite', '收藏'], ['order', '请求']];

function badge(row) {
  if (row.tracking) return '备餐中';
  if (!row.unlocked) return '待解锁';
  if (row.requested) return '来客请求';
  if (row.favorite) return '★ 收藏';
  return row.missing.length ? '缺' + row.missing.length + '料' : '可制作';
}

function summary(row, { name, usable }) {
  if (!row.unlocked) return '等待解锁';
  if (!row.missing.length) return '食材已备齐';
  if (row.missing.length > 1) return '还差 ' + row.missing.length + ' 种食材';
  const [id, need] = row.missing[0];
  return '差' + name(id) + ' ×' + (need - usable(id));
}

function recipeCard(row, selected, ctx) {
  const { recipe, unlocked, requested, favorite, missing } = row;
  const kind = !unlocked ? 'is-locked' : missing.length ? 'is-missing' : 'is-ready';
  const classes = ['hs-recipe-card', kind, selected && 'selected', requested && 'is-order', favorite && 'is-favorite'];
  const card = ctx.button('', () => ctx.pick(row), classes.filter(Boolean).join(' '), {
    'aria-pressed': String(selected), 'data-recipe': recipe.id, 'data-recipe-badge': badge(row),
  });
  card.append(h('img', { src: ctx.icon(recipe.id), alt: '', loading: 'lazy' }),
    h('span', {}, h('strong', {}, recipe.name), h('small', { class: kind === 'is-ready' ? 'hs-good' : '' }, summary(row, ctx))));
  return card;
}

function listenSearch(search, list, update) {
  const change = () => update(search.value.trim());
  search.addEventListener('input', e => { if (!e.isComposing) change(); });
  search.addEventListener('compositionend', change);
  search.addEventListener('keydown', e => {
    if (e.isComposing || !['Enter', 'ArrowDown', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key !== 'Escape') {
      const next = list.querySelector('[data-recipe].selected') || list.querySelector('[data-recipe]');
      next?.focus();
      return;
    }
    if (!search.value) return search.blur();
    search.value = '';
    change();
  });
}

export function recipeSidebar(ctx) {
  const search = h('input', { class: 'hs-search', type: 'search', placeholder: '搜菜名或食材，如「苹果 小麦」',
    value: ctx.query, 'aria-label': '搜索菜谱，支持菜名、食材和类别', autocomplete: 'off', maxlength: '60' });
  const status = h('span', { class: 'sr-only', role: 'status', 'aria-atomic': 'true' });
  const list = h('div', { class: 'hs-recipe-list hs-scroll', onkeydown: navigateButtonGrid });
  const choices = FILTERS.map(([id, label]) => ctx.button(label, () => ctx.selectFilter(id), '', { 'data-filter': id }));
  const side = h('aside', { class: 'hs-recipe-sidebar' }, search, status,
    h('div', { class: 'hs-filters', onkeydown: navigateButtonGrid }, choices), list);
  listenSearch(search, list, ctx.updateQuery);

  function show(rows, selected, filter) {
    const hadFocus = list.contains(document.activeElement);
    for (const choice of choices) {
      const on = choice.dataset.filter === filter;
      choice.classList.toggle('selected', on);
      choice.setAttribute('aria-pressed', String(on));
    }
    status.textContent = '找到 ' + rows.length + ' 道菜';
    list.replaceChildren(...rows.map(row => recipeCard(row, row.recipe.id === selected, ctx)));
    if (!rows.length) list.append(h('p', { class: 'hs-muted' }, '没有找到合适的菜谱。'));
    const active = list.querySelector('.selected');
    if (hadFocus) (active || search).focus({ preventScroll: true });
    if (!active) return;
    const viewport = list.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    if (rect.top < viewport.top || rect.bottom > viewport.bottom) {
      list.scrollTop += rect.top - viewport.top - Math.max(0, (viewport.height - rect.height) / 2);
    }
  }
  return { side, search, show };
}
