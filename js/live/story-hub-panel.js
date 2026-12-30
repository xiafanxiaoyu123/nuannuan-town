// 暖暖小镇 · 海湾剧情剧场总览面板（主线手账 / 居民物语 / 原作访客 / 羁绊群像 / 关系切片 / 关系图谱）与章节结算卡

import { app } from '../core/app.js';
import { S, bus } from '../core/state.js';
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { coinIco } from '../core/icons.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { storyChapterNotebook } from './story-hub-chapters.js';
import { readingPosition } from './story-reading-position.js';
import { requestConfirmation } from './story-request-confirm.js';
import {
  SPEAKERS, STORY_ARCS,
  getStoryArc, storyArcSummary, allStorySummaries,
  getNpcRelationshipView,
  sliceArcSummaries,
} from '../shared/story-galgame.js';

const WEB_NPC_ORDER = ['man', 'he', 'xu', 'shi', 'nuo', 'qi', 'dada', 'nonoy', 'marques', 'giovanni', 'laila'];

const tabs = [
  ['main', '主线手账'], ['resident', '居民物语'], ['visitor', '访客故事'],
  ['bond', '羁绊群像'], ['slice', '关系切片'], ['web', '关系图谱'],
];

function chapterIndex() {
  const extra = (STORY_ARCS.extraMainArcs || []).map(arc => storyArcSummary(arc.id, S)).filter(Boolean);
  const summaries = [...allStorySummaries(S), ...extra, ...sliceArcSummaries(S)];
  for (const summary of summaries) {
    for (const chapter of summary.chapters) {
      chapter.position = readingPosition(chapter);
      if (chapter.position && (!summary.paused || chapter.position.order > summary.paused.position.order)) summary.paused = chapter;
    }
  }
  const index = tabs.map(([id, label]) => {
    const arcs = summaries.filter(({ arc }) => arc.group === id);
    const chapters = arcs.flatMap(arc => arc.chapters);
    return {
      id, label, arcs, chapters: chapters.length,
      read: chapters.filter(c => c.read).length,
      unread: chapters.filter(c => c.unlocked && !c.read).length,
    };
  });
  return index;
}

function recentArc(arcs) {
  return arcs.filter(s => s.paused).sort((a, b) => b.paused.position.order - a.paused.position.order)[0]?.arc;
}

function volumeStatus(summary) {
  const { arc, paused, readCount, totalCount, allRead, intimacy } = summary;
  if (paused) return `续看 · 第${paused.chIdx + 1}幕`;
  const affinity = arc.id === 'nonoy' ? '好感' : '亲密';
  return [
    h('span', {}, `${readCount}/${totalCount}幕`),
    allRead ? '已读完' : intimacy !== null && arc.group !== 'bond' && h('span', {}, `${affinity}${intimacy}`),
  ];
}

function volumeList(arcs, current, portrait, select) {
  const move = event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const index = arcs.findIndex(s => s.arc.id === current);
    if (index < 0 || arcs.length < 2) return;
    event.preventDefault();
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    select(arcs[(index + delta + arcs.length) % arcs.length].arc.id);
  };
  return h('div', { class: 'gal-arc-list', onkeydown: move }, arcs.map(summary => {
    const { arc, chapters, allRead } = summary;
    const on = arc.id === current;
    const unread = chapters.filter(c => c.unlocked && !c.read).length;
    const title = ['resident', 'visitor'].includes(arc.group) ? SPEAKERS[arc.npcId]?.name || arc.title : arc.title;
    return h('button', {
      type: 'button', class: 'gal-arc-item bento-row-card bento-tile' + (on ? ' on' : '') + (unread ? ' has-unread' : '') + (allRead ? ' is-complete' : ''),
      'data-arc-id': arc.id, 'aria-pressed': String(on), style: { '--arc-c': arc.color }, onclick: () => select(arc.id),
    },
    h('img', { class: 'gal-arc-ava', src: portrait(arc.npcId || 'nikki', 'idle', 'left'), alt: '' }),
    h('div', { class: 'gal-arc-meta' }, h('b', {}, title), h('small', {}, volumeStatus(summary))),
    unread > 0 && h('span', { class: 'gal-arc-pill', 'aria-label': `${unread} 幕可看` }, String(unread)));
  }));
}

function sliceCast(arc) {
  return new Set([arc.npcId, ...(arc.cast || []), ...arc.chapters.flatMap(c => c.cast || [])]);
}

function slicePicker(arcs, current, select) {
  const people = new Set(arcs.flatMap(s => [...sliceCast(s.arc)]));
  const items = [['all', '全部人物'], ...WEB_NPC_ORDER.filter(id => people.has(id)).map(id => [id, SPEAKERS[id].name])];
  return h('select', { class: 'gal-cast-picker', 'data-gal-cast': '', 'aria-label': '按登场人物筛选关系切片',
    onchange: event => select(event.currentTarget.value) },
  ...items.map(([id, name]) => {
    const count = id === 'all' ? arcs.length : arcs.filter(s => sliceCast(s.arc).has(id)).length;
    return h('option', { value: id, selected: id === current }, `${name} · ${count} 篇`);
  }));
}

function focusEntry(el) {
  el?.focus?.({ preventScroll: true });
  el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function guideHeader(index, activeTab, actions) {
  const read = index.reduce((n, section) => n + section.read, 0);
  const total = index.reduce((n, section) => n + section.chapters, 0);
  const unread = index.reduce((n, section) => n + section.unread, 0);
  const opened = index.findIndex(tab => tab.id === activeTab);
  return [
    h('div', { class: 'gal-hub-head' },
      h('h2', {}, '海湾剧场'),
      h('div', { class: 'gal-bento-banner', 'data-gal-bento-banner': '1' },
        h('span', { class: 'gal-badge' }, `已读 ${read}/${total} 幕`),
        h('span', { class: 'gal-badge unread' }, unread ? `${unread} 幕可看` : '已读完开放篇章')),
      h('div', { class: 'gal-hub-badges' },
        actions.back && h('button', { type: 'button', class: 'btn sm alt', 'data-gal-hub-back': '1', onclick: actions.back }, '上一步'),
        actions.shelf && h('button', { type: 'button', class: 'btn sm alt', 'data-gal-open-bookshelf': '1', onclick: actions.shelf }, '书架小说'))),
    h('div', {
      class: 'gal-hub-tabs', role: 'tablist', 'aria-label': '剧情剧场分类',
      onkeydown: e => {
        const keys = { ArrowLeft: opened - 1, ArrowRight: opened + 1, Home: 0, End: index.length - 1 };
        if (!Object.hasOwn(keys, e.key)) return;
        e.preventDefault();
        actions.select(index[(keys[e.key] + index.length) % index.length]);
      },
    }, ...index.map(tab => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(activeTab === tab.id),
      'aria-controls': `gal-panel-${tab.id}`, id: `gal-tab-${tab.id}`, tabindex: activeTab === tab.id ? '0' : '-1',
      class: 'gal-tab-btn' + (activeTab === tab.id ? ' on' : ''), 'data-gal-tab': tab.id,
      'aria-label': tab.label + (tab.unread ? `，${tab.unread}幕可看` : ''),
      onclick: () => actions.select(tab),
    }, tab.label, tab.unread > 0 && h('em', { class: 'gal-tab-dot' }, String(tab.unread))))),
  ];
}

function finishedLabel(rewardResult, turnInResult) {
  const kind = rewardResult?.reqKind;
  if (turnInResult?.ok === false || kind === 'changed') return '委托有变化';
  if (turnInResult?.ok) return '委托已交付';
  if (kind === 'active') return '委托进行中';
  if (kind === 'turnin') return '委托达成';
  if (kind === 'offer') return '委托已接下';
  return rewardResult?.firstClaim ? '章节首通达成' : '章节重温完成';
}

// 结算卡里的奖励/说明区：委托三种相位与普通章节分开写
function renderClearRewards(arc, rewardResult, turnInResult, leftSp) {
  const kind = rewardResult?.reqKind;
  const prog = rewardResult?.reqProgress;
  // 亲密度奖励发给本章委托对象（arc.npcId），不是当前正在说话的客串角色；
  // 同一章同台客串时，若用 leftSp 会把名字标成客人（例如给小满交付却写「青禾亲密度」）。
  const who = SPEAKERS[arc.npcId]?.name || leftSp.name;
  if (turnInResult?.ok === false || kind === 'changed') {
    return [h('p', {}, '这次没有交付，也没有消耗物品。请回到居民委托查看最新进度。')];
  }
  if (turnInResult) {
    return [
      turnInResult.coins > 0 ? h('span', { class: 'gal-rw-pill coin gal-clear-reward-pill bento-tile' }, h('img', { src: coinIco(), alt: '' }), `+${fmt(turnInResult.coins)} 噗灵`) : null,
      h('span', { class: 'gal-rw-pill heart gal-clear-reward-pill gal-clear-aff-pill bento-tile' }, turnInResult.intimacy > 0
        ? `${who}亲密度 +${turnInResult.intimacy}（${turnInResult.tBefore} → ${turnInResult.tAfter}）`
        : `${who}亲密度 +0 · 下次见面聊聊天吧`),
    ];
  }
  if (kind === 'active') {
    return [h('span', { class: 'gal-rw-pill warn gal-clear-reward-pill bento-tile' },
      prog ? `⏳ 目标「${prog.text}」进度 ${prog.cur}/${prog.need}` : '⏳ 委托还在进行中')];
  }
  if (kind === 'turnin') {
    return [
      rewardResult.reqReward > 0 ? h('span', { class: 'gal-rw-pill coin gal-clear-reward-pill bento-tile' }, h('img', { src: coinIco(), alt: '' }), `报酬 ${fmt(rewardResult.reqReward)} 噗灵`) : null,
      h('span', { class: 'gal-rw-pill warn gal-clear-reward-pill bento-tile' }, '尚未交付 · 确认后才进入冷却'),
    ];
  }
  if (kind === 'offer') {
    return [h('span', { class: 'gal-rw-pill heart gal-clear-reward-pill gal-clear-aff-pill bento-tile' },
      `已接下「${rewardResult.reqTitle}」` + (rewardResult.reqGoal ? ` · ${rewardResult.reqGoal}` : ''))];
  }
  if (rewardResult?.firstClaim) {
    const pills = [];
    if (rewardResult.coinsGranted > 0) pills.push(h('span', { class: 'gal-rw-pill coin gal-clear-reward-pill bento-tile' }, h('img', { src: coinIco(), alt: '' }), `+${fmt(rewardResult.coinsGranted)} 噗灵`));
    if (rewardResult.bondIntimacyGranted?.length) {
      // 如实显示每位角色的实际增量（可能因 FRIEND_AT 封顶为 0）
      for (const b of rewardResult.bondIntimacyGranted) {
        pills.push(h('span', { class: 'gal-rw-pill heart gal-clear-reward-pill gal-clear-aff-pill bento-tile' }, `❤️ ${b.name} 亲密度 +${b.amount || 0}`));
      }
    } else if (rewardResult.intimacyGranted > 0) {
      pills.push(h('span', { class: 'gal-rw-pill heart gal-clear-reward-pill gal-clear-aff-pill bento-tile' }, `❤️ ${who}亲密度 +${rewardResult.intimacyGranted}`));
    }
    if (rewardResult.heartBonusGranted > 0) {
      pills.push(h('span', { class: 'gal-rw-pill heart gal-clear-reward-pill gal-clear-aff-pill bento-tile' }, `💗 暖心抉择加成 +${rewardResult.heartBonusGranted}`));
    }
    if (rewardResult.nonoyLoveGranted > 0) {
      pills.push(h('span', { class: 'gal-rw-pill heart gal-clear-reward-pill gal-clear-aff-pill bento-tile' }, `🕊️ 诺诺伊好感 +${rewardResult.nonoyLoveGranted}`));
    }
    if (!pills.length) pills.push(h('span', { class: 'gal-rw-pill done gal-clear-reward-pill bento-tile' }, '本章奖励已结算'));
    return pills;
  }
  return [h('span', { class: 'gal-rw-pill done gal-clear-reward-pill bento-tile' }, '已领取过本章首通奖励')];
}

function renderClearActions(ctx) {
  const {
    arc, arcId, ch, chIdx, opts, ui, rewardResult, turnInResult,
    nextChUnlocked, doneBack, backLabel, confirmTurnIn, closeQuietly, openStoryScene, openStoryHub,
  } = ctx;
  const kind = rewardResult?.reqKind;
  const pendingTurnIn = kind === 'turnin' && !turnInResult;
  const deliver = pendingTurnIn && requestConfirmation(rewardResult.request, confirmTurnIn);
  const nextChBtn = nextChUnlocked ? h('button', {
    type: 'button', class: 'btn gold sm', 'data-gal-act': 'next-chapter',
    onclick: () => { audio.sfx('click'); closeQuietly(); openStoryScene(arcId, chIdx + 1, { ...opts, onDone: doneBack, backLabel }); },
  }, '🎬 继续下一章') : null;
  const finishBtn = h('button', {
    type: 'button', class: 'btn sm', 'data-gal-act': 'finish',
    onclick: () => {
      audio.sfx('click');
      closeQuietly();
      if (opts.fromHub) {
        if (opts.returnToHub && doneBack) doneBack();
        else openStoryHub(arc.group, arc.id);
      } else if (doneBack) {
        doneBack();
      }
    },
  }, pendingTurnIn ? '稍后再交付' : opts.fromHub ? '返回剧场目录' : (backLabel ? `返回${backLabel}` : '完成演出'));
  const tutBtn = (ch.tutorialId && ui.tutorial) ? h('button', {
    type: 'button', class: 'btn alt sm', 'data-gal-tutorial': ch.tutorialId,
    onclick: () => {
      audio.sfx('click');
      closeQuietly();
      ui.tutorial(ch.tutorialId, true, {
        onBack: () => {
          if (doneBack) doneBack();
          else if (opts.returnToHub || opts.fromHub) openStoryHub(arc.group, arc.id);
        },
        backLabel: (opts.returnToHub || opts.fromHub) ? '剧场目录' : (backLabel || '返回'),
      });
    },
  }, ch.textExplainNote ? '📑 展开文字讲解' : '📘 玩法图文教程') : null;
  return h('div', { class: 'gal-clear-actions' }, deliver, tutBtn, !pendingTurnIn && nextChBtn, finishBtn);
}

// 渲染演出完成后的委托进行中提示卡或章节完成结算卡
export function renderStoryClearCard(ctx) {
  const { arc, ch, opts, rewardResult, turnInResult, leftSp, doneBack, closeQuietly, openStoryHub } = ctx;
  const rewards = renderClearRewards(arc, rewardResult, turnInResult, leftSp);
  if (rewardResult?.reqKind === 'active') {
    return h('div', { class: 'gal-clear-card gal-req-active-card bento-row-card', onclick: (e) => e.stopPropagation() },
      h('span', { class: 'gal-clear-badge gal-clear-header bento-stat-bar' }, '⏳ 委托进行中'),
      h('h3', {}, rewardResult.reqTitle || ch.title),
      h('p', {}, rewardResult.reqProgress
        ? `目标「${rewardResult.reqProgress.text}」已完成 ${rewardResult.reqProgress.cur}/${rewardResult.reqProgress.need}。`
        : '这桩委托还没有办妥。'),
      h('p', { class: 'gal-req-active-tip gal-clear-ending-box bento-row-card' }, '请先回到小镇完成委托目标，达成后再来找我交付；这里不会记录进度，也不会结算奖励。'),
      h('div', { class: 'gal-clear-rewards gal-clear-affection bento-row-card' }, ...rewards),
      h('div', { class: 'gal-clear-actions' },
        h('button', {
          type: 'button', class: 'btn sm', 'data-gal-act': 'finish',
          onclick: () => {
            audio.sfx('click');
            closeQuietly();
            if (opts.fromHub) {
              if (opts.returnToHub && doneBack) doneBack();
              else openStoryHub(arc.group, arc.id);
            } else if (doneBack) {
              doneBack();
            }
          },
        }, opts.fromHub ? '📖 返回剧场目录' : '👌 知道了，去完成委托')));
  }
  const waiting = rewardResult?.reqKind === 'turnin' && !turnInResult;
  const changed = rewardResult?.reqKind === 'changed' || turnInResult?.ok === false;
  const reply = turnInResult?.ok && turnInResult.response;
  return h('div', { class: 'gal-clear-card bento-row-card', 'data-gal-req-kind': rewardResult?.reqKind || '', onclick: (e) => e.stopPropagation() },
    h('span', { class: 'gal-clear-badge gal-clear-header bento-stat-bar' }, finishedLabel(rewardResult, turnInResult)),
    h('h3', {}, ch.title),
    reply ? h('p', { class: 'gal-request-reply' }, `${SPEAKERS[arc.npcId]?.name || leftSp.name}「${reply}」`)
      : !changed && h('p', {}, waiting ? rewardResult.reqGoal : ch.summary),
    ch.tutorialId ? h('div', { class: 'gal-tut-replaced-pill gal-clear-cg-box bento-row-card', 'data-gal-tut-replaced': ch.tutorialId }, '这段引导已读，可在目录中重看。') : null,
    ch.textExplainNote ? h('div', { class: 'gal-text-explain-box gal-clear-ending-box bento-row-card', 'data-gal-text-explain': ch.tutorialId || ch.id }, h('strong', {}, '操作小记'), h('p', {}, ch.textExplainNote)) : null,
    h('div', { class: 'gal-clear-rewards gal-clear-affection bento-row-card' }, ...rewards),
    renderClearActions(ctx));
}

// 打开「海湾剧情剧场」总览面板（主线手账 / 6位常住居民 / 5位原作访客 / 6组羁绊群像 / 15组关系图谱）
export function openStoryHubPanel(initialTab = 'auto', focusArcId = null, opts = {}, deps = {}) {
  const { getUi, galPortrait, openStoryScene, openStoryHub } = deps;
  const ui = getUi?.();
  if (!ui) return null;
  const pendingBack = (!opts.onBack && ui._pendingModalBack) ? ui._pendingModalBack : null;
  if (pendingBack) ui._pendingModalBack = null;
  const backOpts = pendingBack ? { ...opts, onBack: pendingBack.onBack, backLabel: pendingBack.backLabel } : opts;
  const source = S;
  let alive = true, modalRef = null, offUpdate = null, offReplace = null;

  const initial = chapterIndex();
  const target = initialTab !== 'web' && focusArcId ? getStoryArc(focusArcId)
    : initialTab === 'auto' ? recentArc(initial.flatMap(t => t.arcs)) : null;
  const initialSection = initial.find(t => t.id === (target?.group || initialTab))
    || initial.find(t => t.unread > 0) || initial[0];
  // 每个页签只有一份浏览状态，随本次目录和它的子页面返回；关掉目录重开时从存档推荐。
  const navigation = opts.navigation || { pages: new Map(), history: [] };
  let activeTab, page, lastHubKey = '';
  const enterTab = (tab, direct = null) => {
    activeTab = tab;
    if (direct || !navigation.pages.has(tab)) {
      navigation.pages.set(tab, { selection: direct, filter: 'all', cast: 'all' });
    }
    page = navigation.pages.get(tab);
  };
  enterTab(initialSection.id);
  if (target) page.selection = target.id;
  if (activeTab === 'web' && WEB_NPC_ORDER.includes(focusArcId)) page.selection = focusArcId;
  const hubHistory = navigation.history;
  const pushHubHistory = (focusSel = '') => {
    hubHistory.push({ tab: activeTab, page: { ...page }, focusSel });
    if (hubHistory.length > 16) hubHistory.shift();
  };
  const popHubHistory = () => {
    const prev = hubHistory.pop();
    if (!prev) return false;
    audio.sfx('tab');
    enterTab(prev.tab);
    Object.assign(page, prev.page);
    render();
    focusEntry((prev.focusSel && root.querySelector(prev.focusSel)) || root.querySelector(`[data-gal-tab="${activeTab}"]`));
    return true;
  };

  const root = h('div', {
    class: 'gal-hub',
    onkeydown: (e) => {
      const gallery = e.target?.closest?.('.gal-cg-strip');
      if (gallery) return navigateButtonGrid(e, gallery);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const row = e.target?.closest?.('.gal-hub-badges, .gal-rel-acts, .gal-ch-act, .gal-bond-stats, .gal-ch-filters');
        if (!row || !root.contains(row)) return;
        const btns = [...row.querySelectorAll('button:not(:disabled)')];
        const idx = btns.indexOf(e.target?.closest?.('button'));
        if (idx < 0 || btns.length < 2) return;
        e.preventDefault();
        audio.sfx('tab');
        focusEntry(btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]);
      }
    },
  });

  const renderWebBody = () => {
    if (!WEB_NPC_ORDER.includes(page.selection)) page.selection = 'man';
    const relView = getNpcRelationshipView(page.selection, S);
    const sp = relView.speaker;
    const prof = relView.profile;
    const personalArc = getStoryArc(page.selection);
    const personalSum = personalArc ? storyArcSummary(personalArc.id, S) : null;
    const bondArcsCount = relView.links.filter((l) => l.bondSummary).length;
    const unreadBonds = relView.links.filter((l) => l.bondSummary?.hasUnread).length;

    return h('div', {
      class: 'gal-hub-body gal-web-body', id: 'gal-panel-web', role: 'tabpanel', 'aria-labelledby': 'gal-tab-web',
    },
      h('aside', {
        class: 'gal-arc-list',
        onkeydown: (e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          const idx = WEB_NPC_ORDER.indexOf(page.selection);
          if (idx < 0 || WEB_NPC_ORDER.length < 2) return;
          e.preventDefault();
          const next = WEB_NPC_ORDER[(idx + (e.key === 'ArrowDown' ? 1 : -1) + WEB_NPC_ORDER.length) % WEB_NPC_ORDER.length];
          audio.sfx('click');
          page.selection = next;
          render();
          root.querySelector?.(`[data-web-npc="${page.selection}"]`)?.focus?.({ preventScroll: true });
        },
      },
        ...WEB_NPC_ORDER.map((npcId) => {
          const nSp = SPEAKERS[npcId] || SPEAKERS.man;
          const nView = getNpcRelationshipView(npcId, S);
          const nUnread = nView.links.filter((l) => l.bondSummary?.hasUnread).length;
          const on = npcId === page.selection;
          return h('button', {
            type: 'button',
            class: 'gal-arc-item bento-row-card bento-tile' + (on ? ' on' : '') + (nUnread > 0 ? ' has-unread' : ''),
            'data-web-npc': npcId,
            'aria-pressed': on ? 'true' : 'false',
            style: { '--arc-c': nSp.color },
            onclick: () => { audio.sfx('click'); page.selection = npcId; render(); },
          },
          h('img', { class: 'gal-arc-ava', src: galPortrait(npcId, 'idle', 'left'), alt: '' }),
          h('div', { class: 'gal-arc-meta' },
            h('b', {}, nSp.name),
            h('small', {}, `${nSp.role} · ${nView.links.length} 条羁绊`)),
          nUnread > 0 ? h('span', { class: 'gal-arc-pill' }, `${nUnread}待看`) : null);
        })),

      h('section', { class: 'gal-arc-detail gal-detail-section bento-row-card', style: { '--arc-c': sp.color } },
        h('div', { class: 'gal-detail-hero gal-dossier-hero bento-stat-bar' },
          h('img', { class: 'gal-hero-portrait', src: galPortrait(page.selection, 'photo_greeting', 'left'), alt: sp.name }),
          h('div', { class: 'gal-hero-info' },
            h('div', { class: 'gal-hero-title-row' },
              h('h3', {}, `${sp.name} · ${prof?.title || sp.role}`),
              h('span', { class: 'gal-role-chip gal-node-chip bento-tile' }, sp.role)),
            prof ? h('p', { class: 'gal-hero-desc' }, `${prof.secret}`) : null,
            prof ? h('div', { class: 'gal-motto-line' }, `「${prof.motto}」`) : null,
            h('div', { class: 'gal-bond-stats' },
              h('span', { class: 'gal-stat-chip cast-chip gal-cast-pill bento-tile' }, `关联人物：${relView.links.length} 位`),
              bondArcsCount > 0 ? h('span', { class: 'gal-stat-chip prog gal-node-chip bento-tile' }, `群像：${bondArcsCount} 组` + (unreadBonds > 0 ? `（${unreadBonds} 组可观看）` : '')) : null,
              personalSum?.intimacy !== null && personalSum?.intimacy !== undefined ? h('span', { class: 'gal-stat-chip heart gal-node-chip bento-tile' }, `❤️ 亲密度：${personalSum.intimacy}`) : null,
              personalArc ? h('button', {
                type: 'button',
                class: 'btn sm alt',
                'data-jump-arc': personalArc.id,
                onclick: () => {
                  audio.sfx('tab');
                  pushHubHistory(`[data-jump-arc="${personalArc.id}"]`);
                  enterTab(personalArc.group, personalArc.id);
                  render();
                  root.querySelector(`[data-arc-id="${personalArc.id}"]`)?.focus?.({ preventScroll: true });
                },
              }, `看${sp.name}的故事`) : null))),

        h('div', { class: 'gal-ch-list gal-rel-list' },
          ...relView.links.map((lk) => {
            const bSum = lk.bondSummary;
            const bNext = bSum?.nextUnread || bSum?.chapters?.[0] || null;
            const otherSp = SPEAKERS[lk.otherId] || SPEAKERS.man;
            return h('div', { class: 'gal-ch-card gal-rel-card bento-row-card bento-tile', 'data-rel-id': lk.id },
              h('div', { class: 'gal-ch-main' },
                h('div', { class: 'gal-rel-pair-head' },
                  h('span', { class: 'gal-rel-pair-avatars' },
                    h('img', { src: galPortrait(lk.selfId, 'idle', 'left'), alt: sp.name }),
                    h('span', { class: 'gal-rel-arrow' }, '⇄'),
                    h('img', { src: galPortrait(lk.otherId, 'idle', 'left'), alt: lk.otherName })),
                  h('span', { class: 'gal-ch-status is-bond-tag' }, `🤝 ${lk.tag}`),
                  h('h4', {}, `${sp.name} × ${lk.otherName}`),
                  h('span', { class: 'gal-rel-roles' }, `${sp.role} ⇄ ${otherSp.role}`),
                  bSum ? h('span', { class: 'gal-rel-bond-prog' + (bSum.hasUnread ? ' has-unread' : '') }, `群像 ${bSum.readCount}/${bSum.totalCount} 章`) : null),
                h('p', { class: 'gal-ch-sum' }, lk.desc),
                h('div', { class: 'gal-rel-quotes' },
                  h('div', { class: 'gal-rel-quote self gal-end-card bento-row-card', style: { '--quote-c': sp.color } }, h('b', {}, `${sp.name}视角：`), h('span', {}, lk.selfQuote)),
                  h('div', { class: 'gal-rel-quote other gal-end-card bento-row-card', style: { '--quote-c': otherSp.color } }, h('b', {}, `${lk.otherName}回应：`), h('span', {}, lk.otherQuote)))),
              h('div', { class: 'gal-ch-act gal-rel-acts' },
                h('button', {
                  type: 'button',
                  class: 'btn sm alt',
                  'data-focus-npc': lk.otherId,
                  onclick: () => { audio.sfx('click'); pushHubHistory(`[data-focus-npc="${lk.otherId}"]`); page.selection = lk.otherId; render(); root.querySelector(`[data-web-npc="${lk.otherId}"]`)?.focus?.({ preventScroll: true }); },
                }, `看${lk.otherName}`),
                bSum ? h('button', {
                  type: 'button',
                  class: 'btn sm ' + (bSum.hasUnread ? 'gold' : 'alt'),
                  'data-open-bond': lk.bondArcId,
                  onclick: () => {
                    audio.sfx('tab');
                    pushHubHistory(`[data-open-bond="${lk.bondArcId}"]`);
                    enterTab('bond', lk.bondArcId);
                    render();
                    root.querySelector(`[data-arc-id="${lk.bondArcId}"]`)?.focus?.({ preventScroll: true });
                  },
                }, bNext?.unlocked && !bNext.read ? '观看羁绊剧' : `羁绊剧 (${bSum.readCount}/${bSum.totalCount})`) : null));
          }))));
  };

  const nested = (selector, open) => {
    if (!alive || source !== S || !open) return;
    const tab = activeTab;
    const id = page.selection;
    const back = () => source === S && openStoryHub(tab, id, { ...backOpts, navigation, focusSelector: selector });
    audio.sfx('click');
    modalRef?.close(true);
    if (typeof ui.withBack === 'function') ui.withBack(back, '剧场目录', () => open(back));
    else open(back);
  };

  const runChapter = (button, chapter, clue, selector, restart = false) => {
    if (!alive || source !== S || !root.contains(button)) return;
    if (!clue) {
      nested(selector, () => openStoryScene(chapter.arcId, chapter.chIdx, { fromHub: true, returnToHub: true, resume: !restart && !!chapter.position }));
      return;
    }
    const destinations = {
      archive: ui.archivePanel && (() => ui.archivePanel(clue.id)),
      resident: ui.residentPanel && (() => ui.residentPanel(clue.id)),
      residents: ui.residentHub && (() => ui.residentHub()),
      tasks: ui.taskPanel && (() => ui.taskPanel()),
    };
    if (destinations[clue.visit]) nested(selector, destinations[clue.visit]);
    else ui.toast(clue.unmet || chapter.reqText, { life: 2800 });
  };

  const selectTab = tab => {
    if (!alive || source !== S) return;
    if (tab.id !== activeTab) {
      enterTab(tab.id);
      audio.sfx('tab');
      render();
    }
    focusEntry(root.querySelector(`[data-gal-tab="${activeTab}"]`));
  };

  const selectCast = id => {
    if (!alive || source !== S || activeTab !== 'slice') return;
    page.cast = id;
    page.filter = 'all';
    audio.sfx('tab');
    render();
    focusEntry(root.querySelector('[data-gal-cast]'));
  };

  const selectArc = id => {
    if (!alive || source !== S) return;
    audio.sfx('click');
    page.filter = 'all';
    page.selection = id;
    render();
    focusEntry(root.querySelector(`[data-arc-id="${id}"]`));
  };

  const selectChapter = idx => {
    page.filter = 'all';
    audio.sfx('tab');
    render();
    const card = root.querySelector(`[data-ch-idx="${idx}"]`);
    focusEntry(card?.querySelector('button'));
    card?.scrollIntoView({ block: 'nearest' });
  };

  const render = () => {
    if (!alive || source !== S) return;
    const index = chapterIndex();
    const current = index.find(tab => tab.id === activeTab);
    page.selection ||= activeTab === 'web' ? 'man' : recentArc(current.arcs)?.id || current.arcs.find(a => a.hasUnread)?.arc.id || current.arcs[0]?.arc.id;
    const curHubKey = `${activeTab}:${page.selection}`;
    const sameHubView = lastHubKey === curHubKey;
    lastHubKey = curHubKey;
    const prevListScroll = root.querySelector('.gal-arc-list')?.scrollTop ?? 0;
    const prevDetailScroll = sameHubView ? (root.querySelector('.gal-arc-detail')?.scrollTop ?? 0) : 0;
    const activeEl = root.contains?.(document.activeElement) ? document.activeElement : null;
    const focusAttr = activeEl ? ['data-gal-tab', 'data-arc-id', 'data-web-npc', 'data-focus-npc', 'data-open-bond', 'data-jump-arc', 'data-open-web-npc', 'data-ch-filter', 'data-play-ch', 'data-ch-lead', 'data-ch-stamp', 'data-ch-lock-act', 'data-ch-route', 'data-story-archive', 'data-gal-cast', 'data-gal-tutorial', 'data-gal-open-bookshelf'].find((a) => activeEl.hasAttribute(a)) : null;
    const focusVal = focusAttr ? activeEl.getAttribute(focusAttr) : null;
    const restoreHubView = () => {
      const nextList = root.querySelector('.gal-arc-list');
      if (nextList) {
        if (sameHubView) nextList.scrollTop = prevListScroll;
        else nextList.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' });
      }
      if (sameHubView) {
        const nextDetail = root.querySelector('.gal-arc-detail');
        if (nextDetail && prevDetailScroll) nextDetail.scrollTop = prevDetailScroll;
      }
      if (sameHubView && focusAttr && focusVal !== null) {
        const nextFocus = root.querySelector(`[${focusAttr}="${focusVal}"]`);
        nextFocus?.focus?.({ preventScroll: true });
      }
    };
    const header = guideHeader(index, activeTab, {
      back: hubHistory.length > 0 && popHubHistory,
      select: selectTab,
      shelf: app?.view?.homeInteractions?.openBookshelfReader && (() => nested('[data-gal-open-bookshelf]', back => {
        app.view.homeInteractions.openBookshelfReader({ source: 'theater', onBack: back, backLabel: '剧场' });
      })),
    });
    if (activeTab === 'web') {
      root.replaceChildren(...header, renderWebBody());
      restoreHubView();
      return;
    }
    const slice = activeTab === 'slice';
    let tabArcs = current.arcs;
    if (slice && page.cast !== 'all') {
      const matches = tabArcs.filter(s => sliceCast(s.arc).has(page.cast));
      if (matches.length) tabArcs = matches;
      else page.cast = 'all';
    }
    const curSum = tabArcs.find(s => s.arc.id === page.selection) || tabArcs[0];
    const arc = curSum.arc;
    page.selection = arc.id;
    root.replaceChildren(...header,
      h('div', { class: 'gal-hub-body', id: `gal-panel-${activeTab}`, role: 'tabpanel', 'aria-labelledby': `gal-tab-${activeTab}` },
        h('aside', { class: 'gal-arc-index' },
          slice && slicePicker(current.arcs, page.cast, selectCast),
          volumeList(tabArcs, arc.id, galPortrait, selectArc)),
        storyChapterNotebook(curSum, page.filter, {
          state: S, portrait: galPortrait, run: runChapter, jump: selectChapter,
          residents: new Set(index.find(t => t.id === 'resident').arcs.map(s => s.arc.npcId)),
          visitors: new Set(index.find(t => t.id === 'visitor').arcs.map(s => s.arc.npcId)),
          tasks: !!ui.taskPanel,
          filter: id => {
            audio.sfx('tab');
            page.filter = id;
            render();
            focusEntry(root.querySelector(`[data-ch-filter="${id}"]`));
          },
          help: ui.tutorial && (id => nested(`[data-gal-tutorial="${id}"]`, back => {
            ui.tutorial(id, true, { onBack: back, backLabel: '剧场目录' });
          })),
          openWeb: WEB_NPC_ORDER.includes(arc.npcId) && (() => {
            audio.sfx('tab');
            pushHubHistory(`[data-open-web-npc="${arc.npcId}"]`);
            enterTab('web', arc.npcId);
            render();
            focusEntry(root.querySelector(`[data-web-npc="${arc.npcId}"]`));
          }),
        })));
    restoreHubView();
  };

  render();
  offUpdate = bus.on('galStoryUpdated', render);
  modalRef = ui.modal(root, {
    ariaLabel: '海湾剧情剧场',
    cls: 'live-modal gal-hub-modal',
    onBack: backOpts.onBack,
    backLabel: backOpts.backLabel,
    onEscape: () => popHubHistory(),
    onClose: () => {
      alive = false;
      offUpdate?.();
      offReplace?.();
    },
  });
  if (backOpts.focusSelector) focusEntry(root.querySelector(backOpts.focusSelector) || root.querySelector('[data-ch-lead]'));
  else root.querySelector('.gal-arc-list .on')?.scrollIntoView?.({ block: 'nearest' });
  offReplace = bus.on('stateReplaced', () => modalRef?.close(true));
  return modalRef;
}
