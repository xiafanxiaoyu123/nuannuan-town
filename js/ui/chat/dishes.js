// 好友食盒只使用服务器的交接回执。背包、冰箱和私聊共用确认、库存核对与请求锁。
import { h } from '../../core/util.js';
import { S, getSaveScope, visitLocked } from '../../core/state.js';
import { account } from '../../core/account.js';
import { RECIPE, parseDishKey } from '../../shared/homestead.js';
import { chatBook, recordSentMessage } from './session.js';
import { click } from '../components/actions.js';

const QUALITY = { normal: '家常', tasty: '可口', fine: '精致' };
const busy = new WeakSet();
const unavailable = '好友食盒需要登录并连接支持送菜的云存档。可以用普通私聊分享做法，或把菜送给本镇居民。';

export function conversations(ui) {
  return chatBook(ui, JSON.stringify([getSaveScope(), account.mailScope, account.profile?.id || '']));
}

function describe(key) {
  const dish = parseDishKey(key);
  if (!dish || !Object.hasOwn(RECIPE, dish.recipe)) return null;
  const name = RECIPE[dish.recipe].name;
  return { key, name, label: name + ' · ' + QUALITY[dish.quality] + (dish.variant === 'milky' ? '奶香' : '') };
}

function stock(key) {
  const n = S.homestead?.dishes?.[key];
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function warn(ui, text) {
  ui.toast(text, { kind: 'warn' });
  return false;
}

export function dishRecipient(ui, attrs) {
  const book = conversations(ui), me = account.profile?.id;
  const picker = h('select', { 'aria-label': '选择分享好友', ...attrs }, h('option', { value: '' }, me ? '正在读好友…' : '请先登录'));
  const available = () => book === conversations(ui) && !!me;
  let friends = [];

  async function refresh() {
    if (!available()) return;
    try {
      const result = await account.friendsSummary();
      if (!available()) return;
      if (!result?.ok || !Array.isArray(result.friends)) throw new Error();
      friends = result.friends.filter(f => f?.userId && f.username && f.userId !== me);
      picker.replaceChildren(h('option', { value: '', selected: true }, friends.length ? '请选一位好友' : '尚无好友'),
        ...friends.map(f => h('option', { value: f.userId, 'data-friend-name': f.username }, f.username + (f.online ? ' · 在线' : ''))));
    } catch {
      if (available()) picker.replaceChildren(h('option', { value: '' }, '点分享重试'));
    }
  }

  function selected() {
    return available() ? friends.find(f => f.userId === picker.value) : null;
  }

  async function share(key, current, onSuccess) {
    if (!current()) return;
    if (!available()) return warn(ui, me ? '登录状态已变，请重新打开料理。' : unavailable);
    const recipient = selected();
    if (recipient) {
      const done = await sendDish(ui, recipient, key, () => current() && selected() === recipient, onSuccess);
      if (done && selected() === recipient) picker.value = '';
      return done;
    }
    if (!friends.length) void refresh();
    picker.focus({ preventScroll: true });
    return warn(ui, friends.length ? '先选择收礼的好友，再确认这份料理。' : '还没读到好友，可以先去好友页查看。');
  }

  void refresh();
  return { picker, selected, share };
}

export function pickDish(ui, friend, preferred, current, onSuccess) {
  let pending;
  try { pending = new Set(account.friendPendingDishes(friend.userId)); }
  catch { return warn(ui, '暂时无法核对发件记录，请检查本机存储后重试。'); }
  const keys = new Set([...pending, ...Object.keys(S.homestead?.dishes || {}).filter(stock)]);
  const dishes = [...keys].map(describe).filter(Boolean);
  if (!dishes.length) return warn(ui, '冰箱里还没有料理。去家庭厨房做好一道菜，再送给好友。');
  const book = conversations(ui);
  const host = h('div', { class: 'ig-dish-picker' }, h('p', {}, `送给「${friend.username}」· 每次 1 份，确认后交由云存档核对。`));
  const close = () => modal.close(true);
  const modal = ui.modal(host, { ribbon: '挑一份料理', cls: 'ig-dish-modal' });
  const list = h('div', { class: 'ig-dish-options' });
  function choose(item) {
    if (!current() || book !== conversations(ui) || !host.isConnected) { close(); return; }
    void sendDish(ui, friend, item.key, () => current() && host.isConnected && !modal.veil._closed,
      message => { close(); onSuccess(message); });
  }
  for (const item of dishes) {
    const entry = h('button', { class: 'ig-dish-option', 'data-chat-share-dish': item.key, onclick: click(() => choose(item)) },
      h('b', {}, item.label), h('span', {}, pending.has(item.key) ? '待核对 · 原食盒' : '库存 ' + stock(item.key)));
    if (pending.has(item.key)) entry.dataset.dishRetry = '';
    if (item.key === preferred && !pending.size) list.prepend(entry);
    else list.append(entry);
  }
  host.append(list);
}

function confirmOrder(ui, friend, dish, before, retry) {
  const opts = { focusCancel: true };
  if (retry) return ui.confirm(`核对送给「${friend.username}」的食盒？`,
    `${dish.label} × 1。沿用上次的编号。已送达只核对回执，未送达则尝试送完原来这份。不会重复扣菜或发回馈。`,
    '核对并重试原单', opts);
  return ui.confirm(`送给「${friend.username}」？`,
    `${dish.label} × 1。云存档将核对库存，送出后从 ${before} 份减至 ${before - 1} 份，并结算伴手礼回馈。`,
    '确认送出 1 份', opts);
}

function explainFailure(ui, err, friendId, key) {
  const message = err.message || '送出未确认。';
  try {
    const pending = account.friendDishTicket(friendId, key) !== null;
    return warn(ui, message + (pending ? ' 可在同一好友的私聊里打开食盒，核对原单。' : ''));
  } catch {
    return warn(ui, '暂时无法核对发件记录，请检查本机存储后重试。');
  }
}

async function sendDish(ui, friend, key, current, onSuccess) {
  const book = conversations(ui), me = account.profile?.id, source = S;
  if (!current() || busy.has(book)) return false;
  if (!me || !friend?.userId || friend.userId === me || typeof account.friendSendDish !== 'function') return warn(ui, unavailable);
  if (visitLocked()) return warn(ui, '请回到自己的小镇再送菜。');
  const dish = describe(key), before = stock(key);
  if (!dish) return warn(ui, '请重新选择一份料理。');
  busy.add(book);
  try {
    const ticket = account.friendDishTicket(friend.userId, key);
    if (ticket === null && !before) return warn(ui, '冰箱里已经没有这份料理了。');
    const agreed = await confirmOrder(ui, friend, dish, before, ticket !== null);
    if (!agreed || book !== conversations(ui) || !current()) return false;
    if (source !== S || before !== stock(key) || visitLocked()) return warn(ui, '库存或场景发生了变化，请重新核对。');
    if (ticket !== account.friendDishTicket(friend.userId, key)) return warn(ui, '食盒记录已变化，请重新打开食盒核对。');
    const result = await account.friendSendDish({ friendId: friend.userId, dishKey: key }, ticket);
    if (book !== conversations(ui)) return false;
    const message = result?.message;
    if (!result?.ok || !validGift(message) || message.meta.dishKey !== key || message.senderId !== me ||
        message.receiverId !== friend.userId || !Number.isSafeInteger(result.coins) || result.coins < 0) throw new Error('食盒回执没有核对成功。');
    recordSentMessage(book.privateChat(friend.userId), me, message);
    if (current()) onSuccess(message);
    const notice = result.idempotent ? `已确认「${friend.username}」上次的食盒已送达，没有再次扣菜或发回馈。`
      : `已送给「${friend.username}」${dish.label} × 1，回馈 +${result.coins} 噗灵。`;
    ui.toast(notice, { kind: 'quest' });
    return true;
  } catch (err) {
    if (book === conversations(ui)) explainFailure(ui, err, friend.userId, key);
    return false;
  } finally {
    busy.delete(book);
  }
}

export function validGift(message) {
  const meta = message?.meta;
  return !!message?.id && message.kind === 'dish_gift' && meta?.kind === 'dish_gift' &&
    ['pending', 'claimed'].includes(meta.delivery) && !!meta.dishName && describe(meta.dishKey)?.name === meta.dishName;
}

export function giftContent({ ui, chat, message, current, refresh }) {
  const me = account.profile?.id, book = conversations(ui);
  const incoming = message.receiverId === me && message.senderId === chat.id;
  const claimed = message.meta.delivery === 'claimed';
  const btn = h('button', { class: 'ig-gift-claim', 'data-friend-gift-claim': message.id, onclick: click(claim) }, '收进冰箱');
  const node = h('div', { class: 'ig-dish-gift-card', 'data-gift-delivery': message.meta.delivery },
    h('span', {}, claimed ? '已领取' : incoming ? '好友食盒' : '等待好友领取'),
    h('b', {}, describe(message.meta.dishKey).label, ' × 1'), incoming && !claimed && btn);

  async function claim() {
    if (!incoming || claimed || busy.has(book) || !current() || !node.isConnected || book !== conversations(ui)) return;
    if (visitLocked()) return warn(ui, '请回到自己的小镇再收取。');
    if (typeof account.friendClaimDish !== 'function') return warn(ui, unavailable);
    busy.add(book);
    btn.disabled = true;
    try {
      const result = await account.friendClaimDish(message.id);
      if (book !== conversations(ui) || chat.retired) return;
      if (!result?.ok || result.dishKey !== message.meta.dishKey || result.dishName !== message.meta.dishName) throw new Error('领取回执没有核对成功。');
      const row = chat.messages.find(msg => msg.id === message.id);
      if (row && validGift(row)) row.meta = { ...row.meta, delivery: 'claimed' };
      if (!current()) return;
      ui.toast(result.alreadyClaimed ? '这份食盒已经领过了。' : result.dishName + ' × 1 已收进家园小冰箱。', { kind: 'quest' });
      refresh();
    } catch (err) {
      if (book === conversations(ui) && current()) warn(ui, err.message || '还没确认领取，请重试。');
    } finally {
      btn.disabled = false;
      busy.delete(book);
    }
  }

  return node;
}
