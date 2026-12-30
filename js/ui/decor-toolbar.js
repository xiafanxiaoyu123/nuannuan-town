// 装修工具栏与目录显示；装修规则仍由 game.town.decor 提供。
// 由 ui.js 的具名方法使用 .apply(this, arguments) 调用；不安装原型、不创建单例。
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { S, bus, decorSellPrice } from '../core/state.js';
import { DECOR, DECO, FLOORS } from '../data.js';
import { floorTex } from '../world/decor.js';
import { decorIcon } from '../core/icons.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { SWATCHABLE_IDS, SWATCH_FAMILIES } from '../shared/home-themes.js';
import { roomCollection, roomForZone, trackedRoomSet, suggestRoom } from '../shared/room-resonance.js';
import { priceTag } from './components/price-tag.js';
import { click } from './components/actions.js';
import { installBuildGuide } from './decor-guide.js';
import { refreshDecorImpact } from './decor-beauty.js';
import { refreshDecor as baseRefreshDecor, refreshDecorPreview, refreshDecorCamera, refreshDecorBudget } from './decor-refresh.js';
export { refreshDecorPreview, refreshDecorCamera };

function updateResonanceBar(ui) {
  const decor = ui.game?.town?.decor;
  if (!decor?.active) return;
  const host = ui.decorFilters?.querySelector?.('.decor-filter-top') || ui.decorFilters;
  if (!host) return;
  if (!ui.decorResonancePill) {
    ui.decorResonancePill = h('span', {
      class: 'chip decor-resonance-pill bento-tile',
      role: 'status',
    });
  }
  if (!host.contains(ui.decorResonancePill)) host.append(ui.decorResonancePill);
  if (decor.cfg.freeBuild) {
    const stored = S.decorLayouts?.build?.filter(Boolean).length || 0;
    ui.decorResonancePill.textContent = `岛屿蓝图 ${stored} / 3`;
    ui.decorResonancePill.title = '在「布局方案」里保存当前岛屿，最多保留 3 份';
    return;
  }
  const rooms = roomCollection(S, LOCAL_PLAY).filter(room => room.set.zone === decor.cfg.key);
  const best = rooms.find(room => room.set === trackedRoomSet(S)) || suggestRoom(rooms);
  const pill = ui.decorResonancePill;
  if (!best) {
    const total = rooms.reduce((sum, r) => sum + r.set.bonus, 0);
    pill.textContent = '共鸣 ' + rooms.length + ' 套 · 美化 +' + total;
    pill.title = rooms.map(room => room.set.name).join('、');
    return;
  }
  const { set, pieces, have, done } = best;
  const status = done ? '已集齐' : have + '/' + pieces.length;
  pill.textContent = set.name + ' ' + status + (done ? ' · 美化 +' : ' · 集齐 +') + set.bonus;
  pill.title = pieces.map(piece => piece.def.name + (piece.installed ? ' ✓' : '')).join(' · ');
}

export function refreshDecor() {
  baseRefreshDecor.apply(this, arguments);
  refreshDecorImpact(this, this.game.town?.decor);
  updateResonanceBar(this);
  this.buildGuide?.refresh();
}

export function buildDecorList() {
  this.decortop?.classList.add('bento-stat-bar');
  this.decorFocus?.classList.add('bento-row-card');
  this.decorbar?.classList.add('bento-row-card');
  for (const el of this.decortop?.querySelectorAll?.('button, .chip, .pill') || []) el.classList.add('bento-tile');
  for (const el of this.decorFocus?.querySelectorAll?.('button') || []) el.classList.add('bento-tile');
  for (const el of this.decorbar?.querySelectorAll?.('button, .chip') || []) el.classList.add('bento-tile');
  this.decorSlots = DECOR.map((d) => {
    const cnt = h('span', { class: 'cnt hide' });
    const el = h('button', {
      type: 'button',
      class: 'slot bento-tile',
      'data-decor-id': d.id,
      title: `${d.name} · 美化度 +${d.beauty}${d.indoorOnly ? ' · 仅限室内' : ''}${d.ranchHousing ? ' · 仅家园可安置动物' : ''}${d.desc ? ' · ' + d.desc : ''}`,
      onclick: click(() => this.game.town.decor.select(d.id), 'tab'),
    },
      h('span', { class: 'slot-frame' }, h('img', { alt: '' })),
      cnt,
      h('b', {}, d.name),
      d.dyeReward ? h('span', { class: 'price free' }, '染坊收藏') : priceTag(d.price));
    el._cnt = cnt;
    el._price = el.querySelector('.price');
    el._stock = h('span', { class: 'price free hide' }, '用库存');
    el.append(el._stock);
    el._id = d.id;
    return el;
  });
  this.decorList.append(...this.decorSlots);
  // 只渲染眼前和下一屏的 3D 摆件缩略图。首次打开岛屿时不必先画完整个家具库。
  this.decorIcons?.disconnect();
  if (typeof IntersectionObserver === 'function') {
    this.decorIcons = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !entry.target.isConnected) continue;
        showDecorIcon(entry.target, this.decorIcons);
      }
    }, { root: this.decorList, rootMargin: '0px 250px' });
    for (const slot of this.decorSlots) this.decorIcons.observe(slot);
  }
  this.floorSlots = FLOORS.map((f) => {
    const floorHint = !LOCAL_PLAY && f.mile !== undefined
      ? '家园美化度阶段奖励 · 领取后可铺设'
      : (!LOCAL_PLAY && f.price ? `售价 ${fmt(f.price)} 噗灵 · 点击选择地面材质` : '免费地面材质 · 点击选择铺设');
    const el = h('button', { type: 'button', class: 'slot bento-tile', title: `${f.name} · ${floorHint}`, onclick: click(() => {
      if (!LOCAL_PLAY && f.mile !== undefined && !S.live.miles.includes(f.mile)) { this.toast('这种地面是家园美化度的阶段奖励，去「家园」里领了就能铺'); return; }
      this.game.town.decor.selectFloor(f.id); this.refreshDecor();
    }, 'tab') },
      h('img', { class: 'sw', src: floorTex(f.id).url, alt: '' }), h('b', {}, f.name), !LOCAL_PLAY && f.price ? priceTag(f.price) : h('span', { class: 'price free' }, '免费'));
    el._id = f.id;
    return el;
  });
  this.floorList.append(...this.floorSlots);
}

export function setDecorTab(tab) {
  if(tab==='walls'&&(this.game.town.zone!=='house'||!this.game.town.partitions?.enabled))return this.toast('升级到云朵城堡后，可在屋内搭建隔断');
  this.decorTab=tab;
  this.decorTabs.children[0].classList.toggle('on', tab === 'furn');this.decorTabs.children[0].setAttribute('aria-selected', String(tab === 'furn'));
  this.decorTabs.children[1].classList.toggle('on', tab === 'floor');this.decorTabs.children[1].setAttribute('aria-selected', String(tab === 'floor'));
  this.decorList.classList.toggle('hide', tab !== 'furn');
  this.floorList.classList.toggle('hide', tab !== 'floor');
  this.wallList.classList.toggle('hide',tab!=='walls');this.wallTab.classList.toggle('on',tab==='walls');this.wallTab.setAttribute('aria-selected', String(tab==='walls'));
  const d = this.game.town.decor;
  if (tab === 'floor' && d.cfg.freeBuild) d.setBuildLevel(0);
  d.selectFloor(null);
  this.refreshDecor();
  if (tab === 'walls') this.tutorial('partitions', false, { valid: () => d.active && this.decorTab === 'walls' });
}

export function toggleDecorCameraPanel() {
  const d = this.game.town.decor;
  if (d.cameraMode === 'place') d.setCameraMode('orbit');
  else d.setCameraMode('place');
  // setCameraMode 同步发出 decorCamera，由该事件更新相机控件和提示。
  if (d.cameraMode !== 'place') this.tutorial('decorCamera', false, { valid: () => d.active && d.cameraMode !== 'place' });
}

export function buildWallReplacePanel() {
  const decor = this.game.town.decor, rec = decor.focus;
  if (!rec || !decor.cfg.freeBuild) return;
  let modal;
  const curName = DECO[rec.e.id]?.name || '墙体';
  const lvLabel = `${(Number(rec.e.level) || 0) + 1}楼`;
  const roleTag = { yard_wall: '实墙 · 竖直承重', yard_door: '门洞 · 室内通行', yard_window: '窗墙 · 采光围合' };
  const row = h('div', {
    class: 'row decor-wall-replace-grid bento-row-card',
    onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const btns = [...row.querySelectorAll('button:not([disabled])')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus({ preventScroll: true });
    },
  }, ...['yard_wall', 'yard_door', 'yard_window'].map((id) => {
    const isCurrent = id === rec.e.id;
    return h('button', {
      type: 'button',
      class: `btn alt bento-tile decor-wall-option${isCurrent ? ' is-current' : ''}`,
      disabled: isCurrent,
      'data-build-replace': id,
      title: isCurrent ? `当前已是「${DECO[id].name}」` : `将${lvLabel}的「${curName}」原位替换为「${DECO[id].name}」，保留承重与围合`,
      onclick: click(() => { if (decor.focus !== rec) return modal.close(true); if (decor.replaceBuildWall(id)) modal.close(true); }),
    },
      h('img', { src: decorIcon(id), alt: '' }),
      h('b', {}, DECO[id].name),
      h('span', {}, roleTag[id] || '承重墙段'),
      h('small', {}, isCurrent ? '当前构件' : LOCAL_PLAY ? '免费' : (S.decor[id] || 0) > 0 ? '使用库存' : `${fmt(DECO[id].price)} 噗灵`));
  }));
  const off = bus.on('decorMode', (on) => { if (!on) modal?.close(true); });
  modal = this.modal(h('div', { class: 'decor-wall-replace' },
    h('div', { class: 'decor-wall-replace-head' }, h('h2', {}, '更换墙体')),
    h('p', { class: 'decor-wall-replace-desc' }, `当前选中：${lvLabel}「${curName}」。在原位置换成墙、门洞或窗墙，保留楼板支撑和房间围合。旧构件会收进仓库，完成装修前可以撤销。`),
    row), { ribbon: '建筑连接', onClose: () => off?.() });
  row.querySelector('button:not([disabled])')?.focus?.({ preventScroll: true });
}

// 收起/展开装修底栏：收起时只留顶部把手，画面让给场景；状态在本次游玩内保留
export function setDecorCollapsed(collapsed) {
  const folded = !!collapsed, bar = this.decorbar, toggle = this.decorToggle;
  this._decorCollapsed = folded;
  toggle.setAttribute('aria-expanded', String(!folded));
  toggle.querySelector('.lbl').textContent = folded ? '展开摆件' : '收起摆件';
  // 先把焦点移出即将收起的区块。整块隔离可覆盖重绘后新建的家具、相机和购买按钮。
  if (folded && bar.contains(document.activeElement) && document.activeElement !== toggle) {
    toggle.focus({ preventScroll: true });
  }
  for (const section of bar.children) if (section !== toggle) section.inert = folded;
  bar.classList.toggle('collapsed', folded);
  if (!folded) this.buildGuide?.refresh();
}

export function setDecorFocus(rec) {
  refreshDecorBudget(this, this.game.town.decor);
  refreshDecorImpact(this, this.game.town.decor);
  const hadFocusInside = !rec && this.decorFocus?.contains?.(document.activeElement);
  this.decorFocus.classList.toggle('on', !!rec);
  if (rec && this._decorCollapsed) this.setDecorCollapsed(false); // 家具操作条在底栏里，选中时必须看得到
  this.decorTip.classList.toggle('hide', !!rec);
  if (!rec) {
    if (hadFocusInside) (this.decorbar?.querySelector('.slot.sel:not(.hide), .slot:not(.hide)') || this.decortop?.querySelector('button:not(.hide)'))?.focus?.({ preventScroll: true });
    return;
  }
  const d = DECO[rec.e.id];
  const rotStep = ((Number(rec.e.rot) || 0) % 4 + 4) % 4;
  const rotDeg = rotStep * 90;
  const rotDir = ['正南', '正东', '正北', '正西'][rotStep];
  const [w, dep] = d.size || [1, 1];
  const stockCount = S.decor?.[d.id] || 0;
  this.dfIcon.src = decorIcon(rec.e.id);
  this.dfName.textContent = d.name;
  this.dfName.title = `${d.name} · 占地 ${w}×${dep} 格 · 朝向${rotDir}（${rotDeg}°）`;
  this.dfRot.title = `旋转朝向（快捷键 R · 当前朝${rotDir} ${rotDeg}°）`;
  this.dfRot.setAttribute('aria-label', `旋转（当前朝${rotDir} ${rotDeg}°）`);
  this.dfStore.title = LOCAL_PLAY ? '收回后随时可重摆' :
    `收进仓库暂存（当前库存 ${stockCount} 件）。收回后重摆不再花钱，若要取消本次购买请撤销放置。`;
  this.dfStore.setAttribute('aria-label', '收进仓库 · ' + this.dfStore.title);
  if (this.dfSwatch) {
    const canSwatch = SWATCHABLE_IDS.has(d.id);
    this.dfSwatch.classList.toggle('hide', !canSwatch);
    if (canSwatch) {
      const curIdx = Number(rec.e.swatch) || 0;
      const fam = SWATCH_FAMILIES[curIdx] || SWATCH_FAMILIES[0];
      const nextFam = SWATCH_FAMILIES[(curIdx + 1) % SWATCH_FAMILIES.length] || SWATCH_FAMILIES[0];
      this.dfSwatch.textContent = `换色·${fam.name}`;
      this.dfSwatch.title = `当前配色：${fam.name} · 点击切换为「${nextFam.name}」（共 ${SWATCH_FAMILIES.length} 款色系）`;
      this.dfSwatch.setAttribute('aria-label', `换色·${fam.name}（点击切换为${nextFam.name}）`);
    }
  }
  const canReplace = !!(this.game.town.decor.cfg.freeBuild && ['yard_wall','yard_door','yard_window'].includes(d.id));
  this.dfReplace.classList.toggle('hide', !canReplace);
  if (canReplace) {
    this.dfReplace.title = '在原位置替换为实墙、门洞或窗墙（保留楼板承重与房间围合）';
  }
  const sellPrice = decorSellPrice(d.id);
  this.dfSell.replaceChildren(LOCAL_PLAY ? h('span', {}, '移除') : priceTag(sellPrice));
  this.dfSellAction.title = LOCAL_PLAY
    ? `移除「${d.name}」并结束之前的操作，不能撤销。试玩可免费再摆。`
    : `出售「${d.name}」获得 ${fmt(sellPrice)} 噗灵，同时结算待扣家具，不能撤销。若想保留请收进仓库。`;
  this.dfSellAction.setAttribute('aria-label', this.dfSellAction.title);
  if (this.decorFocus?.contains?.(document.activeElement) && document.activeElement?.classList?.contains('hide')) {
    this.decorFocus.querySelector('button:not(.hide):not([disabled])')?.focus?.({ preventScroll: true });
  }
}

function showDecorIcon(slot, observer) {
  const image = slot.querySelector('img');
  if (!image.src) image.src = decorIcon(slot._id);
  observer?.unobserve(slot);
}

export function setDecorMode(on) {
  this.buildGuide?.dispose();
  this.buildGuide = null;
  if (on && !this.decorIcons) for (const el of this.decorSlots) showDecorIcon(el);
  if (on) {
    // 屋里只列室内家具，后院只列庭院装饰
    const indoor = !!this.game.town.decor.cfg.indoor;
    this.decorIndoor = indoor;
    const island = this.game.town.decor.cfg.freeBuild;
    this.decorCategory = island ? 'foundation' : roomForZone(S, this.game.town.zone) ? 'room' : 'all';
    this.decorOwnedOnly = false;
    this.decorSearch = '';
    if (this.decorSearchInput) this.decorSearchInput.value = '';
    this.decorSet = 'all';
    this.decorKind = 'all';
    if (this.decorSetSelect) this.decorSetSelect.value = 'all';
    if (this.decorKindSelect) this.decorKindSelect.value = 'all';
    for (const el of this.decorSlots) {
      const both = DECO[el._id].indoor === 'both';
      el.classList.toggle('hide', (!both && !!DECO[el._id].indoor !== indoor) || (!LOCAL_PLAY && !!DECO[el._id].only && !(S.decor[el._id] > 0)));
    }
    this.decortop.querySelector('h4').textContent = this.game.town.decor.cfg.freeBuild ? '搭建海风工坊岛' : indoor ? '布置小屋' : '布置后院';
    this.decortop.querySelector('.dup').classList.toggle('hide', !!this.game.town.decor.cfg.freeBuild);
    if (island) this.buildGuide = installBuildGuide(this);
    this.decorbar.classList.remove('more-open');
    this.decorMoreBtn?.classList.remove('on');
    this.decorMoreBtn?.setAttribute('aria-expanded', 'false');
    this.setDecorTab('furn');
  }
  const hadDecorFocus = !on && (this.decorbar?.contains?.(document.activeElement) || this.decortop?.contains?.(document.activeElement)), hadHudFocus = on && this.hud?.contains?.(document.activeElement);
  this.decorbar.classList.toggle('on', on);
  this.decortop.classList.toggle('on', on);
  this.showHUD(!on);
  this.refreshDecor();
  const suggested = on && !this._decorCollapsed && this.decorList.querySelector('.slot.is-suggested:not(.hide)');
  if (suggested) {
    showDecorIcon(suggested, this.decorIcons);
    suggested.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  this.refreshBeauty();
  if (this.modals) return;
  if (on && hadHudFocus) {
    const target = this._decorCollapsed ? this.decorToggle : this.decorTabs?.querySelector('button.on:not(.hide)');
    (target || this.decortop.querySelector('button:not(.hide)'))?.focus({ preventScroll: true });
  } else if (!on && hadDecorFocus && !this.decorBtn?.disabled) {
    this.decorBtn?.focus({ preventScroll: true });
  }
}
