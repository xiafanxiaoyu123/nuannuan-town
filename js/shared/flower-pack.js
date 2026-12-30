// 花店两台设备联机：P2 在自己设备上 3D 打包一份花礼的五步规则（纯逻辑，便于测试与双端一致）。
// 理花 → 修剪 → 包纸 → 系丝带 → 贴卡，每步给 0–1 的完成度，交给房主算倍率（见 shop-room-protocol.packMultiplier）。
export const PACK_STEP_INFO = Object.freeze([
  { id: 'arrange', name: '理花', hint: '按顺序点花枝：先主花放中间，再把配花围在两边' },
  { id: 'trim', name: '修剪', hint: '剪刀线在花茎上滑动，落在绿色区时按“剪”' },
  { id: 'wrap', name: '包纸', hint: '先选包装纸，再按提示方向折三下' },
  { id: 'tie', name: '系丝带', hint: '指针落在中间绿色区时按“系”' },
  { id: 'card', name: '贴卡', hint: '选一张和客人用途相符的祝福卡' },
]);
export const PACK_CARDS = Object.freeze([
  { id: 'birthday', text: '生日快乐', icon: '🎂' },
  { id: 'visit', text: '早日康复', icon: '🍵' },
  { id: 'confess', text: '想告诉你', icon: '💌' },
]);
export const PACK_PREFER_WRAP = Object.freeze({ birthday: 'paper', visit: 'paper', confess: 'box' });
export const FOLD_KEYS = Object.freeze(['left', 'right', 'up']);
export const FOLD_TIME = 1.8;     // 每一折的反应时间（秒）
export const TRIM_SPEED = 0.55;   // 剪刀线每秒走过的比例
export const TRIM_ZONE = Object.freeze([0.4, 0.6]);
export const TIE_SPEED = 1.15;
export const TIE_ZONE = Object.freeze([0.42, 0.58]);

// 花枝：主花 1 枝 + 由等级决定的配花（Lv2 两枝 … Lv5 四枝，上限 4）；顺序固定：主花 → 配花左右交替
export function arrangeStems(job) {
  const main = job.items.filter((it) => it.t !== 'ribbon').sort((a, b) => b.lv - a.lv)[0];
  const fillers = Math.max(1, Math.min(4, main.lv - 1));
  const stems = [{ kind: 'main', t: main.t, slot: 0 }];
  for (let i = 0; i < fillers; i++) stems.push({ kind: 'filler', t: 'green', slot: i % 2 ? -(Math.floor(i / 2) + 1) : Math.floor(i / 2) + 1 });
  return stems;
}
// 理花：每点错一次扣 0.25
export const scoreArrange = (mistakes) => Math.max(0, 1 - 0.25 * Math.max(0, mistakes));
// 来回往返的指针（0–1–0…）
export function pingPong(t, speed) { const x = (Math.max(0, t) * speed) % 2; return x <= 1 ? x : 2 - x; }
// 落在区间里得满分，离区间越远越低，离开 0.4 以上为 0
export function scoreZone(pos, zone) {
  if (pos >= zone[0] && pos <= zone[1]) return 1;
  const d = pos < zone[0] ? zone[0] - pos : pos - zone[1];
  return Math.max(0, Math.round((1 - d / 0.4) * 100) / 100);
}
// 包纸三折：由花礼 id 决定方向序列（双端一致，便于复现）
export function foldSequence(id) {
  let h = 7;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return [0, 1, 2].map((i) => FOLD_KEYS[(h >> (i * 3)) % 3]);
}
// 每一折：方向对且没超时得 1/3；超时或按错得 0
export function scoreFolds(hits) { return Math.round((Math.max(0, Math.min(3, hits)) / 3) * 100) / 100; }
// 贴卡：贴对用途满分，贴错 0.3（心意到了但不对题）
export const scoreCard = (card, use) => (card === use ? 1 : 0.3);
// 打包端本地的得分（P2 自己的营业额），完成度越高越多
export function packPoints(steps) {
  const avg = PACK_STEP_INFO.reduce((s, x) => s + (steps[x.id] || 0), 0) / PACK_STEP_INFO.length;
  return Math.round(8 + avg * 22);
}
