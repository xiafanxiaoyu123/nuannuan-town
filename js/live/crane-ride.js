// 大纸鹤环镇旅行：复用场景中的纸鹤，只把鹤身带离检修支架。
import { THREE } from '../core/kit.js';
import { S, bus, save } from '../core/state.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { feel, scratch } from '../core/kernel.js';
import { app } from '../core/app.js';
import { fx } from '../core/fx.js';
import { seasonForMonth } from '../world/seasons.js';
import { CLUE_SPOTS, DISCOVERY_CHAIN, chainProgress, nextClue, clueSpot, seasonalVariant, hintRegion, echoFor, TRAIL_SKILLS, PLATFORM_ROUTE, firstChainProgress } from '../shared/life-discoveries.js';
// 乘坐专项：纯数据与判定放在 shared/crane-ride-rules.js，这里只做场景接线。
import { RIDE_LENGTHS, AERIAL_CLUES, WAVE_FOLKS, flightPlan, flightSample, rideLength, rideStopsFor, RISE_SECONDS as RISE, CRANE_SHORT_SECONDS } from '../shared/crane-ride-rules.js';
export { RIDE_LENGTHS, AERIAL_CLUES, WAVE_FOLKS, CRANE_SHORT_SECONDS };

export const CRANE_RIDE_SECONDS = 42;
const smooth = n => { n = Math.max(0, Math.min(1, n)); return n * n * (3 - 2 * n); };

// ————— 《光·遇》御风加速光环与云海星尘收集 —————
const WIND_RINGS = Object.freeze({
  sea_arch: Object.freeze({ ringId: 'sea_arch', name: '🌬️海湾风环', boostLabel: '🌬️御风滑翔加速', speedMult: 1.45, durationSec: 5, durationMs: 5000, scoreBonus: 20, stardust: 3 }),
  bell_spire: Object.freeze({ ringId: 'bell_spire', name: '🌬️钟楼风环', boostLabel: '🌬️御风滑翔加速', speedMult: 1.45, durationSec: 5, durationMs: 5000, scoreBonus: 20, stardust: 4 }),
  cloud_ridge: Object.freeze({ ringId: 'cloud_ridge', name: '🌬️云脊风环', boostLabel: '🌬️御风滑翔加速', speedMult: 1.45, durationSec: 5, durationMs: 5000, scoreBonus: 20, stardust: 5 }),
});

const WIND_STREAK_TIERS = Object.freeze([
  Object.freeze({ streak: 1, title: '乘风破云·一阶', trailEffect: '🌬️清风翼轨流光', speedMult: 1.45, scoreBonus: 20 }),
  Object.freeze({ streak: 2, title: '乘风破云·二阶', trailEffect: '🌪️破云双翼流光', speedMult: 1.6, scoreBonus: 30 }),
  Object.freeze({ streak: 3, title: '乘风破云·三阶满层', trailEffect: '⚡凌霄极光流光', speedMult: 1.75, scoreBonus: 45 }),
]);

function evalCraneWindRing(state, ringId = 'sea_arch', telemetry = null) {
  const target = state && typeof state === 'object' ? state : {};
  const rId = String(ringId || 'sea_arch').trim() || 'sea_arch';
  const ringDef = WIND_RINGS[rId] || WIND_RINGS.sea_arch;
  const nextStreak = Math.min(3, Math.max(1, (Number(target.windStreak) || 0) + 1));
  const tier = WIND_STREAK_TIERS[nextStreak - 1];
  const altitude = Number(telemetry?.altitude ?? target.altitude ?? 15);
  const pitchAngle = Number(telemetry?.pitchAngle ?? telemetry?.pitch ?? target.pitchAngle ?? 0);
  const optimalTrim = altitude >= 14 && Math.abs(pitchAngle) <= 22;
  const speedMult = tier.speedMult;
  const scoreBonus = tier.scoreBonus;

  target.windStreak = nextStreak;
  target.windStreakTitle = tier.title;
  target.trailEffect = tier.trailEffect;
  target.altitude = altitude;
  target.pitchAngle = pitchAngle;
  target.optimalTrim = optimalTrim;
  target.speedMult = speedMult;
  target.boostDuration = 5;
  target.boostDurationSec = 5;
  target.boostMs = 5000;
  target.boostRemaining = 5;
  target.boostActive = true;
  target.boostLabel = '🌬️御风滑翔加速';
  target.score = (Number(target.score) || 0) + scoreBonus;
  target.cloudStardust = Number(target.cloudStardust) || 0;
  if (!Array.isArray(target.windRingsPassed)) target.windRingsPassed = [];
  if (!target.windRingsPassed.includes(rId)) target.windRingsPassed.push(rId);
  if (telemetry?.autoCollectStardust) {
    collectCloudStardust(target, ringDef.stardust || 1);
  }
  return {
    ok: true,
    ringId: rId,
    name: ringDef.name,
    label: '🌬️御风滑翔加速',
    boostLabel: `🌬️御风滑翔加速 · ${tier.title}`,
    effect: tier.trailEffect,
    windStreak: nextStreak,
    maxWindStreak: 3,
    windStreakTitle: tier.title,
    trailEffect: tier.trailEffect,
    altitude,
    pitchAngle,
    optimalTrim,
    speedMult,
    duration: 5,
    durationSec: 5,
    durationMs: 5000,
    scoreBonus,
    scoreDelta: scoreBonus,
    score: target.score,
    totalScore: target.score,
    boostActive: true,
    state: target,
  };
}

function collectCloudStardust(state, count = 1) {
  const target = state && typeof state === 'object' ? state : {};
  const rawCount = count === undefined ? 1 : Number(count);
  const added = Number.isFinite(rawCount) ? Math.max(0, Math.trunc(rawCount)) : 1;
  target.cloudStardust = (Number(target.cloudStardust) || 0) + added;
  target.stardustLabel = '✨云海星尘';
  target.score = Number(target.score) || 0;
  const souvenirUnlocked = target.cloudStardust >= 3;
  const momoSouvenir = souvenirUnlocked ? '🎫大喵高空留影纪念签' : null;
  target.souvenirUnlocked = souvenirUnlocked;
  target.momoSouvenir = momoSouvenir;
  return {
    ok: true,
    added,
    count: target.cloudStardust,
    cloudStardust: target.cloudStardust,
    windStreak: Number(target.windStreak) || 0,
    souvenirUnlocked,
    momoSouvenir,
    label: '✨云海星尘',
    item: '✨云海星尘',
    banner: `✨云海星尘 ×${target.cloudStardust}${souvenirUnlocked ? ` · 已兑换${momoSouvenir}` : ''}`,
    state: target,
  };
}

const CRANE_RIDE = Object.freeze({
  WIND_RINGS,
  WIND_STREAK_TIERS,
  evalCraneWindRing,
  collectCloudStardust,
  installCraneRide,
  CRANE_RIDE_SECONDS,
  CRANE_SHORT_SECONDS,
  RIDE_LENGTHS,
  AERIAL_CLUES,
  WAVE_FOLKS,
});
if (typeof globalThis !== 'undefined') globalThis.CRANE_RIDE = CRANE_RIDE;
Object.assign(installCraneRide, { WIND_RINGS, WIND_STREAK_TIERS, evalCraneWindRing, collectCloudStardust, CRANE_RIDE });

export function installCraneRide(game, stand, bird) {
  const town = game.town, ui = game.ui;
  if (town.craneRide) town.craneRide.dispose();
  const departure = new THREE.Vector3();
  stand.updateMatrixWorld(true); bird.getWorldPosition(departure);
  const cruise = departure.clone().setY(14);
  // 每段有八个等时节点。第 2 和第 6 个节点把地标放在骑手右侧，首尾都接回升降点。
  const ROUTES = [
    { id: 'coast', name: '海岸线',
      points: [[-6, 13, 24], [-2, 11, 34], [12, 12, 33], [16, 14, 20], [0, 13, 40], [-17, 11, 39], [-23, 12, 23]],
      stops: [{ p: 0.25, name: '观星石上空', line: '木栈桥旁有一颗小小的星，晚上也能来向它许愿。' },
        { p: 0.75, name: '彩虹码头', line: '彩色木板一路铺进海里，沿着这条栈桥可以去海滨乐园。' }] },
    { id: 'rooftop', name: '小镇屋顶',
      points: [[-4, 13, 23], [1, 11, 18], [14, 13, 12], [18, 14, 3], [10, 12, -5], [-2, 12, -2], [-14, 13, 3]],
      stops: [{ p: 0.25, name: '喷泉广场', line: '沿着四面铺开的花路走，都会回到广场的喷泉边。' },
        { p: 0.75, name: '花店屋顶', line: '从屋顶认认花店，隔壁还飘着咖啡香。' }] },
    { id: 'ranch', name: '田园线',
      points: [[-16, 13, 16], [-25, 11, 7], [-18, 12, -4], [0, 13, 2], [20, 13, 10], [27, 11, 25], [11, 13, 25]],
      stops: [{ p: 0.25, name: '家园门前', line: '看见红屋顶了吗？回到家园，就能去后院照看牧场。' },
        { p: 0.75, name: '共建花园', line: '花园就在染坊和海岸之间，路过时来看看大家的进度吧。' }] },
  ];
  const curveFor = (id) => {
    const routeDef = ROUTES.find(value => value.id === id) || ROUTES[0];
    const points = routeDef.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    return { def: routeDef, curve: new THREE.CatmullRomCurve3([cruise.clone(), ...points], true, 'catmullrom', 0.35) };
  };
  const point = new THREE.Vector3(), tangent = new THREE.Vector3(), local = new THREE.Vector3();
  const look = new THREE.Vector3(), follow = new THREE.Vector3(), aim = new THREE.Object3D();
  const savedLocal = bird.position.clone(), savedRotation = bird.rotation.clone();
  const basePlayer = town.updatePlayer, baseZone = town.setZone, baseMode = town.setMode;
  const baseExit = town.onExit, baseModal = town.setModal, baseInter = town.allInter;
  let ride = null, disposed = false;

  const nearby = () => town.zone === 'town' && Math.hypot(town.pos.x - departure.x, town.pos.z - departure.z) < 3.5;
  const allowed = () => !disposed && !ride && nearby() && town.active && !game.busy && !town.photoOn && !town.decor.active && town.camMode === 'play';
  const noInput = () => { town.keys.clear(); town.moveTo = null; town.stick.x = town.stick.y = 0; town.cur = null; town.curLabel = null; bus.emit('prompt', null); };

  function applyRider(dt = 0) {
    if (!ride) return;
    const p = town.player;
    const yaw = ride.heading + Math.PI / 2;
    p.setPose('idle'); p.targetMove = p.move = 0;
    p.update(dt);
    p.root.position.copy(point); p.root.position.y += 0.17;
    p.root.rotation.set(0, yaw, 0);
    p.body.position.y = 0.43; p.body.rotation.x = -0.04;
    p.legL.rotation.x = p.legR.rotation.x = -Math.PI / 2;
    p.armL.rotation.x = p.armR.rotation.x = -0.45;
    p.armL.rotation.z = -0.08; p.armR.rotation.z = 0.08;
    if (p.shadowBlob) p.shadowBlob.visible = false;
    // 大喵同乘纸鹤前背，随风轻轻晃动
    const m = town.momo;
    if (m?.root) {
      m.setPose?.('sit', 0.25);
      m.targetMove = m.move = 0;
      m.update(dt);
      m.root.position.set(point.x + Math.sin(yaw) * 0.48, point.y + 0.24, point.z + Math.cos(yaw) * 0.48);
      m.root.rotation.set(0, yaw, 0);
      if (m.shadowBlob) m.shadowBlob.visible = false;
    }
    town.pos.copy(point); town.pos.y = 0;
  }

  function end(reason = 'complete') {
    if (!ride) return false;
    const old = ride; ride = null;
    if (old.onKey) window.removeEventListener('keydown', old.onKey, true);
    clearTimeout(old.waveTimer);
    stand.userData.riding = false; stand.userData.fly = 0;
    bird.position.copy(savedLocal); bird.rotation.copy(savedRotation);
    bird.userData.flap?.(0, 0);
    town.pos.copy(old.pos); town.player.root.position.copy(old.pos);
    town.player.root.rotation.copy(old.rotation); town.player.setPose(old.pose);
    town.player.update(0); town.player.body.position.y = old.bodyY;
    town.player.legL.rotation.x = town.player.legR.rotation.x = 0;
    if (town.player.shadowBlob) town.player.shadowBlob.visible = old.shadowVisible;
    if (town.momo?.root && old.momoPos) {
      town.momo.root.position.copy(old.momoPos);
      town.momo.root.rotation.y = old.momoRot || 0;
      town.momo.setPose?.('idle', 0);
      if (town.momo.shadowBlob && old.momoShadow !== undefined) town.momo.shadowBlob.visible = old.momoShadow;
    }
    town.faceTarget = old.face; town.lock = old.lock;
    town.camYaw = old.camYaw; town.camPitch = old.camPitch; town.zoom = old.zoom;
    Object.assign(town.rig, old.rig); Object.assign(town.goal, old.goal);
    town.cine = old.cine; town.camera.position.copy(old.cameraPosition); town.camera.quaternion.copy(old.cameraQuaternion);
    town.camera.fov = old.fov; town.camera.near = old.near; town.camera.updateProjectionMatrix();
    baseMode.call(town, old.mode); baseModal.call(town, old.modal); town.camSnap = false;
    game.busy = old.busy; noInput();
    old.overlay.remove(); ui.showHUD(old.hudVisible);
    if ((reason === 'complete' || reason === 'return') && old.prevFocus?.isConnected) {
      old.prevFocus.focus({ preventScroll: true });
    }
    town.renderOptimizer?.invalidateBounds();
    if (reason === 'complete' || reason === 'return') {
      const status = reason === 'complete' ? '已完成' : '提前返回';
      ui.toast(old.def.name + ' · ' + rideLength(old.length).name + status + (old.clue ? '，到探索手账重读空中线索' : '，已回到出发处'));
    }
    return true;
  }

  function step(dt, time = 0) {
    if (!ride) return;
    if (!town.active || town.zone !== 'town' || town.camMode !== 'craneRide') { end('exit'); return; }
    if (ride.paused) return;
    const total = ride.seconds;
    ride.elapsed = Math.min(total, ride.elapsed + Math.max(0, dt));
    if (ride.boostRemaining > 0) {
      ride.boostRemaining = Math.max(0, ride.boostRemaining - Math.max(0, dt));
      ride.speedMult = ride.boostRemaining > 0 ? 1.45 : 1;
      ride.boostActive = ride.boostRemaining > 0;
    }
    const elapsed = ride.elapsed;
    const sample = flightSample(ride.plan, elapsed), progress = sample.position;
    ride.stop = sample.stop;
    let targetHeading;
    if (elapsed < RISE) {
      point.copy(departure).lerp(cruise, smooth(elapsed / RISE));
      ride.curve.getTangentAt(0, tangent);
      targetHeading = Math.atan2(-tangent.z, tangent.x);
    } else if (progress !== null) {
      ride.curve.getPoint(progress, point);
      ride.curve.getTangent(progress, tangent);
      if (sample.returning) tangent.negate();
      targetHeading = Math.atan2(-tangent.z, tangent.x);
    } else {
      point.copy(cruise).lerp(departure, smooth((elapsed - (total - RISE)) / RISE));
      targetHeading = stand.rotation.y;
    }
    const delta = Math.atan2(Math.sin(targetHeading - ride.heading), Math.cos(targetHeading - ride.heading));
    ride.heading += delta * (1 - Math.exp(-2.2 * dt));
    ride.altitude = Math.round(point.y * 10) / 10;
    ride.pitchAngle = Math.round(Math.atan2(tangent.y, Math.max(0.001, Math.hypot(tangent.x, tangent.z))) * (180 / Math.PI) * 10) / 10;
    local.copy(point); stand.worldToLocal(local); bird.position.copy(local);
    bird.rotation.set(0, ride.heading - stand.rotation.y, 0);
    bird.userData.flap?.(time * 4.2, 0.19);
    applyRider(0);
    // —— 停靠观察、机上拍照时刻、路过招手、空中专属线索 ——
    if (ride.photoReady !== !!ride.stop) {
      ride.photoReady = !!ride.stop;
      const { stopLine, photoTip, land, snapBtn } = ride.el;
      stopLine.textContent = ride.stop?.line || (ride.short ? '短程看一处风景，半圈后折返。' : '长程在两处停靠，留意空中的线索。');
      photoTip.hidden = !ride.photoReady;
      if (document.activeElement === land && !ride.photoReady) snapBtn.focus({ preventScroll: true });
      land.hidden = !ride.photoReady || !S.live?.photo?.camera;
      photoTip.textContent = !land.hidden ? '按 F 或点「落地开相机」结束飞行' : '没有相机也能点「拍下这一刻」保存画面';
    }
    if (ride.waveSpots?.length) {
      for (const spot of ride.waveSpots) {
        if (ride.waveDone[spot.id]) continue;
        if (Math.hypot(point.x - spot.x, point.z - spot.z) < 8) {
          ride.waveDone[spot.id] = 1;
          ride.wave = `${WAVE_FOLKS[spot.id]}抬头向你招手`;
          if (ride.el?.waveLine) { ride.el.waveLine.textContent = ride.wave; ride.el.waveLine.hidden = false; }
          clearTimeout(ride.waveTimer);
          ride.waveTimer = setTimeout(() => { if (ride?.el) ride.el.waveLine.hidden = true; }, 2800);
          audio.sfx('pop', 2);
          fx.hearts(town.scene, new THREE.Vector3(spot.x, 2.2, spot.z), 4);
        }
      }
    }
    if (!ride.short && !ride.clueDone && progress != null) {
      const clue = AERIAL_CLUES.find(value => Math.abs(progress - value.at) < 0.04);
      if (clue) {
        ride.clueDone = true; ride.clue = clue;
        if (ride.el?.clueLine) { ride.el.clueLine.textContent = '空中的线索：' + clue.name + ' · 已记入探索手账'; ride.el.clueLine.hidden = false; }
        S.live.craneRide = { clue: clue.id, day: S.gday }; save();
        ui.toast(`发现了只有空中才看得见的线索：${clue.name}`, { kind: 'ach', life: 3200 });
        fx.sparkle(town.scene, new THREE.Vector3(point.x, point.y, point.z), 10, ['#ffe9a8', '#ffffff']);
      }
    }
    let stage = ride.short ? '短程飞行' : '环镇飞行';
    if (elapsed < RISE) stage = '正在平稳起飞';
    else if (elapsed >= total - RISE) stage = '正在降落';
    else if (ride.stop) stage = '停靠 · ' + ride.stop.name;
    else if (sample.returning) stage = '折返中';
    const status = ride.def.name + ' · ' + stage + ' · ' + sample.percent + '%';
    if (ride.progress.textContent !== status) ride.progress.textContent = status;
    if (elapsed >= total) end();
  }

  function capture() {
    if (!ride) return null;
    const canvas = app.renderer.domElement;
    audio.sfx('equip');
    app.frame();
    let url = '';
    try { url = canvas.toDataURL('image/png'); } catch { url = ''; }
    if (!url) { ui.toast('这一帧没抓到，再试一次', { kind: 'warn' }); return null; }
    const link = document.createElement('a');
    link.href = url; link.download = 'nuannuan-crane-ride.png'; link.click();
    ui.toast(ride.stop ? `已拍下${ride.stop.name} ♡` : '已拍下这一刻 ♡', { kind: 'ach', life: 2200 });
    return url;
  }

  function start(routeId = 'coast', length = 'long') {
    if (!allowed() || ui.modals) return false;
    const chosen = curveFor(routeId);
    const chosenLength = rideLength(length), plan = flightPlan(chosen.def.stops, chosenLength.id);
    const { short } = plan;
    game.cancelGuidance?.();
    const progress = h('span', { class: 'bento-stat-bar', role: 'status', 'aria-live': 'off' }, '正在平稳起飞');
    const stopLine = h('p', { class: 'crane-ride-line', 'data-crane-stop': '' }, short ? '短线会飞到半圈，看过一处风景再折返。' : '整圈飞完大约 42 秒，途中会停两处。');
    const photoTip = h('p', { class: 'crane-ride-tip', 'data-crane-photo-tip': '', hidden: true }, '');
    const waveLine = h('p', { class: 'crane-ride-tip', 'data-crane-wave': '', hidden: true }, '');
    const clueLine = h('p', { class: 'crane-ride-line', 'data-crane-clue': '', hidden: true }, '');
    const boostLine = h('p', { class: 'crane-ride-tip', 'data-crane-boost-line': '', hidden: true }, '');
    const snapBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-crane-photo': '', onclick: () => { if (ride?.overlay === overlay) capture(); } }, '拍下这一刻');
    const pause = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-crane-pause': '',
      onclick: () => {
        if (ride?.overlay !== overlay) return;
        ride.paused = !ride.paused;
        pause.textContent = ride.paused ? '继续飞行' : '暂停观景';
        boostBtn.disabled = ride.paused;
        audio.sfx('tab');
      },
    }, '暂停观景');
    const land = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-crane-land-camera': '', hidden: true,
      onclick: () => toPhoto(),
    }, '落地开相机');
    const boostBtn = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-crane-boost': '', onclick: () => {
      if (ride?.overlay !== overlay || ride.paused) return;
      const ringRes = evalCraneWindRing(ride, `ring_${ride.routeId || 'sea_arch'}`, { altitude: ride.altitude, pitchAngle: ride.pitchAngle });
      const dustRes = collectCloudStardust(ride, 1);
      if (ride.el?.boostLine) {
        ride.el.boostLine.textContent = `${ringRes.boostLabel} (${ringRes.speedMult}x · 高度${ringRes.altitude}m/俯仰${ringRes.pitchAngle}° · +${ringRes.scoreBonus}) · ${dustRes.banner}`;
        ride.el.boostLine.hidden = false;
      }
      audio.sfx?.('whoosh');
    } }, '🌬️御风滑翔加速');
    const back = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-crane-return': '', onclick: () => { if (ride?.overlay !== overlay) return; audio.init(); audio.sfx('click'); end('return'); } }, '提前返回');
    const rowEl = h('div', {
      class: 'crane-ride-row',
      onkeydown: (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const btns = [snapBtn, pause, land, boostBtn, back].filter(b => !b.disabled && !b.hidden);
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx < 0) return;
        e.preventDefault();
        btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
      },
    }, snapBtn, pause, land, boostBtn, back);
    const overlay = h('div', { class: 'crane-ride-overlay', style: {
      position: 'fixed', inset: '0', zIndex: '90', display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'flex-end', padding: 'max(16px, env(safe-area-inset-top)) 14px max(20px, env(safe-area-inset-bottom))',
      pointerEvents: 'auto', touchAction: 'none', boxSizing: 'border-box',
    } }, h('div', { class: 'crane-ride-hud bento-row-card' }, progress, stopLine, photoTip, waveLine, clueLine, boostLine, rowEl));
    // 机上拍照时刻：停靠时按 F 打开现有相机（photo.enter），不改拍照模块本身。
    const toPhoto = () => {
      if (ride?.overlay !== overlay || !ride.photoReady) return false;
      if (!S.live?.photo?.camera) { ui.toast('想拍照得先在莱拉那里买一台相机'); return false; }
      end('photo');
      // 用 app 上的运行时注册表取相机，避免 crane-ride -> photo -> visitors 的静态循环
      try { const shooter = app.photo; if (!disposed && shooter?.enter) shooter.enter(game); } catch { /* 相机不可用时保持落地 */ }
      return true;
    };
    const onKey = (e) => {
      if (e.code === 'Escape' && !e.repeat && ride && !ui.modals) { e.preventDefault(); e.stopImmediatePropagation(); audio.init(); audio.sfx('click'); end('return'); return; }
      if (e.code === 'KeyF' && !e.repeat && ride?.photoReady) { e.preventDefault(); e.stopImmediatePropagation(); toPhoto(); }
    };
    window.addEventListener('keydown', onKey, true);
    const prevFocus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    ride = { elapsed: 0, progress, overlay, heading: stand.rotation.y, routeId: chosen.def.id, curve: chosen.curve, def: chosen.def, plan, stop: null,
      short, seconds: chosenLength.seconds, length: chosenLength.id, paused: false, photoReady: false, clue: null, clueDone: false,
      speedMult: 1, boostRemaining: 0, boostActive: false, score: 0, cloudStardust: 0,
      wave: '', waveTimer: null, waveSpots: town.inter.filter(entry => WAVE_FOLKS[entry.id] && Number.isFinite(entry.x)), waveDone: {},
      onKey, prevFocus, el: { stopLine, photoTip, waveLine, clueLine, boostLine, land, snapBtn },
      pos: town.pos.clone(), rotation: town.player.root.rotation.clone(), face: town.faceTarget,
      pose: town.player.pose, bodyY: town.player.body.position.y, shadowVisible: town.player.shadowBlob?.visible,
      momoPos: town.momo?.root?.position.clone(), momoRot: town.momo?.root?.rotation.y || 0, momoShadow: town.momo?.shadowBlob?.visible,
      busy: game.busy, modal: town.modal, mode: town.camMode, lock: town.lock,
      hudVisible: !ui.hud.classList.contains('off'), cine: town.cine, camYaw: town.camYaw, camPitch: town.camPitch,
      zoom: town.zoom, rig: { ...town.rig }, goal: { ...town.goal }, fov: town.camera.fov, near: town.camera.near,
      cameraPosition: town.camera.position.clone(), cameraQuaternion: town.camera.quaternion.clone(),
    };
    point.copy(departure); stand.userData.fly = 0; stand.userData.riding = true;
    game.busy = true; baseMode.call(town, 'craneRide'); baseModal.call(town, true); town.lock = 0;
    noInput(); ui.showHUD(false); ui.root.append(overlay);
    snapBtn.focus({ preventScroll: true });
    town.cine = (_time, _dt, camera) => {
      if (!ride) return;
      const entrance = smooth(ride.elapsed / RISE), exit = smooth((ride.seconds - ride.elapsed) / RISE);
      const blend = Math.min(entrance, exit);
      follow.set(point.x + 10, point.y + 16, point.z + 13);
      look.set(point.x + 3.3, point.y - 4, point.z - 2.54);
      aim.position.copy(follow); aim.lookAt(look); aim.rotateY(Math.PI);
      camera.position.copy(ride.cameraPosition).lerp(follow, blend);
      camera.quaternion.copy(ride.cameraQuaternion).slerp(aim.quaternion, blend);
    };
    applyRider(0); audio.sfx('success'); audio.sfx('whoosh');
    S.tut.craneRide = 1; save();
    town.renderOptimizer?.invalidateBounds();
    return true;
  }

  function panel(opts = {}) {
    if (!allowed() || ui.modals) return false;
    const backOpts = opts && typeof opts === 'object' ? { ...opts } : {};
    if (!backOpts.onBack && ui._pendingModalBack) {
      backOpts.onBack = ui._pendingModalBack.onBack || ui._pendingModalBack.fn;
      backOpts.backLabel = ui._pendingModalBack.backLabel || ui._pendingModalBack.label;
      ui._pendingModalBack = null;
    }
    const source = S;
    let modal, route = ROUTES.find(item => item.id === backOpts.routeId) || ROUTES[0];
    let trip = rideLength(backOpts.length);
    const current = () => !modal.veil._closed && source === S && allowed();
    const note = h('p', { class: 'crane-ride-note bento-row-card', role: 'status', 'data-crane-plan': '' });
    function options(kind, label, list, select) {
      return h('div', { class: 'crane-ride-' + kind + 's', role: 'group', 'aria-label': label }, ...list.map(item =>
        h('button', { type: 'button', class: 'btn alt sm bento-tile', [kind === 'route' ? 'data-crane-route' : 'data-crane-length']: item.id,
          onclick: () => {
            if (!current()) return;
            audio.sfx('tab');
            select(item);
            paint();
          },
        }, kind === 'route' ? item.name : item.name + ' · ' + item.seconds + ' 秒')));
    }
    const routes = options('route', '选择路线', ROUTES, value => { route = value; });
    const lengths = options('length', '选择时长', RIDE_LENGTHS, value => { trip = value; });
    const board = h('button', { type: 'button', class: 'btn', 'data-crane-board': '', onclick: () => {
      if (!current()) return;
      audio.init();
      modal.close(true);
      if (!start(route.id, trip.id)) ui.toast('暂时无法起飞，请回到纸鹤旁再试');
    } }, '免费起飞');
    const trail = h('button', { type: 'button', class: 'btn alt', 'data-crane-trail': '', onclick: () => {
      if (!current()) return;
      audio.sfx('click');
      modal.close(true);
      const state = { ...backOpts, routeId: route.id, length: trip.id, focusSelector: '[data-crane-trail]' };
      ui.withBack(() => panel(state), '大纸鹤环镇旅行', () => openTrailPanel(''));
    } }, '探索手账');
    function paint() {
      for (const btn of routes.children) btn.setAttribute('aria-pressed', String(btn.dataset.craneRoute === route.id));
      for (const btn of lengths.children) btn.setAttribute('aria-pressed', String(btn.dataset.craneLength === trip.id));
      const stops = rideStopsFor(route.stops, trip.id);
      note.textContent = route.name + ' · ' + trip.seconds + ' 秒 · 停 ' + stops.length + ' 处　' + stops.map(stop => stop.name).join(' → ');
      board.setAttribute('aria-label', '免费起飞，' + route.name + '，' + trip.name);
    }
    paint();
    const introEl = h('div', {
      class: 'crane-ride-intro',
      onkeydown: (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const row = e.target?.closest?.('[role="group"], .row');
        if (!row) return;
        const buttons = [...row.querySelectorAll('button:not(:disabled)')];
        const idx = buttons.indexOf(e.target?.closest?.('button'));
        if (idx < 0 || buttons.length < 2) return;
        e.preventDefault();
        buttons[(idx + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus({ preventScroll: true });
        audio.sfx('tab');
      },
    }, h('h2', {}, '大纸鹤环镇旅行'),
      h('p', { class: 'crane-intro-hint' }, '选好路线和时长再起飞，途中可暂停。'),
      routes, lengths, note, h('div', { class: 'row' }, trail, board));
    modal = ui.modal(introEl, { ribbon: S.tut.craneRide ? '小镇旅行' : '第一次乘坐', cls: 'live-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel });
    if (backOpts.focusSelector) {
      introEl.querySelector(backOpts.focusSelector)?.focus({ preventScroll: true });
    }
    return modal;
  }

  const tick = (time, dt) => step(dt, time);
  const wrappedPlayer = function (dt) { if (ride) { noInput(); applyRider(dt); return; } return basePlayer.call(this, dt); };
  const wrappedZone = function (...args) { if (ride) end('exit'); return baseZone.apply(this, args); };
  const wrappedMode = function (mode) { if (ride && mode !== 'craneRide') end('exit'); return baseMode.call(this, mode); };
  const wrappedExit = function (...args) { end('exit'); return baseExit.apply(this, args); };
  const wrappedModal = function (on) { return baseModal.call(this, ride ? true : on); };
  const wrappedInter = function () { return ride ? [] : baseInter.call(this); };
  town.updatePlayer = wrappedPlayer; town.setZone = wrappedZone; town.setMode = wrappedMode;
  town.onExit = wrappedExit; town.setModal = wrappedModal; town.allInter = wrappedInter;
  town.ticks.push(tick);
  const it = { id: 'craneRide', x: departure.x, z: departure.z + 1.8, r: 2, prio: 0.4, label: '乘坐大纸鹤', sub: '三条路线 · 短程或长程 · 免费乘坐', act: panel };
  town.inter.push(it);
  const off = bus.on('reset', () => end('exit'));
  // —— 第 40 组：环境线索点 + 探索手账（与纸鹤同面板；不新增强制打卡，记录只写一次）——
  const trailLog = () => {
    if (!S.travelLog || typeof S.travelLog !== 'object') S.travelLog = { v: 1, seen: [], skills: [], platforms: [] };
    const log = S.travelLog;
    if (!Array.isArray(log.seen)) log.seen = [];
    if (!Array.isArray(log.skills)) log.skills = [];
    if (!Array.isArray(log.platforms)) log.platforms = [];
    return log;
  };
  const currentSeason = () => seasonForMonth(new Date().getMonth() + 1);

  function markSeen(id) {
    const log = trailLog();
    if (!log.seen.includes(id)) { log.seen.push(id); save(); return true; }
    return false;
  }

  let trailModal = null, renderTrail = null;

  function openTrailPanel(focusId = '', opts = {}) {
    if (trailModal && !trailModal.veil?._closed && renderTrail) {
      renderTrail(focusId);
      return trailModal;
    }
    if (ui.modals) return false;
    const backOpts = opts && typeof opts === 'object' ? { ...opts } : {};
    if (!backOpts.onBack && ui._pendingModalBack) {
      backOpts.onBack = ui._pendingModalBack.onBack || ui._pendingModalBack.fn;
      backOpts.backLabel = ui._pendingModalBack.backLabel || ui._pendingModalBack.label;
      ui._pendingModalBack = null;
    }
    let currentFocusId = focusId;
    const body = h('div', { class: 'trail-panel', 'data-trail-panel': '' });
    renderTrail = (nextFocusId = currentFocusId) => {
      const prevScroll = body.scrollTop || 0;
      const ae = globalThis.document?.activeElement;
      const prevAct = ae && body.contains?.(ae)
        ? (ae.dataset?.trailMark ? `[data-trail-mark="${ae.dataset.trailMark}"]`
          : ae.dataset?.trailSkill ? `[data-trail-skill="${ae.dataset.trailSkill}"]` : '') : '';
      currentFocusId = nextFocusId;
      const log = trailLog();
      const spot = currentFocusId ? clueSpot(currentFocusId) : null;
      const progress = firstChainProgress(log.seen);
      const next = spot ? nextClue(spot.id, log.seen) : (progress.next ? clueSpot(progress.next.id) : null);
      const season = currentSeason();
      const mark = spot ? h('button', { type: 'button', class: 'btn alt sm', 'data-trail-mark': spot.id, onclick: () => {
        audio.init(); audio.sfx('click');
        const first = markSeen(spot.id);
        renderTrail(currentFocusId);
        ui.toast(first ? '记进探索手账了；同一处不会重复记录' : '这一处已经记过了', { kind: first ? 'ach' : undefined, life: 2400 });
      } }, '记进手账') : null;
      const learn = h('div', {
        class: 'trail-skills',
        onkeydown: (e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
          const idx = btns.indexOf(e.target?.closest?.('button'));
          if (idx < 0 || btns.length < 2) return;
          e.preventDefault();
          btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true }); audio.sfx('tab');
        },
      }, ...TRAIL_SKILLS.map(skill => h('button', {
        type: 'button', class: 'btn alt sm bento-tile', 'data-trail-skill': skill.id, 'aria-pressed': String(log.skills.includes(skill.id)),
        onclick: () => { audio.init(); audio.sfx('click'); const log2 = trailLog(); if (!log2.skills.includes(skill.id)) { log2.skills.push(skill.id); save(); } renderTrail(currentFocusId); ui.toast(`学会了${skill.name}：${skill.hint}`, { kind: 'quest', life: 3200 }); },
      }, `学会${skill.name}${log.skills.includes(skill.id) ? ' ✓' : ''}`)));
      const aerial = AERIAL_CLUES.find(item => item.id === S.live?.craneRide?.clue);
      const skyNote = h('p', { class: 'trail-clue bento-row-card', 'data-trail-sky': aerial ? 'seen' : 'unseen' },
        aerial ? '空中线索 · ' + aerial.name + '　' + aerial.line : '空中线索 · 乘坐大纸鹤的长程航线，留意树梢。');
      const chain = h('ol', { class: 'trail-chain bento-row-card' }, ...DISCOVERY_CHAIN.map(step => h('li', { class: log.seen.includes(step.id) ? 'done' : '' }, `${step.title} · ${hintRegion(step.id)}${log.seen.includes(step.id) ? ' ✓' : ''}`)));
      const echoes = h('ul', { class: 'trail-echoes bento-row-card' }, ...log.seen.map(id => echoFor(id)).filter(Boolean).map(echo => h('li', {}, echo.line)));
      const platforms = h('ul', { class: 'trail-platforms bento-row-card' }, ...PLATFORM_ROUTE.map(point => h('li', {}, `${point.label}：${point.reward}${log.platforms.includes(point.id) ? ' ✓' : ''}`)));
      body.replaceChildren(...[
        h('h2', {}, spot ? `观察：${spot.name}` : '探索手账'),
        spot && h('p', { class: 'trail-clue bento-row-card' }, spot.clue),
        spot && h('p', { class: 'trail-season' }, seasonalVariant(spot.id, season) || ''),
        h('p', { class: 'trail-next' }, next ? `下一步：${next.name} · ${hintRegion(next.id)}` : '这一串线索已经走完了。'),
        h('p', { class: 'bento-stat-bar' }, `手账进度：${progress.done}/${progress.total}${progress.complete ? ' · 已走完' : ''} · 当前季节：${({ spring: '春季', summer: '夏季', autumn: '秋季', winter: '冬季' })[season] || season}`),
        chain, skyNote,
        mark && h('div', { class: 'row' }, mark),
        h('h3', {}, '可学会的移动技巧'),
        learn,
        h('h3', {}, '轻平台路线'),
        platforms,
        echoes.childElementCount ? h('h3', {}, '回流到小镇') : null,
        echoes.childElementCount ? echoes : null,
        h('p', { class: 'trail-note' }, '线索只标大致区域，不直接给答案；已经记过的地方不会重复发奖励。'),
      ].filter(Boolean));
      if (prevScroll) body.scrollTop = prevScroll;
      if (prevAct) body.querySelector?.(prevAct)?.focus?.({ preventScroll: true });
    };
    renderTrail(focusId);
    trailModal = ui.modal(body, { ribbon: '探索手账', cls: 'live-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel, onClose: () => { trailModal = null; renderTrail = null; } });
    return trailModal;
  }

  const clueInter = CLUE_SPOTS.map((spot, index) => ({
    id: `trail_${spot.id}`, x: spot.x, z: spot.z, r: 2.2, prio: 0.62,
    label: `观察：${spot.name}`, sub: '靠近看看，线索会指下一处', act: () => openTrailPanel(spot.id),
  }));
  const bookInter = { id: 'trail_book', x: departure.x - 1.6, z: departure.z + 1.8, r: 2, prio: 0.42, label: '翻翻探索手账', sub: '线索链、区域提示与回流', act: () => openTrailPanel('') };

  const api = { start, panel, end, step, duration: CRANE_RIDE_SECONDS, departure: departure.clone(), get active() { return !!ride; }, get elapsed() { return ride?.elapsed || 0; },
    lengths: RIDE_LENGTHS, shortSeconds: CRANE_SHORT_SECONDS, aerialClues: AERIAL_CLUES, waveFolks: WAVE_FOLKS,
    evalCraneWindRing, collectCloudStardust, windRings: WIND_RINGS,
    get state() { return ride ? { routeId: ride.routeId, length: ride.length, elapsed: ride.elapsed, paused: ride.paused, seconds: ride.seconds, stop: ride.stop ? ride.stop.name : null, photoReady: ride.photoReady, clue: ride.clue ? ride.clue.id : null, wave: ride.wave || null, speedMult: ride.speedMult || 1, cloudStardust: ride.cloudStardust || 0, score: ride.score || 0 } : null; },
    openTrailPanel,
    dispose() {
      end('exit'); disposed = true; off(); town.ticks = town.ticks.filter(fn => fn !== tick); town.inter = town.inter.filter(entry => entry !== it && entry !== bookInter && !clueInter.includes(entry) && !String(entry.id || '').startsWith('trail_'));
      for (const [name, wrapped, base] of [['updatePlayer', wrappedPlayer, basePlayer], ['setZone', wrappedZone, baseZone], ['setMode', wrappedMode, baseMode], ['onExit', wrappedExit, baseExit], ['setModal', wrappedModal, baseModal], ['allInter', wrappedInter, baseInter]]) if (town[name] === wrapped) town[name] = base;
      if (town.craneRide === api) delete town.craneRide;
    } };
  town.inter.push(bookInter, ...clueInter);
  town.craneRide = api;
  return api;
}
