// 每次入房独占一个聊天入口。旧连接的轮询、关闭和缓存的发送按钮都不能影响新房间。
export function openRoomChat(api, details, send) {
  let lastSeq = 0;
  const room = {
    ...details,
    sendChat: text => api?.activeRoom === room ? send(text) : Promise.resolve({ ok: false, cancelled: true }),
  };
  api?.setActiveRoom?.(room);
  const context = details.shop ? { roomKind: details.kind, shop: details.shop } : { roomKind: details.kind };
  return {
    receive(messages, isSelf, initial) {
      if (api?.activeRoom !== room) return;
      for (const msg of messages || []) {
        if (msg.seq <= lastSeq) continue;
        lastSeq = msg.seq;
        const own = isSelf(msg);
        if (own || !initial) api.onRoomChat?.({ ...context, ...msg, isSelf: own });
      }
    },
    close() {
      if (api?.activeRoom === room) api.setActiveRoom?.(null);
    },
  };
}
