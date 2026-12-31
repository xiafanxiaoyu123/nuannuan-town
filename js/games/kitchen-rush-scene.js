// 奇妙料理屋 · 3D 场景构建与同步辅助模块（从 kitchen-rush.js 抽离）
// 显式接收 KitchenRushGame 实例 game，负责 3D 厨房棋盘、料理台/锅具/切菜板 3D 模型生成、锅顶徽标与物品模型同步；
// 食材/锅/盘子等物品的造型在 js/models/kitchen-rush-items.js。
import { THREE, cbox, box, cyl, sph, torus, group, mat, glow, textPlane, disposeSceneResources } from '../core/kit.js';
import { Character, Momo, outfitToLook, randomNpcLook } from '../models/character.js';
import { S } from '../core/state.js';
import { app } from '../core/app.js';
import { angleLerp } from '../core/util.js';
import { roomLights } from './common.js';
import { bistroStyle } from '../shared/bistro-levels.js';
import { SHOP_STAGE_TOOLS } from '../shared/shops.js';
import { buildShopStage } from './shop-stage.js';
import { dressKitchen, serveWindow, syncServeWindow } from './kitchen-rush-decor.js';
import { fitStationCamera } from './touch-stations.js';
import { KR_COLS, KR_ROWS, KR_INGREDIENTS, KR_PROPS, krLevel } from '../shared/kitchen-rush-levels.js';
import { KR, facingTile, itemLabel, cookNeed, overLimit, krGuideTarget } from '../shared/kitchen-rush-core.js';
import { KITCHEN_PROP_BUILD } from '../models/kitchen-props.js';
import { itemMesh, sigOf, stackMesh, shade, cutStep } from '../models/kitchen-rush-items.js';
import { setProperty } from '../ui/components/presentation.js';
import { svg } from '../ui/components/svg.js';

export const U = 1.15, Z0 = -1.5, TOP = 0.98;
export const wx = (x) => (x - KR_COLS / 2) * U;
export const wz = (z) => Z0 + (z - KR_ROWS / 2) * U;

// 每关的地面铺法与外圈环境：同一套格子规则，换成完全不同的场地
export const KR_ENV = {
  1: { floor: 'check' }, 2: { floor: 'stripe' }, 3: { floor: 'plank' }, 4: { floor: 'stone', surround: 'snow' },
  5: { floor: 'tile' }, 6: { floor: 'plank', surround: 'sea' }, 7: { floor: 'brick' }, 8: { floor: 'stone', night: true },
  9: { floor: 'grass' }, 10: { floor: 'carpet' }, 11: { floor: 'tile' }, 12: { floor: 'plank', surround: 'sea', night: true },
};
export const P_COLORS = ['#ff8fb1', '#7fc4f5'];
const KR_PITCHES = [0.76, 0.80, 0.84];

const STEAM_MATS = { simmer: mat('#ffffff', { opacity: 0.48 }), ready: mat('#fff7dc', { opacity: 0.64 }), warn: mat('#ffd39b', { opacity: 0.68 }), smoke: mat('#4a3f44', { opacity: 0.72 }) };
const STOVE_WARN_MATS = { simmer: glow('#ff9a3c', '#ff5238', 0.55, 1.6), ready: glow('#7ef0a8', '#35c972', 0.85, 2.1), caution: glow('#ffd15c', '#ff8c24', 0.92, 2.5), danger: glow('#ff6b6b', '#ff1e27', 0.98, 3.2) };

function setPillIconText(btn, iconName, text) {
  if (!btn) return;
  if (!btn._lblEl) {
    const ic = svg(iconName, 'i-svg');
    ic?.setAttribute('aria-hidden', 'true');
    const lbl = document.createElement('span');
    lbl.textContent = text;
    btn.replaceChildren(...[ic, lbl].filter(Boolean));
    btn._icName = iconName;
    btn._lblEl = lbl;
    btn._lblTxt = text;
    return;
  }
  if (btn._icName !== iconName) {
    const ic = svg(iconName, 'i-svg');
    if (ic) {
      ic.setAttribute('aria-hidden', 'true');
      if (btn.firstChild !== btn._lblEl) btn.replaceChild(ic, btn.firstChild);
      else btn.insertBefore(ic, btn._lblEl);
    }
    btn._icName = iconName;
  }
  if (btn._lblTxt !== text) {
    btn._lblTxt = text;
    btn._lblEl.textContent = text;
  }
}

function kitchenStageMetrics(game) {
  const cols = game.k?.cols || KR_COLS, rows = game.k?.rows || KR_ROWS;
  const W = cols * U, D = rows * U;
  const padX = game.k?.drift ? 0.46 : 0.18;
  return {
    cols, rows, W, D,
    stageW: W + padX * 2,
    z0: Z0 - D / 2 - 0.18,
    z1: Z0 + D / 2 + 0.18,
  };
}

function kitchenFramePoints(game) {
  const { W, z0, z1 } = kitchenStageMetrics(game);
  const padX = game.k?.drift ? 0.38 : 0.08;
  const x0 = -W / 2 - padX, x1 = W / 2 + padX;
  const fz0 = z0 - 0.02, fz1 = z1 + 0.02;
  return [
    [x0, 0, fz0], [x1, 0, fz0], [x0, 1.92, fz0], [x1, 1.92, fz0],
    [x0, 0, fz1], [x1, 0, fz1], [x0, 1.08, fz1], [x1, 1.08, fz1],
  ];
}

function kitchenViewportMargins(game) {
  const W = app.width || (typeof innerWidth !== 'undefined' ? innerWidth : 1280);
  const H = app.height || (typeof innerHeight !== 'undefined' ? innerHeight : 800);
  const topRect = game.hudEl?.querySelector?.('.gtop')?.getBoundingClientRect?.();
  const topBar = topRect?.height > 4 ? topRect.bottom : (H <= 460 ? 48 : 54);
  const ordRect = game.orderBar?.getBoundingClientRect?.();
  const isNext = typeof document !== 'undefined' && document.documentElement?.dataset?.ui === 'next';
  const isCol = !game.isCamp && (game.orderBar
    ? (typeof getComputedStyle === 'function' && getComputedStyle(game.orderBar).flexDirection === 'column')
    : isNext);
  const service = game.tipEl?.getBoundingClientRect?.();
  let top = !game.isCamp && service?.height > 4 ? service.bottom + 5 : topBar + 4;
  let left = 12;
  if (game.isCamp) {
    const campRect = game.campHudEl?.getBoundingClientRect?.();
    left = Math.min(W * 0.24, (campRect?.width > 8 ? campRect.right : (W <= 700 ? 168 : 186)) + 6);
    if (ordRect?.height > 8) top = Math.max(top, Math.min(H * 0.24, ordRect.bottom + 4));
  } else if (isCol) {
    const ordRight = ordRect?.width > 8 ? ordRect.right : (W <= 700 ? 110 : 146);
    left = Math.max(12, Math.min(W * .23, ordRight + 4));
  } else if (ordRect?.height > 8) {
    top = Math.max(top, ordRect.bottom + 5);
  }
  const right = game.touchMode || game.level.mech.some(m => m === 'belt' || m === 'sink') ? 62 : 14;
  const bottom = game.touchMode && !game.isCamp ? Math.max(66, H * .145) : Math.max(50, H * .09);
  return { W, H, top, bottom, left, right };
}

function fitKitchenCamera(game) {
  if (!game?.camera) return;
  const { W, H, top, bottom, left, right } = kitchenViewportMargins(game);
  if (!W || !H) return;
  const points = kitchenFramePoints(game);
  const area = { top, bottom, left, right };
  let best = KR_PITCHES[1], bestDist = Infinity;
  for (const pitch of KR_PITCHES) {
    const d = fitStationCamera(game, points, { ...area, pitch });
    if (d < bestDist - 0.01) { bestDist = d; best = pitch; }
  }
  fitStationCamera(game, points, { ...area, pitch: best });
  game._camFit = {
    x: game.camera.position.x,
    y: game.camera.position.y,
    z: game.camera.position.z,
    width: W, height: H,
  };
}

// —— 场景构建 ——
export function buildKitchenScene(game) {
  const sc = game.scene, ST = game.style = bistroStyle(game.stage, { n: game.level.n });
  const env = game.env;
  const { rows, stageW, z0, z1 } = kitchenStageMetrics(game);
  buildShopStage(sc, {
    w: stageW, z0, z1, street: false,
    floor: '#f8e6ce', plank: '#fff3e2', trim: '#dfae84', skirt: '#b5835c', sky: '#fbf1e6',
  });
  roomLights(sc, { color: env.night ? 0xd8dcff : ST.light, ground: ST.ground, hemi: env.night ? 0.92 : 1.18, sun: env.night ? 1.85 : 2.5 });
  game.buildSurround(sc, env, ST);
  game.buildTiles();

  game.chefs = game.k.chefs.map((c, i) => {
    const ch = i === (game.partnerTickets ? 1 : 0)
      ? new Character(outfitToLook(game.outfit, { fabricThumb: S.dye?.dressPrints?.[game.outfit.dress]?.thumb }))
      : new Character(randomNpcLook(3));
    ch.root?.scale?.setScalar(1.05);
    if (ch.root) sc.add(ch.root);
    // 脚下的颜色圈：粉色 1P，蓝色 2P；带朝向指示小三角，单人模式下未操控的那位变淡
    const ring = torus(0.36, 0.04, glow(P_COLORS[i], P_COLORS[i], 0.6, 1.2), 0, 0.03, 0, { rx: Math.PI / 2, cast: false });
    const dirPip = cbox(0.11, 0.04, 0.16, glow('#fff3a8', P_COLORS[i], 0.85, 1.6), 0, 0.045, 0.42, { r: 0.02, cast: false });
    const arrow = cyl(0.0, 0.14, 0.22, glow(P_COLORS[i], P_COLORS[i], 0.7, 1.4), 0, 2.35, 0, { seg: 4, rx: Math.PI, cast: false });
    const hand = group(0, 0.9, 0.42);
    const spray = cyl(0.04, 0.3, 0.9, mat('#ffffff', { opacity: 0.55 }), 0, 0.85, 0.85, { seg: 10, rx: Math.PI / 2, cast: false });
    spray.visible = false;
    ch.root?.add(hand, spray);
    const mark = group(); mark.add(ring, dirPip, arrow); sc.add(mark);
    if (game.partnerTickets && !i) { ch.root.visible = false; mark.visible = false; }
    return { ch, ring, dirPip, arrow, hand, spray, mark, ringOn: ring.material, ringOff: mat(P_COLORS[i], { opacity: 0.35 }) };
  });
  const momoX = -stageW / 2 - 0.32, momoZ = wz(rows - 1.35);
  sc.add(
    box(0.76, 0.32, 0.82, '#edd3b2', momoX, -0.32, momoZ, { r: 0.1, cast: false }),
    cbox(0.84, 0.08, 0.9, '#c7966b', momoX, -0.05, momoZ, { r: 0.04, cast: false }),
  );
  game.momo = new Momo();
  game.momo.root?.position?.set(momoX, 0, momoZ);
  if (game.momo.root) sc.add(game.momo.root);

  game.quietMotion = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  game.guides = P_COLORS.map((color, i) => {
    const root = group(), tone = game.isCamp ? '#ffd76a' : color;
    const ring = torus(.49, .042, glow(tone, tone, .72, 1.45), 0, 0, 0, { rx: Math.PI / 2, cast: false });
    const arrow = cyl(0, .16, .28, glow(tone, tone, .9, 1.65), 0, 1.5, 0, { seg: 4, rx: Math.PI, cast: false });
    root.add(ring, arrow);
    if (!game.isCamp) {
      const tag = textPlane((i + 1) + 'P', { size: 36, height: .3, weight: 800, color: i ? '#104e77' : '#842843', bg: i ? '#bce7ff' : '#ffced6' });
      tag.rotation.x = -.82;
      tag.position.set(0, 1.92, -.05);
      root.add(tag);
    }
    root.visible = false;
    sc.add(root);
    return { root, ring, arrow };
  });
  game.guideBeacon = game.guides[0].root;

  // 推车（推车夜市）与推车道警示
  if (game.k.cart) {
    const row = game.level.cartRow;
    game.cartMesh = group(0, 0, wz(row + 0.5));
    game.cartMesh.add(box(1.1, 0.5, 0.8, '#c9965f', 0, 0.22, 0, { r: 0.06 }), cbox(1.14, 0.08, 0.84, '#8a5a3c', 0, 0.74, 0, { r: 0.02 }));
    for (const x of [-0.38, 0.38]) game.cartMesh.add(torus(0.16, 0.05, '#3a2a22', x, 0.18, 0.42));
    ['#ffd76a', '#f0544f', '#6fcf9f'].forEach((c, i) => game.cartMesh.add(sph(0.14, c, -0.3 + i * 0.3, 0.86, 0)));
    game.cartMesh.add(cyl(0.03, 0.03, 0.9, '#ffffff', 0, 0.74, 0, { seg: 6 }), cyl(0.05, 0.7, 0.3, '#ff8fb1', 0, 1.6, 0, { seg: 10 }));
    game.cartMesh.visible = false;
    game.cartWarn = cbox(KR_COLS * U, 0.03, U * 0.92, mat('#ff5a5a', { opacity: 0.4 }), 0, 0.03, wz(row + 0.5), { cast: false });
    game.cartWarn.visible = false;
    sc.add(game.cartMesh, game.cartWarn);
  }
  game.fitCamera = () => fitKitchenCamera(game);
  game.syncHudPills = () => wireAyceGadgetHud(game);
  fitKitchenCamera(game);
  wireAyceGadgetHud(game);
  if (typeof queueMicrotask === 'function') queueMicrotask(() => { fitKitchenCamera(game); wireAyceGadgetHud(game); });
}

const candyStage = SHOP_STAGE_TOOLS.bistro.find(tool => tool.key === 'candy').stage;

function candyLabel(game, stock, seconds) {
  if (game.partnerTickets) {
    if (game.partnerTickets.phase !== 'play') return '送糖 · 等主厨';
    if (game.toolLocked('candy')) return '送糖 · 第' + candyStage + '关解锁';
    if (!stock) return '等补糖';
    if (game._askingCandy) return '送糖 · 请求中';
    if (seconds) return `送糖 ${seconds}秒`;
    return `请主厨送糖 ×${stock}${game.touchMode ? '' : ' (C)'}`;
  }
  if (game.touchMode) return seconds ? `送糖 ${seconds}秒` : `送糖 ×${stock}`;
  return seconds ? `迎宾糖果 ×${stock} (${seconds}s)` : `迎宾糖果 ×${stock} (C)`;
}

function wireAyceGadgetHud(game) {
  if (!game || !game.k) return;
  const k = game.k;
  if (!game.shiftConveyorMode) {
    game.shiftConveyorMode = (modeId = null) => {
      if (!game.playing || !k.level.mech.includes('belt')) return { ok: false };
      const res = krLevel.evalConveyorShift?.(k, modeId || (k.aboutToFall ? 'reverse' : null));
      if (!res?.ok) return res;
      if (!res.salvaged) {
        const multTxt = res.speedMult > 1 ? `${res.speedMult}x (+15%小费)` : `${res.speedMult}x`;
        game.floatAt?.({ x: 0, y: 2.0, z: Z0 }, `${res.label} ${multTxt}`, 'gold');
      }
      wireAyceGadgetHud(game);
      return res;
    };
    game.triggerDishwasher = () => {
      if (!game.playing || game.isCamp) return { ok: false };
      const res = krLevel.triggerDishwasherPulse?.(k);
      if (!res?.ok) return res;
      for (const t of k.tiles || []) if (t.kind === 'plates' || t.kind === 'sink') game.syncTile?.(t);
      if (res.bonusScore > 0) {
        game.addScore?.(res.bonusScore);
        game.floatAt?.({ x: 0, y: 2.1, z: Z0 }, `${res.label} ×${res.cleanedCount} +${res.bonusScore}`, 'good');
      }
      wireAyceGadgetHud(game);
      return res;
    };
  }
  if (typeof document !== 'undefined' && game.hudEl && !game._hudIconsWired) {
    game._hudIconsWired = true;
    const quitIc = game.hudEl.querySelector('.gquit .gquit-ic');
    if (quitIc) quitIc.replaceChildren(...[svg('pause', 'i-svg')].filter(Boolean));
    const momoIc = game.hudEl.querySelector('.gmomo-skill > b');
    if (momoIc) momoIc.replaceChildren(...[svg('paw', 'i-svg')].filter(Boolean));
  }
  if (typeof document !== 'undefined' && game.gadgets && !game.conveyorBtn) {
    const mkBtn = (attr, val, cls, ic, txt, fn) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `kr-action-pill ${cls}`;
      btn.setAttribute(attr, val);
      setPillIconText(btn, ic, txt);
      btn.onclick = (e) => { e.stopPropagation(); fn(); };
      game.gadgets.appendChild(btn);
      return btn;
    };
    game.conveyorBtn = mkBtn('data-kr-conveyor', k.conveyorMode || 'normal', 'kr-conveyor-pill', 'reroll', '传送变速', () => game.shiftConveyorMode());
    if (game.conveyorBtn) game.conveyorBtn.hidden = !k.level?.mech?.includes('belt');
    game.dishwasherBtn = mkBtn('data-kr-dishwasher', 'ready', 'kr-dishwasher-pill', 'bubbles', '洗盘', () => game.triggerDishwasher());
    game.dishwasherBtn.title = '一键洗净最多 3 个脏盘，每只加 6 分。冷却 8 秒';
  }
  if (game.throwPillBtn) {
    const activeChef = k.chefs?.[k.active || 0] || k.chefs?.[0];
    const hold = activeChef?.hold || activeChef?.hand;
    const canThrow = Boolean(hold && (hold.t === 'ing' || hold.kind === 'ing' || typeof hold === 'string'));
    const ingName = canThrow ? (KR_INGREDIENTS[hold.id || hold]?.name || '食材') : '';
    const hits = Number(k.throwHits) || 0;
    const throwTxt = canThrow ? `抛投·${ingName} (R)` : `抛投 (R)${hits > 0 ? ` · 命中${hits}` : ''}`;
    setPillIconText(game.throwPillBtn, 'up', throwTxt);
    game.throwPillBtn.classList.toggle('ready', canThrow);
    game.throwPillBtn.hidden = !canThrow;
  }
  if (game.candyPillBtn) {
    const st = k.candyStock ?? 0, cd = Math.ceil(k.candyCd || 0);
    setPillIconText(game.candyPillBtn, 'candy', candyLabel(game, st, cd));
    game.candyPillBtn.disabled = game.toolLocked('candy') || !k.orders.length || st <= 0 || cd > 0 || !!game._askingCandy;
    game.candyPillBtn.classList.toggle('idle', !k.orders?.length);
    game.candyPillBtn.dataset.krCandyStock = String(st);
  }
  if (game.extinguishBadgeBtn) {
    const fireCount = Array.isArray(k.tiles) ? k.tiles.filter((t) => (Number(t.fire) || 0) > 0 || t.onFire).length : 0;
    const burntCount = Array.isArray(k.tiles) ? k.tiles.filter((t) => t.kind === 'stove' && t.item?.burnt).length : 0;
    const compostSec = Math.ceil(Number(k.compostBuffTimer) || 0);
    const extIcon = fireCount > 0 ? 'flame' : 'recycle';
    const extTxt = fireCount > 0
      ? `灭火抢险 (${fireCount}处着火!)`
      : compostSec > 0
        ? `灶台提速 ×${(Number(k.stoveSpeedMult) || 1.12).toFixed(2)} (${compostSec}s)`
        : burntCount > 0 ? `糊锅待再生 (${burntCount}口)` : '灭火抢险';
    setPillIconText(game.extinguishBadgeBtn, extIcon, game.touchMode && fireCount ? '灭火' : extTxt);
    game.extinguishBadgeBtn.classList.toggle('alert', fireCount > 0 || burntCount > 0);
    game.extinguishBadgeBtn.classList.toggle('urgent', fireCount > 0);
    game.extinguishBadgeBtn.dataset.krOnFire = fireCount > 0 ? '1' : '0';
    game.extinguishBadgeBtn.hidden = !(fireCount > 0 || burntCount > 0 || compostSec > 0);
  }
  if (game.conveyorBtn) {
    const modeObj = krLevel.conveyorModes?.[k.conveyorMode || 'normal'] || krLevel.conveyorModes?.normal;
    const modeId = modeObj?.id || 'normal';
    const mult = Number(k.conveyorSpeedMult ?? modeObj?.speedMult ?? 1);
    const suffix = modeId === 'turbo' ? ' (+15%小费)' : modeId === 'reverse' ? ' (逆向救援)' : '';
    const cleanMode = String(modeObj?.label || '常速传送').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '');
    const modeLabel = `${cleanMode} ${mult.toFixed(1)}x${suffix}`;
    if (game.conveyorBtn.getAttribute('data-kr-conveyor') !== modeId) game.conveyorBtn.setAttribute('data-kr-conveyor', modeId);
    const title = k.aboutToFall ? '食材快落进回收桶了，点此换向抢救' : modeLabel + ' · 点按切换常速、加速、逆向。B 键单独换向';
    if (game.conveyorBtn.title !== title) game.conveyorBtn.title = title;
    const label = modeId === 'turbo' ? '加速' : modeId === 'reverse' ? '逆向' : '常速';
    game.conveyorBtn.classList.toggle('ready', !!k.aboutToFall);
    setPillIconText(game.conveyorBtn, modeId === 'turbo' ? 'bolt' : 'reroll', k.aboutToFall ? '抢救' : label);
  }
  if (game.dishwasherBtn) {
    const cd = Math.ceil(Number(k.dishwasherCooldown) || 0);
    const dirtyCount = Array.isArray(k.tiles)
      ? k.tiles.reduce((acc, t) => acc + ((t.kind === 'plates' || t.kind === 'sink') ? (Number(t.dirty) || 0) : 0), 0)
      : (Number(k.dirtyPlates) || 0);
    const stateStr = cd > 0 ? String(cd) : 'ready';
    const labelStr = cd > 0 ? '洗盘' + cd + 's' : '洗盘' + Math.min(3, dirtyCount);
    if (game.dishwasherBtn.getAttribute('data-kr-dishwasher') !== stateStr) game.dishwasherBtn.setAttribute('data-kr-dishwasher', stateStr);
    setPillIconText(game.dishwasherBtn, 'bubbles', labelStr);
    game.dishwasherBtn.disabled = cd > 0 || !dirtyCount;
    game.dishwasherBtn.hidden = game.isCamp || !(cd > 0 || dirtyCount > 0);
  }
}

export function buildKitchenSurround(game, sc, env) {
  const { stageW, D, z0, z1 } = kitchenStageMetrics(game);
  if (env.surround === 'sea') {
    game.sea = cbox(stageW + 1.25, 0.05, D + 1.25, mat('#74c2f0', { opacity: 0.78 }), 0, -0.74, Z0, { r: 0.24, cast: false });
    sc.add(game.sea);
    for (const [x, z] of [[-stageW / 2 - 0.16, z0 + 0.14], [stageW / 2 + 0.16, z0 + 0.14], [-stageW / 2 - 0.16, z1 - 0.14], [stageW / 2 + 0.16, z1 - 0.14]]) {
      sc.add(cyl(0.14, 0.16, 0.62, '#8a6a45', x, -0.68, z, { seg: 10, cast: false }));
    }
    for (const x of [-stageW / 2 + 0.85, stageW / 2 - 0.85]) {
      sc.add(torus(0.22, 0.055, '#ffffff', x, 0.06, z0 + 0.04, { rx: Math.PI / 2, cast: false }));
    }
  } else if (env.surround === 'snow') {
    for (let i = 0; i < 7; i++) {
      const m = sph(0.28 + (i % 3) * 0.08, '#ffffff', -stageW / 2 + 1.1 + i * ((stageW - 2.2) / 6), -0.68, z0 - 0.16 + (i % 2) * 0.1, { cast: false });
      m.scale.y = 0.42;
      sc.add(m);
    }
    for (const sx of [-1, 1]) {
      const px = sx * (stageW / 2 + 0.24), pz = z0 + 0.22;
      sc.add(
        cyl(0.1, 0.12, 0.55, '#8a6a45', px, -0.1, pz, { seg: 8 }),
        cyl(0.0, 0.52, 0.88, '#7cc5a0', px, 0.38, pz, { seg: 9 }),
        cyl(0.0, 0.38, 0.68, '#9fdcbc', px, 0.96, pz, { seg: 9 }),
        sph(0.11, '#ffffff', px, 1.66, pz, { cast: false }),
      );
    }
  }
  if (env.night) {
    const cols = ['#ffd76a', '#ff8fb1', '#7fd0f0', '#b18cff'];
    const span = stageW - 0.8, bz = z0 + 0.06;
    for (const sx of [-1, 1]) sc.add(cyl(0.05, 0.06, 2.08, '#6e4b32', sx * (span / 2), 0, bz, { seg: 8 }));
    for (let i = 0; i < 12; i++) {
      const u = i / 11;
      sc.add(sph(0.085, glow(cols[i % 4], cols[i % 4], 0.85, 2), -span / 2 + u * span, 2.04 - Math.sin(u * Math.PI) * 0.24, bz, { cast: false }));
    }
  }
}

export function kitchenFloorColor(game, t) {
  const ST = game.style, f = game.env.floor, c = t.c, r = t.r;
  const n = ((c * 73856093) ^ (r * 19349663)) >>> 0;
  if (f === 'check') return (c + r) % 2 ? ST.floorB : ST.floorA;
  if (f === 'stripe') return c % 2 ? ST.floorA : shade(ST.floorB, 0.04);
  if (f === 'plank') return shade(r % 2 ? ST.floorA : ST.floorB, ((n % 5) - 2) * 0.012);
  if (f === 'stone') return shade(ST.floorB, ((n % 7) - 3) * 0.018);
  if (f === 'tile') return (c + r) % 2 ? '#ffffff' : ST.floorB;
  if (f === 'brick') return shade((r + Math.floor(c / 2)) % 2 ? ST.floorA : ST.floorB, ((n % 3) - 1) * 0.015);
  if (f === 'grass') return shade('#a9dd8f', ((n % 5) - 2) * 0.02);
  if (f === 'carpet') return c === 0 || r === 0 || c === KR_COLS - 1 || r === KR_ROWS - 1 ? ST.floorA : (c + r) % 2 ? '#b8323f' : '#c43e4b';
  return ST.floorA;
}

export function buildKitchenTiles(game) {
  if (game.tileRoot) { game.scene.remove(game.tileRoot); disposeSceneResources(game.tileRoot); }
  game.itemViews.forEach((v, key) => { if (typeof key === 'number' && v?.mesh) { v.mesh.parent?.remove(v.mesh); disposeSceneResources(v.mesh); } });
  for (const key of [...game.itemViews.keys()]) if (typeof key === 'number') game.itemViews.delete(key);
  game.bars.clear(); game.potBadges?.clear(); game.flames.clear();
  const ST = game.style, k = game.k;
  const root = game.tileRoot = group();
  game.halves = [group(), group(), group()];   // 左半 / 中线 / 右半（漂流甲板会左右漂开）
  root.add(...game.halves);
  game.anchors = [];
  game.propTicks = [];
  game.waterMeshes = [];
  game.gangMeshes = [];
  game.beltTex = game.beltTex || game.makeBeltTexture();
  const props = KR_PROPS[game.level.n] || KR_PROPS[1];
  let propN = 0, boardSigned = false, plateSigned = false, sinkSigned = false;
  k.tiles.forEach((t, i) => {
    const half = !k.drift ? game.halves[0] : t.c < 6 ? game.halves[0] : t.c > 6 ? game.halves[2] : game.halves[1];
    const g = group(wx(t.c + 0.5), 0, wz(t.r + 0.5));
    half.add(g);
    const S1 = U * 0.98;
    const counter = (body = ST.top, top = ST.counter) => g.add(box(S1, 0.9, S1, body, 0, 0, 0, { r: 0.06 }), cbox(S1 + 0.04, 0.1, S1 + 0.04, top, 0, 0.93, 0, { r: 0.04 }));
    const zoneSkirt = (col) => g.add(cbox(S1 + 0.08, 0.05, S1 + 0.08, col, 0, 0.025, 0, { r: 0.04, cast: false }));
    switch (t.kind) {
      case 'floor': case 'ice':
        g.add(cbox(U * 0.995, 0.06, U * 0.995, t.kind === 'ice' ? mat('#cfeeff', { rough: 0.15 }) : game.floorColor(t), 0, 0.05, 0, { r: 0.015, cast: false }));
        if (game.env.floor === 'grass' && (t.c * 7 + t.r * 3) % 9 === 0) g.add(sph(0.06, '#ffffff', 0.25, 0.06, 0.2, { cast: false }), sph(0.05, '#ffd76a', -0.2, 0.06, -0.25, { cast: false }));
        break;
      case 'gang': {
        const plank = group(); plank.add(cbox(U * 0.9, 0.06, U * 0.98, '#c9965f', 0, 0.055, 0, { r: 0.02, cast: false }));
        for (const s of [-1, 1]) plank.add(cbox(0.06, 0.1, U * 0.98, '#8a6a55', s * U * 0.44, 0.085, 0, { r: 0.02, cast: false }));
        g.add(cbox(U * 0.99, 0.03, U * 0.99, mat('#5fb4ec', { opacity: 0.88 }), 0, 0.032, 0, { r: 0.015, cast: false }), plank);
        game.gangMeshes.push(plank);
        break;
      }
      case 'water': {
        const w = cbox(U * 0.99, 0.03, U * 0.99, mat('#5fb4ec', { opacity: 0.88 }), 0, 0.032, 0, { r: 0.015, cast: false });
        g.add(w); game.waterMeshes.push(w);
        break;
      }
      case 'deco': {
        g.add(cbox(U * 0.995, 0.06, U * 0.995, game.floorColor(t), 0, 0.05, 0, { r: 0.015, cast: false }));
        const id = props[propN++ % props.length], m = KITCHEN_PROP_BUILD[id]?.();
        if (m) { m.scale.setScalar(0.92); m.rotation.y = t.r === 0 ? 0 : t.r === KR_ROWS - 1 ? Math.PI : t.c === 0 ? Math.PI / 2 : t.c === KR_COLS - 1 ? -Math.PI / 2 : 0; m.userData.krProp = id; g.add(m); if (m.userData.tick) game.propTicks.push(m.userData.tick); }
        break;
      }
      case 'crate': {
        zoneSkirt('#8ad4a4');
        const ing = KR_INGREDIENTS[t.ing];
        g.add(box(S1, 0.9, S1, ST.crate, 0, 0, 0, { r: 0.06 }), cbox(S1 * 0.86, 0.08, S1 * 0.86, ing.color, 0, 0.92, 0, { r: 0.03 }));
        for (const y of [0.3, 0.6]) g.add(cbox(S1 + 0.02, 0.05, S1 + 0.02, shade(ST.crate, -0.08), 0, y, 0, { r: 0.01, cast: false }));
        const food = itemMesh({ t: 'ing', id: t.ing });
        food.position.y = 0.98;
        food.scale.setScalar(1.48);
        food.userData.krCrateFood = t.ing;
        g.add(food);
        break;
      }
      case 'board':
        zoneSkirt('#ffd463');
        counter();
        g.add(
          cbox(S1 * 0.8, 0.06, S1 * 0.66, '#f1d7b0', 0, 1.0, 0, { r: 0.03 }),
          cbox(0.36, 0.03, 0.08, '#c9ccd8', 0.28, 1.05, 0.26, { r: 0.01, ry: 0.4 }),
          box(0.11, 0.13, 0.08, '#a66c46', -0.34, 0.98, -0.28, { r: 0.02 }),
          cyl(0.04, 0.04, 0.1, '#e85d56', -0.18, 0.98, -0.3, { seg: 8 })
        );
        if (!boardSigned) {
          boardSigned = true;
          const sign = textPlane('🔪切菜', { size: 38, color: '#a83e60', height: 0.25, bg: 'rgba(255,236,170,0.92)', weight: 700 });
          sign.position.set(0, 1.56, -0.18); sign.rotation.x = -0.82;
          g.add(sign);
        }
        break;
      case 'stove':
        zoneSkirt('#ff9478');
        g.add(box(S1, 0.9, S1, ST.stove, 0, 0, 0, { r: 0.06 }), cbox(S1 + 0.04, 0.1, S1 + 0.04, '#b9c2cc', 0, 0.93, 0, { r: 0.04 }));
        g.add(
          torus(0.3, 0.035, '#3c3f48', 0, 0.99, 0, { rx: Math.PI / 2, cast: false }),
          cbox(0.54, 0.02, 0.03, '#2d3138', 0, 1.0, 0, { cast: false }),
          cbox(0.54, 0.02, 0.03, '#2d3138', 0, 1.0, 0, { ry: Math.PI / 2, cast: false })
        );
        for (let k2 = 0; k2 < 2; k2++) g.add(cbox(0.08, 0.08, 0.04, '#ffd76a', -0.2 + k2 * 0.4, 0.55, S1 / 2 + 0.01, { r: 0.03, cast: false }));
        g.userData.burner = cyl(0.26, 0.28, 0.03, glow('#ff9a3c', '#ff5238', 0.6, 2), 0, 0.98, 0, { seg: 16, cast: false });
        g.userData.warnRing = torus(0.35, 0.022, STOVE_WARN_MATS.simmer, 0, 0.995, 0, { rx: Math.PI / 2, cast: false });
        g.userData.warnLamp = sph(0.052, STOVE_WARN_MATS.simmer, 0, 0.74, S1 / 2 + 0.02, { cast: false });
        g.userData.warnRing.visible = g.userData.warnLamp.visible = false;
        // 蒸汽从锅沿上方、偏后方升起，不盖住锅里的汤色（锅高约 0.34）
        g.userData.steam = group(0, TOP + 0.42, -0.12);
        g.userData.steamPuffs = [0, 1, 2].map(() => { const p = sph(0.085, STEAM_MATS.simmer, 0, 0, 0, { cast: false }); g.userData.steam.add(p); return p; });
        g.userData.steam.visible = false;
        g.add(g.userData.burner, g.userData.warnRing, g.userData.warnLamp, g.userData.steam);
        break;
      case 'plates':
        zoneSkirt('#f5cfa0');
        counter(ST.top, '#ffffff');
        g.add(cbox(S1 * 0.9, 0.03, S1 * 0.9, '#e9d7c8', 0, 0.99, 0, { r: 0.02, cast: false }));
        if (!plateSigned) {
          plateSigned = true;
          const sign = textPlane('🍽️盘架', { size: 38, color: '#863254', height: 0.25, bg: 'rgba(255,248,232,0.92)', weight: 700 });
          sign.position.set(0, 1.56, -0.18); sign.rotation.x = -0.82;
          g.add(sign);
        }
        break;
      case 'sink':
        zoneSkirt('#6fd8eb');
        counter('#e8f2f8', '#c9d3d8');
        g.add(
          cbox(S1 * 0.7, 0.06, S1 * 0.6, '#8fd8ec', 0, 0.96, 0.02, { r: 0.04, cast: false }),
          cyl(0.04, 0.04, 0.34, '#c9ccd8', 0, 0.96, -0.36, { seg: 8 }),
          cbox(0.04, 0.04, 0.2, '#c9ccd8', 0, 1.3, -0.28, { r: 0.01 }),
          cyl(0.045, 0.05, 0.13, '#ff9ebb', 0.32, 0.98, -0.3, { seg: 8 }),
          sph(0.05, '#ffffff', -0.14, 1.0, 0.06, { cast: false }),
          sph(0.04, '#e6f9ff', 0.12, 1.0, -0.04, { cast: false })
        );
        if (!sinkSigned) {
          sinkSigned = true;
          const sign = textPlane('🫧洗碗', { size: 38, color: '#1f5368', height: 0.25, bg: 'rgba(218,246,255,0.92)', weight: 700 });
          sign.position.set(0, 1.56, -0.18); sign.rotation.x = -0.82;
          g.add(sign);
        }
        break;
      case 'delivery': {
        serveWindow(game, g);
        zoneSkirt('#f2ba49');
        g.add(box(S1, 0.86, S1, ST.pass, 0, 0, 0, { r: 0.06 }), cbox(S1 + 0.04, 0.1, S1 + 0.04, ST.passTop, 0, 0.9, 0, { r: 0.04 }));
        g.add(
          cbox(S1 * 0.8, 0.03, S1 * 0.8, glow('#fff3a8', '#ffd24f', 0.5, 1.6), 0, 0.96, 0, { r: 0.03, cast: false }),
          cyl(0.08, 0.1, 0.06, '#ffd45e', 0.32, 0.95, 0.28, { seg: 10 }),
          sph(0.028, '#fff5cc', 0.32, 1.02, 0.28, { cast: false })
        );
        const sign = textPlane('🛎️出餐', { size: 44, color: '#ffffff', height: 0.3, bg: 'rgba(233,87,79,0.92)', weight: 700 });
        if (t.r === 0) { sign.position.set(0, 0.5, S1 / 2 + 0.03); sign.rotation.x = -0.35; } else { sign.position.set(0, 1.62, 0); sign.rotation.x = -0.85; }
        g.add(sign);
        break;
      }
      case 'trash':
        g.add(cyl(0.38, 0.32, 0.86, '#7b8794', 0, 0, 0, { seg: 14 }), cyl(0.4, 0.4, 0.06, '#5b6672', 0, 0.86, 0, { seg: 14 }), cbox(0.2, 0.06, 0.06, '#3c3f48', 0, 0.94, 0, { r: 0.02 }));
        break;
      case 'belt': {
        g.add(box(S1, t.crossing ? .07 : .86, S1, t.crossing ? '#5bcda8' : '#5b4252', 0, 0, 0, { r: 0.06 }));
        if (t.crossing) {
          for (const x of [-.4, .4]) g.add(cbox(.14, .04, S1, '#8ff0c7', x * S1, .1, 0, { r: .02, cast: false }));
        }
        const p = new THREE.Mesh(new THREE.PlaneGeometry(S1 * 0.92, S1 * 0.92), new THREE.MeshStandardMaterial({ map: game.beltTex, roughness: 0.8 }));
        p.rotation.x = -Math.PI / 2;
        p.rotation.z = t.dir[0] > 0 ? -Math.PI / 2 : t.dir[0] < 0 ? Math.PI / 2 : t.dir[1] > 0 ? Math.PI : 0;
        p.position.y = t.crossing ? .08 : .875; p.receiveShadow = true; g.add(p);
        g.userData.beltMesh = p;
        break;
      }
      default:
        counter();
    }
    const isFloor = t.kind === 'floor' || t.kind === 'ice' || t.kind === 'gang' || t.crossing;
    const top = isFloor ? 0.08 : t.kind === 'belt' ? 0.88 : t.kind === 'trash' ? 0.9 : TOP;
    const anchor = group(0, top, 0); g.add(anchor);
    game.anchors[i] = { g, anchor };
  });
  dressKitchen(game, U, app.quality === 'low');
  game.scene.add(root);
  // 面前格子的高亮框（1P 粉 / 2P 蓝）
  game.focusMarks = game.focusMarks || P_COLORS.map((c) => {
    const m = group();
    for (const [x, z, w, d] of [[0, -0.5, 1, 0.08], [0, 0.5, 1, 0.08], [-0.5, 0, 0.08, 1], [0.5, 0, 0.08, 1]]) m.add(cbox(w * U, 0.04, d * U, glow(c, c, 0.8, 1.6), x * U, 0, z * U, { cast: false }));
    m.visible = false; game.scene.add(m); return m;
  });
}

export function createBeltTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#3c3f48'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = '#ffd76a'; x.lineWidth = 7; x.lineCap = 'round';
  for (const y of [12, 44]) { x.beginPath(); x.moveTo(14, y + 12); x.lineTo(32, y - 4); x.lineTo(50, y + 12); x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// —— 3D 状态与镜头同步 ——
function placeKitchenGuide(g, i, target, overlap = false) {
  const { root, ring, arrow } = g.guides[i];
  root.visible = !!target && g.playing;
  if (!root.visible) return;
  const { c, r, tile } = target;
  const half = g.k.drift ? (c < 6 ? g.halfX[0] : c > 6 ? g.halfX[1] : 0) : 0;
  const x = overlap ? (i ? .27 : -.27) : 0;
  root.position.set(wx(c + .5) + half + x, 0, wz(r + .5));
  const wave = g.quietMotion ? 0 : Math.sin(g.animT * 5);
  const scale = (overlap ? .68 : 1) + wave * .055;
  ring.scale.set(scale, scale, 1);
  ring.position.y = !tile || ['ice', 'floor', 'gang'].includes(tile.kind) ? .05 : tile.kind === 'belt' ? .94 : 1.01;
  arrow.position.y = 1.6 + wave * .07;
}

export function syncKitchenGuideBeacon(game) {
  if (!game.guides) return;
  if (!game.isCamp) {
    const tasks = game.service?.tasks;
    const overlap = game.coop && tasks?.[0]?.tile && tasks[0].tile === tasks[1]?.tile;
    for (const i of [0, 1]) {
      const local = game.coop || i === game.k.active;
      placeKitchenGuide(game, i, local && tasks?.[i], overlap);
    }
    return;
  }
  const gt = game.playing && krGuideTarget(game.k);
  placeKitchenGuide(game, 0, gt);
  if (!gt) return;
  const label = game.guideLabel(gt.label);
  if (game._guideLabelText !== label) {
    game._guideLabelText = label;
    releaseKitchenMesh(game.guideLabelMesh);
    game.guideLabelMesh = textPlane(label, { size: 36, color: '#a83e60', height: .3, bg: 'rgba(255,224,112,0.95)', weight: 700 });
    game.guideLabelMesh.rotation.x = -.82;
    game.guideBeacon.add(game.guideLabelMesh);
  }
  game.guideLabelMesh.position.set(0, 2.15 + (game.quietMotion ? 0 : Math.sin(game.animT * 7) * .08), -.15);
}

export function updateKitchenDynamicCamera(game, dt) {
  wireAyceGadgetHud(game);
  if (!game.camera || !game.k?.chefs?.length) return;
  if (!game._camFit || game._camFit.width !== app.width || game._camFit.height !== app.height) fitKitchenCamera(game);
  const fit = game._camFit;
  if (!fit) return;
  game.camFocus.shake = Math.max(0, game.camFocus.shake - dt * 4);
  const sh = !game.quietMotion && game.camFocus.shake > 0 ? Math.sin(game.animT * 52) * 0.055 * game.camFocus.shake : 0;
  game.camera.position.set(fit.x + sh, fit.y, fit.z + sh * 0.5);
  game.camera.updateMatrixWorld();
}

function chefMotionAndLabel(game, k, c, i) {
  const spd = Math.max(Math.hypot(c.vx, c.vz), c.moving ? KR.speed * 0.92 : 0);
  const moveR = Math.min(1.35, spd / KR.speed), mr = Math.min(1, moveR);
  const isAiBot = !game.coop && i !== k.active && k.aiPartnerEnabled !== false;
  const ftKind = isAiBot && c.act ? facingTile(k, c)?.kind : '';
  const label = c.hold ? itemLabel(c.hold) : (isAiBot && c.act ? (ftKind === 'board' ? '切菜中…' : '洗碗中…') : (isAiBot && c.moving ? '备菜中…' : '空手'));
  const prefix = game.coop || game.net ? (i ? '2P' : '1P') : i === k.active ? '▶' : '🤖副厨';
  // 手里有东西（或 AI 正在干活）才显示；空着手不占底边
  const showHandBadge = !!c.hold || (isAiBot && (!!c.moving || !!c.act));
  return { moveR, mr, text: `${prefix} ${label}`, showHandBadge };
}

function releaseKitchenMesh(mesh) {
  if (!mesh) return;
  mesh.parent?.remove(mesh);
  disposeSceneResources(mesh);
}

export function setKitchenItem(game, key, parent, it, extra = '', hint) {
  const sig = sigOf(it, hint) + extra;
  const v = game.itemViews.get(key);
  if (v && v.sig === sig && v.parent === parent) return v.mesh;
  releaseKitchenMesh(v?.mesh);
  const mesh = it ? itemMesh(it, hint) : null;
  if (mesh) parent.add(mesh);
  game.itemViews.set(key, { sig, mesh, parent });
  return mesh;
}

export function setKitchenStacks(game, i, anchor, t) {
  const sig = `${t.clean}|${t.dirty}`, v = game.itemViews.get(i);
  if (v && v.sig === sig) return;
  releaseKitchenMesh(v?.mesh);
  const g = group();
  if (t.clean) { const m = stackMesh(t.clean, false); m.position.x = t.kind === 'sink' ? 0.26 : -0.14; g.add(m); }
  if (t.dirty) { const m = stackMesh(t.dirty, true); m.position.x = t.kind === 'sink' ? -0.2 : 0.18; g.add(m); }
  anchor.add(g);
  game.itemViews.set(i, { sig, mesh: g, parent: anchor });
}

export function setKitchenBar(game, i, anchor, show, frac, color) {
  let b = game.bars.get(i);
  if (!show) { if (b) b.g.visible = false; return; }
  if (!b) {
    const g = group(0, 0.9, 0.2), fill = cbox(0.7, 0.07, 0.06, glow(color, color, 0.9, 1.4), 0, 0, 0.01, { cast: false });
    g.add(cbox(0.76, 0.12, 0.05, '#3c3f48', 0, 0, 0, { r: 0.03, cast: false }), fill);
    g.rotation.x = -0.85; anchor.add(g);
    b = { g, fill, color }; game.bars.set(i, b);
  }
  if (b.color !== color) { b.fill.material = glow(color, color, 0.9, 1.4); b.color = color; }
  b.g.visible = true;
  const f = Math.max(0.02, Math.min(1, frac));
  b.fill.scale.x = f; b.fill.position.x = -0.35 * (1 - f);
}

export function setKitchenPotBadge(game, i, anchor, pot) {
  let label = '', bg = 'rgba(42,35,44,0.86)', col = '#ffffff';
  if (pot?.t === 'pot') {
    if (pot.burnt) { label = '💥糊了·倒垃圾桶'; bg = 'rgba(214,56,56,0.94)'; }
    else if (pot.done) { label = '✅熟了·拿盘盛出'; bg = 'rgba(46,164,90,0.94)'; }
    else if (pot.items.length > 0) {
      const first = pot.items[0], ic = KR_INGREDIENTS[first]?.icon || '🍅';
      const need = Math.max(0.01, cookNeed(game.k, pot));
      const flip = krLevel.cookingMethods?.pan_flip?.(pot.prog / need);
      if (first === 'rice') { label = flip?.golden ? '✨黄金火候·煮饭中' : '🍚煮饭中…'; bg = 'rgba(220,142,46,0.92)'; }
      else if (pot.items.length < 3) { label = `${ic}${pot.items.length}/3 再放${3 - pot.items.length}份`; bg = 'rgba(218,124,38,0.92)'; }
      else { label = flip?.golden ? `✨${ic}黄金火候·熬汤中` : `🔥${ic}3/3 熬汤中`; bg = 'rgba(232,93,56,0.94)'; }
    } else if (game.isCamp || game.stage <= 3) { label = '🍲切3份同锅煮'; bg = 'rgba(255,245,248,0.94)'; col = '#863254'; }
  }
  const prev = game.potBadges.get(i);
  if (!label) { if (prev?.mesh) prev.mesh.visible = false; return; }
  const sig = `${label}|${bg}`;
  if (prev && prev.sig === sig && prev.parent === anchor) { prev.mesh.visible = true; return; }
  releaseKitchenMesh(prev?.mesh);
  const mesh = textPlane(label, { size: 36, color: col, height: 0.23, bg, weight: 700 });
  mesh.position.set(0, 1.18, -0.18); mesh.rotation.x = -0.82; anchor.add(mesh);
  game.potBadges.set(i, { sig, mesh, parent: anchor });
}

export function setKitchenFlame(game, i, anchor, level) {
  let f = game.flames.get(i);
  if (level <= 0) { if (f) f.visible = false; return; }
  if (!f) {
    f = group(0, 0.05, 0);
    for (const [x, z, s] of [[0, 0, 1], [-0.2, 0.1, 0.7], [0.2, -0.08, 0.8]]) f.add(cyl(0.0, 0.18 * s, 0.6 * s, glow('#ffb347', '#ff6a2a', 0.9, 2.2), x, 0, z, { seg: 7, cast: false }));
    anchor.add(f); game.flames.set(i, f);
  }
  f.visible = true;
  const s = 0.7 + level * 0.4 + Math.sin(game.animT * 18 + i) * 0.08;
  f.scale.set(s, s * (1 + Math.sin(game.animT * 23 + i) * 0.1), s);
}

export function syncKitchenScene(game, dt) {
  syncServeWindow(game);
  const k = game.k;
  // 漂流甲板：两半甲板左右漂开，跳板沉下去
  const apart = !!k.drift?.apart;
  const target = apart ? 0.32 : 0;
  game.halfX[0] += ((-target) - game.halfX[0]) * Math.min(1, dt * 4);
  game.halfX[1] += (target - game.halfX[1]) * Math.min(1, dt * 4);
  if (k.drift) { game.halves[0].position.x = game.halfX[0]; game.halves[2].position.x = game.halfX[1]; }
  for (const p of game.gangMeshes) {
    p.position.y += ((apart ? -0.08 : 0) - p.position.y) * Math.min(1, dt * 6);
    p.visible = p.position.y > -0.055;
  }
  for (const w of game.waterMeshes) w.position.y = 0.032 + Math.sin(game.animT * 2 + w.id) * 0.006;
  if (game.sea) game.sea.position.y = -0.74 + Math.sin(game.animT * 1.4) * 0.012;
  const driftWarn = k.drift && !apart && k.drift.warned;
  const plankMat = mat(driftWarn && Math.floor(game.animT * 6) % 2 ? '#ff9a7a' : '#c9965f');
  for (const p of game.gangMeshes) if (p.children[0].material !== plankMat) p.children[0].material = plankMat;

  k.tiles.forEach((t, i) => {
    const a = game.anchors[i]; if (!a) return;
    if (t.kind === 'plates' || t.kind === 'sink') game.setStacks(i, a.anchor, t);
    else if (t.kind !== 'crate') {
      const cutting = t.kind === 'board' && t.item?.t === 'ing' && !t.item.chopped && t.prog > 0;
      game.setItem(i, a.anchor, t.item, '', cutting ? { cut: cutStep(t.prog / KR.chop) } : undefined);
    }
    let show = false, frac = 0, color = '#6fcf6a';
    if (t.kind === 'board' && t.prog > 0) { show = true; frac = t.prog / (t.item?.t === 'plate' ? KR.garnish : KR.chop); }
    else if (t.kind === 'sink' && t.prog > 0) { show = true; frac = t.prog / KR.wash; color = '#7fc4f5'; }
    else if (t.kind === 'stove' && t.item?.t === 'pot' && t.item.items.length && !t.item.burnt) {
      const pot = t.item, need = cookNeed(k, pot);
      show = true;
      if (!pot.done) {
        frac = pot.prog / need;
        color = pot.items[0] !== 'rice' && pot.items.length < 3 ? '#f5b841' : '#6fcf6a';
      } else { const lim = overLimit(k); frac = 1 - pot.over / lim; color = pot.over > lim * 0.4 && Math.floor(game.animT * 6) % 2 ? '#ff5a5a' : '#ffd76a'; }
    }
    game.setBar(i, a.anchor, show, frac, color);
    if (t.kind === 'stove') {
      game.setPotBadge(i, a.anchor, t.item);
      const pot = t.item?.t === 'pot' ? t.item : null, hasFood = !!(pot && pot.items.length);
      const cookR = hasFood && !pot.done ? Math.min(1, pot.prog / Math.max(0.01, cookNeed(k, pot))) : (pot?.done ? 1 : 0);
      const overR = hasFood && pot.done && !pot.burnt ? Math.min(1, pot.over / Math.max(0.01, overLimit(k))) : 0;
      const ud = a.g.userData, potView = game.itemViews.get(i)?.mesh;
      if (ud.burner) {
        ud.burner.visible = hasFood && !pot.burnt;
        const bp = 1 + Math.sin(game.animT * (pot?.done ? 14 : 8) + i) * 0.05;
        ud.burner.scale.set(bp, 1, bp);
      }
      if (ud.warnRing && ud.warnLamp) {
        const showWarn = hasFood && (pot.done || pot.burnt || cookR > 0.55);
        ud.warnRing.visible = ud.warnLamp.visible = showWarn;
        if (showWarn) {
          const wMat = pot.burnt || overR >= 0.68 ? STOVE_WARN_MATS.danger : overR >= 0.32 ? STOVE_WARN_MATS.caution : pot.done ? STOVE_WARN_MATS.ready : STOVE_WARN_MATS.simmer;
          if (ud.warnRing.material !== wMat) ud.warnRing.material = ud.warnLamp.material = wMat;
          const urgent = pot.burnt || overR >= 0.68, ws = 1 + Math.sin(game.animT * (urgent ? 22 : overR >= 0.32 ? 12 : 6) + i) * (urgent ? 0.13 : overR >= 0.32 ? 0.08 : 0.04);
          ud.warnRing.scale.set(ws, ws, 1); ud.warnLamp.scale.setScalar(ws);
        }
      }
      if (ud.steam) {
        const showSteam = hasFood && (pot.burnt || pot.done || cookR > 0.15);
        ud.steam.visible = showSteam;
        if (showSteam) {
          const sMat = pot.burnt ? STEAM_MATS.smoke : overR >= 0.38 ? STEAM_MATS.warn : pot.done ? STEAM_MATS.ready : STEAM_MATS.simmer;
          const sSpd = pot.burnt ? 1.35 : pot.done ? 0.95 + overR * 0.85 : 0.55 + cookR * 0.45;
          ud.steamPuffs.forEach((p, idx) => {
            const u = (game.animT * sSpd + idx * 0.33 + i * 0.17) % 1;
            p.position.set(Math.sin(game.animT * 4.5 + idx * 2.1 + i) * (0.04 + u * 0.09), u * 0.56, Math.cos(game.animT * 3.8 + idx * 1.9 + i) * (0.03 + u * 0.06));
            p.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * (pot.burnt ? 1.2 : 0.6 + cookR * 0.38 + overR * 0.42)));
            if (p.material !== sMat) p.material = sMat;
          });
        }
      }
      if (potView) {
        const jg = hasFood && !pot.burnt && (pot.done || cookR > 0.35) ? (pot.done ? 0.02 + overR * 0.05 : cookR * 0.016) : 0, jf = pot?.done ? 14 + overR * 14 : 10;
        potView.position.y = jg ? Math.abs(Math.sin(game.animT * jf + i)) * jg * 0.65 : 0;
        potView.rotation.z = jg ? Math.sin(game.animT * (jf + 2) + i) * jg : 0;
        potView.rotation.x = jg ? Math.cos(game.animT * (jf - 1) + i) * jg * 0.6 : 0;
      }
    }
    game.setFlame(i, a.anchor, t.fire || (t.onFire ? 1 : 0));
  });
  // 厨师：双厨移动前倾与转向侧倾、切菜/翻炒律动、端盘防洒弹性与搭档默契微跳
  const duoNear = !game.partnerTickets && k.chefs.length > 1 && Math.hypot(k.chefs[0].x - k.chefs[1].x, k.chefs[0].z - k.chefs[1].z) < 1.65;
  k.chefs.forEach((c, i) => {
    if (game.partnerTickets && !i) { game.handEls[i].hidden = true; return; }
    const view = game.chefs[i], root = view.ch.root;
    if (!root) return;
    const half = k.drift && c.x < 6 ? game.halfX[0] : k.drift && c.x > 7 ? game.halfX[1] : 0;
    const { moveR, mr, text, showHandBadge } = chefMotionAndLabel(game, k, c, i);
    view.ch.targetMove = mr;
    const targetYaw = Math.atan2(c.fx, c.fz), yawDiff = Math.atan2(Math.sin(targetYaw - root.rotation.y), Math.cos(targetYaw - root.rotation.y));
    root.rotation.y = c.stun > 0 ? root.rotation.y + dt * 14 : angleLerp(root.rotation.y, targetYaw, Math.min(1, dt * 14));
    const ftNow = facingTile(k, c);
    const stationedAssist = !game.coop && k.active !== i && game.stationedSet.has(i) && (
      (ftNow?.kind === 'board' && ((ftNow.item?.t === 'ing' && !ftNow.item.chopped) || (ftNow.item?.t === 'plate' && !ftNow.item.dirty && ftNow.item.items.length > 0 && !ftNow.item.garnished))) ||
      (ftNow?.kind === 'sink' && ftNow.dirty > 0)
    );
    const stovePot = ftNow?.kind === 'stove' && ftNow.item?.t === 'pot' && ftNow.item.items.length > 0 && !ftNow.item.burnt ? ftNow.item : null;
    const stirFrying = !!stovePot && !c.hold && moveR < 0.25 && (c.act || !stovePot.done || stovePot.over > 0);
    const working = ((c.act || stationedAssist) && !!ftNow && !c.hold) || stirFrying;
    view.ch.setPose?.(c.stun > 0 ? 'sad' : c.hold ? 'carry' : working ? 'work' : game.state === 'over' ? 'cheer' : 'idle');
    const ph = game.animT * 13.5 + i * 1.65;
    let bobY = 0, pitch = 0, roll = 0, stretch = 1;
    if (c.stun > 0) { pitch = -0.14; roll = Math.sin(game.animT * 18) * 0.12; }
    else if (working && ftNow?.kind === 'board') {
      const w = Math.sin(game.animT * 22 + i * 1.2);
      bobY = Math.abs(w) * 0.036; pitch = 0.12 + Math.max(0, w) * 0.095; roll = Math.cos(game.animT * 11 + i) * 0.048; stretch = 1 + w * 0.028;
    } else if (stirFrying) {
      const w = Math.sin(game.animT * 15 + i);
      bobY = Math.abs(w) * 0.032; pitch = 0.075 - w * 0.06; roll = Math.cos(game.animT * 7.5 + i) * 0.052; stretch = 1 + w * 0.022;
    } else if (working && ftNow?.kind === 'sink') {
      const w = Math.sin(game.animT * 14 + i);
      bobY = Math.abs(w) * 0.026; pitch = 0.095 + w * 0.035; roll = Math.cos(game.animT * 14 + i) * 0.062; stretch = 1 + w * 0.018;
    } else if (moveR > 0.04) {
      const boost = c.dash > 0 ? 1.35 : 1;
      bobY = Math.abs(Math.sin(ph)) * 0.056 * mr * boost; pitch = (c.hold?.t === 'plate' ? 0.045 : 0.095) * moveR * boost;
      roll = Math.max(-0.16, Math.min(0.16, -yawDiff * 0.18)) + Math.sin(ph) * 0.036 * mr; stretch = 1 + Math.sin(ph * 2) * 0.024 * mr;
    } else {
      bobY = Math.sin(game.animT * 3.2 + i * 1.4) * 0.012 + (duoNear && game.playing ? Math.abs(Math.sin(game.animT * 6.5 + i)) * 0.022 : 0);
      pitch = c.hold?.t === 'plate' ? -0.025 : 0; roll = duoNear && game.playing ? Math.sin(game.animT * 6.5 + i) * 0.028 : 0; stretch = 1 + Math.sin(game.animT * 3.2 + i) * 0.01;
    }
    root.position.set(wx(c.x) + half, Math.max(0, bobY), wz(c.z));
    const tl = Math.min(1, dt * 12), invSc = 1.05 / Math.sqrt(stretch);
    root.rotation.x += (pitch - root.rotation.x) * tl; root.rotation.z += (roll - root.rotation.z) * tl; root.scale.set(invSc, 1.05 * stretch, invSc);
    game.setItem('hand' + i, view.hand, c.hold);
    if (c.hold) {
      const isPlate = c.hold.t === 'plate', isPot = c.hold.t === 'pot';
      view.hand.position.y = (isPlate ? 0.94 : isPot ? 0.88 : 0.91) + Math.abs(Math.sin(ph)) * 0.025 * mr + Math.sin(game.animT * 4.5 + i) * 0.012;
      view.hand.rotation.x = isPlate ? -root.rotation.x * 0.65 : isPot ? Math.sin(game.animT * 9 + i) * 0.04 : -root.rotation.x * 0.35;
      view.hand.rotation.z = isPlate ? Math.sin(game.animT * 5 + i) * 0.035 : Math.sin(ph) * 0.05 * mr;
    } else { view.hand.position.y = 0.9; view.hand.rotation.x = 0; view.hand.rotation.z = 0; }
    view.spray.visible = c.hold?.t === 'ext' && c.act;
    const controlled = game.coop || k.active === i;
    view.mark.position.set(root.position.x, 0, root.position.z);
    view.ring.material = controlled ? view.ringOn : view.ringOff;
    if (view.dirPip) {
      view.dirPip.visible = controlled;
      const ang = Math.atan2(c.fx, c.fz);
      view.dirPip.position.set(Math.sin(ang) * 0.41, 0.045, Math.cos(ang) * 0.41); view.dirPip.rotation.y = ang;
    }
    view.arrow.visible = !game.coop && controlled; view.arrow.position.y = 2.35 + Math.sin(game.animT * 4) * 0.08;
    const f = game.focusMarks[i], ft = controlled && game.playing ? ftNow : null;
    f.visible = !!ft;
    if (ft) f.position.set(wx(ft.c + 0.5) + (k.drift ? (ft.c < 6 ? game.halfX[0] : ft.c > 6 ? game.halfX[1] : 0) : 0), (ft.kind === 'floor' || ft.kind === 'ice' || ft.kind === 'gang') ? 0.09 : (ft.kind === 'belt' ? 0.9 : 1.0) + 0.01, wz(ft.r + 0.5));
    const el = game.handEls[i];
    if (el._t !== text) { el._t = text; el.textContent = text; }
    setProperty(el, 'hidden', !showHandBadge);
  });
  game.syncButtons(); game.syncGuideBeacon();
  if (game.cartMesh) {
    const cart = k.cart;
    game.cartMesh.visible = cart.running;
    if (cart.running) game.cartMesh.position.x = wx(cart.x);
    game.cartWarn.visible = cart.warned && !cart.running && Math.floor(game.animT * 5) % 2 === 0;
  }
}
