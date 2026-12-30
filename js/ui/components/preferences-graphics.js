import { S, save } from '../../core/state.js';
import { app } from '../../core/app.js';
import { h } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { normalizeGraphicsSettings, effectiveFpsLimit } from '../../core/graphics-settings.js';
import { isMobileDevice } from '../../core/orient.js';
import { preferenceChoice, preferenceRange } from './preferences-fields.js';

const modes = { off: '关闭', native: '系统', fxaa: 'FXAA', msaa2: '2× MSAA', msaa4: '4× MSAA' };
const qualityNames = { high: '精致', mid: '均衡', low: '省电' };
const aaModes = [['auto', '自动'], ['off', '关闭'], ['fxaa', 'FXAA'], ['msaa2', '2×'], ['msaa4', '4×']];

export function graphicStatus() {
  const aa = modes[app.aa?.mode] || '自动';
  if (!app.aa?.fallback) return '抗锯齿 ' + aa;
  if (app.mobile && app.quality === 'low') return '省电模式暂停抗锯齿';
  return '抗锯齿实际为' + aa + '（自动调整）';
}

export function graphicChoice(ui, key, attr, after, hint = '', brief = false) {
  const mobile = isMobileDevice(), limits = [['auto', '自动'], [30, '30'], [60, '60'], [90, '90'], [120, '120']];
  if (!mobile) limits.push(['unlimited', '无限制']);
  const rows = {
    quality: ['画面', Object.entries(qualityNames)],
    antiAlias: ['抗锯齿', aaModes],
    showFps: [brief ? '帧率' : '实时帧率显示', [[true, brief ? '显示 FPS' : '显示'], [false, '隐藏']]],
    renderScale: ['渲染清晰度', [[.75, '75%'], [1, '100%'], [1.25, '125%'], [1.5, '150%']]],
    fpsLimit: ['帧率上限', limits],
    adaptiveQuality: ['掉帧保护', [[true, '开启'], [false, '关闭']]],
  };
  const current = () => key === 'quality' ? app.quality : key === 'fpsLimit'
    ? effectiveFpsLimit(S.settings, mobile) : normalizeGraphicsSettings(S.settings)[key];
  const apply = id => {
    S.settings[key] = id;
    if (key === 'quality') S.settings.qualityExplicit = true;
    if (key === 'showFps') ui.syncFpsVisibility?.();
    else app.applyQuality();
    save();
    after();
  };
  return preferenceChoice(...rows[key], current, apply, attr, hint);
}

function volume(key, title, normal) {
  const read = () => Number.isFinite(S.settings[key]) ? Math.round(S.settings[key] * 100) : normal;
  const change = value => {
    audio.init();
    S.settings[key] = value / 100;
    audio.setVolumes(S.settings.music, S.settings.sfx);
    save();
  };
  return preferenceRange({ key, title, bounds: [0, 100, 1, normal], read,
    format: n => n + '%', change, attr: 'data-volume', finish: () => { if (key === 'sfx') audio.sfx('tab'); } }).row;
}

export function quickPreferences(ui) {
  const actual = h('p', { class: 'settings-aa-note fine', 'aria-live': 'polite', 'data-quick-actual': '' });
  const render = () => {
    const limit = app.fpsCap === 0 ? '跟随屏幕刷新' : '上限 ' + (app.fpsCap ?? 60) + ' 帧';
    actual.textContent = graphicStatus() + ' · ' + limit;
  };
  render();
  return h('section', { class: 'pref-scroll settings-quick', 'aria-label': '声音与画面' },
    h('div', { class: 'settings-audio' }, volume('music', '背景音乐', 60), volume('sfx', '音效', 80)),
    graphicChoice(ui, 'quality', 'data-quality', render).row,
    graphicChoice(ui, 'antiAlias', 'data-aa-quick', render).row,
    graphicChoice(ui, 'showFps', 'data-show-fps-quick', render, '', true).row,
    actual);
}

export function renderTelemetry(card) {
  const live = Number.isFinite(app.fpsAvg) && app.fpsAvg > 0 ? Math.round(app.fpsAvg) : '—';
  const fps = (app.fpsCap ?? 60) === 0 ? '无限制（跟随屏幕刷新）' : (app.fpsCap ?? 60) + ' 帧';
  const canvas = app.renderer?.domElement;
  const pixels = canvas?.width && canvas?.height ? canvas.width + ' × ' + canvas.height : '准备中';
  const limit = app.perf?.dynFps ? '小镇静止或打开菜单时可降到 30 帧。' : '实际帧率由画面与设备决定。';
  const protection = app.autoNoShadow ? '掉帧保护已临时关闭阴影。' : '';
  const fields = [live + ' FPS', qualityNames[app.quality] || '自动', pixels + ' 像素', '上限 ' + fps,
    graphicStatus(), limit + protection];
  const stamp = fields.join('|');
  if (card.dataset.current === stamp) return;
  card.dataset.current = stamp;
  card.replaceChildren(h('div', {}, h('strong', {}, fields[0]), h('span', {}, fields[1])),
    h('p', {}, fields[2]), h('p', {}, fields[3]), h('p', {}, fields[4]), h('small', {}, fields[5]));
}
