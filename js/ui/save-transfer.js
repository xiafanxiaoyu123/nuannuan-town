// 文件与粘贴文本复用同一校验、比较和提交入口。预览不写入存档。
import { S, exportSaveFile, previewSaveImport, importSaveFile, importRecoveryInfo, restoreBeforeImport, MAX_SAVE_BYTES, getSaveScope } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { account } from '../core/account.js';
import { REWARD_LABELS } from '../core/reward-progress.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { h, fmt } from '../core/util.js';
import { navigateButtonGrid } from './components/actions.js';
import { preferenceTime } from './components/preferences-backup.js';
import { saveOverview, shopOverview, saveComparison } from './components/preferences-save.js';

const row = (...children) => h('div', { class: 'save-transfer-row',
  onkeydown: e => navigateButtonGrid(e, e.currentTarget, 'button, a.btn') }, ...children);

function recoveryCard(kind, label, onPreview) {
  const owner = account.profile?.id;
  const read = () => account[kind + 'Recovery'];
  const copy = read();
  if (!copy) return null;
  const current = () => account.profile?.id === owner && read()?.text === copy.text;
  const title = label + '冲突副本';
  const side = copy.source === 'cloud' ? '原云端' : '原本机';
  const button = h('button', { type: 'button', class: 'btn alt', 'data-save-action': kind + '-review',
    onclick: () => onPreview(kind, copy.text, title + ' · ' + side) }, '对比' + title);
  const card = h('section', { class: 'save-recovery-card' },
    h('h3', {}, title),
    h('p', { class: 'fine' }, '保留最近一次处理' + label + '冲突时被替换的进度。先对比再决定是否导入，不能合并进度或重复领奖。'),
    button);
  return { kind, card, current, button };
}

export function saveTransferPanel(ui, opts = {}) {
  if (!opts.onBack && ui?._pendingModalBack) {
    opts = { ...ui._pendingModalBack, ...opts };
    ui._pendingModalBack = null;
  }
  let pending = null, serial = 0, closed = false, working = false, downloadUrl = '';
  const original = S, scope = getSaveScope();
  let lastExport = null;
  const copied = LOCAL_PLAY ? '已复制自由试玩进度，只能在本地试玩模式导入。' : '已复制存档文本，可在另一台设备粘贴导入。';
  const ready = () => !closed && !working && S === original && scope === getSaveScope();
  const status = h('p', { class: 'save-transfer-status', role: 'status', 'aria-live': 'polite' });
  const preview = h('div', { class: 'save-transfer-preview' });
  const recover = importRecoveryInfo();
  const cancel = h('button', { class: 'btn alt', 'data-save-action': 'cancel', onclick: cancelPreview }, '取消预览');
  const commit = h('button', { class: 'btn', disabled: true, 'data-save-action': 'import', onclick: submit }, '导入这份存档并刷新');
  const confirmation = row(cancel, commit);
  confirmation.hidden = true;
  function submit() {
    if (!ready() || !pending || commit.disabled) return;
    const copy = recoveryFor(pending.method);
    if (copy && !copy.current()) {
      clearPreview();
      showStatus('账号或副本已变化。请重新打开存档迁移核对。', true);
      return;
    }
    if (pending.method === 'paste' && pasteText.value !== pending.text) {
      clearPreview();
      showStatus('文本已变化，请重新检查。', true);
      return;
    }
    audio.sfx('click');
    working = true;
    commit.disabled = choose.disabled = true;
    const result = importSaveFile(pending.text);
    if (!result.ok) {
      working = false;
      commit.disabled = choose.disabled = false;
      showStatus(result.error, true);
      return;
    }
    feel.cue('ui_confirm', { sfx: 'ok', el: commit });
    showStatus('导入成功，正在打开这份存档…');
    location.reload();
  }
  function showStatus(text, bad = false) {
    status.setAttribute('role', bad ? 'alert' : 'status');
    status.classList.toggle('is-error', bad);
    status.textContent = text;
    review.scrollTop = 0;
  }
  function clearPreview() {
    pending = null;
    commit.disabled = true;
    confirmation.hidden = true;
    preview.replaceChildren();
    overview.hidden = false;
    return ++serial;
  }
  function cancelPreview() {
    if (!ready() || !pending) return false;
    audio.sfx('tab');
    const focus = recoveryFor(pending.method)?.button || (pending.method === 'paste' && textTransfer.open ? inspectText : choose);
    clearPreview();
    showStatus('已取消导入预览，当前进度未改变。');
    focus.focus();
    return true;
  }
  function showPreview(text, source, method = 'file') {
    if (!ready()) return;
    const detail = previewSaveImport(text);
    pending = { text, method };
    const metadata = source + ' · ' + preferenceTime(detail.exportedAt) + (detail.migrated ? ' · 旧版会自动迁移' : '');
    preview.replaceChildren(h('p', { class: 'fine save-preview-meta' }, metadata),
      saveComparison(S, detail.summary));
    overview.hidden = true;
    confirmation.hidden = false;
    commit.disabled = false;
    // 整张表格缩放会把吸顶列名推到滚动区外。
    feel.cue('ui_confirm', { sfx: 'ok' });
    showStatus(recover ? '检查通过。导入会替换当前进度和旧恢复点。' : '检查通过。导入会先留恢复点，再替换当前进度。');
  }
  // TXT 是带有 JSON 内容的 UTF-8 纯文本，方便在手机文件管理器、聊天软件和记事本之间迁移；
  // 同时保留 .json 选择，兼容旧版本已经导出的存档。部分旧 Android WebView 没有 File.text，
  // 这里用 FileReader 回退，避免“选择了文件但没有任何预览”的静默失败。
  const readFileText = (file) => {
    if (typeof file?.text === 'function') return file.text();
    if (typeof FileReader === 'undefined') return Promise.reject(new Error('当前设备无法读取文本文件，请升级系统 WebView 后重试。'));
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('文件读取失败，请重新选择导出的存档 TXT。'));
      reader.readAsText(file, 'utf-8');
    });
  };
  // 核对与导入分别绑定选择器。即使文件选择器迟到，也不能把一次只读核对转成导入预览。
  const fileInput = (attrs, read) => h('input', {
    type: 'file', hidden: true, accept: '.txt,.json,text/plain,application/json', ...attrs,
    onchange: e => chooseFile(e.currentTarget, read),
    oncancel: () => { if (ready()) showStatus('没有选择文件，当前进度未改变。'); },
  });
  const input = fileInput({ 'aria-label': '选择暖暖小镇存档 TXT 或 JSON 文件', 'data-save-file': '' }, showPreview);
  const checkInput = fileInput({ 'aria-label': '只核对刚导出的存档文件', 'data-verify-file': '' }, verifyExport);
  async function chooseFile(picker, read) {
    if (!ready()) return;
    const file = picker.files?.[0], token = clearPreview();
    picker.value = '';
    if (!file) { showStatus('没有选择文件，当前进度未改变。'); return; }
    if (file.size > MAX_SAVE_BYTES) { showStatus('文件超过 2 MB，未读取。请选择暖暖小镇导出的 TXT 或 JSON 存档。', true); return; }
    showStatus('正在检查文件…');
    try {
      const text = await readFileText(file);
      if (ready() && token === serial) read(text, '文件 · ' + file.name);
    } catch (error) {
      if (ready() && token === serial) showStatus(error.message || '文件读取失败，当前进度未改变。', true);
    }
  }
  const choose = h('button', { type: 'button', class: 'btn alt', 'data-save-action': 'choose', onclick: () => {
    if (!ready()) return;
    audio.sfx('click');
    clearPreview();
    showStatus('只读取你选择的文件。检查通过后再确认导入。');
    input.click();
  } }, '选择存档文件');
  function verifyExport(text, source) {
    if (!lastExport) return;
    const detail = previewSaveImport(text);
    if (text.replace(/\r\n?/g, '\n').trim() !== lastExport.text.trim()) {
      showStatus('文件可以读取，内容与本次导出不同。请核对文件名和时间。当前进度未改变。', true);
      return;
    }
    preview.replaceChildren(h('p', { class: 'fine save-preview-meta' }, source),
      saveOverview(detail.summary, preferenceTime(detail.exportedAt)));
    feel.cue('ui_confirm', { sfx: 'ok', el: verify });
    showStatus('核对通过。文件可读，与本次导出一致。没有导入或覆盖任何进度。');
  }
  const verify = h('button', { type: 'button', class: 'btn alt', hidden: true, 'data-save-action': 'verify', onclick: () => {
    if (!ready() || !lastExport) return;
    audio.sfx('click');
    clearPreview();
    showStatus('请选择刚保存的「' + lastExport.filename + '」。只核对文件内容，不导入。');
    checkInput.click();
  } }, '核对导出文件');
  function rememberExport(out) {
    lastExport = out;
    verify.hidden = !out;
  }
  const downloadFallback = h('a', { class: 'btn alt save-download-fallback', hidden: true, 'data-save-action': 'download-fallback', target: '_blank', rel: 'noopener' }, '如果没有下载，点此保存');
  function nativeDownload(out) {
    // 旧版 Android 没有公共下载目录写入能力。失败时保留文本迁移，不将 Blob 回退当成成功。
    let success = false;
    try { success = globalThis.NikkiNative.saveText(out.filename, out.text); } catch {}
    if (success) {
      feel.cue('ui_confirm', { sfx: 'ok', el: download });
      rememberExport(out);
      showStatus('已保存到设备「下载」目录。可点「核对导出文件」确认内容。');
      return;
    }
    exportText.value = out.text;
    exportBlock.hidden = false;
    textTransfer.open = true;
    exportText.scrollIntoView({ block: 'nearest' });
    showStatus('文件未保存到设备。已展开完整存档文本，请点击「复制存档文本」或手动全选复制。', true);
  }
  function browserDownload(out) {
    if (downloadUrl) { try { URL.revokeObjectURL(downloadUrl); } catch {} }
    downloadUrl = URL.createObjectURL(new Blob([out.text], { type: 'text/plain;charset=utf-8' }));
    downloadFallback.href = downloadUrl;
    downloadFallback.download = out.filename;
    downloadFallback.hidden = false;
    const url = downloadUrl;
    const link = h('a', { href: url, download: out.filename, hidden: true });
    document.body.append(link); link.click();
    // 某些 Chromium/WebView 会在 click 返回后才读取 Blob URL；保留节点一帧，
    // 否则会出现按钮有反馈、但下载列表里没有文件的竞态。
    setTimeout(() => link.remove(), 1000);
    rememberExport(out);
    const desktop = /Electron/i.test(navigator.userAgent);
    showStatus(desktop
      ? '已发起下载。请到系统「下载」目录查找 ' + out.filename + '，再核对文件。'
      : '已发起下载。保存后可核对文件。若没有下载通知，请点下方的备用保存链接。');
  }
  const download = h('button', { class: 'btn', 'data-save-action': 'export', onclick: () => {
    if (!ready()) return;
    audio.sfx('click');
    clearPreview();
    rememberExport(null);
    downloadFallback.hidden = true;
    try {
      const out = exportSaveFile();
      if (typeof globalThis.NikkiNative?.saveText === 'function') nativeDownload(out);
      else browserDownload(out);
    } catch (error) { showStatus(error.message || '暂时无法导出，请稍后重试。', true); }
  } }, '导出当前存档');
  // 文本编辑的 Ctrl+A、方向键等交给浏览器；避免被小镇移动快捷键消费。
  const textKey = e => { if (e.code !== 'Escape') e.stopPropagation(); };
  const exportText = h('textarea', { class: 'save-transfer-textarea', readonly: true, rows: 5, 'aria-label': '当前存档文本，可全选复制', 'data-save-text': 'export', onkeydown: textKey });
  const copy = h('button', { type: 'button', class: 'btn alt', 'data-save-action': 'copy', onclick: async () => {
    if (!ready()) return;
    audio.sfx('click');
    const token = clearPreview();
    exportText.focus(); exportText.select();
    try {
      const native = globalThis.NikkiNative;
      if (native?.copyText && native.copyText(exportText.value)) {
        if (ready() && token === serial) showStatus(copied);
        return;
      }
    } catch { /* 继续使用浏览器剪贴板或手动复制 */ }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(exportText.value);
      if (ready() && token === serial) showStatus(copied);
    } catch { if (ready() && token === serial) showStatus('浏览器未允许复制。存档文本已全选，请使用系统的复制操作。'); }
  } }, '复制存档文本');
  const exportBlock = h('div', { class: 'save-export-block', hidden: true }, exportText, row(copy));
  const display = h('button', { type: 'button', class: 'btn alt', 'data-save-action': 'show-text', onclick: () => {
    if (!ready()) return;
    audio.sfx('click');
    try {
      clearPreview();
      exportText.value = exportSaveFile().text;
      exportBlock.hidden = false;
      showStatus('已显示当前存档文本。可复制全文，或在文本框中手动全选复制。');
      exportText.scrollIntoView({ block: 'nearest' });
    }
    catch (error) { showStatus(error.message || '暂时无法生成存档文本。', true); }
  } }, '显示当前存档文本');
  const pasteText = h('textarea', { class: 'save-transfer-textarea', rows: 5, maxlength: MAX_SAVE_BYTES, placeholder: '在这里粘贴完整存档文本', 'aria-label': '粘贴要导入的存档文本', 'data-save-text': 'import', onkeydown: textKey, oninput: () => {
    clearPreview(); showStatus('文本已变化。点击「检查粘贴的存档」重新预览。');
  } });
  const inspectText = h('button', { type: 'button', class: 'btn alt', 'data-save-action': 'preview-text', onclick: () => {
    if (!ready()) return;
    audio.sfx('click');
    clearPreview();
    if (!pasteText.value.trim()) {
      showStatus('请先粘贴完整存档文本，或点击「显示当前存档文本」后复制全文。', true);
      return;
    }
    try { showPreview(pasteText.value, '粘贴文本', 'paste'); }
    catch (error) { showStatus(error.message || '文本读取失败，当前进度未改变。', true); }
  } }, '检查粘贴的存档');
  const textTransfer = h('details', { class: 'save-text-transfer',
    ontoggle: () => {
      if (textTransfer.open && ready() && exportBlock.hidden) textTransfer.scrollIntoView({ block: 'start' });
    } },
    h('summary', { onclick: () => audio.sfx('tab') }, '使用存档文本迁移'),
    h('div', { class: 'save-text-transfer-body' },
      h('p', { class: 'fine' }, '只复制给自己的设备。这里不会自动读取剪贴板。'),
      row(display), exportBlock,
      h('label', { class: 'save-paste-label' }, '从另一台设备粘贴存档', pasteText), row(inspectText)));
  async function restore(e) {
    if (!ready()) return;
    audio.sfx('click');
    const link = e.currentTarget;
    const message = '回到 ' + preferenceTime(recover.at) + ' 的进度（' + fmt(recover.coins)
      + ' 噗灵）。当前进度会被替换，不另建恢复点。建议先导出当前进度。';
    const ok = await ui.confirm('恢复导入前的进度', message, '恢复并刷新', { focusCancel: true });
    if (!ok || !ready() || !link.isConnected) return;
    const latest = importRecoveryInfo();
    if (!latest || latest.invalid || JSON.stringify(latest) !== JSON.stringify(recover)) {
      showStatus('恢复点已变化，请重新打开存档迁移页核对。', true);
      return;
    }
    working = true;
    const result = restoreBeforeImport();
    if (!result.ok) {
      working = false;
      showStatus(result.error, true);
      return;
    }
    feel.cue('ui_confirm', { sfx: 'ok', el: link });
    location.reload();
  }
  const copies = Object.entries(REWARD_LABELS).map(([kind, label]) => recoveryCard(kind, label, previewCopy)).filter(Boolean);
  const recoveryFor = kind => copies.find(item => item.kind === kind);
  function previewCopy(kind, text, title) {
    if (!ready()) return;
    clearPreview();
    if (!recoveryFor(kind)?.current()) return showStatus('账号或副本已变化，请重新打开存档迁移。', true);
    audio.sfx('click');
    try { showPreview(text, title, kind); }
    catch (error) { showStatus(error.message || '副本暂时无法读取。', true); }
  }
  function checkCopyOwner() {
    for (const copy of copies) copy.card.hidden = !copy.current();
    if (!recoveryFor(pending?.method)?.card.hidden) return;
    clearPreview();
    showStatus('账号或副本已变化，请重新打开存档迁移。', true);
  }
  if (copies.length) window.addEventListener('nuannuan:account', checkCopyOwner);
  const recoverySection = h('section', { class: 'save-recovery-card' },
    h('h3', {}, '导入前恢复点'),
    recover && !recover.invalid ? [
      saveOverview(recover, preferenceTime(recover.at)),
      h('button', { class: 'btn alt', 'data-save-action': 'restore', onclick: restore }, '恢复导入前的进度'),
      h('details', {}, h('summary', {}, '查看恢复点店铺'), shopOverview(recover)),
    ] : h('p', { class: 'fine' }, recover?.invalid ? '恢复点无法读取，当前存档仍可正常导出。' : '首次导入成功后，这里会保留导入前的进度。'),
    h('p', { class: 'fine' }, '五分钟备份不会覆盖此记录。下次成功导入时，才会换成新的导入前进度。'));
  const overview = h('div', { class: 'save-standby' }, ...copies.map(copy => copy.card), recoverySection, shopOverview(S));
  const review = h('div', { class: 'pref-scroll save-review' }, status, preview, overview);
  const workspace = h('section', { class: 'save-workspace', 'aria-label': '核对存档与恢复' }, review, confirmation);
  const files = h('section', { class: 'pref-scroll save-files', 'aria-label': '文件与文本迁移' },
    saveOverview(S, '当前小镇'), row(download, choose, verify, downloadFallback), input, checkInput, textTransfer,
    h('p', { class: 'fine' }, LOCAL_PLAY ? '试玩文件和文本只能在自由试玩中导入。导入普通档只会复制到试玩槽。'
      : '导出后请自行保管。选取文件只会预览，核对后再决定是否替换。'));
  const body = h('div', { class: 'save-transfer' },
    h('div', { class: 'prefs-head' }, h('h2', {}, LOCAL_PLAY ? '试玩存档迁移' : '存档迁移'), h('small', {}, 'UTF-8 TXT · 兼容旧版 JSON · 上限 2 MB')),
    h('div', { class: 'prefs-layout' }, files, workspace));
  function escape() {
    if (cancelPreview()) return true;
    if (!textTransfer.open) return false;
    audio.sfx('tab');
    textTransfer.open = false;
    textTransfer.querySelector('summary')?.focus();
    return true;
  }
  function close() {
    closed = true;
    if (copies.length) window.removeEventListener('nuannuan:account', checkCopyOwner);
    serial++;
    pending = lastExport = null;
    exportText.value = pasteText.value = '';
    if (!downloadUrl) return;
    try { URL.revokeObjectURL(downloadUrl); } catch {}
    downloadUrl = '';
  }
  return ui.modal(body, { ribbon: '存档', cls: 'preferences-modal save-transfer-modal', onBack: opts.onBack,
    backLabel: opts.backLabel, onEscape: escape, onClose: close });
}
