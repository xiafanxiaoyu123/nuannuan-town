// 樱花祭：照样编花、带提示的记忆花样、自己设计、镜像与共同创作。规则不读取存档或时钟。
export const FLOWER_PATTERN = ['pink', 'cream', 'pink', 'leaf', 'cream'];
export const FLOWERS = {
  pink: { name: '粉樱花', short: '粉', color: '#f3a3ba', story: '小桃说，粉樱花是三月第一场风留下的颜色。' },
  cream: { name: '白小花', short: '白', color: '#fff2c2', story: '白小花来自暖暖去年春天种下的那一角花圃。' },
  leaf: { name: '嫩绿叶', short: '叶', color: '#9dceb0', story: '嫩绿叶是花材里唯一带露水的，叶脉里还留着清晨。' },
  blue: { name: '铃兰蓝', short: '铃', color: '#9fc6e8', story: '铃兰蓝长在井边背阴处，小桃采它时总要放轻脚步。' },
  sun: { name: '金盏黄', short: '金', color: '#f3c964', story: '金盏黄是花架底下自己冒出来的，像一小片不肯走的阳光。' },
};
export const RIBBONS = {
  rose: { name: '樱桃红缎带', color: '#cf6b84' },
  sky: { name: '晴空蓝缎带', color: '#84b8d4' },
  sun: { name: '奶油黄缎带', color: '#e3bd60' },
};
export const RECIPIENTS = {
  xiaotao: { name: '送给小桃', ending: '小桃把花环捧在胸前转了一圈：“我就知道，暖暖编的春天会最好看！明年我们还来这里，好不好？”', wear: '小桃把花环扣在草帽边上，跑起来时花瓣一晃一晃。' },
  nonoy: { name: '送给诺诺伊', ending: '诺诺伊在缎带上认真理了一个小结：“我会把它挂在工作台旁。抬起头，就能记得今天也有好好休息。”', wear: '诺诺伊把花环挂在工具墙的钩子上，正好照着窗外的光。' },
  self: { name: '留给自己', ending: '小桃替暖暖扶正花环：“这次也给自己留一份喜欢吧！”花影落在肩头，你们一起在野餐角坐了下来。', wear: '暖暖把花环摆在窗台，花瓣的影子落在茶杯里。' },
};
export const config = {
  title: '春风花环台', host: '小桃', scene: '花架与野餐角',
  intro: '小桃铺开了装满樱花、白花和嫩叶的小托盘：“先一起学一个花样，再试着记一记。最后那一圈春天，就按你喜欢的样子来！”',
  instruction: '从左往右看花形和名字，先跟样练习，再凭记忆编花。选错不拆花，看提示不扣分。最后自由设计八枝，可以镜像补枝、预览或轮流加花。只留最后一圈作纪念，不计时，也不花材料。',
  steps: ['跟着小桃编一圈', '记住春风的花样', '编一份自己的春天'],
  done: '花环编好了，春天也有了属于你的配色。',
};
const MEMORY_PATTERNS = [
  ['leaf', 'pink', 'cream', 'pink', 'leaf', 'cream'],
  ['cream', 'leaf', 'pink', 'cream', 'pink', 'leaf'],
  ['pink', 'cream', 'leaf', 'cream', 'leaf', 'pink'],
];
// 记忆花样的三种变化：原样、整圈轻转、遮住一枝。
export const MEMORY_VIEWS = Object.freeze(['plain', 'rotate', 'mask']);
export const MEMORY_VIEW_TEXT = Object.freeze({ plain: '原样记忆', rotate: '花样会轻轻转起来', mask: '有一枝被叶子挡住了' });
// 可选花样卡：多次参加时换一张普通花样练手。
export const PATTERN_CARDS = Object.freeze([
  Object.freeze({ id: 'breeze', name: '微风五枝', pattern: Object.freeze(['pink', 'leaf', 'cream', 'pink', 'cream']) }),
  Object.freeze({ id: 'petal', name: '落瓣五枝', pattern: Object.freeze(['cream', 'pink', 'cream', 'leaf', 'pink']) }),
  Object.freeze({ id: 'lane', name: '花巷五枝', pattern: Object.freeze(['leaf', 'cream', 'pink', 'leaf', 'pink']) }),
]);
const variant = seed => Number.isFinite(Number(seed)) ? Math.abs(Math.trunc(Number(seed))) % MEMORY_PATTERNS.length : 0;
export const memoryViewOf = seed => MEMORY_VIEWS[variant(seed) % MEMORY_VIEWS.length];
export const memoryMaskIndex = seed => 1 + (Number.isFinite(Number(seed)) ? Math.abs(Math.trunc(Number(seed))) % 4 : 0);
// 每片花瓣的大小、前后层与朝向：让成品读得出立体差别，也便于断言。
export function petalLayout(index, total = 8) {
  const i = Math.max(0, Math.trunc(Number(index) || 0)), n = Math.max(1, Math.trunc(Number(total) || 8));
  const angle = -Math.PI / 2 + i * Math.PI * 2 / n;
  return {
    left: Number((50 + Math.cos(angle) * 38).toFixed(2)), top: Number((50 + Math.sin(angle) * 38).toFixed(2)),
    size: i % 3 === 0 ? 34 : i % 3 === 1 ? 30 : 27,
    layer: i % 2 === 0 ? 'front' : 'back',
    tilt: ((i * 37) % 61) - 30,
  };
}
// 镜像工具：把前半圈反着补到后半圈，未编的位置留空，不替玩家定颜色。
export function mirrorDesign(items, slots = 8) {
  const n = Math.max(2, Math.trunc(Number(slots) || 8)), half = Math.floor(n / 2);
  const head = (Array.isArray(items) ? items : []).slice(0, half);
  const tail = [...head].reverse();
  return [...head, ...tail];
}
// 共同创作：两人轮流加一枝，先小桃、再暖暖。
export const duetTurnOf = count => (Math.trunc(Number(count) || 0) % 2 === 0 ? '小桃' : '暖暖');
export const flowerStories = items => [...new Set((Array.isArray(items) ? items : []).map(id => FLOWERS[id]?.story).filter(Boolean))];
const patternOfCard = id => PATTERN_CARDS.find(card => card.id === id);

export function create(seed = 0) {
  const n = variant(seed), teaching = [...FLOWER_PATTERN];
  if (n) teaching.push(...teaching.splice(0, n));
  return { kind: 'sakura', phase: 0, done: false, ready: false, message: '', seed: n,
    pattern: teaching, memoryPattern: [...MEMORY_PATTERNS[n]], flowers: [], samples: [],
    memoryStarted: false, hintOpen: false, hints: 0, ribbon: null, recipient: null, mistakes: 0,
    memoryView: memoryViewOf(seed), maskIndex: memoryMaskIndex(seed), mirrored: false, preview: false,
    duet: false, duetRounds: 0, patternCard: null, gallery: [], wear: '' };
}
const desired = s => s.phase === 0 ? s.pattern : s.memoryPattern;
const required = s => s.phase < 2 ? desired(s).length : 8;
const present = (map, id) => typeof id === 'string' && Object.hasOwn(map, id);
export function step(s, action) {
  if (!s || s.kind !== 'sakura' || s.done || !action || typeof action !== 'object') return false;
  // 拖拽插花与点击使用同一套规则，只补事件来源。
  if (action.type === 'drop' && present(FLOWERS, action.id)) action = { type: 'flower', id: action.id };
  if (action.type === 'hint') {
    if (s.phase === 2) { s.message = '这一圈没有标准答案。选满八枝花材，搭一条缎带，再决定把心意送给谁。镜像补一枝能把前半圈对称补齐；整圈预览可以先看看效果。'; return true; }
    if (s.phase === 0) {
      s.hints++; s.message = s.ready ? '五枝都编对了！可以点“下一步”去试试记忆花样，也可以撤回最后一枝。' : '照着上方的花样，从左往右编。现在第 ' + (s.flowers.length + 1) + ' 枝要用' + FLOWERS[s.pattern[s.flowers.length]].name + '；已编好的花不会被拆掉。'; return true;
    }
    s.hintOpen = !s.hintOpen; if (s.hintOpen) s.hints++;
    s.message = s.hintOpen ? '花样可以一直看着，没有扣分。准备好后也可以再把它收起来。' : '花样收好了。忘了就再打开，慢慢编就好。'; return true;
  }
  if (action.type === 'patternCard' && s.phase === 0 && !s.flowers.length && present(Object.fromEntries(PATTERN_CARDS.map(card => [card.id, card])), action.id)) {
    const card = patternOfCard(action.id);
    s.patternCard = card.id; s.pattern = [...card.pattern];
    s.message = '换上了「' + card.name + '」花样卡。这一局先照着它编，原来的春风花样之后还能再选回来。'; return true;
  }
  if (action.type === 'memory-start' && s.phase === 1 && !s.memoryStarted) {
    s.memoryStarted = true; s.hintOpen = false;
    s.message = s.memoryView === 'rotate' ? '花样转起来了。从左边第一枝开始，想不起来就点“看看花样”。' : s.memoryView === 'mask' ? '有一枝被叶子挡住了。从左边第一枝开始，慢慢想。' : '花样收起来了。从左边第一枝开始，想不起来就点“看看花样”。';
    return true;
  }
  if (action.type === 'undo') {
    if (!s.flowers.length) return false;
    const old = s.flowers.pop(); s.ready = false;
    s.message = '取回了最后一枝' + FLOWERS[old].name + '，前面编好的花保留。'; return true;
  }
  if (action.type === 'mirror' && s.phase === 2) {
    const next = mirrorDesign(s.flowers, 8);
    if (next.length <= s.flowers.length) { s.message = '再编一枝，镜像工具就能把前半圈搬到后半圈。'; return false; }
    s.flowers = next; s.mirrored = true; s.ready = s.flowers.length === 8;
    s.message = '镜像补好了：后半圈是前半圈的倒影，还可以继续换花材。'; return true;
  }
  if (action.type === 'preview' && s.phase === 2) {
    s.preview = !s.preview;
    s.message = s.preview ? '整圈预览打开了。看到空位就再添一枝，关掉预览继续编。' : '整圈预览收起来了。'; return true;
  }
  if (action.type === 'duet' && s.phase === 2) {
    s.duet = !s.duet; s.duetRounds = 0;
    s.message = s.duet ? '共同创作打开了：小桃先加一枝，再轮到暖暖；两个人轮流把这一圈编满。' : '回到一个人慢慢编。已经加过的花都留着。'; return true;
  }
  if (action.type === 'flower') {
    if (!present(FLOWERS, action.id) || s.flowers.length >= required(s) || (s.phase === 1 && !s.memoryStarted)) return false;
    if (s.phase < 2 && action.id !== desired(s)[s.flowers.length]) {
      s.mistakes++; s.message = '这枝先放回托盘。前面 ' + s.flowers.length + ' 枝都保留；再想想第 ' + (s.flowers.length + 1) + ' 枝，也可以打开花样看看。'; return false;
    }
    s.flowers.push(action.id); s.ready = s.phase < 2 && s.flowers.length === required(s);
    if (s.phase === 2 && s.duet) { s.duetRounds++; s.message = '第 ' + s.duetRounds + ' 枝由' + duetTurnOf(s.duetRounds - 1) + '放入，接着轮到' + duetTurnOf(s.duetRounds) + '。'; }
    else s.message = s.ready ? (s.phase === 0 ? '第一圈编好了！小桃把它挂上花架。准备好后，再试试记忆花样。' : '六枝都对上了！这圈留在野餐桌边，最后来编你自己喜欢的那一圈。')
      : s.phase === 2 ? (s.flowers.length === 8 ? '八枝花材围成一圈了。挑好缎带和收花的人，就可以系结送出。' : '这一枝很适合你的春天，还可以继续搭配。') : '这一枝刚刚好。接着编第 ' + (s.flowers.length + 1) + ' 枝。';
    return true;
  }
  if (action.type === 'next' && s.ready && s.phase < 2) {
    s.samples.push([...s.flowers]); s.phase++; s.flowers = []; s.ready = false; s.hintOpen = false; s.preview = false;
    s.message = s.phase === 1 ? '先看看这次的' + (s.memoryView === 'rotate' ? '旋转' : s.memoryView === 'mask' ? '遮住一枝的' : '') + '花样，不着急；看好了再点“收起花样，开始编”。' : '最后一圈交给你设计。八个位置可以重复用同一种花，没有对错；也可以用镜子和共同创作。'; return true;
  }
  if (action.type === 'ribbon' && s.phase === 2 && present(RIBBONS, action.id)) {
    s.ribbon = action.id; s.message = '选好了' + RIBBONS[action.id].name + '，还可以继续换。'; return true;
  }
  if (action.type === 'recipient' && s.phase === 2 && present(RECIPIENTS, action.id)) {
    s.recipient = action.id; s.message = action.id === 'self' ? '给自己留一份喜欢，也是很好的选择。' : '这份春天' + RECIPIENTS[action.id].name + '。'; return true;
  }
  if (action.type === 'finish' && s.phase === 2) {
    if (s.flowers.length !== 8 || !s.ribbon || !s.recipient) {
      s.message = s.flowers.length !== 8 ? '花环还差 ' + (8 - s.flowers.length) + ' 枝。' : !s.ribbon ? '先挑一条喜欢的缎带吧。' : '还没决定这份心意送给谁呢。'; return false;
    }
    s.done = true; s.ready = true; s.wear = RECIPIENTS[s.recipient].wear;
    s.gallery.push({ flowers: [...s.flowers], ribbon: s.ribbon, recipient: s.recipient, mirrored: s.mirrored, card: s.patternCard, duet: s.duet, rounds: s.duetRounds });
    if (s.gallery.length > 3) s.gallery.shift();
    s.message = RECIPIENTS[s.recipient].ending; return true;
  }
  return false;
}
const flowerNames = items => items.map(id => FLOWERS[id].name).join('、');
// 记忆花样在界面上的显示：旋转用角度，遮挡用问号。
export function memoryHintFor(s) {
  if (!s || s.phase !== 1 || !s.memoryStarted || s.hintOpen) return { masked: -1, rotate: 0 };
  return { masked: s.memoryView === 'mask' ? s.maskIndex : -1, rotate: s.memoryView === 'rotate' ? 12 : 0 };
}
export function keepsake(s) {
  return { flowers: [...s.flowers], ribbon: s.ribbon, recipient: s.recipient, wear: s.wear, mirrored: s.mirrored, duet: s.duet, rounds: s.duetRounds };
}
export function summary(s) {
  const details = ['跟样花环与记忆花环都留在了小桃的花架边。', '你的配色：' + flowerNames(s.flowers),
    '缎带：' + (RIBBONS[s.ribbon]?.name || '尚未选择'), '这份心意：' + (RECIPIENTS[s.recipient]?.name || '尚未决定')];
  if (s.mirrored) details.push('用了镜像补枝：后半圈是前半圈的倒影。');
  if (s.duet) details.push('共同创作轮流加枝 ' + s.duetRounds + ' 轮，小桃和暖暖一起编完了这一圈。');
  if (s.wear) details.push(s.wear);
  const stories = flowerStories(s.flowers);
  if (stories.length) details.push('花材来源：' + stories.join(' '));
  if (s.gallery.length) details.push('纪念墙收下了 ' + s.gallery.length + ' 份花环设计。');
  return { title: '你编好了自己的春天', text: s.done ? RECIPIENTS[s.recipient].ending : config.done, details };
}
export function flowerMark(h, id) {
  return h('i', { class: 'fa-spring-mark fa-mark-' + id, style: { '--petal': FLOWERS[id].color }, 'aria-hidden': 'true' });
}
export function finishLabel(s) {
  if (s.flowers.length < 8) return '还差 ' + (8 - s.flowers.length) + ' 枝花材';
  if (!s.ribbon) return '挑选缎带';
  if (!s.recipient) return '选择收花的人';
  return '系好' + RIBBONS[s.ribbon].name + '，' + RECIPIENTS[s.recipient].name;
}
function wreath(h, items, slots, ribbon, label, s) {
  const nodes = Array.from({ length: slots }, (_, i) => {
    const id = items[i], layout = petalLayout(i, slots);
    return h('span', { class: 'fa-spring-petal ' + (id || 'empty') + ' fa-layer-' + layout.layer, 'data-layer': layout.layer,
      style: { left: layout.left + '%', top: layout.top + '%', '--petal': FLOWERS[id]?.color || '#fffcf7', width: layout.size + 'px', height: layout.size + 'px', '--tilt': layout.tilt + 'deg' },
      'aria-label': '第 ' + (i + 1) + ' 枝：' + (FLOWERS[id]?.name || '未编入') }, id ? FLOWERS[id].short : String(i + 1));
  });
  return h('div', { class: 'fa-spring-wreath fa-visual bento-row-card' + (s?.preview ? ' fa-previewing' : ''), role: 'img', 'aria-label': label + '：' + (items.length ? flowerNames(items) : '等待花材') },
    h('div', { class: 'fa-spring-twig' }), ...nodes, h('span', { class: 'fa-spring-center' }, items.length + ' / ' + slots),
    ribbon ? h('span', { class: 'fa-spring-bow', style: { '--ribbon': RIBBONS[ribbon].color }, 'aria-hidden': 'true' }, '🎀') : null);
}
export function render(s, { h, button }) {
  const root = h('div', { class: 'fa-stage fa-spring', 'data-spring-phase': s.phase, 'data-memory-view': s.memoryView });
  if (s.done) {
    root.append(wreath(h, s.flowers, 8, s.ribbon, '完成的花环', s), h('p', { class: 'fa-note bento-stat-bar' }, RECIPIENTS[s.recipient].name + ' · ' + RIBBONS[s.ribbon].name));
    if (s.wear) root.append(h('p', { class: 'fa-spring-wear bento-row-card' }, s.wear));
    if (s.gallery.length) root.append(h('p', { class: 'fa-note bento-row-card' }, '纪念墙里的花环设计：' + s.gallery.map(g => flowerNames(g.flowers)).join(' / ')));
    return root;
  }
  const count = required(s), showPattern = s.phase === 0 || (s.phase === 1 && (!s.memoryStarted || s.hintOpen));
  const hintView = memoryHintFor(s);
  root.append(h('h3', {}, config.steps[s.phase]), h('p', { class: 'fa-task bento-stat-bar' }, s.phase === 0 ? '小桃：“从左往右看花形，跟着编五枝。看提示不扣分。”' : s.phase === 1 ? '小桃：“这次多一枝。先看清花样，记不住也没关系。”' : '小桃：“第三圈没有标准答案，选八枝你喜欢的花材。”'));
  if (s.phase === 0 && !s.flowers.length) {
    root.append(h('div', { class: 'fa-row fa-spring-cards bento-row-card', role: 'group', 'aria-label': '可选花样卡' },
      h('em', {}, '花样卡'), PATTERN_CARDS.map(card => button(card.name, 'spring-card-' + card.id, { type: 'patternCard', id: card.id }, { class: 'btn alt sm bento-tile' + (s.patternCard === card.id ? ' fa-choice-on' : ''), 'aria-pressed': String(s.patternCard === card.id) }))));
  }
  if (s.phase < 2) root.append(h('div', { class: 'fa-spring-sample bento-row-card' }, h('b', {}, showPattern ? '花样 · 从左往右' : '花样已收起'),
    h('div', { class: 'fa-pattern', role: 'img', style: hintView.rotate ? { transform: 'rotate(' + hintView.rotate + 'deg)' } : {},
      'aria-label': showPattern ? flowerNames(desired(s)) : '记忆花样已隐藏' },
    desired(s).map((id, i) => h('span', { class: 'fa-spring-chip ' + (showPattern ? id : 'empty') + (hintView.masked === i ? ' fa-masked' : ''),
      style: { '--petal': showPattern ? FLOWERS[id].color : '#fff3f7', transform: 'rotate(' + petalLayout(i, desired(s).length).tilt + 'deg)' } },
    showPattern ? [flowerMark(h, id), FLOWERS[id].short] : '？')))));
  else root.append(h('p', { class: 'fa-note bento-stat-bar' }, '自由设计：' + (s.duet ? '共同创作中，小桃和暖暖交替加花' : '一个人慢慢配色') + (s.preview ? ' · 整圈预览已打开' : '')));
  root.append(wreath(h, s.flowers, count, s.phase === 2 ? s.ribbon : null, '正在编的花环', s));
  if (s.phase === 1 && !s.memoryStarted) root.append(button('收起花样，开始编', 'spring-memory-start', { type: 'memory-start' }, { class: 'btn bento-tile' }));
  else root.append(h('div', { class: 'fa-row bento-row-card' }, Object.entries(FLOWERS).map(([id, f]) => button([flowerMark(h, id), f.name], 'spring-flower-' + id, { type: 'flower', id }, { disabled: s.flowers.length >= count, style: { borderColor: f.color }, 'aria-label': '编入一枝' + f.name }))));
  root.append(h('div', { class: 'fa-row' }, button('撤回上一枝', 'spring-undo', { type: 'undo' }, { disabled: !s.flowers.length }),
    button(s.phase === 2 ? '设计小提示' : s.phase === 1 ? s.hintOpen ? '收起提示花样' : '看看花样' : '编花提示', 'spring-hint', { type: 'hint' }, s.phase === 1 ? { 'aria-pressed': String(s.hintOpen) } : {})));
  if (s.phase === 2) {
    root.append(h('div', { class: 'fa-row' },
      button('镜像补一枝', 'spring-mirror', { type: 'mirror' }, { disabled: s.flowers.length < 2 || s.flowers.length >= 8 }),
      button(s.preview ? '收起整圈预览' : '整圈预览', 'spring-preview', { type: 'preview' }, { 'aria-pressed': String(s.preview) }),
      button(s.duet ? '两个人编完了' : '和小桃一起编', 'spring-duet', { type: 'duet' }, { 'aria-pressed': String(s.duet) })));
    root.append(h('p', {}, '选一条缎带'), h('div', { class: 'fa-row bento-row-card', role: 'group', 'aria-label': '选择花环缎带' }, Object.entries(RIBBONS).map(([id, r]) => button(r.name, 'spring-ribbon-' + id, { type: 'ribbon', id }, { 'aria-pressed': String(s.ribbon === id), class: 'btn alt sm bento-tile' + (s.ribbon === id ? ' fa-choice-on' : '') }))),
      h('p', {}, '把这份春天送给谁？'), h('div', { class: 'fa-row bento-row-card', role: 'group', 'aria-label': '选择收花的人' }, Object.entries(RECIPIENTS).map(([id, r]) => button(r.name, 'spring-recipient-' + id, { type: 'recipient', id }, { 'aria-pressed': String(s.recipient === id), class: 'btn alt sm bento-tile' + (s.recipient === id ? ' fa-choice-on' : '') }))),
      button(finishLabel(s), 'spring-finish', { type: 'finish' }, { class: 'btn bento-tile', disabled: s.flowers.length !== 8 || !s.ribbon || !s.recipient }));
  } else if (s.ready) root.append(h('p', { class: 'fa-note bento-row-card' }, '这一圈已经编好，可以先欣赏，也可以撤回最后一枝。'), button(s.phase === 0 ? '下一步 · 记一记花样' : '下一步 · 自己设计', 'spring-next', { type: 'next' }, { class: 'btn bento-tile' }));
  return root;
}
export const css = `
  .fa-spring button{min-height:44px;touch-action:manipulation}.fa-spring h3{margin:0 0 8px}.fa-spring-sample{padding:10px 6px;background:#fffdf9;border-radius:12px}.fa-spring-sample .fa-pattern{gap:7px;flex-wrap:wrap;margin-top:7px}
  .fa-spring-mark{display:inline-grid;place-items:center;flex:none;width:17px;height:17px;vertical-align:middle;background:var(--petal);border-radius:45%}
  .fa-spring-mark::before{content:"";width:14px;height:14px;background:#56383a}
  .fa-mark-pink::before{clip-path:polygon(36% 0,64% 0,69% 27%,95% 25%,100% 53%,76% 62%,83% 90%,58% 100%,50% 80%,40% 100%,14% 89%,22% 62%,0 53%,5% 25%,31% 27%)}
  .fa-mark-cream::before{clip-path:polygon(50% 0,66% 34%,100% 50%,66% 66%,50% 100%,34% 66%,0 50%,34% 34%)}
  .fa-mark-leaf::before{clip-path:ellipse(62% 34% at 50% 50%);transform:rotate(-45deg)}
  .fa-mark-blue::before{clip-path:polygon(43% 0,57% 0,60% 12%,77% 22%,84% 60%,100% 82%,0 82%,16% 60%,23% 22%,40% 12%,43% 0)}
  .fa-mark-sun::before{clip-path:circle(50%);background:radial-gradient(circle,var(--petal) 27%,#56383a 30%)}
  .fa-spring-chip{display:inline-flex;justify-content:center;align-items:center;width:36px;height:31px;border:1px solid #f6d8e5;border-radius:50%;background:var(--petal);color:#88355a;font-weight:700;font-size:13px;transition:transform .2s}.fa-spring-chip.leaf{border-radius:70% 15% 70% 15%}
  .fa-spring-chip.fa-masked{background:#ffeaf2;color:#a34870;font-size:15px}
  .fa-spring-wreath{position:relative;width:180px;height:180px;margin:13px auto 18px}.fa-spring-twig{position:absolute;inset:24px;border:8px double #88aa80;border-radius:50%;box-shadow:0 0 0 3px #cadcbf44}
  .fa-spring-petal{position:absolute;display:inline-flex;justify-content:center;align-items:center;border:1px solid #efb8cf;border-radius:43% 57% 45% 55%;box-shadow:inset 0 0 0 4px #ffffff66;color:#88355a;font-size:12px;font-weight:700;transform:translate(-50%,-50%) rotate(var(--tilt,0deg))}
  .fa-spring-petal.leaf{border-radius:70% 15% 70% 15%;border-color:#83a58d}.fa-spring-petal.empty{border-style:dashed;border-color:#f6d8e5;box-shadow:none;color:#a34870}
  .fa-spring-petal.fa-layer-back{z-index:1;filter:saturate(.92)}.fa-spring-petal.fa-layer-front{z-index:2}
  .fa-spring-wreath.fa-previewing .fa-spring-petal{box-shadow:inset 0 0 0 4px #ffffff88,0 0 0 2px #f0d9a4}
  .fa-spring-center{position:absolute;inset:68px 38px;color:#912d58;font-size:18px;font-weight:700;display:grid;place-items:center}
  .fa-spring-bow{position:absolute;left:68px;bottom:-8px;color:var(--ribbon);font-size:0;width:44px;height:26px;background:var(--ribbon);clip-path:polygon(0 0,50% 32%,100% 0,100% 86%,56% 62%,64% 100%,36% 100%,44% 62%,0 86%)}
  .fa-spring .fa-choice-on{outline:2px solid #d66892;outline-offset:1px;background:#ffeaf2}.fa-spring .fa-note{line-height:1.6}
  .fa-spring-cards{align-items:center}.fa-spring-wear{background:#fff3f7;border-radius:10px;padding:8px 10px;line-height:1.6}
  @media(max-height:500px){.fa-spring-wreath{width:150px;height:150px;margin:8px auto 15px}.fa-spring-center{inset:55px 28px}.fa-spring-bow{left:54px}.fa-spring-petal{width:30px;height:30px}.fa-spring-twig{inset:21px}}
`;
