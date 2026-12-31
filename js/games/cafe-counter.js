// 甜心咖啡屋的实物工位与短操作名共享屏幕锚点。
// 布局从后到前：两排餐桌 → 暖暖和跑堂 → 后沿小架（酱瓶、饼干罐、回收桶、快闪小车）→ 前台（冲泡机、点心盘、托盘）。
// 餐品从左到右就是菜单顺序，也是数字键 1–6 的顺序。规则在 cafe.js 和 cafe-stations.js，镜头与指针在 touch-stations.js。
// 显式接收 cafe 实例，不反向 import 前两者。
import { THREE, cbox, box, cyl, sph, torus, group, glow, mat, disposeSceneResources } from '../core/kit.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { svg } from '../ui/components/svg.js';
import { h, clamp, popIn, squashPulse } from '../core/util.js';
import { FOOD_BUILD } from '../models/items.js';
import { BREW, SLOTS, TZ, seatZ, syncCafeBrewCup } from '../live/cafe-scene-and-ai.js';
import { mountWorldLayer, addWorldTag, layoutWorldTags, fitStationCamera, pickAt, attachTouchPointer, objectScreenPoint } from './touch-stations.js';

const TOP = 1.12, LEDGE_Y = 1.5, LEDGE_Z = 0.72, BENCH_Z = 1.62;
const GOLD_FROM = 0.48, GOLD_FOR = 3.5, BURN_AT = 9.5; // 与 cafe.js add() / tick() 的判定一致，只用来画圈
const SAUCE_X = [-4.5, -3.75, -3.0], JAR_X = -2.15, BIN_X = 2.15, CAR_X = 3.8;
export const AISLE = 1.25; // 暖暖在后沿小架的空档里左右换位，脸不会被架上的东西挡住
const stretch = () => Math.min(1.18, Math.max(1, (app.width || innerWidth) / (app.height || innerHeight) / 1.75));
const HIT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const hitBox = (w, hgt, d, y = hgt / 2, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), HIT); m.position.set(0, y, z); return m; };
const setPick = (cafe, obj, kind, index = 0) => {
  obj.userData.pick = { kind, index }; obj.userData.baseY = obj.position.y;
  cafe.stationPicks.push(obj);
  return obj;
};
const empty = (g) => { while (g.children.length) { const o = g.children[0]; g.remove(o); disposeSceneResources(o); } };

// 托盘在正中，两侧均分工位
const SIDE_X = { 0: [], 1: [2.9], 2: [2.2, 3.85], 3: [1.85, 3.1, 4.35] };
export function stationX(i, n) {
  const left = Math.ceil(n / 2);
  return i < left ? -SIDE_X[left][left - 1 - i] : SIDE_X[n - left][i - left];
}

// —— 台面物件 ——
export function buildCafeCounter(cafe) {
  const sc = cafe.scene, sx = (cafe.sx = stretch()), at = (x) => x * sx, takeout = cafe.variantId === 'takeout';
  cafe.topY = TOP; cafe.stationPicks = []; cafe.shaking = new Set();
  sc.add(
    box(10.0 * sx, 0.98, 1.72, '#fffdf9', 0, 0, 1.35, { r: 0.1 }),
    box(10.3 * sx, 0.14, 1.94, '#ffa6c4', 0, 0.98, 1.36, { r: 0.06 }),
    cbox(10.0 * sx, 0.02, 1.2, '#ffc3d6', 0, TOP + 0.002, BENCH_Z + 0.02, { r: 0.01, cast: false }),
    box(10.0 * sx, LEDGE_Y - TOP, 0.62, '#fff6ea', 0, TOP - 0.02, LEDGE_Z, { r: 0.05 }),
    cbox(10.1 * sx, 0.05, 0.7, '#e9bf98', 0, LEDGE_Y, LEDGE_Z, { r: 0.02, cast: false }),
  );
  for (let i = 0; i < 9; i++) sc.add(cbox(0.62 * sx, 0.6, 0.05, i % 2 ? '#ffd6e5' : '#fff0f6', at(-4.4 + i * 1.1), 0.5, 2.21, { r: 0.12, cast: false }));
  buildMachines(cafe);
  buildFoods(cafe, at);
  // 托盘：一个圆垫就是一个空位
  const slots = cafe.variant.trayMax;
  cafe.trayPadX = (i) => (i - (slots - 1) / 2) * 0.68;
  cafe.trayG = group(0, TOP, BENCH_Z);
  cafe.trayItems = group(0, 0.09, 0);
  cafe.trayPads = Array.from({ length: slots }, (_, i) => group(cafe.trayPadX(i), 0.075, 0,
    cyl(0.29, 0.29, 0.012, '#fff8e2', 0, 0, 0, { seg: 22, cast: false }), torus(0.27, 0.012, '#f0c96a', 0, 0.012, 0, { rx: Math.PI / 2, cast: false })));
  const w = slots * 0.68 + 0.3;
  cafe.trayG.add(box(w, 0.07, 1.0, '#ffdf8a', 0, 0, 0, { r: 0.03 }), cbox(w - 0.14, 0.02, 0.86, '#ffeeb8', 0, 0.07, 0, { r: 0.01, cast: false }),
    ...[-1, 1].map((s) => cbox(0.1, 0.09, 0.42, '#e2ae4a', s * (w / 2 + 0.02), 0.06, 0, { r: 0.03, cast: false })), ...cafe.trayPads, cafe.trayItems, hitBox(w + 0.1, 0.7, 1.15, 0.32));
  sc.add(setPick(cafe, cafe.trayG, 'tray', -1));
  buildLedge(cafe, at);
  // 手指玩双人时默认用正面镜头，台面大、好点；键盘玩默认背面镜头，P2 左右走位同向
  cafe.coopTheaterView ??= !!window.matchMedia?.('(pointer: coarse)').matches;
  // 餐桌和客人整片都能点
  cafe.tableGroups.forEach((tg, idx) => { tg.userData.pick = { kind: 'table', index: idx }; });
  // 新手头几单：箭头指着下一步该点的物件
  cafe.coachArrow = group(0, 0, 0, cyl(0.3, 0.01, 0.36, '#ff5f93', 0, 0, 0, { seg: 18, cast: false }), cyl(0.13, 0.13, 0.3, '#ff5f93', 0, 0.34, 0, { seg: 12, cast: false }));
  cafe.coachArrow.rotation.x = -0.62; cafe.coachArrow.visible = false;
  sc.add(cafe.coachArrow);
  sc.add(box(4.0, 0.68, 0.8, '#d9a878', 0, 0, -0.1, { r: 0.05 })); // 垫脚台
  cafe.nikki.root.position.set((cafe.nx = cafe.nxTarget = -AISLE), 0.68, -0.06);
  cafe.serverCh.root.position.set((cafe.serverX = cafe.serverTargetX = takeout ? 2.2 : 3.0), 0, (cafe.serverZ = cafe.serverTargetZ = -0.55));
  cafe.momo.root.position.set(-5.05, 0, -0.35); cafe.momo.root.rotation.y = 0.5; cafe.momo.root.scale.setScalar(0.92);
}

// 咖啡机和萃茶机：顶上摆着成品当招牌，杯子在机头下，冲到哪一步看杯子和外圈
function buildMachines(cafe) {
  cafe.brewStations = {}; cafe.steamPuffs = [];
  const steam = (root, kind, x, y, z) => {
    for (let i = 0; i < 3; i++) {
      const mesh = cbox(0.09, 0.08, 0.09, mat('#fffdf9', { opacity: 0.36 - i * 0.06, rough: 0.85 }), x, y + i * 0.09, z, { r: 0.04, cast: false });
      root.add(mesh); cafe.steamPuffs.push({ mesh, kind, baseX: x, baseY: y, phase: i * 0.33 });
    }
  };
  const lampAt = (x, y, z) => cbox(0.13, 0.13, 0.13, glow('#bfe9ff', '#7fd3ee', 1.2, 1.2), x, y, z, { r: 0.06, cast: false });
  // 加宽不加高，保留后沿酱瓶的视线。矮方机配带把咖啡杯，圆筒机配长吸管。
  const sign = (id, y) => { const m = FOOD_BUILD[id](); m.scale.setScalar(id === 'tea' ? 0.76 : 0.96); m.position.set(0, y, -0.12); return m; };
  const pad = (col) => [cbox(1.04, 0.05, 0.62, col, 0, 0.025, 0.24, { r: 0.02, cast: false }), cyl(0.4, 0.4, 0.015, '#fffdf9', 0, 0.055, 0.27, { seg: 24, cast: false })];
  const esp = group(0, TOP, BENCH_Z), espLamp = lampAt(0.34, 0.5, 0.05);
  esp.add(box(1.1, 0.62, 0.5, '#ad674a', 0, 0, -0.24, { r: 0.09 }), cbox(1.02, 0.12, 0.66, '#ffe0ba', 0, 0.6, -0.14, { r: 0.05 }), cyl(0.12, 0.14, 0.12, '#8a6a55', 0, 0.45, 0.14, { seg: 14 }),
    cbox(0.1, 0.07, 0.26, '#f2bccd', 0, 0.5, 0.22, { r: 0.03 }), cyl(0.036, 0.026, 0.07, '#8a6a55', 0, 0.42, 0.27, { seg: 8 }), ...pad('#bb795a'), sign('coffee', 0.66), espLamp);
  const teaM = group(0, TOP, BENCH_Z), teaLamp = lampAt(0.34, 0.46, 0.05);
  teaM.add(cyl(0.49, 0.54, 0.5, '#58b79f', 0, 0, -0.24, { seg: 20 }), cyl(0.41, 0.41, 0.14, mat('#ffffff', { opacity: 0.55 }), 0, 0.5, -0.24, { seg: 18 }), cyl(0.46, 0.46, 0.04, '#9fd8bb', 0, 0.63, -0.24, { seg: 18, cast: false }),
    cbox(0.1, 0.08, 0.34, '#9fd8bb', 0, 0.48, 0.12, { r: 0.03 }), cyl(0.034, 0.024, 0.07, '#6fae8e', 0, 0.42, 0.27, { seg: 8 }), ...pad('#9fd8bb'), sign('tea', 0.66), teaLamp);
  for (const [kind, root, lamp] of [['coffee', esp, espLamp], ['tea', teaM, teaLamp]]) {
    const cup = group(0, 0.06, 0.27); cup.scale.setScalar(2.05);
    root.add(cup, hitBox(1.16, 0.95, 1.3, 0.45, 0.05)); steam(root, kind, 0, 0.5, 0.32); root.visible = false;
    cafe.scene.add(root);
    cafe.brewStations[kind] = { root, lamp, cup, pos: new THREE.Vector3(0, TOP + 0.75, BENCH_Z + 0.2) };
  }
}

// 点心盘：盘里有几份就是还剩几份，下一份从小长到大；售罄的盘子插一块禁止牌
const HEAP = [[-0.295, -0.19], [0.295, -0.19], [0, 0.29]];
function buildFoods(cafe, at) {
  const n = cafe.menu.length;
  cafe.foodStations = cafe.menu.map((f, i) => {
    const x = at(stationX(i, n)), brew = cafe.brewStations[f.id];
    let g = brew?.root;
    if (g) { g.position.x = x; brew.pos.x = x; g.visible = true; }
    else {
      const own = f.id === cafe.signature?.id;
      g = group(x, TOP, BENCH_Z, cyl(0.58, 0.5, 0.05, own ? '#ffe2a0' : '#fffdf9', 0, 0, 0, { seg: 26 }), torus(0.55, 0.024, own ? '#e9a93a' : '#ffc3d6', 0, 0.055, 0, { rx: Math.PI / 2, cast: false }));
      g.userData.pieces = HEAP.map(([px, pz]) => {
        const m = cafe.buildFood(f.id);
        m.position.set(px, 0.06, pz);
        m.userData.size = own ? 0.74 : 0.9;
        m.scale.setScalar(m.userData.size);
        g.add(m);
        return m;
      });
      g.add(hitBox(1.16, 1.0, 1.25, 0.4));
      cafe.scene.add(g);
    }
    if (i === cafe.soldout) g.add(group(0, 0.1, 0.36, cyl(0.03, 0.03, 0.3, '#c98a62', 0, 0, 0, { seg: 8 }), torus(0.2, 0.045, '#ee5a5a', 0, 0.5, 0, { cast: false }), cbox(0.36, 0.07, 0.03, '#ee5a5a', 0, 0.5, 0, { r: 0.01, rz: 0.78, cast: false })));
    return setPick(cafe, g, 'food', i);
  });
}

// 后沿小架：三瓶淋酱、饼干罐（茶歇）、回收桶、快闪小车
const SAUCES = [['caramel', '#e8942e', '#ffd98a'], ['cream', '#fff6e6', '#ffa6c4'], ['matcha', '#6fbf7f', '#e2f6d2']];
function buildLedge(cafe, at) {
  const sc = cafe.scene, on = (x, ...kids) => { const g = group(at(x), LEDGE_Y + 0.03, LEDGE_Z, ...kids); sc.add(g); return g; };
  cafe.sauceNodes = SAUCES.map(([id, col, band], i) => {
    const g = on(SAUCE_X[i], cyl(0.16, 0.18, 0.34, col, 0, 0, 0, { seg: 18 }), cyl(0.172, 0.176, 0.1, band, 0, 0.1, 0, { seg: 18, cast: false }), cyl(0.05, 0.14, 0.1, col, 0, 0.34, 0, { seg: 14, cast: false }),
      cyl(0.03, 0.045, 0.12, '#fffdf9', 0, 0.43, 0, { seg: 10, cast: false }), sph(0.04, col, 0, 0.56, 0, { cast: false }), hitBox(0.74, 0.6, 0.5, 0.3));
    g.userData.sauce = id;
    return setPick(cafe, g, 'sauce', i);
  });
  cafe.cookies = [[-0.1, 0.12, 0.3], [0.09, 0.24, -0.2]].map(([x, y, rz]) => group(x, y, 0.02, cyl(0.13, 0.13, 0.05, '#d99a56', 0, 0, 0, { seg: 16, rx: Math.PI / 2, cast: false }), ...[[-0.05, 0.03], [0.05, 0.05], [0.01, -0.05]].map(([a, b]) => sph(0.02, '#7a4a2a', a, b, 0.05, { cast: false }))));
  cafe.cookies.forEach((c, i) => { c.rotation.z = [0.3, -0.25][i]; });
  cafe.cookieJar = setPick(cafe, on(JAR_X, cyl(0.29, 0.29, 0.05, '#ff9fbd', 0, 0, 0, { seg: 20 }), cyl(0.28, 0.28, 0.42, mat('#e9f7ff', { transparent: true, opacity: 0.32 }), 0, 0.05, 0, { seg: 20, cast: false }),
    group(0, 0.05, 0, ...cafe.cookies), (cafe.jarLid = group(0, 0.47, 0, cyl(0.3, 0.3, 0.06, '#ff9fbd', 0, 0, 0, { seg: 20 }), sph(0.07, '#ffd76a', 0, 0.1, 0, { cast: false }))), hitBox(0.88, 0.66, 0.6, 0.32)), 'cheer');
  cafe.bin = setPick(cafe, on(BIN_X, cyl(0.27, 0.21, 0.42, '#8fcf9f', 0, 0, 0, { seg: 18 }), cyl(0.23, 0.23, 0.02, '#3f7f57', 0, 0.415, 0, { seg: 18, cast: false }), torus(0.26, 0.035, '#5fb27c', 0, 0.42, 0, { rx: Math.PI / 2, cast: false }),
    ...[0, 2.1, 4.2].map((a) => cbox(0.12, 0.045, 0.02, '#fffdf9', Math.sin(a) * 0.09, 0.2 + Math.cos(a) * 0.09, 0.235, { r: 0.01, rz: -a, cast: false })), hitBox(0.8, 0.62, 0.6, 0.28)), 'bin');
  const wheel = (x) => cyl(0.12, 0.12, 0.6, '#5b4a55', x, 0.12, -0.3, { seg: 14, rx: Math.PI / 2, cast: false });
  cafe.carBody = group(0, 0, 0, wheel(-0.32), wheel(0.32), box(1.04, 0.26, 0.52, '#7cc6f2', 0, 0.14, 0, { r: 0.09 }), box(0.6, 0.24, 0.46, '#a9defa', 0.02, 0.38, 0, { r: 0.09 }), cbox(0.42, 0.14, 0.48, '#fffdf9', 0.02, 0.5, 0, { r: 0.03, cast: false }),
    cbox(0.06, 0.1, 0.36, '#ffe9a8', 0.52, 0.28, 0, { r: 0.03, cast: false }), cyl(0.05, 0.035, 0.12, '#ffd0de', -0.02, 0.62, 0, { seg: 12, cast: false }));
  cafe.car = setPick(cafe, on(CAR_X, cafe.carBody, hitBox(1.5, 0.74, 0.7, 0.36)), 'car');
}

// —— 界面层 ——
export function mountCafeCounter(cafe) {
  cafe.hudEl.classList.add('cafe-counter');
  cafe.controlsEl.prepend(mountWorldLayer(cafe));
  const n = cafe.menu.length;
  cafe.foodEls = cafe.menu.map((f, i) => {
    const brew = BREW.has(f.id), star = f.id === cafe.specialFood.id && i !== cafe.soldout;
    // 触屏上的餐牌沿用订单原图，同一手势可取物或拖上托盘。
    const sample = h('img', {
      class: 'cc-sample', src: cafe.foodIcon(f.id), alt: '', draggable: 'false',
      onpointerdown: (e) => cafe.beginDrag?.(e, { kind: 'food', index: i }),
    });
    const el = h('div', { class: 'cf-food' + (brew ? ' cc-ring' : '') + (star ? ' special' : ''), 'data-cafe-food': f.id, role: 'img' },
      brew ? h('i', { class: 'arc' }) : null,
      brew ? h('span', { class: 'cc-brew-cue', 'aria-hidden': 'true' }) : null, sample, h('small', { class: 'cc-caption' }), star ? h('span', { class: 'star' }, svg('star')) : null, h('kbd', {}, String(i + 1)));
    addWorldTag(cafe, el, [stationX(i, n) * cafe.sx, TOP + (brew ? 0.24 : 0.3), BENCH_Z + (brew ? 0.27 : 0)], 'mid');
    return el;
  });
  cafe.chainEl = h('span', { class: 'cc-chain', 'data-cafe-chain': 'idle', 'data-cafe-chain-count': '0', 'data-cafe-chain-mult': '1' }, svg('link'), h('b', {}, '×1'));
  cafe.trayTag = addWorldTag(cafe, cafe.chainEl, [0, TOP + 0.02, BENCH_Z + 0.52], 'below');
  cafe.driveThruBtn = h('button', { type: 'button', class: 'cc-ring cc-car', 'data-cafe-drivethru': '0', onclick: () => tapCafeCounter(cafe, { kind: 'car' }) }, h('i', { class: 'arc' }), h('span', { class: 'cup' }, svg('latte')), h('small', { class: 'cc-caption' }, '外带'));
  addWorldTag(cafe, cafe.driveThruBtn, [CAR_X * cafe.sx, LEDGE_Y + 0.34, LEDGE_Z], 'mid');
  // 常客快到店：门口冒出爱心和他爱点的那样，可以先备好
  cafe.doorEl = h('span', { class: 'cc-door hide', 'data-cafe-door': '' }, svg('heart'), h('img', { alt: '', draggable: 'false' }));
  addWorldTag(cafe, cafe.doorEl, cafe.variantId === 'takeout' ? [3.1, 1.9, -3.1] : [5.7, 2.75, -3.1], 'above');
  cafe.fitStations = (fit = true) => placeCafeCounter(cafe, fit);
  cafe.on(document, 'visibilitychange', () => { if (document.hidden) cafe.cancelDrag?.(); }, { whilePaused: true });
  cafe.beginDrag = attachTouchPointer(cafe, {
    targets: () => cafePickTargets(cafe),
    draggable: new Set(['food', 'tray', 'table', 'sauce']),
    // 拖什么就只认能放的地方：客人只能去桌子，酱瓶只能去托盘，免得被前面的小物件截住
    dropAt: (x, y, pick) => {
      if (pick.kind === 'sauce') return pickAt(cafe, x, y, [cafe.trayG]);
      const el = document.elementFromPoint(x, y)?.closest?.('[data-cafe-customer],[data-cafe-pile],[data-cafe-table-tag]');
      if (el) return { kind: 'table', index: Number(el.dataset.cafeCustomer ?? el.dataset.cafePile ?? el.dataset.cafeTableTag) };
      return pickAt(cafe, x, y, pick.kind === 'tray' ? cafePickTargets(cafe) : cafePickTargets(cafe).filter((o) => o === cafe.trayG || !cafe.stationPicks.includes(o)));
    },
    ghost: (pick) => ghostFor(cafe, pick),
  });
  // 按过键盘才亮出键位小牌，手指一碰又收起
  cafe.on(window, 'keydown', (e) => { if (cafe.playing && /^(Digit[1-6]|Key[QWERTY])$/.test(e.code)) cafe.hudEl.classList.add('keys'); });
  cafe.on(window, 'pointerdown', () => cafe.hudEl.classList.remove('keys'), { capture: true });
}

export function cafePickTargets(cafe) {
  const list = cafe.stationPicks.filter((o) => o.visible);
  cafe.tableGroups.forEach((tg, idx) => { if (tg.visible && cafe.variant.tables.includes(idx)) list.push(tg); });
  for (const c of cafe.customers) {
    if ((c.state !== 'wait' && c.state !== 'dining') || !c.ch) continue;
    c.ch.root.userData.pick = { kind: 'table', index: c.slot };
    list.push(c.ch.root);
  }
  return list;
}

const img = (src) => h('img', { src, alt: '', draggable: 'false' });
function ghostFor(cafe, pick) {
  const wrap = (...ids) => h('span', { class: 'tray-ghost' }, ...ids.map((id) => img(cafe.foodIcon(id))));
  if (pick.kind === 'food') return cafe.menu[pick.index] && pick.index !== cafe.soldout ? wrap(cafe.menu[pick.index].id) : null;
  if (pick.kind === 'tray') return cafe.tray.length ? wrap(...cafe.tray) : null;
  if (pick.kind === 'sauce') return cafe.tray.length ? h('span', { class: 'cc-sauce-ghost', 'data-sauce': SAUCES[pick.index][0] }, svg('sauce')) : null;
  const c = pick.kind === 'table' && cafe.customers.find((x) => x.slot === pick.index && (x.state === 'wait' || x.state === 'in'));
  return c ? wrap(...c.order) : null;
}

// —— 点与拖 ——
const nope = (cafe, obj) => { audio.sfx('error'); if (obj) { obj.userData.shake = 0.32; cafe.shaking.add(obj); } return false; };
const waiting = (cafe) => cafe.customers.filter((c) => c.state === 'wait' && c.soldWait === undefined);
// 托盘里的东西是不是都在这一单里，返回还差哪几样；放错了返回 null
function missing(order, tray) {
  const need = [...order];
  for (const id of tray) { const k = need.indexOf(id); if (k < 0) return null; need.splice(k, 1); }
  return need;
}
// 台面提示先盯哪位客人：标了星的，其次最没耐心的；托盘里已经有东西就只看还配得上的单
function focusGuest(cafe) {
  const fit = waiting(cafe).filter((c) => missing(c.order, cafe.tray));
  return fit.sort((a, b) => (b.slot === cafe.prioritySlot) - (a.slot === cafe.prioritySlot) || a.patience - b.patience)[0] || null;
}

export function tapCafeCounter(cafe, pick) {
  if (!cafe.playing || !pick) return false;
  if (cafe.planOpen && !cafe.net) { if (!cafe.planAuto) return false; cafe.closePlan(); }
  const i = pick.index ?? 0;
  if (pick.kind === 'food') {
    if (i === cafe.soldout || (!cafe.brew[i] && cafe.stock[i] <= 0)) return nope(cafe, cafe.foodStations[i]);
    const br = cafe.brew[i], early = br?.st === 'brewing' && br.t < cafe.brewNeed() * GOLD_FROM;
    if (cafe.tray.length >= cafe.variant.trayMax && (!br || br.st === 'ready')) return nope(cafe, cafe.trayG);
    if (early) return nope(cafe, cafe.foodStations[i]);
    cafe.add(i);
    return true;
  }
  if (pick.kind === 'table') { cafe.tapGuest(i); return true; }
  if (pick.kind === 'tray') {
    const key = cafe.tray.slice().sort().join();
    if (!key || !waiting(cafe).some((c) => c.key === key)) return nope(cafe, cafe.trayG);
    cafe.smartServe();
    return true;
  }
  if (pick.kind === 'sauce') return cafe.tray.length ? cafe.applyTopping(SAUCES[i][0]) : nope(cafe, cafe.sauceNodes[i]);
  if (pick.kind === 'cheer') return waiting(cafe).length && cafe.cheerWaitingGuests() > 0 ? true : nope(cafe, cafe.cookieJar);
  if (pick.kind === 'bin') return discard(cafe);
  if (pick.kind === 'car') return cafe.serveDriveThru() || nope(cafe, cafe.car);
  return false;
}

// 点回收桶：先收没人要的那样，都有人要就收最后放上去的
function discard(cafe) {
  if (!cafe.tray.length) return nope(cafe, cafe.bin);
  const wanted = waiting(cafe).flatMap((c) => c.order);
  const stray = cafe.tray.findIndex((id) => { const k = wanted.indexOf(id); if (k < 0) return true; wanted.splice(k, 1); return false; });
  return binTray(cafe, stray < 0 ? cafe.tray.length - 1 : stray);
}
function binTray(cafe, index) {
  cafe.removeTray(index);
  squashPulse(cafe.bin, 0.2, 0.26, 1);
  return true;
}

export function dropCafeCounter(cafe, src, target) {
  if (!cafe.playing || !src || (cafe.planOpen && !cafe.net)) return false;
  if (src.kind === 'tray' && target?.kind === 'bin') return binTray(cafe, src.index >= 0 ? src.index : cafe.tray.length - 1);
  if (src.kind === 'tray' && target?.kind === 'car') return tapCafeCounter(cafe, target);
  if (src.kind === 'food' && target?.kind === 'tray') return tapCafeCounter(cafe, src);
  if (src.kind === 'sauce') return target?.kind === 'tray' ? tapCafeCounter(cafe, src) : false;
  if (target?.kind !== 'table') { audio.sfx('click'); return false; }
  return cafe.dropOnTable(src, target.index);
}

// 飘字只留加分数字
export function counterFloat(text, cls) { const n = /[+＋]\d+(?!\d*%)/.exec(String(text)); return n && cls !== 'bad' ? n[0].replace('＋', '+') : ''; }

export function cafeStationScreenPoint(cafe, kind, index = 0) {
  const one = { tray: cafe.trayG, bin: cafe.bin, cheer: cafe.cookieJar, car: cafe.car, sauce: cafe.sauceNodes?.[index], food: cafe.foodStations?.[index], table: cafe.tableGroups[index] };
  const obj = kind === 'customer' ? cafe.customers.find((c) => c.slot === index && (c.state === 'wait' || c.state === 'dining'))?.ch?.root : one[kind];
  return objectScreenPoint(cafe, obj, kind === 'food' ? 0.25 : 0);
}

// —— 镜头和界面定位 ——
const _p = new THREE.Vector3();
function framePoints(cafe) {
  const x = 4.95 * cafe.sx, pts = [[-x, 0.94, 2.28], [x, 0.94, 2.28]];
  if (cafe.coop) pts.push([0, -0.15, 2.3]); // 前台下面让给双人按钮
  if (cafe.variantId === 'takeout') pts.push([-1.6, 2.7, -3.4], [1.6, 2.7, -3.4], [-x, 1.5, LEDGE_Z], [x, 1.5, LEDGE_Z]);
  else {
    pts.push([5.9, 2.2, -3.1]);
    for (const i of cafe.variant.tables) pts.push([SLOTS[i] - 0.7, 2.1, seatZ(i)], [SLOTS[i] + 0.7, 2.1, seatZ(i)], [SLOTS[i] - 1.1, 0.2, TZ[i] + 0.4], [SLOTS[i] + 1.1, 0.2, TZ[i] + 0.4]);
  }
  return pts;
}

// fit：按屏幕求镜头；双人的背面镜头是固定的，只重新摆界面
export function placeCafeCounter(cafe, fit) {
  const W = app.width || innerWidth, H = app.height || innerHeight, cam = cafe.camera;
  const top = (cafe.hudEl?.querySelector?.('.gtop')?.getBoundingClientRect?.().bottom || 44) + 6;
  const back = cafe.coop && !cafe.coopTheaterView;
  cafe.trayTag.pos.z = back ? 0.62 : BENCH_Z + 0.52; // 连锁倍数贴着托盘靠镜头的一边
  if (fit) fitStationCamera(cafe, framePoints(cafe), { pitch: H < 500 ? 0.64 : 0.6, top, bottom: 12 });
  else layoutWorldTags(cafe);
  cam.updateMatrixWorld();
  const px = (y, z, w) => Math.abs(app.project(_p.set(w / 2, y, z), cam).x - app.project(_p.set(-w / 2, y, z), cam).x);
  cafe.worldEl.style.setProperty('--ring', Math.round(px(TOP + 0.24, BENCH_Z + 0.27, 1.02)) + 'px');
  cafe.worldEl.style.setProperty('--car', Math.round(clamp(px(LEDGE_Y + 0.3, LEDGE_Z, 1.2), 46, 68)) + 'px');
  // 订单牌立在自己那张桌的前沿，人脸露在牌子上面
  const takeout = cafe.variantId === 'takeout';
  cafe.tableCards = TZ.map((z, i) => {
    const p = takeout ? app.project(_p.set(0, 0.5, -1.0), cam) : app.project(_p.set(SLOTS[i], 0.42, z + (back ? -0.7 : 0.8)), cam);
    const max = Math.round(clamp(takeout ? W / 3 : px(1, z, SLOTS[1] - SLOTS[0]) - 9, 76, 190)), half = max / 2;
    return { left: Math.round(clamp(p.x, half + 4, W - half - 4)) + 'px', top: Math.round(clamp(p.y, top + 74, H - 60)) + 'px', max: max + 'px' };
  });
  for (const c of cafe.customers) if (c.el) c.at = null;
  cafe.piles.forEach((pl, i) => cafe.placeCard(pl?.el, i));
  cafe.tableTags.forEach((el, i) => cafe.placeCard(el, i));
}

// —— 备货、冲泡、托盘的样子 ——
// 火候可提前到达金色段，取杯条件和提示须跟着同一个刻度走。
const BREW_ACTIONS = { sold: '售罄', early: '冲泡中', gold: '取杯', ready: '取杯', late: '快取杯', burnt: '倒掉', full: '盘满' };
const BREW_CUES = {
  sold: ['close', '今日售罄'],
  idle: ['', '空闲，点一下开始冲泡'],
  early: ['clock', '冲泡中，稍等一下'],
  gold: ['sparkles', '黄金时段，可以取杯'],
  ready: ['check', '做好了，可以取杯'],
  late: ['flame', '快煮焦了，赶快取杯'],
  burnt: ['recycle', '煮焦了，点一下倒掉'],
  full: ['lock', '托盘已满，先上菜或回收再取杯'],
};

function brewPhase(brew, ratio, sold) {
  if (sold) return 'sold';
  if (brew.st === 'brewing') return ratio < GOLD_FROM ? 'early' : 'gold';
  if (brew.st !== 'ready') return brew.st;
  if (brew.t <= GOLD_FOR) return 'gold';
  return brew.t > BURN_AT - 2 ? 'late' : 'ready';
}

function syncBrewCue(cafe, i, ratio) {
  const el = cafe.foodEls[i], phase = brewPhase(cafe.brew[i], ratio, i === cafe.soldout);
  const canTake = phase === 'gold' || phase === 'ready' || phase === 'late';
  const cue = canTake && cafe.tray.length >= cafe.variant.trayMax ? 'full' : phase;
  if (el.dataset.st !== phase) el.dataset.st = phase;
  if (el.dataset.cue === cue) return;
  el.dataset.cue = cue;
  const [icon, label] = BREW_CUES[cue];
  el.querySelector('.cc-caption').textContent = BREW_ACTIONS[cue] || (cafe.menu[i].id === 'tea' ? '泡奶茶' : '冲拿铁');
  el.setAttribute('aria-label', `${cafe.menu[i].name}，${label}`);
  const mark = el.querySelector('.cc-brew-cue');
  if (icon) mark.replaceChildren(svg(icon));
  else mark.replaceChildren();
}

export function syncCafeStock(cafe) {
  cafe.foodEls.forEach((el, i) => {
    const f = cafe.menu[i], br = cafe.brew[i], sold = i === cafe.soldout, golden = br?.st === 'ready' && br.t <= GOLD_FOR;
    el.disabled = sold;
    el.classList.toggle('out', sold || (!br && cafe.stock[i] <= 0));
    if (!br) {
      const name = f.id === 'cake' ? '蛋糕' : f.id === 'sundae' ? '圣代' : f.name;
      el.querySelector('.cc-caption').textContent = sold ? '售罄' : cafe.stock[i] > 0 ? name : '补货中';
      const state = sold ? '今日售罄' : `还有 ${cafe.stock[i]} 份`;
      el.setAttribute('aria-label', `${f.name}，${state}`);
      cafe.foodStations[i].userData.pieces.forEach((m, k) => {
        const on = !sold && k < cafe.stock[i];
        if (on && !m.userData.on && m.scale.x < m.userData.size * 0.98) popIn(m, 0.22, 0, m.userData.size);
        m.userData.on = on; m.visible = on;
      });
      return;
    }
    syncBrewCue(cafe, i, br.t / cafe.brewNeed());
    const look = golden ? 'golden' : br.st, st = cafe.brewStations[f.id];
    el.dataset.brew = look;
    const col = { idle: '#7fd3ee', brewing: '#ffd76a', golden: '#ff85b3', ready: '#6fcf9f', burnt: '#ff5e6c' }[look];
    st.lamp.material.color.set(col); st.lamp.material.emissive?.set(col);
    syncCafeBrewCup(cafe, f.id, look);
  });
}

// 托盘上的每一样单独可拖；淋酱直接浇在顶上，拉花杯带金边和亮星
const _box = new THREE.Box3();
export function syncCafeTray(cafe) {
  empty(cafe.trayItems);
  cafe.tray.forEach((id, i) => {
    const m = cafe.buildFood(id), gold = cafe.trayLatte[i], sauce = SAUCES.find(([key]) => key === cafe.trayToppings?.[i]);
    const b = _box.setFromObject(m), hgt = b.max.y - b.min.y, r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, size = Math.min(0.96, 0.3 / r);
    const shine = mat('#ffd24f', { emissive: '#ffb300', ei: 0.45, metal: 0.4, rough: 0.3 });
    if (gold) m.add(torus(r + 0.04, 0.034, shine, 0, 0.02, 0, { rx: Math.PI / 2, cast: false }), cbox(0.13, 0.13, 0.03, shine, r * 0.75, hgt + 0.12, 0, { r: 0.015, rz: Math.PI / 4, cast: false }));
    if (sauce) m.add(group(0, hgt * 0.98, 0, sph(0.13, sauce[1], 0, 0, 0, { cast: false }), ...[0.4, 2.5, 4.6].map((a) => sph(0.055, sauce[1], Math.sin(a) * 0.13, -0.06, Math.cos(a) * 0.13, { cast: false }))));
    m.position.set(cafe.trayPadX(i), 0, 0); m.userData.pick = { kind: 'tray', index: i };
    cafe.trayItems.add(m);
    if (i === cafe.tray.length - 1 && cafe.trayShown < cafe.tray.length) popIn(m, 0.25, 0, size); else m.scale.setScalar(size);
  });
  cafe.trayShown = cafe.tray.length;
  const key = cafe.tray.slice().sort().join();
  for (const c of cafe.customers) if (c.el) {
    const match = c.state === 'wait' && !!key && c.key === key, was = c.el.classList.contains('ready');
    c.el.classList.toggle('ready', match);
    if (match && !was) cafe.pulseHud(c.el, 1.06);
    // 已经在托盘里的那几样变淡，剩下的就是还差的
    const have = missing(c.order, cafe.tray) ? [...cafe.tray] : [];
    c.el.querySelectorAll?.('.its img').forEach((el, k) => { const j = have.indexOf(c.order[k]); if (j >= 0) have.splice(j, 1); el.classList.toggle('got', j >= 0); });
  }
}

// 没解锁的工具先不摆上台面
export function syncCafeTools(cafe) {
  const sauce = !cafe.toolLocked('topping'), jar = !cafe.toolLocked('cheer'), car = !cafe.toolLocked('driveThru');
  cafe.sauceNodes.forEach((g) => { g.visible = sauce; });
  cafe.cookieJar.visible = jar; cafe.car.visible = car;
  cafe.driveThruBtn.classList.toggle('hide', !car);
}

// —— 每帧：圈、补货、该点哪里 ——
export function tickCafeCounter(cafe, dt) {
  const t = cafe.elapsed || 0, live = cafe.state === 'play', need = live && !cafe.planOpen ? focusGuest(cafe) : null;
  const want = need ? missing(need.order, cafe.tray) : [];
  cafe.menu.forEach((f, i) => {
    const g = cafe.foodStations[i], el = cafe.foodEls[i], br = cafe.brew[i];
    if (br) {
      const k = br.t / cafe.brewNeed();
      syncBrewCue(cafe, i, k);
      const fill = br.st === 'brewing' ? k : br.st !== 'ready' ? 1 : br.t <= GOLD_FOR ? 1 - br.t / GOLD_FOR : 1 - (br.t - GOLD_FOR) / (BURN_AT - GOLD_FOR);
      if (br.st === 'brewing' || br.st === 'ready') el.style.setProperty('--k', clamp(fill).toFixed(3));
      else if (el.style.getPropertyValue('--k')) el.style.removeProperty('--k');
      if (br.st === 'brewing') syncCafeBrewCup(cafe, f.id, 'brewing', k);
    } else if (cafe.stock[i] < 3 && i !== cafe.soldout) {
      const m = g.userData.pieces[cafe.stock[i]], grow = clamp(cafe.restock[i] / cafe.restockNeed(i));
      m.visible = grow > 0.12; m.scale.setScalar(m.userData.size * (0.25 + grow * 0.6));
    }
    const at = want.indexOf(f.id), hop = at >= 0 && (!br || br.st === 'idle') && (br || cafe.stock[i] > 0);
    g.position.y = g.userData.baseY + (hop ? Math.abs(Math.sin(t * 4.2 + at * 0.7)) * 0.13 : 0);
  });
  // 托盘里的东西谁的单都配不上，回收桶跳一跳；配齐了就换托盘跳
  const orders = waiting(cafe), key = cafe.tray.slice().sort().join();
  const stray = live && cafe.tray.length > 0 && orders.length > 0 && !orders.some((c) => missing(c.order, cafe.tray));
  cafe.bin.position.y = cafe.bin.userData.baseY + (stray ? Math.abs(Math.sin(t * 5)) * 0.14 : 0);
  const full = live && !!key && orders.some((c) => c.key === key);
  cafe.trayG.position.y = cafe.trayG.userData.baseY + (full ? Math.abs(Math.sin(t * 4.6)) * 0.08 : 0);
  // 饼干罐、小车
  const left = Math.max(0, 2 - (cafe.cheerCount || 0));
  cafe.cookies.forEach((c, i) => { c.visible = i < left; });
  const worried = live && left > 0 && orders.some((c) => c.patience < c.max * 0.3);
  cafe.jarLid.rotation.z = worried ? Math.sin(t * 9) * 0.16 : 0;
  const wait = clamp((cafe.driveThruReadyAt || 0) - t, 0, 15), away = wait > 0 ? Math.min(1, (15 - wait) * 1.6, wait * 1.6) : 0;
  cafe.carBody.position.x = away * 2.6; cafe.carBody.visible = away < 0.98;
  const cup = cafe.tray.some((id) => BREW.has(id));
  const car = wait > 0 ? 'away' : cup ? 'gold' : 'idle';
  if (cafe.driveThruBtn.dataset.st !== car) {
    cafe.driveThruBtn.dataset.st = car;
    cafe.driveThruBtn.querySelector('.cc-caption').textContent = car === 'away' ? '配送中' : '外带';
  }
  cafe.driveThruBtn.style.setProperty('--k', (1 - wait / 15).toFixed(3));
  for (const o of cafe.shaking) { o.userData.shake -= dt; o.rotation.y = o.userData.shake > 0 ? Math.sin(o.userData.shake * 45) * 0.12 : 0; if (o.userData.shake <= 0) cafe.shaking.delete(o); }
  const soon = live && cafe.forceLocal;
  cafe.doorEl.classList.toggle('hide', !soon);
  if (soon && cafe.doorEl.dataset.cafeDoor !== soon.id) { cafe.doorEl.dataset.cafeDoor = soon.id; cafe.doorEl.lastElementChild.src = cafe.foodIcon(soon.foodId); }
  // 新手箭头
  const aim = live && !cafe.planOpen && cafe.coachEl && !cafe.coachBye ? cafe.coachAim : null;
  const obj = !aim ? null : aim.kind === 'food' ? cafe.foodStations[aim.index] : aim.kind === 'bin' ? cafe.bin : cafe.customers.find((c) => c.slot === aim.index && c.state === 'wait')?.ch.root;
  cafe.coachArrow.visible = !!obj;
  if (obj) {
    obj.getWorldPosition(cafe.coachArrow.position);
    const lift = (aim.kind === 'table' ? 2.5 : 1.35) + Math.abs(Math.sin(t * 4)) * 0.2;
    cafe.coachArrow.position.y += lift * 0.81; cafe.coachArrow.position.z -= lift * 0.58 - 0.25;
  }
}
