// 展示只借用仓库物品，不增减库存，也不保存临时手持状态。
// 第 14 组第 7–10 项：这里同时是「生产结构 / 生产看板 / 卖原料或留原料 / 栽培手记」的入口。
import { h } from '../core/util.js';
import { S, bus, visitLocked } from '../core/state.js';
import { DECO } from '../shared/furniture.js';
import { fieldSelection, matchesFieldSelection, orderedFieldTargets } from '../shared/farming.js';
import { cropMarket } from '../core/crop-sales.js';
import { cropIco, decorIcon, npcIco } from '../core/icons.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';
import { sceneHead, faceSay, foldTip, statTile } from './components/scene-page.js';

// 和背包共用实际场景里的交互位置。点击路标只走到柜台，售卖必须由玩家在小铺确认。
export async function visitRecycle(ui, back, label) {
  const game = ui.game, town = game.town, source = S;
  if (game.busy || visitLocked() || town?.decor?.active) return;
  if (town && town.zone !== 'home') await game.travel('home');
  if (S !== source || visitLocked() || game.town !== town || town?.decor?.active) return;
  const point = town?.inter?.find(p => p.id === 'recycle');
  if (town && (town.zone !== 'home' || !point)) return ui.toast('这次没能走到后院，请稍后再试。');
  if (!town || Math.hypot(town.pos.x - point.x, town.pos.z - point.z) < point.r) {
    ui._tempGuide = null;
    return ui.withBack(back, label, () => ui.recyclePanel());
  }
  ui._tempGuide = {
    x: point.x, z: point.z, zone: 'home', where: '回收小铺', radius: point.r,
    source, track: S.settings.track, manual: true, reach: 1,
  };
  ui.toast('已标出回收小铺，点箭头走到柜台。');
}

function cropQuotes(farm, market) {
  const stored = new Map(market.rows.map(row => [row.id, row]));
  const choices = [...new Set([market.hot, ...stored.keys(), 'wheat', 'strawberry', 'radish'])];
  return choices.filter(Boolean).map(id => farm.marketChoice(id)).filter(Boolean)
    .map(item => ({ ...item, held: stored.get(item.id)?.held || item.reserve }))
    .sort((a, b) => Number(b.highPrice) - Number(a.highPrice) || b.held - a.held || b.stock - a.stock)
    .slice(0, 3).map(item => h('div', { class: 'gcp-market-row', 'data-farm-quote': item.id },
      h('img', { src: cropIco(item.id), alt: '' }),
      h('div', {}, h('b', {}, item.name + ' ×' + item.stock),
        h('div', { class: 'gcp-choice' },
          h('span', { class: item.hotSell >= item.keep ? 'best' : '' }, svg('coin'), `卖 ${item.hotSell} 噗灵`), h('i', {}, ' / '),
          h('span', { class: item.keep > item.hotSell ? 'best' : '' }, svg('chef'), `留 ${item.keep} 噗灵`)),
        h('p', { class: 'fine' }, item.held
          ? `需留 ${item.held} 份 · ${item.stock < item.held ? '还缺 ' + (item.held - item.stock) : '可卖 ' + (item.stock - item.held)} 份`
          : item.detail))));
}

// 看板只持有当前预览。定时刷新可以停用旧目标，不能替玩家换地或触发田边动作。
function fieldGuide(ui, usable, close) {
  const { town, homesteadWorld: world } = ui.game;
  if (!world?.getFieldTargets || !world.visitFarm) return null;
  let selection;
  const status = h('p', { class: 'fine', role: 'status', tabindex: '-1', 'aria-atomic': 'true', 'data-field-status': '' });
  const button = (name, label, step) => h('button', {
    type: 'button', class: step ? 'btn alt' : 'btn gold', ['data-farm-' + name]: '', onclick: click(() => move(step)),
  }, label);
  const previous = button('previous', '上一块', -1);
  const next = button('next', '下一块', 1);
  const visit = button('visit', '去田边', 0);
  const controls = h('div', { class: 'gcp-counts', role: 'group', 'aria-label': '逐块查看田地', onkeydown: navigateButtonGrid }, previous, next, visit);
  const body = h('div', { 'data-farm-guide': '' }, status, controls);

  function scan() {
    const priority = town.farm.priorityFields();
    const from = town.zone === 'home' ? town.pos : null;
    const fields = orderedFieldTargets(world.getFieldTargets(), S, { priority, from });
    const plots = S.placed.filter(entry => entry.id === 'plot' || entry.id === 'bigplot');
    return { fields, priority, plots };
  }

  function indexOf(fields) {
    return fields.findIndex(field => matchesFieldSelection(S, selection, field) &&
      selection.target.action === field.action && selection.target.label === field.label);
  }

  function describe(field, { plots, priority }) {
    const number = plots.findIndex(e => e.gx + ',' + e.gz === field.plotKey) + 1;
    const star = priority.includes(field.plotKey) ? '★ 重点田 · ' : '';
    const action = field.action === 'water' ? field.name + ' · 浇水'
      : field.action === 'harvest' && S.farm[field.plotKey]?.giant ? '收获 · 巨大' + field.name : field.label;
    return star + '第' + number + '块田 · ' + action;
  }

  function show(list) {
    const { fields } = list;
    if (selection === undefined) selection = fieldSelection(S, fields[0]);
    const index = indexOf(fields);
    if (index < 0) selection = null;
    const focused = controls.contains(document.activeElement) ? document.activeElement : null;
    previous.hidden = next.hidden = visit.hidden = !fields.length;
    previous.disabled = index <= 0;
    next.disabled = index === fields.length - 1;
    visit.disabled = index < 0;
    next.textContent = index < 0 ? '查看建议' : '下一块';
    let text;
    if (!fields.length) {
      const empty = list.plots.some(e => !S.farm[e.gx + ',' + e.gz]);
      text = empty ? '噗灵不够买当前种子或树苗，可以换一种再来。' : '目前没有需要收获、浇水或播种的田。';
    } else if (index < 0) {
      text = '田间情况有变，请再选一次。可照料 ' + fields.length + ' 块，建议看看' + describe(fields[0], list) + '。';
    } else {
      text = '可照料 ' + fields.length + ' 块 · ' + describe(fields[index], list);
    }
    if (status.textContent !== text) status.textContent = text;
    if (focused?.disabled || focused?.hidden) status.focus({ preventScroll: true });
  }

  function move(step) {
    if (!usable() || ui.game.busy || ui.game.homesteadWorld !== world) return;
    const list = scan(), index = indexOf(list.fields);
    if (selection && index < 0 || !selection && step !== 1) return show(list);
    const field = list.fields[index + step];
    if (!field) return show(list);
    if (step) {
      selection = fieldSelection(S, field);
      return show(list);
    }
    close();
    void world.visitFarm({ target: field });
  }

  return { body, refresh: () => show(scan()) };
}

export function giantCropPanel(ui, opts = {}) {
  if (!opts.onBack && ui._pendingModalBack) { opts = { ...opts, ...ui._pendingModalBack }; ui._pendingModalBack = null; }
  const farm = ui.game.town.farm, identity = S;
  let modal, closed = false;
  const usable = () => !closed && identity === S && body.isConnected && !visitLocked() && !ui.game.town.decor?.active;
  const close = () => modal?.close(true);
  const guide = fieldGuide(ui, usable, close);
  const stage = farm.stageGoal();
  let board = farm.productionBoard();
  const journal = farm.growJournal();
  const giants = farm.giantIds();
  const banner = h('b', { 'data-farm-hot': '' }, board.hotBanner);
  const counts = h('div', { class: 'gcp-counts' });
  const next = h('p', { class: 'fine' });
  let market = cropMarket();
  const quotes = h('div', { class: 'gcp-quotes' }, cropQuotes(farm, market));
  const showCounts = () => {
    guide?.refresh();
    next.textContent = board.nextText + (board.goal ? ` · 当季 ${board.goal.name} ${board.goal.progress}/${board.goal.target}` : '');
    counts.replaceChildren(statTile('bag', board.ripe, '可收', 'butter'), statTile('drop', board.thirsty, '缺水', 'sky'),
      statTile('plan', board.empty, '空田', 'wood'), statTile('sprout', board.growing, '生长中', 'mint'));
  };
  showCounts();
  const body = h('div', { class: 'home giant-crop-panel' },
    sceneHead({ art: 'farm-day', cls: 'gcp-head', title: h('h2', {}, '今天的田'), sub: banner, side: h('button', {
      class: 'btn sm', 'data-farm-recycle': '', onclick: click(() => {
        if (!usable()) return;
        modal.close(true);
        ui.visitRecycle(() => giantCropPanel(ui, opts), '栽培手记');
      }),
    }, svg('recycle'), '去回收小铺') }),
    h('section', { class: 'gcp-stage bento-stat-bar', 'data-farm-stage': String(stage.stage) },
      h('h3', {}, stage.line),
      faceSay(npcIco('he'), stage.advice, stage.nextText),
      h('div', { class: 'gcp-owned' }, h('span', { class: 'gcp-chip' }, '田 ' + stage.counts.plots), h('span', { class: 'gcp-chip' }, '果树 ' + stage.counts.trees), h('span', { class: 'gcp-chip' }, '巨物 ' + stage.counts.giants))),
    h('section', { class: 'gcp-board bento-stat-bar', 'data-farm-board': '1' },
      h('h3', {}, '田间进度'), counts, next, guide?.body),
    h('section', { class: 'gcp-market', 'data-farm-market': '1' },
      h('h3', {}, '卖原料，还是留原料'),
      quotes, foldTip('按每份估算。', '留料按做成料理后扣除其他配料的基础售价折算，无配方记 0。')),
    h('section', { class: 'gcp-journal', 'data-farm-journal': '1' },
      h('h3', {}, '栽培手记'),
      h('p', {}, journal.line),
      h('p', { class: 'fine' }, journal.photoRoom),
      journal.recent.length ? h('div', { class: 'gcp-log' }, journal.recent.map((entry) => h('div', { class: 'gcp-log-row bento-row-card' },
        h('b', {}, entry.kind === 'giant' ? '巨大作物' : entry.kind === 'seasonGoal' ? '当季目标' : '收获'),
        h('span', {}, ` ${entry.name || entry.crop || ''}${entry.amount ? ` ×${entry.amount}` : ''}`)))) : null),
    h('h2', {}, '把丰收拿在手上'),
    h('p', { class: 'fine' }, giants.length
      ? '巨大作物收在装修仓库里。拿在手上展示不会消耗库存，随时可以收起。'
      : '试着在蜂箱和稻草人旁种下小南瓜或向日葵，巨大化的机会更高。收获后可到这里展示。'),
    giants.length > 0 && h('div', { class: 'grid', onkeydown: e => navigateButtonGrid(e, e.currentTarget) }, giants.map((id, idx) => h('button', {
      type: 'button', class: 'bigcard bento-tile' + (farm.carry === id ? ' sel' : ''), 'data-giant-display': id,
      'aria-pressed': String(farm.carry === id),
      ...(idx === 0 ? { 'data-modal-autofocus': '' } : {}),
      onclick: click(() => {
        if (!usable()) return;
        if (farm.showOff(id, { toggle: false })) modal.close(true);
      }),
    }, h('img', { src: decorIcon(id), alt: '' }), h('b', {}, DECO[id]?.name || id),
    h('p', {}, `仓库 ×${S.decor[id] || 0} · 拿在手上展示`)))));
  const offs = [bus.on('stateReplaced', close), bus.on('reset', close)];
  const refresh = () => {
    if (!usable()) return release();
    board = farm.productionBoard();
    showCounts();
    const latest = cropMarket();
    if (board.hotBanner === banner.textContent && market.key === latest.key) return;
    market = latest;
    banner.textContent = board.hotBanner;
    quotes.replaceChildren(...cropQuotes(farm, market));
  };
  const timer = setInterval(refresh, 1000);
  const release = () => {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    for (const off of offs) off();
  };
  modal = ui.modal(body, { ribbon: '丰收与栽培手记', cls: 'live-modal', onBack: opts.onBack, backLabel: opts.backLabel, onClose: release });
  return modal;
}
