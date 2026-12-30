// 手作料理的触控工作台。只投影既有制作进度，不拥有食材或成品库存。
import { h } from '../core/util.js';
import { createCookingTap } from './cooking-tap.js';
import { CROP, FRUIT } from '../data.js';
import { PANTRY, recipeCost } from '../shared/homestead.js';
import { cookingQuality, stirQuality, stirSample, flipQuality, layerQuality } from '../shared/cooking-quality.js';
import { S, save } from '../core/state.js';
import { audio } from '../core/audio.js';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const names = id => PANTRY[id]?.name || CROP[id]?.name || FRUIT[id]?.name || '备好食材';
const button = (label, attrs = {}) => h('button', { type: 'button', class: 'hs-button', ...attrs }, label);
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const contains = (node, x, y) => { const r = node?.getBoundingClientRect(); return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
const center = node => { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const METHOD = { stir: '轻搅慢煮', flip: '掌握火候', assemble: '层层搭配' };
const LAYERS = ['铺好底层', '放入主料', '添上顶层'];
const BAKED = new Set(['strawberry_tart', 'cheese_pumpkin', 'pumpkin_pie', 'goat_cheese_tart', 'cherry_egg_tart', 'garden_quiche']);

// —————————— 第 17 组「家园厨房」切片：纯逻辑（不碰品质/配方/产物契约） ——————————

// 1. 每个菜系一条代表性工序：同一套主工序之外，再给菜系一个可玩的小动作。
export const SIGNATURE = Object.freeze({
  dessert: { id: 'dust', name: '筛糖霜', hint: '在糕点上按顺序轻点三处，糖霜撒得更均匀', dots: ['左', '中', '右'] },
  soup: { id: 'swirl', name: '画旋纹', hint: '沿汤面按顺序点三处，把奶纹拉顺', dots: ['上', '右下', '左下'] },
  drink: { id: 'rim', name: '挂杯沿', hint: '按顺序点杯沿三处，果片稳稳挂住', dots: ['左沿', '顶沿', '右沿'] },
  breakfast: { id: 'fold', name: '卷边压模', hint: '按顺序点三处，把边角收齐', dots: ['左', '中', '右'] },
});
const SIGNATURE_VARIANTS = {
  dessert: { id: 'cocoa', name: '可可筛花', hint: '掌握手法后的进阶工序：用可可粉筛出花纹' },
  soup: { id: 'cream', name: '奶油拉花', hint: '掌握手法后的进阶工序：在汤面拉一道奶线' },
  drink: { id: 'sugar', name: '糖边挂霜', hint: '掌握手法后的进阶工序：杯沿挂一圈细糖' },
  breakfast: { id: 'sesame', name: '芝麻压边', hint: '掌握手法后的进阶工序：边角压上芝麻' },
};
export function signatureFor(recipe) { const category = recipe?.category; return SIGNATURE[category] || SIGNATURE.dessert; }
// 练成一种主工序（3 次恰到好处）后，该菜系多一条进阶工序可选。
export function signatureVariants(recipe, mastered = {}) {
  const category = recipe?.category || 'dessert', method = recipe?.method || 'stir';
  const base = SIGNATURE[category] || SIGNATURE.dessert;
  const out = [{ id: base.id, name: base.name, hint: base.hint, dots: base.dots, unlocked: true }];
  if ((Number(mastered?.[method]) || 0) >= 3 && SIGNATURE_VARIANTS[category]) out.push({ ...SIGNATURE_VARIANTS[category], dots: base.dots, unlocked: true });
  return out;
}

// 5. 安全的口味分支：不额外扣料，只改变风味说明与"合不合这道菜"。
export const FLAVORS = Object.freeze([
  { id: 'classic', name: '原味', note: '保留食材本味', tag: '' },
  { id: 'fresh', name: '柠檬提味', note: '更清爽，清新风味更突出', tag: 'fresh' },
  { id: 'milky', name: '奶香加浓', note: '更醇厚，奶香风味更突出', tag: 'milky' },
]);
export function flavorMatch(recipe, flavorId) {
  const flavor = FLAVORS.find(value => value.id === flavorId);
  if (!flavor || !flavor.tag) return { id: 'classic', matched: false, note: '原味最能吃到食材本身的味道' };
  const matched = (recipe?.tags || []).includes(flavor.tag);
  const taste = flavor.tag === 'fresh' ? '清新' : '奶香';
  return { id: flavor.id, matched, note: matched ? `这道菜本来就有${taste}底子，${flavor.name}正好合拍` : `这道菜不是${taste}路线，${flavor.name}会盖住一点本味` };
}

// 3. 品质原因：把每次火候/翻面/叠层/菜系工序变成能读懂的句子。
const REASON_LABEL = { stir: '火候', flip: '翻面', layer: '叠层', signature: '菜系工序', topping: '点缀', flavor: '口味' };
export function explainQuality(input = {}) {
  const events = Array.isArray(input.events) ? input.events : [];
  const reasons = events.filter(event => event && typeof event.kind === 'string').map(event => ({
    kind: event.kind, label: REASON_LABEL[event.kind] || '手法',
    perfect: !!event.perfect, points: Number.isFinite(event.points) ? event.points : 0,
    note: String(event.note || ''),
  }));
  const perfect = reasons.filter(reason => reason.perfect).length;
  const perfectLabels = [...new Set(reasons.filter(reason => reason.perfect).map(reason => reason.label))];
  const summary = !reasons.length ? '还没有记录到具体手法，完整做一遍就能看到原因。'
    : perfect >= 2 ? `这道菜的细腻来自 ${perfect} 次恰到好处的手法，主要在${perfectLabels.join('、')}。`
      : perfect === 1 ? '有一处手法正好到位，其他步骤稳稳托住了品质。'
        : '手法都稳稳完成；想更细腻，可以等亮金时机或把落点对准中心。';
  return { reasons: reasons.slice(0, 4), perfect, summary };
}

// 4. 手法掌握：练成一种主工序三次，就记住这种手法。
export const TECHNIQUE_TIERS = Object.freeze([
  { id: 'stir', name: '轻搅慢煮', need: 3 },
  { id: 'flip', name: '掌握火候', need: 3 },
  { id: 'assemble', name: '层层搭配', need: 3 },
]);
export function masteredTechniques(progress = {}) {
  return TECHNIQUE_TIERS.map(tier => {
    const count = Math.max(0, Number(progress?.[tier.id]) || 0);
    return { ...tier, count, mastered: count >= tier.need };
  });
}

// 6. 摆盘：少量点缀与餐具选择，不改变原有拖拽摆盘。
export const PLATE_TOPPINGS = Object.freeze([
  { id: 'mint', name: '薄荷叶', points: 2 },
  { id: 'sugar', name: '糖霜星', points: 3 },
  { id: 'berry', name: '果片', points: 2 },
]);
export const PLATE_WARES = Object.freeze([
  { id: 'plate', name: '瓷盘' }, { id: 'bowl', name: '陶碗' }, { id: 'glass', name: '玻璃杯' },
]);
export function platingFlair(toppingId, wareId) {
  const topping = PLATE_TOPPINGS.find(value => value.id === toppingId) || null;
  const ware = PLATE_WARES.find(value => value.id === wareId) || null;
  return { topping, ware, points: topping ? topping.points : 0, note: `${ware?.name || '瓷盘'}${topping ? ' + ' + topping.name : ''}` };
}

// 8. 个人最佳：只比较自己的记录，避免重复领奖。
const bestScore = value => (value?.quality === 'fine' ? 2 : value?.quality === 'tasty' ? 1 : 0) * 1000 + (Number(value?.technique) || 0) * 10 + (Number(value?.plating) || 0);
export function bestComparison(best, current) {
  if (!best || !Number.isFinite(bestScore(best))) return { kind: 'first', note: '第一次做这道菜，已经记下你的手法' };
  const diff = bestScore(current) - bestScore(best);
  return diff > 0 ? { kind: 'better', note: '比上次更进了一步' } : diff === 0 ? { kind: 'same', note: '和上次一样稳' } : { kind: 'lower', note: '这次比个人最佳松了一点，原因写在下面' };
}

// 9. 备料清单：把"这道菜还缺什么、从哪来"放在同一个工作台里（同种食材合并计算）。
export function missingIngredients(recipe, variant = 'plain', stock = {}) {
  const totals = new Map();
  for (const [id, need] of recipeCost(recipe?.id, variant)) totals.set(id, (totals.get(id) || 0) + need);
  const rows = [...totals.entries()].map(([id, need]) => {
    const have = Math.max(0, Number(stock?.[id]) || 0);
    return { id, name: names(id), need, have, missing: Math.max(0, need - have), source: PANTRY[id]?.source || '家园种植后收获' };
  });
  return { rows, missing: rows.filter(row => row.missing > 0), ready: rows.every(row => row.missing === 0) };
}

// 10. 成品去向：让料理连回餐桌、茶会与居民。
const TASTE_FANS = { sweet: ['momo', 'man', 'nuo'], fresh: ['he'], milky: ['xu'], warm: ['shi'], drink: ['qi'] };
const FAN_NAMES = { momo: '大喵', man: '小满', he: '青禾', xu: '阿絮', shi: '石头', nuo: '诺诺伊', qi: '七弦' };
export function dishUses(recipe) {
  const tags = recipe?.tags || [];
  // 每种口味只举一位最合拍的朋友，避免甜点把名单占满。
  const fans = [...new Set(tags.map(tag => (TASTE_FANS[tag] || [])[0]).filter(Boolean))].slice(0, 2).map(id => FAN_NAMES[id]);
  return {
    table: '端上家里的餐桌',
    tea: tags.some(tag => ['sweet', 'drink', 'fresh'].includes(tag)) ? '很适合茶会' : '茶会也可以端一份',
    fans,
  };
}

// 可选存档：只记摘要，不复制料理/棋盘状态；旧档没有这份字段也能正常读。
function cookingExt() {
  if (!S.homesteadExt || typeof S.homesteadExt !== 'object') S.homesteadExt = { v: 1, cooking: {}, tea: {} };
  const ext = S.homesteadExt;
  if (!ext.cooking || typeof ext.cooking !== 'object') ext.cooking = {};
  const cooking = ext.cooking;
  if (!cooking.best || typeof cooking.best !== 'object') cooking.best = {};
  if (!cooking.technique || typeof cooking.technique !== 'object') cooking.technique = {};
  if (!Array.isArray(cooking.journal)) cooking.journal = [];
  return cooking;
}
export function readCookingExt() { return cookingExt(); }


export function mountCookingPlay(host, { task, recipe, isCurrent, onProgress, onFinish, onCancel, makePreview }) {
  const baked = BAKED.has(recipe.id);
  let elapsed = clamp(task.activeMs || 0, 0, 24000), operation = clamp(task.operation || 0, 0, 40), plated = task.plating > 0;
  let technique = clamp(task.technique ?? task.operation ?? 0, 0, operation);
  // 料理计时封顶后仍可继续练习翻面；交互时钟与保存的24秒计时分开。
  let interactionMs = elapsed;
  let disposed = false, paused = false, focused = document.hasFocus(), pending = false, finishing = false;
  let stage = '', gesture = null, keyStir = 0, keyFlipAt = 0, heat = 50, lastFlipAt = -2000;
  let message = '', messageUntil = 0, lastPersist = '', lastTick = performance.now(), persistedAt = lastTick;
  // 第 17 组切片的本局状态：口味、菜系工序、摆盘点缀、花式分、练习模式与品质原因。
  let flavor = 'classic', topping = '', ware = 'plate', signaturePoints = 0, signatureVariant = '', signatureDone = '', signatureMode = false, signatureDots = 0;
  let practice = null, lastBest = null, bestNoteText = '', events = [];
  let pulseKind = '', pulseUntil = 0;
  let preview, pot, pan, marker, circle, cookingStatus, dragTarget, heatInput, heatNote;
  const mainTitle = h('h3', {}, recipe.name);
  const steps = h('ol', { class: 'hs-cook-play-steps hs-cook-steps bento-row-card', 'aria-label': '制作步骤' }, ['备好食材', METHOD[recipe.method] || METHOD.assemble, '亲手摆盘'].map((text, i) => h('li', { class: 'hs-cook-step-node bento-tile', 'data-cook-step': i }, h('b', {}, i + 1), h('span', {}, text))));
  const instruction = h('p', { class: 'hs-cook-play-instruction' });
  const board = h('div', { class: 'hs-cook-play-board bento-row-card', 'data-cook-board': '' });
  const tap = createCookingTap(board, { blocked: () => blocked() || signatureMode, targetFor, center, place, turn, flip, tell, update });
  const directions = h('div', { class: 'hs-cook-directions' }, instruction, tap.toggle);
  const status = h('p', { class: 'hs-muted hs-cook-play-status', 'data-cook-status': '', role: 'status', 'aria-live': 'polite' });
  const previewHost = h('div', { class: 'hs-cook-play-preview' });
  const timerLabel = h('strong', { 'data-cook-time': '' });
  const progress = h('span', {});
  const pauseButton = button('暂停', { class: 'hs-button hs-cook-tool-btn bento-tile', 'data-cook-pause': '' });
  const finishButton = button('端出这道菜', { class: 'hs-button primary hs-cook-tool-btn bento-tile', 'data-cook-finish': '', disabled: true });
  const cancelButton = button('收好食材', { class: 'hs-button subtle hs-cook-tool-btn bento-tile', 'data-cook-cancel': '' });
  const qualityLabel = h('strong', { 'data-cook-quality': '' });
  const qualityDetail = h('span', { 'data-cook-technique': '' });
  const reasonNote = h('p', { class: 'hs-cook-reasons', 'data-cook-reasons': '' });
  const bestNote = h('p', { class: 'hs-cook-best', 'data-cook-best': '' });
  const qualityCard = h('div', { class: 'hs-cook-quality bento-row-card', 'aria-live': 'polite' }, qualityLabel, qualityDetail, reasonNote, bestNote);
  const practiceBtn = button('练习这一手', { class: 'hs-button subtle hs-cook-practice hs-cook-tool-btn bento-tile', 'data-cook-practice-btn': '' });
  const practiceBanner = h('p', { class: 'hs-cook-practice-banner', 'data-cook-practice-banner': '' });
  const flavorBar = h('div', { class: 'hs-cook-flavors hs-cook-taste bento-row-card', 'data-cook-flavors': '' });
  const prepList = h('div', { class: 'hs-cook-prep-list bento-row-card', 'data-cook-prep-list': '' });
  const signatureBar = h('div', { class: 'hs-cook-signature bento-row-card', 'data-cook-signature-bar': '' });
  const plateBar = h('div', { class: 'hs-cook-plate-tools bento-row-card', 'data-cook-plate-tools': '' });
  const usesNote = h('p', { class: 'hs-cook-uses hs-cook-taste bento-row-card', 'data-cook-uses': '' });
  const keyboardHelp = h('details', { class: 'hs-cook-play-help' }, h('summary', {}, '键盘也能一起做'), h('p', { class: 'hs-muted' }, 'Tab选中食材，回车拿起；方向键移动，回车放下。搅拌依次按→↓←↑；翻面或烘烤先↓再↑。Esc放回手中的食材。'));
  const aside = h('aside', { class: 'hs-cook-play-aside bento-row-card' }, previewHost, h('div', { class: 'hs-cook-play-clock' }, timerLabel, pauseButton), h('div', { class: 'hs-cook-play-progress', role: 'progressbar', 'aria-label': '制作时间', 'aria-valuemin': 0, 'aria-valuemax': 24 }, progress), qualityCard, usesNote, finishButton, cancelButton, keyboardHelp, h('p', { class: 'hs-muted hs-cook-play-note' }, '做错不损失食材。深绿火候、亮金时机、居中叠层更细腻；优选食材可补助品质。关闭或失焦会暂停，回来接着做。'));
  const root = h('section', { class: 'hs-cook-play', 'data-cook-method': recipe.method }, h('header', { class: 'hs-cook-play-heading bento-stat-bar' }, mainTitle, steps, practiceBtn), h('div', { class: 'hs-cook-play-workspace' }, h('div', { class: 'hs-cook-play-worktop' }, directions, board, flavorBar, prepList, signatureBar, plateBar, practiceBanner, status), aside));
  host.append(root);
  const current = () => !disposed && isCurrent() && root.isConnected;
  const blocked = () => !current() || paused || pending || finishing || !focused || document.hidden || document.documentElement.classList.contains('landscape-required');
  const stageFor = () => operation < 12 ? 'prep' : operation < 40 ? 'cook' : plated ? 'ready' : 'plate';
  const prepDone = () => Math.min(3, Math.floor(operation / 4));
  const cookDone = () => recipe.method === 'assemble' ? (operation >= 31 ? 2 : operation >= 21 ? 1 : 0) : recipe.method === 'flip' ? (operation >= 26 ? 1 : 0) : Math.max(0, Math.floor((operation - 12) / 7));
  function persist() {
    if (!current()) return false;
    // 练习模式只在本局里练手：不写制作进度、不消耗食材、不计经济。
    if (practice) return true;
    const value = { activeMs: Math.floor(elapsed), operation: Math.round(operation), technique, plated };
    const stamp = JSON.stringify(value);
    if (stamp === lastPersist) return true;
    const result = onProgress(value);
    if (result === false || result?.ok === false) { message = result?.message || '进度暂未保存，请稍后再试。'; messageUntil = performance.now() + 3000; return false; }
    lastPersist = stamp;
    return true;
  }
  function tell(text) { message = text; messageUntil = performance.now() + 2400; }
  function triggerPulse(kind = 'good', duration = 760) { pulseKind = kind; pulseUntil = performance.now() + duration; }
  function setOperation(value, text, points = value - operation) {
    if (blocked()) return;
    const next = Math.max(operation, Math.min(40, value));
    technique += clamp(Math.round(points), 0, next - operation); operation = next;
    tell(text); persist(); update(); preview?.wake();
  }
  function clearGesture() {
    if (keyStir) tap.markStep(0);
    tap.reset();
    const old = gesture; gesture = null; keyStir = 0; keyFlipAt = 0;
    if (old?.kind === 'stir') circle?.style.removeProperty('--stir-progress');
    if (old?.source) { old.source.style.transform = ''; old.source.classList.remove('is-held'); old.source.setAttribute('aria-grabbed', 'false'); }
    if (old?.pointerId != null) { try { old.capture.releasePointerCapture(old.pointerId); } catch (_) { /* 捕获可能已由浏览器释放。 */ } }
    board.classList.remove('is-stirring', 'is-dragging');
  }
  function token(label, attrs = {}, index = 0) {
    return button('', { class: 'hs-button hs-cook-play-token hs-cook-tool-btn bento-tile', ...attrs, 'data-cook-draggable': '', 'aria-label': `${label}，拿起后移动到目标`, 'aria-grabbed': 'false', 'data-tone': index % 3 });
  }
  function fillToken(node, label) { node.append(h('span', { class: 'hs-cook-play-food', 'aria-hidden': 'true' }), h('span', {}, label)); return node; }
  function renderBoard(nextStage) {
    clearGesture(); stage = nextStage; root.dataset.cookStage = stage;
    board.replaceChildren(); pot = pan = marker = circle = cookingStatus = dragTarget = heatInput = heatNote = null;
    const done = prepDone();
    if (stage === 'prep') {
      instruction.textContent = '食材分成了三小份，依次拖进料理碗。';
      const tray = h('div', { class: 'hs-cook-play-tray' });
      const inputs = task.inputs?.length ? task.inputs.map(v => v.id) : recipe.cost.map(v => v[0]);
      for (let i = 0; i < 3; i++) {
        const input = inputs[i % inputs.length];
        const label = names(input).replace(/^新鲜|^鲜/, '');
        const piece = fillToken(token(label, { 'data-cook-piece': i, disabled: i !== done }, i), label);
        piece.classList.toggle('is-done', i < done); tray.append(piece);
      }
      dragTarget = h('div', { class: 'hs-cook-play-bowl', 'data-cook-drop': 'prep', 'aria-label': '料理碗，放入食材' }, h('span', { class: 'hs-cook-play-bowl-fill', 'aria-hidden': 'true' }), h('strong', {}, `备料 ${done} / 3`));
      board.append(tray, dragTarget);
    } else if (stage === 'cook' && recipe.method === 'stir') {
      instruction.textContent = '每圈跟着绿色区调火，再沿锅边画圈。深绿区更细腻。';
      pot = h('div', { class: 'hs-cook-play-pot', 'data-cook-pot': '', tabindex: 0, role: 'application', 'aria-label': '搅拌锅：按住沿锅边画圈，或依次按右下左上' }, h('span', { class: 'hs-cook-play-ripple', 'aria-hidden': 'true' }), h('span', { class: 'hs-cook-play-spoon', 'aria-hidden': 'true' }), h('strong', {}, `轻搅 ${cookDone()} / 4`));
      circle = h('span', { class: 'hs-cook-play-stir-progress', 'aria-hidden': 'true' }); pot.append(circle);
      heatInput = h('input', { type: 'range', min: 0, max: 100, step: 1, value: heat, 'data-cook-heat': '', 'aria-label': '火力：跟着每圈的绿色区调整' });
      heatInput.addEventListener('input', () => { if (blocked()) { heatInput.value = heat; return; } heat = Number(heatInput.value); clearGesture(); update(); });
      heatNote = h('strong', { class: 'hs-cook-heat-note', 'data-cook-heat-note': '', 'aria-hidden': 'true' });
      const marks = h('span', { class: 'hs-cook-heat-marks', 'aria-hidden': 'true' },
        h('span', { class: 'hs-cook-play-heat-good' }), h('span', { class: 'hs-cook-play-heat-best' }));
      const heatBox = h('label', { class: 'hs-cook-play-heat' },
        h('span', {}, '小火'), h('div', {}, marks, heatInput), h('span', {}, '大火'), heatNote);
      board.append(pot, heatBox);
    } else if (stage === 'cook' && recipe.method === 'flip') {
      instruction.textContent = baked ? '金黄时上划调整烤盘、出炉；亮金区会更香酥。' : '金黄时向上翻面，亮金区的颜色会更均匀。';
      pan = h('div', { class: `hs-cook-play-pan ${baked ? 'is-baking' : ''}`, 'data-cook-pan': '', tabindex: 0, role: 'application', 'aria-label': `${baked ? '烤盘' : '翻面锅'}：金黄时向上划，键盘先下再上` }, h('span', { class: 'hs-cook-play-pancake', 'aria-hidden': 'true' }), h('strong', {}, `${baked ? '烘烤' : '翻面'} ${cookDone()} / 2`));
      marker = h('span', { class: 'hs-cook-play-timing-marker' });
      cookingStatus = h('span', { class: 'hs-cook-play-timing-label' });
      board.append(pan, h('div', { class: 'hs-cook-play-flip-timing', 'aria-label': `金黄区可以${baked ? '转盘与出炉' : '翻面'}，中间亮金区更细腻` }, h('span', { class: 'hs-cook-play-timing-good' }), h('span', { class: 'hs-cook-play-timing-best' }), marker), cookingStatus);
    } else if (stage === 'cook') {
      instruction.textContent = '按顺序放入同编号的位置，对准中间的圆点会更整齐。';
      const doneLayers = cookDone(), tray = h('div', { class: 'hs-cook-play-tray is-layers' }), stack = h('div', { class: 'hs-cook-play-stack' });
      for (let i = 0; i < 3; i++) {
        const piece = fillToken(token(LAYERS[i], { 'data-cook-layer': i, disabled: i !== doneLayers }, i), `${i + 1} ${LAYERS[i]}`);
        piece.classList.toggle('is-done', i < doneLayers); tray.append(piece);
        stack.append(h('div', { class: `hs-cook-play-slot ${i < doneLayers ? 'is-filled' : ''}`, 'data-cook-slot': i, 'aria-label': `${i + 1} ${LAYERS[i]}` }, i < doneLayers ? '已放好' : `${i + 1} ${LAYERS[i]}`));
      }
      board.append(tray, stack);
    } else if (stage === 'plate') {
      instruction.textContent = '把小点缀拖到盘中央，完成自己的摆盘。';
      const garnish = fillToken(token('小点缀', { 'data-cook-garnish': '' }, 2), '小点缀');
      dragTarget = h('div', { class: 'hs-cook-play-plate', 'data-cook-drop': 'plate', 'aria-label': '餐盘中央，摆放点缀' }, h('span', { class: 'hs-cook-play-plating-food', 'aria-hidden': 'true' }), h('span', { class: 'hs-cook-play-placement', 'aria-hidden': 'true' }, '+'));
      board.append(h('div', { class: 'hs-cook-play-tray is-garnish' }, garnish), dragTarget);
    } else {
      instruction.textContent = '摆盘完成，香气正在慢慢聚拢。';
      board.append(h('div', { class: 'hs-cook-play-ready' }, h('span', { 'aria-hidden': 'true' }, '✓'), h('strong', {}, '这道料理，亲手完成'), h('p', { class: 'hs-muted' }, '可以转动右侧的料理，看看自己的成品。')));
    }
    const method = stage === 'cook' ? (baked && recipe.method === 'flip' ? 'bake' : recipe.method) : stage;
    tap.render(method, instruction);
  }
  function targetFor(source) {
    if (source.hasAttribute('data-cook-piece') && stage === 'prep' && Number(source.dataset.cookPiece) === prepDone()) return dragTarget;
    if (source.hasAttribute('data-cook-layer') && stage === 'cook' && recipe.method === 'assemble' && Number(source.dataset.cookLayer) === cookDone()) return board.querySelector(`[data-cook-slot="${source.dataset.cookLayer}"]`);
    if (source.hasAttribute('data-cook-garnish') && stage === 'plate') return dragTarget;
    return null;
  }
  // ——— 第 17 组切片渲染：口味 / 备料清单 / 菜系工序 / 摆盘工具 / 品质原因 / 个人最佳 ———
  const flairNow = () => signaturePoints + platingFlair(topping, ware).points;
  const cookingMastery = () => {
    const cooking = cookingExt();
    return { progress: cooking.technique || {}, tiers: masteredTechniques(cooking.technique || {}) };
  };
  function renderFlavors() {
    const visible = stage === 'prep';
    flavorBar.hidden = !visible;
    if (!visible) { flavorBar.dataset.flavorStamp = ''; return; }
    if (flavorBar.dataset.flavorStamp === flavor) return;
    const hadFocus = flavorBar.contains(document.activeElement);
    flavorBar.dataset.flavorStamp = flavor;
    flavorBar.replaceChildren(h('span', { class: 'hs-cook-flavor-note' }, '口味'), ...FLAVORS.map(value => {
      const match = flavorMatch(recipe, value.id);
      return button(value.name, {
        class: 'hs-button ' + (value.id === flavor ? 'primary' : 'subtle') + ' hs-cook-flavor hs-cook-flavor-btn bento-tile',
        'data-cook-flavor': value.id, 'aria-pressed': String(value.id === flavor), title: match.note,
        onclick: () => {
          if (blocked()) return;
          flavor = value.id; events = events.filter(event => event.kind !== 'flavor');
          if (value.id !== 'classic') events.push({ kind: 'flavor', perfect: match.matched, points: 0, note: match.note });
          tell(match.note); update();
        },
      });
    }));
    if (hadFocus) flavorBar.querySelector(`[data-cook-flavor="${flavor}"]`)?.focus?.({ preventScroll: true });
  }
  function renderPrepList() {
    const visible = stage === 'prep';
    prepList.hidden = !visible;
    if (!visible) { prepList.dataset.prepStamp = ''; return; }
    const stock = { ...(S.crops || {}), ...(S.homestead?.pantry || {}) };
    const info = missingIngredients(recipe, task.variant, stock);
    const stamp = info.rows.map(row => `${row.id}:${row.have}/${row.need}`).join(',') + '|' + info.ready;
    if (prepList.dataset.prepStamp === stamp) return;
    prepList.dataset.prepStamp = stamp;
    prepList.replaceChildren(
      h('span', { class: 'hs-cook-prep-title' }, info.ready ? '备料已齐' : `还缺 ${info.missing.length} 种`),
      ...info.rows.map(row => h('span', { class: 'hs-cook-prep-row' + (row.missing ? ' is-missing' : '') }, `${row.name} ${Math.min(row.have, row.need)}/${row.need}`,
        h('small', {}, ` · ${row.source}`))));
  }
  function renderSignature() {
    const visible = (stage === 'plate' || stage === 'ready') && !practice;
    signatureBar.hidden = !visible;
    if (!visible) { signatureBar.dataset.signatureStamp = ''; signatureMode = false; return; }
    if (signatureMode) return;
    const variants = signatureVariants(recipe, cookingMastery().progress);
    const stamp = `${stage}|${signatureDone}|${signatureVariant}|${variants.map(value => value.id).join(',')}`;
    if (signatureBar.dataset.signatureStamp === stamp) return;
    const hadSigFocus = signatureBar.contains(document.activeElement);
    const hadStartFocus = hadSigFocus && document.activeElement?.hasAttribute?.('data-cook-signature');
    signatureBar.dataset.signatureStamp = stamp;
    const active = variants.find(value => value.id === (signatureVariant || variants[0].id)) || variants[0];
    const label = h('span', { class: 'hs-cook-signature-label' }, signatureDone ? `菜系工序 · ${active.name} 已完成` : `菜系工序 · ${active.name}`);
    const picks = variants.map(value => button(value.name, {
      class: 'hs-button ' + (value.id === active.id ? 'primary' : 'subtle') + ' hs-cook-signature-pick hs-cook-tool-btn bento-tile',
      'data-cook-signature-variant': value.id, 'aria-pressed': String(value.id === active.id), title: value.hint,
      onclick: () => { if (blocked() || signatureDone) return; signatureVariant = value.id; signatureBar.dataset.signatureStamp = ''; update(); },
    }));
    const start = button(signatureDone ? '再做一次' : '做一手', {
      class: 'hs-button hs-cook-signature-start hs-cook-tool-btn bento-tile', 'data-cook-signature': '',
      onclick: () => { if (blocked()) return; signatureMode = true; signatureDots = 0; renderBoard(stage); update(); board.querySelector('[data-cook-signature-dot="0"]')?.focus?.({ preventScroll: true }); },
    });
    signatureBar.replaceChildren(label, ...picks, start, h('span', { class: 'hs-cook-signature-hint' }, active.hint));
    if (hadStartFocus) signatureBar.querySelector('[data-cook-signature]')?.focus?.({ preventScroll: true });
    else if (hadSigFocus) signatureBar.querySelector(`[data-cook-signature-variant="${active.id}"]`)?.focus?.({ preventScroll: true });
  }
  function renderSignatureDots() {
    const existing = board.querySelector('[data-cook-signature-dots]');
    if (!signatureMode) { existing?.remove(); return; }
    if (existing) { existing.querySelector('[data-cook-signature-progress]').textContent = `${signatureDots}/3`; return; }
    const wrap = h('div', { class: 'hs-cook-signature-dots', 'data-cook-signature-dots': '' },
      h('span', {}, '按顺序点三处 · ', h('b', { 'data-cook-signature-progress': '' }, `${signatureDots}/3`)));
    for (let i = 0; i < 3; i++) wrap.append(button(String(i + 1), { class: 'hs-button hs-cook-signature-dot hs-cook-tool-btn bento-tile', 'data-cook-signature-dot': i, onclick: () => hitSignatureDot(i) }));
    board.append(wrap);
  }
  function hitSignatureDot(index) {
    if (blocked() || !signatureMode) return;
    if (index === signatureDots) { signatureDots++; audio.sfx('sparkle', signatureDots); }
    else { signatureDots = 1; audio.sfx('miss'); tell('顺序乱了，从头再来一次。'); }
    if (signatureDots >= 3) {
      signatureMode = false;
      const variants = signatureVariants(recipe, cookingMastery().progress);
      signatureDone = signatureVariant || variants[0].id;
      signaturePoints = 6;
      events = events.filter(event => event.kind !== 'signature');
      events.push({ kind: 'signature', perfect: true, points: signaturePoints, note: `菜系工序「${signatureDone}」按顺序完成` });
      audio.sfx('bell');
      triggerPulse('perfect', 960);
      tell('菜系工序完成，花式 +6');
    }
    renderBoard(stage);
    update();
    if (signatureMode) board.querySelector(`[data-cook-signature-dot="${signatureDots}"]`)?.focus?.({ preventScroll: true });
    else signatureBar.querySelector('[data-cook-signature]')?.focus?.({ preventScroll: true });
  }
  function renderPlateTools() {
    const visible = stage === 'plate' && !practice;
    plateBar.hidden = !visible;
    if (!visible) { plateBar.dataset.plateStamp = ''; return; }
    const stamp = `${topping}|${ware}`;
    if (plateBar.dataset.plateStamp === stamp) return;
    const hadWareFocus = plateBar.contains(document.activeElement) && document.activeElement?.hasAttribute?.('data-cook-ware');
    const hadToppingFocus = plateBar.contains(document.activeElement) && document.activeElement?.hasAttribute?.('data-cook-topping');
    plateBar.dataset.plateStamp = stamp;
    plateBar.replaceChildren(
      h('span', { class: 'hs-cook-plate-label' }, '摆盘'),
      ...PLATE_WARES.map(value => button(value.name, {
        class: 'hs-button ' + (value.id === ware ? 'primary' : 'subtle') + ' hs-cook-ware hs-cook-rim-btn bento-tile', 'data-cook-ware': value.id, 'aria-pressed': String(value.id === ware),
        onclick: () => { if (blocked()) return; ware = value.id; tell(`换成了${value.name}`); update(); },
      })),
      ...PLATE_TOPPINGS.map(value => button(value.name, {
        class: 'hs-button ' + (value.id === topping ? 'primary' : 'subtle') + ' hs-cook-topping hs-cook-gar-btn bento-tile', 'data-cook-topping': value.id, 'aria-pressed': String(value.id === topping),
        onclick: () => {
          if (blocked()) return;
          topping = value.id;
          events = events.filter(event => event.kind !== 'topping');
          events.push({ kind: 'topping', perfect: true, points: value.points, note: `点缀用了${value.name}` });
          tell(`点缀换成${value.name}，花式 +${value.points}`); update();
        },
      })));
    if (hadWareFocus) plateBar.querySelector(`[data-cook-ware="${ware}"]`)?.focus?.({ preventScroll: true });
    else if (hadToppingFocus) plateBar.querySelector(`[data-cook-topping="${topping}"]`)?.focus?.({ preventScroll: true });
  }
  function renderQualityExtras() {
    const info = explainQuality({ events });
    const reasonText = info.reasons.length ? info.reasons.map(reason => `${reason.label}${reason.perfect ? '恰到好处' : '稳住了'}${reason.points ? ` +${reason.points}` : ''}`).join(' · ') : '';
    setText(reasonNote, reasonText ? `品质原因：${reasonText}` : '');
    reasonNote.hidden = !reasonText;
    if (stage === 'ready' && !bestNoteText) {
      const best = cookingExt().best[recipe.id];
      const label = { normal: '家常', tasty: '可口', fine: '精致' }[best?.quality] || '';
      bestNoteText = best
        ? `个人最佳：${label} · 手法 ${best.technique}/40 · 花式 ${best.flair || 0}`
        : '个人最佳：还没有记录，这局会记下你的手法';
    }
    setText(bestNote, bestNoteText);
    bestNote.hidden = !bestNoteText;
    usesNote.hidden = stage !== 'ready';
    if (stage === 'ready') {
      const uses = dishUses(recipe);
      setText(usesNote, `这道菜可以：${uses.table} · ${uses.tea}${uses.fans.length ? ` · 送给${uses.fans.join('、')}` : ''}`);
    }
  }
  function renderPractice() {
    root.dataset.cookPractice = practice ? '1' : '0';
    practiceBanner.hidden = !practice;
    if (practice) setText(practiceBanner, '练习不消耗食材。结束后回到练习前的步骤，时间和评分也会恢复。');
    setText(practiceBtn, practice ? '结束练习' : '练习这一手');
    practiceBtn.disabled = pending || finishing; practiceBtn.setAttribute('aria-pressed', String(!!practice));
  }
  // 真实完成时只写摘要：个人最佳、手法掌握次数与最近成品；练习不写。
  function recordFinish() {
    const cooking = cookingExt();
    const quality = cookingQuality({ technique, plating: plated ? 20 : 0, primeRatio: task.primeRatio });
    const current = { quality: quality.quality, technique, plating: plated ? 20 : 0, flair: flairNow(), topping, ware, flavor };
    const best = cooking.best[recipe.id];
    lastBest = bestComparison(best, current);
    if (!best || lastBest.kind === 'better' || lastBest.kind === 'first') cooking.best[recipe.id] = { ...current, at: Date.now() };
    const methodKind = { stir: 'stir', flip: 'flip', assemble: 'layer' }[recipe.method] || 'layer';
    const perfectCount = events.filter(event => event.kind === methodKind && event.perfect).length;
    cooking.technique[recipe.method] = Math.max(0, Number(cooking.technique[recipe.method]) || 0) + perfectCount;
    cooking.journal.unshift({ recipe: recipe.id, quality: quality.quality, technique, flair: flairNow(), at: Date.now() });
    if (cooking.journal.length > 8) cooking.journal.length = 8;
    const label = { normal: '家常', tasty: '可口', fine: '精致' }[quality.quality];
    bestNoteText = `个人最佳：${label} · 手法 ${technique}/40 · 摆盘 ${plated ? 20 : 0}/20 · 花式 ${flairNow()}${lastBest.note ? `（${lastBest.note}）` : ''}`;
    try { save(); } catch (_) { /* 存档失败不影响本局展示 */ }
  }
  function place(source, x, y, distance) {
    if (blocked()) return;
    const target = targetFor(source);
    if (!target || distance < 18 || !contains(target, x, y)) { tell('再对准目标一点，食材会稳稳放好。'); update(); return; }
    if (stage === 'prep') { audio.sfx('chop', prepDone()); triggerPulse('good', 520); setOperation((prepDone() + 1) * 4, '食材放好了，继续下一份。'); }
    else if (stage === 'cook') {
      const rect = target.getBoundingClientRect(), layerIndex = cookDone(), quality = layerQuality(layerIndex, (x - rect.left) / rect.width, (y - rect.top) / rect.height);
      const before = operation;
      audio.sfx(quality.perfect ? 'good' : 'pop', layerIndex);
      triggerPulse(quality.perfect ? 'perfect' : 'good', quality.perfect ? 880 : 560);
      setOperation([21, 31, 40][layerIndex], quality.perfect ? '这一层居中叠好了，切面会更整齐。' : '这一层放好了，下一层试试对准中心。', quality.points);
      if (operation !== before) events.push({ kind: 'layer', perfect: quality.perfect, points: quality.points, note: `第 ${layerIndex + 1} 层` });
    }
    else { plated = true; audio.sfx('bell'); triggerPulse('ready', 1400); tell('点缀刚刚好，摆盘完成！'); persist(); update(); preview?.wake(); preview?.rotate?.(); }
  }
  function stir() {
    if (blocked() || stage !== 'cook' || recipe.method !== 'stir') return false;
    const before = operation, round = cookDone(), quality = stirQuality(round, heat);
    if (!quality.accepted) { tell('先把火力调到本圈绿色区，温柔地慢煮。'); return false; }
    audio.sfx('sizzle', round);
    if (quality.perfect) audio.sfx('good', round);
    triggerPulse(quality.perfect ? 'perfect' : 'good', quality.perfect ? 900 : 560);
    setOperation(Math.min(40, 12 + (round + 1) * 7), quality.perfect ? '这一圈火候细腻，看看下一圈的绿色区。' : '这一圈稳妥完成，深绿区还能更细腻。', quality.points);
    if (operation === before) return false;
    events.push({ kind: 'stir', perfect: quality.perfect, points: quality.points, note: `第 ${round + 1} 圈火候 ${heat}` });
    return true;
  }
  function turn(index) {
    if (blocked() || gesture || !pot) return;
    if (index !== keyStir) {
      tell(tap.active() ? `接着点 ${keyStir + 1}，按顺序搅完一圈。` : '顺着同一方向按右、下、左、上。');
      return;
    }
    keyStir++;
    messageUntil = 0;
    pot.style.setProperty('--stir-angle', `${keyStir * 90}deg`);
    if (keyStir === 4) { keyStir = 0; stir(); }
    if (tap.active()) tap.markStep(keyStir);
  }
  function trackStir(g, event) {
    const rect = g.capture.getBoundingClientRect();
    const cx = rect.x + rect.width / 2, cy = rect.y + rect.height / 2;
    // 低帧率下浏览器会把多段移动一起送达，逐点判定，每帧只重绘一次。
    const samples = event.getCoalescedEvents?.();
    for (const point of samples?.length ? samples : [event]) {
      const x = point.clientX - cx, y = point.clientY - cy;
      g.stroke = stirSample(g.stroke, x, y, rect.width);
      if (g.stroke?.progress === 1 && stir()) g.stroke = stirSample(null, x, y, rect.width);
      if (g !== gesture) return;
    }
    board.classList.toggle('is-stirring', !!g.stroke);
    if (g.stroke) g.capture.style.setProperty('--stir-angle', `${g.stroke.angle * 180 / Math.PI}deg`);
    circle.style.setProperty('--stir-progress', `${(g.stroke?.progress || 0) * 100}%`);
  }
  const timing = () => (interactionMs % 3600) / 3600;
  const sweet = () => flipQuality(timing()).accepted;
  function flip() {
    if (blocked() || stage !== 'cook' || recipe.method !== 'flip') return;
    if (interactionMs - lastFlipAt < 650) return;
    lastFlipAt = interactionMs;
    const quality = flipQuality(timing());
    if (!quality.accepted) { tell('还差一点点，等金黄区再试一次。'); update(); return; }
    const done = cookDone(), before = operation;
    audio.sfx('sizzle', done ? 2 : 0);
    if (quality.perfect) audio.sfx('good', done ? 2 : 0);
    triggerPulse(quality.perfect ? 'perfect' : 'good', quality.perfect ? 920 : 560);
    setOperation(done ? 40 : 26, quality.perfect ? (baked ? '亮金时机刚刚好，边缘更香酥！' : '这次翻面很细腻，颜色正好！') : '金黄时机稳稳接住了，亮金区还能更细腻。', quality.points);
    if (operation !== before) events.push({ kind: 'flip', perfect: quality.perfect, points: quality.points, note: done ? '第二次翻面' : '第一次翻面' });
  }
  function pointerDown(event) {
    if (blocked() || gesture || tap.active() || event.button !== 0 || event.isPrimary === false) return;
    const source = event.target?.closest?.('[data-cook-draggable]');
    if (source && board.contains(source) && !source.disabled && targetFor(source)) {
      event.preventDefault(); event.stopPropagation(); source.focus({ preventScroll: true });
      gesture = { kind: 'drag', stage, source, capture: source, pointerId: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
      source.classList.add('is-held'); source.setAttribute('aria-grabbed', 'true'); board.classList.add('is-dragging');
    } else if (event.target instanceof Node && ((pot && pot.contains(event.target)) || (pan && pan.contains(event.target)))) {
      event.preventDefault(); event.stopPropagation(); const capture = pot || pan; capture.focus({ preventScroll: true });
      gesture = { kind: pot ? 'stir' : 'flip', stage, capture, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      if (pot) trackStir(gesture, event);
    } else return;
    try { gesture.capture.setPointerCapture(event.pointerId); } catch (_) { /* 合成事件或部分 WebView 不支持捕获时仍由监听跟踪 */ }
  }
  function pointerMove(event) {
    const g = gesture; if (!g || event.pointerId !== g.pointerId) return;
    if (blocked() || stage !== g.stage) { clearGesture(); return; }
    event.preventDefault(); event.stopPropagation();
    if (g.kind === 'drag') {
      const dx = event.clientX - g.x, dy = event.clientY - g.y; g.distance = Math.max(g.distance, Math.hypot(dx, dy)); g.source.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (g.kind === 'stir') {
      trackStir(g, event);
    }
  }
  function pointerUp(event) {
    const g = gesture; if (!g || event.pointerId !== g.pointerId) return;
    event.preventDefault(); event.stopPropagation(); const allowed = !blocked() && stage === g.stage;
    if (allowed && g.kind === 'stir') trackStir(g, event);
    clearGesture(); if (!allowed) return;
    if (g.kind === 'drag') place(g.source, event.clientX, event.clientY, g.distance);
    else if (g.kind === 'flip') { const r = g.capture.getBoundingClientRect(); if (g.y - event.clientY >= Math.max(36, r.height * .3) && Math.abs(event.clientX - g.x) < r.width * .65) flip(); else { tell(baked ? '托住烤盘，从下向上轻轻滑动。' : '从锅的下半部，向上轻划一段。'); update(); } }
  }
  function keyDown(event) {
    if (blocked() || tap.key(event)) return;
    if (event.key === 'Escape' && gesture) { event.preventDefault(); event.stopPropagation(); clearGesture(); tell('食材已轻轻放回原处。'); update(); return; }
    if (event.key === 'Escape' && signatureMode) { event.preventDefault(); event.stopPropagation(); signatureMode = false; signatureDots = 0; renderBoard(stage); tell('已收起菜系工序。'); update(); return; }
    const source = event.target.closest('[data-cook-draggable]');
    if (source && board.contains(source) && !source.disabled && targetFor(source)) {
      if (tap.active()) return;
      if (!['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      if (event.key === 'Enter' || event.key === ' ') {
        if (event.repeat) return;
        if (!gesture) { const c = center(source); gesture = { kind: 'keyboard', stage, source, capture: source, x: c.x, y: c.y, dx: 0, dy: 0 }; source.classList.add('is-held'); source.setAttribute('aria-grabbed', 'true'); tell('已拿起，用方向键移到目标，再按回车。'); }
        else if (gesture.source === source && gesture.kind === 'keyboard') { const g = gesture; clearGesture(); place(source, g.x + g.dx, g.y + g.dy, Math.hypot(g.dx, g.dy)); }
      } else if (gesture?.kind === 'keyboard' && gesture.source === source) {
        const r = board.getBoundingClientRect(), g = gesture, dx = event.key === 'ArrowLeft' ? -20 : event.key === 'ArrowRight' ? 20 : 0, dy = event.key === 'ArrowUp' ? -20 : event.key === 'ArrowDown' ? 20 : 0;
        g.dx = clamp(g.x + g.dx + dx, r.left + 6, r.right - 6) - g.x; g.dy = clamp(g.y + g.dy + dy, r.top + 6, r.bottom - 6) - g.y; source.style.transform = `translate(${g.dx}px,${g.dy}px)`;
      }
      update(); return;
    }
    if (pot && event.target === pot && event.key.startsWith('Arrow')) {
      event.preventDefault(); event.stopPropagation(); if (event.repeat || gesture) return;
      turn(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].indexOf(event.key));
      update();
    } else if (pan && event.target === pan && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault(); event.stopPropagation(); if (event.repeat || gesture) return;
      if (event.key === 'ArrowDown') { keyFlipAt = performance.now(); tell(baked ? '已经托住烤盘，金黄时按上键。' : '已经稳住锅，金黄时按上键。'); }
      else if (keyFlipAt && performance.now() - keyFlipAt >= 100 && performance.now() - keyFlipAt < 2000) { keyFlipAt = 0; flip(); }
      update();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const grp = event.target?.closest?.('[data-cook-flavors], [data-cook-signature-bar], [data-cook-plate-tools], [data-cook-signature-dots], .hs-cook-play-actions');
      if (!grp) return;
      const btns = [...grp.querySelectorAll('button:not(:disabled)')];
      const idx = btns.indexOf(event.target?.closest?.('button'));
      if (idx >= 0 && btns.length > 1) {
        event.preventDefault(); event.stopPropagation();
        btns[(idx + (event.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]?.focus?.({ preventScroll: true }); audio.sfx('tab');
      }
    }
  }
  function progressHint(remain, qualityName) {
    if (stage === 'prep') return `先放入第 ${prepDone() + 1} 份备料。`;
    if (stage === 'plate') return '还差最后一笔小点缀。';
    if (stage === 'ready') return remain ? '摆盘完成，稍等香气变得浓郁。' : `亲手做好的${qualityName}料理，可以端出去了。`;
    if (recipe.method === 'assemble') return `现在摆放第 ${cookDone() + 1} 层，对准中心更整齐。`;
    if (recipe.method === 'flip') return '失手可以再试，选准时机会更细腻。';
    const q = stirQuality(cookDone(), heat);
    if (!q.accepted) return `第 ${cookDone() + 1} 圈，火力调到 ${q.low} 至 ${q.high} 之间。`;
    const aim = `火力 ${q.perfectLow} 至 ${q.perfectHigh} 更细腻。`;
    if (tap.active()) return `第 ${cookDone() + 1} 圈，请点 ${keyStir + 1}。${aim}`;
    return '沿锅边画圈，' + aim;
  }
  function update() {
    if (!current()) return;
    const next = stageFor(); if (stage !== next) renderBoard(next);
    // 每件备料/每层搭配完成后重建工作台，旧节点不再能再次提交。
    if ((stage === 'prep' && Number(board.querySelector('[data-cook-piece]:not(:disabled)')?.dataset.cookPiece) !== prepDone()) || (stage === 'cook' && recipe.method === 'assemble' && Number(board.querySelector('[data-cook-layer]:not(:disabled)')?.dataset.cookLayer) !== cookDone())) renderBoard(stage);
    const stopped = blocked(); root.classList.toggle('is-paused', stopped); root.dataset.cookPaused = stopped ? 'yes' : 'no';
    const step = stage === 'prep' ? 0 : stage === 'cook' ? 1 : 2;
    steps.querySelectorAll('li').forEach((node, i) => { node.classList.toggle('is-current', i === step); node.classList.toggle('is-complete', i < step || stage === 'ready'); node.setAttribute('aria-current', i === step ? 'step' : 'false'); });
    const remain = Math.max(0, Math.ceil((24000 - elapsed) / 1000));
    root.style.setProperty('--cook-op-progress', `${Math.round((operation / 40) * 100)}%`);
    timerLabel.textContent = remain ? `手作 ${remain} 秒` : plated && operation >= 40 ? '可以出餐啦' : '时间正好';
    progress.style.width = `${elapsed / 240}%`; progress.parentElement.setAttribute('aria-valuenow', String(Math.floor(elapsed / 1000)));
    // Keep labels stable between changes, including the live quality announcement.
    setText(pauseButton, paused || !focused ? '继续制作' : '暂停'); pauseButton.setAttribute('aria-pressed', String(paused || !focused)); pauseButton.disabled = pending || finishing;
    finishButton.disabled = practice ? (pending || finishing) : (stopped || elapsed < 24000 || operation < 40 || !plated);
    setText(finishButton, practice ? '结束练习' : '端出这道菜');
    cancelButton.hidden = !!practice;
    cancelButton.disabled = !!practice || pending || finishing;
    tap.toggle.disabled = stopped || signatureMode;
    const potential = cookingQuality({ operation: 40, technique: technique + 40 - operation, plating: 20, primeRatio: task.primeRatio });
    const qualityName = { normal: '家常', tasty: '可口', fine: '精致' }[potential.quality];
    setText(qualityLabel, `${operation >= 40 ? '出餐品质' : '完成后有望'} · ${qualityName}`);
    qualityLabel.dataset.cookQuality = potential.quality;
    setText(qualityDetail, `技法 ${technique}/40 · 原料 +${potential.ingredientBonus}`);
    const activePulse = performance.now() < pulseUntil ? pulseKind : '';
    let sweetSpot = false, perfectSpot = false;
    if (pot) {
      const q = stirQuality(cookDone(), heat);
      sweetSpot = q.accepted; perfectSpot = q.perfect;
      pot.querySelector('strong').textContent = `轻搅 ${cookDone()} / 4`;
      pot.classList.toggle('is-warm', q.accepted);
      pot.classList.toggle('is-perfect', q.perfect);
      pot.dataset.cookSweet = q.accepted ? 'yes' : 'no';
      pot.dataset.cookPerfect = q.perfect ? 'yes' : 'no';
      pot.style.setProperty('--pot-border', q.perfect ? '#6f9e69' : '#a9b596');
      pot.style.setProperty('--pot-glow', q.perfect ? '22px' : q.accepted ? '12px' : '0px');
      pot.style.setProperty('--pot-glow-color', q.perfect ? 'rgba(255,232,148,.75)' : 'rgba(169,181,150,.38)');
      circle?.style.setProperty('--stir-glow', q.perfect ? '6px' : '0px');
      heatInput.disabled = stopped;
      heatInput.setAttribute('aria-label', `第${cookDone() + 1}圈火力：${q.low}至${q.high}可完成，${q.perfectLow}至${q.perfectHigh}更细腻`);
      const heatCue = q.perfect ? '细腻' : q.accepted ? '合适' : heat < q.low ? '加火' : '减火';
      const heatText = heat + ' ' + heatCue;
      setText(heatNote, heatText);
      heatInput.setAttribute('aria-valuetext', heatText);
      heatInput.dataset.heatCenter = q.center;
      board.style.setProperty('--heat-low', `${q.low}%`); board.style.setProperty('--heat-span', `${q.high - q.low}%`);
      board.style.setProperty('--heat-best-low', `${q.perfectLow}%`); board.style.setProperty('--heat-best-span', `${q.perfectHigh - q.perfectLow}%`);
    }
    if (pan) {
      const q = flipQuality(timing());
      sweetSpot = q.accepted; perfectSpot = q.perfect;
      pan.dataset.cookSweet = q.accepted ? 'yes' : 'no';
      pan.dataset.cookPerfect = q.perfect ? 'yes' : 'no';
      pan.classList.toggle('is-golden', q.accepted);
      pan.classList.toggle('is-perfect', q.perfect);
      pan.querySelector('strong').textContent = `${baked ? '烘烤' : '翻面'} ${cookDone()} / 2`;
      marker.style.left = `${timing() * 100}%`;
      cookingStatus.textContent = q.perfect ? '亮金时机，细腻出手！' : q.accepted ? (tap.active() ? '金黄了，点一下' : '金黄了，可以向上划') : '等一等，香味在酝酿';
      board.style.setProperty('--timing-best-glow', q.perfect ? '12px' : '0px');
      board.style.setProperty('--timing-best-scale', q.perfect ? '1.16' : '1');
    }
    const readyCanServe = stage === 'ready' && elapsed >= 24000 && operation >= 40 && plated && !stopped;
    board.dataset.cookPulse = activePulse || (perfectSpot ? 'sweet' : '');
    board.classList.toggle('is-sweet-spot', perfectSpot);
    board.classList.toggle('is-pulse-hit', !!activePulse);
    board.style.setProperty('--board-glow-blur', activePulse === 'perfect' || activePulse === 'ready' ? '26px' : perfectSpot || readyCanServe ? '18px' : sweetSpot || activePulse === 'good' ? '10px' : '0px');
    board.style.setProperty('--board-glow-color', activePulse === 'perfect' || perfectSpot ? 'rgba(255,224,122,.56)' : activePulse === 'ready' || readyCanServe ? 'rgba(245,176,132,.48)' : sweetSpot || activePulse === 'good' ? 'rgba(168,196,142,.38)' : 'transparent');
    board.style.setProperty('--ready-halo', readyCanServe ? '24px' : '14px');
    board.style.setProperty('--ready-badge-scale', activePulse === 'ready' ? '1.08' : readyCanServe ? '1.04' : '1');
    qualityCard.style.setProperty('--quality-glow', activePulse === 'perfect' || readyCanServe ? '14px' : '0px');
    root.dataset.cookCeremony = readyCanServe ? 'ready' : stage === 'ready' ? 'simmering' : 'none';
    const hint = stopped ? '制作已暂停，准备好再继续。' : performance.now() < messageUntil ? message : progressHint(remain, qualityName);
    setText(status, hint);
    renderFlavors(); renderPrepList(); renderSignature(); renderSignatureDots(); renderPlateTools(); renderQualityExtras(); renderPractice();
  }
  tap.toggle.addEventListener('click', () => {
    if (blocked() || signatureMode) return;
    audio.sfx('click');
    clearGesture(); tap.switchMode(); renderBoard(stage); update();
  });
  pauseButton.addEventListener('click', () => { if (!current() || pending || finishing) return; audio.sfx('click'); clearGesture(); paused = !(paused || !focused); focused = document.hasFocus(); lastTick = performance.now(); persist(); update(); preview?.wake(); });
  finishButton.addEventListener('click', () => {
    // 练习模式：按钮只负责结束练习，不结算、不消耗、不写档。
    if (practice) { togglePractice(); return; }
    if (blocked() || elapsed < 24000 || operation < 40 || !plated) return;
    clearGesture(); if (!persist()) { update(); return; }
    recordFinish();
    triggerPulse('ready', 1200);
    finishing = true; update();
    try { const result = onFinish(); if (result?.ok === false && current()) { finishing = false; tell(result.message || '暂时不能出餐，请再试一次。'); update(); } } catch (error) { finishing = false; tell('这道菜已备好，请稍后再试。'); update(); throw error; }
  });
  practiceBtn.addEventListener('click', togglePractice);
  function togglePractice() {
    if (pending || finishing || !current()) return;
    audio.sfx('click');
    clearGesture();
    // 练习借用同一工作台。两个退出按钮都先还原正式状态，才允许下一次自动保存。
    if (!practice) {
      if (!persist()) { update(); return; }
      practice = { operation, technique, plated, elapsed, interactionMs, lastFlipAt, heat, flavor, events: events.slice(), bestNoteText };
      tell('练习不消耗食材，也不计入成绩。');
    } else {
      ({ operation, technique, plated, elapsed, interactionMs, lastFlipAt, heat, flavor, events, bestNoteText } = practice);
      practice = null;
      tell('练习结束，已回到原来的步骤。');
    }
    signatureMode = false;
    signatureDots = 0;
    lastTick = performance.now();
    pulseUntil = 0;
    renderBoard(stageFor());
    update();
  }
  cancelButton.addEventListener('click', async () => {
    if (!current() || pending || finishing) return;
    clearGesture(); persist(); pending = true; update(); preview?.wake();
    try { await onCancel(); } finally { if (current()) { pending = false; focused = document.hasFocus(); lastTick = performance.now(); update(); preview?.wake(); } }
  });
  previewHost.addEventListener('click', () => { if (!blocked()) { audio.sfx('bubble'); preview?.rotate?.(); } });
  const stopInput = () => { clearGesture(); persist(); lastTick = performance.now(); update(); preview?.wake(); };
  const blur = () => { focused = false; stopInput(); }, focus = () => { focused = true; lastTick = performance.now(); update(); preview?.wake(); };
  const visibility = () => { stopInput(); }, resize = () => { stopInput(); };
  const cancelPointer = event => { if (gesture?.pointerId === event.pointerId) clearGesture(); };
  const preventTouch = event => { if (!tap.active() && !event.target?.closest?.('input[type="range"],button[data-cook-signature-dot]') && event.cancelable) event.preventDefault(); };
  board.addEventListener('touchstart', preventTouch, { passive: false });
  root.addEventListener('pointerdown', pointerDown); root.addEventListener('pointermove', pointerMove); root.addEventListener('pointerup', pointerUp);
  root.addEventListener('pointercancel', cancelPointer); root.addEventListener('keydown', keyDown);
  window.addEventListener('blur', blur); window.addEventListener('focus', focus); window.addEventListener('resize', resize); document.addEventListener('visibilitychange', visibility);
  update();
  preview = makePreview(previewHost, recipe.id, { cooking: true, variant: task.variant, progress: () => Math.min(1, operation / 40 * .85 + (plated ? .15 : 0)), paused: blocked });
  const tick = setInterval(() => {
    if (!current()) { clearGesture(); return; }
    const now = performance.now(), dt = clamp(now - lastTick, 0, 1000), prevElapsed = elapsed; lastTick = now;
    if (!blocked()) {
      elapsed = Math.min(24000, elapsed + dt); interactionMs += dt;
      if (stage === 'ready' && prevElapsed < 24000 && elapsed >= 24000) { triggerPulse('ready', 1400); audio.sfx('bell'); preview?.rotate?.(); }
      else if (stage === 'ready' && elapsed < 24000 && Math.floor(elapsed / 1600) !== Math.floor(prevElapsed / 1600)) preview?.rotate?.();
    } else clearGesture();
    if (now - persistedAt >= 1000) { persistedAt = now; persist(); }
    update();
  }, 100);
  return {
    wake() { if (current()) { lastTick = performance.now(); update(); preview?.wake(); } },
    dispose(saveProgress = true) {
      if (disposed) return;
      if (saveProgress) persist(); clearGesture(); disposed = true; clearInterval(tick);
      window.removeEventListener('blur', blur); window.removeEventListener('focus', focus); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', visibility);
      tap.dispose();
      board.removeEventListener('touchstart', preventTouch);
      root.removeEventListener('pointerdown', pointerDown); root.removeEventListener('pointermove', pointerMove); root.removeEventListener('pointerup', pointerUp); root.removeEventListener('pointercancel', cancelPointer); root.removeEventListener('keydown', keyDown);
      root.querySelectorAll('button,input').forEach(node => { node.disabled = true; }); preview?.dispose();
    },
  };
}
