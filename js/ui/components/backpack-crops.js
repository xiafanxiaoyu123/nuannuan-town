// 物品详情和行情共用一笔报价。倒计时只更新文字，换价时才重新绘制库存。
import { h, fmt } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { feel } from '../../core/kernel.js';
import { S, cropSellPrice, visitLocked } from '../../core/state.js';
import { cropMarket, cropSaleOffer, commitCropSale } from '../../core/crop-sales.js';
import { confirmMaterialSale } from './sale-confirm.js';
import { coinIco } from '../../core/icons.js';
import { RECIPE, getCookingPreview, recipeCost, recipeUnlock } from '../../shared/homestead.js';
import { CROP, FARM_MARKET_PERIOD_MS } from '../../shared/farming.js';

// 备餐优先，其次推荐材料齐全的已解锁菜谱。留料只决定本次出售数量，不占用库存。
function cropMeal(id, state) {
  const prep = state.homestead?.prep;
  const choices = Object.values(RECIPE).filter(r => r.cost.some(([key]) => key === id) && recipeUnlock(state, r.id).ok);
  const recipe = choices.find(r => r.id === prep?.recipe)
    || choices.find(r => getCookingPreview(state, r.id).ok) || choices[0];
  if (!recipe) return null;
  const planned = recipe.id === prep?.recipe;
  const variant = planned ? prep.variant : 'plain';
  const keep = recipeCost(recipe, variant).find(([key]) => key === id)[1];
  const ready = getCookingPreview(state, recipe.id, variant).ok;
  return { name: recipe.name, recipeId: recipe.id, keep, status: planned ? '备餐' : ready ? '可做' : '食谱' };
}

function marketCountdown() {
  const seconds = Math.ceil((FARM_MARKET_PERIOD_MS - Date.now() % FARM_MARKET_PERIOD_MS) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// 保留旧的库存测算接口。正式档重新核价，并在扣货前复核实际需求。
export function sellCrop(state = S, id = '', count = 1, isHot = false, sale = null, confirmed = false) {
  if (state === S && visitLocked()) return { ok: false, message: '正在好友家做客，暂不可变动背包存档物品' };
  if (!state?.crops || typeof id !== 'string' || CROP[id]?.id !== id) return { ok: false, message: '未知作物或鲜果' };
  const have = state.crops[id] || 0;
  const n = Math.min(have, Math.floor(Number(count)));
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, message: '背包里已经没有这份作物了' };
  const unitPrice = cropSellPrice(id, Boolean(isHot)), gain = unitPrice * n;
  if (state === S) {
    const offer = sale ?? cropSaleOffer(cropMarket(), 'stack', id, n);
    if (offer?.mode !== 'stack' || offer.id !== id || offer.quantity !== n || offer.coins !== gain || !commitCropSale(offer, confirmed)) {
      return { ok: false, message: '库存、单价或预留用量已变化，请重新核对' };
    }
  } else {
    if (have > n) state.crops[id] = have - n;
    else delete state.crops[id];
    state.coins = (Number(state.coins) || 0) + gain;
    state.stats ||= {};
    state.stats.earned = (state.stats.earned || 0) + gain;
    state.stats.sold = (state.stats.sold || 0) + n;
  }
  return { ok: true, id, count: n, unitPrice, coins: gain, left: have - n, message: `售出 ${CROP[id].name} ×${n}，获得 +${fmt(gain)} 噗灵` };
}

export function createCropCounter(ui, { actBtn, flyCoinsFrom, openWithBack, isCurrent, render, selected }) {
  const g = ui.game;
  let lastHot, timer;
  const currentHot = () => typeof ui.hotCrop === 'function' ? ui.hotCrop() : null;
  const marketTime = h('span', { class: 'bp-market-time', 'data-bp-market-time': '' });
  const worthDrawer = h('div', { class: 'bp-recycle-drawer', 'data-bp-recycle-drawer': '' });

  const cropActions = (cur, canGoScene) => {
    const source = S, meal = cropMeal(cur.id, S), market = cropMarket();
    const row = market.rows.find(r => r.id === cur.id);
    const sell = async (cnt, e) => {
      const button = e.currentTarget;
      const hotNow = currentHot() === cur.id;
      const stockChanged = source !== S || cur.n !== S.crops?.[cur.id];
      const priceChanged = hotNow !== cur.hot || cropSellPrice(cur.id, hotNow) !== cur.price;
      // 切回应用时倒计时可能还未刷新。先重报价格，留给玩家再确认一次。
      if (stockChanged || priceChanged) {
        render();
        ui.toast(stockChanged ? '库存已变化，请核对数量再卖' : '收购价已变化，请核对新价格再卖');
        return;
      }
      const sale = cropSaleOffer(market, 'stack', cur.id, cnt);
      if (!sale) return render();
      const conflict = sale.conflicts.length > 0;
      if (conflict && !(await confirmMaterialSale(ui, sale))) return;
      if (source !== S) return;
      if (!isCurrent(button)) {
        if (conflict && market.key !== cropMarket().key) ui.toast('报价已变，这笔没有卖出。请核对后再试。');
        return;
      }
      const res = sellCrop(S, cur.id, cnt, hotNow, sale, conflict);
      if (!res.ok) { audio.sfx('error'); ui.toast(res.message); render(); return; }
      audio.sfx('coin'); feel.cue('coin_gain', { sfx: '', el: button });
      ui.refreshBackpackBadge?.(); ui.refreshMenuBadges?.();
      flyCoinsFrom(button, 3 + res.count); ui.toast(res.message, { icon: coinIco() }); render();
    };
    const offer = (label, suffix, count) => actBtn([h('b', {}, label), h('small', {}, `+${fmt(count * cur.price)} 噗灵`)],
      'sell-crop-' + suffix, 'btn alt sm bp-quote', e => sell(count, e));
    const keep = row?.held || meal?.keep || 0;
    const surplus = keep ? cur.n - keep : 0;
    const kitchen = canGoScene && g.homesteadUI?.openKitchen;
    return [
      offer('快卖 1 份', '1', 1),
      cur.n > 1 && offer(`全卖 ${cur.n} 份`, 'all', cur.n),
      keep > 0 && h('div', { class: 'bp-meal', 'data-bp-meal': meal?.recipeId || 'request' },
        h('b', {}, row?.held ? '预留' : meal.status), h('span', {}, row?.use || meal.name), h('span', {}, `需 ${keep} 份`)),
      surplus > 0 && offer(`留 ${keep} 卖 ${surplus}`, 'spare', surplus),
      kitchen && actBtn(meal ? '去看配方' : '去厨房做菜', 'go-kitchen', 'btn sm',
        () => openWithBack(() => g.homesteadUI.openKitchen(meal ? { recipeId: meal.recipeId } : {}))),
    ].filter(Boolean);
  };

  const summary = (hot, hotDef, totalWorth) => {
    lastHot = hot;
    const hotTag = hotDef ? `热销${hotDef.name}(${cropSellPrice(hot, true)}) · 估值` : '背包估值';
    marketTime.textContent = hotDef ? marketCountdown() : '';
    worthDrawer.replaceChildren(h('span', { class: 'bp-recycle-tag' }, hotTag),
      h('b', { class: 'bp-recycle-val' }, `${fmt(totalWorth)} 噗灵`), marketTime);
    return worthDrawer;
  };
  const tick = () => {
    if (!timer) return;
    const hot = currentHot();
    if (hot === lastHot) { marketTime.textContent = hot ? marketCountdown() : ''; return; }
    const selKey = selected();
    const changed = selKey === 'crop:' + hot || selKey === 'crop:' + lastHot;
    render();
    if (changed) ui.toast('高价作物已轮换，请核对新的收购价');
  };
  return {
    currentHot, cropActions, summary,
    start() { timer = setInterval(tick, 1000); timer?.unref?.(); },
    stop() { clearInterval(timer); timer = null; },
  };
}
