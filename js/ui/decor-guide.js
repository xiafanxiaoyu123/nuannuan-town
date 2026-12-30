// 以实际落地的构件推进。退出或换档后没有另一套任务进度，下一次从岛上已有石坪识别。
import { h, fmt } from '../core/util.js';
import { S, bus } from '../core/state.js';
import { DECO } from '../data.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { chooseLookout, inspectLookout, commitBuildChange } from '../world/decor/build-guide.js';
import { lookoutPreview } from '../world/decor/build-preview.js';
import { click } from './components/actions.js';

const directions = [['←', -1, 0, '向西'], ['↑', 0, -1, '向北'], ['↓', 0, 1, '向南'], ['→', 1, 0, '向东']];
function action(label, name, run, attrs = {}) {
  return h('button', { type: 'button', class: 'btn alt sm', 'data-lookout': name, ...attrs,
    onclick: click(e => { if (e?.currentTarget?.isConnected !== false) run(); }) }, label);
}

function buildingHint(done, pendingCost) {
  if (pendingCost > 0) {
    const exit = done ? '「完成」或「去木梯前」' : '「完成」';
    return '待付 ' + fmt(pendingCost) + ' 噗灵，点' + exit + '结算。';
  }
  return done ? '到木梯前，试试走上看台。' : '只搭建发光部分，离开后可接着搭。';
}

export function installBuildGuide(ui) {
  const owner = S, decor = ui.game.town.decor;
  const valid = () => S === owner && decor.active && decor.town.zone === 'build' && ui.buildGuide?.decor === decor;
  let plan = null, preview = null, collapsed, refreshing = false;
  const panel = h('section', { class: 'lookout-guide', hidden: true, 'aria-label': '观景台搭建指引' });
  const open = action('搭观景台', 'open', () => plan ? close() : start(), { 'aria-expanded': 'false' });
  const status = h('div', { class: 'lookout-summary' });
  ui.decortop.classList.add('is-island');
  ui.decortop.querySelector('h4').after(status);
  ui.decortop.querySelector('.dup').before(open);
  ui.root.append(panel);

  function close() {
    if (!plan) return;
    plan = null;
    preview?.dispose();
    preview = null;
    if (panel.contains(document.activeElement)) {
      (ui._decorCollapsed ? open : ui.decorToggle).focus({ preventScroll: true });
    }
    panel.hidden = true;
    panel.replaceChildren();
    open.textContent = '搭观景台';
    open.setAttribute('aria-expanded', 'false');
    // 从引导主动退出时恢复原状；点「展开摆件」或选中家具时，以刚展开的工具栏为准。
    if (ui._decorCollapsed) ui.setDecorCollapsed(collapsed);
  }
  function focusSite() {
    // 引导卡在屏幕左侧，切到二层后镜头焦点会上移三米，需要让前景的石坪仍在画面内。
    const cameraX = plan.x + plan.w / 2 - 3.65;
    const cameraZ = plan.z + plan.d / 2 + (decor.buildLevel ? 3.05 : 1.17);
    decor.panBy(cameraX - decor.lot.cols / 2 - decor.pan.x, cameraZ - decor.lot.rows / 2 - decor.cfg.dz - decor.pan.z);
    decor.zoomBy(24 - decor.zoom);
    decor.viewPitch = .84;
    decor.viewYaw = .33;
    decor.town.camSnap = true;
  }
  function start() {
    if (!valid() || plan) return;
    if (decor.pendingMove || decor.furnitureDrag?.active) { ui.toast('先放下手中的摆件，或撤销这次移动'); return; }
    const site = chooseLookout({ x: 8, z: 12 }, 0, true);
    if (!site) { ui.toast('需要一块连续的 6 × 9 空地，先收回一些摆件吧'); return; }
    ui.setDecorTab('furn');
    decor.setCameraMode('place');
    decor.setBuildLevel(0);
    collapsed = !!ui._decorCollapsed;
    ui.setDecorCollapsed(true);
    open.textContent = '自由搭建';
    open.setAttribute('aria-expanded', 'true');
    plan = site;
    preview = lookoutPreview(decor);
    panel.hidden = false;
    focusSite();
    refresh();
    panel.querySelector('[data-lookout="lay"]')?.focus({ preventScroll: true });
  }
  function move(dx, dz, rotate = false) {
    if (!plan || !valid()) return;
    const turn = rotate ? (plan.turn + 1) % 4 : plan.turn;
    const next = chooseLookout({ x: plan.x + dx, z: plan.z + dz }, turn);
    if (!next || turn === plan.turn && (next.x !== plan.x + dx || next.z !== plan.z + dz)) {
      ui.toast('那边没有足够的空地，试试换个方向'); return;
    }
    plan = next;
    focusSite();
    refresh();
  }
  function lay(progress) {
    if (!valid() || !progress.ok) return;
    const result = commitBuildChange(decor, progress.quote, { label: progress.active.name, additions: progress.active.missing });
    if (!result.ok) ui.toast(result.error, { kind: 'warn' });
    refresh();
  }
  function walk() {
    if (!valid() || !plan || !inspectLookout(decor, plan).done) return;
    const { x, z } = plan.approach;
    if (decor.exit() === false) return;
    decor.town.moveTo = { x: decor.lot.x0 + x, z: decor.lot.z0 + z, reach: .5, stuck: 0 };
    ui.toast('走到浅色石坪，顺着木梯上看台。');
  }
  function refresh() {
    if (refreshing || !valid()) return;
    const plane = ui.decorLevelSelect.options[decor.buildLevel]?.textContent || '原有楼层';
    status.textContent = `全岛 ${fmt(S.buildPlaced.length)} 件 · 正在布置${plane}`;
    if (!plan) return;
    if (decor.sel || decor.floorSel || decor.pickupMode || decor.focus || !ui._decorCollapsed) { close(); return; }
    refreshing = true;
    try {
      const current = inspectLookout(decor, plan);
      const previous = panel.contains(document.activeElement) && document.activeElement.dataset.lookout;
      const { done, active, quote, built } = current;
      const level = done || current.next >= 2 ? 1 : 0;
      if (decor.buildLevel !== level) { decor.setBuildLevel(level); focusSite(); }
      const heading = done ? '双梯观景台已落成' : `${current.next + 1} / 4 · ${active.name}`;
      const supply = !done && `${DECO[active.id].name} ×${active.missing.length} · 库存 ${LOCAL_PLAY ? '∞' : S.decor[active.id] || 0}`;
      preview.show(plan, current);
      panel.replaceChildren(...[h('h3', {}, heading),
        h('p', {}, done ? '石坪两端都有木梯。可以在二楼加栏杆，或放一张长椅。' : active.hint),
        !built && h('div', { class: 'lookout-arrows' },
          directions.map(([label, dx, dz, aria]) => action(label, aria, () => move(dx, dz), { 'aria-label': aria + '移一格' })),
          action('转向', 'rotate', () => move(0, 0, true))),
        h('strong', { role: 'status' }, done ? `${built} 件建材 · 结构已检查` : current.error || supply),
        h('div', { class: 'lookout-actions' },
          done ? action('去木梯前', 'walk', walk, { class: 'btn' }) : action(quote?.cost ? `补购并搭建 · ${fmt(quote.cost)}` : '搭建这一步', 'lay', () => lay(current), { class: 'btn', disabled: !current.ok }),
          action('撤销', 'undo', () => { decor.undo(); refresh(); }, { disabled: !decor.canUndo, title: decor.undoLabel })),
        h('small', {}, buildingHint(done, decor.pendingCost))].filter(Boolean));
      if (previous) panel.querySelector(`[data-lookout="${previous}"]:enabled`)?.focus({ preventScroll: true });
    } finally { refreshing = false; }
  }
  const off = bus.on('stateReplaced', close);
  return { decor, start, refresh, dispose() {
    close(); off?.(); panel.remove(); open.remove(); status.remove();
    ui.decortop.classList.remove('is-island');
  } };
}
