// 设置、帮助、教程入口与标题画面。
// 由 ui.js 的具名方法使用 .apply(this, arguments) 调用；不安装原型、不创建单例。
import { h, fmt } from '../core/util.js';
import { townDayNumber } from '../shared/calendar.js';
import { S, hasSave, currentQuest, visitLocked } from '../core/state.js';
import { openHelp } from './help-panel.js';
import { quickPreferences } from './components/preferences-graphics.js';
import { preferencesAbout } from './components/preferences-about.js';
import { preferenceBackup } from './components/preferences-backup.js';
import { controlsPanel, performancePanel } from './preferences.js';
import { calendarPanel } from './calendar.js';
import { saveTransferPanel } from './save-transfer.js';
import { tutorialPreferenceControl } from './tutorials.js';
import { account, accountSummary } from '../core/account.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { redeemPanel } from './redeem-panel.js';
import { memberShopPanel } from './member-shop-panel.js';
import { svg } from './components/svg.js';
import { click, navigateButtonGrid } from './components/actions.js';

export function settingsPanel(opts = {}) {
  if (!opts.onBack && this._pendingModalBack) {
    opts = { ...this._pendingModalBack, ...opts };
    this._pendingModalBack = null;
  }
  const source = S, g = this.game, backup = preferenceBackup(this);
  let dialog;
  const available = () => !dialog?.veil?._closed && S === source;
  const action = fn => click(() => { if (available()) fn(); });
  const returnTo = key => () => this.settingsPanel({ ...opts, focusOpen: key });
  const branch = (key, open) => action(() => {
    dialog.close(true);
    open({ onBack: returnTo(key), backLabel: '设置' });
  });
  const launch = event => action(() => {
    dialog.close(true);
    requestAnimationFrame(() => window.dispatchEvent(new CustomEvent(event)));
  });
  const tool = (key, glyph, label, onclick) => h('button', {
    class: 'pref-link', 'data-settings-open': key, 'data-tile-tier': 'tool', onclick,
  }, svg(glyph), label);
  const confirmClear = async () => {
    if (visitLocked() || globalThis.__nuannuanDecorTransaction) return this.toast('请先结束做客或装修，再管理存档。');
    const ok = await this.confirm('清空存档', '当前小镇的噗灵、服饰、家园和进度都会被清空。建议先导出留存，清空后无法撤销。',
      '清空并重开', { focusCancel: true });
    if (!ok || !available() || visitLocked() || globalThis.__nuannuanDecorTransaction) return;
    dialog.close(true);
    g.resetAll();
  };
  const accountLabel = accountSummary();
  const accountHint = LOCAL_PLAY ? '离线试玩环境' : account.serviceMissing ? '离线版存档说明' : account.profile ? '云存档与同步状态' : '连接云端存档';
  const links = h('div', { class: 'settings-links', onkeydown: navigateButtonGrid },
    h('button', { class: 'pref-link', 'data-settings-open': 'controls', 'data-tile-tier': 'core', 'data-tile-sub': '摇杆 · 灵敏度 · 字号',
      onclick: branch('controls', back => controlsPanel(this, back)) }, svg('hand'), '操作与显示'),
    h('button', { class: 'pref-link', 'data-settings-open': 'performance', 'data-tile-tier': 'core', 'data-tile-sub': '帧率 · 清晰度 · 诊断',
      onclick: branch('performance', back => performancePanel(this, back)) }, svg('bolt'), '画面与性能'),
    tool('transfer', 'shelf', '存档导出 / 导入', branch('transfer', back => saveTransferPanel(this, back))),
    h('button', { class: 'pref-link account-entry', 'data-settings-open': 'account', 'data-tile-tier': 'core', 'data-tile-sub': accountHint,
      title: accountLabel, onclick: branch('account', back => this.accountPanel(back)) }, svg('user'), h('span', {}, accountLabel)),
    tool('help', 'book', '玩法帮助 · 全部教程', branch('help', back => this.helpPanel(back))),
    tool('calendar', 'calendar', '日历与时间', branch('calendar', back => calendarPanel(this, back))),
    tool('redeem', 'gift', '兑换码', branch('redeem', back => redeemPanel(this, back))),
    h('button', { class: 'pref-link', 'data-settings-open': 'member-shop', 'data-tile-tier': 'core', 'data-tile-sub': '星使权益与礼包',
      onclick: branch('member-shop', back => this.withBack(back.onBack, back.backLabel, () => memberShopPanel(this))) }, svg('crown'), '会员商城'),
    tool('clean-screenshot', 'camera', '清屏截图', launch('nuannuan:clean-screenshot')),
    tool('title', 'door', '回到标题', action(() => { dialog.close(true); g.toTitle(); })),
    (window.NikkiNative?.hasAndroidUpdateSource?.() || window.NikkiDesktop?.updates)
      && tool('check-update', 'up', '检查更新', launch('nuannuan:check-update')));
  const body = h('div', { class: 'settings settings-home' },
    h('div', { class: 'prefs-head' }, h('h2', {}, '设置'), backup.row),
    h('div', { class: 'prefs-layout' }, quickPreferences(this),
      h('section', { class: 'pref-scroll settings-tools', 'aria-label': '小镇工具与账号' }, links,
        tutorialPreferenceControl(),
        h('p', { class: 'fine' }, LOCAL_PLAY ? '自由试玩与正式存档分开保存。'
          : account.serviceMissing ? '更换设备或清理浏览器数据前，请先导出本机存档。'
          : '未登录也能在本机游玩。登录后可在账号页查看云存档同步状态。'),
        preferencesAbout(),
        h('details', { class: 'settings-danger-row' },
          h('summary', {}, '清空当前存档'),
          h('p', { class: 'fine' }, '清空前，建议先用「存档导出 / 导入」备份进度。'),
          h('button', { class: 'btn alt sm', 'data-settings-clear': '', onclick: action(confirmClear) }, '清空存档')))));
  dialog = this.modal(body, { ribbon: '系统设置', cls: 'preferences-modal', onBack: opts.onBack, backLabel: opts.backLabel, onClose: backup.close });
  if (opts.focusOpen) requestAnimationFrame(() => {
    if (!available()) return;
    const entry = [...links.children].find(el => el.dataset.settingsOpen === opts.focusOpen);
    entry?.focus({ preventScroll: true });
    entry?.scrollIntoView({ block: 'nearest' });
  });
  return dialog;
}
export function tutorial(id, force = false, options = {}) { return this.tutorials.request(id, force, options); }

export function cancelTutorials(reason) { this.tutorials?.cancelAll(reason); }

export function helpPanel(opts = {}) { return openHelp(this, opts); }

// 字标用独立笔画保证离线包、系统字体回退时仍保留一致的造型。旧版皮肤沿用文字标题。
const WARM_GLYPH = 'M6 14H21V56H6ZM6 34H21M30 11Q48 10 61 5M31 20L34 24M44 18L46 22M60 16L56 23M30 31H61M28 40H63M39 31Q38 50 24 64M37 48H57Q51 58 35 65M41 53Q49 61 63 64';
const SIGN_LETTERS = [
  [58, 41, -6, 1.08, WARM_GLYPH],
  [139, 31, 2, 1.09, WARM_GLYPH],
  [224, 47, -5, 0.85, 'M17 6L13 17M7 17H28V58H7ZM7 37H28M44 6Q42 17 34 26M41 16H62Q64 42 60 58Q58 67 47 63M40 33L47 42'],
  [32, 129, -6, 1.14, 'M29 6L37 13M5 21H64M29 22Q28 48 9 63M29 34H54Q54 52 50 60Q47 66 37 63'],
  [115, 120, 2, 1.14, 'M15 9V48M5 25H25M4 53L25 45M31 19H55V37M27 37H65M41 6V30Q41 54 24 64M44 38Q49 53 63 63'],
  [203, 118, -5, 1.14, 'M35 6V56Q35 66 22 62M17 24Q13 38 5 46M53 23Q61 33 65 44'],
  [284, 111, 3, 1.14, 'M15 6Q12 17 5 23M13 14H24M10 28H23M6 40H25M16 29V60L24 54M30 12H63M46 5L44 19M34 49V20H58V49M34 30H58M34 39H58M27 50H65M40 57L30 64M54 57L64 63'],
];

function titleWordmark() {
  const letters = SIGN_LETTERS.map(([x, y, tilt, scale, d]) =>
    `<path transform="translate(${x} ${y}) rotate(${tilt}) scale(${scale})" d="${d}"/>`).join('');
  return h('h1', { 'aria-label': '暖暖的方块小镇' },
    h('span', { class: 'title-type', html: '暖暖的<br><em>方块</em>小镇' }),
    h('span', { class: 'title-sign', 'aria-hidden': 'true', html: `
      <svg viewBox="0 0 403 219" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <g stroke="#fffcf3" stroke-width="6" fill="#6ba690">
          <path d="M34 100C9 94 7 67 9 60C29 61 44 81 34 100Z"/>
          <path d="M34 103C14 96 5 104 4 110C19 120 32 114 34 103Z"/>
          <path d="M343 87C362 60 377 65 390 73C386 91 364 99 343 87Z"/>
          <path d="M346 92Q391 86 393 119Q359 124 346 92Z"/>
        </g>
        <g stroke="#fffcf3" stroke-width="4" fill="#f6bd51">
          <path d="M43 23Q45 39 58 41Q45 42 43 59Q40 43 27 41Q40 38 43 23Z"/>
          <path d="M219 4Q222 22 238 25Q221 28 219 46Q216 28 200 25Q216 22 219 4Z"/>
          <path d="M379 141Q381 155 395 157Q381 160 379 175Q375 160 365 157Q375 155 379 141Z"/>
          <circle cx="252" cy="30" r="6"/><circle cx="26" cy="182" r="7"/>
        </g>
        <g transform="translate(279 21) rotate(6 40 45)">
          <path d="M8 83V45L-1 44L40 9L57 23V15H70V34L82 44H74V83Z" fill="#fffbde" stroke="#fffdf6" stroke-width="14"/>
          <path d="M8 83V43L40 13L74 43V83Z" fill="#fff1cb" stroke="#a16c51" stroke-width="4"/>
          <path d="M57 28V15H70V37" fill="#f2a08d" stroke="#a16c51" stroke-width="4"/>
          <path d="M2 45L40 10L80 45" stroke="#367b76" stroke-width="14"/>
          <path d="M2 42L40 7L80 42" stroke="#8ed1b5" stroke-width="8"/>
          <path d="M18 83V64A10 10 0 0 1 38 64V83Z" fill="#e07981" stroke="#a16c51" stroke-width="3"/>
          <circle cx="31" cy="70" r="2" fill="#fff"/>
          <path d="M47 55H65V70H47ZM56 55V70M47 63H65" fill="#bde1d6" stroke="#548681" stroke-width="3"/>
          <path d="M40 32C35 25 24 35 40 44C56 35 45 25 40 32" fill="#e66e77" stroke="none"/>
          <path d="M83 82Q89 72 78 69Q71 68 68 77Q62 72 56 77Q50 81 53 86" fill="#92c393" stroke="#4b8b79" stroke-width="3"/>
        </g>
        <g stroke="#ca8367" stroke-width="17" transform="translate(0 5)">${letters}</g>
        <g stroke="#fffcf2" stroke-width="18">${letters}</g>
        <g stroke="#ce5367" stroke-width="7.4">${letters}</g>
      </svg>` }));
}

function titleActions(ui, has) {
  const game = ui.game;
  const heroHint = has ? `第 ${townDayNumber(S.gday)} 天 · 噗灵 ${LOCAL_PLAY ? '∞' : fmt(S.coins || 0)}` : '初到花愿镇';
  const skipLabel = LOCAL_PLAY || account.profile ? '跳过引导' : '我玩过，跳过所有引导';
  const accountLabel = LOCAL_PLAY ? '自由试玩' : account.serviceMissing ? '本机存档' : account.profile ? '我的账号' : '登录 / 云存档';
  const sub = 'btn alt title-tile-sub';
  return h('div', { class: 'acts', onkeydown: navigateButtonGrid },
    h('button', { class: 'btn title-tile-hero', 'data-tile-pill': heroHint, onclick: click(() => game.begin(!has)) },
      svg('play'), has ? '继续游戏' : '开始游戏'),
    has ? h('button', { class: sub, onclick: click(async () => {
      if (await ui.confirm('重新开始', '开始新游戏会覆盖当前存档，所有进度都会被清空。', '重新开始', { focusCancel: true })) game.begin(true);
    }) }, svg('rotate'), '重新开始')
      : h('button', { class: sub, 'data-skip-all-tutorials': '', onclick: click(() => game.begin(true, { skipTutorials: true })) }, skipLabel),
    LOCAL_PLAY && h('button', { class: sub, 'data-local-travel': 'build', onclick: click(() => game.localPlayTravel('build')) }, '直达建造岛'),
    h('button', { class: sub, onclick: click(() => ui.accountPanel()) }, svg('user'), accountLabel),
    account.profile && h('button', { class: sub, onclick: click(() => ui.mailPanel()) }, svg('mail'), '邮件'));
}

export function showTitle() {
  if (this.title) return;
  const has = hasSave() && S.started;
  const repairedStairs = (S.buildHeightArchive || []).some(a => a.source === 'buildPlaced' && a.blockedStairs > 0);
  const nextStop = has && currentQuest();
  this.title = h('div', { class: 'title' },
    h('div', { class: 'eyebrow' }, 'NIKKI · BLOCK TOWN'),
    titleWordmark(),
    nextStop ? h('div', { class: 'sub title-route' }, svg('mapPin'), '主线 · ', nextStop.text)
      : h('div', { class: 'sub' }, '打工', h('i'), '种田', h('i'), '换装', h('i'), '布置家园'),
    titleActions(this, has),
    (this.accountStatus = h('p', { class: 'account-status' }, accountSummary())),
    repairedStairs && h('p', { class: 'fine build-migration-note' }, '已收回被楼板或屋顶遮挡的旧楼梯，请留出楼梯口后重新放置。原建筑布局已保留备份。'),
    h('div', { class: 'legal' }, '非官方同人作品 · 暖暖与大喵的角色形象归属叠纸游戏（Papergames）· 游戏本体免费体验'),
    h('div', { class: 'ver' }, 'FAN-MADE · WEBGL'));
  this.root.append(this.title);
}

export function refreshTitle() {
  if (!this.title) return;
  this.title.remove(); this.title = null; this.showTitle();
}

export function hideTitle() {
  if (!this.title) return;
  const t = this.title;
  t.inert = true;
  t.classList.add('out');
  setTimeout(() => t.remove(), 700);
  this.title = null;
}
