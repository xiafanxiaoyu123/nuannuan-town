import { apiBase, request } from './account-transport.js';

// 同一服务的所有存档位共用登录会话。退出意图先于网络请求落盘，防止断线后恢复原账号。
const serviceKey = () => 'nikki-town-logout-v1:' + encodeURIComponent(apiBase() || globalThis.location?.origin || '');
let voluntaryExit = null;

export function pendingSignout() {
  if (voluntaryExit) return voluntaryExit;
  try {
    const value = JSON.parse(localStorage.getItem(serviceKey()));
    return value?.owner && typeof value.nonce === 'string' ? value : null;
  } catch { return null; }
}

export function startSignout(owner) {
  const record = { owner, nonce: globalThis.crypto?.randomUUID?.() || String(Date.now()) };
  voluntaryExit = record;
  try {
    const text = JSON.stringify(record);
    localStorage.setItem(serviceKey(), text);
    if (localStorage.getItem(serviceKey()) === text) voluntaryExit = null;
  } catch { /* 未能持久化时，本次启动仍保持退出，并将结果告知玩家。 */ }
  return record;
}

export function clearSignout(record) {
  if (!record) return;
  if (voluntaryExit?.nonce === record.nonce) voluntaryExit = null;
  try {
    if (pendingSignout()?.nonce === record.nonce) localStorage.removeItem(serviceKey());
  } catch { /* 保守保留退出标记，下一次可手动登录。 */ }
}

// 重试先确认会话归属，兼容尚未校验账号头的旧服务。另一个窗口后来登录的账号不能被退出。
export async function sendSignout(record, retry = false) {
  const headers = { 'X-Nikki-Account-Id': record.owner };
  const deferred = { pending: true, persisted: !voluntaryExit };
  if (pendingSignout()?.nonce !== record.nonce) return deferred;
  try {
    if (retry) {
      const who = await request('/api/auth/me', { headers });
      if (who.user?.id !== record.owner || pendingSignout()?.nonce !== record.nonce) return deferred;
    }
    const result = await request('/api/auth/logout', { method: 'POST', headers });
    if (!result?.ok) return deferred;
  } catch (error) {
    if (error.status !== 401) return deferred;
  }
  clearSignout(record);
  return { pending: false };
}

export function watchSignout(onExit, retry) {
  globalThis.addEventListener?.('storage', event => {
    if (event.key !== serviceKey() || !event.newValue) return;
    // 网络很快时，事件出队前标记可能已清除。使用此次事件中的归属，避免漏掉同账号的其他窗口。
    let record;
    try { record = JSON.parse(event.newValue); } catch { return; }
    if (record?.owner && typeof record.nonce === 'string') onExit(record.owner);
  });
  globalThis.addEventListener?.('online', () => {
    if (pendingSignout()) retry();
  });
}
