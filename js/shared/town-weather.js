// 小镇和私人家园共用镇历。游乐园的天气与钓场潮汐仍由各自规则决定。
import { gameDate } from './calendar.js';

export function seasonForMonth(month) {
  return month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';
}

// 一场雨在镇历的一天内结束。跨夜、读档、回访都只需恢复原有的 gday 和 clock。
const SKY_DAYS = [
  null,
  { start: .30, end: .405, showers: true },
  null,
  { start: .17, end: .49 },
  { start: .12, end: .215, showers: true },
  null,
  { start: .405, end: .5, showers: true },
  null,
  { start: .50, end: .83 },
  { start: .74, end: .828, showers: true },
  null,
].map(day => day && Object.freeze(day));

export function weatherDay(gday) {
  const day = gameDate(Number.isFinite(gday) ? gday : 0);
  return { day: day.n, season: seasonForMonth(day.month), front: SKY_DAYS[day.n % SKY_DAYS.length] };
}

function blend(t, start, end) {
  const k = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return k * k * (3 - 2 * k);
}

function labelFor(kind, rainbow, wet) {
  if (kind === 'snow') return '飘雪';
  if (kind === 'rain') return '小雨';
  if (rainbow > .16) return '雨后彩虹';
  if (kind === 'cloudy') return '多云';
  return wet > .08 ? '雨后初晴' : '晴朗';
}

// 帧循环显式复用自身的输出，面板等普通调用者通过 townWeather 获取独立值。
export function sampleTownWeather({ season, front }, clock, out) {
  const winter = season === 'winter';
  let cloud = 0, rain = 0, wet = 0, rainbow = 0;
  if (front) {
    const { start, end, showers } = front;
    cloud = blend(clock, start - .082, start) * (1 - blend(clock, end, end + .062));
    if (!winter && showers) {
      rain = blend(clock, start, start + .018) * (1 - blend(clock, end - .018, end));
      wet = blend(clock, start, start + .032) * (1 - blend(clock, end + .036, end + .157));
      if (end < .53) rainbow = blend(clock, end, end + .032) * (1 - blend(clock, end + .072, end + .138));
    }
    if (!showers) cloud *= .66;
  }
  out.kind = winter ? 'snow' : rain > .06 ? 'rain' : cloud > .33 ? 'cloudy' : 'clear';
  out.label = labelFor(out.kind, rainbow, wet);
  out.cloud = winter ? .18 + cloud * .53 : cloud;
  out.rain = rain;
  out.wet = wet;
  out.rainbow = rainbow;
  out.snow = winter ? 1 : 0;
  return out;
}

export function townWeather({ gday = 0, clock = 0 } = {}) {
  return sampleTownWeather(weatherDay(gday), Number.isFinite(clock) ? clock : 0, {});
}
