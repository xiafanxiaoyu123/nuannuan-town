// 局内按钮图画：裁缝铺、钓场与乐园共用。只画图，不放文字；状态由按钮自身的 class 与变量表示。
import { h } from '../core/util.js';

const ART = {
  // —— 裁缝铺 ——
  needle: '<path d="M37 7 14 32" stroke="#8d97b8" stroke-width="4" stroke-linecap="round"/><path d="M39 5l3 3-4 4-3-3z" fill="#c9d0e6"/><path d="M36 11c8 6 3 14-6 12s-17 3-13 11 14 6 19 3" fill="none" stroke="#f0739f" stroke-width="3.4" stroke-linecap="round"/><path d="M14 32l-5 8 8-5z" fill="#6d7698"/>',
  shuttle: '<path d="M4 24c8-13 32-13 40 0-8 13-32 13-40 0z" fill="#f3bd4d"/><path d="M4 24c8-13 32-13 40 0-9-7-31-7-40 0z" fill="#ffe09a"/><rect x="15" y="19" width="18" height="10" rx="5" fill="#fffaf0"/><path d="M19 19v10M24 19v10M29 19v10" stroke="#f0739f" stroke-width="2.6"/>',
  crown: '<path d="M7 36 5 15l11 8 8-14 8 14 11-8-2 21z" fill="#ffd05a"/><path d="M7 36l-.6-6h35.2L41 36z" fill="#f0a93a"/><circle cx="24" cy="26" r="4" fill="#f0739f"/><circle cx="5" cy="14" r="3" fill="#fff0bf"/><circle cx="24" cy="8" r="3" fill="#fff0bf"/><circle cx="43" cy="14" r="3" fill="#fff0bf"/>',
  flame: '<path d="M25 4c3 9 13 13 13 25a14 14 0 0 1-28 0c0-7 5-10 6-16 4 2 5 5 5 8 3-4 5-9 4-17z" fill="#ff8a4c"/><path d="M25 23c2 5 6 6 6 12a7 7 0 0 1-14 0c0-5 6-6 8-12z" fill="#ffdf7a"/>',
  dress: '<path d="M17 6h4l3 4 3-4h4l2 12-3 5 9 18c-9 4-21 4-30 0l9-18-3-5z" fill="#f58fb4"/><path d="M18 23h12l2 5H16z" fill="#fff3f8"/><path d="M12 35c8 3 16 3 24 0" fill="none" stroke="#fff3f8" stroke-width="2.6"/>',
  paw: '<ellipse cx="24" cy="31" rx="11" ry="9" fill="#e79a5b"/><ellipse cx="10" cy="22" rx="4.5" ry="6" fill="#e79a5b"/><ellipse cx="19" cy="13" rx="4.5" ry="6.5" fill="#e79a5b"/><ellipse cx="29" cy="13" rx="4.5" ry="6.5" fill="#e79a5b"/><ellipse cx="38" cy="22" rx="4.5" ry="6" fill="#e79a5b"/>',
  // —— 钓场 ——
  claw: '<path d="M24 4v13" stroke="#8d97b8" stroke-width="4.4" stroke-linecap="round"/><circle cx="24" cy="20" r="6.5" fill="#f3bd4d"/><path d="M19 23C9 26 7 35 14 43l4-5c-3-5-1-9 5-11zM29 23c10 3 12 12 5 20l-4-5c3-5 1-9-5-11z" fill="#f0a93a"/><circle cx="24" cy="20" r="2.6" fill="#fff6dc"/>',
  cut: '<path d="M14 10l20 27M34 10 14 37" stroke="#aeb7d3" stroke-width="4.4" stroke-linecap="round"/><circle cx="12" cy="38" r="5.4" fill="none" stroke="#f0739f" stroke-width="4"/><circle cx="36" cy="38" r="5.4" fill="none" stroke="#f0739f" stroke-width="4"/>',
  reel: '<circle cx="22" cy="25" r="15" fill="#7cc4ee"/><circle cx="22" cy="25" r="8" fill="#e9f7ff"/><circle cx="22" cy="25" r="3" fill="#4b8fbd"/><path d="M35 17h8" stroke="#4b8fbd" stroke-width="4" stroke-linecap="round"/><circle cx="43" cy="11" r="4" fill="#ffd05a"/><path d="M43 12v6" stroke="#4b8fbd" stroke-width="4"/>',
  clover: '<path d="M24 26c2 7 4 12 9 17" stroke="#3f9a72" stroke-width="3.6" fill="none" stroke-linecap="round"/><g fill="#62c496"><path d="M23 24C12 26 6 20 9 13c3-5 9-4 11 1 2 3 3 7 3 10z"/><path d="M25 24c11 2 17-4 14-11-3-5-9-4-11 1-2 3-3 7-3 10z"/><path d="M23 25c-6 9-14 11-17 5-2-6 3-9 8-8 3 0 7 1 9 3z"/><path d="M25 25c6 9 14 11 17 5 2-6-3-9-8-8-3 0-7 1-9 3z"/></g>',
  magnet: '<path d="M9 8h10v17a5 5 0 0 0 10 0V8h10v17a15 15 0 0 1-30 0z" fill="#f0647f"/><path d="M9 8h10v7H9zM29 8h10v7H29z" fill="#eef1fa"/><path d="M4 41l4-3M24 46v-3M44 41l-4-3" stroke="#ffd05a" stroke-width="3" stroke-linecap="round"/>',
  sonar: '<circle cx="24" cy="24" r="18" fill="#d9f3f3"/><circle cx="24" cy="24" r="12" fill="none" stroke="#4cb3b0" stroke-width="3"/><circle cx="24" cy="24" r="5" fill="#4cb3b0"/><path d="M24 24 38 13" stroke="#f0739f" stroke-width="3.4" stroke-linecap="round"/>',
  steady: '<path d="M24 5v9" stroke="#8d97b8" stroke-width="3.6"/><path d="M24 12c8 0 12 7 12 14S31 42 24 42 12 33 12 26s4-14 12-14z" fill="#fffaf0"/><path d="M12 27h24c0 8-5 15-12 15S12 35 12 27z" fill="#f0739f"/><path d="M12 27h24" stroke="#fff" stroke-width="2.4"/>',
  crab: '<path d="M8 20c-5-6-2-13 5-12-3 3-2 6 1 8M40 20c5-6 2-13-5-12 3 3 2 6-1 8" fill="#f27b63"/><ellipse cx="24" cy="28" rx="16" ry="12" fill="#f27b63"/><path d="M9 34l-5 6M39 34l5 6M14 38l-3 6M34 38l3 6" stroke="#d95d48" stroke-width="3.2" stroke-linecap="round"/><circle cx="19" cy="24" r="2.6" fill="#5b2b2a"/><circle cx="29" cy="24" r="2.6" fill="#5b2b2a"/><path d="M19 32c3 3 7 3 10 0" fill="none" stroke="#5b2b2a" stroke-width="2.4" stroke-linecap="round"/>',
  oar: '<path d="M10 40 30 18" stroke="#c98a52" stroke-width="5" stroke-linecap="round"/><path d="M28 20c-3-7 2-15 13-15 1 11-6 17-13 15z" fill="#eab06f"/><path d="M4 43c4-4 8-4 12 0s8 4 12 0" fill="none" stroke="#6bbfe6" stroke-width="3.4" stroke-linecap="round"/>',
  school: '<path d="M5 17c6-8 17-8 23 0-6 8-17 8-23 0z" fill="#7cc4ee"/><path d="M27 17l8-6v12z" fill="#5aa9d6"/><circle cx="12" cy="15.500" r="2" fill="#27465d"/><path d="M15 34c6-7 16-7 21 0-5 7-15 7-21 0z" fill="#ffd05a"/><path d="M35 34l8-6v12z" fill="#f0a93a"/><circle cx="21" cy="32.500" r="2" fill="#5b3a1a"/>',
  anchor: '<circle cx="24" cy="9" r="4.500" fill="none" stroke="#5c7fae" stroke-width="3.6"/><path d="M24 14v28M15 21h18" stroke="#5c7fae" stroke-width="4.4" stroke-linecap="round"/><path d="M7 28c1 9 8 14 17 14s16-5 17-14" fill="none" stroke="#5c7fae" stroke-width="4.4" stroke-linecap="round"/>',
  // —— 乐园 ——
  bell: '<path d="M24 6c10 0 13 8 13 17 0 6 2 9 5 12H6c3-3 5-6 5-12 0-9 3-17 13-17z" fill="#ffd05a"/><path d="M6 35h36" stroke="#e39b2f" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="41" r="4" fill="#e39b2f"/>',
  horn: '<path d="M7 20h8L36 8v32L15 28H7z" fill="#ffd05a"/><path d="M36 8v32" stroke="#e39b2f" stroke-width="4" stroke-linecap="round"/><path d="M12 28l3 12h6l-3-11z" fill="#e39b2f"/><path d="M41 18c3 3 3 9 0 12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  wing: '<path d="M6 30C8 15 22 8 42 7c-2 6-5 9-9 11 3 0 5 0 7-1-3 7-8 10-13 11 2 1 4 1 6 0-5 8-17 11-27 2z" fill="#fff"/><path d="M6 30c7-8 15-13 25-16" fill="none" stroke="#a9c8ea" stroke-width="3" stroke-linecap="round"/>',
  ring: '<circle cx="24" cy="27" r="14" fill="none" stroke="#ffd05a" stroke-width="6"/><path d="M17 8h14l-7 8z" fill="#fff"/><path d="M14 22c2-4 5-6 9-6" fill="none" stroke="#fff3c9" stroke-width="3" stroke-linecap="round"/>',
  dash: '<path d="M28 3 10 27h11l-3 18 20-26H26z" fill="#ffd05a" stroke="#fff" stroke-width="2.600" stroke-linejoin="round"/>',
  cheer: '<circle cx="24" cy="26" r="16" fill="#ffd9a8"/><path d="M8 24C2 18 3 10 7 5M40 24c6-6 5-14 1-19" fill="none" stroke="#ffd9a8" stroke-width="5" stroke-linecap="round"/><path d="M16 27c0 14 16 14 16 0z" fill="#b4405c"/><path d="M15 21l4-2M33 21l-4-2" stroke="#5b3a3a" stroke-width="3" stroke-linecap="round"/>',
  wave: '<path d="M4 38C4 20 16 8 30 10c8 1 12 8 9 13-3 4-9 3-9-1-6 1-7 11 1 16z" fill="#66b9e6"/><path d="M4 38h40" stroke="#3e93c4" stroke-width="5" stroke-linecap="round"/><circle cx="41" cy="8" r="2.600" fill="#fff"/>',
  camera: '<path d="M6 15h9l3-5h12l3 5h9v24H6z" fill="#fff"/><circle cx="24" cy="27" r="9" fill="#7cc4ee"/><circle cx="24" cy="27" r="4" fill="#27465d"/><circle cx="37" cy="20" r="2" fill="#f0739f"/>',
  splash: '<path d="M24 5c6 9 9 13 9 18a9 9 0 0 1-18 0c0-5 3-9 9-18z" fill="#66b9e6"/><path d="M6 32c4 8 10 11 18 11s14-3 18-11c-5 3-8 3-10 1-3 4-13 4-16 0-2 2-5 2-10-1z" fill="#3e93c4"/>',
  squirt: '<path d="M6 20h22v10H16l-2 11H6z" fill="#f0739f"/><rect x="28" y="22" width="5" height="6" fill="#ffd05a"/><circle cx="38" cy="25" r="3" fill="#66b9e6"/><circle cx="44" cy="19" r="2.400" fill="#66b9e6"/><circle cx="44" cy="31" r="2.400" fill="#66b9e6"/>',
  eye: '<path d="M3 24c10-16 32-16 42 0-10 16-32 16-42 0z" fill="#fff"/><circle cx="24" cy="24" r="8" fill="#7cc4ee"/><circle cx="24" cy="24" r="3.600" fill="#27465d"/>',
};

const svg = (name) => `<svg viewBox="0 0 48 48" focusable="false">${ART[name] || ''}</svg>`;

/** 一枚装饰图画；读屏文字由所在按钮提供。 */
export function hudArt(name) {
  return h('i', { class: 'hud-art', 'data-art': name, 'aria-hidden': 'true', html: svg(name) });
}

/** 换图：同一张不重画，局内每帧调用也不产生新节点。 */
export function swapArt(el, name) {
  if (!el || el.dataset.art === name) return;
  el.dataset.art = name;
  el.innerHTML = svg(name);
}
