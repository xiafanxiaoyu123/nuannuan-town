import { S, bus } from '../core/state.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { applyDecorVariant } from '../models/props.js';
import { PHOTO_THEMES, photoThemeId } from '../shared/save-compat.js';
import { FRAME_BORDERS, frameBorder, frameCoverShot } from '../shared/home-life-slices.js';
import { localGalleryScope } from './photo-local-gallery.js';
import { inspectPhoto } from './photo-album.js';

const themeOf = entry => PHOTO_THEMES.find(t => t.id === photoThemeId(entry.photo)) || PHOTO_THEMES[0];
const landscape = t => h('span', { class: 'hl-landscape', 'aria-hidden': 'true',
  style: { '--hill': t.hill, '--sky': t.sky, '--sun': t.sun } });

export function createFramePanel({ ui, town, life, saveLife, frames, canUse, bindHlKeyNav, capturePanelFocus, restorePanelFocus }) {
  function inspect(rec) {
    if (!canUse(rec)) return false;
    const { selected } = frames.inspect(rec);
    if (!selected) return false;
    const alt = '第 ' + selected.n + ' 张照片 · 本机缩略图';
    inspectPhoto(ui, { url: selected.dataUrl, label: alt }, alt);
    return true;
  }
  function show(rec) {
    const source = S, scope = localGalleryScope(), key = frames.keyFor(rec);
    if (!scope || !canUse(rec)) { ui.toast('回到自己的离线房间后，就可以布置画框了'); return false; }
    const body = bindHlKeyNav(h('div', { class: 'hl-panel hl-frame' }));
    const mine = () => (life().frame.by[key] ||= {
      theme: themeOf(rec.e).id, border: rec.e.frameBorder || 'none', title: '', cover: null, paint: '',
    });
    const current = () => source === S && scope === localGalleryScope() && key === frames.keyFor(rec) && canUse(rec);
    const close = () => { body.replaceChildren(); dialog.close(true); };
    const button = (contents, act, attrs = {}) => h('button', { class: 'btn alt sm', ...attrs, onclick: e => {
      if (!e.currentTarget.isConnected || dialog.veil._closed) return;
      if (!current()) { close(); return; }
      act();
    } }, contents);
    function refreshLook() {
      applyDecorVariant(rec.obj._furnitureShape?.model || rec.obj, rec.e);
      town.renderOptimizer?.invalidateDecor(); audio.sfx('tab');
      saveLife(); frames.update(); render();
    }
    function choose(snapshot, photo, theme) {
      if (!frames.set(rec, snapshot, photo)) {
        ui.toast('没有成功更换画面。请确认照片还在本机，或检查剩余空间。'); render(); return;
      }
      const slot = mine();
      slot.cover = photo?.n || null;
      if (theme) slot.theme = rec.e.photo = theme.id;
      refreshLook();
    }
    function toggleWall() {
      const frame = life().frame;
      const present = frame.wall.includes(key);
      mine();
      frame.wall = present ? frame.wall.filter(k => k !== key) : [key, ...frame.wall].slice(0, 3);
      saveLife(); audio.sfx('tab'); render();
    }
    function render() {
      const snap = capturePanelFocus(body), snapshot = frames.inspect(rec);
      const { selected, rows } = snapshot;
      const theme = themeOf(rec.e), frame = life().frame, border = frameBorder(rec.e.frameBorder);
      const header = selected ? frameCoverShot(selected.n)?.label : theme.name;
      const wall = frame.wall.slice(0, 3).map(k => frame.by[k]).filter(Boolean);
      const field = h('figure', { class: 'hl-print', 'data-frame-preview': selected?.n || 'landscape', 'data-border': border.id },
        selected ? h('img', { src: selected.dataUrl, alt: header }) : landscape(theme));
      const buttons = h('div', { class: 'hl-row' }, FRAME_BORDERS.map(b =>
        button(b.label, () => { mine().border = rec.e.frameBorder = b.id; refreshLook(); },
          { 'aria-pressed': String(border.id === b.id), class: 'btn sm ' + (border.id === b.id ? 'gold' : 'alt') })));
      const choices = h('div', { class: 'hl-row hl-film' }, rows.map(row =>
        button([h('img', { loading: 'lazy', src: row.dataUrl, alt: '' }), '#' + row.n], () => choose(snapshot, row),
          { class: 'hl-film-card', 'data-frame-shot': row.n, 'aria-pressed': String(selected?.n === row.n), 'aria-label': '挂上第 ' + row.n + ' 张照片' })));
      const action = selected || snapshot.bound || frame.by[key]?.cover ?
        button(selected ? '移除本机照片' : '清除旧编号', () => choose(snapshot, null), { 'data-frame-clear': '' }) : null;
      const pick = button('用最近一张照片', () => choose(snapshot, rows[0]),
        { class: 'btn gold sm', 'data-frame-latest': '', disabled: !rows.length });
      const presets = h('div', { class: 'hl-row hl-themes' }, PHOTO_THEMES.map(t =>
        button([landscape(t), t.name], () => choose(snapshot, null, t), {
          class: 'hl-theme', 'aria-pressed': String(!selected && t.id === theme.id), 'data-frame-theme': t.id,
        })));
      body.replaceChildren(
        h('div', { class: 'hl-frame-main' }, field,
          h('div', { class: 'hl-frame-options' }, h('h2', {}, header), buttons,
            h('div', { class: 'hl-row' }, pick, action),
            h('p', { class: 'hl-line' }, rows.length ? '小图只在本机这个位置展示。做客、联机或拍照时会换回风景。' :
              '还没有能挂上的本机小图。用相机拍一张，再来这里挑吧。'))),
        ...(rows.length ? [choices] : []), presets,
        h('div', { class: 'hl-row' }, button(frame.wall.includes(key) ? '移出画墙' : '加入画墙', toggleWall, { 'data-frame-wall': '' }),
          h('span', { class: 'hl-note' }, wall.length ? '画墙 · ' + wall.map(item =>
            frameCoverShot(item.cover)?.label || PHOTO_THEMES.find(t => t.id === item.theme)?.name || '风景').join(' / ') : '可以把三幅画记在一起。')));
      restorePanelFocus(body, snap);
      choices.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    render();
    const back = ui._pendingModalBack;
    if (back) ui._pendingModalBack = null;
    const off = [bus.on('photoPrivacyChanged', close), bus.on('localFramesChanged', close), bus.on('zoneChanged', close)];
    const dialog = ui.modal(body, { ribbon: '回忆画架', cls: 'live-modal hl-room-modal',
      onBack: back?.onBack, backLabel: back?.backLabel, onClose: () => off.forEach(unsubscribe => unsubscribe()) });
    return dialog;
  }
  return { show, inspect };
}
