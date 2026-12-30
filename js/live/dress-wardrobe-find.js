// 查找复用衣橱原网格、试穿与购买路径。输入和移动焦点不改变身上的衣服。
import { catalogText, catalogTerms, matchesCatalog } from '../shared/catalog-search.js';

function matches(words, it, deps) {
  if (!words.length) return true;
  const category = deps.CATS.find(c => c.id === it.cat)?.name || '';
  const alias = { hair: '头发', dress: '衣服 裙子', shoes: '鞋子 袜子', acc: '头饰 配饰', back: '背饰 背包' };
  const fields = [it.name, deps.SETS[it.set]?.name, category, alias[it.cat], deps.STYLES[it.style]?.name];
  return matchesCatalog(catalogText(fields.join(' ')), words);
}

export function wardrobeFinder(w, deps) {
  const { h, audio } = deps;
  const input = h('input', {
    type: 'search', autocomplete: 'off', maxlength: '44', enterkeyhint: 'search',
    placeholder: '搜单品、套装或风格', 'aria-label': '跨部位查找单品、套装或风格', 'data-find-clothes': '',
  });
  const count = h('span', { role: 'status', 'aria-atomic': 'true' });
  const present = () => w.canEditOutfit() && w.subject === 'nikki' && bar.isConnected && !bar.hidden;
  const owned = h('button', {
    type: 'button', 'data-find-owned': '', 'aria-pressed': 'false', onclick: () => {
      if (!present()) return;
      owned.setAttribute('aria-pressed', String(owned.getAttribute('aria-pressed') !== 'true'));
      audio.sfx('tab');
      refresh();
    },
  }, '只看已有');
  const clear = h('button', { type: 'button', 'data-find-clear': '', onclick: () => {
    if (!present()) return;
    input.value = '';
    refresh();
    input.focus({ preventScroll: true });
  } }, '清空');
  const bar = h('div', { class: 'wfind', hidden: true }, input, clear, owned, count);
  const button = h('button', {
    type: 'button', class: 'wfind-toggle', 'data-wardrobe-find': '', 'aria-expanded': 'false',
    onclick: () => {
      if (!button.isConnected || !w.canEditOutfit() || w.subject !== 'nikki') return;
      audio.sfx('tab');
      if (!bar.hidden) return close();
      if (!w.toolsEl.hidden) w.toggleTools(false, { silent: true });
      bar.hidden = false;
      w.filterBar.hidden = true;
      button.setAttribute('aria-expanded', 'true');
      button.textContent = '收起';
      refresh();
      input.focus({ preventScroll: true });
    },
  }, '查找');

  function refresh() {
    if (!present()) return;
    clear.disabled = !input.value;
    w.grid.scrollTop = 0;
    w.renderGrid();
    w.renderFoot();
  }
  function reset() {
    if (bar.hidden) return;
    bar.hidden = true;
    input.value = '';
    owned.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-expanded', 'false');
    button.textContent = '查找';
    w.filterBar.hidden = w.subject === 'momo' || !w.toolsEl.hidden;
    w.grid.scrollTop = 0;
  }
  function close() {
    reset();
    w.renderTabs();
    w.renderGrid();
    w.renderFoot();
    w.grid.querySelector('.item.sel')?.scrollIntoView({ block: 'nearest' });
    button.focus({ preventScroll: true });
  }
  function items(inventory) {
    const words = catalogTerms(input.value);
    const onlyOwned = owned.getAttribute('aria-pressed') === 'true';
    const list = deps.CLOTHES.filter(item => {
      const have = inventory.has(item.id);
      if (item.only && !have) return false;
      if (!bar.hidden) return (!onlyOwned || have) && matches(words, item, deps);
      if (item.cat !== w.cat) return false;
      if (w.styleFilter === 'owned') return have;
      return !w.styleFilter || w.styleFilter === 'all' || item.style === w.styleFilter;
    });
    if (!bar.hidden) count.textContent = list.length + ' 件';
    return list.sort((a, b) => a.price - b.price);
  }
  input.addEventListener('input', e => { if (!e.isComposing) refresh(); });
  input.addEventListener('compositionend', refresh);
  input.addEventListener('keydown', e => {
    if (!present() || e.isComposing || e.keyCode === 229 || !['Enter', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    w.grid.querySelector('.item')?.focus();
  });
  return { button, bar, reset, close, items, get active() { return !bar.hidden; } };
}
