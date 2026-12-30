// 染坊局域网对战：房主设备本地跑 DyeSession（权威），访客通过 DataChannel 发输入、收快照。
// 房主端与 DyeLocalClient 同形（local/authoritative/tick），访客端与 DyeRoomClient 同形（authoritative）。
// 结算走本地 settle（dye.js 对 net.lan 走与 net.local 相同分支），不写服务器战绩、不依赖 cloud_sync。
import { DyeSession } from '../shared/dye-session.js';
import { readDyeRoom } from '../shared/dye-room-protocol.js';

const GUEST_ID = 'lan-guest', HOST_ID = 'lan-host';
const GUEST_VIEW_GAP = 100; // 房主 → 访客快照节流（与服务器房间 100ms 轮询一致）

export class LanDyeHost {
  constructor({ mode = 'brawl', mapTheme = 'canyon', outfit = {}, fabric = null, name = '暖暖', layout = 'forked', duration = null, machineOpenAt = null, loadGate = false } = {}) {
    this.local = true; this.authoritative = true; this.lan = true;
    this.active = this.connected = true; this.ended = false;
    this.role = 'host'; this.localIndex = 1; this.roomCode = '000000';
    this.outfit = { ...outfit }; this.name = String(name || '暖暖').slice(0, 12);
    this.handler = () => {}; this.sequence = 0; this.guestSequence = 0;
    this.link = null; this._guestJoined = false; this._lastSent = 0; this._leaving = null; this.chatList = []; this.chatSeq = 0;
    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0 || 1;
    this.session = new DyeSession({ loadGate, id: `lan_${Date.now().toString(36)}_${seed.toString(36)}`, hostId: HOST_ID, seed, capacity: 2, mode, mapTheme, layout, duration, machineOpenAt });
    this.session.addPlayer({ id: HOST_ID, name: this.name, outfit, fabric });
    this.publish();
  }
  setHandler(fn) { this.handler = fn || (() => {}); return this; }
  host() { return Promise.resolve({ ok: true }); }
  join() { return Promise.resolve({ ok: false, error: '房主不需要加入' }); }
  get roundId() { return this.state?.round || null; }
  playerOutfit(i) { return this.state?.members.find((m) => m.i === i)?.outfit; }
  playerFabric(i) { return this.state?.members.find((m) => m.i === i)?.fabric || null; }
  // —— 配对完成后由面板调用：挂上 DataChannel，等朋友进大厅 ——
  attach(link) {
    this.link = link;
    link.on('message', ({ text }) => { try { this._onMessage(JSON.parse(text)); } catch { /* 丢弃坏帧 */ } });
    link.on('close', () => {
      if (this.active && !this.ended) {
        this.active = this.connected = false; this.ended = true;
        this.handler({ type: 'peer-left', error: '朋友断开了局域网连接' });
      }
    });
    if (this.state?.phase === 'lobby') this._sendGuestView(true);
  }
  beginHost() { return Promise.resolve({ ok: true }); }
  publish() {
    this.state = { protocol: 1, code: this.roomCode, ...this.session.snapshot(), chat: this.chatList, you: { i: 1, role: 'host' } };
    if (Array.isArray(this.chatList) && this.chatList.length) {
      const prev = this._lastChatSeq || 0;
      for (const c of this.chatList) {
        if (c.seq > prev) {
          this._lastChatSeq = c.seq;
          globalThis.dispatchEvent?.(new CustomEvent('nuannuan:room-chat', { detail: { roomKind: 'dye', ...c, isSelf: c.i === this.localIndex } }));
        }
      }
    }
    this.handler({ type: 'state', state: this.state });
  }
  _guestView() {
    const m = this.session.members.get(GUEST_ID);
    return m ? { protocol: 1, code: this.roomCode, ...this.session.snapshot(), chat: this.chatList, you: { i: m.i, role: 'guest' } } : null;
  }
  _sendGuestView(force = false) {
    if (!this.link) return;
    const now = performance.now();
    if (!force && now - this._lastSent < GUEST_VIEW_GAP) return;
    this._lastSent = now;
    const view = this._guestView();
    if (view) this.link.send({ k: 'dye-state', state: view });
  }
  _onMessage(msg) {
    if (this.ended || !msg || typeof msg !== 'object') return;
    switch (msg.k) {
      case 'dye-join': {
        if (!this.session.members.has(GUEST_ID)) {
          if (!this.session.addPlayer({ id: GUEST_ID, name: String(msg.name || '朋友').slice(0, 12), outfit: msg.outfit || {}, fabric: msg.fabric || null })) return;
          this._guestJoined = true;
        }
        this.publish(); this._sendGuestView(true);
        break;
      }
      case 'dye-ready': this.session.setReady(GUEST_ID, !!msg.on); this.publish(); this._sendGuestView(true); break;
      case 'dye-loaded': this.session.setLoaded(GUEST_ID); this.publish(); this._sendGuestView(true); break;
      case 'dye-team': if (typeof this.session.setTeam === 'function') { this.session.setTeam(GUEST_ID, msg.team | 0); this.publish(); this._sendGuestView(true); } break;
      case 'dye-pause': this.session.setPaused(GUEST_ID, !!msg.on); this.publish(); this._sendGuestView(true); break;
      case 'dye-chat': {
        const text = typeof msg.text === 'string' ? msg.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
        if (text) {
          const m = this.session.members.get(GUEST_ID);
          this.chatList = [...this.chatList, { seq: ++this.chatSeq, i: m?.i || 2, name: m?.name || '朋友', text, at: Date.now() }].slice(-20);
          this.session.revision++;
          this.publish(); this._sendGuestView(true);
        }
        break;
      }
      case 'dye-input': if (this.session.phase === 'play' && !this.session.pauseOwners.size) this.session.setInput(GUEST_ID, { ...msg.input, seq: ++this.guestSequence }); break;
      case 'dye-leave': void this.leave(); this.handler({ type: 'peer-left', error: '朋友离开了染坊' }); break;
      default: break;
    }
  }
  queueInput(input) { this.session.setInput(HOST_ID, { ...input, seq: ++this.sequence }); }
  tick(dt) {
    if (!this.active || this.ended) return;
    const s = this.session;
    if (!s.pauseOwners.size) s.advance(Math.max(0, Math.min(0.25, dt)));
    this.publish();
    if (this._guestJoined) this._sendGuestView();
    if (s.phase === 'over') { this.ended = true; this._sendGuestView(true); }
  }
  async setPaused(on) { this.session.setPaused(HOST_ID, !!on); this.publish(); this._sendGuestView(true); }
  async chat(rawText) {
    const text = typeof rawText === 'string' ? rawText.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80) : '';
    if (!text) return { ok: false };
    this.chatList = [...this.chatList, { seq: ++this.chatSeq, i: 1, name: this.name, text, at: Date.now() }].slice(-20);
    this.session.revision++;
    this.publish(); this._sendGuestView(true);
    return { ok: true };
  }
  async ready(on) { this.session.setReady(HOST_ID, !!on); this.publish(); this._sendGuestView(true); return { ok: true }; }
  async loaded() { this.session.setLoaded(HOST_ID); this.publish(); this._sendGuestView(true); return { ok: true }; }
  async team(team) { if (typeof this.session.setTeam === 'function') { this.session.setTeam(HOST_ID, team | 0); this.publish(); this._sendGuestView(true); } return { ok: true }; }
  start() {
    if (this._starting) return this._starting;
    const date = new Date();
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    this._starting = Promise.resolve().then(() => {
      if (!this.session.start(HOST_ID, { mode: this.session.mode, day })) throw new Error('请等朋友进房并准备后再开始');
      this.publish(); this._sendGuestView(true);
      return { ok: true };
    }).finally(() => { this._starting = null; });
    return this._starting;
  }
  bye() {}
  leave() {
    if (this._leaving) return this._leaving;
    this.active = this.connected = false; this.ended = true;
    try { this.link?.send({ k: 'dye-bye', reason: '房主结束了' }); } catch { /* 已断开 */ }
    this._leaving = Promise.resolve().then(() => this.link?.close()).catch(() => {});
    return this._leaving;
  }
}

export class LanDyeGuest {
  constructor({ outfit = {}, fabric = null, name = '朋友' } = {}) {
    this.local = false; this.authoritative = true; this.lan = true;
    this.active = this.connected = false; this.ended = false;
    this.role = 'guest'; this.localIndex = 2; this.roomCode = '000000';
    this.outfit = { ...outfit }; this.fabric = fabric; this.name = String(name || '朋友').slice(0, 12);
    this.handler = () => {}; this.state = null; this.link = null;
    this._input = null; this._inputTimer = null; this._waitOk = null; this._waitFail = null;
  }
  setHandler(fn) { this.handler = fn || (() => {}); return this; }
  get roundId() { return this.state?.round || null; }
  playerOutfit(i) { return this.state?.members.find((m) => m.i === i)?.outfit; }
  playerFabric(i) { return this.state?.members.find((m) => m.i === i)?.fabric || null; }
  // 配对完成后由面板调用：先向房主报名进大厅，拿到第一份大厅快照才算成功。
  joinLan(link) {
    if (this.ended) return Promise.resolve({ ok: false, error: '局域网连接已结束，请重新配对' });
    this.link = link; this.active = true;
    link.on('message', ({ text }) => { try { this._onMessage(JSON.parse(text)); } catch { /* 丢弃坏帧 */ } });
    link.on('close', () => { if (this.active) this._fail('房主断开了局域网连接'); });
    link.send({ k: 'dye-join', name: this.name, outfit: this.outfit, fabric: this.fabric });
    return new Promise((resolve) => {
      const finish = (result) => {
        clearTimeout(timer);
        if (this._waitOk === finishOk) this._waitOk = null;
        if (this._waitFail === finishFail) this._waitFail = null;
        resolve(result);
      };
      const finishOk = () => finish({ ok: true });
      const finishFail = (error) => finish({ ok: false, error });
      const timer = setTimeout(() => { if (!this.connected) this._fail('房主没有响应，请重新配对', false); }, 8000);
      this._waitOk = finishOk;
      this._waitFail = finishFail;
    });
  }
  join() { return this.joinLan(this.link); }
  _accept(state) {
    if (this.ended) return;
    this.state = state; this.connected = true; this.localIndex = state.you.i;
    if (Array.isArray(state.chat) && state.chat.length) {
      const prev = this._lastChatSeq || 0;
      for (const c of state.chat) {
        if (c.seq > prev) {
          this._lastChatSeq = c.seq;
          globalThis.dispatchEvent?.(new CustomEvent('nuannuan:room-chat', { detail: { roomKind: 'dye', ...c, isSelf: c.i === this.localIndex } }));
        }
      }
    }
    this.handler({ type: 'state', state });
    if (state.phase === 'play' && !state.paused && !this._inputTimer) this._inputTimer = setInterval(() => this._pushInput(), 80);
    if (state.phase !== 'play' || state.paused) this._stopInput();
    if (state.phase === 'over') { this.ended = true; this._stopInput(); }
    if (this.connected && this._waitOk) { const done = this._waitOk; this._waitOk = null; done(); }
  }
  _onMessage(msg) {
    if (this.ended || !msg || typeof msg !== 'object') return;
    if (msg.k === 'dye-state') {
      try { this._accept(readDyeRoom(msg.state)); } catch (e) { this._fail(e.message || '局域网房间状态不完整'); }
      return;
    }
    if (msg.k === 'dye-bye') this._fail(String(msg.reason || '房主结束了'));
  }
  _fail(message, notify = true) {
    if (this.ended) return;
    this.active = this.connected = false;
    this.ended = true;
    this._stopInput();
    this._input = null;
    this._waitFail?.(message);
    this._waitFail = null;
    if (notify) this.handler({ type: 'peer-left', error: message });
  }
  _pushInput() {
    if (!this.active || !this.connected || this.ended || !this.link || !this._input) return;
    this._seq = (this._seq || 0) + 1;
    this.link.send({ k: 'dye-input', input: { ...this._input, seq: this._seq } });
  }
  _stopInput() { clearInterval(this._inputTimer); this._inputTimer = null; }
  queueInput(input) { this._input = { ...input }; }
  async command(action, fields = {}) {
    if (!this.active || !this.connected || this.ended) return { ok: false, error: '局域网连接已断开' };
    if (action === 'ready') { this.link?.send({ k: 'dye-ready', on: !!fields.on }); return { ok: true }; }
    if (action === 'loaded') { this.link?.send({ k: 'dye-loaded' }); return { ok: true }; }
    if (action === 'team') { this.link?.send({ k: 'dye-team', team: fields.team | 0 }); return { ok: true }; }
    if (action === 'pause') { this.link?.send({ k: 'dye-pause', on: !!fields.on }); return { ok: true }; }
    if (action === 'chat') { this.link?.send({ k: 'dye-chat', text: String(fields.text || '').slice(0, 80) }); return { ok: true }; }
    return { ok: false };
  }
  ready(on) { return this.command('ready', { on }); }
  loaded() { return this.command('loaded'); }
  team(team) { return this.command('team', { team }); }
  setPaused(on) { this._input = null; return this.command('pause', { on }); }
  chat(text) { return this.command('chat', { text }); }
  start() { return Promise.resolve({ ok: false, error: '房主才会开始比赛' }); }
  bye() {}
  leave() {
    if (this._leaving) return this._leaving;
    this.active = this.connected = false; this.ended = true;
    this._stopInput();
    try { this.link?.send({ k: 'dye-leave' }); } catch { /* 已断开 */ }
    this._leaving = Promise.resolve().then(() => this.link?.close()).catch(() => {});
    return this._leaving;
  }
}
