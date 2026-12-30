// 远程联机会员说明块（2026-10-30）：做客 / 染坊 / 商店两台设备联机 / 会员商城共用，文案在 js/shared/member-copy.js。
// 只放说明块，不引用会员商城，会员商城面板也能直接用；弹出提示框在 member-notice.js。
import { h } from '../core/util.js';
import { REMOTE_RULE, DEFER_NOTE, FUNDS_NOTE, HOST_RULE_NOTE, FREE_NOTE, LAN_STEPS } from '../shared/member-copy.js';

// 服务端拒绝远程开房时的错误码（server/auth-api.js canHostRemote）
export const isMemberRequired = (r) => r?.reason === 'MEMBER_REQUIRED' || r?.body?.code === 'MEMBER_REQUIRED';

// 说明块：compact 时把局域网步骤折叠起来，适合放在面板底部
export function memberNote({ compact = false, folded = false } = {}) {
  // folded：页面上只留一句规则，原因和步骤点开看（点开房时的提示框仍显示全文）
  if (folded) return h('div', {
    class: 'member-note compact bento-row-card', 'data-member-note': '',
    style: { background: 'linear-gradient(180deg, #FFFDF9 0%, #FFF3F7 100%)', border: '1.5px solid #F6D8E5', borderRadius: '14px', padding: '8px 12px' },
  },
    h('details', { class: 'bento-tile' }, h('summary', { class: 'bento-stat-bar', style: { color: '#912D58', fontWeight: '700' } }, `${REMOTE_RULE} 为什么？`),
      h('p', {}, HOST_RULE_NOTE), h('p', {}, DEFER_NOTE), h('p', {}, FUNDS_NOTE), h('p', {}, FREE_NOTE)));
  const steps = h('ol', {
    class: 'member-note-steps bento-tile',
    style: { background: '#FFFDF9', border: '1px solid #F6D8E5', borderRadius: '12px', padding: '8px 14px 8px 26px' },
  }, ...LAN_STEPS.map((s) => h('li', {}, s)));
  return h('div', {
    class: 'member-note bento-row-card' + (compact ? ' compact' : ''), 'data-member-note': '',
    style: { background: 'linear-gradient(180deg, #FFFDF9 0%, #FFF3F7 100%)', border: '1.5px solid #F6D8E5', borderRadius: '16px', padding: compact ? '10px 12px' : '12px 14px' },
  },
    h('b', {
      class: 'bento-stat-bar',
      style: { display: 'inline-block', background: '#FFEAF2', color: '#912D58', borderRadius: '999px', padding: '3px 10px', marginBottom: '6px' },
    }, REMOTE_RULE),
    h('p', {}, HOST_RULE_NOTE),
    h('p', {}, DEFER_NOTE),
    h('p', {}, FUNDS_NOTE),
    h('p', {}, FREE_NOTE),
    compact ? h('details', { class: 'bento-tile' }, h('summary', { class: 'bento-stat-bar' }, '局域网联机怎么连？'), steps) : steps);
}
