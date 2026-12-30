// 衣橱 / 搭配小屋：3D 试衣间 + 服饰面板
import { THREE, cbox, box, cyl, group, mat, torus, mergeStatic } from '../core/kit.js';
import { Character, Momo, outfitToLook } from '../models/character.js';
import { SHOPS, CLOTHES, CLOTH, CATS, STYLES, SETS, DEFAULT_OUTFIT } from '../data.js';
import { S, bus, spend, addCoins, stat, save, styleBonus } from '../core/state.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, fmt, tween, ease } from '../core/util.js';
import { navigateButtonGrid } from './components/actions.js';
import { createIconLoader } from './components/lazy-icon.js';
import { wardrobeWorkBody } from './components/wardrobe-work.js';
import { clothIcon, coinIco, icon } from '../core/icons.js';
import { MOMO_CLOAKS, MOMO_CLOAK_IDS, momoCloak, normalizeMomoCloak, normalizeMomoOwned } from '../models/momo-cloaks.js';
import { ui, svg, priceTag } from './ui.js';
import { setEffectChip } from '../live/panels.js';
import { live } from '../live/api.js';
import { dailyFunKey } from '../shared/momo-fortune.js';
import { CRAFT_MAT, craftStatus } from '../shared/craft-mats.js';
import { openWardrobeContestPanel } from '../live/style-contest-panel.js';
import {
  openWardrobeView, toggleWardrobeTools, renderWardrobeTabs, renderWardrobeGrid, renderWardrobeFoot,
  renderWardrobeStyles, renderWardrobeSubjects, setWardrobeSubject, pickWardrobeMomo, wearWardrobeMomo,
  buyWardrobeMomo, openWardrobeShareCard, gotoWardrobeBoutique, openWardrobeAtelierPanel,
  openWardrobeWorkPanel, pickWardrobeCloth, buyWardrobeCloth,
} from '../live/dress-wardrobe-panels.js';
import { wardrobeFinder } from '../live/dress-wardrobe-find.js';

// ————————————————— 造型工坊（对比报告第 19 组切片） —————————————————
// 这一层只做「选择与展示」：不改变搭配赛评分与结算，也不动服饰/染色存档契约。
// 第 1 项：已印染裙面作为可试穿的材质卡（真实换上，数据来自 shared/dye 的 dressPrints）。
// 第 2 项：5 槽内可开关的小饰件（头饰/背饰在戴与不戴之间切换，偏好记在 S.wardrobeBook）。
// 第 3 项：无评分的穿搭主题与展示目标，达成只点亮展示徽章，不发奖励。
export const ATELIER_DETAILS = Object.freeze([
  Object.freeze({ cat: 'acc', name: '头饰', offId: 'a_none', label: '戴头饰' }),
  Object.freeze({ cat: 'back', name: '背饰', offId: 'b_none', label: '背饰' }),
]);

const ATELIER_HEX = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
// 色相环形距离（0..180），用于「发色/头饰与主题色呼应」这条可解释条件。
export function atelierHueDistance(a, b) {
  const ca = ATELIER_HEX(a), cb = ATELIER_HEX(b);
  if (!ca || !cb) return 180;
  const hue = (c) => {
    const max = Math.max(...c), min = Math.min(...c), d = max - min;
    if (!d) return 0;
    let h;
    if (max === c[0]) h = ((c[1] - c[2]) / d) % 6;
    else if (max === c[1]) h = (c[2] - c[0]) / d + 2;
    else h = (c[0] - c[1]) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const d = Math.abs(hue(ca) - hue(cb));
  return Math.round(Math.min(d, 360 - d));
}

// 主题只用现有数据可判定的条件：风格件数、部位是否佩戴、同套件数、跨套件数、发色呼应、预算区间。
export const ATELIER_THEMES = Object.freeze([
  Object.freeze({ id: 'tea', name: '午后茶会邀约', tone: '#ff9fbd', desc: '把裙摆理平整，再别上一枚小饰物，去露天茶座赴一场慢慢凉的茶。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'sweet', min: 2, label: '甜美风格单品至少 2 件' }),
      Object.freeze({ kind: 'wear', cat: 'acc', label: '戴一件头饰赴约' }),
      Object.freeze({ kind: 'budget', max: 2600, label: '整身价格不超过 2600 噗灵（饰品与套装混搭也够用）' }),
    ]) }),
  Object.freeze({ id: 'forest', name: '晨露森林漫步', tone: '#8fd9a8', desc: '露水还没干，挑一身能踩过苔石的衣服。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'fresh', min: 2, label: '清新风格单品至少 2 件' }),
      Object.freeze({ kind: 'mix', min: 2, label: '至少 2 个不同套装跨套混搭' }),
      Object.freeze({ kind: 'color', value: '#8fd9a8', tolerance: 70, label: '发色或头饰与森林绿相近（色相约 70° 内）' }),
    ]) }),
  Object.freeze({ id: 'gala', name: '星光剧院晚宴', tone: '#b39ddb', desc: '水晶灯亮起时，典雅的层次比闪亮更重要。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'elegant', min: 2, label: '典雅风格单品至少 2 件' }),
      Object.freeze({ kind: 'set', min: 3, label: '同一套装至少 3 件，保持整体感' }),
      Object.freeze({ kind: 'wear', cat: 'back', label: '披一件背饰走进剧院' }),
    ]) }),
  Object.freeze({ id: 'harbor', name: '海风码头假日', tone: '#5fa8ee', desc: '栈桥风大，利落的出行装比长裙更合适。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'cool', min: 2, label: '帅气风格单品至少 2 件' }),
      Object.freeze({ kind: 'wear', cat: 'back', label: '带一件背饰（相机包或钓竿都行）' }),
      Object.freeze({ kind: 'budget', max: 2200, label: '整身价格不超过 2200 噗灵' }),
    ]) }),
  Object.freeze({ id: 'reading', name: '书卷午后', tone: '#e0b778', desc: '靠窗的位置留给你，衣服要安静一点。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'elegant', min: 1, label: '典雅风格单品至少 1 件' }),
      Object.freeze({ kind: 'style', value: 'fresh', min: 1, label: '清新风格单品至少 1 件' }),
      Object.freeze({ kind: 'mix', min: 3, label: '至少 3 个不同套装的混搭' }),
    ]) }),
  Object.freeze({ id: 'picnic', name: '田园野餐日', tone: '#a8d08d', desc: '草地上坐下也不心疼的一身，口袋里还要留位置放三明治。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'fresh', min: 3, label: '清新风格单品至少 3 件' }),
      Object.freeze({ kind: 'wear', cat: 'back', label: '背一只野餐小包' }),
      Object.freeze({ kind: 'budget', max: 2400, label: '整身价格不超过 2400 噗灵' }),
    ]) }),
  Object.freeze({ id: 'morning', name: '运动清晨', tone: '#ffd24f', desc: '先绕小镇跑一圈，再回来照镜子。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'cool', min: 3, label: '帅气风格单品至少 3 件' }),
      Object.freeze({ kind: 'mix', min: 4, label: '至少 4 个不同套装的混搭' }),
      Object.freeze({ kind: 'wear', cat: 'acc', label: '戴一件轻便头饰' }),
    ]) }),
  Object.freeze({ id: 'lantern', name: '梦幻灯会', tone: '#f6a56b', desc: '一年只有一次的灯会，值得把最好看的那套穿上。',
    rules: Object.freeze([
      Object.freeze({ kind: 'style', value: 'sweet', min: 3, label: '甜美风格单品至少 3 件' }),
      Object.freeze({ kind: 'set', min: 3, label: '同一套装至少 3 件' }),
      Object.freeze({ kind: 'budgetMin', min: 2600, label: '整身价格不低于 2600 噗灵（盛装出场）' }),
    ]) }),
]);

// 造型工坊的持久化只放在自有的扩展字段里；缺失时按默认值读取，不改存档契约。
export const ATELIER_BOOK_DEFAULT = Object.freeze({ theme: 'tea', details: Object.freeze({ acc: true, back: true }), badges: Object.freeze([]) });

export function atelierBook(state) {
  const root = (state.wardrobeBook ||= {});
  const book = (root.atelier ||= {});
  if (!ATELIER_THEMES.some((t) => t.id === book.theme)) book.theme = ATELIER_BOOK_DEFAULT.theme;
  if (!book.details || typeof book.details !== 'object') book.details = { ...ATELIER_BOOK_DEFAULT.details };
  book.details = { acc: book.details.acc !== false, back: book.details.back !== false };
  if (!Array.isArray(book.badges)) book.badges = [];
  book.badges = [...new Set(book.badges.filter((id) => ATELIER_THEMES.some((t) => t.id === id)))];
  if (!book.saved || typeof book.saved !== 'object') book.saved = {};
  return book;
}
export function atelierTheme(id) { return ATELIER_THEMES.find((t) => t.id === id) || ATELIER_THEMES[0]; }

// 只看已拥有的部件，未购入的试穿件不计入主题条件（与搭配赛的 owned 过滤保持一致）。
export function atelierOutfit(state, preview = state.outfit) {
  const owned = new Set(state.owned || []);
  const usable = (cat, id) => !!id && owned.has(id) && CLOTH[id]?.cat === cat;
  const outfit = {};
  for (const { id: cat } of CATS) {
    const candidate = preview?.[cat], fallback = state.outfit?.[cat];
    outfit[cat] = usable(cat, candidate) ? candidate : usable(cat, fallback) ? fallback : DEFAULT_OUTFIT[cat];
  }
  return outfit;
}

function atelierItems(outfit, cloth) {
  return Object.values(outfit).map((id) => cloth[id]).filter((item) => item && item.acc !== 'none' && item.back !== 'none');
}
function atelierHueOf(outfit, cloth) {
  // 发色与头饰是最容易被看见的配色来源，选其中最接近主题色的一段。
  return [cloth[outfit.hair]?.color, cloth[outfit.acc]?.color, cloth[outfit.back]?.color].filter(Boolean);
}

export function atelierRuleResult(rule, ctx) {
  const { outfit, cloth, sets } = ctx;
  const items = atelierItems(outfit, cloth);
  switch (rule.kind) {
    case 'style': {
      const count = items.filter((item) => item.style === rule.value).length;
      return { ok: count >= rule.min, have: count, need: rule.min, text: `${count}/${rule.min} 件` };
    }
    case 'wear': {
      const id = outfit[rule.cat];
      const item = cloth[id];
      const ok = !!item && item.acc !== 'none' && item.back !== 'none';
      return { ok, have: ok ? 1 : 0, need: 1, text: ok ? `已佩戴：${item.name}` : '还没戴' };
    }
    case 'set': {
      const counts = {};
      for (const item of items) if (item.set) counts[item.set] = (counts[item.set] || 0) + 1;
      const best = Math.max(0, ...Object.values(counts));
      const setName = Object.keys(counts).find((id) => counts[id] === best);
      return { ok: best >= rule.min, have: best, need: rule.min, text: best ? `${best} 件 · ${sets[setName]?.name || setName}` : '0 件' };
    }
    case 'mix': {
      const values = new Set(items.map((item) => item.set || ('独' + (item.cat || ''))));
      const count = values.size;
      return { ok: count >= rule.min, have: count, need: rule.min, text: `${count} 个来源` };
    }
    case 'color': {
      const hues = atelierHueOf(outfit, cloth);
      const best = hues.length ? Math.min(...hues.map((hex) => atelierHueDistance(hex, rule.value))) : 180;
      return { ok: best <= rule.tolerance, have: best, need: rule.tolerance, text: best <= rule.tolerance ? `色相相差 ${best}°` : `最近相差 ${best}°` };
    }
    case 'budget': {
      const total = items.reduce((sum, item) => sum + (item.price || 0), 0);
      return { ok: total <= rule.max, have: total, need: rule.max, text: `${total} / ${rule.max} 噗灵` };
    }
    case 'budgetMin': {
      const total = items.reduce((sum, item) => sum + (item.price || 0), 0);
      return { ok: total >= rule.min, have: total, need: rule.min, text: `${total} / ${rule.min} 噗灵起` };
    }
    default:
      return { ok: false, have: 0, need: 1, text: '未知条件' };
  }
}

export function atelierThemeReport(theme, ctx) {
  const rules = theme.rules.map((rule) => ({ rule, result: atelierRuleResult(rule, ctx) }));
  const done = rules.filter((entry) => entry.result.ok).length;
  return { theme, rules, done, total: rules.length, complete: done === rules.length };
}

// 可试穿的材质卡：只列已经印染到某条裙子上的材质，换上是真实试穿（走同一套 fabricThumb）。
export function atelierMaterialCards(state) {
  const prints = state?.dye?.dressPrints;
  if (!prints || typeof prints !== 'object') return [];
  return Object.entries(prints)
    .filter(([id, print]) => CLOTH[id]?.cat === 'dress' && typeof print?.thumb === 'string')
    .map(([id, print]) => ({ dressId: id, dress: CLOTH[id], name: typeof print.name === 'string' && print.name.trim() ? print.name.trim() : '染坊印花', owned: (state.owned || []).includes(id) }));
}

// 第 4 项：个人穿搭册——命名、封面色、场合分类，最多 8 套，每套存五部位 ID。
export const ALBUM_OCCASIONS = Object.freeze([
  Object.freeze({ id: 'tea', name: '茶会' }),
  Object.freeze({ id: 'work', name: '上班' }),
  Object.freeze({ id: 'date', name: '约会' }),
  Object.freeze({ id: 'trip', name: '出游' }),
  Object.freeze({ id: 'home', name: '居家' }),
]);
export const ALBUM_COVERS = Object.freeze(['#ff9fbd', '#8fd9c4', '#ffd66a', '#b39ddb', '#8fb8ef', '#f6a56b']);
export const ALBUM_LIMIT = 8;
export const ALBUM_NAME_MAX = 12;
const OCCASION_IDS = new Set(ALBUM_OCCASIONS.map((o) => o.id));

export function albumRoot(state) {
  const root = (state.wardrobeBook ||= {});
  const album = (root.album ||= {});
  if (!Array.isArray(album.entries)) album.entries = [];
  if (!Array.isArray(album.wishlist)) album.wishlist = [];
  album.entries = album.entries
    .filter((entry) => entry && typeof entry === 'object' && entry.outfit && typeof entry.outfit === 'object')
    .slice(0, ALBUM_LIMIT)
    .map((entry) => ({
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim().slice(0, ALBUM_NAME_MAX) : '未命名造型',
      occasion: OCCASION_IDS.has(entry.occasion) ? entry.occasion : 'tea',
      cover: ALBUM_COVERS.includes(entry.cover) ? entry.cover : ALBUM_COVERS[0],
      at: Number.isSafeInteger(entry.at) && entry.at > 0 ? entry.at : 0,
      outfit: Object.fromEntries(CATS.map(({ id: cat }) => [cat, CLOTH[entry.outfit?.[cat]]?.cat === cat ? entry.outfit[cat] : DEFAULT_OUTFIT[cat]])),
    }));
  album.wishlist = [...new Set(album.wishlist.filter((id) => typeof id === 'string' && !!CLOTH[id]))].slice(0, 24);
  return album;
}
export function albumEntries(state) { return albumRoot(state).entries; }
export function albumWishlist(state) { return albumRoot(state).wishlist; }
export function albumEntry(state, index) { return albumRoot(state).entries[index]; }

// 第 5 项：从想要的服装直达来源条件。来源文本来自服饰自带的 hint/only 与套装故事，不改数据。
export function clothSource(item) {
  if (!item) return { kind: 'unknown', label: '未知来源', detail: '没有这件服饰的资料', price: 0 };
  if (DEFAULT_OUTFIT[item.cat] === item.id) return { kind: 'start', label: '初始拥有', detail: '开局就有的基础服饰', price: 0 };
  const hint = typeof item.hint === 'string' ? item.hint.trim() : '';
  if (item.only) return { kind: 'gift', label: '只送不卖', detail: hint || '只送不卖', price: 0 };
  if (hint.includes('搭配小屋')) return { kind: 'shop', label: '搭配小屋有售', detail: hint, price: item.price || 0 };
  if (hint.includes('活动')) return { kind: 'event', label: '活动获取', detail: hint, price: item.price || 0 };
  if (item.price > 0) return { kind: 'shop', label: '搭配小屋有售', detail: hint || `标价 ${item.price} 噗灵`, price: item.price };
  return { kind: 'start', label: '初始拥有', detail: hint || '开局就有的基础服饰', price: 0 };
}
// 未拥有的服饰按来源分组，并带上套装故事，方便从「想要」跳到「怎么拿」。
export function wishlistCandidates(state) {
  const owned = new Set(state.owned || []);
  return CLOTHES.filter((item) => !owned.has(item.id) && item.cat)
    .map((item) => ({ item, source: clothSource(item), set: item.set ? SETS[item.set] : null }))
    .sort((a, b) => (a.source.price || 0) - (b.source.price || 0));
}

// 第 6 项：材质辨识——同一套系统派生「光泽 / 厚薄 / 摆动」三档，并映射到衣橱灯光，让差别看得见。
export const MATERIAL_SHEEN = Object.freeze([{ id: 'matte', name: '哑光' }, { id: 'satin', name: '缎面' }, { id: 'sheer', name: '轻纱' }]);
export const MATERIAL_WEIGHT = Object.freeze([{ id: 'light', name: '轻盈' }, { id: 'medium', name: '适中' }, { id: 'heavy', name: '厚重' }]);
export const MATERIAL_SWAY = Object.freeze([{ id: 'still', name: '安静' }, { id: 'soft', name: '柔软' }, { id: 'flow', name: '飘动' }]);
// 灯光参数按主导材质档切换；数值只改衣橱舞台，不改角色模型与存档。
export const MATERIAL_MOODS = Object.freeze({
  matte: Object.freeze({ key: 2.35, rim: 0.85, rimColor: '#ffc2e0', hemi: 1.05 }),
  satin: Object.freeze({ key: 2.7, rim: 1.85, rimColor: '#ffe0ae', hemi: 0.95 }),
  sheer: Object.freeze({ key: 2.9, rim: 1.6, rimColor: '#d8ecff', hemi: 1.18 }),
});
const pickMaterial = (list, id) => list.find((entry) => entry.id === id) || list[0];
export function materialOf(item) {
  const text = `${item?.name || ''}${item?.desc || ''}${item?.note || ''}${item?.story || ''}`;
  const cat = item?.cat || 'dress';
  let sheen = 'matte', weight = 'medium', sway = 'soft';
  if (/纱|透|蕾丝|雪纺|薄|轻/.test(text)) sheen = 'sheer';
  else if (/缎|绸|丝|亮|金|银|珠|亮片/.test(text)) sheen = 'satin';
  if (cat === 'shoes' || /皮|厚|呢|绒|工装|靴/.test(text)) weight = 'heavy';
  else if (cat === 'hair' || /纱|丝|薄|轻/.test(text)) weight = 'light';
  if (/长裙|裙摆|飘带|披风|纱|花影|花瓣/.test(text)) sway = 'flow';
  else if (/短|利落|工装|靴|帽/.test(text)) sway = 'still';
  return {
    id: `${sheen}-${weight}-${sway}`,
    sheen: pickMaterial(MATERIAL_SHEEN, sheen),
    weight: pickMaterial(MATERIAL_WEIGHT, weight),
    sway: pickMaterial(MATERIAL_SWAY, sway),
    note: `${pickMaterial(MATERIAL_SHEEN, sheen).name} · ${pickMaterial(MATERIAL_WEIGHT, weight).name} · ${pickMaterial(MATERIAL_SWAY, sway).name}`,
  };
}
// 当前穿搭的材质构成：裙装为主导，空部位不计入，其余部位给出计数与一句判断。
export function outfitMaterials(outfit, cloth) {
  const items = Object.entries(outfit || {})
    .map(([cat, id]) => ({ cat, item: cloth?.[id] }))
    .filter((entry) => entry.item && entry.item.acc !== 'none' && entry.item.back !== 'none');
  const profiles = items.map((entry) => ({ ...entry, material: materialOf(entry.item) }));
  const sheen = {}; for (const entry of profiles) sheen[entry.material.sheen.id] = (sheen[entry.material.sheen.id] || 0) + 1;
  const dress = profiles.find((entry) => entry.cat === 'dress');
  const lead = dress || profiles.find((entry) => entry.cat === 'hair') || profiles[0];
  const mood = lead ? lead.material.sheen.id : 'matte';
  const mix = Object.keys(sheen).length >= 3 ? '三种光泽混搭，层次最丰富' : Object.keys(sheen).length === 2 ? '两种光泽交替，重点更清楚' : '同一光泽，整体最统一';
  return { profiles, lead: lead?.material || null, mood, sheen, mix };
}

// ——— 第 7 项：套装 vs 混搭的解释性反馈 ———
// 只解释这身为什么成立，不给套装件数发奖励、不参与搭配赛评分。
export const MIX_KINDS = Object.freeze({
  wholeSet: '整套出场', almostSet: '三件同套 + 异套收口', balanced: '两套对半混搭', scattered: '多套打散混搭',
});
export function outfitMixReport(outfit, ctx = {}) {
  const cloth = ctx.cloth || CLOTH, sets = ctx.sets || SETS;
  const items = Object.values(outfit || {})
    .map((id) => cloth?.[id])
    .filter((item) => item && item.acc !== 'none' && item.back !== 'none');
  const counts = new Map();
  for (const item of items) {
    const key = item.set || `solo:${item.cat || 'misc'}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const groups = [...counts.entries()]
    .map(([id, count]) => ({ id, name: id.startsWith('solo:') ? '无套装单品' : sets[id]?.name || id, count, solo: id.startsWith('solo:') }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const total = items.length;
  const top = groups[0] || { name: '无套装单品', count: 0, solo: true };
  const paired = groups.filter((group) => !group.solo && group.count >= 2).length;
  const singles = groups.filter((group) => group.count === 1).length;
  const kind = top.count >= 4 ? 'wholeSet'
    : top.count === 3 ? 'almostSet'
      : paired >= 2 ? 'balanced'
        : 'scattered';
  const notes = [];
  if (kind === 'wholeSet') notes.push(`「${top.name}」占了 ${top.count} 件，整体感最强；剩下 ${total - top.count} 件只做点缀，不影响成套印象。`);
  if (kind === 'almostSet') notes.push(`差一件就能凑满「${top.name}」：补同套是保险，留一件异套是刻意的收口。`);
  if (kind === 'balanced') notes.push(`${groups.filter((group) => group.count >= 2).map((group) => group.name).join(' 与 ')} 各占一半，重点在「哪一半更像你」，不是谁件数多。`);
  if (kind === 'scattered') notes.push(`${groups.length} 个来源各出一件：这身靠风格与配色统一，套装在这里帮不上忙。`);
  if (singles >= 2 && kind !== 'scattered') notes.push(`另有 ${singles} 件异套单品在破整套感——想更统一就换回同套，想更个人就留着。`);
  return {
    kind, verdict: MIX_KINDS[kind], groups, total, singles, paired,
    notes, line: `这身：${MIX_KINDS[kind]}。${notes[0] || ''}`,
    scored: false, rewards: null,
    note: '混搭解读只说明原因，不给奖励，也不改变搭配赛评分。',
  };
}

// ——— 第 8 项：大喵主题预设 + 双人展示 ———
// 用主题色相给每套造型挑两件呼应的斗篷；只读 models/momo-cloaks.js 的既有数据。
export function momoThemePreset(themeId, state = {}) {
  const theme = atelierTheme(themeId);
  const owned = Array.isArray(state?.momoOwned) ? state.momoOwned : ['classic'];
  const picks = MOMO_CLOAKS
    .map((cloak) => ({ cloak, distance: atelierHueDistance(cloak.color, theme.tone) }))
    .sort((a, b) => a.distance - b.distance || a.cloak.id.localeCompare(b.cloak.id))
    .slice(0, 2)
    .map(({ cloak, distance }) => ({
      id: cloak.id, name: cloak.name, color: cloak.color, owned: owned.includes(cloak.id),
      why: distance <= 30 ? `与「${theme.name}」的主题色几乎同一条色相带（相差 ${distance}°）` : `与主题色相差 ${distance}°，做深浅对比`,
      story: typeof cloak.story === 'string' ? cloak.story.slice(0, 36) : '',
    }));
  return { themeId: theme.id, themeName: theme.name, tone: theme.tone, picks, line: picks.length ? `大喵呼应：${picks.map((pick) => pick.name).join(' / ')}` : '大喵先穿经典黄斗篷。' };
}
export function duoShowcase(themeId, outfit, cloakId, ctx = {}) {
  const preset = momoThemePreset(themeId, ctx.state || {});
  const cloak = MOMO_CLOAKS.find((entry) => entry.id === cloakId) || momoCloak(cloakId);
  const mix = outfitMixReport(outfit, ctx);
  return {
    themeId: preset.themeId, theme: preset.themeName, tone: preset.tone, mixKind: mix.kind,
    cloak: { id: cloak.id, name: cloak.name, color: cloak.color, note: cloak.note },
    pose: 'duo', palette: [preset.tone, cloak.color],
    line: `双人展示：${preset.themeName} · 暖暖 & 大喵「${cloak.name}」`,
    note: '双人展示不参与评分，也不发奖励。',
    pairs: preset.picks,
  };
}

// ——— 第 9 项：标准作品卡（名称 + 部件 + 故事，可导出小图）———
export function shareCard(state, index, ctx = {}) {
  const entry = albumEntry(state, index);
  if (!entry) return null;
  const cloth = ctx.cloth || CLOTH, sets = ctx.sets || SETS;
  const catNames = { hair: '发型', dress: '衣裙', shoes: '鞋袜', acc: '头饰', back: '背饰' };
  const parts = Object.entries(entry.outfit).map(([cat, id]) => {
    const item = cloth[id];
    return { cat, catName: catNames[cat] || cat, id, name: item?.name || id, set: item?.set ? (sets[item.set]?.name || '') : '', color: item?.color || '' };
  });
  const palette = [...new Set(parts.map((part) => part.color).filter(Boolean))].slice(0, 4);
  const firstSetId = Object.values(entry.outfit).map((id) => cloth[id]?.set).find(Boolean);
  const story = (firstSetId && sets[firstSetId]?.note) || parts.map((part) => cloth[part.id]?.story).filter(Boolean)[0] || '';
  const occasion = ALBUM_OCCASIONS.find((entryOccasion) => entryOccasion.id === entry.occasion)?.name || '茶会';
  return {
    title: entry.name, occasion, cover: entry.cover, parts, palette,
    story: typeof story === 'string' ? story.slice(0, 80) : '',
    text: `${entry.name}｜${occasion}｜${parts.map((part) => part.name).join('、')}`,
    width: 720, height: 420,
    note: '作品卡是纯本地图片，不上传、不评分、不含奖励。',
  };
}

// ——— 第 10 项：长期记忆（偏爱颜色 / 常用组合）———
// 只写 S.wardrobeBook.taste（本模块自有的扩展字段），不新增存档顶层字段。
export const TASTE_LIMITS = Object.freeze({ colors: 12, combos: 20 });
const TASTE_HEX = (hex) => (/^#[0-9a-f]{6}$/i.test(String(hex || '')) ? String(hex).toLowerCase() : null);
export function tasteBook(state) {
  const root = (state.wardrobeBook ||= {});
  const taste = (root.taste ||= {});
  if (!taste.colors || typeof taste.colors !== 'object' || Array.isArray(taste.colors)) taste.colors = {};
  if (!taste.combos || typeof taste.combos !== 'object' || Array.isArray(taste.combos)) taste.combos = {};
  taste.colors = Object.fromEntries(Object.entries(taste.colors)
    .filter(([hex, count]) => TASTE_HEX(hex) && Number.isFinite(count) && count > 0)
    .map(([hex, count]) => [TASTE_HEX(hex), Math.floor(count)])
    .sort((a, b) => b[1] - a[1]).slice(0, TASTE_LIMITS.colors));
  taste.combos = Object.fromEntries(Object.entries(taste.combos)
    .filter(([key, count]) => typeof key === 'string' && key.length > 0 && key.length <= 96 && Number.isFinite(count) && count > 0)
    .map(([key, count]) => [key, Math.floor(count)])
    .sort((a, b) => b[1] - a[1]).slice(0, TASTE_LIMITS.combos));
  taste.looks = Number.isSafeInteger(taste.looks) && taste.looks >= 0 ? taste.looks : 0;
  taste.last = typeof taste.last === 'string' ? taste.last : '';
  return taste;
}
export function outfitSignature(outfit, cloth = CLOTH) {
  return ['hair', 'dress', 'shoes', 'acc', 'back'].map((cat) => cloth?.[outfit?.[cat]]?.id || '-').join('|');
}
export function rememberTaste(state, outfit, ctx = {}) {
  const cloth = ctx.cloth || CLOTH;
  const taste = tasteBook(state);
  const signature = outfitSignature(outfit, cloth);
  if (signature === taste.last) return taste; // 同一身不重复记账
  taste.looks += 1;
  taste.last = signature;
  for (const cat of ['hair', 'dress', 'shoes', 'acc', 'back']) {
    const hex = TASTE_HEX(cloth?.[outfit?.[cat]]?.color);
    if (hex) taste.colors[hex] = (taste.colors[hex] || 0) + 1;
  }
  taste.combos[signature] = (taste.combos[signature] || 0) + 1;
  taste.colors = Object.fromEntries(Object.entries(taste.colors).sort((a, b) => b[1] - a[1]).slice(0, TASTE_LIMITS.colors));
  taste.combos = Object.fromEntries(Object.entries(taste.combos).sort((a, b) => b[1] - a[1]).slice(0, TASTE_LIMITS.combos));
  return taste;
}
export function tasteProfile(state, ctx = {}) {
  const cloth = ctx.cloth || CLOTH;
  const taste = tasteBook(state);
  const colors = Object.entries(taste.colors).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([hex, count]) => ({ hex, count }));
  const combos = Object.entries(taste.combos).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([key, count]) => ({
    key, count, names: key.split('|').map((id) => (id === '-' ? '空缺' : cloth?.[id]?.name || id)),
  }));
  const top = colors[0];
  return {
    looks: taste.looks, colors, combos,
    line: taste.looks
      ? `穿过 ${taste.looks} 种搭配 · 偏爱 ${top ? top.hex : '—'}（${top ? top.count : 0} 次）· 常穿组合 ${combos.length} 套`
      : '还没有记录：换过几次衣服后，这里会慢慢长出你自己的偏好。',
    note: '偏好只记在本机存档的自有扩展字段里，不参与评分，也不影响商店目录。',
  };
}

// 制作图纸包含两个配饰，其余套装沿用三件基本款，不替玩家改动自由搭配的头饰与背饰。
function wardrobeEnsemble(setId) {
  if (!setId) return [];
  const crafted = SETS[setId]?.craft;
  const items = CLOTHES.filter(it => it.set === setId && (crafted || ['hair', 'dress', 'shoes'].includes(it.cat)));
  return items.length === (crafted ? 5 : 3) ? items : [];
}

const WARDROBE_DEPS = {
  wardrobeFinder,
  get S() { return S; },
  THREE, Momo, outfitToLook, SHOPS, CLOTHES, CLOTH, CATS, STYLES, SETS, DEFAULT_OUTFIT,
  bus, spend, addCoins, stat, save, styleBonus, audio, fx, h, fmt, tween, ease, icon, clothIcon, coinIco, createIconLoader,
  MOMO_CLOAKS, MOMO_CLOAK_IDS, momoCloak, normalizeMomoCloak, normalizeMomoOwned,
  ui, svg, priceTag, setEffectChip, live, dailyFunKey, navigateButtonGrid, CRAFT_MAT, craftStatus, wardrobeWorkBody, wardrobeEnsemble,
  ATELIER_DETAILS, ATELIER_THEMES, atelierBook, atelierTheme, atelierThemeReport, atelierMaterialCards,
  ALBUM_OCCASIONS, ALBUM_COVERS, ALBUM_LIMIT, ALBUM_NAME_MAX, albumEntries, albumWishlist, wishlistCandidates,
  clothSource, MATERIAL_SHEEN, outfitMaterials, outfitMixReport, momoThemePreset, duoShowcase, shareCard, tasteProfile,
};

export class Wardrobe {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.5, 80);
    this.baseFov = 26; this.dynFps = true;
    this.post = { tilt: 0, vig: 0.22, bloom: 0.1 };
    this.spin = 0.35; this.spinV = 0; this.cat = 'dress';
    this.build();
    const cv = app.canvas;
    let drag = null;
    const stopDrag = () => { drag = null; };
    this._stopDrag = stopDrag;
    cv.addEventListener('pointerdown', (e) => {
      if (!this.active || this.game.ui.modals) return;
      this.faceStage(this.spin);
      drag = e.clientX;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.active || drag === null) return;
      this.spinV = (e.clientX - drag) * 0.012;
      this.spin += this.spinV;
      drag = e.clientX;
    });
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    window.addEventListener('blur', stopDrag);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !e.repeat && !e.isComposing && e.keyCode !== 229 && !e.defaultPrevented && this.active && this.game.ui.modals === 0 && !this.closing) {
        e.stopImmediatePropagation();
        if (this.finder?.active) this.finder.close();
        else if (this.toolsEl && !this.toolsEl.hidden) this.toggleTools(false);
        else if (this.subject === 'nikki' && this.styleFilter && this.styleFilter !== 'all') {
          audio.sfx('tab'); this.styleFilter = 'all'; this.grid.scrollTop = 0;
          this.renderTabs(); this.renderGrid();
        } else {
          audio.sfx('click'); this.game.closeWardrobe();
        }
      }
    });
    for (const event of ['stateReplaced', 'reset']) bus.on(event, () => {
      if (!this.active || this.closing || this.saveIdentity === S) return;
      this.workModal?.close(true); this.game.closeWardrobe();
    });
  }

  buildSalon() {
    // 近景有足够的留白看服饰轮廓。窗框、花架和木饰面合批，只有展台光环与金屑逐帧移动。
    const room = group(0, 0, -4.4), ivory = '#fff3d9', brass = '#edba7a';
    const still = { cast: false, receive: false };
    const glass = mat('#bfe3e9', { emissive: '#b1d7e1', ei: .34 });
    const cloudWhite = mat('#fffaf3', { emissive: '#fffbf2', ei: .44 });
    room.add(box(21, 12, .16, '#ffedd2', 0, -.2, -.32, still));
    for (const [r, color, z] of [[2.36, brass, 0], [2.28, ivory, .06], [2.14, '#9fcaba', .12], [2.07, glass, .18]]) {
      room.add(box(r * 2, 2.42, .1, color, 0, 0, z, still),
        cyl(r, r, .1, color, 0, 2.36, z, { ...still, seg: 40, rx: Math.PI / 2 }));
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const radius = .45 - i * .065;
        const x = side * (.77 + i * .48);
        const y = 1.25 + Math.cos(i * 2.5 + side) * .2;
        const green = i === 1 ? '#b2d8c0' : '#90c4b2';
        room.add(box(radius * 2, y, .04, green, x, 0, .28 + i * .05, still),
          cyl(radius, radius, .04, green, x, y - .05, .28 + i * .05, { ...still, seg: 16, rx: Math.PI / 2 }));
      }
      const cloud = group(side * .94, side < 0 ? 3.17 : 3.35, .28);
      for (const [x, r] of [[-.2, .13], [0, .19], [.21, .11]]) {
        cloud.add(cyl(r, r, .04, cloudWhite, x, r * .45, x * .1, { ...still, seg: 16, rx: Math.PI / 2 }));
      }
      room.add(cloud);
      room.add(box(.074, 4.02, .1, ivory, side * 1.28, 0, .5, still));
      for (let i = 0; i < 5; i++) {
        const x = side * (2.93 + i * .46);
        room.add(box(.57, 7.1, .42, i % 2 ? '#ef9e9a' : '#ffb5a8', x, -.12, .6, { ...still, r: .16, rz: side * .08 }));
      }
      room.add(cbox(1.12, .16, .2, brass, side * 2.83, 1.9, .84, still));
      const flowerpot = group(side * 2.03, .03, 1.15,
        cyl(.41, .32, .69, '#fbb2a3', 0, 0, 0, still),
        cyl(.46, .46, .14, ivory, 0, .6, 0, still),
        cyl(.45, .45, .045, brass, 0, .58, 0, still));
      for (let i = 0; i < 7; i++) {
        const turn = (i - 3) * .38, x = .4 * Math.sin(turn), y = .65 + .4 * Math.cos(turn);
        flowerpot.add(cbox(.24, .73, .17, i % 2 ? '#5ea886' : '#86c49a', x, y, 0, { ...still, rz: -turn, r: .08 }));
        if (!(i % 2)) continue;
        const color = i === 3 ? '#fff4c7' : i === 1 ? '#ff9fa7' : '#ffbea8';
        const flower = group(x * 1.72, y + .36, .09,
          cbox(.15, .15, .1, '#ffb842', 0, 0, .06, { ...still, r: .04 }));
        for (let p = 0; p < 5; p++) {
          const angle = p * Math.PI * .4 + turn;
          flower.add(cbox(.15, .17, .11, color, .11 * Math.sin(angle), .11 * Math.cos(angle), 0, { ...still, r: .05, rz: -angle }));
        }
        flowerpot.add(flower);
      }
      room.add(flowerpot);
      const x = side * 1.68;
      room.add(box(.02, 1.25, .02, brass, x, 3.38, .64, still),
        torus(.12, .023, brass, x, 3.29, .64, still),
        cbox(.128, .128, .128, '#ffcf69', x, 3.29, .64, { ...still, rz: Math.PI / 4 }));
    }
    room.add(box(4.17, .076, .12, ivory, 0, 2.35, .51, still),
      box(4.88, .14, .58, ivory, 0, .49, .33, still), box(4.84, .04, .54, brass, 0, .45, .33, still));
    mergeStatic(room, [], { bakeColors: true });
    this.scene.add(room);
  }

  build() {
    const sc = this.scene;
    sc.background = new THREE.Color('#ffdce8');
    sc.fog = new THREE.Fog('#ffdce8', 16, 34);
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xffd9e6, 1.05);
    sc.add(this.hemiLight);
    const key = (this.keyLight = new THREE.DirectionalLight(0xfff4ea, 2.5));
    key.position.set(-4, 7, 6); key.castShadow = true;
    key.shadow.mapSize.set(app.shadowSize, app.shadowSize);
    const c = key.shadow.camera;
    c.left = -5; c.right = 5; c.top = 6; c.bottom = -3; c.near = 1; c.far = 30;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
    sc.add(key);
    const rim = (this.rimLight = new THREE.DirectionalLight(0xffc2e0, 1.2));
    rim.position.set(5, 4, -6); sc.add(rim);
    // 香槟粉金背向轮廓暖光（置于角色斜后上方，勾勒发丝与礼服裙摆立体金边）
    const warmRim = (this.warmRimLight = new THREE.DirectionalLight(0xffd6e8, 1.15));
    warmRim.position.set(-3.2, 5.4, -5.2); sc.add(warmRim);
    this.warmRimBase = 1.15;
    this.buildSalon();
    sc.add(cyl(26, 26, 0.2, '#efcda6', 0, -0.2, 0, { seg: 48, cast: false }));
    sc.add(cyl(3.4, 3.4, 0.02, '#a9d9c8', 0, 0, 0, { seg: 48, cast: false }));
    sc.add(cyl(1.75, 1.9, 0.3, '#fff3df', 0, 0, 0, { seg: 40 }));
    sc.add(cyl(1.82, 1.84, .052, '#edb36d', 0, .15, 0, { seg: 40, cast: false }));
    sc.add(cyl(1.55, 1.55, 0.04, '#ed9e9c', 0, 0.3, 0, { seg: 40, cast: false }));
    sc.add(cyl(1.2, 1.2, 0.02, '#ffebd5', 0, 0.335, 0, { seg: 40, cast: false }));
    this.stageY = 0.35;
    // 展台底座上方柔和呼吸的星芒柔光光环（Stage Rim Halo）
    // 光环每帧改发光强度：用专属副本，不改 kit 缓存里被别处共用的材质；半透明不写深度，免得与盘面互相抢深度而闪
    const haloMat = (color, o) => Object.assign(mat(color, o).clone(), { depthWrite: false });
    this.haloInnerMat = haloMat('#fff0f6', { opacity: 0.74, rough: 0.14, emissive: '#ffd6e8', ei: 0.75 });
    this.haloOuterMat = haloMat('#fff7e2', { opacity: 0.64, rough: 0.16, emissive: '#ffe29a', ei: 0.68 });
    // 抬离盘面 6cm（盘顶 y≈0.345），星点浮动后也不会插进盘面
    const haloRing = (radius, tube, m, y) => {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 48), m);
      mesh.position.y = y; mesh.rotation.x = Math.PI / 2;
      return mesh;
    };
    this.stageHalo = group(0, this.stageY + 0.06, 0,
      haloRing(1.36, 0.026, this.haloInnerMat, 0),
      haloRing(1.62, 0.018, this.haloOuterMat, -0.008),
    );
    this.haloStars = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, r = i % 2 ? 1.62 : 1.36, sm = i % 2 ? this.haloOuterMat : this.haloInnerMat;
      const sz = i % 3 === 0 ? 0.075 : 0.056;
      const st = cbox(sz, sz, sz, sm, Math.cos(a) * r, 0.032, Math.sin(a) * r, { r: 0.02, rz: Math.PI / 4, cast: false, receive: false });
      st.userData = { y: st.position.y, ph: i * 0.85 };
      this.stageHalo.add(st); this.haloStars.push(st);
    }
    sc.add(this.stageHalo);
    this.floaters = [];
    for (let i = 0; i < 12; i++) {
      const s = .05 + (i % 3) * .024, x = (i % 2 ? 1 : -1) * (1.11 + (i % 5) * .17);
      const color = i % 3 ? '#ffcb67' : '#fffdf2';
      const m = cbox(s, s, s, mat(color, { emissive: color, ei: .65 }), x, .84 + (i % 6) * .59, -1.8 + (i % 3) * .16, { rz: Math.PI / 4, cast: false });
      m.userData = { y: m.position.y, ph: i * 1.08, sp: .38 + i * .032 };
      sc.add(m); this.floaters.push(m);
    }
    this.holder = group(0, this.stageY, 0); sc.add(this.holder);
    this.char = new Character(outfitToLook(S.outfit, { fabricThumb: S.dye?.dressPrints?.[S.outfit.dress]?.thumb }));
    this.char.root.scale.setScalar(1.5); this.holder.add(this.char.root);
    this.momo = new Momo();
    this.momo.root.position.set(2.2, 0, 1.0); this.momo.root.rotation.y = -0.6; this.momo.root.scale.setScalar(1.3);
    sc.add(this.momo.root);
    this.camera.position.set(0, 2.2, 10.2); this.camera.lookAt(0, 1.55, 0);
  }

  onResize(w, hgt) {
    if (w / hgt > 1.05) {
      const panelW = this.contestView?.box?.offsetWidth || this.panel?.getBoundingClientRect?.()?.width || 0;
      const stageW = panelW > 0 && panelW < w * 0.88 ? Math.max(w * 0.26, w - panelW - 14) : w * 0.38;
      this.camera.setViewOffset(w, hgt, Math.round((w - stageW) * 0.5), 0, w, hgt);
      const choice = this.grid?.querySelector('.item:focus') || this.grid?.querySelector('.item.sel');
      choice?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      this.camera.setViewOffset(w, hgt, 0, hgt * 0.27, w, hgt);
    }
  }
  syncStageOffset() {
    if (app.width && app.height) this.onResize(app.width, app.height);
  }
  onEnter() { this.active = true; audio.startMusic('dress'); }
  onExit() {
    this.active = false; this._stopDrag?.(); this.spinTween?.stop(); this.workModal?.close(true);
    this.momoSession = (this.momoSession || 0) + 1;
    this.gridIcons?.dispose(); this.gridIcons = null;
    this.offCoins?.(); this.offCoins = null;
    this.entry = this.trialSet = null;
    this.momo.setCloak(S.momoCloak);
    this.el && this.el.remove(); this.el = null; this.panel = null;
  }

  open(mode) { openWardrobeView(this, mode, WARDROBE_DEPS); }
  toggleTools(open = this.toolsEl.hidden, opts = {}) { return toggleWardrobeTools(this, open, opts, WARDROBE_DEPS); }
  // 离开时把没买的试穿件脱掉
  commit() {
    const current = this.canEditOutfit();
    this.closing = true;
    if (!current) { this.preview = { ...S.outfit }; return false; }
    for (const [cat, id] of Object.entries(this.preview)) {
      if (!S.owned.includes(id) || CLOTH[id]?.cat !== cat) continue;
      // 试穿中的整套只用于查看，保留单独点穿或购买后已经写入的部位。
      if (this.trialSet && CLOTH[id].set === this.trialSet) continue;
      S.outfit[cat] = id;
    }
    save();
    return true;
  }

  renderTabs() { renderWardrobeTabs(this, WARDROBE_DEPS); }
  renderGrid() { renderWardrobeGrid(this, WARDROBE_DEPS); }
  renderFoot() {
    renderWardrobeFoot(this, WARDROBE_DEPS);
    const changed = this.subject === 'momo'
      ? this.entry.momo !== this.momoSel || this.entry.momo !== S.momoCloak
      : CATS.some(({ id }) => this.entry.outfit[id] !== this.preview[id] || this.entry.outfit[id] !== S.outfit[id]);
    this.restoreBtn.hidden = !changed;
  }
  renderStyles() { renderWardrobeStyles(this, WARDROBE_DEPS); }
  renderSubjects() { renderWardrobeSubjects(this, WARDROBE_DEPS); }
  setSubject(id) { setWardrobeSubject(this, id, WARDROBE_DEPS); }
  ownsMomo(id) { return MOMO_CLOAK_IDS.includes(id) && (id === 'classic' || S.momoOwned?.includes(id)); }
  canEditOutfit() {
    return this.active && app.view === this && this.game.wardrobe === this && this.game.busy === true
      && ['closet', 'shop'].includes(this.mode) && this.el?.isConnected && !this.closing && this.saveIdentity === S;
  }
  canEditMomo(session = this.momoSession) {
    return this.active && app.view === this && this.game.wardrobe === this && this.game.busy === true
      && this.subject === 'momo' && ['closet', 'shop'].includes(this.mode) && this.el?.isConnected
      && !this.closing && this.saveIdentity === S && session === this.momoSession;
  }
  pickMomo(id, session = this.momoSession) { return pickWardrobeMomo(this, id, session, WARDROBE_DEPS); }
  wearMomo(id, session = this.momoSession) { return wearWardrobeMomo(this, id, session, WARDROBE_DEPS); }
  buyMomo(id, session = this.momoSession) { return buyWardrobeMomo(this, id, session, WARDROBE_DEPS); }

  // ————————————————— 造型工坊（第 19 组切片）：主题展示、可染材质、细节开关 —————————————————
  atelierRuleContext() { return { outfit: atelierOutfit(S, this.preview), cloth: CLOTH, styles: STYLES, sets: SETS }; }
  openAtelier() { return this.canEditOutfit() ? this.atelierPanel() : false; }
  applyDetail(cat, on) {
    if (!this.canEditOutfit()) return false;
    const detail = ATELIER_DETAILS.find((entry) => entry.cat === cat);
    if (!detail) return false;
    const book = atelierBook(S);
    const current = this.preview[cat] || S.outfit[cat];
    const wearing = CLOTH[current] && CLOTH[current].acc !== 'none' && CLOTH[current].back !== 'none';
    if (on === false) {
      if (wearing) book.saved[cat] = current;
      this.preview[cat] = S.outfit[cat] = detail.offId;
    } else {
      const saved = book.saved[cat];
      const restore = saved && S.owned.includes(saved) && CLOTH[saved]?.cat === cat && CLOTH[saved].acc !== 'none' && CLOTH[saved].back !== 'none' ? saved : null;
      if (!restore) return false;
      this.preview[cat] = S.outfit[cat] = restore;
    }
    book.details[cat] = on !== false;
    save();
    this.char.setLook(outfitToLook(this.preview, { fabricThumb: S.dye?.dressPrints?.[this.preview.dress]?.thumb }));
    audio.sfx(on === false ? 'remove' : 'equip');
    this.renderGrid(); this.renderFoot(); this.renderStyles();
    return true;
  }
  wearMaterial(dressId) {
    if (!this.canEditOutfit()) return false;
    const item = CLOTH[dressId], thumb = S.dye?.dressPrints?.[dressId]?.thumb;
    if (!item || item.cat !== 'dress' || !S.owned.includes(dressId) || !thumb) return false;
    this.sel = this.preview.dress = S.outfit.dress = dressId;
    this.char.setLook(outfitToLook(this.preview, { fabricThumb: thumb }));
    this.twirl(); save(); audio.sfx('equip');
    fx.sparkle(this.scene, new THREE.Vector3(0, 2, 0.6), 8, ['#ffffff', '#ffd76a', '#ff9fbd']);
    this.renderGrid(); this.renderFoot(); this.renderStyles();
    return true;
  }
  saveAlbumEntry({ name, occasion, cover } = {}) {
    if (!this.canEditOutfit()) return false;
    const album = albumRoot(S);
    if (album.entries.length >= ALBUM_LIMIT) return false;
    const safeOutfit = atelierOutfit(S, this.preview);
    album.entries.unshift({
      name: (name || '').trim().slice(0, ALBUM_NAME_MAX) || '未命名造型',
      occasion: OCCASION_IDS.has(occasion) ? occasion : 'tea',
      cover: ALBUM_COVERS.includes(cover) ? cover : ALBUM_COVERS[0],
      at: Date.now(), outfit: safeOutfit,
    });
    rememberTaste(S, safeOutfit, { cloth: CLOTH, sets: SETS });
    save(); return true;
  }
  applyAlbum(index) {
    if (!this.canEditOutfit()) return false;
    const entry = albumRoot(S).entries[index];
    if (!entry) return false;
    this.trialSet = null;
    this.preview = { ...entry.outfit }; S.outfit = { ...entry.outfit };
    this.sel = S.outfit[this.cat];
    this.char.setLook(outfitToLook(this.preview, { fabricThumb: S.dye?.dressPrints?.[this.preview.dress]?.thumb }));
    this.applyMaterialMood(); this.twirl();
    rememberTaste(S, this.preview, { cloth: CLOTH, sets: SETS });
    save(); this.renderGrid(); this.renderFoot(); this.renderStyles();
    return true;
  }
  removeAlbum(index) {
    const album = albumRoot(S);
    if (index < 0 || index >= album.entries.length) return false;
    album.entries.splice(index, 1); save(); return true;
  }
  mixReport() { return outfitMixReport(this.preview, this.atelierRuleContext()); }
  momoPreset() { return momoThemePreset(atelierBook(S).theme, S); }
  duoPreview(cloakId) { return duoShowcase(atelierBook(S).theme, this.preview, cloakId, this.atelierRuleContext()); }
  rememberTasteNow() {
    if (typeof this.canEditOutfit === 'function' && !this.canEditOutfit()) return null;
    const owned = new Set(S.owned || []);
    const picked = CATS.map(({ id }) => this.preview?.[id] ?? S.outfit?.[id]).filter(Boolean);
    if (!picked.length || picked.some((id) => !owned.has(id) || !CLOTH[id])) return null;
    const safeOutfit = atelierOutfit(S, this.preview);
    const taste = rememberTaste(S, safeOutfit, { cloth: CLOTH, sets: SETS });
    save(); return taste;
  }
  openShareCard(index, uiRef = ui) { return openWardrobeShareCard(this, index, uiRef, WARDROBE_DEPS); }
  renameAlbum(index, name) {
    const entry = albumRoot(S).entries[index];
    if (!entry) return false;
    entry.name = (name || '').trim().slice(0, ALBUM_NAME_MAX) || '未命名造型';
    save(); return true;
  }
  toggleWishlist(id) {
    if (!CLOTH[id]) return false;
    const album = albumRoot(S), at = album.wishlist.indexOf(id);
    if (at >= 0) album.wishlist.splice(at, 1); else album.wishlist.unshift(id);
    album.wishlist = album.wishlist.slice(0, 24);
    save(); return at < 0;
  }
  gotoBoutique(target = null) { return gotoWardrobeBoutique(this, WARDROBE_DEPS, target); }
  applyMaterialMood() {
    const { mood } = outfitMaterials(this.preview, CLOTH);
    const preset = MATERIAL_MOODS[mood] || MATERIAL_MOODS.matte;
    this.materialMood = mood;
    this.warmRimBase = mood === 'satin' ? 1.38 : mood === 'sheer' ? 1.25 : 1.15;
    if (this.keyLight) this.keyLight.intensity = preset.key;
    if (this.rimLight) { this.rimLight.intensity = preset.rim; this.rimLight.color.set(preset.rimColor); }
    if (this.warmRimLight) this.warmRimLight.intensity = this.warmRimBase;
    if (this.hemiLight) this.hemiLight.intensity = preset.hemi;
    return mood;
  }
  atelierPanel(initialTab = 'themes', opts = {}) { return openWardrobeAtelierPanel(this, initialTab, opts, WARDROBE_DEPS); }
  workPanel() { return openWardrobeWorkPanel(this, WARDROBE_DEPS); }

  // 评审按参赛搭配发放每日奖金，节拍走台单独展示。
  contestPanel(section = 'fit') { return openWardrobeContestPanel(this, WARDROBE_DEPS, section); }

  restoreEntry() {
    if (!this.canEditOutfit() || !this.entry) return false;
    this.faceStage(this.subject === 'momo' ? 0 : .24);
    if (this.subject === 'momo') return this.pickMomo(this.entry.momo, this.momoSession);
    for (const [cat, id] of Object.entries(this.entry.outfit)) {
      if (S.owned.includes(id) && CLOTH[id]?.cat === cat) S.outfit[cat] = id;
    }
    this.trialSet = null;
    this.preview = { ...S.outfit };
    this.sel = this.preview[this.cat];
    return this.showLook('remove');
  }

  tryEnsemble(setId) {
    if (!this.canEditOutfit() || this.subject !== 'nikki' || !setId || CLOTH[this.sel]?.set !== setId) return false;
    const pieces = wardrobeEnsemble(setId);
    if (!pieces.length || pieces.some(it => it.only && !S.owned.includes(it.id))) return false;
    const owned = pieces.every(it => S.owned.includes(it.id));
    this.trialSet = owned ? null : setId;
    for (const it of pieces) {
      this.preview[it.cat] = it.id;
      if (owned) S.outfit[it.cat] = it.id;
    }
    return this.showLook(owned ? 'equip' : 'tab', owned);
  }

  showLook(sound, persist = true) {
    if (persist) save();
    this.char.setLook(outfitToLook(this.preview, { fabricThumb: S.dye?.dressPrints?.[this.preview.dress]?.thumb }));
    this.applyMaterialMood();
    if (sound !== 'remove') this.twirl();
    audio.sfx(sound);
    this.renderGrid(); this.renderFoot(); this.renderStyles();
    return true;
  }

  // 3D 试衣舞台控制
  toggleStageZoom(force) {
    if (!this.active) return false;
    this.stageZoomed = typeof force === 'boolean' ? force : !this.stageZoomed;
    this.camera.position.set(0, this.stageZoomed ? 2.15 : 2.2, this.stageZoomed ? 6.6 : 10.2);
    this.camera.lookAt(0, this.stageZoomed ? 1.88 : 1.55, 0);
    if (this.zoomBtn) {
      this.zoomBtn.classList.toggle('on', this.stageZoomed);
      this.zoomBtn.setAttribute('aria-pressed', String(this.stageZoomed));
      const lbl = this.zoomBtn.querySelector('span');
      if (lbl) lbl.textContent = this.stageZoomed ? '全身' : '近景';
    }
    audio.sfx('tab');
    return this.stageZoomed;
  }
  faceStage(angle) {
    this.spinTween?.stop();
    this.spinTween = null;
    this.spin = angle;
    this.spinV = 0;
    this.holder.rotation.y = angle;
    this.momo.root.rotation.y = angle;
  }
  animateSpin(angle, dur) {
    const from = this.spin;
    this.spinTween?.stop();
    this.spinTween = tween({ dur, ease: ease.outCubic, update: k => { this.spin = from + angle * k; } });
  }
  stepStageSpin(dir = 1) {
    if (!this.active) return;
    this.animateSpin(dir * Math.PI * .65, .45);
    audio.sfx('tab');
  }
  randomPreviewOutfit() {
    if (!this.canEditOutfit()) return false;
    if (this.subject === 'momo') {
      const pool = MOMO_CLOAK_IDS.filter((id) => this.ownsMomo(id));
      return this.pickMomo(pool[Math.floor(Math.random() * pool.length)] || 'classic', this.momoSession);
    }
    for (const c of CATS) {
      const pool = CLOTHES.filter((it) => it.cat === c.id && (this.mode === 'shop' ? !it.only || S.owned.includes(it.id) : S.owned.includes(it.id)));
      if (pool.length) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        this.preview[c.id] = picked.id;
        if (S.owned.includes(picked.id)) S.outfit[c.id] = picked.id;
      }
    }
    this.trialSet = null;
    this.sel = this.preview[this.cat] || S.outfit[this.cat];
    return this.showLook('equip');
  }
  resetPreviewOutfit() {
    if (!this.canEditOutfit()) return false;
    this.faceStage(this.subject === 'momo' ? 0 : .35);
    if (this.stageZoomed) this.toggleStageZoom(false);
    if (this.subject === 'momo') return this.pickMomo('classic', this.momoSession);
    for (const [k, id] of Object.entries(DEFAULT_OUTFIT)) {
      if (S.owned.includes(id)) this.preview[k] = S.outfit[k] = id;
    }
    this.trialSet = null;
    this.sel = this.preview[this.cat] || S.outfit[this.cat];
    return this.showLook('remove');
  }

  twirl() {
    this.animateSpin(Math.PI * 2, .7);
    this.char.setPose('twirl');
    this.poseT = 0.7;
  }
  pick(it, card) { return pickWardrobeCloth(this, it, WARDROBE_DEPS, card); }
  wear(it) { this.pick(it); }
  buy(it) { return buyWardrobeCloth(this, it, WARDROBE_DEPS); }

  update(dt, time) {
    this.contestView?.tick(dt);
    this.spinV *= Math.exp(-6 * dt);
    this.holder.rotation.y = this.spin;
    if (this.stageHalo) {
      const boost = Math.min(0.65, Math.abs(this.spinV) * 8), pulse = 1 + Math.sin(time * 2.2) * 0.024 + boost * 0.038;
      this.stageHalo.rotation.y = -time * 0.35 + this.spin * 0.45;
      this.stageHalo.scale.set(pulse, 1, pulse);
      this.haloInnerMat.emissiveIntensity = 0.72 + Math.sin(time * 2.6) * 0.18 + boost;
      this.haloOuterMat.emissiveIntensity = 0.64 + Math.cos(time * 2.1) * 0.16 + boost * 0.85;
      if (this.warmRimLight) this.warmRimLight.intensity = (this.warmRimBase || 1.15) + Math.sin(time * 1.8) * 0.1 + boost * 0.35;
      for (const s of this.haloStars) { s.position.y = s.userData.y + Math.sin(time * 2.8 + s.userData.ph) * 0.02; s.rotation.y = time * 1.6 + s.userData.ph; }
    }
    if (this.poseT > 0) { this.poseT -= dt; if (this.poseT <= 0) this.char.setPose('idle'); }
    this.char.update(dt);
    this.momo.update(dt);
    this.momo.head.rotation.x = this.subject === 'momo' ? 0 : -0.25;
    if (this.subject === 'momo') this.momo.root.rotation.y = this.spin;
    for (const m of this.floaters) {
      m.position.y = m.userData.y + Math.sin(time * m.userData.sp + m.userData.ph) * 0.3;
      m.rotation.y = time * m.userData.sp;
    }
  }
}
