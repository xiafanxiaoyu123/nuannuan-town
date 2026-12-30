import { THREE, cyl, glow, group, mat } from '../core/kit.js';
import { TAU, bake, board, fieldLamp, lifeRing, oval, rod } from './coast-kit.js';
import { makeCoastBird } from './coast-birds.js';

const TEAK = '#885639', NAVY = '#2c5962', BRASS = '#f0ad55', CREAM = '#fff4d3';
const FOOT = [2.584, 1.966, 1.347], MAST = -1.056;

export function makeWindDeck() {
  const root = group(), deck = group(), sail = makeSail();
  const birds = new Map();
  let bird, approach = 0, yaw = 0, foot = FOOT[1], targets = [];
  root.name = 'coast-winddeck';
  sail.root.userData.noMerge = true;
  addDeck(deck);
  addMast(deck);
  root.add(bake(deck), sail.root);

  function summon(id) {
    if (bird) bird.root.visible = false;
    if (!birds.has(id)) {
      const next = makeCoastBird(id);
      next.root.userData.noMerge = true;
      birds.set(id, next);
      root.add(next.root);
    }
    bird = birds.get(id);
    bird.root.visible = true;
    targets = [{ id, pivot: bird.root, marker: bird.root }];
    approach = 0;
  }

  function frame({ angle = 0, trim = 1, match, dt = 1 / 30, active = 'gull', flash }, { t, pulse, calm }) {
    // 本地 +X 指向南，起始帆尖朝北。正北和西北之间走最短一格，不能绕一整圈。
    const heading = Math.PI - angle * TAU / 8;
    const delta = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
    yaw = calm ? heading : THREE.MathUtils.damp(yaw, yaw + delta, 10, dt);
    const target = FOOT[trim] ?? FOOT[1];
    foot = calm ? target : THREE.MathUtils.damp(foot, target, 9, dt);
    sail.pose(yaw, foot, t, match);
    const id = active || 'gull';
    if (targets[0]?.id !== id) summon(id);
    bird.root.visible = true;
    approach = calm ? Number(!!match) : THREE.MathUtils.damp(approach, Number(!!match), 4.8, dt);
    const sweep = t * .712, roll = Math.sin(sweep);
    // 斜向迎着观察者飞，远处也落在海面中央，不会藏进右侧的手绘册。
    const x = 1.319 + .561 * roll - 3.743 * (1 - approach);
    const y = 3.101 + .222 * Math.sin(t * 1.623) + .23 * (1 - approach);
    const z = -8.4 + 8.53 * approach + .303 * Math.cos(sweep);
    bird.root.position.set(x, y, z);
    bird.root.scale.setScalar(.456 + .478 * approach);
    bird.root.rotation.y = -.173 + .55 * Math.cos(sweep);
    bird.fly(t, -.167 + roll * .264, flash === id && !calm ? pulse : 0);
  }

  function leave() {
    if (bird) bird.root.visible = false;
    targets = [];
    approach = 0;
  }

  function idle(t, night, nearby) {
    yaw = -.32 + .094 * Math.sin(t * .664);
    foot = FOOT[2];
    sail.pose(yaw, foot, t, false);
    if (!nearby) {
      if (bird) bird.root.visible = false;
      return;
    }
    if (targets[0]?.id !== 'gull') summon('gull');
    const phase = t * .634, c = Math.cos(phase), s = Math.sin(phase);
    bird.root.visible = true;
    bird.root.scale.setScalar(.606);
    bird.root.position.set(1.052 + c * 1.122, 2.261 + .143 * Math.cos(phase * 2), -2.589 - s * .864);
    bird.root.rotation.y = Math.atan2(.864 * c, -1.122 * s);
    bird.fly(t, .316, 0);
  }
  idle(0);
  return { root, idle, frame, leave, targets: () => targets };
}

function addDeck(g) {
  g.add(board(TEAK, 0, .162, 0, 4.676, .283, 4.146));
  for (let i = -6; i <= 6; i++) {
    const color = ['#dfac7b', '#e2b888', '#e6ba86', '#d69f6b'][Math.abs(i) % 4];
    g.add(board(color, i * .371, .329, 0, .36, .106, 4.306));
    for (const z of [-1.95, 1.95]) g.add(oval('#84674e', i * .371, .382, z, .03, .016, .03));
  }
  const lamp = glow('#ffe19a', '#ffe182', .31, 1.45);
  for (const x of [-2.21, 2.21]) {
    for (const z of [-1.911, 0, 1.911]) {
      g.add(rod(TEAK, .13, [x, .29, z], [x, 1.22, z]),
        rod(NAVY, .139, [x, .998, z], [x, 1.246, z]),
        rod(CREAM, .144, [x, 1.089, z], [x, 1.167, z]));
      if (z !== 0) g.add(fieldLamp(x, 1.19, z, .157, lamp));
    }
    for (const dir of [-1, 1]) {
      const lower = [x, .876, dir * .962];
      g.add(rod(CREAM, .036, [x, 1.082, 0], lower),
        rod(CREAM, .036, lower, [x, 1.082, dir * 1.911]));
    }
  }
  for (const [y, z, w] of [[.26, 2.236, 2.49], [.101, 2.513, 2.742]]) {
    g.add(board('#b8794a', .627, y - .044, z, w, .155, .435),
      board('#f4cc92', .627, y + .047, z, w, .039, .435));
  }
  const buoy = lifeRing(.324);
  buoy.position.set(-1.949, .816, 1.56);
  buoy.rotation.y = .87;
  g.add(buoy);
  const compass = group(.821, .387, .383);
  compass.add(cyl(.948, .951, .012, NAVY, 0, 0, 0, { cast: false, receive: false, seg: 32 }),
    cyl(.869, .87, .014, '#e8d8ae', 0, .007, 0, { cast: false, receive: false, seg: 32 }));
  for (let i = 0; i < 8; i++) {
    const ray = group(), len = i % 2 ? .463 : .711;
    ray.rotation.y = i * Math.PI / 4;
    ray.add(oval(i === 6 ? '#da5a4c' : NAVY, 0, .021, .521 * len, .091, .013, .476 * len));
    compass.add(ray);
  }
  compass.add(oval(BRASS, 0, .04, 0, .176, .05, .176));
  g.add(compass);
}

function addMast(g) {
  const mast = group(MAST, 0, 0);
  mast.add(rod(TEAK, .111, [0, .383, 0], [0, 4.102, 0]),
    rod(NAVY, .187, [0, .383, 0], [0, .877, 0]),
    rod(BRASS, .201, [0, .677, 0], [0, .747, 0]),
    rod(BRASS, .142, [0, 3.863, 0], [0, 4.116, 0]),
    oval('#edbd60', 0, 4.214, 0, .156, .153, .156));
  mast.add(rod(BRASS, .142, [0, 1.031, 0], [0, 1.184, 0]),
    rod(NAVY, .152, [0, 1.17, 0], [0, 1.217, 0]));
  g.add(mast);
}

function sailPrint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffefc4';
  ctx.fillRect(0, 0, 512, 512);
  for (const [y, h, color] of [[0, 94, '#db5147'], [94, 35, '#ff9161'], [356, 88, '#4fbbb0'], [444, 69, '#236c7b']]) {
    ctx.fillStyle = color;
    ctx.fillRect(0, y, 512, h);
  }
  ctx.fillStyle = '#ef8050';
  ctx.beginPath();
  ctx.ellipse(126, 249, 79, 57, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#285365';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(66, 258);
  ctx.quadraticCurveTo(115, 258, 136, 282);
  ctx.quadraticCurveTo(160, 241, 215, 235);
  ctx.stroke();
  ctx.strokeStyle = '#ffe9b2';
  ctx.lineWidth = 4;
  ctx.setLineDash([11, 6]);
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(13, 496);
  ctx.lineTo(488, 496);
  ctx.lineTo(0, -4);
  ctx.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeSail() {
  // 经纬网两条直边固定在帆桁与桅杆上。收帆时下缘上提，展开面积与受风鼓起量一起变化。
  const cloth = new THREE.PlaneGeometry(1, 1, 10, 20);
  const { uv, position } = cloth.attributes, grid = uv.clone();
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, grid.getX(i) * (1 - grid.getY(i) * .986));
  }
  position.setUsage(THREE.DynamicDrawUsage);
  const fabric = new THREE.Mesh(cloth, mat('#ffffff', { side: THREE.DoubleSide, map: sailPrint() }));
  // 帆的几何边界每帧变化。保守包围球覆盖满帆和半帆，避免转到屏边时被裁掉。
  cloth.boundingSphere = new THREE.Sphere(new THREE.Vector3(.985, 2.421, 0), 2.031);
  const root = group(MAST, 0, 0), boom = group();
  root.name = 'coast-sail';
  boom.name = 'coast-boom';
  fabric.name = 'coast-cloth';
  boom.add(rod(BRASS, .074, [0, 0, 0], [1.98, 0, 0]),
    rod(NAVY, .081, [1.64, 0, 0], [1.89, 0, 0]),
    oval('#e2533d', 2.03, 0, 0, .136, .098, .098));
  const vane = group(0, 3.998, 0);
  vane.add(rod('#ffe696', .024, [-.622, 0, 0], [.656, 0, 0]),
    board('#db4846', -.424, 0, 0, .301, .201, .066));
  for (const z of [-.136, .136]) vane.add(rod('#da4e38', .07, [.461, 0, z], [.749, 0, 0]));
  // 帆架需要完整旋转，缆绳跟随桁端，避免扫过固定支索。满帆时桁底也高于居中的栏杆。
  const line = rod('#ddb980', .023, [0, 0, 0], [0, 1, 0]);
  root.add(fabric, bake(boom), bake(vane), line);
  function pose(yaw, foot, time, filled) {
    root.rotation.y = yaw;
    const len = 1.147 + (FOOT[0] - foot) * .607;
    boom.scale.x = len / 1.9;
    boom.position.y = foot;
    const run = len * 1.054, up = 3.917 - foot;
    line.position.set(run * .5, foot + up * .5, 0);
    line.rotation.z = Math.atan2(run, up);
    line.scale.y = Math.hypot(run, up);
    const lift = (filled ? .292 : .148) * (len / 1.9);
    for (let i = 0; i < grid.count; i++) {
      const u = grid.getX(i), v = grid.getY(i);
      const bow = Math.sin(Math.PI * v), wind = Math.sin(.4 + time * 2.95 + 5 * v - 2 * u);
      const crease = lift * bow * (Math.sin(u * 2.199) + wind * u * .506);
      position.setXYZ(i, .091 + (len - .091) * u * (1 - .986 * v), foot + (3.783 - foot) * v, crease);
    }
    position.needsUpdate = true;
    cloth.computeVertexNormals();
  }
  return { root, pose };
}
