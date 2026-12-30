// 画框位置与照片编号只是展示条件，只有当前本机分区中手动挂上的同一次拍摄才可贴图。
import { S, bus } from '../core/state.js';
import { app } from '../core/app.js';
import { THREE } from '../core/kit.js';
import { inSharedRoom, localGalleryScope, loadGallery } from './photo-local-gallery.js';

const pinKey = scope => scope + ':frames';
const canvasOf = rec => rec.obj.getObjectByName?.('frame-canvas');
const sameShot = (row, pin) => Boolean(row && pin && row.n === pin.n && row.savedAt === pin.savedAt);
function readPins(scope) {
  if (!scope) return {};
  try {
    const value = JSON.parse(localStorage.getItem(pinKey(scope)) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
function savePins(scope, pins) {
  if (!scope || scope !== localGalleryScope()) return false;
  try {
    if (Object.keys(pins).length) localStorage.setItem(pinKey(scope), JSON.stringify(pins));
    else localStorage.removeItem(pinKey(scope));
    return true;
  } catch { return false; }
}

function printMesh(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 480; canvas.height = 380;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff4dc'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(466 / image.width, 366 / image.height);
  const w = image.width * scale, h = image.height * scale;
  ctx.drawImage(image, (480 - w) / 2, (380 - h) / 2, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(.584, .464), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  mesh.name = 'local-frame-print'; mesh.matrixAutoUpdate = false; mesh.raycast = () => {};
  return mesh;
}

export function createLocalFrames({ game, currentDecor, placeKey: keyFor, off }) {
  const town = game.town, mounted = new Map();
  let dirty = true, owner = null, room = null, shared = false, watching = false;
  const usingOwnRoom = () => !inSharedRoom() && app.view === town && town.active && !!currentDecor() &&
    !currentDecor().active && !town.photoOn && town.camMode === 'play' && !game.ui?.title;
  function drop() {
    for (const item of mounted.values()) {
      item.image.onload = null; item.image.onerror = null;
      if (!item.mesh) continue;
      item.mesh.removeFromParent(); item.mesh.material.map.dispose();
      item.mesh.material.dispose(); item.mesh.geometry.dispose();
    }
    mounted.clear();
  }
  const invalidate = () => { dirty = true; drop(); };
  function mount(rec, row, scope) {
    const anchor = canvasOf(rec);
    if (!anchor) return;
    const image = new Image(), item = { image, anchor };
    mounted.set(rec, item);
    image.onload = () => {
      if (mounted.get(rec) !== item || scope !== localGalleryScope() || !usingOwnRoom()) return;
      const mesh = printMesh(image);
      if (!mesh) return;
      // 挂在场景层，不让图片成为装修克隆、导览、蓝图预览或来访快照的一部分。
      mesh.onBeforeRender = (_, scene, camera) => {
        const allowed = camera === town.camera && usingOwnRoom() && scope === localGalleryScope();
        mesh.geometry.setDrawRange(0, allowed ? 6 : 0);
      };
      item.mesh = mesh; town.scene.add(mesh); align(item);
    };
    image.src = row.dataUrl;
  }
  function align(item) {
    if (!item.mesh) return;
    item.anchor.updateWorldMatrix(true, false);
    item.mesh.matrix.makeTranslation(0, 0, .058).premultiply(item.anchor.matrixWorld);
    item.mesh.matrixWorldNeedsUpdate = true;
  }
  function rebuild(decor) {
    drop(); dirty = false;
    const covers = S.live?.homeLife?.frame?.by;
    if (!covers) return;
    const scope = localGalleryScope(), pins = readPins(scope);
    if (!Object.keys(pins).length) return;
    const rows = loadGallery();
    for (const rec of decor.entries) {
      if (rec.e.id !== 'photo_frame' && rec.e.id !== 'easel') continue;
      const key = keyFor(rec), pin = pins[key];
      if (!pin || covers[key]?.cover !== pin.n) continue;
      const row = rows.find(entry => sameShot(entry, pin));
      if (row) mount(rec, row, scope);
    }
  }
  function update() {
    const active = inSharedRoom();
    if (active !== shared) { shared = active; game.syncPhotoPrivacy?.(); }
    const decor = usingOwnRoom() && currentDecor();
    if (!decor) {
      if (watching) { watching = false; invalidate(); }
      return;
    }
    watching = true;
    if (dirty || owner !== S || room !== decor) {
      owner = S; room = decor; rebuild(decor);
    }
    for (const item of mounted.values()) align(item);
  }
  function inspect(rec) {
    const key = keyFor(rec), scope = localGalleryScope(), pin = readPins(scope)[key];
    const rows = scope && canvasOf(rec) ? loadGallery().filter(r => Number.isSafeInteger(r.savedAt) && r.savedAt > 0) : [];
    const selected = rows.find(row => sameShot(row, pin) && S.live?.homeLife?.frame?.by?.[key]?.cover === row.n);
    return { scope, key, rows, selected, bound: !!pin };
  }
  function set(rec, snapshot, selected) {
    if (!snapshot.scope || snapshot.scope !== localGalleryScope() || snapshot.key !== keyFor(rec)) return false;
    const pins = readPins(snapshot.scope);
    if (selected) {
      if (!canvasOf(rec) || !loadGallery().some(row => sameShot(row, selected))) return false;
      pins[snapshot.key] = { n: selected.n, savedAt: selected.savedAt };
    } else delete pins[snapshot.key];
    if (!savePins(snapshot.scope, pins)) return false;
    invalidate(); return true;
  }
  function changed() {
    invalidate();
    const scope = localGalleryScope(), pins = readPins(scope);
    if (!Object.keys(pins).length) return;
    const rows = loadGallery();
    const keep = Object.fromEntries(Object.entries(pins).filter(([, pin]) => rows.some(row => sameShot(row, pin))));
    if (Object.keys(keep).length !== Object.keys(pins).length) savePins(scope, keep);
  }
  function storage(event) {
    const scope = localGalleryScope();
    if (!event.key || event.key === scope || event.key === pinKey(scope)) {
      invalidate(); bus.emit('localFramesChanged');
    }
  }
  globalThis.addEventListener?.('storage', storage);
  off.push(() => globalThis.removeEventListener?.('storage', storage), bus.on('photoPrivacyChanged', invalidate), bus.on('decorChanged', invalidate),
    bus.on('localGalleryChanged', changed), bus.on('zoneChanged', invalidate), bus.on('decorMode', invalidate));
  return { inspect, keyFor, set, update, invalidate, hasPrint: rec => mounted.has(rec), dispose: drop };
}
