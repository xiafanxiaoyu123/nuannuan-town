// 目录右页只读已有章节与选择记录。演出、解锁、回到上级由目录持有。
import { h } from '../core/util.js';
import { svg } from '../ui/components/svg.js';
import { SPEAKERS, sliceChapterNote, storyLinesFor } from '../shared/story-galgame.js';

const filters = [
  ['all', '全部', () => true],
  ['ready', '可看', c => c.unlocked && !c.read],
  ['read', '已读', c => c.read],
  ['locked', '未解锁', c => !c.unlocked],
];

function chapterFilter(chapters, active, select) {
  return h('div', { class: 'gal-ch-filters', role: 'group', 'aria-label': '章节状态筛选' },
    ...filters.map(([id, name, test]) => {
      const count = chapters.filter(test).length;
      return h('button', {
        type: 'button', class: 'gal-filter-pill', 'data-ch-filter': id,
        'aria-pressed': String(id === active), disabled: !count,
        onclick: () => select(id),
      }, name, h('b', { class: 'num' }, String(count)));
    }));
}

function destination(id, actions) {
  if (id === 'tasks' && actions.tasks) return { label: '任务清单', visit: 'tasks' };
  if (id === 'residents') return { label: '居民手册', visit: 'residents' };
  const name = SPEAKERS[id]?.name;
  if (actions.residents.has(id)) return { label: `找${name}`, visit: 'resident', id };
  if (actions.visitors.has(id)) return { label: `查${name}档案`, visit: 'archive', id };
  return { label: '查看条件', visit: 'conditions' };
}

function firstClue(chapter, actions) {
  if (chapter.unlocked) return null;
  const missing = chapter.checks.filter(c => !c.ok);
  const unmet = missing.map(c => `${c.label} ${c.cur}/${c.need}`).join(' · ');
  return { ...destination(missing[0].target, actions), unmet };
}

function chapterRequirements(chapter, actions) {
  const reached = new Set();
  return h('div', { class: 'gal-requirements', 'aria-label': '解锁条件' }, chapter.checks.map(check => {
    const dest = destination(check.target, actions);
    const key = `${chapter.arcId}:${chapter.chIdx}:${check.target}`;
    // 第一处缺项已有章卡主操作，其余缺项可各自定位，不必来回翻手册。
    const extra = !check.ok && reached.size && !reached.has(check.target) && dest.visit !== 'conditions';
    if (!check.ok) reached.add(check.target);
    return h('div', { class: 'gal-requirement', 'data-check-target': check.target, 'data-ok': String(check.ok) },
      h('span', {}, `${check.ok ? '已达成' : '还差 ' + (check.need - check.cur)} · ${check.label} ${check.cur}/${check.need}`),
      !!extra && h('button', { type: 'button', class: 'btn alt sm', 'data-ch-route': key,
        onclick: e => actions.run(e.currentTarget, chapter, dest, `[data-ch-route="${key}"]`) }, dest.label));
  }));
}

function chapterButton(ch, clue, run, lead = false) {
  const key = `${ch.arcId}:${ch.chIdx}`;
  const attr = lead ? 'data-ch-lead' : ch.unlocked ? 'data-play-ch' : 'data-ch-lock-act';
  const title = ch.position ? '续看' : ch.unlocked ? (ch.read ? '重温' : '演出') : clue.label;
  const label = ch.position ? `续看第${ch.position.index + 1}句` : lead && ch.unlocked ? `${ch.read ? '重温' : '看'}第${ch.chIdx + 1}幕` : title;
  return h('button', {
    type: 'button', class: 'btn sm ' + (ch.unlocked && !ch.read ? 'gold' : 'alt'),
    [attr]: key, 'data-ch-resume': ch.position && key, 'aria-label': `${label} · 第${ch.chIdx + 1}幕 ${ch.title}`,
    onclick: e => run(e.currentTarget, ch, clue, `[${attr}="${key}"]`),
  }, label);
}

function volumeHeader(summary, chapter, clue, actions) {
  const { arc, readCount, totalCount, intimacy, reqsDone } = summary;
  const cast = (arc.cast || []).map(id => SPEAKERS[id]?.name).filter(Boolean);
  const fraction = Math.round(readCount * 100 / totalCount);
  const note = chapter.position ? (chapter.read ? '重温中' : '上次读到') : chapter.unlocked ? (chapter.read ? '已品读' : '下一幕') : '待解锁';
  const speaker = SPEAKERS[arc.npcId] || SPEAKERS.nikki;
  const affinity = arc.group === 'bond' ? speaker.name + '亲密度' : arc.id === 'nonoy' ? '好感' : '亲密度';
  return h('div', { class: 'gal-detail-hero gal-volume' },
    h('img', { class: 'gal-hero-portrait', src: actions.portrait(arc.npcId || 'nikki', 'photo_greeting', 'left'), alt: speaker.name }),
    h('div', { class: 'gal-hero-info' },
      h('div', { class: 'gal-hero-title-row' },
        h('h3', {}, arc.title),
        h('span', { class: 'gal-role-chip' }, arc.subtitle)),
      h('div', { class: 'gal-bond-progress', 'data-bond-pct': String(fraction) },
        h('progress', { class: 'gal-bond-meter', value: readCount, max: totalCount, 'aria-label': '本卷已读' }),
        h('span', { class: 'gal-bond-next-hint' }, `${readCount}/${totalCount} 幕 · ${note}《${chapter.title}》`)),
      !chapter.unlocked && h('p', { class: 'gal-need' }, clue.unmet),
      h('div', { class: 'gal-bond-stats' },
        arc.group === 'visitor' && h('span', { class: 'gal-stat-chip', 'data-story-met': arc.npcId },
          actions.state.live?.canon?.met?.[arc.npcId] || (arc.id === 'dada' && actions.state.live?.canon?.dada) ? '已结识' : '待邂逅'),
        intimacy !== null && h('span', { class: 'gal-stat-chip heart' }, `${affinity} ${intimacy}`),
        reqsDone !== null && h('span', { class: 'gal-stat-chip req-stat' }, `委托 ${reqsDone} 次`),
        cast.length > 1 && h('span', { class: 'gal-stat-chip cast-chip' }, `同台 · ${cast.join('、')}`))),
    h('div', { class: 'gal-ch-act' },
      chapterButton(chapter, clue, actions.run, true),
      arc.group === 'visitor' && clue?.visit !== 'archive' && h('button', {
        type: 'button', class: 'btn alt sm', 'data-story-archive': arc.id,
        onclick: e => actions.run(e.currentTarget, chapter, destination(arc.npcId, actions), `[data-story-archive="${arc.id}"]`),
      }, '人物档案'),
      actions.openWeb && h('button', {
        type: 'button', class: 'gal-stat-chip link-chip', 'data-open-web-npc': arc.npcId,
        onclick: actions.openWeb,
      }, '关系图谱')));
}

function choiceMemory(chapter, state) {
  if (!chapter.read || !chapter.choicePoints.length) return null;
  const lines = storyLinesFor(chapter.arcId, chapter.chIdx, state);
  const chosen = chapter.choicePoints.map(index => lines[index]?.choices?.[chapter.choices[index]]?.label).filter(Boolean);
  if (!chosen.length) return null;
  return h('details', { class: 'gal-memory', 'data-gal-memory': `${chapter.arcId}:${chapter.chIdx}` },
    h('summary', {}, '我的回应', h('span', {}, ` · ${chosen.length} 处`)),
    h('ol', {}, ...chosen.map(label => h('li', {}, label))));
}

function chapterCard(arc, chapter, clue, active, actions) {
  const { chIdx, read, unlocked, reward, claimed } = chapter;
  const pose = read ? 'happy' : unlocked ? 'photo_greeting' : 'idle';
  const status = chapter.position ? (read ? '重温中' : '阅读中') : read ? '已品读' : unlocked ? '可观看' : '待解锁';
  const note = arc.group === 'slice' && read ? sliceChapterNote(arc.id, chIdx, actions.state) : '';
  const benefit = [reward.coins ? `${reward.coins} 噗灵` : '',
    reward.intimacy || reward.bondIntimacy ? '亲密度' : '', reward.nonoyLove ? '好感' : ''].filter(Boolean);
  return h('article', {
    class: 'gal-ch-card' + (read ? ' is-read' : unlocked ? ' is-ready' : ' is-locked') + (active ? ' is-hero-poster' : ''),
    'data-ch-idx': String(chIdx),
  },
  h('div', { class: 'gal-ch-poster', style: { '--ch-scene-bg': chapter.scene.bg || '' } },
    h('img', { class: 'gal-ch-poster-art', src: actions.portrait(arc.npcId || 'nikki', pose, 'left'), alt: '' }),
    h('span', { class: 'gal-ch-gold-seal num' }, `第 ${chIdx + 1} 幕`)),
  h('div', { class: 'gal-ch-main' },
    h('div', { class: 'gal-ch-head' }, h('h4', {}, chapter.title),
      h('span', { class: 'gal-ch-status' }, status),
      h('span', { class: 'gal-ch-scene' }, chapter.scene.name)),
    !unlocked && ['bond', 'visitor'].includes(arc.group) ? chapterRequirements(chapter, actions)
      : h('p', { class: 'gal-ch-sum' }, unlocked ? chapter.summary : clue.unmet),
    note && h('p', { class: 'gal-ch-note', 'data-gal-slice-note': arc.id }, note),
    benefit.length > 0 && h('div', { class: 'gal-ch-foot' },
      h('span', { class: 'gal-ch-rw' }, claimed ? '已领取首读回礼' : '首读 · ' + benefit.join('、'))),
    choiceMemory(chapter, actions.state)),
  h('div', { class: 'gal-ch-act' },
    chapterButton(chapter, clue, actions.run),
    chapter.position && h('button', { type: 'button', class: 'btn sm alt', 'data-ch-start': chIdx,
      onclick: e => actions.run(e.currentTarget, chapter, null, `[data-play-ch="${arc.id}:${chIdx}"]`, true) }, '从头看'),
    chapter.tutorialId && actions.help && h('button', {
      type: 'button', class: 'btn sm alt', 'data-gal-tutorial': chapter.tutorialId,
      onclick: () => actions.help(chapter.tutorialId),
    }, '教程')));
}

function sceneStamps(summary, actions) {
  const { arc, chapters, readCount } = summary;
  return h('div', { class: 'gal-cg-corridor', role: 'group', 'aria-label': '场景留影', 'data-gal-cg-corridor': arc.id },
    h('div', { class: 'gal-cg-corridor-head' },
      h('strong', { class: 'gal-cg-corridor-title' }, '场景留影'),
      h('span', { class: 'gal-cg-corridor-count num' }, `已读 ${readCount}/${chapters.length} · 点选查看该幕`)),
    h('div', { class: 'gal-cg-strip' }, ...chapters.map(ch => {
      const { chIdx, scene, read, unlocked } = ch;
      const state = read ? '已读' : unlocked ? '未读' : '未解锁';
      const lines = read ? storyLinesFor(arc.id, chIdx, actions.state) : [];
      const line = lines.find(l => SPEAKERS[l.speaker] && l.speaker !== 'narrator');
      const speaker = line?.speaker || arc.npcId || 'nikki';
      return h('button', {
        type: 'button', class: 'gal-cg-frame' + (read ? ' is-read' : unlocked ? ' is-ready' : ' is-locked'),
        style: { '--cg-bg': scene.bg || '' }, 'data-ch-stamp': String(chIdx),
        'aria-label': `查看第${chIdx + 1}幕 ${ch.title} · ${state}`, onclick: () => actions.jump(chIdx),
      },
      h('div', { class: 'gal-cg-art-wrap' },
        read ? h('img', { class: 'gal-cg-img', src: actions.portrait(speaker, line?.pose || 'happy', 'left'), alt: '' })
          : h('span', { class: 'gal-cg-symbol', 'aria-hidden': 'true' }, svg(unlocked ? 'play' : 'lock')),
        h('span', { class: 'gal-cg-idx num' }, `第 ${chIdx + 1} 幕`)),
      h('span', { class: 'gal-cg-cap' }, read ? scene.name : state));
    })));
}

export function storyChapterNotebook(summary, filter, actions) {
  const { arc, chapters } = summary;
  const recommended = summary.paused || summary.activeChapter;
  const [, , test] = filters.find(([id]) => id === filter) || filters[0];
  const matches = chapters.some(test);
  const visible = matches ? chapters.filter(test) : chapters;
  const activeChapter = visible.includes(recommended) ? recommended : visible[0];
  const clue = chapter => firstClue(chapter, actions);
  return h('section', { class: 'gal-arc-detail', style: { '--arc-c': arc.color } },
    volumeHeader(summary, activeChapter, clue(activeChapter), actions),
    chapterFilter(chapters, matches ? filter : 'all', actions.filter),
    h('div', { class: 'gal-ch-list' }, ...visible.map(ch => chapterCard(arc, ch, clue(ch), ch === activeChapter, actions))),
    sceneStamps(summary, actions),
    arc.desc && h('p', { class: 'gal-volume-desc' }, arc.desc));
}
