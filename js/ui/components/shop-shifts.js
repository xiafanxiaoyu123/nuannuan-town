// 营业规则和进度由 shared/shops 计算。手账与画廊只负责呈现和发起同一场关卡。
import { planOf, assistOf } from '../../shared/endless-slices.js';
import { h } from '../../core/util.js';
import { click } from './actions.js';
import { svg } from './svg.js';

export function stampCards(pages, launch) {
  return h('div', { class: 'sl-stamp-grid', role: 'group', 'aria-label': '按印章预选班次和帮手' },
    ...pages.map(page => {
      const [plan, assist] = page.pair.split(':');
      const heading = planOf(plan).name + ' · ' + assistOf(assist).name;
      return h('button', {
        type: 'button', class: 'sl-stamp', 'data-sl-stamp': page.pair, 'data-owned': String(page.owned),
        'aria-label': `${page.name}，${page.owned ? '已盖章' : '待收集'}，${page.task}，预选${heading}`,
        onclick: click(() => launch({ endlessPlan: plan, endlessAssist: assist })),
      },
      h('span', { class: 'sl-mark', 'aria-hidden': 'true' }, svg(page.owned ? 'star' : 'ribbon')),
      h('span', { class: 'sl-stamp-title' }, h('b', {}, page.name), h('span', {}, page.task)),
      h('span', { class: 'sl-pair' }, page.owned ? '已盖章 · ' + heading : heading, svg('play')));
    }));
}

export function shiftCards(variants, stage, launch, source = 'gallery') {
  const attr = source === 'book' ? 'data-sh-variant' : 'data-sl-variant';
  return h('div', { class: 'sl-shifts' },
    h('div', { class: 'sl-shifts-caption' },
      h('b', {}, '主题营业'),
      h('span', {}, `第 ${stage} 关 · 达成目标并拿到 1 星即可盖章`)),
    h('div', { class: 'sl-shift-grid' }, ...variants.map(v => {
      const status = v.mastered ? '已盖章' : v.used ? '再试试' : '去挑战';
      return h('button', {
        type: 'button', class: 'sl-shift' + (v.mastered ? ' stamped' : ''), [attr]: v.id,
        onclick: click(e => launch(e.currentTarget, v.id)),
      },
        h('span', { class: 'sl-shift-name' }, h('strong', {}, v.name), h('em', {}, v.mastered ? svg('star') : svg('play'), status)),
        h('span', {}, v.note), h('b', {}, v.goal));
    })));
}

export function challengeCards(challenges, toggle, practice) {
  return h('div', { class: 'sl-challenges' }, ...challenges.map(item =>
    h('div', { class: 'sl-challenge' + (item.done ? ' done' : '') },
      h('button', {
        type: 'button', 'data-sh-challenge': item.id, 'aria-pressed': String(item.taken),
        onclick: click(e => toggle(e.currentTarget, item.id)),
      },
        h('strong', {}, item.name),
        h('span', {}, item.note),
        h('b', {}, `${item.progress} · ${item.taken ? '已关注，点此取消' : '关注挑战'}`)),
      item.done ? h('strong', {}, svg('star'), '已达成') : h('button', {
        type: 'button', class: 'btn alt sm', 'data-sh-practice': item.nextStage,
        onclick: click(e => practice(e.currentTarget, item.nextStage), 'tab'),
      }, `练第 ${item.nextStage} 关`))));
}
