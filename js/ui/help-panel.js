// 同一目录保留教程的版本与已读规则，短答用于找入口，不产生阅读进度。
import { h } from '../core/util.js';
import { S } from '../core/state.js';
import { TUTORIALS } from '../data.js';
import { PLAY_GUIDE, findGuideAnswers, guideWords } from '../shared/play-guide.js';
import { tutorialRead, tutorialPreferenceControl } from './tutorials.js';
import { guideDestination } from './sidebar-menu.js';
import { svg } from './components/svg.js';
import { click, navigateButtonGrid } from './components/actions.js';

const HELP_SHELF = {
  开始与任务: ['flag', 'rose'], 六店营业: ['chef', 'butter'], 家园与装修: ['home', 'mint'],
  衣橱与拍照: ['hanger', 'lav'], 小镇生活: ['tea', 'sky'], 设置与存档: ['gear', 'wood'],
};
const shelf = name => HELP_SHELF[name] || ['book', 'rose'];

function helpTopic(id, tutorial, open) {
  const state = tutorialRead(id) ? 'read' : Number(S.tut?.[id] || 0) > 0 ? 'updated' : 'unread';
  const badge = { read: '已读', updated: '有更新', unread: '未读' }[state];
  const button = h('button', {
    class: 'btn alt sm help-tut-card bento-tile',
    'data-help-tutorial': id, 'data-help-state': state, onclick: click(() => open(id)),
  }, svg(shelf(tutorial.category)[0]), h('span', { class: 'help-tut-title' }, tutorial.title),
  h('small', { class: 'help-tut-badge is-' + state }, badge));
  const title = tutorial.title.toLowerCase();
  const text = [tutorial.category, title, ...tutorial.pages.flatMap(page => [page.h, page.p])].join(' ').toLowerCase();
  return { id, button, title, text, state };
}

function buildShelves(body, open) {
  const groups = new Map();
  for (const [id, tutorial] of Object.entries(TUTORIALS)) {
    const name = tutorial.category || '小镇生活';
    if (!groups.has(name)) {
      const grid = h('div', { class: 'help-card-grid' });
      const section = h('section', { class: 'help-category-card', 'data-shelf': shelf(name)[1] },
        h('h3', {}, svg(shelf(name)[0]), name), grid);
      groups.set(name, { section, grid, topics: [] });
      body.append(section);
    }
    const group = groups.get(name);
    const topic = helpTopic(id, tutorial, open);
    group.topics.push(topic);
    group.grid.append(topic.button);
  }
  return groups;
}

function filterShelves(body, groups, answers, words, groupName, unread) {
  const related = new Set(answers.map(item => item.tutorial).filter(Boolean));
  const matches = [];
  const getRank = topic => {
    if (unread && topic.state === 'read') return 0;
    if (groupName && !related.has(topic.id)) return 0;
    if (!words.length) return 1;
    if (topic.id === answers[0]?.tutorial) return 4;
    if (words.every(word => topic.title.includes(word))) return 3;
    if (related.has(topic.id)) return 2;
    return words.every(word => topic.text.includes(word)) ? 1 : 0;
  };
  let count = 0;
  for (const { section, grid, topics } of groups.values()) {
    const order = topics.map(topic => ({ ...topic, rank: getRank(topic) })).sort((a, b) => b.rank - a.rank);
    for (const { button, rank } of order) {
      button.classList.toggle('hide', !rank);
      if (rank) count++;
    }
    grid.append(...order.map(topic => topic.button));
    section.classList.toggle('hide', !order[0].rank);
    matches.push({ section, priority: order[0].rank });
  }
  matches.sort((a, b) => b.priority - a.priority);
  body.append(...matches.map(group => group.section));
  return count;
}

function guideCard(ui, answer, index, locate) {
  const dest = guideDestination(ui, answer.target);
  const jump = dest && h('button', { class: 'btn alt sm', 'data-guide-locate': answer.target,
    onclick: click(e => locate(e.currentTarget, answer.target), 'tab') }, svg('mapPin'), '定位 · ' + dest.label);
  const details = h('div', { class: 'guide-detail' }, h('p', {}, answer.text), jump);
  const heading = h('button', { class: 'guide-question', 'aria-expanded': String(index === 0),
    'data-guide-question': answer.id, onclick: click(() => {
      details.hidden = !details.hidden;
      heading.setAttribute('aria-expanded', String(!details.hidden));
      if (!details.hidden) heading.scrollIntoView({ block: 'nearest' });
    }, 'tab') }, h('span', {}, answer.title), h('small', {}, answer.group));
  details.hidden = index !== 0;
  return h('article', { class: 'guide-card bento-row-card' }, heading, details);
}

function guideCards(ui, host, answers, locate) {
  host.replaceChildren();
  host.hidden = !answers.length;
  if (!answers.length) return;
  const row = (item, i) => guideCard(ui, item, i, locate);
  const front = 4;
  host.append(...answers.slice(0, front).map(row));
  if (answers.length <= front) return;
  const more = h('button', { class: 'btn alt sm', 'data-guide-more': '', onclick: click(() => {
    if (!host.contains(more)) return;
    const extra = answers.slice(front).map((item, i) => row(item, i + front));
    more.replaceWith(...extra);
    extra[0].querySelector('button').focus();
  }, 'tab') }, '展开另外 ' + (answers.length - front) + ' 条解答');
  host.append(more);
}

function guideTools(opts) {
  const search = h('input', { type: 'search', 'aria-label': '搜索玩法帮助', placeholder: '搜钓鱼、送菜、进屋…',
    maxlength: '60', autocomplete: 'off', value: opts.query || '', 'data-help-search': '' });
  const topic = h('select', { 'aria-label': '按玩法查找', 'data-help-group': '' },
    h('option', { value: '' }, '按玩法找'), ...PLAY_GUIDE.map(({ name }) => h('option', { value: name }, name)));
  topic.value = opts.group || '';
  const unread = h('button', { class: 'btn alt sm', 'data-help-unread': '', 'aria-label': '只看未读教程' }, '只看未读');
  const clear = h('button', { class: 'btn alt sm', 'data-help-reset': '', 'aria-label': '重置搜索和筛选', title: '重置搜索和筛选' }, '重置');
  return { search, topic, unread, clear, row: h('div', { class: 'help-tools' }, search, topic, unread, clear) };
}

export function openHelp(ui, opts = {}) {
  if (!opts.onBack && ui._pendingModalBack) {
    opts = { ...ui._pendingModalBack, ...opts };
    ui._pendingModalBack = null;
  }
  let panel, onlyUnread = !!opts.unread;
  const { search, topic, unread, clear, row } = guideTools(opts);
  const count = h('span', { class: 'help-count', role: 'status', 'aria-atomic': 'true' });
  const empty = h('p', { class: 'help-empty' });
  const tips = h('section', { class: 'guide-results', 'aria-label': '玩法解答' });
  const preference = tutorialPreferenceControl();
  const body = h('div', { class: 'tutorial-library', onkeydown: navigateButtonGrid },
    h('h2', {}, '小镇玩法帮助', count), row, tips, empty, preference);
  const current = () => body.isConnected && panel && !panel.veil._closed;
  const groups = buildShelves(body, id => {
    if (!current()) return;
    const back = { ...opts, query: search.value, group: topic.value, unread: onlyUnread, focusTutorial: id, scrollTop: body.scrollTop };
    panel.close(true);
    ui.tutorial(id, true, { onBack: () => openHelp(ui, back), backLabel: '玩法帮助' });
  });
  const locate = (button, target) => {
    if (!current() || !tips.contains(button)) return;
    const dest = guideDestination(ui, target);
    if (!dest) return ui.toast('这个入口暂时不能用，结束当前活动后再试试。');
    panel.close(true);
    dest.show();
  };
  function filter() {
    const words = guideWords(search.value);
    const answers = findGuideAnswers(words, topic.value);
    const matches = filterShelves(body, groups, answers, words, topic.value, onlyUnread);
    const visible = onlyUnread ? [] : answers;
    guideCards(ui, tips, visible, locate);
    unread.setAttribute('aria-pressed', String(onlyUnread));
    clear.classList.toggle('hide', !search.value && !topic.value && !onlyUnread);
    count.textContent = (visible.length ? visible.length + ' 条解答 · ' : '') + matches + ' 篇教程';
    preference.classList.toggle('hide', !!(words.length || topic.value));
    empty.classList.toggle('hide', matches > 0 || visible.length > 0);
    empty.textContent = onlyUnread ? '这里没有未读教程。关闭「只看未读」可查看玩法解答和已读教程。'
      : '没有找到相符的内容。试试更短的词，或点「重置」查看全部教程。';
    body.scrollTop = 0;
  }
  const reset = () => {
    search.value = topic.value = '';
    onlyUnread = false;
    filter();
    search.focus({ preventScroll: true });
  };
  unread.addEventListener('click', click(() => { onlyUnread = !onlyUnread; filter(); }, 'tab'));
  clear.addEventListener('click', click(reset, 'tab'));
  search.addEventListener('input', e => { if (!e.isComposing) filter(); });
  search.addEventListener('compositionend', filter);
  topic.addEventListener('change', filter);
  search.addEventListener('keydown', event => {
    if (event.isComposing || !['ArrowDown', 'Enter'].includes(event.key)) return;
    const tutorial = body.querySelector('[data-help-tutorial]:not(.hide)');
    const first = tips.querySelector('[data-guide-question]') || tutorial;
    if (!first) return;
    event.preventDefault();
    if (event.key === 'Enter' && tutorial) tutorial.click();
    else first.focus();
  });
  filter();
  panel = ui.modal(body, { ribbon: '玩法帮助', cls: 'live-modal', onBack: opts.onBack, backLabel: opts.backLabel,
    ariaLabel: '小镇玩法帮助', onEscape: () => {
      if (!search.value && !topic.value && !onlyUnread) return false;
      reset();
      return true;
    } });
  if (opts.scrollTop > 0) body.scrollTop = opts.scrollTop;
  if (opts.focusTutorial) requestAnimationFrame(() => {
    if (!current()) return;
    const prev = [...body.querySelectorAll('[data-help-tutorial]:not(.hide)')].find(el => el.dataset.helpTutorial === opts.focusTutorial);
    (prev || unread).focus({ preventScroll: true });
    prev?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  return panel;
}
