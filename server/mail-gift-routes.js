// 暖暖小镇邮件投递、礼包模板与云存档发奖路由模块。
const { randomUUID } = require('node:crypto');
const { readStoredSave } = require('./save-contract');
const GIFT_CATALOG = require('./gift-catalog.json');
const GIFT_IDS = Object.fromEntries(['owned', 'seeds', 'crops', 'decor', 'pantry', 'dishes'].map((type) => [type, new Set((GIFT_CATALOG[type] || []).map((item) => item.id))]));
const { PANTRY, parseDishKey, ensureHomestead } = require('../js/shared/homestead.js');

function createMailAndGiftModule({
  db,
  send,
  requireAdmin,
  requireUser,
  readBody,
  limited,
  clientIp,
  recordAdminAudit,
  adminUserView,
  adminSaveSummary,
  validateSave,
  hasEntitlement,
  originHeaders,
}) {
  function safeId(value) {
    return typeof value === 'string' && value.length >= 1 && value.length <= 80 && /^[A-Za-z0-9_.-]+$/.test(value);
  }

  function giftOps(body) {
    if (!Array.isArray(body?.ops) || body.ops.length < 1 || body.ops.length > 20) {
      throw Object.assign(new Error('礼包至少包含 1 项，最多 20 项'), { status: 400 });
    }
    return body.ops.map((op) => {
      const type = String(op?.type || '');
      if (type === 'coins') {
        const mode = op.mode === 'set' ? 'set' : 'add';
        const amount = Number(op.amount);
        if (!Number.isSafeInteger(amount) || Math.abs(amount) > 1_000_000_000) throw Object.assign(new Error('噗灵数量必须是 ±10 亿以内的整数'), { status: 400 });
        return { type, mode, amount };
      }
      if (type === 'owned') {
        const ids = [...new Set(Array.isArray(op.ids) ? op.ids.map(String).filter(safeId) : [])];
        if (!ids.length || ids.length > 100 || ids.length !== (Array.isArray(op.ids) ? new Set(op.ids).size : 0)) throw Object.assign(new Error('服饰礼包包含无效或重复的物品 ID'), { status: 400 });
        return { type, ids };
      }
      if (['crops', 'seeds', 'decor', 'pantry', 'dishes'].includes(type)) {
        if (!op.items || typeof op.items !== 'object' || Array.isArray(op.items)) throw Object.assign(new Error(`${type} 礼包格式不正确`), { status: 400 });
        const items = {};
        for (const [id, value] of Object.entries(op.items)) {
          const amount = Number(value);
          const validId = type === 'dishes'
            ? /^[a-z][a-z0-9_]{0,79}:(normal|tasty|fine):(plain|milky)$/.test(id) && !!parseDishKey(id)
            : safeId(id) && (type !== 'pantry' || Object.hasOwn(PANTRY, id));
          if (!validId || !Number.isSafeInteger(amount) || amount < 1 || amount > (['pantry', 'dishes'].includes(type) ? 999999 : 1_000_000)) throw Object.assign(new Error(`${type} 礼包包含无效数量或 ID`), { status: 400 });
          items[id] = amount;
        }
        if (!Object.keys(items).length || Object.keys(items).length > 100) throw Object.assign(new Error(`${type} 礼包数量不正确`), { status: 400 });
        return { type, items };
      }
      throw Object.assign(new Error(`不支持的礼包类型：${type || '空'}`), { status: 400 });
    });
  }

  function mailGiftOps(ops) {
    const normalized = giftOps({ ops });
    if (normalized.some((op) => op.type === 'coins' && (op.mode !== 'add' || op.amount < 1))) {
      throw Object.assign(new Error('邮件礼包只能增加资源，不能覆盖或扣减余额'), { status: 400 });
    }
    for (const op of normalized) {
      if (op.type === 'coins') continue;
      const ids = op.type === 'owned' ? op.ids : Object.keys(op.items);
      if (ids.some((id) => !GIFT_IDS[op.type].has(id))) throw Object.assign(new Error('礼包包含不存在的资源，请从资源目录选择有效 ID'), { status: 400 });
    }
    return normalized;
  }

  function textField(value, max, label, required = true) {
    const text = String(value ?? '').trim();
    if ((required && !text) || text.length > max) throw Object.assign(new Error(`${label}不能为空且不能超过 ${max} 字`), { status: 400 });
    return text;
  }

  function templateInput(body) {
    const name = textField(body?.name, 40, '礼包名称');
    const description = textField(body?.description, 160, '礼包说明', false);
    const ops = mailGiftOps(body?.ops);
    return { name, description, ops };
  }

  function normalizedGiftOps(ops) {
    return ops.map((op) => {
      if (op.type === 'coins') return { type: 'coins', mode: op.mode || 'add', amount: op.amount };
      if (op.type === 'owned') return { type: 'owned', ids: [...op.ids].sort() };
      return { type: op.type, items: Object.fromEntries(Object.entries(op.items).sort(([a], [b]) => a.localeCompare(b))) };
    }).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }

  function mailInput(body, replay = false) {
    const kind = body?.kind === 'gift' ? 'gift' : body?.kind === 'announcement' ? 'announcement' : '';
    if (!kind) throw Object.assign(new Error('邮件类型只能是 announcement 或 gift'), { status: 400 });
    const title = textField(body?.title, 80, '邮件标题');
    const content = textField(body?.body, 10000, '邮件正文');
    const audience = body?.audience === 'user' ? 'user' : body?.audience === 'all' ? 'all' : '';
    if (!audience) throw Object.assign(new Error('邮件范围只能是 all 或 user'), { status: 400 });
    const rawTargets = Array.isArray(body?.targetUserIds)
      ? body.targetUserIds.map((v) => String(v || '').trim()).filter(Boolean)
      : String(body?.targetUserId || '').split(/[\s,;，；]+/).map((v) => v.trim()).filter(Boolean);
    const targetUserIds = audience === 'user' ? [...new Set(rawTargets)] : [];
    if (audience === 'user' && (!targetUserIds.length || targetUserIds.length > 100 || targetUserIds.some((uid) => !safeId(uid) || (!replay && !db.prepare('SELECT id FROM users WHERE id=? AND disabled=0').get(uid))))) throw Object.assign(new Error('目标账号不存在或已停用'), { status: 400 });
    const targetUserId = audience === 'user' ? (targetUserIds.length === 1 ? targetUserIds[0] : null) : null;
    const ops = kind === 'gift' ? mailGiftOps(body?.ops) : [];
    if (kind === 'announcement' && Array.isArray(body?.ops) && body.ops.length) throw Object.assign(new Error('公告邮件不能带礼包附件'), { status: 400 });
    const expiresAt = body?.expiresAt === null || body?.expiresAt === undefined || body?.expiresAt === '' ? null : Number(body.expiresAt);
    if (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt < 1 || (!replay && (expiresAt <= Date.now() || expiresAt > Date.now() + 366 * 86400000)))) throw Object.assign(new Error('过期时间必须在现在到一年内'), { status: 400 });
    const idempotencyKey = String(body?.idempotencyKey || '').trim();
    if (!/^[A-Za-z0-9_-]{12,120}$/.test(idempotencyKey)) throw Object.assign(new Error('邮件请求缺少有效的幂等键'), { status: 400 });
    return { kind, title, body: content, audience, targetUserId, targetUserIds, ops, expiresAt, idempotencyKey };
  }

  function applyGiftOpsToSave(data, ops) {
    data = validateSave(data).data;
    const addQuantity = (current, amount, maximum = Number.MAX_SAFE_INTEGER) => {
      const next = current + amount;
      if (!Number.isSafeInteger(next) || next < current || next > maximum) throw Object.assign(new Error('这份礼包超过当前存档的数量容量，未发放任何物品'), { status: 409, code: 'SAVE_CAPACITY_EXCEEDED' });
      return next;
    };
    data.owned = [...new Set(data.owned)];
    for (const op of ops) {
      if (op.type === 'coins') data.coins = addQuantity(data.coins, op.amount);
      if (op.type === 'owned') data.owned = [...new Set([...data.owned, ...op.ids])];
      if (['crops', 'seeds', 'decor'].includes(op.type)) {
        data[op.type] = data[op.type] || {};
        for (const [key, amount] of Object.entries(op.items)) data[op.type][key] = addQuantity(data[op.type][key] || 0, amount);
      }
      if (['pantry', 'dishes'].includes(op.type)) {
        const inventory = ensureHomestead(data)[op.type];
        for (const [key, amount] of Object.entries(op.items)) inventory[key] = addQuantity(inventory[key] || 0, amount, 999999);
      }
    }
    data.savedAt = Date.now();
    return data;
  }

  // All mailbox counters describe currently available deliveries, independently
  // of a page/filter. Pending is a union: an unread, unclaimed gift counts once.
  const AVAILABLE_MAIL_SQL = "d.user_id=? AND m.status='published' AND m.published_at<=? AND (m.expires_at IS NULL OR m.expires_at>?)";
  function mailSummary(userId, now = Date.now()) {
    const row = db.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(d.read_at IS NULL),0) AS unread,
      COALESCE(SUM(m.kind='gift' AND d.claimed_at IS NULL),0) AS unclaimed,
      COALESCE(SUM(d.read_at IS NULL OR (m.kind='gift' AND d.claimed_at IS NULL)),0) AS pending
      FROM mail_deliveries d JOIN mail_messages m ON m.id=d.message_id
      WHERE ${AVAILABLE_MAIL_SQL}`).get(userId, now, now);
    const latest = db.prepare(`SELECT m.id,m.published_at FROM mail_deliveries d JOIN mail_messages m ON m.id=d.message_id
      WHERE ${AVAILABLE_MAIL_SQL} ORDER BY m.published_at DESC,m.id DESC LIMIT 1`).get(userId, now, now);
    // UUID lexical order is not arrival order. Include every effective delivery
    // at the newest timestamp so a later, smaller UUID in the same millisecond
    // still changes the notification marker. Avoid non-persistent SQLite rowid.
    const latestIds = latest ? db.prepare(`SELECT m.id FROM mail_deliveries d JOIN mail_messages m ON m.id=d.message_id
      WHERE ${AVAILABLE_MAIL_SQL} AND m.published_at=? ORDER BY m.id DESC`).all(userId, now, now, latest.published_at).map((mail) => mail.id) : [];
    return { unread: Number(row.unread), unclaimed: Number(row.unclaimed), pending: Number(row.pending),
      total: Number(row.total), latest: latest ? { id: latest.id, publishedAt: latest.published_at, ids: latestIds } : null };
  }

  function mailPageCursor(value, filter) {
    if (!value) return null;
    try {
      if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('format');
      const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
      if (cursor.v !== 1 || cursor.filter !== filter || !Number.isSafeInteger(cursor.publishedAt) || cursor.publishedAt < 0 || !safeId(cursor.id)) throw new Error('fields');
      return cursor;
    } catch {
      throw Object.assign(new Error('邮件分页位置无效，请刷新列表'), { status: 400, code: 'MAIL_CURSOR_INVALID' });
    }
  }

  function nextMailCursor(row, filter) {
    return Buffer.from(JSON.stringify({ v: 1, publishedAt: row.published_at, id: row.id, filter })).toString('base64url');
  }

  function mailMessageView(row) {
    return { id: row.id, kind: row.kind, title: row.title, body: row.body, ops: JSON.parse(row.ops_json),
      createdAt: row.created_at, publishedAt: row.published_at, expiresAt: row.expires_at, readAt: row.read_at, claimedAt: row.claimed_at };
  }

  // 核对时只读当前账号已提交的回执。即使新礼包刚到也不进入发奖事务。
  function checkedMailSave(userId, baseRevision) {
    const saved = db.prepare('SELECT revision,payload,checksum FROM saves WHERE user_id=?').get(userId);
    if (!saved) throw Object.assign(new Error('请先完成一次云存档同步，再领取邮件礼包'), { status: 409, code: 'SAVE_NOT_FOUND' });
    if (baseRevision !== saved.revision) throw Object.assign(new Error('领取前存档发生了变化，请重新同步后再试'), {
      status: 409, code: 'MAIL_REVISION_CONFLICT', currentRevision: saved.revision,
    });
    const data = readStoredSave(saved);
    try { validateSave(data); }
    catch { throw Object.assign(new Error('当前云存档损坏，无法发放礼包，请联系管理员'), { status: 409, code: 'SAVE_CORRUPTED' }); }
    return { revision: saved.revision, data };
  }

  function claimStatus(userId, key, messageId) {
    const found = messageId
      ? db.prepare('SELECT claim_result_json AS receipt FROM mail_deliveries WHERE user_id=? AND message_id=? AND claim_idempotency_key=? AND claimed_at IS NOT NULL').get(userId, messageId, key)
      : db.prepare('SELECT result_json AS receipt FROM mail_claim_batches WHERE user_id=? AND idempotency_key=?').get(userId, key);
    if (!found?.receipt) return { ok: true, recorded: false };
    const result = JSON.parse(found.receipt);
    return { ok: true, recorded: true, count: messageId ? 1 : result.count, revision: result.claim?.revision ?? result.revision };
  }

  async function handleRoute(req, res, pathnameOrUrl, urlOrHeaders, maybeHeaders) {
    const isUrlObj = pathnameOrUrl && typeof pathnameOrUrl === 'object';
    const url = isUrlObj ? pathnameOrUrl : (urlOrHeaders || new URL(req.url, 'http://localhost'));
    const pathname = isUrlObj ? pathnameOrUrl.pathname : String(pathnameOrUrl || url.pathname);
    const headers = (isUrlObj ? urlOrHeaders : maybeHeaders) || (originHeaders ? originHeaders(req) : {});

    if (pathname === '/api/admin/gift-catalog' && req.method === 'GET') {
      if (!requireAdmin(req, res, headers)) return true;
      send(res, 200, GIFT_CATALOG, headers); return true;
    }
    const templateRoute = pathname.match(/^\/api\/admin\/gift-templates\/([^/]+)$/);
    if (templateRoute && ['PUT', 'DELETE'].includes(req.method)) {
      if (!requireAdmin(req, res, headers)) return true;
      const id = decodeURIComponent(templateRoute[1]);
      if (req.method === 'DELETE' && url.searchParams.get('purge') === '1') {
        const row = db.prepare('SELECT id,name,active FROM gift_templates WHERE id=?').get(id);
        if (!row) { send(res, 404, { error: '礼包模板不存在' }, headers); return true; }
        db.prepare('DELETE FROM gift_templates WHERE id=?').run(id);
        recordAdminAudit('gift_template.delete', null, { templateId: id, name: row.name, wasActive: !!row.active }, req);
        send(res, 200, { ok: true, deletedId: id }, headers); return true;
      }
      const old = db.prepare('SELECT id FROM gift_templates WHERE id=? AND active=1').get(id);
      if (!old) { send(res, 404, { error: '礼包模板不存在' }, headers); return true; }
      if (req.method === 'DELETE') {
        db.prepare('UPDATE gift_templates SET active=0,updated_at=? WHERE id=?').run(Date.now(), id);
        recordAdminAudit('gift_template.archive', null, { templateId: id }, req);
        send(res, 200, { ok: true }, headers); return true;
      }
      const input = templateInput(await readBody(req));
      db.prepare('UPDATE gift_templates SET name=?,description=?,ops_json=?,updated_at=? WHERE id=?').run(input.name, input.description, JSON.stringify(input.ops), Date.now(), id);
      recordAdminAudit('gift_template.update', null, { templateId: id, name: input.name, ops: input.ops }, req);
      send(res, 200, { ok: true, template: { id, ...input } }, headers); return true;
    }
    if (pathname === '/api/admin/gift-templates' && req.method === 'POST') {
      if (!requireAdmin(req, res, headers)) return true;
      const input = templateInput(await readBody(req));
      const now = Date.now(); const id = randomUUID();
      db.prepare('INSERT INTO gift_templates (id,name,description,ops_json,active,created_at,updated_at) VALUES (?,?,?,?,1,?,?)').run(id, input.name, input.description, JSON.stringify(input.ops), now, now);
      recordAdminAudit('gift_template.create', null, { templateId: id, name: input.name, ops: input.ops }, req);
      send(res, 201, { ok: true, template: { id, ...input, createdAt: now, updatedAt: now } }, headers); return true;
    }
    if (pathname === '/api/admin/mail' && req.method === 'POST') {
      if (!requireAdmin(req, res, headers)) return true;
      if (limited(`admin-mail:${clientIp(req)}`, 20, 60000)) { send(res, 429, { error: '发信操作太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      const input = mailInput(body, true);
      const previous = db.prepare('SELECT id,kind,title,body,ops_json,audience,target_user_id,expires_at,created_at FROM mail_messages WHERE idempotency_key=?').get(input.idempotencyKey);
      if (previous) {
        const matches = previous.kind === input.kind && previous.title === input.title && previous.body === input.body && previous.audience === input.audience
          && previous.target_user_id === input.targetUserId && previous.expires_at === input.expiresAt
          && (input.audience !== 'user' || input.targetUserIds.length <= 1 || JSON.stringify(db.prepare('SELECT user_id FROM mail_deliveries WHERE message_id=? ORDER BY user_id ASC').all(previous.id).map((r) => r.user_id)) === JSON.stringify([...input.targetUserIds].sort()))
          && JSON.stringify(normalizedGiftOps(JSON.parse(previous.ops_json))) === JSON.stringify(normalizedGiftOps(input.ops));
        if (!matches) { send(res, 409, { error: '这个请求编号已用于不同内容或收件人的邮件，请勿重复使用', code: 'IDEMPOTENCY_CONFLICT' }, headers); return true; }
        const recipientCount = Number(db.prepare('SELECT COUNT(*) AS n FROM mail_deliveries WHERE message_id=?').get(previous.id).n);
        send(res, 200, { ok: true, idempotent: true, message: { id: previous.id, ...input, createdAt: previous.created_at, recipientCount } }, headers); return true;
      }
      mailInput(body);
      const now = Date.now(); const id = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO mail_messages (id,kind,title,body,ops_json,audience,target_user_id,status,idempotency_key,created_by,created_at,published_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(id, input.kind, input.title, input.body, JSON.stringify(input.ops), input.audience, input.targetUserId, 'published', input.idempotencyKey, 'admin', now, now, input.expiresAt);
        if (input.audience === 'all') db.prepare('INSERT INTO mail_deliveries (message_id,user_id,created_at) SELECT ?,id,? FROM users WHERE disabled=0').run(id, now);
        else { const stmt = db.prepare('INSERT INTO mail_deliveries (message_id,user_id,created_at) VALUES (?,?,?)'); for (const uid of input.targetUserIds) stmt.run(id, uid, now); }
        recordAdminAudit('mail.publish', input.targetUserId, { messageId: id, kind: input.kind, title: input.title, audience: input.audience, ...(input.targetUserIds.length > 1 ? { targetUserIds: input.targetUserIds } : {}), ops: input.ops, expiresAt: input.expiresAt }, req);
        db.exec('COMMIT');
      } catch (error) { try { db.exec('ROLLBACK'); } catch { /* preserve original error */ } throw error; }
      send(res, 201, { ok: true, message: { id, ...input, createdAt: now, recipientCount: Number(db.prepare('SELECT COUNT(*) AS n FROM mail_deliveries WHERE message_id=?').get(id).n) } }, headers); return true;
    }
    const giftAccount = pathname.match(/^\/api\/admin\/accounts\/([^/]+)\/gift$/);
    if (giftAccount && req.method === 'POST') {
      if (!requireAdmin(req, res, headers)) return true;
      if (limited(`admin-gift:${clientIp(req)}`, 30, 60000)) { send(res, 429, { error: '礼包操作太频繁，请稍后再试' }, headers); return true; }
      const id = decodeURIComponent(giftAccount[1]);
      const row = db.prepare('SELECT id,username,created_at,disabled FROM users WHERE id=?').get(id);
      if (!row) { send(res, 404, { error: '账号不存在' }, headers); return true; }
      const body = await readBody(req);
      const ops = mailGiftOps(body.ops);
      const idempotencyKey = String(body.idempotencyKey || '').trim();
      if (!/^[A-Za-z0-9_-]{12,120}$/.test(idempotencyKey)) { send(res, 400, { error: '礼包请求缺少有效的幂等键', code: 'IDEMPOTENCY_KEY_REQUIRED' }, headers); return true; }
      const previousGift = db.prepare('SELECT id,user_id,items_json,before_revision,after_revision,status,created_at FROM gift_grants WHERE idempotency_key=?').get(idempotencyKey);
      if (previousGift) {
        if (previousGift.user_id !== id || JSON.stringify(normalizedGiftOps(JSON.parse(previousGift.items_json))) !== JSON.stringify(normalizedGiftOps(ops))) { send(res, 409, { error: '这个请求编号已用于不同账号或礼包，请勿重复使用', code: 'IDEMPOTENCY_CONFLICT' }, headers); return true; }
        send(res, 200, { ok: true, idempotent: true, gift: { id: previousGift.id, ops: JSON.parse(previousGift.items_json), beforeRevision: previousGift.before_revision, revision: previousGift.after_revision, status: previousGift.status, issuedAt: previousGift.created_at } }, headers); return true;
      }
      if (row.disabled) { send(res, 409, { error: '账号已停用，请恢复账号后再发放礼包', code: 'ACCOUNT_DISABLED' }, headers); return true; }
      const old = db.prepare('SELECT revision,payload,payload_bytes,checksum,client_updated_at,server_updated_at FROM saves WHERE user_id=?').get(id);
      if (!old) { send(res, 404, { error: '该账号还没有云存档，无法发放礼包', code: 'SAVE_NOT_FOUND' }, headers); return true; }
      if (!Number.isSafeInteger(body.baseRevision) || body.baseRevision < 0) { send(res, 400, { error: '发放前需要有效的存档版本，请刷新详情', code: 'SAVE_REVISION_REQUIRED' }, headers); return true; }
      if (body.baseRevision !== old.revision) { send(res, 409, { error: '存档在查看后发生了变化，请刷新详情后再发放', code: 'SAVE_REVISION_CONFLICT', currentRevision: old.revision }, headers); return true; }
      const parsedOld = readStoredSave(old);
      const data = applyGiftOpsToSave(parsedOld, ops);
      const checked = validateSave(data);
      const now = Date.now();
      const giftId = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        const current = db.prepare('SELECT revision,payload,checksum FROM saves WHERE user_id=?').get(id);
        if (!current || current.revision !== old.revision || current.payload !== old.payload || current.checksum !== old.checksum) {
          db.exec('ROLLBACK');
          send(res, 409, { error: '存档在查看后发生了变化，请刷新详情后再发放', code: 'SAVE_REVISION_CONFLICT', currentRevision: current?.revision || 0 }, headers); return true;
        }
        db.prepare('UPDATE saves SET revision=?,payload=?,payload_bytes=?,checksum=?,client_updated_at=?,server_updated_at=? WHERE user_id=?')
          .run(old.revision + 1, checked.text, checked.bytes, checked.checksum, now, now, id);
        db.prepare('INSERT INTO gift_grants (id,user_id,idempotency_key,items_json,operator,before_revision,after_revision,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(giftId, id, idempotencyKey, JSON.stringify(ops), 'admin-token', old.revision, old.revision + 1, 'applied', now);
        recordAdminAudit('gift.issue', id, { username: row.username, baseRevision: old.revision, revision: old.revision + 1, ops }, req);
        db.exec('COMMIT');
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch { /* 保持原始错误 */ }
        throw error;
      }
      const updated = db.prepare('SELECT revision,payload,payload_bytes,checksum,client_updated_at,server_updated_at FROM saves WHERE user_id=?').get(id);
      send(res, 200, { ok: true, account: adminUserView(row, updated), gift: { id: giftId, revision: updated.revision, ops, issuedAt: now }, save: adminSaveSummary(updated) }, headers); return true;
    }
    if (pathname === '/api/mail' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      if (limited(`mail-list:${user.id}`, 60, 60000)) { send(res, 429, { error: '邮件请求太频繁，请稍后再试' }, headers); return true; }
      const now = Date.now(); const limit = Math.max(1, Math.min(50, Math.trunc(Number(url.searchParams.get('limit') || 30) || 30)));
      const filter = url.searchParams.get('filter') || 'all';
      if (!['all', 'unclaimed'].includes(filter)) { send(res, 400, { error: '不支持的邮件筛选', code: 'MAIL_FILTER_INVALID' }, headers); return true; }
      const cursor = mailPageCursor(url.searchParams.get('cursor'), filter);
      const params = [user.id, now, now];
      if (cursor) params.push(cursor.publishedAt, cursor.publishedAt, cursor.id);
      params.push(limit + 1);
      const rows = db.prepare(`SELECT m.id,m.kind,m.title,m.body,m.ops_json,m.created_at,m.published_at,m.expires_at,d.read_at,d.claimed_at
        FROM mail_deliveries d JOIN mail_messages m ON m.id=d.message_id
        WHERE ${AVAILABLE_MAIL_SQL}
        ${filter === 'unclaimed' ? "AND m.kind='gift' AND d.claimed_at IS NULL" : ''}
        ${cursor ? 'AND (m.published_at<? OR (m.published_at=? AND m.id<?))' : ''}
        ORDER BY m.published_at DESC,m.id DESC LIMIT ?`).all(...params);
      const hasMore = rows.length > limit; const page = rows.slice(0, limit);
      send(res, 200, { ...mailSummary(user.id, now), messages: page.map(mailMessageView),
        nextCursor: hasMore ? nextMailCursor(page[page.length - 1], filter) : null }, headers); return true;
    }
    if (['/api/mail/summary', '/api/mail/unread-count'].includes(pathname) && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      send(res, 200, mailSummary(user.id), headers); return true;
    }
    if (pathname === '/api/mail/claim-status' && req.method === 'POST') {
      const user = requireUser(req, res, headers); if (!user) return true;
      const body = await readBody(req);
      const key = body?.idempotencyKey, messageId = body?.messageId ?? '';
      if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{12,120}$/.test(key) ||
          typeof messageId !== 'string' || (messageId && !safeId(messageId))) {
        send(res, 400, { error: '领取记录标识无效' }, headers); return true;
      }
      send(res, 200, claimStatus(user.id, key, messageId), headers); return true;
    }
    if (pathname === '/api/mail/claim-all' && req.method === 'POST') {
      const user = requireUser(req, res, headers); if (!user) return true;
      const body = await readBody(req); const idempotencyKey = String(body?.idempotencyKey || '').trim();
      if (!/^[A-Za-z0-9_-]{12,120}$/.test(idempotencyKey)) { send(res, 400, { error: '领取请求缺少有效的幂等键' }, headers); return true; }
      db.exec('BEGIN IMMEDIATE');
      try {
        // Replay precedes entitlement, revision and mail availability checks.
        // A completed (including empty) batch is immutable, even after revoke.
        const previous = db.prepare('SELECT result_json FROM mail_claim_batches WHERE user_id=? AND idempotency_key=?').get(user.id, idempotencyKey);
        if (previous) { db.exec('COMMIT'); send(res, 200, { ...JSON.parse(previous.result_json), idempotent: true }, headers); return true; }
        if (db.prepare('SELECT 1 FROM mail_deliveries WHERE user_id=? AND claim_idempotency_key=?').get(user.id, idempotencyKey)) {
          throw Object.assign(new Error('这个请求编号已用于单封邮件'), { status: 409, code: 'IDEMPOTENCY_CONFLICT' });
        }
        if (!Number.isSafeInteger(body.baseRevision) || body.baseRevision < 0) {
          throw Object.assign(new Error('领取前请先同步存档并提供有效版本'), { status: 400, code: 'MAIL_REVISION_REQUIRED' });
        }
        if (!hasEntitlement(user.id, 'cloud_sync')) throw Object.assign(new Error('领取邮件礼包需要云存档权益'), { status: 403, code: 'CLOUD_SYNC_REQUIRED' });
        const old = checkedMailSave(user.id, body.baseRevision);
        let data = old.data;
        const now = Date.now();
        const available = db.prepare(`SELECT m.id,m.ops_json FROM mail_deliveries d JOIN mail_messages m ON m.id=d.message_id
          WHERE ${AVAILABLE_MAIL_SQL} AND m.kind='gift' AND d.claimed_at IS NULL
          ORDER BY m.published_at DESC,m.id DESC LIMIT 101`).all(user.id, now, now);
        const messages = available.slice(0, 100).map((row) => ({ id: row.id, ops: mailGiftOps(JSON.parse(row.ops_json)) }));
        for (const message of messages) data = applyGiftOpsToSave(data, message.ops);
        const revision = old.revision + (messages.length ? 1 : 0);
        if (messages.length) {
          const checked = validateSave(data);
          const changed = db.prepare('UPDATE saves SET revision=?,payload=?,payload_bytes=?,checksum=?,client_updated_at=?,server_updated_at=? WHERE user_id=? AND revision=?')
            .run(revision, checked.text, checked.bytes, checked.checksum, now, now, user.id, old.revision);
          if (Number(changed.changes) !== 1) throw Object.assign(new Error('领取前存档发生了变化，请重新同步后再试'), { status: 409, code: 'MAIL_REVISION_CONFLICT' });
          const save = adminSaveSummary({ revision, payload: checked.text, payload_bytes: checked.bytes, checksum: checked.checksum, client_updated_at: now, server_updated_at: now });
          for (const message of messages) {
            db.prepare('INSERT INTO gift_grants (id,user_id,idempotency_key,items_json,operator,before_revision,after_revision,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
              .run(randomUUID(), user.id, `mail:${message.id}:${user.id}`, JSON.stringify(message.ops), 'mail', old.revision, revision, 'applied', now);
            // Individual retry remains compatible with old clients. The colon
            // namespace cannot collide with valid client-supplied claim keys.
            const receipt = { ok: true, claim: { messageId: message.id, revision, ops: message.ops, claimedAt: now }, save };
            const updated = db.prepare('UPDATE mail_deliveries SET read_at=COALESCE(read_at,?),claimed_at=?,claim_idempotency_key=?,claim_result_json=? WHERE message_id=? AND user_id=? AND claimed_at IS NULL')
              .run(now, now, `batch:${idempotencyKey}:${message.id}`, JSON.stringify(receipt), message.id, user.id);
            if (Number(updated.changes) !== 1) throw Object.assign(new Error('邮件领取状态发生变化，请刷新后重试'), { status: 409, code: 'MAIL_CLAIM_CONFLICT' });
          }
          recordAdminAudit('mail.claim-all', user.id, { messageIds: messages.map((message) => message.id), beforeRevision: old.revision, revision }, req);
        }
        const result = { ok: true, count: messages.length, messageIds: messages.map((message) => message.id), claimedAt: now, revision, hasMore: available.length > 100 };
        db.prepare('INSERT INTO mail_claim_batches(user_id,idempotency_key,result_json,created_at) VALUES (?,?,?,?)').run(user.id, idempotencyKey, JSON.stringify(result), now);
        db.exec('COMMIT'); send(res, 200, result, headers); return true;
      } catch (error) { try { db.exec('ROLLBACK'); } catch { /* preserve original error */ } throw error; }
    }
    const mailRoute = pathname.match(/^\/api\/mail\/([^/]+)\/(read|claim)$/);
    if (mailRoute && req.method === 'POST') {
      const user = requireUser(req, res, headers); if (!user) return true;
      const messageId = decodeURIComponent(mailRoute[1]); const action = mailRoute[2]; const now = Date.now();
      const row = db.prepare(`SELECT m.id,m.kind,m.title,m.body,m.ops_json,m.status,m.published_at,m.expires_at,d.read_at,d.claimed_at,d.claim_result_json
        FROM mail_messages m JOIN mail_deliveries d ON d.message_id=m.id AND d.user_id=? WHERE m.id=?`).get(user.id, messageId);
      if (!row || row.published_at > now) { send(res, 404, { error: '邮件不存在' }, headers); return true; }
      // 已领取的重试返回原回执，即使邮件后来到期或撤回；不会再修改存档。
      if (action === 'claim' && row.claimed_at && row.claim_result_json) {
        const body = await readBody(req); const key = String(body?.idempotencyKey || '').trim();
        if (!/^[A-Za-z0-9_-]{12,120}$/.test(key)) { send(res, 400, { error: '领取请求缺少有效的幂等键' }, headers); return true; }
        if (db.prepare('SELECT 1 FROM mail_claim_batches WHERE user_id=? AND idempotency_key=?').get(user.id, key)) { send(res, 409, { error: '这个请求编号已用于批量领取', code: 'IDEMPOTENCY_CONFLICT' }, headers); return true; }
        const used = db.prepare('SELECT message_id FROM mail_deliveries WHERE user_id=? AND claim_idempotency_key=?').get(user.id, key);
        if (used && used.message_id !== messageId) { send(res, 409, { error: '这个请求编号已用于另一封邮件', code: 'IDEMPOTENCY_CONFLICT' }, headers); return true; }
        send(res, 200, { ...JSON.parse(row.claim_result_json), idempotent: true }, headers); return true;
      }
      if (row.status !== 'published') { send(res, row.status === 'revoked' ? 410 : 404, { error: row.status === 'revoked' ? '邮件已被撤回' : '邮件不存在', ...(row.status === 'revoked' ? { code: 'MAIL_REVOKED' } : {}) }, headers); return true; }
      if (row.expires_at !== null && row.expires_at <= now) { send(res, 410, { error: '邮件已过期', code: 'MAIL_EXPIRED' }, headers); return true; }
      if (action === 'read') {
        db.prepare('UPDATE mail_deliveries SET read_at=COALESCE(read_at,?) WHERE message_id=? AND user_id=?').run(now, messageId, user.id);
        send(res, 200, { ok: true, readAt: row.read_at || now }, headers); return true;
      }
      if (row.kind !== 'gift') { send(res, 400, { error: '公告邮件没有礼包可领取', code: 'MAIL_NOT_GIFT' }, headers); return true; }
      if (!hasEntitlement(user.id, 'cloud_sync')) { send(res, 403, { error: '领取邮件礼包需要云存档权益', code: 'CLOUD_SYNC_REQUIRED' }, headers); return true; }
      const body = await readBody(req); const idempotencyKey = String(body?.idempotencyKey || '').trim();
      if (!/^[A-Za-z0-9_-]{12,120}$/.test(idempotencyKey)) { send(res, 400, { error: '领取请求缺少有效的幂等键' }, headers); return true; }
      if (db.prepare('SELECT 1 FROM mail_claim_batches WHERE user_id=? AND idempotency_key=?').get(user.id, idempotencyKey)) { send(res, 409, { error: '这个请求编号已用于批量领取', code: 'IDEMPOTENCY_CONFLICT' }, headers); return true; }
      const usedClaimKey = db.prepare('SELECT message_id FROM mail_deliveries WHERE user_id=? AND claim_idempotency_key=?').get(user.id, idempotencyKey);
      if (usedClaimKey && usedClaimKey.message_id !== messageId) { send(res, 409, { error: '这个请求编号已用于另一封邮件', code: 'IDEMPOTENCY_CONFLICT' }, headers); return true; }
      const ops = mailGiftOps(JSON.parse(row.ops_json)); const giftGrantId = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        const fresh = db.prepare('SELECT claimed_at,claim_result_json FROM mail_deliveries WHERE message_id=? AND user_id=?').get(messageId, user.id);
        if (fresh?.claimed_at && fresh.claim_result_json) { db.exec('COMMIT'); send(res, 200, { ...JSON.parse(fresh.claim_result_json), idempotent: true }, headers); return true; }
        const available = db.prepare("SELECT 1 FROM mail_messages WHERE id=? AND status='published' AND published_at<=? AND (expires_at IS NULL OR expires_at>?)").get(messageId, Date.now(), Date.now());
        if (!available) { db.exec('ROLLBACK'); send(res, 410, { error: '邮件已到期或被撤回，请刷新邮件列表', code: 'MAIL_UNAVAILABLE' }, headers); return true; }
        if (!Number.isSafeInteger(body.baseRevision) || body.baseRevision < 0) {
          db.exec('ROLLBACK');
          send(res, 400, { error: '领取前需要有效的存档版本，请重新同步', code: 'SAVE_REVISION_REQUIRED' }, headers); return true;
        }
        const latest = checkedMailSave(user.id, body.baseRevision);
        const latestData = applyGiftOpsToSave(latest.data, ops);
        const latestChecked = validateSave(latestData);
        const revision = latest.revision + 1;
        db.prepare('UPDATE saves SET revision=?,payload=?,payload_bytes=?,checksum=?,client_updated_at=?,server_updated_at=? WHERE user_id=?').run(revision, latestChecked.text, latestChecked.bytes, latestChecked.checksum, now, now, user.id);
        db.prepare('INSERT INTO gift_grants (id,user_id,idempotency_key,items_json,operator,before_revision,after_revision,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(giftGrantId, user.id, `mail:${messageId}:${user.id}`, JSON.stringify(ops), 'mail', latest.revision, revision, 'applied', now);
        const result = { ok: true, claim: { messageId, revision, ops, claimedAt: now }, save: adminSaveSummary({ revision, payload: latestChecked.text, payload_bytes: latestChecked.bytes, checksum: latestChecked.checksum, client_updated_at: now, server_updated_at: now }) };
        db.prepare('UPDATE mail_deliveries SET read_at=COALESCE(read_at,?),claimed_at=?,claim_idempotency_key=?,claim_result_json=? WHERE message_id=? AND user_id=? AND claimed_at IS NULL').run(now, now, idempotencyKey, JSON.stringify(result), messageId, user.id);
        recordAdminAudit('mail.claim', user.id, { messageId, revision, ops }, req);
        db.exec('COMMIT');
        send(res, 200, result, headers); return true;
      } catch (error) { try { db.exec('ROLLBACK'); } catch { /* preserve original error */ } throw error; }
    }
    return false;
  }

  return {
    handleRoute,
    handle: handleRoute,
    safeId,
    giftOps,
    mailGiftOps,
    textField,
    templateInput,
    normalizedGiftOps,
    mailInput,
    applyGiftOpsToSave,
    AVAILABLE_MAIL_SQL,
    mailSummary,
    mailPageCursor,
    nextMailCursor,
    mailMessageView,
  };
}

module.exports = { createMailAndGiftModule };
