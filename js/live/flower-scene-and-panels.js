// 花语小筑 · 近景 3D 花房舞台、左右阶梯花艺架、消消乐 HUD 渲染与双人/联机包装面板
import { THREE, cbox, box, cyl, torus, group } from '../core/kit.js';
import { S, save } from '../core/state.js';
import { audio } from '../core/audio.js';
import { ui } from '../ui/ui.js';
import { h, clamp, squashPulse } from '../core/util.js';
import { FLOWERS, flowerModel } from '../models/items.js';
import { flowerIco, mergeIco } from '../core/icons.js';
import { roomLights } from '../games/common.js';
import { hudArt } from '../games/hud-art.js';
import { setAttribute, setClass } from '../ui/components/presentation.js';
import { flowerTileArt } from '../games/flower-tiles.js';
import { buildShopStage } from '../games/shop-stage.js';
import { packMultiplier } from '../shared/shop-room-protocol.js';
import {
  BOARD_COLS, BOARD_ROWS, BOARD_SIZE, MACARON_FLOWERS, FLOWER_META,
  SPECIAL_TYPES, DEW_JAR_MAX, isWeed, isFlower,
} from '../shared/flower-match3.js';
import { FLOWER_PREP_BONUS, flowerOrderReady } from '../shared/flower-service.js';

export const COLS = BOARD_COLS;
export const ROWS = BOARD_ROWS;
export const CELLS = BOARD_SIZE;
export const MAXLV = 5;
export const REWARD = [0, 8, 16, 28, 44, 68];
export const SPOTS = [-2.15, 0, 2.15];
export const PACK_CAP = 3;
export const SHEARS_CD = 40;

export const USES = Object.freeze([
  { id: 'birthday', icon: '🎂', name: '生日祝礼', short: '生日', preferWrap: 'paper', loved: ['rose', 'tulip', 'sunflower'], desc: '偏爱粉玫瑰、郁金香、向日葵，明亮欢快' },
  { id: 'visit', icon: '🍵', name: '探望问候', short: '探望', preferWrap: 'paper', loved: ['daisy', 'lavender', 'bluebell'], desc: '偏爱小雏菊、薰衣草、蓝风铃，清新舒缓' },
  { id: 'confess', icon: '💌', name: '心意告白', short: '告白', preferWrap: 'box', loved: ['rose', 'tulip', 'lavender'], desc: '偏爱粉玫瑰、郁金香、薰衣草，礼盒加成更高' },
]);

export const FLOWER_RESIDENTS = Object.freeze([
  { id: 'nonoy', name: '诺诺伊', icon: '🌸', fav: 'rose', use: 'birthday', reply: '粉玫瑰配着花露的清香太温柔啦，妈妈收到一定超开心！' },
  { id: 'bobo', name: '波波', icon: '🎀', fav: 'tulip', use: 'confess', reply: '马卡龙色的郁金香花束拍出来绝美，我要抱去广场炫耀！' },
  { id: 'haizhe', name: '海哲', icon: '🧵', fav: 'lavender', use: 'visit', reply: '薰衣草的香气让整间裁缝工坊都安静下来了，谢谢暖暖。' },
  { id: 'marques', name: '马尔克斯', icon: '📘', fav: 'daisy', use: 'visit', reply: '小雏菊像晨光一样明朗，摆在橱窗边刚刚好。' },
  { id: 'gurka', name: '古尔卡', icon: '🌻', fav: 'sunflower', use: 'birthday', reply: '向日葵满满都是阳光的味道，干活都更有劲了！' },
  { id: 'alison', name: '艾莉森', icon: '🎐', fav: 'bluebell', use: 'confess', reply: '蓝风铃摇起来像旅途里的清风，这份心意我好好珍藏啦。' },
]);

export const chain = (t) => FLOWERS.find((f) => f.id === t) || FLOWERS[0];
export const nameOf = (it) => {
  if (!it) return '空位';
  if (it.weed) return '花圃杂草';
  const f = FLOWER_META[it.t] || MACARON_FLOWERS[0];
  const sp = it.special ? SPECIAL_TYPES[it.special]?.name : '';
  return sp ? `${f.name}·${sp}` : f.name;
};
export const same = (a, b) => Boolean(isFlower(a) && isFlower(b) && a.t === b.t);
export const canMergeInto = (a, b) => same(a, b);
export const useOf = (id) => USES.find((u) => u.id === id) || USES[0];
export const residentOf = (nameOrId) => FLOWER_RESIDENTS.find((r) => r.id === nameOrId || r.name === nameOrId) || FLOWER_RESIDENTS[0];
export const lovedFlowersForUse = (useId) => useOf(useId).loved;

export function readStoredFlowerCard() {
  const c = S.flowerCard;
  if (!c || typeof c !== 'object' || typeof c.flower !== 'string') return null;
  const meta = FLOWER_META[c.flower] || MACARON_FLOWERS[0];
  return {
    v: 1,
    flower: meta.id,
    lv: clamp(Number(c.lv) || 4, 1, 5),
    name: typeof c.name === 'string' && c.name ? c.name : `${meta.name}纪念花束`,
    use: useOf(c.use).id,
    wrap: c.wrap === 'box' ? 'box' : 'paper',
    resident: typeof c.resident === 'string' ? c.resident : '诺诺伊',
    score: Math.max(0, Math.round(Number(c.score) || 24)),
    at: Number(c.at) || 0,
  };
}

// 近景 3D 阳光花房微缩舞台（fov 40 近景拉近镜头，不硬加冗余侧边高架，保持花房视野通透）
export function buildFlowerScene(fl) {
  const sc = fl.scene;
  fl.shopStage = buildShopStage(sc, {
    w: 9.8, z0: -2.6, z1: 2.3,
    sky: '#fff5f8', floor: '#fffaf2', plank: '#f3dec7', trim: '#e7b996',
    pavement: '#fff7ef', kerb: '#f7d4e2',
  });
  roomLights(sc, { sun: 2.25, fill: 0.9 });

  // 后景奶油马卡龙花艺主吧台 + 4 樽镇店水晶花瓶（随盘面花材与特效实时联动）
  const counter = group(0, 0, -1.75);
  counter.add(
    box(5.2, 0.86, 0.96, '#f6e3cf', 0, 0, 0, { r: 0.08 }),
    box(5.36, 0.1, 1.08, '#fffaf5', 0, 0.86, 0, { r: 0.05 }),
    cbox(5.0, 0.12, 0.08, '#ffb6ce', 0, 0.56, 0.49, { r: 0.03 }),
  );
  sc.add(counter);

  fl.tableVases = [];
  fl.tableModels = [];
  for (let i = 0; i < 4; i++) {
    const x = -1.65 + i * 1.1;
    const vase = group(x, 0.96, -1.75);
    vase.add(cyl(0.13, 0.1, 0.24, i % 2 === 0 ? '#ffdbe8' : '#d9f4e8', 0, 0.12, 0, { seg: 12 }));
    const slot = group(0, 0.24, 0);
    vase.add(slot);
    sc.add(vase);
    fl.tableVases.push(vase);
    fl.tableModels.push(slot);
  }

  // 双人/联机右侧花束打包分台
  fl.packStand3D = group(2.95, 0, -1.25);
  fl.packStand3D.add(
    box(1.25, 0.82, 0.86, '#efd7be', 0, 0, 0, { r: 0.06 }),
    box(1.34, 0.08, 0.94, '#fff9f2', 0, 0.82, 0, { r: 0.04 }),
    cyl(0.18, 0.14, 0.2, '#ffd4e4', 0, 0.9, 0, { seg: 14 }),
  );
  fl.packStandBouquet = group(0, 1.02, 0);
  fl.packStand3D.add(fl.packStandBouquet);
  fl.packStand3D.visible = Boolean(fl.coop || fl.net);
  sc.add(fl.packStand3D);

  fl.camera.fov = 40;
  fl.camera.updateProjectionMatrix();
  fl.camera.position.set(0, 4.35, 5.25);
  fl.camera.lookAt(0, 0.95, -0.55);
}

export function syncFlowerTableModels(fl) {
  if (!fl.tableModels?.length || !Array.isArray(fl.board)) return;
  const specials = fl.board.filter((c) => isFlower(c) && c.special);
  const counts = new Map();
  for (const c of fl.board) if (isFlower(c)) counts.set(c.t, (counts.get(c.t) || 0) + 1);
  const topSpecies = [...counts.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);

  for (let i = 0; i < fl.tableModels.length; i++) {
    const holder = fl.tableModels[i];
    const sp = specials[i]?.t || topSpecies[i] || MACARON_FLOWERS[i % MACARON_FLOWERS.length].id;
    if (holder.userData?.species === sp) continue;
    while (holder.children.length) holder.remove(holder.children[0]);
    const m = flowerModel(sp);
    m.scale.setScalar(specials[i] ? 0.72 : 0.58);
    holder.add(m);
    holder.userData = { species: sp };
  }
}

export function syncFlowerPackStand3D(fl) {
  if (!fl.packStand3D || !fl.packStandBouquet) return;
  fl.packStand3D.visible = Boolean(fl.coop || fl.net);
  const activeJob = fl.packQueue?.[0] || fl.netJobs?.[0] || null;
  const key = activeJob ? `${activeJob.id}:${activeJob.mainSpecies || activeJob.items?.[0]?.t || 'rose'}` : '';
  if (fl.packStandBouquet.userData?.key === key) return;
  while (fl.packStandBouquet.children.length) fl.packStandBouquet.remove(fl.packStandBouquet.children[0]);
  fl.packStandBouquet.userData = { key };
  if (!activeJob) return;
  const sp = activeJob.mainSpecies || activeJob.items?.[0]?.t || 'rose';
  const m = flowerModel(sp);
  m.scale.setScalar(0.68);
  fl.packStandBouquet.add(m);
  squashPulse(fl.packStand3D, 0.08);
}

function orderNeeds(fl, tile) {
  return !!tile?.t && !!fl.priorityOrder?.reqs.some(r => r.got < r.need && r.t === tile.t);
}

// 渲染单个 7×7 消消乐棋盘格（纯 div 结构，容器级 Pointer 事件统一委托）
export function renderFlowerCell(fl, idx) {
  const el = fl.cellEls?.[idx];
  if (!el) return;
  const cell = fl.board?.[idx] || null;
  el.setAttribute('aria-selected', String(fl.sel === idx));
  el.className = 'mcell fl3-cell';
  el.replaceChildren();
  if (!cell) {
    el.setAttribute('aria-label', '空格');
    el.classList.add('is-empty');
    return;
  }
  if (isWeed(cell)) {
    el.setAttribute('aria-label', '杂草，消除相邻花朵或用金剪清除');
    el.classList.add('is-weed');
    el.append(
      h('span', { class: 'fl3-weed-art', 'aria-hidden': 'true' }, '🌿'),
      h('small', { class: 'fl3-weed-tag' }, '杂草'),
    );
    return;
  }
  if (orderNeeds(fl, cell)) el.classList.add('is-requested');
  if (fl.sel === idx) el.classList.add('sel');
  if (fl.hintPair && (fl.hintPair.a === idx || fl.hintPair.b === idx)) el.classList.add('is-hint');
  if (cell.dew) el.classList.add('has-dew');
  if (cell.special) el.classList.add(`spec-${cell.special}`);

  const specMeta = cell.special ? SPECIAL_TYPES[cell.special] : null;
  const src = specMeta ? mergeIco(cell.t, specMeta.lv) : flowerTileArt[cell.t] || flowerIco(cell.t);
  const alt = `${FLOWER_META[cell.t]?.name || '鲜花'}${specMeta?.name || ''}`;
  el.setAttribute('aria-label', alt + (cell.dew ? '，晨露双倍充能' : ''));
  el.append(h('img', { class: 'fl3-tile-img', src, alt, draggable: 'false' }));

  if (cell.special === 'striped_h' || cell.special === 'striped_v') {
    el.append(h('i', { class: `fl3-stripe ${cell.special === 'striped_v' ? 'is-v' : 'is-h'}`, 'aria-hidden': 'true' }));
  }
  if (specMeta) {
    el.append(h('span', { class: `fl3-spec-badge is-${cell.special}` }, specMeta.icon));
  }
  if (cell.dew) {
    el.append(h('span', { class: 'fl3-dew-badge', title: '晨露冰晶：消除获双倍花露' }, '💧'));
  }
}

// 单人可以改配花顺序，双人和联机继续按到店先后包装。
export function buildFlowerGuide(fl) {
  fl.orderCountEl = h('span', { class: 'fl3-order-count' }, '0');
  fl.orderListEl = h('div', { class: 'fl3-orders' });
  fl.stageNoteEl = h('div', { class: 'fl3-stage-note' }, '点两格或滑动相邻花朵，凑三连收花');
  fl.priorityHintEl = h('span', { class: 'fl3-priority-hint' }, '点单优先');
  fl.handbookBtn = h('button', {
    type: 'button',
    class: 'btn fl3-handbook-btn',
    'data-fl-open': 'handbook',
    onclick: () => openFlowerTraitsPanel(fl),
  }, h('span', { 'aria-hidden': 'true' }, '📖'), h('b', {}, '花谱'));

  fl.guideEl = h('aside', { class: 'fl-guide fl3-order-rack', 'aria-label': '顾客花束心愿架' },
    h('div', { class: 'fl3-rack-head' },
      h('span', { class: 'fl3-rack-title' }, '🌸 花束心愿架'),
      fl.orderCountEl,
    ),
    h('div', { class: 'fl3-guide-actions' }, fl.handbookBtn, fl.priorityHintEl),
    fl.stageNoteEl,
    fl.orderListEl,
  );
  return fl.guideEl;
}

export function syncFlowerPatience(customer) {
  const seal = customer.pt;
  if (!seal) return;
  const ratio = customer.patMax > 0 ? clamp(customer.pat / customer.patMax, 0, 1) : 1;
  const percent = Math.round(100 * ratio);
  if (seal.dataset.patience === String(percent)) return;
  setAttribute(seal, 'data-patience', percent);
  setAttribute(seal, 'aria-label', '耐心剩余 ' + percent + '%');
  setClass(seal, 'is-urgent', percent <= 25);
  seal.style.setProperty('--patience', percent + '%');
}

function renderFlowerOrders(fl) {
  if (!fl.orderListEl) return;
  const active = (fl.customers || []).filter((c) => c && (c.state === 'wait' || c.state === 'in' || c.state === 'pack'));
  const canChoose = !fl.net && !fl.coop;
  fl.cellEls?.forEach((tile, i) => setClass(tile, 'is-requested', orderNeeds(fl, fl.board[i])));
  const focused = active.find(c => c.cardEl === document.activeElement);
  const prepared = active.some(flowerOrderReady);
  fl.priorityHintEl.hidden = !prepared && (!canChoose || !active.length);
  fl.priorityHintEl.textContent = prepared ? '三连交单' : fl.priorityOrder ? '再点取消' : '点单优先';
  if (fl.orderCountEl) fl.orderCountEl.textContent = String(active.length);
  if (!active.length) {
    const seconds = Math.max(1, Math.ceil(fl.spawnT || 0));
    const next = seconds < fl.time ? `${seconds} 秒后来客，先留好特效花` : '快打烊啦，继续消花冲分';
    fl.orderListEl.replaceChildren(h('div', { class: 'fl3-order-empty' }, '🌷 ' + next));
    return;
  }
  const cards = active.map((c) => {
    const u = useOf(c.use);
    const isPacking = c.state === 'pack';
    const ready = flowerOrderReady(c);
    const timer = h('i', { class: 'fl3-pat', role: 'img' }, c.icon || '🌸');
    c.pt = ready || isPacking ? null : timer;
    syncFlowerPatience(c);
    const reqNodes = (c.reqs || []).map((rq) => {
      const done = rq.got >= rq.need;
      const meta = FLOWER_META[rq.t] || MACARON_FLOWERS[0];
      return h('span', { class: `fl3-req-chip ${done ? 'is-done' : ''}` },
        h('img', { src: flowerTileArt[rq.t] || flowerIco(rq.t), alt: '' }),
        h('b', {}, meta.name),
        h('em', {}, `${rq.got}/${rq.need}`),
      );
    });
    const interactive = canChoose && c.state === 'wait' && !ready;
    const selected = fl.priorityOrder === c;
    const label = isPacking ? '待系带' : ready ? `备好+${FLOWER_PREP_BONUS}` : selected ? '★ 优先' : `${u.icon}${u.short}`;
    const attrs = interactive ? {
      type: 'button',
      'data-fl-priority': String(c.slot),
      'aria-pressed': String(selected),
      title: selected ? '再点一次取消优先' : `先给${c.who}配花`,
      onclick: () => fl.prioritizeOrder(c),
    } : {};
    const card = h(interactive ? 'button' : 'div', {
      ...attrs, class: `fl3-order-card ${isPacking ? 'is-packing' : ready ? 'is-ready' : ''} ${c.justFed ? 'is-fed' : ''}`,
    },
      h('div', { class: 'fl3-order-top' },
        timer, h('span', { class: 'fl3-who' }, c.who || '镇民'),
        h('span', { class: `fl-use fl3-use-tag use-${u.id}` }, label),
      ),
      h('div', { class: 'fl3-req-list' }, ...reqNodes),
    );
    c.justFed = false;
    c.cardEl = card;
    return card;
  });
  fl.orderListEl.replaceChildren(...cards);
  if (canChoose) focused?.cardEl?.focus({ preventScroll: true });
}

// 右侧园艺工具架（3 件马卡龙高频爽快道具，全部标准 <button> >= 44×44px）
export function buildFlowerSide(fl) {
  const mkBooster = (kind, icon, label, sub) => {
    const countEl = h('em', { class: 'fl3-booster-cnt' }, '×1');
    const subEl = h('small', { class: 'fl3-booster-sub' }, sub);
    const fillEl = kind === 'rainbow' ? h('i', { class: 'fl3-dew-fill' }) : null;
    const attrs = {
      type: 'button',
      class: `btn fl3-booster is-${kind}`,
      'data-fl-booster': kind,
      onclick: () => fl.handleBoosterTap(kind),
    };
    if (kind === 'shovel') attrs['data-fl-shears'] = '1';
    const btn = h('button', attrs,
      h('span', { class: 'fl3-booster-ico', 'aria-hidden': 'true' }, fillEl, hudArt(icon)),
      h('span', { class: 'fl3-booster-copy' },
        h('b', { class: 'fl3-booster-name' }, label),
        subEl,
      ),
      countEl,
    );
    return { btn, countEl, subEl, fillEl };
  };

  fl.boosterUi = {
    rainbow: mkBooster('rainbow', 'splash', '花露', '全盘同色清扫'),
    shovel: mkBooster('shovel', 'cut', '金剪', '点选3×3清障'),
    shuffle: mkBooster('shuffle', 'wave', '春风', '洗牌送条纹花'),
  };
  fl.capBadgeEl = h('span', { class: 'fl3-cap-badge' }, `上限 ${fl.boosterCap}`);
  fl.shearsBtn = fl.boosterUi.shovel.btn;

  fl.rightShelfEl = h('aside', { class: 'fl3-shelf-right', 'aria-label': '园艺工具架' },
    h('div', { class: 'fl3-rack-head' },
      h('span', { class: 'fl3-rack-title' }, '🧰 园艺工具架'),
      fl.capBadgeEl,
    ),
    h('div', { class: 'fl3-booster-list' },
      fl.boosterUi.rainbow.btn,
      fl.boosterUi.shovel.btn,
      fl.boosterUi.shuffle.btn,
    ),
  );
  return fl.rightShelfEl;
}

export function syncFlowerShearsBtn(fl) {
  if (!fl.boosterUi) return;
  const { rainbow, shovel, shuffle } = fl.boosterUi;
  if (fl.capBadgeEl) fl.capBadgeEl.textContent = `上限 ${fl.boosterCap}`;

  const dewPct = clamp((fl.dewCharge || 0) / DEW_JAR_MAX, 0, 1);
  rainbow.fillEl.style.setProperty('--dew', Math.round(dewPct * 100) + '%');
  const rbCount = fl.boosters?.rainbow || 0;
  const rbReady = rbCount > 0 || (fl.dewCharge || 0) >= DEW_JAR_MAX;
  rainbow.countEl.textContent = rbCount > 0 ? `×${rbCount}` : `${Math.round(dewPct * 100)}%`;
  const preferred = FLOWER_META[fl.priorityFlower?.()];
  const target = preferred ? `清扫${preferred.name}` : '清扫最多的一种花';
  rainbow.btn.title = `${target}，配齐后再做一次三连交单`;
  rainbow.btn.setAttribute('aria-label', `花露，${rainbow.btn.title}，${rainbow.countEl.textContent}`);
  const sweep = preferred ? `清${preferred.name}` : '清扫同色';
  rainbow.subEl.textContent = rbReady ? sweep : `${fl.dewCharge || 0}/${DEW_JAR_MAX}`;
  rainbow.btn.disabled = !rbReady;
  rainbow.btn.classList.toggle('is-ready', rbReady);

  const shCount = fl.boosters?.shovel || 0;
  const cd = Math.ceil(fl.shearsCd || 0);
  const sharedMode = Boolean(fl.coop || fl.net);
  const canShared = sharedMode && cd <= 0;
  shovel.btn.classList.toggle('is-armed', Boolean(fl.armedShovel));
  setAttribute(shovel.btn, 'aria-pressed', Boolean(fl.armedShovel));
  if (fl.armedShovel) {
    shovel.countEl.textContent = '点选';
    shovel.subEl.textContent = '再点自剪';
    shovel.btn.disabled = false;
  } else if (shCount > 0) {
    shovel.countEl.textContent = `×${shCount}`;
    shovel.subEl.textContent = '点格清障';
    shovel.btn.disabled = false;
  } else if (sharedMode) {
    shovel.countEl.textContent = cd > 0 ? `${cd}s` : '共用';
    shovel.subEl.textContent = cd > 0 ? '冷却中' : '点格清障';
    shovel.btn.disabled = !canShared;
  } else {
    shovel.countEl.textContent = '×0';
    shovel.subEl.textContent = '已用完';
    shovel.btn.disabled = true;
  }

  const sfCount = fl.boosters?.shuffle || 0;
  shuffle.countEl.textContent = `×${sfCount}`;
  shuffle.subEl.textContent = sfCount > 0 ? '重排添花' : '已用完';
  shuffle.btn.disabled = sfCount <= 0;
}

export function buildFlowerTip(fl) {
  fl.bannerEl = h('div', { class: 'fl3-banner' },
    h('span', { class: 'fl3-banner-tag', 'data-fl-banner': '1' }, '✨ 相邻互换凑 3 连，4 连条纹 · T/L 花篮 · 5 连七彩花冠'),
  );
  return fl.bannerEl;
}

export function mountFlowerHudElements(fl) {
  fl.hudEl.classList.add('flower', 'fl3-hud');
  buildFlowerGuide(fl);
  buildFlowerTip(fl);
  buildFlowerSide(fl);

  fl.boardEl = h('div', {
    class: 'mboard fl3-board', 'data-fl-board': '1', role: 'grid',
    'aria-label': '花田，用方向键移动，回车或空格选两格交换，退出键取消',
    'aria-colcount': COLS, 'aria-rowcount': ROWS,
  });
  const rows = Array.from({ length: ROWS }, () => h('div', { class: 'fl3-row', role: 'row' }));
  fl.boardEl.append(...rows);
  fl.cellEls = Array.from({ length: CELLS }, (_, i) => {
    const c = h('div', {
      class: 'mcell fl3-cell', role: 'gridcell', tabindex: i ? -1 : 0,
      'data-fl-cell': String(i), 'aria-colindex': i % COLS + 1,
    });
    rows[Math.floor(i / COLS)].append(c);
    return c;
  });

  fl.replyToastEl = h('div', { class: 'fl-replytoast fl3-replytoast', hidden: true });
  fl.centerColEl = h('div', { class: 'fl3-center' }, fl.bannerEl, fl.boardEl);

  // 同机双人右侧 P2 包装台（单人或远程联机下隐藏）
  fl.packWrapBtns = ['paper', 'box'].map((w) => h('button', {
    type: 'button',
    class: 'btn fl3-wrap-btn',
    'data-fl-pack-wrap': w,
    onclick: () => pickFlowerPackWrap(fl, w),
  }, h('i', { class: 'florist-paper', 'aria-hidden': 'true' }), h('b', {}, w === 'box' ? '礼盒' : '素纸')));
  fl.packNeedleEl = h('i', { class: 'florist-marker' });
  const tieZone = h('span', { class: 'florist-ribbon', 'aria-hidden': 'true',
    style: { '--start': TIE_MIN * 100 + '%', '--span': (TIE_MAX - TIE_MIN) * 100 + '%' } },
    h('i', { class: 'florist-center' }), fl.packNeedleEl);
  fl.packQueueEl = h('div', { class: 'fl3-pack-queue' });
  fl.packTieBtn = h('button', {
    type: 'button',
    class: 'btn primary fl-pack-tie',
    'data-fl-pack-tie': '1',
    onclick: () => tieFlowerPack(fl),
    title: '蝴蝶结对准金扣时，轻点系丝带交单',
  }, tieZone, h('span', {}, '系丝带'));
  fl.packEl = h('section', { class: 'fl-pack fl3-pack-box', 'data-fl-pack': '1', hidden: !fl.coop },
    h('div', { class: 'fl-pack-head' },
      h('b', {}, '搭档花篮'),
      h('span', { class: 'fl-pack-keys' }, 'J/K选纸 · L捆扎'),
    ),
    fl.packQueueEl,
    h('div', { class: 'fl-pack-wraps' }, ...fl.packWrapBtns),
    fl.packTieBtn,
  );
  fl.rightShelfEl.append(fl.packEl);

  fl.layoutEl = h('div', { class: 'fl3-stage-grid' },
    fl.guideEl,
    fl.centerColEl,
    fl.rightShelfEl,
  );
  fl.hudEl.append(fl.layoutEl, fl.replyToastEl);
}

export function syncFlowerHud(fl) {
  if (!fl.cellEls) return;
  for (let i = 0; i < CELLS; i++) renderFlowerCell(fl, i);
  renderFlowerOrders(fl);
  syncFlowerShearsBtn(fl);
  if (fl.coop) renderFlowerPack(fl);
  syncFlowerTableModels(fl);
  syncFlowerPackStand3D(fl);
}

export function showFlowerReply(fl, resident, flowerId) {
  const res = residentOf(resident);
  const fMeta = FLOWER_META[flowerId] || MACARON_FLOWERS[0];
  const entry = { who: res.name, icon: res.icon, flower: fMeta.id, text: res.reply, at: Date.now() };
  fl.replies = [...(fl.replies || []).slice(-5), entry];
  if (!fl.replyToastEl) return;
  fl.replyToastEl.textContent = `${res.icon} ${res.name}：“${res.reply}”`;
  fl.replyToastEl.hidden = false;
  fl.replyHideAt = (fl.elapsed || 0) + 3.6;
}

export function considerFlowerMemorial(fl, { flower, lv = 4, use = 'birthday', wrap = 'paper', resident = '诺诺伊', score = 24 } = {}) {
  const fMeta = FLOWER_META[flower] || MACARON_FLOWERS[0];
  fl.bestFlowerSpecies = fMeta.id;
  if (fl.bestCard && score < fl.bestCard.score) return fl.bestCard;
  fl.bestCard = {
    v: 1,
    flower: fMeta.id,
    lv: clamp(Math.round(lv), 1, 5),
    name: `${fMeta.name}${wrap === 'box' ? '缎带礼盒' : '花束'}`,
    use: useOf(use).id,
    wrap: wrap === 'box' ? 'box' : 'paper',
    resident: String(resident || '诺诺伊').slice(0, 12),
    score: Math.max(1, Math.round(score)),
    at: Date.now(),
  };
  return fl.bestCard;
}

// 统一弹窗容器：查看 6 种马卡龙花语特性 + 三类花礼用途 + 本局/上局纪念卡 + 家园花瓶摆放 + 居民回信
export function closeFlowerPanel(fl) {
  if (fl?.panelEl) {
    fl.panelEl.remove();
    fl.panelEl = null;
  }
}

export function openFlowerPanel(fl, title, bodyNodes) {
  closeFlowerPanel(fl);
  const closeBtn = h('button', {
    type: 'button',
    class: 'btn fl-panel-close',
    'data-fl-close': '1',
    'aria-label': '关闭花谱面板',
    onclick: () => closeFlowerPanel(fl),
  }, '✕');
  const card = h('div', { class: 'fl-panel-card', onclick: (e) => e.stopPropagation() },
    h('div', { class: 'fl-panel-head' }, h('h2', {}, title), closeBtn),
    ...bodyNodes,
  );
  fl.panelEl = h('div', { class: 'fl-panel', onclick: () => closeFlowerPanel(fl) }, card);
  (fl.hudEl || ui.root).append(fl.panelEl);
  return fl.panelEl;
}

export function placeFlowerInHomeVase(fl, speciesId) {
  const fMeta = FLOWER_META[speciesId] || FLOWER_META[fl?.bestCard?.flower] || MACARON_FLOWERS[0];
  S.flowerVase = fMeta.id;
  save();
  audio.sfx('harvest');
  return fMeta.id;
}

export function openFlowerTraitsPanel(fl) {
  const card = fl?.bestCard || readStoredFlowerCard();
  const replies = (fl?.replies?.length ? fl.replies : (Array.isArray(S.flowerReplies) ? S.flowerReplies : [])).slice(-4);
  const vaseBtn = card ? h('button', {
    type: 'button',
    class: 'btn primary fl-opt',
    'data-fl-vase': card.flower,
    onclick: (e) => {
      const id = placeFlowerInHomeVase(fl, card.flower);
      e.currentTarget.querySelector('b').textContent = `🏡 已摆进家园花瓶：${FLOWER_META[id].name}`;
    },
  }, h('img', { src: mergeIco(card.flower, card.lv), alt: '' }), h('div', {},
    h('b', {}, S.flowerVase === card.flower ? `🏡 已摆进家园花瓶：${FLOWER_META[card.flower]?.name}` : `🏡 将「${card.name}」摆进家园花瓶`),
    h('em', {}, `${useOf(card.use).icon}${useOf(card.use).name} · 送给${card.resident} · 价值 ${card.score}`),
  )) : h('p', { class: 'fl-fine' }, '完成首份顾客花束心愿单后，将自动生成专属花礼纪念卡～');

  return openFlowerPanel(fl, '📖 花语消消乐手账与纪念卡', [
    !fl.net && !fl.coop ? h('p', { class: 'fl-fine' }, '点心愿单优先配花，提示和花露会瞄准缺少的颜色。再点取消。') : null,
    h('p', { class: 'fl-fine' }, `花露、金剪和大喵帮你备花。配齐的客人会安心等候，再做一次三连就能一起交单，每束另加 ${FLOWER_PREP_BONUS} 分。`),
    h('p', { class: 'fl-fine' }, '手动三连得 12 分。多消、连消和特效合计最多加 18 分，晨露另加 3 分，除草另加 6 分。每手充能最多 6 点，攒满 18 点得一瓶花露。'),
    fl.net ? h('p', { class: 'fl-fine' }, '双机花束按搭档的包装品质、偏好和连单计分，单机婚礼与礼盒加成不叠加。') : null,
    fl.activeRule === 'dew' ? h('p', { class: 'fl-fine' }, '晨露花期手动合成的特效花，每束额外加 2 分，每手最多再加 4 分。') : null,
    h('p', { class: 'fl-fine' }, '排成 4 朵得条纹花束，清扫整行或整列。T/L 形花篮炸开九宫格。5 朵连直线得七彩花冠，换走全盘同色花。'),
    h('h3', { class: 'fl-h3' }, '🎀 三类花礼心意用途（对上偏爱花色 +25% 奖赏）'),
    h('div', { class: 'fl3-use-grid' }, ...USES.map((u) => h('div', { class: 'fl-trait' },
      h('b', {}, `${u.icon} ${u.name}`),
      h('small', {}, u.desc),
    ))),
    h('h3', { class: 'fl-h3' }, '🌷 六色奶油马卡龙花材图鉴'),
    h('div', { class: 'fl3-trait-grid' }, ...MACARON_FLOWERS.map((f) => h('div', { class: 'fl-trait' },
      h('div', { class: 'fl3-trait-row' }, h('img', { src: flowerTileArt[f.id] || flowerIco(f.id), alt: '' }), h('b', {}, f.name)),
      h('small', {}, f.trait),
    ))),
    h('h3', { class: 'fl-h3' }, '💌 最佳花礼纪念卡与居民回信'),
    vaseBtn,
    replies.length
      ? h('div', { class: 'fl-replies' }, ...replies.map((r) => h('div', { class: 'fl-reply' }, `${r.icon || '🌸'} ${r.who}：${r.text}`)))
      : null,
  ]);
}

export const openFlowerMemorial = (fl) => openFlowerTraitsPanel(fl);

// ——— 同机双人（P1 消消乐集花 + P2 选纸系丝带）———
const TIE_MIN = .36;
const TIE_MAX = .64;
export function computeFlowerPackNeedle(elapsed = 0) {
  const x = (Math.max(0, elapsed) * 1.15) % 2;
  return x <= 1 ? x : 2 - x;
}

export function pickFlowerPackWrap(fl, wrap) {
  if (!fl) return;
  fl.packWrap = wrap === 'box' ? 'box' : 'paper';
  audio.sfx('paper');
  renderFlowerPack(fl);
}

export function renderFlowerPack(fl) {
  if (!fl?.packEl) return;
  fl.packEl.hidden = !fl.coop;
  if (!fl.coop) return;
  const q = fl.packQueue || [];
  fl.packWrapBtns?.forEach((btn) => {
    const selected = btn.dataset.flPackWrap === (fl.packWrap || 'paper');
    setClass(btn, 'on', selected);
    setAttribute(btn, 'aria-pressed', selected);
  });
  if (!q.length) {
    fl.packQueueEl.replaceChildren(h('div', { class: 'fl-pack-job is-empty' }, '等花材送来'));
    if (fl.packTieBtn) fl.packTieBtn.disabled = true;
    return;
  }
  if (fl.packTieBtn) fl.packTieBtn.disabled = false;
  const first = q[0];
  const paper = useOf(first.use).preferWrap === 'box' ? '礼盒' : '素纸';
  fl.packQueueEl.replaceChildren(h('div', {
    class: 'fl-pack-job', title: q.map(job => job.who + ' · ' + useOf(job.use).short).join('、'),
  }, h('img', { src: flowerTileArt[first.mainSpecies] || mergeIco(first.mainSpecies, 4), alt: '' }),
  h('span', {}, first.who, ' · ', paper), q.length > 1 ? h('b', {}, '+' + (q.length - 1)) : null));
}

export function queueFlowerPack(fl, customer) {
  fl.packQueue = fl.packQueue || [];
  if (fl.packQueue.length >= PACK_CAP) return false;
  const mainSpecies = customer.reqs?.[0]?.t || 'rose';
  fl.packQueue.push({
    id: `pk${++fl.nextJobId}`,
    customer,
    mainSpecies,
    use: customer.use,
    who: customer.who,
    baseCoins: customer.baseCoins || 26,
  });
  customer.state = 'pack';
  fl.packWrap = useOf(customer.use).preferWrap;
  renderFlowerPack(fl);
  renderFlowerOrders(fl);
  syncFlowerPackStand3D(fl);
  return true;
}

export function tieFlowerPack(fl) {
  if (!fl?.coop || !fl.packQueue?.length) return false;
  const job = fl.packQueue.shift();
  const pos = computeFlowerPackNeedle(fl.elapsed || 0);
  const inGood = pos >= TIE_MIN && pos <= TIE_MAX;
  const prefer = useOf(job.use).preferWrap;
  const wrapMatch = (fl.packWrap || 'paper') === prefer;
  const mult = (inGood ? 1.25 : 1.05) * (wrapMatch ? 1.15 : 1);
  fl.completeCustomerOrder(job.customer, { wrap: fl.packWrap || 'paper', packMult: mult });
  renderFlowerPack(fl);
  syncFlowerPackStand3D(fl);
  return true;
}

// ——— 双机联机（P1 房主消消乐 + P2 远程五步 3D 包装台 FlowerPackGame）———
export function buildFlowerNetHostState(fl) {
  const jobs = (fl.netJobs || []).slice(0, PACK_CAP).map((j) => ({
    id: j.id,
    items: j.items,
    use: j.use,
    who: j.who || '',
  }));
  return {
    phase: fl.state === 'over' ? 'over' : 'play',
    time: clamp(Number(fl.time ?? fl.timeLeft) || 0, 0, 600),
    ribbon: clamp(Math.round(fl.ribbonStock ?? 4), 0, 9),
    shearsCd: clamp(Number(fl.shearsCd) || 0, 0, 60),
    score: clamp(Math.round(fl.score || 0), 0, 1e7),
    jobs,
    done: (fl.netDoneIds || []).slice(-16),
    summary: fl.state === 'over' ? { packs: fl.netPackedCount || 0, bonus: fl.netBonusCoins || 0 } : null,
  };
}

export function handleFlowerNetEvent(fl, ev) {
  if (!ev || typeof ev !== 'object' || fl.state !== 'play') return false;
  if (ev.type === 'closed') {
    fl.bannerText?.('📡 联机搭档已离开，剩余花束转为单人直交');
    flushFlowerPacks(fl);
    return true;
  }
  const s = ev.type === 'state' ? ev.state : null;
  if (!s) return false;
  fl.netDoneSet = fl.netDoneSet || new Set();
  let dirty = false;

  for (const act of s.actions || []) {
    if (act.type !== 'shears' || act.seq <= (fl.netShearsSeq || 0)) continue;
    fl.netShearsSeq = act.seq;
    if ((fl.shearsCd || 0) <= 0) {
      fl.shearsCd = SHEARS_CD;
      fl.runSharedShearsBurst();
      dirty = true;
    }
  }

  for (const r of s.results || []) {
    if (!r?.id || fl.netDoneSet.has(r.id)) continue;
    fl.netDoneSet.add(r.id);
    fl.netDoneIds = [...(fl.netDoneIds || []), r.id];
    const idx = (fl.netJobs || []).findIndex((j) => j.id === r.id);
    if (idx >= 0) {
      const [job] = fl.netJobs.splice(idx, 1);
      if (r.wrap === 'box' && (fl.ribbonStock || 0) > 0) fl.ribbonStock--;
      const mult = packMultiplier(r, useOf(job.use).preferWrap, job.use, { synergy: true, streak: fl.netPackedCount || 0 });
      const before = fl.score || 0;
      fl.completeCustomerOrder(job.customer, { wrap: r.wrap === 'box' ? 'box' : 'paper', packMult: mult });
      const gained = Math.max(0, (fl.score || 0) - before);
      fl.netPackedCount = (fl.netPackedCount || 0) + 1;
      fl.netPacks = fl.netPackedCount;
      fl.netBonusCoins = (fl.netBonusCoins || 0) + Math.max(0, gained - (job.customer?.baseCoins || 20));
    }
    dirty = true;
  }

  if (dirty) {
    syncFlowerPackStand3D(fl);
    syncFlowerShearsBtn(fl);
    fl.publishNet();
  }
  return dirty;
}

export function flushFlowerPacks(fl) {
  while (fl.packQueue?.length) {
    const job = fl.packQueue.shift();
    if (job?.customer && job.customer.state !== 'done') {
      fl.completeCustomerOrder(job.customer, { wrap: 'paper', packMult: 1, silent: true });
    }
  }
  while (fl.netJobs?.length) {
    const job = fl.netJobs.shift();
    if (job?.customer && job.customer.state !== 'done') {
      fl.completeCustomerOrder(job.customer, { wrap: 'paper', packMult: 1, silent: true });
    }
  }
}

export function showFlowerBubble(fl, c) {
  if (!c?.ch) return;
  const u = useOf(c.use);
  const icons = (c.reqs || []).map((r) => h('span', { class: 'fl3-bub-req' },
    h('img', { src: flowerTileArt[r.t] || flowerIco(r.t), alt: FLOWER_META[r.t]?.name || '鲜花' }),
    h('small', {}, `×${r.need}`),
  ));
  const bub = h('div', { class: 'bubble fl3-bubble' },
    h('span', { class: 'fl-use-row' }, `${u.icon}${u.short}`, ...icons),
  );
  c.bubble = bub;
  (fl.bubblesEl || fl.hudEl)?.append(bub);
}

export function computeFlowerStageTrialStatus(fl, dir) {
  if (!dir?.trial) return null;
  const t = dir.trial;
  const cur = Math.min(t.need, Number(fl[t.metric] || 0));
  return { label: t.label, current: cur, target: t.need, done: cur >= t.need, text: `${t.label} ${cur}/${t.need}` };
}

export function buildFlowerResultLines(fl) {
  const waiting = (fl.customers || []).filter(flowerOrderReady).length;
  const lines = [
    ['营业额', String(Math.round(fl.score || 0))],
    ['手动消除', `${fl.handCount || 0} 手`],
    ['消除花朵', `${fl.totalMatched || 0} 朵（特效 ${fl.specialsMade || 0} 束）`],
    ['花束心愿单', `${fl.delivered || 0} 份`],
    ['最高连击', `×${fl.maxCombo || 0}`],
  ];
  if (fl.preparedCount) lines.push(['工具备花', `${fl.preparedCount} 束 · 基础加分 ${fl.preparedCount * FLOWER_PREP_BONUS}`]);
  if (waiting) lines.push(['还差一次三连', `${waiting} 份已备好，尚未交单`]);
  if (fl.netPacks) lines.push(['搭档联机打包', `${fl.netPacks} 份 · 追加 +${fl.netBonusCoins || 0}`]);
  if (fl.weeded) lines.push(['清理花圃杂草', `${fl.weeded} 丛`]);
  if (fl.bestCard) lines.push(['最佳纪念花礼', `${fl.bestCard.name}（送给${fl.bestCard.resident}）`]);
  return lines;
}

export function buildFlowerReviewTip(fl) {
  if (fl.customers?.some(flowerOrderReady)) return '花材已备好时，再做一次三连就能把这些花束一起交出去。';
  if (!fl.specialsMade) return '四朵连直线能做条纹花束，凑成 T 形或 L 形能做花篮。';
  return '先点想照顾的客人，再用花露补齐颜色。一次三连就能送出备好的花束。';
}

// 兼容导出位（静态导出门禁保底，无死代码堆砌）
export const setFlowerSideOpen = () => {};
export const syncFlowerTipButtons = () => {};
export const describeFlowerCell = (_fl, idx) => nameOf(_fl?.board?.[idx]);
export const renderFlowerTip = (fl) => renderFlowerOrders(fl);
export const swapFlowerHoldSlot = () => false;
export const toggleFlowerLock = () => false;
export const toggleFlowerKeep = () => false;
export const openFlowerSeedPanel = (fl) => openFlowerTraitsPanel(fl);
export const chooseFlowerSeedTarget = () => false;
export const openFlowerWrapPanel = (fl) => openFlowerTraitsPanel(fl);
export const chooseFlowerWrap = () => false;
export const renderFlowerPips = (fl) => syncFlowerShearsBtn(fl);
