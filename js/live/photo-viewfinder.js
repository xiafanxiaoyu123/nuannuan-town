import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { controls } from '../core/preferences.js';
import { PHOTO_FILTERS, LIGHT_LEVELS, PHOTO_FRAMING, photoTone } from '../shared/photo-framing.js';

const unit = n => Math.max(0, Math.min(1, n));

export function makeViewfinderGestures(settings, ownsStick, ui) {
  const pad = h('div', { class: 'photo-pad' });
  const slider = h('input', { type: 'range', min: 0, max: 100, value: 0, class: 'photo-zoom', 'aria-label': '镜头远近' });
  const self = () => settings.mode === 'selfie' && !settings.fixed;
  const level = () => self() ? (7 - settings.dist) / 5 : (62 - settings.fov) / 40;
  const sync = () => { slider.value = Math.round(unit(level()) * 100); };
  const tips = h('label', { class: 'photo-zoomwrap' }, h('span', {}, '近'), slider, h('span', {}, '远'));
  const points = new Map();
  let pinch = 0, warned = -Infinity;
  const distance = () => {
    const [a, b] = points.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const zoom = value => {
    if (!ownsStick) {
      if (Date.now() - warned > 3000) ui.toast('想拉远拉近，可以找莱拉买一根自拍杆。');
      warned = Date.now();
      return;
    }
    if (self()) settings.dist = 7 - unit(value) * 5;
    else settings.fov = 62 - unit(value) * 40;
    sync();
  };
  slider.addEventListener('input', () => zoom(slider.value / 100));
  pad.addEventListener('pointerdown', e => {
    if (points.size >= 2) return;
    pad.setPointerCapture(e.pointerId);
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size === 2) pinch = distance();
  });
  pad.addEventListener('pointermove', e => {
    const point = points.get(e.pointerId);
    if (!point) return;
    const dx = e.clientX - point.x, dy = e.clientY - point.y;
    point.x = e.clientX; point.y = e.clientY;
    if (points.size > 1) {
      const d = distance();
      if (Math.abs(d - pinch) > 4) { zoom(level() + (d - pinch) * .004); pinch = d; }
      return;
    }
    if (settings.fixed) return;
    const speed = controls().cameraSensitivity;
    settings.yaw -= dx * (self() ? .008 : .0048) * speed;
    settings.pitch = Math.max(self() ? -.25 : -.7, Math.min(self() ? 1 : .6, settings.pitch + dy * .006 * speed));
  });
  const up = e => { points.delete(e.pointerId); pinch = 0; };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, up);
  pad.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(level() + (e.deltaY > 0 ? -.06 : .06));
  }, { passive: false });
  return { pad, zoom: ownsStick ? tips : null, sync };
}

export function makePhotoTools(settings, button, refresh, onHide, preview) {
  const change = action => () => { action(); refresh(); };
  const toggle = (label, key, hook) => {
    const control = button('', label, change(() => { settings[key] = !settings[key]; }));
    control.setAttribute('data-photo-' + hook, '');
    return control;
  };
  const place = button('', '', change(() => { settings.framing = (settings.framing + 1) % PHOTO_FRAMING.length; }));
  place.setAttribute('data-photo-frame', '');
  place.title = '切换居中、左三分、右三分构图';
  const grid = toggle('九宫格', 'grid', 'grid');
  grid.title = '构图线不会印进照片';
  const filter = button('', '', change(() => { settings.filterIdx = (settings.filterIdx + 1) % PHOTO_FILTERS.length; }));
  filter.setAttribute('data-photo-filter', '');
  const light = button('', '', change(() => { settings.exposure = (settings.exposure + 1) % LIGHT_LEVELS.length; }));
  light.setAttribute('data-photo-light', '');
  const beauty = toggle('柔肤', 'beauty', 'beauty');
  const stamp = toggle('印信息卡', 'stamp', 'stamp');
  const border = toggle('明信片框', 'postcard', 'postcard');
  const hide = button('', '', change(() => { settings.hideNpcs = !settings.hideNpcs; onHide(); }));
  hide.setAttribute('data-photo-hide-npcs', '');
  const clean = button('', '看成片', preview);
  clean.setAttribute('data-photo-preview', '');
  clean.title = '暂时收起取景工具，轻触画面恢复';
  const reset = button('', '恢复原色', change(() => {
    Object.assign(settings, { exposure: 1, filterIdx: 0, beauty: false, stamp: false, postcard: false });
  }));
  reset.setAttribute('data-photo-reset', '');
  const panel = h('section', { class: 'photo-tuning', id: 'photo-tuning', hidden: 'hidden', 'aria-label': '调色和装饰' },
    h('div', { class: 'photo-extra-row' }, filter, light, beauty),
    h('div', { class: 'photo-extra-row' }, border, stamp),
    h('div', { class: 'photo-extra-row' }, hide, reset, clean),
    h('p', { class: 'photo-hint' }, '「看成片」可预览调色和装饰。轻触画面恢复工具。'));
  function sync(canvas) {
    const tone = photoTone(settings);
    place.textContent = '构图·' + PHOTO_FRAMING[settings.framing].name;
    filter.textContent = '滤镜·' + tone.name;
    light.textContent = '曝光·' + LIGHT_LEVELS[settings.exposure];
    hide.textContent = settings.hideNpcs ? '已藏路人' : '隐藏路人';
    for (const [btn, key] of [[beauty, 'beauty'], [stamp, 'stamp'], [border, 'postcard'], [grid, 'grid'], [hide, 'hideNpcs']]) {
      btn.setAttribute('aria-pressed', String(!!settings[key]));
    }
    canvas.style.filter = tone.css;
  }
  return { place, grid, panel, sync };
}

// 互斥面板共用一套展开、返回和焦点逻辑。关闭后手指可以继续拖动取景。
export function mountPhotoPanels(pairs) {
  function update(next) {
    for (const [button, panel] of pairs) {
      panel.hidden = panel !== next;
      button.setAttribute('aria-expanded', String(!panel.hidden));
      button.classList.toggle('on', !panel.hidden);
    }
  }
  for (const [button, panel] of pairs) {
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => update(panel.hidden ? panel : null));
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click', 'wheel']) {
      panel.addEventListener(type, e => e.stopPropagation());
    }
  }
  return () => {
    const open = pairs.find(([, panel]) => !panel.hidden);
    if (!open) return false;
    update(null);
    open[0].focus({ preventScroll: true });
    return true;
  };
}

export function photoControlKeys(e) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const row = e.target.closest('.photo-top, .photo-bar, .photo-pose-list, .photo-extra-row');
  if (!row) return;
  const buttons = block => [...block.querySelectorAll('button:not(:disabled)')];
  const active = buttons(row);
  const index = active.indexOf(e.target.closest('button'));
  if (index < 0) return;
  const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
  const step = (e.key === 'ArrowUp' || e.key === 'ArrowLeft') ? -1 : 1;
  let next;
  if (vertical) {
    const rows = [...row.parentElement.querySelectorAll('.photo-extra-row')].filter(r => buttons(r).length);
    if (!rows.includes(row)) return;
    const choices = buttons(rows[(rows.indexOf(row) + step + rows.length) % rows.length]);
    next = choices[Math.min(index, choices.length - 1)];
  } else next = active[(index + step + active.length) % active.length];
  e.preventDefault();
  audio.sfx('tab');
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
