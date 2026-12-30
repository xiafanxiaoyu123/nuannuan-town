// 大纸鹤乘坐的纯数据与规则：短程/长程、空中线索、路过会招手的人。
// 不碰 THREE、不读写存档；接线在 js/live/crane-ride.js。
export const CRANE_SHORT_SECONDS = 21;
export const CRANE_LONG_SECONDS = 42;
export const STOP_HOLD = 1.8;
export const RISE_SECONDS = 4;
export const RIDE_LENGTHS = Object.freeze([
  Object.freeze({ id: 'short', name: '短程', note: '半圈短线，约 21 秒，停 1 处', seconds: CRANE_SHORT_SECONDS, laps: 0.5, holds: 1 }),
  Object.freeze({ id: 'long', name: '长程', note: '环镇一整圈，约 42 秒，停 2 处', seconds: CRANE_LONG_SECONDS, laps: 1, holds: 2 }),
]);
// 只有从空中才看得见的一处线索：不发光、不指路，只写进存档与手账。
export const AERIAL_CLUES = Object.freeze([
  Object.freeze({ id: 'wish-tree-crack', name: '树顶的纸鹤', at: 0.46, line: '大许愿树的树杈间卡着一只褪色的小纸鹤——只有从空中才看得见' }),
]);
export const WAVE_FOLKS = Object.freeze({ giovanni: '乔万尼', nonoy: '诺诺伊', marques: '小马尔克斯', laila: '莱拉', dada: '达达' });
export const rideLength = id => RIDE_LENGTHS.find(value => value.id === id) || RIDE_LENGTHS[1];
export const rideStopsFor = (stops, length) => (length === 'short' ? (stops || []).slice(0, 1) : (stops || []));

export function flightPlan(stops, length) {
  const trip = rideLength(length), short = trip.id === 'short';
  const visits = rideStopsFor(stops, trip.id);
  const moving = trip.seconds - 2 * RISE_SECONDS - visits.length * STOP_HOLD;
  const legs = [];
  let from = 0, start = RISE_SECONDS;
  function leg(to, stop = null) {
    const end = start + moving * (to - from);
    const depart = end + (stop ? STOP_HOLD : 0);
    legs.push({ from, to, start, end, depart, stop });
    start = depart;
    from = to;
  }
  visits.forEach(stop => leg(stop.p, stop));
  if (short) leg(.5);
  leg(1);
  return { short, seconds: trip.seconds, visits, legs };
}

// 按绝对时间取样，读帧频率不会改变停靠时长，折返也不会重复触发同一站。
export function flightSample(plan, elapsed) {
  const ratio = Math.max(0, Math.min(1, elapsed / plan.seconds));
  const percent = Math.floor(100 * ratio);
  if (elapsed < RISE_SECONDS || elapsed >= plan.seconds - RISE_SECONDS) {
    return { position: null, stop: null, returning: false, percent };
  }
  const leg = plan.legs.find(value => elapsed < value.depart) || plan.legs.at(-1);
  const t = Math.max(0, Math.min(1, (elapsed - leg.start) / (leg.end - leg.start)));
  const distance = leg.from + (leg.to - leg.from) * t * t * (3 - 2 * t);
  const returning = plan.short && distance >= .5;
  return { position: returning ? 1 - distance : distance, returning, percent,
    stop: elapsed >= leg.end ? leg.stop : null };
}

export const aerialClueAt = progress => AERIAL_CLUES.find(value => Math.abs((Number(progress) || 0) - value.at) < 0.04) || null;
export const waveLineFor = id => (WAVE_FOLKS[id] ? `${WAVE_FOLKS[id]}抬头向你招手` : '');
