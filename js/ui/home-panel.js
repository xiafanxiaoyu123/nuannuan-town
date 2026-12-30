import { h, fmt } from '../core/util.js';
import { S, bus, beauty, activeRoomSets, visitLocked } from '../core/state.js';
import { homeUpgradeOffer } from '../core/home-upgrade.js';
import { LOCAL_PLAY } from '../core/local-play-mode.js';
import { cropIco, coinIco, decorIcon, houseIcon, clothIcon, shopIcon, uiMode3dIcon } from '../core/icons.js';
import { HOUSES, YARDS } from '../data.js';
import { ROOM_SETS } from '../shared/home-themes.js';
import { townParkBrief } from '../shared/seaside-park.js';
import { housePlan } from '../world/house-plan.js';
import { live } from '../live/api.js';
import { milestonePanel } from '../live/panels.js';
import { click, navigateButtonGrid } from './components/actions.js';
import { svg } from './components/svg.js';

export function homePanel(opts = {}) {
  const ui = this, game = ui.game, source = S;
  const outer = opts.onBack ? opts : ui._pendingModalBack;
  const body = h('div', { class: 'home', onkeydown: navigateButtonGrid });
  const release = [];
  let panel, confirmation;
  const valid = button => source === S && !panel.veil._closed && button.isConnected && body.contains(button);
  const reopen = focusSel => ui.homePanel({ onBack: outer?.onBack, backLabel: outer?.backLabel, focusSel });
  function open(button, action) {
    if (!valid(button)) return;
    if (visitLocked()) return ui.toast('请先结束做客或迎客。');
    panel.close(true);
    const again = () => reopen(action.selector);
    if (action.leave) action.go();
    else ui.withBack(again, '暖暖的家', () => action.go(again));
  }
  async function upgrade(button, shown) {
    if (confirmation || !valid(button) || game.busy || visitLocked() || globalThis.__nuannuanDecorTransaction) return;
    const offer = blueprint(source, shown.kind);
    if (offer.next !== shown.next) return render();
    if (offer.short) return bus.emit('poor', offer.short);
    const request = new AbortController();
    confirmation = request;
    const ok = await ui.confirm(offer.name + '？', describeUpgrade(offer, game.town.zone), offer.yard ? '确认扩建' : '确认升级',
      { focusCancel: true, signal: request.signal });
    confirmation = null;
    if (request.signal.aborted || !valid(button)) return;
    if (!ok) return button.focus({ preventScroll: true });
    if (game.busy || visitLocked() || globalThis.__nuannuanDecorTransaction) return;
    const done = () => panel.close(true);
    if (offer.yard) game.upgradeYard(done, offer);
    else game.upgradeHouse(done, offer);
  }
  function render() {
    const plans = ['house', 'yard'].map(kind => planCard(blueprint(source, kind), upgrade));
    const items = destinations(ui, game).filter(Boolean).map(action => destinationCard(action, open));
    body.replaceChildren(welcome(source), h('div', { class: 'home-plans' }, plans),
      h('div', { class: 'grid' }, items));
  }
  render();
  panel = ui.modal(body, { cls: 'live-modal home-modal', ariaLabel: '暖暖的家',
    onBack: opts.onBack, backLabel: opts.backLabel, onClose: () => release.forEach(off => off()) });
  if (panel.content !== body) return panel;
  release.push(() => confirmation?.abort());
  for (const name of ['stateReplaced', 'reset']) release.push(bus.on(name, () => panel.close(true)));
  if (!LOCAL_PLAY) release.push(bus.on('coins', () => {
    if (source !== S || panel.veil._closed) return;
    body.querySelector('[data-home-balance] span').textContent = fmt(source.coins);
    for (const card of body.querySelectorAll('button[data-home-plan]')) {
      const offer = blueprint(source, card.dataset.homePlan);
      const cost = card.querySelector('.home-cost');
      cost.dataset.short = String(offer.short > 0);
      cost.querySelector('span').textContent = quote(offer);
    }
  }));
  if (opts.focusSel) body.querySelector(opts.focusSel)?.focus();
  return panel;
}

function welcome(state) {
  const house = HOUSES[state.house - 1], yard = YARDS[(state.yardLv || 1) - 1];
  return h('div', { class: 'home-heading' },
    h('strong', {}, '暖暖的家'), h('span', {}, house.name + ' · ' + yard.name),
    h('b', { title: '当前美化度' }, svg('heart'), fmt(beauty(state))),
    !LOCAL_PLAY && h('b', { title: '持有噗灵', 'data-home-balance': '' }, svg('coin'), h('span', {}, fmt(state.coins))));
}

function blueprint(state, kind) {
  const offer = homeUpgradeOffer(kind, state);
  const { yard, current, next } = offer;
  const measure = item => {
    if (yard) return [item.x1 + 1, item.z1 + 1];
    const plan = housePlan(item.tier);
    return [plan.cols, plan.rows];
  };
  const before = measure(current), after = measure(next || current);
  const gain = next ? next.beauty - current.beauty : 0;
  const name = !next ? current.name : yard ? '扩建为「' + next.name + '」' : '升级为' + next.name;
  const size = (yard ? '后院 ' : '室内 ') + before.join('×') + (next ? ' → ' + after.join('×') : '') + ' 格';
  return { ...offer, before, after, gain, name, size };
}

function describeUpgrade(offer, zone) {
  const cost = LOCAL_PLAY ? '本次免费' : '花费 ' + fmt(offer.price) + ' 噗灵，支付后剩 ' + fmt(offer.balance - offer.price);
  let change = offer.yard ? '只扩后院，房型不变' : '只扩室内，后院不变';
  if (offer.yard && zone === 'build') change += '，乘船返航后查看';
  const unlock = !offer.yard && offer.next.tier === 3 ? '，开放隔断和门洞' : '';
  return offer.size + '，美化 +' + offer.gain + '。' + change + unlock + '，原布置保留。' + cost + '。';
}

function quote({ short, yard }) {
  return short ? '还差 ' + fmt(short) : yard ? '扩建' : '升级';
}

function planCard(offer, act) {
  const { kind, yard, level, size, next, gain, short, name } = offer;
  const icon = yard ? yardMap(level) : h('img', { src: houseIcon(next?.tier || level), alt: '' });
  const price = LOCAL_PLAY ? '免费' : next && fmt(offer.price);
  const benefit = !next ? (yard ? '牧场和花园已全部开放' : '可自由搭建隔断和门洞')
    : '美化 +' + gain + (!yard && next.tier === 3 ? ' · 开放隔断' : ' · 保留原有布置');
  const status = next ? h('div', { class: 'home-cost', 'data-short': String(short > 0) },
      h('strong', {}, !LOCAL_PLAY && svg('coin'), price), h('span', {}, quote(offer)))
    : h('div', { class: 'home-max' }, '已达最高等级');
  return h(next ? 'button' : 'div', {
    class: 'home-plan', 'data-home-plan': kind, title: next?.story,
    onclick: next ? click(e => act(e.currentTarget, offer)) : undefined,
  }, icon, h('div', { class: 'home-info' }, h('b', {}, name), h('span', {}, size), h('small', {}, benefit), status));
}

function yardMap(level) {
  const all = YARDS.at(-1);
  const areas = YARDS.map(y => h('i', { class: y.lv <= level ? 'on' : y.lv === level + 1 ? 'next' : '',
    style: { width: (y.x1 + 1) / (all.x1 + 1) * 100 + '%', height: (y.z1 + 1) / (all.z1 + 1) * 100 + '%' } }));
  return h('div', { class: 'yard-map', 'aria-hidden': 'true' }, areas, h('img', { src: decorIcon('tree'), alt: '' }));
}

function destinationCard(action, open) {
  const { id, name, hint, icon, ready } = action;
  const selector = '[data-' + id + ']';
  return h('button', { class: 'bigcard' + (id === 'home-milestones' ? ' milestone-entry' : '') + (ready ? ' has' : ''),
    ['data-' + id]: '', title: hint, onclick: click(e => open(e.currentTarget, { ...action, selector })) },
    ready && h('em', { class: 'dot' }), h('img', { src: icon, alt: '' }), h('b', {}, name), h('p', {}, hint));
}

function destinations(ui, game) {
  const town = game.town, farm = town.farm;
  const dishes = Object.values(S.homestead?.dishes || {}).reduce((sum, n) => sum + Number(n || 0), 0);
  const toFarm = () => {
    if (game.homesteadWorld?.visitFarm) game.homesteadWorld.visitFarm();
    else if (town.zone !== 'home') game.travel('home');
  };
  return [
    town.canDecorate && { id: 'home-decor', name: '布置这里', icon: decorIcon('swing'), hint: '摆家具、换地面', leave: true, go: () => game.openDecor() },
    { id: 'home-album', name: '家园共鸣', icon: decorIcon('teaset'),
      hint: '已集齐 ' + activeRoomSets().length + '/' + ROOM_SETS.length + ' 套', go: () => ui.roomAlbum() },
    ['house', 'home', 'build'].includes(town.zone) && town.homeInteractions?.decorStudio &&
      { id: 'home-decor-studio', name: '布置顾问', icon: decorIcon('sofa'), hint: '换色、成组和方案比较', go: () => town.homeInteractions.decorStudio() },
    { id: 'home-wardrobe', name: '打开衣橱', icon: clothIcon(S.outfit.dress), hint: '换上喜欢的搭配', go: () => game.openWardrobe('closet') },
    { id: 'home-milestones', name: '阶段奖励', icon: coinIco(), hint: '美化家园，迎接来访',
      ready: live.milestones(beauty()).some(m => m.reached && !m.claimed),
      go: onBack => milestonePanel({ onBack, backLabel: '暖暖的家' }) },
    { id: 'home-go-farm', name: '去后院农田', icon: cropIco('strawberry'), hint: '种菜、浇水与采果', leave: true, go: toFarm },
    { id: 'homestead-kitchen-entry', name: '牧场与家庭厨房', icon: shopIcon('bistro'), hint: '现成料理 ' + dishes + ' 道',
      leave: !game.homesteadUI?.openKitchen, go: () => game.homesteadUI?.openKitchen ? game.homesteadUI.openKitchen() : toFarm() },
    { id: 'dye-cloth-entry', name: '布料作品与印染', icon: uiMode3dIcon('cabinet'),
      hint: '收藏布料 ' + (S.dye?.clothsList?.length || 0) + ' 块', go: () => bus.emit('openDye') },
    { id: 'build-island-entry', name: '海风工坊岛', icon: decorIcon('bench'),
      hint: S.buildQuest?.stage === 3 ? '从西岸乘船去搭建' : '读码头来信解锁', go: () => bus.emit('buildIslandPanel') },
    { id: 'seaside-park-entry', name: '星梦海湾游乐园', icon: decorIcon('carousel'), hint: townParkBrief(S).summaryLine, leave: true, go: () => game.openPark?.() },
    farm.hasGiant() && { id: 'giant-crop-entry', name: '展示巨大作物', icon: decorIcon(farm.giantIds()[0]), hint: '从仓库选一件拿在手上',
      go: onBack => ui.giantCropPanel({ onBack, backLabel: '暖暖的家' }) },
  ];
}
