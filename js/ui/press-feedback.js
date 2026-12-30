import { audio } from '../core/audio.js';
import { S } from '../core/state.js';

const TARGET = 'button, [role="button"], [role="tab"], .slot, .quest, a.btn';
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export const hapticsOn = () => S?.settings?.haptics !== false;

// Android WebView 在用户尚未激活页面时会把 vibrate 记成控制台错误，等第一次真实手势后再震
export function buzz(pattern = 8) {
  if (!hapticsOn()) return false;
  try { if (navigator.userActivation?.hasBeenActive) return !!navigator.vibrate?.(pattern); } catch { /* 部分 WebView 不支持 */ }
  return false;
}

const isPrimary = (el) => el.matches('.btn:not(.alt):not(.sm), .primary, .kr-pick');
const soundFor = (el) => (el.matches('[role="tab"], .tab, .dye-seg, .menu-tab, .dye-chip') ? 'tab' : isPrimary(el) ? 'click' : 'tap');

function animatePress(el, scale, timing) {
  // 方向箭头和海岸热点用 transform 放到屏幕坐标。单独的 scale 会把位移一起缩小，导致抬手时点到地面。
  if (el.style.transform.includes('translate')) {
    return el.animate({ transform: scale.map(value => `scale(${value})`) }, { ...timing, composite: 'add' });
  }
  return el.animate({ scale }, timing);
}

export function installPressFeedback() {
  if (installPressFeedback.done) return;
  installPressFeedback.done = true;
  const layer = document.createElement('div');
  layer.className = 'press-ripples';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const held = new Map();
  const shakeMap = new WeakMap();
  let sfxTimer = 0;

  const ripple = (box, x, y) => {
    if (layer.childElementCount > 6) return;
    const size = Math.min(150, Math.max(46, Math.max(box.width, box.height) * 1.35));
    const dot = document.createElement('i');
    dot.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`;
    layer.append(dot);
    dot.animate([{ transform: 'scale(.25)', opacity: 0.5 }, { transform: 'scale(1)', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => dot.remove();
  };

  window.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const el = e.target?.closest?.(TARGET);
    if (!el || el.closest('[data-no-press]')) return;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') {
      // 点了不能按的键：摇一下头并同步状态类，高频连点时复用同一计时器防止堆积
      const prev = shakeMap.get(el);
      if (prev) {
        prev.anim?.cancel?.();
        clearTimeout(prev.timer);
      }
      el.classList.add('is-disabled-shake');
      const anim = !reduced() && typeof el.animate === 'function'
        ? el.animate({ translate: ['0', '-3px', '3px', '-2px', '0'] }, { duration: 220, easing: 'ease-out' })
        : null;
      const timer = setTimeout(() => {
        el.classList.remove('is-disabled-shake');
        shakeMap.delete(el);
      }, 220);
      shakeMap.set(el, { anim, timer });
      buzz([6, 40, 6]);
      return;
    }
    if (!el.matches('.dye-pbtn')) buzz(isPrimary(el) ? 12 : 6); // 染坊技能键自己按手势轻重震
    if (reduced()) return;
    const prevHeld = held.get(e.pointerId);
    if (prevHeld) prevHeld.anim?.cancel?.();
    // 缩放也会改变命中范围。紧凑按钮在按住时保留原有边缘，用水波与回弹提示。
    const box = el.getBoundingClientRect();
    const compact = Math.min(box.width, box.height, el.offsetWidth, el.offsetHeight) < 48;
    const down = compact ? '1' : '0.93';
    const anim = animatePress(el, ['1', down], { duration: 70, easing: 'ease-out', fill: 'forwards' });
    held.set(e.pointerId, { el, anim, down });
    ripple(box, e.clientX, e.clientY);
  }, true);

  const release = (e) => {
    const rec = held.get(e.pointerId);
    if (!rec) return;
    held.delete(e.pointerId);
    rec.anim.cancel();
    if (!rec.el.isConnected) return;
    // 超调曲线会把最后一段插值推到 1 以下，紧凑按钮在整个回弹期间都需保留边缘。
    const compact = rec.down === '1';
    const easing = compact ? 'ease-out' : 'cubic-bezier(.3,1.5,.5,1)';
    animatePress(rec.el, [rec.down, compact ? '1.025' : '1.05', '1'], { duration: 240, easing });
  };
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', () => {
    for (const rec of held.values()) rec.anim?.cancel?.();
    held.clear();
  });

  // 有些按钮自己没写音效：点击处理完如果这一下还没响过声音，就补一个，已经响过的不重复
  window.addEventListener('click', (e) => {
    const el = e.target?.closest?.(TARGET);
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    const at = performance.now();
    if (sfxTimer) clearTimeout(sfxTimer);
    sfxTimer = setTimeout(() => {
      sfxTimer = 0;
      if ((audio.lastSfxAt || 0) >= at - 5) return;
      audio.init();
      audio.sfx(soundFor(el));
    }, 0);
  }, true);
}
