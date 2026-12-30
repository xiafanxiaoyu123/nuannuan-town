// 星梦海湾游乐园的自建轨道：过山车与漂流水道共用一套锚点、曲线采样、能量模拟与检定。
// 纯数学，不依赖 THREE；场景里的轨道网格也用这里的采样点，保证“看到的”和“检定的”是同一条线。
export const TRACK_KINDS = Object.freeze(['coaster', 'flume']);

// 八种轨段。launch 与 brake 只给过山车；splash 只能铺在两端都贴海（≤3.5m）的段上。
export const SEGMENTS = Object.freeze([
  Object.freeze({ id: 'normal', name: '标准滑行轨', short: '标准', kinds: ['coaster', 'flume'], color: '#ffffff' }),
  Object.freeze({ id: 'chain', name: '咔哒链条爬升轨', short: '爬升', kinds: ['coaster', 'flume'], color: '#9aa4b2' }),
  Object.freeze({ id: 'launch', name: '星光磁力弹射轨', short: '弹射', kinds: ['coaster'], color: '#9b7bff' }),
  Object.freeze({ id: 'splash', name: '贴海掠浪水花轨', short: '水花', kinds: ['coaster', 'flume'], color: '#7cc8ff' }),
  Object.freeze({ id: 'rainbow', name: '彩虹水雾隧道', short: '彩虹', kinds: ['coaster', 'flume'], color: '#ff9fbf' }),
  Object.freeze({ id: 'jelly', name: '深海发光水母廊', short: '水母', kinds: ['coaster', 'flume'], color: '#b48ae0' }),
  Object.freeze({ id: 'shutter', name: '瞬影快门抓拍轨', short: '快门', kinds: ['coaster', 'flume'], color: '#ffd46a' }),
  Object.freeze({ id: 'brake', name: '磁控线性刹车轨', short: '磁刹', kinds: ['coaster'], color: '#ffb36b' }),
]);
export const SEGMENT_IDS = Object.freeze(SEGMENTS.map((s) => s.id));
export const segmentOf = (id) => SEGMENTS.find((s) => s.id === id) || SEGMENTS[0];
export const SPLASH_MAX_Y = 3.5;

// 建造海域、站台与高度范围；站台锚点（0 号）固定不动。
export const TRACK_RULES = Object.freeze({
  coaster: { name: '海豚海上过山车', area: { x0: 30, x1: 84, z0: -44, z1: 36 }, y: [2, 28], station: [34, -2, 3], maxSlope: 2.1, start: 2, nodes: [6, 24] },
  flume: { name: '星光贝壳水道漂流', area: { x0: -84, x1: -30, z0: -44, z1: 36 }, y: [1, 12], station: [-34, -2, 2], maxSlope: 0.75, start: 2.5, nodes: [6, 24] },
});
export const ISLAND = Object.freeze({ x: 0, z: -2, clear: 27 });

// 开箱即可试车通过的默认线路：[x, z, y, 本锚点到下一锚点的轨段]
export const DEFAULT_TRACKS = Object.freeze({
  coaster: [[34, -2, 3, 'chain'], [42, -14, 15, 'chain'], [52, -28, 25, 'normal'], [68, -32, 7, 'normal'], [79, -14, 12, 'normal'], [75, 8, 3, 'splash'], [63, 24, 3, 'rainbow'], [47, 28, 9, 'shutter'], [38, 14, 6, 'normal']],
  flume: [[-34, -2, 2, 'chain'], [-44, -16, 11, 'normal'], [-60, -30, 10, 'jelly'], [-72, -22, 4, 'normal'], [-74, 0, 3, 'splash'], [-62, 20, 2.5, 'rainbow'], [-46, 26, 2, 'shutter'], [-38, 12, 2, 'normal']],
});
export const defaultTrack = (kind) => ({ nodes: DEFAULT_TRACKS[kind].map((n) => [...n]), ok: true });

// —— 曲线 ——
// 向心 Catmull-Rom（Barry–Goldman），闭合；先细分，再按弧长重采样成等距点。
function crPoint(p0, p1, p2, p3, u) {
  const d = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
  const t1 = d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), t = t1 + (t2 - t1) * u;
  const lerp = (a, b, ta, tb) => a.map((v, i) => ((tb - t) / (tb - ta)) * v + ((t - ta) / (tb - ta)) * b[i]);
  const A1 = lerp(p0, p1, 0, t1), A2 = lerp(p1, p2, t1, t2), A3 = lerp(p2, p3, t2, t3);
  const B1 = lerp(A1, A2, 0, t2), B2 = lerp(A2, A3, t1, t3);
  return lerp(B1, B2, t1, t2);
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const numOr = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
export const nodePos = (n) => [numOr(n?.[0]), numOr(n?.[2]), numOr(n?.[1])]; // [x, y, z]
export const nodeBank = (n) => (Number.isFinite(n?.[4]) ? clamp(n[4], -65, 65) : 0);

export function sampleTrack(nodes, ds = 0.5) {
  if (!Array.isArray(nodes) || !nodes.length) { const out = []; out.total = 0; return out; }
  if (nodes.length === 1) {
    const [x, y, z] = nodePos(nodes[0]);
    const out = [{ x, y, z, seg: 0, s: 0, tx: 0, ty: 0, tz: 1, turn: 0, bankDeg: nodeBank(nodes[0]), kVert: 0 }];
    out.total = 0;
    return out;
  }
  const stepDs = Number.isFinite(ds) && ds > 0.05 ? ds : 0.5;
  const N = nodes.length, P = nodes.map(nodePos), raw = [];
  for (let i = 0; i < N; i++) {
    const p0 = P[(i - 1 + N) % N], p1 = P[i], p2 = P[(i + 1) % N], p3 = P[(i + 2) % N];
    const steps = Math.max(8, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) / 0.25));
    for (let k = 0; k < steps; k++) raw.push({ p: crPoint(p0, p1, p2, p3, k / steps), seg: i, u: k / steps });
  }
  raw.push({ p: P[0], seg: N - 1, u: 1 });
  const out = [];
  let acc = 0, s = 0, last = raw[0];
  out.push({ x: last.p[0], y: last.p[1], z: last.p[2], seg: 0, s: 0, u: 0 });
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1].p, b = raw[i].p, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    acc += len; s += len;
    if (acc >= stepDs) { acc = 0; out.push({ x: b[0], y: b[1], z: b[2], seg: raw[i].seg, s, u: raw[i].u }); }
  }
  for (let i = 0; i < out.length; i++) {
    const a = out[(i - 1 + out.length) % out.length], b = out[(i + 1) % out.length], l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1;
    out[i].tx = (b.x - a.x) / l; out[i].ty = (b.y - a.y) / l; out[i].tz = (b.z - a.z) / l;
  }
  // 水平转弯率（弧度/米）、线性插值侧倾角与垂直曲率（谷底拉起为正、坡顶抛物线为负）。
  for (let i = 0; i < out.length; i++) {
    const a = out[(i - 2 + out.length) % out.length], b = out[(i + 2) % out.length];
    let d = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz);
    d = ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const span = Math.max(0.5, (b.s - a.s + (b.s < a.s ? s : 0)) || 2);
    out[i].turn = d / span;
    out[i].kVert = (b.ty - a.ty) / span;
    const b0 = nodeBank(nodes[out[i].seg]), b1 = nodeBank(nodes[(out[i].seg + 1) % N]);
    out[i].bankDeg = round2(b0 + (b1 - b0) * (out[i].u || 0));
    delete out[i].u;
  }
  out.total = s;
  return out;
}

// 紧凑岛域模型与真实轨道半径缩放系数（平衡 45m 海湾尺度与真实高速过山车离心/拉起加速度）
const K_CURV = 0.45;
function computeTrackForces(samples, speeds, times) {
  let maxVerticalG = 1, minVerticalG = 1, maxLateralG = 0, airtimeSec = 0, airtimeCount = 0;
  let inAir = false, prevLat = 0, lateralJerk = 0;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i], v = speeds[Math.min(i, speeds.length - 1)] || 2;
    const cosPitch = Math.sqrt(Math.max(0.05, 1 - (p.ty || 0) * (p.ty || 0)));
    const vertG = cosPitch + (v * v * (p.kVert || 0) * K_CURV) / PHYS.g;
    if (vertG > maxVerticalG) maxVerticalG = vertG;
    if (vertG < minVerticalG) minVerticalG = vertG;
    const dtStep = i > 0 ? Math.max(0.01, (times[i] || 0) - (times[i - 1] || 0)) : 0.05;
    if (vertG < 0.55) {
      airtimeSec += dtStep;
      if (!inAir) { airtimeCount++; inAir = true; }
    } else if (vertG > 0.72) {
      inAir = false;
    }
    const deg = Number(p.bankDeg) || 0, rad = (deg * Math.PI) / 180;
    const rawLat = Math.abs((v * v * (p.turn || 0) * K_CURV * Math.cos(rad) - PHYS.g * Math.sin(rad)) / PHYS.g);
    const latG = Math.abs(deg) >= 0.5 ? rawLat : rawLat * 0.88;
    if (latG > maxLateralG) maxLateralG = latG;
    if (i > 0) lateralJerk = Math.max(lateralJerk, Math.abs(latG - prevLat) / dtStep);
    prevLat = latG;
  }
  return {
    maxVerticalG: round2(clamp(maxVerticalG, 1.0, 6.5)),
    minVerticalG: round2(clamp(minVerticalG, -2.5, 2.0)),
    maxLateralG: round2(clamp(maxLateralG, 0, 5.0)),
    airtimeSec: round2(airtimeSec),
    airtimeCount,
    lateralJerk: round2(lateralJerk),
  };
}

// —— 能量模拟：重力势能换动能，摩擦和风阻慢慢吃掉速度；爬升轨保底 4m/s，弹射推到 22m/s，磁刹可控减速，水道有水流保底 ——
export const PHYS = Object.freeze({ g: 9.8, mu: 0.012, drag: 0.0009, chain: 4, launch: 22, current: 2.4, vmax: 30, stall: 0.6, brakeDecel: 7.5, brakeMin: 5.5 });
export function simulate(kind, nodes, samples = sampleTrack(nodes)) {
  const rule = TRACK_RULES[kind] || TRACK_RULES.coaster;
  if (!Array.isArray(nodes) || !nodes.length || !Array.isArray(samples) || samples.length < 2) {
    return { ok: false, stallAt: 0, stallSeg: 0, speeds: [rule.start], times: [0], duration: 0, maxSpeed: rule.start };
  }
  const speeds = [rule.start], times = [0];
  let v = rule.start, t = 0, maxSpeed = v;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i], type = nodes[a.seg]?.[3] || 'normal', ds = Math.max(1e-3, b.s - a.s), dy = b.y - a.y;
    if (type === 'launch' && kind === 'coaster') v = Math.max(v, PHYS.launch);
    let v2 = v * v - 2 * PHYS.g * dy - 2 * (PHYS.mu * PHYS.g + PHYS.drag * v * v) * ds;
    if (type === 'brake' && kind === 'coaster' && v > PHYS.brakeMin) v2 = Math.max(PHYS.brakeMin * PHYS.brakeMin, v2 - 2 * PHYS.brakeDecel * ds);
    if (type === 'chain' && dy > 0) v2 = Math.max(v2, PHYS.chain * PHYS.chain);
    if (kind === 'flume' && dy <= 0.02 * ds) v2 = Math.max(v2, PHYS.current * PHYS.current);
    if (v2 < PHYS.stall * PHYS.stall) return { ok: false, stallAt: i, stallSeg: a.seg, speeds, times, maxSpeed };
    const nv = Math.min(PHYS.vmax, Math.sqrt(v2));
    t += ds / Math.max(0.1, (v + nv) / 2);
    v = nv; maxSpeed = Math.max(maxSpeed, v);
    speeds.push(v); times.push(t);
  }
  return { ok: true, speeds, times, duration: t, maxSpeed, ...computeTrackForces(samples, speeds, times) };
}

// 最大落差：绕一圈半，记住走过的最高点，看后面最多掉下去多少。
function maxDrop(samples) {
  let peak = -Infinity, drop = 0;
  for (const p of [...samples, ...samples]) { peak = Math.max(peak, p.y); drop = Math.max(drop, peak - p.y); }
  return drop;
}
// 立体交叉：水平上几乎重合、上下错开 3m 以上的两段轨道（含另一条轨道），按次数计。
export function countCrossings(samples, other = []) {
  const pts = samples.filter((_, i) => i % 4 === 0), others = other.filter((_, i) => i % 4 === 0);
  let n = 0, cooldown = 0;
  for (let i = 0; i < pts.length; i++) {
    if (cooldown > 0) { cooldown--; continue; }
    const a = pts[i];
    const hit = pts.some((b, j) => Math.abs(i - j) > 12 && Math.abs(i - j) < pts.length - 12 && Math.hypot(a.x - b.x, a.z - b.z) < 2.5 && Math.abs(a.y - b.y) > 3)
      || others.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 2.5 && Math.abs(a.y - b.y) > 3);
    if (hit) { n++; cooldown = 6; }
  }
  return n;
}

function countNearMisses(samples, scenery) {
  if (!Array.isArray(scenery) || !scenery.length) return 0;
  const used = new Set();
  let count = 0, cd = 0;
  for (let i = 0; i < samples.length; i++) {
    if (cd > 0) { cd--; continue; }
    const p = samples[i];
    if (Math.abs(p.y) > 4.5) continue;
    for (let j = 0; j < scenery.length; j++) {
      if (used.has(j) || !Array.isArray(scenery[j])) continue;
      if (Math.hypot(p.x - numOr(scenery[j][1]), p.z - numOr(scenery[j][2])) <= 3.2) {
        used.add(j); count++; cd = 6; break;
      }
    }
  }
  return count;
}

// —— 自建过山车轨道 G 力与抛物线失重刺激度精准检定（基于真实能量积分速度与采样曲率） ——
export function evalTrackAirtimeAndGForce(rawNodes, opts = {}) {
  const list = Array.isArray(rawNodes) ? rawNodes : (Array.isArray(rawNodes?.nodes) ? rawNodes.nodes : []);
  if (list.length < 2) {
    return {
      maxVerticalG: 1, maxLateralG: 0, airtimeCount: 0, airtimeSec: 0, nearMissCount: 0,
      safetyRating: 100, thrillGrade: 'C', excitementBonus: 0, nauseaRisk: 0,
      isGoldenThrill: false, gForceExceeded: false, fairPrice: 22, fairPriceBonus: 0,
      fairPriceMult: 1, queueWillingness: 68, queueWillingnessBonus: 0,
      efn: { excitement: 1.0, fear: 1.0, nausea: 0.5 },
      tip: '轨道节点不足，建议搭建完整闭环。',
    };
  }
  let explicitG = 0;
  const normNodes = list.map((n, idx) => {
    if (Array.isArray(n)) {
      const base = [numOr(n[0]), numOr(n[1]), numOr(n[2]), n[3] || 'normal'];
      return Number.isFinite(n[4]) && Math.abs(n[4]) > 0 ? [...base, clamp(n[4], -65, 65)] : base;
    }
    explicitG = Math.max(explicitG, numOr(n?.gForce ?? n?.verticalG));
    const bank = numOr(n?.bankDeg);
    const base = [numOr(n?.x, idx * 10), numOr(n?.z), numOr(n?.y ?? n?.h ?? n?.height), n?.type || 'normal'];
    return Math.abs(bank) > 0 ? [...base, clamp(bank, -65, 65)] : base;
  });
  const kind = opts?.kind === 'flume' ? 'flume' : 'coaster';
  const samples = Array.isArray(opts?.samples) && opts.samples.length ? opts.samples : sampleTrack(normNodes);
  const sim = opts?.sim || simulate(kind, normNodes, samples);
  const ys = normNodes.map((n) => n[2]), maxY = Math.max(...ys), minY = Math.min(...ys), totalDrop = Math.max(0, maxY - minY);
  let speeds = sim.speeds || [], times = sim.times || [];
  if (!sim.ok && samples.length > 1) {
    speeds = [...speeds]; times = [...times];
    for (let i = speeds.length; i < samples.length; i++) {
      const p = samples[i], prev = samples[i - 1], ds = Math.max(1e-3, p.s - prev.s);
      const v = Math.max(PHYS.chain, Math.sqrt(Math.max(16, 2 * PHYS.g * Math.max(0, maxY - p.y) + 16)));
      speeds.push(v); times.push((times[i - 1] || 0) + ds / v);
    }
  }
  const forces = sim.ok && typeof sim.maxVerticalG === 'number'
    ? sim
    : computeTrackForces(samples, speeds, times);
  const maxVerticalG = round2(Math.min(6.5, Math.max(1.0, Math.max(forces.maxVerticalG, explicitG))));
  const maxLateralG = round2(Math.min(5.0, Math.max(0, forces.maxLateralG)));
  const airtimeCount = forces.airtimeCount || 0;
  const airtimeSec = round2(forces.airtimeSec || 0);
  const nearMissCount = countNearMisses(samples, opts?.scenery);
  const nearMissBonus = Math.min(20, nearMissCount * 4);
  const gForceExceeded = maxVerticalG > 4.8 || maxLateralG > 2.6;
  const gPenalty = Math.max(0, maxVerticalG - 4.6) * 24 + Math.max(0, maxLateralG - 2.4) * 22;
  const safetyRating = Math.round(Math.max(15, Math.min(100, 100 - gPenalty)));
  const excitementBonus = Math.round(airtimeCount * 14 + Math.min(4.8, maxVerticalG) * 9 + totalDrop * 0.9 + nearMissBonus);
  const overGNausea = Math.max(0, maxVerticalG - 4.8) * 32 + Math.max(0, maxLateralG - 2.6) * 26;
  const nauseaRisk = Math.round(Math.max(0, Math.min(100, maxLateralG * 15 + Math.max(0, maxVerticalG - 3.0) * 12 + airtimeCount * 2 + overGNausea)));
  const thrillGrade = (excitementBonus >= 52 || (airtimeCount >= 2 && maxVerticalG >= 2.8))
    ? 'S'
    : (excitementBonus >= 34 || (airtimeCount >= 1 && maxVerticalG >= 2.0))
      ? 'A'
      : (excitementBonus >= 18 || maxVerticalG >= 1.4)
        ? 'B'
        : 'C';
  const isGoldenThrill = (thrillGrade === 'S' || thrillGrade === 'A') && !gForceExceeded;
  const fairPriceBonus = gForceExceeded
    ? -Math.max(5, Math.round((maxVerticalG - 4.8) * 6 + Math.max(0, maxLateralG - 2.6) * 5))
    : isGoldenThrill
      ? (thrillGrade === 'S' ? 10 : 6) + Math.min(6, airtimeCount * 2)
      : (thrillGrade === 'B' ? 3 : 0);
  const fairPrice = Math.max(12, 24 + fairPriceBonus);
  const fairPriceMult = +(fairPrice / 24).toFixed(2);
  const queueWillingnessBonus = gForceExceeded
    ? -Math.round(20 + Math.max(0, maxVerticalG - 4.8) * 16)
    : isGoldenThrill
      ? (thrillGrade === 'S' ? 24 : 15) + Math.min(8, airtimeCount * 2)
      : (thrillGrade === 'B' ? 6 : 0);
  const queueWillingness = Math.max(20, Math.min(100, 68 + queueWillingnessBonus));
  const efn = {
    excitement: +(clamp(4.0 + excitementBonus * 0.075, 0.5, 9.9)).toFixed(1),
    fear: +(clamp(2.2 + maxVerticalG * 0.72 + maxLateralG * 0.65 + (gForceExceeded ? 1.8 : 0), 0.5, 9.9)).toFixed(1),
    nausea: +(clamp(1.0 + nauseaRisk * 0.085, 0.5, 9.9)).toFixed(1),
  };
  const tip = gForceExceeded
    ? `⚠️ 轨道G力超标（垂直 ${maxVerticalG}G > 4.8G），游客眩晕风险激增，建议平滑坡度或拉长坡底缓冲！`
    : isGoldenThrill
      ? `✨ 黄金刺激度（${thrillGrade}级 · 抛物线失重 ${airtimeCount} 次），G力安全，合理溢价上限提升至 ${fairPrice} 噗灵！`
      : `💡 轨道平顺安全（垂直 ${maxVerticalG}G），可增加抛物线落差提升失重感与票价上限。`;
  return {
    maxVerticalG, maxLateralG, airtimeCount, airtimeSec, nearMissCount,
    safetyRating, thrillGrade, excitementBonus, nauseaRisk,
    isGoldenThrill, gForceExceeded, fairPrice, fairPriceBonus,
    fairPriceMult, queueWillingness, queueWillingnessBonus, efn, tip,
  };
}

export function trackStats(kind, nodes, other, scenery = null) {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const samples = sampleTrack(safeNodes), sim = simulate(kind, safeNodes, samples);
  const types = safeNodes.map((n) => n?.[3] || 'normal');
  const gEval = evalTrackAirtimeAndGForce(safeNodes, { kind, scenery, samples, sim });
  return {
    ...gEval,
    gForce: gEval,
    length: samples.total, duration: sim.ok ? sim.duration : 0, maxSpeed: sim.maxSpeed, drop: maxDrop(samples),
    special: types.filter((t) => t !== 'normal' && t !== 'chain').length,
    splash: types.filter((t) => t === 'splash').length,
    crossings: countCrossings(samples, other || []),
    ok: sim.ok,
  };
}

export const PARK_TRACKS = Object.freeze({
  defaultTrack,
  evalTrackAirtimeAndGForce,
  sampleTrack,
  simulate,
  trackStats,
  DEFAULT_TRACKS,
  TRACK_RULES,
  setBank,
  autoBankTrack,
  nodeBank,
});
Object.defineProperty(defaultTrack, 'PARK_TRACKS', { value: PARK_TRACKS, configurable: true });

// —— 检定：先查硬规则（锚点数、范围、坡度、贴海段、避开浮岛），再跑一圈沙袋测试车 ——
const tip = (node, text) => ({ node, text });
export function checkTrack(kind, nodes, samples = null) {
  const rule = TRACK_RULES[kind], issues = [];
  if (!Array.isArray(nodes) || nodes.length < rule.nodes[0] || nodes.length > rule.nodes[1]) return { ok: false, issues: [tip(0, `锚点要在 ${rule.nodes[0]}～${rule.nodes[1]} 个之间`)] };
  const [sx, sz, sy] = rule.station;
  if (nodes[0][0] !== sx || nodes[0][1] !== sz || nodes[0][2] !== sy) issues.push(tip(0, '站台锚点不能移动'));
  nodes.forEach((n, i) => {
    const [x, z, y, type] = n, a = rule.area;
    if (x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1) issues.push(tip(i, `第 ${i} 号桩跑出建造海域了`));
    if (y < rule.y[0] || y > rule.y[1]) issues.push(tip(i, `第 ${i} 号桩高度要在 ${rule.y[0]}～${rule.y[1]} 米之间`));
    if (!segmentOf(type).kinds.includes(kind) || !SEGMENT_IDS.includes(type)) issues.push(tip(i, `「${segmentOf(type).name}」不能用在${rule.name}上`));
    const next = nodes[(i + 1) % nodes.length], flat = Math.hypot(next[0] - x, next[1] - z);
    if (flat < 4) issues.push(tip(i, `第 ${i} 号和第 ${(i + 1) % nodes.length} 号桩挨得太近了`));
    if (flat > 45) issues.push(tip(i, `第 ${i} 号到下一根桩太远了，中间插一根桩吧`));
    if (type === 'splash' && (y > SPLASH_MAX_Y || next[2] > SPLASH_MAX_Y)) issues.push(tip(i, '掠浪水花轨两头都要贴着海面（3.5 米以下）'));
  });
  if (issues.length) return { ok: false, issues };
  const pts = samples || sampleTrack(nodes);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], flat = Math.hypot(b.x - a.x, b.z - a.z);
    if (flat > 1e-3 && Math.abs(b.y - a.y) / flat > rule.maxSlope) { issues.push(tip(a.seg, `第 ${a.seg} 号桩后面这段太陡了，桩拉开一点或者把高度差调小`)); break; }
  }
  for (const p of pts) if (Math.hypot(p.x - ISLAND.x, p.z - ISLAND.z) < ISLAND.clear) { issues.push(tip(p.seg, '轨道擦到浮岛了，往海那边挪一挪')); break; }
  if (pts.some((p) => p.y < 0.6)) issues.push(tip(pts.find((p) => p.y < 0.6).seg, '这一段沉到水里了，把两头的桩抬高一点'));
  if (issues.length) return { ok: false, issues };
  const sim = simulate(kind, nodes, pts);
  const gEval = evalTrackAirtimeAndGForce(nodes);
  if (!sim.ok) {
    const n = sim.stallSeg;
    return { ok: false, issues: [tip(n, `这里的坡太陡啦，第 ${n} 号桩后面冲不上去。把前一个坡拉高一点，或者加一段【咔哒爬升轨】就能冲过去咯！`)], sim, gForce: gEval };
  }
  return { ok: true, issues: [], sim, gForce: gEval, ...gEval };
}

// 编辑操作：都返回新数组，不改原数组；越界的数值就地夹紧，已有有效非零侧倾角予以保留。
const withBank = (base, n) => (Array.isArray(n) && n.length >= 5 && Number.isFinite(n[4]) && Math.abs(n[4]) > 0 ? [...base, round1(clamp(n[4], -65, 65))] : base);
export function moveNode(kind, nodes, i, x, z) {
  if (i === 0) return nodes;
  const a = TRACK_RULES[kind].area;
  return nodes.map((n, k) => (k === i ? withBank([round1(clamp(x, a.x0, a.x1)), round1(clamp(z, a.z0, a.z1)), n[2], n[3]], n) : n));
}
export function setHeight(kind, nodes, i, y) {
  if (i === 0) return nodes;
  const r = TRACK_RULES[kind].y;
  return nodes.map((n, k) => (k === i ? withBank([n[0], n[1], round1(clamp(y, r[0], r[1])), n[3]], n) : n));
}
export function setSegment(kind, nodes, i, type) {
  if (!segmentOf(type).kinds.includes(kind) || !SEGMENT_IDS.includes(type)) return nodes;
  return nodes.map((n, k) => (k === i ? withBank([n[0], n[1], n[2], type], n) : n));
}
export function setBank(kind, nodes, i, bankDeg) {
  if (i === 0 || kind !== 'coaster' || !Array.isArray(nodes)) return nodes;
  const deg = round1(clamp(Number(bankDeg) || 0, -65, 65));
  return nodes.map((n, k) => {
    if (k !== i) return n;
    const base = [n[0], n[1], n[2], n[3]];
    return Math.abs(deg) < 0.5 ? base : [...base, deg];
  });
}
export function autoBankTrack(kind, nodes) {
  if (!Array.isArray(nodes) || kind !== 'coaster' || nodes.length < 3) return nodes;
  const pts = sampleTrack(nodes, 0.5);
  if (pts.length < 2) return nodes;
  const sim = simulate(kind, nodes, pts);
  const maxY = Math.max(...nodes.map((n) => numOr(n?.[2])));
  const startIdx = new Array(nodes.length).fill(0);
  for (let i = pts.length - 1; i >= 0; i--) startIdx[pts[i].seg] = i;
  return nodes.map((n, i) => {
    const base = [n[0], n[1], n[2], n[3]];
    if (i === 0) return base;
    const center = startIdx[i];
    let best = 0;
    for (let d = -6; d <= 6; d++) {
      const k = (center + d + pts.length) % pts.length;
      const v = k < sim.speeds.length ? sim.speeds[k] : Math.sqrt(Math.max(25, 2 * PHYS.g * Math.max(0, maxY - pts[k].y) + 25));
      const deg = (Math.atan((v * v * pts[k].turn * K_CURV) / PHYS.g) * 180) / Math.PI;
      if (Math.abs(deg) > Math.abs(best)) best = deg;
    }
    const deg = round1(clamp(best, -55, 55));
    return Math.abs(deg) < 1.5 ? base : [...base, deg];
  });
}
export function insertNode(kind, nodes, i) {
  if (nodes.length >= TRACK_RULES[kind].nodes[1]) return nodes;
  const a = nodes[i], b = nodes[(i + 1) % nodes.length];
  const mid = [round1((a[0] + b[0]) / 2), round1((a[1] + b[1]) / 2), round1((a[2] + b[2]) / 2), 'normal'];
  return [...nodes.slice(0, i + 1), mid, ...nodes.slice(i + 1)];
}
export function removeNode(kind, nodes, i) {
  if (i === 0 || nodes.length <= TRACK_RULES[kind].nodes[0]) return nodes;
  return nodes.filter((_, k) => k !== i);
}

export function validTrackShape(kind, raw) {
  const rule = TRACK_RULES[kind];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  if (typeof raw.ok !== 'boolean' || !Array.isArray(raw.nodes) || raw.nodes.length < rule.nodes[0] || raw.nodes.length > rule.nodes[1]) return false;
  return raw.nodes.every((n) => Array.isArray(n)
    && (n.length === 4 || (n.length === 5 && Number.isFinite(n[4]) && Math.abs(n[4]) <= 65))
    && n.slice(0, 3).every(Number.isFinite)
    && Math.abs(n[0]) <= 100 && Math.abs(n[1]) <= 100 && n[2] >= 0 && n[2] <= 40 && SEGMENT_IDS.includes(n[3]));
}
