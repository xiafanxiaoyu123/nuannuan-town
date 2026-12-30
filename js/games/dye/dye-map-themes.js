// 奇想染坊 · 五图 3D 主题景观、工作台微缩陈设与动态机关门面模块
// 负责程序化手作材质/几何资产构建、五张地图视觉主题配置、裁缝台陈设、主题切换及拉链峡谷同步；五图专属建筑与机关由 dye-map-themes-late.js 承载并在此重导出。
import { THREE, cbox, box, cyl, sph, torus, group, slab, mat, mergeStatic } from '../../core/kit.js';
import { FIELD, ZIP, IRON, BELT, colorOf } from '../../shared/dye.js';
import {
  makeStateRing,
  setRing,
  buildMapThemeStructures,
  syncMapThemeMechanisms,
} from './dye-map-themes-late.js';

export { makeStateRing, setRing, buildMapThemeStructures, syncMapThemeMechanisms };

const W = FIELD.cols * FIELD.cell;   // 32
const D = FIELD.rows * FIELD.cell;   // 22
const worldX = (gx) => (gx - FIELD.cols / 2) * FIELD.cell;
const worldZ = (gz) => (gz - FIELD.rows / 2) * FIELD.cell;

// 五张染坊地图的 3D 视觉主题配色（天空背景、顶光氛围、工作台底托、木纹台面染色、布边滚边与皮尺镶边）
export const MAP_VISUAL_THEMES = {
  canyon: {
    sky: '#ffeef4',
    hemiSky: 0xffffff,
    hemiGround: 0xffe0eb,
    tableBase: '#e6b891',
    tableTint: '#ffffff',
    trim: '#fff6ee',
    tape: '#ffd644',
  },
  turntable: {
    sky: '#f3e5ff',
    hemiSky: 0xfff5ff,
    hemiGround: 0xe2c2ff,
    tableBase: '#4f3163',
    tableTint: '#a575c4',
    trim: '#ffe8f7',
    tape: '#ff7eb6',
  },
  zipline: {
    sky: '#e3f4ff',
    hemiSky: 0xf5fbff,
    hemiGround: 0xc4e6ff,
    tableBase: '#b87f47',
    tableTint: '#f5d2a4',
    trim: '#eef9ff',
    tape: '#4db8ff',
  },
  ribbon: {
    sky: '#dffaf3',
    hemiSky: 0xf2fffa,
    hemiGround: 0xbee8de,
    tableBase: '#3f575e',
    tableTint: '#8ab0ba',
    trim: '#ebfcf8',
    tape: '#ff9259',
  },
  sponge: {
    sky: '#fff6db',
    hemiSky: 0xfffdf2,
    hemiGround: 0xe6dcff,
    tableBase: '#6f58ad',
    tableTint: '#b9a3f5',
    trim: '#fffdf2',
    tape: '#42d69c',
  },
};

// ——— 生成高精度程序化手作材质与几何 ———
// 一局只生成一份：场地与 4 位选手的手持染具共用（原先每次调用都重画画布、重建几何，一局约 5 份，
// 且没进场景的那几份贴图不会被 disposeSceneResources 回收）。退出时 releaseCraftAssets() 统一释放。
let craftCache = null;
export function getCraftAssets() {
  if (!craftCache) {
    craftCache = buildCraftAssets();
    // 标 shared：中途有人离场时只拆他的角色，不连带释放别人还在用的染具材质
    for (const v of Object.values(craftCache)) if (v?.userData) v.userData.shared = true;
  }
  return craftCache;
}
export function releaseCraftAssets() {
  if (!craftCache) return;
  for (const v of Object.values(craftCache)) v?.dispose?.();
  craftCache = null;
}
function buildCraftAssets() {
  // 1. 温暖胡桃木/樱桃木纹贴图（工作台、木线轴、木柄）
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256; woodCanvas.height = 128;
  const wd = woodCanvas.getContext('2d');
  wd.fillStyle = '#dfb084';
  wd.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y++) {
    const wave = Math.sin(y * 0.25) * 8 + Math.cos(y * 0.08) * 5;
    wd.fillStyle = y % 16 === 0 ? 'rgba(125,78,42,0.22)' : (y % 5 === 0 ? 'rgba(165,108,65,0.16)' : 'rgba(255,235,210,0.08)');
    wd.fillRect(0, y, 256, 1 + (Math.abs(wave) % 2));
  }
  const woodTex = new THREE.CanvasTexture(woodCanvas);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;

  // 2. 常用高质感材质（拉丝黄铜、高亮镀铬、清透玻璃、深色木槽、陶瓷高光）
  const brassMat = mat('#f7ca59', { rough: 0.24, metal: 0.65, emissive: '#4a3200', ei: 0.12 });
  const darkBrassMat = mat('#d19934', { rough: 0.30, metal: 0.62, emissive: '#332000', ei: 0.08 });
  const chromeMat = mat('#eef3f9', { rough: 0.18, metal: 0.78 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.68, metalness: 0.04 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#ba8254', roughness: 0.72, metalness: 0.05 });
  const glassMat = mat('#e8fbff', { rough: 0.08, metal: 0.12, opacity: 0.38 });
  const porcelainMat = mat('#7be0d0', { rough: 0.18, metal: 0.06 });
  const creamClothMat = mat('#fff6ea', { rough: 0.88, metal: 0 });
  const canyonAbyssMat = mat('#333b6b', { rough: 0.95, metal: 0 }); // 与布面裂谷同一色的深靛牛仔
  const zipperTapeMat = mat('#704836', { rough: 0.88, metal: 0 });
  for (const m of [woodMat, darkWoodMat]) m.userData.shared = true;

  // 3. 角色染具与场景共用的手作几何体（六角星手轮、八瓣花朵底座、茶壶喷雾器壶身、天鹅颈弯管喷嘴）
  const starShape = new THREE.Shape();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2, r = i % 2 === 0 ? 0.34 : 0.15;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y); else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starHole = new THREE.Path();
  starHole.absarc(0, 0, 0.07, 0, Math.PI * 2, false);
  starShape.holes.push(starHole);
  const starWheelGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  starWheelGeo.translate(0, 0, -0.035);

  const flowerShape = new THREE.Shape();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2, r = 0.86 + Math.cos(a * 8) * 0.10;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) flowerShape.moveTo(x, y); else flowerShape.lineTo(x, y);
  }
  const flowerPadGeo = new THREE.ExtrudeGeometry(flowerShape, {
    depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 24,
  });
  flowerPadGeo.rotateX(-Math.PI / 2);

  const kettlePts = [
    new THREE.Vector2(0.0, -0.14), new THREE.Vector2(0.14, -0.14), new THREE.Vector2(0.18, -0.04),
    new THREE.Vector2(0.17, 0.08), new THREE.Vector2(0.11, 0.16), new THREE.Vector2(0.12, 0.20), new THREE.Vector2(0.0, 0.20),
  ];
  const kettleLatheGeo = new THREE.LatheGeometry(kettlePts, 24);
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0.12), new THREE.Vector3(0, 0.02, 0.24), new THREE.Vector3(0, 0.11, 0.33),
  ]);
  const spoutTubeGeo = new THREE.TubeGeometry(spoutCurve, 14, 0.032, 10, false);

  // 4. 场景专属贴图（亚麻布面凹凸、绞股粗毛线）与机关几何体（纽扣盘、穿线弧、拉链拉片、齿轮、药剂染瓶、裁缝斜刃）
  const weaveCanvas = document.createElement('canvas');
  weaveCanvas.width = weaveCanvas.height = 128;
  const wctx = weaveCanvas.getContext('2d');
  wctx.fillStyle = '#808080';
  wctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const warp = ((x + y) >> 2) & 1;
      wctx.fillStyle = warp ? '#b8b8b8' : '#545454';
      wctx.fillRect(x, y, 3, 3);
      wctx.fillStyle = '#dcdcdc';
      wctx.fillRect(x + (warp ? 1 : 0), y + (warp ? 0 : 1), 2, 2);
    }
  }
  const clothBumpTex = new THREE.CanvasTexture(weaveCanvas);
  clothBumpTex.wrapS = clothBumpTex.wrapT = THREE.RepeatWrapping;
  clothBumpTex.repeat.set(28, 20);

  const yarnCanvas = document.createElement('canvas');
  yarnCanvas.width = 128; yarnCanvas.height = 64;
  const yd = yarnCanvas.getContext('2d');
  yd.fillStyle = '#ffffff';
  yd.fillRect(0, 0, 128, 64);
  for (let x = -64; x < 192; x += 8) {
    yd.strokeStyle = 'rgba(90,60,50,0.26)';
    yd.lineWidth = 3;
    yd.beginPath(); yd.moveTo(x, 0); yd.lineTo(x + 48, 64); yd.stroke();
    yd.strokeStyle = 'rgba(255,255,255,0.45)';
    yd.lineWidth = 2;
    yd.beginPath(); yd.moveTo(x + 3, 0); yd.lineTo(x + 51, 64); yd.stroke();
  }
  const yarnTex = new THREE.CanvasTexture(yarnCanvas);
  yarnTex.wrapS = yarnTex.wrapT = THREE.RepeatWrapping;
  yarnTex.repeat.set(4, 2);

  const btnPts = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.98, 0.0), new THREE.Vector2(1.06, 0.07), new THREE.Vector2(1.04, 0.19),
    new THREE.Vector2(0.90, 0.25), new THREE.Vector2(0.74, 0.23), new THREE.Vector2(0.66, 0.13), new THREE.Vector2(0.0, 0.13),
  ];
  const buttonLatheGeo = new THREE.LatheGeometry(btnPts, 32);
  buttonLatheGeo.computeVertexNormals();

  const threadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.06, -0.27), new THREE.Vector3(-0.22, 0.24, -0.22), new THREE.Vector3(0.0, 0.31, 0.0),
    new THREE.Vector3(0.22, 0.24, 0.22), new THREE.Vector3(0.27, 0.06, 0.27),
  ]);
  const buttonThreadGeo = new THREE.TubeGeometry(threadCurve, 18, 0.068, 10, false);

  const tabShape = new THREE.Shape();
  tabShape.moveTo(-0.18, 0);
  tabShape.lineTo(0.18, 0);
  tabShape.quadraticCurveTo(0.34, 0.35, 0.30, 0.78);
  tabShape.quadraticCurveTo(0.26, 1.05, 0, 1.08);
  tabShape.quadraticCurveTo(-0.26, 1.05, -0.30, 0.78);
  tabShape.quadraticCurveTo(-0.34, 0.35, -0.18, 0);
  const tabHole = new THREE.Path();
  tabHole.absellipse(0, 0.68, 0.14, 0.20, 0, Math.PI * 2, false, 0);
  tabShape.holes.push(tabHole);
  const pullTabGeo = new THREE.ExtrudeGeometry(tabShape, {
    depth: 0.09, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 18,
  });
  pullTabGeo.translate(0, 0, -0.045);

  const gearShape = new THREE.Shape();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r = i % 2 === 0 ? 0.36 : 0.27;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) gearShape.moveTo(x, y); else gearShape.lineTo(x, y);
  }
  gearShape.closePath();
  const gearGeo = new THREE.ExtrudeGeometry(gearShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  gearGeo.translate(0, 0, -0.04);

  const bottlePts = [
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.18, 0.02), new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.46, 0.42), new THREE.Vector2(0.58, 0.72), new THREE.Vector2(0.52, 1.04),
    new THREE.Vector2(0.24, 1.24), new THREE.Vector2(0.26, 1.34), new THREE.Vector2(0.0, 1.34),
  ];
  const bottleLatheGeo = new THREE.LatheGeometry(bottlePts, 28);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.11);
  bladeShape.lineTo(1.75, -0.02);
  bladeShape.quadraticCurveTo(1.92, 0.0, 1.85, 0.05);
  bladeShape.lineTo(0, 0.12);
  bladeShape.closePath();
  const scissorBladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.045, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2,
  });
  scissorBladeGeo.rotateX(-Math.PI / 2);
  scissorBladeGeo.rotateY(Math.PI / 2);

  return {
    clothBumpTex, woodTex, yarnTex,
    brassMat, darkBrassMat, chromeMat, woodMat, darkWoodMat, glassMat, porcelainMat, creamClothMat, canyonAbyssMat, zipperTapeMat,
    buttonLatheGeo, buttonThreadGeo, pullTabGeo, gearGeo, starWheelGeo, flowerPadGeo, bottleLatheGeo, kettleLatheGeo, spoutTubeGeo, scissorBladeGeo,
  };
}

// 机关头顶的文字牌：按内容缓存画布，文字变了才重绘
export function makeMachineLabel() {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(3.6, 0.9, 1); sprite.renderOrder = 20;
  let key = '';
  const TONES = { idle: ['#fffaf0', '#5a4a3e'], cool: ['#e3e5ea', '#7b808c'], ready: ['#fff3c4', '#7a4d00'], poor: ['#e3e5ea', '#7b808c'] };
  return {
    sprite,
    set(text, tone = 'idle') {
      const k = tone + '|' + text; if (k === key) return; key = k;
      const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, 512, 128);
      const [bg, fg] = TONES[tone] || TONES.idle;
      ctx.fillStyle = bg; ctx.strokeStyle = 'rgba(90,74,62,.35)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(8, 14, 496, 100, 40); ctx.fill(); ctx.stroke();
      ctx.fillStyle = fg; ctx.font = '700 44px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 66, 470);
      tex.needsUpdate = true;
    },
  };
}

// 复古木纹裁缝工作台底座、布边滚边、皮尺镶边、四角巨型线轴立柱及外围微缩陈设
export function buildWorkbenchBase(field, scene, craft) {
  // 台面底座、木纹线、布边、针脚与皮尺都是不动的小零件（原先 400 多件各占一次绘制）：先收进一组，建完按材质合并。
  // 主题换色只改共用材质的颜色，合并后照样生效。
  const deco = new THREE.Group();
  field.tableBaseMat = new THREE.MeshStandardMaterial({ color: '#e6b891', roughness: 0.72, metalness: 0.04 });
  field.tableSlabMat = new THREE.MeshStandardMaterial({ map: craft.woodTex, color: '#ffffff', roughness: 0.68, metalness: 0.04 });
  deco.add(box(W + 18, 1.2, D + 18, field.tableBaseMat, 0, -3.6, 0, { r: 0.3, cast: false }));
  const tableSlab = slab(W + 20, D + 20, 1.6, 0.42, field.tableSlabMat, 0, -2.8, 0, { bevel: 0.06, cast: false });
  scene.add(tableSlab);
  for (let pz = -D / 2 - 7; pz <= D / 2 + 7; pz += 3.2) {
    if (Math.abs(pz) < D / 2 - 0.5) continue;
    deco.add(cbox(W + 19.2, 0.04, 0.09, '#b87f52', 0, -2.37, pz, { r: 0.01, cast: false }));
  }

  // 布边花瓣滚边与粗毛线车缝针脚
  field.clothTrimMat = new THREE.MeshStandardMaterial({ color: '#fff6ee', roughness: 0.78, metalness: 0.02 });
  for (const [w, d, x, z] of [[W + 0.7, 0.44, 0, -D / 2 - 0.22], [W + 0.7, 0.44, 0, D / 2 + 0.22], [0.44, D + 0.7, -W / 2 - 0.22, 0], [0.44, D + 0.7, W / 2 + 0.22, 0]]) {
    deco.add(box(w, 0.18, d, field.clothTrimMat, x, 0.02, z, { r: 0.09, cast: false }));
  }
  for (let sx = -W / 2 + 0.6; sx <= W / 2 - 0.6; sx += 1.1) {
    const stitchColor = Math.round(sx) % 2 === 0 ? '#ff82ab' : '#ffc94d';
    deco.add(cbox(0.58, 0.07, 0.12, stitchColor, sx, 0.21, -D / 2 - 0.22, { r: 0.03, cast: false }));
    deco.add(cbox(0.58, 0.07, 0.12, stitchColor, sx, 0.21, D / 2 + 0.22, { r: 0.03, cast: false }));
  }
  for (let sz = -D / 2 + 0.6; sz <= D / 2 - 0.6; sz += 1.1) {
    const stitchColor = Math.round(sz) % 2 === 0 ? '#6ec4ff' : '#ffc94d';
    deco.add(cbox(0.12, 0.07, 0.58, stitchColor, -W / 2 - 0.22, 0.21, sz, { r: 0.03, cast: false }));
    deco.add(cbox(0.12, 0.07, 0.58, stitchColor, W / 2 + 0.22, 0.21, sz, { r: 0.03, cast: false }));
  }

  // 软尺镶边（随地图主题切换色彩的裁缝皮尺 + 黑白厘米刻度线 + 黄铜包角与金属扣眼）
  field.tapeRuleMat = new THREE.MeshStandardMaterial({ color: '#ffd644', roughness: 0.45, metalness: 0.06 });
  for (const sz of [-1, 1]) {
    const tz = sz * (D / 2 + 0.82);
    const tape = group(0, 0.04, tz,
      cbox(W + 0.8, 0.08, 0.54, field.tapeRuleMat, 0, 0, 0, { r: 0.03, cast: false }),
      cbox(0.42, 0.11, 0.58, craft.brassMat, -W / 2 - 0.4, 0, 0, { r: 0.03, cast: false }),
      cbox(0.42, 0.11, 0.58, craft.brassMat, W / 2 + 0.4, 0, 0, { r: 0.03, cast: false }),
    );
    for (let tx = -W / 2 + 0.4; tx <= W / 2 - 0.4; tx += 0.64) {
      const major = Math.abs(Math.round(tx * 10) % 16) < 3;
      tape.add(cbox(0.07, 0.09, major ? 0.30 : 0.16, '#3b2b24', tx, 0.01, -sz * 0.10, { r: 0.01, cast: false }));
    }
    deco.add(tape);
  }
  // 四角胡桃木巨型线轴立柱（带绞股彩线、顶部黄铜顶针帽与微缩丝带风车；木座与黄铜帽并入 deco 一次绘制）
  const cornerColors = ['#ff75a8', '#66c2ff', '#ffd147', '#b28aff'];
  field.cornerPinwheels = [];
  let cornerIdx = 0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const idx = cornerIdx++;
    const yarnColor = cornerColors[idx];
    const bladeMat = mat(yarnColor, { rough: 0.3, emissive: yarnColor, ei: 0.24 });
    const accentMat = mat(cornerColors[(idx + 1) % 4], { rough: 0.32, emissive: cornerColors[(idx + 1) % 4], ei: 0.2 });
    const ym = new THREE.MeshStandardMaterial({ color: yarnColor, map: craft.yarnTex, bumpMap: craft.yarnTex, bumpScale: 0.04, roughness: 0.75 });
    ym.userData.shared = true;
    const cx = sx * (W / 2 + 1.85), cz = sz * (D / 2 + 1.85);
    const rotor = group(0, 1.88, 0.14,
      cbox(0.16, 0.68, 0.04, bladeMat, 0, 0, 0, { r: 0.02, ry: 0.26 }),
      cbox(0.68, 0.16, 0.04, accentMat, 0, 0, 0, { r: 0.02, rx: 0.26 }),
      sph(0.10, craft.brassMat, 0, 0, 0.04),
    );
    mergeStatic(rotor, [], { bakeColors: true });
    const crown = group(cx, -0.1, cz,
      cyl(0.05, 0.06, 0.42, craft.brassMat, 0, 1.62, 0, { seg: 10 }),
      rotor,
    );
    deco.add(group(cx, -0.1, cz,
      cyl(0.62, 0.68, 0.24, craft.woodMat, 0, 0, 0, { seg: 24 }),
      torus(0.48, 0.12, ym, 0, 0.36, 0, { rx: Math.PI / 2 }),
      torus(0.52, 0.13, ym, 0, 0.60, 0, { rx: Math.PI / 2 }),
      torus(0.52, 0.13, ym, 0, 0.84, 0, { rx: Math.PI / 2 }),
      torus(0.48, 0.12, ym, 0, 1.08, 0, { rx: Math.PI / 2 }),
      cyl(0.62, 0.62, 0.22, craft.woodMat, 0, 1.24, 0, { seg: 24 }),
      cyl(0.18, 0.22, 0.28, craft.brassMat, 0, 1.46, 0, { seg: 16 }),
    ));
    scene.add(crown);
    field.cornerPinwheels.push({ crown, rotor, phase: idx * 1.35, speed: 2.6 + (idx % 2) * 0.45 });
  }
  mergeStatic(deco);
  scene.add(deco);
}

// 裁缝工作台外围陈设（全部位于布料竞技区外侧桌面，不遮挡操作视野）
export function buildWorkbenchProps(field, scene, craft) {
  const staticProps = new THREE.Group();
  const tomatoMat = mat('#e83e48', { rough: 0.78 });
  const leafMat = mat('#4ba858', { rough: 0.65 });

  // 1. 六瓣棱纹红番茄针插（西北角与东南角外侧），带绿叶蒂、白缝线、小草莓磨针包与彩色珍珠头长珠针
  for (const [px, pz] of [[-W / 2 - 3.0, -D / 2 + 2.5], [W / 2 + 3.0, D / 2 - 2.5]]) {
    const tomato = group(px, -0.35, pz);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lobe = sph(0.68, tomatoMat, Math.cos(a) * 0.34, 0.56, Math.sin(a) * 0.34);
      lobe.scale.y = 0.86;
      tomato.add(lobe);
      tomato.add(cbox(0.55, 0.10, 0.18, leafMat, Math.cos(a) * 0.28, 1.08, Math.sin(a) * 0.28, { r: 0.04, ry: -a }));
    }
    tomato.add(
      sph(0.28, tomatoMat, 0.96, 0.24, 0.52),
      cbox(0.22, 0.08, 0.22, leafMat, 0.96, 0.48, 0.52, { r: 0.03 }),
      cyl(0.026, 0.012, 0.85, craft.chromeMat, -0.26, 1.05, -0.14, { seg: 10, rz: 0.36, rx: -0.22 }),
      sph(0.14, mat('#fff6ee', { rough: 0.15, metal: 0.1 }), -0.41, 1.46, -0.23),
      cyl(0.026, 0.012, 0.85, craft.chromeMat, 0.28, 1.04, 0.16, { seg: 10, rz: -0.38, rx: 0.22 }),
      sph(0.14, mat('#ffd24c', { rough: 0.15, metal: 0.15 }), 0.44, 1.44, 0.25),
      cyl(0.026, 0.012, 0.80, craft.chromeMat, 0.04, 1.10, -0.28, { seg: 10, rx: -0.38 }),
      sph(0.13, mat('#6ec4ff', { rough: 0.15, metal: 0.1 }), 0.04, 1.48, -0.43),
      cyl(0.026, 0.012, 0.78, craft.chromeMat, -0.10, 1.08, 0.26, { seg: 10, rx: 0.35, rz: 0.2 }),
      sph(0.13, mat('#ff85b3', { rough: 0.15, metal: 0.1 }), -0.18, 1.44, 0.39),
    );
    staticProps.add(tomato);
  }

  // 2. 两只倾倒流淌颜料的清透车削玻璃染瓶（西南角与东北角外侧）
  field.dyeBottleDrops = [];
  for (const [bx, bz, dyeCol, rotY] of [[-W / 2 - 2.9, D / 2 - 2.7, '#ff68a0', 0.62], [W / 2 + 2.9, -D / 2 + 2.7, '#4fb8ff', -2.42]]) {
    const liquidMat = mat(dyeCol, { rough: 0.12, metal: 0.05, emissive: dyeCol, ei: 0.28 });
    const glassBody = new THREE.Mesh(craft.bottleLatheGeo, craft.glassMat);
    glassBody.rotation.x = Math.PI / 2.15;
    glassBody.position.set(0, 0.48, -0.35);
    const drop = sph(0.12, liquidMat, 0.92, 0.06, 1.45);
    const bottle = group(bx, -0.35, bz,
      sph(0.45, liquidMat, 0, 0.44, 0.32),
      glassBody,
      torus(0.26, 0.042, craft.brassMat, 0, 0.38, 0.86),
      cyl(0.14, 0.24, 0.48, liquidMat, 0, 0.22, 1.02, { seg: 14, rx: 1.1 }),
      cyl(0.95, 1.02, 0.06, liquidMat, 0, 0.04, 1.52, { seg: 24 }),
      cyl(0.58, 0.62, 0.06, liquidMat, 0.52, 0.04, 2.05, { seg: 18 }),
      cyl(0.32, 0.35, 0.05, liquidMat, -0.58, 0.04, 1.92, { seg: 14 }),
      drop,
    );
    bottle.rotation.y = rotY;
    mergeStatic(bottle, [drop], { bakeColors: true });
    scene.add(bottle);
    field.dyeBottleDrops.push(drop);
  }

  // 3. 镀铬斜刃裁缝大剪刀（右侧工作台桌面，采用 scissorBladeGeo 真实刀刃轮廓）
  const bladeL = new THREE.Mesh(craft.scissorBladeGeo, craft.chromeMat);
  bladeL.position.set(-0.04, 0.14, -0.10);
  bladeL.rotation.y = 0.22;
  const bladeR = new THREE.Mesh(craft.scissorBladeGeo, craft.chromeMat);
  bladeR.position.set(0.04, 0.19, -0.10);
  bladeR.rotation.y = -0.22;
  field.scissorTopBlade = bladeR;
  const handleMat = mat('#ff7aa8', { rough: 0.28, metal: 0.1 });
  const scissors = group(W / 2 + 2.95, -0.28, 4.4,
    bladeL,
    bladeR,
    cyl(0.13, 0.13, 0.16, craft.brassMat, 0, 0.12, -0.10, { seg: 16 }),
    cbox(0.12, 0.10, 0.52, handleMat, -0.16, 0.16, 0.24, { r: 0.04, ry: -0.22 }),
    cbox(0.12, 0.10, 0.52, handleMat, 0.16, 0.16, 0.24, { r: 0.04, ry: 0.22 }),
    torus(0.36, 0.085, handleMat, -0.34, 0.16, 0.72, { rx: Math.PI / 2 }),
    torus(0.38, 0.085, handleMat, 0.36, 0.16, 0.76, { rx: Math.PI / 2, sx: 1.2 }),
  );
  mergeStatic(scissors, [bladeR], { bakeColors: true });
  scene.add(scissors);

  // 4. 散落的胡桃木绞股毛线轴
  const spoolColors = ['#ff85b3', '#6ec4ff', '#ffd147', '#b28aff', '#6edba6', '#ff9b6a'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    const sx = Math.cos(a) * (W / 2 + 2.8);
    const sz = Math.sin(a) * (D / 2 + 2.3);
    const ym = new THREE.MeshStandardMaterial({ color: spoolColors[i], map: craft.yarnTex, roughness: 0.75 });
    ym.userData.shared = true;
    const s = group(sx, -0.32, sz,
      cyl(0.38, 0.40, 0.11, craft.woodMat, 0, 0, 0, { seg: 18 }),
      torus(0.28, 0.09, ym, 0, 0.20, 0, { rx: Math.PI / 2 }),
      torus(0.30, 0.09, ym, 0, 0.36, 0, { rx: Math.PI / 2 }),
      torus(0.28, 0.09, ym, 0, 0.52, 0, { rx: Math.PI / 2 }),
      cyl(0.38, 0.38, 0.11, craft.woodMat, 0, 0.62, 0, { seg: 18 }),
    );
    staticProps.add(s);
  }

  // 5. 缝纫机的镀铬金属压脚：放在布料东西两侧桌面上
  for (const sx of [-1, 1]) {
    const foot = group(sx * (W / 2 + 2.7), 0, -1.6,
      cbox(0.74, 0.26, 2.3, craft.chromeMat, 0, 0.36, 0, { r: 0.09 }),
      cbox(0.28, 1.35, 0.28, craft.chromeMat, 0, 1.05, -0.85, { r: 0.06 }),
      torus(0.24, 0.055, craft.brassMat, 0, 1.55, -0.85, { ry: Math.PI / 2 }),
    );
    staticProps.add(foot);
  }
  mergeStatic(staticProps, [], { bakeColors: true });
  scene.add(staticProps);

  // 6. 桌沿车缝滑轨与巡游复古蒸汽熨斗（Steam Iron Cruiser：蒸汽传送工坊专属，南北双传送带往返熨烫并喷出白蒸汽团）
  const trackZ = -D / 2 - 2.35;
  field.steamTrackNorth = group(0, 0, 0,
    cbox(38.0, 0.08, 0.56, craft.darkBrassMat, 0, -0.36, trackZ, { r: 0.02, cast: false }),
    cbox(37.2, 0.10, 0.18, craft.brassMat, 0, -0.34, trackZ, { r: 0.01, cast: false }),
    cbox(38.0, 0.08, 0.56, craft.darkBrassMat, 0, -0.36, -trackZ, { r: 0.02, cast: false }),
    cbox(37.2, 0.10, 0.18, craft.brassMat, 0, -0.34, -trackZ, { r: 0.01, cast: false }),
  );
  mergeStatic(field.steamTrackNorth, [], { bakeColors: true });
  scene.add(field.steamTrackNorth);
  const ironShellMat = mat('#ff8eb8', { rough: 0.25, metal: 0.22 });
  const southShellMat = mat('#5ec8ff', { rough: 0.25, metal: 0.22 });
  const steamMat = mat('#ffffff', { rough: 0.9, opacity: 0.68 });
  field.steamPuffs = [
    sph(0.24, steamMat, -1.15, 0.32, 0, { cast: false }),
    sph(0.18, steamMat, -1.55, 0.48, 0.16, { cast: false }),
    sph(0.14, steamMat, -1.88, 0.62, -0.14, { cast: false }),
  ];
  field.steamIron = group(0, 0.12, worldZ(13.6),
    cbox(2.15, 0.16, 1.24, craft.chromeMat, 0, 0.08, 0, { r: 0.06 }),
    cyl(0.62, 0.62, 0.16, craft.chromeMat, 0.95, 0.08, 0, { seg: 3, ry: Math.PI / 6 }),
    cbox(1.78, 0.48, 0.98, ironShellMat, -0.06, 0.36, 0, { r: 0.16 }),
    cyl(0.22, 0.25, 0.12, craft.brassMat, 0.18, 0.62, 0, { seg: 14 }),
    cbox(0.18, 0.42, 0.18, craft.brassMat, -0.58, 0.72, 0, { r: 0.04, rz: -0.25 }),
    cbox(0.18, 0.42, 0.18, craft.brassMat, 0.42, 0.72, 0, { r: 0.04, rz: 0.25 }),
    cyl(0.12, 0.12, 1.18, craft.woodMat, -0.08, 0.92, 0, { seg: 12, rz: Math.PI / 2 }),
    ...field.steamPuffs,
  );
  mergeStatic(field.steamIron, field.steamPuffs, { bakeColors: true });
  scene.add(field.steamIron);
  field.steamPuffsSouth = [
    sph(0.24, steamMat, -1.15, 0.36, 0, { cast: false }),
    sph(0.18, steamMat, -1.58, 0.54, -0.16, { cast: false }),
  ];
  field.steamIronSouth = group(0, 0.12, worldZ(30.4),
    cbox(2.15, 0.16, 1.24, craft.chromeMat, 0, 0.08, 0, { r: 0.06 }),
    cyl(0.62, 0.62, 0.16, craft.chromeMat, 0.95, 0.08, 0, { seg: 3, ry: Math.PI / 6 }),
    cbox(1.78, 0.48, 0.98, southShellMat, -0.06, 0.36, 0, { r: 0.16 }),
    cyl(0.22, 0.25, 0.12, craft.brassMat, 0.18, 0.62, 0, { seg: 14 }),
    cyl(0.12, 0.12, 1.18, craft.woodMat, -0.08, 0.92, 0, { seg: 12, rz: Math.PI / 2 }),
    ...field.steamPuffsSouth,
  );
  mergeStatic(field.steamIronSouth, field.steamPuffsSouth, { bakeColors: true });
  scene.add(field.steamIronSouth);
  field.ironViews = [field.steamIron, field.steamIronSouth].map((root) => {
    root.scale.setScalar(1.75);
    const heat = cbox(2.25, 0.08, 1.3, mat('#ff4a2e', { emissive: '#ff3a1e', ei: 1.1, rough: 0.5 }), 0, 0.02, 0, { r: 0.03, cast: false });
    heat.visible = false;
    root.add(heat);
    const ring = makeStateRing(IRON.reach - 0.25, IRON.reach);
    ring.position.y = 0.16;
    scene.add(ring);
    return { root, heat, ring };
  });
  field.globMeshes = Array.from({ length: BELT.max }, () => {
    const globMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });
    globMat.userData.owned = true;
    const globGeo = new THREE.SphereGeometry(0.72, 12, 8);
    globGeo.userData.owned = true;
    const mesh = new THREE.Mesh(globGeo, globMat);
    mesh.scale.y = 0.55;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  // 7. 道具拾取角色头顶 0.9s 3D 浮空徽章（Pickup Floating Badge）
  field.pickupBadge = makeMachineLabel();
  field.pickupBadge.sprite.visible = false;
  scene.add(field.pickupBadge.sprite);
}

// 切换五张地图的 3D 场景配色与专属建筑/机关显隐
export function applyMapTheme(field, mapTheme) {
  const next = Object.hasOwn(MAP_VISUAL_THEMES, mapTheme || '') ? mapTheme : 'canyon';
  field.mapTheme = next;
  const cfg = MAP_VISUAL_THEMES[next];
  field.scene.background.set(cfg.sky);
  if (field.hemiLight) {
    field.hemiLight.color.setHex(cfg.hemiSky);
    field.hemiLight.groundColor.setHex(cfg.hemiGround);
  }
  field.tableBaseMat?.color.set(cfg.tableBase);
  field.tableSlabMat?.color.set(cfg.tableTint);
  field.clothTrimMat?.color.set(cfg.trim);
  field.surface?.setTheme(next, { seam: next === 'canyon' && !field.flat });
  field.tapeRuleMat?.color.set(cfg.tape);
  if (field.zipper) field.zipper.visible = !field.flat && next === 'canyon';
  if (field.zipRide) field.zipRide.visible = !field.flat && next === 'canyon';
  if (field.themeGroups) {
    for (const [k, grp] of Object.entries(field.themeGroups)) {
      if (grp) grp.visible = !field.flat && k === next;
    }
  }
  if (field.buttons) {
    for (const b of field.buttons) b.visible = !field.flat && next === 'canyon';
    for (const mark of field.buttonMarks) mark.ring.visible = mark.arrow.visible = !field.flat && next === 'canyon';
  }
  if (field.centerTurntable) {
    field.centerTurntable.visible = !field.flat && next === 'turntable';
  }
  if (field.yarnRails) {
    for (const yr of field.yarnRails) { yr.rail.visible = !field.flat && next === 'zipline'; yr.shuttle.visible = false; }
  }
  if (field.ribbonChevrons) {
    for (const rc of field.ribbonChevrons) rc.mesh.visible = !field.flat && next === 'ribbon';
  }
  if (field.steamTrackNorth) field.steamTrackNorth.visible = next === 'ribbon';
  if (field.steamIron) field.steamIron.visible = next === 'ribbon';
  if (field.steamIronSouth) field.steamIronSouth.visible = !field.flat && next === 'ribbon';
  if (field.spongeCushions) {
    for (const sp of field.spongeCushions) sp.root.visible = !field.flat && next === 'sponge';
  }
  if (field.velcroWalls) {
    for (const vw of field.velcroWalls) vw.root.visible = !field.flat && next === 'sponge';
  }
}

// 拉链：每段齿按规则层状态合拢或张开，拉链头跟着走，拉片随速度摆
export function syncZipCanyon(field, dt, state) {
  if (field.cornerPinwheels) {
    for (const pw of field.cornerPinwheels) {
      const gust = 1 + 0.34 * Math.sin(field.time * 1.85 + pw.phase);
      pw.rotor.rotation.z += dt * pw.speed * gust;
      pw.crown.rotation.y = Math.sin(field.time * 1.1 + pw.phase) * 0.18;
    }
  }
  if (field.dyeBottleDrops) {
    for (let i = 0; i < field.dyeBottleDrops.length; i++) {
      field.dyeBottleDrops[i].scale.setScalar(0.92 + 0.12 * Math.sin(field.time * 3.1 + i * 1.7));
    }
  }
  if (field.scissorTopBlade) {
    field.scissorTopBlade.rotation.y = -0.22 + Math.sin(field.time * 1.6) * 0.025;
  }
  const canyon = !field.flat && (state?.mapTheme || field.effect?.mapTheme || field.mapTheme || 'canyon') === 'canyon';
  if (field.zipRide) field.zipRide.visible = canyon;
  if (field.zipper) field.zipper.visible = canyon;
  if (!canyon || !field.zipSliders) return;
  const zip = field.effect?.zip;
  const sliders = zip?.sliders || [{ x: 20, by: 0, ready: 0, dir: 1 }, { x: 44, by: 0, ready: 0, dir: -1 }];
  for (const node of field.seamNodes) {
    const owner = zip && node.tooth >= 0 ? zip.teeth[node.tooth] : 0;
    const shut = node.head || owner > 0;
    if (shut && !node.shut) node.pop = 1;
    node.shut = shut;
    node.k += ((shut ? 1 : 0) - node.k) * Math.min(1, dt * (shut ? 18 : 9));
    if (node.pop > 0) node.pop = Math.max(0, node.pop - dt * 4.5);
    const k = node.k < 0.004 ? 0 : node.k;
    const flash = node.flashAt && field.time >= node.flashAt ? Math.max(0, 1 - (field.time - node.flashAt) * 2.4) : 0;
    const breathe = shut ? Math.sin(field.time * 3.6 + node.gx * 0.25) * 0.04 : 0;
    node.zShift = node.spread * k;
    node.bump = 1 + node.pop * 0.9 + flash * 1.4 + breathe;
    node.patch.visible = k > 0.02;
    node.patch.scale.z = node.patchDepth * Math.max(0.02, k);
    node.patch.position.y = 0.05 + flash * 0.12;
    node.patch.material = owner ? field.zipOwnerMat(owner) : field.zipHeadMat;
  }
  field.syncZipperInstances?.();
  const openAt = field.zipOpenAt ?? 0;
  field.zipSliders.forEach((view, idx) => {
    const s = sliders[idx];
    const x = worldX(s.x);
    const speed = view.lastX == null || dt <= 0 ? 0 : Math.abs(x - view.lastX) / dt;
    view.lastX = x;
    view.root.position.set(x, 0.05 + (s.by ? Math.abs(Math.sin(field.time * 18)) * 0.055 : Math.sin(field.time * 2.4 + idx) * 0.015), 0);
    const want = Math.min(0.95, speed * 0.11) * -(s.dir || 1);
    view.swing += (want - view.swing) * Math.min(1, dt * 7.5);
    view.pivot.rotation.z = view.swing + Math.sin(field.time * (s.by ? 15 : 1.8)) * (s.by ? 0.11 : 0.05);
    view.pivot.rotation.x = Math.cos(field.time * (s.by ? 11 : 2.1) + idx) * (s.by ? 0.09 : 0.03);
    view.root.rotation.z = -view.swing * 0.14;
    const scaleUp = s.by ? 1.05 + Math.sin(field.time * 14) * 0.02 : 1;
    view.root.scale.set(scaleUp, 1, scaleUp);
    if (s.by) setRing(view.ring, colorOf(s.by), 1, 0.95);
    else if (field.wrinkleTime < openAt) setRing(view.ring, '#ffd866', openAt > 0 ? field.wrinkleTime / openAt : 1, 0.65);
    else if ((s.ready || 0) > field.wrinkleTime) setRing(view.ring, '#ffd866', 1 - ((s.ready - field.wrinkleTime) / ZIP.cooldown), 0.65);
    else setRing(view.ring, '#ffd866', 1, 0.62 + Math.sin(field.time * 3.4 + idx) * 0.28);
  });
}
