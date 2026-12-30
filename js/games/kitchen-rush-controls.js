import { h } from '../core/util.js';
import { svg } from '../ui/components/svg.js';
import { ui } from '../ui/ui.js';
import { KR_INGREDIENTS } from '../shared/kitchen-rush-levels.js';
import { facingTile, reverseBelts } from '../shared/kitchen-rush-core.js';
import { kitchenPickLabel, kitchenPickHelp } from '../shared/kitchen-rush-hints.js';
import { stopKitchenStep } from '../shared/kitchen-rush-routing.js';

const ACT_ICONS = { 灭火: 'flame', 切菜: 'knife', 精修: 'sparkles', 洗碗: 'bubbles', 抛投: 'up' };
const icEl = name => { const el = svg(name, 'i-svg'); el?.setAttribute('aria-hidden', 'true'); return el; };
const neutral = () => ({ mx: 0, mz: 0, act: false, pick: false, dash: false });
const current = (g, pad) => g.k.chefs[g.coop ? pad.index : g.k.active];

function kitchenAction(t, hd) {
  if (hd?.t === 'ext') return '灭火';
  if (t?.kind === 'board' && ((t.item?.t === 'ing' && !t.item.chopped && KR_INGREDIENTS[t.item.id].chop) || (!t.item && hd?.t === 'ing' && !hd.chopped && KR_INGREDIENTS[hd.id].chop))) return '切菜';
  if (t?.kind === 'board' && t.item?.t === 'plate' && !t.item.dirty && t.item.items.length > 0 && !t.item.garnished) return '精修';
  if (t?.kind === 'sink' && t.dirty > 0) return '洗碗';
  if (hd?.t === 'ing' || (hd?.t === 'plate' && !hd.dirty && !hd.items.length)) return '抛投';
  return '操作';
}

function syncButtons(pad, chef, t) {
  const hd = chef.hold;
  const act = kitchenAction(t, hd);
  const pick = kitchenPickLabel(hd, t);
  if (pad.pickBtn._t !== pick) {
    pad.pickBtn._t = pick;
    const help = kitchenPickHelp(pick);
    pad.pickBtn.setAttribute('aria-label', help ? pick + '。' + help : pick);
    if (pad.pickBtnLbl) pad.pickBtnLbl.textContent = pick;
  }
  if (pad.actBtn._t !== act) {
    pad.actBtn._t = act;
    if (pad.actBtnLbl) pad.actBtnLbl.textContent = act;
    const nextIc = ACT_ICONS[act] || 'knife';
    if (pad.actBtn._ic !== nextIc) {
      const el = icEl(nextIc);
      if (el && pad.actBtn.firstChild !== pad.actBtnLbl) pad.actBtn.replaceChild(el, pad.actBtn.firstChild);
      pad.actBtn._ic = nextIc;
    }
    pad.actBtn.classList.toggle('ready', act !== '操作');
  }
}

function makePad(g, index) {
  const button = (name, icon, label) => h('button', {
    type: 'button', class: 'kr-btn kr-' + name, 'data-kr-btn': name, 'data-kr-act': name,
  }, icEl(icon), h('b', {}, label));
  const stickBase = h('i', { class: 'kr-stick', 'aria-hidden': 'true' }, h('b'));
  const stickZone = h('div', { class: 'kr-stickzone', 'data-kr-act': 'move', 'aria-hidden': 'true' }, stickBase);
  const pickBtn = button('pick', 'hand', '拿/放'), actBtn = button('act', 'knife', '操作');
  const dashBtn = button('dash', 'bolt', '冲刺');
  const swapBtn = !index && button('swap', 'users', '换人');
  const beltBtn = !index && button('belt', 'reroll', '换向');
  if (beltBtn) beltBtn.hidden = !g.level.mech.includes('belt');
  const wrap = h('div', {
    class: 'kr-seat', 'data-kr-pad': String(index + 1), role: 'group', 'aria-label': (index + 1) + 'P 操作',
  }, stickZone, h('div', { class: 'kr-btns' }, beltBtn, swapBtn, dashBtn, actBtn, pickBtn));
  return {
    index, wrap, touch: neutral(), stickBase, stickZone, pickBtn, actBtn, dashBtn, swapBtn, beltBtn,
    pickBtnLbl: pickBtn.lastChild, actBtnLbl: actBtn.lastChild,
  };
}

function setStick(pad, dx, dy, radius = 48) {
  const len = Math.hypot(dx, dy), strength = Math.min(1, len / radius);
  const ratio = strength < .12 ? 0 : strength / len;
  const mx = pad.touch.mx = dx * ratio, mz = pad.touch.mz = dy * ratio;
  pad.stickBase.firstChild.style.transform = `translate(${mx * radius * .46}px,${mz * radius * .46}px)`;
}

function aim(f, e) {
  setStick(f.pad, e.clientX - f.x, e.clientY - f.y, f.radius);
}

function begin(g, f, e) {
  const { pad, target, act } = f, c = current(g, pad);
  if (act === 'move') {
    const r = pad.stickBase.getBoundingClientRect();
    f.radius = Math.max(24, r.width / 2);
    f.x = r.left + r.width / 2; f.y = r.top + r.height / 2;
    if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > f.radius * 1.05) {
      f.x = e.clientX; f.y = e.clientY;
    }
    pad.stickBase.classList.add('on', 'held');
    return aim(f, e);
  }
  target.classList.add('on');
  if (act === 'belt') return reverseBelts(g.k);
  if (act === 'swap') return g.doSwitch();
  if (act === 'act' && kitchenAction(facingTile(g.k, c), c.hold) === '抛投') {
    g.press[pad.index ? 'p2Throw' : 'p1Throw'] = true;
    return;
  }
  pad.touch[act] = true;
}

// 每根手指只拥有本侧的一个动作。手指越过中线、移出按钮或被系统取消都不影响另一位厨师。
function bindPads(g) {
  const fingers = new Map(), root = g.touchPad, sig = { signal: g.abort.signal };
  const release = id => {
    const f = fingers.get(id);
    if (!f) return;
    fingers.delete(id);
    if (f.act === 'move') {
      f.pad.stickBase.classList.remove('on', 'held');
      setStick(f.pad, 0, 0);
    } else {
      f.target.classList.remove('on');
      if (f.act === 'act') f.pad.touch.act = false;
    }
    if (f.target.hasPointerCapture?.(id)) f.target.releasePointerCapture(id);
  };
  const down = e => {
    if (!g.playing || ui.modals || e.button > 0 || fingers.has(e.pointerId)) return;
    const target = e.target?.closest?.('[data-kr-act]');
    const pad = g.pads.find(p => p.wrap.contains(target));
    if (!pad || pad.wrap.hidden || target.hidden || target.disabled) return;
    const act = target.dataset.krAct;
    e.preventDefault();
    for (const f of fingers.values()) if (f.pad === pad && f.act === act) return;
    const f = { pad, act, target };
    fingers.set(e.pointerId, f);
    try { target.setPointerCapture?.(e.pointerId); } catch { /* 合成事件或早已离屏的手指仍由窗口收尾。 */ }
    begin(g, f, e);
  };
  const end = e => release(e.pointerId);
  root.addEventListener('pointerdown', down, sig);
  root.addEventListener('lostpointercapture', end, sig);
  window.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId);
    if (f?.act === 'move') aim(f, e);
  }, { ...sig, passive: true });
  window.addEventListener('pointerup', end, sig);
  window.addEventListener('pointercancel', end, sig);
  root.addEventListener('contextmenu', e => e.preventDefault(), sig);
  document.addEventListener('visibilitychange', () => { if (document.hidden) g.clearInput(); }, sig);
  g._releaseTouchAll = () => { for (const id of fingers.keys()) release(id); };
  g.abort.signal.addEventListener('abort', g._releaseTouchAll, { once: true });
}

export function createKitchenPads(g) {
  g.pads = [makePad(g, 0), makePad(g, 1)];
  const { index, wrap, ...primary } = g.pads[0];
  Object.assign(g, primary);
  g.touch2 = g.pads[1].touch;
  g.touchPad = h('div', { class: 'kr-touchpad' }, wrap, g.pads[1].wrap);
  bindPads(g);
}

export function syncKitchenPads(g) {
  if (!g.touchMode) return;
  for (const pad of g.pads) {
    if (pad.wrap.hidden) continue;
    const chef = current(g, pad);
    syncButtons(pad, chef, facingTile(g.k, chef));
  }
}

export function clearKitchenInputs(g) {
  g.keys = {};
  for (const key of Object.keys(g.press)) g.press[key] = false;
  g._releaseTouchAll?.();
  for (const pad of g.pads || []) Object.assign(pad.touch, neutral());
  g.k.chefs.forEach(stopKitchenStep);
}

export function kitchenInputs(g) {
  const k = g.keys;
  const axis = (neg, pos) => Number(!!k[pos]) - Number(!!k[neg]);
  const arrowX = axis('ArrowLeft', 'ArrowRight'), arrowY = axis('ArrowUp', 'ArrowDown');
  const result = g.pads.map(({ touch }, i) => {
    const prefix = i ? 'p2' : 'p1';
    const input = {
      mx: touch.mx + (i ? 0 : axis('KeyA', 'KeyD')) + (i || !g.coop ? arrowX : 0),
      mz: touch.mz + (i ? 0 : axis('KeyW', 'KeyS')) + (i || !g.coop ? arrowY : 0),
      pick: touch.pick || g.press[prefix + 'Pick'],
      dash: touch.dash || g.press[prefix + 'Dash'],
      throw: !!g.press[prefix + 'Throw'],
      act: touch.act || (!i && (!!k.KeyE || !!k.KeyF)) || ((i || !g.coop) && (!!k.ShiftRight || !!k.Slash)),
    };
    touch.pick = touch.dash = false;
    g.press[prefix + 'Pick'] = g.press[prefix + 'Dash'] = g.press[prefix + 'Throw'] = false;
    return input;
  });
  return result;
}
