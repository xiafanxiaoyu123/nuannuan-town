// 兑换码系统：批量生成会员天数/礼包物品兑换码，玩家在事务内核销。
// 明文码只在生成接口的当次响应出现；数据库与审计只保存 sha256 哈希与元数据。
const { createHash, randomInt, randomUUID } = require('node:crypto');
const { grantMembership } = require('./member-entitlements');
const { readStoredSave } = require('./save-contract');
const filters = require('./workbench-filters');

const DAY = 86400000;
const FEATURE = 'portal_member';
// 排除 0/O/1/I 的 32 字符字母表；12 位分三段，理论空间 32^12 ≈ 1.15e18。
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = new RegExp(`^[${ALPHABET}]{4}-[${ALPHABET}]{4}-[${ALPHABET}]{4}$`);

function fail(message, status = 400, code = 'REDEEM_INPUT_INVALID', extra = {}) {
  throw Object.assign(new Error(message), { status, code, ...extra });
}
function sha256(value) { return createHash('sha256').update(value).digest('hex'); }

// 核销输入归一化：trim → 大写 → 去掉所有非字母数字 → 每 4 位插连字符 → sha256。
function normalizeCode(raw) {
  const compact = String(raw ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{12}$/.test(compact) ? compact.match(/.{4}/g).join('-') : null;
}
function generatePlaintext() {
  let out = '';
  for (let i = 0; i < 12; i += 1) out += ALPHABET[randomInt(ALPHABET.length)];
  return out.match(/.{4}/g).join('-');
}

function createRedeemModule({ db, send, requireUser, requireAdmin, readBody, recordAdminAudit, clientIp, limited, applyGiftOpsToSave, validateSave, mailGiftOps }) {
  db.exec(`CREATE TABLE IF NOT EXISTS redeem_codes (
    id TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    days INTEGER NOT NULL DEFAULT 0,
    ops_json TEXT,
    max_redemptions INTEGER NOT NULL DEFAULT 1,
    redeemed_count INTEGER NOT NULL DEFAULT 0,
    valid_until INTEGER,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN('active','disabled')),
    created_by TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS redeem_codes_status_idx ON redeem_codes(status, created_at DESC, id DESC);
  CREATE TABLE IF NOT EXISTS redeem_redemptions (
    id TEXT PRIMARY KEY,
    code_id TEXT NOT NULL REFERENCES redeem_codes(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    idempotency_key TEXT NOT NULL UNIQUE,
    revision_before INTEGER,
    revision_after INTEGER,
    entitlement_days INTEGER NOT NULL DEFAULT 0,
    ops_count INTEGER NOT NULL DEFAULT 0,
    redeemed_at INTEGER NOT NULL,
    UNIQUE(code_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS redeem_redemptions_code_idx ON redeem_redemptions(code_id, redeemed_at DESC);
  CREATE INDEX IF NOT EXISTS redeem_redemptions_user_idx ON redeem_redemptions(user_id, redeemed_at DESC);`);

  const fields = (body, keys) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail('请求必须是 JSON 对象');
    for (const key of Object.keys(body)) if (!keys.includes(key)) fail(`不支持的字段：${key}`);
  };
  const transaction = fn => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { try { db.exec('ROLLBACK'); } catch { /* preserve original error */ } throw error; }
  };
  function codeView(row, { admin = false } = {}) {
    if (!row) return null;
    const value = {
      id: row.id, label: row.label, days: Number(row.days),
      ops: row.ops_json ? JSON.parse(row.ops_json) : [],
      maxRedemptions: Number(row.max_redemptions), redeemedCount: Number(row.redeemed_count),
      validUntil: row.valid_until ?? null, status: row.status, createdAt: row.created_at,
      effectiveStatus: row.status === 'disabled' ? 'disabled' : row.valid_until !== null && row.valid_until <= Date.now() ? 'expired' : row.redeemed_count >= row.max_redemptions ? 'exhausted' : 'available',
      remaining: Math.max(0, Number(row.max_redemptions) - Number(row.redeemed_count)),
    };
    if (admin) Object.assign(value, { createdBy: row.created_by || '' });
    return value;
  }
  // 回执只由核销记录推导，保证重放与首次返回内容一致。
  function receipt(row, label) {
    const days = Number(row.entitlement_days);
    const result = { ok: true, codeId: row.code_id, label, days, itemsCount: Number(row.ops_count) };
    if (days > 0) {
      const entitlement = db.prepare('SELECT valid_until FROM entitlements WHERE user_id=? AND feature=? AND source=?').get(row.user_id, FEATURE, 'redeem');
      result.membership = { feature: FEATURE, validUntil: entitlement ? entitlement.valid_until : null };
    }
    if (row.revision_after !== null && row.revision_after !== undefined) result.revision = Number(row.revision_after);
    return result;
  }

  // 玩家核销：幂等回放、码校验、会员顺延与礼包乐观锁全部在 BEGIN IMMEDIATE 事务内。
  function redeem(user, body, req) {
    fields(body, ['code', 'idempotencyKey', 'baseRevision']);
    const idempotencyKey = String(body.idempotencyKey ?? '').trim();
    if (!/^[A-Za-z0-9_-]{12,120}$/.test(idempotencyKey)) fail('兑换请求缺少有效的幂等键', 400, 'REDEEM_IDEMPOTENCY_KEY_REQUIRED');
    const normalized = normalizeCode(body.code);
    if (!normalized) fail('兑换码不存在或输入有误', 404, 'REDEEM_CODE_INVALID');
    return transaction(() => {
      const previous = db.prepare(`SELECT r.*,c.label AS code_label FROM redeem_redemptions r
        JOIN redeem_codes c ON c.id=r.code_id WHERE r.idempotency_key=?`).get(idempotencyKey);
      if (previous && previous.user_id === user.id) {
        const original = db.prepare('SELECT code_hash FROM redeem_codes WHERE id=?').get(previous.code_id);
        if (original.code_hash !== sha256(normalized)) fail('兑换编号已用于另一兑换码，请重新提交', 409, 'REDEEM_IDEMPOTENCY_CONFLICT');
        return receipt(previous, previous.code_label);
      }
      if (previous) fail('这个兑换编号已用于其他账号，请勿重复使用', 409, 'REDEEM_IDEMPOTENCY_CONFLICT');
      const code = db.prepare('SELECT * FROM redeem_codes WHERE code_hash=?').get(sha256(normalized));
      if (!code) fail('兑换码不存在或输入有误', 404, 'REDEEM_CODE_INVALID');
      const now = Date.now();
      if (code.status !== 'active') fail('兑换码已停用，请联系发放方', 400, 'REDEEM_CODE_DISABLED');
      if (code.valid_until !== null && code.valid_until <= now) fail('兑换码已超过核销期限', 400, 'REDEEM_CODE_EXPIRED');
      // 同用户重复兑换优先于次数上限判断，才能返回更准确的 REDEEM_ALREADY_USED。
      if (db.prepare('SELECT 1 FROM redeem_redemptions WHERE code_id=? AND user_id=?').get(code.id, user.id)) fail('你已经使用过这个兑换码', 409, 'REDEEM_ALREADY_USED');
      if (Number(code.redeemed_count) >= Number(code.max_redemptions)) fail('兑换码已被领完', 400, 'REDEEM_CODE_EXHAUSTED');

      let ops = [];
      if (code.ops_json !== null && code.ops_json !== undefined) {
        try { ops = JSON.parse(code.ops_json); } catch { ops = null; }
        if (!Array.isArray(ops) || !ops.length) fail('这个兑换码的礼包配置无效，请联系管理员', 409, 'REDEEM_CODE_CORRUPTED');
      }
      const days = Number(code.days) > 0 ? Number(code.days) : 0;
      const old = db.prepare('SELECT revision,payload,payload_bytes,checksum,client_updated_at,server_updated_at FROM saves WHERE user_id=?').get(user.id);
      let revision = null;
      if (ops.length) {
        if (!Number.isSafeInteger(body.baseRevision) || body.baseRevision < 0) fail('兑换前需要有效的存档版本，请先同步云存档', 400, 'SAVE_REVISION_REQUIRED');
        if (!old) fail('请先完成一次云存档同步，再兑换含物品的兑换码', 409, 'SAVE_NOT_FOUND');
        if (body.baseRevision !== old.revision) fail('存档在兑换前发生了变化，请重新同步后再试', 409, 'SAVE_REVISION_CONFLICT', { currentRevision: old.revision });
        const data = readStoredSave(old);
        const checked = validateSave(applyGiftOpsToSave(data, ops));
        revision = old.revision + 1;
        db.prepare('UPDATE saves SET revision=?,payload=?,payload_bytes=?,checksum=?,client_updated_at=?,server_updated_at=? WHERE user_id=?')
          .run(revision, checked.text, checked.bytes, checked.checksum, now, now, user.id);
      }
      if (days > 0) {
        grantMembership(db, { userId: user.id, source: 'redeem', days, now });
      }
      const redemptionId = randomUUID();
      db.prepare(`INSERT INTO redeem_redemptions (id,code_id,user_id,idempotency_key,revision_before,revision_after,entitlement_days,ops_count,redeemed_at)
        VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(redemptionId, code.id, user.id, idempotencyKey, ops.length ? old.revision : null, revision, days, ops.length, now);
      if (ops.length) {
        db.prepare(`INSERT INTO gift_grants (id,user_id,idempotency_key,items_json,operator,before_revision,after_revision,status,created_at)
          VALUES (?,?,?,?,?,?,?,?,?)`)
          .run(randomUUID(), user.id, `redeem:${redemptionId}`, JSON.stringify(ops), 'redeem', old.revision, revision, 'applied', now);
      }
      db.prepare('UPDATE redeem_codes SET redeemed_count=redeemed_count+1 WHERE id=?').run(code.id);
      recordAdminAudit('redeem.redeem', user.id, { codeId: code.id, label: code.label, username: user.username, days, opsCount: ops.length, revisionBefore: ops.length ? old.revision : null, revision }, req);
      return receipt({ code_id: code.id, user_id: user.id, entitlement_days: days, ops_count: ops.length, revision_after: revision }, code.label);
    });
  }

  // 管理端批量生成：明文只在本次响应返回，事务内循环重试保证哈希唯一。
  function createBatch(body, req) {
    fields(body, ['label', 'count', 'days', 'ops', 'maxRedemptions', 'validDays']);
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    if (!label || label.length > 80) fail('兑换码名称不能为空且不能超过 80 字');
    const count = body.count === undefined ? 1 : Number(body.count);
    if (!Number.isSafeInteger(count) || count < 1 || count > 500) fail('一次最多生成 1-500 个兑换码');
    const days = body.days === undefined ? 0 : Number(body.days);
    if (!Number.isSafeInteger(days) || days < 0 || days > 3650) fail('会员天数需为 0-3650 的整数');
    const maxRedemptions = body.maxRedemptions === undefined ? 1 : Number(body.maxRedemptions);
    if (!Number.isSafeInteger(maxRedemptions) || maxRedemptions < 1 || maxRedemptions > 10000) fail('每个兑换码限用 1-10000 次');
    const validDays = body.validDays === undefined ? 0 : Number(body.validDays);
    if (!Number.isSafeInteger(validDays) || validDays < 0 || validDays > 3650) fail('核销有效期需为 0-3650 天，0 表示永久有效');
    let ops = [];
    if (body.ops !== undefined) ops = mailGiftOps(body.ops);
    if (days === 0 && !ops.length) fail('兑换码至少要发放会员天数或礼包物品');
    const now = Date.now();
    const validUntil = validDays > 0 ? now + validDays * DAY : null;
    const created = [];
    transaction(() => {
      while (created.length < count) {
        const plaintext = generatePlaintext();
        const hash = sha256(plaintext);
        if (db.prepare('SELECT 1 FROM redeem_codes WHERE code_hash=?').get(hash)) continue;
        const row = { id: randomUUID(), code_hash: hash, label, days, ops_json: ops.length ? JSON.stringify(ops) : null, max_redemptions: maxRedemptions, redeemed_count: 0, valid_until: validUntil, status: 'active', created_by: 'admin', created_at: now };
        db.prepare(`INSERT INTO redeem_codes (id,code_hash,label,days,ops_json,max_redemptions,redeemed_count,valid_until,status,created_by,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
          .run(row.id, row.code_hash, row.label, row.days, row.ops_json, row.max_redemptions, row.redeemed_count, row.valid_until, row.status, row.created_by, row.created_at);
        created.push({ row, plaintext });
      }
    });
    recordAdminAudit('redeem.batch', null, { count, label, days, opsCount: ops.length, maxRedemptions, validDays }, req);
    return { items: created.map(item => codeView(item.row, { admin: true })), codes: created.map(item => item.plaintext) };
  }

  function listCodes(url) {
    filters.allowed(url, ['limit','offset','status',...filters.codeKeys]);
    const limit = filters.integer(url,'limit',1,100,20), requestedOffset = filters.integer(url,'offset',0,1000000,0);
    const extra=filters.codes(url,Date.now()), params=extra.params;
    const where=extra.conditions.length?'WHERE '+extra.conditions.join(' AND '):'';
    const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM redeem_codes ${where}`).get(...params).n);
    const offset=Math.min(requestedOffset,Math.max(0,Math.ceil(total/limit)-1)*limit);
    const rows = db.prepare(`SELECT * FROM redeem_codes ${where} ORDER BY ${extra.order} LIMIT ? OFFSET ?`).all(...params, limit, offset);
    return { codes: rows.map(row => codeView(row, { admin: true })), total, limit, offset };
  }

  function codeDetail(id) {
    const row = db.prepare('SELECT * FROM redeem_codes WHERE id=?').get(id);
    if (!row) fail('兑换码不存在', 404, 'REDEEM_CODE_NOT_FOUND');
    const redemptions = db.prepare('SELECT r.*, u.username FROM redeem_redemptions r LEFT JOIN users u ON u.id = r.user_id WHERE r.code_id=? ORDER BY r.redeemed_at DESC,r.id DESC LIMIT 500').all(id)
      .map(item => ({ id: item.id, userId: item.user_id, username: item.username || '', redeemedAt: item.redeemed_at, revisionAfter: item.revision_after, entitlementDays: Number(item.entitlement_days), opsCount: Number(item.ops_count) }));
    return { code: codeView(row, { admin: true }), redemptions };
  }

  function disableCode(id, req) {
    return transaction(() => {
      const row = db.prepare('SELECT * FROM redeem_codes WHERE id=?').get(id);
      if (!row) fail('兑换码不存在', 404, 'REDEEM_CODE_NOT_FOUND');
      if (row.status === 'disabled') return codeView(row, { admin: true });
      db.prepare("UPDATE redeem_codes SET status='disabled' WHERE id=?").run(id);
      recordAdminAudit('redeem.disable', null, { codeId: id, label: row.label, redeemedCount: Number(row.redeemed_count) }, req);
      return codeView({ ...row, status: 'disabled' }, { admin: true });
    });
  }

  function deleteCode(id, req) {
    return transaction(() => {
      const row = db.prepare('SELECT * FROM redeem_codes WHERE id=?').get(id);
      if (!row) fail('兑换码不存在', 404, 'REDEEM_CODE_NOT_FOUND');
      db.prepare('DELETE FROM redeem_redemptions WHERE code_id=?').run(id);
      db.prepare('DELETE FROM redeem_codes WHERE id=?').run(id);
      recordAdminAudit('redeem.delete', null, { codeId: id, label: row.label, redeemedCount: Number(row.redeemed_count), status: row.status }, req);
      return { ok: true, deletedId: id };
    });
  }

  return async function handleRedeem(req, res, url, headers) {
    if (url.pathname === '/api/redeem') {
      if (req.method !== 'POST') return false;
      if (url.searchParams.size) fail('不支持查询参数');
      const user = requireUser(req, res, headers);
      if (!user) return true;
      if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) fail('兑换请求需要 JSON', 415, 'REDEEM_CONTENT_TYPE_REQUIRED');
      if (limited(`redeem:${user.id}`, 8, 60000)) { send(res, 429, { error: '兑换请求太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      send(res, 200, redeem(user, body, req), headers);
      return true;
    }
    const disableRoute = url.pathname.match(/^\/api\/admin\/redeem-codes\/([^/]+)\/disable$/);
    const codeRoute = url.pathname.match(/^\/api\/admin\/redeem-codes\/([^/]+)$/);
    if (url.pathname !== '/api/admin/redeem-codes' && !codeRoute && !disableRoute) return false;
    if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'DELETE') return false;
    if (!requireAdmin(req, res, headers)) return true;
    if (disableRoute) {
      if (req.method !== 'POST') return false;
      if (url.searchParams.size) fail('不支持查询参数');
      if (limited(`redeem-admin:${clientIp(req)}`, 30, 60000)) { send(res, 429, { error: '兑换码操作太频繁，请稍后再试' }, headers); return true; }
      send(res, 200, { ok: true, code: disableCode(decodeURIComponent(disableRoute[1]), req) }, headers);
      return true;
    }
    if (codeRoute) {
      if (url.searchParams.size) fail('不支持查询参数');
      if (req.method === 'DELETE') {
        if (limited(`redeem-admin:${clientIp(req)}`, 30, 60000)) { send(res, 429, { error: '兑换码操作太频繁，请稍后再试' }, headers); return true; }
        send(res, 200, deleteCode(decodeURIComponent(codeRoute[1]), req), headers);
        return true;
      }
      if (req.method !== 'GET') return false;
      send(res, 200, codeDetail(decodeURIComponent(codeRoute[1])), headers);
      return true;
    }
    if (req.method === 'GET') {
      send(res, 200, listCodes(url), headers);
      return true;
    }
    if (url.searchParams.size) fail('不支持查询参数');
    if (limited(`redeem-admin:${clientIp(req)}`, 30, 60000)) { send(res, 429, { error: '兑换码操作太频繁，请稍后再试' }, headers); return true; }
    const batch = createBatch(await readBody(req), req);
    send(res, 201, { ok: true, ...batch }, headers);
    return true;
  };
}

module.exports = { createRedeemModule, normalizeCode, generatePlaintext, CODE_PATTERN };
