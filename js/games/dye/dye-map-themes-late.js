// 奇想染坊 · 五图 3D 标志性赛场建筑、动态机关建模与规则态同步模块
// 负责状态光环、五张地图独有建筑/机关（纽扣弹跳台、拉链峡谷、旋转百褶舞台、毛线滑索阁楼、蒸汽传送带、海绵魔术贴迷宫）的构建与每帧同步。
import { THREE, cbox, cyl, sph, torus, group, mat, mergeStatic } from '../../core/kit.js';
import {
  FIELD, DYE_MAPS, ZIP, BUTTON, CANYON_BUTTONS,
  CRANK, HANGER, YARN, IRON, PAD, GATE,
  yarnSpot, ownerAt, canyonCrossingAt, zipToothAt, wrinkleHeight, colorOf,
} from '../../shared/dye.js';
import { seamHalfWidthAtGridX } from './dye-surface.js';

const W = FIELD.cols * FIELD.cell;   // 32
const D = FIELD.rows * FIELD.cell;   // 22
const worldX = (gx) => (gx - FIELD.cols / 2) * FIELD.cell;
const worldZ = (gz) => (gz - FIELD.rows / 2) * FIELD.cell;
const gridX = (x) => x / FIELD.cell + FIELD.cols / 2;
const gridZ = (z) => z / FIELD.cell + FIELD.rows / 2;

const _scratchPadColor = new THREE.Color();

// 机关脚下的状态光环：可用时亮并呼吸，冷却时变灰并走进度，被人骑着时变成那个人的颜色。
export function makeStateRing(inner, outer) {
  const geo = new THREE.RingGeometry(inner, outer, 64);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color('#ffd866') }, progress: { value: 1 }, opacity: { value: 0.85 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 color; uniform float progress; uniform float opacity; varying vec2 vP;
      void main() {
        float a = atan(vP.x, vP.y) / 6.2831853 + 0.5;
        float on = step(a, progress);
        gl_FragColor = vec4(mix(vec3(0.62, 0.63, 0.68), color, on), opacity * (0.4 + 0.6 * on));
        #include <colorspace_fragment>
      }`,
  });
  geo.userData.owned = true;
  material.userData.owned = true;
  const ring = new THREE.Mesh(geo, material);
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 3;
  return ring;
}

export const setRing = (ring, color, progress, opacity = 0.85) => {
  ring.material.uniforms.color.value.set(color);
  ring.material.uniforms.progress.value = progress;
  ring.material.uniforms.opacity.value = opacity;
};

// 拉链头：一个大金属滑块，垂下水滴拉片，俯视也能认。拉片跟着速度摆。
function makeZipSlider(craft) {
  const tab = new THREE.Mesh(craft.pullTabGeo, craft.brassMat);
  tab.scale.setScalar(2.1);
  tab.rotation.x = Math.PI / 2;
  const pivot = group(0, 0.86, 0.62, tab);
  const root = group(0, 0, 0,
    cbox(3.1, 0.3, 3.5, craft.brassMat, 0, 0.17, 0, { r: 0.13 }),
    cbox(3.1, 0.34, 0.5, craft.darkBrassMat, 0, 0.36, -1.5, { r: 0.1 }),
    cbox(3.1, 0.34, 0.5, craft.darkBrassMat, 0, 0.36, 1.5, { r: 0.1 }),
    cbox(1.9, 0.42, 2.0, craft.brassMat, 0, 0.5, -0.1, { r: 0.16 }),
    cbox(0.5, 0.26, 0.9, craft.darkBrassMat, 0, 0.8, 0.2, { r: 0.08 }),
    pivot,
  );
  mergeStatic(root, [pivot]);
  return { root, pivot };
}

const ZIP_COLS = 61;
const ZIP_FLOOR_REF_DEPTH = 4.48;

function makeZipInstanced(proto, count) {
  const im = new THREE.InstancedMesh(proto.geometry, proto.material, count);
  im.castShadow = proto.castShadow;
  im.receiveShadow = proto.receiveShadow;
  im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return im;
}

function writeZipSlot(te, slot, x, y, z, sy = 1, sz = 1) {
  const o = slot * 16;
  te[o + 5] = sy;
  te[o + 10] = sz;
  te[o + 12] = x;
  te[o + 13] = y;
  te[o + 14] = z;
}

// 拉链大峡谷：61 列底槽与南北齿带按材质合为 9 个 InstancedMesh（原 671 个小网格占 642 次绘制），
// 既保留每列独立的褶皱升降、开合位移与回弹缩放，又原生兼容阴影贴图与 DyeOwnershipProjection 实例染色投影。
function buildZipperCanyon(field, scene, craft) {
  field.zipper = group(0, 0, 0);
  field.zipRide = group(0, 0, 0);
  field.zipPatchMats = new Map();
  field.zipHeadMat = mat('#fff1c9', { rough: 0.7 });
  field.seamNodes = [];
  const stepX = W / 61.5;

  const floorMesh = makeZipInstanced(cbox(stepX + 0.06, 0.08, ZIP_FLOOR_REF_DEPTH, craft.canyonAbyssMat, 0, 0, 0, { r: 0.02, cast: false }), ZIP_COLS);
  const tapeMesh = makeZipInstanced(cbox(stepX + 0.04, 0.16, 0.48, craft.zipperTapeMat, 0, 0, 0, { r: 0.04 }), ZIP_COLS * 2);
  const trimMesh = makeZipInstanced(cbox(stepX + 0.04, 0.24, 0.34, craft.creamClothMat, 0, 0, 0, { r: 0.06 }), ZIP_COLS * 2);
  const toothNorthMesh = makeZipInstanced(cbox(0.44, 0.24, 0.58, craft.brassMat, 0, 0, 0, { r: 0.05 }), ZIP_COLS);
  const toothSouthMesh = makeZipInstanced(cbox(0.44, 0.24, 0.58, craft.darkBrassMat, 0, 0, 0, { r: 0.05 }), ZIP_COLS);
  const tipMesh = makeZipInstanced(sph(0.20, craft.brassMat), ZIP_COLS * 2);
  const stitchGoldMesh = makeZipInstanced(cbox(0.48, 0.09, 0.14, '#ffd24c', 0, 0, 0, { r: 0.03 }), 62);
  const stitchPinkMesh = makeZipInstanced(cbox(0.48, 0.09, 0.14, '#ff7aa8', 0, 0, 0, { r: 0.03 }), 30);
  const stitchBlueMesh = makeZipInstanced(cbox(0.48, 0.09, 0.14, '#6ec4ff', 0, 0, 0, { r: 0.03 }), 30);
  const instanced = [floorMesh, tapeMesh, trimMesh, toothNorthMesh, toothSouthMesh, tipMesh, stitchGoldMesh, stitchPinkMesh, stitchBlueMesh];
  field.zipper.add(...instanced);

  const patchGeo = new THREE.BoxGeometry(stepX + 0.06, 0.07, 1);
  patchGeo.userData.owned = true;
  let goldCount = 0, oddCount = 0;
  for (let i = -30; i <= 30; i++) {
    const tx = i * stepX;
    const gx = gridX(tx);
    const spread = seamHalfWidthAtGridX(gx) * FIELD.cell;
    const isCrossing = canyonCrossingAt(gx, null) === 'head';
    const patchDepth = (spread + 0.34) * 2;
    const patch = new THREE.Mesh(patchGeo, field.zipHeadMat);
    patch.position.set(tx, 0.03, 0);
    patch.scale.z = patchDepth;
    patch.receiveShadow = true;
    field.zipRide.add(patch);
    const odd = i % 2 !== 0;
    const stitchSlot = odd ? oddCount++ : (goldCount += 2) - 2;
    field.seamNodes.push({
      tx, gx, spread, patchDepth,
      floorScaleZ: ((spread + 0.44) * 2) / ZIP_FLOOR_REF_DEPTH,
      odd, stitchSlot, patch,
      head: isCrossing, tooth: zipToothAt(gx),
      k: isCrossing ? 1 : 0, pop: 0, shut: isCrossing, flashAt: 0,
      floorY: 0, northY: 0, southY: 0, zShift: 0, bump: 1,
    });
  }

  field.syncZipperInstances = () => {
    const floorTe = floorMesh.instanceMatrix.array;
    const tapeTe = tapeMesh.instanceMatrix.array;
    const trimTe = trimMesh.instanceMatrix.array;
    const tnTe = toothNorthMesh.instanceMatrix.array;
    const tsTe = toothSouthMesh.instanceMatrix.array;
    const tipTe = tipMesh.instanceMatrix.array;
    const goldTe = stitchGoldMesh.instanceMatrix.array;
    const pinkTe = stitchPinkMesh.instanceMatrix.array;
    const blueTe = stitchBlueMesh.instanceMatrix.array;
    const nodes = field.seamNodes;
    for (let idx = 0; idx < nodes.length; idx++) {
      const n = nodes[idx];
      const tx = n.tx, ny = n.northY, sy = n.southY, bump = n.bump;
      const nz = -n.spread + n.zShift, sz = n.spread - n.zShift;
      const pair = idx * 2;
      writeZipSlot(floorTe, idx, tx, n.floorY, 0, 1, n.floorScaleZ);
      writeZipSlot(tapeTe, pair, tx, ny + 0.04 * bump, nz - 0.28, bump);
      writeZipSlot(tapeTe, pair + 1, tx, sy + 0.04 * bump, sz + 0.28, bump);
      writeZipSlot(trimTe, pair, tx, ny + 0.11 * bump, nz - 0.56, bump);
      writeZipSlot(trimTe, pair + 1, tx, sy + 0.11 * bump, sz + 0.56, bump);
      writeZipSlot(tnTe, idx, tx - 0.16, ny + 0.12 * bump, nz + 0.06, bump);
      writeZipSlot(tsTe, idx, tx + 0.16, sy + 0.12 * bump, sz - 0.06, bump);
      writeZipSlot(tipTe, pair, tx - 0.16, ny + 0.14 * bump, nz + 0.34, bump);
      writeZipSlot(tipTe, pair + 1, tx + 0.16, sy + 0.14 * bump, sz - 0.34, bump);
      if (n.odd) {
        writeZipSlot(pinkTe, n.stitchSlot, tx, ny + 0.25 * bump, nz - 0.56, bump);
        writeZipSlot(blueTe, n.stitchSlot, tx, sy + 0.25 * bump, sz + 0.56, bump);
      } else {
        writeZipSlot(goldTe, n.stitchSlot, tx, ny + 0.25 * bump, nz - 0.56, bump);
        writeZipSlot(goldTe, n.stitchSlot + 1, tx, sy + 0.25 * bump, sz + 0.56, bump);
      }
    }
    for (const im of instanced) im.instanceMatrix.needsUpdate = true;
  };
  field.syncZipperInstances();

  const makeStopper = (sx) => group(sx, 0.08, 0,
    cbox(1.0, 0.34, 2.9, craft.darkBrassMat, 0, 0.14, 0, { r: 0.1 }),
    cbox(0.62, 0.14, 2.3, craft.brassMat, 0, 0.34, 0, { r: 0.05 }),
  );
  field.seamFarWestClamp = makeStopper(-W / 2 + 0.5);
  field.seamFarEastClamp = makeStopper(W / 2 - 0.5);
  field.zipper.add(field.seamFarWestClamp, field.seamFarEastClamp);
  field.zipSliders = [0, 1].map(() => {
    const built = makeZipSlider(craft);
    built.ring = makeStateRing(ZIP.reach - 0.3, ZIP.reach);
    built.ring.position.y = 0.12;
    built.root.add(built.ring);
    built.lastX = null; built.swing = 0;
    field.zipRide.add(built.root);
    return built;
  });
  scene.add(field.zipRide, field.zipper);
}

// 构建五张地图各自独有的 3D 标志性赛场建筑与动态机关（4倍面积 64m×44m 布局）
export function buildMapThemeStructures(field, scene, craft) {
  // ——— 巨型糖果树脂四孔十字绣纽扣（拉链大峡谷专属 4 座纽扣弹跳台 + 2 座中轴装饰纽扣） ———
  const buttonPalette = [
    ['#ff78a8', '#ff4f8b', '#fff5f9'], ['#5ec2ff', '#33a3f5', '#f0faff'], ['#ffd24c', '#f2b01e', '#fffdf2'],
    ['#52dba4', '#2bc286', '#f0fff9'], ['#b58cff', '#8f5ef0', '#f7f2ff'], ['#ff9866', '#f26f38', '#fff6f0'],
  ];
  field.buttons = [];
  const buttonCoords = CANYON_BUTTONS.map(([gx, gz]) => [worldX(gx), worldZ(gz)]);
  field.buttonMarks = [];
  for (let idx = 0; idx < buttonCoords.length; idx++) {
    const [x, z] = buttonCoords[idx];
    const [mainCol, rimCol, threadCol] = buttonPalette[idx];
    const bodyMat = mat(mainCol, { rough: 0.22, metal: 0.05, side: THREE.DoubleSide });
    const rimMat = mat(rimCol, { rough: 0.18, metal: 0.08 });
    const threadMat = new THREE.MeshStandardMaterial({ color: threadCol, map: craft.yarnTex, roughness: 0.68 });
    threadMat.userData.shared = true;

    const disc = new THREE.Mesh(craft.buttonLatheGeo, bodyMat);
    disc.castShadow = true; disc.receiveShadow = true;
    const thread1 = new THREE.Mesh(craft.buttonThreadGeo, threadMat);
    thread1.castShadow = true;
    const thread2 = new THREE.Mesh(craft.buttonThreadGeo, threadMat);
    thread2.rotation.y = Math.PI / 2; thread2.position.y = 0.03; thread2.castShadow = true;

    const b = group(x, 0.1, z,
      cyl(1.16, 1.18, 0.04, craft.creamClothMat, 0, -0.02, 0, { seg: 24 }),
      torus(0.44, 0.065, craft.brassMat, 0, -0.08, 0, { rx: Math.PI / 2 }),
      torus(0.44, 0.065, craft.darkBrassMat, 0, -0.18, 0, { rx: Math.PI / 2 }),
      cyl(0.96, 1.02, 0.14, bodyMat, 0, 0.0, 0, { seg: 28 }),
      torus(0.92, 0.11, rimMat, 0, 0.15, 0, { rx: Math.PI / 2 }),
      disc,
      cyl(0.13, 0.13, 0.18, '#36221c', -0.27, 0.01, -0.27, { seg: 14 }),
      cyl(0.13, 0.13, 0.18, '#36221c', 0.27, 0.01, -0.27, { seg: 14 }),
      cyl(0.13, 0.13, 0.18, '#36221c', -0.27, 0.01, 0.27, { seg: 14 }),
      cyl(0.13, 0.13, 0.18, '#36221c', 0.27, 0.01, 0.27, { seg: 14 }),
      thread1, thread2,
    );
    b.scale.setScalar(1.95);
    mergeStatic(b, [], { bakeColors: true });
    Object.assign(b.userData, { baseY: 0.09, phase: idx * 0.9, squash: 0, vel: 0 });
    scene.add(b);
    field.buttons.push(b);
    const ring = makeStateRing(BUTTON.rearm + 0.05, BUTTON.rearm + 0.35);
    ring.position.set(x, 0.14, z);
    const toShore = CANYON_BUTTONS[idx][1] < 22 ? 1 : -1;
    const chevron = (dz) => group(0, 0, dz,
      cbox(1.05, 0.08, 0.26, '#fff6dc', -0.36, 0, 0, { r: 0.04, ry: toShore * 0.72 }),
      cbox(1.05, 0.08, 0.26, '#fff6dc', 0.36, 0, 0, { r: 0.04, ry: -toShore * 0.72 }),
    );
    const arrow = group(x, 0.16, z + toShore * 3.5, chevron(0), chevron(toShore * 0.8));
    mergeStatic(arrow);
    scene.add(ring, arrow);
    field.buttonMarks.push({ ring, arrow, baseZ: z + toShore * 3.5, toShore, cooldown: 0 });
  }

  // ——— 吸水膨胀海绵软垫（Sponge Cushions：海绵魔术贴迷宫专属，7 块巨型蜂窝吸水软垫） ———
  field.spongeCushions = [];
  const spongeCoords = (DYE_MAPS.sponge.pads || []).map(([gx, gz]) => [worldX(gx), worldZ(gz)]);
  for (let idx = 0; idx < spongeCoords.length; idx++) {
    const [sx, sz] = spongeCoords[idx];
    const spongeMat = new THREE.MeshStandardMaterial({ color: '#fff3d6', bumpMap: craft.clothBumpTex, bumpScale: 0.04, roughness: 0.85 });
    spongeMat.userData.owned = true;
    const trimMat = mat(idx % 2 === 0 ? '#ff9ebb' : '#52dba4', { rough: 0.55 });
    const sp = group(sx, 0.08, sz,
      cbox(2.55, 0.42, 1.95, spongeMat, 0, 0.21, 0, { r: 0.16 }),
      cbox(2.72, 0.10, 2.12, trimMat, 0, 0.05, 0, { r: 0.06 }),
      sph(0.12, '#d9c29c', -0.58, 0.42, -0.34, { cast: false }),
      sph(0.11, '#d9c29c', 0.52, 0.42, 0.30, { cast: false }),
      sph(0.10, '#d9c29c', 0.06, 0.42, -0.18, { cast: false }),
    );
    mergeStatic(sp);
    scene.add(sp);
    field.spongeCushions.push({ root: sp, mat: spongeMat, gx: gridX(sx), gz: gridZ(sz), curScale: 0.96 });
  }

  // ——— 双面魔术贴翻转毛毡挡板（Velcro Flip Walls：海绵魔术贴迷宫专属，6 道翻转门） ———
  field.velcroWalls = [];
  const velcroGates = DYE_MAPS.sponge.gates || [];
  for (let idx = 0; idx < velcroGates.length; idx++) {
    const [gx, gz] = velcroGates[idx];
    const vx = worldX(gx), vz = worldZ(gz);
    const phase = ((12 >> idx) & 1) === 1 ? Math.PI * 0.5 : 0;
    const targetBtn = group(0, 1.38, 0,
      cyl(0.38, 0.38, 0.12, '#ffd24c', 0, 0, 0, { seg: 16, rx: Math.PI / 2 }),
      torus(0.30, 0.05, '#f28b30', 0, 0, 0),
    );
    mergeStatic(targetBtn, [], { bakeColors: true });
    const vw = group(vx, 0.08, vz,
      cyl(0.24, 0.28, 1.38, craft.woodMat, 0, 0.69, 0, { seg: 14 }),
      cbox(4.6, 0.96, 0.18, '#ff8fb8', 0, 0.64, 0.06, { r: 0.06 }),
      cbox(4.6, 0.96, 0.18, '#66c7ff', 0, 0.64, -0.06, { r: 0.06 }),
      cbox(4.72, 0.12, 0.26, craft.creamClothMat, 0, 1.12, 0, { r: 0.03 }),
      cbox(4.72, 0.12, 0.26, craft.creamClothMat, 0, 0.16, 0, { r: 0.03 }),
      targetBtn,
    );
    mergeStatic(vw, [targetBtn], { bakeColors: true });
    vw.rotation.y = phase;
    scene.add(vw);
    field.velcroWalls.push({ root: vw, targetBtn, gx, gz, phase, curRot: phase });
  }

  // ——— 横穿全图的深槽裂口拉链大峡谷（拉链大峡谷专属） ———
  buildZipperCanyon(field, scene, craft);

  // 毛线滑索阁楼专属：西/东两条南北纵贯高空彩线滑索导轨
  field.yarnRails = [
    { gx: 13, col: '#ff78a8', glowCol: '#ff4f8b' },
    { gx: 51, col: '#5ec2ff', glowCol: '#2b9bf0' },
  ].map(({ gx, col, glowCol }) => {
    const rx = worldX(gx);
    const cordMat = mat(col, { rough: 0.25, emissive: glowCol, ei: 0.48 });
    const shuttle = group(0, 2.45, 0,
      cyl(0.22, 0.22, 0.52, craft.woodMat, 0, 0, 0, { seg: 12, rx: Math.PI / 2 }),
      torus(0.18, 0.06, cordMat, 0, 0, 0),
      torus(0.22, 0.04, craft.brassMat, 0, 0, 0),
    );
    mergeStatic(shuttle, [], { bakeColors: true });
    const rail = group(rx, 0.08, 0,
      cyl(0.09, 0.12, 2.5, craft.brassMat, 0, 0, -9.8, { seg: 12 }),
      torus(0.20, 0.05, craft.brassMat, 0, 2.54, -9.8, { ry: Math.PI / 2 }),
      cyl(0.09, 0.12, 2.5, craft.brassMat, 0, 0, 9.8, { seg: 12 }),
      torus(0.20, 0.05, craft.brassMat, 0, 2.54, 9.8, { ry: Math.PI / 2 }),
      cyl(0.045, 0.045, 19.6, cordMat, 0, 2.45, 0, { seg: 10, rx: Math.PI / 2, cast: false }),
      shuttle,
    );
    mergeStatic(rail, [shuttle], { bakeColors: true });
    scene.add(rail);
    return { rail, shuttle, gx };
  });

  // 旋转百褶舞台专属：中央双环旋转百褶大圆台 + 黄金人台冠冕主塔（children[0..15] 固定为百褶波浪叶片）
  field.centerTurntable = group(0, 0.14, 0);
  const pleatCols = ['#ff7eb6', '#b580ff', '#ffd86b', '#7fd8ff'];
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const pMat = mat(pleatCols[i % 4], { rough: 0.35, emissive: pleatCols[i % 4], ei: 0.24 });
    field.centerTurntable.add(
      cbox(1.05, 0.12, 3.1, pMat, Math.cos(ang) * 5.6, 0.04, Math.sin(ang) * 5.6, { r: 0.04, ry: -ang, cast: false }),
    );
  }
  field.turntableCrownOrb = sph(0.20, mat('#ffd84d', { emissive: '#ffae00', ei: 0.45 }), 0, 2.58, 0);
  const turntableTower = group(0, 0, 0,
    torus(7.8, 0.14, craft.brassMat, 0, 0.08, 0, { rx: Math.PI / 2 }),
    torus(4.2, 0.10, craft.brassMat, 0, 0.12, 0, { rx: Math.PI / 2 }),
    cyl(2.2, 2.4, 0.24, mat('#6a3b82', { rough: 0.45 }), 0, 0.10, 0, { seg: 28 }),
    cyl(0.95, 1.45, 0.96, mat('#ff85b8', { rough: 0.38, emissive: '#ff4f9a', ei: 0.18 }), 0, 0.68, 0, { seg: 20 }),
    torus(1.02, 0.08, craft.brassMat, 0, 1.15, 0, { rx: Math.PI / 2 }),
    cyl(0.38, 0.48, 0.78, craft.creamClothMat, 0, 1.52, 0, { seg: 16 }),
    cyl(0.11, 0.11, 0.58, craft.brassMat, 0, 2.05, 0, { seg: 12 }),
    torus(0.36, 0.06, craft.brassMat, 0, 2.38, 0, { rx: Math.PI / 2 }),
  );
  mergeStatic(turntableTower, [], { bakeColors: true });
  field.centerTurntable.add(turntableTower, field.turntableCrownOrb);
  scene.add(field.centerTurntable);

  // 蒸汽传送工坊专属：南北双线缎带传送带流光导向块
  field.ribbonChevrons = [];
  for (const [rz, dir, col] of [[worldZ(13.6), 1, '#ff85b3'], [worldZ(30.4), -1, '#5ec8ff']]) {
    const cMat = mat(col, { rough: 0.3, emissive: col, ei: 0.32 });
    for (let k = 0; k < 12; k++) {
      const chev = group(0, 0.1, rz,
        cbox(1.55, 0.06, 1.65, cMat, 0, 0, 0, { r: 0.03, cast: false }),
        cbox(0.48, 0.08, 0.86, '#fff8f0', dir * 0.22, 0.03, -0.32, { r: 0.02, ry: dir * 0.55, cast: false }),
        cbox(0.48, 0.08, 0.86, '#fff8f0', dir * 0.22, 0.03, 0.32, { r: 0.02, ry: -dir * 0.55, cast: false }),
      );
      mergeStatic(chev, [], { bakeColors: true });
      scene.add(chev);
      field.ribbonChevrons.push({ mesh: chev, rz, dir, phase: k / 12 });
    }
  }

  // 五图周边动态景观容器（丝带风车、彩球浮标、霓虹灯牌、舞台聚光灯，100% 复用 kit.js 缓存材质与几何）
  field.themePinwheels = []; field.themeBuoys = []; field.themeNeonSigns = []; field.themeSpotlights = [];
  const addPinwheel = (parent, theme, x, z, colA, colB, phase, speed = 3.2) => {
    const mA = mat(colA, { rough: 0.3, emissive: colA, ei: 0.26 }), mB = mat(colB, { rough: 0.3, emissive: colB, ei: 0.24 });
    const rotor = group(0, 2.38, 0.16,
      cbox(0.24, 1.16, 0.05, mA, 0, 0, 0, { r: 0.02, ry: 0.28, cast: false }),
      cbox(1.16, 0.24, 0.05, mB, 0, 0, 0, { r: 0.02, rx: 0.28, cast: false }),
      sph(0.16, craft.brassMat, 0, 0, 0.05, { cast: false }),
    );
    mergeStatic(rotor, [], { bakeColors: true });
    const tailL = cbox(0.14, 0.88, 0.03, mA, -0.18, 1.72, -0.05, { r: 0.01, rz: 0.14, cast: false });
    const tailR = cbox(0.14, 0.82, 0.03, mB, 0.18, 1.68, -0.05, { r: 0.01, rz: -0.14, cast: false });
    const root = group(x, 0.08, z, cyl(0.10, 0.14, 2.4, craft.woodMat, 0, 0, 0, { seg: 10 }), torus(0.15, 0.04, craft.brassMat, 0, 1.25, 0, { rx: Math.PI / 2 }), tailL, tailR, rotor);
    mergeStatic(root, [tailL, tailR, rotor], { bakeColors: true });
    parent.add(root);
    field.themePinwheels.push({ root, rotor, tailL, tailR, theme, phase, speed });
  };
  const addBuoy = (parent, theme, x, baseY, z, col, ringCol, phase) => {
    const orbMat = mat(col, { rough: 0.55, emissive: col, ei: 0.28 }), ringMat = mat(ringCol, { rough: 0.32, emissive: ringCol, ei: 0.24 });
    const orb = group(0, 0.38, 0,
      sph(0.48, orbMat, 0, 0, 0, { cast: false }),
      torus(0.46, 0.06, '#fff8ee', 0, 0, 0, { rx: 0.65, cast: false }),
      torus(0.46, 0.06, '#fff8ee', 0, 0, 0, { ry: 0.85, rz: 0.5, cast: false }),
      sph(0.14, craft.brassMat, 0, 0.52, 0, { cast: false }),
    );
    mergeStatic(orb, [], { bakeColors: true });
    const root = group(x, baseY, z, torus(0.54, 0.11, ringMat, 0, 0, 0, { rx: Math.PI / 2, cast: false }), torus(0.38, 0.045, craft.brassMat, 0, -0.06, 0, { rx: Math.PI / 2, cast: false }), orb);
    mergeStatic(root, [orb], { bakeColors: true });
    parent.add(root);
    field.themeBuoys.push({ root, orb, baseY, phase, theme });
  };
  const addNeonSign = (parent, theme, x, baseY, z, ry, col, accentCol, phase) => {
    const nMat = mat(col, { rough: 0.15, emissive: col, ei: 0.78 }), aMat = mat(accentCol, { rough: 0.15, emissive: accentCol, ei: 0.72 });
    const glowNode = group(0, 0, 0.09,
      torus(0.38, 0.055, nMat, 0, 0, 0, { cast: false }),
      cbox(0.74, 0.08, 0.05, aMat, -0.84, 0.12, 0, { r: 0.03, cast: false }),
      cbox(0.74, 0.08, 0.05, aMat, 0.84, 0.12, 0, { r: 0.03, cast: false }),
      sph(0.16, mat('#fff6c2', { rough: 0.1, emissive: '#ffd84d', ei: 0.85 }), 0, 0, 0.02, { cast: false }),
    );
    mergeStatic(glowNode, [], { bakeColors: true });
    const root = group(x, baseY, z, cbox(2.85, 1.12, 0.12, craft.darkBrassMat, 0, 0, 0, { r: 0.06, cast: false }), cbox(3.0, 1.24, 0.07, craft.brassMat, 0, 0, -0.03, { r: 0.06, cast: false }), glowNode);
    mergeStatic(root, [glowNode], { bakeColors: true });
    root.rotation.y = ry; parent.add(root);
    field.themeNeonSigns.push({ root, glowNode, baseY, phase, theme });
  };
  const addSpotlight = (parent, theme, x, y, z, baseYaw, basePitch, col, phase) => {
    const bulbMat = mat(col, { rough: 0.12, emissive: col, ei: 0.85 }), coneMat = mat(col, { rough: 0.2, emissive: col, ei: 0.52, opacity: 0.18 });
    const bulb = sph(0.24, bulbMat, 0, 0, 0.32, { cast: false });
    const beam = cyl(0.28, 1.05, 2.2, coneMat, 0, 0, 1.42, { seg: 12, rx: Math.PI / 2, cast: false });
    const head = group(0, -0.08, 0, cyl(0.26, 0.34, 0.66, craft.darkBrassMat, 0, 0, 0, { seg: 12, rx: Math.PI / 2, cast: false }), bulb, beam);
    const root = group(x, y, z, cyl(0.16, 0.20, 0.26, craft.brassMat, 0, 0.1, 0, { seg: 10, cast: false }), head);
    parent.add(root);
    field.themeSpotlights.push({ head, bulb, beam, baseYaw, basePitch, phase, theme });
  };

  // 1. 拉链大峡谷（canyon）：四角峡谷丝带风车 + 裂谷东西口彩球浮标
  const canyonGroup = group(0, 0, 0);
  for (const [idx, [px, pz, c1, c2]] of [[-15.2, -10.2, '#ff78a8', '#ffd24c'], [15.2, -10.2, '#5ec2ff', '#ff78a8'], [-15.2, 10.2, '#52dba4', '#ffd24c'], [15.2, 10.2, '#b58cff', '#5ec2ff']].entries()) {
    addPinwheel(canyonGroup, 'canyon', px, pz, c1, c2, idx * 1.3, 3.4);
  }
  for (const [idx, [bx, bz, c1, c2]] of [[-15.4, -2.3, '#ff78a8', '#ffd24c'], [-15.4, 2.3, '#5ec2ff', '#ff78a8'], [15.4, -2.3, '#ffd24c', '#52dba4'], [15.4, 2.3, '#b58cff', '#ffd24c']].entries()) {
    addBuoy(canyonGroup, 'canyon', bx, 0.32, bz, c1, c2, idx * 1.5);
  }
  scene.add(canyonGroup);
  field.themeGroups.canyon = canyonGroup;

  // 2. 🎡 旋转百褶舞台（turntable）：舞台桁架聚光灯阵列 + 霓虹灯牌
  const turntableGroup = group(0, 0, 0);
  const stagePurple = mat('#7c429c', { rough: 0.42 });
  const stagePink = mat('#ff75b5', { rough: 0.35, emissive: '#ff4f9a', ei: 0.22 });
  const spotGlow = mat('#fff2a6', { rough: 0.15, emissive: '#ffd84d', ei: 0.65 });
  for (const sz of [-1]) {
    const backdrop = group(0, 0.08, sz * (D / 2 - 2.4),
      cbox(22.0, 0.36, 0.64, stagePurple, 0, 3.15, 0, { r: 0.10 }),
      torus(0.84, 0.16, craft.brassMat, 0, 3.45, 0),
      sph(0.36, spotGlow, 0, 3.45, 0),
    );
    for (let k = -5; k <= 5; k++) backdrop.add(cyl(0.36, 0.46, 3.05, k % 2 === 0 ? stagePurple : stagePink, k * 1.95, 0.05, 0, { seg: 14 }));
    mergeStatic(backdrop, [], { bakeColors: true });
    turntableGroup.add(backdrop);
  }
  for (const [idx, [sx, col]] of [[-8.2, '#ff7eb6'], [-3.4, '#ffd84d'], [3.4, '#6ec8ff'], [8.2, '#b580ff']].entries()) {
    addSpotlight(turntableGroup, 'turntable', sx, 3.28, -(D / 2 - 2.4), 0, 0.46, col, idx * 1.25);
  }
  addNeonSign(turntableGroup, 'turntable', -5.8, 3.85, -(D / 2 - 2.4), 0, '#ff7eb6', '#ffd84d', 0.4);
  addNeonSign(turntableGroup, 'turntable', 5.8, 3.85, -(D / 2 - 2.4), 0, '#6ec8ff', '#ff7eb6', 2.1);
  field.turntablePetals = [];
  const petalRadius = DYE_MAPS.turntable.petalRadius || 11.2;
  for (let k = 0; k < 8; k++) {
    const ang = k * Math.PI * 0.25 + (k % 4 === 2 ? 0.32 : 0);
    const gx = 32 + Math.cos(ang) * petalRadius, gz = 22 + Math.sin(ang) * petalRadius;
    const px = worldX(gx), pz = worldZ(gz), isEven = k % 2 === 0, pCol = isEven ? '#ff75b5' : '#6ec8ff';
    const pMat = mat(pCol, { rough: 0.34, emissive: pCol, ei: 0.22 });
    const body = group(0, 0.58, 0, sph(0.42, craft.brassMat, 0, -0.1, 0));
    for (let leaf = 0; leaf < 5; leaf++) {
      const a = (leaf / 5) * Math.PI * 2;
      body.add(cbox(0.95, 1.05, 0.2, pMat, Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62, { r: 0.08, ry: -a + Math.PI / 2, rx: 0.38 }));
    }
    mergeStatic(body, [], { bakeColors: true });
    const padMat = new THREE.MeshStandardMaterial({ color: isEven ? '#ffc4dd' : '#c2e6ff', roughness: 0.6 });
    padMat.userData.owned = true;
    const holder = group(px, 0.08, pz, cyl(1.5, 1.56, 0.1, padMat, 0, -0.02, 0, { seg: 10, cast: false }), body);
    holder.rotation.y = -ang + Math.PI * 0.5;
    turntableGroup.add(holder);
    field.turntablePetals.push({ holder, body, padMat, gx, gz, k, curY: isEven ? 0.58 : 0.06, curScale: isEven ? 1 : 0.12 });
  }
  const crankArm = group(0, 2.15, 0,
    cbox(2.5, 0.24, 0.34, craft.brassMat, 1.2, 0, 0, { r: 0.08 }),
    cyl(0.26, 0.26, 1.0, stagePink, 2.45, 0.1, 0, { seg: 14 }),
    sph(0.3, stagePink, 2.45, 1.1, 0),
  );
  mergeStatic(crankArm, [], { bakeColors: true });
  const crankBase = group(worldX(CRANK.x), 0.1, worldZ(CRANK.z),
    cyl(1.2, 1.5, 0.62, stagePurple, 0, 0, 0, { seg: 20 }),
    torus(1.25, 0.1, craft.brassMat, 0, 0.62, 0, { rx: Math.PI / 2 }),
    cyl(0.36, 0.5, 1.7, craft.brassMat, 0, 0.5, 0, { seg: 16 }),
    sph(0.44, craft.brassMat, 0, 2.15, 0),
    crankArm,
  );
  mergeStatic(crankBase, [crankArm], { bakeColors: true });
  const crankRing = makeStateRing(CRANK.reach - 0.3, CRANK.reach);
  crankRing.position.set(worldX(CRANK.x), 0.9, worldZ(CRANK.z));
  const flingGeo = new THREE.RingGeometry(0.97, 1, 96); flingGeo.userData.owned = true;
  const flingMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }); flingMat.userData.owned = true;
  const flingRing = new THREE.Mesh(flingGeo, flingMat);
  flingRing.rotation.x = -Math.PI / 2; flingRing.position.set(worldX(CRANK.x), 0.5, worldZ(CRANK.z)); flingRing.visible = false;
  turntableGroup.add(crankBase, crankRing, flingRing);
  field.crankView = { arm: crankArm, ring: crankRing, flingRing, angle: 0 };
  scene.add(turntableGroup);
  field.themeGroups.turntable = turntableGroup;

  // 3. 🧶 毛线滑索阁楼（zipline）：四座塔顶彩球浮标 + 南北阁楼丝带风车
  const ziplineGroup = group(0, 0, 0), towerBases = group(0, 0, 0);
  field.ziplineTowers = [];
  field.ziplineCars = [];
  const towerCoords = [[worldX(13), worldZ(10), '#ff78a8'], [worldX(13), worldZ(34), '#ff78a8'], [worldX(51), worldZ(10), '#5ec2ff'], [worldX(51), worldZ(34), '#5ec2ff']];
  for (const [idx, [tx, tz, yCol]] of towerCoords.entries()) {
    const ym = mat(yCol, { rough: 0.5, emissive: yCol, ei: 0.18 });
    towerBases.add(cbox(2.6, 0.32, 2.6, craft.woodMat, tx, 0.08, tz, { r: 0.08 }));
    const tower = group(tx, 0.08, tz,
      cyl(0.18, 0.22, 3.4, craft.darkWoodMat, -0.95, 0.28, -0.95, { seg: 10 }),
      cyl(0.18, 0.22, 3.4, craft.darkWoodMat, 0.95, 0.28, -0.95, { seg: 10 }),
      cyl(0.18, 0.22, 3.4, craft.darkWoodMat, -0.95, 0.28, 0.95, { seg: 10 }),
      cyl(0.18, 0.22, 3.4, craft.darkWoodMat, 0.95, 0.28, 0.95, { seg: 10 }),
      cbox(2.85, 0.28, 2.85, craft.woodMat, 0, 3.55, 0, { r: 0.08 }),
      cyl(0.92, 0.92, 1.05, ym, 0, 1.85, 0, { seg: 18 }),
      torus(0.98, 0.12, craft.brassMat, 0, 2.38, 0, { rx: Math.PI / 2 }),
      torus(0.48, 0.10, craft.brassMat, 0, 4.02, 0, { ry: Math.PI / 2 }),
    );
    field.ziplineTowers.push(prepareZipTower(tower));
    ziplineGroup.add(tower);
    addBuoy(ziplineGroup, 'zipline', tx, 4.55, tz, yCol, '#ffd24c', idx * 1.4);
  }
  mergeStatic(towerBases, [], { bakeColors: true });
  ziplineGroup.add(towerBases);
  addPinwheel(ziplineGroup, 'zipline', 0, -10.3, '#5ec2ff', '#ffd24c', 0.6, 3.6);
  addPinwheel(ziplineGroup, 'zipline', 0, 10.3, '#ff78a8', '#62dba8', 2.2, 3.6);
  const routeCols = ['#ff78a8', '#5ec2ff', '#ffd24c', '#62dba8'], routes = DYE_MAPS.zipline.routes || [];
  for (let idx = 0; idx < routes.length; idx++) {
    const r = routes[idx], x0 = worldX(r.x0), z0 = worldZ(r.z0), x1 = worldX(r.x1), z1 = worldZ(r.z1);
    const col = routeCols[idx % routeCols.length], phase = idx * 1.2;
    const cordMat = mat(col, { rough: 0.22, emissive: col, ei: 0.52 });
    const curve = new THREE.LineCurve3(new THREE.Vector3(x0, 3.15, z0), new THREE.Vector3(x1, 3.15, z1));
    const ropeMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.06, 8, false), cordMat);
    ropeMesh.geometry.userData.owned = true;
    ziplineGroup.add(ropeMesh);
    const car = group(x0, 2.75, z0,
      torus(0.24, 0.06, craft.brassMat, 0, 0.42, 0, { ry: Math.PI / 2 }),
      cbox(1.5, 0.12, 0.12, craft.woodMat, 0, -0.3, 0, { r: 0.04 }),
      cbox(0.92, 0.1, 0.1, craft.woodMat, -0.38, -0.02, 0, { r: 0.03, rz: 0.62 }),
      cbox(0.92, 0.1, 0.1, craft.woodMat, 0.38, -0.02, 0, { r: 0.03, rz: -0.62 }),
    );
    car.rotation.y = -Math.atan2(z1 - z0, x1 - x0) + Math.PI / 2;
    mergeStatic(car, [], { bakeColors: true });
    ziplineGroup.add(car);
    const rings = [[x0, z0], [x1, z1]].map(([rx, rz]) => {
      const ring = makeStateRing(HANGER.reach - 0.25, HANGER.reach);
      ring.position.set(rx, 0.14, rz); ziplineGroup.add(ring); return ring;
    });
    field.ziplineCars.push({ car, x0, z0, x1, z1, phase, rings });
  }
  const yarnBall = (col, size) => {
    const g = group(0, 0, 0,
      sph(size, mat(col, { rough: 0.9 }), 0, 0, 0),
      torus(size * 0.97, size * 0.1, '#fff6dc', 0, 0, 0, { rx: 0.5 }),
      torus(size * 0.97, size * 0.1, '#fff6dc', 0, 0, 0, { rx: 1.3, ry: 0.6 }),
      torus(size * 0.97, size * 0.1, '#fff6dc', 0, 0, 0, { rx: 2.2, rz: 0.8 }),
    );
    mergeStatic(g, [], { bakeColors: true });
    return g;
  };
  field.yarnSpots = [0, 1, 2, 3].map((i) => {
    const [gx, gz] = yarnSpot(i), ball = yarnBall(['#ff78a8', '#5ec2ff', '#ffd24c', '#62dba8'][i], 0.95);
    ball.position.set(worldX(gx), 1.0, worldZ(gz));
    const ring = makeStateRing(YARN.reach - 0.25, YARN.reach);
    ring.position.set(worldX(gx), 0.14, worldZ(gz));
    ziplineGroup.add(ball, ring);
    return { ball, ring };
  });
  field.yarnRollers = [0, 1, 2, 3].map(() => {
    const ball = yarnBall('#ff9ec4', 1.5); ball.visible = false; ziplineGroup.add(ball); return ball;
  });
  scene.add(ziplineGroup);
  field.themeGroups.zipline = ziplineGroup;

  // 4. 🎀 蒸汽传送工坊（ribbon）：蒸汽锅炉霓虹灯牌 + 传送带端头丝带风车 + 工坊聚光灯
  const ribbonGroup = group(0, 0, 0), ribbonStatic = group(0, 0, 0);
  field.ribbonRollers = [];
  const beltTrackMat = mat('#364952', { rough: 0.55, metal: 0.35 });
  const copperMat = mat('#e07b4f', { rough: 0.28, metal: 0.58, emissive: '#4d1f08', ei: 0.12 });
  for (const [rz, edgeCol] of [[worldZ(13.6), '#ff85b3'], [worldZ(30.4), '#5ec8ff']]) {
    const railMat = mat(edgeCol, { rough: 0.32, emissive: edgeCol, ei: 0.22 });
    ribbonStatic.add(
      cbox(48.4, 0.05, 2.6, beltTrackMat, 0, 0.07, rz, { r: 0.02, cast: false }),
      cbox(48.8, 0.18, 0.24, craft.brassMat, 0, 0.14, rz - 1.42, { r: 0.05 }),
      cbox(48.8, 0.18, 0.24, craft.brassMat, 0, 0.14, rz + 1.42, { r: 0.05 }),
      cbox(48.6, 0.08, 0.12, railMat, 0, 0.24, rz - 1.42, { r: 0.03 }),
      cbox(48.6, 0.08, 0.12, railMat, 0, 0.24, rz + 1.42, { r: 0.03 }),
    );
    for (const ex of [-24.2, 24.2]) {
      const gearMesh = new THREE.Mesh(craft.gearGeo, craft.brassMat);
      gearMesh.scale.setScalar(1.85); gearMesh.position.set(0, 0, 1.55);
      const roller = group(ex, 0.34, rz,
        cyl(0.46, 0.46, 2.88, copperMat, 0, 0, 0, { seg: 18, rx: Math.PI / 2 }),
        torus(0.48, 0.07, railMat, 0, 0, -0.78),
        torus(0.48, 0.07, railMat, 0, 0, 0.78),
        gearMesh,
      );
      mergeStatic(roller, [], { bakeColors: true });
      ribbonGroup.add(roller);
      field.ribbonRollers.push({ roller, dir: rz < 0 ? 1 : -1 });
      ribbonStatic.add(
        cbox(0.64, 0.68, 0.44, craft.darkBrassMat, ex, 0.34, rz - 1.68, { r: 0.08 }),
        cbox(0.64, 0.68, 0.44, craft.darkBrassMat, ex, 0.34, rz + 1.68, { r: 0.08 }),
      );
    }
  }
  for (const [idx, [gx, gz]] of [[20, 22], [44, 22], [32, 7], [32, 37]].entries()) {
    const bx = worldX(gx), bz = worldZ(gz);
    ribbonStatic.add(group(bx, 0.08, bz,
      cyl(1.06, 1.15, 2.35, copperMat, 0, 0, 0, { seg: 20 }),
      sph(1.06, copperMat, 0, 2.35, 0),
      torus(1.12, 0.09, craft.brassMat, 0, 0.85, 0, { rx: Math.PI / 2 }),
      torus(1.12, 0.09, craft.brassMat, 0, 1.75, 0, { rx: Math.PI / 2 }),
      cyl(0.24, 0.30, 1.25, craft.darkBrassMat, 0, 3.15, 0, { seg: 14 }),
      torus(0.32, 0.07, craft.brassMat, 0, 4.25, 0, { rx: Math.PI / 2 }),
    ));
    if (idx < 2) addNeonSign(ribbonGroup, 'ribbon', bx, 4.85, bz, 0, '#ff9259', '#5ec8ff', idx * 1.8);
    else addSpotlight(ribbonGroup, 'ribbon', bx, 4.45, bz, idx === 2 ? 0 : Math.PI, 0.52, '#ffd84d', idx * 1.4);
  }
  mergeStatic(ribbonStatic, [], { bakeColors: true });
  ribbonGroup.add(ribbonStatic);
  addPinwheel(ribbonGroup, 'ribbon', -15.4, -6.8, '#ff85b3', '#ffd24c', 0.5, 4.0);
  addPinwheel(ribbonGroup, 'ribbon', 15.4, 6.8, '#5ec8ff', '#ff9259', 2.0, 4.0);
  scene.add(ribbonGroup);
  field.themeGroups.ribbon = ribbonGroup;

  // 5. 🧽 海绵魔术贴迷宫（sponge）：海绵立柱彩球浮标 + 迷宫拱门霓虹灯牌
  const spongeGroup = group(0, 0, 0), spongeCols = group(0, 0, 0);
  const foamYellow = mat('#ffe066', { rough: 0.82 }), foamMint = mat('#52dba4', { rough: 0.82 }), foamPink = mat('#ff8fb8', { rough: 0.82 });
  for (const [idx, [gx, gz, colMat, bCol]] of [[14, 12, foamMint, '#52dba4'], [50, 12, foamPink, '#ff8fb8'], [14, 32, foamPink, '#ff8fb8'], [50, 32, foamMint, '#52dba4']].entries()) {
    const sx = worldX(gx), sz = worldZ(gz);
    spongeCols.add(group(sx, 0.08, sz,
      cyl(0.98, 1.05, 2.25, colMat, 0, 0, 0, { seg: 20 }),
      torus(1.02, 0.12, foamYellow, 0, 0.65, 0, { rx: Math.PI / 2 }),
      torus(1.02, 0.12, foamYellow, 0, 1.55, 0, { rx: Math.PI / 2 }),
      cyl(0.62, 0.62, 2.55, craft.woodMat, 0, 0, 0, { seg: 16 }),
    ));
    addBuoy(spongeGroup, 'sponge', sx, 3.05, sz, bCol, '#ffe066', idx * 1.3);
  }
  mergeStatic(spongeCols, [], { bakeColors: true });
  spongeGroup.add(spongeCols);
  addNeonSign(spongeGroup, 'sponge', 0, 2.75, -10.2, 0, '#42d69c', '#ff8fb8', 0.9);
  addNeonSign(spongeGroup, 'sponge', 0, 2.75, 10.2, Math.PI, '#ff8fb8', '#ffe066', 2.5);
  field.gateRings = (DYE_MAPS.sponge.gates || []).map(([gx, gz]) => {
    const ring = makeStateRing(GATE.reach - 0.25, GATE.reach);
    ring.position.set(worldX(gx), 0.14, worldZ(gz)); spongeGroup.add(ring); return ring;
  });
  field.padRings = (DYE_MAPS.sponge.pads || []).map(([gx, gz]) => {
    const ring = makeStateRing(PAD.reach + 0.15, PAD.reach + 0.45);
    ring.position.set(worldX(gx), 0.14, worldZ(gz)); spongeGroup.add(ring); return ring;
  });
  scene.add(spongeGroup);
  field.themeGroups.sponge = spongeGroup;
}

// 只让挡住本人的塔架淡出。烘焙后的着色器仍复用，透明度不能写回共用材质。
function prepareZipTower(tower) {
  mergeStatic(tower, [], { bakeColors: true });
  const materials = [];
  tower.traverse((part) => {
    if (!part.isMesh) return;
    const source = part.material;
    const material = source.clone();
    material.onBeforeCompile = source.onBeforeCompile;
    material.customProgramCacheKey = source.customProgramCacheKey;
    delete material.userData.shared;
    part.material = material;
    materials.push(material);
  });
  return { position: tower.position, materials, opacity: 1 };
}

function updateZipTowers(field, player, dt) {
  if (!player) return;
  const x = worldX(player.x), z = worldZ(player.z);
  for (const tower of field.ziplineTowers || []) {
    // 镜头在 +Z 斜上方，塔顶会挡住后侧约三格，人物走到塔前则恢复实色。
    const dz = tower.position.z - z;
    const behind = Math.abs(tower.position.x - x) < 2.55 && dz > -1.6 && dz < 4.7;
    const next = behind ? Math.max(0.12, tower.opacity - dt * 10) : Math.min(1, tower.opacity + dt * 6);
    if (tower.opacity === next) continue;
    tower.opacity = next;
    for (const material of tower.materials) {
      material.opacity = next;
      if (material.transparent === (next < 1)) continue;
      material.transparent = next < 1;
      material.depthWrite = !material.transparent;
      material.needsUpdate = true;
    }
  }
}

// 五张图的专属机关与地形反馈：模型只读规则层状态
export function syncMapThemeMechanisms(field, dt, state, theme) {
  const mech = field.effect?.mech;
  const bounce = !!field.effect?.buttons;
  const players = state?.players || [];
  const localPlayer = players.find((p) => p.i === field.localIndex);

  // 0. 五图周边动态景观（丝带风车、彩球浮标、霓虹灯牌、舞台聚光灯）旋转与呼吸节奏
  if (!field.flat) {
    for (const pw of field.themePinwheels || []) {
      if (pw.theme !== theme) continue;
      pw.rotor.rotation.z += dt * pw.speed * (1 + 0.35 * Math.sin(field.time * 1.9 + pw.phase));
      pw.root.rotation.y = Math.sin(field.time * 1.1 + pw.phase) * 0.16;
      const flutter = Math.sin(field.time * 6.2 + pw.phase) * 0.16;
      pw.tailL.rotation.z = 0.14 + flutter; pw.tailR.rotation.z = -0.14 - flutter * 0.85;
    }
    for (const b of field.themeBuoys || []) {
      if (b.theme !== theme) continue;
      b.root.position.y = b.baseY + Math.sin(field.time * 2.6 + b.phase) * 0.22;
      b.root.rotation.y = field.time * 0.85 + b.phase;
      b.root.rotation.z = Math.cos(field.time * 2.1 + b.phase) * 0.11;
      b.orb.scale.setScalar(1 + Math.sin(field.time * 4.2 + b.phase) * 0.08);
    }
    for (const ns of field.themeNeonSigns || []) {
      if (ns.theme !== theme) continue;
      ns.glowNode.scale.setScalar(0.94 + (0.5 + 0.5 * Math.sin(field.time * 3.8 + ns.phase)) * 0.12);
      ns.root.position.y = ns.baseY + Math.sin(field.time * 2.0 + ns.phase) * 0.06;
      ns.root.rotation.z = Math.sin(field.time * 1.4 + ns.phase) * 0.035;
    }
    for (const sp of field.themeSpotlights || []) {
      if (sp.theme !== theme) continue;
      sp.head.rotation.y = sp.baseYaw + Math.sin(field.time * 1.65 + sp.phase) * 0.42;
      sp.head.rotation.x = sp.basePitch + Math.cos(field.time * 2.3 + sp.phase) * 0.16;
      const pulse = 0.9 + 0.16 * Math.sin(field.time * 4.6 + sp.phase);
      sp.bulb.scale.setScalar(pulse);
      sp.beam.scale.set(pulse, 1 + 0.08 * Math.cos(field.time * 3.2 + sp.phase), pulse);
    }
  }

  // 1. 大纽扣（拉链大峡谷专属）：有人站上去就压下，起飞时回弹；纽扣事件时大家一起跳
  field.buttons?.forEach((b, idx) => {
    b.visible = !field.flat && theme === 'canyon';
    if (!b.visible) return;
    const gx = gridX(b.position.x), gz = gridZ(b.position.z);
    const clothH = wrinkleHeight(gx, gz, field.wrinkleTime, field.effect);
    const k = bounce ? Math.max(0, Math.sin(field.time * 6 + (b.userData.phase || 0))) : 0;
    const u = b.userData, near = players.some((p) => !p.air && Math.hypot(p.x - gx, p.z - gz) <= BUTTON.reach + 0.3);
    u.vel += ((near ? 1 : 0) - u.squash) * 150 * dt - u.vel * 11 * dt;
    u.squash += u.vel * Math.min(dt, 0.05);
    b.scale.y = 1.95 * (1 - 0.5 * Math.max(-0.7, Math.min(1.1, u.squash)));
    b.position.y = clothH + u.baseY + k * 0.85;
    const mark = field.buttonMarks[idx];
    const left = Math.max(0, (localPlayer?.buttonCd || 0) - field.wrinkleTime);
    if (left > 0) setRing(mark.ring, '#ffd866', 1 - left / BUTTON.cooldown, 0.7);
    else setRing(mark.ring, '#ffd866', 1, 0.62 + Math.sin(field.time * 3.2 + idx) * 0.28);
    mark.ring.position.y = clothH + 0.14;
    mark.arrow.position.z = mark.baseZ + mark.toShore * (Math.sin(field.time * 3 + idx) + 1) * 0.28;
    mark.arrow.position.y = clothH + 0.16;
  });

  // 2. 旋转百褶舞台专属：曲柄摇柄、中央旋转百褶大舞台 + r=11.2 外圈 8 片升降裙褶花瓣掩体
  if (field.crankView && theme === 'turntable') {
    const v = field.crankView, crank = mech?.crank || { by: 0, ready: 0, at: 0 };
    v.angle += dt * (crank.by ? 2 + Math.min(1, (field.wrinkleTime - crank.at) / CRANK.full) * 12 : 0);
    v.arm.rotation.y = v.angle;
    field.ringState(v.ring, crank.ready, CRANK.cooldown, crank.by);
    v.flingRing.visible = !!crank.by;
    if (crank.by) {
      const R = CRANK.rMin + (CRANK.rMax - CRANK.rMin) * Math.min(1, (field.wrinkleTime - crank.at) / CRANK.full);
      v.flingRing.scale.setScalar(R);
      v.flingRing.material.color.set(colorOf(crank.by));
    }
    for (const tp of field.turntablePetals) {
      const owner = state?.grid ? ownerAt(state.grid, tp.gx, tp.gz) : 0;
      if (owner !== tp.owner) { tp.owner = owner; tp.padMat.color.set(owner > 0 ? colorOf(owner) : tp.k % 2 ? '#c2e6ff' : '#ffc4dd'); }
    }
  }
  if (field.centerTurntable) {
    field.centerTurntable.visible = !field.flat && theme === 'turntable';
    if (field.centerTurntable.visible) {
      field.centerTurntable.position.y = wrinkleHeight(32, 22, field.wrinkleTime, field.effect) + 0.14;
      field.turntableSpin = (field.turntableSpin || 0) + dt * field.crankSpeed();
      field.centerTurntable.rotation.y = -field.turntableSpin;
      if (field.turntableCrownOrb) field.turntableCrownOrb.scale.setScalar(1 + Math.sin(field.time * 4.5) * 0.12);
      const petalPhase = Math.floor(Math.max(0, field.wrinkleTime) / 6) % 2;
      for (let idx = 0; idx < 16; idx++) {
        const petal = field.centerTurntable.children[idx];
        if (petal) {
          const wave = Math.sin(field.time * 4.2 + idx * 0.785);
          petal.position.y = 0.06 + wave * 0.024; petal.rotation.z = wave * 0.035;
        }
      }
      for (const tp of field.turntablePetals || []) {
        const active = (tp.k % 2) === petalPhase;
        tp.curY += ((active ? 0.58 : 0.05) - tp.curY) * Math.min(1, dt * 8);
        tp.curScale += ((active ? 1.0 : 0.02) - tp.curScale) * Math.min(1, dt * 8);
        tp.body.position.y = tp.curY; tp.body.scale.y = tp.curScale;
        tp.holder.position.y = wrinkleHeight(tp.gx, tp.gz, field.wrinkleTime, field.effect) + 0.08;
      }
    }
  }

  // 3. 毛线滑索阁楼专属：高空滑索衣架与滚动毛线球
  if (field.ziplineCars && theme === 'zipline') {
    updateZipTowers(field, localPlayer, dt);
    field.ziplineCars.forEach((zc, id) => {
      const line = mech?.lines?.[id] || { by: 0, k: 0, ready: 0 };
      zc.car.position.set(zc.x0 + (zc.x1 - zc.x0) * line.k, 2.75 + (line.by ? Math.sin(field.time * 30) * 0.03 : 0), zc.z0 + (zc.z1 - zc.z0) * line.k);
      for (const ring of zc.rings) field.ringState(ring, line.ready, HANGER.cooldown, line.by, id);
    });
    field.yarnSpots.forEach((spot, i) => {
      const readyAt = mech?.towers?.[i] || 0;
      field.ringState(spot.ring, readyAt, YARN.cooldown, 0, i);
      spot.ball.visible = readyAt <= field.wrinkleTime;
    });
    field.yarnRollers.forEach((ball, i) => {
      const q = mech?.balls?.[i];
      ball.visible = !!q;
      if (!q) return;
      const k = Math.max(0, Math.min(1, (field.wrinkleTime - q.at) / q.dur)), size = 1 - k * 0.5;
      const gx = q.x0 + (q.x1 - q.x0) * k, gz = q.z0 + (q.z1 - q.z0) * k;
      ball.scale.setScalar(size);
      ball.position.set(worldX(gx), wrinkleHeight(gx, gz, field.wrinkleTime, field.effect) + 1.5 * size, worldZ(gz));
      ball.rotation.x = k * 24; ball.rotation.z = k * 14;
    });
  }

  // 4. 蒸汽传送工坊专属：巡游蒸汽熨斗、颜料团、流光导向块与滚轴齿轮
  const ribbon = theme === 'ribbon' && !field.flat;
  field.ironViews?.forEach((view, i) => {
    view.root.visible = view.ring.visible = ribbon;
    if (!ribbon) return;
    const iron = mech?.irons?.[i] || { x: 32, z: IRON.rails[i], a: 0, by: 0, ready: 0 };
    view.root.position.set(worldX(iron.x), wrinkleHeight(iron.x, iron.z, field.wrinkleTime, field.effect) + 0.14 + (iron.by ? Math.abs(Math.sin(field.time * 22)) * 0.06 : 0), worldZ(iron.z));
    view.root.rotation.y = -iron.a;
    view.heat.visible = iron.ready > field.wrinkleTime;
    view.ring.position.x = view.root.position.x; view.ring.position.z = view.root.position.z;
    field.ringState(view.ring, iron.ready, IRON.cooldown, iron.by, i);
  });
  if (ribbon) {
    for (const [idx, puff] of (field.steamPuffs || []).entries()) {
      const phase = (field.time * 2.2 + idx * 0.33) % 1;
      puff.position.y = 0.24 + phase * 0.56; puff.scale.setScalar(0.75 + Math.sin(phase * Math.PI) * 0.75);
    }
    for (const [idx, puff] of (field.steamPuffsSouth || []).entries()) {
      const phase = (field.time * 2.35 + idx * 0.45) % 1;
      puff.position.y = 0.26 + phase * 0.52; puff.scale.setScalar(0.75 + Math.sin(phase * Math.PI) * 0.72);
    }
  }
  field.globMeshes?.forEach((mesh, i) => {
    const g = ribbon ? mech?.globs?.[i] : null;
    mesh.visible = !!g;
    if (!g) return;
    mesh.material.color.set(colorOf(g.by));
    mesh.position.set(worldX(g.x), wrinkleHeight(g.x, g.z, field.wrinkleTime, field.effect) + 0.4, worldZ(g.z));
  });
  if (field.ribbonChevrons) {
    const ribbonSpeed = field.effect?.stream ? 0.36 : 0.26;
    for (const rc of field.ribbonChevrons) {
      rc.mesh.visible = ribbon;
      if (!rc.mesh.visible) continue;
      const u = (rc.phase + field.time * ribbonSpeed * rc.dir + 100) % 1;
      const rx = -23.0 + u * 46.0;
      rc.mesh.position.set(rx, wrinkleHeight(gridX(rx), gridZ(rc.rz), field.wrinkleTime, field.effect) + 0.09, rc.rz);
    }
  }
  if (field.ribbonRollers && theme === 'ribbon') {
    for (const rr of field.ribbonRollers) rr.roller.rotation.z = -field.time * 3.2 * rr.dir;
  }

  // 5. 海绵魔术贴迷宫专属：吸水膨胀海绵软垫与魔术贴翻转毛毡挡板
  if (field.spongeCushions) {
    const pads = mech?.pads;
    for (let idx = 0; idx < field.spongeCushions.length; idx++) {
      const sp = field.spongeCushions[idx];
      sp.root.visible = !field.flat && theme === 'sponge';
      if (!sp.root.visible) continue;
      sp.root.position.y = wrinkleHeight(sp.gx, sp.gz, field.wrinkleTime, field.effect) + 0.07;
      const pad = pads?.[idx] || { c: 0, by: 0, ready: 0 }, full = pad.c >= 1;
      sp.curScale += (1.18 + pad.c * 0.5 - sp.curScale) * Math.min(1, dt * 7);
      sp.squash = Math.max(0, (sp.squash || 0) - dt * 2.6);
      const breathe = full ? Math.sin(field.time * 6 + idx) * 0.08 : 0;
      const flat = 1 - sp.squash * 0.75;
      sp.root.scale.set(sp.curScale * (1 + sp.squash * 0.4 + breathe), (0.8 + pad.c * 1.5 + breathe) * flat, sp.curScale * (1 + sp.squash * 0.4 + breathe));
      sp.mat.color.set('#fff3d6');
      if (pad.by) {
        _scratchPadColor.set(colorOf(pad.by));
        sp.mat.color.lerp(_scratchPadColor, 0.25 + pad.c * 0.75);
      }
    }
  }
  if (field.velcroWalls) {
    const vMask = Number.isFinite(field.effect?.velcroMask) ? field.effect.velcroMask : 12;
    for (let idx = 0; idx < field.velcroWalls.length; idx++) {
      const vw = field.velcroWalls[idx];
      vw.root.visible = !field.flat && theme === 'sponge';
      if (!vw.root.visible) continue;
      vw.root.position.y = wrinkleHeight(vw.gx, vw.gz, field.wrinkleTime, field.effect) + 0.06;
      vw.targetBtn.visible = false;
      const ewBlock = ((vMask >> idx) & 1) === 1;
      const targetRot = ewBlock ? Math.PI * 0.5 : 0;
      vw.curRot += (targetRot - vw.curRot) * Math.min(1, dt * 8);
      const tearing = players.find((p) => p.task?.kind === 'tear' && p.task.id === idx);
      const peel = tearing ? Math.min(1, (field.wrinkleTime - tearing.task.at) / GATE.hold) : 0;
      vw.root.rotation.y = vw.curRot + (tearing ? peel * 0.5 * (ewBlock ? -1 : 1) + Math.sin(field.time * 46) * 0.03 : 0);
    }
  }
  if (field.gateRings && theme === 'sponge') {
    const cooled = mech?.gateReady || [];
    field.gateRings.forEach((ring, id) => {
      const by = players.find((p) => p.task?.kind === 'tear' && p.task.id === id)?.i || 0;
      field.ringState(ring, cooled[id] || 0, GATE.cooldown, by, id);
    });
    field.padRings.forEach((ring, id) => {
      const pad = mech?.pads?.[id];
      ring.visible = !!pad && pad.c > 0;
      if (pad?.c > 0) setRing(ring, colorOf(pad.by || 1), Math.min(1, pad.c), pad.c >= 1 ? 0.7 + Math.sin(field.time * 7) * 0.3 : 0.75);
    });
  }
}
