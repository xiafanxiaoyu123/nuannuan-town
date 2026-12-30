// 染坊业务接收边界；纯数据模块，发送和接收使用同一白名单。
import { FIELD, MATCH, TOOLS, EVENTS } from './dye.js';

export const DYE_NET_V = 2;
const integer = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const number = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const name = (n) => typeof n === 'string' && n.length > 0 && n.length <= 12;
const tool = (t) => typeof t === 'string' && Object.hasOwn(TOOLS, t);
const hostOnly = new Set(['start', 'event', 'end', 'clock']);

export function parseDyeMessage(m, senderRole) {
  if (!m || typeof m !== 'object' || m.k !== 'dye' || m.v !== DYE_NET_V ||
      !['host', 'guest'].includes(senderRole) || (hostOnly.has(m.t) && senderRole !== 'host')) return null;
  const base = { k: 'dye', v: DYE_NET_V, t: m.t };
  const player = senderRole === 'host' ? 1 : 2;
  if (m.t === 'hello' || m.t === 'ping' || m.t === 'again') return base;
  if (typeof m.round !== 'string' || !/^d[a-z0-9]{8,48}$/.test(m.round)) return null;
  base.round = m.round;
  if (m.t === 'receipt') return m.p === (player === 1 ? 2 : 1) && integer(m.s, 1, 100000)
    ? { ...base, p: m.p, s: m.s } : null;
  if (m.t === 'ack') return senderRole === 'guest' ? base : null;
  if (m.t === 'pause') return senderRole === 'guest' && typeof m.on === 'boolean' && integer(m.c, 1, 1000000)
    ? { ...base, on: m.on, c: m.c } : null;
  if (m.t === 'clock') return number(m.at, 0, MATCH.duration) && typeof m.paused === 'boolean' && integer(m.c, 1, 1000000)
    ? { ...base, at: m.at, paused: m.paused, c: m.c } : null;
  if (m.t === 'start') {
    if (!integer(m.seed, 1, 0xffffffff) || !['brawl', 'pattern'].includes(m.mode) ||
        !Array.isArray(m.players) || m.players.length !== 2) return null;
    if (!m.players.every((p, j) => p && p.i === j + 1 && name(p.n) && p.b === 0)) return null;
    return { ...base, seed: m.seed, mode: m.mode, players: m.players.map(p => ({ i: p.i, n: p.n, b: 0 })) };
  }
  if (m.t === 'pose') {
    if (m.p !== player || !number(m.x, 0, FIELD.cols) || !number(m.z, 0, FIELD.rows) ||
        !number(m.a, -Math.PI * 2, Math.PI * 2) || !tool(m.tool) || ![0, 1, false, true].includes(m.mess)) return null;
    return { ...base, p: player, x: m.x, z: m.z, a: m.a, tool: m.tool, mess: m.mess ? 1 : 0 };
  }
  if (m.t === 'stroke') {
    const s = m.st;
    if (!s || s.p !== player || !tool(s.t) || !integer(s.s, 1, 100000) ||
        !number(s.x, 0, FIELD.cols) || !number(s.z, 0, FIELD.rows) ||
        !number(s.a, -Math.PI * 2, Math.PI * 2) || !number(s.d, 0.5, Math.round(TOOLS[s.t].range * 1.35 * 4) / 4)   /* 线轴高台最多 +35% 射程 */ ||
        !number(s.at, 0, MATCH.duration) || (s.t === 'stamp' && s.at < 150)) return null;
    return { ...base, st: { t: s.t, p: s.p, s: s.s, x: s.x, z: s.z, a: s.a, d: s.d, at: s.at } };
  }
  if (m.t === 'event') {
    if (!Object.hasOwn(EVENTS, m.id) || !number(m.at, 0, MATCH.duration) || !integer(m.seed, 0, 0xffffffff)) return null;
    return { ...base, id: m.id, at: m.at, seed: m.seed };
  }
  if (m.t === 'end') {
    if (!['complete', 'cancelled'].includes(m.reason) || !Array.isArray(m.scores) || m.scores.length !== 2 ||
        !m.scores.every(n => integer(n, 0, FIELD.cols * FIELD.rows)) ||
        m.scores.reduce((a, b) => a + b, 0) > FIELD.cols * FIELD.rows ||
        !number(m.at, 0, MATCH.duration) || (m.reason === 'complete' && m.at !== MATCH.duration) ||
        typeof m.thumb !== 'string' || !/^[0-8]{192}$/.test(m.thumb)) return null;
    return { ...base, reason: m.reason, at: m.at, thumb: m.thumb, scores: [...m.scores] };
  }
  return null;
}
