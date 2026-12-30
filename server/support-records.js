// 自愿赞助记录：与会员、付费权益和游戏存档完全分开。
// 个人收款码没有自动到账回调；玩家申报只能 pending，管理员审核才 confirmed。
const { randomUUID } = require('node:crypto');

const MAX_AMOUNT_FEN = 10000000; // 单笔申报上限 100,000 元，仅作输入边界，不是定价。
const DAY = 86400000;

function fail(message, status = 400, code = 'SUPPORT_INPUT_INVALID', extra = {}) {
  throw Object.assign(new Error(message), { status, code, ...extra });
}
function text(value, max, label, required = true) {
  if (typeof value !== 'string') fail(`${label}必须是文本`);
  const result = value.trim();
  if ((required && !result) || result.length > max) fail(`${label}${required ? '不能为空且' : ''}不能超过 ${max} 字`);
  return result;
}
function dateMs(value, label = '付款时间') {
  const result = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
    ? new Date(value + ':00').getTime()
    : Number(value);
  const now = Date.now();
  if (!Number.isSafeInteger(result) || result < now - 366 * DAY || result > now + 5 * 60000) fail(`${label}需为过去一年内的有效时间，且不能是未来时间`);
  return result;
}
function amountFen(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0 || value > MAX_AMOUNT_FEN / 100 || Math.round(value * 100) !== value * 100) fail('金额需为 0.01–100000 元，最多两位小数');
    return Math.round(value * 100);
  }
  if (typeof value !== 'string' || !/^(?:[1-9]\d{0,4}|0)(?:\.\d{1,2})?$/.test(value.trim())) fail('金额需为 0.01–100000 元，最多两位小数');
  const [yuan, fraction = ''] = value.trim().split('.');
  const result = Number(yuan) * 100 + Number((fraction + '00').slice(0, 2));
  if (!Number.isSafeInteger(result) || result < 1 || result > MAX_AMOUNT_FEN) fail('金额超出允许范围');
  return result;
}
function reference(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || !/^\d{4}$/.test(value)) fail('账单后 4 位只能是 4 个数字');
  return value;
}
function publicName(value) {
  if (value === undefined || value === null || value === '') return '';
  return text(value, 24, '感谢昵称');
}
function requestKey(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{12,120}$/.test(value)) fail('提交编号格式不正确');
  return value;
}

// 感谢之路小屋可自定义的部件白名单（前端与场景渲染共用同一套取值）
const HOUSE_OPTIONS = {
  houseStyle: ['cottage', 'tower', 'shop'],
  roofStyle: ['pyramid', 'gable'],
  roofColor: ['rose', 'peach', 'mint', 'sky', 'lavender', 'cream'],
  wallColor: ['cream', 'blush', 'mint', 'butter', 'sky', 'lavender'],
  decor: ['none', 'mailbox', 'lights', 'garden', 'bench', 'pinwheel'],
};
function houseStyle(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('小屋配置格式不正确');
  const extra = Object.keys(value).filter(key => !(key in HOUSE_OPTIONS));
  if (extra.length) fail(`不支持的小屋配置项：${extra[0]}`);
  const result = {};
  for (const [key, options] of Object.entries(HOUSE_OPTIONS)) {
    if (typeof value[key] !== 'string' || !options.includes(value[key])) fail(`小屋配置项 ${key} 无效`);
    result[key] = value[key];
  }
  return result;
}
function parseHouseStyle(json) {
  if (!json) return null;
  try { return JSON.parse(json); } catch { return null; }
}
function view(row, { admin = false } = {}) {
  if (!row) return null;
  const value = {
    id: row.id,
    amountFen: row.amount_fen,
    paidAt: row.paid_at,
    note: row.note,
    publicThanks: !!row.public_thanks,
    publicName: row.public_name,
    thanksNo: row.thanks_no ?? null,
    status: row.status,
    revision: row.revision,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at || null,
    reviewReason: row.review_reason || '',
  };
  if (admin) Object.assign(value, { userId: row.user_id, username: row.username || '', referenceSuffix: row.reference_suffix });
  return value;
}
function userSummary(db, userId) {
  const row = db.prepare(`SELECT COUNT(*) AS total,
    COALESCE(SUM(CASE WHEN status='confirmed' THEN amount_fen ELSE 0 END),0) AS confirmedFen,
    COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) AS pendingCount
    FROM support_records WHERE user_id=?`).get(userId);
  const records = db.prepare('SELECT * FROM support_records WHERE user_id=? ORDER BY submitted_at DESC,id DESC LIMIT 50').all(userId).map(row => view(row));
  return { supporter: Number(row.confirmedFen) > 0, badge: Number(row.confirmedFen) > 0 ? { id: 'town-warm-light', name: '小镇暖光', status: 'confirmed', benefits: 'planned' } : null, confirmedFen: Number(row.confirmedFen), pendingCount: Number(row.pendingCount), records };
}

function createSupportModule({ db, send, requireUser, requireAdmin, readBody, recordAdminAudit, clientIp, limited, authUser }) {
  db.exec(`CREATE TABLE IF NOT EXISTS support_records (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_key TEXT NOT NULL,
    amount_fen INTEGER NOT NULL CHECK(amount_fen>0),
    paid_at INTEGER NOT NULL,
    reference_suffix TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    public_thanks INTEGER NOT NULL DEFAULT 0 CHECK(public_thanks IN(0,1)),
    public_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','confirmed','rejected')),
    revision INTEGER NOT NULL DEFAULT 1,
    submitted_at INTEGER NOT NULL,
    reviewed_at INTEGER,
    review_reason TEXT NOT NULL DEFAULT '',
    reviewed_by TEXT NOT NULL DEFAULT '',
    UNIQUE(user_id,request_key)
  );
  CREATE INDEX IF NOT EXISTS support_records_user_idx ON support_records(user_id,submitted_at DESC,id DESC);
  CREATE INDEX IF NOT EXISTS support_records_status_idx ON support_records(status,submitted_at DESC,id DESC);`);

  // 增量迁移：感谢之路的稳定小屋编号（勾选公开感谢登记即分配，一经分配不复用；未收到款项由管理员手动删除）
  const supportColumns = new Set(db.prepare('PRAGMA table_info(support_records)').all().map(c => c.name));
  if (!supportColumns.has('thanks_no')) db.exec('ALTER TABLE support_records ADD COLUMN thanks_no INTEGER');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS support_records_thanks_no_idx ON support_records(thanks_no) WHERE thanks_no IS NOT NULL');
  const unnumberedPublic = db.prepare("SELECT id FROM support_records WHERE public_thanks=1 AND status != 'rejected' AND thanks_no IS NULL ORDER BY submitted_at ASC, id ASC").all();
  if (unnumberedPublic.length) {
    let nextNo = Number(db.prepare('SELECT COALESCE(MAX(thanks_no),0) AS n FROM support_records').get().n);
    const assignStmt = db.prepare('UPDATE support_records SET thanks_no=? WHERE id=?');
    for (const item of unnumberedPublic) {
      nextNo += 1;
      assignStmt.run(nextNo, item.id);
    }
  }

  // 感谢之路小屋自定义（仅本人可改，按赞助记录存放）
  db.exec(`CREATE TABLE IF NOT EXISTS support_house_styles (
    record_id TEXT PRIMARY KEY REFERENCES support_records(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    style_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`);

  // 玩家优化建议与 Bug 反馈表（支持手机/电脑/网页端多选，管理工作台一键标记修复/暂缓/拒绝并同步回客户端）
  db.exec(`CREATE TABLE IF NOT EXISTS feedback_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    username TEXT NOT NULL DEFAULT '',
    client_token TEXT NOT NULL DEFAULT '',
    platforms_json TEXT NOT NULL,
    bug_text TEXT NOT NULL DEFAULT '',
    suggestion_text TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT NOT NULL DEFAULT '',
    revision INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    reviewed_at INTEGER,
    request_key TEXT UNIQUE
  );
  CREATE INDEX IF NOT EXISTS feedback_reports_status_idx ON feedback_reports(status, created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS feedback_reports_user_idx ON feedback_reports(user_id, created_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS feedback_reports_token_idx ON feedback_reports(client_token, created_at DESC, id DESC);`);

  const FEEDBACK_PLATFORMS = ['mobile', 'desktop', 'web'];
  const FEEDBACK_STATUSES = ['pending', 'fixed', 'deferred', 'rejected'];
  const FEEDBACK_STATUS_LABELS = { pending: '待处理', fixed: '已修复', deferred: '暂缓', rejected: '拒绝' };
  const parseFeedbackPlatforms = (raw) => {
    if (!Array.isArray(raw)) fail('请选择适用端（手机 / 电脑 / 网页，可多选）', 400, 'FEEDBACK_PLATFORMS_INVALID');
    const list = [...new Set(raw.map((x) => String(x || '').trim()).filter(Boolean))];
    if (!list.length || list.length > 3 || list.some((p) => !FEEDBACK_PLATFORMS.includes(p))) {
      fail('适用端只能从手机、电脑、网页中选择（至少选一项，可多选）', 400, 'FEEDBACK_PLATFORMS_INVALID');
    }
    return FEEDBACK_PLATFORMS.filter((p) => list.includes(p));
  };
  const parseClientToken = (raw) => {
    if (raw === undefined || raw === null || raw === '') return '';
    const v = String(raw).trim();
    if (!/^[A-Za-z0-9_-]{8,96}$/.test(v)) fail('客户端反馈标识格式不正确', 400, 'FEEDBACK_TOKEN_INVALID');
    return v;
  };
  const feedbackView = (row) => {
    if (!row) return null;
    let platforms = [];
    try {
      const parsed = JSON.parse(row.platforms_json || '[]');
      if (Array.isArray(parsed)) platforms = parsed.filter((p) => FEEDBACK_PLATFORMS.includes(p));
    } catch { platforms = []; }
    const bugText = String(row.bug_text || '');
    const suggestionText = String(row.suggestion_text || '');
    const status = FEEDBACK_STATUSES.includes(row.status) ? row.status : 'pending';
    return {
      id: row.id,
      userId: row.user_id || null,
      username: row.username || '暖暖旅人',
      platforms,
      bugText,
      suggestionText,
      kind: bugText && suggestionText ? 'both' : bugText ? 'bug' : 'suggestion',
      status,
      statusLabel: FEEDBACK_STATUS_LABELS[status] || '待处理',
      adminNote: row.admin_note || '',
      revision: Number(row.revision) || 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      reviewedAt: row.reviewed_at || null,
    };
  };

  const fields = (body, keys) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail('请求必须是 JSON 对象');
    for (const key of Object.keys(body)) if (!keys.includes(key)) fail(`不支持的字段：${key}`);
  };
  const getRecord = id => {
    const row = db.prepare('SELECT r.*,u.username FROM support_records r JOIN users u ON u.id=r.user_id WHERE r.id=?').get(id);
    if (!row) fail('赞助记录不存在', 404, 'SUPPORT_NOT_FOUND');
    return row;
  };
  const transaction = fn => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { try { db.exec('ROLLBACK'); } catch { /* preserve original error */ } throw error; }
  };
  const review = (id, body, req) => {
    fields(body, ['status', 'baseRevision', 'reason']);
    if (!['confirmed', 'rejected'].includes(body.status)) fail('审核状态只能是 confirmed 或 rejected');
    if (!Number.isSafeInteger(body.baseRevision) || body.baseRevision < 1) fail('请提供有效的记录版本');
    const reason = body.reason === undefined ? '' : text(body.reason, 300, '审核说明', false);
    if (body.status === 'rejected' && !reason) fail('未确认记录需要填写原因');
    return transaction(() => {
      const row = getRecord(id);
      if (body.baseRevision !== row.revision) fail('记录已被其他页面处理，请刷新后重试', 409, 'SUPPORT_REVISION_CONFLICT', { currentRevision: row.revision });
      if (row.status !== 'pending') fail('这条记录已经处理，请刷新查看当前状态', 409, 'SUPPORT_ALREADY_REVIEWED');
      const now = Date.now();
      const next = { ...row, status: body.status, revision: row.revision + 1, reviewed_at: now, review_reason: reason, reviewed_by: 'admin' };
      // 公开感谢登记时已直接分配「感谢之路」小屋编号；若标记未确认则撤下小屋编号与装扮
      let thanksNo = row.thanks_no ?? null;
      if (body.status === 'confirmed' && row.public_thanks && thanksNo == null) {
        thanksNo = Number(db.prepare('SELECT COALESCE(MAX(thanks_no),0)+1 AS n FROM support_records').get().n);
      } else if (body.status === 'rejected') {
        thanksNo = null;
        db.prepare('DELETE FROM support_house_styles WHERE record_id=?').run(id);
      }
      next.thanks_no = thanksNo;
      db.prepare('UPDATE support_records SET status=?,revision=?,reviewed_at=?,review_reason=?,reviewed_by=?,thanks_no=? WHERE id=? AND status=\'pending\'').run(body.status, next.revision, now, reason, 'admin', thanksNo, id);
      recordAdminAudit(body.status === 'confirmed' ? 'support.confirm' : 'support.reject', row.user_id, { recordId: id, username: row.username, amountFen: row.amount_fen, before: { status: row.status, revision: row.revision }, after: { status: body.status, revision: next.revision }, reason }, req);
      return view(next, { admin: true });
    });
  };

  return async function handleSupport(req, res, url, headers) {
    // 公开感谢名单（支持作者页的 3D 感谢之路）：勾选公开感谢登记后直接出现小屋，未收到款项由管理员后续删除或标记未确认
    if (url.pathname === '/api/support/thanks' && req.method === 'GET') {
      if (url.searchParams.size) fail('不支持查询参数');
      if (limited(`support-thanks:${clientIp(req)}`, 60, 60000)) { send(res, 429, { error: '请求太频繁，请稍后再试' }, headers); return true; }
      const rows = db.prepare(`SELECT r.thanks_no, r.public_name, COALESCE(r.reviewed_at, r.submitted_at) AS since_at, s.style_json
        FROM support_records r LEFT JOIN support_house_styles s ON s.record_id=r.id
        WHERE r.status != 'rejected' AND r.public_thanks=1 AND r.thanks_no IS NOT NULL
        ORDER BY r.thanks_no ASC`).all();
      send(res, 200, { entries: rows.map(row => ({ no: row.thanks_no, name: row.public_name, since: row.since_at, style: parseHouseStyle(row.style_json) })), total: rows.length }, headers);
      return true;
    }
    // 我的感谢之路小屋（登录后可见，登记公开感谢后即可直接布置自己的小屋）
    if (url.pathname === '/api/support/houses' && req.method === 'GET') {
      if (url.searchParams.size) fail('不支持查询参数');
      const user = requireUser(req, res, headers);
      if (!user) return true;
      const rows = db.prepare(`SELECT r.id, r.thanks_no, r.public_name, s.style_json
        FROM support_records r LEFT JOIN support_house_styles s ON s.record_id=r.id
        WHERE r.user_id=? AND r.status != 'rejected' AND r.public_thanks=1 AND r.thanks_no IS NOT NULL
        ORDER BY r.thanks_no ASC`).all(user.id);
      send(res, 200, { houses: rows.map(row => ({ recordId: row.id, thanksNo: row.thanks_no, publicName: row.public_name, style: parseHouseStyle(row.style_json) })) }, headers);
      return true;
    }
    const houseRoute = url.pathname.match(/^\/api\/support\/houses\/([^/]+)$/);
    if (houseRoute && req.method === 'PUT') {
      if (url.searchParams.size) fail('不支持查询参数');
      const user = requireUser(req, res, headers);
      if (!user) return true;
      if (limited(`support-house:${user.id}`, 20, 60000)) { send(res, 429, { error: '保存太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      fields(body, ['style']);
      const style = houseStyle(body.style);
      const recordId = decodeURIComponent(houseRoute[1]);
      const row = db.prepare('SELECT id,status,public_thanks,thanks_no FROM support_records WHERE id=? AND user_id=?').get(recordId, user.id);
      if (!row) fail('小屋不存在', 404, 'SUPPORT_HOUSE_NOT_FOUND');
      if (row.status === 'rejected' || !row.public_thanks || row.thanks_no == null) fail('勾选公开感谢的有效赞助登记才可以布置小屋', 400, 'SUPPORT_HOUSE_NOT_READY');
      db.prepare(`INSERT INTO support_house_styles (record_id,user_id,style_json,updated_at) VALUES (?,?,?,?)
        ON CONFLICT(record_id) DO UPDATE SET style_json=excluded.style_json, updated_at=excluded.updated_at`)
        .run(row.id, user.id, JSON.stringify(style), Date.now());
      send(res, 200, { ok: true, house: { recordId: row.id, thanksNo: row.thanks_no, style } }, headers);
      return true;
    }
    if (url.pathname === '/api/support/me' && req.method === 'GET') {
      if (url.searchParams.size) fail('不支持查询参数');
      const user = requireUser(req, res, headers);
      if (!user) return true;
      send(res, 200, { user: { id: user.id, username: user.username }, ...userSummary(db, user.id), badgeCopy: { title: '小镇暖光', thanks: '感谢名单已上线：勾选公开感谢登记后，你的小屋会直接出现在「支持作者」页的感谢之路上。额外福利仍在规划中，以实际上线公告为准。' } }, headers);
      return true;
    }
    if (url.pathname === '/api/support/records' && req.method === 'POST') {
      if (url.searchParams.size) fail('不支持查询参数');
      const user = requireUser(req, res, headers);
      if (!user) return true;
      if (limited(`support-submit:${user.id}`, 20, 60000)) { send(res, 429, { error: '提交太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      fields(body, ['requestKey', 'amountFen', 'amount', 'paidAt', 'referenceSuffix', 'note', 'publicThanks', 'publicName']);
      const input = {
        requestKey: requestKey(body.requestKey), amountFen: body.amountFen === undefined ? amountFen(body.amount) : amountFen(body.amountFen),
        paidAt: dateMs(body.paidAt), referenceSuffix: reference(body.referenceSuffix), note: body.note === undefined ? '' : text(body.note, 300, '留言', false),
        publicThanks: body.publicThanks === true, publicName: publicName(body.publicName),
      };
      if (body.publicThanks !== undefined && typeof body.publicThanks !== 'boolean') fail('公开感谢选项必须是布尔值');
      if (!input.publicThanks && input.publicName) fail('未选择公开感谢时不能提交公开昵称');
      if (input.publicThanks && !input.publicName) fail('请填写以后用于感谢名单的昵称');
      const existing = db.prepare('SELECT * FROM support_records WHERE user_id=? AND request_key=?').get(user.id, input.requestKey);
      if (existing) {
        const same = existing.amount_fen === input.amountFen && existing.paid_at === input.paidAt && existing.reference_suffix === input.referenceSuffix && existing.note === input.note && !!existing.public_thanks === input.publicThanks && existing.public_name === input.publicName;
        if (!same) fail('提交编号已用于另一笔记录，请刷新后重试', 409, 'SUPPORT_IDEMPOTENCY_CONFLICT');
        send(res, 200, { ok: true, idempotent: true, record: view(existing), ...userSummary(db, user.id) }, headers);
        return true;
      }
      const id = randomUUID(), now = Date.now();
      const row = transaction(() => {
        const thanksNo = input.publicThanks
          ? Number(db.prepare('SELECT COALESCE(MAX(thanks_no),0)+1 AS n FROM support_records').get().n)
          : null;
        const created = { id, user_id: user.id, request_key: input.requestKey, amount_fen: input.amountFen, paid_at: input.paidAt, reference_suffix: input.referenceSuffix, note: input.note, public_thanks: input.publicThanks ? 1 : 0, public_name: input.publicName, thanks_no: thanksNo, status: 'pending', revision: 1, submitted_at: now, reviewed_at: null, review_reason: '', reviewed_by: '' };
        db.prepare(`INSERT INTO support_records (id,user_id,request_key,amount_fen,paid_at,reference_suffix,note,public_thanks,public_name,thanks_no,status,revision,submitted_at,reviewed_at,review_reason,reviewed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .run(id, user.id, input.requestKey, input.amountFen, input.paidAt, input.referenceSuffix, input.note, created.public_thanks, input.publicName, thanksNo, 'pending', 1, now, null, '', '');
        return created;
      });
      recordAdminAudit('support.submit', user.id, { recordId: id, username: user.username, amountFen: input.amountFen, status: 'pending', referenceSuffix: input.referenceSuffix }, req);
      send(res, 201, { ok: true, record: view(row), ...userSummary(db, user.id) }, headers);
      return true;
    }

    // 玩家端：查询本人或本机提交的优化建议与 Bug 反馈及工作台处理状态
    if (url.pathname === '/api/feedback' && req.method === 'GET') {
      const user = typeof authUser === 'function' ? authUser(req) : null;
      const clientToken = parseClientToken(url.searchParams.get('clientToken') || req.headers['x-feedback-token'] || '');
      let rows = [];
      if (user && clientToken) {
        rows = db.prepare('SELECT * FROM feedback_reports WHERE user_id=? OR client_token=? ORDER BY created_at DESC, id DESC LIMIT 50').all(user.id, clientToken);
      } else if (user) {
        rows = db.prepare('SELECT * FROM feedback_reports WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT 50').all(user.id);
      } else if (clientToken) {
        rows = db.prepare('SELECT * FROM feedback_reports WHERE client_token=? ORDER BY created_at DESC, id DESC LIMIT 50').all(clientToken);
      }
      send(res, 200, { ok: true, items: rows.map(feedbackView), serverTime: Date.now() }, headers);
      return true;
    }
    // 玩家端：提交多选端（手机/电脑/网页）的 Bug 与优化方案
    if (url.pathname === '/api/feedback' && req.method === 'POST') {
      if (url.searchParams.size) fail('不支持查询参数');
      const user = typeof authUser === 'function' ? authUser(req) : null;
      const limiterKey = user ? `feedback-submit:user:${user.id}` : `feedback-submit:ip:${clientIp(req)}`;
      if (limited(limiterKey, 15, 60000)) { send(res, 429, { error: '反馈提交太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      fields(body, ['platforms', 'bugText', 'suggestionText', 'clientToken', 'requestKey', 'playerName']);
      const platforms = parseFeedbackPlatforms(body.platforms);
      const bugText = body.bugText === undefined ? '' : text(body.bugText, 1000, 'Bug 描述', false);
      const suggestionText = body.suggestionText === undefined ? '' : text(body.suggestionText, 1000, '优化方案', false);
      if (bugText.length < 2 && suggestionText.length < 2) {
        fail('请至少填写至少 2 个字的 Bug 描述或优化方案', 400, 'FEEDBACK_CONTENT_EMPTY');
      }
      const clientToken = parseClientToken(body.clientToken || req.headers['x-feedback-token'] || '');
      const reqKey = body.requestKey ? requestKey(body.requestKey) : null;
      const username = user ? user.username : (body.playerName ? text(body.playerName, 32, '玩家昵称', false) : '') || '暖暖旅人';
      if (reqKey) {
        const existing = db.prepare('SELECT * FROM feedback_reports WHERE request_key=?').get(reqKey);
        if (existing) {
          const same = existing.platforms_json === JSON.stringify(platforms) && existing.bug_text === bugText && existing.suggestion_text === suggestionText;
          if (!same) fail('提交编号已用于另一条反馈，请刷新后重试', 409, 'FEEDBACK_IDEMPOTENCY_CONFLICT');
          send(res, 200, { ok: true, idempotent: true, item: feedbackView(existing) }, headers);
          return true;
        }
      }
      const id = 'fb_' + randomUUID().replace(/-/g, '').slice(0, 16);
      const now = Date.now();
      const row = {
        id,
        user_id: user ? user.id : null,
        username,
        client_token: clientToken,
        platforms_json: JSON.stringify(platforms),
        bug_text: bugText,
        suggestion_text: suggestionText,
        status: 'pending',
        admin_note: '',
        revision: 1,
        created_at: now,
        updated_at: now,
        reviewed_at: null,
        request_key: reqKey,
      };
      db.prepare(`INSERT INTO feedback_reports (id,user_id,username,client_token,platforms_json,bug_text,suggestion_text,status,admin_note,revision,created_at,updated_at,reviewed_at,request_key)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        row.id, row.user_id, row.username, row.client_token, row.platforms_json, row.bug_text, row.suggestion_text,
        row.status, row.admin_note, row.revision, row.created_at, row.updated_at, row.reviewed_at, row.request_key
      );
      recordAdminAudit('feedback.submit', row.user_id, { feedbackId: id, username: row.username, platforms, hasBug: !!bugText, hasSuggestion: !!suggestionText }, req);
      send(res, 201, { ok: true, item: feedbackView(row) }, headers);
      return true;
    }

    // 管理工作台：查询玩家优化建议与 Bug 反馈表格及统计
    const adminFeedbackCollection = url.pathname === '/api/admin/feedback' && req.method === 'GET';
    const adminFeedbackRoute = url.pathname.match(/^\/api\/admin\/feedback\/([^/]+)$/);
    if (adminFeedbackCollection || adminFeedbackRoute) {
      if (!requireAdmin(req, res, headers)) return true;
      if (adminFeedbackCollection) {
        const filters = require('./workbench-filters');
        filters.allowed(url, ['status', 'platform', 'kind', 'q', 'page', 'pageSize']);
        const status = url.searchParams.get('status') || 'all';
        if (!['all', ...FEEDBACK_STATUSES].includes(status)) fail('反馈状态筛选值不正确');
        const platform = url.searchParams.get('platform') || 'all';
        if (!['all', ...FEEDBACK_PLATFORMS].includes(platform)) fail('适用端筛选值不正确');
        const kind = url.searchParams.get('kind') || 'all';
        if (!['all', 'bug', 'suggestion', 'both'].includes(kind)) fail('反馈类型筛选值不正确');
        const page = filters.integer(url, 'page', 1, 10000, 1);
        const pageSize = filters.integer(url, 'pageSize', 1, 50, 20);
        const q = String(url.searchParams.get('q') || '').trim();
        if (q.length > 80) fail('搜索关键词过长');
        const clauses = [], params = [];
        if (status !== 'all') { clauses.push('status=?'); params.push(status); }
        if (platform !== 'all') { clauses.push('instr(platforms_json, ?)>0'); params.push(`"${platform}"`); }
        if (kind === 'bug' || kind === 'both') clauses.push("length(trim(bug_text))>0");
        if (kind === 'suggestion' || kind === 'both') clauses.push("length(trim(suggestion_text))>0");
        if (q) {
          clauses.push('(instr(lower(username),lower(?))>0 OR instr(lower(id),lower(?))>0 OR instr(lower(bug_text),lower(?))>0 OR instr(lower(suggestion_text),lower(?))>0 OR instr(lower(admin_note),lower(?))>0)');
          params.push(q, q, q, q, q);
        }
        const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';
        const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM feedback_reports ${where}`).get(...params).n);
        const pages = Math.max(1, Math.ceil(total / pageSize));
        const currentPage = Math.min(page, pages);
        const rows = db.prepare(`SELECT * FROM feedback_reports ${where} ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END ASC, created_at DESC, id DESC LIMIT ? OFFSET ?`)
          .all(...params, pageSize, (currentPage - 1) * pageSize);
        const stats = db.prepare(`SELECT COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) AS pending,
          COALESCE(SUM(CASE WHEN status='fixed' THEN 1 ELSE 0 END),0) AS fixed,
          COALESCE(SUM(CASE WHEN status='deferred' THEN 1 ELSE 0 END),0) AS deferred,
          COALESCE(SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END),0) AS rejected
          FROM feedback_reports`).get();
        send(res, 200, {
          items: rows.map(feedbackView),
          page: currentPage,
          pageSize,
          pages,
          total,
          stats: {
            total: Number(stats.total),
            pending: Number(stats.pending),
            fixed: Number(stats.fixed),
            deferred: Number(stats.deferred),
            rejected: Number(stats.rejected),
          },
        }, headers);
        return true;
      }
      const feedbackId = decodeURIComponent(adminFeedbackRoute[1]);
      if (req.method === 'GET') {
        if (url.searchParams.size) fail('不支持查询参数');
        const row = db.prepare('SELECT * FROM feedback_reports WHERE id=?').get(feedbackId);
        if (!row) fail('反馈记录不存在', 404, 'FEEDBACK_NOT_FOUND');
        send(res, 200, { item: feedbackView(row) }, headers);
        return true;
      }
      if (req.method === 'DELETE') {
        if (url.searchParams.size) fail('不支持查询参数');
        transaction(() => {
          const row = db.prepare('SELECT * FROM feedback_reports WHERE id=?').get(feedbackId);
          if (!row) fail('反馈记录不存在', 404, 'FEEDBACK_NOT_FOUND');
          db.prepare('DELETE FROM feedback_reports WHERE id=?').run(feedbackId);
          recordAdminAudit('feedback.delete', row.user_id || null, {
            feedbackId,
            username: row.username,
            status: row.status,
            bugText: row.bug_text,
            suggestionText: row.suggestion_text,
          }, req);
        });
        send(res, 200, { ok: true, deletedId: feedbackId }, headers);
        return true;
      }
      if (req.method !== 'PUT') return false;
      if (url.searchParams.size) fail('不支持查询参数');
      if (limited(`feedback-review:${clientIp(req)}`, 60, 60000)) { send(res, 429, { error: '操作太频繁，请稍后再试' }, headers); return true; }
      const body = await readBody(req);
      fields(body, ['status', 'adminNote', 'baseRevision']);
      if (!FEEDBACK_STATUSES.includes(body.status)) fail('反馈处理状态只能是 pending、fixed、deferred 或 rejected');
      const adminNote = body.adminNote === undefined ? undefined : text(body.adminNote, 300, '工作台处理说明', false);
      if (body.baseRevision !== undefined && (!Number.isSafeInteger(body.baseRevision) || body.baseRevision < 1)) {
        fail('请提供有效的反馈版本号');
      }
      const updated = transaction(() => {
        const row = db.prepare('SELECT * FROM feedback_reports WHERE id=?').get(feedbackId);
        if (!row) fail('反馈记录不存在', 404, 'FEEDBACK_NOT_FOUND');
        if (body.baseRevision !== undefined && body.baseRevision !== row.revision) {
          fail('该反馈已被其他页面更新，请刷新后重试', 409, 'FEEDBACK_REVISION_CONFLICT', { currentRevision: row.revision });
        }
        const now = Date.now();
        const nextNote = adminNote !== undefined ? adminNote : row.admin_note;
        const nextRevision = row.revision + 1;
        const reviewedAt = body.status === 'pending' ? null : now;
        db.prepare('UPDATE feedback_reports SET status=?, admin_note=?, revision=?, updated_at=?, reviewed_at=? WHERE id=?')
          .run(body.status, nextNote, nextRevision, now, reviewedAt, feedbackId);
        const nextRow = { ...row, status: body.status, admin_note: nextNote, revision: nextRevision, updated_at: now, reviewed_at: reviewedAt };
        recordAdminAudit('feedback.review', row.user_id || null, {
          feedbackId,
          username: row.username,
          beforeStatus: row.status,
          status: body.status,
          adminNote: nextNote,
          revision: nextRevision,
        }, req);
        return feedbackView(nextRow);
      });
      send(res, 200, { ok: true, item: updated }, headers);
      return true;
    }

    // 管理工作台：收款账单统计总览与统一账单流水（汇总微信扫码赞助 + 商城会员订单）
    if (url.pathname === '/api/admin/ledger' && req.method === 'GET') {
      if (!requireAdmin(req, res, headers)) return true;
      const filters = require('./workbench-filters');
      filters.allowed(url, ['source', 'status', 'range', 'from', 'to', 'q', 'sort', 'page', 'pageSize']);
      const source = url.searchParams.get('source') || 'all';
      if (!['all', 'support', 'order'].includes(source)) fail('账单来源筛选值不正确');
      const status = url.searchParams.get('status') || 'all';
      if (!['all', 'confirmed', 'pending', 'rejected'].includes(status)) fail('账单状态筛选值不正确');
      const range = url.searchParams.get('range') || 'all';
      if (!['all', 'today', '7d', '30d', 'month'].includes(range)) fail('时间范围预设不正确');
      const sort = url.searchParams.get('sort') || 'newest';
      if (!['newest', 'amountDesc', 'amountAsc'].includes(sort)) fail('排序方式不正确');
      const page = filters.integer(url, 'page', 1, 10000, 1);
      const pageSize = filters.integer(url, 'pageSize', 1, 200, 20);
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      if (q.length > 80) fail('搜索关键词过长');

      const tzOffsetMs = 8 * 3600000;
      const toCnDateStr = (ms) => new Date(Number(ms) + tzOffsetMs).toISOString().slice(0, 10);
      const toCnMonthStr = (ms) => new Date(Number(ms) + tzOffsetMs).toISOString().slice(0, 7);
      const now = Date.now();
      const todayStr = toCnDateStr(now);
      const thisMonthStr = toCnMonthStr(now);
      const cnNowDate = new Date(now + tzOffsetMs);
      const lastMonthDate = new Date(Date.UTC(cnNowDate.getUTCFullYear(), cnNowDate.getUTCMonth() - 1, 1));
      const lastMonthStr = lastMonthDate.toISOString().slice(0, 7);

      let fromMs = null;
      let toMs = null;
      const rawFrom = String(url.searchParams.get('from') || '').trim();
      const rawTo = String(url.searchParams.get('to') || '').trim();
      if (rawFrom) {
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? Date.parse(`${rawFrom}T00:00:00+08:00`) : Number(rawFrom);
        if (!Number.isFinite(parsed)) fail('起始日期格式不正确');
        fromMs = parsed;
      } else if (range === 'today') {
        fromMs = Date.parse(`${todayStr}T00:00:00+08:00`);
      } else if (range === '7d') {
        fromMs = Date.parse(`${todayStr}T00:00:00+08:00`) - 6 * DAY;
      } else if (range === '30d') {
        fromMs = Date.parse(`${todayStr}T00:00:00+08:00`) - 29 * DAY;
      } else if (range === 'month') {
        fromMs = Date.parse(`${thisMonthStr}-01T00:00:00+08:00`);
      }
      if (rawTo) {
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(rawTo) ? Date.parse(`${rawTo}T23:59:59.999+08:00`) : Number(rawTo);
        if (!Number.isFinite(parsed)) fail('结束日期格式不正确');
        toMs = parsed;
      }
      if (fromMs !== null && toMs !== null && fromMs > toMs) fail('起始日期不能晚于结束日期');

      const supportRows = db.prepare('SELECT r.*, u.username FROM support_records r JOIN users u ON u.id=r.user_id ORDER BY r.paid_at DESC, r.submitted_at DESC').all();
      const hasBillingOrders = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='billing_orders'").get();
      const orderRows = hasBillingOrders
        ? db.prepare('SELECT o.*, u.username FROM billing_orders o LEFT JOIN users u ON u.id=o.user_id ORDER BY COALESCE(o.paid_at, o.created_at) DESC').all()
        : [];

      const summary = {
        totalRevenueFen: 0,
        totalRevenueCount: 0,
        todayRevenueFen: 0,
        todayRevenueCount: 0,
        todayPendingFen: 0,
        todayPendingCount: 0,
        monthRevenueFen: 0,
        monthRevenueCount: 0,
        lastMonthRevenueFen: 0,
        support: {
          confirmedFen: 0,
          confirmedCount: 0,
          pendingFen: 0,
          pendingCount: 0,
          rejectedFen: 0,
          rejectedCount: 0,
          avgConfirmedFen: 0,
          maxConfirmedFen: 0,
          supporterCount: 0,
        },
        orders: {
          paidFen: 0,
          paidCount: 0,
          pendingFen: 0,
          pendingCount: 0,
          refundReviewCount: 0,
        },
      };

      const monthsMap = new Map();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(Date.UTC(cnNowDate.getUTCFullYear(), cnNowDate.getUTCMonth() - i, 1));
        const mKey = d.toISOString().slice(0, 7);
        monthsMap.set(mKey, {
          month: mKey,
          confirmedSupportFen: 0,
          confirmedSupportCount: 0,
          pendingSupportFen: 0,
          pendingSupportCount: 0,
          paidOrderFen: 0,
          paidOrderCount: 0,
          totalConfirmedFen: 0,
        });
      }

      const daysMap = new Map();
      const todayStartMs = Date.parse(`${todayStr}T00:00:00+08:00`);
      for (let i = 13; i >= 0; i--) {
        const dStr = toCnDateStr(todayStartMs - i * DAY);
        daysMap.set(dStr, {
          day: dStr,
          label: dStr.slice(5),
          confirmedSupportFen: 0,
          pendingSupportFen: 0,
          paidOrderFen: 0,
          totalConfirmedFen: 0,
          count: 0,
        });
      }

      const supporterMap = new Map();
      const confirmedUserSet = new Set();
      const amountBuckets = [
        { key: 'tier1', label: '¥10 以下', minFen: 1, maxFen: 999, count: 0, totalFen: 0 },
        { key: 'tier2', label: '¥10 – ¥29', minFen: 1000, maxFen: 2999, count: 0, totalFen: 0 },
        { key: 'tier3', label: '¥30 – ¥67', minFen: 3000, maxFen: 6799, count: 0, totalFen: 0 },
        { key: 'tier4', label: '¥68 及以上', minFen: 6800, maxFen: Infinity, count: 0, totalFen: 0 },
      ];

      const unifiedItems = [];

      for (const r of supportRows) {
        const fen = Number(r.amount_fen) || 0;
        const ts = Number(r.paid_at || r.submitted_at) || 0;
        const dayStr = toCnDateStr(ts);
        const monthStr = toCnMonthStr(ts);
        const mBucket = monthsMap.get(monthStr);
        const dBucket = daysMap.get(dayStr);

        if (r.status === 'confirmed') {
          summary.support.confirmedFen += fen;
          summary.support.confirmedCount += 1;
          if (fen > summary.support.maxConfirmedFen) summary.support.maxConfirmedFen = fen;
          confirmedUserSet.add(r.user_id);
          summary.totalRevenueFen += fen;
          summary.totalRevenueCount += 1;
          if (dayStr === todayStr) {
            summary.todayRevenueFen += fen;
            summary.todayRevenueCount += 1;
          }
          if (monthStr === thisMonthStr) {
            summary.monthRevenueFen += fen;
            summary.monthRevenueCount += 1;
          } else if (monthStr === lastMonthStr) {
            summary.lastMonthRevenueFen += fen;
          }
          if (mBucket) {
            mBucket.confirmedSupportFen += fen;
            mBucket.confirmedSupportCount += 1;
            mBucket.totalConfirmedFen += fen;
          }
          if (dBucket) {
            dBucket.confirmedSupportFen += fen;
            dBucket.totalConfirmedFen += fen;
            dBucket.count += 1;
          }
        } else if (r.status === 'pending') {
          summary.support.pendingFen += fen;
          summary.support.pendingCount += 1;
          if (dayStr === todayStr || toCnDateStr(r.submitted_at) === todayStr) {
            summary.todayPendingFen += fen;
            summary.todayPendingCount += 1;
          }
          if (mBucket) {
            mBucket.pendingSupportFen += fen;
            mBucket.pendingSupportCount += 1;
          }
          if (dBucket) {
            dBucket.pendingSupportFen += fen;
          }
        } else {
          summary.support.rejectedFen += fen;
          summary.support.rejectedCount += 1;
        }

        if (r.status !== 'rejected') {
          for (const b of amountBuckets) {
            if (fen >= b.minFen && fen <= b.maxFen) {
              b.count += 1;
              b.totalFen += fen;
              break;
            }
          }
          const sup = supporterMap.get(r.user_id) || {
            userId: r.user_id,
            username: r.username || '居民',
            publicName: r.public_name || '',
            thanksNo: null,
            confirmedFen: 0,
            pendingFen: 0,
            totalFen: 0,
            recordCount: 0,
            lastPaidAt: 0,
          };
          if (r.status === 'confirmed') sup.confirmedFen += fen;
          else sup.pendingFen += fen;
          sup.totalFen += fen;
          sup.recordCount += 1;
          if (r.thanks_no && (!sup.thanksNo || r.thanks_no < sup.thanksNo)) sup.thanksNo = r.thanks_no;
          if (!sup.publicName && r.public_name) sup.publicName = r.public_name;
          if (ts > sup.lastPaidAt) sup.lastPaidAt = ts;
          supporterMap.set(r.user_id, sup);
        }

        unifiedItems.push({
          id: r.id,
          source: 'support',
          sourceLabel: '微信赞助',
          channelLabel: '微信收款码',
          userId: r.user_id,
          username: r.username || '',
          publicName: r.public_name || '',
          thanksNo: r.thanks_no ?? null,
          amountFen: fen,
          status: r.status,
          rawStatus: r.status,
          statusLabel: r.status === 'confirmed' ? '已到账' : r.status === 'pending' ? '待核对' : '未确认',
          referenceSuffix: r.reference_suffix || '',
          title: r.note ? `留言：${r.note}` : '自愿支持暖暖小镇',
          note: r.note || '',
          reviewReason: r.review_reason || '',
          paidAt: ts,
          submittedAt: Number(r.submitted_at) || ts,
          reviewedAt: r.reviewed_at || null,
          revision: Number(r.revision) || 1,
        });
      }

      for (const o of orderRows) {
        const fen = Number(o.amount_fen) || 0;
        const ts = Number(o.paid_at || o.created_at) || 0;
        const dayStr = toCnDateStr(ts);
        const monthStr = toCnMonthStr(ts);
        const mBucket = monthsMap.get(monthStr);
        const dBucket = daysMap.get(dayStr);
        const normStatus = o.status === 'PAID'
          ? 'confirmed'
          : (o.status === 'PENDING' || o.status === 'REFUND_REVIEW')
            ? 'pending'
            : 'rejected';

        if (o.status === 'PAID') {
          summary.orders.paidFen += fen;
          summary.orders.paidCount += 1;
          summary.totalRevenueFen += fen;
          summary.totalRevenueCount += 1;
          if (dayStr === todayStr) {
            summary.todayRevenueFen += fen;
            summary.todayRevenueCount += 1;
          }
          if (monthStr === thisMonthStr) {
            summary.monthRevenueFen += fen;
            summary.monthRevenueCount += 1;
          } else if (monthStr === lastMonthStr) {
            summary.lastMonthRevenueFen += fen;
          }
          if (mBucket) {
            mBucket.paidOrderFen += fen;
            mBucket.paidOrderCount += 1;
            mBucket.totalConfirmedFen += fen;
          }
          if (dBucket) {
            dBucket.paidOrderFen += fen;
            dBucket.totalConfirmedFen += fen;
            dBucket.count += 1;
          }
        } else if (o.status === 'REFUND_REVIEW') {
          summary.orders.refundReviewCount += 1;
          summary.orders.pendingFen += fen;
        } else if (o.status === 'PENDING') {
          summary.orders.pendingCount += 1;
          summary.orders.pendingFen += fen;
        }

        const tradeSuffix = String(o.out_trade_no || o.id || '').slice(-4);
        unifiedItems.push({
          id: o.id,
          outTradeNo: o.out_trade_no || o.id,
          source: 'order',
          sourceLabel: '会员订单',
          channelLabel: o.channel === 'alipay' ? '支付宝' : o.channel === 'wechat' ? '微信支付' : (o.channel || '在线支付'),
          userId: o.user_id || null,
          username: o.username || '居民',
          publicName: '',
          thanksNo: null,
          amountFen: fen,
          status: normStatus,
          rawStatus: o.status,
          statusLabel: o.status === 'PAID' ? '已支付' : o.status === 'REFUND_REVIEW' ? '退款待核' : o.status === 'PENDING' ? '待支付' : '已关闭',
          referenceSuffix: tradeSuffix,
          title: o.description || o.sku || '小镇星使会员订单',
          note: o.out_trade_no ? `商户单号 ${o.out_trade_no}` : '',
          reviewReason: o.last_error || '',
          paidAt: ts,
          submittedAt: Number(o.created_at) || ts,
          reviewedAt: o.paid_at || null,
          revision: 1,
        });
      }

      summary.support.supporterCount = supporterMap.size || confirmedUserSet.size;
      summary.support.avgConfirmedFen = summary.support.confirmedCount > 0
        ? Math.round(summary.support.confirmedFen / summary.support.confirmedCount)
        : 0;

      const filtered = unifiedItems.filter((item) => {
        if (source !== 'all' && item.source !== source) return false;
        if (status !== 'all' && item.status !== status) return false;
        if (fromMs !== null && item.paidAt < fromMs) return false;
        if (toMs !== null && item.paidAt > toMs) return false;
        if (q) {
          const hay = `${item.username} ${item.publicName} ${item.referenceSuffix} ${item.id} ${item.outTradeNo || ''} ${item.title} ${item.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      filtered.sort((a, b) => {
        if (sort === 'amountDesc') return (b.amountFen - a.amountFen) || (b.paidAt - a.paidAt);
        if (sort === 'amountAsc') return (a.amountFen - b.amountFen) || (b.paidAt - a.paidAt);
        return (b.paidAt - a.paidAt) || (b.submittedAt - a.submittedAt);
      });

      const filteredStats = filtered.reduce((acc, item) => {
        acc.totalCount += 1;
        acc.totalFen += item.amountFen;
        if (item.status === 'confirmed') {
          acc.confirmedCount += 1;
          acc.confirmedFen += item.amountFen;
        } else if (item.status === 'pending') {
          acc.pendingCount += 1;
          acc.pendingFen += item.amountFen;
        }
        return acc;
      }, { totalCount: 0, totalFen: 0, confirmedCount: 0, confirmedFen: 0, pendingCount: 0, pendingFen: 0 });

      const total = filtered.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const currentPage = Math.min(page, pages);
      const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

      const topSupporters = [...supporterMap.values()]
        .sort((a, b) => (b.confirmedFen - a.confirmedFen) || (b.totalFen - a.totalFen) || (b.lastPaidAt - a.lastPaidAt))
        .slice(0, 10);

      send(res, 200, {
        ok: true,
        summary,
        filteredStats,
        monthlySeries: [...monthsMap.values()],
        dailySeries: [...daysMap.values()],
        amountBuckets: amountBuckets.map(({ key, label, count, totalFen }) => ({ key, label, count, totalFen })),
        topSupporters,
        items: pageItems,
        page: currentPage,
        pageSize,
        pages,
        total,
      }, headers);
      return true;
    }

    const adminCollection = url.pathname === '/api/admin/support' && req.method === 'GET';
    const adminRoute = url.pathname.match(/^\/api\/admin\/support\/([^/]+)$/);
    if (!adminCollection && !adminRoute) return false;
    if (!requireAdmin(req, res, headers)) return true;
    if (adminCollection) {
      const filters = require('./workbench-filters');
      const status = url.searchParams.get('status') || 'pending';
      if (!['pending', 'confirmed', 'rejected', 'all'].includes(status)) fail('筛选状态不正确');
      filters.allowed(url, ['status','page','pageSize','q',...filters.supportKeys]);
      const page = filters.integer(url,'page',1,10000,1);
      const pageSize = filters.integer(url,'pageSize',1,50,20);
      const q = String(url.searchParams.get('q') || '').trim();
      if (!Number.isSafeInteger(page) || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50 || q.length > 80) fail('分页或查询条件不正确');
      const clauses = [], params = [];
      if (status !== 'all') { clauses.push('r.status=?'); params.push(status); }
      if (q) { clauses.push('(instr(lower(u.username),lower(?))>0 OR instr(r.id,?)>0)'); params.push(q, q); }
      const extra=filters.support(url); clauses.push(...extra.conditions); params.push(...extra.params);
      const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';
      const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM support_records r JOIN users u ON u.id=r.user_id ${where}`).get(...params).n);
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const currentPage = Math.min(page, pages);
      const rows = db.prepare(`SELECT r.*,u.username FROM support_records r JOIN users u ON u.id=r.user_id ${where} ORDER BY ${extra.order} LIMIT ? OFFSET ?`).all(...params, pageSize, (currentPage - 1) * pageSize);
      const stats = db.prepare(`SELECT COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) AS pending,
        COALESCE(SUM(CASE WHEN status='confirmed' THEN 1 ELSE 0 END),0) AS confirmed,
        COALESCE(SUM(CASE WHEN status='rejected' THEN 1 ELSE 0 END),0) AS rejected,
        COALESCE(SUM(CASE WHEN status='confirmed' THEN amount_fen ELSE 0 END),0) AS confirmedFen
        FROM support_records`).get();
      send(res, 200, { records: rows.map(row => view(row, { admin: true })), page: currentPage, pageSize, pages, total, stats: { total: Number(stats.total), pending: Number(stats.pending), confirmed: Number(stats.confirmed), rejected: Number(stats.rejected), confirmedFen: Number(stats.confirmedFen) } }, headers);
      return true;
    }
    if (req.method === 'GET') {
      if (url.searchParams.size) fail('不支持查询参数');
      send(res, 200, { record: view(getRecord(decodeURIComponent(adminRoute[1])), { admin: true }) }, headers);
      return true;
    }
    if (req.method === 'DELETE') {
      if (url.searchParams.size) fail('不支持查询参数');
      const recordId = decodeURIComponent(adminRoute[1]);
      transaction(() => {
        const row = getRecord(recordId);
        db.prepare('DELETE FROM support_house_styles WHERE record_id=?').run(recordId);
        db.prepare('DELETE FROM support_records WHERE id=?').run(recordId);
        recordAdminAudit('support.delete', row.user_id, {
          recordId,
          username: row.username,
          amountFen: row.amount_fen,
          status: row.status,
          referenceSuffix: row.reference_suffix,
        }, req);
      });
      send(res, 200, { ok: true, deletedId: recordId }, headers);
      return true;
    }
    if (req.method !== 'PUT') return false;
    if (url.searchParams.size) fail('不支持查询参数');
    if (limited(`support-review:${clientIp(req)}`, 30, 60000)) { send(res, 429, { error: '审核操作太频繁，请稍后再试' }, headers); return true; }
    const record = review(decodeURIComponent(adminRoute[1]), await readBody(req), req);
    send(res, 200, { ok: true, record }, headers);
    return true;
  };
}

module.exports = { createSupportModule, userSummary, amountFen, dateMs, reference };
