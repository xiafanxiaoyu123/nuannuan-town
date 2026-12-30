// 面板仅保留当次回信和阅读位置。手上订单、好感、草图与收支都从同一份存档读取。
import { h, fmt } from '../core/util.js';
import { S, bus, save, visitLocked, FRIEND_AT } from '../core/state.js';
import { app } from '../core/app.js';
import { audio } from '../core/audio.js';
import { npcIco, cropIco, shopIcon, pieceIcon } from '../core/icons.js';
import { reqOf, acceptReq, turnInReq, reqTrackList, reqTimeline, reqSouvenirs, reqChoices } from '../core/requests.js';
import { STYLES } from '../data.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { requestOutfit } from '../shared/request-outfit.js';
import { cornerProgress } from '../shared/resident-corners.js';
import { storyStrip } from '../live/panels.js';
import { openRequestStoryScene } from '../live/story-theater.js';
import { festivalDialogue } from '../live/festival-dialogue.js';
import { holdResidentForReading } from '../world/town/residents.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { priceTag } from './components/price-tag.js';
import { chooseCloth, fabricDyeOpts, fabricGuide } from './components/request-fabric.js';
import { postIllustration } from './components/post-illustration.js';
import { svg } from './components/svg.js';

const PORTRAITS = { man:'bread', he:'picnic', xu:'dusk', shi:'tide', nuo:'wheel', qi:'night' };
const STATUS = { offer:'新委托', active:'进行中', ready:'可交付', cool:'已交付' };
const focusFor = key => '[data-req-act="' + key + '"]';
const timeLine = seconds => '下次委托 ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
const isDye = d => d.stat?.startsWith('dye_') || d.type === 'fabric';

export function reqPanel(id, opts = {}) {
  if (!reqOf(id).npc) return;
  const ui = this, game = ui.game, town = game?.town, source = S;
  const existing = ui.root.querySelector('.veil:not(.out) [data-req-panel="' + id + '"]');
  if (existing) return existing.closest('.veil')._panel;
  const outer = opts.onBack ? opts : ui._pendingModalBack;
  const reopen = focusSel => {
    const open = () => ui.reqPanel(id, { focusSel: typeof focusSel === 'string' ? focusSel : null });
    return outer ? ui.withBack(outer.onBack, outer.backLabel, open) : open();
  };
  // 打开时就要站在身边，远程查阅时路过的街坊不能被停住。
  const inTown = () => town && !game.busy && app.view === town && town.zone === 'town';
  const near = inTown() && town.npcs?.find(n => n.def.id === id && n.ch.root.position.distanceTo(town.pos) < 3);
  const canChat = () => near && !visitLocked() && inTown() && town.npcs.includes(near) && near.ch.root.position.distanceTo(town.pos) < 3;
  const body = h('div', { class:'req', 'data-req-panel':id, onkeydown:navigateButtonGrid });
  let m, closed = false, epoch = 0, receipt = null, current, release;
  const valid = () => !closed && source === S && body.isConnected;
  const guard = fn => {
    const turn = epoch;
    const run = click(fn);
    return e => { if (valid() && epoch === turn && body.contains(e.currentTarget)) run(e); };
  };
  const button = (key, kind, fn, ...children) => h('button', {
    type:'button', class:'btn sm ' + kind, 'data-req-act':key, onclick:guard(fn),
  }, ...children);
  const next = (key, show) => {
    m.close(true);
    ui.withBack(() => reopen(focusFor(key)), '居民委托', show);
  };
  const corner = () => next('corner', () => ui.cornerPanel(id, cornerProgress(S,id).todo));
  const chat = () => {
    if (!canChat()) return ui.toast('请走到居民身边再聊聊。');
    m.close(true);
    town.talk(near);
  };
  const story = () => {
    m.close(true);
    openRequestStoryScene(id, { onDone:() => reopen(focusFor('req-story')), backLabel:'居民委托' });
  };
  const go = {
    button, guard, corner, chat, story, reopen, turnIn, accept, follow,
    resident:() => next('resident', () => ui.residentPanel(id)),
    dye:() => next('dye', () => bus.emit('openDye', fabricDyeOpts(current.def))),
    jump:other => {
      m.close(true);
      ui.withBack(() => reopen('[data-req-track-jump="' + other + '"]'), '居民委托', () => ui.reqPanel(other));
    },
  };

  function render() {
    if (closed || source !== S) return;
    epoch++;
    const reading = captureReading(body);
    const r = current = reqOf(id), home = cornerProgress(S, id);
    const holiday = festivalDialogue(id);
    const head = h('section', { class:'req-sheet', 'data-req-state':r.state },
      portrait(r, go, canChat()),
      r.state === 'cool' ? thankYou(r, home, go, receipt) : orderCard(r, home, go));
    body.style.setProperty('--jam', home.kit.ink);
    body.style.setProperty('--icing', home.kit.tint);
    body.replaceChildren(...[
      head, entries(r, home, go),
      holiday && h('p', { class:'say festival-dialogue' }, '「' + holiday + '」'),
      journal(r, go, receipt), storyStrip(id, reopen),
    ].filter(Boolean));
    restoreReading(body, reading);
  }

  function accept() {
    if (!acceptReq(id)) ui.toast('委托状态有变化，请重新看看。');
    else audio.sfx('quest');
    render();
  }

  function turnIn(e, cloth, choice) {
    const b = e.currentTarget.getBoundingClientRect();
    const amount = turnInReq(id, { cloth, choice });
    if (!amount) {
      ui.toast(cloth ? '这块布已经交过了，请重新挑选。' : '进度有变化，请再确认一下条件。', { kind:'warn' });
    } else {
      audio.sfx('fanfare');
      const who = town?.npcs?.find(x => x.def.id === id)?.ch;
      who?.emote?.('heart', { force:true });
      who?.expression?.('joy', 1.8);
      ui.flyCoins(b.left + b.width / 2, b.top, 8);
    }
    render();
  }

  function follow(action) {
    const r = reqOf(id);
    if (r.state !== 'active' || visitLocked() || game.busy || town?.decor?.active) return render();
    S.settings.track = 'req:' + id;
    S.settings.questOff = false;
    save();
    bus.emit('quest');
    m.close(true);
    const d = r.def;
    if (d.type === 'wear') {
      const plan = requestOutfit(S, d, LOCAL_PLAY);
      if (action === 'earn' && plan?.gap) return ui.toast('还差 ' + plan.gap + ' 噗灵，可以跟箭头去咖啡屋打工。');
      game.wardrobe._focusTarget = plan?.focus;
      return ui.withBack(() => reopen(focusFor('follow')), '居民委托', () => game.openWardrobe(plan?.mode || 'closet'));
    }
    if (d.stat === 'bought_clothes') return game.openWardrobe('shop');
    if (isDye(d)) return ui.withBack(() => reopen(focusFor('follow')), '居民委托', () => bus.emit('openDye', fabricDyeOpts(d)));
    ui.toast(d.type === 'night' ? '等小镇入夜，再来找' + r.npc.name + '。' : '已追踪「' + d.title + '」，点箭头出发。');
  }

  render();
  const offs = [
    bus.on('newDay', render),
    bus.on('reqTurnedIn', data => { if (data?.id === id && valid()) receipt = data; }),
    bus.on('stateReplaced', () => m?.close(true)),
    bus.on('reset', () => m?.close(true)),
    bus.on('zoneChanged', zone => { if (zone !== 'town') release?.(); }),
  ];
  const timer = setInterval(() => {
    if (!valid()) return m?.close(true);
    if (!inTown() || !town.active) release?.();
    if (current.state !== 'cool' && current.def.type !== 'night') return;
    const r = reqOf(id);
    if (current.state !== r.state) { receipt = null; render(); return; }
    const countdown = body.querySelector('[data-req-wait]');
    if (countdown) countdown.textContent = timeLine(r.wait);
  }, 1000);
  m = ui.modal(body, { cls:'live-modal req-modal', ariaLabel:current.npc.name + '的委托', onBack:opts.onBack, backLabel:opts.backLabel, onClose:() => {
    closed = true;
    release?.();
    clearInterval(timer);
    for (const off of offs) off();
  } });
  if (opts.focusSel) body.querySelector(opts.focusSel)?.focus({preventScroll:true});
  release = holdResidentForReading(town, near, () => valid() && !game.busy);
  return m;
}

function captureReading(body) {
  const el = document.activeElement;
  const key = [...(el?.attributes || [])].find(a => a.name.startsWith('data-req-'));
  const target = key ? '[' + key.name + '="' + CSS.escape(key.value) + '"]' : null;
  const open = [...body.querySelectorAll('details[open]')].map(node => node.classList[0]);
  return { open, target, focus:body.contains(el), top:body.scrollTop };
}

function restoreReading(body, state) {
  for (const name of state.open) {
    const section = name && body.querySelector('details.' + CSS.escape(name));
    if (section) section.open = true;
  }
  body.scrollTop = state.top;
  if (!state.focus) return;
  const same = state.target && body.querySelector(state.target);
  const btn = same || body.querySelector('.reqcard button:enabled, .resident-entry button:enabled');
  btn?.focus({ preventScroll:true });
}

function portrait(r, go, nearby) {
  const { npc:n, id } = r;
  const level = Math.min(FRIEND_AT, S.npc?.[id]?.t || 0);
  const label = level === FRIEND_AT ? '好朋友' : '好感 ' + level + '/' + FRIEND_AT;
  return h('aside', {class:'req-portrait'},
    h('div', { class:'req-landscape' }, postIllustration(PORTRAITS[id]), h('img', {src:npcIco(id), alt:''})),
    h('h2', {title:n.title}, n.name, h('small',{},n.job)),
    h('span', {class:'req-affinity'}, label, ' · 已帮 ' + r.st.done + ' 次'),
    nearby ? go.button('chat','alt req-chat',go.chat,svg('chat'),'聊聊')
      : h('small',{}, '喜欢' + STYLES[n.like].name + '风格'));
}

function objective(r) {
  const { def:d, state } = r;
  const shop = d.shop || (d.stat?.startsWith('play_') ? d.stat.slice(5) : null);
  const src = d.type === 'deliver' ? cropIco(d.crop) : shop ? shopIcon(shop) : null;
  const met = state === 'ready';
  return h('div', { class:'req-objective' },
    src ? h('img', {src, alt:''}) : null,
    h('div',{},h('strong', {}, d.title), h('p',{},d.text)),
    state !== 'offer' && h('b',{class:'req-count'}, (met ? '✓ ' : '') + fmt(r.cur) + '/' + fmt(r.need)));
}

function goalLine(r) {
  return h('div', {class:'req-goal-row', 'data-req-goal-row':r.id},
    h('b',{class:'req-goal-tag','data-req-goal':r.goal},r.goalLabel),
    h('span',{class:'req-goal-method'},r.method));
}

function payment(r, paid = false) {
  const gain = r.gain ? '好感 +' + r.gain : '聊聊成为好朋友';
  return h('span',{class:'req-payment'},paid ? '收到' : '报酬', priceTag(r.reward), h('em',{},gain));
}

function orderCard(r, home, go) {
  const ready = r.state === 'ready', fabric = r.def.type === 'fabric';
  const outfit = !ready && requestOutfit(S, r.def, LOCAL_PLAY);
  const label = outfit ? (outfit.mode === 'shop' ? '去试穿' : '去换装') : r.def.stat === 'bought_clothes' ? '去搭配小屋'
    : isDye(r.def) ? '带着要求去染坊' : r.def.type === 'night' ? '留意夜晚' : '追踪并出发';
  const primary = !ready && (r.state === 'offer' ? go.button('accept','req-main',go.accept,'接下委托')
    : go.button('follow','req-main',go.follow,label));
  return h('div', {class:'reqcard ' + r.state},
    h('div',{class:'req-strap'},h('b',{},STATUS[r.state]), goalLine(r)),
    !ready && h('p',{class:'say'}, '「' + r.def.say + '」'),
    objective(r),
    outfit && h('div', {class:'req-outfit', 'data-req-outfit':r.id},
      h('span',{},outfit.summary),
      outfit.gap > 0 && r.state === 'active' && go.button('earn','alt',()=>go.follow('earn'),'先打工')),
    h('div',{class:'req-pay-row'},payment(r),primary),
    ready && !fabric && replies(r, home, go),
    ready && fabric && chooseCloth(r, go.guard, go.turnIn));
}

function replies(r, home, go) {
  const line = home.count === 0 ? '选一句交付，先拿一张草图。下次两张都能用。'
    : home.count === 1 ? '选一句交付，两张草图都会开放。' : '选一句回应，交给' + r.npc.name + '。';
  return h('div', {class:'req-choice-box'}, h('p',{},line),
    h('div', {class:'req-reply-row'}, Object.values(r.choices).map(c => h('button',{
      type:'button', class:'req-answer btn sm ' + (c.id === 'warm' ? 'gold' : 'alt'),
      'data-req-choice':c.id, 'data-req-act':c.id === 'warm' ? 'turnin' : 'alternate', title:c.reply,
      onclick:go.guard(e => go.turnIn(e,null,c.id)),
    }, h('img',{src:pieceIcon(home.kit.pieces[c.id === 'warm' ? 0 : 4][0]),alt:''}),
    h('span',{},h('b',{},c.label), h('small',{}, c.title + ' · ' + home.kit[c.id].layout.length + ' 件'))))));
}

function thankYou(r, home, go, receipt) {
  const last = reqTimeline().filter(row => row.npc === r.id).at(-1);
  const style = receipt?.style || last?.choice || home.first;
  const answer = receipt?.scene?.line || r.choices[style].reply;
  const title = receipt?.title || last?.what || '谢谢你来帮忙';
  const note = home.todo ? '「' + home.kit[home.todo].title + '」等你布置'
    : home.count === 1 ? '再帮一次忙就能拿到第二张草图。' : '两张草图都完成了，可以随时换展。';
  return h('div', {class:'reqcard cool', role:'status'},
    h('div', {class:'req-strap'}, h('b',{}, '已交付'), h('span',{'data-req-wait':''}, timeLine(r.wait))),
    h('strong', {class:'req-finished-title'}, title),
    h('p',{class:'say'}, '「' + answer + '」'),
    receipt && payment(receipt,true),
    receipt?.souvenir && h('p',{},'收到纪念 · ' + receipt.souvenir.name),
    h('div',{class:'req-pay-row'},h('b',{},note),go.button('corner','req-main',go.corner,home.todo ? '看看草图' : '查看橱窗')));
}

function entries(r, home, go) {
  const dyeLink = isDye(r.def) && r.state !== 'cool';
  const script = { offer:'剧场接取', active:'委托剧场', ready:'剧场交付' };
  return h('nav', {class:'resident-entry', 'aria-label':'街坊来往'},
    go.button('resident','alt',go.resident, '居民日常'),
    r.state !== 'cool' && go.button('corner','alt',go.corner,home.todo ? '草图待摆' : '街坊橱窗'),
    dyeLink && go.button('dye','alt',go.dye,'去奇想染坊'),
    r.state !== 'cool' && go.button('req-story','alt',go.story,script[r.state]));
}

function journal(r, go, receipt) {
  const { npc:n, id, def, theme } = r;
  const list = reqTrackList(), souvenirs = reqSouvenirs(), choices = reqChoices(id);
  const history = reqTimeline().filter(e => e.npc === id);
  const item = (cls, label, ...lines) => h('details', {class:cls},
    h('summary',{onclick:() => audio.sfx('tab'),'data-req-fold':cls},label), ...lines);
  return h('div', {class:'req-journal'},
    r.state === 'active' && def.type === 'fabric' && fabricGuide(def),
    r.state !== 'cool' && item('req-notes','委托手记 · ' + def.title,
      [def.story, def.subtext, r.state === 'ready' && def.afterword].filter(Boolean).map(line => h('p',{},line))),
    receipt && item('req-notes','这次的回信',
      [receipt.scene?.ambient,receipt.afterword,receipt.detail].filter(Boolean).map(line => h('p',{},line))),
    item('req-bio-details',n.name + '的小镇小传 · ' + n.title,
      !theme.done && h('p', {class:'req-goal-theme','data-req-theme':theme.step}, '第 ' + (theme.step+1) + '/' + theme.total + ' 段　' + theme.line),
      h('p',{},n.desc), (n.story || []).map(line => h('p',{},line))),
    h('section', {class:'req-track-block','data-req-track-block':''},h('h4',{},'手上的委托 · ' + list.length),
      list.length ? list.map(row => h('div', {class:'req-track-row','data-req-track':row.id},
        h('b',{}, row.name), h('span',{},row.where + ' · ' + row.condition + '　' + row.next),
        row.id !== id && h('button',{type:'button',class:'btn sm alt','data-req-track-jump':row.id,onclick:go.guard(() => go.jump(row.id))},'查看')))
        : h('p',{},'暂时没有接下别的委托。')),
    souvenirs.length > 0 && h('section',{class:'req-souvenir-block','data-req-souvenir-block':''},
      h('h4',{},'街坊的纪念'),souvenirs.map(s => h('span',{class:'req-souvenir','data-req-souvenir':s.id},s.name))),
    history.length > 0 && h('details',{class:'req-timeline-block','data-req-timeline':id},
      h('summary',{'data-req-fold':'timeline'}, '和' + n.name + '的来往 · ' + history.length + ' 条'),
      history.slice().reverse().map(e => h('p',{}, e.day + '　' + e.what + (choices[e.choice] ? ' · ' + choices[e.choice].label : '')))));
}
