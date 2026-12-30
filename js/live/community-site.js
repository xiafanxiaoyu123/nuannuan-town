import { h } from '../core/util.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { S, bus, visitLocked } from '../core/state.js';
import { gameDayNo, gameDate } from '../core/gametime.js';
import { CROPS } from '../data.js';
import { svg } from '../ui/components/svg.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { COMMUNITY_PROJECTS, COMMUNITY_THEMES, publicWork } from '../shared/community-projects.js';
import { ALL_LIT, makeCircuit, circuitHint, circuitGroup, tapCircuit, undoCircuit } from '../shared/community-circuit.js';
import { live } from './api.js';
import { community, communitySlices, communitySliceKey } from './community-ledger.js';
import { communitySketch } from './community-scene.js';
import { createCircuitPreview } from './community-preview.js';

const ready = game => app.view === game.town && !game.busy && !game.town.decor?.active && !game.town.photoOn && !visitLocked();
const markerId = id => id === 'bakery' ? 'buildSite' : 'community_' + id;

export function atCommunitySite(game, id) {
  if (!ready(game) || game.town.zone !== 'town') return false;
  const point = markerId(id), { pos, inter } = game.town;
  return inter.some(it => (it.id === point || it.id === point + '_use') && Math.hypot(pos.x - it.x, pos.z - it.z) <= it.r);
}

// 地图和公共建设都能指向这道门。制作任务可能共用坐标，不能据此改写任务名。
export function refreshBakerySign(ui, project) {
  const sign = ui._tempGuide;
  if (!project.done || sign?.source !== S || sign.atId !== markerId('bakery')) return;
  if (sign.where === '新店工地' || sign.where === '面包房工地') sign.where = project.name;
}

export function guideToCommunitySite(game, id, close) {
  const { town, ui } = game, target = town.inter.find(i => i.id === markerId(id));
  if (!ready(game) || !target) { ui.toast('先回到自己的小镇再出发吧。'); return; }
  const bakery = id === 'bakery' ? live.project() : null;
  const where = bakery ? (bakery.done ? bakery.name : '新店工地') : community.info(id).name;
  const near = atCommunitySite(game, id);
  close();
  ui._tempGuide = near ? null : { source: S, track: S.settings.track, zone: 'town',
    x: target.x, z: target.z, radius: target.r - .08, reach: .45, manual: true, where };
  if (bakery && !near) ui._tempGuide.atId = target.id;
  ui.toast(near ? '已到' + where + '，点交互按钮参加。' : '点路标去' + where + '，到了再点交互。');
}

const rowLabel = i => (Math.floor(i / 3) + 1) + ' 行 ' + (i % 3 + 1) + ' 列';

function tokenArt(garden) {
  const flower = '<path d="M25 33v9M25 42q-12 1-14-8 10-1 14 8M25 42q11-1 14-10-10 1-14 10" fill="#62915f" stroke="#62915f"/>' +
    '<g class="work-bloom" fill="#f57e9d" stroke="#ba4f72" stroke-width="1.5">' +
    [0, 72, 144, 216, 288].map(a => '<ellipse cx="25" cy="11.5" rx="6" ry="8.5" transform="rotate(' + a + ' 25 21)"/>').join('') +
    '<circle cx="25" cy="21" r="6.4" fill="#ffda78"/></g><path class="work-bud" d="M25 33Q12 27 18 16l7 5 7-5q6 12-7 17" fill="#a1b68b" stroke="#67805a" stroke-width="1.6"/>';
  const lamp = '<g stroke="#835936" stroke-width="2"><path d="M25 4v8M17 39h16M25 39v7" fill="none"/>' +
    '<rect x="11" y="12" width="28" height="25" rx="10" class="work-lamp"/><path fill="none" d="M18 13q-5 11 0 23M32 13q5 11 0 23"/>' +
    '<path d="M16 10h18v4H16zM16 35h18v4H16z" fill="#e9a76b"/></g><path class="work-bloom" d="M6 16 2 12m41 3 4-4M5 27H1m44 0h4" stroke="#f7c656" stroke-width="3"/>';
  return '<svg aria-hidden="true" viewBox="0 0 50 50">' + (garden ? flower : lamp) + '</svg>';
}

function activityPage(p, replay, game, actions) {
  const garden = p.id === 'garden';
  const art = tokenArt(garden);
  const state = makeCircuit(p.id, gameDayNo(), replay);
  const title = p.done ? '居民小聚' : '一起动手';
  const complete = replay > 0 || actions.isComplete(p);
  const condition = complete ? '今日已完成，重玩不再结算。' : p.done ? '全部亮起后，邀请大家坐一会儿。'
    : '交工可折抵 ' + Math.min(120, p.remaining) + ' 噗灵，不用材料。';
  const board = h('div', { class: 'work-grid', role: 'group', 'aria-label': p.activity });
  const status = h('div', { class: 'work-totals' }), response = h('p', { class: 'work-response', 'aria-live': 'polite' });
  const tiles = Array.from({ length: 9 }, (_, i) => h('button', {
    type: 'button', 'data-community-cell': i, class: 'work-tile', html: art,
    onclick: () => {
      if (!board.isConnected || state.state === ALL_LIT) return;
      if (preview.stage(i)) return;
      tapCircuit(state, i);
      audio.init();
      if (state.state === ALL_LIT) audio.sfx('success');
      else audio.sfx('circuit', i);
      refresh();
    },
    onkeydown: event => {
      if (event.repeat && ['Enter', ' '].includes(event.key)) event.preventDefault();
    },
    onpointerenter: () => preview.hover(i), onpointerleave: () => preview.hover(-1),
    onfocus: () => preview.hover(i), onblur: () => preview.hover(-1),
  }, h('span', {}, i + 1)));
  board.append(...tiles);
  const preview = createCircuitPreview({ state, tiles, response, actions, refresh });
  const undo = actions.btn('undo', '撤回', () => { undoCircuit(state); refresh(); });
  const reset = actions.btn('restart', '重来', () => { state.state = state.initial; state.steps = []; refresh(); });
  const hint = actions.btn('hint', '看提示', () => { state.hints++; refresh(circuitHint(state).next); });
  const finish = actions.btn('submit', complete ? '完成练习' : p.done ? '邀请大家' : '确认交工', () => {
    if (state.state !== ALL_LIT) return;
    if (complete) { actions.end('这次用了 ' + state.steps.length + ' 步。', state); return; }
    const now = community.info(p.id);
    if (!atCommunitySite(game, p.id) || now.phase !== p.phase || now.paid !== p.paid || gameDayNo() !== state.day) {
      actions.leave('日期、地点或进度变了，没有进行结算。');
      return;
    }
    const result = p.done ? community.meet(p.id, state) : community.contribute(p.id, 'together', p.phase, state);
    if (!result.ok) { response.textContent = result.line; return; }
    actions.end(result.line, state);
  }, { class: 'btn' });

  function refresh(highlight = -1) {
    const won = state.state === ALL_LIT, last = state.steps.at(-1);
    let lit = 0;
    tiles.forEach((tile, i) => {
      const on = !!(state.state & (1 << i));
      if (on) lit++;
      tile.classList.toggle('lit', on);
      tile.classList.toggle('moved', last !== undefined && circuitGroup(state, last).includes(i));
      tile.classList.toggle('target', highlight === i);
      tile.setAttribute('aria-pressed', String(on));
      const effect = garden ? ['花苞', '盛开'] : ['熄灯', '亮灯'];
      const linked = circuitGroup(state, i).map(pos => pos + 1).join('、');
      tile.setAttribute('aria-label', (i + 1) + ' 号，' + rowLabel(i) + '，' + effect[Number(on)] + (won ? '' : '，影响 ' + linked + ' 号格'));
    });
    preview.reset();
    undo.disabled = reset.disabled = !state.steps.length;
    hint.disabled = won;
    finish.disabled = !won;
    status.textContent = lit + ' / 9 ' + p.unit + ' · 已按 ' + state.steps.length + ' 步';
    if (won) response.textContent = (garden ? '花圃全开了。' : '九盏灯全亮了。') + '最少 ' + state.distance + ' 步。点「' + finish.textContent + '」继续。';
    else if (highlight >= 0) response.textContent = '试试 ' + (highlight + 1) + ' 号格（' + rowLabel(highlight) + '）。现在还需 ' + circuitHint(state).left + ' 步。';
    else response.textContent = state.steps.length ? '浅色圈是刚才受影响的格子。按同一格两次会复原。' : '让' + p.effect + '都亮起来。最少 ' + state.distance + ' 步，不限次数。';
  }

  refresh();
  return [board, h('div', { class: 'work-copy' },
    h('h2', {}, p.activity + ' · ' + title),
    h('p', {}, garden ? '按一格，自己和上下左右的花都会开合。' : '按一格，自己和斜对角相邻的灯都会亮灭。'),
    status, response, h('div', { class: 'work-actions' }, undo, reset, hint, preview.toggle),
    h('small', {}, condition), h('div', { class: 'work-footer' }, actions.btn('leave', '先离开', () => actions.leave()), finish))];
}

export function openCommunitySite(game, id, opts = {}) {
  const { ui } = game, source = S, scope = communitySliceKey();
  const body = h('div', { class: 'community-site', 'data-worksite': id, onkeydown: navigateButtonGrid });
  let dialog, active = false;
  const here = () => atCommunitySite(game, id);
  const close = () => dialog?.close(true);
  const known = () => source === S && communitySliceKey() === scope && ready(game);
  const isComplete = p => p.done ? communitySlices().meets[id] === gameDayNo() : communitySlices().claims['together:' + id] === gameDayNo();

  function btn(key, label, act, attrs = {}) {
    return h('button', { type: 'button', class: 'btn alt sm', ['data-community-' + key]: '', ...attrs,
      onclick: e => {
        if (!body.contains(e.currentTarget) || !body.isConnected || e.currentTarget.disabled || dialog?.veil?._closed) return;
        if (!known()) { close(); return; }
        audio.init(); audio.sfx('tab');
        act();
      } }, label);
  }

  function play(round = 0) {
    if (!here()) { guideToCommunitySite(game, id, close); return; }
    const p = community.info(id);
    if (!p.unlocked) return;
    active = true;
    body.classList.add('playing');
    body.replaceChildren(...activityPage(p, round, game, { isComplete, btn, end, leave: show }));
    body.querySelector('.work-tile')?.focus({ preventScroll: true });
  }

  function end(line, puzzle) {
    const p = community.info(id);
    game.town.act('cheer', .7);
    body.classList.remove('playing');
    body.replaceChildren(h('div', { class: 'work-medal' }, h('div', { html: tokenArt(id === 'garden') }), h('b', {}, '9 / 9 ' + p.unit)),
      h('section', { class: 'work-copy' }, h('h2', {}, p.activity + ' · 完成'), h('p', {}, line),
        h('strong', {}, puzzle.steps.length + ' 步 · 提示 ' + puzzle.hints + ' 次 · 最少 ' + puzzle.distance + ' 步'),
        h('p', {}, '今天的' + p.effect + '会留在' + p.name + '。重玩只练习，不会重复结算。'),
        h('div', { class: 'work-actions' }, btn('leave', '回到场地', () => show()), btn('replay', '换一题', () => play(puzzle.round + 1)),
          btn('see', '看看现场', close, { class: 'btn' }))));
    body.querySelector('button')?.focus({ preventScroll: true });
  }

  function show(message = '') {
    active = false;
    body.classList.remove('playing');
    const p = community.info(id), slices = communitySlices(), day = gameDayNo(), near = here();
    const used = usage => slices.claims['use:' + id + ':' + usage] === day;
    const done = isComplete(p);
    const themes = COMMUNITY_PROJECTS.every(row => community.info(row.id).done);
    const travel = () => guideToCommunitySite(game, id, close);
    const use = key => { if (here()) show(community.useSite(id, key).line); else travel(); };
    const themeButtons = COMMUNITY_THEMES.map(t => btn('theme', [svg(t.icon), t.name], () => show(community.chooseTheme(t.id).line),
      { 'data-community-theme': t.id, 'aria-pressed': String(t.id === slices.theme), disabled: !themes || !p.unlocked }));
    const history = p.done ? h('div', { class: 'community-memory' }, h('b', {}, gameDate(p.finishedDay).key + ' 落成'),
      h('p', {}, p.memory), btn('site-memory', '翻看建设历程', () => backToProjects('memory'))) : null;
    const shelf = h('aside', { class: 'site-welcome' }, h('h2', {}, p.name),
      h('img', { class: 'site-art', src: communitySketch(p), alt: '当前场地' }),
      h('p', {}, p.location + ' · ' + (near ? '已到现场' : '还未到场')),
      p.unlocked && btn('meet', !near ? '指路去现场' : done ? '再玩一局' : p.done ? '邀请居民小聚' : '一起动手', () => play(), { class: 'btn' }),
      !p.unlocked && h('p', {}, p.require), btn('all', '公共建设', () => backToProjects()),
      id === 'shore' && game.openPark && btn('park', '去海湾游乐园', () => { close(); game.openPark(); }));
    const notes = h('section', { class: 'site-notes' },
      h('h3', {}, p.activity + (done ? ' · 今天已完成' : ' · 今日邀请')),
      h('p', { class: 'site-note', 'aria-live': 'polite' }, message || (p.done && done ? publicWork(id, day) : p.done ? '完成今天的新图样，一起坐下来聊聊天。' : '把' + p.effect + '点亮。每天第一次交工可折抵本期最多 120 噗灵。')),
      p.phase > 0 ? h('div', { class: 'work-actions' },
        btn('use', used('materials') ? '种子已取' : CROPS[0].name + '种子 × 1', () => use('materials'), { 'data-community-use': 'materials', disabled: !near || used('materials') }),
        btn('use', used('rest') ? '今天已歇过' : '坐一会儿', () => use('rest'), { 'data-community-use': 'rest', disabled: !near || used('rest') }))
        : h('p', {}, '第一期完工后，每个小镇日可在这里取一包种子。'),
      p.done && h('section', { class: 'site-themes', 'data-community-themes': '' },
        h('h3', {}, '居民提案'), h('div', { class: 'work-actions' }, themeButtons),
        h('p', {}, !themes ? '两处都落成后，可以免费更换主题。' : COMMUNITY_THEMES.find(t => t.id === slices.theme)?.line || '两处都已落成，挑个主题吧。')),
      history);
    const prevScroll = body.querySelector('.site-notes')?.scrollTop || 0;
    const previous = body.contains(document.activeElement) ? document.activeElement : null;
    const focus = previous?.dataset?.communityTheme;
    body.replaceChildren(shelf, notes);
    notes.scrollTop = prevScroll;
    if (previous) {
      const target = focus && body.querySelector('[data-community-theme="' + focus + '"]');
      (target || body.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
    }
  }

  function backToProjects(page) {
    close();
    ui.communityPanel({ project: id, page, onBack: opts.onBack, backLabel: opts.backLabel });
  }

  if (opts.play && here()) play(); else show();
  const offs = [bus.on('newDay', () => show('新的一天到了，可以试试新的图样。')), bus.on('stateReplaced', close), bus.on('reset', close)];
  const off = () => offs.forEach(fn => fn());
  dialog = ui.modal(body, { cls: 'live-modal community-site-modal', ribbon: '公共空间', onBack: opts.onBack,
    backLabel: opts.backLabel, onEscape: () => { if (active) { show(); return true; } return false; }, onClose: off });
  if (dialog.veil && !dialog.veil.contains(body)) off();
  return dialog;
}
