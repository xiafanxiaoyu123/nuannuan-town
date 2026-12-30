// 正文保持一个文本节点。只在保存、换页时查找首行，滚动中不重复测量整页。
import { S, bus, save, visitLocked } from '../core/state.js';
import { paragraphPercent, saveParagraphPercent, rememberRead } from '../shared/book-shelf.js';

function lineLocator(box) {
  const text = box.querySelector('[data-home-page]')?.firstChild;
  if (!text?.length || text.nodeType !== Node.TEXT_NODE) return null;
  const range = document.createRange(), bounds = box.getBoundingClientRect();
  // 弹窗进场及横屏布局可能有缩放，scrollTop 使用的是未缩放坐标。
  const scale = bounds.height / box.offsetHeight;
  if (!scale) return null;
  const top = bounds.top + (box.clientTop + 3) * scale;
  const lineTop = offset => {
    range.setStart(text, offset);
    range.setEnd(text, offset + 1);
    return (range.getBoundingClientRect().top - top) / scale;
  };
  return {
    first() {
      if (!box.scrollTop) return 0;
      let lo = 0, hi = text.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (lineTop(mid) < -1) lo = mid + 1;
        else hi = mid;
      }
      // 跨段的空行没有可读字形，换字号后应落在跟随它的正文。
      while (lo + 1 < text.length && /\s/.test(text.data[lo])) lo++;
      return lo;
    },
    scrollTo(offset) {
      if (!Number.isSafeInteger(offset) || offset < 0 || offset >= text.length) return null;
      return offset === 0 ? 0 : box.scrollTop + lineTop(offset);
    },
  };
}

export function createBookPosition() {
  const source = S;
  let active = null;
  const current = () => active && source === S && !visitLocked() && active.box.isConnected;
  const capture = () => {
    if (!current()) return false;
    const { box, book, page, top } = active;
    const max = box.scrollHeight - box.clientHeight;
    if (max <= 0 || box.scrollTop === top) return false;
    active.offset = rememberRead(source, book, page, lineLocator(box)?.first());
    saveParagraphPercent(source, book, page, Math.round(box.scrollTop * 100 / max));
    active.top = box.scrollTop;
    return true;
  };
  // 系统切后台会同步存档，直接参与该次写入，不另起一个延迟计时器。
  const unbind = bus.on('beforeSave', capture);
  const restore = () => {
    if (!current()) return;
    const { box, book, page, offset } = active;
    const max = Math.max(0, box.scrollHeight - box.clientHeight);
    const target = lineLocator(box)?.scrollTo(offset) ?? max * paragraphPercent(source, book, page) / 100;
    box.scrollTop = Math.round(Math.min(max, Math.max(0, target)));
    active.top = box.scrollTop;
  };
  const resize = new ResizeObserver(restore);
  const scrolled = () => {
    if (current() && active.top !== active.box.scrollTop) save();
  };
  const detach = () => {
    if (!active) return;
    if (capture()) save();
    active.box.removeEventListener('scroll', scrolled);
    resize.disconnect();
    active = null;
  };
  return {
    bind(box, book, page, offset) {
      active = { box, book, page, offset, top: 0 };
      box.addEventListener('scroll', scrolled, { passive: true });
      resize.observe(box);
      resize.observe(box.querySelector('[data-home-page]'));
      if (box.isConnected) restore();
    },
    detach,
    dispose() { detach(); unbind(); },
  };
}
