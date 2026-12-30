import { DECOR, FLOORS } from './furniture.js';

// 派生可确认的拥有记录；旧档已售出且无记录的物品不凭空解锁。
export function homeCollection(state) {
  const placed = new Set(['placed', 'placedIn', 'buildPlaced'].flatMap(key =>
    (Array.isArray(state[key]) ? state[key] : []).map(item => item.id)));
  const floors = new Set(['floor', 'floorIn', 'buildFloor'].flatMap(key =>
    Object.values(state[key] && typeof state[key] === 'object' ? state[key] : {})));
  const remembered = state.live?.book?.home || {};
  const items = [
    ...DECOR.map(d => ({
      id: 'decor:' + d.id, sourceId: d.id, kind: 'decor', name: d.name,
      hint: d.dyeReward ? '在染坊获得对应收藏奖励后收录' : d.mile !== undefined ? '领取对应家园阶段奖励后收录' : '获得或实际摆放过这件家具后收录',
      clue: '每件摆设都藏着一段日常。获得后可在这里长久翻阅。',
      desc: `家园摆设 · 占地 ${d.size?.[0] || 1}×${d.size?.[1] || 1} 格 · 美化度 +${d.beauty || 0}`,
      story: d.story || d.desc || '属于小镇日常的一件摆设。',
      found: !!remembered['decor:' + d.id] || Number(state.decor?.[d.id] || 0) > 0 || placed.has(d.id),
    })),
    ...FLOORS.map(f => ({
      id: 'floor:' + f.id, sourceId: f.id, kind: 'floor', name: f.name,
      hint: f.mile !== undefined ? '领取对应家园阶段奖励或实际铺设后收录' : '在装修中实际使用这种地面后收录',
      clue: f.erase ? '把地面还给草叶，也是一种布置。' : '从脚下的一小格开始，慢慢铺出自己的日常。',
      desc: f.erase ? '园艺整理 · 恢复原有地面' : `家园地面 · 每格 ${f.price || 0} 噗灵`,
      story: f.story || '', color: f.color, lineColor: f.line,
      found: !!remembered['floor:' + f.id] || floors.has(f.id) || f.price === 0
        || f.mile !== undefined && (state.live?.miles || []).includes(f.mile),
    })),
  ];
  // 收藏只增添阅读入口；claimed=true 也避免旧的「待领奖」提示把纯阅读页当奖励。
  return { id: 'home', name: '家具与地面', reward: 0, claimed: true, collectionOnly: true, items };
}

export function rememberHomeCollection(state, items) {
  const found = items.filter(item => item.found);
  if (!found.some(item => !state.live?.book?.home?.[item.id])) return false;
  state.live.book.home ||= {};
  for (const item of found) state.live.book.home[item.id] = 1;
  return true;
}
