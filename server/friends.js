// 玩家好友系统与好友私聊/在线状态/房间邀请接口。
// 使用与 auth-api 相同的 SQLite 数据库存储好友关系与私聊留言；在线状态与当前联机房间保存在内存中。
const crypto = require('node:crypto');
const { createFriendDishes } = require('./friend-dishes');
const { createFriendBlocks } = require('./friend-blocks');

const PRESENCE_TTL_MS = 45_000;
const MAX_NOTE_LEN = 40;
const MAX_MSG_LEN = 120;
const ALLOWED_ZONES = new Set(['town', 'home', 'house', 'farm', 'orchard', 'build', 'dye', 'shop', 'nhome']);
const ALLOWED_ROOM_KINDS = new Set(['visit', 'dye', 'shop']);
const ALLOWED_SHOPS = new Set(['flower', 'bakery', 'fish', 'cafe', 'tailor', 'bistro']);
const RATE_LIMITS = Object.freeze({
  summary: [60, 60000],
  search: [60, 60000],
  request: [20, 60000],
  respond: [30, 60000],
  remove: [20, 60000],
  block: [20, 60000],
  messagesRead: [60, 60000],
  messagesWrite: [60, 60000],
  dishes: [20, 60000],
  presence: [20, 60000],
});

function cleanText(raw, maxLen = MAX_MSG_LEN) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanOutfit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const k of ['hair', 'dress', 'Outer', 'outer', 'shoes', 'acc', 'back', 'bag', 'hat']) {
    if (typeof raw[k] === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(raw[k])) out[k] = raw[k];
  }
  return Object.keys(out).length ? out : null;
}

function cleanActiveRoom(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = String(raw.kind || '');
  const code = String(raw.code || '').trim();
  if (!ALLOWED_ROOM_KINDS.has(kind) || !/^\d{6}$/.test(code)) return null;
  const shop = ALLOWED_SHOPS.has(String(raw.shop || '')) ? String(raw.shop) : '';
  const mode = typeof raw.mode === 'string' && /^[a-z0-9_-]{1,24}$/i.test(raw.mode) ? raw.mode : '';
  const label = cleanText(raw.label || (kind === 'visit' ? '后院迎客' : kind === 'dye' ? '奇想染坊' : '双人开店'), 24);
  return { kind, code, shop, mode, label };
}

const RESERVED_MEAL = /^\[料理礼盒:/;

function rateLimited(userId, key, limited) {
  const rule = RATE_LIMITS[key];
  return !!rule && typeof limited === 'function' && limited(`friends:${key}:${userId}`, rule[0], rule[1]);
}

function orderedPair(id1, id2) {
  return id1 < id2 ? [id1, id2] : [id2, id1];
}

function createFriendsModule({ db, send, readBody, requireUser, limited, hasEntitlement, validateSave }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      user_a TEXT NOT NULL,
      user_b TEXT NOT NULL,
      status TEXT NOT NULL,
      requester_id TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(user_a, user_b),
      FOREIGN KEY(user_a) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(user_b) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_friendships_a ON friendships(user_a, status);
    CREATE INDEX IF NOT EXISTS idx_friendships_b ON friendships(user_b, status);

    CREATE TABLE IF NOT EXISTS friend_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      receiver_id TEXT NOT NULL,
      text TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'text',
      meta_json TEXT,
      read_at INTEGER,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(receiver_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_friend_msg_pair ON friend_messages(sender_id, receiver_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_friend_msg_recv ON friend_messages(receiver_id, read_at, created_at DESC);
  `);

  const presenceMap = new Map();
  const blocks = createFriendBlocks(db);
  const meals = createFriendDishes({db,hasEntitlement,isAcceptedFriend,validateSave});

  function touchPresence(userId, patch = null) {
    const now = Date.now();
    const prev = presenceMap.get(userId) || {
      updatedAt: now,
      zone: 'town',
      statusText: '在小镇漫步',
      outfit: null,
      activeRoom: null,
    };
    const next = { ...prev, updatedAt: now };
    if (patch && typeof patch === 'object') {
      if (typeof patch.zone === 'string' && ALLOWED_ZONES.has(patch.zone)) next.zone = patch.zone;
      if (typeof patch.statusText === 'string') {
        const st = cleanText(patch.statusText, 28);
        if (st) next.statusText = st;
      }
      if ('outfit' in patch) next.outfit = cleanOutfit(patch.outfit) || next.outfit;
      if ('activeRoom' in patch) next.activeRoom = cleanActiveRoom(patch.activeRoom);
    }
    presenceMap.set(userId, next);
    return next;
  }

  function getPresenceView(userId) {
    const p = presenceMap.get(userId);
    const now = Date.now();
    const online = !!p && (now - p.updatedAt) < PRESENCE_TTL_MS;
    if (!online) {
      return {
        online: false,
        zone: 'town',
        statusText: '离线',
        outfit: p?.outfit || null,
        activeRoom: null,
        lastSeenAt: p?.updatedAt || null,
      };
    }
    return {
      online: true,
      zone: p.zone || 'town',
      statusText: p.activeRoom ? `${p.activeRoom.label} · 房号 ${p.activeRoom.code}` : (p.statusText || '在小镇漫步'),
      outfit: p.outfit || null,
      activeRoom: p.activeRoom || null,
      lastSeenAt: p.updatedAt,
    };
  }

  function findUserByUsername(username) {
    return db.prepare(
      'SELECT id, username, created_at FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1'
    ).get(String(username || '').trim());
  }

  function findUserById(id) {
    return db.prepare(
      'SELECT id, username, created_at FROM users WHERE id = ? LIMIT 1'
    ).get(String(id || '').trim());
  }

  // 双向会话分别沿现有索引取最新一条，同毫秒的消息按私聊页的写入顺序决定先后。
  const summaryRows = db.prepare(`
    WITH unread AS (
      SELECT sender_id, COUNT(*) AS cnt FROM friend_messages
       WHERE receiver_id = $me AND read_at IS NULL GROUP BY sender_id
    )
    SELECT f.id, f.status, f.requester_id, f.note, f.created_at, f.updated_at,
           peer.id AS peer_id, peer.username, unread.cnt,
           m.id AS message_id, m.sender_id, m.text, m.kind, m.meta_json, m.created_at AS sent_at
      FROM contactable_friendships f
      JOIN users peer ON peer.id = CASE WHEN f.user_a = $me THEN f.user_b ELSE f.user_a END
      LEFT JOIN unread ON unread.sender_id = peer.id
      LEFT JOIN friend_messages m ON m.rowid = CASE WHEN f.status = 'accepted' THEN (
        SELECT seq FROM (
          SELECT rowid AS seq, created_at FROM friend_messages WHERE sender_id = f.user_a AND receiver_id = f.user_b
          UNION ALL
          SELECT rowid AS seq, created_at FROM friend_messages WHERE sender_id = f.user_b AND receiver_id = f.user_a
          ORDER BY created_at DESC, seq DESC LIMIT 1
        )
      ) END
     WHERE f.user_a = $me OR f.user_b = $me
     UNION ALL
    SELECT b.block_id, 'blocked', NULL, NULL, b.created_at, b.created_at,
           peer.id, peer.username, 0, NULL, NULL, NULL, NULL, NULL, NULL
      FROM friend_blocks b JOIN users peer ON peer.id=b.peer_id
     WHERE b.owner_id=$me
     ORDER BY updated_at DESC
  `);

  const searchRows = db.prepare(`
    WITH matches AS (
      SELECT id, username, created_at, LOWER(username) = LOWER($q) AS exact
        FROM users
       WHERE id != $me AND LOWER(username) LIKE LOWER($pattern) ESCAPE '\\'
          AND NOT EXISTS (SELECT 1 FROM friend_blocks b
               WHERE (b.owner_id=$me AND b.peer_id=users.id) OR (b.owner_id=users.id AND b.peer_id=$me))
       ORDER BY exact DESC, created_at DESC LIMIT 12
    )
    SELECT u.id, u.username, f.status, f.requester_id
      FROM matches u
      LEFT JOIN friendships f ON f.user_a = min($me, u.id) AND f.user_b = max($me, u.id)
     ORDER BY u.exact DESC, u.created_at DESC
  `);

  // 等待领取的礼盒可能早于最近 60 条消息。按最早送达优先补回，收下后下一页可见。
  const conversationRows = db.prepare(`
    WITH recent AS (
      SELECT rowid AS seq, created_at FROM friend_messages WHERE sender_id = $me AND receiver_id = $peer
      UNION ALL
      SELECT rowid AS seq, created_at FROM friend_messages WHERE sender_id = $peer AND receiver_id = $me
      ORDER BY created_at DESC, seq DESC LIMIT 60
    ), waiting AS (
      SELECT m.rowid AS seq FROM friend_dish_gifts g
        JOIN friend_messages m ON m.id = g.message_id AND m.sender_id = g.sender_id AND m.receiver_id = g.receiver_id
       WHERE g.receiver_id = $me AND g.sender_id = $peer AND g.claimed_at IS NULL ORDER BY g.rowid LIMIT 60
    )
    SELECT m.id,m.sender_id,m.receiver_id,m.text,m.kind,m.meta_json,m.read_at,m.created_at,
           g.dish_key,g.dish_name,g.claimed_at
      FROM friend_messages m
      LEFT JOIN friend_dish_gifts g ON g.message_id=m.id
        AND g.sender_id=m.sender_id AND g.receiver_id=m.receiver_id
     WHERE m.rowid IN (SELECT seq FROM recent UNION SELECT seq FROM waiting)
     ORDER BY m.created_at, m.rowid
  `);

  function buildSummaryFor(userId) {
    const rows = summaryRows.all({ me: userId });

    const friends = [];
    const incoming = [];
    const outgoing = [];
    const blocked = [];
    let unreadTotal = 0;

    for (const r of rows) {
      const peerId = r.peer_id;
      if (r.status === 'blocked') {
        blocked.push({ blockId:r.id, userId:peerId, username:r.username });
        continue;
      }
      const presence = getPresenceView(peerId);

      if (r.status === 'accepted') {
        const unreadCount = Number(r.cnt) || 0;
        unreadTotal += unreadCount;
        const lastMessage = r.message_id ? {
          id: r.message_id,
          senderId: r.sender_id,
          text: r.text,
          kind: r.kind,
          meta: meals.messageMeta(r),
          createdAt: r.sent_at,
        } : null;
        friends.push({
          friendshipId: r.id,
          userId: peerId,
          username: r.username,
          sinceAt: r.updated_at,
          unreadCount,
          lastMessage,
          ...presence,
        });
      } else if (r.status === 'pending') {
        const item = {
          requestId: r.id,
          userId: peerId,
          username: r.username,
          note: r.note || '',
          createdAt: r.created_at,
          ...presence,
        };
        if (r.requester_id === userId) outgoing.push(item);
        else incoming.push(item);
      }
    }

    // 在线好友优先，其次有未读消息，再按最近联系排序
    friends.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      const ta = a.lastMessage?.createdAt || a.sinceAt || 0;
      const tb = b.lastMessage?.createdAt || b.sinceAt || 0;
      return tb - ta;
    });

    return {
      ok: true,
      friends,
      incoming,
      outgoing,
      blocked,
      unreadTotal,
      incomingCount: incoming.length,
    };
  }

  function isAcceptedFriend(userId, peerId) {
    const [a, b] = orderedPair(userId, peerId);
    const row = db.prepare(
      'SELECT status FROM contactable_friendships WHERE user_a = ? AND user_b = ? LIMIT 1'
    ).get(a, b);
    return row?.status === 'accepted';
  }

  async function handle(req, res, url, headers) {
    const p = url.pathname;
    const m = req.method || 'GET';
    if (!p.startsWith('/api/friends/')) return false;

    const sendJson = (r, status, payload) => send(r, status, payload, headers);
    const user = requireUser(req, res, headers);
    if (!user) return true;
    const rejectIfLimited = (key) => {
      if (!rateLimited(user.id, key, limited)) return false;
      sendJson(res, 429, { error: '好友服务请求太频繁，请稍后再试' });
      return true;
    };

    if (p === '/api/friends/summary' && m === 'GET') {
      if (rejectIfLimited('summary')) return true;
      touchPresence(user.id);
      sendJson(res, 200, buildSummaryFor(user.id));
      return true;
    }

    if (p === '/api/friends/search' && m === 'GET') {
      if (rejectIfLimited('search')) return true;
      touchPresence(user.id);
      const q = cleanText(url.searchParams.get('q') || '', 32);
      if (!q) {
        sendJson(res, 200, { ok: true, users: [] });
        return true;
      }
      const escaped = q.replace(/[%_\\]/g, '\\$&');
      const candidates = searchRows.all({ me: user.id, pattern: `%${escaped}%`, q });

      const users = candidates.map(u => {
        let relation = 'none';
        if (u.status === 'accepted') relation = 'friend';
        else if (u.status === 'pending') relation = u.requester_id === user.id ? 'outgoing' : 'incoming';
        return {
          userId: u.id,
          username: u.username,
          relation,
          ...getPresenceView(u.id),
        };
      });
      sendJson(res, 200, { ok: true, users });
      return true;
    }

    if (p === '/api/friends/request' && m === 'POST') {
      if (rejectIfLimited('request')) return true;
      const body = await readBody(req);
      touchPresence(user.id);
      const targetUser = body.userId
        ? findUserById(body.userId)
        : findUserByUsername(body.username);
      if (!targetUser || blocks.hidden(user.id, targetUser.id)) {
        sendJson(res, 404, { error: '未找到该玩家账号，请核对用户名' });
        return true;
      }
      if (targetUser.id === user.id) {
        sendJson(res, 400, { error: '不能添加自己为好友哦' });
        return true;
      }
      const note = cleanText(body.note || '', MAX_NOTE_LEN);
      const [a, b] = orderedPair(user.id, targetUser.id);
      const now = Date.now();
      const existing = db.prepare(
        'SELECT id, status, requester_id FROM friendships WHERE user_a = ? AND user_b = ? LIMIT 1'
      ).get(a, b);

      if (existing) {
        if (existing.status === 'accepted') {
          sendJson(res, 200, { ok: true, status: 'accepted', alreadyFriends: true, target: { userId: targetUser.id, username: targetUser.username } });
          return true;
        }
        if (existing.requester_id !== user.id) {
          // 对方已经向我发过申请，直接互相成为好友
          db.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?')
            .run('accepted', now, existing.id);
          sendJson(res, 200, { ok: true, status: 'accepted', autoAccepted: true, target: { userId: targetUser.id, username: targetUser.username } });
          return true;
        }
        db.prepare('UPDATE friendships SET note = ?, updated_at = ? WHERE id = ?')
          .run(note, now, existing.id);
        sendJson(res, 200, { ok: true, status: 'pending', target: { userId: targetUser.id, username: targetUser.username } });
        return true;
      }

      const id = `fr_${crypto.randomUUID()}`;
      db.prepare(`
        INSERT INTO friendships (id, user_a, user_b, status, requester_id, note, created_at, updated_at)
        VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)
      `).run(id, a, b, user.id, note, now, now);

      sendJson(res, 200, { ok: true, status: 'pending', target: { userId: targetUser.id, username: targetUser.username } });
      return true;
    }

    if (p === '/api/friends/respond' && m === 'POST') {
      if (rejectIfLimited('respond')) return true;
      const body = await readBody(req);
      touchPresence(user.id);
      const peerId = String(body.userId || '').trim();
      const action = String(body.action || '');
      if (!peerId || !['accept', 'reject'].includes(action)) {
        sendJson(res, 400, { error: '操作参数不正确' });
        return true;
      }
      const [a, b] = orderedPair(user.id, peerId);
      const existing = db.prepare(
        'SELECT id, status, requester_id FROM friendships WHERE user_a = ? AND user_b = ? LIMIT 1'
      ).get(a, b);
      if (!existing || blocks.hidden(user.id, peerId)) {
        sendJson(res, 404, { error: '没有找到对应的好友申请' });
        return true;
      }
      if (action === 'accept') {
        if (existing.status === 'accepted') {
          sendJson(res, 200, { ok: true, status: 'accepted' });
          return true;
        }
        if (existing.requester_id === user.id) {
          sendJson(res, 400, { error: '需要对方同意你的好友申请' });
          return true;
        }
        const now = Date.now();
        db.prepare('UPDATE friendships SET status = ?, updated_at = ? WHERE id = ?')
          .run('accepted', now, existing.id);
        // 自动发一条成为好友的问候消息
        const msgId = `fmsg_${crypto.randomUUID()}`;
        db.prepare(`
          INSERT INTO friend_messages (id, sender_id, receiver_id, text, kind, meta_json, read_at, created_at)
          VALUES (?, ?, ?, ?, 'text', NULL, NULL, ?)
        `).run(msgId, user.id, peerId, '我们已经成为小镇好友啦，常来串门一起玩吧！✨', now);
        sendJson(res, 200, { ok: true, status: 'accepted' });
        return true;
      }
      db.prepare('DELETE FROM friendships WHERE id = ?').run(existing.id);
      sendJson(res, 200, { ok: true, status: 'rejected' });
      return true;
    }

    if (p === '/api/friends/block' && m === 'POST') {
      if (rejectIfLimited('block')) return true;
      const body = await readBody(req);
      if (!blocks.update(user.id, body)) {
        sendJson(res, 409, { error: '好友或屏蔽记录已变化，请刷新后再确认。' });
        return true;
      }
      sendJson(res, 200, { ok:true, blocked:body.blocked, userId:body.userId, summary:buildSummaryFor(user.id) });
      return true;
    }

    if (p === '/api/friends/remove' && m === 'POST') {
      if (rejectIfLimited('remove')) return true;
      const body = await readBody(req);
      touchPresence(user.id);
      const peerId = String(body.userId || '').trim();
      if (!peerId) {
        sendJson(res, 400, { error: '请选择要解除的好友' });
        return true;
      }
      const [a, b] = orderedPair(user.id, peerId);
      db.prepare('DELETE FROM friendships WHERE user_a = ? AND user_b = ?').run(a, b);
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (m==='POST' && (p==='/api/friends/dishes/send' || p==='/api/friends/dishes/claim')) {
      if (rejectIfLimited('dishes')) return true;
      const body = await readBody(req);
      const result = p.endsWith('/send') ? meals.sendDish(user,body) : meals.claimDish(user,body);
      sendJson(res,200,result);
      return true;
    }

    if (p === '/api/friends/messages' && m === 'GET') {
      if (rejectIfLimited('messagesRead')) return true;
      touchPresence(user.id);
      const friendId = String(url.searchParams.get('friendId') || '').trim();
      if (!friendId || !isAcceptedFriend(user.id, friendId)) {
        sendJson(res, 403, { error: '你们还不是好友，暂时不能查看私聊记录' });
        return true;
      }
      const now = Date.now();
      db.prepare(`
        UPDATE friend_messages
           SET read_at = ?
         WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL
      `).run(now, friendId, user.id);

      const peer = findUserById(friendId);
      const rows = conversationRows.all({ me: user.id, peer: friendId });

      const messages = rows.map(r => {
        const meta = meals.messageMeta(r);
        return {
          id: r.id,
          senderId: r.sender_id,
          senderName: r.sender_id === user.id ? user.username : (peer?.username || '好友'),
          receiverId: r.receiver_id,
          text: r.text,
          kind: r.kind || 'text',
          meta,
          readAt: r.read_at,
          createdAt: r.created_at,
        };
      });
      sendJson(res, 200, {
        ok: true,
        friend: peer ? { userId: peer.id, username: peer.username, ...getPresenceView(peer.id) } : null,
        messages,
      });
      return true;
    }

    if (p === '/api/friends/messages' && m === 'POST') {
      if (rejectIfLimited('messagesWrite')) return true;
      const body = await readBody(req);
      touchPresence(user.id);
      const friendId = String(body.friendId || '').trim();
      if (!friendId || !isAcceptedFriend(user.id, friendId)) {
        sendJson(res, 403, { error: '请先添加对方为好友后再发消息' });
        return true;
      }
      const kind = ['text','emote','invite'].includes(body.kind) ? body.kind : 'text';
      let meta = null;
      if (kind==='invite') {
        meta = cleanActiveRoom(body.meta || body.room);
        if (!meta) {
          sendJson(res,400,{error:'邀请房间信息不完整，请先开启联机房间'});
          return true;
        }
      }
      const fallbackText = meta ? `邀请你加入「${meta.label}」（房间码 ${meta.code}）` : '';
      const text = cleanText(body.text || fallbackText,MAX_MSG_LEN);
      if (body.kind==='dish_gift' || body.meta?.kind==='dish_gift' || RESERVED_MEAL.test(text)) {
        sendJson(res,400,{error:'请在新版好友面板中选择料理并确认赠送',code:'DISH_USE_GIFT'});
        return true;
      }
      if (!text) {
        sendJson(res, 400, { error: '消息内容不能为空' });
        return true;
      }
      const now = Date.now();
      const id = `fmsg_${crypto.randomUUID()}`;
      db.prepare(`
        INSERT INTO friend_messages (id, sender_id, receiver_id, text, kind, meta_json, read_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
      `).run(id, user.id, friendId, text, kind, meta ? JSON.stringify(meta) : null, now);

      const message = {
        id,
        senderId: user.id,
        senderName: user.username,
        receiverId: friendId,
        text,
        kind,
        meta,
        readAt: null,
        createdAt: now,
      };
      sendJson(res, 200, { ok: true, message });
      return true;
    }

    if (p === '/api/friends/presence' && m === 'POST') {
      if (rejectIfLimited('presence')) return true;
      const body = await readBody(req);
      touchPresence(user.id, body);
      const unreadRow = db.prepare(
        `SELECT COUNT(*) AS cnt FROM friend_messages m
           JOIN contactable_friendships f ON f.user_a=min(m.receiver_id,m.sender_id)
            AND f.user_b=max(m.receiver_id,m.sender_id) AND f.status='accepted'
          WHERE m.receiver_id=? AND m.read_at IS NULL`
      ).get(user.id);
      const incomingRow = db.prepare(
        `SELECT COUNT(*) AS cnt FROM contactable_friendships
          WHERE (user_a = ? OR user_b = ?) AND status = 'pending' AND requester_id != ?`
      ).get(user.id, user.id, user.id);

      const after = Math.max(0, Number(body.afterMessageAt) || 0);
      const recentRows = after > 0
        ? db.prepare(`
            SELECT m.id, m.sender_id, m.receiver_id, u.username AS sender_name, m.text, m.kind, m.meta_json, m.created_at
              FROM friend_messages m
              JOIN users u ON u.id = m.sender_id
              JOIN contactable_friendships f ON f.user_a=min(m.receiver_id,m.sender_id)
               AND f.user_b=max(m.receiver_id,m.sender_id) AND f.status='accepted'
             WHERE m.receiver_id = ? AND m.read_at IS NULL AND m.created_at > ?
             ORDER BY m.created_at ASC
             LIMIT 10
          `).all(user.id, after)
        : [];
      const recentMessages = recentRows.map(r => {
        const meta = meals.messageMeta(r);
        return {
          id: r.id,
          senderId: r.sender_id,
          receiverId:r.receiver_id,
          senderName: r.sender_name,
          text: r.text,
          kind: r.kind || 'text',
          meta,
          createdAt: r.created_at,
        };
      });

      sendJson(res, 200, {
        ok: true,
        unreadTotal: Number(unreadRow?.cnt) || 0,
        incomingCount: Number(incomingRow?.cnt) || 0,
        recentMessages,
      });
      return true;
    }

    sendJson(res, 404, { error: '好友接口不存在' });
    return true;
  }

  function stats() {
    const now = Date.now();
    let onlineUsers = 0, activeRoomsInPresence = 0;
    for (const [, p] of presenceMap) {
      if (now - p.updatedAt <= PRESENCE_TTL_MS) {
        onlineUsers++;
        if (p.activeRoom?.kind && p.activeRoom?.code) activeRoomsInPresence++;
      }
    }
    const acceptedFriendships = Number(db.prepare("SELECT COUNT(*) AS n FROM friendships WHERE status='accepted'").get()?.n || 0);
    return { onlineUsers, activeRoomsInPresence, acceptedFriendships };
  }

  return { handle, touchPresence, getPresenceView, stats };
}

module.exports = { createFriendsModule };
