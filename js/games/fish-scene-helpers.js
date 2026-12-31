// 悠然钓场 v4.1 近景 3D 海湾双人游船（一人钓鱼 + 一人执桨移船） + 阳光水下礁石剖面舞台 + 船舷工具架 HUD
import { panelArt } from '../ui/components/panel-art.js';
import { setText, setAttribute, setProperty } from '../ui/components/presentation.js';
import { hudArt, swapArt } from './hud-art.js';
import { THREE, mat, box, cbox, cyl, sph, group, disposeSceneResources } from '../core/kit.js';
import { app } from '../core/app.js';
import { Character, Momo, outfitToLook } from '../models/character.js';
import { createAquariumFish } from '../models/aquarium-fish.js';
import { S } from '../core/state.js';
import { fx } from '../core/fx.js';
import { h } from '../core/util.js';
import { shopPanorama } from './shop-panorama.js';
import {
  MINER_SPOTS, MINER_PREP_TOOLS, MINER_TACKLES, MINER_BOBBERS, FISH_BY_ID, probeAimTarget,
} from '../shared/fish-miner.js';

const OAR_UP_AXIS = new THREE.Vector3(0, 1, 0);
const OARLOCK_LOCAL = new THREE.Vector3(-1.26, 0.64, 0.72);
const BOATMAN_LOOK = Object.freeze({
  skin: '#ffe4d6',
  eye: '#475a6e',
  hair: { hair: 'bob', color: '#6b4a3a', shade: '#54382b', tie: '#ffffff' },
  dress: { top: '#8edbc0', sleeve: '#8edbc0', sleeveLen: 0.62, stripes: '#ffffff', pants: '#f6efe6', pantsLen: 0.24 },
  shoes: { color: '#8a6a55', sole: '#ffffff' },
  acc: { acc: 'straw', color: '#f3d9a0', band: '#ff8fb1' },
  back: { back: 'none' },
});

// 近景剖面世界坐标常量：上方 ~22% 为海面奶油游船，下方 ~78% 为通透阳光海底礁石剖面
export const STAGE_WATER_Y = 1.62;
export const STAGE_PIVOT_Y = 1.48;
export const STAGE_SPAN_X = 5.25;
// 小屏底部要为划桨和出钩保留 44px，最深处的鱼王也应在沙床上方。
export const STAGE_SPAN_Y = 4.3;
export const STAGE_Z = 0.35;

export function minerNormToWorld(normX, normY) {
  return {
    x: normX * STAGE_SPAN_X,
    y: STAGE_PIVOT_Y - normY * STAGE_SPAN_Y,
    z: STAGE_Z,
  };
}

export function worldClientToMinerNorm(camera, clientX, clientY, viewportW, viewportH) {
  const ndcX = (clientX / Math.max(1, viewportW)) * 2 - 1;
  const ndcY = -(clientY / Math.max(1, viewportH)) * 2 + 1;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -STAGE_Z);
  const hit = new THREE.Vector3();
  if (!ray.ray.intersectPlane(plane, hit)) return { x: 0, y: 0.55 };
  return {
    x: hit.x / STAGE_SPAN_X,
    y: (STAGE_PIVOT_Y - hit.y) / STAGE_SPAN_Y,
  };
}

function makeBackdropPlane(w, h, color, y, z, opacity = 1) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }),
  );
  m.position.set(0, y, z);
  return m;
}

function buildCoralCluster(x, y, z, mainColor, accentColor, scale = 1) {
  const g = group(x, y, z);
  g.add(
    cyl(0.12, 0.22, 0.72, mainColor, 0, 0, 0, { seg: 8 }),
    sph(0.18, mainColor, 0, 0.74, 0),
    cyl(0.08, 0.14, 0.48, accentColor, -0.22, 0.16, 0.06, { seg: 8 }),
    sph(0.14, accentColor, -0.28, 0.62, 0.06),
    cyl(0.08, 0.13, 0.44, accentColor, 0.24, 0.14, -0.04, { seg: 8 }),
    sph(0.13, mainColor, 0.28, 0.56, -0.04),
  );
  g.children[2].rotation.z = 0.35;
  g.children[4].rotation.z = -0.38;
  g.scale.setScalar(scale);
  return g;
}

function buildCreamMacaronBoat(game) {
  const boat = group(0, STAGE_WATER_Y + 0.04, 0.15);
  // 奶油粉白双色加宽双人船身 + 暖木甲板 + 中央黄金滑轮架 + 左舷划桨座与高脚黄铜桨架
  boat.add(
    cbox(4.22, 0.42, 1.58, '#fff8fb', 0, 0.16, 0, { r: 0.16 }),
    cbox(4.38, 0.14, 1.66, '#ffa6c4', 0, 0.38, 0, { r: 0.07 }),
    cbox(3.86, 0.08, 1.34, '#e8bc91', 0, 0.43, 0, { r: 0.04 }),
    // 船头中央黄金滑轮龙门架（抓爪发射支点，始终对齐 boat.position.x）
    cyl(0.06, 0.07, 0.62, '#d89b3c', -0.26, 0.42, 0.58, { seg: 8 }),
    cyl(0.06, 0.07, 0.62, '#d89b3c', 0.26, 0.42, 0.58, { seg: 8 }),
    cbox(0.68, 0.1, 0.16, '#ffd463', 0, 0.98, 0.58, { r: 0.04 }),
    cyl(0.18, 0.18, 0.12, '#ffb648', 0, 0.82, 0.62, { seg: 14 }),
    sph(0.09, '#ff7aa8', 0, 0.88, 0.7),
    // 右侧钓鱼手摇绞盘轮 + 船侧救生圈与鱼篓点缀
    cyl(0.14, 0.14, 0.06, '#ffd463', 0.34, 0.74, 0.58, { seg: 12 }),
    cyl(0.21, 0.21, 0.08, '#ff9ebb', 0.92, 0.24, 0.82, { seg: 12 }),
    cyl(0.22, 0.2, 0.34, '#d9a477', 1.62, 0.46, 0.22, { seg: 10 }),
    // 左舷船夫加长滑座划桨横凳、蹬脚木档与黄铜桨柱底座
    cbox(0.84, 0.15, 0.46, '#d49a6a', -1.24, 0.48, 0.06, { r: 0.05 }),
    cbox(0.56, 0.07, 0.12, '#b97f52', -1.24, 0.48, 0.44, { r: 0.03 }),
    cyl(0.042, 0.054, 0.17, '#d89b3c', OARLOCK_LOCAL.x, 0.47, OARLOCK_LOCAL.z, { seg: 8 }),
  );
  boat.children[6].rotation.x = Math.PI / 2;
  boat.children[8].rotation.z = Math.PI / 2;
  boat.children[9].rotation.x = Math.PI / 2;

  // 可随桨杆转向旋转的黄铜 U 型桨叉（支点锁死于 OARLOCK_LOCAL）
  const oarlockSwivel = group(OARLOCK_LOCAL.x, OARLOCK_LOCAL.y, OARLOCK_LOCAL.z);
  oarlockSwivel.add(
    cbox(0.16, 0.045, 0.09, '#ffd463', 0, -0.02, 0, { r: 0.02 }),
    cyl(0.024, 0.024, 0.12, '#ffd463', -0.062, 0, 0, { seg: 8 }),
    cyl(0.024, 0.024, 0.12, '#ffd463', 0.062, 0, 0, { seg: 8 }),
    sph(0.03, '#ffb648', -0.062, 0.12, 0),
    sph(0.03, '#ffb648', 0.062, 0.12, 0),
  );
  boat.add(oarlockSwivel);

  // 3D 暖木奶油马卡龙长船桨：原点 = 双手握持中点，沿 +Y 穿过黄铜桨架直抵宽大双色桨叶
  const oarPivot = group(-1.18, 0.94, 0.36);
  const oarRoll = group(0, 0, 0);
  oarRoll.add(
    cbox(0.24, 0.052, 0.052, '#fff5f8', 0, -0.04, 0, { r: 0.024 }),
    cyl(0.036, 0.036, 0.24, '#ff9ebb', 0, 0, 0, { seg: 10 }),
    cyl(0.034, 0.038, 1.24, '#cfa06e', 0, 0.18, 0, { seg: 10 }),
    cyl(0.048, 0.048, 0.16, '#ffd463', 0, 0.38, 0, { seg: 10 }),
    cbox(0.14, 0.18, 0.042, '#e8bc91', 0, 1.4, 0, { r: 0.02 }),
    cbox(0.28, 0.56, 0.044, '#fff8fb', 0, 1.68, 0, { r: 0.04 }),
    cbox(0.29, 0.16, 0.048, '#7be0b5', 0, 1.75, 0, { r: 0.02 }),
    cbox(0.29, 0.1, 0.05, '#ff8fb1', 0, 1.91, 0, { r: 0.02 }),
  );
  oarPivot.add(oarRoll);
  boat.add(oarPivot);

  // 右舷钓鱼手：暖暖驻守黄金滑轮旁专注操纵抓爪与收线绞盘
  const nikki = new Character(outfitToLook(S.outfit));
  nikki.root.position.set(0.5, 0.46, 0.04);
  nikki.root.rotation.y = -0.22;
  nikki.root.scale.setScalar(0.94);
  nikki.setPose('fish');
  boat.add(nikki.root);

  const momo = new Momo(S.momoCloak);
  momo.root.position.set(1.22, 0.46, 0.14);
  momo.root.rotation.y = -0.28;
  momo.root.scale.setScalar(0.94);
  boat.add(momo.root);

  // 左舷划桨手：常驻登船配合执桨移船（反侧蓄力探桨 → 滑座蹬腿拉桨吃水 → 压柄翘桨空中回位）
  const partnerCh = new Character(BOATMAN_LOOK);
  partnerCh.root.position.set(-1.24, 0.53, 0.06);
  partnerCh.root.rotation.y = -0.16;
  partnerCh.root.scale.setScalar(0.92);
  partnerCh.setPose('row');
  boat.add(partnerCh.root);

  const oarRig = {
    oarPivot,
    oarRoll,
    oarlockSwivel,
    bladeTipLocal: new THREE.Vector3(0, 1.88, 0),
    handLTmp: new THREE.Vector3(),
    handRTmp: new THREE.Vector3(),
    gripTmp: new THREE.Vector3(),
    dirTmp: new THREE.Vector3(),
    bladeWorldTmp: new THREE.Vector3(),
    splashPosTmp: new THREE.Vector3(),
    lastSplashSeq: 0,
  };

  game.nikki = nikki;
  game.momo = momo;
  game.partnerCh = partnerCh;
  return { boat, nikki, momo, partnerCh, oarRig };
}

function buildGoldenClawAssembly(sc) {
  const rope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 1, 8),
    mat('#fff4d2', { emissive: '#ffd463', ei: 0.22 }),
  );
  sc.add(rope);

  const clawRoot = group(0, STAGE_PIVOT_Y, STAGE_Z);
  const hub = group(0, 0, 0);
  hub.add(
    sph(0.13, '#ffd463', 0, 0, 0),
    sph(0.075, '#ff85ad', 0, 0, 0.09),
    cyl(0.05, 0.07, 0.16, '#e5a229', 0, 0.08, 0, { seg: 8 }),
  );
  const leftProng = group(-0.08, -0.04, 0);
  leftProng.add(
    cbox(0.06, 0.24, 0.06, '#ffd463', -0.06, -0.1, 0, { r: 0.02 }),
    cbox(0.14, 0.055, 0.06, '#ffb638', -0.02, -0.22, 0, { r: 0.02 }),
  );
  leftProng.children[0].rotation.z = 0.28;

  const rightProng = group(0.08, -0.04, 0);
  rightProng.add(
    cbox(0.06, 0.24, 0.06, '#ffd463', 0.06, -0.1, 0, { r: 0.02 }),
    cbox(0.14, 0.055, 0.06, '#ffb638', 0.02, -0.22, 0, { r: 0.02 }),
  );
  rightProng.children[0].rotation.z = -0.28;

  clawRoot.add(hub, leftProng, rightProng);
  sc.add(clawRoot);

  // 柔和奶油金瞄准虚线圆点（摆钩态实时指示发射轨迹）
  const aimDots = [];
  for (let i = 0; i < 9; i++) {
    const d = sph(0.056 - i * 0.0025, i % 2 === 0 ? '#fff9e2' : '#ffd463', 0, 0, STAGE_Z - 0.05, {
      opacity: 0.95 - i * 0.05,
    });
    sc.add(d);
    aimDots.push(d);
  }

  return { rope, clawRoot, leftProng, rightProng, aimDots };
}

const BAY_FISH_SCALE = {
  silver: 0.72, spot: 0.76, whisker: 0.78, blue: 0.86, ribbon_f: 0.83,
  koi: 0.89, stripe: 0.9, puffer: 1.02, lantern: 0.96, sakura: 0.98,
  gold: 1, moon: 0.95, legendary: 1.09,
};

function astralGlint() {
  const star = new THREE.Shape();
  star.moveTo(0, 0.105);
  for (const [x, y] of [[0.022, 0.025], [0.078, 0], [0.022, -0.025], [0, -0.105],
    [-0.022, -0.025], [-0.078, 0], [-0.022, 0.025]]) star.lineTo(x, y);
  star.closePath();
  const glint = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: '#fff0ff' }));
  glint.position.set(-0.36, 0.3, 0.22);
  return glint;
}

function swimFish(mesh, item, dt) {
  const data = mesh.userData;
  const ray = item.fishId === 'moon';
  const effort = item.hooked ? 1 : item.move === 'dart' ? 0.42 : 0.12;
  data.beat += dt * ((ray ? 2.9 : 4.8) + item.speed * 4 + effort * 4);
  data.animate(data.beat, effort, item.hooked, false);
  // 镜像游向，鱼背一直朝向镜头。摆尾和点头只作用于模型，抓取坐标留在原点。
  mesh.scale.x = item.dir >= 0 ? 1 : -1;
  mesh.rotation.z = Math.sin(data.beat * 1.2) * (item.hooked ? 0.24 : 0.052);
  if (data.glint) data.glint.scale.setScalar(0.87 + Math.sin(data.beat * 0.76) * 0.32);
  data.body.rotation.y = Math.sin(data.beat) * (ray ? 0.08 : 0.14);
  if (item.specId === 'puffer') data.body.scale.setScalar(item.inflated ? 1.52 : 1.02);
}

function createTargetMesh3D(t) {
  const wrap = group(0, 0, STAGE_Z);
  if (t.isFish && t.fishId) {
    const low = app.quality === 'low' || (app.mobile && app.quality !== 'high');
    const { mesh: fm, animate } = createAquariumFish(t.fishId, low, t.king ? 'legendary' : t.specId);
    const scale = BAY_FISH_SCALE[t.specId] || 1;
    const ray = t.fishId === 'moon';
    fm.scale.setScalar(scale);
    fm.position.x = scale * (ray ? 0.13 : 0.065);
    fm.rotation.x = ray ? 0.67 : 0.09;
    wrap.add(fm);
    wrap.userData.animate = animate;
    wrap.userData.beat = t.phase;
    if (t.astralAura) {
      wrap.userData.glint = astralGlint();
      wrap.add(wrap.userData.glint);
    }
    wrap.userData.body = fm;
    return wrap;
  }

  if (t.specId === 'pearl_chest') {
    wrap.add(
      cbox(0.56, 0.34, 0.38, '#f6a6c1', 0, 0, 0, { r: 0.06 }),
      cbox(0.58, 0.14, 0.4, '#ffd463', 0, 0.2, 0, { r: 0.05 }),
      sph(0.11, '#fffdf9', 0, 0.14, 0.18),
    );
    return wrap;
  }

  if (t.specId === 'star_diamond') {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      mat('#9be8ff', { emissive: '#7cc5f8', ei: 0.45, rough: 0.22, metal: 0.25 }),
    );
    const halo = sph(0.28, '#fff6d6', 0, 0, -0.05, { opacity: 0.34 });
    wrap.add(gem, halo);
    wrap.userData.gem = gem;
    return wrap;
  }

  if (t.specId === 'jellyfish') {
    const dome = sph(0.24, '#f3b8e8', 0, 0.06, 0, { opacity: 0.82 });
    dome.scale.set(1.1, 0.78, 1);
    wrap.add(
      dome,
      cyl(0.02, 0.015, 0.28, '#e39ce0', -0.09, -0.24, 0, { seg: 6 }),
      cyl(0.02, 0.015, 0.32, '#f9d0f0', 0, -0.26, 0, { seg: 6 }),
      cyl(0.02, 0.015, 0.28, '#e39ce0', 0.09, -0.24, 0, { seg: 6 }),
    );
    return wrap;
  }

  if (t.specId === 'old_boot') {
    const b = group(0, 0, 0);
    b.add(
      cyl(0.12, 0.13, 0.34, '#8d6754', -0.04, -0.06, 0, { seg: 8 }),
      cbox(0.32, 0.16, 0.2, '#755342', 0.06, -0.14, 0, { r: 0.05 }),
    );
    b.rotation.z = -0.35;
    wrap.add(b);
    return wrap;
  }

  // 沉重礁石（coral_rock）
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.34, 0),
    mat('#9b8fa6', { rough: 0.88 }),
  );
  rock.scale.set(1.22, 0.88, 0.92);
  wrap.add(rock, sph(0.11, '#ffa6c4', 0.18, 0.2, 0.12));
  return wrap;
}

export function buildFishBayScene(game) {
  const sc = game.scene;
  sc.background = new THREE.Color('#fff5f8');

  // 阳光海湾双光源：温暖奶油天光 + 清透水下补光
  const hemi = new THREE.HemisphereLight('#fffaf4', '#79c8f2', 1.55);
  const sun = new THREE.DirectionalLight('#fff6e5', 1.85);
  sun.position.set(3.5, 9.5, 7.5);
  const aquaFill = new THREE.PointLight('#9ae8ff', 1.1, 18);
  aquaFill.position.set(0, -0.5, 4.5);
  sc.add(hemi, sun, aquaFill);

  // 海面与深水在同一张远景上连续过渡，船、波光、鱼和钩爪仍各自按世界坐标运动。
  const coast = makeBackdropPlane(30, 14, '#ffffff', 0.65, -2.2);
  coast.material.map = shopPanorama('fish', game.shiftTheme?.id, app.quality);
  if (!coast.material.map) coast.material.color.set('#8ce3f8');
  sc.add(coast);

  // 穿透海面的斜向阳光丁达尔光束
  const sunBeams = [];
  for (const [bx, rotZ, w] of [[-2.4, 0.22, 1.1], [0.3, 0.16, 1.4], [2.7, 0.24, 1.0]]) {
    const beam = makeBackdropPlane(w, 6.2, '#e8fbff', -1.1, -1.6, 0.16);
    beam.rotation.z = rotZ;
    beam.position.x = bx;
    sc.add(beam);
    sunBeams.push(beam);
  }

  // 海平面奶油浪花带与波光泡沫（超宽覆盖 21:9 手机横屏全画幅）
  const waveStrip = cbox(25.5, 0.16, 1.8, '#bdf5ff', 0, STAGE_WATER_Y, 0.15, { r: 0.06, opacity: 0.82 });
  const foamLine = cbox(25.5, 0.06, 0.24, '#ffffff', 0, STAGE_WATER_Y + 0.07, 0.92, { r: 0.03, opacity: 0.92 });
  sc.add(waveStrip, foamLine);

  // 海底奶油暖金沙洲与马卡龙珊瑚礁群
  sc.add(
    cbox(25.5, 0.85, 2.8, '#f8dfc2', 0, -4.05, -0.4, { r: 0.22 }),
    cbox(7.2, 0.36, 2.1, '#f3d1ad', -3.4, -3.72, -0.5, { r: 0.18 }),
    cbox(6.8, 0.34, 2.1, '#f3d1ad', 3.6, -3.74, -0.5, { r: 0.18 }),
    buildCoralCluster(-4.35, -3.55, -0.55, '#ff9ebb', '#ffd463', 1.15),
    buildCoralCluster(-2.15, -3.62, -0.75, '#bfa3f7', '#8ce3f8', 0.92),
    buildCoralCluster(2.35, -3.6, -0.72, '#6bd6ad', '#ffd463', 0.95),
    buildCoralCluster(4.45, -3.52, -0.52, '#ffa6c4', '#bfa3f7', 1.18),
  );

  // 水草丛（可被爆竹炸散）與上升气泡粒子
  const kelpMeshes = new Map();
  for (const [id, kx, ky] of [['kelp_l', -0.34, 0.52], ['kelp_r', 0.36, 0.56]]) {
    const wp = minerNormToWorld(kx, ky);
    const kg = group(wp.x, wp.y - 0.3, STAGE_Z - 0.18);
    kg.add(
      cyl(0.04, 0.06, 0.85, '#59c99b', -0.1, 0, 0, { seg: 7 }),
      cyl(0.04, 0.06, 1.02, '#47b588', 0.06, 0, 0.04, { seg: 7 }),
      cyl(0.035, 0.05, 0.74, '#7be0b5', 0.2, 0, -0.04, { seg: 7 }),
    );
    sc.add(kg);
    kelpMeshes.set(id, kg);
  }

  const bubbles = [];
  for (let i = 0; i < 14; i++) {
    const b = sph(0.045 + (i % 3) * 0.018, '#e8fbff', -4.4 + i * 0.68, -3.4 + (i % 5) * 0.9, STAGE_Z - 0.1, {
      opacity: 0.58,
    });
    sc.add(b);
    bubbles.push(b);
  }

  const { boat, nikki, momo, partnerCh, oarRig } = buildCreamMacaronBoat(game);
  sc.add(boat);

  // 船桨入水涟漪圈与浪花水珠（随划水发力相位实时浮现）
  const oarSplash = group(0, STAGE_WATER_Y + 0.05, 0.95);
  const splashRing = cyl(0.36, 0.36, 0.024, '#ffffff', 0, 0, 0, { seg: 18, opacity: 0.76 });
  const splashInner = cyl(0.21, 0.21, 0.028, '#9be8ff', 0, 0.004, 0, { seg: 16, opacity: 0.68 });
  const splashDrops = Array.from({ length: 5 }, (_, i) => sph(0.048 - i * 0.004, '#ffffff', 0, 0.08, 0, { opacity: 0.88 }));
  oarSplash.add(splashRing, splashInner, ...splashDrops);
  oarSplash.visible = false;
  sc.add(oarSplash);

  const claw3D = buildGoldenClawAssembly(sc);
  const targetLayer = group(0, 0, 0);
  sc.add(targetLayer);

  // 短屏为抛钩键上方的深水鱼留出空间，相机与点选反投影共用视角。
  game.onResize = (width, height) => {
    const compact = height <= 460;
    game.camera.position.set(0, compact ? 0.52 : 0.96, compact ? 13 : 12.15);
    game.camera.lookAt(0, compact ? 0.12 : 0.56, 0);
  };
  game.onResize(app.width, app.height);

  return {
    boat,
    nikki,
    momo,
    partnerCh,
    oarRig,
    oarSplash: { root: oarSplash, ring: splashRing, inner: splashInner, drops: splashDrops },
    waveStrip,
    foamLine,
    sunBeams,
    kelpMeshes,
    bubbles,
    claw3D,
    targetLayer,
    targetMeshes: new Map(),
  };
}

export function syncFishBayScene(game, dt) {
  const st = game.bay3D;
  const miner = game.miner;
  if (!st || !miner) return;

  const t = game.elapsed || 0;
  const origin = minerNormToWorld(miner.originX, miner.originY);
  const rowPower = miner.rowEnergy || 0;
  const rowPhase = rowPower > 0.02 ? (miner.rowStroke || 0) : t * 1.9;
  const rowDir = (miner.rowDir || miner.rowLastDir || 1) >= 0 ? 1 : -1;
  const driveSin = Math.sin(rowPhase);

  // 游船横向与金爪发射原点 1:1 同步平移，并随划桨发力产生自然横倾与涌浪起伏
  st.boat.position.x = origin.x;
  st.boat.position.y = STAGE_WATER_Y + 0.04 + Math.sin(t * 2.1) * 0.042 + Math.max(0, driveSin) * 0.026 * rowPower;
  st.boat.rotation.z = Math.sin(t * 1.6) * 0.02 - (miner.boatVx || 0) * 0.085 + driveSin * 0.024 * rowPower * rowDir;
  st.waveStrip.position.y = STAGE_WATER_Y + Math.sin(t * 2.4) * 0.025;
  st.foamLine.scale.x = 1 + Math.sin(t * 2.8) * 0.015;

  if ((game.nikkiCheerT || 0) <= 0) {
    st.nikki.setPose(miner.state === 'haul' ? 'reel' : 'fish');
  }
  st.nikki.update(dt, t);
  st.momo.update(dt, t);

  if (st.partnerCh && st.oarRig) {
    const rig = st.oarRig;
    const lateral = -rowDir * Math.cos(rowPhase) * rowPower;
    st.partnerCh.setPose('row');
    st.partnerCh.rowPhase = rowPhase;
    st.partnerCh.rowPower = rowPower;
    st.partnerCh.rowDir = rowDir;
    st.partnerCh.root.position.x = -1.24 + 0.11 * lateral;
    st.partnerCh.root.rotation.y = -0.16 + 0.28 * lateral;
    st.partnerCh.update(dt, t);

    // 双手握点 → 黄铜桨架支点双点刚体耦合：保证船桨时刻紧贴掌心与桨叉，绝不脱手或悬空
    st.boat.updateMatrixWorld(true);
    st.partnerCh.handL.getWorldPosition(rig.handLTmp);
    st.partnerCh.handR.getWorldPosition(rig.handRTmp);
    rig.gripTmp.copy(rig.handLTmp).add(rig.handRTmp).multiplyScalar(0.5);
    st.boat.worldToLocal(rig.gripTmp);
    rig.dirTmp.copy(OARLOCK_LOCAL).sub(rig.gripTmp).normalize();
    rig.oarPivot.position.copy(rig.gripTmp);
    rig.oarPivot.quaternion.setFromUnitVectors(OAR_UP_AXIS, rig.dirTmp);
    // 水下发力期立桨吃水（约 76°），空中回桨期平顺羽桨（约 8°）
    const feather = driveSin > 0 ? 1.32 * rowPower + 0.25 * (1 - rowPower) : 0.14;
    rig.oarRoll.rotation.y = feather * rowDir;
    rig.oarlockSwivel.rotation.y = Math.atan2(rig.dirTmp.x, rig.dirTmp.z);

    rig.bladeWorldTmp.copy(rig.bladeTipLocal);
    rig.oarRoll.localToWorld(rig.bladeWorldTmp);
    const submerged = rig.bladeWorldTmp.y <= STAGE_WATER_Y + 0.12 && rowPower > 0.12 && driveSin > -0.05;
    st.oarSplash.root.visible = submerged;
    if (submerged) {
      const p = Math.max(0.15, driveSin) * rowPower;
      st.oarSplash.root.position.set(rig.bladeWorldTmp.x, STAGE_WATER_Y + 0.055, rig.bladeWorldTmp.z);
      const ringScale = 0.65 + (1 - Math.cos(Math.min(Math.PI, Math.max(0, rowPhase)))) * 0.55;
      st.oarSplash.ring.scale.set(ringScale, 1, ringScale * 0.72);
      st.oarSplash.inner.scale.set(ringScale * 0.8, 1, ringScale * 0.62);
      for (let i = 0; i < st.oarSplash.drops.length; i++) {
        const d = st.oarSplash.drops[i];
        const ang = (i - 2) * 0.42 - rowDir * 0.55;
        d.position.set(Math.cos(ang) * (0.18 + p * 0.28) * -rowDir, 0.06 + Math.sin(p * Math.PI) * (0.22 + (i % 2) * 0.1), Math.sin(ang) * 0.16);
      }
    }
    if ((miner.rowSplashSeq || 0) !== rig.lastSplashSeq) {
      rig.lastSplashSeq = miner.rowSplashSeq || 0;
      if (rowPower > 0.1) {
        fx.burst(game.scene, rig.splashPosTmp.set(rig.bladeWorldTmp.x, STAGE_WATER_Y + 0.12, rig.bladeWorldTmp.z), {
          n: 6, colors: ['#ffffff', '#bdf5ff', '#ffeef5'], speed: 1.35, up: 1.75, life: 0.42, size: 0.42,
        });
      }
    }
  }

  for (let i = 0; i < st.bubbles.length; i++) {
    const b = st.bubbles[i];
    b.position.y += (0.38 + (i % 3) * 0.12) * dt;
    b.position.x += Math.sin(t * 1.8 + i) * 0.08 * dt;
    if (b.position.y > STAGE_WATER_Y - 0.18) b.position.y = -3.55;
  }

  for (const sw of miner.seaweeds) {
    const km = st.kelpMeshes.get(sw.id);
    if (!km) continue;
    km.visible = !sw.cleared;
    if (km.visible) km.rotation.z = Math.sin(t * 2.2 + km.position.x) * 0.12;
  }

  // 同步黄金船锚爪与绳索 3D 变换
  const { rope, clawRoot, leftProng, rightProng, aimDots } = st.claw3D;
  const clawNormLen = miner.state === 'swing' ? 0.075 : Math.max(0.075, miner.length);
  const rad = ((miner.angle || 0) * Math.PI) / 180;
  const tipWorld = minerNormToWorld(
    miner.originX + Math.sin(rad) * clawNormLen,
    miner.originY + Math.cos(rad) * clawNormLen,
  );

  const dx = tipWorld.x - origin.x;
  const dy = tipWorld.y - origin.y;
  const worldLen = Math.max(0.18, Math.hypot(dx, dy));
  rope.position.set((origin.x + tipWorld.x) * 0.5, (origin.y + tipWorld.y) * 0.5, STAGE_Z);
  rope.scale.set(1, worldLen, 1);
  // 屏幕深度朝下，归一化横纵跨度不同，方向必须从实际绳端反算。
  const worldAngle = Math.atan2(dx, -dy);
  rope.rotation.z = worldAngle;

  clawRoot.position.set(tipWorld.x, tipWorld.y, STAGE_Z + 0.04);
  clawRoot.rotation.z = worldAngle;
  const grip = miner.state === 'haul' ? 0.36 : 0;
  leftProng.rotation.z = grip;
  rightProng.rotation.z = -grip;

  const showAim = miner.state === 'swing' && !game.prepPending;
  for (let i = 0; i < aimDots.length; i++) {
    const dot = aimDots[i];
    dot.visible = showAim;
    if (!showAim) continue;
    const dNorm = 0.15 + i * 0.095;
    const p = minerNormToWorld(miner.originX + Math.sin(rad) * dNorm, miner.originY + Math.cos(rad) * dNorm);
    dot.position.set(p.x, p.y, STAGE_Z - 0.06);
  }

  // 同步水下所有 3D 鱼群、秘宝箱、深海星钻、河豚、水母、靴子与礁石
  const aliveUids = new Set();
  for (const item of miner.targets) {
    if (item.caught || item.fled) continue;
    aliveUids.add(item.uid);
    let mesh = st.targetMeshes.get(item.uid);
    if (!mesh) {
      mesh = createTargetMesh3D(item);
      st.targetLayer.add(mesh);
      st.targetMeshes.set(item.uid, mesh);
    }
    const wp = item.hooked ? tipWorld : minerNormToWorld(item.x, item.y);
    mesh.position.set(wp.x, wp.y - (item.hooked ? 0.22 : 0), STAGE_Z);

    if (item.isFish) {
      swimFish(mesh, item, dt);
    } else if (item.specId === 'star_diamond' && mesh.userData.gem) {
      mesh.userData.gem.rotation.y = t * 2.4;
      mesh.position.y += Math.sin(t * 3.5 + wp.x) * 0.04;
    } else if (item.specId === 'jellyfish') {
      const pulse = 1 + Math.sin(t * 4.2) * 0.1;
      mesh.scale.set(pulse, 2 - pulse, pulse);
    }
  }

  let retired;
  for (const [uid, mesh] of st.targetMeshes) {
    if (aliveUids.has(uid)) continue;
    (retired ||= group()).add(mesh);
    st.targetMeshes.delete(uid);
  }
  if (retired) disposeSceneResources(retired);
}

export function mountFishMinerHUD(game) {
  // 水面点击发射层（置于底层 z-index: 1，绝不拦截两侧工具架与弹窗点击）
  const waterZone = h('div', {
    class: 'fish-water-hit',
    'data-fish-water': '1',
    onpointerdown: (ev) => {
      if (ev.button > 0 || !game.canFishInput() || game.prepPending) return;
      if (!game.observeEl.classList.contains('hide')) return;
      if (!game.keepEl.classList.contains('hide')) game.dismissKeepPrompt();
      game.press();
    },
  });

  // 收放只改变本局视野，保留划桨、抛钩与关键提示，工具冷却照常更新。
  const waveBadge = h('span', { class: 'fish-wave-chip', 'data-fish-wave': '1', 'aria-live': 'polite' }, '🌊1波');
  const rackLabel = h('span', {}, '收起');
  const rackToggle = h('button', {
    type: 'button', class: 'fish-rack-toggle', 'data-fish-toggle': '', 'aria-expanded': 'true',
    'aria-label': '收起钓鱼工具',
    onclick: () => {
      const expand = rackToggle.getAttribute('aria-expanded') === 'false';
      rackLabel.textContent = expand ? '收起' : '展开';
      rackToggle.setAttribute('aria-expanded', String(expand));
      syncRackBadge(game);
    },
  }, waveBadge, rackLabel);
  const challengeChip = h('div', { class: 'fish-rack-chip alt', 'data-fish-meta': '1' }, '');
  const crabBtn = h('button', {
    type: 'button',
    class: 'fish-rack-btn fish-crabpot-btn',
    'data-fish-crabpot': '1',
    onclick: () => game.clickCrabPot(),
  }, h('b', {}, '蟹笼'), hudArt('crab'), h('small', {}, '自动集鱼'));

  game.coopBtn = h('button', {
    type: 'button',
    class: 'fish-rack-btn fish-coop-btn',
    'data-fish-coop': '1',
    onclick: () => game.triggerPartnerFishAssist(),
  }, h('b', {}, '声呐'), hudArt('anchor'), h('small', {}, '协力聚鱼'));

  const leftBtns = [crabBtn, game.coopBtn];
  if (!game.net) {
    game.aiBtn = h('button', {
      type: 'button',
      class: 'fish-rack-btn fish-ai-btn',
      'data-fish-ai': '1',
      onclick: () => game.cyclePartnerMode(),
    }, h('b', {}, '聚鱼'), hudArt('school'), h('small', {}, '副手策略'));
    leftBtns.push(game.aiBtn);
  }
  const leftRow = h('div', { class: 'fish-rack-grid' }, ...leftBtns);
  const leftRack = h(
    'aside',
    { class: 'fish-rack fish-rack-left', 'data-fish-rack': 'left' },
    h('div', { class: 'fish-rack-head' }, '📋 渔获情报架'),
    rackToggle,
    challengeChip,
    leftRow,
  );

  // 右下海底沙床底栏：1x4 单排横向 4 枚 >=44x44px 奶油马卡龙灵魂道具胶囊钮（彻底释放右侧水域）
  const scissorsBtn = h('button', {
    type: 'button',
    class: 'fish-rack-btn fish-tackle-btn',
    'data-fish-tackle': 'scissors',
    onclick: () => game.useTackle('scissors'),
  }, h('b', {}, '清障'), hudArt('cut'), h('small', {}, '秒断靴石'));

  const boostBtn = h('button', {
    type: 'button',
    class: 'fish-rack-btn fish-tackle-btn',
    'data-fish-tackle': 'reel_boost',
    onclick: () => game.useTackle('reel_boost'),
  }, h('b', {}, '加速'), hudArt('reel'), h('small', {}, '提速+48%'));

  const cloverBtn = h('button', {
    type: 'button',
    class: 'fish-rack-btn fish-tackle-btn',
    'data-fish-tackle': 'clover',
    onclick: () => game.useTackle('clover'),
  }, h('b', {}, '升星'), hudArt('clover'), h('small', {}, '秘宝高倍'));

  const magnetBtn = h('button', {
    type: 'button',
    class: 'fish-rack-btn fish-bobber-btn',
    'data-fish-bobber': 'treasure_bobber',
    onclick: () => game.cycleMinerBobber(),
  }, h('b', {}, '磁铁'), hudArt('magnet'), h('small', {}, '顺路吸宝'));

  const rightRack = h(
    'aside',
    { class: 'fish-rack fish-rack-right', 'data-fish-rack': 'right' },
    h('div', { class: 'fish-rack-head' }, '🧰 矿工工具架'),
    h('div', { class: 'fish-rack-grid' }, scissorsBtn, boostBtn, cloverBtn, magnetBtn),
  );

  // 左下双桨移船控制台：一人执桨移船（触屏按住连划 / 单击挥一桨 / 键盘 A·D 或 ←·→ 协同）
  const bindOarBtn = (dir, label, tag) => {
    const stopHold = () => { if (game.rowHoldDir === dir) game.rowHoldDir = 0; };
    return h('button', {
      type: 'button',
      class: 'fish-oar-btn',
      'data-fish-oar': tag,
      onpointerdown: (ev) => {
        if (ev.button > 0) return;
        game.rowHoldDir = dir;
        game.rowBoat(dir, 0.46);
      },
      onpointerup: stopHold,
      onpointercancel: stopHold,
      onpointerleave: stopHold,
      onclick: (ev) => {
        if (ev.detail === 0) game.rowBoat(dir, 0.46);
      },
    }, h('b', {}, label), hudArt('oar'));
  };
  const oarLeftBtn = bindOarBtn(-1, '左划', 'left');
  const oarStateEl = h('span', { class: 'fish-oar-meter', 'data-fish-oar-state': '1' }, '居中 · A/D划船');
  const oarRightBtn = bindOarBtn(1, '右划', 'right');
  const oarDock = h('div', { class: 'fish-oar-dock', 'data-fish-oar-dock': '1' }, oarLeftBtn, oarStateEl, oarRightBtn);

  // 主键随金爪状态切换，捕获重物时也能直接断线。
  const hookBadge = h('div', { class: 'fish-hook-badge', 'data-fish-hook-state': '1' }, '摆角 0° · 金爪就绪');
  const tipEl = h('div', { class: 'fishtip', 'data-fish-tip': '1' }, '等金爪对准鱼影，点水面抛钩');
  const castBtn = h('button', {
    type: 'button',
    class: 'fish-cast-btn',
    'data-fish-cast': '1',
    onclick: () => game.press(),
  }, h('span', { class: 'fish-cast-ic' }, hudArt('claw')), h('b', {}, '抛钩'));

  const castDock = h('div', { class: 'fish-cast-dock' }, h('div', { class: 'fish-cast-status' }, hookBadge, tipEl), castBtn);

  // 捕获弹出贺卡、出钓准备卡、保留鱼卡与石头鱼讯宝箱抉择卡
  const popEl = h('div', { class: 'caught card hide' });

  const spotBtns = MINER_SPOTS.map((sp) => h(
    'button',
    {
      type: 'button',
      class: 'fish-prep-spot',
      'data-fish-spot': sp.id,
      onclick: () => game.selectSpot(sp.id),
    },
    panelArt(sp.id === 'dock' ? 'spot-shallow' : 'spot-deep'),
    h('b', {}, sp.name),
    h('span', {}, sp.desc),
  ));

  const toolBtns = MINER_PREP_TOOLS.map((tl) => h(
    'button',
    {
      type: 'button',
      class: 'fish-prep-tool',
      'data-fish-tool': tl.id,
      onclick: () => game.selectPrepTool(tl.id),
    },
    panelArt(tl.id === 'float' ? 'tool-wide' : 'tool-fast'),
    h('b', {}, tl.name),
    h('span', {}, tl.desc),
  ));

  const prepTodayEl = h('p', { class: 'fish-prep-today', 'data-fish-today': '1' }, '');
  const prepStageEl = h('span', { 'data-fish-stage-task': '' });
  const prepDailyEl = h('span', { 'data-fish-daily-task': '' });
  const prepChallengeEl = h('p', { class: 'fish-prep-challenge', 'data-fish-prep-challenge': '1' },
    prepStageEl, ' ', prepDailyEl);
  const prepStartBtn = h('button', {
    type: 'button',
    class: 'btn fish-prep-start',
    'data-fish-start': '1',
    onclick: () => game.finishPrep(false),
  }, '降下金爪开抓！');

  const prepEl = h(
    'section',
    { class: 'fish-prep card hide', 'data-fish-prep': '1' },
    h('h3', {}, '悠然海湾 · 出钓准备'),
    h('p', { class: 'fish-prep-intro' }, window.matchMedia?.('(pointer: coarse)')?.matches ? '等金爪摆向目标，点水面抛钩。' : '等金爪摆向目标，点水面或按空格抛钩。'),
    h('strong', { class: 'fish-prep-lbl' }, '1. 选钓位'),
    h('div', { class: 'fish-prep-spots' }, ...spotBtns),
    h('strong', { class: 'fish-prep-lbl' }, '2. 选免费改装'),
    h('div', { class: 'fish-prep-tools' }, ...toolBtns),
    prepTodayEl,
    prepChallengeEl,
    prepStartBtn,
  );

  const keepTitleEl = h('strong', { class: 'fish-keep-title' }, '');
  const keepInfoEl = h('p', { class: 'fish-keep-info', 'data-fish-keep-info': '1', role: 'status' }, '');
  const keepHomeBtn = h('button', { type: 'button', class: 'btn', 'data-fish-keep': 'home', onclick: () => game.chooseKeepFish('home') }, '带回家园');
  const keepGiftBtn = h('button', { type: 'button', class: 'btn alt', 'data-fish-keep': 'gift', onclick: () => game.chooseKeepFish('gift') }, '留着送礼');
  const keepSellAllBtn = h('button', { type: 'button', class: 'btn alt', 'data-fish-keep': 'sell-all', onclick: (event) => event.currentTarget.dataset.fishKeep === 'cancel' ? game.cancelKeepReplacement() : game.setAutoSellAll() }, '本局都卖掉');
  const keepEl = h(
    'section',
    { class: 'fish-keep card hide', 'data-fish-keep-card': '1' },
    keepTitleEl,
    keepInfoEl,
    h('div', { class: 'fish-keep-actions' }, keepHomeBtn, keepGiftBtn, keepSellAllBtn),
  );

  const observeTitleEl = h('strong', { class: 'fish-observe-title' }, '💎 石头鱼讯 · 路过海底秘宝箱');
  const observeStatusEl = h('p', { class: 'fish-observe-status', 'data-fish-observe-status': '1' }, '');
  const observeActionsEl = h(
    'div',
    { class: 'fish-observe-actions' },
    h('button', { type: 'button', class: 'btn alt', 'data-fish-decision': 'skip', onclick: () => game.chooseObservationDecision('skip') }, '专心收鱼'),
    h('button', { type: 'button', class: 'btn', 'data-fish-decision': 'try', onclick: () => game.chooseObservationDecision('try') }, '顺带捞宝'),
  );
  const observeEl = h(
    'section',
    { class: 'fish-observe card hide', 'data-fish-observe': '1' },
    observeTitleEl,
    observeStatusEl,
    observeActionsEl,
  );

  game.mountHUD([leftRack, rightRack, oarDock, castDock, popEl, prepEl, keepEl, observeEl]);
  game.hudEl.prepend(waterZone);
  game.hudEl.classList.add('fish', 'fish-miner-hud');

  Object.assign(game, {
    waterZone,
    leftRack,
    rightRack,
    oarDock,
    oarLeftBtn,
    oarRightBtn,
    oarStateEl,
    waveBadge, rackToggle,
    metaEl: challengeChip,
    crabBtn,
    scissorsBtn,
    boostBtn,
    cloverBtn,
    magnetBtn,
    hookBadge,
    tipEl,
    castBtn,
    popEl,
    prepEl,
    spotBtns,
    toolBtns,
    prepTodayEl,
    prepChallengeEl,
    prepStageEl,
    prepDailyEl,
    prepStartBtn,
    keepEl,
    keepTitleEl,
    keepInfoEl,
    keepHomeBtn,
    keepGiftBtn,
    keepSellAllBtn,
    observeEl,
    observeTitleEl,
    observeStatusEl,
    observeActionsEl,
  });

  const isOverlayOrField = (e) => Boolean(
    e?.isComposing
    || e?.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer]'),
  );
  game.on(window, 'keydown', (e) => {
    if (isOverlayOrField(e)) return;
    if (game.prepPending && e.key === 'Enter' && !e.repeat) {
      e.preventDefault();
      game.finishPrep();
      return;
    }
    if (!game.canFishInput() || game.prepPending) return;
    if ((e.code === 'KeyF' || e.code === 'KeyQ') && !e.repeat) {
      e.preventDefault();
      game.triggerPartnerFishAssist();
      return;
    }
    if (e.code === 'KeyR' && !e.repeat) {
      e.preventDefault();
      if (game.miner?.state === 'haul' && game.miner.grabbed?.cuttable && game.tackle.scissors > 0) {
        game.useTackle('scissors');
      } else {
        game.ventTension();
      }
      return;
    }
    if ((e.code === 'KeyA' || e.code === 'ArrowLeft') && !document.activeElement?.closest?.('.fish-observe, .fish-keep, .fish-prep')) {
      e.preventDefault();
      if (game.rowKeys) game.rowKeys.left = true;
      if (!e.repeat) game.rowBoat(-1, 0.36);
      return;
    }
    if ((e.code === 'KeyD' || e.code === 'ArrowRight') && !document.activeElement?.closest?.('.fish-observe, .fish-keep, .fish-prep')) {
      e.preventDefault();
      if (game.rowKeys) game.rowKeys.right = true;
      if (!e.repeat) game.rowBoat(1, 0.36);
      return;
    }
    if ((e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyE') && !e.repeat) {
      if (e.code === 'Space' && e.target === rackToggle) return;
      if (document.activeElement?.closest?.('.fish-observe, .fish-keep, .fish-prep')) return;
      e.preventDefault();
      game.press();
    }
  });
  game.on(window, 'keyup', (e) => {
    if (!game.rowKeys) return;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') game.rowKeys.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') game.rowKeys.right = false;
  });
  game.on(window, 'blur', () => {
    game.rowHoldDir = 0;
    if (game.rowKeys) { game.rowKeys.left = false; game.rowKeys.right = false; }
  });

  syncFishMinerHUD(game);
}

function aimTip(game, target, bobber) {
  if (!target) return '看准虚线出钩';
  if (target.kind === 'junk') return '避开' + target.name;
  if (target.kind === 'jellyfish') return '小心水母回弹';
  if (bobber.sonar) return `${target.name} +${target.value}`;
  return game.matchesTide(target) ? '★ 主题目标' : '预计能钩到';
}

function syncRackBadge(game) {
  const { rackToggle, waveBadge, miner } = game;
  if (!miner || !rackToggle) return;
  const folded = rackToggle.getAttribute('aria-expanded') === 'false';
  const { wave } = miner;
  // 每次收钩都会累计进度，但未解锁时展开工具架也没有领取入口。
  const pot = folded && !game.toolLocked('crabPot') ? miner.crabPot : null;
  const ready = !!pot?.ready;
  const status = ready ? '蟹笼已满，展开后可收取' : pot ? `蟹笼 ${pot.casts}/${pot.needed}` : '';
  setText(waveBadge, ready ? `${wave}波🦀满` : `🌊${wave}波`);
  setProperty(waveBadge, 'title', `潮汐第 ${wave} 波 · ${game.spot.name}${status ? ' · ' + status : ''}`);
  const label = `展开钓鱼工具，第 ${wave} 波${status ? '，' + status : ''}`;
  setAttribute(rackToggle, 'aria-label', folded ? label : '收起钓鱼工具');
  rackToggle.classList.toggle('pot-ready', ready);
}

export function syncFishMinerHUD(game) {
  if (!game.miner || !game.hookBadge) return;
  const m = game.miner;
  const deg = Math.round(m.angle || 0);

  // 1. 左上甲板天空带：微缩海况胶囊 + 鱼讯/轮换挑战 + 蟹笼 / 协力 / 副手
  const spotForecast = game.spot.bonusFish.map((id) => FISH_BY_ID[id]?.name || id).join(' / ');
  syncRackBadge(game);
  const trial = game.stageTrialStatus();
  const bestRec = S.live?.fishBest;
  const bestName = bestRec?.fishId ? (FISH_BY_ID[bestRec.fishId]?.name || bestRec.fishId) : '';
  const bestTxt = bestRec?.lengthCm ? ` · 纪录 ${bestName}${bestRec.lengthCm}cm` : '';
  const goal = trial ? `${trial.title} (${trial.progress}/${trial.target})` : `本局渔获 ${game.caught} 条`;
  setText(game.metaEl, trial ? `🎯${trial.progress}/${trial.target}` : `渔获 ${game.caught}`);
  setProperty(game.metaEl, 'title', `${goal} · 鱼讯:${spotForecast}${bestTxt}`);

  const pot = m.crabPot;
  game.crabBtn.style.setProperty('--fill', pot.ready ? '1' : (pot.casts / Math.max(1, pot.needed)).toFixed(2));
  game.crabBtn.classList.toggle('on', Boolean(pot.ready));
  game.crabBtn.classList.toggle('ready', Boolean(pot.ready));
  setText(game.crabBtn.firstChild, pot.ready ? '收笼' : '蟹笼');
  setText(game.crabBtn.lastChild, pot.ready ? `已满，可得${pot.rewardCoins}分` : `自动集鱼 ${pot.casts}/${pot.needed}`);

  if (game.coopBtn) {
    setProperty(game.coopBtn, 'disabled', game.anchorCd > 0.05);
    game.coopCdMax = game.anchorCd > 0.05 ? Math.max(game.coopCdMax || 0, game.anchorCd) : 0;
    game.coopBtn.style.setProperty('--fill', game.coopCdMax ? (1 - game.anchorCd / game.coopCdMax).toFixed(2) : '1');
    swapArt(game.coopBtn.children[1], m.state === 'haul' ? 'anchor' : 'sonar');
    setText(game.coopBtn.firstChild, m.state === 'haul' ? '助拉' : '声呐');
    setText(game.coopBtn.lastChild, game.anchorCd > 0.05 ? `冷却剩余${Math.ceil(game.anchorCd)}秒` : '按Q协力');
  }
  if (game.aiBtn) {
    const modeTitle = game.partnerMode === 'anchor' ? '合拉' : (game.partnerMode === 'row' ? '巡航' : '聚鱼');
    const modeSub = game.partnerMode === 'anchor' ? '涡轮副手' : (game.partnerMode === 'row' ? '自动划船' : '声呐副手');
    swapArt(game.aiBtn.children[1], game.partnerMode === 'anchor' ? 'anchor' : game.partnerMode === 'row' ? 'oar' : 'school');
    setText(game.aiBtn.firstChild, modeTitle);
    setText(game.aiBtn.lastChild, modeSub);
  }
  if (game.oarLeftBtn && game.oarRightBtn) {
    setProperty(game.oarLeftBtn, 'disabled', Boolean(game.prepPending));
    setProperty(game.oarRightBtn, 'disabled', Boolean(game.prepPending));
    game.oarLeftBtn.classList.toggle('on', (m.rowDir || 0) < 0);
    game.oarRightBtn.classList.toggle('on', (m.rowDir || 0) > 0);
    if (game.oarStateEl) {
      const pct = Math.round(((m.originX || 0) / 0.62) * 100);
      const posTxt = Math.abs(pct) < 6 ? '海湾居中' : (pct < 0 ? `左湾 ${Math.abs(pct)}%` : `右湾 ${pct}%`);
      setText(game.oarStateEl, m.rowDir ? (m.rowDir < 0 ? '🚣 挥桨左移中' : '🚣 挥桨右移中') : `${posTxt} · A/D`);
    }
  }

  // 2. 右下沙床底栏道具：爆竹剪线、大力卷线、四叶草、寻宝磁铁/浮标
  const haulingJunk = m.state === 'haul' && m.grabbed?.kind === 'junk';
  setProperty(game.scissorsBtn, 'disabled', game.tackle.scissors <= 0);
  setAttribute(game.scissorsBtn, 'data-left', game.tackle.scissors);
  game.scissorsBtn.classList.toggle('on', haulingJunk && game.tackle.scissors > 0);
  setText(game.scissorsBtn.firstChild, haulingJunk ? '断线' : '清障');
  setText(game.scissorsBtn.lastChild, `剩余${game.tackle.scissors}次，${haulingJunk ? '剪断重物' : '清除水草和水母'}`);

  game.boostBtn.classList.toggle('on', game.tackle.reelBoost > 1);
  setText(game.boostBtn.firstChild, game.tackle.reelBoost > 1 ? '加速中' : '加速');
  setText(game.boostBtn.lastChild, game.tackle.reelBoost > 1 ? '已+48%' : '提速+48%');

  game.cloverBtn.classList.toggle('on', Boolean(game.tackle.clover));
  setText(game.cloverBtn.firstChild, game.tackle.clover ? '升星中' : '升星');
  setText(game.cloverBtn.lastChild, game.tackle.clover ? '高倍生效' : '秘宝高倍');

  const bob = MINER_BOBBERS[game.tackle.bobber] || MINER_BOBBERS.trap_bobber;
  const shortBob = bob.id === 'treasure_bobber' ? '磁铁' : (bob.id === 'sonar_bobber' ? '探鱼' : '稳爪');
  swapArt(game.magnetBtn.children[1], bob.id === 'treasure_bobber' ? 'magnet' : bob.id === 'sonar_bobber' ? 'sonar' : 'steady');
  game.magnetBtn.classList.toggle('on', game.tackle.bobber === 'treasure_bobber');
  setAttribute(game.magnetBtn, 'data-fish-bobber-active', bob.id);
  setText(game.magnetBtn.firstChild, shortBob);
  setText(game.magnetBtn.lastChild, bob.id === 'treasure_bobber'
    ? '顺吸钻宝'
    : (bob.id === 'sonar_bobber' ? '探测鱼讯' : '切磁铁'));

  // 3. 底部中央抛钩台与摆钩瞄准提示
  const cuts = haulingJunk && game.tackle.scissors > 0;
  setAttribute(game.castBtn, 'data-state', m.state);
  game.castBtn.classList.toggle('cut', cuts);
  swapArt(game.castBtn.firstChild.firstChild, cuts ? 'cut' : 'claw');
  if (m.state === 'swing') {
    const { target } = probeAimTarget(m, game.minerGear());
    const hazard = target?.kind === 'junk' || target?.kind === 'jellyfish';
    const aimTxt = aimTip(game, target, bob);
    setText(game.hookBadge, `${deg >= 0 ? '+' : ''}${deg}° · ${aimTxt}`);
    setProperty(game.castBtn, 'disabled', Boolean(game.prepPending));
    game.castBtn.classList.toggle('ready', !!target && !hazard);
    game.castBtn.classList.toggle('hazard', !!hazard);
    setText(game.castBtn.lastChild, '抛钩');
  } else if (m.state === 'shoot') {
    setText(game.hookBadge, `🚀 金爪高速下潜 ${Math.round(m.length * 100)}%`);
    setProperty(game.castBtn, 'disabled', true);
    game.castBtn.classList.remove('ready');
    setText(game.castBtn.lastChild, '下潜中');
  } else if (m.state === 'haul' && m.grabbed) {
    const wTag = m.grabbed.weight >= 2.2 ? '重物慢拉' : '快速收线';
    setText(game.hookBadge, `${m.grabbed.icon}${m.grabbed.name} · ${wTag}`);
    setProperty(game.castBtn, 'disabled', !(haulingJunk && game.tackle.scissors > 0));
    game.castBtn.classList.toggle('ready', haulingJunk && game.tackle.scissors > 0);
    setText(game.castBtn.lastChild, cuts ? '断线' : '拉回中');
  } else {
    setText(game.hookBadge, m.stunLeft > 0 ? '🪼 水母轻麻痹回弹中…' : '⚓ 空爪轻快回收中…');
    setProperty(game.castBtn, 'disabled', true);
    game.castBtn.classList.remove('ready');
    setText(game.castBtn.lastChild, '回收中');
  }

  // 准备面板文案与置灰解锁状态
  if (game.prepPending && game.prepTodayEl) {
    const ready = Boolean(game.prep?.spot && game.prep?.tool);
    if (game.prepStartBtn) {
      setProperty(game.prepStartBtn, 'disabled', !ready);
      setText(game.prepStartBtn, ready ? '降下金爪开抓！' : '选好钓位与金爪再开始');
    }
    const visitor = m.targets.find(t => t.tideGuest);
    const depth = { shallow: '浅水', mid: '中层', deep: '深水' }[visitor?.layer];
    const label = visitor ? `${visitor.name} · ${depth}${FISH_BY_ID[visitor.fishId]?.fest ? ' · 节日限定' : ''}` : spotForecast;
    setText(game.prepTodayEl, `今天更容易见到：${label}　深水还有星钻和珍珠宝箱`);
    const challenge = game.challenge;
    const stage = game.endless ? `无尽 · 空钩或碰到水母扣 ${game.plan.missCost} 心` : `本关 · ${trial.label}`;
    setText(game.prepStageEl, stage);
    setText(game.prepDailyEl, challenge ? `今日挑战 · ${challenge.name}` : '');
  }
}
