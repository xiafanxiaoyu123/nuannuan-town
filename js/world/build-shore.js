// 西岸是固定船坞，沙地步道在建造格外终止。船灯随镇上的昼夜统一亮起。
import { box, cbox, cyl, group, glow, torus, mergeStatic } from '../core/kit.js';

const PAPER = '#fff1cd', CORAL = '#d66a52', SEA = '#437d80', INK = '#365969', WOOD = '#ad7352';
const trim = { cast: false, r: .015 };

function lighthouse() {
  const g = group(-23.26, 0, 1.78);
  const tower = (a, b, h, tint, y) => g.add(cyl(a, b, h, tint, 0, y, 0, { seg: 12 }));
  tower(1.04, 1.14, .25, INK, 0);
  tower(.79, .9, 1.05, PAPER, .25);
  tower(.72, .79, .64, CORAL, 1.3);
  tower(.65, .72, .7, PAPER, 1.94);
  tower(.62, .65, .34, CORAL, 2.64);
  tower(.86, .84, .16, INK, 2.98);
  tower(.43, .48, .79, glow('#ffe798', '#ffb644', .21, 1.04), 3.14);
  for (const side of [-1, 1]) for (const facing of [-1, 1]) {
    g.add(box(.07, .84, .07, SEA, .37 * side, 3.14, .37 * facing, trim));
  }
  tower(.68, .68, .14, SEA, 3.93);
  tower(.09, .7, .46, CORAL, 4.07);
  tower(.058, .058, .57, INK, 4.49);
  g.add(cbox(.58, .26, .04, '#eeaa43', .29, 4.93, 0, trim));
  g.add(box(.48, .88, .11, SEA, 0, .25, .81, { r: .045 }));
  g.add(torus(.16, .034, WOOD, 0, 2.32, .7), cbox(.24, .24, .04, INK, 0, 2.32, .7, trim));
  g.rotation.y = .82;
  return g;
}

function canopy() {
  const g = group(-21, 0, -5);
  for (const side of [-1, 1]) {
    g.add(box(.14, 2.67, .14, SEA, side * 1.15, 0, -.43, { r: .025 }));
    g.add(cbox(.1, .92, .1, WOOD, side * 1.15, 2.13, -.12, { rx: .83, r: .02 }));
    g.add(cbox(.12, .12, 1.81, WOOD, side * 1.15, 2.5, 0, { rx: .23, r: .02 }));
  }
  for (let i = -3; i <= 3; i++) {
    const color = i % 2 ? SEA : PAPER;
    g.add(cbox(.45, .08, 1.9, color, i * .445, 2.61, 0, { rx: .23, r: .018 }));
    g.add(cbox(.45, .25, .11, color, i * .445, 2.29, .91, { r: .05 }));
  }
  g.add(cbox(2.49, .92, .11, WOOD, 0, 1.53, -.51, { r: .04 }));
  g.add(cbox(1.08, .68, .03, '#87bbbe', -.45, 1.54, -.43, trim));
  for (const side of [-1, 1]) {
    g.add(cbox(.57, .034, .035, PAPER, -.45, 1.54 + side * .18, -.404, trim));
    g.add(cbox(.034, .37, .035, PAPER, -.45 + side * .29, 1.54, -.404, trim));
    const x = .66 + side * .19;
    g.add(cbox(.06, .41, .05, '#ffd288', x, 1.53, -.41, trim));
    g.add(cbox(side > 0 ? .11 : .24, .1, .06, INK, x, 1.74, -.41, trim));
  }
  return g;
}

function flowerBox(x, z, angle) {
  const g = group(x, .02, z);
  g.rotation.y = angle;
  g.add(box(1.39, .39, .58, '#c18662', 0, 0, 0, { r: .055 }));
  g.add(cbox(1.48, .1, .62, '#edbe8e', 0, .38, 0, trim));
  for (const [i, tint] of ['#ee9e8c', '#ffe28d', '#fff8ee', '#ed8489'].entries()) {
    const dx = (i - 1.5) * .32;
    g.add(cbox(.4, .29, .42, i % 2 ? '#618f6e' : '#659b79', dx, .5, 0, { r: .1, ry: .2 }));
    g.add(cbox(.23, .21, .26, tint, dx, i % 2 ? .68 : .63, i % 2 ? -.04 : .08, { r: .065, rz: i % 2 ? .32 : -.24, cast: false }));
  }
  return g;
}

function pierPath(root) {
  for (let i = 0; i < 12; i++) {
    const z = 7.94 - .78 * i;
    const center = -20.35 + .31 * Math.sin(i * .45);
    for (const side of [-1, 1]) {
      const x = center + side * .5;
      root.add(cbox(.94, .045, .7, (i + side) % 3 ? '#e7d3ac' : '#ecdcbc', x, .032, z, { r: .018, ry: Math.sin(i + side) * .054, cast: false }));
    }
  }
  const corner = group(-19.44, .073, 8);
  for (let i = 0; i < 4; i++) {
    const ray = cbox(.045, .024, .62, SEA, 0, 0, 0, { ...trim, ry: i * Math.PI / 4 });
    corner.add(ray);
  }
  corner.add(cyl(.09, .09, .048, CORAL, 0, -.02, 0, { ...trim, seg: 8 }));
  root.add(corner);
}

export function shoreDetails(root) {
  const shore = group();
  pierPath(shore);
  shore.add(lighthouse(), canopy());
  for (const [x, z, a] of [[-23.23, 3.24, 0], [-22.05, 10.16, -.17], [-18.75, 4.6, 1.57], [-18.77, -3.22, 1.57]]) {
    shore.add(flowerBox(x, z, a));
  }
  // 砖色与木料交替的地界标记，不在格内叠第二层网格，也不挡院子向外延伸的视线。
  for (const side of [-1, 1]) {
    for (const i of [-18, -12, -6, 0, 6, 12, 18]) {
      const z = side * 14.53;
      shore.add(cyl(.18, .19, .29, WOOD, i, 0, z, { seg: 8 }));
      shore.add(cyl(.2, .2, .085, i % 12 ? PAPER : CORAL, i, .29, z, { seg: 8 }));
    }
    for (const z of [-8, -2, 4, 10]) {
      shore.add(cbox(.53, .055, .17, '#e5c794', side * 18.36, .045, z, trim));
    }
  }
  mergeStatic(shore, [], { bakeColors: true });
  root.add(shore);
}

// 船底略低于海面。尾浪只在离岸期间可见，乘客依旧是短暂的角色副本。
export function finishBoat(boat) {
  boat.add(cbox(2.98, .39, 1.16, SEA, 0, -.05, 0, { r: .16 }));
  for (const side of [-1, 1]) {
    boat.add(cbox(3.02, .075, .065, CORAL, 0, .39, side * .633, trim));
    boat.add(cbox(.3, .11, .08, SEA, .91, .64, side * .636, trim));
    boat.add(torus(.18, .049, '#ea7851', .93, .49, side * .694));
    for (const dx of [-.18, .18]) boat.add(cbox(.091, .092, .096, PAPER, .93 + dx, .49, side * .694, trim));
  }
  boat.add(cbox(.11, .09, .1, glow('#ffe5aa', '#ffae4a', .16, .97), 1, 2.09, 0, trim));
  mergeStatic(boat, [], { bakeColors: true });
  const wake = group(0, -.096, 0);
  for (const side of [-1, 1]) {
    for (const [x, z, w] of [[.17, .72, 1.74], [1.47, .86, .65], [2.36, 1, .72], [2.95, 1.05, .18]]) {
      wake.add(cbox(w, .026, .079, '#d1f6ea', x, 0, side * z, { ...trim, receive: false, ry: -side * .12 }));
    }
  }
  mergeStatic(wake, [], { bakeColors: true });
  wake.visible = false;
  boat.userData.wake = wake;
  boat.add(wake);
  return boat;
}
