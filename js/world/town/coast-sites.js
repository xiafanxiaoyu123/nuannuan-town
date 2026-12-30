import { THREE, group } from '../../core/kit.js';
import { COAST_SITES } from '../../shared/coast-sites.js';
import { bake, rock } from '../../models/coast-kit.js';
import { makeCoastPool } from '../../models/coast-pool.js';
import { makeWindDeck } from '../../models/coast-deck.js';
import { reserveMeadow } from './gardens.js';
import { registerCameraBlocker } from './occlusion.js';

const CALM = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

// 导航、观察记录和游戏时钟由玩法层管理。两岸只持有各自模型及当前的临时观察镜头。
export function installCoastSites(game) {
  const town = game.town, cam = town.camera;
  const sites = {
    tidepool: installSite(game, 'tidepool', makeCoastPool(), '看潮水 · 找小生物'),
    winddeck: installSite(game, 'winddeck', makeWindDeck(), '转帆迎风 · 观察海鸟'),
  };
  const shores = Object.values(sites);
  coastTrail(town);
  let current, previous, lastFlash = '', flashedAt = 0;
  const shot = new THREE.Vector3();
  const motion = { t: 0, night: 0, pulse: 0, calm: false };
  const cine = coastCamera(() => current.id);
  town.ticks.push(time => {
    if (previous || town.zone !== 'town') return;
    for (const row of shores) {
      if (time < row.next && row.next - time <= .1) continue;
      const distance = Math.hypot(row.site.x - town.pos.x, row.site.z - town.pos.z);
      if (distance > 29 && !row.nearby) continue;
      row.nearby = distance < 13.6;
      row.next = time + (row.nearby ? 1 / 20 : .1);
      row.model.idle(CALM?.matches ? 0 : time, town.night || 0, row.nearby);
    }
  });

  function enter(id) {
    if (previous) return town.cine === cine && current.id === id;
    if (!Object.hasOwn(sites, id) || town.cine || town.photoOn || town.zone !== 'town' || town.camMode !== 'play' || town.decor.active) return false;
    const hidden = [town.player.root, town.momo?.root, town.ring].filter(Boolean).map(obj => [obj, obj.visible]);
    current = sites[id];
    current.model.inspect?.();
    previous = {
      hidden, cine: town.cine, view: cam.view ? { ...cam.view } : null,
      position: cam.position.clone(), rotation: cam.quaternion.clone(),
    };
    for (const [obj] of hidden) obj.visible = false;
    town.cine = cine;
    lastFlash = '';
    frame({ time: 0, dt: 1 / 30 });
    return true;
  }

  function frame(sample) {
    if (!previous || town.cine !== cine) return;
    const { time = 0, flash = '' } = sample;
    if (flash !== lastFlash) flashedAt = time;
    lastFlash = flash;
    motion.calm = !!CALM?.matches;
    motion.night = town.night || 0;
    motion.t = motion.calm ? 0 : time;
    motion.pulse = flash ? Math.sin(Math.min(1, Math.max(0, time - flashedAt) / 1.5) * Math.PI) : 0;
    current.model.frame(sample, motion);
    cine(time, sample.dt, cam);
    cam.updateMatrixWorld();
  }

  function spots() {
    if (!previous || town.cine !== cine) return [];
    return current.model.targets().map(({ id, pivot, marker }) => {
      marker.getWorldPosition(shot).project(cam);
      const visible = pivot.visible && Math.max(Math.abs(shot.x), Math.abs(shot.y), Math.abs(shot.z)) <= 1;
      return { id, x: (shot.x + 1) * .5 * innerWidth, y: (1 - shot.y) * .5 * innerHeight, visible };
    });
  }

  function exit() {
    if (!previous) return;
    if (town.cine === cine) {
      town.cine = previous.cine;
      cam.position.copy(previous.position);
      cam.quaternion.copy(previous.rotation);
    }
    cam.view = previous.view;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    for (const [obj, visible] of previous.hidden) obj.visible = visible;
    current.model.leave();
    current.model.idle(0, town.night || 0, current.nearby);
    current.next = 0;
    current = previous = null;
  }
  return { enter, frame, spots, exit };
}

function installSite(game, id, model, sub) {
  const site = COAST_SITES[id], town = game.town;
  const { x, z, door, r, name } = site, west = id === 'tidepool';
  town.place(model.root, x, z, west ? Math.PI / 2 : -Math.PI / 2);
  registerCameraBlocker(town, model.root);
  reserveMeadow(town, x, z, west ? 5.84 : 5.38, west ? 7.69 : 5.18)(true);
  if (west) {
    town.addRect(x - 2.53, x + 2.53, z - 1.57, z + 1.57, id);
    for (const sign of [-1, 1]) town.addCircle(x, z + sign * 1.723, 1.98, id);
  } else {
    town.addRect(x - 2.12, x + 2.12, z - 2.37, z + 2.37, id);
    town.addRect(x - 2.62, x - 2, z - .686, z + 1.96, id);
  }
  town.inter.push({
    id, x: door.x, z: door.z, r, label: name, sub, prio: 2, action: id,
    pickObject: model.root, act: () => game.ui.coast(id),
  });
  return { id, site, model, next: 0, nearby: false };
}

function coastCamera(selected) {
  const look = new THREE.Vector3();
  function cine(time, dt, camera) {
    const id = selected(), site = COAST_SITES[id], west = id === 'tidepool';
    const w = innerWidth, h = innerHeight, offset = w * .145;
    const view = camera.view;
    if (!view?.enabled || view.width !== w || view.height !== h || view.offsetX !== offset) {
      // 留出实景观察册的右栏。使用离轴投影，避免把近景向左旋转导致远近两只动物点击尺度不同。
      camera.setViewOffset(w, h, offset, 0, w, h);
    }
    const tilt = west ? .984 : .133, halfHeight = west ? 3.51 : 3.036;
    const range = halfHeight / Math.tan(camera.fov * Math.PI / 360);
    look.set(site.x, west ? .591 : 2.193, site.z);
    const sweep = west ? 0 : .414;
    const across = Math.cos(tilt) * range;
    camera.position.set(site.x + (west ? 1 : -1) * Math.cos(sweep) * across,
      look.y + Math.sin(tilt) * range, site.z + Math.sin(sweep) * across);
    camera.lookAt(look);
  }
  cine.fullFocus = true;
  return cine;
}

function coastTrail(town) {
  const path = group();
  path.name = 'coast-trail';
  for (let i = 0; i <= 21; i++) {
    const x = -43.8 - i * .843;
    const z = 4 + .474 * Math.sin(i * .309) + i * .02 - .612 * Math.exp(-((x + 54.81) ** 2) / 3.744);
    if (town.blocked(x, z, .408)) continue;
    const stone = rock(i % 3 ? '#ead8b2' : '#e8e0cb', x, -.033, z, .492, .109, .44 + .074 * Math.sin(i));
    stone.rotation.y = i * 2.4;
    path.add(stone);
    if (i % 3 !== 0) continue;
    const side = i % 2 ? 1 : -1;
    path.add(rock('#f2e3c3', x + .27, -.017, z + .45 * side, .181, .087, .157),
      rock('#dfc29a', x - .07, -.013, z + .568 * side, .086, .075, .113));
  }
  // 用道路中点作为根坐标，保留街景分块裁剪的距离优势。
  const lane = group(-52, 0, 4, bake(path));
  path.position.set(52, 0, -4);
  town.scene.add(lane);
  const walk = group(61.99, 0, 3.877);
  for (let i = 0; i < 4; i++) {
    const tile = rock(i % 2 ? '#ecd2a5' : '#f2e1b8', i * .744 - 1.49, -.021, .231 - i * .165, .477, .102, .507);
    tile.rotation.y = i * 1.86;
    walk.add(tile);
  }
  town.scene.add(bake(walk));
}
