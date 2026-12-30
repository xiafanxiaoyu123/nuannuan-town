import { h } from '../core/util.js';
import { fishIco } from '../core/icons.js';
import { observationQuestions } from '../shared/resident-observation.js';

function observationQuiz(notes, { draft, click, act, isCurrent, render }) {
  if (!notes.length) return h('p', { class: 'res-note', 'data-fish-questions': '' },
    '先在今日鱼讯选择观察方向，收回两条真鱼，再交给石头一条。这里会按那一竿出题。');
  const sample = notes.find(note => note.day === draft.day) || notes[0];
  if (draft.day !== sample.day) Object.assign(draft, { day: sample.day, index: 0, answer: null });
  const questions = observationQuestions(sample), item = questions[draft.index];
  const next = () => {
    draft.index = (draft.index + 1) % questions.length;
    draft.answer = null;
    render();
  };
  const change = e => {
    if (!isCurrent() || !e.target.isConnected) return;
    Object.assign(draft, { day: e.target.value, index: 0, answer: null });
    render();
  };
  const pick = h('select', { 'data-fish-source': '', class: 'res-slice-input', 'aria-label': '回看哪一条鱼讯', onchange: change },
    notes.map(note => h('option', { value: note.day, selected: note.day === sample.day },
      note.day + ' · ' + note.name + (note.studied ? ' · 已整理' : ''))));
  const answer = draft.answer === null ? '从记录或图鉴找答案，随时可以再试。'
    : (item.correct === draft.answer ? '答对了。' : '再看一眼，答案是「' + item.correct + '」。') + item.reason;
  const respond = value => { draft.answer = value; render(); };
  return h('div', { class: 'res-observation', 'data-fish-questions': '' },
    pick,
    h('div', { class: 'res-fish-reading' }, h('img', { src: fishIco(sample.catch.fishId), alt: '' }),
      h('div', {}, h('b', {}, sample.name + ' · 收线 ' + sample.time + ' 秒'),
        h('p', {}, '进度最低 ' + Math.round(sample.catch.minProgress * 100) + '%' + (sample.catch.momoAssisted ? ' · 大喵帮了忙' : '')))),
    h('b', { 'data-fish-question': item.id }, `${draft.index + 1}/${questions.length} · ${item.question}`),
    h('div', { class: 'row', role: 'group', 'aria-label': item.name }, item.choices.map(value =>
      h('button', { type: 'button', class: 'btn sm alt', 'data-fish-answer': value,
        'aria-pressed': String(draft.answer === value), onclick: click(() => respond(value)) }, value))),
    h('p', { class: 'res-note', 'data-fish-feedback': '', role: 'status' }, answer),
    h('div', { class: 'row' },
      h('button', { class: 'btn alt sm', 'data-fish-next': '', onclick: click(next) }, draft.index + 1 === questions.length ? '再看第一题' : '下一题'),
      h('button', { class: 'btn sm', 'data-fish-study': sample.day, disabled: sample.studied,
        onclick: click(() => act({ type: 'study', day: sample.day, sample })) }, sample.studied ? '这一竿已整理' : '整理这条见闻')));
}

function fishChooser(s, { track, click }) {
  const clue = s.track ? s.track.name + ' · ' + s.track.lead + '。' + s.track.note
    : '选一个鱼种，看看下一次去哪里找。再次点选可取消关注。';
  return h('div', { class: 'res-slice-row bento-row-card' },
    h('b', {}, '下次去哪找'),
    h('div', { class: 'row res-fish-choices' }, s.fishes.map(fish => h('button', {
      type: 'button', class: 'btn alt sm res-slice-pick bento-tile', 'data-fish-track': fish.id,
      'aria-pressed': String(s.track?.id === fish.id),
      onclick: click(() => track(fish.id)),
    }, h('img', { src: fishIco(fish.id), alt: '' }), fish.name))),
    h('p', { class: 'res-note', 'data-fish-clue': '', role: 'status' }, clue));
}

export function residentObservation(s, context) {
  const { card } = context;
  return card('钓鱼观察', `已整理 ${s.total} 条${s.badge ? ' · ' + s.badge.name : ''}`,
    observationQuiz(s.samples, context),
    fishChooser(s, context),
    s.study.length && h('div', { class: 'res-slice-list bento-row-card', 'data-fish-study-list': '', tabindex: '-1' },
      h('b', {}, '最近整理的见闻'),
      s.study.map(entry => h('p', {}, `${entry.day} · ${entry.fishName} · ${entry.tier} · 收线 ${entry.time} 秒`))),
    s.rhythm && h('div', { class: 'res-fish-rhythm', 'data-fish-rhythm': '', 'aria-hidden': 'true' },
      s.rhythm.bars.map(bar => h('i', { style: { height: `${20 + bar.level * 18}%` } }))),
    s.rhythm && h('p', { class: 'res-note' }, s.rhythm.text),
    s.advice && h('p', { class: 'res-note', 'data-fish-advice': '' }, '下一局 · ' + s.advice),
    s.study.length >= 2 && h('p', { class: 'res-note' }, s.compare.text),
    s.dish && h('p', { class: 'fine' }, '餐桌想象 · ' + s.dish.dish + '。' + s.dish.note));
}
