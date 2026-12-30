// 账号、云冲突与邮件面板；保留原会话归属检查和关闭清理。
// 由 ui.js 的具名方法使用 .apply(this, arguments) 调用；不安装原型、不创建单例。
import { panelArt } from './components/panel-art.js';
import { h, fmt } from '../core/util.js';
import { townDayNumber } from '../shared/calendar.js';
import { S, comparisonInventory } from '../core/state.js';
import { comparisonTable, inventoryRows } from './components/preferences-save.js';
import { audio } from '../core/audio.js';
import { isBuildRoof } from '../world/yard-building.js';
import { MAX_BUILD_FLOOR } from '../world/build-constants.js';
import { live } from '../live/api.js';
import { openMailInbox } from './mail-inbox.js';
import { saveTransferPanel } from './save-transfer.js';
import { account, accountSummary as currentAccountSummary, cloudProgressLabel } from '../core/account.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { click } from './components/actions.js';
import { memberShopPanel } from './member-shop-panel.js';
import { memberNote } from './member-note.js';
import { PANTRY, RECIPE, parseDishKey } from '../shared/homestead.js';

export function mailAttachmentText(item) {
  const qualities = { normal: '家常', tasty: '可口', fine: '精致' };
  const labels = { crops: '作物', seeds: '种子', decor: '家具' };
  return (item.ops || []).map(op => {
    if (op.type === 'coins') return `噗灵 +${fmt(op.amount)}`;
    if (op.type === 'owned') return `解锁 ${op.ids.length} 件物品`;
    if (op.type === 'pantry') return Object.entries(op.items || {}).map(([id, n]) => `${PANTRY[id]?.name || '牧场材料'} ×${fmt(n)}`).join('、');
    if (op.type === 'dishes') return Object.entries(op.items || {}).map(([id, n]) => {
      const parsed = parseDishKey(id);
      return parsed ? `${RECIPE[parsed.recipe].name}（${qualities[parsed.quality]}${parsed.variant === 'milky' ? '·奶香' : ''}）×${fmt(n)}` : `料理 ×${fmt(n)}`;
    }).join('、');
    return `${labels[op.type] || '物品'} ${Object.values(op.items || {}).reduce((a, b) => a + b, 0)} 份`;
  }).join('、');
}

export function refreshAccountUi() {
  this._accountConflict?.checkOwner();
  const progress = this.root?.querySelector('[data-cloud-progress]');
  if (progress) progress.textContent = cloudProgressLabel();
  if (this.accountStatus) this.accountStatus.textContent = currentAccountSummary();
  if (this.accountEntry) this.accountEntry.textContent = currentAccountSummary();
}

export function canShowMailNotice() {
  return !!S.started && !this.title && !this.game?.busy && this.modals === 0
    && !document.hidden && !document.body.classList.contains('clean-screenshot');
}

export function mailNotice(summary) {
  const owner = account.profile?.id;
  if (!owner || !this.canShowMailNotice()) return false;
  this._mailNotice?.remove();
  this._mailNotice = this.toast(Number(summary?.unclaimed) > 0 ? '收到新邮件，有礼包等待领取' : '收到新邮件', {
    kind: 'mail-notice', life: 6500, action: '查看邮件',
    onAction: () => { if (account.profile?.id === owner && this.canShowMailNotice()) this.mailPanel(); },
  });
  return true;
}

export async function refreshMailBadge(summary) {
  if (!this.mailBtn) return;
  const label = this.mailBtn.querySelectorAll('span')[1];
  const owner = account.profile?.id;
  if (!owner) summary = {};
  else if (summary === undefined) {
    try { summary = await account.mailSummary(); }
    catch { return; /* 暂时断网保留上次提醒，不把未知状态当作零封邮件。 */ }
    if (account.profile?.id !== owner) return;
  }
  const pending = Math.max(0, Number(summary?.pending) || 0);
  const unclaimed = Math.max(0, Number(summary?.unclaimed) || 0);
  if (!pending) { this._mailNotice?.remove(); this._mailNotice = null; }
  const checking = !!owner && account.mailNeedsCheck;
  const hint = pending ? `邮件，${pending} 封待处理，${unclaimed} 份礼包待领取` : '邮件';
  if (label) label.textContent = checking ? '邮件 · 核对' : pending ? `邮件 · ${pending}` : '邮件';
  this.mailBtn.classList.toggle('has-mail', pending > 0 || checking);
  this.mailBtn.classList.toggle('has', pending > 0 || checking);
  this.mailBtn.setAttribute('aria-label', checking ? hint + '，上次领取待核对' : hint);
  this.refreshMenuBadges?.();
  this._mailPanelSummary?.(summary || {});
}

function offlineAccountPanel(ui, kind, opts) {
  const manage = () => {
    modal.close(true);
    saveTransferPanel(ui, { onBack: () => ui.accountSessionPanel(kind, opts), backLabel: '本机存档' });
  };
  const modal = ui.modal(h('div', { class: 'account-session', 'data-offline-save': '' },
    h('h2', {}, '本机存档'),
    h('p', { class: 'bento-stat-bar' }, '离线版会在本机保存小镇进度。账号、邮件和云同步需要使用联网版。'),
    h('p', { class: 'fine' }, '换设备、移动游戏文件或清理浏览器数据前，请先导出存档。导入时可以先比较两份进度。'),
    h('button', { type: 'button', class: 'btn', 'data-offline-transfer': '', onclick: click(manage) }, '存档导出 / 导入')),
  { ribbon: '离线版', onBack: opts.onBack, backLabel: opts.backLabel });
  return modal;
}

export function accountSessionPanel(kind, opts = {}) {
  if (!opts.onBack && this._pendingModalBack) {
    opts = { ...this._pendingModalBack, ...opts };
    this._pendingModalBack = null;
  }
  if (this._accountAccessModal && !this._accountAccessModal.veil._closed) return this._accountAccessModal;
  if (account.serviceMissing) {
    this._accountAccessModal = offlineAccountPanel(this, kind, opts);
    return this._accountAccessModal;
  }
  let modal, verifying = false;
  const status = h('p', { class: 'fine bento-stat-bar', 'aria-live': 'polite' }, '正在确认登录状态…');
  const retry = h('button', { type: 'button', class: 'btn', hidden: true, onclick: click(() => verify()) }, '重新连接');
  const verify = async () => {
    if (verifying || modal.veil._closed) return;
    verifying = true;
    retry.disabled = true;
    status.textContent = '正在确认登录状态…';
    try {
      const user = await account.ensureSession();
      if (modal.veil._closed) return;
      modal.close(true);
      this._accountAccessModal = kind === 'mail'
        ? (user ? this.showMailPanel(opts) : this.showAccountPanel({ ...opts, onBack: () => this.mailPanel(opts), backLabel: '邮件中心' }))
        : this.showAccountPanel(opts);
    } catch (error) {
      if (modal.veil._closed) return;
      status.textContent = `暂时无法连接账号服务，已有账号和本机进度会保留。${error.message || '请检查网络后重试。'}`;
      retry.hidden = false; requestAnimationFrame(() => retry.focus({ preventScroll: true }));
    } finally { verifying = false; retry.disabled = false; }
  };
  modal = this.modal(h('div', { class: 'account-session' }, h('h2', {}, kind === 'mail' ? '邮件中心' : '账号与云存档'), status, retry), { ribbon: kind === 'mail' ? '邮件中心' : '账号中心', onBack: opts.onBack, backLabel: opts.backLabel });
  this._accountAccessModal = modal;
  verify();
  return modal;
}

export function mailPanel(opts = {}) { return this.accountSessionPanel('mail', opts); }

export function showMailPanel(opts = {}) { return openMailInbox(this, opts, mailAttachmentText); }

export function accountSummary(data) {
  if (!data) return '暂无';
  const d = data.data || data;
  const pieces = d.buildPlaced || [], levels = pieces.reduce((max, e) => Math.max(max, isBuildRoof(e.id) ? Math.min(MAX_BUILD_FLOOR + 1, e.level || 0) : Math.min(MAX_BUILD_FLOOR + 1, (e.level || 0) + 1)), 0);
  const island = d.buildQuest?.stage === 3 && d.buildQuest?.rewarded ? '已开放' : ['未接邀请', '准备便当', '等待首航'][d.buildQuest?.stage || 0] || '未开放';
  const plans = (d.decorLayouts?.build || []).filter(Boolean).length;
  return `噗灵 ${fmt(d.coins || 0)} · 第 ${townDayNumber(d.gday)} 天 · 房屋 Lv.${d.house || 1} · 海风岛${island} · ${pieces.length} 件摆放 / 最高 ${levels} 楼 / ${plans} 套方案`;
}

function comparisonFacts(snapshot) {
  const data = snapshot?.data || snapshot;
  if (!data) return '';
  const values = [];
  if (Number.isSafeInteger(snapshot?.revision)) values.push('版本 ' + snapshot.revision);
  const time = new Date(snapshot?.updatedAt || data.savedAt || 0);
  if (time.getTime() > 0) {
    const two = value => String(value).padStart(2, '0');
    values.push(`${time.getFullYear()}/${two(time.getMonth() + 1)}/${two(time.getDate())} ${two(time.getHours())}:${two(time.getMinutes())}`);
  }
  if (Array.isArray(data.owned)) values.push(`衣橱 ${new Set(data.owned).size} 件`);
  return values.join(' · ');
}

function inventoryDifferences(local, cloud) {
  if (!local || !cloud?.data) return [];
  const rows = inventoryRows(comparisonInventory(local), comparisonInventory(cloud.data));
  return rows.filter(([, before, after]) => before !== after);
}

function compareProgress(ui, result, local, cloud, more) {
  const changes = inventoryDifferences(result.local, result.cloud);
  const show = (node, snapshot, column) => {
    const facts = comparisonFacts(snapshot);
    node.replaceChildren(...(facts ? [h('strong', {}, facts), h('br')] : []), ui.accountSummary(snapshot));
    for (const row of changes.slice(0, 2)) node.append(h('br'), h('strong', {}, row[0] + ' ' + row[column]));
  };
  show(local, result.local, 1);
  show(cloud, result.cloud, 2);
  more.open = false;
  more.hidden = changes.length <= 2;
  more.replaceChildren();
  if (more.hidden) return;
  const rows = changes.slice(2);
  more.append(h('summary', {}, '还有 ' + rows.length + ' 项冰箱和染坊差异'),
    comparisonTable(rows, '冰箱和染坊的其他差异', ['项目', '本机', '云端']));
}

function confirmProgress(ui, choice, result, signal, review) {
  const local = choice === 'local';
  const picked = local ? result.local : result.cloud;
  const detail = comparisonFacts(picked);
  if (local && !result.cloud) {
    const who = account.profile?.username || '当前账号';
    const origin = account.differentSaveOwner ? '这份本机进度此前同步到其他账号或服务器。' : '';
    return ui.confirm('上传到「' + who + '」？',
      origin + '确认后会在当前账号创建云存档，后续进度跟随当前账号。原云档保持不变。',
      '确认创建云档', { focusCancel: true, signal });
  }
  const what = local ? '将用本机进度替换云端进度，其他设备同步后也会使用这份进度。'
    : '将替换本机进度并重新载入。替换前会在此设备保留一份备份。';
  if (review.token && local) {
    const warning = '云端可能已有' + review.label + '记录。已领取的物品不能重领。'
      + (review.dish ? '已送达的食盒不会撤回。' : '');
    return ui.confirm('确定要替换云端进度？',
      warning + '两份进度不会合并。原云端进度会保存在「存档迁移」的' + review.label + '冲突副本中，每类只留最近一次。',
      '保留副本并上传', { focusCancel: true, signal });
  }
  return ui.confirm(local ? '上传本机进度？' : '载入云端进度？',
    [detail, ui.accountSummary(picked), what].filter(Boolean).join('。'),
    local ? '确认上传' : '确认载入', { focusCancel: true, signal });
}

export function accountConflictPanel(result) {
  this._accountConflict?.checkOwner();
  if (this._accountConflict && !this._accountConflict.modal.veil._closed) {
    this._accountConflict.update(result);
    return this._accountConflict.modal;
  }
  let m;
  const owner = account.profile?.id;
  const entry = { busy: false, resolved: false, modal: null, confirmation: null };
  entry.checkOwner = () => {
    if (owner === account.profile?.id) return true;
    entry.resolved = true;
    entry.busy = false;
    entry.confirmation?.abort();
    m.close(true);
    return false;
  };
  const title = h('span');
  const note = h('p', { class: 'fine' });
  const localButton = h('button', { type: 'button', class: 'btn alt', onclick: click(() => closeAnd('local')) });
  const cloudButton = h('button', { type: 'button', class: 'btn', onclick: click(() => closeAnd('cloud')) }, '使用云端进度');
  const actions = h('div', { class: 'account-actions', onkeydown: (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
    const idx = btns.indexOf(e.target?.closest?.('button'));
    if (idx < 0 || btns.length < 2) return;
    e.preventDefault();
    audio.sfx('tab');
    btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
  } });
  const localSummary = h('span');
  const cloudSummary = h('span');
  const moreInventory = h('details', { class: 'account-inventory' });
  const status = h('p', { class: 'fine bento-stat-bar', 'aria-live': 'polite' });
  function readReview(cloud) {
    try { return account.rewardReview(cloud); }
    catch (error) { status.textContent = error.message; return null; }
  }
  entry.update = (next) => {
    const previous = entry.result;
    entry.confirmation?.abort();
    entry.result = next;
    compareProgress(this, next, localSummary, cloudSummary, moreInventory);
    if (!next.cloud) {
      title.textContent = '确认本机进度归属';
      cloudSummary.textContent = '当前账号还没有云存档';
      localButton.textContent = '为当前账号创建云档';
      actions.replaceChildren(localButton);
      status.textContent = '同步已暂停。稍后处理不会上传。';
      note.textContent = account.differentSaveOwner
        ? '本机进度曾与其他账号或服务器同步。请先核对当前账号，原云档保持不变。'
        : '请先核对当前账号和本机进度，再决定是否创建云档。';
      return;
    }
    title.textContent = '发现两份进度';
    localButton.textContent = '保留本机并上传';
    actions.replaceChildren(localButton, cloudButton);
    note.textContent = account.differentSaveOwner
      ? '本机进度曾与其他账号或服务器同步。两份进度无法合并，请先核对归属。'
      : '两份进度无法合并。选云端会在此设备备份本机进度，选本机会替换云端进度。';
    const review = readReview(next.cloud);
    if (!review) return;
    status.textContent = review.token ? review.label + '待核对。选择后可到「存档迁移」对比副本。'
      : previous ? '进度有变化，已更新对比。请重新核对再选择。' : '同步已暂停。稍后处理会保留两份进度。';
  };
  entry.update(result);
  const setBusy = (busy) => {
    entry.busy = busy;
    m?.box.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
  };
  const closeAnd = async (choice) => {
    if (entry.busy || entry.confirmation || m.veil._closed || !entry.checkOwner()) return;
    const preview = entry.result;
    const review = readReview(preview.cloud);
    if (!review) return;
    entry.confirmation = new AbortController();
    try {
      const agreed = await confirmProgress(this, choice, preview, entry.confirmation.signal, review);
      if (!agreed || preview !== entry.result || m.veil._closed || !entry.checkOwner()) return;
    } finally { entry.confirmation = null; }
    setBusy(true);
    status.textContent = '正在同步，请稍候…';
    try {
      const r = await account.resolveSync(choice, review.token);
      if (!entry.checkOwner() || m.veil._closed) return;
      if (r.kind === 'conflict') { entry.update(r); return r; }
      if (r.kind !== choice) {
        status.textContent = '这次同步尚未完成，进度已保留，请稍后重试。';
        this.handleSyncResult(r);
        return r;
      }
      entry.resolved = true;
      setBusy(false);
      m.close(true);
      if (r.kind === 'cloud') {
        this.toast('已使用云端进度，正在重新载入');
        setTimeout(() => location.reload(), 220);
      } else if (r.kind === 'local') this.toast(review.token ? '已上传本机进度。原云端进度可在「存档迁移」查看。' : '已将本机进度上传到云端');
      return r;
    } catch (error) {
      if (!entry.checkOwner() || m.veil._closed) return;
      if (error.status === 409 && error.body?.conflict) entry.update({ kind: 'conflict', cloud: error.body.conflict, local: entry.result.local });
      else status.textContent = error.message || '同步失败，进度已保留，请稍后重试。';
      this.toast(error.message || '同步失败，请稍后重试', { kind: 'warn', life: 4200 });
    } finally { setBusy(false); }
  };
  m = this.modal(h('div', { class: 'account conflict' },
    h('h2', {}, title, account.profile?.username && h('small', {}, ' · ' + account.profile.username)),
    h('div', { class: 'account-compare' },
      h('div', { class: 'bento-row-card account-compare-card' }, h('b', {}, '💻 本机进度'), localSummary),
      h('div', { class: 'bento-row-card account-compare-card is-cloud' }, h('b', {}, '☁️ 云端进度'), cloudSummary)),
    moreInventory, actions,
    h('div', { class: 'account-postpone' }, status,
      h('button', { type: 'button', class: 'btn alt sm', onclick: click(() => m.close(true)) }, '稍后处理')),
    note), {
      ribbon: '核对进度', beforeClose: () => !entry.busy,
      onClose: () => {
        entry.confirmation?.abort();
        if (this._accountConflict === entry) this._accountConflict = null;
        if (!entry.resolved && owner === account.profile?.id) Promise.resolve(account.resolveSync('cancel')).catch((error) => this.toast(error.message || '暂停同步失败，请稍后重试', { kind: 'warn' }));
      },
    });
  entry.modal = m;
  this._accountConflict = entry;
  if (!result.cloud) m.box.querySelector('.account-postpone button')?.focus({ preventScroll: true });
  return m;
}

export function handleSyncResult(result) {
  if (!result) return;
  if (result.kind === 'conflict') return this.accountConflictPanel(result);
  if (result.kind === 'sync-error') {
    this.refreshAccountUi();
    this.toast(`账号已登录，云存档暂未同步：${result.error?.message || result.message || '请检查网络后在账号面板重试。'}`, { kind: 'warn', life: 5000 });
    return;
  }
  if (result.kind === 'premium-required') {
    this.refreshAccountUi();
    if (result.interactive) this.toast('云同步当前未开放，本机进度已保留，可在设置中导出 / 导入', { life: 4200 });
    return;
  }
  if (result.kind === 'downloaded-cloud') {
    if (S.started) return setTimeout(() => location.reload(), 180);
    this.refreshTitle();
    this.toast('已加载云端进度');
  } else if (result.kind === 'uploaded-local') this.toast('本机进度已上传到云端');
}

export function accountPanel(opts = {}) {
  if (!opts.onBack && this._pendingModalBack) {
    opts = { ...this._pendingModalBack, ...opts };
    this._pendingModalBack = null;
  }
  return LOCAL_PLAY ? this.localPlayPanel(opts) : this.accountSessionPanel('account', opts);
}

export function localPlayPanel(opts = {}) {
  if (!LOCAL_PLAY || this.game.busy) return;
  let modal;
  const go = (zone) => { modal.close(true); this.game.localPlayTravel(zone); };
  modal = this.modal(h('div', { class: 'local-play-panel' },
    h('h2', {}, '本地自由试玩'),
    h('p', { class: 'bento-stat-bar' }, '建造岛已开放，家具不限量，购买和建造免费。全部服饰、店铺关卡、房屋扩建和拍照工具均已解锁。'),
    h('div', { class: 'row bento-row-card', style: { flexWrap: 'wrap', gap: '.6rem' }, onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
    } },
      h('button', { type: 'button', class: 'btn', 'data-local-travel': 'build', onclick: click(() => go('build')) }, '直达建造岛'),
      h('button', { type: 'button', class: 'btn alt', 'data-local-travel': 'house', onclick: click(() => go('house')) }, '进入小屋'),
      h('button', { type: 'button', class: 'btn alt', 'data-local-travel': 'home', onclick: click(() => go('home')) }, '前往后院'),
      h('button', { type: 'button', class: 'btn alt', 'data-local-travel': 'town', onclick: click(() => go('town')) }, '返回小镇')),
    h('p', { class: 'fine' }, '试玩自动保存到本机独立存档。建筑保留五格承重、拆除保护及室内外摆放规则。')),
    { ribbon: '自由试玩', onBack: opts.onBack, backLabel: opts.backLabel });
  return modal;
}

function logoutAccount(ui, modal) {
  const result = account.logout();
  modal.close(true);
  ui.refreshTitle();
  result.then(state => {
    if (account.profile) return;
    if (!state.pending) return ui.toast('已退出账号');
    ui.toast(state.persisted ? '本机已退出，联网后将重试退出服务。' : '服务器退出未确认，本机也未能记住退出。请联网后确认，暂勿共用设备。', { kind: 'warn' });
  });
}

export function showAccountPanel(opts = {}) {
  let m;
  const navAccountActions = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
    const idx = btns.indexOf(e.target?.closest?.('button'));
    if (idx < 0 || btns.length < 2) return;
    e.preventDefault();
    audio.sfx('tab');
    btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
  };
  if (account.profile) {
    const status = h('p', { class: 'fine account-service-status', 'aria-live': 'polite' }, '正在获取云同步状态…');
    const refresh = async () => {
      refreshBtn.disabled = true;
      try {
        const access = await account.refreshEntitlements();
        status.textContent = (access.freeEntitlements ? '当前限免开放，所有账号可使用远程联机、云存档和自动更新，且限免期间不会扣除付费会员天数、到期时间自然顺延。' : '')
          + (access.cloudSync ? '云存档服务已开通。' : '云同步当前未开放，本机进度已保留。')
          + (access.autoUpdate ? '客户端更新服务已启用。' : '可通过官网手动下载更新。');
      } catch (error) {
        status.textContent = '暂时无法刷新服务状态，本机进度已保留。' + (error.message || '请稍后重试。');
      } finally { refreshBtn.disabled = false; }
    };
    const refreshBtn = h('button', { type: 'button', class: 'btn alt sm', onclick: click(refresh) }, '刷新状态');
    const syncBtn = h('button', { type: 'button', class: 'btn', 'data-account-action': 'sync', onclick: click(async () => {
      if (syncBtn.disabled) return;
      syncBtn.disabled = true;
      try { const r = await account.prepareSync(); m.close(true); this.handleSyncResult({ ...r, interactive: true }); }
      catch (error) { this.toast(error.message || '同步失败', { kind: 'warn' }); }
      finally { syncBtn.disabled = false; }
    }) }, '立即同步');
    const body = h('div', { class: 'account' },
      h('h2', {}, '账号与云存档'),
      h('div', { class: 'bento-stat-bar bento-row-card account-overview-card' },
        h('div', { class: 'account-overview-main' },
          h('div', { class: 'account-user-row' },
            h('span', { class: 'account-user-badge' }, '👤 已登录'),
            h('b', {}, `当前账号：${account.profile.username}`)),
          h('p', { class: 'fine account-local-summary' }, `本机摘要：${this.accountSummary(S)}`),
          h('p', { class: 'fine', 'data-cloud-progress': '', role: 'status' }, cloudProgressLabel()),
          status),
        refreshBtn),
      h('div', { class: 'row account-actions bento-row-card', onkeydown: navAccountActions },
        syncBtn,
        h('button', { type: 'button', class: 'btn alt', 'data-account-friends': '', 'data-account-action': 'friends', onclick: click(() => { m.close(true); this.friendsPanel?.({ onBack: () => this.accountPanel({ ...opts, focusAccountBtn: '[data-account-friends]' }), backLabel: '账号与云存档' }); }) }, '👥 我的好友'),
        h('button', { type: 'button', class: 'btn alt', 'data-account-action': 'member', onclick: click(() => { m.close(true); this.withBack(() => this.accountPanel({ ...opts, focusAccountBtn: '[data-account-action="member"]' }), '账号与云存档', () => memberShopPanel(this)); }) }, '会员商城'),
        h('button', { type: 'button', class: 'btn alt', 'data-account-action': 'transfer', onclick: click(() => { m.close(true); saveTransferPanel(this, { onBack: () => this.accountPanel({ ...opts, focusAccountBtn: '[data-account-action="transfer"]' }), backLabel: '账号与云存档' }); }) }, '导出 / 导入存档'),
        h('button', { type: 'button', class: 'btn alt', 'data-account-action': 'logout', onclick: click(() => logoutAccount(this, m)) }, '退出账号')),
      h('p', { class: 'fine' }, '多台设备登录同一账号即可同步进度。有不同存档时会先让你选择，不会悄悄覆盖。本机导出 / 导入仍可用于手动备份，请使用不重复的密码。'),
      memberNote({ compact: true }));
    m = this.modal(body, { ribbon: '账号中心', onBack: opts.onBack, backLabel: opts.backLabel });
    if (opts.focusAccountBtn) body.querySelector(opts.focusAccountBtn)?.focus({ preventScroll: true });
    refresh();
    return m;
  }
  const username = h('input', { class: 'account-input', type: 'text', autocomplete: 'username', placeholder: '用户名（3-32位）', maxlength: '32', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); password.focus(); } else if (e.key === 'Escape' && e.currentTarget.value) { e.preventDefault(); e.stopPropagation(); audio.sfx('tab'); e.currentTarget.value = ''; } } });
  const password = h('input', { class: 'account-input', type: 'password', autocomplete: 'current-password', placeholder: '密码（至少8位）', maxlength: '128', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); submit('login'); } else if (e.key === 'Escape' && e.currentTarget.value) { e.preventDefault(); e.stopPropagation(); audio.sfx('tab'); e.currentTarget.value = ''; } } });
  const tip = h('p', { class: 'fine account-tip bento-row-card' }, '未登录时进度保存在本机，登录后获取最新的云同步状态。');
  const policy = h('p', { class: 'fine account-policy bento-stat-bar', 'aria-live': 'polite' }, '正在获取服务状态…');
  account.accessPolicy().then((value) => {
    policy.textContent = value.freeEntitlements ? '当前限免开放：所有账号统一使用远程联机、云存档和客户端更新，限免期间不扣除付费会员天数、到期自然顺延。' : '账号服务状态以登录后的显示为准；后续限免期间不扣除付费会员天数，到期自然顺延。';
  }).catch(() => { policy.textContent = '暂时无法获取服务状态，你仍可继续本机游玩。'; });
  let submitting = false;
  const submit = async (mode) => {
    if (submitting) return;
    const u = username.value.trim(), p = password.value;
    if (!u || !p) { tip.textContent = '请填写用户名和密码。'; return; }
    submitting = true;
    username.disabled = password.disabled = true;
    try {
      const r = mode === 'register' ? await account.register(u, p) : await account.login(u, p);
      m.close(true); this.refreshTitle(); this.handleSyncResult(r);
      if (r.kind !== 'premium-required' && r.kind !== 'conflict' && r.kind !== 'downloaded-cloud' && r.kind !== 'sync-error') this.toast(mode === 'register' ? '账号已创建，云存档已准备好' : '登录成功');
      if (r.kind !== 'conflict' && r.kind !== 'downloaded-cloud' && typeof opts.onBack === 'function' && opts.backLabel && opts.backLabel !== '设置') opts.onBack();
    } catch (error) {
      username.disabled = password.disabled = false;
      tip.textContent = error.message || '操作失败，请稍后重试';
      (!username.value.trim() ? username : password).focus({ preventScroll: true });
    } finally { submitting = false; }
  };
  m = this.modal(h('div', { class: 'account account-login' },
    panelArt('account', 'panel-hero'), h('h2', {}, '账号与云存档'),
    h('p', {}, '登录同一账号，在手机、电脑和网页版继续你的小镇进度。'),
    policy,
    username, password,
    h('div', { class: 'row account-actions bento-row-card', onkeydown: navAccountActions },
      h('button', { type: 'button', class: 'btn', onclick: click(() => submit('login')) }, '登录'),
      h('button', { type: 'button', class: 'btn alt', onclick: click(() => submit('register')) }, '注册账号')),
    tip,
    h('p', { class: 'fine' }, '不登录也能离线游玩，设置中的导出 / 导入存档继续保留。请勿使用与其他网站相同的密码。')), { ribbon: '账号中心', onBack: opts.onBack, backLabel: opts.backLabel });
  return m;
}
