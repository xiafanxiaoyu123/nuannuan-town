// 麦香面包房两台设备联机：搭档在自己设备上 3D 裱花一份出炉面包的五步规则（纯逻辑，便于测试与双端一致）。
// 抹糖霜 → 挤花线 → 割刀口 → 装袋 → 封口贴，每步 0–1 完成度，交给房主算糖霜倍率（shop-room-protocol.bakeGlazeMultiplier）。
import { scoreZone, pingPong } from './flower-pack.js';

export const DECOR_STEP_INFO = Object.freeze([
  { id: 'glaze', name: '抹糖霜', hint: '选糖霜口味：客人点名的口味最好，没点名随你挑' },
  { id: 'pipe', name: '挤花线', hint: '按提示方向挤出四段花线，每段 1.6 秒内' },
  { id: 'cut', name: '割刀口', hint: '刀口线在面包上滑动，落在绿区时按“割”' },
  { id: 'bag', name: '装袋', hint: '熟客用礼盒，普通客用牛皮纸袋' },
  { id: 'seal', name: '封口贴', hint: '指针落在中间绿区时按“贴”' },
]);
export const DECOR_FLAVORS = Object.freeze([
  { id: 'berry', name: '草莓粉霜', icon: '🍓', color: '#ff9fbd' },
  { id: 'lemon', name: '柠檬金霜', icon: '🍋', color: '#ffe27a' },
  { id: 'matcha', name: '抹茶绿霜', icon: '🍵', color: '#6fcf9f' },
]);
export const DECOR_BAGS = Object.freeze([
  { id: 'kraft', name: '牛皮纸袋', icon: '🛍️', color: '#c9965f' },
  { id: 'gift', name: '礼盒', icon: '🎁', color: '#ff85b3' },
]);
export const PIPE_KEYS = Object.freeze(['left', 'right', 'up', 'down']);
export const PIPE_TIME = 1.6;
export const CUT_SPEED = 0.7;
export const CUT_ZONE = Object.freeze([0.38, 0.62]);
export const SEAL_SPEED = 1.2;
export const SEAL_ZONE = Object.freeze([0.44, 0.56]);

// 抹糖霜：客人点名的口味满分，抹错 0.4；没点名任何口味都满分
export const scoreGlaze = (flavor, want) => (!want || flavor === want ? 1 : 0.4);
// 挤花线：由这份面包的 id 决定四段方向（双端一致）
export function pipeSequence(id) {
  let h = 11;
  for (const ch of String(id)) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return [0, 1, 2, 3].map((i) => PIPE_KEYS[(h >>> (i * 2 + 1)) % PIPE_KEYS.length]);
}
export const scorePipe = (hits) => Math.round((Math.max(0, Math.min(4, hits)) / 4) * 100) / 100;
// 装袋：熟客配礼盒、普通客配牛皮纸袋满分；熟客用纸袋 0.5，普通客用礼盒 0.7（包装过度）
export const scoreBag = (bag, vip) => (vip ? (bag === 'gift' ? 1 : 0.5) : (bag === 'kraft' ? 1 : 0.7));
export { scoreZone, pingPong };
// 搭档端本地营业额
export function decorPoints(steps) {
  const avg = DECOR_STEP_INFO.reduce((s, x) => s + (steps[x.id] || 0), 0) / DECOR_STEP_INFO.length;
  return Math.round(6 + avg * 20);
}
