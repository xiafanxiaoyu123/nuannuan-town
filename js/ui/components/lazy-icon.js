// 常驻栏共用观察器。滚动列表单独持有观察器和帧队列，重绘或退出时一起释放。
import { h } from '../../core/util.js';

const FRAME_BUDGET_MS = 5;
const hudIcons = createIconLoader();

export function lazyIcon(make, attrs) {
  return hudIcons.image(make, attrs);
}

export function createIconLoader(root = null) {
  const pending = new WeakMap();
  const visible = new Set();
  let observer = null;
  let timer = null;

  function image(make, attrs = {}) {
    if (typeof IntersectionObserver !== 'function') return h('img', { alt: '', ...attrs, src: make() });
    const img = h('img', { alt: '', ...attrs });
    pending.set(img, make);
    if (!observer) {
      observer = new IntersectionObserver(onVisibility, { root });
      if (root) timer = setTimeout(firstView, 0);
    }
    observer.observe(img);
    return img;
  }

  // 部分 WebView 的首个可见性通知会晚一拍。列表挂载后先量一次首屏，后续滚动交给观察器。
  function firstView() {
    const viewport = root.getBoundingClientRect();
    for (const img of root.querySelectorAll('img:not([src])')) {
      if (!pending.has(img)) continue;
      const b = img.getBoundingClientRect();
      if (b.height && b.bottom > viewport.top && b.top < viewport.bottom) visible.add(img);
    }
    paint();
  }

  function onVisibility(entries) {
    if (!observer) return;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) visible.delete(target);
      else if (pending.has(target)) visible.add(target);
    }
    if (!visible.size || timer !== null) return;
    paint();
  }

  function paint() {
    timer = null;
    const deadline = root ? performance.now() + FRAME_BUDGET_MS : Infinity;
    for (const img of visible) {
      visible.delete(img);
      if (root && (root.hidden || !root.contains(img))) continue;
      observer.unobserve(img);
      const make = pending.get(img);
      pending.delete(img);
      img.src = make();
      if (root && performance.now() >= deadline) break;
    }
    // 建模与编码之间把主线程还给输入事件。低帧率和后台窗口也无需等下一次动画刷新。
    if (visible.size) timer = setTimeout(paint, 0);
  }

  function dispose() {
    observer?.disconnect();
    observer = null;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    visible.clear();
  }

  return { image, dispose };
}
