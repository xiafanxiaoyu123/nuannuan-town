import { POSE_GROUPS } from '../shared/photo-festival.js';

const DELAYS = [3, 5, 10];
export const nextPhotoDelay = delay => DELAYS[(DELAYS.indexOf(delay) + 1) % DELAYS.length];

// 固定机位无法再翻转镜头，复用这个位置选择延迟和取消，保留原来的快门热区。
export function syncPhotoMode(state, el) {
  if (!el) return;
  const fixed = !!state.fixed;
  const counting = fixed && state.timer > 0;
  const mode = el._mode;
  mode.toggleAttribute('data-photo-delay', fixed);
  mode.classList.toggle('counting', counting);
  if (fixed) {
    mode.textContent = counting ? '取消计时' : state.delay + ' 秒';
    mode.setAttribute('aria-label', counting ? '取消支架倒计时' :
      '支架倒计时 ' + state.delay + ' 秒，点按切换到 ' + nextPhotoDelay(state.delay) + ' 秒');
    el._tip.textContent = counting ? '支架 · 可取消计时' : '支架 · 快门后 ' + state.delay + ' 秒拍';
  } else {
    mode.textContent = state.mode === 'selfie' ? '拍别人' : '自拍';
    mode.removeAttribute('aria-label');
    el._tip.textContent = state.mode === 'selfie' ? '自拍' : '拍别人';
  }
  if (state.group && (state.mode === 'selfie' || fixed)) {
    el._tip.textContent += ' · 动作组 ' + (POSE_GROUPS.find(group => group.id === state.group)?.name || '');
  }
}

export function clearPhotoTimer(state, el) {
  state.timer = 0;
  if (el) el._count.textContent = '';
  syncPhotoMode(state, el);
}
