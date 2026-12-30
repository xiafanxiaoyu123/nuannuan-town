// 本机小图按账号、槽位和模式隔离。云档只带旅程记录，不接收相册或画框引用。
import { account } from '../core/account.js';
import { bus, getSaveScope, visitLocked } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { photoGalleryKey } from '../shared/photo-framing.js';

const LIMIT = 20;
const PREFIX = 'nikki-block-town-photo-gallery-v2:';
export const sessionGallery = new Map();
let game, lastScope;

export function inSharedRoom() {
  const visit = game?.visitSession;
  return Boolean(account.activeRoom || visitLocked() || visit?._entering || visit?._leaving ||
    visit?.active || (visit?.mode && visit.mode !== 'idle'));
}

export function localGalleryScope() {
  if (inSharedRoom()) return '';
  const user = account.profile?.id;
  if (!LOCAL_PLAY && (user ? account.authStatus !== 'signed-in' : !['signed-out', 'offline'].includes(account.authStatus))) return '';
  return PREFIX + encodeURIComponent(JSON.stringify([getSaveScope(), LOCAL_PLAY, account.mailScope, user ?? null]));
}

export function installGalleryPrivacy(client, release) {
  game = client;
  lastScope = localGalleryScope();
  const refresh = () => {
    const scope = localGalleryScope();
    if (scope === lastScope) return;
    lastScope = scope;
    release(); bus.emit('photoPrivacyChanged');
  };
  globalThis.addEventListener('nuannuan:account', refresh);
  globalThis.addEventListener('nuannuan:room', refresh);
  bus.on('zoneChanged', refresh);
  bus.on('stateReplaced', () => bus.emit('photoPrivacyChanged'));
  bus.on('reset', () => bus.emit('photoPrivacyChanged'));
  return refresh;
}

// 读不到和真的空相册要分开。预览可以退回文字记录，追加和删除则必须拿到完整原值。
function readGallery(key) {
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    const list = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(list) ? { raw, list } : null;
  } catch { return null; }
}

function isThumbnail(item) {
  return Number.isSafeInteger(Number(item?.n)) && Number(item.n) > 0 &&
    typeof item.dataUrl === 'string' && /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/i.test(item.dataUrl);
}

function validEntries(key) {
  const data = readGallery(key);
  if (!data) return [];
  return data.list.filter(isThumbnail).slice(0, LIMIT)
    .map(item => ({ ...item, url: undefined, n: Number(item.n) }));
}

export function loadGallery() { return validEntries(localGalleryScope()); }

export function saveGallery(list) {
  const key = localGalleryScope();
  if (!key) return false;
  if (!list.length) {
    try { localStorage.removeItem(key); } catch { return false; }
  } else {
    let count = Math.min(list.length, LIMIT);
    while (count > 0) {
      try { localStorage.setItem(key, JSON.stringify(list.slice(0, count))); break; }
      catch (error) {
        if (error?.name !== 'QuotaExceededError') return false;
        count--;
      }
    }
    if (!count) return false;
  }
  bus.emit('localGalleryChanged');
  return true;
}

// 确认框打开时，另一窗口可能已经换掉同号照片。先比对画面，主存档写入后再核对原值。
export function prepareLocalPhotoRemoval(item) {
  const key = localGalleryScope(), n = Number(item?.n);
  if (!key || !Number.isSafeInteger(n) || n < 1) return null;
  const before = readGallery(key);
  if (!before) return null;
  const matches = before.list.filter(row => Number(row?.n) === n);
  const row = matches[0];
  if (matches.length > 1 || row?.savedAt !== item.savedAt || row?.dataUrl !== item.dataUrl) return null;
  return () => {
    try {
      if (localGalleryScope() !== key || localStorage.getItem(key) !== before.raw) return false;
      if (row) {
        const next = before.list.filter(entry => entry !== row);
        if (next.length) localStorage.setItem(key, JSON.stringify(next));
        else localStorage.removeItem(key);
      }
    } catch { return false; }
    sessionGallery.delete(n);
    bus.emit('localGalleryChanged');
    return true;
  };
}

export function recordGalleryShot(item, fullUrl) {
  sessionGallery.delete(item.n);
  if (fullUrl) sessionGallery.set(item.n, fullUrl);
  while (sessionGallery.size > LIMIT) sessionGallery.delete(sessionGallery.keys().next().value);
  if (!isThumbnail(item)) return false;
  const before = readGallery(localGalleryScope());
  if (!before || before.list.some(row => Number(row?.n) === item.n)) return false;
  return saveGallery([item, ...before.list]);
}

// v1 无账号标识。绝不从拍摄序号推断归属，也不拿旧图补同号新图。
function previousKey() {
  if (!localGalleryScope()) return '';
  const slot = new URLSearchParams(globalThis.location?.search || '').get('slot');
  return photoGalleryKey(slot, LOCAL_PLAY);
}
export function hasPreviousGallery() {
  const key = previousKey();
  try { return Boolean(key && localStorage.getItem(key)); } catch { return false; }
}
export function canReviewPrevious() {
  return Boolean(localGalleryScope()) && !account.profile && (LOCAL_PLAY || account.authStatus === 'signed-out');
}
export function previousGallery() {
  return canReviewPrevious() ? validEntries(previousKey()) : [];
}
