// 各店特殊物品（套装制作材料）与彩蛋道具：纯规则，不碰 DOM；游戏、裁缝铺制作面板、存档校验与测试共用。
// - 每家店两种材料：普通（关卡过关常见）与稀有（高星/后段关卡更容易，连续 3 次没出则第 4 次必出）。
// - 只在关卡模式按星级掉落；无尽模式坚持 60 秒以上有普通材料；两台设备联机的搭档端处理满 3 份有一次普通材料机会。
// - 彩蛋道具：每店一件，外观（店内徽章、收藏）+ 轻度增益（该店营业收入 +3%），三星通过第 6 关以后的关卡时 25% 概率获得，每件只得一次。
// 存档：S.craftMats { 材料id: 数量 }、S.craftPity { 店id: 连续未出稀有次数 }、S.craftEggs [彩蛋id]。不产出金币。
import { CRAFT_SETS } from '../craft-outfits.js';
import { SHOPS } from './shops.js';

export const CRAFT_MATS = Object.freeze([
  { id: 'bean_crystal', shop: 'cafe', name: '咖啡豆晶', icon: '☕', rare: false, color: '#8a5a3a' },
  { id: 'latte_spoon', shop: 'cafe', name: '拉花银匙', icon: '🥄', rare: true, color: '#d9e2ec' },
  { id: 'twin_petal', shop: 'flower', name: '并蒂花瓣', icon: '🌸', rare: false, color: '#ff9fbd' },
  { id: 'satin_thread', shop: 'flower', name: '缎带丝', icon: '🎀', rare: true, color: '#f58fb0' },
  { id: 'spice_crystal', shop: 'bistro', name: '香料晶', icon: '🧂', rare: false, color: '#f6a53a' },
  { id: 'gold_spatula', shop: 'bistro', name: '金锅铲碎片', icon: '🍳', rare: true, color: '#e9c463' },
  { id: 'star_flour', shop: 'bakery', name: '星麦粉', icon: '🌾', rare: false, color: '#f3d08a' },
  { id: 'golden_crust', shop: 'bakery', name: '酥脆金边', icon: '🥐', rare: true, color: '#e3b85f' },
  { id: 'moon_scale', shop: 'fish', name: '月光鳞', icon: '🐟', rare: false, color: '#cfd9ff' },
  { id: 'sea_shell', shop: 'fish', name: '海风贝', icon: '🐚', rare: true, color: '#ffe3ec' },
  { id: 'heart_thread', shop: 'tailor', name: '同心金线', icon: '🧵', rare: false, color: '#e9c463' },
  { id: 'star_sequin', shop: 'tailor', name: '星芒亮片', icon: '✨', rare: true, color: '#ffe9a8' },
]);
export const CRAFT_MAT = Object.freeze(Object.fromEntries(CRAFT_MATS.map((m) => [m.id, m])));
export const CRAFT_EGGS = Object.freeze([
  { id: 'egg_cafe', shop: 'cafe', name: '星光拉花杯', icon: '🌟☕', story: '杯沿会发光的拉花杯，据说是第一杯被客人夸“像星星”的拿铁留下的。' },
  { id: 'egg_flower', shop: 'flower', name: '双生并蒂花', icon: '🌷🌷', story: '一根茎上开出两朵花，只有两个人一起打包的花礼才会长出来。' },
  { id: 'egg_bistro', shop: 'bistro', name: '金锅铲', icon: '🍳✨', story: '主厨宴席之后留在灶台上的金锅铲，握着它就不怕锅着火。' },
  { id: 'egg_bakery', shop: 'bakery', name: '星麦吐司', icon: '🍞⭐', story: '一次也没烤焦的那一炉里，长出了一块带星星纹的吐司。' },
  { id: 'egg_fish', shop: 'fish', name: '月光鱼王标本', icon: '🐋🌙', story: '月光鳐王留下的一片鳞，挂在墙上夜里会微微发亮。' },
  { id: 'egg_tailor', shop: 'tailor', name: '同心金线卷', icon: '🧵💛', story: '合奏全对时线轴会自己转起来，缠出一卷闪着光的金线。' },
]);
export const EGG_BONUS = 0.03;
export const RARE_PITY = 4;
export const CRAFT_STAGES = Object.freeze({ rare: 4, egg: 6, eggChance: .25 });
export const CRAFT_SHOPS = Object.freeze(['cafe', 'flower', 'bistro', 'bakery', 'fish', 'tailor']);

const matsOf = (shop) => CRAFT_MATS.filter((m) => m.shop === shop);
export function eggFor(shop) { return CRAFT_EGGS.find((e) => e.shop === shop) || null; }
export function hasEgg(state, shop) { const e = eggFor(shop); return !!e && Array.isArray(state?.craftEggs) && state.craftEggs.includes(e.id); }
export function eggBonus(state, shop) { return hasEgg(state, shop) ? EGG_BONUS : 0; }

// 一局结束掉落：返回 [{ id, n }] 与可能的彩蛋；会更新 state.craftMats / craftPity / craftEggs
// o: { shop, stage, stars, endless, elapsed, partner, packs }，rng 默认 Math.random（测试可注入）
export function rollCraftDrops(state, o, rng = Math.random) {
  const shop = o.shop;
  if (!CRAFT_SHOPS.includes(shop) || !state) return { drops: [], egg: null };
  const [common, rare] = matsOf(shop);
  state.craftMats ||= {};
  state.craftPity ||= {};
  state.craftEggs ||= [];
  const drops = [], overflow = [];
  const result = (egg = null) => overflow.length ? { drops, egg, overflow } : { drops, egg };
  const add = ({ id }, n) => {
    const have = state.craftMats[id] || 0;
    const gained = Math.min(n, 999 - have);
    if (gained > 0) {
      state.craftMats[id] = have + gained;
      drops.push({ id, n: gained });
    }
    if (n > gained) overflow.push({ id, n: n - gained });
  };
  if (o.partner) {
    if ((o.packs || 0) >= 3 && rng() < 0.4) add(common, 1);
    return result();
  }
  if (o.endless) {
    if ((o.elapsed || 0) >= 60 && rng() < 0.45) add(common, 1);
    return result();
  }
  const stars = Math.max(0, Math.min(3, o.stars | 0)), stage = Math.max(1, o.stage | 0);
  if (stars < 1) return result();
  if (rng() < Math.min(0.95, 0.35 + 0.1 * stars + stage * 0.01)) add(common, stars >= 3 ? 2 : 1);
  const pity = state.craftPity[shop] || 0;
  const rareChance = stage >= CRAFT_STAGES.rare ? Math.min(0.6, 0.06 + 0.04 * stars + stage * 0.008) : 0.03 * stars;
  if (pity + 1 >= RARE_PITY || rng() < rareChance) { add(rare, 1); state.craftPity[shop] = 0; }
  else state.craftPity[shop] = pity + 1;
  let egg = null;
  const e = eggFor(shop);
  if (e && stars >= 3 && stage >= CRAFT_STAGES.egg && !state.craftEggs.includes(e.id) && rng() < CRAFT_STAGES.eggChance) { state.craftEggs.push(e.id); egg = e; }
  return result(egg);
}

export function dropsText(drops) {
  return drops.map((d) => `${CRAFT_MAT[d.id]?.icon || ''}${CRAFT_MAT[d.id]?.name || d.id} ×${d.n}`).join('、');
}

// 制作
export function craftStatus(state, setId) {
  const set = CRAFT_SETS.find((s) => s.id === setId);
  if (!set) return { ok: false, reason: '没有这套特殊制作套装' };
  const pieces = ['h', 'd', 's', 'a', 'b'].map((p) => `${p}_${set.id}`);
  const owned = pieces.every((id) => state?.owned?.includes(id));
  const lack = Object.entries(set.mats).filter(([id, n]) => (state?.craftMats?.[id] || 0) < n).map(([id, n]) => ({ id, need: n, have: state?.craftMats?.[id] || 0 }));
  const coinsShort = Math.max(0, set.coins - (state?.coins || 0));
  return { ok: !owned && !lack.length && !coinsShort, owned, lack, coinsShort, set, pieces };
}
// 备料按实际件数计算，多出的同种材料不能填补另一种缺口。保底只计算关卡模式通关。
export function craftPlan(state, setId) {
  const status = craftStatus(state, setId);
  if (!status.set) return null;
  const total = Object.values(status.set.mats).reduce((n, need) => n + need, 0);
  const short = status.lack.reduce((n, row) => n + row.need - row.have, 0);
  const shops = CRAFT_SHOPS.map(shop => {
    const materials = matsOf(shop).map(mat => {
      const have = state.craftMats?.[mat.id] || 0, need = status.set.mats[mat.id] || 0;
      return { ...mat, have, need, missing: Math.max(0, need - have) };
    });
    const rareIn = Math.max(1, RARE_PITY - (state.craftPity?.[shop] || 0));
    return { shop, materials, rareIn, egg: eggFor(shop), collected: hasEgg(state, shop) };
  });
  const ingredients = shops.flatMap(row => row.materials).filter(mat => mat.need);
  return { ...status, shops, ingredients, total, ready: total - short };
}

export const craftTrackKey = set => 'craft:' + set.id;

// 只有目标存入现有的任务追踪栏。材料、工费和下一站始终从当前档推导。
export function trackedCraftPlan(state) {
  const key = state?.settings?.track;
  if (typeof key !== 'string' || !key.startsWith('craft:')) return null;
  const set = CRAFT_SETS.find(item => craftTrackKey(item) === key);
  if (!set) return null;
  const plan = craftPlan(state, set.id);
  if (plan.owned) return null;
  // 其他材料可以先备齐，避免一开始就卡在尚未建成的面包房。
  const missing = plan.ingredients.filter(m => m.missing);
  const next = missing.find(m => m.shop !== 'bakery') || missing[0];
  return { ...plan, next };
}

export function craftDropLines(state, { drops = [], overflow = [] }) {
  const lines = [];
  if (drops.length) lines.push(['特殊物品', dropsText(drops)]);
  if (overflow.length) lines.push(['库存已满，未入库', dropsText(overflow)]);
  const plan = drops.length && trackedCraftPlan(state);
  if (!plan) return lines;
  const { set, next, ready, total, coinsShort, ingredients } = plan;
  // 只报真正缩小了缺口的掉落，已经备够的同种材料不重复报喜。
  if (!drops.some(drop => ingredients.some(m => m.id === drop.id && m.have - drop.n < m.need))) return lines;
  const hint = next ? `${SHOPS[next.shop].name} · 还缺${next.name} ×${next.missing}`
    : coinsShort ? `材料已齐，工费还差 ${coinsShort} 噗灵` : '材料已齐，去裁缝铺制作';
  lines.push([`${set.name} · ${ready}/${total}`, hint]);
  return lines;
}

// 比较尚未制作的两张图纸。只看同时备齐需要的数量，不冻结库存，也不重复消耗已制成的套装。
export function compareCraftPlans(state, firstId, secondId) {
  if (firstId === secondId) return null;
  const first = craftStatus(state, firstId), second = craftStatus(state, secondId);
  if (!first.set || !second.set || first.owned || second.owned) return null;
  const ids = new Set([...Object.keys(first.set.mats), ...Object.keys(second.set.mats)]);
  const materials = [...ids].map(id => {
    const a = first.set.mats[id] || 0, b = second.set.mats[id] || 0;
    const have = state.craftMats?.[id] || 0;
    const missing = Math.max(0, a + b - have);
    return { ...CRAFT_MAT[id], a, b, have, missing, shared: !!(a && b) };
  });
  const coins = first.set.coins + second.set.coins;
  const coinsShort = Math.max(0, coins - (state.coins || 0));
  const short = materials.reduce((n, row) => n + row.missing, 0);
  return { first, second, materials, coins, coinsShort, short, bothReady: !coinsShort && !short };
}

// spend(n) 由调用方注入（游戏里是 state.spend，测试里可直接扣）；成功后五个部件进衣橱
export function craftSet(state, setId, spend) {
  const st = craftStatus(state, setId);
  if (!st.set) return st;
  if (!st.ok) return { ...st, reason: st.owned ? '这套已经做好了' : st.lack.length ? '特殊物品不够' : '噗灵不够' };
  if (!spend(st.set.coins)) return { ...st, ok: false, reason: '工费未扣，套装还没有制作' };
  for (const [id, n] of Object.entries(st.set.mats)) state.craftMats[id] -= n;
  for (const id of st.pieces) if (!state.owned.includes(id)) state.owned.push(id);
  if (state.settings?.track === craftTrackKey(st.set)) state.settings.track = '';
  return { ok: true, set: st.set, pieces: st.pieces };
}

// 存档校验（js/core/save-format.js 调用）：返回错误文本数组
export function validateCraftState(d) {
  const errors = [];
  const okNum = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
  if (d.craftMats !== undefined) {
    if (!d.craftMats || typeof d.craftMats !== 'object' || Array.isArray(d.craftMats)) errors.push('craftMats 应为记录对象');
    else for (const [id, n] of Object.entries(d.craftMats)) { if (!CRAFT_MAT[id]) errors.push('craftMats 含有未知物品'); else if (!okNum(n, 999)) errors.push('craftMats 数量无效'); }
  }
  if (d.craftPity !== undefined) {
    if (!d.craftPity || typeof d.craftPity !== 'object' || Array.isArray(d.craftPity)) errors.push('craftPity 应为记录对象');
    else for (const [id, n] of Object.entries(d.craftPity)) { if (!CRAFT_SHOPS.includes(id) || !okNum(n, RARE_PITY)) errors.push('craftPity 无效'); }
  }
  if (d.craftEggs !== undefined) {
    if (!Array.isArray(d.craftEggs) || d.craftEggs.length > CRAFT_EGGS.length || new Set(d.craftEggs).size !== d.craftEggs.length || d.craftEggs.some((id) => !CRAFT_EGGS.some((e) => e.id === id))) errors.push('craftEggs 无效');
  }
  return errors;
}
