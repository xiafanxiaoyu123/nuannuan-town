// 店铺台面的通用“点和拖”底座：贴在 3D 物件上的小标签、按框定点把整套工位铺满屏幕的镜头、把指针翻译成“点 / 拖”。
// 各店只提供：可点物件（userData.pick = { kind, index }）、框定点、可拖种类、松手目标和拖动时的小图；
// 规则仍在各店自己的 tapStation(pick) / dropStation(src, target) 里。面包房、咖啡屋共用。
import { THREE } from '../core/kit.js';
import { app } from '../core/app.js';
import { h } from '../core/util.js';

const DRAG_PX = 8;

// —— 世界标签层：标签以锚点为中线贴在上方（above）或下方（below），镜头变化后重新投影 ——
export function mountWorldLayer(game) {
  game.worldTags = [];
  game.worldEl = h('div', { class: 'world-layer' });
  return game.worldEl;
}

export function addWorldTag(game, el, pos, align = 'above', minAnchorY = null) {
  el.classList.add('world-tag', align);
  game.worldEl.append(el);
  const rec = { el, pos: new THREE.Vector3(...pos), align, minAnchorY };
  game.worldTags.push(rec);
  return rec;
}

// 宽标签（开局小卡、预订单票）贴边时整体收回屏幕内
export function layoutWorldTags(game) {
  if (!game.worldTags) return;
  game.camera.updateMatrixWorld();
  const W = app.width || innerWidth;
  for (const t of game.worldTags) {
    const p = app.project(t.pos, game.camera);
    const half = (t.el.offsetWidth || 0) / 2 + 4;
    t.el.style.left = Math.round(Math.min(W - half, Math.max(half, p.x))) + 'px';
    // 连续更新与缩放镜头共用同一次定位，限帧时也不能让气泡先盖住顶栏。
    const y = Math.round(p.y);
    t.el.style.top = (t.minAnchorY ? Math.max(y, t.minAnchorY(t.el)) : y) + 'px';
  }
}

// —— 镜头：固定俯角，二分求距离让所有框定点刚好塞进顶栏以下的区域，再用画面偏移把内容居中（不改透视）——
const _cam = new THREE.PerspectiveCamera();
const _v = new THREE.Vector3();
function boundsAt(target, dist, fov, aspect, pts, pitch) {
  _cam.fov = fov; _cam.aspect = aspect; _cam.near = 0.5; _cam.far = 120;
  _cam.position.set(target.x, target.y + Math.sin(pitch) * dist, target.z + Math.cos(pitch) * dist);
  _cam.lookAt(target);
  _cam.updateMatrixWorld(); _cam.updateProjectionMatrix();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) {
    _v.copy(p).project(_cam);
    x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
  }
  return { x0, x1, y0, y1 };
}

// points：[[x,y,z], …]；pitch：俯角（弧度）；bottom：底边留给标签的像素；top：顶边留出的像素（默认到顶栏下沿，顶栏下面还有订单栏的店自己传）；left / right：两侧被界面占掉的像素
export function fitStationCamera(game, points, { pitch, bottom = 28, top = 0, left = 0, right = 0 } = {}) {
  const W = app.width || innerWidth, H = app.height || innerHeight;
  if (!W || !H || !game.camera) return Infinity;
  const cam = game.camera, aspect = W / H, fov = game.baseFov || 34;
  const topBar = game.hudEl?.querySelector?.('.gtop')?.getBoundingClientRect?.().bottom || 52;
  const mt = top ? Math.min(H * 0.4, top) : Math.min(H * 0.22, topBar + 4), mb = Math.min(bottom, H * 0.12), ms = 6;
  const ax0 = -1 + (2 * Math.max(ms, left)) / W, ax1 = 1 - (2 * Math.max(ms, right)) / W, ay0 = -1 + (2 * mb) / H, ay1 = 1 - (2 * mt) / H;
  const pts = points.map((p) => new THREE.Vector3(...p));
  const target = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
  let lo = 4, hi = 90;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2, b = boundsAt(target, mid, fov, aspect, pts, pitch);
    if (b.x1 - b.x0 <= ax1 - ax0 && b.y1 - b.y0 <= ay1 - ay0) hi = mid; else lo = mid;
  }
  const b = boundsAt(target, hi, fov, aspect, pts, pitch);
  cam.fov = fov; cam.aspect = aspect;
  cam.position.copy(_cam.position); cam.quaternion.copy(_cam.quaternion);
  const dx = ((b.x0 + b.x1) / 2 - (ax0 + ax1) / 2) * W / 2, dy = -((b.y0 + b.y1) / 2 - (ay0 + ay1) / 2) * H / 2;
  cam.setViewOffset(W, H, dx, dy, W, H);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  layoutWorldTags(game);
  return hi; // 镜头距离：越小画面越满，店铺可以拿它比较几种俯角
}

// 一组物件合起来的世界包围盒：{ min: [x,y,z], max: [x,y,z] }；没有物件时返回 null
const _bounds = new THREE.Box3(), _one = new THREE.Box3();
export function worldBounds(objects) {
  _bounds.makeEmpty();
  for (const o of objects) if (o) _bounds.union(_one.setFromObject(o));
  return _bounds.isEmpty() ? null : { min: _bounds.min.toArray(), max: _bounds.max.toArray() };
}

// 物件包围盒中心在屏幕上的位置（测试与键盘焦点用）；maxDrop：把中心压到顶面以下多少，避免点到高物件的空罩
export function objectScreenPoint(game, obj, maxDrop = 0) {
  if (!obj) return null;
  const box3 = new THREE.Box3().setFromObject(obj);
  const c = box3.getCenter(new THREE.Vector3());
  if (maxDrop) c.y = Math.min(c.y, box3.max.y - maxDrop);
  return app.project(c, game.camera);
}

export function pickAt(game, x, y, targets) {
  const hit = app.ray(x, y, game.camera).intersectObjects(targets, true)[0];
  let o = hit?.object;
  while (o && !o.userData?.pick) o = o.parent;
  return o ? { ...o.userData.pick } : null;
}

// 画布上按下找到物件：没挪动就是“点”，挪过 8 像素就是“拖”，松手处决定拖到哪
// opts.targets() 可点物件；opts.draggable 可拖种类；opts.dropAt(x, y, pick) 松手目标（先看屏幕标签再看 3D；pick 是拖的东西）；opts.ghost(pick) 拖动小图
export function attachTouchPointer(game, { targets, draggable, dropAt, ghost }) {
  const canvas = app.renderer?.domElement;
  if (!canvas) return;
  const ghostEl = h('div', { class: 'touch-ghost hide', 'aria-hidden': 'true' });
  game.worldEl.append(ghostEl);
  let down = null;
  const end = () => { down = null; ghostEl.classList.add('hide'); };
  const begin = (e, from) => {
    if (!game.playing || (e.button ?? 0) > 0 || down) return;
    const pick = from || pickAt(game, e.clientX, e.clientY, targets());
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, pick, dragging: false };
    if (pick) e.preventDefault();
  };
  game.on(canvas, 'pointerdown', (e) => begin(e));
  game.on(window, 'pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    if (!down.dragging && down.pick && draggable.has(down.pick.kind) && Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_PX) {
      const content = ghost(down.pick);
      if (!content) return;
      down.dragging = true;
      ghostEl.replaceChildren(content);
      ghostEl.classList.remove('hide');
    }
    if (down.dragging) {
      ghostEl.style.left = e.clientX + 'px';
      ghostEl.style.top = e.clientY + 'px';
    }
  });
  game.on(window, 'pointerup', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const d = down;
    end();
    if (!game.playing) return;
    if (!d.dragging) game.tapStation(d.pick);
    else game.dropStation(d.pick, dropAt(e.clientX, e.clientY, d.pick));
  });
  game.on(window, 'pointercancel', (e) => { if (down && e.pointerId === down.id) end(); });
  game.on(window, 'blur', end);
  return begin; // 贴在物件上的界面牌子也能当起点：onpointerdown 时传 (事件, 来源)
}
