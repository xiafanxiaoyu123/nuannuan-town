import { S, bus, save } from '../core/state.js';
import { h } from '../core/util.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { buildQuestProgress } from '../world/build-island-rules.js';
import { BUILD_HOME_DOCK, BUILD_DOCK, BUILD_LOT } from '../world/build-constants.js';
import { isBuildStructure, isBuildRoof } from '../world/yard-building.js';
import { resumeLookout, lookoutProgress, lookoutPlan } from '../shared/build-guide.js';
import { FRUIT } from '../shared/farming.js';
import { lunchRoute } from './build-lunch.js';
import { DECO } from '../shared/furniture.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { cropIco } from '../core/icons.js';
import { decorPlanMap } from './decor-plan-map.js';
import { visitRecycle } from './giant-crop-panel.js';

function islandSurvey(state) {
  const placed = state.buildPlaced;
  const floors = [0, 0, 0, 0];
  let structures = 0;
  for (const item of placed) {
    const index = isBuildRoof(item.id) ? 3 : item.level || 0;
    floors[index]++;
    if (isBuildStructure(item.id)) structures++;
  }
  const inProgress = resumeLookout(placed);
  const step = inProgress && lookoutProgress(inProgress, placed).active;
  const next = step ? '接着搭观景台，下一步是' + step.name
    : !placed.length ? '先用首航建材搭一座双梯观景台，四步就能登高望海。'
    : floors[3] ? '墙、门窗和屋顶围好房间，就能放室内家具。'
    : floors[1] || floors[2] ? '沿楼板边放一圈栏杆，记得给楼梯口留出空位。'
    : '先竖立落地柱，再在上面铺二层楼板。';
  return {
    total: placed.length, floors, structures, next, step,
    tiles: Object.keys(state.buildFloor || {}).length, plans: state.decorLayouts?.build?.filter(Boolean).length || 0,
  };
}

function surveyCard(stats) {
  const sample = !stats.total && !stats.tiles;
  const plan = sample ? { placed: lookoutPlan({ x: 3, z: 1 }).steps.flatMap(step => step.parts) }
    : { placed: S.buildPlaced, floor: S.buildFloor };
  const caption = sample ? '观景台示例' : '岛上实景';
  return h('section', { class: 'build-overview-card' },
    h('figure', {}, decorPlanMap(plan, sample ? { cols: 12, rows: 11 } : BUILD_LOT, { label: caption }), h('figcaption', {}, caption)),
    h('div', {},
      h('div', { class: 'build-overview-top' }, h('b', {}, '海岛蓝图 · 36 × 28 格'), h('span', { class: 'build-overview-pill' }, `已存 ${stats.plans} / 3 套`)),
      h('div', { class: 'build-overview-floors' },
        ['一楼', '二楼', '三楼', '屋顶'].map((name, i) => h('div', { class: 'build-floor-tile' + (stats.floors[i] ? ' is-active' : '') },
          h('b', {}, name), h('span', {}, stats.floors[i] + ' 件')))),
      h('span', {}, `结构 ${stats.structures} · 家具 ${stats.total - stats.structures} · 地砖 ${stats.tiles}`),
      h('div', { class: 'build-overview-next' }, stats.next)));
}

function appleHint(game, quest) {
  if (quest.canAdvance) return '食材齐了。点「装好便当」只取所列数量，其余留在背包。';
  const status = game.homesteadWorld?.getIngredientTarget?.('apple')?.status;
  if (LOCAL_PLAY || !quest.needs.some(n => n.id === 'apple' && n.missing) || !['missing', 'occupied', 'empty'].includes(status))
    return '苹果长在果树田。装便当只取所列数量，其余留在背包。';
  const tree = FRUIT.apple.price;
  const field = status === 'empty' || S.decor.bigplot ? 0 : DECO.bigplot.price;
  const required = field + tree - S.coins;
  const price = field ? `果树田 ${field}、苹果树苗 ${tree}` : `果树田种苹果树苗需 ${tree}`;
  return price + ' 噗灵。' + (required > 0 ? `还差 ${required}，可先打工或卖多余的收成。` : '采摘后，树会继续结果。');
}

function voyagePage(game, quest, go) {
  const lunch = quest.stage === 1;
  const supplies = lunch && h('div', { class: 'build-lunch' }, quest.needs.map(n => {
    const route = n.missing && lunchRoute(game, n);
    return h('div', { class: n.missing ? 'missing' : '' }, h('img', { src: cropIco(n.id), alt: '' }),
      h('span', {}, h('b', {}, n.name), `${n.owned} / ${n.required}`),
      route ? h('button', { type: 'button', class: 'btn sm alt', 'data-build-source': n.id, onclick: click(() => go(n.id)) }, route.text)
        : h('em', {}, n.missing ? '还缺 ' + n.missing : '齐了'));
  }));
  return h('section', { class: 'build-voyage' },
    h('div', { class: 'build-postcard', 'aria-hidden': 'true' }, h('i', {}), h('b', {})),
    h('div', {}, h('strong', { class: 'build-story-step' }, `${Math.min(quest.stage + 1, 3)} / 3 · ${quest.title}`),
      !lunch && h('p', {}, quest.text), supplies,
      lunch ? h('p', { class: 'fine build-apple-hint' }, appleHint(game, quest)) : h('p', { class: 'fine' }, quest.hint)));
}

function restoreFocus(body, selector) {
  if (!selector) return;
  const next = body.querySelector(selector);
  if (next && !next.disabled) next.focus({ preventScroll: true });
  else body.querySelector('button:enabled,summary')?.focus({ preventScroll: true });
}

export function buildIslandPanel(game, opts = {}) {
  const ui = game.ui, identity = S;
  if (!opts.onBack && ui._pendingModalBack) { opts = { ...opts, ...ui._pendingModalBack }; ui._pendingModalBack = null; }
  let modal, pending = false, closed = false;
  const body = h('div', { class: 'build-island-panel' });
  const valid = () => !closed && !pending && body.isConnected && S === identity && !game.busy && !game.town.decor.active;
  const back = selector => () => buildIslandPanel(game, { ...opts, focusSelector: selector });
  const go = (id) => {
    if (!valid()) return;
    const q = buildQuestProgress(S);
    const item = q.needs.find(n => n.id === id && n.missing);
    if (q.action !== 'deliver' || !item) { render(); return; }
    const target = lunchRoute(game, item);
    if (!target) return;
    modal.close(true);
    target.run();
  };
  function edit(mode) {
    if (!valid() || game.town.zone !== 'build') return;
    modal.close(true);
    if (mode === 'workbench') {
      ui.withBack(back('[data-build-workbench]'), opts.workshop ? '海风建造工坊' : '海风工坊岛', () => bus.emit('buildWorkbench'));
      return;
    }
    game.openDecor();
    if (mode === 'guide') ui.buildGuide?.start();
  }
  function recycle() {
    if (!valid()) return;
    modal.close(true);
    visitRecycle(ui, back('[data-build-recycle]'), '航行便当');
  }
  function follow() {
    if (!valid()) return;
    const q = buildQuestProgress(S);
    const island = game.town.zone === 'build';
    S.settings.track = q.unlocked ? 'build-travel' : 'build-island';
    S.settings.questOff = false;
    ui._tempGuide = null;
    save(); bus.emit('quest');
    const destination = island ? '岛屿西岸' : '后院西边';
    ui.toast(!island && !q.canAdvance ? '跟着指引备料，带齐后回码头装盒' : '沿指引前往' + destination + '的小船旁');
    modal.close(true);
  }
  async function advance(q, atIsland, near) {
    if (!valid()) return;
    if (!near) return follow();
    pending = true;
    render('[data-build-quest-action]');
    try { await game.buildIslandAction(atIsland ? 'return' : q.action, () => modal.close(true)); }
    finally {
      pending = false;
      if (!closed && S === identity) render('[data-build-quest-action]');
    }
  }
  function render(focus = '') {
    const q = buildQuestProgress(S), atIsland = game.town.zone === 'build';
    const dock = atIsland ? BUILD_DOCK : BUILD_HOME_DOCK;
    const near = ['home', 'build'].includes(game.town.zone) && Math.hypot(game.town.pos.x - dock.x, game.town.pos.z - dock.z) <= 5;
    const prepping = !atIsland && !q.canAdvance;
    const routeLabel = prepping ? '追踪首航' : '追踪码头位置';
    const stats = islandSurvey(S), guideFirst = !stats.total || !!stats.step;
    const prevScroll = body.scrollTop;
    const isManualOpen = body.querySelector('details.build-manual')?.open ?? atIsland;
    const button = (attr, label, run, primary = false, value = '', disabled = false) => h('button', {
      type: 'button', class: primary ? 'btn' : 'btn alt', ['data-build-' + attr]: value, disabled: pending || disabled,
      onclick: click(e => { if (body.contains(e.currentTarget)) run(); }),
    }, label);
    body.replaceChildren(...[
      h('div', { class: 'build-island-head' },
        h('h2', {}, opts.workshop ? '海风建造工坊' : atIsland ? '海风工坊岛' : q.titleMain),
        h('span', { class: 'build-island-badge' }, q.unlocked ? '免费往返 · ' + stats.total + ' 件' : '首航手账')),
      (atIsland || q.unlocked) ? surveyCard(stats) : voyagePage(game, q, go),
      (S.buildHeightArchive || []).some(a => a.source === 'buildPlaced' && a.blockedStairs > 0) && h('p', { class: 'fine build-migration-note' }, '已收回被楼板或屋顶遮挡的旧楼梯，请留出楼梯口后重新放置。原建筑布局已保留备份。'),
      h('div', { class: 'build-actions', onkeydown: e => navigateButtonGrid(e) },
        prepping && !LOCAL_PLAY && button('recycle', '去回收小铺', recycle),
        prepping && near && button('track-lunch', routeLabel, follow, true),
        atIsland && button('guide', stats.step ? '继续搭看台' : '跟图搭看台', () => edit('guide'), guideFirst),
        atIsland && button('decor', '开始自由建造', () => edit('decor'), !guideFirst),
        atIsland && button('workbench', '打开建造工作台', () => edit('workbench')),
        button('quest-action', near ? (atIsland ? '乘船回后院' : q.actionLabel) : routeLabel,
          () => advance(q, atIsland, near), !atIsland && !(prepping && near), atIsland ? 'return' : q.action, near && !atIsland && !q.canAdvance)),
      h('details', { class: 'build-manual', open: isManualOpen }, h('summary', {}, '建造手册'),
        h('ol', {},
          h('li', {}, '房屋最多三楼：1楼在地面，2楼和3楼由阶梯连接；再往上只盖屋顶，不增加可摆家具的楼层。地面可直接铺地基、楼板。'),
          h('li', {}, '柱、墙和门窗框每段高 1 层，竖直连续接到地面才能承重；三楼的柱墙可承托屋顶。'),
          h('li', {}, '楼板沿连续的四邻格传递支撑，离有效支撑最多 5 格。第 6 格需补落地柱或墙链，斜角、空隙不能传递支撑；悬挑板上的柱墙不会重置距离。'),
          h('li', {}, '墙、门洞、窗墙和栏杆沿格边摆放，可与楼板共存。平屋顶可接楼梯作露台走动，继续搭墙或摆家具需铺楼板承托；斜屋顶不可行走。'),
          h('li', {}, '屋顶里可选双坡尖顶、单坡、外转角和内转角。单坡向一侧升高；向外拐用外转角，凹进去的拐角用内转角，旋转后让相邻斜边的高低方向一致。'),
          h('li', {}, '用墙、窗墙、门洞围成房间，以楼板或屋顶封顶，就能摆放厨房、卫浴和室内家具。楼梯井可连通封闭的上层，栏杆不能代替外墙。'),
          h('li', {}, '移动、旋转、收回、出售和应用方案都会检查整栋建筑；先处理受影响的上层结构，再拆承重部件。'),
          h('li', {}, '可连续放置、撤销、保存 3 套岛屿布局。通过「1楼 / 2楼 / 3楼 / 屋顶」选择摆放位置，使用屋顶显隐方便装修室内。')),
        atIsland && h('button', { type: 'button', class: 'btn alt sm', 'data-build-unstuck': '', onclick: click(() => {
          if (!valid() || game.town.zone !== 'build') return;
          modal.close(true); game.town.setZone('build'); ui.toast('已回到岛上码头，可以重新出发');
        }) }, '走不出来？回到岛上码头')),
    ].filter(Boolean));
    body.scrollTop = prevScroll;
    restoreFocus(body, focus);
  }
  render();
  const off = bus.on('stateReplaced', () => { if (S !== identity) modal?.close(true); });
  modal = ui.modal(body, { ribbon: '海风工坊岛', cls: 'live-modal build-island-modal', onBack: opts.onBack, backLabel: opts.backLabel, onClose: () => { closed = true; off?.(); } });
  if (opts.focusSelector) body.querySelector?.(opts.focusSelector)?.focus?.({ preventScroll: true });
  return modal;
}
