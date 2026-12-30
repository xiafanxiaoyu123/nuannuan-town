// 奇妙料理屋 (BistroGame) —— 3D 厨房场景搭建、工位空间坐标、机关与抛物线动效子模块
import { THREE, cbox, box, cyl, sph, torus, group, mat, glow, textPlane, disposeSceneResources } from '../core/kit.js';
import { Character, Momo, outfitToLook, randomNpcLook } from '../models/character.js';
import { S } from '../core/state.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { squashPulse } from '../core/util.js';
import { roomLights } from './common.js';
import { buildShopStage } from './shop-stage.js';
import { stationRect, stationSpot, bistroStyle } from '../shared/bistro-levels.js';
import { ingredientModel, tagBistroPick } from './bistro-decor.js';
import { potFill, openCyl, cutStep } from '../models/kitchen-rush-items.js';

const DEFAULT_INGS = [
  { id: 'meat', name: '鲜嫩肉饼', icon: '🥩', color: '#e26a5a' },
  { id: 'shrimp', name: '海湾鲜虾', icon: '🍤', color: '#ff9d5c' },
  { id: 'tomato', name: '阳光番茄', icon: '🍅', color: '#f0544f' },
  { id: 'greens', name: '脆甜生菜', icon: '🥬', color: '#6fcf9f' },
  { id: 'cheese', name: '奶香芝士', icon: '🧀', color: '#ffd24a' },
];

// 锅的状态 → 锅里画什么（bistro 的 fire 也是焦锅，火苗另由 fire 网格表现）
const BISTRO_POT_STAGE = { idle: 'empty', cooked: 'done', over: 'over', fire: 'burnt', burnt: 'burnt' };
const _mixC = new THREE.Color(), _addC = new THREE.Color();
function bistroSoupColor(ings, table) {
  _mixC.setRGB(0, 0, 0);
  for (const id of ings) _mixC.add(_addC.set(table.find((x) => x.id === id)?.color || '#f0544f'));
  return '#' + _mixC.multiplyScalar(1 / Math.max(1, ings.length)).getHexString();
}
// 签名不变不重建：只有加料、熟了、过头、糊了这几个瞬间才换模型。
function syncBistroPotFill(bistro, pm, pot) {
  const stage = BISTRO_POT_STAGE[pot.state] || (pot.ings.length >= 2 ? 'cooking' : 'filling');
  const sig = `${stage}|${pot.ings.join(',')}`;
  if (pm.fillSig === sig) return;
  if (pm.fill) pm.pot.remove(pm.fill);
  const table = bistro.ings || DEFAULT_INGS;
  pm.fill = potFill(stage, {
    color: bistroSoupColor(pot.ings, table), fill: Math.min(1, pot.ings.length / 2),
    chunks: pot.ings.map((id) => table.find((x) => x.id === id)?.color || '#f0544f'),
  });
  pm.fill.scale.setScalar(1.45);
  pm.pot.add(pm.fill); pm.fillSig = sig;
}

// 模块级预分配算子与坐标缓冲：严禁在每帧热路径或抛投交互中产生 Vector3 / 临时数组 GC
const _stationVec = new THREE.Vector3();
const _fxVecA = new THREE.Vector3();
const _fxVecB = new THREE.Vector3();
const _boardPosCache = [[0, 1.32, 0], [0, 1.32, 0]];
const _potPosCache = [[0, 1.42, 0], [0, 1.42, 0]];
const _arcPt = [0, 0, 0];
const ZONE_RING_KEYS = ['crate', 'prep', 'cook', 'serve', 'wash'];
const PORTAL_ACTORS = ['nikki', 'partner'];
const MOVE_ACTORS = [{ key: 'nikkiTarget', who: 'nikki' }, { key: 'partnerTarget', who: 'partner' }];

// 计算抛投弧线或跨传送门双段弧线在进度 u ∈ [0,1] 处的空间坐标（写入预分配 _arcPt，零 GC）
function sampleThrowArc(from, to, u, portals, apex = 1.5) {
  if (portals && Math.sign(from[0]) !== Math.sign(to[0])) {
    const pa = from[0] < 0 ? portals.a : portals.b, pb = from[0] < 0 ? portals.b : portals.a;
    if (u < 0.5) {
      const u1 = u * 2;
      _arcPt[0] = from[0] + (pa[0] - from[0]) * u1;
      _arcPt[2] = from[2] + (pa[1] - from[2]) * u1;
      _arcPt[1] = from[1] + (0.6 - from[1]) * u1 + (apex * 0.78) * 4 * u1 * (1 - u1);
    } else {
      const u2 = (u - 0.5) * 2;
      _arcPt[0] = pb[0] + (to[0] - pb[0]) * u2;
      _arcPt[2] = pb[1] + (to[2] - pb[1]) * u2;
      _arcPt[1] = 0.6 + (to[1] - 0.6) * u2 + (apex * 0.9) * 4 * u2 * (1 - u2);
    }
    return _arcPt;
  }
  _arcPt[0] = from[0] + (to[0] - from[0]) * u;
  _arcPt[2] = from[2] + (to[2] - from[2]) * u;
  _arcPt[1] = from[1] + (to[1] - from[1]) * u + apex * 4 * u * (1 - u);
  return _arcPt;
}

// 竖放台面贴哪面墙就朝哪边开口；横放台面朝镜头（+z）
function stationFaceAngle(st) {
  return st.dir === 'row' ? Math.PI / 2 : st.x < 0 ? Math.PI : 0;
}

// 0. 地面五色功能分区防滑地垫 + 工位站位发光引导圈
function buildZoneMatsAndRings(bistro, sc, M) {
  bistro.zoneRings = {};
  const addZoneMat = (x, z, w, d, borderCol, innerCol, rotY = 0) => {
    const m = group(x, 0, z);
    m.rotation.y = rotY;
    m.add(
      cbox(w, 0.024, d, borderCol, 0, 0.012, 0, { r: 0.08, cast: false }),
      cbox(Math.max(0.4, w - 0.24), 0.028, Math.max(0.4, d - 0.24), innerCol, 0, 0.016, 0, { r: 0.06, cast: false }),
    );
    sc.add(m);
  };
  const addSpotRing = (kind, col) => {
    const sp = stationSpot(M, kind);
    if (!sp) return;
    const g = group(sp[0], 0.025, sp[1]);
    const ring = torus(0.58, 0.045, glow(col, col, 0.55, 1.4), 0, 0, 0, { rx: Math.PI / 2, cast: false });
    const disc = cyl(0.52, 0.52, 0.012, mat(col, { opacity: 0.22 }), 0, -0.005, 0, { seg: 20, cast: false });
    g.add(ring, disc);
    sc.add(g);
    bistro.zoneRings[kind] = { group: g, ring, disc };
  };
  const crateRot = M.crates.dir === 'row' ? Math.PI / 2 : 0;
  const passRot = stationFaceAngle(M.pass);
  addZoneMat(M.crates.x, M.crates.z, 2.2, 6.8, '#8ad4a4', '#d8f5e2', crateRot);
  addZoneMat(M.chop.x, M.chop.z, 4.1, 2.25, '#ffd463', '#fff3c4', 0);
  addZoneMat(M.stove.x, M.stove.z, 4.45, 2.25, '#ff9478', '#ffdcd2', 0);
  addZoneMat(M.pass.x, M.pass.z, 2.35, 5.25, '#f2ba49', '#ffebb8', passRot);
  addSpotRing('crate', '#5ec485');
  addSpotRing('prep', '#f5b82e');
  addSpotRing('cook', '#ff6f4f');
  addSpotRing('serve', '#f0af32');
  addSpotRing('wash', '#4cc3dc');
}

// 1. 生鲜食材箱（🥩肉饼 / 🍤鲜虾 / 🍅番茄 / 🥬生菜 / 🧀芝士）
function buildIngredientCrates(bistro, sc, M, ST) {
  const ings = bistro.ings || DEFAULT_INGS;
  const crateRot = M.crates.dir === 'row' ? Math.PI / 2 : 0;
  bistro.crateRoot = group(M.crates.x, 0, M.crates.z);
  bistro.crateNodes = [];
  ings.forEach((ing, i) => {
    const z = (i - 2) * 1.25;
    const crateG = group(0, 0, z);
    // 箱盖上摆一份放大饱满的立体食材模型，视野清爽不遮挡通道
    const food = ingredientModel(ing.id);
    food.position.set(0, 1.04, 0);
    food.scale.setScalar(1.42);
    crateG.add(
      cbox(1.3, 0.92, 1.05, ST.crate, 0, 0.46, 0, { r: 0.08 }),
      cbox(1.34, 0.08, 1.08, '#8bd1a2', 0, 0.06, 0, { r: 0.04, cast: false }),
      cbox(1.1, 0.1, 0.86, ing.color, 0, 0.94, 0, { r: 0.05 }),
      food,
    );
    bistro.crateRoot.add(crateG);
    bistro.crateNodes.push(tagBistroPick(bistro, crateG, { kind: 'crate', id: ing.id, index: i }, [1.35, 1.5, 1.15, 0, 0.78, 0]));
  });
  bistro.crateRoot.rotation.y = crateRot;
  sc.add(bistro.crateRoot);
}

// 2. 双工位切配案板台 + 3D 刀架调料瓶 + 发条智能自动切配机械臂
function buildChopCounter(bistro, sc, M, ST) {
  const chopCounter = group(M.chop.x, 0, M.chop.z);
  chopCounter.add(
    box(3.4, 1.0, 1.5, ST.counter, 0, 0, 0, { r: 0.08 }),
    cbox(3.48, 0.1, 1.56, '#ffd463', 0, 0.06, 0, { r: 0.04, cast: false }),
    cbox(3.56, 0.12, 1.64, ST.top, 0, 1.04, 0, { r: 0.05 }),
    // 中央实木刀架与双主厨刀柄 + 三色香料罐 + 冷拼沙拉碗
    cbox(0.28, 0.28, 0.22, '#8c583a', 0, 1.22, -0.42, { r: 0.04 }),
    cbox(0.05, 0.16, 0.08, '#3a2a22', -0.06, 1.4, -0.42, { r: 0.02, rz: 0.18 }),
    cbox(0.05, 0.16, 0.08, '#3a2a22', 0.06, 1.4, -0.42, { r: 0.02, rz: -0.18 }),
    cyl(0.08, 0.08, 0.22, '#f0544f', -1.48, 1.1, -0.45, { seg: 10 }),
    cyl(0.08, 0.08, 0.19, '#ffd24a', -1.28, 1.1, -0.48, { seg: 10 }),
    cyl(0.22, 0.16, 0.14, '#7fd6a8', 1.42, 1.1, -0.42, { seg: 14 }),
  );
  bistro.boardHolders = [];
  bistro.boardNodes = [];
  [-0.85, 0.85].forEach((sx, i) => {
    const boardG = group(sx, 1.12, 0);
    boardG.add(
      cbox(1.1, 0.08, 0.86, '#fff8ee', 0, 0, 0, { r: 0.04 }),
      cbox(0.42, 0.03, 0.1, '#d6dde6', 0.36, 0.05, 0.28, { r: 0.01, ry: 0.35, cast: false }),
    );
    const holder = group(0, 0.06, 0);
    holder.userData = { pick: { kind: 'board', index: i } };
    boardG.add(holder);
    chopCounter.add(boardG);
    bistro.boardHolders.push(holder);
    bistro.boardNodes.push(tagBistroPick(bistro, boardG, { kind: 'board', index: i }, [1.35, 1.4, 1.35, 0, 0.2, 0]));
  });
  // 发条自动切菜机械臂（解锁自动切菜或星梦工坊主题时激活显形并上下挥动切刀）
  bistro.autoChopArm = group(0, 1.12, -0.52);
  const armBeam = group(0, 0.56, 0.28);
  armBeam.add(
    cbox(2.1, 0.08, 0.1, '#f5c249', 0, 0, 0, { r: 0.03 }),
    cbox(0.36, 0.22, 0.04, '#e6eef7', -0.85, -0.16, 0.12, { r: 0.01 }),
    cbox(0.36, 0.22, 0.04, '#e6eef7', 0.85, -0.16, 0.12, { r: 0.01 }),
  );
  const armGear = torus(0.22, 0.045, glow('#ffd76a', '#ff9a3c', 0.65, 1.5), 0, 0.58, -0.05);
  bistro.autoChopArm.add(
    cyl(0.07, 0.09, 0.64, '#d99b2e', -0.95, 0, 0, { seg: 10 }),
    cyl(0.07, 0.09, 0.64, '#d99b2e', 0.95, 0, 0, { seg: 10 }),
    armBeam,
    armGear,
  );
  bistro.autoChopArm.userData = { armBeam, armGear };
  bistro.autoChopArm.visible = !!(bistro.upgrades.autoChop || bistro.theme.id === 'magic');
  chopCounter.add(bistro.autoChopArm);
  sc.add(chopCounter);
}

// 3. 双口汤锅与铁板煎锅灶台 + 秘制淋酱铜锅 + 脚踏鼓风加速板
function buildStoveCounter(bistro, sc, M, ST) {
  const stoveCounter = group(M.stove.x, 0, M.stove.z);
  stoveCounter.add(
    box(3.8, 1.0, 1.5, ST.stove, 0, 0, 0, { r: 0.08 }),
    cbox(3.88, 0.1, 1.56, '#ff9478', 0, 0.06, 0, { r: 0.04, cast: false }),
    cbox(3.96, 0.12, 1.64, '#b9c2cc', 0, 1.04, 0, { r: 0.05 }),
    // 右侧酱香淋酱保温小铜锅
    cyl(0.22, 0.19, 0.22, '#d97b38', 1.62, 1.1, -0.35, { seg: 14 }),
    cyl(0.19, 0.19, 0.04, '#8c3528', 1.62, 1.29, -0.35, { seg: 12 }),
  );
  // 灶台前侧鼓风加速踏板（主副厨站位看火时高亮呼吸）
  bistro.bellowsPedal = cbox(1.1, 0.06, 0.42, glow('#ff9a3c', '#ff5238', 0.35, 1.2), 0, 0.04, 1.02, { r: 0.03, cast: false });
  stoveCounter.add(bistro.bellowsPedal);
  bistro.potMeshes = [];
  bistro.stoveNodes = [];
  [-0.95, 0.95].forEach((x, i) => {
    const fire = cyl(0.52, 0.56, 0.08, glow('#ff9a3c', '#ff5238', 0.55, 2.2), x, 1.12, 0, { seg: 16 });
    const innerRing = torus(0.42, 0.032, glow('#ffe680', '#ff6b3d', 0.85, 2.5), 0, 0.035, 0, { rx: Math.PI / 2, cast: false });
    const tongues = group(0, 0.04, 0);
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const tongue = cyl(0.02, 0.09, 0.18, glow(k % 2 ? '#ffe37a' : '#ff8c42', '#ff3b2f', 0.8, 2.3),
        Math.cos(ang) * 0.44, 0.06, Math.sin(ang) * 0.44, { seg: 8, cast: false });
      tongue.rotation.z = -Math.cos(ang) * 0.28;
      tongue.rotation.x = Math.sin(ang) * 0.28;
      tongues.add(tongue);
    }
    fire.add(innerRing, tongues);
    fire.userData = { innerRing, tongues };
    fire.visible = false;
    const grate = torus(0.48, 0.035, '#49505c', x, 1.12, 0, { rx: Math.PI / 2, cast: false });
    const pot = group(x, 1.16, 0);
    // 开口锅身：锅里的汤色、生料块、汤勺与焦壳由 syncBistroPotFill 按锅的状态换上
    pot.add(
      openCyl(0.5, 0.44, 0.48, '#d9e2ec', 0, { rough: 0.45, metal: 0.25 }),
      cyl(0.43, 0.43, 0.03, '#8f9ba8', 0, 0.01, 0, { seg: 18, cast: false }),
      torus(0.5, 0.035, '#b2bcc8', 0, 0.48, 0, { rx: Math.PI / 2, cast: false }),
      cbox(0.16, 0.05, 0.1, '#d99b2e', -0.54, 0.36, 0, { r: 0.02 }),
      cbox(0.16, 0.05, 0.1, '#d99b2e', 0.54, 0.36, 0, { r: 0.02 }),
    );
    stoveCounter.add(grate, fire, pot);
    bistro.stoveNodes.push(tagBistroPick(bistro, pot, { kind: 'stove', index: i }, [1.38, 1.4, 1.38, 0, 0.25, 0]));
    bistro.potMeshes.push({ fire, pot, fill: null, fillSig: '' });
  });
  sc.add(stoveCounter);
}

// 4. 传菜出餐窗口 + 脏盘回收清洗水槽 + 朝向镜头的门头标牌 + 涡轮旋转洗碗喷淋臂
function buildPassAndSinkCounter(bistro, sc, M, ST) {
  const passRot = stationFaceAngle(M.pass);
  const passCounter = group(M.pass.x, 0, M.pass.z);
  passCounter.rotation.y = passRot;
  passCounter.add(
    box(1.6, 1.05, 4.6, ST.pass, 0, 0, 0, { r: 0.08 }),
    cbox(1.68, 0.1, 2.4, '#f2ba49', 0, 0.06, -1.05, { r: 0.04, cast: false }),
    cbox(1.68, 0.1, 2.2, '#6fd8eb', 0, 0.06, 1.2, { r: 0.04, cast: false }),
    cbox(1.76, 0.14, 4.76, ST.passTop, 0, 1.08, 0, { r: 0.06 }),
    // 传菜按铃与金铜保温灯架
    cyl(0.14, 0.16, 0.09, '#ffd24f', -0.45, 1.15, -1.85, { seg: 14 }),
    sph(0.05, '#fff6d6', -0.45, 1.25, -1.85),
    cyl(0.04, 0.04, 1.15, '#c9963b', 0.45, 1.12, -1.9, { seg: 8 }),
    cyl(0.04, 0.04, 1.15, '#c9963b', 0.45, 1.12, -0.2, { seg: 8 }),
    cbox(0.28, 0.1, 1.85, '#c9963b', 0.45, 2.26, -1.05, { r: 0.03 }),
    sph(0.11, glow('#ffdf8e', '#ff9a3c', 0.75, 1.8), 0.45, 2.18, -1.45, { cast: false }),
    sph(0.11, glow('#ffdf8e', '#ff9a3c', 0.75, 1.8), 0.45, 2.18, -0.65, { cast: false }),
    // 水槽与天鹅颈水龙头
    cbox(1.1, 0.22, 1.3, '#8fd8ec', 0, 1.12, 1.35, { r: 0.06 }),
    cyl(0.045, 0.055, 0.42, '#dce4ee', 0.42, 1.15, 1.35, { seg: 10 }),
    cbox(0.32, 0.05, 0.06, '#dce4ee', 0.28, 1.54, 1.35, { r: 0.02 }),
    sph(0.11, '#ffffff', -0.18, 1.23, 1.18, { cast: false }),
    sph(0.08, '#e8fbff', 0.12, 1.22, 1.52, { cast: false }),
  );
  // 涡轮自动洗碗旋转喷淋头（解锁自动洗碗时显形并旋转喷洒水花）
  bistro.turboSinkRig = group(0, 1.62, 1.35);
  const sprayRotor = group(0, 0, 0);
  sprayRotor.add(
    torus(0.28, 0.035, glow('#7fe7ff', '#38b6ff', 0.75, 1.6), 0, 0, 0, { rx: Math.PI / 2, cast: false }),
    cbox(0.58, 0.04, 0.06, '#e6f4ff', 0, 0.02, 0, { r: 0.02, cast: false }),
    cbox(0.06, 0.04, 0.58, '#e6f4ff', 0, 0.02, 0, { r: 0.02, cast: false }),
    sph(0.06, glow('#b8f2ff', '#4dc9ff', 0.85, 1.8), -0.24, -0.14, 0, { cast: false }),
    sph(0.06, glow('#b8f2ff', '#4dc9ff', 0.85, 1.8), 0.24, -0.14, 0, { cast: false }),
  );
  bistro.turboSinkRig.add(sprayRotor);
  bistro.turboSinkRig.userData = { sprayRotor, pick: { kind: 'sink' } };
  bistro.turboSinkRig.visible = !!bistro.upgrades.turboSink;
  passCounter.add(bistro.turboSinkRig);
  bistro.sinkNode = tagBistroPick(bistro, group(0, 1.18, 1.35), { kind: 'sink' }, [1.7, 1.6, 2.0, 0, 0.3, 0]);
  passCounter.add(bistro.sinkNode);

  const passSign = textPlane('🛎️出餐传菜窗 · 🫧洗碗槽', { size: 46, color: '#863254', height: 0.34, bg: 'rgba(255,250,240,0.94)', weight: 700 });
  const passSignWrap = group(0, 2.76, -0.38);
  passSignWrap.rotation.y = -passRot;
  passSignWrap.rotation.x = -0.36;
  passSignWrap.add(passSign);
  passCounter.add(passSignWrap);
  // 黄铜传菜升降梯（Dumbwaiter Lift：随待出餐盘数或传菜口开启上下升降）
  const dumbwaiterG = group(-0.38, 1.08, -1.05);
  dumbwaiterG.add(
    cyl(0.03, 0.03, 1.18, '#c9963b', 0, 0.58, -0.32, { seg: 8 }),
    cyl(0.03, 0.03, 1.18, '#c9963b', 0, 0.58, 0.32, { seg: 8 }),
    cbox(0.18, 0.06, 0.72, '#d8a648', 0, 1.18, 0, { r: 0.02 }),
  );
  bistro.dumbwaiterTray = cbox(0.42, 0.05, 0.56, '#f4d28c', 0.06, 0.12, 0, { r: 0.02, cast: false });
  dumbwaiterG.add(bistro.dumbwaiterTray);
  passCounter.add(dumbwaiterG);
  bistro.plateHolders = group(0, 1.18, -1.1);
  bistro.plateHolders.userData = { pick: { kind: 'plate', index: 0 } };
  passCounter.add(bistro.plateHolders);
  bistro.plateNode = tagBistroPick(bistro, group(0, 1.18, -1.05), { kind: 'plate', index: 0 }, [1.7, 1.6, 2.2, 0, 0.3, 0]);
  passCounter.add(bistro.plateNode);
  bistro.customerNodes = [0, 1, 2].map((i) => {
    const cg = group(-0.35, 1.85, -1.7 + i * 0.65);
    cg.add(cbox(0.12, 0.26, 0.38, '#fffdf9', 0, 0, 0, { r: 0.03, cast: false }));
    passCounter.add(cg);
    return tagBistroPick(bistro, cg, { kind: 'customer', index: i }, [0.95, 0.85, 0.6, 0, 0, 0]);
  });
  // 传菜口闸门：短时开合，关闭时挡住传菜窗口（视觉升降滑动 + 顶部节奏警示灯 + 底部警戒条）
  bistro.gateMesh = group(0, 0, 0);
  const gatePanel = cbox(0.16, 1.05, 2.2, '#7fc4f5', 0, 1.72, 0.2, { r: 0.06, cast: false });
  const gateHeader = cbox(0.2, 0.14, 2.3, '#ffd24f', 0, 2.28, 0.2, { r: 0.05, cast: false });
  const gateStripe = cbox(0.22, 0.09, 2.08, glow('#ff9a3c', '#ff5238', 0.65, 1.7), 0, 1.24, 0.2, { r: 0.03, cast: false });
  const gateBeacon = sph(0.095, glow('#ffe37a', '#ff5238', 0.88, 2.4), 0, 2.44, 0.2, { cast: false });
  bistro.gateMesh.add(gatePanel, gateHeader, gateStripe, gateBeacon);
  bistro.gateMesh.userData = { gateStripe, gateBeacon };
  bistro.gateMesh.position?.set(0.02, 0, -1.1);
  passCounter.add(bistro.gateMesh);
  sc.add(passCounter);
}

// 4.5 案板切妥 → 目标汤锅的 3D 抛物线荧光预览虚线弧（Diegetic Trajectory Arc + 落锅光环）
function buildThrowTrajectoryArc(bistro, sc) {
  bistro.throwArcDots = [];
  bistro.throwArcGroup = group(0, 0, 0);
  for (let k = 0; k < 11; k++) {
    const isMajor = k % 2 === 0;
    const dot = sph(isMajor ? 0.068 : 0.052, glow(isMajor ? '#ffe37a' : '#fff7dc', isMajor ? '#ff9a3c' : '#ffd24f', 0.9, 2.2), 0, 0, 0, { cast: false });
    bistro.throwArcGroup.add(dot);
    bistro.throwArcDots.push(dot);
  }
  bistro.throwLandingRing = torus(0.36, 0.028, glow('#ffe37a', '#ff8c3b', 0.85, 2.1), 0, 0, 0, { rx: Math.PI / 2, cast: false });
  bistro.throwArcGroup.add(bistro.throwLandingRing);
  bistro.throwArcGroup.visible = false;
  sc.add(bistro.throwArcGroup);
}

// 5. 中岛（可旋转的风车中岛 / 无中岛时为空组，主题动画照常引用）
function buildCenterIsland(bistro, sc, M, ST) {
  bistro.islandGroup = group(M.island?.x ?? 0, 0, M.island?.z ?? -1.1);
  if (M.island) {
    bistro.islandGroup.add(
      box(M.island.w, 0.96, M.island.d, ST.counter, 0, 0, 0, { r: 0.1 }),
      cbox(M.island.w + 0.18, 0.12, M.island.d + 0.16, ST.top, 0, 1.0, 0, { r: 0.06 }),
    );
    const themeSign = textPlane(`${M.name}`, { size: 46, color: '#ad587c', height: 0.24 });
    themeSign.position?.set(0, 1.35, M.island.d / 2 - 0.05);
    bistro.islandGroup.add(themeSign);
  }
  sc.add(bistro.islandGroup);
}

// 6. 本关机关：隔断、水道与跳板、传送带、传送门、灭火器及不可通行区
function buildMapExtrasAndColliders(bistro, sc, M) {
  const ings = bistro.ings || DEFAULT_INGS;
  bistro.plank = null; bistro.beltItems = []; bistro.portals = null;
  for (const ex of M.extras) {
    if (ex.kind === 'divider') {
      const g = group(ex.x, 0, ex.z);
      if (ex.look === 'hedge') {
        g.add(box(ex.w, 1.1, ex.d, '#7cc58a', 0, 0, 0, { r: 0.2 }));
        for (let k = 0; k < Math.floor(ex.d / 0.9); k++) g.add(cbox(0.26, 0.26, 0.26, k % 2 ? '#ff9fbd' : '#ffd76a', 0, 1.18, -ex.d / 2 + 0.45 + k * 0.9, { r: 0.12 }));
      } else {
        g.add(box(ex.w, 1.0, ex.d, '#f5e1c8', 0, 0, 0, { r: 0.08 }), cbox(ex.w + 0.14, 0.12, ex.d + 0.14, '#ff9a62', 0, 1.04, 0, { r: 0.05 }));
      }
      sc.add(g);
    } else if (ex.kind === 'water') {
      sc.add(cbox(ex.w, 0.06, ex.d, mat('#7fc4f5', { opacity: 0.85 }), ex.x, 0.03, ex.z, { r: 0.02, cast: false }));
    } else if (ex.kind === 'plank') {
      const g = group(ex.x, 0, ex.z);
      g.add(cbox(ex.w, 0.12, ex.d, '#c9965f', 0, 0.12, 0, { r: 0.03 }));
      for (const sx of [-1, 1]) g.add(cbox(0.08, 0.3, ex.d, '#8a6a55', sx * ex.w / 2, 0.24, 0, { r: 0.02 }));
      sc.add(g);
      bistro.plank = { ...ex, mesh: g, z0: ex.z };
    } else if (ex.kind === 'belt') {
      const len = ex.x1 - ex.x0, g = group((ex.x0 + ex.x1) / 2, 0, ex.z);
      g.add(box(len, 0.62, 0.9, '#5b4252', 0, 0, 0, { r: 0.06 }), cbox(len, 0.06, 0.8, '#3c3f48', 0, 0.64, 0, { r: 0.02 }));
      for (let k = 0; k < 4; k++) {
        const ing = ings[k % ings.length];
        const m = cbox(0.34, 0.2, 0.34, ing.color, 0, 0.78, 0, { r: 0.06 });
        g.add(m); bistro.beltItems.push({ m, u: k / 4, len });
      }
      sc.add(g);
    } else if (ex.kind === 'portal') {
      bistro.portals = { a: ex.a, b: ex.b };
      for (const [i, pt] of [ex.a, ex.b].entries()) {
        const ring = cyl(0.55, 0.55, 0.05, glow(i ? '#ffb347' : '#7fc4f5', i ? '#ff8a3d' : '#5fa8ee', 0.6, 2.0), pt[0], 0.02, pt[1], { seg: 24, cast: false });
        sc.add(ring);
      }
    } else if (ex.kind === 'extinguisher') {
      sc.add(cyl(0.18, 0.2, 0.7, '#e2453c', ex.x, 0, ex.z, { seg: 12 }), cyl(0.06, 0.06, 0.16, '#3c3f48', ex.x, 0.7, ex.z, { seg: 8 }));
    }
  }
  bistro.blocks = ['crates', 'chop', 'stove', 'pass'].map((k) => stationRect(M, k)).filter(Boolean)
    .concat(M.extras.filter((e) => e.kind === 'divider').map((e) => ({ x: e.x, z: e.z, w: e.w + 0.1, d: e.d + 0.1 })));
  bistro.waters = M.extras.filter((e) => e.kind === 'water');
}

// 7. 主厨 P1（暖暖）与 副厨 P2 + 大喵督导
function spawnBistroCharacters(bistro, sc, M) {
  bistro.nikki = new Character(outfitToLook(bistro.outfit, { fabricThumb: S.dye?.dressPrints?.[bistro.outfit.dress]?.thumb }));
  const spawnA = stationSpot(M, 'prep'), spawnB = stationSpot(M, 'cook');
  bistro.nikki.root?.position?.set(spawnA[0], 0, spawnA[1] + 0.6);
  bistro.nikki.root?.scale?.setScalar(1.25);
  if (bistro.nikki.root) sc.add(bistro.nikki.root);

  bistro.partnerCh = new Character(randomNpcLook(3));
  bistro.partnerCh.root?.position?.set(spawnB[0], 0, spawnB[1] + 0.6);
  bistro.partnerCh.root?.scale?.setScalar(1.22);
  if (bistro.partnerCh.root) {
    sc.add(bistro.partnerCh.root);
    tagBistroPick(bistro, bistro.partnerCh.root, { kind: 'partner' }, [1.1, 2.1, 1.1, 0, 1.0, 0]);
  }

  bistro.momo = new Momo();
  bistro.momo.root?.position?.set(-4.6, 0, 1.6);
  if (bistro.momo.root) sc.add(bistro.momo.root);
}

export function buildBistroScene(bistro) {
  bistro.stationPicks = [];
  const sc = bistro.scene;
  const ST = (bistro.style = bistroStyle(bistro.stage, bistro.level));
  const M = bistro.map;
  // 小舞台：一块刚好托住本关厨房（各工位 + 可走地面）的地台，没有墙和整屋地砖；客人不进厨房，不建街边
  const [bx0, bx1, bz0, bz1] = M.bounds || [-5.2, 4.8, -3.6, 2.2];
  const x0 = Math.min(bx0 - 0.9, M.crates.x - 1.3, M.pass.x - 1.3), x1 = Math.max(bx1 + 0.9, M.crates.x + 1.3, M.pass.x + 1.6);
  const z0 = Math.min(bz0 - 0.9, M.chop.z - 1.3, M.stove.z - 1.3), z1 = bz1 + 1.1;
  const stageW = x1 - x0;
  buildShopStage(sc, {
    w: stageW, cx: (x0 + x1) / 2, z0, z1, street: false,
    floor: ST.floorA, plank: ST.floorB, sky: ST.wall,
  });
  roomLights(sc, { color: ST.light, ground: ST.ground });
  bistro.camera.position.set(0, 9.4, 11.6);
  bistro.camera.lookAt(0, 1.85, -1.35);

  buildZoneMatsAndRings(bistro, sc, M);
  buildIngredientCrates(bistro, sc, M, ST);
  buildChopCounter(bistro, sc, M, ST);
  buildStoveCounter(bistro, sc, M, ST);
  buildPassAndSinkCounter(bistro, sc, M, ST);
  buildThrowTrajectoryArc(bistro, sc);
  buildCenterIsland(bistro, sc, M, ST);
  buildMapExtrasAndColliders(bistro, sc, M);
  spawnBistroCharacters(bistro, sc, M);
}

// ---------- 工位坐标与距离辅助 ----------
export function getStationSpot(bistro, kind) { return stationSpot(bistro.map, kind); }
export function getStationAt(bistro, kind, y) {
  const st = bistro.map[kind];
  return _stationVec.set(st?.x ?? 0, y, st?.z ?? 0);
}

export function isNearStation(bistro, kind, who = 'nikki') {
  const spot = bistro.stationSpots(kind), p = (who === 'partner' ? bistro.partnerCh : bistro.nikki)?.root?.position;
  return !!(spot && p && Math.hypot(p.x - spot[0], p.z - spot[1]) <= 1.8);
}

export function isStationStaffed(bistro, kind) {
  const spot = bistro.stationSpots(kind), near = bistro.counterSpots ? 0.7 : 1.7; // 新台面工位间距约为原来一半，加成半径同比缩小
  const p1 = bistro.nikki?.root?.position;
  if (p1 && spot && Math.hypot(p1.x - spot[0], p1.z - spot[1]) <= near) return true;
  const p2 = bistro.partnerCh?.root?.position;
  return !!(p2 && spot && Math.hypot(p2.x - spot[0], p2.z - spot[1]) <= near);
}

export function getBoardWorldPos(bistro, b) {
  const slot = bistro.boards.indexOf(b) <= 0 ? 0 : 1, out = _boardPosCache[slot];
  out[0] = bistro.map.chop.x + (slot === 0 ? -0.85 : 0.85); out[1] = 1.32; out[2] = bistro.map.chop.z;
  return out;
}

export function getPotWorldPos(bistro, pot) {
  const slot = bistro.pots.indexOf(pot) === 0 ? 0 : 1, out = _potPosCache[slot];
  out[0] = bistro.map.stove.x + (slot === 0 ? -0.95 : 0.95); out[1] = 1.42; out[2] = bistro.map.stove.z;
  return out;
}

// ---------- 3D 食材/餐盘同步、抛物线投射与每帧机关动效 ----------
export function syncBistro3DKitchen(bistro) {
  if (bistro.autoChopArm) bistro.autoChopArm.visible = !!(bistro.upgrades.autoChop || bistro.theme.id === 'magic');
  if (bistro.turboSinkRig) bistro.turboSinkRig.visible = !!bistro.upgrades.turboSink;
  if (bistro.boardHolders) {
    bistro.boards.forEach((b, i) => {
      const hld = bistro.boardHolders[i];
      if (!hld) return;
      const cut = b.ing && !b.done ? cutStep(b.prog / (b.need || 1)) : 0;
      const sig = `${b.ing || ''}:${b.done ? 1 : 0}:${cut}`;
      if (hld.userData?.sig === sig) return;
      hld.userData = { ...(hld.userData || {}), sig };
      while (hld.children?.length) hld.remove(hld.children[0]);
      if (b.ing) {
        // 生的整颗站在案板上；切的过程分两档（整颗变小、片越堆越多）；切好后换成小木碟（与格子厨房同一套造型）
        const m = ingredientModel(b.ing, b.done, cut);
        m.scale.setScalar(b.done ? 1.3 : 1.1);
        hld.add(m);
      }
    });
  }
  if (bistro.plateHolders) {
    const sig = `${bistro.cleanPlates}:${bistro.dirtyPlates}:${bistro.platedDishes.map((d) => `${d.recipe?.id || ''}_${d.sauce ? 1 : 0}`).join(',')}`;
    if (bistro.plateHolders.userData?.sig !== sig) {
      bistro.plateHolders.userData = { ...(bistro.plateHolders.userData || {}), sig };
      while (bistro.plateHolders.children?.length) bistro.plateHolders.remove(bistro.plateHolders.children[0]);
      for (let k = 0; k < Math.min(5, bistro.cleanPlates); k++) {
        bistro.plateHolders.add(cyl(0.24, 0.2, 0.05, '#fffdf9', 0, k * 0.055, -0.45, { seg: 12, cast: false }));
      }
      bistro.platedDishes.slice(0, 3).forEach((d, idx) => {
        const z = 0.25 + idx * 0.62;
        const dishG = group(0, 0, z);
        dishG.userData = { pick: { kind: 'plate', index: idx } };
        dishG.add(cyl(0.28, 0.22, 0.05, '#ffffff', 0, 0.025, 0, { seg: 12, cast: false }));
        dishG.add(cyl(0.2, 0.18, 0.12, d.recipe?.color || '#ff9a62', 0, 0.09, 0, { seg: 10, cast: false }));
        if (d.sauce) dishG.add(cbox(0.16, 0.04, 0.16, '#ffd24f', 0, 0.16, 0, { r: 0.02, cast: false }));
        bistro.plateHolders.add(dishG);
      });
    }
  }
}

export function spawnBistroProjectile(bistro, { ingId, from, to, pot, bonus, relay, byAi, portalCross }) {
  const ings = bistro.ings || DEFAULT_INGS;
  const color = ings.find((x) => x.id === ingId)?.color || '#ffd24f';
  const mesh = group(from[0], from[1], from[2]);
  const core = ingredientModel(ingId) || cbox(0.26, 0.26, 0.26, color, 0, 0, 0, { r: 0.06, cast: false });
  core.scale?.setScalar?.(1.18);
  const halo = torus(0.24, 0.024, glow('#ffe37a', color, 0.88, 2.1), 0, 0.02, 0, { rx: Math.PI / 2, cast: false });
  const trail = sph(0.055, glow('#fff6d6', '#ff9a3c', 0.9, 2.2), 0, -0.1, 0, { cast: false });
  mesh.add(core, halo, trail);
  mesh.userData = { core, halo, trail };
  bistro.scene.add(mesh);
  bistro.projectiles.push({
    mesh,
    from: [from[0], from[1], from[2]],
    to: [to[0], to[1], to[2]],
    ingId, pot, t: 0, dur: 0.42, bonus, relay, byAi,
  });
  if (portalCross && bistro.portals) {
    fx.sparkle(bistro.scene, _fxVecA.set(bistro.portals.a[0], 0.9, bistro.portals.a[1]), 6, ['#7fc4f5', '#ffffff']);
    fx.sparkle(bistro.scene, _fxVecB.set(bistro.portals.b[0], 0.9, bistro.portals.b[1]), 6, ['#ffb347', '#ffffff']);
  }
}

export function landBistroProjectile(bistro, pj) {
  if (pj.mesh) { bistro.scene.remove(pj.mesh); disposeSceneResources(pj.mesh); }
  const pIdx = bistro.pots.indexOf(pj.pot);
  if (bistro.potMeshes?.[pIdx]?.pot) squashPulse(bistro.potMeshes[pIdx].pot, 0.16, 0.24, 1);
  if (bistro.stationStaffed('cook') && pj.pot && pj.pot.state === 'cooking') {
    bistro.midAirCatches = (bistro.midAirCatches || 0) + 1;
    const p = _fxVecA.set(pj.to[0], 2.35, pj.to[2]);
    bistro.floatAt(p, '🍳颠勺接球 · 稳接落锅！', 'good');
    fx.sparkle(bistro.scene, p, 8, ['#ffd76a', '#ff9a3c', '#ffffff']);
  }
  audio.sfx('sizzle');
  return true;
}

export function clearBistroProjectiles(bistro) {
  for (const pj of bistro.projectiles) {
    if (pj.mesh) { bistro.scene.remove(pj.mesh); disposeSceneResources(pj.mesh); }
  }
  bistro.projectiles = [];
}

export function stepBistroMapExtras(bistro, dt) {
  if (bistro.plank?.mesh?.position) {
    const pl = bistro.plank, prev = pl.mesh.position.z;
    pl.mesh.position.z = pl.z0 + Math.sin((bistro.elapsed || 0) * pl.speed) * pl.range;
    const dz = pl.mesh.position.z - prev;
    const p1 = bistro.nikki?.root?.position;
    if (p1 && Math.abs(p1.x - pl.x) < pl.w / 2 && Math.abs(p1.z - prev) < pl.d / 2) p1.z += dz;
    const p2 = bistro.partnerCh?.root?.position;
    if (p2 && Math.abs(p2.x - pl.x) < pl.w / 2 && Math.abs(p2.z - prev) < pl.d / 2) p2.z += dz;
  }
  for (const it of bistro.beltItems) {
    it.u = (it.u + dt * 0.35) % 1;
    it.m.position.x = -it.len / 2 + it.u * it.len;
  }
  if (bistro.portals && !(bistro.coop && bistro.level?.divided)) {
    const pa = bistro.portals.a, pb = bistro.portals.b;
    for (let i = 0; i < PORTAL_ACTORS.length; i++) {
      const who = PORTAL_ACTORS[i];
      const ch = who === 'partner' ? bistro.partnerCh : bistro.nikki;
      const p = ch?.root?.position;
      if (!p) continue;
      bistro.portalCd[who] = Math.max(0, bistro.portalCd[who] - dt);
      if (bistro.portalCd[who] > 0) continue;
      let dest = null;
      if (Math.hypot(p.x - pa[0], p.z - pa[1]) < 0.45) dest = pb;
      else if (Math.hypot(p.x - pb[0], p.z - pb[1]) < 0.45) dest = pa;
      if (dest) {
        p.x = dest[0]; p.z = dest[1] + 0.05; bistro.portalCd[who] = 1.2;
        fx.sparkle(bistro.scene, _fxVecA.set(p.x, 1.0, p.z), 10, ['#7fc4f5', '#ffb347', '#ffffff']);
        audio.sfx('whoosh');
      }
    }
  }
}

export function stepBistroActorsAndScene(bistro, dt) {
  if (bistro.theme.id === 'windmill' && bistro.islandGroup?.rotation) {
    bistro.islandAngle += ((Math.floor(bistro.elapsed / 6) * Math.PI / 2) - bistro.islandAngle) * Math.min(1, dt * 3);
    bistro.islandGroup.rotation.y = bistro.islandAngle;
  } else if (bistro.theme.id === 'harbor' && bistro.islandGroup?.position) {
    bistro.islandGroup.position.x = Math.sin(bistro.elapsed * 1.4) * 0.85;
  }

  bistro.stepMapExtras(dt);
  const p1Pos = bistro.nikki?.root?.position;
  if (p1Pos) {
    const dx = (bistro.p1Keys.KeyD ? 1 : 0) - (bistro.p1Keys.KeyA ? 1 : 0);
    const dz = (bistro.p1Keys.KeyS ? 1 : 0) - (bistro.p1Keys.KeyW ? 1 : 0);
    if (dx || dz) {
      bistro.nikkiTarget = null; bistro.pendingAct.nikki = null;
      bistro.moveActor(bistro.nikki, dx * 5.2 * dt, dz * 5.2 * dt);
      bistro.nikki.root.rotation.y = Math.atan2(dx, dz);
      bistro.nikki.targetMove = 1;
    } else {
      bistro.nikki.targetMove = 0;
    }
  }
  const p2Pos = bistro.partnerCh?.root?.position;
  if (p2Pos && bistro.coop) {
    const dx = (bistro.p2Keys.ArrowRight ? 1 : 0) - (bistro.p2Keys.ArrowLeft ? 1 : 0);
    const dz = (bistro.p2Keys.ArrowDown ? 1 : 0) - (bistro.p2Keys.ArrowUp ? 1 : 0);
    if (dx || dz) {
      bistro.partnerTarget = null; bistro.pendingAct.partner = null;
      bistro.moveActor(bistro.partnerCh, dx * 5.2 * dt, dz * 5.2 * dt);
      bistro.partnerCh.root.rotation.y = Math.atan2(dx, dz);
      bistro.partnerCh.targetMove = 1;
    } else {
      bistro.partnerCh.targetMove = 0;
    }
  }

  for (let i = 0; i < MOVE_ACTORS.length; i++) {
    const { key, who } = MOVE_ACTORS[i];
    const actor = who === 'partner' ? bistro.partnerCh : bistro.nikki;
    const target = bistro[key], pos = actor?.root?.position;
    if (!target || !pos) {
      if (bistro.pathWaypoints?.[who]) bistro.pathWaypoints[who] = null;
      continue;
    }
    if (!bistro.pathWaypoints) bistro.pathWaypoints = { nikki: null, partner: null };
    let wp = bistro.pathWaypoints[who];
    if (!wp || wp.gx !== target[0] || wp.gz !== target[1]) {
      wp = { gx: target[0], gz: target[1], pts: bistro.findKitchenPath(pos.x, pos.z, target[0], target[1]) };
      bistro.pathWaypoints[who] = wp;
    }
    while (wp.pts.length > 1 && Math.hypot(wp.pts[0][0] - pos.x, wp.pts[0][1] - pos.z) <= 0.22) {
      wp.pts.shift();
    }
    const curGoal = wp.pts[0] || target;
    const dx = curGoal[0] - pos.x, dz = curGoal[1] - pos.z, distance = Math.hypot(dx, dz);
    const totalDist = Math.hypot(target[0] - pos.x, target[1] - pos.z);
    const step = Math.min(distance, dt * (who === 'partner' && bistro.counterSpots ? 2.9 : 5.2)); // 新台面工位挨得近，搭档走慢些，灶台加成时间与原厨房持平
    if (totalDist > 0.08 && distance > 0.02) {
      const moved = bistro.moveActor(actor, dx / distance * step, dz / distance * step);
      actor.targetMove = 1;
      actor.root.rotation.y = Math.atan2(dx, dz);
      bistro.stuckT[who] = moved < step * 0.3 ? bistro.stuckT[who] + dt : 0;
      if (bistro.stuckT[who] > 0.7 && !(bistro.level?.divided && bistro.coop)) {
        pos.x = target[0]; pos.z = target[1]; bistro.stuckT[who] = 0; bistro.pathWaypoints[who] = null;
        fx.sparkle(bistro.scene, _fxVecA.set(pos.x, 1.2, pos.z), 6, ['#ffffff', '#ffd76a']);
      } else if (bistro.stuckT[who] > 0.7) {
        bistro[key] = null; bistro.pendingAct[who] = null; bistro.pathWaypoints[who] = null; actor.targetMove = 0;
      }
    } else {
      actor.targetMove = 0; bistro[key] = null; bistro.pathWaypoints[who] = null;
      const act = bistro.pendingAct[who];
      bistro.pendingAct[who] = null;
      if (act) act.retry();
    }
  }

  if (bistro.level?.divided && bistro.coop) {
    if (p1Pos) p1Pos.x = Math.min(p1Pos.x, -0.45);
    if (p2Pos) p2Pos.x = Math.max(p2Pos.x, 0.45);
  }

  // 弧线抛投演出：抛物线飞行 + 空中翻滚旋转 + 弧顶高光放大，若跨传送门则双段跃迁落锅
  for (let i = bistro.projectiles.length - 1; i >= 0; i--) {
    const pj = bistro.projectiles[i];
    pj.t += dt;
    const u = Math.min(1, pj.t / pj.dur);
    const pt = sampleThrowArc(pj.from, pj.to, u, bistro.portals, 1.55);
    const arcSin = Math.sin(u * Math.PI);
    pj.mesh?.position?.set?.(pt[0], pt[1], pt[2]);
    pj.mesh?.scale?.setScalar?.(1 + arcSin * (pj.bonus || pj.relay ? 0.3 : 0.18));
    if (pj.mesh?.rotation) {
      pj.mesh.rotation.x += dt * 9.5;
      pj.mesh.rotation.y += dt * 7.2;
      pj.mesh.rotation.z += dt * 6.4;
    }
    const { halo, trail } = pj.mesh?.userData || {};
    if (halo?.rotation) halo.rotation.z -= dt * 11;
    if (trail?.position) trail.position.y = -0.1 - arcSin * 0.08;
    if (u >= 1) { bistro.projectiles.splice(i, 1); bistro.landProjectile(pj); }
  }
}

export function stepBistroVisualGizmos(bistro, dt) {
  const t = bistro.elapsed || 0;
  // 1. 传菜口闸门：平滑升降 + 临近开合时的节奏警示灯频闪
  if (bistro.gateMesh?.position) {
    const gate = bistro.gateState ? bistro.gateState() : { open: !!bistro.gateOpen, left: 4.5 };
    const wantZ = gate.open ? 0.55 : -1.05;
    const wantY = gate.open ? 0.28 : 0;
    const stepK = Math.min(1, dt * 6.5);
    bistro.gateMesh.position.z += (wantZ - bistro.gateMesh.position.z) * stepK;
    bistro.gateMesh.position.y += (wantY - bistro.gateMesh.position.y) * stepK;
    const { gateStripe, gateBeacon } = bistro.gateMesh.userData || {};
    const warnSoon = gate.left <= 1.8;
    const freq = warnSoon ? 15 : gate.open ? 4.5 : 8.5;
    const pulse = 1 + Math.abs(Math.sin(t * freq)) * (warnSoon ? 0.42 : !gate.open ? 0.24 : 0.1);
    if (gateBeacon?.scale) gateBeacon.scale.setScalar(pulse);
    if (gateStripe?.scale) gateStripe.scale.y = 0.85 + (pulse - 1) * 1.1;
  }
  // 2. 炉灶双锅火苗跳动与汤锅微沸律动
  if (bistro.potMeshes && bistro.pots) {
    const cookStaffed = bistro.stationStaffed('cook');
    for (let i = 0; i < bistro.potMeshes.length; i++) {
      const pm = bistro.potMeshes[i], pot = bistro.pots[i];
      if (!pm || !pot) continue;
      const heating = !!(pot.ings?.length > 0 && pot.state !== 'burnt');
      if (pm.fire) {
        pm.fire.visible = heating;
        if (heating) {
          const freq = pot.state === 'fire' ? 18 : pot.state === 'over' ? 13.5 : (cookStaffed ? 10.5 : 7.5);
          const breath = 0.94 + Math.sin(t * freq + i * 1.7) * (pot.state === 'fire' ? 0.18 : 0.1);
          const flickerY = 0.85 + Math.abs(Math.sin(t * freq * 1.35 + i)) * (pot.state === 'fire' ? 1.45 : pot.state === 'over' ? 0.95 : 0.52);
          pm.fire.scale?.set?.(breath, flickerY, breath);
          if (pm.fire.rotation) pm.fire.rotation.y = t * (pot.state === 'fire' ? 4.8 : 2.2) * (i === 0 ? 1 : -1);
          const { innerRing, tongues } = pm.fire.userData || {};
          if (innerRing?.scale) innerRing.scale.setScalar(0.92 + Math.abs(Math.cos(t * freq)) * 0.22);
          if (tongues?.scale) tongues.scale.y = 0.8 + Math.abs(Math.sin(t * freq * 1.6 + i)) * 0.65;
        }
      }
      syncBistroPotFill(bistro, pm, pot);
      if (pm.pot?.position) {
        const boilAmp = pot.state === 'fire' ? 0.032 : pot.state === 'over' ? 0.018 : heating ? 0.009 : 0;
        pm.pot.position.y = 1.16 + (boilAmp ? Math.abs(Math.sin(t * (pot.state === 'fire' ? 16 : 9) + i)) * boilAmp : 0);
      }
    }
  }
  if (bistro.autoChopArm?.visible) {
    const { armBeam, armGear } = bistro.autoChopArm.userData || {};
    const activeChop = bistro.boards.some((b) => b.ing && !b.done);
    if (armGear) armGear.rotation.z = t * (activeChop ? 6.5 : 2.2);
    if (armBeam) armBeam.position.y = 0.52 + (activeChop ? Math.abs(Math.sin(t * 11)) * 0.14 : Math.sin(t * 3) * 0.03);
  }
  if (bistro.turboSinkRig?.visible) {
    const { sprayRotor } = bistro.turboSinkRig.userData || {};
    if (sprayRotor) sprayRotor.rotation.y = t * (bistro.dirtyPlates > 0 ? 7.5 : 2.4);
  }
  if (bistro.zoneRings) {
    for (let i = 0; i < ZONE_RING_KEYS.length; i++) {
      const k = ZONE_RING_KEYS[i], zr = bistro.zoneRings[k];
      if (!zr) continue;
      const staffed = bistro.stationStaffed(k);
      const s = staffed ? 1.08 + Math.sin(t * 8) * 0.05 : 1;
      zr.ring.scale?.set?.(s, s, 1);
    }
  }
  if (bistro.bellowsPedal?.scale) {
    const cookStaffed = bistro.stationStaffed('cook');
    bistro.bellowsPedal.scale.y = cookStaffed ? 0.65 + Math.abs(Math.sin(t * 9)) * 0.55 : 1;
  }
  if (bistro.dumbwaiterTray?.position) {
    const targetY = bistro.platedDishes.length > 0 ? 0.62 + Math.sin(t * 4.5) * 0.08 : 0.12;
    bistro.dumbwaiterTray.position.y += (targetY - bistro.dumbwaiterTray.position.y) * Math.min(1, dt * 6);
  }
  // 3. 抛投预览高光弧线与落锅靶心光环
  if (bistro.throwArcGroup) {
    const readyBoard = bistro.boards.find((b) => b.ing && b.done);
    let targetPot = readyBoard ? bistro.pots.find((p) => p.ings.length === 1 && p.state !== 'burnt' && bistro.canCombineInPot(p.ings[0], readyBoard.ing)) : null;
    if (readyBoard && !targetPot) targetPot = bistro.pots.find((p) => p.ings.length < 2 && p.state !== 'burnt');
    const showArc = !!(readyBoard && targetPot);
    bistro.throwArcGroup.visible = showArc;
    if (showArc) {
      const from = bistro.boardWorldPos(readyBoard), to = bistro.potWorldPos(targetPot);
      const n = bistro.throwArcDots.length;
      for (let k = 0; k < n; k++) {
        const u = ((k / n) + (t * 0.92)) % 1;
        const pt = sampleThrowArc(from, to, u, bistro.portals, 1.42);
        const dot = bistro.throwArcDots[k];
        dot.position?.set?.(pt[0], pt[1], pt[2]);
        dot.scale?.setScalar?.(0.72 + Math.sin(u * Math.PI) * 0.68);
      }
      if (bistro.throwLandingRing) {
        bistro.throwLandingRing.position?.set?.(to[0], to[1] + 0.08, to[2]);
        bistro.throwLandingRing.scale?.setScalar?.(0.95 + Math.sin(t * 7.5) * 0.12);
        if (bistro.throwLandingRing.rotation) bistro.throwLandingRing.rotation.z = t * 2.4;
      }
    }
  }
}
