// 浮岛草坪和罗盘拼花各烘成一张贴图。小花与草叶不新增网格，也不会抢走建造拾取。
import { THREE, group, cyl, torus, sph, glow, mat } from '../core/kit.js';

const TURN = Math.PI * 2;
const GOLD = '#f4be61';

function capMaterial(size, diameter, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / diameter, size / diameter);
  // CylinderGeometry 顶面 UV 的横轴沿世界 +Z，纵轴沿世界 +X。
  ctx.rotate(-Math.PI / 2);
  paint(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  // 切换园区时由视图释放独有的材质和贴图，避免把每次入园的新贴图放入全局材质缓存。
  const material = mat('#ffffff').clone();
  material.map = map;
  return material;
}

function dot(ctx, x, z, r, color) {
  ctx.beginPath();
  ctx.arc(x, z, r, 0, TURN);
  ctx.fillStyle = color;
  ctx.fill();
}

function stroke(ctx, radius, width, color) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TURN);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function meadow(ctx, light) {
  let seed = 814;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const colors = ['#fff8e1', '#ffe48e', '#ffb3bf', '#fffdf4', '#f8cffb'];
  for (let i = 0; i < (light ? 340 : 630); i++) {
    const a = rand() * TURN, r = Math.sqrt(7.3 ** 2 + rand() * 572);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if ((Math.abs(x) < 0.78 && z >= 12) || (Math.abs(x) < 7 && Math.abs(z - 13) < 0.8)) continue;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(a + rand() * 3);
    ctx.fillStyle = '#51ad8094';
    ctx.beginPath();
    ctx.moveTo(-0.32, -0.03);
    ctx.quadraticCurveTo(0.04, -0.12, 0.08, 0.19);
    ctx.quadraticCurveTo(0.1, 0.02, 0.35, -0.14);
    ctx.quadraticCurveTo(0.26, 0.28, 0.02, 0.24);
    ctx.closePath();
    ctx.fill();
    if (i % 4 === 0) {
      const color = colors[i % colors.length];
      for (let p = 0; p < 5; p++) dot(ctx, Math.cos(p * TURN / 5) * 0.12, Math.sin(p * TURN / 5) * 0.12, 0.095, color);
      dot(ctx, 0, 0, 0.082, '#ffc155');
      dot(ctx, 0.35, -0.14, 0.07, '#fff6d1');
    } else dot(ctx, -0.22, 0.14, 0.055, '#d7ef99');
    ctx.restore();
  }
}

export function islandLawn(quality) {
  return capMaterial(quality === 'low' ? 640 : quality === 'high' ? 1536 : 1024, 51, ctx => {
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    shade.addColorStop(0.24, '#73bca5');
    shade.addColorStop(0.31, '#93d6a1');
    shade.addColorStop(0.68, '#a3df9a');
    shade.addColorStop(0.94, '#80cca0');
    shade.addColorStop(1, '#71b29c');
    ctx.fillStyle = shade;
    ctx.fillRect(-26, -26, 52, 52);
    ctx.save();
    ctx.rotate(-0.62);
    ctx.fillStyle = '#fcf7a013';
    for (let x = -36; x < 36; x += 4.6) ctx.fillRect(x, -36, 2.3, 72);
    ctx.restore();
    ctx.strokeStyle = '#459c7940';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.27;
    ctx.beginPath();
    ctx.moveTo(0, 22.2); ctx.lineTo(0, 13);
    ctx.moveTo(-6, 13); ctx.lineTo(6, 13);
    ctx.stroke();
    stroke(ctx, 7.42, 0.48, '#63ba928c');
    stroke(ctx, 23.85, 0.28, '#e6f5ac40');
    meadow(ctx, quality === 'low');
  });
}

export function plazaTiles(quality) {
  return capMaterial(quality === 'low' ? 256 : 512, 8.8, ctx => {
    ctx.fillStyle = '#ffe7df';
    ctx.fillRect(-4.5, -4.5, 9, 9);
    stroke(ctx, 4.28, 0.19, '#e19ba7');
    stroke(ctx, 4.05, 0.11, '#fff8db');
    stroke(ctx, 3.75, 0.05, '#e0ae69');
    stroke(ctx, 2.58, 0.12, '#f5c891');
    for (let i = 0; i < 16; i++) {
      const len = i % 2 ? 2.8 : 3.72;
      ctx.fillStyle = i % 4 ? '#f2a8bc' : '#6acbd4';
      ctx.beginPath(); ctx.moveTo(-0.44, -1.14); ctx.lineTo(0, -len); ctx.lineTo(0.44, -1.14); ctx.fill();
      ctx.fillStyle = '#ffffff80';
      ctx.beginPath(); ctx.moveTo(0.44, -1.14); ctx.lineTo(0, -len); ctx.lineTo(0, -1.14); ctx.fill();
      dot(ctx, 0, -3.95, 0.085, '#dfaa53');
      if (i % 2) dot(ctx, 0, -3.25, 0.15, '#fff9e0');
      ctx.rotate(TURN / 16);
    }
    stroke(ctx, 1.72, 0.13, '#ffbf82');
  });
}

export function plazaFountain(quality) {
  const f = group(0, 0.25, -2);
  f.add(
    cyl(1.42, 1.57, 0.32, '#fff6ec', 0, 0, 0, { seg: 24 }),
    torus(1.45, 0.095, '#fffdf4', 0, 0.34, 0, { rx: Math.PI / 2 }),
    torus(1.49, 0.04, GOLD, 0, 0.19, 0, { rx: Math.PI / 2 }),
    cyl(1.38, 1.38, 0.05, '#77dcf6', 0, 0.33, 0, { seg: 24, cast: false }),
    cyl(0.24, 0.4, 0.8, '#e4f4ff', 0, 0.38),
    cyl(0.82, 0.23, 0.28, '#ffd7dd', 0, 1.13),
    torus(0.8, 0.05, GOLD, 0, 1.4, 0, { rx: Math.PI / 2 }),
    cyl(0.76, 0.76, 0.04, '#77dcf6', 0, 1.42),
    cyl(0.1, 0.19, 0.74, '#fff2c1', 0, 1.42),
    sph(0.24, glow('#ffebb3', GOLD, 0.66, 1.8), 0, 2.25),
  );
  const n = quality === 'low' ? 5 : 8;
  const arc = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 1.96, 0.06), new THREE.Vector3(0, 2.85, 1.2), new THREE.Vector3(0, 0.35, 1.3));
  const stream = new THREE.TubeGeometry(arc, 12, 0.034, 5, false);
  for (let i = 0; i < n; i++) {
    const water = new THREE.Mesh(stream, mat('#92e9fb'));
    water.rotation.y = i * TURN / n;
    f.add(water);
  }
  if (quality === 'low' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return f;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.068, 7, 4), glow('#eaffff', '#d1f6ff', 0.2, 1.1), n * 2);
  const point = new THREE.Vector3(), transform = new THREE.Matrix4();
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.frustumCulled = false;
  f.add(drops);
  let frame = -1;
  f.userData.tick = t => {
    const current = Math.floor(t * 24);
    if (current === frame) return;
    frame = current;
    for (let i = 0; i < drops.count; i++) {
      const a = (i % n) * TURN / n;
      arc.getPoint((t * 0.87 + (i >= n ? 0.5 : 0) + (i % 2) * 0.22) % 1, point);
      drops.setMatrixAt(i, transform.makeTranslation(point.z * Math.sin(a), point.y, point.z * Math.cos(a)));
    }
    drops.instanceMatrix.needsUpdate = true;
  };
  return f;
}
