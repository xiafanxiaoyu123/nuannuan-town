// 奇想染坊 · 3D 手工裁缝箱庭与布料竞技场核心控制器
// 专注负责画布染色贴图与布面起伏、角色与手持染具渲染、跳跃抛物线插值、镜头临界阻尼跟随、守护模式与特效池及资源释放。
import { THREE, cbox, cyl, sph, torus, group, mat, disposeSceneResources } from '../../core/kit.js';
import { Character, outfitToLook, randomNpcLook } from '../../models/character.js';
import { CLOTH, DEFAULT_OUTFIT } from '../../data.js';
import { FIELD, THUMB, DEFENSE_ZONES, ITEMS, CRANK, canyonCrossingAt, wrinkleHeight, colorOf, dyeMapOf } from '../../shared/dye.js';
import { buildDyeItem } from '../../models/dye-items.js';
import { DyeSurface, DyeOwnershipProjection, seamHalfWidthAtGridX } from './dye-surface.js';
import {
  MAP_VISUAL_THEMES,
  getCraftAssets,
  releaseCraftAssets,
  makeStateRing,
  setRing,
  buildWorkbenchBase,
  buildWorkbenchProps,
  buildMapThemeStructures,
  applyMapTheme,
  syncZipCanyon,
  syncMapThemeMechanisms,
} from './dye-map-themes.js';

export { MAP_VISUAL_THEMES } from './dye-map-themes.js';

const W = FIELD.cols * FIELD.cell;   // 32
const D = FIELD.rows * FIELD.cell;   // 22
// 网格坐标 → 世界坐标（格中心）
export const worldX = (gx) => (gx - FIELD.cols / 2) * FIELD.cell;
export const worldZ = (gz) => (gz - FIELD.rows / 2) * FIELD.cell;
export const gridX = (x) => x / FIELD.cell + FIELD.cols / 2;
export const gridZ = (z) => z / FIELD.cell + FIELD.rows / 2;

// 用 canvas 画一张猫爪印贴图
function makePawTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(120,96,84,0.92)';
  g.beginPath();
  g.ellipse(64, 82, 30, 24, 0, 0, Math.PI * 2);
  g.fill();
  for (const [x, y, r] of [[34, 44, 15], [58, 30, 16], [86, 32, 15], [104, 50, 13]]) {
    g.beginPath();
    g.ellipse(x, y, r, r * 1.15, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 打造玩家手持的四款高辨识度 3D 染具（保持 spray.children[0] 为 kit.js 缓存网格以满足 QA 共享几何检查）
function makeAvatar(color, outfit, npcIndex, fabric) {
  const craft = getCraftAssets();
  const worn = { ...DEFAULT_OUTFIT };
  for (const cat of Object.keys(worn)) if (CLOTH[outfit?.[cat]]?.cat === cat) worn[cat] = outfit[cat];
  const character = new Character(npcIndex == null ? outfitToLook(worn, { fabricThumb: fabric }) : randomNpcLook(npcIndex));
  const root = character.root;
  const teamMat = mat(color, { rough: 0.25, metal: 0.08, emissive: color, ei: 0.18 });

  // 1. 染料喷壶（Spray Kettle）：车削梨形亮釉瓷壶 + 两侧黄铜框玻璃染液视窗 + 天鹅颈弯管黄铜喇叭喷嘴 + 顶部条纹紫气囊
  const kettleMesh = new THREE.Mesh(craft.kettleLatheGeo, craft.porcelainMat);
  kettleMesh.castShadow = true;
  const spoutMesh = new THREE.Mesh(craft.spoutTubeGeo, craft.porcelainMat);
  const spray = group(0.34, 0.98, 0.3,
    // children[0] 必须是 kit.js 共享缓存网格（QA 断言 sharedDisposed === 0）
    cbox(0.22, 0.20, 0.24, craft.porcelainMat, 0, 0.01, 0.0, { r: 0.08 }),
    kettleMesh,
    spoutMesh,
    torus(0.095, 0.022, craft.brassMat, -0.165, 0.02, 0.01, { ry: Math.PI / 2 }),
    torus(0.095, 0.022, craft.brassMat, 0.165, 0.02, 0.01, { ry: Math.PI / 2 }),
    cyl(0.085, 0.085, 0.35, teamMat, 0, 0.02, 0.01, { seg: 16, rz: Math.PI / 2 }),
    torus(0.115, 0.024, craft.brassMat, 0, 0.19, 0, { rx: Math.PI / 2 }),
    cyl(0.045, 0.055, 0.07, craft.brassMat, 0, 0.20, -0.02, { seg: 14 }),
    sph(0.105, mat('#b47ae8', { rough: 0.35 }), 0, 0.31, -0.02),
    torus(0.098, 0.016, '#d6aff8', 0, 0.31, -0.02, { rx: Math.PI / 2 }),
    sph(0.038, craft.brassMat, 0, 0.41, -0.02),
    torus(0.11, 0.026, craft.brassMat, 0, 0.03, -0.16, { ry: Math.PI / 2 }),
    cyl(0.085, 0.042, 0.08, craft.brassMat, 0, 0.12, 0.35, { seg: 16, rx: Math.PI / 2.2 }),
    torus(0.082, 0.018, craft.brassMat, 0, 0.14, 0.38, { rx: 0.4 }),
    sph(0.055, teamMat, 0, 0.15, 0.40),
  );

  // 2. 羊毛滚筒刷（Plush Paint Roller）：胡桃木车削手柄 + 镀铬折弯金属臂 + 超宽蓬松羊毛滚筒 + 饱满垂落颜料滴
  const roller = group(0.34, 0.98, 0.3,
    cyl(0.048, 0.062, 0.40, craft.woodMat, 0, -0.20, -0.08, { seg: 16, rx: 0.32 }),
    sph(0.065, craft.darkWoodMat, 0, -0.21, -0.15),
    cyl(0.062, 0.062, 0.08, craft.brassMat, 0, 0.14, 0.04, { seg: 16, rx: 0.32 }),
    cbox(0.048, 0.048, 0.24, craft.chromeMat, 0, 0.19, 0.15, { r: 0.02 }),
    cbox(0.34, 0.048, 0.048, craft.chromeMat, -0.15, 0.19, 0.26, { r: 0.02 }),
    cbox(0.048, 0.14, 0.048, craft.chromeMat, -0.31, 0.12, 0.26, { r: 0.02 }),
    cyl(0.135, 0.135, 0.62, craft.brassMat, 0, 0.08, 0.26, { seg: 18, rz: Math.PI / 2 }),
    cyl(0.165, 0.165, 0.56, craft.creamClothMat, 0, 0.08, 0.26, { seg: 22, rz: Math.PI / 2 }),
    cyl(0.174, 0.174, 0.44, teamMat, 0, 0.08, 0.26, { seg: 22, rz: Math.PI / 2 }),
    torus(0.172, 0.024, teamMat, -0.12, 0.08, 0.26, { ry: Math.PI / 2 }),
    torus(0.172, 0.024, '#fff9f2', 0.10, 0.08, 0.26, { ry: Math.PI / 2 }),
    sph(0.055, teamMat, -0.14, -0.11, 0.29),
    sph(0.045, teamMat, 0.04, -0.12, 0.25),
    sph(0.048, teamMat, 0.16, -0.10, 0.28),
  );

  // 3. 泡泡染枪（Bubble Wand Blaster）：糖果手柄 + 清透玻璃球形染液仓 + 精致精灵双翼 + 立体六芒星吹泡环
  const starMuzzle = new THREE.Mesh(craft.starWheelGeo, craft.brassMat);
  starMuzzle.position.set(0, 0.06, 0.34);
  starMuzzle.scale.setScalar(0.45);
  const bubble = group(0.34, 0.98, 0.3,
    cbox(0.10, 0.28, 0.11, mat('#ff9ebb', { rough: 0.3 }), 0, -0.12, -0.02, { r: 0.04, rx: 0.25 }),
    torus(0.062, 0.018, craft.brassMat, 0, -0.04, 0.06, { ry: Math.PI / 2 }),
    cyl(0.082, 0.095, 0.38, mat('#8fd8ff', { rough: 0.25, metal: 0.1 }), 0, 0.04, 0.11, { seg: 18, rx: Math.PI / 2 }),
    sph(0.135, teamMat, 0, 0.17, 0.06),
    sph(0.175, craft.glassMat, 0, 0.17, 0.06),
    torus(0.175, 0.024, craft.brassMat, 0, 0.17, 0.06, { rx: Math.PI / 2 }),
    cyl(0.055, 0.075, 0.05, craft.brassMat, 0, 0.33, 0.06, { seg: 14 }),
    cbox(0.24, 0.14, 0.035, '#fff7fb', -0.20, 0.15, 0.05, { r: 0.016, rz: 0.38, ry: -0.22 }),
    cbox(0.16, 0.10, 0.035, '#ffd4e8', -0.17, 0.06, 0.03, { r: 0.015, rz: 0.15, ry: -0.22 }),
    cbox(0.24, 0.14, 0.035, '#fff7fb', 0.20, 0.15, 0.05, { r: 0.016, rz: -0.38, ry: 0.22 }),
    cbox(0.16, 0.10, 0.035, '#ffd4e8', 0.17, 0.06, 0.03, { r: 0.015, rz: -0.15, ry: 0.22 }),
    starMuzzle,
    torus(0.13, 0.028, craft.brassMat, 0, 0.06, 0.34),
    cyl(0.115, 0.115, 0.016, teamMat, 0, 0.06, 0.34, { seg: 18, rx: Math.PI / 2 }),
  );

  // 4. 巨型印章（Ribbon-Bow Wax Stamp）：胡桃木车削握柄 + 八瓣花朵黄铜印章座 + 立体大蝴蝶结丝带与垂尾 + 星形厚印泥垫
  const stampBase = new THREE.Mesh(craft.flowerPadGeo, craft.brassMat);
  stampBase.scale.set(0.42, 0.65, 0.42);
  stampBase.position.set(0, 0.16, 0);
  const stamp = group(0.34, 1.0, 0.3,
    cyl(0.058, 0.078, 0.40, craft.woodMat, 0, -0.10, 0, { seg: 16 }),
    sph(0.088, craft.darkWoodMat, 0, -0.12, 0),
    torus(0.082, 0.024, craft.brassMat, 0, 0.09, 0, { rx: Math.PI / 2 }),
    torus(0.12, 0.042, teamMat, -0.13, 0.12, 0.07, { ry: 0.3, rz: 0.25 }),
    torus(0.12, 0.042, teamMat, 0.13, 0.12, 0.07, { ry: -0.3, rz: -0.25 }),
    cbox(0.08, 0.18, 0.035, teamMat, -0.09, 0.0, 0.09, { r: 0.015, rz: 0.32 }),
    cbox(0.08, 0.18, 0.035, teamMat, 0.09, 0.0, 0.09, { r: 0.015, rz: -0.32 }),
    sph(0.072, craft.brassMat, 0, 0.12, 0.09),
    stampBase,
    cyl(0.34, 0.34, 0.09, teamMat, 0, 0.24, 0, { seg: 22 }),
    cbox(0.44, 0.045, 0.16, '#fff8f2', 0, 0.30, 0, { r: 0.02 }),
    cbox(0.16, 0.045, 0.44, '#fff8f2', 0, 0.30, 0, { r: 0.02 }),
  );

  for (const g of [spray, roller, bubble, stamp]) {
    g.position.set(0.14, -0.22, 0.26);
    g.scale.setScalar(1.3);
    g.visible = false;
    character.armR.add(g);
  }
  const messMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.82 });
  const mess = group(0, 0.35, 0.362);
  for (const sx of [-1, 1]) mess.add(cbox(0.16, 0.09, 0.012, messMaterial, sx * 0.24, -0.12, 0, { r: 0.015, cast: false }));
  mess.visible = false;
  character.head.add(mess);
  return { root, character, tools: { spray, roller, bubble, stamp }, mess, messMaterial };
}

export class DyeField {
  constructor(opts = {}) {
    this.flat = false;
    this.mapTheme = Object.hasOwn(MAP_VISUAL_THEMES, opts.mapTheme || '') ? opts.mapTheme : 'canyon';
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(MAP_VISUAL_THEMES[this.mapTheme].sky);
    this.camera = new THREE.PerspectiveCamera(44, 1, 0.5, 260);
    this.baseFov = 44;
    this.refAspect = 1.7;
    this.localIndex = 1;
    this.dpr = 1;
    this.time = 0;
    this.wrinkleTime = 0;   // 与比赛时间一致，保证"看到的褶皱"就是"挡路的褶皱"
    this.avatars = new Map();
    this.pops = [];
    this.paws = [];
    this.bubbles = [];
    this.heights = null;
    this.seamNodes = [];
    this.themeGroups = {};
    this.ziplineCars = [];
    this.ribbonRollers = [];
    this.build();
    this.surface = new DyeSurface({ theme: this.mapTheme, seam: this.mapTheme === 'canyon' && !this.flat });
    this.clothMaterial.map = this.surface.tex;
    this.clothMaterial.needsUpdate = true;
    this.setMapTheme(this.mapTheme);
  }

  build() {
    const scene = this.scene;
    const craft = getCraftAssets();

    // 灯：柔和半球顶光 + 暖阳主光 + 侧逆轮廓光
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xffe0eb, 1.12);
    scene.add(this.hemiLight);
    const sun = new THREE.DirectionalLight(0xfff4e4, 1.85);
    sun.position.set(-14, 48, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = -40; c.right = 40; c.top = 32; c.bottom = -32; c.near = 1; c.far = 110;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0xffd6ec, 0.95);
    rim.position.set(24, 18, -28);
    scene.add(rim);

    // 复古木纹裁缝工作台底座、布边滚边、皮尺镶边与四角巨型线轴立柱
    buildWorkbenchBase(this, scene, craft);

    // 布料：64×44 细分平面，带亚麻织物凹凸贴图（bumpMap），顶点随褶皱与拉链峡谷起伏
    this.clothMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.86,
      metalness: 0.02,
      bumpMap: craft.clothBumpTex,
      bumpScale: 0.032,
    });
    const geo = new THREE.PlaneGeometry(W, D, FIELD.cols, FIELD.rows);
    geo.rotateX(-Math.PI / 2);
    this.cloth = new THREE.Mesh(geo, this.clothMaterial);
    this.cloth.receiveShadow = true;
    this.cloth.position.y = 0.06;
    scene.add(this.cloth);
    this.clothPos = geo.attributes.position;
    this.heights = new Float32Array(this.clothPos.count);

    // 构建五张地图各自的 3D 标志性主题建筑群与动态机关
    this.buildMapThemeStructures(scene, craft);
    this.ownership = new DyeOwnershipProjection();
    this.ownership.attach(this.zipper);

    // 蛋仔派对式随机掉落奇想道具（4 个场内自动拾取盲盒道具池：奇想染弹、加速线轴、星光连珠、净面魔法刷）
    this.itemMeshes = [];
    const bubbleCapMat = new THREE.MeshStandardMaterial({
      color: '#ffffff', roughness: 0.12, metalness: 0.08, transparent: true, opacity: 0.28, depthWrite: false,
    });
    bubbleCapMat.userData.shared = true;
    const starGlowMat = mat('#ffe047', { rough: 0.18, metal: 0.32, emissive: '#ffbe1a', ei: 0.35 });
    const bombPinkMat = mat('#ff5e9c', { rough: 0.18, metal: 0.12, emissive: '#ff4088', ei: 0.22 });

    for (let i = 0; i < 4; i++) {
      const root = group(0, 0, 0);
      const halo = torus(0.92, 0.065, starGlowMat, 0, 0.05, 0, { rx: Math.PI / 2 });
      const innerHalo = torus(0.62, 0.04, bombPinkMat, 0, 0.06, 0, { rx: Math.PI / 2 });
      const capsule = sph(0.68, bubbleCapMat, 0, 0.72, 0);
      const spinner = group(0, 0.72, 0);

      const mBomb = buildDyeItem('bomb'), mBoot = buildDyeItem('boot'), mStar = buildDyeItem('star'), mShield = buildDyeItem('shield');
      spinner.add(mBomb, mBoot, mStar, mShield);
      root.add(halo, innerHalo, capsule, spinner);
      root.visible = false;
      scene.add(root);
      for (const model of [mBomb, mBoot, mStar, mShield]) model.scale.setScalar(1.25);
      this.itemMeshes.push({
        root, halo, innerHalo, capsule, spinner,
        models: { bomb: mBomb, boot: mBoot, star: mStar, shield: mShield },
      });
    }

    // 飞行中的颜料水球和落点圈
    this.shotMeshes = [0, 1, 2, 3].map(() => {
      const ballMat = new THREE.MeshStandardMaterial({ color: '#ff5e9c', roughness: 0.2 });
      ballMat.userData.owned = true;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12), ballMat);
      ball.geometry.userData.owned = true;
      ball.castShadow = true;
      const mark = makeStateRing(ITEMS.bomb.radius - 0.35, ITEMS.bomb.radius);
      ball.visible = mark.visible = false;
      scene.add(ball, mark);
      return { ball, mark };
    });
    // 按住水球时的瞄准：落点圈 + 一串抛物线虚点
    this.aimMark = makeStateRing(ITEMS.bomb.radius - 0.3, ITEMS.bomb.radius);
    this.aimMark.visible = false;
    scene.add(this.aimMark);
    const aimDotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false });
    aimDotMat.userData.owned = true;
    const aimDotGeo = new THREE.SphereGeometry(0.17, 8, 6);
    aimDotGeo.userData.owned = true;
    this.aimDots = Array.from({ length: 7 }, () => { const dot = new THREE.Mesh(aimDotGeo, aimDotMat); dot.visible = false; scene.add(dot); return dot; });
    this.itemAim = null;
    this.kick = 0;

    // 染料导流池光圈（保持 flowGeometry 为非 kit 缓存实例，供退出场景时 dispose 检查）
    this.flowMeshes = [];
    const flowGeometry = new THREE.TorusGeometry(0.42, 0.055, 5, 14);
    for (let i = 0; i < 48; i++) {
      const material = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.78, depthWrite: false });
      const mesh = new THREE.Mesh(flowGeometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.flowMeshes.push(mesh);
    }

    // 守护模式：三处订单竹木刺绣绷子
    this.guardZones = DEFENSE_ZONES.map((zone) => {
      const R = zone.r * FIELD.cell;
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(R, 0.09, 10, 48),
        new THREE.MeshBasicMaterial({ color: '#ffe18a', transparent: true, opacity: 0.92 }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.add(
        torus(R + 0.18, 0.075, craft.woodMat, 0, 0, -0.01),
        cbox(0.28, 0.26, 0.18, craft.brassMat, -0.18, R + 0.28, 0.03, { r: 0.04 }),
        cbox(0.28, 0.26, 0.18, craft.brassMat, 0.18, R + 0.28, 0.03, { r: 0.04 }),
        cyl(0.06, 0.06, 0.72, craft.darkBrassMat, 0, R + 0.32, 0.05, { seg: 12, rz: Math.PI / 2 }),
        torus(0.14, 0.038, craft.brassMat, -0.42, R + 0.32, 0.05, { ry: Math.PI / 2 }),
      );
      scene.add(mesh);
      return { zone, mesh };
    });

    // 守护模式：捣乱毛毡线团怪（保持 root.children[0] 为非 kit 缓存 SphereGeometry，供退出场景时 dispose 检查）
    const spiritGeometry = new THREE.SphereGeometry(0.46, 16, 12);
    const feltMat = new THREE.MeshStandardMaterial({
      color: '#7b5ea3',
      bumpMap: craft.clothBumpTex,
      bumpScale: 0.025,
      roughness: 0.92,
      transparent: true,
      opacity: 0.96,
    });
    feltMat.userData.shared = true;
    this.spirits = Array.from({ length: 18 }, () => {
      const root = group(0, 0, 0);
      const body = new THREE.Mesh(spiritGeometry, feltMat);
      root.add(
        body,
        sph(0.17, feltMat, -0.30, 0.36, 0),
        sph(0.10, '#ff9ebb', -0.30, 0.36, 0.10),
        sph(0.17, feltMat, 0.30, 0.36, 0),
        sph(0.10, '#ff9ebb', 0.30, 0.36, 0.10),
        sph(0.16, mat('#b478ff', { rough: 0.2 }), 0.04, 0.44, 0.06),
        sph(0.08, mat('#ff7ab8', { rough: 0.2 }), -0.10, 0.41, 0.18),
        cyl(0.13, 0.13, 0.06, '#fff8ee', -0.17, 0.10, 0.41, { seg: 16, rx: Math.PI / 2 }),
        torus(0.12, 0.02, '#e6d2b8', -0.17, 0.10, 0.43),
        cbox(0.13, 0.035, 0.035, '#3d2252', -0.17, 0.10, 0.45, { r: 0.01, rz: Math.PI / 4 }),
        cbox(0.13, 0.035, 0.035, '#3d2252', -0.17, 0.10, 0.45, { r: 0.01, rz: -Math.PI / 4 }),
        cyl(0.105, 0.105, 0.06, '#ffd659', 0.17, 0.08, 0.41, { seg: 16, rx: Math.PI / 2 }),
        torus(0.098, 0.018, '#d9a438', 0.17, 0.08, 0.43),
        cbox(0.10, 0.035, 0.035, '#3d2252', 0.17, 0.08, 0.45, { r: 0.01, rz: Math.PI / 4 }),
        cbox(0.10, 0.035, 0.035, '#3d2252', 0.17, 0.08, 0.45, { r: 0.01, rz: -Math.PI / 4 }),
        cbox(0.26, 0.038, 0.04, '#fff8ee', 0, -0.10, 0.42, { r: 0.01 }),
        sph(0.065, '#ff759f', 0.05, -0.14, 0.43),
        sph(0.12, feltMat, -0.44, -0.04, 0.08),
        sph(0.12, feltMat, 0.44, -0.04, 0.08),
        cbox(0.20, 0.14, 0.26, '#573d7a', -0.18, -0.39, 0.08, { r: 0.05 }),
        cbox(0.20, 0.14, 0.26, '#573d7a', 0.18, -0.39, 0.08, { r: 0.05 }),
      );
      const bossRig = group(0, 0, 0,
        cyl(0.24, 0.28, 0.30, craft.brassMat, 0, 0.42, 0, { seg: 14 }),
        torus(0.28, 0.035, '#ffd76a', 0, 0.44, 0, { rx: Math.PI / 2 }),
        cyl(0.11, 0.11, 0.78, '#4a2e6b', 0, -0.24, 0.52, { rz: Math.PI / 2, seg: 12 }),
        cbox(0.06, 0.22, 0.36, craft.chromeMat, -0.38, -0.16, 0.34, { r: 0.02 }),
        cbox(0.06, 0.22, 0.36, craft.chromeMat, 0.38, -0.16, 0.34, { r: 0.02 }),
        cyl(0.20, 0.20, 0.44, mat('#b45cff', { emissive: '#9b30ff', ei: 0.65 }), 0, -0.08, -0.44, { seg: 12 }),
      );
      bossRig.visible = false;
      root.add(bossRig);
      root.userData.bossRig = bossRig;
      root.visible = false;
      scene.add(root);
      return root;
    });

    // 守护模式：清洁包（kits）与主动修补点（patches）3D 模型池
    const kitMintMat = mat('#38d9c0', { rough: 0.22, metal: 0.15, emissive: '#1fa892', ei: 0.28 });
    const patchGoldMat = mat('#ff9f43', { rough: 0.32, metal: 0.12, emissive: '#e67e22', ei: 0.24 });
    this.kitMeshes = Array.from({ length: 4 }, () => {
      const root = group(0, 0, 0,
        torus(0.66, 0.055, kitMintMat, 0, 0.06, 0, { rx: Math.PI / 2 }),
        cbox(0.54, 0.16, 0.28, craft.woodMat, 0, 0.34, 0, { r: 0.05 }),
        cbox(0.50, 0.14, 0.24, kitMintMat, 0, 0.20, 0, { r: 0.04 }),
        torus(0.16, 0.035, craft.brassMat, 0, 0.46, 0),
      );
      root.visible = false;
      scene.add(root);
      return root;
    });
    this.patchMeshes = Array.from({ length: 4 }, () => {
      const root = group(0, 0, 0,
        torus(0.72, 0.055, patchGoldMat, 0, 0.05, 0, { rx: Math.PI / 2 }),
        cbox(0.68, 0.10, 0.68, patchGoldMat, 0, 0.18, 0, { r: 0.06, ry: Math.PI / 4 }),
        cbox(0.46, 0.04, 0.08, '#fff8ee', 0, 0.24, 0, { r: 0.01, ry: Math.PI / 4 }),
        cbox(0.08, 0.04, 0.46, '#fff8ee', 0, 0.24, 0, { r: 0.01, ry: Math.PI / 4 }),
        cyl(0.025, 0.012, 0.62, craft.chromeMat, 0.12, 0.38, -0.08, { seg: 10, rz: 0.55, rx: -0.25 }),
      );
      root.visible = false;
      scene.add(root);
      return root;
    });

    // 工作台周边精细微缩景观与巡游蒸汽熨斗
    this.buildWorkbenchProps(scene, craft);

    // 特效池：染色墨点、猫爪印贴片、泡泡池
    const popGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(popGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 }));
      m.visible = false; m.castShadow = false; m.receiveShadow = false;
      scene.add(m);
      this.pops.push({ mesh: m, life: 0, max: 1, size: 1 });
    }
    const pawTex = makePawTexture();
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: pawTex, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.paws.push({ mesh: m, life: 0, max: 1 });
    }
    const bubGeo = new THREE.SphereGeometry(1, 14, 10);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(bubGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.58 }));
      m.visible = false;
      scene.add(m);
      this.bubbles.push({ mesh: m, life: 0, max: 1, x0: 0, z0: 0, x1: 0, z1: 0, color: 0 });
    }
  }

  buildWorkbenchProps(scene, craft) {
    buildWorkbenchProps(this, scene, craft);
  }

  buildMapThemeStructures(scene, craft) {
    buildMapThemeStructures(this, scene, craft);
  }

  setMapTheme(mapTheme) {
    applyMapTheme(this, mapTheme);
  }

  // 一名玩家一个现有角色实例；穿搭来自本人存档或已校验的联机握手。
  ensureAvatar(i, outfit, npcIndex, fabric) {
    if (this.avatars.has(i)) return this.avatars.get(i);
    const a = makeAvatar(colorOf(i), outfit, npcIndex, fabric);
    const haloGeo = new THREE.RingGeometry(0.75, 0.95, 28);
    const haloMat = new THREE.MeshBasicMaterial({ color: colorOf(i), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    haloGeo.userData.owned = true;
    haloMat.userData.owned = true;
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    const inkGeo = new THREE.RingGeometry(0.52, 0.67, 24);
    const inkMat = new THREE.MeshBasicMaterial({ color: '#5ee6c8', transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
    inkGeo.userData.owned = true;
    inkMat.userData.owned = true;
    const inkRing = new THREE.Mesh(inkGeo, inkMat);
    inkRing.rotation.x = -Math.PI / 2;
    inkRing.position.y = 0.055;
    a.root.add(halo, inkRing);
    a.halo = halo;
    a.inkRing = inkRing;
    const bubbleMat = new THREE.MeshStandardMaterial({ color: '#bff5ff', roughness: 0.08, transparent: true, opacity: 0.32, depthWrite: false });
    bubbleMat.userData.owned = true;
    const bubbleGeo = new THREE.SphereGeometry(1.75, 20, 14);
    bubbleGeo.userData.owned = true;
    a.bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    a.bubble.position.y = 1.15;
    a.bubble.visible = false;
    a.stunStars = group(0, 2.9, 0, sph(0.16, '#ffe047', 0.62, 0, 0), sph(0.13, '#fff6dc', -0.32, 0, 0.54), sph(0.14, '#ffe047', -0.32, 0, -0.54));
    a.stunStars.visible = false;
    a.root.add(a.bubble, a.stunStars);
    a.lastX = null;
    this.scene.add(a.root);
    this.avatars.set(i, a);
    return a;
  }

  removeAvatar(i) {
    const a = this.avatars.get(i);
    if (!a) return;
    this.scene.remove(a.root);
    disposeSceneResources(a.root);
    this.avatars.delete(i);
  }

  // 玩家：位置、朝向、工具、颜料花脸、跳跃、走路摆腿
  syncPlayer(p, dt) {
    const a = this.ensureAvatar(p.i);
    const x = worldX(p.x), z = worldZ(p.z);
    const airK = p.air && p.air.dur > 0 ? Math.max(0, Math.min(1, (this.wrinkleTime - p.air.at) / p.air.dur)) : 0;
    const h = p.air
      ? wrinkleHeight(p.air.x0, p.air.z0, this.wrinkleTime, this.effect) * (1 - airK) +
        wrinkleHeight(p.air.x1, p.air.z1, this.wrinkleTime, this.effect) * airK
      : wrinkleHeight(p.x, p.z, this.wrinkleTime, this.effect);
    const bounceEnv = p.bounce > 0 && !p.air ? Math.min(1, p.bounce * 3) : 0;
    const jump = bounceEnv * Math.abs(Math.sin(this.time * 8)) * 0.26;
    const targetLift = p.air ? Math.sin(airK * Math.PI) * p.air.h : p.ride >= 0 ? 0.72 : p.task?.kind === 'hanger' ? 0.55 : p.task?.kind === 'iron' ? 1.25 : 0;
    a.curLift = a.curLift == null || dt <= 0 || p.air ? targetLift : a.curLift + (targetLift - a.curLift) * Math.min(1, dt * 14);
    a.root.position.set(x, h + 0.12 + jump + a.curLift, z);
    a.root.rotation.y = -p.a + Math.PI / 2;
    for (const [id, g] of Object.entries(a.tools)) g.visible = id === p.tool && !p.mess;
    a.halo.material.opacity = p.i === this.localIndex ? 0.72 : 0.35;
    a.halo.material.color.set(colorOf(p.i));
    if (a.inkRing) {
      const isMe = p.i === this.localIndex;
      a.inkRing.visible = isMe;
      if (isMe) {
        const inkPct = Math.max(0.18, Math.min(1, (p.ink ?? 100) / 100));
        a.inkRing.scale.setScalar(inkPct);
        a.inkRing.material.color.set(p.resting || inkPct < 0.25 ? '#ff7868' : '#5ee6c8');
      }
    }
    const speed = a.lastX == null || dt <= 0 ? 0 : Math.hypot(x - a.lastX, z - a.lastZ) / dt;
    a.lastX = x; a.lastZ = z;
    a.character.targetMove = speed > 0.25 ? 1 : 0;
    a.character.update(dt);
    if (!p.mess) {
      if (p.input?.paint) {
        a.character.armR.rotation.x = -0.65 + Math.sin(this.time * 16 + p.i) * 0.22;
        a.character.armR.rotation.y = Math.cos(this.time * 16 + p.i) * 0.14;
      } else {
        a.character.armR.rotation.x = -0.65;
        a.character.armR.rotation.y = 0;
      }
    }
    const star = (p.starUntil || 0) > this.wrinkleTime, shield = (p.shieldUntil || 0) > this.wrinkleTime, stunned = (p.stunUntil || 0) > this.wrinkleTime;
    a.halo.scale.setScalar(star ? 1.55 + Math.sin(this.time * 10) * 0.14 : shield ? 1 + Math.sin(this.time * 10) * 0.14 : 1);
    if (star) { a.halo.material.color.setHSL((this.time * 0.9) % 1, 0.9, 0.62); a.halo.material.opacity = 0.9; }
    a.bubble.visible = shield;
    if (shield) a.bubble.scale.setScalar(1 + Math.sin(this.time * ((p.shieldUntil - this.wrinkleTime) < 1.5 ? 24 : 5)) * 0.05);
    a.stunStars.visible = stunned;
    if (stunned) a.stunStars.rotation.y = this.time * 7;
    a.mess.visible = p.mess > 0;
    if (a.mess.visible) a.messMaterial.color.set(colorOf(p.messBy || p.i));
  }

  pop(x, z, radius, colorIndex) {
    const slot = this.pops.find((s) => s.life <= 0);
    if (!slot) return;
    slot.life = slot.max = 0.3;
    slot.size = Math.max(0.4, radius * FIELD.cell);
    slot.mesh.material.color.set(colorOf(colorIndex));
    slot.mesh.position.set(worldX(x), wrinkleHeight(x, z, this.wrinkleTime, this.effect) + 0.18, worldZ(z));
    slot.mesh.scale.setScalar(slot.size * 0.4);
    slot.mesh.visible = true;
    slot.mesh.material.opacity = 0.85;
  }
  shake(amount = 1) { this.kick = Math.max(this.kick || 0, amount); }
  padBurst(x, z) { const sp = this.spongeCushions?.find((q) => Math.hypot(q.gx - x, q.gz - z) < 1); if (sp) sp.squash = 1; }
  pressButton(k) { const b = this.buttons?.[k]; if (b) { b.userData.squash = 1.25; b.userData.vel = -16; } }
  zipSweep(fromGx) { for (const node of this.seamNodes || []) node.flashAt = this.time + Math.abs(node.gx - fromGx) * 0.014; }
  setItemAim(aim) { this.itemAim = aim || null; }
  paw(x, z) {
    const slot = this.paws.find((s) => s.life <= 0);
    if (!slot) return;
    slot.life = slot.max = 1.5;
    slot.mesh.position.set(worldX(x), wrinkleHeight(x, z, this.wrinkleTime, this.effect) + 0.1, worldZ(z));
    slot.mesh.scale.setScalar(2.1);
    slot.mesh.material.opacity = 0.85;
    slot.mesh.visible = true;
  }
  launchBubble(p, stroke) {
    const slot = this.bubbles.find((b) => b.life <= 0);
    if (!slot) return;
    const dist = stroke.d || 8;
    slot.life = slot.max = 0.42;
    slot.x0 = p.x; slot.z0 = p.z;
    slot.x1 = p.x + Math.cos(stroke.a) * dist;
    slot.z1 = p.z + Math.sin(stroke.a) * dist;
    slot.color = p.i;
    slot.mesh.material.color.set(colorOf(p.i));
    slot.mesh.visible = true;
    slot.mesh.scale.setScalar(0.5);
  }

  // 每帧：布料起伏（限频）、主题机关、特效、镜头
  update(dt, state, local) {
    this.time += dt;
    this.wrinkleTime = Number.isFinite(state?.time) ? state.time : this.time;
    this.effect = state?.effect || {};
    for (let idx = 0; idx < this.guardZones.length; idx++) {
      const { zone, mesh } = this.guardZones[idx];
      mesh.visible = state?.mode === 'defense';
      mesh.position.set(worldX(zone.x), wrinkleHeight(zone.x, zone.z, this.wrinkleTime, this.effect) + 0.13, worldZ(zone.z));
      const zoneRatio = state?.defense?.zones?.[idx] ?? state?.defense?.ratio ?? 0;
      const ok = zoneRatio >= 60;
      mesh.material.color.set(ok ? '#8ce7b1' : '#ffb1ac');
      mesh.scale.setScalar(ok ? 1 : 1 + Math.sin(this.time * 5 + idx) * 0.035);
    }
    for (let i = 0; i < this.spirits.length; i++) {
      const enemy = state?.defense?.enemies?.[i], mesh = this.spirits[i];
      mesh.visible = !!enemy;
      if (enemy) {
        mesh.position.set(
          worldX(enemy.x),
          wrinkleHeight(enemy.x, enemy.z, this.wrinkleTime, this.effect) + 0.68 + Math.sin(this.time * 4.5 + enemy.id) * 0.12,
          worldZ(enemy.z),
        );
        mesh.rotation.y = this.time * 0.65 + enemy.id;
        mesh.scale.setScalar((0.84 + enemy.hp * 0.1) * (enemy.boss ? 1.55 : 1));
        if (mesh.userData?.bossRig) mesh.userData.bossRig.visible = !!enemy.boss;
      }
    }
    const activeKits = state?.mode === 'defense' ? (state.defense?.kits || []) : [];
    for (let i = 0; i < this.kitMeshes.length; i++) {
      const kit = activeKits[i], mesh = this.kitMeshes[i];
      mesh.visible = !!kit;
      if (kit) {
        mesh.position.set(
          worldX(kit.x),
          wrinkleHeight(kit.x, kit.z, this.wrinkleTime, this.effect) + 0.14 + Math.sin(this.time * 4 + i) * 0.08,
          worldZ(kit.z),
        );
        mesh.rotation.y = this.time * 1.4 + i;
      }
    }
    const activePatches = state?.mode === 'defense' ? (state.defense?.patches || []) : [];
    for (let i = 0; i < this.patchMeshes.length; i++) {
      const patch = activePatches[i], mesh = this.patchMeshes[i];
      mesh.visible = !!patch;
      if (patch) {
        mesh.position.set(
          worldX(patch.x),
          wrinkleHeight(patch.x, patch.z, this.wrinkleTime, this.effect) + 0.12 + Math.sin(this.time * 3.5 + i) * 0.06,
          worldZ(patch.z),
        );
        mesh.rotation.y = this.time * 1.1 + i;
      }
    }

    // 染色贴图内部按网格版本号判重，每帧同步零延迟；布料顶点以 5Hz 刷新省 CPU
    this.surface.sync(state?.grid);
    this.ownership.sync(state?.grid);
    this.wrinkleClock = (this.wrinkleClock ?? 0.25) + dt;
    if (this.wrinkleClock > 0.2) {
      this.wrinkleClock = 0;
      this.updateHeights();
    }
    const mapTheme = state?.mapTheme || this.effect?.mapTheme || this.mapTheme || 'canyon';
    if (mapTheme !== this.mapTheme) this.setMapTheme(mapTheme);

    this.syncZip(dt, state);
    this.syncMech(dt, state, mapTheme);
    this.syncShots(state);

    for (let i = 0; i < this.flowMeshes.length; i++) {
      const pool = state?.pools?.[i], mesh = this.flowMeshes[i]; mesh.visible = !!pool;
      if (!pool) continue;
      mesh.material.color.set(colorOf(pool.owner));
      mesh.position.set(worldX(pool.x), wrinkleHeight(pool.x, pool.z, this.wrinkleTime, this.effect) + 0.08, worldZ(pool.z));
      mesh.scale.setScalar(0.8 + (Math.sin(this.time * 3 + i) + 1) * 0.35);
    }
    const activeItems = state?.items || [];
    for (let i = 0; i < this.itemMeshes.length; i++) {
      const it = activeItems[i], node = this.itemMeshes[i];
      node.root.visible = !!it;
      if (!it) continue;
      const ix = worldX(it.x), iz = worldZ(it.z);
      const ih = wrinkleHeight(it.x, it.z, this.wrinkleTime, this.effect);
      const bob = Math.sin(this.time * 3.8 + i * 1.4) * 0.14;
      node.root.position.set(ix, ih + 0.06, iz);
      node.spinner.position.y = 0.76 + bob;
      node.capsule.position.y = 0.76 + bob;
      node.spinner.rotation.y = this.time * 2.1 + i;
      const pending = (it.at || 0) > this.wrinkleTime;
      node.capsule.visible = node.spinner.visible = !pending;
      node.halo.scale.setScalar(pending ? 1.5 + Math.sin(this.time * (14 - (it.at - this.wrinkleTime) * 4)) * 0.3 : 0.95 + Math.sin(this.time * 4.5 + i) * 0.08);
      node.innerHalo.rotation.z = -this.time * 1.6;
      for (const [kind, model] of Object.entries(node.models)) {
        model.visible = kind === it.kind;
      }
    }
    if (this.orderGroup) for (const ring of this.orderGroup.children) {
      const { x, z } = ring.userData;
      ring.position.y = wrinkleHeight(x, z, this.wrinkleTime, this.effect) + 0.21;
    }
    if (this.patternGroup) {
      for (const m of this.patternGroup.children) {
        const gx = gridX(m.position.x), gz = gridZ(m.position.z);
        m.position.y = wrinkleHeight(gx, gz, this.wrinkleTime, this.effect) + 0.26;
      }
    }
    // 墨点、爪印、泡泡特效池
    for (const s of this.pops) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const k = Math.max(0, s.life / s.max);
      s.mesh.scale.setScalar(s.size * (0.6 + (1 - k) * 0.9));
      s.mesh.material.opacity = k * 0.85;
      if (s.life <= 0) s.mesh.visible = false;
    }
    for (const s of this.paws) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const k = Math.max(0, s.life / s.max);
      s.mesh.material.opacity = k * 0.9;
      if (s.life <= 0) s.mesh.visible = false;
    }
    for (const b of this.bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const k = 1 - Math.max(0, b.life / b.max);
      const x = worldX(b.x0 + (b.x1 - b.x0) * k), z = worldZ(b.z0 + (b.z1 - b.z0) * k);
      const h = wrinkleHeight(b.x0 + (b.x1 - b.x0) * k, b.z0 + (b.z1 - b.z0) * k, this.wrinkleTime, this.effect);
      b.mesh.position.set(x, h + 0.5 + Math.sin(k * Math.PI) * 1.6, z);
      b.mesh.scale.setScalar(0.55 + Math.sin(k * Math.PI) * 0.35);
      if (b.life <= 0) b.mesh.visible = false;
    }
    // 化身与拾取徽章
    if (state) for (const p of state.players) this.syncPlayer(p, dt);
    if (this.pickupBadge) {
      const li = state?.lastItem;
      const age = li ? this.wrinkleTime - li.at : 99;
      const picker = age >= 0 && age < 0.95 ? state?.players?.find((p) => p.i === li.by) : null;
      this.pickupBadge.sprite.visible = !!picker;
      if (picker && li) {
        this.pickupBadge.set(`${li.icon || '🎁'} ${li.name}`, 'ready');
        const h = wrinkleHeight(picker.x, picker.z, this.wrinkleTime, this.effect);
        this.pickupBadge.sprite.position.set(worldX(picker.x), h + 2.45 + age * 0.42, worldZ(picker.z));
        const popScale = 1 + Math.sin(Math.min(1, age / 0.95) * Math.PI) * 0.18;
        this.pickupBadge.sprite.scale.set(3.2 * popScale, 0.8 * popScale, 1);
      }
    }
    // 镜头：斜俯视跟随本地玩家（适配 64m×44m 4倍大地图视野）
    const me = state?.players?.find((p) => p.i === this.localIndex) || local;
    if (me) {
      const lead = 3.2;
      let ax = Math.cos(me.a || 0) * lead, az = Math.sin(me.a || 0) * lead;
      let airLift = 0;
      let clothH;
      if (me.air && me.air.dur > 0) {
        const airK = Math.max(0, Math.min(1, (this.wrinkleTime - me.air.at) / me.air.dur));
        airLift = Math.sin(airK * Math.PI) * (me.air.h || 0);
        clothH =
          wrinkleHeight(me.air.x0, me.air.z0, this.wrinkleTime, this.effect) * (1 - airK) +
          wrinkleHeight(me.air.x1, me.air.z1, this.wrinkleTime, this.effect) * airK;
        const fdx = me.air.x1 - me.air.x0, fdz = me.air.z1 - me.air.z0;
        const flen = Math.hypot(fdx, fdz);
        if (flen > 0.1) {
          const lookAhead = lead + Math.sin(airK * Math.PI) * Math.min(2.2, flen * 0.18);
          ax = (fdx / flen) * lookAhead;
          az = (fdz / flen) * lookAhead;
        }
      } else {
        clothH = wrinkleHeight(me.x, me.z, this.wrinkleTime, this.effect);
      }
      this.camLead = this.camLead || { x: ax, z: az };
      const leadRate = me.air ? 6.5 : 3.2;
      const leadAlpha = dt > 0 ? 1 - Math.exp(-dt * leadRate) : 0;
      this.camLead.x += (ax - this.camLead.x) * leadAlpha;
      this.camLead.z += (az - this.camLead.z) * leadAlpha;

      const gx = Math.max(5, Math.min(FIELD.cols - 5, me.x + this.camLead.x));
      const gz = Math.max(4, Math.min(FIELD.rows - 4, me.z + this.camLead.z));
      const tx = worldX(gx), tz = worldZ(gz);
      const cam = this.camera;
      const zm = this.camZoom ?? 0.74;
      const bounceEnv = me.bounce > 0 && !me.air ? Math.min(1, me.bounce * 2.5) : 0;

      if (!this.camFocus) {
        this.camFocus = { x: tx, z: tz, bounce: bounceEnv, lift: airLift, clothH };
      } else if (dt > 0) {
        const posAlpha = 1 - Math.exp(-dt * (me.air ? 7.5 : 6.0));
        const vertAlpha = 1 - Math.exp(-dt * 8.0);
        this.camFocus.x += (tx - this.camFocus.x) * posAlpha;
        this.camFocus.z += (tz - this.camFocus.z) * posAlpha;
        this.camFocus.bounce += (bounceEnv - this.camFocus.bounce) * (1 - Math.exp(-dt * 4.5));
        this.camFocus.lift += (airLift - this.camFocus.lift) * vertAlpha;
        this.camFocus.clothH += (clothH - this.camFocus.clothH) * vertAlpha;
      }

      const baseCamY = Math.max(16.5, 19.2 - this.camFocus.bounce * 0.9) * zm + this.camFocus.lift * 0.38 + this.camFocus.clothH * 0.25;
      const lookY = 0.2 + this.camFocus.lift * 0.42 + this.camFocus.clothH * 0.35;
      let shakeX = 0, shakeY = 0;
      if (this.kick > 0) {
        const kEnv = Math.min(1, this.kick);
        shakeY = Math.sin(this.time * 42) * kEnv * 0.12;
        shakeX = Math.cos(this.time * 35) * kEnv * 0.07;
        if (dt > 0) this.kick = Math.max(0, this.kick - dt * 3.8);
      }
      cam.position.set(this.camFocus.x + shakeX, baseCamY + shakeY, this.camFocus.z + 16.0 * zm);
      cam.lookAt(this.camFocus.x, lookY, this.camFocus.z + 1.6 * zm);
    }
  }

  crankSpeed() {
    const crank = this.effect?.mech?.crank;
    if (!crank?.by) return 0.35;
    return 0.35 + Math.min(1, (this.wrinkleTime - crank.at) / CRANK.full) * 7;
  }

  ringState(ring, readyAt, span, by, phase = 0) {
    const t = this.wrinkleTime, openAt = this.zipOpenAt ?? 0;
    if (by) setRing(ring, colorOf(by), 1, 0.95);
    else if (t < openAt) setRing(ring, '#ffd866', openAt > 0 ? t / openAt : 1, 0.6);
    else if (readyAt > t) setRing(ring, '#ffd866', 1 - (readyAt - t) / span, 0.6);
    else setRing(ring, '#ffd866', 1, 0.6 + Math.sin(this.time * 3.4 + phase) * 0.28);
  }

  syncMech(dt, state, theme) {
    syncMapThemeMechanisms(this, dt, state, theme);
  }

  syncZip(dt, state) {
    syncZipCanyon(this, dt, state);
  }

  zipOwnerMat(i) {
    let m = this.zipPatchMats.get(i);
    if (!m) { m = mat(colorOf(i), { rough: 0.72 }); this.zipPatchMats.set(i, m); }
    return m;
  }

  syncShots(state) {
    const shots = state?.shots || [];
    this.shotMeshes.forEach((view, i) => {
      const q = shots[i];
      view.ball.visible = view.mark.visible = !!q;
      if (!q) return;
      const k = Math.max(0, Math.min(1, (this.wrinkleTime - q.at) / q.dur));
      const gx = q.x0 + (q.x1 - q.x0) * k, gz = q.z0 + (q.z1 - q.z0) * k;
      view.ball.material.color.set(colorOf(q.by));
      view.ball.position.set(worldX(gx), wrinkleHeight(gx, gz, this.wrinkleTime, this.effect) + 0.8 + Math.sin(k * Math.PI) * q.h, worldZ(gz));
      view.mark.position.set(worldX(q.x1), wrinkleHeight(q.x1, q.z1, this.wrinkleTime, this.effect) + 0.2, worldZ(q.z1));
      setRing(view.mark, colorOf(q.by), 1, 0.85);
    });
    const aim = this.itemAim;
    this.aimMark.visible = !!aim;
    for (const dot of this.aimDots) dot.visible = !!aim;
    if (!aim) return;
    this.aimMark.position.set(worldX(aim.x1), wrinkleHeight(aim.x1, aim.z1, this.wrinkleTime, this.effect) + 0.2, worldZ(aim.z1));
    setRing(this.aimMark, colorOf(aim.by), 1, 0.9);
    this.aimDots.forEach((dot, j) => {
      const k = (j + 1) / (this.aimDots.length + 1);
      const gx = aim.x0 + (aim.x1 - aim.x0) * k, gz = aim.z0 + (aim.z1 - aim.z0) * k;
      dot.position.set(worldX(gx), wrinkleHeight(gx, gz, this.wrinkleTime, this.effect) + 0.9 + Math.sin(k * Math.PI) * ITEMS.bomb.height, worldZ(gz));
    });
  }

  setZoom(z) { this.camZoom = Math.max(0.62, Math.min(1.15, z)); }
  setFlat(on) {
    this.flat = !!on;
    if (this.effect) this.effect.flat = this.flat;
    this.setMapTheme(this.mapTheme);
  }

  updateHeights() {
    const pos = this.clothPos;
    const isCanyon = (this.effect?.mapTheme || this.mapTheme || 'canyon') === 'canyon';
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const gx = gridX(x), gz = gridZ(z);
      let h = wrinkleHeight(gx, gz, this.wrinkleTime, this.effect);

      const dz = Math.abs(gz - 22);
      const halfGap = seamHalfWidthAtGridX(gx);
      if (!this.flat && isCanyon && !canyonCrossingAt(gx, this.effect) && dz < halfGap + 0.4) {
        h -= Math.max(0, 1 - dz / (halfGap + 0.4)) * 0.48;
      }
      pos.setY(i, h);
      this.heights[i] = h;
    }
    pos.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
    this.cloth.geometry.computeBoundingSphere();

    if (this.seamNodes && isCanyon) {
      for (const node of this.seamNodes) {
        const gx = node.gx;
        const zSpan = (node.spread / FIELD.cell) + 0.55;
        const hCenter = wrinkleHeight(gx, 22, this.wrinkleTime, this.effect);
        const hNorth = wrinkleHeight(gx, Math.max(0, 22 - zSpan), this.wrinkleTime, this.effect);
        const hSouth = wrinkleHeight(gx, Math.min(FIELD.rows, 22 + zSpan), this.wrinkleTime, this.effect);
        node.floorY = Math.min(hCenter, hNorth, hSouth) + 0.03;
        node.northY = Math.max(hCenter, hNorth) + 0.09;
        node.southY = Math.max(hCenter, hSouth) + 0.09;
      }
      this.syncZipperInstances?.();
    }
    if (this.seamFarWestClamp) {
      this.seamFarWestClamp.position.y = wrinkleHeight(gridX(-W / 2 + 0.5), 22, this.wrinkleTime, this.effect) + 0.10;
    }
    if (this.seamFarEastClamp) {
      this.seamFarEastClamp.position.y = wrinkleHeight(gridX(W / 2 - 0.5), 22, this.wrinkleTime, this.effect) + 0.10;
    }
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // 印花挑战：把目标图案投影到布面上（16×12 缩略格 → 世界坐标）
  showMissing(thumb, weave, swatch = false) {
    if (!this.patternGroup) return;
    const targets = weave && new Map(weave.sites.map(site => [site.index, site.owner]));
    for (const mesh of this.patternGroup.children) {
      const index = mesh.userData.tile;
      mesh.visible = targets ? targets.has(index) : thumb[index] === '0';
      if (!mesh.userData.weave) continue;
      if (swatch && !mesh.visible) {
        mesh.visible = true;
        mesh.material.color.set(colorOf(Number(thumb[index])));
        mesh.scale.setScalar(.52);
      } else if (mesh.visible) {
        mesh.material.color.set(['#d9b8ff', '#d91448', '#068dec'][targets?.get(index) || 0]);
        mesh.scale.setScalar(1);
      }
    }
  }

  showDuty(post) {
    const { zone, mesh } = this.guardZones[post];
    if (!this.dutyRing) {
      const radius = zone.r * FIELD.cell;
      this.dutyRing = new THREE.Mesh(new THREE.RingGeometry(radius + .33, radius + .47, 40),
        new THREE.MeshBasicMaterial({ color: '#b33c88', transparent: true, opacity: .94, depthWrite: false }));
    }
    if (this.dutyRing.parent !== mesh) mesh.add(this.dutyRing);
  }

  showOverflow(spots, thumb, owner) {
    if (!this.overflow) {
      if (!spots.some(c => Number(thumb[c.index]) === owner)) return;
      const geo = new THREE.RingGeometry(.98, 1.24, 4);
      const mat = new THREE.MeshBasicMaterial({ color: '#ef7040', transparent: true, opacity: .95, depthWrite: false });
      this.overflow = new THREE.InstancedMesh(geo, mat, THUMB.cols * THUMB.rows);
      this.overflowMatrix = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
      this.overflow.frustumCulled = false;
      this.scene.add(this.overflow);
    }
    const mesh = this.overflow, matrix = this.overflowMatrix;
    mesh.count = 0;
    for (const { index, x, z } of spots) {
      if (Number(thumb[index]) !== owner) continue;
      const gx = (x + .5) * FIELD.cols / THUMB.cols, gz = (z + .5) * FIELD.rows / THUMB.rows;
      matrix.setPosition(worldX(gx), wrinkleHeight(gx, gz, this.wrinkleTime, this.effect) + .25, worldZ(gz));
      mesh.setMatrixAt(mesh.count++, matrix);
    }
    if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
  }

  showSkills(skills, lowQuality) {
    const { bubbles, session, player } = skills;
    const now = session.time;
    if (bubbles.length && !this.skillBubbles) {
      this.quietBubbles = lowQuality || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const shell = new THREE.SphereGeometry(.39, 10, 8);
      const film = new THREE.MeshPhongMaterial({ color: colorOf(player.i), transparent: true, opacity: .78, depthWrite: false, shininess: 90 });
      this.skillBubbles = Array.from({ length: 3 }, () => {
        const mesh = new THREE.Mesh(shell, film);
        this.scene.add(mesh);
        return mesh;
      });
    }
    this.skillBubbles?.forEach((mesh, i) => {
      const b = bubbles[i];
      mesh.visible = !!b;
      if (!b) return;
      const k = Math.max(0, b.until - now);
      const bounce = this.quietBubbles ? 0 : Math.abs(Math.sin(k * 5)) * .42;
      mesh.position.set(worldX(b.x), wrinkleHeight(b.x, b.z, now, this.effect) + .5 + bounce, worldZ(b.z));
      mesh.scale.setScalar(1.15 - k * .12);
    });
    if (now < 45) return;
    if (!this.signalRing) {
      const radius = dyeMapOf(session.mapTheme).controlPoint.radius * FIELD.cell;
      this.signalRing = new THREE.Mesh(new THREE.RingGeometry(radius - .12, radius, 40),
        new THREE.MeshBasicMaterial({ color: '#915ddf', transparent: true, opacity: .88, depthWrite: false }));
      this.signalRing.rotation.x = -Math.PI / 2;
      this.scene.add(this.signalRing);
    }
    this.signalRing.visible = !!session.match.ultraSignal?.active || !(session.match.ultraSignalsClaimed >= 2);
    this.signalRing.material.color.set(session.match.ultraSignal?.active ? colorOf(player.i) : '#915ddf');
    this.signalRing.position.y = wrinkleHeight(FIELD.cols / 2, FIELD.rows / 2, now, this.effect) + .25;
  }

  setOrders(zones) {
    if (this.orderGroup) return;
    const rings = this.orderGroup = group();
    const material = new THREE.MeshBasicMaterial({ color: '#fcaa20', transparent: true, opacity: .92, depthWrite: false });
    for (const { id, x, z, r } of zones) {
      const geo = new THREE.RingGeometry((r - .16) * FIELD.cell, (r + .34) * FIELD.cell, 40);
      const ring = new THREE.Mesh(geo, material);
      ring.userData = { id, x: x + .5, z: z + .5 };
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(worldX(x + .5), .21, worldZ(z + .5));
      rings.add(ring);
    }
    this.scene.add(rings);
  }

  setPattern(pattern, colorTargets = false) {
    if (this.patternGroup) {
      this.scene.remove(this.patternGroup);
      const disposed = new Set();
      this.patternGroup.traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry && !disposed.has(o.geometry)) { disposed.add(o.geometry); o.geometry.dispose?.(); }
        if (o.material && !disposed.has(o.material)) { disposed.add(o.material); o.material.dispose?.(); }
      });
      this.patternGroup = null;
    }
    if (!pattern || !Array.isArray(pattern.cells) || !pattern.cells.length) return;
    const g = group();
    const w = W / 16, d = D / 12;
    const baseGeo = new THREE.PlaneGeometry(w * 0.94, d * 0.94);
    const coreGeo = new THREE.PlaneGeometry(w * 0.66, d * 0.66);
    const baseMat = new THREE.MeshBasicMaterial({ color: '#7c4dd6', transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
    const coreMat = new THREE.MeshBasicMaterial({ color: '#d9b8ff', transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide });
    for (const [gx, gz] of pattern.cells) {
      const x = (gx + 0.5) / 16 * W - W / 2;
      const z = (gz + 0.5) / 12 * D - D / 2;
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.userData.tile = gz * 16 + gx;
      base.rotation.x = -Math.PI / 2;
      base.position.set(x, 0.235, z);
      g.add(base);
      const core = new THREE.Mesh(coreGeo, colorTargets && g.children.length > 1 ? coreMat.clone() : coreMat);
      core.userData.tile = base.userData.tile;
      core.userData.weave = colorTargets;
      core.rotation.x = -Math.PI / 2;
      core.position.set(x, 0.245, z);
      g.add(core);
    }
    this.patternGroup = g;
    this.scene.add(g);
  }

  dispose() {
    this.surface?.dispose();
    this.ownership?.dispose();
    for (const a of [...this.avatars.keys()]) this.removeAvatar(a);
    releaseCraftAssets(); // 本局共用的手作贴图、材质与几何
  }
}
