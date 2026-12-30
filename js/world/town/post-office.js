// 广场西侧的邮局。建筑静态合批，修缮件独立显隐，重读存档时无需重建模型。
import { box, cbox, cyl, gable, glow, group, mat, mergeStatic, sph, textPlane, torus } from '../../core/kit.js';
import { S, bus } from '../../core/state.js';
import { postSummary } from '../../shared/town-post.js';
import { POST_OFFICE } from './layout.js';
import { registerCameraBlocker } from './occlusion.js';

const WOOD = '#ad7255', MILK = '#fff3d6', RED = '#db5060', JADE = '#408582', GOLD = '#f4b745';
// 每封信两面旗。换回同一封信的另一条邮路，也能从街上辨认。
const INKS = [
  ['#fdb253','#48888c'], ['#7cbca6','#ef7c9e'], ['#4595b5','#ee6563'], ['#ed7267','#8fbd51'],
  ['#bd7ecc','#f7be39'], ['#5dc2bc','#9656b7'], ['#d28a59','#229766'], ['#7366ac','#da8669'],
];

export function installPostOffice(game) {
  const { town } = game, p = POST_OFFICE;
  const office = cottage();
  const flag = cbox(.76, .46, .065, JADE, -1.265, 3.29, .31);
  const wheel = pinwheel();
  const pieces = [bell(), planter(), awning(), teaTable(), lanterns(), wheel, dove(), vane()];
  const root = group(0, 0, 0, office, flag, pieces);
  root.name = 'town-post-office';
  // 固定建筑和门标一起避让镜头，回信装饰与风车仍由邮局单独更新。
  root.userData.staticScenery = true;
  root.userData.noMerge = true;
  for (const part of [office, ...pieces]) mergeStatic(part, [], { bakeColors: true });
  root.userData.tick = time => {
    if (wheel.visible) wheel.rotation.z = time * .95;
  };
  town.place(root, p.x, p.z, p.yaw);
  registerCameraBlocker(town, root);
  town.addRect(p.x - 1.67, p.x + 1.67, p.z - 1.05, p.z + 1.04, 'live');
  town.inter.push({
    id: 'postOffice', x: p.doorX, z: p.doorZ, r: 1.85, label: '花愿邮局',
    sub: '拼好邮路，给邻居回信', act: () => game.ui.postOffice(),
    marker: town.marker(p.doorX, 2.5, p.doorZ - .8, '#73cabe'),
  });
  const refresh = () => {
    const { chapters, featured } = postSummary(S);
    pieces.forEach((part, i) => { part.visible = chapters[i]; });
    const side = featured?.letter.replies.indexOf(featured.reply);
    flag.material = mat(INKS[featured?.chapter]?.[side] || JADE);
    root.userData.featured = featured?.reply.id || '';
  };
  for (const event of ['postOffice', 'stateReplaced', 'reset']) bus.on(event, refresh);
  refresh();
}

function cottage() {
  const pane = glow('#ffe4a7', '#ffc979', .08, 1.05);
  const body = group(0, 0, 0,
    box(3.48, .16, 2.2, '#ddbb93'), box(3.08, 1.86, 1.66, MILK, 0, .14),
    box(3.21, .3, 1.8, JADE, 0, .14), gable(3.06, .88, 1.65, '#ffe2b0', 0, 1.98),
    cbox(.19, .18, 2.3, '#af3851', 0, 3.05), box(.07, 1.98, .07, WOOD, -1.67, 1.67, .31),
    sph(.092, GOLD, -1.67, 3.65, .31), cbox(.18, .18, .025, MILK, -1.3, 3.29, .35, { rz: Math.PI / 4 }),
    sph(.08, GOLD, -1.63, 3.17, .31),
    box(1.83, 1.15, .08, JADE, -.38, .59, .855), box(1.68, .99, .09, pane, -.38, .67, .89),
    box(1.72, .09, .12, JADE, -.38, 1.33, .91), box(2.04, .13, .5, WOOD, -.38, .62, 1.05),
    box(.74, 1.55, .11, JADE, .99, .15, .88), box(.51, .59, .07, pane, .99, .89, .96),
    box(.52, .39, .065, '#7ab4a2', .99, .31, .95), sph(.065, GOLD, .76, .87, .99),
    box(.97, .1, .59, '#eacfb2', .99, .14, 1.15),
    box(.47, .09, .29, '#fff8e8', -.76, .75, 1.09, { ry: -.28 }),
    box(.32, .08, .23, '#f4a68e', -.74, .83, 1.08, { ry: .24 }),
    box(.23, .19, .17, JADE, .17, .75, 1.07), box(.035, .3, .035, GOLD, .18, .9, 1.07, { rz: -.3 }),
    pillarBox(), envelope(),
  );
  for (const side of [-1, 1]) {
    body.add(
      tiledRoof(side),
      cbox(2.13, .095, .09, MILK, side * .87, 2.43, 1.14, { rz: -side * .5 }),
      box(.12, 1.72, .12, JADE, side * 1.45, .31, .82),
      box(.07, 1, .08, JADE, -.38 + side * .29, .65, .96),
      cbox(.09, .08, 2.24, '#b83a55', side * 1.71, 2.01, 0),
      box(.06, .9, .85, JADE, side * 1.54, .69, -.1),
      box(.075, .76, .71, pane, side * 1.55, .76, -.1),
      box(.1, .8, .06, JADE, side * 1.55, .73, -.1),
    );
  }
  const sign = textPlane('花愿邮局', { height: .41, size: 72, weight: 800, padX: 32, padY: 8, color: '#fff8de', bg: '#22675f', radius: 15 });
  sign.position.set(-.04, 1.96, 1.18);
  body.add(sign);
  return body;
}

function tiledRoof(side) {
  const roof = group(side * .87, 2.49, 0, cbox(2.1, .17, 2.26, '#c74756'));
  const clay = ['#f66c69', '#e75d65', '#ed6362', '#de5159'];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 7; col++) {
      const tile = clay[(row * 3 + col * 5 + (row + col) % 3) % 4];
      roof.add(cbox(.42, .055, .313, tile, (.83 - row * .414) * side, .092, (col - 3) * .318, { rz: side * .043 }));
    }
  }
  roof.rotation.z = -side * .5;
  return roof;
}

function envelope() {
  return group(0, 2.48, .92,
    cbox(1.07, .6, .1, GOLD), cbox(.98, .53, .09, '#fffdf2', 0, 0, .06),
    cbox(.52, .038, .02, '#d89767', -.22, .085, .12, { rz: -.49 }),
    cbox(.52, .038, .02, '#d89767', .22, .085, .12, { rz: .49 }),
    cyl(.12, .12, .06, RED, 0, -.07, .135, { rx: Math.PI / 2 }));
}

function pillarBox() {
  return group(-1.46, .13, .95,
    cyl(.33, .34, .11, '#874653'), cyl(.25, .25, .84, RED, 0, .11),
    cyl(.32, .32, .1, '#b3384d', 0, .9), cyl(.18, .32, .16, RED, 0, 1), sph(.06, GOLD, 0, 1.19),
    box(.34, .072, .07, '#582b41', 0, .69, .221), box(.25, .18, .04, MILK, 0, .34, .241));
}

function bell() {
  return group(1.37, 1.94, 1.12, cyl(.075, .14, .18, GOLD, 0, -.18), sph(.059, GOLD, 0, -.2), torus(.07, .023, GOLD, 0, .03));
}

function planter() {
  const pot = group(-.42, .14, 1.14, box(1.32, .24, .38, '#b97a59'), box(1.38, .07, .42, '#e09e74', 0, .2));
  for (let i = -2; i <= 2; i++) {
    const x = i * .24;
    pot.add(sph(.15, '#74a77a', x, .31, 0), sph(.096, i % 2 ? '#ffcf69' : '#fc8fa6', x, .394, .106));
  }
  return pot;
}

function awning() {
  const cover = group(-.38, 1.66, 1.16);
  for (let i = -3; i <= 3; i++) {
    const color = i % 2 ? '#62b4bc' : MILK;
    cover.add(cbox(.29, .09, .68, color, i * .29, 0, 0, { rx: .29 }), cbox(.29, .16, .08, color, i * .29, -.14, .29, { r: .038 }));
  }
  return cover;
}

function teaTable() {
  return group(1.74, .02, .35, cyl(.23, .23, .1, WOOD), cyl(.05, .075, .6, JADE),
    cyl(.38, .37, .089, MILK, 0, .56), cyl(.12, .075, .16, RED, 0, .65), torus(.055, .022, RED, .108, .74));
}

function lanterns() {
  const lights = group(0, 1.96, -1.12, box(3.44, .04, .04, WOOD));
  const glass = glow('#ffdc85', '#ffac32', .13, 1.7);
  for (let i = -3; i <= 3; i++) lights.add(sph(.098, glass, i * .51, -.07));
  for (const side of [-1, 1]) lights.add(sph(.122, glass, side * 1.65, -.12, 2.2));
  return lights;
}

function pinwheel() {
  const wheel = group(-1.56, 1.93, 1.23, sph(.085, GOLD, 0, 0, .05), cbox(.069, .069, .35, WOOD, 0, 0, -.14));
  for (let i = 0; i < 4; i++) {
    const arm = group(0, 0, 0, cbox(.15, .37, .06, i % 2 ? '#f89b66' : MILK, .065, .22, 0, { rz: -.2 }));
    arm.rotation.z = i * Math.PI / 2;
    wheel.add(arm);
  }
  return wheel;
}

function dove() {
  return group(.42, 3.17, .52, sph(.16, MILK), sph(.105, '#fffdf8', .113, .13),
    sph(.02, WOOD, .17, .15, .08), cbox(.09, .07, .065, GOLD, .23, .11),
    cbox(.31, .13, .1, '#e6e6fa', -.09, 0, .095, { rz: -.21 }), cbox(.22, .08, .15, MILK, -.2, .025, 0, { rz: -.34 }));
}

function vane() {
  return group(0, 3, -.28, cyl(.035, .04, .68, GOLD), cbox(.92, .067, .06, GOLD, 0, .46),
    cbox(.2, .2, .08, RED, -.41, .46, 0, { rz: Math.PI / 4 }), cbox(.2, .2, .08, GOLD, .41, .46, 0, { rz: Math.PI / 4 }),
    cbox(.22, .22, .1, GOLD, 0, .76), cbox(.22, .22, .1, GOLD, 0, .76, .02, { rz: Math.PI / 4 }));
}
