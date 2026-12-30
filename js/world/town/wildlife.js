// 沿途观察即可触发，没有交互碰撞、拾取、存档或音频计时器。
import { app } from '../../core/app.js';
import { S } from '../../core/state.js';
import { createWildlife, stepWildlife } from '../../shared/town-wildlife.js';
import { createWildlifeModels } from '../../models/town-wildlife.js';

function near(root, x, z) {
  return root?.visible && Math.abs(x - root.position.x) < .54 && Math.abs(z - root.position.z) < .54;
}

function occupied(town, x, z) {
  if (near(town.momo?.root, x, z)) return true;
  for (const resident of town.npcs || []) if (near(resident.ch?.root, x, z)) return true;
  return false;
}

export function installWildlife(town) {
  if (town.wildlife) return town.wildlife;
  const models = createWildlifeModels(), actors = createWildlife();
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const env = { x: 0, z: 0, still: 0, occupied: (x, z) => occupied(town, x, z) };
  let elapsed = 0, budget = 0, enabled = false, closed = false;
  const update = dt => {
    if (closed) return;
    // 手持相机也占用 cine。其它剧情特写须保持原来的场面调度。
    const active = town.zone === 'town' && town.active && (town.photoOn || (!town.cine && town.camMode === 'play'));
    if (!active) {
      if (enabled) { enabled = false; budget = elapsed = 0; models.clear(); }
      return;
    }
    const low = S.settings?.quality === 'low' || app.quality === 'low' || (app.mobile && app.quality !== 'high');
    const interval = low ? 1 / 24 : 1 / 45;
    const step = Math.min(.1, Math.max(0, dt));
    elapsed += step;
    budget += step;
    if (enabled && env.low === low && env.photo === !!town.photoOn && budget < interval && dt > 0) return;
    budget %= interval;
    const { x, z } = town.pos;
    const distance = Math.hypot(x - env.x, z - env.z);
    const moved = enabled && distance < 2.8 && distance > .018;
    env.still = !enabled || distance > .018 ? 0 : env.still + elapsed;
    env.x = x; env.z = z; env.moving = moved;
    env.cameraX = town.camera.position.x; env.cameraZ = town.camera.position.z;
    env.night = town.night; env.clock = S.clock; env.low = low;
    env.photo = !!town.photoOn; env.winter = town.seasons.current === 'winter';
    env.quiet = !!reduce?.matches;
    stepWildlife(actors, elapsed, env);
    models.draw(actors);
    elapsed = 0; enabled = true;
  };
  const stats = () => ({
    ...models.stats(), active: enabled, low: env.low || false, quiet: env.quiet, still: env.still,
    nearby: enabled ? actors.filter(a => a.active).map(a => ({
      id: a.site.id, species: a.site.species, state: a.state, x: a.x, y: a.y, z: a.z,
      wing: a.wing, wave: a.wave, lift: a.lift, wet: a.splash, winter: a.warm, size: a.size,
    })) : [],
  });
  const dispose = () => {
    if (closed) return;
    enabled = false; closed = true;
    models.group.removeEventListener('removed', dispose);
    models.dispose();
    if (town.wildlife === api) delete town.wildlife;
  };
  const api = { update, stats, dispose };
  models.group.addEventListener('removed', dispose);
  town.scene.add(models.group);
  town.wildlife = api;
  return api;
}
