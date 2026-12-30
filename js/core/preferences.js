// 所有操作设置都在读取时收敛到安全范围，旧档无需重新开始。
import { S } from './state.js';
const bounded = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
export const CONTROL_RANGES = {
  joySize: [80, 200, 4, 108], joyEdge: [12, 120, 4, 20], joyBottom: [12, 180, 4, 24],
  cameraSensitivity: [0.3, 3, 0.1, 1], textScale: [1, 1.5, 0.05, 1], buttonScale: [1, 1.5, 0.05, 1],
};
export function controls() {
  const s = S.settings;
  return {
    moveSide: (s.moveSide === 'right' || s.moveSide === 'free') ? s.moveSide : 'left',
    ...Object.fromEntries(Object.entries(CONTROL_RANGES).map(([key, [min, max, , fallback]]) => [key, bounded(s[key], min, max, fallback)])),
  };
}
// 录屏时切档或恢复云备份也要保持私聊预览的选择。本机只存提醒级别。
export const PRIVATE_ALERT_KEY = 'nikki-town-private-alert-mode';
let sessionAlert;
export function privateAlerts() {
  if (sessionAlert) return sessionAlert;
  try {
    const value = localStorage.getItem(PRIVATE_ALERT_KEY);
    return value === 'hidden' || value === 'silent' ? value : 'preview';
  } catch { return 'hidden'; }
}
export function changePrivateAlerts(value) {
  if (!['preview', 'hidden', 'silent'].includes(value)) return false;
  try {
    localStorage.setItem(PRIVATE_ALERT_KEY, value);
    sessionAlert = undefined;
    return true;
  } catch {
    sessionAlert = value;
    return false;
  }
}

export function noticeSeconds() {
  const value = S?.settings?.noticeSeconds;
  return value === 5 || value === 10 ? value : 0;
}
export const daySeconds = () => [320, 640, 960].includes(S.settings.daySeconds) ? S.settings.daySeconds : 320;
export const creativeTimePaused = () => S.settings.pauseCreativeTime === true;
