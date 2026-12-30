import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { catalogTerms, catalogText, matchesCatalog } from '../shared/catalog-search.js';
import { FURNITURE_SETS, FURNITURE_KINDS, decorKindOf } from '../shared/furniture-sets.js';
import { click } from './components/actions.js';
import { setClass, setText } from './components/presentation.js';

const labels = list => new Map(list.map(({ id, name }) => [id, name]));
const sets = labels(FURNITURE_SETS);
const kinds = labels(FURNITURE_KINDS);
const searchText = new WeakMap();

function furnitureText(def) {
  if (!searchText.has(def)) {
    const fields = [def.name, sets.get(def.set), kinds.get(decorKindOf(def))];
    searchText.set(def, catalogText(fields.join(' ')));
  }
  return searchText.get(def);
}

// 只在可看见的目录内解释筛选原因，不向玩家透露尚未获得的限定家具。
export function furnitureFilter(ui) {
  const words = catalogTerms(ui.decorSearch);
  let matched = false, inZone = false, inGroup = false, found = false;
  function accepts(def, invalidZone, outsideGroup, notOwned) {
    if (words.length && !matchesCatalog(furnitureText(def), words)) return false;
    matched = true;
    if (invalidZone) return false;
    inZone = true;
    if (outsideGroup) return false;
    inGroup = true;
    if (notOwned) return false;
    found = true;
    return true;
  }
  function reason() {
    if (!matched) return '没有相符的家具，换个词试试';
    if (!inZone) return '匹配的家具不能放在这里';
    if (!inGroup) return '分类、套装或用途不匹配';
    return '库存中没有符合条件的家具';
  }
  function finish() {
    if (!ui.decorEmpty) return;
    setClass(ui.decorEmpty, 'hide', found);
    if (!found) setText(ui.decorEmptyReason, reason());
  }
  return { accepts, finish };
}

function focusResult(ui) {
  const first = ui.decorList.querySelector('button.slot:not(.hide):not([disabled])');
  const target = first || ui.decorEmpty;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function clearFilters(ui) {
  ui.decorOwnedOnly = false;
  ui.decorCatSelect.value = ui.decorCategory = 'all';
  ui.decorSetSelect.value = ui.decorSet = 'all';
  ui.decorKindSelect.value = ui.decorKind = 'all';
  ui.decorSearchInput.value = ui.decorSearch = '';
  ui.refreshDecor();
  ui.decorList.scrollLeft = 0;
  focusResult(ui);
}

export function installDecorSearch(ui) {
  ui.decorSearch = '';
  ui.decorEmptyReason = h('span', { role: 'status' });
  ui.decorEmpty = h('button', {
    type: 'button', class: 'decor-empty hide', onclick: click(() => clearFilters(ui), 'tab')
  }, ui.decorEmptyReason, h('b', {}, '清除筛选'));
  function update() {
    const value = ui.decorSearchInput.value.trim();
    if (value === ui.decorSearch) return;
    ui.decorSearch = value;
    ui.refreshDecor();
    ui.decorList.scrollLeft = 0;
  }
  function onkeydown(e) {
    if (e.isComposing || e.keyCode === 229 || !['Enter', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Enter') return focusResult(ui);
    audio.sfx('tab');
    if (!ui.decorSearchInput.value) return focusResult(ui);
    ui.decorSearchInput.value = '';
    update();
  }
  ui.decorSearchInput = h('input', {
    type: 'search', class: 'decor-search decor-extra-filter', placeholder: '搜家具…',
    'aria-label': '搜家具名称、套装或用途，多个词用空格分开', onkeydown,
    oninput: e => { if (!e.isComposing) update(); }, oncompositionend: update
  });
}
