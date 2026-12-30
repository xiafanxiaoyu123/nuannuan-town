// 游乐园的一次性特效：日本花火大会式拖尾花火（八重芯变化菊、牡丹、冠菊、千轮、双心）与暖暖/大喵线稿“型物”花火、轨道机关、音乐水幕与动线连携。
import { THREE, sph, cyl, torus, glow, mat, group } from '../core/kit.js';
import { sightMesh } from './seaside-park.js';
import { chibiFireworkArt } from './park-chibi-art.js';

const RAINBOW = ['#ff8fa3', '#ffb86b', '#ffe07a', '#8fe3a8', '#7cc8ff', '#b9a2ff'];
const CHIBI_KINDS = new Set(['momo', 'nikki', 'duo']);
// 日本花火大会常见的星色：先燃暖白/金的“炭火”，再变成本色（変色）
const HANABI = { gold: '#ffc65a', ember: '#ffe2b0', red: '#ff4f5e', green: '#6dffa0', blue: '#6fb4ff', violet: '#c39bff', pink: '#ff86c8', silver: '#eef2ff', orange: '#ff9a3c' };
const VIVID = ['red', 'green', 'blue', 'violet', 'pink', 'orange', 'silver'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// 球面均匀分布（斐波那契）：花火要圆得整齐，不能像随机撒点那样一边稀一边密
function sphereDirs(n) {
  const out = [], ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * ga; out.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  return out;
}
function heartDirs(n) {
  const out = [];
  for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; out.push([16 * Math.sin(t) ** 3 / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17, (Math.random() - 0.5) * 0.08]); }
  return out;
}

let dot = null;
function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.55, 'rgba(255,255,255,0.28)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(c);
  dot.userData.shared = true;
  return dot;
}
const starMat = (size) => new THREE.PointsMaterial({ size, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });

// “型物”花火：暖暖与大喵的单色霓虹线稿。星点从中心沿直线飞到轮廓上，停留读清，最后下垂、闪烁、熄灭。
class ChibiBurst {
  constructor(scene, pos, kind) {
    this.kind = kind;
    this.age = 0;
    this.life = kind === 'duo' ? 6.2 : 5.4;
    this.radius = kind === 'duo' ? 7.6 : 6.8;
    this.data = chibiFireworkArt(kind);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.data.positions.slice(), 3));
    const n = this.data.colors.length, colors = new Float32Array(n * 3), color = new THREE.Color();
    this.data.colors.forEach((value, i) => { color.setHex(value); colors.set([color.r, color.g, color.b], i * 3); });
    this.baseColors = colors.slice();
    this.twinkle = Float32Array.from({ length: n }, () => Math.random() * 6.28);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.mat = starMat(0.12);
    this.stars = new THREE.Points(geo, this.mat);
    this.stars.frustumCulled = false;
    this.texture = new THREE.CanvasTexture(this.data.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const artSize = this.radius * 2.44;
    this.art = new THREE.Mesh(new THREE.PlaneGeometry(artSize, artSize), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    this.art.frustumCulled = false;
    this.obj = group();
    this.obj.position.copy(pos);
    this.obj.add(this.art, this.stars);
    this.obj.userData.chibiFirework = kind;
    scene.add(this.obj);
    this.light = new THREE.PointLight(kind === 'momo' ? '#ffb070' : '#ff8fbd', 5.4, 38);
    this.light.position.copy(pos);
    scene.add(this.light);
    this.update(0);
  }
  update(dt, camera) {
    this.age += dt;
    this.life -= dt;
    const t = this.age;
    // 0–0.6 秒星点从中心飞出就位（稍冲出一点再回弹），之后停留读清，最后 1.6 秒下垂、闪烁、熄灭
    const reveal = Math.min(1, t / 0.6);
    const settle = Math.max(0.01, 1 + Math.sin(reveal * Math.PI) * 0.05 - (1 - reveal) ** 2);
    const radius = this.radius * (1 + Math.min(t, 3.5) * 0.03);
    const fade = Math.max(0, Math.min(1, this.life / 1.6)), dying = 1 - fade;
    const attr = this.stars.geometry.attributes.position, targets = this.data.positions;
    for (let i = 0; i < targets.length; i += 3) {
      const k = i / 3, spread = radius * Math.min(1.06, settle * (0.9 + (k % 7) * 0.02 + reveal * 0.1));
      attr.array[i] = targets[i] * spread;
      attr.array[i + 1] = targets[i + 1] * spread - t * t * 0.03 - dying * dying * (2.2 + (k % 5) * 0.5);
      attr.array[i + 2] = targets[i + 2] * settle;
    }
    attr.needsUpdate = true;
    if (dying > 0) {
      const col = this.stars.geometry.attributes.color, base = this.baseColors;
      for (let k = 0; k < this.twinkle.length; k++) {
        const f = 0.35 + 0.65 * Math.sin(t * 19 + this.twinkle[k]) ** 2;
        col.array[k * 3] = base[k * 3] * f; col.array[k * 3 + 1] = base[k * 3 + 1] * f; col.array[k * 3 + 2] = base[k * 3 + 2] * f;
      }
      col.needsUpdate = true;
    }
    if (camera) this.obj.quaternion.copy(camera.quaternion);
    this.mat.opacity = Math.min(1, t * 2.5) * fade;
    this.mat.size = 0.09 + reveal * 0.05;
    this.art.scale.setScalar(radius / this.radius * settle);
    this.art.position.y = -t * t * 0.03;
    // 线稿在星点就位时亮起；熄灭比星点早一步，最后只剩一颗颗火星
    this.art.material.opacity = Math.min(1, Math.max(0, (t - 0.05) / 0.4)) * Math.max(0, Math.min(1, (this.life - 0.6) / 1.4));
    this.light.intensity = this.mat.opacity * (2.5 + Math.exp(-t * 2) * 4);
    return this.life > 0;
  }
  dispose() {
    this.obj.removeFromParent();
    this.stars.geometry.dispose();
    this.mat.dispose();
    this.art.geometry.dispose();
    this.art.material.dispose();
    this.texture.dispose();
    this.light.removeFromParent();
  }
}

// 花火弹：每颗星有自己的拖尾（最近 K 帧的位置），先燃“炭火”色、到 change 时刻变成本色；
// 可选：末段闪烁（冠菊的金色柳枝）、到 pop 时刻每颗星再炸成一朵小花（千轮）。
class Shell {
  constructor(fx, pos, o) {
    const n = o.dirs.length, K = o.trail || 1;
    this.fx = fx; this.o = o; this.n = n; this.K = K; this.age = 0; this.life = o.life; this.w = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    this.ca = new Float32Array(n * 3); this.cb = new Float32Array(n * 3); this.seed = new Float32Array(n);
    const c = new THREE.Color();
    o.dirs.forEach((d, i) => {
      const sp = o.speed * (o.jitter ? 0.82 + Math.random() * 0.3 : 0.97 + Math.random() * 0.06);
      this.p.set([pos.x, pos.y, pos.z], i * 3);
      this.v.set([d[0] * sp, d[1] * sp, d[2] * sp], i * 3);
      const [a, b] = o.colorsOf(i);
      c.set(a); this.ca.set([c.r, c.g, c.b], i * 3);
      c.set(b); this.cb.set([c.r, c.g, c.b], i * 3);
      this.seed[i] = Math.random() * 6.28;
    });
    const heads = new THREE.BufferGeometry();
    heads.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    heads.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.headMat = starMat(o.size);
    this.heads = new THREE.Points(heads, this.headMat); this.heads.frustumCulled = false;
    this.obj = group(); this.obj.add(this.heads);
    if (K > 1) {
      this.hist = new Float32Array(n * K * 3);
      for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) this.hist.set([pos.x, pos.y, pos.z], (i * K + k) * 3);
      const tr = new THREE.BufferGeometry();
      tr.setAttribute('position', new THREE.BufferAttribute(this.hist, 3));
      tr.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * K * 3), 3));
      this.trailMat = starMat(o.size * 0.7);
      this.trails = new THREE.Points(tr, this.trailMat); this.trails.frustumCulled = false;
      this.obj.add(this.trails);
    }
    fx.scene.add(this.obj);
    if (o.flash) { this.light = new THREE.PointLight(o.flash, 4, 46); this.light.position.copy(pos); fx.scene.add(this.light); }
    this.popped = !o.pop;
    this.update(0);
  }
  update(dt) {
    const o = this.o, n = this.n, K = this.K, p = this.p, v = this.v;
    this.age += dt; this.life -= dt;
    const drag = Math.exp(-o.drag * dt), g = o.gravity * dt;
    for (let i = 0; i < n * 3; i += 3) { v[i] *= drag; v[i + 1] = v[i + 1] * drag - g; v[i + 2] *= drag; p[i] += v[i] * dt; p[i + 1] += v[i + 1] * dt; p[i + 2] += v[i + 2] * dt; }
    // 颜色：炭火色 → 本色；末段闪烁；整体在最后 35% 寿命里熄灭
    const u = this.age / o.life, mix = Math.max(0, Math.min(1, (u - o.change) / 0.08));
    const fade = Math.max(0, Math.min(1, this.life / (o.life * 0.35))), tw = o.twinkle && u > o.twinkle;
    const hc = this.heads.geometry.attributes.color.array;
    for (let i = 0; i < n; i++) {
      const f = fade * (tw ? (Math.sin(this.age * 23 + this.seed[i]) > 0.2 ? 1 : 0.15) : 1);
      for (let j = 0; j < 3; j++) hc[i * 3 + j] = (this.ca[i * 3 + j] + (this.cb[i * 3 + j] - this.ca[i * 3 + j]) * mix) * f;
    }
    this.heads.geometry.attributes.position.needsUpdate = true;
    this.heads.geometry.attributes.color.needsUpdate = true;
    if (this.trails) {
      // 拖尾按 stride 帧推进一格：当前格始终写最新位置，冠菊这种慢慢垂落的花火用大步长，尾巴才拉得够长
      this.tick = (this.tick || 0) + 1;
      if (this.tick % (o.stride || 1) === 0) this.w = (this.w + 1) % K;
      const w = this.w, h = this.hist, tc = this.trails.geometry.attributes.color.array;
      for (let i = 0; i < n; i++) {
        const b0 = (i * K + w) * 3;
        h[b0] = p[i * 3]; h[b0 + 1] = p[i * 3 + 1]; h[b0 + 2] = p[i * 3 + 2];
        for (let k = 0; k < K; k++) {
          const ageK = (w - k + K) % K, b = (1 - ageK / K) ** 1.6 * 0.75, ti = (i * K + k) * 3;
          tc[ti] = hc[i * 3] * b; tc[ti + 1] = hc[i * 3 + 1] * b; tc[ti + 2] = hc[i * 3 + 2] * b;
        }
      }
      this.trails.geometry.attributes.position.needsUpdate = true;
      this.trails.geometry.attributes.color.needsUpdate = true;
    }
    if (!this.popped && u >= o.pop.at) {
      this.popped = true;
      const at = new THREE.Vector3();
      for (let i = 0; i < n; i++) { at.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); this.fx.add(new Shell(this.fx, at, o.pop.make(i))); }
      this.life = Math.min(this.life, 0.12);
    }
    if (this.light) this.light.intensity = 4 * Math.exp(-this.age * 3.2) * fade;
    return this.life > 0;
  }
  dispose() {
    this.obj.removeFromParent();
    this.heads.geometry.dispose(); this.headMat.dispose();
    if (this.trails) { this.trails.geometry.dispose(); this.trailMat.dispose(); }
    if (this.light) this.light.removeFromParent();
  }
}

// 花火种类：每发都重新挑色，同一节里的几发不会一模一样。
const SHELLS = {
  // 八重芯变化菊：外层拖尾菊花（炭火金 → 本色），里面一圈另一种颜色的芯
  kiku: () => { const outer = HANABI[pick(VIVID)], core = HANABI[pick(VIVID)]; return [
    { dirs: sphereDirs(170), speed: 19, drag: 1.6, gravity: 2.2, life: 3.0, trail: 14, stride: 2, size: 1.0, change: 0.32, colorsOf: () => [HANABI.ember, outer], flash: outer },
    { dirs: sphereDirs(70), speed: 8.5, drag: 1.7, gravity: 1.6, life: 2.4, trail: 5, size: 0.95, change: 0.25, colorsOf: () => [HANABI.ember, core] },
  ]; },
  // 牡丹：星点密、拖尾短，中途整体变色
  botan: () => { const a = pick(VIVID), b = pick(VIVID.filter((x) => x !== a)); return [
    { dirs: sphereDirs(210), speed: 18, drag: 1.8, gravity: 1.8, life: 2.5, trail: 4, size: 1.2, change: 0.5, colorsOf: () => [HANABI[a], HANABI[b]], flash: HANABI[a] },
  ]; },
  // 冠菊（金色垂柳）：金星拖着长尾慢慢垂下，末段闪烁
  willow: () => [
    { dirs: sphereDirs(130), speed: 16, drag: 2.0, gravity: 3.2, life: 4.6, trail: 24, stride: 3, size: 1.0, change: 0.7, twinkle: 0.62, jitter: true, colorsOf: () => [HANABI.gold, '#ff9f45'], flash: HANABI.gold },
  ],
  // 千轮菊：先炸出一圈小火种，片刻后每颗再开成一朵七彩小花，带噼啪闪烁
  macaron: () => [
    { dirs: sphereDirs(24), speed: 21, drag: 1.5, gravity: 1.2, life: 1.0, trail: 6, size: 0.7, change: 1, jitter: true, colorsOf: () => [HANABI.ember, HANABI.ember], flash: HANABI.ember,
      pop: { at: 0.7, make: (i) => ({ dirs: sphereDirs(22), speed: 5.2, drag: 2.3, gravity: 1.4, life: 1.3, trail: 3, size: 0.7, change: 0, twinkle: 0.45, colorsOf: () => [RAINBOW[i % RAINBOW.length], RAINBOW[i % RAINBOW.length]] }) } },
  ],
  // 双心：粉色心形拖尾，外加一小圈金芯
  hearts: () => [
    { dirs: heartDirs(140), speed: 14, drag: 1.8, gravity: 0.7, life: 2.7, trail: 8, size: 0.9, change: 0.45, colorsOf: () => ['#ffd0e2', '#ff6fa8'], flash: '#ff8fb1' },
    { dirs: sphereDirs(40), speed: 5.5, drag: 1.9, gravity: 1, life: 1.8, trail: 3, size: 0.7, change: 0.3, colorsOf: () => [HANABI.ember, HANABI.gold] },
  ],
  confetti: () => [
    { dirs: heartDirs(60), speed: 3.6, drag: 1.6, gravity: 1.2, life: 1.6, trail: 2, size: 0.6, change: 0.4, colorsOf: (i) => ['#fff0f5', RAINBOW[i % RAINBOW.length]] },
  ],
};

// 网格类的短特效（升空的火球、喷泉水柱、泡泡、跃起的海豚、水炮弧线、巨浪彩虹）：用一个 tick(t) 驱动，t 从 0 走到 1。
class Piece {
  constructor(scene, obj, secs, tick, done) { this.obj = obj; this.t = 0; this.secs = secs; this.tick = tick; this.done = done; scene.add(obj); }
  update(dt) { this.t += dt / this.secs; this.tick(Math.min(1, this.t), this.obj); if (this.t >= 1) { this.done?.(); return false; } return true; }
  dispose() { this.obj.removeFromParent(); }
}

export class FxLayer {
  constructor(scene, camera = null) { this.scene = scene; this.camera = camera; this.items = []; }
  add(item) { this.items.push(item); return item; }
  burst(pos, kind) {
    if (CHIBI_KINDS.has(kind)) return this.add(new ChibiBurst(this.scene, pos, kind));
    const layers = (SHELLS[kind] || SHELLS.confetti)();
    let first = null;
    for (const o of layers) { const sh = this.add(new Shell(this, pos, o)); first ||= sh; }
    return first;
  }
  // 摘金环 / 敲响铜钟 / 穿音律环时的金色星环爆闪。
  ringBurst(pos) {
    const g = group(); g.position.copy(pos);
    const ring = torus(0.5, 0.08, glow('#fff6c8', '#ffd46a', 1, 2.8), 0, 0, 0, { cast: false });
    g.add(ring);
    for (let k = 0; k < 8; k++) g.add(sph(0.14, glow('#fff6c8', '#ffb52e', 1, 2.6), 0, 0, 0, { cast: false }));
    return this.add(new Piece(this.scene, g, 0.65, (t, o) => {
      ring.scale.setScalar(1 + t * 2.8);
      o.children.slice(1).forEach((s, k) => {
        const a = (k / 8) * Math.PI * 2 + t * 2, r = 0.4 + t * 2.2;
        s.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        s.scale.setScalar(Math.max(0.05, 1 - t));
      });
    }));
  }
  // 漂流水炮弧线：从海螺水枪喷出一串发光水珠打向靶子，命中处炸开水环。
  waterShot(from, to, color = '#7cc8ff') {
    const g = group();
    const drops = Array.from({ length: 7 }, (_, k) => {
      const d = sph(0.16 - k * 0.014, glow('#e8f8ff', color, 0.85, 2.2), 0, 0, 0, { cast: false });
      g.add(d); return d;
    });
    const ring = torus(0.35, 0.06, glow('#ffffff', color, 0.9, 2.2), to.x, to.y + 0.4, to.z, { rx: Math.PI / 2, cast: false });
    ring.visible = false; g.add(ring);
    return this.add(new Piece(this.scene, g, 0.42, (t) => {
      drops.forEach((d, k) => {
        const u = Math.max(0, Math.min(1, t * 1.25 - k * 0.08));
        d.position.lerpVectors(from, to, u);
        d.position.y += Math.sin(u * Math.PI) * 1.8 + 0.35;
      });
      if (t > 0.65) { ring.visible = true; ring.scale.setScalar(0.6 + (t - 0.65) * 5.5); }
    }));
  }
  // 贴海掠浪 / 漂流压水花：两侧冲起浪花水幕，big=true 时升起一道七彩水雾虹桥。
  splashWave(pos, big = false) {
    const g = group(); g.position.copy(pos);
    const plumes = [];
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
      const p = sph(0.28 + (k % 2) * 0.1, mat('#e8f9ff', { opacity: 0.78, rough: 0.08 }), s * (0.9 + k * 0.32), 0.2, (k - 2) * 0.35, { cast: false });
      g.add(p); plumes.push({ p, s, k });
    }
    const arcs = big ? RAINBOW.slice(0, 4).map((c, i) => {
      const a = torus(2.6 - i * 0.2, 0.09, glow(c, c, 0.75, 2.0), 0, 0.5, 0, { arc: Math.PI, cast: false });
      g.add(a); return a;
    }) : [];
    return this.add(new Piece(this.scene, g, big ? 1.4 : 0.75, (t) => {
      const h = Math.sin(t * Math.PI) * (big ? 3.8 : 2.1);
      for (const { p, s, k } of plumes) {
        p.position.set(s * (0.9 + k * 0.32 + t * (big ? 2.4 : 1.3)), 0.2 + h * (1 - k * 0.12), (k - 2) * 0.35);
        p.scale.setScalar(Math.max(0.1, 1 - t * 0.6));
      }
      arcs.forEach((a) => { a.position.y = 0.4 + Math.sin(t * Math.PI) * 1.4; a.scale.setScalar(0.6 + Math.sin(t * Math.PI) * 0.6); });
    }));
  }
  // 烟花：带金色尾迹的火球升空，到顶炸开；马卡龙连环在顶点附近接连炸三次。
  rocket(from, kind, height = 22) {
    const g = group();
    const ball = sph(0.18, glow('#fff3c8', '#ffd25a', 1, 3), 0, 0, 0, { cast: false });
    const tail = cyl(0.02, 0.1, 2.4, glow('#ffe596', '#ff9a3c', 0.8, 2.2), 0, -1.3, 0, { seg: 6, cast: false });
    g.add(ball, tail); g.position.copy(from);
    const apex = from.clone().setY(from.y + height);
    // 升空时一路洒下细碎火星（昇り曲導）：火星挂在火球组里，但每帧按世界坐标反推，看起来留在原地边落边熄
    const sparks = [];
    return this.add(new Piece(this.scene, g, 1.1, (t, o) => {
      o.position.lerpVectors(from, apex, 1 - (1 - t) * (1 - t));
      o.position.x += Math.sin(t * 18) * 0.12 * (1 - t);
      tail.scale.y = Math.max(0.1, 1 - t * 0.75);
      if (sparks.length < 14 && t * 14 > sparks.length) {
        const sp = sph(0.07, glow('#fff0c0', '#ffb347', 1, 2.6), 0, 0, 0, { cast: false });
        sp.userData.w = o.position.clone(); sp.userData.t = t; o.add(sp); sparks.push(sp);
      }
      for (const sp of sparks) { sp.userData.w.y -= 0.02; sp.position.copy(sp.userData.w).sub(o.position); sp.scale.setScalar(Math.max(0.01, 1 - (t - sp.userData.t) * 3)); }
    }, () => {
      if (kind !== 'macaron') { this.burst(apex, kind); return; }
      [0.01, 0.25, 0.5].forEach((d, i) => this.add(new Piece(this.scene, group(), d, () => {}, () => this.burst(apex.clone().add(new THREE.Vector3((i - 1) * 4, i * 1.5, 0)), 'macaron'))));
    }));
  }
  fountain(pos) {
    const g = group(); g.position.copy(pos);
    const jet = cyl(0.14, 0.38, 1, mat('#bfe8f4', { opacity: 0.68, rough: 0.08 }), 0, 0, 0, { seg: 10, cast: false });
    g.add(jet);
    for (let k = 0; k < 6; k++) g.add(sph(0.2, glow(RAINBOW[k], RAINBOW[k], 0.85, 2.4), 0, 0, 0, { cast: false }));
    return this.add(new Piece(this.scene, g, 1.8, (t, o) => {
      const h = Math.sin(t * Math.PI) * 9.5; jet.scale.y = Math.max(0.01, h); jet.position.y = 0;
      o.children.slice(1).forEach((b, k) => { const a = (k / 6) * Math.PI * 2 + t * 4; b.position.set(Math.cos(a) * 0.65, h, Math.sin(a) * 0.65); });
    }));
  }
  bubbles(pos) {
    const g = group(); g.position.copy(pos);
    const list = Array.from({ length: 12 }, (_, k) => { const b = sph(0.28 + (k % 3) * 0.12, mat(k % 2 ? '#e8f8ff' : '#ffd8ea', { opacity: 0.52, rough: 0.05 }), 0, 0, 0, { cast: false }); g.add(b); return { b, a: Math.random() * 6.28, s: 2 + Math.random() * 2 }; });
    return this.add(new Piece(this.scene, g, 3, (t) => list.forEach((e, k) => e.b.position.set(Math.cos(e.a + t * 3) * (0.6 + k * 0.08), 1 + t * e.s * 3, Math.sin(e.a + t * 3) * (0.6 + k * 0.08)))));
  }
  dolphin(pos) {
    const d = sightMesh('dolphin'); d.scale.setScalar(0.95);
    return this.add(new Piece(this.scene, d, 1.6, (t, o) => { o.position.set(pos.x - 3 + t * 6, pos.y + Math.sin(t * Math.PI) * 4.2, pos.z); o.rotation.z = 0.9 - t * 1.8; }));
  }
  // 大秀的音乐水柱：一排水柱随拍子起落，持续 secs 秒。
  waterShow(center, secs) {
    const g = group(); g.position.copy(center);
    const jets = Array.from({ length: 9 }, (_, k) => {
      const col = RAINBOW[k % RAINBOW.length];
      const j = cyl(0.26, 0.42, 1, glow('#bfe8f4', col, 0.55, 2.0), (k - 4) * 3, 0, 0, { seg: 10, cast: false });
      g.add(j); return j;
    });
    return this.add(new Piece(this.scene, g, secs, (t) => jets.forEach((j, k) => { j.scale.y = 2.2 + Math.abs(Math.sin(t * secs * 2.4 + k * 0.7)) * 9.5; })));
  }
  seaStars(center, secs) {
    const g = group(); g.position.copy(center);
    for (let k = 0; k < 80; k++) { const a = Math.random() * Math.PI * 2, r = 28 + Math.random() * 32; g.add(sph(0.24, glow('#fff6c8', k % 3 ? '#ffe066' : '#ff9ebb', 1, 3), Math.cos(a) * r, -0.7, Math.sin(a) * r, { cast: false })); }
    return this.add(new Piece(this.scene, g, secs, (t, o) => { o.children.forEach((s, k) => { s.position.y = -0.7 + Math.sin(t * 20 + k) * 0.09; s.visible = t < 0.97; }); }));
  }
  // 星海无人机编队：14 架发光无人机升上海湾夜空，随时间平稳旋转组成皇冠/波浪爱心星座。
  droneFormation(center, secs = 7) {
    const g = group();
    if (center?.isVector3) g.position.copy(center);
    else if (Array.isArray(center)) g.position.set(center[0] ?? 0, center[1] ?? 14, center[2] ?? -22);
    else if (center && typeof center === 'object') g.position.set(center.x ?? 0, center.y ?? 14, center.z ?? -22);
    else g.position.set(0, 14, -22);
    g.userData.droneFormation = true;
    const crownPts = [
      [-6.4, -1.2, 0.2], [-4.2, -1.4, 0.1], [-2.1, -1.5, 0], [0, -1.5, 0], [2.1, -1.5, 0], [4.2, -1.4, 0.1], [6.4, -1.2, 0.2],
      [-5.2, 2.4, -0.1], [-2.6, 1.3, 0.2], [0, 3.4, 0], [2.6, 1.3, 0.2], [5.2, 2.4, -0.1], [-7.2, 0.7, 0.1], [7.2, 0.7, 0.1],
    ];
    const palette = ['#ffe58a', '#7cc8ff', '#ff8fa3', '#b9a2ff'];
    const drones = Array.from({ length: 14 }, (_, k) => {
      const s = sph(0.28, glow('#ffffff', palette[k % 4], 0.95, 2.8), 0, 0, 0, { cast: false });
      g.add(s); return s;
    });
    const baseLift = g.position.y > 8 ? 0 : 14;
    return this.add(new Piece(this.scene, g, secs, (t, o) => {
      const rise = Math.min(1, t / 0.18), lift = baseLift * (1 - (1 - rise) ** 2);
      const rawM = Math.max(0, Math.min(1, (t - 0.42) / 0.2)), m = rawM * rawM * (3 - 2 * rawM);
      const fade = t > 0.88 ? Math.max(0.05, (1 - t) / 0.12) : 1;
      o.rotation.y = t * Math.PI * 1.1;
      drones.forEach((d, k) => {
        const [cx, cy, cz] = crownPts[k], a = (k / 14) * Math.PI * 2;
        const hx = 5.4 * Math.sin(a) ** 3;
        const hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.34;
        const hz = Math.sin(a * 2 + t * 5) * 0.9;
        d.position.set(cx + (hx - cx) * m, lift + cy + (hy - cy) * m + Math.sin(t * 9 + k) * 0.18, cz + (hz - cz) * m);
        d.scale.setScalar((0.86 + 0.24 * Math.sin(t * 14 + k * 0.6)) * fade);
      });
    }));
  }
  // 特效结束时可能接着生出新特效（火球到顶炸开），新加的要留到下一帧，不能被这一帧的筛选丢掉。
  update(dt) {
    const list = this.items, keep = [];
    this.items = [];
    for (const it of list) { if (it.update(dt, this.camera)) keep.push(it); else it.dispose(); }
    this.items = keep.concat(this.items);
  }
  clear() { for (const it of this.items) it.dispose(); this.items = []; }
}

// 虚线：金色连携线（设施入口 → 成员）、粉色机关绑定线（机关 → 轨道上的桩）。pairs 是 [[起点xyz], [终点xyz]]。
export function dashedLines(pairs, color) {
  const g = group(), m = new THREE.LineDashedMaterial({ color, dashSize: 0.8, gapSize: 0.5, transparent: true, opacity: 0.9 });
  for (const [a, b] of pairs) {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), m);
    line.computeLineDistances(); g.add(line);
  }
  return g;
}
