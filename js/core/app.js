// 引擎外壳：渲染器、后期处理、视图切换、主循环
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { updateTweens, clamp } from './util.js';
import { S } from './state.js';
import { fx } from './fx.js';
import * as kit from './kit.js';
import { performanceLog } from './performance-log.js';
import { diagnostics } from '../devtools/diagnostics.js';
import { audio } from './audio.js';
import { isMobileDevice } from './orient.js';
import { normalizeGraphicsSettings, effectiveQuality, effectiveFpsLimit, resolveAntiAlias, resolveQualityProfile } from './graphics-settings.js';
import { kernel } from './kernel.js';

// 移轴 + 暗角 + 轻微提饱和：让小镇看起来像桌上的微缩模型
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    res: { value: new THREE.Vector2(1, 1) },
    focus: { value: 0.5 },
    amount: { value: 5 },
    vig: { value: 0.22 },
    sat: { value: 1.1 },
    uLite: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 res; uniform float focus, amount, vig, sat, uLite;
    varying vec2 vUv;
    void main(){
      float d = abs(vUv.y - focus);
      float b = smoothstep(0.24, 0.6, d) * amount * res.y / 1080.0;
      vec4 c = texture2D(tDiffuse, vUv);
      if (b > 0.25) {
        vec4 acc = c; float w = 1.0;
        if (uLite > 0.5) {
          for (int i = 0; i < 4; i++) {
            float a = float(i) * 1.570796 + 0.785398;
            acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * (0.72 * b) / res);
            w += 1.0;
          }
        } else {
          for (int i = 0; i < 14; i++) {
            float a = float(i) * 2.39996;
            float r = sqrt((float(i) + 0.5) / 14.0) * b;
            acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r / res);
            w += 1.0;
          }
        }
        c = acc / w;
      }
      vec2 q = (vUv - 0.5) * vec2(1.0, 0.9);
      float v = smoothstep(0.82, 0.28, length(q));
      c.rgb *= mix(1.0 - vig, 1.0, v);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, sat);
      gl_FragColor = c;
    }`,
};

function detectMobileDevice() {
  const coarse = !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  return coarse || !!(typeof window !== 'undefined' && window.NikkiNative?.setOrientation);
}

function syncGeoDetail(high) {
  const fn = kit['setGeoDetail'];
  if (typeof fn === 'function') fn(!!high);
}

function syncMobileLightMaterials(on) {
  // kit.js 若尚未合入轻量材质开关则安全跳过，保证构建与独立测试夹具兼容。
  const fn = kit['setMobileLightMaterials'];
  if (typeof fn === 'function') fn(!!on);
}

class App {
  constructor() {
    this.view = null;
    this.time = 0;
    this.paused = false;
    this.renderPaused = false;
    this.modalThrottled = false;
    this.mobile = detectMobileDevice();
    this.quality = effectiveQuality(S.settings, this.mobile);
    const bootProfile = resolveQualityProfile(this.quality, this.mobile);
    this.shadowSize = bootProfile.shadowSize;
    syncGeoDetail(bootProfile.geoDetailHigh);
    syncMobileLightMaterials(bootProfile.mobileLightMaterials);
    this.fpsAvg = 60;
    this.fpsCap = 60;
    this.hooks = [];
    this.lowFrames = 0;
    this.frameBudget = { frames: 0, totalMs: 0 };
    this.shadowStates = new WeakMap();
    this.kernel = kernel;
    this.scratch = kernel.scratch;
    this.feel = kernel.feel;
  }

  init(canvas) {
    this.canvas = canvas;
    // Android 浏览器对高质量抗锯齿、半浮点多重采样和高性能电源策略的
    // 组合兼容性差异很大。先判断触屏设备，再选择稳定的低功耗路径；
    // 桌面端仍保留原来的高质量路径。
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.mobile = coarse || !!window.NikkiNative?.setOrientation;
    this.quality = effectiveQuality(S.settings, this.mobile);
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.mobile && S.settings.perf?.aa !== false && normalizeGraphicsSettings(S.settings).antiAlias === 'auto',
      powerPreference: this.mobile ? 'low-power' : 'high-performance',
    }));
    // 逐个着色器同步查日志会在启动期阻塞主线程（手机实测约 0.2 秒）；排查着色器问题时加 ?glcheck 打开。
    r.debug.checkShaderErrors = new URLSearchParams(location.search).has('glcheck');
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    this.nativeAntialias = !!r.getContext().getContextAttributes()?.antialias;
    // 原生 Android WebView 有时把触屏报成 fine，使用已有原生接口补充识别。
    if (!S.settings.qv) S.settings.qv = 2;
    const q = this.quality;
    const profile = resolveQualityProfile(q, this.mobile);
    // 模型精细度与手机轻量材质在建场前同步，避免默认高面数或重片元残留。
    syncGeoDetail(profile.geoDetailHigh);
    syncMobileLightMaterials(profile.mobileLightMaterials);
    r.shadowMap.enabled = profile.shadowEnabled;
    r.shadowMap.autoUpdate = profile.shadowAutoUpdate;
    // 软阴影在手机上很贵；阴影类型要在材质编译前定下来，所以只在启动时决定
    r.shadowMap.type = this.mobile && q !== 'high' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.shadowSize = profile.shadowSize;
    // 发热调节参数（手机均衡/省电档默认只在静止/菜单时降帧，操作中的画质和帧率上限不变；精致档保持原有节奏，可在调试里改来做对比测试）：
    //   dynFps  动静分档帧率：玩家在操作时按上限跑，站着不动或开着菜单降到对应上限
    //   shadowHz 阴影图每秒更新几次（只对手机「均衡」档生效）；scale 手机 3D 分辨率倍率
    this.perf = Object.assign({ dynFps: this.mobile && q !== 'high', idleFps: 30, uiFps: 30, idleAfter: 2.5, shadowHz: profile.shadowHz, scale: 1 }, S.settings.perf || {});
    this.lastInput = performance.now();
    this.capNow = 60;
    this.isUiOpen = () => false;
    const touch = () => { this.lastInput = performance.now(); };
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'wheel', 'touchstart', 'touchmove', 'touchend']) window.addEventListener(ev, touch, { passive: true, capture: true });
    this.pixelRatio = 1;
    this.acc = 0;
    this.frameElapsed = 0;
    this.shadowElapsed = 0;
    this.tick = 0;

    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: this.mobile ? THREE.UnsignedByteType : THREE.HalfFloatType,
      samples: this.mobile ? 0 : 4,
    });
    this.composer = new EffectComposer(r, rt);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.7, 0.9);
    this.finish = new ShaderPass(FinishShader);
    this.fxaa = new ShaderPass(FXAAShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.finish);
    this.output = new OutputPass();
    this.composer.addPass(this.output);
    // FXAA 在输出色彩转换后工作，避免对线性颜色作边缘判断。
    this.composer.addPass(this.fxaa);

    this.applyQuality();
    // 旋转手机时部分 WebView 只派发 orientationchange / visualViewport.resize，
    // 不一定派发普通 resize；统一排队一次重排，避免 Three 画布和 HUD 仍沿用旧尺寸。
    // 改画布尺寸会清空绘制缓冲：渲染循环运行时把重排挪到下一帧绘制之前，不让空白缓冲被合成显示（缩放/降分辨率闪黑）。
    this._resizeQueued = false;
    this.queueResize = () => {
      if (this._resizeQueued) return;
      this._resizeQueued = true;
      if (!this.suspended && !this.renderPaused) return;
      const run = () => { if (this._resizeQueued) this.resize(); };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run); else setTimeout(run, 0);
    };
    window.addEventListener('resize', this.queueResize, { passive: true });
    window.addEventListener('orientationchange', this.queueResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.queueResize, { passive: true });
    window.screen?.orientation?.addEventListener?.('change', this.queueResize, { passive: true });
    this.clock = new THREE.Clock();
    r.setAnimationLoop(() => this.frame());
    document.addEventListener('visibilitychange', () => this.setBackground(document.hidden));
  }

  setBackground(hidden) {
    this.backgroundHidden = !!hidden;
    // 切回前台的头几秒帧率不稳（浏览器恢复节流、纹理重传），不算进掉帧保护
    if (!hidden) this.holdAdaptive?.(3);
    this.syncSuspension();
  }


  setOrientationBlocked(blocked) {
    this.orientationBlocked = !!blocked;
    this.syncSuspension();
  }

  // 整屏演出（Galgame 舞台）打开时停掉 3D 渲染：背景已被模糊、看不见动态，
  // 停掉循环可避免全屏 backdrop-filter 每帧重算，省电也省发热。
  setModalThrottled(throttled) {
    const next = !!throttled;
    if (next === !!this.modalThrottled) return;
    this.modalThrottled = next;
    if (!next) {
      // 模态遮挡解除后立刻清空累加间隔并请求重绘，下一 RAF 立即恢复全速渲染。
      this.acc = 0;
      this.frameElapsed = 0;
      this.redrawPending = true;
    }
  }

  setRenderPaused(paused) {
    const next = !!paused;
    if (next === !!this.renderPaused) return;
    this.renderPaused = next;
    if (next) {
      this.renderer.setAnimationLoop(null);
    } else {
      this.clock.getDelta(); // 丢弃暂停期间的时间，恢复后不跳时钟
      this.acc = 0;
      this.frameElapsed = 0;
      this.shadowElapsed = 0;
      if (!this.suspended) this.renderer.setAnimationLoop(() => this.frame());
    }
  }

  syncSuspension() {
    // 页面后台和横屏提示各自持有暂停原因，任一解除都不能越过另一原因。
    const hidden = !!this.backgroundHidden || !!this.orientationBlocked;
    if (!!this.suspended === hidden) return;
    this.suspended = hidden;
    this.acc = 0;
    this.frameElapsed = 0;
    this.shadowElapsed = 0;
    this.clock.getDelta(); // 恢复前丢弃后台经过的时间，避免一回来就跳时钟和判定。
    if (hidden) {
      performanceLog.hidden();
      this.backgroundMusic = !audio.musicPaused;
      // 音游按音频时钟判定，不能仅停渲染；保留已有的选卡/菜单暂停。
      this.backgroundView = this.view?.pause?.() ? this.view : null;
      audio.pauseMusic();
      if (typeof window !== 'undefined' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('nn:app-suspend'));
      if (typeof this.view?.keys?.clear === 'function') this.view.keys.clear();
      else if (this.view?.keys && typeof this.view.keys === 'object') { for (const k of Object.keys(this.view.keys)) delete this.view.keys[k]; }
      if (this.view?.stick) this.view.stick.x = this.view.stick.y = 0;
    } else {
      if (this.backgroundView === this.view) this.view.resume();
      else this.view?.resumeAfterSuspension?.();
      if (this.backgroundMusic && !this.view?.paused) audio.resumeMusic();
      this.backgroundView = null; this.backgroundMusic = false;
      if (typeof window !== 'undefined' && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('nn:app-resume'));
    }
    this.renderer.setAnimationLoop(hidden || this.renderPaused ? null : () => this.frame());
    if (!hidden && this.renderPaused && this.redrawPending) this.redrawPausedView();
  }

  // 画质档位：high 精致（后期处理全开）/ mid 均衡（直接渲染，手机默认）/ low 省电（再降分辨率、锁 30 帧）
  applyQuality() {
    const settings = normalizeGraphicsSettings(S.settings);
    const q = (this.quality = effectiveQuality(settings, this.mobile));
    const profile = resolveQualityProfile(q, this.mobile);
    const dpr = window.devicePixelRatio || 1;
    // 画质切换时同步几何精细度与手机轻量材质，防止真机沿用启动旧值不降温。
    syncGeoDetail(profile.geoDetailHigh);
    syncMobileLightMaterials(profile.mobileLightMaterials);
    // 画质切换后同步默认动静分档与阴影节流频率；调试/热测显式传入 perf 字段时保留它。
    const configuredDynFps = S.settings.perf?.dynFps;
    const configuredShadowHz = S.settings.perf?.shadowHz;
    if (this.perf) {
      this.perf.dynFps = typeof configuredDynFps === 'boolean' ? configuredDynFps : this.mobile && q !== 'high';
      this.perf.shadowHz = typeof configuredShadowHz === 'number' && configuredShadowHz > 0 ? configuredShadowHz : profile.shadowHz;
    }
    const maxEdge = Math.max(window.innerWidth, window.innerHeight, 1);
    let pr = Math.min(dpr, profile.dprCap);
    // 手机屏高 DPR 下按档位封顶长边渲染像素；主动调节 renderScale 时仍在硬上限内等比缩放。
    if (this.mobile) pr = Math.min(pr, profile.maxEdgePx / maxEdge) * (this.perf?.scale ?? 1);
    pr *= settings.renderScale;
    this.pixelRatio = Math.max(0.6, Math.min(pr, profile.hardDprCap, 4096 / maxEdge));
    this.postEffects = profile.postEffects;
    this.aa = resolveAntiAlias(settings, this.mobile, q, this.renderer.capabilities?.maxSamples);
    if (this.aa.mode === 'native' && !this.nativeAntialias) this.aa = { ...this.aa, mode: 'fxaa', fallback: true };
    // 桌面原生 MSAA 需显式走无采样缓冲才能关闭；手机 low/mid 默认走直出渲染，避免空跑离屏合成。
    const disableNativeAa = !this.mobile && this.aa.mode === 'off' && !!this.nativeAntialias;
    this.usePost = this.postEffects || this.aa.mode === 'fxaa' || this.aa.samples > 0 || disableNativeAa;
    if (this.bloom) this.bloom.enabled = this.postEffects;
    this.syncFinishPass();
    if (this.fxaa) this.fxaa.enabled = this.aa.mode === 'fxaa';
    for (const target of [this.composer?.renderTarget1, this.composer?.renderTarget2]) {
      if (target && target.samples !== this.aa.samples) { target.samples = this.aa.samples; target.dispose(); }
    }
    // 0 仅在运行时表示电脑不做额外限帧；存档用字符串，仍沿用浏览器 RAF / 垂直同步。
    const fpsLimit = effectiveFpsLimit(settings, isMobileDevice());
    this.fpsCap = fpsLimit === 'unlimited' ? 0 : fpsLimit === 'auto' ? q === 'low' ? 30 : 60 : fpsLimit;
    try { window.NikkiNative?.setFrameRatePreference?.(fpsLimit === 'auto' || fpsLimit === 'unlimited' ? 0 : fpsLimit); } catch { /* 旧安装包和网页使用浏览器帧率。 */ }
    this.acc = 0; this.frameElapsed = 0; this.shadowElapsed = 0;
    if (this.frameBudget) { this.frameBudget.frames = 0; this.frameBudget.totalMs = 0; }
    this.autoNoShadow = false;
    // 自动降档的每一步都记下怎么撤回；画质重新设定时清空
    this.frameCeiling = 0;
    this.autoRecover = { steps: [], good: 0, wait: 15, lastAt: -1e9 };
    this.shadowSize = profile.shadowSize;
    this.renderer.shadowMap.enabled = profile.shadowEnabled;
    this.renderer.shadowMap.autoUpdate = profile.shadowAutoUpdate;
    this.renderer.shadowMap.needsUpdate = this.renderer.shadowMap.enabled;
    this.syncShadowMaterials(this.view);
    this.lowFrames = 0;
    this.resize();
  }

  // 暂停自动降档/回升的统计若干秒：切后台回来、换场景加载这类一次性卡顿不该让画质掉下去
  holdAdaptive(seconds = 3) {
    this.adaptiveHoldUntil = Math.max(this.adaptiveHoldUntil || 0, (this.time || 0) + seconds);
    this.lowFrames = 0;
    if (this.autoRecover) this.autoRecover.good = 0;
  }

  syncFinishPass() {
    if (!this.finish) return;
    // 精致档开启后期移轴暗角；手机端跑图走 4-tap 轻量采样，拍照模式切回 14-tap 完整散景。
    this.finish.enabled = !!this.postEffects;
    if (this.finish.uniforms?.uLite) {
      this.finish.uniforms.uLite.value = this.mobile && !this.view?.photoOn ? 1 : 0;
    }
  }

  syncShadowMaterials(view) {
    if (!view?.scene) return;
    const enabled = this.renderer.shadowMap.enabled;
    const targetSize = this.shadowSize || 1024;
    const needMatSync = this.shadowStates.get(view.scene) !== enabled;
    let resized = false;
    // 单次遍历同时同步方向光阴影贴图分辨率与材质 shadow 编译状态，切档无需重建场景即可生效。
    view.scene.traverse((obj) => {
      if (obj.isDirectionalLight && obj.castShadow && obj.shadow?.mapSize
        && (obj.shadow.mapSize.x !== targetSize || obj.shadow.mapSize.y !== targetSize)) {
        obj.shadow.mapSize.set(targetSize, targetSize);
        if (obj.shadow.map) { obj.shadow.map.dispose(); obj.shadow.map = null; }
        resized = true;
      }
      if (!needMatSync || !obj.material) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) material.needsUpdate = true;
    });
    if (resized) this.renderer.shadowMap.needsUpdate = true;
    if (needMatSync) this.shadowStates.set(view.scene, enabled);
  }

  resize() {
    // 窗口被最小化 / 面板隐藏时尺寸会是 0，保持上一次的有效尺寸
    if (!window.innerWidth || !window.innerHeight) return;
    this._resizeQueued = false;
    this.redrawPending = true;
    const w = (this.width = window.innerWidth), h = (this.height = window.innerHeight);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    this.finish.uniforms.res.value.set(w * this.pixelRatio, h * this.pixelRatio);
    this.fxaa?.uniforms.resolution.value.set(1 / (w * this.pixelRatio), 1 / (h * this.pixelRatio));
    if (this.view) this.fitCamera(this.view);
    if (this.renderPaused && !this.suspended) this.redrawPausedView();
  }

  // 改画布尺寸会清空上一帧。侧栏暂停时只补画一次，不推进镇历、计时器或输入。
  redrawPausedView() {
    const view = this.view;
    if (!view || this._resizeQueued || !this.width || !this.height) return;
    if (this.usePost) this.composer.render(0);
    else this.renderer.render(view.scene, view.camera);
    this.redrawPending = false;
  }
  fitCamera(view) {
    const cam = view.camera;
    cam.aspect = this.width / this.height;
    // 画面比参考比例更窄时加大纵向视野，保证横向内容不被裁掉
    if (view.baseFov) {
      const ref = view.refAspect ?? 1.6;
      const half = Math.tan((view.baseFov * Math.PI) / 360);
      cam.fov = cam.aspect < ref ? Math.min(view.maxFov ?? 66, (Math.atan((half * ref) / cam.aspect) * 360) / Math.PI) : view.baseFov;
    }
    cam.updateProjectionMatrix();
    view.onResize && view.onResize(this.width, this.height);
  }

  setView(view) {
    if (this.view && this.view.onExit) this.view.onExit();
    this.viewScope = kernel.rotateViewScope(view?.constructor?.name || 'view');
    if (view && typeof view === 'object') view.scope = this.viewScope;
    this.view = view;
    // 换场景后的头几秒在编译着色器、上传贴图，卡顿是一次性的，不计入掉帧保护
    this.holdAdaptive(3);
    this.syncShadowMaterials(view);
    this.syncFinishPass();
    this.renderPass.scene = view.scene;
    this.renderPass.camera = view.camera;
    const p = view.post || {};
    this.finish.uniforms.amount.value = p.tilt ?? 5;
    this.finish.uniforms.focus.value = p.focus ?? 0.5;
    this.finish.uniforms.vig.value = p.vig ?? 0.22;
    this.finish.uniforms.sat.value = p.sat ?? 1.1;
    this.bloom.strength = p.bloom ?? 0.22;
    this.fitCamera(view);
    view.onEnter && view.onEnter();
    // 转场动画可能在后台完成，新场景的 onEnter 不应重新播起音乐。
    if (this.suspended) {
      this.backgroundMusic = !audio.musicPaused;
      this.backgroundView = view.pause?.() ? view : null;
      audio.pauseMusic();
    }
  }

  // 动静分档：操作中按上限跑，站着不动或开着菜单时降帧，玩家几乎看不出，但 GPU 和 CPU 的活少了一半
  desiredCap() {
    const base = this.fpsCap ?? 60, p = this.perf, v = this.view;
    const capped = limit => base === 0 ? limit : Math.min(base, limit);
    if (!p.dynFps || !v || !v.dynFps) return base;
    if (this.isUiOpen()) return capped(p.uiFps);
    if (performance.now() - this.lastInput < p.idleAfter * 1000 || (v.isActive && v.isActive())) return base;
    return capped(p.idleFps);
  }
  frame() {
    if (this.suspended) return;
    let dt = this.clock.getDelta();
    // 限帧：没到下一帧的时间就整帧跳过（不更新也不渲染），省下的就是电和热
    const cap = (this.capNow = this.desiredCap());
    if (cap > 0) {
      this.acc += dt;
      this.frameElapsed += dt;
      const period = 1 / cap;
      // 刚改过画布尺寸时必须本帧重绘，否则限帧跳过的这一帧会显示被清空的画布。
      if (this.acc + 1e-7 < period && !this.redrawPending) return;
      this.acc = Math.max(0, this.acc - Math.floor((this.acc + 1e-7) / period) * period);
      dt = this.frameElapsed;
      this.frameElapsed = 0;
    } else {
      // 从静止限帧恢复操作时，把此前跳过的时间并入本帧，不留下积压或跳时。
      dt += this.frameElapsed;
      this.acc = 0; this.frameElapsed = 0;
    }
    const frameSeconds = dt, startedAt = performance.now();
    const recording = diagnostics.active;
    let stageAt = recording ? startedAt : 0;
    dt = Math.min(dt, 0.05);
    this.time += dt;
    updateTweens(dt);
    if (recording) { const now = performance.now(); diagnostics.stage('tweens', now - stageAt); stageAt = now; }
    fx.update(dt);
    if (recording) { const now = performance.now(); diagnostics.stage('effects', now - stageAt); stageAt = now; }
    const v = this.view;
    if (!v) return;
    if (!this.width || !window.innerWidth) { if (window.innerWidth) this.resize(); return; }
    if (this._resizeQueued) this.resize();
    v.update && v.update(dt, this.time);
    if (recording) { const now = performance.now(); diagnostics.stage('view', now - stageAt); stageAt = now; }
    for (const f of this.hooks) f(dt, this.time);
    kernel.stepSystems(dt, this.time);
    if (recording) { const now = performance.now(); diagnostics.stage('hooks', now - stageAt); stageAt = now; }
    // 阴影按真实经过时间限频，高刷 / 无限制 / 降帧切换都不会改变更新预算。
    if (!this.renderer.shadowMap.autoUpdate) {
      this.shadowElapsed += frameSeconds;
      const period = 1 / Math.max(1, Number(this.perf.shadowHz) || 20);
      if (this.shadowElapsed + 1e-7 >= period) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowElapsed = Math.max(0, this.shadowElapsed - Math.floor((this.shadowElapsed + 1e-7) / period) * period);
      }
    }
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (recording) stageAt = performance.now();
    const draw = () => {
      this.syncFinishPass?.();
      return this.usePost ? this.composer.render(dt) : this.renderer.render(v.scene, v.camera);
    };
    if (recording) diagnostics.renderFrame(this, v, draw);
    else if (v.renderOptimizer) v.renderOptimizer.render(draw);
    else draw();
    this.redrawPending = false;
    this.renderer.info.autoReset = true;
    const finishedAt = performance.now();
    if (recording) {
      diagnostics.stage('render', finishedAt - stageAt);
      diagnostics.sampleFrame(frameSeconds, finishedAt - startedAt, this);
    }
    performanceLog.sample(frameSeconds, finishedAt - startedAt, this);
    // 自适应：持续掉帧或手机连续 ~45 帧耗时超预算时平缓降档，保持温控与稳定帧节奏
    this.fpsAvg += (1 / Math.max(frameSeconds, 0.001) - this.fpsAvg) * 0.05;
    const target = this.fpsCap ?? 60;
    // 浏览器可能仍只提供 60 Hz 回调；手动 90/120 不应因此一直降低清晰度。
    // 高刷档仍以低于常规 60 帧的持续掉帧触发保护，不把屏幕上限误判成 GPU 过载。
    if (this.frameCeiling && this.fpsAvg > 40) this.frameCeiling = 0;
    const protectionTarget = Math.min(target === 0 ? 60 : Math.min(target, 60), this.frameCeiling || 60);
    const idleLimited = this.capNow > 0 && (target === 0 || this.capNow < target);
    const budget = this.frameBudget || (this.frameBudget = { frames: 0, totalMs: 0 });
    const activeProtect = this.time > 4 && this.time >= (this.adaptiveHoldUntil || 0) && S.settings.adaptiveQuality !== false && !idleLimited;
    const rec = this.autoRecover || (this.autoRecover = { steps: [], good: 0, wait: 15, lastAt: -1e9 });
    if (!activeProtect) {
      this.lowFrames = 0;
      budget.frames = 0;
      budget.totalMs = 0;
    } else {
      let budgetOverrun = false;
      if (this.mobile) {
        budget.frames += 1;
        budget.totalMs += Math.min(Math.max(frameSeconds * 1000, finishedAt - startedAt), 120);
      }
      if (this.mobile && budget.frames >= 45) {
        const budgetLimitMs = protectionTarget <= 30 ? 40 : 26;
        budgetOverrun = (budget.totalMs / budget.frames) > budgetLimitMs;
        budget.frames = 0;
        budget.totalMs = 0;
      }
      const fpsOverrun = this.fpsAvg < protectionTarget * 0.8 ? ++this.lowFrames > 150 : ((this.lowFrames = 0), false);
      // 回升：降过档之后，帧率稳稳贴着目标一段时间就撤回最近一步。刚回升又掉下来说明设备确实带不动，
      // 等待时间成倍拉长（15 秒 → 45 秒 → …最长 10 分钟），避免来回跳。
      if (rec.steps.length) {
        // 帧率均值偶尔抖一下只扣一点时间，不从头计；真掉帧（下面的降档分支）才清零
        rec.good = this.fpsAvg >= protectionTarget * 0.92 && !budgetOverrun ? rec.good + frameSeconds : Math.max(0, rec.good - frameSeconds * 3);
        if (rec.good >= rec.wait) {
          rec.good = 0; rec.lastAt = this.time; this.lowFrames = 0;
          rec.steps.pop()();
        }
      }
      if (budgetOverrun || fpsOverrun) {
        this.lowFrames = 0;
        budget.frames = 0;
        budget.totalMs = 0;
        rec.good = 0;
        if (this.time - rec.lastAt < 45) rec.wait = Math.min(600, rec.wait * 3);
        const prevPr = this.pixelRatio;
        const undoPr = () => { this.pixelRatio = prevPr; this.queueResize(); };
        // 连降两档帧率纹丝不动、又正好停在 30 帧：是省电模式或浏览器只给 30 帧，降画质帮不上忙，
        // 全部撤回并按 30 帧对待；帧率回到 40 以上自动解除。
        rec.at30 = this.fpsAvg > 27.5 && this.fpsAvg < 31.5 ? (rec.at30 || 0) + 1 : 0;
        if (rec.at30 > 2) {
          while (rec.steps.length) rec.steps.pop()();
          rec.at30 = 0; this.frameCeiling = 30;
        } else if (this.mobile && this.renderer.shadowMap.enabled && (this.perf?.shadowHz ?? 10) > 6) {
          const prevHz = this.perf.shadowHz;
          rec.steps.push(() => { this.perf.shadowHz = prevHz; undoPr(); });
          this.perf.shadowHz = Math.max(5, Math.floor((this.perf.shadowHz || 10) * 0.6));
          if (this.pixelRatio > 0.9) { this.pixelRatio = Math.max(0.85, +(this.pixelRatio - 0.15).toFixed(2)); this.queueResize(); }
        } else if (this.pixelRatio > 1) {
          rec.steps.push(undoPr);
          this.pixelRatio = Math.max(1, +(this.pixelRatio - 0.25).toFixed(2));
          this.queueResize();
        } else if (this.mobile && this.postEffects) {
          // 手机精致档持续超预算时卸下全屏后处理，避免继续积热。
          const prevAa = this.aa, prevUsePost = this.usePost;
          rec.steps.push(() => { this.postEffects = true; if (this.bloom) this.bloom.enabled = true; this.aa = prevAa; this.usePost = prevUsePost; this.syncFinishPass?.(); });
          this.postEffects = false;
          if (this.bloom) this.bloom.enabled = false;
          this.syncFinishPass?.();
          if (this.aa && this.aa.mode !== 'fxaa') this.aa = { ...this.aa, mode: 'off', samples: 0, fallback: true };
          this.usePost = this.aa?.mode === 'fxaa';
        } else if (this.renderer.shadowMap.enabled && (budgetOverrun || this.fpsAvg < protectionTarget * 0.6)) {
          // 降到 1 倍还是很卡（多半是模拟器或没有显卡加速的设备）：先关阴影，再继续降分辨率
          rec.steps.push(() => {
            this.renderer.shadowMap.enabled = true; this.autoNoShadow = false;
            this.syncShadowMaterials(this.view); this.renderer.shadowMap.needsUpdate = true;
          });
          this.renderer.shadowMap.enabled = false;
          this.autoNoShadow = true;
          this.syncShadowMaterials(this.view);
        } else if (this.pixelRatio > 0.6 && (budgetOverrun || this.fpsAvg < protectionTarget * 0.6)) {
          rec.steps.push(undoPr);
          this.pixelRatio = Math.max(0.6, +(this.pixelRatio - 0.2).toFixed(2));
          this.queueResize();
        } else if (this.mobile && this.fpsCap !== 30 && effectiveFpsLimit(S.settings, isMobileDevice()) === 'auto') {
          const prevCap = this.fpsCap;
          rec.steps.push(() => { this.fpsCap = prevCap; });
          this.fpsCap = 30;
          this.fpsAvg = 30;
        }
      }
    }
  }

  // 屏幕坐标 → 射线
  ray(clientX, clientY, camera) {
    this._rc = this._rc || new THREE.Raycaster();
    this._v2 = this._v2 || new THREE.Vector2();
    this._v2.set((clientX / this.width) * 2 - 1, -(clientY / this.height) * 2 + 1);
    this._rc.setFromCamera(this._v2, camera || this.view.camera);
    return this._rc;
  }
  // 世界坐标 → 屏幕像素
  project(v3, camera) {
    this._p = this._p || new THREE.Vector3();
    this._p.copy(v3).project(camera || this.view.camera);
    return { x: (this._p.x * 0.5 + 0.5) * this.width, y: (-this._p.y * 0.5 + 0.5) * this.height, behind: this._p.z > 1 };
  }
}

export const app = new App();
