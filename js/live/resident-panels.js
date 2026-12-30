// 原创居民的常驻活动界面。旧委托/聊天仍走原入口，活动奖励独立记账。
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { app } from '../core/app.js';
import { S, bus, FRIEND_AT } from '../core/state.js';
import { STYLES, CLOTH, SETS } from '../data.js';
import { clothIcon, fishIco, seedIco, npcIco } from '../core/icons.js';
import { ui, priceTag } from '../ui/ui.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { canMeet, guideToPerson } from './story-meetups.js';
import { residentLife } from './residents.js';
import { residentRequests } from './resident-requests-view.js';
import { mountResidentPerformance } from './resident-performance-play.js';
import { residentFieldworkBody } from './resident-fieldwork-panel.js';
import { residentFishingBody } from './resident-fishing-panel.js';
import { buildPanel } from './panels.js';
import { holdResidentForReading } from '../world/town/residents.js';
import { storyArcSummary } from '../shared/story-galgame.js';
import { dailyDateKey } from '../features/daily/rules.js';
import { openStoryScene, openStoryHub } from './story-theater.js';
import { booksForNpc, CHAPTER_TALKS, foundTalks, markTalked } from '../shared/book-shelf.js';
import { residentObservation } from './resident-observation.js';
import { residentScrapbook } from './resident-scrapbook.js';
import { svg } from '../ui/components/svg.js';
import { panelArt } from '../ui/components/panel-art.js';
import { RESIDENT_TONE, residentSay, residentTip, pickArt } from './resident-page-parts.js';

const click = (fn) => (e) => { audio.init(); audio.sfx('click'); fn(e); };
const note = (text) => h('p', { class: 'res-note' }, text);

const ACTIVITY = { man: '面包试烤', he: '采风巡田', shi: '垂钓观察', xu: '穿搭点评', nuo: '剪报典藏', qi: '月下合奏' };

function activityPlan(id, d) {
  if (d.kind === 'task') {
    const status = {
      claimed: ['已收回礼', 'done', '明天再来'],
      ready: ['待领回礼', 'ready', '记录已齐'],
      doing: ['记录中', 'active', d.steps?.map(s => `${s.cur}/${s.need}`).join(' · ') || '继续同行'],
      locked: ['待建工坊', 'locked', '看工地'],
    };
    if (d.fieldwork?.plan?.valid === false && d.state === 'doing') return ['需改选', 'locked', '重选地块'];
    return status[d.state] || ['可邀约', 'offer', { he: '选地块', shi: '选鱼讯', man: '开始记录' }[id]];
  }
  if (d.kind === 'review') {
    return d.history.some(entry => entry.day === d.day) ? ['已点评', 'done', '可更新'] : ['可邀约', 'offer', '看搭配'];
  }
  if (d.kind === 'album') {
    if (!d.set) return ['待换装', 'locked', '凑齐三件'];
    return d.recorded ? ['已收录', 'done', `已贴 ${d.items.length} 套`] : ['可收录', 'ready', '贴新一页'];
  }
  if (d.completed) return ['已收藏', 'done', '回看诗签'];
  return d.night ? ['可合奏', 'ready', '听夜曲'] : ['等入夜', 'locked', '准备曲目'];
}

function residentInviteMeta(id, d) {
  const affinity = Math.max(0, Math.trunc(Number(S.npc?.[id]?.t) || 0));
  const talkedToday = S.npc?.[id]?.day === dailyDateKey(new Date());
  const styleName = STYLES[d.npc.like]?.name || '温润';
  const styleColor = STYLES[d.npc.like]?.color || '#d88c5a';
  const [badge, tone, action] = activityPlan(id, d);
  return { affinity, talkedToday, styleName, styleColor, badge, tone, action };
}

export function residentHub(game, opts = {}) {
  const pendingBack = !opts.onBack && ui._pendingModalBack;
  if (pendingBack) ui._pendingModalBack = null;
  const backOpts = pendingBack ? { ...opts, onBack: pendingBack.onBack, backLabel: pendingBack.backLabel } : opts;
  const source = S;
  let modal;
  const roster = residentLife.list().map(n => ({ ...n, meta: residentInviteMeta(n.id, residentLife.data(n.id)) }));
  const spoken = roster.filter(n => n.meta.talkedToday).length;
  let wake;
  const count = h('span', { class: 'chip', role: 'status' });
  const grid = h('div', { class: 'res-grid', onkeydown: navigateButtonGrid });
  const toggle = h('button', {
    type: 'button', class: 'btn sm alt', 'data-act': 'resident-requests',
    onclick: click(() => {
      if (source === S && !modal.veil?._closed && body.isConnected) render(!isRequests());
    })
  });
  const title = h('h2', {});
  const isRequests = () => toggle.getAttribute('aria-pressed') === 'true';
  const open = (selector, action) => click(event => {
    if (source !== S || modal.veil?._closed || !body.contains(event.currentTarget)) return;
    modal.close(true);
    const requests = isRequests();
    ui.withBack(() => residentHub(game, { ...backOpts, requests, focusSelector: selector }), requests ? '委托总览' : '居民日常', action);
  });
  const body = h('div', { class: 'res-hub res-list' },
    h('div', { class: 'res-hub-head' },
      title,
      count, toggle,
      h('button', {
        type: 'button', class: 'btn sm gold', 'data-act': 'story-hub',
        onclick: open('[data-act="story-hub"]', () => openStoryHub('resident')),
      }, '剧情剧场')),
    grid);

  function render(requests) {
    const summary = residentRequests(roster);
    title.textContent = requests ? '委托总览' : '居民通讯录';
    toggle.setAttribute('aria-pressed', String(requests));
    const label = summary.ready ? '委托 · ' + summary.ready + ' 可交' : '委托总览';
    toggle.textContent = requests ? '居民日常' : label;
    count.textContent = requests ? '可交 ' + summary.ready + ' · 进行中 ' + summary.active : '今日聊过 ' + spoken + '/' + roster.length + ' 位';
    clearTimeout(wake);
    if (requests && Number.isFinite(summary.wait)) {
      wake = setTimeout(() => {
        if (source !== S || modal.veil?._closed || !body.isConnected) return;
        const id = grid.contains(document.activeElement) && document.activeElement.dataset.resident;
        render(true);
        if (id) grid.querySelector('[data-resident="' + id + '"]')?.focus({ preventScroll: true });
      }, Math.min(86400, Math.max(1, summary.wait)) * 1000);
    }
    grid.replaceChildren(...roster.map(n => {
      const { affinity, styleName, styleColor, talkedToday } = n.meta;
      const view = requests ? summary.items.get(n.id) : {
        ...n.meta, title: ACTIVITY[n.id], note: '偏爱' + styleName + ' · ' + (talkedToday ? '今日聊过' : '还没打招呼')
      };
      const choose = requests ? () => ui.reqPanel(n.id) : () => residentPanel(n.id, game);
      return h('button', {
        type: 'button', class: 'bigcard res-bento-card res-card', 'data-resident': n.id,
        [requests ? 'data-request-state' : 'data-activity-state']: view.tone,
        style: { '--c': styleColor }, title: view.note,
        onclick: open('[data-resident="' + n.id + '"]', choose)
      },
      h('span', { class: 'res-card-top' },
        h('img', { class: 'res-card-ava', src: npcIco(n.id), alt: '' }),
        h('span', { class: 'res-card-meta' },
          h('b', {}, n.name), h('small', {}, '亲密 ' + affinity)),
        h('span', { class: 'res-card-badge tone-' + view.tone }, view.badge)),
      h('span', { class: 'res-card-sub' }, h('b', {}, view.title), h('span', {}, view.action)),
      h('span', { class: 'res-card-foot' }, view.note));
    }));
  }
  render(!!opts.requests);
  const offReplace = bus.on('stateReplaced', () => modal?.close(true));
  modal = ui.modal(body, { cls: 'live-modal res-list-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel, onClose: () => { clearTimeout(wake); offReplace(); } });
  if (backOpts.focusSelector) body.querySelector(backOpts.focusSelector)?.focus();
  return modal;
}

export function residentPanel(id, game, opts = {}) {
  const pendingBack = (!opts.onBack && ui._pendingModalBack) ? ui._pendingModalBack : null;
  if (pendingBack) ui._pendingModalBack = null;
  const backOpts = pendingBack ? { ...opts, onBack: pendingBack.onBack, backLabel: pendingBack.backLabel } : opts;
  let data = residentLife.data(id);
  if (!data) { ui.toast('没有这位居民的活动'); return null; }
  const body = h('div', { class: 'res-panel res-detail', 'data-resident': id, onkeydown: (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    if (e.target?.closest?.('input, textarea, select') || e.defaultPrevented) return;
    const isVert = e.key === 'ArrowUp' || e.key === 'ArrowDown';
    const row = e.target?.closest?.(isVert ? '.res-field-targets, .res-fishing-focuses, .res-fishing-samples, [data-nuo-pick]' : '.row, .res-field-routes, .res-field-targets, .res-fishing-focuses, .res-fishing-samples, [data-nuo-pick]');
    if (!row) return;
    const btns = [...row.querySelectorAll('button:not(:disabled)')];
    const idx = btns.indexOf(e.target?.closest?.('button'));
    if (idx < 0 || btns.length < 2) return;
    e.preventDefault();
    audio.sfx('tab');
    btns[(idx + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length]?.focus();
  } });
  const source = S;
  let modal, signature = '', listening = null, closed = false, releaseReading = null;
  const fieldDraft = { route: '', selection: null, missing: null, editing: false };
  const observationDraft = { day: '', index: 0, answer: null };
  const fishingDraft = { focus: 'steady', sample: null, editing: false, planId: null };
  const scrapDraft = { title: null, pending: null, composing: false };
  const isCurrent = () => !closed && S === source && body.isConnected;
  const click = fn => e => { if (!isCurrent() || !body.contains(e.currentTarget)) return; audio.init(); audio.sfx('click'); fn(e); };
  const showResult = (result, success) => {
    if (!isCurrent()) return;
    ui.toast(result?.ok ? success || result.message || result.note : result?.message || result?.note || '这份记录还没有保存好，请再试一次。', result?.ok ? { kind: 'live-reward' } : {});
    render();
  };
  const stopSong = () => {
    if (!listening) return;
    listening.player?.dispose();
    residentLife.cancelPerformance(listening.token);
    if (audio.mode === 'resident_qi') { audio.startMusic(listening.mode || 'town'); if (app.suspended || listening.musicPaused) audio.pauseMusic(); }
    listening = null;
  };
  const nearbyNpc = () => {
    if (!canMeet(game) || game.town.zone !== 'town') return null;
    const n = game.town.npcs.find((p) => p.def.id === id);
    return n && n.ch.root.position.distanceTo(game.town.pos) < 3 ? n : null;
  };
  const go = (fn, focusSelector = null) => click(() => { modal.close(true); ui.withBack(() => residentPanel(id, game, focusSelector ? { ...backOpts, focusSelector } : backOpts), data?.npc?.name || data?.title || '居民日常', fn); });
  const returnFromSong = () => {
    const entry = listening?.entry;
    stopSong();
    render();
    const button = body.querySelector(`[data-act="${entry}"]`);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };
  const finishSong = () => {
    if (!isCurrent() || !listening) return { ok: false };
    const reward = residentLife.finishPerformance(listening.token);
    if (!reward?.ok) return reward;
    returnFromSong();
    ui.toast(reward.coins ? `七弦把你们的见闻收成诗签：+${reward.coins} 噗灵` : '夜曲唱完了，今天收藏的诗签仍好好留着。', { kind: 'live-reward' });
    return reward;
  };
  const beginSong = (mode = 'listen') => {
    if (!isCurrent() || listening) return;
    if (game.busy || app.view !== game.town || game.town.zone !== 'town') { ui.toast('回到小镇，再来听这段夜曲。'); return; }
    const token = residentLife.beginPerformance(mode);
    if (!token) { ui.toast('夜曲在小镇的夜间开始；现实时间不受限制。'); return; }
    const entry = mode === 'echo' ? 'perform-echo' : 'perform';
    const session = { token, entry, mode: audio.mode, musicPaused: audio.musicPaused, zone: game.town.zone, player: null };
    listening = session;
    audio.startMusic('resident_qi');
    // The old scroll position can hide every cue while the timer is already running.
    body.replaceChildren();
    session.player = mountResidentPerformance(body, { token,
      isCurrent: () => isCurrent() && listening === session && app.view === game.town && game.town.zone === session.zone && !game.busy,
      onFinish: finishSong, onInvalid: () => {
        if (!isCurrent() || listening !== session) return;
        returnFromSong();
        ui.toast('这段夜曲已经暂停，重新开始就好。');
      } });
    body.scrollTop = 0;
    const paper = body.closest('.modal-body');
    if (paper) paper.scrollTop = 0;
  };
  const taskBody = (d) => {
    if (id === 'shi' && d.fishingJournal && !d.fishingJournal.legacy) {
      const task = JSON.stringify(S.live.residents.tasks.shi || null);
      const fishingClick = fn => click(() => {
        if (JSON.stringify(S.live.residents.tasks.shi || null) !== task || residentLife.data('shi').day !== d.day) return;
        fn();
      });
      return residentFishingBody(d, { draft: fishingDraft, click: fishingClick, render,
        start: focus => { const result = residentLife.startFishingJournal(focus); if (result.ok) fishingDraft.editing = false; showResult(result); },
        claim: sample => showResult(residentLife.claim('shi', { sample })),
        go: () => { modal.close(true); ui.withBack(() => residentPanel(id, game, backOpts), data?.npc?.name || data?.title || '居民日常', () => game.openShop('fish')); } });
    }
    if (id === 'he' && d.fieldwork && !d.fieldwork.legacy) {
      const task = JSON.stringify(S.live.residents.tasks.he || null);
      const fieldClick = fn => click(() => {
        const latest = residentLife.data('he');
        if (JSON.stringify(S.live.residents.tasks.he || null) !== task || latest.day !== d.day) return render();
        fn(latest.fieldwork);
      });
      return residentFieldworkBody(d, { draft: fieldDraft, click: fieldClick, render,
        start: (route, key) => { const result = residentLife.startFieldwork(route, key); if (result.ok) fieldDraft.editing = false; showResult(result); },
        claim: () => showResult(residentLife.claim('he')),
        go: target => { modal.close(true); game.homesteadWorld.visitFarm({ target }); },
        visitHome: () => { modal.close(true); game.travel('home'); },
        preparePlot: () => { modal.close(true); game.homesteadWorld.buildFurniture('plot', 'home'); } });
    }
    const reward = d.reward.seed ? h('span', { class: 'res-seed' }, h('img', { src: seedIco(d.reward.seed), alt: '' }), '郁金香种子 ×' + d.reward.n) : priceTag(d.reward.coins);
    const btn = d.state === 'locked' ? h('button', { type: 'button', class: 'btn alt sm', onclick: go(() => buildPanel()) }, '查看面包房工地')
      : d.state === 'offer' ? h('button', { type: 'button', class: 'btn', 'data-act': 'start', onclick: click(() => showResult(residentLife.start(id))) }, '开始今日记录')
      : d.state === 'ready' ? h('button', { type: 'button', class: 'btn gold', 'data-act': 'claim', onclick: click(() => showResult(residentLife.claim(id))) }, '领取反馈')
      : h('button', { type: 'button', class: 'btn alt', disabled: true }, d.state === 'claimed' ? '今天已完成' : '正在记录');
    const extra = [];
    if (d.field) extra.push(h('div', { class: 'res-facts bento-stat-bar' }, ['地块 ' + d.field.plots, '空田 ' + d.field.empty, '缺水 ' + d.field.thirsty, '可收获 ' + d.field.ripe].map((x) => h('span', { class: 'chip' }, x))));
    if (d.shop) extra.push(note(`今日完美出炉 ${d.shop.todayPerfect} 份 · 面包房 Lv.${d.shop.lv}。${d.state === 'locked' ? '先把面包房建好，再一起练习。' : '火候稳一点，试烤记录就会多一点。'}`));
    if (d.fish) extra.push(h('div', { class: 'res-fish' }, d.fish.map((f) => h('div', { class: 'bento-tile' + (f.count ? '' : ' unknown bento-tile--muted') }, h('img', { src: fishIco(f.id), alt: '' }), h('b', {}, f.count ? f.name : '待记录'), h('small', {}, f.count ? `累计 ${fmt(f.count)} 条` : '成功抓获后收录')))), note('抓上船的鱼都会记在这里。还没见过的，等下一钩出水再认。'));
    return h('div', {}, residentSay(id, d.intro),
      h('div', { class: 'res-steps bento-row-card' }, d.steps.map((s) => h('div', { class: 'bento-row-card' }, h('span', {}, s.text), h('b', {}, `${s.cur}/${s.need}`)))),
      h('div', { class: 'row res-actions bento-row-card' }, h('span', { class: 'res-reward' }, '今日反馈 ', reward), btn),
      h('div', { class: 'row' }, id === 'man' && d.state !== 'locked' && h('button', { type: 'button', class: 'btn alt sm', onclick: go(() => game.openShop('bakery')) }, '去烘焙'),
        id === 'he' && h('button', { type: 'button', class: 'btn alt sm', onclick: go(() => game.travel('home')) }, '查看后院'),
        id === 'shi' && h('button', { type: 'button', class: 'btn alt sm', onclick: go(() => game.openShop('fish')) }, '去钓场')),
      ...extra, residentTip('从接下记录后开始计算，小镇清晨 5 点更新。'));
  };
  const reviewBody = (d) => h('div', {},
    residentSay(id, d.review.lines),
    h('div', { class: 'res-facts bento-stat-bar' }, d.review.shops.map((sh) => h('span', { class: 'chip' + (sh.pct > 0 ? ' up' : '') }, `${sh.name} +${sh.pct}%`))),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', 'data-act': 'review', onclick: click(() => showResult(residentLife.saveReview())) }, d.history.some(r => r.day === d.day) ? '更新今日点评' : '保存今日点评'),
      h('button', { type: 'button', class: 'btn alt', onclick: go(() => game.openWardrobe('closet')) }, '去衣橱试试')),
    residentTip('同一天再来，阿絮会用新点评替换上一条。最近七次都会留在手记里。'),
    h('details', { class: 'res-history bento-row-card' }, h('summary', {}, `近期点评（${d.history.length}/7）`), d.history.map((r) => h('p', {}, h('b', {}, r.day + ' · '), r.lines.join(' ')))));
  const albumBody = (d) => h('div', {},
    residentSay(id, '发型、连衣裙和鞋子穿成一套，就能贴进剪报册。'),
    h('div', { class: 'row res-outfit' }, CLOTH[S.outfit?.dress] && h('img', { src: clothIcon(S.outfit.dress), alt: '' }), h('span', {}, d.set ? `当前：${SETS[d.set].name}` : '当前主件还不是完整同套'),
      h('button', { type: 'button', class: 'btn' + (d.recorded ? ' alt' : ' gold'), disabled: !d.set || d.recorded, 'data-act': 'album', onclick: click(() => showResult(residentLife.showOutfit())) }, d.recorded ? '这套已收录' : '贴进剪报册 +40'),
      h('button', { type: 'button', class: 'btn alt sm', 'data-act': 'album-dress', onclick: go(() => game.openWardrobe('closet'), '[data-act="album-dress"]') }, '去衣橱配一套')),
    h('div', { class: 'res-album' }, d.items.map((item) => h('div', { class: 'bento-tile' }, CLOTH[item.outfit?.dress] && h('img', { src: clothIcon(item.outfit.dress), alt: '' }), h('b', {}, item.name), h('small', {}, item.day)))),
    residentTip('每套只收录一次，初始套装也算。', '新搭配的名字和展示日期会留在这里，随时都可以翻看。'));
  const poemBody = (d) => {
    const today = d.history.find(p => p.day === d.day), shown = today || d.preview;
    const phaseLabel = d.completed ? '今夜诗签已典藏' : d.night ? '夜风正好 · 可合奏' : '白昼备曲 · 入夜开演';
    return h('div', {},
      h('p', { class: 'res-companion-phase' + (d.completed ? ' done' : d.night ? ' ready' : '') }, phaseLabel),
      d.recentResponse && h('div', { class: 'res-speech res-return bento-row-card', 'data-resident-return': '' }, h('b', {}, '七弦还记得'), h('p', {}, d.recentResponse)),
      residentSay(id, '夜里风轻，把今天的种田、钓鱼和忙碌收成一首歌。'),
      h('div', { class: 'res-verses bento-row-card', 'data-resident-poem': '' }, h('b', {}, today ? '今天收藏的诗签' : '今晚的见闻'), shown.lines.map(line => h('p', {}, line))),
      h('div', { class: 'res-facts bento-stat-bar', 'data-poem-counts': '' }, h('span', { class: 'chip' }, today ? '写下时的见闻' : '当前见闻'), [['打工', 'plays'], ['浇水', 'watered'], ['收获', 'harvested'], ['钓鱼', 'fish_caught']].map(([label, key]) => h('span', { class: 'chip' }, `${label} ${shown.counts?.[key] || 0}`))),
      h('div', { class: 'row res-performance-choices' },
        h('button', { type: 'button', class: 'btn gold', 'data-act': 'perform-echo', disabled: !d.night, onclick: click(() => beginSong('echo')) }, d.night ? '一起把夜曲接下去' : '等小镇入夜再开始'),
        h('button', { type: 'button', class: 'btn alt sm', 'data-act': 'perform', disabled: !d.night, onclick: click(() => beginSong('listen')) }, '只听一会儿 · 6秒')),
      h('p', { class: 'res-reward res-poem-reward bento-row-card' },
        h('span', { class: 'res-reward-main' }, '每日回礼 · 诗签与 50 噗灵'),
        h('span', { class: 'res-reward-state' }, d.completed ? '今日回礼已入袋 ✓' : '完成合奏或聆听后领取')),
      residentTip('可以静静听，也可以轻敲三句回应，再挑一句自己的结尾。', d.completed ? '今天的诗签与50噗灵已收好。重听可以试不同回应，不再奖励，也不改写已收藏的结尾。' : '小镇入夜后开始。合奏或聆听都能收藏诗签，中途离开也可重来。'),
      h('details', { class: 'res-history bento-row-card' }, h('summary', {}, `收藏的诗签（${d.history.length}/7）`), d.history.map(p => h('article', { class: 'res-poem-entry bento-row-card' }, h('b', {}, p.day),
        h('small', {}, p.performance?.mode === 'echo' ? '一起接完的夜曲' : '静静听过的夜曲'), p.lines.map(line => h('p', {}, line))))));
  };
  // 六位居民各自的小玩法：每位一块不同内容，不做同一模板换名字。
  const slicePanel = (npcId) => {
    const s = residentLife.slice(npcId);
    if (!s) return null;
    const act = (action) => showResult(residentLife.sliceAction(npcId, action));
    const picker = (label, items, current, dataKey) => h('div', { class: 'res-slice-row bento-row-card' },
      h('b', {}, label),
      h('div', { class: 'row', style: { gap: '.3rem', flexWrap: 'wrap' } },
        ...items.map(raw => {
          const value = raw && typeof raw === 'object' ? raw.id : raw;
          const name = raw && typeof raw === 'object' ? raw.name || raw.theme : raw;
          return h('button', {
            type: 'button', class: 'btn alt sm res-slice-pick bento-tile', 'data-slice-pick': `${dataKey}:${value}`,
            'aria-pressed': String(current === value),
            onclick: click(() => act({ type: dataKey, id: value }))
          }, pickArt(value), name);
        })));
    const card = (title, hint, ...children) => h('section', { class: 'res-slice bento-row-card', 'data-slice': npcId },
      h('div', { class: 'res-slice-head bento-stat-bar' }, h('b', {}, title), hint ? h('span', { class: 'fine' }, hint) : null),
      ...children.filter(Boolean));
    if (npcId === 'man') {
      const focus = {
        bread: s.reserved ? `本机关卡已留出「${s.bread}」的候选位，开店时记得选它。` : `今天点名「${s.bread}」。点「指定面包」把它放进本机关卡的备烤候选。`,
        heat: `今天最多连续 ${s.bestChain} 份完美出炉。`,
        guest: `今天已趁热送出 ${s.hot} 单。`,
      };
      const bakeLabel = !s.perfect ? '完美出炉后可记' : s.recorded ? '今天的成绩已记下' : s.sameDay ? '更新今天的卡' : '记下这一炉';
      return card('试烤练习', `连续 ${s.streak} 天 · 今日 ${s.perfect} 份完美`, picker('今天练什么', s.drills, s.drill.id, 'drill'),
        residentSay(npcId, s.drill.desc + focus[s.drill.id], h('p', { 'data-bake-advice': '' }, s.advice), s.progress.text),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn alt sm', 'data-bake-card': '', disabled: !s.perfect || s.recorded, onclick: click(() => act({ type: 'bake', day: s.day })) }, bakeLabel),
          h('button', { type: 'button', class: 'btn alt sm', onclick: go(() => game.openShop('bakery')) }, '去面包房练')),
        s.cards.length ? h('div', { class: 'res-slice-list bento-row-card', 'data-bake-cards': '' }, ...s.cards.slice(0, 4).map((entry, i) => h('p', i === 0 ? { tabindex: '-1', 'data-bake-latest': '' } : {}, entry.day ? entry.day + ' · ' : '', entry.line || entry.bread || '出炉卡'))) : null,
        s.story ? h('p', { class: 'res-note res-slice-story' }, `${s.story.title}：${s.story.text}`) : null,
        h('p', { class: 'fine res-side-note' }, svg('tea'), s.tea.text));
    }
    if (npcId === 'he') {
      return card('巡田手记', `连续 ${s.streak} 天 · 精选 ${s.pinned.length}/3`, picker('观察主题', s.topics, s.theme, 'theme'),
        residentSay(npcId, s.talk),
        h('div', { class: 'res-slice-list bento-row-card', 'data-he-diagnose': '' },
          ...s.diagnose.slice(0, 4).map(item => h('p', {}, `第 ${item.ordinal} 块田：${item.text}`))),
        h('div', { class: 'row', style: { gap: '.3rem', flexWrap: 'wrap' } },
          ...s.routes.map(route => h('span', { class: 'chip' }, `${route.name}·${route.level}`))),
        residentTip(s.beforeAfter, s.kitchen, s.revisit),
        h('div', { class: 'row', style: { gap: '.35rem', flexWrap: 'wrap' } },
          h('button', { type: 'button', class: 'btn alt sm', 'data-he-pin': '', disabled: !s.pinnedToday && s.pinned.length >= 3, onclick: click(() => act({ type: 'pin', day: s.day })) },
            s.pinnedToday ? '今天移出精选' : s.pinned.length >= 3 ? '精选满 3 页' : '把今天收进精选'),
          h('button', { type: 'button', class: 'btn alt sm', 'data-he-note': '', disabled: s.noted, onclick: click(() => act({ type: 'note', route: 'water' })) }, s.noted ? '今天的对照记过了' : '记一页对照')),
        s.pinned.length ? h('div', { class: 'row res-pinned', 'data-he-pinned': '' }, h('span', { class: 'fine' }, '精选页'),
          ...s.pinned.map(day => h('button', { type: 'button', class: 'btn alt sm', 'aria-label': `把${day}移出精选`, onclick: click(() => act({ type: 'pin', day })) }, `${day} ×`))) : null);
    }
    if (npcId === 'xu') {
      return card('搭配点评', `${s.stage.name} · 手记 ${s.notes.length}/7`, picker('今天的情境', s.briefs, s.brief.id, 'brief'),
        residentSay(npcId, s.brief.occasion, h('p', { 'data-xu-observe': '' }, s.observation.line)),
        residentTip(s.taste.text, s.compare.text, s.stage.note),
        s.notes.length ? h('details', { class: 'res-history bento-row-card', 'data-xu-notes': '' }, h('summary', {}, `搭配手记（${s.notes.length}/7）`),
          ...s.notes.slice(0, 5).map(note => h('article', { class: 'res-slice-page bento-row-card' },
            h('b', {}, `${note.day} · ${note.theme}`),
            h('p', {}, `${note.color} · ${note.material}${note.score ? ' · ' + (STYLES[note.score]?.name || note.score) : ''}`)))) : null,
        s.alternatives.length ? h('p', { class: 'fine' }, `已拥有的可行替换：${s.alternatives.map(a => a.name).join('、')}`) : null,
        h('div', { class: 'row', style: { gap: '.35rem', flexWrap: 'wrap' } },
          h('button', { type: 'button', class: 'btn alt sm', 'data-xu-note': '', disabled: s.noted, onclick: click(() => act({ type: 'note' })) }, s.noted ? '这身记过了' : '记下这次点评'),
          h('button', { type: 'button', class: 'btn alt sm', onclick: go(() => game.openWardrobe('closet')) }, '去衣橱改一身')));
    }
    if (npcId === 'shi') {
      const track = fish => {
        const result = residentLife.sliceAction('shi', { type: 'track', id: fish });
        if (!result.ok) return showResult(result);
        render();
        body.querySelector('[data-fish-clue]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      };
      return residentObservation(s, { draft: observationDraft, act, click, render, card, isCurrent, track });
    }
    if (npcId === 'nuo') {
      const saveTitle = value => {
        const result = residentLife.sliceAction('nuo', { type: 'title', value });
        if (!result.ok) ui.toast(result.message);
        return result.ok;
      };
      return residentScrapbook(s, { draft: scrapDraft, act, click, card, picker, saveTitle, isCurrent, render, toast: message => ui.toast(message) });
    }
    return card('月下诗签', `${s.melody.name} · ${s.beat}${s.duet ? ' · 同屏轮流' : ''}`,
      picker('这段旋律', s.melodies, s.melody.id, 'melody'),
      residentSay(npcId, h('p', { 'data-qi-sentence': '' }, `正在唱：${s.sentence}`)),
      h('div', { class: 'res-slice-row bento-row-card' }, h('b', {}, '接一句'),
        h('div', { class: 'row', style: { gap: '.3rem', flexWrap: 'wrap' } },
          ...s.words.map(word => h('button', {
            type: 'button', class: 'btn alt sm bento-tile', 'data-qi-word': word.id,
            onclick: click(() => act({ type: 'line', text: word.line }))
          }, word.name)))),
      h('div', { class: 'row', style: { gap: '.3rem', flexWrap: 'wrap' } },
        ...s.endings.map(ending => h('button', {
          type: 'button', class: 'btn alt sm bento-tile', 'data-qi-ending': ending.id,
          onclick: click(() => act({ type: 'line', text: ending.text }))
        }, ending.text))),
      h('p', { class: 'fine' }, s.causality.text),
      h('div', { class: 'row', style: { gap: '.35rem', flexWrap: 'wrap' } },
        h('button', { type: 'button', class: 'btn alt sm', 'data-qi-duet': '', 'aria-pressed': String(s.duet), onclick: click(() => act({ type: 'duet' })) }, s.duet ? '关掉同屏轮流' : '同屏轮流接句'),
        h('button', { type: 'button', class: 'btn alt sm', 'data-qi-wall': '', onclick: click(() => act({ type: 'wall', day: s.day })) }, s.wall.includes(s.day) ? '从书架边取下' : '把今天的诗签挂上墙')),
      h('p', { class: 'fine' }, `留下的句子：${s.lines.map(line => line.text).slice(0, 2).join(' / ') || '还没有'} · 书架边 ${s.wall.length}/6`));
  };
  const shelfBody = (npcId) => {
    const books = booksForNpc(npcId);
    const talks = foundTalks(S).filter((t) => t.npc === npcId);
    const talkIds = new Set(talks.map((t) => t.id));
    const pending = CHAPTER_TALKS.filter((t) => t.npc === npcId && !talkIds.has(t.id));
    if (!books.length) return null;
    const openBook = (book, chapterIndex) => {
      // 不关闭档案本身：阅读器叠在上面，关掉书就回到这张居民档案。
      const reader = game.town?.homeInteractions?.openBookshelfReader;
      if (typeof reader !== 'function') { ui.toast('回到小镇，在自己家里的书架前翻开这本书。'); return; }
      reader({ source: 'resident', initialBookId: book.id, chapterIndex: Number.isFinite(chapterIndex) ? chapterIndex : 0 });
    };
    return h('div', { class: 'res-shelf bento-row-card', 'data-resident-shelf': npcId },
      h('p', { class: 'res-note' }, talks.length ? `书架话题（${talks.length}/${talks.length + pending.length}）：读到的段落可以拿来问${data.npc.name}。` : `海湾书架里有 ${books.length} 本和${data.npc.name}有关的书，读完相关章节会多出可以聊的话题。`),
      ...talks.map((talk) => h('div', { class: 'row res-shelf-talk-row' },
        h('span', { class: 'chip' }, talk.topic),
        h('span', { class: 'res-shelf-ask' }, talk.ask),
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-resident-talk': talk.id,
          onclick: click(() => { markTalked(S, talk.id); ui.toast(`${data.npc.name}：${talk.reply}`); render(); })
        }, '问一句'),
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-resident-shelf-read': talk.bookId,
          onclick: click(() => { const book = books.find((b) => b.id === talk.bookId); if (book) openBook(book, talk.chapterIndex); })
        }, '重读那一段'))),
      h('div', { class: 'row res-shelf-books' },
        ...books.map((book) => h('button', {
          type: 'button', class: 'btn alt sm res-book', 'data-resident-book': book.id,
          onclick: click(() => openBook(book, 0))
        }, book.shortTitle.slice(0, 9)))));
  };
  const render = () => {
    const scroll = body.scrollTop, focused = body.contains?.(document.activeElement) ? document.activeElement : null;
    const historyEls = [...body.querySelectorAll('details.res-history')];
    const historyOpen = historyEls.map(el => el.open);
    const focusedSummaryIdx = focused?.tagName === 'SUMMARY' ? historyEls.indexOf(focused.parentElement) : -1;
    const focusAttribute = focused && [...focused.attributes].find(a => /^data-(field|fishing|slice|fish|bake|he|xu|nuo|qi|resident|act)/.test(a.name));
    const focus = focusAttribute && { name: focusAttribute.name, value: focusAttribute.value, selStart: focused.selectionStart, selEnd: focused.selectionEnd };
    data = residentLife.data(id); signature = JSON.stringify(data);
    const nearby = !!nearbyNpc();
    const meta = residentInviteMeta(id, data);
    const summary = storyArcSummary(id, S);
    const nextEpisode = summary?.nextUnread?.title;
    const relation = meta.affinity >= FRIEND_AT ? `好朋友 · 亲密 ${meta.affinity}` : `亲密 ${meta.affinity}/${FRIEND_AT}`;
    const tabs = ['he', 'shi', 'qi'], shelfLeft = data.kind === 'album' || data.kind === 'review' || id === 'man'; // 书架放进较短的一栏
    body.replaceChildren(
      h('div', { class: 'reqhead res-bento-head', style: { '--c': meta.styleColor } },
        panelArt('day-' + id, 'res-scene'),
        h('img', { class: 'res-card-ava', src: npcIco(id), alt: '' }),
        h('div', { class: 'res-hero-info' },
          h('div', { class: 'res-hero-title-row' },
            h('h2', {}, data.title),
            h('span', { class: `res-card-badge tone-${meta.tone}` }, meta.badge)),
          h('p', {}, `${data.npc.job} · 偏爱${meta.styleName} · ${data.day}`)),
        h('div', { class: 'res-hero-bento' },
          h('b', {}, svg('heart'), relation),
          h('i', { class: 'res-heart-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.min(100, Math.round(meta.affinity / FRIEND_AT * 100))}%` } })),
          h('span', {}, meta.talkedToday ? '今天聊过了' : '今天还没聊')),
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-act': 'meet', hidden: nearby, disabled: !canMeet(game),
          onclick: click(() => { if (guideToPerson(game, data.npc)) modal.close(true); }),
        }, `找${data.npc.name}`),
        h('button', {
          type: 'button', class: 'btn gold sm', 'data-act': 'chat', hidden: !nearby, disabled: !nearby,
          title: meta.talkedToday ? '今天聊过了，再聊不重复加亲密度' : '和本人聊聊',
          onclick: click(() => {
            const n = nearbyNpc();
            if (!n) { ui.toast('这位伙伴已经走远了，靠近再聊吧。'); render(); return; }
            modal.close(true);
            game.town.talk(n);
          }),
        }, '聊聊')),
      h('div', { class: 'row res-nav' },
        h('button', {
          type: 'button', class: 'btn alt sm', 'data-act': 'req-panel',
          onclick: go(() => ui.reqPanel(id), '[data-act="req-panel"]'),
        }, svg('mail'), '往事与委托'),
        h('button', {
          type: 'button', class: 'btn sm ' + (nextEpisode ? 'gold' : 'alt'),
          'data-act': 'gal-story', title: nextEpisode || summary?.nextLocked?.reqText || '重温故事',
          onclick: go(() => {
            const episode = storyArcSummary(id, S)?.nextUnread;
            if (episode) openStoryScene(id, episode.chIdx);
            else openStoryHub('resident', id);
          }, '[data-act="gal-story"]'),
        }, svg('clapper'), `${nextEpisode ? '新剧情' : '专属剧情'} ${summary?.readCount || 0}/${summary?.totalCount || 0}`),
        h('button', {
          type: 'button', class: 'btn alt sm',
          onclick: click(() => { modal.close(true); residentHub(game, { ...backOpts, focusSelector: `[data-resident="${id}"]` }); }),
        }, svg('users'), '其他居民')),
      h('div', { class: 'res-columns' },
        h('div', { class: 'res-today' }, h('div', { class: 'res-main' }, data.kind === 'task' ? taskBody(data) : data.kind === 'review' ? reviewBody(data) : data.kind === 'album' ? albumBody(data) : poemBody(data)), shelfLeft && shelfBody(id)),
        h('div', { class: 'res-side' }, slicePanel(id), !shelfLeft && shelfBody(id))),
      h('div', { class: 'row res-companion-tiles' },
        ...tabs.filter(target => target !== id).map(target => h('button', {
          type: 'button', class: 'btn alt sm', 'data-companion-tile': target,
          onclick: click(() => { modal.close(true); residentPanel(target, game, backOpts); }),
        }, h('img', { src: npcIco(target), alt: '' }), ACTIVITY[target]))));
    const nextHistoryEls = [...body.querySelectorAll('details.res-history')];
    nextHistoryEls.forEach((el, index) => { el.open = historyOpen[index] || false; });
    body.scrollTop = scroll;
    if (focusedSummaryIdx >= 0) nextHistoryEls[focusedSummaryIdx]?.querySelector('summary')?.focus({ preventScroll: true });
    else if (focus) {
      const fallbacks = {
        'data-fish-study': '[data-fish-next]',
        'data-nuo-event': '[data-nuo-cancel]',
        'data-nuo-cancel': '[data-nuo-event]',
        'data-nuo-replace': '[data-nuo-event]',
        'data-bake-card': '[data-bake-latest]',
        'data-field-change': '[data-field-route], [data-field-cancel-change]',
        'data-field-go': '[data-field-suggest], [data-field-change]',
        'data-field-suggest': '[data-field-target][aria-pressed="true"], [data-field-change]',
        'data-field-cancel-change': '[data-field-change]',
        'data-field-start': '[data-field-suggest], [data-field-target]:not(:disabled), [data-field-claim], [data-field-go]:not(:disabled), [data-field-change], [data-field-cancel-change]',
        'data-fishing-change': '[data-fishing-focus], [data-fishing-cancel-change]',
        'data-fishing-cancel-change': '[data-fishing-change]',
        'data-fishing-start': '[data-fishing-claim], [data-fishing-change], [data-fishing-go]',
      };
      const target = [...body.querySelectorAll(`[${focus.name}]`)].find(el => el.getAttribute(focus.name) === focus.value && !el.disabled)
        || (focus.name === 'data-act' && focus.value === 'start' ? body.querySelector('[data-act="claim"]:not(:disabled), [data-act="go"]:not(:disabled)') : null)
        || (fallbacks[focus.name] ? body.querySelector(fallbacks[focus.name]) : null);
      if (target) {
        target.focus({ preventScroll: true });
        const fieldChanged = focus.name.startsWith('data-field-') && !target.hasAttribute(focus.name);
        if (fieldChanged || ['data-bake-card', 'data-nuo-pin','data-nuo-event','data-nuo-cancel','data-nuo-replace'].includes(focus.name)) {
          target.scrollIntoView({ block: fieldChanged ? 'center' : 'nearest', behavior: 'instant' });
        }
        if (typeof focus.selStart === 'number' && typeof target.setSelectionRange === 'function') {
          try { target.setSelectionRange(focus.selStart, focus.selEnd); } catch {}
        }
      }
    }
  };
  render();
  const refresh = setInterval(() => {
    if (!isCurrent()) { clearInterval(refresh); releaseReading?.(); stopSong(); return; }
    if (app.view !== game.town || game.town.zone !== 'town' || !game.town.active || game.busy) releaseReading?.();
    if (listening && (app.view !== game.town || game.town.zone !== listening.zone || game.busy)) { stopSong(); render(); }
    const chat = body.querySelector('[data-act="chat"]'), meet = body.querySelector('[data-act="meet"]');
    const nearby = !!nearbyNpc();
    if (chat && meet) {
      const focused = document.activeElement;
      chat.disabled = chat.hidden = !nearby;
      meet.disabled = !canMeet(game);
      meet.hidden = nearby;
      if (focused === chat && !nearby) (meet.disabled ? body.querySelector('[data-act="req-panel"]') : meet)?.focus();
      else if (focused === meet && nearby) chat.focus();
    }
    if (!listening && signature !== JSON.stringify(residentLife.data(id))) render();
  }, 1000);
  const offReplace = bus.on('stateReplaced', () => modal?.close(true));
  const offZone = bus.on('zoneChanged', zone => { if (zone !== 'town') releaseReading?.(); });
  modal = ui.modal(body, {
    ribbon: '居民日常',
    cls: 'live-modal res-detail-modal',
    onBack: backOpts.onBack,
    backLabel: backOpts.backLabel,
    onEscape: () => {
      if (listening) { audio.sfx('click'); returnFromSong(); return true; }
      if (scrapDraft.pending) { scrapDraft.pending = null; render(); return true; }
      if (fieldDraft.editing || fishingDraft.editing) { audio.sfx('click'); fieldDraft.editing = false; fishingDraft.editing = false; render(); body.querySelector('[data-field-change], [data-fishing-change]')?.focus?.({ preventScroll: true }); return true; }
      return false;
    },
    onClose: () => { closed = true; releaseReading?.(); clearInterval(refresh); stopSong(); offReplace(); offZone(); }
  });
  const paper = body.closest?.('.modal');
  if (paper?.dataset) paper.dataset.tone = RESIDENT_TONE[id] || 'mint';
  if (backOpts.focusSelector) body.querySelector(backOpts.focusSelector)?.focus();
  // Acquire once on opening: a remote panel must not catch a resident passing by later.
  releaseReading = holdResidentForReading(game.town, nearbyNpc(), () => isCurrent() && !game.busy);
  return modal;
}
