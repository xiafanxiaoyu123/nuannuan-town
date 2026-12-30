'use strict';

// Shared member rules. Call grantMembership inside the caller's transaction.
const { randomUUID } = require('node:crypto');
const MEMBER_FEATURES = Object.freeze(['portal_member', 'cloud_sync', 'auto_update']);
const DEFERRED_SOURCES = new Set(['payment', 'redeem']);

function readFreeGrantState(db) {
  try {
    const row = db.prepare('SELECT free_entitlements, updated_at, free_since FROM service_settings WHERE id=1').get();
    if (row) {
      const active = !!row.free_entitlements;
      const freeSince = active ? (Number.isFinite(row.free_since) ? row.free_since : (Number.isFinite(row.updated_at) ? row.updated_at : 0)) : null;
      return { active, freeSince };
    }
    const active = process.env.PUBLIC_FREE_ENTITLEMENTS !== '0';
    return { active, freeSince: active ? 0 : null };
  } catch {
    // Standalone unit-test DB without service_settings table does not enable free-period deferral by default.
    return { active: false, freeSince: null };
  }
}

// 限免期间不扣除付费/兑换会员天数，到期时间自然顺延。
// 仅对付费购买 (payment) 与兑换码 (redeem) 生效；管理台手工测试授权 (admin/test) 保持原设定时间。
function deferredValidUntil(row, service, now = Date.now()) {
  if (!row || row.valid_until === null || !Number.isFinite(row.valid_until)) return row?.valid_until ?? null;
  if (!DEFERRED_SOURCES.has(row.source)) return row.valid_until;
  if (!service || !service.freeEntitlements) return row.valid_until;
  const freeSince = Number.isFinite(service.freeSince) ? Math.max(0, service.freeSince) : 0;
  const rowTouch = Math.max(0, Number(row.updated_at) || Number(row.valid_from) || Number(row.created_at) || 0);
  const anchor = Math.max(rowTouch, freeSince);
  if (row.valid_until <= anchor) return row.valid_until;
  const elapsed = Math.max(0, now - anchor);
  // 限免期间刚开通/续期 5 秒内读取保持与交易回执一致的整天数毫秒值；超过 5 秒或跨限免起点后实时顺延。
  if (rowTouch > freeSince && elapsed < 5000) return row.valid_until;
  return row.valid_until + elapsed;
}

// 将限免期间已冻结的付费/兑换会员时长落盘（在关闭限免、或限免期间再次叠加购买/兑换前调用）。
function materializeFreeDeferral(db, freeSince = 0, now = Date.now(), userId = null) {
  const safeSince = Number.isFinite(freeSince) ? Math.max(0, freeSince) : 0;
  const rows = userId
    ? db.prepare("SELECT * FROM entitlements WHERE user_id=? AND source IN ('payment','redeem') AND valid_until IS NOT NULL").all(userId)
    : db.prepare("SELECT * FROM entitlements WHERE source IN ('payment','redeem') AND valid_until IS NOT NULL").all();
  const update = db.prepare('UPDATE entitlements SET valid_until=?,updated_at=? WHERE id=?');
  let count = 0;
  for (const row of rows) {
    if (!Number.isFinite(row.valid_until)) continue;
    const rowTouch = Math.max(0, Number(row.updated_at) || Number(row.valid_from) || Number(row.created_at) || 0);
    const anchor = Math.max(rowTouch, safeSince);
    if (row.valid_until <= anchor) continue;
    const delta = Math.max(0, now - anchor);
    if (delta > 0) {
      const nextUntil = row.valid_until + delta;
      if (Number.isSafeInteger(nextUntil)) {
        update.run(nextUntil, now, row.id);
        count += 1;
      }
    }
  }
  return count;
}

function grantMembership(db, { userId, source, days, now = Date.now(), features = MEMBER_FEATURES }) {
  if (!['payment', 'redeem'].includes(source) || !Number.isSafeInteger(days) || days < 1 || days > 3650 ||
      !Array.isArray(features) || features.some(f => !MEMBER_FEATURES.includes(f))) throw new Error('会员发放参数无效');
  const freeState = readFreeGrantState(db);
  if (freeState.active) {
    materializeFreeDeferral(db, freeState.freeSince, now, userId);
  }
  const rows = db.prepare("SELECT * FROM entitlements WHERE user_id=? AND source IN ('payment','redeem')").all(userId);
  // Both sources renew the same membership horizon; admin/test rows stay independent.
  const horizon = Math.max(now, ...rows.filter(r => r.feature === 'portal_member' && Number.isFinite(r.valid_until)).map(r => r.valid_until));
  for (const feature of new Set(['portal_member', ...features])) {
    const old = rows.find(r => r.feature === feature && r.source === source);
    const until = old?.valid_until === null ? null : Math.max(horizon, old?.valid_until || 0) + days * 86400000;
    if (!Number.isSafeInteger(until) && until !== null) throw new Error('会员有效期超出范围');
    if (old) db.prepare('UPDATE entitlements SET valid_from=MIN(valid_from,?),valid_until=?,updated_at=? WHERE id=?').run(now, until, now, old.id);
    else db.prepare('INSERT INTO entitlements(id,user_id,feature,valid_from,valid_until,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(randomUUID(), userId, feature, now, until, source, now, now);
  }
}

function effectiveEntitlements(rows) {
  const candidates = [...rows];
  // Covers old redeem rows too, without rewriting player records on startup.
  for (const row of rows) if (row.feature === 'portal_member' && ['redeem', 'payment'].includes(row.source)) {
    for (const feature of ['cloud_sync', 'auto_update']) candidates.push({ ...row, feature });
  }
  const byFeature = new Map();
  for (const row of candidates) {
    const old = byFeature.get(row.feature);
    if (!old || (old.valid_until !== null && (row.valid_until === null || row.valid_until > old.valid_until))) byFeature.set(row.feature, row);
  }
  return [...byFeature.values()].sort((a,b) => a.feature.localeCompare(b.feature));
}

module.exports = { MEMBER_FEATURES, grantMembership, effectiveEntitlements, deferredValidUntil, materializeFreeDeferral };
