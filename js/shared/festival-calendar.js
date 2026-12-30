// 节期以小镇换日为准。跨年只在一个 84 日的环上求差，开放判断复用钓场、售价的同一个规则。
import { gameDate, clockHour, MONTH_DAYS, YEAR_DAYS } from './calendar.js';

// 节日：按小镇日历（每月 7 天）的月-日触发，一年四个
export const FESTIVALS = [
  { id: 'sakura', name: '樱花祭', from: '03-03', to: '04-02', tone: '#ff9fbd', note: '樱花花饰挂满广场，花篮与玻璃风铃在春风里轻轻摇晃，节后自动收起' },
  { id: 'summer', name: '夏日祭', from: '07-04', to: '08-02', tone: '#5fa8ee', note: '彩旗与团扇迎着海风，街角搭起太鼓小祭台，节后自动撤场' },
  { id: 'harvest', name: '丰收节', from: '10-01', to: '10-06', tone: '#e9a520', note: '南瓜与金黄麦穗装满丰收篮，谷穗灯饰点亮广场，作物与果子的卖价 +20%，节后布景收起' },
  { id: 'snow', name: '初雪祭', from: '12-05', to: '01-02', tone: '#9fd6f2', note: '雪人与礼物盒围着冬日灯饰，雪花星灯陪小镇跨年，1月2日结束后自动收起' },
];

export function festivalAtMonthDay(md) {
  if (typeof md !== 'string' || !/^\d\d-\d\d$/.test(md)) return null;
  return FESTIVALS.find((f) => f.from <= f.to ? md >= f.from && md <= f.to : md >= f.from || md <= f.to) || null;
}

function dayIndex(md) {
  const [month, day] = md.split('-').map(Number);
  return (month - 1) * MONTH_DAYS + day - 1;
}

export function festivalCalendar(day = 0) {
  const date = gameDate(day);
  const current = festivalAtMonthDay(date.md);
  const today = dayIndex(date.md);
  const daysUntil = md => (dayIndex(md) - today + YEAR_DAYS) % YEAR_DAYS;
  const festivals = FESTIVALS.map(f => ({
    ...f,
    until: daysUntil(f.from) || YEAR_DAYS,
    remaining: current?.id === f.id ? daysUntil(f.to) + 1 : 0,
  }));
  const currentFestival = festivals.find(f => f.remaining > 0) || null;
  const nextFestival = festivals.reduce((first, f) => f.until < first.until ? f : first);
  return { date, festivals, currentFestival, nextFestival };
}

// 与抬头时间牌一致，分钟按十分钟一跳。
export function townClock(c = 0) {
  const ticks = Math.floor(clockHour(c) * 6 + 1e-8) % 144;
  const hour = Math.floor(ticks / 6), minute = ticks % 6 * 10;
  const text = String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
  const night = c >= 0.75 && c < 0.95;
  const part = night ? '夜晚' : c < 0.1 || c >= 0.95 ? '清晨' : c < 0.56 ? '白天' : '黄昏';
  return { hour, minute, text, part, night };
}
