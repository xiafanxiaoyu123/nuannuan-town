import { readDyeRoom } from '../shared/dye-room-protocol.js';
import { openRoomChat } from './room-chat-session.js';

// 专用服务器房间客户端；轮询和输入发送独立于3D帧，暂停/切后台仍能收取终局。
export class DyeRoomClient {
  constructor({ api, outfit, fabric = null, capacity = 8, mode = 'brawl', mapTheme = 'canyon', onEvent } = {}) { this.mapTheme = mapTheme || 'canyon';
    this.api = api;
    this.outfit = { ...outfit };
    this.fabric=fabric;
    this.capacity = capacity;
    this.mode = mode;
    this._handler = onEvent || (() => {});
    this.client = globalThis.crypto?.randomUUID?.() || `dye_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
    this.authoritative = true;
    this.active = false;
    this.connected = false;
    this.state = null;
    this._generation = 0;
    this._sequence = 0;
    this._lastRound = null;
    this._controllers = new Set();
  }
  get role() { return this.state?.you?.role || null; }
  get localIndex() { return this.state?.you?.i || 1; }
  get roomCode() { return this.state?.code || ''; }
  get roundId() { return this.state?.round || this._lastRound || null; }
  playerOutfit(i) { return this.state?.members.find(m => m.i === i)?.outfit; }
  playerFabric(i) { return this.state?.members.find(m=>m.i===i)?.fabric||null; }
  setHandler(fn) { this._handler = fn; return this; }
  host() { return this._connect('create', { capacity: this.capacity, mode: this.mode, ...(this.mapTheme && this.mapTheme !== 'canyon' ? { mapTheme: this.mapTheme } : {}) }); }
  join(code) { return this._connect('join', { code }); }
  async _request(action, fields = {}, timeout = 4000) {
    const ac = new AbortController(); this._controllers.add(ac);
    const timer = setTimeout(() => ac.abort(), timeout);
    try { return await this.api.dyeRoom(action, { client: this.client, ...fields }, ac.signal); }
    finally { clearTimeout(timer); this._controllers.delete(ac); }
  }
  _accept(raw) {
    const s = readDyeRoom(raw);
    if (this.state && (s.id !== this.state.id || s.code !== this.state.code)) throw new Error('染坊房间身份已变化，请重新进房');
    if (this.state && s.revision === this.state.revision) { this.connected = true; this._failures = 0; return; }
    if (this.state && s.revision < this.state.revision) return;
    this._lastRound = s.round || this._lastRound;
    const initial = !this.state;
    if (initial) {
      this._chat = openRoomChat(this.api, { kind: 'dye', code: s.code, mode: s.mode, label: '奇想染坊' }, t => this.chat(t));
    }
    this._chat?.receive(s.chat, c => c.i === s.you.i, initial);
    this.state = s;
    this.connected = true;
    this._failures = 0;
    this._handler({ type: 'state', state: s });
  }
  async _connect(action, fields) {
    if (this._leaving) await this._leaving;
    if (this.active) return { ok: false, error: '已经在染坊房间中' };
    const generation = ++this._generation; this.active = true;
    this._sequence = 0; this._input = null;
    try {
      const r = await this._request(action, { ...fields, outfit: this.outfit, fabric:this.fabric });
      if (generation !== this._generation) {
        if (r.state && !this._leaving) void this._request('leave', { code: r.state.code, round: r.state.round }).catch(() => {});
        return { ok: false, cancelled: true };
      }
      this._accept(r.state); this._poll(generation);
      return { ok: true };
    } catch (e) {
      if (generation !== this._generation) return { ok: false, cancelled: true };
      await this.leave();
      return { ok: false, error: e.message || '染坊连接失败', reason: e.body?.code || null };
    }
  }
  async _poll(generation) {
    if (generation !== this._generation || !this.active) return;
    try {
      let r;
      if (this.state?.phase === 'play' && !this.state.paused && this._input) {
        r = await this._request('input', { code: this.roomCode, round: this.state.round,
          input: { ...this._input, seq: ++this._sequence } });
      } else r = await this._request('state', { code: this.roomCode });
      if (generation !== this._generation) return;
      this._accept(r.state);
    } catch (e) {
      if (generation !== this._generation) return;
      // 开始/结束恰好越过输入请求时，下一次只读取状态，不循环重发陈旧输入。
      if (e.status === 409 && ['DYE_ACTION_REJECTED', 'DYE_ROUND_CHANGED'].includes(e.code || e.body?.code)) this._input = null;
      else if ([401, 403, 404].includes(e.status) || ++this._failures >= 3) {
        const message = e.message || '染坊房间已断开';
        await this.leave();
        this._handler({ type: 'peer-left', error: message });
        return;
      }
    }
    this._timer = setTimeout(() => this._poll(generation), this.state?.phase === 'lobby' ? 350 : this.state?.phase === 'over' ? 1000 : 100);
  }
  queueInput(input) { this._input = { ...input }; }
  async command(action, fields = {}) {
    if (!this.active || !this.roomCode) return { ok: false, cancelled: true };
    const generation = this._generation;
    const r = await this._request(action, { code: this.roomCode, round: this.state?.round || null, ...fields });
    if (generation !== this._generation || !this.active) return { ok: false, cancelled: true };
    if (r.state) this._accept(r.state);
    return r;
  }
  ready(on) { return this.command('ready', { on }); }
  loaded() { return this.command('loaded'); }
  team(team) { return this.command('team', { team }); }
  start() {
    if (this._starting) return this._starting;
    this._starting = this.command('start', { revision: this.state.revision }).finally(() => { this._starting = null; });
    return this._starting;
  }
  setPaused(on) { this._input = null; return this.command('pause', { on }); }
  chat(text) { return this.command('chat', { text: String(text || '').slice(0, 80) }); }
  bye() { /* 离开通过有身份绑定的 API 完成。 */ }
  leave() {
    if (this._leaving) return this._leaving;
    const state = this.state;
    if (!this.active && !state) return Promise.resolve();
    this.state = null;
    this._chat?.close();
    this._chat = null;
    ++this._generation; this.active = this.connected = false;
    clearTimeout(this._timer);
    for (const ac of this._controllers) ac.abort();
    this._leaving = (async () => {
      try {
        let owned = state;
        // 创建请求取消时可能已经在服务器成功；用同一客户端标识查询并收尾。
        if (!owned) owned = (await this._request('current', {}, 1500)).state;
        if (owned) await this._request('leave', { code: owned.code, round: owned.round }, 2500);
      } catch { /* 服务端心跳超时也会清理房间 */ }
    })().finally(() => { this._leaving = null; });
    return this._leaving;
  }
}
