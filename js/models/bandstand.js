// 打开的发条音乐盒。拱门上十五枚花芯按原始主线顺序排，不以完成次序重新编号。
import { THREE, cbox, cyl, group, textPlane, torus } from '../core/kit.js';
import { PAINT as P, bead, cutout, curve, fuse, rod, star } from './bandstand-kit.js';
import { makePlayers } from './bandstand-players.js';

const LAMP_COUNT = 15;

export function makeBandstand() {
  const root = group(), casework = group();
  root.name = 'town-bandstand';
  root.userData.noMerge = true;
  soundBoard(casework);
  arch(casework);
  const bulbs = sockets(casework);
  const players = makePlayers();
  const key = windingKey();
  const crowns = laurels();
  const tokens = encorePins();
  const sign = textPlane('花愿音乐台', { size: 69, weight: 800, color: '#793140', padX: 7, padY: 13, height: .33 });
  sign.position.set(0, .365, 1.819);
  sign.rotation.x = -.13;
  root.add(fuse(casework, 'bandstand-case', true), sign, key, bulbs, crowns, ...tokens, players.root);
  return { root, bulbs, key, crowns, tokens, players };
}

function ellipse(radius, depth, y, height, color) {
  const disk = cyl(radius, radius, height, color, 0, y, 0, { seg: 56 });
  disk.scale.z = depth / radius;
  return disk;
}

function soundBoard(g) {
  g.add(ellipse(2.53, 1.78, .012, .16, P.ink), ellipse(2.58, 1.8, .14, .085, P.gold),
    ellipse(2.46, 1.65, .215, .33, P.sea), ellipse(2.47, 1.66, .535, .07, P.gold),
    ellipse(2.39, 1.59, .604, .064, P.maple), ellipse(2.24, 1.47, .668, .016, '#f7cf88'));
  for (const side of [-1,1]) {
    g.add(cyl(.137,.189,.587,P.cocoa,side*2.159,.01,-1.121));
    const shadow = ellipse(.624, .393, .684, .003, '#c67b55');
    shadow.position.x = side * 1.126;
    shadow.position.z = .652;
    g.add(shadow);
  }
  for (let i = -14; i <= 14; i++) {
    const a = i * .101;
    const x = Math.sin(a), z = Math.cos(a);
    const yaw = Math.atan2(x / 2.5, z / 1.65);
    const w = Math.hypot(2.47 * z, 1.65 * x) * .096;
    g.add(cbox(w, .284, .14, P.white, 2.46 * x, .375, 1.66 * z, { ry: yaw, r: .012 }));
    if ([1, 3].includes((i + 14) % 7)) continue;
    const b = a - .05;
    g.add(cbox(.079, .17, .08, P.ink, 2.544 * Math.sin(b), .438, 1.737 * Math.cos(b), { ry: yaw, r: .01 }));
  }
  g.add(cbox(1.68, .46, .19, P.cocoa, 0, .37, 1.7, { r: .1, rx: -.13 }),
    cbox(1.61, .395, .095, P.lemon, 0, .37, 1.76, { r: .088, rx: -.13 }));
  for (const side of [-1, 1]) g.add(bead(P.red, side * .69, .37, 1.811, .037));
  // 固定底座和发条鸟旋转的唱盘是两层，演员脚跟始终落在唱盘上。
  g.add(cyl(.605, .68, .116, P.coral, 0, .68, .18, { seg: 32 }),
    cyl(.62, .62, .052, P.lemon, 0, .79, .18, { seg: 32 }),
    cyl(.567, .567, .03, P.mint, 0, .842, .18, { seg: 32 }));
  const underfoot = ellipse(.292, .193, .872, .003, P.sea);
  underfoot.position.z = .238;
  g.add(underfoot);
}

function panel(width, rise, base, color, z, depth) {
  const s = new THREE.Shape();
  s.moveTo(-width, .42);
  s.lineTo(-width, base);
  s.bezierCurveTo(-width, base + rise * .554, -width * .552, base + rise, 0, base + rise);
  s.bezierCurveTo(width * .552, base + rise, width, base + rise * .554, width, base);
  s.lineTo(width, .42);
  s.closePath();
  return cutout(s, color, 0, 0, z, depth, .031);
}

function arch(g) {
  g.add(panel(2.44, 1.86, 2.08, P.cocoa, -1.26, .18),
    panel(2.38, 1.8, 2.08, P.gold, -1.076, .08),
    panel(2.3, 1.723, 2.08, P.sea, -1, .065),
    panel(1.953, 1.41, 2.03, P.lemon, -.931, .036),
    panel(1.882, 1.33, 2.03, P.ink, -.882, .033));
  // 以唱盘为圆心的折扇纹。背板上刻出的细线在乐手之间露出。
  for (let i = -5; i <= 5; i++) {
    const a = i * .226, x = 1.858 * Math.sin(a), y = 2.02 + 1.312 * Math.cos(a);
    g.add(rod('#3e627b', .014, [0,.89,-.79], [x,y,-.79]));
    if (i % 2 === 0) g.add(star(P.lemon, x * .89, y - .204, -.772, .084, 4));
  }
  for (const side of [-1, 1]) {
    const x = 2.16 * side;
    g.add(cyl(.21, .274, .16, P.gold, x, .576, -.66, { seg: 12 }),
      cyl(.149, .149, 1.41, P.mint, x, .708, -.676, { seg: 12 }),
      cyl(.223, .174, .13, P.lemon, x, 1.976, -.676, { seg: 12 }));
    for (let j = 0; j < 4; j++) {
      const u = side * (1.97 - j * .113), h = 2.51 + j * .116;
      const color = j % 2 ? P.coral : P.red;
      g.add(curve(color, .122, [[u,.657,-.46], [side * (1.994 - j * .035),1.66,-.424],
        [side * (1.79 - j * .11),2.2,-.488], [side * (1.46 - j * .092),h,-.58]]));
    }
    g.add(cbox(.445,.105,.411,P.gold,side * 1.91,1.678,-.454),
      star(P.lemon,side * 1.91,1.678,-.22,.155));
  }
}

function sockets(g) {
  const colors = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), colors, LAMP_COUNT);
  bulbs.name = 'bandstand-flower-lights';
  bulbs.raycast = () => {};
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < LAMP_COUNT; i++) {
    const a = (i - 7) * .203, x = Math.sin(a) * 2.134, y = 2.079 + 1.577 * Math.cos(a);
    const flower = new THREE.Shape();
    for (let j = 0; j < 5; j++) {
      const t = j * 2 * Math.PI / 5 + a, b = t + Math.PI / 5, c = t + 2 * Math.PI / 5;
      if (!j) flower.moveTo(.098 * Math.sin(t), .098 * Math.cos(t));
      flower.quadraticCurveTo(.219 * Math.sin(b), .219 * Math.cos(b), .098 * Math.sin(c), .098 * Math.cos(c));
    }
    g.add(cutout(flower, i % 2 ? P.cream : P.lemon, x, y, -.882, .07, .005));
    bulbs.setMatrixAt(i, matrix.makeScale(.081,.081,.059).setPosition(x,y,-.792));
    bulbs.setColorAt(i, new THREE.Color('#446473'));
  }
  bulbs.instanceColor.setUsage(THREE.DynamicDrawUsage);
  return bulbs;
}

function windingKey() {
  const key = group(0, 3.79, -1.045,
    cyl(.053, .064, .338, P.gold), cyl(.14, .17, .074, P.lemon, 0, .113),
    torus(.145, .045, P.gold, -.151, .327), torus(.145, .045, P.gold, .151, .327),
    bead(P.lemon, 0, .32, 0, .068));
  return fuse(key, 'bandstand-key');
}

function laurels() {
  const crown = group();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (.33 + i * .24), y = 3.93 - i * .039;
      crown.add(bead(i % 2 ? P.gold : P.lemon, x, y + .03, -.976, .096, .216, .05, -side * (.43 + i * .196)));
    }
    crown.add(star(P.lemon, side * 1.29, 3.704, -.97, .156));
  }
  return fuse(crown, 'bandstand-laurels');
}

function encorePins() {
  const charms = [
    group(0,-.377,0,bead(P.coral,0,0,0,.137,.108,.106),bead(P.mint,.072,.093,0,.086,.044,.047,.38)),
    group(0,-.38,0,bead(P.maple,0,0,0,.156,.102,.097),bead(P.lemon,-.05,.045,.081,.02,.061,.014,.28),
      bead(P.lemon,.046,.045,.081,.02,.061,.014,.28)),
    group(0,-.385,0,cyl(.074,.074,.216,P.pink,0,-.11),cyl(.111,.11,.038,P.lemon,0,.081),
      cyl(.111,.11,.038,P.lemon,0,-.11),bead(P.mint,0,0,0,.087,.066,.089)),
    group(0,-.39,0,torus(.12,.015,P.lemon),star(P.coral,0,0,0,.13,6),bead(P.cream,0,0,.043,.045)),
  ];
  return [-.946,-.37,.37,.946].map((x, i) => {
    const pin = group(x, 3.252 - x * x * .18, -.534);
    pin.add(rod(P.gold,.012,[0,0,0],[0,-.286,0]), bead(P.lemon,0,-.273,0,.041), charms[i]);
    return fuse(pin, 'bandstand-encore-' + (i + 1));
  });
}
