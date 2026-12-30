import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { ui } from '../ui/ui.js';
import { KR_INGREDIENTS, KR_RECIPES } from '../shared/kitchen-rush-levels.js';
import { focusedOrder } from '../shared/kitchen-rush-service.js';

const STATIONS = {
  board: '切', stove: '灶', sink: '洗', plates: '盘', delivery: '出', trash: '弃',
  ice: '冰', water: '≈', gang: '桥',
};

function station(k, tile) {
  if (tile.fire > 0) return ['fire', '火'];
  if (tile.item?.t === 'ext') return ['ext', '灭'];
  if (tile.kind === 'crate') return ['crate', KR_INGREDIENTS[tile.ing].icon];
  if (tile.kind === 'gang' && k.drift?.apart) return ['water', '≈'];
  if (tile.kind !== 'belt') return [tile.kind, STATIONS[tile.kind] || ''];
  const [x, y] = tile.dir;
  const arrow = x > 0 ? '→' : x < 0 ? '←' : y > 0 ? '↓' : '↑';
  return tile.crossing ? ['crossing', '过' + arrow] : ['belt', arrow];
}

function floorPlan(k) {
  // 使用暂停时的格子，浮桥、变形和传送带反向后都不能沿用开场图。
  const marked = [];
  const cells = k.tiles.map(tile => {
    const [kind, text] = station(k, tile);
    const chefs = k.chefs.flatMap((c, i) => Math.floor(c.x) === tile.c && Math.floor(c.z) === tile.r ? [i + 1] : []);
    const label = chefs.length ? chefs.join('·') : text;
    const spoken = kind === 'crate' ? KR_INGREDIENTS[tile.ing].name : label;
    if (chefs.length || (label && !['belt', 'ice', 'water', 'gang'].includes(kind))) {
      marked.push((chefs.length ? '厨师' : '') + spoken + '在第' + (tile.r + 1) + '行' + (tile.c + 1) + '列');
    }
    return h('span', { 'data-station': kind, 'data-cook': chefs.length ? label : null }, label);
  });
  return h('div', { class: 'kr-plan', role: 'img', 'aria-label': '厨房工位图。' + marked.join('。'),
    style: { '--cols': k.cols } }, ...cells);
}

function route(k) {
  if (k.shift?.done) return '已换位，右边切菜、左边下锅。' + (k.drift?.apart ? '桥已收起，面对对岸抛投。' : '切好再传给搭档。');
  if (k.drift?.apart) return '桥已收起，隔水抛投食材，等靠岸再走。';
  if (k.beltRev) return '履带已换向，按箭头放菜。标「过」的格子可穿行。';
  if (k.level.mapB) return '现在左切右煮，半场后工位对调。';
  return k.level.hint;
}

function goalLines(g) {
  const trial = g.stageTrialStatus(), theme = g.shiftTheme;
  const trialStatus = trial.done ? '已达成' : trial.cur + '/' + trial.target;
  const trialText = trial.title + ' · ' + trialStatus;
  const target = theme ? theme.goal + '。' + theme.label + ' ' + g.shiftCount + '/' + theme.target + '，本关至少 1 星盖章。' : '';
  return [
    h('p', { 'data-kr-trial': trial.id }, h('b', {}, '本关试炼'), trialText),
    theme && h('p', { 'data-kr-theme': theme.id }, h('b', {}, '班次 · ' + theme.name), target),
  ];
}

function showPlan(g) {
  if (!g.playing || ui.modals || !g.localLevel || g.net || g.isCamp) return;
  const k = g.k, ticket = focusedOrder(k);
  const recipe = KR_RECIPES[ticket?.recipe || k.level.recipes[0]];
  const title = (ticket ? '当前单' : '备菜') + ' · ' + recipe.name;
  const leave = h('button', { class: 'btn', 'data-kr-continue': '', onclick: () => panel.close() }, '继续营业');
  const legend = h('small', {}, '1、2 是厨师 · 切菜 / 炉灶 / 盘架 / 出餐口');
  const rule = g.modifier;
  const daily = rule && h('p', { 'data-kr-rule': rule.id }, h('b', {}, '今日 · ' + rule.name), rule.desc);
  const body = h('div', { class: 'kr-route', 'data-kr-map': String(k.level.n) },
    h('div', { class: 'kr-route-left' }, floorPlan(k), legend, h('strong', { 'data-kr-route': '' }, route(k)), daily),
    h('div', { class: 'kr-route-right' },
      h('p', { class: 'kr-route-dish' }, h('b', {}, title), recipe.steps),
      ...goalLines(g), leave));
  audio.sfx('tab');
  const panel = ui.modal(body, { ribbon: '已暂停 · ' + k.level.name, cls: 'kr-route-modal' });
  leave.focus({ preventScroll: true });
}

export function placeKitchenModifier(g) {
  const banner = g.hudEl.querySelector('.modbanner');
  if (!banner || !g.modifier) return;
  // 厨房上方的两行留给订单和操作，开场只用一块说明牌。
  banner.className = 'kr-today';
  g.bonusIntro.append(banner);
}

export function kitchenHeading(g, name, progress) {
  const text = h('span', { role: 'status', class: 'kr-current-text' }, name, progress);
  if (g.isCamp || g.net || !g.localLevel) return h('div', { class: 'kr-current' }, text);
  return h('button', {
    class: 'kr-current', 'data-kr-plan': '', 'aria-haspopup': 'dialog', 'aria-keyshortcuts': 'M',
    title: '暂停看地图、做法和目标（M）',
    onclick: () => showPlan(g),
  }, text, h('span', { class: 'kr-plan-shortcut' }, '地图'));
}
