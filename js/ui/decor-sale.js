import { DECO } from '../data.js';
import { fmt } from '../core/util.js';
import { S, decorSellPrice, visitLocked } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { removalBeauty } from './decor-beauty.js';

export function confirmStoredSale(ui, id, quantity) {
  const def = DECO[id];
  const last = quantity === 1;
  const consequence = last && def.giantCrop ? '卖出后不能再手持这件巨大作物或把它摆进家园。' : '';
  const label = last ? '仓库里最后一件' : '一件';
  return ui.confirm('卖出' + label + '「' + def.name + '」？',
    '获得 ' + fmt(decorSellPrice(id)) + ' 噗灵，仓库剩余 ' + (quantity - 1) + ' 件。' + consequence + '卖出不能撤销。',
    '卖出 1 件', { focusCancel: true });
}

function placementQuote(decor, item) {
  const pending = decor.pendingCost || 0;
  const value = LOCAL_PLAY ? 0 : decorSellPrice(item.id);
  const impact = removalBeauty(S, decor.pk, item)?.summary || '';
  const balance = S.coins + value - pending;
  const amount = LOCAL_PLAY ? '本地试玩可以免费重新摆放。' :
    '卖出获得 ' + fmt(value) + ' 噗灵。' + (pending ? '同时结算待付 ' + fmt(pending) + '，' : '') +
    '结算后余额 ' + fmt(balance) + '。';
  return {
    title: (LOCAL_PLAY ? '移除' : '卖掉') + '「' + DECO[item.id].name + '」？',
    message: amount + (impact ? impact + '。' : '') + '之前的装修操作也会完成，不能再撤销。想保留家具可改选「收进仓库」。',
    key: JSON.stringify([item, pending, value, S.coins, decor.history.length, decor.cfg.key, impact])
  };
}

// 确认只针对玩家看到的这件家具和这笔结算。布局、余额和焦点都有可能在对话框打开后改变。
export function placedSaleHandler(ui) {
  let asking = false;
  return async decor => {
    const rec = decor.focus, source = S;
    if (asking || !rec || !decor.active || visitLocked()) return;
    const quote = placementQuote(decor, rec.e);
    asking = true;
    try {
      const yes = await ui.confirm(quote.title, quote.message,
        LOCAL_PLAY ? '确认移除' : '确认卖出', { focusCancel: true });
      if (!yes || S !== source || visitLocked() || !decor.active || ui.game.town.decor !== decor) return;
      if (decor.focus !== rec || placementQuote(decor, rec.e).key !== quote.key) {
        ui.toast('家具或金额有变化，没有卖出。请重新选择。');
        return;
      }
      decor.focusStore(true);
    } finally {
      asking = false;
    }
  };
}
