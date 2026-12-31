// 星梦海湾游乐园：四期扩建海上童话群岛场景、暖暖与大喵游园漫步、选项目 / 兑奖亭 / 岛域扩建、进舱玩法的计时与结算。
// 由 main.js 的 openPark() 切入，run() 在玩家回小镇时结束；存档只经 shared/seaside-park.js 的规则改写。
import { hudArt } from '../hud-art.js';
import { parkToolLabel } from './park-tool-label.js';
import { THREE, disposeSceneResources, cbox, sph, torus, group, mat, glow, mergeRigidParts } from '../../core/kit.js';
import { DisposableScope } from '../../core/kernel.js';
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { fx } from '../../core/fx.js';
import { S, bus, save, stat, getStat } from '../../core/state.js';
import { h, clamp } from '../../core/util.js';
import { ui } from '../../ui/ui.js';
import { avatarIcon } from '../../core/icons.js';
import { compactBadges } from '../../ui/status-badges.js';
import { Character, Momo, outfitToLook, randomNpcLook } from '../../models/character.js';
import { carousel, teacups, pirateShip, ferrisWheel, balloonStall, swanLagoon, swingTower, bumperArena, parkIsland, sightMesh } from '../../models/seaside-park.js';
import {
  PARK_RIDES, PARK_SIGHTS, parkZone, rideOf, parkStar,
  settleRide, normalizeParkState, companionOf, recordParkPhoto,
} from '../../shared/seaside-park.js';
import { RIDE_CONTROLLERS } from './park-rides.js';
import { parkAgenda, parkRideProgress, parkRideAccess } from '../../shared/park-opening.js';
import { TRACK_RIDES } from './park-track-rides.js';
import { TrackEditor, SceneryEditor } from './park-builder.js';
import { ParkLife } from './park-life.js';
import { visitorCard } from './park-control.js';
import { mountParkHUD, openRidesModal, openPrizesModal, openBuildModal, showResultModal, askParkLeave } from './park-view-panels.js';
import { PARK_LAYOUT, rideSpot, rideLayout, liveryOf, groundY, rideRating, pathOf, walkablePathTiles, sceneryOf } from '../../shared/park-scenery.js';
import { TRACK_KINDS, TRACK_RULES, sampleTrack, trackStats } from '../../shared/park-tracks.js';
import { trackMesh, trackStation, sceneryMesh, pathTileMesh } from '../../models/park-builds.js';

// 设施位置见 shared/park-scenery.js 的 PARK_LAYOUT；彩蛋小景散在两片建造海域之外的远海上。
const RIDE_MODELS = { carousel, teacup: teacups, pirate: pirateShip, ferris: ferrisWheel, balloon: balloonStall, swan: swanLagoon, swing: swingTower, bumper: bumperArena };
const SIGHT_SPOTS = { whale: [-58, -1, -64], otter: [44, -0.4, -58], lighthouse: [-24, -0.4, 50], dolphin: [96, -0.6, 4], sailboat: [8, -0.6, -82], bottle: [26, -0.8, 48], gull: [-96, 0.8, -10], turtle: [62, -0.8, 52] };
const FLOAT_CLS = { gold: 'coin big', coin: 'coin', miss: 'bad' };
const THEME_GLOW = { macaron: '#ffb3c6', mermaid: '#b48ae0', starry: '#ffe07a', pirate: '#ff9a3c' };
const WALK_KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const SHORE_FOAMS = [[31.5, 0, -2, 0.11], [33.8, 0, -2, 0.08], [11.6, 0, -39, 0.09], [13.2, 0, -39, 0.06], [10.8, -26, -26, 0.09], [12.4, -26, -26, 0.06], [10.8, 26, -26, 0.09], [12.4, 26, -26, 0.06]];
const SHIMMER_RIBBONS = [[0, 46, 16, 0.9, 0], [-18, 35, 11, 0.75, 0.35], [18, 35, 11, 0.75, -0.35], [-38, -8, 14, 0.85, 1.15], [38, -8, 14, 0.85, -1.15], [-14, -49, 10, 0.7, 0.3], [14, -49, 10, 0.7, -0.3], [0, -54, 15, 0.85, 0], [-42, -38, 12, 0.75, 0.5], [42, -38, 12, 0.75, -0.5]];
const SHIMMER_PALETTES = { day: [0xfff6d6, 0x98f2ff, 0xffe49e, 0.45], dusk: [0xffc773, 0xff94b8, 0xd89eff, 0.88], aurora: [0x5ef2d6, 0xb682ff, 0xffd86b, 1.25] };
const tmpFloat = new THREE.Vector3(), tmpCamPos = tmpFloat.clone(), tmpCamLook = tmpFloat.clone(), tmpInspEdge = tmpFloat.clone();

const usesTouch = () => Boolean(window.NikkiNative || ui.touchControls || window.matchMedia?.('(pointer: coarse)')?.matches);
// 设施动作键的图画；方向键本身就是箭头，不另配图
const RIDE_SHORT = { left: '向左', right: '向右', pose: '摆姿势', boost: '加速', fly: '高飞', dash: '冲撞' };
const RIDE_ART = { bell: 'bell', boost: 'horn', fly: 'wing', grab: 'ring', dash: 'dash', cheer: 'cheer', touch: 'wave', pose: 'camera', splash: 'splash', shoot: 'squirt' };

export class ParkView {
  constructor(game, opts = {}) {
    this.game = game; this.viaBridge = Boolean(opts?.viaBridge);
    this.restorePos = opts?.restorePos || null;
    this.parkStick = { x: 0, y: 0 }; this.joyPid = null;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#a9def5'); this.scene.fog = new THREE.Fog('#a9def5', 70, 210);
    this.hubFov = this.baseFov = 42; this.camera = new THREE.PerspectiveCamera(this.baseFov, 1, 0.3, 400);
    this.camPos = tmpFloat.clone(); this.camTarget = tmpFloat.clone();
    this.camReady = false; this.povYaw = 0; this.povReady = false;
    this.camMode = 'follow'; this.camYaw = 0; this.camPitch = 0.49; this.camDist = 24;
    this.hubWalkX = 0; this.hubWalkZ = 0;
    this.walkTarget = this.viaBridge && !this.restorePos ? { x: 0, z: 12.5 } : null;
    this.bridgeExitReady = !this.viaBridge || Boolean(this.restorePos); this.hubDrag = null;
    this.post = { tilt: 1.2, vig: 0.18, bloom: 0.3 };
    // setView 在构造完成后写入 view.scope。这里先绑定的全局输入、订阅和定时器与乐园实例一起释放。
    this.parkScope = new DisposableScope('ParkView');
    this.abort = new AbortController();
    this.cardTimer = null; this.photoTimer = null;
    this.parkScope.own(() => { clearTimeout(this.cardTimer); clearTimeout(this.photoTimer); this.abort.abort(); });
    this.dead = false; this.time = 0;
    this.ride = null; this.riders = []; this.walkHeld = new Set(); this.nearRide = null;
    this.buildScene(); this.mountHUD();
    this.parkScope.own(bus.on('coins', () => { if (!this.dead) { this.refreshHub(); this.life?.rebuildLinks(); } }));
  }

  buildScene() {
    const sc = this.scene;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xf2d9c4, 1.2);
    const sun = this.sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
    sun.position.set(-20, 40, 24); sun.castShadow = true; sun.shadow.bias = -0.0004;
    sun.shadow.mapSize.set(app.shadowSize, app.shadowSize);
    Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -46, near: 1, far: 130 });
    this.island = parkIsland(app.quality);
    sc.add(this.hemi, sun, this.island);
    // 环岛拍岸柔白浪花环与海面流光倒影带：独占材质、贴水薄层不写深度
    const decal = (color, o) => Object.assign(mat(color, o).clone(), { depthWrite: false });
    const foamMat = this.foamMat = decal('#ffffff', { opacity: 0.48, rough: 0.22, emissive: '#dff8ff', ei: 0.24 });
    this.shoreFoams = SHORE_FOAMS.map(([r, x, z, tube], i) => {
      const m = torus(r, tube, foamMat, x, -0.71 - (i % 2) * 0.015, z, { rx: Math.PI / 2, cast: false, receive: false });
      sc.add(m); return m;
    });
    this.shimmerMats = [
      decal('#fff6d6', { opacity: 0.66, rough: 0.12, emissive: '#ffe49e', ei: 0.45 }),
      decal('#98f2ff', { opacity: 0.64, rough: 0.12, emissive: '#64f5d2', ei: 0.45 }),
      decal('#ffe49e', { opacity: 0.62, rough: 0.12, emissive: '#c48aff', ei: 0.45 }),
    ];
    this.shimmerMode = '';
    this.shimmerRibbons = SHIMMER_RIBBONS.map(([x, z, w, d, ry], i) => {
      const sm = this.shimmerMats[i % 3], g = group(x, -0.76, z); g.rotation.y = ry;
      g.add(cbox(w, 0.022, d, sm, 0, 0, 0, { r: 0.01, cast: false, receive: false }), cbox(w * 0.68, 0.018, d * 0.62, sm, 0, 0.006, d * 1.35, { r: 0.008, cast: false, receive: false }), cbox(w * 0.52, 0.016, d * 0.5, sm, 0, -0.004, -d * 1.25, { r: 0.008, cast: false, receive: false }));
      sc.add(g); return { g, baseX: x, baseZ: z, baseRy: ry };
    });
    this.models = {};
    for (const [id, spot] of Object.entries(PARK_LAYOUT)) {
      const m = RIDE_MODELS[id](); m.position.set(...spot.at); m.rotation.y = spot.ry;
      mergeRigidParts(m, { bakeColors: true }); // 设施零件按刚体顶点烘焙合并：会动的部件（userData 登记）与霓虹灯泡保留，其余静态零件合成少数几块
      sc.add(m); this.models[id] = m;
    }
    this.sights = PARK_SIGHTS.map((s) => { const m = sightMesh(s.id); m.position.set(...SIGHT_SPOTS[s.id]); sc.add(m); return m; });
    this.samples = {}; this.trackMeshes = {};
    for (const kind of TRACK_KINDS) { sc.add(trackStation(kind, TRACK_RULES[kind].station)); this.previewTrack(kind, this.tracks[kind].nodes); }
    this.pathRoot = new THREE.Group(); this.sceneryRoot = new THREE.Group();
    this.glowRoot = new THREE.Group(); this.liveryRoot = new THREE.Group();
    sc.add(this.pathRoot, this.sceneryRoot, this.glowRoot, this.liveryRoot);
    this.rebuildScenery();
    const rp = this.restorePos, validRp = rp && Number.isFinite(rp.x) && Number.isFinite(rp.z) && groundY(rp.x, rp.z, parkZone(S.park)) > 0;
    const startX = validRp ? rp.x : 0, startZ = validRp ? rp.z : (this.viaBridge ? 21.6 : 12.5), startRy = validRp && Number.isFinite(rp.ry) ? rp.ry : Math.PI;
    this.hubPlayer = new Character(outfitToLook(S.outfit, { fabricThumb: S.dye?.dressPrints?.[S.outfit.dress]?.thumb }));
    this.hubPlayer.root.position.set(startX, 0.2, startZ); this.hubPlayer.root.rotation.y = startRy;
    this.hubMomo = new Momo();
    this.hubMomo.root.position.set(startX + 1.2, 0.2, startZ + 0.7); this.hubMomo.root.scale.setScalar(0.85); this.hubMomo.root.rotation.y = startRy;
    this.walkRing = torus(0.65, 0.06, glow('#7cf5d4', '#3be8b0', 0.85, 2.2), 0, 0.26, 0, { rx: Math.PI / 2, cast: false });
    this.selectRing = torus(1, 0.08, glow('#ffe07a', '#ff9a3c', 0.88, 2.4), 0, 0.32, 0, { rx: Math.PI / 2, cast: false });
    this.walkRing.visible = this.selectRing.visible = false;
    sc.add(this.hubPlayer.root, this.hubMomo.root, this.walkRing, this.selectRing);
    this.hubCompanion = null; this.companionId = null; this.syncCompanion();
    this.life = new ParkLife(this); sc.updateMatrixWorld(true);
  }
  rideName(id) { return rideOf(id)?.name || id; }
  get park() { return S.park; }
  get tracks() { return S.park.tracks; }

  // 同步邀请的小镇常住居民同行伙伴 3D 模型
  syncCompanion() {
    const cid = this.park?.ops?.companion || '';
    if (this.companionId === cid) return;
    if (this.hubCompanion) { this.hubCompanion.root.removeFromParent(); disposeSceneResources(this.hubCompanion.root); this.hubCompanion = null; }
    this.companionId = cid;
    const comp = companionOf(cid);
    if (!comp) return;
    this.hubCompanion = new Character(randomNpcLook(comp.look));
    const p = this.hubPlayer?.root?.position || { x: 0, y: 0.2, z: 12.5 };
    this.hubCompanion.root.position.set(p.x - 1.35, 0.2, p.z + 0.75);
    this.hubCompanion.root.rotation.y = Math.PI; this.hubCompanion.root.visible = !this.ride;
    this.scene.add(this.hubCompanion.root);
  }

  // 同步八座固定游乐设施的自定义位置、8向旋转与自定义霓虹涂装光环
  syncRideModels() {
    for (const id of Object.keys(PARK_LAYOUT)) {
      const spot = rideSpot(this.park, id), m = this.models[id];
      if (m) { m.position.set(...spot.at); m.rotation.y = spot.ry; }
    }
    disposeSceneResources(this.liveryRoot); this.liveryRoot.clear();
    const livMap = this.park?.ops?.liveries || {};
    for (const id of Object.keys(PARK_LAYOUT)) {
      const livId = livMap[id] || 'default';
      if (livId === 'default') continue;
      const liv = liveryOf(livId), spot = rideSpot(this.park, id), grp = new THREE.Group();
      grp.position.set(spot.at[0], spot.at[1], spot.at[2]);
      grp.add(torus(spot.r + 0.55, 0.09, glow(liv.color, liv.glow, 0.85, 2.6), 0, 0.14, 0, Math.PI / 2));
      grp.add(torus(spot.r * 0.72, 0.06, glow(liv.accent, liv.glow, 0.8, 2.2), 0, 3.2, 0, Math.PI / 2));
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        grp.add(sph(0.18, glow(k % 2 ? liv.color : liv.accent, liv.glow, 0.9, 2.8), Math.cos(a) * (spot.r + 0.55), 0.9 + (k % 2) * 0.65, Math.sin(a) * (spot.r + 0.55)));
      }
      this.liveryRoot.add(grp);
    }
  }

  // 轨道网格跟着采样点重建；编辑器拖桩时也走这里。
  previewTrack(kind, nodes, samples = sampleTrack(nodes)) {
    const old = this.trackMeshes[kind];
    if (old) { old.removeFromParent(); disposeSceneResources(old); }
    const mesh = trackMesh(kind, nodes, samples);
    this.scene.add(mesh);
    this.trackMeshes[kind] = mesh; this.samples[kind] = samples;
    this.life?.rebuildLinks();
  }
  // 景物与自铺游园步道按存档重建；凑齐整套主题的设施周围飘起共鸣光点。
  rebuildScenery(dirtyAt = null) {
    this.syncRideModels();
    disposeSceneResources(this.pathRoot); this.pathRoot.clear();
    const layoutMap = rideLayout(this.park);
    for (const [px, pz, styleId, dir = 0, kind = 'normal'] of walkablePathTiles(this.park)) {
      const st = styleId === 'base' ? { color: '#f6dec8', trim: '#fff8ee' } : pathOf(styleId);
      if (!st) continue;
      const tile = pathTileMesh(styleId, st.color, st.trim, { dir, kind, showArrow: Boolean(this.editor) });
      tile.position.set(px, groundY(px, pz, this.park?.zone || 1), pz);
      this.pathRoot.add(tile);
    }
    disposeSceneResources(this.sceneryRoot); this.sceneryRoot.clear();
    disposeSceneResources(this.glowRoot); this.glowRoot.clear();
    this.sceneryMeshes = this.park.scenery.map(([id, x, z, rot, cfg]) => {
      const y = groundY(x, z), m = sceneryMesh(id, y < 0, cfg || null);
      m.position.set(x, y, z); m.rotation.y = rot;
      this.sceneryRoot.add(m);
      return m;
    });
    if (dirtyAt && Number.isFinite(dirtyAt[0]) && Number.isFinite(dirtyAt[1])) {
      this.life?.markHeatDirty?.(dirtyAt[0], dirtyAt[1]);
    } else if (this.park.scenery.length) {
      const last = this.park.scenery[this.park.scenery.length - 1];
      this.life?.markHeatDirty?.(last[1], last[2]);
    }
    for (const [id, spot] of Object.entries(layoutMap)) {
      const p = this.rating(id).prestige;
      if (!p.full) continue;
      const ring = new THREE.Group();
      ring.position.set(spot.at[0], 0, spot.at[2]);
      for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; ring.add(sph(0.18, glow(THEME_GLOW[p.theme], THEME_GLOW[p.theme], 0.8, 2.4), Math.cos(a) * (spot.r + 1.5), 2 + (k % 3) * 0.8, Math.sin(a) * (spot.r + 1.5))); }
      ring.userData.theme = p.theme;
      this.glowRoot.add(ring);
    }
    this.life?.rebuildLinks();
  }
  // 设施三维评级：自建轨道用当前采样点与轨道数据，其余用固定设施的基础值。
  rating(id, samples = {}, stats = null) {
    const all = { ...this.samples, ...samples };
    if (!stats && TRACK_KINDS.includes(id)) stats = trackStats(id, this.tracks[id].nodes, all[id === 'coaster' ? 'flume' : 'coaster']);
    return rideRating(this.park, id, all, stats);
  }

  // 玩家与大喵的座位：挂到设施部件上，跟着一起转。
  rider(parent, pos, pose = 'sit', scale = 1) {
    const ch = new Character(outfitToLook(S.outfit, { fabricThumb: S.dye?.dressPrints?.[S.outfit.dress]?.thumb }));
    ch.root.position.set(...pos); ch.root.scale.setScalar(scale); ch.setPose(pose);
    parent.add(ch.root); this.riders.push(ch);
    return ch;
  }
  momoRider(parent, pos) {
    const momo = new Momo();
    momo.root.position.set(...pos); momo.root.scale.setScalar(0.8); momo.setPose('sit');
    parent.add(momo.root); this.riders.push(momo);
    return momo;
  }
  setFov(fov) { this.baseFov = fov; app.fitCamera(this); }
  aimCamera(pos, look, dt = 0, rate = 7) {
    if (dt <= 0 || !this.camReady) { this.camPos.copy(pos); this.camTarget.copy(look); this.camReady = true; }
    else { const k = Math.min(1, 1 - Math.exp(-dt * rate)); this.camPos.lerp(pos, k); this.camTarget.lerp(look, k); }
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camTarget); this.camera.updateMatrixWorld();
  }

  // —— 界面 ——
  mountHUD() {
    mountParkHUD(this);
  }
  rideAccess(def) {
    return parkRideAccess(S.park, def, this.tracks[def.id], this.life.show);
  }
  openNearRide() {
    this.tryRide(this.nearRide);
  }
  tryRide(def, beforeStart) {
    if (!def || this.ride || this.editor || this.dead) return;
    const access = this.rideAccess(def);
    if (access.id === 'locked' || access.id === 'show') {
      ui.toast(access.reason, { dedupeKey: 'park-lock' });
      audio.sfx('error');
      return;
    }
    beforeStart?.();
    if (access.id === 'test') this.openEditor(def.id);
    else this.startRide(def.id);
  }

  refreshHub() {
    const park = normalizeParkState(S.park), star = parkStar(park);
    this.starEl.textContent = '★' + star;
    this.ticketEl.textContent = String(park.tickets);
    if (this.avaEl) this.avaEl.src = avatarIcon(S.outfit, { fabricThumb: S.dye?.dressPrints?.[S.outfit?.dress]?.thumb });
    this.statusBadgeEl?.replaceChildren(...compactBadges());
    if (this.rankSubEl) this.rankSubEl.textContent = `★${star} 星梦海湾`;
    const next = parkAgenda(park, this.samples);
    this.goalTitle.textContent = '园长手记 · ' + next.label + ' ›';
    this.goalEl.dataset.section = next.tab;
    this.syncHubMetrics();
    ui.syncInGameChatBadge?.();
    this.syncCompanion();
  }

  syncHubMetrics() {
    this.syncControlClock?.();
    const count = this.life.crowd.visitors.length;
    const line = `${S.coins} 噗灵 · 在园 ${count} 人`;
    if (this.goalStats.textContent !== line) this.goalStats.textContent = line;
    this.nextMetricAt = this.time + 0.6;
  }
  setGauge(node) { this.gaugeEl.replaceChildren(...(node ? [node] : [])); }
  flashPhoto(title, sub, ride = this.ride?.id || 'hub') {
    clearTimeout(this.photoTimer);
    const result = recordParkPhoto(S, { title, sub, ride });
    save(); this.refreshHub();
    this.photoEl.replaceChildren(
      h('div', { class: 'park-photo-frame bento-row-card' },
        h('span', { class: 'park-photo-badge bento-tile' }, '📸 乐园抓拍（已收入纪念册）'), h('b', {}, title), h('small', {}, sub)));
    this.photoEl.classList.remove('hide');
    this.photoTimer = setTimeout(() => this.photoEl.classList.add('hide'), 2400);
    return result;
  }

  openRides() {
    openRidesModal(this);
  }

  // 大秀横幅：title 为 null 时只换小节名；都为空就收起。
  showBanner(title, section) {
    const [t, sec, calm, stop] = this.showEl.children;
    if (title !== null) t.textContent = title;
    sec.textContent = section ? '· ' + section : '';
    const on = Boolean(title || section || title === null);
    if (on) {
      if (title !== null) {
        this.inspectFacility(null);
        this._endParkJoy?.();
        this.walkHeld.clear();
        this.walkTarget = this.hubDrag = null;
        this.walkRing.visible = false;
      }
      calm.textContent = this.life.calmShow ? '柔光 · 开' : '柔光 · 关';
      calm.setAttribute('aria-pressed', String(this.life.calmShow));
      stop.textContent = this.life.show?.preview ? '结束预演' : '停止本场';
    }
    this.showEl.classList.toggle('hide', !on);
  }
  syncInspectCamera(dt = 0) {
    const f = this.inspectFocus, el = this.cardEl;
    if (!f || !el || el.classList.contains('hide')) return false;
    const d = clamp(f.r * 2.45 + 10.5, 13.5, 28), pitch = 0.54, yaw = f.yaw;
    const aspect = (app.width || innerWidth || 866) / Math.max(1, app.height || innerHeight || 412);
    const shiftRight = d * Math.tan(((this.camera.fov || 42) * Math.PI) / 360) * aspect * 0.46;
    const lx = f.wx + Math.cos(yaw) * shiftRight, ly = f.wy + Math.min(2.0, Math.max(0.7, f.r * 0.3)), lz = f.wz - Math.sin(yaw) * shiftRight;
    const hDist = Math.cos(pitch) * d;
    tmpCamPos.set(lx + Math.sin(yaw) * hDist, ly + Math.sin(pitch) * d, lz + Math.cos(yaw) * hDist);
    tmpCamLook.set(lx, ly, lz);
    this.aimCamera(tmpCamPos, tmpCamLook, dt, 10.5);
    const vw = innerWidth || 866, vh = innerHeight || 412, edge = Math.max(1.2, f.r * 0.72);
    const cp = app.project(tmpFloat.set(f.wx, ly, f.wz), this.camera);
    const ep = app.project(tmpInspEdge.set(f.wx + Math.cos(yaw) * edge, ly, f.wz - Math.sin(yaw) * edge), this.camera);
    const cw = el.offsetWidth || Math.min(256, vw * 0.36), ch = el.offsetHeight || 168, topSafe = vh <= 440 ? 48 : 58;
    const maxL = Math.max(10, vw - cw - 10), minL = Math.min(maxL, Math.round(Math.max(vw * 0.52, ep.x + 14)));
    el.style.left = `${Math.max(minL, Math.min(maxL, Math.round(ep.x + 14)))}px`;
    el.style.top = `${Math.max(topSafe, Math.min(Math.max(topSafe, vh - ch - 10), Math.round(cp.y - ch * 0.5)))}px`;
    return true;
  }
  inspectFacility(target) {
    clearTimeout(this.cardTimer);
    if (!target) {
      this.cardEl.classList.add('hide'); this.cardEl.classList.remove('is-side-focus');
      this.cardEl.style.left = this.cardEl.style.top = '';
      if (this.selectRing) this.selectRing.visible = false;
      if (this._preInspectCam) {
        this.camPos.copy(this._preInspectCam.pos); this.camTarget.copy(this._preInspectCam.look);
        this.camera.position.copy(this.camPos); this.camera.lookAt(this.camTarget); this.camera.updateMatrixWorld();
        this._preInspectCam = null;
      }
      this.inspectFocus = null;
      return;
    }
    let wx = target.x, wz = target.z, wy = 0.2, r = target.r || 2.2;
    if (!Number.isFinite(wx) || !Number.isFinite(wz)) {
      if (target.kind === 'ride') {
        const sp = PARK_LAYOUT[target.id] ? rideSpot(this.park, target.id) : null, st = !sp ? TRACK_RULES[target.id]?.station : null;
        wx = sp ? sp.at[0] : (st?.[0] || 0); wy = sp ? sp.at[1] : (st?.[2] || 0.2); wz = sp ? sp.at[2] : (st?.[1] || 0); r = (sp?.r || 4.5) + 0.65;
      } else if (target.kind === 'scenery' && this.park.scenery?.[target.index]) {
        const [sid, sx, sz] = this.park.scenery[target.index], sdef = sceneryOf(sid);
        wx = sx; wz = sz; wy = groundY(sx, sz); r = (sdef?.r || 1.2) + 0.5;
      }
    } else wy = groundY(wx, wz);
    const render = () => {
      const moreOpen = Boolean(this.cardEl.querySelector('[data-insp-more]')?.open);
      const card = visitorCard.facility({ ...target, onClose: () => this.inspectFacility(null) }, this, render);
      if (!card) { this.inspectFacility(null); return; }
      if (moreOpen) card.querySelector('[data-insp-more]')?.setAttribute('open', '');
      this.cardEl.replaceChildren(card); this.cardEl.classList.remove('hide'); this.cardEl.classList.add('is-side-focus');
      this.refreshHub();
    };
    render();
    if (this.cardEl.classList.contains('hide')) return;
    if (!this._preInspectCam && this.camReady) this._preInspectCam = { pos: this.camPos.clone(), look: this.camTarget.clone() };
    this.inspectFocus = { wx, wy: Math.max(0.2, wy), wz, r, yaw: Math.atan2((this.camPos.x || 0) - wx, (this.camPos.z || 20) - wz) };
    if (this.selectRing && Number.isFinite(wx)) {
      this.selectRing.visible = true; this.selectRing.position.set(wx, 0.32, wz); this.selectRing.scale.setScalar(r);
    }
    this.syncInspectCamera(0.016);
    audio.sfx('tap');
  }
  pickVisitor(x, y) {
    const v = this.life.pick(x, y);
    clearTimeout(this.cardTimer);
    if (v) {
      if (this.inspectFocus) this.inspectFacility(null);
      if (this.selectRing) this.selectRing.visible = false;
      this.cardEl.replaceChildren(visitorCard(v, this)); this.cardEl.classList.remove('hide'); audio.sfx('tap');
      this.cardTimer = setTimeout(() => this.cardEl.classList.add('hide'), 6000);
      return;
    }
    if (this.sceneryMeshes?.length) {
      this.sceneryRoot.updateMatrixWorld(true);
      let node = app.ray(x, y).intersectObjects(this.sceneryMeshes, true)[0]?.object;
      while (node && !this.sceneryMeshes.includes(node)) node = node.parent;
      const hitIdx = node ? this.sceneryMeshes.indexOf(node) : -1;
      if (hitIdx >= 0 && this.park.scenery[hitIdx]) {
        const [sid, sx, sz] = this.park.scenery[hitIdx], sdef = sceneryOf(sid);
        if (sdef?.shop) { this.inspectFacility({ kind: 'scenery', index: hitIdx, x: sx, z: sz, r: (sdef.r || 1.2) + 0.5 }); return; }
      }
    }
    const rideEntries = Object.entries(this.models);
    for (const [, m] of rideEntries) m.updateMatrixWorld(true);
    const rideHit = app.ray(x, y).intersectObjects(rideEntries.map(([, m]) => m), true)[0]?.object;
    if (rideHit) {
      let cur = rideHit, foundId = null;
      while (cur && !foundId) { for (const [id, m] of rideEntries) if (m === cur) { foundId = id; break; } cur = cur.parent; }
      if (foundId) { const sp = rideSpot(this.park, foundId); this.inspectFacility({ kind: 'ride', id: foundId, x: sp.at[0], z: sp.at[2], r: sp.r + 0.65 }); return; }
    }
    if (this.inspectFocus) { this.inspectFacility(null); return; }
    this.inspectFacility(null);
    const ray = app.ray(x, y).ray;
    if (ray.direction.y < -1e-4) {
      const dist = (0.2 - ray.origin.y) / ray.direction.y, gx = ray.origin.x + ray.direction.x * dist, gz = ray.origin.z + ray.direction.z * dist;
      if (groundY(gx, gz, parkZone(this.park)) > 0) { this.walkTarget = { x: gx, z: gz }; this.walkMoved = true; }
    }
  }
  formatFollowStatus(v) {
    const act = { walk: '漫步游览', queue: '排队候场', ride: '乘骑游乐', buy: '购买饮品', eat: '品尝美食', toilet: '使用洗手间', rest: '长椅小憩', watch: '观看大秀', balloon: '挑纪念品', atm: 'ATM取款' }[v.state] || '游园中';
    const sat = Math.round((1 - (v.hunger ?? 0.2)) * 100), hyd = Math.round((1 - (v.thirst ?? 0.2)) * 100);
    return `· ${act} · 心情 ${Math.round(v.mood)}% · 饱腹 ${sat}% · 解渴 ${hyd}% · 余额 ${v.wallet ?? 0} 噗灵`;
  }
  followVisitor(id) {
    const v = this.life.crowd.visitors.find((x) => x.id === id);
    if (!v) { this.cardEl?.classList.add('hide'); ui.toast('👋 该游客刚刚离园啦'); return; }
    this.followVisitorId = id; this.povReady = false;
    clearTimeout(this.cardTimer);
    this.cardEl.classList.add('hide');
    const [t, sec] = this.camEl.children;
    t.textContent = `🎥 第一视角跟拍：${v.name}`;
    sec.textContent = this.formatFollowStatus(v);
    this.camEl.classList.remove('hide');
    this.setFov(52); audio.sfx('tap');
  }
  stopFollowVisitor() {
    this.followVisitorId = null; this.povReady = false;
    this.camEl?.classList.add('hide');
    this.setFov(this.hubFov);
  }

  openPrizes() {
    openPrizesModal(this);
  }

  // —— 外场建造与海湾岛域扩建 ——
  openBuild() {
    openBuildModal(this);
  }
  openEditor(id) {
    if (this.ride || this.editor || this.life.show) return;
    this.stopFollowVisitor(); this.inspectFacility(null);
    this._endParkJoy?.(); this.walkHeld.clear(); this.walkTarget = null;
    if (this.walkRing) this.walkRing.visible = false;
    this.hubBar.classList.add('hide');
    this.editor = id === 'scenery' ? new SceneryEditor(this) : new TrackEditor(this, id);
    for (const t of this.pathRoot.children) if (t.userData.arrow) t.userData.arrow.visible = true;
  }
  closeEditor(id) {
    this.editor = null;
    if (this.dead) return;
    if (TRACK_KINDS.includes(id)) this.previewTrack(id, this.tracks[id].nodes);
    this.rebuildScenery();
    this.hubBar.classList.remove('hide');
    this.refreshHub();
  }

  disposeRiders() {
    for (const ch of this.riders) { ch.root.removeFromParent(); disposeSceneResources(ch.root); }
    this.riders = [];
  }
  clearRideFloats() {
    ui.floats?.replaceChildren();
    document.querySelectorAll('.float, .float-text, .ui-float').forEach((el) => el.remove());
    this.photoEl.classList.add('hide');
  }

  // —— 进舱 ——
  startRide(id) {
    const def = rideOf(id);
    if (!def || this.ride || this.editor || this.dead) return;
    const access = this.rideAccess(def);
    if (access.id !== 'ready') { ui.toast(access.reason, { dedupeKey: 'park-lock' }); return; }
    this.stopFollowVisitor(); this.inspectFacility(null);
    this._endParkJoy?.(); this.walkHeld.clear(); this.walkTarget = null;
    if (this.walkRing) this.walkRing.visible = false;
    this.riders = []; this.setGauge(null);
    this.clearRideFloats();
    this.hubPlayer.root.visible = this.hubMomo.root.visible = false;
    if (this.hubCompanion) this.hubCompanion.root.visible = false;
    this.camReady = false;
    const ctl = (def.custom ? TRACK_RIDES : RIDE_CONTROLLERS)[id](this);
    this.ride = {
      id, def, ctl, left: def.custom ? Infinity : def.secs, holds: new Set(), done: false,
      mult: this.rating(id).mult, startRevenue: S.park.shopRevenue || 0,
      startTickets: S.park.fin?.rideIncome || 0, inputs: new AbortController(),
    };
    this.rideBar.dataset.attraction = id;
    this.hubBar.classList.add('hide'); this.rideBar.classList.remove('hide');
    this.leftPad.replaceChildren(); this.rightPad.replaceChildren(); this.topPad.replaceChildren();
    const touchUi = usesTouch();
    for (const a of ctl.actions) {
      const keyName = a.keys[0].replace('Key', '').replace('Space', '空格').replace('Arrow', '');
      const label = RIDE_SHORT[a.id] || a.label;
      const btn = a.side === 'top' ? h('button', { class: 'btn alt sm', 'data-act': a.id }, touchUi ? label : label + ' ' + keyName)
        : h('button', {
          type: 'button', class: 'park-act' + (a.main ? ' main' : ''), 'data-act': a.id,
          'aria-label': a.hold ? label + '，长按' : label, title: a.label.includes(label) ? a.label : label,
        }, parkToolLabel(RIDE_ART[a.id] ? hudArt(RIDE_ART[a.id]) : a.label, label),
        !touchUi && h('kbd', { 'aria-hidden': 'true' }, keyName));
      const down = (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); this.press(a, true); };
      const up = () => this.press(a, false);
      btn.addEventListener('pointerdown', down, { signal: this.ride.inputs.signal });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, up, { signal: this.ride.inputs.signal });
      (a.side === 'left' ? this.leftPad : a.side === 'top' ? this.topPad : this.rightPad).append(btn);
    }
    this.hint(def.how + (ctl.pointerHint || touchUi ? '' : `（${def.keys}）`), 4);
    audio.sfx('go'); this.syncRideHUD();
  }
  press(action, down) {
    const r = this.ride;
    if (!r || r.done) return;
    if (down) r.holds.add(action.id); else if (!r.holds.delete(action.id)) return;
    r.ctl.press(action.id, down);
  }
  releaseHolds() {
    if (!this.ride) return;
    for (const id of [...this.ride.holds]) this.press({ id }, false);
  }
  key(e, down) {
    if (this.editor) { if (this.editor.key(e, down)) e.preventDefault(); return; }
    if (ui.modals) return;
    const r = this.ride;
    if (!r) {
      if (down && e.code === 'Escape' && this.inspectFocus) { e.preventDefault(); this.inspectFacility(null); return; }
      if (down && !e.repeat && e.code === 'Escape') { e.preventDefault(); askParkLeave(this); return; } // 与店铺、染坊一致：Esc 弹离开确认
      if (this.life.show) return;
      if (e.code in WALK_KEYS) { if (down) this.walkHeld.add(e.code); else this.walkHeld.delete(e.code); return; }
      if (down && !e.repeat && !e.defaultPrevented && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyB') {
        const focusEl = (e.target && typeof e.target.closest === 'function' ? e.target : null) || (typeof document !== 'undefined' ? document.activeElement : null);
        if (!focusEl?.isContentEditable && !focusEl?.closest?.('input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"]), .ig-chat-drawer, [data-ig-chat-drawer]')) {
          e.preventDefault();
          ui.backpackPanel?.(null, { allowInPark: true });
        }
        return;
      }
      if (down && e.code === 'KeyV') {
        e.preventDefault();
        this.camMode = this.camMode === 'follow' ? 'overview' : 'follow';
        ui.toast(this.camMode === 'follow' ? '🎥 已切换为小镇式自由跟拍视角' : '🗺️ 已切换为群岛全景环视视角', { dedupeKey: 'park-cam' });
        return;
      }
      if (e.code === 'Enter' && e.target?.closest?.('button, input, select, textarea, [role="button"]')) return;
      if (down && (e.code === 'KeyE' || e.code === 'Enter') && this.nearRide) { e.preventDefault(); this.openNearRide(); }
      return;
    }
    const action = r.ctl.actions.find((a) => a.keys.includes(e.code));
    if (action) { e.preventDefault(); if (!(down && e.repeat)) this.press(action, down); return; }
    if (down && e.code === 'Escape') this.finishRide(true);
  }
  hint(text, hold = 0) {
    const now = this.time;
    if (!text && now < (this.hintHold || 0)) return;
    if (hold) this.hintHold = now + hold;
    else if (now < (this.hintHold || 0)) return;
    if (this.hintEl.textContent !== text) this.hintEl.textContent = text;
    this.hintEl.classList.toggle('hide', !text);
  }
  float(text, obj, kind = 'coin', offset = [0, 1.6, 0]) {
    const p = app.project(obj.localToWorld(tmpFloat.set(offset[0], offset[1], offset[2])), this.camera);
    if (p.behind) return;
    // 高位目标投影常落在分数栏附近，给整段飘字动画保留抬升空间。
    const top = Math.max(this.statusEl.getBoundingClientRect().bottom, this.hintEl.getBoundingClientRect().bottom);
    const side = Math.min(innerWidth * 0.45, 20 + text.length * 10);
    const sx = clamp(p.x, side, innerWidth - side);
    const sy = clamp(p.y, top + 52, innerHeight - 88);
    ui.float({ sx, sy, text, cls: 'park-ride-float ' + (FLOAT_CLS[kind] || 'coin') });
  }
  finishEarly() { if (this.ride) this.ride.left = Math.min(this.ride.left, 0.01); }
  syncRideHUD() {
    const r = this.ride;
    const score = Math.floor(r.ctl.score);
    if (score !== r.shownScore) {
      const progress = parkRideProgress(r.id, score, r.ctl.potential);
      this.scoreEl.textContent = String(score);
      this.gradeEl.textContent = progress.gap ? `${progress.grade} · ${progress.next} 差 ${progress.gap}` : 'S 满级';
      r.shownScore = score;
    }
    const time = Number.isFinite(r.left) ? String(Math.max(0, Math.ceil(r.left))) : '—';
    const status = r.ctl.status();
    if (time !== this.timeEl.textContent) this.timeEl.textContent = time;
    if (status !== this.statusEl.textContent) this.statusEl.textContent = status;
  }

  finishRide(quit = false) {
    const r = this.ride;
    if (!r || r.done) return;
    r.done = true;
    this.releaseHolds(); r.inputs.abort(); r.ctl.end();
    this.camReady = false; this.setGauge(null);
    this.clearRideFloats();
    this.disposeRiders();
    this.ride = null;
    this.hubPlayer.root.visible = this.hubMomo.root.visible = true;
    if (this.hubCompanion) this.hubCompanion.root.visible = true;
    this.rideBar.classList.add('hide'); this.hubBar.classList.remove('hide');
    this.hintHold = 0;
    if (quit && r.ctl.score <= 0) { this.refreshHub(); return; }
    const result = settleRide(S, r.id, r.ctl.score, { potential: r.ctl.potential || 0, mult: r.mult });
    stat('park_rides'); save();
    const progress = parkRideProgress(r.id, result.score, r.ctl.potential);
    const turnover = Math.max(0, (S.park.shopRevenue || 0) - r.startRevenue);
    const receipts = Math.max(0, (S.park.fin?.rideIncome || 0) - r.startTickets);
    this.refreshHub(); this.showResult(r.def, { ...result, progress, turnover, receipts });
  }

  showResult(def, res) {
    showResultModal(this, def, res);
  }

  // —— 暖暖与大喵及受邀小镇居民在四岛群岛及跨海栈桥自由漫步 ——
  stepHubWalk(dt) {
    const p = this.hubPlayer.root.position, m = this.hubMomo.root.position;
    let dx = 0, dz = 0;
    for (const code of this.walkHeld) { const v = WALK_KEYS[code]; if (v) { dx += v[0]; dz += v[1]; } }
    const stick = this.game?.town?.stick;
    const sx = (this.parkStick?.x || 0) + (stick?.x || 0), sy = (this.parkStick?.y || 0) + (stick?.y || 0);
    if (sx || sy) { dx += sx; dz -= sy; }
    if (dx !== 0 || dz !== 0) {
      if (this.inspectFocus) this.inspectFacility(null);
      this.walkTarget = null;
      if (this.walkRing) this.walkRing.visible = false;
      const c = Math.cos(this.camYaw), s = Math.sin(this.camYaw);
      const wx = dx * c + dz * s, wz = -dx * s + dz * c;
      dx = wx; dz = wz; this.walkMoved = true;
    } else if (this.walkTarget) {
      const tx = this.walkTarget.x - p.x, tz = this.walkTarget.z - p.z, td = Math.hypot(tx, tz);
      if (td < 0.28) {
        this.walkTarget = null;
        if (this.walkRing) this.walkRing.visible = false;
      } else {
        dx = tx / td; dz = tz / td;
        if (this.walkRing) {
          this.walkRing.visible = true;
          this.walkRing.position.set(this.walkTarget.x, 0.26, this.walkTarget.z);
          this.walkRing.scale.setScalar(0.92 + Math.sin(this.time * 5) * 0.1);
        }
      }
    }
    const moving = dx !== 0 || dz !== 0;
    if (moving) {
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const step = 7.2 * dt, nx = p.x + dx * step, nz = p.z + dz * step, zLv = parkZone(this.park);
      if (groundY(nx, nz, zLv) > 0) { p.x = nx; p.z = nz; }
      else if (groundY(nx, p.z, zLv) > 0) { p.x = nx; }
      else if (groundY(p.x, nz, zLv) > 0) { p.z = nz; }
      else if (this.walkTarget) { this.walkTarget = null; if (this.walkRing) this.walkRing.visible = false; }
      this.hubPlayer.root.rotation.y = Math.atan2(dx, dz);
    }
    if (!this.bridgeExitReady && p.z < 18.5) this.bridgeExitReady = true;
    if (this.bridgeExitReady && this.walkMoved && Math.abs(p.x) < 2.3 && p.z > 22.8) { this.walkTarget = null; this.leave(); return; }
    this.hubPlayer.targetMove = moving ? 1 : 0; this.hubPlayer.update(dt);
    const mdx = p.x + 1.1 - m.x, mdz = p.z + 0.8 - m.z, md = Math.hypot(mdx, mdz);
    if (md > 1.6) { m.x += (mdx / md) * 5.8 * dt; m.z += (mdz / md) * 5.8 * dt; this.hubMomo.root.rotation.y = Math.atan2(mdx, mdz); this.hubMomo.targetMove = 1; }
    else this.hubMomo.targetMove = 0;
    this.hubMomo.update(dt);
    if (this.hubCompanion) {
      const cp = this.hubCompanion.root.position, cdx = p.x - 1.35 - cp.x, cdz = p.z + 0.75 - cp.z, cd = Math.hypot(cdx, cdz);
      if (cd > 1.7) { cp.x += (cdx / cd) * 6.2 * dt; cp.z += (cdz / cd) * 6.2 * dt; this.hubCompanion.root.rotation.y = Math.atan2(cdx, cdz); this.hubCompanion.targetMove = 1; }
      else this.hubCompanion.targetMove = 0;
      this.hubCompanion.update(dt);
    }
    let best = null, bestD = 7.2;
    for (const def of PARK_RIDES) {
      const st = !PARK_LAYOUT[def.id] ? TRACK_RULES[def.id]?.station : null;
      const spot = PARK_LAYOUT[def.id] ? rideSpot(this.park, def.id).at : (st ? [st[0], st[2], st[1]] : null);
      if (!spot) continue;
      const d = Math.hypot(p.x - spot[0], p.z - spot[2]);
      if (d < bestD) { bestD = d; best = def; }
    }
    this.nearRide = best;
    const touchUi = usesTouch();
    let label = '';
    if (best) {
      const access = this.rideAccess(best);
      if (access.id === 'ready') label = touchUi ? `点击上座游玩：${best.name}` : `按 E 上座 / 点设施调收费：${best.name}`;
      else if (access.id === 'test') label = `${best.name} · 先去试车`;
      else label = `${best.name} · ${access.reason}`;
    } else if (Math.abs(p.x) < 3.2 && p.z > 19.2) {
      label = touchUi ? '点击返回花愿小镇' : '走上彩虹栈桥返回小镇';
    } else if (!getStat('park_rides')) {
      label = touchUi ? '带我去设施旁边，再点坐上去玩 ›' : '带我去设施旁边，按 E 坐上去玩 ›';
    }
    if (label !== this.nearEl.textContent) {
      this.nearEl.textContent = label;
      this.nearEl.classList.toggle('hide', !label);
    }
  }

  // —— 生命周期 ——
  run() {
    if (!this._runPromise) this._runPromise = new Promise((resolve) => { this.resolve = resolve; });
    return this._runPromise;
  }
  leave() { if (!this.ride) this.resolve?.('exit'); }
  onEnter() { audio.startMusic('park'); }
  onExit() {
    if (this.dead) return;
    this.dead = true;
    if (this.ride) {
      this.ride.done = true; this.releaseHolds(); this.ride.inputs.abort(); this.ride.ctl.end();
      this.disposeRiders();
      this.ride = null;
    }
    if (this.editor) this.editor.close(false);
    this.parkScope.dispose();
    this.life.dispose();
    this.hudEl.remove();
    fx.clearScene(this.scene); disposeSceneResources(this.scene); this.scene.clear();
    app.renderer?.renderLists?.dispose?.();
    this.resolve?.('exit');
  }
  isActive() { return !!this.ride || !!this.editor; }

  stepFollowCamera(dt, t) {
    if (!this.followVisitorId) return false;
    const fv = this.life.crowd.visitors.find((x) => x.id === this.followVisitorId);
    const av = this.life.models.get(this.followVisitorId);
    if (!fv || !av) {
      this.stopFollowVisitor();
      ui.toast('👋 跟拍的游客已心满意足离园啦');
      return false;
    }
    const [tEl, secEl] = this.camEl.children;
    tEl.textContent = `🎥 第一视角跟拍：${fv.name}`;
    secEl.textContent = this.formatFollowStatus(fv);
    const ch = av.ch, rm = fv.state === 'ride' && !ch.root.visible ? this.models[fv.target] : null;
    const ry = rm ? rm.rotation.y : ch.root.rotation.y, vp = rm ? rm.position : ch.root.position;
    if (!this.povReady) { this.povYaw = ry; this.camReady = false; this.povReady = true; }
    else { const diff = Math.atan2(Math.sin(ry - this.povYaw), Math.cos(ry - this.povYaw)); this.povYaw += diff * Math.min(1, 1 - Math.exp(-dt * 6.5)); }
    const hx = Math.sin(this.povYaw), hz = Math.cos(this.povYaw), bob = ch.targetMove ? Math.sin(t * 4.2) * 0.02 : 0;
    tmpCamPos.set(vp.x - hx * (rm ? 8.5 : 3.5), vp.y + (rm ? 4.2 : 2.32 + bob), vp.z - hz * (rm ? 8.5 : 3.5));
    tmpCamLook.set(vp.x + (rm ? 0 : hx * 6.5), vp.y + (rm ? 2.2 : 1.38 + bob * 0.5), vp.z + (rm ? 0 : hz * 6.5));
    this.aimCamera(tmpCamPos, tmpCamLook, dt, 9.5);
    return true;
  }

  update(dt) {
    if (this.dead) return;
    this.time += dt;
    this.island.userData.tickWater?.(this.time);
    this.life.update(dt);
    const wt = this.time, wId = S.park?.ops?.weather || 'sunny', nightAmt = this.life.night || 0;
    const sMode = (wId === 'aurora' || this.life.show || nightAmt > 0.45) ? 'aurora' : (wId === 'sunset' || nightAmt > 0.12) ? 'dusk' : 'day';
    if (this.shimmerMode !== sMode) {
      this.shimmerMode = sMode;
      const pal = SHIMMER_PALETTES[sMode];
      for (let i = 0; i < 3; i++) { this.shimmerMats[i].color.setHex(pal[i]); this.shimmerMats[i].emissive.setHex(pal[i]); }
    }
    const baseEi = SHIMMER_PALETTES[sMode][3];
    this.foamMat.emissiveIntensity = 0.22 + nightAmt * 0.35 + Math.sin(wt * 2.1) * 0.08;
    for (let i = 0; i < this.shoreFoams.length; i++) {
      const f = this.shoreFoams[i], wave = Math.sin(wt * 1.95 + i * 1.15), sc = 1 + wave * (i % 2 ? 0.028 : 0.018);
      f.scale.set(sc, sc, 1); f.position.y = -0.715 + wave * 0.014;
    }
    for (let i = 0; i < 3; i++) this.shimmerMats[i].emissiveIntensity = baseEi + Math.sin(wt * 2.4 + i * 2.1) * (baseEi * 0.32);
    for (let i = 0; i < this.shimmerRibbons.length; i++) {
      const sr = this.shimmerRibbons[i], ph = wt * 1.65 + i * 0.9;
      sr.g.position.x = sr.baseX + Math.sin(ph) * 0.45;
      sr.g.position.y = -0.76 + Math.cos(ph * 1.2) * 0.016;
      sr.g.rotation.y = sr.baseRy + Math.sin(ph * 0.7) * 0.04;
      sr.g.scale.set(1 + Math.sin(ph) * 0.08, 1, 1 + Math.cos(ph) * 0.12);
    }
    for (const ch of this.riders) ch.update(dt);
    const r = this.ride;
    if (r) {
      if (this.hintHold && this.time >= this.hintHold) { this.hintHold = 0; this.hint(''); }
      r.ctl.update(dt); r.left -= dt;
      this.syncRideHUD();
      if (r.left <= 0) this.finishRide();
      return;
    }
    const t = this.time;
    this.life.stepIdleRides(dt, t, this.models, Boolean(this.ride));
    if (this.editor) { this.editor.update(dt); return; }
    if (t >= this.nextMetricAt) this.syncHubMetrics();
    if (this.life.show) { this.aimCamera(tmpCamPos.set(0, 9, 34), tmpCamLook.set(0, 14, -16), this.life.calmShow ? 0 : dt, 5); return; }
    this.stepHubWalk(dt);
    if (this.stepFollowCamera(dt, t)) return;
    if (this.inspectFocus && this.syncInspectCamera(dt)) return;
    if (this.camMode === 'overview') {
      const a = t * 0.05 + 0.4;
      const targetX = this.walkMoved ? this.hubPlayer.root.position.x * 0.35 : 0;
      const targetZ = this.walkMoved ? (this.hubPlayer.root.position.z - 12.5) * 0.35 : 0;
      const kWalk = Math.min(1, 1 - Math.exp(-dt * 6));
      this.hubWalkX += (targetX - this.hubWalkX) * kWalk;
      this.hubWalkZ += (targetZ - this.hubWalkZ) * kWalk;
      tmpCamPos.set(Math.sin(a) * 44 + this.hubWalkX, 24, Math.cos(a) * 44 + 2 + this.hubWalkZ);
      tmpCamLook.set(this.hubWalkX, 1.5, -5 + this.hubWalkZ);
      this.aimCamera(tmpCamPos, tmpCamLook, dt, 5.5);
      return;
    }
    const p = this.hubPlayer.root.position;
    const hDist = Math.cos(this.camPitch) * this.camDist, vDist = Math.sin(this.camPitch) * this.camDist;
    const sx = Math.sin(this.camYaw), cz = Math.cos(this.camYaw);
    tmpCamPos.set(p.x + sx * hDist, p.y + vDist, p.z + cz * hDist);
    tmpCamLook.set(p.x - sx * 6.5, p.y + 1.35, p.z - cz * 6.5);
    this.aimCamera(tmpCamPos, tmpCamLook, dt, 7.5);
  }
}
