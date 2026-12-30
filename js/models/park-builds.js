// 游乐园外场建造的模型：按采样点生成的过山车（含 A 字桁架支柱） / 漂流轨道、特效轨段装饰、海豚列车与带水枪贝壳船、站台、四大主题景物与配套设施。
// 轨道网格直接吃 shared/park-tracks.js 的采样点，看到的轨道和检定的是同一条线。
import { THREE, cbox, box, cyl, sph, torus, group, mat, glow, textPlane, rboxGeo, mergeStatic } from '../core/kit.js';
import { segmentOf } from '../shared/park-tracks.js';

const RAINBOW = ['#ff8fa3', '#ffb86b', '#ffe07a', '#8fe3a8', '#7cc8ff', '#b9a2ff'];
const GOLD = '#f2c35b', CREAM = '#fff6e6';
const UP = new THREE.Vector3(0, 1, 0);

// 每个采样点的坐标系：T 沿轨道，L 指向右侧，U 朝上；过山车按转弯率侧倾。
export function frames(samples, bankScale = 0) {
  return samples.map((p) => {
    const T = new THREE.Vector3(p.tx, p.ty, p.tz).normalize();
    const L = new THREE.Vector3().crossVectors(T, UP).normalize();
    if (L.lengthSq() < 1e-6) L.set(1, 0, 0);
    const U = new THREE.Vector3().crossVectors(L, T).normalize();
    const rawBank = p.bankDeg || 0;
    const bank = Math.abs(rawBank) > 0.05
      ? Math.max(-1.15, Math.min(1.15, (rawBank * Math.PI) / 180))
      : Math.max(-0.7, Math.min(0.7, -(p.turn || 0) * bankScale));
    if (bank) { L.applyAxisAngle(T, bank); U.applyAxisAngle(T, bank); }
    return { P: new THREE.Vector3(p.x, p.y, p.z), T, L, U, bank };
  });
}

// 沿轨道扫出一条截面：profile 是 [[右偏, 上偏], ...]，closed 时首尾截面点相连。
function ribbon(fr, profile, material, { closed = false, from = 0, to = fr.length, loop = true } = {}) {
  const pos = [], idx = [], M = profile.length, rows = [];
  for (let i = from; i < to; i++) rows.push(fr[i]);
  if (loop && from === 0 && to === fr.length) rows.push(fr[0]);
  for (const f of rows) for (const [l, u] of profile) pos.push(f.P.x + f.L.x * l + f.U.x * u, f.P.y + f.L.y * l + f.U.y * u, f.P.z + f.L.z * l + f.U.z * u);
  const sides = closed ? M : M - 1;
  for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < sides; k++) {
    const a = r * M + k, b = r * M + ((k + 1) % M), c = a + M, d = b + M;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
const square = (s, dx = 0, dy = 0) => [[dx - s, dy - s], [dx + s, dy - s], [dx + s, dy + s], [dx - s, dy + s]];

function instances(geo, material, list, color) {
  const im = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
  const o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((e, i) => {
    o.position.copy(e.p); o.quaternion.copy(e.q || new THREE.Quaternion()); o.scale.set(...(e.s || [1, 1, 1]));
    o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    if (color) im.setColorAt(i, c.set(e.color || '#ffffff'));
  });
  im.count = list.length;
  im.castShadow = true; im.receiveShadow = true;
  return im;
}
const basisQ = (f) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.L, f.U, f.T.clone().negate()));

// —— 轨道（含过山车箱型脊梁、A字双立柱桁架与海面承台） ——
// nodes 用来给每段上色和挂装饰；返回的 userData 交给进舱玩法：rings / jellies / shutters 都是采样序号。
export function trackMesh(kind, nodes, samples) {
  const g = group(), fr = frames(samples, kind === 'coaster' ? 6 : 0);
  const typeAt = (i) => nodes[samples[i].seg][3];
  if (kind === 'coaster') {
    const rail = mat('#ffffff', { rough: 0.3, metal: 0.28 });
    const spine = mat('#ff85ad', { rough: 0.45, metal: 0.15 });
    g.add(
      ribbon(fr, square(0.075, -0.46), rail, { closed: true }),
      ribbon(fr, square(0.075, 0.46), rail, { closed: true }),
      ribbon(fr, square(0.16, 0, -0.36), spine, { closed: true }),
    );
    const ties = [], brakes = [];
    for (let i = 0; i < fr.length; i += 2) {
      const segType = typeAt(i);
      ties.push({ p: fr[i].P.clone().addScaledVector(fr[i].U, -0.14), q: basisQ(fr[i]), color: segmentOf(segType).color });
      if (i % 4 === 0 && segType === 'brake') {
        for (const s of [-0.15, 0.15]) {
          brakes.push({ p: fr[i].P.clone().addScaledVector(fr[i].L, s).addScaledVector(fr[i].U, -0.05), q: basisQ(fr[i]) });
        }
      }
    }
    g.add(instances(new THREE.BoxGeometry(1.16, 0.08, 0.18), mat('#ffffff'), ties, true));
    if (brakes.length) {
      g.add(instances(new THREE.BoxGeometry(0.08, 0.09, 0.56), glow('#ffb36b', '#ff8c38', 0.45, 1.4), brakes));
    }
  } else {
    g.add(
      ribbon(fr, [[-1.52, 0.62], [-1.38, -0.1], [-0.96, -0.38], [0, -0.46], [0.96, -0.38], [1.38, -0.1], [1.52, 0.62]], mat('#ffe1ec', { side: THREE.DoubleSide, rough: 0.55 })),
      ribbon(fr, [[-1.58, 0.56], [-1.58, 0.76], [-1.34, 0.76]], mat('#ffffff'), {}),
      ribbon(fr, [[1.34, 0.76], [1.58, 0.76], [1.58, 0.56]], mat('#ffffff'), {}),
    );
    const water = ribbon(fr, [[-1.24, 0.05], [1.24, 0.05]], mat('#66d4f2', { opacity: 0.82, rough: 0.08, side: THREE.DoubleSide }));
    water.castShadow = false;
    g.add(water);
  }
  // 支撑桁架系统：每 6m 一组，高架段自动加 A 字斜撑双柱、水平抗风横梁与海面白色承台。
  const legs = [], braces = [], footings = [];
  for (let i = 0; i < fr.length; i += 12) {
    const f = fr[i], top = f.P.y - (kind === 'coaster' ? 0.42 : 0.52), h = top + 1.1;
    if (h <= 0.4) continue;
    const yawQ = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(f.T.x, f.T.z));
    if (kind === 'coaster' && h > 6.5) {
      // 高空 A 字型双立柱 + 多层桁架横梁
      const spread = Math.min(2.4, h * 0.095);
      for (const s of [-1, 1]) {
        const tiltQ = yawQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), s * -0.095));
        legs.push({
          p: new THREE.Vector3(f.P.x + f.L.x * s * (spread * 0.5), top - h / 2, f.P.z + f.L.z * s * (spread * 0.5)),
          q: tiltQ,
          s: [1.05, h * 1.01, 1.05],
        });
      }
      for (let by = top - 3.5; by > 1.5; by -= 5.0) {
        const ratio = (top - by) / h, w = Math.max(0.7, ratio * spread * 1.05);
        braces.push({ p: new THREE.Vector3(f.P.x, by, f.P.z), q: yawQ, s: [w, 0.14, 0.14] });
      }
      footings.push({ p: new THREE.Vector3(f.P.x, -0.88, f.P.z), q: yawQ, s: [spread * 1.35 + 0.8, 0.35, 0.9] });
    } else {
      legs.push({ p: new THREE.Vector3(f.P.x, top - h / 2, f.P.z), q: yawQ, s: [1.15, h, 1.15] });
      footings.push({ p: new THREE.Vector3(f.P.x, -0.88, f.P.z), q: yawQ, s: [0.95, 0.35, 0.95] });
    }
  }
  g.add(instances(new THREE.CylinderGeometry(0.16, 0.22, 1, 8), mat(kind === 'coaster' ? '#ffd0e4' : '#f4e3f0'), legs));
  if (braces.length) g.add(instances(new THREE.BoxGeometry(1, 1, 1), mat('#ffffff'), braces));
  if (footings.length) g.add(instances(new THREE.CylinderGeometry(0.65, 0.8, 1, 10), mat('#fff6e6'), footings));

  const data = { kind, samples, frames: fr, rings: [], jellies: [], shutters: [], splashes: [], launches: [] };
  // 特效轨段装饰：按段落挂在采样点上。
  let last = -99;
  for (let i = 0; i < fr.length; i++) {
    const t = typeAt(i), f = fr[i];
    if (t === 'rainbow' && i - last >= 10) {
      last = i;
      const ring = group();
      ring.position.copy(f.P); ring.quaternion.copy(basisQ(f));
      for (let k = 0; k < 4; k++) {
        ring.add(torus(2.2 - k * 0.13, 0.075, glow(RAINBOW[(data.rings.length + k * 2) % 6], RAINBOW[(data.rings.length + k * 2) % 6], 0.78, 2.2), 0, 0.65, 0, { cast: false }));
      }
      // 拱门两侧蓬松云朵底座与头顶发光水雾球
      for (const s of [-1, 1]) {
        ring.add(
          sph(0.45, '#ffffff', s * 2.05, 0.1, 0, { cast: false }),
          sph(0.32, '#ffe9f2', s * 1.75, 0.25, 0.15, { cast: false }),
        );
      }
      ring.add(sph(0.28, glow('#ffffff', '#8ce2f5', 0.7, 2.0), 0, 2.55, 0, { cast: false }));
      g.add(ring); data.rings.push(i);
    }
    if (t === 'jelly' && i % 8 === 0) {
      const side = (i / 8) % 2 ? 1 : -1, j = group();
      j.position.copy(f.P).addScaledVector(f.L, side * 2.4).addScaledVector(UP, 1.6);
      j.add(
        sph(0.42, glow('#ffd3ee', '#ff8fd0', 0.75, 2.6), 0, 0, 0),
        torus(0.38, 0.04, glow('#bfe8f4', '#7cc8ff', 0.7, 2.0), 0, -0.14, 0, { rx: Math.PI / 2, cast: false }),
      );
      for (const d of [-0.22, 0, 0.22]) j.add(cbox(0.035, 0.68, 0.035, '#ffc0e4', d, -0.52, 0, { cast: false }));
      j.children[0].scale.y = 0.72;
      g.add(j); data.jellies.push({ i, mesh: j });
    }
    if (t === 'splash' && i % 10 === 0) {
      data.splashes.push(i);
      // 贴海掠浪段两侧安装浪花导流飞翼与水波光环，让玩家远远就能认出掠浪区
      const wave = group();
      wave.position.copy(f.P); wave.quaternion.copy(basisQ(f));
      for (const s of [-1, 1]) {
        wave.add(cbox(0.42, 0.25, 0.8, glow('#dff8ff', '#7cc8ff', 0.65, 1.8), s * 1.15, 0.2, 0, { r: 0.08, rz: s * -0.45, cast: false }));
      }
      g.add(wave);
    }
    if (t === 'launch') { if (!data.launches.length || i - data.launches.at(-1) > 1) data.launches.push(i); }
    const next = typeAt((i + 1) % fr.length);
    if (t === 'shutter' && next !== 'shutter') {
      const cam = group();
      cam.position.copy(f.P).addScaledVector(f.L, 2.6);
      cam.add(
        cyl(0.1, 0.13, 2.7, '#7a5a48', 0, -1.2, 0, { seg: 8 }),
        cbox(0.82, 0.58, 0.45, '#ff8fa3', 0, 1.62, 0, { r: 0.12 }),
        cbox(0.7, 0.46, 0.48, '#fff6e6', 0, 1.62, 0, { r: 0.08 }),
        cyl(0.2, 0.2, 0.26, '#26323a', 0, 1.62, 0, { rx: Math.PI / 2, seg: 12 }),
        torus(0.21, 0.035, GOLD, 0, 1.62, 0.14, { cast: false }),
        sph(0.22, glow('#ffffff', '#fff1a8', 0.85, 2.8), 0.28, 2.02, 0),
        // 大喵相机耳朵
        cyl(0, 0.14, 0.22, '#ff8fa3', -0.25, 2.0, 0, { seg: 4 }),
        cyl(0, 0.14, 0.22, '#ff8fa3', 0.25, 2.0, 0, { seg: 4 }),
      );
      cam.lookAt(f.P.x, cam.position.y, f.P.z);
      g.add(cam); data.shutters.push(i);
    }
    // 弹射段中间一排发光磁条，爬升段一排链节，都贴着轨面。
    const strip = t === 'launch' && i % 3 === 0 ? cbox(0.28, 0.06, 0.55, glow('#c7b2ff', '#9b7bff', 0.85, 2.4), 0, 0, 0, { cast: false })
      : t === 'chain' && i % 2 === 0 ? cbox(0.16, 0.055, 0.24, '#5a5f68', 0, 0, 0, { cast: false }) : null;
    if (strip) { strip.position.copy(f.P).addScaledVector(f.U, kind === 'coaster' ? -0.08 : -0.38); strip.quaternion.copy(basisQ(f)); g.add(strip); }
  }
  g.userData = data;
  return g;
}

// —— 站台（带童话尖顶雨棚、检票栏杆、暖光吊灯与登车台阶） ——
export function trackStation(kind, station) {
  const [x, z, y] = station, g = group(x, 0, z), dir = kind === 'coaster' ? -1 : 1, floor = y - 0.75;
  const deck = kind === 'coaster' ? '#ffe1ec' : '#e8f6ff', accent = kind === 'coaster' ? '#ff8fa3' : '#65c2f5';
  // 站台主甲板与金边装饰（严格分层：[floor-0.34, floor-0.26] 金边底座 -> [floor-0.26, floor+0.02] 站台甲板）
  g.add(
    box(3.52, 0.08, 9.52, GOLD, dir * 2.4, floor - 0.34, 0, { r: 0.04 }),
    box(3.4, 0.28, 9.4, deck, dir * 2.4, floor - 0.26, 0, { r: 0.1 }),
  );
  // 站台候车护栏与检票口
  for (const pz of [-4.4, 4.4]) {
    g.add(cbox(3.2, 0.72, 0.12, '#ffffff', dir * 2.4, floor + 0.38, pz, { r: 0.04 }));
  }
  for (const [px, pz] of [[1.0, -4.2], [3.8, -4.2], [1.0, 4.2], [3.8, 4.2]]) {
    g.add(
      cyl(0.2, 0.24, floor + 0.86, '#ffffff', dir * px, -1.2, pz, { seg: 10 }),
      cyl(0.15, 0.15, 2.9, '#ffffff', dir * px, floor + 0.02, pz, { seg: 10 }),
      sph(0.2, glow('#fff4bd', GOLD, 0.65, 2.2), dir * px, floor + 2.68, pz),
    );
  }
  const steps = Math.max(2, Math.round(floor / 0.32));
  for (let k = 0; k < steps; k++) {
    const sx = dir * (4.35 + k * 0.65), sy = floor - 0.3 - (k + 1) * (floor - 0.2) / steps;
    g.add(
      box(0.88, 0.15, 2.4, k % 2 ? '#e5be96' : '#d9b08a', sx, sy, 0, { r: 0.04 }),
      cbox(0.1, 0.62, 0.1, '#ffffff', sx, sy + 0.46, -1.15, { r: 0.02 }),
      cbox(0.1, 0.62, 0.1, '#ffffff', sx, sy + 0.46, 1.15, { r: 0.02 }),
    );
  }
  // 双层波浪顶棚与霓虹招牌（严格分层：[floor+2.92, floor+3.14] -> [floor+3.14, floor+3.34]）
  g.add(
    box(3.9, 0.22, 9.8, accent, dir * 2.4, floor + 2.92, 0, { r: 0.1 }),
    box(3.3, 0.2, 9.0, CREAM, dir * 2.4, floor + 3.14, 0, { r: 0.08 }),
    sph(0.28, GOLD, dir * 2.4, floor + 3.52, -2.5),
    sph(0.28, GOLD, dir * 2.4, floor + 3.52, 2.5),
  );
  const title = textPlane(kind === 'coaster' ? '🐬 海豚海上过山车' : '🐚 星光贝壳水道', { size: 56, height: 0.62, color: '#ffffff', bg: accent, weight: 700 });
  title.position.set(dir * 4.42, floor + 3.05, 0);
  title.rotation.y = dir * Math.PI / 2;
  g.add(title);
  mergeStatic(g, [], { bakeColors: true });
  return g;
}

// —— 车厢与船：双节海豚过山车编组 & 带旋转海螺水枪的珍珠贝壳船 ——
export function dolphinCar() {
  const g = group(), pink = '#ff9ec0', belly = '#fff5f8';
  // 领航车头：圆润海豚头部、微笑吻部、背鳍、两侧胸鳍与金色安全压杆
  g.add(
    cbox(1.26, 0.58, 2.3, pink, 0, 0.36, 0, { r: 0.28 }),
    cbox(1.18, 0.2, 2.15, belly, 0, 0.18, 0, { r: 0.1 }),
    cbox(0.95, 0.54, 0.96, pink, 0, 0.64, -1.22, { r: 0.38 }),
    cbox(0.32, 0.2, 0.48, '#ffe1ec', 0, 0.52, -1.78, { r: 0.1 }),
    // 背鳍与两侧流线胸鳍
    cbox(0.14, 0.62, 0.55, '#ff7fa8', 0, 1.02, 0.95, { r: 0.06, rx: 0.42 }),
    cbox(0.55, 0.1, 0.45, '#ff7fa8', -0.72, 0.32, -0.5, { r: 0.04, rz: 0.35, ry: 0.25 }),
    cbox(0.55, 0.1, 0.45, '#ff7fa8', 0.72, 0.32, -0.5, { r: 0.04, rz: -0.35, ry: -0.25 }),
    // 海豚眼睛与高光
    sph(0.09, '#26323a', 0.38, 0.78, -1.46),
    sph(0.09, '#26323a', -0.38, 0.78, -1.46),
    sph(0.035, '#ffffff', 0.41, 0.82, -1.52, { cast: false }),
    sph(0.035, '#ffffff', -0.41, 0.82, -1.52, { cast: false }),
    // 车头星光前大灯
    sph(0.12, glow('#fff6c8', GOLD, 0.85, 2.2), 0, 0.66, -1.76, { cast: false }),
  );
  for (const z of [-0.3, 0.55]) {
    g.add(
      cbox(1.04, 0.28, 0.56, CREAM, 0, 0.62, z, { r: 0.09 }),
      cbox(1.08, 0.09, 0.09, GOLD, 0, 1.15, z - 0.28, { r: 0.03 }),
    );
  }
  for (const sx of [-0.54, 0.54]) for (const z of [-0.72, 0.72]) {
    g.add(cyl(0.14, 0.14, 0.16, '#5a5f68', sx, 0.06, z, { rz: Math.PI / 2, seg: 10 }));
  }
  // 车尾连接器与浪花尾翼
  g.add(
    cbox(0.9, 0.12, 0.4, '#ff7fa8', 0, 0.55, 1.32, { r: 0.05, rx: -0.25 }),
    torus(0.22, 0.05, glow('#bfe8f4', '#7cc8ff', 0.75, 2.0), 0, 0.38, 1.18, { cast: false }),
  );
  return g;
}

export function sandbagCar() {
  const g = group();
  g.add(cbox(1.15, 0.42, 2.1, '#9aa4b2', 0, 0.3, 0, { r: 0.12 }));
  for (let k = 0; k < 4; k++) {
    const sx = k % 2 ? 0.25 : -0.25, sz = -0.45 + Math.floor(k / 2) * 0.9;
    g.add(
      cbox(0.42, 0.36, 0.5, '#e7dcc4', sx, 0.65, sz, { r: 0.12 }),
      sph(0.18, '#ffd46a', sx, 0.96, sz),
      cyl(0, 0.07, 0.14, '#ffb52e', sx - 0.1, 1.12, sz, { seg: 4 }),
      cyl(0, 0.07, 0.14, '#ffb52e', sx + 0.1, 1.12, sz, { seg: 4 }),
    );
  }
  return g;
}

export function shellBoat() {
  const g = group();
  g.add(
    cbox(1.76, 0.52, 2.36, '#ffd6e4', 0, 0.16, 0, { r: 0.38 }),
    cbox(1.84, 0.16, 2.44, '#ffffff', 0, 0.36, 0, { r: 0.12 }),
    cbox(1.44, 0.22, 1.94, '#fff6e6', 0, 0.44, 0.05, { r: 0.14 }),
  );
  // 船尾扇形珍珠贝壳靠背
  for (let k = -3; k <= 3; k++) {
    g.add(cbox(0.22, 0.62 - Math.abs(k) * 0.06, 0.14, k % 2 ? '#f5d9d2' : '#ffbfd2', k * 0.24, 0.58, 1.12, { r: 0.06, rz: -k * 0.12 }));
  }
  // 船头可旋转「黄金海螺泡泡水枪炮台」
  const gun = group(0, 0.68, -1.06);
  gun.add(
    cyl(0.18, 0.22, 0.22, GOLD, 0, -0.1, 0, { seg: 12 }),
    sph(0.18, '#7cc8ff', 0, 0.1, 0),
    cyl(0.08, 0.12, 0.52, GOLD, 0, 0.14, -0.26, { rx: Math.PI / 2, seg: 12 }),
    torus(0.11, 0.03, glow('#ffffff', '#7cc8ff', 0.8, 2.0), 0, 0.14, -0.52, { cast: false }),
  );
  g.add(gun);
  g.userData.gun = gun;
  return g;
}

// —— 海鸥号观光渡轮：白船身、海鸥红蓝条纹、二层观景甲板、救生圈与浪花尾迹 ——
export function ferryBoat() {
  const g = group();
  g.add(
    cbox(7.2, 1.25, 2.7, '#ffffff', 0, 0.32, 0, { r: 0.42 }),
    cbox(7.3, 0.26, 2.8, '#ff7f7f', 0, 0.58, 0, { r: 0.1 }),
    cbox(4.2, 1.22, 2.15, '#f3f6f8', -0.4, 1.42, 0, { r: 0.22 }),
  );
  for (let k = 0; k < 5; k++) {
    g.add(
      cbox(0.52, 0.46, 0.06, glow('#bfe8ff', '#7fb6e8', 0.4, 1.4), -2 + k * 0.8, 1.5, 1.08, { r: 0.05 }),
      cbox(0.52, 0.46, 0.06, glow('#bfe8ff', '#7fb6e8', 0.4, 1.4), -2 + k * 0.8, 1.5, -1.08, { r: 0.05 }),
    );
  }
  for (const s of [-1.38, 1.38]) {
    g.add(torus(0.24, 0.06, '#ff7f7f', 1.2, 0.85, s, { cast: false }));
  }
  g.add(
    cbox(4.4, 0.14, 2.35, '#d9b08a', -0.4, 2.06, 0, { r: 0.05 }),
    cyl(0.06, 0.06, 1.5, '#ffffff', 1.6, 2.1, 0, { seg: 8 }),
    cbox(0.75, 0.46, 0.03, '#ffd46a', 1.98, 3.15, 0, {}),
    cyl(0.32, 0.36, 0.85, '#ff7f7f', -2, 2.1, 0, { seg: 14 }),
    cyl(0.34, 0.34, 0.18, '#26323a', -2, 2.82, 0, { seg: 14 }),
  );
  return g;
}

// —— 建造模式 3D 岛屿网格线（单次 DrawCall 顶点着色）与占地矩阵底座 ——
function buildParkGridOverlay(zLv = 1) {
  const seen = new Set(), pos = [], col = [];
  const addEdge = (x1, z1, x2, z2) => {
    const k = `${x1},${z1},${x2},${z2}`;
    if (seen.has(k)) return;
    seen.add(k);
    const major = (x1 === x2 && Math.abs(x1 - 0.5) % 5 === 0) || (z1 === z2 && Math.abs(z1 - 0.5) % 5 === 0);
    const c = major ? [1.0, 0.96, 0.82] : [0.92, 0.99, 0.95];
    pos.push(x1, 0.22, z1, x2, 0.22, z2);
    col.push(...c, ...c);
  };
  for (let x = -35; x <= 35; x++) {
    for (let z = -48; z <= 24; z++) {
      const d1 = Math.hypot(x, z + 2);
      const ok = (d1 < 24.8 && d1 >= 7.2 && Math.hypot(Math.abs(x) - 2.5, z + 9.2) >= 1.6)
        || (zLv >= 2 && Math.hypot(x, z + 39) < 7.6)
        || (zLv >= 3 && Math.hypot(x + 26, z + 26) < 7.0)
        || (zLv >= 4 && Math.hypot(x - 26, z + 26) < 7.0);
      if (!ok) continue;
      addEdge(x - 0.5, z - 0.5, x + 0.5, z - 0.5);
      addEdge(x - 0.5, z + 0.5, x + 0.5, z + 0.5);
      addEdge(x - 0.5, z - 0.5, x - 0.5, z + 0.5);
      addEdge(x + 0.5, z - 0.5, x + 0.5, z + 0.5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false }));
  lines.raycast = () => {};
  lines.userData.isGridOverlay = true;
  lines.userData.zLv = zLv;
  return lines;
}

function buildFootprintMatrix(cols = 1, rows = 1, ok = true, { showArrow = true, arrowZ = 1, radius = 0 } = {}) {
  const g = group(), c = Math.max(1, Math.round(cols)), r = Math.max(1, Math.round(rows));
  const cellMat = mat(ok ? '#4cd97b' : '#ff6b7a', { opacity: 0.62, emissive: ok ? '#3be8b0' : '#ff4d6d', ei: 0.65 });
  const cells = [];
  for (let ix = 0; ix < c; ix++) {
    for (let iz = 0; iz < r; iz++) {
      const cx = ix - (c - 1) * 0.5, cz = iz - (r - 1) * 0.5;
      if (radius > 0 && Math.hypot(cx, cz) > radius - 0.15) continue;
      cells.push([cx, cz]);
    }
  }
  const im = new THREE.InstancedMesh(rboxGeo(0.86, 0.018, 0.86, 0.02), cellMat, Math.max(1, cells.length));
  const m4 = new THREE.Matrix4();
  cells.forEach(([cx, cz], i) => im.setMatrixAt(i, m4.makeTranslation(cx, 0.025, cz)));
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = false; im.receiveShadow = false;
  g.add(im);
  if (radius <= 0) {
    for (const s of [-1, 1]) {
      g.add(
        cbox(c + 0.06, 0.026, 0.045, cellMat, 0, 0.032, s * r * 0.5, { r: 0.01, cast: false, receive: false }),
        cbox(0.045, 0.026, r + 0.06, cellMat, s * c * 0.5, 0.032, 0, { r: 0.01, cast: false, receive: false }),
      );
    }
  }
  if (showArrow) {
    const dir = arrowZ >= 0 ? 1 : -1, az = dir * (r * 0.5 + 0.38);
    const arrowMat = glow(ok ? '#ffe58a' : '#ff6b7a', ok ? '#ffbf2e' : '#ff4d6d', 0.9, 2.2);
    g.add(
      cbox(0.11, 0.028, 0.34, arrowMat, 0, 0.038, az - dir * 0.06, { r: 0.015, cast: false, receive: false }),
      cbox(0.09, 0.028, 0.26, arrowMat, -0.085, 0.04, az + dir * 0.06, { r: 0.015, ry: dir * (Math.PI / 4), cast: false, receive: false }),
      cbox(0.09, 0.028, 0.26, arrowMat, 0.085, 0.04, az + dir * 0.06, { r: 0.015, ry: -dir * (Math.PI / 4), cast: false, receive: false }),
    );
  }
  g.traverse((ch) => { ch.raycast = () => {}; });
  g.userData.isFootprint = true;
  return g;
}
pathTileMesh.gridOverlay = buildParkGridOverlay;
pathTileMesh.footprint = buildFootprintMatrix;

// —— 景物 ——
const SCENERY_MODELS = {
  mc_flower: () => group(0, 0, 0, cyl(0.6, 0.45, 0.5, '#ffd0dc', 0, 0, 0, { seg: 12 }), cyl(0.62, 0.62, 0.1, '#fff6e6', 0, 0.5, 0, { seg: 12 }), sph(0.22, '#ff8fa3', -0.2, 0.75, 0), sph(0.2, '#ffe07a', 0.22, 0.72, 0.1), sph(0.18, '#ffffff', 0, 0.78, -0.22), sph(0.07, '#e0566f', 0, 1.05, 0)),
  mc_lamp: () => group(0, 0, 0, cyl(0.25, 0.3, 0.1, '#f4e3f0', 0, 0, 0, { seg: 12 }), cyl(0.06, 0.06, 2.4, '#ffffff', 0, 0.1, 0, { seg: 8 }), cyl(0.28, 0.06, 0.45, '#e0a868', 0, 2.4, 0, { seg: 12 }), sph(0.24, glow('#ffe1ec', '#ff9fbf', 0.7, 2.6), 0, 3.0, 0), sph(0.21, glow('#fff5d8', '#ffd78a', 0.7, 2.6), 0, 3.35, 0)),
  mc_arch: () => { const g = group(); for (const s of [-1, 1]) g.add(cyl(0.16, 0.18, 2.4, '#ffffff', s * 1.4, 0, 0, { seg: 8 })); for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; g.add(cbox(0.5, 0.26, 0.5, RAINBOW[k % 6], Math.cos(a) * 1.4, 2.4 + Math.sin(a) * 1.1, 0, { r: 0.12 })); } return g; },
  mc_music: () => { const g = group(0, 0, 0, cyl(0.5, 0.6, 0.5, '#ff9fbf', 0, 0, 0, { seg: 12 }), cyl(0.05, 0.05, 1.6, '#ffffff', 0, 0.5, 0, { seg: 8 })); for (let k = 0; k < 4; k++) g.add(cbox(0.7, 0.05, 0.3, RAINBOW[k], Math.cos(k * Math.PI / 2) * 0.35, 2.1, Math.sin(k * Math.PI / 2) * 0.35, { ry: -k * Math.PI / 2, rz: 0.4 })); g.add(sph(0.15, GOLD, 0, 2.15, 0)); return g; },
  mc_statue: () => group(0, 0, 0, cyl(0.9, 1.0, 0.4, '#fff6e6', 0, 0, 0, { seg: 14 }), sph(0.8, '#ffd6e4', 0, 1.2, 0), sph(0.6, '#ffe9f0', 0.55, 1.6, 0.2), sph(0.55, '#ffc9dc', -0.5, 1.7, -0.1), sph(0.5, '#ffffff', 0, 2.2, 0), cyl(0.06, 0.06, 0.6, '#f3e4c8', 0, 0.4, 0, { seg: 6 })),
  mm_shell: () => group(0, 0, 0, cyl(0.55, 0.6, 0.35, '#efe3d4', 0, 0, 0, { seg: 12 }), cbox(0.9, 0.55, 0.12, '#f5d9d2', 0, 0.62, -0.25, { r: 0.1, rx: -0.4 }), sph(0.18, glow('#ffffff', '#ffe0a3', 0.6, 1.8), 0, 0.52, 0.05), sph(0.18, '#9ad08a', 0.3, 0.45, 0.25)),
  mm_lamp: () => { const g = group(0, 0, 0, cyl(0.2, 0.26, 0.1, '#5a7fa8', 0, 0, 0, { seg: 10 }), cbox(0.04, 2.2, 0.04, '#bfe8f4', 0, 1.2, 0, {}), sph(0.42, glow('#ffd3ee', '#ff8fd0', 0.7, 2.6), 0, 2.6, 0)); g.children[2].scale.y = 0.7; for (const d of [-0.2, 0, 0.2]) g.add(cbox(0.03, 0.6, 0.03, '#ffc0e4', d, 2.15, 0, { cast: false })); return g; },
  mm_arch: () => { const g = group(); for (let k = 0; k <= 9; k++) { const a = (k / 9) * Math.PI; g.add(cbox(0.3, 0.9, 0.3, k % 2 ? '#f27fa0' : '#ff9f7a', Math.cos(a) * 1.4, 1.2 + Math.sin(a) * 1.6, 0, { r: 0.12, rz: a - Math.PI / 2 })); } g.add(cbox(2.4, 2.2, 0.05, mat('#9fdcf2', { opacity: 0.4 }), 0, 1.4, 0, { cast: false })); return g; },
  mm_music: () => group(0, 0, 0, cyl(0.5, 0.6, 0.4, '#9a958b', 0, 0, 0, { seg: 9 }), cyl(0.1, 0.45, 1.6, '#f5d9d2', 0, 0.4, 0, { seg: 12 }), torus(0.36, 0.08, '#efc5c0', 0, 1.9, 0, { rx: Math.PI / 2 }), sph(0.12, glow('#bfe8f4', '#7cc8ff', 0.6, 2), 0, 2.1, 0)),
  mm_statue: () => group(0, 0, 0, cyl(0.9, 1.1, 0.5, '#9a958b', 0, 0, 0, { seg: 10 }), cyl(0.3, 0.5, 1.2, '#7fd0c4', 0, 0.5, 0, { seg: 10 }), sph(0.32, '#ffe1cf', 0, 2.0, 0), cbox(0.5, 0.9, 0.2, '#f27fa0', 0, 2.1, -0.15, { r: 0.1 }), torus(0.4, 0.05, GOLD, 0.55, 1.7, 0.1), cbox(0.05, 0.7, 0.05, GOLD, 0.55, 1.7, 0.1)),
  sk_flower: () => { const g = group(0, 0, 0, cyl(0.6, 0.6, 0.25, '#6f9f6a', 0, 0, 0, { seg: 12 })); for (let k = 0; k < 6; k++) g.add(sph(0.08, glow('#fff6b0', '#ffe066', 0.8, 2.6), Math.cos(k) * 0.4, 0.6 + (k % 3) * 0.2, Math.sin(k) * 0.4)); return g; },
  sk_lamp: () => group(0, 0, 0, cyl(0.22, 0.28, 0.1, '#3f4a7a', 0, 0, 0, { seg: 12 }), cyl(0.07, 0.07, 2.6, '#c9b56a', 0, 0.1, 0, { seg: 8 }), cyl(0.3, 0.3, 0.4, glow('#e8e4ff', '#a9a0ff', 0.7, 2.6), 0, 2.6, 0, { seg: 12 }), cyl(0, 0.38, 0.5, '#3f4a7a', 0, 3.0, 0, { seg: 12 }), sph(0.1, GOLD, 0, 3.55, 0)),
  sk_arch: () => { const g = group(); for (const s of [-1, 1]) g.add(cyl(0.14, 0.16, 2.6, GOLD, s * 1.4, 0, 0, { seg: 8 })); g.add(torus(1.4, 0.1, GOLD, 0, 2.6, 0, { cast: false }), torus(0.5, 0.12, glow('#fff3b0', '#ffd257', 0.6, 2.2), 0, 3.6, 0)); return g; },
  sk_music: () => group(0, 0, 0, cyl(0.6, 0.7, 0.4, '#3f4a7a', 0, 0, 0, { seg: 12 }), cbox(0.12, 1.4, 0.12, '#c9b56a', 0, 1.1, 0, {}), cyl(0.18, 0.26, 1.4, '#c9b56a', 0.2, 1.5, 0, { rz: -0.9, seg: 10 }), sph(0.1, glow('#fff3b0', '#ffd257', 0.6, 2), 0.75, 2.0, 0)),
  sk_statue: () => group(0, 0, 0, cyl(1.0, 1.1, 0.5, '#e8f6ff', 0, 0, 0, { seg: 16 }), cyl(0.85, 0.85, 0.06, mat('#9fdcf2', { opacity: 0.7 }), 0, 0.45, 0, { seg: 16, cast: false }), cbox(0.4, 0.5, 0.9, mat('#e8e4ff', { opacity: 0.85, rough: 0.2 }), 0, 1.0, 0, { r: 0.15 }), cbox(0.25, 0.45, 0.3, mat('#e8e4ff', { opacity: 0.85, rough: 0.2 }), 0, 1.4, 0.45, { r: 0.1 }), cyl(0, 0.06, 0.4, GOLD, 0, 1.75, 0.55, { seg: 6, rx: 0.4 })),
  pr_barrel: () => group(0, 0, 0, cyl(0.35, 0.35, 0.7, '#a8784a', -0.3, 0, 0, { seg: 12 }), cyl(0.35, 0.35, 0.7, '#9b6a40', 0.35, 0, 0.1, { seg: 12 }), cyl(0.3, 0.3, 0.6, '#a8784a', 0, 0.7, 0.05, { seg: 12 }), torus(0.36, 0.03, '#5a5f68', -0.3, 0.35, 0, { rx: Math.PI / 2 }), cbox(0.1, 0.9, 0.1, '#5a5f68', 0.7, 0.45, -0.3, {})),
  pr_lamp: () => group(0, 0, 0, cyl(0.1, 0.14, 2.4, '#7a5a48', 0, 0, 0, { seg: 8 }), cyl(0.22, 0.12, 0.3, '#5a4036', 0, 2.4, 0, { seg: 10 }), sph(0.22, glow('#ffd27a', '#ff8a2a', 0.8, 2.8), 0, 2.85, 0)),
  pr_arch: () => { const g = group(); for (const s of [-1, 1]) g.add(cyl(0.12, 0.14, 3.0, '#7a5a48', s * 1.5, 0, 0, { seg: 8 })); g.add(cbox(3.2, 0.06, 0.06, '#e7dcc4', 0, 2.9, 0, {})); for (let k = 0; k < 6; k++) g.add(cbox(0.36, 0.5, 0.02, RAINBOW[k], -1.25 + k * 0.5, 2.6, 0, { cast: false })); return g; },
  pr_music: () => group(0, 0, 0, cbox(1.0, 0.5, 0.8, '#7a5a48', 0, 0.25, 0, { r: 0.1 }), cyl(0.2, 0.3, 1.4, '#c9973f', 0, 0.9, 0.2, { rx: -1.1, seg: 12, metal: 0.4 }), torus(0.3, 0.06, '#5a5f68', 0.5, 0.3, 0, { ry: Math.PI / 2 }), torus(0.3, 0.06, '#5a5f68', -0.5, 0.3, 0, { ry: Math.PI / 2 })),
  pr_statue: () => { const g = group(0, 0, 0, cyl(1.2, 1.5, 0.8, '#6f7a80', 0, 0, 0, { seg: 9 })); for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; for (let j = 0; j < 4; j++) g.add(sph(0.3 - j * 0.05, '#9b7bc8', Math.cos(a) * (0.6 + j * 0.15), 1.0 + j * 0.55, Math.sin(a) * (0.6 + j * 0.15))); } return g; },
  fc_bench: () => group(0, 0, 0, cbox(1.8, 0.12, 0.6, '#d6ae76', 0, 0.5, 0, { r: 0.04 }), cbox(1.8, 0.6, 0.1, '#f5d9d2', 0, 0.9, -0.3, { r: 0.04 }), box(0.12, 0.45, 0.5, '#ffffff', -0.8, 0, 0, { r: 0.03 }), box(0.12, 0.45, 0.5, '#ffffff', 0.8, 0, 0, { r: 0.03 })),
  fc_canopy: () => { const g = group(); for (const [x, z] of [[-1.3, -0.8], [1.3, -0.8], [-1.3, 0.8], [1.3, 0.8]]) g.add(cyl(0.08, 0.08, 2.6, '#ffffff', x, 0, z, { seg: 8 })); g.add(cbox(3.0, 0.1, 2.0, '#ffffff', 0, 2.65, 0, { r: 0.04 })); for (let k = 0; k < 10; k++) g.add(sph(0.2, k % 2 ? '#b9a2ff' : '#d8c9ff', -1.3 + (k % 5) * 0.65, 2.4, (k < 5 ? -0.6 : 0.6))); return g; },
  fc_lemon: () => group(0, 0, 0, box(1.8, 1.0, 0.8, '#ffe07a', 0, 0, 0, { r: 0.08 }), cbox(2.0, 0.1, 1.0, '#ffffff', 0, 1.05, 0, { r: 0.03 }), cyl(0.05, 0.05, 1.4, '#ffffff', -0.85, 1.05, 0.35, { seg: 6 }), cyl(0.05, 0.05, 1.4, '#ffffff', 0.85, 1.05, 0.35, { seg: 6 }), cbox(2.1, 0.12, 1.1, '#8fe3a8', 0, 2.5, 0.2, { r: 0.05 }), cyl(0.18, 0.15, 0.4, mat('#fff3a8', { opacity: 0.8 }), 0.3, 1.1, 0, { seg: 10 })),
  fc_balloon: () => { const g = group(0, 0, 0, box(1.2, 0.7, 0.8, '#7cc8ff', 0, 0, 0, { r: 0.06 }), cbox(1.3, 0.08, 0.9, '#ffffff', 0, 0.74, 0, { r: 0.03 }), cyl(0.04, 0.04, 1.6, '#ffffff', 0, 0.78, 0, { seg: 6 })); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.add(cbox(0.01, 0.8, 0.01, '#ffffff', Math.cos(a) * 0.25, 2.6, Math.sin(a) * 0.25, { cast: false }), sph(0.24, glow(RAINBOW[k], RAINBOW[k], 0.4, 1.6), Math.cos(a) * 0.4, 3.1, Math.sin(a) * 0.4)); } return g; },
  tr_fountain: () => group(0, 0, 0, cyl(0.9, 1.0, 0.4, '#ffe9ee', 0, 0, 0, { seg: 16 }), cyl(0.75, 0.75, 0.06, mat('#9fdcf2', { opacity: 0.8 }), 0, 0.36, 0, { seg: 16, cast: false }), cyl(0.18, 0.25, 0.7, '#ffffff', 0, 0.4, 0, { seg: 10 }), torus(0.4, 0.06, glow('#ffe07a', '#ffb52e', 0.5, 2), 0, 1.1, 0, { rx: Math.PI / 2 })),
  tr_confetti: () => group(0, 0, 0, cyl(0.45, 0.5, 0.3, '#f5d9d2', 0, 0, 0, { seg: 12 }), cyl(0.28, 0.2, 1.0, '#ff7fa8', 0, 0.3, 0, { seg: 12, rx: 0.15 }), torus(0.28, 0.05, GOLD, 0, 1.25, 0.08, { rx: Math.PI / 2 }), sph(0.12, '#ffe07a', 0, 1.35, 0.1)),
  tr_bubble: () => group(0, 0, 0, box(1.0, 0.7, 0.8, '#b9a2ff', 0, 0, 0, { r: 0.1 }), cyl(0.12, 0.2, 0.5, '#ffffff', 0, 0.7, 0, { seg: 10 }), torus(0.35, 0.06, '#ffffff', 0, 1.5, 0), sph(0.3, mat('#e8f8ff', { opacity: 0.45, rough: 0.05 }), 0.5, 1.9, 0), sph(0.2, mat('#e8f8ff', { opacity: 0.45, rough: 0.05 }), -0.3, 2.3, 0.1)),
  tr_dolphin: () => { const g = group(0, 0, 0, cyl(1.0, 1.1, 0.5, '#e8f6ff', 0, 0, 0, { seg: 16 }), sph(0.55, '#7cc8ff', 0, 1.2, 0), cbox(0.4, 0.12, 0.25, '#7cc8ff', -0.7, 1.6, 0, { rz: 0.7 }), cbox(0.12, 0.35, 0.12, '#7cc8ff', 0, 1.6, 0, { rz: -0.3 })); g.children[1].scale.set(1.6, 0.7, 0.7); g.children[1].rotation.z = 0.5; return g; },
  fc_cotton: () => group(0, 0, 0, box(1.2, 0.8, 0.8, '#ffffff', 0, 0.15, 0, { r: 0.06 }), cyl(0.15, 0.15, 0.08, '#5a4036', -0.4, 0.08, 0.42, { rx: Math.PI / 2 }), cyl(0.15, 0.15, 0.08, '#5a4036', 0.4, 0.08, 0.42, { rx: Math.PI / 2 }), cyl(0.3, 0.2, 0.2, '#dfe6ea', 0, 0.95, 0, { seg: 12 }), sph(0.4, '#ffc9dc', 0, 1.45, 0)),
  fc_hedge: () => {
    const g = group(0, 0, 0,
      box(1.86, 0.16, 0.76, '#f4efe6', 0, 0, 0, { r: 0.06 }),
      box(1.92, 0.12, 0.82, '#fff9f2', 0, 0.16, 0, { r: 0.05 }),
      sph(0.12, '#efe5d8', -0.82, 0.28, 0), sph(0.12, '#efe5d8', 0.82, 0.28, 0),
      box(1.74, 0.92, 0.58, '#5eb870', 0, 0.28, 0, { r: 0.24 }),
      sph(0.34, '#6ec97f', 0, 1.18, 0), sph(0.3, '#5eb870', -0.52, 1.12, 0), sph(0.3, '#5eb870', 0.52, 1.12, 0),
      sph(0.24, '#7cd48b', -0.26, 0.98, 0.16), sph(0.24, '#7cd48b', 0.26, 0.98, -0.16),
    );
    for (const [fx, fy, fz, col] of [
      [-0.62, 0.82, 0.3, '#ff9ec0'], [-0.18, 1.12, 0.28, '#fff6fa'], [0.24, 0.74, 0.31, '#ff9ec0'], [0.64, 1.02, 0.27, '#fff6fa'],
      [-0.44, 0.96, -0.29, '#fff6fa'], [0.06, 0.78, -0.3, '#ff9ec0'], [0.5, 1.06, -0.28, '#fff6fa'], [0, 1.46, 0.06, '#ff9ec0'],
    ]) g.add(sph(0.068, col, fx, fy, fz, { cast: false }));
    return g;
  },
  // —— 新增小卖部、美食屋台、纪念品屋与便民设施（洗手间、医务站、分类垃圾桶），全部严格分层零共面 ——
  sh_burger: () => {
    const g = group();
    g.add(
      box(2.5, 1.85, 1.85, '#fff6e6', 0, 0, 0, { r: 0.12 }),
      box(2.7, 0.26, 2.05, '#ff8a5b', 0, 1.85, 0, { r: 0.08 }),
      box(2.2, 0.82, 0.36, '#ff8a5b', 0, 0, 1.1, { r: 0.06 }),
      box(2.32, 0.1, 0.44, '#ffffff', 0, 0.82, 1.12, { r: 0.04 }),
      // 屋顶巨型 3D 芝士汉堡招牌（面包底 [2.11,2.31] + 肉饼 [2.31,2.46] + 芝士 [2.46,2.51] + 生菜 [2.51,2.58] + 芝麻面包顶）
      cyl(0.66, 0.6, 0.2, '#e5a255', 0, 2.11, 0, { seg: 18 }),
      cyl(0.7, 0.7, 0.15, '#7a4528', 0, 2.31, 0, { seg: 18 }),
      box(1.06, 0.05, 1.06, '#ffd447', 0, 2.46, 0, { r: 0.02, ry: Math.PI / 4 }),
      cyl(0.68, 0.72, 0.07, '#7bc97f', 0, 2.51, 0, { seg: 18 }),
      sph(0.66, '#e5a255', 0, 2.66, 0),
    );
    g.children.at(-1).scale.y = 0.52;
    const plate = textPlane('🍔 噗灵芝士堡', { size: 48, height: 0.44, color: '#ffffff', bg: '#ff6b4a', weight: 700 });
    plate.position.set(0, 1.58, 0.98);
    g.add(plate);
    return g;
  },
  sh_takoyaki: () => {
    const g = group();
    g.add(
      box(2.2, 0.96, 1.45, '#9b6a43', 0, 0, 0, { r: 0.08 }),
      box(2.36, 0.1, 1.6, '#f2d3aa', 0, 0.96, 0, { r: 0.04 }),
      cyl(0.065, 0.065, 1.24, '#7a4e2d', -0.98, 1.06, 0.62, { seg: 8 }),
      cyl(0.065, 0.065, 1.24, '#7a4e2d', 0.98, 1.06, 0.62, { seg: 8 }),
      cyl(0.065, 0.065, 1.24, '#7a4e2d', -0.98, 1.06, -0.62, { seg: 8 }),
      cyl(0.065, 0.065, 1.24, '#7a4e2d', 0.98, 1.06, -0.62, { seg: 8 }),
      box(2.5, 0.24, 1.8, '#e85d56', 0, 2.3, 0, { r: 0.08 }),
      // 屋顶可爱红色小章鱼与红灯笼
      sph(0.44, '#ff6b6b', 0, 2.88, 0),
      torus(0.13, 0.038, '#ffffff', 0, 2.78, 0.4, { cast: false }),
      sph(0.16, glow('#ffe082', '#ff6b4a', 0.85, 2.2), -0.92, 2.02, 0.76),
      sph(0.16, glow('#ffe082', '#ff6b4a', 0.85, 2.2), 0.92, 2.02, 0.76),
    );
    return g;
  },
  sh_icecream: () => {
    const g = group();
    g.add(
      box(2.1, 1.05, 1.3, '#ffe4ef', 0, 0.16, 0, { r: 0.12 }),
      box(2.22, 0.1, 1.42, '#ffffff', 0, 1.21, 0, { r: 0.04 }),
      cyl(0.26, 0.26, 0.12, '#ff8fa3', -0.62, 0.26, 0.72, { rx: Math.PI / 2, seg: 14 }),
      cyl(0.26, 0.26, 0.12, '#ff8fa3', 0.62, 0.26, 0.72, { rx: Math.PI / 2, seg: 14 }),
      box(2.3, 0.2, 1.5, '#7cc8ff', 0, 2.33, 0, { r: 0.08 }),
      // 车顶巨型三色甜筒冰淇淋
      cyl(0.26, 0.04, 0.58, '#dfa86a', 0, 2.53, 0, { seg: 14 }),
      sph(0.32, '#ff94b8', 0, 3.22, 0),
      sph(0.25, '#fff6c8', 0, 3.5, 0),
      sph(0.18, '#7cc8ff', 0, 3.72, 0),
      sph(0.075, '#ff4d6d', 0, 3.9, 0),
    );
    for (const s of [-0.92, 0.92]) g.add(cyl(0.05, 0.05, 1.02, '#ffffff', s, 1.31, 0.54, { seg: 8 }));
    return g;
  },
  sh_boba: () => {
    const g = group();
    g.add(
      box(2.3, 1.8, 1.75, '#f8e8ff', 0, 0, 0, { r: 0.12 }),
      box(2.48, 0.22, 1.92, '#b9a2ff', 0, 1.8, 0, { r: 0.08 }),
      box(1.95, 0.8, 0.34, '#b9a2ff', 0, 0, 1.04, { r: 0.06 }),
      // 屋顶巨型黑糖波霸奶茶杯 + 粗吸管 + 珍珠球
      cyl(0.5, 0.36, 0.98, '#f3d2b0', 0, 2.02, 0, { seg: 18 }),
      cyl(0.54, 0.54, 0.09, '#ffffff', 0, 3.0, 0, { seg: 18 }),
      cyl(0.075, 0.075, 0.58, '#ff7fa8', 0.14, 3.09, 0, { seg: 10, rz: -0.18 }),
      sph(0.09, '#3d2622', -0.16, 2.22, 0.38),
      sph(0.09, '#3d2622', 0.06, 2.2, 0.4),
      sph(0.09, '#3d2622', 0.22, 2.25, 0.34),
    );
    const plate = textPlane('🧋 星梦波霸茶铺', { size: 48, height: 0.44, color: '#ffffff', bg: '#9b7bff', weight: 700 });
    plate.position.set(0, 1.56, 0.94);
    g.add(plate);
    return g;
  },
  sh_souvenir: () => {
    const g = group();
    g.add(
      cyl(1.38, 1.46, 1.85, '#fff6e6', 0, 0, 0, { seg: 20 }),
      cyl(1.48, 1.48, 0.14, GOLD, 0, 1.85, 0, { seg: 20 }),
      cyl(0.1, 1.62, 1.08, '#ff8fb1', 0, 1.99, 0, { seg: 20 }),
      // 屋顶大喵耳朵与蝴蝶结皇冠
      sph(0.48, '#ffffff', 0, 3.22, 0),
      cyl(0, 0.2, 0.34, '#ffb3c6', -0.32, 3.56, 0, { seg: 4, rz: 0.25 }),
      cyl(0, 0.2, 0.34, '#ffb3c6', 0.32, 3.56, 0, { seg: 4, rz: -0.25 }),
    );
    const plate = textPlane('🎁 大喵纪念品', { size: 48, height: 0.44, color: '#ffffff', bg: '#ff7fa8', weight: 700 });
    plate.position.set(0, 1.45, 1.54);
    g.add(plate);
    return g;
  },
  sv_toilet: () => {
    const g = group();
    g.add(
      box(2.6, 1.95, 1.9, '#eef8ff', 0, 0, 0, { r: 0.12 }),
      box(2.78, 0.24, 2.08, '#65c2f5', 0, 1.95, 0, { r: 0.08 }),
      // 男女双拱门入口隔断与珍珠贝壳顶饰
      box(0.68, 1.38, 0.08, '#7cc8ff', -0.58, 0, 0.96, { r: 0.04 }),
      box(0.68, 1.38, 0.08, '#ff94b8', 0.58, 0, 0.96, { r: 0.04 }),
      cbox(1.05, 0.65, 0.16, '#ffd6e4', 0, 2.52, 0, { r: 0.1 }),
      sph(0.2, glow('#ffffff', '#ffe58a', 0.8, 2.2), 0, 2.48, 0.14),
    );
    const plate = textPlane('🚻 贝壳洗手间', { size: 48, height: 0.45, color: '#ffffff', bg: '#48b2e8', weight: 700 });
    plate.position.set(0, 1.68, 1.02);
    g.add(plate);
    return g;
  },
  sv_firstaid: () => {
    const g = group();
    const crossMat = glow('#8fe3a8', '#56c271', 0.75, 2.0);
    g.add(
      box(2.4, 1.9, 1.85, '#ffffff', 0, 0, 0, { r: 0.12 }),
      box(2.58, 0.24, 2.02, '#7bc97f', 0, 1.9, 0, { r: 0.08 }),
      // 屋顶发光薄荷绿十字徽标（竖杆 + 左右横臂分段拼接，彻底消除十字中心共面闪频）
      cbox(0.26, 0.84, 0.22, crossMat, 0, 2.56, 0, { r: 0.04 }),
      cbox(0.29, 0.26, 0.22, crossMat, -0.285, 2.56, 0, { r: 0.04 }),
      cbox(0.29, 0.26, 0.22, crossMat, 0.285, 2.56, 0, { r: 0.04 }),
    );
    const plate = textPlane('🩹 星光医务站', { size: 48, height: 0.45, color: '#ffffff', bg: '#56c271', weight: 700 });
    plate.position.set(0, 1.62, 0.98);
    g.add(plate);
    return g;
  },
  sv_bin: () => group(0, 0, 0,
    box(0.92, 0.06, 0.52, GOLD, 0, 0, 0, { r: 0.02 }),
    cyl(0.3, 0.25, 0.62, '#ff9fbf', -0.27, 0.06, 0, { seg: 12 }),
    sph(0.29, '#ffffff', -0.27, 0.68, 0),
    cyl(0.3, 0.25, 0.62, '#7cc8ff', 0.27, 0.06, 0, { seg: 12 }),
    sph(0.29, '#ffffff', 0.27, 0.68, 0),
  ),
  sv_atm: () => {
    const g = group();
    g.add(
      box(1.25, 1.85, 0.95, '#eef8ff', 0, 0, 0, { r: 0.12 }),
      box(1.38, 0.22, 1.08, '#ffd46a', 0, 1.85, 0, { r: 0.08 }),
      cbox(0.86, 0.62, 0.08, glow('#7cc8ff', '#48b2e8', 0.85, 2.2), 0, 1.18, 0.46, { r: 0.05 }),
      cbox(0.72, 0.12, 0.16, GOLD, 0, 0.78, 0.48, { r: 0.03 }),
      sph(0.24, glow('#fff6c8', GOLD, 0.9, 2.4), 0, 2.28, 0),
    );
    const plate = textPlane('🏧 贝壳提款机', { size: 44, height: 0.38, color: '#1d2552', bg: '#ffd46a', weight: 700 });
    plate.position.set(0, 1.62, 0.52);
    g.add(plate);
    return g;
  },
  sv_staffroom: () => {
    const g = group(0, 0, 0,
      box(1.78, 0.1, 1.58, '#d9c6b0', 0, 0, 0, { r: 0.04 }),
      box(1.68, 1.52, 1.46, '#f9eed9', 0, 0.1, 0, { r: 0.1 }),
      box(1.72, 0.42, 1.5, '#d9b08a', 0, 0.1, 0, { r: 0.06 }),
      box(1.82, 0.14, 1.62, '#284b7a', 0, 1.62, 0, { r: 0.05 }),
      box(1.68, 0.16, 1.44, '#1d375c', 0, 1.76, 0, { r: 0.06 }),
      box(1.44, 0.1, 0.68, '#356099', 0, 1.92, 0, { r: 0.04 }),
      box(0.46, 1.16, 0.06, '#7a5a48', -0.32, 0.1, 0.74, { r: 0.03 }),
      sph(0.035, GOLD, -0.16, 0.7, 0.79),
      cyl(0.032, 0.042, 0.92, '#7a5a48', -0.68, 0.1, 0.85, { seg: 8 }),
      cbox(0.34, 0.42, 0.06, '#284b7a', -0.68, 1.0, 0.85, { r: 0.025 }),
      cbox(0.27, 0.32, 0.03, CREAM, -0.68, 0.98, 0.88, { r: 0.015 }),
      cbox(0.22, 0.055, 0.03, '#ff9f43', -0.68, 1.18, 0.875, { r: 0.015 }),
      cbox(0.19, 0.04, 0.02, '#4cd97b', -0.68, 1.05, 0.898, { r: 0.01 }),
      cbox(0.19, 0.04, 0.02, '#ffd46a', -0.68, 0.95, 0.898, { r: 0.01 }),
      cbox(0.66, 0.56, 0.07, '#284b7a', 0.35, 1.02, 0.74, { r: 0.03 }),
      cbox(0.54, 0.44, 0.04, glow('#ffe9b8', '#ffb85c', 0.55, 1.8), 0.35, 1.02, 0.77, { r: 0.02 }),
      cbox(0.74, 0.08, 0.24, '#c48f5a', 0.35, 0.72, 0.83, { r: 0.025 }),
      cyl(0.06, 0.05, 0.12, '#ffffff', 0.48, 0.76, 0.86, { seg: 8 }),
      cyl(0.045, 0.045, 0.02, '#5a3a28', 0.48, 0.87, 0.86, { seg: 8 }),
      cbox(0.76, 0.08, 0.28, '#e87a5d', 0.35, 1.38, 0.83, { r: 0.03, rx: 0.32 }),
      cbox(0.06, 0.44, 0.52, '#5a6f8a', 0.85, 1.18, -0.1, { r: 0.02 }),
      cbox(0.54, 0.08, 0.2, '#334155', 0.24, 2.04, 0.1, { r: 0.03 }),
      sph(0.11, glow('#ffe07a', '#ffb52e', 0.85, 2.6), 0.11, 2.15, 0.1),
      sph(0.11, glow('#ff7a7a', '#ff3b30', 0.8, 2.4), 0.37, 2.15, 0.1),
    );
    for (const dy of [-0.12, 0, 0.12]) g.add(cbox(0.04, 0.05, 0.42, '#dce6f2', 0.875, 1.18 + dy, -0.1, { r: 0.015, rz: 0.25 }));
    return g;
  },
  sv_cctv: () => {
    const g = group(0, 0, 0,
      cyl(0.28, 0.34, 0.1, GOLD, 0, 0, 0, { seg: 12, cast: false }),
      cyl(0.18, 0.24, 0.22, CREAM, 0, 0.1, 0, { seg: 10, cast: false }),
      cyl(0.11, 0.14, 0.65, '#284b7a', 0, 0.32, 0, { seg: 10, cast: false }),
      cyl(0.09, 0.11, 0.58, CREAM, 0, 0.97, 0, { seg: 10, cast: false }),
      cyl(0.075, 0.09, 0.45, '#48b2e8', 0, 1.55, 0, { seg: 10, cast: false }),
      torus(0.14, 0.03, GOLD, 0, 2.0, 0, { rx: Math.PI / 2, cast: false }),
    );
    const dome = group(0, 2.16, 0,
      sph(0.16, '#eef8ff', 0, 0, 0, { cast: false }),
      cyl(0.06, 0.13, 0.08, '#284b7a', 0, 0.11, 0, { seg: 10, cast: false }),
      cyl(0.065, 0.075, 0.14, '#26323a', 0, -0.01, 0.14, { rx: Math.PI / 2, seg: 10, cast: false }),
      sph(0.055, glow('#9cf6ff', '#2cd4ff', 0.95, 2.8), 0, -0.01, 0.21, { cast: false }),
      sph(0.028, glow('#ff9b9b', '#ff3b4f', 0.9, 2.6), 0.11, 0.07, 0.1, { cast: false }),
    );
    g.add(dome);
    g.userData.dome = dome;
    return g;
  },
};

// —— 模块化外壳与 4 插槽组件表（数据驱动，不写重复主题分支） ——
const SHELL_FOOTPRINT_3X3 = new Set(['sv_toilet', 'sh_burger', 'sh_souvenir']);
const SHELL_THEMES = {
  candy:   { pillar: '#fff6e6', trim: '#ff8fa3', canopy: '#ffd6e4', accent: '#ffe07a', wall: '#edd2bc' },
  mermaid: { pillar: '#dff6ff', trim: '#48b2e8', canopy: '#9fdcf2', accent: '#f27fa0', wall: '#b8d8e6' },
  pirate:  { pillar: '#7a5a48', trim: '#c9973f', canopy: '#b8483c', accent: '#ffd27a', wall: '#8c6648' },
  sky:     { pillar: '#e8f6ff', trim: '#3f4a7a', canopy: '#8d9bff', accent: GOLD,      wall: '#c9d4ea' },
};
const resolveMat = (v) => (Array.isArray(v) ? glow(...v) : v);

const SK_ROOFS = {
  dome: (g, w, _d, y, th) => {
    const r = w * 0.38, orb = sph(r * 0.82, th.canopy, 0, y + 0.14, 0);
    orb.scale.y = 0.72;
    g.add(cyl(r * 0.94, r, 0.14, th.trim, 0, y, 0, { seg: 14 }), orb, cyl(0.025, 0.06, 0.24, GOLD, 0, y + r * 0.72, 0, { seg: 8 }), sph(0.11, th.accent, 0, y + r * 0.72 + 0.24, 0));
  },
  gable: (g, w, d, y, th) => g.add(
    cbox(w * 0.56, 0.1, d * 0.86, th.canopy, -w * 0.22, y + 0.22, 0, { r: 0.03, rz: 0.52 }),
    cbox(w * 0.56, 0.1, d * 0.86, th.canopy, w * 0.22, y + 0.22, 0, { r: 0.03, rz: -0.52 }),
    cbox(0.14, 0.12, d * 0.9, th.trim, 0, y + 0.42, 0, { r: 0.04 }),
    sph(0.11, th.accent, 0, y + 0.54, d * 0.4),
  ),
  shell_crown: (g, w, _d, y, th) => {
    for (let k = -2; k <= 2; k++) g.add(cbox(w * 0.15, 0.46 - Math.abs(k) * 0.06, 0.1, k % 2 ? th.accent : th.canopy, k * w * 0.14, y + 0.24, -0.05, { r: 0.04, rz: -k * 0.2 }));
    g.add(sph(0.16, glow('#fffaf0', '#ffe0a3', 0.75, 2.2), 0, y + 0.2, 0.12));
  },
  sail: (g, w, _d, y, th) => g.add(
    cyl(0.045, 0.055, 0.84, th.pillar, 0, y, 0, { seg: 8 }),
    cbox(w * 0.66, 0.06, 0.06, th.trim, 0, y + 0.58, 0, { r: 0.02 }),
    cbox(w * 0.6, 0.42, 0.08, th.canopy, 0, y + 0.36, 0.05, { r: 0.03, rx: -0.18 }),
    cbox(0.28, 0.14, 0.03, th.accent, 0.14, y + 0.76, 0, { r: 0.01 }),
  ),
};

const SK_SIGNS = {
  neon:  { frame: '#26323a', face: ['#ff9ec0', '#ff5c93', 0.85, 2.5], trim: ['#7cc8ff', '#48b2e8', 0.8, 2.2], crest: 'bar' },
  wood:  { frame: '#7a5236', face: '#e6c396', trim: '#c9973f', crest: 'arch' },
  pearl: { frame: '#9fdcf2', face: ['#fff8f2', '#ffe0c4', 0.55, 1.6], trim: '#ffffff', crest: 'orb' },
  star:  { frame: '#2c3668', face: ['#ffe57a', '#ffb82e', 0.85, 2.4], trim: GOLD, crest: 'diamond' },
};

const SK_TRIMS = {
  ribbon:  { color: '#ff8fa3', alt: '#fff6e6', mode: 'festoon', ring: '#ff8fa3' },
  coral:   { color: '#ff7fa8', alt: '#9fdcf2', mode: 'drop',    ring: '#48b2e8' },
  lantern: { color: ['#fff1b8', '#ff9442', 0.85, 2.4], alt: '#26323a', mode: 'lantern', ring: '#c9973f' },
  brass:   { color: '#e6b84c', alt: '#b8862d', mode: 'stud',    ring: GOLD, metal: 0.65, rough: 0.28 },
};

function buildCoreShell(id, cfg) {
  const theme = cfg?.sh ? SHELL_THEMES[cfg.sh] : null;
  const sk = cfg?.sk && typeof cfg.sk === 'object' ? cfg.sk : null;
  const roofFn = SK_ROOFS[sk?.r], signSpec = SK_SIGNS[sk?.s], trimSpec = SK_TRIMS[sk?.t], hasWall = sk?.w === 1;
  if (!theme && !roofFn && !signSpec && !trimSpec && !hasWall) return null;
  const th = theme || { ...SHELL_THEMES.sky, wall: '#c7aa84', trim: '#7a5a48' };
  const is3 = SHELL_FOOTPRINT_3X3.has(id);
  const hx = is3 ? 1.44 : 1.0, hz = is3 ? 1.4 : 0.96, w = hx * 2, d = hz * 2, eaveY = is3 ? 2.38 : 2.28;
  const shell = group();
  shell.name = 'coreShell';
  if (theme) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) shell.add(
      box(0.2, 0.14, 0.2, th.trim, sx * hx, 0, sz * hz, { r: 0.04 }),
      cyl(0.065, 0.075, eaveY - 0.14, th.pillar, sx * hx, 0.14, sz * hz, { seg: 10 }),
      box(0.2, 0.1, 0.2, th.accent, sx * hx, eaveY - 0.04, sz * hz, { r: 0.03 }),
    );
    for (const sz of [-1, 1]) shell.add(box(w + 0.24, 0.14, 0.18, th.trim, 0, eaveY, sz * hz, { r: 0.04 }));
    for (const sx of [-1, 1]) shell.add(box(0.18, 0.14, d + 0.12, th.trim, sx * hx, eaveY, 0, { r: 0.04 }));
    shell.add(
      cbox(w + 0.28, 0.09, 0.44, th.canopy, 0, eaveY - 0.03, hz + 0.22, { r: 0.04, rx: 0.24 }),
      cbox(w + 0.3, 0.06, 0.1, th.accent, 0, eaveY - 0.08, hz + 0.42, { r: 0.025 }),
    );
  }
  if (roofFn) {
    if (theme) shell.add(box(w + 0.06, 0.08, 0.3, th.canopy, 0, eaveY + 0.06, 0, { r: 0.03 }));
    roofFn(shell, w, d, eaveY + 0.14, th);
  }
  if (signSpec) {
    const sy = eaveY + 0.22, sz = hz + 0.16, cm = resolveMat(signSpec.trim);
    shell.add(cbox(w * 0.56, 0.28, 0.06, signSpec.frame, 0, sy, sz, { r: 0.03 }), cbox(w * 0.48, 0.19, 0.04, resolveMat(signSpec.face), 0, sy, sz + 0.03, { r: 0.02 }));
    for (const s of [-1, 1]) shell.add(sph(0.055, cm, s * w * 0.26, sy, sz + 0.03));
    shell.add(signSpec.crest === 'bar' ? cbox(w * 0.34, 0.05, 0.05, cm, 0, sy + 0.18, sz + 0.01, { r: 0.02 })
      : signSpec.crest === 'arch' ? cbox(w * 0.28, 0.1, 0.05, cm, 0, sy + 0.17, sz, { r: 0.03 })
      : signSpec.crest === 'orb' ? sph(0.075, cm, 0, sy + 0.18, sz + 0.02)
      : cbox(0.14, 0.14, 0.05, cm, 0, sy + 0.19, sz + 0.01, { r: 0.02, rz: Math.PI / 4 }));
  }
  if (trimSpec) {
    if (theme) for (const sx of [-1, 1]) shell.add(torus(0.11, 0.025, trimSpec.ring, sx * hx, eaveY - 0.14, hz, { rx: Math.PI / 2, cast: false }));
    [-0.62, -0.22, 0.22, 0.62].forEach((f, i) => {
      const tx = f * hx, tz = hz + 0.38, col = i % 2 ? trimSpec.alt : trimSpec.color;
      if (trimSpec.mode === 'lantern') shell.add(cyl(0.04, 0.055, 0.05, trimSpec.alt, tx, eaveY - 0.16, tz, { seg: 8 }), sph(0.075, resolveMat(trimSpec.color), tx, eaveY - 0.22, tz));
      else if (trimSpec.mode === 'festoon') shell.add(sph(0.07, col, tx, eaveY - 0.14 - (i % 2) * 0.04, tz));
      else if (trimSpec.mode === 'drop') shell.add(cbox(0.08, 0.16, 0.05, col, tx, eaveY - 0.02, tz, { r: 0.025, rz: (i % 2 ? 1 : -1) * 0.25 }));
      else shell.add(sph(0.055, mat(col, { metal: trimSpec.metal, rough: trimSpec.rough }), tx, eaveY - 0.04, tz));
    });
  }
  if (hasWall) {
    const pad = theme ? 0.18 : 0;
    for (const [wx, wz, len, alongX] of [[0, -hz - 0.04, w - pad, true], [-hx - 0.04, 0, d - pad, false], [hx + 0.04, 0, d - pad, false]]) {
      const seg = (a, h, b, col, y, r, ox = 0) => box(alongX ? a : b, h, alongX ? b : a, col, wx + (alongX ? ox : 0), y, wz + (alongX ? 0 : ox), { r });
      shell.add(seg(len + 0.1, 0.22, 0.12, '#dcd6cc', 0, 0.03), seg(len + 0.06, 0.62, 0.09, th.wall, 0.22, 0.02), seg(len + 0.12, 0.08, 0.14, th.trim, 0.84, 0.03));
      for (const o of [-len * 0.26, 0, len * 0.26]) shell.add(seg(0.06, 0.6, 0.12, th.trim, 0.22, 0.015, o));
    }
  }
  return shell;
}

export function sceneryMesh(id, onWater = false, cfg = null) {
  const g = group(), body = SCENERY_MODELS[id]();
  const shell = cfg ? buildCoreShell(id, cfg) : null;
  g.add(body);
  if (shell) g.add(shell);
  if (body.userData.dome) g.userData.dome = body.userData.dome;
  if (onWater) {
    // 摆在海上的景物自带一块带浪花圈的小浮台，浮台面与水面齐平。
    g.add(
      cyl(1.35, 1.48, 0.42, '#f6e4cf', 0, -0.35, 0, { seg: 16 }),
      torus(1.4, 0.12, '#ffffff', 0, -0.05, 0, { rx: Math.PI / 2 }),
      torus(1.65, 0.06, mat('#ffffff', { opacity: 0.48 }), 0, -0.25, 0, { rx: Math.PI / 2, cast: false }),
    );
    body.position.y = 0.07;
    if (shell) shell.position.y = 0.07;
  }
  g.userData.scenery = id;
  return g;
}
export const SCENERY_MODEL_IDS = Object.freeze(Object.keys(SCENERY_MODELS));

// —— 玩家自铺游园步道网格：适配 1m×1m 网格，支持 normal / queue / staff / fastpass 四类路径语义 ——
export function pathTileMesh(styleId = 'path_brick', color = '#f6d2dc', trim = '#fff6e6', { dir = 0, kind = 'normal', showArrow = false } = {}) {
  const g = group();
  const isRainbow = styleId === 'path_rainbow', isShell = styleId === 'path_shell';
  const normDir = ((Math.round(Number(dir) || 0) % 8) + 8) % 8;
  if (kind === 'queue') {
    g.add(
      box(0.92, 0.012, 0.92, '#f5d9b8', 0, 0, 0, { r: 0.012, cast: false }),
      box(0.86, 0.012, 0.86, '#fff4df', 0, 0.012, 0, { r: 0.012, cast: false }),
      box(0.46, 0.006, 0.72, '#fce5c8', 0, 0.024, 0, { r: 0.01, cast: false }),
    );
    for (const sx of [-0.41, 0.41]) {
      for (const sz of [-0.34, 0.34]) {
        g.add(
          cyl(0.055, 0.065, 0.03, GOLD, sx, 0.024, sz, { seg: 8, cast: false }),
          cyl(0.024, 0.028, 0.36, CREAM, sx, 0.054, sz, { seg: 8, cast: false }),
          sph(0.04, GOLD, sx, 0.43, sz, { cast: false }),
        );
      }
      g.add(
        cbox(0.028, 0.028, 0.36, '#ff7fa8', sx, 0.33, -0.17, { r: 0.014, rx: -0.18, cast: false }),
        cbox(0.028, 0.028, 0.36, '#ff7fa8', sx, 0.33, 0.17, { r: 0.014, rx: 0.18, cast: false }),
      );
    }
  } else if (kind === 'staff') {
    g.add(
      box(0.92, 0.012, 0.92, '#284b7a', 0, 0, 0, { r: 0.012, cast: false }),
      box(0.84, 0.012, 0.84, '#cfd6df', 0, 0.012, 0, { r: 0.012, cast: false }),
      box(0.06, 0.008, 0.82, '#ffb52e', -0.35, 0.024, 0, { r: 0.004, cast: false }),
      box(0.06, 0.008, 0.82, '#ffb52e', 0.35, 0.024, 0, { r: 0.004, cast: false }),
    );
    for (const sz of [-0.24, 0, 0.24]) g.add(cbox(0.32, 0.007, 0.075, sz === 0 ? '#284b7a' : '#ffb52e', 0, 0.028, sz, { r: 0.004, ry: Math.PI / 4, cast: false }));
  } else if (kind === 'fastpass') {
    g.add(
      box(0.92, 0.01, 0.92, '#1f2b5c', 0, 0, 0, { r: 0.012, cast: false }),
      box(0.84, 0.008, 0.84, GOLD, 0, 0.01, 0, { r: 0.01, cast: false }),
      box(0.7, 0.006, 0.88, '#263673', 0, 0.018, 0, { r: 0.008, cast: false }),
      box(0.4, 0.006, 0.88, '#c93b64', 0, 0.024, 0, { r: 0.006, cast: false }),
      box(0.06, 0.006, 0.88, GOLD, -0.23, 0.024, 0, { r: 0.004, cast: false }),
      box(0.06, 0.006, 0.88, GOLD, 0.23, 0.024, 0, { r: 0.004, cast: false }),
    );
    const beaconMat = glow('#fff3b0', GOLD, 0.85, 2.3);
    for (const cx of [-0.39, 0.39]) for (const cz of [-0.39, 0.39]) {
      g.add(cyl(0.045, 0.055, 0.04, GOLD, cx, 0.022, cz, { seg: 8, cast: false }), sph(0.055, beaconMat, cx, 0.08, cz, { cast: false }));
    }
  } else {
    g.add(
      box(0.92, 0.012, 0.92, trim, 0, 0, 0, { r: 0.012, cast: false }),
      box(0.86, 0.012, 0.86, isRainbow ? glow('#ffd6ec', '#ff8fa3', 0.45, 1.6) : color, 0, 0.012, 0, { r: 0.012, cast: false }),
      cyl(0.16, 0.16, 0.008, isShell ? glow('#dff8ff', '#7cc8ff', 0.5, 1.5) : trim, 0, 0.024, 0, { seg: 12, cast: false }),
    );
  }
  const arrowMat = glow('#fff3a6', '#ff9b26', 0.92, 2.4);
  const arrow = group();
  arrow.name = 'pathGuideArrow';
  arrow.add(
    cbox(0.09, 0.014, 0.34, arrowMat, 0, 0.04, 0.08, { r: 0.015, cast: false }),
    cbox(0.08, 0.014, 0.25, arrowMat, -0.075, 0.042, -0.11, { r: 0.015, ry: -Math.PI / 4, cast: false }),
    cbox(0.08, 0.014, 0.25, arrowMat, 0.075, 0.042, -0.11, { r: 0.015, ry: Math.PI / 4, cast: false }),
    sph(0.048, arrowMat, 0, 0.044, -0.22),
  );
  arrow.visible = Boolean(showArrow);
  g.add(arrow);
  g.rotation.y = -normDir * (Math.PI / 4);
  g.userData.dir = normDir;
  g.userData.kind = kind;
  g.userData.tileWidth = 0.92;
  g.userData.arrow = arrow;
  return g;
}

// —— 游客可穿戴纪念品头饰：中心原点位于头箍贴合处，全池化低多边形且关闭投射阴影 ——
export function guestAccessoryMesh(kind = 'momo_ears') {
  const g = group();
  if (kind === 'momo_ears') {
    g.add(cbox(0.82, 0.055, 0.09, CREAM, 0, 0, 0, { r: 0.026, cast: false }));
    for (const sx of [-1, 1]) g.add(
      cbox(0.21, 0.21, 0.1, CREAM, sx * 0.27, 0.1, 0, { r: 0.085, rz: -sx * 0.26, cast: false }),
      cbox(0.11, 0.12, 0.045, '#ff8fa3', sx * 0.27, 0.09, 0.038, { r: 0.04, rz: -sx * 0.26, cast: false }),
    );
    g.add(
      cbox(0.11, 0.085, 0.05, '#ff5c93', 0.28, 0.17, 0.055, { r: 0.03, rz: 0.35, cast: false }),
      cbox(0.11, 0.085, 0.05, '#ff5c93', 0.4, 0.14, 0.055, { r: 0.03, rz: -0.25, cast: false }),
      sph(0.042, glow('#ffe07a', GOLD, 0.65, 1.8), 0.34, 0.155, 0.075, { cast: false }),
    );
  } else {
    g.add(
      cbox(0.82, 0.05, 0.09, GOLD, 0, 0, 0, { r: 0.022, metal: 0.5, rough: 0.28, cast: false }),
      cyl(0.22, 0.18, 0.1, GOLD, 0, 0.015, 0.02, { seg: 8, metal: 0.55, rough: 0.26, cast: false }),
      cbox(0.11, 0.11, 0.035, glow('#ffb82e', '#ff9f1c', 0.75, 1.9), 0, 0.18, 0.18, { r: 0.012, rz: Math.PI / 4, cast: false }),
      cbox(0.085, 0.085, 0.042, glow('#fff188', '#ffd447', 0.85, 2.2), 0, 0.18, 0.18, { r: 0.01, cast: false }),
      sph(0.036, glow('#ffffff', '#ffe878', 0.95, 2.5), 0, 0.18, 0.205, { cast: false }),
    );
    for (const sx of [-1, 1]) g.add(cyl(0.015, 0.045, 0.11, GOLD, sx * 0.14, 0.095, 0.14, { seg: 6, metal: 0.55, rough: 0.26, rz: -sx * 0.18, cast: false }));
  }
  g.userData.accessory = kind;
  return g;
}

// —— 员工岗位饰标挂件（3~5基元/全共享材质/cast:false）与园内安保警示悬浮标 ——
const STAFF_PROP_BUILDERS = {
  janitor: (g) => {
    g.add(cbox(0.76, 0.08, 0.72, '#7bc97f', 0, 0.02, -0.02, { r: 0.035, cast: false }), cbox(0.54, 0.04, 0.24, '#ffffff', 0, -0.01, 0.36, { r: 0.02, rx: 0.15, cast: false }));
    g.add(cyl(0.025, 0.025, 0.24, '#c48f5a', 0, 0.1, 0.28, { rz: -0.6, seg: 6, cast: false }), cbox(0.11, 0.08, 0.06, '#ffd46a', 0.1, 0.07, 0.28, { r: 0.02, rz: -0.6, cast: false }));
  },
  mechanic: (g) => {
    g.add(cbox(0.82, 0.07, 0.72, '#3b4a6b', 0, 0, -0.02, { r: 0.03, cast: false }));
    for (const sx of [-0.15, 0.15]) g.add(cyl(0.1, 0.1, 0.08, GOLD, sx, 0.04, 0.34, { rx: Math.PI / 2, seg: 10, metal: 0.55, rough: 0.26, cast: false }), sph(0.072, glow('#9cf6ff', '#48b2e8', 0.7, 1.8), sx, 0.04, 0.38, { cast: false }));
  },
  entertainer: (g) => {
    g.add(cyl(0.46, 0.46, 0.04, '#5b4b8a', 0, 0, 0, { seg: 12, cast: false }), cyl(0.28, 0.32, 0.3, '#3f3268', 0, 0.04, 0, { seg: 12, cast: false }));
    g.add(cyl(0.325, 0.325, 0.06, GOLD, 0, 0.06, 0, { seg: 12, cast: false }), cbox(0.11, 0.11, 0.04, glow('#fff3a6', GOLD, 0.85, 2.2), 0, 0.2, 0.31, { r: 0.015, rz: Math.PI / 4, cast: false }));
  },
  security: (g) => {
    g.add(cyl(0.42, 0.38, 0.16, '#1d375c', 0, 0.01, -0.02, { seg: 10, cast: false }), cbox(0.56, 0.04, 0.26, '#14233c', 0, -0.01, 0.36, { r: 0.02, rx: 0.16, cast: false }));
    g.add(cbox(0.8, 0.05, 0.76, GOLD, 0, 0.02, -0.02, { r: 0.02, cast: false }), cbox(0.13, 0.15, 0.04, glow('#ffe07a', GOLD, 0.7, 1.8), 0, 0.11, 0.39, { r: 0.025, cast: false }));
  },
  vendor: (g) => {
    g.add(cbox(0.8, 0.07, 0.72, '#ff8fa3', 0, 0.01, -0.02, { r: 0.03, cast: false }), cbox(0.62, 0.045, 0.28, CREAM, 0, -0.01, 0.36, { r: 0.025, rx: 0.18, cast: false }));
    g.add(cyl(0.065, 0.048, 0.14, '#f3d2b0', 0, 0.08, 0.35, { seg: 8, cast: false }), cyl(0.015, 0.015, 0.1, '#ff5c93', 0.02, 0.19, 0.35, { seg: 6, rz: -0.25, cast: false }));
  },
};
export function staffRoleProp(roleId = 'vendor') {
  const g = group();
  (STAFF_PROP_BUILDERS[roleId] || STAFF_PROP_BUILDERS.vendor)(g);
  g.userData.staffRole = roleId;
  return g;
}

export function securityMarkerMesh(kind = 'pickpocket') {
  const g = group();
  if (kind === 'vandal') {
    const fire = glow('#ffb36b', '#ff3b30', 0.9, 2.4);
    g.add(torus(0.32, 0.045, glow('#ff6b4a', '#ff2a1f', 0.95, 2.6), 0, 0.24, 0, { rx: Math.PI / 2, cast: false }), sph(0.09, glow('#ffe07a', '#ff4d2e', 0.95, 2.8), 0, 0.24, 0, { cast: false }));
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) g.add(cbox(0.42, 0.065, 0.065, fire, 0, 0.24, 0, { r: 0.02, ry: a, rz: 0.24, cast: false }));
  } else if (kind === 'damaged') {
    const warn = glow('#ffd46a', '#ff9f1c', 0.9, 2.4);
    g.add(torus(0.75, 0.06, glow('#ff7a59', '#ff3b30', 0.9, 2.4), 0, 0.06, 0, { rx: Math.PI / 2, cast: false }), torus(0.56, 0.035, warn, 0, 0.06, 0, { rx: Math.PI / 2, cast: false }));
    g.add(cbox(0.34, 0.075, 0.075, warn, 0, 0.26, 0, { r: 0.02, rz: Math.PI / 4, cast: false }), cbox(0.075, 0.34, 0.075, warn, 0, 0.26, 0, { r: 0.02, rz: Math.PI / 4, cast: false }));
  } else {
    g.add(cbox(0.32, 0.32, 0.08, glow('#8c1d40', '#d92652', 0.85, 2.2), 0, 0.26, 0, { r: 0.04, rz: Math.PI / 4, cast: false }), cbox(0.065, 0.18, 0.11, '#fff5f7', 0, 0.31, 0, { r: 0.02, cast: false }));
    g.add(sph(0.042, '#fff5f7', 0, 0.15, 0, { cast: false }), torus(0.28, 0.028, glow('#ff4d6d', '#c9184a', 0.9, 2.4), 0, 0.26, 0, { cast: false }));
  }
  g.userData.securityMarker = kind;
  return g;
}
