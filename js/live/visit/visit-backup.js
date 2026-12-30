// Durable visit recovery belongs to one local save and one authenticated account.
import { S, bus, getSaveScope, serializeState, normalizeSaveData, flushSave } from '../../core/state.js';
import { account } from '../../core/account.js';
import { rebuildVisitHome } from './visit-interior.js';

export const visitBackupKey = () => getSaveScope() + ':visit-backup-v2';
const copy = value => JSON.parse(JSON.stringify(value));
const homeOf = data => ({
  house: data.house, yardLv: data.yardLv, placed: copy(data.placed), floor: copy(data.floor || {}),
  // 旧版 v2 备份不含室内字段，恢复时沿用这个存档位自己的小屋。
  placedIn: copy(data.placedIn ?? S.placedIn ?? []), floorIn: copy(data.floorIn ?? S.floorIn ?? {}),
  wallsIn: copy(data.wallsIn ?? S.wallsIn ?? []),
});
export function createVisitBackup() {
  const key = visitBackupKey();
  if (localStorage.getItem(key)) throw new Error('有尚未处理的做客备份，请先重新打开游戏并处理恢复提示');
  if (!account.profile?.id) throw new Error('请先登录后再做客');
  const record = { version: 2, scope: getSaveScope(), accountId: account.profile.id,
    id: String(Date.now()) + '-' + Math.random().toString(36).slice(2), home: homeOf(serializeState()) };
  localStorage.setItem(key, JSON.stringify(record));
  return record;
}
export function restoreVisitHome(record) {
  if (!record || record.scope !== getSaveScope()) throw new Error('做客备份不属于当前存档');
  Object.assign(S, homeOf(record.home));
}
export function persistVisitHome(record) {
  if (!flushSave()) return false;
  try {
    const key = visitBackupKey(), current = JSON.parse(localStorage.getItem(key) || 'null');
    if (current?.id === record.id) localStorage.removeItem(key);
  } catch { /* Saved safely; retain the recovery record if cleanup is unavailable. */ }
  return true;
}
export async function recoverVisitBackup({ ui, game }) {
  const key = visitBackupKey();
  let record;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      if (localStorage.getItem('nikki-visit-backup-v1')) ui.toast('发现旧版做客备份，已保留；无法确认归属，未覆盖当前存档', { kind: 'warn', life: 5000 });
      return;
    }
    record = JSON.parse(raw);
    if (record?.version !== 2 || record.scope !== getSaveScope() || typeof record.accountId !== 'string' || !record.accountId || typeof record.id !== 'string' || !record.home) throw new Error('备份格式不完整');
    const owner = await account.ensureSession();
    if (!owner || owner.id !== record.accountId) { ui.toast('做客备份属于另一个账号，已保留，当前进度未改变', { kind: 'warn', life: 4500 }); return; }
    const checked = normalizeSaveData({ ...serializeState(), ...record.home });
    record.home = homeOf(checked);
  } catch {
    ui.toast('暂时无法确认做客备份，已保留，当前进度未改变', { kind: 'warn', life: 4500 }); return;
  }
  const source = S;
  const ok = await ui.confirm('做客中断', '上次做客意外中断，是否恢复这个账号在当前存档中的家园布置？选择稍后会保留备份。', '恢复');
  if (!ok) { ui.toast('已保留做客备份，稍后重新打开游戏可继续恢复'); return; }
  if (source !== S || account.profile?.id !== record.accountId || record.scope !== getSaveScope()) { ui.toast('存档或账号已变化，未应用旧备份', { kind: 'warn' }); return; }
  const before = homeOf(S);
  restoreVisitHome(record);
  if (!persistVisitHome(record)) { Object.assign(S, before); ui.toast('设备存储不可用，恢复未完成，备份仍保留', { kind: 'warn' }); return; }
  try {
    const t = game?.town;
    if (t) { rebuildVisitHome(t, S); t.decors.home.rebuildGrid(); t.decors.house?.rebuildGrid(); }
    bus.emit('visitHomeRestored', S);
    ui.refreshAll?.();
    ui.toast('自己的家园布置已恢复');
  } catch { ui.toast('家园已安全恢复，请重新打开游戏刷新画面', { kind: 'warn' }); }
}
