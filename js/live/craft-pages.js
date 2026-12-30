// 制作台只展示从实际图纸和库存推导出的结果，去向、制作与返回都由面板协调。
import { h, fmt } from '../core/util.js';
import { clothIcon } from '../core/icons.js';
import { SHOPS, STYLES } from '../data.js';
import { CRAFT_STAGES, EGG_BONUS, compareCraftPlans } from '../shared/craft-mats.js';
import { navigateButtonGrid } from '../ui/components/actions.js';

const partNames = ['发型', '衣裙', '鞋履', '头饰', '背饰'];
const shopName = id => SHOPS[id]?.name || id;
const guarantee = row => row.rareIn === 1 ? '下次通关必出稀有' : `至多再通关 ${row.rareIn} 次出稀有`;
const closed = (ctx, id) => id === 'bakery' && !ctx.projectOpen;
function source(ctx, id, label, attrs = {}) {
  return ctx.button('source', id, label, () => ctx.shop(id), { ...attrs, disabled: closed(ctx, id) && !ctx.canGuide });
}

export function craftRecipe(ctx) {
  const { selected } = ctx;
  const { set, pieces, ingredients, shops, owned } = selected;
  const materials = [...ingredients].sort((a, b) => Number(!a.missing) - Number(!b.missing));
  const need = mat => {
    const row = shops.find(r => r.shop === mat.shop);
    const site = closed(ctx, mat.shop);
    const path = site ? '去工地建面包房' : shopName(mat.shop) + ' ›';
    const amount = owned ? '用量 ×' + mat.need : `${mat.have}/${mat.need}`;
    const hint = mat.rare && mat.missing && !owned && !site ? guarantee(row) : path;
    return source(ctx, mat.shop, [
      h('span', { class: 'craft-line' }, h('b', {}, mat.icon + ' ' + mat.name), h('em', {}, amount)),
      h('small', {}, hint === path ? path : shopName(mat.shop) + ' · ' + hint),
    ], { class: 'craft-material' + (!mat.missing || owned ? ' enough' : '') + (mat.rare ? ' rare' : ''), 'data-craft-need': mat.id });
  };
  return [
    h('div', { class: 'craft-title' },
      h('div', {}, h('b', {}, set.name + ' · ' + STYLES[set.style].name),
        h('small', {}, owned ? '已制成' : '点材料查看来源店铺')),
      !owned && ctx.button('track', set.id, ctx.tracked ? '取消追踪' : '追踪图纸', ctx.follow, {
        'aria-pressed': String(ctx.tracked),
        title: ctx.tracked ? '停止追踪这套材料' : '替换当前任务追踪，按实际库存指引下一站',
      })),
    h('div', { class: 'craft-parts' }, pieces.map((id, i) =>
      h('span', {}, h('img', { src: clothIcon(id), alt: '' }), partNames[i]))),
    h('div', { class: 'craft-needs', onkeydown: navigateButtonGrid }, materials.map(need)),
    h('p', {}, set.anchor),
    h('p', { class: 'craft-story' }, set.story),
  ];
}

export function craftCompare(ctx) {
  const { selected, other, alternatives, compare, button, select } = ctx;
  if (selected.owned || !other) return h('p', { class: 'craft-story' }, '可以对照两张还没制作的图纸。已完成的套装不会再消耗材料。');
  const summary = compareCraftPlans(ctx.state, selected.set.id, other.set.id);
  const { materials, short, coins, coinsShort, bothReady } = summary;
  const cost = [short && short + ' 份材料', coinsShort && fmt(coinsShort) + ' 噗灵'].filter(Boolean);
  const outcome = bothReady ? '两套都能做' : '两套还缺 ' + cost.join('、');
  const contested = materials.filter(m => m.shared && m.missing);
  const limit = contested.map(m => m.name + ' ×' + m.missing).join('、');
  return [
    h('div', { class: 'craft-compare' },
      h('b', {}, selected.set.name + ' ＋'),
      h('select', { 'data-craft-compare': '', 'aria-label': '对照另一套图纸', onchange: compare },
        alternatives.map(row => h('option', { value: row.set.id, selected: row === other }, row.set.name))),
      button('switch', other.set.id, '改看它', () => select(other.set.id))),
    h('div', { class: 'craft-title', 'aria-live': 'polite' }, h('b', {}, outcome), h('small', {}, '合计工费 ' + fmt(coins) + ' 噗灵')),
    h('p', {}, limit ? '两套都要用，尚缺' + limit + '。' : '没有冲突的共用材料。'),
    h('table', { class: 'craft-pairs' },
      h('thead', {}, h('tr', {}, ['材料', selected.set.name, other.set.name, '库存', '还缺'].map(title => h('th', { scope: 'col' }, title)))),
      h('tbody', {}, materials.sort((a, b) => Number(b.shared) - Number(a.shared)).map(mat =>
        h('tr', { class: mat.shared ? 'shared' : '', 'data-craft-pair': mat.id },
          h('th', { scope: 'row' }, mat.name), h('td', {}, mat.a || '–'), h('td', {}, mat.b || '–'),
          h('td', {}, mat.have), h('td', {}, mat.missing || '齐'))))),
    h('p', {}, '对照不会预留材料。制作按钮只会缝制下方标明的那一套。'),
  ];
}

export function craftSources(ctx) {
  const { shops } = ctx.selected;
  const count = shops.filter(row => row.collected).length;
  const shopCard = row => {
    const { shop, egg, collected, materials } = row;
    const path = closed(ctx, shop) ? '去工地' : '去选关';
    return h('section', { class: 'craft-shop', 'data-craft-shop': shop },
      h('div', { class: 'craft-title' }, h('b', {}, shopName(shop)), source(ctx, shop, path)),
      materials.map(mat => h('span', { class: 'craft-line', 'data-craft-mat': mat.id },
        h('b', {}, mat.icon + ' ' + mat.name), h('em', {}, (mat.rare ? '稀有 ' : '') + '×' + mat.have))),
      h('small', {}, guarantee(row)),
      h('div', { class: 'craft-egg' + (collected ? ' got' : ''), 'data-craft-egg': egg.id },
        h('b', {}, collected ? egg.icon + egg.name + ' · 收入 +' + Math.round(EGG_BONUS * 100) + '%' : '未发现彩蛋'),
        collected && h('p', {}, egg.story)));
  };
  return [
    h('div', { class: 'craft-title' }, h('b', {}, '材料与彩蛋'), h('small', {}, `彩蛋收藏 ${count}/${shops.length}`)),
    h('p', {}, `每店单独计算。关卡模式通关可得材料，第 ${CRAFT_STAGES.rare} 关起更易出稀有。第 ${CRAFT_STAGES.egg} 关起拿三星有 ${CRAFT_STAGES.eggChance * 100}% 机会找到彩蛋，永久增加该店 ${Math.round(EGG_BONUS * 100)}% 收入。`),
    h('div', { class: 'craft-shops', onkeydown: navigateButtonGrid }, shops.map(shopCard)),
  ];
}
