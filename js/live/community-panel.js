import { S, bus, visitLocked } from '../core/state.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { h, fmt } from '../core/util.js';
import { audio } from '../core/audio.js';
import { gameDayNo, gameDate } from '../core/gametime.js';
import { coinIco, cropIco, npcIco, icon } from '../core/icons.js';
import { createDish } from '../models/homestead.js';
import { svg } from '../ui/components/svg.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { COMMUNITY_PROJECTS } from '../shared/community-projects.js';
import { openBakeryBuild } from './bakery-build-panel.js';
import { live } from './api.js';
import { community, communitySliceKey, communitySlices, communityReview, communityHistory,
  communityMaterials, communityOffer, visitorReview } from './community-ledger.js';
import { openCommunitySite, atCommunitySite, guideToCommunitySite } from './community-site.js';
import { communitySketch } from './community-scene.js';

const metrics = [['passage', '通路'], ['comfort', '舒适'], ['theme', '主题']];
const goods = { crops: '作物', dishes: '料理' };
const wallet = () => h('span', { class: 'project-wallet' }, h('img', { src: coinIco(), alt: '持有噗灵' }), fmt(S.coins));
const actions = (...nodes) => h('div', { class: 'work-actions' }, nodes);
const line = (text, live = false) => h('p', { class: 'project-note', 'aria-live': live ? 'polite' : null }, text);

function indexPage(selected, page, btn, open) {
  const review = communityReview();
  const tabs = COMMUNITY_PROJECTS.map(row => {
    const p = community.info(row.id);
    const caption = !p.unlocked ? '面包房建好后' : p.done ? '已落成 · 小聚' : p.phase + ' / 3 期 · ' + Math.floor(100 * p.spent / p.total) + '%';
    return btn('project', [h('img', { src: communitySketch(p, 3), alt: '' }), h('span', {}, h('b', {}, p.name), h('small', {}, caption))], () => open('plan', row.id), {
      class: 'project-tab', 'data-community-project': p.id, 'aria-pressed': String(p.id === selected && page !== 'review'),
    });
  });
  const score = btn('review', [h('b', {}, '来客评价', h('em', {}, review.total + '/' + review.max)),
    metrics.map(([key, name]) => h('div', { 'data-community-metric': name },
      name, h('i', {}, h('span', { style: { width: 100 * review[key].score / review[key].max + '%' } })), h('strong', {}, review[key].score)))],
  () => open('review'), { class: 'community-review', 'aria-pressed': String(page === 'review'), 'aria-label': '来客评价与布置建议' });
  return h('aside', { class: 'project-index' }, h('h3', {}, '共建手记'), tabs, score);
}

function timeline(p) {
  return h('ol', { class: 'project-steps' },
    p.phases.map((phase, i) => h('li', { class: i < p.phase ? 'done' : i === p.phase ? 'cur' : '' },
      h('b', {}, i < p.phase && svg('check'), phase.name), h('small', {}, fmt(phase.cost) + ' 噗灵'))));
}

function workCard(p) {
  const stage = p.done || !p.unlocked ? 3 : p.phase + 1;
  const summary = p.done ? '每个小镇日有新图样，今天可以来坐坐。'
    : p.unlocked ? p.phases[p.phase].note : p.id === 'garden' ? '让九朵花一起开放，把花香留在小路边。' : '沿斜向灯绳逐盏点亮，木台会亮到换日。';
  return h('div', { class: 'project-sketch' + (p.unlocked && !p.done ? ' progress' : ''), 'data-project': p.id },
    h('img', { src: communitySketch(p, stage), alt: '第 ' + stage + ' 期完成效果' }),
    h('div', {}, h('strong', {}, p.done ? p.activity : p.unlocked ? '本期展望' : '落成图 · ' + p.activity),
      h('p', {}, summary), h('small', {}, p.location + '　·　' + fmt(p.spent) + ' / ' + fmt(p.total) + ' 噗灵')));
}

function plan(p, ctx) {
  const { game, btn, site, go, open, payment, notice } = ctx;
  const phase = p.phases[p.phase];
  const access = btn('route', [svg('mapPin'), atCommunitySite(game, p.id) ? '已到现场' : '指路去现场'], () => go(p.id));
  if (!p.unlocked) {
    const bakery = live.project();
    return [workCard(p), timeline(p), h('p', { class: 'project-prerequisite' }, svg('lock'), '面包房竣工后，两处可以自由开工。'),
      line('东街 · 麦香面包房　' + bakery.phase + ' / 3 期，已投入 ' + fmt(bakery.spent) + ' / ' + fmt(bakery.total) + ' 噗灵。'),
      actions(btn('bakery', [svg('hammer'), '查看面包房工地'], ctx.bakery, { class: 'btn' }),
        btn('route', [svg('mapPin'), '指路去工地'], () => go('bakery')))];
  }
  const local = btn('site', p.done ? '小聚与提案' : '建材箱', () => site(false), { 'data-community-site': p.id, class: 'btn' });
  if (p.done) {
    return [workCard(p), timeline(p), line(notice || gameDate(p.finishedDay).key + ' · 落成。' + p.memory, true),
      line('在现场完成' + p.activity + '，' + p.effect + '会留到小镇换日。'), actions(local, access)];
  }
  const today = communitySlices().claims['together:' + p.id] === gameDayNo();
  const fund = (amount, field, label) => btn(field, label, () => payment('coins', '', amount), {
    ['data-community-' + field]: p.id, disabled: !LOCAL_PLAY && S.coins < amount,
  });
  const budget = Math.min(100, p.remaining);
  const partial = budget !== p.remaining && fund(budget, 'fund', '出资 ' + fmt(budget));
  const short = !LOCAL_PLAY && S.coins < budget;
  const gap = LOCAL_PLAY ? 0 : Math.max(0, p.remaining - S.coins);
  return [workCard(p), timeline(p),
    h('div', { class: 'community-resident' }, h('img', { src: npcIco(phase.npc), alt: '' }),
      h('span', { 'aria-live': 'polite' }, notice || phase.resident + '　' + phase.line)),
    h('div', { class: 'project-progress' },
      h('span', {}, '本期 ' + fmt(p.paid) + ' / ' + fmt(phase.cost)),
      h('b', {}, '还需 ' + fmt(p.remaining) + (gap ? ' · 补齐差 ' + fmt(gap) : '')), h('i', {}, h('span', { style: { width: p.paid / phase.cost * 100 + '%' } }))),
    actions(partial, fund(p.remaining, 'finish', '补齐 ' + fmt(p.remaining)), btn('contribute', today ? '再玩一局' : '一起动手', () => site(true),
      { class: 'btn', 'data-community-contribute': 'together' })),
    actions(btn('contribute', '选作物', () => open('crops'), { 'data-community-contribute': 'crops' }),
      btn('contribute', '选料理', () => open('dishes'), { 'data-community-contribute': 'dishes' }), p.phase ? local : access),
    short && h('small', {}, '余额不足时，帮工也能推进建设。')];
}

function materialIcon(row) {
  const d = row.dish;
  return d ? icon('homestead:dish:' + row.key, () => createDish(d.recipe, { quality: d.quality, variant: d.variant === 'milky' ? 'milk' : 'base' }),
    { pitch: .58, yaw: .5, size: 192, zoom: .92 }) : cropIco(row.key);
}

function materials(p, kind, ctx) {
  const rows = communityMaterials(kind);
  const note = kind === 'crops' ? '按基础价抵用，备餐与居民委托用量已预留。' : '每份料理抵 180 噗灵，品质和奶香口味请分开挑选。';
  if (!rows.length) return [line(kind === 'crops' ? '背包里还没有作物。菜地和果树都能收获材料。' : '背包里还没有料理。去家庭厨房做一份，或改用作物。'), ctx.back()];
  return [line(ctx.notice || note), h('div', { class: 'project-stock' }, rows.map(row => {
    const use = row.held ? ' · 预留给' + row.use : '';
    const amount = Math.min(row.value, p.remaining);
    return ctx.btn('item', [h('img', { src: materialIcon(row), alt: '' }),
      h('span', {}, h('b', {}, row.name), h('small', {}, '现有 ' + row.have + use)),
      h('strong', {}, row.free ? '抵 ' + fmt(amount) : '已预留')], () => ctx.payment(kind, row.key, 1),
    { class: 'project-supply', 'data-community-item': row.key, disabled: row.free < 1 });
  }))];
}

function checkout(p, offer, ctx) {
  if (!offer?.ready) return [line('这份材料或余额已变化，请重新挑选。'), ctx.back()];
  const { row, quantity, amount, kind, value } = offer;
  const money = kind === 'coins';
  const cap = Math.min(row.free, Math.ceil(p.remaining / row.value));
  const adjust = n => ctx.payment(kind, row.key, n);
  const price = money ? '出资 ' + fmt(amount) + ' 噗灵' : row.name + ' × ' + quantity;
  const next = p.phases[p.phase + 1];
  const completion = next ? '本期完工，接着' + next.name : '全部完工，开放' + p.activity;
  const preview = money ? (LOCAL_PLAY ? '自由试玩不扣款' : '钱包 ' + fmt(row.have) + ' → ' + fmt(row.have - amount))
    : '背包 ' + row.have + ' → ' + (row.have - quantity) + ' · ' + (kind === 'crops' ? '当前回收价 ' : '料理价值 ') + fmt(row.unit) + ' / 份';
  const more = money ? null : h('div', { class: 'work-actions project-counter' },
    ctx.btn('less', '−', () => adjust(quantity - 1), { disabled: quantity <= 1, 'aria-label': '减少一份' }),
    h('b', {}, quantity + ' 份'), ctx.btn('more', '＋', () => adjust(quantity + 1), { disabled: quantity >= cap, 'aria-label': '增加一份' }),
    ctx.btn('maximum', '最多 ' + cap, () => adjust(cap), { disabled: quantity >= cap }));
  return [h('div', { class: 'project-checkout' },
    h('h3', {}, price), line(preview), more,
    h('strong', {}, '本期计入 ' + fmt(amount) + ' · ' + (amount === p.remaining ? completion : '还需 ' + fmt(p.remaining - amount))),
    value > amount && h('p', { class: 'project-warning', role: 'alert' }, '多出 ' + fmt(value - amount) + ' 不找零，也不转入下期。')),
  actions(ctx.btn('cancel', '先不交', ctx.cancel), ctx.btn('confirm', money ? '确认出资' : '交出 ' + quantity + ' 份', () => ctx.commit(offer), { class: 'btn' }))];
}

function historyPage(p) {
  const records = communityHistory(p.id).reverse();
  return [p.done && line(gameDate(p.finishedDay).key + ' · ' + p.memory),
    h('strong', {}, '累计投入 ' + fmt(p.spent) + ' / ' + fmt(p.total) + ' 噗灵，含材料与帮工。'),
    records.length ? h('ol', { class: 'project-log' }, records.map(row => h('li', {},
      h('small', {}, gameDate(row.day).text + ' · 第' + (row.phase + 1) + '期'),
      h('b', {}, row.item || '噗灵出资'), h('span', {}, '+' + fmt(row.amount)))))
      : line('本机暂时没有这处记录。已投入的进度按存档显示。'),
    h('small', {}, '两处合计保留最近 40 笔。记录、主题和每日小聚只在本机当前账号和存档位显示。旧版无署名记录仅在默认游客档延续。')];
}

function reviewPage(p, ctx) {
  const review = communityReview();
  async function copy() {
    const text = ['暖暖小镇公共建设 · ' + review.grade, ...COMMUNITY_PROJECTS.map(row => {
      const status = community.info(row.id);
      return row.name + ' · ' + status.phase + '/3期，已计入 ' + fmt(status.spent) + ' 噗灵';
    }), ...metrics.map(([key, label]) => label + ' ' + review[key].score + '/' + review[key].max)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      ctx.game.ui.toast('已复制公开的建设进度，不含背包和账号信息。');
    } catch { ctx.game.ui.toast('没有剪贴板权限，可以截图保留这页。'); }
  }
  return [line(visitorReview(p.id, review)), h('b', {}, review.grade), ...metrics.map(([key, name]) => {
    const item = review[key];
    return h('section', { class: 'project-score' }, h('strong', {}, name + '　' + item.score + ' / ' + item.max),
      h('p', {}, item.items.join('、') || '暂时没有计入的布置'), h('small', {}, item.rule));
  }), line(review.buffLine), ctx.btn('copy', '复制建设进度', copy)];
}

export function communityPanel(game, opts = {}) {
  const { ui } = game, source = S, scope = communitySliceKey();
  const body = h('div', { class: 'community-panel', onkeydown: navigateButtonGrid });
  let selected = COMMUNITY_PROJECTS.find(p => p.id === opts.project)?.id || 'garden';
  let dialog, page = opts.page === 'memory' ? 'memory' : 'plan', quote = null;
  const close = () => dialog?.close(true);
  const known = () => source === S && scope === communitySliceKey() && !visitLocked() && !game.busy && !game.town?.decor?.active;

  function btn(field, label, act, attrs = {}) {
    return h('button', { type: 'button', class: 'btn alt sm', ['data-community-' + field]: '', ...attrs,
      onclick: e => {
        if (e.currentTarget.disabled || !body.isConnected || !body.contains(e.currentTarget) || dialog?.veil?._closed) return;
        if (!known()) { close(); return; }
        audio.init(); audio.sfx('click');
        act();
      } }, label);
  }

  function open(next = 'plan', id = selected, notice = '') {
    selected = id;
    page = next;
    if (next !== 'quote') quote = null;
    render(notice);
  }
  function cancel() { open(page === 'quote' && goods[quote?.kind] ? quote.kind : 'plan'); }
  function payment(kind, key, count) {
    quote = communityOffer(selected, kind, key, count);
    if (!quote?.ready) { open(goods[kind] ? kind : 'plan', selected, '库存或金额已变化，请重新核对。'); return; }
    open('quote');
  }
  function commit(offer) {
    const result = community.commit(offer);
    open('plan', selected, result.line);
  }
  function go(id) { guideToCommunitySite(game, id, close); }
  function branch(fn) {
    close();
    ui.withBack(() => communityPanel(game, { ...opts, project: selected, page: 'plan' }), '公共建设', fn);
  }
  function site(play) {
    if (play && !atCommunitySite(game, selected)) { go(selected); return; }
    branch(() => openCommunitySite(game, selected, { play }));
  }
  function bakery() { branch(() => openBakeryBuild(ui)); }

  function render(notice = '') {
    const p = community.info(selected), focus = body.contains(document.activeElement);
    const back = () => btn('back', '返回工程', cancel);
    const ctx = { game, btn, site, go, open, payment, commit, notice, bakery, back, cancel };
    const title = { plan: p.name, quote: goods[quote?.kind] ? '核对物品' : '核对出资', crops: '选择作物', dishes: '选择料理', memory: p.name + ' · 历程', review: '来客评价' }[page];
    const detail = page === 'quote' ? checkout(p, quote, ctx) : page === 'review' ? reviewPage(p, ctx)
      : page === 'memory' ? historyPage(p) : goods[page] ? materials(p, page, ctx) : plan(p, ctx);
    const sheet = h('section', { class: 'project-sheet', 'data-community-page': page },
      h('div', { class: 'project-head' }, page !== 'plan' && btn('back', svg('back'), cancel, { 'aria-label': '返回上一步' }),
        h('h2', {}, title), page === 'plan' && p.unlocked && btn('memory', '历程', () => open('memory'), { 'data-community-memory': p.id }), wallet()), h('div', { class: 'project-content' }, detail));
    body.replaceChildren(indexPage(selected, page, btn, open), sheet);
    if (focus) {
      const target = sheet.querySelector('button:not(:disabled)') || body.querySelector('[aria-pressed=true]');
      target?.focus({ preventScroll: true });
    }
  }

  render();
  const offs = [bus.on('stateReplaced', close), bus.on('reset', close), bus.on('newDay', () => open('plan', selected, '新的一天到了，工程进度已更新。'))];
  const off = () => offs.forEach(fn => fn());
  dialog = ui.modal(body, { ribbon: '公共建设', cls: 'live-modal community-modal',
    onBack: opts.onBack, backLabel: opts.backLabel, onClose: off,
    onEscape: () => { if (page === 'plan') return false; cancel(); return true; } });
  if (dialog.veil && !dialog.veil.contains(body)) off();
  return dialog;
}
