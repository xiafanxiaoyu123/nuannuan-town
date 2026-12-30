// 局域网配对直连（WebRTC DataChannel）：同一 WiFi / 热点下两台设备免服务器互连。
// 两步配对：房主生成配对码① → 朋友粘贴后回传配对码② → 房主粘贴完成连接。
// 不配置 STUN/TURN：同网段 host candidate 直连；配对码是 Base64(SDP JSON)，约 1-3 KB。
// 只承载本机玩法消息，绝不传存档、密钥或个人信息；关闭即销毁。

const encodeCode = (obj) => {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};
const decodeCode = (code) => {
  try {
    const binary = atob(String(code || '').trim().replace(/\s+/g, ''));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
};

const CHANNEL_LABEL = 'nuannuan-lan';
// ICE 收集上限：同网段直连通常几百毫秒；超时就用已收集到的候选（host candidate 已足够）。
const GATHER_TIMEOUT = 2500;

export class LanLink {
  constructor({ role } = {}) {
    this.role = role === 'host' ? 'host' : 'guest';
    this.handlers = new Map();
    this.pc = null; this.dc = null;
    this.joined = false; this.closed = false;
  }

  on(event, fn) {
    const list = this.handlers.get(event) || this.handlers.set(event, []).get(event);
    list.push(fn); return this;
  }
  emit(event, detail) { for (const fn of this.handlers.get(event) || []) { try { fn(detail); } catch (e) { console.error('lan-link handler', event, e); } } }
  get remoteCount() { return this.joined ? 1 : 0; }

  // 房主：生成配对码①（offer）。完成 ICE 收集后返回。
  async createOffer() {
    if (this.closed || this.pc) throw new Error('配对已开始');
    this.pc = new RTCPeerConnection({ iceServers: [] });
    this.dc = this.pc.createDataChannel(CHANNEL_LABEL, { ordered: true });
    this._wireChannel();
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    await this._gathered();
    if (this.closed) throw new Error('配对已取消');
    return encodeCode({ t: 'o', sdp: this.pc.localDescription.sdp });
  }

  // 朋友：粘贴配对码①，生成配对码②（answer）。
  async acceptOffer(code) {
    if (this.closed || this.pc) throw new Error('配对已开始');
    const data = decodeCode(code);
    if (data?.t !== 'o' || typeof data.sdp !== 'string' || !data.sdp.includes('datachannel')) throw new Error('配对码①不完整，请让房主重新复制');
    this.pc = new RTCPeerConnection({ iceServers: [] });
    this.pc.ondatachannel = (event) => { this.dc = event.channel; this._wireChannel(); };
    await this.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    await this._gathered();
    if (this.closed) throw new Error('配对已取消');
    return encodeCode({ t: 'a', sdp: this.pc.localDescription.sdp });
  }

  // 房主：粘贴朋友回传的配对码②，连接完成后触发 open。
  async acceptAnswerCode(code) {
    if (!this.pc) throw new Error('请先生成配对码①');
    const data = decodeCode(code);
    if (data?.t !== 'a' || typeof data.sdp !== 'string') throw new Error('这不是回传的配对码②，请核对后重试');
    await this.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
    await this._opened();
    return true;
  }

  _wireChannel() {
    this.dc.onopen = () => { if (!this.closed) { this.joined = true; this.emit('open', {}); } };
    this.dc.onclose = () => { if (!this.closed) { this.joined = false; this.emit('close', {}); } };
    this.dc.onmessage = (event) => {
      if (this.closed || typeof event.data !== 'string' || !event.data) return;
      this.emit('message', { from: 'lan-peer', text: event.data });
    };
    this.dc.onerror = () => { if (!this.closed) this.emit('error', {}); };
  }

  _gathered() {
    if (this.pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => { this.pc?.removeEventListener('icegatheringstatechange', onChange); clearTimeout(timer); resolve(); };
      const onChange = () => { if (this.pc.iceGatheringState === 'complete') done(); };
      this.pc.addEventListener('icegatheringstatechange', onChange);
      const timer = setTimeout(done, GATHER_TIMEOUT);
    });
  }

  _opened() {
    if (this.joined) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const off = { open: null, close: null };
      const timer = setTimeout(() => { this.off('open', off.open); this.off('close', off.close); reject(new Error('连接没有建立，请重新配对')); }, 20000);
      const cleanup = () => { clearTimeout(timer); this.off('open', off.open); this.off('close', off.close); };
      off.open = () => { cleanup(); resolve(); };
      off.close = () => { cleanup(); reject(new Error('连接已断开，请重新配对')); };
      this.on('open', off.open).on('close', off.close);
    });
  }
  off(event, fn) { const list = this.handlers.get(event); if (list) this.handlers.set(event, list.filter((x) => x !== fn)); }

  send(obj) {
    if (!this.dc || this.dc.readyState !== 'open' || this.closed) return false;
    try { this.dc.send(JSON.stringify(obj)); return true; } catch { return false; }
  }
  sendRawText(text) {
    if (!this.dc || this.dc.readyState !== 'open' || this.closed) return false;
    try { this.dc.send(String(text)); return true; } catch { return false; }
  }
  async close() {
    if (this.closed) return;
    this.closed = true; this.joined = false;
    try { this.dc?.close(); } catch { /* 已关闭 */ }
    try { this.pc?.close(); } catch { /* 已关闭 */ }
    this.dc = this.pc = null;
    this.emit('close', {});
    this.handlers.clear();
  }
}
