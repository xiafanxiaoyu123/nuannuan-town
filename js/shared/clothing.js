import { CLOTHING_EPISODES, STANDALONE_CLOTHING_EPISODES } from './clothing-lore.js';
// 共享内容定义：保持稳定 ID 与原有数值；运行时玩家进度由 core/state.js 管理。
import { PREMIUM_SETS } from '../premium-outfits.js';
import { CRAFT_SETS } from '../craft-outfits.js';
import { SPONSOR_SET } from '../sponsor-items.js';
import { SEASON_SETS, seasonClothes } from './season-outfits.js';
// 游戏数据表：服饰、作物、家具、店铺、任务

// 风格沿用《无限暖暖》的叫法
export const STYLES = {
  sweet: { name: '甜美', color: '#ff8fb1' },
  fresh: { name: '清新', color: '#6fcf9f' },
  elegant: { name: '典雅', color: '#a58bea' },
  cool: { name: '帅气', color: '#5fa8ee' },
};

export const CATS = [
  { id: 'hair', name: '发型' },
  { id: 'dress', name: '衣裙' },
  { id: 'shoes', name: '鞋袜' },
  { id: 'acc', name: '头饰' },
  { id: 'back', name: '背饰' },
];

// 套装：名称、风格与造型均对照《无限暖暖》套装图鉴做方块化还原；anchor 是每套最有辨识度的设计点
export const SETS = {
  reunion: { name: '满分出发', star: 3, note: '暖暖的初始套装', anchor: '缠着棕色缎带的粉色双辫 · 露肩荷叶边白衬衫与透纱长袖 · 棕色腰封 · 雪花刺绣粉裙与蝴蝶结花边 · 蕾丝短袜配粉色玛丽珍' },
  far: { name: '远方的遥想', star: 4, note: '预约奖励套装', anchor: '粉色高马尾 · 格纹红蝴蝶结 · 酒红罩裙配白色蕾丝裙 · 红色玛丽珍鞋' },
  bubble: { name: '轻盈泡泡', star: 4, note: '漂浮能力套装', anchor: '头顶蓝蝴蝶结 · 露肩泡泡袖 · 蓝裙下的双层白衬裙 · 及地长飘带' },
  sun: { name: '午后暖阳', star: 3, note: '捕虫能力套装', anchor: '浅金半扎发 · 黄色背带短裤 · 薄荷灯笼袖衬衫 · 蕾丝过膝袜 · 捕虫网' },
  dust: { name: '灰尘拜拜', star: 3, note: '动物清洁能力套装', anchor: '珊瑚色短发 · 蓝白荷叶头巾 · 奶油色娃娃裙 · 蓝色清洁手套' },
  wind: { name: '纯净之风', star: 4, note: '净化能力套装', anchor: '白花环 · 透纱长袖 · 白绿渐变叶片裙摆 · 金色绑带凉鞋' },
  water: { name: '悠然水畔', star: 3, note: '钓鱼能力套装', anchor: '渔夫帽 · 米色连体工装 · 蓝色袖套 · 蓝雨靴 · 背着钓竿' },
  floral: { name: '飞花的追忆', star: 4, note: '滑翔能力套装', anchor: '银灰盘发与黑缎带 · 白色无袖衬衫 · 深蓝到浅蓝的花影裙 · 一朵大花伞' },
  charge: { name: '满电行动', star: 3, note: '维修能力套装', anchor: '工装帽与橙色护目镜 · 橙黄连体工装 · 胸口闪电标 · 工具包' },
  strings: { name: '琴弦之诗', star: 4, note: '演奏能力套装', anchor: '迷你礼帽 · 墨绿马甲裙上的金色音符 · 黑白条纹袜 · 小提琴' },
  star: { name: '迷你星芒', star: 4, note: '变小能力套装', anchor: '淡紫双马尾 · 三尖星星帽 · 蓝白星星短裙与大蝴蝶结' },
  bloom: { name: '花漾梦萦', star: 5, note: '五星漂浮套装', anchor: '蓬松金发与花朵发饰 · 白紫渐变花瓣裙 · 半透明精灵蝶翼' },
  trip: { name: '远路新旅', star: 4, note: '2026.08 活动套装', anchor: '银灰短发 · 护目镜报童帽 · 棕色长外套配格纹马甲 · 红棕领带 · 旅行背包' },
  heart: { name: '花影心期', star: 5, note: '2026.08 限定共鸣', anchor: '橘色长卷发 · 头顶透纱大蝴蝶结 · 薄荷青纱裙上散落的粉紫小花' },
  dawn: { name: '绘色未明', star: 5, note: '2026.09 限定共鸣', anchor: '金色长直发 · 缀满玫瑰的蕾丝宽檐帽 · 浅绿格纹露肩长裙 · 珍珠项链' },
  ballet: { name: '白夜长旋舞', star: 5, note: '2026.07 限定共鸣（芭蕾套）', anchor: '银色短卷发与黑羽头饰 · 黑色束腰 · 黑白渐变芭蕾蓬裙 · 白色长纱手套 · 小羽翼' },
  basket: { name: '故乡的风', star: 4, note: '采集能力套装', anchor: '麦浪般的浅金长发与两条细辫 · 麦穗玫瑰花环 · 赭红马甲与白泡泡袖 · 橘红百褶裙外系麦穗绣纹白围裙' },
  lion: { name: '心光破晓时', star: 5, note: '2026.07 限定共鸣（狮套）', anchor: '粉色长卷发与金色桂冠 · 金色羽甲长裙 · 金色臂甲 · 金白多重羽翼' },
};

const PINK = '#ffb3cb', PINK_D = '#f78fb3';

// ——— 服饰 ———
export const CLOTHES = [
  // 发型
  { id: 'h_reunion', set: 'reunion', cat: 'hair', name: '满分出发·缎带双辫', style: 'sweet', price: 0, hair: 'braidtwin', color: '#f58ea4', shade: '#e6728e', tie: '#5a3d33' },
  { id: 'h_far', set: 'far', cat: 'hair', name: '远方的遥想·粉色高马尾', style: 'sweet', price: 600, hair: 'hipony', color: PINK, shade: PINK_D, tie: '#b3202e' },
  { id: 'h_charge', set: 'charge', cat: 'hair', name: '满电行动·利落短发', style: 'cool', price: 400, hair: 'short', color: '#a39892', shade: '#857a75' },
  { id: 'h_water', set: 'water', cat: 'hair', name: '悠然水畔·浅棕短发', style: 'cool', price: 420, hair: 'bob', color: '#dcc09a', shade: '#c6a57a' },
  { id: 'h_dust', set: 'dust', cat: 'hair', name: '灰尘拜拜·珊瑚短发', style: 'sweet', price: 450, hair: 'bob', color: '#f79f8a', shade: '#e98470' },
  { id: 'h_basket', set: 'basket', cat: 'hair', name: '故乡的风·风卷麦浪', style: 'fresh', price: 520, hair: 'softwave', color: '#eccf94', shade: '#d6b06c', tie: '#cf6f4c', frontPlaits: true, shine: true },
  { id: 'h_sun', set: 'sun', cat: 'hair', name: '午后暖阳·浅金半扎发', style: 'sweet', price: 480, hair: 'halfup', color: '#f3e7bd', shade: '#e0cf98', tie: '#f6cf4a' },
  { id: 'h_bubble', set: 'bubble', cat: 'hair', name: '轻盈泡泡·金色卷发', style: 'sweet', price: 520, hair: 'wavy', color: '#f6dfa6', shade: '#e8c77e' },
  { id: 'h_trip', set: 'trip', cat: 'hair', name: '远路新旅·银灰短发', style: 'sweet', price: 560, hair: 'bob', color: '#d2d6da', shade: '#b3b9bf' },
  { id: 'h_floral', set: 'floral', cat: 'hair', name: '飞花的追忆·银灰盘发', style: 'fresh', price: 760, hair: 'updo', color: '#d6dae5', shade: '#b8bdcc' },
  { id: 'h_star', set: 'star', cat: 'hair', name: '迷你星芒·淡紫双马尾', style: 'sweet', price: 820, hair: 'twin', color: '#bcb7f2', shade: '#9c96e2', tie: '#ffffff' },
  { id: 'h_wind', set: 'wind', cat: 'hair', name: '纯净之风·浅金长发', style: 'elegant', price: 900, hair: 'long', color: '#f2deb2', shade: '#e0c58b' },
  { id: 'h_strings', set: 'strings', cat: 'hair', name: '琴弦之诗·粉色卷发', style: 'sweet', price: 1100, hair: 'curl', color: '#f7aac1', shade: '#ea87a7' },
  { id: 'h_bloom', set: 'bloom', cat: 'hair', name: '花漾梦萦·蓬松金发', style: 'sweet', price: 1500, hair: 'curlbob', color: '#f7dd9e', shade: '#eac472' },
  { id: 'h_heart', set: 'heart', cat: 'hair', name: '花影心期·橘色长卷发', style: 'sweet', price: 1700, hair: 'curl', color: '#f3a074', shade: '#e3835a' },
  { id: 'h_dawn', set: 'dawn', cat: 'hair', name: '绘色未明·金色长直发', style: 'elegant', price: 1700, hair: 'long', color: '#f4d67e', shade: '#e3bb55' },
  { id: 'h_ballet', set: 'ballet', cat: 'hair', name: '白夜长旋舞·银色短卷发', style: 'cool', price: 1800, hair: 'curlbob', color: '#dfe3ea', shade: '#bfc5d0' },
  { id: 'h_lion', set: 'lion', cat: 'hair', name: '心光破晓时·粉色长卷发', style: 'elegant', price: 1800, hair: 'curl', color: '#f6a3bb', shade: '#ea7fa2' },

  // 衣裙
  { id: 'd_reunion', set: 'reunion', cat: 'dress', name: '满分出发·雪花粉裙', style: 'sweet', price: 0, top: '#f7f5fa', offShoulder: true, straps: '#5a3d33', ruffle: '#ffffff', ruffleTrim: '#5a3d33', frill: '#ffffff', frillTrim: '#5a3d33', sleeve: '#ffffff', sleeveLen: 0.9, wide: true, sheer: true, cuff: '#5a3d33', wrist: '#ffffff', choker: '#f7b6c2', tie: '#f7b6c2', belt: '#5a3d33', beltWide: true, skirt: '#f4a3ad', skirtLen: 0.36, flare: 1.3, stars: '#ffffff', starGlow: false, band: '#7a4a45', bandBows: '#f47a94', sidePleat: '#ffffff', petti: '#ffffff', under: '#ffffff' },
  { id: 'd_far', set: 'far', cat: 'dress', name: '远方的遥想·红白礼裙', style: 'sweet', price: 900, top: '#a81f33', inner: '#ffffff', sleeve: '#ffffff', sleeveLen: 0.3, puff: true, choker: '#e6c66f', bow: '#e6c66f', bowKnot: '#a81f33', bowTails: true, belt: '#e6c66f', skirt: '#a81f33', skirtLen: 0.3, flare: 1.2, tiers: ['#a81f33', '#8f1829'], apron: '#ffffff', hem: '#e6c66f', under: '#ffffff', tails: '#8f1829', gloves: '#ffffff', glovesLen: 0.1, wrist: '#ffffff' },
  { id: 'd_charge', set: 'charge', cat: 'dress', name: '满电行动·连体工装', style: 'cool', price: 520, top: '#f6c544', sleeve: '#f6c544', sleeveLen: 0.5, cuff: '#3d3f4a', sidePanel: '#3d3f4a', belt: '#3d3f4a', collar: '#f0a53a', emblem: '#3d3f4a', pants: '#f0a53a', pantsLen: 0.29, pantCuff: '#d98a26', gloves: '#3d3f4a', glovesLen: 0.1 },
  { id: 'd_dust', set: 'dust', cat: 'dress', name: '灰尘拜拜·娃娃裙', style: 'sweet', price: 560, top: '#fbf3d2', sleeve: '#ffffff', sleeveLen: 0.32, puff: true, skirt: '#fbf3d2', skirtLen: 0.36, flare: 1.15, high: true, hem: '#8fbcf0', petti: '#ffffff', under: '#ffffff', bow: '#6fa6ea', bowBig: true, bowTails: true, frill: '#ffffff', patch: '#8fbcf0', gloves: '#6fa6ea', glovesLen: 0.14, wrist: '#ffffff' },
  { id: 'd_water', set: 'water', cat: 'dress', name: '悠然水畔·钓鱼工装', style: 'cool', price: 600, top: '#f4eddd', sleeve: '#f4eddd', sleeveLen: 0.3, inner: '#a9d4f0', belt: '#b98b6b', buttons: '#b98b6b', sidePanel: '#e6dcc6', strap: '#b98b6b', pants: '#f4eddd', pantsLen: 0.3, pantCuff: '#e6dcc6', gloves: '#4f8fdc', glovesLen: 0.2 },
  { id: 'd_basket', set: 'basket', cat: 'dress', name: '故乡的风·丰谣颂歌', style: 'fresh', price: 760, top: '#fffaf2', collar: '#ffffff', sleeve: '#ffffff', sleeveLen: 0.26, puff: true, cuff: '#f6dcb4', vest: '#b96a4a', lacing: '#fff3dc', brooch: '#f3c060', belt: '#7f5646', beltWide: true, gemBelt: '#f3c060',
    skirt: '#e2905c', skirtShape: 'bell', skirtLen: 0.39, flare: 0.86, pleats: { cols: ['#f3bd92', '#cf7544'], count: 30, from: 0.03, to: 0.97 }, petals: [{ at: 0.02, cols: ['#fffaf0', '#fbf0de'], count: 24, w: 0.22, len: 0.27, curl: 0.02, out: 0.03, arc: 0.85 }], studs: [{ at: 0.42, count: 16, size: 0.075, shape: 'wheat', cols: ['#eab766'], out: 0.062, arc: 0.7 }], hem: '#f6dcb4' },
  { id: 'd_sun', set: 'sun', cat: 'dress', name: '午后暖阳·背带短裤', style: 'sweet', price: 620, top: '#e3f5e6', sleeve: '#e3f5e6', sleeveLen: 0.85, puff: true, cuff: '#ffffff', frill: '#ffffff', bib: '#f6cf4a', pocket: '#eebb2e', buttons: '#ffffff', strap: '#a06f48', pants: '#f6cf4a', pantsLen: 0.15, puffy: true, pantCuff: '#eebb2e' },
  { id: 'd_trip', set: 'trip', cat: 'dress', name: '远路新旅·旅人外套', style: 'sweet', price: 780, top: '#8f7d6c', inner: '#f3ece2', sleeve: '#6b4f3f', sleeveLen: 0.88, cuff: '#ffffff', collar: '#6b4f3f', tie: '#a8412e', belt: '#8a4a32', buttons: '#e6c66f', sidePanel: '#6b4f3f', skirt: '#6b4f3f', skirtLen: 0.42, flare: 0.85, apron: '#9a8876', hem: '#55392c', under: '#ffffff', strap: '#8a4a32' },
  { id: 'd_bubble', set: 'bubble', cat: 'dress', name: '轻盈泡泡·泡泡裙', style: 'sweet', price: 880, top: '#4f8fdc', inner: '#3f73c4', offShoulder: true, sleeve: '#bfe0fb', sleeveLen: 0.28, puff: true, wrist: '#ffffff', choker: '#3f73c4', bow: '#3f73c4', skirt: '#4f8fdc', skirtLen: 0.32, flare: 1.4, tiers: ['#3f73c4', '#5c9be3', '#9cc8f5'], petti: '#ffffff', under: '#eaf5ff', stars: '#ffffff' },
  { id: 'd_star', set: 'star', cat: 'dress', name: '迷你星芒·星星短裙', style: 'sweet', price: 980, top: '#ffffff', sleeve: '#cfe0ff', sleeveLen: 0.3, puff: true, skirt: '#ffffff', skirtLen: 0.3, flare: 1.25, tiers: ['#ffffff', '#cfe0ff', '#a9bdf7'], petti: '#ffffff', bow: '#a9bdf7', bowBig: true, bowKnot: '#ffd76a', bowTails: true, stars: '#ffd76a', wrist: '#cfe0ff' },
  { id: 'd_floral', set: 'floral', cat: 'dress', name: '飞花的追忆·花影裙', style: 'fresh', price: 1200, top: '#ffffff', sleeve: null, ruffle: '#ffffff', choker: '#ffffff', bow: '#27304f', bowTails: true, buttons: '#dfe6f2', belt: '#27345f', skirt: '#4f8fdc', skirtLen: 0.4, flare: 1.3, tiers: ['#2c4a8c', '#4f8fdc', '#9cc8f5', '#dcecfb'], hem: '#27345f', roses: ['#ffffff', '#eaf5ff'], gloves: '#27304f', glovesLen: 0.14 },
  { id: 'd_wind', set: 'wind', cat: 'dress', name: '纯净之风·风之裙', style: 'elegant', price: 1400, top: '#fbfaf3', sleeve: '#fbfaf3', sleeveLen: 0.92, wide: true, sheer: true, vneck: '#e9d9a8', belt: '#d9b46a', brooch: '#7fcf9a', skirt: '#fbfaf3', skirtLen: 0.44, flare: 1.1, tiers: ['#fbfaf3', '#f1f5e2', '#cfe6bd'], leafHem: '#8fc787', leafHem2: '#b9dda6' },
  { id: 'd_strings', set: 'strings', cat: 'dress', name: '琴弦之诗·乐章裙', style: 'sweet', price: 1600, top: '#ffffff', sleeve: '#ffffff', sleeveLen: 0.85, puff: true, cuff: '#2f4a3a', frill: '#ffffff', vest: '#2f4a3a', lacing: '#d9b46a', bow: '#1f2a24', bowTails: true, skirt: '#2f4a3a', skirtLen: 0.4, flare: 1.25, tiers: ['#2f4a3a', '#35543f'], hem: '#d9b46a', petti: '#ffffff', stars: '#e6c66f' },
  { id: 'd_bloom', set: 'bloom', cat: 'dress', name: '花漾梦萦·花瓣裙', style: 'sweet', price: 3200, top: '#f1e6ff', offShoulder: true, sleeve: null, choker: '#e3ccff', bow: '#f7b6dc', skirt: '#ffffff', skirtLen: 0.48, flare: 1.5, tiers: ['#ffffff', '#f1e6ff', '#dcc4fa', '#f3b9df'], leafHem: '#d3b6f7', leafHem2: '#f7c6e6', stars: '#fff3c4', wrist: '#e3ccff' },
  { id: 'd_heart', set: 'heart', cat: 'dress', name: '花影心期·花纱裙', style: 'sweet', price: 3600, top: '#c9f2e8', sleeve: '#8fdcd0', sleeveLen: 0.9, wide: true, sheer: true, frill: '#ffffff', choker: '#ffffff', bow: '#ffd3e6', skirt: '#c9f2e8', skirtLen: 0.5, flare: 1.42, tiers: ['#d9f7f0', '#b9ecdf', '#a3e3d6', '#d9f7f0'], petti: '#ffffff', leafHem: '#ffd3e6', leafHem2: '#ffffff', roses: ['#ff9fbd', '#c9a4f2', '#ffe27a', '#ffffff'] },
  { id: 'd_dawn', set: 'dawn', cat: 'dress', name: '绘色未明·格纹花裙', style: 'elegant', price: 3800, top: '#cfe6a8', inner: '#ffffff', offShoulder: true, sleeve: '#e6f3cf', sleeveLen: 0.3, puff: true, choker: '#ffffff', frill: '#ffffff', belt: '#b9d68a', skirt: '#cfe6a8', skirtLen: 0.5, flare: 1.48, tiers: ['#dcefba', '#c2df98', '#dcefba', '#c2df98', '#dcefba'], petti: '#ffffff', under: '#ffffff', roses: ['#b48be0', '#ffd76a', '#ff9fbd', '#b48be0'], gloves: '#ffffff', glovesLen: 0.12, wrist: '#ffffff' },
  { id: 'd_ballet', set: 'ballet', cat: 'dress', name: '白夜长旋舞·芭蕾蓬裙', style: 'cool', price: 4200, top: '#1f2026', offShoulder: true, sleeve: null, vest: '#1f2026', lacing: '#cfd6e0', choker: '#1f2026', brooch: '#cfd6e0', skirt: '#1f2026', skirtLen: 0.28, flare: 2.1, tiers: ['#1f2026', '#3d3f4a', '#8d909c', '#e9ecf2'], petti: '#ffffff', under: '#ffffff', stars: '#e9ecf2', gloves: '#f3f5f9', glovesLen: 0.3 },
  { id: 'd_lion', set: 'lion', cat: 'dress', name: '心光破晓时·金羽长裙', style: 'elegant', price: 4600, top: '#e9c463', metal: true, inner: '#fff6dc', sleeve: '#f3d98a', sleeveLen: 0.3, puff: true, choker: '#e9c463', brooch: '#fff6dc', belt: '#c9992e', skirt: '#e9c463', skirtLen: 0.52, flare: 1.2, tiers: ['#f0d27a', '#e3b94f', '#f0d27a', '#fff6dc'], leafHem: '#e3b94f', leafHem2: '#fff6dc', apron: '#fff6dc', gloves: '#e3b94f', glovesLen: 0.26 },

  // 鞋袜
  { id: 's_reunion', set: 'reunion', cat: 'shoes', name: '满分出发·粉色玛丽珍', style: 'sweet', price: 0, color: '#f4a3ad', strap: true, sole: '#e88a98', sock: '#ffffff', sockH: 0.2, sockBow: '#f47a94' },
  { id: 's_far', set: 'far', cat: 'shoes', name: '远方的遥想·红色玛丽珍', style: 'sweet', price: 350, color: '#b3202e', strap: true, sole: '#8f1829', sock: '#ffffff', sockH: 0.12, stockTrim: '#ffffff' },
  { id: 's_charge', set: 'charge', cat: 'shoes', name: '满电行动·橙色工装鞋', style: 'cool', price: 280, color: '#f08a3c', boot: 0.1, sole: '#3d3f4a', toe: '#ffffff', lace: '#ffffff' },
  { id: 's_bubble', set: 'bubble', cat: 'shoes', name: '轻盈泡泡·玛丽珍鞋', style: 'sweet', price: 300, color: '#27345f', sock: '#ffffff', sockH: 0.1, strap: true, sole: '#1b2444' },
  { id: 's_dust', set: 'dust', cat: 'shoes', name: '灰尘拜拜·奶白短靴', style: 'sweet', price: 300, color: '#fffaf0', boot: 0.14, trim: '#ffffff', sole: '#ffc2d6', sock: '#ffffff', sockH: 0.2 },
  { id: 's_water', set: 'water', cat: 'shoes', name: '悠然水畔·蓝色雨靴', style: 'cool', price: 320, color: '#3f73c4', boot: 0.2, trim: '#ffffff', sole: '#2c569c' },
  { id: 's_basket', set: 'basket', cat: 'shoes', name: '故乡的风·故土恋念', style: 'fresh', price: 420, color: '#8f6350', strap: true, shine: true, stock: '#fffaf2', toeBow: '#cf7a52', toeKnot: '#f3c060', sole: '#6f4a3b' },
  { id: 's_sun', set: 'sun', cat: 'shoes', name: '午后暖阳·系带短靴', style: 'sweet', price: 380, color: '#a06f48', boot: 0.13, lace: '#f3e6c6', sole: '#6e4a31', stock: '#fbfbf6', stockH: 0.27, stockTrim: '#ffffff' },
  { id: 's_trip', set: 'trip', cat: 'shoes', name: '远路新旅·旅行短靴', style: 'sweet', price: 420, color: '#6b4f3f', boot: 0.15, lace: '#e6c66f', sole: '#3f2c22', stock: '#ffffff', stockH: 0.24 },
  { id: 's_star', set: 'star', cat: 'shoes', name: '迷你星芒·白色短靴', style: 'sweet', price: 480, color: '#ffffff', boot: 0.15, trim: '#a9bdf7', sole: '#cfe0ff', stock: '#ffffff', stockH: 0.27, stockTrim: '#cfe0ff' },
  { id: 's_floral', set: 'floral', cat: 'shoes', name: '飞花的追忆·黑色玛丽珍', style: 'fresh', price: 520, color: '#23262f', strap: true, sole: '#15171d', stock: '#d5e8fb', stockH: 0.3 },
  { id: 's_wind', set: 'wind', cat: 'shoes', name: '纯净之风·绑带凉鞋', style: 'elegant', price: 620, color: '#d9b46a', flat: true, straps: '#d9b46a', sole: '#b98f47' },
  { id: 's_strings', set: 'strings', cat: 'shoes', name: '琴弦之诗·条纹袜高跟鞋', style: 'sweet', price: 700, color: '#2b2b33', strap: true, sole: '#d9b46a', stock: '#ffffff', stockH: 0.3, stripe: '#2b2b33' },
  { id: 's_bloom', set: 'bloom', cat: 'shoes', name: '花漾梦萦·淡紫舞鞋', style: 'sweet', price: 900, color: '#cdb6f5', shine: true, strap: true, sole: '#b497ea', straps: '#e3ccff' },
  { id: 's_heart', set: 'heart', cat: 'shoes', name: '花影心期·薄荷缎面鞋', style: 'sweet', price: 1000, color: '#a3e3d6', shine: true, strap: true, sole: '#7fcfc0', sock: '#ffffff', sockH: 0.1, toe: '#ffd3e6' },
  { id: 's_dawn', set: 'dawn', cat: 'shoes', name: '绘色未明·蕾丝高跟鞋', style: 'elegant', price: 1000, color: '#f3f7ea', strap: true, sole: '#b9d68a', stock: '#ffffff', stockH: 0.3, toe: '#b48be0' },
  { id: 's_ballet', set: 'ballet', cat: 'shoes', name: '白夜长旋舞·缎带舞鞋', style: 'cool', price: 1100, color: '#1f2026', flat: true, straps: '#1f2026', sole: '#101116', stock: '#f3f5f9', stockH: 0.3 },
  { id: 's_lion', set: 'lion', cat: 'shoes', name: '心光破晓时·金色战靴', style: 'elegant', price: 1100, color: '#e3b94f', shine: true, boot: 0.2, trim: '#fff6dc', sole: '#c9992e' },

  // 头饰
  { id: 'a_none', cat: 'acc', name: '不戴头饰', style: null, price: 0, acc: 'none' },
  { id: 'a_far', set: 'far', cat: 'acc', name: '远方的遥想·格纹蝴蝶结', style: 'sweet', price: 300, acc: 'bowband', color: '#b3202e', knot: '#e6c66f', stripe: '#e6c66f' },
  { id: 'a_floral', set: 'floral', cat: 'acc', name: '飞花的追忆·黑缎带', style: 'fresh', price: 180, acc: 'ribbon', color: '#27304f' },
  { id: 'a_bubble', set: 'bubble', cat: 'acc', name: '轻盈泡泡·蓝蝴蝶结', style: 'sweet', price: 200, acc: 'bowband', color: '#3f73c4', knot: '#2c569c' },
  { id: 'a_dust', set: 'dust', cat: 'acc', name: '灰尘拜拜·荷叶头巾', style: 'sweet', price: 300, acc: 'bonnet', color: '#ffffff', trim: '#8fbcf0' },
  { id: 'a_water', set: 'water', cat: 'acc', name: '悠然水畔·渔夫帽', style: 'cool', price: 340, acc: 'bucket', color: '#f4eddd', band: '#d9c9a6' },
  { id: 'a_charge', set: 'charge', cat: 'acc', name: '满电行动·护目镜工装帽', style: 'cool', price: 360, acc: 'capgoggle', color: '#7c8573', lens: '#ff9a3c' },
  { id: 'a_trip', set: 'trip', cat: 'acc', name: '远路新旅·护目镜报童帽', style: 'sweet', price: 420, acc: 'capgoggle', color: '#7a5a46', lens: '#e6c66f' },
  { id: 'a_wind', set: 'wind', cat: 'acc', name: '纯净之风·白花环', style: 'elegant', price: 480, acc: 'flower', cols: ['#ffffff', '#fff3c4', '#ffffff', '#eaf6dd', '#ffffff', '#fff3c4', '#ffffff', '#eaf6dd'], leaf: '#9fcf8f' },
  { id: 'a_star', set: 'star', cat: 'acc', name: '迷你星芒·星星帽', style: 'sweet', price: 520, acc: 'jester', color: '#ffffff', trim: '#cfe0ff', pom: '#ffd76a' },
  { id: 'a_strings', set: 'strings', cat: 'acc', name: '琴弦之诗·迷你礼帽', style: 'sweet', price: 640, acc: 'tophat', color: '#22302a', band: '#d9b46a' },
  { id: 'a_bloom', set: 'bloom', cat: 'acc', name: '花漾梦萦·花朵发饰', style: 'sweet', price: 700, acc: 'pin', color: '#f7c6e6', core: '#ffe9a8' },
  { id: 'a_heart', set: 'heart', cat: 'acc', name: '花影心期·透纱蝴蝶结', style: 'sweet', price: 900, acc: 'bowband', color: '#ffd3e6', knot: '#ffffff', sheer: true, big: true },
  { id: 'a_ballet', set: 'ballet', cat: 'acc', name: '白夜长旋舞·黑羽头饰', style: 'cool', price: 900, acc: 'plume', color: '#1f2026', gem: '#cfd6e0' },
  { id: 'a_dawn', set: 'dawn', cat: 'acc', name: '绘色未明·玫瑰蕾丝帽', style: 'elegant', price: 950, acc: 'lacehat', color: '#f7fbef', trim: '#cfe6a8', roses: ['#b48be0', '#ffd76a', '#b48be0', '#ff9fbd'] },
  { id: 'a_lion', set: 'lion', cat: 'acc', name: '心光破晓时·金色桂冠', style: 'elegant', price: 950, acc: 'laurel', color: '#e9c463', gem: '#fff6dc' },
  { id: 'a_basket', set: 'basket', cat: 'acc', name: '故乡的风·丰饶礼赞', style: 'fresh', price: 300, acc: 'harvestwreath', color: '#f0c873', color2: '#e0ac52', rose: '#cf5f48', rose2: '#e8906a', leaf: '#9cb878', ribbon: '#cf6f4c' },
  // 只送不卖：连续签到第七天的纪念头饰（only：没拿到之前不在店里出现）
  { id: 'a_harvest', cat: 'acc', name: '丰收之年·金穗麦冠', style: 'fresh', price: 900, only: 'harvest', acc: 'wheatwreath', color: '#f2c25a', band: '#c99a4a', flower: '#ffd24f' },
  { id: 'a_seven', cat: 'acc', name: '七日星·星星发夹', style: 'sweet', price: 777, only: 'signin', acc: 'sevenstar', color: '#ffd76a', core: '#fff6dc' },

  // 背饰
  { id: 'b_none', cat: 'back', name: '不戴背饰', style: null, price: 0, back: 'none' },
  { id: 'b_sun', set: 'sun', cat: 'back', name: '午后暖阳·捕虫网', style: 'sweet', price: 300, back: 'net', color: '#f6cf4a' },
  { id: 'b_water', set: 'water', cat: 'back', name: '悠然水畔·钓竿与鱼篓', style: 'cool', price: 300, back: 'rod', color: '#8a6a55' },
  { id: 'b_charge', set: 'charge', cat: 'back', name: '满电行动·工具包', style: 'cool', price: 320, back: 'toolbag', color: '#f0a53a' },
  { id: 'b_trip', set: 'trip', cat: 'back', name: '远路新旅·旅行背包', style: 'sweet', price: 360, back: 'toolbag', color: '#8a4a32', plain: true },
  { id: 'b_bubble', set: 'bubble', cat: 'back', name: '轻盈泡泡·长飘带', style: 'sweet', price: 420, back: 'ribbons', color: '#5c9be3', knot: '#3f73c4', tail: '#bfe0fb' },
  { id: 'b_floral', set: 'floral', cat: 'back', name: '飞花的追忆·大花伞', style: 'fresh', price: 600, back: 'bigflower', color: '#9cc8f5', inner: '#ffffff' },
  { id: 'b_strings', set: 'strings', cat: 'back', name: '琴弦之诗·小提琴', style: 'sweet', price: 800, back: 'violin', color: '#b9743f' },
  { id: 'b_bloom', set: 'bloom', cat: 'back', name: '花漾梦萦·精灵蝶翼', style: 'sweet', price: 2200, back: 'wings', color: '#e9c9ff', inner: '#ffd3ec' },
  { id: 'b_ballet', set: 'ballet', cat: 'back', name: '白夜长旋舞·白羽小翼', style: 'cool', price: 2400, back: 'feather', color: '#ffffff', tip: '#dfe3ea', n: 2 },
  { id: 'b_lion', set: 'lion', cat: 'back', name: '心光破晓时·金白羽翼', style: 'elegant', price: 2800, back: 'feather', color: '#fff6dc', tip: '#e9c463', n: 4 },
];
// 二十套高星主题套装：逐套对照《无限暖暖》官方立绘做方块化还原，定义在 premium-outfits.js（每套五件都是单独写的）。
// 部件编号沿用 h_/d_/s_/a_/b_ + 套装编号，已经买过的玩家不受影响；价格仍按套装顺序递增。
Object.assign(SETS, Object.fromEntries(PREMIUM_SETS.map((s) => [s.id, {
  name: s.name, star: s.star, note: `${s.star === 5 ? '五星' : '四星'}主题套装 · ${s.ability}`, anchor: s.anchor, ability: s.ability,
}])));
for (const [index, s] of PREMIUM_SETS.entries()) {
  const price = 2600 + index * 120;
  const piece = (prefix, cat, def, cost) => { const { name, ...rest } = def; return { id: `${prefix}_${s.id}`, set: s.id, cat, name: `${s.name}·${name}`, style: s.style, price: cost, ...rest }; };
  CLOTHES.push(
    piece('h', 'hair', s.hair, price),
    piece('d', 'dress', s.dress, price + 1200),
    piece('s', 'shoes', s.shoes, price - 350),
    piece('a', 'acc', s.acc, price - 220),
    piece('b', 'back', s.back, price + 400),
  );
}
// 十套「特殊制作」套装：只在星梦裁缝铺用特殊物品制作，不出售（only: 'craft' 未拥有时不在搭配小屋显示）。
Object.assign(SETS, Object.fromEntries(CRAFT_SETS.map((s) => [s.id, {
  name: s.name, star: s.star, note: `五星特殊制作套装 · ${s.ability}`, anchor: s.anchor, ability: s.ability, craft: true,
  hint: `在星梦裁缝铺的「特殊制作」里用各店掉落的特殊物品制作「${s.name}」。`,
}])));
for (const s of CRAFT_SETS) {
  const piece = (prefix, cat, def) => { const { name, story, ...rest } = def; return { id: `${prefix}_${s.id}`, set: s.id, cat, name: `${s.name}·${name}`, style: s.style, price: 0, only: 'craft', craftStory: story, ...rest }; };
  CLOTHES.push(piece('h', 'hair', s.hair), piece('d', 'dress', s.dress), piece('s', 'shoes', s.shoes), piece('a', 'acc', s.acc), piece('b', 'back', s.back));
}
// 赞助者专属套装「心愿金蔷薇」：不出售，账号带 sponsor 权益时在头像菜单领取（only: 'sponsor' 未拥有时不显示）
{
  const s = SPONSOR_SET;
  SETS[s.id] = { name: s.name, star: s.star, note: `赞助者专属套装 · ${s.ability}`, anchor: s.anchor, ability: s.ability, sponsor: true,
    hint: '感谢支持小镇的赞助者：在头像菜单里领取赞助专属礼包即可获得。' };
  const piece = (prefix, cat, def) => { const { name, story, ...rest } = def; return { id: `${prefix}_${s.id}`, set: s.id, cat, name: `${s.name}·${name}`, style: s.style, price: 0, only: 'sponsor', craftStory: story, hint: '赞助者专属：在头像菜单领取赞助礼包', ...rest }; };
  CLOTHES.push(piece('h', 'hair', s.hair), piece('d', 'dress', s.dress), piece('s', 'shoes', s.shoes), piece('a', 'acc', s.acc), piece('b', 'back', s.back));
}
// 后补的九套《无限暖暖》裙装：搭配小屋常驻出售，图鉴里算附加收藏，不抬高旧存档的集齐门槛。
for (const { id, name, star, theme, anchor, story } of SEASON_SETS) SETS[id] = { name, star, note: `小屋按件购买 · ${theme}`, anchor, story, extra: true };
CLOTHES.push(...seasonClothes());
export const CLOTH = Object.fromEntries(CLOTHES.map((c) => [c.id, c]));
export const DEFAULT_OUTFIT = { hair: 'h_reunion', dress: 'd_reunion', shoes: 's_reunion', acc: 'a_none', back: 'b_none' };

// ——— 套装与单品风物故事 ———
const SET_STORIES = {
  "reunion": "推开奇迹大陆与花愿镇大门的那一刻，暖暖身上穿的便是这身轻快明朗的衣裳。棕色缎带束起熟悉的粉色双辫，雪花刺绣与蝴蝶结花边在海风里轻轻晃动——不必等待盛大的庆典，只要迈出第一步，今天就是满分出发。",
  "far": "寄托着远行前最初憧憬的红白礼裙。酒红罩裙与层叠白色蕾丝交织出古典学院般的庄重与甜美，胸前那枚灿金蝴蝶结像是远方寄来的一封火漆信笺。",
  "bubble": "将晴空与肥皂泡的虹彩缝进裙摆的漂浮套装。穿上它轻盈跃起时，双层白衬裙与及地长飘带仿佛托起了整片海湾的微风，也是小桃存钱罐里心心念念的头号梦想。",
  "sun": "专为晴风菜园与林间草坡设计的田园捕虫装。薄荷绿灯笼袖衬衣透着草叶的清凉，明黄背带短裤兜住了午后三点的灿烂阳光，集齐三件更能让后院播种一气呵成。",
  "dust": "牧场梳毛与大扫除时的得力战袍。奶油黄高腰娃娃裙配着天蓝清洁手套与防尘荷叶头巾，无论棉花兔和云朵绵羊怎么在草地上打滚，只要这身衣裳出场，顷刻间就能恢复香喷喷的蓬松模样。",
  "wind": "宛如晨雾中林间女神降临的轻纱长裙。白绿渐变的叶片裙摆随着步伐层层舒展，头顶白花环散发着净化心灵的草木清芬，连花语小筑的鲜花棋盘与七彩花露都会因这股生机而格外丰盈。",
  "water": "石头认证的专业海湾垂钓工装。米色连体裤配防水蓝袖套与高筒雨靴，连最滑溜的彩纹鱼和最沉的灯笼鱼看见这身行头，都会被扩大的黄金船锚抓钩稳稳揽上甲板。",
  "floral": "撑开一朵巨大蓝白花伞乘风滑翔的清雅套装。深蓝至冰蓝层层晕染的花影裙摆宛如倒映着晴空的湖面，银灰盘发与墨蓝缎带更添几分沉静诗意。",
  "charge": "诺诺伊见了都要竖起大拇指的奇想机修工装！亮眼夺目的闪电黄连体裤配橙色护目镜与重型工具包，穿上它去和工匠商量店铺扩建升级，连材料费都能省下一大笔。",
  "strings": "将交响乐谱缝进墨绿丝绒里的音乐家礼服。金色音符在裙摆间跳跃，黑白琴键般的条纹长袜踩准每一个节拍——穿上它坐进星梦裁缝铺，连缝纫机的踏板都会化作流淌的琴音。",
  "star": "充满童话奇思的星芒小礼服。三尖小丑星帽顶着毛茸茸的金球，蓝白渐变短裙系着比腰还要宽的星星蝴蝶结——让人想起骑在大喵头顶钻进树洞寻宝的奇妙视角。",
  "bloom": "传说中花谷精灵在春日初醒时织就的五星华裳。白紫渐变的花瓣长裙在微风中层层绽放，身后半透明的精灵蝶翼折射出朝露般的光晕——当这身梦幻衣裙出现在小镇街头，连五家店铺的生意都会被这抹仙气带动得红火起来。",
  "trip": "为踏遍山海的漫游者准备的复古英伦行装。棕色修身风衣配格纹内搭与红棕领带，护目镜报童帽压住迎面吹来的疾风——穿上它走在小镇街道上，连赶路的步伐都会轻快上三分。",
  "heart": "将初夏薄荷风与盛放繁花揉合在一起的五星限定礼裙。薄荷青透纱长袖掩映着散落裙间的粉紫小花，头顶巨大的粉色透纱蝴蝶结如少女羞怯而笃定的心期——穿着它去与街坊搭话或交付委托，任谁都会对这份明媚敞开心扉。",
  "dawn": "阿絮在橱窗前痴痴盼望了许久的传世之作。嫩绿格纹露肩大蓬裙宛如破晓时分尚未干透晨露的庄园草坪，宽檐蕾丝帽上盛开着紫金交织的玫瑰——仿佛连后院的果木感受到这抹盎然春意，都会迫不及待地提早献上硕果。",
  "ballet": "在极夜与破晓交界处独自起舞的黑天鹅芭蕾礼服。深邃墨黑束腰向裙边晕染出破晓灰与天鹅白，黑羽头饰与身后白羽小翼形成惊心动魄的二元对比——那份极致的平衡与控制力，能让你在裁缝铺的节拍洪流中突破连击极限。",
  "basket": "把整片秋天的麦田穿在身上的丰收裙装。赭红马甲收住腰身，白围裙上绣着饱满的麦穗，花环里还别着几朵晚开的玫瑰。只要衣橱里集齐这套发型、衣裙与鞋，每次在后院收获时便能换上它，五秒内把满园瓜果尽数收入篮中。",
  "lion": "如破晓朝阳劈开阴霾的圣辉金羽战裙。灿金金属胸甲与柔白礼裙刚柔并济，头顶金色月桂冠冕，身后展开四翼金白圣羽——那份无坚不摧的守护之心，会在残酷的无尽模式挑战中为你多撑起一颗珍贵的爱心。",
  "forest_tide": "当幽谷深处的百年古木抖落晨露，林间流萤便顺着青绿藤蔓汇成了这道名为『森之涟』的涟漪。层层叠叠的波浪欧根纱如林海呼吸起伏，穿上它走过晴风菜园，连蝴蝶都会把你的肩头当成盛开的枝桠。",
  "born_flawless": "诞生于极北冰川第一道裂隙中的无瑕华服。银白亮片直筒长裙如万载寒冰般纯粹凛冽，脑后两弯冰晶月牙与身后悬浮的命运刻面，见证着神射手拉满冰弦时绝不动摇的孤高之心。",
  "old_dream": "从古老歌剧院尘封乐谱中苏醒的洛可可旧梦。浓郁的祖母绿宫廷大蓬裙配着金线菱格胸衣与肘部层叠如云的奶油白蕾丝，当金梳冠上的大羽毛轻轻颤动，那个灯火辉煌的黄金年代便再度拉开了帷幕。",
  "paper_crane": "诺诺伊与乔万尼每次看见都会眼眶微热的折纸奇想礼裙。纯白与晴空蓝交错的裙片像千纸鹤的羽翼一样折出棱角分明的几何美感，领口鹅黄大蝴蝶结恰似愿望起飞时的第一抹晨光——愿每一个被认真折好的心愿，都能迎风飞往想去的地方。",
  "classic_chord": "住进巨型星光八音盒里的发条人偶礼装。蜜桃粉短卷发配着蕾丝发帽，雾蓝与奶白相间的扇贝边钟形蓬裙随着背后的金色发条钥匙缓缓旋转——哪怕乐曲终了，那份精确到每一秒的甜美也永不褪色。",
  "fairy_trace": "从古老童话绘本扉页走出的仙子盛装。高耸的尖顶仙子帽垂下薄雾面纱，粉色露肩礼裙胸前闪耀着金色日芒胸针，雪花状蕾丝尖角罩裙与虹彩薄翼让每一次抬手都如同降下温柔的祝福。",
  "crimson_nocturne": "午夜假面舞会上最浓烈的一抹绯红。乌黑螺旋长卷发顶着张扬的绯红金结，敞开的红丝绒罩裙下露出米白与灿金交织的菱格衬裙——如同在沉闷夜色中突然奏响的狂想曲，登场即是全场的唯一焦点。",
  "night_glow": "小马尔克斯与花焰精灵故事的华美回响。当深邃的夜空黑纱礼裙被二十二道流金光丝点亮，头顶如烟火炸裂的灿金尖冠与肩后盛放的绚烂花焰便向黑夜宣告：哪怕黑夜再长，希望的火光也绝不熄灭。",
  "dawn_fireworks": "献给黎明前最后一发庆典礼花的欢快序曲。冰蓝双马尾配着俏皮歪戴的礼帽，胸前如折扇展开的香槟金抹胸与腰间硕大的橘棕菱格蝴蝶结充满戏剧张力，米白层叠条纹裙随时准备乘着破晓之风滑翔天际。",
  "nameless_echo": "在摇曳烛影与幽深古堡间徘徊的哥特挽歌。靛蓝玫瑰头纱半掩银白长发，黑蕾丝透纱长袖与深蓝垂坠缎面裙在暗夜中静默无声，唯有身后三只幽蓝幻蝶替遗忘名字的人守着旧日记忆。",
  "rain_flower": "将江南春雨的微凉与花开的欣喜一同缝进衣褶的雨季诗篇。缀着白花与珍珠链的蕾丝女巫帽挡住斜风细雨，嫩绿菱格胸衣与手帕尖角层叠的雨雾绿裙在撑开白花雨伞的那一刻，把整场梅雨都变成了盛放的花期。",
  "spirit_rebirth": "呼应轮回古神伊刻罗斯传说的圣洁神袍。冰晶枝角冠与肩头晶甲折射出彼岸微光，月白宽袖长袍正中垂下一道庄严的紫罗兰前襟，四只引魂紫蝶在周身翩跹——万物凋零又重逢的交响，尽在这一袭衣袂之间。",
  "fate_scroll": "从东方古绘卷中跃然而出的灵猫红裳。银白长发间耸立着灵巧猫耳，赤色彼岸花与金步摇珠帘随步生姿；绘卷红抹胸长裙肩头盛放红莲，腰间宝蓝结带与身后蓬松长尾相映——千年缘起缘灭，皆化作指尖净化的红尘微光。",
  "dust_sin": "属于伊赞之地荒原古国裁决者的流金礼裙。镶嵌绿松石的金鹰展翼冠与宽幅黄金项圈彰显著烈日般的威仪，手臂缠绕白纱，流金鱼尾长裙在风沙中勾勒出神像般的剪影——纵使历史蒙尘，金鹰之眼依然能看穿一切迷雾。",
  "love_flower": "写给玫瑰与独一无二之爱的盛大情书。脑后撑开的心形红百褶头饰与身后的巨型红玫瑰遥相呼应，白蕾丝高领泡泡袖收束进金边红丝绒心形胸衣——如果真正爱上一朵花，连漫长的等待都会在裙摆上开出层层叠叠的玫瑰。",
  "oracle_unopened": "属于观星塔年轻占星官的墨金长袍。在神谕尚未启封的静默长夜里，她戴上月桂羽翎缠头，披上黑底金纹的垂坠广袖长袍，任由身后那一环静默的群星替她记录苍穹的每一次脉动。",
  "burning_butterfly": "在烈焰中完成最后一次蜕变的火蝶战裙。深棕盘发鬓边盛开着花丝如火的彼岸花，橘金抹胸与前短后长的火焰尖角裙片随舞步翻飞，身后四只烈焰火蝶卷起绚烂风暴——灰烬不是终点，而是破茧重生的序章。",
  "harvest_blessing": "花愿镇丰收节上最应景的秋日礼赞。红棕长卷发两侧挽起俏皮小发髻，额前横亘着一枝丹枫叶藤；琥珀橘高腰长裙在秋阳下流转着蜜糖与麦浪的光泽——穿上它走过十月的广场，连飘落的红叶都会为你伴舞。",
  "ribbon_waltz": "小桃画稿里出现频率最高的甜美芭蕾短裙！浅金双马尾卷顶着娇俏的粉色大蝴蝶结，胸前缎带结与层层张开的尖角薄纱裙摆就像一盒刚刚拆开丝带的草莓奶油蛋糕，每一个回旋都冒着粉红色的幸福泡泡。",
  "star_prayer": "为海岸观星石前的祈愿时刻而生的星空长裙。白色透纱灯笼袖如夜雾笼罩，高腰线的藏蓝长裙上洒落着二十六颗璀璨星子，外罩一层朦胧白纱——当你双手合十，身后的流星便会拖着银蓝尾迹划破夜空，回应你心底最虔诚的期盼。"
};
const CLOTH_DESCRIPTIONS = {
  "a_none": "不加修饰的清爽发间，让微风与阳光自然拂过额角。",
  "b_none": "卸下行囊与羽翼的轻装时刻，自在漫步在小镇的石板路上。",
  "h_reunion": "用深棕缎带细心编拢的暖粉双辫。哪怕在海边跑上一整天也不会散乱，发梢扬起的弧度总是带着让人安心的元气。",
  "d_reunion": "露肩荷叶边白衬衫配着雪花刺绣的柔粉半裙，棕色宽腰封束出利落腰线。小桃第一次在街角看见这条裙子时，足足在剪报本上画了三页蝴蝶结花边的特写。",
  "s_reunion": "蕾丝短袜口别着小巧的粉红蝴蝶结，圆头玛丽珍皮鞋踩在小镇石板路上会发出清脆的哒哒声，陪你走遍了海湾的每一寸土地。",
  "h_far": "用暗红发带高高束起的粉色马尾，走起路来在脑后一跳一跳，像一团永不熄灭的欢快小火苗。",
  "d_far": "酒红双层罩裙下露出洁白如雪的蕾丝衬裙，金边领结与泡泡袖既有隆重的仪式感，又在转身时漾开少女的俏皮。",
  "s_far": "擦得锃亮的酒红漆皮玛丽珍鞋配着花边白短袜，小满说穿上它站在甜心咖啡屋柜台前，连端盘子的姿势都会变得像画报模特一样标准。",
  "a_far": "织入灿金细纹的酒红大蝴蝶结发箍，端端正正别在头顶，把迎面吹来的海风也训得服服帖帖。",
  "h_bubble": "如融化阳光般蓬松柔和的金色微卷发，发丝间仿佛蓄满了空气，风一吹便轻轻浮起。",
  "d_bubble": "晴空蓝渐变的露肩蓬蓬裙，袖口鼓起两团半透明的冰蓝泡泡袖，裙摆上缀着细碎白星，看一眼就让人心情舒畅。",
  "s_bubble": "深海藏青色的稳重小皮鞋，像是为随时准备飘向天空的泡泡系上了一枚温柔的地面船锚。",
  "a_bubble": "晴空蓝宽边蝴蝶结发带，色泽清透得像把刚吹出来的肥皂泡定格在了发间。",
  "b_bubble": "垂落至脚踝的冰蓝渐变长缎带，随步伐在身后划出优美的波浪弧线，仿佛下一秒就能乘风而起。",
  "h_sun": "用鹅黄发绳松松挽起的浅金半扎发，既不会在弯腰播种时遮住视线，又保留了邻家少女的温婉。",
  "d_sun": "薄荷绿长灯笼袖衬衫配向日葵黄的蓬松灯笼背带裤，胸前大口袋里常年装着青禾送的备用菜种。",
  "s_sun": "焦糖棕系带小短靴配着及膝蕾丝白长袜，防滑耐脏，踩进松软的泥土里也丝毫不娇气。",
  "b_sun": "背在身后的明黄纱网，虽然在小镇里不常用来抓蝴蝶，却常被大喵借去捞树梢够不着的红苹果。",
  "h_dust": "俏皮内扣的珊瑚粉短发，发尾利落地停在下颌线旁，怎么低头忙碌都清爽利索。",
  "d_dust": "奶油色高腰娃娃裙胸前系着硕大的晴空蓝蝴蝶结，自带一双柔软的蓝色清洁手套，替小动物顺毛时手感极佳。",
  "s_dust": "踩着粉红鞋底的奶白色小短靴，走起路来悄无声息，绝不会吓跑正在打盹的害羞小动物。",
  "a_dust": "镶着天蓝花边的纯白荷叶边包头巾，哪怕在干草堆旁忙活一下午，头发里也不会沾上半根草屑。",
  "h_wind": "垂落腰际的浅金直发，顺滑得如同穿过树梢的晨曦。",
  "d_wind": "月白透纱宽袖长裙，腰间别着一枚嫩绿叶芽胸针，三层裙摆从象牙白渐变为新叶绿，走路时仿佛有微风在裙底托举。",
  "s_wind": "浅金细带缠绕脚踝的平底凉鞋，轻巧得像是赤足踩在沾满露珠的草地上。",
  "a_wind": "用刚摘下的白雏菊、鹅黄小花与嫩绿藤叶编成的花环，青禾说只有真心爱护草木的人戴上它才不会枯萎。",
  "h_water": "带着自然微弧的亚麻浅棕波波头，海风再大也不会吹糊紧盯水下鱼影与金爪摆角的眼睛。",
  "d_water": "耐磨的米白帆布连体工装裤，内搭海魂蓝衬衣并配有深蓝防溅袖套，口袋多得能装下寻宝磁铁、松钩夹与一整盒航海小工具。",
  "s_water": "白边收口的海蓝色橡胶雨靴，站在潮水漫过的浅滩礁石上依然稳如泰山。",
  "a_water": "遮阳挡雨的米白宽檐渔夫帽，既能在搭配小屋买到，也能用云朵绵羊与蜜糖羊驼的绒毛在牧场亲手兑换。",
  "b_water": "胡桃木手作鱼竿与竹编小鱼篓背在身后，走到哪儿都自带一股老练钓客的潇洒气场。",
  "h_floral": "一丝不苟地挽在脑后的银灰发髻，带着古典淑女般的温婉与从容。",
  "d_floral": "无袖白衬衫配四层深浅渐变的蓝玫瑰蓬裙，腰间深蓝长尾蝴蝶结在风中舒展，如飞花掠过水面。",
  "s_floral": "乌木黑玛丽珍鞋搭配冰蓝色中筒袜，端庄稳重中透着一抹清冷的书卷气。",
  "a_floral": "夜色般深邃的藏青黑丝绒发带，将银灰发丝衬托得愈发莹润如玉。",
  "b_floral": "模拟盛放蓝风铃花冠制成的巨型花瓣伞，背在身后时像一朵含苞待放的云，撑开时便能接住整片天空的风。",
  "h_charge": "帅气逼人的灰棕碎短发，专为钻进机械底盘或攀爬屋顶检修而剪裁。",
  "d_charge": "活力四射的明黄与橘橙撞色工装裤，胸前印着满格闪电徽记，戴着防滑黑手套，干起活来雷厉风行。",
  "s_charge": "白头防砸、厚底绝缘的活力橙工装靴，踩在脚手架上稳稳当当。",
  "a_charge": "军绿鸭舌帽上架着一副琥珀橙防风护目镜，防止焊接火花与海风迷眼。",
  "b_charge": "塞满了棘轮扳手、绝缘胶带与备用铜齿轮的橘黄斜挎包，诺诺伊说里头的家伙事儿足够修好半架大纸鹤。",
  "h_strings": "富有弹性的蜜粉螺旋卷发，随着拉琴偏头的动作轻轻晃动，宛如跳动的八分音符。",
  "d_strings": "森林墨绿紧身马甲配白纱灯笼袖，裙摆边缘用金线绣满璀璨星芒与五线谱，优雅中透着俏皮。",
  "s_strings": "金底黑漆皮高跟鞋配黑白相间的长筒袜，就像把钢琴的黑白键穿在了脚上。",
  "a_strings": "斜戴在发侧的墨绿金边迷你小礼帽，是巡回乐团首席独奏家的标志性打扮。",
  "b_strings": "选用上等枫木手工打磨的古典小提琴，七弦曾借去与他的鲁特琴合奏过一曲海湾夜歌。",
  "h_star": "用纯白发圈束起的梦幻丁香紫双马尾，发量蓬松得像两团紫藤花云。",
  "d_star": "云白与星蓝三层叠浪的蓬蓬短裙，腰后硕大的紫蓝蝴蝶结上镶嵌着灿金五角星，灵动得像暗夜里眨眼的小星辰。",
  "s_star": "镶着冰蓝滚边的纯白小短靴配同色过膝袜，迈步轻巧得像踩在棉花糖上。",
  "a_star": "缀着金色绒球的三尖星星帽，每次转头时帽尖的小金球都会欢快地跟着点一下。",
  "h_bloom": "流淌着香槟金光泽的蓬松卷短发，每一缕发梢都像是被春风亲吻过一样柔顺。",
  "d_bloom": "以整片盛放花冠为灵感裁剪的露肩礼裙，从纯白、淡紫到樱粉四层花瓣裙裾自然垂落，行走间暗香浮动。",
  "s_bloom": "泛着珍珠光泽的丁香紫细带舞鞋，轻盈得仿佛随时能踏着花瓣飞舞。",
  "a_bloom": "别在鬓角的粉紫重瓣花饰，金黄花蕊在阳光下熠熠生辉。",
  "b_bloom": "薄如蝉翼、透着粉紫霞光的双层精灵翅膀，无需扇动便能让人感受到挣脱引力的轻盈。",
  "h_trip": "清爽干练的雾银灰短波波头，最适合背起行囊说走就走的清晨。",
  "d_trip": "胡桃棕长风衣内搭米白衬衣与复古围裙摆，金扣与红领带衬出少年旅人般的飒爽英气。",
  "s_trip": "厚牛皮缝制、系着金黄鞋带的深棕远足靴，走上百里石板路也依旧跟脚舒适。",
  "a_trip": "栗棕呢料报童帽上架着黄铜框风镜，达达说这是协会外勤勘探员最羡慕的一顶帽子。",
  "b_trip": "方正敦实的棕皮双扣双肩包，里头整齐塞着水壶、指南针与写满小镇见闻的速写本。",
  "h_heart": "如暖杏夕阳般倾泻而下的橘粉长卷发，温柔得能融化一切初见的拘谨。",
  "d_heart": "薄荷青与冰绿四层薄纱叠就的曳地长裙，裙面上手工缀满粉、紫、黄、白四色立体小玫瑰，宛如一座移动的春日花房。",
  "s_heart": "鞋尖点缀着樱粉装饰的薄荷绿真丝缎面鞋，每一步都踏着清甜的芬芳。",
  "a_heart": "轻盈通透的超大号樱粉欧根纱蝴蝶结，迎光望去仿佛有花影在纱间流转。",
  "h_dawn": "毫无杂质的灿金长直发，如同一束穿透晨雾照亮画布的破晓阳光。",
  "d_dawn": "五层嫩绿与芽黄交错的露肩大摆裙，裙裾间点缀着紫罗兰与金玫瑰，既有古典油画的浓郁，又有田园清晨的鲜活。",
  "s_dawn": "象牙白蕾丝长袜配紫罗兰鞋尖的浅绿高跟鞋，连最不起眼的鞋跟弧度都透着名门淑女的讲究。",
  "a_dawn": "阿絮心目中的白月光宽檐帽。奶白蕾丝帽檐上簇拥着紫、金、粉三色玫瑰，戴上它站在花园里，你就是画中走出的人。",
  "h_ballet": "冷冽如霜华的银灰短卷发，在旋转时划出利落而高贵的弧光。",
  "d_ballet": "银绳交错束紧的墨黑马甲配超宽幅四层渐变芭蕾短蓬裙（Tutu），纯白长纱手套延伸出修长优美的手臂线条。",
  "s_ballet": "墨黑十字绑带缠绕在灰白长袜上的专业足尖舞鞋，承载着千万次旋转的骄傲。",
  "a_ballet": "镶嵌着冷银碎钻的墨黑天鹅羽饰，斜插鬓间，凛冽而高傲。",
  "b_ballet": "生于肩胛之后的纯白双羽小翼，翼尖染着一抹银灰，似要冲破长夜的束缚。",
  "h_basket": "被秋风吹开的浅金长卷发，像一道一道的麦浪，两条细辫从鬓边垂下来，系着橘红小绳。",
  "d_basket": "赭红马甲束着白色泡泡袖衬衣，橘红百褶裙外系着白围裙，围裙上的麦穗一针一针朝着同一个方向弯。",
  "s_basket": "栗棕色的绑带皮鞋配白袜，鞋面系着橘红小结，踩过刚收割的田垄也很稳当。",
  "a_basket": "用新麦穗绕成的花环，缀着深红与橘粉的玫瑰，耳边还有一对衔着心愿飞回来的小白鸟。",
  "h_lion": "如朝霞漫卷般的柔粉大波浪长发，在金色甲胄的映衬下显得既圣洁又温柔。",
  "d_lion": "锻造出羽毛浮雕的灿金胸甲配四层金白交错的垂地长裙，双臂佩有流金护腕，兼具女武神的凛然与神女的慈悲。",
  "s_lion": "镶着象牙白滚边的耀金短战靴，踏出每一步都回荡着破晓的钟声。",
  "a_lion": "由纯金橄榄枝叶盘绕而成的胜利桂冠，正中嵌着一枚温润的晨光白宝石。",
  "b_lion": "恢弘神圣的四翼金白羽翅，翼尖流淌着碎金般的光芒，是荣耀与守护的至高象征。",
  "h_forest_tide": "流淌着月泉清辉的银白大波浪卷发，发尾微泛着青苔与晨雾的润泽。",
  "d_forest_tide": "露肩青绿胸衣肩头停驻着嫩叶装饰，三层碧波欧根纱裙摆间散落着十二点微光流萤，每走一步都像踏在林间溪流之上。",
  "s_forest_tide": "柔韧青藤交错缠绕的平底凉鞋，踏过草地时只留下一缕淡淡的草木香。",
  "a_forest_tide": "翠叶编织的额冠一角停着一只半透明的冰蓝小蝶，仿佛刚从密林深处替你衔来一封晨信。",
  "b_forest_tide": "有着清晰叶脉纹理的薄荷绿蝉翼，在阳光下折射出嫩芽般的莹光。",
  "h_born_flawless": "及腰的极光冰蓝长直发，冷冽顺滑得不染一丝尘埃。",
  "d_born_flawless": "修身利落的银白金属光泽直筒长裙，冰蓝透纱绶带自肩头垂落脚踝，兼具猎手的果决与冰雪神女的庄严。",
  "s_born_flawless": "仿佛由整块透明寒冰雕琢而成的细跟鞋，踏地有声，清脆如冰棱相击。",
  "a_born_flawless": "悬浮于脑后的双弯冰晶新月冠冕，凝聚着凛冬夜空最清冷的月华。",
  "b_born_flawless": "环绕身后的几何冰晶棱镜碎片，每一道切面都映照出毫不动摇的箭道轨迹。",
  "h_old_dream": "讲究至极的古典深棕螺旋卷发，每一束卷度都透着旧日贵族沙龙的优雅。",
  "d_old_dream": "祖母绿丝绒与香槟金交织的宫廷大摆裙，袖口绽开双层奶油白扇形蕾丝，裙前点缀着蝴蝶结与鎏金碎光。",
  "s_old_dream": "金尖奶白真丝缎面鞋配纯白中筒袜，专为踏上歌剧院红毯而缝制。",
  "a_old_dream": "镶嵌青绿玫瑰与修长鹅黄羽翎的洛可可金梳冠，华美得如同咏叹调的最高音。",
  "b_old_dream": "金扣束起的深祖母绿拖尾长缎带，在转身时留下一抹悠长的古典余韵。",
  "h_paper_crane": "如高空晴云般清爽的浅蓝高马尾，白色发绳在风中猎猎扬起。",
  "d_paper_crane": "透纱泡泡袖白裙胸前系着明朗的鹅黄大蝴蝶结，双层尖角裙片完全复刻了纸鹤展翅时的折痕美学。",
  "s_paper_crane": "镶着鹅黄袜边的纯白系带鞋，冰蓝鞋底轻巧得仿佛随时准备离地起航。",
  "a_paper_crane": "折成纸鹤轮廓的纯白小礼帽，帽檐一抹浅蓝与鹅黄结扣相映成趣。",
  "b_paper_crane": "由坚韧翱翔纸折叠而成的双片式几何白翼，乔万尼说它能接住海湾最高处的风。",
  "h_classic_chord": "洋娃娃般精致蓬松的蜜桃粉内卷短发，透着温润的瓷器光泽。",
  "d_classic_chord": "金色束腰马甲下撑开雾紫蓝与奶白四层交替的钟形蓬裙，裙摆垂挂着细巧的金饰吊坠。",
  "s_classic_chord": "穿引着雾蓝丝带的奶白金边蕾丝短靴，旋转时在基座上敲出轻快的节拍。",
  "a_classic_chord": "镶着雾蓝荷叶边的古典奶白波奈特（Bonnet）发帽，将人偶的端庄拿捏得恰到好处。",
  "b_classic_chord": "系着雾蓝丝带的黄铜发条大钥匙，轻轻拧上三圈，就能唤醒整段尘封的圆舞曲。",
  "h_fairy_trace": "柔美华贵的樱粉大波浪长发，发丝在阳光下泛着珍珠般的柔光。",
  "d_fairy_trace": "粉紫三色渐变的宫廷球形蓬裙外罩着双层雪花尖角白蕾丝，透纱宽袖随风飘举，仙气盎然。",
  "s_fairy_trace": "闪烁着细碎珠光的樱粉搭扣舞鞋，连挑剔的棉花兔都喜欢把脑袋搁在鞋面上。",
  "a_fairy_trace": "中世纪童话风格的粉白尖顶高帽，顶饰金色月环并垂落半透明的绯粉轻纱。",
  "b_fairy_trace": "丁香紫与蜜桃粉交融的虹彩仙子翼，扇动时会洒下看不见的安心微尘。",
  "h_crimson_nocturne": "如子夜黑曜石般浓郁亮泽的黑色长卷发，与绯红礼裙形成极致视觉冲击。",
  "d_crimson_nocturne": "深红泡泡袖束腰马甲胸前系着金心白蝴蝶结，三层绯红罩裙向两侧敞开，亮出华丽的金白菱格内衬。",
  "s_crimson_nocturne": "暗红玛丽珍高跟鞋配米白金纹菱格长袜，每一步都踩在狂想曲的重音之上。",
  "a_crimson_nocturne": "织着米白条纹与金结的超大号绯红蝴蝶结发饰，热烈而矜贵。",
  "b_crimson_nocturne": "深红与米白双色交织的曳地长缎带，在舞池旋转时划出华丽的残影。",
  "h_night_glow": "如陈年红酒般醇厚暗涌的酒红长卷发，在火光映照下流转着迷人的暗芒。",
  "d_night_glow": "墨黑露肩晚礼服镶着灿金领口与宝石腰链，黑纱裙摆上绣满正在升空绽放的金色花焰光丝。",
  "s_night_glow": "金尖金底的墨黑真丝高跟鞋，仿佛足尖正踩着一簇永不冷却的星火。",
  "a_night_glow": "定格了烟火炸裂瞬间形态的纯金尖芒皇冠，璀璨夺目。",
  "b_night_glow": "永远盛放在肩后的暖金与橘橙双色花火光环，把庆典的最高潮留在了身边。",
  "h_dawn_fireworks": "用暖橘发带高高扎起的破晓冰蓝双马尾，冷暖撞色间满是蓬勃朝气。",
  "d_dawn_fireworks": "香槟金折扇抹胸配分体式金边白长袖，腰前斜系着超大号橘棕菱格蝴蝶结，四层米白金边蛋糕裙明快动人。",
  "s_dawn_fireworks": "可可棕金边系带短靴搭配奶白金纹中筒袜，利落又精神。",
  "a_dawn_fireworks": "缠着亮橘缎带的可可棕迷你礼帽，斜戴在发间尽显街头魔术师般的潇洒。",
  "b_dawn_fireworks": "亮橘与香槟金拼接的迎风长飘带，滑翔时如两道划破晨雾的礼花彩带。",
  "h_nameless_echo": "毫无血色却澄澈如雪的冷银白长卷发，透着幽邃的宿命感。",
  "d_nameless_echo": "靛蓝修身束腰配全透黑蕾丝长袖，层叠深蓝裙摆腰侧缀着冷蓝白玫瑰，裙底黑色尖角如跳动的烛影。",
  "s_nameless_echo": "靛蓝滚边、银绳交错的墨黑高筒系带靴，走过长廊时听不见半点回音。",
  "a_nameless_echo": "镶着黑蕾丝与冰蓝玫瑰的靛蓝半透头纱，将喧嚣尘世隔绝于纱幕之外。",
  "b_nameless_echo": "三只泛着幽蓝磷光的记忆幻蝶环绕身后，据说每一只都封存着一段未竟的往事。",
  "h_rain_flower": "白色丝带低束的温润栗棕双马尾，安静地垂在肩窝。",
  "d_rain_flower": "嫩绿百褶领露肩白衫配草绿菱格胸衣，手帕状尖角薄纱层层叠出雨雾绿裙摆，裙间盛开着沾露的白玫瑰。",
  "s_rain_flower": "浅芽白配嫩绿系带的防水小短靴，踩过积水石板路依然洁净如初。",
  "a_rain_flower": "银灰与纯白蕾丝交织的宽檐女巫尖帽，帽身缀满白花与翠绿宝石。",
  "b_rain_flower": "伞盖如一朵巨大白茶花盛开的晴雨伞，内衬嫩绿叶色，替你撑起一方晴空。",
  "h_spirit_rebirth": "如暮色紫藤般倾泻而下的淡紫长直发，泛着神圣的微光。",
  "d_spirit_rebirth": "月白与浅紫交融的垂坠大袖祭礼长袍，肩覆冰蓝晶甲，腰束星辉宝石带，庄重得令人屏息。",
  "s_spirit_rebirth": "冰蓝细带缠绕的淡紫平底圣履，踏出每一步都似有清泉涌动。",
  "a_spirit_rebirth": "如灵鹿枝角般向两侧舒展的半透明冰晶冠冕，耳畔簇拥着永不凋谢的冰玫瑰。",
  "b_spirit_rebirth": "四只流转着紫罗兰与月白辉光的灵蝶，在身后伴随呼吸轻轻起落。",
  "h_fate_scroll": "暖银白及腰长发，衬得一双灵猫绒耳愈发栩栩如生。",
  "d_fate_scroll": "朱红织金高腰长裳配渐变红透纱广袖，肩绽赤莲，胸前宝蓝系带构成惊艳的古画撞色。",
  "s_fate_scroll": "鞋尖翘起金绣云纹的朱红软底锦履，纵跃屋脊亦悄无声息。",
  "a_fate_scroll": "白绒猫耳鬓边斜插赤红彼岸花与珍珠步摇面帘，神秘中透着三分娇憨。",
  "b_fate_scroll": "尾尖染着一抹朱砂红的蓬松雪白长尾，心情好时会在身后悄悄晃出一个问号。",
  "h_dust_sin": "如大漠流沙与骄阳熔铸而成的璀璨金发。",
  "d_dust_sin": "嵌满绿松石的黄金宽领配修身流金鱼尾长裙，双臂缠绕洁白祭礼绷带，神圣而凛然。",
  "s_dust_sin": "纯金细带交错缠绕的平底凉鞋，踏过滚烫沙砾亦不染纤尘。",
  "a_dust_sin": "黄金铸就的双翼展翅头冠，正中绿松石如鹰隼般锐利澄澈。",
  "b_dust_sin": "三片熠熠生辉的黄金羽翼悬浮身后，携带着荒原高空的猎猎长风。",
  "h_love_flower": "纯净无瑕的霜白长卷发，将那一抹浓烈的玫瑰红衬托得惊心动魄。",
  "d_love_flower": "古典白蕾丝高领衬衣外套金边心形红胸衣，饱满的绯红球形蓬裙上缀满深浅交错的立体玫瑰。",
  "s_love_flower": "红丝绒玛丽珍鞋配红边白蕾丝短袜，优雅得如同玫瑰花茎下的基石。",
  "a_love_flower": "在脑后撑成饱满爱心轮廓的绯红百褶花冠，边缘镶满精致白蕾丝。",
  "b_love_flower": "背负于身后的盛放红玫瑰花冠，每一片花瓣都诉说着毫无保留的笃定。",
  "h_oracle_unopened": "带着古老羊皮卷质感与星辉的浅银灰长卷发。",
  "d_oracle_unopened": "象牙白珠绣内衣外罩黑底鎏金纹广袖长袍，宽幅金腰带上镶嵌着澄澈星石。",
  "s_oracle_unopened": "墨黑缎面配纯金鞋头与鞋底的观星履，在石塔阶梯上行走如履平地。",
  "a_oracle_unopened": "黑金发带缠绕额际，一侧竖起象征智慧与预见的金色月桂羽翎。",
  "b_oracle_unopened": "悬浮于背后的金色星辰光轨，虽不言语，却已知晓黎明的方向。",
  "h_burning_butterfly": "高高束起的深褐盘发，利落得不留一丝拖泥带水。",
  "d_burning_butterfly": "橘金抹胸配绯红长手套，墨黑与赤红交错的尖角裙摆如跃动的篝火火舌。",
  "s_burning_butterfly": "红尖黑漆高跟鞋配暗夜黑透肉长袜，凌厉而飒爽。",
  "a_burning_butterfly": "花丝肆意舒展的赤金彼岸花头饰，宛如鬓边燃烧的一簇不灭心火。",
  "b_burning_butterfly": "四只由橘红火光凝聚而成的烈焰蝶翼，每一次振翅都带起滚烫的星火。",
  "h_harvest_blessing": "如糖炒栗子与秋日枫林般温暖浓郁的红棕长卷发。",
  "d_harvest_blessing": "珍珠扣 V 领琥珀橘高腰长裙，敞开的罩裙露出奶金前片，裙底缀满三色枫叶尖角。",
  "s_harvest_blessing": "缠绕着浅金细带的丰收凉鞋，轻快地踩过铺满落叶的田埂。",
  "a_harvest_blessing": "串联起赤红、金橙、明黄三色秋枫的藤蔓额饰，把最美的深秋留在了眉眼间。",
  "b_harvest_blessing": "夕阳琥珀色与灿金交织的垂落长飘带，随秋风漾开丰收的喜悦。",
  "h_ribbon_waltz": "用樱粉缎带束起的奶油金螺旋双马尾，甜度满分。",
  "d_ribbon_waltz": "露肩荷叶边粉裙胸前系着硕大的双色粉缎带结，多层尖角薄纱撑出轻盈圆润的芭蕾裙廓。",
  "s_ribbon_waltz": "深粉丝带在白短袜上交叉绑扎的粉色平底舞鞋，转起圈来轻巧无比。",
  "a_ribbon_waltz": "挺括饱满的柔粉大蝴蝶结发箍，是甜美系搭配师永恒的勋章。",
  "b_ribbon_waltz": "从背后蝴蝶结垂落的两道修长粉缎带，随舞步划出柔美的圆舞曲轨迹。",
  "h_star_prayer": "温柔内敛的奶茶浅棕大波浪长发，在夜风中散发着安宁的气息。",
  "d_star_prayer": "银线菱格高领配纯白透纱灯笼袖，藏蓝星空长裙外覆薄雾白纱，仿佛将整片夏夜银河披在了身上。",
  "s_star_prayer": "静谧夜空蓝的搭扣玛丽珍鞋配纯白短袜，陪你在观星石旁安静守候。",
  "a_star_prayer": "藏蓝丝绒镶冰蓝蕾丝边的古典发带，端庄而恬静。",
  "b_star_prayer": "定格在身后的一道银蓝流星光环，拖曳着永不消散的璀璨星尘。",
  "a_harvest": "一圈晒得金黄的麦穗编成的冠，正中别着一朵小雏菊。花愿镇的老规矩：只有亲手种满两百株作物的人，青禾才会为她编上一顶。",
  "a_seven": "当你在花愿镇连续七天推开家门、把日子过得热气腾腾时，达达与居民们联手为你准备的独家纪念礼。灿金五角星托着一枚暖白星核，别在发间时仿佛在轻声告诉你：谢谢你留在小镇的每一天。"
};
for (const [id, s] of Object.entries(SETS)) {
  if (SET_STORIES[id]) s.story = SET_STORIES[id];
  else if (s.craft) s.story = CRAFT_SETS.find((c) => c.id === id)?.story || '';
  else if (s.sponsor) s.story = SPONSOR_SET.story;
  if (!s.hint) s.hint = `在搭配小屋或衣橱集齐「${s.name}」的发型、衣裙与鞋袜即可解锁套装故事。`;
}
for (const c of CLOTHES) {
  c.desc = (CLOTH_DESCRIPTIONS[c.id] || c.desc || c.name).split(/(?<=[。！？])/u)[0];
  c.story = STANDALONE_CLOTHING_EPISODES[c.id] || CLOTHING_EPISODES[c.id] || c.craftStory || '';
  if (!c.story) throw new Error('缺少服饰单品经历：' + c.id);
  if (c.only === 'signin') c.hint = '连续签到七天的纪念，只送不卖。';
  if (c.only === 'harvest') c.hint = '在后院累计收获作物达成丰收成就时获赠，只送不卖。';
  if (c.only === 'craft') c.hint = '星梦裁缝铺 · 特殊制作（用各店关卡掉落的特殊物品制作，不出售）。';
  if (!c.hint) c.hint = c.price === 0 ? '初始衣橱即可穿戴，或在小镇故事与活动中获得。' : '在搭配小屋选购（' + c.price + ' 噗灵）或通过活动获得。';
}

