// 随身百宝背包：全品类聚合料理、作物、牧场鲜货、制衣材料与珍藏信物、良种袋与家具仓库，支持搜索、四维排序、常用置顶与原位直接操作。
// 严守存档契约：置顶偏好独立存于 localStorage，所有经济与家园交互均走既有原子规则接口。
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { S, cropSellPrice, decorSellPrice, save, bus, getSaveScope, visitLocked } from '../core/state.js';
import { dishRecipient } from './chat/dishes.js';
import { applyHomesteadAction } from '../core/homestead-actions.js';
import { CROP, FRUIT, DECO, SHOPS, NPCS } from '../data.js';
import { cropIco, seedIco, decorIcon, coinIco, icon } from '../core/icons.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { RECIPE, PANTRY, parseDishKey, dishPrice } from '../shared/homestead.js';
import { createCropCounter, sellCrop } from './components/backpack-crops.js';
import { withMealReserve } from './components/meal-confirm.js';
import { CRAFT_MATS, CRAFT_EGGS } from '../shared/craft-mats.js';
import { townParkBrief, dispatchKitchenSupply } from '../shared/seaside-park.js';
import { createDish, createPantryItem } from '../models/homestead.js';
import { craftPanel } from '../live/craft-panel.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';

const QUALITY_LABEL = { normal: '家常', tasty: '可口', fine: '精致' };
const SORT_MODES = [
  { id: 'default', label: '默认' }, { id: 'count', label: '按数量' },
  { id: 'worth', label: '按总价' }, { id: 'pin', label: '置顶优先' },
];
const CAT_DEFS = [
  { id: 'dish', chip: '料理', title: '手作料理', empty: '背包里还没有手作料理。用后院鲜果或牧场蛋奶去「家庭厨房」烹调第一道菜吧！' },
  { id: 'crop', chip: '作物', title: '作物', empty: '背包里还没有作物或鲜果，先去后院菜地与果园收获吧。' },
  { id: 'pantry', chip: '牧产', title: '牧场鲜货', empty: '还没有牧场鲜货。在家园摆放鸡舍或畜棚并领养小动物，喂食照料即可收获蛋奶绒毛。' },
  { id: 'mat', chip: '材料', title: '制衣与珍藏', empty: '还没有制衣材料或镇店信物。前往小镇六家店铺闯关营业即可掉落专属材料与彩蛋信物！' },
  { id: 'seed', chip: '种子', title: '免费种子', empty: '目前没有免费良种袋。日常签到与活动会赠送良种，播种时若无存货也可直接购买。' },
  { id: 'decor', chip: '家具', title: '家具仓库', empty: '仓库里没有闲置家具。装修时收起不摆的家具，或用游园奖券兑换摆件都会存进这里。' },
];
const PANTRY_BADGES = {
  egg: ['🥚', '#fffdf8', '#faecd6', '#e4c391'], egg_prime: ['🥚', '#fffef6', '#fae4b8', '#e2b04a'],
  duck_egg: ['🥚', '#f9fffc', '#def2ea', '#9ecbbd'], duck_egg_prime: ['🥚', '#f9fffb', '#d4efe3', '#72b89d'],
  milk: ['🥛', '#fafdff', '#e2f1fb', '#aacbe3'], milk_prime: ['🥛', '#fffef8', '#faebc6', '#dfb155'],
  goat_milk: ['🥛', '#fcfaff', '#ebe3f8', '#c2b0e0'], goat_milk_prime: ['🥛', '#fffdf8', '#f5e4fa', '#cfa2dc'],
  yogurt: ['🍨', '#fffdf9', '#fce6ef', '#e8b2c6'], cheese: ['🧀', '#fffdf6', '#fae6b6', '#e2b24c'],
  wool: ['🧶', '#fffdf9', '#f5ecf2', '#d9c4d2'], wool_prime: ['🧶', '#fffef7', '#faebd0', '#e0b458'],
  rabbit_fur: ['☁️', '#fffdfd', '#f9e8f0', '#e5bdd0'], rabbit_fur_prime: ['☁️', '#fffef8', '#fae8cf', '#e0b35c'],
  alpaca_fiber: ['🧣', '#fffdf8', '#f7e5d2', '#ddb692'], alpaca_fiber_prime: ['🧣', '#fffef6', '#fae3b8', '#dfad4b'],
  feed: ['🌾', '#fbfff9', '#e3f3dc', '#add3b0'],
};
const PHOTO_GEARS = [
  { id: 'camera', glyph: '📷', name: '莱拉小镇相机', note: '随身快门', spec: '50mm 光学标头 · 胶片滤镜与纪念相框', desc: '莱拉调校的随身光学相机，可在小镇漫步时随时开启取景器、切换氛围滤镜并冲印纪念相片。', story: '莱拉常说照片不会骗人，它只是比你记得更清楚。把相机装进随身背包，遇到好看的晚霞随时都能咔嚓一张。' },
  { id: 'stick', glyph: '🤳', name: '广角自拍杆', note: '广角变焦', spec: '18-70mm 广角变焦 · 远近自由构图', desc: '轻巧结实的伸缩自拍云台杆，拍照时拖动变焦条即可把身后的整片花海与建筑一起收进画幅。', story: '以前自拍总拍不全裁缝铺的大剪刀招牌，自从添置了这支广角杆，连站在屋檐上的大喵都能一块儿入镜。' },
  { id: 'tripod', glyph: '📐', name: '延时落地三脚架', note: '延时留影', spec: '胡桃木稳固云台 · 3 秒延时全身合照', desc: '可随时支在地面上的便携三脚架，放下支架后从容走入景中，倒数三秒自动定格全身穿搭与好友合影。', story: '胡桃木脚管配黄铜锁扣，踩在石板路或草坪上都稳稳当当，是一个人也能拍出时尚大片的好帮手。' },
];

const svgBadge = (glyph, bg1 = '#fffdf9', bg2 = '#fae6ef', ring = '#e5cad6', fontSize = 40) =>
  'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><radialGradient id="g" cx="50%" cy="36%" r="64%"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></radialGradient></defs><rect x="6" y="6" width="84" height="84" rx="24" fill="url(#g)" stroke="#ffffff" stroke-width="4"/><rect x="8" y="8" width="80" height="80" rx="22" fill="none" stroke="${ring}" stroke-width="2" opacity="0.72"/><text x="48" y="53" text-anchor="middle" dominant-baseline="central" font-size="${fontSize}">${glyph}</text></svg>`);
const pantryThumb = id => icon(`homestead:pantry:${id}`, () => createPantryItem(id), { pitch: 0.46, yaw: 0.5, size: 192, zoom: 0.92 });
const shopLabel = (id) => SHOPS[id]?.name || (id === 'bistro' ? '奇妙料理屋' : id === 'bakery' ? '麦香面包房' : id);
const dishThumb = (recipeId, quality = 'normal', variant = 'plain') =>
  icon(`homestead:dish:${recipeId}:${quality}:${variant}`, () => createDish(recipeId, { quality, variant: variant === 'milky' ? 'milk' : 'base' }), { pitch: 0.58, yaw: 0.5, size: 192, zoom: 0.92 });
const posInt = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 0; };
const VISIT_DENY_MSG = '正在好友家做客，暂不可变动背包存档物品';

function pinKey(scope = getSaveScope()) { return 'nikki-bp-pins:' + (scope || 'default'); }
function getPins(scope = getSaveScope()) {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(pinKey(scope)) || '[]');
    return Array.isArray(parsed) ? [...new Set(parsed.filter((k) => typeof k === 'string' && k.length > 0 && k.length <= 120))] : [];
  } catch { return []; }
}
function setPins(pins, scope = getSaveScope()) {
  const clean = [...new Set((Array.isArray(pins) ? pins : []).filter((k) => typeof k === 'string' && k.length > 0 && k.length <= 120))].slice(0, 120);
  try { globalThis.localStorage?.setItem(pinKey(scope), JSON.stringify(clean)); } catch { /* ignore quota */ }
  return clean;
}
function togglePin(itemKey, scope = getSaveScope()) {
  if (typeof itemKey !== 'string' || !itemKey) return { pinned: false, pins: getPins(scope) };
  const cur = getPins(scope), exists = cur.includes(itemKey);
  return { pinned: !exists, pins: setPins(exists ? cur.filter((k) => k !== itemKey) : [itemKey, ...cur], scope) };
}

function collectInventory(state = S, opts = {}) {
  const s = state || {}, hot = opts?.hotCrop || null;
  const rawPins = opts?.pins != null ? (opts.pins instanceof Set ? [...opts.pins] : opts.pins) : getPins(opts?.scope);
  const pinSet = new Set(Array.isArray(rawPins) ? rawPins : []);

  const dishes = Object.entries(s.homestead?.dishes || {}).filter(([k, n]) => posInt(n) > 0 && parseDishKey(k)).map(([k, n]) => {
    const count = posInt(n), parsed = parseDishKey(k), def = RECIPE[parsed.recipe] || {};
    const qName = QUALITY_LABEL[parsed.quality] || '家常', milky = parsed.variant === 'milky';
    const price = dishPrice(k), worth = price * count, key = 'dish:' + k;
    return {
      key, id: k, cat: 'dish', catLabel: '手作料理', n: count,
      rawName: def.name || parsed.recipe, name: `${def.name || parsed.recipe}${milky ? '·奶香' : ''}`,
      quality: parsed.quality, variant: parsed.variant, qualityLabel: qName, badge: `🍱 ${qName}品质${milky ? ' · 奶香' : ''}`,
      ico: opts?.skipIcons ? svgBadge('🍱') : dishThumb(parsed.recipe, parsed.quality, parsed.variant),
      price, worth, hot: false, featured: parsed.quality === 'fine' || milky, pinned: pinSet.has(key),
      note: `${qName} · 单价 ${price}`, sub: `家庭厨房料理 · ${qName}${milky ? ' · 奶香变体' : ''} · 库存 ×${count} · 单价 ${price} 噗灵`,
      desc: def.desc || '', story: def.story || '',
    };
  });

  const crops = Object.entries(s.crops || {}).filter(([id, n]) => posInt(n) > 0 && (CROP[id] || FRUIT[id])).map(([id, n]) => {
    const count = posInt(n), def = CROP[id] || FRUIT[id] || {}, isHot = Boolean(hot && id === hot);
    const price = cropSellPrice(id, isHot), worth = price * count, key = 'crop:' + id;
    return {
      key, id, cat: 'crop', catLabel: '作物鲜果', n: count, rawName: def.name || id, name: def.name || id,
      badge: isHot ? '限时高价收购' : (def.tree ? `${def.tree}鲜果` : '田园收获'),
      ico: opts?.skipIcons ? svgBadge('🌾') : cropIco(id), price, worth, hot: isHot, featured: isHot, pinned: pinSet.has(key),
      note: isHot ? '高价收购中' : `售价 ${price}`, sub: `回收单价 ${price} 噗灵`,
      desc: def.desc || def.tip || '', story: def.story || '',
    };
  });

  const pantry = Object.entries(s.homestead?.pantry || {}).filter(([id, n]) => posInt(n) > 0 && PANTRY[id]).map(([id, n]) => {
    const count = posInt(n), def = PANTRY[id], price = Number(def.sell) || 0;
    const worth = price * count, isPrime = id.endsWith('_prime'), key = 'pantry:' + id;
    const [glyph, b1, b2, ring] = PANTRY_BADGES[id] || ['🥛', '#fafdff', '#e2f1fb', '#aacbe3'];
    return {
      key, id, cat: 'pantry', catLabel: '牧场鲜货', n: count, rawName: def.name, name: def.name,
      badge: isPrime ? '优选牧产' : (price > 0 ? '牧场鲜货' : '牧场口粮'),
      ico: opts?.skipIcons ? svgBadge(glyph, b1, b2, ring) : pantryThumb(id), price, worth, hot: false, featured: isPrime, pinned: pinSet.has(key),
      note: price > 0 ? `${isPrime ? '优选 · ' : '售价 '}${price}` : '牧场口粮',
      sub: `牧场物产（${def.source}） · 库存 ×${count}${price > 0 ? ` · 单价 ${price} 噗灵` : ' · 动物营养口粮'}`,
      desc: def.desc || '', story: def.story || '',
    };
  });

  const mats = [];
  for (const m of CRAFT_MATS) {
    const count = posInt(s.craftMats?.[m.id]);
    if (count <= 0) continue;
    const sName = shopLabel(m.shop), key = 'mat:' + m.id;
    mats.push({
      key, id: m.id, subKind: 'mat', cat: 'mat', catLabel: '制衣与珍藏', n: count,
      rawName: m.name, name: m.rare ? `★ ${m.name}` : m.name,
      badge: m.rare ? `★ 稀有材料 · ${sName}` : `🧶 制衣材料 · ${sName}`,
      ico: svgBadge(m.icon, '#fffdf9', m.rare ? '#faebd0' : '#f9e6f0', m.color || '#e5cad6'),
      price: 0, worth: 0, hot: false, featured: Boolean(m.rare), rare: Boolean(m.rare), pinned: pinSet.has(key),
      note: `${sName}${m.rare ? ' · ★稀有' : ''}`, sub: `${sName}关卡掉落 · ${m.rare ? '★稀有制衣材料' : '制衣材料'} · 库存 ×${count}`,
      desc: `在「${sName}」经营过关收集的专属制衣材料，可在星梦裁缝铺特殊制作台缝制五星套装。`, story: '',
    });
  }
  if (Array.isArray(s.craftEggs)) {
    for (const e of CRAFT_EGGS) {
      if (!s.craftEggs.includes(e.id)) continue;
      const sName = shopLabel(e.shop), key = 'egg:' + e.id;
      mats.push({
        key, id: e.id, subKind: 'egg', cat: 'mat', catLabel: '制衣与珍藏', n: 1, rawName: e.name, name: e.name,
        badge: '🏆 镇店信物 · +3% 营业加成', ico: svgBadge(e.icon, '#fffef8', '#fae8c2', '#e2b44f', 28),
        price: 0, worth: 0, hot: false, featured: true, pinned: pinSet.has(key), note: '+3% 营业加成',
        sub: `${sName}镇店彩蛋信物 · 永久珍藏 · +3% 营业加成`,
        desc: `「${sName}」高星通关获得的镇店信物，持有后该店营业收入永久 +3%。`, story: e.story || '',
      });
    }
  }
  for (const gDef of PHOTO_GEARS) {
    if (!s.live?.photo?.[gDef.id]) continue;
    const key = 'gear:' + gDef.id;
    mats.push({
      key, id: gDef.id, subKind: 'gear', cat: 'mat', catLabel: '制衣与珍藏', n: 1, rawName: gDef.name, name: gDef.name,
      badge: '📷 随身摄影器材', ico: svgBadge(gDef.glyph, '#fafdff', '#dff0fa', '#9ac3e2'),
      price: 0, worth: 0, hot: false, featured: false, pinned: pinSet.has(key), note: gDef.note,
      sub: `莱拉摄影工坊器材 · ${gDef.spec}`, desc: gDef.desc, story: gDef.story,
    });
  }

  const seeds = Object.entries(s.seeds || {}).filter(([id, n]) => posInt(n) > 0 && CROP[id] && !FRUIT[id]).map(([id, n]) => {
    const count = posInt(n), def = CROP[id] || {}, equipped = s.seed === id, key = 'seed:' + id;
    return {
      key, id, cat: 'seed', catLabel: '良种袋', n: count, rawName: `${def.name || id}种子`, name: `${def.name || id}种子`,
      badge: equipped ? '🌱 当前播种中' : '🌱 免费良种袋', ico: opts?.skipIcons ? svgBadge('🌱') : seedIco(id),
      price: 0, worth: 0, hot: false, featured: equipped, equipped, pinned: pinSet.has(key), note: equipped ? '🌱当前播种中' : `×${count}`,
      sub: `晴风农庄良种袋 · 库存 ×${count}${equipped ? ' · 🌱当前播种中' : ''}${def.tip ? ' · ' + def.tip : ''}`,
      desc: def.desc || def.tip || '', story: def.story ? `【良种札记】${def.story}` : '',
    };
  });

  const decor = Object.entries(s.decor || {}).filter(([id, n]) => posInt(n) > 0 && DECO[id]).map(([id, n]) => {
    const count = posInt(n), def = DECO[id], sizeStr = `${def.size?.[0] || 1}×${def.size?.[1] || 1} 格`;
    const beautyVal = def.beauty || 0, price = def.dyeReward ? 0 : decorSellPrice(id), worth = price * count, key = 'decor:' + id;
    return {
      key, id, cat: 'decor', catLabel: '家具仓库', n: count, rawName: def.name, name: def.name,
      badge: `🪑 占地 ${sizeStr} · 美化度 +${beautyVal}`, ico: opts?.skipIcons ? svgBadge('🪑') : decorIcon(id),
      price, worth, hot: false, featured: Boolean(def.giantCrop), pinned: pinSet.has(key),
      note: `美化度 +${beautyVal} · ${sizeStr}`, sub: `家园摆设仓库 · 库存 ×${count} · 占地 ${sizeStr} · 美化度 +${beautyVal}`,
      desc: def.desc || `闲置家园摆设，占地 ${sizeStr}，摆放后家园美化度 +${beautyVal}。`, story: def.story || '',
    };
  });

  const byCat = { dish: dishes, crop: crops, pantry, mat: mats, seed: seeds, decor };
  const all = [...dishes, ...crops, ...pantry, ...mats, ...seeds, ...decor];
  const totalWorth = all.reduce((sum, x) => sum + (Number(x.worth) || 0), 0);
  const cropWorth = crops.reduce((sum, x) => sum + (Number(x.worth) || 0), 0);
  return { all, byCat, dishes, crops, pantry, mats, seeds, decor, totalWorth, cropWorth };
}

function sortItems(items, sortMode = 'default', pins = null) {
  const list = Array.isArray(items) ? items : [];
  const pinSet = pins ? (pins instanceof Set ? pins : new Set(Array.isArray(pins) ? pins : [])) : null;
  return list
    .map((item, idx) => ({ item: pinSet ? { ...item, pinned: pinSet.has(item.key) } : item, idx }))
    .sort((a, b) => {
      const dp = Number(Boolean(b.item.pinned)) - Number(Boolean(a.item.pinned));
      if (dp) return dp;
      if (sortMode === 'count') return (b.item.n - a.item.n) || ((b.item.worth || 0) - (a.item.worth || 0)) || (a.idx - b.idx);
      if (sortMode === 'worth') return ((b.item.worth || 0) - (a.item.worth || 0)) || ((b.item.price || 0) - (a.item.price || 0)) || (b.item.n - a.item.n) || (a.idx - b.idx);
      if (sortMode === 'pin') {
        return (Number(Boolean(b.item.hot)) - Number(Boolean(a.item.hot)))
          || (Number(Boolean(b.item.featured)) - Number(Boolean(a.item.featured)))
          || ((b.item.worth || 0) - (a.item.worth || 0)) || (b.item.n - a.item.n) || (a.idx - b.idx);
      }
      return a.idx - b.idx;
    })
    .map((x) => x.item);
}

function filterItems(items, { cat = 'all', query = '' } = {}) {
  const base = !cat || cat === 'all' ? (items || []) : (items || []).filter((x) => x.cat === cat);
  const q = String(query || '').trim().toLowerCase();
  return !q ? base : base.filter((x) => [x.name, x.rawName, x.catLabel, x.badge, x.note, x.sub, x.desc, x.story]
    .some((field) => String(field || '').toLowerCase().includes(q)));
}

function equipSeed(state = S, id = '', ui = null) {
  if (state === S && visitLocked()) return { ok: false, message: VISIT_DENY_MSG };
  if (!id || !CROP[id] || FRUIT[id]) return { ok: false, message: '该品种不能设为农田播种种子' };
  if (posInt(state?.seeds?.[id]) <= 0) return { ok: false, message: '背包里没有这份良种袋' };
  state.seed = id;
  if (state === S) { save(); bus.emit('seed'); ui?.refreshSeeds?.(); }
  return { ok: true, id, message: `🌱 已将「${CROP[id].name}种子」设为当前手持播种种子` };
}

export function backpackPanel(initialSelKey = null, opts = {}) {
  const g = this.game, vs = g?.visitSession;
  if (!g || g.town?.decor?.active || vs?._photoOn || vs?._entering || vs?._leaving || (g.busy && !opts?.allowInPark)) return;
  const ui = this;
  const outerBack = opts?.onBack ? { onBack: opts.onBack, backLabel: opts.backLabel } : this._pendingModalBack;
  if (this._pendingModalBack) this._pendingModalBack = null;

  let catFilter = opts?.view?.category || 'all', sortIdx = opts?.view?.sort || 0;
  let searchQuery = opts?.view?.query || '', selKey = initialSelKey || null;
  let selectedNpcId = 'momo', m = null, closed = false, recipient = null;

  const summaryHost = h('div', { class: 'bp-summary' });
  const bentoHost = h('div', {
    class: 'bp-bento bp-bento-bar bp-actions', role: 'group', 'aria-label': '收获与料理', onkeydown: navigateButtonGrid,
  });
  const chipsHost = h('div', { class: 'bp-filter-chips', role: 'group', 'aria-label': '库存分类', onkeydown: navigateButtonGrid });
  const searchInput = h('input', {
    type: 'search', class: 'bp-search', 'data-bp-search': '', maxlength: '80', value: searchQuery, placeholder: '搜索物品', 'aria-label': '搜索背包物品和功效', autocomplete: 'off',
    oninput: (e) => { const v = String(e.currentTarget.value || '').slice(0, 80); if (e.currentTarget.value !== v) e.currentTarget.value = v; searchQuery = v; render(true); },
    onkeydown: (e) => {
      if (e.key === 'Escape' && (searchQuery || searchInput.value)) {
        e.preventDefault(); e.stopPropagation(); searchQuery = ''; searchInput.value = ''; audio.sfx('tab'); render(true);
      }
    },
  });
  const sortBtn = h('button', { type: 'button', class: 'bp-sort-btn', 'data-bp-sort': '', onclick: click((e) => { sortIdx = (sortIdx + 1) % SORT_MODES.length; feel.cue('ui_tick', { sfx: '', el: e?.currentTarget }); render(true); }, 'tab') });
  const filterRow = h('div', { class: 'bp-filter-row', 'aria-label': '库存分类筛选、搜索与排序' }, chipsHost, h('div', { class: 'bp-toolbar' }, searchInput, sortBtn));
  const contentHost = h('div', { class: 'bp-content' });
  const body = h('div', { class: 'backpack', 'data-backpack-modal': '1' }, summaryHost, bentoHost, filterRow, contentHost);
  const findCell = (k) => (k ? [...body.querySelectorAll('[data-bp-cell]')].find((el) => el.dataset?.bpCell === k) : null);

  const reopenSelf = (focusSel = null) => {
    const view = { category: catFilter, sort: sortIdx, query: searchQuery };
    const nextOpts = { focusSel, view, ...(opts?.allowInPark ? { allowInPark: true } : {}) };
    return outerBack ? ui.withBack(outerBack.onBack, outerBack.backLabel, () => ui.backpackPanel(selKey, nextOpts)) : ui.backpackPanel(selKey, nextOpts);
  };
  const openWithBack = (fn) => { m?.close(true); ui.withBack(() => reopenSelf(), '随身背包', fn); };
  const flyCoinsFrom = (el, count = 4) => { const r = el?.getBoundingClientRect?.(); if (r && typeof ui.flyCoins === 'function') ui.flyCoins(r.left + r.width / 2, r.top, Math.min(10, Math.max(3, count))); };
  const cell = (item) => {
    const label = item.key.startsWith('seed:') ? item.name : `${item.name} ×${item.n}`;
    return h('button', {
      class: 'bp-cell bento-tile' + (item.hot ? ' hot' : '') + (item.pinned ? ' pinned' : '') + (selKey === item.key ? ' sel' : ''),
      'data-bp-cell': item.key, ...(selKey === item.key ? { 'data-modal-autofocus': '' } : {}),
      tabindex: selKey === item.key ? '0' : '-1', 'aria-pressed': String(selKey === item.key),
      onclick: click((e) => { selKey = item.key; feel.cue('ui_tick', { sfx: '', el: e?.currentTarget }); render(); }, 'tab'),
      onkeydown: (e) => {
        if (!navigateButtonGrid(e, contentHost, '[data-bp-cell]')) return;
        selKey = document.activeElement.dataset.bpCell;
        render();
      },
    }, h('img', { src: item.ico, alt: '' }), h('div', { class: 'bp-cell-info' },
      h('b', {}, item.pinned ? `★ ${label}` : label), h('span', {}, item.note)));
  };

  const actBtn = (label, act, cls, fn, extra = {}) => h('button', {
    type: 'button', class: cls, 'data-bp-item-act': act, ...extra,
    onclick: click(e => { if (!closed && body.contains(e.currentTarget)) fn(e); }, 'tab'),
  }, label);

  const counter = createCropCounter(ui, {
    actBtn, flyCoinsFrom, openWithBack, isCurrent: button => !closed && body.contains(button), render: () => render(), selected: () => selKey,
  });

  const buildItemActions = (cur, { canGoScene, canDecorHere }) => {
    const nodes = [];
    const finishHomestead = (action, button, { coin = false, reward = false } = {}) => {
      if (visitLocked()) { audio.sfx('error'); ui.toast(VISIT_DENY_MSG); return { ok: false, message: VISIT_DENY_MSG }; }
      const res = applyHomesteadAction(action);
      if (!res?.ok) { audio.sfx('error'); ui.toast(res?.message || '操作未完成'); return res; }
      if (coin) { feel.cue('coin_gain', { sfx: 'coin', el: button }); bus.emit('coins'); flyCoinsFrom(button, 4); }
      else feel.cue('ui_confirm', { sfx: 'fanfare', el: button });
      ui.toast(res.message, { ...(coin ? { icon: coinIco() } : {}), ...(reward ? { kind: 'live-reward' } : {}) });
      render();
      return res;
    };
    const runHomestead = (action, e, feedback) => {
      const source = S, button = e.currentTarget;
      const commit = () => finishHomestead(action, button, feedback);
      if (cur.cat !== 'pantry' || visitLocked()) return commit();
      return withMealReserve(ui, source, action, {
        isCurrent: () => !closed && source === S && selKey === cur.key && body.contains(button),
        onChange: message => { ui.toast(message); render(); },
        commit,
      });
    };

    if (cur.cat === 'crop') return counter.cropActions(cur, canGoScene);
    if (cur.cat === 'dish') {
      nodes.push(actBtn('品尝一口', 'eat', 'btn sm', (e) => runHomestead({ type: 'eat', key: cur.id }, e, { reward: true })));
      recipient ||= dishRecipient(ui, { class: 'bp-inline-select', 'data-bp-friend-select': '' });
      const share = actBtn('送给好友', 'share-friend', 'btn gold sm', () => {
        void recipient.share(cur.id, () => !closed && body.contains(share) && selKey === cur.key, () => {
          feel.cue('coin_gain', { sfx: 'coin', el: share });
          flyCoinsFrom(share);
          render();
        });
      });
      nodes.push(h('div', { class: 'bp-act-group' }, recipient.picker, share,
        typeof ui.friendsPanel === 'function' && actBtn('好友私聊', 'open-friend-chat', 'btn alt sm', () => {
          const friendId = recipient.selected()?.userId || '';
          openWithBack(() => ui.friendsPanel({ tab: 'chat', friendId, shareDishKey: cur.id }));
        })));

      const knownList = [{ id: 'momo', name: '大喵' }, ...NPCS.filter((n) => (S.npc?.[n.id]?.t || 0) > 0)];
      if (!knownList.some((n) => n.id === selectedNpcId)) selectedNpcId = 'momo';
      const npcSelect = h('select', {
        class: 'bp-inline-select', 'aria-label': '选择赠礼居民', 'data-bp-npc-select': '',
        onchange: (e) => { selectedNpcId = e.currentTarget.value || 'momo'; },
      }, ...knownList.map((n) => h('option', { value: n.id, selected: n.id === selectedNpcId }, n.name)));

      nodes.push(
        h('div', { class: 'bp-act-group' }, npcSelect, actBtn('送给居民', 'gift-npc', 'btn alt sm',
          (e) => runHomestead({ type: 'gift', key: cur.id, resident: npcSelect.value || selectedNpcId || 'momo' }, e, { reward: true }))),
        actBtn(`出售 1 份 (+${fmt(cur.price)})`, 'sell-dish', 'btn alt sm',
          (e) => runHomestead({ type: 'sellDish', key: cur.id, count: 1 }, e, { coin: true })));
    } else if (cur.cat === 'pantry') {
      if (cur.id === 'milk' || cur.id === 'milk_prime') {
        const milkStock = (S.homestead?.pantry?.milk || 0) + (S.homestead?.pantry?.milk_prime || 0);
        nodes.push(
          actBtn('发酵酸奶', 'process-yogurt', 'btn sm', (e) => runHomestead({ type: 'process', item: 'yogurt', count: 1 }, e, { reward: true }), { disabled: milkStock < 1 }),
          actBtn(milkStock < 2 ? '凝制奶酪 (需2奶)' : '凝制奶酪', 'process-cheese', 'btn gold sm',
            (e) => runHomestead({ type: 'process', item: 'cheese', count: 1 }, e, { reward: true }),
            { disabled: milkStock < 2, title: milkStock < 2 ? '需要至少 2 份鲜奶才能凝制奶酪' : '消耗 2 份鲜奶凝制 1 份鲜奶酪' }));
      }
      if (cur.price > 0) nodes.push(actBtn(`出售 1 份 (+${fmt(cur.price)})`, 'sell-pantry', 'btn alt sm', (e) => runHomestead({ type: 'sellIngredient', item: cur.id, count: 1 }, e, { coin: true })));
      if (canGoScene && g.homesteadUI?.openRanch) nodes.push(actBtn('去牧场看看', 'go-ranch', 'btn alt sm', () => openWithBack(() => g.homesteadUI.openRanch())));
    } else if (cur.cat === 'mat') {
      if ((cur.subKind === 'mat' || cur.subKind === 'egg') && canGoScene) nodes.push(actBtn('去特殊制作台', 'open-craft', 'btn gold sm', () => openWithBack(() => craftPanel(ui))));
      if (cur.subKind === 'gear' && canGoScene) nodes.push(h('span', { class: 'bp-lore-tip' }, '漫步小镇时点击右下角相机按钮，即可随时取景拍照留念'));
    } else if (cur.cat === 'seed') {
      const isCur = S.seed === cur.id;
      nodes.push(actBtn(isCur ? '当前播种中' : '设为当前播种种子', 'equip-seed', 'btn sm ' + (isCur ? 'alt' : 'gold'), (e) => {
        const res = equipSeed(S, cur.id, ui);
        if (!res.ok) { audio.sfx('error'); ui.toast(res.message); return; }
        feel.cue('ui_confirm', { sfx: 'click', el: e?.currentTarget }); ui.toast(res.message); render();
      }, { disabled: isCur }));
    } else if (cur.cat === 'decor' && canDecorHere) {
      nodes.push(actBtn('去装修摆放', 'go-decor', 'btn gold sm', () => openWithBack(() => g.openDecor())));
    }
    return nodes.filter(Boolean);
  };

  const renderLore = (cur, access) => {
    if (!cur) return null;
    const actions = buildItemActions(cur, access);
    return h('div', { class: 'bp-lore-card', 'data-bp-lore': cur.key },
      h('div', { class: 'bp-lore-head' },
        h('img', { src: cur.ico, alt: '' }),
        h('div', { class: 'bp-lore-meta' },
          h('div', { class: 'bp-lore-title-row' },
            h('strong', {}, cur.name),
            h('span', { class: 'bp-lore-badge' }, cur.badge),
            h('span', { class: 'bp-lore-badge stock' }, `库存 ×${cur.n}`),
            cur.price > 0 && h('span', { class: 'bp-lore-badge worth' }, `总估值 ${fmt(cur.worth)} 噗灵`)),
          h('span', {}, cur.sub)),
        h('button', {
          type: 'button', class: 'btn alt sm bp-pin-btn' + (cur.pinned ? ' on' : ''),
          'data-bp-pin': cur.key, 'aria-pressed': String(Boolean(cur.pinned)),
          onclick: click((e) => {
            const res = togglePin(cur.key);
            feel.cue('ui_tick', { sfx: '', el: e?.currentTarget });
            ui.toast(res.pinned ? `⭐ 已置顶常用「${cur.rawName || cur.name}」` : `已取消置顶「${cur.rawName || cur.name}」`);
            render();
          }, 'tab'),
        }, cur.pinned ? '★ 置顶' : '☆ 置顶')),
      actions.length > 0 && h('div', { class: 'bp-item-actions', 'data-bp-item-actions': cur.cat }, ...actions),
      cur.desc && h('p', { class: 'bp-lore-desc' }, cur.desc),
      cur.story && h('p', { class: 'bp-lore-story' }, cur.story));
  };

  const bentoCard = (act, cls, ico, num, title, sub, onClick) => h('button', {
    type: 'button', class: 'bp-bento-card bento-tile ' + cls, 'data-bp-act': act, title: `${title} · ${sub}`, onclick: click(onClick, 'tab'),
  }, h('span', { class: 'bp-bento-ico', 'aria-hidden': 'true' }, ico), h('strong', { class: 'bp-bento-title' }, title),
    h('span', { class: 'bp-bento-num' }, num), h('small', { class: 'bp-bento-sub' }, sub));

  const render = (resetList = false) => {
    const listTop = resetList ? 0 : contentHost.querySelector('.bp-sections')?.scrollTop || 0;
    const lastLore = contentHost.querySelector('[data-bp-lore]'), loreTop = lastLore?.scrollTop;
    const active = document.activeElement;
    const last = body.contains(active) ? active.dataset : null;
    const canGoScene = !g.busy && !visitLocked() && !g.town?.visitMode;
    const canDecorHere = Boolean(g.town?.canDecorate && canGoScene && !g.visitSession?.active);
    const hot = counter.currentHot(), hotDef = hot ? (CROP[hot] || FRUIT[hot]) : null;
    const sortMode = SORT_MODES[sortIdx]?.id || 'default';
    const inv = collectInventory(S, { hotCrop: hot }), allSorted = sortItems(inv.all, sortMode);
    const filtered = filterItems(allSorted, { cat: catFilter, query: searchQuery });

    if (!selKey || !filtered.some((x) => x.key === selKey)) selKey = filtered[0]?.key || allSorted[0]?.key || null;
    const curItem = filtered.find((x) => x.key === selKey) || null;
    const cropTotal = inv.crops.reduce((sum, x) => sum + x.n, 0), dishCount = inv.dishes.reduce((sum, x) => sum + x.n, 0);
    const parkBrief = townParkBrief(S), ownedCount = Array.isArray(S.owned) ? S.owned.length : 0;

    summaryHost.replaceChildren(...[
      h('span', { class: 'bp-coins' }, h('img', { src: coinIco(), alt: '' }), LOCAL_PLAY ? '∞' : fmt(Number(S.coins) || 0)),
      h('span', { class: 'bp-own' }, [`服饰 ${ownedCount} 件`, `料理 ${dishCount} 道`, `游园奖券 ${parkBrief.tickets} 张`].map(text => h('span', {}, text))),
      counter.summary(hot, hotDef, inv.totalWorth),
      canGoScene && h('div', { class: 'bp-head-actions' }, ...[
        h('button', { type: 'button', class: 'btn alt sm', 'data-bp-act': 'wardrobe', onclick: click(() => { m?.close(true); ui.withBack(() => reopenSelf('[data-bp-act="wardrobe"]'), '随身背包', () => g.openWardrobe('closet')); }, 'tab') }, '去衣橱'),
        canDecorHere && h('button', { type: 'button', class: 'btn alt sm', 'data-bp-act': 'decor', onclick: click(() => { m?.close(true); ui.withBack(() => reopenSelf('[data-bp-act="decor"]'), '随身背包', () => g.openDecor()); }, 'tab') }, '去装修'),
      ].filter(Boolean)),
    ].filter(Boolean));

    bentoHost.replaceChildren(...[
      canGoScene && !g.visitSession?.active && bentoCard('recycle', 'primary', svg('recycle'), `${cropTotal} 件`, '去回收小铺',
        '限时高价 · 每 5 分钟轮换', (e) => {
          feel.cue('ui_confirm', { sfx: '', el: e?.currentTarget }); m?.close(true);
          ui.visitRecycle(() => reopenSelf('[data-bp-act="recycle"]'), '随身背包');
        }),
      canGoScene && g.homesteadUI?.openKitchen && bentoCard('kitchen', '', svg('chef'), `${dishCount} 道`, '去厨房做料理',
        '家庭厨房烹调 · 鲜果蛋奶入菜', (e) => {
          feel.cue('ui_confirm', { sfx: '', el: e?.currentTarget }); m?.close(true);
          ui.withBack(() => reopenSelf('[data-bp-act="kitchen"]'), '随身背包', () => g.homesteadUI.openKitchen());
        }),
      bentoCard('park-supply', '', svg('ticket'), `${parkBrief.kitchenSupply} 份`, '直送甜品冷链',
        `换取游园奖券 · 当前 ${parkBrief.tickets} 张`, (e) => {
          if (visitLocked()) { audio.sfx('error'); ui.toast(VISIT_DENY_MSG); return; }
          const res = dispatchKitchenSupply(S);
          if (res.ok) { feel.cue('coin_gain', { sfx: 'coin', el: e?.currentTarget }); save(); bus.emit('coins'); ui.refreshBackpackBadge?.(); ui.refreshMenuBadges?.(); ui.toast(res.message, { kind: 'live-reward', life: 4200 }); render(); }
          else ui.toast(res.message, { life: 3600 });
        }),
    ].filter(Boolean));

    const filterDefs = [{ id: 'all', label: `全部 ${inv.all.length}` }, ...CAT_DEFS.map((c) => ({ id: c.id, label: `${c.chip} ${inv.byCat[c.id].length}` }))];
    chipsHost.replaceChildren(...filterDefs.map((f) => h('button', {
      type: 'button', class: 'bp-filter-chip' + (catFilter === f.id ? ' on' : ''), 'data-bp-filter': f.id, 'aria-pressed': String(catFilter === f.id),
      onclick: click((e) => { catFilter = (catFilter === f.id && f.id !== 'all') ? 'all' : f.id; feel.cue('ui_tick', { sfx: '', el: e?.currentTarget }); render(true); }, 'tab'),
    }, f.label)));
    sortBtn.textContent = `⇅ ${SORT_MODES[sortIdx].label}`;
    sortBtn.dataset.bpSortMode = sortMode;

    const sections = [], qTrim = searchQuery.trim(), qShow = qTrim.length > 24 ? qTrim.slice(0, 24) + '…' : qTrim;
    const pushGrid = (title, list, emptyText = '') => {
      if (title) sections.push(h('h3', {}, title));
      if (list.length) sections.push(h('div', { class: 'bp-grid' }, ...list.map(cell)));
      else if (emptyText) sections.push(h('p', { class: 'empty' }, emptyText));
    };
    if (qTrim) {
      if (filtered.length) pushGrid(`搜索结果（${filtered.length} 项）`, filtered);
      else sections.push(h('p', { class: 'empty' }, `没有找到与「${qShow}」匹配的物品，试试清空搜索词或切换「全部」分类。`));
    } else if (catFilter !== 'all') {
      const def = CAT_DEFS.find((c) => c.id === catFilter) || CAT_DEFS[0];
      pushGrid(def.title, filtered, def.empty);
    } else if (sortMode !== 'default' && filtered.length) pushGrid(`全部物品 · ${SORT_MODES[sortIdx].label}`, filtered);
    else if (!inv.all.length) {
      const guides = [
        ['作物', '在后院播种，收获后入包', cropIco('strawberry')],
        ['免费种子', '签到和活动可领取', seedIco('radish')],
        ['家具仓库', '收起的家具会放在这里', decorIcon('swing')],
      ];
      sections.push(h('div', { class: 'bp-empty-card', 'data-bp-empty-all': '' },
        h('div', { class: 'bp-empty-head' }, h('b', {}, '背包还是空的'), h('span', {}, '第一批收获可以直接卖出，也可以留作食材。')),
        h('div', { class: 'bp-empty-guides' }, guides.map(([title, tip, icon]) =>
          h('div', { class: 'bp-empty-guide' }, h('img', { src: icon, alt: '' }), h('h3', {}, title), h('span', {}, tip))))));
    } else {
      for (const c of CAT_DEFS) {
        const list = sortItems(inv.byCat[c.id], sortMode);
        if (list.length || ['crop', 'seed', 'decor'].includes(c.id)) pushGrid(c.title, list, c.empty);
      }
    }
    const loreEl = renderLore(curItem, { canGoScene, canDecorHere }), sameItem = lastLore?.dataset.bpLore === selKey;
    const list = h('div', { class: 'bp-sections' }, ...sections);
    contentHost.replaceChildren(...[list, loreEl].filter(Boolean));
    list.scrollTop = listTop;
    if (loreEl && sameItem) loreEl.scrollTop = loreTop;
    if (!last || body.contains(active)) return;
    const attr = ['bpFilter', 'bpAct', 'bpItemAct', 'bpPin', 'bpCell'].find(key => last[key]);
    const candidates = attr && (last.bpFilter || last.bpAct || sameItem)
      ? [...body.querySelectorAll('button')].find(btn => btn.dataset[attr] === last[attr] && !btn.disabled) : null;
    const focus = candidates || findCell(selKey) || searchInput;
    focus.focus({ preventScroll: true });
    focus.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  render();
  const offReset = bus.on('reset', () => m?.close(true)), offReplaced = bus.on('stateReplaced', () => { if (!closed && body.isConnected) render(); });
  m = this.modal(body, {
    ribbon: '随身背包', cls: 'live-modal', onBack: outerBack?.onBack, backLabel: outerBack?.backLabel,
    onEscape: () => (!searchQuery && !searchInput.value) ? false : (searchQuery = '', searchInput.value = '', audio.sfx('tab'), render(true), searchInput.focus({ preventScroll: true }), true),
    onClose: () => { closed = true; counter.stop(); offReset(); offReplaced(); },
  });
  counter.start();
  const target = opts?.focusSel ? body.querySelector(opts.focusSel) : findCell(selKey);
  target?.focus?.({ preventScroll: true });
  target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return m;
}
Object.assign(backpackPanel, { pinKey, getPins, setPins, togglePin, collectInventory, sortItems, filterItems, sellCrop, equipSeed, SORT_MODES, CAT_DEFS });
