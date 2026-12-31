// 甜心咖啡屋：3D 阳光花房场景、桌况信号、订单牌、开店计划图卡、双人视角与搭档 AI / 复盘子模块。
// 局内不摆文字标签：画面用图案、颜色和动作，文字只留给读屏（.cc-sr 和 aria-label）。前台工位在 games/cafe-counter.js。
import { cbox, box, cyl, group, mat, glow, disposeSceneResources } from '../core/kit.js';
import { Character, Momo, outfitToLook, randomNpcLook } from '../models/character.js';
import { FOOD_BUILD, coinModel } from '../models/items.js';
import { brewCup } from '../models/cafe-brew.js';
import { roomLights, plantPot } from '../games/common.js';
import { buildShopStage } from '../games/shop-stage.js';
import { S } from '../core/state.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { h, pick, popIn, clamp } from '../core/util.js';
import { ui, svg } from '../ui/ui.js';
import { CAFE_SPECIALS, CAFE_STYLES, getCafeSpecials } from '../shared/cafe-specials.js';

// 店面扩大一倍：前排 3 桌（吧台后）+ 后排 3 桌（靠里），客人从右侧迎宾门沿 z=-3.1 通道进店
export const TABLES = [
  { x: -3.2, z: -1.72 }, { x: 0, z: -1.72 }, { x: 3.2, z: -1.72 },
  { x: -3.2, z: -5.5 }, { x: 0, z: -5.5 }, { x: 3.2, z: -5.5 },
];
TABLES.forEach((t, i) => { t.trait = CAFE_SPECIALS.tableTraits[i]; });
export const SLOTS = TABLES.map((t) => t.x);
export const TZ = TABLES.map((t) => t.z);
export const TABLE_N = TABLES.length;
export const KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y'];
export const SEAT_DZ = -1.02;
export const FRONT_LANE = -3.1;
export const BACK_LANE = -7.25;
export const SIDE_LANE_X = 5.35;
export const seatZ = (slot) => TZ[slot] + SEAT_DZ;
export const isBackRow = (slot) => TZ[slot] < -4;
export const BREW = new Set(['coffee', 'tea']);
export const FLAVORS = Object.assign([
  { id: 'caramel', name: '焦糖', ico: '🍮' },
  { id: 'mint', name: '薄荷', ico: '🌿' },
  { id: 'berry', name: '莓果', ico: '🫐' },
], CAFE_SPECIALS.CAFE_FLAVORS);
export const flavorName = (id) => FLAVORS.find((f) => f.id === id)?.name || '';
export const MAX_FEATURED = 3;
export const MIN_FEATURED = 2;
export const FEATURED_WEIGHT = 3;
export const STOCK_PLANS = {
  drinks: { id: 'drinks', name: '饮品多', ico: '🍵', line: '现萃快 15%｜甜点开局 1 份、补货慢三成', brewMul: 0.85, snackStart: 1, snackMul: 1.3 },
  sweets: { id: 'sweets', name: '甜点多', ico: '🍰', line: '甜点开局满 3 份、补货快三成｜萃取慢 15%', brewMul: 1.15, snackStart: 3, snackMul: 0.7 },
};
export const REGULARS = [
  { id: 'ahe', name: '阿禾', foodId: 'coffee', ico: '☕', line: '只喝现萃热拿铁' },
  { id: 'axu', name: '阿絮', foodId: 'cake', ico: '🍰', line: '下午必点草莓蛋糕' },
  { id: 'xiaotao', name: '小桃', foodId: 'sundae', ico: '🍨', line: '为樱桃圣代专程来' },
];
export const REST = 0.25;
export const DINING_TIME = 2.2;
export const CAFE_THEME_KEY = 'nikki-cafe-theme-v1';
export const CAFE_THEMES = [
  { id: 'garden', name: '花园小店', ico: '🌷', bloom: '#ff85b3', curtain: '#c8ecd3', accent: '#ffd76a', line: '粉玫瑰桌花 + 薄荷窗帘' },
  { id: 'sunset', name: '暖阳小店', ico: '🌞', bloom: '#ffb347', curtain: '#ffd9a8', accent: '#ff9f68', line: '杏色桌花 + 暖橘窗帘' },
  { id: 'night', name: '夜灯小店', ico: '🌙', bloom: '#b79bff', curtain: '#a9bdf0', accent: '#7fd3ee', line: '薰衣草桌花 + 夜蓝窗帘' },
];
export const WAVE_LEFT = 2;
export const CAFE_VARIANTS = {
  dinein: { id: 'dinein', name: '堂食大厅', ico: '🍽', tables: [0, 1, 2, 3, 4, 5], trayMax: 3, dining: 2.2, patience: 1, pace: 0.8, tip: 1, line: '六张桌堂食（前后两排），吃完清桌再翻台' },
  teatime2: { id: 'teatime2', name: '四桌下午茶', ico: '☕', tables: [0, 2, 3, 5], trayMax: 3, dining: 4.2, patience: 1.28, pace: 1.1, tip: 1.2, line: '只开四桌下午茶：吃得久、翻台慢、小费高两成' },
  takeout: { id: 'takeout', name: '外带窗口', ico: '🥡', tables: [1], trayMax: 1, dining: 0, patience: 0.78, pace: 0.6, tip: 1.35, line: '一单一杯外带：托盘只放 1 件，但翻台极快、小费多三成' },
};
export const MESS_NEED = 2;
export const MESS_AUTO_COOP = 12;
export const ROLE_KEY = 'nikki-cafe-roles-v1';
export const CAFE_VARIANT_BY_STAGE = (stage, endless) => (!endless && stage % 3 === 2 ? 'teatime2' : !endless && stage % 3 === 0 ? 'takeout' : 'dinein');

const FLAVOR_ICONS = { caramel: 'candy', mint: 'sprout', berry: 'drop' };
const THEME_ICONS = { garden: 'sparkles', sunset: 'flame', night: 'bulb' };
const img = (src) => h('img', { src, alt: '', draggable: 'false' });
const caption = (text) => h('small', { class: 'cc-caption', 'aria-hidden': 'true' }, text);
const FOOD_NAMES = { coffee: '拿铁', tea: '奶茶', cake: '蛋糕', donut: '甜甜圈', macaron: '马卡龙', sundae: '圣代' };
const named = (label) => ({ title: label, 'aria-label': label });
export const TABLE_COLORS = { empty: '#8fe3b0', seated: '#ffd76a', dining: '#7fc4f5', dirty: '#ff9fbd', messy: '#c9b8ff' };
const TABLE_WORDS = { empty: '空桌', seated: '点单中', dining: '用餐中', dirty: '待清桌', messy: '待擦桌' };

export function buildCafeScene(cafe) {
  const sc = cafe.scene, isTakeout = cafe.variantId === 'takeout', cx = isTakeout ? 0 : 0.15;
  buildShopStage(sc, isTakeout
    ? { w: 14.2, cx, z0: -4.35, z1: 2.55, street: -6.65, floor: '#fff6ea', plank: '#f3dec4', trim: '#e6bc94', pavement: '#fff5ea', kerb: '#f6d8e3', sky: '#fdeef2' }
    : { w: 14.2, cx, z0: -7.65, z1: 2.55, street: false, floor: '#fff6ea', plank: '#f3dec4', trim: '#e6bc94', sky: '#fdeef2' });
  roomLights(sc);
  cafe.refAspect = 1.7;
  cafe.diningRug = cbox(1, 0.03, 1, '#ffe8ef', 0, 0.02, 0, { r: 0.02, cast: false }); // 尺寸按营业桌在 applyCafeVariantScene 里定
  sc.add(cafe.diningRug);
  // 紧贴堂食地毯右缘的暖木花艺迎宾拱架 + 迎宾地垫（客人从拱门正中 z=-3.1 穿入）
  const welcomeDoor = group(5.85, 0, -3.1);
  welcomeDoor.add(
    cbox(1.04, 0.032, 1.48, '#ffe3ec', -0.34, 0.018, 0, { r: 0.04, cast: false }),
    cbox(0.8, 0.036, 1.2, '#fff7fb', -0.34, 0.022, 0, { r: 0.03, cast: false }),
    cbox(0.28, 0.12, 0.28, '#8f6545', 0, 0.06, -0.82, { r: 0.04, cast: false }),
    cbox(0.28, 0.12, 0.28, '#8f6545', 0, 0.06, 0.82, { r: 0.04, cast: false }),
    box(0.18, 2.36, 0.18, '#c89b72', 0, 0.1, -0.82, { r: 0.05, cast: false }),
    box(0.18, 2.36, 0.18, '#c89b72', 0, 0.1, 0.82, { r: 0.05, cast: false }),
    cbox(0.28, 0.2, 2.04, '#b3855f', 0, 2.5, 0, { r: 0.07, cast: false }),
    cbox(0.36, 0.1, 2.2, '#fff5eb', 0, 2.64, 0, { r: 0.05, cast: false }),
    cbox(0.1, 0.26, 1.16, '#ffd0de', -0.08, 2.26, 0, { r: 0.05, cast: false }),
    cbox(0.26, 0.18, 1.62, '#8fd4a8', -0.04, 2.72, 0, { r: 0.08, cast: false }),
    cbox(0.2, 0.18, 0.22, '#ff85b3', -0.1, 2.78, -0.44, { r: 0.08, cast: false }),
    cbox(0.22, 0.2, 0.24, '#ffd76a', -0.12, 2.8, 0, { r: 0.09, cast: false }),
    cbox(0.2, 0.18, 0.22, '#ff85b3', -0.1, 2.78, 0.44, { r: 0.08, cast: false }),
  );
  welcomeDoor.visible = !isTakeout;
  cafe.doorGroup = welcomeDoor;
  sc.add(welcomeDoor);
  cafe.lampShades = [];
  // 堂食大厅主餐桌建模
  cafe.tableHolders = [];
  SLOTS.forEach((tx, idx) => {
    const tg = group(tx, 0, TZ[idx]);
    tg.add(
      cyl(1.18, 1.18, 0.025, idx === 1 ? '#ffe8f0' : '#fff5e6', 0, 0.012, 0, { seg: 24, cast: false }),
      cyl(0.14, 0.18, 0.74, '#b3855f', 0, 0, 0, { seg: 14 }),
      cyl(0.46, 0.5, 0.06, '#d2a67e', 0, 0.03, 0, { seg: 16 }),
      cyl(0.92, 0.88, 0.09, '#fffaf3', 0, 0.74, 0, { seg: 24 }),
      cyl(0.96, 0.94, 0.04, idx % 2 ? '#ffd0de' : '#ffdfba', 0, 0.72, 0, { seg: 24 }),
    );
    const vase = group(-0.42, 0.83, -0.22);
    const bloom = cbox(0.14, 0.14, 0.14, mat('#ff85b3').clone(), 0, 0.22, 0, { r: 0.06 });
    vase.add(cyl(0.07, 0.09, 0.18, '#ffffff', 0, 0, 0, { seg: 10 }), bloom);
    cafe.vaseBlooms.push(bloom);
    const stand = group(0.44, 0.83, -0.22);
    const sign = cbox(0.13, 0.13, 0.06, glow('#8fe3b0', '#8fe3b0', 0.55, 1.2).clone(), 0, 0.13, 0.03, { r: 0.04, cast: false });
    stand.add(cbox(0.22, 0.24, 0.05, '#ff9fbd', 0, 0.12, 0, { r: 0.04 }), sign);
    cafe.tableSigns.push(sign);
    const chair = (cx, cz, ry) => {
      const cg = group(cx, 0, cz); cg.rotation.y = ry;
      cg.add(box(0.56, 0.42, 0.52, '#d2a67e', 0, 0, 0, { r: 0.06 }), cbox(0.58, 0.08, 0.54, '#ffbfd4', 0, 0.44, 0, { r: 0.04 }), box(0.54, 0.52, 0.09, '#b3855f', 0, 0.42, -0.22, { r: 0.05 }));
      return cg;
    };
    const holder = group(0, 0.84, 0.06);
    tg.add(vase, stand, chair(-0.82, 0.08, Math.PI / 2), chair(0.82, 0.08, -Math.PI / 2), holder);
    sc.add(tg);
    cafe.tableHolders.push(holder); cafe.tableGroups.push(tg);
  });
  cafe.backWallParts = []; // 没有后墙了；双人俯视视角也不用再藏东西
  cafe.applyVariantScene(sc);
  // 前台、冲泡机、托盘和角色站位由 games/cafe-counter.js 摆
  cafe.nikki = new Character(outfitToLook(S.outfit, { fabricThumb: S.dye?.dressPrints?.[S.outfit.dress]?.thumb }));
  cafe.nrot = cafe.nikki.root.rotation.y = REST; cafe.nikki.root.scale.setScalar(1.15);
  cafe.baristaRing = cyl(0.46, 0.48, 0.025, glow('#ffb347', '#ff9fbd', 0.65, 1.3), 0, 0.02, 0, { seg: 20, cast: false });
  cafe.nikki.root.add(cafe.baristaRing);
  sc.add(cafe.nikki.root);
  cafe.momo = new Momo();
  sc.add(cafe.momo.root);
  cafe.serverCh = new Character(randomNpcLook(2));
  cafe.serverCh.root.rotation.y = Math.PI; cafe.serverCh.root.scale.setScalar(1.12);
  cafe.serverRing = cyl(0.48, 0.5, 0.03, glow('#7fd3ee', '#4ecdc4', 0.75, 1.5), 0, 0.02, 0, { seg: 20, cast: false });
  cafe.serverCh.root.add(cafe.serverRing);
  sc.add(cafe.serverCh.root);
  sc.add((cafe.themeRoot = group()));
  cafe.setTheme(cafe.theme, false);
}

export function applyCafeVariantScene(cafe, sc) {
  const active = cafe.variant.tables;
  cafe.tableGroups.forEach((tg, idx) => { tg.visible = cafe.variantId !== 'takeout' && active.includes(idx); });
  if (cafe.diningRug) {
    const open = cafe.variantId === 'takeout' ? [] : active;
    cafe.diningRug.visible = open.length > 0;
    if (open.length) {
      const xs = open.map((i) => SLOTS[i]), zs = open.map((i) => TZ[i]);
      const x0 = Math.min(...xs) - 1.6, x1 = Math.max(...xs) + 1.6, z0 = Math.min(...zs) - 1.9, z1 = Math.max(...zs) + 1.25;
      cafe.diningRug.scale.set(x1 - x0, 1, z1 - z0);
      cafe.diningRug.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2);
    }
  }
  if (cafe.variantId === 'teatime2') {
    for (const idx of active) {
      const set = group(0.52, 0.83, -0.18);
      set.add(
        cyl(0.3, 0.32, 0.03, '#ffffff', 0, 0, 0, { seg: 18 }),
        cyl(0.05, 0.05, 0.42, '#d9cfc5', 0, 0.03, 0, { seg: 8 }),
        cyl(0.26, 0.26, 0.02, '#fffaf3', 0, 0.42, 0, { seg: 18 }),
      );
      for (let k = 0; k < 3; k++) set.add(cbox(0.09, 0.05, 0.09, ['#ff9fbd', '#cfeaff', '#ffe9a8'][k], Math.sin(k * 2.1) * 0.14, 0.46, Math.cos(k * 2.1) * 0.12, { r: 0.02, cast: false }));
      set.traverse((part) => { part.userData.cafeVariant = 'teatime2'; });
      cafe.tableGroups[idx].add(set);
    }
  } else if (cafe.variantId === 'takeout') {
    // 外带窗口退至街沿 z=-3.95（让开 z=-3.1 进场步道），拉开客人与吧台的纵深间距
    const win = group(0, 0, -3.95);
    win.add(box(2.7, 1.02, 0.96, '#fffaf3', 0, 0, 0, { r: 0.1, cast: false }), box(2.9, 0.12, 1.12, '#ff9fbd', 0, 1.02, 0, { r: 0.05, cast: false }));
    for (let k = 0; k < 4; k++) win.add(cbox(0.68, 0.08, 1.3, k % 2 ? '#ffffff' : '#ff85b3', -1.02 + k * 0.68, 2.55, 0.1, { r: 0.03, cast: false }));
    win.add(cyl(0.06, 0.08, 2.55, '#d9cfc5', -1.25, 0, 0.42, { seg: 8, cast: false }), cyl(0.06, 0.08, 2.55, '#d9cfc5', 1.25, 0, 0.42, { seg: 8, cast: false }));
    const board = group(0, 0, -3.45);
    board.add(cbox(2.3, 0.56, 0.12, '#8a6a55', 0, 2.08, 0, { r: 0.05, cast: false }));
    for (const [x, id] of [[-0.62, 'coffee'], [0, 'tea'], [0.62, 'donut']]) { const m = FOOD_BUILD[id](); m.scale.setScalar(0.6); m.position.set(x, 1.9, 0.18); m.rotation.x = 0.35; board.add(m); }
    cafe.windowLamp = cbox(2.5, 0.07, 0.08, glow('#8fe3b0', '#8fe3b0', 0.55, 1.2).clone(), 0, 1.76, 0.02, { r: 0.03, cast: false });
    board.add(cafe.windowLamp);
    win.traverse((part) => { part.userData.cafeVariant = 'takeout'; });
    board.traverse((part) => { part.userData.cafeVariant = 'takeout'; });
    sc.add(win, board);
    cafe.takeoutSpot = { x: 0, z: -1.72 };
  }
}

export function placeCafeServedDishes(cafe, slot, c, earn, marks) {
  const holder = cafe.tableHolders?.[slot], stamp = c.craftStamp || cafe.craftStamp?.craftSeal || '';
  if (holder) {
    holder.userData.craftStamp = stamp;
    while (holder.children.length) { const old = holder.children[0]; holder.remove(old); disposeSceneResources(old); }
    c.order.forEach((id, idx) => {
      const dm = cafe.buildFood(id);
      dm.position.set((idx - (c.order.length - 1) / 2) * 0.38, 0, 0);
      dm.scale.setScalar(0.75); dm.userData.craftStamp = stamp;
      if (stamp || cafe._warmHeartBrewed || cafe.trayLatte?.some(Boolean)) {
        dm.add(cyl(0.24, 0.26, 0.015, glow('#fff3c4', '#ffd76a', 0.75, 1.35), 0, 0.01, 0, { seg: 14, cast: false }));
      }
      holder.add(dm); popIn(dm, 0.24, 0, 0.75);
    });
  }
  cafe.serverIdx = slot; cafe.serverTargetX = SLOTS[slot] + 0.55; cafe.serverTargetZ = TZ[slot] + 0.47; cafe.serverPoseT = 0.65;
  if (cafe.serverCh) {
    cafe.serverCh.setPose('carry');
    const trayProp = group();
    trayProp.add(cyl(0.25, 0.22, 0.03, '#e8d5c4', 0, 0, 0, { seg: 14 }), cyl(0.19, 0.19, 0.01, '#fff8f2', 0, 0.02, 0, { seg: 12, cast: false }));
    const n = Math.min(2, c.order.length);
    for (let i = 0; i < n; i++) {
      const dishPreview = cafe.buildFood(c.order[i]);
      dishPreview.scale.setScalar(n > 1 ? 0.46 : 0.55); dishPreview.position.set((i - (n - 1) / 2) * 0.14, 0.03, 0);
      trayProp.add(dishPreview);
    }
    cafe.serverCh.setHandProp?.('R', trayProp);
  }
  cafe.dropPile(slot, earn, marks);
}

// 这一单吃到了哪些加成：小费牌顶上各放一个小图标
const BONUS_ICONS = [[/风味 \+/, 'candy'], [/黄金/, 'latte'], [/优先/, 'star'], [/淋酱|奶油|抹茶/, 'sauce'], [/急客|准时/, 'bolt'], [/好评/, 'sparkleHeart'], [/座 \+/, 'home'], [/红心|爱/, 'heart'], [/连 ×/, 'link'], [/露台/, 'sprout']];
const bonusIcons = (marks = []) => [...new Set(marks.flatMap((text) => BONUS_ICONS.filter(([re]) => re.test(text)).slice(0, 1).map(([, name]) => name)))].slice(0, 5);
export function dropCafePile(cafe, slot, earn, marks) {
  const mesh = group(SLOTS[slot], 0.86, TZ[slot] + 0.3);
  for (let k = 0; k < 3; k++) { const m = coinModel(); m.rotation.x = Math.PI / 2; m.position.set((k - 1) * 0.16, 0.05 + k * 0.05, (k % 2) * 0.1); m.scale.setScalar(0.9); mesh.add(m); }
  cafe.scene.add(mesh);
  popIn(mesh, 0.3);
  const icons = bonusIcons(marks);
  const el = h('button', { type: 'button', class: 'cc-coin', 'data-cafe-pile': String(slot), ...named(`收 ${slot + 1} 号桌小费 ${earn}`), onclick: () => cafe.collect(slot) },
    icons.length ? h('span', { class: 'marks' }, ...icons.map((name) => h('i', { 'data-mark': name }, svg(name)))) : null, svg('coin'), h('b', {}, `+${earn}`), caption('收款'), h('kbd', {}, KEYS[slot]));
  cafe.placeCard(el, slot);
  cafe.bubbles.append(el);
  cafe.piles[slot] = { earn, t: 0, mesh, el };
}

export function makeCafeMess(cafe, slot) {
  if (!cafe.coop || cafe.variantId === 'takeout' || cafe.messy[slot] || cafe.dead) return;
  cafe.messy[slot] = { p: 0, t: 0 };
  const holder = cafe.tableHolders?.[slot];
  if (!holder) return;
  while (holder.children.length) { const old = holder.children[0]; holder.remove(old); disposeSceneResources(old); }
  const plate = group(0, 0, 0);
  plate.add(cyl(0.26, 0.28, 0.03, '#f3e9df', -0.2, 0, 0, { seg: 14 }), cyl(0.1, 0.12, 0.05, '#d9a27a', 0.18, 0, 0.08, { seg: 10 }), cyl(0.2, 0.2, 0.01, '#b98f6b', -0.2, 0.03, 0, { seg: 12, cast: false }));
  holder.add(plate);
}

export function mountCafeHud(cafe) {
  cafe.bubbles = h('div', { class: 'cafe-bubbles' });
  // 桌上有餐具没收（双人）才冒出来的抹布牌；其余桌况看桌灯颜色
  cafe.tableTags = SLOTS.map((_, idx) => h('button', {
    type: 'button', class: 'cc-table', 'data-cafe-table': String(idx), 'data-cafe-table-tag': String(idx), 'data-cafe-table-state': 'empty', 'data-idle': '1', onclick: () => cafe.serve(idx),
  }, svg('broom'), h('i'), h('i'), caption('擦桌')));
  cafe.bubbles.append(...cafe.tableTags);
  mountPlanCard(cafe);
  const word = (attr, text) => h('span', { [attr]: '' }, text);
  cafe.serviceNote = word('data-cafe-service-note', cafe.serviceText());
  cafe.planSummaryEl = word('data-cafe-plan-summary', cafe.planSummary());
  cafe.waveEl = word('data-cafe-wave', cafe.waveText());
  cafe.themeBadgeEl = word('data-cafe-theme-badge', cafe.themeDef().name);
  cafe.forecastEl = word('data-cafe-forecast', cafe.forecastText());
  cafe.aiTargetEl = word('data-cafe-ai-target', '下一步：等新订单');
  cafe.receiptEl = h('span', { role: 'status', 'data-cafe-receipt': '', hidden: '' });
  const words = h('div', { class: 'cc-sr' }, cafe.serviceNote, cafe.planSummaryEl, cafe.waveEl, cafe.themeBadgeEl, cafe.forecastEl, cafe.aiTargetEl, cafe.receiptEl);
  cafe.planToggleBtn = h('button', { type: 'button', class: 'cc-plan-btn', 'data-cafe-plan-toggle': '', 'aria-expanded': 'false', ...named('开店计划'), onclick: () => cafe.togglePlan() }, svg('plan'), caption('菜单'));
  // 双人：蓝框是前堂（P2 走位、换排、上桌），粉框是后厨（叠餐巾），右边是换角色和换镜头
  const key = (attrs, text, label, run, ...kids) => h('button', { type: 'button', ...attrs, ...named(label), onclick: run }, ...kids, caption(text));
  cafe.p2LineEl = h('div', { class: 'cc-duo', hidden: true },
    (cafe.kitchenBadgeEl = h('span', { class: 'team kitchen', 'data-cafe-role': 'kitchen' }, svg('chef'), h('b'),
      (cafe.napkinBtn = key({ 'data-cafe-napkin': '0' }, '餐巾', '叠餐巾（N）：下一次擦桌一下就干净，另加 3 分', () => cafe.foldNapkin(), svg('brush'), h('i'), h('i'))))),
    (cafe.hallGroupEl = h('span', { class: 'team hall' }, svg('bell'), h('b'),
      key({ 'data-cafe-p2': 'left' }, '左移', '前堂左移（← / A）', () => cafe.stepServer(-1), svg('back')),
      (cafe.hallActBtn = key({ 'data-cafe-p2': 'serve', class: 'act' }, '服务', '前堂：上桌、收款、擦桌（Enter / F）', () => cafe.serveHere(), svg('check'))),
      key({ 'data-cafe-p2': 'right' }, '右移', '前堂右移（→ / D）', () => cafe.stepServer(1), svg('back')),
      key({ 'data-cafe-p2': 'row' }, '换排', '前堂换排（↑ / W）：前排和后排', () => cafe.stepRow(), svg('reroll')))),
    (cafe.roleSwapBtn = key({ 'data-cafe-roleswap': '' }, '换岗', '开局前互换后厨和前堂', () => cafe.swapRoles(), svg('recycle'))),
    (cafe.camViewBtn = key({ 'data-cafe-camview': '' }, '视角', '切换双人镜头（C）', () => cafe.toggleCoopView(), svg('eye'))));
  cafe.controlsEl = h('div', { class: 'cc-controls' }, cafe.planToggleBtn, cafe.p2LineEl, words, cafe.panelEl);
  cafe.renderPlan();
  cafe.renderAi();
  cafe.renderRoles();
  syncDuo(cafe);
  cafe.mountHUD([cafe.bubbles, cafe.controlsEl]);
}

// 开店计划图卡：每格一张图，点亮就是选中，名称和说明在 title / aria-label
function mountPlanCard(cafe) {
  const holdPlan = () => { if (cafe.planAuto) { cafe.planAuto = false; cafe.planClock.textContent = ''; } };
  const grp = (cls, label, lead, ...kids) => h('div', { class: 'grp ' + cls, role: 'group', 'aria-label': label }, lead ? h('span', { class: 'lead' }, svg(lead)) : null, ...kids);
  const buttons = (root) => [...root.querySelectorAll('button:not(:disabled)')];
  const drink = cafe.menu.find((f) => BREW.has(f.id)) || cafe.menu[0], snack = cafe.menu.find((f) => !BREW.has(f.id)) || cafe.menu[0];
  const trend = (up) => h('i', { class: up ? 'up' : 'down' });
  cafe.panelEl = h('div', {
    class: 'cc-plan', 'data-cafe-setup': '', role: 'dialog', 'aria-label': '开店计划', hidden: '',
    onpointerdown: holdPlan, onfocusin: holdPlan, onwheel: holdPlan, onclick: holdPlan,
    onkeydown: (e) => {
      const groups = [...cafe.panelEl.querySelectorAll('.grp')].filter((g) => buttons(g).length), at = groups.indexOf(e.target?.closest?.('.grp'));
      if (at < 0 || !/^Arrow/.test(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const list = buttons(groups[at]); list[(list.indexOf(e.target.closest('button')) + step + list.length) % list.length]?.focus(); }
      else buttons(groups[(at + step + groups.length) % groups.length])[0]?.focus();
      audio.sfx('tab');
    },
  },
    h('div', { class: 'cc-sign', 'aria-hidden': 'true' }, img(cafe.foodIcon('coffee')), '甜心咖啡屋'),
    h('div', { class: 'cc-menu-head', 'aria-hidden': 'true' },
      h('span', {}, '风味'), (cafe.menuTitle = h('b')), h('span', {}, '备货'), h('span', {}, '开店')),
    (cafe.flavorEl = grp('flavors', '今日风味，三选一', null)),
    grp('foods', '今日主打，选 2 到 3 样，客人更常点', null,
      ...cafe.menu.map((f, i) => h('button', { type: 'button', class: 'pic' + (i === cafe.soldout ? ' out' : ''), 'data-cafe-featured': f.id, disabled: i === cafe.soldout, ...named(i === cafe.soldout ? `${f.name}今日售罄` : `主打${f.name}`), onclick: () => cafe.toggleFeatured(f.id) }, img(cafe.foodIcon(f.id)), caption(i === cafe.soldout ? '售罄' : FOOD_NAMES[f.id]))),
      (cafe.featCountEl = h('span', { class: 'count', 'data-cafe-featured-count': '' }, h('i'), h('i'), h('i')))),
    grp('stocks', '开局备货，二选一', null, ...Object.values(STOCK_PLANS).map((p) => h('button', { type: 'button', class: 'mix', 'data-cafe-stockplan': p.id, ...named(`${p.name}：${p.line}`), onclick: () => cafe.chooseStockPlan(p.id) },
      h('span', {}, img(cafe.foodIcon(drink.id)), trend(p.brewMul < 1)), h('span', {}, img(cafe.foodIcon(snack.id)), h('b', {}, '×' + p.snackStart), trend(p.snackMul < 1)), caption(p.name)))),
    h('button', { type: 'button', class: 'start', 'data-cafe-plan-close': '', 'aria-label': '开店', onclick: () => cafe.closePlan() }, svg('play'), caption('开店'), (cafe.planClock = h('b', { 'data-cafe-plan-clock': '' }))),
    h('div', { class: 'extras' },
      grp('ai', '搭档先送谁', 'bot', ...[['urgent', 'bolt', '先送最着急的客人'], ['big', 'crown', '先送金额最高的单']].map(([id, name, label]) => h('button', { type: 'button', 'data-cafe-aistrategy': id, ...named(label), onclick: () => cafe.setAiStrategy(id) }, svg(name), caption(id === 'urgent' ? '先急单' : '先大单')))),
      (cafe.brewPickEl = grp('brews', '今日特调，点一下换一款', null)),
      grp('themes', '店铺布置', null, ...CAFE_THEMES.map((t) => h('button', { type: 'button', class: 'swatch', style: { '--a': t.curtain, '--b': t.bloom }, 'data-cafe-theme': t.id, ...named(`${t.name}：${t.line}`), onclick: () => cafe.setTheme(t.id) }, svg(THEME_ICONS[t.id] || 'sparkles'), caption(t.name.slice(0, 2))))),
      (cafe.waveNoteEl = h('span', { class: 'peek', role: 'img', 'data-cafe-wave-note': '' })),
      cafe.localPool.length ? h('span', { class: 'peek', 'data-cafe-local-list': '' }, svg('heart'), ...cafe.localPool.slice(0, 3).map((r) => h('span', { role: 'img', 'data-cafe-local-preview': r.id, ...named(`常客${r.name}：${r.line}`) }, img(cafe.foodIcon(r.foodId))))) : null),
    (cafe.planInfoEl = h('span', { class: 'cc-sr', role: 'status' })));
  fillFlavors(cafe);
}

function planNotice(cafe, text, options) {
  if (cafe.planOpen) cafe.planInfoEl.textContent = text;
  else ui.toast(text, options);
}

export function pickCafeFlavor(cafe, id) {
  if (cafe.flavor || !cafe.playing || !FLAVORS.some((f) => f.id === id)) return;
  cafe.flavor = id;
  audio.sfx('click');
  cafe.renderFlavors();
  planNotice(cafe, `今日风味选定 · ${flavorName(id)}，对上口味小费 +25%`, { life: 3400 });
}

function fillFlavors(cafe) {
  cafe.flavorEl.dataset.cafeFlavors = '';
  cafe.flavorEl.replaceChildren(...FLAVORS.map((f) => {
    const on = cafe.flavor === f.id, label = on ? `今日风味${f.name}，对上 ${cafe.flavorHits} 单` : `${f.name}风味：客人想要时小费 +25%`;
    return h('button', { type: 'button', class: 'taste' + (on ? ' on' : ''), 'data-taste': f.id, [cafe.flavor ? (on ? 'data-cafe-flavor-picked' : 'data-off') : 'data-cafe-flavor']: f.id, 'aria-pressed': String(on), disabled: !!cafe.flavor, ...named(label), onclick: () => cafe.pickFlavor(f.id) },
      svg(FLAVOR_ICONS[f.id] || 'candy'), caption(f.name), on && cafe.flavorHits ? h('b', {}, String(cafe.flavorHits)) : null);
  }));
}
export function renderCafeFlavors(cafe) {
  if (!cafe.flavorEl) return;
  const hadFocus = cafe.flavorEl.contains(document.activeElement);
  fillFlavors(cafe);
  if (hadFocus && cafe.planOpen && ui.modals === 0) cafe.panelEl.querySelector('button[data-cafe-featured]:not(:disabled)')?.focus?.();
}

export const cafeBrewNeedMul = (cafe) => STOCK_PLANS[cafe.stockPlan]?.brewMul ?? 1;
export const cafeSnackNeedMul = (cafe) => STOCK_PLANS[cafe.stockPlan]?.snackMul ?? 1;

export function cafePlanSummary(cafe) {
  const feat = cafe.featured.length ? cafe.featured.map((id) => cafe.menu.find((f) => f.id === id)?.name || id).join('+') : '未选';
  const plan = STOCK_PLANS[cafe.stockPlan];
  return `主打 ${feat}${cafe.featuredActive() ? '' : cafe.featured.length ? '(差1)' : ''}·备货 ${plan ? plan.name : '均衡'}`;
}

export function cafeForecastText(cafe) {
  const next = cafe.localPool[cafe.localNext];
  if (!next) return cafe.localPool.length ? '常客都来过了' : '今天没有常客预约';
  return `下一位常客 ${next.name} · ${next.line}`;
}

export function openCafePlan(cafe, auto = false) {
  if (!cafe.playing || cafe.planOpen || cafe.toolLocked('plan')) return;
  if (!auto && document.activeElement instanceof HTMLElement && !cafe.panelEl?.contains(document.activeElement)) {
    cafe._planPrevFocus = document.activeElement;
  }
  cafe.cancelDrag();
  cafe.planOpen = true;
  cafe.planAuto = auto && !cafe.net && !cafe.game.playOpts?.net;
  cafe.planLeft = cafe.planAuto ? 5 : 0;
  cafe.planClock.textContent = cafe.planAuto ? '5' : '';
  cafe.panelEl.querySelector('[data-cafe-plan-close]').setAttribute('aria-label', cafe.arrivals ? '继续营业' : '开店');
  cafe.planToggleBtn.classList.remove('hint');
  cafe.planInfoEl.textContent = cafe.planLocked() ? '主打和备货已锁定，还可调整搭档与特调' : '主打只改点单偏好，不加价。备货免费，任选或直接开店';
  cafe.panelEl.hidden = false;
  cafe.panelEl.scrollTop = 0;
  cafe.planToggleBtn.setAttribute('aria-expanded', 'true');
  cafe.renderPlan();
  if (!auto) requestAnimationFrame(() => {
    if (cafe.planOpen && !cafe.dead) cafe.panelEl.querySelector('[data-cafe-plan-close]')?.focus({ preventScroll: true });
  });
}

export function closeCafePlan(cafe) {
  if (!cafe.planOpen) return;
  const restoreFocus = cafe.panelEl?.contains(document.activeElement);
  cafe.planOpen = cafe.planAuto = false;
  cafe.panelEl.hidden = true;
  cafe.planToggleBtn.setAttribute('aria-expanded', 'false');
  cafe.renderPlan();
  const target = cafe._planPrevFocus?.isConnected ? cafe._planPrevFocus : cafe.planToggleBtn;
  cafe._planPrevFocus = null;
  if (restoreFocus) target?.focus?.({ preventScroll: true });
}

export function toggleCafePlan(cafe) {
  if (cafe.planOpen) cafe.closePlan(); else cafe.openPlan(false);
  audio.sfx('tab');
}

export function toggleCafeFeatured(cafe, id) {
  if (!cafe.playing || cafe.menu[cafe.soldout]?.id === id) return;
  if (cafe.planLocked()) { audio.sfx('error'); planNotice(cafe, '已取用甜点或送出第一单，今日主打已锁定', { dedupeKey: 'cafe-plan-lock' }); return; }
  const at = cafe.featured.indexOf(id);
  if (at >= 0) cafe.featured.splice(at, 1);
  else if (cafe.featured.length >= MAX_FEATURED) { audio.sfx('error'); planNotice(cafe, `最多 ${MAX_FEATURED} 样主打：再点一次已选的可取消`, { dedupeKey: 'cafe-featured-max' }); return; }
  else cafe.featured.push(id);
  audio.sfx('click');
  cafe.renderPlan();
}

export function chooseCafeStockPlan(cafe, id) {
  if (!cafe.playing || !STOCK_PLANS[id]) return;
  if (cafe.planLocked()) { audio.sfx('error'); planNotice(cafe, '备货组合只在还没动过货时可选', { dedupeKey: 'cafe-plan-lock' }); return; }
  cafe.stockPlan = cafe.stockPlan === id ? null : id;
  cafe.applyStockPlan();
  const plan = STOCK_PLANS[cafe.stockPlan];
  planNotice(cafe, plan ? `备货选好 · ${plan.name}，再点一次恢复均衡` : '已恢复均衡备货，每样 2 份', { dedupeKey: 'cafe-stock-plan' });
  cafe.renderPlan();
}

export function applyCafeStockPlan(cafe) {
  const plan = STOCK_PLANS[cafe.stockPlan];
  cafe.menu.forEach((f, i) => { cafe.restock[i] = 0; cafe.stock[i] = BREW.has(f.id) ? 2 : (plan ? plan.snackStart : 2); });
  cafe.syncStock();
}

export function renderCafePlan(cafe) {
  const chosen = cafe.featured.length;
  if (cafe.menuTitle) {
    const picks = cafe.menu.filter((f) => cafe.featured.includes(f.id)).map((f) => f.name);
    const notice = chosen < MIN_FEATURED ? '主打选 2 到 3 样' : picks.join(' · ');
    cafe.menuTitle.textContent = notice;
    cafe.menuTitle.title = notice;
  }
  [...(cafe.featCountEl?.children || [])].forEach((el, i) => el.classList.toggle('on', i < chosen));
  if (cafe.featCountEl) { cafe.featCountEl.classList.toggle('ready', chosen >= MIN_FEATURED); cafe.featCountEl.setAttribute('aria-label', `已选 ${chosen}/${MAX_FEATURED}${chosen >= MIN_FEATURED ? '，已生效' : `，选够 ${MIN_FEATURED} 样生效`}`); }
  cafe.panelEl?.classList.toggle('locked', cafe.planLocked());
  const syncPress = (sel, match) => cafe.panelEl?.querySelectorAll(sel).forEach((el) => {
    const on = match(el); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  syncPress('[data-cafe-featured]', (el) => cafe.featured.includes(el.dataset.cafeFeatured));
  syncPress('[data-cafe-stockplan]', (el) => cafe.stockPlan === el.dataset.cafeStockplan);
  syncPress('[data-cafe-theme]', (el) => el.dataset.cafeTheme === cafe.theme);
  if (cafe.planSummaryEl) {
    cafe.planSummaryEl.textContent = cafe.planSummary();
    cafe.planSummaryEl.classList.toggle('on', cafe.featuredActive() || !!cafe.stockPlan);
  }
  if (cafe.forecastEl) {
    const text = cafe.forecastText();
    if (text !== cafe.forecastShown) { cafe.forecastEl.textContent = text; cafe.forecastShown = text; }
  }
}

export function pickCafeOrderFood(cafe, list) {
  if (!cafe.featuredActive() || !list.length) return pick(list);
  const weights = list.map((f) => (cafe.featured.includes(f.id) ? FEATURED_WEIGHT : 1));
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { roll -= weights[i]; if (roll <= 0) return list[i]; }
  return list[list.length - 1];
}

export function readCafeThemePref() {
  try { const id = localStorage.getItem(CAFE_THEME_KEY); return CAFE_THEMES.some((t) => t.id === id) ? id : 'garden'; } catch { return 'garden'; }
}

export const getCafeThemeDef = (cafe) => CAFE_THEMES.find((t) => t.id === cafe.theme) || CAFE_THEMES[0];

export function setCafeTheme(cafe, id, persist = true) {
  const theme = CAFE_THEMES.find((t) => t.id === id) || CAFE_THEMES[0];
  cafe.theme = theme.id;
  if (persist) { try { localStorage.setItem(CAFE_THEME_KEY, theme.id); } catch { /* 本机偏好不可用就不记录 */ } }
  cafe.vaseBlooms.forEach((bloom) => { if (bloom.material) bloom.material.color.set(theme.bloom); });
  cafe.applyThemeDecor(theme);
  if (cafe.themeBadgeEl) cafe.themeBadgeEl.textContent = theme.name;
  cafe.panelEl?.querySelectorAll('[data-cafe-theme]').forEach((el) => {
    const on = el.dataset.cafeTheme === theme.id; el.classList.toggle('on', on); el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  if (persist) { audio.sfx('tab'); planNotice(cafe, `店铺布置：${theme.name} · ${theme.line}`, { dedupeKey: 'cafe-theme' }); }
}

export function applyCafeThemeDecor(cafe, theme) {
  if (!cafe.themeRoot) return;
  while (cafe.themeRoot.children.length) { const old = cafe.themeRoot.children[0]; cafe.themeRoot.remove(old); disposeSceneResources(old); }
  const add = (mesh) => { cafe.themeRoot.add(mesh); return mesh; };
  // 后沿一排花箱 + 两根旗杆拉一串小旗（外带关贴街沿后缘，堂食关贴餐区后缘）
  const z = cafe.variantId === 'takeout' ? -6.25 : -7.35;
  for (let i = 0; i < 6; i++) {
    const x = -5.0 + i * 2.0;
    add(cbox(1.42, 0.42, 0.5, theme.curtain, x, 0, z, { r: 0.1, cast: false }));
    for (let k = 0; k < 3; k++) add(cbox(0.2, 0.2, 0.2, k === 1 ? theme.accent : theme.bloom, x - 0.42 + k * 0.42, 0.5, z, { r: 0.08, cast: false }));
  }
  for (const x of [-5.8, 5.8]) add(cyl(0.06, 0.08, 2.5, '#d2a67e', x, 0, z, { seg: 8, cast: false }));
  for (let i = 0; i < 12; i++) add(cbox(0.28, 0.3, 0.03, i % 2 ? theme.accent : theme.curtain, -5.5 + i * 1.0, 2.18 - Math.sin((i / 11) * Math.PI) * 0.32, z, { r: 0.04, rz: 0.78, cast: false }));
  if (theme.id === 'sunset') for (const x of [-5.8, 5.8]) add(cyl(0.22, 0.22, 0.26, glow('#ffd9a8', '#ffb347', 0.6, 1.4), x, 2.5, z, { seg: 12, cast: false }));
  else if (theme.id === 'night') for (let i = 0; i < 12; i++) add(cbox(0.08, 0.08, 0.08, glow('#fff3c4', '#ffd76a', 0.6, 1.4), -5.5 + i * 1.0, 1.94 - Math.sin((i / 11) * Math.PI) * 0.32, z + 0.05, { r: 0.04, cast: false }));
  cafe.themeRoot.traverse((part) => { part.userData.cafeTheme = theme.id; });
}

export function chooseCafeWave(cafe) {
  const avail = cafe.menu.filter((_, i) => i !== cafe.soldout);
  if (!avail.length) { cafe.wave = null; cafe.waveLeft = 0; return; }
  const drink = avail.find((f) => BREW.has(f.id)), snack = avail.find((f) => !BREW.has(f.id));
  const items = [drink, snack, avail[0]].filter(Boolean).filter((f, i, arr) => arr.indexOf(f) === i).slice(0, 2);
  cafe.wave = { items: items.map((f) => f.id), name: items.map((f) => f.name).join(' + ') };
  cafe.waveLeft = WAVE_LEFT;
}

export function getCafeWaveText(cafe) {
  if (!cafe.wave) return '待安排';
  return cafe.waveLeft > 0 ? `${cafe.wave.name}（前 ${cafe.waveLeft} 单）` : `${cafe.wave.name}·已完结`;
}

export function renderCafeWave(cafe) {
  if (cafe.waveEl) cafe.waveEl.textContent = cafe.waveText();
  const note = cafe.waveNoteEl;
  if (!note) return;
  const items = cafe.wave && cafe.waveLeft > 0 ? cafe.wave.items : [];
  note.hidden = !items.length;
  note.replaceChildren(svg('users'), h('b', {}, '×' + cafe.waveLeft), ...items.map((id) => img(cafe.foodIcon(id))));
  note.setAttribute('aria-label', cafe.wave ? `${cafe.waveText()}，前两单固定点这几样，可以提前备料` : '没有主题单');
  note.title = note.getAttribute('aria-label');
}

export function markCafePriority(cafe, slot) {
  if (!cafe.playing) return;
  const c = cafe.customers.find((x) => x.slot === slot && x.state === 'wait' && x.soldWait === undefined);
  if (!c) { audio.sfx('error'); return; }
  if (cafe.prioritySlot === slot) { cafe.clearPriority(); audio.sfx('remove'); return; }
  cafe.prioritySlot = slot;
  audio.sfx('click');
  cafe.showReceipt(`${KEYS[slot]} 桌优先`, ['搭档会先送这一桌']);
  cafe.syncPriority();
  cafe.updateAiTarget();
}

export function syncCafePriority(cafe) {
  for (const c of cafe.customers) {
    if (!c.el) continue;
    const on = cafe.prioritySlot === c.slot;
    c.el.classList.toggle('priority', on);
    c.el.setAttribute('aria-pressed', String(on));
  }
}

export function getCafeTableState(cafe, slot) {
  const c = cafe.customers.find((x) => x.slot === slot && x.state !== 'out');
  if (c && c.state === 'dining') return 'dining';
  if (cafe.piles[slot]) return 'dirty';
  if (cafe.messy[slot]) return 'messy';
  return c ? 'seated' : 'empty';
}

export function beginCafeDining(cafe, c, dineT = DINING_TIME) {
  c.state = 'dining'; c.dineT = c.dineMax = dineT; c.dineFx = false;
  c.el?.remove(); c.el = null; c.ch.targetMove = 0;
  c.ch.setPose(cafe.variantId === 'takeout' ? 'cheer' : 'sit_eat');
  if (dineT <= 0) cafe.leave(c, true);
}

// 萃取机下方的杯子跟随冲泡状态换造型；brewing 时液面按进度上升、细流落进杯里。
// 同时把状态写给蒸汽团（cafe.brewing[kind].state），萃取中与拉花期蒸汽更旺。
export function syncCafeBrewCup(cafe, kind, stage, frac = 0) {
  const st = cafe.brewStations?.[kind];
  if (!st?.cup) return;
  (cafe.brewing ||= {})[kind] = { state: stage };
  if (st.cupStage !== stage) {
    st.cupStage = stage;
    while (st.cup.children.length) st.cup.remove(st.cup.children[0]);
    st.cupMesh = brewCup(kind, stage);
    if (stage === 'golden' || stage === 'ready') {
      const ring = cyl(0.11, 0.12, 0.014, glow('#fff3c4', '#ffd76a', 0.85, 1.35), 0, 0.17, 0, { seg: 14, cast: false });
      ring.userData.craftEmblem = true;
      st.cupMesh.add(ring);
      st.cupMesh.userData.cremaRing = ring;
      st.cupMesh.userData.craftStamp = cafe.craftStamp?.craftSeal || `92°C·9bar · ${cafe.activeLatteArt || 'swan'}`;
    }
    st.cup.add(st.cupMesh);
  }
  const fill = st.cupMesh?.userData.fill;
  if (stage === 'brewing' && fill) fill.scale.y = Math.max(0.01, clamp(frac, 0, 1) * st.cupMesh.userData.fillMax);
}

export function updateCafeTableSignals(cafe) {
  const t = cafe.elapsed || 0;
  if (cafe.steamPuffs) {
    for (let i = 0; i < cafe.steamPuffs.length; i++) {
      const p = cafe.steamPuffs[i], st = cafe.brewing?.[p.kind]?.state;
      const active = st === 'brewing' || st === 'golden';
      const phase = (t * (active ? 1.85 : 0.92) + p.phase) % 1, breath = Math.sin(phase * Math.PI);
      p.mesh.position.y = p.baseY + phase * (active ? 0.34 : 0.18);
      p.mesh.position.x = p.baseX + Math.sin(t * 2.4 + p.phase * 4) * 0.032;
      p.mesh.scale.setScalar((active ? 0.78 : 0.48) + breath * (active ? 0.56 : 0.3));
      p.mesh.rotation.y = t * 0.8 + p.phase;
    }
  }
  if (cafe.lampShades) {
    for (let i = 0; i < cafe.lampShades.length; i++) cafe.lampShades[i].scale.setScalar(1 + Math.sin(t * 1.6 + i * 0.9) * 0.025);
  }
  if (cafe.dessertCake) cafe.dessertCake.rotation.y = t * 0.35;
  if (cafe.serverCh?.root) {
    const sr = cafe.serverCh.root, tx = cafe.serverTargetX ?? sr.position.x, tz = cafe.serverTargetZ ?? sr.position.z;
    const dx = tx - sr.position.x, dz = tz - sr.position.z, dist = Math.hypot(dx, dz), poseT = cafe.serverPoseT || 0;
    sr.rotation.z = clamp(-dx * 0.12, -0.09, 0.09) + (dist > 0.08 ? Math.sin(t * 11) * 0.035 : 0);
    sr.rotation.x = poseT > 0 ? Math.sin(clamp(poseT / 0.65, 0, 1) * Math.PI) * 0.14 : (dist > 0.08 ? 0.05 : 0);
    if (cafe.serverRing) cafe.serverRing.scale.setScalar(1 + Math.sin(t * 4.2) * (poseT > 0 || cafe.aiTargetSlot != null ? 0.08 : 0.03));
  }
  const paint = (lamp, state) => { if (lamp?.material) { lamp.material.color.set(TABLE_COLORS[state]); lamp.material.emissive?.set(TABLE_COLORS[state]); } };
  for (let i = 0; i < SLOTS.length; i++) {
    const open = cafe.variant.tables.includes(i), tag = cafe.tableTags[i], state = open ? cafe.tableState(i) : 'empty', p = cafe.messy[i]?.p || 0;
    if (cafe.tableSigns[i]) cafe.tableSigns[i].visible = open;
    if (cafe.tableTagState[i] === `${open}:${state}:${p}`) continue;
    cafe.tableTagState[i] = `${open}:${state}:${p}`;
    paint(cafe.tableSigns[i], state);
    if (i === 1 && cafe.variantId === 'takeout') paint(cafe.windowLamp, state);
    tag.dataset.cafeTableState = state;
    tag.dataset.idle = state === 'messy' && cafe.variantId !== 'takeout' ? '0' : '1';
    tag.dataset.wiped = String(p);
    tag.setAttribute('aria-label', `${i + 1}号桌 ${TABLE_WORDS[state]}`);
  }
}

export function swapCafeRoles(cafe) {
  if (cafe.planLocked()) { audio.sfx('error'); return; }
  cafe.p1Hall = !cafe.p1Hall;
  try { localStorage.setItem(ROLE_KEY, cafe.p1Hall ? 'p1hall' : 'p1kitchen'); } catch { /* 偏好写入失败不影响本局 */ }
  cafe.renderRoles();
}

export function renderCafeRoles(cafe) {
  if (!cafe.kitchenBadgeEl) return;
  cafe.kitchenBadgeEl.querySelector('b').textContent = cafe.kitchenName();
  cafe.hallGroupEl.querySelector('b').textContent = cafe.hallName();
  cafe.kitchenBadgeEl.setAttribute('aria-label', `${cafe.kitchenName()} 后厨：备餐 1-6，清空托盘 X`);
  cafe.hallGroupEl.setAttribute('aria-label', `${cafe.hallName()} 前堂：上桌、收款、擦桌`);
  cafe.p2LineEl.classList.toggle('p1hall', cafe.p1Hall);
  if (cafe.roleSwapBtn) { cafe.roleSwapBtn.disabled = cafe.planLocked(); }
  cafe.updateAiTarget?.();
}

export function applyCafeCamera(cafe) {
  if (!cafe.camera) return;
  // 单人和双人的「正面」镜头：正对前台，按屏幕求距离铺满（cafe-counter.js）；双人的「背面」镜头固定从餐厅那头看，P2 走位同向
  if (!cafe.coop || cafe.coopTheaterView) { cafe.baseFov = 44; cafe.fitStations?.(); }
  else {
    const fov = (cafe.baseFov = 32), cam = cafe.camera, half = Math.tan((fov * Math.PI) / 360), aspect = (app.width || innerWidth) / (app.height || innerHeight);
    cam.clearViewOffset();
    cam.aspect = aspect; cam.fov = aspect < cafe.refAspect ? (Math.atan((half * cafe.refAspect) / aspect) * 360) / Math.PI : fov;
    cam.position.set(0.15, 19.4, -11.4); // 近乎俯视，后沿小架才不会挡住前台的餐品
    cam.lookAt(0.15, 0, -1.75);
    cam.updateProjectionMatrix();
    if (cafe.worldEl) cafe.fitStations?.(false);
  }
  const hideBackWall = cafe.coop && !cafe.coopTheaterView;
  for (const o of cafe.backWallParts || []) o.visible = !hideBackWall;
  if (cafe.themeRoot) cafe.themeRoot.visible = !hideBackWall;
  if (cafe.camViewBtn) {
    cafe.camViewBtn.setAttribute('aria-pressed', String(!!cafe.coopTheaterView));
  }
}

export function toggleCafeCoopView(cafe) {
  if (!cafe.coop) return;
  cafe.coopTheaterView = !cafe.coopTheaterView;
  audio.sfx('tab');
  cafe.applyCamera();
}

function syncDuo(cafe) {
  cafe.p2LineEl?.toggleAttribute('hidden', !cafe.coop);
  cafe.panelEl?.querySelector('.grp.ai')?.toggleAttribute('hidden', cafe.coop);
}

export function onCafeCoopToggle(cafe) {
  cafe.applyCamera();
  cafe.renderRoles();
  syncDuo(cafe);
  cafe.updateServerMark?.();
}

export function showCafeBubble(cafe, c) {
  c.pt = h('i');
  const regObj = typeof c.regular === 'object' ? c.regular : null;
  const regFav = regObj ? (regObj.fav || regObj.food?.name || '招牌饮品') : '';
  const name = regObj?.name || (c.regular ? '小满' : c.local?.name);
  const preference = regObj ? `偏爱${regFav}` : c.regular ? '来尝招牌' : c.local?.line;
  const tagText = name || (c.vip ? '贵客 ×2' : c.critic ? '评论家·鼓舞' : c.hurry ? '急客·加时' : null);
  const regLine = (regObj?.confession && !cafe.signature) ? regObj.confession : ['想尝尝你的手艺。', '今天也为这份味道来。', '吃完想去你家坐坐。', '熟悉的味道，真好。'][Math.min(3, getCafeSpecials(cafe.cafeSource).regularVisits || 0)];
  const prioOn = cafe.prioritySlot === c.slot;
  // 角标只有图案：皇冠贵客、闪电急客、亮星评论家、爱心常客；口味用和计划图卡一样的图案
  const mark = name ? 'heart' : c.vip ? 'crown' : c.critic ? 'sparkles' : c.hurry ? 'bolt' : '';
  const gone = cafe.soldout >= 0 && c.order.includes(cafe.menu[cafe.soldout].id) ? cafe.menu[cafe.soldout].id : '';
  if (gone) c.soldWait = 3;
  const pick = { kind: 'table', get index() { return c.slot; } };
  c.el = h('button', {
    type: 'button', 'data-cafe-customer': String(c.slot), 'data-cafe-regular': regObj ? regObj.id : c.regular ? 'man' : null, 'data-cafe-local': c.local ? c.local.id : null,
    'data-cafe-guest': c.guestType || 'student', 'data-cafe-prefer-trait': c.preferTrait || '', 'data-cafe-seat-match': c.seatMatched ? 'true' : 'false', 'data-cafe-hearts': String(c.hearts || 3), 'data-cafe-confession': regObj?.id || '',
    'aria-label': [KEYS[c.slot] + ' 桌订单', ...c.order.map((id) => cafe.menu.find((f) => f.id === id)?.name), tagText, preference, c.regular && regLine, c.want && `想要${flavorName(c.want)}`, gone && '今日售罄，稍后离开'].filter(Boolean).join(' · '),
    class: 'cc-order' + (mark ? ' special' : '') + (gone ? ' gone' : '') + (c.seatMatched ? ' seat-matched' : '') + (prioOn ? ' priority' : ''), 'aria-pressed': String(prioOn),
    // 手指点和拖都交给台面的指针（可以按着牌子把客人拖去空桌），键盘和脚本点击走这里
    onpointerdown: (e) => cafe.beginDrag?.(e, pick), onclick: (e) => { if (!e.detail) cafe.tapGuest(c.slot); },
  },
    mark ? h('span', { class: 'mark', 'data-mark': mark }, svg(mark)) : null,
    c.want ? h('span', { class: 'want', 'data-cafe-want': c.want, 'data-taste': c.want }, svg(FLAVOR_ICONS[c.want] || 'candy')) : null,
    h('span', { class: 'its', 'data-n': String(c.order.length) }, ...c.order.map((id) => h('span', { class: id === gone ? 'no' : '' }, img(cafe.foodIcon(id))))),
    h('span', { class: 'cue' }, svg('check')), h('span', { class: 'top' }, svg('star')),
    h('span', { class: 'pt', 'aria-hidden': 'true' }, c.pt), caption(gone ? '售罄' : '上菜'), h('kbd', {}, KEYS[c.slot]));
  c.at = null;
  c.at = cafe.placeCard(c.el, c.slot);
  if (name) cafe.showReceipt(name, [c.regular ? regLine : preference]);
  cafe.bubbles.append(c.el); audio.sfx('bell'); cafe.syncTray();
}

export function buildCafeResultLines(cafe) {
  const res = [['营业额', cafe.score], ['接待客人', `${cafe.served} 位`], ['最高连击', '×' + (cafe.maxCombo || 0)]];
  if (!cafe.endless) {
    const trial = cafe.stageTrialStatus();
    res.push(['本关试炼', `${trial.title} · ${trial.label}（${trial.cur}/${trial.goal}${trial.done ? ' · 已达成' : ''}）`]);
  }
  if (cafe.toppingServed > 0) res.push(['手作淋酱', `${cafe.toppingServed} 单`]);
  if (cafe.coop) res.push(['前堂整洁度', `${Math.round(cafe.tidy * 100)}% · 擦桌 ${cafe.wipes} 次`]);
  const lostParts = [];
  if (cafe.lostReasons.patience) lostParts.push(`等太久 ${cafe.lostReasons.patience}`);
  if (cafe.lostReasons.soldout) lostParts.push(`售罄离店 ${cafe.lostReasons.soldout}`);
  if (cafe.lostReasons.wrong) lostParts.push(`送错单 ${cafe.lostReasons.wrong}`);
  res.push(['漏单原因', lostParts.length ? lostParts.join(' · ') : '没有漏单']);
  const rank = Object.entries(cafe.servedCounts).sort((a, b) => (b[1] - a[1]) || (cafe.menu.findIndex((f) => f.id === a[0]) - cafe.menu.findIndex((f) => f.id === b[0])));
  res.push(['最受欢迎单品', rank.length ? `${cafe.menu.find((f) => f.id === rank[0][0])?.name || rank[0][0]} · ${rank[0][1]} 份` : '还没卖出']);
  if (cafe.latteCount > 0) res.push(['黄金拉花', `${cafe.latteCount} 杯`]);
  if (cafe.relayCount > 0) res.push(['黄金温度接力', `${cafe.relayCount} 次`]);
  res.push(['营业风格', CAFE_STYLES.find((style) => style.id === cafe.cafeStyle)?.name || '悠闲下午茶']);
  res.push(['营业场景', `${cafe.variant.ico}${cafe.variant.name}`]);
  if (cafe.flavor) res.push(['今日风味', `${flavorName(cafe.flavor)} · 对上 ${cafe.flavorHits} 单${cafe.flavorMiss ? ` · 差 ${cafe.flavorMiss} 单` : ''}`]);
  if (cafe.featured.length) res.push(['今日主打', `${cafe.featured.map((id) => cafe.menu.find((f) => f.id === id)?.name || id).join(' + ')}${cafe.featuredActive() ? ' · 出单权重 ×3' : ' · 未生效（不足 2 样）'}`]);
  if (cafe.stockPlan) res.push(['开局备货', STOCK_PLANS[cafe.stockPlan].name]);
  if (cafe.localNext) res.push(['常客到店', `${cafe.localNext} 位 · ${cafe.localPool.slice(0, cafe.localNext).map((r) => r.name).join('、')}`]);
  if (cafe.lastRegularGift) res.push(['常客回礼', cafe.lastRegularGift]); // 局内只放图案，故事留到结算慢慢看
  if (cafe.signature) {
    res.push(['自制招牌', cafe.signatureServed ? `送出 ${cafe.signatureServed} 单 · 仅用 1 份` : cafe.cafeRefunded ? '未送出，已退回厨房' : '未送出，备货保留中']);
    const memories = getCafeSpecials(cafe.cafeSource);
    res.push(['小满的相遇', memories.storyComplete ? '家园茶叙已珍藏' : `${memories.regularVisits} / 3${memories.regularVisits >= 3 ? ' · 可以邀请来家里' : ''}`]);
  }
  return res;
}

export function setCafeAiStrategy(cafe, id) {
  if (id !== 'urgent' && id !== 'big') return;
  cafe.aiStrategy = id;
  audio.sfx('tab');
  cafe.renderAi();
  planNotice(cafe, id === 'urgent' ? 'AI 策略：先急客（耐心最低的先送）' : 'AI 策略：先大单（订单金额/倍率高的先送）', { dedupeKey: 'cafe-ai-strategy' });
}

export function getCafeAiCustomerValue(cafe, c) {
  const base = (c.order || []).reduce((sum, id) => sum + (cafe.menu?.find((f) => f.id === id)?.price || 0), 0);
  const mult = c.vip ? 2 : c.critic ? 1.4 : c.local ? 1.3 : c.hurry ? 1.25 : 1;
  return { base: base * mult, priority: cafe.prioritySlot === c.slot ? 1 : 0 };
}

export const getCafeAiCandidates = (cafe) => cafe.customers.filter((c) => c.state === 'wait' && c.soldWait === undefined);

export function sortCafeAi(cafe, a, b) {
  if ((cafe.prioritySlot === a.slot) !== (cafe.prioritySlot === b.slot)) return cafe.prioritySlot === a.slot ? -1 : 1;
  const ratioA = a.max ? a.patience / a.max : 1, ratioB = b.max ? b.patience / b.max : 1;
  const valA = cafe.aiCustomerValue(a).base, valB = cafe.aiCustomerValue(b).base;
  return cafe.aiStrategy === 'urgent' ? (ratioA - ratioB) || (valB - valA) : (valB - valA) || (ratioA - ratioB);
}

export function pickCafeAiCustomer(cafe) {
  let best = null;
  for (let i = 0; i < cafe.customers.length; i++) {
    const c = cafe.customers[i];
    if (c.state === 'wait' && c.soldWait === undefined && (!best || cafe.aiSort(c, best) < 0)) best = c;
  }
  return best;
}

export function pickCafeAiPile(cafe) {
  let best = -1, bestKey = -Infinity;
  cafe.piles.forEach((pile, idx) => {
    if (!pile || pile.t < 0.45) return;
    const key = cafe.aiStrategy === 'urgent' ? pile.t : pile.earn;
    if (key > bestKey) { bestKey = key; best = idx; }
  });
  return best;
}

export function updateCafeServerMark(cafe) {
  const here = cafe.coop ? cafe.serverSlot() : null;
  for (const c of cafe.customers) c.el?.classList.toggle('p2-here', here !== null && c.slot === here);
}

export function updateCafeAiTarget(cafe) {
  cafe.updateServerMark();
  const target = cafe.coop ? null : cafe.aiPickCustomer();
  cafe.aiTargetSlot = target ? target.slot : null;
  for (const c of cafe.customers) if (c.el) c.el.classList.toggle('ai-next', !!target && c.slot === target.slot);
  if (!cafe.aiTargetEl) return;
  const pile = target ? -1 : (cafe.coop ? -1 : cafe.aiPickPile());
  let text;
  if (cafe.coop) text = `${cafe.hallName()} 前堂：←→/AD 走位 · ↑/W 换排 · Enter/F 上桌·收款·擦桌`;
  else if (target) {
    const who = target.local ? target.local.name : target.vip ? '贵客' : target.critic ? '评论家' : target.hurry ? '急客' : target.regular ? '小满' : '客人';
    text = `下一步：${target.slot + 1}号桌 ${who}${cafe.prioritySlot === target.slot ? ' · ⭐优先' : ''}`;
  } else if (pile >= 0) text = `下一步：收 ${pile + 1}号桌小费`;
  else text = '下一步：等新订单';
  if (text !== cafe.aiShown) { cafe.aiTargetEl.textContent = text; cafe.aiShown = text; }
}

export function renderCafeAi(cafe) {
  cafe.panelEl?.querySelectorAll('[data-cafe-aistrategy]').forEach((el) => {
    const on = el.dataset.cafeAistrategy === cafe.aiStrategy;
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  cafe.updateAiTarget();
}

export function runCafePartnerServe(cafe) {
  if (!cafe.playing || cafe.coop) return false;
  const key = cafe.tray.length ? cafe.tray.slice().sort().join() : '';
  if (key) {
    let best = null;
    for (let i = 0; i < cafe.customers.length; i++) {
      const c = cafe.customers[i];
      if (c.state === 'wait' && c.soldWait === undefined && c.key === key && (!best || cafe.aiSort(c, best) < 0)) best = c;
    }
    if (best) { cafe.serve(best.slot); return true; }
  }
  const barBusy = !!(cafe.baristaBusy || cafe.brew?.some((b) => b && b.st !== 'idle') || cafe._latteArtSelected || cafe._warmHeartBrewed);
  const slot = cafe.aiPickPile();
  if (slot >= 0) {
    const earn0 = cafe.piles[slot]?.earn || 0;
    cafe.serverIdx = slot; cafe.serverTargetX = SLOTS[slot] + 0.48; cafe.serverTargetZ = TZ[slot] + 0.45; cafe.serverPoseT = 0.42;
    cafe.serverCh?.setPose?.('wave');
    cafe.collect(slot, true);
    if (barBusy || cafe.actionChain?.kind === 'clean') {
      const ch = cafe.stepActionChain?.('clean');
      if (ch?.mult > 1 && earn0 > 0) cafe.addScore?.(Math.round(earn0 * (ch.mult - 1)));
      cafe.aiLastAction = 'clean-chain';
    }
    return true;
  }
  if (barBusy) {
    const used = new Set(cafe.customers.filter((x) => x.state !== 'out').map((x) => x.slot));
    const unseated = cafe.customers.find((c) => c.state === 'wait' && !cafe.isSeatMatched?.(c, c.slot));
    if (unseated) {
      const pref = unseated.regular?.preferTrait || unseated.preferTrait;
      const toSlot = cafe.variant.tables.find((s) => !used.has(s) && !cafe.piles[s] && !cafe.messy[s] && (TABLES[s]?.trait?.id === pref || TABLES[s]?.trait?.traitAlias === pref));
      if (toSlot !== undefined && cafe.seatCustomerAt?.(unseated.slot, toSlot)) {
        cafe.stepActionChain?.(cafe.actionChain?.kind === 'clean' ? 'clean' : 'serve', { keep: true });
        cafe.aiLastAction = 'seat-chain';
        return true;
      }
    }
    if (cafe.pendingDriveThru || cafe.aiDriveThruReady) {
      const dtDrink = typeof cafe.pendingDriveThru === 'string' ? cafe.pendingDriveThru : cafe.activeWarmHeart;
      if (!cafe.triggerDriveThruOrder?.(dtDrink)?.ok) return false;
      cafe.aiLastAction = 'drivethru-assist';
      return true;
    }
  }
  return false;
}
