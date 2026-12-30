// 键鼠/触摸输入、交互候选与提示；沿用 Town 的输入状态、事件名称和调用时序。
// town 参数是原 Town 实例；兼容入口和逐帧顺序见 ../town.js。
import { app } from '../../core/app.js';
import { S, bus, visitLocked } from '../../core/state.js';
import { residentPromptId } from '../../shared/residents.js';
import { keptFish, fishRecipient } from '../../shared/aquarium.js';
import { clamp } from '../../core/util.js';
import { controls } from '../../core/preferences.js';
import { intersectsOpaqueChunk } from './occlusion.js';

const multiPromptState = new WeakMap();
const interactionIds = new WeakMap();
let nextInteractionId = 0;
const valueOf = (value) => typeof value === 'function' ? value() : value;
const targetOf = (it) => it.target || it;
const actionOf = (it) => it.action || `${valueOf(it.label) || ''}::${valueOf(it.sub) || ''}`;
const tokenOf = (value) => {
  if (!value || typeof value !== 'object' && typeof value !== 'function') return String(value);
  if (!interactionIds.has(value)) interactionIds.set(value, ++nextInteractionId);
  return interactionIds.get(value);
};
// 参观时允许走路、转镜头和会话操作。普通世界交互和快捷键只作用于自己的场景。
const visiting = (town) => !!town.visitMode || visitLocked();
const blockedInteraction = (town) => noInput(town) || visiting(town) || town.frozen || town.lock > 0 || town.decor.active || town.photoOn || town.homeInteractions?.bedState;
const captureInteraction = (it) => it && ({ target: targetOf(it), id: it.id, action: actionOf(it), targetState: it.targetState });
const sameInteraction = (it, selection) => targetOf(it) === selection.target && it.id === selection.id && actionOf(it) === selection.action && it.targetState === selection.targetState;

function segmentRayDist(rc, ix, iz, y0 = 0, hMax = 1.45) {
  if (!rc?.ray) return Infinity;
  const ox = rc.ray.origin.x, oy = rc.ray.origin.y, oz = rc.ray.origin.z;
  const dx = rc.ray.direction.x, dy = rc.ray.direction.y, dz = rc.ray.direction.z;
  const hSq = dx * dx + dz * dz;
  let best = Infinity;
  if (hSq > 1e-6) {
    const tXz = ((ix - ox) * dx + (iz - oz) * dz) / hSq;
    if (tXz > 0 && tXz <= 55) {
      const yAt = oy + tXz * dy;
      if (yAt >= y0 - 0.15 && yAt <= y0 + hMax) best = Math.hypot(ox + tXz * dx - ix, oz + tXz * dz - iz);
    }
  }
  if (Math.abs(dy) > 1e-4) {
    for (const y of [y0, y0 + hMax * 0.5, y0 + hMax]) {
      const t = (y - oy) / dy;
      if (t > 0 && t <= 55) {
        const d = Math.hypot(ox + t * dx - ix, oz + t * dz - iz);
        if (d < best) best = d;
      }
    }
  }
  return best;
}

function npcInter(town, n) {
  const p = n.ch.root.position;
  n.it = n.it || { id: residentPromptId(n.def.id), r: 2.3, prio: -0.4, label: () => (n.rs === 'ready' ? `把东西交给${n.def.name}` : n.rs === 'offer' ? `${n.def.name}好像有事想拜托你` : `和${n.def.name}聊聊`), sub: n.def.job, act: () => (n.rs === 'ready' || n.rs === 'offer' ? bus.emit('openReq', n.def.id) : town.talk(n)) };
  n.it.x = p.x; n.it.z = p.z; n.it.follow = p;
  return n.it;
}

function nearestSolid(root, ray, hits, exclude) {
  if (!root.visible || root === exclude || root.userData?.renderGlobal || root.isInstancedMesh) return Infinity;
  if (exclude && root.userData?.chunkMerged) {
    const hit = intersectsOpaqueChunk(root, ray);
    if (hit !== null) return hit ? 0 : Infinity;
  }
  let distance = Infinity;
  if (root.isMesh && root.layers.test(ray.layers)) {
    hits.length = 0;
    root.raycast(ray, hits);
    for (const hit of hits) {
      const m = Array.isArray(root.material) ? root.material[hit.face?.materialIndex] : root.material;
      if (m?.visible && m.opacity > .65) distance = Math.min(distance, hit.distance);
    }
  }
  for (const child of root.children) {
    distance = Math.min(distance, nearestSolid(child, ray, hits, exclude));
    if (exclude && Number.isFinite(distance)) break;
  }
  return distance;
}

function pickModel(town, ray, obj) {
  const hits = [], distance = nearestSolid(obj, ray, hits);
  if (!Number.isFinite(distance)) return null;
  // 只有实际点到舞台才检查前景。挡在前面的居民、商店和树保留原本的点击行为。
  const far = ray.far;
  try {
    ray.far = distance - .01;
    return !Number.isFinite(nearestSolid(town.scene, ray, hits, obj));
  } finally {
    ray.far = far;
  }
}

function pickClickInter(town, cx, cy, p) {
  const rc = (typeof app.ray === 'function' && town.camera) ? app.ray(cx, cy, town.camera) : null, y0 = town.pos?.y || 0;
  let hit = null, bestD = 1.6;
  const consider = (it, ix = it?.x, iz = it?.z, maxR = 1.6, hMax = 1.45) => {
    if (!it || !(it.r > 0) || typeof it.act !== 'function' || Math.hypot(ix - town.pos.x, iz - town.pos.z) > 48) return;
    const dGround = p ? Math.hypot(ix - p.x, iz - p.z) : Infinity;
    const d = Math.min(dGround, segmentRayDist(rc, ix, iz, y0, hMax));
    if (d < Math.min(bestD, maxR)) { bestD = d; hit = it; }
  };
  for (const it of town.allInter()) {
    if (rc && it?.pickObject && it.r > 0 && Math.hypot(it.x - town.pos.x, it.z - town.pos.z) <= 48) {
      const selected = pickModel(town, rc, it.pickObject);
      if (selected) return it;
      if (selected === false) continue;
    }
    consider(it);
  }
  if (town.zone === 'town') for (const n of town.npcs || []) consider(npcInter(town, n), n.ch.root.position.x, n.ch.root.position.z, 1.6, 1.6);
  if (town.zone === 'home' && y0 < 0.4 && town.farm?.recs && town.farm?.buildPlotInter) {
    for (const rec of town.farm.recs()) {
      if (!town.farm.currentPlot?.(rec)) continue;
      const pos = rec.obj.position, isTree = rec.e.id === 'bigplot', maxR = isTree ? 1.9 : 1.6, hMax = isTree ? 2.6 : 1.2;
      const d = Math.min(p ? Math.hypot(pos.x - p.x, pos.z - p.z) : Infinity, segmentRayDist(rc, pos.x, pos.z, y0, hMax));
      if (d < Math.min(bestD, maxR)) {
        const it = town.farm.buildPlotInter(rec);
        if (it && typeof it.act === 'function') { bestD = d; hit = it; }
      }
    }
  }
  const furn = town.homeInteractions?.pickAt?.(cx, cy, p);
  if (furn?.it && furn.d < bestD) { bestD = furn.d; hit = furn.it; }
  return hit;
}

function invokeInteraction(town, expected, generation, expectedZone) {
  if (!expected || blockedInteraction(town)) return false;
  if (expectedZone !== undefined && town.zone !== expectedZone) return false;
  if (generation !== undefined && multiPromptState.get(town)?.generation !== generation) return false;
  // Re-resolve the displayed target at click time: a queued pointer/key event
  // must not harvest a removed plot, follow a reordered index or act at distance.
  const current = town.allInter().find((it) => it && it.r > 0 &&
    Math.hypot(it.x - town.pos.x, it.z - town.pos.z) < it.r && sameInteraction(it, expected));
  if (typeof current?.act !== 'function') return false;
  current.act();
  return true;
}

function adjustCamera(town, yaw, pitch, distance) {
  town.camYaw += yaw;
  town.camPitch = clamp(town.camPitch + pitch, -1.1, 0.78);
  town.zoom = clamp(town.zoom + distance, 13, 38);
}

export function bindInput(town) {
  town.nudgeCamera = (yaw, pitch, distance) => {
    if (!town.camFree || town.noInput() || town.decor.active || town.photoOn) return;
    adjustCamera(town, yaw, pitch, distance);
  };
  const MOVE = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.target?.isContentEditable ||
      e.target?.closest?.('input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])')) return;
    if (!town.active || e.repeat || town.noInput() || e.target?.closest?.('.ig-chat-drawer,[data-ig-chat-drawer]')) return;
    if (town.decor.active) {
      town.decor.onKey(e);
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !town.photoOn && (e.code === 'KeyB' || e.code === 'KeyM')) {
      const focusEl = typeof document !== 'undefined' ? document.activeElement : null;
      if (!focusEl?.isContentEditable && !focusEl?.closest?.('input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"]), .ig-chat-drawer, [data-ig-chat-drawer]')) {
        e.preventDefault();
        bus.emit(e.code === 'KeyB' ? 'toggleBackpack' : 'townAtlas');
      }
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    // 弹窗还原焦点后仍可走路和互动。方向键、空格、回车继续由聚焦的控件处理。
    if (e.target?.closest?.('button, a[href], [role="button"]') && (town.frozen || !/^Key[WASDEF]$/.test(e.code))) return;
    if (MOVE[e.code]) { town.keys.add(e.code); town.moveTo = null; e.preventDefault(); }
    if (town.photoOn || visiting(town)) return;
    if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { interact(town); e.preventDefault(); }
    else if (e.code === 'KeyF') {
      const list = multiPromptState.get(town)?.list;
      if (list && list.length > 1) { interact(town, 1); e.preventDefault(); }
    }
    else if (/^Digit[34]$/.test(e.code)) {
      const index = Number(e.code.slice(5)) - 1;
      if ((multiPromptState.get(town)?.list.length || 0) > index) {
        interact(town, index); e.preventDefault(); return;
      }
    }
    if (/^Digit[0-9]$/.test(e.code)) { const idx = e.code === 'Digit0' ? 9 : Number(e.code.slice(5)) - 1; if (town.farmZone === 'orchard' && town.farm.pickSapling) town.farm.pickSapling(idx); else town.farm.pickSeed(idx); }
  });
  window.addEventListener('keyup', (e) => town.keys.delete(e.code));
  window.addEventListener('blur', () => {
    town.keys.clear();
    town.releaseCanvasInput?.();
  });
  const cv = app.canvas;
  town.inputCanvas=cv;
  if (!cv) return;
  cv.addEventListener('contextmenu', e => { if (town.decor.active) e.preventDefault(); });
  // 指针：单指点击 = 走过去；开启视角模式后单指拖动 = 转动视角；双指捏合 = 缩放（装修模式下单指拖动仍是平移 / 摆放）
  const pts = new Map();
  let down = null, pinch = null;
  const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const startPinch = () => ({ d: spread(), zoom: town.decor.active ? town.decor.zoom : town.zoom });
  // 三指交替时距离基准必须跟着剩余两指切换，不能沿用已抬起那根手指的起点。
  const drop = (e) => {
    if (pts.delete(e.pointerId)) pinch = pts.size >= 2 ? startPinch() : null;
  };
  const cancel = (e) => {
    drop(e);
    if (down?.id !== e.pointerId) return;
    down = null;
    town.decor.cancelPointer();
  };
  town.releaseCanvasInput = () => {
    if (down && town.decor.active) town.decor.cancelPointer();
    pts.clear();
    down = null;
    pinch = null;
    town.joyConsumedPointer = null;
  };
  cv.addEventListener('pointerdown', (e) => {
    if (town.noInput()) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) {
      // 第二根手指落下：改为缩放，取消这次点击 / 拖动
      if (down && town.decor.active) town.decor.cancelPointer();
      down = null;
      pinch = startPinch();
      return;
    }
    town.peekHold = false;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, cam: false, zone: town.zone, layout: S.placed };
    if (town.decor.active) town.decor.onDown(e);
  });
  cv.addEventListener('pointermove', (e) => {
    if (town.noInput()) return;
    const pt = pts.get(e.pointerId);
    if (pt) { pt.x = e.clientX; pt.y = e.clientY; }
    if (pinch && pts.size >= 2) {
      if (!pt) return;
      const z = pinch.zoom * (pinch.d / spread());
      if (town.decor.active) town.decor.zoomBy(z - town.decor.zoom);
      else town.zoom = clamp(z, 13, 38);
      return;
    }
    if (town.decor.active) return town.decor.onMove(e);
    if (down && down.id === e.pointerId) {
      if (town.joyConsumedPointer === e.pointerId) { down.block = true; return; }
      // 只有开着视角模式时，拖动才算转镜头；平时手指的小幅滑动仍然当作点击
      if (town.camFree && !down.cam && !down.block && Math.hypot(e.clientX - down.x, e.clientY - down.y) > (e.pointerType === 'mouse' ? 10 : 18)) down.cam = true;
      if (down.cam && town.camFree && !town.peekHold) {
        // 视角模式：自由转动，水平不设限
        const sensitivity = controls().cameraSensitivity;
        adjustCamera(town, (down.lx - e.clientX) * 0.0055 * sensitivity, (e.clientY - down.ly) * 0.0045 * sensitivity, 0);
      }
      down.lx = e.clientX; down.ly = e.clientY;
    }
  });
  town.canvasCapture=id=>cv.setPointerCapture?.(id);
  cv.addEventListener('lostpointercapture', cancel);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('pointerup', (e) => { if (e.target !== cv) cancel(e); });
  cv.addEventListener('pointerup', (e) => {
    const wasPinch = !!pinch;
    drop(e);
    if (town.joyConsumedPointer === e.pointerId) { town.joyConsumedPointer = null; if (down && down.id === e.pointerId) down = null; return; }
    if (wasPinch || town.noInput() || !down || down.id !== e.pointerId) { if (down && down.id === e.pointerId) down = null; if(town.decor.active)town.decor.cancelPointer();return; }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), cam = down.cam || down.block;
    const changedScene = down.zone !== town.zone || down.layout !== S.placed;
    down = null;
    if (town.decor.active) return town.decor.onUp(e, moved);
    // 手指点屏幕很难完全不动：触屏放宽到 26 像素以内都算点击（鼠标仍是 10）
    if (changedScene || cam || moved > (e.pointerType === 'mouse' ? 10 : 26)) return;
    const p = town.walkPoint(e.clientX, e.clientY);

    // 点到互动点附近：走过去并触发

    let hit = visiting(town) ? null : pickClickInter(town, e.clientX, e.clientY, p);
    if (!p && !hit) return;
    if (hit) { const expected = captureInteraction(hit), zone = town.zone; hit = { ...hit, act: () => invokeInteraction(town, expected, undefined, zone) }; }
    const tx = hit ? hit.x : p.x, tz = hit ? hit.z : p.z, ty = p ? p.y : (town.pos?.y || 0);
    town.moveTo = { x: tx, z: tz, hit, stuck: 0 };
    town.ring.position.set(tx, ty + 0.09, tz);



    town.ringT = 0;
  });
  cv.addEventListener('wheel', (e) => {
    if (town.noInput()) return;
    if (town.decor.active) town.decor.zoomBy(Math.sign(e.deltaY) * 3);
    else town.zoom = clamp(town.zoom + Math.sign(e.deltaY) * 2, 13, 38);
  }, { passive: true });
}

export function noInput(town) {
  return !town.active || town.modal || town.camMode === 'title';
}

// 只给 app 的动静分档用：返回 true 时保持满帧。标题画面的镜头只做约 50 秒一周期的缓慢摆动，
// 按待机帧率足够平滑；若算作活跃，停在标题页的手机会无限期满帧渲染整个小镇。
export function isActive(town) {
  const cameraMoving = town.camMode !== 'play' && town.camMode !== 'title';
  return town.keys.size > 0 || !!(town.stick.x || town.stick.y) || !!town.moveTo || !!town.cine || cameraMoving || town.photoOn || town.player.targetMove > 0.01;
}

export function setModal(town, on) {
  town.modal = on;
  town.frozen = on || town.camMode !== 'play';
  if (on) { town.keys.clear(); town.moveTo = null; town.stick.x = 0; town.stick.y = 0; town.releaseStick?.(); town.releaseCanvasInput?.(); }
}

export function allInter(town) {
  if (visiting(town)) return [];
  const list = town.inter.slice();
  // 走到居民身边可以搭话
  const gift = town.zone==='town' && keptFish(S);
  if (town.zone === 'town') for (const n of town.npcs) {
    const p = n.ch.root.position;
    if (Math.hypot(p.x - town.pos.x, p.z - town.pos.z) >= 2.3) continue;
    list.push(npcInter(town, n));
    if (gift?.mode==='gift' && fishRecipient(S,n.def.id)) list.push({
      id:'fishGift_'+n.def.id, atId:residentPromptId(n.def.id), x:p.x, z:p.z, r:2.3,
      prio:-.41, target:n, targetState:gift, follow:p,
      label:'送鱼给'+n.def.name,sub:'收一张鱼笺',act:()=>bus.emit('fishGift',n,gift)
    });
  }
  if (town.pos.y < 0.4 && town.farm) {
    if (typeof town.farm.interactables === 'function') {
      for (const f of town.farm.interactables(town.pos.x, town.pos.z)) list.push(f);
    } else {
      const f = town.farm.interactable(town.pos.x, town.pos.z);
      if (f) list.push(f);
    }
  }
  // 展示可以跨区域，因此收回入口也必须在小镇、室内和后院都可用。
  if (!town.decor.active && !town.photoOn && town.farm) {
    const carry = town.farm.carry;
    // The dedicated HUD button is always available. Keep the general
    // interaction prompt free for nearby residents, doors and crops.
    if (carry) list.push({ id: 'giantCarry', target: carry, x: town.pos.x, z: town.pos.z, r: 1.8, prio: -10, label: '收起巨大作物', sub: '保留摆件，停止展示', act: () => town.farm.stowCarry() });
    // 拿起改为家园面板内主动选择，避免在田边反复按互动键切换展示。
  }
  return list;
}

// 指路和到达后共用目的地编号。只排序已在范围内的操作，同一位居民的送鱼跟着交谈显示。
export function findInters(town, maxCount = Infinity) {
  maxCount = maxCount === Infinity ? Infinity : Math.max(0, Number.isSafeInteger(maxCount) ? maxCount : 0);
  if (!maxCount) return [];
  const candidates = [];
  const destination = town.zone === 'town' && (town.moveTo ? town.moveTo.atId : town.arrivedAt);
  for (const it of town.allInter()) {
    if (!it || !(it.r > 0)) continue;
    const d = Math.hypot(it.x - town.pos.x, it.z - town.pos.z);
    if (!(d < it.r)) continue;
    const focused = !!destination && (it.id === destination || it.atId === destination);
    candidates.push({ it, focused, score:d-(it.prio || 0) });
  }
  candidates.sort((a, b) => Number(b.focused)-Number(a.focused) || a.score-b.score);
  const out = [];
  const seenIds = new Set();
  const seenLabels = new Set();
  for (const { it } of candidates) {
    const id = it.id || '';
    if (id && seenIds.has(id)) continue;
    const rawLabel = typeof it.label === 'function' ? it.label() : it.label;
    const rawSub = typeof it.sub === 'function' ? it.sub() : it.sub;
    const dedupKey = String(id).startsWith('homeFurniture_') ? `${rawLabel}::${rawSub || ''}` : String(rawLabel || id);
    if (out.length > 0 && seenLabels.has(dedupKey)) continue;
    if (id) seenIds.add(id);
    seenLabels.add(dedupKey);
    out.push(it);
    if (out.length >= maxCount) break;
  }
  return out;
}

export function findInter(town) {
  return findInters(town, 1)[0] || null;
}

export function interact(town, index = 0) {
  if (!Number.isSafeInteger(index) || index < 0) return false;
  const state = multiPromptState.get(town);
  if (index === 0 && town.cur && state?.list?.[0] !== town.cur) {
    return invokeInteraction(town, captureInteraction(town.cur), undefined, town.zone);
  }
  return invokeInteraction(town, state?.selections?.[index] || (index === 0 ? captureInteraction(town.cur) : null), state?.generation, state?.zone);
}

export function updatePrompts(town) {
  // Keep all nearby candidates; the HUD presents three rows in a scrollable list.
  // 入床后由 UI 的专用操作条提供“睡到明早 / 下床”两个并列按钮，
  // 不再让通用单按钮提示抢走焦点或只显示其中一个。
  const blocked = blockedInteraction(town);
  const list = blocked ? [] : findInters(town);
  // 地图只调整已通过距离检查的操作次序，踏出范围或另选路线即解除。
  if (town.arrivedAt && (town.zone !== 'town' || town.moveTo ||
      (!blocked && !list.some(item => item.id === town.arrivedAt)))) town.arrivedAt = null;
  const it = list[0] || null;
  const label = it ? (typeof it.label === 'function' ? it.label() : it.label) : null;
  const promptItems = list.map((item) => {
    const itemLabel = typeof item.label === 'function' ? item.label() : item.label;
    const itemSub = typeof item.sub === 'function' ? item.sub() : item.sub;
    return {
      id: item.id,
      label: itemLabel,
      sub: itemSub,
      disabled: typeof item.act !== 'function',
    };
  });
  const promptZone = town.zone;
  const sig = promptZone + '|' + promptItems.map((p, i) => `${p.id || ''}:${tokenOf(targetOf(list[i]))}:${tokenOf(list[i].targetState)}:${actionOf(list[i])}:${p.label || ''}:${p.sub || ''}:${p.disabled ? 1 : 0}`).join('|');
  const prev = multiPromptState.get(town);
  const changed = sig !== (prev?.sig ?? '') || label !== town.curLabel;
  const generation = (prev?.generation || 0) + (changed ? 1 : 0);
  const selections = list.map(captureInteraction);
  multiPromptState.set(town, { list, selections, sig, generation, zone:promptZone });
  town.cur = it;
  town.curLabel = label;
  if (changed) {
    promptItems.forEach((p, index) => { p.act = () => invokeInteraction(town, selections[index], generation, promptZone); });
    bus.emit('prompt', it ? {
      id: it.id,
      label,
      disabled: typeof it.act !== 'function',
      sub: typeof it.sub === 'function' ? it.sub() : it.sub,
      ...(promptItems.length > 1 ? { items: promptItems } : {}),
    } : null);
  }
  const zone = !town.frozen ? town.farm.zoneAt(town.pos.x, town.pos.z) : null;
  if (zone !== town.farmZone) { town.farmZone = zone; bus.emit('zone', zone); }
}
