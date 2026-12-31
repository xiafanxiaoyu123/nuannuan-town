// 奇妙料理屋 (BistroGame) —— 纸面票据栏、胶囊店务船坞、3D 工位浮标、点拖交互与复盘面板子模块
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { h, clamp } from '../core/util.js';
import { icon } from '../core/icon-renderer.js';
import { fitBistroCamera, bistroStationNode, dishModel, ingredientModel } from './bistro-decor.js';
import { BISTRO_AUTO_COST, BISTRO_REROLL_COST, chooseBistroFranchisePerk } from './bistro-rogue.js';
import { mountWorldLayer, addWorldTag, layoutWorldTags, worldBounds, pickAt, attachTouchPointer } from './touch-stations.js';
import { BISTRO_LEVELS } from '../shared/bistro-levels.js';
import { ui, svg } from '../ui/ui.js';
import { setAttribute, setProperty } from '../ui/components/presentation.js';

export const BISTRO_INGS = [
  { id: 'meat', name: '鲜嫩肉饼', short: '肉饼', icon: '🥩', color: '#e26a5a' },
  { id: 'shrimp', name: '海湾鲜虾', short: '鲜虾', icon: '🍤', color: '#ff9d5c' },
  { id: 'tomato', name: '阳光番茄', short: '番茄', icon: '🍅', color: '#f0544f' },
  { id: 'greens', name: '脆甜生菜', short: '生菜', icon: '🥬', color: '#6fcf9f' },
  { id: 'cheese', name: '奶香芝士', short: '芝士', icon: '🧀', color: '#ffd24a' },
];
export const BISTRO_RECIPES = [
  { id: 'tomato_soup', name: '阳光番茄浓汤', icon: '🍅🍲', foodKey: 'tea', ings: ['tomato', 'greens'], price: 28, color: '#f0544f' },
  { id: 'steak_plate', name: '香煎肉排拼盘', icon: '🥩🥗', foodKey: 'cake', ings: ['meat', 'greens'], price: 34, color: '#e26a5a' },
  { id: 'shrimp_bisque', name: '黄金鲜虾烩饭', icon: '🍤🍅', foodKey: 'donut', ings: ['shrimp', 'tomato'], price: 40, color: '#ff9d5c' },
  { id: 'surf_turf', name: '海陆双拼大餐', icon: '🥩🍤', foodKey: 'sundae', ings: ['meat', 'shrimp'], price: 48, color: '#d48a42' },
];
export const BISTRO_COLD = { id: 'garden_platter', name: '田园冷拼', icon: '🥗❄️', foodKey: 'macaron', ings: ['cheese', 'greens'], price: 32, color: '#6fcf9f', craft: 'cold', note: '免火：芝士与生菜两块案板都切好后按 B 装冷盘' };
export const BISTRO_SAUCE = { id: 'sauce_roast', name: '酱香炙肉', icon: '🥩🥣', foodKey: 'cake', ings: ['meat', 'tomato'], price: 44, color: '#d48a42', craft: 'sauce', note: '最后淋酱：装盘后趁热按 K 加酱，价值再抬一档' };
export const BISTRO_CRAFT_RECIPES = [BISTRO_COLD, BISTRO_SAUCE];
export const BISTRO_GATE = { period: 9, open: 4.5 };
export const BISTRO_PARTY_WINDOW = 8;
const BISTRO_DAY_LEN = 24;

export const BISTRO_THEMES = [
  { id: 'terrace', name: '阳光露台厨房', note: '中央料理岛台 · 隔空抛投免绕路' },
  { id: 'windmill', name: '旋转风车中岛', note: '每6秒轮换切配/烹饪加速窗口' },
  { id: 'harbor', name: '悠然渔港甲板', note: '平稳窗口抛投额外+4分' },
  { id: 'magic', name: '星梦传送带工坊', note: '传送带自动切配，热菜保温更久' },
];
export const AI_ROLES = [
  { id: 'prep', icon: 'knife', label: 'AI副厨：备菜切配' },
  { id: 'cook', icon: 'flame', label: 'AI副厨：看火装盘' },
  { id: 'wash', icon: 'bubbles', label: 'AI副厨：洗碗传菜' },
];

const ING_SHORT = Object.fromEntries(BISTRO_INGS.map((x) => [x.id, x.short]));
const DRAFT_CAT_ICONS = { dish: 'chef', device: 'gear', guest: 'bell', hazard: 'flame' };
const PERK_UI = {
  golden_menu: { icon: 'sparkles', label: '传世金箔菜单' },
  auto_busser: { icon: 'bot', label: '发条清台管家' },
  vip_red_carpet: { icon: 'star', label: '红毯迎宾道' },
};
const BLOCK_HINTS = {
  '切配>抛投': '切好后按 E 隔空抛投进锅', '烹饪>装盘': '提前按 V 洗出净盘候锅', '洗碗>装盘': '可装自动洗碗或让 AI 管洗碗',
  '淋酱>上菜': '炙肉装盘后趁热按 K 淋酱', '装盘>上菜': '留意传菜闸门开启窗口按 Space',
};
const DRAGGABLE = new Set(['crate', 'board', 'stove', 'plate']);
const tileBtn = (cls, attrs, ...kids) => h('button', { type: 'button', class: `${cls} bento-tile`.trim(), ...attrs }, ...kids);

function bindRovingArrows(bistro, getGroup) {
  return (e) => {
    if (bistro.coop || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const grp = getGroup(e);
    if (!grp) return;
    const btns = [...grp.querySelectorAll('button:not(:disabled)')];
    const idx = btns.indexOf(e.target?.closest?.('button'));
    if (idx < 0 || btns.length < 2) return;
    e.preventDefault();
    btns[(idx + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true });
    audio.sfx('tab');
  };
}

// 签名缓存式图标文案写入：状态未变时不重复创建 SVG/IMG 节点，避免每帧 DOM 抖动
function setIconContent(el, sig, ...nodes) {
  if (!el || el._icoSig === sig) return;
  el._icoSig = sig;
  const clean = nodes.flat().filter((n) => n !== null && n !== false && n !== undefined && n !== '');
  el.replaceChildren(...clean);
}

function dishIcoNode(recipeId) {
  const model = BISTRO_RECIPES.find(r => r.id === recipeId) || { id: recipeId };
  const src = icon('bistro:dish:' + recipeId, () => dishModel(model), { yaw: .35, pitch: .72 });
  return src ? h('img', { class: 'bistro-food-ico', src, alt: '', 'aria-hidden': 'true' }) : svg('chef');
}

function ingIcoNode(ingId) {
  const src = icon('bistro:ing:' + ingId, () => ingredientModel(ingId), { yaw: .45, pitch: .5 });
  return src ? h('img', { class: 'bistro-food-ico', src, alt: '', 'aria-hidden': 'true' }) : svg('knife');
}

function formatLevelTraits(level) {
  if (!level) return '';
  const tags = [];
  if (level.boss) tags.push('主厨大考');
  if (level.divided) tags.push('双区隔断');
  if (level.fire) tags.push('灶火易燃');
  if (level.gate) tags.push('升降闸门');
  return tags.join(' · ');
}

export function syncBistroCoopPill(bistro) {
  if (!bistro?.coopEl) return;
  bistro.coopEl.classList.toggle('active', !!bistro.coop);
  setIconContent(bistro.coopEl, bistro.coop ? 'coop:1' : 'coop:0', svg(bistro.coop ? 'users' : 'bot'),
    bistro.coop ? '双人同乐 ' : '搭档协力 ', h('b', {}, bistro.coop ? 'P1+P2' : 'AI辅助'));
}

export function syncBistroCandyHud(bistro) {
  if (!bistro?.candyBtn) return;
  const st = bistro.candyStock ?? 3, cd = Math.ceil(bistro.candyCd || 0);
  const hasCust = (Array.isArray(bistro.customers) && bistro.customers.some(Boolean)) || (bistro.orders || []).some(Boolean);
  const label = cd > 0 ? `迎宾糖果 ×${st} (${cd}s)` : `迎宾糖果 ×${st} (H)`;
  setIconContent(bistro.candyBtn, `candy:${st}:${cd}`, svg('candy'), label);
  bistro.candyBtn.disabled = st <= 0 || cd > 0;
  bistro.candyBtn.classList.toggle('idle', !hasCust);
  bistro.candyBtn.dataset.bistroCandyStock = String(st);
}

function mountFranchiseAndDeliveryWidgets(bistro) {
  if (!Array.isArray(bistro.activeFranchisePerks)) bistro.activeFranchisePerks = [];
  if (!Array.isArray(bistro.deliveryOrders)) bistro.deliveryOrders = [];
  bistro.activateFranchisePerk = (perkId) => chooseBistroFranchisePerk(bistro, perkId);
  bistro.spawnDeliveryOrder = (dishId = bistro.recipes?.[0]?.id) => BISTRO_LEVELS.spawnDeliveryOrder(bistro, dishId);
  bistro.completeDeliveryOrder = (orderId, dish) => BISTRO_LEVELS.completeDeliveryOrder(bistro, orderId, dish);

  const perks = Object.values(BISTRO_LEVELS.franchisePerks || {});
  bistro.franchisePerkBtns = perks.map((perk) => {
    const meta = PERK_UI[perk.id] || { icon: 'sparkles', label: perk.name };
    return tileBtn('bistro-franchise-perk', {
      'data-bistro-franchise-perk': perk.id, 'data-bistro-perk': perk.id,
      title: `${meta.label}：${perk.desc}（每局三选一锁定）`, onclick: () => bistro.activateFranchisePerk(perk.id),
    }, svg(meta.icon), meta.label);
  });
  bistro.franchiseEl = h('span', {
    class: 'bistro-franchise-badges', 'data-bistro-franchise': 'ready', title: '特许经营跨局黄金传承卡（每局三选一锁定）',
  }, ...bistro.franchisePerkBtns);
  bistro.deliveryBtn = tileBtn('bistro-delivery-btn', {
    'data-bistro-delivery': 'idle',
    title: '闪送急单：18 秒内做好并上菜，营业额 +20，厨房预算 +35，无尽打烊再领 35 噗灵。超时记差评',
    onclick: () => {
      const ord = bistro.deliveryOrder;
      if (ord && !ord.completed && !ord.expired) {
        audio.sfx('error');
        bistro.floatAt({ x: 0, y: 2.9, z: -1 }, '急单配送中：做好这道菜并上菜才算送达', 'bad');
        return;
      }
      bistro.spawnDeliveryOrder(bistro.recipes?.[0]?.id || 'tomato_soup');
    },
  }, svg('scooter'), '闪送急单 35 噗灵 · 20 分');
}

function syncFranchiseAndDeliveryWidgets(bistro) {
  if (bistro.franchiseEl) {
    const chosen = bistro.franchiseChoice || bistro.activeFranchisePerks?.[0] || null;
    if (chosen) { bistro.franchiseChoice = chosen; bistro.activeFranchisePerks = [chosen]; }
    const active = chosen ? [chosen] : [];
    const perks = Object.values(BISTRO_LEVELS.franchisePerks || {});
    const activeDescs = perks.filter((p) => active.includes(p.id)).map((p) => `${(PERK_UI[p.id]?.label || p.name)}(${p.desc})`);
    bistro.franchiseEl.dataset.bistroFranchise = active.length ? active.join(',') : 'ready';
    bistro.franchiseEl.dataset.activeCount = String(active.length);
    bistro.franchiseEl.dataset.perkSummary = activeDescs.join(' · ') || '未激活';
    bistro.franchiseEl.title = activeDescs.length ? `本局传承已锁定：${activeDescs[0]}` : '特许经营黄金传承卡（每局三选一锁定）';
    (bistro.franchisePerkBtns || []).forEach((btn, idx) => {
      const perk = perks[idx];
      if (!perk) return;
      const meta = PERK_UI[perk.id] || { icon: 'sparkles', label: perk.name };
      const on = chosen === perk.id, lockedOut = !!chosen && !on;
      btn.disabled = !!chosen;
      btn.classList.toggle('on', on);
      btn.classList.toggle('locked-out', lockedOut);
      btn.dataset.active = on ? '1' : '0';
      btn.dataset.perkState = on ? 'locked' : lockedOut ? 'disabled' : 'choice';
      btn.setAttribute('aria-pressed', String(on));
      btn.title = on ? `${meta.label}：${perk.desc}（本局已锁定生效）`
        : lockedOut ? `${meta.label}：${perk.desc}（本局已锁定其他传承，不可叠加）`
          : `${meta.label}：${perk.desc}（三选一，点选即锁定本局）`;
      setIconContent(btn, `${perk.id}:${on ? 1 : 0}:${lockedOut ? 1 : 0}`, svg(lockedOut ? 'lock' : meta.icon), meta.label, on ? svg('check') : null);
    });
  }
  if (bistro.deliveryBtn) {
    const ord = bistro.deliveryOrder;
    if (ord && !ord.completed && !ord.expired) {
      const leftSec = Math.ceil(ord.left ?? ord.timeLimit), warn = leftSec <= 6;
      const dish = bistro.recipes.find(recipe => recipe.id === ord.dishId);
      Object.assign(bistro.deliveryBtn.dataset, {
        bistroDelivery: ord.id, deliveryStatus: 'active', deliveryDish: ord.dishId,
        deliveryLeft: String(leftSec), rewardCoins: String(ord.rewardCoins), bonusScore: String(ord.bonusScore),
      });
      setIconContent(bistro.deliveryBtn, `act:${ord.id}:${leftSec}:${warn ? 1 : 0}`,
        warn ? svg('strike') : null, svg('scooter'), `闪送急单 ${dish?.name || ord.dishId} · ${leftSec}s`);
    } else if (ord && ord.completed) {
      bistro.deliveryBtn.dataset.bistroDelivery = 'completed';
      bistro.deliveryBtn.dataset.deliveryStatus = 'completed';
      setIconContent(bistro.deliveryBtn, `done:${ord.id}`, svg('scooter'), svg('check'), `闪送急单 已送达 · 打烊 +${bistro.deliveryCoins}`);
    } else if (ord && ord.expired) {
      bistro.deliveryBtn.dataset.bistroDelivery = 'expired';
      bistro.deliveryBtn.dataset.deliveryStatus = 'expired';
      setIconContent(bistro.deliveryBtn, `exp:${ord.id}`, svg('strike'), svg('scooter'), '闪送急单 超时差评');
    } else {
      bistro.deliveryBtn.dataset.bistroDelivery = 'idle';
      bistro.deliveryBtn.dataset.deliveryStatus = 'idle';
      setIconContent(bistro.deliveryBtn, 'idle', svg('scooter'), '闪送急单 35 噗灵 · 20 分');
    }
  }
}

// ---------- 顶部纸质订单小票栏与底部店务船坞挂载 ----------
function buildOrderTicketsBar(bistro) {
  bistro.orderViews = [0, 1, 2].map((i) => {
    const name = h('b'), price = h('em'), recipe = h('div', { class: 'bistro-ticket-ings' });
    const time = h('span', { class: 'bistro-time' }), tag = h('span', { class: 'bistro-tag' });
    const starLabel = h('small', {}, '优先');
    const prio = h('span', {
      class: 'bistro-prio', role: 'button', tabindex: '0', 'data-bistro-prio': i,
      title: '标为共同优先：AI 会先备这张单的料并排队（P 切换）',
      onclick: (e) => { e.stopPropagation(); bistro.markPriority(i); },
      onkeydown: (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.stopPropagation(); e.preventDefault(); bistro.markPriority(i); } },
    }, svg('star'), starLabel);
    const button = tileBtn('bistro-ticket bento-row-card', {
      'data-bistro-ticket': i, onclick: () => bistro.serveOrder(i), title: '交付这张订单，配方必须匹配',
    }, h('div', { class: 'bistro-ticket-hd' }, h('span', { class: 'kbd' }, ['Q', 'T', 'R'][i]), name, price),
    recipe, tag, time, prio);
    return { button, name, price, recipe, time, tag, prio, starLabel };
  });
  bistro.orderBar = h('div', {
    class: 'bistro-orders bento-stat-bar',
    onkeydown: bindRovingArrows(bistro, () => bistro.orderBar),
  }, ...bistro.orderViews.map((v) => v.button));
}

function buildStrategyAndWorkControls(bistro) {
  const role = AI_ROLES[bistro.aiRoleIdx] || AI_ROLES[0];
  bistro.aiBtn = tileBtn('btn alt sm bistro-ai-btn bento-row-card', {
    onclick: () => bistro.cycleAiRole(), title: '切换单人模式下 AI 搭档副厨的优先职责（快捷键 Tab）',
  }, svg('bot'), svg(role.icon), `${role.label} (Tab)`);
  bistro.autoChopBtn = tileBtn('btn gold sm bistro-auto-btn bento-row-card', {
    'data-bistro-auto': 'chop', 'data-prep-tile': 'auto', onclick: () => bistro.chooseAuto('chop'),
    title: `本局花 ${BISTRO_AUTO_COST} 预算装自动切菜机；自动洗碗就装不了了（快捷键 U）`,
  }, svg('knife'), `自动切菜 ${BISTRO_AUTO_COST}`);
  bistro.autoWashBtn = tileBtn('btn gold sm bistro-auto-btn bento-row-card', {
    'data-bistro-auto': 'wash', 'data-prep-tile': 'auto', onclick: () => bistro.chooseAuto('wash'),
    title: `本局花 ${BISTRO_AUTO_COST} 预算装自动洗碗槽；自动切菜就装不了了（快捷键 O）`,
  }, svg('bubbles'), `自动洗碗 ${BISTRO_AUTO_COST}`);
  bistro.challengeBtn = tileBtn('btn alt sm bistro-challenge-btn', {
    'data-bistro-challenge': '1', 'data-prep-tile': 'mode', onclick: () => bistro.toggleChallenge(),
    title: '三日小挑战：一局分三天，每天重新选设备但只继承上一项；挑战奖金与常规收入分开结算（L）',
  }, svg('calendar'), '三日挑战 (L)');
  bistro.smartBtn = tileBtn('btn sm bistro-smart-btn', {
    'data-bistro-smart': '1', onclick: () => bistro.smartAction(),
    title: '下一步提示：点一下直接做；也可以直接点箭头指着的工位',
  }, svg('pointDown'), '下一步');
  bistro.discardBtn = tileBtn('btn alt sm', {
    onclick: () => bistro.discardKitchenItem(), title: '回收第一份成品、锅中原料或案板食材，不加分 (X)',
  }, svg('recycle'), '回收 (X)');
  bistro.flowEl = h('span', {
    class: 'bistro-theme-tag',
    title: 'WASD/方向键走位；点工位也会让角色前往。靠近工位提升效率，主副厨分站可接力加分。',
  });
  bistro.menuBtn = tileBtn('btn alt sm bistro-menu-btn', {
    'data-bistro-menu-toggle': '1', 'aria-expanded': 'false', onclick: () => toggleBistroMenu(bistro),
    title: '店务：设备二选一、玩法开关、蓝图卡、催单铃、闪送急单、传承卡（M）',
  }, svg('ticket'), '店务');
}

function toggleBistroMenu(bistro, open = bistro.menuEl?.hidden) {
  if (!bistro.menuEl) return false;
  bistro.menuEl.hidden = !open;
  bistro.menuBtn.setAttribute('aria-expanded', String(!!open));
  bistro.menuBtn.classList.toggle('on', !!open);
  audio.sfx('tab');
  return !!open;
}

function bindBistroKeyboard(bistro) {
  bistro.on(window, 'keydown', (e) => {
    if (e.isComposing || e.defaultPrevented || ui.modals > 0 || e.target?.closest?.('input,textarea,select,[contenteditable="true"],.veil,.modal,.ig-chat-drawer,[data-ig-chat-drawer]')) {
      bistro.clearMovement();
      return;
    }
    bistro.p1Keys[e.code] = true;
    bistro.p2Keys[e.code] = true;
    if (e.repeat || !bistro.playing) return;
    if (bistro.prepPending) { // 开店准备时只认选设备、挑战和开店
      const onButton = !!e.target?.closest?.('button');
      if (e.code === 'KeyU') bistro.chooseAuto('chop');
      else if (e.code === 'KeyO') bistro.chooseAuto('wash');
      else if (e.code === 'KeyL') bistro.toggleChallenge();
      else if (e.code === 'KeyM' || e.code === 'Escape' || (!onButton && /^(Enter|NumpadEnter|Space)$/.test(e.code))) { e.preventDefault(); bistro.closePrep(); }
      return;
    }
    if (/^(Arrow|Key[WASD])/.test(e.code)) e.preventDefault();
    if (bistro.coop) {
      const dg = /^Digit([1-5])$/.exec(e.code);
      if (dg) { bistro.takeIngredient(Number(dg[1]) - 1); return; }
      if (e.code === 'KeyC') { bistro.chopAction(); return; }
      if (e.code === 'KeyE') { bistro.throwToPot(); return; }
      if (e.code === 'KeyB') { bistro.plateColdDish(); return; }
      if (e.code === 'KeyX') { bistro.discardKitchenItem(); return; }
      if (e.code === 'KeyJ') { bistro.plateFromPot(); return; }
      if (e.code === 'KeyK') { bistro.sauceDish(); return; }
      if (e.code === 'KeyL') { bistro.washPlate(); return; }
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.target?.closest?.('button,[role="button"]')) {
        e.preventDefault();
        bistro.serveOrder();
      }
      return;
    }
    const m = /^Digit([1-5])$/.exec(e.code);
    if (m) { bistro.takeIngredient(Number(m[1]) - 1); return; }
    if (e.code === 'KeyG') { bistro.smartAction(); return; }
    if (e.code === 'KeyM') { if (bistro.counter) bistro.togglePrep(); else toggleBistroMenu(bistro); return; }
    if (e.code === 'Escape' && bistro.menuEl && !bistro.menuEl.hidden) { toggleBistroMenu(bistro, false); return; }
    if (e.code === 'KeyC') { bistro.chopAction(); return; }
    if (e.code === 'KeyE') { bistro.throwToPot(); return; }
    if (e.code === 'KeyF') { bistro.plateFromPot(); return; }
    if (e.code === 'KeyV') { bistro.washPlate(); return; }
    if (e.code === 'KeyB') { bistro.plateColdDish(); return; }
    if (e.code === 'KeyK') { bistro.sauceDish(); return; }
    if (e.code === 'KeyP') { bistro.markPriority(); return; }
    if (e.code === 'KeyL') { bistro.toggleChallenge(); return; }
    if (e.code === 'KeyU') { bistro.chooseAuto('chop'); return; }
    if (e.code === 'KeyO') { bistro.chooseAuto('wash'); return; }
    if (e.code === 'KeyX') { bistro.discardKitchenItem(); return; }
    if (e.code === 'Tab') { e.preventDefault(); bistro.cycleAiRole(); return; }
    if (e.code === 'Space' && !e.target?.closest?.('button,[role="button"]')) { e.preventDefault(); bistro.serveOrder(); return; }
    const slot = ['KeyQ', 'KeyT', 'KeyR'].indexOf(e.code);
    if (slot >= 0) bistro.serveOrder(slot);
  });
  bistro.on(window, 'keyup', (e) => {
    bistro.p1Keys[e.code] = false;
    bistro.p2Keys[e.code] = false;
  }, { whilePaused: true });
  bistro.on(window, 'blur', () => bistro.clearMovement(), { whilePaused: true });
}

export function mountBistroHud(bistro) {
  buildOrderTicketsBar(bistro);
  buildStrategyAndWorkControls(bistro);
  bistro.strikeBadge = h('span', {
    class: 'bistro-strike-badge', 'data-bistro-strikes': String(bistro.strikes || 0),
    title: 'PlateUp! 式差评计数（焦锅或订单超时各记 1 次差评，上限 3 次）',
  });
  bistro.draftBtns = [0, 1, 2].map((i) => tileBtn('bistro-draft-btn', {
    'data-bistro-draft-slot': String(i), onclick: () => { const c = bistro.rogueliteDraft?.[i]; if (c) bistro.draftRogueliteCard(c.id); },
  }));
  bistro.lockDraftBtn = tileBtn('bistro-lock-btn', {
    'data-bistro-lock': '1', title: '蓝图柜：锁定蓝图卡跨天保留在 1 号槽位',
    onclick: () => bistro.lockDraftCard(bistro.lockedCard ? bistro.lockedCard.id : 0),
  }, svg('lock'), '锁卡');
  bistro.rerollDraftBtn = tileBtn('bistro-reroll-btn', {
    'data-bistro-reroll': '1', title: `重抽蓝图：花费 ${BISTRO_REROLL_COST} 预算刷新当前三选一蓝图（保留已锁卡，预算不足时禁用）`,
    onclick: () => bistro.rerollDraft(),
  }, svg('reroll'), `重抽 · ${BISTRO_REROLL_COST}`);
  bistro.bellBtn = tileBtn('bistro-bell-btn', {
    'data-bistro-bell': '1', title: '催单铃：有空位立刻请下一位客人入座；满座时接一张限时闪送急单（超时记差评）。敲完歇 8 秒',
    onclick: () => bistro.ringCallBell(),
  }, svg('bell'), '催单铃');
  mountFranchiseAndDeliveryWidgets(bistro);
  const row = (label, ...kids) => h('div', { class: 'bistro-menu-row' }, h('span', { class: 'bistro-menu-label' }, label), h('div', { class: 'bistro-menu-items' }, ...kids));
  bistro.rogueliteEl = h('div', { class: 'bistro-menu-items', 'data-bistro-roguelite': '1' }, ...bistro.draftBtns, bistro.lockDraftBtn, bistro.rerollDraftBtn);
  bistro.menuEl = h('div', { class: 'card bistro-menu', 'data-bistro-menu': '', hidden: '' },
    bistro.flowEl,
    row('本局设备', bistro.autoChopBtn, bistro.autoWashBtn),
    row('玩法', bistro.challengeBtn, bistro.aiBtn),
    h('div', { class: 'bistro-menu-row' }, h('span', { class: 'bistro-menu-label' }, '蓝图卡'), bistro.rogueliteEl),
    row('店务', bistro.bellBtn, bistro.deliveryBtn, bistro.franchiseEl, bistro.discardBtn));
  bistro.controls = h('div', {
    class: 'bistro-controls',
    onkeydown: bindRovingArrows(bistro, (e) => e.target?.closest?.('.bistro-menu-items, .bistro-dock')),
  }, bistro.menuEl, h('div', { class: 'bistro-dock' }, bistro.strikeBadge, bistro.smartBtn, bistro.menuBtn));
  bistro.mountHUD(bistro.counter ? [] : [bistro.orderBar, bistro.controls]); // 无尽台面不挂文字票据和店务条，只借用它们的状态同步
  const quitIc = bistro.hudEl.querySelector?.('.gquit-ic');
  if (quitIc) setIconContent(quitIc, 'pause', svg('pause'));
  if (bistro.rushEl) setIconContent(bistro.rushEl, 'rush', svg('flame'), '狂热 ×1.25');
  if (bistro.duoEl) setIconContent(bistro.duoEl, 'duo', svg('users'), '默契 ×0');
  if (bistro.supplyEl && bistro.supplyBuff) {
    setIconContent(bistro.supplyEl, 'supply', svg('link'), `${bistro.supplyBuff.name} `, h('b', {}, `+${Math.round(bistro.supplyBuff.bonus * 100)}%`));
  }
  syncBistroCoopPill(bistro);
  bistro.mountWorldTags();
  if (bistro.level) {
    const nameEl = bistro.hudEl.querySelector('.gtop .name');
    if (nameEl) nameEl.textContent = `${bistro.shop.name} · 第 ${bistro.stage} 关 · ${bistro.level.name}`;
    const shortLine = String(bistro.level.line || '').split(/[。；;！!]/)[0];
    const traits = formatLevelTraits(bistro.level);
    const tipNote = [shortLine, traits].filter(Boolean).join(' ｜ ');
    bistro.levelEl = h('div', { class: 'bistro-level-tip bento-stat-bar bento-row-card', 'data-bistro-level': String(bistro.level.n) },
      h('span', { class: 'kr-tip-badge' }, svg('chef'), `第 ${String(bistro.stage).padStart(2, '0')} / 10 关`),
      h('b', {}, bistro.level.name),
      tipNote && h('span', { class: 'bistro-level-note' }, tipNote));
    bistro.hudEl.append(bistro.levelEl);
    setTimeout(() => bistro.levelEl?.classList.add('fade'), 4500);
  }
  bistro.hudEl.classList.add('bistro');
  bistro.spawnOrder(0);
  bistro.spawnOrder(1);
  bistro.renderStations();
  bistro.renderOrders();
  bindBistroKeyboard(bistro);
}

Object.assign(mountBistroHud, {
  franchisePerks: BISTRO_LEVELS.franchisePerks,
  activateFranchisePerk: chooseBistroFranchisePerk,
  spawnDeliveryOrder: BISTRO_LEVELS.spawnDeliveryOrder,
  completeDeliveryOrder: BISTRO_LEVELS.completeDeliveryOrder,
});

// ---------- 策略栏交互辅助（设备二选一 / 进阶模式 / 共同优先 / 三日挑战 / AI职责） ----------
export function chooseBistroAuto(bistro, kind) {
  if (!bistro.playing) return false;
  if (bistro.autoChoice) {
    audio.sfx('error');
    bistro.floatAt({ x: 0, y: 2.6, z: 0 }, `本局设备已定：${bistro.autoChoice === 'chop' ? '自动切菜' : '自动洗碗'}，另一台只能手动`, 'bad');
    return false;
  }
  if (kind !== 'chop' && kind !== 'wash') return false;
  if (bistro.kitchenBudget < BISTRO_AUTO_COST) {
    audio.sfx('error');
    bistro.floatAt({ x: 0, y: 2.6, z: 0 }, `本局预算还差 ${BISTRO_AUTO_COST - bistro.kitchenBudget}，正确交单补12`, 'bad');
    return false;
  }
  bistro.kitchenBudget -= BISTRO_AUTO_COST;
  bistro.autoChoice = kind;
  if (kind === 'chop') bistro.upgrades.autoChop = true;
  else bistro.upgrades.turboSink = true;
  audio.sfx('upgrade');
  bistro.floatAt({ x: 0, y: 2.7, z: 0 }, kind === 'chop' ? '本局设备：自动切菜机（洗碗保持手动）' : '本局设备：自动洗碗槽（切菜保持手动）', 'good');
  fx.sparkle(bistro.scene, { x: 0, y: 2.2, z: -1 }, 10, ['#ffd24f', '#6fcf9f', '#ffffff']);
  bistro.renderStations();
  return true;
}

export function markBistroPriority(bistro, slot) {
  if (!bistro.playing) return false;
  const target = Number.isInteger(slot) ? slot : bistro.orders.findIndex((o) => o && o !== bistro.orders[bistro.prioritySlot]);
  if (target < 0 || !bistro.orders[target]) { audio.sfx('error'); return false; }
  bistro.prioritySlot = bistro.prioritySlot === target ? -1 : target;
  audio.sfx('click');
  bistro.renderOrders();
  if (bistro.prioritySlot >= 0) {
    bistro.floatAt(bistro.at('pass', 3), `共同优先：${bistro.orders[bistro.prioritySlot].recipe.name}（AI 先备这张）`, 'good');
  }
  return true;
}

export function toggleBistroChallenge(bistro) {
  if (!bistro.playing) return false;
  if (!bistro.challenge) {
    bistro.challenge = { day: 1, days: 3, left: BISTRO_DAY_LEN, carried: bistro.autoChoice, bonus: 0, doneDays: 0, dayStart: bistro.score };
    audio.sfx('upgrade');
    bistro.floatAt({ x: 0, y: 3, z: -1 }, `三日小挑战开始：每天 ${BISTRO_DAY_LEN} 秒，只继承上一项设备选择`, 'good');
  } else if (!bistro.challenge.finished) {
    bistro.endChallengeDay();
  } else {
    audio.sfx('error');
    return false;
  }
  bistro.renderStations();
  return true;
}

export function endBistroChallengeDay(bistro) {
  const c = bistro.challenge;
  if (!c || c.finished) return false;
  const dayScore = Math.max(0, bistro.score - c.dayStart);
  const award = Math.round(dayScore * 0.15) + 20;
  c.bonus += award;
  c.doneDays++;
  bistro.challengeBonus += award;
  bistro.addScore(award);
  c.dayStart = bistro.score;
  if (c.day >= c.days) {
    c.finished = true;
    audio.sfx('perfect');
    bistro.floatAt({ x: 0, y: 3.2, z: -1 }, `三日挑战完成：挑战奖金 +${c.bonus}`, 'coin');
    bistro.renderStations();
    return true;
  }
  c.day++;
  const carried = bistro.autoChoice;
  bistro.upgrades.autoChop = carried === 'chop';
  bistro.upgrades.turboSink = carried === 'wash';
  bistro.autoChoice = null;
  bistro.kitchenBudget = BISTRO_AUTO_COST;
  c.carried = carried;
  c.left = BISTRO_DAY_LEN;
  audio.sfx('upgrade');
  bistro.floatAt({ x: 0, y: 3.2, z: -1 }, `第 ${c.day} 天开始 · 继承：${carried === 'chop' ? '自动切菜' : carried === 'wash' ? '自动洗碗' : '上一项设备'}（另一台手动）`, 'good');
  bistro.renderStations();
  return true;
}

export function cycleBistroAiRole(bistro) {
  if (bistro.coop) return false;
  bistro.aiRoleIdx = (bistro.aiRoleIdx + 1) % AI_ROLES.length;
  const role = AI_ROLES[bistro.aiRoleIdx];
  if (bistro.aiBtn) setIconContent(bistro.aiBtn, `ai:${role.id}`, svg('bot'), svg(role.icon), `${role.label} (Tab)`);
  audio.sfx('click');
  const p = bistro.partnerCh?.root?.position || { x: 2, z: 0 };
  bistro.floatAt({ x: p.x, y: 2.5, z: p.z }, role.label, 'good');
  return true;
}

export function nextBistroUpgrade(bistro) {
  return !bistro.upgrades.autoChop ? { key: 'autoChop', name: '自动案板', cost: 20 }
    : !bistro.upgrades.smartPot ? { key: 'smartPot', name: '防糊锅', cost: 30 }
      : !bistro.upgrades.turboSink ? { key: 'turboSink', name: '自动洗碗', cost: 40 } : null;
}

export function buyBistroUpgrade(bistro) {
  if (!bistro.playing) return false;
  const next = bistro.nextKitchenUpgrade();
  if (!next) {
    bistro.floatAt({ x: 0, y: 2.6, z: 0 }, '厨房自动化已满级！', 'good');
    return false;
  }
  if (bistro.kitchenBudget < next.cost) {
    bistro.floatAt({ x: 0, y: 2.6, z: 0 }, `本局预算还差 ${next.cost - bistro.kitchenBudget}，正确交单补12`, 'bad');
    return false;
  }
  bistro.kitchenBudget -= next.cost;
  bistro.upgrades[next.key] = true;
  if (!bistro.autoChoice && (next.key === 'autoChop' || next.key === 'turboSink')) {
    bistro.autoChoice = next.key === 'autoChop' ? 'chop' : 'wash';
  }
  audio.sfx('upgrade');
  bistro.floatAt({ x: 0, y: 2.6, z: 0 }, `解锁 ${next.name}!`, 'good');
  fx.sparkle(bistro.scene, { x: 0, y: 2.2, z: -1 }, 10, ['#ffd24f', '#6fcf9f', '#ffffff']);
  bistro.renderStations();
  return true;
}

// ---------- 3D 工位世界标签与点拖分派 ----------
function bistroPickTargets(bistro) {
  return (bistro.stationPicks || []).filter((o) => o && o.visible !== false);
}

function dropTargetAt(bistro, x, y) {
  const ticketEl = document.elementFromPoint(x, y)?.closest?.('[data-bistro-ticket]');
  if (ticketEl) return { kind: 'customer', index: Number(ticketEl.dataset.bistroTicket) || 0 };
  return pickAt(bistro, x, y, bistroPickTargets(bistro));
}

function ghostContent(bistro, pick) {
  if (!pick) return null;
  if (pick.kind === 'crate') {
    const ing = bistro.ings?.find((x, i) => x.id === pick.id || i === pick.index);
    return ing ? h('span', { class: 'bistro-ghost' }, ingIcoNode(ing.id)) : null;
  }
  if (pick.kind === 'board') {
    const b = bistro.boards?.[pick.index ?? 0] || bistro.boards?.find((x) => x.ing);
    return b?.ing ? h('span', { class: 'bistro-ghost' }, ingIcoNode(b.ing), b.done ? svg('check') : svg('knife')) : null;
  }
  if (pick.kind === 'stove') {
    const p = bistro.pots?.[pick.index ?? 0] || bistro.pots?.find((x) => x.ings?.length);
    return p?.ings?.length ? h('span', { class: 'bistro-ghost' }, svg('flameHi')) : null;
  }
  if (pick.kind === 'plate') {
    const d = bistro.platedDishes?.[pick.index ?? 0] || bistro.platedDishes?.[0];
    return d ? h('span', { class: 'bistro-ghost' }, dishIcoNode(d.recipe?.id)) : null;
  }
  return null;
}

export function mountBistroWorldTags(bistro) {
  if (!bistro?.hudEl) return;
  const worldEl = mountWorldLayer(bistro);
  worldEl.classList.add('bistro-wtags');
  bistro.worldTagRoot = worldEl;
  bistro.hudEl.append(worldEl);
  bistro.wtagRecs = {};
  for (const k of ['b0', 'b1', 'p0', 'p1', 'pass', 'next']) {
    const el = h('div', { class: 'bistro-wtag', 'data-bistro-wtag': k }, h('i'), h('b'));
    el.style.display = 'none';
    const rec = addWorldTag(bistro, el, [0, 1.4, 0], 'above');
    bistro.wtagRecs[k] = rec;
    bistro.worldTags[k] = el;
  }
  bistro.fitCamera = () => fitBistroCamera(bistro);
  attachTouchPointer(bistro, {
    targets: () => bistroPickTargets(bistro),
    draggable: DRAGGABLE,
    dropAt: (x, y) => dropTargetAt(bistro, x, y),
    ghost: (pick) => ghostContent(bistro, pick),
  });
  fitBistroCamera(bistro);
}

export function updateBistroWorldTags(bistro) {
  if (!bistro?.wtagRecs) return;
  const put = (key, x, y, z, pct, sig, tone, ...nodes) => {
    const rec = bistro.wtagRecs[key];
    if (!rec) return;
    const el = rec.el;
    if (pct === null && !sig) { el.style.display = 'none'; return; }
    el.style.display = '';
    rec.pos.set(x, y, z);
    const k = clamp(pct ?? 0);
    el.style.setProperty('--pct', `${Math.round(k * 100)}`);
    el.classList.toggle('has-pct', pct !== null);
    el.firstChild.style.transform = `scaleX(${k})`;
    el.firstChild.style.display = pct === null ? 'none' : '';
    setIconContent(el.lastChild, sig, ...nodes);
    setAttribute(el, 'data-tone', tone || '');
  };
  bistro.boards.forEach((b, i) => {
    const [x, y, z] = bistro.boardWorldPos(b);
    if (!b.ing) { put('b' + i, x, y, z, null, '', ''); return; }
    if (b.done) put('b' + i, x, y + 0.34, z + 0.46, 1, 'board:done', 'ok', svg('check'), '待抛');
    else put('b' + i, x, y + 0.34, z + 0.46, b.prog / b.need, `board:${Math.round((b.prog / b.need) * 100)}`, 'ok', svg('knife'));
  });
  bistro.pots.forEach((p, i) => {
    const [x, y, z] = bistro.potWorldPos(p), ty = y + 0.36, tz = z + 0.48;
    if (p.state === 'fire') put('p' + i, x, ty, tz, null, 'pot:fire', 'bad', svg('flameHi'), '灭火!');
    else if (p.state === 'burnt') put('p' + i, x, ty, tz, null, 'pot:burnt', 'bad', svg('strike'), '焦了');
    else if (p.state === 'over') put('p' + i, x, ty, tz, 1, 'pot:over', 'warn', svg('flame'), '快焦');
    else if (p.state === 'cooked') put('p' + i, x, ty, tz, 1, 'pot:cooked', 'ok', svg('check'), '装盘');
    else if (p.ings.length) {
      const pctNum = Math.round((p.prog / p.need) * 100);
      put('p' + i, x, ty, tz, p.prog / p.need, `pot:cook:${pctNum}`, '', svg('flame'), `${pctNum}%`);
    } else {
      put('p' + i, x, ty, tz, null, '', '');
    }
  });
  const dishIds = bistro.platedDishes.map((d) => d.recipe?.id || 'dish').join(',');
  const passSig = `pass:${dishIds}:${bistro.cleanPlates}:${bistro.dirtyPlates}`;
  const passTone = bistro.platedDishes.length ? 'ok' : bistro.cleanPlates ? '' : 'warn';
  put(
    'pass',
    bistro.map.pass.x - 0.32,
    1.34,
    bistro.map.pass.z + 0.86,
    null,
    passSig,
    passTone,
    bistro.platedDishes.length ? [svg('bell'), ...bistro.platedDishes.slice(0, 3).map((d) => dishIcoNode(d.recipe?.id)), ' · '] : null,
    svg('chef'),
    `${bistro.cleanPlates} · `,
    svg('bubbles'),
    String(bistro.dirtyPlates),
  );
  const rec = bistro.recStation, nb = rec && worldBounds([bistroStationNode(bistro, rec.kind, rec.index)]);
  if (nb) put('next', (nb.min[0] + nb.max[0]) / 2, nb.max[1] + 0.3, (nb.min[2] + nb.max[2]) / 2, null, 'next:ptr', 'next', svg('pointDown'));
  else put('next', 0, 0, 0, null, '', '');
  layoutWorldTags(bistro);
  const W = window.innerWidth || 0, H = window.innerHeight || 0;
  if (W <= 0 || H <= 0) return;
  const topRect = bistro.hudEl?.querySelector('.gtop')?.getBoundingClientRect();
  const quitRect = bistro.hudEl?.querySelector('.gquit')?.getBoundingClientRect();
  const momoRect = bistro.hudEl?.querySelector('.gmomo-skill')?.getBoundingClientRect();
  const rightSafeX = Math.min(quitRect?.width ? quitRect.left : W, momoRect?.width ? momoRect.left : W);
  const rightSafeY = Math.max(quitRect?.height ? quitRect.bottom : 0, momoRect?.height ? momoRect.bottom : 0);
  for (const r of Object.values(bistro.wtagRecs)) {
    const el = r?.el;
    if (!el || el.style.display === 'none') continue;
    let cx = parseFloat(el.style.left), by = parseFloat(el.style.top);
    if (!Number.isFinite(cx) || !Number.isFinite(by)) continue;
    const hw = Math.max(28, (el.offsetWidth || 56) / 2), th = Math.max(22, el.offsetHeight || 24);
    cx = clamp(cx, hw + 8, W - hw - 8);
    if (topRect?.height && cx + hw > topRect.left - 4 && cx - hw < topRect.right + 4 && by - th < topRect.bottom + 5) {
      by = topRect.bottom + th + 5;
    }
    if (rightSafeY > 0 && cx + hw > rightSafeX - 6 && by - th < rightSafeY + 5) {
      cx = Math.max(hw + 8, rightSafeX - hw - 6);
    }
    el.style.left = `${cx.toFixed(1)}px`;
    el.style.top = `${clamp(by, th + 8, H - 8).toFixed(1)}px`;
  }
}

const crateIndex = (bistro, pick) => (Number.isInteger(pick.index) ? pick.index : bistro.ings.findIndex((x) => x.id === pick.id));
const potReady = (p) => p && p.ings.length >= 2 && (p.state === 'cooked' || p.state === 'over');
const coldReady = (bistro) => {
  const cold = bistro.recipes.find((r) => r.craft === 'cold');
  const done = bistro.boards.filter((x) => x.ing && x.done).map((x) => x.ing);
  return !!cold && done.length >= 2 && [...done].sort().join('+') === [...cold.ings].sort().join('+');
};

export function tapBistroStation(bistro, pick) {
  if (!bistro?.playing || !pick) return false;
  switch (pick.kind) {
    case 'partner': return bistro.cycleAiRole();
    case 'sink': return bistro.washPlate();
    case 'crate': return bistro.takeIngredient(crateIndex(bistro, pick));
    case 'board': {
      const b = bistro.boards[clamp(pick.index ?? 0, 0, bistro.boards.length - 1)];
      if (!b.ing) return bistro.takeIngredient(Math.max(0, bistro.findNeededIngredient()));
      if (!b.done) { bistro.chopCd = 0; return bistro.chopAction(); }
      return coldReady(bistro) && bistro.cleanPlates > 0 ? bistro.plateColdDish() : bistro.throwToPot();
    }
    case 'stove': {
      const pot = bistro.pots[clamp(pick.index ?? 0, 0, bistro.pots.length - 1)];
      if (pot.state === 'fire' || pot.state === 'burnt' || potReady(pot)) return bistro.plateFromPot();
      if (bistro.boards.some((b) => b.ing && b.done)) return bistro.throwToPot();
      return false;
    }
    case 'plate': {
      if (bistro.platedDishes.some((d) => d.recipe?.craft === 'sauce' && !d.sauce)) return bistro.sauceDish();
      if (bistro.platedDishes.length > 0) return bistro.serveOrder();
      if (bistro.pots.some(potReady)) return bistro.plateFromPot();
      return false;
    }
    case 'customer': {
      const slot = Number.isInteger(pick.index) ? pick.index : -1;
      if (bistro.platedDishes.length > 0 && bistro.serveOrder(slot)) return true;
      return bistro.markPriority(slot >= 0 ? slot : undefined);
    }
    default: return false;
  }
}

export function dropBistroStation(bistro, src, target) {
  if (!bistro?.playing || !src || !target) return false;
  if (src.kind === 'crate' && (target.kind === 'board' || target.kind === 'stove')) {
    const ok = bistro.takeIngredient(crateIndex(bistro, src));
    if (ok && target.kind === 'stove') bistro.floatAt(bistro.at('chop', 2.4), '先在案板切好，再下锅', 'bad');
    return ok;
  }
  if (src.kind === 'board' && target.kind === 'stove') {
    const b = bistro.boards[src.index ?? 0];
    if (!b?.ing) return false;
    if (!b.done) { bistro.chopCd = 0; return bistro.chopAction(); }
    return bistro.throwToPot();
  }
  if (src.kind === 'board' && target.kind === 'plate') return bistro.plateColdDish();
  if (src.kind === 'stove' && target.kind === 'plate') return bistro.plateFromPot();
  if ((src.kind === 'stove' || src.kind === 'plate') && target.kind === 'customer') {
    if (src.kind === 'stove' && potReady(bistro.pots[src.index ?? 0])) bistro.plateFromPot(true);
    if (bistro.platedDishes.some((d) => d.recipe?.craft === 'sauce' && !d.sauce)) bistro.sauceDish(true);
    return bistro.serveOrder(target.index ?? -1);
  }
  return false;
}

// ---------- 订单小票栏与工位按钮状态渲染 ----------
export function renderBistroOrders(bistro) {
  if (!bistro.orderViews) return;
  bistro.orderViews.forEach((view, i) => {
    const ord = bistro.orders[i];
    const need = ord ? bistro.orderNeed(ord) : null;
    const isPrio = i === bistro.prioritySlot;
    view.button.classList.toggle('empty', !ord);
    view.button.classList.toggle('ready', !!need && bistro.platedDishes.some((d) => d.recipe.id === need.id));
    view.button.classList.toggle('party', !!ord?.party);
    view.button.classList.toggle('priority', isPrio);
    setProperty(view.button, 'disabled', !ord);
    if (view.prio) {
      view.prio.classList.toggle('on', isPrio);
      setAttribute(view.prio, 'aria-pressed', isPrio);
      const action = isPrio ? '取消' : '优先';
      if (view.starLabel.textContent !== action) view.starLabel.textContent = action;
    }
    if (ord && need) {
      const title = `${ord.party ? '双人桌 · ' : ''}${need.name}`;
      setIconContent(view.name, `ord:${need.id}:${ord.party ? 1 : 0}`, ord.party ? svg('users') : null, dishIcoNode(need.id), title);
      const craftTag = need.craft === 'cold' ? ' · 冷拼免火'
        : need.craft === 'sauce' ? ' · 需最后淋酱'
          : ord.party ? ` · 第 ${(ord.part || 0) + 1}/2 道` : '';
      const craftIcon = need.craft === 'cold' ? 'sparkles' : need.craft === 'sauce' ? 'sauce' : 'flame';
      const ingText = `配方：${need.ings.map((id) => ING_SHORT[id] || id).join(' + ')}${craftTag}`;
      setIconContent(view.recipe, `ing:${need.id}:${ord.part || 0}`,
        ...need.ings.map((id) => ingIcoNode(id)), svg(craftIcon),
        h('small', {}, need.craft === 'cold' ? '冷拼' : need.craft === 'sauce' ? '淋酱' : '下锅'));
      setAttribute(view.button, 'aria-label', `${title}，${ingText}，交付订单`);
    } else {
      setIconContent(view.name, 'empty', '等待出单');
      setAttribute(view.button, 'aria-label', '等待出单');
      setIconContent(view.recipe, 'empty');
    }
    if (view.tag) {
      const guest = ord?.guestTitle || '';
      setIconContent(
        view.tag,
        `tag:${isPrio ? 1 : 0}:${guest}`,
        isPrio ? [svg('star'), '共同优先'] : null,
        isPrio && guest ? ' · ' : null,
        guest,
      );
    }
    const price = ord ? `+${need.price + (ord.tipBonus || 0)}` : '';
    if (view.price.textContent !== price) view.price.textContent = price;
    const pct = ord ? clamp(ord.patience / ord.max) : 0;
    const tone = pct > 0.58 ? 'good' : pct > 0.30 ? 'mid' : 'low';
    view.button.classList.toggle('urgent', !!ord && pct <= 0.3);
    setAttribute(view.button, 'data-patience-tone', ord ? tone : 'idle');
    const remaining = ord ? `${Math.max(0, Math.ceil(ord.patience))}s` : '';
    if (view.time.textContent !== remaining) view.time.textContent = remaining;
  });
}

export function renderBistroStations(bistro) {
  bistro.kitchenBudget = Math.max(0, Number(bistro.kitchenBudget) || 0);
  syncFranchiseAndDeliveryWidgets(bistro);
  if (!bistro.smartBtn) return;
  const gate = bistro.gateState();
  if (bistro.autoChopBtn) {
    const chopOn = !!bistro.upgrades.autoChop;
    const chopManual = bistro.autoChoice === 'wash';
    bistro.autoChopBtn.disabled = !!bistro.autoChoice || bistro.kitchenBudget < BISTRO_AUTO_COST;
    bistro.autoChopBtn.classList.toggle('on', chopOn);
    bistro.autoChopBtn.dataset.autoState = chopOn ? 'installed' : chopManual ? 'manual' : 'choice';
    bistro.autoChopBtn.setAttribute('aria-pressed', String(chopOn));
    const chopLabel = chopOn ? '自动切菜 · 已装' : chopManual ? '自动切菜 · 手动切配' : `自动切菜 ${BISTRO_AUTO_COST} · 二选一(U)`;
    setIconContent(bistro.autoChopBtn, `chop:${chopLabel}`, svg('knife'), chopLabel);
  }
  if (bistro.autoWashBtn) {
    const washOn = !!bistro.upgrades.turboSink;
    const washManual = bistro.autoChoice === 'chop';
    bistro.autoWashBtn.disabled = !!bistro.autoChoice || bistro.kitchenBudget < BISTRO_AUTO_COST;
    bistro.autoWashBtn.classList.toggle('on', washOn);
    bistro.autoWashBtn.dataset.autoState = washOn ? 'installed' : washManual ? 'manual' : 'choice';
    bistro.autoWashBtn.setAttribute('aria-pressed', String(washOn));
    const washLabel = washOn ? '自动洗碗 · 已装' : washManual ? '自动洗碗 · 手动洗碗' : `自动洗碗 ${BISTRO_AUTO_COST} · 二选一(O)`;
    setIconContent(bistro.autoWashBtn, `wash:${washLabel}`, svg('bubbles'), washLabel);
  }
  if (bistro.challengeBtn) {
    const c = bistro.challenge;
    bistro.challengeBtn.classList.toggle('on', !!c && !c.finished);
    bistro.challengeBtn.setAttribute('aria-pressed', String(!!c && !c.finished));
    let chLabel = '三日挑战 (L)';
    if (c?.finished) {
      chLabel = `三日挑战 · 已完成（奖金 +${c.bonus}）`;
    } else if (c) {
      const dots = [1, 2, 3].map((d) => (d < c.day ? '●' : d === c.day ? '◉' : '○')).join('');
      const inh = c.carried === 'chop' ? ' · 承:自动切菜' : c.carried === 'wash' ? ' · 承:自动洗碗' : '';
      chLabel = `第 ${c.day}/${c.days} 天 ${dots} · ${Math.ceil(c.left)}s${inh}（L 结束今天）`;
    }
    setIconContent(bistro.challengeBtn, `ch:${chLabel}`, svg('calendar'), chLabel);
  }
  const flow = bistro.kitchenFlow();
  const gateTag = `传菜口${gate.open ? '开' : `关 ${gate.left.toFixed(0)}s`}`;
  const devTag = bistro.autoChoice
    ? (bistro.autoChoice === 'chop' ? '自动切菜(洗碗手动)' : '自动洗碗(切菜手动)')
    : `设备二选一(预算${bistro.kitchenBudget}/${BISTRO_AUTO_COST})`;
  const dayTag = bistro.challenge && !bistro.challenge.finished
    ? `第${bistro.challenge.day}天(奖金+${bistro.challenge.bonus})`
    : bistro.challenge?.finished ? `挑战达成(+${bistro.challenge.bonus})` : '';
  const flowSig = `${bistro.theme.name}|${flow.note}|${gateTag}|${devTag}|${dayTag}`;
  setIconContent(bistro.flowEl, flowSig, svg('flame'), `${bistro.theme.name} · ${flow.note} · `, svg('door'), gateTag,
    ' · ', svg('gear'), devTag, dayTag ? [' · ', svg('calendar'), dayTag] : null);
  if (bistro.aiBtn) {
    const role = AI_ROLES[bistro.aiRoleIdx] || AI_ROLES[0];
    if (bistro.coop) setIconContent(bistro.aiBtn, 'ai:coop', svg('users'), 'P1 WASD 备菜 · P2 方向键 出餐');
    else setIconContent(bistro.aiBtn, `ai:${role.id}`, svg('bot'), svg(role.icon), `${role.label} (Tab)`);
    bistro.aiBtn.disabled = bistro.coop;
    bistro.aiBtn.setAttribute('aria-pressed', String(bistro.aiPriority === 'oven'));
  }
  if (ui.modals === 0 && [bistro.autoChopBtn, bistro.autoWashBtn, bistro.aiBtn, bistro.rerollDraftBtn].some((b) => b && b.disabled && document.activeElement === b)) {
    bistro.smartBtn?.focus?.({ preventScroll: true });
  }
  const rec = bistro.nextRecommendation();
  if (bistro.smartBtn && rec) setIconContent(bistro.smartBtn, `smart:${rec.label}`, svg('pointDown'), rec.label);
  bistro.recStation = rec?.at || null;
  if (bistro.menuBtn) {
    const hasDraft = (bistro.rogueliteDraft || []).length > 0;
    const left = bistro.deliveryRecipe ? Math.ceil(bistro.deliveryOrder.left) : 0;
    if (left) setIconContent(bistro.menuBtn, 'rush:' + left, svg('scooter'), '急单 ' + left + 's');
    else setIconContent(bistro.menuBtn, `menu:${hasDraft ? 1 : 0}`, svg('ticket'), '店务', hasDraft ? svg('sparkles') : null);
  }
  if (bistro.strikeBadge) {
    const s = bistro.strikes || 0, ms = bistro.maxStrikes || 3;
    const warn = s >= ms - 1 || bistro.orders?.some((o) => o && o.patience / o.max <= 0.3) || bistro.pots?.some((p) => p.state === 'over' || p.state === 'fire');
    const combo = bistro.cartCombo || 0;
    Object.assign(bistro.strikeBadge.dataset, { bistroStrikes: String(s), strikeWarn: warn ? '1' : '0', cartCombo: String(combo) });
    setIconContent(bistro.strikeBadge, `strike:${s}:${ms}:${warn ? 1 : 0}:${combo}`, warn ? svg('flame') : null, svg('strike'), `差评 ${s}/${ms}`,
      combo >= 1 ? h('em', { class: 'bistro-combo-chip' }, svg('link'), `连送×${combo}(+${10 * Math.max(0, combo - 1)})`) : null);
    const closing = bistro.endless ? '爱心用完打烊' : '时间到打烊';
    bistro.strikeBadge.title = `差评最多记 ${ms} 次 · ${closing} · 蓝图第 ${bistro.rogueliteDay || 1} 天，已选 ${bistro.rogueliteCards?.length || 0} 张`;
  }
  if (bistro.draftBtns) {
    bistro.draftBtns.forEach((btn, i) => {
      const card = bistro.rogueliteDraft?.[i];
      if (!card) { btn.style.display = 'none'; return; }
      btn.style.display = '';
      const isLocked = bistro.lockedCard?.id === card.id;
      Object.assign(btn.dataset, { bistroCard: card.id, bistroCardCat: card.category, bistroLocked: isLocked ? '1' : '0' });
      btn.title = `${card.name}（${card.category}）：${card.desc}`;
      setIconContent(btn, `draft:${card.id}:${isLocked ? 1 : 0}`, isLocked ? svg('lock') : svg(DRAFT_CAT_ICONS[card.category] || 'sparkles'), card.name);
    });
  }
  if (bistro.lockDraftBtn) {
    const lockId = bistro.lockedCard ? bistro.lockedCard.id : '';
    bistro.lockDraftBtn.dataset.bistroLocked = lockId;
    setIconContent(bistro.lockDraftBtn, `lock:${lockId}`, svg('lock'), bistro.lockedCard ? `已锁:${bistro.lockedCard.name}` : '锁卡');
  }
  if (bistro.rerollDraftBtn) {
    const canReroll = bistro.kitchenBudget >= BISTRO_REROLL_COST, rc = bistro.rerollCount || 0;
    bistro.rerollDraftBtn.disabled = !canReroll;
    Object.assign(bistro.rerollDraftBtn.dataset, { bistroRerollCount: String(rc), rerollReady: canReroll ? '1' : '0' });
    setIconContent(bistro.rerollDraftBtn, `reroll:${rc}:${canReroll ? 1 : 0}`, svg('reroll'), rc ? `重抽(${rc}) · ${BISTRO_REROLL_COST}` : `重抽 · ${BISTRO_REROLL_COST}`);
  }
  if (bistro.bellBtn) {
    const fullSeats = Array.isArray(bistro.orders) && bistro.orders.length >= (bistro.maxOrders || 3) && bistro.orders.every(Boolean);
    const rings = bistro.bellRings || 0;
    Object.assign(bistro.bellBtn.dataset, { bistroBellRings: String(rings), bellMode: fullSeats ? 'delivery' : 'seat' });
    setIconContent(bistro.bellBtn, `bell:${fullSeats ? 1 : 0}:${rings}`, svg('bell'), '催单铃', fullSeats ? svg('scooter') : null, rings ? ` (${rings})` : '');
  }
  bistro.sync3DKitchen();
}

// ---------- 智能推荐与打烊复盘面板辅助 ----------
export function computeNextRecommendation(bistro) {
  if (bistro.pots.some((p) => p.state === 'fire')) return { label: '灭火', at: { kind: 'stove', index: bistro.pots.findIndex((p) => p.state === 'fire') }, run: () => bistro.plateFromPot() };
  if (bistro.pots.some((p) => p.state === 'burnt')) return { label: '清焦', at: { kind: 'stove', index: bistro.pots.findIndex((p) => p.state === 'burnt') }, run: () => bistro.plateFromPot() };
  if (bistro.pots.some((p) => p.ings.length >= 2 && (p.state === 'cooked' || p.state === 'over'))) {
    if (bistro.cleanPlates > 0) return { label: '装盘', at: { kind: 'stove', index: bistro.pots.findIndex((p) => p.ings.length >= 2 && (p.state === 'cooked' || p.state === 'over')) }, run: () => bistro.plateFromPot() };
    if (bistro.dirtyPlates > 0) return { label: '先洗碗', at: { kind: 'sink', index: 0 }, run: () => bistro.washPlate() };
  }
  if (bistro.platedDishes.some((d) => d.recipe?.craft === 'sauce' && !d.sauce)) return { label: '趁热淋酱', at: { kind: 'plate', index: 0 }, run: () => bistro.sauceDish() };
  const delivery = bistro.deliveryRecipe;
  const target = bistro.platedDishes.length && bistro.servingTarget();
  if (target) {
    return { label: target.express ? '送急单' : '上菜', at: { kind: 'plate', index: 0 }, run: () => bistro.serveOrder() };
  }
  const cold = bistro.recipes.find((r) => r.craft === 'cold');
  const doneIngs = bistro.boards.filter((b) => b.ing && b.done).map((b) => b.ing);
  if (cold && doneIngs.length >= 2 && [...doneIngs].sort().join('+') === [...cold.ings].sort().join('+')) {
    if (bistro.cleanPlates > 0) return { label: '冷拼', at: { kind: 'board', index: bistro.boards.findIndex((x) => x.ing && x.done) }, run: () => bistro.plateColdDish() };
    if (bistro.dirtyPlates > 0) return { label: '先洗碗', at: { kind: 'sink', index: 0 }, run: () => bistro.washPlate() };
  }
  const needColdNow = delivery && bistro.prioritySlot < 0 ? delivery.craft === 'cold'
    : bistro.orders.some((o) => o && bistro.orderNeed(o)?.craft === 'cold');
  if (bistro.boards.some((b) => b.ing && b.done) && bistro.pots.some((p) => p.ings.length < 2 && p.state !== 'burnt') && !needColdNow) {
    return { label: '下锅', at: { kind: 'board', index: bistro.boards.findIndex((x) => x.ing && x.done) }, run: () => bistro.throwToPot() };
  }
  if (bistro.boards.some((b) => b.ing && !b.done)) return { label: '切配', at: { kind: 'board', index: bistro.boards.findIndex((x) => x.ing && !x.done) }, run: () => bistro.chopAction() };
  if (bistro.cleanPlates <= 0 && bistro.dirtyPlates > 0) return { label: '洗碗', at: { kind: 'sink', index: 0 }, run: () => bistro.washPlate() };
  const idx = Math.max(0, bistro.findNeededIngredient());
  const ing = BISTRO_INGS[idx] || BISTRO_INGS[0];
  return { label: `取${ing.name}`, at: { kind: 'crate', index: idx }, run: () => bistro.takeIngredient(idx) };
}

export function formatBistroBlockSummary(bistro) {
  const sorted = Object.entries(bistro.blockLog)
    .map(([key, rec]) => ({ key, n: rec.you + rec.ai, ai: rec.ai, you: rec.you }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 2);
  if (!sorted.length) return '没有卡工序 · 备菜出餐衔接顺畅';
  const rows = sorted.map((r) => {
    const [from, to] = r.key.split('>');
    const who = r.ai && !r.you ? 'AI' : r.you && !r.ai ? '你' : '你和AI';
    return `${who}卡住 ${from}→${to} ${r.n} 次`;
  });
  const topHint = BLOCK_HINTS[sorted[0].key];
  return rows.join(' · ') + (topHint ? `（建议：${topHint}）` : '');
}

export function buildBistroResultLines(bistro) {
  const hasChallenge = !!bistro.challenge;
  const potPace = bistro.potWait < 2.5 ? '出锅极快' : bistro.potWait < 6 ? '衔接平稳' : '建议优先看火备盘';
  const relayDetail = bistro.midAirCatches ? ` · 颠勺稳接 ${bistro.midAirCatches} 次` : bistro.relayCount + bistro.throwHits >= 3 ? ' · 默契联动' : '';
  const autoDesc = bistro.autoChoice === 'chop' ? '自动切菜机（洗碗手动）' : bistro.autoChoice === 'wash' ? '自动洗碗槽（切菜手动）' : '全手动（未装设备）';
  const lines = [
    ['营业额', bistro.score],
    ...(bistro.level ? [['关卡', `第 ${bistro.stage} 关 · ${bistro.level.name}`]] : []),
    ['完成订单', `${bistro.served} 单（${bistro.level?.boss ? '宴席桌' : '双人桌'} ${bistro.partyServed}）`],
    ['本局设备选择', autoDesc],
    ['分站接力 / 弧线抛投', `${bistro.relayCount} / ${bistro.throwHits} 次${relayDetail}`],
    ['锅等待装盘', `${bistro.potWait.toFixed(1)} 秒（${potPace}）`],
    ['阻塞复盘', bistro.blockSummary()],
    ['冷拼 / 淋酱', `${bistro.coldServed} / ${bistro.sauceAdded} 次`],
    ['洗净餐盘', `${bistro.washedCount} 个`],
    ['烧焦 / 退单', `${bistro.burntCount} / ${bistro.lost}`],
    ['推车连送 / 催单铃', `最高 ${bistro.maxCartCombo || 0} 连送 · 敲铃 ${bistro.bellRings || 0} 次`],
    ...(bistro.level?.fire ? [['起火 / 灭火', `${bistro.fireCount} / ${bistro.extinguished}`]] : []),
  ];
  if (hasChallenge) {
    const regular = Math.max(0, bistro.score - bistro.challengeBonus);
    lines.splice(1, 0, ['常规营业额（不含挑战奖金）', regular]);
    lines.push(['三日挑战', `第 ${bistro.challenge.doneDays}/${bistro.challenge.days} 天 · 奖金 +${bistro.challenge.bonus}`]);
    lines.push(['设备继承', bistro.challenge.carried === 'chop' ? '自动切菜' : bistro.challenge.carried === 'wash' ? '自动洗碗' : bistro.challenge.doneDays > 0 ? '无（当天重新选）' : '尚未进入第二天']);
  }
  return lines;
}
