import { peekRequest } from '../core/requests.js';

const label = { ready: '可交付', active: '进行中', offer: '可接取', cool: '休息中', unavailable: '暂无' };

function card(r) {
  if (r.state === 'cool') return {
    badge: label.cool, tone: 'locked', title: '稍后再来', action: '回顾', note: '可先查看往事和纪念', wait: r.wait
  };
  if (!r.def) return { badge: label.unavailable, tone: 'locked', title: '暂无委托', action: '', note: '先去看看居民日常' };
  const ready = r.state === 'ready';
  const action = r.state === 'active' ? r.cur + ' / ' + r.need : '详情';
  return {
    badge: label[r.state], tone: r.state, title: r.def.title, action,
    note: ready ? '查看交付条件和奖励' : r.def.text
  };
}

export function residentRequests(roster) {
  const items = new Map(roster.map(n => [n.id, card(peekRequest(n.id))]));
  const rows = [...items.values()];
  const ready = rows.filter(row => row.tone === 'ready').length;
  const active = rows.filter(row => row.tone === 'active').length;
  const wait = Math.min(...rows.map(row => row.wait ?? Infinity));
  return { items, ready, active, wait };
}
