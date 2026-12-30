// 日夜交替才应用一次入夜方案。手动开关保持到下一次交替，不按易变的家具创建顺序恢复灯。
import { S } from '../core/state.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { DECO } from '../data.js';
import { inSharedRoom } from './photo-local-gallery.js';
import * as HL from '../shared/home-life-slices.js';

export function createHomeLighting(ctx) {
  const { town, ui, life, saveLife, records, spatial, LAMPS, rituals, canUse, bindHlKeyNav, capturePanelFocus, restorePanelFocus } = ctx;
  const { currentDecor, owner, placeKey, updateLamp, lampDim } = spatial;
  const lights = () => [...records.values()].filter(r => LAMPS.has(r.rec.e.id));
  let previous = null;

  function tick() {
    const profile = S.live?.homeLife?.light;
    if (!profile?.night || !profile.scene?.ids?.length) { previous = null; return; }
    if (!town.active || town.photoOn || inSharedRoom() || currentDecor()?.active || globalThis.__nuannuanDecorTransaction) return;
    const night = town.night >= .5;
    if (previous?.scene === profile.scene && previous.night === night && previous.source === S) return;
    previous = { scene: profile.scene, source: S, night };
    let changed = false;
    for (const { rec } of lights()) {
      if (!profile.scene.ids.includes(placeKey(rec)) || (rec.e.lightOn !== false) === night) continue;
      rec.e.lightOn = night; updateLamp(records.get(rec)); changed = true;
    }
    if (changed) { town.renderOptimizer?.invalidateDecor(); saveLife(); }
  }

  function show(rec) {
    const body = bindHlKeyNav(h('div', { class: 'hl-panel hl-lights' }));
    const profile = life().light, source = S, key = placeKey(rec);
    const here = () => lights().map(row => row.rec).filter(other => owner(other) === currentDecor());
    const button = (label, action, attrs = {}) => h('button', { class: 'btn alt sm', ...attrs, onclick: e => {
      if (!e.currentTarget.isConnected || dialog.veil._closed) return;
      if (S !== source || !canUse(rec) || key !== placeKey(rec)) { dialog.close(true); return; }
      action(); audio.sfx('tab'); saveLife(); render();
    } }, label);
    function remember() {
      const group = [rec, ...here().filter(other => other !== rec)].slice(0, 24);
      profile.scene = HL.lightScenePayload(group.map(lamp => ({ id: placeKey(lamp), on: lamp.e.lightOn !== false, dim: lampDim(lamp) })));
      tick();
    }
    function light(row, dim) {
      profile.dim[placeKey(row)] = dim;
      updateLamp(records.get(row)); town.renderOptimizer?.invalidateDecor();
    }
    function preset(id) {
      profile.preset = id;
      for (const row of here()) light(row, id === 'tea' ? 'warm' : 'cool');
    }
    function schedule() {
      profile.night = !profile.night;
      if (profile.night && !profile.scene?.ids?.includes(key)) remember();
      tick();
    }
    function render() {
      const snap = capturePanelFocus(body);
      const on = rec.e.lightOn !== false, id = rec.e.id;
      const picked = profile.scene?.ids || [], count = here().filter(row => picked.includes(placeKey(row))).length;
      const detail = !count ? '保存这间屋子的灯位，最多 24 盏。旧方案或搬家后请重新保存。' :
        `这个房间已记住 ${count} 盏灯。${profile.night ? '天黑点亮，天亮熄灭。手动开关会保持到下次日夜交替。' : '灯光由你手动控制。'}`;
      body.replaceChildren(
        h('div', { class: 'hl-row' }, h('h2', {}, DECO[id].name),
          h('span', { class: 'hl-note' }, `${HL.lampKind(id).label} · ${on ? '正在亮着' : '现在是关的'}`)),
        h('div', { class: 'hl-row' }, h('b', {}, '这盏灯'), HL.lampDims().map(d => button(d.label, () => light(rec, d.id),
          { 'aria-pressed': String(lampDim(rec) === d.id), class: 'btn sm ' + (lampDim(rec) === d.id ? 'gold' : 'alt') }))),
        h('p', { class: 'hl-line' }, HL.lightPreview(on, lampDim(rec)) + ' · ' + HL.lightRangeNote(id)),
        h('div', { class: 'hl-row' }, h('b', {}, '整个房间'), HL.lightPresets().map(p =>
          button(p.id === 'tea' ? '茶会暖光' : '拍照冷光', () => preset(p.id), { 'data-light-preset': p.id }))),
        h('div', { class: 'hl-row' },
          button('保存当前照明', remember, { 'data-light-save': '' }),
          button(profile.night ? '夜间自动：开' : '夜间自动：关', schedule, {
            class: 'btn sm ' + (profile.night ? 'gold' : 'alt'), 'aria-pressed': String(profile.night), 'data-light-auto': '',
          })),
        h('p', { class: 'hl-line', role: 'status' }, detail),
        rituals.guide(rec, render, () => dialog.close(true)));
      restorePanelFocus(body, snap);
    }
    render();
    const back = ui._pendingModalBack;
    if (back) ui._pendingModalBack = null;
    const dialog = ui.modal(body, { ribbon: '照明', cls: 'live-modal hl-room-modal', onBack: back?.onBack, backLabel: back?.backLabel });
    return dialog;
  }
  return { show, tick };
}
