// 摘要只展示校验层已认可的游戏字段。比较两边相同的字段，不从导入文件拼接 HTML。
import { HOUSES } from '../../shared/furniture.js';
import { YARDS } from '../../shared/world.js';
import { SHOPS } from '../../shared/shops.js';
import { gameDate } from '../../shared/calendar.js';
import { RECIPE, parseDishKey } from '../../shared/homestead.js';
import { comparisonInventory } from '../../core/state.js';
import { h, fmt } from '../../core/util.js';

const shopName = id => SHOPS[id]?.name || (id === 'bakery' ? '麦香面包房' : id);
const shopStage = shop => shop ? 'Lv.' + shop.lv + ' · ' + (shop.stage || 0) + ' 关' : '未记录';
const totals = data => [
  ['噗灵', fmt(data.coins)], ['小镇日期', gameDate(data.gday || 0).key],
  ['房屋', HOUSES[data.house - 1]?.name || '未记录'], ['后院', YARDS[data.yardLv - 1]?.name || '未记录'],
];
const cells = fields => h('dl', { class: 'save-summary-dl' },
  fields.flatMap(([label, value]) => [h('dt', {}, label), h('dd', {}, value)]));

export function saveOverview(data, title) {
  return h('section', { class: 'save-summary' }, h('h3', {}, title), cells(totals(data)));
}

export function shopOverview(data) {
  const shops = Object.entries(data.shops).map(([id, shop]) => [shopName(id), shopStage(shop)]);
  return h('section', { class: 'save-shop-progress' }, h('h3', {}, '店铺等级与通关进度'), cells(shops));
}

const dishQualities = { normal: '家常', tasty: '可口', fine: '精致' };

function fridgeRows(left, right) {
  const rows = [['冰箱料理', left.dishCount + ' 份', right.dishCount + ' 份']];
  const keys = new Set([...Object.keys(left.dishes), ...Object.keys(right.dishes)]);
  for (const key of keys) {
    const before = left.dishes[key] || 0, after = right.dishes[key] || 0;
    if (before === after) continue;
    const { recipe, quality, variant } = parseDishKey(key);
    const detail = dishQualities[quality] + (variant === 'milky' ? '·奶香' : '');
    rows.push([RECIPE[recipe].name + '（' + detail + '）', before + ' 份', after + ' 份']);
  }
  return rows;
}

function clothRows(left, right) {
  // 新作排在柜首。逐件抵消仍在柜中的作品，避免把顺移和同图副本算成多次替换。
  const added = right.cloths.slice(), removed = [];
  for (const cloth of left.cloths) {
    const match = added.findIndex(item => item.mark === cloth.mark && item.label === cloth.label);
    if (match < 0) removed.push(cloth);
    else added.splice(match, 1);
  }
  const changes = Math.max(added.length, removed.length);
  return Array.from({ length: changes }, (_, i) => {
    const before = removed[i]?.label || '无', after = added[i]?.label || '无';
    const title = changes > 1 ? '布料变化 ' + (i + 1) : '布料变化';
    return [title, before, after === before ? after + '（另一块）' : after];
  });
}

export function inventoryRows(left, right) {
  return [
    ...fridgeRows(left, right),
    ['染坊完赛', left.dyePlays + ' 场', right.dyePlays + ' 场'],
    ['在柜布料', left.clothCount + ' 块', right.clothCount + ' 块'],
    ...clothRows(left, right),
  ];
}

export function saveComparison(current, incoming) {
  const right = totals(incoming);
  const rows = totals(current).map(([name, value], i) => [name, value, right[i][1]]);
  rows.push(...inventoryRows(comparisonInventory(current), incoming));
  const ids = new Set([...Object.keys(current.shops), ...Object.keys(incoming.shops)]);
  for (const id of ids) rows.push([shopName(id), shopStage(current.shops[id]), shopStage(incoming.shops[id])]);
  return comparisonTable(rows);
}

export function comparisonTable(rows, label = '存档进度对比', headings = ['项目', '当前进度', '导入后']) {
  return h('table', { class: 'save-compare', 'aria-label': label },
    h('thead', {}, h('tr', {}, headings.map(title => h('th', { scope: 'col' }, title)))),
    h('tbody', {}, rows.map(([label, before, after]) => h('tr', { class: before === after ? 'same' : 'changed' },
      h('th', { scope: 'row' }, label), h('td', {}, before), h('td', {}, after)))));
}
