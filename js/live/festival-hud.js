// 四季小聚的操作条：直接叠在 3D 舞台上，取代原来右侧的文字操作区。
// 按钮的编号和动作与各节日模块保持一致（规则仍在那些模块里），这里只决定摆哪些按钮、写哪句提示。
import * as spring from './festival-spring.js';
import * as summer from './festival-summer.js';
import * as harvest from './festival-harvest.js';
import * as winter from './festival-winter.js';

const SNOW_BALLS = winter.BALLS;
const SNOW_OPTIONS = [
  ['scarf', '围巾', { rose: '玫红', blue: '晴蓝' }],
  ['hat', '帽子', { knit: '绒球帽', bucket: '小桶帽', none: '不戴' }],
  ['face', '表情', { smile: '笑脸', wink: '眨眼', sleepy: '眯眼' }],
  ['name', '名字', winter.NAMES],
];
const PAD = { left: '左鼓', right: '右鼓', any: '任一面鼓' };

function wreathOrder(h, state) {
  const design = state.phase === 2;
  const order = design ? Array(8).fill(null) : state.phase === 1 ? state.memoryPattern : state.pattern;
  const reveal = state.phase === 0 || (state.phase === 1 && (!state.memoryStarted || state.hintOpen));
  const label = design ? '已编入' : reveal ? '花样' : '记忆';
  const preview = order.map((target, index) => {
    const id = state.flowers[index] || (reveal ? target : null);
    const item = spring.FLOWERS[id];
    const name = item?.name || (design ? '待编入' : '待回忆');
    return h('span', {
      class: 'fh-petal' + (index < state.flowers.length ? ' placed' : ''),
      'aria-current': index === state.flowers.length ? 'step' : null,
      'aria-label': '第' + (index + 1) + '枝 · ' + name,
      style: { '--flower': item?.color || '#f9f4e9' },
    }, item ? [spring.flowerMark(h, id), item.short] : (design ? String(index + 1) : '？'));
  });
  return h('div', { class: 'fh-pattern', role: 'group', 'aria-label': label + '，从左向右' }, !design && h('b', {}, label), preview);
}

export function festivalHud(kind, s, { h, button, config }) {
  const say = [], info = [], rows = [];
  const row = (...kids) => rows.push(h('div', { class: 'fh-row' }, ...kids.flat().filter(Boolean)));
  const chip = (text, ok) => info.push(h('span', { class: 'fh-chip' + (ok === true ? ' ok' : ok === false ? ' no' : '') }, text));
  const on = (active) => 'btn alt sm' + (active ? ' fa-choice-on' : '');

  if (kind === 'sakura') {
    const count = s.phase === 0 ? s.pattern.length : s.phase === 1 ? s.memoryPattern.length : 8;
    say.push(s.message || (s.phase === 0 ? '小桃：“从左往右看花形，跟着编五枝。看提示不扣分。”' : s.phase === 1 ? '小桃：“这次多一枝。先看清花架上的花样，记不住也没关系。”' : '小桃：“第三圈没有标准答案，选八枝你喜欢的花材。”'));
    const mode = ['跟样练习', '记忆花样', '自由设计'][s.phase];
    if (s.flowers.length === count) chip(`${mode} · ${count} 枝已编好`, true);
    else chip(`${mode} · 第 ${s.flowers.length + 1} 枝 / 共 ${count} 枝`);
    if (s.phase === 1 && s.memoryStarted) chip(s.hintOpen ? '花样已展开' : '回忆不出可看花样');
    if (s.mirrored) chip('镜像补枝', true); if (s.duet) chip('共同创作 ' + s.duetRounds + ' 轮', true); if (s.preview) chip('整圈预览', true);
    if (s.phase === 0 && !s.flowers.length) row(h('em', {}, '花样卡'), spring.PATTERN_CARDS.map(card => button(card.name, 'spring-card-' + card.id, { type: 'patternCard', id: card.id }, { class: on(s.patternCard === card.id), 'aria-pressed': String(s.patternCard === card.id) })));
    if (s.phase === 1 && !s.memoryStarted) row(button('收起花样，开始编', 'spring-memory-start', { type: 'memory-start' }, { class: 'btn' }));
    else row(Object.entries(spring.FLOWERS).map(([id, f]) => button([spring.flowerMark(h, id), f.name], 'spring-flower-' + id, { type: 'flower', id }, { disabled: s.flowers.length >= count, 'aria-label': '编入一枝' + f.name })));
    row(button('撤回上一枝', 'spring-undo', { type: 'undo' }, { disabled: !s.flowers.length }),
      button(s.phase === 2 ? '设计小提示' : s.phase === 1 ? (s.hintOpen ? '收起花样' : '看看花样') : '编花提示', 'spring-hint', { type: 'hint' }, s.phase === 1 ? { 'aria-pressed': String(s.hintOpen) } : {}));
    if (s.phase === 2) {
      row(button('镜像补一枝', 'spring-mirror', { type: 'mirror' }, { disabled: s.flowers.length < 2 || s.flowers.length >= 8 }),
        button(s.preview ? '收起整圈预览' : '整圈预览', 'spring-preview', { type: 'preview' }, { 'aria-pressed': String(s.preview), class: on(s.preview) }),
        button(s.duet ? '两个人编' : '和小桃一起编', 'spring-duet', { type: 'duet' }, { 'aria-pressed': String(s.duet), class: on(s.duet) }));
      row(h('em', {}, '缎带'), Object.entries(spring.RIBBONS).map(([id, r]) => button([h('i', { class: 'fh-dot', style: { background: r.color } }), r.name.replace('缎带', '')], 'spring-ribbon-' + id, { type: 'ribbon', id }, { 'aria-pressed': String(s.ribbon === id), class: on(s.ribbon === id) })));
      row(h('em', {}, '送给'), Object.entries(spring.RECIPIENTS).map(([id, r]) => button(r.name.replace('送给', '').replace('留给', ''), 'spring-recipient-' + id, { type: 'recipient', id }, { 'aria-pressed': String(s.recipient === id), class: on(s.recipient === id) })));
      row(button(spring.finishLabel(s), 'spring-finish', { type: 'finish' }, { class: 'btn', disabled: s.flowers.length !== 8 || !s.ribbon || !s.recipient }));
    } else if (s.ready) row(button(s.phase === 0 ? '下一步 · 记一记花样' : '下一步 · 自己设计', 'spring-next', { type: 'next' }, { class: 'btn' }));
  }

  if (kind === 'summer') {
    const target = summer.phrase(s), expected = target[s.phraseIndex];
    say.push(s.replaying ? '回听鼓序 · ' + (s.replayStep + 1) + ' / ' + s.take.length + ' · ' + summer.takeText([s.take[s.replayStep]]) : s.message || '七弦：“看光点走进金色那一段，再落槌。”');
    chip(`第 ${s.phase + 1} 段 · ${s.phraseIndex} / ${target.length} 拍`);
    if (s.playing) {
      chip(`下一拍 · ${PAD[expected]}`, true);
      info.push(h('span', { class: 'fh-chip', 'data-drum-cue': '' }, '准备'));
    }
    chip(`合奏 ${s.hits} / ${summer.totalBeats(s)}`);
    if (s.streak) chip(`连击 ${s.streak}`);
    if (s.perfectHits) chip(`拍心 ${s.perfectHits}`, true);
    if (!s.playing) chip(`鼓谱 · ${summer.DIFFICULTIES[s.difficulty]?.name || '标准'}`);
    if (s.calibration) chip(`拍点${s.calibration < 0 ? '早' : '晚'} ${Math.abs(Math.round(s.calibration * 1000))}ms`);
    if (s.duet) chip('双人合奏 · 轮到' + (summer.duetLead(s) === 'left' ? '左' : '右'), true);
    if (s.ready) row(button(`继续 · ${config.steps[s.phase + 1]}`, 'next', { type: 'next' }, { class: 'btn' }));
    else {
      if (!s.playing) row(button('轻松鼓谱', 'difficulty-easy', { type: 'difficulty', id: 'easy' }, { class: on(s.difficulty === 'easy'), 'aria-pressed': String(s.difficulty === 'easy'), disabled: s.hits > 0 }),
        button('标准鼓谱', 'difficulty-normal', { type: 'difficulty', id: 'normal' }, { class: on(s.difficulty === 'normal'), 'aria-pressed': String(s.difficulty === 'normal'), disabled: s.hits > 0 }),
        button('拍点早 20ms', 'calibrate-early', { type: 'calibrate', dir: -1 }, { disabled: s.replaying || s.calibration <= summer.CALIBRATION_RANGE.min }),
        button('拍点晚 20ms', 'calibrate-late', { type: 'calibrate', dir: 1 }, { disabled: s.replaying || s.calibration >= summer.CALIBRATION_RANGE.max }),
        button('拍点归零', 'calibrate-reset', { type: 'resetCalibration' }, { disabled: s.replaying || !s.calibration }),
        button(s.duet ? '双人：开' : '双人：关', 'summer-duet', { type: 'duet' }, { class: on(s.duet), 'aria-pressed': String(!!s.duet) }));
      row(['left', 'right'].map((pad) => button([h('b', {}, pad === 'left' ? '咚' : '咚♪'), ' ', PAD[pad], h('small', {}, pad === 'left' ? ' F' : ' J')], 'drum-' + pad, { type: 'beat', pad },
        { class: 'btn fh-drum ' + pad + (s.playing && (expected === pad || expected === 'any') ? ' suggested' : ''), disabled: !s.playing, 'aria-label': PAD[pad] })));
      row(s.playing ? button('歇一小会儿', 'pause', { type: 'pause' }) : button(s.paused ? '继续这一小段' : '开始听拍', 'start', { type: 'start' }, { class: 'btn' }));
      if (s.take.length && !s.playing) row(button(s.replaying ? '停止回听' : '回听本段', 'summer-replay', { type: s.replaying ? 'endReplay' : 'replay' }));
    }
  }

  if (kind === 'harvest') {
    const order = s.orders[s.phase], r = harvest.assess(order, s.basket, s.challenge), ING = harvest.HARVEST_INGREDIENTS;
    say.push(s.ready ? order.thanks : s.message || order.name + '：' + order.request);
    chip(`第 ${s.phase + 1}/3 篮 · ${order.name}的${order.dish}`);
    chip(`${r.weight} / ${order.target} 份重量`, r.weight === order.target ? true : undefined);
    chip(`${s.basket.length} / ${r.limit} 件`, s.basket.length > r.limit ? false : undefined);
    chip('摊位供料 · 不扣背包');
    for (const [id, n] of Object.entries(order.minimum)) chip(`${ING[id].name} ${r.counts[id]} / 至少 ${n} ${ING[id].unit}`, r.counts[id] >= n);
    for (const id of order.forbidden) chip('不放' + ING[id].name, r.counts[id] === 0);
    chip('装篮：' + (harvest.CHALLENGE_MODES[s.challenge]?.name || '普通'));
    if (s.duet) chip('双人手作', true);
    if (s.hintProblem) { const problems = harvest.problemsOf(order, s.basket, s.challenge); chip(problems.length ? '问题：' + problems.join('；') : '条件都满足，可以称重了', !problems.length); }
    if (s.hintOpen) { const choices = harvest.solutions(order, s.challenge), c = choices[s.seed % Math.max(1, choices.length)] || [], cnt = {}; for (const id of c) cnt[id] = (cnt[id] || 0) + 1; chip('可以试试：' + Object.entries(cnt).map(([id, n]) => `${n}${ING[id].unit}${ING[id].name}`).join('、')); }
    if (s.phase === 0 && !s.basket.length && !s.delivered.length) row(h('em', {}, '这一轮'), Object.values(harvest.CHALLENGE_MODES).map(mode => button(mode.name, 'harvest-mode-' + mode.id, { type: 'mode', id: mode.id }, { class: on(s.challenge === mode.id), 'aria-pressed': String(s.challenge === mode.id) })));
    row(Object.entries(harvest.BASKET_WEIGHTS).map(([id, w]) => button(`${ING[id].name} +${w}`, 'harvest-add-' + id, { type: 'basket', id }, { disabled: s.basket.length >= 12 })));
    if (s.basket.length) row(h('em', {}, '取回'), s.basket.map((id, index) => button(ING[id].name + ' −', 'harvest-remove-' + index, { type: 'remove', index }, { class: 'btn alt sm fh-mini', 'aria-label': '取回这' + ING[id].unit + ING[id].name })));
    row(button('撤回最后一份', 'harvest-undo', { type: 'undo' }, { disabled: !s.basket.length }),
      button(s.hintProblem ? '收起问题' : '哪里不合适？', 'harvest-problem', { type: 'hintProblem' }, { 'aria-pressed': String(s.hintProblem), class: on(s.hintProblem) }),
      button(s.hintOpen ? '收起示例' : '看看一种配法', 'harvest-hint', { type: 'hint' }, { 'aria-pressed': String(s.hintOpen) }),
      button(s.duet ? '双人：开' : '双人：关', 'harvest-duet', { type: 'duet' }, { class: on(s.duet), 'aria-pressed': String(!!s.duet) }),
      s.ready ? button(s.phase === 2 ? '交给七弦 · 一起入席' : '交给' + order.name + ' · 下一篮', 'harvest-next', { type: 'next' }, { class: 'btn' })
        : button('称一称', 'harvest-weigh', { type: 'weigh' }, { class: 'btn', disabled: !s.basket.length }));
  }

  if (kind === 'snow') {
    say.push(s.message);
    const allReady = SNOW_BALLS.every((b) => s.balls[b.id].ready), placed = Object.values(s.stack);
    if (s.freeMode) chip('自由比例：开', true);
    chip('分工：' + (s.role === 'decorator' ? '挑装扮' : s.role === 'photographer' ? '拍合照' : '滚雪球'));
    if (s.phase === 0) {
      const b = SNOW_BALLS.find((x) => x.id === s.rolling), ball = s.balls[b.id], near = winter.nearSize(s, b);
      chip(`${b.name} ${ball.size} · 合适范围 ${winter.snowRange(s, b).join('—')}`, near); chip(`做好 ${SNOW_BALLS.filter((x) => s.balls[x.id].ready).length} / 3 团`);
      row(SNOW_BALLS.map((x) => button(`${x.name}${s.balls[x.id].ready ? ' ✓' : ''}`, 'snow-ball-' + x.id, { type: 'chooseBall', id: x.id }, { class: on(s.rolling === x.id), 'aria-pressed': String(s.rolling === x.id) })));
      row(button('大步滚 +12', 'snow-roll', { type: 'roll' }, { disabled: ball.ready || ball.size >= 124 }), button('轻滚 +4', 'snow-gentle', { type: 'gentle' }, { disabled: ball.ready || ball.size >= 124 }), button('修整 −4', 'snow-trim', { type: 'trim' }, { disabled: ball.ready || ball.size <= 8 }));
      row(button(s.freeMode ? '自由比例：开' : '自由比例：关', 'snow-free', { type: 'free' }, { class: on(s.freeMode), 'aria-pressed': String(!!s.freeMode) }));
      row(ball.ready ? button('重新修整这团', 'snow-edit-ball', { type: 'editBall', id: b.id }) : button('这团做好了', 'snow-finish-ball', { type: 'finishBall' }, { disabled: !near, class: 'btn' }),
        button('开始搭建 →', 'snow-next', { type: 'next' }, { disabled: !allReady, class: 'btn' }));
    } else if (s.phase === 1) {
      const { next, ready, text } = winter.stackingHint(s);
      chip(next ? `下一层：${next.label} · 要${next.name}` : '三层都站稳了', !next ? true : undefined);
      if (s.selected) chip(text, ready);
      row(SNOW_BALLS.map((x) => button(`拿${x.name}${placed.includes(x.id) ? ' ✓' : ''}`, 'snow-pick-' + x.id, { type: 'pick', id: x.id }, { disabled: placed.includes(x.id), class: on(s.selected === x.id), 'aria-pressed': String(s.selected === x.id) })));
      row(button('← 左移', 'snow-left', { type: 'nudge', dir: -1 }, { disabled: !s.selected || s.offset <= -3 }), button(ready === false ? '检查摆放' : '轻轻放稳', 'snow-place', { type: 'place' }, { disabled: !s.selected, class: 'btn' }), button('右移 →', 'snow-right', { type: 'nudge', dir: 1 }, { disabled: !s.selected || s.offset >= 3 }));
      row(button('← 回去滚雪球', 'snow-back', { type: 'back' }), button('取下最上层', 'snow-unstack', { type: 'unstack' }, { disabled: !placed.some(Boolean) }), button('去挑装扮 →', 'snow-next', { type: 'next' }, { disabled: !!next, class: 'btn' }));
    } else {
      const dressed = winter.dressed(s);
      for (const [type, title, choices] of SNOW_OPTIONS) row(h('em', {}, title), Object.entries(choices).map(([id, text]) => button(text, `snow-${type}-${id}`, { type, id }, { class: on(s[type] === id), 'aria-pressed': String(s[type] === id) })));
      row(h('em', {}, '小道具'), Object.entries(winter.PROPS).map(([id, prop]) => button(prop.name, 'snow-prop-' + id, { type: 'prop', id }, { class: on(s.props.includes(id)), 'aria-pressed': String(s.props.includes(id)) })));
      row(button('滚雪球', 'snow-role-roller', { type: 'role', id: 'roller' }, { class: on(s.role === 'roller'), 'aria-pressed': String(s.role === 'roller') }), button('挑装扮', 'snow-role-decorator', { type: 'role', id: 'decorator' }, { class: on(s.role === 'decorator'), 'aria-pressed': String(s.role === 'decorator') }), button('拍合照', 'snow-role-photographer', { type: 'role', id: 'photographer' }, { class: on(s.role === 'photographer'), 'aria-pressed': String(s.role === 'photographer') }));
      row(h('em', {}, '名字'), h('input', { class: 'fh-name', 'data-snow-name': '', maxlength: '6', value: s.customName || '', placeholder: '1—6 个字', 'aria-label': '雪人的自定义名字', onkeydown: (e) => { if (e.key === 'Escape' && !e.isComposing && e.currentTarget.value) { e.preventDefault(); e.stopPropagation(); e.currentTarget.value = ''; } } }),
        button('用这个名字', 'snow-custom-name', { type: 'customName' }));
      row(button('← 回去扶正', 'snow-back', { type: 'back' }), button('合照留念 · 完成', 'snow-photo', { type: 'photo' }, { disabled: !dressed, class: 'btn' }));
    }
  }
  return h('div', { class: 'fa-hud fa-stage', 'data-hud': kind },
    h('div', { class: 'fh-top' },
      kind === 'sakura' && wreathOrder(h, s),
      kind === 'summer' && s.playing && h('div', { class: 'fh-tempo', 'aria-label': '金色区内落槌' }, h('i', { class: 'fa-pulse' })),
      h('p', { class: 'fh-say fa-message', role: 'status', 'aria-live': 'polite' }, say[0] || ''),
      h('div', { class: 'fh-info' }, info)),
    h('div', { class: 'fh-bar' }, rows));
}

export const HUD_CSS = `
  .festival-activity.has3d.playing { display:block; padding:.28rem; overflow:hidden; }
  .festival-activity.has3d.playing > .fa-3d {
    position:relative; height:min(calc(100dvh - 5.4rem),700px); margin:0;
    border-radius:1.14rem; overflow:hidden; border:1px solid #ecd8cc;
  }
  .fa-3d .fa-head {
    position:absolute; inset:0 45% auto 0; display:flex; align-items:center; gap:.5rem;
    padding:10px 0 0 12px; pointer-events:none; z-index:3;
  }
  .fa-3d .fa-head b {
    font-family:var(--font-d); font-weight:500; font-size:max(17px,1.28rem); color:#663d39;
    padding:.36rem .82rem; border-radius:1.1rem .68rem .85rem .31rem; background:#fffcf3;
    box-shadow:0 2px 0 #88684430; white-space:nowrap;
  }
  .festival-activity .fa-3d .fa-head button {
    pointer-events:auto; min-height:44px; min-width:44px; padding:0 .9rem; font-size:max(12px,.85rem); white-space:nowrap;
    border-radius:99px; border:1px solid #eedacd; color:#654846; background:#fffdf7;
  }
  .festival-activity .fa-3d .fa-hud {
    position:absolute; inset:0; display:grid; grid-template-columns:minmax(0,1fr) minmax(0,44%);
    align-items:end; gap:.8rem; padding:.82rem; margin:0; pointer-events:none; z-index:2;
    background:none; border:0; min-height:0; box-shadow:none; text-align:left;
  }
  .fh-top {
    min-width:0; display:grid; justify-items:start; align-content:start; gap:.38rem;
    max-height:min(42%,12rem); overflow:auto; pointer-events:auto; overscroll-behavior:contain;
    padding:.54rem .72rem; border-radius:.9rem; background:#fffdf5f2; color:#69473e;
    border:1px solid #fff; box-shadow:0 3px 12px #74492924;
  }
  .festival-activity .fa-hud .fh-say { padding:0; margin:0; min-height:0; font-size:max(13px,.93rem); line-height:1.48; color:#65443c; font-weight:650; }
  .fh-pattern { display:flex; align-items:center; flex-wrap:wrap; gap:.24rem; font-size:max(12px,.84rem); }
  .fh-petal {
    width:max(32px,2.32rem); height:max(24px,1.9rem); color:#56383a; background:var(--flower);
    display:flex; align-items:center; justify-content:center; border-radius:46% 48% 48% 18%; font-weight:800;
    box-shadow:inset 0 0 0 1px #9e6a7033;
  }
  .fh-petal.placed { box-shadow:inset 0 -.22rem #43806a; }
  .fh-petal[aria-current=step] { outline:2px solid #884853; outline-offset:1px; }
  .fh-tempo {
    position:relative; width:100%; height:13px; margin:.24rem 0; border-radius:99px;
    background:linear-gradient(90deg,#d7e7ec 30%,#f6ca66 30% 43%,#e6a541 43% 57%,#f6ca66 57% 70%,#d7e7ec 70%);
  }
  .festival-activity .fh-tempo .fa-pulse { position:absolute; top:-3px; left:0; width:12px; height:19px; border-radius:5px; transform:translateX(-50%); background:#a73058; border:1px solid #fff; }
  .fh-info { display:flex; flex-wrap:wrap; gap:.25rem; }
  .fh-chip { padding:.14rem .58rem; border-radius:.55rem; background:#f1e7d9; color:#68443d; font-size:max(12px,.8rem); font-weight:750; white-space:normal; overflow-wrap:anywhere; max-width:100%; font-variant-numeric:tabular-nums; }
  .fh-chip.ok { background:#dcefe3; color:#265941; }
  .fh-chip.no { background:#ffe8de; color:#953d4e; }
  .fh-bar {
    pointer-events:auto; display:grid; grid-auto-rows:max-content; gap:.58rem; padding:.95rem .75rem;
    min-width:0; min-height:0; max-height:100%; align-self:center; align-content:start;
    overflow-y:auto; overscroll-behavior:contain; box-sizing:border-box; scrollbar-width:thin;
    background:#fffdf7f8; border-radius:1rem; border:1px solid #fff; box-shadow:0 4px 16px #6639531a;
  }
  .fh-row { display:flex; flex-wrap:wrap; gap:.4rem; justify-content:center; align-items:center; }
  .fh-row em { font-size:max(12px,.8rem); font-style:normal; font-weight:700; color:#724d48; min-width:2.3em; text-align:center; padding:.12rem .35rem; border-radius:.55rem; background:#f4eadf; }
  .festival-activity .fh-row button { flex:1 1 106px; min-height:44px; min-width:44px; max-width:100%; padding-inline:.5rem; }
  .festival-activity .fh-row .fh-mini { flex:0 0 auto; min-width:48px; min-height:44px; padding:0 8px; }
  .fh-dot { display:inline-block; width:13px; height:13px; flex:none; border-radius:55% 50% 45% 18%; box-shadow:0 0 0 1px #ba835c42; margin-right:2px; vertical-align:-2px; }
  .festival-activity .fh-row .fh-drum { min-height:56px; font-size:16px; border-radius:16px; }
  .fh-drum.left { background:#ffced3; color:#762444; }
  .fh-drum.right { background:#dff2fe; color:#1f4868; }
  .fh-name { flex:1 1 110px; max-width:160px; min-height:44px; border-radius:12px; border:1.5px solid #f6d8e5; padding:4px 10px; font-size:14px; background:#fffef8; color:#68353b; }
  .fa-album { margin:8px 0; padding:10px 12px; border-radius:14px; background:#fff8e3; border:1px solid #f5dec4; color:#795735; font-size:12px; line-height:1.6; }
  .fa-album ul { margin:4px 0 0; padding-left:18px; }
  .fh-drum.suggested { outline:3px solid #d8953e; outline-offset:-4px; }
  .fh-drum[disabled] { opacity:.55; }
  .fh-drum small { font-size:12px; }
  @media (max-height:500px) and (orientation:landscape) {
    .festival-activity.has3d.playing > .fa-3d { height:calc(100dvh - 4.35rem); }
    .festival-activity .fa-3d .fa-hud { padding:.46rem; gap:.52rem; }
    .fa-3d .fa-head { padding:6px 0 0 7px; gap:.4rem; }
    .festival-activity .fa-3d .fa-head button { padding:0 .65rem; }
    .fh-bar { padding:.58rem .42rem; gap:.43rem; max-height:calc(100% - 18px); align-self:center; transform:translateY(9px); }
    .fh-top { padding:.42rem .58rem; gap:.32rem; }
    .festival-activity .fa-hud .fh-say { font-size:12px; line-height:1.38; }
    .fh-chip { padding:1px 6px; }
    .festival-activity .fh-row button { flex-basis:72px; font-size:13px; padding:4px 5px; }
    .festival-activity .fh-row .fh-drum { min-height:50px; }
  }
`;
