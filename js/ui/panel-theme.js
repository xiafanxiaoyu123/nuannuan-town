// 弹窗的店招外框：按面板内容挑一种布料颜色，再给标题飘带配一枚图画。
// 只加样式属性和装饰节点，不改面板的文字、焦点与关闭流程。
import { h } from '../core/util.js';

const ART = {
  mail: '<rect x="5" y="11" width="38" height="27" rx="6" fill="#fff"/><path d="M7 15l17 13 17-13" fill="none" stroke="#6fa8d6" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="27" r="5.4" fill="#f0739f"/>',
  person: '<circle cx="24" cy="16" r="9.500" fill="#ffd9b8"/><path d="M13 16c0-9 5-12 11-12s11 3 11 12c-4-1-6-3-7-6-3 4-9 6-15 6z" fill="#e2768f"/><path d="M6 43c1-12 9-16 18-16s17 4 18 16z" fill="#7cc4ee"/>',
  bag: '<path d="M16 17v-4a8 8 0 0 1 16 0v4" fill="none" stroke="#a5663a" stroke-width="4"/><path d="M8 17h32l3 21a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z" fill="#eaa35f"/><path d="M8 17h32l1 9c-10 5-24 5-34 0z" fill="#ffd08f"/><rect x="20" y="24" width="8" height="8" rx="2.500" fill="#fff6df"/>',
  list: '<rect x="9" y="7" width="30" height="36" rx="5" fill="#fffaf0"/><path d="M17 4h14v8H17z" fill="#f0739f"/><path d="M22 21h11M22 29h11M22 36h7" stroke="#c9a98f" stroke-width="3" stroke-linecap="round"/><path d="M14 21l2 2 3-4M14 29l2 2 3-4" fill="none" stroke="#4cb38a" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>',
  home: '<path d="M4 24 24 6l20 18z" fill="#f0739f"/><path d="M10 23h28v19H10z" fill="#fff6df"/><path d="M20 29h9v13h-9z" fill="#c98a52"/><rect x="31" y="27" width="5" height="6" rx="1.500" fill="#7cc4ee"/>',
  gear: '<path d="M24 4l4 5 6-2 2 7 7 2-2 6 4 5-5 4 1 7-7 1-3 6-6-3-6 3-3-6-7-1 1-7-5-4 4-5-2-6 7-2 2-7 6 2z" fill="#8fb4d9"/><circle cx="24" cy="25" r="8" fill="#fff"/>',
  book: '<path d="M4 10c8-3 15-2 20 2v30c-5-4-12-5-20-2z" fill="#f58fb4"/><path d="M44 10c-8-3-15-2-20 2v30c5-4 12-5 20-2z" fill="#ffd05a"/><path d="M9 17c4-1 7-1 10 1M9 24c4-1 7-1 10 1M39 17c-4-1-7-1-10 1M39 24c-4-1-7-1-10 1" fill="none" stroke="#fff" stroke-width="2.800" stroke-linecap="round"/>',
  link: '<circle cx="13" cy="16" r="7" fill="#f58fb4"/><circle cx="35" cy="16" r="7" fill="#7cc4ee"/><path d="M3 39c0-10 5-14 10-14s10 4 10 14z" fill="#f58fb4"/><path d="M25 39c0-10 5-14 10-14s10 4 10 14z" fill="#7cc4ee"/><path d="M24 30s-5-3-5-7a3 3 0 0 1 5-2 3 3 0 0 1 5 2c0 4-5 7-5 7z" fill="#ffd05a"/>',
  gift: '<rect x="7" y="20" width="34" height="23" rx="4" fill="#f58fb4"/><rect x="4" y="13" width="40" height="10" rx="3.500" fill="#ffb3cb"/><path d="M20 13h8v30h-8z" fill="#ffd05a"/><path d="M24 13c-9 1-13-3-11-7s9-1 11 7zM24 13c9 1 13-3 11-7s-9-1-11 7z" fill="#ffd05a"/>',
  party: '<path d="M6 43 16 17l15 15z" fill="#f0739f"/><path d="M12 29l9 9M9 36l5 5" stroke="#ffd9e6" stroke-width="3.400"/><path d="M27 21c0-7 5-6 4-13M31 25c6-4 7 2 13-2" fill="none" stroke="#7cc4ee" stroke-width="3.400" stroke-linecap="round"/><circle cx="22" cy="10" r="2.800" fill="#ffd05a"/><circle cx="40" cy="12" r="3.200" fill="#62c496"/><circle cx="39" cy="34" r="2.800" fill="#ffd05a"/>',
  shell: '<path d="M24 42 6 24C4 12 14 6 24 6s20 6 18 18z" fill="#ffc7ae"/><path d="M24 41V8M23 40 12 14M25 40l11-26M22 39 7 24M26 39l15-15" stroke="#ef8f79" stroke-width="2.600" stroke-linecap="round"/><path d="M18 39h12l-2 5h-8z" fill="#ef8f79"/>',
  star: '<path d="M24 4l6 12.500 14 1.800-10.200 9.500 2.600 13.700L24 34.800 11.600 41.500l2.600-13.700L4 18.300l14-1.800z" fill="#ffd05a"/><path d="M24 10l4 8.500 9 1.200" fill="none" stroke="#fff6d2" stroke-width="3" stroke-linecap="round"/>',
  shop: '<path d="M7 21h34v22H7z" fill="#fff6df"/><path d="M5 8h38l3 12c-2 6-8 6-11 1-2 5-9 5-11 0-2 5-9 5-11 0-3 5-9 5-11-1z" fill="#f58fb4"/><path d="M15 8h9v13c-2 5-9 5-11 0zM33 8h10l3 12c-2 6-8 6-11 1z" fill="#fff"/><path d="M13 29h9v14h-9z" fill="#c98a52"/><rect x="27" y="29" width="10" height="8" rx="2" fill="#7cc4ee"/>',
  thread: '<rect x="12" y="4" width="24" height="7" rx="3" fill="#c98a52"/><rect x="12" y="37" width="24" height="7" rx="3" fill="#c98a52"/><path d="M15 11h18v26H15z" fill="#b79af0"/><path d="M15 17l18-4M15 24l18-4M15 31l18-4M17 36l16-3" stroke="#e5d9ff" stroke-width="2.600"/><path d="M33 33c9 0 9 6 6 10" fill="none" stroke="#b79af0" stroke-width="3" stroke-linecap="round"/>',
  leaf: '<path d="M40 6C18 5 7 14 9 34c20 3 32-6 31-28z" fill="#62c496"/><path d="M7 43c3-14 12-23 26-30" fill="none" stroke="#e4f8ea" stroke-width="3" stroke-linecap="round"/>',
  paw: '<ellipse cx="24" cy="31" rx="11" ry="9" fill="#e79a5b"/><ellipse cx="10" cy="22" rx="4.500" ry="6" fill="#e79a5b"/><ellipse cx="19" cy="13" rx="4.500" ry="6.500" fill="#e79a5b"/><ellipse cx="29" cy="13" rx="4.500" ry="6.500" fill="#e79a5b"/><ellipse cx="38" cy="22" rx="4.500" ry="6" fill="#e79a5b"/>',
  ask: '<path d="M6 9h36v25H27l-8 9v-9H6z" fill="#fff"/><circle cx="16" cy="22" r="3" fill="#f0739f"/><circle cx="24" cy="22" r="3" fill="#ffd05a"/><circle cx="32" cy="22" r="3" fill="#62c496"/>',
};

// 先看标题，再看面板自己的 class。第一条命中的生效。
const RULES = [
  [/账号|会员|离线版|只读|旧记录/, 'sky', 'person'], [/邮件|来信|回信|漂流瓶|便签/, 'sky', 'mail'],
  [/海螺|海岸|乐园|游乐|海风工坊/, 'sky', 'shell'], [/联机|来访|来往|小聚|好友/, 'mint', 'link'],
  [/背包/, 'butter', 'bag'], [/委托|任务|清单/, 'butter', 'list'], [/扭蛋|礼包|签$/, 'butter', 'gift'],
  [/庆典|节日/, 'rose', 'party'], [/设置|习惯|建议/, 'sky', 'gear'], [/公共建设|建造|建筑|街区|装修|布置/, 'wood', 'home'],
  [/居家|家园|照明|节奏|日常/, 'mint', 'home'], [/丰收|栽培|蘑菇|扑蝶/, 'mint', 'leaf'], [/大喵/, 'butter', 'paw'],
  [/裁缝|造型|穿搭|缎带|彩虹/, 'lav', 'thread'], [/教程|手账|书架|图鉴|故事/, 'wood', 'book'], [/营业|经营|料理|厨|无尽/, 'rose', 'shop'],
  [/回收/, 'mint', 'gift'], [/关$|练习|结算|展台|八音盒|弹奏|观星/, 'lav', 'star'], [/确认/, 'rose', 'ask'],
];
const CLASS_TONES = [
  [/homestead|hs-/, 'mint'], [/dye|tailor|craft|contest|piano/, 'lav'], [/journey|visit|coast|preferences|aqua|friends/, 'sky'],
  [/book-modal|arch-modal|build|decor/, 'wood'], [/home-modal|res-detail/, 'mint'], [/task|corner|req-modal/, 'butter'],
];

export function panelTheme(label = '', cls = '') {
  const text = typeof label === 'string' ? label : '';
  for (const [test, tone, art] of RULES) if (text && test.test(text)) return { tone, art };
  for (const [test, tone] of CLASS_TONES) if (test.test(cls)) return { tone, art: 'star' };
  return { tone: 'rose', art: 'star' };
}

/** 给弹窗挂上布料颜色；标题飘带前面插一枚图画，读屏时跳过。 */
export function dressPanel(box, { ribbon = '', cls = '' } = {}) {
  const { tone, art } = panelTheme(ribbon, cls);
  if (box.dataset) box.dataset.tone = tone;
  const sign = box.querySelector?.(':scope > .ribbon');
  sign?.prepend?.(h('i', { class: 'sign-art', 'aria-hidden': 'true', html: `<svg viewBox="0 0 48 48" focusable="false">${ART[art]}</svg>` }));
  return box;
}
