// 四季只跟随小镇日历。登记过的户外草地、树冠与屋顶才变化；家具、农田和铺地保留原样。
import { THREE, mat, rboxGeo } from '../core/kit.js';
import { S } from '../core/state.js';
import { app } from '../core/app.js';
import { gameDate } from '../core/gametime.js';
import { seeded } from '../core/util.js';
import { seasonForMonth } from '../shared/town-weather.js';

export { seasonForMonth };

export const SEASONS = {
  spring: { name: '春', ground: '#99cfa2', patch: '#a6d6a9', grass: '#64b47e', leaf: ['#6fc18c', '#a9de9d', '#539e77'], sakura: ['#ffb4c9', '#ffdae0', '#f792a8'], pine: ['#4e9d8c', '#6ebba1', '#96d3af'], particle: '#ffb7cf', sky: '#f7e9f0' },
  summer: { name: '夏', ground: '#7bbe95', patch: '#8ccc9b', grass: '#4a996c', leaf: ['#4aad78', '#89d996', '#389170'], sakura: ['#6dc691', '#9bdb8e', '#4aa476'], pine: ['#418d7a', '#54a981', '#7ec99d'], particle: '#fff0a3', sky: '#a5d9ff' },
  autumn: { name: '秋', ground: '#d6bd8b', patch: '#e4ca9c', grass: '#be8f62', leaf: ['#e7a24f', '#f5ca6c', '#d5814e'], sakura: ['#e89665', '#f4ba7a', '#d67758'], pine: ['#7aa37a', '#8db184', '#adbf92'], particle: '#de964d', sky: '#ffe4bf' },
  winter: { name: '冬', ground: '#e6eff4', patch: '#f5f9fc', grass: '#c5d2c7', leaf: ['#a4bcb3', '#c1d2c7', '#90aaa8'], sakura: ['#b0bec8', '#c4cdd5', '#99afbc'], pine: ['#648e88', '#7da7a0', '#95bcb0'], particle: '#f8fcff', sky: '#d7e8f4' },
};

const MAX_SNOW = 4096, MAX_PARTICLES = 108, MAX_PARTICLES_MOBILE = 54;
const quiet = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const MEADOW_GLSL = `
  uniform float uGroundVar;
  varying vec2 vNnGroundXZ;
  // 用连续噪声取代等距交叉波。远眺草地不会排成方阵，近景保留碎叶。
  float meadow(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    vec4 h = fract(dot(i, vec2(.1031, .1799)) + vec4(0., .1031, .1799, .283));
    h *= h + 33.33;
    h = fract(h * (h + h));
    vec2 row = mix(h.xz, h.yw, f.x);
    return mix(row.x, row.y, f.y) - .5;
  }`;
const isOutside = (object) => {
  object.updateWorldMatrix(true, false);
  return object.matrixWorld.elements[12] < 100;
};

export class SeasonSystem {
  constructor(town) {
    this.town = town;
    this.town._windUniform = this.town._windUniform || { value: 0 };
    this._maxParticles = app.mobile ? MAX_PARTICLES_MOBILE : MAX_PARTICLES;
    this.current = seasonForMonth(gameDate().month);
    this.palette = SEASONS[this.current];
    this._groundVar = { value: this.current === 'winter' ? 0.35 : 1.0 };
    this.grounds = new Map();
    this.plants = new Map();
    this.flowers = new Map();
    this.roofs = new Map();
    this.snowSurfaces = [];
    this.leafMaterials = new Map();
    this.snowMaterial = new THREE.MeshStandardMaterial({ color: '#f6fbff', roughness: 0.94 });
    // 全镇的树冠与屋顶雪层合并成两个实例网格；不会每棵树额外增加一组绘制调用。
    this.snowMesh = new THREE.InstancedMesh(rboxGeo(1, 1, 1, 0.15), this.snowMaterial, MAX_SNOW);
    const pineGeo = new THREE.CylinderGeometry(0.16, Math.SQRT1_2, 1, 4, 1);
    pineGeo.rotateY(Math.PI / 4);
    this.pineSnow = new THREE.InstancedMesh(pineGeo, this.snowMaterial, MAX_SNOW);
    for (const mesh of [this.snowMesh, this.pineSnow]) {
      mesh.name = 'season-snow-cover'; mesh.count = 0; mesh.frustumCulled = false;
      mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); town.scene.add(mesh);
    }
    this.particleMaterial = new THREE.MeshStandardMaterial({
      color: this.palette.particle,
      roughness: 0.85,
      emissive: this.palette.particle,
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.94,
    });
    this.particles = new THREE.InstancedMesh(rboxGeo(0.13, 0.055, 0.10, 0.018), this.particleMaterial, this._maxParticles);
    this.particles.name = 'season-particles'; this.particles.frustumCulled = false; this.particles.count = 0;
    this.particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); town.scene.add(this.particles);
    const rnd = seeded(20303);
    this.particleData = Array.from({ length: this._maxParticles }, () => ({
      x: rnd() * 48 - 24,
      z: rnd() * 34 - 17,
      y: rnd() * 12,
      speed: 0.6 + rnd() * 0.75,
      phase: rnd() * Math.PI * 2,
      size: 0.55 + rnd() * 0.6,
      sway: 0.7 + rnd() * 0.65,
      subPhase: rnd() * Math.PI * 2,
    }));
    this._dummy = new THREE.Object3D(); this._matrix = new THREE.Matrix4();
    this._particleAcc = 1; this._snowAcc = 1; this._snowDirty = true; this._snowActive = false;
    this._zone = null; this._center = new THREE.Vector2();
    this._particleTheme = '';
    this._wx = { pos: 0, fade: 1 }; this._wz = { pos: 0, fade: 1 };
    this.refresh(true);
  }

  // 供场景构建模块读取设备档位，避免 scenery.js 直接依赖 state/app 破坏独立单测桩
  get isMobile() {
    return !!app.mobile;
  }

  registerGround(mesh, { patch = false, vegetation = false } = {}) {
    if (!mesh?.material?.isMaterial || this.grounds.has(mesh) || !isOutside(mesh)) return mesh;
    const original = mesh.material, material = original.clone();
    material.userData.dynamicColor = true;
    const kind = vegetation ? 'grass' : patch ? 'patch' : 'ground';
    if (!vegetation) {
      // 同一世界坐标驱动草甸底色和碎叶斑纹，跨地块接缝不断开；积雪季减淡。
      material.userData.customShader = true;
      const groundVar = this._groundVar;
      material.customProgramCacheKey = () => 'nn-meadow-ground-patches';
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uGroundVar = groundVar;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vNnGroundXZ;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNnGroundXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\n' + MEADOW_GLSL)
          .replace('#include <color_fragment>', `#include <color_fragment>
            float nnMacro = meadow(vNnGroundXZ * .123);
            vec2 nnSlope = mat2(.8, -.6, .6, .8) * vNnGroundXZ;
            float nnMid = meadow(nnSlope * .41 + nnMacro * .9);
            float nnFine = meadow(vNnGroundXZ * 1.28 + nnMid * .8);
            float nnTone = nnMacro * .66 + nnMid * .29 + nnFine * .14;
            vec3 nnTint = mix(vec3(.76,.85,1.), vec3(1.26,1.12,.88), smoothstep(-.36,.4,nnTone));
            vec2 nnP = vNnGroundXZ * vec2(3.8,5.8);
            vec2 nnId = floor(nnP);
            vec2 nnSeed = fract(nnId * vec2(.1123,.1271));
            nnSeed += dot(nnSeed.yx, nnSeed + 17.17);
            vec2 nnHash = fract((nnSeed.xx + nnSeed.yx) * nnSeed.yx);
            vec2 nnUv = (fract(nnP) - .5) + (nnHash - .5) * .55;
            float nnD = abs(nnUv.x + nnUv.y * (.35 - nnHash.x)) + abs(nnUv.y);
            float nnChip = (1. - smoothstep(.13,.25,nnD)) * smoothstep(.32,.9,nnHash.y);
            nnTint += vec3(.19,.15,.11) * nnChip * (1. - smoothstep(.24,.84,length(fwidth(nnP))));
            diffuseColor.rgb *= mix(vec3(1.), nnTint, uGroundVar);`);
      };
    }
    // InstancedMesh 的逐株颜色由调用方保留；只调整独立的底色。
    mesh.material = material;
    const record = { original, material, kind };
    this.grounds.set(mesh, record); material.color.set(this.palette[record.kind]);
    return mesh;
  }

  registerFlowers(mesh) {
    if (!mesh || this.flowers.has(mesh) || !isOutside(mesh)) return mesh;
    this.flowers.set(mesh, { visible: mesh.visible }); mesh.visible = this.current !== 'winter';
    return mesh;
  }

  leafMaterial(kind, tone) {
    const key = `${kind}:${tone}`;
    if (!this.leafMaterials.has(key)) {
      const material = mat('#ffffff', { rough: .87 }).clone();
      material.userData.dynamicColor = true;
      material.userData.customShader = true;
      const windUniform = this.town._windUniform || (this.town._windUniform = { value: 0 });
      // 用 GPU 顶点微摆取代每帧 CPU 改动整棵树 rotation.z，避免全岛树木阴影矩阵每帧脏掉
      material.customProgramCacheKey = () => 'nn-leaf-wind';
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = windUniform;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nvarying vec3 vLeaves;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vec3 nnLeafW = modelMatrix[3].xyz;
            vLeaves = position + nnLeafW;
            float nnOutdoor = step(nnLeafW.x, 100.0);
            float nnLPh = nnLeafW.x * 0.14 + nnLeafW.z * 0.11;
            float nnLWave = sin(uWindTime * 1.25 + nnLPh) + sin(uWindTime * 2.6 + nnLPh * 1.7) * 0.3;
            float nnLH = clamp((nnLeafW.y + position.y) * 0.28, 0.0, 1.0) * nnOutdoor;
            transformed.x += nnLWave * 0.032 * nnLH;
            transformed.z += cos(uWindTime * 1.05 + nnLPh * 0.85) * 0.022 * nnLH;`);
        // 叶色斑点固定在树冠局部，风吹时跟着树叶一起移动。
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vLeaves;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec2 nnLeaf = vec2(vLeaves.x + .65 * vLeaves.z, vLeaves.z - .87 * vLeaves.y) * 3.95;
            vec2 id = floor(nnLeaf);
            vec2 seed = fract(id * vec2(.143, .167));
            seed += dot(seed.yx, seed + 17.23);
            vec2 h = fract((seed.xx + seed.yx) * seed.yx);
            vec2 p = fract(nnLeaf) - .5 + (h - .5) * .42;
            float leaf = 1. - smoothstep(.16, .28, length(vec2(p.x + .52 * p.y, 1.5 * p.y)));
            diffuseColor.rgb *= 1. + (h.y - .37) * .57 * leaf;`);
      };
      this.leafMaterials.set(key, material);
    }
    const material = this.leafMaterials.get(key), family = kind === 'sakura' ? 'sakura' : kind === 'pine' ? 'pine' : 'leaf';
    material.color.set(this.palette[family][tone]);
    return material;
  }

  registerTree(root) {
    if (!root?.userData.seasonalPlant || this.plants.has(root) || !isOutside(root)) return root;
    // 装修的悬浮预览随手指移动，只给已经落地的物件挂季节积雪。
    for (let p = root; p; p = p.parent) if (Object.values(this.town.decors || {}).some((d) => d.ghost === p)) return root;
    const leaves = [];
    root.traverse((mesh) => { if (mesh.userData.seasonalLeaf && mesh.material?.isMaterial) leaves.push(mesh); });
    const records = leaves.map((mesh) => {
      const { kind, tone, pine } = mesh.userData.seasonalLeaf, original = mesh.material;
      mesh.material = this.leafMaterial(kind, tone);
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox, w = box.max.x - box.min.x, h = box.max.y - box.min.y, d = box.max.z - box.min.z;
      if (pine) this.snowSurfaces.push({ parent: mesh, owner: root, pine: true, width: w * 0.94, depth: d * 0.94, thickness: h * 0.64, x: 0, y: h * 0.20, z: 0, rx: 0, rz: 0 });
      else this.snowSurfaces.push({ parent: mesh, owner: root, width: w * 0.95, depth: d * 0.95, thickness: Math.min(0.24, h * 0.19), x: 0, y: box.max.y - h * 0.06, z: 0, rx: 0, rz: 0 });
      return { mesh, original };
    });
    this.plants.set(root, records); this._snowDirty = true;
    return root;
  }

  registerSnowSurface(parent, { width, depth, x = 0, y = 0, z = 0, rx = 0, rz = 0, thickness = 0.12, owner = parent } = {}) {
    if (!parent || !isOutside(parent) || !(width > 0 && depth > 0)) return null;
    // 同一父模型/局部位置重扫时复用登记。
    const old = this.snowSurfaces.find((s) => s.parent === parent && !s.pine && s.x === x && s.y === y && s.z === z);
    if (old) return old;
    const record = { parent, owner, width, depth, x, y, z, rx, rz, thickness };
    this.snowSurfaces.push(record); this._snowDirty = true; return record;
  }

  scanTrees(root) {
    if (!root) return;
    this.pruneDetached();
    root.traverse((object) => {
      if (object.userData.seasonalPlant) this.registerTree(object);
      if (object.userData.seasonalRoof && !this.roofs.has(object) && isOutside(object)) {
        object.geometry.computeBoundingBox(); const b = object.geometry.boundingBox;
        if (object.userData.seasonalRoof.gable) {
          const width = b.max.x - b.min.x, height = b.max.y - b.min.y, angle = Math.atan2(height, width / 2);
          const surfaces = [-1, 1].map((sign) => this.registerSnowSurface(object, { width: Math.hypot(width / 2, height), depth: (b.max.z - b.min.z) * 0.99,
            x: (b.min.x + b.max.x) / 2 + sign * width / 4, y: b.min.y + height / 2 + 0.055, rz: -sign * angle, thickness: 0.13 }));
          this.roofs.set(object, surfaces);
        } else {
          const surface = this.registerSnowSurface(object, { width: (b.max.x - b.min.x) * 0.98, depth: (b.max.z - b.min.z) * 0.98, y: b.max.y + 0.035, thickness: 0.13 });
          this.roofs.set(object, surface);
        }
      }
    });
  }

  pruneDetached() {
    const attached = (object) => { let p = object; while (p.parent) p = p.parent; return p === this.town.scene; };
    for (const object of [...this.plants.keys(), ...this.roofs.keys(), ...this.grounds.keys(), ...this.flowers.keys()]) {
      if (!attached(object) || !isOutside(object)) this.clearSubtree(object);
    }
  }

  clearSubtree(root) {
    if (!root) return;
    const removed = new Set(); root.traverse((object) => removed.add(object));
    for (const [mesh, record] of this.grounds) if (removed.has(mesh)) {
      mesh.material = record.original; record.material.dispose(); this.grounds.delete(mesh);
    }
    for (const [plant, records] of this.plants) if (removed.has(plant)) {
      for (const r of records) r.mesh.material = r.original;
      this.plants.delete(plant);
    }
    for (const [mesh, record] of this.flowers) if (removed.has(mesh)) { mesh.visible = record.visible; this.flowers.delete(mesh); }
    for (const mesh of this.roofs.keys()) if (removed.has(mesh)) this.roofs.delete(mesh);
    this.snowSurfaces = this.snowSurfaces.filter((s) => !removed.has(s.parent) && !removed.has(s.owner));
    this._snowDirty = true;
  }

  refresh(force = false) {
    const next = seasonForMonth(gameDate().month);
    if (!force && this.current === next) return false;
    this.current = next; this.palette = SEASONS[next];
    this._groundVar.value = next === 'winter' ? 0.35 : 1.0;
    this.town.renderOptimizer?.invalidateDecor();
    this.town.groundShade?.invalidate();
    for (const record of this.grounds.values()) record.material.color.set(this.palette[record.kind]);
    for (const [key, material] of this.leafMaterials) {
      const [kind, tone] = key.split(':'), family = kind === 'sakura' ? 'sakura' : kind === 'pine' ? 'pine' : 'leaf';
      material.color.set(this.palette[family][Number(tone)]);
    }
    for (const [mesh, record] of this.flowers) mesh.visible = next !== 'winter' && record.visible;
    this.particleMaterial.color.set(this.palette.particle); this.particleMaterial.emissive.set(this.palette.particle);
    this._particleTheme = next;
    this._snowDirty = true; this._particleAcc = 1;
    return true;
  }

  // 粒子按世界坐标围绕镜头循环（不随镜头整体跳格），越过循环边界前后缩到 0，避免突现突灭。
  _wrap(out, v, center, span) {
    const half = span / 2, u = (((v - center + half) % span) + span) % span;
    out.pos = center + u - half; out.fade = Math.min(1, u / 3, (span - u) / 3);
    return out;
  }

  _syncParticleTheme(theme, colorHex, emissiveHex) {
    if (this._particleTheme === theme) return;
    this._particleTheme = theme;
    this.particleMaterial.color.set(colorHex);
    this.particleMaterial.emissive.set(emissiveHex);
  }

  rebuildSnow() {
    let n = 0, p = 0;
    const centerX=this.town.rig?.x ?? this.town.pos?.x ?? 0;
    for (const s of this.snowSurfaces) {
      // 移动/收回家具可能由装修系统直接拆节点；不把脱离场景的旧树画回来。
      let ancestor = s.parent, visible = true;
      while (ancestor.parent) { visible = visible && ancestor.visible; ancestor = ancestor.parent; }
      if (ancestor !== this.town.scene || !visible) continue;
      s.parent.updateWorldMatrix(true, false);
      if(Math.abs(s.parent.matrixWorld.elements[12]-centerX)>180)continue;
      this._dummy.position.set(s.x, s.y, s.z); this._dummy.rotation.set(s.rx, 0, s.rz);
      this._dummy.scale.set(s.width, s.thickness, s.depth); this._dummy.updateMatrix();
      this._matrix.multiplyMatrices(s.parent.matrixWorld, this._dummy.matrix);
      if (s.pine) { if (p < MAX_SNOW) this.pineSnow.setMatrixAt(p++, this._matrix); }
      else if (n < MAX_SNOW) this.snowMesh.setMatrixAt(n++, this._matrix);
    }
    this.snowMesh.count = n; this.pineSnow.count = p;
    if (n > 0) this.snowMesh.instanceMatrix.needsUpdate = true;
    if (p > 0) this.pineSnow.instanceMatrix.needsUpdate = true;
    this._snowDirty = false;
    this._snowCenterX=centerX;
  }

  update(dt, time) {
    this.refresh();
    const t = this.town, outside = t.zone === 'town' || t.zone === 'home' || t.camMode === 'title';
    const isSummer = this.current === 'summer';
    const summerNight = isSummer && (t.night || 0) > 0.35;
    const snowActive = outside && this.current === 'winter';
    this.snowMesh.visible = this.pineSnow.visible = snowActive;
    this.particles.visible = outside && !quiet?.matches && !(t.weather?.rain > .18);
    if (!snowActive) {
      // 非雪季或室内彻底跳过雪面遍历与缓冲区写入，仅在退出雪景时清零一次实例数
      if (this._snowActive || this.snowMesh.count || this.pineSnow.count) {
        this.snowMesh.count = this.pineSnow.count = 0;
      }
      this._snowAcc = 0;
      this._snowActive = false;
    } else {
      // 树干与屋顶静止后仅在新增/移除登记、切换入冬或跨岛超过 180m 时重建积雪矩阵
      const centerX = t.rig?.x ?? t.pos?.x ?? 0;
      if (Math.abs(centerX - (this._snowCenterX ?? Infinity)) > 180) this._snowDirty = true;
      if (!this._snowActive || this._snowDirty) {
        this.rebuildSnow();
        this._snowAcc = 0;
        this._snowActive = true;
      }
    }
    if (!this.particles.visible) {
      if (this.particles.count) this.particles.count = 0;
      return;
    }
    const low = S.settings.quality === 'low' || (app.mobile && app.quality !== 'high');
    const baseCount = low ? (isSummer ? 20 : 28) : this.current === 'winter' ? 96 : isSummer ? (summerNight ? 44 : 32) : 56;
    const count = Math.min(this._maxParticles, app.mobile ? Math.max(8, Math.ceil(baseCount * 0.5)) : baseCount);
    if (count <= 0) {
      if (this.particles.count) this.particles.count = 0;
      return;
    }
    const zone = t.zone || 'town';
    const centerSource = t.rig || t.pos;
    this._center.set(centerSource ? centerSource.x : 0, centerSource ? centerSource.z : 0);
    if (zone !== this._zone) { this._zone = zone; this._particleAcc = 1; }
    // 夏季昼夜粒子在黄昏阈值两侧先缩小再换形态，不在同一帧整体换样。
    const themeFade = isSummer ? Math.min(1, Math.abs((t.night || 0) - 0.35) / 0.08) : 1;
    this._particleAcc += dt;
    if (this._particleAcc < (low ? 1 / 15 : 1 / 30)) return;
    this._particleAcc = 0; this.particles.count = count;
    // 海岸双频正弦微风包络：慢速海风主浪 + 轻柔阵风谐波
    const breezePrimary = Math.sin(time * 0.42);
    const breezeSecondary = Math.sin(time * 1.08 + 1.3);
    const gustX = breezePrimary * 0.36 + breezeSecondary * 0.16;
    const gustZ = Math.cos(time * 0.36 + 0.7) * 0.24 + Math.sin(time * 0.92) * 0.12;
    if (isSummer) {
      if (summerNight) {
        // 夏夜流萤：双频微风摇曳、草丛林间高低起伏与生物荧光呼吸脉冲
        this._syncParticleTheme('summer-night', '#d9ff7a', '#c4ff4d');
        // 明暗呼吸逐只体现在 pulse 缩放上；材质整体不再同步脉动（全体一起明暗即闪烁）。
        this.particleMaterial.emissiveIntensity = 0.78;
        this.particleMaterial.opacity = 0.84;
        for (let i = 0; i < count; i++) {
          const p = this.particleData[i];
          const drift = time * p.speed * 0.32;
          const swayX = (Math.sin(drift + p.phase) * 1.95 + Math.sin(drift * 2.15 + p.subPhase) * 0.65) * p.sway + gustX * 0.6;
          const swayZ = (Math.cos(drift * 0.88 + p.phase) * 1.05 + Math.sin(drift * 1.85 + p.subPhase) * 0.42) * p.sway + gustZ * 0.6;
          const liftY = Math.sin(time * 1.75 + p.phase) * 0.22 + Math.cos(time * 3.1 + p.subPhase) * 0.09;
          const wx = this._wrap(this._wx, p.x + swayX, this._center.x, 48), wz = this._wrap(this._wz, p.z + swayZ, this._center.y, 34);
          const cycle = (p.y * 0.25 + drift) % 2.8;
          const edge = wx.fade * wz.fade * Math.min(1, cycle / 0.5, (2.8 - cycle) / 0.5) * themeFade;
          const y = 0.35 + cycle + liftY;
          const harmonicBreath = 0.5 + 0.5 * Math.sin(time * 2.6 + p.phase * 1.9) * Math.cos(time * 1.2 + p.subPhase);
          const pulse = (0.34 + Math.max(0, Math.sin(time * 3.3 + p.phase * 2.3)) * 0.68 + harmonicBreath * 0.26) * edge;
          this._dummy.position.set(wx.pos, y, wz.pos);
          this._dummy.rotation.set(Math.sin(time * 1.4 + p.subPhase) * 0.2, time * 0.8 + p.phase, Math.cos(time * 1.2 + p.phase) * 0.2);
          this._dummy.scale.set(p.size * pulse, p.size * 0.94 * pulse, p.size * pulse);
          this._dummy.updateMatrix();
          this.particles.setMatrixAt(i, this._dummy.matrix);
        }
      } else {
        // 夏日白昼阳光微尘：海岸微风双频摇曳与高低轻浮
        this._syncParticleTheme('summer-day', this.palette.particle, this.palette.particle);
        this.particleMaterial.emissiveIntensity = 0.25;
        this.particleMaterial.opacity = 0.88;
        for (let i = 0; i < count; i++) {
          const p = this.particleData[i], drift = time * p.speed * 0.35;
          const liftY = Math.sin(time * 1.05 + p.phase) * 0.16 + Math.cos(time * 2.1 + p.subPhase) * 0.07;
          const cycle = ((p.y - drift * 0.32) % 9 + 9) % 9;
          const y = 0.6 + cycle + liftY;
          const swayX = (Math.sin(time * 0.58 + p.phase) * 0.65 + Math.sin(time * 1.32 + p.subPhase) * 0.26) * p.sway + gustX * 0.5;
          const swayZ = (Math.cos(time * 0.5 + p.phase) * 0.46 + Math.sin(time * 1.18 + p.subPhase) * 0.2) * p.sway + gustZ * 0.5;
          const wx = this._wrap(this._wx, p.x + drift * 0.42 + swayX, this._center.x, 48), wz = this._wrap(this._wz, p.z + swayZ, this._center.y, 34);
          const edge = wx.fade * wz.fade * Math.min(1, cycle / 0.8, (9 - cycle) / 0.8) * themeFade;
          const shimmer = (0.58 + Math.sin(time * 2.4 + p.phase) * 0.12) * edge;
          this._dummy.position.set(wx.pos, y, wz.pos);
          this._dummy.rotation.set(time * 0.5 + p.phase, p.phase, Math.sin(time * 0.8 + p.subPhase) * 0.35);
          this._dummy.scale.setScalar(p.size * shimmer);
          this._dummy.updateMatrix();
          this.particles.setMatrixAt(i, this._dummy.matrix);
        }
      }
      this.particles.instanceMatrix.needsUpdate = true;
      return;
    }
    this._syncParticleTheme(this.current, this.palette.particle, this.palette.particle);
    const snow = this.current === 'winter';
    const autumn = this.current === 'autumn';
    const fallRate = snow ? 0.52 : autumn ? 0.86 : 0.72;
    const windDrift = snow ? 0.28 : autumn ? 0.66 : 0.58;
    // 雪花具备柔光呼吸透明度，花瓣与红叶保持温润实体光泽
    this.particleMaterial.emissiveIntensity = snow ? 0.16 : 0.14;
    this.particleMaterial.opacity = snow ? 0.86 : 0.95;
    for (let i = 0; i < count; i++) {
      const p = this.particleData[i], fall = time * p.speed * fallRate;
      // 双频正弦微风：主频横风摆幅 + 次频阵风涟漪 + 轻微气流高低起伏
      const freq1 = snow ? 0.46 : autumn ? 0.68 : 0.56;
      const freq2 = snow ? 1.24 : autumn ? 1.62 : 1.38;
      const ampX = (snow ? 0.56 : autumn ? 0.86 : 0.76) * p.sway;
      const ampZ = (snow ? 0.40 : autumn ? 0.58 : 0.52) * p.sway;
      const swayX = Math.sin(time * freq1 + p.phase) * ampX + Math.sin(time * freq2 + p.subPhase) * (ampX * 0.38) + gustX;
      const swayZ = Math.cos(time * (freq1 * 0.88) + p.phase) * ampZ + Math.sin(time * (freq2 * 1.12) + p.subPhase) * (ampZ * 0.36) + gustZ;
      const bobY = Math.sin(time * (freq1 * 2.1) + p.phase) * (snow ? 0.13 : 0.20) + Math.cos(time * (freq2 * 1.5) + p.subPhase) * 0.08;
      const cycle = ((p.y - fall + bobY) % 12 + 12) % 12;
      const y = cycle + 0.12;
      const wx = this._wrap(this._wx, p.x + fall * windDrift + swayX, this._center.x, 48), wz = this._wrap(this._wz, p.z + swayZ, this._center.y, 34);
      // 落地处(cycle→0)本就消失，顶端(cycle→12)重生时从 0 长出。
      const edge = wx.fade * wz.fade * Math.min(1, cycle / 0.35, (12 - cycle) / 1.5);
      this._dummy.position.set(wx.pos, y, wz.pos);
      const rollFlutter = Math.sin(time * 1.85 + p.phase) * (snow ? 0.25 : 0.48);
      this._dummy.rotation.set(
        time * p.speed + p.phase + rollFlutter,
        p.phase + Math.sin(time * 0.85 + p.subPhase) * 0.5,
        time * p.speed * 0.72 + Math.cos(time * 1.45 + p.subPhase) * 0.35
      );
      if (snow) {
        const snowPulse = 0.82 + Math.sin(time * 2.1 + p.phase) * 0.16 + Math.cos(time * 3.3 + p.subPhase) * 0.07;
        const k = p.size * snowPulse * edge;
        this._dummy.scale.set(k, k * 1.52, k);
      } else {
        const petalBreath = 0.94 + Math.sin(time * 2.3 + p.phase) * 0.08;
        const widthScale = autumn ? 1.14 : 1.04;
        const flatScale = autumn ? 0.50 : 0.44;
        const k = p.size * petalBreath * edge;
        this._dummy.scale.set(k * widthScale, p.size * flatScale * edge, k);
      }
      this._dummy.updateMatrix(); this.particles.setMatrixAt(i, this._dummy.matrix);
    }
    this.particles.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.clearSubtree(this.town.scene);
    for (const m of this.leafMaterials.values()) m.dispose(); this.leafMaterials.clear();
    for (const mesh of [this.snowMesh, this.pineSnow, this.particles]) this.town.scene.remove(mesh);
    // RoundedBoxGeometry 来自 kit 共用缓存；只释放本系统独占的松树雪几何。
    this.pineSnow.geometry.dispose(); this.snowMaterial.dispose(); this.particleMaterial.dispose();
  }
}
