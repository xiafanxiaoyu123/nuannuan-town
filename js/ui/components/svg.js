// 无状态矢量图标，供 UI 与玩法面板共用；不依赖 ui 单例。
import { h } from '../../core/util.js';

export const SVG = {
  more: '<svg viewBox="0 0 24 24"><circle class="fill" cx="5" cy="12" r="1.8"/><circle class="fill" cx="12" cy="12" r="1.8"/><circle class="fill" cx="19" cy="12" r="1.8"/></svg>',
  hanger: '<svg viewBox="0 0 24 24"><path d="M12 8.4V7.6c0-.8.6-1.1 1.1-1.5a2.1 2.1 0 1 0-3.2-1.8M12 8.4l8.4 6.2c1.1.8.5 2.6-.9 2.6h-15c-1.400 0-2-1.800-.9-2.600L12 8.400z"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3.500 11.500 12 4l8.500 7.500M5.500 10v8.500a1 1 0 0 0 1 1H10v-5h4v5h3.500a1 1 0 0 0 1-1V10"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.200"/><path d="M12 2.800v2.600M12 18.600v2.600M2.800 12h2.600M18.600 12h2.600M5.500 5.500l1.800 1.800M16.700 16.700l1.800 1.800M5.500 18.500l1.800-1.800M16.700 7.300l1.800-1.800"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2.500 12c2.400-4.200 5.600-6.300 9.500-6.300s7.100 2.100 9.500 6.300c-2.400 4.200-5.600 6.300-9.500 6.300S4.900 16.200 2.500 12z"/><circle cx="12" cy="12" r="2.800"/></svg>',
  rotate: '<svg viewBox="0 0 24 24"><path d="M4.500 12a7.500 7.500 0 1 1 2.400 5.500M4.500 18.500v-4.300h4.300"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M14.500 5.500 8 12l6.500 6.500"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path class="fill" d="M12 2.800l2.800 5.900 6.400.8-4.700 4.400 1.200 6.400L12 17.200l-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.8z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path class="fill" d="M12 20.500s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.900a4.300 4.300 0 0 1 7.500 2.600c0 5.400-7.500 10-7.500 10z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path class="fill" d="M12 3.5c3 3.900 5.500 6.700 5.500 10a5.500 5.500 0 0 1-11 0c0-3.300 2.500-6.100 5.500-10z"/></svg>',
    flag: '<svg viewBox="0 0 24 24"><path d="M6 21V4M6 5h11l-2.200 3.500L17 12H6"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M7.500 4.500h9v4.800a4.500 4.500 0 0 1-9 0zM7.500 6H4.800v1.200a3 3 0 0 0 3 3M16.500 6h2.700v1.200a3 3 0 0 1-3 3M12 13.800v3.400M8.500 19.500h7M9.800 17.200h4.400"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.2 20c.5-3.4 2.7-5.2 6.8-5.2s6.3 1.8 6.8 5.2"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4.5 7 7.5 6 7.5-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5.500" y="10.500" width="13" height="9" rx="2.200"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V6M6.500 11.500 12 6l5.500 5.500"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path class="fill" d="M8 5.500v13l11-6.500z"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path d="M8.500 12.500V6a1.500 1.500 0 0 1 3 0v5m0-1.500a1.500 1.500 0 0 1 3 0V11m0-.5a1.500 1.500 0 0 1 3 0v4c0 3.500-2 6-5.500 6-2.500 0-3.800-1-5-3l-2.300-3.800a1.400 1.400 0 0 1 2.300-1.500l1.500 1.800"/></svg>',
  sprout: '<svg viewBox="0 0 24 24"><path d="M12 21v-7.500"/><path d="M12 13.500c0-3.600 2.900-6.500 6.500-6.500 0 3.600-2.900 6.500-6.500 6.500z"/><path d="M12 16.400c0-2.900-2.300-5.200-5.200-5.200 0 2.900 2.300 5.200 5.200 5.200z"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M8.500 7V6a3.500 3.500 0 0 1 7 0v1"/><path d="M5 9.300A1.800 1.800 0 0 1 6.800 7.5h10.400A1.800 1.800 0 0 1 19 9.300V18a2.500 2.500 0 0 1-2.500 2.500h-9A2.500 2.500 0 0 1 5 18V9.300z"/><path d="M5 12.500h14"/></svg>',
  gift: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="4" rx="1"/><path d="M6 13v6a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19v-6M12 9v11.500"/><path d="M12 9C10 9 7.5 8.6 7.5 6.5a2 2 0 0 1 4-0.5c.3 1.2.5 2.2.5 3zm0 0c2 0 4.5-.4 4.5-2.5a2 2 0 0 0-4-.5c-.3 1.2-.5 2.2-.5 3z"/></svg>',
  door: '<svg viewBox="0 0 24 24"><path d="M6 20.5V5.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v15"/><path d="M3.5 20.5h17"/><path d="M13.5 12.5h.01"/></svg>',
  // 奇想染坊：调色盘 + 三个颜料点
  palette: '<svg viewBox="0 0 24 24"><path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.6 0 2.4-.9 2.4-2 0-1.100-.9-1.600-.9-2.600 0-.9.7-1.600 1.7-1.600h1.4a4 4 0 0 0 4-4c0-3.8-3.8-6.8-8.6-6.8z"/><circle class="fill" cx="8" cy="9" r="1.2"/><circle class="fill" cx="12" cy="7.2" r="1.2"/><circle class="fill" cx="16" cy="9.2" r="1.2"/></svg>',
  // 每日任务：日历打卡本
  calendar: '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2.4"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/><path d="m9 14.5 2.1 2.1 4.2-4.2"/></svg>',
  // 好友：双人剪影
  users: '<svg viewBox="0 0 24 24"><circle cx="9.2" cy="8.2" r="2.8"/><path d="M3.8 19.5c.4-2.8 2.2-4.4 5.4-4.4s5 1.6 5.4 4.4"/><circle cx="16.5" cy="9.2" r="2.2"/><path d="M15.2 15.3c2.4.2 4.1 1.5 4.5 4.2"/></svg>',
  // 诺诺伊的日常：暖心下午茶杯
  tea: '<svg viewBox="0 0 24 24"><path d="M5 9.5h11v5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14.5z"/><path d="M16 10.5h1.8a2.2 2.2 0 0 1 0 4.4H16"/><path d="M4 20.5h13"/><path d="M8.5 6.5c0-1 .8-1.5.8-2.5M12.5 6.5c0-1 .8-1.5.8-2.5"/></svg>',
  // 牧场：萌宠爪印
  paw: '<svg viewBox="0 0 24 24"><ellipse class="fill" cx="12" cy="15.8" rx="4.2" ry="3.4"/><circle class="fill" cx="6.5" cy="10.8" r="1.7"/><circle class="fill" cx="10" cy="8.2" r="1.7"/><circle class="fill" cx="14" cy="8.2" r="1.7"/><circle class="fill" cx="17.5" cy="10.8" r="1.7"/></svg>',
  // 公共建设：工坊木槌与基座
  hammer: '<svg viewBox="0 0 24 24"><path d="m13.5 6.5 4 4M11 9l-6.5 6.5a1.6 1.6 0 0 0 2.3 2.3L13.3 11.3"/><path d="m12.2 5.2 3-2.2 5.8 5.8-2.2 3z"/><path d="M14 19.5h6"/></svg>',
  // 剧情剧场：场记板
  clapper: '<svg viewBox="0 0 24 24"><rect x="4" y="9.5" width="16" height="10.5" rx="2"/><path d="M4 9.5V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5"/><path d="m7.5 5 2 4.5M13.5 5l2 4.5"/><path class="fill" d="M10.2 12.4v5l4.4-2.5z"/></svg>',
  // 奇妙料理屋：主厨餐盖
  chef: '<svg viewBox="0 0 24 24"><path d="M4.5 15.5a7.5 7.5 0 0 1 15 0z"/><circle cx="12" cy="6.2" r="1.4"/><path d="M3 15.5h18M5.5 18.5h13"/></svg>',
  // 居民：邻里笑脸对话泡
  chatHeart: '<svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 0 1 15 0c0 4.1-3.4 7.2-7.5 7.2-1.3 0-2.6-.3-3.7-.9L4.5 19.5l1.1-3.3A7.2 7.2 0 0 1 4.5 12z"/><path d="M9.2 11.2v.2M14.8 11.2v.2"/><path d="M9.3 14c.7.9 1.6 1.3 2.7 1.3s2-.4 2.7-1.3"/></svg>',
  // 人物：角色肖像卡
  portrait: '<svg viewBox="0 0 24 24"><rect x="4.5" y="3.5" width="15" height="17" rx="2.4"/><circle cx="12" cy="10" r="2.6"/><path d="M7.5 17.5c.6-2.4 2.2-3.6 4.5-3.6s3.9 1.2 4.5 3.6"/></svg>',
  // 共同回忆：星芒心愿
  sparkleHeart: '<svg viewBox="0 0 24 24"><path class="fill" d="M11 19.5s-6.5-4-6.5-8.7A3.8 3.8 0 0 1 11 8.5a3.8 3.8 0 0 1 6.5 2.3c0 4.7-6.5 8.7-6.5 8.7z"/><path d="M18.5 3.5v4M16.5 5.5h4"/></svg>',
  // 生活发现：探索罗盘
  compass: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><polygon class="fill" points="14.8,9.2 13,13 9.2,14.8 11,11"/></svg>',
  // 图鉴：展开的百科书册
  book: '<svg viewBox="0 0 24 24"><path d="M12 6.2C10.2 5 7.5 4.6 4.5 5v13c3-.4 5.7 0 7.5 1.2 1.8-1.2 4.5-1.6 7.5-1.2V5c-3-.4-5.7 0-7.5 1.2z"/><path d="M12 6.2v13"/></svg>',
  // 帮助：圆圈问号指南
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.3 1-1.3 2"/><circle class="fill" cx="12" cy="16.8" r="1"/></svg>',
  // 会员商城：星使皇冠
  crown: '<svg viewBox="0 0 24 24"><path class="fill" d="m4.5 17.5-1-9 5 3.8L12 6l3.5 6.3 5-3.8-1 9z"/><path d="M4.5 20h15"/></svg>',
  // 局内对话：圆润消息气泡
  chat: '<svg viewBox="0 0 24 24"><path d="M4 11.8c0-4.2 3.6-7.6 8-7.6s8 3.4 8 7.6-3.6 7.6-8 7.6c-1.3 0-2.6-.3-3.7-.8L4 20l1.2-3.5A7.3 7.3 0 0 1 4 11.8z"/><circle class="fill" cx="8.8" cy="11.8" r="1.1"/><circle class="fill" cx="12" cy="11.8" r="1.1"/><circle class="fill" cx="15.2" cy="11.8" r="1.1"/></svg>',
  // 优化建议：灵感灯泡与光点
  bulb: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3.2a5.8 5.8 0 0 0-3.7 10.3c.6.5 1.1 1.3 1.2 2h5c.1-.7.6-1.5 1.2-2A5.8 5.8 0 0 0 12 3.2z"/><path d="M12 7.2v3.6"/></svg>',
  // v4.1 店铺与工坊通用线性图标（统一 24×24、圆头描边 currentColor）
  pause: '<svg viewBox="0 0 24 24"><rect class="fill" x="6.5" y="5" width="3.6" height="14" rx="1.4"/><rect class="fill" x="13.9" y="5" width="3.6" height="14" rx="1.4"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M12.2 3.4c1.6 3.2 5.3 5.2 5.3 9.7a5.5 5.5 0 0 1-11 0c0-2.7 1.3-4.7 2.8-6.2.2 1.7 1 2.6 2 2.8-.4-2.1.3-4.4.9-6.3z"/></svg>',
  flameHi: '<svg viewBox="0 0 24 24"><path class="fill" d="M12.4 3c1.8 3.3 5.6 5.4 5.6 10.1a6 6 0 0 1-12 0c0-3 1.5-5.2 3.1-6.8.2 1.8 1.1 2.7 2.2 2.9-.5-2.2.4-4.3 1.1-6.2z"/><path d="M19.5 5v3M18 6.5h3"/></svg>',
  mist: '<svg viewBox="0 0 24 24"><path d="M4 9.5h11a2.2 2.2 0 1 0-2.2-2.2M3.5 13.5h15a2.2 2.2 0 1 1-2.2 2.2M5.5 17.5h8.5"/></svg>',
  knife: '<svg viewBox="0 0 24 24"><path d="m14.5 4.5 5 5-8.2 8.2H6.3v-5z"/><path d="m4.5 19.5 3.8-3.8M12.2 6.8l5 5"/></svg>',
  brush: '<svg viewBox="0 0 24 24"><path d="m14.8 4.6 4.6 4.6-6.9 6.9-4.6-4.6z"/><path d="M7.9 11.5c-2.2.6-3.4 2.2-3.4 4.5 0 1.4-.4 2.3-1.2 3 2.5.4 4.8-.3 6.2-1.8 1-1.1 1.4-2.1 1.4-3.1"/></svg>',
  piping: '<svg viewBox="0 0 24 24"><path d="M15.5 4.2 19.8 8.5 9.6 16.8l-4.1 1.7 1.7-4.1z"/><path d="m13.2 6.8 4 4M4.5 20h6"/></svg>',
  filling: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/><circle class="fill" cx="12" cy="12" r="2.8"/></svg>',
  tasting: '<svg viewBox="0 0 24 24"><path d="M4.5 14.5h15l-1.6 4.2a2 2 0 0 1-1.9 1.3H8a2 2 0 0 1-1.9-1.3z"/><path d="M8.2 14.5a3.8 3.8 0 0 1 7.6 0M17.5 5.2v3.6M15.7 7h3.6"/></svg>',
  shelf: '<svg viewBox="0 0 24 24"><path d="M4 9.5h16M4 16.5h16M6 5v15M18 5v15"/><rect x="8" y="6" width="3.2" height="3.5" rx="1"/><rect x="12.8" y="13" width="3.2" height="3.5" rx="1"/></svg>',
  warmer: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="2.2"/><path d="M4 14h16M9 10.5c0-1 .8-1.4.8-2.4M15 10.5c0-1 .8-1.4.8-2.4"/></svg>',
  ticket: '<svg viewBox="0 0 24 24"><path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2.3a2.2 2.2 0 0 0 0 4.4v2.3a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2.3a2.2 2.2 0 0 0 0-4.4z"/><path d="M9.5 9.5h5M9.5 13.5h3.5"/></svg>',
  scooter: '<svg viewBox="0 0 24 24"><circle cx="6.8" cy="17.2" r="2.5"/><circle cx="17.4" cy="17.2" r="2.5"/><path d="M9.3 17.2h5.2l1.6-6.2h-3.2M14.2 7.5h3l1.8 6.5M5.5 13h4.8l1.2 4.2"/><rect x="4.2" y="8.8" width="4.4" height="3.4" rx="0.9"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M5 16.5a7 7 0 0 1 14 0z"/><path d="M3.5 16.5h17M12 6.8v2.7M10.2 6.8h3.6M10 19.2a2 2 0 0 0 4 0"/></svg>',
  reroll: '<svg viewBox="0 0 24 24"><path d="M19 8A7.5 7.5 0 0 0 6.3 6.7L4.5 8.5M4.5 4.8v3.7h3.7"/><path d="M5 16a7.5 7.5 0 0 0 12.7 1.3l1.8-1.8M19.5 19.2v-3.7h-3.7"/></svg>',
  pointDown: '<svg viewBox="0 0 24 24"><path d="M12 4.5v13M6.8 12.8 12 18l5.2-5.2"/></svg>',
  plan: '<svg viewBox="0 0 24 24"><rect x="5" y="4.5" width="14" height="15.5" rx="2.2"/><path d="M9 4.5v2h6v-2M8.5 10.5h7M8.5 14h7M8.5 17.2h4.2"/></svg>',
  cookie: '<svg viewBox="0 0 24 24"><path d="M12 3.8a8.2 8.2 0 1 0 8.2 8.6 3.5 3.5 0 0 1-3.8-3.6 3.4 3.4 0 0 1-4.4-5z"/><circle class="fill" cx="9" cy="10.5" r="1"/><circle class="fill" cx="13.5" cy="14" r="1.1"/><circle class="fill" cx="9.6" cy="15.4" r="0.9"/></svg>',
  carWindow: '<svg viewBox="0 0 24 24"><rect x="3.8" y="4.8" width="16.4" height="14.4" rx="2.4"/><path d="M3.8 13.5h16.4M12 4.8v8.7M8.5 16.5h7"/></svg>',
  latte: '<svg viewBox="0 0 24 24"><circle cx="11" cy="12" r="7"/><path d="M18 9.8h1.6a2.2 2.2 0 0 1 0 4.4H18"/><path d="M11 15.2s-3-1.9-3-4a1.8 1.8 0 0 1 3-1.2 1.8 1.8 0 0 1 3 1.2c0 2.1-3 4-3 4z"/></svg>',
  sauce: '<svg viewBox="0 0 24 24"><rect x="7.5" y="9" width="9" height="11" rx="2"/><path d="M9.8 9V6.5h4.4V9M12 6.5V3.8M9.5 13.8h5"/></svg>',
  bubbles: '<svg viewBox="0 0 24 24"><circle cx="8.5" cy="14.5" r="4.2"/><circle cx="15.8" cy="8.5" r="3"/><circle cx="16.2" cy="16.8" r="2"/></svg>',
  recycle: '<svg viewBox="0 0 24 24"><path d="m7.2 9.5 3.2-5 3.4 5.2M16.8 9.5l3 5.2-3.4 4.8H13M10.5 19.5H6.8l-2.6-4.6 2.6-4.4"/></svg>',
  candy: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="m7.5 10-3.3-2.2v8.4L7.5 14M16.5 10l3.3-2.2v8.4L16.5 14"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path class="fill" d="M13.2 3.5 6.2 13h5.1l-1 7.5 7.5-9.8h-5.2z"/></svg>',
  bot: '<svg viewBox="0 0 24 24"><rect x="4.8" y="7.5" width="14.4" height="11.5" rx="3"/><path d="M12 4v3.5M9.5 4h5M2.8 12.5h2M19.2 12.5h2"/><circle class="fill" cx="9.4" cy="12.8" r="1.2"/><circle class="fill" cx="14.6" cy="12.8" r="1.2"/><path d="M9.5 16.2h5"/></svg>',
  strike: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.6v5M12 16.2h.01"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a3.8 3.8 0 0 1 0-5.4l2.2-2.2a3.8 3.8 0 0 1 5.4 5.4l-1.2 1.2"/><path d="M14 10a3.8 3.8 0 0 1 0 5.4l-2.2 2.2a3.8 3.8 0 0 1-5.4-5.4l1.2-1.2"/></svg>',
  sparkles: '<svg viewBox="0 0 24 24"><path class="fill" d="m12 3.5 1.8 4.7 4.7 1.8-4.7 1.8-1.8 4.7-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M18.5 15.5v4M16.5 17.5h4M5.5 4.5v3M4 6h3"/></svg>',
  broom: '<svg viewBox="0 0 24 24"><path d="m14.5 4.5 5 5M17 7l-6.2 6.2"/><path d="m8.2 11.2 4.6 4.6-3.8 4.2-5-5z"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2"/><path d="M9.5 9.5h5M9.5 12.5h5M12 9.5v6.5"/></svg>',
  music: '<svg viewBox="0 0 24 24"><path d="M9 17.5V6.5l10-2v11"/><circle class="fill" cx="6.8" cy="17.5" r="2.3"/><circle class="fill" cx="16.8" cy="15.5" r="2.3"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.4-2h4.8l1.4 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.4"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3.5 3.5 20.5 20.5"/><path d="M9.9 6.1A9.8 9.8 0 0 1 12 5.7c3.9 0 7.1 2.1 9.5 6.3a14.4 14.4 0 0 1-3.3 4.1M6.3 6.9A13.8 13.8 0 0 0 2.5 12c2.4 4.2 5.6 6.3 9.5 6.3 1.5 0 2.9-.3 4.2-.9"/></svg>',
  mirror: '<svg viewBox="0 0 24 24"><path d="M12 3.5v17"/><path d="M4.5 7.5 9 12l-4.5 4.5z"/><path d="M19.5 7.5 15 12l4.5 4.5z"/></svg>',
  scissors: '<svg viewBox="0 0 24 24"><circle cx="6.5" cy="7" r="2.6"/><circle cx="6.5" cy="17" r="2.6"/><path d="M8.7 8.6 19.5 18M19.5 6 8.7 15.4"/></svg>',
  ribbon: '<svg viewBox="0 0 24 24"><path d="M12 11.5c-2.6 0-6-1.4-6-4.2A2.6 2.6 0 0 1 10.6 5.6L12 7.5l1.4-1.9A2.6 2.6 0 0 1 18 7.3c0 2.8-3.4 4.2-6 4.2z"/><path d="m10.5 11.5-3.2 8 4.7-2.6 4.7 2.6-3.2-8"/></svg>',
  fish: '<svg viewBox="0 0 24 24"><path d="M3.5 12c3.2-4.2 7.4-5.5 12-3.5L20.5 6v12l-5-2.5c-4.6 2-8.8.7-12-3.5z"/><circle class="fill" cx="8.5" cy="11.2" r="1"/></svg>',
  anchor: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="2"/><path d="M12 7.5v13M8.5 10.5h7M5 14.5a7 7 0 0 0 14 0"/></svg>',
  mapPin: '<svg viewBox="0 0 24 24"><path d="M12 20.5s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z"/><circle cx="12" cy="10.5" r="2.2"/></svg>',
  // 剧情与实景引导对话框：原神风对称 45° 菱扣金线、三点气泡、圆角选中三角与推进指示符（无 defs id，杜绝隐藏节点引用失效）
  genshinDivider: '<svg viewBox="0 0 640 16" preserveAspectRatio="xMidYMid meet"><rect x="23.5" y="6.9" width="593" height="2.2" fill="#C9962C" fill-opacity="0.88" stroke="none"/><g stroke="none"><g transform="translate(8 8) rotate(45)"><rect x="-2.6" y="-2.6" width="5.2" height="5.2" fill="#C3922B" fill-opacity="0.92"/></g><g transform="translate(18.5 8) rotate(45)"><polygon points="-4.6,-4.6 4.6,-4.6 4.6,-1.15 1.55,-1.15 0,-2.7 -1.55,-1.15 -4.6,-1.15" fill="#C9962C"/><polygon points="-4.6,4.6 4.6,4.6 4.6,1.15 1.55,1.15 0,2.7 -1.55,1.15 -4.6,1.15" fill="#9A751A"/></g></g><g transform="translate(640 0) scale(-1 1)" stroke="none"><g transform="translate(8 8) rotate(45)"><rect x="-2.6" y="-2.6" width="5.2" height="5.2" fill="#C3922B" fill-opacity="0.92"/></g><g transform="translate(18.5 8) rotate(45)"><polygon points="-4.6,-4.6 4.6,-4.6 4.6,-1.15 1.55,-1.15 0,-2.7 -1.55,-1.15 -4.6,-1.15" fill="#C9962C"/><polygon points="-4.6,4.6 4.6,4.6 4.6,1.15 1.55,1.15 0,2.7 -1.55,1.15 -4.6,1.15" fill="#9A751A"/></g></g></svg>',
  genshinBubble: '<svg viewBox="0 0 22 20"><ellipse cx="10.6" cy="9.6" rx="8.6" ry="7.1" fill="#FFFFFF" stroke="none"/><path d="M14.6 14.8c.9 2.1 2.5 3.4 4.6 3.8-1.2-1.5-1.7-3-1.6-4.8z" fill="#FFFFFF" stroke="none"/><circle cx="6.8" cy="9.6" r="1.35" fill="#606872" stroke="none"/><circle cx="10.6" cy="9.6" r="1.35" fill="#606872" stroke="none"/><circle cx="14.4" cy="9.6" r="1.35" fill="#606872" stroke="none"/></svg>',
  genshinPointer: '<svg viewBox="0 0 12 14"><path d="M2.2 2c0-.85.95-1.35 1.65-.85l6.5 4.85c.58.43.58 1.32 0 1.75l-6.5 4.85c-.7.5-1.65 0-1.65-.85z" fill="#ECE5D8" stroke="none"/></svg>',
  genshinCaret: '<svg viewBox="0 0 18 12"><polygon points="3.2,2.2 9,8.4 14.8,2.2 13.1,2.2 9,6.5 4.9,2.2" fill="#FFC300" stroke="none"/><polygon points="6.6,1.2 9,3.8 11.4,1.2 9,2.1" fill="#ECE5D8" stroke="none"/></svg>',
};
export const svg = (name, cls) => {
  const s = h('span', { html: SVG[name] }).firstChild;
  if (cls) s.setAttribute('class', cls);
  return s;
};
