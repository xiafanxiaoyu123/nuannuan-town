// 同一扇窗里翻图、看全街和试摆。摆了什么、能否摆出以正式存档为准，只把选中位置留在视图里。
import { S, bus, save, visitLocked } from '../core/state.js';
import { applyCornerAction, atCorner } from '../core/corner-actions.js';
import { audio } from '../core/audio.js';
import { h } from '../core/util.js';
import { npcIco, pieceIcon } from '../core/icons.js';
import { inspectCorner } from '../world/town/corner-view.js';
import { cornerHint } from '../shared/corner-designs.js';
import { CORNER_STYLES, cornerProgress, cornerView, streetProgress } from '../shared/resident-corners.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';

const colors = kit => ({ '--jam': kit.ink, '--icing': kit.tint });
const canOpen = game => !visitLocked() && !game.busy && !game.town?.decor?.active && !game.town?.visitMode
  && !game.town?.photoOn && (game.visitSession?.mode ?? 'idle') === 'idle';

export function openCornerPanel(game, id, preferred) {
  const ui = game.ui, source = S;
  if (!canOpen(game)) return ui.toast('结束做客或手头的活动，再来樱花巷吧。');
  const existing = ui.root.querySelector('.veil:not(.out) .corner-desk');
  if (existing) return existing.closest('.veil')._panel;
  const desk = h('div', { class: 'corner-desk', onkeydown: navigateButtonGrid });
  let open = true, panel, selected = -1, hint = null, lastSwap = [], focusId = id;
  const valid = el => open && source === S && desk.contains(el) && canOpen(game);
  const button = (name, cls, fn, ...content) => h('button', {
    type:'button', class: cls, 'data-corner-act': name,
    onclick: click(e => { if (valid(e.currentTarget)) fn(); }),
  }, ...content);
  const leave = () => panel.close(true);
  const context = { game, valid, button, choose, album, leave, commit, pick, suggest };

  function album() {
    desk.replaceChildren(streetPage(context));
    desk.querySelector('[data-corner-act="home-' + focusId + '"]')?.focus({ preventScroll:true });
  }

  function choose(nextId, style) {
    const home = cornerProgress(S, nextId);
    if (!home) return album();
    focusId = nextId;
    const key = CORNER_STYLES.includes(style) ? style : home.todo || home.shown || home.first;
    selected = -1; hint = null; lastSwap = [];
    render(cornerView(S, nextId, key));
  }

  function render(view, focus) {
    const content = windowPage(context, view, { selected, hint, lastSwap });
    desk.replaceChildren(content);
    if (panel) (desk.querySelector(focus || '[data-sheet-active]') || desk.querySelector('button'))?.focus({ preventScroll: true });
  }

  function pick(view, index) {
    if (selected >= 0 && selected !== index) return commit(view, { type: 'swap', a: selected, b: index });
    selected = selected === index ? -1 : index;
    lastSwap = [];
    render(view, '[data-shelf-pos="' + index + '"]');
  }

  function suggest(view) {
    selected = -1; lastSwap = [];
    hint = cornerHint(view.layout, view.plan.layout);
    if (hint) render(view, '[data-shelf-pos="' + hint[0] + '"]');
  }

  function commit(view, action) {
    const ok = applyCornerAction(source, game.town, view, action);
    const next = cornerView(S, view.id, view.style);
    selected = -1;
    hint = null;
    lastSwap = ok && action.type === 'swap' ? [action.a, action.b] : [];
    const placed = ok && action.type === 'place';
    const focus = next.solved && !next.done ? '[data-corner-act="place"]'
      : lastSwap.length ? '[data-shelf-pos="' + action.b + '"]' : null;
    render(next, focus);
    if (!ok) return ui.toast('布置有变化，已重新读入橱窗。');
    if (placed) {
      audio.sfx('fanfare');
      ui.toast('「' + view.plan.title + '」已展出', { life:1400 });
    } else if (next.solved) audio.sfx('good');
  }

  choose(id, preferred);
  const close = () => panel?.close(true);
  const offs = ['stateReplaced','reset','zoneChanged'].map(event => bus.on(event, close));
  panel = ui.modal(desk, { cls:'corner-modal', ariaLabel:'街坊橱窗', skipTutorial:true, onClose: () => {
    open = false;
    for (const off of offs) off();
  } });
  return panel;
}

function streetPage({ button, choose }) {
  const p = streetProgress(S);
  const summary = p.finished === p.total ? '六扇橱窗都有星星了，去巷子里看看吧。' : p.complete
    ? '樱花巷的彩灯亮了。完成两排草图，再给每家添一颗星。' : '帮街坊做委托，拿到草图。每家摆好一款就能点亮两排彩灯。';
  return h('section', { class: 'corner-album' },
    h('header', {}, h('h2', {}, '樱花巷'), h('span', {}, '开窗 ' + p.decorated + '/6　作品 ' + p.finished + '/' + p.total)),
    h('p', {}, summary),
    h('div', { class: 'corner-homes' }, ...p.homes.map(home => {
      const { id, kit, shown, todo, built } = home;
      const name = shown ? kit[shown].title : todo ? kit[todo].title : '先帮个忙';
      const status = todo ? '有草图' : built.length ? '已完成' : '未解锁';
      const tile = button('home-' + id, 'corner-home', () => choose(id),
        h('img', {src: npcIco(id), alt:''}), h('div', {}, h('strong', {}, kit.name), h('span', {}, name)),
        h('small', {}, status + ' · ' + built.length + '/2'));
      for (const [key, value] of Object.entries(colors(kit))) tile.style.setProperty(key, value);
      return tile;
    })));
}

function windowPage(ctx, view, ui) {
  const { id, kit, style, plan, done, locked } = view;
  const local = atCorner(ctx.game.town, id), playable = local && !locked && !done;
  const tabs = CORNER_STYLES.map(key => {
    const name = kit[key].title, active = key === style;
    const tab = ctx.button('sheet-' + key, 'corner-tab', () => ctx.choose(id, key),
      h('b', {}, name), h('small', {}, view.built.includes(key) ? '✓' : kit[key].layout.length + ' 件'));
    tab.setAttribute('aria-pressed', String(active));
    if (active) tab.setAttribute('data-sheet-active','');
    return tab;
  });
  return h('section', { class:'corner-board', style:colors(kit), 'data-corner-id':id, 'data-corner-state': locked ? 'locked' : done ? 'done' : local ? 'open' : 'away' },
    h('nav', { class:'corner-tabs' }, ctx.button('street','corner-book',ctx.album,svg('book'),'全街'), ...tabs),
    h('div', { class:'corner-spread' },
      shelf(ctx, view, ui, playable),
      h('div', { class:'corner-letter' },
        h('header', {}, h('img', { src:npcIco(id), alt:'' }),
          h('div', {}, h('strong', {}, kit.name + '的橱窗'),
            h('p', {}, playable ? '点两件或拖动，交换位置' : done ? (style === view.shown ? '正在展出' : '已收进作品册') : locked ? '还没有这张草图' : '去门前动手摆一摆'))),
        playable ? clueSheet(view, ui) : invitation(ctx, view),
        footer(ctx, view, ui, local))),
    h('span', {class:'corner-a11y', role:'status', 'aria-live':'polite'}, playable ? describe(view, ui) : plan.title));
}

function shelf(ctx, view, ui, playable) {
  const { kit, layout, plan } = view;
  const slots = [...layout].map((id, index) => {
    const [kind, name] = kit.pieces[id];
    const selected = ui.selected === index, highlight = ui.hint?.includes(index), moved = ui.lastSwap.includes(index);
    const label = (index < plan.width ? '上层' : '下层') + '第' + (index % plan.width + 1) + '格 ' + name;
    const opts = { class:'corner-cell', 'data-shelf-pos':index, 'data-shelf-item':kind, 'aria-label':label };
    if (playable) Object.assign(opts, { type:'button', 'aria-pressed':String(selected), onclick: click(e => {
      if (ctx.valid(e.currentTarget)) ctx.pick(view, index);
    }) });
    if (highlight) opts['data-shelf-hint'] = '';
    if (moved) opts['data-shelf-moved'] = '';
    return h(playable ? 'button' : 'div', opts, h('img',{ src:pieceIcon(kind), alt:'', draggable:'false' }), h('b',{},name));
  });
  const rack = h('div',{ class:'corner-rack', style:{ '--stands':plan.width } },...slots);
  if (playable) draggableRack(rack, (a,b) => {
    if (ctx.valid(rack)) ctx.commit(view,{type:'swap',a,b});
  });
  return h('div', {class:'corner-shelf'}, h('div',{class:'corner-canopy'}), rack, h('div', {class:'corner-sill'}));
}

function draggableRack(rack, swap) {
  let drag;
  const release = () => {
    if (!drag) return;
    drag.el.style.removeProperty('translate');
    drag.el.classList.remove('dragging');
    drag = null;
  };
  rack.addEventListener('pointerdown', event => {
    const el = event.target.closest('[data-shelf-pos]');
    if (!event.isPrimary || event.button || !el) return;
    drag = {el, x:event.clientX, y:event.clientY, pointer:event.pointerId};
    el.setPointerCapture?.(event.pointerId);
  });
  rack.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return;
    const x = event.clientX - drag.x, y = event.clientY - drag.y;
    if (Math.hypot(x,y) < 6 && !drag.moved) return;
    drag.moved = true;
    drag.el.classList.add('dragging');
    drag.el.style.translate = x + 'px ' + y + 'px';
  });
  rack.addEventListener('pointerup', event => {
    if (drag?.pointer !== event.pointerId) return;
    const { el, moved } = drag;
    release();
    if (!moved) return;
    const hit = document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-shelf-pos]');
    if (hit && hit !== el && rack.contains(hit)) swap(Number(el.dataset.shelfPos), Number(hit.dataset.shelfPos));
  });
  for (const event of ['lostpointercapture','pointercancel']) rack.addEventListener(event, release);
}

function describe(view, ui) {
  const name = i => view.kit.pieces[view.layout[i]][1];
  if (view.solved) return '线索全部满足，点摆进橱窗即可完成。';
  if (ui.hint) return '先试试交换' + name(ui.hint[0]) + '和' + name(ui.hint[1]);
  if (ui.selected >= 0) return '已选' + name(ui.selected) + '，再选一件互换。';
  return '符合 ' + view.clues.filter(c => c.match).length + ' / ' + view.clues.length + ' 条';
}

function clueSheet(view, ui) {
  const piece = ui.selected < 0 ? null : Number(view.layout[ui.selected]);
  return h('div', {class:'corner-guide'},
    h('ul', {class:'corner-clues'}, view.clues.map(c => h('li', {
      class: (c.match ? 'met' : '') + (c.pieces.includes(piece) ? ' involved' : ''),
      'data-clue-met':String(c.match),
    }, h('span', { 'aria-label':c.match ? '已满足' : '未满足' }, c.match ? '✓' : '·'), c.line))),
    h('p', {class:'corner-progress'}, describe(view,ui)));
}

function invitation(ctx, view) {
  const progress = streetProgress(S);
  let note = view.done ? view.plan.closing : view.plan.reply;
  let detail = '橱窗在樱花巷，到了' + view.kit.name + '家门前再照着线索布置。';
  if (view.locked) {
    note = view.count ? '这张图先留在我这里。再帮我一次忙，就来把它带走吧。' : '一起做完一张委托，再到我家窗边来。';
    detail = view.count ? '完成第二次委托后，两张图都能用。' : '第一次交付时可以选一张图。下一次，两张图都会开放。';
  }
  if (view.done) {
    detail = progress.finished === progress.total ? '十二张图全部完成。巷子里亮起了彩灯，每户都有一颗金星。'
      : progress.complete ? '六户都开窗了，彩灯已点亮。集齐十二张图可点亮金星。'
      : '已开窗 ' + progress.decorated + '/6 户。每户展出一款，整条巷子就会亮起彩灯。';
  }
  // 没草图时给一条去处：直接翻开这位街坊的委托，做完回头还在这一页。
  const ui = ctx.game.ui;
  return h('div',{class:'corner-letter-body'},h('p',{},'「' + note + '」'),h('p',{},detail),
    view.locked && ui.reqPanel && ctx.button('ask', 'btn gold sm', () => {
      ctx.leave();
      ui.withBack(() => openCornerPanel(ctx.game, view.id, view.style), '樱花巷', () => ui.reqPanel(view.id));
    }, '看看' + view.kit.name + '的委托'));
}

function lookAtWork({ game, leave }, view) {
  const { id, style, kit, plan } = view;
  if (!atCorner(game.town, id) || cornerProgress(S, id)?.shown !== style) return;
  const shot = inspectCorner(game.town, id);
  if (!shot) return game.ui.toast('等镜头停稳再看吧。');
  leave();
  let panel;
  const close = () => panel?.close(true);
  const off = ['reset','stateReplaced','zoneChanged','cornerChanged'].map(event => bus.on(event, close));
  const turn = delta => {
    const index = shot.turn(delta);
    angle.textContent = ['左侧','正面','右侧'][index];
  };
  const rotate = delta => h('button', { type:'button', class:'corner-rotate', 'aria-label':delta < 0 ? '上个角度' : '下个角度',
    onclick:click(() => turn(delta)) }, delta < 0 ? '‹' : '›');
  const angle = h('small', { 'aria-live':'polite' }, '正面');
  const back = h('button', { type:'button', class:'corner-return', 'data-corner-return':'', onclick:click(close) }, '返回街道');
  const strip = h('div', {class:'corner-look', style:colors(kit), onkeydown:event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    turn(event.key === 'ArrowLeft' ? -1 : 1);
  }}, h('img',{ src:npcIco(id), alt:'' }), h('div',{}, h('small',{},kit.name + '家门前'),h('b',{},plan.title)),
  rotate(-1),angle,rotate(1),back);
  panel = game.ui.modal(strip, { cls:'corner-look-modal', veilCls:'corner-look-veil', ariaLabel:'近看' + plan.title,
    clear:true, bare:true, keep3d:true, skipTutorial:true, onClose:() => {
      for (const cleanup of off) cleanup();
      shot.close();
    } });
  back.focus({ preventScroll:true });
}

function footer(ctx, view, ui, local) {
  const { id, style, locked, done, solved, shown, layout, initial } = view;
  const { button, leave, game } = ctx;
  const primary = (name, label, fn) => button(name, 'corner-main', fn, label);
  const follow = () => {
    S.settings.track = 'corner:' + id;
    S.settings.questOff = false;
    save();
    bus.emit('quest');
    leave();
    game.ui.toast('已标出' + view.kit.name + '家，点箭头走到门前的橱窗。');
  };
  let controls;
  if (locked) controls = [primary('request','查看委托', () => {
    leave();
    game.ui.withBack(() => openCornerPanel(game,id,style),'街坊橱窗',() => game.ui.reqPanel(id));
  })];
  else if (!local) controls = [primary('follow','带我去门前', follow)];
  else if (done && shown === style) controls = [button('album','corner-tool',ctx.album,'看全街'),primary('leave','近看橱窗',() => lookAtWork(ctx,view))];
  else if (solved) controls = [primary('place',done ? '换成这款' : '摆进橱窗',() => ctx.commit(view,{type:'place'}))];
  else {
    const reset = button('reset','corner-tool',() => ctx.commit(view,{type:'reset'}),'复位');
    reset.disabled = layout === initial;
    const hint = primary('hint', ui.hint ? '金框两件互换' : '提示一步', () => ctx.suggest(view));
    hint.disabled = !!ui.hint;
    controls = [reset,hint];
  }
  return h('footer', {class:'corner-controls'}, controls);
}
