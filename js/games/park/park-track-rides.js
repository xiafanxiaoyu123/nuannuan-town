// 自建轨道的进舱玩法：海豚过山车《海湾音律冲浪》与贝壳漂流《浪花激流射击》。
// 车 / 船按 shared/park-tracks.js 模拟出的速度沿采样点前进，跑两圈；轨道上铺了什么、岸边摆了什么，决定这一局能拿多少分。
// potential 是这条轨道这一局的满分，结算按得分占比评级。
import { THREE, sph, cyl, torus, glow, group, disposeSceneResources } from '../../core/kit.js';
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { h } from '../../core/util.js';
import { simulate } from '../../shared/park-tracks.js';
import { sceneryAround, sceneryOf, boundTriggers } from '../../shared/park-scenery.js';
import { dolphinCar, shellBoat } from '../../models/park-builds.js';

const LAPS = 2;
// 海豚车身半长 / 半宽（models/park-builds.js dolphinCar 主体 2.3m × 1.26m）。
const CAR_HALF_LEN = 1.15, CAR_HALF_WIDTH = 0.63;
const tmpA = new THREE.Vector3(), tmpB = tmpA.clone(), tmpC = tmpA.clone();
const tmpFx = tmpA.clone(), tmpFrom = tmpA.clone(), tmpTo = tmpA.clone();
const tmpNegT = tmpA.clone(), worldUp = new THREE.Vector3(0, 1, 0);
const tmpMat = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion(), tmpTiltQuat = tmpQuat.clone();
const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const interpF = { P: tmpA.clone(), T: tmpA.clone(), U: tmpA.clone(), L: tmpA.clone() };

// 两种车共用：沿轨道走，给出当前采样序号、亚采样插值进度、圈数和本帧经过的序号区间。
function runner(view, kind) {
  const mesh = view.trackMeshes[kind], data = mesh.userData, S = data.samples, F = data.frames;
  const sim = simulate(kind, view.tracks[kind].nodes, S), L = S.total, n = S.length;
  const dts = S.map((p, i) => (i ? (p.s - S[i - 1].s) / Math.max(0.5, (sim.speeds[i] + sim.speeds[i - 1]) / 2) : 0));
  const r = { S, F, data, sim, n, L, s: 0, idx: 0, frac: 0, lap: 0, done: false, dts };
  r.step = (dt) => {
    const before = r.s, nextIdx = (r.idx + 1) % n;
    const v0 = sim.speeds[r.idx] || 3, v1 = sim.speeds[nextIdx] || v0;
    const v = v0 + (v1 - v0) * (r.frac || 0);
    r.s = Math.min(L * LAPS, r.s + v * dt);
    const u = ((r.s % L) / L) * n;
    const from = Math.floor((before % L) / L * n), lapNow = Math.floor(r.s / L);
    r.idx = Math.min(n - 1, Math.floor(u));
    r.frac = Math.max(0, Math.min(1, u - r.idx));
    r.newLap = lapNow > r.lap && lapNow < LAPS; r.lap = Math.min(LAPS - 1, lapNow);
    r.passed = (i) => (from <= r.idx ? i > from && i <= r.idx : i > from || i <= r.idx);
    r.done = r.s >= L * LAPS;
    r.v = v;
    // 车开过绑了机关的桩：岸边的喷泉礼花按延迟齐发，每个机关 +30。
    r.fired = view.life.trackTick(kind, r.passed);
  };
  r.frame = () => {
    const f0 = F[r.idx], f1 = F[(r.idx + 1) % n], a = r.frac || 0;
    interpF.P.copy(f0.P).lerp(f1.P, a);
    interpF.T.copy(f0.T).lerp(f1.T, a).normalize();
    interpF.U.copy(f0.U).lerp(f1.U, a).normalize();
    interpF.L.copy(f0.L).lerp(f1.L, a).normalize();
    return interpF;
  };
  // 到某个采样点还要几秒（只往前看，最多看半圈）。
  r.eta = (i) => { let t = 0; for (let k = r.idx; k !== i; k = (k + 1) % n) { t += dts[(k + 1) % n]; if (t > 6) return Infinity; } return t; };
  return r;
}
const place = (obj, f, lift = 0, side = 0, slerpAlpha = 1, pitch = 0, roll = 0) => {
  obj.position.copy(f.P).addScaledVector(f.U, lift).addScaledVector(f.L, side);
  tmpNegT.copy(f.T).negate();
  tmpMat.makeBasis(f.L, f.U, tmpNegT);
  tmpQuat.setFromRotationMatrix(tmpMat);
  if (pitch !== 0 || roll !== 0) {
    tmpEuler.set(pitch, 0, roll);
    tmpTiltQuat.setFromEuler(tmpEuler);
    tmpQuat.multiply(tmpTiltQuat);
  }
  if (slerpAlpha < 1) obj.quaternion.slerp(tmpQuat, slerpAlpha);
  else obj.quaternion.copy(tmpQuat);
};
const near = (r, i, w = 6) => { const d = Math.abs(r.idx - i); return Math.min(d, r.n - d) <= w; };

// —— 海豚海上过山车 ——
export function coasterRide(view) {
  const r = runner(view, 'coaster'), { S, F, data } = r;
  const car = dolphinCar(); car.userData.rideCar = 'coaster'; view.scene.add(car);
  const rider = view.rider(car, [0, 0.55, -0.3], 'sit', 0.85), momo = view.momoRider(car, [0, 0.6, 0.55]);
  rider.root.rotation.y = momo.root.rotation.y = Math.PI; // 车头朝 -z
  const keys = { cheer: false, left: false, right: false };
  const ride = { score: 0, combo: 0, laps: LAPS };
  let cam = 'front', launchTaps = 0, lastLaunchLap = -1, poseShown = -1, sprayCool = 0;
  let rollTilt = 0, pitchTilt = 0, camSnap = true;
  const camOff = new THREE.Vector3(), lookOff = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
  const leanDot = h('i', { class: 'park-gauge-dot' });
  const cueEl = h('span', { class: 'park-gauge-tag' }, '🐬 准备冲浪');
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('span', { class: 'park-gauge-label' }, '◀ 压弯 ▶'),
    h('div', { class: 'park-gauge-track' }, h('b', { class: 'park-gauge-zone' }), leanDot),
    cueEl));
  // 可以伸手去碰的东西：贴海段的海星音符、水母、景物旁的黄金马卡龙（马卡龙主题景物 10m 内）。
  const notes = [];
  for (const i of data.splashes) { const m = group(); m.add(sph(0.3, glow('#ffe07a', '#ffb52e', 0.8, 2.2), 0, 0, 0)); place(m, F[i], 1.4, 0.9); view.scene.add(m); notes.push({ i, mesh: m, points: 60, name: '海星音符' }); }
  for (const j of data.jellies) notes.push({ i: j.i, mesh: j.mesh, points: 50, name: '水母', keep: true });
  for (const e of sceneryAround(view.park, 'coaster', view.samples, 10).filter((e) => e.def.theme === 'macaron')) {
    let best = 0, bd = Infinity;
    S.forEach((p, i) => { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; best = i; } });
    const m = group(); m.add(cyl(0.3, 0.3, 0.16, glow('#ffd46a', '#ffb52e', 0.6, 1.6), 0, -0.1, 0, { seg: 14 }), cyl(0.26, 0.26, 0.1, '#fff6e6', 0, 0.06, 0, { seg: 14 }));
    place(m, F[best], 1.7, -0.9); view.scene.add(m); notes.push({ i: best, mesh: m, points: 50, name: '黄金马卡龙' });
  }
  const starry = sceneryAround(view.park, 'coaster', view.samples).filter((e) => e.def.theme === 'starry').length >= 3;
  const taken = new Set(), ringsDone = new Set(), shotsDone = new Set();
  // 满分：俯冲全程欢呼 + 弯道全程压对 + 每圈所有音符/穿环/抓拍/弹射连按。
  const dropT = S.reduce((t, p, i) => t + (p.ty < -0.12 ? r.dts[i] : 0), 0), curveT = S.reduce((t, p, i) => t + (Math.abs(p.turn) > 0.035 ? r.dts[i] : 0), 0);
  ride.potential = Math.round(LAPS * (dropT * 50 + curveT * 40 + notes.reduce((a, b) => a + b.points, 0) + data.rings.length * (starry ? 600 : 300) + data.shutters.length * 500 + data.launches.length * 225 + boundTriggers(view.park, 'coaster') * 30));
  const prevFov = view.baseFov;
  view.setFov(62);
  const aim = (dt = 0) => {
    const f = r.frame(), p0 = S[r.idx], p1 = S[(r.idx + 1) % r.n];
    const ty = p0.ty + (p1.ty - p0.ty) * r.frac;
    const turn = p0.turn + (p1.turn - p0.turn) * r.frac;
    const leanIn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    const kTilt = dt > 0 ? Math.min(1, 1 - Math.exp(-dt * 10)) : 1;
    // 爬升、俯冲与过弯压弯时的平滑倾角插值
    pitchTilt += (Math.max(-0.14, Math.min(0.12, ty * 0.22)) - pitchTilt) * kTilt;
    rollTilt += (Math.max(-0.28, Math.min(0.28, turn * 1.6 + leanIn * 0.11)) - rollTilt) * kTilt;
    const kSlerp = dt > 0 && !camSnap ? Math.min(1, 1 - Math.exp(-dt * 16)) : 1;
    // 附加倾角绕车底中心转会让车尾和外侧压进钢轨；按支点落在低侧抬起车身，压弯不穿轨。
    const tiltLift = CAR_HALF_LEN * Math.abs(Math.sin(pitchTilt)) + CAR_HALF_WIDTH * Math.abs(Math.sin(rollTilt));
    place(car, f, tiltLift, 0, kSlerp, pitchTilt, rollTilt);
    // 车头视角就是前排的眼睛：自己的模型藏起来，免得挡住视线。
    rider.root.visible = cam !== 'front';
    if (cam === 'front') {
      tmpB.copy(f.P).addScaledVector(f.U, 1.75).addScaledVector(f.T, 0.35);
      tmpA.copy(f.P).addScaledVector(f.T, 10.5).addScaledVector(f.U, 1.38);
      // 适度保留天际线稳定度（降低过弯剧烈翻滚眩晕）
      tmpC.copy(worldUp).lerp(f.U, 0.32).normalize();
    } else {
      tmpB.copy(f.P).addScaledVector(f.T, -7).addScaledVector(worldUp, 3.5);
      tmpA.copy(f.P).addScaledVector(f.T, 4.2);
      tmpC.copy(worldUp);
    }
    const kCam = dt > 0 && !camSnap ? Math.min(1, 1 - Math.exp(-dt * 14)) : 1;
    // 只平滑相对车身的偏移：平滑世界坐标会按车速落后一两米，车头视角掉到后排桃桃身后被挡住。
    camOff.lerp(tmpB.sub(f.P), kCam);
    lookOff.lerp(tmpA.sub(f.P), kCam);
    camUp.lerp(tmpC, kCam).normalize();
    camSnap = false;
    view.camera.up.copy(camUp);
    view.camera.position.copy(f.P).add(camOff);
    view.camera.lookAt(tmpA.copy(f.P).add(lookOff));
    view.camera.updateMatrixWorld();
  };
  aim(0);
  const gain = (n, text, kind = 'coin', at = car) => { ride.score += n; if (text) view.float(text, at, kind, [0, 2.2, 0]); };
  return Object.assign(ride, {
    actions: [
      { id: 'left', label: '◀', keys: ['KeyA', 'ArrowLeft'], hold: true, side: 'left' },
      { id: 'right', label: '▶', keys: ['KeyD', 'ArrowRight'], hold: true, side: 'left' },
      { id: 'cheer', label: '欢呼', keys: ['Space'], hold: true, main: true },
      { id: 'touch', label: '触浪', keys: ['KeyJ'] },
      { id: 'pose', label: '摆Pose', keys: ['KeyK'] },
      { id: 'view', label: '视角', keys: ['KeyV'], side: 'top' },
    ],
    update(dt) {
      r.step(dt);
      sprayCool -= dt;
      if (r.fired) gain(30 * r.fired, '机关齐发 +' + 30 * r.fired, 'gold');
      if (r.newLap) { taken.clear(); ringsDone.clear(); shotsDone.clear(); for (const n of notes) n.mesh.visible = true; view.hint('第二圈！', 1.5); }
      const p = S[r.idx];
      if (keys.cheer && p.ty < -0.12) { ride.score += dt * 50; rider.setPose('cheer'); } else if (!keys.cheer) rider.setPose('sit');
      const want = p.turn > 0.035 ? 'left' : p.turn < -0.035 ? 'right' : null;
      const leaning = want && keys[want] && !keys[want === 'left' ? 'right' : 'left'];
      if (leaning) ride.score += dt * 40;
      ride.lean = want;
      const segKind = view.tracks.coaster.nodes[p.seg]?.[3];
      if (segKind === 'splash' && sprayCool <= 0) { sprayCool = 0.45; view.life.fx.splashWave(tmpFx.copy(car.position), false); }
      for (const i of data.rings) if (r.passed(i) && !ringsDone.has(i)) { ringsDone.add(i); if (keys.cheer) gain(100, '穿环 +100'); }
      for (const n of notes) if (!taken.has(n) && r.passed((n.i + 4) % r.n)) taken.add(n);
      // 先把已经开过去的快门记掉，再算倒计时，免得显示一个刚错过的快门。
      for (const i of data.shutters) if (!shotsDone.has(i) && r.passed((i + 3) % r.n)) shotsDone.add(i);
      const shutter = data.shutters.find((i) => !shotsDone.has(i) && r.eta(i) < 1.5);
      ride.shutter = shutter === undefined ? null : r.eta(shutter);
      if (shutter !== undefined && poseShown !== shutter) { poseShown = shutter; view.hint('📸 快门要亮了，圈缩到最小时按「摆Pose」', 1.5); }
      const inLaunch = data.launches.some((i) => near(r, i, 40) && r.idx >= i);
      if (inLaunch && lastLaunchLap !== r.lap) { lastLaunchLap = r.lap; launchTaps = 0; view.hint('⚡ 磁力弹射！连按「欢呼」加速', 1.5); }
      ride.inLaunch = inLaunch;
      if (!keys.cheer || !inLaunch) view.hint(want && !keys[want] ? (want === 'left' ? '急弯来了，往左压 ◀' : '急弯来了，往右压 ▶') : '');
      leanDot.style.left = (want === 'left' ? 18 : want === 'right' ? 82 : 50) + '%';
      leanDot.classList.toggle('hot', !!leaning);
      cueEl.textContent = ride.shutter !== null ? `📸 快门 ${ride.shutter.toFixed(1)}s 按摆Pose`
        : inLaunch ? '⚡ 弹射段！连按欢呼'
        : p.ty < -0.12 ? '🎢 大俯冲！按住欢呼'
        : want ? `压弯：按住 ${want === 'left' ? '◀' : '▶'}` : '✨ 经过水母/音符按触浪';
      cueEl.classList.toggle('hot', ride.shutter !== null || inLaunch || p.ty < -0.12);
      aim(dt);
      if (r.done) view.finishEarly();
    },
    press(id, down) {
      if (id in keys) {
        keys[id] = down;
        if (id === 'cheer' && down && ride.inLaunch && launchTaps < 15) { launchTaps++; gain(15, launchTaps % 5 === 0 ? '加速 ×' + launchTaps : ''); }
        return;
      }
      if (!down) return;
      if (id === 'view') { cam = cam === 'front' ? 'chase' : 'front'; camSnap = true; view.setFov(cam === 'front' ? 62 : 50); return; }
      if (id === 'touch') {
        const ring = data.rings.find((i) => near(r, i) && !ringsDone.has(i));
        if (ring !== undefined && !keys.cheer) {
          ringsDone.add(ring); ride.combo++; audio.sfx('perfect');
          view.life.fx.ringBurst(tmpFx.copy(car.position).addScaledVector(worldUp, 1.5));
          return gain(starry ? 600 : 300, starry ? 'PERFECT 星轨穿环 +600' : 'PERFECT 穿环 +300', 'gold');
        }
        const n = notes.find((x) => !taken.has(x) && near(r, x.i));
        if (!n) { ride.combo = 0; return; }
        taken.add(n); ride.combo++; if (!n.keep) n.mesh.visible = false;
        audio.sfx('pick');
        view.life.fx.ringBurst(n.mesh.getWorldPosition(tmpFx));
        gain(n.points, n.name + ' +' + n.points, n.points >= 60 ? 'gold' : 'coin', n.mesh);
        return;
      }
      if (id === 'pose') {
        const i = data.shutters.find((k) => !shotsDone.has(k) && r.eta(k) < 0.7);
        if (i === undefined) { view.hint('快门还没亮', 1); return; }
        shotsDone.add(i);
        const t = r.eta(i), good = t < 0.25 ? 500 : 250;
        audio.sfx('sparkle'); rider.setPose('cheer');
        ride.photos = (ride.photos || 0) + 1;
        view.flashPhoto(good === 500 ? '完美冲浪抓拍 ★' : '海豚冲浪抓拍', `时速 ${Math.round((r.v || 0) * 3.6)} km/h · +${good} 分`);
        view.life.fx.burst(tmpFx.copy(car.position).addScaledVector(worldUp, 2), 'confetti');
        gain(good, good === 500 ? '📸 完美抓拍 +500' : '📸 抓拍 +250', 'gold');
      }
    },
    status: () => `第 ${r.lap + 1}/${LAPS} 圈 · 时速 ${Math.round((r.v || 0) * 3.6)} km/h` + (ride.shutter !== null && ride.shutter !== undefined ? ` · 快门 ${ride.shutter.toFixed(1)}s` : ''),
    end() {
      car.removeFromParent(); disposeSceneResources(car);
      for (const n of notes) if (!n.keep) { n.mesh.removeFromParent(); disposeSceneResources(n.mesh); } else n.mesh.visible = true;
      view.camera.up.set(0, 1, 0);
      view.setFov(prevFov);
    },
  });
}

// —— 星光贝壳水道漂流 ——
const LANE = 0.8;
export function flumeRide(view) {
  const r = runner(view, 'flume'), { S, F, data } = r;
  const boat = shellBoat(); boat.userData.rideCar = 'flume'; view.scene.add(boat);
  const rider = view.rider(boat, [0, 0.5, 0.1], 'sit', 0.8), momo = view.momoRider(boat, [0, 0.5, -0.8]);
  rider.root.rotation.y = momo.root.rotation.y = Math.PI; // 船头朝 -z
  const ride = { score: 0, combo: 0, laps: LAPS };
  let lane = 0, laneX = 0, boatPitch = 0, boatRoll = 0, camInit = false, splashDone = new Set();
  const camOff = new THREE.Vector3(), lookOff = new THREE.Vector3();
  const lanePills = ['左道', '中道', '右道'].map((name, i) => h('span', { class: 'park-lane-pill' + (i === 1 ? ' on' : '') }, name));
  const cueEl = h('span', { class: 'park-gauge-tag' }, '💦 点景物或按射水');
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('div', { class: 'park-lane-bar' }, lanePills),
    cueEl));
  const items = [];
  // 水面上的东西：粉色珍珠串、加速漩涡、喷墨小章鱼，每 7 米一个，开头留出一段。
  const rand = mulberry(S.length * 7 + view.tracks.flume.nodes.length);
  for (let i = 24; i < S.length - 6; i += 14) {
    const roll = rand(), kind = roll < 0.7 ? 'pearl' : roll < 0.85 ? 'whirl' : 'octopus', ln = Math.floor(rand() * 3) - 1;
    const m = group();
    if (kind === 'pearl') for (let k = 0; k < 3; k++) m.add(sph(0.14, '#ffd6e4', 0, 0.25, (k - 1) * 0.32));
    else if (kind === 'whirl') m.add(torus(0.4, 0.06, glow('#9fdcf2', '#5fb6ff', 0.6, 1.8), 0, 0.08, 0, { rx: Math.PI / 2, cast: false }), torus(0.22, 0.05, glow('#bfe8f4', '#5fb6ff', 0.6, 1.8), 0, 0.1, 0, { rx: Math.PI / 2, cast: false }));
    else m.add(sph(0.3, '#b48ae0', 0, 0.3, 0), sph(0.06, '#26323a', 0.12, 0.42, 0.24), sph(0.06, '#26323a', -0.12, 0.42, 0.24));
    place(m, F[i], 0, ln * LANE); view.scene.add(m);
    items.push({ i, kind, lane: ln, mesh: m });
  }
  // 可以射的靶：水道 9 米内的景物（人鱼主题双倍、海盗铜炮掉金币）、水母廊的水母、每 30 米一只漂浮木桶。
  const targets = [];
  view.sceneryMeshes.forEach((m, k) => {
    const e = view.park.scenery[k]; if (!e) return;
    const d = Math.min(...S.filter((_, i) => i % 4 === 0).map((p) => Math.hypot(p.x - e[1], p.z - e[2])));
    if (d > 9) return;
    const def = sceneryOf(e[0]);
    targets.push({ mesh: m, points: def.theme === 'mermaid' ? 100 : def.id === 'pr_music' ? 80 : 50, name: def.id === 'pr_music' ? '幸运金币' : def.name, keep: true });
  });
  for (const j of data.jellies) targets.push({ mesh: j.mesh, points: 40, name: '水母音阶', keep: true });
  for (let i = 30; i < S.length; i += 60) {
    const m = group(); m.add(cyl(0.45, 0.45, 0.9, '#a8784a', 0, -0.3, 0, { seg: 12 }), torus(0.46, 0.04, '#5a5f68', 0, 0.1, 0, { rx: Math.PI / 2 }), sph(0.2, '#ff7f7f', 0, 0.75, 0));
    place(m, F[i], -0.6, (i / 60) % 2 ? 4.2 : -4.2); m.quaternion.identity(); view.scene.add(m);
    targets.push({ mesh: m, points: 30, name: '海盗木桶' });
  }
  const targetMeshes = targets.map((t) => t.mesh);
  for (const t of targets) t.mesh.traverse((o) => { o.userData.target = t; });
  // 大坡落水点：前 15 米下降超过 3 米、这一点基本放平。
  const drops = [];
  for (let i = 30; i < S.length; i++) { const back = S[i - 30]; if (back.y - S[i].y > 3 && S[i].ty > -0.05 && (!drops.length || i - drops.at(-1) > 40)) drops.push(i); }
  const hitThisLap = new Set(), taken = new Set();
  ride.potential = Math.round(LAPS * (items.filter((x) => x.kind !== 'octopus').reduce((a, x) => a + (x.kind === 'pearl' ? 50 : 30), 0) + targets.reduce((a, t) => a + t.points, 0) + drops.length * 1000 + data.shutters.length * 500 + data.rings.length * 20 + boundTriggers(view.park, 'flume') * 30));
  const prevFov = view.baseFov;
  view.setFov(55);
  const aim = (dt = 0) => {
    const f = r.frame(), p0 = S[r.idx], p1 = S[(r.idx + 1) % r.n];
    const ty = p0.ty + (p1.ty - p0.ty) * r.frac;
    const turn = p0.turn + (p1.turn - p0.turn) * r.frac;
    const kLane = dt > 0 ? Math.min(1, 1 - Math.exp(-dt * 9)) : 0.2;
    const laneErr = lane * LANE - laneX;
    laneX += laneErr * kLane;
    // 激流勇进贝壳船爬升、俯冲与变道水波倾角插值
    const kTilt = dt > 0 ? Math.min(1, 1 - Math.exp(-dt * 9)) : 1;
    boatPitch += (Math.max(-0.15, Math.min(0.11, ty * 0.2)) + Math.sin(r.s * 0.8) * 0.018 - boatPitch) * kTilt;
    boatRoll += (Math.max(-0.22, Math.min(0.22, -laneErr * 0.18 + turn * 1.1 + Math.cos(r.s * 0.65) * 0.022)) - boatRoll) * kTilt;
    const kSlerp = dt > 0 && camInit ? Math.min(1, 1 - Math.exp(-dt * 15)) : 1;
    place(boat, f, 0.05 + Math.sin(r.s * 0.9) * 0.02, laneX, kSlerp, boatPitch, boatRoll);
    tmpB.copy(f.P).addScaledVector(f.T, -6).addScaledVector(f.L, laneX).addScaledVector(worldUp, 3.2);
    tmpA.copy(f.P).addScaledVector(f.T, 7).addScaledVector(f.L, laneX);
    const kCam = dt > 0 && camInit ? Math.min(1, 1 - Math.exp(-dt * 12)) : 1;
    camOff.lerp(tmpB.sub(f.P), kCam);
    lookOff.lerp(tmpA.sub(f.P), kCam);
    camInit = true;
    view.camera.up.set(0, 1, 0);
    view.camera.position.copy(f.P).add(camOff);
    view.camera.lookAt(tmpA.copy(f.P).add(lookOff));
    view.camera.updateMatrixWorld();
  };
  aim(0);
  const shoot = (t) => {
    if (hitThisLap.has(t)) return false;
    hitThisLap.add(t); ride.combo++;
    ride.score += t.points; audio.sfx('pop');
    const to = t.mesh.getWorldPosition(tmpTo);
    const from = boat.userData.gun ? boat.userData.gun.getWorldPosition(tmpFrom) : tmpFrom.copy(boat.position).addScaledVector(worldUp, 0.85);
    view.life.fx.waterShot(from, to, t.points >= 80 ? '#ffd46a' : '#7cc8ff');
    view.float(t.name + ' +' + t.points, t.mesh, t.points >= 80 ? 'gold' : 'coin', [0, 2, 0]);
    if (!t.keep) t.mesh.visible = false;
    return true;
  };
  const inRange = (t) => t.mesh.getWorldPosition(tmpA).distanceTo(boat.position) < 26 && tmpA.sub(boat.position).dot(F[r.idx].T) > -2;
  return Object.assign(ride, {
    actions: [
      { id: 'left', label: '◀', keys: ['KeyA', 'ArrowLeft'], side: 'left' },
      { id: 'right', label: '▶', keys: ['KeyD', 'ArrowRight'], side: 'left' },
      { id: 'splash', label: '压水花', keys: ['Space'], main: true },
      { id: 'shoot', label: '射水', keys: ['KeyF', 'KeyJ'] },
      { id: 'pose', label: '摆Pose', keys: ['KeyK'] },
    ],
    pointerHint: '点岸边的景物和木桶射水花',
    update(dt) {
      r.step(dt);
      if (r.fired) { ride.score += 30 * r.fired; view.float('机关齐发 +' + 30 * r.fired, boat, 'gold', [0, 2.6, 0]); }
      if (r.newLap) { hitThisLap.clear(); taken.clear(); splashDone = new Set(); for (const x of items) x.mesh.visible = true; for (const t of targets) t.mesh.visible = true; view.hint('第二圈！', 1.5); }
      for (const x of items) {
        if (taken.has(x) || !r.passed(x.i)) continue;
        taken.add(x);
        if (x.lane !== lane) continue;
        x.mesh.visible = false;
        if (x.kind === 'pearl') { ride.score += 50; ride.combo++; audio.sfx('pick'); view.float('珍珠串 +50', boat, 'coin', [0, 1.6, 0]); }
        else if (x.kind === 'whirl') { ride.score += 30; audio.sfx('whoosh'); view.float('加速漩涡 +30', boat, 'coin', [0, 1.6, 0]); }
        else { ride.combo = 0; audio.sfx('miss'); view.float('被小章鱼喷了一脸墨', boat, 'miss', [0, 1.6, 0]); }
      }
      for (const i of data.rings) if (r.passed(i)) { ride.score += 20; view.float('♪', boat, 'coin', [0, 2.4, 0]); }
      const drop = drops.find((i) => !splashDone.has(i) && r.eta(i) < 1.2);
      view.hint(drop !== undefined ? '大坡到底了，落水那一下按「压水花」！' : '');
      for (const i of drops) if (!splashDone.has(i) && r.passed((i + 6) % r.n)) splashDone.add(i);
      ride.dropEta = drop === undefined ? null : r.eta(drop);
      lanePills.forEach((el, i) => el.classList.toggle('on', i === lane + 1));
      cueEl.textContent = ride.dropEta !== null ? `🌊 落水 ${ride.dropEta.toFixed(1)}s 按压水花！` : `连击 ${ride.combo} · 点岸边靶子射水`;
      cueEl.classList.toggle('hot', ride.dropEta !== null);
      aim(dt);
      if (r.done) view.finishEarly();
    },
    press(id, down) {
      if (!down) return;
      // 坐标系里 L 指向右侧：车道 -1 在左、+1 在右。
      if (id === 'left') { lane = Math.max(-1, lane - 1); audio.sfx('tap'); return; }
      if (id === 'right') { lane = Math.min(1, lane + 1); audio.sfx('tap'); return; }
      if (id === 'shoot') {
        const t = targets.filter((x) => !hitThisLap.has(x) && inRange(x)).sort((a, b) => a.mesh.getWorldPosition(tmpA).distanceTo(boat.position) - b.mesh.getWorldPosition(tmpB).distanceTo(boat.position))[0];
        if (!t || !shoot(t)) view.hint('附近没有能射的靶', 1);
        return;
      }
      if (id === 'splash') {
        const i = drops.find((k) => !splashDone.has(k) && r.eta(k) < 0.7);
        if (i === undefined) return;
        splashDone.add(i);
        const t = r.eta(i), n = t < 0.3 ? 1000 : 300;
        audio.sfx(n === 1000 ? 'fanfare' : 'water'); ride.combo++;
        view.life.fx.splashWave(tmpFx.copy(boat.position), n === 1000);
        ride.score += n; view.float(n === 1000 ? '🌈 SPLASH MASTER +1000' : '水花 +300', boat, 'gold', [0, 2.4, 0]);
        return;
      }
      if (id === 'pose') {
        const i = data.shutters.find((k) => r.eta(k) < 0.7);
        if (i === undefined) { view.hint('快门还没亮', 1); return; }
        if (hitThisLap.has('shot' + i)) return;
        hitThisLap.add('shot' + i);
        const n = r.eta(i) < 0.25 ? 500 : 250;
        audio.sfx('sparkle'); rider.setPose('cheer');
        ride.score += n; ride.photos = (ride.photos || 0) + 1;
        view.flashPhoto(n === 500 ? '激流完美抓拍 ★' : '贝壳水道抓拍', `水道漂流纪念 · +${n} 分`);
        view.float(n === 500 ? '📸 完美抓拍 +500' : '📸 抓拍 +250', boat, 'gold', [0, 2.4, 0]);
      }
    },
    pointer(kind, x, y) {
      if (kind !== 'down') return;
      const hits = app.ray(x, y, view.camera).intersectObjects(targetMeshes, true);
      const t = hits[0]?.object?.userData.target;
      if (t && inRange(t)) shoot(t);
    },
    status: () => `第 ${r.lap + 1}/${LAPS} 圈 · ${['左', '中', '右'][lane + 1]}道` + (ride.dropEta !== null && ride.dropEta !== undefined ? ` · 落水 ${ride.dropEta.toFixed(1)}s` : ''),
    end() {
      boat.removeFromParent(); disposeSceneResources(boat);
      for (const x of items) { x.mesh.removeFromParent(); disposeSceneResources(x.mesh); }
      for (const t of targets) { t.mesh.visible = true; t.mesh.traverse((o) => { delete o.userData.target; }); if (!t.keep) { t.mesh.removeFromParent(); disposeSceneResources(t.mesh); } }
      view.setFov(prevFov);
    },
  });
}

// 固定种子：同一条水道每次摆的珍珠、漩涡、章鱼位置一样，方便玩家练。
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const TRACK_RIDES = Object.freeze({ coaster: coasterRide, flume: flumeRide });
