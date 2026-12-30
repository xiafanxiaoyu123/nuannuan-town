// 施工预览只持有临时几何，完全不加入摆件列表、碰撞表或存档。
import { THREE } from '../../core/kit.js';
import { BUILD_LEVEL_HEIGHT } from '../build-constants.js';

export function lookoutPreview(decor) {
  const root = new THREE.Group();
  root.name = 'lookout-site-preview';
  decor.town.scene.add(root);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const glass = new THREE.MeshBasicMaterial({ color: '#63f5ef', opacity: .63, transparent: true, depthWrite: false });
  const ghost = new THREE.InstancedMesh(geometry, glass, 32);
  const outline = new THREE.LineBasicMaterial({ color: '#fff8ce', transparent: true, opacity: .88, depthWrite: false });
  const lines = new THREE.BufferGeometry(), border = new THREE.LineSegments(lines, outline);
  const points = new THREE.BufferAttribute(new Float32Array(240), 3);
  lines.setAttribute('position', points);
  ghost.frustumCulled = border.frustumCulled = false;
  root.add(ghost, border);
  const matrix = new THREE.Matrix4();
  let count, index;
  const place = (x, y, z, w, h, d) => {
    matrix.makeScale(w, h, d).setPosition(x, y + h / 2, z);
    ghost.setMatrixAt(count++, matrix);
  };
  function contour(x, y, z, w, d) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
    for (const [px, pz] of [[a, c], [b, c], [b, c], [b, e], [b, e], [a, e], [a, e], [a, c]]) points.setXYZ(index++, px, y, pz);
  }
  function piece(e) {
    const [w, d] = decor.size(e.id, e.rot);
    const x = e.gx + w / 2, z = e.gz + d / 2, y = (e.level || 0) * BUILD_LEVEL_HEIGHT;
    const height = e.id === 'yard_column' ? BUILD_LEVEL_HEIGHT : .12;
    if (e.id !== 'yard_stairs') {
      place(x, y + .06, z, w - .08, height, d - .08);
      contour(x, y + height + .07, z, w, d);
      return;
    }
    const a = e.rot * Math.PI / 2;
    for (let n = 1; n <= 15; n++) {
      const offset = (n - 8) / 5;
      place(x + Math.sin(a) * offset, .06, z + Math.cos(a) * offset, e.rot % 2 ? .18 : 1.94, n / 5, e.rot % 2 ? 1.94 : .18);
    }
    contour(x, .15, z, w, d);
  }
  function show(plan, progress) {
    root.visible = !!progress?.active;
    if (!root.visible) return;
    root.position.set(decor.lot.x0, 0, decor.lot.z0);
    glass.color.set(progress.ok ? '#56dcd6' : '#f69276');
    count = index = 0;
    contour(plan.x + plan.w / 2, .15, plan.z + plan.d / 2, plan.w, plan.d);
    for (const part of progress.active.missing) piece(part);
    ghost.count = count;
    ghost.instanceMatrix.needsUpdate = true;
    lines.setDrawRange(0, index);
    points.needsUpdate = true;
  }
  return { show, dispose() {
    root.removeFromParent(); ghost.dispose(); geometry.dispose(); glass.dispose(); lines.dispose(); outline.dispose();
  } };
}
