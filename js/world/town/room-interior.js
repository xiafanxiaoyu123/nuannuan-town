// 室内固定木作。门口沿用旧宅的坐标，木作随房屋重建，不占玩家的装修格。
import { box, cbox, cyl, frustum, group, sph, textPlane } from '../../core/kit.js';

const IVORY = '#fff8e7', BRASS = '#df9c53', ROSE = '#ed849c', CHERRY = '#c45d78';
const FLAT = { cast: false };

// 平直的装饰线不倒角，合批前每段只需 12 个三角面。
function trim(w, h, d, color, x, y, z) {
  return frustum(1, 1, h, color, x, y - h / 2, z, { sx: w, sz: d, cast: false });
}

// 五瓣小花，只在外沿布景里远看，圆片用最少的面。
function blossom(x, y, z, color, turn) {
  const bloom = group(x, y, z);
  bloom.rotation.y = turn;
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4;
    const petal = sph(.125, color, Math.sin(a) * .15, 0, Math.cos(a) * .15, { seg: 7, ...FLAT });
    petal.scale.y = .5;
    bloom.add(petal);
  }
  bloom.add(sph(.09, color === '#ffdc7c' ? '#fff9ef' : '#ffdc7c', 0, .045, 0, { seg: 7, ...FLAT }));
  return bloom;
}

// 小屋外沿只做布景，低花带靠近开放面，树冠后退到自拍镜头之外。
function gardenBorder(x, z, width) {
  const border = group(x, -.143, z);
  const petals = ['#fff0ce', '#f8a5bc', '#ffdc7c', '#fff9ef'];
  const count = Math.round(width / 2.42);
  for (let i = 0; i < count; i++) {
    const at = width * ((i + .5) / count - .5);
    const h = [.82, .56, .68][i % 3];
    border.add(cbox(1.86, h + .3, 1.3, i % 2 ? '#86bc82' : '#73b98a', at, h / 2 - .15, 0, { r: .36, ry: i % 2 * .12 - .06, ...FLAT }));
    border.add(cbox(1.02, h * .8 + .3, .98, i % 2 ? '#97c98d' : '#86c598', at + 1.02, h * .4 - .15, .06, { r: .3, ry: .2, ...FLAT }));
    for (const side of [-1, 1]) border.add(blossom(at + side * .448, h + .02, side * .172, petals[(i + side + 1) % petals.length], i));
    if (i % 2) border.add(cbox(.86, .56, .8, '#b7d686', at - 1, .1, .55, { r: .25, ry: .4, ...FLAT }));
  }
  return border;
}

function gardenBackdrop(root, plan, doorX) {
  const { z0, cols, rows, centerX, centerZ } = plan;
  const front = z0 + rows;
  for (const side of [-1, 1]) {
    const outside = centerX + side * (cols / 2 + 1.33);
    const start = doorX + side * 2;
    const flank = gardenBorder(outside, centerZ + .66, rows + 3.26);
    flank.rotation.y = -side * Math.PI / 2;
    root.add(flank, gardenBorder((start + outside) / 2, front + 3, Math.abs(outside - start)));
  }
  for (let i = 0; i < 8; i++) {
    const z = front + 2.876 + i * 1.39;
    root.add(trim(3.023, .065, 1.206, i % 2 ? '#fff0d2' : '#f7dfbf', doorX, -.108, z));
  }
  const canopy = ['#84c297', '#a3ca79', '#ffb3c6', '#a5d69d'];
  for (let i = -6; i <= 6; i++) {
    if (i === 0) continue;
    const x = doorX + 4.3 * i, z = front + 8.5 + (i % 2) * 1.6;
    const height = 3.55 + Math.abs(i % 3) * .81;
    const color = canopy[Math.abs(i) % canopy.length];
    const trunk = height - 2.21;
    root.add(trim(.61, trunk, .65, '#b79167', x, trunk / 2 - .235, z));
    root.add(cyl(1.83, 2.67, 2.13, color, x, height - 2.7, z, { seg: 7, cast: false }));
    root.add(cyl(.98, 1.85, 1.1, color, x, height - .607, z, { seg: 7, cast: false }));
  }
}

function wainscot(length) {
  const wall = group();
  wall.add(trim(length, .14, .095, IVORY, 0, .09, -.008));
  wall.add(trim(length, .055, .08, '#dc937b', 0, 1.16, -.008));
  wall.add(trim(length, .23, .56, IVORY, 0, 4.86, -.27));
  wall.add(trim(length, .08, .085, '#dca06d', 0, 4.7, -.011));
  const count = Math.round(length / 1.8);
  for (let i = 1; i < count; i++) {
    wall.add(trim(.08, .99, .045, '#ffdee0', length * (i / count - .5), .65, -.003));
  }
  return wall;
}

function windowBay(x, z, glass) {
  const win = group(x, 0, z);
  win.add(trim(3.38, 2.42, .15, '#c88067', 0, 3.06, -.02));
  win.add(trim(3.18, 2.26, .15, IVORY, 0, 3.06, .006));
  win.add(trim(2.91, 1.99, .15, glass, 0, 3.07, .02));
  win.add(trim(2.99, .086, .055, IVORY, 0, 3.14, .102));
  win.add(trim(.103, 2.03, .06, IVORY, 0, 3.07, .106));
  win.add(trim(3.6, .16, .27, IVORY, 0, 1.89, .028));
  win.add(trim(4.47, .105, .093, BRASS, 0, 4.51, .102));
  for (const side of [-1, 1]) {
    win.add(cbox(.172, .172, .15, '#ffda89', 2.21 * side, 4.515, .105, { ...FLAT, rz: .785 }));
    for (const [dx, color, dz] of [[-.24, '#ffb2bd', .076], [0, ROSE, .088], [.25, '#fab1ba', .07]]) {
      const cx = side * (1.66 + dx);
      win.add(frustum(.39, .18, 1.89, color, cx, 2.58, dz, { cast: false, sz: .24 }));
      win.add(frustum(.18, .39, .98, color, cx, 1.64, dz, { cast: false, sz: .24 }));
    }
    win.add(trim(.79, .136, .162, '#ffd589', 1.66 * side, 2.64, .103));
    win.add(cbox(.234, .234, .12, IVORY, 1.55 * side, 2.65, .145, { ...FLAT, rz: .785 }));
    const valance = trim(1.97, .22, .11, '#ffb3bf', side * .914, 4.286, .126);
    valance.rotation.z = side * .125;
    win.add(valance);
  }
  win.add(cbox(.247, .247, .127, '#ffe69b', 0, 4.2, .155, { ...FLAT, rz: .785 }));
  return win;
}

function gardenDoor(x, z, glass) {
  const door = group(x, 0, z);
  door.add(box(2.09, 3.18, .21, IVORY, 0, 0, -.026, { r: .075 }));
  door.add(trim(2.234, .154, .238, '#d29462', 0, 3.186, .008));
  door.add(box(1.72, 3, .23, '#62b996', 0, 0, .006, { r: .068 }));
  door.add(trim(1.29, 1.07, .032, '#9ad9ac', 0, .74, .132));
  door.add(trim(1.067, .877, .037, '#70bd97', 0, .74, .15));
  door.add(trim(1.304, 1.31, .048, IVORY, 0, 2.146, .127));
  door.add(trim(1.101, 1.101, .046, glass, 0, 2.146, .152));
  door.add(trim(.063, 1.111, .048, IVORY, 0, 2.146, .167));
  door.add(trim(1.13, .061, .045, IVORY, 0, 2.146, .166));
  door.add(cbox(.178, .193, .135, '#ffd66d', .63, 1.38, .175, { r: .061 }));
  for (const side of [-1, 1]) door.add(trim(.044, .47, .08, BRASS, side * .343, 3.4, .059));
  const label = textPlane('后院', { color: '#fff9e8', bg: '#30846d', height: .49, size: 56 });
  label.position.set(0, 3.69, .118);
  door.add(label);
  return door;
}

function doorstep(x, z) {
  const step = group(x, 0, z);
  step.add(box(2.94, .058, 1.37, CHERRY, 0, 0, 0, { r: .026, cast: false }));
  step.add(trim(2.73, .024, 1.155, '#ffdbac', 0, .056, 0));
  step.add(trim(2.61, .023, 1.023, ROSE, 0, .063, 0));
  for (const side of [-1, 1]) {
    step.add(box(.296, 1.38, .308, IVORY, side * 1.665, 0, 0, { r: .055 }));
    step.add(trim(.431, .118, .424, '#b87557', side * 1.665, 1.364, 0));
    step.add(trim(.38, .33, .362, IVORY, side * 1.665, .185, 0));
    step.add(frustum(.125, .417, .237, '#ffcb7a', side * 1.665, 1.413, 0, FLAT));
    step.add(trim(.572, .025, .066, '#ffccac', .786 * side, .078, 0));
    step.add(trim(.44, .026, .056, IVORY, .855 * side, .077, .15));
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    step.add(cyl(.098, .098, .016, IVORY, Math.sin(a) * .213, .072, Math.cos(a) * .213, { seg: 12, cast: false }));
  }
  step.add(cyl(.139, .139, .026, '#ffd275', 0, .076, 0, { seg: 8, cast: false }));
  return step;
}

function wardrobe(x, z) {
  const closet = group(x, 0, z);
  closet.add(box(1.5, 3.13, 2.6, IVORY, 0, 0, 0, { r: .1 }));
  closet.add(box(1.6, .22, 2.75, ROSE, 0, 3.15, 0, { r: .074 }));
  closet.add(trim(1.57, .13, 2.68, CHERRY, 0, 3.11, 0));
  closet.add(trim(1.53, .164, 2.62, '#d7946f', 0, .135, 0));
  for (const side of [-1, 1]) {
    closet.add(box(.08, 2.617, 1.1, '#f997b1', .74, .28, side * .62, { r: .03 }));
    closet.add(trim(.042, 2.415, .934, '#ffd6de', .777, 1.586, side * .62));
    closet.add(cbox(.095, .243, .124, BRASS, .827, 1.528, side * .146, { r: .041 }));
    closet.add(cbox(.084, .36, .373, ROSE, .817, 2.408, side * .18, { ...FLAT, rx: side * .348 }));
    closet.add(trim(1.03, 2.28, .074, '#fddfc7', 0, 1.634, side * 1.285));
  }
  closet.add(cbox(.127, .236, .244, CHERRY, .868, 2.414, 0, { ...FLAT, rx: .785 }));
  return closet;
}

function blueprint(x, z) {
  const easel = group(x, 0, z);
  easel.add(box(.2, 2.2, 2.4, '#cc9264', .2, .9, 0, { r: .05 }));
  easel.add(trim(.1, 1.865, 2.117, IVORY, .08, 2.025, 0));
  easel.add(trim(.073, 1.688, 1.924, '#76bdc2', .019, 2.025, 0));
  easel.add(trim(.038, .724, 1.01, '#e1f7ed', -.027, 1.905, 0));
  easel.add(trim(.035, .477, .293, '#56a9ae', -.055, 1.78, .149));
  for (const side of [-1, 1]) {
    const roof = trim(.06, .133, .88, IVORY, -.048, 2.438, side * .324);
    roof.rotation.x = side * .56;
    easel.add(roof);
    easel.add(trim(.18, .97, .196, '#b9764e', .112, .509, side * .769));
  }
  easel.add(trim(.43, .19, 2.44, '#e7af7d', .087, .929, 0));
  return easel;
}

export function addRoomWoodwork(root, plan, doorX, glass, doorGlass) {
  const { cols, rows, x0, z0, centerX, centerZ } = plan;
  gardenBackdrop(root, plan, doorX);
  const back = wainscot(cols);
  back.position.set(centerX, 0, z0);
  root.add(back);
  // 隔断变化会替换整个墙体，贴墙的木作始终由房间持有。
  for (const side of [-1, 1]) {
    const strip = wainscot(rows);
    strip.position.set(centerX + side * cols / 2, 0, centerZ);
    strip.rotation.y = -side * Math.PI / 2;
    root.add(strip, windowBay(centerX + side * (cols / 2 - 5), z0, glass));
  }
  root.add(gardenDoor(doorX, z0, doorGlass), doorstep(doorX, z0 + rows + .4));
  root.add(wardrobe(x0 + .95, z0 + 2.5), blueprint(x0 + cols - .9, z0 + 2.5));
}

export function pendant(x, z, glow) {
  const light = group(x, 0, z);
  light.add(trim(.054, 1.15, .054, '#cb9f75', 0, 5.74, 0));
  light.add(cyl(.163, .226, .19, BRASS, 0, 5.082, 0, { seg: 8, cast: false }));
  light.add(cyl(.339, .613, .481, glow, 0, 4.615, 0, { seg: 8, cast: false }));
  light.add(cyl(.606, .63, .069, '#ffb677', 0, 4.589, 0, { seg: 8, cast: false }));
  light.add(cyl(.202, .155, .17, glow, 0, 4.454, 0, { seg: 8, cast: false }));
  return light;
}
