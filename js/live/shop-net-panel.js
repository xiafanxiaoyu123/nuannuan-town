// 两台设备联机入口。房主开店，花店打包、面包房裱花、钓场船夫、料理屋副厨分别在搭档设备上操作。
import { h } from '../core/util.js';
import { audio } from '../core/audio.js';
import { account } from '../core/account.js';
import { S } from '../core/state.js';
import { uiMode3dIcon, shopStage3dIcon } from '../core/icons.js';
import { roomCodeEntry } from '../ui/components/room-code.js';
import { navigateButtonGrid } from '../ui/components/actions.js';
import { ShopRoomClient } from '../net/shop-room-client.js';
import { LanShopHost, LanShopGuest } from '../net/lan-shop.js';
import { lanPairingView } from '../net/lan-pair.js';
import { memberNote, memberRequiredDialog, requireRemoteHost, isMemberRequired } from '../ui/member-notice.js';

const NET_SHOPS = {
  flower: {
    hostLine: '你在自己设备上三消采花、配齐心愿单接待客人；搭档在 TA 的设备上只看到你交来的花材，用 3D 包装台打包。',
    guestTitle: '两台设备联机 · 我来打包', guestBtn: '我来打包',
    guestLine: '你不用消除采花：房主交来的花礼会出现在你的 3D 包装台上，按 理花 → 修剪 → 包纸 → 系丝带 → 贴卡 打包。',
    barLine: '房主三消采花 · 搭档在自己设备上 3D 打包（远程：限免期间免费，关闭后房主会员；局域网：始终免费）',
  },
  bakery: {
    hostLine: '你在自己设备上揉面、看炉、接待客人；搭档在 TA 的设备上只看到你刚出炉的面包，用 3D 裱花台装饰与装袋。',
    guestTitle: '两台设备联机 · 我来裱花', guestBtn: '我来裱花',
    guestLine: '你不用看炉：房主出炉的面包会送到你的 3D 裱花台，按 抹糖霜 → 挤花线 → 割刀口 → 装袋 → 封口贴 处理。',
    barLine: '房主烤面包 · 搭档在自己设备上 3D 裱花（远程：限免期间免费，关闭后房主会员；局域网：始终免费）',
  },
  fish: {
    hostLine: '你在自己设备上操控黄金抓钩下潜抓鱼寻宝；搭档在 TA 的设备上当船夫，只看到你抓上船的鱼，在 3D 船甲板上处理。',
    guestTitle: '两台设备联机 · 我当船夫', guestBtn: '我当船夫',
    guestLine: '你不用亲自出钩：房主抓上船的鱼会送到你的 3D 船甲板，按 抄网接鱼 → 解钩 → 量长度 → 分舱 → 记鱼谱 处理。',
    barLine: '房主操控黄金抓钩抓鱼 · 搭档在自己设备上 3D 船甲板处理鱼（远程：限免期间免费，关闭后房主会员；局域网：始终免费）',
  },
  bistro: {
    hostLine: '你掌勺闯关，搭档用自己的副厨工作台接单。先说好各做几号票，同一票只算先交的一份。换人可操控本机另一位厨师。',
    guestTitle: '两台设备联机 · 我当副厨', guestBtn: '我当副厨',
    guestLine: '房主开店后，点菜票选一单。在副厨工作台切配、装盘、出餐，收到确认就有报酬。过关进度归房主。',
    barLine: '两台设备按票分工，同屏双人共用一间厨房。局域网免费，远程限免结束后需房主会员。',
  },
};

function otherShops({ ui, id, close, reopen, bakeryOpen, canJoin }) {
  const links = [
    ['flower','花店打包'], ['bakery','面包裱花'], ['fish','钓场船夫'],
    ['bistro','料理副厨'], ['dye','染坊合绣'],
  ];
  function browse(event) {
    const button = event.currentTarget;
    if (!canJoin(button)) return;
    const target = button.dataset.shopNetGoto;
    if (target === 'bakery' && !bakeryOpen()) {
      ui.toast('面包房仍在筹建，可以先和朋友去其他店。');
      return;
    }
    if (target === 'dye' && !ui.dyePanel) return;
    const back = { onBack: () => reopen('[data-shop-net-goto="' + target + '"]'), backLabel: '双人同乐' };
    audio.sfx('click');
    close();
    if (target === 'dye') ui.dyePanel({ ...back, layer:'online' });
    else ui.shopPanel(target, { ...back, tab:'net', stage:1 });
  }
  return h('div', { class:'shop-coop-bar shop-net-bar shop-net-hub bento-row-card', 'data-shop-net-hub':id, 'data-shop-panel':id },
    h('div', { class:'shop-coop-info' },
      h('strong', {}, h('img', { class:'ico-3d-xs', src:uiMode3dIcon('multi', S.outfit), alt:'' }), '两台设备 · 换个地方玩'),
      h('span', {}, '先看分工，再选房间码或局域网。')),
    h('div', { class:'row', role:'group', 'aria-label':'切换联机玩法', onkeydown:navigateButtonGrid },
      links.map(([key, label]) => {
        const locked = key === 'bakery' && !bakeryOpen();
        return h('button', { type:'button', class:'btn sm alt', 'data-shop-net-goto':key,
          'aria-disabled':String(locked), onclick:browse }, locked ? '面包房筹建中' : label);
      })));
}

export function shopNetBar(options) {
  const { ui, game:g, id, close:closeShop, stage:getStage, canJoin } = options;
  const cfg = NET_SHOPS[id];
  if (!cfg) return otherShops(options);
  const myName = () => String(account.profile?.username || '暖暖').slice(0, 12);
  const reopenShop = () => options.reopen();
  const whenAvailable = action => e => { if (canJoin(e.currentTarget)) action(); };
  // 局域网（免费）：先两步配对，连上后房主进同一个等搭档界面，搭档直接上工作台
  const lanRoom = (role, onBack = reopenShop, backLabel = '店铺经营') => {
    closeShop();
    let m, pairClosed = false, activeLanRoom = null;
    const statusEl = h('p', { class: 'fine bento-row-card', 'data-shop-net-status': '' }, '');
    const pair = lanPairingView({
      role,
      onStatus: (t) => { if (!pairClosed) statusEl.textContent = t || ''; },
      onConnected: async (link) => {
        if (pairClosed) { link?.close?.(); return; }
        if (role === 'host') {
          pairClosed = true; m.close(true);
          const room = new LanShopHost({ shop: id, name: myName() });
          hostLobby(room, () => room.attach(link));
          return;
        }
        const room = activeLanRoom = new LanShopGuest({ shop: id, name: myName() });
        const r = await room.joinLan(link);
        if (pairClosed) { void room.leave(); return; }
        activeLanRoom = null;
        if (!r.ok) { statusEl.textContent = r.error || '没连上房主，请重新配对'; return; }
        if (room.state?.shop !== id) { void room.leave(); statusEl.textContent = '房主开的是另一家店'; return; }
        pairClosed = true; m.close(true);
        g.startShopPartner(room);
      },
    });
    m = ui.modal(h('div', { class: 'shop-net', 'data-shop-net': 'lan-' + role, 'data-shop-panel': id },
      h('h2', {}, h('img', { class: 'ico-3d-sm', src: uiMode3dIcon('multi', S.outfit), alt: '' }), role === 'host' ? '局域网联机 · 我当房主' : `局域网联机 · ${cfg.guestBtn}`),
      h('p', { class: 'fine' }, role === 'host' ? cfg.hostLine : cfg.guestLine),
      h('p', { class: 'fine' }, '两台设备连同一个 WiFi，或者一台开手机热点、另一台连上；配对码用微信 / QQ 互相发送。不需要会员。'),
      pair.el, statusEl),
    { ribbon: '局域网联机', cls: 'live-modal', onBack, backLabel, onClose: () => { pairClosed = true; if (activeLanRoom) { void activeLanRoom.leave(); activeLanRoom = null; } if (!pair.linkRef()?.joined) pair.cancel(); } });
    void pair.start();
  };
  const navRowKeys = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const btns = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
    const idx = btns.indexOf(e.target?.closest?.('button'));
    if (idx < 0 || btns.length < 2) return;
    e.preventDefault();
    audio.sfx('tab');
    btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
  };
  const lanMenu = () => {
    let m;
    const pick = (role) => { audio.sfx('click'); m.close(true); lanRoom(role, () => lanMenu(), '局域网联机'); };
    m = ui.modal(h('div', { class: 'shop-net', 'data-shop-net': 'lan', 'data-shop-panel': id },
      h('h2', {}, h('img', { class: 'ico-3d-sm', src: uiMode3dIcon('multi', S.outfit), alt: '' }), '局域网联机（免费）'),
      h('div', { class: 'row', onkeydown: navRowKeys },
        h('button', { type: 'button', class: 'btn', 'data-shop-net-lan-host': '', onclick: () => pick('host') }, '我当房主'),
        h('button', { type: 'button', class: 'btn alt', 'data-shop-net-lan-guest': '', onclick: () => pick('guest') }, cfg.guestBtn)),
      memberNote()), { ribbon: '局域网联机', cls: 'live-modal', onBack: reopenShop, backLabel: '店铺经营' });
  };
  const hostRoom = async () => {
    audio.sfx('click');
    closeShop();
    if (!await requireRemoteHost(ui, { onLan: () => lanRoom('host'), onBack: reopenShop, backLabel: '店铺经营' })) return;
    hostLobby(new ShopRoomClient({ api: account, shop: id }));
  };
  // 等搭档：远程房间显示房间码；局域网已经配对好，只等搭档报名
  const hostLobby = (room, attach = null) => {
    let m, started = false, lobbyClosed = false;
    const codeEl = h('b', { class: 'shop-net-code', 'data-shop-net-code': '' }, room.lan ? '局域网直连' : '……');
    const statusEl = h('p', { class: 'fine bento-row-card', 'data-shop-net-status': '' }, room.lan ? '已连上，等搭档进店…' : '正在建房…');
    const startBtn = h('button', { type: 'button', class: 'btn', disabled: true, 'data-shop-net-start': '', onclick: () => {
      started = true; room.setHandler(null); m.close(true); audio.sfx('click');
      g.startGame(id, { mode: 'level', stage: getStage(), net: room });
    } }, '开店（搭档已就位）');
    room.setHandler((e) => {
      if (lobbyClosed || started) return;
      if (e.type === 'closed') { statusEl.textContent = e.error || '房间已关闭'; startBtn.disabled = true; return; }
      if (!room.lan) codeEl.textContent = e.state.code;
      statusEl.textContent = e.state.guestName ? `${e.state.guestName} 已加入，在 TA 的设备上等着开工`
        : room.lan ? '已连上，等搭档进店…' : `把房间码告诉搭档：在 TA 的设备打开这家店 → ${cfg.guestBtn} → 输入房间码`;
      startBtn.disabled = !e.state.guestName;
    });
    m = ui.modal(h('div', { class: 'shop-net', 'data-shop-net': room.lan ? 'lan-lobby' : 'host', 'data-shop-panel': id },
      h('h2', {}, h('img', { class: 'ico-3d-sm', src: uiMode3dIcon('multi', S.outfit), alt: '' }), room.lan ? '局域网联机 · 我当房主' : '远程联机 · 我当房主'),
      h('p', { class: 'fine' }, cfg.hostLine),
      h('div', { class: 'shop-net-row bento-stat-bar' }, room.lan ? '' : '房间码 ', codeEl), statusEl, startBtn),
      { ribbon: '两台设备联机', cls: 'live-modal', onBack: reopenShop, backLabel: '店铺经营', onClose: () => { lobbyClosed = true; if (!started) { room.setHandler(null); void room.leave(); } } });
    if (attach) { attach(); return; }
    room.host().then((r) => {
      if (r.ok || r.cancelled || lobbyClosed) return;
      if (isMemberRequired(r)) { room.setHandler(null); void room.leave(); m.close(true); memberRequiredDialog(ui, { onLan: () => lanRoom('host'), onBack: reopenShop, backLabel: '店铺经营' }); return; }
      statusEl.textContent = r.error || '建房失败';
    });
  };
  const joinRoom = () => {
    audio.sfx('click');
    closeShop();
    let m, activeRoom = null;
    const hint = '输入房主给你的 6 位房间码';
    const statusEl = h('p', { class:'fine bento-row-card', role:'status', 'data-shop-net-status':'' }, hint);
    const { input, submit } = roomCodeEntry({
      className:'shop-net-input', attributes:{'data-shop-net-input':''}, enter:go,
      change: () => { statusEl.textContent = hint; },
      invalid: message => { statusEl.textContent = message; },
    });
    const join = h('button', { type:'button', class:'btn', 'data-shop-net-join':'', onclick:submit }, '进房');
    const source = S;
    async function go(code) {
      if (source !== S || activeRoom || m.veil._closed) return;
      audio.sfx('click');
      input.disabled = join.disabled = true;
      statusEl.textContent = '正在进房…';
      const room = activeRoom = new ShopRoomClient({ api:account, shop:id });
      let result;
      try { result = await room.join(code); }
      catch { result = { ok:false, error:'暂时无法连接。请检查网络，再试一次。' }; }
      if (activeRoom !== room || m.veil._closed || source !== S) {
        room.setHandler(null);
        void room.leave();
        return;
      }
      activeRoom = null;
      if (!result?.ok || room.state?.shop !== id) {
        input.disabled = join.disabled = false;
        room.setHandler(null);
        void room.leave();
        statusEl.textContent = result?.ok ? '这个房间码属于另一家店' : result?.error || '进房失败，请再试一次。';
        input.focus();
        return;
      }
      m.close(true);
      g.startShopPartner(room);
    }
    m = ui.modal(h('div', { class: 'shop-net', 'data-shop-net': 'guest', 'data-shop-panel': id },
      h('h2', {}, h('img', { class: 'ico-3d-sm', src: shopStage3dIcon(id, 4), alt: '' }), cfg.guestTitle),
      h('p', { class: 'fine' }, cfg.guestLine),
      h('div', { class: 'shop-net-row bento-stat-bar' }, input, join),
      statusEl,
      h('p', { class: 'fine' }, '限免期间远程联机免费；限免关闭后只需要房主是会员，你不用开会员。房主不是会员时可以改用始终免费的局域网联机。')), { ribbon: '两台设备联机', cls: 'live-modal', onBack: reopenShop, backLabel: '店铺经营', onClose: () => { if (activeRoom) { activeRoom.setHandler(null); void activeRoom.leave(); activeRoom = null; } } });
    setTimeout(() => { if (input.isConnected && !m.veil._closed) input.focus(); }, 50);
  };
  return h('div', { class: 'shop-coop-bar shop-net-bar bento-row-card', 'data-shop-net-bar': id, 'data-shop-panel': id },
    h('div', { class: 'shop-coop-info' },
      h('strong', {}, h('img', { class: 'ico-3d-xs', src: uiMode3dIcon('multi', S.outfit), alt: '' }), '两台设备联机'),
      h('span', {}, cfg.barLine)),
    h('div', { class: 'row', onkeydown: navRowKeys },
      h('button', { type: 'button', class: 'btn sm gold', 'data-shop-net-host': '', title: '限免期间远程免费；关闭后房主需要会员，搭档免费', onclick: whenAvailable(hostRoom) }, '我当房主'),
      h('button', { type: 'button', class: 'btn sm alt', 'data-shop-net-guest': '', onclick: whenAvailable(joinRoom) }, cfg.guestBtn),
      h('button', { type: 'button', class: 'btn sm alt', 'data-shop-net-lan': '', title: '同一个 WiFi / 热点下免费联机', onclick: whenAvailable(() => { audio.sfx('click'); closeShop(); lanMenu(); }) }, '局域网')));
}

export async function joinShopRoomByCode(ui, g, shopId, code) {
  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) { ui.toast('房间码是 6 位数字', { kind: 'warn' }); return { ok: false }; }
  if (g.busy) { ui.toast('现在正忙，请先结束当前界面再进房', { kind: 'warn' }); return { ok: false }; }
  const targetShop = NET_SHOPS[shopId] ? shopId : 'flower';
  const room = new ShopRoomClient({ api: account, shop: targetShop });
  const r = await room.join(cleanCode);
  if (!r.ok) { ui.toast(r.error || '进房失败，请核对房间码', { kind: 'warn' }); return r; }
  if (g.busy) { room.setHandler(null); void room.leave(); ui.toast('现在正忙，请先结束当前界面再进房', { kind: 'warn' }); return { ok: false }; }
  if (NET_SHOPS[shopId] && room.state?.shop && room.state.shop !== shopId) {
    room.setHandler(null); void room.leave();
    ui.toast('这个房间码属于另一家店', { kind: 'warn' });
    return { ok: false };
  }
  g.startShopPartner(room);
  return { ok: true, room };
}
