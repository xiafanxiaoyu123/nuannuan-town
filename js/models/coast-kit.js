// 两个海岸模型都使用向海的局部坐标。+Z 指向陆地，+X 为观察者的右侧。
import { THREE, mat, mergeStatic } from '../core/kit.js';

export const TAU = Math.PI * 2;
const smooth = new THREE.SphereGeometry(1, 10, 7);
const small = new THREE.SphereGeometry(1, 7, 4);
const stone = new THREE.DodecahedronGeometry(1, 0);
const plank = new THREE.BoxGeometry(1, 1, 1);
const tube = new THREE.CylinderGeometry(1, 1, 1, 8);
const up = new THREE.Vector3(0, 1, 0);

function piece(geo, color, x, y, z, w, h, d) {
  const obj = new THREE.Mesh(geo, color?.isMaterial ? color : mat(color));
  obj.position.set(x, y, z);
  obj.scale.set(w, h, d);
  return obj;
}

export function oval(color, x, y, z, rx, ry, rz) {
  return piece(Math.max(rx, ry, rz) < .17 ? small : smooth, color, x, y, z, rx, ry, rz);
}

export function rock(color, x, y, z, rx, ry, rz) {
  return piece(stone, color, x, y, z, rx, ry, rz);
}

export function board(color, x, y, z, w, h, d) {
  return piece(plank, color, x, y, z, w, h, d);
}

export function rod(color, r, [x, y, z], [u, v, w]) {
  const axis = new THREE.Vector3(u - x, v - y, w - z);
  const obj = piece(tube, color, (x + u) * .5, (y + v) * .5, (z + w) * .5, r, axis.length(), r);
  obj.quaternion.setFromUnitVectors(up, axis.normalize());
  return obj;
}

export function bake(group) {
  mergeStatic(group, [], { bakeColors: true });
  return group;
}

// 近景生物保留一点海面反射的漫光，夜间也能认出喙和羽纹；不向小镇额外添加整场景光源。
export function bakeSubject(parent) {
  parent.traverse(obj => {
    const source = obj.material;
    if (!obj.isMesh || !source?.color || source.emissive?.getHex() || source.vertexColors) return;
    const tone = '#' + source.color.getHexString();
    obj.material = mat(tone, { emissive: tone, ei: .163 });
  });
  return bake(parent);
}

export function lifeRing(radius) {
  const ring = new THREE.Group(), tube = radius * .255;
  const stripe = new THREE.TorusGeometry(radius, tube, 6, 5, Math.PI / 4);
  for (let i = 0; i < 8; i++) {
    const band = new THREE.Mesh(stripe, mat(i % 2 ? '#fff7de' : '#e45645'));
    band.rotation.z = Math.PI * (i / 4 - .125);
    ring.add(band);
  }
  return ring;
}

export function fieldLamp(x, y, z, radius, light) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(rod('#264f58', radius, [0, .04, 0], [0, .105, 0]),
    rod(light, radius * .78, [0, .1, 0], [0, radius * 1.9, 0]),
    rod('#286966', radius, [0, radius * 1.9, 0], [0, radius * 2.1, 0]),
    oval('#e7aa57', 0, radius * 2.1, 0, radius * .56, radius * .47, radius * .56));
  return g;
}
