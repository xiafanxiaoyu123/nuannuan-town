import { THREE } from '../../core/kit.js';
import { S, bus } from '../../core/state.js';
import { BANDSTAND } from '../../shared/bandstand-site.js';
import { stationProgress } from '../../shared/town-journey.js';
import { makeBandstand } from '../../models/bandstand.js';
import { reserveMeadow } from './gardens.js';
import { registerCameraBlocker } from './occlusion.js';
import { musicMotion } from './bandstand-motion.js';
import { makeTheater, SHOW_LAYER } from './bandstand-theater.js';

// 花灯、可见乐器与成就都从当前档案派生。这里只拥有模型、机械动作和临时取景。
export function installBandstand(game) {
  const town = game.town, site = BANDSTAND;
  const stage = makeBandstand(), motion = musicMotion(stage);
  stage.root.traverse(node => node.layers.enable(SHOW_LAYER));
  town.place(stage.root, site.x, site.z);
  registerCameraBlocker(town, stage.root);
  reserveMeadow(town, site.x, site.z, site.width, site.depth)(true);
  town.addRect(site.x-2.39, site.x+2.39, site.z-1.443, site.z+1.44, 'bandstand');
  town.addCircle(site.x, site.z+.71, 1.045, 'bandstand');

  let progress = stationProgress(S), theater = null, previous = null;
  let nearby = true, nextIdle = 0;
  const cine = showCamera(motion);
  town.inter.push({
    id: 'bandstand', x: site.door.x, z: site.door.z, r: 1.85, prio: 2, action: 'bandstand',
    label: site.door.where, sub: () => '花灯 ' + progress.count + ' / 15 · 编曲与演奏',
    act: () => game.ui.bandstand(), pickObject: stage.root,
  });

  function refresh() {
    progress = stationProgress(S);
    motion.compose(progress, !!previous, nearby);
    motion.paintLights(progress, !!previous);
  }
  for (const event of ['quest', 'questDone', 'stateReplaced', 'reset']) bus.on(event, refresh);
  refresh();
  town.ticks.push(time => {
    if (previous) return;
    const close = town.zone === 'town' && (town.camMode === 'title' || Math.hypot(town.pos.x - site.x, town.pos.z - site.z) < 27);
    if (nearby !== close) {
      nearby = close;
      motion.compose(progress, false, close);
    }
    if (!close || (time < nextIdle && nextIdle - time <= 1/15)) return;
    nextIdle = time + 1/15;
    motion.idle(time, progress);
  });

  function enter() {
    if (previous) return town.cine === cine;
    if (town.cine || town.photoOn || town.zone !== 'town' || town.camMode !== 'play' || town.decor.active) return false;
    if (!theater) {
      theater = makeTheater();
      town.scene.add(theater.root);
    }
    const hidden = [town.player.root, town.momo?.root, town.ring].filter(Boolean).map(obj => [obj,obj.visible]);
    const cam = town.camera;
    previous = {
      hidden, cine: town.cine, mask: cam.layers.mask, position: cam.position.clone(), rotation: cam.quaternion.clone(),
    };
    for (const [obj] of hidden) obj.visible = false;
    theater.root.visible = true;
    cam.layers.set(SHOW_LAYER);
    town.cine = cine;
    nearby = true;
    refresh();
    motion.play({}, progress, theater);
    cine(0,0,cam);
    cam.updateMatrixWorld();
    return true;
  }

  function exit() {
    if (!previous) return;
    const saved = previous, cam = town.camera;
    previous = null;
    if (town.cine === cine) {
      town.cine = saved.cine;
      cam.position.copy(saved.position);
      cam.quaternion.copy(saved.rotation);
    }
    cam.layers.mask = saved.mask;
    cam.updateMatrixWorld();
    for (const [obj, visible] of saved.hidden) obj.visible = visible;
    theater.root.visible = false;
    refresh();
    nextIdle = 0;
    motion.idle(0, progress);
  }

  function frame(sample) {
    if (!previous || town.cine !== cine) return;
    motion.play(sample, progress, theater);
  }
  return { enter, frame, exit };
}

function showCamera(motion) {
  const aim = new THREE.Vector3();
  function cine(time, dt, camera) {
    const score = motion.score, t = motion.gentle() ? 0 : score.time;
    // 留出顶部曲名和下方播放键。随横屏高度变化，不依赖设备类型或像素比。
    const compact = THREE.MathUtils.clamp((700 - (globalThis.innerHeight || 800)) / 270, 0, 1);
    const range = (3.46 + compact * .55) / Math.tan(camera.fov * Math.PI / 360);
    const x = Math.sin(t * .414) * .128, tilt = .243 + Math.sin(t * .364) * .037;
    const z = range * Math.cos(tilt);
    aim.set(BANDSTAND.x, 1.826 - compact * .1, BANDSTAND.z);
    camera.position.set(aim.x + z * Math.sin(x), aim.y + range * Math.sin(tilt), aim.z + z * Math.cos(x));
    camera.lookAt(aim);
  }
  cine.fullFocus = true;
  return cine;
}
