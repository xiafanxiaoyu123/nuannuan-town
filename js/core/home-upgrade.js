import { S, bus, flushSave, save, visitLocked } from './state.js';
import { LOCAL_PLAY } from './local-play-mode.js';
import { HOUSES } from '../shared/furniture.js';
import { YARDS } from '../shared/world.js';

export function homeUpgradeOffer(kind, source = S) {
  const yard = kind === 'yard', levels = yard ? YARDS : HOUSES;
  const level = yard ? source.yardLv || 1 : source.house;
  const current = levels[level - 1], next = levels[level];
  const price = next && !LOCAL_PLAY ? next.price : 0;
  const balance = source.coins;
  return { source, kind, yard, level, current, next, price, balance, short: Math.max(0, price - balance) };
}

function persistExpansion() {
  // 保存前还会同步场景落点，监听器失败同样不能留下已付款的内存状态。
  try { return flushSave(); }
  catch { return false; }
}

export function commitHomeUpgrade(kind, offer, editor) {
  if (visitLocked() || editor?.pendingCost > 0 || !offer || offer.source !== S || offer.kind !== kind) return null;
  // 历史装修入口可在没有账单时原地解锁隔断，沿用装修退出时的整笔落盘。
  const editing = !!globalThis.__nuannuanDecorTransaction;
  if (editing && (kind !== 'house' || !editor?.active)) return null;
  const now = homeUpgradeOffer(kind);
  if (!now.next || offer.next !== now.next || offer.price !== now.price || offer.balance !== now.balance) {
    return { error: '余额或房型有变化，请重新核对图纸。' };
  }
  if (now.short) {
    bus.emit('poor', now.short);
    return null;
  }
  const key = now.yard ? 'yardLv' : 'house', source = now.source;
  const previous = source[key];
  source[key] = now.level + 1;
  source.coins = now.balance - now.price;
  // 余额与新范围一起写入。失败时不发扣款事件，场景仍保持原尺寸。
  if (!editing && !persistExpansion()) {
    source.coins = now.balance;
    if (previous === undefined) delete source[key];
    else source[key] = previous;
    if (source === S) save();
    return { error: '本次扩建没有保存，等级和余额已恢复。请检查设备空间后重试。' };
  }
  if (now.price) bus.emit('coins', source.coins, -now.price);
  return { source, next: now.next };
}
