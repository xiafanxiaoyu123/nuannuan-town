// 贴纸和图册是日程的展示。已完成的画可随时重看，未收齐的保留浅色线稿。
import { h } from '../core/util.js';
import { postIllustration } from '../ui/components/post-illustration.js';
import { WEEK_CARDS } from '../shared/quest-slices.js';

export function weeklySpread({ plan, work, album, art, token, onFlip }) {
  const past = album.includes(art) && WEEK_CARDS.find(c => c.art === art);
  const card = past || plan.card;
  const steps = past ? work.total : work.done;
  const flips = [{ art: '', name: '本周' }, ...WEEK_CARDS.filter(c => album.includes(c.art))];
  return [
    h('div', { class: 'dl-print', role: 'img', 'aria-label': card.name + ' · ' + steps + '/4' },
      postIllustration(card.art),
      steps < work.total && h('div', { class: 'dl-paper', 'aria-hidden': 'true' },
        Array.from({ length: work.total }, (_, i) => h('span', { class: i < steps ? 'painted' : '' }, i < steps ? '' : i + 1)))),
    h('div', { class: 'dl-work' },
      h('span', {}, past ? '收藏图册' : work.line),
      h('strong', {}, card.name, h('small', {}, steps + '/' + work.total)),
      h('div', { class: 'dl-parts' }, Array.from({ length: work.total }, (_, i) => h('i', { class: i < steps ? 'on' : '' }))),
      h('p', {}, past ? '每周一换新画，收藏一直保留。' : '每领一份今日订单或完成一项自选日程，贴上一枚。每周一换新画。'),
      h('span', { class: 'fine' }, token + ' · 已收藏 ' + album.length + '/' + WEEK_CARDS.length)),
    album.length > 0 && h('div', { class: 'dl-album', 'aria-label': '翻看明信片' },
      flips.map(t => h('button', {
        class: 'dl-pick' + (t.art === art ? ' on' : ''), 'data-dl-art': t.art,
        'aria-pressed': String(t.art === art), onclick: onFlip(t.art),
      }, t.name))),
  ];
}

export function plannedRows(entries, { follow, stamp }) {
  return h('div', { class: 'dl-day-list' }, entries.map(t => {
    const key = 'plan:' + t.id;
    return h('div', { class: 'dl-plan' + (t.stamped ? ' complete' : ''), 'data-dl-plan': t.id },
      h('span', { class: 'dl-count' }, t.cur + '/' + t.need),
      h('b', {}, t.hint),
      t.stamped ? h('span', { class: 'dl-seal' }, '已贴好')
        : t.done ? h('button', { class: 'btn gold sm', 'data-dl-stamp': t.id, onclick: stamp(t.id) }, '贴上贴纸')
          : h('button', { class: 'btn alt sm', 'data-dl-track': key, onclick: follow(key) }, '追踪'));
  }));
}
