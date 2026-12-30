import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { feedbackComposer } from './components/feedback-compose.js';

const PLATFORMS = { mobile: '手机', desktop: '电脑', web: '网页' };
const ICONS = { mobile: '📱', desktop: '💻', web: '🌐' };
const STATUS = { pending: '待处理', fixed: '已修复', deferred: '暂缓', rejected: '已拒绝' };

function platformButtons(selected) {
  const group = h('div', { class: 'fb-platforms', role: 'group', 'aria-label': '选择适用端（可多选）' });
  for (const [id, name] of Object.entries(PLATFORMS)) {
    const button = h('button', {
      type: 'button', class: 'fb-plat-btn bento-tile', 'data-fb-platform': id,
      onclick: () => {
        audio.init(); audio.sfx('tab'); feel.cue('ui_tick', button);
        if (selected.has(id)) selected.delete(id);
        else selected.add(id);
        paint();
      },
    }, h('span', { class: 'fb-plat-check', 'aria-hidden': 'true' }, '✓'), ICONS[id] + ' ' + name);
    function paint() {
      button.classList.toggle('on', selected.has(id));
      button.setAttribute('aria-pressed', String(selected.has(id)));
    }
    paint();
    group.append(button);
  }
  return group;
}

function localTime(ms) {
  if (!ms) return '';
  const d = new Date(ms), pad = n => String(n).padStart(2, '0');
  return (d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function exportFeedback({ platforms, bugText, suggestionText }) {
  const rows = ['暖暖的方块小镇 · 优化建议', '适用端　' + platforms.map(id => PLATFORMS[id]).join('、')];
  if (bugText) rows.push('', '遇到的问题', bugText);
  if (suggestionText) rows.push('', '改进建议', suggestionText);
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/plain;charset=utf-8' }));
  const link = h('a', { href: url, download: '小镇反馈-' + Date.now() + '.txt', hidden: true });
  document.body.append(link);
  link.click();
  setTimeout(() => { link.remove(); URL.revokeObjectURL(url); }, 1000);
}

function feedbackRow(item) {
  const status = Object.hasOwn(STATUS, item.status) ? item.status : 'pending';
  const label = item.localOnly ? '等待发送' : STATUS[status];
  const tags = item.platforms.map(id => h('span', { class: 'fb-plat-tag bento-tile', 'data-fb-item-platform': id }, PLATFORMS[id] || id));
  return h('div', { class: 'fb-item bento-row-card', 'data-fb-item': item.id, 'data-fb-item-status': status },
    h('div', { class: 'fb-item-top' },
      h('div', { class: 'fb-tags' }, ...tags, h('span', { class: 'fb-time' }, localTime(item.createdAt))),
      h('span', { class: 'fb-status ' + status, 'data-fb-status': status }, label)),
    item.bugText && h('p', { class: 'fb-line' }, h('b', {}, '问题　'), h('span', {}, item.bugText)),
    item.suggestionText && h('p', { class: 'fb-line' }, h('b', {}, '建议　'), h('span', {}, item.suggestionText)),
    (status !== 'pending' || item.adminNote) && h('div', { class: 'fb-reply bento-row-card', 'data-fb-reply': '' },
      '工作台处理结果　' + (item.statusLabel || STATUS[status]) + (item.adminNote ? ' · ' + item.adminNote : '')));
}

function feedbackHistory(client, ui) {
  const hint = h('small', { 'data-fb-sync-state': '' }, '正在读取记录…');
  const refresh = h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-fb-refresh': '',
    onclick: () => { audio.init(); audio.sfx('click'); sync(); },
  }, '刷新记录');
  const list = h('div', { class: 'fb-list', 'data-fb-list': '' });
  const panel = h('div', { class: 'fb-section bento-row-card' },
    h('div', { class: 'fb-history-head bento-stat-bar' }, h('h3', {}, '我的反馈', hint), !client.offline && refresh), list);
  let timer, serial = 0;
  function render(rows, synced) {
    const empty = h('p', { class: 'fb-empty bento-row-card' }, '提交后可以在这里查看进度和回复。');
    list.replaceChildren(...(rows.length ? rows.map(feedbackRow) : [empty]));
    client.seen(rows);
    ui.refreshMenuBadges?.();
    const pending = rows.filter(it => it.localOnly).length;
    hint.textContent = pending ? pending + ' 条等待发送' : synced ? '已同步' : '本机记录';
  }
  async function sync() {
    const id = ++serial;
    clearTimeout(timer);
    refresh.disabled = true;
    const response = await client.list();
    if (id !== serial || !panel.isConnected) return;
    render(response.items, response.synced);
    refresh.disabled = false;
    if (!client.offline) timer = setTimeout(sync, 8000);
  }
  function savedLocally() {
    ++serial;
    clearTimeout(timer);
    render(client.cached(), false);
    refresh.disabled = false;
    timer = setTimeout(sync, 8000);
  }
  return { panel, sync, savedLocally, close() { ++serial; clearTimeout(timer); } };
}

export function openFeedbackPanel(ui, client, opts = {}) {
  const platform = globalThis.NikkiDesktop ? 'desktop' : ui.touchControls || globalThis.Capacitor?.isNativePlatform?.() ? 'mobile' : 'web';
  const selected = new Set([platform]);
  const form = feedbackComposer();
  const message = h('span', { class: 'fb-msg', 'data-fb-msg': '', role: 'status', 'aria-live': 'polite' }, '至少填写一项，请勿填写密码或联系方式。');
  const submit = h('button', { type: 'button', class: 'btn sm bento-tile', 'data-fb-submit': '', onclick: submitFeedback },
    client.offline ? '导出反馈 TXT' : '提交到工作台');
  const history = feedbackHistory(client, ui);
  const text = client.offline
    ? '当前为离线版，导出文件只包含所选平台和你填写的内容。'
    : '提交所选平台和填写的内容，附游戏昵称和反馈编号，供查询处理进度。';
  const body = h('div', { class: 'feedback-panel' },
    h('h2', {}, '优化建议与问题反馈'),
    h('p', { class: 'fb-sub bento-stat-bar' }, text),
    h('div', { class: 'fb-section bento-row-card' },
      h('div', { class: 'fb-label' }, h('span', {}, '适用平台'), h('small', {}, '可多选')),
      platformButtons(selected),
      form.element,
      h('div', { class: 'fb-submit-row bento-stat-bar' }, message, submit)),
    (!client.offline || client.cached().length > 0) && history.panel);
  const modal = ui.modal(body, {
    ribbon: '优化建议', onBack: opts.onBack, backLabel: opts.backLabel, onClose: history.close,
    beforeClose: () => form.beforeClose(ui, modal, submit.disabled),
  });
  if (modal.content === body && history.panel.isConnected) history.sync();
  return modal;

  function notice(text, state = '') {
    message.className = 'fb-msg ' + state;
    message.textContent = text;
    if (state === 'warn') audio.sfx('error');
  }

  async function submitFeedback() {
    if (submit.disabled || !body.isConnected || modal.veil._closed) return;
    audio.init();
    const { bugText, suggestionText, typed } = form.read();
    const payload = { platforms: [...selected], bugText, suggestionText };
    if (!selected.size) return notice('请至少选一个平台。', 'warn');
    if (typed.length < 2 && suggestionText.length < 2) {
      form.focus();
      return notice('请写下至少两个字的问题或建议。', 'warn');
    }
    if (client.offline) {
      try {
        exportFeedback(payload);
        notice('已请求下载。文字仍在这里，也可以直接复制。', 'ok');
      } catch { notice('无法开始下载，请复制上方文字。', 'warn'); }
      return;
    }
    submit.disabled = true;
    notice('正在提交…');
    try {
      const result = await client.submit(payload);
      if (!body.isConnected || modal.veil._closed) return;
      form.clearSent(payload);
      if (result.queuedOffline) {
        notice('暂存本机，尚未送达。恢复连接后可刷新记录重试。');
        history.savedLocally();
        return;
      }
      audio.sfx('quest'); feel.cue('collect_pop', submit);
      notice('工作台已收到，可在下方查看进度。', 'ok');
      await history.sync();
    } catch (error) {
      if (body.isConnected && !modal.veil._closed) notice(error.message || '提交失败，文字已保留。', 'warn');
    } finally {
      submit.disabled = false;
    }
  }
}
