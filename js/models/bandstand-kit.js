// 音乐盒的珐琅、黄铜与彩木零件。每道铰链下的静止部分各烘成一组。
import { THREE, cyl, mat, mergeStatic } from '../core/kit.js';

export const PAINT = Object.freeze({
  ink: '#213451', sea: '#207477', mint: '#67c9b7', pale: '#bceadd',
  cocoa: '#773f46', cedar: '#a5553f', maple: '#eea66c', gold: '#efa83c', lemon: '#ffe28b',
  red: '#a0314c', coral: '#e4515e', pink: '#ff9c9e', cream: '#fff4d6', white: '#fffbed',
});
const dot = new THREE.SphereGeometry(1, 12, 8);
const up = new THREE.Vector3(0, 1, 0);

export function bead(color, x, y, z, rx, ry = rx, rz = rx, tilt = 0) {
  const mesh = new THREE.Mesh(dot, mat(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(rx, ry, rz);
  mesh.rotation.z = tilt;
  return mesh;
}

export function rod(color, radius, a, b) {
  const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b);
  const pipe = cyl(radius, radius, u.distanceTo(v), color, 0, 0, 0, { seg: 8 });
  pipe.position.lerpVectors(u, v, .5);
  pipe.quaternion.setFromUnitVectors(up, v.sub(u).normalize());
  return pipe;
}

export function curve(color, radius, pts) {
  const spline = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(spline, pts.length * 3, radius, 7, false), mat(color));
}

export function cutout(shape, color, x, y, z, depth = .044, bevel = .009) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel,
    curveSegments: 8, bevelSegments: 1,
  });
  const mesh = new THREE.Mesh(g, mat(color));
  mesh.position.set(x, y, z);
  return mesh;
}

export function star(color, x, y, z, radius, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 2 * points; i++) {
    const a = i * Math.PI / points, r = i % 2 ? radius * .5 : radius;
    const u = Math.sin(a) * r, v = Math.cos(a) * r;
    if (i) shape.lineTo(u, v);
    else shape.moveTo(u, v);
  }
  shape.closePath();
  return cutout(shape, color, x, y, z, .031, .004);
}

export function fuse(root, name, cast = false) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = cast;
    o.receiveShadow = true;
  });
  mergeStatic(root, [], { bakeColors: true });
  if (name) root.name = name;
  return root;
}
