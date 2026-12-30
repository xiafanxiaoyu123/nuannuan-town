// 奇想染坊 · 联机通道
// 复用做客用的 TRTC 房间（MpClient）与 6 位房间码，只增加一种 'dye' 业务消息。
// 对局里主机负责抽事件与最终判定，笔触由两端各自按确定性规则重放，游戏数据不过网。
import { MpClient } from '../core/mp-client.js';

import { DYE_NET_V, parseDyeMessage } from '../shared/dye-protocol.js';
export { DYE_NET_V };

export class DyeNet {
  constructor({ identity, ticketFn, onEvent }) {
    this._onEvent = onEvent || (() => {});
    this.peer = null;
    this.started = false;
    this.mp = new MpClient({
      identity,
      ticketFn,
      onEvent: (ev) => this._route(ev),
    });
  }
  get active() { return !!this.mp?.isActive; }
  get connected() { return !!this.mp?.handshakeDone; }
  get role() { return this.mp?.role || null; }
  get roomCode() { return this.mp?.roomCode || null; }
  get peerName() { return this.peer?.name || this.mp?.peer?.name || '朋友'; }

  host() { return this.mp.host(); }
  join(code) { return this.mp.join(code); }
  bye(reason) { try { this.mp.bye(reason); } catch { /* best effort */ } }
  leave() {
    clearInterval(this._finalRetry);
    clearInterval(this._helloRetry);
    clearInterval(this._strokeRetry);
    this._pendingStrokes?.clear();
    this._finalResolve?.(false);
    this._finalResolve = null;
    return this.mp.teardown('dye-leave');
  }
  // 面板与对局视图交接同一个房间：换处理者时不断线，晚到的消息交给当前处理者。
  setHandler(fn) {
    if (typeof fn === 'function') this._onEvent = fn;
    return this;
  }

  // 发送一条染料消息；通道没握手完成就静默丢弃（晚到消息不能污染下一局）。
  send(payload) {
    if (!this.mp?.handshakeDone || !payload || typeof payload !== 'object') return false;
    const raw = { ...payload, k: 'dye', v: DYE_NET_V };
    if (payload.t === 'start' && !this.roundId) this.roundId = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    raw.round = this.roundId;
    if (payload.t === 'clock' || payload.t === 'pause') raw.c = this._controlSeq = (this._controlSeq || 0) + 1;
    if (payload.t === 'stroke') { raw.st = payload.stroke; delete raw.stroke; }
    if (payload.t === 'pose') raw.mess = payload.mess ? 1 : 0;
    const msg = parseDyeMessage(raw, this.role);
    if (!msg) return false;
    if (msg.t === 'stroke') this._trackStroke(msg);
    try { return this.mp.sendDye(msg); } catch { return false; }
  }

  _trackStroke(msg) {
    this._pendingStrokes ||= new Map();
    if (this._pendingStrokes.size >= 64) { this._onEvent({ type: 'sync-failed' }); return; }
    this._pendingStrokes.set(msg.st.s, { msg, since: Date.now(), last: Date.now() });
    if (this._strokeRetry) return;
    this._strokeRetry = setInterval(() => {
      let sent = 0;
      for (const pending of this._pendingStrokes.values()) {
        if (Date.now() - pending.since > 6000) {
          clearInterval(this._strokeRetry); this._strokeRetry = null;
          this._pendingStrokes.clear(); this._onEvent({ type: 'sync-failed' }); return;
        }
        if (sent >= 4 || Date.now() - pending.last < 200) continue;
        pending.last = Date.now(); sent++;
        try { this.mp.sendDye(pending.msg); } catch { /* bounded retry */ }
      }
      if (!this._pendingStrokes.size) { clearInterval(this._strokeRetry); this._strokeRetry = null; }
    }, 250);
  }

  // 结果在收到确认前重发；同一局重复结果只确认，不重复结算。
  sendFinal(payload) {
    if (!this.connected || this.role !== 'host') return Promise.resolve(false);
    clearInterval(this._strokeRetry); this._strokeRetry = null;
    this._pendingStrokes?.clear();
    return new Promise(resolve => {
      this._finalResolve = resolve;
      let attempts = 0;
      const retry = () => {
        if (++attempts > 10 || !this.connected) {
          clearInterval(this._finalRetry); this._finalResolve = null; resolve(false); return;
        }
        this.send({ ...payload, t: 'end' });
      };
      this._finalRetry = setInterval(retry, 400);
      retry();
    });
  }

  _route(ev) {
    switch (ev.type) {
      case 'room-open':
        this._onEvent({ type: 'room-open', role: ev.role, roomCode: ev.roomCode });
        break;
      case 'peer-ready':
        this.peer = { name: ev.peer?.name || '朋友', color: ev.peer?.dyeColor || 2, outfit: { ...ev.peer?.outfit } };
        this._pendingReady = { type: 'peer-ready', role: ev.role, peer: this.peer };
        if (this._peerCompatible) {
          this._onEvent(this._pendingReady); this._pendingReady = null;
        } else {
          let attempts = 0;
          const hello = () => {
            if (++attempts > 10) {
              clearInterval(this._helloRetry);
              this._onEvent({ type: 'version-mismatch' });
              return;
            }
            this.send({ t: 'hello' });
          };
          this._helloRetry = setInterval(hello, 400);
          queueMicrotask(hello);
        }
        break;
      case 'dye': {
        const m = ev.msg;
        if (m?.k === 'dye' && m.v !== DYE_NET_V) {
          this._onEvent({ type: 'version-mismatch' });
          return;
        }
        const msg = parseDyeMessage(m, this.role === 'host' ? 'guest' : 'host');
        if (!msg) return;
        if (msg.t === 'hello') {
          clearInterval(this._helloRetry);
          if (!this._peerCompatible) { this._peerCompatible = true; this.send({ t: 'hello' }); }
          if (this._pendingReady) { this._onEvent(this._pendingReady); this._pendingReady = null; }
          return;
        }
        if (msg.t === 'start') {
          if (this.roundId && this.roundId !== msg.round) return;
          this.roundId = msg.round;
        } else if (msg.t !== 'hello' && msg.t !== 'ping' && msg.round !== this.roundId) return;
        if (msg.t === 'ack') {
          clearInterval(this._finalRetry);
          this._finalResolve?.(true); this._finalResolve = null;
          return;
        }
        if (msg.t === 'receipt') { this._pendingStrokes?.delete(msg.s); return; }
        if (msg.t === 'clock' || msg.t === 'pause') {
          if (msg.c <= (this._controlSeen || 0)) return;
          this._controlSeen = msg.c;
        }
        if (msg.t === 'end') {
          clearInterval(this._strokeRetry); this._strokeRetry = null;
          this._pendingStrokes?.clear();
        }
        const accepted = this._onEvent({ type: 'dye', msg });
        if (msg.t === 'stroke' && accepted === true) this.send({ t: 'receipt', p: msg.st.p, s: msg.st.s });
        break;
      }
      case 'peer-left':
        this._onEvent({ type: 'peer-left', reason: ev.reason });
        break;
      case 'room-full':
      case 'room-full-self':
        this._onEvent({ type: 'room-full', self: ev.type === 'room-full-self' });
        break;
      case 'version-mismatch':
        this._onEvent({ type: 'version-mismatch' });
        break;
      case 'teardown':
        clearInterval(this._helloRetry);
        clearInterval(this._strokeRetry); this._strokeRetry = null;
        this._pendingStrokes?.clear();
        clearInterval(this._finalRetry); this._finalResolve?.(false); this._finalResolve = null;
        this._onEvent({ type: 'teardown', reason: ev.reason });
        break;
      default:
        break;
    }
  }
}
