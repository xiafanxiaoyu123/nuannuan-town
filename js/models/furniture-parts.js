// 家具共用的小零件：旧家具、风格套装和新家具都从这里取收脚、拉手、叶片和花，看上去才是一套。
import { THREE, cbox, cyl, sph, group, mat } from '../core/kit.js';

export const TONE = Object.freeze({
  white: '#ffffff', cream: '#fff6ea', blush: '#ffd0de', pink: '#ffb3cb', rose: '#ff9fbd',
  mint: '#cdeadb', mintDeep: '#9fd3bd', sky: '#cfe6fb', skyDeep: '#9cc8ec', lilac: '#d9ccf7', lilacDeep: '#b9a4f2',
  butter: '#ffe9a8', gold: '#e7c676', wood: '#d2a67e', woodDark: '#b3855f',
  leaf: '#8fd694', leafLight: '#b3e6ab', leafDark: '#72c58a', ink: '#4a3d4c',
});
export const ns = Object.freeze({ cast: false, receive: false });

// 四条向下收细的圆腿
export function legs(g, x, z, height, color = TONE.wood, r = 0.045, y = 0) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(r, r * 0.68, height, color, sx * x, y, sz * z));
}

export const knob = (x, y, z, r = 0.032, color = TONE.gold) => sph(r, color, x, y, z, ns);

// 压扁的球当花瓣和叶片：轮廓圆润，也不用另写几何
function petal(r, color, x, y, z, sx, sy, sz) {
  const m = sph(r, color, x, y, z, ns);
  m.scale.set(sx, sy, sz);
  return m;
}

// 朝上的小花；要贴在竖面上时由调用方转 rotation.x
export function flower(size, color, center, x = 0, y = 0, z = 0, petals = 5) {
  const g = group(x, y, z);
  for (let i = 0; i < petals; i++) {
    const a = i / petals * Math.PI * 2;
    g.add(petal(size * 0.5, color, Math.sin(a) * size * 0.56, 0, Math.cos(a) * size * 0.56, 1, 0.42, 1));
  }
  g.add(petal(size * 0.36, center, 0, size * 0.12, 0, 1, 0.7, 1));
  return g;
}

// 叶片：从根部朝 angle 方向伸出去，lift 是向上翘的角度
export function leaf(length, width, color, x, y, z, angle = 0, lift = 0.4) {
  const g = group(x, y, z);
  g.rotation.order = 'YXZ';
  g.rotation.set(-lift, angle, 0);
  g.add(petal(0.1, color, 0, 0, length / 2, width / 0.2, 0.14, length / 0.2));
  return g;
}

// 一小束花，长短错落
export function bouquet(x, y, z, colors, scale = 1) {
  const g = group(x, y, z);
  colors.forEach((color, i) => {
    const a = i / colors.length * Math.PI * 2 + 0.4, r = colors.length > 1 ? 0.075 : 0, height = 0.2 + (i % 3) * 0.05;
    g.add(cyl(0.012, 0.012, height, TONE.leafDark, Math.sin(a) * r * 0.6, 0, Math.cos(a) * r * 0.6, ns));
    const head = flower(0.085, color, TONE.butter, Math.sin(a) * r, height, Math.cos(a) * r);
    head.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    g.add(head, leaf(0.13, 0.055, TONE.leaf, Math.sin(a) * r * 0.5, height * 0.45, Math.cos(a) * r * 0.5, a, 0.5));
  });
  g.scale.setScalar(scale);
  return g;
}

// 花瓶里可选的花色与插花：家具本体和换花都走这一份
export const VASE_TONES = Object.freeze({
  daisy: ['#ffffff', '#ffd34e'],
  tulip: ['#ff8fb1', '#ff5d88'],
  lavender: ['#b9a4f2', '#957be3'],
  rose: ['#f2546b', '#ffd6e2'],
  sunflower: ['#ffd24f', '#7a4d2b'],
  moonflower: ['#d9f2ff', '#ffe27a'],
  strawberry: ['#ff6b81', '#a8e380'],
  wreath: ['#ff9fbd', '#ffe27a'],
});
export function vaseBouquet(kind = 'rose', kind2 = '') {
  const [c1, c2] = VASE_TONES[kind] || VASE_TONES.rose;
  // 向日葵和雏菊配色里的第二色是花心；其余是另一种花瓣色，花心用奶黄
  const eyed = kind === 'sunflower' || kind === 'daisy';
  const eye = eyed ? c2 : TONE.butter;
  const second = kind2 && VASE_TONES[kind2] ? VASE_TONES[kind2][0] : eyed ? c1 : c2;
  const g = group();
  for (const [dx, dz, height, color, tilt] of [[-0.11, 0.02, 0.55, c1, 0.55], [0.11, -0.03, 0.62, second, -0.5], [0, 0.1, 0.48, c1, 0.05]]) {
    g.add(cyl(0.012, 0.014, height, TONE.leafDark, dx * 0.55, 0, dz * 0.55, ns));
    const head = flower(0.105, color, color === eye ? TONE.gold : eye, dx, height + 0.02, dz, 6);
    head.rotation.set(0.75, 0, tilt);
    g.add(head, leaf(0.14, 0.06, TONE.leaf, dx * 0.4, height * 0.6, dz * 0.4, dx * 22, 0.6));
  }
  return g;
}

// 爱心：两片圆饼加一块方饼，正面朝 +z
export function heart(size, color, x, y, z, depth = size * 0.3) {
  const g = group(x, y, z), half = size * 0.177;
  for (const side of [-1, 1]) {
    const lobe = cyl(size * 0.25, size * 0.25, depth, color, 0, 0, 0, { rx: Math.PI / 2, ...ns });
    lobe.position.set(side * half, half, 0);
    g.add(lobe);
  }
  g.add(cbox(size * 0.5, size * 0.5, depth, color, 0, 0, 0, { r: size * 0.05, rz: Math.PI / 4, ...ns }));
  return g;
}

// 任意平面轮廓拉出厚度后放平：钢琴、贝壳这类圆角方块拼不出来的外形。轮廓的 +y 对应 -z
export function plate(outline, height, color, x = 0, y = 0, z = 0, bevel = 0.02) {
  const shape = new THREE.Shape();
  outline(shape);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  geometry.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geometry, color?.isMaterial ? color : mat(color));
  m.position.set(x, y + bevel, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
