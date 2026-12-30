// 奇妙料理屋 · 10 关关卡表（胡闹厨房式：每关换一个厨房机关或工序难点）。纯数据，游戏、店铺面板与测试共用。
// 关卡进度沿用通用的 S.shops.bistro.stage / stars（不新增存档字段）；第 11、12 关复用第 10 关“宴席返场”。
//
// 字段：
//  theme    厨房主题（terrace 露台 / windmill 风车中岛 / harbor 渔港甲板 / magic 传送带工坊）
//  recipes  本关菜单（热菜 id；cold 冷拼、sauce 淋酱另列）
//  pace     出单间隔倍率（越小越快）；party 双人桌概率；plates 开局净盘数
//  gate     传菜口闸门生效（关闭时不能上菜，不论是否进阶）
//  fire     焦锅会起火并蔓延到邻锅，需要按“清锅”两次（先灭火再清理）
//  surge    渔港浪涌：浪涌时切配变慢
//  divided  分隔厨房：双人时 P1 只能在左半边、P2 只能在右半边，食材只能抛过中线
//  boss     宴席：每张订单都是两道菜的宴席桌
export const BISTRO_LEVELS = [
  { n: 1, name: '开张学徒', theme: 'terrace', recipes: ['tomato_soup'], cold: true, sauce: false, pace: 1.35, party: 0, plates: 3,
    line: '只有番茄浓汤和田园冷拼：取料→切配→下锅→装盘→上菜，先把流程走顺。' },
  { n: 2, name: '双灶接力', theme: 'terrace', recipes: ['tomato_soup', 'steak_plate'], cold: true, sauce: false, pace: 1.2, party: 0.18, plates: 3,
    line: '两口锅同时开工；偶尔来双人桌，两道菜要在 8 秒内先后上齐。' },
  { n: 3, name: '淋酱时刻', theme: 'terrace', recipes: ['tomato_soup', 'steak_plate'], cold: true, sauce: true, pace: 1.15, party: 0.2, plates: 3,
    line: '新菜酱香炙肉：装盘后趁热淋酱才值钱，别忘了按 K。' },
  { n: 4, name: '风车中岛', theme: 'windmill', recipes: ['tomato_soup', 'steak_plate', 'shrimp_bisque'], cold: true, sauce: true, pace: 1.1, party: 0.22, plates: 3,
    line: '中岛每 6 秒转一次，切配与烹饪轮流加速，跟着节奏分工。' },
  { n: 5, name: '传菜口闸门', theme: 'terrace', recipes: ['tomato_soup', 'steak_plate', 'shrimp_bisque'], cold: true, sauce: true, pace: 1.05, party: 0.25, plates: 3, gate: true,
    line: '传菜口每 9 秒只开 4.5 秒，关门时上不了菜；把菜备好等开门一口气送出。' },
  { n: 6, name: '渔港浪涌', theme: 'harbor', recipes: ['tomato_soup', 'shrimp_bisque', 'surf_turf'], cold: true, sauce: false, pace: 1.0, party: 0.25, plates: 3, surge: true,
    line: '甲板会晃：浪涌时切配变慢，平稳时抛投 +4 分，抓住平稳窗口。' },
  { n: 7, name: '起火厨房', theme: 'terrace', recipes: ['tomato_soup', 'steak_plate', 'surf_turf'], cold: false, sauce: true, pace: 1.0, party: 0.28, plates: 3, fire: true,
    line: '焦锅放着不管会起火，还会烧到隔壁锅；先灭火再清锅，看火的人别离开。' },
  { n: 8, name: '传送带工坊', theme: 'magic', recipes: ['tomato_soup', 'steak_plate', 'shrimp_bisque', 'surf_turf'], cold: true, sauce: true, pace: 0.92, party: 0.3, plates: 2,
    line: '传送带自动切配、热菜保温更久，但只有 2 只净盘：洗碗跟不上就全线卡住。' },
  { n: 9, name: '分隔厨房', theme: 'terrace', recipes: ['tomato_soup', 'steak_plate', 'shrimp_bisque', 'surf_turf'], cold: true, sauce: true, pace: 0.9, party: 0.3, plates: 3, divided: true,
    line: '中线隔开左右两半：双人时 P1 管左边取料切配、P2 管右边看火上菜，食材只能抛过去。' },
  { n: 10, name: '主厨宴席', theme: 'windmill', recipes: ['tomato_soup', 'steak_plate', 'shrimp_bisque', 'surf_turf'], cold: false, sauce: true, pace: 0.85, party: 1, plates: 3, gate: true, fire: true, boss: true,
    line: '最终宴席：每张都是两道菜的宴席桌，闸门与起火同时在，全队配合才能三星。' },
];

export function bistroLevel(stage, endless = false) {
  if (endless || !stage) return null;
  const n = Math.max(1, Math.min(10, Math.round(stage)));
  const lv = BISTRO_LEVELS[n - 1];
  return stage > 10 ? { ...lv, name: '宴席返场', encore: true, pace: lv.pace * 0.92 } : lv;
}

export function bistroLevelLine(stage) {
  const lv = bistroLevel(stage);
  return lv ? `${lv.name}：${lv.line}` : '';
}

// ——— PlateUp! 特许经营传承卡（跨局黄金传承 Perk）与闪送外卖专单 ———
const BISTRO_FRANCHISE_PERK_LIST = Object.freeze([
  Object.freeze({ id: 'golden_menu', name: '📜传世金箔菜单', tipMult: 1.25, desc: '全菜品基础小费+25%' }),
  Object.freeze({ id: 'auto_busser', name: '🤖发条清台管家', cleanSpeedMult: 1.5, desc: '餐桌清理与翻台速度+50%' }),
  Object.freeze({ id: 'vip_red_carpet', name: 'Carpet红毯迎宾道', patienceMult: 1.3, desc: '食客耐心上限+30%' }),
]);
const BISTRO_FRANCHISE_PERKS = {
  golden_menu: BISTRO_FRANCHISE_PERK_LIST[0],
  auto_busser: BISTRO_FRANCHISE_PERK_LIST[1],
  vip_red_carpet: BISTRO_FRANCHISE_PERK_LIST[2],
};
Object.defineProperties(BISTRO_FRANCHISE_PERKS, {
  length: { value: BISTRO_FRANCHISE_PERK_LIST.length, enumerable: false },
  0: { value: BISTRO_FRANCHISE_PERK_LIST[0], enumerable: false },
  1: { value: BISTRO_FRANCHISE_PERK_LIST[1], enumerable: false },
  2: { value: BISTRO_FRANCHISE_PERK_LIST[2], enumerable: false },
  find: { value: (fn) => BISTRO_FRANCHISE_PERK_LIST.find(fn), enumerable: false },
  map: { value: (fn) => BISTRO_FRANCHISE_PERK_LIST.map(fn), enumerable: false },
  filter: { value: (fn) => BISTRO_FRANCHISE_PERK_LIST.filter(fn), enumerable: false },
  forEach: { value: (fn) => BISTRO_FRANCHISE_PERK_LIST.forEach(fn), enumerable: false },
  some: { value: (fn) => BISTRO_FRANCHISE_PERK_LIST.some(fn), enumerable: false },
  every: { value: (fn) => BISTRO_FRANCHISE_PERK_LIST.every(fn), enumerable: false },
  [Symbol.iterator]: { value: () => BISTRO_FRANCHISE_PERK_LIST[Symbol.iterator](), enumerable: false },
});
Object.freeze(BISTRO_FRANCHISE_PERKS);

const BISTRO_GUEST_PROFILES = Object.freeze([
  Object.freeze({ id: 'momo_detective', title: '🐾大喵美食侦探', tipBonus: 10, bonusCoins: 6 }),
  Object.freeze({ id: 'nonoy_florist', title: '🌸花店诺诺伊外带', tipBonus: 8, bonusCoins: 5 }),
  Object.freeze({ id: 'tailor_night', title: '🧵裁缝铺夜班加餐', tipBonus: 12, bonusCoins: 7 }),
  Object.freeze({ id: 'dye_artisan', title: '🎨染坊调色师便当', tipBonus: 9, bonusCoins: 5 }),
]);

function activateFranchisePerk(state, perkId) {
  if (!state || typeof state !== 'object') return null;
  const resolvedId = typeof perkId === 'object' && perkId ? perkId.id : perkId;
  const perk = BISTRO_FRANCHISE_PERKS[resolvedId] || BISTRO_FRANCHISE_PERK_LIST.find((p) => p.id === resolvedId);
  if (!perk) return null;
  if (!Array.isArray(state.activeFranchisePerks)) state.activeFranchisePerks = [];
  const alreadyActive = state.activeFranchisePerks.includes(perk.id);
  if (!alreadyActive) state.activeFranchisePerks.push(perk.id);
  state.franchiseMods = state.franchiseMods || { tipMult: 1, cleanSpeedMult: 1, patienceMult: 1 };
  if (perk.tipMult) {
    state.tipMult = perk.tipMult;
    state.franchiseMods.tipMult = perk.tipMult;
    if (state.rogueliteMods && !alreadyActive) {
      state.rogueliteMods.revenueMul = +((state.rogueliteMods.revenueMul || 1) * perk.tipMult).toFixed(4);
    }
  }
  if (perk.cleanSpeedMult) {
    state.cleanSpeedMult = perk.cleanSpeedMult;
    state.franchiseMods.cleanSpeedMult = perk.cleanSpeedMult;
    if (state.rogueliteMods) state.rogueliteMods.cleanSpeedMult = perk.cleanSpeedMult;
  }
  if (perk.patienceMult) {
    state.patienceMult = perk.patienceMult;
    state.franchiseMods.patienceMult = perk.patienceMult;
    if (state.rogueliteMods) {
      state.rogueliteMods.patienceMult = perk.patienceMult;
      if (!alreadyActive) {
        state.rogueliteMods.patienceDecay = +((state.rogueliteMods.patienceDecay || 1) / perk.patienceMult).toFixed(4);
      }
    }
    if (Array.isArray(state.orders) && !alreadyActive) {
      for (const ord of state.orders) {
        if (ord && typeof ord.max === 'number') {
          ord.max = +(ord.max * perk.patienceMult).toFixed(2);
          ord.patience = +(Math.min(ord.max, (ord.patience || ord.max) * perk.patienceMult)).toFixed(2);
        }
      }
    }
  }
  state.renderStations?.();
  return {
    ...perk,
    active: true,
    activeFranchisePerks: state.activeFranchisePerks,
    tipMult: state.tipMult || state.franchiseMods.tipMult || 1,
    cleanSpeedMult: state.cleanSpeedMult || state.franchiseMods.cleanSpeedMult || 1,
    patienceMult: state.patienceMult || state.franchiseMods.patienceMult || 1,
  };
}

function spawnDeliveryOrder(state, dishId = 'tomato_soup', opts = {}) {
  const resolvedDish = typeof dishId === 'object' ? dishId?.id : dishId;
  if (!state?.playing || state.deliveryOrder?.status === 'active' || !state.recipes?.some(r => r.id === resolvedDish)) return null;
  const seq = (state._deliverySeq = (state._deliverySeq || 0) + 1);
  const order = {
    id: `delivery_${seq}`,
    orderId: `delivery_${seq}`,
    kind: 'delivery',
    label: '🛵闪送急单',
    name: '🛵闪送急单',
    guestTitle: opts?.guestTitle || '🛵大喵闪送急单',
    bellConverted: !!opts?.bellConverted,
    dishId: String(resolvedDish),
    rewardCoins: 35,
    bonusScore: 20,
    timeLimit: 18,
    left: 18,
    remaining: 18,
    status: 'active',
    completed: false,
    expired: false,
  };
  if (!Array.isArray(state.deliveryOrders)) state.deliveryOrders = [];
  state.deliveryOrders.push(order);
  state.deliveryOrder = order;
  state.renderStations?.();
  return order;
}

function completeDeliveryOrder(state, orderId, dish) {
  const order = state?.deliveryOrder;
  const targetId = typeof orderId === 'object' ? orderId?.id : orderId;
  if (!state?.playing || !order || order.id !== targetId || order.status !== 'active'
    || order !== state.deliveryOrders?.at(-1) || order.completed || order.expired || !(order.left > 0)) return null;
  // 只用当前票据和装盘台上的那份实物交付，旧单号、空盘和同名乱炖均不能领钱。
  const index = state.platedDishes?.indexOf(dish) ?? -1;
  if (index < 0 || dish?.recipe?.id !== order.dishId || !state.recipes.includes(dish.recipe)) return null;
  state.platedDishes.splice(index, 1);
  order.completed = true;
  order.status = 'completed';
  const now = Number.isFinite(state.elapsed) ? state.elapsed : 0;
  const within = (state.cartComboT || 0) > 0 || (typeof state.lastServeAt === 'number' && state.lastServeAt >= 0 && now - state.lastServeAt <= 6);
  state.cartCombo = within ? (state.cartCombo || 1) + 1 : Math.max(1, state.cartCombo || 1);
  state.maxCartCombo = Math.max(state.maxCartCombo || 0, state.cartCombo);
  state.cartComboT = 6;
  state.lastServeAt = now;
  if (typeof state.addScore === 'function') state.addScore(order.bonusScore);
  else state.score = (state.score || 0) + order.bonusScore;
  state.coins = (state.coins || 0) + order.rewardCoins;
  state.deliveryCoins = (state.deliveryCoins || 0) + order.rewardCoins;
  if (typeof state.kitchenBudget === 'number') state.kitchenBudget += order.rewardCoins;
  state.deliveryCompleted = (state.deliveryCompleted || 0) + 1;
  state.renderStations?.();
  return {
    ok: true,
    completed: true,
    id: order.id,
    orderId: order.orderId,
    dishId: order.dishId,
    label: order.label,
    rewardCoins: order.rewardCoins,
    bonusScore: order.bonusScore,
    cartCombo: state.cartCombo,
    order,
  };
}

BISTRO_LEVELS.guestProfiles = BISTRO_GUEST_PROFILES;
BISTRO_LEVELS.franchisePerks = BISTRO_FRANCHISE_PERKS;
BISTRO_LEVELS.activateFranchisePerk = activateFranchisePerk;
BISTRO_LEVELS.spawnDeliveryOrder = spawnDeliveryOrder;
BISTRO_LEVELS.completeDeliveryOrder = completeDeliveryOrder;
bistroLevel.guestProfiles = BISTRO_GUEST_PROFILES;
bistroLevel.franchisePerks = BISTRO_FRANCHISE_PERKS;
bistroLevel.activateFranchisePerk = activateFranchisePerk;
bistroLevel.spawnDeliveryOrder = spawnDeliveryOrder;
bistroLevel.completeDeliveryOrder = completeDeliveryOrder;

// ——— 每关地图（参考胡闹厨房：每关一张不同的厨房，动线、隔断与机关都不同）———
// 坐标是场景世界坐标（x 向右、z 向镜头），台面都朝 +z 摆放；dir: 'row' 横放 / 'col' 竖放（贴东西墙）。
// 站位（角色操作该工位时站的位置）由台面位置推出；blocks 为不可通行区域（台面会自动加入）。
// extras：divider 隔断墙、water 水道、plank 会移动的跳板（盖住水道的一段可走）、belt 传送带、portal 传送门对。
export const BISTRO_CLASSIC_MAP = Object.freeze({
  id: 'classic', name: '经典厨房',
  crates: { x: -6.2, z: -1.5, dir: 'col' }, chop: { x: -3.1, z: -4.8 }, stove: { x: 1.4, z: -4.8 }, pass: { x: 5.6, z: -1.6, dir: 'col' },
  island: { x: 0, z: -1.1, w: 3.2, d: 1.4 }, bounds: [-5.2, 4.8, -3.6, 2.2], extras: [],
});
export const BISTRO_MAPS = Object.freeze({
  1: { id: 'starter', name: '小小学徒厨房', crates: { x: -5.6, z: -2.4, dir: 'col' }, chop: { x: -2.4, z: -4.8 }, stove: { x: 1.2, z: -4.8 }, pass: { x: 4.6, z: -2.0, dir: 'col' },
    island: null, bounds: [-4.6, 3.8, -3.6, 1.6], extras: [] },
  2: { id: 'mirror', name: '对角双站', crates: { x: 5.6, z: -2.2, dir: 'col' }, chop: { x: 2.0, z: -4.8 }, stove: { x: -2.2, z: -4.8 }, pass: { x: -5.6, z: -1.4, dir: 'col' },
    island: { x: 0, z: -1.2, w: 1.6, d: 1.0 }, bounds: [-4.8, 4.8, -3.6, 2.2], extras: [] },
  3: { id: 'lshape', name: 'L 型吧台', crates: { x: -5.8, z: -2.2, dir: 'col' }, chop: { x: -2.6, z: -4.8 }, stove: { x: 1.2, z: -4.8 }, pass: { x: 3.4, z: 0.6, dir: 'row' },
    island: { x: 4.6, z: -2.6, w: 1.2, d: 2.6 }, bounds: [-5.0, 5.2, -3.6, 2.4], extras: [] },
  4: { id: 'windmill', name: '风车中岛', crates: { x: -6.0, z: -2.0, dir: 'col' }, chop: { x: -2.6, z: -4.8 }, stove: { x: 2.6, z: -4.8 }, pass: { x: 5.8, z: -1.6, dir: 'col' },
    island: { x: 0, z: -1.4, w: 3.4, d: 1.4, spin: true }, bounds: [-5.2, 5.0, -3.6, 2.2], extras: [] },
  5: { id: 'corridor', name: '长廊传菜口', crates: { x: -6.0, z: -3.4, dir: 'col' }, chop: { x: -2.4, z: -4.8 }, stove: { x: 1.4, z: -4.8 }, pass: { x: 5.6, z: 0.8, dir: 'col' },
    island: null, bounds: [-5.2, 4.8, -3.6, 2.2],
    extras: [{ kind: 'divider', x: -1.4, z: -1.6, w: 8.6, d: 0.9, look: 'counter' }] },
  6: { id: 'harbor', name: '渔港跳板', crates: { x: -6.0, z: -2.0, dir: 'col' }, chop: { x: 0.4, z: -4.8 }, stove: { x: 3.9, z: -4.8 }, pass: { x: 3.2, z: 0.6, dir: 'row' },
    island: null, bounds: [-5.2, 5.4, -3.6, 2.4],
    extras: [{ kind: 'water', x: -2.4, z: -0.8, w: 1.4, d: 7.6 }, { kind: 'plank', x: -2.4, z: -0.8, w: 1.6, d: 1.3, range: 2.4, speed: 0.7 }] },
  7: { id: 'firepit', name: '中岛灶台', crates: { x: -6.0, z: -2.0, dir: 'col' }, chop: { x: -2.4, z: -4.8 }, stove: { x: 0.6, z: -1.4 }, pass: { x: 5.6, z: -1.8, dir: 'col' },
    island: null, bounds: [-5.2, 4.8, -3.6, 2.2], extras: [{ kind: 'extinguisher', x: 4.2, z: -4.6 }] },
  8: { id: 'belt', name: '传送带工坊', crates: { x: -6.0, z: -3.2, dir: 'col' }, chop: { x: -0.6, z: -4.8 }, stove: { x: 3.4, z: -4.8 }, pass: { x: 5.6, z: 0.4, dir: 'col' },
    island: { x: 1.6, z: -0.6, w: 2.4, d: 1.0 }, bounds: [-5.2, 4.8, -3.6, 2.2],
    extras: [{ kind: 'belt', x0: -5.2, x1: -2.2, z: -3.2 }] },
  9: { id: 'split', name: '中线分隔', crates: { x: -6.0, z: -2.2, dir: 'col' }, chop: { x: -3.0, z: -4.8 }, stove: { x: 2.6, z: -4.8 }, pass: { x: 5.6, z: -1.4, dir: 'col' },
    island: null, bounds: [-5.2, 4.8, -3.6, 2.2],
    extras: [{ kind: 'divider', x: 0, z: -1.6, w: 0.7, d: 7.8, look: 'hedge' }, { kind: 'portal', a: [-1.4, 1.4], b: [1.4, 1.4] }] },
  10: { id: 'banquet', name: '宴会大厅', crates: { x: -6.0, z: -2.6, dir: 'col' }, chop: { x: -3.2, z: -4.8 }, stove: { x: 3.0, z: -4.8 }, pass: { x: 0, z: 0.6, dir: 'row' },
    island: { x: 0, z: -2.0, w: 2.8, d: 1.2, spin: true }, bounds: [-5.2, 5.2, -3.6, 2.4],
    extras: [{ kind: 'divider', x: -3.6, z: -0.6, w: 1.2, d: 1.2, look: 'counter' }, { kind: 'divider', x: 3.6, z: -0.6, w: 1.2, d: 1.2, look: 'counter' }] },
});
export function bistroMap(level) {
  return (level && BISTRO_MAPS[level.n]) || BISTRO_CLASSIC_MAP;
}
// 台面占地（不可通行），带 0.15 余量；col 竖放时长宽对调
const FOOT = { crates: [1.3, 6.1], chop: [3.4, 1.5], stove: [3.8, 1.5], pass: [4.6, 1.6] };
export function stationRect(map, kind) {
  const s = map[kind];
  if (!s) return null;
  let [w, d] = FOOT[kind];
  if (kind === 'crates' && s.dir === 'row') [w, d] = [d, w];
  if (kind === 'pass' && s.dir === 'col') [w, d] = [d, w];
  return { x: s.x, z: s.z, w: w + 0.15, d: d + 0.15 };
}
// 操作站位：站在台面朝外的一侧
export function stationSpot(map, kind) {
  const src = kind === 'prep' ? map.chop : kind === 'cook' ? map.stove : kind === 'crate' ? map.crates : map.pass;
  if (!src) return null;
  const col = (kind === 'crate' && src.dir !== 'row') || ((kind === 'serve' || kind === 'wash') && src.dir === 'col');
  if (col) {
    const side = src.x > 0 ? -1 : 1;
    const dz = kind === 'wash' ? 1.3 : kind === 'serve' ? -0.6 : 0;
    return [src.x + side * 1.35, src.z + dz];
  }
  const dx = kind === 'wash' ? 1.3 : kind === 'serve' ? -0.6 : 0;
  return [src.x + dx, src.z + 1.45];
}

// ——— 每关场景风格（2026-10-29）：配色 + 装饰组合，十关各不相同；纯数据，建模见 js/games/bistro-decor.js ———
// floorA/floorB 地砖两色，wall/trim 墙面与墙裙，counter/top 台面主体与台面边，crate 食材箱木色，stove 灶台，
// pass 出餐窗口，light 主光，deco 装饰组合（bunting 彩旗 / spice 调料架 / neon 霓虹招牌 / stools 高脚凳 / pendant 吊灯 /
// winerack 酒架 / wheat 麦穗 / sacks 面粉袋 / plates 瓷盘墙 / tiles 瓷砖墙 / buoy 救生圈 / rope 缆绳 / hood 排烟罩 /
// lantern 灯笼 / bricks 砖墙 / gears 齿轮 / stars 星星 / flowers 花丛 / trellis 藤架 / chandelier 吊灯 / carpet 红毯 / banner 金色挂旗）
export const BISTRO_STYLES = Object.freeze({
  classic: { name: '经典厨房', floorA: '#fff2e2', floorB: '#f7d8c4', wall: '#ffe8d6', trim: '#ff7657', counter: '#f5e1c8', top: '#d2a67e', crate: '#d2a67e', stove: '#6e5a68', pass: '#fff4e0', passTop: '#ff7657', light: 0xfff5e4, ground: 0xffd8be, deco: ['spice'] },
  1: { name: '奶油红格厨房', floorA: '#fff6ea', floorB: '#f4c9c0', wall: '#fff0e2', trim: '#e9574f', counter: '#fff4e6', top: '#e9574f', crate: '#d9a678', stove: '#7a5c5c', pass: '#fff4e0', passTop: '#e9574f', light: 0xfff6e8, ground: 0xffd9c8, deco: ['bunting', 'spice'] },
  2: { name: '薄荷美式餐车', floorA: '#effaf5', floorB: '#bfe8d8', wall: '#e4f7ef', trim: '#3fb68e', counter: '#ffffff', top: '#3fb68e', crate: '#cfa97f', stove: '#47606b', pass: '#f2fbf7', passTop: '#ff8fb1', light: 0xf2fff8, ground: 0xcdeee0, deco: ['neon', 'stools'] },
  3: { name: '木质小酒馆', floorA: '#e8d2b6', floorB: '#c79c72', wall: '#f3e1c8', trim: '#8a5a3c', counter: '#c99a6a', top: '#7a4b31', crate: '#a8754a', stove: '#4e3d3a', pass: '#e9d3b4', passTop: '#8a5a3c', light: 0xffe6c4, ground: 0xd9b48c, deco: ['pendant', 'winerack'] },
  4: { name: '麦田农舍', floorA: '#fff3d6', floorB: '#f1d58e', wall: '#fff6df', trim: '#d6a13a', counter: '#fbe6b8', top: '#c88a2e', crate: '#c99a5a', stove: '#6b5b4a', pass: '#fff5dc', passTop: '#d6a13a', light: 0xfff2d2, ground: 0xf3dca0, deco: ['wheat', 'sacks'] },
  5: { name: '青花瓷砖厨房', floorA: '#f4f8ff', floorB: '#c9d9f2', wall: '#f7faff', trim: '#3c6fc0', counter: '#ffffff', top: '#3c6fc0', crate: '#cfae86', stove: '#43506a', pass: '#f3f7ff', passTop: '#3c6fc0', light: 0xf4f8ff, ground: 0xd5e2f5, deco: ['tiles', 'plates'] },
  6: { name: '渔港甲板厨房', floorA: '#e9d7b8', floorB: '#cfb084', wall: '#e8f4fb', trim: '#2f5d8a', counter: '#f3eadb', top: '#2f5d8a', crate: '#b98a5a', stove: '#3c4b5c', pass: '#eef6fb', passTop: '#e9574f', light: 0xf0f8ff, ground: 0xcfe3f0, deco: ['buoy', 'rope'] },
  7: { name: '红砖炉火厨房', floorA: '#f1e2d4', floorB: '#d9a58a', wall: '#e8b39a', trim: '#8f3b2e', counter: '#e9d6c4', top: '#8f3b2e', crate: '#b07a52', stove: '#3a2f2f', pass: '#f2e4d6', passTop: '#8f3b2e', light: 0xffd9b0, ground: 0xe9b89a, deco: ['bricks', 'hood', 'lantern'] },
  8: { name: '星梦传送带工坊', floorA: '#efeaff', floorB: '#cfc2f4', wall: '#ece6ff', trim: '#7a5ad6', counter: '#f6f2ff', top: '#7a5ad6', crate: '#b59ad8', stove: '#3f3a62', pass: '#f4f0ff', passTop: '#5fd3c8', light: 0xf1ecff, ground: 0xd6cdf5, deco: ['gears', 'stars'] },
  9: { name: '花园温室厨房', floorA: '#f2fbe9', floorB: '#cfe9b8', wall: '#eef9e6', trim: '#5aa860', counter: '#fbfff6', top: '#5aa860', crate: '#c2a074', stove: '#4f5c4a', pass: '#f5fbef', passTop: '#ff9fbd', light: 0xf6fff0, ground: 0xd6eec4, deco: ['flowers', 'trellis'] },
  10: { name: '金色宴会厨房', floorA: '#fff8ec', floorB: '#e9cf9a', wall: '#fbeede', trim: '#9b2c3a', counter: '#fff6e8', top: '#c99a2e', crate: '#b98a4a', stove: '#3c2a30', pass: '#fff4e4', passTop: '#c99a2e', light: 0xfff0d6, ground: 0xf0d8a8, deco: ['chandelier', 'carpet', 'banner'] },
});
export function bistroStyle(stage, level) {
  return level ? (BISTRO_STYLES[Math.min(10, level.n | 0)] || BISTRO_STYLES.classic) : BISTRO_STYLES.classic;   // 11–12 关宴席返场沿用宴会风格
}

// ——— PlateUp! 式肉鸽三选一抽卡池（四大类：dish 新菜卡 / device 设备卡 / guest 客群卡 / hazard 麻烦加成卡）———
// 为保持模块顶层导出名集合不变，挂载在 BISTRO_LEVELS.rogueliteCards 与 BISTRO_LEVELS.rollDraft 上。
const BISTRO_ROGUELITE_CARDS = Object.freeze([
  Object.freeze({
    id: 'dish_truffle_soup', category: 'dish', name: '松露浓汤新菜', icon: '🍄🍲',
    desc: '本局主打高价松露浓汤，全单料理营收 +20%',
    newDish: Object.freeze({ id: 'truffle_soup', name: '松露浓汤', icon: '🍄🍲', ings: ['meat', 'cheese'], price: 62, craft: 'pot' }),
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1, revenueMul: 1.2, patienceBonus: 0 }),
  }),
  Object.freeze({
    id: 'dish_gold_surf', category: 'dish', name: '金炙海陆盛宴', icon: '🦞🥩',
    desc: '升级海陆盛宴菜单，全单营收 +25%，看火速度 +10%',
    newDish: Object.freeze({ id: 'gold_surf', name: '金炙海陆盛宴', icon: '🦞🥩', ings: ['meat', 'shrimp'], price: 68, craft: 'sauce' }),
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1.1, revenueMul: 1.25, patienceBonus: 0 }),
  }),
  Object.freeze({
    id: 'device_auto_arm', category: 'device', name: '自动切菜臂', icon: '🔪⚙️',
    desc: '加装发条切菜机械臂，切菜速度 +25% 并开启自动切配',
    mods: Object.freeze({ chopSpeed: 1.25, cookSpeed: 1, revenueMul: 1, patienceBonus: 0, autoChop: true }),
  }),
  Object.freeze({
    id: 'device_turbo_sink', category: 'device', name: '涡轮水槽', icon: '🫧⚙️',
    desc: '高压旋转喷淋洗碗，开启自动洗碗且净盘库存 +1',
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1, revenueMul: 1.05, patienceBonus: 0, turboSink: true, extraPlates: 1 }),
  }),
  Object.freeze({
    id: 'device_twin_stove', category: 'device', name: '双温猛火灶', icon: '🔥🍲',
    desc: '双环猛火与防糊温控，烹饪速度 +25% 并启用防糊锅',
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1.25, revenueMul: 1, patienceBonus: 0, smartPot: true }),
  }),
  Object.freeze({
    id: 'guest_group', category: 'guest', name: '欢聚团客潮', icon: '👥🍽️',
    desc: '结伴团客光临，全桌客人耐心 +3秒，订单营收 +20%',
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1, revenueMul: 1.2, patienceBonus: 3 }),
  }),
  Object.freeze({
    id: 'guest_gourmet', category: 'guest', name: '挑剔美食家', icon: '🧐⭐',
    desc: '美食家打赏丰厚，营收 +30%，切菜与烹饪速度 +10%',
    mods: Object.freeze({ chopSpeed: 1.1, cookSpeed: 1.1, revenueMul: 1.3, patienceBonus: -1 }),
  }),
  Object.freeze({
    id: 'guest_rush', category: 'guest', name: '午市急躁客', icon: '⚡🏃',
    desc: '翻台提速，全单营收 +25%，切菜速度 +15%，耐心 -2秒',
    mods: Object.freeze({ chopSpeed: 1.15, cookSpeed: 1, revenueMul: 1.25, patienceBonus: -2 }),
  }),
  Object.freeze({
    id: 'turbo_stove', category: 'device', name: '涡轮增压猛火灶', icon: '🔥⚡',
    desc: '涡轮猛火加速沸腾，灶台烹饪速度 +35% 并启用防糊锅',
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1.35, revenueMul: 1, patienceBonus: 0, smartPot: true }),
  }),
  Object.freeze({
    id: 'auto_chopper', category: 'device', name: '疾速发条切配机', icon: '🔪⚡',
    desc: '双刀高速切配，案板切菜速度 +40% 并开启自动切配',
    mods: Object.freeze({ chopSpeed: 1.4, cookSpeed: 1, revenueMul: 1, patienceBonus: 0, autoChop: true }),
  }),
  Object.freeze({
    id: 'charm_bell', category: 'guest', name: '大喵安抚风铃', icon: '🎐🐾',
    desc: '清脆风铃安抚等餐焦虑，全场客人耐心流失减缓 25%，初始耐心 +3秒',
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1, revenueMul: 1.1, patienceBonus: 3, patienceDecay: 0.75 }),
  }),
  Object.freeze({
    id: 'tip_jar', category: 'guest', name: '星光小费储蓄罐', icon: '🫙🪙',
    desc: '出餐台摆放星光小费罐，每单结算小费与金币提升 +25%',
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1, revenueMul: 1.25, tipBonusCoins: 8, patienceBonus: 0 }),
  }),
  Object.freeze({
    id: 'hazard_compact_stove', category: 'hazard', name: '精简灶台营收+30%', icon: '⚠️💰',
    desc: '高压紧凑动线，全店料理营收 +30%，烹饪速度 +15%',
    mods: Object.freeze({ chopSpeed: 1, cookSpeed: 1.15, revenueMul: 1.3, patienceBonus: 0 }),
  }),
  Object.freeze({
    id: 'hazard_strict_critic', category: 'hazard', name: '严苛巡店督导', icon: '📋🔥',
    desc: '高压严选考核，全店营收 +35%，切菜速度 +15%',
    mods: Object.freeze({ chopSpeed: 1.15, cookSpeed: 1, revenueMul: 1.35, patienceBonus: -1 }),
  }),
]);

function rollBistroDraft(day = 1, seed = 1, takenIds = [], lockedCard = null) {
  const taken = new Set(Array.isArray(takenIds) ? takenIds : []);
  const lockedObj = typeof lockedCard === 'string'
    ? BISTRO_ROGUELITE_CARDS.find((c) => c.id === lockedCard)
    : (lockedCard && typeof lockedCard === 'object' ? lockedCard : null);
  if (lockedObj?.id) taken.delete(lockedObj.id);
  const avail = BISTRO_ROGUELITE_CARDS.filter((c) => !taken.has(c.id));
  const pool = avail.length >= 3 ? avail : [...BISTRO_ROGUELITE_CARDS];
  let h = (Math.imul((Number(day) || 1) * 131 + 17, (Number(seed) || 1) * 97 + 31) ^ 0x5bd1e995) >>> 0;
  if (!h) h = 1;
  const picked = [];
  const usedIdx = new Set();
  const usedCat = new Set();
  if (lockedObj?.id) {
    picked.push(lockedObj);
    usedCat.add(lockedObj.category);
    const lIdx = pool.findIndex((c) => c.id === lockedObj.id);
    if (lIdx >= 0) usedIdx.add(lIdx);
  }
  for (let pass = 0; pass < 2 && picked.length < 3; pass++) {
    for (let k = 0; k < pool.length && picked.length < 3; k++) {
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
      const idx = (h + k) % pool.length;
      if (usedIdx.has(idx)) continue;
      const card = pool[idx];
      if (card.id === lockedObj?.id) continue;
      if (pass === 0 && usedCat.has(card.category)) continue;
      usedIdx.add(idx);
      usedCat.add(card.category);
      picked.push(card);
    }
  }
  return picked;
}

BISTRO_LEVELS.rogueliteCards = BISTRO_ROGUELITE_CARDS;
BISTRO_LEVELS.rollDraft = rollBistroDraft;
bistroLevel.rogueliteCards = BISTRO_ROGUELITE_CARDS;
bistroLevel.rollDraft = rollBistroDraft;
Object.freeze(BISTRO_LEVELS);
