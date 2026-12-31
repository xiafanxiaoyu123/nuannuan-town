// 游乐园外场建造：统一家园式装修建造工作台（SceneryEditor），造轨编辑器与蓝图同步辅助已拆至 park-track-editor.js 与 park-blueprints.js。
import { THREE, cyl, torus, glow, tintClone, disposeSceneResources } from '../../core/kit.js';
import { scratch } from '../../core/kernel.js';
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { S, save } from '../../core/state.js';
import { h } from '../../core/util.js';
import { parkToolLabel } from './park-tool-label.js';
import { ui } from '../../ui/ui.js';
import { sceneryIcon } from '../../core/icons.js';
import { streetQuote } from '../../shared/park-opening.js';
import { TRACK_KINDS, TRACK_RULES } from '../../shared/park-tracks.js';
import {
  SCENERY, SCENERY_THEMES, sceneryOf, themeOf, placementIssue, groundY, PRESTIGE_R, PARK_LAYOUT,
  MOVABLE_RIDE_IDS, PARK_LAYOUT_PRESETS, rideSpot, ridePlacementIssue, RIDE_LIVERIES, isTrigger,
  PATH_STYLES, pathOf, snapPath, ridePathConnected, pathDirOf, dirFromDelta, normalizePathDir,
} from '../../shared/park-scenery.js';
import {
  PARK_RIDE_IDS, parkStar, parkZone, placeScenery, rotateScenery, rideOf,
  bindTrigger, unbindTrigger, placePath, rotatePath, removePath, moveRide, rotateRide, setRideLivery,
  PATH_KINDS, setPathKind, isShellEligible, negativeRadiationAt,
} from '../../shared/seaside-park.js';
import { sceneryMesh, pathTileMesh } from '../../models/park-builds.js';
import { visitorCard } from './park-control.js';
import { overheadCam, switchBuildEditor, ratingBars, groundAt } from './park-track-editor.js';
import {
  PARK_BUILD_BLUEPRINTS, removeSceneryWithSync, autoConnectSceneryPath,
  applyStarterStreetBlueprint, applyLayoutPresetBlueprint,
  renderShellInspector, renderBlueprintSection,
} from './park-blueprints.js';

export { TrackEditor, TRACK_PRESETS, ratingBars } from './park-track-editor.js';

const fmtGridNum = (v) => { const n = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(n) ? String(n) : n.toFixed(1); };
const SCENERY_TAGS = {
  mc_flower: '花坛', mc_lamp: '双球灯', mc_arch: '花拱门', mc_music: '八音盒', mc_statue: '云雕像',
  mm_shell: '蚌花箱', mm_lamp: '水母灯', mm_arch: '水幕门', mm_music: '音响柱', mm_statue: '人鱼像',
  sk_flower: '花丛', sk_lamp: '星座灯', sk_arch: '星月门', sk_music: '八音台', sk_statue: '独角兽',
  pr_barrel: '木桶堆', pr_lamp: '火把灯', pr_arch: '旗廊', pr_music: '水花机', pr_statue: '海怪礁',
  fc_bench: '长椅', fc_canopy: '遮阳廊', fc_lemon: '柠檬水', fc_cotton: '棉花糖', fc_balloon: '气球摊', fc_hedge: '绿篱',
  sh_burger: '汉堡屋', sh_takoyaki: '章鱼烧', sh_icecream: '雪糕车', sh_boba: '奶茶铺', sh_souvenir: '纪念品',
  sv_toilet: '洗手间', sv_firstaid: '医务站', sv_bin: '垃圾桶', sv_atm: '提款机', sv_staffroom: '休息室', sv_cctv: '监控桩',
  tr_fountain: '喷泉', tr_confetti: '礼花筒', tr_bubble: '泡泡机', tr_dolphin: '海豚雕',
};
const pathDirectionLabel = ({ arrow, label }) => parkToolLabel(arrow, '朝' + label.replace(arrow, '').trim());
const getFacing = (ry = 0) => snapPath.facing?.(ry) || { short: '南', label: '↓ 朝南', arrow: '↓', deg: 0 };
const getFootprint = (id, ry = 0) => snapPath.footprint?.(id, ry) || { w: 2, d: 2, label: '2×2格', facing: getFacing(ry) };
const snapGrid = (x, z, step = 0.5) => snapPath.grid ? (step > 0 ? snapPath.grid(x, z, step) : [Math.round((Number(x) || 0) * 10) / 10, Math.round((Number(z) || 0) * 10) / 10]) : [Math.round((Number(x) || 0) * 10) / 10, Math.round((Number(z) || 0) * 10) / 10];

// —— 家园式游乐园建造工作台（统一顶栏 decortop + 底栏 decorbar + 选中胶囊 dfocus + 3D 直接点选/拖拽/连续铺路） ——
export class SceneryEditor {
  constructor(view) {
    this.view = view; this.pick = null; this.pathTool = ''; this.pathDir = 0; this.pathKind = 'normal';
    this.lastPathGrid = null; this.hoverGrid = null; this.gridStep = 0.5; this.cursorGrid = { x: 0, z: 0 };
    this.rideMoveMode = false; this.sceneryMoveMode = false; this.rot = 0; this.sel = -1;
    this.drag = null; this.ghost = null; this.ghostOk = null; this.lastPaintedPath = ''; this.bpOpen = false;
    this.cam = overheadCam(view, 0, -2, 62);
    this.ring = torus(PRESTIGE_R, 0.14, glow('#ffe58a', '#ffbf2e', 0.7, 1.8), 0, 0.42, 0, { rx: Math.PI / 2, cast: false });
    view.scene.add(this.ring);
    this.gridOverlay = pathTileMesh.gridOverlay ? pathTileMesh.gridOverlay(parkZone(S.park)) : null;
    if (this.gridOverlay) view.scene.add(this.gridOverlay);
    this.mountPanel();
    this.setTheme('macaron');
    this.setRide('carousel');
  }
  commitEdit(sfx, toastMsg, toastOpt) {
    save();
    if (sfx) audio.sfx(sfx);
    this.view.rebuildScenery();
    this.refresh();
    if (toastMsg) ui.toast(toastMsg, toastOpt);
  }
  mountPanel() {
    const star = parkStar(S.park);
    this.themeEl = h('select', { class: 'decor-pick', 'aria-label': '景物主题', onchange: (e) => { this.setPathTool(''); this.setRideMove(false); this.setTheme(e.target.value); } },
      SCENERY_THEMES.map((t) => h('option', { value: t.id, disabled: star < t.star ? '' : null }, t.name + (star < t.star ? `（★${t.star} 开放）` : ''))));
    this.catEl = h('div', { class: 'decor-categories hscroll' },
      ...SCENERY_THEMES.map((t) => h('button', {
        type: 'button', class: 'park-cat-btn bento-tile', 'data-scenery-cat': t.id, disabled: star < t.star ? '' : null, 'aria-pressed': 'false',
        onclick: () => {
          if (star < t.star) { ui.toast(`乐园到 ★${t.star} 开放「${t.name}」主题`, { dedupeKey: 'park-lock' }); return; }
          audio.sfx('tab'); this.setPathTool(''); this.setRideMove(false); this.setTheme(t.id);
        },
      }, t.name + (star < t.star ? ` ★${t.star}` : ''))));
    this.pathEl = h('select', { 'aria-label': '铺设游园步道', 'data-path-tool': 'select', onchange: (e) => this.setPathTool(e.target.value) },
      h('option', { value: '' }, '🛤️ 铺步道：关闭'),
      ...PATH_STYLES.map((p) => h('option', { value: p.id }, `🧱 ${p.name}（${p.cost}）`)),
      h('option', { value: 'erase' }, '🧹 拆除步道（退噗灵）'));
    this.pathDirBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-build': 'path-dir', title: '切换地砖引导箭头方向（快捷键 R，或点击已铺地砖顺时针旋转）', onclick: () => this.cyclePathDir(1) }, pathDirectionLabel(pathDirOf(this.pathDir)));
    this.pathKindBtns = PATH_KINDS.map((k) => h('button', {
      type: 'button',
      class: 'park-pathkind-btn bento-tile' + (k.id === 'normal' ? ' on' : ''),
      'data-kind': k.id,
      'aria-pressed': String(k.id === 'normal'),
      title: k.hint,
      onclick: () => this.setPathKindMode(k.id),
    }, k.name));
    this.pathKindBar = h('div', { class: 'park-pathkind-bar hscroll', 'aria-label': '步道通行语义' }, ...this.pathKindBtns);
    this.autoConnectBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-build': 'auto-connect-path', title: '自动将当前游乐设施排队口或选中店铺连通至最近的主干步道', onclick: () => this.autoConnectPath() }, '接通步道');
    this.gridSnapBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile on', 'data-build': 'grid-step', title: '切换家园式网格对齐步长（快捷键 G：0.5m / 1m / 关）', onclick: () => this.toggleGridStep() }, PARK_BUILD_BLUEPRINTS.gridSteps[0].label);
    this.cards = h('div', { class: 'park-scenery-cards list hscroll' });
    this.coinsEl = h('b', { class: 'park-num' });
    this.rideEl = h('select', { 'aria-label': '查看或选址哪个游乐设施', 'data-build': 'ride-select', onchange: (e) => this.setRide(e.target.value) },
      PARK_RIDE_IDS.map((id) => h('option', { value: id }, rideOf(id).name)));
    this.moveRideBtn = h('button', { class: 'btn alt sm bento-tile', 'data-build': 'move-ride', onclick: () => this.setRideMove(!this.rideMoveMode) }, '迁移设施');
    this.rotRideBtn = h('button', { class: 'btn alt sm bento-tile', 'data-build': 'rotate-ride', onclick: () => this.doRotateRide() }, '旋转45°');
    this.liveryEl = h('select', { 'aria-label': '设施涂装光环', 'data-build': 'ride-livery', onchange: (e) => {
      const res = setRideLivery(S, this.ride, e.target.value);
      if (res.ok) this.commitEdit('equip', `已为「${rideOf(this.ride).name}」换装：${res.livery.name}`);
    } }, ...RIDE_LIVERIES.map((l) => h('option', { value: l.id }, `${l.name}（声望+${l.prestige}）`)));
    this.layoutPresetEl = h('select', { 'aria-label': '全园布局蓝图', 'data-build': 'layout-preset', onchange: (e) => {
      const v = e.target.value; e.target.value = '';
      this.confirmLayout(v);
    } }, h('option', { value: '' }, '🗺️ 全园蓝图…'), ...PARK_LAYOUT_PRESETS.map((p) => h('option', { value: p.id }, `${p.name}`)));
    this.camBar = h('div', { class: 'decor-camera-panel park-cam-bar bento-row-card hide' },
      h('button', { type: 'button', class: 'btn alt sm bento-tile', 'aria-label': '俯仰，切换俯视或斜视', onclick: () => { this.cam.togglePitch(); audio.sfx('tab'); } }, parkToolLabel('📐', '俯仰')),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { this.cam.rotate(-Math.PI / 6); audio.sfx('tap'); } }, parkToolLabel('↺', '左转')),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { this.cam.rotate(Math.PI / 6); audio.sfx('tap'); } }, parkToolLabel('↻', '右转')),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { this.cam.zoom(-1); audio.sfx('tap'); } }, parkToolLabel('＋', '拉近')),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { this.cam.zoom(1); audio.sfx('tap'); } }, parkToolLabel('－', '拉远')),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { this.cam.reset(); audio.sfx('pop'); } }, parkToolLabel('🎯', '复位')));
    this.infoEl = h('div', { class: 'park-scenery-info-wrap park-stats-pop hide' });
    this.gridHudEl = h('span', { class: 'park-grid-hud bento-tile', 'data-build': 'grid-hud' });
    this.selEl = h('div', { class: 'park-scenery-sel card bento-row-card hide' });
    this.buildTab = 'scenery'; this.uiCollapsed = false; this.statsOpen = false;
    this.scoreBadgeEl = h('span', { class: 'park-mini-score' }, '声望 0');
    this.tabBtns = PARK_BUILD_BLUEPRINTS.tabs.map(([id, icon, label, title]) => h('button', {
      type: 'button', class: 'park-mode-tab bento-tile' + (id === 'scenery' ? ' on' : ''), 'data-build-tab': id, title, 'aria-label': title, 'aria-pressed': String(id === 'scenery'),
      onclick: () => { audio.sfx('tab'); this.setBuildTab(id); },
    }, parkToolLabel(icon, label)));
    this.statsBtn = h('button', {
      type: 'button', class: 'btn alt sm park-top-mini bento-tile', 'data-build': 'toggle-stats', title: '查看园区声望、美化共鸣与网格详情',
      onclick: () => { this.statsOpen = !this.statsOpen; if (this.statsOpen) this.camBar.classList.add('hide'); audio.sfx('tab'); this.syncBuildModeUI(); },
    }, parkToolLabel('📊', this.scoreBadgeEl));
    this.collapseBtn = h('button', {
      type: 'button', class: 'btn alt sm park-top-mini bento-tile', 'data-build': 'collapse-ui', 'aria-expanded': 'true', title: '收起或展开当前工具栏，全屏查看3D乐园',
      onclick: () => { this.uiCollapsed = !this.uiCollapsed; if (this.uiCollapsed) { this.statsOpen = false; this.camBar.classList.add('hide'); } audio.sfx('tab'); this.syncBuildModeUI(); },
    }, parkToolLabel('▾', '收起'));
    this.rideSubBar = h('div', { class: 'park-scenery-ridebar park-subbar hide', 'data-subbar': 'rides' },
      h('label', {}, '设施', this.rideEl),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-build': 'inspect-ride', onclick: () => this.selectRide(this.ride) }, '收费/参数'),
      this.moveRideBtn, this.rotRideBtn, h('label', {}, '涂装', this.liveryEl), h('label', {}, '蓝图', this.layoutPresetEl));
    this.pathSubBar = h('div', { class: 'park-scenery-ridebar park-subbar hide', 'data-subbar': 'path' },
      h('label', {}, '铺设', this.pathEl), this.pathKindBar, this.pathDirBtn, this.autoConnectBtn, this.gridSnapBtn,
      this.streetBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-build': 'starter-street', onclick: () => {
        if (applyStarterStreetBlueprint(this.view).ok) { this.view.rebuildScenery(); this.refresh(); }
      } }, '一键商业街'));
    this.trackSubBar = h('div', { class: 'park-scenery-ridebar park-subbar hide', 'data-subbar': 'track' },
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => switchBuildEditor(this.view, this, 'flume') }, '建漂流轨'),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => switchBuildEditor(this.view, this, 'coaster') }, '建过山车'),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-build': 'fire-all-triggers', onclick: () => {
        const n = this.view.life.fireAllTriggers(); audio.sfx('fanfare'); ui.toast(`🎇 全园 ${n} 座特技机关与庆典礼花齐射！`);
      } }, '机关齐射'),
      h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { this.statsOpen = false; this.camBar.classList.toggle('hide'); audio.sfx('tab'); this.syncBuildModeUI(); } }, '调整视角'));
    this.blueprintWrap = h('div', { class: 'park-blueprint-drawer hide', 'data-build': 'blueprint-drawer' });
    this.blueprintBtn = h('button', {
      type: 'button',
      class: 'btn alt sm bento-tile',
      'data-build': 'toggle-blueprint',
      'aria-pressed': 'false',
      onclick: () => this.toggleBlueprintDrawer(),
    }, parkToolLabel('📐', '蓝图'));
    this.drawerEl = h('div', { class: 'park-scenery-bar decorbar-park card bento-row-card' },
      h('div', { class: 'decor-filterbar park-filterbar bento-stat-bar' }, this.catEl, this.themeEl, this.blueprintBtn),
      this.blueprintWrap,
      this.cards);
    this.el = h('div', { class: 'park-scenery', 'data-editor': 'scenery' },
      h('div', { class: 'park-build park-scenery-side decortop-park card bento-stat-bar' },
        h('div', { class: 'park-scenery-toprow' },
          h('div', { class: 'park-scenery-titlebox' }, h('h3', {}, '🏡 建造'), h('span', { class: 'park-coins' }, '噗灵 ', this.coinsEl)),
          h('div', { class: 'park-build-tabs hscroll', role: 'tablist', 'aria-label': '建造工具分类' }, ...this.tabBtns),
          h('div', { class: 'park-row park-top-acts' }, this.statsBtn, this.collapseBtn,
            h('button', { class: 'btn sm bento-tile', 'data-build': 'done', onclick: () => this.close() }, '完成'))),
        this.rideSubBar, this.pathSubBar, this.trackSubBar),
      this.infoEl, this.camBar, this.selEl, this.drawerEl);
    this.view.hudEl.append(this.el);
    this.syncBuildModeUI();
  }
  setBuildTab(tab) {
    if (tab === 'path') this.streetBtn.textContent = '建整街 · ' + streetQuote(S.park, this.view.samples).cost;
    this.buildTab = tab; this.uiCollapsed = false; this.statsOpen = false; this.camBar?.classList.add('hide');
    if (tab !== 'rides' && this.rideMoveMode) this.setRideMove(false);
    if (tab !== 'path' && this.pathTool) this.setPathTool('');
    if (tab !== 'scenery' && this.pick) this.choose(this.pick);
    if (!this.selEl.classList.contains('hide')) this.select(-1);
    this.syncBuildModeUI();
  }
  syncBuildModeUI() {
    if (!this.el) return;
    const hasInsp = !this.selEl.classList.contains('hide'), hideTools = this.uiCollapsed || hasInsp;
    this.el.classList.toggle('has-inspector', hasInsp);
    this.el.classList.toggle('is-collapsed', this.uiCollapsed);
    for (const b of this.tabBtns || []) { const on = !this.uiCollapsed && b.dataset.buildTab === this.buildTab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    this.rideSubBar?.classList.toggle('hide', hideTools || this.buildTab !== 'rides');
    this.pathSubBar?.classList.toggle('hide', hideTools || this.buildTab !== 'path');
    this.trackSubBar?.classList.toggle('hide', hideTools || this.buildTab !== 'track');
    this.drawerEl?.classList.toggle('hide', hideTools || this.buildTab !== 'scenery');
    this.infoEl?.classList.toggle('hide', !this.statsOpen || hasInsp);
    this.statsBtn?.classList.toggle('on', this.statsOpen && !hasInsp);
    if (this.collapseBtn) {
      this.collapseBtn.setAttribute('aria-expanded', String(!this.uiCollapsed));
      this.collapseBtn.querySelector('.park-tool-name').textContent = this.uiCollapsed ? '展开' : '收起';
    }
    this.blueprintWrap?.classList.toggle('hide', !this.bpOpen);
    this.cards?.classList.toggle('hide', this.bpOpen);
    this.blueprintBtn?.classList.toggle('on', this.bpOpen);
    this.blueprintBtn?.setAttribute('aria-pressed', String(this.bpOpen));
  }
  toggleBlueprintDrawer(force = !this.bpOpen) {
    this.bpOpen = Boolean(force);
    if (this.bpOpen) {
      renderBlueprintSection(this.blueprintWrap, {
        getAnchor: () => this.cursorGrid,
        onApplied: () => { this.view.rebuildScenery(); this.view.refreshHub(); this.refresh(); },
      });
    }
    this.syncBuildModeUI();
    audio.sfx('tab');
  }
  toggleGridStep() {
    const steps = PARK_BUILD_BLUEPRINTS.gridSteps;
    const next = steps[(steps.findIndex((s) => s.step === this.gridStep) + 1) % steps.length];
    this.gridStep = next.step;
    if (this.gridSnapBtn) {
      this.gridSnapBtn.textContent = next.label;
      this.gridSnapBtn.classList.toggle('on', this.gridStep > 0);
    }
    if (this.gridOverlay) this.gridOverlay.visible = this.gridStep > 0;
    audio.sfx('tap'); this.updateGridHud();
  }
  updateGridHud() {
    if (!this.gridHudEl) return;
    let fp = { w: 1, d: 1 }, facingTxt = '↓ 朝南', gx = this.cursorGrid.x, gz = this.cursorGrid.z;
    if (this.pathTool) {
      facingTxt = this.pathTool === 'erase' ? '🧹 拆除' : pathDirOf(this.pathDir).label;
      if (this.hoverGrid) { gx = this.hoverGrid.x; gz = this.hoverGrid.z; }
    } else if (this.rideMoveMode) {
      fp = getFootprint(this.ride, rideSpot(S.park, this.ride)?.ry || 0); facingTxt = fp.facing.label;
    } else if (this.sel >= 0 && S.park.scenery?.[this.sel]) {
      const [id, sx, sz, ry] = S.park.scenery[this.sel];
      fp = getFootprint(id, ry || 0); facingTxt = fp.facing.label;
      if (!this.sceneryMoveMode) { gx = sx; gz = sz; }
    } else if (this.pick) {
      fp = getFootprint(this.pick, this.rot); facingTxt = fp.facing.label;
    } else {
      fp = getFootprint(this.ride, (PARK_LAYOUT[this.ride] ? rideSpot(S.park, this.ride) : null)?.ry || 0); facingTxt = fp.facing.label;
    }
    this.gridHudEl.textContent = `[格${fmtGridNum(gx)}, ${fmtGridNum(gz)}] · 占地 ${fp.w}×${fp.d}格 · ${facingTxt} · ${this.gridStep > 0 ? `📐${this.gridStep}m` : '📐自由'}`;
  }
  setRideMove(on) {
    if (on && !MOVABLE_RIDE_IDS.includes(this.ride)) { ui.toast('自建长轨道设施请点上方「漂流轨/过山车」调整路线', { dedupeKey: 'park-move' }); this.rideMoveMode = false; }
    else this.rideMoveMode = Boolean(on);
    if (this.rideMoveMode) {
      this.buildTab = 'rides'; this.uiCollapsed = false; this.pick = null; this.pathTool = ''; this.pathEl.value = ''; this.sceneryMoveMode = false;
      this.select(-1); this.syncCards();
    }
    this.moveRideBtn.classList.toggle('on', this.rideMoveMode);
    this.moveRideBtn.textContent = this.rideMoveMode ? '点地面落位…' : '迁移设施';
    this.setGhost(null); this.syncBuildModeUI?.(); this.updateGridHud();
  }
  doRotateRide(step = 1) {
    if (!MOVABLE_RIDE_IDS.includes(this.ride)) { ui.toast('自建长轨道不可整体旋转', { dedupeKey: 'park-move' }); return; }
    const res = rotateRide(S, this.ride, step * (Math.PI / 4));
    if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-move' }); return; }
    const deg = Math.round((res.ry * 180) / Math.PI);
    this.commitEdit('equip', `「${rideOf(this.ride).name}」已旋转至 ${deg}°`, { dedupeKey: 'park-rot' });
    if (this.sel < 0 && this.focusTarget) this.renderRideCard(this.ride);
  }
  setPathTool(tool) {
    this.pathTool = tool;
    this.pathEl.value = tool;
    if (tool) { this.buildTab = 'path'; this.uiCollapsed = false; this.pick = null; this.sceneryMoveMode = false; this.setRideMove(false); this.select(-1); this.syncCards(); }
    this.setGhost(null);
    this.syncBuildModeUI?.();
    this.updateGridHud();
  }
  setPathKindMode(kind) {
    this.pathKind = kind || 'normal';
    for (const b of this.pathKindBtns || []) {
      const on = b.dataset.kind === this.pathKind;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    if (!this.pathTool || this.pathTool === 'erase') {
      this.setPathTool('path_brick');
    } else {
      this.setGhost(null);
      this.updateGridHud();
    }
    audio.sfx('tap');
  }
  cyclePathDir(step = 1, quiet = false) {
    this.pathDir = normalizePathDir(this.pathDir + step);
    const direction = pathDirOf(this.pathDir);
    if (this.pathDirBtn) this.pathDirBtn.replaceChildren(pathDirectionLabel(direction));
    if (this.ghost && this.pathTool) this.ghost.rotation.y = -this.pathDir * (Math.PI / 4);
    this.updateGridHud();
    if (!quiet) { audio.sfx('tap'); ui.toast(`地砖引导箭头方向：${direction.label}`, { dedupeKey: 'park-path-dir' }); }
  }
  setTheme(id) {
    this.theme = id; this.themeEl.value = id;
    if (this.bpOpen) { this.bpOpen = false; this.syncBuildModeUI(); }
    for (const b of this.catEl.querySelectorAll('[data-scenery-cat]')) {
      const on = b.dataset.sceneryCat === id;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    this.cards.replaceChildren(...SCENERY.filter((s) => s.theme === id).map((s) => {
      const fp = getFootprint(s.id, 0);
      const shopTag = s.shop ? (s.shop.price > 0 ? ` · 营收 +${s.shop.price}` : ' · 便民') : ` · 美化 ${s.V}`;
      const title = `${s.name} · 占地 ${fp.w}×${fp.d}格 · ${s.cost} 噗灵${shopTag}`;
      const label = SCENERY_TAGS[s.id] || s.name;
      return h('button', { class: 'park-scenery-card bento-tile', 'data-scenery': s.id, 'data-grid-size': `${fp.w}x${fp.d}`, title, 'aria-label': `${label}，${title}`, onclick: () => { this.setPathTool(''); this.setRideMove(false); this.choose(s.id); } },
        h('span', { class: 'park-card-thumb' }, h('img', { src: sceneryIcon(s.id), alt: '' }), h('span', { class: 'park-card-grid-badge' }, `${fp.w}×${fp.d}`)),
        h('b', { class: 'park-tool-name' }, label),
        h('small', { class: 'price' }, `${s.cost}噗灵`));
    }));
    this.syncCards();
  }
  setRide(id) {
    if (this.ride !== id && this.sel < 0 && this.focusTarget) this.select(-1);
    this.ride = id; this.rideEl.value = id;
    const movable = MOVABLE_RIDE_IDS.includes(id);
    if (!movable && this.rideMoveMode) this.setRideMove(false);
    this.moveRideBtn.setAttribute('aria-disabled', movable ? 'false' : 'true');
    this.rotRideBtn.setAttribute('aria-disabled', movable ? 'false' : 'true');
    if (this.liveryEl) this.liveryEl.value = S.park.ops?.liveries?.[id] || 'default';
    const spot = PARK_LAYOUT[id] ? rideSpot(S.park, id) : null;
    this.ring.visible = !!spot;
    if (spot) this.ring.position.set(spot.at[0], 0.42, spot.at[2]);
    this.refresh();
  }
  refresh() {
    this.coinsEl.textContent = String(S.coins);
    if (this.buildTab === 'path') this.streetBtn.textContent = '建整街 · ' + streetQuote(S.park, this.view.samples).cost;
    const r = this.view.rating(this.ride), p = r.prestige, t = p.theme ? themeOf(p.theme) : null;
    const connected = ridePathConnected(S.park, this.ride, this.view.samples);
    const spot = PARK_LAYOUT[this.ride] ? rideSpot(S.park, this.ride) : null;
    if (spot) this.ring.position.set(spot.at[0], 0.42, spot.at[2]);
    if (this.scoreBadgeEl) this.scoreBadgeEl.textContent = `声望 ${r.prestigePoints}`;
    this.infoEl.replaceChildren(
      h('div', { class: 'park-insp-head' },
        h('b', {}, `📊 园区与当前设施指标（${rideOf(this.ride)?.name || ''}）`),
        h('button', { type: 'button', class: 'park-insp-close bento-tile', 'aria-label': '关闭指标', onclick: () => { this.statsOpen = false; this.syncBuildModeUI(); } }, parkToolLabel('×', '关闭'))),
      h('p', { class: 'park-tip' }, `美化 ${p.score}（排队区 ${r.queueScenery}%）` + (t ? ` · ${t.name}共鸣 +${Math.round(p.bonus * 100)}%` : ' · 同主题凑3种共鸣') + ` · 声望 ${r.prestigePoints}` + (connected ? ' · 🛤️步道已通' : ' · 🛤️可接步道')),
      this.gridHudEl,
      ratingBars(r));
    this.updateGridHud();
  }
  autoConnectPath() {
    const res = autoConnectSceneryPath(this.view, { ride: this.ride, sel: this.sel, pathTool: this.pathTool });
    this.view.rebuildScenery(); this.refresh();
    if (this.sel >= 0) this.select(this.sel);
    ui.toast(res.added ? `🛤️ 已为「${res.label}」自动铺设 ${res.added} 格引导步道！` : `🛤️「${res.label}」已连通主干游园步道`, { dedupeKey: 'park-autoconnect' });
  }
  syncCards() { for (const c of this.cards.children) { const on = c.dataset.scenery === this.pick; c.classList.toggle('on', on); c.classList.toggle('sel', on); } }
  choose(id) {
    this.pick = this.pick === id ? null : id; this.rot = 0; this.sceneryMoveMode = false; this.select(-1);
    this.setGhost(null); this.syncCards(); this.updateGridHud();
  }
  setGhost(ok) {
    const rotVal = this.sceneryMoveMode && this.sel >= 0 ? (S.park.scenery[this.sel]?.[3] || 0) : this.rot;
    const key = this.rideMoveMode ? 'ride:' + this.ride : this.pathTool ? 'path:' + this.pathTool + ':' + this.pathKind + ':' + this.pathDir : this.sceneryMoveMode && this.sel >= 0 ? 'move:' + S.park.scenery[this.sel]?.[0] + ':' + Math.round(rotVal * 100) : this.pick ? this.pick + ':' + Math.round(this.rot * 100) : null;
    if (this.ghost && this.ghostOk === ok && this.ghost.userData.id === key) return;
    if (this.ghost) { this.ghost.removeFromParent(); disposeSceneResources(this.ghost); this.ghost = null; }
    if (!key || ok === null) return;
    if (this.rideMoveMode) {
      const sp = rideSpot(S.park, this.ride), col = ok ? '#4cd97b' : '#ff6b7a', fp = getFootprint(this.ride, sp?.ry || 0);
      const g = new THREE.Group();
      g.add(torus(sp.r, 0.22, glow(col, col, 0.85, 2.4), 0, 0.35, 0, { rx: Math.PI / 2, cast: false }), cyl(0.28, 0.28, 2.6, glow(col, col, 0.75, 2.0), 0, 1.3, sp.r + 0.8, { cast: false }));
      if (pathTileMesh.footprint) g.add(pathTileMesh.footprint(fp.w, fp.d, ok, { showArrow: true, arrowZ: 1, radius: sp.r }));
      g.userData.footprint = fp; this.ghost = g;
    } else {
      const itemId = this.sceneryMoveMode && this.sel >= 0 ? S.park.scenery[this.sel]?.[0] : this.pick;
      const st = this.pathTool && this.pathTool !== 'erase' ? pathOf(this.pathTool) : null;
      const mesh = this.pathTool ? pathTileMesh(this.pathTool === 'erase' ? 'path_brick' : this.pathTool, st?.color, st?.trim, { dir: this.pathDir, kind: this.pathKind, showArrow: this.pathTool !== 'erase' }) : sceneryMesh(itemId);
      this.ghost = tintClone(mesh, ok ? '#8fe3a8' : '#ff7f7f', 0.55);
      if (this.pathTool) {
        if (pathTileMesh.footprint) this.ghost.add(pathTileMesh.footprint(1, 1, ok, { showArrow: this.pathTool !== 'erase', arrowZ: -1 }));
        this.ghost.rotation.y = -this.pathDir * (Math.PI / 4);
        this.ghost.userData.footprint = { w: 1, d: 1, label: '1×1格' };
      } else if (itemId) {
        const fp = getFootprint(itemId, rotVal);
        if (pathTileMesh.footprint) this.ghost.add(pathTileMesh.footprint(fp.w, fp.d, ok, { showArrow: true, arrowZ: 1 }));
        this.ghost.userData.footprint = fp;
      }
    }
    this.ghost.userData.id = key; this.ghostOk = ok;
    this.view.scene.add(this.ghost);
  }
  hover(x, y) {
    const p = groundAt(x, y);
    if (!p) { this.hoverGrid = null; this.setGhost(null); return null; }
    const [hx, hz] = snapPath(p.x, p.z, S.park);
    this.hoverGrid = hx !== null && hz !== null ? { x: hx, z: hz } : null;
    const [sx, sz] = snapGrid(p.x, p.z, this.gridStep);
    p.x = sx; p.z = sz;
    this.cursorGrid = { x: p.x, z: p.z }; this.updateGridHud();
    if (this.rideMoveMode) {
      const issue = ridePlacementIssue(S.park, this.ride, p.x, p.z, this.view.samples);
      this.setGhost(!issue);
      const sp = rideSpot(S.park, this.ride);
      if (this.ghost) { this.ghost.position.set(p.x, Math.max(0.2, groundY(p.x, p.z)), p.z); this.ghost.rotation.y = sp.ry - (PARK_LAYOUT[this.ride]?.ry || 0); }
      return { p, issue };
    }
    if (this.pathTool) {
      const [gx, gz] = snapPath(p.x, p.z, S.park);
      const ok = gx !== null && gz !== null;
      const landOk = ok && groundY(gx, gz, parkZone(S.park)) >= 0.15 && Math.hypot(gx, gz + 2) >= 6.8;
      this.setGhost(ok ? (this.pathTool === 'erase' ? ok : landOk) : null);
      if (this.ghost && ok) { this.ghost.position.set(gx, Math.max(0.2, groundY(gx, gz)), gz); this.ghost.rotation.y = -this.pathDir * (Math.PI / 4); }
      return ok ? { p: { x: gx, z: gz }, issue: null } : null;
    }
    if (this.sceneryMoveMode && this.sel >= 0 && S.park.scenery[this.sel]) {
      const [id, , , ry] = S.park.scenery[this.sel];
      const tempPark = { ...S.park, scenery: S.park.scenery.filter((_, idx) => idx !== this.sel) };
      const issue = placementIssue(tempPark, id, p.x, p.z, this.view.samples);
      this.setGhost(!issue);
      if (this.ghost) { this.ghost.position.set(p.x, groundY(p.x, p.z), p.z); this.ghost.rotation.y = ry || 0; }
      return { p, issue };
    }
    if (!this.pick) { this.setGhost(null); return null; }
    const issue = placementIssue(S.park, this.pick, p.x, p.z, this.view.samples);
    this.setGhost(!issue);
    this.ghost.position.set(p.x, groundY(p.x, p.z), p.z); this.ghost.rotation.y = this.rot;
    return { p, issue };
  }
  positionInspector() {
    const f = this.focusTarget, el = this.selEl;
    if (!f || !el || el.classList.contains('hide') || this.sceneryMoveMode) {
      el?.classList.remove('is-side-focus');
      if (el) el.style.left = el.style.top = '';
      return;
    }
    el.classList.add('is-side-focus');
    const vw = innerWidth || 866, vh = innerHeight || 412, yaw = this.cam.yaw;
    const cy = f.y + Math.min(1.6, Math.max(0.5, f.r * 0.28)), edge = Math.max(1.2, f.r * 0.72);
    const cp = app.project(scratch.v3(0, f.x, cy, f.z), this.view.camera);
    const ep = app.project(scratch.v3(1, f.x + Math.cos(yaw) * edge, cy, f.z - Math.sin(yaw) * edge), this.view.camera);
    const cw = el.offsetWidth || Math.min(288, vw * 0.48), ch = el.offsetHeight || 180;
    const topSafe = Math.max(46, Math.round((this.el?.querySelector('.decortop-park')?.getBoundingClientRect().bottom || 44) + 8));
    const maxL = Math.max(10, vw - cw - 10), minL = Math.min(maxL, Math.round(Math.max(vw * 0.34, cp.x + 26)));
    el.style.left = `${Math.max(minL, Math.min(maxL, Math.round(ep.x + 10)))}px`;
    el.style.top = `${Math.max(topSafe, Math.min(Math.max(topSafe, vh - ch - 10), Math.round(cp.y - ch * 0.5)))}px`;
  }
  selectRide(id) {
    this.sel = -1; this.sceneryMoveMode = false; this.setRide(id);
    const sp = PARK_LAYOUT[id] ? rideSpot(S.park, id) : null, st = !sp ? TRACK_RULES[id]?.station : null;
    const fx = sp ? sp.at[0] : (st?.[0] || 0), fy = sp ? sp.at[1] : (st?.[2] || 0.2), fz = sp ? sp.at[2] : (st?.[1] || 0), fr = sp?.r || 4.8;
    this.focusTarget = { x: fx, y: fy, z: fz, r: fr };
    this.cam.focusLeftThird(fx, fy, fz, fr, sp?.ry || 0);
    this.renderRideCard(id);
  }
  renderRideCard(id) {
    const card = visitorCard.facility({ kind: 'ride', id, onClose: () => this.select(-1) }, this.view, () => { this.refresh(); this.renderRideCard(id); });
    if (!card) return;
    this.selEl.replaceChildren(card);
    this.selEl.classList.remove('hide'); this.selEl.classList.add('on');
    this.syncBuildModeUI?.(); this.positionInspector();
  }
  select(i) {
    this.sel = i;
    if (i < 0 || !S.park.scenery[i]) {
      this.sceneryMoveMode = false; this.focusTarget = null;
      this.cam.restoreSaved(this.rideMoveMode);
      this.selEl.classList.add('hide'); this.selEl.classList.remove('on', 'is-side-focus');
      this.selEl.style.left = this.selEl.style.top = '';
      this.syncBuildModeUI?.(); this.updateGridHud();
      return;
    }
    const [id, sx, sz, ry, bound] = S.park.scenery[i], def = sceneryOf(id), fp = getFootprint(id, ry || 0);
    if (this.sceneryMoveMode) { this.focusTarget = null; this.cam.restoreSaved(true); }
    else {
      const fy = Math.max(0.2, groundY(sx, sz)), fr = Math.max(1.2, def?.r || 1.2);
      this.focusTarget = { x: sx, y: fy, z: sz, r: fr };
      this.cam.focusLeftThird(sx, fy, sz, fr, ry || 0);
    }
    const moveBtn = h('button', { class: 'btn alt sm bento-tile' + (this.sceneryMoveMode ? ' on' : ''), 'data-build': 'move-scenery', onclick: () => {
      this.sceneryMoveMode = !this.sceneryMoveMode; this.setGhost(null); this.select(i);
    } }, this.sceneryMoveMode ? '点地落位' : '移动');
    const rotBtn = h('button', { class: 'btn alt sm bento-tile', 'data-build': 'rotate', onclick: () => {
      rotateScenery(S, i); this.commitEdit('equip'); this.select(i);
    } }, '转向(R)');
    const removeBtn = h('button', { class: 'btn alt sm bento-tile', 'data-build': 'remove', onclick: () => {
      const removedEntry = S.park.scenery?.[i] || null;
      const res = removeSceneryWithSync(this.view, i, removedEntry);
      if (res.ok) { save(); audio.sfx('remove'); ui.toast(`收回「${def.name}」，退还 ${res.refund} 噗灵`, { dedupeKey: 'park-scenery' }); }
      this.select(-1); this.view.rebuildScenery(); this.refresh();
    } }, `收回(${def.cost})`);
    const shopInspector = def?.shop ? visitorCard.facility({ kind: 'scenery', index: i, onClose: () => this.select(-1), extraActions: [moveBtn, rotBtn, removeBtn] }, this.view, () => {
      this.refresh(); this.select(i);
    }) : null;
    const shellHost = isShellEligible(id) ? h('div', { class: 'park-shell-host' }) : null;
    if (shellHost) {
      renderShellInspector(shellHost, i, {
        onUpdated: () => {
          this.view.life?.markHeatDirty?.(sx, sz);
          this.view.rebuildScenery([sx, sz]);
          this.view.refreshHub();
          this.select(i);
        },
      });
    }
    let radTip = null;
    if (id === 'sv_staffroom') {
      const rad = negativeRadiationAt(S.park, sx, sz, this.view.life?.heatRuntime?.() || {});
      const shieldPct = Math.round((rad.shieldAvg || 0) * 100);
      radTip = h('p', { class: 'park-tip', 'data-staffroom-rad': '1' },
        `🌫️ 后勤负向辐射 ${rad.total}（绿篱/外壳已遮挡 ${shieldPct}%）· ` +
        (rad.total <= -10 ? '建议加装 Core & Shell 外壳或围摆绿篱隔断屏遮挡' : '遮挡良好，未干扰周边游客'));
    }
    if (shopInspector) {
      this.selEl.replaceChildren(...[shopInspector, shellHost].filter(Boolean));
    } else {
      this.selEl.replaceChildren(...[
        h('div', { class: 'park-insp-head bento-stat-bar' },
          h('span', { class: 'who' }, h('img', { src: sceneryIcon(id), alt: '' }), h('b', {}, def.name)),
          h('small', { class: 'park-sel-grid-meta' }, `[${fmtGridNum(sx)}, ${fmtGridNum(sz)}] · ${fp.w}×${fp.d}格 · 朝${fp.facing.short}`),
          h('button', { type: 'button', class: 'dfx park-insp-close bento-tile', 'aria-label': '取消选中', onclick: () => this.select(-1) }, parkToolLabel('×', '取消'))),
        isTrigger(id) ? this.bindControls(i, bound) : null,
        radTip,
        shellHost,
        h('div', { class: 'park-row bento-stat-bar' }, moveBtn, rotBtn, removeBtn),
      ].filter(Boolean));
    }
    this.selEl.classList.remove('hide'); this.selEl.classList.add('on');
    this.syncBuildModeUI?.(); this.updateGridHud(); this.positionInspector();
  }
  nudgeSelected(dx, dz, fine = false) {
    const step = fine ? 0.5 : (this.gridStep || 1);
    if (this.sel >= 0 && S.park.scenery?.[this.sel]) {
      const entry = S.park.scenery[this.sel], [id] = entry;
      const nx = Math.round((entry[1] + dx * step) * 10) / 10, nz = Math.round((entry[2] + dz * step) * 10) / 10;
      const tempPark = { ...S.park, scenery: S.park.scenery.filter((_, idx) => idx !== this.sel) };
      const issue = placementIssue(tempPark, id, nx, nz, this.view.samples);
      if (issue) { ui.toast(issue, { dedupeKey: 'park-scenery' }); audio.sfx('error'); return false; }
      entry[1] = nx; entry[2] = nz; this.cursorGrid = { x: nx, z: nz };
      this.commitEdit('tap'); this.select(this.sel);
      return true;
    }
    if (this.rideMoveMode && MOVABLE_RIDE_IDS.includes(this.ride)) {
      const sp = rideSpot(S.park, this.ride);
      const nx = Math.round((sp.at[0] + dx * step) * 10) / 10, nz = Math.round((sp.at[2] + dz * step) * 10) / 10;
      const res = moveRide(S, this.ride, nx, nz, undefined, this.view.samples);
      if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-move' }); audio.sfx('error'); return false; }
      this.cursorGrid = { x: nx, z: nz };
      this.commitEdit('tap');
      return true;
    }
    return false;
  }
  bindControls(i, bound) {
    const tracks = TRACK_KINDS.filter((k) => this.view.tracks[k]);
    const kindEl = h('select', { 'data-bind': 'kind', 'aria-label': '绑哪条轨道' }, tracks.map((k) => h('option', { value: k, selected: bound?.k === k ? '' : null }, TRACK_RULES[k].name)));
    const nodeEl = h('select', { 'data-bind': 'node', 'aria-label': '第几根桩' });
    const fillNodes = () => nodeEl.replaceChildren(...this.view.tracks[kindEl.value].nodes.map((_, n) => h('option', { value: n, selected: bound?.n === n ? '' : null }, `第 ${n} 号桩`)));
    fillNodes(); kindEl.addEventListener('change', fillNodes);
    const delayEl = h('input', { type: 'range', min: 0, max: 2, step: 0.1, value: bound?.d ?? 0.5, 'data-bind': 'delay', 'aria-label': '延迟秒数' });
    const out = h('output', {}, (bound?.d ?? 0.5).toFixed(1) + 's');
    delayEl.addEventListener('input', () => { out.textContent = (+delayEl.value).toFixed(1) + 's'; });
    const apply = () => { const res = bindTrigger(S, i, kindEl.value, +nodeEl.value, +delayEl.value); if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-bind' }); return; } this.commitEdit('equip'); this.select(i); };
    return h('span', { class: 'park-bind bento-stat-bar' }, kindEl, nodeEl, delayEl, out,
      h('button', { class: 'btn sm bento-tile', 'data-build': 'bind', onclick: apply }, bound ? '改绑' : '绑定'),
      bound ? h('button', { class: 'btn alt sm bento-tile', 'data-build': 'unbind', onclick: () => { unbindTrigger(S, i); this.commitEdit(); this.select(i); } }, '解绑') : null,
      h('button', { class: 'btn alt sm bento-tile', 'data-build': 'test-fire', onclick: () => this.view.life.fire(i) }, '试放'));
  }
  hitSceneryIndex(x, y) {
    const meshes = this.view.sceneryMeshes;
    if (meshes?.length) {
      this.view.sceneryRoot.updateMatrixWorld(true);
      let node = app.ray(x, y).intersectObjects(meshes, true)[0]?.object;
      while (node && !meshes.includes(node)) node = node.parent;
      if (node) return meshes.indexOf(node);
    }
    const p = groundAt(x, y);
    if (!p || !S.park.scenery?.length) return -1;
    let bestIdx = -1, bestD = Infinity;
    for (let i = 0; i < S.park.scenery.length; i++) {
      const [id, sx, sz] = S.park.scenery[i];
      const hitR = Math.max(1.0, (sceneryOf(id)?.r || 0.8) + 0.35);
      const d = Math.hypot(p.x - sx, p.z - sz);
      if (d <= hitR && d < bestD) { bestD = d; bestIdx = i; }
    }
    return bestIdx;
  }
  rotatePathTileAt(px, pz, step = 1) {
    const rotRes = rotatePath(S, px, pz, step);
    if (!rotRes.ok) return false;
    this.cyclePathDir(rotRes.dir - this.pathDir, true);
    this.commitEdit('equip', `地砖引导箭头已转为 ${rotRes.dirInfo.arrow} ${rotRes.dirInfo.label}`, { dedupeKey: 'park-path-dir' });
    return true;
  }
  applyPathAt(x, y, isDrag = false) {
    const at = this.hover(x, y);
    if (!at) return;
    if (isDrag && this.lastPathGrid && (at.p.x !== this.lastPathGrid.x || at.p.z !== this.lastPathGrid.z) && this.pathTool !== 'erase') {
      const nextDir = dirFromDelta(at.p.x - this.lastPathGrid.x, at.p.z - this.lastPathGrid.z);
      this.cyclePathDir(nextDir - this.pathDir, true);
      if (S.park.paths?.some(([px, pz]) => px === this.lastPathGrid.x && pz === this.lastPathGrid.z)) {
        placePath(S, this.lastPathGrid.x, this.lastPathGrid.z, this.pathTool, this.pathDir, this.pathKind);
      }
    }
    this.lastPathGrid = { x: at.p.x, z: at.p.z };
    const key = `${at.p.x}:${at.p.z}:${this.pathTool}:${this.pathDir}:${this.pathKind}`;
    if (isDrag && key === this.lastPaintedPath) return;
    this.lastPaintedPath = key;
    if (this.pathTool === 'erase') {
      if (removePath(S, at.p.x, at.p.z).ok) this.commitEdit('remove');
      return;
    }
    const existing = (S.park?.paths || []).find((p) => Math.hypot(p[0] - at.p.x, p[1] - at.p.z) < 0.45);
    const sameKind = existing && (existing[4] || 'normal') === this.pathKind;
    if (!isDrag && existing && existing[2] === this.pathTool && sameKind) { this.rotatePathTileAt(at.p.x, at.p.z, 1); return; }
    let res = placePath(S, at.p.x, at.p.z, this.pathTool, this.pathDir, this.pathKind);
    if (!res.ok && existing && !sameKind) res = setPathKind(S, at.p.x, at.p.z, this.pathKind);
    if (!res.ok) {
      if (!isDrag) { ui.toast(res.message, { dedupeKey: 'park-path' }); audio.sfx('error'); }
      return;
    }
    this.commitEdit('place');
  }
  handlePointerMove(x, y) {
    if (this.drag) {
      if (Math.hypot(x - this.drag.sx, y - this.drag.sy) > 8) this.drag.moved = true;
      if (this.drag.moved) {
        if (this.pathTool) this.applyPathAt(x, y, true);
        else this.cam.pan(x - this.drag.x, y - this.drag.y);
        this.drag.x = x; this.drag.y = y;
      }
    }
    this.hover(x, y);
  }
  handlePointerTap(x, y) {
    if (this.rideMoveMode) {
      const at = this.hover(x, y);
      if (!at) return;
      const res = moveRide(S, this.ride, at.p.x, at.p.z, undefined, this.view.samples);
      if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-move' }); audio.sfx('error'); return; }
      this.commitEdit('place', `已将「${rideOf(this.ride).name}」迁移至 (${res.spot.at[0]}, ${res.spot.at[2]})`, { dedupeKey: 'park-move' });
      return;
    }
    if (this.sceneryMoveMode && this.sel >= 0 && S.park.scenery[this.sel]) {
      const at = this.hover(x, y);
      if (!at) return;
      if (at.issue) { ui.toast(at.issue, { dedupeKey: 'park-scenery' }); audio.sfx('error'); return; }
      S.park.scenery[this.sel][1] = Math.round(at.p.x * 10) / 10;
      S.park.scenery[this.sel][2] = Math.round(at.p.z * 10) / 10;
      this.sceneryMoveMode = false; this.setGhost(null);
      this.commitEdit('place'); this.select(this.sel);
      return;
    }
    if (this.pathTool) { this.applyPathAt(x, y); return; }
    if (this.pick) {
      const at = this.hover(x, y);
      if (!at) return;
      const res = placeScenery(S, this.pick, at.p.x, at.p.z, this.rot, this.view.samples);
      if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-scenery' }); audio.sfx('error'); return; }
      this.commitEdit('place');
      return;
    }
    const hitIdx = this.hitSceneryIndex(x, y);
    if (hitIdx >= 0) { this.select(hitIdx); audio.sfx('tap'); return; }
    if (this.pickRideAt(x, y)) return;
    this.select(-1);
  }
  pickRideAt(x, y) {
    const p = groundAt(x, y);
    if (!p) return false;
    for (const id of MOVABLE_RIDE_IDS) {
      const sp = rideSpot(S.park, id);
      if (Math.hypot(p.x - sp.at[0], p.z - sp.at[2]) <= Math.max(3.2, sp.r * 0.82)) { this.selectRide(id); audio.sfx('tap'); return true; }
    }
    for (const kind of TRACK_KINDS) {
      const [sx, sz] = TRACK_RULES[kind].station, deckX = sx + (kind === 'coaster' ? -2.4 : 2.4);
      if (Math.hypot(p.x - sx, p.z - sz) <= 6.2 || Math.hypot(p.x - deckX, p.z - sz) <= 5.5) { this.selectRide(kind); audio.sfx('tap'); return true; }
    }
    return false;
  }
  pointer(kind, x, y) {
    if (kind === 'down') {
      this.drag = { x, y, sx: x, sy: y, moved: false };
      this.lastPaintedPath = '';
      const at = this.pathTool && this.pathTool !== 'erase' ? this.hover(x, y) : null;
      this.lastPathGrid = at ? { x: at.p.x, z: at.p.z } : null;
      return;
    }
    if (kind === 'move') { this.handlePointerMove(x, y); return; }
    if (kind !== 'up' || !this.drag) return;
    const tap = !this.drag.moved; this.drag = null; this.lastPaintedPath = ''; this.lastPathGrid = null;
    if (tap) this.handlePointerTap(x, y);
  }
  wheel(dy) { this.cam.zoom(dy); }
  handleRotateKey(step) {
    const onPath = this.sel < 0 && this.hoverGrid && (S.park?.paths || []).some((p) => Math.hypot(p[0] - this.hoverGrid.x, p[1] - this.hoverGrid.z) < 0.45);
    if (onPath && this.rotatePathTileAt(this.hoverGrid.x, this.hoverGrid.z, step)) return true;
    if (this.pathTool && this.pathTool !== 'erase') { this.cyclePathDir(step); return true; }
    if (this.sel >= 0 && S.park.scenery[this.sel]) {
      for (let k = 0; k < (step < 0 ? 7 : 1); k++) rotateScenery(S, this.sel);
      this.commitEdit('equip'); this.select(this.sel);
      return true;
    }
    if (this.pick) {
      this.rot = (this.rot + step * (Math.PI / 4) + Math.PI * 2) % (Math.PI * 2);
      if (this.ghost) { this.setGhost(this.ghostOk); if (this.ghost) this.ghost.rotation.y = this.rot; }
      this.updateGridHud();
      return true;
    }
    if (MOVABLE_RIDE_IDS.includes(this.ride)) { this.doRotateRide(step); return true; }
    return false;
  }
  key(e, down) {
    if (!down) return false;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return false;
    if (e.code === 'KeyG') { this.toggleGridStep(); return true; }
    const canNudge = (this.sel >= 0 && Boolean(S.park.scenery?.[this.sel])) || this.rideMoveMode;
    if (canNudge) {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { this.nudgeSelected(0, -1, e.shiftKey); return true; }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { this.nudgeSelected(0, 1, e.shiftKey); return true; }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') { this.nudgeSelected(-1, 0, e.shiftKey); return true; }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') { this.nudgeSelected(1, 0, e.shiftKey); return true; }
    }
    if (e.code === 'KeyR' && this.handleRotateKey(e.shiftKey ? -1 : 1)) return true;
    if (e.code !== 'Escape') return false;
    if (this.rideMoveMode) this.setRideMove(false);
    else if (this.sceneryMoveMode) { this.sceneryMoveMode = false; this.setGhost(null); this.select(this.sel); }
    else if (this.pathTool) this.setPathTool('');
    else if (this.pick) this.choose(this.pick);
    else if (this.sel >= 0 || !this.selEl.classList.contains('hide')) this.select(-1);
    else this.close();
    return true;
  }
  update(dt = 0) { this.cam.apply(dt); if (this.focusTarget && !this.selEl.classList.contains('hide')) this.positionInspector(); }
  async confirmLayout(id) {
    const preset = PARK_LAYOUT_PRESETS.find(p => p.id === id);
    if (!preset || this.view.editor !== this || !this.el.isConnected) return;
    const source = S;
    const before = JSON.stringify(S.park.ops?.layout || {});
    const yes = await ui.confirm('应用「' + preset.name + '」？',
      '会重排全园 ' + MOVABLE_RIDE_IDS.length + ' 项可移动设施。手动调整过的位置和朝向将被覆盖，不能直接撤销。',
      '应用蓝图', { focusCancel: true });
    if (!yes || source !== S || this.view.editor !== this || !this.el.isConnected) return;
    if (before !== JSON.stringify(S.park.ops?.layout || {})) {
      ui.toast('乐园布局已变化，没有覆盖。请重新查看。');
      return;
    }
    const result = applyLayoutPresetBlueprint(this.view, id);
    if (result.ok) this.setRide(this.ride);
    else ui.toast(result.message || '这张布局暂时无法应用。');
  }

  close() {
    this.setGhost(null);
    if (this.gridOverlay) { this.gridOverlay.removeFromParent(); disposeSceneResources(this.gridOverlay); this.gridOverlay = null; }
    this.ring.removeFromParent(); disposeSceneResources(this.ring);
    this.el.remove();
    this.view.closeEditor('scenery');
  }
}
