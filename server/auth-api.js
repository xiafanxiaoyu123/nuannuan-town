// 暖暖小镇账号与云存档 API。
// 依赖 Node 24+ 的 node:sqlite 和同步纯数据 ESM 加载，无需原生数据库模块。
// 生产环境请通过 HTTPS 反向代理访问，并将 COOKIE_SECURE=1。
const { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { createMailAndGiftModule } = require('./mail-gift-routes');
const createBilling = require('./billing');
const createAdminWorkbench = require('./admin-workbench');
const { createSupportModule } = require('./support-records');
const { createRedeemModule } = require('./redeem-codes');
const { createDyeRooms } = require('./dye-rooms');
const { createShopRooms } = require('./shop-rooms');
const { createDyeResults } = require('./dye-results');
const { createFriendsModule } = require('./friends');
const { validateCloudSave, readStoredSave } = require('./save-contract');
const { createRequestSecurity, createLoginFailureLimiter, sessionToken } = require('./request-security');
const { genUserSig } = require('./rtc-usersig');
const requestSecurity = createRequestSecurity(process.env);
const loginFailures = createLoginFailureLimiter();
const { clientIp, originHeaders } = requestSecurity;
const ADMIN_CAPABILITIES = ['accounts.read', 'accounts.write', 'sessions.read', 'sessions.revoke', 'entitlements.write', 'saves.read', 'gifts.write', 'gift_templates.write', 'mail.write', 'mail.read', 'mail.revoke', 'audit.read', 'service_settings.read', 'service_settings.write'];

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DB_PATH = path.resolve(process.env.AUTH_DB || path.join(DATA_DIR, 'accounts.sqlite'));
const SESSION_DAYS = Math.max(1, Number(process.env.SESSION_DAYS || 30));
const MAX_SAVE_BYTES = 2 * 1024 * 1024;
// CORS allowlist for browser clients. Keep APP_ORIGIN as a backwards-compatible
// single-origin fallback, while APP_ORIGINS accepts a comma-separated list for
// the public site plus explicitly approved test/mobile mirrors. Never use `*`
// here because account requests carry cookies.
const COOKIE_SECURE = process.env.COOKIE_SECURE === '1';
// Android Capacitor 页面使用 https://localhost，请求公网 API 时属于跨站
// fetch；Secure 生产会话必须允许带凭据跨站发送，否则 APK 注册后下一次
// /api/auth/me 会看不到刚写入的 HttpOnly 会话。开发机 HTTP 仍使用 Lax，
// 避免浏览器拒收 SameSite=None 且没有 Secure 的 Cookie。
const COOKIE_SAMESITE = COOKIE_SECURE ? 'None' : 'Lax';
// 测试授权只用于本地验收，不连接任何支付平台。生产环境应保持关闭，
// 并且不要把 TEST_AUTH_ADMIN_TOKEN 暴露给浏览器或客户端。
const TEST_AUTH_ENABLED = process.env.TEST_AUTH_ENABLED === '1';
const TEST_AUTH_ADMIN_TOKEN = String(process.env.TEST_AUTH_ADMIN_TOKEN || '');
const TEST_FEATURES = new Set(['cloud_sync', 'auto_update']);
// 首次配置默认统一免费；管理台保存后以数据库为准，重启不覆盖运营选择。
// 限免与支付开通分离，管理台关闭限免时会持续暂停下单。
const DEFAULT_FREE_ENTITLEMENTS = process.env.PUBLIC_FREE_ENTITLEMENTS !== '0';
// 管理台使用独立的服务端令牌，不复用测试授权令牌，也不把令牌写进静态页面。
// 生产环境通过 systemd EnvironmentFile 注入 ADMIN_API_TOKEN；未配置时管理台保持关闭。
const ADMIN_API_TOKEN = String(process.env.ADMIN_API_TOKEN || '').trim();
const ADMIN_PUBLIC_ORIGIN = String(process.env.ADMIN_PUBLIC_ORIGIN || 'http://127.0.0.1:5173').trim().replace(/\/$/, '');
const ADMIN_SESSION_DAYS = Math.max(1, Number(process.env.ADMIN_SESSION_DAYS || 30));
const ADMIN_LAUNCH_SECONDS = Math.max(30, Math.min(300, Number(process.env.ADMIN_LAUNCH_SECONDS || 90)));
const ADMIN_COOKIE_SECURE = COOKIE_SECURE;
const ADMIN_COOKIE_NAME = ADMIN_COOKIE_SECURE ? '__Host-nikki-admin' : 'nikki-admin';
const db = (() => {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const value = new DatabaseSync(DB_PATH);
  value.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      disabled INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_token_idx ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS sessions_user_expiry_idx ON sessions(user_id, expires_at);
    CREATE TABLE IF NOT EXISTS entitlements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      feature TEXT NOT NULL,
      valid_from INTEGER NOT NULL,
      valid_until INTEGER,
      source TEXT NOT NULL DEFAULT 'test',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (user_id, feature, source)
    );
    CREATE INDEX IF NOT EXISTS entitlements_user_idx ON entitlements(user_id, valid_from, valid_until);
    CREATE TABLE IF NOT EXISTS billing_orders (
      id TEXT PRIMARY KEY,
      out_trade_no TEXT NOT NULL UNIQUE,
      client_request_id TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sku TEXT NOT NULL,
      description TEXT NOT NULL,
      amount_fen INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      status TEXT NOT NULL DEFAULT 'PENDING',
      code_url TEXT,
      transaction_id TEXT,
      trade_state TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      paid_at INTEGER,
      refunded_at INTEGER,
      last_error TEXT
    );
    CREATE INDEX IF NOT EXISTS billing_orders_user_idx ON billing_orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS billing_orders_status_idx ON billing_orders(status, expires_at);
    CREATE TABLE IF NOT EXISTS billing_events (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL UNIQUE,
      out_trade_no TEXT,
      transaction_id TEXT,
      event_type TEXT NOT NULL,
      body_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS billing_events_order_idx ON billing_events(out_trade_no, created_at DESC);
    CREATE TABLE IF NOT EXISTS saves (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL DEFAULT 1,
      payload TEXT NOT NULL,
      payload_bytes INTEGER NOT NULL,
      checksum TEXT NOT NULL,
      client_updated_at INTEGER,
      server_updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_audit (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      target_user_id TEXT,
      detail TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      ip TEXT
    );
    CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON admin_audit(created_at DESC);
    CREATE TABLE IF NOT EXISTS service_settings (
      id INTEGER PRIMARY KEY CHECK (id=1),
      free_entitlements INTEGER NOT NULL CHECK (free_entitlements IN (0,1)),
      checkout_paused INTEGER NOT NULL DEFAULT 1 CHECK (checkout_paused IN (0,1)),
      revision INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      free_since INTEGER
    );
    CREATE TABLE IF NOT EXISTS gift_grants (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL UNIQUE,
      items_json TEXT NOT NULL,
      operator TEXT NOT NULL,
      before_revision INTEGER NOT NULL,
      after_revision INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS gift_grants_user_idx ON gift_grants(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      admin_token_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS admin_sessions_expiry_idx ON admin_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS admin_launch_tickets (
      id TEXT PRIMARY KEY,
      ticket_hash TEXT NOT NULL UNIQUE,
      admin_token_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS admin_launch_tickets_expiry_idx ON admin_launch_tickets(expires_at);
    CREATE TABLE IF NOT EXISTS gift_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      ops_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS gift_templates_active_idx ON gift_templates(active, updated_at DESC);
    CREATE TABLE IF NOT EXISTS mail_messages (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      ops_json TEXT NOT NULL DEFAULT '[]',
      audience TEXT NOT NULL,
      target_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'published',
      idempotency_key TEXT NOT NULL UNIQUE,
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      published_at INTEGER NOT NULL,
      expires_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS mail_messages_publish_idx ON mail_messages(status, published_at DESC, expires_at);
    CREATE INDEX IF NOT EXISTS mail_messages_target_idx ON mail_messages(target_user_id, published_at DESC);
    CREATE TABLE IF NOT EXISTS mail_deliveries (
      message_id TEXT NOT NULL REFERENCES mail_messages(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      read_at INTEGER,
      claimed_at INTEGER,
      claim_idempotency_key TEXT,
      claim_result_json TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(message_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS mail_deliveries_user_idx ON mail_deliveries(user_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS mail_delivery_claim_key_idx ON mail_deliveries(user_id, claim_idempotency_key) WHERE claim_idempotency_key IS NOT NULL;
    -- Batch receipts are independent of mail availability and individual claims.
    -- Keep even empty receipts so a retry cannot collect newly delivered gifts.
    CREATE TABLE IF NOT EXISTS mail_claim_batches (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY(user_id, idempotency_key)
    );
    CREATE INDEX IF NOT EXISTS mail_messages_page_idx ON mail_messages(status, published_at DESC, id DESC);
  `);
  // 兼容已有数据库；活动历史独立于可撤销的登录会话保存。
  const userColumns = new Set(value.prepare('PRAGMA table_info(users)').all().map((row) => row.name));
  if (!userColumns.has('note')) value.exec("ALTER TABLE users ADD COLUMN note TEXT NOT NULL DEFAULT ''");
  if (!userColumns.has('admin_revision')) value.exec('ALTER TABLE users ADD COLUMN admin_revision INTEGER NOT NULL DEFAULT 0');
  if (!userColumns.has('last_seen')) value.exec('ALTER TABLE users ADD COLUMN last_seen INTEGER');
  const mailColumns = new Set(value.prepare('PRAGMA table_info(mail_messages)').all().map((row) => row.name));
  if (!mailColumns.has('revoked_at')) value.exec('ALTER TABLE mail_messages ADD COLUMN revoked_at INTEGER');
  if (!mailColumns.has('revoke_reason')) value.exec("ALTER TABLE mail_messages ADD COLUMN revoke_reason TEXT NOT NULL DEFAULT ''");
  const serviceColumns = new Set(value.prepare('PRAGMA table_info(service_settings)').all().map((row) => row.name));
  if (!serviceColumns.has('free_since')) {
    value.exec('ALTER TABLE service_settings ADD COLUMN free_since INTEGER');
    value.exec('UPDATE service_settings SET free_since=updated_at WHERE free_entitlements=1 AND free_since IS NULL');
  }
  value.exec(`CREATE INDEX IF NOT EXISTS sessions_user_activity_idx ON sessions(user_id,last_seen);
    CREATE INDEX IF NOT EXISTS users_last_seen_idx ON users(last_seen);
    CREATE INDEX IF NOT EXISTS admin_audit_target_idx ON admin_audit(target_user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS admin_audit_action_idx ON admin_audit(action, created_at DESC);
    CREATE INDEX IF NOT EXISTS mail_deliveries_message_idx ON mail_deliveries(message_id, read_at, claimed_at);
    UPDATE users SET last_seen=(SELECT MAX(s.last_seen) FROM sessions s WHERE s.user_id=users.id)
      WHERE EXISTS (SELECT 1 FROM sessions s WHERE s.user_id=users.id AND (users.last_seen IS NULL OR s.last_seen>users.last_seen));`);
  return value;
})();

const limiter = new Map();
let nextLimiterSweep = 0;
function limited(key, max, windowMs) {
  const now = Date.now();
  if (now >= nextLimiterSweep) {
    for (const [oldKey, hit] of limiter) if (now >= hit.expiresAt) limiter.delete(oldKey);
    nextLimiterSweep = now + 30000;
  }
  const hit = limiter.get(key);
  if (!hit || now - hit.start >= windowMs) {
    // Refuse new identities under sustained flooding instead of forgetting live limits.
    if (!hit && limiter.size >= 20000) return true;
    limiter.set(key, { start: now, count: 1, expiresAt: now + windowMs });
    return false;
  }
  hit.count += 1;
  return hit.count > max;
}

function send(res, status, body, headers = {}) {
  const text = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(text);
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* malformed cookie is ignored */ }
    }
  }
  return out;
}

function tokenHash(token) { return createHash('sha256').update(token).digest('hex'); }
function passwordHash(password, salt) { return scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 }).toString('base64url'); }
function userView(row) { return { id: row.id, username: row.username, createdAt: row.created_at }; }

function sameSecret(actual, expected) {
  if (!expected || typeof actual !== 'string') return false;
  const a = Buffer.from(actual), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function testAdmin(req) {
  if (!TEST_AUTH_ENABLED || !TEST_AUTH_ADMIN_TOKEN) return false;
  const value = String(req.headers['x-test-admin-token'] || req.headers['x-admin-token'] || '');
  return sameSecret(value, TEST_AUTH_ADMIN_TOKEN);
}

function adminToken(req) {
  const header = String(req.headers['x-admin-token'] || req.headers['x-admin-api-token'] || '');
  if (header) return header;
  return String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
}

function adminAuth(req) {
  return !!ADMIN_API_TOKEN && sameSecret(adminToken(req), ADMIN_API_TOKEN);
}

function adminTokenDigest() { return tokenHash(ADMIN_API_TOKEN); }
function adminCookie(req) { return parseCookies(req)[ADMIN_COOKIE_NAME] || ''; }
function adminSessionCookie(token) {
  const secure = ADMIN_COOKIE_SECURE ? '; Secure' : '';
  return `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${ADMIN_SESSION_DAYS * 86400}; HttpOnly; SameSite=Strict${secure}`;
}
function clearAdminSessionCookie() {
  const secure = ADMIN_COOKIE_SECURE ? '; Secure' : '';
  return `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure}`;
}
function adminSessionAuth(req) {
  const value = adminCookie(req);
  if (!value || !ADMIN_API_TOKEN) return false;
  const now = Date.now();
  const row = db.prepare('SELECT id FROM admin_sessions WHERE token_hash=? AND admin_token_hash=? AND expires_at>?').get(tokenHash(value), adminTokenDigest(), now);
  if (!row) return false;
  db.prepare('UPDATE admin_sessions SET last_seen=? WHERE id=?').run(now, row.id);
  return true;
}

function requireAdmin(req, res, headers) {
  if (!ADMIN_API_TOKEN) {
    send(res, 503, { error: '管理台尚未配置管理员令牌', code: 'ADMIN_NOT_CONFIGURED' }, headers);
    return false;
  }
  if (adminCookie(req)) {
    const origin = String(req.headers.origin || '');
    if (origin && origin !== ADMIN_PUBLIC_ORIGIN) {
      send(res, 403, { error: '管理员会话不接受跨来源请求', code: 'ADMIN_ORIGIN_REQUIRED' });
      return false;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD' && (origin !== ADMIN_PUBLIC_ORIGIN || !String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json'))) {
      send(res, 403, { error: '管理员写操作必须来自线上管理台', code: 'ADMIN_CSRF_BLOCKED' });
      return false;
    }
    if (adminSessionAuth(req)) return true;
  }
  if (!adminAuth(req)) {
    send(res, 401, { error: '需要管理员令牌', code: 'ADMIN_AUTH_REQUIRED' }, headers);
    return false;
  }
  return true;
}

function cleanupAdminAuth(now = Date.now()) {
  db.prepare('DELETE FROM admin_sessions WHERE expires_at<=?').run(now);
  db.prepare('DELETE FROM admin_launch_tickets WHERE expires_at<=? OR (used_at IS NOT NULL AND used_at<?)').run(now, now - 86400000);
}

function createAdminLaunchTicket() {
  cleanupAdminAuth();
  const ticket = randomBytes(48).toString('base64url');
  const now = Date.now();
  db.prepare('INSERT INTO admin_launch_tickets (id,ticket_hash,admin_token_hash,created_at,expires_at,used_at) VALUES (?,?,?,?,?,NULL)')
    .run(randomUUID(), tokenHash(ticket), adminTokenDigest(), now, now + ADMIN_LAUNCH_SECONDS * 1000);
  return { ticket, expiresAt: now + ADMIN_LAUNCH_SECONDS * 1000 };
}

function redeemAdminLaunchTicket(ticket) {
  if (typeof ticket !== 'string' || ticket.length < 40 || ticket.length > 160) return null;
  const now = Date.now();
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT id FROM admin_launch_tickets WHERE ticket_hash=? AND admin_token_hash=? AND expires_at>? AND used_at IS NULL').get(tokenHash(ticket), adminTokenDigest(), now);
    if (!row) { db.exec('ROLLBACK'); return null; }
    const consumed = db.prepare('UPDATE admin_launch_tickets SET used_at=? WHERE id=? AND used_at IS NULL').run(now, row.id);
    if (consumed.changes !== 1) { db.exec('ROLLBACK'); return null; }
    const session = randomBytes(48).toString('base64url');
    db.prepare('INSERT INTO admin_sessions (id,token_hash,admin_token_hash,created_at,expires_at,last_seen) VALUES (?,?,?,?,?,?)')
      .run(randomUUID(), tokenHash(session), adminTokenDigest(), now, now + ADMIN_SESSION_DAYS * 86400000, now);
    db.exec('COMMIT');
    return session;
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* preserve original error */ }
    throw error;
  }
}

function adminSaveSummary(row) {
  if (!row) return null;
  let data = null;
  try { data = JSON.parse(row.payload); } catch { /* 已由保存接口校验过，损坏时仍返回元数据 */ }
  const sum = (value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.values(value).reduce((n, v) => n + (Number.isFinite(Number(v)) ? Number(v) : 0), 0) : 0;
  const shopStars = (s) => s?.stars && typeof s.stars === 'object' ? sum(s.stars) : (Number.isFinite(Number(s?.stars)) ? Number(s.stars) : 0);
  return {
    revision: row.revision,
    checksum: row.checksum,
    payloadBytes: row.payload_bytes,
    clientUpdatedAt: row.client_updated_at,
    serverUpdatedAt: row.server_updated_at,
    started: !!data?.started,
    coins: Number.isFinite(Number(data?.coins)) ? Number(data.coins) : 0,
    ownedCount: Array.isArray(data?.owned) ? data.owned.length : 0,
    cropsTotal: sum(data?.crops),
    seedsTotal: sum(data?.seeds),
    decorTotal: sum(data?.decor),
    pantryTotal: sum(data?.homestead?.pantry),
    dishesTotal: sum(data?.homestead?.dishes),
    ranchAnimals: data?.homestead?.animals?.length || 0,
    placedDishes: data?.homestead?.placed?.length || 0,
    house: Number(data?.house || 1),
    yardLv: Number(data?.yardLv || 1),
    gday: Number(data?.gday || 0),
    shopsUnlocked: data?.shops && typeof data.shops === 'object' ? Object.values(data.shops).filter((s) => s && (Number(s.stage) > 1 || shopStars(s) > 0 || Number(s.endlessBest ?? s.endBest) > 0 || Number(s.plays) > 0)).length : 0,
    shopStarsTotal: data?.shops && typeof data.shops === 'object' ? Object.values(data.shops).reduce((n, s) => n + shopStars(s), 0) : 0,
    craftMatsTotal: sum(data?.craftMats),
    craftEggsCount: Array.isArray(data?.craftEggs) ? data.craftEggs.length : (data?.craftEggs && typeof data.craftEggs === 'object' ? Object.keys(data.craftEggs).filter((k) => data.craftEggs[k]).length : 0),
    booksReadCount: Array.isArray(data?.bookshelf?.read) ? data.bookshelf.read.length : (data?.bookshelf && typeof data.bookshelf === 'object' ? Object.keys(data.bookshelf).length : new Set(Object.keys(data?.live?.story || {}).filter((k) => /^book_(?:done|pg)_\d+$/.test(k) && Number(data.live.story[k]) > 0).map((k) => k.replace(/^book_(?:done|pg)_/, ''))).size),
  };
}

const { effectiveEntitlements, deferredValidUntil, materializeFreeDeferral } = require('./member-entitlements');
function adminEntitlements(userId, now = Date.now()) {
  const service = serviceSettings();
  return db.prepare(`SELECT feature, valid_from, valid_until, source, created_at, updated_at
    FROM entitlements WHERE user_id=? ORDER BY valid_until IS NULL DESC, valid_until DESC, feature ASC`).all(userId)
    .map((row) => {
      const validUntil = deferredValidUntil(row, service, now);
      return { feature: row.feature, validFrom: row.valid_from, validUntil, source: row.source, createdAt: row.created_at, updatedAt: row.updated_at, active: row.valid_from <= now && (validUntil === null || validUntil > now) };
    });
}

function adminUserView(row, saveRow, now = Date.now()) {
  const metadata = row.admin_revision === undefined ? db.prepare('SELECT note,admin_revision,last_seen FROM users WHERE id=?').get(row.id) : row;
  return {
    id: row.id,
    username: row.username,
    createdAt: row.created_at,
    disabled: !!row.disabled,
    note: metadata?.note || '',
    adminRevision: Number(metadata?.admin_revision || 0),
    lastSeen: metadata?.last_seen || null,
    entitlements: adminEntitlements(row.id, now),
    access: entitlementView(row.id, now),
    save: adminSaveSummary(saveRow),
  };
}

function recordAdminAudit(action, targetUserId, detail, req) {
  db.prepare('INSERT INTO admin_audit (id,action,target_user_id,detail,created_at,ip) VALUES (?,?,?,?,?,?)')
    .run(randomUUID(), action, targetUserId || null, JSON.stringify(detail || {}), Date.now(), clientIp(req));
}

function serviceSettings() {
  const row = db.prepare('SELECT free_entitlements,checkout_paused,revision,updated_at,free_since FROM service_settings WHERE id=1').get();
  return row ? {
    freeEntitlements: !!row.free_entitlements,
    checkoutPaused: !!row.checkout_paused,
    revision: row.revision,
    updatedAt: row.updated_at,
    freeSince: row.free_entitlements ? (Number.isFinite(row.free_since) ? row.free_since : row.updated_at) : null,
    source: 'workbench',
  } : {
    freeEntitlements: DEFAULT_FREE_ENTITLEMENTS,
    checkoutPaused: false,
    revision: 0,
    updatedAt: null,
    freeSince: DEFAULT_FREE_ENTITLEMENTS ? 0 : null,
    source: 'environment',
  };
}

function updateServiceSettings(body, req) {
  if (typeof body?.freeEntitlements !== 'boolean' || !Number.isSafeInteger(body?.baseRevision) || body.baseRevision < 0) {
    throw Object.assign(new Error('请提供限免状态和当前设置版本'), { status: 400, code: 'SERVICE_SETTINGS_INVALID' });
  }
  if (body?.checkoutPaused !== undefined && typeof body.checkoutPaused !== 'boolean') {
    throw Object.assign(new Error('收款暂停状态无效'), { status: 400, code: 'SERVICE_SETTINGS_INVALID' });
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const before = serviceSettings();
    if (body.baseRevision !== before.revision) throw Object.assign(new Error('服务设置已被其他页面修改，请刷新后重试'), { status: 409, code: 'SERVICE_SETTINGS_CONFLICT' });
    const nextPaused = typeof body.checkoutPaused === 'boolean'
      ? body.checkoutPaused
      : (before.source === 'workbench' ? before.checkoutPaused : true);
    if (before.freeEntitlements !== body.freeEntitlements || before.checkoutPaused !== nextPaused || before.source !== 'workbench') {
      const revision = before.revision + 1, now = Date.now();
      let deferredCount = 0;
      if (before.freeEntitlements && !body.freeEntitlements) {
        deferredCount = materializeFreeDeferral(db, before.freeSince ?? 0, now);
      }
      const nextFreeSince = body.freeEntitlements
        ? (before.freeEntitlements ? (before.freeSince ?? now) : now)
        : null;
      db.prepare(`INSERT INTO service_settings(id,free_entitlements,checkout_paused,revision,updated_at,free_since) VALUES (1,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET free_entitlements=excluded.free_entitlements,checkout_paused=excluded.checkout_paused,revision=excluded.revision,updated_at=excluded.updated_at,free_since=excluded.free_since`)
        .run(body.freeEntitlements ? 1 : 0, nextPaused ? 1 : 0, revision, now, nextFreeSince);
      recordAdminAudit('service.free_access.update', null, {
        before: { freeEntitlements: before.freeEntitlements, checkoutPaused: before.checkoutPaused, revision: before.revision },
        after: { freeEntitlements: body.freeEntitlements, checkoutPaused: nextPaused, revision, deferredCount },
      }, req);
    }
    db.exec('COMMIT');
    return serviceSettings();
  } catch (error) { try { db.exec('ROLLBACK'); } catch { /* preserve original error */ } throw error; }
}

function entitlementView(userId, now = Date.now()) {
  const service = serviceSettings();
  const freeEntitlements = service.freeEntitlements;
  const rows = db.prepare(`SELECT feature, valid_from, valid_until, source, created_at, updated_at
    FROM entitlements
    WHERE user_id=? AND valid_from<=?
    ORDER BY feature ASC, valid_until DESC`).all(userId, now)
    .map((row) => ({ ...row, valid_until: deferredValidUntil(row, service, now) }))
    .filter((row) => row.valid_until === null || row.valid_until > now);
  const byFeature = new Map();
  if (freeEntitlements) {
    for (const feature of TEST_FEATURES) {
      byFeature.set(feature, { feature, valid_from: 0, valid_until: null, source: 'free_public' });
    }
  }
  for (const row of effectiveEntitlements(rows)) {
    if (!byFeature.has(row.feature)) byFeature.set(row.feature, row);
  }
  const entries = [...byFeature.values()].map((row) => ({
    feature: row.feature,
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    source: row.source,
  }));
  const features = entries.map((entry) => entry.feature);
  const paid = entries.some((entry) => entry.source === 'payment');
  const expiry = entries.map((entry) => entry.validUntil).filter(Number.isFinite);
  return {
    plan: freeEntitlements ? 'free-public' : (paid || features.includes('portal_member') ? 'portal-member' : (features.length ? 'test-premium' : 'free')),
    freeEntitlements,
    features,
    entitlements: entries,
    expiresAt: entries.some(e => e.validUntil === null) ? null : expiry.length ? Math.max(...expiry) : null,
    checkedAt: now,
  };
}

function hasEntitlement(userId, feature, now = Date.now()) {
  if (serviceSettings().freeEntitlements && TEST_FEATURES.has(String(feature))) return true;
  return entitlementView(userId, now).features.includes(String(feature));
}

// 远程联机权限（房主付费制）：限免期间全员可开远程房间；限免关闭后只有房主需要有效的 portal_member，加入方一直免费。
// 局域网联机（配对码直连）不经服务器，始终免费。客户端同口径见 js/core/account.js canHostRemote、文案 js/shared/member-copy.js。
function canHostRemote(userId) {
  return serviceSettings().freeEntitlements || entitlementView(userId).features.includes('portal_member');
}

const MEMBER_REQUIRED_MESSAGE = '远程联机需要房主开通会员（只需房主开通，双方都能远程联机）。经费不足、服务器比较小，完全免费会让所有人都很卡，非常抱歉。免费玩家可以连同一个 WiFi 或开手机热点，用局域网联机。';

const billing = createBilling({ db, entitlementView, userView, serviceSettings });

function sendCloudSyncRequired(res, headers, userId) {
  send(res, 402, {
    error: '云同步需要有效的账号权益',
    code: 'CLOUD_SYNC_REQUIRED',
    feature: 'cloud_sync',
    entitlements: entitlementView(userId),
  }, headers);
}

function testFeatureList(value) {
  const list = Array.isArray(value) ? value : [value];
  const features = [...new Set(list.map((item) => String(item || '').trim()).filter(Boolean))];
  if (!features.length || features.some((feature) => !TEST_FEATURES.has(feature))) {
    throw Object.assign(new Error('测试授权 feature 只能是 cloud_sync 或 auto_update'), { status: 400 });
  }
  return features;
}

function testEntitlementTarget(body) {
  if (typeof body?.userId === 'string' && body.userId) {
    return db.prepare('SELECT id,username,created_at FROM users WHERE id=? AND disabled=0').get(body.userId);
  }
  if (typeof body?.username === 'string' && body.username) {
    return db.prepare('SELECT id,username,created_at FROM users WHERE username=? AND disabled=0').get(body.username);
  }
  return null;
}

function sessionCookie(token) {
  const secure = COOKIE_SECURE ? '; Secure' : '';
  return `session=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=${COOKIE_SAMESITE}${secure}`;
}
function clearSessionCookie() { const secure = COOKIE_SECURE ? '; Secure' : ''; return `session=; Path=/; Max-Age=0; HttpOnly; SameSite=${COOKIE_SAMESITE}${secure}`; }

function authUser(req) {
  const cookies = parseCookies(req);
  const token = sessionToken(req, cookies);
  if (!token) return null;
  const now = Date.now();
  const row = db.prepare(`SELECT u.id, u.username, u.created_at, s.id AS session_id
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.disabled=0`).get(tokenHash(token), now);
  if (!row) return null;
  db.prepare('UPDATE sessions SET last_seen=? WHERE id=?').run(now, row.session_id);
  db.prepare('UPDATE users SET last_seen=? WHERE id=?').run(now, row.id);
  return row;
}

function validLogin(value) {
  return typeof value === 'string' && value.length >= 3 && value.length <= 32 && /^[A-Za-z0-9_\u4e00-\u9fff.-]+$/.test(value);
}
function readRawBody(req, maximum = MAX_SAVE_BYTES + 32 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0; const chunks = [];
    req.on('data', (chunk) => { total += chunk.length; if (total > maximum) { reject(Object.assign(new Error('请求太大'), { status: 413 })); req.destroy(); return; } chunks.push(chunk); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readBody(req, maximum) {
  const raw = await readRawBody(req, maximum);
  let body;
  try { body = JSON.parse(raw.toString('utf8') || '{}'); }
  catch { throw Object.assign(new Error('请求不是有效 JSON'), { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('请求应为 JSON 对象'), { status: 400 });
  return body;
}

function validateSave(data) {
  return validateCloudSave(data);
}

function newSession(userId) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('INSERT INTO sessions (id,user_id,token_hash,created_at,expires_at,last_seen) VALUES (?,?,?,?,?,?)')
    .run(randomUUID(), userId, tokenHash(token), now, now + SESSION_DAYS * 86400000, now);
  db.prepare('UPDATE users SET last_seen=? WHERE id=?').run(now, userId);
  return token;
}

function requireUser(req, res, headers) {
  const user = authUser(req);
  if (!user) { send(res, 401, { error: '请先登录' }, headers); return null; }
  const expectedAccount = req.headers['x-nikki-account-id'];
  if (expectedAccount !== undefined && expectedAccount !== user.id) {
    send(res, 409, { error: '账号已在其他页面切换，请重新确认登录状态', code: 'ACCOUNT_CHANGED' }, headers); return null;
  }
  return user;
}

// 邮件与礼盒路由模块（支持单人 targetUserId、多目标批量定向投递 targetUserIds 及全服群发）
const mailGift = createMailAndGiftModule({ db, send, requireAdmin, requireUser, readBody, limited, clientIp, recordAdminAudit, adminUserView, adminSaveSummary, validateSave, hasEntitlement, originHeaders });
const { applyGiftOpsToSave, mailGiftOps, safeId, giftOps, textField, mailSummary } = mailGift;
const handleAdminWorkbench = createAdminWorkbench({ db, send, requireAdmin, readBody, limited, clientIp, recordAdminAudit, adminUserView, adminSaveSummary, serviceSettings });
const handleSupport = createSupportModule({ db, send, requireUser, requireAdmin, readBody, recordAdminAudit, clientIp, limited, authUser });
const handleRedeem = createRedeemModule({ db, send, requireUser, requireAdmin, readBody, recordAdminAudit, clientIp, limited, applyGiftOpsToSave, validateSave, mailGiftOps });
const dyeResults = createDyeResults(db);
const handleDyeRooms = createDyeRooms({ send, requireUser, readBody, limited, results: dyeResults, canHostRemote, memberRequiredMessage: MEMBER_REQUIRED_MESSAGE });
const handleShopRooms = createShopRooms({ send, requireUser, readBody, limited, canHostRemote, memberRequiredMessage: MEMBER_REQUIRED_MESSAGE });
const friendsModule = createFriendsModule({ db, send, readBody, requireUser, limited, hasEntitlement, validateSave });

async function handleApi(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return false;
  const headers = originHeaders(req);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...headers, 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Test-Admin-Token, X-Admin-Token, X-Nikki-Account-Id, X-Feedback-Token', 'Access-Control-Allow-Methods': 'DELETE,GET,POST,PUT,OPTIONS', 'Access-Control-Max-Age': '600' }).end();
    return true;
  }
  if (!requestSecurity.isOriginAllowed(req)) { send(res, 403, { error: '来源不被允许' }); return true; }
  try {
    if (await handleAdminWorkbench(req, res, url, headers)) return true;
    if (await handleSupport(req, res, url, headers)) return true;
    if (await handleRedeem(req, res, url, headers)) return true;
    if (await friendsModule.handle(req, res, url, headers)) return true;
    if (url.pathname === '/api/dye/results/claim' && req.method === 'POST') {
      const user = requireUser(req, res, headers); if (!user) return true;
      if (limited(`dye-claim:${user.id}`, 30, 60000)) { send(res, 429, { error: '领取太频繁，请稍后再试' }, headers); return true; }
      if (!hasEntitlement(user.id, 'cloud_sync')) { send(res, 403, { error: '请先启用云同步，比赛记录仍会保留', code: 'CLOUD_SYNC_REQUIRED' }, headers); return true; }
      if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type'] || ''))) { send(res, 415, { error: '领取需要JSON请求' }, headers); return true; }
      const body = await readBody(req, 4096);
      if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !['round', 'baseRevision'].includes(k))) {
        send(res, 400, { error: '领取参数不正确', code: 'DYE_CLAIM_INVALID' }, headers); return true;
      }
      send(res, 200, dyeResults.claim(user.id, body.round, body.baseRevision, validateSave), headers); return true;
    }
    if (url.pathname === '/api/dye/results' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      if (limited(`dye-results:${user.id}`, 30, 60000)) { send(res, 429, { error: '读取记录太频繁，请稍后再试' }, headers); return true; }
      if ([...url.searchParams.keys()].some(k => k !== 'after') ||
          (url.searchParams.has('after') && !/^(0|[1-9]\d{0,15})$/.test(url.searchParams.get('after')))) {
        send(res, 400, { error: '对局记录参数不正确', code: 'DYE_RESULT_CURSOR' }, headers); return true;
      }
      send(res, 200, dyeResults.list(user.id, Number(url.searchParams.get('after') || 0)), headers); return true;
    }
    if (await handleDyeRooms(req, res, url, headers)) return true;
    if (await handleShopRooms(req, res, url, headers)) return true;
    if (url.pathname === '/api/admin/launch' && req.method === 'POST') {
      if (!ADMIN_API_TOKEN || !adminAuth(req)) { send(res, 401, { error: '需要管理员令牌', code: 'ADMIN_AUTH_REQUIRED' }, headers); return true; }
      if (limited(`admin-launch:${clientIp(req)}`, 12, 60000)) { send(res, 429, { error: '管理台启动请求太频繁，请稍后再试' }, headers); return true; }
      const launch = createAdminLaunchTicket();
      send(res, 200, { ok: true, ticket: launch.ticket, expiresAt: launch.expiresAt, expiresIn: ADMIN_LAUNCH_SECONDS }, headers); return true;
    }
    if (url.pathname === '/api/admin/login' && req.method === 'POST') {
      const origin = String(req.headers.origin || '');
      if (origin !== ADMIN_PUBLIC_ORIGIN || !String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        send(res, 403, { error: '管理台登录必须来自线上管理台', code: 'ADMIN_ORIGIN_REQUIRED' }); return true;
      }
      const body = await readBody(req);
      const session = redeemAdminLaunchTicket(body.ticket);
      if (!session) { send(res, 401, { error: '临时登录票据无效或已过期', code: 'ADMIN_TICKET_INVALID' }, headers); return true; }
      send(res, 200, { ok: true, role: 'admin', capabilities: ADMIN_CAPABILITIES, expiresIn: ADMIN_SESSION_DAYS * 86400 }, { ...headers, 'Set-Cookie': adminSessionCookie(session) }); return true;
    }
    if (url.pathname === '/api/admin/logout' && req.method === 'POST') {
      if (!requireAdmin(req, res, headers)) return true;
      const value = adminCookie(req);
      if (value) db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(tokenHash(value));
      send(res, 200, { ok: true }, { ...headers, 'Set-Cookie': clearAdminSessionCookie() }); return true;
    }
    if (url.pathname === '/api/admin/session' && req.method === 'GET') {
      if (!requireAdmin(req, res, headers)) return true;
      send(res, 200, { ok: true, role: 'admin', capabilities: ADMIN_CAPABILITIES }, headers); return true;
    }
    if (url.pathname === '/api/admin/service-settings' && (req.method === 'GET' || req.method === 'PUT')) {
      if (!requireAdmin(req, res, headers)) return true;
      if (req.method === 'PUT') {
        if (req.headers.origin !== ADMIN_PUBLIC_ORIGIN || !String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
          send(res, 403, { error: '服务设置只能从管理台提交', code: 'ADMIN_CSRF_BLOCKED' }, headers); return true;
        }
        if (limited(`admin-settings:${clientIp(req)}`, 20, 60000)) { send(res, 429, { error: '设置操作太频繁，请稍后再试' }, headers); return true; }
        updateServiceSettings(await readBody(req), req);
      }
      const paidStats = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount_fen), 0) AS totalFen FROM billing_orders WHERE status='PAID'").get() || {};
      const pendingCount = Number(db.prepare("SELECT COUNT(*) AS n FROM billing_orders WHERE status='PENDING'").get()?.n || 0);
      const refundReviewCount = Number(db.prepare("SELECT COUNT(*) AS n FROM billing_orders WHERE status='REFUND_REVIEW'").get()?.n || 0);
      const recentOrders = db.prepare("SELECT o.id,o.user_id,u.username,o.out_trade_no,o.sku,o.description,o.amount_fen,o.plan_days,o.channel,o.status,o.created_at,o.paid_at,o.refunded_at,o.last_error FROM billing_orders o LEFT JOIN users u ON u.id=o.user_id ORDER BY CASE WHEN o.status='REFUND_REVIEW' THEN 0 ELSE 1 END, o.created_at DESC, o.id DESC LIMIT 12").all().map((o) => ({
        id: o.id, userId: o.user_id, username: o.username || '', outTradeNo: o.out_trade_no, sku: o.sku, description: o.description,
        amountFen: o.amount_fen, planDays: o.plan_days, channel: o.channel, status: o.status,
        createdAt: o.created_at, paidAt: o.paid_at || null, refundedAt: o.refunded_at || null, lastError: o.last_error || '',
      }));
      const fStats = typeof friendsModule.stats === 'function' ? friendsModule.stats() : { onlineUsers: 0, activeRoomsInPresence: 0, acceptedFriendships: 0 };
      const dStats = typeof handleDyeRooms.stats === 'function' ? handleDyeRooms.stats() : { activeRooms: 0, activePlayers: 0 };
      const sStats = typeof handleShopRooms.stats === 'function' ? handleShopRooms.stats() : { activeRooms: 0, activePlayers: 0 };
      const liveops = {
        orders: { paidCount: Number(paidStats.n || 0), paidTotalFen: Number(paidStats.totalFen || 0), pendingCount, refundReviewCount, recentOrders },
        realtime: { onlineUsers: fStats.onlineUsers, activeRoomsInPresence: fStats.activeRoomsInPresence, acceptedFriendships: fStats.acceptedFriendships, dyeRooms: dStats.activeRooms, dyePlayers: dStats.activePlayers, shopRooms: sStats.activeRooms, shopPlayers: sStats.activePlayers },
      };
      send(res, 200, { settings: serviceSettings(), billing: billing.status(), liveops }, headers); return true;
    }
    if (await mailGift.handleRoute(req, res, url.pathname, url, headers)) return true;
    if (url.pathname === '/api/healthz' && req.method === 'GET') { send(res, 200, { ok: true, service: 'nikki-town-api', time: Date.now() }, headers); return true; }
    if (url.pathname === '/api/auth/register' && req.method === 'POST') {
      if (limited(`register:${clientIp(req)}`, 5, 60000)) { send(res, 429, { error: '操作太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      if (!validLogin(body.username) || typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) { send(res, 400, { error: '用户名 3-32 位，密码 8-128 位' }, headers); return true; }
      if (db.prepare('SELECT 1 FROM users WHERE username=?').get(body.username)) { send(res, 409, { error: '用户名已存在' }, headers); return true; }
      const id = randomUUID(), salt = randomBytes(16).toString('base64url'), now = Date.now();
      db.prepare('INSERT INTO users (id,username,password_salt,password_hash,created_at) VALUES (?,?,?,?,?)').run(id, body.username, salt, passwordHash(body.password, salt), now);
      const token = newSession(id); const user = db.prepare('SELECT id,username,created_at FROM users WHERE id=?').get(id);
      send(res, 201, { user: userView(user) }, { ...headers, 'Set-Cookie': sessionCookie(token) }); return true;
    }
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      if (limited(`login:${clientIp(req)}`, 10, 60000)) { send(res, 429, { error: '登录尝试太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      if (!validLogin(body?.username) || typeof body?.password !== 'string' || body.password.length < 8 || body.password.length > 128) { send(res, 401, { error: '用户名或密码不正确' }, headers); return true; }
      const retryAfter = loginFailures.blocked(body.username);
      if (retryAfter > 0) { send(res, 429, { error: '登录尝试太频繁，请稍后再试' }, { ...headers, 'Retry-After': String(retryAfter) }); return true; }
      const row = db.prepare('SELECT * FROM users WHERE username=?').get(body.username);
      const actual = row && !row.disabled ? passwordHash(String(body.password || ''), row.password_salt) : randomBytes(32).toString('base64url');
      const ok = row && !row.disabled && actual.length === row.password_hash.length && timingSafeEqual(Buffer.from(actual), Buffer.from(row.password_hash));
      if (!ok) {
        const seconds = loginFailures.failure(body.username);
        send(res, seconds > 0 ? 429 : 401, { error: seconds > 0 ? '登录尝试太频繁，请稍后再试' : '用户名或密码不正确' }, seconds > 0 ? { ...headers, 'Retry-After': String(seconds) } : headers); return true;
      }
      loginFailures.success(row.username);
      const token = newSession(row.id); send(res, 200, { user: userView(row) }, { ...headers, 'Set-Cookie': sessionCookie(token) }); return true;
    }
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
      // 旧页面或离线设备补发退出时，不得注销随后登录的其他账号。
      if (req.headers['x-nikki-account-id'] !== undefined && !requireUser(req, res, headers)) return true;
      const token = sessionToken(req, parseCookies(req)); if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(token));
      send(res, 200, { ok: true }, { ...headers, 'Set-Cookie': clearSessionCookie() }); return true;
    }
    if (url.pathname === '/api/auth/me' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (user) send(res, 200, { user: userView(user) }, headers); return true;
    }
    // 联机做客：给已登录玩家签发 TRTC 进房票据。只在开局牵线时调用一次，
    // 实时数据全程走 TRTC 云/P2P，不经过本服务。userSig 与 SecretKey 不落日志。
    if (url.pathname === '/api/rtc-token' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      // 房主付费制：只有建房方需要会员；做客方（guest）免费。缺省 role 视为 guest，兼容旧客户端。
      const role = new URL(req.url, 'http://localhost').searchParams.get('role') === 'host' ? 'host' : 'guest';
      if (role === 'host' && !canHostRemote(user.id)) { send(res, 403, { error: MEMBER_REQUIRED_MESSAGE, code: 'MEMBER_REQUIRED' }, headers); return true; }
      if (limited(`rtc:${user.id}`, 10, 60000) || limited(`rtc-ip:${clientIp(req)}`, 30, 60000)) { send(res, 429, { error: '签名请求太频繁，请稍后再试' }, headers); return true; }
      const sdkAppId = Number(process.env.TRTC_SDKAPPID), secretKey = process.env.TRTC_SECRET;
      if (!Number.isInteger(sdkAppId) || sdkAppId <= 0 || !secretKey) { send(res, 503, { error: '联机服务暂未开放' }, headers); return true; }
      const userId = 'u' + String(user.id).replace(/-/g, '').slice(0, 24);
      try {
        const userSig = genUserSig({ sdkAppId, secretKey, userId, expire: 3600 });
        send(res, 200, { sdkAppId, userId, userSig, expire: 3600 }, headers);
      } catch (error) { send(res, 500, { error: '联机票据生成失败' }, headers); }
      return true;
    }
    if (url.pathname === '/api/account/entitlements' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      send(res, 200, entitlementView(user.id), headers); return true;
    }
    if (url.pathname === '/api/billing/wechat/notify' && req.method === 'POST') {
      billing.notifyWechat((await readRawBody(req)).toString('utf8'), req.headers);
      send(res, 200, { code: 'SUCCESS', message: '成功' }, headers); return true;
    }
    if (url.pathname === '/api/billing/alipay/notify' && req.method === 'POST') {
      try {
        if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/x-www-form-urlencoded')) {
          throw Object.assign(new Error('通知格式无效'), { status: 400 });
        }
        billing.notifyAlipay((await readRawBody(req)).toString('utf8'));
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('success');
      } catch (error) {
        // No raw notification, signatures, buyer details or key material in logs.
        console.error('[billing-notify]', error.code || 'ALIPAY_NOTIFY_REJECTED');
        res.writeHead(Number(error.status) || 500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('failure');
      }
      return true;
    }
    if (url.pathname === '/api/billing/status' && req.method === 'GET') {
      send(res, 200, billing.status(), headers); return true;
    }
    if (url.pathname === '/api/billing/membership' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      send(res, 200, billing.membership(user), headers); return true;
    }
    if (url.pathname === '/api/billing/orders' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      send(res, 200, { orders: billing.list(user.id) }, headers); return true;
    }
    if (url.pathname === '/api/billing/checkout' && req.method === 'POST') {
      const user = requireUser(req, res, headers); if (!user) return true;
      if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
        send(res, 415, { error: '下单请求需要 JSON' }, headers); return true;
      }
      if (limited(`billing-checkout:${user.id}`, 8, 60000)) { send(res, 429, { error: '下单过于频繁，请稍后再试' }, headers); return true; }
      send(res, 200, await billing.createOrder(user, await readBody(req)), headers); return true;
    }
    const billingOrderRoute = url.pathname.match(/^\/api\/billing\/orders\/([^/]+)$/);
    if (billingOrderRoute && (req.method === 'GET' || req.method === 'POST')) {
      const user = requireUser(req, res, headers); if (!user) return true;
      send(res, 200, await billing.userOrder(user.id, decodeURIComponent(billingOrderRoute[1])), headers); return true;
    }
    // 本地测试授权管理：必须显式打开 TEST_AUTH_ENABLED=1，并通过服务端注入的
    // TEST_AUTH_ADMIN_TOKEN 发送管理请求。该接口不模拟真实支付，也不应在生产开放。
    if (url.pathname === '/api/test/entitlements' && (req.method === 'POST' || req.method === 'DELETE')) {
      if (!TEST_AUTH_ENABLED) { send(res, 404, { error: '测试授权接口未启用' }, headers); return true; }
      if (!testAdmin(req)) { send(res, 403, { error: '需要测试授权管理员令牌' }, headers); return true; }
      const body = await readBody(req);
      const target = testEntitlementTarget(body);
      if (!target) { send(res, 404, { error: '用户不存在' }, headers); return true; }
      const features = testFeatureList(body.features || body.feature);
      const now = Date.now();
      if (req.method === 'DELETE' || body.revoke === true) {
        const placeholders = features.map(() => '?').join(',');
        db.prepare(`DELETE FROM entitlements WHERE user_id=? AND source='test' AND feature IN (${placeholders})`).run(target.id, ...features);
      } else {
        const validFrom = Number.isFinite(body.validFrom) ? Number(body.validFrom) : now;
        const validUntil = body.validUntil === null || body.validUntil === undefined || body.validUntil === ''
          ? null : Number(body.validUntil);
        if (!Number.isInteger(validFrom) || (validUntil !== null && (!Number.isInteger(validUntil) || validUntil <= validFrom))) {
          send(res, 400, { error: 'validFrom/validUntil 必须是有效的毫秒时间戳，且结束时间晚于开始时间' }, headers); return true;
        }
        for (const feature of features) {
          const old = db.prepare("SELECT id FROM entitlements WHERE user_id=? AND feature=? AND source='test'").get(target.id, feature);
          if (old) {
            db.prepare('UPDATE entitlements SET valid_from=?,valid_until=?,updated_at=? WHERE id=?').run(validFrom, validUntil, now, old.id);
          } else {
            db.prepare('INSERT INTO entitlements (id,user_id,feature,valid_from,valid_until,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
              .run(randomUUID(), target.id, feature, validFrom, validUntil, 'test', now, now);
          }
        }
      }
      send(res, 200, { user: userView(target), ...entitlementView(target.id) }, headers); return true;
    }
    if (url.pathname === '/api/save' && req.method === 'GET') {
      const user = requireUser(req, res, headers); if (!user) return true;
      if (!hasEntitlement(user.id, 'cloud_sync')) { sendCloudSyncRequired(res, headers, user.id); return true; }
      const row = db.prepare('SELECT revision,payload,checksum,client_updated_at,server_updated_at FROM saves WHERE user_id=?').get(user.id);
      if (!row) send(res, 404, { code: 'SAVE_NOT_FOUND', error: '还没有云存档' }, headers);
      else send(res, 200, { revision: row.revision, data: readStoredSave(row), checksum: row.checksum, clientUpdatedAt: row.client_updated_at, serverUpdatedAt: row.server_updated_at }, headers);
      return true;
    }
    if (url.pathname === '/api/save' && req.method === 'PUT') {
      const user = requireUser(req, res, headers); if (!user) return true;
      if (!hasEntitlement(user.id, 'cloud_sync')) { sendCloudSyncRequired(res, headers, user.id); return true; }
      if (limited(`save:${user.id}`, 60, 60000)) { send(res, 429, { error: '同步太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req); const checked = validateSave(body.data); const base = body.baseRevision; const now = Date.now();
      db.exec('BEGIN IMMEDIATE');
      try {
      const old = db.prepare('SELECT revision,payload,checksum,client_updated_at,server_updated_at FROM saves WHERE user_id=?').get(user.id);
      const previousData = old && readStoredSave(old);
      // A response may be lost after COMMIT. An identical validated retry has
      // already succeeded, even if its original baseRevision is now stale.
      if (old && old.checksum === checked.checksum && old.payload === checked.text) {
        db.exec('COMMIT');
        send(res, 200, { ok: true, unchanged: true, revision: old.revision, checksum: old.checksum, serverUpdatedAt: old.server_updated_at }, headers); return true;
      }
      if (!Number.isSafeInteger(base) || base < 0) { db.exec('ROLLBACK'); send(res, 400, { error: '同步需要有效的存档版本，请重新同步', code: 'SAVE_REVISION_REQUIRED' }, headers); return true; }
      if (!old && base !== 0) { db.exec('ROLLBACK'); send(res, 409, { error: '云存档已变化，请重新确认本地进度', code: 'SAVE_REVISION_CONFLICT', currentRevision: 0, conflict: null }, headers); return true; }
      if (old && old.revision !== base) { db.exec('ROLLBACK'); send(res, 409, { error: '云端已有更新', conflict: { revision: old.revision, data: previousData, checksum: old.checksum, clientUpdatedAt: old.client_updated_at, serverUpdatedAt: old.server_updated_at } }, headers); return true; }
      if (old) db.prepare('UPDATE saves SET revision=?,payload=?,payload_bytes=?,checksum=?,client_updated_at=?,server_updated_at=? WHERE user_id=?').run(old.revision + 1, checked.text, checked.bytes, checked.checksum, Number.isFinite(body.clientUpdatedAt) ? body.clientUpdatedAt : null, now, user.id);
      else db.prepare('INSERT INTO saves (user_id,revision,payload,payload_bytes,checksum,client_updated_at,server_updated_at) VALUES (?,?,?,?,?,?,?)').run(user.id, 1, checked.text, checked.bytes, checked.checksum, Number.isFinite(body.clientUpdatedAt) ? body.clientUpdatedAt : null, now);
      const revision = old ? old.revision + 1 : 1;
      db.exec('COMMIT');
      send(res, 200, { ok: true, revision, checksum: checked.checksum, serverUpdatedAt: now }, headers); return true;
      } catch (error) { try { db.exec('ROLLBACK'); } catch { /* preserve original error */ } throw error; }
    }
    send(res, 404, { error: '接口不存在' }, headers); return true;
  } catch (error) {
    const status = Number(error.status) || 500;
    console.error('[api]', req.method, url.pathname, error.stack || error.message);
    send(res, status, { error: status === 500 ? '服务器内部错误' : error.message, ...(status !== 500 && /^[A-Z][A-Z0-9_]{0,80}$/.test(error.code || '') ? { code: error.code } : {}), ...(Number.isSafeInteger(error.currentRevision) ? { currentRevision: error.currentRevision } : {}) }, headers); return true;
  }
}

module.exports = { handleApi, DB_PATH };
