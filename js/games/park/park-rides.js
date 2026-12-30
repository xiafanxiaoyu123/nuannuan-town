// 八座固定设施的进舱玩法控制器：旋转木马、海上神射手、蜜糖转转杯、海盗船、星梦摩天轮、翡翠天鹅船、星际高空飞椅塔、海湾碰碰船。
// 控制器接口：actions（按钮与按键）、update(dt)、press(id, down)、pointer(kind, x, y)、score、status()、end()。
import { THREE, torus, glow, mat, disposeSceneResources } from '../../core/kit.js';
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { h } from '../../core/util.js';
import {
  judgeRing, RING_WINDOW, RING_POINTS, createSwing, stepSwing, canRingBell, ringBell, SWING,
  CUP_CATCH, angleGap, pickSweet, BALLOONS, comboMult, PARK_SIGHTS, SWAN_BOAT, HIGH_SWING, BUMPER_BOAT,
} from '../../shared/seaside-park.js';
import { ridePace, carouselPhase, carouselWindow, balloonBurstTargets } from '../../shared/park-opening.js';
import {
  balloonMesh, sweetMesh, lotusLanternMesh, ducklingMesh, starRingMesh, floatingChestMesh,
} from '../../models/seaside-park.js';

const TAU = Math.PI * 2;
const tmp = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpFx = new THREE.Vector3();
const tmpOff = new THREE.Vector3();
const lookFrom = (view, model, from, at, dt = 0, rate = 6) => {
  model.localToWorld(tmp.set(from[0], from[1], from[2]));
  model.localToWorld(tmpB.set(at[0], at[1], at[2]));
  if (view.aimCamera) view.aimCamera(tmp, tmpB, dt, rate);
  else {
    view.camera.position.copy(tmp);
    view.camera.lookAt(tmpB);
    view.camera.updateMatrixWorld();
  }
};

// —— 1. 童话旋转木马：每圈一次机会，木马升高时摘下金环 ——
function carouselRide(view) {
  const model = view.models.carousel, { spin, horses, ring } = model.userData;
  const mode = ridePace(view.park, 'carousel');
  const mine = horses[0], omega = 1.25 * mode.pace;
  const rider = view.rider(mine.g, [0, 0.22, -0.1], 'sit');
  const momo = view.momoRider(horses[1].g, [0, 0.22, 0]);
  let t = 0, tried = -1, missed = -1, combo = 0, poseUntil = 0, currentLap = -1;
  const ride = { score: 0, combo: 0 };
  spin.rotation.y = mine.a - 2.2;
  const lap = () => { const u = spin.rotation.y - mine.a; const k = Math.round(u / TAU); return { k, off: u - k * TAU }; };
  const phase = () => carouselPhase(spin.rotation.y - mine.a, mode.sway);
  const pct = off => Math.max(2, Math.min(98, 50 + off * 60));
  const dotEl = h('i', { class: 'park-gauge-dot' });
  const bobEl = h('span', { class: 'park-gauge-tag' }, '等金环靠近');
  const zones = ['good', 'perfect'].map(key => h('b', { class: 'park-gauge-zone ' + key }));
  const windows = [0, 1].map(k => carouselWindow(k, mode.sway));
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('span', { class: 'park-gauge-label' }, '金色完美'),
    h('div', { class: 'park-gauge-track park-ring-track' }, zones, dotEl),
    bobEl));
  lookFrom(view, model, [9.8, 6.0, -7.4], [2.4, 1.8, 0.4]);
  return Object.assign(ride, {
    actions: [{ id: 'grab', label: '摘金环', keys: ['Space', 'KeyJ'], main: true }],
    update(dt) {
      t += dt;
      if (poseUntil && t >= poseUntil) { rider.setPose('sit'); poseUntil = 0; }
      spin.rotation.y = mine.a - 2.2 + t * omega;
      const mainPhase = phase();
      horses.forEach((h2, idx) => {
        const ph = mainPhase + (h2.phase ?? idx * (TAU / Math.max(1, horses.length)));
        h2.g.position.y = h2.baseY + Math.cos(ph) * 0.35;
        h2.g.rotation.x = -Math.sin(ph) * 0.08;
      });
      const { k, off } = lap(), b = Math.cos(mainPhase);
      if (k !== currentLap) {
        currentLap = k;
        windows[k % 2].forEach(([start, end], idx) => {
          zones[idx].style.left = pct(start) + '%';
          zones[idx].style.width = (pct(end) - pct(start)) + '%';
        });
      }
      ring.visible = tried !== k || Math.abs(off) > RING_WINDOW;
      ring.scale.setScalar(Math.abs(off) < RING_WINDOW ? 1.25 + Math.sin(t * 8) * 0.05 : 1);
      lookFrom(view, model, [9.8 + Math.sin(t * 0.5) * 0.3, 6.0 + b * 0.16, -7.4 + Math.cos(t * 0.5) * 0.25], [2.4, 1.8 + b * 0.1, 0.4], dt, 5.5);
      const grade = judgeRing(off, b), canGrab = tried !== k && grade !== 'miss';
      const tag = tried === k ? '等下一圈' : canGrab ? (grade === 'perfect' ? '★ 完美！摘' : '现在摘') : '等金环靠近';
      dotEl.style.left = pct(off) + '%';
      dotEl.classList.toggle('hot', canGrab);
      if (tag !== bobEl.textContent) bobEl.textContent = tag;
      bobEl.classList.toggle('hot', canGrab);
      if (off > RING_WINDOW && tried !== k && missed !== k && t > 1) { missed = k; combo = 0; ride.combo = 0; view.float('错过了', ring, 'miss'); }
      view.hint(off < -RING_WINDOW && off > -1.4 ? (k % 2 ? '这圈的高点稍晚，盯住金色区域' : '这圈的高点稍早，准备摘环') : '');
    },
    press(id, down) {
      if (id !== 'grab' || !down) return;
      const { k, off } = lap();
      if (tried === k) return;
      if (Math.abs(off) > RING_WINDOW) { view.hint('金环还在前面，等指针进入色带再摘', 1.2); return; }
      tried = k;
      const judge = judgeRing(off, Math.cos(phase()));
      rider.setPose(judge === 'miss' ? 'sad' : 'cheer');
      poseUntil = t + 0.7;
      if (judge === 'miss') { combo = 0; ride.combo = 0; audio.sfx('miss'); view.float('木马太低了', ring, 'miss'); return; }
      combo++; ride.combo = combo;
      const points = RING_POINTS[judge] + (combo - 1) * 10;
      ride.score += points;
      audio.sfx(judge === 'perfect' ? 'perfect' : 'good');
      view.life.fx.ringBurst(ring.getWorldPosition(tmpFx));
      view.float((judge === 'perfect' ? '完美摘环 +' : '摘到了 +') + points, ring, judge === 'perfect' ? 'gold' : 'coin');
    },
    status: () => `${mode.name}档 · 第 ${Math.max(1, lap().k + 1)} 圈 · 连摘 ${combo}`,
    end() {
      rider.root.removeFromParent(); momo.root.removeFromParent();
      spin.rotation.y = 0;
      for (const h2 of horses) { h2.g.position.y = h2.baseY; h2.g.rotation.x = 0; }
      ring.visible = true; ring.scale.setScalar(1);
    },
  });
}

// —— 2. 海上神射手：点气球，金气球会跑，彩虹气球炸掉一整排 ——
function balloonRide(view) {
  const model = view.models.balloon, { boardY, boardZ } = model.userData;
  const mode = ridePace(view.park, 'balloon');
  const COLS = 6, ROWS = 3, slots = Array(COLS * ROWS).fill(null), live = new Set();
  let t = 0, spawnIn = 0.2, goldIn = 5, combo = 0;
  const ride = { score: 0, combo: 0 };
  const multEl = h('span', { class: 'park-gauge-tag hot' }, '倍率 ×1');
  const goldEl = h('span', { class: 'park-gauge-label' }, '🎈 点气球连击');
  view.setGauge(h('div', { class: 'park-gauge-box' }, goldEl, multEl));
  const slotPos = (i) => [-2.2 + (i % COLS) * 0.88, boardY - 0.5 + Math.floor(i / COLS) * 0.82, boardZ + 0.45];
  const add = (kind, slot, pos, vx = 0) => {
    const mesh = balloonMesh(kind);
    mesh.position.set(...pos);
    model.add(mesh);
    const b = { mesh, kind, slot, life: kind === 'gold' ? 9 : (4.5 + Math.random() * 2) / mode.pace, vx: vx * mode.pace, seed: Math.random() * TAU, baseY: pos[1] };
    mesh.userData.balloon = b;
    live.add(b);
    if (slot !== null) slots[slot] = b;
  };
  const remove = (b) => { live.delete(b); if (b.slot !== null) slots[b.slot] = null; b.mesh.removeFromParent(); disposeSceneResources(b.mesh); };
  const pop = (b) => {
    const kind = b.kind, points = Math.round(BALLOONS[kind] * comboMult(combo));
    combo++; ride.combo = combo; ride.score += points;
    view.life.fx.burst(b.mesh.getWorldPosition(tmpFx), kind === 'gold' ? 'willow' : 'confetti');
    view.float('+' + points, b.mesh, kind === 'gold' ? 'gold' : 'coin');
    remove(b);
  };
  lookFrom(view, model, [0, 3.1, 7.8], [0, 2.5, -0.8]);
  return Object.assign(ride, {
    actions: [],
    pointerHint: '点气球打破它',
    update(dt) {
      t += dt;
      if ((spawnIn -= dt) <= 0) {
        spawnIn = Math.max(0.28, 0.55 - t * 0.006) / mode.pace;
        const free = slots.map((b, i) => (b ? -1 : i)).filter((i) => i >= 0);
        if (free.length) { const slot = free[Math.floor(Math.random() * free.length)]; add(Math.random() < 0.09 ? 'rainbow' : 'plain', slot, slotPos(slot)); }
      }
      if ((goldIn -= dt) <= 0) { goldIn = 6 + Math.random() * 3; const dir = Math.random() < 0.5 ? 1 : -1; add('gold', null, [-3.4 * dir, boardY + 1.6, boardZ + 0.9], 2.2 * dir); }
      for (const b of [...live]) {
        b.life -= dt;
        b.mesh.position.y = b.baseY + Math.sin(t * 2.4 + b.seed) * 0.12;
        b.mesh.position.x += b.vx * dt;
        b.mesh.rotation.z = Math.sin(t * 2.1 + b.seed) * 0.06;
        if (b.life <= 0 || Math.abs(b.mesh.position.x) > 3.8) remove(b);
      }
      multEl.textContent = `连击 ${combo} · 倍率 ×${comboMult(combo)}`;
      goldEl.textContent = [...live].some((b) => b.kind === 'gold') ? '🌟 金气球出现！快打它' : '🎈 彩虹气球可炸一整排';
    },
    pointer(kind, x, y) {
      if (kind !== 'down') return;
      const hits = app.ray(x, y, view.camera).intersectObjects([...live].map((b) => b.mesh), true);
      let node = hits[0]?.object;
      while (node && !node.userData.balloon) node = node.parent;
      if (node) {
        const targets = balloonBurstTargets(live, node.userData.balloon, COLS);
        audio.sfx('pop');
        for (const b of targets) pop(b);
        if (targets.length > 1) view.hint(`一排连爆 ${targets.length} 个！`, 1.2);
        return;
      }
      if (combo) view.float('没打中', model, 'miss', [0, boardY + 2, boardZ]);
      combo = 0; ride.combo = 0;
    },
    press() {},
    status: () => `${mode.name}档 · 连击 ${combo} · ×${comboMult(combo)}`,
    end() { for (const b of [...live]) remove(b); },
  });
}

// —— 3. 蜜糖转转杯：沿圆转动茶杯，接住茶壶抛来的甜品 ——
function teacupRide(view) {
  const model = view.models.teacup, { pot, cup, others, radius: R } = model.userData;
  const rider = view.rider(cup, [0, 0.45, 0], 'sit', 0.78);
  const flying = new Set();
  let t = 0, a = Math.PI / 2, vel = 0, dir = 0, spawnIn = 1, combo = 0;
  const held = { left: false, right: false };
  const ride = { score: 0, combo: 0 };
  const shadowMat = mat('#ff7fa8', { opacity: 0.45 });
  const sweetEl = h('span', { class: 'park-gauge-label' }, '🍵 旋转茶杯接甜点');
  const bonusEl = h('span', { class: 'park-gauge-tag' }, '连接 +0%');
  view.setGauge(h('div', { class: 'park-gauge-box' }, sweetEl, bonusEl));
  const place = () => { cup.position.set(Math.cos(a) * R, 0.3, Math.sin(a) * R); };
  const launch = () => {
    const sweet = pickSweet(Math.random()), target = a + (Math.random() - 0.5) * 4;
    const mesh = sweetMesh(sweet), shadow = torus(0.42, 0.06, shadowMat, Math.cos(target) * R, 0.36, Math.sin(target) * R, { rx: Math.PI / 2, cast: false });
    model.add(mesh, shadow);
    flying.add({ sweet, target, mesh, shadow, t: 0, dur: 1.55 });
  };
  place();
  lookFrom(view, model, [0, 10.5, 9.6], [0, 0.4, 0.8]);
  return Object.assign(ride, {
    actions: [
      { id: 'left', label: '◀', keys: ['KeyA', 'ArrowLeft'], hold: true, side: 'left' },
      { id: 'right', label: '▶', keys: ['KeyD', 'ArrowRight'], hold: true, side: 'left' },
    ],
    update(dt) {
      t += dt;
      dir = (held.left ? 1 : 0) - (held.right ? 1 : 0);
      vel += (dir * 2.7 - vel) * Math.min(1, dt * 8);
      a += vel * dt;
      place();
      cup.rotation.y += (1.4 + Math.abs(vel) * 2.6) * dt;
      cup.rotation.z = Math.sin(t * 4.2) * Math.min(0.075, Math.abs(vel) * 0.025);
      pot.rotation.y += dt * 0.5;
      for (const o of others) { o.a += dt * 0.35; o.g.position.set(Math.cos(o.a) * R, 0.3, Math.sin(o.a) * R); o.g.rotation.y += dt * 1.6; }
      lookFrom(view, model, [Math.cos(a) * 0.45, 10.5, 9.6], [Math.cos(a) * 0.65, 0.4, 0.8 + Math.sin(a) * 0.45], dt, 5);
      const rain = t > 20 && t < 25;
      if ((spawnIn -= dt) <= 0) { spawnIn = rain ? 0.42 : Math.max(0.85, 1.45 - t * 0.012); launch(); }
      view.hint(rain ? '彩虹方糖雨！多接几个' : '');
      sweetEl.textContent = rain ? '🌈 彩虹方糖雨降临！' : '🍰 瞄准粉色落点光圈';
      bonusEl.textContent = `连接 ${combo} · 加成 +${Math.min(combo, 10) * 8}%`;
      bonusEl.classList.toggle('hot', combo >= 3);
      for (const f of [...flying]) {
        f.t += dt;
        const k = Math.min(1, f.t / f.dur);
        f.mesh.position.set(Math.cos(f.target) * R * k, 3.2 + (1.6 - 3.2) * k + Math.sin(k * Math.PI) * 2.6, Math.sin(f.target) * R * k);
        f.mesh.rotation.y += dt * 4;
        f.shadow.scale.setScalar(1.6 - k * 0.6);
        if (k < 1) continue;
        flying.delete(f);
        f.mesh.removeFromParent(); disposeSceneResources(f.mesh); f.shadow.removeFromParent(); disposeSceneResources(f.shadow);
        if (Math.abs(angleGap(a, f.target)) < CUP_CATCH) {
          combo++; ride.combo = combo;
          const points = Math.round(f.sweet.points * (1 + Math.min(combo, 10) * 0.08));
          ride.score += points;
          audio.sfx('pick');
          view.life.fx.burst(cup.getWorldPosition(tmpFx).add(tmpOff.set(0, 1.2, 0)), 'confetti');
          view.float(f.sweet.name + ' +' + points, cup, f.sweet.id === 'gold' ? 'gold' : 'coin', [0, 1.8, 0]);
        } else {
          combo = 0; ride.combo = 0;
          view.float('掉在转盘上了', model, 'miss', [Math.cos(f.target) * R, 1, Math.sin(f.target) * R]);
        }
      }
    },
    press(id, down) { if (id in held) held[id] = down; },
    status: () => `连接 ${combo}`,
    end() { for (const f of flying) { f.mesh.removeFromParent(); disposeSceneResources(f.mesh); f.shadow.removeFromParent(); disposeSceneResources(f.shadow); } rider.root.removeFromParent(); cup.rotation.z = 0; a = Math.PI / 2; place(); },
  });
}

// —— 4. 海风摇摆海盗船：顺着摆动方向蓄力，摆过 80° 在最高点敲钟 ——
function pirateRide(view) {
  const model = view.models.pirate, { pivot, ship, bells } = model.userData;
  const rider = view.rider(ship, [3.0, 1.0, 0], 'cheer', 0.9);
  const momo = view.momoRider(ship, [0, 0.6, 0.2]);
  const sw = createSwing(), held = { left: false, right: false }, kick = [0, 0];
  let t = 0;
  const ride = { score: 0, combo: 0 };
  const fillEl = h('b', { class: 'park-gauge-fill' });
  const dotEl = h('i', { class: 'park-gauge-dot' });
  const dirEl = h('span', { class: 'park-gauge-tag' }, '顺势按 ◀ / ▶');
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('span', { class: 'park-gauge-label' }, '🔔 80°'),
    h('div', { class: 'park-gauge-track pirate' }, fillEl, dotEl),
    h('span', { class: 'park-gauge-label' }, '80° 🔔'),
    dirEl));
  lookFrom(view, model, [0, 5.4, 16.5], [0, 5.2, 0]);
  return Object.assign(ride, {
    actions: [
      { id: 'left', label: '◀', keys: ['KeyA', 'ArrowLeft'], hold: true, side: 'left' },
      { id: 'right', label: '▶', keys: ['KeyD', 'ArrowRight'], hold: true, side: 'left' },
      { id: 'bell', label: '敲钟', keys: ['Space', 'KeyJ'], main: true },
    ],
    update(dt) {
      t += dt;
      stepSwing(sw, dt, (held.right ? 1 : 0) - (held.left ? 1 : 0));
      pivot.rotation.z = sw.a;
      bells.forEach((bell, i) => { kick[i] *= Math.exp(-dt * 3); bell.rotation.z = Math.sin(t * 11) * kick[i]; });
      const deg = Math.round((Math.abs(sw.a) * 180) / Math.PI);
      const ready = canRingBell(sw);
      view.hint(ready ? '就是现在，敲钟！' : sw.amp >= SWING.bellAmp * 0.92 ? '快到 80° 了，等船冲到最高点' : '');
      ride.meter = Math.min(1, sw.amp / SWING.bellAmp);
      ride.deg = deg;
      ship.rotation.x = Math.sin(t * 4.5) * 0.014 * ride.meter;
      lookFrom(view, model, [-Math.sin(sw.a) * 1.2, 5.4 + (1 - Math.cos(sw.a)) * 0.7, 16.5], [-Math.sin(sw.a) * 1.8, 5.2 + (1 - Math.cos(sw.a)) * 0.9, 0], dt, 6);
      fillEl.style.width = Math.round(ride.meter * 100) + '%';
      dotEl.style.left = Math.max(4, Math.min(96, 50 + (sw.a / SWING.max) * 46)) + '%';
      dotEl.classList.toggle('hot', ready);
      dirEl.textContent = ready ? '🔔 立即敲钟！' : sw.v >= 0 ? '顺势按住 ▶ 蓄力' : '顺势按住 ◀ 蓄力';
      dirEl.classList.toggle('hot', ready);
    },
    press(id, down) {
      if (id in held) { held[id] = down; return; }
      if (id !== 'bell' || !down) return;
      if (!canRingBell(sw)) { view.hint(sw.amp >= SWING.bellAmp ? '要等船停在最高点那一下' : '还不够高，顺着摆动继续蓄力', 1.5); audio.sfx('miss'); return; }
      const side = sw.a > 0 ? 1 : 0;
      kick[side] = 0.6;
      ride.score++; ride.combo = ride.score;
      audio.sfx('bell');
      view.life.fx.ringBurst(bells[side].getWorldPosition(tmpFx));
      view.float('铛——！', bells[side], 'gold', [0, -0.6, 0]);
      rider.setPose('cheer');
      ringBell(sw);
    },
    status: () => `摆幅 ${ride.deg || 0}° / 80° · 敲钟 ${ride.score} 次`,
    end() { rider.root.removeFromParent(); momo.root.removeFromParent(); pivot.rotation.z = 0; ship.rotation.x = 0; },
  });
}

// —— 5. 星梦摩天轮：座舱升高，拖动望远镜找海上的彩蛋 ——
function ferrisRide(view) {
  const model = view.models.ferris, { wheel, gondolas } = model.userData;
  const mine = gondolas[0], OMEGA = TAU / 58, start = -Math.PI / 2 - mine.a;
  const sights = view.sights, found = new Set();
  let t = 0, yaw = 0, pitch = -0.08, drag = null, quietFor = 0;
  const keys = { left: false, right: false };
  const ride = { score: 0, combo: 0 };
  const badges = new Map();
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('span', { class: 'park-gauge-label' }, '🔭 海湾图鉴'),
    h('div', { class: 'park-sight-dots' }, PARK_SIGHTS.map((s) => {
      const b = h('span', { class: 'park-sight-dot', title: s.name }, '✦');
      badges.set(s.id, b);
      return b;
    }))));
  view.setFov(38);
  const aim = () => {
    const eye = mine.g.localToWorld(tmp.set(0, -1.0, 1.25));
    view.camera.position.copy(eye);
    view.camera.lookAt(eye.x + Math.sin(yaw) * Math.cos(pitch), eye.y + Math.sin(pitch), eye.z + Math.cos(yaw) * Math.cos(pitch));
    view.camera.updateMatrixWorld();
  };
  const nearest = () => {
    let best = null;
    for (const s of sights) if (!found.has(s.userData.sight)) {
      const p = s.getWorldPosition(tmpB).sub(view.camera.position);
      const d = Math.abs(angleGap(Math.atan2(p.x, p.z), yaw));
      if (!best || d < best.d) best = { d, side: angleGap(Math.atan2(p.x, p.z), yaw) > 0 ? '左' : '右' };
    }
    return best;
  };
  wheel.rotation.z = start;
  for (const gd of gondolas) gd.g.rotation.z = -start;
  model.updateMatrixWorld(true);
  aim();
  return Object.assign(ride, {
    actions: [
      { id: 'left', label: '◀', keys: ['KeyA', 'ArrowLeft'], hold: true, side: 'left' },
      { id: 'right', label: '▶', keys: ['KeyD', 'ArrowRight'], hold: true, side: 'left' },
    ],
    pointerHint: '拖动转望远镜，点彩蛋拍下来',
    update(dt) {
      t += dt; quietFor += dt;
      const wRot = start + t * OMEGA;
      wheel.rotation.z = wRot;
      // 摩天轮轿厢平稳重力垂挂：主舱保持水平稳定避免望远镜眩晕，其余轿厢带海风微幅阻尼摆动
      for (const gd of gondolas) {
        const sway = gd === mine ? 0 : Math.sin(t * 1.35 + gd.a * 2) * 0.026;
        gd.g.rotation.z = -wRot + sway;
        gd.g.rotation.x = gd === mine ? 0 : Math.cos(t * 1.05 + gd.a) * 0.015;
      }
      yaw += ((keys.left ? 1 : 0) - (keys.right ? 1 : 0)) * dt * 1.2;
      model.updateMatrixWorld(true);
      aim();
      const near = quietFor > 12 ? nearest() : null;
      view.hint(near ? `往${near.side}边转转看，好像有什么东西` : '');
      if (found.size === sights.length) view.finishEarly?.();
    },
    press(id, down) { if (id in keys) keys[id] = down; },
    pointer(kind, x, y) {
      if (kind === 'down') { drag = { x, y, sx: x, sy: y }; return; }
      if (kind === 'move' && drag) {
        yaw += (x - drag.x) * 0.005; pitch = Math.max(-0.9, Math.min(0.5, pitch - (y - drag.y) * 0.004));
        drag.x = x; drag.y = y; return;
      }
      if (kind !== 'up' || !drag) return;
      const tap = Math.hypot(x - drag.sx, y - drag.sy) < 8;
      drag = null;
      if (!tap) return;
      const hits = app.ray(x, y, view.camera).intersectObjects(sights, true);
      let node = hits[0]?.object;
      while (node && !node.userData.sight) node = node.parent;
      const id = node?.userData.sight;
      if (!id || found.has(id)) return;
      found.add(id); quietFor = 0;
      badges.get(id)?.classList.add('on');
      ride.score = found.size; ride.combo = found.size;
      node.add(torus(2.2, 0.12, glow('#fff3a8', '#ffcc44', 0.9, 2.2), 0, 1, 0, { rx: Math.PI / 2, cast: false }));
      node.children.at(-1).userData.foundMark = true;
      audio.sfx('sparkle');
      const sight = PARK_SIGHTS.find((s) => s.id === id);
      view.flashPhoto(sight.name, sight.line);
      view.float('发现：' + sight.name, node, 'gold', [0, 3, 0]);
      view.hint(sight.line, 2.6);
    },
    status: () => `已拍到 ${found.size} / ${sights.length} 处`,
    end() {
      wheel.rotation.z = 0;
      for (const gd of gondolas) { gd.g.rotation.z = 0; gd.g.rotation.x = 0; }
      for (const s of sights) for (const c of [...s.children]) if (c.userData.foundMark) { c.removeFromParent(); disposeSceneResources(c); }
      view.setFov(view.hubFov);
    },
  });
}

// —— 6. 翡翠天鹅船：驾驶天鹅船收集湖面许愿莲灯，按空格吹号角加速召集小黄鸭跟船 ——
function swanRide(view) {
  const model = view.models.swan, { boat, others, radius: R } = model.userData;
  const rider = view.rider(boat, [-0.24, 0.42, 0.12], 'sit', 0.8);
  const momo = view.momoRider(boat, [0.26, 0.42, 0.12]);
  rider.root.rotation.y = Math.PI;
  momo.root.rotation.y = Math.PI;
  const held = { left: false, right: false };
  const lanterns = [], ducks = [], freeDucks = [];
  let t = 0, bx = 0, bz = 2.2, yaw = 0, boostT = 0, bank = 0, pitch = 0, combo = 0;
  const ride = { score: 0, combo: 0 };
  const duckEl = h('span', { class: 'park-gauge-tag hot' }, '🐤 伴游小黄鸭 ×0');
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('span', { class: 'park-gauge-label' }, '🦢 翡翠湖采莲灯'),
    duckEl));

  const spawnLantern = (i) => {
    const a = (i / 5) * TAU + Math.random() * 0.8, r = 1.4 + Math.random() * (R - 1.8);
    const m = lotusLanternMesh();
    m.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r);
    model.add(m);
    lanterns.push(m);
  };
  const spawnDuck = () => {
    const a = Math.random() * TAU, r = 1.6 + Math.random() * (R - 2.0);
    const m = ducklingMesh();
    m.position.set(Math.cos(a) * r, 0.29, Math.sin(a) * r);
    model.add(m);
    freeDucks.push(m);
  };
  for (let i = 0; i < 5; i++) spawnLantern(i);
  for (let i = 0; i < 3; i++) spawnDuck();
  lookFrom(view, model, [0, 9.2, 11.2], [0, 0.5, 0]);
  return Object.assign(ride, {
    actions: [
      { id: 'left', label: '◀', keys: ['KeyA', 'ArrowLeft'], hold: true, side: 'left' },
      { id: 'right', label: '▶', keys: ['KeyD', 'ArrowRight'], hold: true, side: 'left' },
      { id: 'boost', label: '吹号角加速', keys: ['Space', 'KeyJ'], main: true },
    ],
    update(dt) {
      t += dt;
      boostT = Math.max(0, boostT - dt);
      const turn = (held.left ? 1 : 0) - (held.right ? 1 : 0);
      yaw += turn * SWAN_BOAT.turnRate * dt;
      const spd = boostT > 0 ? SWAN_BOAT.boostSpeed : SWAN_BOAT.speed;
      bx -= Math.sin(yaw) * spd * dt;
      bz -= Math.cos(yaw) * spd * dt;
      const d = Math.hypot(bx, bz);
      if (d > R) {
        bx = (bx / d) * R; bz = (bz / d) * R;
        yaw = Math.atan2(bx, bz);
      }
      // 翡翠天鹅船水面轻摇与转向倾角阻尼
      const damp = Math.min(1, dt * 7);
      bank += (turn * -0.13 + Math.cos(t * 2.1) * 0.028 - bank) * damp;
      pitch += ((boostT > 0 ? -0.08 : 0) + Math.sin(t * 2.7) * 0.032 - pitch) * damp;
      boat.position.set(bx, 0.29 + Math.sin(t * 2.5) * 0.032, bz);
      boat.rotation.set(pitch, yaw, bank);
      for (const o of others) {
        o.a += dt * 0.45;
        const w = t * 2.2 + o.a * 2;
        o.g.position.set(Math.cos(o.a) * 3.1, 0.29 + Math.sin(w) * 0.028, Math.sin(o.a) * 3.1);
        o.g.rotation.set(Math.cos(w) * 0.024, -o.a, Math.sin(w * 0.8) * 0.028);
      }
      lookFrom(view, model, [bx * 0.26, 9.2, 11.2 + bz * 0.18], [bx * 0.42, 0.5, bz * 0.42], dt, 5.5);
      // 收集莲花灯与小黄鸭
      const pullR = boostT > 0 ? 2.1 : 1.25;
      lanterns.forEach((l, idx) => {
        l.position.y = 0.3 + Math.sin(t * 2.2 + idx * 1.3) * 0.022;
        l.rotation.y += dt * 0.45;
        if (Math.hypot(l.position.x - bx, l.position.z - bz) <= pullR) {
          combo++; ride.combo = combo;
          const pts = SWAN_BOAT.lanternPoints + ducks.length * SWAN_BOAT.duckBonus;
          ride.score += pts;
          audio.sfx('sparkle');
          view.life.fx.ringBurst(l.getWorldPosition(tmpFx));
          view.float(`莲灯 +${pts}`, boat, 'gold', [0, 1.8, 0]);
          const a = Math.random() * TAU, nr = 1.4 + Math.random() * (R - 1.8);
          l.position.set(Math.cos(a) * nr, 0.3, Math.sin(a) * nr);
        }
      });
      for (let i = freeDucks.length - 1; i >= 0; i--) {
        const dk = freeDucks[i];
        dk.position.y = 0.29 + Math.sin(t * 3.1 + i * 1.7) * 0.024;
        dk.rotation.z = Math.cos(t * 2.8 + i) * 0.045;
        if (Math.hypot(dk.position.x - bx, dk.position.z - bz) <= pullR) {
          freeDucks.splice(i, 1);
          ducks.push(dk);
          audio.sfx('pick');
          view.float('小黄鸭入队！', boat, 'coin', [0, 1.6, 0]);
          duckEl.textContent = `🐤 伴游小黄鸭 ×${ducks.length}（每盏 +${ducks.length * SWAN_BOAT.duckBonus}）`;
          if (freeDucks.length < 2 && ducks.length < 6) spawnDuck();
        }
      }
      // 伴游小黄鸭排成一列跟在天鹅船尾后并随水波轻摆
      ducks.forEach((dk, i) => {
        const dist = 1.45 + i * 0.72, wakeA = yaw - turn * 0.08 * (i + 1);
        const w = t * 4.2 - i * 0.9;
        dk.position.set(bx + Math.sin(wakeA) * dist, 0.29 + Math.sin(w) * 0.026, bz + Math.cos(wakeA) * dist);
        dk.rotation.set(Math.cos(w) * 0.03, wakeA, Math.sin(w) * 0.055);
      });
    },
    press(id, down) {
      if (id in held) { held[id] = down; return; }
      if (id === 'boost' && down && boostT <= 0.1) {
        boostT = 1.5;
        audio.sfx('good');
        view.life.fx.fountain(boat.getWorldPosition(tmpFx));
        rider.setPose('cheer');
        setTimeout(() => rider.setPose('sit'), 650);
      }
    },
    status: () => `采灯 ${combo} · 小黄鸭 ×${ducks.length}`,
    end() {
      for (const m of [...lanterns, ...ducks, ...freeDucks]) { m.removeFromParent(); disposeSceneResources(m); }
      rider.root.removeFromParent(); momo.root.removeFromParent();
      boat.position.set(0, 0.29, 2.2); boat.rotation.set(0, 0, 0);
      for (const o of others) o.g.rotation.set(0, -o.a, 0);
    },
  });
}

// —— 7. 星际高空飞椅塔：高空旋转离心甩起，按住空格飞向外圈星环、松开收回内圈躲雷云 ——
function swingRide(view) {
  const model = view.models.swing, { canopy, chairs } = model.userData;
  const mine = chairs[0];
  const rider = view.rider(mine.seat, [0, 0.12, 0], 'cheer', 0.8);
  const momo = view.momoRider(chairs[1].seat, [0, 0.12, 0]);
  const targets = [];
  let t = 0, flyHeld = false, flare = 0.2, combo = 0;
  const ride = { score: 0, combo: 0 };
  const bandEl = h('span', { class: 'park-gauge-tag' }, '内圈低轨');
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('span', { class: 'park-gauge-label' }, '🛸 按住空格飞向外圈穿星环'),
    bandEl));

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, isStorm = i === 1 || i === 5, outer = i % 2 === 0;
    const m = starRingMesh(isStorm);
    const r = outer ? 4.8 : 3.5, y = outer ? 6.8 : 5.8;
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    m.rotation.y = -a;
    model.add(m);
    targets.push({ m, a, outer, isStorm, cooldown: 0 });
  }
  lookFrom(view, model, [0, 8.8, 12.6], [0, 5.8, 0]);
  return Object.assign(ride, {
    actions: [{ id: 'fly', label: '离心高飞', keys: ['Space', 'KeyJ'], hold: true, main: true }],
    update(dt) {
      t += dt;
      flare += ((flyHeld ? 1 : 0.12) - flare) * Math.min(1, dt * 5.5);
      canopy.rotation.y = t * 1.55;
      canopy.position.y = 5.4 + flare * 1.8;
      canopy.rotation.z = Math.sin(t * 1.8) * 0.08;
      // 星际高空飞椅塔旋转离心张角与切向迎风后掠摆动
      for (const c of chairs) {
        const wave = Math.sin(t * 2.5 + c.a * 2) * 0.035;
        c.pivot.rotation.z = 0.18 + flare * 0.54 + wave;
        c.pivot.rotation.x = -0.05 - flare * 0.09 + Math.cos(t * 2.1 + c.a) * 0.02;
        if (c.seat) c.seat.rotation.z = -flare * 0.1 + wave * 0.5;
      }
      lookFrom(view, model, [Math.sin(t * 0.4) * 0.55, 8.8 + flare * 0.85, 12.6], [0, 5.6 + flare * 0.75, 0], dt, 5.5);
      const inOuter = flare >= 0.55;
      bandEl.textContent = inOuter ? '🌟 外圈高空（穿外环）' : '🌙 内圈低空（穿内环）';
      bandEl.classList.toggle('hot', inOuter);
      const myAngle = (canopy.rotation.y + mine.a) % TAU;
      for (const tg of targets) {
        tg.cooldown = Math.max(0, tg.cooldown - dt);
        if (tg.cooldown > 0) continue;
        if (Math.abs(angleGap(myAngle, tg.a)) < 0.24 && tg.outer === inOuter) {
          tg.cooldown = 1.8;
          if (tg.isStorm) {
            combo = 0; ride.combo = 0;
            audio.sfx('miss');
            view.float('⚡ 擦到雷云了', tg.m, 'miss');
          } else {
            combo++; ride.combo = combo;
            const pts = HIGH_SWING.ringPoints + (combo - 1) * 10;
            ride.score += pts;
            audio.sfx('perfect');
            view.life.fx.ringBurst(tg.m.getWorldPosition(tmpFx));
            view.float(`穿环 +${pts}`, tg.m, 'gold');
          }
        }
      }
    },
    press(id, down) { if (id === 'fly') flyHeld = down; },
    status: () => `连穿 ${combo} 环`,
    end() {
      for (const tg of targets) { tg.m.removeFromParent(); disposeSceneResources(tg.m); }
      rider.root.removeFromParent(); momo.root.removeFromParent();
      canopy.rotation.set(0, 0, 0); canopy.position.y = 6.2;
      for (const c of chairs) { c.pivot.rotation.set(0, 0, 0); if (c.seat) c.seat.rotation.set(0, 0, 0); }
    },
  });
}

// —— 8. 海湾碰碰船：驾驶大喵碰碰船涡轮冲撞对手，抢海湾漂流礼盒 ——
function bumperRide(view) {
  const model = view.models.bumper, { mine, rivals, radius: R } = model.userData;
  const rider = view.rider(mine, [0, 0.34, 0.1], 'cheer', 0.78);
  const momo = view.momoRider(mine, [0, 0.42, -0.32]);
  rider.root.rotation.y = Math.PI;
  momo.root.rotation.y = Math.PI;
  const held = { left: false, right: false };
  const chests = [];
  let t = 0, bx = 0, bz = 2.0, yaw = 0, dashT = 0, combo = 0;
  const ride = { score: 0, combo: 0 };
  const hitEl = h('span', { class: 'park-gauge-tag hot' }, '💥 冲撞连击 ×0');
  view.setGauge(h('div', { class: 'park-gauge-box' },
    h('span', { class: 'park-gauge-label' }, '🛟 涡轮冲撞与抢礼盒'),
    hitEl));

  for (let i = 0; i < 2; i++) {
    const m = floatingChestMesh(), a = i * Math.PI + 0.8;
    m.position.set(Math.cos(a) * 2.4, 0.3, Math.sin(a) * 2.4);
    model.add(m);
    chests.push(m);
  }
  rivals.forEach((rv, i) => {
    const a = (i / rivals.length) * TAU + 0.5;
    rv.vx = Math.cos(a) * 2.8; rv.vz = Math.sin(a) * 2.8;
    rv.cd = 0;
  });
  lookFrom(view, model, [0, 9.6, 11.4], [0, 0.4, 0]);
  return Object.assign(ride, {
    actions: [
      { id: 'left', label: '◀', keys: ['KeyA', 'ArrowLeft'], hold: true, side: 'left' },
      { id: 'right', label: '▶', keys: ['KeyD', 'ArrowRight'], hold: true, side: 'left' },
      { id: 'dash', label: '涡轮冲撞', keys: ['Space', 'KeyJ'], main: true },
    ],
    update(dt) {
      t += dt;
      dashT = Math.max(0, dashT - dt);
      const turn = (held.left ? 1 : 0) - (held.right ? 1 : 0);
      yaw += turn * 2.7 * dt;
      const spd = dashT > 0 ? BUMPER_BOAT.dashSpeed : BUMPER_BOAT.speed;
      bx -= Math.sin(yaw) * spd * dt;
      bz -= Math.cos(yaw) * spd * dt;
      const d = Math.hypot(bx, bz);
      if (d > R) { bx = (bx / d) * R; bz = (bz / d) * R; yaw = Math.atan2(bx, bz); }
      mine.position.set(bx, 0.29 + Math.sin(t * 2.8) * 0.026, bz);
      mine.rotation.set(dashT > 0 ? -0.09 : Math.sin(t * 2.4) * 0.024, yaw, -turn * 0.09);
      lookFrom(view, model, [bx * 0.24, 9.6, 11.4 + bz * 0.16], [bx * 0.38, 0.4, bz * 0.38], dt, 6);
      // 对手移动与碰撞反弹
      for (const rv of rivals) {
        rv.cd = Math.max(0, (rv.cd || 0) - dt);
        rv.g.position.x += rv.vx * dt;
        rv.g.position.z += rv.vz * dt;
        const rd = Math.hypot(rv.g.position.x, rv.g.position.z);
        if (rd > R) {
          rv.g.position.x = (rv.g.position.x / rd) * R;
          rv.g.position.z = (rv.g.position.z / rd) * R;
          rv.vx = -rv.vx * 0.9; rv.vz = -rv.vz * 0.9;
        }
        rv.g.rotation.y = Math.atan2(-rv.vx, -rv.vz);
        const gap = Math.hypot(rv.g.position.x - bx, rv.g.position.z - bz);
        if (gap < 1.55 && rv.cd <= 0) {
          rv.cd = 0.75;
          const nx = (rv.g.position.x - bx) / (gap || 1), nz = (rv.g.position.z - bz) / (gap || 1);
          rv.vx = nx * (dashT > 0 ? 7.5 : 4.8);
          rv.vz = nz * (dashT > 0 ? 7.5 : 4.8);
          combo++; ride.combo = combo;
          const pts = (dashT > 0 ? BUMPER_BOAT.bumpPoints + 25 : BUMPER_BOAT.bumpPoints) + Math.min(combo, 8) * 8;
          ride.score += pts;
          audio.sfx(dashT > 0 ? 'perfect' : 'pop');
          view.life.fx.burst(rv.g.getWorldPosition(tmpFx), 'confetti');
          view.float(`砰！+${pts}`, rv.g, dashT > 0 ? 'gold' : 'coin', [0, 1.5, 0]);
          hitEl.textContent = `💥 冲撞连击 ×${combo}`;
        }
      }
      // 拾取漂流礼盒
      for (const ch of chests) {
        ch.rotation.y += dt * 1.8;
        if (Math.hypot(ch.position.x - bx, ch.position.z - bz) < 1.35) {
          ride.score += BUMPER_BOAT.chestPoints;
          audio.sfx('sparkle');
          view.life.fx.ringBurst(ch.getWorldPosition(tmpFx));
          view.float(`漂流礼盒 +${BUMPER_BOAT.chestPoints}`, mine, 'gold', [0, 1.8, 0]);
          const a = Math.random() * TAU, nr = 1.2 + Math.random() * (R - 1.5);
          ch.position.set(Math.cos(a) * nr, 0.3, Math.sin(a) * nr);
        }
      }
    },
    press(id, down) {
      if (id in held) { held[id] = down; return; }
      if (id === 'dash' && down && dashT <= 0.1) {
        dashT = 0.65;
        audio.sfx('go');
        view.life.fx.fountain(mine.getWorldPosition(tmpFx));
      }
    },
    status: () => `连撞 ${combo} 次`,
    end() {
      for (const ch of chests) { ch.removeFromParent(); disposeSceneResources(ch); }
      rider.root.removeFromParent(); momo.root.removeFromParent();
      mine.position.set(0, 0.29, 2.0); mine.rotation.set(0, 0, 0);
    },
  });
}

export const RIDE_CONTROLLERS = Object.freeze({
  carousel: carouselRide,
  balloon: balloonRide,
  teacup: teacupRide,
  pirate: pirateRide,
  ferris: ferrisRide,
  swan: swanRide,
  swing: swingRide,
  bumper: bumperRide,
});
