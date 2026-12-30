// 收件人和菜品在用户确认时锁定。只有发件人需要额外的重试键，领取由服务端按消息去重。
const active = new Map();

function transferKey(scope, kind, ...target) {
  return [scope, 'meal', kind, ...target.map(encodeURIComponent)].join(':');
}

export function dishTicket(scope, friendId, dishKey) {
  return localStorage.getItem(transferKey(scope, 'send', friendId, dishKey));
}

// 只列当前账号、存档位、好友对应的发件凭据。即使最后一份已送出也能从私聊回查。
export function dishKeysToCheck(scope, friendId) {
  const prefix = transferKey(scope, 'send', friendId, '');
  const keys = new Set();
  for (let i = 0; i < localStorage.length; i++) {
    const entry = localStorage.key(i);
    if (!entry?.startsWith(prefix)) continue;
    try { keys.add(decodeURIComponent(entry.slice(prefix.length))); }
    catch { /* 旧版或无效的键不能用于发单 */ }
  }
  return [...keys];
}

export function withDishTransfer(scope, fields, run, expected) {
  const send = Object.hasOwn(fields,'friendId');
  const target = send ? [fields.friendId,fields.dishKey] : [fields.messageId];
  if (target.some(v=>typeof v!=='string' || v.length<1 || v.length>100)) throw new Error('请重新选择好友与料理礼盒');
  const kind = send ? 'send' : 'claim';
  const key = transferKey(scope, kind, ...target);
  if (active.has(key)) return active.get(key);
  const task = Promise.resolve().then(()=>run({kind,fields,key,expected})).finally(()=>{
    if (active.get(key)===task) active.delete(key);
  });
  active.set(key,task);
  return task;
}

function readTicket(text, revision) {
  if (text === null) return { idempotencyKey:'dish_'+crypto.randomUUID(), baseRevision:revision };
  try { return JSON.parse(text); }
  catch { return null; }
}

export function prepareDishTransfer({key,kind,fields,expected},revision) {
  const original = { ...fields, baseRevision:revision };
  if (kind==='claim') return { body:original, clear() {} };
  // 只存订单号和确认时的云版本，不存菜品库存或存档副本。重开游戏后也能核对上一笔。
  const text = localStorage.getItem(key);
  if (expected !== undefined && text !== expected) throw new Error('食盒记录已变化，请重新确认。');
  const ticket = readTicket(text, revision);
  if (!/^dish_[a-zA-Z0-9_-]{16,80}$/.test(ticket?.idempotencyKey) ||
      !Number.isSafeInteger(ticket.baseRevision) || ticket.baseRevision<1) {
    localStorage.removeItem(key);
    throw new Error('未能核对旧礼盒，请查看私聊记录后重新确认');
  }
  const stored = JSON.stringify(ticket);
  localStorage.setItem(key,stored);
  if (localStorage.getItem(key)!==stored) throw new Error('未能保存重试凭据，请检查本机空间');
  return {
    body:{...fields,baseRevision:ticket.baseRevision,idempotencyKey:ticket.idempotencyKey},
    clear() {
      if (localStorage.getItem(key)===stored) localStorage.removeItem(key);
    }
  };
}

export function verifyDishResponse(kind,fields,result,userId) {
  const msg = result?.message;
  const matches = kind==='send' ? msg?.kind==='dish_gift' && msg.id && msg.senderId===userId &&
    msg.receiverId===fields.friendId && msg.meta?.dishKey===fields.dishKey && ['pending','claimed'].includes(msg.meta.delivery)
    : result?.messageId===fields.messageId && typeof result.dishKey==='string';
  if (!matches || !result.ok || !Number.isSafeInteger(result.revision) || result.revision<1) {
    throw new Error('礼盒回执不完整，请刷新私聊并核对同一笔记录');
  }
}
