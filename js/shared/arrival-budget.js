// 初到家园的引路方案只读实际货架和仓库。所有购买仍在商店和装修账单分别确认。
import { CATS, CLOTHES } from './clothing.js';
import { DECOR, HOUSES } from './furniture.js';
import { roomCollection, suggestRoom } from './room-resonance.js';

const byPrice=(a,b)=>a.price-b.price;
const catalog=DECOR.filter(d=>!d.building).sort(byPrice);
const clothes=CLOTHES.filter(d=>!d.only && d.price>0).sort(byPrice);
const names={house:'屋里',home:'后院'};
const fits=(d,zone)=>d.indoor==='both' || !!d.indoor===(zone==='house');

function fitting(state,free) {
  const item=clothes.find(it=>!state.owned?.includes(it.id));
  if (!item || free || state.coins>=item.price) return null;
  const tab=CATS.find(cat=>cat.id===item.cat)?.name;
  const gap=item.price-state.coins;
  return {zone:'cafe',gap,text:'还差 '+gap+' 噗灵，去咖啡屋挣一点',
    detail:'搭配小屋的'+tab+'「'+item.name+'」要 '+item.price+' 噗灵。攒够后会继续指路。'};
}

// 收集课按单件计数，配饰、鞋袜和背饰都可选。依次试穿，购买仍需逐件确认。
export function wardrobeBudget(state, need, free = false) {
  if (need <= 0) return null;
  const owned = new Set(state.owned);
  const items = clothes.filter(it => !owned.has(it.id)).slice(0, need);
  const item = items[0];
  if (!item) return null;
  const label = CATS.find(cat => cat.id === item.cat)?.name || '衣饰';
  const cost = free ? 0 : items.reduce((sum, it) => sum + it.price, 0);
  const gap = free ? 0 : Math.max(0, item.price - state.coins);
  const budget = cost ? '，合计 ' + cost + ' 噗灵' : '';
  return {
    zone: gap ? 'cafe' : 'boutique', cost, gap,
    text: gap ? '还差 ' + gap + ' 噗灵，先去咖啡屋' : '还缺 ' + need + ' 件 · 先看' + label,
    detail: '鞋袜和配饰也算。按单价选 ' + items.length + ' 件' + budget + '，每件可先试穿。',
    next: { item, label, have: false }, focus: { cat: item.cat, sel: item.id, styleFilter: 'all' },
  };
}

function available(state) {
  return catalog.filter(d=>state.decor?.[d.id]>0)
    .sort((a,b)=>state.decor[b.id]-state.decor[a.id] || a.size[0]*a.size[1]-b.size[0]*b.size[1]);
}

function furnishings(state,need,zone,free) {
  const stock=available(state);
  const first=(z)=>stock.find(d=>fits(d,z));
  const preferred=names[zone] && first(zone);
  const target=preferred || first('house') || first('home');
  if (target && !free) {
    const nextZone=preferred ? zone : target.indoor===true?'house':'home';
    const n=Math.min(state.decor[target.id],need);
    return {zone:nextZone,stock:n,cost:0,id:target.id,text:'在'+names[nextZone]+'摆库存家具 ×'+n,
      detail:'先放「'+target.name+'」×'+n+'，用库存不扣噗灵。点完成后继续下一步。',
      arrive:'装修 · 选库存「'+target.name+'」点空格，放好点完成'};
  }
  const indoor=catalog.find(d=>!d.only && d.price>0 && fits(d,'house'));
  const outdoor=catalog.find(d=>!d.only && d.price>0 && fits(d,'home'));
  const room=zone!=='home' && (free || state.coins>=indoor.price*need);
  const item=room?indoor:outdoor, nextZone=room?'house':'home';
  const cost=free?0:item.price*need, gap=Math.max(0,cost-state.coins);
  const label=names[nextZone]+'摆'+item.name+' ×'+need;
  const detail=free?'选好家具，轻点空地放下，再点完成。':
    item.name+'每件 '+item.price+'，共 '+cost+' 噗灵。点「完成」确认结算。';
  if (gap) return {zone:'cafe',gap,cost,id:item.id,text:'装修差 '+gap+' 噗灵，先去咖啡屋',
    detail:label+'需要 '+cost+' 噗灵。攒够后继续指路，也可改用库存。'};
  return {zone:nextZone,cost,id:item.id,text:label+(cost?' · '+cost+' 噗灵':''),detail,
    arrive:'装修 · 选'+item.name+'点空地，放好点完成'};
}

function furnishingTip(state, zone, rooms, target, points) {
  const finalPieces = rooms.filter(room => !room.done && room.have + 1 === room.pieces.length);
  const single = (item, place) => {
    const extra = finalPieces.filter(r => r.set.zone === place && r.next.def.id === item.id)
      .reduce((sum, r) => sum + r.set.bonus, 0);
    return item.beauty + extra;
  };
  const suggestions = [];
  for (const item of catalog) {
    if (!item.beauty) continue;
    const stock = state.decor?.[item.id] || 0;
    if (!stock && (item.only || !item.price || item.price > (target?.cost ?? Infinity))) continue;
    if (!stock && item.price > state.coins && target && !target.short) continue;
    const place = fits(item, zone) && names[zone] ? zone : fits(item, 'home') ? 'home' : 'house';
    const gain = single(item, place);
    if (stock || gain >= points) suggestions.push({ item, place, gain, stock, cost: stock ? 0 : item.price });
  }
  // 先利用已有物件。能靠一件收尾时，只报这件的价格，不必为了最后几点买齐整套。
  suggestions.sort((a, b) => a.cost - b.cost || b.gain - a.gain || Number(b.place === zone) - Number(a.place === zone));
  const choice = suggestions[0];
  if (!choice) return null;
  const { item, place, gain, stock, cost } = choice;
  const gap = Math.max(0, cost - state.coins);
  const label = stock ? '库存' + item.name : item.name;
  const price = cost ? '花 ' + cost + ' 噗灵' : '用库存，不扣噗灵';
  return {
    id: item.id, zone: gap ? 'cafe' : place, stock, gain, cost, gap,
    text: gap ? item.name + '还差 ' + gap + ' 噗灵' : label + ' · 美化 +' + gain,
    detail: '还差 ' + points + ' 点。在' + names[place] + '摆一件「' + item.name + '」，' + price + '。' + (gain >= points ? '完成装修就能达标。' : ''),
    arrive: '装修 · 摆' + label + '，美化 +' + gain,
  };
}

function renovationBudget(state, lesson, zone, free) {
  const points = lesson.need - (lesson.cur || 0);
  if (points <= 0) return null;
  const rooms = roomCollection(state, free);
  const room = suggestRoom(rooms, points);
  const tip = !free && furnishingTip(state, zone, rooms, room, points);
  if (tip) return tip;
  if (!room) return null;
  const { set, gain, short, cost } = room;
  const price = cost ? '整套还需 ' + cost + ' 噗灵' : '库存足够';
  return {
    zone: short ? 'cafe' : set.zone, roomId: set.id, gap: short, cost,
    text: short ? '美化差 ' + points + ' · 首件差 ' + short + ' 噗灵' : '美化差 ' + points + ' · 试试' + set.name,
    detail: names[set.zone] + '摆齐「' + set.name + '」可加 ' + gain + ' 美化。' + price + '。',
    arrive: '点左上爱心，查看「' + set.name + '」', arriveBtn: '家园共鸣',
  };
}

function upgradeBudget(state, label, price) {
  const gap = price - state.coins;
  if (!(gap > 0)) return null;
  return { zone: 'cafe', gap, cost: price, text: label + '还差 ' + gap + ' 噗灵',
    detail: label + '需要 ' + price + ' 噗灵。可以先领手账里的奖励，或去咖啡屋打工。' };
}

export function arrivalBudget(state,lesson,zone,free=false,cafePrice=0) {
  if (lesson?.id==='q6') return fitting(state,free);
  if (lesson?.id === 'q10' && !free) return upgradeBudget(state, '咖啡屋升级', cafePrice);
  if (lesson?.stat === 'beauty') return renovationBudget(state, lesson, zone, free);
  if (lesson?.id === 'q12') return wardrobeBudget(state, lesson.need - lesson.cur, free);
  if (lesson?.id === 'q13' && !free) return upgradeBudget(state, '升级洋房', HOUSES[state.house]?.price);
  if (lesson?.id!=='q7') return null;
  const count=lesson.cur ?? state.stats?.placed ?? 0;
  return count<lesson.need ? furnishings(state,lesson.need-count,zone,free) : null;
}
