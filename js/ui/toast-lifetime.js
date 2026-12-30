// 只控制屏幕上的提示。定时器不延长邀请、任务、交易或游戏规则本身的期限。
import { noticeSeconds } from '../core/preferences.js';

function stopToast(el) {
  clearTimeout(el._toastLifeTimer);
  clearTimeout(el._toastRemoveTimer);
}

function reading(el) {
  return el._toastPointing || el.contains(document.activeElement);
}

export function removeToast(el) {
  el.remove();
  stopToast(el);
}

export function renewToast(el, life) {
  stopToast(el);
  el.classList.remove('out');
  el._toastDuration = Math.max(life || 2400, noticeSeconds() * 1000, el.classList.contains('toast-actionable') ? 5000 : 0);
  if (reading(el) || !el.isConnected) return;
  el._toastLifeTimer = setTimeout(() => {
    if (reading(el)) return;
    el.classList.add('out');
    el._toastRemoveTimer = setTimeout(() => removeToast(el), 240);
  }, el._toastDuration);
}

export function holdToastAction(el) {
  const hold = () => {
    stopToast(el);
    el.classList.remove('out');
  };
  const resume = () => renewToast(el, el._toastDuration);
  el.addEventListener('focusin', hold);
  el.addEventListener('focusout', resume);
  el.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    el._toastPointing = true;
    hold();
  });
  el.addEventListener('pointerleave', () => {
    el._toastPointing = false;
    resume();
  });
}

export function appendToast(container, el, life) {
  container.append(el);
  while (el.parentElement === container && container.children.length > 3) {
    const older = [...container.children].filter(other => other !== el && !reading(other));
    const pending = older.find(item => item._entries) || older.find(item => !item.classList.contains('toast-actionable'));
    removeToast(pending || older[0] || el);
  }
  renewToast(el, life);
}
