// 只有衣裙头饰用到的软轮廓：蝶翼、玫瑰、伞盖、荷叶边与蝴蝶结。
import { THREE, cbox, group, mat, sph } from '../core/kit.js';
import { cached, extrude, solid } from './soft-shapes.js';

const ns = { cast: false, receive: false };

// 蝶翼右半边的一片，翼根在原点；upper 是上翅，否则是带小尾突的下翅。左边由调用方传负的 side
export function butterflyWing(size, side, upper, color) {
  const mesh = solid(cached(`wing|${size}|${side}|${upper}`, () => {
    const shape = new THREE.Shape(), x = v => v * size * side, y = v => v * size;
    shape.moveTo(0, 0);
    if (upper) {
      shape.bezierCurveTo(x(0.1), y(0.45), x(0.45), y(0.98), x(0.86), y(0.96));
      shape.bezierCurveTo(x(1.12), y(0.94), x(1.02), y(0.52), x(0.84), y(0.3));
      shape.bezierCurveTo(x(0.66), y(0.08), x(0.3), y(-0.02), 0, 0);
    } else {
      shape.bezierCurveTo(x(0.3), y(0.08), x(0.7), y(0), x(0.74), y(-0.28));
      shape.bezierCurveTo(x(0.76), y(-0.52), x(0.56), y(-0.6), x(0.47), y(-0.78));
      shape.bezierCurveTo(x(0.36), y(-0.62), x(0.1), y(-0.4), 0, 0);
    }
    return extrude(shape, 0.01, Math.min(0.012, size * 0.05), 7);
  }), color);
  return mesh;
}

// 玫瑰：外圈五瓣，中间收成一团
export function rose(size, color, core, x, y, z, turn = 0) {
  const g = group(x, y, z), outer = color?.isMaterial ? color : mat(color, { rough: 0.42 });
  for (let i = 0; i < 5; i++) {
    const a = turn + i / 5 * Math.PI * 2, petal = sph(size * 0.3, outer, Math.sin(a) * size * 0.3, 0, Math.cos(a) * size * 0.3, { seg: 8, ...ns });
    petal.scale.y = 0.72;
    g.add(petal);
  }
  g.add(sph(size * 0.26, core, 0, size * 0.16, 0, { seg: 8, ...ns }));
  return g;
}

// 伞盖：只有上半个扁球，帽檐在 y = 0；底下露出来的空当由帽里挡住
export function capDome(radius, height, color) {
  return solid(cached(`dome|${radius}|${height}`, () => {
    const profile = [[0, 1], [0.3, 0.97], [0.56, 0.86], [0.78, 0.66], [0.93, 0.38], [1, 0.1], [0.98, -0.04], [0.9, -0.08]];
    return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * radius, y * height)).reverse(), 30);
  }), color);
}

// 一整圈荷叶边：从 y = 0 垂到 -drop，越往下摆得越开
export function frillRing(radius, drop, waves, color) {
  return solid(cached(`frill|${radius}|${drop}|${waves}`, () => {
    const wall = [[-0.02, 0], [0.012, 0], [0.05, -drop], [0.02, -drop - 0.012], [-0.012, -drop], [-0.02, 0]];
    const geometry = new THREE.LatheGeometry(wall.map(([r, y]) => new THREE.Vector2(radius + r, y)).reverse(), waves * 5), position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i), k = 1 + Math.sin(Math.atan2(x, z) * waves) * 0.055 * Math.max(0, -position.getY(i) / drop);
      position.setX(i, x * k);
      position.setZ(i, z * k);
    }
    geometry.computeVertexNormals();
    return geometry;
  }), color);
}

// 蝴蝶结：两片圆角翅膀加中间的结
export function bowPair(c, w = 0.22, hgt = 0.18, d = 0.1, knot = '#ffffff') {
  const b = group();
  const bm = typeof c === 'string' ? mat(c, { rough: 0.36, metal: 0.06 }) : c;
  const km = typeof knot === 'string' ? mat(knot, { rough: 0.32, metal: 0.08 }) : knot;
  b.add(cbox(w, hgt, d, bm, -w * 0.54, 0, d * 0.06, { r: hgt * 0.28, rz: 0.32, ry: -0.18, rx: 0.06 }));
  b.add(cbox(w, hgt, d, bm, w * 0.54, 0, d * 0.06, { r: hgt * 0.28, rz: -0.32, ry: 0.18, rx: 0.06 }));
  for (const sx of [-1, 1]) {
    b.add(cbox(w * 0.76, hgt * 0.42, d * 1.04, bm, sx * w * 0.46, 0, d * 0.1, { r: hgt * 0.15, rz: -sx * 0.2, ry: sx * 0.18 }));
  }
  b.add(cbox(w * 0.46, hgt * 0.68, d * 1.22, km, 0, 0, d * 0.12, { r: hgt * 0.22 }));
  return b;
}
