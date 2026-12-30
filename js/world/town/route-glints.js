// 沿着角色已经求出的避障折线放置路标，不再为绘制求第二次路径。
import { THREE } from '../../core/kit.js';

const CAPACITY = 20;
const GAP = .78;
const HEIGHT = .105;

export function installRouteGlints(town) {
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const stamp = new THREE.Object3D();
  const mesh = new THREE.InstancedMesh(arrowGeometry(), new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide, vertexColors:true, depthWrite:false, toneMapped:false,
  }), CAPACITY);
  mesh.name = 'guided-footsteps';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.renderOrder = 2;
  mesh.count = 0;
  town.scene.add(mesh);
  town.ticks.push(time => {
    const route = town.moveTo;
    mesh.visible = !!route?.guided && !town.modal && !town.cine && !town.photoOn && town.zone !== 'build' && town.camMode === 'play';
    if (!mesh.visible) return;
    const phase = reduced?.matches ? 0 : (time*1.06)%GAP;
    let carry = 1.15+phase, last = town.pos, n = 0;
    const path = route.path;
    for (let i=0; i<=(path?.length || 0) && n<CAPACITY; i++) {
      const next = path?.[i] || route;
      const dx = next.x-last.x, dz = next.z-last.z;
      const distance = Math.hypot(dx,dz);
      const length = next === route ? distance - (route.stop || .5) : distance;
      stamp.rotation.y = Math.atan2(dx,dz);
      while (carry < length && n<CAPACITY) {
        const ratio = carry / distance;
        stamp.position.set(last.x + dx*ratio, (town.pos.y||0)+HEIGHT, last.z + dz*ratio);
        stamp.scale.setScalar(Math.min(1,(CAPACITY-n)*.14));
        stamp.updateMatrix();
        mesh.setMatrixAt(n++,stamp.matrix);
        carry += GAP;
      }
      carry -= distance;
      last = next;
    }
    mesh.count = n;
    mesh.visible = n>0;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  });
}

function arrowGeometry() {
  const geometry = new THREE.BufferGeometry();
  const positions = [], colors = [];
  for (const [width, y, color] of [[.245,0,0x934b48],[.2,.007,0xffc644],[.117,.014,0xfff9be]]) {
    const c = new THREE.Color(color);
    for (const [x,z] of [[0,1],[-1,-.78],[0,-.23],[0,-.23],[1,-.78],[0,1]]) {
      positions.push(x*width,y,z*width);
      colors.push(c.r,c.g,c.b);
    }
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return geometry;
}
