// 装修栏的同步呈现职责；只读取当前业务状态，不保存库存或经济快照。
// 选择、交易、历史、区域和模式变化仍走完整刷新；预览/相机只更新相应展示。
import { furnitureFilter } from './decor-search.js';
import { decorKindOf } from '../shared/furniture-sets.js';
import { roomForZone, roomPlacements } from '../shared/room-resonance.js';
import { fmt } from '../core/util.js';
import { S } from '../core/state.js';
import { DECO, FLOORS } from '../data.js';
import { isYardStructure, isBuildRoof, MAX_BUILD_SPAN } from '../world/yard-building.js';
import { BUILD_SLOPED_ROOF_IDS } from '../world/build-roof-profiles.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { setText, setProperty, setAttribute, setClass } from './components/presentation.js';

function refreshHistoryState(ui, decor) {
  if (ui.decorUndo && ui.game.town?.decor) {
    const d = ui.game.town.decor;
    const hadFocus = document.activeElement === ui.decorUndo;
    setProperty(ui.decorUndo, 'disabled', !d.canUndo);
    setProperty(ui.decorUndo, 'title', d.undoLabel ? '撤销：' + d.undoLabel : '没有可撤销的操作');
    if (hadFocus && !d.canUndo) (ui.decorbar?.querySelector('.slot.sel:not(.hide), .slot:not(.hide)') || ui.decortop?.querySelector('button:not(.hide):not([disabled])'))?.focus?.({ preventScroll: true });
  }
}

function refreshFilters(ui, decor) {
  if (ui.decorFilters && decor) {
    const indoor = !!decor.cfg.indoor;
    const available = decor.cfg.freeBuild ? ['all', 'foundation', 'wall', 'roof', 'garden', 'ranch', 'home', 'kitchen', 'bathroom'] : indoor ? ['all', 'home', 'kitchen', 'bathroom'] : ['all', 'garden', 'ranch'];
    if (roomForZone(S, decor.cfg.key)) available.push('room');
    if (!available.includes(ui.decorCategory)) ui.decorCategory = 'all';
    setClass(ui.decorFilters, 'hide', ui.decorTab !== 'furn');
    for (const button of ui.decorCategories.children) {
      setClass(button, 'hide', !available.includes(button.dataset.decorCategory));
      setAttribute(button, 'aria-pressed', String(ui.decorCategory === button.dataset.decorCategory));
    }
    if (ui.decorCatSelect) {
      for (const opt of ui.decorCatSelect.options) setProperty(opt, 'hidden', !available.includes(opt.value));
      setProperty(ui.decorCatSelect, 'value', ui.decorCategory);
    }
    if (ui.decorOwnedBtn) {
      setAttribute(ui.decorOwnedBtn, 'aria-pressed', String(!!ui.decorOwnedOnly));
      setClass(ui.decorOwnedBtn, 'on', !!ui.decorOwnedOnly);
    }
    setClass(ui.decorLevelLabel, 'hide', !decor.cfg.freeBuild);
    setProperty(ui.decorLevelSelect, 'value', String(decor.buildLevel || 0));
  }
}

function refreshCameraControls(ui, decor) {
  if (ui.decorRoofs) {
    setClass(ui.decorRoofs, 'hide', !decor?.cfg?.freeBuild);
    setText(ui.decorRoofs, ui.game.town?.buildRoofsHidden ? '显示屋顶' : '隐藏屋顶');
    setAttribute(ui.decorRoofs, 'aria-pressed', String(!!ui.game.town?.buildRoofsHidden));
  }
  if (ui.decorCameraPanel && decor) {
    const adjusting = decor.cameraMode !== 'place';
    const hadCameraFocus = !adjusting && ui.decorCameraPanel?.contains?.(document.activeElement);
    setClass(ui.decorCameraPanel, 'hide', !adjusting);
    if (ui.decorbar) setClass(ui.decorbar, 'camera-adjusting', adjusting);
    const palette = ui.decorbar?.querySelector(':scope > .card:last-child');
    if (palette) setClass(palette, 'hide', adjusting);
    if (ui.decorCamera) { setClass(ui.decorCamera, 'on', adjusting); setAttribute(ui.decorCamera, 'aria-pressed', String(adjusting)); setAttribute(ui.decorCamera, 'aria-expanded', String(adjusting)); }
    for (const button of ui.decorCameraPanel.querySelectorAll('[data-decor-camera]')) {
      const id = button.dataset.decorCamera;
      if (id === 'orbit' || id === 'pan') setAttribute(button, 'aria-pressed', String(decor.cameraMode === id));
      if (id === 'top') { setText(button, decor.viewPitch > 1.18 ? '斜视' : '俯视'); setAttribute(button, 'aria-pressed', String(decor.viewPitch > 1.18)); }
    }
    if (hadCameraFocus) ui.decorCamera?.focus?.({ preventScroll: true });
  }
}

function refreshWallTools(ui, decor) {
  if (ui.wallTab) {
    setProperty(ui.wallTab, 'hidden', ui.game.town?.zone !== 'house');
    setProperty(ui.wallTab, 'disabled', !ui.game.town?.partitions?.enabled);
    setText(ui.wallTab, ui.wallTab.disabled ? '隔断 · 最高级解锁' : '隔断');
  }
  for (const b of ui.wallButtons || []) { setClass(b, 'sel', decor?.wallSel === b.dataset.wallTool); setAttribute(b, 'aria-pressed', String(decor?.wallSel === b.dataset.wallTool)); }
}

function furnitureNote(decor, available) {
  const def = DECO[decor.sel], stock = S.decor?.[decor.sel] || 0;
  if (!def) return null;
  const [w, d] = def.size || [1, 1];
  const title = def.name + ' · ' + w + '×' + d;
  if (decor.pendingMove?.moveId === decor.sel) return [title, '正在移动 · 不另扣款'];
  if (LOCAL_PLAY) return [title, '免费放置 · 不限件数'];
  if (stock > 0) return [title, '库存 ' + fmt(stock) + ' 件 · 优先使用'];
  if (def.only) return [title, '限定摆件 · 已无库存', true];
  if (!def.price) return [title, '免费放置'];
  const price = '每件 ' + fmt(def.price);
  if (available < def.price) return [title, price + ' · 还差 ' + fmt(def.price - available), true];
  return [title, price + ' · 还能买 ' + fmt(Math.floor(available / def.price)) + ' 件'];
}

function recentPurchase(decor) {
  const edit = decor.history?.at(-1);
  const id = edit?.placements?.at(-1)?.id;
  if (id && edit.deferredCost > 0) return ['已放置 ' + DECO[id].name, '撤销这一步即可取消购买'];
  if (!edit || id || !edit.delta) return null;
  const keys = Object.keys(edit.delta);
  if (keys.length !== 1 || edit.delta[keys[0]] !== 1) return null;
  return ['已收回 ' + DECO[keys[0]].name, '待付不变 · 可免费重摆'];
}

function selectionNote(decor, pending, available, tab) {
  if (decor.focus) {
    const id = decor.focus.e.id, name = DECO[id]?.name;
    if (LOCAL_PLAY) return [name, '试玩可免费重摆'];
    return [name + ' · 库存 ' + fmt(S.decor?.[id] || 0),
      pending ? '收回不减待付 · 卖出即结算' : '收回后可免费重摆'];
  }
  if (decor.sel) return furnitureNote(decor, available);
  if (decor.floorSel) {
    const floor = FLOORS.find(f => f.id === decor.floorSel);
    if (!floor) return null;
    if (floor.erase || LOCAL_PLAY || !floor.price) return [floor.name, floor.erase ? '擦除不退费' : '免费铺设'];
    const short = floor.price - available;
    return [floor.name, '每格即扣 ' + fmt(floor.price) + (short > 0 ? ' · 还差 ' + fmt(short) : ''), short > 0];
  }
  if (decor.wallSel) return ['室内隔断', '免费搭建 · ' + (S.wallsIn || []).length + ' / 240 段'];
  return pending && tab === 'furn' && !decor.pickupMode ? recentPurchase(decor) : null;
}

// 已铺地面从余额立即扣除，待扣只来自尚未结算的家具。仓库变化不能用于反推欠款。
export function refreshDecorBudget(ui, decor) {
  if (!decor?.active || !ui.decorBudget) return;
  const pending = LOCAL_PLAY ? 0 : Math.max(0, Math.round(decor.pendingCost || 0));
  const available = S.coins - pending;
  if (!LOCAL_PLAY) {
    const [wallet, payable, free] = ui.decorBudget.children;
    setText(wallet.lastElementChild, fmt(S.coins));
    setText(payable.lastElementChild, fmt(pending));
    setText(free.firstElementChild, available < 0 ? '还差' : '可用');
    setText(free.lastElementChild, fmt(Math.abs(available)));
    setClass(payable, 'is-pending', pending > 0);
    setClass(free, 'is-short', available < 0);
    setProperty(ui.decorBudget, 'title', '家具完成时扣 ' + fmt(pending) + ' 噗灵。收回仍计费，取消购买请用撤销。');
  }
  const note = selectionNote(decor, pending, available, ui.decorTab);
  setProperty(ui.decorInfo, 'hidden', !note);
  setText(ui.decorItem, note?.[0] || '');
  setText(ui.decorNote, note?.[1] || '');
  setClass(ui.decorInfo, 'is-short', !!note?.[2]);
}

function buildGuide(decor, category) {
  if (decor.placementError) return decor.placementError;
  if (decor.sel === 'yard_slab' || isBuildRoof(decor.sel)) {
    const distance = decor.supportDistance || 0;
    const label = isBuildRoof(decor.sel) ? '屋顶' : '楼板';
    const support = `本块${label}最远支撑 ${distance}/${MAX_BUILD_SPAN} 格`;
    if (distance === MAX_BUILD_SPAN) return support + ' · 可放，再向外搭前先补支撑';
    if (distance === MAX_BUILD_SPAN - 1) return support + ' · 接近上限';
    if (BUILD_SLOPED_ROOF_IDS.includes(decor.sel)) return support + ' · 旋转对齐坡面';
    return support + (decor.snapJoined ? ' · 已对齐' : ' · 沿共边传力');
  }
  if (['home', 'kitchen', 'bathroom'].includes(category)) return '室内家具需墙、门窗围合，以楼板或屋顶封顶。楼梯井可连通封闭的上层。';
  return (decor.snapJoined ? '已对齐 · ' : '') + `楼板悬挑最多 ${MAX_BUILD_SPAN} 格 · 从地面连续接柱或墙`;
}

function refreshHint(ui, decor) {
  refreshDecorBudget(ui, decor);
  if (ui.decorTip) {
    let hideTip = !!decor?.focus;
    const wallTips = { wall:'按住拖出整面墙 · 松手放下 · 旋转换方向', door:'拖到格线上松手放门 · 保留通道', move:'按住直墙或门洞拖到新位置 · 松手确认', erase:'点选墙段或门洞拆除，可撤销' };
    const pending = LOCAL_PLAY ? 0 : decor?.pendingCost || 0;
    const bill = pending ? ` · 待结算家具 ${fmt(pending)} 噗灵（完成装修时统一扣除）` : '';
    let tip = ui.decorTab==='walls' ? `免费搭建 · ${(S.wallsIn||[]).length}/240 段 · ${decor?.wallStatus || wallTips[decor?.wallSel] || '选择实墙或门洞 · 双格门洞供人物通行'}` : decor?.pickupMode ? '按住家具直接拖动 · 轻点可旋转、收起或卖掉' + bill : decor?.continuous ? '连续放置已开启 · 关闭后每次只放一件' + bill : '按住已摆家具可直接拖动 · 选物品后点格子放置' + bill;
    const building = ui.decorTab === 'furn' && decor?.cfg?.freeBuild && decor.cameraMode === 'place';
    const needsHelp = building && decor.sel && !decor.furnitureDrag?.active &&
      (decor.placementError || ((decor.sel === 'yard_slab' || isBuildRoof(decor.sel)) && decor.supportDistance >= MAX_BUILD_SPAN - 1));
    setClass(ui.decorTip, 'is-structure', !!needsHelp);
    setClass(ui.decorTip, 'is-invalid', !!needsHelp && !!decor.placementError);
    setAttribute(ui.decorTip, 'aria-live', needsHelp ? 'polite' : 'off');
    if (building) tip = buildGuide(decor, ui.decorCategory) + (needsHelp ? '' : bill);
    if (decor?.furnitureDrag?.active) {
      hideTip = false;
      tip = (decor.furnitureDrag.ok ? '松手确认移动 · Esc 或撤销取消' : '这里放不下 · 松手会回到原位') + bill;
    }
    if (decor?.cameraMode !== 'place') {
      hideTip = false;
      tip = (decor.cameraMode === 'pan' ? '拖动画面平移' : '拖动画面旋转') + ' · 双指 / 滚轮缩放 · 完成视角后继续摆放';
    }
    setClass(ui.decorTip, 'hide', hideTip);
    setText(ui.decorTip, tip);
  }
}

function refreshRepeatTools(ui, decor) {
  if (ui.decorRepeat) {
    setText(ui.decorRepeat, decor?.continuous ? '连续放置：开' : '连续放置：关');
    setAttribute(ui.decorRepeat, 'aria-pressed', String(!!decor?.continuous));
    setAttribute(ui.decorPickup, 'aria-pressed', String(!!decor?.pickupMode));
  }
}

function refreshFurnitureCatalog(ui, decor) {
  const sel = decor ? decor.sel : null;
  const hint = ui.tracked?.decorHint;
  const suggest = hint && hint.zone === decor?.cfg?.key && !decor.history?.length;
  const set = ui.decorCategory === 'room' ? roomForZone(S, decor?.cfg?.key) : null;
  const installed = set && roomPlacements(S)[set.zone];
  setClass(ui.decorList, 'room-items', !!set);
  const filter = furnitureFilter(ui);
  const available = S.coins - (decor?.pendingCost || 0);
  setClass(ui.decorList, 'searching', !!ui.decorSearch);
  const hadListFocus = ui.decorList?.contains?.(document.activeElement);
  for (const el of ui.decorSlots) {
    const n = S.decor[el._id] || 0;
    setText(el._cnt, LOCAL_PLAY ? '∞' : n);
    setClass(el._cnt, 'hide', !LOCAL_PLAY && !n);
    setClass(el, 'sel', el._id === sel);
    setClass(el, 'is-furnished', !!installed?.has(el._id));
    setClass(el, 'is-suggested', !!suggest && hint.id === el._id);
    setAttribute(el, 'aria-pressed', String(el._id === sel));
    const deficit = LOCAL_PLAY || n ? 0 : Math.max(0, DECO[el._id].price - available);
    setClass(el, 'over-budget', deficit > 0);
    setAttribute(el._price, 'data-shortfall', deficit ? '还差 ' + fmt(deficit) : '');
    setClass(el._price, 'hide', !LOCAL_PLAY && n > 0);
    setClass(el._stock, 'hide', LOCAL_PLAY || n <= 0);
    if (LOCAL_PLAY) setText(el._price, '免费');
    const def = DECO[el._id], indoor = !!decor?.cfg?.indoor, both = def.indoor === 'both';
    const category = isYardStructure(el._id) ? def.category : def.category || (def.indoor === true ? 'home' : 'garden');
    const invalidZone = decor?.cfg?.freeBuild ? ['plot', 'bigplot', 'pond'].includes(el._id) : isYardStructure(el._id) || (!both && !!def.indoor !== indoor);
    const notOwned = !LOCAL_PLAY && !!ui.decorOwnedOnly && !(n > 0);
    const outside = set ? !set.items.includes(el._id) : ui.decorCategory !== 'all' && category !== ui.decorCategory;
    const otherSet = ui.decorSet && ui.decorSet !== 'all' && def.set !== ui.decorSet;
    const otherKind = ui.decorKind && ui.decorKind !== 'all' && decorKindOf(def) !== ui.decorKind;
    const locked = !LOCAL_PLAY && !!def.only && !n;
    setClass(el, 'hide', locked || !filter.accepts(def, invalidZone, outside || otherSet || otherKind, notOwned));
  }
  filter.finish();
  if (hadListFocus && document.activeElement?.classList?.contains('hide')) {
    (ui.decorList?.querySelector('button.slot.sel:not(.hide), button.slot:not(.hide), .decor-empty:not(.hide)') || ui.decorSearchInput || ui.decorCategories?.querySelector('button:not(.hide)'))?.focus?.({ preventScroll: true });
  }
}

function refreshFloorCatalog(ui, decor) {
  const fs = decor ? decor.floorSel : null;
  for (const el of ui.floorSlots) {
    setClass(el, 'sel', el._id === fs);
    setAttribute(el, 'aria-pressed', String(el._id === fs));
    const f = FLOORS.find((x) => x.id === el._id);
    setClass(el, 'lockd', !LOCAL_PLAY && f.mile !== undefined && !S.live.miles.includes(f.mile));
    if (LOCAL_PLAY) setText(el.querySelector('.price'), '免费');
  }
}

// 无参数完整刷新仍是公开兼容入口；金额、解锁、库存、区域等变化都在这里收口。
export function refreshDecor() {
  const decor = this.game.town?.decor;
  refreshHistoryState(this, decor);
  if (!this.decorSlots) return;
  this.refreshDecorAccess();
  refreshFilters(this, decor);
  refreshCameraControls(this, decor);
  refreshWallTools(this, decor);
  refreshHint(this, decor);
  refreshRepeatTools(this, decor);
  refreshFurnitureCatalog(this, decor);
  refreshFloorCatalog(this, decor);
}

// 隔断拖动会改变 canUndo，所以预览同时刷新撤销按钮；不遍历家具/地面目录。
export function refreshDecorPreview() {
  const decor = this.game.town?.decor;
  refreshHistoryState(this, decor);
  if (!this.decorSlots) return;
  refreshHint(this, decor);
}

// 切到相机模式会取消当前指针操作，也必须立即同步撤销状态。
export function refreshDecorCamera() {
  const decor = this.game.town?.decor;
  refreshHistoryState(this, decor);
  if (!this.decorSlots) return;
  refreshCameraControls(this, decor);
  refreshHint(this, decor);
}
