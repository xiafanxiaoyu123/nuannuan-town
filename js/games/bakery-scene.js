// 麦香面包房（BakeryGame）3D 烘焙工坊场景与工位操作说明。
// 台面工位与镜头适配在 ./bakery-stations.js，点和拖在 ./bakery-input.js。显式接收 bakery 实例，保持单向依赖（不反向 import ./bakery.js）
import { THREE, cbox, box, cyl, sph, group, glow, disposeSceneResources } from '../core/kit.js';
import { Character, Momo, outfitToLook, randomNpcLook } from '../models/character.js';
import { app } from '../core/app.js';
import { S } from '../core/state.js';
import { BURN, HEAT_CUES, ovenHeat } from '../shared/bakery-heat.js';
import { audio } from '../core/audio.js';
import { h, clamp, angleLerp, squashPulse } from '../core/util.js';
import { roomLights } from './common.js';
import { buildShopStage } from './shop-stage.js';
import { BREADS } from '../live/data.js';
import { bread, breadIco } from '../live/props.js';
import { ui } from '../ui/ui.js';
import { svg } from '../ui/components/svg.js';
import { addWorldTag } from './touch-stations.js';
import { buildBakeryStations, bakeryCriticTag, syncBakeryPlates, syncShelfCaptions, shelfGap, HEAT_LOOK, SHELF_Y, syncBakeryBasins, syncBakeryTools, fitBakeryCamera, layoutStretch, ovenX, OVEN_Z, SERVE_Z, QUEUE_Z, DISPLAY_POS } from './bakery-stations.js';
import { attachBakeryPointer } from './bakery-input.js';

const _breadHitGeo = new THREE.BoxGeometry(1, 0.95, 1.05), _breadHitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
// 复用投影临时向量，避免在 tick(dt) 热路径中每帧分配 Vector3
const _customerProjVec = new THREE.Vector3();

// 缓存糖霜与出炉高光材质，避免重复创建材质实例
const _glazeMatCache = new Map();
let _glazeCrystalMat = null;
let _bakeGoldenSheenMat = null;
let _bakeHoneySheenMat = null;

function getGlazeGlowMat(color = '#ff9fbd') {
  let m = _glazeMatCache.get(color);
  if (!m) {
    m = glow(color, color, 0.36, 1.35);
    _glazeMatCache.set(color, m);
  }
  return m;
}

function getGlazeCrystalMat() {
  if (!_glazeCrystalMat) _glazeCrystalMat = glow('#ffffff', '#fff6d6', 0.65, 1.9);
  return _glazeCrystalMat;
}

function getBakeSheenMat(kind = 'golden') {
  if (kind === 'honey') {
    if (!_bakeHoneySheenMat) _bakeHoneySheenMat = glow('#ffd24f', '#ff9f2e', 0.48, 1.65);
    return _bakeHoneySheenMat;
  }
  if (!_bakeGoldenSheenMat) _bakeGoldenSheenMat = glow('#ffe49e', '#ffb347', 0.32, 1.3);
  return _bakeGoldenSheenMat;
}

export function pulseHudEl(el, scale = 1.08, dur = 220) {
  el?.animate?.([
    { scale: '1' },
    { scale: String(scale) },
    { scale: '0.97' },
    { scale: '1' },
  ], { duration: dur, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
}

function buildOvenMeshes(bakery, sc) {
  bakery.ovenMeshes = [];
  const gentleMat = glow('#ffbe5c', '#ff9238', 0.60, 2.15);
  const quickMat = glow('#ffd866', '#ff5722', 0.74, 2.85);
  const emberMat = glow('#fff0a8', '#ff6d2e', 0.78, 2.55);
  const n = bakery.ovens.length;
  for (let i = 0; i < n; i++) {
    const g = group(ovenX(i, n, bakery.sx), 0, OVEN_Z);
    const body = group();
    body.scale.set(n > 3 ? 0.58 : 0.7, 0.66, 0.46);
    body.position.y = 0.4;
    const heat = HEAT_LOOK[fitBakeryCamera.ovenProfile(i).id] || HEAT_LOOK.std;
    // 炉顶颜色和火苗数对应温区，和面团盆的盆沿同色
    body.add(
      box(2.74, 0.22, 1.92, '#8b5e3c', 0, 0, 0, { r: 0.08, cast: false }),
      box(2.58, 2.52, 1.78, '#dfa082', 0, 0.16, 0, { r: 0.12 }),
      cbox(2.04, 0.44, 0.16, '#9c6b49', 0, 0.42, 0.88, { r: 0.08, cast: false }),
      cbox(0.66, 0.07, 0.1, '#e8be6b', 0, 0.44, 0.98, { r: 0.03, cast: false }),
      cbox(2.68, 0.1, 1.86, '#b87658', 0, 0.72, 0, { r: 0.05, cast: false }),
      cbox(2.08, 1.56, 0.2, '#d89b5a', 0, 1.54, 0.8, { r: 0.48, cast: false }),
      cbox(1.86, 1.38, 0.26, '#4f3847', 0, 1.52, 0.84, { r: 0.42, cast: false }),
      cbox(2.82, 0.24, 1.98, heat.color, 0, 2.7, 0, { r: 0.1, cast: false }),
      cbox(2.86, 0.14, 0.14, heat.color, 0, 2.5, 0.92, { r: 0.05, cast: false }),
      ...Array.from({ length: heat.flames }, (_, k) => group((k - (heat.flames - 1) / 2) * 0.36, 2.86, 0.55,
        cyl(0.02, 0.13, 0.3, gentleMat, 0, 0, 0, { seg: 8, cast: false }), sph(0.13, gentleMat, 0, 0.02, 0, { seg: 10, cast: false }))),
    );
    const fire = cbox(1.56, 1.14, 0.2, gentleMat, 0, 1.46, 0.93, { r: 0.36, cast: false });
    fire.visible = false;
    const ember = cbox(1.34, 0.26, 0.22, emberMat, 0, 1.0, 0.97, { r: 0.12, cast: false });
    ember.visible = false;
    const tray = group(0, 0.86, 1.18);
    tray.add(
      cbox(1.52, 0.08, 0.92, '#bcc5cf', 0, 0, 0, { r: 0.03 }),
      cbox(1.56, 0.09, 0.12, '#9c6b49', 0, 0.01, 0.46, { r: 0.04, cast: false }),
    );
    const holder = group(0, 0.06, 0);
    tray.add(holder);
    body.add(fire, ember, tray);
    g.add(body);
    g.userData.pick = { kind: 'oven', index: i };
    sc.add(g);
    bakery.ovenMeshes.push({ g, fire, ember, holder, gentleMat, quickMat });
  }
}

export function buildBakeryScene(bakery) {
  const sc = bakery.scene;
  bakery.sx = layoutStretch();
  buildShopStage(sc, {
    w: 12.4 * bakery.sx, z0: SERVE_Z - 0.7, z1: 2.5, street: QUEUE_Z - 2.1,
    floor: '#fff6ea', plank: '#f3dec4', trim: '#e6bc94', pavement: '#fff5ea', kerb: '#f6d8e3', sky: '#fdeef2',
  });
  roomLights(sc, { ground: 0xffe6c9 });
  buildOvenMeshes(bakery, sc);
  buildBakeryStations(bakery, sc, bakery.glazeFlavors);
  bakery.displayRoot = group(...DISPLAY_POS);
  sc.add(bakery.displayRoot);
  bakery.nikki = new Character(outfitToLook(bakery.outfit, { fabricThumb: S.dye?.dressPrints?.[bakery.outfit.dress]?.thumb }));
  bakery.nikki.root.position?.set(-4.72 * bakery.sx, 0.1, -1.05);
  bakery.nikki.root.scale?.setScalar(1.15);
  if (bakery.nikki.root.rotation) bakery.nikki.root.rotation.y = 0.52;
  sc.add(bakery.nikki.root);
  // P2 糖霜裱花与控温搭档：点他切换 AI 先保炉还是先裱花
  bakery.partnerCh = new Character(randomNpcLook(1));
  bakery.partnerCh.root?.position?.set(4.5 * bakery.sx, 0.1, -1.05);
  bakery.partnerCh.root?.scale?.setScalar(1.1);
  if (bakery.partnerCh.root) {
    bakery.partnerCh.root.rotation.y = -0.52;
    bakery.partnerCh.root.userData.pick = { kind: 'partner', index: 0 };
    sc.add(bakery.partnerCh.root);
  }
  bakery.momo = new Momo();
  bakery.momo.root.position?.set(3.6 * bakery.sx, 0.55, OVEN_Z + 0.1);
  sc.add(bakery.momo.root);
}

const OVEN_NAMES = { high: '高温炉', std: '均衡炉', slow: '慢焙炉' };
const HEAT_LABELS = { raw: '烘烤中', good: '出炉', over: '快取', burnt: '清焦' };

export function mountBakeryHUD(bakery, burn = BURN) {
  const n = bakery.ovens.length;
  // 每台烤炉上一个火候圆环：指针走到金色一段就点，点圆环和点炉子一样是出炉
  bakery.slotEls = bakery.ovens.map((_, i) => {
    const prof = fitBakeryCamera.ovenProfile(i);
    return h('button', {
      type: 'button',
      class: 'oven',
      'data-bake-oven': i,
      'data-oven-temp': prof.temp,
      'data-oven-profile': prof.id,
      title: prof.label,
      onclick: () => bakery.take(i),
      'aria-label': `${i + 1} 号炉，${prof.label}，空炉`,
    },
      h('div', { class: 'ovring' }),
      h('div', { class: 'ovpic' }),
      h('span', { class: 'ovcue', 'aria-hidden': 'true' }),
      h('span', { class: 'bk-caption ov-caption', 'aria-hidden': 'true' }, OVEN_NAMES[prof.id]));
  });
  bakery.slotEls.forEach((el, i) => addWorldTag(bakery, el, [ovenX(i, n, bakery.sx), 1.62, OVEN_Z + 0.4], 'mid'));
  // 备烤组合（三选二）+ 设备方案（二选一）：开局居中，两样都选好就收起
  bakery.prepEl = h('div', { class: 'card bake-prep bento-row-card', 'data-bake-prep': 'pick' });
  // 预订单贴在左上角，不挡客人和台面
  bakery.preorderEl = h('div', { class: 'bake-preorder', 'data-bake-preorder': 'offer' });
  addWorldTag(bakery, bakery.preorderEl, [-4.9 * bakery.sx, 2.75, SERVE_Z], 'above');
  // 工艺票和美食家只是提示：有内容时才出现，不压客人气泡
  bakery.craftTicketEl = h('span', {
    class: 'bk-craft-ticket',
    'data-bakery-craft-ticket': 'none',
    'data-medal': 'none',
  }, svg('ticket', 'i-svg'), h('span', { class: 'bk-ticket-txt' }));
  bakery.craftHudEl = h('div', { class: 'bk-craft-hud' }, bakery.craftTicketEl);
  bakery.renderPrep();
  bakery.controls = h('div', { class: 'bakery-controls' }, bakery.worldEl, bakery.stateEl, bakery.prepEl, bakery.craftHudEl);
  bakery.bubbles = h('div', { class: 'bakery-orders' });
  bakery.mountHUD([bakery.bubbles, bakery.controls]);
  const pauseIcon = svg('pause', 'i-svg');
  if (pauseIcon) bakery.hudEl?.querySelector?.('.gquit .gquit-ic')?.replaceChildren(pauseIcon);
  bakery.fitControls = () => {
    if (bakery.controls.isConnected) fitBakeryCamera(bakery);
  };
  requestAnimationFrame(bakery.fitControls);
  setTimeout(bakery.fitControls, 400);
  bakery.on(window, 'resize', bakery.fitControls);
  bakery.on(document, 'visibilitychange', () => { if (document.hidden) bakery.cancelDrag?.(); }, { whilePaused: true });
  attachBakeryPointer(bakery);
  bakery.renderPrep();
  bakery.renderDough();
  bakery.renderPreorder();
  bakery.renderDisplay();
  bakery.syncGlazeBtn();
  // 键盘只是加速方式，不写进新手提示：数字直接入炉、空格出炉、Q/W/E 上菜，其余工具也有对应键
  bakery.on(window, 'keydown', (e) => {
    if (e.repeat || e.isComposing || e.defaultPrevented || !bakery.playing || ui.modals > 0) return;
    if (e.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer]')) return;
    const m = /^Digit([1-5])$/.exec(e.code);
    if (m) bakery.put(Number(m[1]) - 1);
    const slot = ['KeyQ', 'KeyW', 'KeyE'].indexOf(e.code);
    if (slot >= 0) bakery.attendCustomer(slot);
    if (bakery.coop) {
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.target?.closest?.('button,[role="button"]')) { e.preventDefault(); bakery.glazeBread(); }
      if (e.code === 'ArrowDown') { e.preventDefault(); bakery.coolOvens(); }
    } else {
      if (e.code === 'KeyR') bakery.glazeBread();
      if (e.code === 'KeyF') bakery.coolOvens();
    }
    if (e.code === 'KeyT') { e.preventDefault(); bakery.shapeOven(); }
    if (e.code === 'KeyC') { e.preventDefault(); bakery.brushDough(); }
    if (e.code === 'KeyV') { e.preventDefault(); bakery.fillBread(); }
    if (e.code === 'KeyH') { e.preventDefault(); bakery.toggleFlame(); }
    if (e.code === 'KeyJ') { e.preventDefault(); bakery.toggleAiPriority(); }
    if (e.code === 'KeyY') { e.preventDefault(); bakery.preorderPress(); }
    if (e.code === 'Space' && !e.target?.closest?.('button,[role="button"]')) {
      e.preventDefault();
      const i = bakery.ovens.findIndex((o) => o && (o.k >= burn || (bakery.display.length < bakery.displayMax && o.k >= o.goodLo)));
      if (i >= 0) bakery.take(i);
    }
  });
}

export function renderBakeryPrep(bakery, breadCraft) {
  bakery.prepEl.dataset.bakePrep = bakery.prepDone ? 'ready' : 'pick';
  if (bakery.prepDone) {
    bakery.prepEl.replaceChildren();
    return;
  }
  const hadFocus = bakery.prepEl.contains(document.activeElement);
  const picks = bakery.menuPool.map((b) => {
    const on = bakery.menu.some((m) => m.id === b.id);
    const craft = breadCraft[b.id];
    const required = bakery.lessonBread?.id === b.id;
    const ideal = fitBakeryCamera.idealOvenFor(b.id);
    const forecast = `${bakery.net ? '' : '首轮'}预计 ${bakery.forecast[b.id] || 1} 位客人点`;
    return h('button', {
      type: 'button', class: 'prep-card bento-tile' + (on ? ' on' : ''), 'data-bake-pick': b.id, 'data-bake-lesson': required || undefined, 'data-ideal-temp': ideal.temp, 'aria-pressed': String(on), disabled: on || bakery.menu.length >= 2,
      title: `最佳温区：${ideal.label}`,
      'aria-label': `${required ? '小满点名，' : ''}备烤${b.name}，${ideal.label}，${craft ? `${craft.tag}：${craft.tip}，` : ''}${forecast}`, onclick: () => bakery.chooseBread(b.id),
    },
      h('span', { class: 'bk-saucer', style: { '--trim': HEAT_LOOK[ideal.id].color } },
        h('img', { src: breadIco(b.id, 'good'), alt: '' })),
      h('b', {}, b.name, h('i', { class: 'heat-dot', style: { '--c': HEAT_LOOK[ideal.id].color } }), h('small', {}, ideal.temp)),
      craft ? h('em', { class: 'craft', 'data-craft': craft.key, title: `${craft.tag}：${craft.tip}` }, svg(craft.key === 'heat' ? 'flame' : 'piping', 'i-svg')) : null,
      h('span', { class: 'prep-guests', 'aria-hidden': 'true' }, Array.from({ length: Math.min(4, bakery.forecast[b.id] || 1) }, () => svg('user', 'i-svg'))));
  });
  const ups = [['shelf', 'shelf', '展示架扩容'], ['heat', 'flameHi', '加宽火候']].map(([k, ico, label]) => h('button', {
    type: 'button', class: 'btn alt sm' + (bakery.upgrade === k ? ' on' : ''), 'data-bake-upgrade': k, 'aria-pressed': String(bakery.upgrade === k),
    disabled: !!bakery.upgrade, onclick: () => bakery.chooseUpgrade(k),
  }, svg(ico, 'i-svg'), h('span', {}, label)));
  bakery.prepEl.replaceChildren(
    h('div', { class: 'prep-hd' },
      h('span', { class: 'prep-title' }, svg('bag', 'i-svg'), bakery.lessonBread ? '小满点名' + bakery.lessonBread.name + ' · 选两款和设备' : '选两种面包，再选一样设备'),
    ),
    h('div', { class: 'prep-picks' }, ...picks),
    h('div', { class: 'prep-ups' }, ...ups),
  );
  if (hadFocus && ui.modals === 0) {
    const nextBtn = bakery.prepEl.querySelector('[data-bake-pick]:not(:disabled), [data-bake-upgrade]:not(:disabled)');
    nextBtn?.focus?.({ preventScroll: true });
  }
}

export function renderBakeryDough(bakery, breadCraft) {
  syncBakeryBasins(bakery, breadCraft);
}

export function syncBakeryStationBtns(bakery, burn = BURN) {
  syncBakeryTools(bakery, burn);
}

export function renderBakeryPreorder(bakery) {
  const st = bakery.preorderState;
  const hadFocus = bakery.preorderEl.contains(document.activeElement);
  bakery.preorderEl.dataset.bakePreorder = st;
  if (!bakery.preorder || st === 'skipped' || st === 'expired') {
    bakery.preorderEl.replaceChildren();
    return;
  }
  const p = bakery.preorder, name = `预订单：${p.name} ×${p.count}`;
  const pics = (done) => h('span', { class: 'pre-pics', role: 'img', 'aria-label': `${name}，已备 ${done}` },
    Array.from({ length: p.count }, (_, i) => h('img', { src: breadIco(p.id), alt: '', class: i < done ? 'on' : '' })));
  const round = (cls, ico, label, attr, onclick) => h('button', {
    type: 'button', class: `pre-btn ${cls}`, [attr]: '1', 'aria-label': label, onclick,
  }, svg(ico, 'i-svg'), h('span', {}, cls === 'ok' ? '接单' : '跳过'));
  if (st === 'offer') {
    bakery.preorderEl.replaceChildren(pics(p.count), h('span', { class: 'pre-row' },
      round('ok', 'check', `接下${name}`, 'data-bake-preorder-accept', () => bakery.preorderPress()),
      round('no', 'close', '跳过预订单，不扣分', 'data-bake-preorder-skip', () => {
        if (!bakery.playing) return;
        bakery.preorderState = 'skipped';
        bakery.renderPreorder();
        audio.sfx('click');
      })));
  } else if (st === 'accepted') {
    const have = Math.min(p.count, bakery.preorderDone + bakery.display.filter((x) => x?.id === p.id).length);
    bakery.preorderEl.style.setProperty('--t', clamp(bakery.preorderT / bakery.preorderMax, 0, 1).toFixed(3));
    // 每帧只走倒计时，备货数变了才重画
    const old = bakery.preorderEl.querySelector('[data-bake-preorder-deliver]');
    if (old?.dataset.bakePreorderDeliver === String(have)) return;
    bakery.preorderEl.replaceChildren(h('button', { type: 'button', class: 'pre-deliver' + (have >= p.count ? ' ready' : ''), 'data-bake-preorder-deliver': have, 'aria-label': `交付${name}`, onclick: () => bakery.preorderPress() },
      pics(have), h('span', {}, have >= p.count ? '交单' : '待备齐'), h('span', { class: 'pre-time' }, h('i'))));
  } else {
    bakery.preorderEl.replaceChildren(h('span', { class: 'pre-end', role: 'img', 'aria-label': '预订单完成' }, svg('check', 'i-svg')), h('span', { class: 'pre-txt' }, `+${bakery.preorderBonus}`));
  }
  bakery.fitControls?.();
  if (hadFocus && ui.modals === 0) {
    bakery.preorderEl.querySelector('button:not(:disabled)')?.focus?.({ preventScroll: true });
  }
}

export function clearBakeryOven(bakery, i) {
  bakery.ovens[i] = null;
  if (bakery.ovenThermal) bakery.ovenThermal[i] = 0;
  const om = bakery.ovenMeshes[i];
  om.fire.visible = false;
  om.fire.scale?.set(1, 1, 1);
  if (om.ember) {
    om.ember.visible = false;
    om.ember.scale?.set(1, 1, 1);
  }
  while (om.holder.children?.length) om.holder.remove(om.holder.children[0]);
  const el = bakery.slotEls[i];
  el.dataset.st = '';
  el.setAttribute('aria-label', `${i + 1} 号炉，${el.title}，空炉`);
  el.dataset.shaped = '';
  el.dataset.flame = '';
  el.dataset.ovenMatch = '';
  el.querySelector('.ovpic').replaceChildren();
  el.querySelector('.ov-caption').textContent = OVEN_NAMES[el.dataset.ovenProfile];
  bakery.syncGlazeBtn();
}

export function updateBakeryOven(bakery, i, burn = BURN) {
  const o = bakery.ovens[i];
  if (!o) return;
  const el = bakery.slotEls[i];
  const [lo, hi] = bakery.ovenRange(o);
  // 圆环一圈就是到烤焦为止：--k 是指针，--lo 到 --hi 是金色出炉区
  el.style.setProperty('--k', Math.min(1, o.k / burn).toFixed(3));
  el.style.setProperty('--lo', clamp(lo / burn, 0, 1).toFixed(3));
  el.style.setProperty('--hi', clamp(hi / burn, 0, 1).toFixed(3));
  const state = ovenHeat(o.k, lo, hi, burn);
  const flameId = o.flame || bakery.flame?.id || 'gentle';
  const isQuick = flameId === 'quick';
  const shaped = o.shaped ? '1' : '', matched = o.ovenMatch ? '1' : '';
  if (el.dataset.flame !== flameId) el.dataset.flame = flameId;
  if (el.dataset.shaped !== shaped) el.dataset.shaped = shaped;
  if (el.dataset.ovenMatch !== matched) el.dataset.ovenMatch = matched;
  bakery.syncGlazeBtn();
  const om = bakery.ovenMeshes[i];
  if (om?.fire) {
    if (om.quickMat && om.gentleMat) om.fire.material = isQuick ? om.quickMat : om.gentleMat;
    const wave = Math.sin((o.t || 0) * (isQuick ? 11.6 : 5.2) + i * 1.3);
    const goodBoost = state === 'good' ? 0.05 : 0;
    om.fire.scale?.set(
      1 + wave * (isQuick ? 0.075 : 0.032) + goodBoost,
      1 + wave * (isQuick ? 0.11 : 0.045) + goodBoost * 1.2,
      1,
    );
    if (om.ember) {
      om.ember.visible = om.fire.visible;
      const emberWave = Math.cos((o.t || 0) * (isQuick ? 9.4 : 4.2) + i);
      om.ember.scale?.set(
        1 + wave * (isQuick ? 0.09 : 0.04),
        1 + emberWave * (isQuick ? 0.14 : 0.06),
        1,
      );
    }
  }
  if (om?.holder?.scale) {
    const rise = 0.78 + 0.28 * clamp(o.k, 0, 1.12);
    const loft = (state === 'good' ? 1.09 : 1) * (o.shaped ? 1.05 : 1) * (o.proofed ? 1.05 : 1) * (o.ovenMatch ? 1.04 : 1);
    om.holder.scale.set(rise, rise * loft, rise);
  }
  if (el.dataset.st === state) return;
  el.dataset.st = state;
  el.querySelector('.ov-caption').textContent = HEAT_LABELS[state];
  el.setAttribute('aria-label', `${i + 1} 号炉，${el.title}，${o.b.name}，${HEAT_CUES[state]}`);
  while (om.holder.children?.length) om.holder.remove(om.holder.children[0]);
  om.holder.add(bread(o.b.id, state));
  el.querySelector('.ovpic').replaceChildren(h('img', { src: breadIco(o.b.id, state), alt: '' }));
  if (state === 'good') {
    audio.sfx('pop', 4);
    squashPulse(om.g, 0.12, 0.22, 1);
    pulseHudEl(el, 1.06, 200);
  }
}

export function renderBakeryDisplay(bakery) {
  if (bakery.displayRoot) {
    while (bakery.displayRoot.children?.length) bakery.displayRoot.remove(bakery.displayRoot.children[0]);
    const slots = Math.max(bakery.displayMax || 4, bakery.display.length);
    const gap = shelfGap(slots);
    syncBakeryPlates(bakery);
    syncShelfCaptions(bakery, bakery.display.map(item => BREADS.find(b => b.id === item.id)?.name || '面包'));
    bakery.display.forEach((item, i) => {
      if (item && item.freshness == null) item.freshness = (item.hotT ?? 1) > 0 ? 1.0 : 0.55;
      const m = bread(item.id);
      m.position?.set((i - (slots - 1) / 2) * gap, 0, 0);
      const baseS = (item.glazed || item.filled ? 1.16 : item.perfect ? 1.12 : 1.05) * (item.shaped ? 1.04 : 1) * (item.goldenProof ? 1.04 : 1);
      if (m.scale?.set) m.scale.set(baseS, baseS * (item.perfect ? 1.06 : 1), baseS);
      else m.scale?.setScalar?.(baseS);
      if (item.perfect || item.honey || item.goldenProof || (item.freshness ?? 1) >= 0.8 || (item.hotT || 0) > 0) {
        m.add(cbox(0.35, 0.032, 0.24, getBakeSheenMat(item.honey || item.goldenProof ? 'honey' : 'golden'), 0, 0.22, 0, { r: 0.02, cast: false }));
      }
      if (item.glazed) {
        const gColor = item.glazeFlavor?.color || '#ff9fbd';
        m.add(
          cbox(0.46, 0.09, 0.36, getGlazeGlowMat(gColor), 0, 0.37, 0, { r: 0.04, cast: false }),
          cbox(0.24, 0.024, 0.09, getGlazeCrystalMat(), -0.05, 0.42, 0.05, { r: 0.015, cast: false }),
          cbox(0.07, 0.028, 0.07, getGlazeCrystalMat(), 0.12, 0.42, -0.07, { r: 0.015, cast: false }),
        );
      }
      if (item.filled) m.add(cyl(0.12, 0.14, 0.05, item.filling?.color || '#fff3b8', 0, 0.14, 0.16, { seg: 10 }));
      const hit = new THREE.Mesh(_breadHitGeo, _breadHitMat); // 点盘子附近也算点到面包
      hit.position.y = 0.3; hit.scale.setScalar(1 / baseS); hit.scale.x *= gap * 0.96;
      m.add(hit);
      m.userData.pick = { kind: 'bread', index: i };
      bakery.displayRoot.add(m);
    });
  }
  bakery.syncGlazeBtn();
  bakery.syncReady();
  bakery.publishNet?.();
}

export function updateTastingSampleMesh(bakery, breadId) {
  if (!bakery.tastingHolder) return;
  while (bakery.tastingHolder.children?.length) bakery.tastingHolder.remove(bakery.tastingHolder.children[0]);
  const sample = bread(breadId);
  sample.scale?.setScalar(0.55);
  bakery.tastingHolder.add(sample);
  if (bakery.tastingStand) squashPulse(bakery.tastingStand, 0.14, 0.22, 1);
}

export function spawnCustomerActor(bakery, npcIdx) {
  const ch = new Character(randomNpcLook(npcIdx));
  ch.root?.scale?.setScalar(1.2);
  ch.root?.position?.set(12.5, 0.82, QUEUE_Z);
  if (ch.root) bakery.scene.add(ch.root);
  return ch;
}

export function showCustomerOrderBubble(bakery, slot, glazeFlavors) {
  const c = bakery.customers[slot];
  c.pt = h('i');
  const want = c.wantGlaze ? glazeFlavors.find((f) => f.id === c.wantGlaze) : null;
  c.el = h('button', {
    type: 'button',
    class: 'bubble' + (c.vip ? ' vip' : '') + (c.isCritic ? ' critic' : '') + (want ? ' wants' : ''),
    onclick: () => bakery.customers[slot] === c && bakery.attendCustomer(slot),
    'data-bake-cust': slot,
    'data-bake-critic-cust': c.isCritic ? '1' : '',
    'aria-label': `交付第${slot + 1}位客人的订单`,
  },
    c.isCritic
      ? bakeryCriticTag(c.criticPersona)
      : (c.vip && h('span', { class: 'viptag', title: '熟客 +30%' }, svg('crown', 'i-svg'))),
    h('div', { class: 'its' }, c.order.map((id) => h('img', { src: breadIco(id), alt: BREADS.find((b) => b.id === id)?.name || id }))),
    want && h('span', { class: 'bake-want', 'data-bake-want': want.id, title: bakery.shiftTheme?.id === 'custom' ? `${want.name}＋夹心` : `想要${want.name}` },
      h('i', { class: 'drop', style: { '--c': want.color } }, want.icon),
      bakery.shiftTheme?.id === 'custom' ? h('i', { class: 'drop', style: { '--c': '#fff3b8' } }, svg('filling', 'i-svg')) : null),
    h('span', { class: 'bk-order-caption', 'aria-hidden': 'true' }),
    h('span', { class: 'rw bk-read' }, '等待面包'),
    h('span', { class: 'bk-cue', 'aria-hidden': 'true' }),
    h('div', { class: 'pt' }, c.pt));
  bakery.bubbles.append(c.el);
  bakery.syncReady();
  audio.sfx('bell');
}

export function syncCustomerOrdersReady(bakery) {
  for (const c of bakery.customers) {
    if (c?.el) {
      const { indices, qualifies, cue, canOffer } = bakery.orderStatus(c);
      c.el.classList.toggle('ready', !!indices);
      c.el.classList.toggle('shift-ready', !!qualifies);
      c.el.dataset.low = bakery.lowPatience(c) ? '1' : '';
      c.el.querySelector('.rw').textContent = cue;
      const cueEl = c.el.querySelector('.bk-cue'), cueKey = qualifies || (indices && !/缺|不符/.test(cue)) ? 'ok' : canOffer ? 'snack' : '';
      if (cueEl && cueEl.dataset.cue !== cueKey) {
        cueEl.dataset.cue = cueKey;
        cueEl.replaceChildren(...(cueKey === 'ok' ? [svg('check', 'i-svg')] : cueKey === 'snack' ? [h('img', { src: breadIco('croissant'), alt: '' }), svg('heart', 'i-svg')] : []));
      }
      const names = c.order.map(id => BREADS.find(b => b.id === id)?.name || id);
      const order = names.join('、');
      const flavor = bakery.glazeFlavors.find(f => f.id === c.wantGlaze);
      const taste = flavor ? ' · ' + flavor.name.replace(flavor.icon, '').slice(0, 2) : '';
      const title = names[0] === names[1] ? names[0] + ' ×2' : names.join(' ');
      const available = cueKey === 'ok' ? '交单' : '可售';
      c.el.querySelector('.bk-order-caption').textContent = canOffer ? '送点心' : indices ? available : title + taste;
      const action = canOffer ? '送牛角包，恢复四成耐心，交单小费加 20%，每人一次' : cue;
      const badges = [...c.el.querySelectorAll('.viptag, .bake-want')].map(el => el.title);
      c.el.title = [order, ...badges, `${action}（${'QWE'[c.el.dataset.bakeCust]}）`].join(' · ');
      c.el.setAttribute('aria-label', c.el.title);
    }
  }
}

export function tickCustomerActor3D(bakery, c, slot, dt, spots) {
  if (!c) return;
  const p = c.ch.root?.position || { x: 0, z: QUEUE_Z };
  if (c.state === 'in' || c.state === 'out') {
    const target = c.state === 'in' ? spots[slot] : -12.5, dx = target - p.x;
    if (Math.abs(dx) < 0.08) {
      if (c.state === 'in') {
        c.state = 'wait';
        c.ch.targetMove = 0;
        bakery.showOrder(slot);
      } else {
        if (c.ch.root) {
          bakery.scene.remove(c.ch.root);
          disposeSceneResources(c.ch.root);
        }
        bakery.customers[slot] = null;
        return;
      }
    } else {
      p.x += Math.sign(dx) * Math.min(Math.abs(dx), 5.5 * dt);
      c.ch.targetMove = 1;
      if (c.ch.root) c.ch.root.rotation.y = angleLerp(c.ch.root.rotation.y, dx > 0 ? Math.PI / 2 : -Math.PI / 2, Math.min(1, dt * 8));
    }
  }
  if (c.state === 'wait') {
    if (bakery.playing) c.patience -= dt;
    if (c.patience <= 0 && bakery.playing) {
      bakery.lost++;
      bakery.recordBaking('lost');
      bakery.leave(c);
      c.ch?.setPose?.('sad');
      c.ch?.emote?.('exclaim', { force: true });
      c.ch?.expression?.('sad', 2.0);
      bakery.setCombo(0);
      bakery.loseLife('候餐超时');
      audio.sfx('fail');
    }
    if (c.ch.root) c.ch.root.userData.pick = { kind: 'customer', index: slot };
    if (c.el) {
      const ratio = clamp(c.patience / c.max);
      c.pt.style.transform = `scaleX(${ratio})`;
      const low = bakery.lowPatience(c);
      if (c.el.dataset.low !== (low ? '1' : '')) bakery.syncReady();
      if (low && !c.warnEmote) {
        c.warnEmote = true;
        c.ch?.emote?.('sweat', { force: true });
        c.ch?.expression?.('sad', 1.6);
      }
      const at = app.project(_customerProjVec.set(p.x, 3.3, p.z), bakery.camera), w = c.el.offsetWidth, hgt = c.el.offsetHeight, half = w / 2 + 10;
      const topBar = bakery.hudEl?.querySelector?.('.gtop')?.getBoundingClientRect?.().bottom || 52;
      const top = Math.max(hgt + topBar + 6, Math.min(at.y, app.height - 8));
      c.el.style.left = clamp(bakery.dodgeSideHud(at.x, top, w, hgt), half, app.width - half) + 'px';
      c.el.style.top = top + 'px';
      if (c.ch.root) c.ch.root.rotation.y = angleLerp(c.ch.root.rotation.y, 0.3, Math.min(1, dt * 8));
    }
  }
  c.ch.update?.(dt);
}
