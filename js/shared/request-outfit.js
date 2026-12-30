import { CATS, CLOTHES, STYLES } from './clothing.js';

const wardrobe = CATS.map(cat => ({
  ...cat, pieces: CLOTHES.filter(it => it.cat === cat.id).sort((a, b) => a.price - b.price),
}));

// 同一部位只能算一件。已穿的保留，已有的优先，限定品只从玩家衣橱里取。
function suggestion(state, owned, cat, style, free) {
  const choices = cat.pieces.filter(it => it.style === style);
  const wearing = choices.find(it => state.outfit[cat.id] === it.id && owned.has(it.id));
  const item = wearing || choices.find(it => owned.has(it.id)) || choices.find(it => !it.only);
  if (!item) return null;
  const have = owned.has(item.id);
  return { item, label: cat.name, worn: !!wearing, have, cost: have || free ? 0 : item.price };
}

function byUse(a, b) {
  return Number(b.worn) - Number(a.worn) || Number(b.have) - Number(a.have) || a.cost - b.cost;
}

export function requestOutfit(state, def, free = false) {
  if (def?.type !== 'wear' || !STYLES[def.style]) return null;
  const owned = new Set(state.owned);
  const items = wardrobe.map(cat => suggestion(state, owned, cat, def.style, free))
    .filter(Boolean).sort(byUse).slice(0, def.n);
  const next = items.find(p => !p.worn);
  if (!next || items.length < def.n) return null;
  const cost = items.reduce((sum, p) => sum + p.cost, 0);
  const gap = Math.max(0, cost - state.coins);
  const missing = items.filter(p => !p.have);
  const prices = missing.map(p => p.label + (free ? '' : ' ' + p.cost)).join(' + ');
  const detail = missing.length ? prices + (free ? ' · 试玩可用' : ' 噗灵') : '衣橱里已集齐';
  const summary = '已有 ' + (items.length - missing.length) + '/' + def.n + ' · ' + detail + (gap ? ' · 还差 ' + gap : '');
  const focus = { cat: next.item.cat, sel: next.item.id, selectOnly: next.have, styleFilter: def.style };
  return { next, focus, cost, gap, summary, mode: missing.length ? 'shop' : 'closet' };
}
