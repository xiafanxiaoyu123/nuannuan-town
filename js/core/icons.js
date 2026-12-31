// UI 图标全部由 3D 模型离屏渲染而来，保证界面与场景是同一套美术
import * as THREE from 'three';
import { Character, outfitToLook, randomNpcLook, DADA_LOOK, NONOY_LOOK, MARQUES_LOOK, GIOVANNI_LOOK, LAILA_LOOK } from '../models/character.js';
import { RESIDENT_LAYOUT } from '../live/people.js';
import { buildDecor, house, shopCafe, shopFlower, shopTailor, shopBoutique, boat } from '../models/props.js';
import { cropIcon, seedBag, FOOD_BUILD, flowerModel, coinModel, mergeModel, FISH } from '../models/items.js';
import { createAquariumFish } from '../models/aquarium-fish.js';
import { cornerPiece } from '../models/corner-pieces.js';
import { roomDiorama } from '../models/room-dioramas.js';
import { cbox, box, cyl, frustum, torus, group, mat } from './kit.js';
import { CLOTH, DEFAULT_OUTFIT } from '../data.js';
import { shopBakery, shopBistro } from '../live/props.js';
import { buildDyeItem } from '../models/dye-items.js';
import { carousel, teacups, pirateShip, ferrisWheel, balloonStall, swanLagoon, swingTower, bumperArena } from '../models/seaside-park.js';
import { sceneryMesh, dolphinCar, shellBoat } from '../models/park-builds.js';

// 原路径继续导出同一渲染函数；具体图标工厂与底层渲染器单向依赖。
import { icon, getCachedIcon } from './icon-renderer.js';
export { icon } from './icon-renderer.js';

const B = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));

// 按相机实际看到的顶点量出画面半幅：大裙摆超出默认画框时缩一点，免得裙边被切掉
function reachOf(root, { box, yaw, pitch }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const center = box.getCenter(new THREE.Vector3()), v = new THREE.Vector3();
  let reach = 0;
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    const points = o.isMesh && o.geometry.attributes.position;
    for (let i = 0; points && i < points.count; i++) {
      v.fromBufferAttribute(points, i).applyMatrix4(o.matrixWorld).sub(center);
      reach = Math.max(reach, Math.abs(v.x * cy - v.z * sy), Math.abs(v.y * cp - (v.x * sy + v.z * cy) * sp));
    }
  });
  return reach;
}

function frameBack(model, item, view) {
  // 无背饰时保留全身背影和裙脚。其余只取物件，长尾偏侧面看才不会缩成一团。
  if (item.back === 'none') {
    view.zoom = Math.min(view.zoom, 1.05 / (reachOf(model, view) + 0.02));
    return;
  }
  if (item.back === 'tail') view.yaw = Math.PI - 1.3;
  view.box = new THREE.Box3().setFromObject(model);
  const size = view.box.getSize(new THREE.Vector3());
  view.zoom = Math.max(size.x, size.y, size.z) * 0.6 / (reachOf(model, view) + 0.02);
}

export function clothIcon(id) {
  const it = CLOTH[id];
  const key = 'cloth:' + id;
  const cached = getCachedIcon(key);
  if (cached !== undefined) return cached;
  const back = { box: B(-0.75, 0.0, -0.5, 0.75, 1.75, 0.5), yaw: Math.PI - 0.3, pitch: 0.18, zoom: 1.05 };
  const dress = { box: B(-0.55, -0.1, -0.4, 0.55, 0.9, 0.4), yaw: 0.45, pitch: 0.18, zoom: 0.98 };
  const mk = () => {
    const look = outfitToLook({ [it.cat]: id });
    const model = Character.preview(look, it.cat);
    if (it.cat === 'dress') dress.zoom = Math.min(dress.zoom, 0.66 / (reachOf(model, dress) + 0.015));
    if (it.cat === 'back') frameBack(model, it, back);
    return model;
  };
  if (it.cat === 'hair') return icon(key, mk, { box: B(-0.6, 0.15, -0.5, 0.6, 1.65, 0.5), yaw: 0.5, pitch: 0.12, zoom: 1.02 });
  if (it.cat === 'acc') return icon(key, mk, { box: B(-0.6, 0.5, -0.5, 0.6, 2.0, 0.5), yaw: 0.45, pitch: 0.2, zoom: 1.0 });
  if (it.cat === 'dress') return icon(key, mk, dress);
  if (it.cat === 'shoes') return icon(key, mk, { box: B(-0.32, -0.06, -0.25, 0.32, 0.44, 0.25), yaw: 0.75, pitch: 0.35, zoom: 1.0 });
  return icon(key, mk, back);
}
export const avatarIcon = (outfit, key) => icon('avatar:' + key, () => Character.preview(outfitToLook(outfit), 'hair'),
  { box: B(-0.55, 0.62, -0.45, 0.55, 1.62, 0.45), yaw: 0.28, pitch: 0.06, zoom: 1.02 });

// 居民 / 来访角色的头像：和场景里是同一个模型
const headIcon = (key, look) => icon(key, () => Character.preview(look, 'hair'),
  { box: B(-0.55, 0.62, -0.45, 0.55, 1.62, 0.45), yaw: 0.28, pitch: 0.06, zoom: 1.02 });
const CANON_LOOKS = { dada: DADA_LOOK, nonoy: NONOY_LOOK, marques: MARQUES_LOOK, giovanni: GIOVANNI_LOOK, laila: LAILA_LOOK };
export const npcIco = (id) => (CANON_LOOKS[id] ? headIcon('npc:' + id, CANON_LOOKS[id]) : headIcon('npc:' + id, randomNpcLook(RESIDENT_LAYOUT[id]?.look || 0)));
export const pieceIcon = kind => icon('corner:' + kind, () => cornerPiece(kind), { yaw: .28, pitch: .2, zoom: 1 });
export const roomDioramaIcon = (id, overhead = false) => icon('room-set:' + id + ':' + Number(overhead),
  () => roomDiorama(id), { size: 512, pitch: overhead ? 1.35 : .60, yaw: overhead ? 0 : .48, zoom: overhead ? 1.09 : .92 });

export const decorIcon = (id) => icon('decor:' + id, () => buildDecor(id), { yaw: 0.6, pitch: 0.4, zoom: id === 'stone' || id === 'picnic' || id === 'step_moss' || id?.startsWith('rug') ? 1.22 : 1.18 });
export const cropIco = (id) => icon('crop:' + id, () => cropIcon(id), { yaw: 0.5, pitch: 0.35 });
export const seedIco = (id) => icon('seed:' + id, () => seedBag(id), { yaw: 0.35, pitch: 0.25 });
export const foodIco = (id) => icon('food:' + id, () => FOOD_BUILD[id](), { yaw: 0.5, pitch: 0.5 });
export const flowerIco = (id) => icon('flower:' + id, () => flowerModel(id), { yaw: 0.3, pitch: 0.2, box: B(-0.4, 0.2, -0.3, 0.4, 1.0, 0.3), zoom: 1.05 });
export const coinIco = () => icon('coin', () => coinModel(), { yaw: 0.35, pitch: 0.2, zoom: 0.92 });
export const houseIcon = (tier) => icon('house:' + tier, () => house(tier), { yaw: 0.6, pitch: 0.35, size: 320 });
function pierDiorama() {
  const g = group();
  g.add(box(6, 0.3, 4.6, '#8fd8ec', 0, -0.3, 0, { r: 0.12 }));
  for (let i = 0; i < 5; i++) g.add(box(1.6, 0.14, 0.62, i % 2 ? '#d9b08a' : '#cfa37c', -1.3, 0.3, -1.5 + i * 0.68, { r: 0.04 }));
  for (const z of [-1.6, 1.4]) for (const x of [-2.1, -0.5]) g.add(box(0.2, 0.9, 0.2, '#b3855f', x, -0.2, z, { r: 0.05 }));
  const b = boat();
  b.position.set(1.4, 0, 0.3);
  b.rotation.y = 0.5;
  g.add(b);
  return g;
}
function tailorIconDiorama() {
  const g = shopTailor();
  if (g.userData.spin3) {
    g.userData.spin3.position.set(1.35, 5.42, -0.15);
    g.userData.spin3.rotation.set(0.46, -0.28, 0.12);
  }
  return g;
}
const SHOP_BUILD = { cafe: shopCafe, flower: shopFlower, tailor: tailorIconDiorama, boutique: shopBoutique, fish: pierDiorama, bakery: () => shopBakery(), bistro: () => shopBistro() };
export const mergeIco = (t, lv) => icon('merge:' + t + lv, () => mergeModel(t, lv), { yaw: 0.35, pitch: 0.3 });
export function fishIco(id, specId = '') {
  const variant = ['spot', 'ribbon_f', 'legendary'].includes(specId) ? specId : '';
  const key = 'fish:' + id + (variant ? ':' + variant : '');
  return icon(key, () => createAquariumFish(id, false, variant).mesh, {
    yaw: 0.26, pitch: id === 'moon' ? 0.69 : 0.14, zoom: 1.05,
  });
}
export const shopIcon = (id) => icon('shop:' + id, () => SHOP_BUILD[id](), { yaw: 0.55, pitch: 0.36, size: 384, zoom: 1.02 });

// ————————————————— 大厅分层模式与3D地图微缩模型图标（零 Emoji 纯 3D 渲染） —————————————————
function makeHeadOnly(look, x = 0, y = 0, z = 0, ry = 0, sc = 1) {
  const root = Character.preview(look, 'hair');
  root.position.set(x, y, z);
  root.rotation.y = ry;
  if (sc !== 1) root.scale.setScalar(sc);
  return root;
}

const HD = 384; // 大厅大图标显示得大，单独高清渲染
export function uiMode3dIcon(kind, outfit = DEFAULT_OUTFIT) {
  const lookKey = outfit?.hair || 'default';
  const key = `uimode3d:${kind}:${kind === 'solo' || kind === 'multi' || kind === 'coop' ? lookKey : 'v1'}`;
  const cached = getCachedIcon(key);
  if (cached !== undefined) return cached;

  if (kind === 'solo') {
    // 单机模式：1个3D角色头模型 + 玫瑰金圆座
    return icon(key, () => {
      const g = group();
      g.add(cyl(0.56, 0.64, 0.14, '#ff7ca8', 0, 0.52, 0, { seg: 24 }));
      g.add(torus(0.58, 0.04, '#ffd76a', 0, 0.60, 0, { rx: Math.PI / 2 }));
      g.add(makeHeadOnly(outfitToLook(outfit || DEFAULT_OUTFIT), 0, 0.02, 0.04, 0));
      return g;
    }, { size: HD, box: B(-0.68, 0.5, -0.58, 0.68, 1.68, 0.58), yaw: 0.26, pitch: 0.1, zoom: 1.08 });
  }

  if (kind === 'multi') {
    // 联机模式：3个3D角色头模型并排（中央暖暖 + 左右两位伙伴）
    return icon(key, () => {
      const g = group();
      g.add(cyl(1.06, 1.15, 0.14, '#62b6ff', 0, 0.50, 0, { seg: 28 }));
      g.add(torus(1.08, 0.045, '#ffd76a', 0, 0.58, 0, { rx: Math.PI / 2 }));
      g.add(makeHeadOnly(DADA_LOOK, -0.56, -0.02, -0.14, 0.28, 0.92));
      g.add(makeHeadOnly(NONOY_LOOK, 0.56, -0.02, -0.14, -0.28, 0.92));
      g.add(makeHeadOnly(outfitToLook(outfit || DEFAULT_OUTFIT), 0, 0.06, 0.18, 0, 1.02));
      return g;
    }, { size: HD, box: B(-1.12, 0.48, -0.7, 1.12, 1.72, 0.7), yaw: 0.16, pitch: 0.12, zoom: 1.12 });
  }

  if (kind === 'coop') {
    // 双人协作/联机模式：2个3D角色头模型并排
    return icon(key, () => {
      const g = group();
      g.add(cyl(0.88, 0.96, 0.14, '#ff9a62', 0, 0.50, 0, { seg: 24 }));
      g.add(torus(0.90, 0.04, '#ffd76a', 0, 0.58, 0, { rx: Math.PI / 2 }));
      g.add(makeHeadOnly(outfitToLook(outfit || DEFAULT_OUTFIT), -0.38, 0.02, 0.08, 0.18, 0.96));
      g.add(makeHeadOnly(DADA_LOOK, 0.38, 0.02, -0.04, -0.22, 0.96));
      return g;
    }, { size: HD, box: B(-0.96, 0.48, -0.62, 0.96, 1.68, 0.62), yaw: 0.2, pitch: 0.1, zoom: 1.1 });
  }

  if (kind === 'camp') {
    // 训练营：3D红白同心靶标 + 3D画刷滚筒 + 金星训练台
    return icon(key, () => {
      const g = group();
      g.add(cyl(0.76, 0.84, 0.14, '#5ec99b', 0, 0, 0, { seg: 24 }));
      g.add(torus(0.78, 0.04, '#ffd76a', 0, 0.08, 0, { rx: Math.PI / 2 }));
      // 3D 靶标
      const target = group(-0.18, 0.58, -0.06);
      target.add(box(0.12, 0.52, 0.12, '#a67449', 0, -0.48, -0.08));
      target.add(cyl(0.44, 0.44, 0.08, '#ff5c82', 0, 0, 0, { seg: 24, rx: Math.PI / 2 }));
      target.add(cyl(0.31, 0.31, 0.09, '#ffffff', 0, 0, 0.01, { seg: 24, rx: Math.PI / 2 }));
      target.add(cyl(0.18, 0.18, 0.10, '#ff5c82', 0, 0, 0.02, { seg: 20, rx: Math.PI / 2 }));
      target.add(cyl(0.08, 0.08, 0.11, '#ffd166', 0, 0, 0.03, { seg: 16, rx: Math.PI / 2 }));
      target.rotation.y = 0.22;
      g.add(target);
      // 3D 滚筒染刷
      const roller = group(0.32, 0.42, 0.18);
      roller.add(cyl(0.14, 0.14, 0.46, '#ff7ca8', 0, 0.22, 0, { seg: 18, rz: Math.PI / 2 }));
      roller.add(cyl(0.145, 0.145, 0.16, '#ffd166', 0, 0.22, 0, { seg: 18, rz: Math.PI / 2 }));
      roller.add(cbox(0.08, 0.36, 0.08, '#8a5a36', 0, -0.02, 0, { r: 0.03 }));
      roller.rotation.set(0.2, -0.35, -0.38);
      g.add(roller);
      return g;
    }, { size: HD, yaw: 0.36, pitch: 0.26, zoom: 1.08 });
  }

  if (kind === 'challenge') {
    // 趣味挑战：3D黄金皇冠 + 巨型印章底座 + 宝石星徽
    return icon(key, () => {
      const g = group();
      g.add(cyl(0.74, 0.82, 0.16, '#9b72ff', 0, 0, 0, { seg: 24 }));
      g.add(cyl(0.56, 0.62, 0.22, '#ff6b98', 0, 0.16, 0, { seg: 20 }));
      g.add(cyl(0.46, 0.46, 0.14, '#ffd166', 0, 0.38, 0, { seg: 20 }));
      // 皇冠五尖峰
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(cbox(0.16, 0.34, 0.12, '#ffd76a', Math.cos(a) * 0.36, 0.60, Math.sin(a) * 0.36, { r: 0.04, ry: -a }));
        g.add(cbox(0.09, 0.09, 0.09, i % 2 ? '#ff4f82' : '#52d6ff', Math.cos(a) * 0.38, 0.78, Math.sin(a) * 0.38, { r: 0.04 }));
      }
      g.add(cbox(0.26, 0.26, 0.26, '#fff0a8', 0, 0.66, 0, { r: 0.08, ry: Math.PI / 4, rx: Math.PI / 4 }));
      return g;
    }, { size: HD, yaw: 0.45, pitch: 0.32, zoom: 1.08 });
  }

  if (kind === 'endless') {
    // 无尽街机：3D黄金圣杯 + 双交叉星环
    return icon(key, () => {
      const g = group();
      g.add(cyl(0.36, 0.44, 0.14, '#5a4678', 0, 0, 0, { seg: 20 }));
      g.add(cyl(0.28, 0.32, 0.08, '#ffd166', 0, 0.14, 0, { seg: 20 }));
      g.add(cyl(0.09, 0.12, 0.28, '#f5b841', 0, 0.22, 0, { seg: 16 }));
      g.add(cyl(0.38, 0.18, 0.44, '#ffd76a', 0, 0.48, 0, { seg: 22 }));
      g.add(torus(0.22, 0.045, '#f5b841', -0.28, 0.68, 0));
      g.add(torus(0.22, 0.045, '#f5b841', 0.28, 0.68, 0));
      g.add(torus(0.62, 0.038, '#ff7ca8', 0, 0.56, 0, { rx: 0.95, ry: 0.35 }));
      g.add(torus(0.62, 0.038, '#62d2ff', 0, 0.56, 0, { rx: 0.95, ry: -0.35 }));
      return g;
    }, { size: HD, yaw: 0.42, pitch: 0.28, zoom: 1.08 });
  }

  if (kind === 'book') {
    // 店长手册/玩法说明：3D立体精装金边手账书本
    return icon(key, () => {
      const g = group();
      const b = group(0, 0.44, 0);
      b.add(cbox(0.76, 0.94, 0.18, '#ff6b98', 0, 0, 0, { r: 0.05 }));
      b.add(cbox(0.70, 0.88, 0.14, '#fff9f0', 0.04, 0, 0, { r: 0.03 }));
      b.add(cbox(0.12, 0.96, 0.20, '#e04877', -0.34, 0, 0, { r: 0.04 }));
      b.add(cbox(0.32, 0.32, 0.04, '#ffd76a', 0.04, 0.08, 0.09, { r: 0.04, rz: Math.PI / 4 }));
      b.add(cbox(0.18, 0.18, 0.05, '#ffffff', 0.04, 0.08, 0.10, { r: 0.03, rz: Math.PI / 4 }));
      b.add(cbox(0.10, 0.26, 0.03, '#ffd166', 0.14, -0.52, 0.04, { r: 0.015 }));
      b.rotation.set(-0.22, 0.38, 0.12);
      g.add(b);
      return g;
    }, { size: HD, yaw: 0.25, pitch: 0.22, zoom: 1.08 });
  }

  if (kind === 'cabinet') {
    // 布料展柜：3D木质织布架 + 3卷彩色布匹
    return icon(key, () => {
      const g = group();
      g.add(box(0.92, 0.10, 0.54, '#b57c4a', 0, 0, 0, { r: 0.04 }));
      for (const sx of [-0.38, 0.38]) g.add(box(0.10, 0.78, 0.10, '#9c6638', sx, 0.10, 0, { r: 0.03 }));
      const cols = [['#ff7ca8', 0.26], ['#65c8ff', 0.48], ['#ffd166', 0.70]];
      for (const [col, y] of cols) {
        g.add(cyl(0.11, 0.11, 0.74, col, 0, y - 0.11, 0.04, { seg: 18, rz: Math.PI / 2 }));
        g.add(cyl(0.05, 0.05, 0.86, '#e6c39c', 0, y - 0.11, 0.04, { seg: 12, rz: Math.PI / 2 }));
      }
      return g;
    }, { size: HD, yaw: 0.48, pitch: 0.3, zoom: 1.06 });
  }

  // 默认 / 荣耀勋章 ('ach')
  return icon(key, () => {
    const g = group();
    g.add(cbox(0.22, 0.48, 0.06, '#ff6b98', -0.14, 0.22, -0.04, { r: 0.02, rz: 0.26 }));
    g.add(cbox(0.22, 0.48, 0.06, '#5cb8ff', 0.14, 0.22, -0.04, { r: 0.02, rz: -0.26 }));
    g.add(cyl(0.38, 0.38, 0.12, '#ffd76a', 0, 0.56, 0.02, { seg: 20, rx: Math.PI / 2 }));
    g.add(cyl(0.28, 0.28, 0.14, '#fff2b2', 0, 0.56, 0.02, { seg: 16, rx: Math.PI / 2 }));
    g.add(cbox(0.22, 0.22, 0.16, '#ff9f43', 0, 0.56, 0.03, { r: 0.04, rz: Math.PI / 4 }));
    return g;
  }, { size: HD, yaw: 0.28, pitch: 0.18, zoom: 1.08 });
}

// 奇想染坊 5 张工坊地图的 3D 微缩场景图标
// 开局加载界面的角色头像：和局内同一套外观。npc 有值时是居民。
export function dyeRoster3dIcon(outfit, npc, fabric) {
  const worn = { ...DEFAULT_OUTFIT };
  for (const cat of Object.keys(worn)) if (CLOTH[outfit?.[cat]]?.cat === cat) worn[cat] = outfit[cat];
  const key = 'dyeroster:' + (npc != null ? 'npc' + npc : Object.values(worn).join('|') + (fabric ? '|' + fabric : ''));
  const cached = getCachedIcon(key);
  if (cached !== undefined) return cached;
  return icon(key, () => new Character(npc != null ? randomNpcLook(npc) : outfitToLook(worn, { fabricThumb: fabric })).root,
    { size: 256, box: B(-0.72, 0, -0.55, 0.72, 1.75, 0.55), yaw: 0.28, pitch: 0.06, zoom: 1.02 });
}

export function dyeItem3dIcon(kind) {
  return icon('dyeitem3d:' + kind, () => buildDyeItem(kind), { size: 192, yaw: 0.5, pitch: 0.22, zoom: 1.12 });
}

export function dyeMap3dIcon(theme) {
  const key = 'dyemap3d:' + theme;
  const cached = getCachedIcon(key);
  if (cached !== undefined) return cached;
  return icon(key, () => {
    const g = group();
    if (theme === 'canyon') {
      // 拉链大峡谷：两侧布岸 + 裂谷 + 黄铜拉链齿 + 中央拉链头便桥
      g.add(box(1.2, 0.16, 0.38, '#ffe6ee', 0, 0.14, -0.36, { r: 0.05 }));
      g.add(box(1.2, 0.16, 0.38, '#e3f4ff', 0, 0.14, 0.36, { r: 0.05 }));
      g.add(box(1.18, 0.08, 0.38, '#52453e', 0, 0.04, 0, { r: 0.02 }));
      for (let i = -2; i <= 2; i++) {
        g.add(cbox(0.11, 0.08, 0.12, '#f0be49', i * 0.22, 0.22, -0.16, { r: 0.02 }));
        g.add(cbox(0.11, 0.08, 0.12, '#f0be49', i * 0.22 + 0.06, 0.22, 0.16, { r: 0.02 }));
      }
      g.add(cbox(0.36, 0.16, 0.52, '#ffd76a', 0, 0.26, 0, { r: 0.06 }));
      g.add(torus(0.14, 0.04, '#e09f2d', 0, 0.42, 0.06, { rx: 0.4 }));
      return g;
    }
    if (theme === 'turntable') {
      // 旋转百褶舞台：八瓣百褶花盘 + 中央金线轴
      g.add(cyl(0.68, 0.72, 0.12, '#fff0f6', 0, 0, 0, { seg: 24 }));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.add(cbox(0.28, 0.12, 0.46, i % 2 ? '#ff7aa8' : '#ffc2d9', Math.cos(a) * 0.32, 0.16, Math.sin(a) * 0.32, { r: 0.05, ry: -a, rx: 0.18 }));
      }
      g.add(cyl(0.22, 0.22, 0.32, '#ffd166', 0, 0.16, 0, { seg: 18 }));
      g.add(cyl(0.18, 0.18, 0.22, '#ff4d88', 0, 0.21, 0, { seg: 18 }));
      return g;
    }
    if (theme === 'zipline') {
      // 毛线滑索阁楼：双木线轴高塔 + 荧光双滑索 + 伴飞木梭
      g.add(box(1.2, 0.10, 0.86, '#f6efe8', 0, 0, 0, { r: 0.04 }));
      for (const [sx, col] of [[-0.42, '#ff7aa8'], [0.42, '#5ad2ff']]) {
        g.add(cyl(0.20, 0.20, 0.48, col, sx, 0.10, 0, { seg: 16 }));
        g.add(cyl(0.25, 0.25, 0.07, '#b57c4a', sx, 0.08, 0, { seg: 16 }));
        g.add(cyl(0.25, 0.25, 0.07, '#b57c4a', sx, 0.54, 0, { seg: 16 }));
      }
      g.add(cbox(0.92, 0.045, 0.045, '#ff6b9d', 0, 0.56, -0.08, { r: 0.02 }));
      g.add(cbox(0.92, 0.045, 0.045, '#48c8ff', 0, 0.56, 0.08, { r: 0.02 }));
      g.add(cbox(0.24, 0.14, 0.18, '#ffd166', 0, 0.62, 0, { r: 0.05 }));
      return g;
    }
    if (theme === 'ribbon') {
      // 蒸汽传送工坊：南北双色传送带 + 复古蒸汽熨斗 + 白蒸汽团
      g.add(box(1.16, 0.12, 0.32, '#68c8ff', 0, 0.04, -0.24, { r: 0.04 }));
      g.add(box(1.16, 0.12, 0.32, '#ff9478', 0, 0.04, 0.24, { r: 0.04 }));
      // 3D 蒸汽熨斗
      const iron = group(0, 0.18, 0);
      iron.add(cbox(0.56, 0.14, 0.36, '#e8b84b', 0, 0.06, 0, { r: 0.05 }));
      iron.add(cbox(0.46, 0.18, 0.30, '#ff6b8b', 0.02, 0.20, 0, { r: 0.06 }));
      iron.add(torus(0.16, 0.045, '#7a4e2d', 0.02, 0.34, 0));
      g.add(iron);
      for (const [x, y, z, s] of [[-0.36, 0.34, 0.12, 0.14], [-0.48, 0.44, -0.06, 0.18], [0.38, 0.36, -0.1, 0.15]]) {
        g.add(cbox(s, s, s, '#ffffff', x, y, z, { r: s * 0.45 }));
      }
      return g;
    }
    // 海绵魔术贴迷宫：双色多孔吸水海绵 + 魔术贴毛毡墙
    g.add(box(1.16, 0.10, 0.88, '#f5eee6', 0, 0, 0, { r: 0.04 }));
    g.add(cbox(0.48, 0.30, 0.38, '#ffd859', -0.24, 0.24, 0.14, { r: 0.08 }));
    g.add(cbox(0.46, 0.34, 0.38, '#ff7ca8', 0.26, 0.26, -0.12, { r: 0.08 }));
    g.add(cbox(0.12, 0.48, 0.56, '#8c6bff', 0, 0.32, 0, { r: 0.04, ry: 0.45 }));
    return g;
  }, { size: HD, yaw: 0.52, pitch: 0.42, zoom: 1.08 });
}

// 奇想印花 9 种图案的 3D 模型图标
export function pattern3dIcon(patId) {
  const key = 'pat3d:' + patId;
  const cached = getCachedIcon(key);
  if (cached !== undefined) return cached;
  if (patId === 'flower') return flowerIco('rose');
  if (patId === 'cat') return npcIco('dada');
  if (patId === 'house') return houseIcon(1);
  return icon(key, () => {
    const g = group();
    if (patId === 'star') {
      g.add(cbox(0.56, 0.56, 0.16, '#ffd76a', 0, 0.42, 0, { r: 0.08, rz: Math.PI / 4 }));
      g.add(cbox(0.56, 0.56, 0.16, '#ffbe3d', 0, 0.42, 0, { r: 0.08 }));
      return g;
    }
    if (patId === 'lantern') {
      g.add(cyl(0.18, 0.18, 0.08, '#ffd166', 0, 0.68, 0, { seg: 16 }));
      g.add(cbox(0.52, 0.54, 0.52, '#ff5268', 0, 0.40, 0, { r: 0.22 }));
      g.add(cyl(0.16, 0.16, 0.08, '#ffd166', 0, 0.10, 0, { seg: 16 }));
      return g;
    }
    if (patId === 'moon') {
      g.add(torus(0.32, 0.12, '#ffd76a', 0, 0.42, 0));
      g.add(cbox(0.24, 0.24, 0.12, '#5cb8ff', 0.18, 0.52, 0.06, { r: 0.06, rz: Math.PI / 4 }));
      return g;
    }
    if (patId === 'gift') {
      g.add(box(0.56, 0.48, 0.56, '#ff6b98', 0, 0.08, 0, { r: 0.06 }));
      g.add(box(0.60, 0.12, 0.60, '#ff85ad', 0, 0.50, 0, { r: 0.04 }));
      g.add(box(0.62, 0.56, 0.12, '#ffd76a', 0, 0.08, 0, { r: 0.02 }));
      g.add(box(0.12, 0.56, 0.62, '#ffd76a', 0, 0.08, 0, { r: 0.02 }));
      return g;
    }
    if (patId === 'wave') {
      for (let i = 0; i < 3; i++) {
        g.add(cbox(0.72, 0.16 + i * 0.06, 0.18, i === 0 ? '#8ae2ff' : i === 1 ? '#4db8ff' : '#2b8ae0', 0, 0.18 + i * 0.12, (1 - i) * 0.18, { r: 0.07 }));
      }
      return g;
    }
    // windmill
    g.add(box(0.10, 0.62, 0.10, '#c48f5a', 0, 0, -0.06, { r: 0.03 }));
    const cols = ['#ff6b98', '#ffd166', '#5ad2ff', '#6be098'];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      g.add(cbox(0.34, 0.14, 0.06, cols[i], Math.cos(a) * 0.18, 0.52 + Math.sin(a) * 0.18, 0.04, { r: 0.03, rz: a }));
    }
    return g;
  }, { size: HD, yaw: 0.35, pitch: 0.25, zoom: 1.08 });
}

// 六大店铺 1~12 关每张地图的专属 3D 微缩模型图标（彻底替代 Emoji）
// 游乐园选项目卡片：直接渲染设施本体。
const PARK_RIDE_MODELS = { carousel, teacup: teacups, pirate: pirateShip, ferris: ferrisWheel, balloon: balloonStall, swan: swanLagoon, swing: swingTower, bumper: bumperArena, coaster: dolphinCar, flume: shellBoat };
export const parkRideIcon = (id) => icon('park:' + id, () => PARK_RIDE_MODELS[id](), { yaw: 0.55, pitch: 0.32 });
export const sceneryIcon = (id) => icon('scenery:' + id, () => sceneryMesh(id), { yaw: 0.55, pitch: 0.32 });

export function shopStage3dIcon(shopId, stage) {
  const n = Math.max(1, Math.min(12, Number(stage) || 1));
  const key = `shopstage3d:${shopId}:${n}`;
  const cached = getCachedIcon(key);
  if (cached !== undefined) return cached;

  // 悠然钓场：1~12关直接用12种3D鱼类与渔场模型
  if (shopId === 'fish') {
    const f = FISH[(n - 1) % FISH.length];
    return f ? fishIco(f.id) : shopIcon('fish');
  }
  // 花语小筑：1~12关使用3D花束/花篮与温室模型
  if (shopId === 'flower') {
    const types = ['rose', 'tulip', 'sunflower', 'daisy', 'lavender', 'bluebell'];
    const t = types[(n - 1) % types.length];
    const lv = Math.min(5, 1 + Math.floor((n - 1) / 2.2));
    return mergeIco(t, lv);
  }
  // 甜心咖啡屋：使用3D饮品甜点与吧台器具模型
  if (shopId === 'cafe') {
    const foods = ['coffee', 'tea', 'sundae', 'cake', 'donut', 'macaron'];
    if (n <= 6) return foodIco(foods[n - 1]);
    return icon(key, () => {
      const g = FOOD_BUILD[foods[(n - 1) % foods.length]]();
      g.add(torus(0.42, 0.035, n >= 10 ? '#ffd76a' : '#ff8fb1', 0, 0.04, 0, { rx: Math.PI / 2 }));
      return g;
    }, { yaw: 0.45 + n * 0.12, pitch: 0.42, zoom: 1.08 });
  }
  // 麦香面包房：3D麦穗、石窑、羊角包、丹麦酥、皇家蛋糕模型
  if (shopId === 'bakery') {
    const crops = ['wheat', 'strawberry', 'apple', 'peach', 'lemon', 'blueberry'];
    if (n === 1) return cropIco('wheat');
    if (n % 2 === 0 && n <= 10) return foodIco(['donut', 'cake', 'macaron', 'coffee', 'sundae'][(n / 2 - 1) % 5]);
    return cropIco(crops[(n - 1) % crops.length]);
  }
  // 星梦裁缝铺：3D高定礼服/发型/配饰/皇冠人台模型
  if (shopId === 'tailor') {
    const clothIds = Object.keys(CLOTH);
    const pickId = clothIds[(n * 3) % clothIds.length] || clothIds[0];
    return clothIcon(pickId);
  }
  // 奇妙料理屋（胡闹厨房）：1~12关专属3D厨房机关与料理微缩模型
  return icon(key, () => {
    const g = group();
    const palettes = [
      ['#ff7668', '#ffd166'], ['#e8a86b', '#8cd99b'], ['#65d2eb', '#ffffff'], ['#8be0ff', '#d8f6ff'],
      ['#ffb84d', '#687588'], ['#5cb8ff', '#d49b6a'], ['#ff5747', '#ffd166'], ['#ff944d', '#9b6b43'],
      ['#9b72ff', '#5ad2ff'], ['#ffd76a', '#ff5c82'], ['#ff7ca8', '#68d89b'], ['#ffd166', '#5cb8ff'],
    ];
    const [c1, c2] = palettes[(n - 1) % palettes.length];
    // 地面方砖底座
    g.add(box(0.92, 0.12, 0.92, c2, 0, 0, 0, { r: 0.05 }));
    if (n === 1 || n === 2) {
      // 砧板 + 番茄 + 汤锅
      g.add(box(0.46, 0.28, 0.46, '#c98d5b', -0.16, 0.12, 0.08, { r: 0.04 }));
      g.add(cbox(0.22, 0.20, 0.22, '#ff4d4d', -0.16, 0.50, 0.08, { r: 0.08 }));
      g.add(cyl(0.22, 0.20, 0.28, c1, 0.20, 0.12, -0.08, { seg: 18 }));
    } else if (n === 3 || n === 4) {
      // 水槽 / 冰晶滑道
      g.add(box(0.68, 0.36, 0.56, c1, 0, 0.12, 0, { r: 0.08 }));
      g.add(cbox(0.32, 0.32, 0.32, '#ffffff', 0, 0.58, 0, { r: 0.08, ry: Math.PI / 4, rx: 0.3 }));
    } else if (n === 5 || n === 11) {
      // 传送带 / 回转寿司环岛
      g.add(torus(0.34, 0.10, c1, 0, 0.24, 0, { rx: Math.PI / 2 }));
      g.add(cyl(0.18, 0.16, 0.10, '#ffffff', 0, 0.32, 0, { seg: 16 }));
      g.add(cbox(0.18, 0.12, 0.12, '#ff6b57', 0, 0.44, 0, { r: 0.04 }));
    } else if (n === 7) {
      // 烈焰灶台 + 灭火器
      g.add(box(0.48, 0.34, 0.48, '#555b66', -0.14, 0.12, 0, { r: 0.04 }));
      g.add(cbox(0.26, 0.38, 0.26, '#ff6238', -0.14, 0.62, 0, { r: 0.09, ry: 0.4 }));
      g.add(cyl(0.12, 0.12, 0.38, '#e63946', 0.24, 0.12, 0.10, { seg: 14 }));
    } else if (n === 9) {
      // 双境传送门
      g.add(torus(0.24, 0.055, '#5ad2ff', -0.20, 0.42, 0));
      g.add(torus(0.24, 0.055, '#ffd166', 0.20, 0.42, 0));
    } else {
      // 星厨金钟罩 / 移动甲板 / 双子浮桥
      g.add(cyl(0.36, 0.40, 0.08, '#ffffff', 0, 0.14, 0, { seg: 20 }));
      g.add(cyl(0.10, 0.32, 0.28, c1, 0, 0.22, 0, { seg: 20 }));
      g.add(cbox(0.14, 0.14, 0.14, '#ffd76a', 0, 0.54, 0, { r: 0.06 }));
    }
    return g;
  }, { yaw: 0.52, pitch: 0.38, zoom: 1.08 });
}
