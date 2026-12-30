// 星梦海湾游乐园的景物：四大主题景物包与商业小卖部/洗手间配套设施、游园步道网络、摆放规则、景物美化感应圈和「奇想 · 欢笑 · 治愈」三维评级。
// 纯规则；坐标与 park-view 的场景一致（主浮岛中心 0,-2，半径 26，外加三座跨海分岛）。
import { trackStats } from './park-tracks.js';
import { PATH_KIND_IDS } from './park-ops-catalog.js';
export const normalizePathKind = (k) => (PATH_KIND_IDS.includes(k) ? k : 'normal');

// 浮岛上固定设施的默认位置、朝向与占地半径（玩家可在建造模式自由移动、旋转或套用大师布局蓝图）。
export const PARK_LAYOUT = Object.freeze({
  carousel: { at: [-10, 0.2, 3], ry: 0, r: 4, size: [8, 8], zone: 1 },
  teacup: { at: [10, 0.2, 3], ry: 0, r: 5, size: [10, 10], zone: 1 },
  pirate: { at: [-11, 0.2, -12], ry: 0.35, r: 6, size: [12, 12], zone: 1 },
  ferris: { at: [1, 0.2, -16], ry: 0, r: 5, size: [10, 10], zone: 1 },
  balloon: { at: [12, 0.2, -11], ry: -0.4, r: 4, size: [8, 8], zone: 1 },
  swan: { at: [0, 0.2, -39], ry: 0, r: 6, size: [12, 12], zone: 2 },
  swing: { at: [-26, 0.2, -26], ry: 0.3, r: 4.5, size: [9, 9], zone: 3 },
  bumper: { at: [26, 0.2, -26], ry: -0.3, r: 4.8, size: [10, 10], zone: 4 },
});
export const MOVABLE_RIDE_IDS = Object.freeze(Object.keys(PARK_LAYOUT));

// —— 全园设施布局大师蓝图（一键重排 8 座岛域游乐设施的坐标与朝向） ——
export const PARK_LAYOUT_PRESETS = Object.freeze([
  Object.freeze({
    id: 'default', name: '🏰 星梦经典对称布局',
    desc: '经典童话广场对称轴线布局，兼顾南岸迎宾与摩天轮远景。',
    layout: Object.freeze({}),
  }),
  Object.freeze({
    id: 'carnival', name: '🎡 黄金环岛嘉年华布局',
    desc: '围绕中央商业街形成紧凑黄金消费环，缩短游客转场步行距离。',
    layout: Object.freeze({
      carousel: [-11.5, 6.5, 0.4],
      teacup: [11.5, 6.5, -0.4],
      balloon: [-12.5, -9.5, 0.6],
      pirate: [12.5, -10.5, -0.5],
      ferris: [0, -16.5, 0],
    }),
  }),
  Object.freeze({
    id: 'bayfront', name: '🌊 海岸观景双核布局',
    desc: '摩天轮与海盗船分立东西海岸岬角，木马与转转杯拱卫南门花坛。',
    layout: Object.freeze({
      carousel: [-9.5, 9.2, 0.2],
      teacup: [9.5, 9.2, -0.2],
      ferris: [-12, -13, 0.35],
      pirate: [12, -13, -0.35],
      balloon: [0, 12.2, 0],
    }),
  }),
]);
export const layoutPresetOf = (id) => PARK_LAYOUT_PRESETS.find((p) => p.id === id) || null;

// 查询某座设施在当前存档中的实际摆放坐标、朝向与半径（兼容未传 park 的纯规则调用）
export function rideSpot(park, rideId) {
  const base = PARK_LAYOUT[rideId];
  if (!base) return null;
  const custom = park?.ops?.layout?.[rideId];
  if (Array.isArray(custom) && custom.length >= 2 && Number.isFinite(custom[0]) && Number.isFinite(custom[1])) {
    const x = custom[0], z = custom[1], ry = Number.isFinite(custom[2]) ? custom[2] : base.ry;
    return { ...base, at: [x, 0.2, z], ry, custom: true };
  }
  if (custom && typeof custom === 'object' && !Array.isArray(custom)) {
    const x = Number.isFinite(custom.x) ? custom.x : base.at[0];
    const z = Number.isFinite(custom.z) ? custom.z : base.at[2];
    const ry = Number.isFinite(custom.ry) ? custom.ry : base.ry;
    return { ...base, at: [x, 0.2, z], ry, custom: true };
  }
  return base;
}

export function rideLayout(park) {
  return Object.fromEntries(MOVABLE_RIDE_IDS.map((id) => [id, rideSpot(park, id)]));
}

// —— 游乐园之星式步道样式表（供铺设路线与乘客顺路游览） ——
export const PATH_STYLES = Object.freeze([
  Object.freeze({ id: 'path_brick', name: '粉金童话花砖道', cost: 15, color: '#f6d6c2', trim: '#f2c15a', desc: '暖白金边与蜜桃方砖拼接的主干游园步道。' }),
  Object.freeze({ id: 'path_wood', name: '海风原木栈道', cost: 15, color: '#deb587', trim: '#ffffff', desc: '亲水感十足的海岸原木地板，适合连接天鹅湖与码头。' }),
  Object.freeze({ id: 'path_shell', name: '星螺珍珠马赛克', cost: 20, color: '#d8f0ff', trim: '#ff9fbf', desc: '镶嵌粉蓝贝母的梦幻步道，走上去会有海浪回响。' }),
  Object.freeze({ id: 'path_rainbow', name: '星梦彩虹庆典道', cost: 25, color: '#ffe5ec', trim: '#b9a2ff', desc: '色彩缤纷的庆典星光大道，游客走过心情额外提升。' }),
]);
const PATH_STYLE_MAP = new Map(PATH_STYLES.map((p) => [p.id, p]));
export const pathOf = (id) => PATH_STYLE_MAP.get(id) || null;
export const MAX_PATHS = 1400;
export const PATH_GRID = 1;
export const PATH_TILE_SIZE = 0.92;

// 步道地砖 8 向引导箭头定义（0=北 -Z 入园主方向，顺时针每档 45°）
export const PATH_DIRS = Object.freeze([
  Object.freeze({ dir: 0, label: '↑ 北', arrow: '↑', dx: 0, dz: -1 }),
  Object.freeze({ dir: 1, label: '↗ 东北', arrow: '↗', dx: Math.SQRT1_2, dz: -Math.SQRT1_2 }),
  Object.freeze({ dir: 2, label: '→ 东', arrow: '→', dx: 1, dz: 0 }),
  Object.freeze({ dir: 3, label: '↘ 东南', arrow: '↘', dx: Math.SQRT1_2, dz: Math.SQRT1_2 }),
  Object.freeze({ dir: 4, label: '↓ 南', arrow: '↓', dx: 0, dz: 1 }),
  Object.freeze({ dir: 5, label: '↙ 西南', arrow: '↙', dx: -Math.SQRT1_2, dz: Math.SQRT1_2 }),
  Object.freeze({ dir: 6, label: '← 西', arrow: '←', dx: -1, dz: 0 }),
  Object.freeze({ dir: 7, label: '↖ 西北', arrow: '↖', dx: -Math.SQRT1_2, dz: -Math.SQRT1_2 }),
]);
export const normalizePathDir = (dir) => (Number.isFinite(dir) ? ((Math.round(dir) % 8) + 8) % 8 : 0);
export const pathDirOf = (dir) => PATH_DIRS[normalizePathDir(dir)];
export const pathDirVec = (dir) => {
  const d = pathDirOf(dir);
  return [d.dx, d.dz];
};
export const dirFromDelta = (dx, dz) => {
  if (Math.hypot(dx, dz) < 1e-4) return 0;
  const angle = Math.atan2(dx, -dz);
  return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
};

export const BASE_PATH_TILES = Object.freeze([
  [0, 20, 0], [0, 19, 0], [0, 18, 0], [0, 17, 0], [0, 16, 0], [0, 15, 0], [0, 14, 0], [0, 13, 0],
  [0, 12, 0], [0, 11, 0],
  [-1, 11, 6], [-2, 11, 6], [-3, 11, 6], [-4, 11, 6], [-5, 11, 6], [-6, 11, 6],
  [1, 11, 2], [2, 11, 2], [3, 11, 2], [4, 11, 2], [5, 11, 2], [6, 11, 2],
]);

// kind：deco 普通景物、light 照明、music 音乐、bench 长椅、canopy 遮阳廊、booth 摊位。V 是固有美化值，cost 是噗灵造价（收回全额退还）。
export const SCENERY_THEMES = Object.freeze([
  { id: 'macaron', name: '蜜糖马卡龙', star: 1, effect: '飘落彩色糖霜', play: '过山车沿途会飞出黄金马卡龙' },
  { id: 'facility', name: '小卖部与服务设施', star: 1, effect: '游客进店消费赚噗灵', play: '汉堡屋、奶茶铺、纪念品屋、洗手间与长椅满足游客饮食如厕需求并持续创收' },
  { id: 'mermaid', name: '深海人鱼幻境', star: 3, effect: '海面泛起蓝紫荧光', play: '漂流时珍珠蚌张开，射中得双倍分' },
  { id: 'starry', name: '星夜童话王国', star: 4, effect: '设施四周环绕金色星轨', play: '彩虹隧道的穿环分翻倍' },
  { id: 'pirate', name: '乘风破浪冒险', star: 5, effect: '海面升起薄雾与火把', play: '漂流时铜炮会射出幸运金币' },
  { id: 'trigger', name: '轨道机关', star: 4, effect: '', play: '绑定到轨道的某根桩，车开过时按设定的延迟齐发' },
]);
const item = (id, theme, name, kind, V, r, cost, shop = null) => {
  const sz = (kind === 'light' || id === 'sv_bin' || id === 'sv_cctv') ? [1, 1]
    : (id === 'fc_bench' || id === 'fc_hedge') ? [2, 1]
    : (id.endsWith('_arch') || kind === 'canopy') ? [3, 2]
    : (id.endsWith('_statue') || id === 'sh_burger' || id === 'sh_souvenir' || id === 'sv_toilet') ? [3, 3]
    : [2, 2];
  const isSecurity = shop?.serve === 'security';
  return Object.freeze({
    id, theme, name, kind, V, r, cost, size: Object.freeze(sz),
    ...(isSecurity ? { security: true, serve: 'security' } : shop ? { shop: Object.freeze(shop) } : {}),
  });
};
export const SCENERY = Object.freeze([
  item('mc_flower', 'macaron', '奶油纸杯蛋糕花坛', 'deco', 15, 0.8, 60),
  item('mc_lamp', 'macaron', '冰淇淋双球路灯', 'light', 25, 0.5, 100),
  item('mc_arch', 'macaron', '马卡龙花拱门', 'deco', 45, 1.6, 180),
  item('mc_music', 'macaron', '棒棒糖风车八音盒', 'music', 80, 0.9, 320),
  item('mc_statue', 'macaron', '云朵棉花糖雕像', 'deco', 150, 1.4, 600),
  item('mm_shell', 'mermaid', '珍珠蚌花箱', 'deco', 15, 0.8, 60),
  item('mm_lamp', 'mermaid', '发光水母浮空灯', 'light', 25, 0.6, 100),
  item('mm_arch', 'mermaid', '珊瑚水幕拱门', 'deco', 45, 1.6, 180),
  item('mm_music', 'mermaid', '海螺音响柱', 'music', 80, 0.8, 320),
  item('mm_statue', 'mermaid', '人鱼竖琴雕像', 'deco', 150, 1.4, 600),
  item('sk_flower', 'starry', '萤火虫花丛', 'deco', 15, 0.8, 60),
  item('sk_lamp', 'starry', '十二星座灯柱', 'light', 25, 0.5, 100),
  item('sk_arch', 'starry', '星月鎏金拱门', 'deco', 45, 1.6, 180),
  item('sk_music', 'starry', '天文望远镜八音台', 'music', 80, 1.0, 320),
  item('sk_statue', 'starry', '水晶独角兽喷泉', 'deco', 150, 1.5, 600),
  item('pr_barrel', 'pirate', '船锚木桶堆', 'deco', 15, 0.9, 60),
  item('pr_lamp', 'pirate', '海盗火把灯', 'light', 25, 0.5, 100),
  item('pr_arch', 'pirate', '交叉航海旗廊', 'deco', 45, 1.6, 180),
  item('pr_music', 'pirate', '复古铜炮水花机', 'music', 80, 1.0, 320),
  item('pr_statue', 'pirate', '海怪触手礁石', 'deco', 150, 1.6, 600),
  // 原有基础长椅与摊位
  item('fc_bench', 'facility', '贝壳双人看海长椅', 'bench', 10, 1.0, 120, { serve: 'rest', price: 0 }),
  item('fc_canopy', 'facility', '紫藤花遮阳廊架', 'canopy', 20, 1.6, 160),
  item('fc_lemon', 'facility', '海盐柠檬水吧', 'booth', 10, 1.2, 120, { serve: 'drink', price: 18 }),
  item('fc_cotton', 'facility', '云朵棉花糖车', 'booth', 10, 1.0, 120, { serve: 'food', price: 20 }),
  item('fc_balloon', 'facility', '星梦气球小摊', 'booth', 10, 1.0, 140, { serve: 'gift', price: 22 }),
  // 新增 8 座主题小卖部、美食屋台、纪念品屋与洗手间/医务站/分类垃圾桶
  item('sh_burger', 'facility', '噗灵芝士汉堡屋', 'booth', 25, 1.3, 240, { serve: 'food', price: 32 }),
  item('sh_takoyaki', 'facility', '海盐章鱼烧屋台', 'booth', 22, 1.2, 220, { serve: 'food', price: 26 }),
  item('sh_icecream', 'facility', '彩虹圣代雪糕车', 'booth', 20, 1.1, 190, { serve: 'drink', price: 22 }),
  item('sh_boba', 'facility', '星梦黑糖波霸茶铺', 'booth', 24, 1.2, 230, { serve: 'drink', price: 24 }),
  item('sh_souvenir', 'facility', '大喵耳朵纪念品屋', 'booth', 28, 1.3, 280, { serve: 'gift', price: 36 }),
  item('sv_toilet', 'facility', '贝壳童话洗手间', 'booth', 20, 1.3, 180, { serve: 'toilet', price: 5 }),
  item('sv_firstaid', 'facility', '星光医务休息站', 'bench', 22, 1.2, 190, { serve: 'rest', price: 0 }),
  item('sv_bin', 'facility', '大喵分类垃圾桶', 'deco', 12, 0.6, 50, { serve: 'clean', price: 0 }),
  item('sv_atm', 'facility', '星梦贝壳提款机', 'booth', 18, 0.9, 200, { serve: 'atm', price: 0 }),
  item('sv_staffroom', 'facility', '星湾员工休息室', 'booth', 0, 0, 260),
  item('fc_hedge', 'facility', '海风绿篱隔断屏', 'deco', 14, 0.8, 70),
  item('sv_cctv', 'facility', '海湾 CCTV 监控桩', 'deco', 16, 1.0, 150, { serve: 'security', price: 0 }),

  item('tr_fountain', 'trigger', '彩虹高射喷泉', 'trigger', 30, 1.0, 260),
  item('tr_confetti', 'trigger', '心形礼花筒', 'trigger', 30, 0.8, 240),
  item('tr_bubble', 'trigger', '巨型泡泡机', 'trigger', 30, 1.0, 260),
  item('tr_dolphin', 'trigger', '海豚水雕', 'trigger', 30, 1.2, 300),
]);
const SCENERY_MAP = new Map(SCENERY.map((s) => [s.id, s]));
const THEME_MAP = new Map(SCENERY_THEMES.map((t) => [t.id, t]));
export const isTrigger = (id) => sceneryOf(id)?.kind === 'trigger';
export const SCENERY_IDS = Object.freeze(SCENERY.map((s) => s.id));
export const sceneryOf = (id) => SCENERY_MAP.get(id) || null;
export const themeOf = (id) => THEME_MAP.get(id) || null;
export const MAX_SCENERY = 120;
export const PARK_RADIUS = 90;
export const ISLAND_TOP = 25.5;
export const groundY = (x, z, walkZone = 0) => {
  if (Math.hypot(x, z + 2) < ISLAND_TOP) return 0.2;
  const zLv = walkZone > 0 ? walkZone : 4;
  if (zLv >= 2 && Math.hypot(x, z + 39) < 8.6) return 0.2;
  if (zLv >= 3 && Math.hypot(x + 26, z + 26) < 8.0) return 0.2;
  if (zLv >= 4 && Math.hypot(x - 26, z + 26) < 8.0) return 0.2;
  if (walkZone > 0) {
    if (Math.abs(x) <= 2.4 && z >= 18.2 && z <= 25.6) return 0.2;
    if (walkZone >= 2 && Math.abs(x) <= 2.2 && z >= -32.5 && z <= -21.5) return 0.2;
    if (walkZone >= 3 && x >= -23.5 && x <= -16.5 && Math.abs(x - z) <= 2.6) return 0.2;
    if (walkZone >= 4 && x >= 16.5 && x <= 23.5 && Math.abs(x + z) <= 2.6) return 0.2;
  }
  return -0.9;
};

// 步道网格对齐（四分之一面积：1m × 1m 网格）、设施/景物格数尺寸、8向朝向与前向服务格查询
export function snapPath(x, z) {
  const gx = Math.round(Number(x) / PATH_GRID) * PATH_GRID;
  const gz = Math.round(Number(z) / PATH_GRID) * PATH_GRID;
  if (!Number.isFinite(gx) || !Number.isFinite(gz) || Math.hypot(gx, gz + 2) > 48) return [null, null];
  return [gx, gz];
}
snapPath.grid = (x, z, step = 0.5) => {
  const s = step > 0 ? step : 0.1;
  return [Math.round(Math.round(Number(x) / s) * s * 10) / 10, Math.round(Math.round(Number(z) / s) * s * 10) / 10];
};
snapPath.facing = (ry = 0) => {
  const step = (((Math.round((Number(ry) || 0) / (Math.PI / 4)) % 8) + 8) % 8);
  const shorts = ['南', '东南', '东', '东北', '北', '西北', '西', '西南'];
  const arrows = ['↓', '↘', '→', '↗', '↑', '↖', '←', '↙'];
  return { step, deg: step * 45, short: shorts[step], arrow: arrows[step], label: `${arrows[step]} 朝${shorts[step]}` };
};
snapPath.footprint = (id, ry = 0) => {
  const def = sceneryOf(id);
  const layout = PARK_LAYOUT[id];
  const base = def?.size || layout?.size || [2, 2];
  const step = (((Math.round((Number(ry) || 0) / (Math.PI / 4)) % 8) + 8) % 8);
  const swap = step % 4 === 2;
  const w = swap ? base[1] : base[0];
  const d = swap ? base[0] : base[1];
  return { w, d, label: `${w}×${d}格`, facing: snapPath.facing(ry) };
};
snapPath.serviceCell = (id, x, z, ry = 0) => {
  const def = sceneryOf(id);
  const fp = snapPath.footprint(id, ry);
  const reach = Math.max(1, Math.ceil((fp.d || 2) * 0.5 + (def?.r ? 0.3 : 0.5)));
  return [Math.round(Number(x) + Math.sin(ry || 0) * reach), Math.round(Number(z) + Math.cos(ry || 0) * reach)];
};
sceneryOf.footprint = snapPath.footprint;
sceneryOf.serviceCell = snapPath.serviceCell;
sceneryOf.facing = snapPath.facing;

export function allPathTiles(park) {
  const map = new Map();
  const add = (x, z, st = 'base', d = 0, kind = 'normal') => map.set(`${x},${z}`, [x, z, st, d, normalizePathKind(kind)]);
  for (const [x, z, d = 0] of BASE_PATH_TILES) add(x, z, 'base', d);
  const zLv = park?.zone || 1;
  if (zLv >= 2) {
    for (let z = 10; z >= -16; z--) add(7, z, 'base', 0);
    for (let x = 6; x >= 0; x--) add(x, -16, 'base', 6);
    for (let z = -17; z >= -21; z--) add(0, z, 'base', 0);
    for (let z = -22; z >= -32; z--) add(0, z, 'base', 0);
  }
  if (zLv >= 3) {
    for (let x = -1; x >= -15; x--) add(x, -16, 'base', 6);
    for (let i = 16; i <= 22; i++) add(-i, -i, 'base', 7);
    add(-23, -21, 'base', 6);
    add(-24, -21, 'base', 6);
  }
  if (zLv >= 4) {
    for (let x = 8; x <= 15; x++) add(x, -16, 'base', 2);
    for (let i = 16; i <= 22; i++) add(i, -i, 'base', 1);
    add(23, -21, 'base', 2);
    add(24, -21, 'base', 2);
  }
  if (Array.isArray(park?.paths)) {
    for (const p of park.paths) {
      if (Array.isArray(p) && p.length >= 2) add(p[0], p[1], p[2], normalizePathDir(p[3]), normalizePathKind(p[4]));
    }
  }
  return [...map.values()];
}

const isPassableScenery = (def) => !def || def.kind === 'flora' || def.kind === 'lamp' || def.kind === 'light' || def.kind === 'canopy' || def.kind === 'arch' || def.id === 'sv_bin' || def.id.endsWith('_arch');
const TILE_MASK_CACHE = new WeakMap();
let _walkCache = { sig: '', tiles: [] };
const _connCache = new Map();

function topoSig(park) {
  if (!park || typeof park !== 'object') return 'default';
  const z = park.zone || 1;
  const paths = park.paths || [];
  let pHash = paths.length;
  for (let i = 0; i < paths.length; i++) {
    const p = paths[i];
    if (p) pHash = (pHash * 31 + (p[0] || 0) * 131 + (p[1] || 0) * 17 + (p[3] || 0) * 7 + (p[2]?.charCodeAt(5) || 0) + (p[4]?.charCodeAt(0) || 0) * 19) | 0;
  }
  const sc = park.scenery || [];
  let sHash = sc.length;
  for (let i = 0; i < sc.length; i++) {
    const s = sc[i];
    if (s) sHash = (sHash * 31 + Math.round((s[1] || 0) * 10) * 131 + Math.round((s[2] || 0) * 10) * 17 + Math.round((s[3] || 0) * 100) * 7 + (s[0]?.charCodeAt(3) || 0)) | 0;
  }
  const lay = park.ops?.layout;
  let lKey = '';
  if (lay && typeof lay === 'object') {
    for (const k of MOVABLE_RIDE_IDS) {
      const v = lay[k];
      if (v) lKey += Array.isArray(v) ? `${k}:${v[0]},${v[1]},${v[2] || 0};` : `${k}:${v.x || 0},${v.z || 0},${v.ry || 0};`;
    }
  }
  return `${z}|${paths.length}:${pHash}|${sc.length}:${sHash}|${lKey}`;
}

function ensureTileMasks(tiles) {
  let masks = TILE_MASK_CACHE.get(tiles);
  if (masks && masks.length === tiles.length) return masks;
  const coordSet = new Set();
  for (let i = 0; i < tiles.length; i++) coordSet.add(`${tiles[i][0]},${tiles[i][1]}`);
  masks = new Uint8Array(tiles.length);
  for (let i = 0; i < tiles.length; i++) {
    const [tx, tz] = tiles[i];
    let m = 0;
    for (let d = -1; d <= 1; d++) {
      if (coordSet.has(`${tx - 1},${tz + d}`)) m |= 1;
      if (coordSet.has(`${tx + 1},${tz + d}`)) m |= 2;
      if (coordSet.has(`${tx + d},${tz - 1}`)) m |= 4;
      if (coordSet.has(`${tx + d},${tz + 1}`)) m |= 8;
    }
    masks[i] = m;
  }
  TILE_MASK_CACHE.set(tiles, masks);
  return masks;
}

// 场景实际渲染且可供 NPC 行走的有向引导地砖（剔除水池、塔基、游乐设施底座与景物占地）
export function walkablePathTiles(park) {
  const sig = topoSig(park);
  if (_walkCache.sig === sig) return _walkCache.tiles;
  const zLv = park?.zone || 1;
  const rideSpots = Object.values(rideLayout(park));
  const scenery = park?.scenery || [];
  const tiles = allPathTiles(park).filter(([px, pz, styleId]) => {
    if (styleId !== 'base' && !pathOf(styleId)) return false;
    if (groundY(px, pz, zLv) < 0.15) return false;
    if (Math.hypot(px, pz + 2) < 6.8) return false;
    if (Math.hypot(Math.abs(px) - 2.5, pz + 9.2) < 1.8) return false;
    if (styleId !== 'base' && rideSpots.some((sp) => Math.hypot(px - sp.at[0], pz - sp.at[2]) < sp.r - 0.1)) return false;
    const onMainSpine = styleId === 'base' || (Math.abs(px) <= 1 && pz >= 11) || (pz === 11 && Math.abs(px) <= 7);
    if (!onMainSpine) {
      for (const [sid, sx, sz] of scenery) {
        const def = sceneryOf(sid);
        if (isPassableScenery(def)) continue;
        const sr = Math.min(0.92, Math.max(0.45, (def.r || 1) - 0.15));
        if (Math.hypot(px - sx, pz - sz) < sr) return false;
      }
    }
    return true;
  });
  ensureTileMasks(tiles);
  _walkCache = { sig, tiles };
  return tiles;
}

// 从锚点（默认入口 [0, 20]）出发、通过相邻 1m 网格连通的引导地砖集合（默认跳过员工专用道，严禁游客踏入）
export function connectedPathTiles(park, anchorOrOpts = 0, anchorZ = 20, maybeOpts = {}) {
  const opts = (typeof anchorOrOpts === 'object' && anchorOrOpts !== null) ? anchorOrOpts : (maybeOpts || {});
  const ax = typeof anchorOrOpts === 'number' ? anchorOrOpts : 0;
  const az = typeof anchorOrOpts === 'number' ? anchorZ : 20;
  const includeStaff = Boolean(opts?.includeStaff);
  const sig = `${topoSig(park)}@${ax},${az}|${includeStaff ? 1 : 0}`;
  if (_connCache.has(sig)) return _connCache.get(sig);
  const raw = walkablePathTiles(park);
  const tiles = includeStaff ? raw : raw.filter((t) => t[4] !== 'staff');
  if (!tiles.length) return [];
  let startIdx = 0, bestD = Infinity;
  for (let i = 0; i < tiles.length; i++) {
    const d = Math.hypot(tiles[i][0] - ax, tiles[i][1] - az);
    if (d < bestD) { bestD = d; startIdx = i; }
  }
  const visited = new Uint8Array(tiles.length);
  const queue = [startIdx];
  visited[startIdx] = 1;
  const out = [];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    out.push(tiles[cur]);
    const [cx, cz] = tiles[cur];
    for (let j = 0; j < tiles.length; j++) {
      if (visited[j]) continue;
      if (Math.hypot(tiles[j][0] - cx, tiles[j][1] - cz) <= 1.55) {
        visited[j] = 1;
        queue.push(j);
      }
    }
  }
  ensureTileMasks(out);
  if (_connCache.size > 8) _connCache.clear();
  _connCache.set(sig, out);
  return out;
}

// 将任意坐标严格钳制到最近的引导地砖范围内（无相邻砖一侧限制在 maxOff <= 0.22m 内，有相邻砖一侧允许 0.5m 无缝过渡，绝不踏出 0.92m 砖面）
export function clampToPathTile(tiles, x, z, maxOff = 0.22) {
  if (!tiles || !tiles.length) return [x, z, x, z, 0];
  let bestIdx = 0, bestD = Infinity;
  for (let i = 0; i < tiles.length; i++) {
    const d = Math.hypot(x - tiles[i][0], z - tiles[i][1]);
    if (d < bestD) { bestD = d; bestIdx = i; }
  }
  const [tx, tz, , dir = 0] = tiles[bestIdx];
  const mask = ensureTileMasks(tiles)[bestIdx];
  const minX = tx - ((mask & 1) ? 0.5 : maxOff);
  const maxX = tx + ((mask & 2) ? 0.5 : maxOff);
  const minZ = tz - ((mask & 4) ? 0.5 : maxOff);
  const maxZ = tz + ((mask & 8) ? 0.5 : maxOff);
  const cx = Math.max(minX, Math.min(maxX, x));
  const cz = Math.max(minZ, Math.min(maxZ, z));
  return [cx, cz, tx, tz, dir];
}

export function onPathTile(park, x, z, tol = 2.5) {
  for (const [px, pz] of allPathTiles(park)) {
    if (Math.hypot(x - px, z - pz) <= tol) return true;
  }
  return false;
}

export function ridePathConnected(park, rideId, tracks = {}) {
  const body = rideBody(rideId, tracks, park);
  return connectedPathTiles(park).some(([x, z]) => Math.hypot(x - body.queue[0], z - body.queue[1]) <= 4.2);
}
ridePathConnected.shop = (park, x, z, r = 1.2, ry = 0) => {
  const tiles = connectedPathTiles(park);
  const pool = tiles.length ? tiles : allPathTiles(park);
  const fx = Math.round(x + Math.sin(ry || 0) * (r + 0.8));
  const fz = Math.round(z + Math.cos(ry || 0) * (r + 0.8));
  const maxD = Math.max(2.6, r + 1.5);
  return pool.some(([px, pz]) => Math.hypot(fx - px, fz - pz) <= 1.5 || Math.hypot(x - px, z - pz) <= maxD);
};
ridePathConnected.autoConnectPoints = (park, targetX, targetZ) => {
  let [tx, tz] = snapPath(targetX, targetZ);
  if (tx === null || tz === null) return [];
  const net = connectedPathTiles(park);
  const pool = net.length ? net : BASE_PATH_TILES;
  let best = pool[0], bestD = Infinity;
  for (let i = 0; i < pool.length; i++) {
    const d = Math.hypot(pool[i][0] - tx, pool[i][1] - tz);
    if (d < bestD) { bestD = d; best = pool[i]; }
  }
  for (const [sid, sx, sz] of (park?.scenery || [])) {
    const def = sceneryOf(sid);
    if (isPassableScenery(def)) continue;
    if (Math.hypot(tx - sx, tz - sz) < (def.r || 1) + 0.45) {
      const off = Math.ceil((def.r || 1) + 0.6);
      const dx = best[0] - sx, dz = best[1] - sz;
      const stepX = Math.abs(dx) >= Math.abs(dz) ? Math.sign(dx) || 1 : 0;
      const stepZ = Math.abs(dz) > Math.abs(dx) ? Math.sign(dz) || 1 : 0;
      const [nx, nz] = snapPath(sx + stepX * off, sz + stepZ * off);
      if (nx !== null && nz !== null) { tx = nx; tz = nz; }
      break;
    }
  }
  bestD = Infinity;
  for (let i = 0; i < pool.length; i++) {
    const d = Math.hypot(pool[i][0] - tx, pool[i][1] - tz);
    if (d < bestD) { bestD = d; best = pool[i]; }
  }
  const zLv = park?.zone || 1;
  let cx = best[0], cz = best[1];
  const pts = [];
  let guard = 0;
  while ((cx !== tx || cz !== tz) && guard++ < 80) {
    if (cx !== tx) cx += Math.sign(tx - cx);
    else if (cz !== tz) cz += Math.sign(tz - cz);
    const [gx, gz] = snapPath(cx, cz);
    if (gx === null || groundY(gx, gz, zLv) < 0.15) continue;
    pts.push([gx, gz]);
  }
  return pts.map(([gx, gz], i) => {
    const nxt = pts[i + 1];
    const dir = nxt
      ? dirFromDelta(nxt[0] - gx, nxt[1] - gz)
      : dirFromDelta(gx - (pts[i - 1]?.[0] ?? best[0]), gz - (pts[i - 1]?.[1] ?? best[1]));
    return [gx, gz, dir];
  });
};
ridePathConnected.autoConnect = ridePathConnected.autoConnectPoints;

export function validPaths(list) {
  if (!Array.isArray(list) || list.length > MAX_PATHS) return false;
  return list.every((p) => Array.isArray(p)
    && (p.length === 3
      || (p.length === 4 && Number.isSafeInteger(p[3]) && p[3] >= 0 && p[3] < 8)
      || (p.length === 5 && Number.isSafeInteger(p[3]) && p[3] >= 0 && p[3] < 8 && PATH_KIND_IDS.includes(p[4])))
    && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 80 && Math.abs(p[1]) <= 80
    && Boolean(pathOf(p[2])));
}

export function normalizePaths(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for (const p of raw.slice(0, MAX_PATHS)) {
    if (!Array.isArray(p) || !pathOf(p[2])) continue;
    const gx = Math.round(Number(p[0]) / PATH_GRID) * PATH_GRID;
    const gz = Math.round(Number(p[1]) / PATH_GRID) * PATH_GRID;
    if (!Number.isFinite(gx) || !Number.isFinite(gz) || Math.abs(gx) > 80 || Math.abs(gz) > 80) continue;
    const key = `${gx},${gz}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const dir = normalizePathDir(p[3]), kind = normalizePathKind(p[4]);
    out.push(kind !== 'normal' ? [gx, gz, p[2], dir, kind] : (dir ? [gx, gz, p[2], dir] : [gx, gz, p[2]]));
  }
  return out;
}

// —— 摆放与自定义游乐设施移位校验 ——
// 校验某座固定设施挪到 (x, z) 是否合法：必须在已开放的浮岛陆地上、不压南岸迎宾桥、不压中央城堡水池、不撞其他设施与低空轨道。
export function ridePlacementIssue(park, rideId, x, z, tracks = {}) {
  const base = PARK_LAYOUT[rideId];
  if (!base) return '该设施采用海上自建轨道，请在造轨模式调整';
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z + 2) > PARK_RADIUS) return '离乐园太远了';
  if (groundY(x, z) < 0.15) return '游乐设施必须摆放在浮岛陆地上';
  const zLv = park?.zone || 1;
  if (Math.hypot(x, z + 39) < 9.2 && zLv < 2) return '请先扩建北侧「翡翠天鹅湖岛」';
  if (Math.hypot(x + 26, z + 26) < 8.8 && zLv < 3) return '请先扩建西侧「蔚蓝星际西岛」';
  if (Math.hypot(x - 26, z + 26) < 8.8 && zLv < 4) return '请先扩建东侧「极光奇想东岛」';
  if (Math.abs(x) < 3.0 && z > 17.5) return '这里是南岸迎宾主栈道，请留给游客通行';
  if (Math.hypot(x, z + 2) < 5.8) return '这里是中央童话城堡与喷泉核心，请环绕广场摆放';
  const layout = rideLayout(park);
  for (const [oid, osp] of Object.entries(layout)) {
    if (oid === rideId) continue;
    if (Math.hypot(x - osp.at[0], z - osp.at[2]) < base.r + osp.r - 0.6) return '与其他游乐设施靠得太近了';
  }
  for (const samples of Object.values(tracks)) for (let i = 0; i < samples.length; i += 2) {
    const p = samples[i];
    if (Math.hypot(x - p.x, z - p.z) < base.r + 1.2 && p.y < groundY(x, z) + 8) return '压到海上轨道了';
  }
  return '';
}

// 不压设施本体、不压轨道、不挤在一起、不挡入口栈道，也不能离岛太远。
export function placementIssue(park, id, x, z, tracks = {}, ignore = -1) {
  const def = sceneryOf(id);
  if (!def) return '没有这件景物';
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z + 2) > PARK_RADIUS) return '离乐园太远了';
  if (Math.abs(x) < 2.4 && z > 19) return '这里是入口栈道，留给游客走';
  if (Math.abs(x) < 1.8 && z >= 12 && z <= 21 && !isPassableScenery(def)) return '不能堵住入园迎宾主干道';
  const layout = rideLayout(park);
  for (const [rid, spot] of Object.entries(layout)) if (Math.hypot(x - spot.at[0], z - spot.at[2]) < spot.r + def.r) return `挡住${rid === 'balloon' ? '摊位' : '设施'}了`;
  for (const samples of Object.values(tracks)) for (let i = 0; i < samples.length; i += 2) {
    const p = samples[i];
    if (Math.hypot(x - p.x, z - p.z) < def.r + 1.2 && p.y < groundY(x, z) + 6) return '压到轨道了';
  }
  const list = park.scenery || [];
  for (let k = 0; k < list.length; k++) {
    if (k === ignore) continue;
    const [oid, ox, oz] = list[k], other = sceneryOf(oid);
    if (other && Math.hypot(x - ox, z - oz) < def.r + other.r - 0.2) return `和「${other.name}」挤在一起了`;
  }
  return '';
}

// —— 景物美化感应圈 ——
export const PRESTIGE_R = 18;
export const QUEUE_NEAR = 4;
export const RESONANCE = Object.freeze([{ kinds: 3, bonus: 0.15 }, { kinds: 5, bonus: 0.35 }, { kinds: 5, pieces: 10, bonus: 0.6 }]);
const repeatWeight = (n) => (n <= 3 ? 1 : n <= 6 ? 0.5 : 0.1);

// 设施的“身体”：固定设施是一个圆心（随自定义位置与旋转朝向动态更新排队口）；自建轨道是一串采样点（每 3m 取一个）。
export function rideBody(rideId, tracks = {}, park = null) {
  const spot = rideSpot(park, rideId);
  if (spot) {
    const dRy = (spot.ry || 0) - (PARK_LAYOUT[rideId]?.ry || 0);
    const qx = Math.round((spot.at[0] + Math.sin(dRy) * (spot.r + 1)) * 100) / 100;
    const qz = Math.round((spot.at[2] + Math.cos(dRy) * (spot.r + 1)) * 100) / 100;
    return { points: [[spot.at[0], spot.at[2]]], queue: [qx, qz], reach: spot.r };
  }
  const samples = tracks[rideId] || [];
  return { points: samples.filter((_, i) => i % 6 === 0).map((p) => [p.x, p.z]), queue: samples[0] ? [samples[0].x, samples[0].z] : [0, 0], reach: 0 };
}
const distTo = (body, x, z) => Math.max(0, Math.min(...body.points.map(([px, pz]) => Math.hypot(x - px, z - pz))) - body.reach);

export function sceneryAround(park, rideId, tracks = {}, radius = PRESTIGE_R) {
  const body = rideBody(rideId, tracks, park);
  return (park.scenery || []).map(([id, x, z]) => ({ def: sceneryOf(id), x, z, d: distTo(body, x, z), q: Math.hypot(x - body.queue[0], z - body.queue[1]) }))
    .filter((e) => e.def && e.d <= radius);
}

export function sceneryShieldAt(park, sx, sz, tx, tz, selfEntry = null) {
  let shield = 0;
  const dx = tx - sx, dz = tz - sz, lenSq = dx * dx + dz * dz;
  for (const e of park?.scenery || []) {
    if (selfEntry && (e === selfEntry || (e[0] === selfEntry[0] && Math.hypot(e[1] - sx, e[2] - sz) < 0.1))) continue;
    const t = lenSq < 0.04 ? 0 : ((e[1] - sx) * dx + (e[2] - sz) * dz) / lenSq;
    if (lenSq >= 0.04 && (t < -0.2 || t > 1.1)) continue;
    const tc = Math.max(0, Math.min(1, t));
    if (Math.hypot(e[1] - (sx + dx * tc), e[2] - (sz + dz * tc)) > 5) continue;
    const id = e[0], def = sceneryOf(id);
    if (id === 'fc_hedge') shield += 0.70;
    else if (id.endsWith('_arch') || id.endsWith('_canopy') || def?.kind === 'canopy') shield += 0.60;
    else if (id.endsWith('_tree') || id.endsWith('_statue')) shield += 0.45;
    else if (e[4]?.sh) shield += 0.55;
  }
  if (selfEntry?.[4]?.sh) shield += 0.50 + (selfEntry[4]?.sk?.w === 1 ? 0.35 : 0);
  return Math.max(0, Math.min(0.92, Math.round(shield * 1000) / 1000));
}

export function negativeRadiationAt(park, wx, wz, runtime = {}) {
  const scenery = park?.scenery || [];
  let staffPenalty = 0, wastePenalty = 0, litterPenalty = 0, shieldSum = 0, shieldCount = 0;
  const seenDirty = new Set();
  const hitDirty = (fx, fz, selfEntry = null) => {
    const d = Math.hypot(wx - fx, wz - fz);
    if (d >= 7) return;
    const s = sceneryShieldAt(park, fx, fz, wx, wz, selfEntry);
    wastePenalty += -12 * (1 - d / 7) * (1 - s * 0.6);
    shieldSum += s; shieldCount++;
  };
  for (const e of scenery) {
    if (e[0] !== 'sv_staffroom') continue;
    const d = Math.hypot(wx - e[1], wz - e[2]);
    if (d >= 10) continue;
    const s = sceneryShieldAt(park, e[1], e[2], wx, wz, e);
    staffPenalty += -25 * (1 - d / 10) * (1 - s);
    shieldSum += s; shieldCount++;
  }
  for (const df of Array.isArray(runtime?.dirtyFacilities) ? runtime.dirtyFacilities : []) {
    if (Number.isInteger(df) && scenery[df]) { seenDirty.add(df); hitDirty(scenery[df][1], scenery[df][2], scenery[df]); continue; }
    const idx = Number.isInteger(df?.idx) ? df.idx : -1;
    if (idx >= 0 && scenery[idx]) seenDirty.add(idx);
    const fx = df?.x ?? df?.[1], fz = df?.z ?? df?.[2];
    if (Number.isFinite(fx) && Number.isFinite(fz)) hitDirty(fx, fz, idx >= 0 ? scenery[idx] : null);
  }
  const rd = park?.ops?.restroomDirty;
  for (let i = 0; i < scenery.length; i++) {
    if (seenDirty.has(i)) continue;
    const e = scenery[i];
    if (e[0] !== 'sv_toilet' && e[0] !== 'sv_bin') continue;
    const dirty = (e[0] === 'sv_toilet' && (rd === true || rd?.[i] || rd?.[e[0]]))
      || Boolean(rd && typeof rd === 'object' && rd[i]) || (Number(runtime?.shopStats?.[i]?.dirt) >= 65);
    if (dirty) { seenDirty.add(i); hitDirty(e[1], e[2], e); }
  }
  for (const lit of Array.isArray(runtime?.litter) ? runtime.litter : []) {
    const lx = lit?.x ?? lit?.[0], lz = lit?.z ?? lit?.[1];
    if (!Number.isFinite(lx) || !Number.isFinite(lz)) continue;
    const d = Math.hypot(wx - lx, wz - lz);
    if (d < 6) litterPenalty += -18 * (1 - d / 6);
  }
  const dmg = park?.ops?.damagedScenery || runtime?.damagedScenery;
  if (dmg && typeof dmg === 'object') {
    const scUid = (e) => (Array.isArray(e) && e[0] ? `sc_${e[0]}_${Math.round((Number(e[1]) || 0) * 10)}_${Math.round((Number(e[2]) || 0) * 10)}` : '');
    for (let i = 0; i < scenery.length; i++) {
      const e = scenery[i];
      if (!e || (!dmg[scUid(e)] && !dmg[i])) continue;
      const d = Math.hypot(wx - e[1], wz - e[2]);
      if (d >= 7) continue;
      const s = sceneryShieldAt(park, e[1], e[2], wx, wz, e);
      wastePenalty += -14 * (1 - d / 7) * (1 - s * 0.5);
      shieldSum += s; shieldCount++;
    }
  }
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    total: r2(staffPenalty + wastePenalty + litterPenalty),
    staffPenalty: r2(staffPenalty), wastePenalty: r2(wastePenalty), litterPenalty: r2(litterPenalty),
    shieldAvg: shieldCount ? Math.round((shieldSum / shieldCount) * 1000) / 1000 : 0,
  };
}

export function prestige(park, rideId, tracks = {}) {
  const near = sceneryAround(park, rideId, tracks);
  const seen = {}, theme = {};
  let raw = 0, light = 0;
  for (const e of near) {
    seen[e.def.id] = (seen[e.def.id] || 0) + 1;
    raw += e.def.V * (e.q <= QUEUE_NEAR ? 1.25 : 1) * repeatWeight(seen[e.def.id]);
    if (e.def.kind === 'light') light += e.def.V;
    if (e.def.theme !== 'facility') { const t = (theme[e.def.theme] ||= { kinds: new Set(), pieces: 0 }); t.kinds.add(e.def.id); t.pieces++; }
  }
  let bonus = 0, top = null;
  for (const [id, t] of Object.entries(theme)) {
    const b = RESONANCE.filter((r) => t.kinds.size >= r.kinds && (!r.pieces || t.pieces >= r.pieces)).reduce((m, r) => Math.max(m, r.bonus), 0);
    if (b > bonus || (b === bonus && b > 0 && t.pieces > (theme[top]?.pieces || 0))) { bonus = b; top = id; }
  }
  const count = (kind, within = PRESTIGE_R) => near.filter((e) => e.def.kind === kind && e.d <= within).length;
  const body = rideBody(rideId, tracks, park);
  const center = body.points[0] || body.queue || [0, 0];
  const neg = negativeRadiationAt(park, center[0], center[1]);
  const negPenalty = Math.round(Math.abs(neg.total));
  const score = Math.max(0, Math.round(raw * (1 + bonus)) - negPenalty);
  const queueRating = Math.min(100, Math.round(score / 1.8 + count('canopy', 8) * 18 + count('music', 12) * 15));
  return {
    score, raw: Math.round(raw), bonus, theme: top, full: bonus >= 0.35, light, queueRating, negPenalty,
    music: count('music'), booth: count('booth', 12), bench: count('bench', 15), canopy: count('canopy', 8), pieces: near.length,
  };
}

// —— 《游乐园之星》设施运转序列档位、自定义涂装光效、海湾动态天象、EFN 三维刺激度、P/35 黄金定价与生命周期 ——
export const RIDE_SEQUENCES = Object.freeze([
  Object.freeze({ id: 'gentle', name: '舒缓童话档', eMult: 0.88, fMult: 0.72, nMult: 0.45, prestigeAdd: -40, wearMult: 0.6, speedMult: 0.72, desc: '降速减圈，适合怕高怕晕的游客，机械磨损减少 40%。' }),
  Object.freeze({ id: 'standard', name: '标准嘉年华档', eMult: 1.0, fMult: 1.0, nMult: 1.0, prestigeAdd: 0, wearMult: 1.0, speedMult: 1.0, desc: '标准运转节奏，兼顾刺激度与舒适度。' }),
  Object.freeze({ id: 'turbo', name: '极限狂飙档', eMult: 1.28, fMult: 1.32, nMult: 1.65, prestigeAdd: 180, wearMult: 1.5, speedMult: 1.52, desc: '加长旋转与冲刺圈数，声望 +180、票价上限更高，但易引发游客眩晕与机械磨损。' }),
]);
export const sequenceOf = (id) => RIDE_SEQUENCES.find((s) => s.id === id) || RIDE_SEQUENCES[1];

export const RIDE_LIVERIES = Object.freeze([
  Object.freeze({ id: 'default', name: '🌸 初星蜜糖原色', color: '#ff8fb1', ring: '#ffd46a', wonderAdd: 0, cozyAdd: 0, prestigeAdd: 0 }),
  Object.freeze({ id: 'crystal', name: '💎 极光冰晶蓝', color: '#7cc8ff', ring: '#b8f2ff', wonderAdd: 4, cozyAdd: 8, prestigeAdd: 90 }),
  Object.freeze({ id: 'royal', name: '👑 皇家曜金魅影', color: '#b48ae0', ring: '#ffcc44', wonderAdd: 6, cozyAdd: 4, prestigeAdd: 150 }),
  Object.freeze({ id: 'neon', name: '🌈 赛博霓虹幻彩', color: '#ff5ec4', ring: '#4df0c8', wonderAdd: 10, cozyAdd: 2, prestigeAdd: 130 }),
]);
export const liveryOf = (id) => RIDE_LIVERIES.find((l) => l.id === id) || RIDE_LIVERIES[0];

export const PARK_WEATHERS = Object.freeze([
  Object.freeze({ id: 'sunny', name: '☀️ 晴空碧海', icon: '☀️', sky: '#a9def5', fog: '#a9def5', thirstMult: 1.0, moodRate: 0, prestigeAdd: 0, desc: '碧海蓝天，全园标准运营。' }),
  Object.freeze({ id: 'rainbow', name: '🌈 彩虹糖霜微雨', icon: '🌈', sky: '#b8e4fa', fog: '#d4ecff', thirstMult: 0.9, moodRate: 0.12, prestigeAdd: 140, desc: '跨海双彩虹横贯海湾，全园设施声望 +140，游客持续加心情！' }),
  Object.freeze({ id: 'heatwave', name: '🔥 盛夏热带骄阳', icon: '🔥', sky: '#9ce0ff', fog: '#fff0d4', thirstMult: 2.2, moodRate: 0, prestigeAdd: 80, desc: '骄阳似火，游客口渴速度 ×2.2，冷饮铺与水上项目客流暴增！' }),
  Object.freeze({ id: 'aurora', name: '🌌 极光流星幻夜', icon: '🌌', sky: '#243268', fog: '#2e3c78', thirstMult: 1.0, moodRate: 0.18, prestigeAdd: 220, desc: '天际浮现流动极光帷幕与流星雨，全园声望 +220，高空刺激度拉满！' }),
  Object.freeze({ id: 'sakura', name: '🌸 星梦花吹雪', icon: '🌸', sky: '#ffddee', fog: '#ffeaf4', thirstMult: 1.0, moodRate: 0.15, prestigeAdd: 160, desc: '漫天粉金花瓣随海风飞舞，童话氛围拉满，全园声望 +160！' }),
]);
export const weatherOf = (id) => PARK_WEATHERS.find((w) => w.id === id) || PARK_WEATHERS[0];

export const RIDE_AGE_STAGES = Object.freeze({
  new: Object.freeze({ id: 'new', name: '🆕 新落成', mult: 1.25 }),
  operating: Object.freeze({ id: 'operating', name: '⚙️ 稳定运营', mult: 1.0 }),
  aging: Object.freeze({ id: 'aging', name: '🕰️ 岁月磨损', mult: 0.70 }),
  classic: Object.freeze({ id: 'classic', name: '👑 传世经典', mult: 1.20 }),
});

const RIDE_TIMING = Object.freeze({
  carousel: [9, 6], balloon: [7, 4], teacup: [8, 4], pirate: [11, 6], swan: [11, 4],
  ferris: [15, 6], swing: [12, 6], flume: [14, 4], bumper: [9, 4], coaster: [13, 6],
});

// —— 三维评级 + EFN 刺激指数 ——
// 固定设施的刺激感与玩法自带的欢笑写死；自建轨道按实际落差、交叉、特效轨段与真实力学算。
export const RIDE_BASE = Object.freeze({
  carousel: { wonder: 30, joy: 15, e: 4.2, f: 1.4, n: 1.1, prestige: 320 },
  balloon: { wonder: 25, joy: 20, e: 4.5, f: 1.2, n: 0.6, prestige: 300 },
  teacup: { wonder: 40, joy: 20, e: 5.4, f: 2.6, n: 4.2, prestige: 420 },
  pirate: { wonder: 65, joy: 10, e: 6.4, f: 4.8, n: 3.8, prestige: 520 },
  swan: { wonder: 42, joy: 22, e: 4.8, f: 1.6, n: 1.2, prestige: 460 },
  ferris: { wonder: 55, joy: 5, e: 5.2, f: 2.8, n: 1.4, prestige: 540 },
  swing: { wonder: 68, joy: 18, e: 6.8, f: 4.6, n: 4.5, prestige: 620 },
  flume: { wonder: 20, joy: 5, e: 6.5, f: 3.9, n: 2.4, prestige: 640 },
  bumper: { wonder: 56, joy: 26, e: 6.2, f: 2.9, n: 2.8, prestige: 600 },
  coaster: { wonder: 20, joy: 0, e: 7.6, f: 5.4, n: 3.6, prestige: 760 },
});
const cap = (n) => Math.max(0, Math.min(100, Math.round(n)));
const round1 = (n) => Math.max(0.5, Math.min(9.9, Math.round(n * 10) / 10));
// 绑定到这条轨道的机关数（N_trigger）。
export const boundTriggers = (park, kind) => (park.scenery || []).filter((e) => isTrigger(e[0]) && e[4]?.k === kind).length;
export function rideRating(park, rideId, tracks = {}, stats = null) {
  const base = RIDE_BASE[rideId] || { wonder: 30, joy: 15, e: 4.5, f: 2.0, n: 1.5, prestige: 350 }, p = prestige(park, rideId, tracks);
  let s = stats;
  if (!s) {
    if ((rideId === 'coaster' || rideId === 'flume') && park?.tracks?.[rideId]?.nodes) {
      const otherKind = rideId === 'coaster' ? 'flume' : 'coaster';
      s = trackStats(rideId, park.tracks[rideId].nodes, Array.isArray(tracks?.[otherKind]) ? tracks[otherKind] : [], park.scenery);
    } else {
      s = { drop: 0, crossings: 0, special: 0, splash: 0 };
    }
  }
  const allLinks = synergies(park, tracks);
  const links = allLinks.filter((x) => x.active && (x.ride === rideId || x.id === 'kitchen'));
  const bonus = (key) => links.reduce((n, x) => n + (x.bonus[key] || 0), 0);
  const ops = park?.ops || {};
  const liv = liveryOf(ops.liveries?.[rideId]);
  const weather = weatherOf(ops.weather);
  const wonder = cap(base.wonder + 1.8 * s.drop + 8 * s.crossings + 12 * s.special + 0.05 * p.light + liv.wonderAdd);
  const joy = cap(25 + base.joy + 6 * s.splash + 10 * Math.min(3, boundTriggers(park, rideId)) + 15 * Math.min(2, p.music) + 8 * Math.min(3, p.booth) + bonus('joy'));
  const cozy = cap(30 + 0.08 * p.score + 10 * Math.min(2, p.canopy) + 8 * Math.min(3, p.bench) + 12 + bonus('cozy') + liv.cozyAdd);
  const avg = (wonder + joy + cozy) / 3;
  const star = avg >= 85 ? 5 : avg >= 70 ? 4 : avg >= 55 ? 3 : avg >= 40 ? 2 : 1;

  // 《游乐园之星》EFN 指标、真轨道物理刺激与过载惩罚、真 U 型生命周期、镇长认证光环与 P/35 黄金票价
  const seq = sequenceOf(ops.sequences?.[rideId]);
  const physE = s.maxVerticalG !== undefined ? (s.nearMissCount || 0) * 0.18 + (s.airtimeCount || 0) * 0.12 : 0;
  const efn = {
    excitement: round1((base.e + s.drop * 0.06 + s.special * 0.25 + p.score * 0.004 + (liv.id === 'neon' ? 0.35 : 0) + physE) * seq.eMult),
    fear: round1((base.f + s.drop * 0.07 + s.crossings * 0.2) * seq.fMult),
    nausea: round1((base.n + s.special * 0.15) * seq.nMult),
  };
  if (s.gForceExceeded) {
    efn.fear = round1(efn.fear + 1.8);
    efn.nausea = round1(efn.nausea + 2.2);
  }
  const wear = Math.max(0, Math.min(100, Number(ops.wear?.[rideId]) || 0));
  const reliability = Math.round(100 - wear);
  const plays = (park?.plays?.[rideId] || 0) + Math.floor(wear / 3.5) + (ops.overhauled?.[rideId] ? 12 : 0);
  const queueScenery = p.queueRating;
  const life = park?.rideLife?.[rideId];
  const ageDays = Math.max(0, Number(life?.ageDays) || 0);
  let ageStage;
  if (life && ageDays > 0) {
    ageStage = ageDays <= 3 ? 'new'
      : ageDays <= 9 ? 'operating'
      : ageDays <= 17 ? 'aging'
      : (reliability >= 70 ? 'classic' : 'aging');
  } else {
    ageStage = (plays >= 10 && queueScenery >= 50 && reliability >= 75) || ops.overhauled?.[rideId]
      ? 'classic'
      : plays >= 8 && reliability < 70 ? 'aging' : plays <= 2 ? 'new' : 'operating';
  }
  const ageDef = RIDE_AGE_STAGES[ageStage];
  const certBonus = Math.max(0, Number(life?.prestigeBonus) || 0);
  const townBuffMult = +(1 + certBonus / 100).toFixed(2);
  const queuePrestige = queueScenery >= 100 ? 300 : queueScenery * 2.4;
  const kitchenPrestige = links.some((x) => x.id === 'kitchen') ? 110 : 0;
  const prestigePoints = Math.max(120, Math.round(
    ((base.prestige || 350) + efn.excitement * 42 + seq.prestigeAdd + queuePrestige + liv.prestigeAdd + weather.prestigeAdd + kitchenPrestige)
    * ageDef.mult * townBuffMult * (reliability < 40 ? 0.65 : 1) * (s.gForceExceeded ? 0.72 : 1)
  ));
  const goldenPrice = Math.max(8, Math.round(prestigePoints / 35));
  const customPrice = Number(ops.prices?.[rideId]);
  const ticketPrice = Number.isSafeInteger(customPrice) && customPrice > 0 ? customPrice : goldenPrice;
  const priorityPass = Boolean(ops.fastPass?.[rideId]);
  const [defSec, capacity] = RIDE_TIMING[rideId] || [10, 4];
  const baseSec = s.duration > 0 ? Math.max(8, Math.min(24, s.duration * 0.55)) : defSec;
  const seqDurMult = seq.id === 'gentle' ? 0.8 : seq.id === 'turbo' ? 1.35 : 1.0;
  const cycleDurationSec = +(baseSec * seqDurMult).toFixed(1);
  const throughputPerMin = +((60 / cycleDurationSec) * capacity).toFixed(1);

  return {
    wonder, joy, cozy, avg: Math.round(avg), star,
    mult: Math.min(2.5, Math.round(([1, 1, 1, 1.4, 1.8, 2.5][star] + bonus('mult') + (ageStage === 'classic' ? 0.2 : 0)) * 10) / 10),
    prestige: p, links, negPenalty: p.negPenalty || 0,
    efn, queueScenery, prestigePoints, goldenPrice, ticketPrice,
    sequence: seq.id, sequenceName: seq.name, speedMult: seq.speedMult,
    livery: liv.id, liveryName: liv.name,
    priorityPass, reliability, ageStage, ageName: ageDef.name,
    ageDays, mayorCert: certBonus > 0, mayorCertBonus: certBonus, townBuffMult,
    cycleDurationSec, capacity, throughputPerMin,
    nearMissCount: s.nearMissCount || 0, gForceExceeded: Boolean(s.gForceExceeded),
  };
}

// —— 黄金动线连携：互补的东西摆在 12 米内，地面亮起金色连携线 ——
// 每条连携给出要连线的点（设施入口 → 各个成员），以及生效后对设施评级的加成。
export const SYNERGY_R = 12;
export const SYNERGIES = Object.freeze([
  { id: 'thirst', name: '畅爽解渴连携', rides: ['pirate', 'coaster', 'swing'], need: [['fc_lemon', 'sh_boba', 'sh_icecream']], effect: '下车的游客顺手买柠檬水或波霸奶茶，欢笑 +8', bonus: { joy: 8 } },
  { id: 'romance', name: '浪漫留念连携', rides: ['ferris', 'carousel', 'swan'], need: [['fc_balloon', 'sh_souvenir'], ['fc_bench']], effect: '坐下看海的游客飘起粉红爱心，治愈 +10', bonus: { cozy: 10 } },
  { id: 'splash', name: '清凉水花连携', rides: ['flume', 'bumper'], need: [['tr_bubble']], theme: { mermaid: 6 }, radius: PRESTIGE_R, effect: '路过的游客驻足鼓掌，欢笑 +20', bonus: { joy: 20 } },
  { id: 'carnival', name: '嘉年华街区连携', rides: ['balloon', 'teacup'], need: [['fc_cotton', 'sh_burger', 'sh_takoyaki'], ['fc_lemon', 'sh_boba'], ['mc_arch', 'mm_arch', 'sk_arch', 'pr_arch']], effect: '黄金游艺美食街，奖券倍率 +0.3', bonus: { mult: 0.3 } },
]);
export function synergies(park, tracks = {}) {
  const out = [];
  for (const def of SYNERGIES) for (const ride of def.rides) {
    const r = def.radius || SYNERGY_R, near = sceneryAround(park, ride, tracks, r), body = rideBody(ride, tracks, park);
    if (!body.points.length) continue;
    const members = def.need.map((ids) => near.filter((e) => ids.includes(e.def.id)).sort((a, b) => a.d - b.d)[0] || null);
    const themeOk = Object.entries(def.theme || {}).every(([t, n]) => near.filter((e) => e.def.theme === t).length >= n);
    const active = members.every(Boolean) && themeOk;
    out.push({ id: def.id, name: def.name, ride, effect: def.effect, bonus: def.bonus, active, have: members.filter(Boolean).length + (themeOk && def.theme ? 1 : 0), want: def.need.length + (def.theme ? 1 : 0),
      from: body.queue, to: members.filter(Boolean).map((e) => [e.x, e.z]) });
  }
  const sweetStallIds = ['sh_boba', 'sh_icecream', 'sh_burger', 'sh_takoyaki', 'fc_cotton', 'fc_lemon'];
  const sweetStalls = (park?.scenery || []).filter(([id]) => sweetStallIds.includes(id));
  const supply = Math.max(0, Number(park?.ops?.kitchenSupply) || 0);
  const hasStall = sweetStalls.length > 0, hasSupply = supply > 0;
  out.push({
    id: 'kitchen',
    name: '厨神甜品直送连携',
    ride: 'teacup',
    effect: `小镇厨房冷链直达园区摊位（余 ${supply} 份），全园设施欢笑 +6、治愈 +6、声望 +110，商铺营收 +35%`,
    bonus: { joy: 6, cozy: 6 },
    active: hasStall && hasSupply,
    have: (hasStall ? 1 : 0) + (hasSupply ? 1 : 0),
    want: 2,
    from: [0, 20],
    to: sweetStalls.slice(0, 3).map(([, sx, sz]) => [sx, sz]),
  });
  return out;
}
