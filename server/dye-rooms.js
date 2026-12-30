// 染坊专用房间：沿用账号认证，不更改两人做客的 MpClient/TRTC 契约。
const { randomInt, randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { DyeSession } = require('../js/shared/dye-session.js');
const { CLOTH, DEFAULT_OUTFIT } = require('../js/shared/clothing.js');

const PREFIX = '/api/dye/rooms/';
const clientId = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(v);
const roomCode = v => typeof v === 'string' && /^\d{6}$/.test(v);
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };

function createDyeRooms({ send, requireUser, readBody, limited, results = null, canHostRemote = null, memberRequiredMessage = '远程联机需要房主开通会员（只需房主开通，双方都能远程联机）；免费玩家可以连同一个 WiFi 或开手机热点，用局域网联机。',
  now = () => performance.timeOrigin + performance.now(), autoTick = true, maxTickGap = 2 } = {}) {
  const rooms = new Map(), membership = new Map();
  let timer = null;
  const safeTickGap = Number.isFinite(maxTickGap) && maxTickGap > 0 ? maxTickGap : 2;
  function discard(code) {
    for (const [uid, link] of membership) if (link.code === code) membership.delete(uid);
    rooms.delete(code);
  }
  function tick(timestamp = now()) {
    for (const [code, r] of rooms) {
      for (const [uid, link] of membership) if (link.code === code && timestamp - link.seen > 15000) {
        r.session.removePlayer(uid); membership.delete(uid);
      }
      let elapsed = Math.max(0, (timestamp - r.lastTick) / 1000);
      r.lastTick = timestamp;
      if (['loading', 'countdown', 'play'].includes(r.session.phase)) {
        if (elapsed > safeTickGap) r.session.finish('server-delay');
        else while (elapsed > 1e-8) { const span = Math.min(elapsed, 0.25); r.session.advance(span); elapsed -= span; }
      }
      if (['over', 'closed'].includes(r.session.phase)) {
        r.endedAt ??= timestamp;
        // 已完成但写盘失败的结果保留并重试，不能当作正常过期丢弃。
        if (r.session.result?.complete && !r.archived && results) {
          try { archive(r); } catch { /* view 会明确返回503；下一tick重试 */ }
        }
        if (timestamp - r.endedAt > 120000 && (!r.session.result?.complete || !results || r.archived)) discard(code);
      } else if (!r.session.members.size || timestamp - r.created > 20 * 60000) discard(code);
    }
  }
  function arm() {
    if (autoTick && !timer) { timer = setInterval(tick, 50); timer.unref?.(); }
  }
  function linkFor(user, client, code) {
    const link = membership.get(user.id);
    if (!link || link.code !== code) fail(404, 'DYE_ROOM_NOT_JOINED', '你还没有加入这个染坊房间');
    if (link.client !== client || link.sessionId !== user.session_id) fail(409, 'DYE_ROOM_OTHER_WINDOW', '这个房间已在另一个页面打开');
    const r = rooms.get(code);
    if (!r) fail(404, 'DYE_ROOM_EXPIRED', '房间已结束，请重新建房');
    link.seen = now();
    return r;
  }
  function view(r, uid) {
    archive(r);
    return snapshotFor(r, uid);
  }
  function archive(r) {
    if (!results || r.archived || !r.session.result?.complete) return;
    try {
      r.archiveEntries ||= [...r.session.members.keys()].map(userId => ({ userId, state: snapshotFor(r, userId) }));
      results.record(r.archiveEntries);
      r.archived = true;
    } catch {
      fail(503, 'DYE_RESULT_STORAGE', '比赛结果正在保存，请稍后重试');
    }
  }
  function snapshotFor(r, uid) {
    const snapshot = r.session.snapshot();
    const member = r.session.members.get(uid);
    return { protocol: 1, code: r.code, ...snapshot, chat: r.chat || [],
      you: { i: member?.i || 0, role: uid === r.session.hostId ? 'host' : 'guest' } };
  }
  function checkRound(r, body) {
    if (body.round !== (r.session.roundId || null)) fail(409, 'DYE_ROUND_CHANGED', '比赛已变化，请刷新房间状态');
  }
  function outfit(input = {}) {
    if (!object(input) || Object.keys(input).some(k => !Object.hasOwn(DEFAULT_OUTFIT, k))) fail(400, 'DYE_OUTFIT_INVALID', '穿搭数据不正确');
    const result = { ...DEFAULT_OUTFIT };
    for (const cat of Object.keys(result)) if (CLOTH[input[cat]]?.cat === cat) result[cat] = input[cat];
    return result;
  }

  const allowed = {
    create: new Set(['client', 'capacity', 'mode', 'mapTheme', 'outfit', 'fabric']),
    join: new Set(['client', 'code', 'outfit', 'fabric']),
    ready: new Set(['client', 'code', 'round', 'on']),
    loaded: new Set(['client', 'code', 'round']),
    team: new Set(['client', 'code', 'round', 'team']),
    start: new Set(['client', 'code', 'round', 'revision']),
    input: new Set(['client', 'code', 'round', 'input']),
    pause: new Set(['client', 'code', 'round', 'on']),
    chat: new Set(['client', 'code', 'round', 'text']),
    leave: new Set(['client', 'code', 'round']),
  };
  async function handle(req, res, url, headers) {
    if (!url.pathname.startsWith(PREFIX)) return false;
    const action = url.pathname.slice(PREFIX.length);
    const get = action === 'state' || action === 'current';
    if ((!get && !Object.hasOwn(allowed, action)) || req.method !== (get ? 'GET' : 'POST')) {
      send(res, 404, { error: '染坊接口不存在', code: 'DYE_ROUTE_UNKNOWN' }, headers); return true;
    }
    const user = requireUser(req, res, headers); if (!user) return true;
    if (limited(`dye:${user.id}`, 40, 1000)) { send(res, 429, { error: '染坊操作太快，请稍候', code: 'DYE_RATE_LIMIT' }, headers); return true; }
    if (!get && !/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type'] || ''))) {
      send(res, 415, { error: '染坊操作需要 JSON', code: 'DYE_JSON_REQUIRED' }, headers); return true;
    }
    if (!get && Number(req.headers['content-length'] || 0) > 4096) {
      send(res, 413, { error: '染坊请求太大', code: 'DYE_BODY_TOO_LARGE' }, headers); return true;
    }
    const body = get ? Object.fromEntries(url.searchParams) : await readBody(req, 4096);
    if (JSON.stringify(body).length > 4096) fail(413, 'DYE_BODY_TOO_LARGE', '染坊请求太大');
    if (!clientId(body.client)) fail(400, 'DYE_CLIENT_REQUIRED', '请重新打开染坊面板');
    if (!get && Object.keys(body).some(k => !allowed[action].has(k))) fail(400, 'DYE_FIELD_UNKNOWN', '染坊请求包含不支持的字段');
    tick();
    if (action === 'current') {
      const link = membership.get(user.id);
      const r = link ? linkFor(user, body.client, link.code) : null;
      send(res, 200, { state: r ? view(r, user.id) : null }, headers); return true;
    }
    if (action === 'create' || action === 'join') {
      const old = membership.get(user.id);
      if (old) {
        const r = linkFor(user, body.client, old.code);
        if (r.session.phase === 'closed') discard(old.code);
        else {
          if ((action === 'join' && old.code !== body.code) || (action === 'create' && r.session.hostId !== user.id)) fail(409, 'DYE_ALREADY_JOINED', '请先离开当前房间');
          send(res, 200, { state: view(r, user.id), unchanged: true }, headers); return true;
        }
      }
      if (limited(`dye-join:${user.id}`, 12, 60000)) fail(429, 'DYE_JOIN_RATE_LIMIT', '建房或进房太频繁，请稍后再试');
      let r;
      if (action === 'create') {
        // 房主付费制：建房方需要 portal_member（统一限免不含远程联机），join 不拦。
        if (typeof canHostRemote === 'function' && !canHostRemote(user.id)) fail(403, 'MEMBER_REQUIRED', memberRequiredMessage);
        if (rooms.size >= 128) fail(503, 'DYE_ROOM_BUSY', '染坊房间暂时满了，请稍后再试');
        if (!Number.isInteger(body.capacity) || body.capacity < 2 || body.capacity > 8 || !['brawl', 'pattern', 'teams', 'defense'].includes(body.mode)) fail(400, 'DYE_CONFIG_INVALID', '请选择2至8人和有效玩法');
        let code; do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
        const session = new DyeSession({ loadGate: true, id: randomUUID(), hostId: user.id, seed: randomInt(1, 0x7fffffff), capacity: body.capacity, mode: body.mode, mapTheme: (body.mode === 'pattern' || body.mode === 'defense') ? 'canyon' : (typeof body.mapTheme === 'string' ? body.mapTheme : 'canyon') });
        session.mode = body.mode;
        if(!session.addPlayer({ id: user.id, name: user.username, outfit: outfit(body.outfit),fabric:body.fabric??null }))fail(400,'DYE_FABRIC_INVALID','服装印花数据不正确');
        r = { code, session, created: now(), lastTick: now(), chat: [], chatSeq: 0 }; rooms.set(code, r); arm();
      } else {
        if (!roomCode(body.code)) fail(400, 'DYE_CODE_INVALID', '房间码是6位数字');
        r = rooms.get(body.code);
        if (!r) fail(404, 'DYE_ROOM_EXPIRED', '找不到这个房间，核对一下房间码');
        if (!r.session.addPlayer({ id: user.id, name: user.username, outfit: outfit(body.outfit),fabric:body.fabric??null })) fail(409, 'DYE_ROOM_UNAVAILABLE', '房间已满、已经开局或印花数据无效');
      }
      membership.set(user.id, { code: r.code, client: body.client, sessionId: user.session_id, seen: now() });
      send(res, 200, { state: view(r, user.id) }, headers); return true;
    }
    if (!roomCode(body.code)) fail(400, 'DYE_CODE_INVALID', '房间码是6位数字');
    if (action === 'leave' && !membership.has(user.id)) { send(res, 200, { ok: true, unchanged: true }, headers); return true; }
    const r = linkFor(user, body.client, body.code);
    if (action === 'state') { send(res, 200, { state: view(r, user.id) }, headers); return true; }
    if (action === 'chat') {
      const text = typeof body.text === 'string' ? body.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
      if (!text) fail(400, 'DYE_CHAT_EMPTY', '消息内容不能为空');
      const member = r.session.members.get(user.id);
      r.chatSeq = (r.chatSeq || 0) + 1;
      r.chat = [...(r.chat || []), { seq: r.chatSeq, i: member?.i || 1, name: String(member?.name || user.username || '伙伴').slice(0, 12), text, at: Math.trunc(now()) }].slice(-20);
      r.session.revision++;
      send(res, 200, { state: view(r, user.id) }, headers); return true;
    }
    checkRound(r, body);
    if (action === 'leave') {
      r.session.removePlayer(user.id); membership.delete(user.id);
      send(res, 200, { ok: true }, headers); return true;
    }
    let ok = false;
    if (action === 'ready') ok = r.session.setReady(user.id, body.on);
    else if (action === 'loaded') ok = r.session.setLoaded(user.id);
    else if (action === 'team') ok = r.session.setTeam(user.id, body.team);
    else if (action === 'start') {
      if (user.id !== r.session.hostId) fail(403, 'DYE_HOST_REQUIRED', '只有房主可以开始比赛');
      if (body.revision !== r.session.revision) fail(409, 'DYE_ROSTER_CHANGED', '房间成员或准备状态已变化，请重新确认');
      const day = new Date(now() + 8 * 3600000).toISOString().slice(0, 10);
      ok = r.session.start(user.id, { mode: r.session.mode, day });
    } else if (action === 'input') {
      if (r.session.phase === 'over') { send(res, 200, { state: view(r, user.id), accepted: false }, headers); return true; }
      ok = r.session.setInput(user.id, body.input);
    }
    else if (action === 'pause') ok = r.session.setPaused(user.id, body.on);
    if (!ok) fail(409, 'DYE_ACTION_REJECTED', '比赛状态或操作已变化，请刷新后再试');
    send(res, 200, { state: view(r, user.id) }, headers); return true;
  }
  handle.close = () => { clearInterval(timer); timer = null; rooms.clear(); membership.clear(); };
  handle.tick = tick;
  handle.stats = () => {
    let activeRooms = 0;
    for (const r of rooms.values()) if (!['over', 'closed'].includes(r.session?.phase)) activeRooms++;
    return { activeRooms, activePlayers: membership.size };
  };
  return handle;
}

module.exports = { createDyeRooms };
