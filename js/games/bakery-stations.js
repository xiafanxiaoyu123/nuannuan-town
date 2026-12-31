// 麦香面包房 · 台面工位（点和拖操作的 3D 物件）、不靠文字的状态提示，以及让整套工位刚好铺满屏幕的镜头。
// 布局从后到前：客人排队 → 出餐架（试吃盘、盘子、保温灯）→ 火力阀和一排烤炉 → 前台（面团盆、案板、三色糖霜、注馅器、割包刀、水雾瓶）。
// 每个可点物件挂 userData.pick = { kind, index }；规则在 bakery.js，指针在 bakery-input.js，这里只管摆放与显示。
// 镜头适配、指针翻译的通用部分在 touch-stations.js。
// 显式接收 bakery 实例，不反向 import ./bakery.js。
import { THREE, mat, cbox, box, cyl, sph, torus, group, glow } from '../core/kit.js';
import { app } from '../core/app.js';
import { h } from '../core/util.js';
import { bread } from '../live/props.js';
import { mountWorldLayer, addWorldTag, layoutWorldTags, fitStationCamera, objectScreenPoint } from './touch-stations.js';

export const QUEUE_Z = -3.2, SERVE_Z = -2.05, OVEN_Z = -0.72, BENCH_Z = 1.05, BENCH_TOP = 1.12, SHELF_Y = 1.98, BOARD_X = -1.28;
// 宽屏把工位横向摊开（只摊位置，不拉伸模型）：16:10 左右不摊，越宽摊得越开，最多 1.2 倍
export const layoutStretch = (aspect = (app.width || innerWidth) / (app.height || innerHeight)) => Math.min(1.2, Math.max(1, aspect / 1.75));
export const customerSpots = (sx = 1) => [-2.8 * sx, 0, 2.8 * sx];
export const DISPLAY_POS = [0, SHELF_Y + 0.07, SERVE_Z + 0.08];
export const ovenX = (i, n, sx = 1) => (i - (n - 1) / 2) * (n > 3 ? 1.72 : 2.08) * sx;
// 炉温只用颜色和火苗数表示：面团盆的盆沿与最合适的烤炉同色
export const HEAT_LOOK = { high: { color: '#ee7a66', flames: 3 }, std: { color: '#f4bd45', flames: 2 }, slow: { color: '#79bfe6', flames: 1 } };

const makeHitBox = (w, hgt, d, y = hgt / 2) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.position.y = y;
  return m;
};
// 读屏区保留完整的状态说明，工位短标签只提示眼前能做的动作。
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
function addState(bakery, cls, attrs = {}) {
  const el = h('span', { class: cls, ...attrs });
  bakery.stateEl.append(el);
  return { el };
}

const setPick = (bakery, obj, kind, index = 0) => {
  obj.userData.pick = { kind, index };
  obj.userData.baseY = obj.position.y;
  bakery.stationPicks.push(obj);
  return obj;
};

// 文字贴在工位下沿。指针仍然由原网格拾取，标签不会拦截点按或拖动。
function mountWorkCaptions(bakery, flavors) {
  const labels = {};
  const add = (kind, index, pos, text) => {
    const el = h('span', { class: 'bk-caption', 'data-bake-tool': kind, 'aria-hidden': 'true' }, text);
    const point = addWorldTag(bakery, el, pos, 'mid');
    (labels[kind] ||= [])[index] = point;
  };
  const front = {
    basin: ['面团', '面团'], board: ['放面团', '放面团'],
    glaze: flavors.map(f => f.name.replace(f.icon, '').slice(0, 2)),
    filler: ['注馅'], knife: ['割包'], mist: ['降温'],
  };
  for (const item of bakery.stationPicks) {
    const { kind, index } = item.userData.pick;
    if (!front[kind]) continue;
    const x = item.getWorldPosition(new THREE.Vector3()).x;
    add(kind, index, [x, BENCH_TOP, BENCH_Z + 0.78], front[kind][index]);
  }
  const sx = bakery.sx;
  const knobX = bakery.stationPicks.find(o => o.userData.pick.kind === 'knob').position.x;
  add('knob', 0, [knobX, 1.25, OVEN_Z + 0.64], '调火');
  add('partner', 0, [4.45 * sx, 1.25, OVEN_Z + 0.64], '搭档');
  add('warmer', 0, [3.98 * sx, SHELF_Y, SERVE_Z + 0.56], '保温');
  add('tasting', 0, [-3.98 * sx, SHELF_Y, SERVE_Z + 0.56], '试吃');
  bakery.workCaptions = labels;
}

export function syncShelfCaptions(bakery, titles) {
  if (!bakery.workCaptions) return;
  const items = bakery.workCaptions.bread ||= [];
  const slots = Math.max(bakery.displayMax, titles.length);
  while (items.length < titles.length) {
    const el = h('span', { class: 'bk-caption', 'data-bake-tool': 'bread', 'aria-hidden': 'true' });
    items.push(addWorldTag(bakery, el, [0, SHELF_Y, SERVE_Z + 0.56], 'mid'));
  }
  items.forEach(({ pos, el }, i) => {
    el.hidden = i >= titles.length;
    setText(el, titles[i] || '');
    pos.x = (i - (slots - 1) / 2) * shelfGap(slots);
  });
  if (!titles.length || !bakery.controls?.isConnected) return;
  layoutWorldTags(bakery);
  positionPreorder(bakery);
}

function updateToolCaptions(bakery) {
  const labels = bakery.workCaptions;
  if (!labels) return;
  for (const { el } of labels.glaze) {
    el.hidden = !!bakery.net;
    el.classList.toggle('resting', bakery.glazeCd > 0);
  }
  labels.knife[0].el.hidden = !!bakery.shapeUsed;
  setText(labels.knob[0].el, bakery.flame.id === 'quick' ? '改慢烤' : '改快烤');
  setText(labels.warmer[0].el, bakery.warmerActive ? '关保温' : '保温');
  setText(labels.mist[0].el, bakery.coolCd > 0 ? '冷却中' : '降温');
  const partner = labels.partner[0].el;
  partner.hidden = !!bakery.net || bakery.coop;
  setText(partner, bakery.aiPriority === 'oven' ? '守炉中' : '裱花中');
}

// 工位全部摆在一条前台上，从左到右就是做面包的顺序：面团盆 → 案板 → 三色糖霜 → 注馅 → 割包刀 → 水雾。
// 盆沿颜色对应最合适的烤炉，悬着的刷子表示要刷蛋液，工具沉下去表示还在歇。
export function buildBakeryStations(bakery, sc, glazeFlavors) {
  const sx = bakery.sx || 1;
  bakery.stationPicks = [];
  mountWorldLayer(bakery);
  bakery.stateEl = h('div', { class: 'bk-read' });
  const top = BENCH_TOP;
  // 出餐架：抬高到烤炉上方，客人站在架子后面，点面包就交单
  sc.add(
    box(9.0 * sx, SHELF_Y - 0.12, 0.86, '#fff8f0', 0, 0, SERVE_Z, { r: 0.08 }),
    box(9.2 * sx, 0.14, 1.06, '#deb084', 0, SHELF_Y - 0.13, SERVE_Z, { r: 0.05 }),
    cbox(9.2 * sx, 0.06, 0.07, '#ffa6c4', 0, SHELF_Y - 0.05, SERVE_Z + 0.52, { r: 0.02, cast: false }),
    cbox(9.0 * sx, 0.03, 0.8, '#fff3e0', 0, SHELF_Y + 0.02, SERVE_Z, { r: 0.03, cast: false }),
  );
  bakery.plateRoot = group(0, SHELF_Y + 0.035, SERVE_Z + 0.08);
  sc.add(bakery.plateRoot);
  // 前台
  sc.add(
    box(10.5 * sx, 0.14, 1.86, '#a66d46', 0, 0, BENCH_Z, { r: 0.05, cast: false }),
    box(10.36 * sx, 0.86, 1.76, '#fff8f0', 0, 0.14, BENCH_Z, { r: 0.08 }),
    box(10.64 * sx, 0.12, 1.96, '#e6bc94', 0, 1.0, BENCH_Z, { r: 0.05 }),
    cbox(10.66 * sx, 0.05, 0.08, '#ffa6c4', 0, 1.08, BENCH_Z + 0.97, { r: 0.02, cast: false }),
  );
  const at = (x) => x * sx;
  // 面团盆 ×2
  bakery.basins = [0, 1].map((mi) => {
    const x = at(mi === 0 ? -4.38 : -3.16);
    const g = group(x, top, BENCH_Z + 0.1), mesh = group();
    mesh.scale.setScalar(1.08);
    const rim = torus(0.5, 0.062, '#ffa6c4', 0, 0.34, 0, { rx: Math.PI / 2, cast: false });
    mesh.add(torus(0.37, 0.035, '#c9935f', 0, 0.03, 0, { rx: Math.PI / 2, cast: false }), cyl(0.5, 0.36, 0.34, '#fffdf9', 0, 0, 0, { seg: 18 }), rim);
    const dough = group(0, 0.2, 0);
    mesh.add(dough);
    g.add(mesh, makeHitBox(1.16, 0.9, 1.5, 0.42));
    sc.add(g);
    setPick(bakery, g, 'basin', mi);
    return { g, dough, rim, tag: addState(bakery, 'bk-basin', { 'data-bake-dough': '' }) };
  });
  // 免费面团：台面前沿的小圆点，用一篮灭一颗
  bakery.doughPips = Array.from({ length: 6 }, (_, i) => {
    const on = sph(0.065, '#ffcf5a', at(-3.77) + (i - 2.5) * 0.2, 0.86, BENCH_Z + 0.9, { seg: 10, cast: false });
    sc.add(cyl(0.085, 0.085, 0.03, '#e9d3b8', at(-3.77) + (i - 2.5) * 0.2, 0.845, BENCH_Z + 0.885, { seg: 12, rx: Math.PI / 2, cast: false }), on);
    return on;
  });
  // 案板两格：没刷蛋液时上方悬一把刷子，点一下刷、再点一下入炉
  const board = group(at(BOARD_X), top, BENCH_Z + 0.06);
  board.add(
    cbox(2.44, 0.1, 1.36, '#c68a5e', 0, 0.05, 0, { r: 0.05 }),
    cbox(2.28, 0.03, 1.2, '#f5d5b0', 0, 0.105, 0, { r: 0.03, cast: false }),
    ...[-0.58, 0.58].map((x) => cyl(0.48, 0.48, 0.014, '#fffaf2', x, 0.12, 0, { seg: 20, cast: false })),
  );
  sc.add(board);
  bakery.brushHints = [];
  bakery.boardSlots = [-0.58, 0.58].map((lx, slot) => {
    const g = group(lx, 0.12, 0);
    board.add(g);
    g.add(makeHitBox(1.14, 0.8, 1.44, 0.36));
    setPick(bakery, g, 'board', slot);
    const hint = group(lx + 0.26, 1.08, 0.06);
    hint.add(
      cbox(0.09, 0.5, 0.09, '#9c6b49', 0, 0.3, 0, { r: 0.03 }),
      cbox(0.14, 0.08, 0.1, '#e8be6b', 0, 0.06, 0, { r: 0.02, cast: false }),
      cbox(0.26, 0.2, 0.14, '#ffcf5a', 0, -0.07, 0, { r: 0.05, cast: false }),
    );
    hint.rotation.z = -0.55;
    hint.visible = false;
    board.add(hint);
    bakery.brushHints.push(hint);
    return g;
  });
  bakery.boardTag = addState(bakery, 'bk-board');
  // 三色糖霜：袋口插着草莓 / 柠檬 / 抹茶叶
  const topping = [
    () => group(0, 0.74, 0, sph(0.15, '#f0556b', 0, 0, 0, { seg: 12, cast: false }), cyl(0.09, 0.13, 0.05, '#6fcf9f', 0, 0.1, 0, { seg: 8, cast: false })),
    () => { const g = group(0, 0.74, 0, sph(0.15, '#ffd84a', 0, 0, 0, { seg: 12, cast: false })); g.scale.set(1.3, 0.95, 0.95); return g; },
    () => group(0, 0.72, 0, cbox(0.3, 0.07, 0.17, '#4fae7c', -0.08, 0.05, 0, { r: 0.03, rz: 0.55, cast: false }), cbox(0.3, 0.07, 0.17, '#7fd3a0', 0.1, 0.05, 0, { r: 0.03, rz: -0.55, cast: false })),
  ];
  bakery.glazeTools = glazeFlavors.map((f, i) => {
    const g = group(at(0.56 + i * 0.86), top, BENCH_Z + 0.1), bag = group();
    bag.scale.setScalar(1.12);
    bag.add(
      cyl(0.3, 0.27, 0.1, '#c68a5e', 0, 0, 0, { seg: 16 }),
      cyl(0.25, 0.22, 0.42, '#fffdf9', 0, 0.08, 0, { seg: 16 }),
      cyl(0.255, 0.255, 0.2, f.color, 0, 0.3, 0, { seg: 16 }),
      torus(0.25, 0.026, '#ffd463', 0, 0.5, 0, { rx: Math.PI / 2, cast: false }),
      topping[i % topping.length](),
    );
    g.add(bag, makeHitBox(0.82, 1.0, 1.5, 0.46));
    sc.add(g);
    setPick(bakery, g, 'glaze', i);
    return { g, id: f.id };
  });
  bakery.glazeTag = addState(bakery, 'bk-glaze');
  // 注馅器
  const filler = group(at(3.1), top, BENCH_Z + 0.1), fillerMesh = group();
  fillerMesh.scale.setScalar(1.12);
  fillerMesh.add(
    cyl(0.23, 0.26, 0.5, '#fff3b8', 0, 0.02, 0, { seg: 14 }),
    cbox(0.56, 0.08, 0.16, '#c68a5e', 0, 0.08, 0, { r: 0.03 }),
    cyl(0.05, 0.05, 0.24, '#dfe7ef', 0, 0.5, 0, { seg: 8 }),
    sph(0.12, '#ffa6c4', 0, 0.8, 0, { seg: 12, cast: false }),
  );
  filler.add(fillerMesh, makeHitBox(0.8, 1.0, 1.5, 0.46));
  sc.add(filler);
  setPick(bakery, filler, 'filler');
  // 割包刀：横放在小砧板上，用过就收走
  const knife = group(at(3.9), top, BENCH_Z + 0.1), knifeMesh = group(0, 0.13, 0);
  knifeMesh.add(
    cbox(0.24, 0.05, 0.62, '#dfe7ef', 0, 0, -0.14, { r: 0.05, cast: false }),
    cbox(0.16, 0.12, 0.42, '#8a5d3f', 0.02, 0.01, 0.38, { r: 0.05 }),
  );
  knifeMesh.rotation.y = 0.35;
  knife.add(cbox(0.64, 0.08, 1.16, '#c68a5e', 0, 0.04, 0, { r: 0.05 }), knifeMesh, makeHitBox(0.78, 0.6, 1.5, 0.28));
  sc.add(knife);
  bakery.knifeMesh = knifeMesh;
  setPick(bakery, knife, 'knife');
  bakery.knifeTag = addState(bakery, 'bk-knife');
  // 水雾瓶
  const mist = group(at(4.66), top, BENCH_Z + 0.1), mistMesh = group();
  mistMesh.scale.setScalar(1.1);
  mistMesh.add(
    cyl(0.23, 0.26, 0.5, '#bfe6ff', 0, 0, 0, { seg: 14 }),
    torus(0.15, 0.022, '#ffd463', 0, 0.51, 0, { rx: Math.PI / 2, cast: false }),
    cbox(0.16, 0.18, 0.16, '#6fb8ef', 0, 0.61, 0, { r: 0.04 }),
    cbox(0.32, 0.08, 0.1, '#4a9bd9', -0.14, 0.7, 0, { r: 0.03 }),
  );
  mist.add(mistMesh, makeHitBox(0.78, 1.0, 1.5, 0.46));
  sc.add(mist);
  setPick(bakery, mist, 'mist');
  bakery.mistTag = addState(bakery, 'bk-mist');
  // 火力阀：立在烤炉左边，火苗大小就是当前火力
  const kx = -(bakery.ovens.length > 3 ? 3.74 : 3.5) * sx;
  sc.add(group(kx, 0, OVEN_Z + 0.35, cyl(0.3, 0.36, 1.2, '#dfa082', 0, 0, 0, { seg: 16 }), cyl(0.42, 0.42, 0.12, '#a96b4c', 0, 1.2, 0, { seg: 18 })));
  const knob = group(kx, 1.32, OVEN_Z + 0.35, makeHitBox(0.96, 0.9, 0.9, 0.3));
  bakery.knobDial = group();
  bakery.knobDial.add(cyl(0.3, 0.33, 0.14, '#fff8f0', 0, 0, 0, { seg: 18 }), cbox(0.09, 0.06, 0.36, '#d5463a', 0, 0.16, -0.06, { r: 0.02, cast: false }));
  bakery.knobFlame = group(0, 0.3, 0, sph(0.17, glow('#ffb347', '#ff7a2e', 0.6, 2), 0, 0, 0, { seg: 12, cast: false }), sph(0.1, glow('#ffe28a', '#ffc94f', 0.7, 2), 0, 0.17, 0.02, { seg: 10, cast: false }));
  knob.add(bakery.knobDial, bakery.knobFlame);
  sc.add(knob);
  setPick(bakery, knob, 'knob');
  bakery.knobTag = addState(bakery, 'bk-knob');
  // 试吃盘：架子左端，多余的面包拖过去
  const tasting = group(at(-3.98), SHELF_Y + 0.04, SERVE_Z + 0.1), tastingMesh = group();
  tastingMesh.scale.setScalar(0.9);
  tastingMesh.add(
    cyl(0.52, 0.48, 0.06, '#c68a5e', 0, 0, 0, { seg: 18 }), cyl(0.44, 0.42, 0.05, '#fffdf9', 0, 0.05, 0, { seg: 18, cast: false }),
    torus(0.46, 0.035, '#ffa6c4', 0, 0.09, 0, { rx: Math.PI / 2, cast: false }),
    ...[-0.16, 0.14].map((x, i) => cbox(0.2, 0.13, 0.16, i ? '#e8a869' : '#f3cf96', x, 0.16, i * 0.12 - 0.06, { r: 0.04, ry: x * 3, cast: false })),
  );
  bakery.tastingHolder = group(0, 0.16, 0);
  tasting.add(tastingMesh, bakery.tastingHolder, makeHitBox(1.0, 0.7, 1.0, 0.3));
  sc.add(tasting);
  bakery.tastingStand = tasting;
  setPick(bakery, tasting, 'tasting');
  // 保温灯：架子右端，点一下亮灯，占掉一个空盘
  const lamp = group(at(3.98), SHELF_Y + 0.04, SERVE_Z + 0.05);
  bakery.lampOn = glow('#ffd98a', '#ffb03a', 0.9, 2.2);
  bakery.lampOff = glow('#efe3d6', '#d8c8b8', 0.05, 0.1);
  bakery.lampBulb = cyl(0.26, 0.34, 0.12, bakery.lampOff, 0.02, 0.6, 0.1, { seg: 16, cast: false });
  lamp.add(cyl(0.3, 0.34, 0.08, '#c68a5e', 0, 0, 0, { seg: 16 }), cyl(0.045, 0.045, 0.86, '#9c6b49', -0.18, 0.06, -0.12, { seg: 8 }), cyl(0.16, 0.38, 0.26, '#ee7a66', 0.02, 0.7, 0.1, { seg: 16 }), bakery.lampBulb, makeHitBox(1.0, 1.1, 0.9, 0.5));
  sc.add(lamp);
  setPick(bakery, lamp, 'warmer');
  bakery.shelfTag = addState(bakery, 'bk-shelf');
  // 搭档身边的小摆件就是他现在优先做的事：火苗是保炉，糖霜是裱花
  bakery.partnerTag = addState(bakery, 'bk-partner', { 'data-bake-ai': '1' });
  const cueAt = [at(4.3), 2.3, OVEN_Z - 0.2];
  bakery.partnerCue = {
    oven: group(...cueAt, sph(0.17, glow('#ffb347', '#ff7a2e', 0.6, 2), 0, 0, 0, { seg: 12, cast: false }), sph(0.1, glow('#ffe28a', '#ffc94f', 0.7, 2), 0, 0.17, 0.02, { seg: 10, cast: false })),
    decor: group(...cueAt, sph(0.18, '#ff9fbd', 0, 0, 0, { seg: 12, cast: false }), sph(0.13, '#ffc4d6', 0, 0.16, 0, { seg: 12, cast: false }), sph(0.07, '#f0556b', 0, 0.29, 0, { seg: 10, cast: false })),
  };
  sc.add(bakery.partnerCue.oven, bakery.partnerCue.decor);
  bakery.mistTool = mist;
  mountWorkCaptions(bakery, glazeFlavors);
  // 首关引导的箭头：悬在下一步要点的面团盆或案板上方
  bakery.coachArrow = group(0, 0, 0, cyl(0.34, 0.01, 0.4, '#ff5f93', 0, 0, 0, { seg: 18, cast: false }), cyl(0.15, 0.15, 0.34, '#ff5f93', 0, 0.38, 0, { seg: 12, cast: false }));
  bakery.coachArrow.rotation.x = -0.62; // 跟镜头俯角一致，箭头正对玩家
  bakery.coachArrow.visible = false;
  sc.add(bakery.coachArrow);
  bakery.spawnFoodCritic = () => spawnFoodCritic(bakery);
  bakery.evalCriticVerdict = (tk) => evalCriticVerdict(bakery, tk);
}

// 动作提示：每帧只改位置和缩放，不建对象
export function tickBakeryCues(bakery, dt) {
  const t = bakery.cueT = (bakery.cueT || 0) + dt;
  bakery.doughPips.forEach((pip, i) => { pip.visible = i < bakery.doughFree; });
  bakery.brushHints.forEach((hint, i) => {
    const d = bakery.board[i];
    hint.visible = !!d && !d.brushed;
    hint.position.y = 1.08 + Math.sin(t * 5 + i) * 0.07;
    hint.rotation.z = -0.55 + Math.sin(t * 5 + i) * 0.16;
  });
  // 冷却中的工具沉进台面，歇好了再升回来
  const rest = (g, cd, max) => {
    const y = g.userData.baseY - (cd > 0 ? 0.26 * Math.min(1, cd / max + 0.35) : 0);
    g.position.y += (y - g.position.y) * Math.min(1, dt * 12);
  };
  bakery.glazeTools.forEach((tool, i) => {
    rest(tool.g, bakery.glazeCd, 4.5);
    const wanted = bakery.glazeCd <= 0 && bakery.wantedGlazeTarget(tool.id) >= 0;
    tool.g.rotation.z = wanted ? Math.sin(t * 9 + i) * 0.1 : 0;
  });
  rest(bakery.mistTool, bakery.coolCd, 8);
  const overheated = bakery.coolCd <= 0 && bakery.ovens.some((o) => o && o.k > bakery.ovenRange(o)[1]);
  bakery.mistTool.rotation.z = overheated ? Math.sin(t * 11) * 0.12 : 0;
  // 刚出炉的空炉还有余温：炉膛亮着时再放面团会烤得更快
  bakery.ovenMeshes.forEach((om, i) => {
    if (!bakery.ovens[i]) om.ember.visible = bakery.ovenThermal[i] > 0;
  });
  bakery.knobFlame.scale.setScalar((bakery.flame.id === 'quick' ? 1.45 : 0.85) + Math.sin(t * 8) * 0.06);
  const aim = !bakery.coachBye && bakery.coachAim;
  bakery.coachArrow.visible = !!aim;
  if (aim) {
    const target = bakery.stationPicks.find((o) => o.userData.pick.kind === aim.kind && o.userData.pick.index === aim.index);
    target.getWorldPosition(bakery.coachArrow.position);
    const lift = 0.72 + Math.abs(Math.sin(t * 4)) * 0.2;
    bakery.coachArrow.position.y += lift * 0.81;
    bakery.coachArrow.position.z -= lift * 0.58;
  }
}

// 空盘数就是展示架还能放几份
export function syncBakeryPlates(bakery) {
  const n = Math.max(bakery.displayMax, bakery.display.length);
  if (bakery.plateRoot.children.length === n) return;
  while (bakery.plateRoot.children.length) bakery.plateRoot.remove(bakery.plateRoot.children[0]);
  const gap = shelfGap(n);
  for (let i = 0; i < n; i++) bakery.plateRoot.add(group((i - (n - 1) / 2) * gap, 0, 0,
    cyl(0.44, 0.36, 0.05, '#ffffff', 0, 0, 0, { seg: 20, cast: false }), torus(0.42, 0.028, '#ffc4d6', 0, 0.05, 0, { rx: Math.PI / 2, cast: false })));
}
export const shelfGap = (n) => (n > 4 ? 1.12 : 1.42);

// 面团盆里放上本局两种面团，盆沿换成最合适那台烤炉的颜色
export function syncBakeryBasins(bakery, breadCraft) {
  bakery.basins.forEach((basin, mi) => {
    const b = bakery.menu[mi];
    const el = basin.tag.el;
    const caption = bakery.workCaptions?.basin[mi].el;
    if (caption) setText(caption, b?.name || '面团');
    while (basin.dough.children.length) basin.dough.remove(basin.dough.children[0]);
    basin.g.visible = true;
    if (!b) {
      el.dataset.bakeDough = '';
      el.dataset.idealTemp = '';
      setText(el, mi === 0 ? '先选两种面包' : '');
      el.classList.add('empty');
      return;
    }
    const m = bread(b.id, 'raw');
    m.scale.setScalar(1.02);
    basin.dough.add(m);
    const ideal = idealOvenFor(b.id);
    basin.rim.material = mat(HEAT_LOOK[ideal.id].color);
    el.classList.remove('empty');
    el.dataset.bakeDough = b.id;
    el.dataset.idealTemp = ideal.temp;
    el.title = breadCraft[b.id] ? `${b.name} · ${breadCraft[b.id].tag} · 最佳温区 ${ideal.label}` : `${b.name} · 最佳温区 ${ideal.label}`;
    setText(el, b.name);
  });
}

let _eggWashGlowMat = null;
let _proofBeadGlowMat = null;
let _goldenProofHaloMat = null;
const getEggWashMat = () => (_eggWashGlowMat || (_eggWashGlowMat = glow('#ffe49e', '#ffb347', 0.45, 1.5)));
const getProofBeadMat = () => (_proofBeadGlowMat || (_proofBeadGlowMat = glow('#fff3c4', '#ffd24f', 0.8, 2)));
const getGoldenHaloMat = () => (_goldenProofHaloMat || (_goldenProofHaloMat = glow('#fff7d6', '#ffbf3f', 0.62, 1.85)));

// 面团随醒发 proof (0→1) 膨胀微抬，刷过蛋液又醒发到位（>=0.8）再鼓一点
const isGoldenDough = (d) => Boolean(d.goldenProof || (d.brushed && d.proof >= 0.8));
function poseBoardDough(m, d) {
  const golden = isGoldenDough(d), w = 1.32 + d.proof * 0.14 + (golden ? 0.03 : 0);
  m.scale.set(w, 1.32 + d.proof * 0.2 + (golden ? 0.06 : 0), w);
  m.position.y = d.proof * 0.06 + (golden ? 0.02 : 0);
}

// 案板上的面团：刷过蛋液有金黄油光，黄金醒发再加一层亮边
export function syncBakeryBoard(bakery) {
  bakery.boardSlots.forEach((g, slot) => {
    while (g.children.length > 1) g.remove(g.children[1]);
    const d = bakery.board[slot];
    if (!d) return;
    if (d.proof == null) d.proof = d.proofed ? 1 : 0;
    const proof = Math.min(1, Math.max(0, Number(d.proof || 0)));
    d.proof = proof;
    if (proof >= 0.5) d.proofed = true;
    const isGolden = isGoldenDough(d);
    if (isGolden) d.goldenProof = true;
    const m = bread(d.b.id, 'raw');
    poseBoardDough(m, d);
    m.userData.isDoughMesh = true;
    g.add(m);
    if (d.brushed) g.add(cbox(0.42, 0.03, 0.3, getEggWashMat(), 0, 0.45 + proof * 0.05, 0, { r: 0.02, cast: false }));
    if (isGolden) g.add(cbox(0.48, 0.038, 0.35, getGoldenHaloMat(), 0, 0.47 + proof * 0.05, 0, { r: 0.03, cast: false }));
    if (d.proofed || proof >= 0.5 || d.brushed) g.add(sph(0.06, getProofBeadMat(), 0.3, 0.6 + proof * 0.04, 0, { cast: false }));
  });
  const free = bakery.board.filter((x) => !x).length;
  const anyProofed = bakery.board.some((x) => x && ((x.proof || 0) >= 0.5 || x.proofed));
  const anyGolden = bakery.board.some((x) => x && isGoldenDough(x));
  bakery.workCaptions?.board.forEach(({ el }, i) => {
    const dough = bakery.board[i];
    setText(el, !dough ? '放面团' : dough.brushed ? '入炉' : '刷蛋液');
  });
  const needBrush = bakery.board.some((x) => x && !x.brushed);
  bakery.boardTag.el.dataset.proofed = anyProofed ? '1' : '';
  bakery.boardTag.el.dataset.goldenProof = anyGolden ? '1' : '';
  setText(bakery.boardTag.el, free === bakery.board.length ? '案板空着'
    : needBrush ? (anyProofed ? '已醒发，点面团刷蛋液' : '点面团刷蛋液')
      : anyGolden ? '✨黄金醒发，点面团送进烤炉' : '点面团送进烤炉');
}

// 三炉温差排产解谜：0号高温脆皮炉 220°C、1号经典均衡炉 190°C、2号慢焙松软炉 165°C
const OVEN_PROFILES = Object.freeze([
  Object.freeze({ index: 0, id: 'high', name: '高温脆皮炉', temp: '220°C', tempC: 220, label: '高温脆皮炉 220°C', ideal: Object.freeze(['baguette', 'croissant']), windowMul: 1.12, steadyMul: 0.78 }),
  Object.freeze({ index: 1, id: 'std', name: '经典均衡炉', temp: '190°C', tempC: 190, label: '经典均衡炉 190°C', ideal: Object.freeze(['bun', 'toast']), windowMul: 1.12, steadyMul: 0.78 }),
  Object.freeze({ index: 2, id: 'slow', name: '慢焙松软炉', temp: '165°C', tempC: 165, label: '慢焙松软炉 165°C', ideal: Object.freeze(['berry_roll', 'roll', 'tart']), windowMul: 1.12, steadyMul: 0.78 }),
]);
const DAILY_EVENTS = Object.freeze(['晴朗集市', '微雨茶歇', '镇长预订日']);
const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
const HOLIDAY_FROSTING_LIST = Object.freeze([
  Object.freeze({ id: 'spring_sakura', name: '🌸樱花蜜粉霜', season: 'spring', bonusMult: 1.25 }),
  Object.freeze({ id: 'summer_lemon', name: '🍋盛夏柠香釉', season: 'summer', bonusMult: 1.25 }),
  Object.freeze({ id: 'autumn_maple', name: '🍁枫糖肉桂霜', season: 'autumn', bonusMult: 1.25 }),
  Object.freeze({ id: 'winter_snow', name: '❄️初雪香草糖', season: 'winter', bonusMult: 1.25 }),
]);
const HOLIDAY_FROSTINGS = Object.freeze({
  spring_sakura: HOLIDAY_FROSTING_LIST[0],
  summer_lemon: HOLIDAY_FROSTING_LIST[1],
  autumn_maple: HOLIDAY_FROSTING_LIST[2],
  winter_snow: HOLIDAY_FROSTING_LIST[3],
});
const FLAVOR_TO_HOLIDAY = Object.freeze({
  berry: 'spring_sakura',
  lemon: 'summer_lemon',
  matcha: 'autumn_maple',
});
const CRITIC_PERSONAS = Object.freeze([
  Object.freeze({ id: 'victor', persona: '🎩美食家·维克托', quote: '讲究高温脆皮与黄金醒发', hatColor: '#3d314a', bandColor: '#ffd24f' }),
  Object.freeze({ id: 'laila', persona: '🌸甜点专栏·莱拉', quote: '钟爱当季糖霜与趁热松软', hatColor: '#ff9fbd', bandColor: '#fff3b8' }),
]);
const seasonForStage = (stage = 1) => SEASONS[(Math.max(1, Number(stage) || 1) - 1) % SEASONS.length];
const ovenProfile = (i = 0) => OVEN_PROFILES[i] || OVEN_PROFILES[Math.abs(Number(i) || 0) % OVEN_PROFILES.length];
const idealOvenFor = (breadId) => {
  const id = typeof breadId === 'object' ? breadId?.id : breadId;
  return OVEN_PROFILES.find((p) => p.ideal.includes(id)) || OVEN_PROFILES[1];
};
const isOvenMatch = (ovenIdx, breadId) => {
  const id = typeof breadId === 'object' ? breadId?.id : breadId;
  return !!id && ovenProfile(ovenIdx).ideal.includes(id);
};
function pickBestOven(bakery, breadId = null) {
  if (!bakery?.ovens) return -1;
  const id = typeof breadId === 'object' ? breadId?.id : breadId;
  const thermalMatchIdx = id ? bakery.ovens.findIndex((o, idx) => !o && (bakery.ovenThermal?.[idx] || 0) > 0 && isOvenMatch(idx, id)) : -1;
  if (thermalMatchIdx >= 0) return thermalMatchIdx;
  const thermalIdx = bakery.ovens.findIndex((o, idx) => !o && (bakery.ovenThermal?.[idx] || 0) > 0);
  if (thermalIdx >= 0) return thermalIdx;
  const matchIdx = id ? bakery.ovens.findIndex((o, idx) => !o && isOvenMatch(idx, id)) : -1;
  if (matchIdx >= 0) return matchIdx;
  return bakery.ovens.findIndex((o) => !o);
}
function applyHolidayFrosting(item, frostingId = 'spring_sakura', activeSeason = 'spring') {
  const key = typeof frostingId === 'object' && frostingId ? frostingId.id : frostingId;
  const frosting = HOLIDAY_FROSTINGS[key]
    || HOLIDAY_FROSTING_LIST.find((f) => f.id === key || f.season === key)
    || HOLIDAY_FROSTINGS.spring_sakura;
  const seasonStr = String(activeSeason || '').toLowerCase();
  const matchedSeason = Boolean(seasonStr && frosting.season === seasonStr);
  const bonusMult = matchedSeason ? frosting.bonusMult : 1.1;
  const label = matchedSeason
    ? `${frosting.name} · 当季限定×${bonusMult}`
    : `${frosting.name} · 常规×${bonusMult}`;
  if (item && typeof item === 'object') {
    item.holidayFrosting = frosting.id;
    item.holidayFrostingName = frosting.name;
    item.frostingId = frosting.id;
    item.glazed = true;
    item.glazeMul = Math.max(item.glazeMul || 1, bonusMult);
    item.bonusMult = bonusMult;
    item.matchedSeason = matchedSeason;
    if (typeof item.value === 'number') {
      item.holidayValue = Math.round(item.value * bonusMult);
    }
  }
  return {
    id: frosting.id,
    frostingId: frosting.id,
    name: frosting.name,
    season: frosting.season,
    matchedSeason,
    bonusMult,
    label,
  };
}
function applyFlavorHolidayFrosting(item, flavor, activeSeason = 'spring') {
  const fId = typeof flavor === 'object' ? flavor?.id : flavor;
  const seasonStr = String(activeSeason || 'spring').toLowerCase();
  const holidayId = seasonStr === 'winter' && fId === 'matcha'
    ? 'winter_snow'
    : (FLAVOR_TO_HOLIDAY[fId] || HOLIDAY_FROSTING_LIST.find((f) => f.season === seasonStr)?.id || 'spring_sakura');
  return applyHolidayFrosting(item, holidayId, seasonStr);
}
function evalCraftTicket(item, activeSeason = null) {
  const list = Array.isArray(item) ? item.filter(Boolean) : [item || {}];
  const n = list.length || 1;
  let proofSum = 0, bakeSum = 0, freshSum = 0;
  let holidayFrosting = null, frostingName = null, matchedSeason = false;
  for (const it of (list.length ? list : [{}])) {
    const rawProof = Number.isFinite(Number(it.proof)) ? Number(it.proof) : 0;
    const isProofed = Boolean(it.proofed || it.goldenProof || it.eggWashed || it.honey || rawProof >= 0.8);
    const pScore = isProofed ? 100 : (Number.isFinite(Number(it.proofPct)) ? Math.min(100, Math.max(0, Number(it.proofPct))) : 80 + Math.round(Math.min(0.79, Math.max(0, rawProof)) * 20));
    proofSum += pScore;
    const over = Boolean(it.overbaked || it.state === 'over' || it.perfect === false);
    const bScore = over ? 65 : it.ovenMatch ? 100 : (Number.isFinite(Number(it.bakePct)) ? Math.min(100, Math.max(0, Number(it.bakePct))) : 88);
    bakeSum += bScore;
    const rawFresh = Number.isFinite(Number(it.freshness)) ? Number(it.freshness) : 1;
    const f = Math.min(1, Math.max(0.5, rawFresh));
    freshSum += Math.round(f * 100);
    if (it.holidayFrosting) {
      holidayFrosting = it.holidayFrosting;
      frostingName = it.holidayFrostingName || HOLIDAY_FROSTINGS[it.holidayFrosting]?.name || null;
      if (it.matchedSeason || (activeSeason && HOLIDAY_FROSTINGS[it.holidayFrosting]?.season === activeSeason)) matchedSeason = true;
    }
  }
  const proofPct = Math.round(proofSum / n);
  const bakePct = Math.round(bakeSum / n);
  const freshPct = Math.round(freshSum / n);
  const totalPct = Math.round((proofPct + bakePct + freshPct) / 3);
  const medal = totalPct >= 92 ? 'gold' : totalPct >= 80 ? 'silver' : 'bronze';
  const bonus = medal === 'gold' ? 12 : medal === 'silver' ? 6 : 2;
  return { proofPct, bakePct, freshPct, totalPct, totalScore: totalPct, medal, bonus, holidayFrosting, frostingName, matchedSeason };
}
function attachCriticHat3D(ch, personaObj = CRITIC_PERSONAS[0]) {
  const root = ch?.head || ch?.root;
  if (!root || typeof root.add !== 'function' || root.userData?.hasCriticHat) return;
  if (root.userData) root.userData.hasCriticHat = true;
  const hat = group(0, ch?.head ? 0.34 : 2.15, 0);
  hat.add(
    cyl(0.28, 0.28, 0.04, personaObj.hatColor || '#3d314a', 0, 0, 0, { seg: 14, cast: false }),
    cyl(0.19, 0.17, 0.24, personaObj.hatColor || '#3d314a', 0, 0.04, 0, { seg: 14, cast: false }),
    torus(0.18, 0.025, personaObj.bandColor || '#ffd24f', 0, 0.07, 0, { rx: Math.PI / 2, cast: false }),
  );
  root.add(hat);
}
// 评审只露出人设前的小图标，全名放进提示文字
const personaIcon = (persona) => String(persona).match(/^\p{Extended_Pictographic}/u)?.[0] || '🎩';
export function bakeryCriticTag(persona = CRITIC_PERSONAS[0].persona) {
  return h('span', { class: 'viptag critictag', 'data-critic-persona': persona, title: `${persona} · 评金绶带` },
    personaIcon(persona));
}
function syncCriticHudBadge(bakery) {
  if (!bakery || typeof bakery !== 'object') return;
  if (bakery.craftHudEl && !bakery.criticBadgeEl) {
    bakery.criticBadgeEl = h('span', {
      class: 'bk-critic-badge',
      'data-bakery-critic': 'idle',
      'data-icon': '🎩',
    }, '🎩神秘美食家 待访');
    bakery.craftHudEl.insertBefore(bakery.criticBadgeEl, bakery.craftTicketEl || null);
  }
  const el = bakery.criticBadgeEl;
  if (!el) return;
  const v = bakery.lastCriticVerdict;
  const persona = bakery.foodCritic?.persona || '🎩神秘美食家';
  const name = persona.split('·').at(-1);
  let text = '', title = '', icon = personaIcon(persona);
  if (v) {
    el.dataset.bakeryCritic = v.passed ? '🏅米其林金绶带' : 'miss';
    el.dataset.criticVerdict = v.passed ? 'pass' : 'miss';
    el.dataset.criticScore = String(v.totalScore);
    text = v.passed ? `${v.badge}\n${v.totalScore}分 · 奖${v.bonusScore}分` : `${name} ${v.totalScore}分\n未达 85 分`;
    title = v.label;
    icon = v.passed ? '🏅' : '💧';
  } else if (bakery.foodCritic?.active) {
    el.dataset.bakeryCritic = 'visiting';
    el.dataset.criticVerdict = 'visiting';
    text = `${name}暗访\n85分获金绶带`;
    title = `${persona} 暗访中 (≥85分授米其林金绶带)`;
  } else {
    el.dataset.bakeryCritic = 'idle';
    el.dataset.criticVerdict = 'idle';
  }
  setText(el, text);
  el.dataset.icon = icon;
  if (el.title !== title) el.title = title;
}
function spawnFoodCritic(state = {}, opts = {}) {
  const target = state && typeof state === 'object' ? state : {};
  const personaIdx = opts.personaIdx ?? ((target.served || 0) + (target.stage || 1) - 1);
  const personaObj = CRITIC_PERSONAS[Math.abs(Number(personaIdx) || 0) % CRITIC_PERSONAS.length];
  const critic = {
    id: 'food_critic',
    name: '🎩神秘美食家',
    persona: personaObj.persona,
    title: personaObj.persona,
    quote: personaObj.quote,
    role: 'critic',
    vip: true,
    isCritic: true,
    minScore: 85,
    badge: '🏅米其林金绶带',
    ribbon: '🏅米其林金绶带',
    rewardScore: 50,
    rewardCoins: 30,
    active: true,
    served: false,
    verdict: null,
  };
  target.foodCritic = critic;
  target.criticActive = true;
  if (Array.isArray(target.customers)) {
    const waitCust = opts.cust
      || (opts.slot != null ? target.customers[opts.slot] : null)
      || target.customers.find((c) => c && c.state !== 'out');
    if (waitCust) {
      waitCust.isCritic = true;
      waitCust.vip = true;
      waitCust.criticName = '🎩神秘美食家';
      waitCust.criticPersona = personaObj.persona;
      attachCriticHat3D(waitCust.ch, personaObj);
      if (waitCust.el) {
        waitCust.el.dataset.bakeCriticCust = '1';
        waitCust.el.classList?.toggle?.('critic', true);
        if (typeof waitCust.el.querySelector === 'function' && !waitCust.el.querySelector('.critictag')) {
          waitCust.el.querySelector('.viptag')?.remove();
          waitCust.el.insertBefore?.(bakeryCriticTag(personaObj.persona), waitCust.el.firstChild || null);
        }
      }
    }
  }
  syncCriticHudBadge(target);
  return critic;
}
function evalCriticVerdict(state = {}, craftTicket = null) {
  const target = state && typeof state === 'object' ? state : {};
  if (!target.foodCritic) spawnFoodCritic(target);
  if (target.foodCritic.verdict) return target.foodCritic.verdict;
  const src = craftTicket ?? target.lastCraftTicket ?? {};
  let rawScore = 0;
  if (typeof src === 'number') rawScore = src;
  else if (src && typeof src === 'object') {
    if (Number.isFinite(Number(src.totalScore))) rawScore = Number(src.totalScore);
    else if (Number.isFinite(Number(src.totalPct))) rawScore = Number(src.totalPct);
    else if (Number.isFinite(Number(src.score))) rawScore = Number(src.score);
    else rawScore = evalCraftTicket(src).totalPct;
  }
  const totalScore = Number.isFinite(Number(rawScore)) ? Math.round(Number(rawScore)) : 0;
  const { minScore, badge: ribbon, rewardScore, rewardCoins: prize } = target.foodCritic;
  const passed = totalScore >= minScore;
  const badge = passed ? ribbon : null;
  const bonusScore = passed ? rewardScore : 0;
  const rewardCoins = passed ? prize : 0;
  const persona = target.foodCritic?.persona || '🎩美食家·维克托';
  const verdict = {
    passed,
    awarded: passed,
    critic: '🎩神秘美食家',
    name: '🎩神秘美食家',
    persona,
    totalScore,
    totalPct: totalScore,
    badge,
    ribbon: badge,
    bonusScore,
    scoreBonus: bonusScore,
    rewardCoins,
    coinsBonus: rewardCoins,
    attr: '[data-bakery-critic]',
    label: passed
      ? `${badge} · +${bonusScore}分 · 打烊 +${rewardCoins} 噗灵`
      : `${persona}点评：${totalScore}分（需≥85分获🏅米其林金绶带）`,
  };
  target.foodCritic.served = true;
  target.foodCritic.verdict = verdict;
  target.lastCriticVerdict = verdict;
  if (passed) {
    target.criticRibbons = (target.criticRibbons || 0) + 1;
    target.criticAwarded = true;
    if (typeof target.addScore === 'function') target.addScore(bonusScore);
    else target.score = (target.score || 0) + bonusScore;
    target.coins = (target.coins || 0) + rewardCoins;
    target.criticCoins = (target.criticCoins || 0) + rewardCoins;
  }
  syncCriticHudBadge(target);
  return verdict;
}
function toggleWarmer(bakery, on = !bakery.warmerActive) {
  if (!bakery.playing) return false;
  bakery.warmerActive = Boolean(on);
  const baseMax = bakery.upgrade === 'shelf' ? 6 : 4;
  if (bakery.warmerActive) {
    bakery.warmerSlotCost = 1;
    bakery.displayMax = baseMax - 1;
    if (Array.isArray(bakery.display)) {
      for (const item of bakery.display) {
        if (item) { item.freshness = 1.0; item.inWarmer = true; }
      }
    }
  } else {
    bakery.warmerSlotCost = 0;
    bakery.displayMax = baseMax;
    if (Array.isArray(bakery.display)) {
      for (const item of bakery.display) {
        if (item) item.inWarmer = false;
      }
    }
  }
  if (bakery.displayRoot) bakery.renderDisplay?.();
  else bakery.syncGlazeBtn?.();
  if (bakery.warmerActive) {
    bakery.floatAt?.({ x: 0, y: 2.1, z: SERVE_Z }, `♨️恒温保温展柜开启：锁住100%鲜度（保温容量 ${bakery.displayMax} 格）`, 'good');
  }
  return bakery.warmerActive;
}
function offerMiniCroissant(bakery, custIdx = 0) {
  if (!bakery.playing) return false;
  const c = bakery.customers[custIdx];
  if (!c || !bakery.orderStatus(c).canOffer) return false;
  // 先记在本位顾客上。房主之外只有裱花回执，重连、连点都不会重发。
  c.appetizerGiven = true;
  c.patience += c.max * 0.4;
  bakery.appetizersServed = (bakery.appetizersServed || 0) + 1;
  if (c.pt) c.pt.style.transform = `scaleX(${c.patience / c.max})`;
  bakery.syncReady();
  c.ch?.emote?.('heart', { force: true });
  c.ch?.expression?.('joy', 1.2);
  const p = c.ch?.root?.position || { x: 0, z: QUEUE_Z };
  bakery.floatAt?.({ x: p.x, y: 2.6, z: p.z }, '🥐 耐心 +40% · 交单小费 +20%', 'good');
  return true;
}
function tickBakeryPuzzle(bakery, dt) {
  syncCriticHudBadge(bakery);
  let hotExpired = false, boardProofed = false;
  for (const item of bakery.display) {
    if (!item) continue;
    if (bakery.warmerActive) {
      item.freshness = 1.0;
      item.inWarmer = true;
      continue;
    }
    item.inWarmer = false;
    const prevFresh = Number.isFinite(Number(item.freshness)) ? Number(item.freshness) : 1.0;
    item.freshness = Math.max(0.55, prevFresh - (0.45 / 25) * dt);
    if (prevFresh >= 0.8 && item.freshness < 0.8) hotExpired = true;
    if (item.hotT > 0) {
      item.hotT = Math.max(0, item.hotT - dt);
      if (item.hotT === 0) hotExpired = true;
    }
  }
  if (hotExpired) bakery.renderDisplay();
  if (bakery.board) {
    bakery.board.forEach((slot, idx) => {
      if (!slot) return;
      const prev = slot.proof || 0;
      slot.proof = Math.min(1, prev + dt * 0.45);
      if (slot.proof >= 0.5 && !slot.proofed) { slot.proofed = true; boardProofed = true; }
      if (slot.brushed && slot.proof >= 0.8 && !slot.goldenProof) { slot.goldenProof = true; boardProofed = true; }
      if (prev < 0.8 && slot.proof >= 0.8) boardProofed = true;
      const g = bakery.boardSlots?.[idx];
      const m = g?.children?.[1];
      if (m?.userData?.isDoughMesh) poseBoardDough(m, slot);
    });
    if (boardProofed) bakery.syncBoard();
  }
  if (bakery.prepDone && bakery.doughProofT) {
    for (let m = 0; m < bakery.menu.length; m++) {
      bakery.doughProofT[m] = Math.min(3.5, (bakery.doughProofT[m] || 0) + dt);
      const tag = bakery.basins?.[m]?.tag.el;
      if (tag) tag.dataset.proofed = bakery.doughProofT[m] >= 2.8 ? '1' : '';
    }
  }
}
function evalServeItems(bakery, c, indices) {
  let anyHot = false, anyGlazed = false, wantHit = false, anyOvenMatch = false, anyHolidayMatch = false, sum = 0;
  const servedItems = [];
  const activeSeason = bakery.activeSeason || seasonForStage(bakery.stage);
  for (const i of indices) {
    const item = bakery.display[i];
    if (item.glazed && !item.holidayFrosting) {
      applyFlavorHolidayFrosting(item, item.glazeFlavor, activeSeason);
    }
    servedItems.push(item);
    const fresh = Number.isFinite(Number(item.freshness)) ? Number(item.freshness) : ((item.hotT || 0) > 0 ? 1.0 : 0.55);
    const isHot = fresh >= 0.8 || (item.freshness == null && (item.hotT || 0) > 0);
    const hotMul = isHot ? 1.15 : 1;
    const ovenMul = item.ovenMatch ? 1.2 : 1;
    const glazeMul = item.glazed ? (Number.isFinite(Number(item.glazeMul)) ? Number(item.glazeMul) : 1.3) : 1;
    const seasonMul = item.matchedSeason ? 1.08 : 1;
    if (isHot) { anyHot = true; bakery.hotServes = (bakery.hotServes || 0) + 1; }
    if (ovenMul > 1) anyOvenMatch = true;
    if (glazeMul > 1) anyGlazed = true;
    if (item.matchedSeason) anyHolidayMatch = true;
    if (c.wantGlaze && item.glazed && item.glazeFlavor?.id === c.wantGlaze) wantHit = true;
    sum += Math.round((Number(item.value) || 0) * hotMul * ovenMul * glazeMul * seasonMul);
  }
  const baseEarn = sum + Math.min(Number(bakery.combo) || 0, 8);
  const ticket = evalCraftTicket(servedItems, activeSeason);
  bakery.lastCraftTicket = ticket;
  if (ticket.medal === 'gold') bakery.goldCraftCount = (bakery.goldCraftCount || 0) + 1;
  const tipBonus = c?.appetizerGiven ? Math.round(baseEarn * 0.2) : 0;
  const criticVerdict = c?.isCritic && !bakery.foodCritic?.served ? evalCriticVerdict(bakery, ticket) : null;
  return { baseEarn, anyHot, anyGlazed, wantHit, anyOvenMatch, anyHolidayMatch, ticket, tipBonus, criticVerdict };
}
const SHARED_PUZZLE_API = {
  ovenProfiles: OVEN_PROFILES,
  dailyEvents: DAILY_EVENTS,
  holidayFrostings: HOLIDAY_FROSTINGS,
  HOLIDAY_FROSTINGS,
  criticPersonas: CRITIC_PERSONAS,
  seasonForStage,
  ovenProfile,
  idealOvenFor,
  pickBestOven,
  isOvenMatch,
  applyHolidayFrosting,
  applyFlavorHolidayFrosting,
  tickPuzzle: tickBakeryPuzzle,
  evalServeItems,
  evalCraftTicket,
  toggleWarmer,
  offerMiniCroissant,
  spawnFoodCritic,
  evalCriticVerdict,
};
Object.assign(syncBakeryBoard, SHARED_PUZZLE_API);
Object.assign(buildBakeryStations, SHARED_PUZZLE_API);
Object.assign(syncBakeryTools, SHARED_PUZZLE_API);

// 工具与设备的外观、读屏状态：割包刀用过收走，旋钮指向当前火力，保温灯亮灭，空盘数就是还能放几份
export function syncBakeryTools(bakery, burn) {
  const quick = bakery.flame.id === 'quick';
  const canCool = bakery.coolCd <= 0 && bakery.ovens.some((o) => o && o.k > (bakery.ovenRange(o)[0] + bakery.ovenRange(o)[1]) / 2 && o.k < burn);
  for (const tool of bakery.glazeTools) tool.g.visible = !bakery.net;
  bakery.knifeMesh.visible = !bakery.shapeUsed;
  updateToolCaptions(bakery);
  bakery.knobDial.rotation.y = quick ? -1.1 : 0.6;
  bakery.lampBulb.material = bakery.warmerActive ? bakery.lampOn : bakery.lampOff;
  syncBakeryPlates(bakery);
  bakery.glazeTag.el.classList.toggle('hide', !!bakery.net);
  setText(bakery.glazeTag.el, bakery.glazeCd > 0 ? `糖霜 ${Math.ceil(bakery.glazeCd)} 秒后可用` : '糖霜可用');
  bakery.knifeTag.el.classList.toggle('used', !!bakery.shapeUsed);
  setText(bakery.knifeTag.el, bakery.shapeUsed ? '本局已割包' : '割包刀可用一次');
  setText(bakery.mistTag.el, bakery.coolCd > 0 ? `水雾 ${Math.ceil(bakery.coolCd)} 秒后可用` : canCool ? '可以喷水雾降温' : '水雾可用');
  setText(bakery.knobTag.el, quick ? '炉火快烤' : '炉火温和');
  bakery.knobTag.el.dataset.flame = bakery.flame.id;
  setText(bakery.shelfTag.el, `${bakery.warmerActive ? '保温架' : '展示架'} ${bakery.display.length}/${bakery.displayMax}`);
  bakery.shelfTag.el.dataset.warmer = bakery.warmerActive ? '1' : '';
  if (bakery.craftTicketEl && bakery.lastCraftTicket) {
    const tk = bakery.lastCraftTicket;
    bakery.craftTicketEl.dataset.bakeryCraftTicket = tk.medal;
    bakery.craftTicketEl.dataset.medal = tk.medal;
    bakery.craftTicketEl.dataset.totalPct = String(tk.totalPct);
    bakery.craftTicketEl.dataset.proofPct = String(tk.proofPct);
    bakery.craftTicketEl.dataset.bakePct = String(tk.bakePct);
    bakery.craftTicketEl.dataset.freshPct = String(tk.freshPct);
    bakery.craftTicketEl.title = `醒发 ${tk.proofPct}% · 火候 ${tk.bakePct}% · 鲜度 ${tk.freshPct}%${tk.frostingName ? ` · ${tk.frostingName}` : ''}`;
    setText(bakery.craftTicketEl.querySelector('.bk-ticket-txt'), `${tk.totalPct}% +${tk.bonus}`);
  }
  const solo = !bakery.net && !bakery.coop, guard = bakery.aiPriority === 'oven';
  bakery.partnerCue.oven.visible = solo && guard;
  bakery.partnerCue.decor.visible = solo && !guard;
  setText(bakery.partnerTag.el, bakery.net ? '搭档在自己设备裱花' : bakery.coop ? '搭档由 P2 操作' : guard ? '搭档优先保炉' : '搭档优先裱花');
}

// —— 镜头：框住前台两端和三位客人的头顶，俯角随屏幕宽高比变，其余物件都落在框里 ——
function framePoints(bakery) {
  const sx = bakery.sx || 1;
  return [
    [-5.12 * sx, 1.1, BENCH_Z + 0.98], [5.12 * sx, 1.1, BENCH_Z + 0.98],
    [-1, 0.74, BENCH_Z + 0.98], [1, 0.74, BENCH_Z + 0.98],
    [-2.8 * sx, 3.12, QUEUE_Z], [2.8 * sx, 3.12, QUEUE_Z],
  ];
}

export function fitBakeryCamera(bakery) {
  const W = app.width || innerWidth, H = app.height || innerHeight;
  const pitch = H < 500 ? 0.62 : Math.min(0.86, Math.max(0.62, 1.16 - W / H * 0.28));
  const bar = bakery.hudEl?.querySelector?.('.gtop')?.getBoundingClientRect?.().bottom || 52;
  fitStationCamera(bakery, framePoints(bakery), { pitch, bottom: H < 500 ? 19 : 9, top: H < 500 ? bar + 34 : Math.max(bar + 100, H * 0.27) });
  positionPreorder(bakery, bar);
}
Object.assign(fitBakeryCamera, SHARED_PUZZLE_API);

function positionPreorder(bakery, bar = bakery.hudEl.querySelector('.gtop')?.getBoundingClientRect().bottom || 52) {
  // 预订单排在左上分数牌下面、左边对齐，给第一位客人的气泡让位；矮屏时不能钻到顶栏下面
  const card = bakery.preorderEl, edge = bakery.hudEl?.querySelector?.('.gcombo')?.offsetLeft;
  if (card?.offsetHeight) {
    card.style.top = Math.max(bar + card.offsetHeight + 6, parseFloat(card.style.top)) + 'px';
    if (edge > 0) card.style.left = edge + card.offsetWidth / 2 + 'px';
  }
}

// 测试与键盘焦点用：某个工位在屏幕上的中心点
export function stationScreenPoint(bakery, kind, index = 0) {
  let obj = null;
  if (kind === 'oven') obj = bakery.ovenMeshes[index]?.g;
  else if (kind === 'bread') obj = bakery.displayRoot?.children?.[index];
  else if (kind === 'customer') obj = bakery.customers[index]?.ch?.root;
  else if (kind === 'partner') obj = bakery.partnerCh?.root;
  else obj = bakery.stationPicks.find((o) => o.userData.pick.kind === kind && o.userData.pick.index === index);
  return objectScreenPoint(bakery, obj, kind === 'oven' ? 0.3 : 0);
}
