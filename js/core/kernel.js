// 暖暖小镇 v4.0 次世代微内核底座：确定性帧阶段调度、生命周期域、零GC算子池、四时段光影母版与音画震微反馈导演
import * as THREE from 'three';
import * as utilMod from './util.js';
import * as audioMod from './audio.js';
const clamp = utilMod.clamp || ((v, a, b) => Math.max(a, Math.min(b, v)));
const lerp = utilMod.lerp || ((a, b, t) => a + (b - a) * t);
const squashPulse = utilMod.squashPulse || (() => {});
const audio = audioMod.audio;

// 1. 确定性每帧更新阶段（自顶向下线性编排，消除散落帧监听）
export const PHASE = Object.freeze({
  CLOCK: 10,
  INPUT: 20,
  SIMULATION: 30,
  WORLD: 40,
  ACTOR: 50,
  CAMERA: 60,
  UI_SYNC: 70,
  POST_FX: 80,
});

// 2. 四时段暖调 PBR 光影与微缩模型后期母版（供大世界环境与 App 后处理同源插值）
export const ATMOSPHERE_PRESETS = Object.freeze({
  dawn: Object.freeze({
    id: 'dawn',
    name: '破晓晨露',
    hourRange: [5, 8],
    ambientHex: 0xffe8d6,
    ambientIntensity: 0.72,
    sunHex: 0xffcfb3,
    sunIntensity: 1.18,
    fogHex: 0xf7e3dc,
    post: Object.freeze({ tilt: 4.8, focus: 0.5, vig: 0.2, sat: 1.12, bloom: 0.24 }),
  }),
  noon: Object.freeze({
    id: 'noon',
    name: '晴昼暖阳',
    hourRange: [8, 16.5],
    ambientHex: 0xfff6eb,
    ambientIntensity: 0.84,
    sunHex: 0xfff1d6,
    sunIntensity: 1.35,
    fogHex: 0xebf4fa,
    post: Object.freeze({ tilt: 5.0, focus: 0.5, vig: 0.19, sat: 1.12, bloom: 0.2 }),
  }),
  dusk: Object.freeze({
    id: 'dusk',
    name: '晚霞金辉',
    hourRange: [16.5, 19.5],
    ambientHex: 0xffd5c2,
    ambientIntensity: 0.68,
    sunHex: 0xff9e6d,
    sunIntensity: 1.22,
    fogHex: 0xf4ccb8,
    post: Object.freeze({ tilt: 5.2, focus: 0.5, vig: 0.24, sat: 1.16, bloom: 0.28 }),
  }),
  night: Object.freeze({
    id: 'night',
    name: '星夜流萤',
    hourRange: [19.5, 29],
    ambientHex: 0x9bb3e8,
    ambientIntensity: 0.46,
    sunHex: 0x7b96d4,
    sunIntensity: 0.58,
    fogHex: 0x1e2942,
    post: Object.freeze({ tilt: 4.6, focus: 0.5, vig: 0.27, sat: 1.08, bloom: 0.32 }),
  }),
});

// 3. 音画震因果微反馈预设表（遵循声/画/震同步原则）
export const FEEL_PRESETS = Object.freeze({
  tap: Object.freeze({ sfx: 'click', hapticMs: 8, squash: 0.12, dur: 0.18 }),
  confirm: Object.freeze({ sfx: 'ok', hapticMs: 12, squash: 0.18, dur: 0.22 }),
  craft: Object.freeze({ sfx: 'pop', hapticMs: 15, squash: 0.22, dur: 0.26 }),
  reward: Object.freeze({ sfx: 'coin', hapticMs: 22, squash: 0.26, dur: 0.32 }),
  warn: Object.freeze({ sfx: 'err', hapticMs: 28, squash: 0.14, dur: 0.2 }),
  // 业务语义键：调用方按“发生了什么”取名，这里统一映射到现有音色，未登记的键才回落 tap
  ui_tick: Object.freeze({ sfx: 'tap', hapticMs: 6, squash: 0.08, dur: 0.16 }),
  ui_open: Object.freeze({ sfx: 'tab', hapticMs: 8, squash: 0.1, dur: 0.18 }),
  ui_confirm: Object.freeze({ sfx: 'ok', hapticMs: 12, squash: 0.16, dur: 0.22 }),
  pill_select: Object.freeze({ sfx: 'pick', hapticMs: 8, squash: 0.12, dur: 0.18 }),
  cloth_rustle: Object.freeze({ sfx: 'brush', hapticMs: 6, squash: 0.1, dur: 0.2 }),
  collect_pop: Object.freeze({ sfx: 'pop', hapticMs: 12, squash: 0.2, dur: 0.24 }),
  coin_gain: Object.freeze({ sfx: 'coin', hapticMs: 14, squash: 0.18, dur: 0.24 }),
  combo: Object.freeze({ sfx: 'good', hapticMs: 12, squash: 0.18, dur: 0.22 }),
  combo_up: Object.freeze({ sfx: 'perfect', hapticMs: 18, squash: 0.22, dur: 0.26 }),
  crit: Object.freeze({ sfx: 'perfect', hapticMs: 22, squash: 0.26, dur: 0.28 }),
  warm_chime: Object.freeze({ sfx: 'sparkle', hapticMs: 10, squash: 0.14, dur: 0.26 }),
  success: Object.freeze({ sfx: 'success', hapticMs: 20, squash: 0.24, dur: 0.3 }),
  clear: Object.freeze({ sfx: 'success', hapticMs: 22, squash: 0.26, dur: 0.32 }),
});

// 4. 确定性生命周期回收域（根治事件重复绑定、定时器泄漏与隐藏按钮残留焦点）
export class DisposableScope {
  constructor(label = 'anonymous') {
    this.label = label;
    this.disposed = false;
    this._cleanups = [];
  }

  own(cleanupOrDisposable) {
    if (!cleanupOrDisposable) return cleanupOrDisposable;
    if (this.disposed) {
      invokeCleanup(cleanupOrDisposable);
      return cleanupOrDisposable;
    }
    this._cleanups.push(cleanupOrDisposable);
    return cleanupOrDisposable;
  }

  listen(target, type, handler, options) {
    if (!target?.addEventListener || typeof handler !== 'function') return () => {};
    target.addEventListener(type, handler, options);
    const remove = () => target.removeEventListener(type, handler, options);
    this.own(remove);
    return remove;
  }

  timeout(fn, ms) {
    const id = setTimeout(fn, ms);
    this.own(() => clearTimeout(id));
    return id;
  }

  interval(fn, ms) {
    const id = setInterval(fn, ms);
    this.own(() => clearInterval(id));
    return id;
  }

  raf(fn) {
    if (typeof requestAnimationFrame !== 'function') return 0;
    const id = requestAnimationFrame(fn);
    this.own(() => typeof cancelAnimationFrame === 'function' && cancelAnimationFrame(id));
    return id;
  }

  // 当面板或 HUD 退场时自动释放内部残留焦点，防止 Space/Enter 误触隐藏按钮
  focusGuard(containerEl) {
    this.own(() => releaseFocusInside(containerEl));
    return containerEl;
  }

  child(label) {
    const sub = new DisposableScope(`${this.label}:${label}`);
    this.own(() => sub.dispose());
    return sub;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const items = this._cleanups.splice(0, this._cleanups.length);
    for (let i = items.length - 1; i >= 0; i--) {
      invokeCleanup(items[i]);
    }
  }
}

function invokeCleanup(item) {
  try {
    if (typeof item === 'function') item();
    else if (typeof item?.dispose === 'function') item.dispose();
  } catch {
    // 单个清理钩子异常不阻断后续资源回收
  }
}

export function releaseFocusInside(containerEl) {
  if (typeof document === 'undefined' || !containerEl?.contains) return false;
  const active = document.activeElement;
  if (active && containerEl.contains(active) && typeof active.blur === 'function') {
    active.blur();
    return true;
  }
  return false;
}

// 5. 热路径零 GC 数学算子池与二阶阻尼弹簧（严禁在 update(dt) 内 new THREE.*）
class ScratchPool {
  constructor() {
    this._v2 = Array.from({ length: 8 }, () => new THREE.Vector2());
    this._v3 = Array.from({ length: 16 }, () => new THREE.Vector3());
    this._quat = Array.from({ length: 6 }, () => new THREE.Quaternion());
    this._mat4 = Array.from({ length: 6 }, () => new THREE.Matrix4());
    this._box3 = Array.from({ length: 6 }, () => new THREE.Box3());
    this._color = Array.from({ length: 8 }, () => new THREE.Color());
  }

  v2(slot = 0, x = 0, y = 0) {
    return this._v2[slot & 7].set(x, y);
  }

  v3(slot = 0, x = 0, y = 0, z = 0) {
    return this._v3[slot & 15].set(x, y, z);
  }

  quat(slot = 0) {
    return this._quat[slot % 6].identity();
  }

  mat4(slot = 0) {
    return this._mat4[slot % 6].identity();
  }

  box3(slot = 0) {
    return this._box3[slot % 6].makeEmpty();
  }

  color(slot = 0, hex = 0xffffff) {
    return this._color[slot & 7].set(hex);
  }

  // 一维半隐式阻尼弹簧（state: { value, velocity }）
  spring1D(state, target, stiffness = 180, damping = 22, dt = 0.016) {
    if (!state) return target;
    const step = clamp(dt, 0.0001, 0.05);
    const force = (target - state.value) * stiffness;
    state.velocity = (state.velocity + force * step) * Math.exp(-damping * step);
    state.value += state.velocity * step;
    return state.value;
  }

  // 三维连续阻尼弹簧（state: { x, y, z, vx, vy, vz }）
  spring3D(state, tx, ty, tz, stiffness = 160, damping = 20, dt = 0.016) {
    if (!state) return null;
    const step = clamp(dt, 0.0001, 0.05);
    const decay = Math.exp(-damping * step);
    state.vx = ((state.vx || 0) + (tx - state.x) * stiffness * step) * decay;
    state.vy = ((state.vy || 0) + (ty - state.y) * stiffness * step) * decay;
    state.vz = ((state.vz || 0) + (tz - state.z) * stiffness * step) * decay;
    state.x += state.vx * step;
    state.y += state.vy * step;
    state.z += state.vz * step;
    return state;
  }
}

export const scratch = new ScratchPool();

function triggerHaptic(pattern) {
  if (!pattern || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate(pattern); } catch { /* 桌面或静默环境忽略 */ }
}

function pulseTarget(el, peakScale = 1.08, durSec = 0.22, baseScale = 1) {
  if (!el) return;
  if (el.scale) {
    squashPulse(el, Math.abs(peakScale - 1), durSec, baseScale);
    return;
  }
  if (typeof el.animate === 'function') {
    // 用独立 scale 属性而非 transform：不覆盖元素自身的 translate(-50%) 等定位变换，避免脉冲时跳位
    const frames = [{ scale: '1' }, { scale: peakScale.toFixed(3), offset: 0.38 }, { scale: '1' }];
    try { el.animate(frames, { duration: Math.round(durSec * 1000), easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); } catch { /* 忽略 */ }
  }
}

// 6. 音画震统一微反馈导演
class FeelDirector {
  cue(presetKey = 'tap', opts = {}) {
    const spec = FEEL_PRESETS[presetKey] || FEEL_PRESETS.tap;
    const sfxName = opts.sfx ?? spec.sfx;
    if (sfxName && audio?.sfx) audio.sfx(sfxName, opts.pitch ?? 0);
    triggerHaptic(opts.hapticMs ?? spec.hapticMs);
    if (opts.object3d?.scale) {
      squashPulse(opts.object3d, opts.squash ?? spec.squash, opts.dur ?? spec.dur, opts.baseScale ?? 1);
    }
    if (opts.el) pulseTarget(opts.el, 1 + (opts.squash ?? spec.squash) * 0.5, opts.dur ?? spec.dur);
  }

  squashPulse(target, amount = 0.16, dur = 0.22, baseScale = 1) {
    if (target?.scale) squashPulse(target, amount, dur, baseScale);
    else if (target) pulseTarget(target, 1 + amount * 0.5, dur, baseScale);
  }

  // 根据连击数 streak 触发递进脉冲缩放（1.05 → 最高 1.16）与轻快升调音效/微震动
  combo(streak = 1, el = null) {
    const count = Math.max(1, Math.floor(Number(streak) || 1));
    const scale = clamp(1.05 + (count - 1) * 0.016, 1.05, 1.16);
    const pitchStep = Math.min(10, count - 1);
    const hapticMs = Math.min(24, 8 + count * 2);
    audio?.sfx?.(count >= 6 ? 'perfect' : 'pop', pitchStep);
    triggerHaptic(hapticMs);
    pulseTarget(el, scale, 0.2);
    return { streak: count, scale, pitchStep, hapticMs };
  }

  // 工坊/小游戏结算时的星级仪式感反馈
  settle(stars = 3, el = null) {
    const lv = clamp(Math.round(Number(stars) || 0), 0, 3);
    const sfx = lv >= 3 ? 'fanfare' : lv === 2 ? 'success' : lv === 1 ? 'coin' : 'fail';
    const scale = lv >= 3 ? 1.14 : lv === 2 ? 1.1 : lv === 1 ? 1.06 : 0.96;
    const dur = lv >= 3 ? 0.34 : lv === 2 ? 0.28 : 0.22;
    audio?.sfx?.(sfx);
    triggerHaptic(lv >= 3 ? [18, 36, 26] : lv === 2 ? 18 : lv === 1 ? 12 : 22);
    pulseTarget(el, scale, dur);
    return { stars: lv, scale, sfx };
  }
}

export const feel = new FeelDirector();

// 7. 根据小时数采样当前时段光影与后期处理预设
export function resolveAtmosphereByHour(hour = 12) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 5 && h < 8) return blendAtmosphere(ATMOSPHERE_PRESETS.dawn, ATMOSPHERE_PRESETS.noon, (h - 5) / 3);
  if (h >= 8 && h < 16.5) return ATMOSPHERE_PRESETS.noon;
  if (h >= 16.5 && h < 19.5) return blendAtmosphere(ATMOSPHERE_PRESETS.dusk, ATMOSPHERE_PRESETS.night, (h - 16.5) / 3);
  return ATMOSPHERE_PRESETS.night;
}

function blendAtmosphere(a, b, t) {
  const k = clamp(t, 0, 1);
  return {
    id: k < 0.5 ? a.id : b.id,
    name: k < 0.5 ? a.name : b.name,
    ambientIntensity: lerp(a.ambientIntensity, b.ambientIntensity, k),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, k),
    post: {
      tilt: lerp(a.post.tilt, b.post.tilt, k),
      focus: lerp(a.post.focus, b.post.focus, k),
      vig: lerp(a.post.vig, b.post.vig, k),
      sat: lerp(a.post.sat, b.post.sat, k),
      bloom: lerp(a.post.bloom, b.post.bloom, k),
    },
  };
}

// 8. 次世代微内核总控（管理板块注册、帧阶段钩子与当前视图生命周期域）
class NikkiKernel {
  constructor() {
    this.version = '4.0.0-next';
    this.domains = new Map();
    this.systems = [];
    this.viewScope = new DisposableScope('initial-view');
    this.scratch = scratch;
    this.feel = feel;
  }

  registerDomain(id, meta = {}) {
    if (!id || typeof id !== 'string') return null;
    const record = Object.freeze({
      id,
      name: meta.name || id,
      owner: meta.owner || id,
      entry: meta.entry || null,
      registeredAt: Date.now(),
    });
    this.domains.set(id, record);
    return record;
  }

  registerSystem(id, phase = PHASE.SIMULATION, updateFn) {
    if (typeof phase === 'function') {
      updateFn = phase;
      phase = PHASE.SIMULATION;
    }
    if (typeof updateFn !== 'function') return () => {};
    const entry = { id: String(id || 'sys'), phase: Number(phase) || PHASE.SIMULATION, update: updateFn };
    this.systems.push(entry);
    this.systems.sort((a, b) => a.phase - b.phase);
    return () => {
      const idx = this.systems.indexOf(entry);
      if (idx >= 0) this.systems.splice(idx, 1);
    };
  }

  rotateViewScope(viewName = 'view') {
    if (this.viewScope) this.viewScope.dispose();
    this.viewScope = new DisposableScope(viewName);
    return this.viewScope;
  }

  stepSystems(dt, elapsed) {
    for (let i = 0; i < this.systems.length; i++) {
      this.systems[i].update(dt, elapsed);
    }
  }

  snapshot() {
    return {
      version: this.version,
      domains: [...this.domains.keys()],
      systemCount: this.systems.length,
      activeViewScope: this.viewScope?.label || null,
    };
  }
}

export const kernel = new NikkiKernel();
