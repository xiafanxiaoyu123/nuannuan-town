// 人物与大喵的移动、姿势、换装和浇水；字段及动画对象继续保留在 Town 上。
// town 参数是原 Town 实例；兼容入口和逐帧顺序见 ../town.js。
import { THREE } from '../../core/kit.js';
import { outfitToLook } from '../../models/character.js';
import { audio } from '../../core/audio.js';
import { fx } from '../../core/fx.js';
import { S, stat, visitLocked } from '../../core/state.js';
import { clamp, angleLerp, squashPulse } from '../../core/util.js';
import { outfitFx } from '../../live/effects.js';
import { yardStepAllowed } from '../yard-building.js';
import { planPath } from './pathfind.js';

export function act(town, pose, dur = 0.6) {
  town.player.setPose(pose);
  town.lock = dur;
  town.moveTo = null;
}

export function face(town, x, z) {
  town.faceTarget = Math.atan2(x - town.pos.x, z - town.pos.z);
}

export function refreshOutfit(town) {
  const outfit=town.farm?.harvestLook||town.farm?.plantLook||S.outfit;
  town.player.setLook(outfitToLook(outfit,{fabricThumb:S.dye?.dressPrints?.[outfit.dress]?.thumb}));
  town.momo.setCloak?.(S.momoCloak);
}

export function celebrate(town) {
  town.player.setPose('cheer');
  town.lock = 1.4;
  fx.confetti(town.scene, town.pos.clone().setY(1.5), 36);
}

// 任务导航可以只把人带到交互范围内。只有点击目标产生的 hit 才会主动开门或对话。
function arrivalRadius(t) {
  if (!t.hit) return Number.isFinite(t.reach) ? Math.max(.15, t.reach) : .15;
  if (String(t.hit.id || '').startsWith('homeFurniture_')) return .28;
  return Math.min(Math.max(.5, t.hit.r * .55), Math.max(.25, t.hit.r - .15));
}

function arrive(town, t, distance) {
  town.moveTo = null;
  if (!t.hit) {
    if (t.atId && distance < t.stop) town.arrivedAt = t.atId;
    if (t.reach && distance < t.stop && distance > .01) town.face(t.x, t.z);
    return;
  }
  if (town.visitMode || visitLocked() || !(t.hit.r > 0) || !(distance < t.hit.r + .4)) return;
  if (typeof t.hit.act === 'function') { t.hit.act(); return; }
  town.cur = town.findInter() || town.cur;
  if (town.cur?.id === t.hit.id) town.interact();
}

function walkTarget(town, t) {
  const follow = t.hit?.follow || t.follow;
  if (follow) { t.x = follow.x; t.z = follow.z; }
  if (t.hit?.follow) { t.hit.x = t.x; t.hit.z = t.z; }
  const p = town.pos, distance = Math.hypot(t.x - p.x, t.z - p.z);
  t.stop = arrivalRadius(t);
  const stuck = t.stuck > .5;
  if (distance < t.stop || (stuck && (t.replanned || town.zone === 'build'))) {
    arrive(town, t, distance);
    return null;
  }
  // 居民散步时只在偏离上次终点约两米后重算，避免逐帧 A*。原地受阻最多重试一次。
  const moved = t.follow && Math.hypot(t.x - t.plannedX, t.z - t.plannedZ) > 1.9;
  if (town.zone !== 'build' && (stuck || moved || (t.path === undefined && !t.hit?.follow))) {
    if (stuck) { t.replanned = true; t.stuck = 0; }
    t.path = planPath(town, p.x, p.z, t.x, t.z, { reach: t.stop + .25 });
    t.plannedX = t.x; t.plannedZ = t.z;
  }
  // 过早切换路点会斜切窄桥口，保留与探路碰撞误差相当的容差。
  while (t.path?.length && Math.hypot(t.path[0].x - p.x, t.path[0].z - p.z) < .05) t.path.shift();
  return t.path?.[0] || t;
}

export function updatePlayer(town, dt) {
  const pl = town.player;
  if (town.zone === 'build') {
    const surface = town.yardHeightAt(town.pos.x, town.pos.z, town.pos.y);
    // A tall stair side is a movement blocker, never an upward snap target.
    if (surface <= town.pos.y || yardStepAllowed(town.pos.y, surface)) town.pos.y = surface;
  }
  let mx = 0, mz = 0;
  if (town.lock > 0) {
    town.lock -= dt;
    if (town.lock <= 0) pl.setPose('idle');
  } else if (town.decor.active && !town.modal) {
    const k = town.keys;
    const ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const iy = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    town.decor.panBy(ix * 16 * dt, iy * 16 * dt);
  } else if (!town.frozen && !town.decor.active) {
    const k = town.keys;
    const ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + town.stick.x;
    const iy = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + town.stick.y;
    if (ix || iy) {
      if (town.stick.x || town.stick.y) town.moveTo = null;
      const yaw = town.rig.yaw;
      mx = -Math.sin(yaw) * iy + Math.cos(yaw) * ix;
      mz = -Math.cos(yaw) * iy - Math.sin(yaw) * ix;
    } else if (town.moveTo) {
      const target = walkTarget(town, town.moveTo);
      if (target) { mx = target.x - town.pos.x; mz = target.z - town.pos.z; }
    }
  }
  const len = Math.hypot(mx, mz);
  if (len > 0) {
    mx /= len; mz /= len;
    const sp = 5.6 * (1 + outfitFx(S.outfit, 'trip'));
    const stride = town.moveTo ? Math.min(sp * dt, len) : sp * dt;
    const ox = town.pos.x, oz = town.pos.z;
    if (town.zone === 'build') town.moveOnYard(mx * stride, mz * stride);
    else {
      town.pos.x += mx * stride;
      town.pos.z += mz * stride;
      town.resolve(town.pos, 0.36);
      if (town.moveTo && Math.hypot(town.pos.x - ox, town.pos.z - oz) < stride * 0.2) {
        // 寻路直线受阻时尝试沿切向微滑，减少卡在桌角/花坛边缘
        const sx = ox - mz * stride * 0.65, sz = oz + mx * stride * 0.65;
        town.pos.x = sx; town.pos.z = sz;
        town.resolve(town.pos, 0.36);
      }
    }
    if (town.moveTo) {
      // 沿墙左右滑动不代表走近了目标，避免被挡住时在原地来回抖动。
      const forward = (town.pos.x - ox) * mx + (town.pos.z - oz) * mz;
      town.moveTo.stuck = forward < stride * .23 ? (town.moveTo.stuck || 0) + dt : 0;
    }
    town.faceTarget = Math.atan2(mx, mz);
    pl.targetMove = 1;
    town.stepAcc += dt;
    if (town.stepAcc > 0.27) {
      town.stepAcc = 0;
      const onDock = town.zone === 'town' && town.pos.z > 19 && Math.abs(town.pos.x - 6) < 2.2;
      const onStone = town.zone === 'town' && !onDock && town.onPath?.(town.pos.x, town.pos.z);
      const stepColors = onDock
        ? ['#f5dfc6', '#e6c49f']
        : onStone
          ? ['#fffaf0', '#f5e8d3']
          : town.zone === 'house'
            ? ['#fffdf7', '#ffeef5']
            : ['#ffffff', '#eef9e2'];
      audio.sfx('step');
      fx.burst(town.scene, town.pos.clone().add(new THREE.Vector3(0, 0.12, 0)), { n: 2, colors: stepColors, speed: 0.5, up: 0.9, gravity: 1.6, life: 0.45, size: 0.5 });
    }
  } else pl.targetMove = 0;
  if (town.faceTarget !== undefined) pl.root.rotation.y = angleLerp(pl.root.rotation.y, town.faceTarget, 1 - Math.exp(-13 * dt));
  pl.root.position.copy(town.pos);
  pl.update(dt);

  // 大喵跟随；在后院时它会自己去给缺水的田浇水
  const m = town.momo, mp = m.root.position;
  let bx = town.pos.x - Math.sin(pl.root.rotation.y) * 1.0 + Math.cos(pl.root.rotation.y) * 0.7;
  let bz = town.pos.z - Math.cos(pl.root.rotation.y) * 1.0 - Math.sin(pl.root.rotation.y) * 0.7;
  if (town.zone === 'home' && !town.visitMode && !visitLocked() && !town.decor.active && S.settings.momoWater !== false) {
    town.momoCd = (town.momoCd || 0) - dt;
    let job = town.momoJob;
    if (job && (!town.farm.thirsty(job) || Math.hypot(job.obj.position.x - town.pos.x, job.obj.position.z - town.pos.z) > 16)) job = town.momoJob = null;
    if (!job && town.momoCd <= 0) { job = town.momoJob = town.farm.thirstyNear(town.pos.x, town.pos.z, 12); town.momoT = 0; }
    if (job) {
      const jp = job.obj.position, off = job.e.id === 'bigplot' ? 1.9 : 1.4;
      bx = jp.x + off; bz = jp.z + 0.2;
      if (Math.hypot(bx - mp.x, bz - mp.z) < 0.6) {
        m.root.rotation.y = angleLerp(m.root.rotation.y, Math.atan2(jp.x - mp.x, jp.z - mp.z), 1 - Math.exp(-10 * dt));
        m.setPose?.('cheer', 0.35);
        if ((town.momoT += dt) > 0.7) {
          if (town.farm.applyWater(job)) {
            audio.sfx('water');
            m.setPose?.('cheer', 0.85);
            squashPulse(job.obj, 0.08);
            fx.hearts(town.scene, mp.clone().setY(1.3), 2);
            stat('momo_water');
            stat('watered');
          } // 大喵浇的也算在暖暖的浇水次数里
          town.momoJob = null;
          town.momoCd = 1.6;
        }
      }
    }
  } else town.momoJob = null;
  const dx = bx - mp.x, dz = bz - mp.z, d = Math.hypot(dx, dz);
  if (d > 22) {
    mp.x = bx; mp.z = bz;
    m.targetMove = 0;
  } else if (d > 0.5) {
    const sp = Math.min(7.5, d * 3.2);
    mp.x += (dx / d) * sp * dt;
    mp.z += (dz / d) * sp * dt;
    m.root.rotation.y = angleLerp(m.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-10 * dt));
    m.targetMove = clamp(sp / 4);
  } else {
    m.targetMove = 0;
    m.root.rotation.y = angleLerp(m.root.rotation.y, Math.atan2(town.pos.x - mp.x, town.pos.z - mp.z), 1 - Math.exp(-4 * dt));
  }
  mp.y = town.yardHeightAt(mp.x, mp.z);
  m.update(dt);
}
