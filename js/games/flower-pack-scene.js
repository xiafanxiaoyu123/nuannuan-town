// 花艺台的纸样与压花垫只在进场绘制一次。花枝组独立保留，理花后直接移到托架。
import { THREE, cbox, cyl, group, mergeStatic, sph, textPlane, torus } from '../core/kit.js';
import { flowerModel } from '../models/items.js';
import { roomLights } from './common.js';

export const BENCH_Y = 1;
const TILT = -1.12;
const MODEL_T = { lily: 'daisy', hydrangea: 'bluebell', hyd: 'bluebell', sun: 'sunflower', lav: 'lavender' };

function pressedDaisy(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#fff3cd';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.ellipse(0, -r * .57, r * .29, r * .51, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * .32, 0, Math.PI * 2);
  ctx.fillStyle = '#fdb950';
  ctx.fill();
  ctx.restore();
}

function linen() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const paint = ctx.createLinearGradient(0, 0, 0, 768);
  paint.addColorStop(0, '#427a66');
  paint.addColorStop(.42, '#85be9a');
  paint.addColorStop(1, '#528772');
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffefce14';
  for (let n = 0; n < canvas.width; n += 40) {
    ctx.fillRect(n, 0, 20, canvas.height);
    ctx.fillRect(0, n, canvas.width, 20);
  }
  // 肉粉色封边加手缝虚线，中心亚麻垫与实际花束托位置一致。
  ctx.beginPath();
  ctx.roundRect(271, 189, 994, 423, 84);
  ctx.shadowColor = '#234339a8'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#de9373';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.roundRect(275, 185, 986, 419, 81);
  ctx.fillStyle = '#fff2cd'; ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d59d75'; ctx.setLineDash([11, 7]);
  ctx.beginPath(); ctx.roundRect(288, 197, 960, 393, 70); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ca946417';
  for (let i = 0; i < 54; i++) ctx.fillRect(320, 236 + i * 6, 885, 2);
  for (let i = 0; i < 21; i++) {
    const x = i * 78;
    pressedDaisy(ctx, x, 150 + 17 * Math.sin(i * 2), 8 + i % 4);
    pressedDaisy(ctx, x, 655 + 19 * Math.sin(i * 3), 9 + i % 5);
  }
  for (const x of [337, 1199]) {
    for (const y of [245, 543]) {
      ctx.fillStyle = '#8caf83';
      ctx.beginPath(); ctx.ellipse(x - 14, y - 10, 18, 7, .55, 0, 2 * Math.PI); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 18, y + 2, 18, 7, -.3, 0, 2 * Math.PI); ctx.fill();
      pressedDaisy(ctx, x, y, 17);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 5.7), new THREE.MeshLambertMaterial({ map }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = BENCH_Y;
  plane.receiveShadow = true;
  return plane;
}

function spool(x, z, color) {
  const reel = group(x, BENCH_Y, z);
  reel.add(cyl(.18, .18, .06, '#b57d4c'), cyl(.14, .14, .24, color, 0, .04),
    cyl(.18, .18, .04, '#f8c783', 0, .27), cyl(.055, .055, .02, '#73413e', 0, .3));
  return reel;
}

function tableSupplies() {
  const props = group();
  ['#e56a90', '#fcbb58', '#82b9ac'].forEach((color, i) => props.add(spool(2.02 + i * .45, -1.72, color)));
  for (const [i, color] of ['#98bcbb', '#ffa4aa', '#fff1ca'].entries()) {
    const roll = group(-2.32, BENCH_Y + .15, -.61 + i * .34);
    roll.rotation.z = Math.PI / 2;
    roll.add(cyl(.15, .15, .96, color, 0, -.48), cyl(.155, .155, .13, '#bd834d', 0, -.09),
      cyl(.08, .08, .98, '#bc8a60', 0, -.49));
    props.add(roll);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const leaf = sph(.13, i % 2 ? '#ffaa9d' : '#ee7083', side * (2.32 + i * .22), BENCH_Y + .04, .57 + Math.sin(i) * .42, { ry: i * 1.2 });
      leaf.scale.set(.46, .19, .8);
      props.add(leaf);
    }
  }
  mergeStatic(props, [], { bakeColors: true });
  return props;
}

function cushion() {
  const pad = group(-.76, BENCH_Y + .01, -.12);
  pad.add(cyl(.98, .99, .038, '#ce9f76'), cyl(.95, .95, .04, '#f1c5b7', 0, .018),
    cyl(.83, .83, .045, '#fff9e6', 0, .03));
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16;
    pad.add(cyl(.085, .085, .015, '#fff9e6', .83 * Math.sin(a), .046, .83 * Math.cos(a), { seg: 10, distant: true }));
  }
  mergeStatic(pad, [], { bakeColors: true });
  return pad;
}

export function buildFloristTable(game) {
  const sc = game.scene;
  roomLights(sc, { sun: 1.8 });
  sc.background = new THREE.Color('#648a71');
  sc.add(linen(), tableSupplies(), cushion());
  game.passWindow = group(-2.2, BENCH_Y, -1.75,
    cbox(1.33, .18, .71, '#b9744d', 0, .1, 0, { r: .07 }),
    cbox(1.2, .12, .56, '#f2bc8f', 0, .17, 0, { r: .06 }));
  sc.add(game.passWindow);
  game.holder = group(-.76, BENCH_Y + .3, .55);
  game.holder.rotation.x = TILT;
  game.bouquet = group();
  game.paper = group();
  game.ribbon = group(0, .16, .33);
  game.cardMesh = group(.4, .48, .46);
  game.cardMesh.rotation.z = -.25;
  game.holder.add(game.bouquet, game.paper, game.ribbon, game.cardMesh);
  game.stemTray = group(1.51, BENCH_Y + .22, .48);
  game.stemTray.rotation.x = TILT;
  sc.add(game.holder, game.stemTray);
  game.camera.position.set(0, 7.72, 3.15);
  game.camera.lookAt(0, BENCH_Y, 0);
}

function foliage(slot) {
  const stems = group();
  stems.add(cyl(.018, .026, 1.02, '#53874d', 0, -.14, 0, { seg: 6 }));
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    const leaf = sph(.12, i % 2 ? '#459777' : '#83bc70', side * .071, .34 + .116 * i, .018, { rz: -side * .82, seg: 10 });
    leaf.scale.set(.57, 1.43, .32);
    stems.add(leaf);
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * .105, y = i ? .88 : 1.02;
    stems.add(sph(.083, slot > 0 ? '#fff9dd' : '#ffcfbd', x, y, 0), sph(.033, '#ffb84e', x, y, .073));
  }
  return stems;
}

function mainStem(id) {
  const flower = flowerModel(id);
  flower.scale.setScalar(1.55);
  flower.add(cyl(.026, .026, .22, '#6aa766', 0, -.18, 0, { seg: 8 }));
  if (id === 'tulip') {
    for (const side of [-1, 1]) {
      const petal = sph(.14, side > 0 ? '#ff8a38' : '#ffad47', side * .083, .758, .096, { rz: -side * .55, seg: 12 });
      petal.scale.set(.66, 1.42, .56);
      const leaf = sph(.092, '#56ae72', side * .10, .39, .053, { rz: -side * .57, seg: 12 });
      leaf.scale.set(.74, 2.1, .55);
      flower.add(petal, leaf);
    }
  }
  if (id !== 'rose') return flower;
  for (let k = 0; k < 7; k++) {
    const a = k * Math.PI * 2 / 7;
    const petal = sph(.14, k % 2 ? '#ff527f' : '#ff7b9a', .16 * Math.sin(a), .76 + .145 * Math.cos(a), .09, { rz: -a, seg: 12 });
    petal.scale.set(.83, .94, .45);
    flower.add(petal);
  }
  // 中层花瓣交错内卷，近景和花田图标都能认出粉玫瑰。
  for (let k = 0; k < 5; k++) {
    const a = k * Math.PI * 2 / 5;
    const inner = sph(.122, k % 2 ? '#ff9caf' : '#ef3c61', .097 * Math.sin(a), .763 + .097 * Math.cos(a), .173 + .008 * k, { rz: -.72 - a, seg: 14 });
    inner.scale.set(1.08, .62, .48);
    flower.add(inner);
  }
  flower.add(sph(.087, '#d8255a', 0, .764, .199), sph(.049, '#ffa9be', -.012, .79, .244));
  return flower;
}

export function buildStem(stem, column) {
  const art = stem.kind === 'main' ? mainStem(MODEL_T[stem.t] || stem.t) : foliage(stem.slot);
  const pick = group(column, 0, 0, art);
  pick.scale.setScalar(.82);
  mergeStatic(pick, [], { bakeColors: true });
  return pick;
}

export function seatStem(game, index) {
  const item = game.stemEls[index], stem = game.stems[index];
  stem.placed = true;
  game.picked++;
  item.rotation.z = -stem.slot * .42;
  item.position.set(stem.slot * .044, 0, stem.kind === 'main' ? .13 : 0);
  item.scale.setScalar(1);
  game.bouquet.add(item);
}

export function foldPaper(game, wrap, folds) {
  const paper = game.paper;
  if (!paper.children.length) {
    const tint = wrap === 'box' ? '#f48cac' : '#d8a463';
    paper.add(cyl(.45, .085, .85, tint, 0, -.22, 0, { seg: 10 }));
    for (const side of [-1, 1]) {
      const flap = cbox(.35, .75, .04, side === 1 ? tint : '#fff2cd', side * .136, .28, .234 + side * .015, { rz: -side * .38, r: .02 });
      paper.add(flap);
    }
    paper.add(cyl(.244, .218, .056, '#fff3db', 0, .077, 0, { seg: 12 }));
  }
  paper.scale.y = .13 + folds * .29;
}

export function finishBow(game) {
  const color = game.result.wrap === 'box' ? '#e2466c' : '#7f5071';
  for (const side of [-1, 1]) {
    const loop = torus(.119, .04, color, side * .155, .055, 0, { rz: side * .36 });
    loop.scale.set(1.18, .64, .72);
    game.ribbon.add(loop, cbox(.095, .35, .038, color, side * .088, -.137, 0, { rz: side * .5, r: .014 }));
  }
  game.ribbon.add(sph(.082, '#f7bc52', 0, 0, .01));
}

export function pinCard(game, card) {
  const message = textPlane(card.text, { color: '#ad4261', height: .104, size: 36 });
  message.position.z = .05;
  game.cardMesh.add(cbox(.61, .36, .045, '#fffaf3', 0, 0, 0, { r: .025 }), message);
}
