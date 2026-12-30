// 商店两台设备联机 · 局域网版：房主仍是权威（订单/计分在房主设备上算），
// DataChannel 直接互推局面与结果，服务器只字不参与。状态形状与服务器房间完全一致（readShopRoom 校验）。
import { SHOP_ROOM_PROTOCOL, cleanHostState, cleanPackResult, readShopRoom } from '../shared/shop-room-protocol.js';

const GUEST_ID = 'lan-guest';
// 与服务器房间建房时的初始局面一致（server/shop-rooms.js LOBBY），readShopRoom 要求 host 局面必须存在
const LOBBY = Object.freeze({ phase: 'lobby', time: 0, ribbon: 0, shearsCd: 0, score: 0, jobs: [], done: [], summary: null });
const FLUSH_GAP = 250; // 房主局面推送节流（与服务器房间 250ms 轮询一致）

export class LanShopHost {
  constructor({ shop = 'flower', name = '暖暖' } = {}) {
    this.shop = shop;
    this.active = this.connected = false; this.ended = false; this.lan = true;
    this.role = 'host'; this.code = '000000';
    this.hostName = String(name || '暖暖').slice(0, 12); this.guestName = null;
    this.revision = 1; this.host = { ...LOBBY }; this.results = []; this.actions = []; this.chatList = []; this.chatSeq = 0;
    this.state = null; this.link = null;
    this._handler = () => {}; this._pending = null; this._sentAt = 0;
    this._timer = null; this._shearsSeen = 0; this._leaving = null;
  }
  setHandler(fn) { this._handler = fn || (() => {}); return this; }
  get you() { return this.state?.you || { role: 'host' }; }
  _build(role) {
    return { protocol: SHOP_ROOM_PROTOCOL, code: this.code, shop: this.shop, revision: this.revision,
      hostName: this.hostName, guestName: this.guestName, you: { role },
      host: this.host, results: this.results, actions: this.actions, chat: this.chatList };
  }
  _accept(raw) {
    const s = readShopRoom(raw);
    this.state = s; this.shop = s.shop || this.shop; this.connected = true;
    if (Array.isArray(s.chat) && s.chat.length) {
      const prev = this._lastChatSeq || 0;
      for (const c of s.chat) {
        if (c.seq > prev) {
          this._lastChatSeq = c.seq;
          globalThis.dispatchEvent?.(new CustomEvent('nuannuan:room-chat', { detail: { roomKind: 'shop', shop: s.shop, ...c, isSelf: c.role === s.you.role } }));
        }
      }
    }
    this._handler({ type: 'state', state: s });
  }
  _onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.k === 'shop-join') {
      if (!this.guestName) { this.guestName = String(msg.name || '搭档').slice(0, 12); this.revision++; }
      this._accept(this._build('host')); this._pushGuest(true);
      return;
    }
    if (msg.k === 'shop-result') {
      const cleaned = cleanPackResult(msg.result, this.shop);
      if (!cleaned) return;
      this.results.push(cleaned); this.revision++;
      this._accept(this._build('host')); this._pushGuest(true);
      return;
    }
    if (msg.k === 'shop-shears') {
      if (msg.seq === this._shearsSeen) return;
      this._shearsSeen = msg.seq;
      this.actions.push({ type: 'shears', seq: msg.seq }); this.revision++;
      this._accept(this._build('host')); this._pushGuest(true);
      return;
    }
    if (msg.k === 'shop-leave') {
      void this.leave();
      this._handler({ type: 'closed', error: '搭档离开了房间' });
      return;
    }
    if (msg.k === 'shop-chat') {
      const text = typeof msg.text === 'string' ? msg.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
      if (text) {
        this.chatList = [...this.chatList, { seq: ++this.chatSeq, role: 'guest', name: this.guestName || '搭档', text, at: Date.now() }].slice(-20);
        this.revision++;
        this._accept(this._build('host')); this._pushGuest(true);
      }
    }
  }
  // 配对完成后由面板调用：挂上 DataChannel 并开始 250ms 的局面推送节拍。
  attach(link) {
    this.link = link; this.active = this.connected = true;
    link.on('message', ({ text }) => { try { this._onMessage(JSON.parse(text)); } catch { /* 丢弃坏帧 */ } });
    link.on('close', () => {
      if (this.active) {
        this.active = this.connected = false; this.ended = true;
        clearInterval(this._timer); this._timer = null;
        this._handler({ type: 'closed', error: '搭档断开了局域网连接' });
      }
    });
    this._timer = setInterval(() => this._flushPending(), FLUSH_GAP);
    this._accept(this._build('host'));
  }
  host() { return Promise.resolve({ ok: true, code: this.code }); }
  join() { return Promise.resolve({ ok: false, error: '房主不需要加入' }); }
  publish(host) { if (this.role === 'host') this._pending = host; }
  _flushPending() {
    if (!this.active || this.ended) return;
    if (this._pending) {
      const cleaned = cleanHostState(this._pending, this.shop);
      this._pending = null;
      if (cleaned) { this.host = cleaned; this.revision++; this._accept(this._build('host')); }
    }
    this._pushGuest();
  }
  _pushGuest(force = false) {
    if (!this.link || !this.guestName) return;
    const now = Date.now();
    if (!force && now - this._sentAt < FLUSH_GAP) return;
    this._sentAt = now;
    this.link.send({ k: 'shop-state', state: this._build('guest') });
  }
  async publishNow(host) {
    if (this.role !== 'host') return;
    const cleaned = cleanHostState(host, this.shop);
    if (cleaned) { this.host = cleaned; this.revision++; this._accept(this._build('host')); }
    this._pushGuest(true);
  }
  async submit() { return { ok: true }; }
  async shears() { return { ok: true }; }
  async chat(rawText) {
    const text = typeof rawText === 'string' ? rawText.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
    if (!text) return { ok: false };
    this.chatList = [...this.chatList, { seq: ++this.chatSeq, role: 'host', name: this.hostName, text, at: Date.now() }].slice(-20);
    this.revision++;
    this._accept(this._build('host')); this._pushGuest(true);
    return { ok: true };
  }
  async leave() {
    if (this._leaving) return this._leaving;
    this.active = this.connected = false; this.ended = true;
    clearInterval(this._timer); this._timer = null;
    try { this.link?.send({ k: 'shop-bye' }); } catch { /* 已断开 */ }
    this._leaving = Promise.resolve().then(() => this.link?.close()).catch(() => {});
    return this._leaving;
  }
}

export class LanShopGuest {
  constructor({ shop = 'flower', name = '搭档' } = {}) {
    this.shop = shop;
    this.active = this.connected = false; this.ended = false; this.lan = true;
    this.role = 'guest'; this.state = null; this.link = null;
    this.name = String(name || '搭档').slice(0, 12);
    this._handler = () => {}; this._shearsSeq = 0; this._leaving = null; this._waitOk = null; this._waitFail = null;
  }
  setHandler(fn) { this._handler = fn || (() => {}); return this; }
  get you() { return this.state?.you || { role: 'guest' }; }
  get code() { return this.state?.code || '000000'; }
  // 配对完成后由面板调用：向房主报名，拿到第一份房间快照才算成功。
  joinLan(link) {
    if (this.ended) return Promise.resolve({ ok: false, error: '局域网连接已结束，请重新配对' });
    this.link = link; this.active = true;
    link.on('message', ({ text }) => { try { this._onMessage(JSON.parse(text)); } catch { /* 丢弃坏帧 */ } });
    link.on('close', () => { if (this.active) this._fail('局域网连接断开'); });
    link.send({ k: 'shop-join', name: this.name });
    return new Promise((resolve) => {
      const finish = (result) => {
        clearTimeout(timer);
        if (this._waitOk === finishOk) this._waitOk = null;
        if (this._waitFail === finishFail) this._waitFail = null;
        resolve(result);
      };
      const finishOk = () => finish({ ok: true, code: this.state?.code || this.code });
      const finishFail = (error) => finish({ ok: false, error });
      const timer = setTimeout(() => { if (!this.connected) this._fail('房主没有响应，请重新配对', false); }, 8000);
      this._waitOk = finishOk;
      this._waitFail = finishFail;
    });
  }
  join() { return this.joinLan(this.link); }
  _accept(raw) {
    if (this.ended) return;
    const s = readShopRoom(raw);
    this.state = s; this.shop = s.shop || this.shop; this.connected = true;
    if (Array.isArray(s.chat) && s.chat.length) {
      const prev = this._lastChatSeq || 0;
      for (const c of s.chat) {
        if (c.seq > prev) {
          this._lastChatSeq = c.seq;
          globalThis.dispatchEvent?.(new CustomEvent('nuannuan:room-chat', { detail: { roomKind: 'shop', shop: s.shop, ...c, isSelf: c.role === s.you.role } }));
        }
      }
    }
    this._handler({ type: 'state', state: s });
    if (this.connected && this._waitOk) { const done = this._waitOk; this._waitOk = null; done(); }
  }
  _onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.k === 'shop-state') {
      try { this._accept(msg.state); } catch (e) { this._fail(e.message || '联机房间状态不完整'); }
      return;
    }
    if (msg.k === 'shop-bye') this._fail('房主已打烊');
  }
  _fail(message, notify = true) {
    if (this.ended) return;
    this.active = this.connected = false;
    this.ended = true;
    this._waitFail?.(message);
    this._waitFail = null;
    if (notify) this._handler({ type: 'closed', error: message });
  }
  publish() { /* 搭档不发布局面 */ }
  publishNow() { /* 搭档不发布局面 */ }
  async submit(result) { this.link?.send({ k: 'shop-result', result }); return { ok: true }; }
  async shears() { this.link?.send({ k: 'shop-shears', seq: ++this._shearsSeq }); return { ok: true }; }
  async chat(text) { this.link?.send({ k: 'shop-chat', text: String(text || '').slice(0, 80) }); return { ok: true }; }
  async leave() {
    if (this._leaving) return this._leaving;
    this.active = this.connected = false; this.ended = true;
    try { this.link?.send({ k: 'shop-leave' }); } catch { /* 已断开 */ }
    this._leaving = Promise.resolve().then(() => this.link?.close()).catch(() => {});
    return this._leaving;
  }
}
