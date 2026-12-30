// 奇想染坊 · 地形玩法场景件（机关开关 / 可开合便桥 / 染料扩散的 3D 表现）
//
// 分工：
//   规则全在 js/shared/dye-terrain.js（createTerrain / stepTerrain / flipSwitch / terrainBlocks / spreadAt）。
//   这里只做"把 terrain 画出来"，不推进任何规则，也不写 terrain 的字段。
//
// 图元全部来自 js/core/kit.js 的 group / box / cbox / cyl / torus / mat：
//   kit 的几何与材质是进程级缓存（同一个 key 复用同一个对象），所以 dispose 时不去 dispose 它们
//   （见 kit.js 里 disposeSceneResources 的共享检测），只释放本件自己新建的 InstancedMesh。
//
// 坐标：wx/wz 与 js/games/dye/dye-field.js 的 worldX/worldZ 同一套换算，1 格 = FIELD.cell 世界单位。
import { THREE, box, cbox, cyl, group, mat, torus } from '../../core/kit.js';
import { FIELD, PALETTE } from '../../shared/dye.js';
import { spreadAt } from '../../shared/dye-terrain.js';

const CELL = FIELD.cell;
const COLS = FIELD.cols;
const ROWS = FIELD.rows;
const wx = (gx) => (gx - COLS / 2) * CELL;      // 格坐标 → 世界 x（格中心用 gx + 0.5）
const wz = (gz) => (gz - ROWS / 2) * CELL;      // 格坐标 → 世界 z
const CLOTH_Y = 0.06;                            // 与 DyeField 的 cloth.position.y 对齐
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// scene：DyeField 的 THREE.Scene（或任何 Object3D）
// terrain：createTerrain 的返回值
// opts.heightAt(gx, gz)：可选，返回该格的布料高度（一般传 (x,z) => wrinkleHeight(x, z, t, effect)）。
//   不传就是平地：视觉会和褶皱轻微穿模，但规则与几何完全对得上。
export function mountTerrain(scene, terrain, opts = {}) {
  const heightAt = typeof opts.heightAt === 'function' ? opts.heightAt : () => 0;
  const root = group();
  root.name = 'dye-terrain';
  scene?.add?.(root);

  const switchViews = [];
  const bridgeViews = [];
  const ownResources = [];      // 本件自己 new 出来、需要 dispose 的资源（kit 缓存的都不进这里）
  let spreadVersion = -1;
  let spreadClock = 0;
  let time = 0;

  // ——— 机关开关 ———
  for (const sw of terrain?.switches || []) {
    const baseY = CLOTH_Y + heightAt(sw.x + 0.5, sw.z + 0.5);
    const host = group(wx(sw.x + 0.5), baseY, wz(sw.z + 0.5));
    // 抬升布：5×5 区域去掉中心那一格（与规则层的 liftCells 完全一致），四条布围出一个"回"字
    const lift = group(0, 0.04, 0);
    lift.add(cbox(2.5, 0.05, 1.0, '#ffe3ef', 0, 0, -0.75, { r: 0.04, cast: false }));
    lift.add(cbox(2.5, 0.05, 1.0, '#ffe3ef', 0, 0, 0.75, { r: 0.04, cast: false }));
    lift.add(cbox(1.0, 0.05, 0.5, '#ffd8ec', -0.75, 0, 0, { r: 0.04, cast: false }));
    lift.add(cbox(1.0, 0.05, 0.5, '#ffd8ec', 0.75, 0, 0, { r: 0.04, cast: false }));
    host.add(lift);
    // 底座
    host.add(cyl(0.34, 0.42, 0.1, '#ffe1b8', 0, 0, 0, { seg: 16 }));
    // 按钮：踩下去（on）时整体下沉
    const cap = group(0, 0, 0);
    cap.add(cbox(0.86, 0.1, 0.86, '#ffd76a', 0, 0.16, 0, { r: 0.06 }));
    cap.add(cyl(0.1, 0.1, 0.3, '#fff8ee', 0, 0.24, 0, { seg: 10 }));
    cap.add(cbox(0.6, 0.05, 0.6, '#fff2c8', 0, 0.5, 0, { r: 0.03 }));
    host.add(cap);
    // 光环：机关启动时放大旋转
    const ring = torus(0.52, 0.05, '#ffb347', 0, 0.08, 0, { rx: -Math.PI / 2, cast: false, receive: false });
    host.add(ring);
    root.add(host);
    switchViews.push({ sw, host, cap, lift, ring, k: 0 });
  }

  // ——— 便桥 ———
  for (const bridge of terrain?.bridges || []) {
    const cells = bridge.cells || [];
    if (!cells.length) continue;
    let cx = 0, cz = 0;
    for (const i of cells) { cx += i % COLS; cz += (i / COLS) | 0; }
    cx /= cells.length; cz /= cells.length;
    const host = group(wx(cx + 0.5), CLOTH_Y + heightAt(cx + 0.5, cz + 0.5), wz(cz + 0.5));
    // 沟：桥没展开时露出的深色布缝，和"这一格站不住"一一对应
    const slots = [];
    let maxD = 0;
    for (const i of cells) {
      const x = i % COLS, z = (i / COLS) | 0;
      const lx = (x + 0.5 - cx - 0.5) * CELL, lz = (z + 0.5 - cz - 0.5) * CELL;
      host.add(box(CELL * 0.98, 0.03, CELL * 0.98, '#b98872', lx, 0, lz, { r: 0.03, cast: false }));
      const d = Math.hypot(lx, lz);
      if (d > maxD) maxD = d;
      slots.push({ x: lx, z: lz, d });
    }
    for (let n = 0; n < slots.length; n++) {
      const s = slots[n];
      const plate = cbox(CELL * 0.94, 0.06, CELL * 0.94, n % 2 ? '#f8d69c' : '#fff0cd', 0, 0.06, 0, { r: 0.03 });
      plate.visible = false;
      host.add(plate);
      s.mesh = plate;
      s.delay = 0.35 * (maxD > 0 ? s.d / maxD : 0);   // 从中间往两头展开
    }
    root.add(host);
    bridgeViews.push({ bridge, host, slots, k: 0 });
  }

  // ——— 染料扩散层 ———
  // 每格一块薄方块，按染液色分三个 InstancedMesh（一次 draw call）。未染色的格 count 不计入，
  // 所以初始几乎没有开销。几何借用 kit 缓存的圆角方块（cbox 只是取几何，不进场景）。
  const proto = cbox(CELL * 0.94, 0.02, CELL * 0.94, '#ffffff', 0, 0, 0, { r: 0.02, cast: false, receive: false });
  const spreadGeo = proto.geometry;
  const layers = [1, 2, 3].map((t) => {
    const im = new THREE.InstancedMesh(spreadGeo, mat(PALETTE[t] || '#ff7fb0', { opacity: 0.86, rough: 0.75 }), COLS * ROWS);
    im.count = 0;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = false;
    root.add(im);
    ownResources.push(im);           // 自有 GPU 资源：dispose 时释放（几何/材质是 kit 缓存，不动）
    return im;
  });
  const buckets = [[], [], []];
  const mat4 = new THREE.Matrix4();
  const vecPos = new THREE.Vector3();
  const vecScale = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  function rebuildSpread() {
    for (let k = 0; k < 3; k++) buckets[k].length = 0;
    const tint = terrain?.tint;
    for (let z = 0; z < ROWS; z++) {
      for (let x = 0; x < COLS; x++) {
        const v = spreadAt(terrain, x + 0.5, z + 0.5);
        if (!v) continue;
        const t = tint ? tint[z * COLS + x] : 1;
        buckets[t >= 1 && t <= 3 ? t - 1 : 0].push(x, z, v);
      }
    }
    for (let k = 0; k < 3; k++) {
      const im = layers[k], list = buckets[k], n = (list.length / 3) | 0;
      im.count = n;
      for (let j = 0; j < n; j++) {
        const x = list[j * 3], z = list[j * 3 + 1], v = list[j * 3 + 2];
        const y = CLOTH_Y + heightAt(x + 0.5, z + 0.5) + 0.02 + v * 0.003;
        vecPos.set(wx(x + 0.5), y, wz(z + 0.5));
        const s = 0.9 + v * 0.04;
        vecScale.set(s, 1, s);
        mat4.compose(vecPos, quat, vecScale);
        im.setMatrixAt(j, mat4);
      }
      im.instanceMatrix.needsUpdate = true;
    }
  }
  rebuildSpread();

  function update(dt) {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    time += step;

    // 机关：按钮下沉、抬升布升起、光环跟着转
    for (const view of switchViews) {
      const on = !!view.sw.on;
      view.k += ((on ? 1 : 0) - view.k) * Math.min(1, step * 12);
      view.cap.position.y = -view.k * 0.1;
      view.lift.position.y = 0.04 + view.k * 0.3;
      const glow = 1 + view.k * 0.3 + Math.sin(time * 4) * 0.03 * view.k;
      view.ring.scale.setScalar(glow);
      view.ring.rotation.z = time * 1.1 * view.k;
    }

    // 便桥：从中间往两头铺开 / 收回
    for (const view of bridgeViews) {
      const open = !!view.bridge.open;
      view.k += ((open ? 1 : 0) - view.k) * Math.min(1, step * 4.5);
      const span = 1 - 0.35;
      for (const slot of view.slots) {
        const p = clamp((view.k - slot.delay) / span, 0, 1);
        slot.mesh.position.set(slot.x * p, 0.06, slot.z * p);
        const s = 0.15 + 0.85 * p;
        slot.mesh.scale.set(s, 1, s);
        slot.mesh.visible = p > 0.02;
      }
    }

    // 扩散层：规则层版本变了就重铺；给了 heightAt 就按 5Hz 贴合褶皱
    if (terrain && terrain.spreadVersion !== spreadVersion) {
      spreadVersion = terrain.spreadVersion;
      spreadClock = 0;
      rebuildSpread();
    } else if (opts.heightAt) {
      spreadClock += step;
      if (spreadClock > 0.2) { spreadClock = 0; rebuildSpread(); }
    }
  }

  function dispose() {
    scene?.remove?.(root);
    for (const resource of ownResources) resource.dispose?.();
    ownResources.length = 0;
    for (let k = 0; k < 3; k++) buckets[k].length = 0;
    switchViews.length = 0;
    bridgeViews.length = 0;
    // 开关 / 桥 / 沟的几何与材质都来自 kit 的共享缓存，按 kit.js 的约定留给后续场景复用。
  }

  return { update, dispose, root };
}
