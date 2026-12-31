// 染坊操作图签只承载图形。按钮同时提供可见短名和完整的读屏说明。
import { h } from '../../core/util.js';

const artwork = {
  spray: `
    <path fill="#9af4e6" d="M11 17h14l1 5q7 3 7 12v5q0 4-5 4H10q-4 0-4-4V28q0-5 5-6Z"/>
    <path fill="#20b6b4" stroke="none" d="M8 31q6-4 12 0t11-1v9q0 2-3 2H10q-2 0-2-2Z"/>
    <path fill="#ff7799" d="M8 6h18l6 3v5l-10 1v4H12v-5H6l-2-3Z"/>
    <path d="M24 15l5 7m-16 4v8" stroke="#fff" stroke-width="3"/>
    <path stroke="#098a98" stroke-width="3" d="M37 10l5-3m-5 7 6 1m-8 3 4 4"/>`,
  roller: `
    <g transform="rotate(-24 24 24)">
      <path d="M35 14h5v10H22v8" stroke-width="4"/>
      <rect fill="#ff7999" x="6" y="6" rx="4" width="30" height="15"/>
      <path fill="#ffe291" d="M17 32q0-3 5-3t5 3v9q0 4-5 4t-5-4Z"/>
      <path d="M11 10h13" stroke="#fff5dd" stroke-width="3"/>
      <path d="M6 25v4m5-4v8" stroke="#dc416e" stroke-width="3"/>
    </g>`,
  bubble: `
    <path fill="#ab94ff" d="M4 18q0-5 6-5h15v16H15l1 10-9 1-2-14Z"/>
    <path fill="#ffcf62" d="M20 14l9-6v23l-9-4Zm-8 16h9v3h-8Z"/>
    <path fill="#98f4f2" d="M33 9a5 5 0 1 0 10 0 5 5 0 1 0-10 0m1 16a6 6 0 1 0 12 0 6 6 0 1 0-12 0"/>
    <path d="M10 19h5m22-11 1-1m0 17 1-1" stroke="#fff" stroke-width="3"/>`,
  stamp: `
    <path fill="#ff829d" d="M18 24v-6q-6-4-3-10c3-7 15-7 18 0q3 6-3 10v6Z"/>
    <path fill="#ffd166" d="M9 25l7-3h16l7 3 3 12H6Z"/>
    <path d="M10 42h28" stroke="#be3e7b" stroke-width="4"/>
    <path d="M20 10l3-2M14 30h10" stroke="#fff" stroke-width="3"/>`,
  map: `
    <path fill="#90e0ca" d="M3 13l14-6 14 6 14-6v29l-14 6-14-6-14 6Z"/>
    <path fill="#fff2ca" d="M17 7v29l14 6V13Z"/>
    <path fill="#ff6892" d="M26 28Q15 17 15 12a11 10 0 0 1 22 0q0 6-11 16Z"/>
    <circle fill="#fff" cx="26" cy="12" r="4"/>`,
  sprint: `
    <path fill="#ffd841" d="M26 3h13L27 19h13L14 45l5-19H8Z"/>
    <path stroke="#e66140" stroke-width="3" d="M6 11h8M3 18h5m-3 15h6"/>`,
};

export const dyeToolNames = { spray: '喷壶', roller: '滚筒刷', bubble: '泡泡枪', stamp: '印章' };

export function dyeArt(id) {
  return h('b', {
    class: 'dye-art', 'aria-hidden': 'true',
    html: `<svg viewBox="0 0 48 48" focusable="false"><g fill="none" stroke="#402956" stroke-linejoin="round" stroke-linecap="round" stroke-width="3">${artwork[id]}</g></svg>`,
  });
}
