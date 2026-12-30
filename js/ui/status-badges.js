// 会员 / 赞助者专属标志（2026-10-29）：左上头像旁的小徽章 + 头像菜单顶部的身份卡（会员到期时间、赞助礼包领取）。
// 身份只读账号权益：会员 = portal_member，赞助者 = sponsor（运营在工作台手动授予），客户端不自行判定。
import { S, save, bus, checkAch, checkQuest } from '../core/state.js';
import { account } from '../core/account.js';
import { audio } from '../core/audio.js';
import { h } from '../core/util.js';
import { CLOTH, DECO } from '../data.js';
import { SPONSOR_SET, SPONSOR_DECOR, SPONSOR_GIFT_VERSION } from '../sponsor-items.js';

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

// 会员状态：只认真正开通的会员（兑换 / 购买 / 手动），统一限免发的权益不算；validUntil 为 null 表示长期有效。
// 限免期间开通的会员照样显示——远程联机只认会员，不认限免。
export function memberStatus(ent = account.entitlements, now = Date.now()) {
  if (!ent) return null;
  const entry = (ent.entitlements || []).find((e) => e.feature === 'portal_member' && e.source !== 'free_public');
  if (!entry) return null;
  const until = entry.validUntil;
  if (until !== null && until <= now) return { active: false, until, expired: true };
  return { active: true, until, permanent: until === null, daysLeft: until === null ? null : Math.max(0, Math.ceil((until - now) / DAY)) };
}
export const isSponsor = (ent = account.entitlements) => !!ent?.features?.includes('sponsor');

export const SPONSOR_CLOTHES = ['h', 'd', 's', 'a', 'b'].map((p) => `${p}_${SPONSOR_SET.id}`);
export const sponsorGiftClaimed = () => (S.sponsorGift?.v || 0) >= SPONSOR_GIFT_VERSION;

// 领取赞助专属礼包：一整套心愿金蔷薇 + 三件赞助家具。只在账号确实带 sponsor 权益时可领，每份存档一次。
export function claimSponsorGift(ent = account.entitlements) {
  if (!isSponsor(ent) || sponsorGiftClaimed()) return false;
  for (const id of SPONSOR_CLOTHES) if (CLOTH[id] && !S.owned.includes(id)) S.owned.push(id);
  for (const d of SPONSOR_DECOR) if (DECO[d.id]) S.decor[d.id] = (S.decor[d.id] || 0) + 1;
  S.sponsorGift = { v: SPONSOR_GIFT_VERSION, at: Date.now() };
  save(); bus.emit('collection'); bus.emit('decorChanged'); checkQuest(); checkAch();
  return true;
}

// 头像旁的小徽章（只放图标，悬停/长按看说明）
export function compactBadges(ent = account.entitlements) {
  const m = memberStatus(ent), sp = isSponsor(ent), out = [];
  if (m?.active) out.push(h('i', { class: 'status-badge member' + (m.daysLeft !== null && m.daysLeft <= 7 ? ' soon' : ''), title: m.permanent ? '小镇星使 · 长期有效' : `小镇星使 · ${ymd(m.until)} 到期` }, '👑'));
  if (sp) out.push(h('i', { class: 'status-badge sponsor', title: '星愿赞助者' }, '💖'));
  return out;
}

// 头像菜单顶部的身份卡
export function statusCard({ onClaim } = {}, ent = account.entitlements) {
  const m = memberStatus(ent), sp = isSponsor(ent);
  if (!m && !sp) return null;
  const rows = [];
  if (m) {
    const soon = m.active && m.daysLeft !== null && m.daysLeft <= 7;
    rows.push(h('div', { class: 'status-row member' + (m.active ? '' : ' expired') + (soon ? ' soon' : ''), 'data-status': 'member' },
      h('b', {}, '👑 小镇星使'),
      h('span', {}, m.active ? (m.permanent ? '长期有效' : `${ymd(m.until)} 到期`) : `已于 ${ymd(m.until)} 到期`),
      h('small', {}, m.active ? '可以开远程联机房间，朋友不用开会员也能进；限免期间不扣会员天数，到期自然顺延' : '到期后只能局域网联机；续费后恢复远程联机')));
  }
  if (sp) {
    const claimed = sponsorGiftClaimed();
    rows.push(h('div', { class: 'status-row sponsor', 'data-status': 'sponsor' },
      h('b', {}, '💖 星愿赞助者'),
      h('span', {}, claimed ? '感谢你对小镇的支持' : '专属礼包待领取'),
      !claimed && h('button', { type: 'button', class: 'btn sm gold', 'data-sponsor-claim': '', onclick: () => { if (claimSponsorGift(ent)) { audio.sfx('reward'); onClaim?.(); } } }, '领取礼包')));
  }
  return h('div', { class: 'menu-status' }, ...rows);
}
