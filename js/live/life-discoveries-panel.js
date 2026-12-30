// 永久生活手账：打开、筛选、翻提示都只读，不替玩家完成发现。
import { h } from '../core/util.js';
import { S, bus } from '../core/state.js';
import { audio } from '../core/audio.js';
import { feel } from '../core/kernel.js';
import { LIFE_DISCOVERIES, getLifeDiscoveries, hintRegion } from '../shared/life-discoveries.js';

const SYMBOLS = { 动物: '♥', 料理: '♨', 招待: '❀', 音乐: '♫', 钓鱼: '≈', 探索: '✦' };
const openBooks = new WeakMap();

function formatProgressNote(count, total) {
  if (count <= 0) {
    return '第一页回忆正等你翻开——不用每天打卡，也不必一次找齐。发现时会自动记下；查看提示不会消耗任何东西。';
  }
  if (count >= total) {
    return '全部小镇日常已珍藏入册，随时都能重温——不用每天打卡，也不必一次找齐。发现时会自动记下；查看提示不会消耗任何东西。';
  }
  return `已记录 ${count} 段小镇时光，还有 ${total - count} 处日常小确幸等待偶遇——不用每天打卡，也不必一次找齐。发现时会自动记下；查看提示不会消耗任何东西。`;
}

export function openLifeDiscoveries(game, opts = {}) {
  if (openBooks.has(game)) return openBooks.get(game);
  const source = S, ui = game.ui;
  const pendingBack = (!opts.onBack && ui._pendingModalBack) ? ui._pendingModalBack : null;
  if (pendingBack) ui._pendingModalBack = null;
  const backOpts = pendingBack ? { ...opts, onBack: pendingBack.onBack, backLabel: pendingBack.backLabel } : opts;
  let filter = 'all', catFilter = 'all', modal;
  const expanded = new Set();
  const categories = [...new Set(LIFE_DISCOVERIES.map((it) => it.category))];
  const body = h('div', { class: 'life-discoveries', 'data-life-discoveries': '' });

  const render = () => {
    if (S !== source) { modal?.close(true); return; }
    const state = getLifeDiscoveries(source);
    const total = LIFE_DISCOVERIES.length;
    const count = LIFE_DISCOVERIES.filter(item => state.found[item.id]).length;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    const scroll = body.scrollTop;
    const gridScroll = body.querySelector?.('.life-discoveries-grid')?.scrollTop || 0;
    const activeFilter = body.contains?.(document.activeElement) ? document.activeElement?.dataset?.lifeFilter : null;
    const activeCat = body.contains?.(document.activeElement) ? document.activeElement?.dataset?.lifeCat : null;
    const activeHint = body.contains?.(document.activeElement) ? document.activeElement?.closest?.('details[data-life-hint]')?.dataset?.lifeHint : null;
    for (const old of body.querySelectorAll('[data-life-hint]')) {
      if (old.open) expanded.add(old.dataset.lifeHint);
      else expanded.delete(old.dataset.lifeHint);
    }
    const chapter = LIFE_DISCOVERIES.filter(item => catFilter === 'all' || item.category === catFilter);
    const inBook = chapter.filter(item => state.found[item.id]).length;
    const items = chapter.filter(item => filter === 'all' || Boolean(state.found[item.id]) === (filter === 'found'));

    body.replaceChildren(
      h('header', { class: 'life-discoveries-head bento-stat-bar' },
        h('div', { class: 'life-discoveries-title-block' },
          h('h2', {}, '生活里的小发现'),
          h('p', {}, '慢慢玩，慢慢遇见。这里的回忆没有期限。')
        ),
        h('div', { class: 'life-discoveries-stat-right' },
          h('div', { class: 'life-discoveries-prog', 'aria-hidden': 'true' },
            h('i', { style: { width: `${pct}%` } }),
            h('em', {}, `${pct}%`)
          ),
          h('span', {
            class: 'life-discoveries-count',
            'data-life-count': '', role: 'status',
            title: count >= total ? '已集齐全部小镇手账回忆' : `已收集 ${count} 项，还差 ${total - count} 项`,
          }, `珍藏 ${count} / ${total}`)
        )
      ),
      ...(state.musicboxHeard && !state.found.musicbox_echo ? [
        h('p', { class: 'life-discoveries-clue bento-row-card', 'data-life-music-clue': '' }, '♫ 那段旋律还记得吗？钢琴里多了一首「海岸回声」，可以边看谱边亲手弹。')
      ] : []),
      h('div', { class: 'life-discoveries-album bento-album-layout' },
        h('nav', {
          class: 'life-discoveries-filters',
          'aria-label': '筛选生活发现',
          onkeydown: (e) => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
            const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
            const idx = btns.indexOf(e.target?.closest?.('button'));
            if (idx < 0 || btns.length < 2) return;
            e.preventDefault();
            const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
            const target = btns[(idx + step + btns.length) % btns.length];
            target?.focus({ preventScroll: true });
            target?.click();
          },
        },
          h('span', { class: 'life-filter-group-label' }, '状态视图'),
          ...[['all', '全部页签', chapter.length], ['hint', '等待遇见', chapter.length - inBook], ['found', '已珍藏', inBook]].map(([id, label, num]) =>
            h('button', {
              type: 'button',
              class: 'btn alt sm life-filter-pill' + (filter === id ? ' on' : ''),
              'data-life-filter': id,
              'aria-pressed': String(filter === id),
              onclick: () => {
                audio.sfx('tab');
                feel.cue('ui_tick');
                filter = id;
                render();
              },
            }, h('span', {}, label), h('em', {}, String(num)))
          ),
          h('span', { class: 'life-filter-group-label' }, '手账章节'),
          h('button', {
            type: 'button',
            class: 'btn alt sm life-cat-pill' + (catFilter === 'all' ? ' on' : ''),
            'data-life-cat': 'all',
            'aria-pressed': String(catFilter === 'all'),
            onclick: () => {
              audio.sfx('tab');
              feel.cue('ui_tick');
              catFilter = 'all';
              render();
            },
          }, h('span', {}, '✦ 全部章节'), h('em', {}, `${count}/${total}`)),
          ...categories.map((cat) => {
            const catItems = LIFE_DISCOVERIES.filter((it) => it.category === cat);
            const catFound = catItems.filter((it) => state.found[it.id]).length;
            return h('button', {
              type: 'button',
              class: 'btn alt sm life-cat-pill' + (catFilter === cat ? ' on' : ''),
              'data-life-cat': cat,
              'aria-pressed': String(catFilter === cat),
              onclick: () => {
                audio.sfx('tab');
                feel.cue('ui_tick');
                catFilter = catFilter === cat ? 'all' : cat;
                render();
              },
            }, h('span', {}, `${SYMBOLS[cat] || '✦'} ${cat}`), h('em', {}, `${catFound}/${catItems.length}`));
          })
        ),
        h('div', { class: 'life-discoveries-stage' },
          h('div', { class: 'life-discoveries-grid' }, ...items.map(item => {
            const at = state.found[item.id];
            const card = h('article', {
              class: `life-discovery-card bento-tile ${at ? 'found' : 'waiting bento-tile--muted'}`,
              'data-life-id': item.id,
            },
              h('div', { class: 'life-discovery-polaroid' },
                h('div', { class: 'life-discovery-title' },
                  h('span', { class: 'life-discovery-sticker', 'aria-hidden': 'true' }, SYMBOLS[item.category]),
                  h('div', {},
                    h('small', {}, `${item.category} · ${at ? '已珍藏' : '线索'}`),
                    h('h3', {}, at ? item.name : '等待与你相遇')
                  )
                ),
                h('span', { class: 'life-discovery-stamp' }, at ? '✦ 典藏入册' : '◌ 待发现')
              ),
              !at && h('p', { class: 'life-discovery-region', 'data-life-region': '' }, '去哪里 · ' + hintRegion(item.id)),
              h('p', {}, at ? item.memory : item.hint)
            );
            if (at) {
              if (item.story) card.append(h('p', { class: 'life-discovery-story' }, item.story));
              const date = new Date(at), label = Number.isFinite(date.getTime()) ? `${date.toLocaleDateString('zh-CN')} · ` : '';
              card.append(h('small', { class: 'life-discovery-date' }, `${label}留在手账里的一天`));
            } else {
              const summary = h('summary', {});
              const labelHint = open => {
                summary.textContent = open ? '收起提示' : '再给一点提示';
                summary.setAttribute('aria-label', summary.textContent + ' · ' + item.hint);
              };
              const hint = h('details', {
                class: 'life-discovery-hint', 'data-life-hint': item.id,
                ontoggle: () => {
                  if (!body.contains(hint)) return;
                  if (hint.open && !expanded.has(item.id)) feel.cue('ui_tick');
                  if (hint.open) expanded.add(item.id);
                  else expanded.delete(item.id);
                  labelHint(hint.open);
                },
              }, summary, h('p', {}, item.detail));
              hint.open = expanded.has(item.id);
              labelHint(hint.open);
              card.append(hint);
            }
            return card;
          })),
          ...(!items.length ? [
            h('p', { class: 'life-discoveries-empty' }, filter === 'found'
              ? '还没有翻开的回忆。先选「等待遇见」，带着一条线索去小镇走走吧。'
              : '这一册的回忆已经集齐了。喜欢的日常，随时都可以再玩一次。')
          ] : [])
        )
      ),
      h('p', { class: 'life-discoveries-note' }, formatProgressNote(count, total))
    );
    body.scrollTop = scroll;
    const nextGrid = body.querySelector('.life-discoveries-grid');
    if (nextGrid && gridScroll) nextGrid.scrollTop = gridScroll;
    if (activeFilter) {
      body.querySelector(`[data-life-filter="${activeFilter}"]`)?.focus({ preventScroll: true });
    } else if (activeCat) {
      body.querySelector(`[data-life-cat="${activeCat}"]`)?.focus({ preventScroll: true });
    } else if (activeHint) {
      const next = body.querySelector(`details[data-life-hint="${activeHint}"] > summary`);
      (next || body.querySelector('[data-life-filter][aria-pressed=true]'))?.focus({ preventScroll: true });
    }
  };

  render();
  const offFound = bus.on('lifeDiscovery', () => {
    feel.cue('warm_chime');
    render();
  });
  const offSource = bus.on('stateReplaced', () => modal?.close(true));
  const offReset = bus.on('reset', () => modal?.close(true));
  modal = ui.modal(body, {
    ribbon: '小镇手账',
    cls: 'life-discoveries-modal',
    onBack: backOpts.onBack,
    backLabel: backOpts.backLabel,
    onEscape: () => {
      if (filter === 'all' && catFilter === 'all') return false;
      audio.sfx('tab');
      feel.cue('ui_tick');
      filter = 'all';
      catFilter = 'all';
      render();
      body.querySelector('[data-life-filter="all"]')?.focus({ preventScroll: true });
      return true;
    },
    onClose: () => { offFound(); offSource(); offReset(); openBooks.delete(game); },
  });
  if (backOpts.focusSelector) body.querySelector?.(backOpts.focusSelector)?.focus?.({ preventScroll: true });
  openBooks.set(game, modal);
  return modal;
}
