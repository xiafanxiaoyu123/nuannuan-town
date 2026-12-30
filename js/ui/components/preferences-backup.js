// 五分钟备份与导入恢复点不是同一条记录。这里只读取、更新或读取已存在的五分钟备份。
import { h, fmt } from '../../core/util.js';
import { S, autosave, backupInfo, restoreBackup, getSaveScope, visitLocked, bus } from '../../core/state.js';
import { click, navigateButtonGrid } from './actions.js';

export function preferenceTime(at) {
  const time = new Date(at);
  if (!at || !Number.isFinite(time.getTime())) return '时间未记录';
  const pad = n => String(n).padStart(2, '0');
  return time.getFullYear() + '/' + pad(time.getMonth() + 1) + '/' + pad(time.getDate())
    + ' ' + pad(time.getHours()) + ':' + pad(time.getMinutes());
}

export function preferenceBackup(ui) {
  const source = S, scope = getSaveScope();
  const live = () => source === S && scope === getSaveScope() && row.isConnected && !row.closest('.veil.out');
  const blocked = () => visitLocked() || !!globalThis.__nuannuanDecorTransaction;
  const stamp = h('span', { class: 'pref-save-stamp', role: 'status', 'aria-live': 'polite', 'data-backup-status': '' });
  const write = h('button', { class: 'btn alt sm', 'data-backup-write': '', onclick: click(writeNow) }, '立即存档并备份');
  const read = h('button', { class: 'btn alt sm', 'data-backup-read': '', onclick: click(recover) }, '读取备份');
  const row = h('div', { class: 'saverow', onkeydown: navigateButtonGrid }, stamp, write, read);
  let displayed, savedAt = S.savedAt;
  function render(error = '') {
    // autosave 可能已更新内存时间但写入失败，必须以本机实际读到的备份为准。
    const data = backupInfo();
    displayed = Number.isFinite(data?.coins) ? data : null;
    savedAt = S.savedAt;
    const lock = blocked();
    write.disabled = lock;
    read.disabled = lock || !displayed;
    const message = displayed ? preferenceTime(displayed.at) + ' · ' + fmt(displayed.coins) + ' 噗灵' : '暂未生成可读备份';
    stamp.replaceChildren(h('b', {}, error || (lock ? '做客或装修时暂停存档' : '每 5 分钟更新备份')), h('small', {}, message));
    stamp.setAttribute('role', error ? 'alert' : 'status');
  }
  function writeNow() {
    if (!live() || blocked()) return;
    if (!autosave()) {
      render('存档未完成，请检查空间');
      ui.toast('存档或备份未完成，请检查本机存储空间。', { kind: 'warn' });
      return;
    }
    render();
    ui.toast('已存档，五分钟备份已更新。');
  }
  async function recover() {
    if (!live() || blocked() || !displayed) return;
    const before = displayed;
    const ok = await ui.confirm('读取备份', '回到 ' + preferenceTime(before.at) + ' 的进度（' + fmt(before.coins)
      + ' 噗灵）。之后的进度会被替换。建议先导出当前存档。', '读取备份', { focusCancel: true });
    if (!ok || !live() || blocked()) return;
    const latest = backupInfo();
    if (!latest || latest.at !== before.at || latest.coins !== before.coins) {
      render('备份已变化，请重新核对');
      return;
    }
    if (restoreBackup()) location.reload();
    else render('备份不可读，已保留原进度');
  }
  render();
  const off = bus.on('saveFailed', () => { if (live()) render('存档未完成，请检查空间'); });
  const timer = setInterval(() => {
    if (live() && (savedAt !== S.savedAt || write.disabled !== blocked())) render();
  }, 2000);
  return { row, close: () => { clearInterval(timer); off(); } };
}
