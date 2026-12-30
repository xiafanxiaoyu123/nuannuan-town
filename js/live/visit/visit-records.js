// 只存摘要，不接触相册、对方家园的布置或经济状态。新版本不接管无归属的旧键。
import { getSaveScope, visitLocked } from '../../core/state.js';
import { account } from '../../core/account.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { h } from '../../core/util.js';
import { ACTIVITIES, guestBookEntry, photoCard } from '../../net/mp-protocol.js';

const LIMIT = 8;
const oldKey = kind => 'nuannuan-visit-' + kind;
const clean = value => typeof value === 'string' ? value.slice(0, 48) : '';
const date = at => Number.isSafeInteger(at) && at > 0 && at <= 8640000000000000 ? at : 0;
const list = data => Array.isArray(data) ? data.filter(row => row && typeof row === 'object').slice(0, LIMIT) : [];

export function visitRecordKey() {
  const user = account.profile?.id;
  if (!user || account.authStatus !== 'signed-in' || LOCAL_PLAY) return '';
  return 'nuannuan-visit-history-v2:' + encodeURIComponent(JSON.stringify([getSaveScope(), LOCAL_PLAY, account.mailScope, user]));
}

function previousAllowed() {
  return !LOCAL_PLAY && !visitLocked() && !account.profile && !account.activeRoom &&
    account.authStatus === 'signed-out' && getSaveScope() === 'nikki-block-town-save-v1';
}

function normalize(data) {
  return {
    book: list(data.book).filter(row => clean(row.name)).map(row => guestBookEntry({
      name: row.name, at: date(row.at), role: row.role, activity: clean(row.activity),
    })),
    souvenirs: list(data.souvenirs).filter(row => clean(row.host) && clean(row.line)).map(row => ({
      v: 1, host: clean(row.host).slice(0, 12), at: date(row.at), activity: clean(row.activity).slice(0, 16),
      line: clean(row.line), readOnly: true,
    })),
    cards: list(data.cards).filter(row => clean(row.host) && clean(row.guest)).map(row => photoCard({
      host: row.host, guest: row.guest, place: clean(row.place) || '后院', activity: clean(row.activity), at: date(row.at),
    })),
  };
}

export function readVisitRecords() {
  const key = visitRecordKey();
  if (!key) return normalize({});
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return normalize({});
    const data = JSON.parse(raw);
    if (!data || ![data.book, data.cards, data.souvenirs].every(Array.isArray)) return null;
    return normalize(data);
  } catch { return null; }
}

export function writeVisitRecords(key, append) {
  if (!key || key !== visitRecordKey()) return false;
  const data = readVisitRecords();
  if (!data) return false;
  try {
    const next = normalize(append(data));
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  } catch { return false; }
}

function hasPrevious() {
  if (!previousAllowed()) return false;
  try { return ['book', 'souvenirs', 'cards'].some(kind => localStorage.getItem(oldKey(kind))); }
  catch { return false; }
}

function previousRecords() {
  if (!previousAllowed()) return null;
  const data = {};
  for (const kind of ['book', 'souvenirs', 'cards']) {
    try { data[kind] = JSON.parse(localStorage.getItem(oldKey(kind)) || '[]'); }
    catch { data[kind] = []; }
  }
  return normalize(data);
}

function when(at) {
  if (!at) return '未记日期';
  const d = new Date(at);
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

function entry(title, subtitle, at) {
  return h('li', {}, h('div', {}, h('b', {}, title), subtitle && h('span', {}, subtitle)), h('time', {}, when(at)));
}

export function visitEntries(data) {
  return {
    book: data.book.map(row => {
      const activity = ACTIVITIES.find(action => action.id === row.activity);
      return entry(row.name, (row.role === 'host' ? '来过我家' : '我去过') + (activity ? ' · ' + activity.name : ''), row.at);
    }),
    souvenirs: data.souvenirs.map(row => entry(row.line, '', row.at)),
    cards: data.cards.map(row => entry(row.title + ' · ' + row.host + ' 与 ' + row.guest, row.place + ' · 文字留念', row.at)),
  };
}

function archive(ui, records, previous, back) {
  const entries = visitEntries(records);
  const section = (title, list) => list.length > 0 && h('section', {}, h('h3', {}, title), h('ul', {}, list));
  const body = h('div', { class: 'visit-archive', 'data-visit-archive': previous ? 'previous' : 'current' },
    h('p', {}, previous ? '未分账号的旧记录 · 仅供本机回看' : '仅在当前设备和存档位显示，合影卡只记录时间和参与者。'),
    section('最近来客', entries.book), section('带回来的纪念', entries.souvenirs), section('只读合影卡', entries.cards),
    !entries.book.length && !entries.souvenirs.length && !entries.cards.length &&
      h('p', {}, previous ? '没有能回看的记录，原件仍保留在本机。' : '还没有记录。和好友串一次门，就能在这里回看。'));
  const m = ui.modal(body, {
    cls: 'live-modal visit-archive-modal', ribbon: previous ? '本机旧记录' : '来往手记',
    onBack: back, backLabel: '联机做客',
    onClose: () => globalThis.removeEventListener('nuannuan:account', changed),
  });
  const key = visitRecordKey();
  function changed() {
    if (key !== visitRecordKey() || (previous && !previousAllowed())) m.close(true);
  }
  globalThis.addEventListener('nuannuan:account', changed);
}

export function visitArchiveButton(ui, current, back) {
  const key = visitRecordKey(), previous = !key && hasPrevious();
  if (!key && !previous) return null;
  return h('button', {
    type: 'button', class: 'visit-history-button', 'data-visit-history': previous ? 'previous' : 'current',
    onclick: async e => {
      const button = e.currentTarget;
      if (!current() || !button.isConnected || key !== visitRecordKey()) return;
      if (previous && !await ui.confirm('回看本机旧记录？',
        '旧版没有记录账号，来客姓名和合影卡可能属于其他人。请确认是自己的设备和记录。只读查看，不会并入当前账号。',
        '只读查看', { focusCancel: true })) return;
      if (!current() || !button.isConnected || key !== visitRecordKey()) return;
      const records = previous ? previousRecords() : readVisitRecords();
      if (!records) { ui.toast('记录暂时无法读取，原件仍保留在本机。', { kind: 'warn' }); return; }
      archive(ui, records, previous, back);
    },
  }, previous ? '本机旧记录' : '来往手记');
}
