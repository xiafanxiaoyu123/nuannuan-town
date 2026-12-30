// 联机做客 · 线协议：消息编解码、分片、快照白名单校验。纯数据无 DOM，
// 可被 Node QA 直接加载；对端数据一律不可信，快照必须过 sanitizeSnapshot 才能进渲染。
import { HOME_LOT, YARDS } from '../shared/world.js';
import { HOUSES, FLOOR } from '../shared/furniture.js';
import { sanitizeInterior } from './mp-interior.js';
export const MP_V = 2;
export const ROOM_CAP = 2;
export const MAX_MSG_BYTES = 900;
export const CHUNK_PAYLOAD = 256;
export const SNAPSHOT_MAX_BYTES = 96 * 1024;
export const POSE_HZ = 8;

// 预设短句：双端同 id 同文案；不开放自由文字。
export const EMOTES = [
  { id: 0, text: '你好呀～' },
  { id: 1, text: '这个摆件好可爱！' },
  { id: 2, text: '能看看你的衣橱吗？' },
  { id: 3, text: '拍张合影吧！' },
  { id: 4, text: '这里布置得真舒服' },
  { id: 5, text: '你的家真热闹！' },
  { id: 6, text: '下次带大喵一起来' },
  { id: 7, text: '我先回去啦，拜拜～' },
];

export const ACTS = new Set(['wave', 'cheer', 'idle']);

// —— 消息编解码：JSON 文本 + 单条上限。未知类型由接收方忽略（向前兼容）。 ——
export function encodeMsg(obj) {
  const text = JSON.stringify(obj);
  if (new TextEncoder().encode(text).length > MAX_MSG_BYTES) throw new Error('消息过大');
  return text;
}
export function decodeMsg(text) {
  try { return JSON.parse(text); } catch { return null; }
}

// —— 分片：单条 TRTC 自定义消息有长度上限，大消息切成 {k:'c',i,n,s} ——
export function chunk(text, ticket) {
  const enc = new TextEncoder().encode(text);
  if (enc.length > SNAPSHOT_MAX_BYTES) throw new Error('对方家太大了，看不完');
  if (enc.length <= MAX_MSG_BYTES) return [text];
  // Slice at complete Unicode code points; never decode half of a UTF-8 character.
  const slices = []; let part = '', bytes = 0;
  for (const char of text) {
    const size = new TextEncoder().encode(char).length;
    if (bytes + size > CHUNK_PAYLOAD) { slices.push(part); part = ''; bytes = 0; }
    part += char; bytes += size;
  }
  if (part) slices.push(part);
  return slices.map((s, i) => encodeMsg({ k: 'c', t: ticket, i, n: slices.length, s }));
}
export class ChunkAssembler {
  constructor() { this.parts = new Map(); }
  // Bounded in memory and time. Slow paced 96KiB transfers can take ~32 seconds.
  feed(obj, now = Date.now()) {
    if (obj?.k !== 'c' || !Number.isInteger(obj.i) || !Number.isInteger(obj.n) || obj.n < 2 || obj.n > 512 ||
        obj.i < 0 || obj.i >= obj.n || typeof obj.t !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(obj.t) || typeof obj.s !== 'string') return null;
    const size = new TextEncoder().encode(obj.s).length;
    if (size > CHUNK_PAYLOAD) return null;
    for (const [key, entry] of this.parts) if (now - entry.at > 60000) this.parts.delete(key);
    const key = obj.t;
    if (!this.parts.has(key) && this.parts.size >= 2) return null;
    const entry = this.parts.get(key) || { at: now, n: obj.n, bytes: 0, slices: new Map() };
    if (entry.n !== obj.n) { this.parts.delete(key); return null; }
    if (entry.slices.has(obj.i)) return null;
    entry.bytes += size;
    if (entry.bytes > SNAPSHOT_MAX_BYTES) { this.parts.delete(key); return null; }
    entry.slices.set(obj.i, obj.s);
    if (entry.slices.size === obj.n) {
      this.parts.delete(key);
      if (![...entry.slices.keys()].every((i) => i >= 0 && i < obj.n)) return null;
      return [...entry.slices.keys()].sort((a, b) => a - b).map((i) => entry.slices.get(i)).join('');
    }
    this.parts.set(key, entry);
    return null;
  }
}

// —— 位姿：只放行有限字段，越界值由发送端钳制 ——
export function poseMsg({ x, z, yaw, a }) {
  const msg = { k: 'p', x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, y: Math.round(yaw * 1000) / 1000 };
  if (a) msg.a = a;
  return encodeMsg(msg);
}

// —— 快照：主人后院数据。白名单校验 + 尺寸上限；不合法一律拒绝。 ——
export function buildSnapshot(S, DECO, sharedRoom = null) {
  const placed = (Array.isArray(S.placed) ? S.placed : []).map((e) => ({ id: e.id, gx: e.gx, gz: e.gz, rot: e.rot }));
  // 第 39 组：主人的展示路线随快照下发；白名单在 sanitizeTour，旧客户端会忽略该字段。
  const tour = sanitizeTour(S.homeTour);
  const interior = sharedRoom && sanitizeInterior(sharedRoom, S.house, DECO);
  return { k: 's', v: MP_V, house: S.house, yardLv: S.yardLv, placed, floor: S.floor || {}, ...(tour ? { tour } : {}), ...(interior ? { interior } : {}) };
}
// A visit revision only orders changes within the current room. Legacy snapshots omit it.
export const validVisitRevision = rev => Number.isSafeInteger(rev) && rev > 0;
export function sanitizeSnapshot(obj, DECO) {
  if (!obj || obj.k !== 's' || obj.v !== MP_V) return { ok: false, error: '快照版本不对' };
  if (Object.hasOwn(obj, 'rev') && !validVisitRevision(obj.rev)) return { ok: false, error: '家园更新序号不正确' };
  const house = obj.house, yardLv = obj.yardLv;
  if (!Number.isInteger(house) || house < 1 || house > HOUSES.length || !Number.isInteger(yardLv) || yardLv < 1 || yardLv > YARDS.length) return { ok: false, error: '快照字段越界' };
  const maxCells = HOME_LOT.cols * HOME_LOT.rows;
  if (!Array.isArray(obj.placed) || obj.placed.length > maxCells || !obj.floor || typeof obj.floor !== 'object' || Array.isArray(obj.floor)) return { ok: false, error: '快照损坏' };
  const floorKeys = Object.keys(obj.floor);
  if (floorKeys.length > maxCells) return { ok: false, error: '地板数据过大' };
  for (const key of floorKeys) {
    const [x, z] = key.split(',').map(Number);
    if (!/^\d{1,3},\d{1,3}$/.test(key) || key !== `${x},${z}` || x >= HOME_LOT.cols || z >= HOME_LOT.rows ||
        typeof obj.floor[key] !== 'string' || !Object.hasOwn(FLOOR, obj.floor[key]) || FLOOR[obj.floor[key]].erase) return { ok: false, error: '地板数据损坏' };
  }
  for (const e of obj.placed) {
    if (!e || typeof e.id !== 'string' || !Object.hasOwn(DECO, e.id)) return { ok: false, error: '有看不懂的家具' };
    if (!Number.isInteger(e.gx) || !Number.isInteger(e.gz) || !Number.isInteger(e.rot) || e.rot < 0 || e.rot > 3) return { ok: false, error: '家具位置数据损坏' };
    if (e.gx < 0 || e.gz < 0 || e.gx >= HOME_LOT.cols || e.gz >= HOME_LOT.rows) return { ok: false, error: '家具位置越界' };
  }
  if (new TextEncoder().encode(JSON.stringify(obj)).length > SNAPSHOT_MAX_BYTES) return { ok: false, error: '对方家太大了，看不完' };
  const tour = sanitizeTour(obj.tour);
  const interior = sanitizeInterior(obj.interior, house, DECO);
  if (obj.interior !== undefined && !interior) return { ok: false, error: '小屋布置数据损坏' };
  return { ok: true, snap: { house, yardLv, ...(obj.rev ? { rev: obj.rev } : {}), placed: obj.placed.map(e => ({ id: e.id, gx: e.gx, gz: e.gz, rot: e.rot })), floor: { ...obj.floor }, ...(tour ? { tour } : {}), ...(interior ? { interior } : {}) } };
}

export function makeTicket() { return Math.random().toString(36).slice(2, 8); }

// —————————— 第 39 组「联机做客」切片：动作 / 共同活动 / 最近来客 / 权限 / 展示路线 / 合影卡 ——————————

// 4. 低带宽动作：复用位姿消息的 a 字段（≤12 字符），不新增协议类型。
export const GESTURES = Object.freeze([
  { id: 'nod', text: '点点头', emote: '🙂' },
  { id: 'wave', text: '招招手', emote: '👋' },
  { id: 'clap', text: '鼓鼓掌', emote: '👏' },
  { id: 'bow', text: '鞠个躬', emote: '🙇' },
  { id: 'point', text: '指给你看', emote: '👉' },
]);
const GESTURE_IDS = new Set(GESTURES.map(value => value.id));
export function sanitizeGesture(value) { return typeof value === 'string' && GESTURE_IDS.has(value) ? value : null; }

// 1. 共同活动：合影 / 演奏 / 小聚。邀请复用扩展表情 id，状态留在各自本地，不动经济。
export const ACTIVITIES = Object.freeze([
  { id: 'photo', name: '一起合影', emote: 8, hint: '两人站到一起，由主人按下合影' },
  { id: 'music', name: '一起演奏', emote: 9, hint: '到钢琴边合奏一小段' },
  { id: 'gather', name: '来小聚', emote: 10, hint: '到集合点围坐聊一会儿' },
]);
export function activityFor(emoteId) { return ACTIVITIES.find(value => value.emote === emoteId) || null; }

// 6. 游客权限：入场即列出"可以直接做"与"需要主人同意/不允许"。
export const VISIT_PERMISSIONS = Object.freeze([
  { id: 'walk', text: '逛后院、看家具与地板', need: false },
  { id: 'emote', text: '用预设表情和动作打招呼', need: false },
  { id: 'like', text: '给主人点赞（每天有上限）', need: false },
  { id: 'photo', text: '加入合影（由主人发起）', need: true },
  { id: 'interior', text: '主人开放后进小屋参观', need: true },
  { id: 'decor', text: '移动家具或地板', need: true, denied: true },
  { id: 'take', text: '带走主人的装饰或料理', need: true, denied: true },
]);
export function permissionGroups() {
  return {
    free: VISIT_PERMISSIONS.filter(value => !value.need),
    ask: VISIT_PERMISSIONS.filter(value => value.need && !value.denied),
    denied: VISIT_PERMISSIONS.filter(value => value.denied),
  };
}

// 2. 最近来客：只记本地名字与时间，不引入社交账号。
export function guestBookEntry({ name, at, role = 'guest', activity = '' } = {}) {
  const clean = String(name || '朋友').slice(0, 12);
  return { name: clean, at: Number.isSafeInteger(at) ? at : 0, role: role === 'host' ? 'host' : 'guest', activity: String(activity || '').slice(0, 16) };
}
export function pushGuestBook(book, entry, cap = 8) {
  const list = Array.isArray(book) ? book.filter(value => value && typeof value.name === 'string').slice(0, cap) : [];
  const next = [entry, ...list.filter(value => !(value.name === entry.name && Math.abs((value.at || 0) - entry.at) < 60000))];
  return next.slice(0, cap);
}

// 3. 展示路线：主人设集合点与展示点，随快照白名单下发给访客。
export const TOUR_MAX_POINTS = 4;
export function sanitizeTour(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const points = Array.isArray(raw.points) ? raw.points : [];
  const clean = [];
  for (const point of points.slice(0, TOUR_MAX_POINTS)) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) continue;
    const x = Math.round(point.x * 10) / 10, z = Math.round(point.z * 10) / 10;
    if (Math.abs(x) > 2000 || Math.abs(z) > 2000) continue;
    clean.push({ x, z, label: String(point.label || '').slice(0, 12) });
  }
  if (!clean.length) return null;
  return { points: clean, note: String(raw.note || '').slice(0, 24) };
}
export function tourPointLabel(index, fallback = '展示点') {
  return ['集合点', '第一站', '第二站', '第三站'][index] || fallback;
}

// 7. 一键集合：两人站位与合影朝向由主人发起，双方本地各自跟随。
export function gatherPlan(hostPose, guestPose) {
  if (!hostPose || !guestPose) return null;
  const hx = Number(hostPose.x), hz = Number(hostPose.z), gx = Number(guestPose.x), gz = Number(guestPose.z);
  if (![hx, hz, gx, gz].every(Number.isFinite)) return null;
  const cx = (hx + gx) / 2, cz = (hz + gz) / 2;
  const yaw = Math.atan2(gx - hx, gz - hz);
  return { x: Math.round(cx * 10) / 10, z: Math.round(cz * 10) / 10, yaw: Math.round(yaw * 1000) / 1000, spread: Math.round(Math.hypot(gx - hx, gz - hz) * 10) / 10 };
}

// 8. 只读合影卡：只记录本次活动的说明，不含对方存档或经济。
export function photoCard({ host = '主人', guest = '朋友', place = '后院', activity = 'photo', at = 0 } = {}) {
  const kind = ACTIVITIES.find(value => value.id === activity) || ACTIVITIES[0];
  return {
    v: 1, host: String(host).slice(0, 12), guest: String(guest).slice(0, 12),
    place: String(place).slice(0, 12), activity: kind.id, title: kind.name,
    at: Number.isSafeInteger(at) ? at : 0, readOnly: true,
  };
}

// 9. 个人纪念：访客带回自己的一页，不复制主人的装饰、料理或金币。
export function visitSouvenir({ hostName = '朋友', at = 0, activity = '', card = null } = {}) {
  return {
    v: 1, host: String(hostName).slice(0, 12), at: Number.isSafeInteger(at) ? at : 0,
    activity: String(activity || '').slice(0, 16),
    line: card && card.title ? `和${String(hostName).slice(0, 12)}${card.title}` : `去${String(hostName).slice(0, 12)}家坐了一会儿`,
    readOnly: true,
  };
}

// 5. 等待 / 断线 / 重连的可理解说明：把当前状态翻成"下一步做什么"。
export function visitStatusLine(state, reason = '') {
  const table = {
    idle: '还没开始联机。',
    waiting: '房间已开，等朋友输入房号；把房号发给对方就能进来。',
    handshake: '朋友正在进门，稍等几秒；握手完成后会自动出现。',
    connected: '已经连上，可以走动、做动作或发起合影。',
    reconnecting: '网络抖了一下，正在自动重连；先别离开后院，回来后进度还在。',
    closed: '这次做客结束了，回后院可以再开一次。',
  };
  const line = table[state] || '正在确认连接状态。';
  return reason ? `${line}（${String(reason).slice(0, 24)}）` : line;
}
