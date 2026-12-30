// 奇妙料理屋 (BistroGame) —— 蓝图抽卡/锁卡/重抽、催单铃、差评容错与连锁传承卡三选一锁定规则
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { clamp } from '../core/util.js';
import { BISTRO_LEVELS } from '../shared/bistro-levels.js';

export const BISTRO_REROLL_COST = 6;
export const BISTRO_AUTO_COST = 20;
const BELL_CD = 8;

const CARD_ALIAS = {
  device_chop_arm: 'device_auto_arm',
  dish_truffle_steak: 'dish_truffle_soup',
};

function resolveBistroCard(bistro, cardIdOrIdx) {
  const allCards = BISTRO_LEVELS.rogueliteCards || [];
  const hand = bistro?.rogueliteDraft || [];
  const lookupId = typeof cardIdOrIdx === 'string' ? (CARD_ALIAS[cardIdOrIdx] || cardIdOrIdx) : cardIdOrIdx;
  if (typeof lookupId === 'number') return hand[lookupId] || allCards[lookupId] || null;
  if (lookupId && typeof lookupId === 'object') return lookupId;
  if (typeof lookupId === 'string') return hand.find((c) => c.id === lookupId) || allCards.find((c) => c.id === lookupId) || null;
  return hand[0] || allCards[0] || null;
}

export function lockBistroDraftCard(bistro, cardIdOrIdx = 0) {
  if (!bistro) return null;
  if (cardIdOrIdx === null || cardIdOrIdx === false) {
    bistro.lockedCard = null;
    bistro.renderStations?.();
    return null;
  }
  const card = resolveBistroCard(bistro, cardIdOrIdx);
  if (!card) return null;
  bistro.lockedCard = card;
  const hand = Array.isArray(bistro.rogueliteDraft) ? bistro.rogueliteDraft : [];
  const rest = hand.filter((c) => c && c.id !== card.id);
  if (rest.length < 2) {
    for (const c of BISTRO_LEVELS.rogueliteCards || []) {
      if (c.id !== card.id && !rest.some((r) => r.id === c.id)) rest.push(c);
      if (rest.length >= 2) break;
    }
  }
  bistro.rogueliteDraft = [card, ...rest.slice(0, 2)];
  audio.sfx('click');
  bistro.floatAt?.({ x: 0, y: 2.8, z: -1 }, `蓝图柜已锁卡：${card.name}`, 'good');
  bistro.renderStations?.();
  return card;
}

// 蓝图重抽预算严格非负：预算不足时直接拦截并同步按钮禁用态，绝不扣成负数或暗中换牌
export function rerollBistroDraft(bistro, cost = BISTRO_REROLL_COST) {
  if (!bistro) return false;
  const budget = Math.max(0, Number(bistro.kitchenBudget) || 0);
  bistro.kitchenBudget = budget;
  const fee = Number.isFinite(cost) && Number(cost) > 0 ? Math.round(Number(cost)) : BISTRO_REROLL_COST;
  if (budget < fee) {
    audio.sfx('error');
    bistro.floatAt?.({ x: 0, y: 2.7, z: -1 }, `重抽蓝图需 ${fee} 预算（当前 ${budget}）`, 'bad');
    bistro.renderStations?.();
    return false;
  }
  bistro.kitchenBudget = Math.max(0, budget - fee);
  bistro.rerollCount = (bistro.rerollCount || 0) + 1;
  const prevSig = (bistro.rogueliteDraft || []).map((c) => c?.id).join(',');
  let next = BISTRO_LEVELS.rollDraft(
    bistro.rogueliteDay || 1,
    (bistro.stage || 1) + (bistro.rogueliteCards?.length || 0) * 7 + bistro.rerollCount * 19,
    bistro.rogueliteCards || [],
    bistro.lockedCard,
  );
  if (next.map((c) => c?.id).join(',') === prevSig) {
    next = BISTRO_LEVELS.rollDraft(
      (bistro.rogueliteDay || 1) + bistro.rerollCount,
      (bistro.stage || 1) + bistro.rerollCount * 37 + 11,
      bistro.rogueliteCards || [],
      bistro.lockedCard,
    );
  }
  if (bistro.lockedCard) {
    const rest = next.filter((c) => c && c.id !== bistro.lockedCard.id);
    bistro.rogueliteDraft = [bistro.lockedCard, ...rest].slice(0, 3);
  } else {
    bistro.rogueliteDraft = next;
  }
  audio.sfx('click');
  bistro.floatAt?.({ x: 0, y: 2.8, z: -1 }, `重抽蓝图 #${bistro.rerollCount}${bistro.lockedCard ? `（保留 ${bistro.lockedCard.name}）` : ''}`, 'good');
  bistro.renderStations?.();
  return bistro.rogueliteDraft;
}

export function draftBistroRogueliteCard(bistro, cardId) {
  if (!bistro) return null;
  const card = resolveBistroCard(bistro, cardId);
  if (!card) return null;

  if (bistro.lockedCard && bistro.lockedCard.id === card.id) bistro.lockedCard = null;
  bistro.rogueliteCards ||= [];
  if (Array.isArray(bistro.activeRogueliteCards) && bistro.activeRogueliteCards !== bistro.rogueliteCards) {
    for (const id of bistro.activeRogueliteCards) {
      if (!bistro.rogueliteCards.includes(id)) bistro.rogueliteCards.push(id);
    }
  }
  bistro.activeRogueliteCards = bistro.rogueliteCards;
  bistro.rogueliteCardObjs ||= [];
  bistro.rogueliteMods ||= { chopSpeed: 1, cookSpeed: 1, revenueMul: 1, patienceBonus: 0, patienceDecay: 1, tipBonusCoins: 0 };
  if (!bistro.rogueliteCards.includes(card.id)) bistro.rogueliteCards.push(card.id);
  bistro.rogueliteCardObjs.push(card);
  (bistro._appliedCards ||= new Set()).add(card.id);
  if (card.newDish && Array.isArray(bistro.recipes) && !bistro.recipes.some((r) => r.id === card.newDish.id)) {
    bistro.recipes = [...bistro.recipes, card.newDish];
  }
  const m = card.mods || {};
  if (m.chopSpeed) bistro.rogueliteMods.chopSpeed = +(bistro.rogueliteMods.chopSpeed * m.chopSpeed).toFixed(4);
  if (m.cookSpeed) bistro.rogueliteMods.cookSpeed = +(bistro.rogueliteMods.cookSpeed * m.cookSpeed).toFixed(4);
  if (m.revenueMul) bistro.rogueliteMods.revenueMul = +(bistro.rogueliteMods.revenueMul * m.revenueMul).toFixed(4);
  if (m.patienceDecay) bistro.rogueliteMods.patienceDecay = +((bistro.rogueliteMods.patienceDecay || 1) * m.patienceDecay).toFixed(4);
  if (m.tipBonusCoins) bistro.rogueliteMods.tipBonusCoins = (bistro.rogueliteMods.tipBonusCoins || 0) + m.tipBonusCoins;
  if (m.patienceBonus) {
    bistro.rogueliteMods.patienceBonus += m.patienceBonus;
    for (const o of bistro.orders || []) {
      if (!o) continue;
      o.max = Math.max(10, o.max + m.patienceBonus);
      o.patience = clamp(o.patience + m.patienceBonus, 4, o.max);
    }
  }
  if (m.autoChop) bistro.upgrades.autoChop = true;
  if (m.turboSink) bistro.upgrades.turboSink = true;
  if (m.smartPot) bistro.upgrades.smartPot = true;
  if (m.extraPlates) bistro.cleanPlates += m.extraPlates;

  bistro.rogueliteDay = (bistro.rogueliteDay || 1) + 1;
  bistro.rogueliteDraft = BISTRO_LEVELS.rollDraft(
    bistro.rogueliteDay,
    (bistro.stage || 1) + bistro.rogueliteCards.length * 7 + (bistro.rerollCount || 0) * 13,
    bistro.rogueliteCards,
    bistro.lockedCard,
  );
  audio.sfx('upgrade');
  bistro.floatAt?.({ x: 0, y: 2.8, z: -1 }, `蓝图生效：${card.name}（${card.desc}）`, 'good');
  fx.sparkle(bistro.scene, { x: 0, y: 2.2, z: -1 }, 8, ['#ffd24f', '#6fcf9f', '#ffffff']);
  bistro.renderStations?.();
  bistro.renderOrders?.();
  return card;
}

// 连锁传承卡每局三选一锁定：与自动厨具二选一同构，点选一张即锁定本局传承，其余两张置灰不可叠加
export function chooseBistroFranchisePerk(bistro, perkId) {
  if (!bistro || !perkId) return false;
  const existing = bistro.franchiseChoice || (Array.isArray(bistro.activeFranchisePerks) && bistro.activeFranchisePerks[0]) || null;
  if (existing) {
    bistro.franchiseChoice = existing;
    bistro.activeFranchisePerks = [existing];
    const lockedPerk = BISTRO_LEVELS.franchisePerks?.[existing];
    audio.sfx('error');
    bistro.floatAt?.({ x: 0, y: 2.7, z: -1 }, `本局传承已锁定：${lockedPerk ? lockedPerk.name : existing}（每局三选一）`, 'bad');
    bistro.renderStations?.();
    return false;
  }
  const perk = BISTRO_LEVELS.franchisePerks?.[perkId];
  if (!perk) return false;
  const applied = BISTRO_LEVELS.activateFranchisePerk(bistro, perkId);
  if (!applied) return false;
  bistro.franchiseChoice = applied.id;
  bistro.activeFranchisePerks = [applied.id];
  audio.sfx('upgrade');
  bistro.floatAt?.({ x: 0, y: 2.8, z: -1 }, `本局传承锁定：${applied.name}（${applied.desc}）`, 'good');
  fx.sparkle(bistro.scene, { x: 0, y: 2.2, z: -1 }, 8, ['#ffd24f', '#ffb3cb', '#ffffff']);
  bistro.renderStations?.();
  bistro.renderOrders?.();
  return applied;
}

// 催单铃：空位立刻召唤带小费食客入座；满座转派限时闪送急单（超时记差评），冷却 BELL_CD 秒
export function ringBistroCallBell(bistro) {
  if (!bistro) return false;
  const now = Number(bistro.elapsed) || 0;
  if (now < (bistro.bellReadyAt || 0)) {
    audio.sfx('error');
    bistro.floatAt?.({ x: 0, y: 2.9, z: -1 }, `催单铃冷却中（${Math.ceil(bistro.bellReadyAt - now)}s）`, 'bad');
    return false;
  }
  if (bistro.deliveryOrder?.status === 'active' && bistro.orders?.length >= (bistro.maxOrders || 3) && bistro.orders.every(Boolean)) {
    bistro.floatAt?.({ x: 0, y: 2.9, z: -1 }, '闪送急单配送中，先送出这一份', 'bad');
    return false;
  }
  bistro.bellReadyAt = now + BELL_CD;
  bistro.maxOrders = bistro.maxOrders || 3;
  while (Array.isArray(bistro.orders) && bistro.orders.length < bistro.maxOrders) {
    bistro.orders.push(null);
  }
  bistro.bellRings = (bistro.bellRings || 0) + 1;
  const emptySlot = Array.isArray(bistro.orders) ? bistro.orders.findIndex((o) => !o) : -1;
  let bellNote = '';
  if (emptySlot >= 0) {
    bistro.spawnOrder?.(emptySlot);
    const profiles = BISTRO_LEVELS.guestProfiles || [];
    const guest = profiles[(bistro.bellRings - 1) % Math.max(1, profiles.length)] || { id: 'momo_detective', title: '🐾大喵美食侦探', tipBonus: 10, bonusCoins: 6 };
    const spawned = bistro.orders[emptySlot];
    if (spawned) {
      spawned.guestId = guest.id;
      spawned.guestTitle = guest.title;
      spawned.tipBonus = guest.tipBonus;
      spawned.bonusCoins = guest.bonusCoins;
      spawned.bellSummoned = true;
    }
    bellNote = `召唤「${guest.title}」入座`;
  } else {
    const refOrd = (bistro.orders || []).find(Boolean);
    const dishId = (refOrd ? bistro.orderNeed?.(refOrd)?.id || refOrd.recipe?.id : null) || bistro.recipes?.[0]?.id || 'tomato_soup';
    const deliv = BISTRO_LEVELS.spawnDeliveryOrder(bistro, dishId, { bellConverted: true, guestTitle: '🛵大喵闪送急单' });
    if (!deliv) return false;
    bistro.bellDeliveries = (bistro.bellDeliveries || 0) + 1;
    bellNote = `满座转派闪送急单 · ${bistro.recipes.find(r => r.id === deliv.dishId)?.name || dishId}`;
  }
  audio.sfx('serve');
  bistro.floatAt?.({ x: 0, y: 2.9, z: -1 }, `催单铃：${bellNote}`, 'coin');
  fx.sparkle(bistro.scene, { x: 0, y: 2.3, z: -1 }, 6, ['#ffd24f', '#ff9a62', '#ffffff']);
  bistro.renderStations?.();
  bistro.renderOrders?.();
  return true;
}

export function recordBistroStrike(bistro, reason = 'miss') {
  if (!bistro) return 0;
  bistro.maxStrikes = bistro.maxStrikes || 3;
  bistro.strikes = Math.min(bistro.maxStrikes, (bistro.strikes || 0) + 1);
  bistro.lastStrikeReason = reason;
  if (reason === 'bell_timeout' || reason === 'delivery_timeout') {
    bistro.bellStrikes = (bistro.bellStrikes || 0) + 1;
  }
  if (bistro.strikes >= bistro.maxStrikes) bistro.strikeOut = true;
  const tag = reason === 'burnt' ? '焦锅差评' : reason === 'bell_timeout' ? '盲目催单退单差评' : reason === 'delivery_timeout' ? '闪送急单超时差评' : '退单差评';
  bistro.floatAt?.({ x: 0, y: 2.9, z: -0.5 }, `${tag} ${bistro.strikes}/${bistro.maxStrikes}${bistro.strikeOut ? ' · 差评满3次!' : ''}`, 'bad');
  bistro.renderStations?.();
  return bistro.strikes;
}

export function syncBistroRogueliteMods(bistro) {
  bistro.kitchenBudget = Math.max(0, Number(bistro.kitchenBudget) || 0);
  const cards = [...new Set([...(bistro.rogueliteCards || []), ...(bistro.activeRogueliteCards || [])])];
  bistro.rogueliteCards = cards;
  bistro.activeRogueliteCards = cards;
  const applied = (bistro._appliedCards ||= new Set());
  const mods = (bistro.rogueliteMods ||= { chopSpeed: 1, cookSpeed: 1, revenueMul: 1, patienceBonus: 0, patienceDecay: 1, tipBonusCoins: 0 });
  for (const id of cards) {
    if (applied.has(id)) continue;
    const card = (BISTRO_LEVELS.rogueliteCards || []).find((c) => c.id === id);
    if (!card?.mods) continue;
    applied.add(id);
    const m = card.mods;
    if (m.chopSpeed) mods.chopSpeed = +((mods.chopSpeed || 1) * m.chopSpeed).toFixed(4);
    if (m.cookSpeed) mods.cookSpeed = +((mods.cookSpeed || 1) * m.cookSpeed).toFixed(4);
    if (m.revenueMul) mods.revenueMul = +((mods.revenueMul || 1) * m.revenueMul).toFixed(4);
    if (m.patienceDecay) mods.patienceDecay = +((mods.patienceDecay || 1) * m.patienceDecay).toFixed(4);
    if (m.tipBonusCoins) mods.tipBonusCoins = (mods.tipBonusCoins || 0) + m.tipBonusCoins;
    if (m.autoChop) bistro.upgrades.autoChop = true;
    if (m.smartPot) bistro.upgrades.smartPot = true;
    if (m.turboSink) bistro.upgrades.turboSink = true;
  }
  const chosen = bistro.franchiseChoice || bistro.activeFranchisePerks?.[0] || null;
  if (chosen) {
    bistro.franchiseChoice = chosen;
    bistro.activeFranchisePerks = [chosen];
    const missingMult = (chosen === 'golden_menu' && !bistro.tipMult)
      || (chosen === 'auto_busser' && !bistro.cleanSpeedMult)
      || (chosen === 'vip_red_carpet' && !bistro.patienceMult);
    if (missingMult) BISTRO_LEVELS.activateFranchisePerk(bistro, chosen);
  }
  return mods;
}
