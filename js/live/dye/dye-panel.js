// 奇想染坊大厅：首页四大块，进去后每页只放一种玩法（标签切换），底部固定「说明 + 开始」。样式在 css/dye-lobby.css，模型图标在 ui/components/dye-icons.js。
// 第一层（首页）：四个横向排列的 3D 模式大板块（单机模式 / 联机模式 / 训练营 / 趣味挑战）
// 第二层（子页）：点击任一板块进入对应专属子页面（选图与单机设置 / 联机房间大厅 / 四阶训练营 / 印花与保卫战挑战 / 布料展柜 / 染坊纪录）
import { h } from '../../core/util.js';
import { audio } from '../../core/audio.js';
import { feel } from '../../core/kernel.js';
import { S, bus, getStat, save, stat } from '../../core/state.js';
import { svg } from '../../ui/components/svg.js';
import { roomCodeEntry } from '../../ui/components/room-code.js';
import { dyeIcon, patternIcon } from '../../ui/components/dye-icons.js';
import { account } from '../../core/account.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { ACHS, CLOTH, DECO } from '../../data.js';
import { DyeRoomClient } from '../../net/dye-room-client.js';
import { LanDyeHost, LanDyeGuest } from '../../net/lan-dye.js';
import { lanPairingView } from '../../net/lan-pair.js';
import { LAN_STEPS } from '../../shared/member-copy.js';
import { memberNote, memberRequiredDialog, requireRemoteHost, isMemberRequired } from '../../ui/member-notice.js';
import { TERRAIN_LAYOUTS } from '../../shared/dye-terrain.js';
import { dailyPattern, CLOTH_LIMIT, createDyeState, DYE_MODES, DYE_MAPS, DEFENSE_DIFFICULTY, FABRIC_DECOR_IDS, DYE_COLLECTION_REWARDS, exhibitionTheme, exhibitionScore, grantDyeCollectionRewards, PRACTICE_STEPS, PATTERNS, PATTERN_GROUPS, PATTERN_ROLES, PATTERN_MODES } from '../../shared/dye.js';
import { cabinetActions, cabinetNotice, localClothSlots } from './dye-cabinet.js';
import { clothCanvas, clothTitle } from '../../games/dye/dye-art.js';
import { createDyeStudio } from './dye-studio.js';
import { TEAM_ROLE_LIST, teamRoleOf, TEAMS_ORDER_VARIANT, nextSpawnSide, teamsMarkLine } from '../../shared/dye-teams.js';
import { titleFor } from '../../shared/dye-titles.js';
import { activeReqs, fabricClothMatches } from '../../core/requests.js';
import { COLOR_NAMES, PALETTE, FIELD } from '../../shared/dye-workshop-mech.js';
import { DEFENSE_POSTS, GUARD_DUTY } from '../../shared/dye-patrol.js';

const DYE_ACHS = ['a_dye1', 'a_dye2', 'a_dye3', 'a_dye_win', 'a_dye_cat', 'a_dye_cloth', 'a_dye_comeback', 'a_dye_clean', 'a_dye_bastion'];

// 自动展开隐藏分层：当测试或脚本对子层内元素调用 scrollIntoView 时同步切到对应子层
if (typeof Element !== 'undefined' && !Element.prototype._layeredScrollPatched) {
  const origScroll = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...args) {
    let cur = this;
    while (cur && cur !== document.body) {
      if (typeof cur._revealLayer === 'function') cur._revealLayer();
      cur = cur.parentElement;
    }
    return origScroll.apply(this, args);
  };
  Element.prototype._layeredScrollPatched = true;
}


function defensePlan(duty, choose) {
  return h('div', { class: 'dye-defense-board', role: 'group', 'aria-label': '选择主守订单，另外两圈由居民负责' },
    ...DEFENSE_POSTS.map(({ id, name, x, z }) => h('button', {
      type: 'button', class: 'dye-defense-post', 'data-dye-post': id, 'aria-pressed': String(duty === id),
      'aria-label': `${id + 1} 号 · ${name} · ${duty === id ? '我守' : '居民'}`,
      style: `--x:${100 * x / FIELD.cols}%;--z:${100 * z / FIELD.rows}%`,
      onclick: () => choose(id),
    }, h('b', {}, (id + 1) + ' 号'), h('small', {}, duty === id ? '我守' : '居民'))));
}

export function openDyePanel(ui, game, opts = null) {
  const pendingBack = (!opts?.onBack && ui._pendingModalBack) ? ui._pendingModalBack : null;
  if (pendingBack) ui._pendingModalBack = null;
  const backOpts = pendingBack ? { ...(opts || {}), onBack: pendingBack.onBack, backLabel: pendingBack.backLabel } : (opts || {});
  const source = S;
  if (!S.dye) S.dye = createDyeState();
  const dye = () => S.dye;
  let m = null;
  let net = null;
  let phase = 'idle';          // idle | hosting | lobby | joining
  let roomCode = '';
  let bots = 2;
  let botLevel = S.dye?.botLevel === 'easy' ? 'easy' : 'normal';
  // 大乱斗里自己的染料颜色（布的主色就是染得最多的颜色）；居民布料委托可直接带着想要的颜色打开
  const okColor = (c) => Number.isSafeInteger(c) && c >= 1 && c < PALETTE.length;
  let dyeColor = okColor(opts?.color) ? opts.color : okColor(S.dye?.color) ? S.dye.color : 1;
  if (okColor(opts?.color)) { S.dye = { ...(S.dye || {}), color: opts.color }; save(); }
  let terrainLayout = Object.hasOwn(TERRAIN_LAYOUTS, S.dye?.terrainLayout || '') ? S.dye.terrainLayout : 'forked';
  let mapTheme = Object.hasOwn(DYE_MAPS, ui._dyeMapTheme || '') ? ui._dyeMapTheme : 'canyon';
  let keepNet = false;
  let starting = false;
  let capacity = 8;
  let onlineMode = 'brawl';
  let lanPair = null;
  let tabs = { solo: 'brawl', online: 'remote', challenge: 'pattern' }; // 各页当前标签
  let teamVariant = S.dye?.teamsVariant === 'order' ? 'order' : 'normal';
  let error = '';
  let codeDraft = '';
  let patternMode = 'challenge';
  let patternRole = 'free';
  let patternPick = Object.hasOwn(PATTERNS, opts?.pattern || '') ? opts.pattern : null;
  let defenseDifficulty = Object.hasOwn(DEFENSE_DIFFICULTY, S.dye?.defenseDifficulty || '') ? S.dye.defenseDifficulty : 'standard';
  let defensePost = 0;

  let activeLayer = opts?.layer || 'home';
  const cabinet = cabinetActions(ui, () => m && !m.veil._closed && S === source ? dye() : null);

  const closeNet = () => {
    if (!net) return;
    const n = net;
    net = null;
    if (n.active) void n.leave();
  };

  const startLocal = async (mode, preset = null) => {
    if (starting) return;
    const slots = localClothSlots(mode, preset?.patternMode || S.dye?.patternMode);
    if (!await cabinet.allow(slots) || starting || !m || S !== source) return;
    starting = true;
    feel.cue('ui_confirm');
    m?.close(true);
    const teams = mode === 'teams';
    if (preset) {
      void game.startDye({
        mode, bots: preset.bots, botLevel: preset.botLevel || botLevel, duration: preset.duration, terrainLayout: preset.terrainLayout || terrainLayout, mapTheme: preset.id ? (preset.mapTheme || 'canyon') : ((mode === 'pattern' || mode === 'defense') ? (preset.mapTheme || 'canyon') : (preset.mapTheme || mapTheme)), machineOpenAt: preset.machineOpenAt,
        patternMode: preset.patternMode, patternRole: preset.patternRole, pattern: preset.pattern, duet: preset.duet,
        defenseDifficulty: mode === 'defense' ? (preset.defenseDifficulty || defenseDifficulty) : undefined,
        defensePost: mode === 'defense' ? defensePost : undefined,
        role: teams ? (preset.role || S.dye?.teamsRole) : undefined, variant: teams ? preset.variant : undefined,
      });
      return;
    }
    void game.startDye({ mode, bots: mode === 'teams' ? 3 : bots, botLevel, color: mode === 'brawl' ? dyeColor : undefined, terrainLayout, mapTheme: (mode === 'pattern' || mode === 'defense') ? 'canyon' : mapTheme,
      defenseDifficulty: mode === 'defense' ? defenseDifficulty : undefined,
      role: teams ? S.dye?.teamsRole : undefined, variant: teams ? S.dye?.teamsVariant : undefined });
  };

  const startOnline = () => {
    if (!net || starting) return;
    starting = true;
    keepNet = true;
    feel.cue('ui_confirm');
    const state = net.state;
    m?.close(true);
    void game.startDye({ net, role: net.role, mode: state.mode, mapTheme: state.mapTheme || state.effect?.mapTheme || ((state.mode === 'pattern' || state.mode === 'defense') ? 'canyon' : mapTheme), seed: state.seed,
      players: state.members.map(p => ({ i: p.i, n: p.name, b: 0 })) });
  };

  const beginHost = async () => {
    activeLayer = 'online';
    error = '';
    const guard = onlineGuard();
    if (guard) { error = guard; render(); return; }
    if (!await requireRemoteHost(ui, { onLan: () => beginLan('host') })) return;
    if (!await cabinet.allow(1, '继续开房') || phase !== 'idle' || net || !m) return;
    closeNet();
    net = new DyeRoomClient({
      api: account, outfit: { ...S.outfit }, fabric: S.dye?.dressPrints?.[S.outfit.dress]?.thumb || null, capacity, mode: onlineMode, mapTheme: (onlineMode === 'pattern' || onlineMode === 'defense') ? 'canyon' : mapTheme,
      onEvent: (ev) => onNetEvent(ev),
    });
    phase = 'hosting';
    render();
    const current = net;
    const r = await current.host();
    if (net !== current || source !== S) return;
    if (!r?.ok) {
      phase = 'idle';
      closeNet();
      if (isMemberRequired(r)) memberRequiredDialog(ui, { onLan: () => beginLan('host') });
      else error = r?.error || '房间开不起来，请稍后再试';
    } else {
      roomCode = String(net.roomCode || '');
    }
    render();
  };

  const beginJoin = async (code) => {
    error = '';
    const guard = onlineGuard();
    if (guard) { error = guard; render(); return; }
    if (!await cabinet.allow(1, '继续加入') || phase !== 'idle' || net || !m) return;
    activeLayer = 'online';
    closeNet();
    net = new DyeRoomClient({
      api: account, outfit: { ...S.outfit }, fabric: S.dye?.dressPrints?.[S.outfit.dress]?.thumb || null, capacity, mode: onlineMode, mapTheme: (onlineMode === 'pattern' || onlineMode === 'defense') ? 'canyon' : mapTheme,
      onEvent: (ev) => onNetEvent(ev),
    });
    phase = 'joining';
    render();
    const current = net;
    const r = await current.join(code);
    if (net !== current || source !== S) return;
    if (!r?.ok) {
      error = r?.error || '进不去这个房间，核对一下房间码';
      phase = 'idle';
      closeNet();
    }
    render();
  };

  const beginLan = async (role) => {
    const slots = role === 'guest' || onlineMode === 'pattern' ? 2 : 1;
    if (!await cabinet.allow(slots, '继续配对') || phase !== 'idle' || net || !m) return;
    activeLayer = 'online';
    if (game.busy) { error = '现在不方便，稍后再试'; render(); return; }
    error = ''; closeNet(); phase = 'idle';
    const outfit = { ...S.outfit }, fabric = S.dye?.dressPrints?.[S.outfit.dress]?.thumb || null, name = String(account.profile?.username || '暖暖').slice(0, 12);
    const view = lanPairingView({
      role,
      onStatus: () => {},
      onConnected: async (link) => {
        if (lanPair?.view !== view) return;
        lanPair = null;
        if (role === 'host') {
          net = new LanDyeHost({ mode: onlineMode, mapTheme: (onlineMode === 'pattern' || onlineMode === 'defense') ? 'canyon' : mapTheme, outfit, fabric, name, loadGate: true });
          net.setHandler((ev) => onNetEvent(ev));
          net.attach(link);
          roomCode = '';
          net.publish();
          return;
        }
        const guest = new LanDyeGuest({ outfit, fabric, name });
        net = guest; phase = 'joining'; render();
        guest.setHandler((ev) => onNetEvent(ev));
        const r = await guest.joinLan(link);
        if (net !== guest) return;
        if (!r?.ok) { error = r?.error || '没连上房主，请重新配对'; closeNet(); phase = 'idle'; render(); }
      },
    });
    lanPair = { role, view };
    render();
    void view.start();
  };
  const cancelLan = () => { lanPair?.view.cancel(); lanPair = null; render(); };

  const onlineGuard = () => {
    if (LOCAL_PLAY) return '自由试玩档不能联机，请用正式存档登录后再来';
    if (!account.profile) return '联机需要先登录账号';
    if (game.busy) return '现在不方便，稍后再试';
    return '';
  };

  const onNetEvent = (ev) => {
    if (!net) return;
    activeLayer = 'online';
    if (ev.type === 'state') {
      const st = ev.state;
      roomCode = st.code;
      if (['loading', 'countdown', 'play', 'over'].includes(st.phase)) { startOnline(); return; }
      if (st.phase === 'closed') { error = '房主离开了，房间已关闭'; closeNet(); phase = 'idle'; }
      else phase = 'lobby';
      render();
    } else if (ev.type === 'peer-left') {
      error = ev.error || '染坊连接已中断，请重新进入';
      closeNet(); phase = 'idle'; render();
    }
  };

  const PAGE_TITLES = { home: '奇想染坊', solo: '单机模式', online: '联机模式', camp: '训练营', challenge: '趣味挑战', gallery: '布料柜', ach: '染坊纪录' };
  const navDyeRow = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    if (e.target?.closest?.('input, textarea, select')) return;
    const row = e.target?.closest?.('.dye-hub-grid, .dye-maps, .dye-field, .dye-practice-row, .dye-pattern-picks, .dye-cloths, .dye-cloth-actions, .dye-topbar-tools, .dye-online-split, .dye-row, .dye-recovery');
    if (!row) return;
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !row.matches?.('.dye-hub-grid, .dye-maps, .dye-practice-row, .dye-pattern-picks, .dye-cloths, .dye-recovery')) return;
    const btns = [...row.querySelectorAll('button:not(:disabled)')].filter(b => !b.hidden);
    const idx = btns.indexOf(e.target?.closest?.('button'));
    if (idx < 0 || btns.length < 2) return;
    e.preventDefault();
    audio.sfx('tab');
    const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
    btns[(idx + step + btns.length) % btns.length]?.focus({ preventScroll: true });
  };
  const body = h('div', { class: 'dye-panel', onkeydown: navDyeRow });
  const setLayer = (next) => {
    const prev = activeLayer;
    activeLayer = next;
    for (const pane of body.querySelectorAll('[data-dye-layer]')) {
      const on = pane.getAttribute('data-dye-layer') === next;
      pane.classList.toggle('active', on);
    }
    for (const pill of body.querySelectorAll('[data-dye-nav]')) {
      const on = pill.getAttribute('data-dye-nav') === next;
      pill.classList.toggle('on', on);
      pill.setAttribute('aria-pressed', String(on));
    }
    const titleEl = body.querySelector('[data-dye-page-title]'), backEl = body.querySelector('[data-dye-back]'), rankEl = body.querySelector('[data-dye-title]');
    if (titleEl) titleEl.textContent = PAGE_TITLES[next] || PAGE_TITLES.home;
    if (backEl) backEl.hidden = next === 'home';
    if (rankEl) rankEl.hidden = next !== 'home';
    const modalBody = body.closest('.modal-body');
    if (modalBody) modalBody.scrollTop = 0;
    if (next === 'home' && prev && prev !== 'home') {
      (body.querySelector(`[data-dye-hub="${prev}"]`) || body.querySelector(`[data-dye-nav="${prev}"]`))?.focus({ preventScroll: true });
    } else if (next !== 'home') {
      const activePane = body.querySelector(`[data-dye-layer="${next}"]`);
      (activePane?.querySelector('button:not(:disabled), input:not(:disabled), select:not(:disabled)') || body.querySelector('[data-dye-back]'))?.focus({ preventScroll: true });
    }
  };

  const makeLayerPane = (id, content) => {
    const pane = h('div', {
      class: 'dye-layer-pane' + (activeLayer === id ? ' active' : ''),
      'data-dye-layer': id,
    }, content);
    pane._revealLayer = () => { if (activeLayer !== id) setLayer(id); };
    return pane;
  };

  // 分段标签：同一页的几种玩法一次只显示一种
  const setTab = (page, id) => {
    audio.sfx('tab');
    feel.cue('ui_tick');
    tabs[page] = id;
    for (const el of body.querySelectorAll(`[data-dye-tabs="${page}"] [data-dye-tab]`)) {
      const on = el.dataset.dyeTab === id;
      el.classList.toggle('on', on);
      el.setAttribute('aria-selected', String(on));
    }
    for (const el of body.querySelectorAll(`[data-dye-tab-pane="${page}"]`)) el.classList.toggle('active', el.dataset.tabId === id);
  };
  const segs = (page, items) => h('div', {
    class: 'dye-segs bento-stat-bar', role: 'tablist', 'data-dye-tabs': page,
    onkeydown: (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const idx = items.findIndex(([id]) => tabs[page] === id);
      if (idx < 0 || items.length < 2) return;
      e.preventDefault();
      const nextId = items[(idx + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length][0];
      setTab(page, nextId);
      body.querySelector(`[data-dye-tabs="${page}"] [data-dye-tab="${nextId}"]`)?.focus({ preventScroll: true });
    }
  },
    ...items.map(([id, label, icon]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tabs[page] === id), class: 'dye-seg bento-tile' + (tabs[page] === id ? ' on' : ''), 'data-dye-tab': id, onclick: () => setTab(page, id) }, icon ? dyeIcon(icon) : null, label)));
  const segPane = (page, id, content) => {
    const pane = h('div', { class: 'dye-seg-pane' + (tabs[page] === id ? ' active' : ''), 'data-dye-tab-pane': page, 'data-tab-id': id }, content);
    pane._revealLayer = () => { if (tabs[page] !== id) setTab(page, id); }; // 与层一样：滚到里面的元素时自动切过来
    return pane;
  };
  // 一组单选：标签 + 几个小按钮
  const field = (label, ...items) => h('div', { class: 'dye-field' }, h('span', { class: 'dye-field-label' }, label), ...items);
  // 一张玩法卡：选项区可滚动，底栏固定写一句说明和开始键
  const playCard = (cls, main, note, start, extra = {}) => h('section', { class: 'dye-card dye-play bento-row-card ' + cls, ...extra },
    h('div', { class: 'dye-play-main' }, ...main),
    h('div', { class: 'dye-play-foot bento-stat-bar' }, h('p', {}, note), start));

  const render = () => {
    if (!m || S !== source) return;
    if (phase !== 'idle' || lanPair || error) activeLayer = 'online';
    const pat = dailyPattern(dayKey());
    const clothCount = dye().clothsList?.length || 0;
    const duetButton = location => h('button', {
      type: 'button', class: 'btn dye-duet-start', 'data-dye-duet': location,
      onclick: () => startLocal('pattern', {
        bots: 0, duet: true, patternMode, terrainLayout: 'flat', pattern: patternPick || pat.id,
      }),
    }, svg('users'), '同屏双人印花');

    // 首页：四大块（前两张高频核心主海报卡 + 后两张清爽次级磁贴）
    const hubCards = [
      { id: 'solo', cls: 'hub-solo is-hero', icon: 'solo', badge: '5 图激战', title: '单机模式', sub: '和居民抢染，5 张地图', cta: '▶ 选图出击', hint: '缤纷对决与双队合作工坊，5 张特色染坊地图随心切换' },
      { id: 'online', cls: 'hub-online is-hero', icon: 'online', badge: '远程 / 局域网', title: '联机模式', sub: '和朋友一起，局域网免费', cta: '▶ 房间大厅', hint: '远程建房或局域网零门槛直连，与好友同场挥洒色彩' },
      { id: 'challenge', cls: 'hub-challenge is-sub', icon: 'challenge', badge: '每日委托', title: '趣味挑战', sub: `今日图案：${pat.name}`, cta: '进入挑战 ›', hint: '奇想印花挑战与布料保卫战，完成染色委托留存珍藏画作' },
      { id: 'camp', cls: 'hub-camp is-sub', icon: 'camp', badge: '四阶速成', title: '训练营', sub: '四段短练习，随时开练', cta: '开始练习 ›', hint: '从移动涂抹到机关抢染，四阶短训快速掌握染坊手感' },
    ];

    // 单机：上面选地图，下面标签切玩法
    const mapNames = { canyon: 'canyon', turntable: 'turntable', zipline: 'zipline', ribbon: 'ribbon', sponge: 'sponge' };
    const mapRow = h('div', { class: 'dye-maps dye-sub-header bento-stat-bar', 'data-dye-map': '' },
      ...Object.values(DYE_MAPS).map((mp) => h('button', {
        type: 'button', class: 'dye-pick dye-map-card dye-map-tile bento-row-card bento-tile' + (mapTheme === mp.id ? ' on' : ''),
        'data-map-theme': mp.id, 'aria-pressed': String(mapTheme === mp.id), title: mp.hint,
        onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); mapTheme = mp.id; ui._dyeMapTheme = mp.id; render(); },
      }, dyeIcon(mapNames[mp.id] || 'paint'), h('b', { class: 'dye-map-name' }, mp.name))));
    const teamRounds = dye().teamsRounds || 0;
    const startTeams = () => {
      S.dye = { ...(S.dye || {}), teamsVariant: teamVariant === 'order' ? 'order' : null }; save();
      if (teamVariant === 'order') startLocal('teams', { bots: 3, variant: 'order' }); else startLocal('teams');
    };
    // 进行中、还没交的「按主色」布料委托：在颜色里标出来
    const colorWants = activeReqs().filter((r) => r.def?.type === 'fabric' && r.def.by === 'color' && okColor(r.def.color) && r.state !== 'ready')
      .map((r) => ({ color: r.def.color, name: r.npc?.name || '居民' }));
    const soloPane = makeLayerPane('solo', h('div', { class: 'dye-subpage' },
      mapRow,
      segs('solo', [['brawl', '染色大乱斗', 'solo'], ['teams', '双队抢染 2v2', 'teams']]),
      segPane('solo', 'brawl', playCard('dye-card-brawl', [
        h('div', { class: 'dye-field dye-color-field', 'data-dye-color': '' }, h('span', { class: 'dye-field-label' }, '颜色'),
          ...PALETTE.slice(1).map((hex, k) => {
            const c = k + 1, wantBy = colorWants.filter((w) => w.color === c).map((w) => w.name);
            return h('button', {
              type: 'button', class: 'dye-chip dye-pick dye-color-chip bento-tile' + (dyeColor === c ? ' on' : '') + (wantBy.length ? ' want' : ''), 'data-dye-color-pick': String(c), 'aria-pressed': String(dyeColor === c),
              'aria-label': COLOR_NAMES[c] + (wantBy.length ? `（${wantBy.join('、')}想要）` : ''), title: COLOR_NAMES[c] + (wantBy.length ? ` · ${wantBy.join('、')}的委托想要这个颜色` : ''), style: `--dye-swatch:${hex}`,
              onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); dyeColor = c; S.dye = { ...(S.dye || {}), color: c }; save(); render(); },
            }, h('i', { class: 'dye-color-dot', 'aria-hidden': 'true' }), COLOR_NAMES[c], wantBy.length ? h('em', { class: 'dye-color-want', 'aria-hidden': 'true' }, '委') : null);
          })),
        h('div', { class: 'dye-fields-row' },
          field('对手', ...[1, 2, 3].map((n) => h('button', { type: 'button', class: 'dye-chip dye-pick bento-tile' + (bots === n ? ' on' : ''), 'data-dye-bots': String(n), 'aria-pressed': String(bots === n), onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); bots = n; render(); } }, `${n} 人`))),
          h('div', { class: 'dye-field', 'data-dye-bot-level': '' }, h('span', { class: 'dye-field-label' }, '强度'),
            ...[['easy', '轻松'], ['normal', '普通']].map(([id, label]) => h('button', {
              type: 'button', class: 'dye-chip dye-pick bento-tile' + (botLevel === id ? ' on' : ''), 'data-bot-level': id, 'aria-pressed': String(botLevel === id),
              title: id === 'easy' ? '反应慢一些，只找空地，不抢你的颜色' : '会抢对手颜色，落后时更积极',
              onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); botLevel = id; S.dye = { ...(S.dye || {}), botLevel: id }; save(); render(); },
            }, label)))),
        h('div', { class: 'dye-field', 'data-dye-layout': '' }, h('span', { class: 'dye-field-label' }, '布面'),
          ...Object.values(TERRAIN_LAYOUTS).map((lay) => h('button', {
            type: 'button', class: 'dye-chip dye-pick bento-tile' + (terrainLayout === lay.id ? ' on' : ''), 'data-terrain-layout': lay.id, 'aria-pressed': String(terrainLayout === lay.id), title: lay.note,
            onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); terrainLayout = lay.id; S.dye = { ...(S.dye || {}), terrainLayout: lay.id }; save(); render(); },
          }, lay.name))),
        colorWants.length ? h('p', { class: 'dye-play-note dye-color-tip', 'data-dye-color-tip': '' },
          `居民想要：${colorWants.map((w) => `${COLOR_NAMES[w.color]}（${w.name}）`).join('、')}。选那个颜色并染得最多，布的主色就是它。`) : null,
      ], '180 秒抢染 · 实际落笔才有收入，最终面积最大获胜', h('button', { type: 'button', class: 'btn', onclick: () => startLocal('brawl') }, svg('play'), '开始比赛'))),
      segPane('solo', 'teams', playCard('dye-card-teams', [
        h('div', { class: 'dye-field dye-teams-roles', 'data-dye-teams': '', 'data-dye-roles': '' }, h('span', { class: 'dye-field-label' }, '分工'),
          ...TEAM_ROLE_LIST.map((role) => h('button', {
            type: 'button', class: 'dye-chip bento-tile' + ((S.dye?.teamsRole || 'spread') === role.id ? ' on' : ''), 'data-dye-role': role.id, 'aria-pressed': String((S.dye?.teamsRole || 'spread') === role.id), title: role.hint,
            onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); S.dye = { ...(S.dye || {}), teamsRole: role.id }; save(); render(); },
          }, role.name))),
        h('p', { class: 'dye-play-note' }, `${teamRoleOf(S.dye?.teamsRole).hint}（不锁工具）`),
        field('玩法',
          h('button', { type: 'button', class: 'dye-chip bento-tile' + (teamVariant === 'normal' ? ' on' : ''), 'data-dye-variant': 'normal', 'aria-pressed': String(teamVariant === 'normal'), onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); teamVariant = 'normal'; render(); } }, '标准局'),
          h('button', { type: 'button', class: 'dye-chip bento-tile' + (teamVariant === 'order' ? ' on' : ''), 'data-dye-variant': 'order', 'aria-pressed': String(teamVariant === 'order'), onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); teamVariant = 'order'; render(); } }, TEAMS_ORDER_VARIANT.name)),
      ], teamVariant === 'order' ? '90 秒抢单 · 3 处金圈每格 1.5 分，圈外每格 1 分' : `2v2 争总面积 · 同队不互相染${teamRounds ? ` · 这局从${nextSpawnSide(teamRounds) === 'east' ? '东侧' : '西侧'}起飞` : ' · 完赛解锁合作徽记'}`,
      h('button', { type: 'button', class: 'btn', 'data-dye-teams-start': '', ...(teamRounds ? { 'data-dye-again': '' } : {}), onclick: startTeams }, svg('play'), '和居民双队抢染')))));

    // 联机：标签切远程 / 局域网；房间里、配对中时只显示当前这一件事
    const onlinePane = makeLayerPane('online', h('div', { class: 'dye-subpage' },
      h('section', { class: 'dye-card online dye-card-online dye-play bento-row-card' },
        h('h3', { class: 'sr-only-title' }, '联机对战'),
        h('div', { class: 'dye-play-main' }, onlineBox()))));

    // 训练营：四块教学海报磁贴，点了就开练
    const campIcons = ['move', 'machine', 'paint', 'rival'];
    const campPane = makeLayerPane('camp', h('div', { class: 'dye-subpage' },
      h('section', { class: 'dye-card practice dye-play dye-camp-head bento-stat-bar bento-row-card', 'data-dye-practice': '' },
        h('div', { class: 'dye-play-main' },
          h('div', { class: 'dye-steps dye-practice-row' },
            ...PRACTICE_STEPS.map((step, index) => h('button', {
              type: 'button', class: 'dye-practice-step dye-step dye-camp-card bento-row-card bento-tile', 'data-practice-step': step.id, title: step.note,
              onclick: () => startLocal('brawl', step),
            }, h('span', { class: 'dye-step-badge' }, `STEP 0${index + 1}`), dyeIcon(campIcons[index % campIcons.length]), h('b', {}, step.name), h('i', {}, `${step.duration} 秒 · ${step.bots ? `${step.bots} 名对手` : '无对手'}`))))))));

    // 趣味挑战：标签切奇想印花 / 布料保卫战
    const challengePane = (() => {
      const pick = PATTERNS[patternPick] || pat;
      const modeDef = PATTERN_MODES[patternMode] || PATTERN_MODES.challenge;
      const best = dye().daily?.day === dayKey() ? dye().daily.best : 0;
      return makeLayerPane('challenge', h('div', { class: 'dye-subpage' },
        segs('challenge', [['pattern', '奇想印花挑战', 'stamp'], ['defense', '布料保卫战', 'shield']]),
        segPane('challenge', 'pattern', playCard('dye-card-pattern', [
          h('div', { class: 'dye-pattern-layout' },
            h('div', { class: 'dye-pattern-grid dye-pattern-picks', role: 'group', 'aria-label': '选择印花模板' },
              ...Object.values(PATTERN_GROUPS).flatMap((ids) => ids.map((id) => h('button', {
                type: 'button', class: 'dye-pattern-tile dye-pat-btn dye-submode-card bento-row-card bento-tile' + (pick.id === id ? ' on primary' : ''), 'data-dye-pattern-pick': id, 'aria-pressed': String(pick.id === id),
                onclick: () => { audio.sfx('tab'); feel.cue('cloth_rustle'); patternPick = id; render(); },
              }, patternIcon(id), PATTERNS[id].name)))),
            h('div', { class: 'dye-pattern-side' },
              h('div', { class: 'dye-field dye-pattern-modes', role: 'group', 'aria-label': '选择节奏' }, h('span', { class: 'dye-field-label' }, '节奏'),
                ...Object.values(PATTERN_MODES).map((mode) => h('button', {
                  type: 'button', class: 'dye-chip bento-tile' + (patternMode === mode.id ? ' on primary' : ''), 'data-dye-pattern-mode': mode.id, 'aria-pressed': String(patternMode === mode.id), title: mode.hint,
                  onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); patternMode = mode.id; render(); },
                }, mode.name))),
              h('div', { class: 'dye-field dye-pattern-roles', role: 'group', 'aria-label': '选择补色职责' }, h('span', { class: 'dye-field-label' }, '补色'),
                ...PATTERN_ROLES.map((role) => h('button', {
                  type: 'button', class: 'dye-chip bento-tile' + (patternRole === role.id ? ' on primary' : ''), 'data-dye-pattern-role': role.id, 'aria-pressed': String(patternRole === role.id), title: role.hint,
                  onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); patternRole = role.id; render(); },
                }, role.name))),
              h('div', { class: 'dye-daily bento-stat-bar' },
                h('span', {}, '今日最佳 '),
                h('b', {}, `${best}%`),
                h('em', {}, dye().daily?.best
                  ? (dye().daily.day === dayKey() ? ` 今天已经染到 ${dye().daily.best}%` : ` 上次挑战 ${dye().daily.best}%`)
                  : ' 今天还没挑战过')))),
        ], `${pick.name} · ${modeDef.seconds ? modeDef.seconds + ' 秒 · 匹配 60% 留副本' : '随时收笔 · 不存布不领奖'}`,
        h('div', { class: 'dye-pattern-starts' },
          h('button', { type: 'button', class: 'btn', 'data-dye-pattern-start': '', onclick: () => startLocal('pattern', { patternMode, patternRole, pattern: pick.id }) }, svg('play'), '开始合作印花'),
          duetButton('pattern')))),
        segPane('challenge', 'defense', playCard('dye-card-tactical', [
          h('div', { class: 'dye-submode dye-defense-plan bento-row-card' },
            defensePlan(defensePost, id => { defensePost = id; audio.sfx('tab'); render(); }),
            h('div', { class: 'dye-defense-brief' },
            h('strong', {}, '布料保卫战 · 点左图选一圈主守'),
            h('p', { class: 'dye-play-note' }, '喷走小怪，补回白边。完整度≥30% 且三区各≥60% 获胜。'),
            h('div', { class: 'dye-field dye-defense-difficulty', 'data-dye-defense-difficulty': '' }, h('span', { class: 'dye-field-label' }, '难度'),
              ...Object.values(DEFENSE_DIFFICULTY).map((item) => h('button', {
                type: 'button', class: 'dye-chip bento-tile' + (defenseDifficulty === item.id ? ' on primary' : ''), 'data-dye-defense-level': item.id, 'aria-pressed': String(defenseDifficulty === item.id), title: item.note,
                onclick: () => { audio.sfx('tab'); feel.cue('ui_tick'); defenseDifficulty = item.id; S.dye = { ...(S.dye || {}), defenseDifficulty: item.id }; save(); render(); },
              }, item.name))),
            h('p', { class: 'dye-play-note' }, defenseDifficulty === 'casual'
              ? '波次较少，停步按住喷射可辅助瞄准，遇险自动求援。'
              : '自行瞄准。可临时叫来一位居民，或和下一圈换防。'))),
        ], `180 秒 · 圈边喷涂 ${GUARD_DUTY.seconds} 次（每秒计 1 次）或驱散 ${GUARD_DUTY.enemies} 只可领报酬`,
        h('button', { type: 'button', class: 'btn', 'data-dye-defense-start': '', onclick: () => startLocal('defense', { bots: 2, defenseDifficulty }) }, svg('play'), '和居民守护布料')))));
    })();

    // 子层 5：布料展柜与今日布艺展
    const galleryPane = makeLayerPane('gallery', h('div', { class: 'dye-subpage scroll' },
      gallery(),
      exhibitionBlock()));

    // 子层 6：染坊纪录与成就
    const achPane = makeLayerPane('ach', h('div', { class: 'dye-subpage scroll' },
      statsBlock(),
      // 双队的合作徽记与掉线记录放这里，不占玩法页
      (dye().teamsMarks || []).length
        ? h('div', { class: 'dye-teams-marks dye-rec-row bento-row-card', 'data-dye-marks': '' }, h('p', { class: 'fine' }, '合作徽记'), ...(dye().teamsMarks || []).slice(-2).map((mark) => h('p', { class: 'fine dye-teams-mark' }, teamsMarkLine(mark))))
        : null,
      dye().teamsRecovery
        ? h('div', { class: 'dye-row dye-teams-recovery dye-rec-row bento-row-card', 'data-dye-recovery-row': '' },
          h('p', { class: 'fine' }, `掉线记录（${dye().teamsRecovery.day || '今天'}）`),
          h('button', { type: 'button', class: 'btn alt sm', 'data-dye-recovery': '', onclick: () => void recoverResults() }, '找回联机作品'))
        : null));

    // 首页（Layer 0）：主次混合画廊 / Bento 权重网格（2 主海报卡 + 2 次级磁贴）
    const homePane = makeLayerPane('home', h('div', { class: 'dye-hub-wrap' },
      h('div', { class: 'dye-hub-grid' },
        ...hubCards.map((c) => h('button', {
          type: 'button', class: `dye-hub-card bento-row-card bento-tile ${c.cls}`, 'data-dye-hub': c.id, title: c.hint, onclick: () => { audio.sfx('tab'); feel.cue('ui_confirm'); setLayer(c.id); },
        },
          h('span', { class: 'dye-hub-badge' }, c.badge),
          h('span', { class: 'dye-hub-stage' }, dyeIcon(c.icon)),
          h('span', { class: 'dye-hub-foot' },
            h('strong', { class: 'dye-hub-title' }, c.title),
            h('span', { class: 'dye-hub-sub' }, c.sub),
            h('span', { class: 'dye-hub-cta' }, c.cta))))),
      // 与店铺大厅同骨架：左侧 Bento 选模式，右侧展台放唯一主按钮（按当前地图与对手直接开一局单机）
      h('aside', { class: 'dye-hub-showcase bento-row-card' },
        h('span', { class: 'dye-hub-badge' }, Math.max(Number(S.dye?.plays) || 0, Number(S.stats?.dye_plays) || 0) > 0 ? '上次的设置' : '推荐设置'),
        h('span', { class: 'dye-hub-stage' }, dyeIcon(mapNames[mapTheme] || 'paint')),
        h('b', { class: 'dye-hub-showcase-title' }, `${(DYE_MAPS[mapTheme] || Object.values(DYE_MAPS)[0]).name} · ${bots} 位对手 · ${COLOR_NAMES[dyeColor]}`),
        h('button', { type: 'button', class: 'btn dye-hub-main', 'data-dye-quick': '', onclick: () => { audio.sfx('click'); feel.cue('ui_confirm'); startLocal('brawl'); } }, svg('play'), '快速开局'),
        duetButton('home'))));

    const toolPill = (id, icon, label) => h('button', { type: 'button', class: 'dye-tool-pill dye-nav-pill bento-tile' + (activeLayer === id ? ' on' : ''), 'data-dye-nav': id, 'aria-pressed': String(activeLayer === id), onclick: () => { audio.sfx('tab'); feel.cue(id === 'gallery' ? 'cloth_rustle' : 'ui_tick'); setLayer(id); } }, dyeIcon(icon), label);
    const activeEl = body.contains?.(document.activeElement) ? document.activeElement : null;
    const focusAttr = activeEl ? ['data-map-theme', 'data-dye-bots', 'data-bot-level', 'data-dye-color-pick', 'data-terrain-layout', 'data-dye-role', 'data-dye-variant', 'data-dye-pattern-pick', 'data-dye-pattern-mode', 'data-dye-pattern-role', 'data-dye-defense-level', 'data-dye-post', 'data-dye-nav', 'data-dye-hub', 'data-dye-tab', 'data-dye-cloth', 'data-cloth-id', 'data-dye-cloth-filter', 'data-dye-exhibit-pick', 'data-pin-idx', 'data-dye-exhibit-theme'].find((a) => activeEl.hasAttribute?.(a)) : null;
    const focusVal = focusAttr ? activeEl.getAttribute?.(focusAttr) : null;
    const prevScrolls = [...(body.querySelectorAll?.('[data-dye-layer] .dye-subpage.scroll, [data-dye-layer] .dye-play-main') || [])].map((el) => [el.closest?.('[data-dye-layer]')?.getAttribute?.('data-dye-layer'), el.scrollTop]);
    body.replaceChildren(
      // 顶部一行：返回 + 页名 + 工具
      h('div', { class: 'dye-hero dye-topbar dye-sub-header bento-stat-bar' },
        h('button', {
          type: 'button', class: 'dye-topbar-back dye-back-btn', 'data-dye-back': '', 'data-dye-lobby': '', 'aria-label': '返回', hidden: activeLayer === 'home',
          onclick: () => {
            audio.sfx('tab');
            if (activeLayer === 'online' && error) { error = ''; closeNet(); phase = 'idle'; render(); body.querySelector('.dye-online button:not(:disabled)')?.focus({ preventScroll: true }); return; }
            if (activeLayer === 'online' && phase === 'idle' && lanPair) { cancelLan(); body.querySelector('[data-dye-tabs="online"] [data-dye-tab="lan"]')?.focus({ preventScroll: true }); return; }
            setLayer('home');
          },
        }, '‹'),
        h('h2', { 'data-dye-page-title': '' }, PAGE_TITLES[activeLayer] || PAGE_TITLES.home),
        h('span', { class: 'dye-title', 'data-dye-title': '', hidden: activeLayer !== 'home' }, `称号：${titleFor(S).name}`),
        h('div', { class: 'dye-topbar-tools dye-nav-pills' },
          toolPill('gallery', 'cabinet', `布料柜 ${clothCount}/${CLOTH_LIMIT}`),
          toolPill('ach', 'ach', '纪录'),
          h('button', { type: 'button', class: 'dye-tool-pill bento-tile', onclick: () => { audio.sfx('click'); ui.tutorial?.('dye', true, { panel: m }); } }, dyeIcon('book'), '玩法说明'),
          ...((!LOCAL_PLAY && account.profile) ? [
            h('button', { type: 'button', class: 'dye-tool-pill dye-recover bento-tile', title: '找回联机作品', 'aria-label': '找回联机作品', disabled: phase !== 'idle', onclick: () => void recoverResults() }, svg('rotate')),
          ] : []))),

      // 玩法层容器（含首页4大横向3D板块与各子页）
      h('div', { class: 'dye-modes' },
        homePane,
        soloPane,
        onlinePane,
        campPane,
        challengePane,
        galleryPane,
        achPane,
      ),
    );
    for (const [layerId, st] of prevScrolls) {
      if (!layerId || !st) continue;
      const scroller = body.querySelector(`[data-dye-layer="${layerId}"] .dye-subpage.scroll, [data-dye-layer="${layerId}"] .dye-play-main`);
      if (scroller) scroller.scrollTop = st;
    }
    if (focusAttr && focusVal !== null) {
      body.querySelector(`[${focusAttr}="${focusVal}"]`)?.focus({ preventScroll: true });
    }
  };

  const friendRoom = () => {
    const { input, submit } = roomCodeEntry({
      className: 'dye-code-input', draft: codeDraft, change: value => { codeDraft = value; },
      invalid: message => ui.toast(message, { kind:'warn' }), escape: el => el.blur(),
      enter: code => {
        if (source !== S || !m || m.veil._closed || phase !== 'idle') return;
        activeLayer = 'online';
        void beginJoin(code);
      },
    });
    return h('div', { class: 'dye-online-block bento-row-card' },
      h('h4', {}, '进朋友的房间（免费）'), input,
      h('button', { type: 'button', class: 'btn alt sm', 'data-dye-remote-join': '', onclick: submit }, '进朋友房间'));
  };

  const onlineBox = () => {
    const act = async fn => { try { await fn(); } catch (e) { ui.toast(e.message || '操作失败，请稍后再试'); } };
    if (error) return h('div', { class: 'dye-online' },
      h('p', { class: 'dye-err' }, error),
      h('button', { type: 'button', class: 'btn alt sm', onclick: () => { audio.sfx('click'); error = ''; closeNet(); phase = 'idle'; render(); body.querySelector('.dye-online button:not(:disabled)')?.focus({ preventScroll: true }); } }, '知道了'));
    if (phase === 'idle' && lanPair) return h('div', { class: 'dye-online', 'data-dye-lan': lanPair.role },
      h('p', {}, lanPair.role === 'host' ? '局域网联机 · 我当房主（2 人）' : '局域网联机 · 加入朋友'),
      h('p', { class: 'fine' }, '两台设备连同一个 WiFi，或者一台开手机热点、另一台连上；配对码用微信 / QQ 互相发送。不需要会员。'),
      lanPair.view.el,
      h('button', { type: 'button', class: 'btn alt sm', onclick: () => { audio.sfx('click'); cancelLan(); body.querySelector('[data-dye-tabs="online"] [data-dye-tab="lan"]')?.focus({ preventScroll: true }); } }, '取消'));
    if (phase === 'idle') return h('div', { class: 'dye-online' },
      segs('online', [['remote', '远程房间', 'online'], ['lan', '局域网（免费）', 'move']]),
      segPane('online', 'remote', h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' } },
        h('div', { class: 'dye-online-split' },
          h('div', { class: 'dye-online-block bento-row-card' },
            h('h4', {}, '自己开房（限免期间免费；关闭后房主需要会员）'),
            h('div', { class: 'dye-row' },
              h('label', { class: 'fine' }, '人数 ', h('select', { class: 'dye-pick', 'aria-label': '房间人数', value: String(capacity), onchange: e => { capacity = Number(e.target.value); } },
                ...[2, 3, 4, 5, 6, 7, 8].map(n => h('option', { value: String(n), selected: n === capacity }, n + '人')))),
              h('label', { class: 'fine' }, '玩法 ', h('select', { class: 'dye-pick', 'aria-label': '联机玩法', 'data-dye-online-mode': '', value: onlineMode, onchange: e => {
                onlineMode = e.target.value;
                const locked = onlineMode === 'pattern' || onlineMode === 'defense';
                for (const sel of body.querySelectorAll('select[data-dye-online-mode]')) sel.value = onlineMode;
                for (const sel of body.querySelectorAll('select[data-dye-online-map]')) { sel.disabled = locked; sel.value = locked ? 'canyon' : mapTheme; }
              } },
                ...Object.entries(DYE_MODES).map(([id, name]) => h('option', { value: id, selected: onlineMode === id }, name)))),
              h('label', { class: 'fine' }, '地图 ', h('select', { class: 'dye-pick', 'aria-label': '联机地图', 'data-dye-online-map': '', disabled: onlineMode === 'pattern' || onlineMode === 'defense', value: (onlineMode === 'pattern' || onlineMode === 'defense') ? 'canyon' : mapTheme, onchange: e => {
                mapTheme = e.target.value; ui._dyeMapTheme = mapTheme;
                for (const sel of body.querySelectorAll('select[data-dye-online-map]')) sel.value = mapTheme;
              } },
                ...Object.values(DYE_MAPS).map(mp => h('option', { value: mp.id, selected: ((onlineMode === 'pattern' || onlineMode === 'defense') ? 'canyon' : mapTheme) === mp.id }, mp.name))))),
            h('button', { type: 'button', class: 'btn sm', 'data-dye-remote-host': '', title: '限免期间远程免费；关闭后房主需要会员，朋友免费', onclick: () => void beginHost() }, '开门等人（建房）')),
          friendRoom()),
        memberNote({ folded: true }))),
      segPane('online', 'lan', h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' } },
        h('div', { class: 'dye-row' },
          h('label', { class: 'fine' }, '玩法 ', h('select', { class: 'dye-pick', 'aria-label': '局域网玩法', 'data-dye-online-mode': '', value: onlineMode, onchange: e => {
            onlineMode = e.target.value;
            const locked = onlineMode === 'pattern' || onlineMode === 'defense';
            for (const sel of body.querySelectorAll('select[data-dye-online-mode]')) sel.value = onlineMode;
            for (const sel of body.querySelectorAll('select[data-dye-online-map]')) { sel.disabled = locked; sel.value = locked ? 'canyon' : mapTheme; }
          } },
            ...Object.entries(DYE_MODES).map(([id, name]) => h('option', { value: id, selected: onlineMode === id }, name)))),
          h('label', { class: 'fine' }, '地图 ', h('select', { class: 'dye-pick', 'aria-label': '局域网地图', 'data-dye-online-map': '', disabled: onlineMode === 'pattern' || onlineMode === 'defense', value: (onlineMode === 'pattern' || onlineMode === 'defense') ? 'canyon' : mapTheme, onchange: e => {
            mapTheme = e.target.value; ui._dyeMapTheme = mapTheme;
            for (const sel of body.querySelectorAll('select[data-dye-online-map]')) sel.value = mapTheme;
          } },
            ...Object.values(DYE_MAPS).map(mp => h('option', { value: mp.id, selected: ((onlineMode === 'pattern' || onlineMode === 'defense') ? 'canyon' : mapTheme) === mp.id }, mp.name))))),
        h('div', { class: 'dye-online-split' },
          h('button', { type: 'button', class: 'btn', 'data-dye-lan-host': '', onclick: () => { audio.sfx('click'); beginLan('host'); } }, '局域网当房主'),
          h('button', { type: 'button', class: 'btn alt', 'data-dye-lan-join': '', onclick: () => { audio.sfx('click'); beginLan('guest'); } }, '局域网加入')),
        h('ol', { class: 'dye-play-note', style: { margin: 0, paddingLeft: '1.2rem', display: 'grid', gap: '0.2rem' } }, ...LAN_STEPS.map((t) => h('li', {}, t))))));
    if (phase === 'lobby' && net?.state) {
      const st = net.state, me = st.members.find(p => p.i === st.you.i);
      const first = st.members.filter(p => p.team === 1).length, second = st.members.length - first;
      const balanced = st.mode !== 'teams' || (first > 0 && second > 0 && Math.abs(first - second) <= 1);
      const readyCount = st.members.filter(p => p.ready).length;
      const ready = st.members.length >= 2 && readyCount === st.members.length && balanced;
      const startLabel = ['pattern', 'defense'].includes(st.mode) ? '开始合作' : '开始对战';
      const waitReason = st.members.length < 2
        ? `差 ${2 - st.members.length} 人`
        : !balanced
          ? '待平衡队伍'
          : `准备 ${readyCount}/${st.members.length}`;
      return h('div', { class: 'dye-online' },
        h('div', { class: 'dye-lobby-head bento-stat-bar' },
          net.lan ? h('div', { class: 'dye-code' }, h('b', {}, '局域网直连')) : h('div', { class: 'dye-code' },
            h('span', { class: 'fine' }, '房间码'),
            h('b', {}, roomCode),
            h('button', { type: 'button', class: 'btn sm alt', onclick: async () => {
              try { await navigator.clipboard.writeText(roomCode); ui.toast('房间码已复制'); } catch { ui.toast('房间码：' + roomCode); }
            } }, '复制')),
          h('span', { class: 'dye-lobby-meta fine' }, `${st.members.length}/${st.capacity}位 · ${DYE_MODES[st.mode]} · ${DYE_MAPS[st.mapTheme]?.name || DYE_MAPS.canyon.name}`)),
        st.mode === 'teams' ? h('div', { class: 'dye-row' },
          ...[1, 2].map(team => h('button', { type: 'button', class: 'btn alt sm', disabled: me.team === team, onclick: () => void act(() => net.team(team)) }, team === 1 ? '加入樱花队' : '加入晴空队')),
          h('p', { class: 'fine' }, balanced ? '两队人数均衡，换队后需要重新准备' : '两队都要有人，人数最多相差1位')) : null,
        h('div', { class: 'dye-roster bento-row-card' }, ...st.members.map(p => h('p', {
          class: 'fine bento-tile' + (p.ready ? ' is-ready' : '') + (p.i === st.you.i ? ' is-me' : ''),
          'data-player': String(p.i),
        }, `${st.mode === 'teams' ? (p.team === 1 ? '[樱花] ' : '[晴空] ') : ''}${p.name}${p.i === st.you.i ? '（你）' : ''} · ${p.ready ? '已准备' : '等准备'}`))),
        h('div', { class: 'dye-row dye-lobby-acts' },
          st.you.role === 'host'
            ? h('button', { type: 'button', class: 'btn sm', disabled: !ready, onclick: () => void act(() => net.start()) }, svg('play'), ready ? startLabel : `${startLabel} (${waitReason})`)
            : h('button', { type: 'button', class: 'btn sm', onclick: () => void act(() => net.ready(!me.ready)) }, me.ready ? '取消准备' : '准备好了'),
          h('button', { type: 'button', class: 'btn alt sm', onclick: () => { closeNet(); phase = 'idle'; roomCode = ''; render(); } }, '离开房间')),
        h('p', { class: 'fine' }, st.you.role === 'host' ? (ready ? '大家就位了，可以一起开染！画布与颜料已备妥。' : `等待就位：${waitReason}…`) : `准备好后，等房主点「${startLabel}」。`));
    }
    return h('div', { class: 'dye-online' }, h('p', {}, phase === 'joining' ? '正在进房间，连接染坊工坊…' : '正在开房间，准备染坊画布…'),
      h('button', { type: 'button', class: 'btn alt sm', onclick: () => { closeNet(); phase = 'idle'; render(); } }, '取消'));
  };

  const recoverResults = async () => {
    if (onlineGuard() || phase !== 'idle') return;
    let modal = null, cursor = 0, working = false;
    const content = h('div', { class: 'dye-recovery', onkeydown: navDyeRow });
    const available = () => modal && !modal.veil._closed && m && !m.veil._closed && S === source;
    const receive = async item => {
      if (working || !available()) return;
      working = true;
      try {
        if (!item.claimed && !await cabinet.allow(1, '继续收下')) return;
        if (!available()) return;
        audio.sfx('click');
        modal.close(true); m?.close(true);
        await account.claimDyeResult(item.state.round);
        ui.refreshAll();
        ui.toast('作品与奖励已核对，已记录的部分不会重复发放');
      } catch (e) { ui.toast(e.message || '暂时没能收下，比赛记录仍会保留', { kind: 'warn' }); }
      finally { working = false; }
    };
    const recoveryRow = item => {
      const label = DYE_MODES[item.state.mode] || '染色大乱斗';
      return h('div', { class: 'dye-recovery-row dye-rec-row bento-row-card', 'data-pending': String(!item.claimed) },
        h('p', {}, h('strong', {}, label), h('small', {}, item.state.day + (item.claimed ? ' · 已入账' : ' · 待领取'))),
        h('button', { type: 'button', class: item.claimed ? 'btn alt' : 'btn', 'data-round': item.state.round,
          onclick: () => void receive(item) }, item.claimed ? '同步已入账作品' : '收下作品与奖励'));
    };
    const load = async () => {
      if (working) return;
      const hadFocus = content.contains?.(document.activeElement);
      working = true; content.replaceChildren(h('p', {}, '正在寻找已完成的联机作品…'));
      try {
        const page = await account.dyeResults(cursor);
        if (!modal || S !== source) { modal?.close(true); return; }
        const waiting = page.results.filter(item => !item.claimed);
        const heading = waiting.length ? '本页有 ' + waiting.length + ' 件待领取' : '本页没有待领取的作品';
        content.replaceChildren(h('h2', {}, '找回联机作品'),
          h('p', { class: 'fine', role: 'status' }, heading + '。先同步并选择要保留的存档，再收下作品。已入账的比赛不会重复发放奖励。'),
          ...waiting.map(recoveryRow), ...page.results.filter(item => item.claimed).map(recoveryRow),
          ...(!page.results.length ? [h('p', {}, '没有更多已完成的联机作品。')] : []),
          ...(page.more ? [h('button', { type: 'button', class: 'btn alt', onclick: () => { if (working) return; audio.sfx('tab'); cursor = page.cursor; void load(); } }, '再看一页')] : []),
          h('button', { type: 'button', class: 'btn', onclick: () => { audio.sfx('click'); modal?.close(true); } }, '关上'));
      } catch (e) {
        if (modal) content.replaceChildren(h('p', {}, e.message || '暂时读不到记录，请稍后重试'), h('button', { type: 'button', class: 'btn', onclick: () => { audio.sfx('click'); modal?.close(true); } }, '关上'));
      } finally {
        working = false;
        if (hadFocus && modal) content.querySelector('button:not(:disabled)')?.focus?.({ preventScroll: true });
      }
    };
    const prevFocus = document.activeElement;
    modal = ui.modal(content, { ribbon: '联机作品', cls: 'live-modal', onClose: () => { modal = null; queueMicrotask(() => { if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true }); }); } });
    await load();
  };

  const printDress = cloth => {
    if (S !== source) return false;
    const id = S.outfit.dress;
    if (!S.owned.includes(id) || CLOTH[id]?.cat !== 'dress') { ui.toast('先穿上一件已拥有的衣服'); return false; }
    dye().dressPrints ||= {};
    const changed = dye().dressPrints[id]?.thumb !== cloth.thumb;
    dye().dressPrints[id] = { thumb: cloth.thumb, name: clothTitle(cloth).slice(0, 40) };
    if (changed) stat('dye_dress_prints');
    audio.sfx('equip');
    feel.cue('cloth_rustle');
    save(); game.town.refreshOutfit(); ui.refreshAll(); render(); ui.toast(`已印到「${CLOTH[id].name}」，衣服款式与属性保持原样`);
    return true;
  };

  const printFurniture = cloth => {
    if (S !== source) return;
    audio.sfx('click');
    feel.cue('cloth_rustle');
    const prevFocus = document.activeElement;
    let modal = null;
    const rows = [];
    for (const [key, zone, name] of [['placed', 'home', '后院'], ['placedIn', 'house', '屋内'], ['buildPlaced', 'build', '工坊岛']]) {
      for (const entry of S[key] || []) if (FABRIC_DECOR_IDS.includes(entry.id)) rows.push({ key, zone, name, entry });
    }
    const body = h('div', { onkeydown: navDyeRow }, h('h2', {}, '把布料用在家里'), h('p', { class: 'fine' }, '选择已摆好的画架、菱格地毯或野餐垫。图案会单独保存，布料柜移除原作品也不会影响这里。'),
      ...rows.map(row => h('div', { class: 'dye-row' },
        h('span', {}, `${row.name} · ${DECO[row.entry.id].name} (${row.entry.gx},${row.entry.gz})`),
        h('button', { type: 'button', class: 'btn alt sm', onclick: () => {
          if (S !== source || !S[row.key]?.includes(row.entry)) return ui.toast('家具已变化，请重新选择');
          const changed = row.entry.fabric !== cloth.thumb;
          row.entry.fabric = cloth.thumb; row.entry.fabricName = clothTitle(cloth).slice(0, 40);
          if (changed) stat('dye_furniture_prints');
          audio.sfx('equip');
          save(); game.town.decors[row.zone]?.reload(); game.town.renderOptimizer?.invalidateDecor(); modal?.close(true); ui.toast('布料已用于这件家具');
        } }, '换成这块布'),
        row.entry.fabric ? h('button', { type: 'button', class: 'btn alt sm', onclick: () => {
          if (S !== source || !S[row.key]?.includes(row.entry)) return;
          delete row.entry.fabric; delete row.entry.fabricName;
          audio.sfx('tab');
          save(); game.town.decors[row.zone]?.reload(); game.town.renderOptimizer?.invalidateDecor(); modal?.close(true); ui.toast('已恢复家具原图案');
        } }, '恢复原图案') : null)),
      !rows.length ? h('p', {}, '先在装修里摆放已有的回忆画架、菱格地毯或野餐垫，再来选择。') : null,
      h('button', { type: 'button', class: 'btn', onclick: () => { audio.sfx('click'); modal?.close(true); } }, '关上'));
    modal = ui.modal(body, { ribbon: '布料工坊', cls: 'live-modal', onClose: () => { queueMicrotask(() => { if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true }); }); } });
  };

  const exhibitionState = () => dye().exhibition ||= ({ day: '', score: 0, entry: null, pins: [] });
  const exhibitEntry = cloth => ({ thumb: cloth.thumb, name: clothTitle(cloth).slice(0, 40), mode: cloth.mode || 'brawl', at: Date.now() });
  const enterExhibition = cloth => {
    if (S !== source || cloth.observed) return;
    audio.sfx('click');
    feel.cue('ui_confirm');
    const e = exhibitionState(), day = dayKey(), rating = exhibitionScore(cloth.thumb, day);
    if (e.day === day && e.entry && rating.score < e.score) { ui.toast(`这件作品${rating.score}分，保留今天更高的${e.score}分作品`); return; }
    if (day > (e.countedDay || '')) { e.countedDay = day; stat('dye_exhibits'); }
    e.day = day; e.entry = exhibitEntry(cloth); e.score = rating.score;
    let rewards = []; try { rewards = grantDyeCollectionRewards(S); } catch (error) { ui.toast(error.message, { kind: 'warn' }); }
    save(); render();
    if (rewards.length) { bus.emit('decorChanged'); ui.toast('收藏赠礼已入装修仓库：' + rewards.map(id => DECO[id].name).join('、')); }
    ui.toast(`「${exhibitionTheme(day).name}」参展完成 · ${rating.score}分`);
  };
  const pinExhibition = cloth => {
    if (S !== source) return;
    audio.sfx('click');
    feel.cue('cloth_rustle');
    const e = exhibitionState(); e.pins = e.pins.filter(p => p.thumb !== cloth.thumb); e.pins.unshift(exhibitEntry(cloth)); e.pins.length = Math.min(3, e.pins.length);
    save(); render(); ui.toast('已放进常设展台，原作品移出柜子也会保留');
  };
  const exhibitionBlock = () => {
    const e = exhibitionState(), day = dayKey(), theme = exhibitionTheme(day), today = e.day === day ? e.entry : null;
    return h('section', { class: 'dye-gallery dye-exhibition' },
      h('div', { class: 'dye-section-head dye-gallery-head bento-stat-bar' },
        h('h3', {}, dyeIcon('book'), '小镇布艺展', h('em', {}, `今日主题：${theme.name} · ${today ? `最佳${e.score}分` : '等待你的作品'}`))),
      h('p', { class: 'fine' }, `${theme.hint}。覆盖40分、主题配色40分、丰富配色20分，打开布料作品即可参展，保留当天最佳。`),
      today ? h('div', { class: 'dye-cloth-view dye-exhibit-today bento-row-card' }, clothCanvas(today.thumb, 6), h('p', { class: 'fine' }, today.name)) : null,
      h('div', { class: 'dye-section-head dye-gallery-head bento-stat-bar' },
        h('h3', {}, dyeIcon('cabinet'), '我的常设展台', h('em', {}, '最多保留 3 件，独立保存图案'))),
      h('div', { class: 'dye-cloths' }, ...e.pins.map((pin, index) => h('button', { type: 'button', class: 'dye-cloth dye-cloth-card bento-row-card bento-tile', 'data-pin-idx': String(index), title: pin.name, onclick: () => {
        audio.sfx('click');
        feel.cue('cloth_rustle');
        let modal; modal = ui.modal(h('div', { class: 'dye-cloth-view' }, h('h2', {}, pin.name), clothCanvas(pin.thumb, 12),
          h('div', { class: 'row dye-cloth-actions', onkeydown: navDyeRow }, h('button', { type: 'button', class: 'btn sm', onclick: () => printDress(pin) }, '印到当前衣服'), h('button', { type: 'button', class: 'btn alt sm', onclick: () => printFurniture(pin) }, '用于家具'),
            h('button', { type: 'button', class: 'btn alt sm', onclick: () => { if (S !== source) return; audio.sfx('remove'); const at = exhibitionState().pins.indexOf(pin); if (at >= 0) exhibitionState().pins.splice(at, 1); save(); modal.close(true); render(); } }, '移出展台'),
            h('button', { type: 'button', class: 'btn sm', onclick: () => { audio.sfx('click'); modal.close(true); } }, '关上'))), { ribbon: '常设展台', cls: 'dye-cloth-modal', onClose: () => {
              queueMicrotask(() => {
                if (!body.isConnected || body.contains?.(document.activeElement)) return;
                (body.querySelector?.(`[data-pin-idx="${index}"]`) || body.querySelector?.('.dye-exhibition .dye-cloth, [data-dye-nav="gallery"]'))?.focus({ preventScroll: true });
              });
            } });
      } }, clothCanvas(pin.thumb, 5), h('span', {}, `展位${index + 1}`)))),
      !e.pins.length ? h('p', { class: 'fine' }, '打开布料详情，选择「放进常设展台」。可在展柜画框中永久陈列珍藏印花。') : null);
  };

  const openCloth = (cloth) => {
    let modal = null;
    const titleEl = h('h2', {}, clothTitle(cloth));
    const applyRename = () => {
      if (S !== source) return;
      audio.sfx('click');
      const next = nameInput.value.trim().slice(0, 24);
      if (next) cloth.name = next; else delete cloth.name;
      const nextTitle = clothTitle(cloth);
      titleEl.textContent = nextTitle;
      if (dye().dressPrints) {
        for (const dp of Object.values(dye().dressPrints)) {
          if (dp && dp.thumb === cloth.thumb) dp.name = nextTitle;
        }
      }
      const ex = dye().exhibition;
      if (ex?.entry?.thumb === cloth.thumb) ex.entry.name = nextTitle;
      if (Array.isArray(ex?.pins)) {
        for (const p of ex.pins) if (p && p.thumb === cloth.thumb) p.name = nextTitle;
      }
      save(); render(); ui.toast(next ? `已取名为「${next}」` : '已恢复默认作品名');
    };
    const nameInput = h('input', {
      type: 'text', maxLength: 24, class: 'dye-code-input dye-name-input',
      value: cloth.name || '', placeholder: clothTitle({ ...cloth, name: '' }),
      'aria-label': '作品名称',
      onkeydown: (e) => { if (e.key === 'Enter') applyRename(); else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.currentTarget.value = cloth.name || ''; e.currentTarget.blur(); } },
    });
    const wornEl = h('p', { class: 'fine', hidden: dye().dressPrints?.[S.outfit.dress]?.thumb !== cloth.thumb }, '当前正印在你的穿搭衣服上。');
    const matchingReq = !cloth.gifted && activeReqs().find((r) => r.def?.type === 'fabric' && fabricClothMatches(cloth, r.def));
    const original = h('div', { class: 'dye-fabric-original' },
      titleEl,
      h('div', { class: 'dye-row' },
        nameInput,
        h('button', { type: 'button', class: 'btn alt sm', onclick: applyRename }, '改名')),
      h('p', { class: 'fine' }, cloth.observed ? '观摩样布可以试穿、印染和存图。亲手完成作品后可以参展、交委托和积累成就。' : '参展和居民委托使用原作。改织稿可印用、存图或放进展台。'),
      h('p', { class: 'fine' }, `${cloth.day || ''} · ${DYE_MODES[cloth.mode] || '染色大乱斗'} · ${(cloth.players || []).map((p) => `${p.name} ${p.area} 格`).join(' · ')}`),
      cloth.pattern ? h('p', { class: 'fine' }, `印花匹配度 ${cloth.patternRatio || 0}%`) : null,
      cloth.defense ? h('p', { class: 'fine' }, `布料守护${cloth.defense.cleared ? '成功' : '未达标'} · 三块订单 ${cloth.defense.zones.join('/')}% · 驱散${cloth.defense.defeated}只`) : null,
      wornEl,
      matchingReq ? h('p', { class: 'fine' }, `符合「${matchingReq.npc?.name || '居民'}」正在等待的作品委托！`) : null,
      h('p', { class: 'fine' }, '印染不会消耗作品，不改变服装款式、属性或家具占地。'),
      cloth.gifted ? h('p', { class: 'fine' }, '这块布已经交给居民交过订单，不能再交，但印染、展出与摆放照常可用。') : null,
      h('div', { class: 'row dye-cloth-actions' },
        cloth.observed ? null : h('button', { type: 'button', class: 'btn alt sm', onclick: () => enterExhibition(cloth) }, '参加今日布艺展'),
        h('button', { type: 'button', class: 'btn alt sm', 'data-dye-remove': '', onclick: async () => {
          if (!await cabinet.remove(cloth, modal)) return;
          audio.sfx('remove');
          save();
          modal?.close(true);
          render();
        } }, '移出布料柜')));
    const studio = createDyeStudio(cloth, original, pinExhibition);
    const view = h('div', { class: 'dye-cloth-view dye-studio-view', onkeydown: navDyeRow },
      studio.element,
      h('div', { class: 'row dye-cloth-actions' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => {
          const picked = studio.read();
          if (printDress(picked)) wornEl.hidden = picked.thumb !== cloth.thumb;
        } }, '印到当前衣服'),
        h('button', { type: 'button', class: 'btn alt sm', onclick: () => printFurniture(studio.read()) }, '用作家具布料 / 展示'),
        h('button', { type: 'button', class: 'btn alt sm', onclick: () => { audio.sfx('click'); saveBlob(studio.read()); modal?.close(true); } }, '保存图片'),
        h('button', { type: 'button', class: 'btn sm', onclick: () => { audio.sfx('click'); modal?.close(true); } }, '关上')));
    modal = ui.modal(view, { ribbon: '布料改织', cls: 'dye-cloth-modal dye-studio-modal', onClose: () => {
      queueMicrotask(() => {
        if (!body.isConnected || body.contains?.(document.activeElement)) return;
        (body.querySelector?.(`[data-cloth-id="${cloth.id}"]`) || body.querySelector?.('[data-dye-cabinet] .dye-cloth, [data-dye-nav="gallery"]'))?.focus({ preventScroll: true });
      });
    } });
  };

  const gallery = () => {
    const list = dye().clothsList || [];
    const curDressThumb = dye().dressPrints?.[S.outfit.dress]?.thumb || '';
    const fabricReqs = activeReqs().filter((r) => r.def?.type === 'fabric');
    return h('section', { class: 'dye-gallery', 'data-dye-cabinet': '' },
      h('div', { class: 'dye-section-head dye-gallery-head bento-stat-bar' },
        h('h3', {}, dyeIcon('cabinet'), '布料柜', h('em', {}, `共 ${list.length} / ${CLOTH_LIMIT} 块`)),
        dye().dressPrints?.[S.outfit.dress] ? h('button', { type: 'button', class: 'btn alt sm', onclick: () => {
          if (S !== source) return;
          audio.sfx('tab');
          delete dye().dressPrints[S.outfit.dress];
          save(); game.town.refreshOutfit(); ui.refreshAll(); render();
        } }, '恢复当前衣服原配色') : null),
      cabinetNotice(dye()),
      h('p', { class: 'fine' }, '点开作品可印到当前衣服、用于已摆好的画架/地毯/野餐垫、参展或导出 PNG。'),
      list.length
        ? h('div', { class: 'dye-cloths' }, ...list.map((cloth) => {
          const tags = [];
          if (curDressThumb && cloth.thumb === curDressThumb) tags.push(['穿', '当前穿搭印染中', '👗']);
          if (!cloth.gifted && fabricReqs.some((r) => fabricClothMatches(cloth, r.def))) tags.push(['委', '符合进行中的居民委托', '']);
          if (cloth.observed) tags.push(['样', '观摩样布，不计成就与委托', '']);
          if (cloth.gifted) tags.push(['赠', '已赠予居民留念', '']);
          return h('button', {
            type: 'button', class: 'dye-cloth dye-cloth-card bento-row-card bento-tile', 'data-cloth-id': String(cloth.id || ''), title: clothTitle(cloth),
            'aria-label': [clothTitle(cloth), ...tags.map(([, tip]) => tip)].join(' · '),
            onclick: () => { audio.sfx('click'); feel.cue('cloth_rustle'); openCloth(cloth); },
          },
          clothCanvas(cloth.thumb, 5),
          tags.length ? h('span', { class: 'dye-cloth-tags' }, ...tags.map(([lbl, tip, sr]) => h('i', { title: tip }, lbl, sr ? h('span', { class: 'sr-only' }, sr) : null))) : null);
        }))
        : h('p', { class: 'fine' }, '还没有作品。去染一块布，比赛结束会自动收进这里。完赛画作将自动装裱入柜。'));
  };

  const statsBlock = () => {
    const d = dye();
    const rows = [['比赛场次', d.plays], ['胜场', d.wins], ['最佳占比', `${d.bestArea}%`], ['最长连胜', d.bestStreak || 0], ['布料收藏', d.clothsList?.length || 0]];
    const achs = ACHS.filter((a) => DYE_ACHS.includes(a.id));
    return h('section', { class: 'dye-stats' },
      h('div', { class: 'dye-section-head dye-rec-head bento-stat-bar' },
        h('h3', {}, dyeIcon('ach'), '染坊记录与收藏成就')),
      h('div', { class: 'dye-stat-row bento-stat-bar' }, ...rows.map(([k, v]) => h('div', { class: 'dye-stat bento-tile' }, h('span', {}, k), h('b', {}, String(v))))),
      h('div', { class: 'dye-collection-rewards bento-row-card' }, ...DYE_COLLECTION_REWARDS.map(r => h('p', { class: 'fine' }, `${dye().collectionRewards?.includes(r.id) ? '已获得' : '待完成'} · ${r.name}：${r.label || (r.stat === 'dye_teams_wins' ? '双队获胜' : '守护成功')} ${Math.min(r.need, getStat(r.stat))}/${r.need} · ${DECO[r.item].name}×1`))),
      achs.length ? h('div', { class: 'dye-ach' }, ...achs.map((a) => {
        const got = S.ach[a.id] === 1 || S.ach[a.id] === 2;
        const cur = Math.min(a.need, getStat(a.stat));
        return h('div', { class: 'dye-ach-row dye-rec-row bento-row-card' + (got ? ' done' : '') },
          dyeIcon('ach'),
          h('div', {}, h('b', {}, a.name), h('span', {}, a.desc), !got ? h('div', { class: 'dye-ach-bar' }, h('i', { style: { width: `${(cur / a.need) * 100}%` } })) : null));
      })) : null);
  };

  const saveBlob = (cloth) => {
    try {
      const canvas = clothCanvas(cloth.thumb, 20);
      canvas.toBlob((blob) => {
        if (!blob) { ui.toast('图片没有生成，再试一次', { kind: 'warn' }); return; }
        try {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `nuannuan-dye-${cloth.id}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 10000);
          ui.toast('布料已保存为图片');
        } catch (error) {
          ui.toast('这台设备没能把图片存下来，换台设备再试', { kind: 'warn', life: 3800 });
        }
      }, 'image/png');
    } catch (error) {
      ui.toast('图片没有生成，再试一次', { kind: 'warn' });
    }
  };

  m = ui.modal(body, {
    cls: 'live-modal dye-modal',
    onBack: backOpts.onBack,
    backLabel: backOpts.backLabel,
    onEscape: () => {
      if (activeLayer === 'online' && error) {
        audio.sfx('tab');
        error = ''; closeNet(); phase = 'idle'; render();
        body.querySelector('.dye-online button:not(:disabled)')?.focus({ preventScroll: true });
        return true;
      }
      if (activeLayer === 'online' && phase === 'idle' && lanPair) {
        audio.sfx('tab');
        cancelLan();
        body.querySelector('[data-dye-tabs="online"] [data-dye-tab="lan"]')?.focus({ preventScroll: true });
        return true;
      }
      if (activeLayer !== 'home' && phase === 'idle' && !lanPair) {
        audio.sfx('tab');
        setLayer('home');
        return true;
      }
      return false;
    },
    onClose: () => {
      if (!keepNet) closeNet();
      if (lanPair) { lanPair.view.cancel(); lanPair = null; }
      m = null;
    },
  });
  render();
  if (opts?.clothId) {
    const cloth = dye().clothsList.find(item => item.id === opts.clothId);
    if (cloth) openCloth(cloth);
  }
  if (opts?.joinCode && /^\d{6}$/.test(String(opts.joinCode))) {
    codeDraft = String(opts.joinCode);
    void beginJoin(String(opts.joinCode));
  }
  return m;
}

function dayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
