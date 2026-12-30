// 圆角方块拼不出来的软轮廓：衣裙和家具都会用到的花瓣片、星星、月牙、草莓与纱灯。衣裙专用的在 clothing-shapes.js。
// 几何按尺寸缓存并标 shared，换装销毁角色时不会误删别人正在用的那份。
import { THREE, cbox, cyl, frustum, group, mat, sph, torus } from '../core/kit.js';

const ns = { cast: false, receive: false };
const cache = new Map();
export function cached(key, build) {
  if (!cache.has(key)) {
    const geometry = build();
    geometry.userData.shared = true;
    cache.set(key, geometry);
  }
  return cache.get(key);
}
export const solid = (geometry, color) => new THREE.Mesh(geometry, color?.isMaterial ? color : mat(color));
export const extrude = (shape, depth, bevel, curveSegments = 8) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments }).translate(0, 0, -depth / 2);

// 圆头花瓣：根部在原点，朝 -y 伸出，下缘按 curl 往 +z 卷。裙瓣、羽毛和花伞都用它
export function petalBlade(width, length, curl, color) {
  return solid(cached(`petal|${width}|${length}|${curl}`, () => {
    const shape = new THREE.Shape(), w = width / 2;
    shape.moveTo(-w * 0.7, 0);
    shape.bezierCurveTo(-w * 1.05, -length * 0.35, -w * 1.1, -length * 0.8, -w * 0.42, -length * 0.93);
    shape.quadraticCurveTo(0, -length * 1.04, w * 0.42, -length * 0.93);
    shape.bezierCurveTo(w * 1.1, -length * 0.8, w * 1.05, -length * 0.35, w * 0.7, 0);
    const geometry = extrude(shape, 0.012, 0.009, 6), position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) position.setZ(i, position.getZ(i) + curl * (position.getY(i) / length) ** 2);
    geometry.computeVertexNormals();
    return geometry;
  }), color);
}

export function star(size, color) {
  return solid(cached(`star|${size}`, () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5, r = i % 2 ? size * 0.5 : size;
      shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
    }
    shape.closePath();
    return extrude(shape, size * 0.24, size * 0.13);
  }), color);
}

// 五瓣小花的花面，朝 +z；一朵只有一个网格，撒满裙面也不费
export function posy(size, color) {
  return solid(cached(`posy|${size}`, () => {
    const shape = new THREE.Shape(), steps = 20;
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * Math.PI * 2, r = size * (0.62 + 0.38 * Math.abs(Math.cos(a * 2.5)) ** 0.7);
      shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
    }
    return extrude(shape, size * 0.12, size * 0.09);
  }), color);
}

// 月牙：开口朝 +x；inner / shift 是内弧半径和偏移占外弧半径的比例，越大月牙越浅
export function crescent(radius, thick, color, innerRatio = 0.8, shiftRatio = 0.42) {
  return solid(cached(`moon|${radius}|${thick}|${innerRatio}|${shiftRatio}`, () => {
    const shape = new THREE.Shape(), inner = radius * innerRatio, shift = radius * shiftRatio;
    const tip = Math.acos((radius ** 2 + shift ** 2 - inner ** 2) / (2 * radius * shift)), tipInner = Math.atan2(radius * Math.sin(tip), radius * Math.cos(tip) - shift);
    shape.absarc(0, 0, radius, tip, Math.PI * 2 - tip, false);
    shape.absarc(shift, 0, inner, -tipInner, tipInner, true);
    return extrude(shape, thick, Math.min(thick * 0.4, radius * 0.05), 18);
  }), color);
}

// 细条和小菱片：窄到看不出倒角，用整块方片省面
const UNIT = cached('unit', () => new THREE.BoxGeometry(1, 1, 1));
export function slat(w, h, d, color, x = 0, y = 0, z = 0) {
  const mesh = solid(UNIT, color);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  return mesh;
}

const squash = (mesh, y) => { mesh.scale.y = y; return mesh; };
// 草莓蒂：一片五角小叶，平放在果肩上
function calyx(size, color, y) {
  const m = star(size, color);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}
// 草莓：尖端朝下；小颗的籽看不清，只有大颗才点
export function berry(size, color = '#f0647c') {
  const g = group();
  g.add(cyl(size * 0.5, size * 0.2, size * 0.86, color, 0, -size * 0.5, 0), squash(sph(size * 0.5, color, 0, size * 0.34, 0, { seg: size > 0.2 ? 22 : 10, ...ns }), 0.5));
  g.add(calyx(size * 0.62, '#8fd694', size * 0.52));
  if (size > 0.1) for (const [x, y] of [[-0.2, 0.2], [0.2, 0.2], [0, 0.02], [-0.16, -0.18], [0.16, -0.18]]) g.add(cbox(size * 0.07, size * 0.1, size * 0.05, '#ffe9a8', x * size, y * size, size * (0.44 + y * 0.32), ns));
  return g;
}

// 圆纱灯：上下木盖、竖骨和流苏，挂点在顶端
export function lantern(r, color, tassel = '#f2a65a') {
  const g = group();
  g.add(squash(sph(r, color?.isMaterial ? color : mat(color, { rough: 0.3, emissive: color, ei: 0.55 }), 0, -r * 1.05, 0, ns), 0.86));
  g.add(cyl(r * 0.42, r * 0.5, r * 0.18, '#d9a066', 0, -r * 0.3, 0, ns), cyl(r * 0.5, r * 0.42, r * 0.18, '#d9a066', 0, -r * 1.98, 0, ns));
  const ribs = r < 0.16 ? 2 : 3;
  for (let i = 0; i < ribs; i++) {
    const rib = torus(r * 0.99, r * 0.03, '#fff0cf', 0, -r * 1.05, 0, ns);
    rib.scale.y = 0.86;
    rib.rotation.y = (i + 0.5) * Math.PI / ribs;
    g.add(rib);
  }
  g.add(cbox(r * 0.07, r * 0.5, r * 0.07, tassel, 0, -r * 2.2, 0, ns), frustum(r * 0.12, r * 0.32, r * 0.7, tassel, 0, -r * 3, 0, ns));
  return g;
}
