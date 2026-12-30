import { h, fmt } from '../core/util.js';
import { CROP } from '../data.js';
import { DECO } from '../shared/furniture.js';

// 第七天的发夹是首次签满才发放的物品，界面依照本次领取之前的衣橱显示。
export function signLabel(reward, hasClip) {
  if (!reward) return '';
  if (reward.item === 'cloth' && hasClip) return fmt(reward.coins) + ' 噗灵（发夹已有）';
  return reward.name || fmt(reward.coins) + ' 噗灵';
}

export function marketLabel(order) {
  const gifts = [fmt(order.coins) + ' 噗灵'];
  if (order.seed) gifts.push((CROP[order.seed]?.name || '作物') + '种子 ×' + (order.seedCount || 1));
  if (order.decor) gifts.push((DECO[order.decor]?.name || '家园摆件') + ' ×1');
  return gifts.join(' + ');
}

// 仅把实际成功的回执放进清单。所有发放仍走原服务，并在收完订单后重新读取宝箱。
export function collectDaily(live, { orders, market, sign, welcome, hasClip }) {
  const lines = [];
  let total = 0;
  const add = (title, coins, detail = '') => {
    total += Number(coins) || 0;
    lines.push({ title, detail: detail || fmt(coins) + ' 噗灵' });
  };
  const daily = !sign.claimedToday && live.claimSignin();
  if (daily) add('签到 · 第 ' + daily.day + ' 天', daily.coins, signLabel(daily, hasClip));
  const pack = !welcome.claimed && live.claimWelcome();
  if (pack) add('迎宾补给', pack.coins, [fmt(pack.coins) + ' 噗灵', pack.seedName, '有机花肥 ×1'].filter(Boolean).join(' + '));
  for (const task of orders) {
    if (!task.done || task.claimed) continue;
    const coins = live.claimDaily(task.id);
    if (coins) add(task.text, coins);
  }
  for (const order of market) {
    if (!order.done || order.claimed) continue;
    const value = live.claimMarket(order.id);
    if (value) add(value.title, value.coins, marketLabel(value));
  }
  const { chest } = live.daily();
  const amount = !chest.claimed && chest.done >= chest.need && live.claimChest();
  if (amount) add('今日宝箱', amount, fmt(amount) + ' 噗灵 + ' + chest.bonus.label);
  return { lines, total, bonus: amount ? chest.bonus.label : '' };
}

export function dailyReceipt({ lines, total }, postcard) {
  return h('details', { class: 'dl-receipt', 'data-dl-receipt': '' },
    h('summary', {}, '到账明细 · ' + lines.length + ' 项 · +' + fmt(total) + ' 噗灵'),
    h('ul', {}, lines.map(line => h('li', {}, h('span', {}, line.title), h('b', {}, line.detail)))),
    h('p', {}, '种子和花肥可在菜地使用，摆件收进装修仓库，服装收进衣橱。' + (postcard ? '本周明信片已收入图册。' : '')));
}
