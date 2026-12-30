// 奇妙料理屋 · 无尽模式的无标签台面：从左到右是做菜的顺序，物件本身就是按钮，火候、耐心、缺料只用颜色、图案和动作表示。
// 布局从后到前：客人 → 出餐架（铃铛、糖罐、盘子、外卖车）→ 两口锅 → 前台（五盘食材、两块案板、酱壶、回收桶、水槽）。
// 规则仍在 bistro.js；镜头和指针复用 touch-stations.js。显式接收 bistro 实例，不反向 import ./bistro.js。
import { THREE, cbox, box, cyl, sph, torus, group, glow, mat, disposeSceneResources } from '../core/kit.js';
import { app } from '../core/app.js';
import { S } from '../core/state.js';
import { audio } from '../core/audio.js';
import { ui } from '../ui/ui.js';
import { svg } from '../ui/components/svg.js';
import { h, clamp, angleLerp, squashPulse } from '../core/util.js';
import { icon } from '../core/icon-renderer.js';
import { Character, Momo, outfitToLook, randomNpcLook } from '../models/character.js';
import { openCyl, stackMesh } from '../models/kitchen-rush-items.js';
import { roomLights } from './common.js';
import { buildShopStage } from './shop-stage.js';
import { ingredientModel } from './bistro-decor.js';
import { BISTRO_AUTO_COST, BISTRO_REROLL_COST } from './bistro-rogue.js';
import { mountWorldLayer, addWorldTag, layoutWorldTags, fitStationCamera, pickAt, attachTouchPointer, objectScreenPoint } from './touch-stations.js';

const QUEUE_Z = -3.25, SERVE_Z = -2.1, SHELF_Y = 1.84, STOVE_Z = -0.62, BENCH_Z = 1.05, TOP = 1.12;
const TRAY_X = [-4.72, -3.78, -2.84, -1.9, -0.96], BOARD_X = [0.2, 1.46], SAUCE_X = 2.48, BIN_X = 3.34, SINK_X = 4.52, POT_X = [-1.12, 1.12];
const POT_BURN = 9, POT_OVER = 4.5;
const stretch = () => Math.min(1.2, Math.max(1, (app.width || innerWidth) / (app.height || innerHeight) / 1.75));
const HIT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const hitBox = (w, hgt, d, y = hgt / 2, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), HIT); m.position.set(0, y, z); return m; };
const empty = (g) => { while (g.children.length) g.remove(g.children[0]); };

// —— 菜品模型：没有菜名，所以每道菜必须一眼认得出 ——
const plate = (rim = '#f1dfcc') => [cyl(0.4, 0.3, 0.05, '#ffffff', 0, 0, 0, { seg: 22, cast: false }), torus(0.36, 0.022, rim, 0, 0.05, 0, { rx: Math.PI / 2, cast: false })];
const bowl = (liquid) => [
  cyl(0.38, 0.29, 0.05, '#ffffff', 0, 0, 0, { seg: 20, cast: false }), cyl(0.33, 0.2, 0.22, '#fffaf2', 0, 0.04, 0, { seg: 20 }), torus(0.32, 0.03, '#ffc2d4', 0, 0.26, 0, { rx: Math.PI / 2, cast: false }),
  cyl(0.29, 0.29, 0.03, mat(liquid, { rough: 0.25 }), 0, 0.245, 0, { seg: 20, cast: false })];
const steak = (x, z, s = 1) => group(x, 0.06, z,
  cbox(0.36 * s, 0.13, 0.27 * s, '#9c4a34', 0, 0.06, 0, { r: 0.06, ry: 0.3 }), cbox(0.3 * s, 0.02, 0.21 * s, '#c26a4c', 0, 0.13, 0, { r: 0.01, ry: 0.3, cast: false }),
  ...[-0.07, 0.03].map((d) => cbox(0.24 * s, 0.022, 0.028, '#6b2c20', d * 0.4, 0.14, d, { r: 0.008, ry: 0.75, cast: false })));
const prawn = (x, y, z, ry = 0) => group(x, y, z, torus(0.1, 0.05, '#ff8f55', 0, 0, 0, { rx: Math.PI / 2, cast: false }), cbox(0.08, 0.03, 0.09, '#ff6a3d', -0.1, 0, 0.07, { r: 0.01, ry, cast: false }), sph(0.045, '#ffe0c4', 0.1, 0, 0, { cast: false }));
const leaf = (x, z, s = 1) => sph(0.1 * s, s > 0.9 ? '#63c98a' : '#8fdcae', x, 0.1, z, { seg: 10, cast: false });
const slice = (x, z, ry = 0) => group(x, 0.09, z, cyl(0.1, 0.1, 0.035, '#f0544f', 0, 0, 0, { seg: 14, cast: false }), cyl(0.07, 0.07, 0.04, '#ff8b7a', 0, 0, 0, { seg: 12, cast: false }));
const DISH = {
  tomato_soup: () => [...bowl('#ef5148'), group(0, 0.18, 0, leaf(-0.04, 0, 0.75), leaf(0.08, 0.05, 0.95)), sph(0.03, '#fff3e4', -0.14, 0.27, 0.09, { cast: false }), sph(0.025, '#fff3e4', 0.15, 0.27, -0.08, { cast: false })],
  steak_plate: () => [...plate(), steak(-0.06, 0.03, 1.1), leaf(0.2, -0.12), leaf(0.25, 0.02, 0.8), leaf(0.1, -0.2, 0.8)],
  shrimp_bisque: () => [...plate('#ffd98a'), sph(0.24, '#ffd36b', 0, 0.06, 0.02, { seg: 14 }), prawn(-0.1, 0.26, 0.06), prawn(0.12, 0.24, -0.04, 0.6), slice(0.22, 0.17), slice(-0.24, 0.16)],
  surf_turf: () => [...plate('#e8c25a'), steak(-0.14, 0, 1), prawn(0.17, 0.14, 0.1), prawn(0.18, 0.14, -0.12, 0.6)],
  garden_platter: () => [cyl(0.4, 0.3, 0.05, '#e6f6ff', 0, 0, 0, { seg: 22, cast: false }), torus(0.36, 0.028, '#7cc6f2', 0, 0.05, 0, { rx: Math.PI / 2, cast: false }), leaf(-0.14, -0.1), leaf(0.02, -0.17, 0.8), leaf(-0.2, 0.06, 0.8), leaf(0.16, -0.1),
    ...[[0.1, 0.1], [-0.07, 0.13]].map(([x, z]) => cbox(0.17, 0.14, 0.13, '#ffd24a', x, 0.13, z, { r: 0.02, ry: x * 4 })), cbox(0.08, 0.08, 0.08, mat('#cfeeff', { opacity: 0.8, transparent: true }), 0.27, 0.1, 0.05, { r: 0.015, ry: 0.4, cast: false })],
  sauce_roast: () => [...plate('#c98a5a'), steak(0, -0.04, 1.25), slice(-0.2, 0.17), slice(0.02, 0.22), slice(0.23, 0.13)],
  truffle_soup: () => [...bowl('#a98566'), ...[[-0.06, 0.02], [0.1, -0.06]].map(([x, z]) => group(x, 0.26, z, cyl(0.035, 0.04, 0.08, '#fff3e0', 0, 0, 0, { seg: 8, cast: false }), sph(0.075, '#7a5138', 0, 0.09, 0, { cast: false })))],
};
export function dishModel(recipe, sauced = false) {
  const id = String(recipe?.id || '').replace(/^dish_/, '');
  const parts = DISH[id] ? DISH[id]() : [...bowl(recipe?.color || '#ff9a62'), ...(recipe?.ings || []).slice(0, 2).map((ing, i) => { const m = ingredientModel(ing); m.scale.setScalar(0.5); m.position.set(i ? 0.11 : -0.11, 0.22, 0.02); return m; })];
  if (sauced && recipe?.craft === 'sauce') parts.push(cbox(0.36, 0.04, 0.28, mat('#5b2412', { rough: 0.15 }), 0, 0.23, -0.04, { r: 0.02, ry: 0.3, cast: false }), cyl(0.05, 0.06, 0.03, mat('#5b2412', { rough: 0.15 }), 0.2, 0.09, 0.03, { seg: 10, cast: false }));
  return group(0, 0, 0, ...parts);
}
const img = (src) => h('img', { src, alt: '', draggable: 'false' });
const dishImg = (r) => img(icon('bistro:dish:' + r.id, () => dishModel(r), { yaw: 0.35, pitch: 0.72 }));
const ingImg = (id) => img(icon('bistro:ing:' + id, () => ingredientModel(id), { yaw: 0.45, pitch: 0.5 }));

const setPick = (bistro, obj, kind, index = 0) => {
  obj.userData.pick = { kind, index }; obj.userData.baseY = obj.position.y;
  bistro.stationPicks.push(obj);
  return obj;
};

export function buildBistroCounter(bistro) {
  const sc = bistro.scene, sx = (bistro.sx = stretch()), at = (x) => x * sx;
  bistro.stationPicks = [];
  bistro.map = { ...bistro.map, chop: { x: at(0.83), z: BENCH_Z }, stove: { x: 0, z: STOVE_Z }, pass: { x: 0, z: SERVE_Z }, crates: { x: at(-2.84), z: BENCH_Z }, bounds: [at(-5.2), at(5.2), -0.95, 0.05] };
  bistro.blocks = [{ x: 0, z: STOVE_Z, w: 4.6 * sx, d: 1.4 }]; bistro.waters = []; bistro.beltItems = [];
  // 站位：暖暖守左边备料，搭档在灶台和水槽之间来回，加成范围与原厨房一致
  bistro.counterStand = { nikki: [at(-3.95), -0.95], partner: [at(-2.8), -0.95] };
  bistro.counterSpots = { crate: [at(-3.4), -0.8], prep: [at(-3.4), -0.8], cook: [at(2.98), -0.8], serve: [at(2.98) + 1.85, -0.8], wash: [at(2.98) + 1.85, -0.8] };
  buildShopStage(sc, { w: 12.4 * sx, z0: SERVE_Z - 0.7, z1: 2.5, street: QUEUE_Z - 2.1, floor: '#fff4e6', plank: '#f7d9c4', trim: '#e9a184', pavement: '#fff5ea', kerb: '#f6d8e3', sky: '#fdeee6' });
  roomLights(sc, { ground: 0xffe6c9 });
  // 出餐架
  sc.add(box(9.0 * sx, SHELF_Y - 0.12, 0.86, '#fff8f0', 0, 0, SERVE_Z, { r: 0.08 }), box(9.2 * sx, 0.14, 1.06, '#c98a62', 0, SHELF_Y - 0.13, SERVE_Z, { r: 0.05 }), cbox(9.0 * sx, 0.03, 0.8, '#fff3e0', 0, SHELF_Y + 0.02, SERVE_Z, { r: 0.03, cast: false }));
  bistro.gateMat = [glow('#ffd463', '#ffb03a', 0.7, 1.9), mat('#ecc7b2')];
  bistro.gateStrip = cbox(9.2 * sx, 0.07, 0.07, bistro.gateMat[0], 0, SHELF_Y - 0.05, SERVE_Z + 0.52, { r: 0.02, cast: false });
  bistro.shelf = group(0, SHELF_Y + 0.035, SERVE_Z + 0.06);
  sc.add(bistro.gateStrip, bistro.shelf);
  // 前台
  sc.add(box(10.9 * sx, 0.14, 1.86, '#a66d46', 0, 0, BENCH_Z, { r: 0.05, cast: false }), box(10.76 * sx, 0.86, 1.76, '#fff8f0', 0, 0.14, BENCH_Z, { r: 0.08 }), box(11.04 * sx, 0.12, 1.96, '#deab84', 0, 1.0, BENCH_Z, { r: 0.05 }), cbox(11.06 * sx, 0.05, 0.08, '#ff9c7c', 0, 1.08, BENCH_Z + 0.97, { r: 0.02, cast: false }));
  // 五盘食材
  bistro.trays = bistro.ings.map((ing, i) => {
    const g = group(at(TRAY_X[i]), TOP, BENCH_Z + 0.06), heap = group(0, 0.17, 0);
    g.add(cbox(0.86, 0.2, 1.3, '#c68a5e', 0, 0.1, 0, { r: 0.06 }), cbox(0.74, 0.05, 1.16, ing.color, 0, 0.19, 0, { r: 0.04, cast: false }));
    for (const [x, z, ry, y] of [[-0.14, -0.3, 0.4, 0], [0.14, -0.08, 1.7, 0.02], [-0.1, 0.24, 2.9, 0.04]]) { const m = ingredientModel(ing.id); m.scale.setScalar(1.18); m.position.set(x, y, z); m.rotation.y = ry; heap.add(m); }
    g.add(heap, hitBox(0.92, 0.9, 1.6, 0.42));
    sc.add(g);
    setPick(bistro, g, 'crate', i).userData.pick.id = ing.id;
    return { g, heap };
  });
  // 两块案板 + 悬着的刀（要切）/ 空盘（两样切好可以直接装冷盘）
  const knife = () => { const k = group(0, 1.02, 0); k.add(cbox(0.4, 0.2, 0.035, '#e3ebf3', -0.12, 0, 0, { r: 0.03, cast: false }), cbox(0.24, 0.1, 0.07, '#8a5d3f', 0.2, 0.05, 0, { r: 0.03, cast: false })); k.visible = false; return k; };
  bistro.boardHolders = []; bistro.boardCues = [];
  bistro.boardNodes = BOARD_X.map((x, i) => {
    const g = group(at(x), TOP, BENCH_Z + 0.06), holder = group(0, 0.12, 0), k = knife(), p = group(0, 0.92, 0, ...plate('#7cc6f2'));
    p.visible = false;
    g.add(cbox(1.16, 0.09, 1.3, '#b9784c', 0, 0.045, 0, { r: 0.05 }), cbox(1.04, 0.03, 1.18, '#f3cfa6', 0, 0.095, 0, { r: 0.03, cast: false }), holder, k, p, hitBox(1.2, 0.95, 1.6, 0.42));
    sc.add(g); bistro.boardHolders.push(holder); bistro.boardCues.push({ knife: k, plate: p });
    return setPick(bistro, g, 'board', i);
  });
  bistro.autoChopArm = group(at(0.83), TOP, BENCH_Z - 0.72);
  const armBeam = group(0, 0.6, 0.3, cbox(at(2.2), 0.08, 0.1, '#f5c249', 0, 0, 0, { r: 0.03 }), ...[-0.63, 0.63].map((x) => cbox(0.36, 0.22, 0.04, '#e6eef7', at(x), -0.16, 0.12, { r: 0.01 })));
  const armGear = torus(0.2, 0.045, glow('#ffd76a', '#ff9a3c', 0.65, 1.5), 0, 0.66, -0.05);
  bistro.autoChopArm.add(...[-1, 1].map((s) => cyl(0.06, 0.08, 0.66, '#d99b2e', at(s * 1.02), 0, 0, { seg: 10 })), armBeam, armGear);
  bistro.autoChopArm.userData = { armBeam, armGear };
  sc.add(bistro.autoChopArm);
  // 灶台和两口锅
  const stove = group(0, 0, STOVE_Z);
  stove.add(box(4.5 * sx, 1.0, 1.36, '#6e5a68', 0, 0, 0, { r: 0.1 }), cbox(4.62 * sx, 0.12, 1.46, '#c3ccd6', 0, 1.04, 0, { r: 0.05 }), cbox(4.62 * sx, 0.06, 0.06, '#ff9c7c', 0, 0.96, 0.74, { r: 0.02, cast: false }));
  bistro.potMeshes = [];
  bistro.stoveNodes = POT_X.map((x0, i) => {
    const x = at(x0), fire = group(x, 1.1, 0), pot = group(x, 1.16, 0);
    const tongues = group(0, 0.02, 0);
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; tongues.add(cyl(0.02, 0.09, 0.2, glow(k % 2 ? '#ffe37a' : '#ff8c42', '#ff3b2f', 0.8, 2.3), Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6, { seg: 8, cast: false })); }
    const innerRing = torus(0.56, 0.035, glow('#ffe680', '#ff6b3d', 0.85, 2.5), 0, 0.02, 0, { rx: Math.PI / 2, cast: false });
    fire.add(innerRing, tongues); fire.userData = { innerRing, tongues }; fire.visible = false;
    const body = openCyl(0.5, 0.44, 0.48, '#d9e2ec', 0, { rough: 0.45, metal: 0.25 });
    pot.add(body, cyl(0.43, 0.43, 0.03, '#8f9ba8', 0, 0.01, 0, { seg: 18, cast: false }), torus(0.5, 0.04, '#b2bcc8', 0, 0.48, 0, { rx: Math.PI / 2, cast: false }), ...[-1, 1].map((s) => cbox(0.18, 0.06, 0.12, '#d99b2e', s * 0.57, 0.36, 0, { r: 0.02 })), hitBox(1.7, 1.3, 1.5, 0.3));
    pot.scale.setScalar(1.22);
    stove.add(torus(0.6, 0.035, '#49505c', x, 1.12, 0, { rx: Math.PI / 2, cast: false }), fire, pot);
    bistro.potMeshes.push({ fire, pot, fill: null, fillSig: '' });
    return setPick(bistro, pot, 'stove', i);
  });
  sc.add(stove);
  // 酱壶
  bistro.sauceJug = group(at(SAUCE_X), TOP, BENCH_Z + 0.1);
  const jug = group(0, 0, 0, cyl(0.27, 0.3, 0.42, '#d97b38', 0, 0, 0, { seg: 18 }), cyl(0.24, 0.24, 0.04, mat('#5b2412', { rough: 0.15 }), 0, 0.41, 0, { seg: 18, cast: false }), torus(0.27, 0.035, '#f0a868', 0, 0.42, 0, { rx: Math.PI / 2, cast: false }), torus(0.12, 0.035, '#b9602a', 0.32, 0.22, 0, { cast: false }), cbox(0.05, 0.5, 0.05, '#f3e3cc', -0.08, 0.6, -0.04, { r: 0.02, rz: 0.35, cast: false }));
  jug.scale.setScalar(1.1);
  bistro.sauceJug.add(jug, hitBox(0.8, 1.0, 1.6, 0.46));
  sc.add(setPick(bistro, bistro.sauceJug, 'sauce'));
  // 回收桶
  const sprout = sph(0.1, '#6fcf9f', 0, 0.62, 0, { cast: false }); sprout.scale.set(1.5, 0.5, 0.8);
  bistro.bin = group(at(BIN_X), TOP, BENCH_Z + 0.1, openCyl(0.27, 0.21, 0.4, '#8fcf9f', 0), cyl(0.22, 0.22, 0.03, '#4f9e6d', 0, 0.02, 0, { seg: 16, cast: false }), torus(0.27, 0.035, '#5fb27c', 0, 0.4, 0, { rx: Math.PI / 2, cast: false }), sprout, cbox(0.05, 0.16, 0.05, '#3f9a52', 0, 0.5, 0, { r: 0.02, cast: false }), hitBox(0.7, 0.9, 1.6, 0.42));
  sc.add(setPick(bistro, bistro.bin, 'bin'));
  // 水槽：脏盘堆在水里，点一下洗一个
  const sink = group(at(SINK_X), TOP, BENCH_Z + 0.04);
  bistro.sinkStack = group(-0.08, 0.1, 0.1);
  bistro.turboSinkRig = group(0, 0.85, 0.05);
  const sprayRotor = group(0, 0, 0, torus(0.26, 0.035, glow('#7fe7ff', '#38b6ff', 0.75, 1.6), 0, 0, 0, { rx: Math.PI / 2, cast: false }), cbox(0.54, 0.04, 0.06, '#e6f4ff', 0, 0, 0, { r: 0.02, cast: false }), cbox(0.06, 0.04, 0.54, '#e6f4ff', 0, 0, 0, { r: 0.02, cast: false }));
  bistro.turboSinkRig.add(sprayRotor); bistro.turboSinkRig.userData = { sprayRotor }; bistro.turboSinkRig.visible = false;
  bistro.suds = group(0, 0, 0, ...[[-0.44, 0.34, 0.12], [0.36, 0.4, 0.1], [0.42, 0.1, 0.08], [-0.4, -0.22, 0.09]].map(([x, z, r]) => sph(r, '#ffffff', x, 0.16, z, { seg: 10, cast: false })));
  sink.add(cbox(1.5, 0.2, 1.36, '#dfe8f0', 0, 0.06, 0, { r: 0.08 }), cbox(1.28, 0.06, 1.12, mat('#7fd0ee', { rough: 0.2 }), 0, 0.15, 0, { r: 0.05, cast: false }), cyl(0.05, 0.06, 0.6, '#c4d0db', 0.3, 0.1, -0.6, { seg: 10 }), cbox(0.08, 0.07, 0.42, '#c4d0db', 0.3, 0.7, -0.42, { r: 0.03 }), bistro.suds, bistro.sinkStack, bistro.turboSinkRig, hitBox(1.6, 1.1, 1.6, 0.46));
  bistro.sinkNode = setPick(bistro, sink, 'sink');
  sc.add(sink);
  // 架子两端：铃铛请客人、糖罐安抚、外卖车接急单
  const shelfAt = (x, ...kids) => { const g = group(at(x), SHELF_Y + 0.04, SERVE_Z + 0.06, ...kids, hitBox(0.96, 0.95, 0.95, 0.4)); sc.add(g); return g; };
  bistro.bell = setPick(bistro, shelfAt(-4.0, cyl(0.36, 0.4, 0.08, '#a66d46', 0, 0, 0, { seg: 18 }), sph(0.3, mat('#ffcf4a', { metal: 0.3, rough: 0.3 }), 0, 0.1, 0, { seg: 18 }), sph(0.065, '#fff3c4', 0, 0.43, 0, { cast: false })), 'bell');
  bistro.candies = group(0, 0.09, 0);
  ['#ff7fa8', '#ffd24f', '#7fd6a8', '#8fc7f5', '#c9a0f0'].forEach((c, i) => bistro.candies.add(sph(0.105, c, [-0.12, 0.12, 0, -0.1, 0.11][i], [0.03, 0.03, 0.16, 0.27, 0.27][i], [0.05, 0.05, -0.08, 0.04, -0.02][i], { seg: 10, cast: false })));
  bistro.candyJar = setPick(bistro, shelfAt(-2.98, cyl(0.28, 0.28, 0.05, '#ff9fbd', 0, 0, 0, { seg: 18 }), cyl(0.27, 0.27, 0.5, mat('#e9f7ff', { transparent: true, opacity: 0.32 }), 0, 0.05, 0, { seg: 18, cast: false }), cyl(0.29, 0.29, 0.07, '#ff9fbd', 0, 0.55, 0, { seg: 18, cast: false }), sph(0.07, '#ffffff', 0, 0.66, 0, { cast: false }), bistro.candies), 'candy');
  const wheel = (x) => group(x, 0.13, 0, cyl(0.13, 0.13, 0.08, '#4b4450', 0, 0, -0.04, { seg: 14, rx: Math.PI / 2, cast: false }), cyl(0.06, 0.06, 0.1, '#ffffff', 0, 0, -0.05, { seg: 10, rx: Math.PI / 2, cast: false }));
  bistro.scooter = setPick(bistro, shelfAt(3.95, wheel(-0.28), wheel(0.3), cbox(0.62, 0.09, 0.2, '#ff8f6b', 0, 0.2, 0, { r: 0.04 }), cbox(0.3, 0.2, 0.22, '#ff8f6b', -0.2, 0.32, 0, { r: 0.06 }), cbox(0.32, 0.3, 0.3, '#ffe08a', -0.22, 0.57, 0, { r: 0.04 }), cbox(0.08, 0.5, 0.1, '#ffb59c', 0.27, 0.4, 0, { r: 0.03, rz: 0.2 }), cbox(0.06, 0.06, 0.34, '#4b4450', 0.22, 0.66, 0, { r: 0.02 }), sph(0.06, glow('#fff3a8', '#ffd24f', 0.8, 2), 0.34, 0.5, 0, { cast: false })), 'scooter');
  // 主厨、搭档、大喵
  bistro.nikki = new Character(outfitToLook(bistro.outfit, { fabricThumb: S.dye?.dressPrints?.[bistro.outfit.dress]?.thumb }));
  bistro.nikki.root.position.set(bistro.counterStand.nikki[0], 0.12, -0.95); bistro.nikki.root.scale.setScalar(1.06);
  bistro.partnerCh = new Character(randomNpcLook(3));
  bistro.partnerCh.root.position.set(bistro.counterSpots.serve[0], 0.12, -0.8); bistro.partnerCh.root.scale.setScalar(1.04);
  bistro.partnerCh.root.add(hitBox(1.15, 1.25, 0.9, 1.45)); // 手机上他下半身被食材盘挡住，头和上身都算点中
  bistro.partnerCh.root.userData.pick = { kind: 'partner', index: 0 };
  bistro.stationPicks.push(bistro.partnerCh.root);
  bistro.momo = new Momo(); bistro.momo.root.position.set(at(-5.0), 0.6, -0.6);
  sc.add(bistro.nikki.root, bistro.partnerCh.root, bistro.momo.root);
  // 搭档头顶的小物件就是他正在帮的活：刀=备菜、火=看火、泡泡=洗碗
  const flame = group(0, 0, 0, sph(0.17, glow('#ffb347', '#ff7a2e', 0.6, 2), 0, 0, 0, { seg: 12, cast: false }), sph(0.1, glow('#ffe28a', '#ffc94f', 0.7, 2), 0, 0.17, 0.02, { seg: 10, cast: false }));
  const blade = knife(); blade.visible = true; blade.position.set(0, 0, 0);
  const foam = group(0, 0, 0, sph(0.15, '#aee6fb', -0.06, 0, 0, { cast: false }), sph(0.1, '#ffffff', 0.14, 0.08, 0.04, { cast: false }), sph(0.07, '#d8f4ff', 0.04, 0.2, 0, { cast: false }));
  bistro.partnerCues = [blade, flame, foam];
  sc.add(...bistro.partnerCues);
  bistro.guests = [null, null, null];
  // 点哪里的箭头
  bistro.coachArrow = group(0, 0, 0, cyl(0.3, 0.01, 0.36, '#ff5f93', 0, 0, 0, { seg: 18, cast: false }), cyl(0.13, 0.13, 0.3, '#ff5f93', 0, 0.34, 0, { seg: 12, cast: false }));
  bistro.coachArrow.rotation.x = -0.62; bistro.coachArrow.visible = false;
  sc.add(bistro.coachArrow);
  bistro.throwArcGroup = null;
}

// —— 界面层：客人气泡、锅圈、急单圈、开店前选卡 ——
export function mountBistroCounter(bistro) {
  bistro.hudEl.classList.add('bistro-counter');
  mountWorldLayer(bistro);
  bistro.hudEl.append(bistro.worldEl);
  bistro.potRings = POT_X.map((x) => { const el = h('div', { class: 'bc-ring', 'aria-hidden': 'true' }, h('i', { class: 'arc' }), h('span', { class: 'chips' })); addWorldTag(bistro, el, [x * bistro.sx, 1.6, STOVE_Z], 'mid'); return el; });
  bistro.rushEl2 = h('button', { type: 'button', class: 'bc-rush', 'aria-label': '闪送急单', onclick: () => tapBistroCounter(bistro, { kind: 'scooter' }) });
  addWorldTag(bistro, bistro.rushEl2, [3.95 * bistro.sx, SHELF_Y + 1.02, SERVE_Z], 'above');
  const orderFloor = el => (bistro.topBar || 52) + 4 + el.offsetHeight;
  bistro.guestEls = [0, 1, 2].map((i) => {
    const pic = h('div', { class: 'pics' }), ings = h('div', { class: 'ings' }), bar = h('i');
    const el = h('button', { type: 'button', class: 'bc-order', 'data-bistro-guest': i, onclick: () => tapBistroCounter(bistro, { kind: 'customer', index: i }) }, pic, ings, h('span', { class: 'cue' }), h('div', { class: 'bar' }, bar));
    addWorldTag(bistro, el, [(i - 1) * 2.75 * bistro.sx, 3.5, QUEUE_Z], 'above', orderFloor);
    return { el, pic, ings, bar, cue: el.querySelector('.cue'), sig: '' };
  });
  bistro.prepEl = h('div', { class: 'card bc-prep', role: 'dialog', 'aria-label': '开店准备' });
  bistro.cardBtn = h('button', { type: 'button', class: 'bc-cards', 'aria-label': '蓝图卡和设备', onclick: () => openPrep(bistro) }, svg('ticket'));
  bistro.hudEl.append(bistro.cardBtn, bistro.prepEl);
  bistro.statEl = h('span', { class: 'bc-stat' });
  bistro.hudEl.querySelector('.gtop')?.append(bistro.statEl);
  bistro.fitCamera = () => fitBistroCounter(bistro);
  attachTouchPointer(bistro, {
    targets: () => bistro.stationPicks,
    draggable: new Set(['crate', 'board', 'stove', 'dish', 'sauce', 'candy']),
    dropAt: (x, y) => { const g = document.elementFromPoint(x, y)?.closest?.('[data-bistro-guest]'); return g ? { kind: 'customer', index: +g.dataset.bistroGuest } : pickAt(bistro, x, y, bistro.stationPicks); },
    ghost: (p) => ghostFor(bistro, p),
  });
  // 按住案板就一直切
  const canvas = app.renderer?.domElement;
  if (canvas) {
    let timer = 0; const stop = () => { clearInterval(timer); timer = 0; };
    bistro.on(canvas, 'pointerdown', (e) => {
      stop(); if (bistro.prepPending) return;
      const p = pickAt(bistro, e.clientX, e.clientY, bistro.stationPicks);
      if (p?.kind === 'board' && bistro.boards[p.index]?.ing && !bistro.boards[p.index].done) timer = setInterval(() => { const b = bistro.boards[p.index]; if (!b.ing || b.done || !bistro.playing) { bistro.heldChop = !!b.done; stop(); } else bistro.chopAction(false, p.index); }, 260);
    });
    for (const n of ['pointerup', 'pointercancel', 'blur']) bistro.on(window, n, stop);
  }
  fitBistroCounter(bistro);
  requestAnimationFrame(() => fitBistroCounter(bistro)); setTimeout(() => !bistro.dead && fitBistroCounter(bistro), 400);
  bistro.on(window, 'resize', () => fitBistroCounter(bistro));
  openPrep(bistro);
}

function ghostFor(bistro, p) {
  const wrap = (...k) => h('span', { class: 'bistro-ghost' }, ...k);
  if (p.kind === 'crate') return wrap(ingImg(bistro.ings[p.index].id));
  if (p.kind === 'board') { const b = bistro.boards[p.index]; return b?.done ? wrap(ingImg(b.ing)) : null; }
  if (p.kind === 'stove') { const pot = bistro.pots[p.index]; return pot?.ings.length >= 2 && /cooked|over/.test(pot.state) ? wrap(dishImg(bistro.matchRecipe(pot.ings))) : null; }
  if (p.kind === 'dish') { const d = bistro.platedDishes[p.index]; return d ? wrap(dishImg(d.recipe)) : null; }
  if (p.kind === 'sauce') return wrap(svg('sauce'));
  if (p.kind === 'candy') return bistro.candyStock > 0 ? wrap(svg('candy')) : null;
  return null;
}

// 开店准备：设备二选一、蓝图卡（可锁、可重抽、可接着选）、传承卡三选一、三天挑战。打开时时间停住，按开始才计时
const PERK_LOOK = { golden_menu: ['coin', '小费', '+25%'], auto_busser: ['bubbles', '洗碗', '+50%'], vip_red_carpet: ['clock', '客人耐心', '+30%'] };
const DEVICE = {
  chop: ['自动切菜', () => group(0, 0, 0, cbox(0.9, 0.08, 0.6, '#c68a5e', 0, 0, 0, { r: 0.04 }), cbox(0.08, 0.7, 0.08, '#d99b2e', -0.4, 0.35, -0.2, { r: 0.02 }), cbox(0.6, 0.08, 0.1, '#f5c249', -0.12, 0.68, -0.2, { r: 0.03 }), cbox(0.4, 0.26, 0.05, '#e6eef7', 0.1, 0.5, -0.2, { r: 0.02 }), torus(0.13, 0.04, '#ffb03a', -0.4, 0.7, -0.12))],
  wash: ['自动洗碗', () => group(0, 0, 0, cbox(0.95, 0.24, 0.75, '#dfe8f0', 0, 0.12, 0, { r: 0.06 }), cbox(0.8, 0.05, 0.6, '#7fd0ee', 0, 0.23, 0, { r: 0.03 }), cyl(0.24, 0.2, 0.05, '#ffffff', 0, 0.32, 0, { seg: 16, rx: 0.5 }), sph(0.09, '#ffffff', -0.3, 0.3, 0.2), sph(0.07, '#ffffff', 0.3, 0.29, 0.2), torus(0.2, 0.035, '#38b6ff', 0, 0.68, 0, { rx: Math.PI / 2 }))],
};
const firstIcon = (text) => /\p{Extended_Pictographic}\uFE0F?/u.exec(text || '')?.[0] || '';
export function openPrep(bistro) {
  if (bistro.net) return;
  bistro.prepPending = true; bistro.prepSig = '';
  syncPrep(bistro);
}
export function closePrep(bistro) {
  if (!bistro.prepPending || !bistro.playing) return false;
  bistro.prepPending = false; bistro.idleT = 0;
  syncPrep(bistro); audio.sfx('go');
  return true;
}
export const togglePrep = (bistro) => (bistro.prepPending ? closePrep(bistro) : openPrep(bistro));
export function syncPrep(bistro) {
  const el = bistro.prepEl, on = !!bistro.prepPending && bistro.playing; // 倒数结束才能选
  if (!el) return;
  const opened = on && !el.classList.contains('on');
  el.classList.toggle('on', on);
  if (!on) return;
  const c = bistro.challenge, budget = bistro.kitchenBudget, perk = bistro.franchiseChoice, own = bistro.rogueliteCardObjs || [], draft = (bistro.rogueliteDraft || []).slice(0, 3);
  const sig = [draft.map((x) => x.id), bistro.lockedCard?.id, budget, bistro.autoChoice, bistro.upgrades.autoChop, bistro.upgrades.turboSink, perk, c?.day, c?.finished, own.length].join('|');
  if (bistro.prepSig === sig) return;
  bistro.prepSig = sig;
  const focus = el.contains?.(document.activeElement) ? document.activeElement.dataset.key : '';
  const btn = (key, cls, label, run, attrs, ...kids) => h('button', {
    type: 'button', class: cls, 'data-key': key, 'aria-label': label, title: label,
    onclick: (event) => {
      event.currentTarget.focus({ preventScroll: true });
      run();
      syncPrep(bistro);
      // 只有开店后才把焦点交回营业热键。准备对话框内继续操作同一项。
      if (bistro.prepPending) event.stopPropagation();
    },
    ...attrs,
  }, ...kids);
  const device = (kind) => {
    const has = kind === 'chop' ? bistro.upgrades.autoChop : bistro.upgrades.turboSink, off = !!bistro.autoChoice || budget < BISTRO_AUTO_COST;
    return btn('dev-' + kind, 'dev' + (has ? ' on' : off ? ' off' : ''), DEVICE[kind][0] + (has ? '，已装' : `，${BISTRO_AUTO_COST} 本局预算`), () => bistro.chooseAuto(kind), { 'data-bistro-auto': kind, 'aria-pressed': String(!!has), ...(off || has ? { disabled: true } : {}) },
      img(icon('bistro:dev:' + kind, DEVICE[kind][1], { yaw: 0.4, pitch: 0.45 })), h('em', {}, has ? svg('check') : [svg('coin'), BISTRO_AUTO_COST]));
  };
  const card = (x, i) => {
    const locked = bistro.lockedCard?.id === x.id;
    const label = locked ? `取消锁定${x.name}` : `锁定${x.name}，重抽时留下`;
    // 锁定会把蓝图移到首位，焦点跟着蓝图，避免连续按键锁错另一张。
    return h('div', { class: 'pick' + (locked ? ' locked' : ''), 'data-cat': x.category, 'data-bistro-card': x.id },
      btn('card-' + i, 'take', `${x.name}：${x.desc}`, () => bistro.draftRogueliteCard(x.id),
        { 'data-bistro-draft-slot': String(i) }, h('i', { 'aria-hidden': 'true' }, x.icon), h('b', {}, x.name), h('small', {}, x.desc)),
      btn('lock-' + x.id, 'lock', label, () => bistro.lockDraftCard(locked ? null : x.id),
        { 'data-bistro-lock': x.id, 'aria-pressed': String(locked) }, svg(locked ? 'check' : 'lock'), locked ? '已锁定' : '锁定'));
  };
  const perks = Object.keys(PERK_LOOK).map((id) => btn('perk-' + id, 'bc-chip' + (perk === id ? ' on' : perk ? ' off' : ''), PERK_LOOK[id][1] + PERK_LOOK[id][2] + '，三选一', () => bistro.activateFranchisePerk(id), { 'data-bistro-perk': id, 'aria-pressed': String(perk === id), ...(perk ? { disabled: true } : {}) }, svg(PERK_LOOK[id][0]), PERK_LOOK[id][2]));
  const day = btn('days', 'bc-chip trial' + (c ? ' on' : ''), c?.finished ? `三天挑战完成，奖金 ${c.bonus}` : c ? `三天挑战第 ${c.day} 天，点一下结束今天` : '三天挑战：每天重选设备，只留上一台，每天另发奖金', () => bistro.toggleChallenge(), { 'data-bistro-challenge': c ? String(c.day) : '0', 'aria-pressed': String(!!c), ...(c?.finished ? { disabled: true } : {}) }, svg('calendar'), dayPips(c));
  el.replaceChildren(
    h('div', { class: 'devs' }, device('chop'), device('wash')),
    h('div', { class: 'picks' }, ...draft.map(card)),
    h('button', { type: 'button', class: 'start', 'data-key': 'start', 'data-bistro-start': '', 'aria-label': '开店', onclick: () => closePrep(bistro) }, svg('play')),
    h('div', { class: 'extras' },
      h('span', { class: 'purse', 'aria-label': `本局预算 ${budget}`, 'data-bistro-budget': String(budget) }, svg('coin'), budget),
      draft.length > 0 && btn('reroll', 'bc-chip reroll', `重抽蓝图卡，${BISTRO_REROLL_COST} 本局预算`, () => bistro.rerollDraft(), { 'data-bistro-reroll': '1', ...(budget < BISTRO_REROLL_COST ? { disabled: true } : {}) }, svg('reroll'), `−${BISTRO_REROLL_COST}`),
      ...perks, day,
      own.length > 0 && h('span', { class: 'own', 'aria-label': '已选：' + own.map((x) => x.name).join('、') }, ...own.slice(-5).map((x) => h('i', {}, firstIcon(x.icon))))));
  if (opened) el.querySelector('.start')?.focus?.({ preventScroll: true });
  else if (focus) (el.querySelector(`[data-key="${focus}"]:not(:disabled)`) || el.querySelector('.start')).focus({ preventScroll: true });
}
const dayPips = (c) => [1, 2, 3].map((d) => h('i', { class: 'pip' + (c && (c.finished || d < c.day) ? ' done' : c && d === c.day ? ' now' : '') }));
// 顶栏只在有事时多出两样：差评记号、挑战第几天
function syncStats(bistro) {
  const c = bistro.challenge, live = c && !c.finished, sec = live ? Math.ceil(c.left) : 0, sig = `${bistro.strikes || 0}|${c?.day || 0}|${c?.finished ? 1 : 0}|${sec}`;
  if (bistro.statSig === sig) return;
  bistro.statSig = sig;
  bistro.statEl.replaceChildren(
    ...(bistro.strikes ? [h('span', { class: 'strikes', 'data-bistro-strikes': String(bistro.strikes), 'aria-label': `差评 ${bistro.strikes}，最多记 3 次` }, ...[1, 2, 3].map((n) => h('i', { class: n <= bistro.strikes ? 'on' : '' }, svg('strike'))))] : []),
    ...(c ? [h('span', { class: 'days', 'data-bistro-day': String(c.day), 'aria-label': live ? `三天挑战第 ${c.day} 天，还剩 ${sec} 秒` : '三天挑战完成' }, svg('calendar'), ...dayPips(c), live ? String(sec) : svg('check'))] : []));
}

// —— 点与拖 ——
const wantSlot = (bistro, recipe) => {
  const ok = (i) => i >= 0 && bistro.orders[i] && bistro.orderNeed(bistro.orders[i]).id === recipe?.id;
  if (ok(bistro.prioritySlot)) return bistro.prioritySlot;
  let best = -1; bistro.orders.forEach((o, i) => { if (ok(i) && (best < 0 || o.patience < bistro.orders[best].patience)) best = i; });
  return best;
};
const nope = (bistro, obj) => { audio.sfx('error'); if (obj) { obj.userData.shake = 0.32; (bistro.shaking ||= new Set()).add(obj); } return false; };
const potDone = (p) => p && p.ings.length >= 2 && (p.state === 'cooked' || p.state === 'over');
const coldPair = (bistro) => { const cold = bistro.recipes.find((r) => r.craft === 'cold'), d = bistro.boards.filter((b) => b.ing && b.done).map((b) => b.ing); return !!cold && d.length === 2 && [...d].sort().join() === [...cold.ings].sort().join(); };
const coldWanted = (bistro) => bistro.orders.some((o) => o && bistro.orderNeed(o).craft === 'cold') || bistro.deliveryRecipe?.craft === 'cold';

export function tapBistroCounter(bistro, pick) {
  if (!bistro.playing || bistro.prepPending || !pick) return false;
  bistro.idleT = 0;
  const i = pick.index ?? 0;
  if (pick.kind === 'crate') return bistro.boards.some((b) => !b.ing) ? bistro.takeIngredient(i) : nope(bistro, bistro.boardNodes[0]);
  if (pick.kind === 'board') {
    const b = bistro.boards[i];
    if (bistro.heldChop) { bistro.heldChop = false; return true; }
    if (!b.ing) return nope(bistro, bistro.trays[Math.max(0, bistro.findNeededIngredient())].g);
    if (!b.done) { bistro.chopCd = 0; return bistro.chopAction(false, i); }
    if (coldPair(bistro) && coldWanted(bistro)) return bistro.cleanPlates > 0 ? bistro.plateColdDish() : nope(bistro, bistro.sinkNode);
    return bistro.pots.some((p) => p.ings.length < 2 && p.state !== 'burnt' && p.state !== 'fire') ? bistro.throwToPot(false, i) : nope(bistro, bistro.stoveNodes[0]);
  }
  if (pick.kind === 'stove') {
    const p = bistro.pots[i];
    if (p.state === 'fire' || p.state === 'burnt') return bistro.plateFromPot(false, i);
    if (potDone(p)) return bistro.cleanPlates > 0 ? bistro.plateFromPot(false, i) : nope(bistro, bistro.sinkNode);
    const ready = bistro.boards.findIndex((b) => b.ing && b.done);
    return ready >= 0 && p.ings.length < 2 ? bistro.throwToPot(false, ready, i) : nope(bistro, bistro.stoveNodes[i]);
  }
  if (pick.kind === 'dish') {
    const d = bistro.platedDishes[i]; if (!d) return false;
    if (d.recipe.craft === 'sauce' && !d.sauce) return bistro.sauceDish();
    const slot = wantSlot(bistro, d.recipe);
    if (slot >= 0) return bistro.serveOrder(slot);
    return bistro.deliveryRecipe?.id === d.recipe.id ? bistro.serveOrder() : nope(bistro, bistro.shelf.children[i]);
  }
  if (pick.kind === 'sauce') return bistro.platedDishes.some((d) => d.recipe?.craft === 'sauce' && !d.sauce) ? bistro.sauceDish() : nope(bistro, bistro.sauceJug);
  if (pick.kind === 'sink') return bistro.dirtyPlates > 0 ? bistro.washPlate() : nope(bistro, bistro.sinkNode);
  if (pick.kind === 'bin') return bistro.discardKitchenItem() || nope(bistro, bistro.bin);
  if (pick.kind === 'bell') return (bistro.elapsed || 0) < (bistro.bellReadyAt || 0) ? nope(bistro, bistro.bell) : (squashPulse(bistro.bell, 0.2, 0.25, 1), bistro.ringCallBell());
  if (pick.kind === 'candy') return bistro.candyStock > 0 && !(bistro.candyCd > 0) ? !!bistro.giveCandy() : nope(bistro, bistro.candyJar);
  if (pick.kind === 'scooter') { const r = bistro.deliveryRecipe; if (!r) { bistro.deliveryBtn.click(); return true; } return bistro.platedDishes.some((d) => d.recipe.id === r.id) ? bistro.serveOrder() : nope(bistro, bistro.scooter); }
  if (pick.kind === 'partner') return bistro.cycleAiRole();
  if (pick.kind === 'customer') {
    const o = bistro.orders[i]; if (!o) return false;
    const need = bistro.orderNeed(o), d = bistro.platedDishes.find((x) => x.recipe.id === need.id);
    if (d) return need.craft === 'sauce' && !d.sauce ? bistro.sauceDish() : bistro.serveOrder(i);
    return bistro.markPriority(i);
  }
  return false;
}
export function dropBistroCounter(bistro, src, to) {
  if (!bistro.playing || bistro.prepPending || !src || !to) return false;
  bistro.idleT = 0;
  if (to.kind === 'bin') {
    if (src.kind === 'dish') { const [d] = bistro.platedDishes.splice(src.index, 1); if (d) bistro.platedDishes.unshift(d); return bistro.discardKitchenItem(); }
    const keep = bistro.platedDishes; const box0 = src.kind === 'board' ? bistro.boards[src.index] : bistro.pots[src.index];
    if (src.kind === 'board') Object.assign(box0, { ing: null, prog: 0, done: false }); else if (src.kind === 'stove') Object.assign(box0, { ings: [], prog: 0, state: 'idle', overT: 0 }); else return false;
    audio.sfx('remove'); bistro.platedDishes = keep; bistro.renderStations(); return true;
  }
  if (src.kind === 'crate' && (to.kind === 'board' || to.kind === 'stove')) return tapBistroCounter(bistro, src); // 生食材拖向锅也只先上案板
  if (src.kind === 'board' && to.kind === 'stove') { const b = bistro.boards[src.index]; if (!b?.ing) return false; if (!b.done) { bistro.chopCd = 0; return bistro.chopAction(false, src.index); } return bistro.throwToPot(false, src.index, to.index); }
  if (src.kind === 'board' && to.kind === 'dish') return coldPair(bistro) ? bistro.plateColdDish() : false;
  if (src.kind === 'stove' && to.kind === 'customer' && potDone(bistro.pots[src.index]) && bistro.cleanPlates > 0) { // 熟锅直接拖给客人：装盘、补酱、上菜一次做完
    if (!bistro.plateFromPot(false, src.index)) return false;
    if (bistro.platedDishes.some((d) => d.recipe?.craft === 'sauce' && !d.sauce)) bistro.sauceDish(true);
    return bistro.serveOrder(to.index);
  }
  if (src.kind === 'stove' && to.kind !== 'stove') return tapBistroCounter(bistro, src);
  if (src.kind === 'dish' && to.kind === 'customer') return bistro.serveOrder(to.index);
  if (src.kind === 'dish' && to.kind === 'scooter') return tapBistroCounter(bistro, to);
  if (src.kind === 'sauce') return tapBistroCounter(bistro, src);
  if (src.kind === 'candy' && to.kind === 'customer') return !!bistro.giveCandy(to.index);
  return false;
}
// 飘字只留数字；要改正的地方由物件自己晃
export function counterFloat(text, cls) { const n = /[+＋]\d+/.exec(String(text)); return n && cls !== 'bad' ? n[0].replace('＋', '+') : ''; }

// —— 每帧同步 ——
function syncShelf(bistro) {
  const n = Math.min(6, bistro.platedDishes.length + bistro.cleanPlates), sig = bistro.platedDishes.map((d) => d.recipe.id + (d.sauce ? 1 : 0)).join() + '|' + n;
  if (bistro.shelfSig !== sig) {
    bistro.shelfSig = sig;
    bistro.stationPicks = bistro.stationPicks.filter((o) => o.userData.pick.kind !== 'dish');
    empty(bistro.shelf); bistro.steam = [];
    const gap = Math.min(1.02, 4.9 / Math.max(n, 1)) * Math.min(1.1, bistro.sx);
    for (let i = 0; i < n; i++) {
      const d = bistro.platedDishes[i], g = group((i - (n - 1) / 2) * gap + 0.42, 0, 0);
      if (d) {
        const m = dishModel(d.recipe, d.sauce); m.scale.setScalar(1.12); g.add(m, hitBox(gap * 0.98, 1.0, 1.0, 0.4));
        const s = group(0, 0.42, 0, ...[-0.1, 0.1].map((x) => sph(0.055, mat('#ffffff', { transparent: true, opacity: 0.75 }), x, 0, 0, { cast: false }))); g.add(s); bistro.steam[i] = s;
        setPick(bistro, g, 'dish', i);
      } else g.add(...plate());
      bistro.shelf.add(g);
    }
  }
  if (bistro.sinkSig !== bistro.dirtyPlates) { bistro.sinkSig = bistro.dirtyPlates; empty(bistro.sinkStack); if (bistro.dirtyPlates) { const m = stackMesh(bistro.dirtyPlates, true); m.scale.setScalar(1.35); bistro.sinkStack.add(m); } }
}
function syncOrders(bistro) {
  bistro.guestEls.forEach((v, i) => {
    const o = bistro.orders[i], g = bistro.guests[i];
    v.el.classList.toggle('hide', !o || !(g?.here)); if (!o) return;
    const need = bistro.orderNeed(o), list = o.party ? o.recipes : [o.recipe], ready = bistro.platedDishes.some((d) => d.recipe.id === need.id && !(d.recipe.craft === 'sauce' && !d.sauce));
    const sig = list.map((r) => r.id).join() + (o.part || 0) + (o.guestTitle || '');
    if (v.sig !== sig) {
      v.sig = sig;
      v.pic.replaceChildren(...list.map((r, k) => h('span', { class: k < (o.part || 0) ? 'eaten' : k > (o.part || 0) ? 'later' : '' }, dishImg(r))));
      v.ings.replaceChildren(...need.ings.map((id) => ingImg(id)), ...(need.craft === 'sauce' ? [h('i', { class: 'sauce' }, svg('sauce'))] : []));
      v.el.setAttribute('aria-label', `${need.name}：${need.ings.map((id) => bistro.ings.find((x) => x.id === id)?.name).join('、')}${need.craft === 'sauce' ? '，要淋酱' : need.craft === 'cold' ? '，不用下锅' : ''}`);
    }
    const k = clamp(o.patience / o.max), prio = bistro.prioritySlot === i, cue = ready ? 'ok' : prio ? 'star' : o.guestTitle ? 'vip' : '';
    v.bar.style.transform = `scaleX(${k.toFixed(3)})`;
    v.el.classList.toggle('ready', ready); v.el.classList.toggle('prio', prio); v.el.dataset.mood = k > 0.58 ? 'good' : k > 0.3 ? 'mid' : 'low';
    if (v.cue.dataset.cue !== cue) { v.cue.dataset.cue = cue; v.cue.replaceChildren(...(cue ? [svg(cue === 'ok' ? 'check' : cue === 'vip' ? 'crown' : 'star')] : [])); }
  });
}
function syncPots(bistro) {
  bistro.pots.forEach((p, i) => {
    const el = bistro.potRings[i], full = p.need + POT_BURN;
    el.classList.toggle('hide', !p.ings.length && p.state === 'idle');
    const st = p.state === 'fire' || p.state === 'burnt' ? 'burnt' : p.state === 'over' ? 'over' : p.state === 'cooked' ? 'good' : p.ings.length < 2 ? 'half' : 'raw';
    const k = st === 'burnt' ? 1 : (st === 'good' || st === 'over' ? p.need + p.overT : Math.min(p.prog, p.need)) / full;
    el.dataset.st = st; el.style.setProperty('--k', k.toFixed(3)); el.style.setProperty('--lo', st === 'burnt' ? 0 : (p.need / full).toFixed(3)); el.style.setProperty('--hi', st === 'burnt' ? 0 : (bistro.upgrades.smartPot ? 1 : (p.need + POT_OVER) / full).toFixed(3));
    const sig = st + p.ings.join(); const chips = el.lastChild;
    if (chips.dataset.sig !== sig) { chips.dataset.sig = sig; chips.replaceChildren(...(st === 'half' && p.ings.length ? [h('span', {}, ingImg(p.ings[0])), h('span', { class: 'gap' })] : st === 'burnt' ? [h('span', { class: 'big wet' }, svg('drop'))] : p.ings.length ? [h('span', { class: 'big' }, dishImg(bistro.matchRecipe(p.ings)))] : [])); }
  });
}
function stepGuests(bistro, dt) {
  bistro.orders.forEach((o, i) => {
    let g = bistro.guests[i];
    if (g && g.order !== o && !g.out) { g.out = true; g.here = false; }
    if (!g && o) { const ch = new Character(randomNpcLook((bistro.guestNo = (bistro.guestNo || 0) + 1) * 3 + i)); ch.root.scale.setScalar(1.2); ch.root.position.set((i < 1 ? -1 : 1) * 9.5, 0.7, QUEUE_Z); ch.root.userData.pick = { kind: 'customer', index: i }; bistro.scene.add(ch.root); bistro.stationPicks.push(ch.root); g = bistro.guests[i] = { ch, order: o }; }
    if (!g) return;
    const pos = g.ch.root.position, goal = g.out ? (pos.x < 0 ? -11 : 11) : (i - 1) * 2.75 * bistro.sx, dx = goal - pos.x;
    pos.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * (g.out ? 9 : 7.5));
    g.ch.targetMove = Math.abs(dx) > 0.05 ? 1 : 0;
    g.ch.root.rotation.y = angleLerp(g.ch.root.rotation.y, Math.abs(dx) > 0.05 ? Math.sign(dx) * Math.PI / 2 : 0, Math.min(1, dt * 9));
    if (Math.abs(dx) < 0.05) { if (g.out) { bistro.scene.remove(g.ch.root); disposeSceneResources(g.ch.root); bistro.stationPicks = bistro.stationPicks.filter((x) => x !== g.ch.root); bistro.guests[i] = null; return; } g.here = true; }
    g.ch.update?.(dt);
  });
}
export function updateBistroCounter(bistro, dt = 0) {
  if (!bistro.guestEls) return;
  syncPrep(bistro); syncStats(bistro);
  const t = (bistro.cueT = (bistro.cueT || 0) + dt), now = bistro.elapsed || 0;
  bistro.idleT = (bistro.idleT || 0) + dt;
  stepGuests(bistro, dt); syncShelf(bistro); syncOrders(bistro); syncPots(bistro);
  const cold = coldPair(bistro) && coldWanted(bistro);
  bistro.boards.forEach((b, i) => {
    const c = bistro.boardCues[i];
    c.knife.visible = !!b.ing && !b.done; c.knife.position.y = 1.0 + Math.abs(Math.sin(t * 6 + i)) * 0.14; c.knife.rotation.z = -0.25;
    c.plate.visible = cold; c.plate.position.y = 0.92 + Math.sin(t * 5 + i) * 0.06;
    bistro.boardHolders[i].position.y = 0.12 + (b.done && !cold ? Math.abs(Math.sin(t * 5 + i)) * 0.12 : 0);
  });
  const need = bistro.boards.some((b) => !b.ing) ? bistro.findNeededIngredient() : -1;
  bistro.trays.forEach((tr, i) => { tr.heap.position.y = 0.17 + (i === need ? Math.abs(Math.sin(t * 4.5)) * 0.14 : 0); });
  const rest = (g, down) => { g.position.y += (g.userData.baseY - (down ? 0.3 : 0) - g.position.y) * Math.min(1, dt * 10); };
  rest(bistro.bell, now < (bistro.bellReadyAt || 0)); rest(bistro.candyJar, bistro.candyCd > 0 || !bistro.candyStock);
  bistro.candies.children.forEach((c, i) => { c.visible = i < bistro.candyStock; });
  bistro.sauceJug.rotation.z = bistro.platedDishes.some((d) => d.recipe?.craft === 'sauce' && !d.sauce) ? Math.sin(t * 10) * 0.13 : 0;
  const wash = bistro.dirtyPlates > 0 && bistro.cleanPlates <= 0;
  bistro.sinkStack.position.y = 0.1 + (wash ? Math.abs(Math.sin(t * 5)) * 0.16 : 0); bistro.suds.visible = bistro.dirtyPlates > 0;
  bistro.steam?.forEach((s, i) => { const hot = bistro.platedDishes[i]?.hotT > 0; if (s) { s.visible = hot; s.children.forEach((m, k) => { const u = (t * 0.9 + k * 0.5) % 1; m.position.y = u * 0.42; m.scale.setScalar(1.1 - u * 0.8); }); } });
  bistro.gateStrip.material = bistro.gateMat[bistro.gateState().open ? 0 : 1];
  const pp = bistro.partnerCh.root.position; bistro.partnerCues.forEach((c, i) => { c.visible = !bistro.coop && i === bistro.aiRoleIdx; c.position.set(pp.x + 0.6, 2.05 + Math.sin(t * 3) * 0.05, pp.z + 0.3); });
  if (!bistro.nikki.targetMove) bistro.nikki.root.rotation.y = angleLerp(bistro.nikki.root.rotation.y, 0.5, Math.min(1, dt * 6));
  if (!bistro.partnerCh.targetMove) bistro.partnerCh.root.rotation.y = angleLerp(bistro.partnerCh.root.rotation.y, -0.5, Math.min(1, dt * 6));
  for (const o of bistro.shaking || []) { o.userData.shake -= dt; o.rotation.y = o.userData.shake > 0 ? Math.sin(o.userData.shake * 45) * 0.12 : 0; if (o.userData.shake <= 0) bistro.shaking.delete(o); }
  // 急单圈
  const r = bistro.deliveryRecipe, el = bistro.rushEl2; el.classList.toggle('hide', !r);
  if (r) { if (el.dataset.id !== r.id) { el.dataset.id = r.id; el.replaceChildren(dishImg(r)); } const k = bistro.deliveryOrder.left / (bistro.deliveryOrder.timeLimit || 18); el.style.setProperty('--k', k.toFixed(3)); el.classList.toggle('low', k < 0.34); el.classList.toggle('ready', bistro.platedDishes.some((d) => d.recipe.id === r.id)); }
  bistro.cardBtn.classList.toggle('new', !bistro.rogueliteCardObjs?.length || (!bistro.autoChoice && bistro.kitchenBudget >= BISTRO_AUTO_COST));
  // 头两单或停手 4 秒时，箭头指出下一步点哪里
  const rec = !bistro.prepPending && bistro.playing && ((bistro.served < 2 && bistro.idleT > 0.6) || bistro.idleT > 4) ? bistro.nextRecommendation()?.at : null;
  const aim = rec && (rec.kind === 'crate' ? bistro.trays[rec.index]?.g : rec.kind === 'board' ? bistro.boardNodes[rec.index] : rec.kind === 'stove' ? bistro.stoveNodes[rec.index] : rec.kind === 'sink' ? bistro.sinkNode : rec.kind === 'plate' ? bistro.shelf.children[0] : null);
  bistro.coachArrow.visible = !!aim;
  if (aim) { aim.getWorldPosition(bistro.coachArrow.position); const lift = 1.0 + Math.abs(Math.sin(t * 4)) * 0.2; bistro.coachArrow.position.y += lift * 0.81; bistro.coachArrow.position.z -= lift * 0.58 - 0.25; }
  if ((bistro.barT = (bistro.barT || 0) - dt) <= 0) {
    bistro.barT = 0.4;
    bistro.topBar = bistro.hudEl.querySelector('.gtop')?.getBoundingClientRect?.().bottom || 52;
  }
  layoutWorldTags(bistro);
}

export function fitBistroCounter(bistro) {
  if (!bistro.potRings) return;
  const W = app.width || innerWidth, H = app.height || innerHeight, sx = bistro.sx;
  const pitch = H < 500 ? 0.64 : Math.min(0.86, Math.max(0.64, 1.16 - W / H * 0.28));
  const paw = bistro.momoSkillBtn?.getBoundingClientRect?.();
  if (paw?.height) { bistro.cardBtn.style.top = Math.round(paw.bottom + 8) + 'px'; bistro.cardBtn.style.right = Math.round(W - (paw.left + paw.right) / 2 - 24) + 'px'; }
  const bar = (bistro.topBar = bistro.hudEl.querySelector('.gtop')?.getBoundingClientRect?.().bottom || 52);
  const pts = []; for (const x of [-5.5 * sx, 5.5 * sx]) pts.push([x, 0.55, BENCH_Z + 0.98], [x, TOP, BENCH_Z + 0.98], [x * 0.84, SHELF_Y + 0.6, SERVE_Z], [x * 0.84, 2.5, QUEUE_Z]);
  fitStationCamera(bistro, pts, { pitch, bottom: 4, top: H < 500 ? bar + 44 : Math.max(bar + 110, H * 0.27) });
  const a = app.project(new THREE.Vector3(POT_X[0] * sx, 1.6, STOVE_Z), bistro.camera), b = app.project(new THREE.Vector3(POT_X[0] * sx + 0.78, 1.6, STOVE_Z), bistro.camera);
  for (const el of bistro.potRings) el.style.setProperty('--size', Math.round(Math.max(56, Math.abs(b.x - a.x) * 2)) + 'px');
}
export const counterScreenPoint = (bistro, kind, index = 0) => {
  const o = kind === 'dish' || kind === 'plate' ? bistro.shelf.children[index] : bistro.stationPicks.find((x) => x.userData.pick.kind === kind && x.userData.pick.index === index);
  return objectScreenPoint(bistro, o, 0.2);
};
