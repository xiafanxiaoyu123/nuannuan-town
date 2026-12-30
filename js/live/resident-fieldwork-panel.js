import { h } from '../core/util.js';
import { S } from '../core/state.js';
import { fieldSelection, matchesFieldSelection } from '../shared/farming.js';
import { nearbyFieldChoice } from '../shared/resident-fieldwork.js';
import { seedIco } from '../core/icons.js';
import { feel } from '../core/kernel.js';
import { residentSay, residentTip, pickArt } from './resident-page-parts.js';

const note = text => h('p', { class: 'res-note' }, text);

const available = item => item.available;
function choiceCount(choice) {
  const count = choice.targets.filter(available).length;
  if (count) return `可选 ${count} 块田`;
  return choice.targets.length ? '当前噗灵不足' : '暂时没有合适田块';
}

function offered(work, route, key) {
  const group = work.choices.find(choice => choice.route === route);
  return group?.targets.find(item => item.key === key && item.available)?.target;
}

// 暂时买不起种子不作废已保存的计划，补足后还能继续。
function canContinue(work) {
  const plan = work.plan;
  if (!plan?.valid) return false;
  return plan.target.plantId !== null || !!offered(work, plan.route, plan.target.plotKey);
}

function stillOffered(work, route, mark) {
  return !!mark && matchesFieldSelection(S, mark, offered(work, route, mark.target.plotKey));
}

// 只有主动确认才替换当前计划。
export function residentFieldworkBody(data, { draft, click, render, start, claim, go, visitHome, preparePlot }) {
  const work = data.fieldwork, plan = work.plan, choices = work.choices || [];
  const claimed = data.state === 'claimed', choosing = !claimed && data.state !== 'ready' && (!plan || draft.editing);
  const phaseLabel = claimed ? '今日手记已收好' : data.state === 'ready' ? '手记待交付' : plan ? '田间同行记录中' : '挑选今日观察田块';
  const root = h('section', { class: 'res-fieldwork', 'data-fieldwork': data.state });

  const selected = choices.find(choice => choice.route === draft.route) || choices.find(choice => choice.targets.some(available)) || choices[0];
  const route = choosing ? selected?.route : plan?.route;
  const targets = selected?.targets || [];
  const active = fieldSelection(S, plan?.target);

  // 点击和自动刷新都重新检查原来看到的那一株，不能把另一块田默认选中。
  const invalidate = target => {
    draft.route = route;
    draft.selection = null;
    draft.missing = target;
    draft.editing = !!plan;
  };
  if (choosing) {
    draft.route = route;
    if (draft.selection && !stillOffered(work, route, draft.selection)) invalidate(draft.selection.target);
    if (!draft.selection && !draft.missing && !plan) draft.selection = fieldSelection(S, targets.find(available)?.target);
  }
  const readyToVisit = canContinue(work);
  const missing = choosing ? draft.missing : data.state === 'doing' && !readyToVisit ? plan.target : null;
  const suggestion = nearbyFieldChoice(choices, route, missing);
  const explanation = missing && h('p', { class: 'res-note', role: 'status', 'data-field-alternative': '' },
    choosing ? '这块田眼下不能按原计划照料，请重新点选。' : '',
    suggestion ? `附近可选「${suggestion.title}」· ${suggestion.label}。` : '附近暂时没有适合的田，可以换个主题或稍后回来。',
    plan ? '确认换田前，原手记会保留。' : '');
  const select = (nextRoute, target) => {
    const mark = fieldSelection(S, target);
    return click(latest => {
      if (!stillOffered(latest, nextRoute, mark)) invalidate(target);
      else {
        draft.route = nextRoute;
        draft.selection = mark;
        draft.missing = null;
        draft.editing = !!plan;
        feel.cue('ui_tick');
      }
      render();
    });
  };

  root.append(h('p', { class: 'res-companion-phase' + (claimed ? ' done' : data.state === 'ready' ? ' ready' : '') }, phaseLabel));
  if (work.response) {
    root.append(h('div', { class: 'res-speech res-return bento-row-card', 'data-fieldwork-return': '' },
      h('b', {}, '青禾记得这块田'),
      h('p', {}, work.response)
    ));
  }
  if (choosing) root.append(residentSay('he', '先看看田里正发生什么，再挑一件今天想亲手做的事。'));

  if (choosing) {
    if (explanation) root.append(explanation);
    root.append(h('div', { class: 'res-field-routes', role: 'group', 'aria-label': '今天想观察什么' }, choices.map(choice =>
      h('button', {
        type: 'button',
        class: 'btn alt' + (draft.route === choice.route ? ' on' : ''),
        'data-field-route': choice.route,
        'aria-pressed': String(draft.route === choice.route),
        onclick: click(() => {
          feel.cue('ui_tick');
          draft.route = choice.route;
          if (choice.route !== route) draft.selection = null;
          render();
        }),
      },
      pickArt(choice.route),
      h('b', {}, choice.label),
      h('small', {}, choiceCount(choice)))
    )));
    if (selected) root.append(note(selected.intro));
    if (targets.length) {
      root.append(h('div', { class: 'res-field-targets', role: 'group', 'aria-label': '选择这次记录的田块' }, targets.map(target =>
        h('button', {
          type: 'button',
          class: 'res-field-target bento-tile' + (draft.selection?.target.plotKey === target.key ? ' on' : ''),
          'data-field-target': target.key,
          disabled: !target.available,
          'aria-pressed': String(draft.selection?.target.plotKey === target.key),
          onclick: select(route, target.target),
        },
        h('strong', {}, suggestion?.key === target.key ? '推荐 · ' + target.title : target.title),
        h('span', {}, target.detail))
      )));
    } else {
      root.append(h('div', { class: 'res-field-empty' },
        note(data.field?.plots ? '这类田块现在还没有准备好。可以换个观察主题，或者等作物长成再来。' : '后院还没有田地。先摆好一块田，再回来挑选这次的观察。'),
        h('button', {
          type: 'button',
          class: 'btn alt sm',
          'data-field-home': '',
          onclick: click(() => {
            feel.cue('ui_confirm');
            return (data.field?.plots ? visitHome : preparePlot)?.();
          }),
        }, data.field?.plots ? '去后院看看' : '准备一块小田')
      ));
    }
    root.append(h('div', { class: 'row res-field-actions' },
      h('button', {
        type: 'button',
        class: 'btn gold',
        'data-field-start': '',
        disabled: !draft.selection,
        onclick: click(latest => {
          const mark = draft.selection;
          if (!mark) return;
          if (!stillOffered(latest, route, mark)) {
            invalidate(mark.target);
            return render();
          }
          feel.cue('ui_confirm');
          return start(route, mark.target.plotKey);
        }),
      }, plan ? '确认换田 · 重新记录' : '开始这页手记'),
      plan && h('button', {
        type: 'button',
        class: 'btn alt sm',
        'data-field-cancel-change': '',
        onclick: click(() => {
          feel.cue('ui_tick');
          draft.editing = false;
          render();
        }),
      }, '保留原来的记录')
    ));
    if (plan) root.append(note('确认更换后，旧目标的动作不会带到新目标里；现在还不会改动记录。'));
  } else if (plan) {
    const choice = choices.find(choice => choice.route === plan.route);
    root.append(h('div', { class: 'res-field-current bento-row-card', 'data-field-current': '' },
      h('b', {}, choice?.label || '这次的巡田手记'),
      h('p', {}, plan.title || plan.target.title || '已选好的田块'),
      h('div', { class: 'res-steps' }, (plan.steps || []).map(step =>
        h('div', {}, h('span', {}, step.text), h('b', {}, `${step.cur}/${step.need}`))
      )),
      plan.message && note(plan.message),
      explanation
    ));
    if (data.state === 'ready') {
      root.append(h('button', {
        type: 'button',
        class: 'btn gold',
        'data-act': 'claim',
        'data-field-claim': '',
        onclick: click(() => {
          feel.cue('warm_chime');
          return claim?.();
        }),
      }, '请青禾收好这页手记'));
    } else if (!claimed) {
      root.append(h('div', { class: 'row res-field-actions' },
        h('button', {
          type: 'button',
          class: 'btn gold',
          'data-field-go': '',
          hidden: !!suggestion,
          disabled: !readyToVisit,
          onclick: click(latest => {
            if (!canContinue(latest)) return render();
            if (!matchesFieldSelection(S, active, latest.plan.target)) {
              invalidate(plan.target);
              return render();
            }
            feel.cue('ui_confirm');
            return go(plan.target);
          }),
        }, '带我去这块田'),
        suggestion && h('button', {
          type: 'button', class: 'btn gold', 'data-field-suggest': suggestion.key,
          onclick: select(suggestion.route, suggestion.target),
        }, '查看推荐田块'),
        h('button', {
          type: 'button',
          class: 'btn alt sm',
          'data-field-change': '',
          onclick: click(() => {
            feel.cue('ui_tick');
            draft.editing = true;
            draft.route = plan.route;
            draft.selection = readyToVisit ? active : null;
            draft.missing = readyToVisit ? null : plan.target;
            render();
          }),
        }, '换个观察目标')
      ));
    }
  }

  if (claimed) root.append(note('今天的手记和种子已经收好。继续照料田地，明天再带一页新见闻给青禾。'));
  root.append(h('p', { class: 'res-seed res-field-reward bento-row-card' },
    h('span', { class: 'res-reward-main' },
      h('img', { src: seedIco('tulip'), alt: '' }),
      '今日反馈：郁金香种子 ×2 · 每日一次'),
    h('span', { class: 'res-reward-state' }, claimed ? '今日回礼已入袋 ✓' : '完成手记后领取')));
  if (!claimed) root.append(residentTip('青禾会记下这株作物和你的照料。', '这页记录亲手播种、浇水或收获的动作。喷水器、大喵、连片浇水和一键收获不代做；小镇清晨5点换新记录。'));

  const historyDetails = h('details', {
    class: 'res-history',
    'data-field-history': '',
  },
  h('summary', {
    onclick: () => {
      if (!historyDetails.open) feel.cue('ui_tick');
    },
  }, `巡田手记（${work.notes.length}/7）`),
  work.notes.length
    ? work.notes.map(entry => h('article', { class: 'res-field-entry' }, h('b', {}, entry.day + ' · ' + entry.title), entry.lines.map(line => h('p', {}, line))))
    : note('第一株被你照料的作物，会从这里留下记录。'));
  root.append(historyDetails);

  return root;
}
