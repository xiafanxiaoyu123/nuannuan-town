// 把新系统装进游戏：场景里的物件、HUD 入口、小游戏里的接入点。
// 由 main.js 默认安装，界面入口只读取真实业务接口。
import { app } from '../core/app.js';
import { feel } from '../core/kernel.js';
import { disposeSceneResources } from '../core/kit.js';
import { S, bus, beauty, achPending, visitLocked } from '../core/state.js';
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { SHOPS } from '../data.js';
import { svg } from '../ui/ui.js';
import { live, initDaily, initBook, initStories, initGrants } from './api.js';
import { PROJECT, PERKS } from './data.js';
import { noticeBoard, constructionSite, shopBakery, shopBistro } from './props.js';
import { dailyPanel, bookPanel, perkPicker, perkChip, modifierBanner, modifierBadge, buildPanel, visitCard, milestonePanel, festivalPanel } from './panels.js';
import { rainbowPier, parkBackdrop } from '../models/seaside-park.js';
import { initResidents, residentLife } from './residents.js';
import { residentHub, residentPanel } from './resident-panels.js';
import { installCanon } from './canon.js';
import { installFun } from './fun.js';
import { gameDate } from '../core/gametime.js';
import { townClock } from '../shared/festival-calendar.js';
import { townWeather } from '../shared/town-weather.js';
import { SEASONS, seasonForMonth } from '../world/seasons.js';
import { installVisitors, archivePanel } from './visitors.js';
import { installNonoyHome, nonoySlicesPanel, nonoSlicesFacts, nonoySouvenirModel, NROOM, nonoyAtHome } from './nonoyhome.js';
import { installPhoto } from './photo.js';
import { calendarPanel, showMorningBrief } from '../ui/calendar.js';
import { installFestivalDecor } from './festival-decor.js';
import { installPostOffice } from '../world/town/post-office.js';
import { installResidentCorners } from '../world/town/corners.js';
import { installBandstand } from '../world/town/bandstand.js';
import { installCoastSites } from '../world/town/coast-sites.js';
import { installAquariumTank } from '../world/aquarium-tank.js';
import { installRouteGlints } from '../world/town/route-glints.js';
import { openAtlas } from '../ui/atlas/panel.js';
import { installMusicDesk } from '../ui/music/desk.js';
import { openCoast } from '../ui/coast/desk.js';
import { installAquarium } from '../ui/aquarium/visit.js';
import { offerFish } from '../ui/aquarium/postcards.js';
import { openCornerPanel } from '../ui/corner-panel.js';
import { openJourney } from '../ui/town-journey.js';
import { openPostOffice } from '../ui/post-office.js';
import { openLifeDiscoveries } from './life-discoveries-panel.js';
import { LIFE_DISCOVERIES } from '../shared/life-discoveries.js';
import { announceAnimalWalkDiscovery } from './animal-walk-hud.js';
import { openStoryHub, openStoryScene, bindStoryTheater } from './story-theater.js';
import { redeemPanel } from '../ui/redeem-panel.js';
import { memberShopPanel } from '../ui/member-shop-panel.js';
import { installInGameChat } from '../ui/in-game-chat.js';
import { account } from '../core/account.js';
import { openFeedbackPanel } from '../ui/feedback-panel.js';

const BOARD = { x: -2.4, z: 1.2 }, SITE = { x: 55, z: -3.2 }, BISTRO = { x: 20.5, z: 10.2 }, PARK_PIER = { x: -12.5, z: 20.4 };

export function installLive(game, ui) {
  const town = game.town;
  initDaily(); // 进镇就接下当天订单，未打开面板时的游玩也要计入
  bus.on('bookFound', (name) => ui.toast('图鉴新发现 · ' + name, { kind: 'ach', bookEntry: name }));
  initBook();
  bus.on('storyProgress', (s) => ui.toast(`「${s.title}」章节完成：${s.chapter}`, { kind: 'live-reward' }));
  bus.on('storyReward', (s) => ui.toast(`「${s.title}」完结：+${s.coins} 噗灵`, { kind: 'live-reward', life: 3600 }));
  initStories();
  initResidents();
  setTimeout(initGrants, 1500);
  ui.residentHub = (opts) => residentHub(game, opts);
  ui.residentPanel = (id, opts) => residentPanel(id, game, opts);
  ui.lifeDiscoveries = (opts) => openLifeDiscoveries(game, opts);
  ui.postOffice = id => openPostOffice(game, id);
  ui.cornerPanel = (id, style) => openCornerPanel(game, id, style);
  ui.journeyPanel = tab => openJourney(game, tab);
  ui.homeRewards = opts => milestonePanel(opts);
  ui.townAtlas = (page,id) => openAtlas(game, () => live.project().done, page, id);
  ui.bandstand = installMusicDesk(game);
  ui.coast = site => openCoast(game,site);
  ui.aquarium = installAquarium(game);
  bus.on('fishGift', (person, expected) => offerFish(game,person,expected));
  ui.festivalPanel = (f, opts) => festivalPanel(f, opts);
  bindStoryTheater(game, ui);
  ui.storyHub = (tab, arcId) => openStoryHub(tab, arcId);
  ui.openStoryScene = (arcId, chIdx, opts) => openStoryScene(arcId, chIdx, opts);
  ui.redeemPanel = (opts) => redeemPanel(ui, opts);
  bus.on('lifeDiscovery', result => {
    const shown = announceAnimalWalkDiscovery(game, result);
    const names = (result.unlocked || []).filter(id => !shown.includes(id)).map(id => LIFE_DISCOVERIES.find(item => item.id === id)?.name).filter(Boolean);
    if (names.length) ui.toast(`生活新发现：${names.join('、')} · 已记入手账`, { kind: 'ach', life: 3800 });
  });
  // —— 第五家店登记数据；建成前由店铺入口/开局/升级共同拦住 ——
  SHOPS.bakery = { id: 'bakery', name: PROJECT.name, style: PROJECT.style, color: PROJECT.color, tagline: PROJECT.tagline, how: ['点面团入炉，金色区间及时取出', '面包先放展示架，点客人交付订单', 'Lv.2/3解锁面包，Lv.4加烤炉，Lv.5加宽金色区间'], upgrade: [600, 1500, 3200, 6000] };
  if (!S.shops.bakery) S.shops.bakery = { lv: 1, best: 0, plays: 0 };
  game.registerGame('bakery', { entry: 'BakeryGame', load: () => import('../games/bakery.js').then((m) => m.BakeryGame) }); // 开店时才下载
  // —— 第六家店：奇妙料理屋（胡闹厨房 × 速速上菜 空间走位协作料理餐厅） ——
  SHOPS.bistro = {
    id: 'bistro',
    name: '奇妙料理屋',
    style: 'cool',
    color: '#ff7657',
    tagline: '备菜、切配、看火、装盘与洗碗！和搭档或大喵副厨隔空抛投食材，挑战胡闹厨房式协作狂欢。',
    how: [
      'WASD 走近食材箱按空格拿取 → 放案板长按 E 切配 → 下锅或入炉烹煮',
      '拿净盘装熟菜 → 出餐口按空格交单 → 脏盘端去水槽长按 E 洗净循环用',
      '单人按 Q/Tab 切换主副厨（闲置厨师自动协力）；关卡双人：1P WASD+空格拿放/E切洗/R抛投，2P 方向键+回车拿放/右Shift切洗/逗号抛投',
    ],
    upgrade: [600, 1500, 3200, 6000],
  };
  if (!S.shops.bistro) S.shops.bistro = { lv: 1, best: 0, plays: 0 };
  // 关卡模式是格子厨房（拿、切、煮、装、送、洗都亲手来），无尽模式沿用原来的工序台玩法
  // 无尽模式是老料理屋，关卡模式是格子厨房；按模式只下载要用的那份
  game.registerGame('bistro', { entry: 'BistroEntry', load: (g) => g.playOpts?.mode === 'endless'
    ? import('../games/bakery.js').then((m) => m.BistroGame)
    : import('../games/kitchen-rush.js').then((m) => m.KitchenRushGame) });
  const bistroObj = shopBistro();
  bistroObj.name = 'live-bistro';
  bistroObj.userData.staticScenery = true;
  town.place(bistroObj, BISTRO.x, BISTRO.z, 0);
  town.addRect(BISTRO.x - 3.6, BISTRO.x + 3.6, BISTRO.z - 2.8, BISTRO.z + 2.6, 'live');
  town.inter.push({
    id: 'shop_bistro',
    x: BISTRO.x - 2.0,
    z: BISTRO.z + 3.8,
    r: 2.5,
    label: '进入 奇妙料理屋',
    sub: '双人协作料理厨房',
    act: () => game.openShop('bistro'),
    marker: town.marker(BISTRO.x, 5.4, BISTRO.z + 2.5, '#ff7657'),
  });

  // —— 南岸彩虹栈桥：通往海上的星梦海湾游乐园，远处的浮岛只是看得见的景 ——
  const pierObj = rainbowPier();
  pierObj.userData.staticScenery = true;
  town.place(pierObj, PARK_PIER.x, PARK_PIER.z, 0);
  const parkView = parkBackdrop();
  parkView.name = 'live-park-backdrop';
  town.place(parkView, PARK_PIER.x, 62, 0);
  town.ticks.push(parkView.userData.tick);
  town.inter.push({
    id: 'seaside_park',
    x: PARK_PIER.x,
    z: PARK_PIER.z,
    r: 2.8,
    label: '走过彩虹栈桥',
    sub: '星梦海湾游乐园',
    act: () => game.openPark({ viaBridge: true }),
    marker: town.marker(PARK_PIER.x, 3.2, PARK_PIER.z + 0.4, '#ff8fa3'),
  });
  let parkBridgeCd = 0;
  town.ticks.push((_time, dt) => {
    if (parkBridgeCd > 0) parkBridgeCd = Math.max(0, parkBridgeCd - (dt || 0.016));
    if (town.zone !== 'town' || town.modal || game.busy || app.view !== town || parkBridgeCd > 0) return;
    if (Math.abs(town.pos.x - PARK_PIER.x) < 1.35 && town.pos.z > 20.85) {
      parkBridgeCd = 2.0;
      game.openPark({ viaBridge: true });
    }
  });

  // —— 广场边的每日订单板 ——
  const boardObj = noticeBoard();
  boardObj.userData.staticScenery = true;
  town.place(boardObj, BOARD.x, BOARD.z, 0.25);
  town.addRect(BOARD.x - 1.3, BOARD.x + 1.3, BOARD.z - 0.3, BOARD.z + 0.3, 'live');
  town.inter.push({ id: 'dailyBoard', x: BOARD.x, z: BOARD.z + 1.4, r: 2, label: '每日订单板', sub: '今天的订单和签到', act: () => { feel.cue('ui_tick'); dailyPanel(); }, marker: town.marker(BOARD.x, 3.5, BOARD.z, '#ffc94d') });

  installPostOffice(game);
  installResidentCorners(game);
  game.bandstand = installBandstand(game);
  game.coast = installCoastSites(game);
  installAquariumTank(game);
  installRouteGlints(town);

  // —— 来访的达达、路边的互动小物件 ——
  installCanon(game);
  installNonoyHome(game); // 先清出地块，再放别的东西
  installVisitors(game);
  installNonoyHome.schedule && installNonoyHome.schedule();
  installNonoyDaily(game, ui);
  installPhoto(game);
  installFun(game);

  // —— 东边预留地：工地 → 面包房 ——
  let siteObj = null, sitePhase = -1;
  const rebuildSite = () => {
    const p = live.project();
    if (siteObj && sitePhase === p.phase) return;
    if (siteObj) {
      town.seasons.clearSubtree(siteObj);
      town.scene.remove(siteObj);
      disposeSceneResources(siteObj);
      const tick = siteObj.userData.tick;
      if (tick) town.ticks = town.ticks.filter((fn) => fn !== tick);
    }
    siteObj = p.done ? shopBakery() : constructionSite(p.phase);
    sitePhase = p.phase;
    siteObj.name = 'live-project';
    siteObj.userData.phase = p.phase;
    siteObj.position.set(SITE.x, 0, SITE.z);
    town.scene.add(siteObj);
    town.seasons.scanTrees(siteObj);
    if (siteObj.userData.tick) town.ticks.push(siteObj.userData.tick);
  };
  bus.on('liveProject', rebuildSite);
  rebuildSite();
  town.addRect(SITE.x - 3.6, SITE.x + 3.6, SITE.z - 2.8, SITE.z + 2.6, 'live');
  town.inter = town.inter.filter((i) => i.id !== 'plan');
  const openBuild = () => {
    feel.cue('ui_tick');
    if (live.project().done) { game.openShop('bakery'); return; }
    buildPanel((p, enter) => { rebuildSite(); if (enter) game.openShop('bakery'); });
  };
  town.inter.push({ id: 'buildSite', x: SITE.x, z: SITE.z + 3.8, r: 2.4, label: () => (live.project().done ? '进入 麦香面包房' : '新店工地 · 出资建造'), sub: '小满的面包房', act: openBuild, marker: town.marker(SITE.x, 5.2, SITE.z + 2.6, '#f6a56b') });

  // —— 四节独立主题布景；按小镇日期挂起和撤除，普通日不留临时物件 ——
  installFestivalDecor(game,ui);
  const refreshFestival = () => game.festivalDecor?.refresh();

  // —— 小镇的日期和时间：节日、居民日常、每天一次的互动都按它算（每日订单和签到仍按现实日期） ——
  const townDate = h('span', {}), townTime = h('b', { class: 'num' }), townPart = h('span', {});
  const townPill = h('button', { type: 'button', class: 'nowpill town bento-tile', title: '小镇里的日期和时间', 'aria-label': '打开小镇日历与时间', onclick: () => { audio.init(); audio.sfx('click'); feel.cue('ui_tick', townPill); calendarPanel(ui); } }, h('em', {}, '小镇'), townDate, townTime, townPart);
  const nowRow = h('div', { class: 'nowrow' }, townPill);
  ui.hud.querySelector('.hud-tl').append(nowRow);
  installInGameChat(game, ui, nowRow);

  let nowText = '';
  const refreshNow = () => {
    const tc = townClock(S.clock || 0);
    const date = gameDate(), season = seasonForMonth(date.month), name = SEASONS[season].name;
    const weather = townWeather(S);
    const t = `${name} · ${date.text}|${tc.text}|${tc.part}|${weather.label}`;
    if (t === nowText) return;
    nowText = t;
    [townDate.textContent, townTime.textContent, townPart.textContent] = t.split('|');
    townPill.classList.toggle('night', tc.night);
    townPill.dataset.season = season;
    townPill.title = `${date.text} · ${tc.part} · ${weather.label}，点开日历查看镇历和天气`;
    townPill.setAttribute('aria-label','打开小镇日历与时间，'+townPill.title);
  };
  refreshNow();

  // —— HUD 常驻只留 每日任务/衣橱/背包/视角/装修；次要入口统一注册进头像侧栏 ——
  // 复用原按钮及其事件，不克隆丢失状态；红点继续由各系统与 refreshBadges 刷新。
  const ib = (icon, label, fn) => {
    const btn = h('button', { type: 'button', class: 'ibtn', 'aria-label': label, onclick: () => { audio.init(); audio.sfx('click'); feel.cue('ui_tick', btn); fn(); } }, h('span', {}, svg(icon)), h('span', {}, label));
    return btn;
  };
  const tr = ui.hud.querySelector('.hud-tr');
  ui.bookPanel = bookPanel;
  const bookBtn = ib('book', '图鉴', () => ui.bookPanel()), dailyBtn = ib('calendar', '每日任务', () => dailyPanel());
  const menuDailyBtn = ib('calendar', '每日任务', () => dailyPanel());
  const menuBagBtn = ib('bag', '背包', () => ui.backpackPanel?.(null, { allowInPark: true }));
  const homeBtn = ib('home', '家园', () => ui.homePanel());
  const residentBtn = ib('chatHeart', '居民', () => ui.residentHub());
  const archiveBtn = ib('portrait', '人物', () => archivePanel(game));
  const companionBtn = ib('sparkleHeart', '共同回忆', () => ui.companionPanel());
  const communityBtn = ib('hammer', '公共建设', () => ui.communityPanel());
  const discoveryBtn = ib('compass', '生活发现', () => ui.lifeDiscoveries());
  const friendsBtn = ib('users', '好友', () => ui.friendsPanel?.());
  tr.insertBefore(dailyBtn, ui.wardrobeBtn || tr.children[2]);
  const feedbackBtn = ib('bulb', '优化建议', () => ui.feedbackPanel?.());
  for (const btn of [dailyBtn, menuDailyBtn, menuBagBtn, bookBtn, homeBtn, residentBtn, friendsBtn, feedbackBtn]) btn.append(h('em', { class: 'dot' }));
  ui.registerMenuEntry({ el: ib('mapPin', '小镇地图', () => ui.townAtlas()), id:'atlas', section:'town', order:5 });
  ui.registerMenuEntry({ el: ib('clapper', '剧情剧场', () => openStoryHub()), id: 'story', section: 'town', order: 10 });
  ui.registerMenuEntry({ el: ib('chef', '奇妙料理屋', () => game.openShop('bistro')), id: 'bistro', section: 'town', order: 15 });
  ui.registerMenuEntry({ el: bookBtn, id: 'book', section: 'town', order: 60 });
  ui.registerMenuEntry({ el: discoveryBtn, id: 'discoveries', section: 'town', order: 50 });
  ui.registerMenuEntry({ el: residentBtn, id: 'residents', section: 'town', order: 20 });
  ui.registerMenuEntry({ el: archiveBtn, id: 'characters', section: 'town', order: 30 });
  ui.registerMenuEntry({ el: companionBtn, id: 'memories', section: 'town', order: 40 });
  ui.registerMenuEntry({ el: communityBtn, id: 'community', section: 'daily', order: 60 });
  ui.registerMenuEntry({ el: homeBtn, id: 'home', section: 'daily', order: 40 });
  ui.registerMenuEntry({ el: menuDailyBtn, id: 'daily', section: 'daily', order: 10 });
  ui.registerMenuEntry({ el: menuBagBtn, id: 'bag', section: 'daily', order: 18 });
  ui.registerMenuEntry({ el: friendsBtn, id: 'friends', section: 'daily', order: 25 });
  ui.registerMenuEntry({ el: ib('gift', '兑换码', () => redeemPanel(ui)), id: 'redeem', section: 'tools', order: 40 });
  ui.registerMenuEntry({ el: ib('crown', '会员商城', () => memberShopPanel(ui)), id: 'member-shop', section: 'tools', order: 45 });
  ui.registerMenuEntry({ el: feedbackBtn, id: 'feedback', section: 'daily', order: 65 });
  const isTypingTarget = (el) => !!(el && (
    el.isContentEditable ||
    el.closest?.('input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])')
  ));
  const findOpenBackpackVeil = () => {
    if (typeof document === 'undefined') return null;
    const bp = document.querySelector('.veil:not(.out) [data-backpack-modal="1"], .veil:not(.out) .backpack');
    const veil = bp?.closest?.('.veil:not(.out)');
    return veil && !veil._closed ? veil : null;
  };
  bus.on('townAtlas', () => {
    if (!ui.modals && !ui.title && !town.frozen && !game.visitSession?._entering && !game.visitSession?._leaving) ui.townAtlas();
  });
  bus.on('toggleBackpack', (opts) => {
    const bpVeil = findOpenBackpackVeil();
    if (bpVeil) {
      bpVeil.querySelector('.x')?.click();
      return;
    }
    const vs = game.visitSession;
    if (ui.modals > 0 || ui.title || town.decor?.active || town.photoOn || vs?._photoOn || vs?._entering || vs?._leaving) return;
    ui.backpackPanel?.(null, opts);
  });
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.code !== 'KeyB') return;
    if (isTypingTarget(e.target) || (typeof document !== 'undefined' && isTypingTarget(document.activeElement))) return;
    const bpVeil = findOpenBackpackVeil();
    if (!bpVeil) return;
    const openVeils = [...document.querySelectorAll('.veil:not(.out)')].filter((v) => !v._closed);
    if (openVeils.length && openVeils.at(-1) !== bpVeil) return;
    const closeBtn = bpVeil.querySelector('.x');
    if (closeBtn) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeBtn.click();
    }
  });
  const feedback = {
    offline: account.feedbackLocalOnly,
    list: account.feedbackList,
    submit: account.feedbackSubmit,
    cached: account._readFeedbackCache,
    seen: account.markSeenFeedback,
  };
  ui.feedbackPanel = opts => openFeedbackPanel(ui, feedback, opts);
  if (!feedback.offline) setTimeout(() => feedback.list().then(() => refreshBadges()), 2200);
  const refreshBadges = () => {
    const d = live.daily();
    const dailyPending = d.tasks.some((t) => t.done && !t.claimed)
      || (!d.chest.claimed && d.chest.done >= d.chest.need) || !live.signin().claimedToday;
    for (const button of [dailyBtn, menuDailyBtn]) button.classList.toggle('has', dailyPending);
    const bookPending = live.bookRewardPending();
    const milePending = !visitLocked() && live.milestones(beauty()).some((m) => m.reached && !m.claimed);
    bookBtn.classList.toggle('has', bookPending); homeBtn.classList.toggle('has', milePending);
    const residentPending = residentLife.pending() > 0;
    residentBtn.classList.toggle('has', residentPending);
    const feedbackPending = account.hasUnreadFeedback();
    feedbackBtn.classList.toggle('has', feedbackPending);
    const hot = ui.hotCrop?.();
    const bagHot = !!(hot && (S.crops?.[hot] || 0) > 0);
    menuBagBtn.classList.toggle('has', bagHot);
    ui.refreshBackpackBadge?.();
    // 头像和分类红点反映所有可领取事项，不依赖当前可见的滚动位置。
    ui.setMenuBadge(bookPending || milePending || residentPending || achPending() > 0
      || dailyPending || ui.mailBtn?.classList.contains('has') || friendsBtn.classList.contains('has') || feedbackPending);
  };
  let badgeQueued = false;
  const queueBadges = () => {
    if (badgeQueued) return;
    badgeQueued = true;
    queueMicrotask(() => { badgeQueued = false; refreshBadges(); });
  };
  for (const ev of ['liveBook', 'liveMilestones', 'residentActivity', 'ach', 'coins', 'decorChanged']) bus.on(ev, queueBadges);
  const refreshDaily = () => {
    refreshNow();
    refreshFestival();
    refreshBadges();
  };
  ui.refreshMenuBadges = refreshBadges;
  ui.refreshFriendsBadge = (summary = {}) => {
    const has = ((summary.unreadTotal || 0) + (summary.incomingCount || 0)) > 0;
    friendsBtn.classList.toggle('has', has);
    queueBadges();
  };
  bus.on('quest', refreshDaily);
  bus.on('newDay', () => { refreshDaily(); showMorningBrief(ui); });
  bus.on('liveDaily', refreshDaily);
  window.addEventListener('focus', refreshDaily);
  setInterval(refreshDaily, 1000);
  refreshDaily();

  // —— 小游戏里的接入点 ——
  game.liveHooks = {
    onGameInit(g) { g.modifier = g.endless ? null : live.modifierFor(g.id, g.stage); },
    // 开局：这一关带特殊规则就亮横幅；无尽模式准备强化栏
    onGameHUD(g) {
      const m = g.modifier;
      if (m) { g.modifier = m; g.hudEl.append(modifierBanner(m)); g.hudEl.querySelector('.gcombo').append(h('div', { class: 'gbonus on', style: { '--c': m.tone } }, m.name)); }
      if (g.endless) { g.perkBar = h('div', { class: 'perkbar' }); g.hudEl.querySelector('.gcombo').append(g.perkBar); g.perkAt = 45; }
    },
    // 每45秒暂停后选择；整个选择期间不推进计时、耐心、音符或甩竿补间
    onGameTick(g) {
      if (!g.endless || !g.playing || g.picking || g.elapsed < g.perkAt) return;
      g.picking = true;
      g.pause();
      g.perkChoice = perkPicker(g.id, g);
      g.perkChoice.then((p) => {
        if (g.dead || !p) return;
        live.applyPerk(g, p);
        g.perkBar.replaceChildren(...PERKS.filter((x) => g.perks[x.id]).map((x) => {
          const chip = perkChip(x);
          if (g.perks[x.id] > 1) chip.append(' ×' + g.perks[x.id]);
          return chip;
        }));
        g.perkAt = g.elapsed + 45;
        // 选完不立刻开跑：倒数 3、2、1 再继续，倒数完才算选择结束
        g.resumeCountdown().then(() => { g.picking = false; });
      });
    },
  };

  // —— 店铺面板切换关卡时更新特殊规则；剧情与套装条由各自界面直接渲染 ——
  const mo = new MutationObserver(() => {
    const modes = document.querySelector('.modes:not([data-live])');
    if (modes) {
      modes.dataset.live = 1;
      const title = modes.closest('.shop').querySelector('h2').textContent;
      const id = Object.keys(SHOPS).find((k) => SHOPS[k].name === title);
      const stage = Number((modes.querySelector('.stagepick b').textContent.match(/\d+/) || [0])[0]);
      const m = live.modifierFor(id, stage);
      modes.closest('.shop').querySelectorAll('.modbadge').forEach((el) => el.remove());
      if (m) modes.after(modifierBadge(m));
    }
  });
  mo.observe(ui.root, { childList: true, subtree: true });

  // —— 每次进入后院只抽一次；转场/教程结束后再出现，不在每帧重复抽签 ——
  let visitEntry = false;
  bus.on('zoneChanged', (zone) => { visitEntry = zone === 'home'; });
  app.hooks.push(() => {
    if (!visitEntry || town.zone !== 'home' || town.modal || game.busy || app.view !== town) return;
    visitEntry = false;
    const v = live.visit(beauty(), true);
    if (v) visitCard(v);
  });
  const syncLiveState = () => {
    if (!S.shops.bakery) S.shops.bakery = { lv: 1, best: 0, plays: 0 };
    if (!S.shops.bistro) S.shops.bistro = { lv: 1, best: 0, plays: 0 };
    initDaily(); initResidents(); initBook(); initStories(); initGrants(); rebuildSite(); refreshDaily(); visitEntry = false;
  };
  bus.on('reset', syncLiveState);
  bus.on('stateReplaced', syncLiveState);
  // 场景都搭好、动画跑过几帧之后，把建筑和摊位里不会动的零件合并，减少每帧的绘制次数
  setTimeout(() => { try { town.optimizeStatic(); } catch (e) { console.warn('optimizeStatic', e); } }, 2500);
  window.__live = { live, dailyPanel, bookPanel, perkPicker, buildPanel, milestonePanel, openStoryHub, openStoryScene };
}

// ——— 第 32 组：诺诺伊日常入口、屋内互动点与阶段纪念物 ———
// 面板与数据在 nonoyhome.js；这里只做活跃接线，不改共同事件（companion-events.js）的契约。
export function installNonoyDaily(game, ui) {
  if (game.nonoyDailyInstalled) return;
  game.nonoyDailyInstalled = true;
  const town = game.town, cx = NROOM.cx, cz = NROOM.cz;
  ui.nonoySlicesPanel = (arg) => nonoySlicesPanel(game, typeof arg === 'string' ? { section: arg } : (arg || {}));
  const entryBtn = h('button', {
    type: 'button', class: 'ibtn', 'aria-label': '诺诺伊的日常', 'data-nono-entry': '',
    onclick: () => { audio.init(); audio.sfx('click'); feel.cue('ui_tick', entryBtn); ui.nonoySlicesPanel(); },
  }, h('span', {}, svg('tea')), h('span', {}, '诺诺伊的日常'));
  ui.registerMenuEntry?.({ el: entryBtn, id: 'nonoy-daily', section: 'daily', order: 45 });
  const spots = [
    { id: 'nonoDesk', x: cx - 2.2, z: cz + 2.2, section: 'today', label: '诺诺伊的工作台 · 说说话' },
    { id: 'nonoTeaCorner', x: cx + 3.45, z: cz + 4.9, section: 'moments', label: '诺诺伊的茶餐角 · 坐一会儿' },
    { id: 'nonoFireplace', x: cx + 0.15, z: cz - 4.15, section: 'moments', label: '壁炉边的回忆' },
    { id: 'nonoBedroom', x: cx - 4.3, z: cz - 2.45, section: 'moments', label: '卧室门口的纸鹤' },
  ];
  for (const spot of spots) {
    town.inter.push({
      id: spot.id, x: spot.x, z: spot.z, r: 1.5, prio: 0.2,
      label: () => (nonoyAtHome() ? spot.label : '诺诺伊不在家，屋里可以随便看看'),
      act: () => { feel.cue('ui_tick'); ui.nonoySlicesPanel(spot.section); },
    });
  }
  // 关系每往前一段，客厅北墙旁就多一件纪念物；只在关系变化时重建。
  let souvenir = null;
  const syncSouvenir = () => {
    if (souvenir) {
      town.scene.remove(souvenir);
      disposeSceneResources(souvenir);
      souvenir = null;
    }
    const stage = nonoSlicesFacts().stage.stage;
    if (stage < 1) return;
    souvenir = nonoySouvenirModel(stage);
    souvenir.scale.setScalar(0.9);
    souvenir.position.set(cx + 2.2, 0, cz - 4.75);
    town.scene.add(souvenir);
  };
  syncSouvenir();
  bus.on('nonoySlicesChanged', syncSouvenir);
  bus.on('reset', syncSouvenir); bus.on('stateReplaced', syncSouvenir);
}
