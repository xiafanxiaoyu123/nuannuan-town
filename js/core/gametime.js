// 小镇自己的日历：除了每日订单和签到按现实日期，其余「每天一次」「节日」都按这里的日子算。
// 小镇的一天 = 昼夜循环走一圈（清晨 5 点换日）；每月 7 天，一年 12 个月共 84 天；新档从 3 月 1 日开始。
import { S, bus, save } from './state.js';
import { daySeconds } from './preferences.js';
import { gameDate as dateFromDay } from '../shared/calendar.js';
export { MONTH_DAYS, YEAR_DAYS, mdText } from '../shared/calendar.js';
export function gameDate(g = S.gday || 0) {
  return dateFromDay(g);
}
export const gameDayKey = () => gameDate().key;
export const gameDayNo = () => gameDate().n;

// 推进小镇钟点；走完一圈（清晨 5 点）换日并通知。小镇和游乐园共用，保证两边的时间一样快。
export function advanceClock(dt) {
  const c = S.clock + dt / daySeconds(), days = Math.floor(c);
  S.clock = c % 1;
  if (days > 0) { S.gday = (S.gday || 0) + days; save(); bus.emit('newDay', S.gday); }
}
