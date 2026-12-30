// 游客尚未核实开房资格。只有账号已有明确的会员门槛时才显示商城入口。
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { account } from '../core/account.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { MEMBER_REQUIRED_TITLE } from '../shared/member-copy.js';
import { memberNote } from './member-note.js';
import { memberShopPanel } from './member-shop-panel.js';
export { memberNote, isMemberRequired } from './member-note.js';

function hostPrompt() {
  if (LOCAL_PLAY) return { kind: 'local', title: '当前是本地自由试玩', note: '试玩进度单独保存在本机。想远程开房，请在普通存档中登录。' };
  if (account.serviceMissing) {
    return { kind: 'local', title: '当前版本未连接账号服务', note: '本机仍可继续游玩。远程开房需要使用已配置账号服务的版本。' };
  }
  if (!account.profile) return { kind: 'guest', title: '登录后查看远程开房资格', note: '限免期间，登录就能开房。限免结束后，只有房主需要会员，加入房间的朋友不用开通。' };
  return { kind: 'membership', title: MEMBER_REQUIRED_TITLE };
}

export function memberRequiredDialog(ui, { onLan = null, onBack = null, backLabel = '', focusSelector = '' } = {}) {
  let m;
  const close = () => m?.close(true);
  const prompt = hostPrompt();
  const showShop = prompt.kind === 'membership';
  const offerLan = onLan && (showShop || typeof globalThis.RTCPeerConnection === 'function');
  const login = () => {
    audio.sfx('click');
    close();
    // 账号面板处理登录、存档选择与冲突。返回原入口，由玩家再点开房。
    ui.accountPanel({
      backLabel: '远程联机',
      onBack: () => account.profile ? onBack?.() : memberRequiredDialog(ui, { onLan, onBack, backLabel, focusSelector: '[data-member-login]' }),
    });
  };
  const body = h('div', {
    class: 'member-required bento-row-card', 'data-member-required': prompt.kind,
    style: { background: 'linear-gradient(180deg, #FFFDF9 0%, #FFF3F7 100%)', borderRadius: '18px', padding: '12px 14px' },
  },
    h('h2', {
      class: 'bento-stat-bar',
      style: { background: '#FFEAF2', color: '#912D58', borderRadius: '12px', padding: '6px 12px', marginBottom: '10px' },
    }, prompt.title),
    showShop ? memberNote() : h('div', { class: 'member-note bento-row-card', style: { fontSize: 'max(12px, .82rem)' } },
      h('p', {}, prompt.note),
      offerLan && h('p', {}, '同一 WiFi 或热点下可免费配对。到朋友家做客时，双方都要登录。')),
    h('div', { class: 'row member-required-acts bento-tile', onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
    } },
      prompt.kind === 'guest' && h('button', { type: 'button', class: 'btn bento-tile', 'data-member-login': '', onclick: login }, '去登录'),
      offerLan && h('button', { type: 'button', class: prompt.kind === 'guest' ? 'btn alt bento-tile' : 'btn bento-tile', 'data-member-lan': '', onclick: () => { audio.sfx('tab'); close(); onLan(); } }, showShop ? '📡 改用局域网联机（免费）' : '免费局域网'),
      showShop && h('button', { type: 'button', class: onLan ? 'btn alt bento-tile' : 'btn bento-tile', 'data-member-shop': '', onclick: () => { audio.sfx('click'); close(); memberShopPanel(ui, { onBack: () => memberRequiredDialog(ui, { onLan, onBack, backLabel, focusSelector: '[data-member-shop]' }), backLabel: '远程联机' }); } }, '去会员商城'),
      h('button', { type: 'button', class: 'btn alt bento-tile', onclick: () => { const backBtn = m?.veil?.querySelector('.mback'); if (backBtn) { backBtn.click(); return; } audio.sfx('click'); close(); } }, '知道了')),
    !showShop && h('details', { class: 'member-note', style: { fontSize: 'max(12px, .82rem)' } },
      h('summary', {}, '查看联机规则与配对步骤 ›'), memberNote()));
  m = ui.modal(body, { ribbon: '远程联机', cls: 'live-modal', onBack, backLabel });
  if (focusSelector) body.querySelector?.(focusSelector)?.focus?.({ preventScroll: true });
  return m;
}

// 远程开房前的客户端预检：不是会员就弹提示并返回 false（服务端仍会再校验一次）。
// 本地权益可能是旧的（刚在官网买了会员、游戏一直开着），拒绝前先重查一次；查不到就按本地状态提示。
export async function requireRemoteHost(ui, opts = {}) {
  if (account.canHostRemote()) return true;
  if (account.profile) { try { await account.refreshEntitlements(); } catch { /* 离线时按本地状态 */ } }
  if (account.canHostRemote()) return true;
  memberRequiredDialog(ui, opts);
  return false;
}
