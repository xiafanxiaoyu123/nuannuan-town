// 收藏台和专题都回到同一个条目。图片只在进入可见区域时生成，家居页无需一次渲染近三百个模型。
import { h, fmt } from '../core/util.js';
import { cropIco, fishIco, clothIcon, mergeIco, decorIcon, npcIco } from '../core/icons.js';
import { navigateButtonGrid } from '../ui/components/actions.js';

function floorPicture(it) {
  const surface = it.color || '#f3ece8', line = it.lineColor || '#c9bba9';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="5" y="5" width="54" height="54" rx="8" fill="${surface}" stroke="${line}" stroke-width="2"/><path d="M5 23h54M5 41h54M23 5v54M41 5v54" stroke="${line}" stroke-width="2"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const PICTURES = {
  crop: it => cropIco(it.id),
  fish: it => fishIco(it.id),
  npc: it => npcIco(it.id),
  flower: it => mergeIco(it.id.split(':')[0], Number(it.id.split(':')[1])),
  set: (it, guide) => clothIcon(guide.dress),
  floor: floorPicture,
  decor: it => decorIcon(it.sourceId),
};

export function bookPictures(guideFor) {
  let observer;
  const src = it => PICTURES[it.kind](it, guideFor(it));
  const pic = it => h('img', { src: src(it), alt: '', draggable: 'false' });
  const plate = it => {
    const { depths, pieces } = guideFor(it);
    if (depths) return h('div', { class: 'bk-waters', 'aria-label': '常见水层' },
      depths.map(d => h('div', { class: 'bk-water ' + d.id + (d.target ? ' target' : '') },
        d.name, d.target && pic(it), d.target && h('b', {}, '在这里找'))));
    if (!pieces) return null;
    return h('div', { class: 'bk-pieces', 'aria-label': '套装基础单品' },
      pieces.map(part => h('div', { class: 'bk-piece' + (part.owned ? ' owned' : ''), title: part.name },
        h('img', { src: clothIcon(part.id), alt: part.name }), h('b', {}, part.category),
        h('span', {}, part.owned ? '已拥有' : part.price != null ? fmt(part.price) + ' 噗灵' : '未收录'))));
  };
  const disconnect = () => { observer?.disconnect(); observer = null; };
  const watch = (grid, items) => {
    disconnect();
    if (!grid || !items.length) return;
    const images = grid.querySelectorAll('.bk-item img');
    if (typeof IntersectionObserver !== 'function') {
      images.forEach((image, i) => { image.src = src(items[i]); });
      return;
    }
    const targets = new Map();
    observer = new IntersectionObserver((entries, io) => {
      if (observer !== io || !grid.isConnected) return;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.src = src(targets.get(target));
        io.unobserve(target);
      }
    }, { root: grid, rootMargin: '92px 0px' });
    images.forEach((image, i) => { targets.set(image, items[i]); observer.observe(image); });
  };
  return { pic, plate, watch, disconnect };
}

export function bookKeepsakes(state, { items, open, selectSlice, activeSlice, readSlice, pic, guideFor }) {
  const collection = (title, css, entries) => h('section', { class: 'bk-collection ' + css },
    h('h3', {}, title), h('div', { class: 'bk-cards', onkeydown: navigateButtonGrid }, entries));
  const link = (it, tag, field) => h('button', {
    type: 'button', class: 'bk-link' + (it.found ? '' : ' unk'), [field]: it.key, title: it.name,
    onclick: e => open(it, e),
  }, pic(it), h('span', {}, h('b', {}, it.name), h('small', {}, tag)));
  const goals = state.goals;
  const subjects = state.slices;
  const nextUp = state.progress.nextUp.filter(it => !it.goal);
  const recent = state.recent.filter(row => row.item?.found);
  const subject = slice => h('div', { class: 'bk-subject', 'data-bk-topic': slice.id },
    h('h4', {}, slice.name),
    slice.complete && !slice.read
      ? h('button', { type: 'button', class: 'btn sm', 'data-bk-read': slice.id, onclick: e => readSlice(slice.id, e) }, '读纪念页')
      : h('p', {}, slice.complete ? slice.line : '点开条目看线索，集齐后可以阅读纪念页。'),
    h('div', { class: 'bk-cards' },
      slice.keys.map(key => items.get(key)).filter(Boolean)
        .map(it => link(it, it.found ? '已收录' : guideFor(it).short, 'data-bk-member'))));
  return [
    goals.length > 0 && collection(`收集目标 · ${goals.length}/${state.goalSlots}`, 'bk-goals',
      goals.map(it => link(it, it.found ? '已收录 · 去翻阅' : guideFor(it).short, 'data-bk-goal'))),
    recent.length > 0 && collection('最近收录', 'bk-recent',
      recent.map(({ item, day }) => link(item, day || '早期收藏', 'data-bk-recent'))),
    subjects.length > 0 && h('section', { class: 'bk-collection bk-slices' },
      h('h3', {}, '专题纪念页'),
      h('div', { class: 'bk-slice-list', onkeydown: navigateButtonGrid },
        subjects.flatMap(entry => [
          h('button', {
            type: 'button', class: 'bk-slice' + (entry.complete ? ' done' : ''), 'data-bk-slice': entry.id,
            'aria-expanded': String(entry.id === activeSlice), onclick: e => selectSlice(entry.id, e),
          }, h('b', {}, entry.name), h('span', {}, `${entry.got}/${entry.total}${entry.complete && !entry.read ? ' · 新' : ''}`)),
          entry.id === activeSlice && subject(entry),
        ]))),
    nextUp.length > 0 && collection('下一步可以找', 'bk-next',
      nextUp.map(it => link(it, guideFor(it).short, 'data-bk-next'))),
  ].filter(Boolean);
}
