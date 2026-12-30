// 每户的橱窗在门廊右侧。碰撞和交互只在主人发来邀请时启用，老存档走同一入口。
import { box, cbox, cyl, group, mergeStatic, glow } from '../../core/kit.js';
import { S, bus } from '../../core/state.js';
import { cornerSite, streetProgress } from '../../shared/resident-corners.js';
import { cornerPiece } from '../../models/corner-pieces.js';
import { registerCameraBlocker } from './occlusion.js';
import { reserveMeadow } from './gardens.js';

const PAPER = '#fff7db', RIM = '#ac6842', HONEY = '#ffcb5a';
const ignoreRay = () => {};

export function installResidentCorners(game) {
  const town = game.town;
  const street = streetProgress(S);
  const fronts = street.homes.map(item => displayAtHome(game, item));
  const garlands = festivalLights(town, street.homes);
  const sync = () => {
    const progress = streetProgress(S);
    progress.homes.forEach((home, i) => fronts[i](home, progress.finished === progress.total));
    garlands.visible = progress.complete;
  };
  for (const event of ['reqTurnedIn', 'cornerChanged', 'reset', 'stateReplaced']) bus.on(event, sync);
  sync();
}

function displayAtHome(game, { id, kit }) {
  const { town } = game, { x, z, door } = cornerSite(id);
  const holder = group(), stand = group();
  holder.name = 'corner-' + id;
  holder.userData.noMerge = true;
  holder.add(stand);
  town.place(holder, x, z);
  const coverFlowers = reserveMeadow(town, x, z, 2.26, .98);
  const showcase = new Map();
  const action = { id: door.atId, x: door.x, z: door.z, r: 0, label: kit.name + '的橱窗',
    act: () => game.ui.cornerPanel(id) };
  town.inter.push(action);
  let wall = null, crest;
  return (home, golden) => {
    holder.visible = !!home.count;
    coverFlowers(holder.visible);
    action.r = home.count ? door.radius : 0;
    if (!home.count) {
      if (wall) town.rects = town.rects.filter(r => r !== wall);
      wall = null;
      return;
    }
    wall ||= town.addRect(x - .86, x + .86, z - .38, z + .29, 'corner');
    const key = home.shown || 'draft';
    if (!showcase.has(key)) {
      const front = key === 'draft' ? sketchStand(kit) : finishedStand(kit, kit[key]);
      mergeStatic(front, [], { bakeColors: true });
      showcase.set(key, front);
      stand.add(front);
    }
    for (const [kind, model] of showcase) model.visible = kind === key;
    if (golden && !crest) {
      crest = cornerPiece('star');
      crest.position.set(0, 1.91, .08);
      crest.scale.setScalar(.46);
      mergeStatic(crest, [], { bakeColors: true });
      stand.add(crest);
    }
    if (crest) crest.visible = golden;
    // 外层显隐由委托进度决定，镜头只控制内层，换展或换档不会复活空橱窗。
    registerCameraBlocker(town, stand, [town.homeMarks[id]]);
    holder.userData.featured = home.shown;
    action.sub = home.todo ? '布置' + kit[home.todo].title : kit[home.shown].title + ' · 换展';
    action.targetState = key;
  };
}

function sketchStand(kit) {
  const frame = group(0, 0, 0,
    box(1.43, .21, .58, kit.ink, 0, .015, 0),
    box(.12, 1.16, .14, RIM, 0, .2, 0),
    cbox(1.3, .84, .14, kit.tint, 0, .97, .02),
    cbox(1.14, .7, .05, PAPER, 0, .97, .1),
    cbox(1.51, .08, .32, RIM, 0, .53, .076));
  const letter = cornerPiece('mail');
  letter.scale.setScalar(.75);
  letter.position.set(0, .695, .16);
  letter.rotation.z = .08;
  frame.add(letter);
  for (const side of [-1, 1]) {
    const bud = cornerPiece('sprout');
    bud.scale.setScalar(.53);
    bud.position.set(.51 * side, .166, .068);
    frame.add(bud);
  }
  return frame;
}

function finishedStand(kit, plan) {
  const w = plan.width, width = w === 2 ? 1.59 : 1.93;
  const front = group(0, 0, 0, box(width, .27, .67, kit.ink, 0, .015),
    box(width - .11, 1.46, .08, kit.tint, 0, .265, -.248));
  for (const side of [-1, 1]) front.add(box(.083, 1.54, .55, kit.ink, side * (width - .1) / 2, .225));
  for (const y of [.27, .985, 1.695]) front.add(box(width, .066, .64, PAPER, 0, y));
  for (let i = 0; i < 7; i++) {
    const color = i % 2 === 0 ? kit.ink : PAPER, x = (i - 3) * width / 7;
    front.add(cbox(width / 7, .11, .89, color, x, 1.875, .05, { rx: .21 }),
      cbox(width / 7, .17, .12, color, x, 1.706, .477, { r: .04 }));
  }
  for (let i = 0; i < plan.layout.length; i++) {
    const piece = cornerPiece(kit.pieces[plan.layout[i]][0]);
    piece.position.set((i % w - (w - 1) / 2) * (width - .17) / w, i < w ? 1.06 : .34, .058);
    piece.scale.setScalar(w === 2 ? .56 : .49);
    front.add(piece);
  }
  return front;
}

// 六户至少各展出一款，巷子里的两串灯一起亮起来。没有额外的领奖状态。
function festivalLights(town, homes) {
  const lights = group();
  lights.name = 'corner-garlands';
  lights.userData.noMerge = true;
  town.scene.add(lights);
  const glass = glow('#ffec96', '#ffcf57', .14, 1.2);
  for (const home of homes) {
    const { x, z } = cornerSite(home.id);
    const next = homes.find(h => cornerSite(h.id).z === z && cornerSite(h.id).x > x);
    if (!next) continue;
    const length = cornerSite(next.id).x - x;
    const strand = group();
    lights.add(strand);
    for (let i = 0; i < 8; i++) {
      const t = (i + .5) / 8, px = x + t * length, y = 2.92 - .47 * Math.sin(t * Math.PI);
      const slope = -.47 * Math.PI * Math.cos(t * Math.PI) / length;
      strand.add(cbox(length / 8 + .035, .029, .033, RIM, px, y, z, { rz: slope }),
        cyl(.055, .117, .135, HONEY, px, y - .145, z, { seg: 8 }),
        cyl(.104, .079, .148, i % 2 ? glass : home.kit.tint, px, y - .29, z, { seg: 8 }));
    }
    mergeStatic(strand, [], { bakeColors: true });
    // 细灯泡不单独挡镜头，否则沿街走过每盏灯都会让整段灯串闪一下。
    strand.traverse(part => { if (part.isMesh) part.raycast = ignoreRay; });
    registerCameraBlocker(town, strand, [town.homeMarks[home.id], town.homeMarks[next.id]]);
  }
  return lights;
}
