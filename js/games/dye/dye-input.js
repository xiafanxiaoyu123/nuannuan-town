// 奇想染坊 · 跨端输入控制器
// 桌面/网页端：WASD/方向键移动，鼠标瞄准，左键或空格持续喷射，Shift 或鼠标右键按住冲刺，
//              1/2/3/4、Q/E 切换工具（滚轮默认缩放镜头，V 切换为换工具），按住 F 用机关，G 用道具，空格/R 爆发，
//              按住 Q 呼出标点轮盘（Z/X/C 直达），Tab 战术视角，Esc 离开。
// 手机/触屏端：左半屏移动区驱动唯一的摇杆；右下大「喷！」键按住连染、拖动瞄准，周围一圈冲刺/换工具/机关/涌动/标点（见 dye-hud.js 统一触控层）。
import { app } from '../../core/app.js';
import { THREE } from '../../core/kit.js';
import { FIELD } from '../../shared/dye.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export class DyeInput {
  constructor({ onTool, onTactical, onQuit, onTrial, onSurge, onToolSkill, onSignal, onPing, onTouchDetected, onZoom, onWheelMode, onPingWheel }) {
    this.onZoom = onZoom;
    this.onWheelMode = onWheelMode;
    this.onPingWheel = onPingWheel;
    this.wheelMode = 'zoom';
    try { if (localStorage.getItem('dye.wheelMode') === 'tool') this.wheelMode = 'tool'; } catch {}
    this._qDown = 0; this._qTimer = 0; this._wheelOpen = false; this._wheelPick = null;
    this.onTool = onTool;
    this.onTactical = onTactical;
    this.onQuit = onQuit;
    this.onTrial = onTrial;
    this.onSurge = onSurge;
    this.onToolSkill = onToolSkill;
    this.onSignal = onSignal;
    this.onPing = onPing;
    this.onTouchDetected = onTouchDetected;
    this.keys = new Set();
    this.pointer = { x: 0, y: 0, active: false, id: null };
    this.firingPointer = false;
    this.sprintingPointer = false;
    this.firingTouch = false;
    this.sprintingTouch = false;
    this.touchMove = { x: 0, y: 0 };
    this.aim = null;          // { x, z } 世界格坐标
    this._wheelAt = 0;
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._hit = new THREE.Vector3();
    this._abort = new AbortController();
    this._attached = false;
  }

  attach() {
    if (this._attached) return this;
    this._attached = true;
    const signal = this._abort.signal;
    const key = (e) => this._key(e, true), keyUp = (e) => this._key(e, false);
    window.addEventListener('keydown', key, { signal });
    window.addEventListener('keyup', keyUp, { signal });
    const move = (e) => this._move(e);
    window.addEventListener('pointermove', move, { signal, passive: true });
    const down = (e) => this._down(e);
    const up = (e) => this._up(e);
    window.addEventListener('pointerdown', down, { signal });
    window.addEventListener('pointerup', up, { signal });
    window.addEventListener('pointercancel', up, { signal });
    window.addEventListener('wheel', (e) => this._wheel(e), { signal, passive: true });
    window.addEventListener('contextmenu', (e) => {
      if (!this._uiTarget(e)) e.preventDefault();
    }, { signal });
    window.addEventListener('blur', () => {
      this.clearAll();
    }, { signal });
    return this;
  }

  detach() {
    this.clearAll();
    this._attached = false;
    this._abort.abort();
    this._abort = new AbortController();
  }

  _uiTarget(e) {
    const el = e.target;
    return !!(el && el.closest && el.closest('.dye-hud button, .dye-hud .dye-stick, .dye-hud [role="button"], .veil, .ig-chat-drawer, [data-ig-chat-drawer]'));
  }

  _modalOpen(e = null) {
    const el = e?.target;
    if (el?.closest?.('.veil, .ig-chat-drawer, [data-ig-chat-drawer]')) return true;
    const doc = globalThis.document;
    return !!doc?.querySelector?.('.veil:not(.out), .ig-chat-drawer:not(.hide), [data-ig-chat-drawer]:not(.hide)');
  }

  // Modal/chat 打开时，按住的键、鼠标和触控状态都必须立即归零；否则关闭面板后会继续移动或喷漆。
  clearAll() {
    this.keys.clear();
    this._qDown = 0;
    clearTimeout(this._qTimer);
    this._qTimer = 0;
    this._wheelOpen = false;
    this._wheelPick = null;
    this.pointer.active = false;
    this.aim = null;
    this.firingPointer = false;
    this.sprintingPointer = false;
    this.firingTouch = false;
    this.sprintingTouch = false;
    this.touchMove.x = this.touchMove.y = 0;
    this.touchAim = null;
    this.interactTouch = this.itemTouch = false;
    this.interactUntil = 0;
  }

  _key(e, down) {
    if (e.isComposing) return;
    const code = e.code;
    if (e.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    if (this._modalOpen(e)) { e.preventDefault(); this.clearAll(); return; }
    if (MOVE_KEYS[code]) { e.preventDefault(); if (down) this.keys.add(code); else this.keys.delete(code); return; }
    if (code === 'Space') { e.preventDefault(); if (down && !e.repeat) this.onSurge?.(); return; }
    if (code === 'KeyF' || code === 'KeyG') { e.preventDefault(); if (down) this.keys.add(code); else this.keys.delete(code); return; }
    if (code === 'ShiftLeft' || code === 'ShiftRight') { if (down) this.keys.add('Shift'); else this.keys.delete('Shift'); return; }
    if (code === 'KeyQ') { e.preventDefault(); this._qKey(down, e.repeat); return; }
    if (!down || e.repeat) return;
    if (code === 'KeyV') { this.wheelMode = this.wheelMode === 'zoom' ? 'tool' : 'zoom'; try { localStorage.setItem('dye.wheelMode', this.wheelMode); } catch {} this.onWheelMode?.(this.wheelMode); return; }
    if (code === 'Tab') { e.preventDefault(); this.onTactical?.(); return; }
    if (code === 'KeyT') { e.preventDefault(); this.onTrial?.(); return; }
    if (code === 'KeyR') { e.preventDefault(); this.onSurge?.(); return; }
    if (code === 'KeyB') { e.preventDefault(); this.onToolSkill?.(); return; }
    if (code === 'KeyH') { e.preventDefault(); this.onSignal?.(); return; }
    // 标点用 Z/X/C，把 1-4 留给工具切换
    if (code === 'KeyZ') { e.preventDefault(); this.onPing?.('paint'); return; }
    if (code === 'KeyX') { e.preventDefault(); this.onPing?.('bridge'); return; }
    if (code === 'KeyC') { e.preventDefault(); this.onPing?.('guard'); return; }
    if (code === 'Escape') {
      e.preventDefault();
      if (this._wheelOpen) {
        this._wheelOpen = false;
        this._wheelPick = null;
        this._qDown = 0;
        clearTimeout(this._qTimer);
        this.onPingWheel?.({ open: false, pick: null });
        return;
      }
      this.onQuit?.();
      return;
    }
    if (/^Digit[1-4]$/.test(code)) {
      e.preventDefault();
      this.onTool?.(['spray', 'roller', 'bubble', 'stamp'][Number(code.slice(5)) - 1]);
      return;
    }
    if (code === 'KeyE') {
      e.preventDefault();
      this.onTool?.('next');
    }
  }

  _qKey(down, repeat) {
    if (repeat) return;
    if (down) {
      this._qDown = performance.now();
      clearTimeout(this._qTimer);
      this._qTimer = setTimeout(() => {
        this._wheelOpen = true; this._wheelPick = null;
        this.onPingWheel?.({ open: true, pick: null });
      }, 220);
      return;
    }
    clearTimeout(this._qTimer);
    if (this._wheelOpen) {
      this._wheelOpen = false;
      const pick = this._wheelPick;
      this.onPingWheel?.({ open: false, pick });
      if (pick) this.onPing?.(pick);
    } else if (this._qDown) this.onTool?.('prev');
    this._qDown = 0;
  }

  _updateWheelPick() {
    const dx = this.pointer.x - innerWidth / 2, dy = this.pointer.y - innerHeight / 2;
    let pick = null;
    if (Math.hypot(dx, dy) > 40) {
      if (Math.abs(dy) >= Math.abs(dx) && dy < 0) pick = 'paint';
      else if (dx > 0 && Math.abs(dx) > Math.abs(dy)) pick = 'bridge';
      else if (dx < 0 && Math.abs(dx) > Math.abs(dy)) pick = 'guard';
    }
    if (pick !== this._wheelPick) { this._wheelPick = pick; this.onPingWheel?.({ open: true, pick }); }
  }

  _wheel(e) {
    if (this._modalOpen(e)) return;
    if (Math.abs(e.deltaY) < 4) return;
    const now = performance.now();
    if (now - this._wheelAt < 90) return;
    this._wheelAt = now;
    if (this.wheelMode === 'zoom') this.onZoom?.(e.deltaY > 0 ? 1 : -1);
    else this.onTool?.(e.deltaY > 0 ? 'next' : 'prev');
  }

  _move(e) {
    if (e.pointerType === 'touch') return;
    if (this._modalOpen(e)) { this.clearAll(); return; }
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.pointer.active = true;
    if (this._wheelOpen) this._updateWheelPick();
    this._updateAim();
  }

  _down(e) {
    if (e.pointerType === 'touch') {
      this.pointer.active = false;
      this.aim = null;
      this.onTouchDetected?.();
      return;
    }
    if (this._uiTarget(e) || this._modalOpen(e)) return;
    if (e.button === 2) {
      this.sprintingPointer = true;
      return;
    }
    if (e.button !== undefined && e.button > 0) return;
    this.pointer.x = e.clientX; this.pointer.y = e.clientY; this.pointer.active = true;
    this._updateAim();
    this.firingPointer = true;
  }

  _up(e) {
    if (this._modalOpen(e)) { this.clearAll(); return; }
    if (e && e.button === 2) {
      this.sprintingPointer = false;
      return;
    }
    if (e && e.button !== undefined && e.button > 0) return;
    this.firingPointer = false;
  }

  // 屏幕坐标 → 布料平面（y≈0）→ 网格坐标
  _updateAim() {
    if (!this.pointer.active) return;
    try {
      const ray = app.ray(this.pointer.x, this.pointer.y);
      const cloth = app.view?.field?.cloth;
      const hit = (cloth && ray.intersectObject(cloth, false)[0]?.point) || ray.ray.intersectPlane(this._plane, this._hit);
      if (!hit) { this.aim = null; return; }
      const x = hit.x / FIELD.cell + FIELD.cols / 2;
      const z = hit.z / FIELD.cell + FIELD.rows / 2;
      this.aim = { x: Math.max(0, Math.min(FIELD.cols, x)), z: Math.max(0, Math.min(FIELD.rows, z)) };
    } catch { this.aim = null; }
  }

  setTouchMove(x, y) {
    if (x || y) { this.pointer.active = false; this.aim = null; }
    this.touchMove.x = x; this.touchMove.y = y;
  }
  setTouchFire(on) {
    if (on) { this.pointer.active = false; this.aim = null; }
    this.firingTouch = !!on;
  }
  setTouchSprint(on) {
    if (on) { this.pointer.active = false; this.aim = null; }
    this.sprintingTouch = !!on;
  }
  setTouchAim(a) { this.touchAim = a; if (a != null) { this.pointer.active = false; this.aim = null; } }
  triggerInteract() { this.interactUntil = performance.now() + 220; }
  setTouchInteract(on) { this.interactTouch = !!on; }
  setTouchItem(on) { if (on) { this.pointer.active = false; this.aim = null; } this.itemTouch = !!on; }
  clearTouch() { this.clearAll(); }

  // 把输入写进本地玩家：移动向量、喷射、瞄准角
  apply(p) {
    if (this._modalOpen()) {
      this.clearAll();
      p.input.mx = p.input.mz = 0;
      p.input.aim = null;
      p.input.paint = p.input.interact = p.input.item = false;
      p.sprint = false;
      return p.input;
    }
    if (this.pointer.active) this._updateAim();
    let mx = this.touchMove.x, mz = this.touchMove.y;
    for (const code of this.keys) {
      const v = MOVE_KEYS[code];
      if (v) { mx += v[0]; mz += v[1]; }
    }
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    p.input.mx = mx;
    p.input.mz = mz;
    let a = null;
    if (this.aim && (Math.hypot(this.aim.x - p.x, this.aim.z - p.z) > 0.6)) {
      a = Math.atan2(this.aim.z - p.z, this.aim.x - p.x);
    } else if (len > 0.1) {
      a = Math.atan2(mz, mx);
    }
    if (this.touchAim != null && (this.firingTouch || this.itemTouch)) a = this.touchAim;
    p.input.aim = a == null ? null : { a, d: this.aim ? Math.hypot(this.aim.x - p.x, this.aim.z - p.z) : undefined };
    p.input.paint = this.firingPointer || this.firingTouch;
    p.input.interact = this.keys.has('KeyF') || !!this.interactTouch || performance.now() < (this.interactUntil || 0);
    p.input.item = this.keys.has('KeyG') || !!this.itemTouch;
    p.sprint = this.keys.has('Shift') || this.sprintingTouch || this.sprintingPointer;
    return p.input;
  }
}
