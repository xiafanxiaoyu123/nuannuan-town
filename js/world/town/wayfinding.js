// 以实际行走的折线为准，花瓣固定在地面，到达、换区或手动接管即消失。
import { THREE, mat } from '../../core/kit.js';
import { PIER, sdIsland } from './layout.js';

const SPACING = .85, LIMIT = 16;

export function installWayfinding(town) {
  const petals = new THREE.InstancedMesh(petalGeometry(), mat('#ffffff', {
    vertexColors: true, emissive: '#ffd3b0', ei: .16,
  }), LIMIT);
  petals.name = 'town-walk-petals';
  petals.userData.noMerge = true;
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  petals.frustumCulled = false;
  petals.visible = false;
  petals.raycast = () => {};
  town.scene.add(petals);
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const matrix = new THREE.Matrix4();
  town.ticks.push((time) => {
    const route = town.moveTo;
    petals.visible = false;
    if (!route || !town.active || town.zone !== 'town' || town.frozen || town.photoOn || town.decor.active || route.stuck > .18) return;
    petals.count = stampRoute(town, route, petals, matrix, motion?.matches ? 0 : time);
    if (!petals.count) return;
    petals.visible = true;
    petals.instanceMatrix.needsUpdate = true;
  });
}

function routeLength(start, route) {
  let d = 0, a = start;
  for (let i = 0; i < (route.path?.length || 0); i++) {
    const b = route.path[i];
    d += Math.hypot(b.x - a.x, b.z - a.z);
    a = b;
  }
  return d + Math.hypot(route.x - a.x, route.z - a.z);
}

function stampRoute(town, route, mesh, matrix, time) {
  const end = routeLength(town.pos, route) - (route.stop || .15);
  if (!(end > 1.05)) return 0;
  let next = 1.05 + (end - 1.05) % SPACING;
  let a = town.pos, passed = 0, count = 0;
  const n = route.path?.length || 0;
  for (let i = 0; i <= n && count < LIMIT && next <= end + .001; i++) {
    const b = i < n ? route.path[i] : route;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < .001) continue;
    const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
    while (next <= passed + length && next <= end + .001 && count < LIMIT) {
      const x = a.x + (next - passed) * dx, z = a.z + (next - passed) * dz;
      const onPier = x > PIER[0] && x < PIER[1] && z > PIER[2] && z < PIER[3];
      if (!onPier && sdIsland(x, z) > -.15) return count;
      // 直达与无解都没有折点，遭遇障碍立即截断。
      if (!n && town.blocked(x, z, .08)) return count;
      const pulse = time ? .09 * Math.sin(next * 2.9 - time * 5) : 0;
      const s = Math.max(.46, 1 + pulse - next * .029);
      matrix.set(dz * s, 0, dx * s, x, 0, 1, 0, .106, -dx * s, 0, dz * s, z, 0, 0, 0, 1);
      mesh.setMatrixAt(count++, matrix);
      next += SPACING;
    }
    passed += length;
    a = b;
  }
  return count;
}

// 两片叠色叶尖共用一张索引网格，一次绘制即可沿路线排布。
function petalGeometry() {
  const positions = [], colors = [], indices = [];
  const layer = (scale, height, color) => {
    const tint = new THREE.Color(color);
    for (const side of [-1, 1]) {
      const first = positions.length / 3;
      for (const [x, z] of [[0, .2], [.01, .005], [.24, -.15], [.205, .046]]) {
        positions.push(x * scale * side, height, z * scale);
        colors.push(tint.r, tint.g, tint.b);
      }
      for (const i of side < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) indices.push(first + i);
    }
  };
  layer(1.18, 0, '#ae4d61');
  layer(.96, .003, '#fff6da');
  layer(.68, .006, '#f28586');
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
