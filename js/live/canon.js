// 原作角色来访：达达（花愿镇搭配师协会）。这是同人作品里的「非官方小镇日常」，任务和台词均为原创，不是原作剧情。
// 规则沿用 canon-record.js 的纯逻辑；这里负责场景里的人、存档、发奖和面板。
// 与原六位居民完全分账：不动 S.npc / S.req / 剧情 / 图鉴，也不走旧的聊天好感流程。
import { cbox, box, group, textPlane, mergeStatic } from '../core/kit.js';
import { S, bus, save, addCoins, getStat } from '../core/state.js';
import { CLOTHES, CLOTH, SHOPS } from '../data.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { Character, DADA_LOOK } from '../models/character.js';
import { npcIco, clothIcon, coinIco } from '../core/icons.js';
import { createRecordRules, RECORD_TASK } from './canon-record.js';
import { archivePanel, vaultPart } from './visitors.js';
import { DADA_TELLS, dadaPages, dadaPlaceLine, dadaEcho, dadaNextStep, dadaEchoLine } from '../shared/visitor-slices.js';
import { gameDayNo } from '../core/gametime.js';
import { festivalDialogue } from './festival-dialogue.js';
import { storyArcSummary } from '../shared/story-galgame.js';
import { openStoryScene, openStoryHub } from './story-theater.js';

export const DADA = { id: 'dada', name: '达达', job: '花愿镇搭配师协会 · 来访', x: 37, z: 5.6 };
const ACT_NAME = { watered: '给作物浇了一次水', fish_caught: '钓到了一条鱼', played: '完成了一局营业' };
const ACT_HINT = { watered: '去后院给缺水的田浇一次水', fish_caught: '去码头钓上一条鱼', played: '去任意一家店营业一局' };
const TIPS = [
  '每家店都有偏爱的风格。出门营业前看一眼衣橱里的「穿搭加成」，会轻松不少。',
  '发型、裙装和鞋穿齐同一套，会触发套装效果。混搭也很好，按你喜欢的来。',
  '订单板每天都会换新的订单，做完三个可以开宝箱。',
  '图鉴里记着你钓到的鱼和种出的作物，慢慢收集就好，不用着急。',
];

let rules = null, ruleKey = '', ready = false, actor = null;
// 面包房是后登记的店：店铺表变了就重建规则
const R = () => { const k = Object.keys(SHOPS).join(); if (k !== ruleKey) { ruleKey = k; rules = createRecordRules({ clothes: CLOTHES, shopIds: Object.keys(SHOPS) }); } return rules; };
const rec = () => S.live.canon.dada;
const openShops = () => Object.keys(SHOPS).filter((id) => id !== 'bakery' || S.live.project.phase >= 3);
const ctx = () => ({ now: Date.now(), stats: { watered: getStat('watered'), fish_caught: getStat('fish_caught') }, outfit: { ...S.outfit }, owned: [...S.owned], openShops: openShops() });

// 每一步都读最新的存档；记录与发奖在同一次同步修改里完成，再一起落盘
function step(action) {
  const r = R().step(rec(), action, ctx());
  if (!r.changed) return r;
  S.live.canon.dada = r.record;
  if (r.coins) addCoins(r.coins, 'live');
  save();
  bus.emit('canon');
  return r;
}
// 有了第一条活动记录就先替玩家选上，之后可以在面板里改
function autoSelect() {
  const r = rec();
  if (!r || r.activity || r.archivedAt) return;
  const k = ['played', 'fish_caught', 'watered'].find((key) => r.events[key]);
  if (k) step({ type: 'select', kind: k });
}

export const canon = {
  status: () => R().status(rec()),
  record: rec,
  accept() { S.live.canon.met.dada = 1; return step({ type: 'accept' }).changed; },
  saveOutfit() { return step({ type: 'outfit' }); },
  select(kind) { return step({ type: 'select', kind }).changed; },
  archive() { return step({ type: 'archive' }).coins; },
  // 任务清单里的一行
  task(game) {
    const st = this.status();
    if (st !== 'active' && st !== 'ready') return null;
    const r = rec(), n = (r.outfit ? 1 : 0) + (r.activity ? 1 : 0);
    return { key: 'canon', group: '来访记录', tag: DADA.name, color: '#f48fb1', text: st === 'ready' ? '把「来访搭配记录」交给达达归档' : !r.outfit ? '请达达记下你现在的搭配' : '完成一件事：浇水、钓鱼或营业一局',
      cur: n, need: 2, coins: RECORD_TASK.reward, ready: st === 'ready', loc: () => ({ x: DADA.x, z: DADA.z + 1.2, where: DADA.name }), open: () => dadaPanel(game), openLabel: '详情' };
  },
};

export function installCanon(game) {
  const town = game.town, ui = game.ui;
  // 场景：一张来访登记的小桌，达达站在桌后
  const desk = group();
  desk.add(box(1.7, 0.74, 0.7, '#fff6ea', 0, 0, 0, { r: 0.08 }));
  desk.add(box(1.84, 0.1, 0.84, '#f48fb1', 0, 0.74, 0, { r: 0.04 }));
  desk.add(cbox(1.5, 0.34, 0.05, '#3d4f7a', 0, 0.42, 0.36, { r: 0.04 }));
  const tx = textPlane('搭配师协会 · 来访登记', { color: '#ffffff', height: 0.2, size: 44 });
  tx.position.set(0, 0.42, 0.395);
  desk.add(tx);
  desk.add(cbox(0.36, 0.03, 0.5, '#ffffff', -0.45, 0.86, 0, { r: 0.01, ry: 0.2 }));
  desk.add(cbox(0.3, 0.02, 0.4, '#ffe9a8', -0.42, 0.885, 0.02, { r: 0.01, ry: 0.32 }));
  desk.add(cbox(0.34, 0.26, 0.26, '#7fc4f5', 0.5, 0.97, -0.05, { r: 0.05 }));
  desk.add(cbox(0.12, 0.3, 0.12, '#ffd76a', 0.5, 1.2, -0.05, { r: 0.04 }));
  desk.add(cbox(0.05, 0.22, 0.05, '#ff8fb1', 0.12, 0.95, 0.12, { r: 0.02, rz: 0.3 }));
  mergeStatic(desk, [], { bakeColors: true });
  desk.userData.staticScenery = true;
  town.place(desk, DADA.x, DADA.z, -0.25);
  town.addRect(DADA.x - 1.0, DADA.x + 1.0, DADA.z - 1.3, DADA.z + 0.5, 'live');
  const ch = new Character(DADA_LOOK);
  ch.root.position.set(DADA.x + 0.2, 0, DADA.z - 0.85);
  ch.root.rotation.y = -0.25;
  town.scene.add(ch.root);
  actor = ch;
  // 头顶标记：有事可做时亮起
  const mk = town.marker(DADA.x, 3.3, DADA.z - 0.8, '#f48fb1');
  const label = () => { const st = canon.status(); return st === 'offer' ? '达达好像在整理什么记录' : st === 'ready' ? '把记录交给达达' : '和达达说话'; };
  town.inter.push({ id: 'dada', x: DADA.x - 0.2, z: DADA.z + 1.3, r: 2.3, prio: 0.2, label, sub: DADA.job, act: () => dadaPanel(game), marker: mk });
  let wave = 0;
  town.ticks.push((time, dt = 0.016) => {
    if (town.zone !== 'town') return;
    ch.update(dt);
    // 玩家走近时转过来看着，并挥一下手
    const dx = town.pos.x - ch.root.position.x, dz = town.pos.z - ch.root.position.z, d = Math.hypot(dx, dz);
    const want = d < 6 ? Math.atan2(dx, dz) : -0.25;
    let diff = want - ch.root.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    ch.root.rotation.y += diff * Math.min(1, dt * 5);
    if (d < 4 && wave <= 0) { ch.setPose('cheer'); ch.emote?.('note'); ch.expression?.('smile', 1.5); wave = 9; setTimeout(() => ch.setPose('idle'), 900); }
    if (d > 7) wave = Math.min(wave, 1);
    wave -= dt;
    const st = canon.status();
    if (mk) mk.visible = st === 'offer' || st === 'ready';
  });
  if (ready) return;
  ready = true;
  // 真实统计增长后观察浇水 / 钓鱼；营业以正常结算事件为准
  bus.on('quest', () => { if (canon.status() === 'active' || canon.status() === 'ready') { if (step({ type: 'stats' }).changed) autoSelect(); } });
  bus.on('played', (e) => { const st = canon.status(); if (st === 'active' || st === 'ready') { if (step({ type: 'played', event: e }).changed) autoSelect(); } });
}

const outfitNames = (items) => ['hair', 'dress', 'shoes', 'acc', 'back'].map((k) => CLOTH[items[k]]).filter((c) => c && c.acc !== 'none' && c.back !== 'none');


export function dadaPanel(game, opts = {}) {
  const ui = game.ui, town = game.town;
  const backOpts = (!opts.onBack && ui._pendingModalBack) ? { ...ui._pendingModalBack, ...opts } : { ...opts };
  if (ui._pendingModalBack) ui._pendingModalBack = null;
  const near = () => town.zone === 'town' && Math.hypot(town.pos.x - DADA.x, town.pos.z - DADA.z) < 6;
  let m, say = null;
  const body = h('div', {
    class: 'cn',
    onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const row = e.target?.closest?.('.cn-act, .cn-acts, .cn-foot');
      if (!row || !body.contains(row)) return;
      const btns = [...row.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(e.target?.closest?.('button'));
      if (idx < 0 || btns.length < 2) return;
      e.preventDefault();
      audio.sfx('tab');
      btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
    },
  });
  const btn = (cls, label, fn, extra = {}) => h('button', { type: 'button', class: 'btn ' + (cls ? cls + ' ' : '') + 'bento-tile', ...extra, onclick: (e) => { audio.init(); audio.sfx('click'); fn(e); } }, label);
  const render = () => {
    const st = canon.status(), r = rec();
    const line = say || (st === 'offer' ? '嗨，暖暖！今天在小镇上过得怎么样？我正在整理一份搭配活动记录，想请你帮个忙。'
      : st === 'active' ? (!r.outfit && !r.activity ? '选一身你已经拥有的搭配就好，不用特意添新衣。再记下一件接下来亲手完成的事，这份记录就有内容了。'
        : r.outfit ? '搭配已经记下了，还差一条活动记录。按你今天的安排来就好。' : '活动这一栏齐了。等你选好想留下的搭配，我们再一起核对。')
      : st === 'ready' ? '搭配和活动都齐了。你看看有没有想改的，没有的话我就归档啦。'
      : st === 'archived' ? '这份已经归档了。你想再看看上次留下的搭配吗？' : '这份记录好像出了点问题，我先收着，不会弄丢的。');
    const kids = [
      h('div', { class: 'reqhead bento-stat-bar', style: { '--c': '#f48fb1' } }, h('img', { class: 'ava', src: npcIco('dada'), alt: '' }),
        h('div', {}, h('h2', {}, DADA.name), h('p', {}, DADA.job), h('em', { class: 'cn-tag bento-tile' }, '同人原创 · 非官方小镇日常'))),
      h('p', { class: 'say bento-row-card' }, `「${line}」`),
      h('p', { class: 'say festival-dialogue bento-row-card', 'data-festival-speaker': 'dada', hidden: !festivalDialogue('dada') }, festivalDialogue('dada') ? '「' + festivalDialogue('dada') + '」' : ''),
    ];
    if (st === 'offer') {
      kids.push(h('div', { class: 'cn-steps bento-row-card' },
        h('div', { class: 'bento-row-card' }, h('i', { class: 'bento-tile' }, '1'), h('span', {}, '让达达记下你身上这套搭配（已有的衣服就行）')),
        h('div', { class: 'bento-row-card' }, h('i', { class: 'bento-tile' }, '2'), h('span', {}, '接下后亲手做一件事：浇水、钓鱼或营业一局，三选一')),
        h('div', { class: 'bento-row-card' }, h('i', { class: 'bento-tile' }, '3'), h('span', {}, '回来核对、归档'), h('span', { class: 'price bento-tile' }, h('img', { src: coinIco(), alt: '' }), RECORD_TASK.reward))),
        h('div', { class: 'row cn-act bento-stat-bar' }, btn('alt', '下次再说', () => { say = '没关系，等你方便的时候再来找我。'; render(); setTimeout(() => m.close(true), 1400); }),
          btn('', '好，我来帮忙', () => { if (!near()) { ui.toast('走到达达身边再说吧'); return; } if (canon.accept()) { audio.sfx('quest'); ui.toast('接下了「来访搭配记录」'); say = null; render(); } })));
    } else if (st === 'active' || st === 'ready' || st === 'archived') {
      const done = st === 'archived';
      const items = r.outfit ? outfitNames(r.outfit.items) : [];
      kids.push(h('div', { class: 'cn-block bento-row-card' + (r.outfit ? ' ok' : '') },
        h('h4', {}, '搭配', r.outfit ? h('em', {}, '已记下') : h('em', { class: 'no' }, '还没记')),
        r.outfit ? h('div', { class: 'cn-fit' }, items.map((c) => h('span', { class: 'bento-tile' }, h('img', { src: clothIcon(c.id), alt: '' }), c.name.split('·').pop()))) : h('p', {}, '穿着你想留下的那一身来就好。'),
        !done ? btn('sm ' + (r.outfit ? 'alt' : ''), r.outfit ? '改成现在这身' : '记录当前搭配', () => {
          if (!near()) { ui.toast('走到达达身边再记录吧'); return; }
          const res = canon.saveOutfit();
          if (res.changed) { audio.sfx('equip'); say = null; } else say = res.reason === 'same_outfit' ? '和记下的是同一身，不用重复登记。' : '这一身里有还没拥有的衣服，记不了哦。';
          render();
        }) : null));
      kids.push(h('div', { class: 'cn-block bento-row-card' + (r.activity ? ' ok' : '') },
        h('h4', {}, '活动', r.activity ? h('em', {}, '已选好') : h('em', { class: 'no' }, '三选一')),
        h('div', { class: 'cn-acts' }, Object.keys(ACT_NAME).map((k) => {
          const e = r.events[k], on = r.activity === k;
          return h('button', { type: 'button', class: 'cn-opt bento-tile' + (e ? ' has' : '') + (on ? ' on' : ''), 'aria-pressed': String(on), disabled: !e || done, onclick: () => { audio.sfx('tab'); canon.select(k); render(); } },
            h('b', {}, e ? (k === 'played' ? `在${SHOPS[e.shop]?.name || '店里'}营业了一局` : ACT_NAME[k]) : ACT_HINT[k]), h('span', {}, on ? '写进记录' : e ? '已完成，可选' : '未完成'));
        }))));
      if (st === 'ready') kids.push(h('div', { class: 'row cn-act bento-stat-bar' }, h('span', { class: 'rw' }, '小镇协作补贴 ', h('span', { class: 'price bento-tile' }, h('img', { src: coinIco(), alt: '' }), RECORD_TASK.reward)),
        btn('gold', '核对无误，归档', (e) => {
          if (!near()) { ui.toast('走到达达身边再交给她吧'); return; }
          const coins = canon.archive();
          if (!coins) return;
          const b = e.currentTarget.getBoundingClientRect();
          audio.sfx('fanfare'); ui.flyCoins(b.left + b.width / 2, b.top, 8);
          say = '搭配和活动都记清楚了，谢谢你，暖暖！这样整理出来的记录，更方便大家参考。';
          render();
        })));
      if (done) {
        const vault = vaultPart('dada', { title: '', told: null });
        const activityName = r.activity ? (r.activity === 'played' ? '在' + (SHOPS[r.events.played?.shop]?.name || '店里') + '营业了一局' : ACT_NAME[r.activity]) : '';
        const pages = dadaPages(r, items, activityName, town.zone);
        kids.push(h('div', { class: 'cn-block bento-row-card' }, h('h4', {}, '小档案', h('em', {}, '可翻阅')),
          h('p', { class: 'fine bento-stat-bar' }, `第 ${r.startedDay ?? '?'} 天开始 · ${r.archivedAt ? '归档于 ' + String(r.archivedAt).slice(0, 10) : '已归档'} · ${dadaPlaceLine(town.zone)}`),
          ...pages.map(page => h('section', { class: 'cn-page bento-row-card' }, h('b', {}, page.title), h('p', {}, page.text))),
          h('p', { class: 'cn-reply bento-row-card' }, dadaEcho(r)),
          h('p', { class: 'fine' }, '下一步：' + dadaNextStep('archived'))),
        h('div', { class: 'cn-block bento-row-card' }, h('h4', {}, '自己讲述的一段经历'),
          h('div', { class: 'cn-acts' }, DADA_TELLS.map(item => h('button', { type: 'button', 'data-dada-tell': item.id, class: 'cn-opt bento-tile' + (vault.told?.kind === item.id ? ' on' : ''), 'aria-pressed': String(vault.told?.kind === item.id), onclick: () => { vault.told = { ...item, day: gameDayNo() }; S.live.dadaEcho = item.line; audio.sfx('tab'); save(); render(); body.querySelector?.(`[data-dada-tell="${item.id}"]`)?.focus?.({ preventScroll: true }); } }, h('b', {}, item.name), h('span', {}, item.line)))),
          h('div', { class: 'cn-acts' }, h('input', { class: 'cn-name', maxlength: '16', 'data-dada-title': '', value: vault.title || '', placeholder: '给档案起个标题', 'aria-label': '档案标题', oninput: (e) => { vault.title = String(e.target?.value || '').slice(0, 16); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.parentElement?.querySelector('button')?.click(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.currentTarget.value) { vault.title = ''; e.currentTarget.value = ''; audio.sfx('click'); } else e.currentTarget.blur(); } } }), h('button', { type: 'button', class: 'btn alt sm bento-tile', onclick: () => { audio.sfx('click'); const box = body.querySelector?.('[data-dada-title]'); vault.title = String(box?.value ?? vault.title ?? '').slice(0, 16).trim(); if (vault.title) { save(); say = '标题记下了：「' + vault.title + '」。'; } render(); body.querySelector?.('[data-dada-title]')?.focus?.({ preventScroll: true }); } }, '保存标题')),
          vault.told ? h('p', { class: 'cn-reply bento-row-card' }, '你写下的：' + vault.told.line) : null,
          vault.title ? h('p', { class: 'fine' }, '档案标题：「' + vault.title + '」') : null,
          h('p', { class: 'fine' }, '后续回声：' + (dadaEchoLine(S.live.dadaEcho) || '第一次归档后，镇上的居民会慢慢记得这件事。'))),
        h('div', { class: 'cn-tip bento-stat-bar bento-row-card' }, h('b', {}, '协会小贴士'), h('span', {}, TIPS[gameDayNo() % TIPS.length])));
      }
    }
    kids.push(h('div', { class: 'row cn-foot bento-stat-bar' },
      btn('alt sm', '人物档案', () => { m.close(true); ui.withBack(() => dadaPanel(game, { ...backOpts, focusSelector: '[data-dada-foot="archive"]' }), '达达', () => archivePanel(game, 'dada')); }, { 'data-dada-foot': 'archive' }),
      btn((storyArcSummary('dada', S)?.hasUnread ? 'gold' : 'alt') + ' sm', `🎬 专属剧情 (${storyArcSummary('dada', S)?.readCount || 0}/3)`, () => {
        m.close(true);
        ui.withBack(() => dadaPanel(game, { ...backOpts, focusSelector: '[data-dada-foot="story"]' }), '达达', () => {
          const sum = storyArcSummary('dada', S);
          if (sum?.nextUnread) openStoryScene('dada', sum.nextUnread.chIdx);
          else openStoryHub('visitor', 'dada');
        });
      }, { 'data-dada-foot': 'story' }),
      btn('alt sm', '📖 主线手账', () => { m.close(true); ui.withBack(() => dadaPanel(game, { ...backOpts, focusSelector: '[data-dada-foot="hub"]' }), '达达', () => openStoryHub('main', 'main')); }, { 'data-dada-foot': 'hub' })));
    const prevScroll = body.scrollTop || 0;
    const prevFocusIdx = body.contains?.(globalThis.document?.activeElement) ? [...body.querySelectorAll('button:not(:disabled), input')].indexOf(globalThis.document.activeElement) : -1;
    body.replaceChildren(...kids);
    body.scrollTop = prevScroll;
    if (prevFocusIdx >= 0 && (!globalThis.document?.activeElement || globalThis.document.activeElement === globalThis.document?.body)) {
      const focusables = [...body.querySelectorAll('button:not(:disabled), input')];
      focusables[Math.min(prevFocusIdx, focusables.length - 1)]?.focus?.({ preventScroll: true });
    }
  };
  render();
  const off = bus.on('canon', () => { if (m && !m._gone) render(); });
  const offState = bus.on('stateReplaced', () => { m?.close(true); });
  m = ui.modal(body, { ribbon: '来访', cls: 'live-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel, onClose: () => { m._gone = true; off && off(); offState && offState(); } });
  if (backOpts.focusSelector) {
    body.querySelector(backOpts.focusSelector)?.focus({ preventScroll: true });
  }
  return m;
}
