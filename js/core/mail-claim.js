// 平时只留原单标识和进度指纹。只有玩家确认替换冲突进度时，才为被替换的一端留副本。
const storageKey = scope => scope + ':mail-claim-v1';
const validNumber = value => Number.isSafeInteger(value) && value >= 0;
const failed = () => new Error('领取记录未能写入本机，请检查剩余空间后重试。');

export function parseMailClaim(text) {
  try {
    const entry = JSON.parse(text);
    if (!entry || !/^mail_[A-Za-z0-9_-]{12,100}$/.test(entry.key) || !validNumber(entry.baseRevision)) return null;
    if (typeof entry.messageId !== 'string' || entry.messageId.length > 160) return null;
    return entry;
  } catch { return null; }
}

export function pendingMailClaim(scope) {
  if (!scope) return null;
  try { return parseMailClaim(localStorage.getItem(storageKey(scope))); }
  catch { return null; }
}

export function startMailClaim(scope, messageId, baseRevision, hash) {
  const previous = pendingMailClaim(scope);
  if (previous) throw new Error('还有一笔礼包待核对，请先在邮箱核对上次领取。');
  const entry = { key: 'mail_' + crypto.randomUUID(), messageId, baseRevision, hash };
  try {
    localStorage.setItem(storageKey(scope), JSON.stringify(entry));
    if (pendingMailClaim(scope)?.key !== entry.key) throw failed();
  } catch { throw failed(); }
  return entry;
}

export function finishMailClaim(scope, entry) {
  if (pendingMailClaim(scope)?.key !== entry.key) return;
  try { localStorage.removeItem(storageKey(scope)); }
  catch { throw new Error('本机暂时无法清除这笔记录，请稍后再次核对。'); }
}

// 核对原单仍要用到幂等键。明确选择存档后，不再把同一原单当成新冲突。
export function confirmMailChoice(scope, key) {
  const entry = pendingMailClaim(scope);
  if (!entry || entry.key !== key) return;
  try { localStorage.setItem(storageKey(scope), JSON.stringify({ ...entry, reviewed: true })); }
  catch { /* 保留原单，下一次仍能核对。副本也按原单去重。 */ }
}

// 单封回执包含 claim 对象；旧服务和批量回执使用顶层 revision。
export function mailReceipt(entry, result) {
  const revision = result?.claim?.revision ?? result?.revision;
  const count = entry.messageId ? 1 : result?.count;
  const ids = result?.messageIds;
  const matches = entry.messageId ? !result?.claim || result.claim.messageId === entry.messageId
    : Array.isArray(ids) && ids.length === count && ids.every(id => typeof id === 'string' && id) &&
      new Set(ids).size === count && count <= 100 && typeof result?.hasMore === 'boolean';
  if (!result?.ok || !validNumber(revision) || !validNumber(count) || !matches ||
      (result?.save?.revision != null && result.save.revision !== revision)) {
    throw new Error('收到的领取回执不完整，请核对上次领取。');
  }
  return { revision, count, recorded: true };
}

// 只读核对只返回本人的原单数量与版本，不接受重新发奖或跟随 hasMore。
export function checkedMailReceipt(entry, result) {
  if (result?.ok && result.recorded === false) return { recorded: false, count: 0, revision: entry.baseRevision };
  const { count, revision } = result || {};
  if (result?.ok !== true || result.recorded !== true || !validNumber(revision) || !validNumber(count) ||
      count > 100 || (entry.messageId && count !== 1)) throw new Error('未能核实原领取记录，请稍后重试。');
  return { recorded: true, count, revision };
}
