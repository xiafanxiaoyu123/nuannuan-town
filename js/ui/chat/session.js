// 会话只留在当前页面。旧请求即便迟到也只能回到原收件人，不得借用新的输入框。
const books = new WeakMap();

export function chatBook(ui, owner) {
  const previous = books.get(ui);
  if (previous?.owner === owner) return previous;
  previous?.clear();
  const book = new ConversationBook(owner);
  books.set(ui, book);
  return book;
}

function conversation(id, kind) {
  return { id, kind, draft: '', messages: [], pending: false, loading: false, retired: false, serial: 0, problem: '' };
}

function retire(chat) {
  if (!chat) return;
  chat.serial++;
  chat.retired = true;
  chat.messages = [];
  chat.draft = '';
  chat.problem = '';
}

class ConversationBook {
  constructor(owner) {
    this.owner = owner;
    this.summary = { friends: [], incoming: [], outgoing: [], unreadTotal: 0, incomingCount: 0 };
    this.summaryIssue = '';
    this.fetching = null;
    this.revision = 0;
    this.friends = new Map();
    this.local = null;
    this.retired = false;
  }

  refresh(account) {
    if (!account.profile || this.retired) return Promise.resolve(false);
    if (this.fetching) return this.fetching;
    const revision = ++this.revision;
    const request = this.load(account, revision);
    // 两个入口可能同步收到同一条私聊通知；只合并本轮派发，避免屏蔽后到的变更。
    this.fetching = request;
    queueMicrotask(() => { if (this.fetching === request) this.fetching = null; });
    return request;
  }

  async load(account, revision) {
    const ownerId = account.profile.id;
    const current = () => !this.retired && revision === this.revision && account.profile?.id === ownerId;
    try {
      const data = await account.friendsSummary();
      if (!current()) return false;
      if (!this.applySummary(data,ownerId)) throw new Error();
      return true;
    } catch {
      if (current()) this.summaryIssue = '好友列表暂时无法更新，请检查连接。';
      return false;
    }
  }

  applySummary(data, ownerId) {
    if (this.retired || !data?.ok || !Array.isArray(data.friends)) return false;
    const friends = data.friends.filter(f => f?.userId && f.username && f.userId !== ownerId);
    this.retain(friends);
    this.summary = { friends, incoming: data.incoming || [], outgoing: data.outgoing || [],
      blocked:Array.isArray(data.blocked) ? data.blocked : null,
      unreadTotal: data.unreadTotal || 0, incomingCount: data.incomingCount || 0 };
    this.summaryIssue = '';
    return true;
  }

  contactChanged({summary, ownerId}) {
    this.revision++;
    this.fetching = null;
    return this.applySummary(summary, ownerId);
  }

  privateChat(friendId) {
    if (!friendId || this.retired) return null;
    if (!this.friends.has(friendId)) this.friends.set(friendId, conversation(friendId, 'friend'));
    return this.friends.get(friendId);
  }

  room(roomId) {
    if (this.retired) return null;
    if (this.local?.id !== roomId) {
      retire(this.local);
      this.local = conversation(roomId, 'room');
    }
    return this.local;
  }

  retain(friends) {
    const ids = new Set(friends.map(f => f.userId));
    for (const [id, chat] of this.friends) {
      if (ids.has(id)) continue;
      retire(chat);
      this.friends.delete(id);
    }
  }

  clear() {
    this.retired = true;
    this.summary = { friends: [], incoming: [], outgoing: [], unreadTotal: 0, incomingCount: 0 };
    this.retain([]);
    retire(this.local);
  }
}

function belongsTo(chat, me, msg) {
  return !!msg && (msg.senderId === me && msg.receiverId === chat.id || msg.senderId === chat.id && msg.receiverId === me);
}

export function recordSentMessage(chat, me, message) {
  if (!chat || chat.retired || message?.senderId !== me || !belongsTo(chat, me, message)) return false;
  if (!message.id || chat.messages.some(m => m.id === message.id)) return !!message.id;
  chat.messages = [...chat.messages, message].slice(-60);
  return true;
}

export async function readPrivateChat(chat, account) {
  if (!chat || chat.retired || !account.profile) return false;
  const serial = ++chat.serial, me = account.profile.id, previous = chat.messages;
  const current = () => !chat.retired && chat.serial === serial && me === account.profile?.id;
  chat.loading = true;
  chat.problem = '';
  try {
    const result = await account.friendMessages(chat.id);
    if (!current()) return false;
    if (!result?.ok || !Array.isArray(result.messages) || (result.friend && result.friend.userId !== chat.id)) {
      throw new Error('私聊记录没有更新，请重试。');
    }
    // 拉取过程中刚刚发出的消息可能还不在这批历史里。
    const arrivals = chat.messages.filter(m => !previous.includes(m));
    chat.messages = result.messages.filter(m => m.id && belongsTo(chat, me, m)).slice(-60);
    for (const message of arrivals) recordSentMessage(chat, me, message);
    return true;
  } catch (err) {
    if (current()) chat.problem = err.message || '私聊记录读取失败。';
    return false;
  } finally {
    if (current()) chat.loading = false;
  }
}

// 点击时锁定草稿和收件人。网络异常不重发，保留原文供玩家先核对送达状况。
export async function sendDraft(chat, send) {
  if (!chat || chat.retired || chat.pending) return false;
  const draft = chat.draft, text = draft.trim();
  if (!text || text.length > (chat.kind === 'friend' ? 120 : 80)) return false;
  if (chat.kind === 'friend' && /^\[料理礼盒:/i.test(text)) {
    chat.problem = '请用料理分享入口，不能把普通消息写成礼盒。';
    return false;
  }
  chat.pending = true;
  chat.problem = '';
  try {
    const sent = await send(text);
    if (chat.retired) return false;
    if (!sent) throw new Error();
    if (chat.draft === draft) chat.draft = '';
    return true;
  } catch {
    if (!chat.retired) chat.problem = '发送未确认，已保留草稿。请先核对消息记录。';
    return false;
  } finally {
    chat.pending = false;
  }
}

export function appendRoomMessage(chat, message) {
  if (!chat || chat.retired || !message || typeof message.text !== 'string' || !message.text.trim()) return false;
  const duplicate = chat.messages.some(m => message.seq ? m.seq === message.seq :
    m.name === message.name && m.text === message.text && Math.abs(m.at - message.at) < 400);
  if (duplicate) return false;
  chat.messages = [...chat.messages.slice(-49), {
    seq: message.seq || 0, npcId: message.npcId, name: message.name || '伙伴', text: message.text, isSelf: !!message.isSelf, at: message.at || Date.now(),
  }];
  return true;
}
