// 船夫视角的水面和舷板。纹理只在进场时绘制，随本局 Mesh 一起释放。
import { THREE, box, cbox, cyl, torus, sph, group, mergeStatic } from '../core/kit.js';
import { DECK_HOLD_INFO } from '../shared/fish-deck.js';

export const DECK_Y = 0.5;

function surface(width, depth, elevation, z, draw, basic = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round(1024 * depth / width);
  draw(canvas.getContext('2d'), canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const paint = basic ? new THREE.MeshBasicMaterial({ map }) : new THREE.MeshLambertMaterial({ map });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), paint);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, elevation, z);
  plane.receiveShadow = !basic;
  return plane;
}

// 固定笔触位置，避免装饰消耗本局玩法的随机序列。
function fraction(i, seed) {
  const n = Math.sin(i * 17.37 + seed * 51.31) * 13424.23;
  return n - Math.floor(n);
}

function lagoon(ctx, w, h) {
  const depth = ctx.createLinearGradient(0, 0, 0, h);
  depth.addColorStop(0, '#42b2d2');
  depth.addColorStop(.36, '#50d6d1');
  depth.addColorStop(.62, '#1598bc');
  depth.addColorStop(1, '#18547e');
  ctx.fillStyle = depth;
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round';
  for (let i = 0; i < 400; i++) {
    const x = fraction(i, 1) * w, y = fraction(i, 2) * h;
    const size = 4 + fraction(i, 4) * 28;
    ctx.lineWidth = 1 + fraction(i, 3) * 4;
    ctx.strokeStyle = ['#edffff77', '#78dbf173', '#047ea535', '#fff4d85c'][i % 4];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + size * .3, y + 4, x + size * .6, y - 4, x + size, y);
    ctx.stroke();
    if (i % 9) continue;
    ctx.fillStyle = '#fff9d6e6';
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    for (const [a,b] of [[1, -1], [5, 0], [1, 1], [0, 7], [-1, 1], [-5, 0], [-1, -1]]) ctx.lineTo(x + a, y + b);
    ctx.fill();
  }
}

function planks(ctx, w, h) {
  const plank = w / 12;
  ctx.fillStyle = '#985731';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) {
    const x = i * plank;
    ctx.fillStyle = ['#e6a966', '#efb574', '#efb978', '#eeb06a'][i % 4];
    ctx.fillRect(x, 0, plank - 2.2, h);
    ctx.fillStyle = '#ffda98';
    ctx.fillRect(x, 0, 2.4, h);
    for (let j = 0; j < 20; j++) {
      const n = i * 20 + j;
      const a = x + 10 + fraction(n, 1) * (plank - 20), b = fraction(n, 2) * h;
      ctx.strokeStyle = j % 3 ? '#a8603b31' : '#fff5b84d';
      ctx.lineWidth = 1 + fraction(n, 4) * 2;
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.bezierCurveTo(a - 5, b + 24, a + 7, b + 51, a, b + 80);
      ctx.stroke();
    }
    for (const y of [46, h - 46]) {
      ctx.fillStyle = '#a86445';
      ctx.beginPath(); ctx.arc(x + plank / 2, y, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 船舷与鱼舱下的接触阴影，在关闭实时阴影的手机上也可见。
  for (const [x,y,rx,ry] of [[.175,.3,.15,.24],[.825,.3,.15,.24],[.5,.525,.22,.19],[.88,.82,.09,.13],[.12,.82,.09,.13]]) {
    ctx.save();
    ctx.translate(x*w, y*h);
    ctx.scale(rx*w, ry*h);
    const shade = ctx.createRadialGradient(0,0,.42,0,0,1);
    shade.addColorStop(0, '#6a34197a');
    shade.addColorStop(1, '#6a341900');
    ctx.fillStyle = shade;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  const edge = ctx.createLinearGradient(0,0,0,h);
  edge.addColorStop(0, '#7c431b88');
  edge.addColorStop(.22, '#ffd08300');
  edge.addColorStop(1, '#ffeca520');
  ctx.fillStyle = edge;
  ctx.fillRect(0,0,w,h);
}

function lifebuoy(x, y, z) {
  const ring = group(x, y, z);
  ring.add(torus(.325, .094, '#fff4d9'));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const stripe = cbox(.19, .205, .204, '#f5624e', .325 * Math.cos(a), .325 * Math.sin(a), 0, { r: .065 });
    stripe.rotation.z = a;
    ring.add(stripe);
  }
  ring.rotation.set(-.93, 0, .56);
  return ring;
}

function bulwarks(root) {
  for (const side of [-1, 1]) {
    const z = -.64 + side * 2.24;
    root.add(box(8.24, .35, .18, '#f9ead0', 0, DECK_Y, z),
      box(8.3, .1, .27, '#369a9a', 0, DECK_Y + .34, z, { r: .035 }),
      box(8.26, .07, .05, '#e69553', 0, DECK_Y + .1, z + .09));
    root.add(box(.21, .29, 4.46, '#fff0cf', side * 4, DECK_Y, -.64),
      box(.27, .1, 4.47, '#3fa8a3', side * 4, DECK_Y + .28, -.64, { r: .035 }));
    for (const end of [-1, 1]) {
      const x = end * 3.98;
      root.add(cyl(.15, .15, .57, '#bb7042', x, DECK_Y, z),
        cyl(.17, .17, .085, '#ffe3a7', x, DECK_Y + .48, z));
    }
  }
  root.add(lifebuoy(3.06, .82, .71));
  const coil = group(-3.03, .57, .65);
  for (let i = 0; i < 4; i++) {
    const loop = torus(.17 + i * .077, .041, i % 2 ? '#fff2bc' : '#f3cf86', 0, .05, 0);
    loop.rotation.x = -Math.PI / 2;
    coil.add(loop);
  }
  coil.add(cyl(.102, .118, .34, '#845036'), cyl(.14, .14, .065, '#ffda8a', 0, .32, 0));
  root.add(coil);
}

function fishHold(info, x) {
  const tub = group(x, DECK_Y, -1.59), details = group();
  const live = info.id === 'live';
  const enamel = live ? '#329797' : '#5285ba';
  details.add(box(1.46, .52, 1.12, enamel, 0, 0, 0, { r: .115 }),
    box(1.52, .12, 1.18, '#fff3d4', 0, .435, 0, { r: .055 }),
    box(1.29, .045, .95, live ? '#43c6e6' : '#c1e8f7', 0, .53, 0, { r: .035 }),
    box(.48, .09, .12, '#ffce69', 0, .29, .59, { r: .04 }));
  for (let i = 0; i < 6; i++) {
    const px = -.46 + (i % 3) * .412 + fraction(i, 3) * .094;
    const pz = -.244 + Math.floor(i / 3) * .36 + fraction(i, 4) * .13;
    if (live) {
      const bubble = torus(.05 + .11 * fraction(i, 9), .014, '#d2ffff', px, .59, pz);
      bubble.rotation.x = -Math.PI / 2;
      details.add(bubble, sph(.038, '#f6ffff', px + .12, .6, pz - .11));
    } else {
      const ice = box(.31, .206, .3, i % 2 ? '#e9faff' : '#c6eeff', px, .52, pz, { r: .048 });
      ice.rotation.set(.23, i * .76, -.15);
      details.add(ice);
    }
  }
  mergeStatic(details, [], { bakeColors: true });
  const cargo = group();
  tub.add(details, cargo);
  return { tub, cargo };
}

export function buildDeck(scene) {
  scene.background = new THREE.Color('#46c3d4');
  const wood = group();
  wood.add(box(8.08, DECK_Y, 4.58, '#af603e', 0, 0, -.64, { r: .14 }));
  bulwarks(wood);
  mergeStatic(wood, [], { bakeColors: true });
  scene.add(surface(24, 22, -.06, 0, lagoon, true), wood, surface(7.96, 4.4, DECK_Y + .004, -.64, planks));
  const holds = {};
  DECK_HOLD_INFO.forEach((info, i) => {
    const { tub, cargo } = fishHold(info, i === 0 ? -2.58 : 2.58);
    scene.add(tub);
    holds[info.id] = cargo;
  });
  return holds;
}
