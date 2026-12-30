// 联机做客 · 面板与安装：联机入口面板（远程/局域网、迎客/做客）、侧栏注册、每帧钩子。
import { h } from '../../core/util.js';
import { app } from '../../core/app.js';
import { bus } from '../../core/state.js';
import { audio } from '../../core/audio.js';
import { svg } from '../../ui/components/svg.js';
import { roomCodeEntry } from '../../ui/components/room-code.js';
import { panelArt } from '../../ui/components/panel-art.js';
import { click, navigateButtonGrid } from '../../ui/components/actions.js';
import { account } from '../../core/account.js';
import { LanAdapter } from '../../net/lan-adapter.js';
import { lanPairingView } from '../../net/lan-pair.js';
import { memberNote, requireRemoteHost } from '../../ui/member-notice.js';
import { VisitSession, recoverVisitBackup } from './visit-session.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { visitRecordKey, visitArchiveButton } from './visit-records.js';

function lobbyButton(label, data, run, cls = '') {
  return h('button', { class: 'visit-choice ' + cls, type: 'button', [data]: '', onclick: click(run) }, label);
}

function lobbyCard(role, title, description, action) {
  return h('section', { class: 'visit-macaron-card is-' + role }, panelArt('visit-' + role, 'visit-card-art'),
    h('h3', { class: 'visit-card-title' }, svg(role === 'host' ? 'home' : 'mapPin'), title),
    h('p', { class: 'visit-card-desc' }, description), action);
}

function codeEntry(session, enter, ui) {
  const { input, submit } = roomCodeEntry({
    className: 'visit-code-input', draft: session._codeDraft, enter,
    change: value => { session._codeDraft = value; },
    invalid: message => ui.toast(message, { kind: 'warn' }),
  });
  return h('div', { class: 'visit-join-row' }, input, lobbyButton('去做客', 'data-visit-join', submit, 'sea'));
}

function visitPanel(game, session, existing = null, opts = {}) {
  const ui = game.ui;
  if (!opts.onBack && ui._pendingModalBack) { opts = { ...opts, ...ui._pendingModalBack }; ui._pendingModalBack = null; }
  let m = existing;
  let lan = session._panelLan === true;
  let lanFlow = opts.lanFlow || null;
  const owner = visitRecordKey(), epoch = (session._panelEpoch || 0) + 1;
  session._panelEpoch = epoch;
  let busy = false;
  const current = () => session._panelEpoch === epoch && !m?.veil._closed && owner === visitRecordKey();
  const idle = () => current() && session.mode === 'idle';
  const focus = selector => m?.content.querySelector(selector)?.focus({ preventScroll: true });

  function cancelPair() {
    const pair = session._activePair;
    session._activePair = null;
    pair?.cancel();
  }

  function safeToTravel() {
    if (!idle()) return false;
    if (!account.profile || LOCAL_PLAY) {
      ui.toast(LOCAL_PLAY ? '请在普通存档里登录后串门。' : '请先登录，再和朋友串门。', { kind: 'warn' });
      return false;
    }
    if (game.town && !game.busy && !game.town.photoOn && !game.town.decor?.active && !account.activeRoom && ui.modals === 1) return true;
    ui.toast('请先结束当前活动或房间，再打开联机做客。', { kind: 'warn' });
    return false;
  }

  function updateMode(next, flow = null) {
    if (!idle()) return;
    cancelPair();
    lan = session._panelLan = next;
    lanFlow = flow;
    render();
    focus(flow ? '[data-lan-pair] textarea:not([hidden])' : '.visit-mode-row [aria-pressed=true]');
  }

  function backToLobby() {
    if (!idle() || !lanFlow) return false;
    const prev = lanFlow;
    updateMode(true);
    focus(prev === 'host' ? '[data-visit-lan-host]' : '[data-visit-lan-join]');
    return true;
  }

  function openHome() {
    if (game.town.zone !== 'home') game.town.setZone('home');
  }

  async function host() {
    if (!idle() || busy || lan) return;
    busy = true;
    try {
      const canHost = await requireRemoteHost(ui, { onLan: () => updateMode(true, 'host') });
      if (!canHost || lan || !safeToTravel()) return;
      m.close(true);
      openHome();
      const result = await session.startHosting();
      if (result.ok) scheduleHostInvite(session, game);
    } finally { busy = false; }
  }

  function enter(code) {
    if (busy || lan || !safeToTravel()) return;
    session._codeDraft = '';
    m.close(true);
    void session.startJoining(code);
  }

  function login() {
    if (!idle()) return;
    m.close(true);
    ui.withBack(() => ui.visitPanel(opts), '联机做客', () => ui.accountPanel());
  }

  function lobby() {
    const modes = h('div', { class: 'visit-mode-row', role: 'group', 'aria-label': '连接方式', onkeydown: navigateButtonGrid },
      ['远程联机', '局域网联机'].map((label, i) => h('button', { type: 'button', 'aria-pressed': String(!!i === lan),
        onclick: click(() => { if (lan !== !!i) updateMode(!!i); }, 'tab') }, label)));
    const archive = visitArchiveButton(ui, idle, () => focus('[data-visit-history]'));
    const atHome = game.town?.zone === 'home';
    const hostCard = lan ? lobbyCard('host', '我来开门', '同一 Wi-Fi 或热点下，一次接待一位。先分享后院，小屋另开。',
      lobbyButton(atHome ? '生成配对码' : '配对后回后院迎客', 'data-visit-lan-host', () => updateMode(true, 'host'), 'rose'))
      : lobbyCard('host', '我来开门', '好友能看到房间码。一次接待一位，默认只逛后院，小屋另开。',
        lobbyButton(atHome ? '开门迎客' : '回后院开门迎客', 'data-visit-host', host, 'rose'));
    const joinCard = lan ? lobbyCard('join', '我去串门', '下一步配对并回传。参观不带走家具，点「回家」退出。',
      lobbyButton('填写配对码', 'data-visit-lan-join', () => updateMode(true, 'guest'), 'sea'))
      : lobbyCard('join', '我去串门', '输入房间码，可散步、点赞和合影。不能带走家具，点「回家」退出。', codeEntry(session, enter, ui));
    const loginNote = LOCAL_PLAY ? '当前是自由试玩。请用普通存档登录后串门。' :
      !account.profile ? '进入后院前，双方都要登录。' : '';
    return h('div', { class: 'visit-panel' },
      h('div', { class: 'visit-head' }, h('h2', {}, '联机做客'), modes, archive),
      h('div', { class: 'visit-cards-grid', onkeydown: navigateButtonGrid }, hostCard, joinCard),
      loginNote && h('div', { class: 'visit-signin' }, h('span', {}, loginNote),
        !LOCAL_PLAY && lobbyButton('去登录', 'data-visit-login', login)),
      memberNote({ folded: true }));
  }

  function pairPanel() {
    cancelPair();
    const role = lanFlow;
    let status;
    const pair = lanPairingView({
      onStatus: text => { if (status) status.textContent = text || ''; },
      role,
      onConnected: link => {
        if (session._activePair !== pair || role !== lanFlow || !safeToTravel()) { link.close(); return; }
        session._activePair = null;
        m.close(true);
        const adapter = new LanAdapter(link);
        if (role === 'host') openHome();
        void (role === 'host' ? session.startHostingLan(adapter) : session.startJoiningLan(adapter));
      },
    });
    session._activePair = pair;
    status = pair.el.querySelector('[data-lan-pair-status]');
    const body = h('div', { class: 'visit-panel' },
      h('div', { class: 'visit-head' }, h('h2', {}, role === 'host' ? '局域网迎客' : '局域网做客'),
        lobbyButton('返回选择', 'data-visit-pair-back', backToLobby)),
      h('p', { class: 'visit-note' }, !owner ? '先看看配对方式。双方登录普通存档后才能进后院。' :
        '两台设备连接同一个 Wi-Fi 或热点。请只把配对码和回传码告诉这次串门的朋友。'), pair.el);
    void pair.start();
    return body;
  }

  function roomPanel() {
    const { mode, mp, _generation: generation } = session;
    const waiting = mode === 'hosting' && !mp?.peer;
    const connected = !!mp?.handshakeDone && (mode === 'visiting' || mode === 'hosting');
    const code = waiting && !session.lanMode && /^\d{6}$/.test(String(mp?.roomCode || '')) && String(mp.roomCode);
    const same = () => current() && session.mp === mp && generation === session._generation && mode === session.mode;
    const back = selector => ({ onBack: () => ui.visitPanel({ ...opts, focusSelector: selector }), backLabel: '联机做客' });
    function open(next) {
      if (!same()) return;
      m.close(true);
      next();
    }
    const title = { leaving: '正在结束联机', joining: '正在连接后院', hosting: waiting ? '等朋友来敲门' : '迎客中', visiting: '正在做客' };
    const detail = {
      leaving: '连接关闭后，就能再次迎客或串门。', joining: '正在连接朋友并加载后院，可以展开屏幕右上角的状态条取消。',
      hosting: connected ? session._peerName() + ' 已连接。在「迎客互动」里查看同步状态、开放小屋或标记路线。' :
        code ? '邀请一位朋友来做客。对方连入后，房间码就会收起。' : '正在等待连接，右上角的状态条会提示进度。',
      visiting: session.town.zone === 'house' ? '正在参观朋友的小屋。打开「做客互动」可回到后院。'
        : '在' + session._peerName() + '的后院。主人开放小屋后，打开「做客互动」即可进屋参观。',
    };
    const actions = h('div', { class: 'visit-acts', onkeydown: navigateButtonGrid },
      connected && lobbyButton('做客互动', 'data-visit-open-interact', () => open(() =>
        session._openInteractPanel(back('[data-visit-open-interact]'))), 'rose'),
      connected && lobbyButton('房间对话', 'data-visit-open-chat', () => open(() =>
        ui.withBack(back('[data-visit-open-chat]').onBack, '联机做客', () => ui.openInGameChat('room'))), 'sea'),
      code && lobbyButton('选好友邀请', 'data-visit-invite', () => open(() => ui.friendsPanel(back('[data-visit-invite]'))), 'rose'),
      lobbyButton(connected || code ? (session.town.zone === 'house' ? '继续参观' : '去后院') : '知道了', 'data-visit-dismiss', () => { if (same()) m.close(true); }),
      ['joining', 'hosting'].includes(mode) && lobbyButton(mode === 'joining' ? '取消连接' : '结束迎客', 'data-visit-cancel',
        () => { if (same()) void session.leave('cancel'); }));
    return h('div', { class: 'visit-panel' },
      h('div', { class: 'visit-head' }, h('h2', {}, title[mode])),
      h('div', { class: 'visit-macaron-card is-' + (mode === 'hosting' ? 'host' : 'join') },
        code && h('div', { class: 'visit-code-pill' }, h('span', { class: 'visit-code-pill-label' }, '房间码'),
          h('strong', { class: 'visit-panel-code num' }, code)),
        h('p', { class: 'visit-card-desc' }, detail[mode]), actions));
  }

  function render() {
    if (!current()) return m;
    if (!idle() || !lan || !lanFlow) cancelPair();
    const body = idle() ? lanFlow && lan ? pairPanel() : lobby() : roomPanel();
    session._panelEscape = backToLobby;
    if (m) m.content.replaceChildren(body);
    else {
      const shell = h('div', { class: 'visit-pages' }, body);
      m = ui.modal(shell, {
        ribbon: '联机', cls: 'live-modal visit-lobby-modal', onBack: opts.onBack, backLabel: opts.backLabel,
        onEscape: () => session._panelEscape?.() || false,
        onClose: () => {
          cancelPair();
          session._panelEscape = null;
          session._panel = null;
        },
      });
      session._panel = m;
    }
    m.visitOptions = opts;
    if (opts.focusSelector) focus(opts.focusSelector);
    return m;
  }
  return render();
}

function scheduleHostInvite(session, game) {
  const generation = session._generation, mp = session.mp;
  setTimeout(() => {
    if (session._generation !== generation || session.mp !== mp || session.mode !== 'hosting' || !mp?.roomCode) return;
    const panel = session._panel;
    if (panel && panel.veil && !panel.veil._closed) return;
    visitPanel(game, session);
  }, 50);
}

export function installVisit(game, ui) {
  const session = new VisitSession({ game });
  game.visitSession = session;
  // 会话异步收尾结束后面板若还开着，刷新回空闲态（见 visit-session.leave 的 finally）
  session._panelRefresh = () => session._panelRender?.();
  session._panelRender = () => {
    const modal = session._panel;
    if (modal && !modal.veil._closed) visitPanel(game, session, modal, modal.visitOptions);
  };
  let owner = visitRecordKey();
  globalThis.addEventListener?.('nuannuan:account', () => {
    const nextOwner = visitRecordKey();
    if (owner !== nextOwner) {
      owner = nextOwner;
      session._codeDraft = '';
      session._panel?.close(true);
    }
    if (session.mode !== 'idle' && (session._accountId !== account.profile?.id || session._memo?.key !== nextOwner)) void session.leave('账号已变化');
  });
  bus.on('stateReplaced', () => { if (session.mode !== 'idle') void session.leave('存档已切换'); });
  bus.on('reset', () => { if (session.mode !== 'idle') void session.leave('存档已重置'); });
  globalThis.addEventListener?.('pagehide', () => { void session.leave('关闭页面'); });
  // Background timers are throttled; restore explicitly before suspension.
  document.addEventListener('visibilitychange', () => { if (document.hidden) void session.leave('切到后台'); });
  app.hooks.push((dt) => session.update(dt));
  ui.visitPanel = (opts = {}) => {
    // 面板还开着就复用（刷新内容），避免叠窗触发 canStart 的弹窗守卫
    const open = session._panel && session._panel.veil && !session._panel.veil._closed;
    return visitPanel(game, session, open ? session._panel : null, opts);
  };
  // 侧栏入口（头像菜单 · 日常与家园组）；本地试玩/未登录时点击走面板内的引导态
  const entry = h('button', { type: 'button', class: 'ibtn', 'aria-label': '联机做客', onclick: () => { audio.init(); audio.sfx('click'); ui.visitPanel(); } },
    h('span', {}, svg('door')), h('span', {}, '做客'));
  ui.registerMenuEntry?.({ el: entry, id: 'visit', section: 'daily', order: 30 });
  return session;
}

export { recoverVisitBackup };
