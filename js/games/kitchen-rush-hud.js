// 出餐口的彩绘菜单。图形只取本地菜谱，票号和客人留言始终作为文本写入。
import { h } from '../core/util.js';
import { KR_INGREDIENTS } from '../shared/kitchen-rush-levels.js';

const BOWL = '<path d="M5 23c0 11 8 18 19 18s19-7 19-18" fill="#b2dad7" stroke="#42636c" stroke-width="2"/><path d="M6 23c1 9 7 14 15 14s15-4 18-14" fill="#fffdf0"/><ellipse cx="24" cy="22" rx="20" ry="9.8" fill="#fffdf0" stroke="#42636c" stroke-width="2"/>';
const GREENS = '<path d="M20 22Q10 23 11 16Q19 14 20 22M20 22Q18 13 26 14Q25 22 20 22" fill="#73c860" stroke="#348157" stroke-width="1.3"/>';
const SOUPS = {
  tomato_soup: ['#f7643e', '#ad3329', '<path d="M22 23q11-6 12 0q0 4-9 3" fill="none" stroke="#ffe7b4" stroke-width="2.5" stroke-linecap="round"/>' + GREENS],
  onion_soup: ['#fbb44a', '#c77832', '<g fill="#ffeece" stroke="#a86380" stroke-width="1.5"><ellipse cx="28" cy="19" rx="9" ry="4.5"/><ellipse cx="19" cy="24" rx="8" ry="4"/></g><path d="M14 24q6-5 10 0m-2-5q6-5 12 0" fill="none" stroke="#cb9680" stroke-width="1.8"/>'],
  mushroom_soup: ['#dea677', '#a6654f', '<g stroke="#854532" stroke-width="1.5"><path d="M24 18l-2 8q5 3 10 0l-2-8" fill="#fff5ce"/><path d="M18 19a9 8 0 1 1 18 0q-9 4-18 0" fill="#ad613e"/></g><path d="M22 16q1-3 4-3" fill="none" stroke="#ffda99" stroke-width="2.5" stroke-linecap="round"/>'],
};
const SALAD = BOWL + '<path d="M9 24Q4 17 10 14q-1-8 10-4q6-9 12 2q8-4 8 5q4 8-12 11q-15 2-19-4" fill="#7dcc57" stroke="#38825d" stroke-width="2"/><path d="M24 24l4-12m-4 12L14 14m10 10 10-6" stroke="#e3f4a4" stroke-width="2"/><g fill="#fa6445" stroke="#b8402b" stroke-width="1.5"><circle cx="16" cy="19" r="5.5"/><circle cx="31" cy="23" r="5"/></g>';
const RICE = BOWL + '<path d="M8 23q2-10 9-8q7-10 17 0q5 0 6 8q-20 10-32 0" fill="#fffbe8" stroke="#ddbc84"/><path d="M8 19Q23 2 39 12l-4 10q-16-5-23 6z" fill="#ff9164" stroke="#c34c35" stroke-width="2"/><path d="M15 14l4 9m4-12 4 9m4-10 3 9" fill="none" stroke="#ffe7c4" stroke-width="2"/>' + GREENS;

function dishIllustration(recipe) {
  if (recipe.id === 'salad') return SALAD;
  if (!SOUPS[recipe.id]) return RICE;
  const [broth, shadow, garnish] = SOUPS[recipe.id];
  return BOWL + `<ellipse cx="24" cy="22" rx="16.7" ry="7" fill="${shadow}"/><ellipse cx="24" cy="23" rx="16.4" ry="6" fill="${broth}"/>` + garnish;
}

function recipeCue(recipe) {
  const first = recipe.plate[0];
  if (first.startsWith('soup_')) return KR_INGREDIENTS[first.slice(5)].icon + '×3🍲';
  return recipe.id === 'salad' ? '🥬切🍅切' : '🐟切🍚煮';
}

export function kitchenSlip(recipe, number, vip, clock) {
  const dish = h('span', { class: 'kr-dish', 'aria-hidden': 'true', 'data-kr-dish': recipe.id,
    html: `<svg viewBox="0 0 48 44" focusable="false">${dishIllustration(recipe)}</svg>` });
  const plate = h('span', { class: 'kr-order-art' }, dish, h('b', {}, recipe.name));
  const label = h('span', { class: 'kr-ticket-no' }, vip && '👑', number);
  const copy = h('span', { class: 'kr-dish-copy' }, label, h('small', {}, recipeCue(recipe)));
  return [h('span', { class: 'kr-slip-clip', 'aria-hidden': 'true' }), plate, copy, clock];
}

export function kitchenCall({ needs, label }) {
  if (needs.length > 1 && needs.every(n => n.missing === n.amount)) {
    return '取' + needs.map(n => KR_INGREDIENTS[n.id].name).join('、');
  }
  return label.replace(' · ', ' ');
}

const CHEF = '<path d="M7 18V12C-2 8 4 1 10 4Q16-3 22 4C29 1 35 10 25 13V18Z" fill="#fffef6" stroke="#714530" stroke-width="1.5"/><path d="M12 16l-1-6m9 6 1-6" fill="none" stroke="#d9c5a8" stroke-width="2" stroke-linecap="round"/>';
export function chefCallout() {
  return h('span', { class: 'kr-chef-hat', 'aria-hidden': 'true',
    html: `<svg viewBox="0 0 32 20" focusable="false">${CHEF}</svg>` });
}
