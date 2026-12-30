// 花愿邮局共用一个弹窗。游玩中的视图只保存页码，完成纸片或领取时重读当前存档。
import { h } from '../core/util.js';
import { S, bus, visitLocked } from '../core/state.js';
import { audio } from '../core/audio.js';
import { applyPostAction } from '../core/town-post-actions.js';
import { POST_LETTERS } from '../shared/post-routes.js';
import { postSummary, postView } from '../shared/town-post.js';
import { postPuzzle, tracePostRoute, turnPostTile } from '../shared/post-puzzle.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { priceTag } from './components/price-tag.js';
import { postIllustration } from './components/post-illustration.js';
import { coastArt } from './coast/art.js';
import { svg } from './components/svg.js';

const label = { new: '拼邮路', sorting: '续拼', working: '进行中', ready: '可寄出', sent: '已回信' };
const directionName = ['', '上', '右', '上右', '下', '上下', '右下', '', '左', '左上', '左右', '', '左下'];
const inkPaths = { 3: 'M22 0Q22 22 44 22', 5: 'M22 0V44', 6: 'M44 22Q22 22 22 44', 9: 'M0 22Q22 22 22 0', 10: 'M0 22H44', 12: 'M0 22Q22 22 22 44' };
const pageNo = i => String(i + 1).padStart(2, '0');

function blocked(game) {
  if (visitLocked() || game.town?.visitMode || (game.visitSession?.mode ?? 'idle') !== 'idle') return '结束做客或迎客后，才能替小镇寄信。';
  if (game.busy || game.ui.title || game.town?.decor?.active || game.town?.photoOn) return '先结束手头的事，再来邮局吧。';
  return '';
}

export function openPostOffice(game, id) {
  const ui = game.ui, source = S, reason = blocked(game);
  if (reason) return ui.toast(reason);
  const existing = ui.root.querySelector('.veil:not(.out) .post-desk');
  if (existing) return existing.closest('.veil')._panel;
  const book = postSummary(S);
  const initial = postView(S, id);
  const focus = initial && initial.phase !== 'locked' ? initial : book.current;
  let page = focus?.chapter ?? book.page;
  let panel, offReplace, offReset, alive = true;
  const desk = h('div', { class: 'post-desk' });
  const lifetime = new AbortController();
  const valid = node => alive && S === source && desk.contains(node) && !blocked(game);
  const action = (name, cls, fn, ...content) => h('button', {
    class: cls, 'data-post-action': name, onclick: click(event => { if (valid(event.currentTarget)) fn(); }),
  }, ...content);
  const context = { ui, desk, action, choose, album, open, valid, signal: lifetime.signal, leave: () => panel.close(true) };

  function choose(index) {
    const letter = POST_LETTERS[index];
    if (!letter || postView(S, letter.replies[0].id).phase === 'locked') return ui.toast('上一封来信任选一种回法，寄出后就能拆这封。');
    page = index;
    show(context, 'letter', letterSpread(context, page));
  }
  function album() {
    show(context, 'album', albumGrid(context, page));
  }
  function open(replyId, replay = false) {
    const view = postView(S, replyId);
    if (!view || view.phase === 'locked') return;
    page = view.chapter;
    if (replay || ['new', 'sorting'].includes(view.phase)) {
      show(context, 'puzzle', sortingDesk(context, view, replay));
      return;
    }
    show(context, 'reply', replySpread(context, view));
  }
  if (focus) open(focus.reply.id);
  else choose(page);
  panel = ui.modal(desk, {
    cls: 'post-modal', skipTutorial: true,
    onClose: () => { alive = false; lifetime.abort(); offReplace?.(); offReset?.(); },
  });
  offReplace = bus.on('stateReplaced', () => panel.close(true));
  offReset = bus.on('reset', () => panel.close(true));
  return panel;
}

function show(ctx, mode, content) {
  const { desk, action, album, choose } = ctx;
  const { count, total, page, ready } = postSummary(S);
  const title = { letter: '花愿邮局', album: '来信册', puzzle: '拼邮路', reply: '回信手账' }[mode];
  const index = Number(content.dataset.chapter);
  const listing = mode === 'letter';
  const back = action('letter', 'post-nav', () => choose(Number.isInteger(index) ? index : page), svg('back'), '读来信');
  const gallery = action('album', 'post-nav', album, svg('book'), '来信册');
  desk.dataset.page = mode;
  const head = h('header', { class: 'post-head' }, listing ? gallery : back,
    h('strong', {}, title), h('span', { class: 'post-count num' }, svg('mail'), ready ? ready + ' 封待寄' : count + ' / ' + total));
  const refocus = desk.contains(document.activeElement);
  desk.replaceChildren(head, content);
  desk.scrollTop = 0;
  if (refocus) (content.querySelector('button:not(:disabled)') || head.querySelector('button'))?.focus({ preventScroll: true });
}

function artwork(letter, index, line, from) {
  const { stamp, prints } = S.live.coast || {};
  const seal = stamp && prints?.[stamp] && h('span',{class:'post-coast-stamp','data-coast-stamp':stamp},coastArt(stamp,prints[stamp].ink));
  return h('article', { class: 'post-card' }, postIllustration(letter.art), seal,
    h('div', { class: 'post-caption' },
      h('div', { class: 'post-address' }, h('b', {}, pageNo(index)), h('span', {}, from)),
      h('p', {}, line)));
}

function letterSpread(ctx, page) {
  const { action, open, choose } = ctx, letter = POST_LETTERS[page];
  const summary = postSummary(S);
  const step = (offset, name) => {
    const target = page + offset;
    const el = action(offset < 0 ? 'prev' : 'next', 'post-step', () => choose(target), offset < 0 ? '‹' : '›');
    el.setAttribute('aria-label', name);
    el.disabled = !POST_LETTERS[target];
    return el;
  };
  const button = reply => {
    const view = postView(S, reply.id);
    const needs = reply.goals.map(g => g.text + (g.need > 1 ? ' ×' + g.need : '')).join(' · ');
    return action(reply.id, 'post-choice is-' + view.phase, () => open(reply.id),
      h('span', {}, h('b', {}, reply.name), h('em', {}, label[view.phase], ' ›')), h('small', {}, needs));
  };
  const reward = summary.chapters[page] ? '邮局已有' + letter.gift : '首次回信添上' + letter.gift;
  return h('div', { class: 'post-spread', 'data-chapter': page },
    artwork(letter, page, letter.text, letter.from),
    h('section', { class: 'post-options' },
      h('div', { class: 'post-turn' }, step(-1, '上一封'), h('strong', {}, letter.name), step(1, '下一封')),
      h('div', { class: 'post-paths', onkeydown: navigateButtonGrid }, letter.replies.map(button)),
      h('p', { class: 'post-prize' }, priceTag(letter.coins), reward)));
}

function albumGrid(ctx, page) {
  const { action, choose } = ctx;
  const cards = POST_LETTERS.map((letter, index) => {
    const views = letter.replies.map(reply => postView(S, reply.id));
    const sealed = views[0].phase === 'locked', sent = views.filter(v => v.phase === 'sent').length;
    const status = views.some(v => v.phase === 'ready') ? '可寄出' : sealed ? '未拆' : sent + ' / 2';
    const button = action('page-' + index, 'post-mini' + (sealed ? ' sealed' : ''), () => choose(index),
      postIllustration(letter.art), h('span', {}, h('b', {}, pageNo(index)), status),
      h('strong', {}, sealed ? '待拆的来信' : letter.name));
    if (sealed) button.setAttribute('aria-disabled', 'true');
    if (index === page) button.setAttribute('aria-current', 'page');
    return button;
  });
  return h('div', { class: 'post-album', 'data-chapter': page, onkeydown: navigateButtonGrid }, cards,
    h('p', {}, '每封任选一条邮路寄出，下一封就会送达。另一条邮路随时可以回来补写。'));
}

function replySpread(ctx, view) {
  const { reply, chapter, letter, phase, goals } = view;
  const { action, choose, open, ui } = ctx;
  const done = phase === 'sent', ready = phase === 'ready', featured = S.live.postOffice.featured === reply.id;
  const send = () => {
    const first = !postSummary(S).chapters[chapter];
    if (!applyPostAction(S, view, 'send')) return open(reply.id);
    audio.sfx('quest');
    open(reply.id);
    ui.toast(first ? '邮局添了' + letter.gift + '　+' + letter.coins : '又寄出一封回信　+' + letter.coins, { kind: 'quest' });
  };
  const track = () => {
    if (!applyPostAction(S, view, 'track')) return open(reply.id);
    ctx.leave();
    ui.toast('已追踪「' + reply.name + '」，点任务清单可随时回信');
  };
  const feature = () => {
    if (applyPostAction(S, view, 'feature')) open(reply.id);
  };
  const story = done ? reply.line : letter.text;
  const note = done ? '小镇第 ' + (view.day + 1) + ' 天 · 已寄出' : letter.from;
  const rows = done ? h('div', { class: 'post-seal' }, svg('check'), '回信已收录', h('small', {}, letter.gift))
    : h('ol', { class: 'post-goals' }, goals.map(g => h('li', { class: g.cur === g.need ? 'done' : '' },
      svg(g.cur === g.need ? 'check' : 'flag'), g.text, h('b', { class: 'num' }, g.cur + '/' + g.need))));
  const after = chapter < POST_LETTERS.length - 1 ? action('next', 'btn', () => choose(chapter + 1), '读下一封信', svg('mail'))
    : action('album', 'btn', ctx.album, '翻看来信册', svg('book'));
  return h('div', { class: 'post-spread', 'data-chapter': chapter }, artwork(letter, chapter, story, note),
    h('section', { class: 'post-options' },
      h('strong', { class: 'post-title' }, reply.name),
      rows,
      done ? h('div', { class: 'post-tools' }, action('replay', 'post-nav', () => open(reply.id, true), svg('rotate'), '再拼一次'),
        featured ? h('span', {}, '旗色已换') : action('feature', 'post-nav', feature, '换上这面旗')) :
        h('p', { class: 'post-prize' }, priceTag(letter.coins), ready ? '写好了，寄给' + letter.from : '邮路已通 · 从现在起累计'),
      done ? after : ready ? action('send', 'btn gold', send, svg('mail'), '寄出回信') : action('track', 'btn', track, svg('compass'), '追踪并出发')));
}

function tilePosition(board, index) {
  return (Math.floor(index / board.cols) + 1) + ' 行 ' + (index % board.cols + 1) + ' 列';
}

function sortingDesk(ctx, initial, replay) {
  const { action, open } = ctx, { chapter, reply } = initial;
  const board = postPuzzle(reply, replay ? 1 : 0);
  let view = initial, turns = replay ? board.initial : view.turns || board.initial;
  const message = h('span', { class: 'post-progress num', role: 'status' });
  const hint = action('hint', 'btn', () => move('hint'), svg('bulb'), '帮我转一格');
  const reset = action('reset', 'post-nav', confirmReset, svg('rotate'), '重排');
  const link = board.pair.length ? h('p', { class: 'post-link-note' }, svg('link'),
    board.pair.map(id => tilePosition(board, id)).join(' ↔ ') + '，反向联动') : null;
  async function confirmReset() {
    const before = turns;
    const accepted = await ctx.ui.confirm('重排这条邮路？', '「' + reply.name + '」会恢复到开局排法，当前拼好的部分会清除。', '确认重排',
      { focusCancel: true, signal: ctx.signal });
    if (accepted && ctx.valid(reset) && before === turns) move('reset');
  }
  const cells = board.tiles.map(tile => {
    const cell = action('turn-' + tile.index, 'post-tile', () => move('turn', tile.index));
    cell.disabled = tile.locked;
    cell.dataset.postTile = tile.index;
    if (tile.linked) cell.dataset.postPartner = board.pair.find(index => index !== tile.index);
    return cell;
  });
  const grid = h('div', { class: 'post-grid', role: 'group', 'aria-label': '旋转纸片连接信封与邮筒', onkeydown: navigateButtonGrid,
    style: { '--post-cols': board.cols, '--post-start': Math.floor(board.start / board.cols), '--post-end': Math.floor(board.end / board.cols) } },
    h('span', { class: 'post-port from' }, svg('mail')), cells, h('span', { class: 'post-port to' }, svg('flag')));

  function paint(result, rotated) {
    for (const tile of board.tiles) paintTile(cells[tile.index], tile, result, board);
    reset.disabled = turns === board.initial;
    const count = result.delivered ? '还有邮戳没经过' : '已盖邮戳　' + result.stamps + ' / ' + board.stamps.length;
    const partner = cells[rotated]?.dataset.postPartner;
    message.textContent = partner === undefined ? count : tilePosition(board, Number(partner)) + ' 已反转 · ' + count;
  }
  function move(kind, index) {
    const tile = kind === 'hint' ? tracePostRoute(board, turns).hint : index;
    if (replay) {
      turns = kind === 'reset' ? board.initial : turnPostTile(board, turns, tile, kind === 'hint');
    } else {
      if (!applyPostAction(S, view, kind, index)) return;
      view = postView(S, reply.id);
      turns = view.turns;
    }
    const result = turns && tracePostRoute(board, turns);
    if (result && !result.complete) return paint(result, tile);
    audio.sfx('quest');
    open(reply.id);
    if (replay) ctx.ui.toast('邮路又通啦！重拼只练手，不重复发奖。');
  }
  paint(tracePostRoute(board, turns));
  return h('section', { class: 'post-puzzle', 'data-chapter': chapter }, grid,
    h('div', { class: 'post-options' }, h('strong', { class: 'post-title' }, reply.name),
      h('p', {}, '点纸片顺时针转动，从左边信封出发，经过所有星标，接到右边小旗。'),
      link,
      message, h('div', { class: 'post-tools' }, reset, hint)));
}

function paintTile(button, tile, result, board) {
  const { index, linked, locked, meadow, stamp } = tile, mask = result.masks[index];
  const lit = result.track.has(index);
  const pair = linked && '与 ' + tilePosition(board, Number(button.dataset.postPartner)) + ' 反向联动';
  const words = [tilePosition(board, index), meadow ? '花丛' : directionName[mask], locked ? '固定' : '可旋转', pair, stamp && '邮戳', lit && '已接通'];
  const readout = words.filter(Boolean).join('，');
  if (button.getAttribute('aria-label') === readout) return;
  button.setAttribute('aria-label', readout);
  button.classList.toggle('lit', lit);
  button.classList.toggle('meadow', meadow);
  const road = `<svg viewBox="0 0 44 44"><path class="road" d="${inkPaths[mask]}"/><path class="trail" d="${inkPaths[mask]}"/></svg>`;
  button.replaceChildren(meadow ? svg('sprout') : h('span', { class: 'post-route', html: road }));
  if (stamp) button.append(h('span', { class: 'post-star' }, svg('star')));
  if (linked || (locked && !meadow)) button.append(h('span', { class: 'post-mark' }, svg(linked ? 'link' : 'lock')));
}
