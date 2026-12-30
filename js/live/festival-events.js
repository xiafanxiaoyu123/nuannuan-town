// 四季小聚的统一入口。玩法仅持有临时状态，纪念沿用当天的一次参与记录。
import { S, bus } from '../core/state.js';
import { gameDayKey } from '../core/gametime.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { festivalAt } from './effects.js';
import { finishFestival, festivalAlbum, festivalKeep, festivalCompleted } from './festival-memory.js';
import { app } from '../core/app.js';
import { FESTIVAL_GAMES, FESTIVAL_ACTIVITIES } from './festival-guide.js';
import { createFestivalStage } from './festival-stage3d.js';
import { festivalHud, HUD_CSS } from './festival-hud.js';
import { playFestivalDrum } from './festival-drums.js';
import { snowDrag } from './festival-snow-drag.js';
export { FESTIVAL_ACTIVITIES } from './festival-guide.js';
export { FLOWER_PATTERN } from './festival-spring.js';
export { BASKET_WEIGHTS } from './festival-harvest.js';

export function activityState(kind, seed = 0) { return FESTIVAL_GAMES[kind]?.create(seed) || null; }
export function activityStep(state, action) { return !!FESTIVAL_GAMES[state?.kind]?.step(state, action); }
export { finishFestival, festivalAlbum, festivalKeep, festivalCompleted };
function style() {
  if (document.getElementById('festival-activity-style')) return;
  document.head.append(h('style', { id: 'festival-activity-style' }, `
    .modal.festival-modal{width:min(620px,calc(100vw - 28px));max-height:calc(100dvh - 32px);overflow:visible;box-sizing:border-box}
    .festival-activity{padding:24px 18px 18px;color:var(--n-ink,#912d58);max-height:calc(100dvh - 90px);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;overflow-wrap:anywhere}
    .festival-activity h2{margin:0 0 7px;font-size:23px}.festival-activity p{line-height:1.65;margin:9px 0}.festival-activity button{min-height:44px;touch-action:manipulation;white-space:normal;max-width:100%}
    .festival-activity .btn{min-height:44px}
    .fa-heading{display:flex;align-items:center;gap:10px;justify-content:space-between}.fa-heading .btn{flex-shrink:0;font-size:12px;padding:7px 11px}.fa-kicker{font-size:11px;letter-spacing:2px;color:var(--n-ink-2,#a34870);display:block;margin-bottom:7px}
    .fa-intro{overflow:auto;overscroll-behavior:contain;min-width:0;min-height:0;line-height:1.55;font-size:max(13px,.92rem);padding:.4rem .8rem;color:#67463e}
    .fa-intro h2{padding-right:48px}
    .fa-intro ol{padding:.55rem .8rem .55rem 2.25rem;line-height:1.65;background:#faf0de;border-radius:.8rem;color:#724940}
    .fa-intro li::marker{font-weight:bold;color:#946041}
    .fa-intro li+li{margin-top:.25rem}
    .fa-intro .fa-guide-note{font-size:max(12px,.82rem);color:#71534a;padding-top:.48rem;border-top:1px dashed #d8bfac}
    .fa-lastkeep{background:#edf4e8;border-radius:.75rem;padding:.6rem}
    .fa-enter-action{display:grid;gap:.4rem;padding:.16rem}
    .fa-enter-action .fa-note{font-size:max(12px,.79rem);line-height:1.42;margin:0;text-align:center;color:#714f45}
    .fa-enter-action .btn{width:100%}
    .fa-stage{padding:18px 12px;margin:15px 0;background:var(--n-paper,#fffdf9);border:1.5px solid var(--n-line,#f6d8e5);border-radius:18px;box-shadow:var(--n-lip,0 2px 0 #f6d8e5);text-align:center;min-height:130px}
    .fa-complete {
      position:absolute;inset:.8rem .8rem .8rem auto;z-index:3;pointer-events:auto;
      width:44%;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;
      border-radius:1rem;background:#fffcf5f7;padding:.74rem;border:1px solid #fff;scrollbar-width:thin;
    }
    .fa-complete > .fa-stage{width:100%;box-sizing:border-box;overflow:visible;min-height:0;margin:.65rem 0;padding:.5rem}
    .fa-complete > .fa-done{position:static;padding:0;margin:0;background:none;border:0;box-shadow:none;font-size:max(13px,.88rem);line-height:1.55;color:#654542}
    .fa-complete .fa-done small{color:#397262;font-weight:700;font-size:max(12px,.8rem)}
    .fa-complete .fa-done ul{padding-left:1.2rem}
    .fa-complete .fa-done h3{margin:.32rem 0}
    .fa-complete .fa-done .btn{min-height:44px;margin:.3rem 0;width:100%}
    .fa-row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:12px 0}.fa-row button{min-height:46px;flex:1 1 85px}
    .fa-track{height:34px;background:var(--n-paper-2,#fff3f7);border:1px solid var(--n-line,#f6d8e5);position:relative;border-radius:17px;margin:24px 4px}.fa-zone{position:absolute;top:0;height:100%;background:var(--n-butter,#f6c453);border-radius:12px}.fa-pulse{position:absolute;width:18px;height:42px;top:-4px;background:var(--n-pink-deep,#e47996);border:3px solid var(--n-paper,#fffdf9);border-radius:10px;transform:translateX(-50%)}
    .fa-pattern{display:flex;gap:9px;justify-content:center;align-items:center;min-height:40px}.fa-counter{font-size:25px;font-weight:800}.fa-message{min-height:2.5em;color:var(--n-ink-2,#a34870);font-weight:600}.fa-progress{display:flex;gap:5px;list-style:none;padding:0;margin:12px 0;font-size:12px}.fa-progress li{flex:1;padding:8px 5px;border-radius:10px;background:var(--n-paper-2,#fff3f7);border:1px solid var(--n-line,#f6d8e5);text-align:center;line-height:1.5}.fa-progress .current{background:var(--n-pink-soft,#ffeaf2);color:var(--n-pink-ink,#912d58);border-color:var(--n-pink-deep,#e47996);font-weight:700}.fa-progress .complete{background:var(--n-mint-soft,#dcf2e9);border-color:var(--n-mint,#7bcfaf);color:#266345}.fa-done{padding:18px 16px;border-radius:16px;background:var(--n-mint-soft,#dcf2e9);border:1.5px solid var(--n-mint,#7bcfaf);box-shadow:var(--n-lip,0 2px 0 #7bcfaf);color:#266345;text-align:left}.fa-done h3{margin:6px 0;font-size:19px}.fa-done ul{padding-left:20px;line-height:1.8}.fa-done>.btn{display:block;margin:12px auto 0}.fa-note{font-size:12px;color:var(--n-ink-2,#a34870)}.fa-footer{display:flex;align-items:center;gap:10px;justify-content:space-between;margin-top:10px}.fa-footer .fa-note{flex:1}.fa-footer .btn{flex-shrink:0;font-size:12px}.fa-keys{font-size:11px;color:var(--n-ink-2,#a34870);text-align:center}
    .modal.festival-modal:has(.has3d) { --modal-paper-width:68rem; width:min(68rem,calc(100vw - 28px)); }
    .fa-3d { position:relative; min-width:0; min-height:0; border-radius:1rem; overflow:hidden; background:#fff9ed; }
    .fa-3d canvas { display:block; width:100%; height:100%; }
    .rolling-snow :is(.fw-rolling,.fa-3d > canvas) { touch-action:none;cursor:ew-resize;user-select:none; }
    .rolling-snow [data-snow-preview]::after {
      content:attr(data-snow-preview);position:absolute;inset:38% auto auto 6%;padding:.4rem .85rem;
      pointer-events:none;font-size:max(13px,.88rem);font-weight:700;border-radius:99px;
      background:#2f5758;color:white;box-shadow:0 2px 7px #28383e29;
    }
    .festival-activity.has3d:not(.playing) {
      display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.05fr); grid-template-rows:minmax(0,1fr) auto;
      gap:.8rem; height:min(34rem,calc(100dvh - 5rem)); overflow:hidden; padding:.48rem .32rem;
    }
    .festival-activity.has3d > .fa-intro { grid-column:2; grid-row:1 / 3; }
    .festival-activity.has3d > .fa-enter-action { grid-column:1; grid-row:2; }
    @media(max-height:500px) and (orientation:landscape) {
      .festival-activity.has3d:not(.playing) { padding:.25rem .16rem; height:calc(100dvh - 4rem); gap:.55rem; }
      .fa-intro{padding:.2rem .44rem}
      .fa-stage{padding:10px;margin:8px 0;min-height:95px}
      .festival-activity p{margin:5px 0}
      .fa-complete{inset:.5rem .5rem .5rem auto;padding:.54rem}
    }
    ${Object.values(FESTIVAL_GAMES).map(game => game.css || '').join('\n')}
    ${HUD_CSS}
  `));
}
export function openFestivalActivity(game, kind, site, onDone = () => {}) {
  const workshop = FESTIVAL_GAMES[kind], config = workshop?.config, town = game.town, ui = game.ui;
  if (!config || festivalAt()?.id !== kind || town.zone !== 'town' || app.view !== town || game.busy || ui.modals || town.decor?.active || town.photoOn || !site || Math.hypot(town.pos.x - site.x, town.pos.z - site.z) > 4) return null;
  style();
  const source = S, day = gameDayKey(), seed = S.gday || 0;
  const body = h('div', {
    class: 'festival-activity festival-workshop', 'data-festival-activity': kind, 'data-festival': kind,
    onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.target?.closest?.('input, textarea, select')) return;
      const row = e.target?.closest?.('.fh-row, .fa-row, .fa-harvest-basket, .fa-spring-cards, .fa-head, .fa-footer, .fw-ball-choices, .fw-controls, .fw-option-row, .fw-nav, .fa-summer-drums, .fa-heading');
      if (!row || !body.contains(row)) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
    },
  });
  // 3D 舞台：只负责把当前状态演出来；创建失败（比如显卡不支持）就照旧只用文字界面
  const stage3d = createFestivalStage(kind, () => body);
  if (stage3d) body.classList.add('has3d');
  let model = activityState(kind, seed), recorded = false, modal, timer, pulseTimer, closed = false, started = 0, cueCycle = -1, revision = 0, intro = true, entered = false;
  const stillHere = () => !closed && source === S && day === gameDayKey() && festivalAt()?.id === kind && town.zone === 'town' && app.view === town && !game.busy;
  const foreground = () => !document.hidden && !app.suspended;
  const visible = () => body.isConnected && body.style.display !== 'none' && !modal?.veil?._closed;
  const rollable = () => kind === 'snow' && !intro && model.phase === 0 && !model.balls[model.rolling].ready;
  const activeBall = () => rollable() && visible() && stillHere() && foreground() ? model.balls[model.rolling] : null;
  const cancelSnow = kind === 'snow' ? snowDrag(body, activeBall, action => act(action)) : null;
  const close = () => {
    if (closed) return; closed = true; revision++;
    cancelSnow?.();
    clearInterval(timer); cancelAnimationFrame(pulseTimer); offDay(); offReset(); offState();
    window.removeEventListener('blur', pauseBeat); window.removeEventListener('keydown', keys, true);
    document.removeEventListener('visibilitychange', visibility); stage3d?.dispose(); modal?.close(true);
  };
  const pauseBeat = () => {
    cancelSnow?.();
    if (closed || kind !== 'summer' || model.done || (!model.playing && !model.replaying)) return;
    cancelAnimationFrame(pulseTimer);
    if (model.replaying) workshop.step(model, { type: 'endReplay' });
    else workshop.step(model, { type: 'pause' });
    // 首次教程暂时隐藏 body；保留原 DOM，避免重建影响教程的恢复位置。
    if (body.style.display !== 'none') render();
  };
  const visibility = () => { if (!foreground()) pauseBeat(); };
  const pulse = () => {
    cancelAnimationFrame(pulseTimer);
    if (!stillHere()) { close(); return; }
    if (!model.playing || model.done || intro) return;
    if (!foreground() || !visible()) { pauseBeat(); return; }
    const t = (performance.now() - started) / workshop.beatDuration, cycle = Math.floor(t);
    const raw = t % 1, phase = workshop.drumPhase(raw, model.calibration);
    const cue = body.querySelector('[data-drum-cue]');
    if (cue) {
      const [lo, hi] = workshop.hitWindow;
      const text = phase < lo ? '准备' : phase <= hi ? '现在敲' : '等下圈';
      if (cue.textContent !== text) cue.textContent = text;
    }
    const node = body.querySelector('.fa-pulse');
    if (node) node.style.left = phase * 100 + '%';
    body.dataset.beatPhase = String(phase); body.dataset.beatCycle = String(cycle);
    // 声音是校准用的时间基准，调整画面与判定时保持基准不动。
    if (raw >= .5 && cueCycle !== cycle) { cueCycle = cycle; audio.sfx('tick'); }
    pulseTimer = requestAnimationFrame(pulse);
  };
  const act = action => {
    if (!stillHere()) { close(); return; }
    if (!visible() || !foreground()) { pauseBeat(); return; }
    audio.init();
    if (action.type === 'enter') { audio.sfx('tab'); intro = false; entered = true; render({ toTop: true }); return; }
    if (action.type === 'help') { audio.sfx('tab'); pauseBeat(); intro = true; render({ toTop: true }); return; }
    // 雪人完成后的合影入口：收起节日层，回到小镇打开相机。
    if (action.type === 'photo' && model.done) {
      if (kind !== 'snow') return;
      audio.sfx('click');
      close();
      void import('./photo.js').then(({ photo }) => { photo.enter(game); }).catch(() => {});
      return;
    }
    if (action.type === 'reset' || action.type === 'again') {
      audio.sfx('tab'); cancelAnimationFrame(pulseTimer); model = activityState(kind, seed); intro = false; entered = true; render({ toTop: true }); return;
    }
    if (intro || model.done) return;
    const wasPlaying = !!model.playing, wasDone = model.done, oldPhase = model.phase;
    const stackBefore = model.stack ? JSON.stringify(model.stack) : '';
    if (kind === 'summer' && action.type === 'beat') {
      if (!model.playing) return;
      const t = (performance.now() - started) / workshop.beatDuration;
      action = { ...action, cycle: Math.floor(t), phase: t % 1 };
    }
    const lastBeat = model.lastBeat;
    // 自定义雪人名字由当前输入框提供，规则层只接收整理好的文本。
    if (kind === 'snow' && action.type === 'customName' && !action.value) {
      const input = body.querySelector('[data-snow-name]');
      action = { type: 'customName', value: input?.value || '' };
    }
    activityStep(model, action);
    // 雪球放稳用一声低音把空间关系讲清楚，规则层仍然只改状态。
    if (kind === 'snow' && action.type === 'place' && model.stack && JSON.stringify(model.stack) !== stackBefore) audio.sfx('snow');
    if (kind === 'summer' && !model.playing) cancelAnimationFrame(pulseTimer);
    if (kind === 'summer' && action.type === 'beat') {
      if (lastBeat !== model.lastBeat) playFestivalDrum(action.pad);
    } else audio.sfx('tab');
    if (!wasPlaying && model.playing) { started = performance.now(); cueCycle = -1; }
    if (model.done && !wasDone) {
      cancelAnimationFrame(pulseTimer);
      const result = workshop.summary(model);
      recorded = finishFestival(kind, day, source, { title: result.title, text: result.text, details: result.details.slice(0, 5), data: workshop.keepsake?.(model) || null });
      audio.sfx('success'); onDone();
    }
    render({ toTop: oldPhase !== model.phase || model.done }); if (model.playing && !model.done) pulse();
  };
  const button = (label, id, action, attrs = {}) => {
    const token = revision, current = model;
    const node = h('button', { class: 'btn alt sm', ...attrs, type: 'button', 'data-fa': id, onclick: () => {
      if (token !== revision || current !== model || !node.isConnected || node.disabled) return;
      act(action);
    } }, label);
    return node;
  };
  const keys = event => {
    if (kind === 'snow' && event.key === 'Enter' && event.target?.matches?.('[data-snow-name]') && !model.done && !intro) {
      if (event.isComposing || event.keyCode === 229) return;
      if (!stillHere() || !foreground() || !visible()) return;
      event.preventDefault(); event.stopImmediatePropagation();
      act({ type: 'customName', value: event.target.value || '' });
      return;
    }
    if (kind !== 'summer' || !model.playing || intro || event.repeat || event.altKey || event.ctrlKey || event.metaKey || /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)) return;
    const pad = event.code === 'KeyF' ? 'left' : event.code === 'KeyJ' ? 'right' : null;
    if (!pad || !stillHere() || !foreground() || !visible()) return;
    event.preventDefault(); event.stopImmediatePropagation(); act({ type: 'beat', pad });
  };
  const keepsakeResult = () => {
    const result = workshop.summary(model);
    const album = festivalAlbum(kind);
    return h('div', { class: 'fa-done', role: 'status', 'aria-live': 'polite' },
      h('small', {}, recorded ? '今日节日纪念 · 已留下' : '重玩完成 · 今天的首件纪念不变'),
      h('h3', {}, result.title), h('p', {}, result.text),
      h('ul', {}, result.details.map(detail => h('li', {}, detail))),
      album.length > 0 && h('div', { class: 'fa-album' }, '节日相册 · 已收藏 ' + album.length + ' 件，打开日历就能翻看。'),
      kind === 'snow' && S.live.photo?.camera && button('用相机拍一张', 'photo', { type: 'photo' }, { class: 'btn' }),
      button('再玩一次', 'again', { type: 'again' }));
  };

  const invitation = () => {
    const previous = festivalKeep(kind);
    const note = festivalCompleted(kind) ? '今天已留念，再玩不会覆盖首件。' : '不消耗背包材料，完成后留一张纪念。';
    const letter = h('article', { class: 'fa-intro', tabindex: '0', 'aria-label': config.title + '玩法' },
      h('span', { class: 'fa-kicker' }, '四季小聚 · ' + config.host + '的邀请'),
      h('h2', {}, config.title), h('p', {}, config.intro),
      h('ol', { 'aria-label': '活动的三个步骤' }, config.steps.map(step => h('li', {}, step))),
      h('p', {}, config.instruction),
      h('p', { class: 'fa-guide-note' }, '完成三步，广场就会挂起今天的纪念牌。每天首件作品存进节日相册，每个节日留最近三件。中途退出后从头开始。活动不发放金币或物品。'),
      previous && h('p', { class: 'fa-guide-note fa-lastkeep' }, '上次留下的纪念 · ' + (previous.title || '') + (Array.isArray(previous.details) && previous.details.length ? ' · ' + previous.details[0] : '')));
    const start = h('div', { class: 'fa-enter-action' }, h('p', { class: 'fa-note' }, note),
      button(entered ? '回到小聚' : '开始这次小聚', 'enter', { type: 'enter' }, { class: 'btn' }));
    if (!stage3d) return [letter, start];
    stage3d.overlay();
    return [stage3d.el, letter, start];
  };

  function workshopPage() {
    body.classList.toggle('playing', !!stage3d && !intro);
    stage3d?.update(model);
    if (intro) return invitation();
    const help = button('玩法说明', 'help', { type: 'help' });
    const reset = !model.done && button('重新开始', 'reset', { type: 'reset' });
    if (stage3d) {
      const head = h('div', { class: 'fa-head' }, h('b', {}, config.title), help, reset);
      // 操作页只绘制当前模式，结束后保留玩家选择的装扮与作品。
      const main = model.done
        ? h('div', { class: 'fa-complete' }, keepsakeResult(), workshop.render(model, { h, button, act, crops: S.crops }))
        : festivalHud(kind, model, { h, button, config });
      stage3d.overlay(head, main);
      return [stage3d.el];
    }
    const nodes = [h('div', { class: 'fa-heading' }, h('h2', {}, config.title), help)];
    if (kind !== 'summer') nodes.push(h('ol', { class: 'fa-progress', 'aria-label': '小聚进度' }, config.steps.map((step, i) =>
      h('li', { class: model.done || i < model.phase ? 'complete' : i === model.phase ? 'current' : '',
        'aria-current': !model.done && i === model.phase ? 'step' : 'false' }, (model.done || i < model.phase ? '✓ ' : (i + 1) + ' ') + step))));
    nodes.push(workshop.render(model, { h, button, act, crops: S.crops }));
    if (model.done) nodes.push(keepsakeResult());
    else if (kind === 'summer') nodes.push(h('p', { class: 'fa-keys' }, '电脑也可用 F 敲左鼓、J 敲右鼓。离开窗口会暂停，回来后手动继续。'));
    else if (kind !== 'snow') nodes.push(h('p', { class: 'fa-message', role: 'status', 'aria-live': 'polite' }, model.message));
    if (reset) nodes.push(h('div', { class: 'fa-footer' }, reset));
    return nodes;
  }

  const render = ({ toTop = false } = {}) => {
    const prevBarScroll = toTop ? 0 : body.querySelector('.fh-bar')?.scrollTop || 0;
    const focusId = body.contains?.(document.activeElement) ? document.activeElement?.dataset.fa : null;
    const prevSnowInput = !toTop ? body.querySelector('[data-snow-name]') : null;
    const snowDraft = prevSnowInput ? prevSnowInput.value : null;
    const snowFocused = prevSnowInput && document.activeElement === prevSnowInput;
    const snowSelStart = snowFocused ? prevSnowInput.selectionStart : null;
    const snowSelEnd = snowFocused ? prevSnowInput.selectionEnd : null;
    revision++;
    cancelSnow?.();
    body.classList.toggle('rolling-snow', !!rollable());
    const nodes = workshopPage();
    const scroll = toTop ? 0 : body.scrollTop;
    body.replaceChildren(...nodes); body.scrollTop = scroll;
    const nextBar = body.querySelector('.fh-bar');
    if (nextBar) nextBar.scrollTop = prevBarScroll;
    const nextSnowInput = body.querySelector('[data-snow-name]');
    if (nextSnowInput && snowDraft !== null && nextSnowInput.value !== snowDraft) {
      nextSnowInput.value = snowDraft;
    }
    if (snowFocused && nextSnowInput) {
      nextSnowInput.focus({ preventScroll: true });
      if (snowSelStart !== null && snowSelEnd !== null) {
        try { nextSnowInput.setSelectionRange(snowSelStart, snowSelEnd); } catch {}
      }
    } else if (focusId) {
      const removeFallback = focusId.startsWith('harvest-remove-') ? ([...body.querySelectorAll('[data-fa^="harvest-remove-"]:not(:disabled)')].at(-1) || body.querySelector('[data-fa="harvest-weigh"]:not(:disabled), [data-fa^="harvest-add-"]:not(:disabled)')) : null;
      const snowFallback = focusId === 'snow-finish-ball' ? body.querySelector('[data-fa="snow-next"]:not(:disabled), [data-fa="snow-roll"]:not(:disabled), [data-fa="snow-edit-ball"]:not(:disabled)') : null;
      const next = [...body.querySelectorAll('[data-fa]')].find(node => node.dataset.fa === focusId && !node.disabled) || removeFallback || snowFallback || body.querySelector('.fa-stage button:not(:disabled),.fa-hud button:not(:disabled),[data-fa=enter],[data-fa=again]');
      next?.focus({ preventScroll: true });
    } else if (toTop || !body.contains?.(document.activeElement)) {
      body.querySelector('[data-fa=enter],[data-fa=start],.fa-stage button:not(:disabled),.fa-hud button:not(:disabled),[data-fa=again]')?.focus({ preventScroll: true });
    }
  };
  const offDay = bus.on('newDay', close), offReset = bus.on('reset', close), offState = bus.on('stateReplaced', close);
  render({ toTop: true });
  modal = ui.modal(body, {
    ribbon: '节日小聚',
    cls: 'live-modal festival-modal',
    onEscape: () => {
      if (kind === 'snow' && document.activeElement?.matches?.('[data-snow-name]')) {
        const fallback = body.querySelector('[data-fa="snow-custom-name"]:not(:disabled), [data-fa="snow-back"]:not(:disabled)');
        if (fallback) fallback.focus({ preventScroll: true });
        else document.activeElement.blur();
        return true;
      }
      if (intro && entered && !model.done) {
        act({ type: 'enter' });
        return true;
      }
      if (!intro && !model.done) {
        if (kind === 'sakura' && model.phase === 2 && model.preview) { act({ type: 'preview' }); return true; }
        if (kind === 'sakura' && model.phase === 1 && model.hintOpen) { act({ type: 'hint' }); return true; }
        if (kind === 'harvest' && model.hintProblem) { act({ type: 'hintProblem' }); return true; }
        if (kind === 'harvest' && model.hintOpen) { act({ type: 'hint' }); return true; }
        if ((kind === 'harvest' || kind === 'snow') && model.phase === 1 && model.selected) { act({ type: 'cancel' }); return true; }
      }
      if (kind === 'summer' && (model.playing || model.replaying) && !model.done && !intro) {
        audio.init(); audio.sfx('cancel');
        pauseBeat();
        return true;
      }
      return false;
    },
    onClose: close,
  });
  window.addEventListener('blur', pauseBeat); window.addEventListener('keydown', keys, true);
  document.addEventListener('visibilitychange', visibility);
  timer = setInterval(() => {
    if (!stillHere() || !body.isConnected) { close(); return; }
    if (!foreground() || !visible()) pauseBeat();
    if (kind === 'summer' && model.replaying && !intro && visible() && foreground()) {
      playFestivalDrum(model.take[model.replayStep]?.pad);
      workshop.step(model, { type: 'replayStep' });
      render();
      return;
    }
    // 说明层恢复后，仅刷新暂停按钮；不自动开始节拍。
    if (kind === 'summer' && !intro && !model.playing && !model.done && visible() && !model.ready && !body.querySelector('[data-fa=start]')) render();
  }, 200);
  return { close, get modal() { return modal; }, get model() { return model; } };
}
