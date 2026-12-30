import { parseMailClaim, confirmMailChoice } from './mail-claim.js';
import { stageProgressCopy } from './progress-backup.js';
import { SAVE_FILE_FORMAT, SAVE_FILE_VERSION, parseSaveFile } from './save-format.js';

export const REWARD_LABELS = Object.freeze({ mail: '礼包', redeem: '兑换', dish: '食盒', dye: '染坊' });
const claimKey = (scope, kind) => scope + ':' + kind + '-claim-v1';
const copyKey = (scope, kind) => scope + ':' + kind + '-conflict-v1';
const rewardKind = key => key.split('_', 1)[0];

const busyWindow = () => new Error('另一个窗口正在核对这个存档的奖励，请等它处理完再试。');

// 同源窗口共用同一份核对记录。只保护进行中的操作，关闭窗口后仍由持久化的原单负责恢复。
export function withRewardWindow(scope, run) {
  const name = scope + ':reward-window';
  const locks = globalThis.navigator?.locks;
  if (!locks?.request) return withWindowLease(name, run);
  return locks.request(name, { ifAvailable: true }, lock => {
    if (!lock) throw busyWindow();
    return run();
  });
}

// 部分旧 WebView 与非 HTTPS 局域网没有 Web Locks。短租约避免闪退后永久占用。
async function withWindowLease(name, run) {
  const id = crypto.randomUUID();
  const current = () => {
    try { return localStorage.getItem(name); }
    catch { throw new Error('无法核对另一个窗口的状态。请允许本机存储后重试，本次操作尚未提交。'); }
  };
  const write = () => {
    try { localStorage.setItem(name, id + '/' + (Date.now() + 60000)); }
    catch { throw new Error('窗口状态未能写入本机。请检查剩余空间后重试，本次操作尚未提交。'); }
  };
  const held = current();
  const remaining = Number(held?.split('/')[1]) - Date.now();
  if (remaining > 0 && remaining <= 60000) throw busyWindow();
  let timer;
  const renew = () => {
    try {
      if (!current()?.startsWith(id + '/')) return;
      write();
      timer = setTimeout(renew, 20000);
    } catch { /* 持久原单和云存档版本仍保护正在提交的请求。 */ }
  };
  try {
    write();
    if (!current()?.startsWith(id + '/')) throw busyWindow();
    timer = setTimeout(renew, 20000);
    return await run();
  } finally {
    clearTimeout(timer);
    try { if (current()?.startsWith(id + '/')) localStorage.removeItem(name); }
    catch { /* 让租约自然到期，不能把已提交误报成失败。 */ }
  }
}

// 只记本机核对编号和提交前的版本。兑换码、好友及比赛内容不落入核对记录。
function pendingReward(scope, kind) {
  if (!scope) return null;
  let text;
  try { text = localStorage.getItem(claimKey(scope, kind)); }
  catch { throw new Error('无法读取' + REWARD_LABELS[kind] + '核对记录。请检查本机存储后重试。'); }
  if (text == null) return null;
  // 已存在却无法辨认的记录仍有到账可能，不可把它当成从未提交。
  const damaged = { key: kind + '_damaged', damaged: true, baseRevision: 0 };
  if (kind === 'mail') return parseMailClaim(text) || damaged;
  try {
    const e = JSON.parse(text);
    if (!/^(redeem|dye|dish)_[A-Za-z0-9_-]{12,110}$/.test(e?.key) || rewardKind(e.key) !== kind) return damaged;
    if (!Number.isSafeInteger(e.baseRevision) || e.baseRevision < 0) return damaged;
    return { key: e.key, baseRevision: e.baseRevision };
  } catch { return damaged; }
}

function storeReview(scope, kind, key, baseRevision) {
  try {
    localStorage.setItem(claimKey(scope, kind), JSON.stringify({ key, baseRevision }));
    if (pendingReward(scope, kind)?.key !== key) throw new Error();
  } catch {
    const action = kind === 'redeem' ? '兑换码尚未提交' : REWARD_LABELS[kind] + '操作尚未提交';
    throw new Error('本机无法保存' + REWARD_LABELS[kind] + '核对记录，请检查空间后再试。' + action + '。');
  }
}

function clearReview(scope, key) {
  const kind = rewardKind(key);
  try {
    const current = pendingReward(scope, kind);
    if (current?.key !== key) return;
    if (kind === 'mail' && !current.damaged) return confirmMailChoice(scope, key);
    localStorage.removeItem(claimKey(scope, kind));
  }
  catch { /* 原单已确认。本机记录删不掉时，下次再核对，不重发。 */ }
}

// 相同或更旧的进度要沿用原核对记录。发往服务端的幂等键仍由每笔业务单独生成。
export function trackReward(scope, kind, baseRevision, requestId) {
  const previous = pendingReward(scope, kind);
  if (previous?.damaged) throw new Error(REWARD_LABELS[kind] + '核对记录损坏，请先在账号页核对云存档。');
  const reuse = previous && previous.baseRevision >= baseRevision;
  const key = reuse ? previous.key : requestId || kind + '_' + crypto.randomUUID();
  if (!reuse) storeReview(scope, kind, key, baseRevision);
  return {
    complete() { clearReview(scope, key); },
    completeEntitlement() {
      // 纯权益码不更新存档，不能证明另一笔物品码已安全回读。
      if (key === requestId) clearReview(scope, key);
    },
    reject(error) {
      if (![400, 401, 402, 403, 404, 409, 410, 422].includes(error.status)) return false;
      if (!reuse) clearReview(scope, key);
      return true;
    },
  };
}

export function rewardReview(scope, cloud) {
  const ids = [], review = {};
  for (const kind of Object.keys(REWARD_LABELS)) {
    const entry = pendingReward(scope, kind);
    const changed = !!(entry && !entry.reviewed && cloud?.data && cloud.revision > entry.baseRevision);
    review[kind] = changed;
    if (changed) ids.push(entry.key + '/' + cloud.revision);
  }
  const label = Object.keys(REWARD_LABELS).filter(kind => review[kind]).map(kind => REWARD_LABELS[kind]).join('、');
  return { ...review, token: ids.join('|'), label };
}

function receiptKeys(token) {
  return token ? token.split('|').map(part => part.split('/')[0]) : [];
}

export function finishRewardReview(scope, token) {
  for (const key of receiptKeys(token)) clearReview(scope, key);
}

// 每类原单各留最近一份。旧版礼包副本没有 receipt 字段，仍可预览。
export function rewardCopy(scope, kind) {
  try {
    const text = scope && localStorage.getItem(copyKey(scope, kind));
    if (!text) return null;
    const { source, receipt } = JSON.parse(text);
    if (source !== 'cloud' && source !== 'local') return null;
    return { source, receipt, text };
  } catch { return null; }
}

export function preserveRewardProgress(scope, token, source, data) {
  const undo = [];
  const rollback = () => { for (const restore of undo.reverse()) restore(); };
  try {
    for (const part of token.split('|')) {
      const key = part.split('/')[0], kind = rewardKind(key);
      const receipt = key.endsWith('_damaged') ? part : key;
      // 同一笔上传若只丢了回包，后续对比不能覆盖唯一含奖励的副本。
      if (rewardCopy(scope, kind)?.receipt === receipt) continue;
      const text = JSON.stringify({ format: SAVE_FILE_FORMAT, formatVersion: SAVE_FILE_VERSION,
        source, receipt, exportedAt: new Date().toISOString(), data });
      parseSaveFile(text);
      undo.push(stageProgressCopy(copyKey(scope, kind), text));
    }
    return rollback;
  } catch {
    rollback();
    throw new Error('无法保存冲突副本，两份进度均未替换。请检查本机空间。');
  }
}
