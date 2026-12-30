// 地面柔和接触影与环境遮蔽（Contact Ground Shade & AO）：
// 从正上方把玩家附近不会走动的景物拍成一张剪影，经两遍高斯模糊后铺在地面：
// 1. 阴影贴图关闭时（手机低档、或掉帧保护关掉阴影后）作为主接触影，消除景物悬浮感；
// 2. 阴影贴图开启时收窄偏移并压低不透明度，充当树根、房基、摊位与室内家具脚下的柔和接触环境遮蔽（AO）。
// 运行时只多一次绘制；仅在玩家走远、换区域、场景装修改动或定时复查时重拍。
import { THREE } from '../../core/kit.js';
import { app } from '../../core/app.js';
import { withUncutScene } from './occlusion.js';

const RES = 384;          // 剪影分辨率：户外 6 像素/单位、室内约 11 像素/单位，模糊后边缘柔和
const REBAKE_DIST = 13;   // 玩家离上次拍摄中心这么远就重拍
const REFRESH_SEC = 24;   // 换季或偶发状态变化兜底复查间隔

// 各区域高度裁剪与范围配置：室内截掉吊灯与高窗眉（>3.15m），避免天花板灯罩投下大团灰影
const ZONE_PROFILES = {
  town:  { span: 64, minY: 0.32, maxY: 13.0, floorY: 0.085, indoor: false, shadeOff: 0.40, shadeOn: 0.15, offsetOff: 0.85, offsetOn: 0.22 },
  home:  { span: 64, minY: 0.32, maxY: 13.0, floorY: 0.085, indoor: false, shadeOff: 0.40, shadeOn: 0.15, offsetOff: 0.85, offsetOn: 0.22 },
  build: { span: 64, minY: 0.28, maxY: 13.0, floorY: 0.045, indoor: false, shadeOff: 0.38, shadeOn: 0.14, offsetOff: 0.80, offsetOn: 0.20 },
  house: { span: 34, minY: 0.18, maxY: 3.15, floorY: 0.075, indoor: true,  shadeOff: 0.28, shadeOn: 0.18, offsetOff: 0.24, offsetOn: 0.12 },
  nhome: { span: 30, minY: 0.18, maxY: 3.15, floorY: 0.068, indoor: true,  shadeOff: 0.28, shadeOn: 0.18, offsetOff: 0.24, offsetOn: 0.12 },
};

const BLUR_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const BLUR_FS = `
  uniform sampler2D map; uniform vec2 dir; uniform float gain; varying vec2 vUv;
  void main() {
    float a = texture2D(map, vUv).r * 0.227;
    a += (texture2D(map, vUv + dir * 1.385).r + texture2D(map, vUv - dir * 1.385).r) * 0.316;
    a += (texture2D(map, vUv + dir * 3.231).r + texture2D(map, vUv - dir * 3.231).r) * 0.0703;
    a = clamp(a * gain, 0.0, 1.0);
    gl_FragColor = vec4(a, a, a, 1.0);
  }`;

export function installGroundShade(town) {
  const target = (linear) => {
    const rt = new THREE.WebGLRenderTarget(RES, RES, { depthBuffer: !linear, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    rt.texture.colorSpace = THREE.NoColorSpace;
    return rt;
  };
  let rtA = null, rtB = null, rtC = null, mesh = null, blurScene = null, blurMat = null, blurCam = null;
  const cam = new THREE.OrthographicCamera(-32, 32, 32, -32, 0.01, 13);
  cam.up.set(0, 0, -1);
  const silhouette = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const state = { cx: 0, cz: 0, zone: '', age: 1e9, baked: false, bakes: 0 };
  const hidden = [];

  const ensure = () => {
    if (mesh) return;
    rtA = target(false); rtB = target(true); rtC = target(true);
    blurMat = new THREE.ShaderMaterial({ uniforms: { map: { value: null }, dir: { value: new THREE.Vector2() }, gain: { value: 1 } }, vertexShader: BLUR_VS, fragmentShader: BLUR_FS, depthTest: false, depthWrite: false });
    blurScene = new THREE.Scene(); blurScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat));
    blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0x3b3350, alphaMap: rtC.texture, transparent: true, opacity: 0.4, depthWrite: false }));
    mesh.name = 'ground-contact-shade';
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    mesh.userData.noMerge = true; mesh.userData.renderGlobal = true;
    mesh.raycast = () => {};
    mesh.visible = false;
    town.scene.add(mesh);
  };

  const syncPlacement = (profile, shadowsOn) => {
    const dist = shadowsOn ? profile.offsetOn : profile.offsetOff;
    let dx = 0, dz = 0;
    if (profile.indoor) {
      dx = 0.62 * dist; dz = 0.78 * dist;
    } else {
      const off = town.sunOff, len = off ? Math.hypot(off.x, off.z) || 1 : 1;
      dx = -(off ? off.x / len : 0) * dist;
      dz = -(off ? off.z / len : 0) * dist;
    }
    mesh.scale.set(profile.span, profile.span, 1);
    mesh.position.set(state.cx + dx, profile.floorY, state.cz + dz);
  };

  const bake = (x, z, profile = ZONE_PROFILES[town.zone] || ZONE_PROFILES.town) => withUncutScene(town, () => {
    ensure();
    const r = app.renderer, scene = town.scene, half = profile.span / 2;
    cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half;
    cam.near = 0.01; cam.far = profile.maxY - profile.minY;
    cam.updateProjectionMatrix();
    // 会移动的模型、粒子、精灵、线条不进剪影
    hidden.length = 0;
    const hide = (o) => { if (o.visible) { o.visible = false; hidden.push(o); } };
    const walk = (o) => {
      if (o.isLight) return;
      if (o === mesh || o.isPoints || o.isSprite || o.isLine || (o.userData.noMerge && o !== scene)) { hide(o); return; }
      // 半透明与特效材质（光柱、水面、玻璃、粒子面片）不该投影
      if (o.isMesh && [o.material].flat().some((m) => m && (m.transparent || m.isShaderMaterial))) { hide(o); return; }
      for (const c of o.children) walk(c);
    };
    walk(scene);
    cam.position.set(x, profile.maxY, z); cam.lookAt(x, 0, z); cam.updateMatrixWorld();
    const prevTarget = r.getRenderTarget(), prevOverride = scene.overrideMaterial, prevBg = scene.background, prevAuto = r.autoClear;
    const prevColor = r.getClearColor(new THREE.Color()), prevAlpha = r.getClearAlpha();
    try {
      scene.overrideMaterial = silhouette; scene.background = null;
      r.autoClear = true; r.setClearColor(0x000000, 1);
      r.setRenderTarget(rtA);
      const draw = () => r.render(scene, cam);
      if (town.renderOptimizer) town.renderOptimizer.render(draw, cam); else draw();
      // 两遍可分离高斯：先横后竖
      blurMat.uniforms.map.value = rtA.texture; blurMat.uniforms.dir.value.set(1.15 / RES, 0); blurMat.uniforms.gain.value = 1;
      r.setRenderTarget(rtB); r.render(blurScene, blurCam);
      blurMat.uniforms.map.value = rtB.texture; blurMat.uniforms.dir.value.set(0, 1.15 / RES); blurMat.uniforms.gain.value = 1.25;
      r.setRenderTarget(rtC); r.render(blurScene, blurCam);
    } finally {
      scene.overrideMaterial = prevOverride; scene.background = prevBg;
      r.setRenderTarget(prevTarget); r.setClearColor(prevColor, prevAlpha); r.autoClear = prevAuto;
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    }
    state.cx = x; state.cz = z; state.zone = town.zone; state.age = 0; state.baked = true; state.bakes++;
    syncPlacement(profile, !!r.shadowMap?.enabled);
  });

  const invalidate = () => { state.age = REFRESH_SEC + 1; };

  const tick = (time, dt) => {
    if (!app.renderer?.shadowMap) return; // 无渲染器的测试环境
    const profile = ZONE_PROFILES[town.zone];
    const title = town.camMode === 'title' && town.zone === 'town';
    if (!profile || (!title && town.active === false)) { if (mesh) mesh.visible = false; return; }
    // 只有摄像机在标题画面移动，弹窗暂停也不应令建筑突然失去接触影。
    if (!town.frozen) state.age += dt;
    const x = title ? 0 : town.pos.x, z = title ? 0 : town.pos.z;
    if (!state.baked || state.zone !== town.zone || Math.hypot(x - state.cx, z - state.cz) > REBAKE_DIST || state.age > REFRESH_SEC) {
      bake(x, z, profile);
    }
    const shadowsOn = !!app.renderer.shadowMap.enabled;
    syncPlacement(profile, shadowsOn);
    mesh.visible = true;
    const baseShade = shadowsOn ? profile.shadeOn : profile.shadeOff;
    const lightFactor = profile.indoor ? 1 : (town.sun ? Math.min(1, Math.max(0.32, town.sun.intensity / 2.6)) : 1);
    mesh.material.opacity = baseShade * lightFactor;
  };
  town.ticks.push(tick);
  town.groundShade = { state, profiles: ZONE_PROFILES, tick, bake, invalidate, get mesh() { return mesh; }, dispose() { for (const rt of [rtA, rtB, rtC]) rt?.dispose(); mesh?.geometry.dispose(); mesh?.material.dispose(); silhouette.dispose(); blurMat?.dispose(); } };
  return town.groundShade;
}
