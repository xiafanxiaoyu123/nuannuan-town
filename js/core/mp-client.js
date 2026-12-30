// 联机状态机。网络心跳独立于画面；所有异步开局绑定代次，退出可取消晚到票据。
import { MP_V, MAX_MSG_BYTES, SNAPSHOT_MAX_BYTES, decodeMsg, ChunkAssembler, chunk, makeTicket, validVisitRevision } from '../net/mp-protocol.js';
import { TrtcAdapter, makeRoomCode, validRoomCode } from '../net/trtc-adapter.js';
const PEER_TIMEOUT = 12000, CONNECT_TIMEOUT = 20000;
const KNOWN = new Set(['hi', 'hi2', 'c', 'p', 'e', 'like', 'photo', 'snapq', 'snapok', 'private', 's', 'bye', 'ping', 'dye', 'chat']);
function sanitizeOutfit(o) {
  const out = {};
  for (const key of ['hair', 'dress', 'shoes', 'acc', 'back']) if (typeof o?.[key] === 'string' && o[key].length <= 32) out[key] = o[key];
  return out;
}
export class MpClient {
  constructor({ identity, ticketFn, onEvent, adapterFactory = () => new TrtcAdapter() }) {
    this.identity = identity; this.ticketFn = ticketFn; this.onEvent = onEvent || (() => {});
    this.adapterFactory = adapterFactory;
    this.state = 'idle'; this.role = null; this.roomCode = null; this.peer = null;
    this.adapter = null; this.peerUserId = null; this.assembler = new ChunkAssembler();
    this._watchdog = 0; this._heartbeat = 0; this._transfer = 0; this._nextSnapshot = null;
    this._generation = 0; this._handshakeDone = false; this._teardownTask = null;
    this._lastMsgAt = 0; this._failed = false;
  }
  get isActive() { return this.state !== 'idle'; }
  get handshakeDone() { return this._handshakeDone; }
  host(options = {}) { return this._connect('host', makeRoomCode(), options); }
  join(code, options = {}) {
    // 局域网：code 只作内部标签（配对已在面板完成），不走 TRTC 房间码校验。
    if (!options?.lanAdapter && !validRoomCode(code)) return Promise.resolve({ ok: false, error: '房间码是 6 位数字' });
    return this._connect('guest', String(code), options);
  }
  async _connect(role, roomCode, { lanAdapter = null } = {}) {
    if (this.isActive || this._teardownTask) return { ok: false, error: '已经在联机中或正在退出，请稍候' };
    const generation = ++this._generation;
    this.role = role; this.roomCode = roomCode;
    this.state = role === 'host' ? 'hosting' : 'joining';
    this._handshakeDone = false; this._failed = false;
    this.peer = null; this.peerUserId = null; this.assembler = new ChunkAssembler();
    this._startedAt = Date.now(); this._armWatchdog();
    let ticket = null;
    // 局域网直连不取票据（配对已在面板完成）；远程联机走 rtc-token（房主带 role=host 的服务端校验）。
    if (!lanAdapter && this.ticketFn) {
      try { ticket = await this.ticketFn(); }
      catch (error) {
        if (generation !== this._generation) return { ok: false, cancelled: true };
        await this.teardown('ticket-failed');
        return { ok: false, error: error?.message || '联机服务暂不可用' };
      }
      if (generation !== this._generation) return { ok: false, cancelled: true };
      if (!ticket?.userSig) { await this.teardown('ticket-failed'); return { ok: false, error: ticket?.error || '联机服务暂未开放' }; }
    }
    const adapter = lanAdapter || this.adapterFactory(); this.adapter = adapter;
    const active = () => generation === this._generation && this.adapter === adapter;
    adapter.on('peer-join', () => {
      if (!active()) return;
      if (adapter.remoteCount > 1) { this.onEvent({ type: this._handshakeDone ? 'room-full' : 'room-full-self' }); return; }
      this._sendHi();
    }).on('peer-exit', (userId) => {
      if (!active() || (this.peerUserId && userId !== this.peerUserId)) return;
      if (this._handshakeDone) this._fail('exit');
    }).on('kicked', () => { if (active()) this._fail('kicked'); })
      .on('error', () => { if (active()) this._fail('连接中断'); })
      .on('message', ({ from, text }) => { if (active()) this._onMessage(text, from); });
    try {
      await adapter.join({ sdkAppId: ticket?.sdkAppId, userId: ticket?.userId, userSig: ticket?.userSig, roomId: roomCode });
    } catch {
      if (!active()) return { ok: false, cancelled: true };
      await this.teardown('join-failed'); return { ok: false, error: '连接失败，请检查网络后重试' };
    }
    if (!active()) { await adapter.close(); return { ok: false, cancelled: true }; }
    this.onEvent({ type: 'room-open', role, roomCode }); this._sendHi();
    return { ok: true, role, roomCode };
  }
  _sendHi() { this.adapter?.send({ k: 'hi', v: MP_V, role: this.role, name: this.identity.name, outfit: { ...this.identity.outfit } }); }
  _sendHi2() { this.adapter?.send({ k: 'hi2', v: MP_V, role: this.role, name: this.identity.name, outfit: { ...this.identity.outfit } }); }
  _onMessage(text, from, assembled = false) {
    if (!this.isActive || this.state === 'closing' || typeof from !== 'string' || !from) return;
    if (typeof text !== 'string' || new TextEncoder().encode(text).length > (assembled ? SNAPSHOT_MAX_BYTES : MAX_MSG_BYTES)) return;
    if (this.peerUserId && from !== this.peerUserId) return;
    const obj = decodeMsg(text);
    if (!obj || !KNOWN.has(obj.k) || (assembled && obj.k !== 's')) return;
    if (obj.k === 'hi' || obj.k === 'hi2') {
      if (obj.v !== MP_V) { this.onEvent({ type: 'version-mismatch' }); void this.teardown('version'); return; }
      if (obj.role !== (this.role === 'host' ? 'guest' : 'host')) return;
      if (this._handshakeDone) {
        this._lastMsgAt = Date.now();
        if (obj.k === 'hi') this._sendHi2();
        return;
      }
      this.peerUserId = from;
      this.peer = { name: String(obj.name || '朋友').slice(0, 12), outfit: sanitizeOutfit(obj.outfit) };
      if (obj.k === 'hi') this._sendHi2();
      this._completeHandshake(); return;
    }
    if (!this._handshakeDone) return;
    if (obj.k === 'c') {
      if (this.role !== 'guest') return;
      const full = this.assembler.feed(obj);
      if (full) this._onMessage(full, from, true);
      return;
    }
    this._lastMsgAt = Date.now();
    switch (obj.k) {
      case 'ping': return;
      case 'p': {
        const x = +obj.x, z = +obj.z, yaw = +obj.y;
        if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw) || Math.abs(x) > 600 || Math.abs(z) > 600) return;
        this.onEvent({ type: 'peer-pose', pose: { x, z, yaw, a: typeof obj.a === 'string' && obj.a.length <= 12 ? obj.a : null } }); return;
      }
      case 'e': this.onEvent({ type: 'peer-emote', id: Number(obj.id) | 0 }); return;
      case 'chat': {
        const clean = typeof obj.text === 'string' ? obj.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
        if (clean) this.onEvent({ type: 'peer-chat', text: clean });
        return;
      }
      case 'like': if (this.role === 'host') this.onEvent({ type: 'peer-like' }); return;
      case 'photo': this.onEvent({ type: 'peer-photo', on: !!obj.on }); return;
      case 'snapok':
        if (this.role === 'host' && validVisitRevision(obj.rev) && typeof obj.open === 'boolean') {
          this.onEvent({ type: 'snapshot-received', rev: obj.rev, open: obj.open });
        }
        return;
      case 'private':
        if (this.role === 'guest' && validVisitRevision(obj.rev)) this.onEvent({ type: 'room-private', rev: obj.rev });
        return;
      case 'snapq':
        if (this.role === 'host') this.onEvent({ type: 'snapshot-request', receipts: obj.receipts === true });
        return;
      case 's': if (this.role === 'guest') this.onEvent({ type: 'snapshot', snap: obj }); return;
      // 奇想染坊：业务消息整体交给玩法层白名单校验，通道层只确认是对象。
      case 'dye': this.onEvent({ type: 'dye', msg: obj }); return;
      case 'bye': this._fail(String(obj.reason || 'bye')); return;
      default: return;
    }
  }
  _completeHandshake() {
    this._handshakeDone = true; this._lastMsgAt = Date.now();
    this.state = this.role === 'host' ? 'hosting_active' : 'visiting';
    this.onEvent({ type: 'peer-ready', role: this.role, peer: this.peer, roomCode: this.roomCode });
  }
  _fail(reason) {
    if (this._failed || !this.isActive || this.state === 'closing') return;
    this._failed = true; this.onEvent({ type: 'peer-left', reason }); void this.teardown(reason);
  }
  sendRaw(text) { if (this._handshakeDone) this.adapter?.sendRawText(text); }
  sendPose(text) { this.sendRaw(text); }
  // 奇想染坊等小游戏共用同一房间通道：业务字段由各玩法自己校验，这里只保证握手完成。
  sendDye(obj) {
    if (!this._handshakeDone || !obj || typeof obj !== 'object') return false;
    try { return this.adapter?.send(obj) ?? false; } catch { return false; }
  }
  sendEmote(id) { if (this._handshakeDone) this.adapter?.send({ k: 'e', id: id | 0 }); }
  sendChat(text) {
    if (!this._handshakeDone) return false;
    const clean = typeof text === 'string' ? text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
    if (!clean) return false;
    try { return this.adapter?.send({ k: 'chat', text: clean }) ?? false; } catch { return false; }
  }
  sendLike() { if (this._handshakeDone && this.role === 'guest') this.adapter?.send({ k: 'like' }); }
  sendPhoto(on) { if (this._handshakeDone) this.adapter?.send({ k: 'photo', on: !!on }); }
  // 同为 v2 的老端会忽略这个可选位。只有客人开始加载家园时才说明能否回执。
  requestSnapshot() {
    if (this._handshakeDone && this.role === 'guest') this.adapter?.send({ k: 'snapq', receipts: true });
  }
  confirmSnapshot(rev, open) {
    if (!this._handshakeDone || this.role !== 'guest' || !validVisitRevision(rev)) return;
    try { this.adapter?.send({ k: 'snapok', rev, open: !!open }); } catch { /* sender may retry */ }
  }
  hideRoom(rev) {
    if (!this._handshakeDone || this.role !== 'host' || !validVisitRevision(rev)) return;
    try { this.adapter?.send({ k: 'private', rev }); } catch { /* the full snapshot also closes it */ }
  }
  sendSnapshot(snap) {
    if (!this._handshakeDone || this.role !== 'host') return false;
    let parts;
    try { parts = chunk(JSON.stringify(snap), makeTicket()); }
    catch { this.bye('家园数据过大'); this._fail('家园数据过大'); return false; }
    // Finish the active ticket, coalesce queued changes and never mix chunk streams.
    const batch = { parts, rev: snap.rev };
    if (this._transfer) this._nextSnapshot = batch;
    else this._sendParts(batch);
    return true;
  }
  _sendParts({ parts, rev }) {
    const generation = this._generation;
    let index = 0;
    const timer = this._transfer = setInterval(() => {
      if (generation !== this._generation || !this._handshakeDone) { clearInterval(timer); return; }
      try {
        if (!this.adapter || this.adapter.sendRawText(parts[index++]) === false) return this._fail('家园传输中断');
      } catch { return this._fail('家园传输中断'); }
      if (index < parts.length) return;
      clearInterval(timer);
      this._transfer = 0;
      const next = this._nextSnapshot;
      this._nextSnapshot = null;
      if (next) this._sendParts(next);
      if (validVisitRevision(rev)) this.onEvent({ type: 'snapshot-sent', rev });
    }, 80);
  }
  bye(reason) { try { this.adapter?.send({ k: 'bye', reason: String(reason || '').slice(0, 20) }); } catch { /* best effort */ } }
  _armWatchdog() {
    clearInterval(this._watchdog); clearInterval(this._heartbeat);
    this._heartbeat = setInterval(() => {
      if (this._handshakeDone) this.adapter?.send({ k: 'ping' });
      else if (this.adapter?.remoteCount) this._sendHi();
    }, 1000);
    this._watchdog = setInterval(() => {
      const now = Date.now();
      if (!this.isActive || this.state === 'closing') return;
      if (this._handshakeDone && now - this._lastMsgAt > PEER_TIMEOUT) this._fail('连接超时');
      else if (!this._handshakeDone && (this.role === 'guest' || !this.adapter?.joined) && now - this._startedAt > CONNECT_TIMEOUT) this._fail('没有找到正在迎客的朋友，请核对房间码');
    }, 2000);
  }
  teardown(reason = 'local') {
    if (this._teardownTask) return this._teardownTask;
    ++this._generation;
    clearInterval(this._watchdog); clearInterval(this._heartbeat); clearInterval(this._transfer);
    this._watchdog = this._heartbeat = this._transfer = 0;
    this._nextSnapshot = null;
    const adapter = this.adapter; this.adapter = null;
    this.state = 'closing'; this._handshakeDone = false; this.assembler = new ChunkAssembler();
    this._teardownTask = Promise.resolve().then(async () => {
      try { if (adapter) await adapter.close(); }
      finally {
        this.state = 'idle'; this.role = null; this.peer = null; this.peerUserId = null; this.roomCode = null;
        this._teardownTask = null; this.onEvent({ type: 'teardown', reason });
      }
    });
    return this._teardownTask;
  }
}
