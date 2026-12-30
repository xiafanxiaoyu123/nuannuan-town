// 账号、会话与云存档同步。游戏仍然可以匿名离线运行；登录后才启用云端。
import { S, flushSave, getCloudSaveBase, setCloudSaveBase, normalizeSaveData, replaceSaveData, serializeState, visitLocked, setVisitLock, checkAch, checkQuest } from './state.js';
import { LOCAL_PLAY } from './local-play-mode.js';
import { createFeedbackClient } from './feedback.js';
import { stageProgressCopy } from './progress-backup.js';
import { apiBase, request, serviceMissing } from './account-transport.js';
import { pendingSignout, startSignout, clearSignout, sendSignout, watchSignout } from './account-signout.js';
import {
  pendingMailClaim, startMailClaim, finishMailClaim, mailReceipt, checkedMailReceipt,
} from './mail-claim.js';
import {
  withRewardWindow, trackReward, finishRewardReview,
  rewardCopy, rewardReview, preserveRewardProgress,
} from './reward-progress.js';
import { withDishTransfer, prepareDishTransfer, verifyDishResponse, dishTicket, dishKeysToCheck } from './friend-dishes.js';
import { archiveNewerItemsForLegacyServer } from '../shared/save-compat.js';

const PROFILE_KEY = 'nikki-town-account-v1' + (LOCAL_PLAY ? ':local-free-play-v1' : '');
const FREE_ENTITLEMENTS = Object.freeze({
  plan: 'free', features: [], entitlements: [], expiresAt: null, checkedAt: 0,
  cloudSync: false, autoUpdate: false, freeEntitlements: false,
});
let profile = null;
let entitlementState = { ...FREE_ENTITLEMENTS };
let entitlementUserId = '';
let revision = 0;
let syncReady = false;
let pending = null;
let lastPayload = '';
let authStatus = 'unknown';
let authError = null;
let epoch = 0;
let restoreTask = null;
let authTask = null;
let operationTail = Promise.resolve();
let syncTask = null;
let claimAllTask = null;
let claimAllContext = null;
// 兑换码幂等键：网络失败时保留，重试安全去重；成功或账号切换后作废。
let redeemKey = null;
let redeemCodeIdentity = '';

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]));
  return value;
}
function comparablePayload(value) {
  if (!value) return '';
  const data = normalizeSaveData(typeof value === 'string' ? JSON.parse(value) : value);
  // 设备偏好与自动计时不是游戏进度；日常任务、日期、奖励必须参与比较。
  delete data.clock; delete data.savedAt; delete data.settings;
  return JSON.stringify(canonical(data));
}
function samePayload(left, right) { return comparablePayload(left) === comparablePayload(right); }
function context() { return { epoch, id: profile?.id }; }
function current(ctx) { return ctx.epoch === epoch && ctx.id === profile?.id; }
function assertCurrent(ctx) {
  if (!current(ctx)) { const error = new Error('账号已切换，本次操作已停止'); error.code = 'SESSION_CHANGED'; throw error; }
}
function enqueue(run) {
  const task = operationTail.then(run);
  operationTail = task.catch(() => {});
  return task;
}
function queueSave(run, { skipVisit = false } = {}) {
  const ctx = context();
  return enqueue(() => {
    if (!current(ctx)) return { kind: 'cancelled', ok: false, skipped: true };
    if (skipVisit && visitLocked()) return { kind: 'skipped', ok: false, skipped: true, reason: 'visit' };
    assertSettled();
    return run(ctx);
  });
}
function queueReward(run) {
  return queueSave(ctx => withRewardWindow(baselineKey(ctx), () => {
    assertCurrent(ctx); assertSettled();
    return run(ctx);
  }));
}
function resetSync() { revision = 0; syncReady = false; pending = null; lastPayload = ''; }
function baselineKey(ctx) {
  const slot = new URLSearchParams(globalThis.location?.search || '').get('slot') || '';
  return PROFILE_KEY + ':sync-v1:' + [apiBase() || globalThis.location?.origin || '', ctx.id, slot].map(encodeURIComponent).join(':');
}
async function fingerprint(text) {
  if (!globalThis.crypto?.subtle) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
function differentSaveOwner(ctx) {
  const prior = getCloudSaveBase();
  return prior?.schema === 1 && typeof prior.scope === 'string' && prior.scope !== baselineKey(ctx);
}

function readBaseline(ctx) {
  try {
    const b = getCloudSaveBase();
    return b?.scope === baselineKey(ctx) && b?.schema === 1 && /^[a-f0-9]{64}$/.test(b.hash) && Number.isInteger(b.revision) ? b : null;
  } catch { return null; }
}
async function acknowledge(ctx, data, rev, knownHash) {
  const text = comparablePayload(data), hash = knownHash || await fingerprint(text);
  assertCurrent(ctx);
  revision = rev; lastPayload = text; syncReady = true; pending = null;
  try {
    // 即使宿主不能生成指纹也要保留归属，缺指纹时不推断哪一端较新。
    setCloudSaveBase({ schema: 1, scope: baselineKey(ctx), revision: rev, hash });
  } catch { /* 无法保存基线时，下次启动保守要求选择；不猜测覆盖。 */ }
}
function conflict(cloud, notify = true) {
  pending = { local: S.started ? serializeState() : null, cloud };
  syncReady = false;
  if (notify) emit('sync', { state: 'conflict', conflict: cloud, local: pending.local });
  return { kind: 'conflict', ...pending };
}
function assertSettled() {
  if (visitLocked()) throw Object.assign(new Error('请先结束做客，再同步存档或领取奖励'), { code: 'VISIT_IN_PROGRESS' });
  if (globalThis.__nuannuanDecorTransaction) throw new Error('请先完成装修结算，再同步存档或领取礼包');
}
async function sessionRequest(ctx, path, options) {
  assertCurrent(ctx);
  const headers = new Headers(options?.headers || {});
  if (ctx.id) headers.set('X-Nikki-Account-Id', ctx.id);
  try { const result = await request(path, { ...options, headers }); assertCurrent(ctx); return result; }
  catch (error) {
    assertCurrent(ctx);
    if (error.body?.code === 'SAVE_CORRUPTED') {
      syncReady = false;
      pending = null;
      emit('sync', { state: 'error', error });
    }
    if (error.body?.code === 'ACCOUNT_CHANGED') {
      epoch++; authStatus = 'unknown'; authError = error; resetSync(); entitlementUserId = '';
      remember(null); setEntitlements(FREE_ENTITLEMENTS); redeemKey = null;
    }
    if (error.status === 401) {
      epoch++; authStatus = 'signed-out'; resetSync(); entitlementUserId = '';
      remember(null); setEntitlements(FREE_ENTITLEMENTS); redeemKey = null;
    }
    throw error;
  }
}
async function fetchCloud(ctx) {
  try {
    const cloud = await sessionRequest(ctx, '/api/save');
    return { ...cloud, data: normalizeSaveData(cloud.data) };
  } catch (error) { if (error.code === 'SAVE_NOT_FOUND') return null; throw error; }
}
async function refreshEntitlements(ctx) {
  if (!profile) return setEntitlements(FREE_ENTITLEMENTS);
  const result = await sessionRequest(ctx, '/api/account/entitlements');
  entitlementUserId = ctx.id;
  return setEntitlements(result);
}
async function upload(ctx, data, baseRevision) {
  assertSettled();
  try {
    let uploaded = data, result;
    try {
      result = await sessionRequest(ctx, '/api/save', { method: 'PUT', body: JSON.stringify({ baseRevision, data, clientUpdatedAt: data.savedAt || Date.now() }) });
    } catch (error) {
      if (error?.status === 400 && /未知家具|不认识的家具|未知物品|不认识的物品|craftMats|craftEggs|craftPity/.test(String(error.message || ''))) {
        const legacyData = archiveNewerItemsForLegacyServer(data);
        if (legacyData !== data) {
          uploaded = legacyData;
          result = await sessionRequest(ctx, '/api/save', { method: 'PUT', body: JSON.stringify({ baseRevision, data: legacyData, clientUpdatedAt: data.savedAt || Date.now() }) });
        } else throw error;
      } else throw error;
    }
    const cloudBaseHash = uploaded !== data ? await fingerprint(comparablePayload(uploaded)) : null;
    await acknowledge(ctx, data, result.revision, cloudBaseHash);
    emit('sync', { state: 'saved', revision });
    return { kind: 'local', ok: true, revision };
  } catch (error) {
    if (current(ctx) && error.status === 409 && error.body?.code !== 'SAVE_CORRUPTED') {
      return { ...conflict(error.body?.conflict), ok: false, error };
    }
    throw error;
  }
}
function applyCloudCopy(ctx, cloud, latest, hash, review) {
  const source = S;
  const base = { schema: 1, scope: baselineKey(ctx), revision: cloud.revision, hash };
  const restore = source.started && stageProgressCopy('nikki-town-before-account-sync', JSON.stringify(latest));
  let undoReward;
  try {
    if (review && !differentSaveOwner(ctx)) undoReward = preserveRewardProgress(base.scope, review, 'local', latest);
    replaceSaveData(cloud.data, base);
  } catch (error) {
    if (source === S) {
      undoReward?.();
      if (restore) restore();
    }
    throw error;
  }
}

async function adoptCloud(ctx, cloud, localSource, review = '') {
  assertCurrent(ctx); assertSettled();
  const origin = S, beforeText = comparablePayload(serializeState());
  const hash = await fingerprint(comparablePayload(cloud.data));
  assertCurrent(ctx); assertSettled();
  const latest = serializeState();
  if (origin !== S || comparablePayload(latest) !== beforeText) return conflict(cloud);
  const next = { ...cloud.data, settings: latest.settings };
  // 实时钟不参与同步指纹。原地交接礼盒时不能退回到上次上传的钟点。
  if (localSource === S && latest.gday === next.gday) next.clock = latest.clock;
  if (review && review !== account.rewardRisk(cloud)) return conflict(cloud);
  applyCloudCopy(ctx, { data: next, revision: cloud.revision }, latest, hash, review);
  // stateReplaced 监听器可能初始化新一天的任务；基线仍是服务器确认的原数据。
  await acknowledge(ctx, next, cloud.revision, hash);
  if (review) finishRewardReview(baselineKey(ctx), review);
  emit('sync', { state: 'ready', revision });
  return { kind: 'cloud', revision };
}
async function prepare(ctx) {
  if (!profile) throw new Error('请先登录');
  assertSettled(); flushSave();
  await refreshEntitlements(ctx);
  if (!account.has('cloud_sync')) {
    resetSync(); emit('sync', { state: 'local-only', entitlements: entitlementState });
    return { kind: 'premium-required', entitlements: entitlementState };
  }
  const cloud = await fetchCloud(ctx);
  assertSettled();
  // GET 期间仍可以游玩，必须使用请求返回后的本机进度。
  const local = S.started ? serializeState() : null;
  if (!cloud && !local) { resetSync(); syncReady = true; return { kind: 'empty' }; }
  if (!cloud && differentSaveOwner(ctx)) return conflict(null, false);
  if (!cloud) { const r = await upload(ctx, local, 0); return r.ok ? { ...r, kind: 'uploaded-local' } : r; }
  if (!local) { const r = await adoptCloud(ctx, cloud); return r.kind === 'cloud' ? { ...r, kind: 'downloaded-cloud' } : r; }
  const baseline = readBaseline(ctx);
  const cloudText = comparablePayload(cloud.data), cloudHash = await fingerprint(cloudText);
  assertCurrent(ctx);
  const latest = serializeState(), localText = comparablePayload(latest);
  assertSettled();
  const review = account.rewardRisk(cloud);
  if (localText === cloudText) {
    await acknowledge(ctx, cloud.data, cloud.revision);
    if (review) finishRewardReview(baselineKey(ctx), review);
    emit('sync', { state: 'ready', revision });
    return { kind: 'same', revision };
  }
  // 原单未核对时不可把新云档当成可安全覆盖的同步基线。
  if (review) return conflict(cloud, false);
  if (baseline && baseline.hash === cloudHash) {
    const r = await upload(ctx, latest, cloud.revision);
    return r.ok ? { ...r, kind: 'uploaded-local' } : r;
  }
  const localHash = await fingerprint(localText);
  assertCurrent(ctx);
  // 哈希等待期间又有操作时，不采用旧快照覆盖。
  if (baseline && localHash === baseline.hash && comparablePayload(serializeState()) === localText) {
    const r = await adoptCloud(ctx, cloud); return r.kind === 'cloud' ? { ...r, kind: 'downloaded-cloud' } : r;
  }
  return conflict(cloud, false);
}
async function sync(ctx) {
  if (!profile || !syncReady || globalThis.__nuannuanDecorTransaction || visitLocked()) return { ok: false, skipped: true };
  if (!account.has('cloud_sync')) return { ok: false, skipped: true, reason: 'premium-required', entitlements: entitlementState };
  try {
    flushSave(); const data = serializeState();
    if (revision > 0 && comparablePayload(data) === lastPayload) return { ok: true, unchanged: true };
    return await upload(ctx, data, revision);
  } catch (error) {
    if (current(ctx)) {
      if (error.status === 402) { setEntitlements(error.body?.entitlements || FREE_ENTITLEMENTS); syncReady = false; }
      emit('sync', { state: 'error', error });
    }
    return { ok: false, error };
  }
}
function authenticate(action, username, password) {
  const previous = pendingSignout();
  const ticket = ++epoch; resetSync(); authStatus = 'restoring'; authError = null;
  const task = enqueue(async () => {
    if (ticket !== epoch) return { kind: 'cancelled' };
    try {
      const r = await request('/api/auth/' + action, { method: 'POST', body: JSON.stringify({ username, password }) });
      if (ticket !== epoch) return { kind: 'cancelled' };
      clearSignout(previous);
      redeemKey = null; redeemCodeIdentity = '';
      setEntitlements(FREE_ENTITLEMENTS, false); entitlementUserId = ''; authStatus = 'signed-in'; remember(r.user);
      try { return { ...await prepare(context()), interactive: true }; }
      catch (error) { return { kind: 'sync-error', error, interactive: true }; }
    } catch (error) { if (ticket === epoch) { authStatus = 'unknown'; authError = error; } throw error; }
  });
  authTask = task;
  task.finally(() => { if (authTask === task) authTask = null; }).catch(() => {});
  return task;
}

function emit(type, detail = {}) {
  globalThis.dispatchEvent?.(new CustomEvent(`nuannuan:${type}`, { detail }));
}

function exposeEntitlements() {
  // 桌面壳和其他宿主只读取这个快照来决定是否显示自动更新入口；它不是授权凭证。
  globalThis.__NIKKI_ACCOUNT_ENTITLEMENTS__ = {
    ...entitlementState,
    features: [...entitlementState.features],
    entitlements: entitlementState.entitlements.map((item) => ({ ...item })),
  };
}

function setEntitlements(value, notify = true) {
  const raw = value && typeof value === 'object' ? value : {};
  const features = [...new Set((Array.isArray(raw.features) ? raw.features : []).map((feature) => String(feature)).filter(Boolean))];
  const entries = Array.isArray(raw.entitlements) ? raw.entitlements.map((entry) => ({
    feature: String(entry?.feature || ''),
    validFrom: Number(entry?.validFrom) || 0,
    validUntil: Number.isFinite(entry?.validUntil) ? Number(entry.validUntil) : null,
    source: String(entry?.source || 'unknown'),
  })).filter((entry) => entry.feature) : [];
  entitlementState = {
    plan: String(raw.plan || (features.length ? 'test-premium' : 'free')),
    features,
    entitlements: entries,
    expiresAt: Number.isFinite(raw.expiresAt) ? Number(raw.expiresAt) : null,
    checkedAt: Number(raw.checkedAt) || Date.now(),
    cloudSync: features.includes('cloud_sync'),
    autoUpdate: features.includes('auto_update'),
    freeEntitlements: raw.freeEntitlements === true || raw.plan === 'free-public'
      || entries.some((entry) => entry.source === 'free_public'),
  };
  exposeEntitlements();
  if (notify) {
    emit('entitlements', { entitlements: entitlementState });
    emit('account', { profile, entitlements: entitlementState });
  }
  return entitlementState;
}

setEntitlements(FREE_ENTITLEMENTS, false);
function readProfile() {
  if (LOCAL_PLAY || pendingSignout()) return null;
  try { profile = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch { profile = null; }
  return profile;
}
readProfile();
if (!LOCAL_PLAY) watchSignout(owner => {
  if (owner === profile?.id || (!profile && authStatus === 'restoring' && !authTask)) leaveSession(false);
}, () => { if (!profile) account.restore(); });

function leaveSession(clearCache = true) {
  ++epoch;
  resetSync(); authStatus = 'signed-out'; authError = null;
  redeemKey = null; redeemCodeIdentity = ''; entitlementUserId = '';
  if (clearCache) remember(null);
  else { profile = null; emit('account', { profile: null }); }
  setEntitlements(FREE_ENTITLEMENTS);
  emit('sync', { state: 'logged-out' });
}

function remember(user) {
  profile = user || null;
  try {
    if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    else localStorage.removeItem(PROFILE_KEY);
  } catch { /* Cookie 会话仍可用；缓存写入失败不等于退出。 */ }
  emit('account', { profile, entitlements: entitlementState });
}

// 只有当前进度与发起时一致，才允许用这笔领取的确切版本替换它。
async function settleMailReceipt(ctx, entry, receipt, source) {
  const scope = baselineKey(ctx);
  const cloud = await fetchCloud(ctx);
  assertCurrent(ctx); assertSettled();
  if (!cloud || !Number.isSafeInteger(cloud.revision) || cloud.revision < Math.max(entry.baseRevision, receipt.revision)) {
    throw new Error('暂未读到最新云存档，请稍后核对上次领取。');
  }
  const local = comparablePayload(serializeState());
  const remote = comparablePayload(cloud.data);
  const hash = await fingerprint(local);
  assertCurrent(ctx); assertSettled();
  if (pendingMailClaim(scope)?.key !== entry.key) throw new Error('领取记录已更新，请刷新邮件。');
  const stable = source === S && local === comparablePayload(serializeState());
  const unchanged = entry.hash ? hash === entry.hash : local === lastPayload && revision === entry.baseRevision;
  const same = local === remote;
  const base = readBaseline(ctx);
  const lossy = base?.revision === entry.baseRevision && entry.hash && base.hash !== entry.hash;
  const exact = !lossy && receipt.recorded && receipt.revision === cloud.revision && receipt.revision === entry.baseRevision + 1;
  if (!stable || (!same && (!unchanged || !exact))) {
    conflict(cloud);
    throw new Error('本机或云端还有其他进度，请先核对存档再回来确认礼包。');
  }
  if (same) {
    await acknowledge(ctx, cloud.data, cloud.revision, hash);
  } else {
    const saved = await adoptCloud(ctx, cloud, source);
    if (saved.kind === 'conflict') throw new Error('本机进度已变化，请先处理存档选择。');
  }
  assertCurrent(ctx);
  finishMailClaim(scope, entry);
  emit('mail', { changed: true });
  return receipt.recorded && cloud.revision > receipt.revision ? { ...receipt, superseded: true } : receipt;
}

// 单封和批量共用保存队列。核对只查原单，不重发领取请求，也不追下一批。
async function checkMailClaim(ctx, entry) {
  assertCurrent(ctx); assertSettled();
  if (!entry || pendingMailClaim(baselineKey(ctx))?.key !== entry.key) throw new Error('领取记录已更新，请刷新邮件。');
  const source = S;
  let receipt;
  try {
    const result = await sessionRequest(ctx, '/api/mail/claim-status', {
      method: 'POST', body: JSON.stringify({ idempotencyKey: entry.key, messageId: entry.messageId }),
    });
    receipt = checkedMailReceipt(entry, result);
  } catch (error) {
    if (error.status !== 404 && error.status !== 405) throw error;
    // 旧服务只能核对两份进度；有差异时保留冲突选择，不猜测先前的发奖结果。
    receipt = { legacy: true, recorded: false, revision: entry.baseRevision, count: 0 };
  }
  return settleMailReceipt(ctx, entry, receipt, source);
}

// 有些旧服务只能收进仓库数量，回读后不再有位置。跨业务写入前要确认云端仍保留完整布置。
async function inspectRewardBase(ctx, message) {
  const source = S;
  const hash = await fingerprint(lastPayload);
  assertCurrent(ctx); assertSettled();
  const base = readBaseline(ctx);
  let full = !!hash && base?.revision === revision && base.hash === hash;
  if (!full) {
    const cloud = await fetchCloud(ctx);
    assertCurrent(ctx); assertSettled();
    if (!cloud || cloud.revision !== revision) {
      if (cloud) conflict(cloud);
      throw new Error('云端版本已变化，请先同步进度。');
    }
    full = comparablePayload(cloud.data) === lastPayload;
  }
  if (source !== S || comparablePayload(serializeState()) !== lastPayload) throw new Error('进度刚发生变化，请重新核对后再试。');
  if (!full && message) throw new Error('云端暂时无法完整保留本机布置。' + message + '，请在服务器更新后再试。');
  return { hash, full };
}

async function prepareMailClaim(ctx, messageId) {
  assertCurrent(ctx); assertSettled();
  await refreshEntitlements(ctx);
  if (!account.has('cloud_sync')) throw new Error('云同步当前未开放，请保留邮件稍后核对。');
  const scope = baselineKey(ctx);
  const previous = pendingMailClaim(scope);
  if (previous) {
    const same = previous.messageId === messageId && previous.hash && previous.hash === await fingerprint(comparablePayload(serializeState()));
    assertCurrent(ctx); assertSettled();
    if (!same || pendingMailClaim(scope)?.key !== previous.key) throw new Error('请先到邮箱核对上次领取。');
    return previous;
  }
  if (!syncReady) {
    const r = await prepare(ctx);
    if (r.kind === 'conflict') { conflict(r.cloud); throw new Error('请先处理云存档冲突，再领取邮件礼包'); }
  }
  const synced = await sync(ctx);
  if (!synced.ok) throw synced.error || new Error('领取前同步失败，请稍后重试');
  const { hash } = await inspectRewardBase(ctx, '礼包未领取');
  return startMailClaim(scope, messageId, revision, hash);
}

async function claimMail(ctx, messageId = '') {
  const entry = await prepareMailClaim(ctx, messageId);
  assertCurrent(ctx); assertSettled();
  const source = S;
  const path = messageId ? '/api/mail/' + encodeURIComponent(messageId) + '/claim' : '/api/mail/claim-all';
  syncReady = false;
  let result;
  try {
    const body = JSON.stringify({ idempotencyKey: entry.key, baseRevision: entry.baseRevision });
    result = await sessionRequest(ctx, path, { method: 'POST', body });
  } catch (error) {
    if (!current(ctx)) throw error;
    if ([400, 403, 404, 409, 410, 422].includes(error.status)) finishMailClaim(baselineKey(ctx), entry);
    if (error.status === 409 && error.body?.code !== 'SAVE_CORRUPTED') conflict(error.body?.conflict || await fetchCloud(ctx));
    emit('mail', { changed: true });
    throw error;
  }
  emit('mail', { changed: true });
  const settled = await settleMailReceipt(ctx, entry, mailReceipt(entry, result), source);
  if (settled.superseded) throw new Error('这笔领取已有记录，之后进度又有变化，请以当前存档为准。');
  emit('mail', { claimed: result });
  return result;
}

async function friendDishOrder(fields, expected) {
  if (LOCAL_PLAY || !profile || !S.started) throw new Error('进入已登录的小镇后才能互送料理');
  const owner=context(), source=S;
  assertSettled();
  return withDishTransfer(baselineKey(owner),fields,async order=>{
    assertCurrent(owner);
    const result=await queueReward(ctx=>transferDish(ctx,source,order));
    if (!result?.ok) throw new Error('账号已经变化，礼盒操作已停止');
    return result;
  }, expected);
}

async function transferDish(ctx,source,order) {
  assertCurrent(ctx); assertSettled();
  if (pending) throw new Error('请先处理云存档冲突，再操作礼盒');
  if (source!==S) throw new Error('存档已切换，请重新确认礼盒');
  if (!syncReady) {
    const prepared=await prepare(ctx);
    if (prepared.kind==='conflict') { conflict(prepared.cloud); throw new Error('请先处理云存档冲突'); }
  } else await refreshEntitlements(ctx);
  if (!account.has('cloud_sync')) throw new Error('料理礼盒需要云同步核对库存');
  if (S!==source) throw new Error('已载入新存档，请核对私聊和库存后再操作');
  const synced=await sync(ctx);
  if (!synced.ok) throw synced.error || new Error('库存同步失败，请稍后重试');
  assertCurrent(ctx); assertSettled();
  const before=comparablePayload(serializeState());
  if (source!==S || before!==lastPayload) throw new Error('库存刚发生变化，请重新核对礼盒');
  await inspectRewardBase(ctx, '料理礼盒尚未提交');
  const ticket = prepareDishTransfer(order, revision);
  const review = trackReward(baselineKey(ctx), 'dish', revision);
  let result;
  try {
    result=await sessionRequest(ctx,'/api/friends/dishes/'+order.kind,{ method:'POST',body:JSON.stringify(ticket.body) });
    verifyDishResponse(order.kind,order.fields,result,ctx.id);
  } catch (error) {
    review.reject(error);
    if (current(ctx) && [400,404,409].includes(error.status)) ticket.clear();
    if (current(ctx) && error.status === 409 && error.body?.code !== 'SAVE_CORRUPTED') {
      syncReady=false;
      const cloud=await fetchCloud(ctx);
      if (cloud) conflict(cloud);
    }
    if (error.status===404 && !error.body?.code) throw new Error('当前服务器尚未开放料理礼盒，未扣除库存');
    throw error;
  }
  // 网络回包和本机写盘都可能失败。服务端完成扣菜后，保留重试键直到本机确认同一版本。
  syncReady=false;
  const cloud=await fetchCloud(ctx);
  if (!cloud || cloud.revision<result.revision) throw new Error('礼盒已登记，请稍后重试同步');
  const latest=comparablePayload(serializeState());
  if (S!==source || latest!==before || (cloud.revision!==result.revision && latest!==comparablePayload(cloud.data))) {
    conflict(cloud);
    throw new Error('礼盒已登记，期间存档发生变化，请核对云存档');
  }
  const adopted=await adoptCloud(ctx,cloud,source);
  if (adopted.kind==='conflict') throw new Error('请先处理存档选择，礼盒仍有记录');
  review.complete();
  ticket.clear();
  emit('friends',result.message ? {sent:result.message} : {changed:true,claimed:result.messageId});
  return result;
}

async function claimDye(ctx, round) {
  assertCurrent(ctx); assertSettled();
  await refreshEntitlements(ctx);
  if (!account.has('cloud_sync')) throw new Error('请先启用云同步，比赛记录仍会保留');
  if (!syncReady) {
    const prepared = await prepare(ctx);
    if (prepared.kind === 'conflict') throw new Error('请先选择要保留的存档，再领取染坊作品');
  }
  const synced = await sync(ctx);
  if (!synced.ok) throw synced.error || new Error('领取前同步失败，比赛记录仍会保留');
  const before = comparablePayload(serializeState());
  if (before !== lastPayload) throw new Error('进度刚发生变化，请稍后再领取');
  await inspectRewardBase(ctx, '染坊作品仍可领取');
  const review = trackReward(baselineKey(ctx), 'dye', revision);
  let result;
  try {
    result = await sessionRequest(ctx, '/api/dye/results/claim', { method: 'POST', body: JSON.stringify({ round, baseRevision: revision }) });
    if ((result?.claimed !== true && result?.ok !== true) || result.ok === false || result.claimed === false ||
        !Number.isSafeInteger(result.revision) || result.revision < 1 || (result.round != null && result.round !== round)) {
      throw new Error('染坊回执不完整，请核对这场比赛和云存档。');
    }
  } catch (error) {
    review.reject(error);
    if (current(ctx) && error.body?.code === 'SAVE_REVISION_CONFLICT') {
      syncReady = false; conflict(await fetchCloud(ctx));
    }
    throw error;
  }
  const cloud = await fetchCloud(ctx);
  if (!cloud || cloud.revision < result.revision) throw new Error('作品已记入云端，暂时无法读取，请稍后同步');
  const latest = comparablePayload(serializeState());
  if (latest !== before || (cloud.revision !== result.revision && latest !== comparablePayload(cloud.data))) {
    conflict(cloud); throw new Error('作品已记入云端；本机进度发生变化，请先处理存档选择');
  }
  const adopted = await adoptCloud(ctx, cloud);
  if (adopted.kind === 'conflict') throw new Error('作品已记入云端，请先处理存档选择');
  review.complete();
  checkAch(); checkQuest(); flushSave();
  // 新服务使用 claimed，旧客户端只看 ok。先校验原局及版本，再统一返回。
  return { ...result, ok: true };
}

// 兑换码核销沿用 claimMail 的安全顺序：同步存档 → 幂等键 → baseRevision → POST；
// 失败不清本机进度，成功后刷新权益快照，礼包物品码再采纳云端新档。
async function redeem(ctx, rawCode) {
  assertCurrent(ctx); assertSettled();
  await refreshEntitlements(ctx);
  if (account.has('cloud_sync')) {
    if (!syncReady) {
      const r = await prepare(ctx);
      if (r.kind === 'conflict') { conflict(r.cloud); throw new Error('请先处理云存档冲突，再使用兑换码'); }
    }
    const synced = await sync(ctx);
    if (!synced.ok) throw synced.error || new Error('兑换前同步失败，请稍后重试');
  }
  const source = S, before = comparablePayload(serializeState());
  if (account.has('cloud_sync') && before !== lastPayload) throw new Error('进度刚发生变化，请稍后再试，兑换码尚未消耗');
  // 只有回执能区分物品码和纯权益码。旧服可正常开通权益，物品回读必须先比较两份进度。
  const full = account.has('cloud_sync') && (await inspectRewardBase(ctx)).full;
  const codeIdentity = String(rawCode ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (codeIdentity !== redeemCodeIdentity) { redeemKey = null; redeemCodeIdentity = codeIdentity; }
  if (!redeemKey) redeemKey = `redeem_${crypto.randomUUID()}`;
  const review = trackReward(baselineKey(ctx), 'redeem', revision, redeemKey);
  let result;
  try {
    result = await sessionRequest(ctx, '/api/redeem', { method: 'POST', body: JSON.stringify({ code: String(rawCode ?? ''), idempotencyKey: redeemKey, baseRevision: revision }) });
  } catch (error) {
    if (!review.reject(error) && current(ctx)) syncReady = false;
    // 只有存档版本冲突才进入冲突流程；REDEEM_ALREADY_USED / REDEEM_IDEMPOTENCY_CONFLICT
    // 同样是 409，但与存档无关，不能把玩家带进「发现两份进度」。
    if (current(ctx) && error.status === 409 && (error.body?.code === 'SAVE_REVISION_CONFLICT' || !!error.body?.conflict)) {
      syncReady = false;
      const cloud = error.body?.conflict || await fetchCloud(ctx);
      conflict(cloud);
    }
    // 同键已被其他账号占用时换新键，本账号重试才不会一直撞车。
    if (error.body?.code === 'REDEEM_IDEMPOTENCY_CONFLICT') redeemKey = null;
    throw error;
  }
  redeemKey = null;
  if (result.revision == null) review.completeEntitlement();
  else syncReady = false;
  try { await refreshEntitlements(ctx); } catch { /* 兑换已成功；权益快照稍后自动恢复，不把成功说成失败 */ }
  assertCurrent(ctx);
  emit('redeem', { claimed: result });
  if (result.revision == null) return result;
  try {
    await applyRedemption(ctx, result, source, before, full);
  } catch (error) {
    assertCurrent(ctx);
    // 明确核销成功后即使同步中断，也要关闭重提入口并显示原回执。
    throw Object.assign(new Error(error.message, { cause: error }), { claimed: result });
  }
  review.complete();
  return result;
}

async function applyRedemption(ctx, result, source, before, full) {
  // 兑换已完成，等到读回这次提交的版本才可替换。等待回包时玩家可能已经关窗继续玩。
  let cloud;
  try { cloud = await fetchCloud(ctx); }
  catch (error) {
    assertCurrent(ctx);
    throw new Error('兑换已记录，暂时无法读取云存档，请稍后同步。', { cause: error });
  }
  assertCurrent(ctx);
  if (!cloud) throw new Error('兑换已记录，暂时无法读取云存档，请稍后同步。');
  if (!full || S !== source || cloud.revision !== result.revision || comparablePayload(serializeState()) !== before ||
      visitLocked() || globalThis.__nuannuanDecorTransaction) {
    if (!visitLocked() && !globalThis.__nuannuanDecorTransaction) conflict(cloud);
    if (!full) throw new Error('兑换已记录，云端暂时无法完整保留本机布置。请先核对两份进度。');
    throw new Error('兑换码已生效，本机或云端进度发生变化，请先核对两份进度。');
  }
  const adopted = await adoptCloud(ctx, cloud, source);
  if (adopted.kind === 'conflict') throw new Error('兑换已存入云端，本机进度已变化，请先处理存档选择。');
}

function currentRewardCopy(kind) {
  if (!profile || authStatus !== 'signed-in' || LOCAL_PLAY) return null;
  return rewardCopy(baselineKey(context()), kind);
}

const feedbackLocalOnly = () => LOCAL_PLAY || serviceMissing();

export const account = {
  ...createFeedbackClient({ request, profile: () => profile, offline: feedbackLocalOnly }),
  get feedbackLocalOnly() { return feedbackLocalOnly(); },
  get profile() { return profile; },
  get serviceMissing() { return serviceMissing(); },
  get authStatus() { return authStatus; },
  get entitlements() { return entitlementState; },
  get revision() { return revision; },
  get ready() { return syncReady; },
  get differentSaveOwner() { return !!profile && differentSaveOwner(context()); },
  // 诊断摘要只有状态与计数；不暴露账号、云端载荷或同步祖先。
  get diagnosticsInfo() {
    return { status: LOCAL_PLAY ? 'local-only' : pending ? 'conflict' : syncReady ? 'ready' : authStatus,
      revision, pending: !!syncTask, conflict: !!pending };
  },
  get mailScope() { return `${apiBase() || globalThis.location?.origin || ''}|${profile?.id || ''}`; },
  has(feature) { return entitlementState.features.includes(String(feature)); },
  async accessPolicy() { return request('/api/billing/status'); },
  refreshEntitlements() { return refreshEntitlements(context()); },
  restore() {
    if (LOCAL_PLAY) { authStatus = 'signed-out'; return Promise.resolve(null); }
    if (authTask) return authTask.then(() => authStatus === 'signed-in' ? profile : null);
    if (restoreTask) return restoreTask;
    const exit = pendingSignout();
    if (exit) {
      leaveSession();
      const retry = enqueue(() => sendSignout(exit, true)).then(() => null);
      restoreTask = retry;
      retry.finally(() => { if (restoreTask === retry) restoreTask = null; }).catch(() => {});
      return retry;
    }
    let ticket = epoch;
    authStatus = 'restoring'; authError = null;
    const task = (async () => {
      try {
        // HttpOnly Cookie 才是凭证；缺少 localStorage 缓存也要尝试恢复。
        const r = await request('/api/auth/me');
        if (ticket !== epoch) return null;
        if (pendingSignout()) { leaveSession(); return null; }
        if (profile?.id !== r.user?.id) {
          ticket = ++epoch; resetSync(); entitlementUserId = '';
          setEntitlements(FREE_ENTITLEMENTS, false);
        }
        authStatus = 'signed-in'; remember(r.user);
        try { await refreshEntitlements(context()); } catch (error) { if (ticket === epoch) authError = error; }
        return ticket === epoch && authStatus === 'signed-in' ? profile : null;
      } catch (error) {
        if (ticket !== epoch) return null;
        authError = error;
        if (error.status === 401) {
          epoch++; authStatus = 'signed-out'; resetSync(); entitlementUserId = '';
          remember(null); setEntitlements(FREE_ENTITLEMENTS);
        } else {
          authStatus = 'offline';
          emit('sync', { state: 'offline' });
        }
        return null;
      }
    })();
    restoreTask = task;
    task.finally(() => { if (restoreTask === task) restoreTask = null; }).catch(() => {});
    return task;
  },
  async ensureSession() {
    if (authStatus === 'signed-in' && profile) return profile;
    if (authStatus === 'signed-out' && !authTask) return null;
    await this.restore();
    if (authStatus === 'signed-in') return profile;
    if (authStatus === 'signed-out') return null;
    throw authError || new Error('暂时无法确认登录状态，请检查网络后重试；本机进度仍保留');
  },
  register(username, password) { return authenticate('register', username, password); },
  login(username, password) { return authenticate('login', username, password); },
  logout() {
    if (LOCAL_PLAY) return Promise.resolve({ pending: false });
    const exit = profile?.id ? startSignout(profile.id) : pendingSignout();
    leaveSession();
    if (!exit) return Promise.resolve({ pending: false });
    const task = enqueue(() => sendSignout(exit));
    authTask = task;
    task.finally(() => { if (authTask === task) authTask = null; }).catch(() => {});
    return task;
  },
  async mailSummary({ signal } = {}) {
    const owner = context();
    if (!await this.ensureSession()) return { unread: 0, unclaimed: 0, pending: 0, total: 0, latest: null };
    if (owner.id) assertCurrent(owner);
    return sessionRequest(context(), '/api/mail/summary', { signal });
  },
  async mailList({ cursor, limit = 30, filter } = {}) {
    const owner = context();
    if (!await this.ensureSession()) return { unread: 0, unclaimed: 0, pending: 0, total: 0, latest: null, messages: [], nextCursor: null };
    if (owner.id) assertCurrent(owner);
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set('cursor', cursor);
    if (filter) params.set('filter', filter);
    const result = await sessionRequest(context(), `/api/mail?${params}`); emit('mail', result); return result;
  },
  async mailRead(messageId) {
    const owner = context();
    if (!await this.ensureSession()) throw new Error('请先登录');
    if (owner.id) assertCurrent(owner);
    const result = await sessionRequest(context(), `/api/mail/${encodeURIComponent(messageId)}/read`, { method: 'POST', body: '{}' });
    emit('mail', { changed: true }); return result;
  },
  get mailNeedsCheck() {
    return !!profile && !!pendingMailClaim(baselineKey(context()));
  },
  rewardReview(cloud) {
    const active = profile && authStatus === 'signed-in' && !LOCAL_PLAY;
    return rewardReview(active && baselineKey(context()), cloud);
  },
  rewardRisk(cloud) { return this.rewardReview(cloud).token; },
  mailRisk(cloud) {
    const review = this.rewardReview(cloud);
    return review.mail ? review.token : '';
  },
  get mailRecovery() { return currentRewardCopy('mail'); },
  get redeemRecovery() { return currentRewardCopy('redeem'); },
  get dishRecovery() { return currentRewardCopy('dish'); },
  get dyeRecovery() { return currentRewardCopy('dye'); },
  async mailCheckClaim() {
    const owner = context();
    const entry = owner.id && pendingMailClaim(baselineKey(owner));
    if (!entry) throw new Error('当前没有待核对的领取，请刷新邮件。');
    if (!await this.ensureSession()) throw new Error('请先登录');
    assertCurrent(owner);
    return queueReward(ctx => checkMailClaim(ctx, entry));
  },
  async mailClaim(messageId) {
    if (typeof messageId !== 'string' || !/^[A-Za-z0-9_.-]{1,80}$/.test(messageId)) throw new Error('请重新选择邮件');
    const owner = context();
    if (!await this.ensureSession()) throw new Error('请先登录');
    if (owner.id) assertCurrent(owner);
    return queueReward(ctx => claimMail(ctx, messageId));
  },
  mailClaimAll() {
    if (claimAllTask && claimAllContext && current(claimAllContext)) return claimAllTask;
    const owner = context();
    const task = (async () => {
      if (!await this.ensureSession()) throw new Error('请先登录');
      if (owner.id) assertCurrent(owner);
      return queueReward(async ctx => {
        const collected = new Set(); let result;
        try {
          do {
            result = await claimMail(ctx);
            for (const id of result.messageIds || []) collected.add(id);
            if (result.hasMore && !result.count) throw new Error('领取未继续，请刷新邮箱后重试');
          } while (result.hasMore);
          return { ...result, count: collected.size, messageIds: [...collected] };
        } catch (error) {
          error.claimedCount = collected.size;
          error.claimedMessageIds = [...collected];
          throw error;
        }
      });
    })();
    claimAllTask = task; claimAllContext = owner;
    task.finally(() => { if (claimAllTask === task) { claimAllTask = null; claimAllContext = null; } }).catch(() => {});
    return task;
  },
  prepareSync() { return queueSave(prepare); },
  // 在同一保存队列内完成锁定：先排空旧请求，后续任务在执行时重查锁。
  beginVisit(valid = () => true) {
    return queueSave(ctx => {
      assertCurrent(ctx); assertSettled();
      if (!valid()) return { ok: false, cancelled: true };
      if (!flushSave()) throw new Error('本机进度未能保存，暂时不能安全做客');
      setVisitLock(true);
      return { ok: true };
    });
  },
  async redeemCode(code) {
    if (LOCAL_PLAY) throw new Error('本地自由试玩不使用账号权益，请退出试玩后用正式账号登录再兑换');
    const owner = context();
    if (!await this.ensureSession()) throw new Error('请先登录后再使用兑换码');
    if (owner.id) assertCurrent(owner);
    return queueReward(ctx => redeem(ctx, code));
  },
  resolveSync(choice, reviewed = '') {
    const candidate = pending;
    return queueSave(async ctx => {
      if (choice === 'cancel') { syncReady = false; emit('sync', { state: 'cancelled' }); return { kind: 'cancelled' }; }
      if (!this.has('cloud_sync')) return { kind: 'premium-required', entitlements: entitlementState };
      if (!pending) return { kind: 'empty' };
      if (candidate !== pending) return { kind: 'conflict', ...pending };
      assertSettled();
      if (choice === 'cloud' && candidate.cloud) {
        const cloud = await fetchCloud(ctx);
        if (!samePayload(S.started ? serializeState() : null, candidate.local)) return conflict(cloud);
        if (!cloud || cloud.revision !== candidate.cloud.revision || !samePayload(cloud.data, candidate.cloud.data)) return conflict(cloud);
        const risk = candidate.local ? this.rewardRisk(cloud) : '';
        return adoptCloud(ctx, cloud, undefined, risk);
      }
      if (choice === 'local' && S.started) {
        const local = serializeState();
        // 确认绑定到玩家比较过的两份进度。预览后又有实际变化时先刷新卡片。
        if (!samePayload(local, candidate.local)) return conflict(candidate.cloud);
        const { token: risk, label } = this.rewardReview(candidate.cloud);
        if (risk !== reviewed) throw new Error((label || '领取或送出') + '记录有变化，请重新核对。上传本机进度可能替换已领取的物品。');
        const scope = baselineKey(ctx);
        const undo = risk ? preserveRewardProgress(scope, risk, 'cloud', candidate.cloud.data) : null;
        try {
          const result = await upload(ctx, local, candidate.cloud?.revision || 0);
          if (result.kind === 'conflict') undo?.();
          else if (result.ok && risk) finishRewardReview(scope, risk);
          return result;
        } catch (error) {
          // 明确拒绝才恢复旧副本。超时、断网存在已提交的可能，保留本次副本。
          if ([400, 401, 402, 403, 404, 409, 422].includes(error.status)) undo?.();
          throw error;
        }
      }
      return { kind: 'empty' };
    });
  },
  syncNow() {
    // 联机做客期间身上是影子世界，绝不能把别人的家园同步上云。
    if (visitLocked()) return Promise.resolve({ kind: 'skipped' });
    if (syncTask) return syncTask;
    const task = queueSave(sync, { skipVisit: true }); syncTask = task;
    task.finally(() => { if (syncTask === task) syncTask = null; }).catch(() => {});
    return task;
  },
  // 联机做客：向自家 API 要 TRTC 进房票据（未登录/未配置会抛出带 status 的错误）。
  // 房主付费制：建房方必须带 role=host 走服务端会员校验；做客方默认 guest 免费。
  async rtcTicket(role = 'guest') {
    if (!await this.ensureSession()) throw new Error('请先登录后再联机');
    const query = role === 'host' ? '?role=host' : '';
    const r = await sessionRequest(context(), '/api/rtc-token' + query);
    return r;
  },
  // 与服务端 canHostRemote 同口径：统一限免期间全员可远程开房；限免关闭后只看房主有没有 portal_member。
  canHostRemote() {
    return entitlementState.freeEntitlements === true || entitlementState.features.includes('portal_member');
  },
  async dyeRoom(action, payload = {}, signal) {
    const get = action === 'state' || action === 'current';
    if (!['create', 'join', 'ready', 'start', 'loaded', 'input', 'pause', 'chat', 'leave', 'state', 'current', 'team'].includes(action)) throw new Error('染坊操作不支持');
    if (!await this.ensureSession()) throw new Error('请先登录后再联机');
    const query = get ? '?' + new URLSearchParams(payload).toString() : '';
    return sessionRequest(context(), '/api/dye/rooms/' + action + query,
      { method: get ? 'GET' : 'POST', signal, ...(!get ? { body: JSON.stringify(payload) } : {}) });
  },
  // 商店两台设备联机（花店打包）：房主设备是权威，服务器只做两人房间与消息中转
  async shopRoom(action, payload = {}, signal) {
    const get = action === 'state' || action === 'current';
    if (!['create', 'join', 'publish', 'submit', 'shears', 'chat', 'leave', 'state', 'current'].includes(action)) throw new Error('联机操作不支持');
    if (!await this.ensureSession()) throw new Error('请先登录后再联机');
    const query = get ? '?' + new URLSearchParams(payload).toString() : '';
    return sessionRequest(context(), '/api/shop/rooms/' + action + query,
      { method: get ? 'GET' : 'POST', signal, ...(!get ? { body: JSON.stringify(payload) } : {}) });
  },
  async dyeResults(after = 0, signal) {
    if (!Number.isSafeInteger(after) || after < 0) throw new Error('对局记录位置不正确');
    if (!await this.ensureSession()) throw new Error('请先登录后再读取染坊记录');
    return sessionRequest(context(), '/api/dye/results?after=' + after, { signal });
  },
  claimDyeResult(round) {
    if (typeof round !== 'string' || !round || round.length > 80) return Promise.reject(new Error('比赛编号不正确'));
    return queueReward(ctx => claimDye(ctx, round));
  },
  // 会员商城：状态为公开接口；下单/查单走登录态并复用 401 与账号切换处理。
  async billingStatus() { return request('/api/billing/status'); },
  async billingMembership() {
    const owner = context();
    if (!owner.id || !await this.ensureSession()) throw new Error('请先登录后再查看会员与订单');
    return sessionRequest(owner, '/api/billing/membership');
  },
  async billingCheckout(payload) {
    const owner = context();
    if (!owner.id || !await this.ensureSession()) throw new Error('请先登录后再购买');
    return sessionRequest(owner, '/api/billing/checkout', { method: 'POST', body: JSON.stringify(payload || {}) });
  },
  async billingOrder(orderNo) {
    const owner = context();
    if (!owner.id || !await this.ensureSession()) throw new Error('请先登录后再核对订单');
    if (!/^[A-Za-z0-9_-]{6,100}$/.test(String(orderNo || ''))) throw new Error('订单号不正确');
    return sessionRequest(owner, '/api/billing/orders/' + encodeURIComponent(orderNo));
  },
  _activeRoom: null,
  get activeRoom() { return this._activeRoom; },
  setActiveRoom(room) {
    this._activeRoom = room || null;
    emit('room', { room: this._activeRoom });
  },
  onRoomChat(msg) {
    emit('room-chat', msg);
  },
  async friendsSummary({ signal } = {}) {
    if (!await this.ensureSession()) return { ok: false, friends: [], incoming: [], outgoing: [], unreadTotal: 0, incomingCount: 0 };
    return sessionRequest(context(), '/api/friends/summary', { signal });
  },
  async friendsSearch(q) {
    if (!await this.ensureSession()) throw new Error('请先登录后再搜索好友');
    return sessionRequest(context(), '/api/friends/search?' + new URLSearchParams({ q: String(q || '').trim() }));
  },
  async friendRequest(payload) {
    if (!await this.ensureSession()) throw new Error('请先登录后再添加好友');
    const r = await sessionRequest(context(), '/api/friends/request', { method: 'POST', body: JSON.stringify(payload || {}) });
    emit('friends', { changed: true });
    return r;
  },
  async friendRespond(payload) {
    if (!await this.ensureSession()) throw new Error('请先登录后再处理好友申请');
    const r = await sessionRequest(context(), '/api/friends/respond', { method: 'POST', body: JSON.stringify(payload || {}) });
    emit('friends', { changed: true });
    return r;
  },
  async friendBlock({ userId, blocked, friendshipId, requestId, blockId }) {
    const ownerId = profile?.id;
    if (!ownerId || !await this.ensureSession() || profile?.id !== ownerId) throw new Error('账号已变化，请重新打开好友页。');
    const r = await sessionRequest(context(), '/api/friends/block', {
      method:'POST', body:JSON.stringify({ userId, blocked, friendshipId, requestId, blockId }),
    });
    const list = r?.summary?.blocked;
    if (profile?.id !== ownerId || !r?.ok || r.userId !== userId || r.blocked !== blocked ||
      !Array.isArray(list) || list.some(row => row.userId === userId) !== blocked) {
      throw new Error('屏蔽状态还未确认，请刷新好友列表。');
    }
    emit('friends', { changed:true, peerChanged:userId, ownerId, summary:r.summary });
    return r;
  },
  async friendRemove(userId) {
    const ownerId = profile?.id;
    if (!ownerId || !await this.ensureSession() || profile?.id !== ownerId) throw new Error('账号已变化，请重新打开好友页。');
    const r = await sessionRequest(context(), '/api/friends/remove', { method: 'POST', body: JSON.stringify({ userId }) });
    if (r?.ok && profile?.id === ownerId) emit('friends', { changed:true, peerChanged:userId, ownerId });
    return r;
  },
  friendPendingDishes(friendId) {
    return profile && !LOCAL_PLAY ? dishKeysToCheck(baselineKey(context()), friendId) : [];
  },
  friendDishTicket(friendId, key) {
    return profile && !LOCAL_PLAY ? dishTicket(baselineKey(context()), friendId, key) : null;
  },
  friendSendDish({friendId,dishKey}={}, expected) {
    return friendDishOrder({friendId,dishKey}, expected);
  },
  friendClaimDish(messageId) {
    return friendDishOrder({messageId});
  },
  async friendMessages(friendId) {
    if (!await this.ensureSession()) throw new Error('请先登录后再查看私聊');
    const r = await sessionRequest(context(), '/api/friends/messages?' + new URLSearchParams({ friendId: String(friendId || '') }));
    emit('friends', { read: friendId });
    return r;
  },
  async friendSendMessage(payload) {
    if (!await this.ensureSession()) throw new Error('请先登录后再发送消息');
    const r = await sessionRequest(context(), '/api/friends/messages', { method: 'POST', body: JSON.stringify(payload || {}) });
    emit('friends', { sent: r.message });
    return r;
  },
  async friendPresence(payload = {}) {
    if (authStatus !== 'signed-in' || !profile) return { ok: false, unreadTotal: 0, incomingCount: 0, recentMessages: [] };
    return sessionRequest(context(), '/api/friends/presence', { method: 'POST', body: JSON.stringify(payload || {}) });
  },
  async refreshMemberEntitlements() {
    if (!profile) return entitlementState;
    return refreshEntitlements(context());
  },
};

export function cloudProgressLabel() {
  if (account.diagnosticsInfo.conflict) return '同步暂停 · 请在账号页选择进度';
  if (!account.has('cloud_sync')) return '仅本机存档';
  if (account.mailNeedsCheck) return '礼包到账待核对 · 请打开系统邮件';
  if (!account.ready) return '云端待核对 · 请到账号页同步';
  return account.revision > 0 ? `上次确认云端版本 ${account.revision}` : '还没有云端存档';
}

export function accountSummary() {
  if (LOCAL_PLAY) return '本地自由试玩 · 自动保存到独立试玩档';
  if (serviceMissing()) return '离线版 · 进度保存在本机';
  if (account.authStatus === 'offline') return '网络未连接 · 请在账号页核对云端进度';
  if (account.authStatus === 'restoring') return '正在核对账号 · 载入本机进度';
  if (!account.profile) return '未登录 · 仅本机存档';
  if (account.authStatus !== 'signed-in') return '登录状态待核对 · 当前为本机进度';
  return `${account.profile.username} · ${cloudProgressLabel()}`;
}
