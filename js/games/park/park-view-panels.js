// 游乐园 HUD 挂载与四大交互弹窗（游玩项目 / 兑奖亭 / 建造扩建 / 游乐结算），从 ParkView 拆出以保持视图生命周期与 3D 主循环清爽。
import { app } from '../../core/app.js';
import { audio } from '../../core/audio.js';
import { S, save, flushSave, visitLocked } from '../../core/state.js';
import { h, clamp } from '../../core/util.js';
import { ui } from '../../ui/ui.js';
import { controls } from '../../core/preferences.js';
import { decorIcon, parkRideIcon } from '../../core/icons.js';
import { svg } from '../../ui/components/svg.js';
import { parkToolLabel } from './park-tool-label.js';
import { DECO } from '../../data.js';
import {
  PARK_RIDES, PARK_PRIZES, PARK_ZONES, parkZone, zoneOf, nextZone,
  rideOf, rideUnlocked, rideTicketAward, parkStar, nextStarNeed, parkPrizeQuote, redeemPrize, normalizeParkState,
  PARK_COMPANIONS, companionOf, setParkCompanion, PARK_ARCADE_GAMES, playArcadeGame,
} from '../../shared/seaside-park.js';
import { TRACK_KINDS, TRACK_RULES } from '../../shared/park-tracks.js';
import { parkAgenda } from '../../shared/park-opening.js';
import { rideNeedsRepair, rideQueueEstimate } from '../../shared/park-crowd.js';
import { rideBody, groundY } from '../../shared/park-scenery.js';
import { expansionAction } from './park-expansion.js';
import { openControl } from './park-control.js';
import { openParkGuide } from './park-guide.js';
import { gameQuitButton } from '../../ui/components/game-quit.js';

const BUILDS = [
  { id: 'scenery', name: '游乐设施选址 · 小卖部 · 铺设步道', note: '自由迁移旋转八座游乐设施、铺设游园步道、建汉堡屋/奶茶铺/洗手间与四大主题景物', star: 1 },
  { id: 'flume', name: TRACK_RULES.flume.name, note: '西侧海面上拉水道、换特效轨段、试车', star: 3 },
  { id: 'coaster', name: TRACK_RULES.coaster.name, note: '东侧海面上拉轨道、换特效轨段、试车', star: 4 },
];

function hudIconBtn(icon, label, dp, fn, main = false) {
  return h('button', {
    type: 'button',
    class: 'ibtn btn sm park-ibtn' + (main ? ' primary' : ' alt'),
    'data-park': dp,
    'aria-label': label,
    onclick: fn,
  }, h('span', { class: 'park-ibtn-ico' }, svg(icon)), h('span', { class: 'park-ibtn-lbl' }, label));
}

function mountHudElements(view) {
  view.avaEl = h('img', { class: 'me-ava', alt: '暖暖' });
  view.statusBadgeEl = h('span', { class: 'status-badges' });
  view.rankSubEl = h('span', {}, '星梦海湾');
  view.meBtn = h('button', {
    type: 'button', class: 'me park-me', title: '打开随身背包（快捷键 B）', 'aria-label': '打开随身背包',
    onclick: () => {
      audio.init();
      if (ui.modals > 0) return;
      if (view.ride || view.editor) { audio.sfx('error'); ui.toast?.('请先结束当前游玩或建造，再打开随身背包'); return; }
      audio.sfx('tab');
      ui.backpackPanel?.(null, { allowInPark: true });
    },
  }, parkToolLabel(view.avaEl, '背包'), h('div', {}, h('b', {}, '暖暖', view.statusBadgeEl), view.rankSubEl), h('em', { class: 'dot' }));
  view.starEl = h('b', { class: 'park-num' });
  view.ticketEl = h('b', { class: 'park-num' });
  view.nearEl = h('button', {
    type: 'button', class: 'park-near hide', 'data-park': 'near-act',
    onclick: () => {
      audio.init();
      if (view.ride || view.editor || ui.modals > 0) return;
      if (view.nearRide) { view.openNearRide(); return; }
      const p = view.hubPlayer?.root?.position;
      if (p && Math.abs(p.x) < 3.2 && p.z > 19.2) { view.leave(); return; }
      const [x, z] = rideBody('carousel', view.samples, view.park).queue;
      if (!p || groundY(x, z, parkZone(view.park)) <= 0) { view.openRides(); return; }
      view.inspectFacility(null);
      view.walkMoved = true;
      view.walkTarget = { x, z };
      audio.sfx('tap');
    },
  });
  view.joy = h('div', { class: 'joy park-joy', 'data-park-joy': '', 'aria-label': '移动轮盘' }, (view.joyKnob = h('i')));
  view.chatBtn = h('button', {
    type: 'button', class: 'ig-chat-pill park-chat-pill', 'data-park-chat-toggle': '',
    title: '展开局内对话与好友私聊', 'aria-label': '展开局内对话', 'aria-expanded': 'false',
    onclick: () => { audio.init(); audio.sfx('click'); ui.toggleInGameChat?.(); },
  }, parkToolLabel(svg('chat'), '聊天'), h('em', { class: 'ig-chat-badge hide', 'data-park-chat-badge': '', 'aria-hidden': 'true' }));
  view.goalTitle = h('b');
  view.goalStats = h('small');
  view.goalEl = h('button', {
    type: 'button', class: 'park-goal-pill bento-tile', 'data-park-goal': '1',
    onclick: () => {
      audio.init();
      if (view.ride || view.editor || ui.modals > 0) return;
      audio.sfx('click');
      openParkGuide(view);
    },
  }, view.goalTitle, view.goalStats);
  view.hubBar = h('div', { class: 'park-hub' },
    h('div', { class: 'park-hud-tl' }, view.meBtn, h('div', { class: 'park-chip bento-tile' }, h('span', {}, '乐园'), view.starEl, h('span', {}, '奖券'), view.ticketEl), view.goalEl),
    view.joy, view.nearEl, view.chatBtn,
    h('div', { class: 'park-hub-actions' },
      hudIconBtn('hammer', '建造', 'build', () => view.openBuild()),
      hudIconBtn('trophy', '总控台', 'control', () => openControl(view)),
      hudIconBtn('star', '游玩', 'rides', () => view.openRides(), true)),
    view.quitBtn = gameQuitButton({ label: '回小镇', ariaLabel: '离开游乐园，回小镇', title: '回小镇（Esc）', icon: svg('door'), extraClass: 'park-quit', attrs: { 'data-park': 'back' }, onClick: () => { audio.sfx('click'); askParkLeave(view); } }));
  view.scoreEl = h('b', { class: 'park-num' }, '0');
  view.gradeEl = h('span', { class: 'park-grade-next' });
  view.timeEl = h('b', { class: 'park-num' }, '0');
  view.statusEl = h('span', { class: 'park-status' });
  view.topPad = h('span', { class: 'park-top-pad' });
  view.hintEl = h('div', { class: 'park-hint', 'aria-live': 'polite' });
  view.gaugeEl = h('div', { class: 'park-gauge' });
  view.photoEl = h('div', { class: 'park-photo hide' });
  view.leftPad = h('div', { class: 'park-pad left' });
  view.rightPad = h('div', { class: 'park-pad right' });
  view.rideBar = h('div', { class: 'park-ride hide' },
    h('div', { class: 'park-ride-top' },
      h('button', { class: 'btn alt sm park-exit bento-tile', 'data-park': 'quit', onclick: () => view.finishRide(true) }, '下车'),
      h('div', { class: 'park-chip bento-tile' }, h('span', {}, '得分'), view.scoreEl, view.gradeEl, h('span', {}, '剩余'), view.timeEl),
      view.statusEl, view.topPad),
    view.hintEl, view.gaugeEl, view.photoEl, view.leftPad, view.rightPad);
  view.showEl = h('div', { class: 'park-showbar park-night-bar hide', 'aria-live': 'polite' }, h('b'), h('span'),
    h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-park': 'show-calm', 'aria-label': '柔光观赏，关闭烟花和闪灯',
      onclick: () => view.life.setCalmShow(!view.life.calmShow) }),
    h('button', { type: 'button', class: 'btn alt sm bento-tile', 'data-park': 'show-stop', onclick: () => view.life.stopShow() }));
  view.camEl = h('div', { class: 'park-showbar park-cambar hide', 'aria-live': 'polite' }, h('b'), h('span'), h('button', { class: 'btn alt sm bento-tile', 'data-park': 'cam-stop', onclick: () => view.stopFollowVisitor() }, '退出跟拍'));
  view.cardEl = h('div', { class: 'park-visitor-wrap hide' });
  view.hudEl = h('div', { class: 'park-hud' }, view.hubBar, view.rideBar, view.showEl, view.camEl, view.cardEl);
}

function bindCanvasEvents(view, on, endJoy, setJoyVec) {
  const canvas = app.renderer.domElement;
  const target = () => view.editor || view.ride?.ctl;
  on(canvas, 'pointerdown', (e) => {
    if (view.life.show || e.pointerId === view.joyPid) return;
    const t = target();
    if (t) { t.pointer?.('down', e.clientX, e.clientY); return; }
    const canFreeJoy = view.joyPid === null && !view.ride && !view.editor && ui.modals === 0 && controls().moveSide === 'free' && e.clientX <= innerWidth * 0.45;
    if (canFreeJoy) {
      const size = parseFloat(view.joy.style.width) || 104, R = size / 2;
      const cx = clamp(e.clientX, R + 8, Math.max(R + 8, innerWidth * 0.45 - R));
      const cy = clamp(e.clientY, R + 8, Math.max(R + 8, innerHeight - R - 8));
      view.joyPid = e.pointerId; view._joyFree = { cx, cy };
      view.joy.classList.add('on', 'held', 'free-active');
      view.joy.style.left = `${cx - R}px`; view.joy.style.top = `${cy - R}px`; view.joy.style.right = 'auto'; view.joy.style.bottom = 'auto';
      audio.init(); setJoyVec(e);
      return;
    }
    view.hubDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  });
  on(window, 'pointermove', (e) => {
    if (e.pointerId === view.joyPid) return;
    const t = target();
    if (t) { t.pointer?.('move', e.clientX, e.clientY); return; }
    if (!view.hubDrag || (view.hubDrag.id !== undefined && e.pointerId !== view.hubDrag.id)) return;
    if (Math.hypot(e.clientX - view.hubDrag.sx, e.clientY - view.hubDrag.sy) > 6) view.hubDrag.moved = true;
    if (!view.hubDrag.moved) return;
    if (view.inspectFocus) view.inspectFocus.yaw -= (e.clientX - view.hubDrag.x) * 0.0065;
    else {
      view.camYaw -= (e.clientX - view.hubDrag.x) * 0.0065;
      view.camPitch = Math.max(0.24, Math.min(1.18, view.camPitch + (e.clientY - view.hubDrag.y) * 0.005));
    }
    view.hubDrag.x = e.clientX; view.hubDrag.y = e.clientY;
  });
  on(window, 'pointerup', (e) => {
    if (e.pointerId === view.joyPid) return;
    const t = target();
    if (t) { t.pointer?.('up', e.clientX, e.clientY); return; }
    if (!view.hubDrag || (view.hubDrag.id !== undefined && e.pointerId !== view.hubDrag.id)) return;
    const tap = !view.hubDrag.moved;
    view.hubDrag = null;
    if (tap) view.pickVisitor(e.clientX, e.clientY);
  });
  on(canvas, 'wheel', (e) => {
    if (view.life.show) return;
    if (view.editor) { e.preventDefault(); view.editor.wheel(e.deltaY); return; }
    if (!view.ride) { e.preventDefault(); view.camDist = Math.max(7, Math.min(42, view.camDist + Math.sign(e.deltaY) * 1.8)); }
  }, { passive: false });
  on(window, 'keydown', (e) => view.key(e, true));
  on(window, 'keyup', (e) => view.key(e, false));
  const clearInputs = () => { view.releaseHolds(); endJoy(); view.walkHeld.clear(); view.hubDrag = null; if (view.editor) view.editor.drag = null; };
  on(window, 'blur', clearInputs);
  on(window, 'pagehide', clearInputs);
  on(document, 'visibilitychange', () => { if (document.hidden) clearInputs(); });
}

export function mountParkHUD(view) {
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { signal: view.abort.signal, ...opt });
  mountHudElements(view);
  for (const ev of ['pointerdown', 'click']) on(view.hudEl, ev, (e) => { if (e.target !== view.hudEl) e.stopPropagation(); });
  ui.root.append(view.hudEl);
  const syncParkJoySize = () => {
    if (!view.joy) return;
    const c = controls(), size = Math.min(c.joySize, Math.max(80, innerWidth * 0.36), Math.max(80, innerHeight * 0.32));
    view.joy.style.width = view.joy.style.height = size + 'px';
    if (c.moveSide === 'free' || window.NikkiNative || ui.touchControls || window.matchMedia?.('(pointer: coarse)')?.matches) {
      view.joy.classList.add('on');
    }
  };
  syncParkJoySize();
  on(window, 'resize', syncParkJoySize, { passive: true });
  on(window, 'touchstart', () => { ui.touchControls = true; view.joy?.classList.add('on'); syncParkJoySize(); }, { passive: true });
  const endJoy = (e) => {
    if (view.joyPid === null || (e && e.pointerId !== undefined && e.pointerId !== view.joyPid)) return;
    view.joyPid = null; view._joyFree = null;
    if (view.joyKnob) view.joyKnob.style.transform = '';
    if (view.joy) { view.joy.classList.remove('held', 'free-active'); view.joy.style.left = ''; view.joy.style.top = ''; view.joy.style.right = ''; view.joy.style.bottom = ''; }
    view.parkStick.x = 0; view.parkStick.y = 0;
  };
  const setJoyVec = (e) => {
    if (view.ride || view.editor || view.life.show || ui.modals > 0) { endJoy(); return; }
    const r = view.joy.getBoundingClientRect(), R = Math.max(24, r.width / 2);
    const cx = view._joyFree ? view._joyFree.cx : (r.left + R), cy = view._joyFree ? view._joyFree.cy : (r.top + R);
    let dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    view.joyKnob.style.transform = `translate(${dx * R * 0.55}px, ${dy * R * 0.55}px)`;
    const dead = len < 0.16;
    view.parkStick.x = dead ? 0 : dx;
    view.parkStick.y = dead ? 0 : -dy;
  };
  view._endParkJoy = endJoy;
  on(view.joy, 'pointerdown', (e) => {
    if (view.joyPid !== null || view.ride || view.editor || view.life.show || ui.modals > 0) return;
    e.preventDefault(); e.stopPropagation();
    view.joyPid = e.pointerId; view._joyFree = null;
    view.joy.classList.add('on', 'held');
    audio.init(); setJoyVec(e);
  });
  on(view.joy, 'contextmenu', (e) => e.preventDefault());
  on(window, 'pointermove', (e) => { if (e.pointerId === view.joyPid) setJoyVec(e); }, { passive: true });
  on(window, 'pointerup', endJoy);
  on(window, 'pointercancel', endJoy);
  bindCanvasEvents(view, on, endJoy, setJoyVec);
  view.refreshHub();
}

function fromParkPanel(view, source, button) {
  return source === S && app.view === view && !view.dead && button.isConnected && !button.closest('.veil.out');
}

function buildRideCard(view, park, curComp, getModal, r) {
  const source = S, access = view.rideAccess(r), locked = access.id === 'locked';
  const best = park.best[r.id] || 0, rate = view.rating(r.id), isFav = curComp?.fav.includes(r.id);
  const price = base => rideTicketAward(r.id, base, rate.mult, curComp).tickets;
  const target = r.custom ? Math.round(r.grades[1] * 100) + '%' : r.grades[1] + (r.unit || ' 分');
  const record = best ? `最好 ${best}${r.unit || ' 分'}` : `A级 ${target}`;
  const goal = access.reason || `${price(r.tickets[0])}~${price(r.tickets[3])} 券 · ${record}`;
  const repair = !locked && rideNeedsRepair(park, r.id, rate);
  const queue = access.id === 'ready' && !repair && rideQueueEstimate(park, r.id, view.life.crowd.visitors, view.life.heatGrid);
  const act = e => {
    if (!fromParkPanel(view, source, e.currentTarget)) return;
    view.tryRide(r, () => getModal()?.close());
  };
  const locate = e => {
    if (!fromParkPanel(view, source, e.currentTarget) || view.life.show) return;
    getModal()?.close();
    view.stopFollowVisitor();
    view.inspectFacility({ kind: 'ride', id: r.id });
  };
  return h('div', { class: 'park-card bento-row-card' + (locked ? ' locked' : ''), 'data-ride': r.id, 'data-access': access.id },
    h('img', { src: parkRideIcon(r.id), alt: '' }),
    h('div', { class: 'park-card-text' },
      h('b', {}, r.name + (isFav ? ` · 💖${curComp.name}最爱` : '')),
      h('span', {}, r.play + ' · ' + (r.custom ? r.laps + ' 圈' : r.secs + ' 秒')),
      h('small', {}, goal),
      queue && h('small', {}, `游客${queue.delay} · 园长免排`),
      repair && h('small', { class: 'park-repair-note' }, '游客停运待修 · 定位后可检修')),
    h('div', { class: 'park-ticket-actions' },
      h('button', { type: 'button', class: 'btn sm bento-tile' + (access.id === 'ready' ? '' : ' alt'),
        'aria-disabled': locked || access.id === 'show' ? 'true' : null, 'aria-label': r.name + ' · ' + access.label, onclick: act }, access.label),
      !view.life.show && h('button', { type: 'button', class: 'btn alt sm', 'data-ride-locate': r.id,
        'aria-label': '在园区定位' + r.name, onclick: locate }, '定位')));
}

export function openRidesModal(view) {
  if (view.ride) return;
  const source = S, park = normalizeParkState(S.park), star = parkStar(park), need = nextStarNeed(park), zLv = parkZone(park);
  const curComp = companionOf(park.ops?.companion);
  let modal;
  const rows = PARK_RIDES.map((r) => buildRideCard(view, park, curComp, () => modal, r));
  modal = ui.modal(h('div', { class: 'park-rides' },
    h('div', { class: 'park-build-heading' }, h('h2', {}, '游玩项目'),
      h('span', { class: 'fine' }, `乐园 ★${star} · 岛域 ${zLv} 期 · ` + (need ? `再赚 ${need - park.earned} 券升 ★${star + 1}` : '五星达成'))),
    h('div', { class: 'park-ops-bar bento-stat-bar' },
      h('span', {}, '👫 同乘伙伴'),
      h('select', { 'data-ride-companion': 'select', 'aria-label': '选择小镇居民同乘伙伴', onchange: (e) => {
        if (!fromParkPanel(view, source, e.currentTarget)) return;
        const res = setParkCompanion(S, e.target.value);
        save(); audio.sfx('tap'); view.syncCompanion();
        if (res.companion) ui.toast(`${res.companion.icon} 已邀请「${res.companion.name}」同乘游园：“${res.companion.line}”`, { kind: 'live-reward' });
        modal.close(); view.openRides();
      } },
        h('option', { value: '', selected: !curComp ? '' : null }, '暖暖与大喵 · 邀请伙伴可多拿奖券'),
        PARK_COMPANIONS.map((c) => h('option', { value: c.id, selected: curComp?.id === c.id ? '' : null }, `${c.icon} ${c.name}（偏爱：${c.fav.map((fid) => rideOf(fid).name).join('/')} · 额外 +${c.favBonus} 券）`)))),
    h('p', { class: 'fine park-ride-legend' }, '可直接上座，无需排游客队。定位会把镜头转到设施，方便查看经营或检修。'),
    h('div', { class: 'park-list' }, rows)), { ribbon: '星梦乐园', cls: 'park-modal' });
  return modal;
}

function redeemAndSave(offer) {
  const previous = { park: S.park, decor: S.decor };
  const result = redeemPrize(S, offer.id, offer);
  if (!result.ok) return result;
  try { if (flushSave()) return result; } catch { /* 本地写入可能被设备拒绝。 */ }
  Object.assign(S, previous);
  return { ok: false, message: '没能保存这次兑换，奖券已退回。清理空间后再试。' };
}

function buildPrizeCard(view, render, p) {
  const source = S, def = DECO[p.id], offer = parkPrizeQuote(source, p.id);
  const redeem = async e => {
    const button = e.currentTarget;
    if (!fromParkPanel(view, source, button) || button.hasAttribute('aria-busy')) return;
    if (!offer.ok) { audio.sfx('error'); ui.toast(offer.message, { dedupeKey: 'park-prize' }); return; }
    button.setAttribute('aria-busy', 'true');
    const yes = await ui.confirm('兑换「' + def.name + '」？',
      `用 ${offer.cost} 张奖券换 1 件，兑换后剩 ${offer.left} 张。装修仓库会有 ${offer.owned + 1} 件，可重复兑换。`,
      '确认兑换', { focusCancel: true, signal: view.abort.signal });
    button.removeAttribute('aria-busy');
    if (!yes || !fromParkPanel(view, source, button) || visitLocked()) return;
    const result = redeemAndSave(offer);
    if (!result.ok) { audio.sfx('error'); render(result.message); return; }
    audio.sfx('buy');
    view.refreshHub();
    render(`「${def.name}」已入库 · 共 ${result.owned} 件。回家后打开装修，选「星梦游乐园」。`);
  };
  const stock = offer.owned ? `仓库里有 ${offer.owned} 件` : '仓库暂无';
  return h('div', { class: 'park-card bento-row-card', 'data-prize': p.id },
    h('img', { src: decorIcon(p.id), alt: '' }),
    h('div', { class: 'park-card-text' }, h('b', {}, def.name), h('span', {}, `${p.cost} 张奖券 · ${stock}`),
      h('small', {}, offer.ok ? `换后余 ${offer.left} 张` : offer.message)),
    h('button', { type: 'button', class: 'btn sm bento-tile' + (offer.ok ? '' : ' alt'), 'aria-label': '兑换' + def.name,
      'aria-disabled': offer.ok ? null : 'true', onclick: redeem }, offer.owned ? '再换' : '兑换'));
}

function buildArcadeCard(view, render, g) {
  const source = S, canPlay = (S.coins || 0) >= g.cost;
  return h('div', { class: 'park-card bento-row-card', 'data-arcade': g.id },
    h('div', { class: 'park-card-text' },
      h('b', {}, `${g.icon} ${g.name}（${g.cost} 噗灵/局）`),
      h('span', {}, `保底赢取 ${g.minTickets}～${g.maxTickets} 张欢庆奖券`),
      h('small', {}, g.desc)),
    h('button', { class: 'btn sm bento-tile' + (canPlay ? '' : ' alt'), 'data-arcade-btn': g.id, 'aria-disabled': canPlay ? null : 'true', onclick: e => {
      if (!fromParkPanel(view, source, e.currentTarget) || visitLocked()) return;
      const res = playArcadeGame(S, g.id);
      if (!res.ok) { ui.toast(res.message, { dedupeKey: 'park-arcade' }); audio.sfx('error'); return; }
      save(); audio.sfx(res.jackpot ? 'fanfare' : 'buy');
      ui.toast(`${res.jackpot ? '🎉 头奖暴击！' : '🎪 游艺得奖！'}在「${res.name}」赢得 +${res.tickets} 张欢庆奖券！`, { kind: 'live-reward' });
      view.refreshHub(); ui.refreshAll?.(); render();
    } }, `挑战（${g.cost}）`));
}

export function openPrizesModal(view) {
  if (view.ride) return;
  const source = S, wrap = h('div', { class: 'park-prizes' });
  let modal;
  const render = (note = '') => {
    const park = normalizeParkState(S.park);
    const [task] = parkAgenda(park, view.samples).tasks.filter(t => t.done && t.tickets > 0);
    const earn = e => {
      if (!fromParkPanel(view, source, e.currentTarget)) return;
      modal.close();
      if (task) openParkGuide(view, 'goals'); else view.openRides();
    };
    wrap.replaceChildren(
      h('div', { class: 'park-build-heading' }, h('h2', {}, '星梦兑奖亭'),
        h('span', { class: 'fine' }, `奖券 ${park.tickets} 张 · 噗灵 ${S.coins || 0}`)),
      h('div', { class: 'park-ops-bar bento-stat-bar' },
        h('span', { role: 'status', tabindex: '-1', 'data-prize-receipt': '' }, note || '奖品收进装修仓库「星梦游乐园」，可重复兑换。'),
        h('button', { type: 'button', class: 'btn alt sm', 'data-prize-earn': task?.id || 'rides', onclick: earn },
          task ? `可领 ${task.tickets} 券 · ${task.name}` : '玩项目赚券')),
      h('div', { class: 'park-list' }, PARK_PRIZES.map(p => buildPrizeCard(view, render, p))),
      h('section', { class: 'park-sec bento-row-card' },
        h('h3', {}, '🎪 嘉年华街机游艺快闪擂台（随玩随赢奖券）'),
        h('div', { class: 'park-list' }, PARK_ARCADE_GAMES.map((g) => buildArcadeCard(view, render, g)))));
    if (note) {
      const receipt = wrap.querySelector('[data-prize-receipt]');
      receipt.focus({ preventScroll: true });
      receipt.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  };
  render();
  modal = ui.modal(wrap, { ribbon: '兑奖亭', cls: 'park-modal' });
  return modal;
}

export function openBuildModal(view) {
  if (view.ride || view.editor) return;
  const wrap = h('div', { class: 'park-rides' });
  let modal;
  const render = () => {
    const star = parkStar(view.park), zLv = parkZone(view.park), curZone = zoneOf(zLv), nxt = nextZone(view.park);
    const pathCount = (view.park.paths || []).length;
    wrap.replaceChildren(
      h('div', { class: 'park-build-heading' }, h('h2', {}, '乐园建造与扩建'),
        h('button', { class: 'park-guide-link bento-tile', 'data-projects': '', onclick: () => {
          modal.close(); openParkGuide(view, 'build');
        } }, '看开园方案 ›')),
      h('p', { class: 'fine bento-stat-bar' }, `当前噗灵 ${S.coins || 0} · 岛域 Lv.${zLv}「${curZone.name}」· 已铺步道 ${pathCount} 格 · 已摆设施/景物 ${view.park.scenery.length} 件`),
      // 岛域扩建与商业街快捷操作卡（不带 data-build-menu，确保 [data-build-menu] 仍为 3 项契约）
      h('div', { class: 'park-card bento-row-card', 'data-park-expand': nxt ? nxt.zone : 'max' },
        h('div', { class: 'park-card-text' },
          h('b', {}, nxt ? `🏝️ 扩建至 Lv.${nxt.zone}：${nxt.name}（${nxt.cost} 噗灵）` : `🏝️ 四期岛域已全部建成（Lv.${PARK_ZONES.length} ${curZone.name}）`),
          h('span', {}, nxt ? nxt.desc : '主岛、北侧翡翠天鹅湖岛、西侧蔚蓝星际岛、东侧极光奇想岛已全线贯通'),
          h('small', {}, nxt ? `扩建后立即解锁：${nxt.rides.map((id) => rideOf(id).name).join('、')}` : '全园 10 座游乐设施与跨海栈桥均已就位')),
        h('button', { class: 'btn sm bento-tile' + (nxt && (S.coins || 0) >= nxt.cost ? '' : ' alt'), 'data-expand-btn': '1',
          'aria-disabled': nxt && (S.coins || 0) >= nxt.cost ? null : 'true', onclick: expansionAction(view, nxt, render) }, nxt ? `扩建（${nxt.cost}）` : '已满级')),
      h('div', { class: 'park-list' }, BUILDS.map((b) => {
        const open = star >= b.star || zLv >= b.star;
        const requirement = `乐园 ★${b.star} 或扩建到 ${b.star} 期，可编辑轨道`;
        let state = `已摆 ${view.park.scenery.length} 件 · 步道 ${pathCount} 格`;
        if (TRACK_KINDS.includes(b.id)) {
          state = view.tracks[b.id].ok ? '🟢 试车已通过' : '🔴 还没试车';
          if (!rideUnlocked(view.park, b.id)) state += ` · ★${b.star} 才能乘坐`;
        }
        return h('div', { class: 'park-card bento-row-card' + (open ? '' : ' locked'), 'data-build-menu': b.id },
          h('div', { class: 'park-card-text' }, h('b', {}, b.name), h('span', {}, b.note), h('small', {}, open ? state : requirement)),
          h('button', { class: 'btn sm bento-tile' + (open ? '' : ' alt'), 'aria-disabled': open ? null : 'true', onclick: () => {
            if (!open) { ui.toast(requirement, { dedupeKey: 'park-lock' }); audio.sfx('error'); return; }
            modal.close(); view.openEditor(b.id);
          } }, open ? '去建造' : '未开放'));
      })));
  };
  render();
  modal = ui.modal(wrap, { ribbon: '乐园建造', cls: 'park-modal' });
  return modal;
}

export function showResultModal(view, def, res) {
  audio.sfx(res.level >= 2 ? 'fanfare' : 'success');
  if (res.mayorCert && view?.life) view.life.ratings = null;
  const unlocked = res.unlocked.map((id) => rideOf(id).name);
  const next = parkAgenda(view.park, view.samples);
  const gap = res.progress.gap;
  const more = gap > 0 ? `距 ${res.progress.next} 级差 ${gap}${def.unit || ' 分'}` : '最高评级';
  const receipts = res.receipts ? `其中设施票款 ${res.receipts}` : view.park.ops ? '游客上座时收票' : '去园长手记选档开售';
  let modal;
  modal = ui.modal(h('div', { class: 'park-result bento-row-card', 'data-grade': res.grade },
    h('div', { class: 'park-result-score' },
      h('div', { class: 'park-grade bento-tile' }, res.grade),
      h('div', {}, h('h2', {}, def.name),
        h('p', {}, `${res.score}${def.unit || ' 分'} · ${more}` + (res.newBest ? ' · 新纪录！' : ` · 最好 ${res.best}`)))),
    h('p', { class: 'park-gain bento-stat-bar' }, `+${res.tickets} 张欢庆奖券` + (res.mult > 1 ? `（设施评级 ×${res.mult}）` : '') + (res.companionBonus > 0 ? `（含 ${res.companionName} 同乘 +${res.companionBonus} 券）` : '')),
    h('p', { class: 'park-ops-recap' }, `游玩期间营业额 +${res.turnover} 噗灵 · ${receipts}`),
    res.mayorCert && h('p', { class: 'park-cert-banner bento-stat-bar' }, `🎖️ 镇长实操认证 · 未来 2 个园区日声望 +${res.mayorCertBonus}%`),
    res.starAfter > res.starBefore && h('p', { class: 'park-up bento-stat-bar' }, `乐园升到 ★${res.starAfter}` + (unlocked.length ? `，开放了${unlocked.join('、')}` : '')),
    h('div', { class: 'park-result-actions' },
      h('button', { class: 'btn alt bento-tile', onclick: () => modal.close() }, '回到乐园'),
      h('button', { class: 'btn gold bento-tile', 'data-result-guide': '', onclick: () => {
        modal.close(); openParkGuide(view, next.tab, def.id);
      } }, next.label),
      h('button', { class: 'btn bento-tile', onclick: () => { modal.close(); view.startRide(def.id); } }, '再玩一次'))), { ribbon: '游乐结算', cls: 'park-modal' });
  return modal;
}

// 离开游乐园前确认一次（与店铺、染坊同一张确认卡）；乐园离开后照常营业，不丢进度
export async function askParkLeave(view) {
  if (view._leaveAsk || view.ride) return;
  view._leaveAsk = true;
  const ok = await ui.confirm('离开游乐园', '回到小镇吗？游乐园会照常营业，进度已自动保存。', '回小镇');
  view._leaveAsk = false;
  if (ok) view.leave();
}
