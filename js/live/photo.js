// 相机商人莱拉 + 拍照系统。
// 相机：解锁拍照（暖暖举着相机自拍，也能翻过来拍别人）；自拍杆：能把镜头拉远拉近；相机支架：把相机立在地上，人走进画面里拍。
// 同人原创的小镇日常：造型对照游戏内画面，台词和道具为原创。
import { THREE } from '../core/kit.js';
import { S, bus, save, spend, stat, addCoins } from '../core/state.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { h } from '../core/util.js';
import { LAILA_LOOK } from '../models/character.js';
import { VISITORS, visitors, stand, near } from './visitors.js';
import { PHOTO_POSES, photoPose } from './photo-poses.js';
import { festivalAt } from './effects.js';
import { compositionHint, photoTone } from '../shared/photo-framing.js';
import { capturePhoto, frameCamera, previewPrint } from './photo-print.js';
import { showPhotoAlbum, showPhotoResult } from './photo-album.js';
import { installGalleryPrivacy, inSharedRoom } from './photo-local-gallery.js';
import { clearPhotoTimer, nextPhotoDelay, syncPhotoMode } from './photo-delay.js';
import { makeViewfinderGestures, makePhotoTools, mountPhotoPanels, photoControlKeys } from './photo-viewfinder.js';
import { PHOTO_TASKS, PHOTO_EXPRESSIONS, GROUP_FORMATIONS, POSE_GROUPS, POSE_GROUP_TEXT, formationOffsets, poseGroupStep, todayNaturalMoment, rareMomentAt, reviewShot, photoStamp, albumLine, photoAlbum, rememberPhoto, photoTaskReward } from '../shared/photo-festival.js';
import {
  cameraModel, tripodModel, stall, gearIco, poseIco,
  openLailaPanel, sessionGallery, recordGalleryShot, makeThumbUrl, mergedGalleryEntries, savePhotoFile,
} from './photo-laila-panel.js';

export const GEAR = [
  { id: 'camera', name: '小镇相机', price: 1200, desc: '解锁拍照：暖暖举着相机自拍，也能翻过来拍风景和别人。' },
  { id: 'stick', name: '自拍杆', price: 800, need: 'camera', desc: '拍照时可以把镜头拉远拉近，把身后的风景也拍进去。' },
  { id: 'tripod', name: '相机支架', price: 1500, need: 'camera', desc: '固定相机后可走进画面，按快门后等 3、5 或 10 秒自动拍摄。' },
];

export function ownsPhotoPose(id) {
  const pose = photoPose(id);
  return !!pose && (!pose.price || (S.live.photo.poses || []).includes(id));
}
const canShop = game => app.view === game.town && !game.busy && !game.town.decor.active && !game.town.photoOn && near(game, VISITORS.laila);
let buyingPose = false;
export function buyPhotoPose(game, id) {
  const pose = photoPose(id), fail = error => ({ ok: false, error });
  if (!pose?.price) return fail('这个姿势无需购买');
  if (!canShop(game)) return fail('走到莱拉的摊子前再购买姿势吧');
  if (!S.live.photo.camera) return fail('先拥有小镇相机，再学习拍照姿势');
  if (ownsPhotoPose(id)) return fail('已经学会这个姿势，不用重复购买');
  if (buyingPose) return fail('正在学习，请稍等一下');
  buyingPose = true;
  try {
    if (!spend(pose.price)) return fail('噗灵不足，先攒一点再来吧');
    S.live.photo.poses = [...(S.live.photo.poses || []), id];
    save(); bus.emit('photoPosesChanged'); audio.sfx('buy');
    return { ok: true, pose };
  } finally { buyingPose = false; }
}

// ————— 莱拉的摊子 —————
export function lailaPanel(game, opts = {}) {
  return openLailaPanel(game, opts, {
    gear: GEAR,
    canShop,
    ownsPhotoPose,
    buyPhotoPose,
    enterPhoto: (g) => photo.enter(g),
  });
}

// ————— 拍照模式 —————
// 三种机位：自拍（相机在暖暖面前回头看她）、拍别人（从她眼前往外看）、支架（相机立在原地不动）。
// 任何机位下都可以走动；整张画面保持清晰（拍照期间关掉小镇平时的移轴模糊），出片时再提高分辨率重画一帧。
const SELFIE_DISTANCE = 3.1;
const P = {
  on: false, mode: 'selfie', yaw: 0, playerYaw: 0, lookAtCam: false, hideNpcs: false,
  savedLookYaw: null, savedMomoYaw: null, pitch: .1, dist: SELFIE_DISTANCE, fov: 50, fixed: null, timer: 0, delay: 3,
  pose: 'stand', group: null, expression: 'calm', formation: 'line', momoPinned: false, momoHome: null,
  grid: false, framing: 0, filterIdx: 0, exposure: 1, beauty: true, stamp: false, postcard: false,
};
const playback = { time: 0, groupTime: 0, active: false, handheld: true };
const hiddenNpcRoots = new Map();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let el = null, game0 = null, tripodObj = null, saved = null, last = null;
// 居民头顶的委托由居民自己刷新，不属于场景里的门标。按进镜头前的显示状态一起还原。
function hidePhotoMarkers() {
  for (const [marker] of saved.markers) marker.visible = false;
}

function restoreNpcVisibility() {
  for (const [root, prev] of hiddenNpcRoots) root.visible = prev;
  hiddenNpcRoots.clear();
}
function syncNpcVisibility(town) {
  if (!P.on || !P.hideNpcs || !town?.scene) { restoreNpcVisibility(); return; }
  const exempt = new Set([town.player?.root, town.momo?.root, game0?.visit?.avatar?.root]);
  if (S.live?.companion?.events?.photo?.status === 'active' && visitors.nonoy?.ch?.root) exempt.add(visitors.nonoy.ch.root);
  for (const [root, prev] of [...hiddenNpcRoots]) {
    if (exempt.has(root) || !root.parent) { root.visible = prev; hiddenNpcRoots.delete(root); }
  }
  for (const root of town.scene.children) {
    if (exempt.has(root) || !root.children?.some?.(c => c.name === 'character-contact-blob')) continue;
    if (!hiddenNpcRoots.has(root)) {
      if (!root.visible) continue;
      hiddenNpcRoots.set(root, true);
    }
    root.visible = false;
  }
}
const isMoving = town => !!(town.stick.x || town.stick.y || town.moveTo || town.keys.has('KeyW') || town.keys.has('KeyA') || town.keys.has('KeyS') || town.keys.has('KeyD') || town.keys.has('ArrowUp') || town.keys.has('ArrowDown') || town.keys.has('ArrowLeft') || town.keys.has('ArrowRight'));
// 动作组：在几个姿势间按固定节拍轮换，比多几个静态名字更像一段小动作。
const activePose = () => (P.group ? poseGroupStep(P.group, playback.groupTime, ownsPhotoPose) : P.pose);
const photoFace = { calm: 'smile', wide: 'surprise', soft: 'joy' };

// 仅在开始自拍时避开门墙和家具，不接管之后的拖动、行走或脚架。
function aimSelfie(town, yaw) {
  P.yaw = yaw;
  const indoor = town.zone === 'house';
  if (!indoor && town.zone !== 'home') return;
  const p = town.pos, ray = new THREE.Raycaster(), target = new THREE.Vector3();
  // 有隔断时，外墙并入隔断网格；Raycaster 不会自动跳过被隐藏的原墙。
  const nearby = indoor ? [...town.roomRoot.children.filter(o => o.visible), town.partitions.root] : [town.houseHolder];
  for (const { obj } of town.decor.entries) {
    if (obj.visible && obj.position.distanceToSquared(p) < 81) nearby.push(obj);
  }
  for (const obj of nearby) obj.updateWorldMatrix(true, true);
  const clear = (angle, dist) => {
    const x = Math.sin(angle), z = Math.cos(angle), radius = dist * Math.cos(P.pitch);
    target.set(p.x + x * radius, p.y + 1.2 + dist * Math.sin(P.pitch), p.z + z * radius);
    // 从人物向外测，哪怕镜头正落在单面墙里面也能命中外侧。
    for (const side of [0, -.38, .38, -.62, .62]) {
      ray.ray.origin.set(p.x + side * z, p.y + (side ? 1.4 : .94), p.z - side * x);
      ray.ray.direction.subVectors(target, ray.ray.origin);
      ray.far = ray.ray.direction.length() + .12;
      ray.ray.direction.normalize();
      if (ray.intersectObjects(nearby, true).some(h => h.object.visible && h.object.material?.opacity > .45)) return false;
    }
    return true;
  };
  const angles = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, 6].map(step => yaw + step * Math.PI / 6);
  // 狭窄过道有时只能沿家具格线取景，人物的当前朝向未必与格线平行。
  if (indoor) angles.push(0, Math.PI / 2, -Math.PI / 2, Math.PI);
  for (const dist of [P.dist, 2.35]) {
    for (const angle of angles) {
      if (!clear(angle, dist)) continue;
      P.yaw = angle;
      if (angle !== yaw) P.playerYaw = angle;
      P.dist = dist;
      return;
    }
  }
}

const subject = new THREE.Vector3();
function placement(town, character) {
  if (!character?.root?.visible) return '';
  const anchor = character.head || character.root;
  anchor.getWorldPosition(subject);
  if (anchor === character.root) subject.y += .42;
  subject.project(town.camera);
  if (subject.z < -1 || subject.z > 1) return '画外';
  return compositionHint({ x: (subject.x + 1) / 2, y: (1 - subject.y) / 2 });
}

function composition(town) {
  if (P.mode !== 'selfie' && !P.fixed) return null;
  town.camera.updateMatrixWorld();
  return { main: placement(town, town.player), momo: placement(town, town.momo) };
}

function refreshPrint() {
  if (!el?._print) return;
  const stamp = photoStamp(shotMeta(game0.town));
  el._info.textContent = P.stamp ? stamp : '';
  previewPrint(el._print, P, stamp);
}
// 一次拍摄的元数据：任务、点评、信息卡、稀有瞬间都读这里，不重复推导。
function shotMeta(town) {
  const festival = festivalAt?.();
  const rare = festival && rareMomentAt(S.gday, festival.id);
  const natural = todayNaturalMoment(S.gday, town.zone);
  return {
    mode: P.mode, zone: town.zone, pose: activePose(), poseName: photoPose(activePose())?.name || activePose(), group: P.group || null,
    expression: P.expression, formation: P.formation, grid: !!P.grid, exposure: P.exposure,
    day: (S.gday || 0) + 1, festival: festival ? festival.id : null, rare: rare || null, natural: natural || null,
    shot: (S.live.photo.shots || 0) + 1,
  };
}
function syncPose(town) {
  const posing = P.mode === 'selfie' || !!P.fixed, moving = isMoving(town);
  playback.active = posing && !moving && !town.modal;
  playback.handheld = P.mode === 'selfie' && !P.fixed;
  if (playback.active) town.player.expression?.(photoFace[P.expression], .25);
  town.player.setPose(posing && !moving ? (photoPose(activePose())?.motion || 'idle') : 'idle');
  return moving;
}

// 委托 savePhotoFile 保存照片（优先走原生相册 nat && nat.savePhoto，移动端回退提示已发起保存或长按照片保存）
export function savePhoto(url, name) {
  return savePhotoFile(url, name);
}

export const photo = {
  get on() { return P.on; },
  get currentPose() { return P.pose; },
  get timer() { return P.timer; },
  get poseTime() { return playback.time; },
  enter(game) {
    const town = game.town, ui = game.ui;
    if (P.on || !S.live.photo.camera || game.busy || app.view !== town || town.decor.active) return;
    game0 = game;
    Object.assign(P, {
      on: true, mode: 'selfie', fixed: null, dist: SELFIE_DISTANCE, pitch: .1, fov: 50, timer: 0, delay: 3,
      pose: 'stand', grid: false, framing: 0, filterIdx: 0, postcard: false, lookAtCam: false,
      hideNpcs: false, savedLookYaw: null, savedMomoYaw: null,
    });
    playback.time = playback.groupTime = 0; playback.active = true; playback.handheld = true;
    const holdStill = town.player.holdStill;
    // 取景时暖暖不做闲站小动作、头顶不冒符号，照片里保持干净
    if (town.player) { town.player.holdStill = true; town.player.clearEmote?.(); }
    town.player.photoPlayback = playback;
    P.playerYaw = town.player.root.rotation.y;
    aimSelfie(town, P.playerYaw);
    saved = {
      facing: P.yaw !== town.player.root.rotation.y && { pos: town.pos.clone(), yaw: town.player.root.rotation.y, target: town.faceTarget, rig: town.rig.yaw },
      fov: town.camera.fov, near: town.camera.near, cine: town.cine, zone: town.zone, bodyYaw: town.player.body.rotation.y,
      prevFocus: document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null,
      projection: town.camera.view ? { ...town.camera.view } : null,
      expr: town.player.exprOverride, exprT: town.player.exprT, holdStill,
      markers: [...(town.markers || []), ...(town.npcs || []).map(n => n.mk)].filter(Boolean).map(m => [m, m.visible]),
      playerShown: town.player.root.visible, momoShown: town.momo.root.visible,
      finish: app.finish.uniforms.amount.value, filter: app.canvas?.style?.filter || '',
    };
    town.photoOn = true;
    hidePhotoMarkers();
    app.finish.uniforms.amount.value = 0;
    ui.hud.classList.add('photo');
    ui.applyControls?.();
    town.moveTo = null; town.keys.clear();
    syncPose(town);
    town.cine = (time, dt, cam) => this.rig(town, cam, dt);
    this.buildUI(game);
    el?.querySelector?.('.pshutter')?.focus?.({ preventScroll: true });
    ui.tutorial('photo', false, { valid: () => this.on });
    audio.sfx('equip');
  },
  exit() {
    if (!P.on) return;
    const town = game0.town;
    const prevFocus = saved?.prevFocus;
    Object.assign(town.player, { holdStill: saved.holdStill, exprOverride: saved.expr, exprT: saved.exprT });
    P.on = false; P.timer = 0; P.pose = 'stand'; P.grid = false; P.filterIdx = 0; P.group = null; P.postcard = false; P.lookAtCam = false; P.hideNpcs = false; P.savedLookYaw = null; P.savedMomoYaw = null; playback.active = false; playback.time = 0;
    restoreNpcVisibility();
    this.releaseMomo();
    if (app.canvas?.style) app.canvas.style.filter = saved.filter;
    app.finish.uniforms.amount.value = saved.finish;
    town.photoOn = false;
    town.cine = saved.cine || null;
    town.camera.view = saved.projection;
    town.camera.near = saved.near; town.camera.fov = saved.fov; town.camera.updateProjectionMatrix();
    app.fitCamera(town);
    town.frozen = !!town.modal; town.camSnap = true;
    town.player.root.visible = saved.playerShown; town.momo.root.visible = saved.momoShown;
    town.player.setPose('idle'); // 收起相机，姿势回到平常的样子
    town.momo?.setPose?.('idle', 0);
    delete town.player.photoPlayback;
    town.player.body.rotation.y = saved.bodyYaw; town.player.photoTurning = false;
    if (saved.facing && saved.facing.pos.equals(town.pos)) {
      town.player.root.rotation.y = saved.facing.yaw;
      town.faceTarget = saved.facing.target;
      town.rig.yaw = saved.facing.rig;
    }
    town.stick.x = 0; town.stick.y = 0;
    for (const [marker, visible] of saved.markers) marker.visible = visible;
    if (tripodObj) { town.scene.remove(tripodObj); tripodObj = null; }
    game0.ui.hud.classList.remove('photo');
    el?._ro?.disconnect();
    el && el.remove(); el = null;
    if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true });
    audio.sfx('tab');
  },
  // 每帧摆镜头
  rig(town, cam, dt = 1 / 60) {
    if (!P.on) return;
    const p = town.pos, pl = town.player;
    hidePhotoMarkers();
    if (P.hideNpcs) syncNpcVisibility(town);
    town.frozen = !!town.modal; // 拍照时也能走动
    if (P.group && playback.active) playback.groupTime += dt * 1000;
    const moving = syncPose(town);
    if (moving) P.playerYaw = town.faceTarget ?? pl.root.rotation.y;
    if (P.fixed) {
      cam.position.copy(P.fixed.pos); cam.quaternion.copy(P.fixed.quat);
      pl.root.visible = true; town.momo.root.visible = true;
      town.rig.yaw = P.fixed.yaw;
    } else {
      const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
      if (P.mode === 'selfie') {
        pl.root.visible = true; town.momo.root.visible = true;
        town.rig.yaw = P.yaw; // 轮盘 / 方向键按镜头方向走
        const hy = p.y + 1.12;
        const dist = P.dist;
        cam.position.set(p.x + sy * cp * dist, Math.max(p.y + 0.25, hy + 0.08 + sp * dist), p.z + cy * cp * dist);
        cam.lookAt(p.x, hy - Math.min(0.4, (P.dist - 2.0) * 0.12), p.z);
        if (!moving && !P.lookAtCam) {
          const faceYaw = P.playerYaw ?? P.yaw;
          town.faceTarget = faceYaw;
          pl.root.rotation.y = faceYaw;
        }
      } else {
        pl.root.visible = false; town.momo.root.visible = false; // 从暖暖眼前往外看：自己和脚边的大喵都不入镜
        town.rig.yaw = P.yaw + Math.PI;
        if (!moving) { town.faceTarget = P.yaw; pl.root.rotation.y = P.yaw; }
        cam.position.set(p.x + sy * 0.3, p.y + 1.2, p.z + cy * 0.3);
        cam.lookAt(cam.position.x + sy * cp * 10, cam.position.y - sp * 10, cam.position.z + cy * cp * 10);
      }
    }
    if (!moving && P.lookAtCam && (P.mode === 'selfie' || P.fixed)) {
      const pYaw = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
      town.faceTarget = pYaw;
      pl.root.rotation.y = pYaw;
      if (town.momo?.root) {
        const mPos = town.momo.root.position;
        town.momo.root.rotation.y = Math.atan2(cam.position.x - mPos.x, cam.position.z - mPos.z);
      }
    }
    frameCamera(cam, P);
    app.finish.uniforms.amount.value = 0;
    if (P.momoPinned && town.momo.root.visible) this.placeMomo();
    if (el && (el._watch -= dt) <= 0) {
      el._watch = .16;
      this.refreshFocus();
    }
    if (P.timer > 0 && !town.modal) {
      P.timer -= dt;
      const n = Math.ceil(P.timer);
      if (el && el._count.textContent !== String(n)) { el._count.textContent = n > 0 ? n : ''; if (n > 0) audio.sfx('tick'); }
      if (P.timer <= 0) this.shoot();
    }
  },
  refreshFocus() {
    if (!el || !game0) return;
    const current = composition(game0.town);
    let hint = P.grid ? '九宫格仅供取景' : '拖动换角度';
    if (current?.main) hint = '暖暖' + current.main;
    if (P.momoPinned && current?.momo) {
      const place = current.momo;
      hint += ' · 大喵' + (place.endsWith('三分线') ? '入镜' : place);
    }
    if (el._focus.textContent !== hint) el._focus.textContent = hint;
    if (P.group && activePose() !== el._markedPose) {
      el._markedPose = activePose();
      if (P.stamp) refreshPrint();
      if (current) el._poseNote.textContent = '动作组 · ' + photoPose(activePose()).name;
    }
  },
  // 暖暖占据第一站位。大喵放在留白的一侧，间距用两个站位的相对值。
  pinMomo() {
    const town = game0?.town;
    if (!P.on || !town?.momo?.root) return false;
    if (!P.momoHome) P.momoHome = { x: town.momo.root.position.x, y: town.momo.root.position.y, z: town.momo.root.position.z, rot: town.momo.root.rotation.y };
    P.momoPinned = true;
    this.placeMomo();
    return true;
  },
  releaseMomo() {
    const root = game0?.town?.momo?.root;
    if (P.momoPinned && root && P.momoHome && game0.town.zone === saved.zone) {
      root.position.set(P.momoHome.x, P.momoHome.y, P.momoHome.z);
      root.rotation.y = P.momoHome.rot;
    }
    P.momoPinned = false;
    P.momoHome = null;
  },
  placeMomo() {
    const town = game0?.town;
    if (!P.momoPinned || !town?.momo?.root) return;
    const [first, second] = formationOffsets(P.formation, 2);
    const x = Math.min(1.1, second.x - first.x) * (P.framing === 2 ? -1 : 1);
    const z = Math.min(.36, second.z - first.z);
    const yaw = P.mode === 'selfie' ? P.yaw : P.yaw + Math.PI;
    const c = Math.cos(yaw), s = Math.sin(yaw), base = town.pos;
    const root = town.momo.root;
    root.position.set(base.x + c * x + s * z, town.player.root.position.y, base.z - s * x + c * z);
    root.rotation.y = Math.atan2(town.camera.position.x - root.position.x, town.camera.position.z - root.position.z);
  },
  // 拍法面板里的任务与照片册：只读派生，不写存档。
  renderExtra() {
    if (!el || !el._tasks) return;
    el._tasks.replaceChildren(...PHOTO_TASKS.map(task => {
      const key = 'photo_task_' + task.id.replace(/[^a-z0-9]+/gi, '_');
      const done = !!S.stats[key];
      return h('p', { class: 'photo-task' + (done ? ' done' : ''), 'data-photo-task': task.id },
        h('b', {}, task.name), h('span', {}, task.desc), h('em', {}, done ? '已完成 +' + task.reward : '+' + task.reward));
    }));
    const album = photoAlbum(S);
    el._album.replaceChildren(...(album.length
      ? album.slice(0, 8).map((entry, index) => h('p', { class: 'photo-album-row', 'data-photo-album': index }, albumLine(entry)))
      : [h('p', { class: 'photo-hint' }, '还没有照片。按下快门，第一张就会记在这里。')]));
  },
  setPose(id) {
    if (Number.isInteger(id)) id = PHOTO_POSES[id]?.id;
    const pose = photoPose(id);
    if (!P.on || !game0 || app.view !== game0.town || (!P.fixed && P.mode !== 'selfie') || !pose || !ownsPhotoPose(id)) return false;
    P.group = null;
    if (P.pose !== id) { P.pose = id; playback.time = 0; }
    syncPose(game0.town);
    this.refreshUI(); return true;
  },
  setFixed(on) {
    if (!P.on || !game0 || app.view !== game0.town || (on && !S.live.photo.tripod) || !!P.fixed === !!on) return false;
    const town = game0.town, ui = game0.ui;
    if (on) {
      const fwd = new THREE.Vector3(); town.camera.getWorldDirection(fwd);
      P.fixed = { pos: town.camera.position.clone(), quat: town.camera.quaternion.clone(), yaw: Math.atan2(-fwd.x, -fwd.z) };
      const surface = town.yardHeightAt?.(P.fixed.pos.x, P.fixed.pos.z) || 0;
      P.fixed.pos.y = Math.max(P.fixed.pos.y, surface + 1.2);
      tripodObj = tripodModel(false);
      tripodObj.userData.photoTripod = true;
      // 使用相机正下方的实际地面 / 楼板高度；固定后不随人物上下楼漂移。
      // 只延长竖向支撑，避免从高处俯拍时把脚架底座放大到整个平台。
      const bounds = new THREE.Box3().setFromObject(tripodObj);
      const scaleY = (P.fixed.pos.y - surface - 0.22) / (bounds.max.y - bounds.min.y);
      const widthScale = clamp(scaleY, 0.7, 1.8);
      tripodObj.scale.set(widthScale, scaleY, widthScale);
      tripodObj.position.set(P.fixed.pos.x, surface - bounds.min.y * scaleY, P.fixed.pos.z);
      tripodObj.rotation.y = P.fixed.yaw + Math.PI;
      town.scene.add(tripodObj);
      ui.toast('支架已固定，点「' + P.delay + ' 秒」可以换时间，按快门开始。');
    } else {
      P.fixed = null; clearPhotoTimer(P, el);
      if (tripodObj) { town.scene.remove(tripodObj); tripodObj = null; }
      P.yaw = town.player.root.rotation.y;
    }
    syncPose(town); this.refreshUI(); return true;
  },
  press() {
    if (!P.on || !game0 || app.view !== game0.town || game0.town.modal) return false;
    if (P.timer > 0) return;
    if (P.fixed) {
      P.timer = P.delay;
      syncPhotoMode(P, el);
      return;
    }
    this.shoot();
  },
  shoot() {
    if (!P.on || !game0 || app.view !== game0.town) return false;
    if (game0.town.modal) return false;
    const town = game0.town, ui = game0.ui;
    clearPhotoTimer(P, el);
    const meta = shotMeta(town);
    meta.composition = composition(town);
    const stampText = photoStamp(meta);
    let image;
    hidePhotoMarkers();
    if (tripodObj) tripodObj.visible = false;
    try {
      image = capturePhoto(app, town, P, stampText, makeThumbUrl);
    } catch { /* 设备丢失绘图上下文时不记次数或任务 */ }
    finally { if (tripodObj) tripodObj.visible = true; }
    if (!image) { ui.toast('这张没拍成，再试一次'); return false; }
    const { url, thumbUrl, width, height } = image;
    audio.sfx('shutter');
    const flash = h('div', { class: 'photo-flash' });
    document.body.append(flash);
    setTimeout(() => flash.remove(), 420);
    // 旧进度可能比本机相册早，不能拿同号新片替换设备上已经收藏的小图。
    const n = Math.max(meta.shot, (mergedGalleryEntries(last)[0]?.n || 0) + 1);
    S.live.photo.shots = meta.shot; stat('photos');
    const doneTasks = [];
    for (const task of PHOTO_TASKS) {
      const gain = photoTaskReward(task, meta, S);
      if (gain > 0) { addCoins(gain, 'photo'); doneTasks.push({ ...task, reward: gain }); }
    }
    rememberPhoto(S, { stamp: stampText, day: meta.day, n, task: doneTasks.map(t => t.name).join('/'), zone: meta.zone, pose: meta.pose });
    save();
    const name = `暖暖的方块小镇-照片${String(n).padStart(3, '0')}.jpg`;
    const review = reviewShot(meta);
    const cached = recordGalleryShot({
      n,
      name,
      stamp: stampText,
      day: meta.day,
      zone: meta.zone,
      pose: meta.pose,
      poseName: meta.poseName,
      task: doneTasks.map(t => `${t.name} +${t.reward}`).join('、'),
      review,
      dataUrl: thumbUrl,
      width, height, tone: photoTone(P).name,
      savedAt: Date.now(),
    }, url);
    bus.emit('photoTaken', { shot: n, zone: town.zone, mode: P.mode, pose: meta.pose, camera: town.camera, player: town.player.root });
    const msg = savePhoto(url, name);
    last = { url, name, n, meta, width, height, cached, stamp: stampText, review, tasks: doneTasks };
    const reward = doneTasks.map(t => t.name + ' +' + t.reward).join('、') || meta.rare?.name;
    refreshPrint();
    this.renderExtra();
    // 把奖励和保存状态放进样片，避免弹窗刚打开又被顶栏提示盖住。
    if (el) {
      el._thumb.replaceChildren(h('img', { src: cached ? thumbUrl : url, alt: '' }),
        reward ? h('b', {}, reward) : '', h('span', {}, msg || '点开后可长按保存'));
      el._thumb.classList.remove('show'); void el._thumb.offsetWidth; el._thumb.classList.add('show');
      el._shots.textContent = `相册 ${mergedGalleryEntries(last).length}`;
    }
    return true;
  },
  view(opts = {}) {
    if (!last) return mergedGalleryEntries(last).length ? this.openAlbum(undefined, opts) : null;
    const ui = game0.ui;
    return showPhotoResult(ui, last, opts, () => ui.withBack(
      () => this.view({ focusSelector: '[data-photo-view-album]' }), '照片预览', () => this.openAlbum(last.n)));
  },
  openAlbum(selectedN, opts = {}) {
    if (!game0?.ui) return null;
    if (inSharedRoom()) { game0.ui.toast('离开联机房间后，再打开本机相册吧'); return null; }
    return showPhotoAlbum(game0.ui, selectedN, opts, () => last, n => {
      if (last?.n === n) {
        last = null;
        el?._thumb.classList.remove('show');
        el?._thumb.replaceChildren();
      }
      if (el) el._shots.textContent = '相册 ' + mergedGalleryEntries(last).length;
      this.renderExtra();
    });
  },
  buildUI(game) {
    const ui = game.ui, own = S.live.photo;
    const b = (cls, label, fn) => h('button', {
      type: 'button', class: 'pbtn ' + cls, onclick: e => {
        e.stopPropagation(); audio.init(); audio.sfx('tab'); fn?.();
      },
    }, label);
    const gestures = makeViewfinderGestures(P, own.stick, ui);
    const tools = makePhotoTools(P, b, () => this.refreshUI(), () => syncNpcVisibility(game.town), () => {
      el._closePanel();
      el.classList.add('clean');
      el._clean.focus({ preventScroll: true });
    });
    const clean = h('button', {
      type: 'button', class: 'photo-uncover', 'aria-label': '返回取景工具',
      onclick: () => { el.classList.remove('clean'); el.querySelector('.pshutter').focus({ preventScroll: true }); },
    });
    const count = h('div', { class: 'photo-count', 'aria-live': 'polite' });
    const modeBtn = b('', '', () => {
      if (!P.on || el?._mode !== modeBtn) return;
      if (P.fixed) {
        if (P.timer > 0) {
          clearPhotoTimer(P, el);
          ui.toast('已取消支架倒计时');
        } else {
          P.delay = nextPhotoDelay(P.delay);
          syncPhotoMode(P, el);
        }
        return;
      }
      P.mode = P.mode === 'selfie' ? 'front' : 'selfie';
      P.pitch = P.mode === 'selfie' ? .1 : 0;
      P.fov = 50; P.dist = SELFIE_DISTANCE; P.yaw += Math.PI;
      if (P.mode === 'selfie') aimSelfie(game.town, P.yaw);
      syncPose(game.town);
      this.refreshUI();
    });
    modeBtn.setAttribute('data-photo-mode', '');
    const poseBtn = b('', '姿势');
    const poseNote = h('span', { class: 'photo-pose-note', 'aria-live': 'polite' });
    const poseList = h('div', { class: 'photo-pose-list', role: 'group', 'aria-label': '直接选择拍照姿势' }, PHOTO_POSES.map(pose => h('button', {
      type: 'button', class: 'photo-pose-option', 'data-photo-pose': pose.id, 'aria-pressed': 'false',
      onclick: () => {
        audio.init(); audio.sfx('tab');
        if (!ownsPhotoPose(pose.id)) { ui.toast(`「${pose.name}」可在莱拉处花 ${pose.price} 噗灵学会`); return; }
        this.setPose(pose.id);
      },
    }, h('img', { src: poseIco(pose), alt: '' }), h('b', {}, pose.name), h('small', {}, pose.price ? `${pose.price} 噗灵` : '免费'))));
    const posePanel = h('section', { id: 'photo-pose-panel', class: 'photo-pose-panel', 'aria-label': '拍照姿势', hidden: 'hidden' }, poseNote, poseList);
    poseList.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { poseList.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    // ——— 第 22 组：动作组、表情、合影站位、摄影任务与照片册 ———
    const groupBtns = POSE_GROUPS.map(group => h('button', {
      type: 'button', class: 'photo-extra-option', 'data-photo-group': group.id, 'aria-pressed': String(P.group === group.id),
      title: '选中后在这几个姿势间慢慢切换',
      onclick: () => { audio.init(); audio.sfx('tab'); P.group = P.group === group.id ? null : group.id; playback.time = playback.groupTime = 0; syncPose(game.town); this.refreshUI(); }
    }, group.name));
    const expressionBtns = PHOTO_EXPRESSIONS.map(item => h('button', {
      type: 'button', class: 'photo-extra-option', 'data-photo-expression': item.id, 'aria-pressed': String(P.expression === item.id),
      onclick: () => { audio.init(); audio.sfx('tab'); P.expression = P.expression === item.id ? 'calm' : item.id; this.refreshUI(); }
    }, item.name));
    const formationBtns = GROUP_FORMATIONS.map(item => h('button', {
      type: 'button', class: 'photo-extra-option', 'data-photo-formation': item.id, 'aria-pressed': String(P.formation === item.id), title: item.desc,
      onclick: () => { audio.init(); audio.sfx('tab'); P.formation = item.id; if (P.momoPinned) this.placeMomo(); this.refreshUI(); }
    }, item.name));
    const momoBtn = b('', '让大喵站进来', () => {
      if (P.momoPinned) this.releaseMomo();
      else this.pinMomo();
      this.refreshUI();
    });
    momoBtn.setAttribute('data-photo-momo', '');
    const taskList = h('div', { class: 'photo-task-list', 'data-photo-task-list': '' });
    const albumList = h('div', { class: 'photo-album-list', 'data-photo-album-list': '' });
    const extraBtn = b('', own.tripod ? '合拍' : '合拍与动作组');
    const journalBtn = b('', '任务');
    const toolsBtn = b('', '调色');
    const infoCard = h('span', { hidden: 'hidden', 'data-photo-info': '' });
    const triBtn = b('', '', () => this.setFixed(!P.fixed));
    triBtn.setAttribute('data-photo-tripod', '');
    const lookBtn = b('', '👀看镜头', () => {
      const town = game.town;
      P.lookAtCam = !P.lookAtCam;
      if (P.lookAtCam) {
        P.savedLookYaw = town.player.root.rotation.y;
        P.savedMomoYaw = town.momo?.root?.rotation.y ?? null;
        const camPos = town.camera.position;
        const pYaw = Math.atan2(camPos.x - town.pos.x, camPos.z - town.pos.z);
        town.faceTarget = pYaw;
        town.player.root.rotation.y = pYaw;
        if (town.momo?.root) {
          const mPos = town.momo.root.position;
          town.momo.root.rotation.y = Math.atan2(camPos.x - mPos.x, camPos.z - mPos.z);
          town.momo.setPose?.('cheer', 0);
        }
        audio.sfx('pop', 2);
      } else {
        if (P.savedLookYaw != null) {
          P.playerYaw = P.savedLookYaw;
          town.faceTarget = P.playerYaw;
          town.player.root.rotation.y = P.playerYaw;
        }
        if (town.momo?.root) {
          if (P.savedMomoYaw != null) town.momo.root.rotation.y = P.savedMomoYaw;
          town.momo.setPose?.('idle', 0);
        }
      }
      this.refreshUI();
    });
    lookBtn.setAttribute('data-photo-look', '');
    lookBtn.setAttribute('aria-pressed', 'false');
    const extraPanel = h('section', { id: 'photo-extra-panel', class: 'photo-extra-panel', 'aria-label': '合拍与动作组', hidden: 'hidden' },
      h('div', { class: 'photo-extra-row' }, lookBtn, momoBtn),
      h('div', { class: 'photo-extra-row' }, h('b', {}, '表情'), ...expressionBtns),
      h('div', { class: 'photo-extra-row' }, h('b', {}, '站位'), ...formationBtns),
      h('div', { class: 'photo-extra-row' }, h('b', {}, '动作'), ...groupBtns),
      h('p', { class: 'photo-hint' }, POSE_GROUP_TEXT));
    const journal = h('section', { id: 'photo-journal', class: 'photo-journal', 'aria-label': '摄影任务', hidden: 'hidden' },
      h('h4', {}, '摄影任务 · 每项仅奖励一次'), taskList,
      h('h4', {}, '最近的留影'), albumList);
    const closePanel = mountPhotoPanels([[poseBtn, posePanel], [extraBtn, extraPanel], [toolsBtn, tools.panel], [journalBtn, journal]]);
    const focusHint = h('div', { class: 'photo-focus-hint', 'data-photo-focus': '' });
    const cornerGuide = h('div', { class: 'photo-corner-guide', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
    const shutter = h('button', { type: 'button', class: 'pshutter', 'aria-label': '快门', onclick: (e) => { e.stopPropagation(); audio.init(); this.press(); } }, h('i'));
    const thumb = h('button', { type: 'button', class: 'photo-thumb', 'aria-label': '看刚拍的照片', onclick: (e) => { e.stopPropagation(); audio.init(); audio.sfx('click'); this.view(); } });
    const shots = b('num photo-album-btn', '相册 ' + mergedGalleryEntries(last).length, () => this.openAlbum());
    shots.setAttribute('data-photo-album-open', '');
    shots.setAttribute('aria-label', '打开游戏相册');
    const print = h('canvas', { class: 'photo-print', 'aria-hidden': 'true', hidden: 'hidden' });
    const frame = h('div', { class: 'photo-frame' }, print, cornerGuide, infoCard);
    const tip = h('span', { class: 'photo-tip' });
    const bar = h('div', { class: 'photo-bar' }, modeBtn, poseBtn, shutter, own.tripod ? triBtn : null, extraBtn);
    const top = h('div', { class: 'photo-top' }, tools.place, tools.grid, toolsBtn, journalBtn, shots);
    el = h('div', { class: 'photo-ui', onkeydown: photoControlKeys },
      gestures.pad, frame, count, top, h('div', { class: 'photo-status' }, tip, focusHint),
      h('button', { type: 'button', class: 'photo-exit', 'aria-label': '退出拍照', onclick: e => {
        e.stopPropagation(); audio.init(); this.exit();
      } }, '退出'), gestures.zoom, thumb, posePanel, extraPanel, tools.panel, journal, bar, clean);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(refreshPrint) : null;
    Object.assign(el, {
      _ro: observer, _count: count, _frame: frame, _tools: tools, _gestures: gestures, _print: print,
      _mode: modeBtn, _pose: poseBtn, _poseList: poseList, _poseNote: poseNote, _tri: triBtn,
      _tip: tip, _thumb: thumb, _shots: shots, _info: infoCard, _look: lookBtn,
      _tasks: taskList, _album: albumList, _expr: expressionBtns, _groups: groupBtns,
      _formations: formationBtns, _momo: momoBtn, _focus: focusHint, _watch: 0, _closePanel: closePanel, _clean: clean,
    });
    ui.root.append(el);
    observer?.observe(frame);
    this.refreshUI();
  },
  refreshUI() {
    if (!el) return;
    const fixed = !!P.fixed;
    const hadPoseFocus = el._poseList?.contains?.(document.activeElement);
    const canPose = P.mode === 'selfie' || fixed;
    syncPhotoMode(P, el);
    el._frame.classList.toggle('grid-on', P.grid);
    el._look.setAttribute('aria-pressed', String(P.lookAtCam));
    el._look.textContent = P.lookAtCam ? '已看镜头' : '看镜头';
    el.dataset.framing = P.framing;
    el._tools.sync(app.canvas);
    el._gestures.sync();
    for (const btn of [el._look, el._momo, ...el._groups, ...el._expr, ...el._formations]) btn.disabled = !canPose;
    el._poseNote.textContent = canPose ? `${photoPose(P.pose).name} · 循环播放，移动时暂停` : '正在拍别人，切回自拍或放下支架后继续动作';
    for (const button of el._poseList.children) {
      const id = button.dataset.photoPose, owned = ownsPhotoPose(id);
      button.disabled = !canPose;
      button.setAttribute('aria-pressed', String(id === P.pose && canPose && !P.group));
      button.setAttribute('aria-disabled', String(!owned || !canPose));
      button.dataset.locked = String(!owned);
      button.querySelector('small').textContent = owned ? photoPose(id).price ? '已学会' : '免费' : `${photoPose(id).price} 噗灵`;
    }
    if (hadPoseFocus && !canPose) el._mode?.focus?.({ preventScroll: true });
    el._tri.textContent = fixed ? '收支架' : '支架';
    el._tri.setAttribute('aria-pressed', String(fixed));
    refreshPrint();
    this.refreshFocus();
    if (el._groups) for (const btn of el._groups) btn.setAttribute('aria-pressed', String(P.group === btn.dataset.photoGroup));
    if (el._expr) for (const btn of el._expr) btn.setAttribute('aria-pressed', String(P.expression === btn.dataset.photoExpression));
    if (el._formations) for (const btn of el._formations) btn.setAttribute('aria-pressed', String(P.formation === btn.dataset.photoFormation));
    if (el._momo) {
      el._momo.textContent = P.momoPinned ? '大喵归队' : '让大喵站进来';
      el._momo.setAttribute('aria-pressed', String(!!P.momoPinned));
    }
    this.renderExtra();
    el.classList.toggle('fixed', fixed);
  },
};

export function installPhoto(game) {
  const town = game.town, ui = game.ui, L = VISITORS.laila;
  L.open = lailaPanel;
  const lailaStall = stall();
  lailaStall.userData.staticScenery = true;
  town.place(lailaStall, L.x, L.z + 0.95, 0);
  town.addRect(L.x - 1.1, L.x + 1.9, L.z + 0.4, L.z + 1.5, 'live');
  const ch = stand(game, L, LAILA_LOOK, 0, '和莱拉说话 · 相机与拍照道具');
  ch.userData.it.z = L.z + 2.4;
  // 胸前挂着的相机
  const cam = cameraModel(); cam.scale.setScalar(0.42); cam.position.set(0, 0.2, 0.2); ch.torso.add(cam);
  game.openCamera = () => photo.enter(game);
  // HUD 右下角的拍照按钮：买了相机才出现
  const shot = h('button', { type: 'button', class: 'shotbtn', 'aria-label': '拍照', onclick: () => { audio.init(); audio.sfx('click'); photo.enter(game); } }, h('img', { src: gearIco('camera'), alt: '' }), h('span', {}, '拍照'));
  ui.hud.append(shot);
  const refresh = () => shot.classList.toggle('on', !!S.live.photo.camera);
  refresh();
  const release = () => { photo.exit(); sessionGallery.clear(); last = null; refresh(); };
  game.syncPhotoPrivacy = installGalleryPrivacy(game, release);
  bus.on('photoGear', refresh); bus.on('reset', release); bus.on('stateReplaced', release);
  bus.on('zoneChanged', () => photo.exit());
  const cancelTimer = () => {
    if (P.on && P.timer > 0) clearPhotoTimer(P, el);
  };
  window.addEventListener('nn:app-suspend', cancelTimer);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelTimer(); });
  bus.on('decorMode', (on) => { if (on) photo.exit(); });
  window.addEventListener('keydown', (e) => {
    if (!P.on || game.ui.modals > 0 || e.code !== 'Escape' || e.repeat || e.defaultPrevented) return;
    if (P.timer > 0) {
      e.stopImmediatePropagation();
      audio.sfx('cancel');
      clearPhotoTimer(P, el);
      ui.toast('已取消支架倒计时');
      return;
    }
    if (el?.classList.contains('clean')) {
      e.stopImmediatePropagation();
      el._clean.click();
      return;
    }
    if (el?._closePanel()) {
      e.stopImmediatePropagation();
      audio.sfx('click');
      return;
    }
    photo.exit();
  });
  window.__photo = photo;
}
// 供不能静态 import photo 的模块（如 crane-ride）运行时取用，避免模块循环
app.photo = photo;
