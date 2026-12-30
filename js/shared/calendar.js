// 镇历的纯计算：不读取玩家状态。一天从清晨5点开始，月份每月7天，新档3月1日。
export const MONTH_DAYS = 7, YEAR_DAYS = 84;
const START = 2 * MONTH_DAYS;
const pad = (n) => String(n).padStart(2, '0');
export function gameDate(g = 0) {
  const n = Math.max(0, Math.floor(g)) + START;
  const year = Math.floor(n / YEAR_DAYS) + 1, doy = n % YEAR_DAYS, month = Math.floor(doy / MONTH_DAYS) + 1, day = (doy % MONTH_DAYS) + 1;
  return { n: Math.max(0, Math.floor(g)), year, month, day, md: pad(month) + '-' + pad(day), key: `${year}年${month}月${day}日`, text: `${month}月${day}日` };
}
// 存档按已经过的天数计数，玩家抵达小镇时是第 1 天。
export const townDayNumber = g => gameDate(g).n + 1;
export const mdText = (md) => `${Number(md.slice(0, 2))}月${Number(md.slice(3))}日`;

// 一天之内：S.clock 0→1 走一圈。清晨 5 点起，白天到 17 点，黄昏到 19 点半，夜晚到次日 4 点。
const CLOCK_MARKS = [[0, 5], [0.1, 7], [0.56, 17], [0.75, 19.5], [0.95, 28], [1, 29]];
export function clockHour(c) {
  let i = CLOCK_MARKS.findIndex((m) => c < m[0]);
  if (i < 1) i = CLOCK_MARKS.length - 1;
  const [c0, h0] = CLOCK_MARKS[i - 1], [c1, h1] = CLOCK_MARKS[i];
  return (h0 + ((c - c0) / (c1 - c0)) * (h1 - h0)) % 24;
}
// 钟点换回 S.clock（5 点之前算作前一夜的后半段）。
export function hourClock(h) {
  const hh = h < 5 ? h + 24 : h;
  for (let i = 1; i < CLOCK_MARKS.length; i++) {
    const [c0, h0] = CLOCK_MARKS[i - 1], [c1, h1] = CLOCK_MARKS[i];
    if (hh <= h1) return c0 + ((hh - h0) / (h1 - h0)) * (c1 - c0);
  }
  return 0;
}
// 夜色深浅 0~1：黄昏渐暗，夜里最深，清晨渐亮。
export function nightAmount(c) {
  const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  if (c < 0.1) return 1 - ramp(c, 0, 0.1) * 0.9 - 0.1;
  if (c < 0.56) return 0;
  if (c < 0.75) return ramp(c, 0.56, 0.75) * 0.6;
  return 0.6 + ramp(c, 0.75, 0.82) * 0.4;
}
