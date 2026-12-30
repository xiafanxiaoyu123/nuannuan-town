// 操作与显示、画面与性能。偏好直接读写现有设置，预览读取 HUD 已应用的实际值。
import { S, save, bus } from '../core/state.js';
import { h } from '../core/util.js';
import { app } from '../core/app.js';
import { feel } from '../core/kernel.js';
import { controls, CONTROL_RANGES, noticeSeconds, privateAlerts, changePrivateAlerts } from '../core/preferences.js';
import { performanceLog } from '../core/performance-log.js';
import { frameSceneName } from '../shared/frame-samples.js';
import { isMobileDevice } from '../core/orient.js';
import { diagnosticsPanel } from '../devtools/panel.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { preferenceChoice, preferenceRange, preferenceDefaults } from './components/preferences-fields.js';
import { graphicChoice, renderTelemetry } from './components/preferences-graphics.js';

const pixels = v => v + ' px', percent = v => Math.round(v * 100) + '%';
const fields = [
  ['joySize', '摇杆大小', pixels], ['joyEdge', '距侧边', pixels], ['joyBottom', '距底边', pixels],
  ['cameraSensitivity', '镜头灵敏度', v => v.toFixed(1) + '×'],
  ['textScale', '阅读字号', percent], ['buttonScale', '按钮大小', percent],
];

function controlsPreview(ui) {
  const frame = h('div', { class: 'pref-screen', 'aria-hidden': 'true' },
    h('div', { class: 'pref-controller' }), h('span', { class: 'pref-action' }, '互动'));
  const dimensions = h('p', { class: 'fine', 'data-control-actual': '' });
  const instruction = h('small');
  const card = h('section', { class: 'prefs-preview' }, frame, dimensions, instruction);
  function render() {
    const c = controls(), style = ui.root.style;
    const px = (key, fallback) => parseFloat(style.getPropertyValue('--joy-' + key)) || fallback;
    const size = px('size', c.joySize), edge = px('edge', c.joyEdge), bottom = px('bottom', c.joyBottom);
    frame.dataset.side = c.moveSide;
    frame.style.aspectRatio = innerWidth + ' / ' + innerHeight;
    frame.style.setProperty('--pad-size', size / innerWidth * 100 + '%');
    frame.style.setProperty('--pad-edge', edge / innerWidth * 100 + '%');
    frame.style.setProperty('--pad-bottom', bottom / innerHeight * 100 + '%');
    const clipped = size < c.joySize || edge < c.joyEdge || bottom < c.joyBottom;
    dimensions.textContent = (clipped ? '已适配屏幕' : '实际尺寸') + ' · ' + Math.round(size) + ' px'
      + ' · 侧 ' + Math.round(edge) + ' · 底 ' + Math.round(bottom);
    instruction.textContent = c.moveSide === 'free' ? '在左侧空白处按下，摇杆会移到指尖。'
      : (c.moveSide === 'right' ? '右手移动，左手互动。' : '左手移动，右手互动。') + '触屏时显示摇杆。';
  }
  return { card, render };
}

function preferencesOptions(ui, opts) {
  if (opts.onBack || !ui._pendingModalBack) return opts;
  const back = ui._pendingModalBack;
  ui._pendingModalBack = null;
  return { ...opts, ...back };
}

export function controlsPanel(ui, opts = {}) {
  opts = preferencesOptions(ui, opts);
  const preview = controlsPreview(ui);
  function refresh() {
    ui.applyControls();
    bus.emit('controlsChanged');
    save();
    preview.render();
  }
  function apply(key, value) {
    reset.forget();
    S.settings[key] = value;
    refresh();
  }
  const side = preferenceChoice('操作习惯', [['left', '左手移动'], ['right', '右手移动'], ['free', '自由位置']],
    () => controls().moveSide, id => apply('moveSide', id), 'data-move-side');
  const haptics = preferenceChoice('按键震动', [['on', '开'], ['off', '关']],
    () => S.settings.haptics === false ? 'off' : 'on', id => apply('haptics', id === 'on'), 'data-haptics');
  const notices = preferenceChoice('提示停留', [[0, '默认'], [5, '5 秒'], [10, '10 秒']],
    noticeSeconds, value => apply('noticeSeconds', value), 'data-notice-seconds',
    '延长短提示的阅读时间，不改变游戏计时。');
  const privacy = preferenceChoice('私聊提醒 · 本机', [['preview', '预览'], ['hidden', '隐藏'], ['silent', '静默']],
    privateAlerts, value => {
      reset.forget();
      const saved = changePrivateAlerts(value);
      ui.refreshPrivateAlerts?.();
      if (!saved) ui.toast('本机无法保存，私聊提醒设置仅本次有效。', { kind: 'warn' });
    }, 'data-private-alerts',
    '隐藏会收起列表和弹窗里的消息内容。静默只留未读标记。房间聊天不受影响。');
  const aa = graphicChoice(ui, 'antiAlias', 'data-display-aa', preview.render, '与画面设置同步。恢复默认操作会保留这项。');
  const ranges = fields.map(([key, title, format]) => preferenceRange({
    key, title, format, bounds: CONTROL_RANGES[key], read: () => controls()[key], change: value => apply(key, value),
    finish: el => feel.cue('ui_tick', { el, sfx: '' }),
  }));
  const reset = preferenceDefaults('恢复默认操作', 'data-reset-controls', ['moveSide', 'haptics', 'noticeSeconds', ...fields.map(f => f[0])], () => {
    refresh();
    for (const field of [side, haptics, notices, ...ranges]) field.render();
  });
  const body = h('div', { class: 'settings controls-settings' },
    h('div', { class: 'prefs-head' }, h('h2', {}, '操作与显示'), h('small', {}, '滑动或按方向键调整'), reset.button),
    h('div', { class: 'prefs-layout' },
      h('aside', { class: 'pref-scroll pref-live' }, preview.card, side.row, haptics.row, notices.row, privacy.row,
        h('p', { class: 'fine' }, '震动需设备支持。按键移动用 W A S D，按 E 与身边的人或物互动。')),
      h('section', { class: 'pref-scroll pref-controls', 'aria-label': '操作数值' },
        h('div', { class: 'pref-ranges' }, ranges.map(item => item.row)),
        h('p', { class: 'pref-example' }, '阅读示例 · 沿着小路，去看看花园吧。'),
        h('p', { class: 'fine' }, '阅读字号影响剧情和说明文字。按钮大小影响支持缩放的操作按钮。'), aa.row)));
  preview.render();
  window.addEventListener('resize', preview.render);
  return ui.modal(body, { ribbon: '按你的习惯', cls: 'live-modal preferences-modal', onBack: opts.onBack,
    backLabel: opts.backLabel, onClose: () => window.removeEventListener('resize', preview.render) });
}

function downloadReport() {
  if (!performanceLog.last) return;
  const text = JSON.stringify(performanceLog.last, null, 2);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = h('a', { href: url, download: '暖暖小镇-性能记录-' + Date.now() + '.json' });
  document.body.append(link);
  link.click();
  setTimeout(() => { link.remove(); URL.revokeObjectURL(url); }, 1000);
}

function sceneTimings(report) {
  const rows = report?.summary.scenes;
  if (!rows?.length) return null;
  const groups = rows.map(row => {
    const scene = frameSceneName(row.scene) + (row.context === 'menu' ? ' · 菜单' : ' · 游玩');
    const cap = row.activeFrameLimit === 'unlimited' ? '不限帧' : '上限 ' + row.activeFrameLimit;
    const quality = { high: '精致', mid: '均衡', low: '省电' }[row.quality];
    return h('li', {},
      h('strong', {}, [scene, quality, cap].filter(Boolean).join(' · ')),
      h('span', {}, `${row.frames} 帧中 ${row.slowFrames} 帧超过 50 毫秒（${row.slowFramePct}%）`),
      h('span', {}, `最长 ${row.longestFrameMs} 毫秒，出现在第 ${row.worstAtSeconds} 秒`));
  });
  return h('details', { class: 'pref-scene-timings', 'data-scene-timings': '' },
    h('summary', {}, '分场景查看 · ' + rows.length + ' 组'),
    h('p', { class: 'fine' }, '按最长帧排序。菜单和静止时可能限帧，建议用相同画质和路线比较。'),
    h('ul', {}, ...groups));
}

function recordPanel(ui) {
  const status = h('p', { class: 'fine', 'aria-live': 'polite' });
  const scenes = h('div', { hidden: true });
  let shownReport = null;
  const actions = h('div', { class: 'pref-record-actions', onkeydown: navigateButtonGrid });
  const text = h('textarea', { class: 'pref-report-text', hidden: true, readOnly: true,
    'aria-label': '性能记录文本', 'data-performance-text': '' });
  function start(seconds) {
    text.hidden = true;
    performanceLog.start(seconds);
    render();
    ui.toast('记录已开始，可以关闭面板继续玩。');
  }
  function hide() {
    if (text.hidden) return false;
    text.hidden = true;
    const target = actions.querySelector('[data-show-performance]');
    target.setAttribute('aria-expanded', 'false');
    target.focus();
    return true;
  }
  function show(e) {
    if (hide() || !performanceLog.last) return;
    text.value = JSON.stringify(performanceLog.last, null, 2);
    text.hidden = false;
    e.currentTarget.setAttribute('aria-expanded', 'true');
    text.focus();
    text.select();
  }
  function render() {
    const active = performanceLog.active, report = performanceLog.last;
    const summary = active ? `已记录 ${Math.floor(active.visibleSeconds)} 秒有效画面。可关闭面板继续玩。`
      : !report ? '记录游玩时的帧率和分辨率，关闭面板后仍会继续记录。'
      : !report.summary.frames ? '这次没有采到画面。请重新开始记录，再回到小镇走一走。'
      : `${report.visibleSeconds} 秒，平均 ${report.summary.averageFps} 帧/秒。超过 50 毫秒的帧占 ${report.summary.slowFramePct}%。`;
    if (status.textContent !== summary) status.textContent = summary;
    if (actions.dataset.active === String(!!active) && shownReport === report) return;
    shownReport = report;
    if (!text.hidden && report) text.value = JSON.stringify(report, null, 2);
    const detail = !active && sceneTimings(report);
    scenes.hidden = !detail;
    scenes.replaceChildren(...(detail ? [detail] : []));
    const focused = actions.contains(document.activeElement);
    actions.dataset.active = String(!!active);
    actions.replaceChildren();
    if (active) actions.append(h('button', { class: 'btn sm', 'data-stop-performance': '', onclick: click(() => { performanceLog.stop(); render(); }) }, '结束记录'));
    else actions.append(...[60, 300].map(seconds => h('button', { class: 'btn sm', 'data-record-seconds': seconds,
      onclick: click(() => start(seconds)) }, '记录 ' + seconds / 60 + ' 分钟')));
    actions.append(
      h('button', { class: 'btn alt sm', disabled: !report, 'data-export-performance': '', onclick: click(downloadReport) }, active && report ? '导出上次记录' : '导出性能记录'),
      h('button', { class: 'btn alt sm', disabled: !report, 'data-show-performance': '', 'aria-expanded': String(!text.hidden),
        onclick: click(show) }, active && report ? '显示上次文本' : '显示记录文本'));
    if (focused) actions.querySelector('button:not(:disabled)')?.focus();
  }
  const card = h('section', { class: 'performance-card' }, h('h3', {}, '本机运行记录'), status, scenes, actions, text,
    h('p', { class: 'fine' }, '仅留在本页，不自动上传。后台不计帧率，报告不含存档、照片或设备温度。'));
  return { card, render, hide };
}

export function performancePanel(ui, opts = {}) {
  opts = preferencesOptions(ui, opts);
  const current = h('section', { class: 'graphics-current', 'data-graphics-current': '', 'aria-label': '当前画面' });
  const record = recordPanel(ui);
  const refresh = () => { renderTelemetry(current); record.render(); };
  const change = () => { reset.forget(); refresh(); };
  const capNote = '自动按画质限 30 或 60 帧。90 / 120 帧需要高刷新率屏幕与系统支持，耗电可能增加。'
    + (isMobileDevice() ? '' : '无限制仍受垂直同步影响。');
  const rows = [
    ['fpsLimit', 'data-fps-limit', capNote],
    ['showFps', 'data-show-fps', '在小镇左上角显示 FPS，也可按 F3 切换。'],
    ['renderScale', 'data-render-scale', '100% 跟随当前画质。调高会增加绘制像素，不改变字号。'],
    ['antiAlias', 'data-anti-alias', 'FXAA 更柔和，2× / 4× 让边缘清晰。设备受限时会自动调整。'],
    ['adaptiveQuality', 'data-adaptive-quality', '持续掉帧时暂降清晰度或阴影。自动帧率还可降低上限，不影响游戏计时。'],
  ];
  const groups = rows.map(([key, attr, hint]) => graphicChoice(ui, key, attr, change, hint));
  const reset = preferenceDefaults('恢复默认画面选项', 'data-reset-graphics', rows.map(row => row[0]), () => {
    save();
    app.applyQuality();
    ui.syncFpsVisibility?.();
    groups.forEach(group => group.render());
    refresh();
  });
  const diagnostics = h('button', { class: 'btn alt sm pref-diag-btn', 'data-settings-open': 'diagnostics', onclick: click(() => {
    modal.close(true);
    diagnosticsPanel(ui, { onBack: () => performancePanel(ui, { ...opts, focusDiagnostics: true }), backLabel: '画面与性能' });
  }) }, '运行诊断（只读）');
  const body = h('div', { class: 'settings performance-settings' },
    h('div', { class: 'prefs-head' }, h('h2', {}, '画面与性能'), h('small', {}, '重置保留画质档位'), reset.button),
    h('div', { class: 'prefs-layout' },
      h('aside', { class: 'pref-scroll pref-live' }, current, diagnostics, record.card),
      h('section', { class: 'pref-scroll pref-advanced', 'aria-label': '画面选项' }, groups.map(group => group.row))));
  refresh();
  const timer = setInterval(refresh, 1000);
  const modal = ui.modal(body, { ribbon: '画面设置', cls: 'live-modal preferences-modal', onBack: opts.onBack,
    backLabel: opts.backLabel, onEscape: record.hide, onClose: () => clearInterval(timer) });
  if (opts.focusDiagnostics) diagnostics.focus();
  return modal;
}
