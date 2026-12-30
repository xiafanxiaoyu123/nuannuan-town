// 路边觅食、栈桥飞行和潮间带作息。更新只消费观察者位置与日照，不触碰玩家状态。
const TAU = Math.PI * 2;
const clamp = x => Math.min(1, Math.max(0, x));
const ease = x => { const k = clamp(x); return k * k * (3 - 2 * k); };
const separation = (x, z, point) => Math.hypot(x - point.x, z - point.z);
const face = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

// 经过踏石时，麻雀避到路边草坪。海鸥沿各自一侧绕开船帆，不飞穿桥上玩家。
export const WILDLIFE_SITES = Object.freeze([
  { id: 'path-a', species: 'sparrow', start: [-17.73, .044, -5.34], end: [-14.87, 0, -2.98], back: [-20.16, .05, -2.63], side: 1, size: 1.06 },
  { id: 'path-b', species: 'sparrow', start: [-16.99, .044, -5.43], end: [-14.10, 0, -2.56], back: [-20.38, .05, -1.91], side: -1, size: .94 },
  { id: 'path-c', species: 'sparrow', start: [-16.25, .044, -5.74], end: [-13.38, 0, -2.31], back: [-19.66, .05, -2.12], side: 1, size: .83, extra: true },
  { id: 'cafe-a', species: 'sparrow', start: [-4.6, .05, -9.52], end: [-2.06, .05, -9.39], back: [-7.55, .05, -8.88], side: 1, size: 1.0 },
  { id: 'cafe-b', species: 'sparrow', start: [-4, .05, -9.04], end: [-1.39, .05, -8.85], back: [-7.15, .05, -9.41], side: -1, size: .83, extra: true },
  { id: 'dock-west', species: 'gull', start: [4.9, .83, 20.5], end: [4.9, .83, 26.6], side: -1, size: 1.28 },
  { id: 'dock-east', species: 'gull', start: [7.1, .83, 26.6], end: [7.1, .83, 20.5], side: 1, size: 1.16 },
  { id: 'sand-west', species: 'crab', start: [1.86, -.52, 22.07], end: [.17, -.52, 22.07], side: -1, size: 1.18 },
  { id: 'sand-east', species: 'crab', start: [10.1, -.52, 22.09], end: [12.36, -.52, 22.09], side: 1, size: .98, extra: true },
  { id: 'shoal-a', species: 'fish', start: [3.09, -.72, 24.6], side: 1, size: 1.12 },
  { id: 'shoal-b', species: 'fish', start: [2.42, -.72, 25.48], side: -1, size: .90, extra: true },
  { id: 'shoal-c', species: 'fish', start: [8.57, -.72, 27.55], side: 1, size: 1 },
]);

export function createWildlife() {
  return WILDLIFE_SITES.map((site, i) => ({
    site, x: site.start[0], y: site.start[1], z: site.start[2], yaw: -site.side * 1.07,
    start: site.start, landing: null, phase: i * 2.173, time: 0, wait: 0,
    size: site.size, state: 'idle', active: false, warm: false, bank: 0, pitch: 0,
    lift: 0, tilt: 0, wing: 0, spread: 0, hop: 0, motion: 0, wave: 0, splash: 0, splashX: 0, splashZ: 0,
  }));
}

function availability(species, env) {
  if (species === 'sparrow') return 1 - ease((env.night - .34) / .48);
  if (species !== 'crab') return 1;
  // 潮落时出洞，冬天只在晚霞最亮时露面。
  const start = env.winter ? .62 : .52, end = env.winter ? .73 : .84;
  return ease((env.clock - start) / .045) * (1 - ease((env.clock - end) / .05));
}

function beginFlight(bird, env, gull) {
  const { start, end, back } = bird.site;
  let target = bird.start === start ? end : start;
  if (!gull && separation(target[0], target[2], env) < 1.75) {
    target = bird.start === back ? end : back;
  } else if (!gull && bird.start === start && env.x > bird.x) {
    target = back;
  }
  const length = Math.hypot(target[0] - bird.x, target[2] - bird.z);
  bird.landing = target;
  bird.motion = 0;
  bird.wait = (gull ? 2.73 : .37 + length * .186) * (env.quiet ? 1.25 : 1);
}

function fly(bird, dt, gull, env) {
  const start = bird.start, end = bird.landing;
  const u = bird.motion = clamp(bird.motion + dt / bird.wait);
  const arc = 4 * u * (1 - u), turn = (gull ? 1.75 : .42) * bird.site.side;
  const dx = end[0] - start[0], dz = end[2] - start[2];
  const direction = 4 * (1 - 2 * u) * turn;
  const speed = gull ? 2.65 : 5.35;
  bird.state = 'flight';
  bird.x = start[0] + dx * u + (gull ? turn * arc : 0);
  bird.z = start[2] + dz * u + (gull ? 0 : turn * arc);
  bird.yaw = Math.atan2(dx + (gull ? direction : 0), dz + (gull ? 0 : direction));
  bird.lift = (gull ? 2.15 : 1.63) * arc;
  bird.y = start[1] + (end[1] - start[1]) * u + bird.lift;
  bird.spread = ease(u * 9) * ease((1 - u) * 8);
  const flap = env.quiet ? .15 : gull && u > .29 && u < .72 ? .09 : .77;
  bird.wing = .24 + Math.sin(bird.time * TAU * speed) * flap;
  bird.pitch = (u - .5) * .72;
  bird.bank = turn * arc * .19 * Math.sign(dz || 1);
  bird.tilt = bird.hop = 0;
  if (u < 1) return;
  bird.start = end; bird.landing = null; bird.wait = .55;
  bird.spread = bird.bank = bird.pitch = 0;
}

function perch(bird, dt, env) {
  const gull = bird.site.species === 'gull';
  if (bird.landing) { fly(bird, dt, gull, env); return; }
  const anchor = bird.start, x = anchor[0], z = anchor[2], dist = separation(x, z, env);
  const sleep = env.night > .76;
  const looking = dist < (gull ? 5.2 : 4.4) && (env.photo || env.still > 1.1);
  bird.wait -= dt;
  const crowded = dist < (gull ? 1.3 : .7) || env.occupied?.(x, z);
  const alarm = env.moving && dist < (gull ? 2.32 : 1.68);
  const returnHome = anchor !== bird.site.start && dist > 5.1 &&
    separation(bird.site.start[0], bird.site.start[2], env) > 3.7;
  if (bird.wait <= 0 && (crowded || (!env.photo && alarm) || returnHome)) {
    beginFlight(bird, env, gull); fly(bird, dt, gull, env); return;
  }
  const beat = bird.time * (gull ? 2.3 : 3.8) + bird.phase;
  const bob = env.quiet ? .16 : 1;
  const peck = !looking && !sleep && !gull ? Math.pow(Math.max(0, Math.sin(beat)), 5) : 0;
  const hop = !sleep && !gull ? Math.max(0, Math.sin(beat * .71) - .49) * .22 * bob : 0;
  bird.state = sleep && !looking ? 'roost' : looking ? 'watch' : gull ? 'perch' : 'feed';
  const facing = looking ? Math.atan2((env.photo ? env.cameraX : env.x) - x, (env.photo ? env.cameraZ : env.z) - z) :
    -bird.site.side * 1.3 + Math.sin(beat * .31) * .6;
  bird.yaw = face(bird.yaw, facing, Math.min(1, dt * 6));
  bird.hop = hop;
  bird.x = x + (gull ? 0 : .066 * Math.sin(beat * .71));
  bird.y = anchor[1] + hop; bird.z = z;
  bird.pitch = peck * .34;
  bird.tilt = looking ? .27 * Math.sin(beat * .6) : .06 * Math.sin(beat);
  bird.spread = looking && env.photo && gull ? .08 + .47 * ease(.5 + .5 * Math.sin(beat)) * bob : 0;
  bird.wing = .32;
}

function scuttle(crab, dt, env) {
  const { start, end, side } = crab.site;
  const dist = separation(crab.x, crab.z, env), beat = crab.time * 1.47 + crab.phase;
  const near = dist < 5 && (env.photo || env.still > 1.1);
  const flee = dist < 2.7 && env.moving;
  const progress = near ? .2 : flee ? 1 : .49 + .45 * Math.sin(beat * .7);
  const target = start[0] + (end[0] - start[0]) * progress;
  const speed = (flee ? 1.7 : .62) * (env.quiet ? .6 : 1);
  crab.state = flee ? 'scuttle' : near ? 'wave' : 'forage';
  crab.motion = Math.min(1, Math.abs(target - crab.x) * 5);
  crab.x += Math.max(-speed * dt, Math.min(speed * dt, target - crab.x));
  crab.z = start[2] + .12 * Math.cos(beat);
  crab.y = start[1];
  const toward = near ? Math.atan2((env.photo ? env.cameraX : env.x) - crab.x, (env.photo ? env.cameraZ : env.z) - crab.z) :
    Math.PI + side * .4;
  crab.yaw = face(crab.yaw, toward, Math.min(1, dt * 5));
  crab.wave = near ? .72 + .28 * Math.sin(beat * 2.4) : .13 * (1 + Math.sin(beat));
}

function swim(fish, dt, env) {
  const { start, side } = fish.site;
  const angle = fish.time * .98 + fish.phase;
  const near = separation(start[0], start[2], env) < 6;
  fish.wait = near && (!env.moving || env.photo) ? fish.wait + dt : 0;
  fish.motion = Math.max(0, fish.motion - dt);
  const watch = env.photo ? .72 : 2.8;
  if (!fish.motion && near && fish.wait > watch + (fish.phase % 1) * 1.55) {
    fish.motion = 1.35; fish.wait = 0;
  }
  const u = clamp((1.35 - fish.motion) / .94);
  const lift = fish.motion ? 4 * u * (1 - u) : 0;
  fish.state = !fish.motion ? 'swim' : u < 1 ? 'leap' : 'splash';
  fish.x = start[0] + Math.cos(angle) * .73;
  fish.z = start[2] + Math.sin(angle) * side * .82;
  fish.yaw = Math.atan2(-Math.sin(angle) * .73, Math.cos(angle) * side * .82);
  fish.lift = lift * (env.quiet ? .32 : .91);
  fish.y = start[1] - .034 + Math.sin(angle * 2.3) * .031 + fish.lift;
  fish.pitch = lift > 0 ? (u - .5) * 1.75 : .14 * Math.cos(angle * 3.6);
  // 入水点留在水面，落水后鱼继续向前游。
  if (fish.state === 'splash' && !fish.splash) { fish.splashX = fish.x; fish.splashZ = fish.z; }
  fish.splash = fish.motion > 0 && fish.motion < .41 ? fish.motion / .41 : 0;
}

export function stepWildlife(actors, dt, env) {
  for (const actor of actors) {
    const { site } = actor;
    const visible = !env.low || !site.extra;
    const strength = visible ? availability(site.species, env) : 0;
    const distance = Math.min(separation(site.start[0], site.start[2], env), separation(actor.x, actor.z, env));
    const opacity = strength * (1 - ease((distance - (env.low ? 9 : 14)) / 4));
    actor.active = opacity > .015;
    if (!actor.active) continue;
    actor.size = site.size * opacity * (env.winter && site.species === 'sparrow' ? 1.10 : 1);
    actor.warm = env.winter;
    actor.time += dt;
    if (site.species === 'fish') swim(actor, dt, env);
    else if (site.species === 'crab') scuttle(actor, dt, env);
    else perch(actor, dt, env);
  }
}
