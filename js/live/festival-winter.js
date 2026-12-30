// 冬日小聚：本地状态与无计时器 DOM。不会读取或改动金币、背包、存档。
export const config = {
  title: '初雪雪人工坊', host: '诺诺伊', scene: '雪人工坊与冬日礼物角',
  intro: '诺诺伊在工坊门口留了三团松雪：“今天一起做一位新邻居吧。先滚出大小不同的雪球，再扶稳身体，最后由你决定它的模样。”',
  instruction: '滚好三团雪，逐层扶正，再为雪人挑选装扮和名字。在画面中向右拖动滚雪，向左拖动修整，也可以按按钮。自由比例可放宽合格范围。全程约 1—3 分钟，可以回到上一步。',
  steps: ['滚出三团雪', '扶稳并搭建', '装扮与合照'],
  done: '诺诺伊扶着雪人的围巾：“名字和笑脸都有了，它就是今天刚搬来的新邻居。我们一起留下这张冬日纪念吧。”',
};

export const BALLS = [
  { id: 'large', name: '大雪球', target: 100, slot: 'bottom', label: '底座', width: 144 },
  { id: 'medium', name: '中雪球', target: 72, slot: 'middle', label: '身体', width: 110 },
  { id: 'small', name: '小雪球', target: 44, slot: 'head', label: '头部', width: 78 },
];
export const SCARVES = { rose: '玫红围巾', blue: '晴蓝围巾' };
export const HATS = { knit: '绒球帽', bucket: '小桶帽', none: '露出雪脑袋' };
export const FACES = { smile: '弯弯笑脸', wink: '俏皮眨眼', sleepy: '安静眯眼' };
export const NAMES = { nuantuan: '暖团', xiaodong: '小冬', xuemian: '雪绵', qingqing: '晴晴' };
// 可组合的小道具：不替换装扮，可以同时戴几样。
export const PROPS = {
  carrot: { name: '胡萝卜鼻', symbol: '🥕', note: '尖尖的鼻子，雪人一眼就有精神' },
  twig: { name: '树枝手', symbol: '🌿', note: '两根小树枝，可以朝路过的居民挥手' },
  berry: { name: '浆果扣', symbol: '🫐', note: '胸前扣一排小浆果，像冬天的手工纽扣' },
  bell: { name: '小铃铛', symbol: '🔔', note: '挂在围巾上的铃铛，风一吹就响' },
};
export const ROLES = Object.freeze({
  roller: Object.freeze({ id: 'roller', name: '滚雪球', desc: '负责把三团雪滚到合适的大小。' }),
  decorator: Object.freeze({ id: 'decorator', name: '挑装扮', desc: '负责围巾、帽子、表情与小道具。' }),
  photographer: Object.freeze({ id: 'photographer', name: '拍合照', desc: '负责最后按下快门，留下冬日纪念。' }),
});
const own = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
const definition = id => BALLS.find(b => b.id === id);
const ready = s => BALLS.every(b => s.balls[b.id].ready);
const nextBall = s => BALLS.find(b => !s.stack[b.slot]);
const stacked = s => !nextBall(s);
// 自由比例模式放宽绿色区，允许更随意地叠出可爱比例。
export const toleranceOf = s => (s && s.freeMode ? 56 : 4);
export const snowRange = (s, b) => [Math.max(8, b.target - toleranceOf(s)), Math.min(124, b.target + toleranceOf(s))];
export function nearSize(s, b) {
  const [min, max] = snowRange(s, b);
  return s.balls[b.id].size >= min && s.balls[b.id].size <= max;
}
const validCustomName = s => own(s, 'customName') ? sanitizeSnowName(s.customName).ok : false;
export const dressed = s => own(SCARVES, s.scarf) && own(HATS, s.hat) && own(FACES, s.face) && (s.name === 'custom' ? validCustomName(s) : own(NAMES, s.name));
const tell = (s, message, accepted = false) => { s.message = '诺诺伊：' + message; return accepted; };
// 拖动滚雪：像素距离映射成滚雪力度；纯函数，便于断言。
export function dragRoll(size, delta) {
  const base = Number.isFinite(Number(size)) ? Math.max(8, Math.min(124, Math.trunc(Number(size)))) : 8;
  const d = Number(delta) || 0;
  if (!d) return base;
  const step = Math.abs(d) >= 40 ? 12 : 4;
  return Math.max(8, Math.min(124, base + (d > 0 ? step : -step)));
}
export function alignClass(offset) {
  const v = Math.trunc(Number(offset) || 0);
  return v < 0 ? 'left' : v > 0 ? 'right' : 'steady';
}
// 选错尺寸时，移到中线也不能落下。两个视图和实际放置共用同一判断。
export function stackingHint(s) {
  const next = nextBall(s);
  if (!next) return { next, text: '三层已放稳，去挑装扮吧。' };
  const picked = definition(s.selected);
  if (!picked) return { next, text: '先拿起' + next.name };
  if (picked !== next) return {
    next, ready: false, text: '尺寸不对，换' + next.name,
    message: `${picked.name}放${picked.label}，${next.label}换${next.name}。`,
  };
  if (s.offset === 0) return {
    next, ready: true, text: '已居中，可以放稳',
    message: `对齐了，轻轻把${picked.name}放在${next.label}吧。`,
  };
  const side = s.offset < 0 ? '左' : '右', toward = s.offset < 0 ? '右' : '左';
  return {
    next, ready: false, text: `${side}偏 ${Math.abs(s.offset)} 步 · 向${toward}移`,
    message: `扶住${picked.name}，往${toward}移 ${Math.abs(s.offset)} 步就能对准中线。`,
  };
}
export const settleTone = offset => (alignClass(offset) === 'steady' ? 'thud' : 'soft');
// 自定义名字：去标签与多余空白，1—6 个字符。
export function sanitizeSnowName(raw) {
  const text = String(raw ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return { ok: text.length >= 1 && text.length <= 6, name: text, length: text.length };
}
// 装扮触发不同问候或小动作。
export function greetingFor(s) {
  const props = Array.isArray(s.props) ? s.props : [];
  if (props.includes('bell')) return '小铃铛轻轻响了一下，像在说“今天也一起玩吧”。';
  if (props.includes('twig')) return '树枝手朝路过的居民挥了挥，居民也笑着回礼。';
  if (s.face === 'wink') return '雪人俏皮地眨了下眼，诺诺伊被逗笑了。';
  if (s.hat === 'bucket') return '小桶帽歪歪的，雪人看起来像刚从小镇市集回来。';
  return '雪人安静地站在工坊门口，替你们看着这场初雪。';
}
export const ratioText = s => `大 ${s.balls.large.size} · 中 ${s.balls.medium.size} · 小 ${s.balls.small.size}`;
// 完成后的合影入口：由节日入口打开相机。
export const photoPrompt = s => (s?.done ? '用相机拍一张：现在退回小镇，就会带着这位新邻居一起入镜。' : '');
export const roleHint = s => `分工：${ROLES[s?.role]?.name || '滚雪球'} · 一次只做一件事，慢一点也没关系。`;
export function keepsake(s) {
  return { name: s.name === 'custom' ? sanitizeSnowName(s.customName).name : (NAMES[s.name] || '新邻居'), props: [...(s.props || [])], scarf: s.scarf, hat: s.hat, face: s.face, sizes: { ...Object.fromEntries(BALLS.map(b => [b.id, s.balls[b.id].size])) }, ratio: ratioText(s), greeting: greetingFor(s) };
}

export function create(seed = 0) {
  const safeSeed = Number.isFinite(seed) ? Math.floor(seed) >>> 0 : 0;
  return {
    kind: 'snow', done: false, phase: 0, seed: safeSeed, rolling: 'large', selected: null, offset: 0,
    balls: Object.fromEntries(BALLS.map(b => [b.id, { size: 8, ready: false }])),
    stack: { bottom: null, middle: null, head: null }, scarf: null, hat: null, face: null, name: null,
    customName: '', freeMode: false, props: [], role: 'roller', album: [],
    message: '诺诺伊：先把大雪球滚到 100 左右。右拖滚大，左拖修小。',
  };
}

export function step(s, action) {
  if (!s || s.kind !== 'snow' || s.done || !action || typeof action.type !== 'string') return false;
  if (action.type === 'free') {
    s.freeMode = !s.freeMode;
    return tell(s, s.freeMode ? '自由比例已打开，绿色范围会放宽。' : '回到标准比例：把每团雪滚进绿色区更稳。', true);
  }
  if (action.type === 'role') {
    if (!own(ROLES, action.id)) return false;
    s.role = action.id;
    return tell(s, '这次由你负责' + ROLES[action.id].name + '。' + ROLES[action.id].desc, true);
  }
  if (action.type === 'prop') {
    if (!own(PROPS, action.id)) return false;
    const at = s.props.indexOf(action.id);
    if (at >= 0) s.props.splice(at, 1); else s.props.push(action.id);
    return tell(s, at >= 0 ? '收起了' + PROPS[action.id].name + '，其他装饰都留着。' : '加上了' + PROPS[action.id].name + '：' + PROPS[action.id].note + '。可以继续组合。', true);
  }
  if (action.type === 'customName') {
    const clean = sanitizeSnowName(action.value);
    if (!clean.ok) return tell(s, clean.length === 0 ? '名字还是空的，写一个 1—6 个字的小名字吧。' : '名字最多六个字，短一点更像雪人的名字。');
    s.customName = clean.name; s.name = 'custom';
    return tell(s, `“${clean.name}”，听起来就很适合它。等你满意，我们一起合照。`, true);
  }
  if (action.type === 'back') {
    if (s.phase <= 0) return false;
    s.phase--; s.selected = null; s.offset = 0;
    return tell(s, s.phase === 0 ? '想重新修整哪团雪？已完成的雪球还在。重新修整后，我们会再搭一次。' : '装扮会为你留着。可以取下最上层重新扶正，也可以直接回去继续装扮。', true);
  }
  if (action.type === 'next') {
    if (s.phase === 0) {
      if (!ready(s)) return tell(s, '还有雪球没有做好。把它滚进绿色区，再点“这团做好了”。');
      s.phase = 1; s.selected = null; s.offset = 0;
      return tell(s, '大雪球放下面。拿起后看看它偏向哪边，用左右按钮移到中线，再轻轻放稳。', true);
    }
    if (s.phase === 1) {
      if (!stacked(s)) return tell(s, '先把三层都放稳，再给新邻居挑装扮。');
      s.phase = 2; s.selected = null;
      return tell(s, '围巾、帽子、表情和名字都由你来选；胡萝卜鼻、树枝手这些小道具也能自由组合。选好后点合照，我们才正式留下纪念。', true);
    }
    return false;
  }
  if (s.phase === 0) {
    const b = definition(action.id || s.rolling);
    if (!b) return false;
    const [min, max] = snowRange(s, b);
    if (action.type === 'chooseBall') {
      s.rolling = b.id;
      return tell(s, s.balls[b.id].ready ? `${b.name}已经做好，可以保留，也可以点重新修整。` : `${b.name}的目标是 ${b.target}，绿色区 ${snowRange(s, b).join('—')} 都能用。`, true);
    }
    if (action.type === 'editBall') {
      if (!s.balls[b.id].ready) return false;
      s.rolling = b.id; s.balls[b.id].ready = false;
      s.stack = { bottom: null, middle: null, head: null };
      return tell(s, '轻轻修一下就好，其他已经滚好的雪球仍然保留。', true);
    }
    if (b.id !== s.rolling || s.balls[b.id].ready) return false;
    const ball = s.balls[b.id];
    if (action.type === 'drag') {
      const value = dragRoll(ball.size, action.delta);
      if (value === ball.size) return tell(s, '已经到头了，轻一点或换个方向拖。');
      ball.size = value;
      return nearSize(s, b) ? tell(s, '拖动滚雪的手感不错！大小已经合适，点“这团做好了”把它放到一旁。', true) : tell(s, `拖动后是 ${ball.size}，继续往目标 ${b.target} 靠近。`, true);
    }
    if (action.type === 'roll' || action.type === 'gentle' || action.type === 'trim') {
      const delta = { roll: 12, gentle: 4, trim: -4 }[action.type], value = Math.max(8, Math.min(124, ball.size + delta));
      if (value === ball.size) return tell(s, delta < 0 ? '已经是最小的了，可以点了。' : '已经滚到最大了，可以往回收一点。');
      ball.size = value;
      if (nearSize(s, b)) return tell(s, '大小正好！点“这团做好了”把它放到一旁。还想更接近目标，也可以轻轻调整。', true);
      return tell(s, ball.size > b.target + toleranceOf(s) ? `滚大了一点，没关系。点“修整 −4”，回到 ${min}—${max} 就好。` : `现在是 ${ball.size}，再添一点雪。接近 ${b.target} 时改用“轻滚 +4”更稳。`, true);
    }
    if (action.type === 'finishBall') {
      if (!nearSize(s, b)) return tell(s, `先把${b.name}修到 ${min}—${max}，这样叠起来才稳。`);
      ball.ready = true;
      const remaining = BALLS.find(item => !s.balls[item.id].ready);
      if (remaining) s.rolling = remaining.id;
      return tell(s, remaining ? `${b.name}好了！接着做${remaining.name}，目标 ${remaining.target}。` : '三团雪都做好了。准备好后，点“开始搭建”。', true);
    }
    return false;
  }
  if (s.phase === 1) {
    if (action.type === 'cancel') {
      if (!s.selected) return false;
      s.selected = null; s.offset = 0;
      return tell(s, '先放下手里的雪球，想好了再拿。', true);
    }
    if (action.type === 'pick') {
      const b = definition(action.id); if (!b || !s.balls[b.id].ready || Object.values(s.stack).includes(b.id)) return false;
      s.selected = b.id; s.offset = [-2, 2, -1][BALLS.indexOf(b)] * (s.seed % 2 ? -1 : 1);
      return tell(s, stackingHint(s).message, true);
    }
    if (action.type === 'nudge') {
      if (!s.selected || ![-1, 1].includes(action.dir)) return false;
      const value = Math.max(-3, Math.min(3, s.offset + action.dir)); if (value === s.offset) return false;
      s.offset = value;
      return tell(s, stackingHint(s).message, true);
    }
    if (action.type === 'place') {
      const { next: b, ready: canPlace, text, message } = stackingHint(s);
      if (!canPlace) return tell(s, message || text);
      s.stack[b.slot] = b.id; s.selected = null; s.offset = 0;
      const next = nextBall(s);
      return tell(s, next ? `${b.label}稳稳的！下一层用${next.name}。` : '三层都站稳了。它还缺一点自己的模样，准备好就去挑装扮吧。', true);
    }
    if (action.type === 'unstack') {
      const last = [...BALLS].reverse().find(b => s.stack[b.slot]); if (!last) return false;
      s.stack[last.slot] = null; s.selected = last.id; s.offset = 0;
      return tell(s, `先取下最上面的${last.name}。我们扶着它，重新放好就行。`, true);
    }
    return false;
  }
  if (s.phase === 2) {
    const choices = { scarf: SCARVES, hat: HATS, face: FACES, name: NAMES };
    if (own(choices, action.type)) {
      if (!own(choices[action.type], action.id)) return false;
      s[action.type] = action.id;
      return tell(s, action.type === 'name' ? `“${NAMES[action.id]}”，听起来就很适合它。等你满意，我们一起合照。` : `换成${choices[action.type][action.id]}了。看看眼前的雪人，还可以继续换。`, true);
    }
    if (action.type === 'photo') {
      if (!stacked(s) || !dressed(s)) return tell(s, '先为它选好围巾、帽子、表情和名字，每一项都可以再换。');
      s.done = true;
      const keep = keepsake(s);
      s.album.push(keep);
      if (s.album.length > 3) s.album.shift();
      return tell(s, `“${keep.name}”正式住进小镇啦！${greetingFor(s)} 这是我们一起完成的冬日合照纪念。`, true);
    }
  }
  return false;
}

function portrait(s, h, assembling = false) {
  const displayName = s.name === 'custom' ? sanitizeSnowName(s.customName).name : (NAMES[s.name] || '还没取名的雪人');
  const label = assembling ? `已搭好 ${Object.values(s.stack).filter(Boolean).length} 层；当前${s.selected ? definition(s.selected).name : '未拿雪球'}` : `${displayName}，${SCARVES[s.scarf] || '围巾待选'}，${HATS[s.hat] || '帽子待选'}，${FACES[s.face] || '表情待选'}，${(s.props || []).map(id => PROPS[id]?.name).join('、') || '还没有小道具'}`;
  const next = nextBall(s);
  const layer = b => {
    const placed = !!s.stack[b.slot], carried = assembling && next?.slot === b.slot && !!s.selected;
    const shown = !assembling || placed || carried;
    const displayed = carried ? definition(s.selected) : b;
    return h('div', { class: 'fw-layer fw-' + b.slot },
      assembling && !placed ? h('span', { class: 'fw-outline', style: { width: b.width + 'px' } }) : null,
      shown ? h('div', { class: 'fw-snowball' + (carried ? ' fw-carried' : ''), style: { width: displayed.width + 'px', '--shift': (carried ? s.offset * 14 : 0) + 'px' } },
        b.slot === 'head' && !assembling ? [
          s.hat && s.hat !== 'none' ? h('span', { class: 'fw-hat fw-hat-' + s.hat, 'aria-hidden': 'true' }, s.hat === 'knit' ? h('i') : null) : null,
          h('span', { class: 'fw-face fw-face-' + (s.face || 'smile'), 'aria-hidden': 'true' }, h('i', { class: 'fw-eye fw-eye-left' }), h('i', { class: 'fw-eye fw-eye-right' }), h('i', { class: 'fw-nose' }), h('i', { class: 'fw-mouth' })),
          s.scarf ? h('span', { class: 'fw-scarf fw-scarf-' + s.scarf, 'aria-hidden': 'true' }) : null,
          (s.props || []).includes('carrot') ? h('span', { class: 'fw-prop fw-prop-carrot', 'aria-hidden': 'true' }, PROPS.carrot.symbol) : null,
        ] : null,
        b.slot === 'middle' && !assembling ? h('span', { class: 'fw-coal', 'aria-hidden': 'true' }, '●', h('br'), '●') : null,
        b.slot === 'middle' && !assembling ? h('span', { class: 'fw-props', 'aria-hidden': 'true' }, (s.props || []).filter(id => id !== 'carrot').map(id => h('span', { class: 'fw-prop fw-prop-' + id }, PROPS[id].symbol))) : null,
      ) : null);
  };
  return h('div', { class: 'fw-portrait bento-row-card' + (assembling ? ' fw-building' : '') + (s.freeMode ? ' fw-free' : ''), role: 'img', 'aria-label': label },
    assembling ? h('span', { class: 'fw-centerline', 'aria-hidden': 'true' }) : null,
    [...BALLS].reverse().map(layer),
    !assembling ? h('span', { class: 'fw-nameplate' }, displayName) : null,
    h('span', { class: 'fw-sr' }, label));
}

export function render(s, { h, button }) {
  const stage = h('div', { class: 'fa-stage fw-stage', 'data-winter-phase': s.phase, 'data-free': String(!!s.freeMode), 'data-align': alignClass(s.offset) });
  const guide = h('p', { class: 'fw-guide bento-stat-bar', role: 'status', 'aria-live': 'polite' }, s.message);
  if (s.done) {
    stage.append(portrait(s, h), h('p', { class: 'fw-caption' }, `${s.name === 'custom' ? sanitizeSnowName(s.customName).name : NAMES[s.name]} · 暖暖和诺诺伊一起完成的冬日纪念`));
    stage.append(h('p', { class: 'fw-greeting bento-row-card' }, greetingFor(s)));
    stage.append(h('p', { class: 'fw-caption' }, photoPrompt(s)));
    if (s.album.length) stage.append(h('p', { class: 'fw-caption bento-row-card' }, '雪人相册：' + s.album.map(k => k.name + '（' + k.ratio + '）').join(' / ')));
    return stage;
  }
  stage.append(guide, h('p', { class: 'fw-phase-note bento-stat-bar' }, roleHint(s)));
  if (s.phase === 0) {
    const b = definition(s.rolling), ball = s.balls[b.id], count = BALLS.filter(item => s.balls[item.id].ready).length;
    const [min, max] = snowRange(s, b);
    stage.append(h('p', { class: 'fw-phase-note' }, `做好 ${count} / 3 团 · 雪团大小可慢慢修整`),
      h('div', { class: 'fw-ball-choices bento-row-card' }, BALLS.map(item => button(`${item.name} ${s.balls[item.id].ready ? '✓ 已做好' : `${s.balls[item.id].size} / ${item.target}`}`, 'snow-ball-' + item.id, { type: 'chooseBall', id: item.id }, { class: 'btn alt fw-choice bento-tile', 'aria-pressed': String(s.rolling === item.id) }))),
      h('div', { class: 'fw-rolling bento-row-card' + (s.freeMode ? ' fw-free' : ''), role: 'img', 'aria-label': `${b.name}当前大小 ${ball.size}，目标 ${b.target}，合适范围 ${min} 至 ${max}` },
        h('span', { class: 'fw-target-ring', style: { width: (46 + b.target * .6) + 'px', height: (46 + b.target * .6) + 'px' } }),
        h('span', { class: 'fw-roll-ball', style: { width: (46 + ball.size * .6) + 'px', height: (46 + ball.size * .6) + 'px' } }, String(ball.size))),
      h('p', { class: 'fw-drag-hint' }, '提示：在雪球上左右拖动也能滚雪，拖动幅度越大滚得越快。'),
      h('label', { class: 'fw-meter-label' }, `目标 ${b.target} · 绿色范围 ${min}—${max}`),
      h('div', { class: 'fw-size-meter bento-stat-bar', role: 'meter', 'aria-label': b.name + '大小', 'aria-valuemin': '8', 'aria-valuemax': '124', 'aria-valuenow': String(ball.size), 'aria-valuetext': `当前 ${ball.size}，合适范围 ${min} 到 ${max}` },
        h('span', { class: 'fw-size-fill', style: { width: (ball.size / 124 * 100) + '%' } }),
        h('span', { class: 'fw-size-target', style: { left: (min / 124 * 100) + '%', width: ((max - min) / 124 * 100) + '%' } })),
      h('div', { class: 'fw-controls bento-row-card' },
        button('大步滚 +12', 'snow-roll', { type: 'roll' }, { disabled: ball.ready || ball.size >= 124 }),
        button('轻滚 +4', 'snow-gentle', { type: 'gentle' }, { disabled: ball.ready || ball.size >= 124 }),
        button('修整 −4', 'snow-trim', { type: 'trim' }, { disabled: ball.ready || ball.size <= 8 })),
      h('div', { class: 'fw-nav' }, button(s.freeMode ? '自由比例：开' : '自由比例：关', 'snow-free', { type: 'free' }, { class: 'btn alt bento-tile' + (s.freeMode ? ' fa-choice-on' : ''), 'aria-pressed': String(!!s.freeMode) })),
      ball.ready ? button('重新修整这团', 'snow-edit-ball', { type: 'editBall', id: b.id }) : button('这团做好了', 'snow-finish-ball', { type: 'finishBall' }, { disabled: !nearSize(s, b), class: 'btn fw-primary bento-tile' }),
      h('div', { class: 'fw-nav' }, button('开始搭建 →', 'snow-next', { type: 'next' }, { disabled: !ready(s), class: 'btn fw-primary bento-tile' })));
  } else if (s.phase === 1) {
    const { next: b, ready: canPlace, text } = stackingHint(s);
    stage.append(h('p', { class: 'fw-phase-note' }, b ? `下一层：${b.label} · 需要${b.name}` : '三层已经站稳，可以去装扮啦'),
      portrait(s, h, true),
      h('div', { class: 'fw-ball-choices bento-row-card' }, BALLS.map(item => button(`拿${item.name}${Object.values(s.stack).includes(item.id) ? ' · 已放好' : ''}`, 'snow-pick-' + item.id, { type: 'pick', id: item.id }, { disabled: Object.values(s.stack).includes(item.id), 'aria-pressed': String(s.selected === item.id) }))),
      h('p', { class: 'fw-alignment bento-stat-bar' + (s.selected ? canPlace ? ' fw-align-steady' : ' fw-align-adjust' : ''), role: 'status' }, text),
      h('div', { class: 'fw-controls bento-row-card' }, button('← 左移一步', 'snow-left', { type: 'nudge', dir: -1 }, { disabled: !s.selected || s.offset <= -3 }), button(canPlace === false ? '检查摆放' : '轻轻放稳', 'snow-place', { type: 'place' }, { disabled: !s.selected, class: 'btn fw-primary bento-tile' }), button('右移一步 →', 'snow-right', { type: 'nudge', dir: 1 }, { disabled: !s.selected || s.offset >= 3 })),
      button('取下最上层', 'snow-unstack', { type: 'unstack' }, { disabled: !Object.values(s.stack).some(Boolean) }),
      h('div', { class: 'fw-nav' }, button('← 回去滚雪球', 'snow-back', { type: 'back' }), button('去挑装扮 →', 'snow-next', { type: 'next' }, { disabled: !stacked(s), class: 'btn fw-primary bento-tile' })));
  } else {
    stage.append(portrait(s, h));
    for (const [type, title, choices] of [['scarf', '围巾颜色', SCARVES], ['hat', '帽子', HATS], ['face', '表情', FACES], ['name', '新邻居的名字', NAMES]]) {
      stage.append(h('fieldset', { class: 'fw-options bento-row-card' }, h('legend', {}, title), h('div', { class: 'fw-option-row' }, Object.entries(choices).map(([id, label]) => button(label, `snow-${type}-${id}`, { type, id }, { class: 'btn alt fw-choice bento-tile', 'aria-pressed': String(s[type] === id) })))));
    }
    stage.append(h('fieldset', { class: 'fw-options bento-row-card' }, h('legend', {}, '小道具（可以组合）'), h('div', { class: 'fw-option-row' }, Object.entries(PROPS).map(([id, prop]) => button(prop.symbol + ' ' + prop.name, 'snow-prop-' + id, { type: 'prop', id }, { class: 'btn alt fw-choice bento-tile', 'aria-pressed': String(s.props.includes(id)) })))),
      h('div', { class: 'fw-custom-name bento-row-card' }, h('label', { for: 'snow-name-input' }, '也可以自己取名（1—6 个字）'), h('input', { id: 'snow-name-input', class: 'fw-name-input', 'data-snow-name': '', maxlength: '6', value: s.customName || '', placeholder: '例如：雪团子', 'aria-label': '雪人的名字', onkeydown: (e) => { if (e.key === 'Escape' && !e.isComposing && e.currentTarget.value) { e.preventDefault(); e.stopPropagation(); e.currentTarget.value = ''; } } })),
      h('div', { class: 'fw-nav' }, button('用这个名字', 'snow-custom-name', { type: 'customName' }, { class: 'btn alt bento-tile' })),
      h('div', { class: 'fw-nav' }, button('← 回去扶正', 'snow-back', { type: 'back' }), button('合照留念 · 完成', 'snow-photo', { type: 'photo' }, { disabled: !dressed(s), class: 'btn fw-primary bento-tile' })));
  }
  return stage;
}

export function summary(s) {
  const keep = keepsake(s);
  const details = [
    `雪球大小：大 ${s.balls.large.size}、中 ${s.balls.medium.size}、小 ${s.balls.small.size}`,
    '由下到上扶正搭建，三层都对准中线',
    `${SCARVES[s.scarf] || '围巾待选'} · ${HATS[s.hat] || '帽子待选'} · ${FACES[s.face] || '表情待选'}`,
    (s.props || []).length ? '小道具：' + s.props.map(id => PROPS[id].name).join('、') : '没有额外小道具，雪人清清爽爽',
    greetingFor(s),
  ];
  if (s.freeMode) details.push('这一位雪人用了自由比例，大小不必刻意对齐绿色区。');
  if (s.album.length) details.push('雪人相册收下了 ' + s.album.length + ' 位新邻居。');
  details.push(photoPrompt(s));
  return {
    title: s.done ? `“${keep.name}”的第一张冬日纪念` : '一起完成冬日新邻居',
    text: s.done ? `诺诺伊：“${keep.name}站得很稳，${FACES[s.face]}也很像今天的好心情。谢谢你和我一起，从第一团雪慢慢做到这里。”` : '滚好三团雪，扶正叠好，再挑选装扮与名字后合照留念。',
    details,
  };
}

export const css = `
.festival-activity .fa-stage.fw-stage{background:var(--n-paper,#fffdf9);border-color:var(--n-line,#f6d8e5);color:var(--n-ink,#912d58);text-align:center}
.fw-stage button{min-height:44px;white-space:normal;touch-action:manipulation;line-height:1.35}
.fw-stage button:focus-visible{outline:3px solid var(--n-sky,#7fc8f8);outline-offset:3px}
.festival-activity .fw-stage button[aria-pressed="true"]{background:var(--n-pink-soft,#ffeaf2);border-color:var(--n-pink-deep,#e47996);box-shadow:0 2px 0 var(--n-pink-deep,#e47996);color:var(--n-pink-ink,#912d58)}
.fw-stage button:disabled{opacity:.48;cursor:default}
.festival-activity .fw-stage .fw-guide{margin:0 0 14px;text-align:left;background:var(--n-paper-2,#fff3f7);border:1px solid var(--n-line,#f6d8e5);border-radius:13px;padding:12px 14px;font-size:14px;line-height:1.65;color:var(--n-ink,#88355a)}
.fw-phase-note,.fw-alignment{font-weight:700;font-size:14px;line-height:1.6}
.fw-ball-choices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0}
.fw-ball-choices button{padding:8px 5px;font-size:13px;min-width:0}
.fw-rolling{position:relative;display:flex;align-items:center;justify-content:center;height:145px;margin:2px auto;touch-action:none;cursor:grab}
.fw-rolling:active{cursor:grabbing}
.fw-target-ring{position:absolute;border:3px dashed #81b69c;border-radius:43%;box-sizing:border-box}
.fw-roll-ball{display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#fff,#e8f3f8);border:2px solid #bfd3df;border-radius:40%;box-shadow:inset -6px -6px 0 rgba(191,211,223,.35);font-size:21px;font-weight:800;color:#4f6a7a;max-width:124px;max-height:124px;z-index:1}
.fw-meter-label{font-size:13px;font-weight:700;display:block;margin:5px 0}
.fw-size-meter{height:16px;position:relative;max-width:360px;margin:8px auto 16px;border-radius:8px;background:#e4eef2;overflow:hidden;border:1px solid #bdcfd9}
.fw-size-fill{position:absolute;left:0;top:0;height:100%;background:#9ec4d8}
.fw-size-target{position:absolute;top:0;height:100%;background:rgba(140,191,154,.72);border:2px solid #598b6f;box-sizing:border-box}
.fw-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:12px 0}.fw-controls button{min-width:0;padding:9px 5px;font-size:13px}
.fw-nav{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 0}.fw-nav button{flex:1 1 130px;padding:10px 8px}
.festival-activity .fw-stage .btn.fw-primary{background:var(--n-pink,#ff9eb5);border-color:var(--n-pink-deep,#e47996);color:var(--n-pink-ink,#912d58)}
.fw-portrait{position:relative;display:flex;flex-direction:column;align-items:center;width:100%;max-width:270px;padding:48px 12px 38px;margin:12px auto 8px;box-sizing:border-box;background:linear-gradient(#eaf3f8,var(--n-paper,#fffdf9));border-radius:22px;border:1.5px solid var(--n-line,#f6d8e5);overflow:visible}
.fw-building{padding-top:20px;padding-bottom:18px}
.fw-centerline{position:absolute;top:14px;bottom:14px;left:50%;border-left:2px dashed #e8b8cc}
.fw-layer{position:relative;display:flex;align-items:center;justify-content:center;height:54px;width:100%;z-index:1}.fw-layer.fw-middle{height:68px;margin-top:-4px;z-index:0}.fw-layer.fw-bottom{height:78px;margin-top:-6px;z-index:0}
.fw-snowball{position:relative;height:100%;border:2px solid #c1d6e3;background:linear-gradient(145deg,#fff,#e9f4f9);border-radius:41% 44% 39% 42%;box-sizing:border-box;transform:translateX(var(--shift,0));max-width:76%}
.fw-outline{position:absolute;height:100%;border:2px dashed #aec2c9;box-sizing:border-box;border-radius:41%;max-width:76%}
.fw-carried{border:3px solid var(--n-pink-deep,#e47996);background:#fff3f7}
.fw-eye{position:absolute;top:17px;width:5px;height:7px;background:#607184;border-radius:3px}.fw-eye-left{left:21px}.fw-eye-right{right:21px}
.fw-face-wink .fw-eye-right,.fw-face-sleepy .fw-eye{height:3px;top:20px;width:8px;transform:rotate(-12deg)}
.fw-nose{position:absolute;left:calc(50% - 3px);top:24px;width:13px;height:6px;background:#eaae7d;border-radius:3px 70% 70% 3px}
.fw-mouth{position:absolute;left:calc(50% - 7px);top:33px;width:14px;height:7px;border-bottom:2px solid #798794;border-radius:50%}.fw-face-sleepy .fw-mouth{width:8px;left:calc(50% - 4px);height:3px}
.fw-scarf{position:absolute;bottom:-3px;left:-8px;right:-8px;height:12px;border-radius:5px;background:#cf839f;z-index:5}.fw-scarf:after{content:'';position:absolute;width:13px;height:29px;right:10px;top:5px;background:inherit;border-radius:0 0 4px 4px;transform:rotate(-10deg)}.fw-scarf-blue{background:#79afcf}
.fw-hat{position:absolute;left:8px;right:8px;bottom:calc(100% - 4px);height:28px;z-index:4;background:#a795bd;border-radius:18px 18px 3px 3px;border-bottom:7px solid #c5b7d7}.fw-hat-knit i{position:absolute;left:calc(50% - 8px);top:-12px;width:16px;height:16px;background:#ddd2e8;border-radius:40%}.fw-hat-bucket{background:#93b6b3;border-bottom-color:#c3d9d1;border-radius:5px 5px 1px 1px;height:30px;transform:rotate(-8deg)}
.fw-coal{position:absolute;left:0;right:0;top:13px;line-height:18px;font-size:9px;color:#7890a3}
.fw-nameplate{position:absolute;bottom:9px;font-size:12px;color:var(--n-ink,#912d58);background:var(--n-butter-soft,#fff3f7);border:1px solid var(--n-line,#f6d8e5);padding:4px 12px;border-radius:6px;max-width:90%;box-sizing:border-box}
.fw-options{border:0;padding:0;margin:12px 0;text-align:left;min-width:0}.fw-options legend{font-size:13px;font-weight:700;margin-bottom:7px;color:var(--n-ink,#912d58)}.fw-option-row{display:flex;gap:7px;flex-wrap:wrap}.fw-option-row button{flex:1 1 80px;padding:9px 8px;font-size:13px}
.festival-activity .fw-stage .fw-caption{font-size:12px;line-height:1.6;color:var(--n-ink-2,#a34870);margin:10px 0}.fw-sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.fw-prop{position:absolute;font-size:18px;line-height:1}.fw-prop-carrot{left:calc(50% - 4px);top:20px;font-size:16px;z-index:6}
.fw-props{position:absolute;left:0;right:0;bottom:-2px;display:flex;justify-content:center;gap:7px;font-size:17px;z-index:6}
.festival-activity .fw-stage .fw-drag-hint{font-size:12px;color:var(--n-ink-2,#a34870);margin:2px 0 0}
.fw-custom-name{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0}.fw-custom-name label{font-size:13px;color:var(--n-ink,#912d58);font-weight:700}
.fw-name-input{min-height:44px;border-radius:10px;border:1.5px solid var(--n-line,#f6d8e5);padding:6px 10px;font-size:15px;width:12em;max-width:100%;box-sizing:border-box;background:var(--n-paper,#fffdf9);color:var(--n-ink,#88355a)}
.festival-activity .fw-stage .fw-greeting{margin:8px 0;padding:9px 11px;border-radius:12px;background:var(--n-paper-2,#fff3f7);border:1px solid var(--n-line,#f6d8e5);font-size:13px;line-height:1.6;text-align:left;color:var(--n-ink,#88355a)}
.fw-alignment.fw-align-adjust{color:#9c3b4e}.fw-alignment.fw-align-steady{color:#2f6b4f}
.fa-stage[data-align="left"] .fw-building,.fa-stage[data-align="right"] .fw-building{box-shadow:0 2px 6px rgba(145,45,88,.10)}
@media(max-width:380px){.festival-activity .fw-stage .fw-guide{padding:10px}.fw-controls,.fw-ball-choices{gap:5px}.fw-controls button,.fw-ball-choices button{font-size:12px}.fw-nav button{flex-basis:110px}}
`;
