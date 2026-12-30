// 反馈不随游戏存档迁移。只有服务端返回记录后才撤销原来的待发送项。
const TOKEN_KEY = 'nikki-town-feedback-token-v1';
const ITEMS_KEY = 'nikki-town-feedback-cache-v1';
const SEEN_KEY = 'nikki-town-feedback-seen-v1';

function read(key, fallback) {
  try { return JSON.parse(globalThis.localStorage?.getItem(key) || 'null') ?? fallback; }
  catch { return fallback; }
}

function write(key, value) {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

function items() {
  const stored = read(ITEMS_KEY, []);
  return Array.isArray(stored) ? stored.filter(it => it?.id && Array.isArray(it.platforms)) : [];
}

function remember(list, submitted) {
  const saved = write(ITEMS_KEY, list);
  if (!saved && submitted?.localOnly) throw new Error('本机空间不足，反馈尚未发送，请先复制文字。');
  globalThis.dispatchEvent?.(new CustomEvent('nuannuan:account', { detail: { type: 'feedback', items: list, submitted } }));
}

function seenVersions() {
  const seen = read(SEEN_KEY, {});
  return seen && typeof seen === 'object' && !Array.isArray(seen) ? seen : {};
}

function markSeenFeedback(list) {
  const seen = seenVersions();
  for (const it of list) {
    if (it?.id && it.status && it.status !== 'pending') seen[it.id] = Number(it.revision) || 1;
  }
  write(SEEN_KEY, seen);
}

function hasUnreadFeedback() {
  const seen = seenVersions();
  return items().some(it => it.status && it.status !== 'pending' && (seen[it.id] || 0) < (Number(it.revision) || 1));
}

function newId(prefix) {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return prefix + Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}

function merge(local, remote) {
  const ids = new Set(remote.map(it => it.id));
  const waiting = local.filter(it => it.localOnly && !ids.has(it.id));
  return [...waiting, ...remote.slice(0, Math.max(0, 50 - waiting.length))];
}

function pendingItem(draft, owner) {
  const { platforms, bugText, suggestionText, requestKey, playerName } = draft;
  const now = Date.now();
  return {
    id: 'fb_local_' + requestKey, username: playerName, owner,
    platforms, bugText, suggestionText, requestKey,
    kind: bugText && suggestionText ? 'both' : bugText ? 'bug' : 'suggestion',
    status: 'pending', statusLabel: '等待发送', revision: 1, adminNote: '',
    createdAt: now, updatedAt: now, reviewedAt: null, localOnly: true,
  };
}

export function createFeedbackClient({ request, profile, offline }) {
  let token = '', refreshing;

  function feedbackClientToken() {
    if (token) return token;
    try { token = globalThis.localStorage?.getItem(TOKEN_KEY) || ''; } catch { /* 会话内保留 */ }
    if (!/^[A-Za-z0-9_-]{8,96}$/.test(token)) {
      token = newId('fbtok_');
      try { globalThis.localStorage?.setItem(TOKEN_KEY, token); } catch { /* 会话内保留 */ }
    }
    return token;
  }

  function send(options) {
    return request('/api/feedback', { ...options, headers: { 'X-Feedback-Token': feedbackClientToken() } });
  }

  async function publish({ platforms, bugText, suggestionText, requestKey, playerName }) {
    const body = { platforms, bugText, suggestionText, requestKey, playerName, clientToken: feedbackClientToken() };
    const result = await send({ method: 'POST', body: JSON.stringify(body) });
    if (!result?.item?.id) throw new Error('工作台尚未确认接收');
    const keep = items().filter(it => it.id !== result.item.id && it.requestKey !== requestKey);
    remember(merge(keep, [result.item, ...keep.filter(it => !it.localOnly)]), result.item);
    return result;
  }

  async function feedbackSubmit(payload = {}) {
    if (offline()) throw new Error('离线版请导出反馈文本。');
    const user = profile(), draft = {
      platforms: Array.isArray(payload.platforms) ? payload.platforms : [],
      bugText: String(payload.bugText || '').trim(), suggestionText: String(payload.suggestionText || '').trim(),
      requestKey: payload.requestKey || newId('fb_req_'), playerName: user?.username || '暖暖旅人',
    };
    try { return await publish(draft); }
    catch (error) {
      if (error.status >= 400 && error.status < 500) throw error;
      const item = pendingItem(draft, user?.id || '');
      const keep = items().filter(it => it.requestKey !== draft.requestKey);
      const local = [item, ...keep.filter(it => it.localOnly)];
      if (local.length > 50) throw new Error('待发送记录已满，请先复制文字，恢复连接后刷新记录。');
      remember(merge(local, keep.filter(it => !it.localOnly)), item);
      return { ok: true, item, queuedOffline: true };
    }
  }

  async function refresh() {
    const owner = profile()?.id || '';
    for (const item of items()) {
      if (!item.localOnly || !item.requestKey || owner !== (profile()?.id || '')) continue;
      // 旧版的本机队列没有账号编号，沿用创建时的昵称检查。
      if (item.owner != null ? item.owner !== owner : item.username !== (profile()?.username || '暖暖旅人')) continue;
      try { await publish({ ...item, playerName: item.username }); }
      catch { break; }
    }
    const before = items();
    const response = await send();
    if (!Array.isArray(response?.items) || owner !== (profile()?.id || '')) return cachedList();
    // 拉取列表期间可能有新回执，避免旧响应覆盖它。
    const known = new Set(before.map(it => it.id));
    const current = items();
    const added = current.filter(it => !it.localOnly && !known.has(it.id) && !response.items.some(row => row.id === it.id));
    const list = merge(current, [...added, ...response.items]);
    remember(list);
    return { ok: true, items: list, synced: !list.some(it => it.localOnly) };
  }

  function cachedList() { return { ok: true, items: items(), synced: false }; }

  function feedbackList() {
    if (offline()) return Promise.resolve(cachedList());
    if (!refreshing) refreshing = refresh().catch(cachedList).finally(() => { refreshing = null; });
    return refreshing;
  }

  return { feedbackList, feedbackSubmit, feedbackClientToken, markSeenFeedback, hasUnreadFeedback, _readFeedbackCache: items };
}
