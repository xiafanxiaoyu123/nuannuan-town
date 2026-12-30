// 商店两台设备联机房间（花店打包 / 面包房裱花）：房主设备是本局权威，服务器只管两人房间、身份绑定与小消息中转。
// 与染坊房间分开：不改染坊/做客的 MpClient/TRTC 契约，也不在服务器上跑商店玩法。
const { randomInt } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { SHOP_ROOM_PROTOCOL, SHOP_ROOM_SHOPS, PACK_MAX_RESULTS, cleanHostState, cleanPackResult } = require('../js/shared/shop-room-protocol.js');

const PREFIX = '/api/shop/rooms/';
const BODY_MAX = 4096;
const clientId = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(v);
const roomCode = (v) => typeof v === 'string' && /^\d{6}$/.test(v);
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const LOBBY = { phase: 'lobby', time: 0, ribbon: 0, shearsCd: 0, score: 0, jobs: [], done: [], summary: null };

function createShopRooms({ send, requireUser, readBody, limited, now = () => performance.timeOrigin + performance.now(), autoTick = true, canHostRemote = null, memberRequiredMessage = '远程联机需要房主开通会员（只需房主开通，双方都能远程联机）；免费玩家可以连同一个 WiFi 或开手机热点，用局域网联机。' } = {}) {
  const rooms = new Map(), membership = new Map();
  let timer = null;
  function discard(code) {
    for (const [uid, link] of membership) if (link.code === code) membership.delete(uid);
    rooms.delete(code);
  }
  // 掉线 15 秒算离开；房主离开整间房结束；结束 2 分钟或建房 30 分钟后回收
  function tick(t = now()) {
    for (const [code, r] of rooms) {
      for (const [uid, link] of membership) if (link.code === code && t - link.seen > 15000) leaveRoom(r, uid);
      if (!rooms.has(code)) continue;
      if (r.host.phase === 'over' || r.closed) { r.endedAt ??= t; if (t - r.endedAt > 120000) discard(code); }
      else if (t - r.created > 30 * 60000) discard(code);
    }
  }
  function arm() { if (autoTick && !timer) { timer = setInterval(tick, 1000); timer.unref?.(); } }
  function leaveRoom(r, uid) {
    membership.delete(uid);
    if (uid === r.hostId) { r.closed = true; r.revision++; discard(r.code); return; }
    if (uid === r.guestId) { r.guestId = null; r.guestName = null; r.revision++; }
  }
  function linkFor(user, client, code) {
    const link = membership.get(user.id);
    if (!link || link.code !== code) fail(404, 'SHOP_ROOM_NOT_JOINED', '你还没有加入这个联机房间');
    if (link.client !== client || link.sessionId !== user.session_id) fail(409, 'SHOP_ROOM_OTHER_WINDOW', '这个房间已在另一个页面打开');
    const r = rooms.get(code);
    if (!r) fail(404, 'SHOP_ROOM_EXPIRED', '房间已结束，请重新建房');
    link.seen = now();
    return r;
  }
  function view(r, uid) {
    return {
      protocol: SHOP_ROOM_PROTOCOL, code: r.code, shop: r.shop, revision: r.revision,
      hostName: r.hostName, guestName: r.guestName,
      you: { role: uid === r.hostId ? 'host' : 'guest' },
      host: r.host, results: r.results, actions: r.actions, chat: r.chat || [],
    };
  }
  const allowed = {
    create: new Set(['client', 'shop']),
    join: new Set(['client', 'code']),
    publish: new Set(['client', 'code', 'host']),
    submit: new Set(['client', 'code', 'result']),
    shears: new Set(['client', 'code', 'seq']),
    chat: new Set(['client', 'code', 'text']),
    leave: new Set(['client', 'code']),
  };
  async function handle(req, res, url, headers) {
    if (!url.pathname.startsWith(PREFIX)) return false;
    const action = url.pathname.slice(PREFIX.length);
    const get = action === 'state' || action === 'current';
    if ((!get && !Object.hasOwn(allowed, action)) || req.method !== (get ? 'GET' : 'POST')) {
      send(res, 404, { error: '联机接口不存在', code: 'SHOP_ROUTE_UNKNOWN' }, headers); return true;
    }
    const user = requireUser(req, res, headers); if (!user) return true;
    if (limited(`shop-room:${user.id}`, 30, 1000)) { send(res, 429, { error: '联机操作太快，请稍候', code: 'SHOP_RATE_LIMIT' }, headers); return true; }
    if (!get && !/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type'] || ''))) {
      send(res, 415, { error: '联机操作需要 JSON', code: 'SHOP_JSON_REQUIRED' }, headers); return true;
    }
    if (!get && Number(req.headers['content-length'] || 0) > BODY_MAX) { send(res, 413, { error: '联机请求太大', code: 'SHOP_BODY_TOO_LARGE' }, headers); return true; }
    const body = get ? Object.fromEntries(url.searchParams) : await readBody(req, BODY_MAX);
    if (!body || typeof body !== 'object' || JSON.stringify(body).length > BODY_MAX) fail(413, 'SHOP_BODY_TOO_LARGE', '联机请求太大');
    if (!clientId(body.client)) fail(400, 'SHOP_CLIENT_REQUIRED', '请重新打开联机面板');
    if (!get && Object.keys(body).some((k) => !allowed[action].has(k))) fail(400, 'SHOP_FIELD_UNKNOWN', '联机请求包含不支持的字段');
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
        const same = action === 'join' ? old.code === body.code : r.hostId === user.id && r.shop === body.shop;
        if (!same) fail(409, 'SHOP_ALREADY_JOINED', '请先离开当前联机房间');
        send(res, 200, { state: view(r, user.id), unchanged: true }, headers); return true;
      }
      if (limited(`shop-join:${user.id}`, 12, 60000)) fail(429, 'SHOP_JOIN_RATE_LIMIT', '建房或进房太频繁，请稍后再试');
      let r;
      if (action === 'create') {
        // 房主付费制：建房方需要 portal_member（统一限免不含远程联机），join 不拦。
        if (typeof canHostRemote === 'function' && !canHostRemote(user.id)) fail(403, 'MEMBER_REQUIRED', memberRequiredMessage);
        if (!SHOP_ROOM_SHOPS.includes(body.shop)) fail(400, 'SHOP_INVALID', '这家店还不支持两台设备联机');
        if (rooms.size >= 128) fail(503, 'SHOP_ROOM_BUSY', '联机房间暂时满了，请稍后再试');
        let code; do { code = String(randomInt(100000, 1000000)); } while (rooms.has(code));
        r = { code, shop: body.shop, hostId: user.id, hostName: String(user.username || '房主').slice(0, 12), guestId: null, guestName: null,
          revision: 1, host: { ...LOBBY }, results: [], actions: [], chat: [], chatSeq: 0, created: now() };
        rooms.set(code, r); arm();
      } else {
        if (!roomCode(body.code)) fail(400, 'SHOP_CODE_INVALID', '房间码是6位数字');
        r = rooms.get(body.code);
        if (!r) fail(404, 'SHOP_ROOM_EXPIRED', '找不到这个房间，核对一下房间码');
        if (r.hostId === user.id || (r.guestId && r.guestId !== user.id) || r.host.phase === 'over') fail(409, 'SHOP_ROOM_UNAVAILABLE', '房间已满或已经打烊');
        r.guestId = user.id; r.guestName = String(user.username || '搭档').slice(0, 12); r.revision++;
      }
      membership.set(user.id, { code: r.code, client: body.client, sessionId: user.session_id, seen: now() });
      send(res, 200, { state: view(r, user.id) }, headers); return true;
    }
    if (!roomCode(body.code)) fail(400, 'SHOP_CODE_INVALID', '房间码是6位数字');
    if (action === 'leave' && !membership.has(user.id)) { send(res, 200, { ok: true, unchanged: true }, headers); return true; }
    const r = linkFor(user, body.client, body.code);
    if (action === 'state') { send(res, 200, { state: view(r, user.id) }, headers); return true; }
    if (action === 'leave') { leaveRoom(r, user.id); send(res, 200, { ok: true }, headers); return true; }
    if (action === 'chat') {
      const text = typeof body.text === 'string' ? body.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
      if (!text) fail(400, 'SHOP_CHAT_EMPTY', '消息内容不能为空');
      const hostRole = user.id === r.hostId;
      r.chatSeq = (r.chatSeq || 0) + 1;
      r.chat = [...(r.chat || []), { seq: r.chatSeq, role: hostRole ? 'host' : 'guest', name: hostRole ? r.hostName : (r.guestName || String(user.username || '搭档').slice(0, 12)), text, at: Math.trunc(now()) }].slice(-20);
      r.revision++;
      send(res, 200, { state: view(r, user.id) }, headers); return true;
    }
    const isHost = user.id === r.hostId;
    if (action === 'publish') {
      if (!isHost) fail(403, 'SHOP_HOST_REQUIRED', '只有房主能更新店里的局面');
      if (r.host.phase === 'over') fail(409, 'SHOP_ROOM_OVER', '这一局已经打烊');
      const host = cleanHostState(body.host, r.shop);
      if (!host) fail(400, 'SHOP_HOST_INVALID', '店里的局面数据不正确');
      r.host = host;
      // 房主已结算过的结果不再留在房间里
      if (host.done.length) r.results = r.results.filter((x) => !host.done.includes(x.id));
      r.revision++;
    } else if (action === 'submit') {
      if (isHost) fail(403, 'SHOP_GUEST_REQUIRED', '打包结果由搭档提交');
      if (r.host.phase !== 'play') fail(409, 'SHOP_NOT_PLAYING', '店铺还没开门或已经打烊');
      const result = cleanPackResult(body.result, r.shop);
      if (!result || !r.host.jobs.some((j) => j.id === result.id)) fail(400, 'SHOP_RESULT_INVALID', '这一份不在待处理清单里');
      if (r.results.some((x) => x.id === result.id) || r.host.done.includes(result.id)) { send(res, 200, { state: view(r, user.id), unchanged: true }, headers); return true; }
      r.results = [...r.results, result].slice(-PACK_MAX_RESULTS);
      r.revision++;
    } else if (action === 'shears') {
      if (isHost) fail(403, 'SHOP_GUEST_REQUIRED', '房主在自己设备上直接使用金剪');
      if (r.host.phase !== 'play') fail(409, 'SHOP_NOT_PLAYING', '店铺还没开门或已经打烊');
      if (!Number.isSafeInteger(body.seq) || body.seq < 1) fail(400, 'SHOP_FIELD_INVALID', '金剪请求不正确');
      if (r.host.shearsCd > 0) fail(409, 'SHOP_SHEARS_COOLDOWN', '金剪还在冷却');
      if (!r.actions.some((a) => a.seq === body.seq)) { r.actions = [...r.actions, { type: 'shears', seq: body.seq }].slice(-8); r.revision++; }
    }
    send(res, 200, { state: view(r, user.id) }, headers); return true;
  }
  handle.close = () => { clearInterval(timer); timer = null; rooms.clear(); membership.clear(); };
  handle.tick = tick;
  handle.stats = () => {
    let activeRooms = 0;
    for (const r of rooms.values()) if (r.host?.phase !== 'over' && !r.closed) activeRooms++;
    return { activeRooms, activePlayers: membership.size };
  };
  return handle;
}

module.exports = { createShopRooms };
