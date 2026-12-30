// 联机做客 · 传输适配器：把 TRTC v5 SDK 包成最小接口（join/send/close + 四个事件），
// 玩法层不接触 SDK 细节，以后换通道只改这里。SDK 按需动态加载，单机玩家零开销。
import { encodeMsg } from './mp-protocol.js';

const CMD_ID = 3; // 自定义消息通道号，双端一致即可

export class TrtcAdapter {
  constructor() { this.handlers = new Map(); this.client = null; this.joined = false; this.remote = new Set(); this.closed = false; }

  on(event, fn) { (this.handlers.get(event) || this.handlers.set(event, []).get(event)).push(fn); return this; }
  emit(event, detail) { for (const fn of this.handlers.get(event) || []) { try { fn(detail); } catch (e) { console.error('mp-adapter handler', event, e); } } }
  get remoteCount() { return this.remote.size; }

  async join({ sdkAppId, userId, userSig, roomId }) {
    const TRTC = (await import('trtc-sdk-v5')).default;
    if (this.closed) throw new Error('联机已取消');
    const client = TRTC.create();
    this.client = client;
    client.on(TRTC.EVENT.REMOTE_USER_ENTER, (e) => { this.remote.add(e.userId); this.emit('peer-join', e.userId); });
    client.on(TRTC.EVENT.REMOTE_USER_EXIT, (e) => { this.remote.delete(e.userId); this.emit('peer-exit', e.userId); });
    client.on(TRTC.EVENT.CUSTOM_MESSAGE, ({ userId: from, cmdId, data }) => {
      if (this.closed || (cmdId !== undefined && cmdId !== CMD_ID) || data?.byteLength > 900) return;
      try { this.emit('message', { from, text: new TextDecoder('utf-8', { fatal: true }).decode(data) }); } catch { /* 丢弃坏帧 */ }
    });
    client.on(TRTC.EVENT.KICKED_OUT, () => this.emit('kicked', {}));
    client.on(TRTC.EVENT.ERROR, (e) => this.emit('error', e));
    await client.enterRoom({ sdkAppId, userId, userSig, strRoomId: roomId, role: TRTC.TYPE.ROLE_ANCHOR, autoReceiveAudio: false, autoReceiveVideo: false });
    if (this.closed) { try { await client.exitRoom(); } finally { client.destroy?.(); } throw new Error('联机已取消'); }
    this.joined = true;
    return this;
  }

  send(obj) {
    if (!this.client || !this.joined) return false;
    try {
      Promise.resolve(this.client.sendCustomMessage({ cmdId: CMD_ID, data: new TextEncoder().encode(encodeMsg(obj)).buffer })).catch(() => this.emit('error', {}));
      return true;
    } catch { return false; }
  }

  sendRawText(text) {
    if (!this.client || !this.joined) return false;
    try {
      if (new TextEncoder().encode(text).length > 900) return false;
      Promise.resolve(this.client.sendCustomMessage({ cmdId: CMD_ID, data: new TextEncoder().encode(text).buffer })).catch(() => this.emit('error', {}));
      return true;
    } catch { return false; }
  }

  // 主动退出；幂等。
  async close() {
    this.closed = true;
    const client = this.client;
    this.client = null; this.joined = false; this.handlers.clear();
    if (!client) return;
    let timer;
    try { await Promise.race([client.exitRoom(), new Promise(resolve => { timer = setTimeout(resolve, 5000); })]); } catch { /* 退出失败不影响清理 */ }
    finally { clearTimeout(timer); }
    try { client.destroy?.(); } catch { /* 老版本无 destroy */ }
  }
}

// 房间码：6 位数字字符串（strRoomId）；展示与输入都按它来。
export function makeRoomCode() { return String(Math.floor(100000 + Math.random() * 900000)); }
export function validRoomCode(code) { return /^[0-9]{6}$/.test(String(code || '')); }
