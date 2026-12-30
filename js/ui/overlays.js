// 转场、气泡、提示与通用弹窗；保留原来的事件、计时器和关闭顺序。
// 由 ui.js 的具名方法使用 .apply(this, arguments) 调用；不安装原型、不创建单例。
import { h } from '../core/util.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { coinIco } from '../core/icons.js';
import { svg } from './components/svg.js';
import { click } from './components/actions.js';
import { dressPanel } from './panel-theme.js';
import { appendToast, holdToastAction, removeToast, renewToast } from './toast-lifetime.js';
import { S } from '../core/state.js';

function releaseFocusInside(containerEl) {
  if (typeof document === 'undefined' || !containerEl?.contains) return false;
  const active = document.activeElement;
  if (active && containerEl.contains(active) && typeof active.blur === 'function') {
    active.blur();
    return true;
  }
  return false;
}

export async function iris(fn) {
  const el = this.irisEl;
  audio.sfx('whoosh');
  el.classList.add('closed');
  await new Promise((r) => setTimeout(r, 620));
  await fn();
  await new Promise((r) => setTimeout(r, 220));
  el.classList.remove('closed');
  await new Promise((r) => setTimeout(r, 400));
}

function dismissSpeech(ui, b) {
  b.el.remove();
  ui.bubbles.splice(ui.bubbles.indexOf(b), 1);
}

export function bubble(b) {
  if (b.recallSource && b.recallSource !== S) return;
  if (b.teaId && S.homestead?.tea?.id !== b.teaId) return;
  // 路过时的招呼不能打断刚点开的对话。一次茶会始终只有一位发言人。
  const town = this.game.town;
  for (const old of [...this.bubbles]) {
    if (old.obj !== b.obj && !(b.teaId && old.teaId === b.teaId)) continue;
    const speaking = !old.ambient && (!old.recallSource || old.recallSource === S) && old.t <= old.life;
    if (b.ambient && speaking && app.view === town && town.zone === (old.zone || 'town')) return;
    dismissSpeech(this, old);
  }
  const style = { '--c': b.tone || '#ff8fb1', visibility: 'hidden' };
  const el = h('div', { class: 'talkb', style }, h('b', {}, b.name), h('span', {}, b.text));
  if (b.teaId) el.dataset.teaBubble = b.teaId;
  if (b.recallSource) el.dataset.residentRecall = 'true';
  this.bubbleLayer.append(el);
  this.bubbles.push({ ...b, teaSource: b.teaId ? S : null, el, t: 0 });
}

const SPEECH_GAP = 12;
const limit = (n, a, b) => Math.max(a, Math.min(b, n));

function measureSpeech(ui, b) {
  const hud = !ui.hud?.classList.contains('off');
  const hasQuest = hud && ui.quest && !ui.quest.classList.contains('hide');
  const viewport = `${app.width}:${app.height}:${hud}:${!!hasQuest}`;
  if (b.bounds?.viewport === viewport) return b.bounds;
  const bar = hud && ui.hudTr?.getBoundingClientRect();
  const top = bar?.height && bar.top < app.height / 3 ? bar.bottom + 6 : SPEECH_GAP;
  b.bounds = {
    viewport, top, width: b.el.offsetWidth, height: b.el.offsetHeight,
    quest: hasQuest ? ui.quest.getBoundingClientRect() : null,
  };
  return b.bounds;
}

function speechOverlaps(a, b, gap = SPEECH_GAP) {
  return Math.abs(a.x - b.x) < a.half + b.half + gap && a.y + gap > b.y - b.h && b.y + gap > a.y - a.h;
}

function speechAnchor(ui, b, p, order) {
  const { width, height: h, top, quest } = measureSpeech(ui, b);
  const half = width / 2, min = half + SPEECH_GAP, max = app.width - min;
  const low = Math.min(top + h, app.height - SPEECH_GAP);
  const questBox = quest?.width && quest?.height
    ? { x: quest.left + quest.width / 2, y: quest.bottom, half: quest.width / 2, h: quest.height } : null;
  const x = limit(p.x, min, max), y = limit(p.y, low, app.height - SPEECH_GAP);
  const priority = b.teaId || b.recallSource ? 2 : b.ambient ? 0 : 1;
  const anchor = { b, p, order, priority, x, y, h, half, min, max, low, questBox };
  if (!questBox || !speechOverlaps(anchor, questBox, 0)) return anchor;
  const right = quest.right + min, below = quest.bottom + SPEECH_GAP + h;
  if (right <= max) anchor.x = right;
  else if (below <= app.height - SPEECH_GAP) anchor.y = below;
  return anchor;
}

function splitGreetings(first, second) {
  if (first.priority || second.priority || !speechOverlaps(first, second)) return;
  const [left, right] = first.p.x <= second.p.x ? [first, second] : [second, first];
  const spread = left.half + right.half + SPEECH_GAP;
  const beside = row => {
    const q = row.questBox;
    if (!q || row.y - row.h >= q.y || row.y <= q.y - q.h) return row.min;
    return q.x + q.half + row.min;
  };
  // 同排问候一起避开左上任务卡，不能把左侧人物的气泡挤到另一位的右边。
  const start = Math.max(beside(left), beside(right) - spread);
  const x = limit((left.p.x + right.p.x - spread) / 2, start, right.max - spread);
  if (x + spread > right.max) return;
  left.x = x;
  right.x = x + spread;
}

function fitSpeech(row, placed) {
  if (!placed.some(other => speechOverlaps(row, other))) return true;
  let best, cost = Infinity;
  const tryAt = (x, y) => {
    if (x < row.min || x > row.max || y < row.low) return;
    if (!row.priority && Math.abs(x - row.p.x) > row.half + 32) return;
    const next = { x, y, half: row.half, h: row.h };
    if (row.questBox && speechOverlaps(next, row.questBox, 0)) return;
    if (placed.some(other => speechOverlaps(next, other))) return;
    const distance = Math.abs(x - row.p.x) + 1.35 * Math.abs(y - row.p.y);
    if (distance < cost) { best = next; cost = distance; }
  };
  for (const other of placed) {
    const dx = row.half + other.half + SPEECH_GAP;
    tryAt(other.x - dx, row.y);
    tryAt(other.x + dx, row.y);
    tryAt(row.x, other.y - other.h - SPEECH_GAP);
  }
  if (!best) return false;
  row.x = best.x;
  row.y = best.y;
  return true;
}

function showSpeech(row) {
  const { b, p } = row, el = b.el;
  const x = Math.round(row.x), y = Math.round(row.y);
  // 普通对白仍跟随原头顶锚点。避让量单独应用，尾尖始终指回真实发言人。
  const ordinary = !b.teaId && !b.recallSource;
  const ax = ordinary ? Math.round(limit(p.x, 20, app.width - 20)) : x;
  const ay = ordinary ? Math.round(Math.max(70, p.y)) : y;
  el.style.transform = `translate(${ax}px, ${ay}px) translate(-50%, -100%)`;
  el.style.translate = x === ax && y === ay ? '' : `${x - ax}px ${y - ay}px`;
  el.style.setProperty?.('--speech-tip', Math.round(p.x - x) + 'px');
  el.style.visibility = 'visible';
}

export function updateBubbles(dt) {
  if (!this.bubbles.length) return;
  const t = this.game.town;
  const inTown = app.view === t && t.camMode === 'play';
  const covered = t.modal || t.photoOn || document.hidden || innerWidth < innerHeight;
  const rows = [];
  this._bv = this._bv || t.pos.clone();
  for (const b of [...this.bubbles]) {
    if (b.recallSource && b.recallSource !== S) { dismissSpeech(this, b); continue; }
    const sceneMatches = t.zone === (b.zone || 'town');
    const tea = b.teaId && b.teaSource === S && S.homestead?.tea?.id === b.teaId && sceneMatches;
    const recall = b.recallSource === S && b.t <= b.life && app.view === t && sceneMatches;
    // 关键台词在弹窗和拍摄期间暂停。路过的问候照常过期，关闭面板后不会补播一堆旧消息。
    if ((tea || recall) && (covered || !document.hasFocus() || tea && !inTown)) { b.el.hidden = true; continue; }
    if (!inTown || !sceneMatches || b.teaId && !tea) { dismissSpeech(this, b); continue; }
    const p = app.project(this._bv.copy(b.obj.position).setY(2.75), t.camera);
    if (recall && p.behind) { b.el.hidden = true; continue; }
    b.el.hidden = false;
    b.t += dt;
    if (b.t > b.life + .3) { dismissSpeech(this, b); continue; }
    if (b.t > b.life) { b.el.classList.add('out'); continue; }
    if (covered || p.behind) { b.el.style.visibility = 'hidden'; continue; }
    rows.push(speechAnchor(this, b, p, rows.length));
  }
  if (!rows.length) return;
  rows.sort((a, b) => b.priority - a.priority || b.order - a.order);
  if (rows.length > 1) splitGreetings(rows[0], rows[1]);
  const placed = [], cap = app.height < 460 ? 2 : 4;
  for (const row of rows) {
    if (placed.length >= cap || !fitSpeech(row, placed)) { row.b.el.style.visibility = 'hidden'; continue; }
    placed.push(row);
    showSpeech(row);
  }
}

export function float({ x, y, z, sx, sy, text, cls = '', icon }) {
  let px = sx, py = sy;
  if (px === undefined) {
    const p = app.project({ x, y, z });
    px = p.x; py = p.y;
  }
  const el = h('div', { class: 'float ' + cls }, icon && h('img', { src: icon }), text);
  el.style.left = px + 'px';
  el.style.top = py + 'px';
  this.floats.append(el);
  setTimeout(() => el.remove(), 1350);
}

export function toast(text, o = {}) {
  if (o.kind === 'autosave-dot') {
    if (app.view !== this.game?.town) return null;
    if (!this._saveDotEl) {
      this._saveDotEl = h('div', { class: 'autosave-dot', 'aria-hidden': 'true', 'data-autosave-dot': '1', title: '已自动存档' }, svg('check'));
      (this.root || document.getElementById('ui'))?.append(this._saveDotEl);
    }
    clearTimeout(this._saveDotTimer);
    this._saveDotEl.classList.remove('on');
    void this._saveDotEl.offsetWidth;
    this._saveDotEl.classList.add('on');
    this._saveDotTimer = setTimeout(() => this._saveDotEl?.classList.remove('on'), o.life || 1400);
    return this._saveDotEl;
  }
  // 同类收藏只占一个提示位，避免连续收获时挤掉可操作的提醒。
  const entry=o.bookEntry || o.achievementEntry;
  const group=o.bookEntry?'图鉴新发现':'成就达成';
  if (entry) {
    const current = [...this.toasts.children].find(el => el._entryGroup===group);
    if (current) {
      const entries = current._entries;
      entries.add(entry);
      if (entries.size > 1) current.textContent = `${group} · ${o.bookEntry?entries.values().next().value:entry}等 ${entries.size} 项`;
      renewToast(current, o.life);
      return current;
    }
    if (this.toasts.children.length >= 3) return null;
  }
  if (o.dedupeKey) {
    const existing = [...this.toasts.children].find((el) => el._toastDedupeKey === o.dedupeKey && el._toastText === text);
    if (existing) { renewToast(existing, o.life); return existing; }
  }
  const el = h('div', { class: 'toast ' + (o.kind || ''), role: 'status', 'aria-atomic': 'true' }, o.icon && h('img', { src: o.icon }), text);
  if (entry) { el._entryGroup=group; el._entries=new Set([entry]); }
  el._toastDedupeKey = o.dedupeKey; el._toastText = text;
  if (o.action && typeof o.onAction === 'function') {
    el.classList.add('toast-actionable');
    holdToastAction(el);
    el.append(h('button', { class: 'toast-action tact', type: 'button', onclick: click(() => {
      if (!el.isConnected) return;
      removeToast(el);
      o.onAction();
    }) }, o.action));
  }
  appendToast(this.toasts, el, o.life);
  return el;
}

export function flyCoins(x, y, n = 6) {
  const r = this.coinPill.getBoundingClientRect();
  const tx = r.left + r.height / 2, ty = r.top + r.height / 2;
  for (let i = 0; i < n; i++) {
    const el = h('img', { class: 'flycoin', src: coinIco() });
    document.body.append(el);
    const ox = x + (Math.random() - 0.5) * 90, oy = y + (Math.random() - 0.5) * 60;
    el.animate([
      { transform: `translate(${x}px, ${y}px) scale(0.3)`, opacity: 0 },
      { transform: `translate(${ox}px, ${oy - 40}px) scale(1.1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${tx}px, ${ty}px) scale(0.6)`, opacity: 1 },
    ], { duration: 650 + i * 70, delay: i * 45, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both' }).onfinish = () => { el.remove(); if (i % 2 === 0) audio.sfx('coin'); };
  }
}

export function confirm(title, text, okLabel = '确定', { focusCancel = false, signal } = {}) {
  if (signal?.aborted) return Promise.resolve(false);
  // 同一句确认连点两次时复用同一个 Promise，别叠出两层确认框
  const key = `confirm:${title}:${text}:${okLabel}`;
  const pending = (this._pendingConfirms ||= new Map());
  if (pending.has(key)) return pending.get(key);
  const promise = new Promise((resolve) => {
    let ok = false, m;
    const cancel = () => m.close(true);
    const onClose = () => {
      signal?.removeEventListener('abort', cancel);
      resolve(ok);
    };
    const cancelBtn = h('button', { type: 'button', class: 'btn alt', onclick: click(cancel) }, '再想想');
    const okBtn = h('button', { type: 'button', class: 'btn', onclick: click(() => { ok = true; m.close(true); }) }, okLabel);
    const actRow = h('div', { class: 'row confirm-actions', onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      audio.sfx('tab');
      (document.activeElement === cancelBtn ? okBtn : cancelBtn).focus({ preventScroll: true });
    } }, cancelBtn, okBtn);
    m = this.modal(h('div', { class: 'tut' },
      h('h2', { class: 'confirm-lead' }, title),
      h('p', { class: 'confirm-note' }, text),
      actRow), { ribbon: '请确认', cls: 'confirm-modal', onClose });
    signal?.addEventListener('abort', cancel, { once: true });
    (focusCancel ? cancelBtn : okBtn).focus({ preventScroll: true });
  });
  pending.set(key, promise);
  const clear = () => pending.delete(key);
  promise.then(clear, clear);
  return promise;
}

export function withBack(onBack, backLabel, fn) {
  if (typeof onBack !== 'function' || typeof fn !== 'function') return fn?.();
  const parentBack = this._closingModalBack;
  const menuState = backLabel === '小镇菜单' ? this._closingMenuState : null;
  this._closingModalBack = null;
  this._closingMenuState = null;
  const wrappedOnBack = () => {
    this._closingModalBack = null;
    if (menuState) this._reopenMenuState = menuState;
    return parentBack && typeof parentBack.onBack === 'function' && parentBack.backLabel !== backLabel
      ? this.withBack(parentBack.onBack, parentBack.backLabel, onBack)
      : onBack();
  };
  const pending = { onBack: wrappedOnBack, backLabel };
  this._pendingModalBack = pending;
  const clear = () => { if (this._pendingModalBack === pending) this._pendingModalBack = null; };
  queueMicrotask(clear);
  try {
    const res = fn();
    if (res && typeof res.finally === 'function') res.finally(clear);
    else clear();
    return res;
  } catch (err) {
    clear();
    throw err;
  }
}

const PASSTHROUGH_VEIL_CLASSES = ['clear', 'gal-veil', 'tut-cine-veil'];

function isOpaqueModalVeil(veil) {
  if (!veil || veil._closed || veil._keep3d) return false;
  return !PASSTHROUGH_VEIL_CLASSES.some((cls) => veil.classList?.contains?.(cls));
}

function frontVeil(root) {
  return [...root.querySelectorAll(':scope > .veil')].filter((v) => !v._closed).at(-1);
}

function modalControls(box) {
  const selector = 'button, input, select, textarea, a[href], summary, [tabindex], [contenteditable="true"]';
  return [...box.querySelectorAll(selector)].filter((el) =>
    el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
    el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
}

// 仅在焦点将越过最前层弹窗时接管 Tab，内部表单仍由浏览器按原顺序处理。
function cycleModalFocus(event, box) {
  const controls = modalControls(box);
  const first = controls[0], last = controls.at(-1);
  const active = document.activeElement;
  if (controls.includes(active) && active !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  const edge = event.shiftKey ? last : first;
  (edge || box).focus();
}

export function syncModalRenderThrottle(root, game) {
  if (typeof app?.setModalThrottled !== 'function') return;
  if (game?.town?.photoOn) {
    app.setModalThrottled(false);
    return;
  }
  const openVeils = [...(root?.querySelectorAll?.(':scope > .veil:not(.out)') || [])];
  app.setModalThrottled(openVeils.some(isOpaqueModalVeil));
}

export function modal(content, o = {}) {
  if (!o.tutorial) this.tutorials?.beforeModal();
  const pendingBack = this._pendingModalBack;
  this._pendingModalBack = null;
  const closingBack = this._closingModalBack;
  this._closingModalBack = null;
  // 同一类面板已经开着就复用：连点入口不该叠出两层（确认框 .tut 要允许多次）
  const panelKey = typeof content?.className === 'string' ? content.className.replace(/\bmodal-body\b/g, '').trim() : '';
  if (panelKey && panelKey !== 'tut' && !o.sticky) {
    const open = [...this.root.querySelectorAll(':scope > .veil')].filter((veil) => !veil._closed && veil._panelKey === panelKey);
    const last = open.at(-1);
    if (last?._panel) return last._panel;
  }
  const veil = h('div', { class: 'veil' + (o.clear ? ' clear' : '') + (o.veilCls ? ' ' + o.veilCls : '') });
  veil._panelKey = panelKey;
  if (o.live3d || o.keep3d) veil._keep3d = true;
  const prevFocus = typeof HTMLElement !== 'undefined' && document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  let panel;
  const close = (silent) => {
    if (veil._closed) return true;
    if (o.beforeClose?.() === false) return false;
    veil._closed = true;
    if (silent && typeof onBack === 'function' && !veil._poppingBack) {
      const entry = { onBack, backLabel };
      this._closingModalBack = entry;
      queueMicrotask(() => { if (this._closingModalBack === entry) this._closingModalBack = null; });
    } else {
      this._closingModalBack = null;
    }
    veil.classList.add('out');
    releaseFocusInside(veil);
    veil.inert = true;
    veil.setAttribute('aria-hidden', 'true');
    this.modals--;
    syncModalRenderThrottle(this.root, this.game);
    this.tutorials?.panelClosed(panel);
    if (!silent) audio.sfx('tab');
    setTimeout(() => {
      releaseFocusInside(veil);
      veil.remove();
    }, 220);
    window.removeEventListener('keydown', onKey);
    this.game.onModal(this.modals > 0);
    if (this.bubbles?.length && app.view === this.game.town) this.updateBubbles(0);
    if (!veil._poppingBack && (veil.contains?.(document.activeElement) || !document.activeElement || document.activeElement === document.body)) {
      const topVeil = frontVeil(this.root);
      if (topVeil) {
        if (prevFocus?.isConnected && topVeil.contains?.(prevFocus) && !prevFocus.disabled && prevFocus.getClientRects?.().length) {
          prevFocus.focus({ preventScroll: true });
        } else {
          const fallback = modalControls(topVeil)[0] || topVeil._panel?.box;
          fallback?.focus?.({ preventScroll: true });
        }
      } else if (prevFocus?.isConnected && !prevFocus.disabled && prevFocus.getClientRects?.().length) {
        prevFocus.focus({ preventScroll: true });
      }
    }
    o.onClose && o.onClose();
    return true;
  };
  const onKey = (e) => {
    if (e.isComposing || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
    const tab = e.key === 'Tab';
    if ((!tab && (e.code !== 'Escape' || o.sticky)) || frontVeil(this.root) !== veil) return;
    if (tab) return cycleModalFocus(e, box);
    e.stopImmediatePropagation();
    if (this.tutorials?.active?.panel === panel) {
      audio.sfx('tab');
      this.tutorials.finish(this.tutorials.active, false, 'dismissed');
      e.preventDefault();
      return;
    }
    if (o.onEscape?.() === true) { e.preventDefault(); return; }
    close();
  };
  content.classList.add('modal-body');
  const isGalModal = typeof o.cls === 'string' && /\bgal-modal\b/.test(o.cls);
  const rawOnBack = o.onBack || (!o.tutorial && !o.sticky && !o.bare && !isGalModal ? pendingBack?.onBack : null);
  const backLabel = o.backLabel || pendingBack?.backLabel;
  const onBack = typeof rawOnBack === 'function' && !o.sticky && !o.bare && !isGalModal
    ? () => {
      this._closingModalBack = null;
      if (closingBack && typeof closingBack.onBack === 'function') {
        return closingBack.backLabel !== backLabel
          ? this.withBack(closingBack.onBack, closingBack.backLabel, rawOnBack)
          : closingBack.onBack();
      }
      return rawOnBack();
    }
    : null;
  const back = onBack
    ? h('button', {
      type: 'button',
      class: 'mback',
      'data-modal-back': '',
      'aria-label': backLabel ? `返回${backLabel}` : '返回上一级',
      title: backLabel ? `返回${backLabel}` : '返回上一级',
      onclick: () => { audio.sfx('tab'); veil._poppingBack = true; if (close(true) !== false) onBack(); else veil._poppingBack = false; },
    }, '‹ 返回')
    : null;
  const label = o.ariaLabel || content.querySelector?.('h2, h3')?.textContent?.trim() || (typeof o.ribbon === 'string' ? o.ribbon : null);
  const box = h('div', { class: 'modal card ' + (o.cls || ''), role: 'dialog', tabindex: '-1', 'aria-modal': 'true', 'aria-label': label },
    o.ribbon && h('div', { class: 'ribbon' }, o.ribbon),
    back,
    !o.sticky && !o.bare && h('button', { type: 'button', class: 'x', onclick: () => close(), 'aria-label': '关闭' }, svg('close')),
    content);
  dressPanel(box, o);
  veil.append(box);
  if (!o.sticky) veil.addEventListener('pointerdown', (e) => {
    if (e.target !== veil) return;
    // 剧情里点遮罩是“下一句”，不是关闭。panel.veilPress 由剧情或引导临时接管
    const press = panel?.veilPress || o.onVeilPress;
    if (press) { if (press() !== false) return; }
    close();
  });
  window.addEventListener('keydown', onKey);
  this.root.append(veil);
  this.modals++;
  this.seedbar?.classList.remove('open');
  this.hudTr?.classList.remove('open');
  this.dockBtn?.setAttribute('aria-expanded', 'false');
  this.closeInGameChat?.();
  this.game.onModal(true);
  // 不透明面板会暂停渲染循环，先同步一次回忆和茶话气泡，避免文字浮在菜单上。
  if (this.bubbles?.length && app.view === this.game.town) this.updateBubbles(0);
  // 立即同步遮挡节流，并在微任务二次复核调用方在 modal() 返回后补充的 .tut-cine-veil 等透视类。
  syncModalRenderThrottle(this.root, this.game);
  queueMicrotask(() => {
    syncModalRenderThrottle(this.root, this.game);
    if (!veil._closed && !box.contains?.(document.activeElement) && frontVeil(this.root) === veil) {
      box.focus?.({ preventScroll: true });
    }
  });
  audio.sfx('pop');
  panel = { close, box, el: box, veil, content };
  veil._panel = panel;
  if (!o.tutorial && !o.skipTutorial) this.tutorials?.attachPanel(panel, content);
  return panel;
}
