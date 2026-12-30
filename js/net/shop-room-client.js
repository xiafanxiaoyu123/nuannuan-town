import { readShopRoom } from '../shared/shop-room-protocol.js';
import { openRoomChat } from './room-chat-session.js';

// 商店两台设备联机客户端（花店打包）。轮询独立于 3D 帧；房主的局面变化合并后最多每 250ms 发一次。
export class ShopRoomClient {
  constructor({ api, shop = 'flower', onState } = {}) {
    this.api = api;
    this.shop = shop;
    this._handler = onState || (() => {});
    this.client = globalThis.crypto?.randomUUID?.() || `shop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
    this.active = false;
    this.connected = false;
    this.state = null;
    this._generation = 0;
    this._failures = 0;
    this._pending = null;
    this._sentAt = 0;
    this._controllers = new Set();
  }
  get role() { return this.state?.you?.role || null; }
  get code() { return this.state?.code || ''; }
  setHandler(fn) { this._handler = fn || (() => {}); return this; }
  host() { return this._connect('create', { shop: this.shop }); }
  join(code) { return this._connect('join', { code: String(code || '').trim() }); }
  async _request(action, fields = {}, timeout = 4000) {
    const ac = new AbortController(); this._controllers.add(ac);
    const timer = setTimeout(() => ac.abort(), timeout);
    try { return await this.api.shopRoom(action, { client: this.client, ...fields }, ac.signal); }
    finally { clearTimeout(timer); this._controllers.delete(ac); }
  }
  _accept(raw) {
    const s = readShopRoom(raw);
    if (this.state && (s.shop !== this.shop || s.code !== this.code)) throw new Error('店铺房间已变化，请重新进房');
    this.connected = true; this._failures = 0; this.shop = s.shop;
    if (this.state && s.revision < this.state.revision) return;
    const changed = !this.state || s.revision !== this.state.revision;
    const initial = !this.state;
    if (initial) {
      const shopLabels = { flower: '花语小筑联机', bakery: '麦香面包房联机', fish: '悠然钓场联机', bistro: '奇妙料理屋联机' };
      const label = shopLabels[s.shop] || '双人开店';
      this._chat = openRoomChat(this.api, { kind: 'shop', shop: s.shop, code: s.code, label }, t => this.chat(t));
    }
    this._chat?.receive(s.chat, c => c.role === s.you.role, initial);
    this.state = s;
    if (changed) this._handler({ type: 'state', state: s });
  }
  async _connect(action, fields) {
    if (this._leaving) await this._leaving;
    if (this.active) return { ok: false, error: '已经在联机房间中' };
    const generation = ++this._generation; this.active = true;
    this._shearsSeq = 0;
    try {
      const r = await this._request(action, fields);
      if (generation !== this._generation) {
        if (r.state?.code) void this._request('leave', { code: r.state.code }, 2500).catch(() => {});
        return { ok: false, cancelled: true };
      }
      this._accept(r.state); this._poll(generation);
      return { ok: true, code: this.code };
    } catch (e) {
      if (generation !== this._generation) return { ok: false, cancelled: true };
      this.active = false;
      return { ok: false, error: e.message || '联机失败', reason: e.body?.code || null };
    }
  }
  async _poll(generation) {
    if (generation !== this._generation || !this.active) return;
    try {
      let r;
      if (this._pending && this.role === 'host' && Date.now() - this._sentAt >= 250) {
        const host = this._pending; this._pending = null; this._sentAt = Date.now();
        r = await this._request('publish', { code: this.code, host });
      } else r = await this._request('state', { code: this.code });
      if (generation !== this._generation) return;
      this._accept(r.state);
    } catch (e) {
      if (generation !== this._generation) return;
      if ([401, 403, 404].includes(e.status) || ++this._failures >= 4) {
        const message = e.message || '联机已断开';
        await this.leave();
        this._handler({ type: 'closed', error: message });
        return;
      }
    }
    if (!this.active || generation !== this._generation) return;
    this._timer = setTimeout(() => this._poll(generation), this.state?.host?.phase === 'over' ? 1000 : 250);
  }
  // 房主：把当前局面排队，下一次轮询时一起发（合并多次变化）
  publish(host) { if (this.role === 'host') this._pending = host; }
  async _command(action, fields) {
    if (!this.active || !this.code) return { ok: false, cancelled: true };
    const generation = this._generation;
    const r = await this._request(action, { code: this.code, ...fields });
    if (generation !== this._generation || !this.active) return { ok: false, cancelled: true };
    this._accept(r.state);
    return r;
  }
  // 房主打烊：立即发最后一次，确保搭档拿到结算
  async publishNow(host) {
    if (this.role !== 'host' || !this.active) return;
    this._pending = null; this._sentAt = Date.now();
    try { await this._command('publish', { host }); } catch { /* 搭档会在掉线超时后自行结束 */ }
  }
  submit(result) { return this._command('submit', { result }); }
  shears() {
    // 序号在同一间店内递增，换房从 1 开始。
    return this._command('shears', { seq: ++this._shearsSeq });
  }
  async chat(rawText) {
    const text = String(rawText || '').trim().slice(0, 80);
    if (!text) return { ok: false };
    return this._command('chat', { text });
  }
  leave() {
    if (this._leaving) return this._leaving;
    const code = this.code;
    ++this._generation; this.active = this.connected = false; this._pending = null;
    clearTimeout(this._timer); this._timer = null;
    for (const ac of this._controllers) ac.abort();
    this._chat?.close();
    this._chat = null;
    this.state = null;
    this._leaving = (async () => {
      try { if (code) await this._request('leave', { code }, 2500); } catch { /* 服务端心跳超时也会清理 */ }
    })().finally(() => { this._leaving = null; });
    return this._leaving;
  }
}
