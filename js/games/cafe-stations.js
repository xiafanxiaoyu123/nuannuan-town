// 甜心咖啡屋 · 台面上的规则：排座契合、动作连锁、拉花图腾、暖心特调、茶歇安抚、快闪窗和常客共鸣。
// 台面长什么样、点和拖怎么翻译在 cafe-counter.js；取餐和上桌规则在 cafe.js（add / serve / smartServe / removeTray / applyTopping）。
// 显式接收 cafe 实例，不反向 import ./cafe.js。
import { cyl } from '../core/kit.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h } from '../core/util.js';
import { icon } from '../core/icon-renderer.js';
import { latteArtCup, warmDrinkCup } from '../models/cafe-brew.js';
import { CAFE_SPECIALS } from '../shared/cafe-specials.js';
import { buildCafeCounter, mountCafeCounter, cafeStationScreenPoint } from './cafe-counter.js';
import { BREW, KEYS, SLOTS, seatZ } from '../live/cafe-scene-and-ai.js';

export { cafeStationScreenPoint };
const stripLeadEmoji = (s) => String(s || '').replace(/^[^a-zA-Z0-9\u4e00-\u9fa5]+/, '').trim();
const cupPic = (key, build) => h('img', { src: icon(key, build, { yaw: 0.25, pitch: 1.0 }), alt: '', draggable: 'false' });
const showLatteArt = (el, art) => { el.replaceChildren(cupPic('cafe:art:' + art.id, () => latteArtCup(art.id)), h('small', { class: 'cc-caption' }, '拉花')); el.title = `拉花图腾 · ${art.name}`; el.setAttribute('aria-label', el.title); };
const showWarmDrink = (el, drink) => { const name = stripLeadEmoji(drink.name); el.replaceChildren(cupPic('cafe:warm:' + drink.id, () => warmDrinkCup(drink.id)), h('small', { class: 'cc-caption' }, '特调')); el.title = `暖心特调 · ${name}`; el.setAttribute('aria-label', el.title); };
const getGuestDef = (c) => {
  const gt = c?.guestType || c?.guestArchetype;
  if (!gt) return CAFE_SPECIALS.guestTypes[0];
  return typeof gt === 'string' ? (CAFE_SPECIALS.guestTypes.find((g) => g.id === gt || g.name === gt) || CAFE_SPECIALS.guestTypes[0]) : gt;
};
const getTraitDef = (cafe, slot) => cafe?.tableGroups?.[slot]?.trait || CAFE_SPECIALS.tableTraits[slot] || CAFE_SPECIALS.tableTraits[0];
const getRegularDef = (reg, cafe) => {
  const list = [...(CAFE_SPECIALS.regulars || []), ...(CAFE_SPECIALS.residentRegulars || [])];
  if (!reg) return null;
  if (typeof reg === 'object') return list.find((r) => r.id === reg.id || r.name === reg.name) || reg;
  if (typeof reg === 'string') {
    return list.find((r) => r.id === reg || r.name === reg)
      || list.find((r) => r.alias === reg || r.residentName === reg || r.shortName === reg || r.fav === reg || r.foodId === reg)
      || list[0];
  }
  return list.find((r) => cafe?.menu?.some((f) => f.id === r.foodId)) || list[0];
};
const getLatteArtDef = (artId) => {
  const list = CAFE_SPECIALS.latteArts;
  if (!artId) return list[0];
  if (typeof artId === 'object') return list.find((a) => a.id === artId.id || a.name === artId.name) || artId;
  return list.find((a) => a.id === artId || a.name === artId || a.prefGuest === artId) || list[0];
};
const getWarmHeartDef = (drinkId) => {
  const list = CAFE_SPECIALS.warmHeartDrinks || [];
  if (!drinkId) return list[0];
  if (typeof drinkId === 'object') return list.find((d) => d.id === drinkId.id || d.name === drinkId.name) || drinkId;
  return list.find((d) => d.id === drinkId || d.name === drinkId || d.base === drinkId) || list[0];
};
export function buildCafeStations(cafe) {
  cafe.tableTraits = CAFE_SPECIALS.tableTraits;
  cafe.actionChain = { kind: '', count: 0, mult: 1 };
  cafe.activeLatteArt = cafe.activeLatteArt || 'swan';
  cafe.latteArtHits = cafe.latteArtHits || 0;
  cafe.cheerCount = cafe.cheerCount || 0;
  cafe.activeWarmHeart = cafe.activeWarmHeart || 'starry_cocoa';
  cafe.warmHeartCount = cafe.warmHeartCount || 0;
  cafe.driveThruCount = cafe.driveThruCount || 0;
  cafe.coins = cafe.coins || 0;
  cafe.brewWarmHeartRecipe = (base, warmth, sweetness) => brewWarmHeartStation(cafe, base, warmth, sweetness);
  cafe.tableGroups.forEach((tg, idx) => {
    tg.trait = CAFE_SPECIALS.tableTraits[idx];
    tg.userData.trait = tg.trait;
  });
  buildCafeCounter(cafe);
}

export function mountCafeStations(cafe, creditDriveThru) {
  cafe.triggerDriveThruOrder = (drinkId) => servePendingDriveThru(cafe, drinkId, creditDriveThru);
  cafe.serveDriveThru = () => serveDriveThruFromTray(cafe, creditDriveThru);
  mountCafeCounter(cafe);
  cafe.driveThruBtn.title = `送出托盘上一杯饮品，基础 +${DRIVE_SCORE} 分${creditDriveThru ? `，另得 ${DRIVE_COINS} 噗灵` : ''}。${DRIVE_THRU_CD} 秒后可再送`;
  cafe.driveThruBtn.setAttribute('aria-label', '快闪小车：' + cafe.driveThruBtn.title);
  cafe.tableTags?.forEach((tag, idx) => {
    const tr = CAFE_SPECIALS.tableTraits[idx];
    if (tr) { tag.dataset.cafeTableTrait = tr.id; tag.dataset.cafeTableTraitName = tr.name; tag.title = `${idx + 1}号桌 · ${tr.name}`; }
  });
  // 今日特调收进开店计划：点一下换下一款
  const firstArt = getLatteArtDef(cafe.activeLatteArt), firstWarm = getWarmHeartDef(cafe.activeWarmHeart);
  cafe.latteArtEl = h('button', { type: 'button', class: 'pic', 'data-cafe-latte-art': firstArt.id, 'data-cafe-latte-pref': firstArt.prefGuest, onclick: () => selectLatteArt(cafe) });
  cafe.warmHeartEl = h('button', { type: 'button', class: 'pic', 'data-cafe-warmheart': firstWarm.id, 'data-cafe-warmheart-story': firstWarm.storyTag, onclick: () => brewWarmHeartStation(cafe) });
  showLatteArt(cafe.latteArtEl, firstArt); showWarmDrink(cafe.warmHeartEl, firstWarm);
  cafe.brewPickEl?.append(cafe.latteArtEl, cafe.warmHeartEl);
  syncCupCraftStamp(cafe);
}

function assignArchetype(cafe, c) {
  const list = CAFE_SPECIALS.guestTypes;
  const forced = cafe.forceGuestType;
  cafe.forceGuestType = null;
  const gDef = forced ? (list.find((g) => g.id === forced || g === forced) || list[0]) : list[cafe.customers.length % list.length];
  c.guestType = gDef.id;
  c.guestArchetype = gDef;
  c._spawnGuestType = forced ? '' : gDef.id;
  c.preferTrait = gDef.preferTrait;
  c.seatMatched = false;
  c.hearts = 3;
  c.ch.root.userData.guestType = gDef.id;
  return gDef;
}

function syncCupCraftStamp(cafe, guestType) {
  if (!cafe) return null;
  const art = getLatteArtDef(cafe.activeLatteArt);
  const warm = getWarmHeartDef(cafe.activeWarmHeart);
  const ext = CAFE_SPECIALS.evalExtraction(
    cafe.tampPct ?? 0.85,
    cafe.cremaPct ?? 0.88,
    art.id,
    guestType || art.prefGuest,
    cafe.lastWarmHeart || warm.id,
  );
  cafe.craftStamp = ext;
  cafe.foodEls?.forEach((el, idx) => {
    const f = cafe.menu?.[idx];
    if (!el || !f || !BREW.has(f.id)) return;
    el.dataset.cafeCraftStamp = ext.craftSeal;
    el.dataset.cafeBrewSpec = ext.brewSpec;
    el.dataset.cafeCupArt = art.id;
    el.dataset.cafeCupWarm = warm.id;
  });
  for (const st of Object.values(cafe.brewStations || {})) {
    if (st?.cupMesh) {
      st.cupMesh.userData.craftStamp = ext.craftSeal;
      st.cupMesh.userData.latteArt = art.id;
      st.cupMesh.userData.warmHeart = warm.id;
      const showCrema = Boolean(ext.cremaZone && st.cupStage !== 'idle' && st.cupStage !== 'burnt');
      if (showCrema && !st.cupMesh.userData.cremaRing) {
        const ring = cyl(0.11, 0.12, 0.014, '#ffd76a', 0, 0.17, 0, { seg: 14, cast: false });
        ring.userData.craftEmblem = true;
        st.cupMesh.add(ring);
        st.cupMesh.userData.cremaRing = ring;
      }
      if (st.cupMesh.userData.cremaRing) st.cupMesh.userData.cremaRing.visible = showCrema;
    }
  }
  return ext;
}

function selectLatteArt(cafe, artId) {
  const list = CAFE_SPECIALS.latteArts;
  const curIdx = list.findIndex((a) => a.id === cafe?.activeLatteArt);
  const chosen = artId
    ? (list.find((a) => a.id === artId || a.name === artId || a.prefGuest === artId) || list[0])
    : (list[(curIdx + 1) % list.length] || list[0]);
  if (!cafe) return chosen;
  cafe.activeLatteArt = chosen.id;
  cafe.activeLatteArtDef = chosen;
  cafe._latteArtSelected = true;
  if (cafe.latteArtEl) {
    cafe.latteArtEl.dataset.cafeLatteArt = chosen.id;
    cafe.latteArtEl.dataset.cafeLattePref = chosen.prefGuest;
    showLatteArt(cafe.latteArtEl, chosen);
  }
  syncCupCraftStamp(cafe, chosen.prefGuest);
  audio.sfx('click');
  return chosen;
}

// 茶歇点心每局只有 CHEER_MAX 份，饼干罐里看得见还剩几块
const CHEER_MAX = 2;
function cheerWaitingGuests(cafe) {
  if (!cafe) return 0;
  if ((cafe.cheerCount || 0) >= CHEER_MAX) { audio.sfx('error'); return 0; }
  let cheered = 0;
  for (const c of cafe.customers || []) {
    if (!c || c.state === 'out') continue;
    if (typeof c.max === 'number' && typeof c.patience === 'number') {
      c.patience = Math.min(c.max, Math.round((c.patience + c.max * 0.3) * 100) / 100);
    }
    c.hearts = Math.min(5, (c.hearts || 3) + 1);
    if (c.pt && c.max > 0) {
      const k = Math.max(0, Math.min(1, c.patience / c.max));
      c.pt.style.transform = `scaleX(${k})`;
    }
    if (c.el) c.el.dataset.cafeHearts = String(c.hearts);
    const p = c.ch?.root?.position;
    if (p && cafe.scene) fx.hearts(cafe.scene, p.clone().setY(2.3), 4);
    cheered++;
  }
  cafe.cheerCount = (cafe.cheerCount || 0) + 1;
  audio.sfx('bell');
  return cheered;
}

function brewWarmHeartStation(cafe, base, warmth, sweetness) {
  const list = CAFE_SPECIALS.warmHeartDrinks || [];
  let res;
  if (base === undefined && warmth === undefined && sweetness === undefined) {
    const curIdx = list.findIndex((d) => d.id === cafe?.activeWarmHeart);
    const next = list[(curIdx + 1) % list.length] || list[0];
    res = CAFE_SPECIALS.brewWarmHeartRecipe(next.base, next.warmth, next.sweetness);
  } else {
    res = CAFE_SPECIALS.brewWarmHeartRecipe(base, warmth, sweetness);
  }
  if (cafe && res.drink) {
    cafe.activeWarmHeart = res.drink.id;
    cafe.lastWarmHeart = res;
    cafe._warmHeartBrewed = !!res.matched;
    if (res.matched) cafe.warmHeartCount = (cafe.warmHeartCount || 0) + 1;
    const el = cafe.warmHeartEl || (typeof document !== 'undefined' ? document.querySelector('[data-cafe-warmheart]') : null);
    if (el) {
      el.dataset.cafeWarmheart = res.drink.id;
      el.dataset.cafeWarmheartStory = res.drink.storyTag;
      showWarmDrink(el, res.drink);
    }
    syncCupCraftStamp(cafe);
    if (res.matched && cafe.floatAt) {
      cafe.floatAt({ x: 0, y: (cafe.topY || 1.1) + 1.4, z: 0.5 }, `${stripLeadEmoji(res.drink.name)} · ${res.drink.storyTag} +${res.tipBonus}`, 'good');
    }
  }
  audio.sfx('click');
  return res;
}

// 快闪窗按钮：要先有一杯冲好的饮品在托盘里，递出去才结算；递出后歇 DRIVE_THRU_CD 秒
const DRIVE_THRU_CD = 15, DRIVE_SCORE = 22, DRIVE_COINS = 15;
const NO_DELIVERY = Object.freeze({ ok: false, fulfilled: false, scoreBonus: 0, coinBonus: 0, coinsBonus: 0 });
function serveDriveThruFromTray(cafe, credit) {
  if (!cafe.canServeDriveThru()) return false;
  const idx = cafe.tray.findIndex((id) => BREW.has(id));
  const wait = Math.ceil((cafe.driveThruReadyAt || 0) - cafe.elapsed);
  if (idx < 0 || wait > 0) {
    audio.sfx('error');
    cafe.floatAt({ x: 0, y: (cafe.topY || 1.1) + 1.2, z: 0.5 }, idx < 0 ? '快闪窗要一杯冲好的饮品：先点咖啡机 / 萃茶机取杯' : `车窗还在送上一单（${wait}s）`, 'bad');
    return false;
  }
  cafe.driveThruReadyAt = cafe.elapsed + DRIVE_THRU_CD;
  const drinkId = cafe.tray[idx];
  cafe.tray.splice(idx, 1); cafe.trayLatte.splice(idx, 1); cafe.trayToppings?.splice(idx, 1);
  if (!cafe.trayLatte.some(Boolean)) cafe.cremaBoost = false;
  cafe.syncTray();
  return settleDriveThruOrder(cafe, drinkId, credit).ok;
}

function servePendingDriveThru(cafe, drinkId, credit) {
  if (!cafe.canServeDriveThru() || !(cafe.pendingDriveThru || cafe.aiDriveThruReady)) return NO_DELIVERY;
  const pending = typeof cafe.pendingDriveThru === 'string' ? cafe.pendingDriveThru : cafe.activeWarmHeart;
  if (drinkId && pending && drinkId !== pending) return NO_DELIVERY;
  // 加分和入账会通知监听器，先领取这一单以免在回调里重复交付。
  cafe.pendingDriveThru = false;
  cafe.aiDriveThruReady = false;
  return settleDriveThruOrder(cafe, pending || drinkId, credit);
}

function triggerDriveThruOrder(state, drinkId) {
  const target = state && typeof state === 'object' ? state : {};
  if (target.dead || target.state === 'over') return NO_DELIVERY;
  if (target.game || target.cafeSource) return target.triggerDriveThruOrder?.(drinkId) || NO_DELIVERY;
  // 规则演算只更新传入的计分板，不读取活跃场景、DOM 或玩家存档。
  return settleDriveThruOrder(target, typeof state === 'string' ? state : drinkId, (amount) => amount);
}

function settleDriveThruOrder(target, did, credit) {
  const warmDrink = CAFE_SPECIALS.warmHeartDrinks?.find((d) => d.id === did || d.base === did || d.name === did);
  const menuDrink = target.menu?.find?.((f) => f.id === did || f.name === did);
  const fallback = menuDrink || warmDrink || getWarmHeartDef(target.activeWarmHeart) || { id: String(did || 'starry_cocoa'), name: '星夜安神可可' };
  const resolvedId = String(did || fallback.id || 'starry_cocoa');
  const prevScore = Number(target.score) || 0;
  if (typeof target.addScore === 'function') target.addScore(DRIVE_SCORE);
  else target.score = prevScore + DRIVE_SCORE;
  const scoreBonus = target.score - prevScore;
  const coinBonus = credit?.(DRIVE_COINS) || 0;
  target.coins = (Number(target.coins) || 0) + coinBonus;
  target.driveThruCoins = (Number(target.driveThruCoins) || 0) + coinBonus;
  const payout = coinBonus ? ` · +${coinBonus} 噗灵` : '';
  const label = `快闪窗 · ${stripLeadEmoji(fallback.name)} +${scoreBonus} 分${payout}`;
  target.driveThruCount = (Number(target.driveThruCount) || 0) + 1;
  target.lastDriveThruDrink = resolvedId;
  const btn = target.driveThruBtn;
  if (btn) {
    btn.dataset.cafeDrivethru = String(target.driveThruCount);
    btn.dataset.cafeDrivethruDrink = resolvedId;
    audio.sfx('bell');
  }
  target.floatAt?.({ x: 3.4, y: 2.2, z: 0.7 }, label, 'good');
  return {
    ok: true,
    fulfilled: true,
    drinkId: resolvedId,
    drink: fallback,
    scoreBonus,
    coinBonus,
    coinsBonus: coinBonus,
    score: target.score,
    coins: target.coins,
    driveThruCount: target.driveThruCount,
    label,
  };
}

const STATION_SHARED_HELPERS = {
  CAFE_FLAVORS: CAFE_SPECIALS.CAFE_FLAVORS,
  guestTypes: CAFE_SPECIALS.guestTypes,
  tableTraits: CAFE_SPECIALS.tableTraits,
  regulars: CAFE_SPECIALS.regulars,
  residentRegulars: CAFE_SPECIALS.residentRegulars,
  latteArts: CAFE_SPECIALS.latteArts,
  warmHeartDrinks: CAFE_SPECIALS.warmHeartDrinks,
  brewWarmHeartRecipe: CAFE_SPECIALS.brewWarmHeartRecipe,
  evalExtraction: CAFE_SPECIALS.evalExtraction,
  evalRegularResonance: CAFE_SPECIALS.evalRegularResonance,
  getGuestDef,
  getTraitDef,
  getRegularDef,
  getLatteArtDef,
  getWarmHeartDef,
  syncCupCraftStamp,
  assignArchetype,
  selectLatteArt,
  cheerWaitingGuests,
  brewWarmHeartStation,
  triggerDriveThruOrder,
  isSeatMatched,
  seatCustomerAt,
  stepActionChain,
  renderActionChain,
  applyServeBonuses,
  spawnRegular,
};
Object.assign(cafeStationScreenPoint, STATION_SHARED_HELPERS);
Object.assign(buildCafeStations, STATION_SHARED_HELPERS);
Object.assign(mountCafeStations, STATION_SHARED_HELPERS);

function isTraitMatchedForCustomer(cafe, c, slot = c?.slot) {
  if (!c || slot == null) return false;
  const gDef = getGuestDef(c), trait = getTraitDef(cafe, slot);
  if (!trait) return false;
  const regDef = c.regular ? getRegularDef(c.regular, cafe) : null;
  if (regDef && (regDef.preferTrait === trait.id || regDef.preferTrait === trait.traitAlias || regDef.preferTraits?.includes(trait.id) || regDef.preferTraits?.includes(trait.traitAlias))) {
    return true;
  }
  return !!(gDef && (gDef.preferTrait === trait.id || gDef.preferTrait === trait.traitAlias || gDef.preferTables?.includes(slot)));
}

function isSeatMatched(cafe, c, slot = c?.slot) {
  if (!c || slot == null) return false;
  const traitMatch = isTraitMatchedForCustomer(cafe, c, slot);
  return !!(c.seatMatched || (traitMatch && (c.seatSwapped || c.guestType !== c._spawnGuestType)));
}

function seatCustomerAt(cafe, fromIdx, toIdx) {
  if (!cafe.playing || fromIdx == null || toIdx == null) return false;
  if (!cafe.variant.tables.includes(toIdx) || cafe.piles[toIdx] || cafe.messy[toIdx]) return false;
  const c = cafe.customers.find((x) => x.slot === fromIdx && (x.state === 'wait' || x.state === 'in'));
  if (!c) return false;
  const other = fromIdx === toIdx ? null : cafe.customers.find((x) => x.slot === toIdx && x.state !== 'out');
  if (other && other.state === 'dining') return false;
  const moveOne = (cust, slot) => {
    cust.slot = slot;
    cust.path = [];
    cust.state = 'wait';
    cust.ch.targetMove = 0;
    if (cafe.variantId !== 'takeout') cust.ch.setPose('sit');
    cust.ch.root.position.set(SLOTS[slot], 0, seatZ(slot));
    cust.ch.root.userData.pick = { kind: 'table', index: slot };
    cust.seatSwapped = true;
    const trait = getTraitDef(cafe, slot);
    const matched = isTraitMatchedForCustomer(cafe, cust, slot);
    cust.seatMatched = matched;
    if (matched && !cust.seatBonusApplied) {
      cust.seatBonusApplied = true;
      cust.max = Math.round(cust.max * 1.2 * 100) / 100;
      cust.patience = Math.min(cust.max, Math.round(cust.patience * 1.2 * 100) / 100);
      if (cust.regular) cust.hearts = Math.min(5, (cust.hearts || 3) + 1);
      audio.sfx('bell');
      cafe.showReceipt(`换到 ${KEYS[slot]} 桌`, [trait.cozyName || trait.name, '耐心 +20%', '小费 +20%']);
    }
    if (!cust.el) cafe.showBubble(cust);
    if (cust.el) {
      cust.el.dataset.cafeCustomer = String(slot);
      cust.el.dataset.cafeSeatMatch = matched ? 'true' : 'false';
      if (cust.hearts) cust.el.dataset.cafeHearts = String(cust.hearts);
      cust.el.classList.toggle('seat-matched', matched);
      const kbd = cust.el.querySelector('kbd');
      if (kbd) kbd.textContent = KEYS[slot];
    }
  };
  if (other) moveOne(other, fromIdx);
  moveOne(c, toIdx);
  if (cafe.prioritySlot === fromIdx) cafe.prioritySlot = toIdx;
  else if (other && cafe.prioritySlot === toIdx) cafe.prioritySlot = fromIdx;
  cafe.syncPriority();
  cafe.updateTableSignals();
  cafe.updateAiTarget();
  audio.sfx('pop', 2);
  return true;
}

function renderActionChain(cafe) {
  const el = cafe.chainEl;
  if (!el) return;
  const { kind, count, mult } = cafe.actionChain || { kind: '', count: 0, mult: 1 };
  el.dataset.cafeChain = kind || 'idle';
  el.dataset.cafeChainCount = String(count);
  el.dataset.cafeChainMult = String(mult);
  el.classList.toggle('on', count >= 2 && kind !== 'brew'); // 备餐连着做不加分，只有上菜和收拾连着做才亮倍数
  el.lastElementChild.textContent = '×' + mult;
}

function stepActionChain(cafe, kind, opts = {}) {
  const cur = cafe.actionChain || { kind: '', count: 0, mult: 1 };
  const resetServe = kind === 'serve' && !opts.keep && cur.kind === 'serve'
    && cafe.customers.length <= 1 && !cafe.piles.some(Boolean) && cafe.variantId !== 'takeout';
  const count = (!opts.reset && !resetServe && cur.kind === kind) ? cur.count + 1 : 1;
  const mult = count >= 4 ? 1.6 : count === 3 ? 1.4 : count === 2 ? 1.2 : 1;
  cafe.actionChain = { kind, count, mult };
  cafe.maxActionChain = Math.max(cafe.maxActionChain || 0, count);
  if (kind === 'brew') syncCupCraftStamp(cafe);
  renderActionChain(cafe);
  return cafe.actionChain;
}

function applyServeBonuses(cafe, c, slot, earn, details = []) {
  const trait = getTraitDef(cafe, slot);
  const stamp = syncCupCraftStamp(cafe, c.guestType);
  if (stamp) c.craftStamp = stamp.craftSeal;
  if (isSeatMatched(cafe, c, slot)) {
    earn = Math.round(earn * 1.2);
    cafe.seatMatchHits = (cafe.seatMatchHits || 0) + 1;
    details.push(`${trait?.name || '专属座'} +20%`);
  }
  const artDef = getLatteArtDef(cafe.activeLatteArt);
  const artArmed = !!(cafe._latteArtSelected || cafe.activeLatteArt !== 'swan' || c.wantLatteArt || c.latteArt || cafe.trayLatte?.some(Boolean) || (c.guestType !== c._spawnGuestType && c.slot !== 2 && !c.seatSwapped));
  if (artArmed && artDef) {
    const ext = CAFE_SPECIALS.evalExtraction(cafe.tampPct ?? 0.85, cafe.cremaPct ?? 0.88, artDef.id, c.guestType, cafe._warmHeartBrewed ? (cafe.lastWarmHeart || cafe.activeWarmHeart) : null);
    const artHit = ext.artMatched || c.wantLatteArt === true || c.wantLatteArt === artDef.id || c.latteArt === artDef.id || (c.regular && getRegularDef(c.regular, cafe)?.latteArtId === artDef.id && cafe._latteArtSelected);
    if (artHit) {
      const artBonus = ext.bonus || artDef.bonus || 12;
      earn += artBonus;
      cafe.latteArtHits = (cafe.latteArtHits || 0) + 1;
      details.push(`${artDef.name} +${artBonus}`);
    }
  }
  const extraHearts = Math.max(0, (c.hearts || 3) - 3);
  if (extraHearts > 0) {
    const heartBonus = extraHearts * 5;
    earn += heartBonus;
    details.push(`红心 ×${c.hearts} +${heartBonus}`);
  }
  if (c.regular) {
    const regDef = getRegularDef(c.regular, cafe);
    const favMatch = regDef && (c.regular === true || c.order.includes(regDef.foodId) || c.order.includes(regDef.fallbackId) || (cafe.signature && c.order.includes(cafe.signature.id)));
    if (favMatch) {
      const bonus = regDef.bonus || 15;
      earn += bonus;
      cafe.regularMemoryHits = (cafe.regularMemoryHits || 0) + 1;
      const res = CAFE_SPECIALS.evalRegularResonance(regDef, trait, cafe._warmHeartBrewed ? (cafe.lastWarmHeart || cafe.activeWarmHeart) : c.warmHeartId, cafe.activeLatteArt);
      c.regularResonance = res;
      c.giftLine = regDef.giftLine;
      if ((cafe._warmHeartBrewed && res.warmMatched) || c.warmHeartResonance) {
        c.hearts = 5;
        if (c.el) c.el.dataset.cafeHearts = '5';
        if (cafe.tableTags?.[slot]) cafe.tableTags[slot].dataset.cafeHearts = '5';
        earn += res.warmBonus;
        cafe.regularResonanceHits = (cafe.regularResonanceHits || 0) + 1;
        cafe.lastRegularGift = regDef.giftLine;
        cafe.lastRegularResonance = res;
        c.giftReceipt = regDef.giftLine;
        details.push(`${regDef.giftTag || '暖心回礼'} +${res.warmBonus}`);
      } else {
        if (res.seatMatched) {
          c.hearts = 5;
          if (c.el) c.el.dataset.cafeHearts = '5';
          if (cafe.tableTags?.[slot]) cafe.tableTags[slot].dataset.cafeHearts = '5';
          cafe.lastRegularGift = regDef.giftLine;
        }
      }
      details.push(`${regDef.name}爱${regDef.fav} +${bonus}`);
    }
  } else if (cafe._warmHeartBrewed && c.wantWarmHeart) {
    const warmRes = cafe.lastWarmHeart || CAFE_SPECIALS.brewWarmHeartRecipe(cafe.activeWarmHeart);
    if (warmRes?.matched) {
      earn += warmRes.tipBonus;
      c.hearts = Math.min(5, (c.hearts || 3) + 1);
      details.push(`${warmRes.drink.name} +${warmRes.tipBonus}`);
    }
  }
  const chain = stepActionChain(cafe, 'serve');
  if (chain.mult > 1) {
    earn = Math.round(earn * chain.mult);
    details.push(`${chain.count} 连 ×${chain.mult}`);
  }
  return earn;
}

function spawnRegular(cafe, regId = 'man', slot = 0) {
  const regDef = getRegularDef(regId, cafe) || CAFE_SPECIALS.regulars[0];
  const food = cafe.menu.find((f) => f.id === regDef.foodId) || cafe.menu.find((f) => f.id === regDef.fallbackId) || cafe.menu[0];
  cafe.spawn();
  const c = cafe.customers[cafe.customers.length - 1];
  if (!c) return null;
  c.slot = slot;
  c.state = 'wait';
  c.path = [];
  c.vip = false; c.critic = false; c.hurry = false; c.want = null;
  c.regular = regDef;
  c.preferTrait = regDef.preferTrait || c.preferTrait;
  c.confession = regDef.confession || '';
  c.giftLine = regDef.giftLine || '';
  c.warmDrinkId = regDef.warmDrinkId || '';
  c.order = [food.id];
  c.key = food.id;
  c.patience = c.max;
  c.ch.root.position.set(SLOTS[slot], 0, seatZ(slot));
  c.ch.setPose('sit');
  c.el?.remove();
  c.el = null;
  cafe.showBubble(c);
  return c;
}
