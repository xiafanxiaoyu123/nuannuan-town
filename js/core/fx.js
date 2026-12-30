// 粒子小特效：星星、爱心、彩纸、花瓣与水花（支持专属几何体与材质池复用）
import { THREE, rboxGeo } from './kit.js';
import { rand, pick } from './util.js';

const live = [];
const geoBox = rboxGeo(0.14, 0.14, 0.14, 0.04);
const geoConfetti = rboxGeo(0.18, 0.024, 0.1, 0.008);
const geoPetal = rboxGeo(0.13, 0.028, 0.085, 0.012);
const geoSparkle = typeof THREE.OctahedronGeometry === 'function'
  ? new THREE.OctahedronGeometry(0.105, 0)
  : geoBox;
if (geoSparkle?.userData) geoSparkle.userData.shared = true;

function buildHeartGeo() {
  if (typeof THREE.Shape !== 'function' || typeof THREE.ExtrudeGeometry !== 'function') return geoBox;
  const s = new THREE.Shape();
  s.moveTo(0, -0.075);
  s.bezierCurveTo(-0.015, -0.06, -0.095, -0.01, -0.095, 0.045);
  s.bezierCurveTo(-0.095, 0.088, -0.05, 0.105, -0.015, 0.078);
  s.lineTo(0, 0.062);
  s.lineTo(0.015, 0.078);
  s.bezierCurveTo(0.05, 0.105, 0.095, 0.088, 0.095, 0.045);
  s.bezierCurveTo(0.095, -0.01, 0.015, -0.06, 0, -0.075);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  g.center();
  if (g.userData) g.userData.shared = true;
  return g;
}
const geoHeart = buildHeartGeo();

const GEOS = {
  box: geoBox,
  heart: geoHeart,
  sparkle: geoSparkle,
  confetti: geoConfetti,
  petal: geoPetal,
};

function acquireMat(color) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false });
}

function releaseMat(m) {
  if (typeof m?.dispose === 'function') m.dispose();
}

export const fx = {
  burst(scene, pos, o = {}) {
    if (!scene || !pos) return;
    const n = o.n ?? 12;
    const colors = o.colors || ['#ffd24f', '#ff8fb1', '#ffffff'];
    const shape = o.shape || 'box';
    const g = GEOS[shape] || geoBox;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(g, acquireMat(pick(colors)));
      m.position.copy(pos);
      m.position.x += rand(-0.2, 0.2) * (o.spread ?? 1);
      m.position.z += rand(-0.2, 0.2) * (o.spread ?? 1);
      const a = rand(Math.PI * 2), sp = (o.speed ?? 2.4) * rand(0.5, 1);
      const p = {
        m,
        shape,
        phase: rand(Math.PI * 2),
        life: 0,
        max: (o.life ?? 0.9) * rand(0.7, 1.1),
        vx: Math.cos(a) * sp,
        vy: (o.up ?? 3.2) * rand(0.6, 1.1),
        vz: Math.sin(a) * sp,
        g: o.gravity ?? 7,
        drag: o.drag ?? (shape === 'confetti' || shape === 'petal' ? 1.8 : 0),
        size: (o.size ?? 1) * rand(0.6, 1.2),
        spin: rand(-8, 8),
        scene,
      };
      if (shape === 'heart') {
        m.scale.setScalar(p.size);
        m.rotation.set(0, rand(Math.PI * 2), rand(-0.2, 0.2));
      } else if (shape === 'sparkle') {
        m.scale.set(p.size * 0.82, p.size * 1.38, p.size * 0.82);
        m.rotation.set(rand(0.4), rand(Math.PI * 2), rand(0.4));
      } else {
        m.scale.setScalar(p.size);
        m.rotation.set(rand(3), rand(3), rand(3));
      }
      scene.add(m);
      live.push(p);
    }
  },
  confetti(scene, pos, n = 40) {
    this.burst(scene, pos, {
      n,
      shape: 'confetti',
      colors: ['#ff8fb1', '#ffe27a', '#9fe0c5', '#8fd0f5', '#c9b6f2', '#ffffff'],
      speed: 4.5,
      up: 6.8,
      gravity: 6.2,
      drag: 2.2,
      life: 1.9,
      size: 1.15,
      spread: 3,
    });
  },
  hearts(scene, pos, n = 6) {
    this.burst(scene, pos, {
      n,
      shape: 'heart',
      colors: ['#ff6f91', '#ff8fb1', '#ffc2d6'],
      speed: 0.72,
      up: 2.1,
      gravity: 0.9,
      life: 1.25,
      size: 0.95,
    });
  },
  sparkle(scene, pos, n = 10, colors) {
    this.burst(scene, pos, {
      n,
      shape: 'sparkle',
      colors: colors || ['#fff3a8', '#ffd24f', '#ffffff'],
      speed: 1.8,
      up: 2.6,
      gravity: 3.6,
      life: 0.85,
      size: 0.85,
    });
  },
  petals(scene, pos, n = 8, colors) {
    this.burst(scene, pos, {
      n,
      shape: 'petal',
      colors: colors || ['#ffb3c6', '#ffd6e5', '#ffe9a8', '#b8e8c8'],
      speed: 1.6,
      up: 2.4,
      gravity: 3.2,
      drag: 2.4,
      life: 1.3,
      size: 0.95,
    });
  },
  clearScene(scene) {
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      if (p.scene !== scene) continue;
      p.scene.remove(p.m);
      releaseMat(p.m.material);
      live.splice(i, 1);
    }
  },
  update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) {
        p.scene.remove(p.m);
        releaseMat(p.m.material);
        live.splice(i, 1);
        continue;
      }
      if (p.drag > 0) {
        const dampFactor = Math.max(0, 1 - p.drag * dt);
        p.vx *= dampFactor;
        p.vz *= dampFactor;
      }
      p.vy -= p.g * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      p.m.position.z += p.vz * dt;

      const envScale = p.size * (k < 0.15 ? k / 0.15 : 1);
      if (p.shape === 'heart') {
        p.m.position.x += Math.sin(p.life * 6 + p.phase) * 0.35 * dt;
        p.m.rotation.y += p.spin * 0.35 * dt;
        p.m.rotation.z = Math.sin(p.life * 5 + p.phase) * 0.22;
        p.m.scale.setScalar(envScale * (1 + Math.sin(p.life * 10 + p.phase) * 0.08));
      } else if (p.shape === 'sparkle') {
        p.m.rotation.y += p.spin * 1.1 * dt;
        p.m.rotation.z = Math.sin(p.life * 8 + p.phase) * 0.25;
        const twinkle = 0.85 + Math.sin(p.life * 18 + p.phase) * 0.2;
        p.m.scale.set(envScale * 0.82 * twinkle, envScale * 1.38 * twinkle, envScale * 0.82 * twinkle);
      } else if (p.shape === 'confetti' || p.shape === 'petal') {
        p.m.position.x += Math.sin(p.life * 7 + p.phase) * 0.55 * dt;
        p.m.position.z += Math.cos(p.life * 6 + p.phase) * 0.45 * dt;
        p.m.rotation.x += p.spin * 0.9 * dt;
        p.m.rotation.y += p.spin * 0.7 * dt;
        p.m.rotation.z += Math.sin(p.life * 8 + p.phase) * 2.5 * dt;
        p.m.scale.setScalar(envScale);
      } else {
        p.m.rotation.x += p.spin * dt;
        p.m.rotation.y += p.spin * 0.7 * dt;
        p.m.scale.setScalar(envScale);
      }
      p.m.material.opacity = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
    }
  },
};
