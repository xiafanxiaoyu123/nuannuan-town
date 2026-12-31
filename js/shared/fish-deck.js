// 悠然钓场两台设备联机：搭档（船夫）在自己设备上 3D 船甲板处理一条上钩鱼的五步规则（纯逻辑，便于测试与双端一致）。
// 抄网接鱼 → 解钩 → 量长度 → 分舱 → 记鱼谱，每步 0–1 完成度，交给房主算追加收入（shop-room-protocol.deckCareBonus）。
import { scoreZone, pingPong } from './flower-pack.js';
import { LIVE_FISH } from './shop-room-protocol.js';

export const DECK_STEP_INFO = Object.freeze([
  { id: 'net', name: '抄网接鱼', hint: '鱼在网口晃动，落在绿区时按“抄”' },
  { id: 'unhook', name: '解钩', hint: '按提示方向转三下鱼钩，每下 1.5 秒内' },
  { id: 'measure', name: '量长度', hint: '量尺对齐鱼尾（绿区）时按“量”' },
  { id: 'hold', name: '分舱', hint: '名贵鱼放活水舱，其余进冰鲜舱' },
  { id: 'log', name: '记鱼谱', hint: '从三个名字里选对这条鱼' },
]);

export const DECK_HOLD_INFO = Object.freeze([
  { id: 'live', name: '活水舱', icon: '🫧', color: '#7fc4f5' },
  { id: 'ice', name: '冰鲜舱', icon: '🧊', color: '#e8f4ff' },
]);

export const UNHOOK_KEYS = Object.freeze(['left', 'right', 'up', 'down']);
export const UNHOOK_TIME = 1.5;
export const NET_SPEED = 0.85;
export const NET_ZONE = Object.freeze([0.36, 0.64]);
export const MEASURE_SPEED = 0.6;
export const MEASURE_ZONE = Object.freeze([0.45, 0.55]);

export const holdFor = (fishId) => (LIVE_FISH.includes(fishId) ? 'live' : 'ice');
export const scoreHold = (hold, fishId) => (hold === holdFor(fishId) ? 1 : 0.3);
export const scoreLog = (name, fishId) => (name === fishId ? 1 : 0.2);

// 解钩三下：由这条鱼的 id 决定方向（双端一致）
export function unhookSequence(id) {
  let h = 17;
  for (const ch of String(id)) h = (h * 37 + ch.charCodeAt(0)) >>> 0;
  return [0, 1, 2].map((i) => UNHOOK_KEYS[(h >> (i * 2 + 3)) % 4]);
}

export const scoreUnhook = (hits) => Math.round((Math.max(0, Math.min(3, hits)) / 3) * 100) / 100;

// 鱼谱三选一：正确答案 + 两个由 id 决定的干扰项（双端一致，顺序打乱）
export function logChoices(id, fishId, all) {
  let h = 29;
  for (const ch of String(id)) h = (h * 41 + ch.charCodeAt(0)) >>> 0;
  const others = all.filter((x) => x !== fishId);
  const a = others[h % others.length];
  // 最高位为 1 的渔获编号也必须得到非负下标，否则记鱼谱会缺一个选项。
  const second = others[(h >>> 4) % others.length];
  const b = second === a ? others[(h + 1) % others.length] : second;
  const list = [fishId, a, b];
  const rot = h % 3;
  return [...list.slice(rot), ...list.slice(0, rot)];
}

export { scoreZone, pingPong };

export function deckPoints(steps) {
  const avg = DECK_STEP_INFO.reduce((s, x) => s + (steps[x.id] || 0), 0) / DECK_STEP_INFO.length;
  return Math.round(6 + avg * 20);
}
