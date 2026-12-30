// 局域网做客 · 传输适配器：把已配对完成的 LanLink 包成与 TrtcAdapter 同接口的对象，
// MpClient 无需感知传输差异（文件头约定：换通道只改 adapterFactory）。
// LanLink 必须已连接（open）后再交给 MpClient；join() 仅做幂等确认。
import { LanLink } from './lan-link.js';

export class LanAdapter {
  constructor(link) {
    if (!(link instanceof LanLink) || !link.joined) throw new Error('局域网连接尚未建立');
    this.link = link;
    this.joined = true;
    this.closed = false;
    this.handlers = new Map();
    link.on('message', ({ text }) => { if (!this.closed) this.emit('message', { from: 'lan-peer', text }); });
    link.on('close', () => {
      if (this.closed) return;
      // 对端断线只关闭了数据通道，仍需释放本机的 PeerConnection。
      this.emit('error', { reason: 'lan-close' });
      void this.close();
    });
    link.on('error', () => { if (!this.closed) this.emit('error', { reason: 'lan-error' }); });
  }

  on(event, fn) {
    const list = this.handlers.get(event) || this.handlers.set(event, []).get(event);
    list.push(fn); return this;
  }
  emit(event, detail) { for (const fn of this.handlers.get(event) || []) { try { fn(detail); } catch (e) { console.error('lan-adapter handler', event, e); } } }
  get remoteCount() { return this.link.remoteCount; }

  // 连接在配对阶段已完成；这里只做状态确认，保持与 TrtcAdapter 相同的调用形态。
  async join() {
    if (this.closed || !this.link.joined) throw new Error('局域网连接已断开');
    this.joined = true;
    return this;
  }

  send(obj) { return this.closed ? false : this.link.send(obj); }
  sendRawText(text) { return this.closed ? false : this.link.sendRawText(text); }

  async close() {
    if (this.closed) return;
    this.closed = true;
    this.joined = false;
    this.handlers.clear();
    await this.link.close();
  }
}
