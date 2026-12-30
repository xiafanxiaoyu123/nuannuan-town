import { homesteadDay, parseDishKey, RECIPE } from './homestead.js';

const qualityName = { normal: '家常', tasty: '可口', fine: '精致' };

// 桌号只用于识别当前区域的摆放顺序，所有操作仍使用原来的 surface 与菜品实例。
export function tableName(table, surfaces) {
  if (!table) return '原餐桌已移走';
  const sameZone = surfaces.filter(s => s.zone === table.zone);
  const index = sameZone.findIndex(s => s.id === table.id);
  const name = table.name || '餐桌';
  return index < 0 ? name : `${name} · ${index + 1} 号桌`;
}

export function moveNotice(kitchen, surface) {
  const placed = (kitchen?.placed || []).filter(item => item.surface === surface).map(item => item.key);
  const held = kitchen?.tea?.surface === surface ? kitchen.tea.keys : [];
  if (!placed.length && !held.length) return '';
  const total = placed.length + held.length;
  const table = placed.length ? `桌上 ${dishList(placed)}` : '';
  const tea = held.length ? `招待会取消，预留的${dishList(held)}一并退回` : '';
  return `移动或收起这张桌，${total} 份料理会回到冰箱。${[table, tea].filter(Boolean).join('。')}。`;
}

export function retrieveHint(kitchen, key) {
  const n = kitchen.dishes[key] || 0;
  return `取回 1 份后，冰箱同款 ${n} → ${n + 1} 份`;
}

export function returnedDish(kitchen, key) {
  return `${dishName(key)}已取回冰箱，同款现有 ${kitchen.dishes[key]} 份。`;
}

export function teaDay(kitchen) {
  return homesteadDay(Math.max(Date.now(), kitchen.lastNow || 0));
}

// 结算用居民个人的送餐日期；今天招待过别人，不代表这位来客拿过加成。
export function teaReward(kitchen, guest, offered) {
  if (guest.id === 'momo') return '只陪伴，不加好感';
  if (kitchen.giftDays?.[guest.id] === teaDay(kitchen)) return '今日好感已领';
  if (!guest.key) return '今日还有好感加成';
  if (offered && !guest.served) return `递这份可加好感 +${offered.tags.includes(guest.preference) ? 2 : 1}`;
  return `结算时好感 +${guest.liked ? 2 : 1}`;
}

export function dishName(key) {
  const dish = parseDishKey(key);
  if (!dish) return '待取回的料理';
  return `${qualityName[dish.quality]} · ${dish.variant === 'milky' ? '加奶' : ''}${RECIPE[dish.recipe].name}`;
}

// 整个料理键相同才合并。同名但不同品质或配料的成品会进入不同库存格。
export function dishList(keys, limit = Infinity) {
  const counts = new Map();
  for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
  const names = [...counts].slice(0, limit).map(([key, n]) => dishName(key) + (n > 1 ? ` ×${n}` : ''));
  return names.join('、') + (counts.size > limit ? '等' : '');
}
