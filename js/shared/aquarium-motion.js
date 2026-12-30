// 水馆游姿以有效取景框的比例定位。鱼的位置由速度逐步逼近目标，观察只认已经抵达的鱼。
import { aquariumGoal } from './aquarium.js';
import { FISH } from './fish-catalog.js';

const SPECIES = new Map(FISH.map(f => [f.id, f]));
const TEMPO = { smooth: .29, sink: .24, float: .26, dart: .46, mixed: .34 };
const HOME = [
  [[.5, .47]],
  [[.32, .41], [.68, .59]],
  [[.26, .4], [.52, .65], [.75, .35]],
  [[.2, .48], [.43, .29], [.58, .69], [.8, .44]],
];
const GATHER = [
  [[0, 0]],
  [[-.57, -.16], [.57, .17]],
  [[-.65, -.15], [0, .39], [.65, -.2]],
  [[-.54, -.36], [.54, -.36], [-.54, .36], [.54, .36]],
];
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const approach = (x, y, rate, dt) => x + (y - x) * (1 - Math.exp(-dt * rate));

export function aquariumSwimmers(ids, low) {
  if (!ids.length) return [];
  const extra = low ? (ids.length < 3 ? 1 : 0) : ids.length < 3 ? 2 : 1;
  const result = [];
  for (let i = 0; i < ids.length + extra; i++) {
    const index = i % ids.length, id = ids[index], species = SPECIES.get(id);
    const [u, v] = HOME[ids.length - 1][index];
    result.push({
      id, index, companion: i >= ids.length, order: i, phase: i * 2.26 + .42,
      tempo: TEMPO[species.ai], depth: species.ai === 'sink' ? .045 : species.ai === 'float' ? -.04 : 0,
      u, v, z: 0, length: 0, yaw: index % 2 ? -3 : -.13, pitch: 0,
      tail: 0, effort: 0, feeding: false, attracted: false, direction: index % 2 ? -1 : 1,
    });
  }
  return result;
}

export function aquariumSignal(rect, x, y, feeding) {
  const u = (x - rect.left) / rect.width, v = (y - rect.top) / rect.height;
  if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
  return { u, v, feeding, age: 0, duration: feeding ? 9 : 7 };
}

function rendezvous(fish, signal, count, zone, radius, t) {
  const slot = GATHER[count - 1][fish.index];
  const drift = fish.phase + t * (signal.feeding ? 2.5 : .86);
  const side = fish.order % 2 ? 1 : -1;
  const dx = fish.companion ? side * 1.19 : slot[0];
  const dy = fish.companion ? -.5 * side : slot[1];
  const x = signal.u + (dx + Math.sin(drift) * .058) * radius / zone.width;
  const fall = signal.feeding ? .08 * Math.sin(signal.age * 2.1) : 0;
  const y = signal.v + (dy + fall + Math.cos(drift) * .058) * radius / zone.height;
  return [clamp(x, .07, .93), clamp(y, .1, .9), (dx > 0 ? -1 : 1)];
}

function stroll(fish, count, focused, t) {
  const [u, v] = HOME[count - 1][fish.index];
  const cycle = fish.phase + t * fish.tempo, side = fish.order % 2 ? 1 : -1;
  const bob = .068 * Math.cos(cycle * 1.95) + .021 * Math.sin(cycle * 4.7);
  if (focused) return [.49 + .079 * Math.sin(cycle), .48 + bob, Math.cos(cycle)];
  if (fish.companion) {
    const toward = count === 1 ? side : -side;
    const center = count === 1 ? .5 : count === 2 ? (side < 0 ? .61 : .35) : .49;
    const offset = count === 1 ? toward * .21 : .089*Math.sin(cycle*.73);
    return [center + offset + .042*Math.sin(cycle), .48 + .235 * side + .69*bob, Math.cos(cycle)];
  }
  const reach = count === 1 ? .174 : count >= 3 ? .061 : .094;
  return [u + reach * Math.sin(cycle), v + bob + fish.depth, Math.cos(cycle)];
}

function swim(fish, dt, context, radius) {
  const { rect, signal, focus, count, quiet, time } = context;
  const focused = !fish.companion && fish.id === focus;
  const t = quiet ? time * .5 : time;
  const aim = signal ? rendezvous(fish, signal, count, rect, radius, t) : stroll(fish, count, focused, t);
  if (!signal && focus && !focused) {
    aim[0] = (aim[0] < .5 ? .105 : .66) + aim[0] * .23;
    aim[1] = .18 + .64 * aim[1];
  }
  const dx = aim[0] - fish.u, dy = aim[1] - fish.v;
  const distance = Math.hypot(dx * rect.width, dy * rect.height);
  const cruising = distance > radius * .53;
  const rate = signal ? 2.2 + fish.tempo : 1.65;
  const movement = dt === 0 ? (fish.length ? 0 : 1) : 1 - Math.exp(-rate * dt);
  fish.u += dx * movement; fish.v += dy * movement;
  const remaining = Math.max(0, distance * (1 - movement));
  const arrived = signal && signal.age > .28 && remaining < radius * .32;
  fish.feeding = !!(arrived && signal.feeding && signal.age > .68);
  fish.attracted = !!(arrived && !signal.feeding);
  const facing = cruising ? dx * rect.width / Math.max(1, distance) : aim[2];
  if (Math.abs(facing) > .13) fish.direction = Math.sign(facing);
  const turn = fish.direction < 0 ? -Math.PI + .19 : -.19;
  const rhythm = fish.phase + t * 1.96;
  const nose = cruising ? clamp(-dy * rect.height / (Math.abs(dx) * rect.width + 1), -.48, .48) :
    fish.feeding ? -.14 + .14 * Math.sin(3.9 * rhythm) : Math.cos(rhythm) * .07;
  fish.yaw = approach(fish.yaw, turn + .11 * Math.sin(rhythm * .72), 4.65, dt);
  fish.pitch = approach(fish.pitch, nose, 6, dt);
  fish.effort = approach(fish.effort, cruising ? 1 : fish.feeding ? .53 : .12, 3, dt);
  fish.tail += dt * (quiet ? .52 : 1) * (3.65 + fish.tempo * 5.4 + fish.effort * 4.75);
  const depth = fish.companion ? -1.38 : focused ? 1.83 : .45 - .28 * (fish.index % 3);
  fish.z = approach(fish.z, depth + Math.sin(rhythm * .49) * .21, 3.1, dt);
  const free = focused ? .69 : focus ? .24 : count === 1 ? .48 : count === 2 ? .43 : .33;
  const near = count === 1 ? 1.35 : count === 2 ? 1.08 : .92;
  const cap = focused ? .52 : count >= 3 ? .244 : .29;
  const length = signal ? radius * near : Math.min(rect.width * cap, rect.height * free);
  const size = length * (fish.companion ? .48 : 1);
  fish.length = fish.length ? approach(fish.length, size, 3.4, dt) : size;
}

function separate(actors, rect, dt) {
  for (let i=1;i<actors.length;i++) {
    const a=actors[i];
    for (let j=0;j<i;j++) {
      const b=actors[j];
      const dx=(a.u-b.u)*rect.width, dy=(a.v-b.v)*rect.height*1.83;
      const distance=Math.hypot(dx,dy), clearance=(a.length+b.length)*.522;
      if (distance>=clearance) continue;
      const adjust=(clearance-distance)*Math.min(1,dt*8.8)/Math.max(.01,distance);
      const count=a.companion ? 1 : .5;
      a.u=clamp(a.u+dx*adjust*count/rect.width,.079,.921);
      a.v=clamp(a.v+dy*adjust*count/rect.height/1.83,.13,.87);
      b.u-=dx*adjust*(1-count)/rect.width;
      b.v-=dy*adjust*(1-count)/rect.height/1.83;
    }
  }
}

export function stepAquarium(actors, dt, context) {
  const signal = context.signal;
  context.time += dt;
  if (signal && (signal.age += dt) >= signal.duration) context.signal = null;
  const radius = aquariumGoal({ spot: [.5, .5] }, context.rect).radius;
  for (const fish of actors) swim(fish, dt, context, radius);
  if (!context.signal) separate(actors,context.rect,dt);
  return radius;
}
