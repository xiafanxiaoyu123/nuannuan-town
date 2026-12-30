// 游乐园“活起来”的部分：游客与渡轮、设施上的真实乘骑游客、手持气球、大喵团长巡游、空跑的过山车与漂流船、
// 轨道机关、昼夜灯光、连携与绑定虚线。规则都在 shared/park-crowd.js，热力图与大秀演艺已拆至 park-show-heatmap.js。
import { THREE, cbox, sph, cyl, glow, glowMats, textPlane, group, disposeSceneResources } from '../../core/kit.js';
import { scratch } from '../../core/kernel.js';
import { app } from '../../core/app.js';
import { S, save } from '../../core/state.js';
import { advanceClock } from '../../core/gametime.js';
import { ui } from '../../ui/ui.js';
import { Character, Momo, randomNpcLook } from '../../models/character.js';
import { RESIDENTS, RESIDENT_LAYOUT } from '../../live/people.js';
import { nightAmount } from '../../shared/calendar.js';
import { TRACK_KINDS, simulate } from '../../shared/park-tracks.js';
import {
  synergies, isTrigger, rideLayout, weatherOf, sequenceOf,
  connectedPathTiles, clampToPathTile, pathDirVec, normalizePathDir,
} from '../../shared/park-scenery.js';
import { createCrowd, stepCrowd, recordLeavers, showWindow } from '../../shared/park-crowd.js';
import { settleCrowdSales } from '../../shared/park-economy.js';
import {
  parkStar, rideUnlocked, PARK_RIDE_IDS, rideOf, staffRoleOf, sceneryUid, ensureShopStat,
  advanceParkDay, createSpatialHeatGrid, crowdCapForQuality,
} from '../../shared/seaside-park.js';
import {
  dolphinCar, shellBoat, ferryBoat, frames, guestAccessoryMesh, staffRoleProp, securityMarkerMesh,
} from '../../models/park-builds.js';
import { FxLayer, dashedLines } from '../../models/park-fx.js';
import {
  setHeatmapMode, rebuildHeatmapLayer, syncWeatherEffect,
  startShowDirector, stepShowDirector, stopShowDirector, setNeonLights, setShowCalm,
} from './park-show-heatmap.js';

const DAY = new THREE.Color('#a9def5'), NIGHT = new THREE.Color('#1d2552');
const FERRY_SEA = new THREE.Vector3(-72, -0.7, 48), FERRY_DOCK = new THREE.Vector3(-25.2, -0.7, 25.2);
const tmp = new THREE.Vector3(), tmp2 = tmp.clone(), tmpQ = new THREE.Quaternion(), tmpMat = new THREE.Matrix4();

const RIDE_SEAT_SPECS = {
  carousel: (md, idx) => ({ node: md.userData.horses[(idx % 6) + 2]?.g, x: 0, y: 0.22, z: -0.1, pose: 'sit', flip: false }),
  teacup: (md, idx) => ({ node: md.userData.others[idx % md.userData.others.length]?.g, x: 0, y: 0.45, z: 0, pose: 'sit', flip: false }),
  pirate: (md, idx) => {
    const sx = [-2.1, -0.85, 0.85, 2.1][idx % 4];
    return { node: md.userData.ship, x: sx, y: 0.95 + Math.abs(sx) * 0.08, z: idx % 2 === 0 ? -0.26 : 0.26, pose: 'cheer', flip: false };
  },
  balloon: (md, idx) => ({ node: md, x: (idx - 1.5) * 0.95, y: 0.22, z: 1.95, pose: 'cheer', flip: true }),
  swan: (md, idx) => ({ node: md.userData.others?.[idx % md.userData.others.length]?.g, x: 0, y: 0.42, z: 0.12, pose: 'sit', flip: true }),
  swing: (md, idx) => ({ node: md.userData.chairs?.[(idx % 6) + 2]?.seat, x: 0, y: 0.12, z: 0, pose: 'cheer', flip: false }),
  bumper: (md, idx) => ({ node: md.userData.rivals?.[idx % md.userData.rivals.length]?.g, x: 0, y: 0.34, z: 0.1, pose: 'cheer', flip: true }),
  ferris: (md, idx) => {
    const cabin = md.userData.cabins?.[(idx % 6) + 1]?.cabin;
    return { node: cabin || md.userData.gondolas?.[(idx % 6) + 1]?.g, x: 0, y: cabin ? -0.85 : -1.42, z: 0, pose: 'sit', flip: false };
  },
};

function pickNextTileIdx(tiles, curIdx, walker, goal) {
  const [cx, cz, , rawDir] = tiles[curIdx];
  const [ax, az] = pathDirVec(normalizePathDir(rawDir ?? 0));
  const hasGoal = Boolean(goal && Number.isFinite(goal.x) && Number.isFinite(goal.z));
  const curGoalD = hasGoal ? Math.hypot(cx - goal.x, cz - goal.z) : 0;
  let nextIdx = curIdx, bestScore = Infinity;
  for (let j = 0; j < tiles.length; j++) {
    if (j === curIdx) continue;
    const vx = tiles[j][0] - cx, vz = tiles[j][1] - cz, dist = Math.hypot(vx, vz);
    if (dist < 0.4 || dist > 1.55) continue;
    const align = (vx * ax + vz * az) / dist;
    const isBack = Math.hypot(tiles[j][0] - walker.lastX, tiles[j][1] - walker.lastZ) < 0.45;
    const turnBias = (((walker.seed || 0) + j) % 3) * 0.04;
    const goalDelta = hasGoal ? Math.hypot(tiles[j][0] - goal.x, tiles[j][1] - goal.z) - curGoalD : 0;
    const score = (isBack ? 20 : 0) + (align >= 0.35 ? 0.2 : align >= -0.25 ? 1.1 : 3.5) + dist * 0.2 + turnBias + goalDelta * 1.65;
    if (score < bestScore) { bestScore = score; nextIdx = j; }
  }
  return nextIdx;
}

// 让员工与巡游大喵严格沿着 1m 相邻连通地砖与引导箭头方向逐格行进，绝不踏出地砖范围
function stepTileWalker(walker, tiles, speed, dt, goal = null) {
  if (!tiles.length) return;
  const onTile = Number.isFinite(walker.x) && Number.isFinite(walker.z)
    && tiles.some(([tx, tz]) => Math.abs(walker.x - tx) <= 0.5 && Math.abs(walker.z - tz) <= 0.5);
  const validTarget = Number.isFinite(walker.tx) && Number.isFinite(walker.tz)
    && tiles.some(([tx, tz]) => Math.hypot(tx - walker.tx, tz - walker.tz) < 0.45);
  if (!Number.isFinite(walker.x) || !Number.isFinite(walker.z)) {
    const start = tiles[(walker.seed || 0) % tiles.length];
    walker.x = walker.tx = walker.lastX = start[0];
    walker.z = walker.tz = walker.lastZ = start[1];
    walker.rotY = 0;
  } else if (!onTile || !validTarget || Math.hypot(walker.tx - walker.x, walker.tz - walker.z) > 1.95) {
    const [cx, cz, tx, tz] = clampToPathTile(tiles, walker.x, walker.z, 0.18);
    if (!onTile) { walker.x = cx; walker.z = cz; }
    walker.tx = tx; walker.tz = tz;
  }
  let rem = speed * (Number.isFinite(dt) && dt > 0 ? dt : 0);
  for (let iter = 0; iter < 6 && rem > 1e-4; iter++) {
    const dx = walker.tx - walker.x, dz = walker.tz - walker.z, d = Math.hypot(dx, dz);
    if (d > rem) {
      walker.x += (dx / d) * rem; walker.z += (dz / d) * rem;
      walker.rotY = Math.atan2(dx, dz);
      break;
    }
    walker.x = walker.tx; walker.z = walker.tz; rem -= d;
    let curIdx = 0, bestCur = Infinity;
    for (let i = 0; i < tiles.length; i++) {
      const cd = Math.hypot(tiles[i][0] - walker.x, tiles[i][1] - walker.z);
      if (cd < bestCur) { bestCur = cd; curIdx = i; }
    }
    const [cx, cz] = tiles[curIdx], nextIdx = pickNextTileIdx(tiles, curIdx, walker, goal);
    walker.lastX = cx; walker.lastZ = cz;
    if (nextIdx === curIdx) { walker.tx = cx; walker.tz = cz; break; }
    walker.tx = tiles[nextIdx][0]; walker.tz = tiles[nextIdx][1];
    const ndx = walker.tx - cx, ndz = walker.tz - cz;
    if (Math.hypot(ndx, ndz) > 1e-4) walker.rotY = Math.atan2(ndx, ndz);
  }
  const [cx, cz] = clampToPathTile(tiles, walker.x, walker.z, 0.18);
  walker.x = cx; walker.z = cz;
}

function heldBalloon(seed = 0) {
  const colors = ['#ff8fb1', '#7cc8ff', '#ffe07a', '#b9a2ff', '#8fe3a8'];
  const c = colors[seed % colors.length], g = group();
  g.add(cyl(0.012, 0.012, 0.95, '#ffffff', 0, 0.1, 0, { seg: 5, cast: false }), sph(0.24, glow(c, c, 0.25, 0.7), 0, 1.18, 0, { sy: 1.15, cast: false }));
  return g;
}

function heldSnackMesh(kind = 'drink') {
  const g = group();
  g.userData.kind = kind;
  if (kind === 'drink') {
    g.add(
      cyl(0.072, 0.052, 0.18, '#ffd6e7', 0, 0, 0, { seg: 8, cast: false }),
      sph(0.072, '#fff8ee', 0, 0.095, 0, { sy: 0.65, cast: false }),
      cyl(0.012, 0.012, 0.16, '#ff8fb1', 0.02, 0.15, 0, { rz: -0.2, seg: 6, cast: false }),
    );
  } else {
    g.add(
      cyl(0.082, 0.072, 0.038, '#f2b866', 0, -0.035, 0, { seg: 8, cast: false }),
      cbox(0.145, 0.032, 0.145, '#ffd447', 0, 0, 0, { cast: false }),
      sph(0.082, '#f2b866', 0, 0.028, 0, { sy: 0.55, cast: false }),
    );
  }
  return g;
}

// 从头部/节点卸下纪念品头饰并清空引用，绝不释放 kit.js 池化共享材质。
function detachAccessory(m) {
  if (!m?.accessory) return;
  m.accessory.removeFromParent();
  m.accessory = null;
  m.accessoryKind = null;
}

// 从员工节点卸下岗位帽饰（同样使用 kit.js 池化共享材质，仅脱挂不释放）。
function detachStaffProp(m) {
  if (!m?.prop) return;
  m.prop.removeFromParent();
  m.prop = null;
  m.role = null;
}

function uidHash(uid) {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function staffBadgeSpec(rt) {
  const role = staffRoleOf(rt.role) || { icon: '👤', name: '员工' };
  const lv = rt.lv || 1;
  if (rt.pursueId) return { key: `${rt.role}|${lv}|pursue`, text: `${role.icon} ★${lv} 🚨追捕`, col: '#ff9f43' };
  if (rt.state === 'strike') return { key: `${rt.role}|${lv}|strike`, text: `${role.icon} ★${lv} ⚠️罢工`, col: '#ff7a7a' };
  if (rt.state === 'resting') return { key: `${rt.role}|${lv}|rest`, text: `${role.icon} ★${lv} 🍵休息`, col: '#8fe3a8' };
  if (rt.state === 'seek_rest') return { key: `${rt.role}|${lv}|seek`, text: `${role.icon} ★${lv} 🚶去休息`, col: '#9cf6ff' };
  return { key: `${rt.role}|${lv}|work`, text: `${role.icon} ★${lv}`, col: '#ffe58a' };
}

function syncStaffMember(life, rt, tiles, cam, dt) {
  let m = life.staffModels.get(rt.uid);
  const rx = Number.isFinite(rt.x) ? rt.x : 0, rz = Number.isFinite(rt.z) ? rt.z : 12;
  if (!m) {
    const ch = new Character({ ...randomNpcLook(12 + (uidHash(rt.uid) % 36)), acc: { acc: 'none' } });
    ch.root.scale.setScalar(0.92);
    life.staffRoot.add(ch.root);
    const start = clampToPathTile(tiles, rx, rz, 0.22);
    m = { ch, badge: null, badgeKey: '', prop: null, role: null, wx: start[0], wz: start[1], lx: start[0], lz: start[1], rotY: 0 };
    life.staffModels.set(rt.uid, m);
  }
  if (m.role !== rt.role || !m.prop) {
    detachStaffProp(m);
    const host = m.ch.head || m.ch.root, prop = staffRoleProp(rt.role);
    prop.position.set(0, host === m.ch.head ? 0.72 : 1.47, 0.01);
    prop.scale.setScalar(1.06);
    host.add(prop);
    m.prop = prop; m.role = rt.role;
  }
  const spec = staffBadgeSpec(rt);
  if (m.badgeKey !== spec.key) {
    if (m.badge) { m.badge.removeFromParent(); disposeSceneResources(m.badge); }
    m.badge = textPlane(spec.text, { size: 44, height: 0.65, bg: 'rgba(29,37,82,0.88)', color: spec.col });
    m.badge.position.set(0, 2.48, 0); m.ch.root.add(m.badge); m.badgeKey = spec.key;
  }
  const tgt = clampToPathTile(tiles, rx, rz, 0.22);
  const gap = Math.hypot(tgt[0] - m.wx, tgt[1] - m.wz);
  const alpha = dt > 0 ? Math.min(1, 1 - Math.exp(-dt * 10)) : 1;
  const nx = gap > 4.5 ? tgt[0] : m.wx + (tgt[0] - m.wx) * alpha;
  const nz = gap > 4.5 ? tgt[1] : m.wz + (tgt[1] - m.wz) * alpha;
  const safe = clampToPathTile(tiles, nx, nz, 0.22);
  const wx = safe[0], wz = safe[1], dx = wx - m.lx, dz = wz - m.lz;
  if (Math.hypot(dx, dz) > 1e-4) m.rotY = Math.atan2(dx, dz);
  else if (Math.hypot(tgt[0] - wx, tgt[1] - wz) > 1e-3) m.rotY = Math.atan2(tgt[0] - wx, tgt[1] - wz);
  m.wx = wx; m.wz = wz; m.lx = wx; m.lz = wz;
  m.ch.root.position.set(wx, 0.2, wz);
  if (rt.state === 'resting') { m.ch.root.visible = false; return; }
  m.ch.root.visible = true;
  m.ch.root.rotation.y = m.rotY || 0;
  const moving = (Math.hypot(dx, dz) > 1e-4 || gap > 0.04) && rt.state !== 'strike';
  m.ch.targetMove = moving ? 1 : 0;
  m.ch.setPose(rt.role === 'entertainer' && !moving && rt.state === 'working' ? 'cheer' : 'idle');
  m.ch.update(dt);
  if (m.badge) m.badge.quaternion.copy(m.ch.root.quaternion).invert().multiply(cam.quaternion);
}

export class ParkLife {
  constructor(view) {
    this.view = view;
    this.fx = new FxLayer(view.scene, view.camera);
    this.root = new THREE.Group(); view.scene.add(this.root);
    this.staffRoot = new THREE.Group(); view.scene.add(this.staffRoot);
    this.litterRoot = new THREE.Group(); view.scene.add(this.litterRoot);
    this.heatmapRoot = new THREE.Group(); view.scene.add(this.heatmapRoot);
    this.heatGridRoot = new THREE.Group(); view.scene.add(this.heatGridRoot);
    this.weatherRoot = new THREE.Group(); view.scene.add(this.weatherRoot);
    this.securityRoot = new THREE.Group(); view.scene.add(this.securityRoot);
    this.securitySig = '';
    this.weatherId = null; this.staffModels = new Map(); this.heatmapMode = 'off';
    this.models = new Map(); this.pending = []; this.trains = {}; this.show = null;
    this.saveIn = 10; this.rateIn = 0; this.heatIn = 0; this.teasedDay = -1; this.cashFloatCd = 0;
    this.lastLedgerDay = S.gday || 0;
    this.postponedDay = -1;
    this.calmShow = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    this.heatGrid = createSpatialHeatGrid(4);
    this.crowd = createCrowd((S.park.rep.visitors || 0) * 31 + (S.gday || 0) * 7 + 1);
    this.crowd.maxCap = crowdCapForQuality(app.quality || 'mid');
    this.residents = RESIDENTS.map((p) => ({ id: p.id, name: p.name, look: RESIDENT_LAYOUT[p.id]?.look ?? 0 }));
    this.ferry = ferryBoat(); this.ferry.position.copy(FERRY_SEA); this.ferry.visible = false; view.scene.add(this.ferry);
    this.bubbleCache = {}; this.lines = null;
    this.rebuildLinks();
    this.syncWeather(0);
  }

  get litter() { return this.crowd?.litter || []; }

  markHeatDirty(x, z, radius = 12) {
    if (Number.isFinite(x) && Number.isFinite(z)) this.heatGrid?.markDirty(x, z, radius);
    else this.heatGrid?.sync(S.park, this.heatRuntime());
  }

  heatRuntime() {
    const dirtyFacilities = this._dirtyFacilities ||= [];
    dirtyFacilities.length = 0;
    const sc = S.park.scenery || [];
    const rd = S.park.ops?.restroomDirty;
    for (let i = 0; i < sc.length; i++) {
      if (sc[i]?.[0] !== 'sv_toilet') continue;
      const statObj = ensureShopStat(this.crowd, S.park, i) || this.crowd?.shopStats?.[i];
      const isDirty = (Array.isArray(rd) && rd.includes(i)) || Boolean(rd && typeof rd === 'object' && rd[i]) || (statObj?.dirt || 0) >= 65;
      if (isDirty) dirtyFacilities.push(i);
    }
    const lit = this.litter;
    if (lit.length >= 6) {
      for (let i = 0; i < lit.length; i++) {
        const l = lit[i];
        if (l) dirtyFacilities.push({ x: l.x ?? l[0], z: l.z ?? l[1] });
      }
    }
    const rt = this._heatRt ||= {};
    rt.litter = lit;
    rt.dirtyFacilities = dirtyFacilities;
    rt.shopStats = this.crowd?.shopStats;
    rt.visitors = this.crowd?.visitors;
    return rt;
  }

  // —— 连携与绑定虚线 ——
  rebuildLinks() {
    if (this.lines) { this.lines.removeFromParent(); disposeSceneResources(this.lines); }
    const v = this.view, park = S.park;
    this.links = synergies(park, v.samples);
    const gold = this.links.filter((x) => x.active).flatMap((x) => x.to.map(([tx, tz]) => [[x.from[0], 0.35, x.from[1]], [tx, 0.35, tz]]));
    const pink = park.scenery.map((e) => (isTrigger(e[0]) && e[4] ? [e, this.nodePoint(e[4])] : null)).filter((x) => x && x[1]).map(([e, p]) => [[e[1], 1, e[2]], [p.x, p.y, p.z]]);
    this.lines = new THREE.Group();
    this.lines.add(dashedLines(gold, '#ffcf3d'), dashedLines(pink, '#ff7fa8'));
    v.scene.add(this.lines);
    this.ratings = null;
    this.heatGrid?.sync(park, this.heatRuntime());
    this.rebuildHeatmap?.();
    for (const k of TRACK_KINDS) if (this.trains[k]?.mesh) { this.trains[k].mesh.removeFromParent(); disposeSceneResources(this.trains[k].mesh); }
    this.trains = {};
  }
  nodeSample(kind, n) { return this.view.samples[kind]?.findIndex((p) => p.seg === n) ?? -1; }
  nodePoint(b) { const i = this.nodeSample(b.k, b.n); return i >= 0 ? this.view.samples[b.k][i] : null; }

  trackTick(kind, passed, to = -1) {
    let fired = 0;
    const sc = S.park.scenery, useFn = typeof passed === 'function';
    for (let i = 0; i < sc.length; i++) {
      const e = sc[i];
      if (!isTrigger(e[0]) || e[4]?.k !== kind) continue;
      const idx = this.nodeSample(kind, e[4].n);
      if (idx < 0) continue;
      const hit = useFn ? passed(idx) : (passed <= to ? idx > passed && idx <= to : idx > passed || idx <= to);
      if (!hit) continue;
      this.pending.push({ at: this.view.time + e[4].d, i }); fired++;
    }
    return fired;
  }
  fire(i) {
    const e = S.park.scenery[i]; if (!e) return;
    const y = this.view.sceneryMeshes[i]?.position.y ?? 0;
    const at = scratch.v3(0, e[1], y, e[2]);
    if (e[0] === 'tr_fountain') this.fx.fountain(at);
    else if (e[0] === 'tr_confetti') this.fx.burst(scratch.v3(1, e[1], y + 2, e[2]), 'confetti');
    else if (e[0] === 'tr_bubble') this.fx.bubbles(at);
    else if (e[0] === 'tr_dolphin') this.fx.dolphin(at.clone());
  }
  fireAllTriggers() {
    let count = 0;
    S.park.scenery.forEach((e, i) => { if (isTrigger(e[0])) { this.fire(i); count++; } });
    this.fx.burst(scratch.v3(0, 0, 3.8, 6), 'confetti');
    this.fx.fountain(scratch.v3(1, 0, 0.2, -2));
    [-12, 0, 12].forEach((x, k) => this.pending.push({ at: this.view.time + k * 0.35, rocket: [x, k === 1 ? 'willow' : 'peony'] }));
    return count;
  }

  // 大厅八座固定游乐设施空转动画（故障停机即可靠度 < 25% 且玩家未进舱时，速度置 0 停转）
  stepIdleRides(dt, t = this.view.time, m = this.view.models, inRide = Boolean(this.view.ride)) {
    if (inRide) return;
    if (this.view.glowRoot) for (const g of this.view.glowRoot.children) g.rotation.y = t * 0.3;
    if (this.view.liveryRoot) for (const g of this.view.liveryRoot.children) g.rotation.y = -t * 0.45;
    const sp = (id) => ((this.ratings?.[id]?.reliability ?? 100) < 25 && this.view.ride?.id !== id) ? 0 : sequenceOf(S.park.ops?.sequences?.[id]).speedMult;
    const cSp = sp('carousel'), fSp = sp('ferris'), pSp = sp('pirate'), tSp = sp('teacup');
    if (m.carousel && cSp > 0) {
      m.carousel.userData.spin.rotation.y = t * 0.6 * cSp;
      m.carousel.userData.horses.forEach((h2, idx) => {
        const ph = t * 2.1 * cSp + (h2.phase ?? idx * 0.9);
        h2.g.position.y = h2.baseY + Math.sin(ph) * 0.32; h2.g.rotation.x = Math.cos(ph) * 0.07;
      });
    }
    if (m.ferris && fSp > 0) {
      const wRot = t * 0.08 * fSp;
      m.ferris.userData.wheel.rotation.z = wRot;
      for (const gd of m.ferris.userData.gondolas) {
        gd.g.rotation.z = -wRot + Math.sin(t * 1.25 + gd.a * 2) * 0.025;
        gd.g.rotation.x = Math.cos(t * 0.95 + gd.a) * 0.015;
      }
    }
    if (m.pirate) m.pirate.userData.pivot.rotation.z = pSp > 0 ? Math.sin(t * 0.9 * pSp) * 0.5 : 0;
    if (m.teacup && tSp > 0) m.teacup.userData.pot.rotation.y = t * 0.4 * tSp;
    if (m.swan && sp('swan') > 0) {
      const k = sp('swan');
      for (const o of m.swan.userData.others) {
        const a = o.a + t * 0.35 * k, w = t * 2.2 + o.a * 2;
        o.g.position.set(Math.cos(a) * 3.1, 0.29 + Math.sin(w) * 0.026, Math.sin(a) * 3.1);
        o.g.rotation.set(Math.cos(w) * 0.022, -a, Math.sin(w * 0.8) * 0.025);
      }
    }
    if (m.swing) {
      const k = sp('swing');
      if (k > 0) m.swing.userData.canopy.rotation.y = t * 0.7 * k;
      m.swing.userData.canopy.position.y = 5.8 + (k > 0 ? Math.sin(t * 0.9 * k) * 0.32 : 0);
      m.swing.userData.canopy.rotation.z = k > 0 ? Math.sin(t * 1.2 * k) * 0.05 : 0;
      for (const c of m.swing.userData.chairs) {
        c.pivot.rotation.z = k > 0 ? 0.26 + 0.1 * k + Math.sin(t * 1.5 * k + c.a) * (0.06 * k) : 0;
        c.pivot.rotation.x = k > 0 ? -0.04 * k + Math.cos(t * 1.2 * k + c.a) * 0.022 : 0;
      }
    }
    if (m.bumper && sp('bumper') > 0) {
      const k = sp('bumper');
      m.bumper.userData.rivals.forEach((rv, i) => {
        const a = rv.a + t * 0.55 * k * (i % 2 ? 1 : -1);
        rv.g.position.set(Math.cos(a) * 2.8, 0.29 + Math.sin(t * 2.5 + i) * 0.022, Math.sin(a) * 2.8);
        rv.g.rotation.set(0, -a, Math.cos(t * 2.1 + i) * 0.025);
      });
    }
  }

  // 空跑：试车通过的轨道上一直有车在跑（玩家正坐着或正在改的那条除外），车开过桩就触发机关。
  stepTrains(dt) {
    const v = this.view;
    for (const kind of TRACK_KINDS) {
      const busy = v.ride?.id === kind || v.editor?.kind === kind || !v.tracks[kind].ok;
      let tr = this.trains[kind];
      if (busy) { if (tr) tr.mesh.visible = false; continue; }
      if (!tr) {
        const S2 = v.samples[kind], sim = simulate(kind, v.tracks[kind].nodes, S2);
        if (!sim.ok) continue;
        tr = this.trains[kind] = { S: S2, F: frames(S2, kind === 'coaster' ? 6 : 0), sim, s: 0, idx: 0, mesh: kind === 'coaster' ? dolphinCar() : shellBoat() };
        v.scene.add(tr.mesh);
      }
      tr.mesh.visible = true;
      const n = tr.S.length, from = tr.idx;
      tr.s = (tr.s + (tr.sim.speeds[tr.idx] || 3) * dt) % tr.S.total;
      tr.idx = Math.min(n - 1, Math.floor((tr.s / tr.S.total) * n));
      this.trackTick(kind, from, tr.idx);
      const f = tr.F[tr.idx];
      tr.mesh.position.copy(f.P).addScaledVector(f.U, kind === 'flume' ? 0.05 : 0);
      tr.mesh.quaternion.setFromRotationMatrix(tmpMat.makeBasis(f.L, f.U, tmp2.copy(f.T).negate()));
    }
  }

  // —— 游客 ——
  env() {
    const v = this.view, park = S.park;
    if (!this.ratings || this.rateIn <= 0) {
      this.ratings = Object.fromEntries(PARK_RIDE_IDS.map((id) => [id, v.rating(id)]));
      this.rateIn = 4;
    }
    this.rideNames ||= Object.fromEntries(PARK_RIDE_IDS.map((id) => [id, rideOf(id).name]));
    const open = this._openRides ||= [];
    open.length = 0;
    for (let i = 0; i < PARK_RIDE_IDS.length; i++) {
      const id = PARK_RIDE_IDS[i];
      if (rideUnlocked(park, id) && (!rideOf(id).custom || v.tracks[id].ok)) open.push(id);
    }
    let parade = null;
    if (this.momo) {
      parade = this._paradePos ||= { x: 0, z: 0 };
      parade.x = this.momo.root.position.x; parade.z = this.momo.root.position.z;
    }
    const cap = crowdCapForQuality(app.quality || 'mid');
    this.crowd.maxCap = cap;
    const envObj = this._envObj ||= {};
    envObj.park = park; envObj.samples = v.samples; envObj.ratings = this.ratings;
    envObj.names = this.rideNames; envObj.open = open; envObj.clock = S.clock;
    envObj.show = !!this.show; envObj.parade = parade; envObj.residents = this.residents;
    envObj.heatGrid = this.heatGrid; envObj.litter = this.litter;
    envObj.crowdMax = cap;
    return envObj;
  }
  bubble(icon) {
    // 同一种心声共用一份贴图；标成 shared，游客离园释放模型时不会把它一起释放掉。
    if (!this.bubbleCache[icon]) {
      const p = textPlane(icon, { size: 64, height: 0.9, bg: 'rgba(255,255,255,0.92)', color: '#88355a' });
      p.geometry.userData.shared = true; p.material.userData.shared = true;
      this.bubbleCache[icon] = { geo: p.geometry, mat: p.material };
    }
    const c = this.bubbleCache[icon], m = new THREE.Mesh(c.geo, c.mat);
    m.userData.icon = icon;
    return m;
  }
  placeOnRide(v, ch, seatIdx) {
    const rideId = v.target || v.at;
    if (this.view.ride?.id === rideId) return false;
    if (rideId === 'coaster' || rideId === 'flume') {
      const tr = this.trains[rideId]?.mesh;
      if (!tr || !tr.visible || seatIdx >= 2) return false;
      tr.updateMatrixWorld(true);
      const sy = rideId === 'coaster' ? 0.55 : 0.5, sz = rideId === 'coaster' ? (seatIdx === 0 ? -0.3 : 0.55) : (seatIdx === 0 ? 0.1 : -0.8);
      ch.root.position.copy(tr.localToWorld(tmp.set(0, sy, sz)));
      tr.getWorldQuaternion(tmpQ); ch.root.quaternion.copy(tmpQ);
      ch.root.rotateY(Math.PI); ch.setPose('sit');
      return true;
    }
    const md = this.view.models[rideId], specFn = RIDE_SEAT_SPECS[rideId];
    if (!md || !specFn) return false;
    md.updateMatrixWorld(true);
    const spec = specFn(md, seatIdx);
    if (!spec.node) return false;
    ch.root.position.copy(spec.node.localToWorld(tmp.set(spec.x, spec.y, spec.z)));
    spec.node.getWorldQuaternion(tmpQ); ch.root.quaternion.copy(tmpQ);
    if (spec.flip) ch.root.rotateY(Math.PI);
    ch.setPose(spec.pose);
    return true;
  }
  syncVisitorProps(v, m, ch) {
    if (v.holding && !m.balloon) {
      m.balloon = heldBalloon(v.id); m.balloon.position.set(0.36, 0.95, 0.12); ch.root.add(m.balloon);
    } else if (!v.holding && m.balloon) {
      m.balloon.removeFromParent(); disposeSceneResources(m.balloon); m.balloon = null;
    }
    const snackKind = v.state !== 'ride' ? v.heldSnack?.kind : null;
    if (m.snack && m.snack.userData.kind !== snackKind) {
      m.snack.removeFromParent(); disposeSceneResources(m.snack); m.snack = null;
    }
    if (snackKind && !m.snack) {
      m.snack = heldSnackMesh(snackKind); m.snack.position.set(-0.32, 0.68, 0.22); ch.root.add(m.snack);
    }
    const hatKind = v.hat || null;
    if (m.accessory && m.accessoryKind !== hatKind) detachAccessory(m);
    if (hatKind && !m.accessory) {
      const host = ch.head || ch.root;
      const acc = guestAccessoryMesh(hatKind);
      acc.position.set(0, host === ch.head ? 0.75 : 1.5, 0.02);
      host.add(acc);
      m.accessory = acc;
      m.accessoryKind = hatKind;
    }
  }
  syncVisitorPose(v, m, dt, t, pathTiles, queueCounts) {
    const { ch } = m, phase = v.id * 1.37, rideId = v.target || v.at;
    let vx = v.x, vz = v.z, tx = v.x, tz = v.z;
    if (pathTiles.length) {
      const c = clampToPathTile(pathTiles, v.x, v.z, 0.22);
      vx = c[0]; vz = c[1]; tx = c[2]; tz = c[3];
    }
    const inShopQueue = v.state === 'buy' || v.state === 'eat' || v.state === 'toilet' || v.state === 'balloon' || v.state === 'atm';
    if ((v.state === 'queue' && rideId) || (inShopQueue && Number.isInteger(v.queuePos) && v.queuePos > 0)) {
      const q = Number.isInteger(v.queuePos) ? v.queuePos : (queueCounts[rideId] || 0);
      if (v.state === 'queue' && rideId) queueCounts[rideId] = (queueCounts[rideId] || 0) + 1;
      vx = tx + ((q % 3) - 1) * 0.16; vz = tz + (((q >> 1) % 3) - 1) * 0.16;
      if (pathTiles.length) {
        const cq = clampToPathTile(pathTiles, vx, vz, 0.22);
        vx = cq[0]; vz = cq[1];
      }
    }
    const dx = vx - m.lx, dz = vz - m.lz, moving = Math.hypot(dx, dz) > 1e-4;
    const cheering = v.state === 'watch' || v.thought?.id === 'momo', showExcited = v.state === 'watch' && !!this.show;
    const cheerWave = cheering ? Math.sin(t * (showExcited ? 6.2 : 4.6) + phase) : 0;
    const cheerHop = cheering ? Math.max(0, cheerWave) * (showExcited ? 0.15 : 0.08) : 0;
    const stretch = cheering ? cheerWave * (showExcited ? 0.055 : 0.032) : 0;
    ch.root.scale.set(0.9 * (1 - stretch * 0.45), 0.9 * (1 + stretch), 0.9 * (1 - stretch * 0.45));
    ch.root.position.set(vx, 0.2 + cheerHop, vz);
    ch.root.rotation.x = 0; ch.root.rotation.z = cheering ? Math.sin(t * 3.1 + phase) * 0.065 : 0;
    if (moving) ch.root.rotation.y = Math.atan2(dx, dz);
    else if (showExcited) ch.root.rotation.y = Math.atan2(-vx, -24 - vz);
    else if (v.state === 'queue' && rideId) {
      const rm = this.view.models[rideId], pt = rm ? rm.position : this.view.samples[rideId]?.[0];
      if (pt && Math.hypot(pt.x - vx, pt.z - vz) > 1e-3) ch.root.rotation.y = Math.atan2(pt.x - vx, pt.z - vz);
    } else if (v.state === 'rest' || inShopQueue) {
      const sc = S.park.scenery;
      let scEntry = Number.isInteger(v.shopIdx) ? sc?.[v.shopIdx] : null;
      if (!scEntry && v.shopId && sc) {
        for (let i = 0; i < sc.length; i++) {
          if (sc[i][0] === v.shopId) { scEntry = sc[i]; break; }
        }
      }
      if (scEntry && v.state === 'rest') ch.root.rotation.y = scEntry[3] || 0;
      else if (scEntry && Math.hypot(scEntry[1] - vx, scEntry[2] - vz) > 1e-3) ch.root.rotation.y = Math.atan2(scEntry[1] - vx, scEntry[2] - vz);
    }
    ch.targetMove = v.state === 'walk' ? 1 : 0;
    ch.setPose(v.state === 'rest' ? 'sit' : cheering ? 'cheer' : 'idle');
    if (m.balloon) {
      const swayAmp = moving ? 1.35 : cheering ? 1.55 : 1;
      m.balloon.position.y = 0.95 + Math.sin(t * 2.5 + phase) * 0.065 + cheerHop * 0.35;
      m.balloon.rotation.z = Math.sin(t * 1.9 + phase) * 0.12 * swayAmp;
      m.balloon.rotation.x = Math.cos(t * 1.45 + phase * 0.7) * 0.085 * swayAmp - (moving ? 0.11 : 0);
    }
    if (m.snack) {
      m.snack.position.y = 0.68 + Math.sin(t * 4.2 + phase) * (moving ? 0.035 : 0.012);
      m.snack.rotation.z = Math.sin(t * 3.2 + phase) * 0.08;
    }
    ch.update(dt);
    m.lx = vx; m.lz = vz;
    const icon = v.thought?.icon || null;
    if ((m.bubble?.userData.icon || null) !== icon) {
      if (m.bubble) m.bubble.removeFromParent();
      m.bubble = icon ? this.bubble(icon) : null;
      if (m.bubble) { m.bubble.position.set(0, 2.6, 0); ch.root.add(m.bubble); }
    }
    if (m.bubble) m.bubble.quaternion.copy(ch.root.quaternion).invert().multiply(this.view.camera.quaternion);
  }
  syncVisitors(dt) {
    const seen = this._seen ||= new Set(), rideCounts = this._rideCounts ||= {}, queueCounts = this._queueCounts ||= {};
    seen.clear();
    for (let i = 0; i < PARK_RIDE_IDS.length; i++) { const id = PARK_RIDE_IDS[i]; rideCounts[id] = 0; queueCounts[id] = 0; }
    const t = this.view.time, pathTiles = connectedPathTiles(S.park);
    for (const v of this.crowd.visitors) {
      seen.add(v.id);
      let m = this.models.get(v.id);
      if (!m) {
        const ch = new Character(randomNpcLook(v.resident ? RESIDENT_LAYOUT[v.resident]?.look ?? v.look : v.look + 6));
        ch.root.scale.setScalar(0.9); ch.root.userData.visitor = v.id;
        this.root.add(ch.root);
        m = { ch, bubble: null, balloon: null, snack: null, accessory: null, accessoryKind: null, lx: v.x, lz: v.z };
        this.models.set(v.id, m);
      }
      this.syncVisitorProps(v, m, m.ch);
      if (v.state === 'ride') {
        const rideId = v.target || v.at, idx = rideCounts[rideId] = (rideCounts[rideId] || 0) + 1;
        m.ch.root.scale.setScalar(0.9);
        m.ch.root.visible = idx <= 4 && this.placeOnRide(v, m.ch, idx - 1);
        m.ch.targetMove = 0; m.ch.update(dt);
        if (m.bubble) { m.bubble.removeFromParent(); m.bubble = null; }
        continue;
      }
      m.ch.root.visible = true;
      this.syncVisitorPose(v, m, dt, t, pathTiles, queueCounts);
    }
    for (const [id, m] of this.models) {
      if (seen.has(id)) continue;
      detachAccessory(m);
      m.ch.root.removeFromParent();
      disposeSceneResources(m.ch.root);
      this.models.delete(id);
    }
  }
  pick(x, y) {
    this.root.updateMatrixWorld(true);
    // Three 的拾取不会自动排除已隐藏的乘客和配饰。
    for (const { object } of app.ray(x, y).intersectObjects(this.root.children, true)) {
      let node = object;
      while (node?.visible && node.userData.visitor === undefined) node = node.parent;
      if (node?.visible) return this.crowd.visitors.find(v => v.id === node.userData.visitor) || null;
    }
    return null;
  }

  syncStaff(dt) {
    const list = this.crowd?.staffRuntime || [];
    const alive = this._staffSeen ||= new Set();
    alive.clear();
    for (let i = 0; i < list.length; i++) {
      const rt = list[i];
      if (rt?.uid && rt.state !== 'resigned') alive.add(rt.uid);
    }
    for (const [uid, m] of this.staffModels) {
      if (alive.has(uid)) continue;
      detachStaffProp(m);
      if (m.badge) { m.badge.removeFromParent(); disposeSceneResources(m.badge); m.badge = null; }
      m.ch.root.removeFromParent();
      disposeSceneResources(m.ch.root);
      this.staffModels.delete(uid);
    }
    const tiles = connectedPathTiles(S.park, { includeStaff: true });
    if (this.view.ride || !tiles.length) {
      for (const m of this.staffModels.values()) m.ch.root.visible = false;
      return;
    }
    const cam = this.view.camera;
    for (let i = 0; i < list.length; i++) {
      const rt = list[i];
      if (rt?.uid && rt.state !== 'resigned') syncStaffMember(this, rt, tiles, cam, dt);
    }
  }
  syncStaffEvents(inRide) {
    const events = this.crowd?.staffEvents;
    if (!events?.length) return;
    this.dirty = true;
    while (events.length) {
      const ev = events.shift();
      if (!ev || inRide) continue;
      const roleName = staffRoleOf(ev.role)?.name || '员工';
      const msg = ev.type === 'resign'
        ? `😮‍💨 ${roleName}因长期过劳且无休息室回血已辞职离岗`
        : ev.type === 'strike'
          ? `⚠️ ${roleName}体力耗尽正在罢工，请尽快建造员工休息室`
          : ev.type === 'arrest'
            ? '🚨 治安官已成功拦截园区不法分子！'
            : (ev.message || `📣 ${roleName}状态有新动态`);
      ui.toast(msg, { dedupeKey: `park-staff-${ev.type || 'info'}` });
    }
  }
  syncSecurityVisuals() {
    const threats = this.crowd?.threats, sc = S.park.scenery, dmgMap = S.park.ops?.damagedScenery;
    const dmgKeys = dmgMap ? Object.keys(dmgMap) : null;
    let sig = '';
    if (threats?.length) {
      for (let i = 0; i < threats.length; i++) {
        const th = threats[i];
        if (th && th.active !== false) sig += `T${th.id}:${th.kind}@${Math.round(th.x || 0)},${Math.round(th.z || 0)};`;
      }
    }
    if (dmgKeys?.length && sc?.length) {
      for (let i = 0; i < sc.length; i++) {
        const uid = sceneryUid(sc[i]);
        if (dmgMap[uid]) sig += `D${uid}@${Math.round(sc[i][1])},${Math.round(sc[i][2])};`;
      }
    }
    if (this.securitySig !== sig) {
      this.securitySig = sig;
      disposeSceneResources(this.securityRoot);
      this.securityRoot.clear();
      if (threats?.length) {
        for (let i = 0; i < threats.length; i++) {
          const th = threats[i];
          if (!th || th.active === false) continue;
          const mk = securityMarkerMesh(th.kind);
          mk.position.set(th.x || 0, 1.8, th.z || 0);
          mk.userData.baseY = 1.8; mk.userData.amp = 0.14; mk.userData.phase = th.id * 0.9;
          this.securityRoot.add(mk);
        }
      }
      if (dmgKeys?.length && sc?.length) {
        for (let i = 0; i < sc.length; i++) {
          const e = sc[i], uid = sceneryUid(e);
          if (!dmgMap[uid]) continue;
          const y = (this.view.sceneryMeshes?.[i]?.position.y ?? 0) + 0.24;
          const mk = securityMarkerMesh('damaged');
          mk.position.set(e[1] || 0, y, e[2] || 0);
          mk.userData.baseY = y; mk.userData.amp = 0.05; mk.userData.phase = i * 0.7;
          this.securityRoot.add(mk);
        }
      }
    }
    const kids = this.securityRoot.children;
    this.securityRoot.visible = !this.view.ride && kids.length > 0;
    if (!this.securityRoot.visible) return;
    const t = this.view.time;
    for (let i = 0; i < kids.length; i++) {
      const mk = kids[i], u = mk.userData;
      mk.rotation.y = t * 1.5 + (u.phase || 0);
      mk.position.y = (u.baseY ?? 1.8) + Math.sin(t * 3.0 + (u.phase || 0)) * (u.amp ?? 0.12);
    }
  }
  syncLitter() {
    const list = this.crowd.litter || [];
    if (this.litterRoot.userData.count === list.length) return;
    disposeSceneResources(this.litterRoot); this.litterRoot.clear();
    this.litterRoot.userData.count = list.length;
    const tiles = connectedPathTiles(S.park);
    for (const item of list) {
      const g = group(), color = item.kind === 'mess' ? '#9be07b' : item.kind === 'cup' ? '#ff9fb8' : '#ffd46a';
      g.add(cyl(0.14, 0.18, 0.08, color, 0, 0.24, 0, { seg: 8, cast: false }), sph(0.1, '#fff8ee', 0.08, 0.28, 0.04, { cast: false }));
      const [lx, lz] = tiles.length ? clampToPathTile(tiles, item.x, item.z, 0.22) : [item.x, item.z];
      g.position.set(lx, 0, lz); this.litterRoot.add(g);
    }
  }

  setHeatmap(mode = 'off') { setHeatmapMode(this, mode); }
  rebuildHeatmap() { rebuildHeatmapLayer(this); }
  syncWeather(dt = 0) { syncWeatherEffect(this, dt); }

  // —— 渡轮与巡游 ——
  stepFerry() {
    const c = this.crowd, f = this.ferry, toArrive = c.nextFerry - c.t, sinceDock = c.t - c.ferryAt;
    let k = null;
    if (sinceDock >= 0 && sinceDock < 10) k = 1;
    else if (sinceDock >= 10 && sinceDock < 18) k = 1 - (sinceDock - 10) / 8;
    else if (toArrive < 8) k = 1 - toArrive / 8;
    f.visible = k !== null;
    if (k === null) return;
    f.position.lerpVectors(FERRY_SEA, FERRY_DOCK, k * (2 - k));
    f.rotation.y = Math.atan2(FERRY_DOCK.x - FERRY_SEA.x, FERRY_DOCK.z - FERRY_SEA.z) + Math.PI / 2;
  }
  stepParade(dt) {
    const tiles = connectedPathTiles(S.park);
    const want = S.park.parade && parkStar(S.park) >= 3 && !this.view.ride && tiles.length > 0;
    if (!want) { if (this.momo) { this.momo.root.removeFromParent(); disposeSceneResources(this.momo.root); this.momo = null; this.momoBaton = null; } return; }
    if (!this.momo) {
      this.momo = new Momo(); this.momo.root.scale.setScalar(1.2);
      const baton = group();
      baton.add(cyl(0.03, 0.03, 0.6, '#ffd46a', 0.35, 0.42, 0.25, { rz: -0.35, seg: 6 }), sph(0.11, glow('#fff6c8', '#ffb52e', 0.9, 2.2), 0.46, 1.05, 0.25, { cast: false }));
      this.momoBaton = baton; this.momo.root.add(baton); this.root.add(this.momo.root);
      this.momoWalker = { seed: 2 }; this.cheerIn = 4;
    }
    stepTileWalker(this.momoWalker, tiles, 1.35, Math.max(dt, 0.016));
    const stepPhase = this.view.time * 6.4, marchBob = Math.abs(Math.sin(stepPhase)) * 0.085, marchSway = Math.sin(stepPhase) * 0.075;
    this.momo.root.position.set(this.momoWalker.x, 0.25 + marchBob, this.momoWalker.z);
    this.momo.root.rotation.set(0, (this.momoWalker.rotY || 0) + Math.cos(stepPhase) * 0.055, marchSway);
    if (this.momoBaton) {
      this.momoBaton.rotation.z = Math.sin(stepPhase * 1.2) * 0.22;
      this.momoBaton.rotation.x = Math.cos(stepPhase * 0.6) * 0.14;
    }
    this.momo.targetMove = 1;
    if ((this.cheerIn -= dt) <= 0) {
      this.cheerIn = 5; this.momo.setPose('cheer', 1.4);
      if (!this.calmShow) this.fx.burst(tmp.copy(this.momo.root.position).setY(2.2), 'confetti');
    }
    this.momo.update(dt);
  }

  // —— 昼夜与 20:00 夜间大秀 ——
  applyNight() {
    const v = this.view, w = weatherOf(S.park.ops?.weather);
    DAY.set(w.sky || '#a9def5');
    const baseNight = nightAmount(S.clock);
    const n = this.show ? 1 : (w.id === 'aurora' ? Math.max(0.72, baseNight) : baseNight);
    v.scene.background.lerpColors(DAY, NIGHT, n); v.scene.fog.color.copy(v.scene.background);
    v.hemi.intensity = 1.2 - 0.75 * n; v.sun.intensity = 2.4 - 2.05 * n;
    for (const g of glowMats) g.m.emissiveIntensity = g.day + (g.night * 0.78 - g.day) * Math.min(1, n * 1.2);
    this.night = n;
  }
  setCalmShow(calm) { setShowCalm(this, calm); }
  checkSchedule() {
    if (this.show || this.view.ride || this.view.editor || ui.modals > 0) return;
    const day = S.gday || 0;
    const phase = showWindow(S.park, S.clock, day);
    if (phase === 'ready' && this.postponedDay !== day) this.startShow(false);
    if (phase !== 'soon' || this.teasedDay === day) return;
    this.teasedDay = day;
    ui.toast('今晚 20:00 海湾大秀，回到园区就能看。总控台可选柔光观赏。', { dedupeKey: 'park-show-tease' });
  }
  startShow(preview = false) { startShowDirector(this, preview); }
  stepShow(dt) { stepShowDirector(this, dt); }
  stopShow() { stopShowDirector(this); }
  setNeon(colors) { setNeonLights(this, colors); }

  // 实机真 P&L 原子分科记账：门票 / 乘骑 / 商店毛利 / 原料进货成本 / 故障退票。
  syncCrowdLedger() {
    const sale = settleCrowdSales(S, this.crowd);
    if (!sale) return;
    this.dirty = true;
    if (!sale.first) return;
    this.saveIn = 0;
    const riders = this.crowd.visitors.filter(v => v.state === 'ride' && v.paidRideFee > 0);
    const oneRide = riders.length && riders.every(v => v.target === riders[0].target)
      && riders.reduce((sum, v) => sum + v.paidRideFee, 0) === sale.ride;
    const ride = oneRide && rideOf(riders[0].target);
    const batch = ride ? `${ride.name} ${riders.length} 人` : '首批游客上座';
    const message = `${batch} · 实收票款 ${sale.ride} 噗灵`;
    if (this.view.ride) this.view.hint(message, 2.4);
    else ui.toast(message, { dedupeKey: 'park-first-sale', kind: 'live-reward' });
  }

  // 跨园区日自动结算薪资、运维费、贷款利息并推进设施机龄。
  syncDaySettlement(v) {
    const day = S.gday || 0;
    if (day <= this.lastLedgerDay) return;
    this.lastLedgerDay = day;
    const res = advanceParkDay(S);
    this.dirty = true;
    this.ratings = null;
    if (!v.ride && !this.show && (res?.totalCost || 0) > 0) {
      ui.toast(`📋 第 ${day + 1} 园区日结算：固定支出 ${res.totalCost} 暖暖币`, { dedupeKey: 'park-day-ledger' });
    }
  }

  update(dt) {
    const v = this.view;
    advanceClock(dt);
    this.applyNight();
    this.syncWeather(dt);
    this.rateIn -= dt;
    if ((this.heatIn -= dt) <= 0) {
      this.heatIn = 0.4;
      this.heatGrid?.sync(S.park, this.heatRuntime());
    }
    const gone = stepCrowd(this.crowd, dt, this.env());
    this.syncCrowdLedger();
    this.syncDaySettlement(v);
    this.syncStaffEvents(Boolean(v.ride));
    this.cashFloatCd = Math.max(0, (this.cashFloatCd || 0) - dt);
    if (this.crowd.cashEvents?.length) {
      if (v.ride || this.show) this.crowd.cashEvents.length = 0;
      else if (this.cashFloatCd <= 0) {
        const ev = this.crowd.cashEvents.shift(), p = app.project(tmp.set(ev.x, 2.1, ev.z), v.camera);
        if (!p.behind && p.x > 40 && p.x < innerWidth - 40 && p.y > 40 && p.y < innerHeight - 40) {
          ui.float({ sx: p.x, sy: p.y, text: ev.text, cls: ev.kind || 'coin' });
          this.cashFloatCd = 0.35;
        }
      }
    }
    if (gone.length) { recordLeavers(S.park, gone); this.dirty = true; }
    if (this.dirty && (this.saveIn -= dt) <= 0) { this.saveIn = 10; this.dirty = false; save(); }
    this.stepTrains(dt);
    this.syncVisitors(dt);
    this.syncStaff(dt);
    this.syncSecurityVisuals();
    this.syncLitter();
    const scMeshes = v.sceneryMeshes;
    if (scMeshes?.length) {
      const t = v.time;
      for (let i = 0; i < scMeshes.length; i++) {
        const dome = scMeshes[i]?.userData?.dome;
        if (dome) dome.rotation.y = Math.sin(t * 1.1 + i) * 0.75;
      }
    }
    if (this.heatmapMode !== 'off') {
      for (const o of this.heatmapRoot.children) if (o.userData.billboard) o.quaternion.copy(v.camera.quaternion);
    }
    this.stepFerry();
    this.stepParade(dt);
    if (this.pending.length) {
      const suppress = this.show && this.calmShow;
      let w = 0;
      for (let i = 0; i < this.pending.length; i++) {
        const p = this.pending[i];
        if (v.time < p.at) { this.pending[w++] = p; continue; }
        if (suppress) continue;
        if (p.rocket) this.fx.rocket(scratch.v3(0, p.rocket[0], 2, -24).clone(), p.rocket[1]);
        else this.fire(p.i);
      }
      this.pending.length = w;
    }
    this.fx.update(dt);
    this.stepShow(dt);
    this.checkSchedule();
  }
  dispose() {
    this.setNeon(null);
    this.fx.clear();
    if (this.lines) { this.lines.removeFromParent(); disposeSceneResources(this.lines); this.lines = null; }
    for (const k of TRACK_KINDS) if (this.trains[k]?.mesh) { this.trains[k].mesh.removeFromParent(); disposeSceneResources(this.trains[k].mesh); }
    this.trains = {};
    if (this.momo) { this.momo.root.removeFromParent(); disposeSceneResources(this.momo.root); this.momo = null; this.momoBaton = null; }
    if (this.ferry) { this.ferry.removeFromParent(); disposeSceneResources(this.ferry); }
    for (const m of this.models.values()) {
      detachAccessory(m);
      disposeSceneResources(m.ch.root);
    }
    this.models.clear();
    for (const m of this.staffModels.values()) {
      detachStaffProp(m);
      disposeSceneResources(m.ch.root);
    }
    this.staffModels.clear();
    disposeSceneResources(this.litterRoot);
    disposeSceneResources(this.heatmapRoot);
    disposeSceneResources(this.heatGridRoot);
    disposeSceneResources(this.weatherRoot);
    disposeSceneResources(this.securityRoot);
    for (const b of Object.values(this.bubbleCache)) { b.geo.dispose(); b.mat.map?.dispose(); b.mat.dispose(); }
    this.neonMat?.dispose();
  }
}
