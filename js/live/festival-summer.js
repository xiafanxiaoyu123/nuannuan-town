// 夏日太鼓的独立轻量规则与界面。时钟、声音、窗口生命周期由节日活动入口负责。
export const beatDuration = 1400;
export const hitWindow = Object.freeze([0.3, 0.7]);
export const perfectWindow = Object.freeze([0.42, 0.58]);
export const CALIBRATION_RANGE = Object.freeze({ min: -0.12, max: 0.12, step: 0.02 });
export const DIFFICULTIES = Object.freeze({
  easy: Object.freeze({ id: 'easy', name: '轻松', desc: '每段只保留前半拍子，先找到海风的呼吸。' }),
  normal: Object.freeze({ id: 'normal', name: '标准', desc: '完整的三段鼓谱，包含左右交替与最后一小段变化。' }),
});
// 与七弦、钢琴共用的同一小镇旋律：鼓与琴各自有演奏版本。
export const SHARED_TUNE = Object.freeze({ id: 'seabreeze', name: '海风小调', drum: Object.freeze(['left', 'right', 'left', 'right', 'left']), piano: 'seabreeze' });
export const config = Object.freeze({
  title: '海风太鼓台', host: '七弦', scene: '太鼓舞台与团扇茶席',
  intro: '七弦把一对小鼓摆到你面前。先找一找海风的节拍，再用左右鼓接起一段小合奏。没有倒计时，漏掉一拍就等下一拍。',
  instruction: '看鼓谱上的下一拍；光点走进金色区时，点对应的左鼓或右鼓。练习时任选一面鼓，之后跟着左右提示走。节奏差一点也可以先做一次延迟校准；轻松与标准是两套不同长度的鼓谱。',
  steps: Object.freeze(['听拍练习', '左右鼓交替', '海风小合奏']),
  done: '七弦接住最后的尾音：「你看，海风也在为我们打拍子。」彩旗轻轻扬起，这段小合奏已经留在夏日里。',
});
const PAD_NAMES = { left: '左鼓', right: '右鼓', any: '任一面鼓' };
const FINAL_PHRASES = [
  ['left', 'left', 'right', 'left', 'right'],
  ['right', 'left', 'right', 'right', 'left'],
  ['left', 'right', 'right', 'left', 'right'],
  ['right', 'right', 'left', 'left', 'right'],
];
const WORDS = [
  '七弦：「先不用分左右。看见光点走进金色区，就轻轻落槌；海风会等你的。」',
  '七弦：「左边一句，右边一句。跟着亮起的鼓谱慢慢接，敲错了也不用从头来。」',
  '七弦：「最后加一点小变化。看清下一面鼓，我们把这五拍一起送给夏天。」',
];
const ENDS = [
  '七弦笑着点头：「三拍都找到了！接下来，让两面鼓轮流说话吧。」',
  '七弦：「左右两边已经配合得很好了。准备好，再来一段有变化的小合奏。」',
];

export function create(seed = 0) {
  const variant = Number.isSafeInteger(seed) ? ((seed % FINAL_PHRASES.length) + FINAL_PHRASES.length) % FINAL_PHRASES.length : 0;
  return {
    kind: 'summer', done: false, message: WORDS[0], phase: 0, playing: false,
    hits: 0, lastBeat: -1, phraseIndex: 0, ready: false, paused: false, variant,
    attempts: 0, mistakes: 0, stableHits: 0, perfectHits: 0, streak: 0, bestStreak: 0,
    lastResult: null, lastGrade: null, lastPad: null, phaseHits: [0, 0, 0],
    difficulty: 'normal', calibration: 0, duet: false, take: [], replaying: false, replayStep: 0,
  };
}
const basePhrase = state => {
  if (state.phase === 0) return ['any', 'any', 'any'];
  if (state.phase === 1) return ['left', 'right', 'left', 'right'];
  return [...(FINAL_PHRASES[state.variant] || FINAL_PHRASES[0])];
};
// 轻松难度用更短的鼓谱，而不是缩窄判定；标准难度与原来的三段完全一致。
export function phrase(state) {
  const full = basePhrase(state);
  if (state.difficulty !== 'easy') return full;
  const keep = Math.max(2, Math.ceil(full.length / 2));
  return full.slice(0, keep);
}
export const totalBeats = state => [0, 1, 2].reduce((sum, phase) => sum + phrase({ ...state, phase }).length, 0);
// 相位偏移按一圈的比例计。首尾不绕回，避免早按一拍被读成偏晚。
export function calibratedPhase(phase, offset = 0) {
  const p = Number(phase);
  if (!Number.isFinite(p)) return 0;
  return Math.max(0, Math.min(1, p - (Number(offset) || 0)));
}

// 交互层持有秒数，光点和判定在这里统一换算为拍内相位。
export function drumPhase(phase, seconds = 0) {
  const offset = Math.max(CALIBRATION_RANGE.min, Math.min(CALIBRATION_RANGE.max, Number(seconds) || 0));
  // 浮点加减可能把 0.3 写成 0.29999999999999993。显示与判定使用同一个拍内值。
  return Number(calibratedPhase(phase, offset * 1000 / beatDuration).toFixed(12));
}

export function judgeBeat(phase, calibration = 0) {
  const p = drumPhase(phase, calibration);
  if (p < hitWindow[0]) return { grade: 'early', ok: false, phase: p };
  if (p > hitWindow[1]) return { grade: 'late', ok: false, phase: p };
  if (p >= perfectWindow[0] && p <= perfectWindow[1]) return { grade: 'perfect', ok: true, phase: p };
  return { grade: 'hit', ok: true, phase: p };
}
// 鼓谱类型：连续同面是长音，左右相间是交替，后段回到交替是变化。
export function phraseKind(phraseList) {
  const list = Array.isArray(phraseList) ? phraseList.filter(pad => pad !== 'any') : [];
  if (list.length < 2) return 'single';
  if (list.every(pad => pad === list[0])) return 'hold';
  if (list.every((pad, i) => i === 0 || pad !== list[i - 1])) return 'alternate';
  return 'roll';
}
export const PHRASE_KIND_TEXT = Object.freeze({ single: '单拍', hold: '连续同一面鼓', alternate: '左右交替', roll: '交替里带连打' });
export const phraseTip = kind => `这一段的节奏是${PHRASE_KIND_TEXT[kind] || '单拍'}；跟着光点走，不用抢。`;
// 同屏双人分工：偶数拍由左鼓手起、奇数拍由右鼓手接。
export const duetLead = state => (Math.trunc(state?.phraseIndex || 0) % 2 === 0 ? 'left' : 'right');
const GRADES = { perfect: '正中', hit: '合拍', early: '偏早', late: '偏晚', wrong: '换鼓' };
export const takeText = take => (Array.isArray(take) ? take : []).map(b => `${PAD_NAMES[b.pad] || '鼓'}·${GRADES[b.grade] || '落槌'}`).join(' ');

export function step(state, action) {
  if (!state || state.kind !== 'summer' || state.done || !action || typeof action !== 'object') return false;
  if (action.type === 'endReplay') {
    if (!state.replaying) return false;
    state.replaying = false;
    state.message = '回听已停。接好的拍子还在，准备好就继续吧。';
    return true;
  }
  if (state.replaying && action.type !== 'replayStep') {
    if (action.type === 'replay') return false;
    if (action.type === 'start' || action.type === 'next') state.replaying = false;
  }
  if (action.type === 'difficulty') {
    if (!Object.hasOwn(DIFFICULTIES, action.id) || state.playing || state.hits > 0 || state.ready) return false;
    state.difficulty = action.id; state.phraseIndex = 0; state.lastBeat = -1;
    state.message = '换成了' + DIFFICULTIES[action.id].name + '鼓谱：' + DIFFICULTIES[action.id].desc;
    return true;
  }
  if (action.type === 'resetCalibration') {
    if (state.playing || state.replaying || !state.calibration) return false;
    state.calibration = 0;
    state.message = '拍点已归零，鼓谱和接好的拍子都保留。';
    return true;
  }
  if (action.type === 'calibrate') {
    const dir = action.dir === 1 ? 1 : action.dir === -1 ? -1 : 0;
    if (!dir || state.playing || state.replaying) return false;
    state.calibration = Math.max(CALIBRATION_RANGE.min, Math.min(CALIBRATION_RANGE.max, Math.round((state.calibration + dir * CALIBRATION_RANGE.step) * 100) / 100));
    state.message = state.calibration === 0 ? '节奏对齐回到默认拍点。' : `拍点${state.calibration < 0 ? '提前' : '延后'} ${Math.abs(state.calibration * 1000)} 毫秒；跟着金色区走就行。`;
    return true;
  }
  if (action.type === 'duet') {
    if (state.playing) return false;
    state.duet = !state.duet;
    state.message = state.duet ? '同屏双人合奏：左鼓手起偶数的拍子，右鼓手接奇数的拍子，两个人轮流把这段鼓谱说完。' : '回到一个人敲完整段。已经接好的拍子都保留。';
    return true;
  }
  if (action.type === 'replay') {
    if (!state.take.length || state.playing) return false;
    state.replaying = true; state.replayStep = 0;
    state.message = '正在回听刚才这一段：' + takeText(state.take).slice(0, 60);
    return true;
  }
  if (action.type === 'replayStep') {
    if (!state.replaying) return false;
    state.replayStep++;
    if (state.replayStep >= state.take.length) { state.replaying = false; state.message = '回听完了。刚才的落槌已经收进这一局的纪念里。'; }
    return true;
  }
  if (action.type === 'pause') {
    if (!state.playing) return false;
    state.playing = false; state.paused = true; state.lastResult = null;
    state.message = '七弦把鼓槌放轻了：「歇一歇也好。已经接好的拍子都在，准备好再继续。」';
    return true;
  }
  if (action.type === 'start') {
    if (state.playing || state.ready) return false;
    state.playing = true; state.paused = false; state.lastBeat = -1; state.lastResult = null;
    state.message = state.phraseIndex ? '七弦：「就从亮起的这一拍继续，我跟着你。」' : WORDS[state.phase] + ' ' + phraseTip(phraseKind(phrase(state)));
    return true;
  }
  if (action.type === 'next') {
    if (!state.ready || state.playing || state.phase >= 2) return false;
    state.phase++; state.phraseIndex = 0; state.ready = false; state.playing = true;
    state.paused = false; state.lastBeat = -1; state.lastResult = null; state.lastPad = null;
    state.message = WORDS[state.phase] + ' ' + phraseTip(phraseKind(phrase(state)));
    return true;
  }
  if (action.type !== 'beat' || !state.playing || state.ready) return false;
  const { cycle, phase, pad } = action;
  if (!Number.isSafeInteger(cycle) || cycle < 0 || !Number.isFinite(phase) || phase < 0 || phase >= 1 || !['left', 'right'].includes(pad)) return false;
  // 同周期第二次点击与旧周期回调都不再落槌，也不重复计错或改变进度。
  if (cycle <= state.lastBeat) return false;
  state.lastBeat = cycle; state.attempts++; state.lastPad = pad;
  const judged = judgeBeat(phase, state.calibration);
  const expected = phrase(state)[state.phraseIndex];
  if (!judged.ok) {
    state.mistakes++; state.streak = 0; state.lastResult = judged.grade;
    state.lastGrade = judged.grade;
    state.take.push({ pad, grade: judged.grade, phase: Number(judged.phase.toFixed(2)) });
    if (state.take.length > 60) state.take.shift();
    state.message = judged.grade === 'early'
      ? '落槌偏早，下一圈稍等一下。一直偏早可暂停，把拍点调早。'
      : '落槌偏晚，下一圈稍快一点。一直偏晚可暂停，把拍点调晚。';
    return false;
  }
  if (expected !== 'any' && pad !== expected) {
    state.mistakes++; state.streak = 0; state.lastResult = 'wrong'; state.lastGrade = 'wrong';
    state.take.push({ pad, grade: 'wrong', phase: Number(judged.phase.toFixed(2)) });
    state.message = `节拍跟上了，下一句轮到${PAD_NAMES[expected]}。等下一圈再试，不用重来。`;
    return false;
  }
  state.hits++; state.phraseIndex++; state.phaseHits[state.phase]++;
  state.streak++; state.bestStreak = Math.max(state.bestStreak, state.streak);
  if (judged.grade === 'perfect') { state.perfectHits++; state.stableHits++; }
  state.lastResult = judged.grade === 'perfect' ? 'stable' : 'hit';
  state.lastGrade = judged.grade;
  state.take.push({ pad, grade: judged.grade, phase: Number(judged.phase.toFixed(2)) });
  if (state.take.length > 60) state.take.shift();
  if (state.duet) state.message = `轮到${duetLead(state) === 'left' ? '左' : '右'}鼓手接下一拍；` + (judged.grade === 'perfect' ? '刚才这一槌正好落在拍心。' : '这一拍接住了。');
  else state.message = judged.grade === 'perfect' ? '咚！正好落在拍心，七弦轻轻应了一声。' : '咚！这一拍接住了，下一拍也慢慢来。';
  if (state.phraseIndex === phrase(state).length) {
    state.playing = false;
    if (state.phase === 2) {
      state.done = true;
      state.message = config.done + ' 这段「' + SHARED_TUNE.name + '」的鼓点，也能在小屋钢琴上找到同一支旋律。';
    }
    else { state.ready = true; state.message = ENDS[state.phase]; }
  }
  return true;
}

export function keepsake(state) {
  return { hits: state.hits, stableHits: state.stableHits, perfectHits: state.perfectHits, difficulty: state.difficulty, calibration: state.calibration, duet: state.duet, take: state.take.slice(0, 12) };
}
export function summary(state) {
  const complete = !!state.done;
  const total = totalBeats(state);
  const title = !complete ? '正在谱写的海风' : state.perfectHits >= 6 ? '落槌到拍心的海风合奏' : state.stableHits >= Math.ceil(total * 0.7) ? '稳稳的海风合奏' : state.bestStreak >= 5 ? '默契的海风合奏' : '温柔的海风合奏';
  const details = [
    `完成鼓点 ${state.hits} / ${total}`,
    `稳稳落槌 ${state.stableHits} · 正拍心 ${state.perfectHits} · 最长连击 ${state.bestStreak}`,
    `调整落槌 ${state.mistakes} 次 · 漏拍不扣进度`,
    `鼓谱：${DIFFICULTIES[state.difficulty]?.name || '标准'}${state.calibration ? ` · 拍点${state.calibration < 0 ? '提前' : '延后'} ${Math.abs(Math.round(state.calibration * 1000))} 毫秒` : ''}`,
  ];
  if (state.take.length) details.push('这一段已经可以回听：' + takeText(state.take).slice(0, 48));
  if (state.duet) details.push('同屏双人合奏：左右鼓手轮流接拍，最后一起收尾。');
  return { title, text: complete ? config.done : '已经接好的鼓点仍然保留；准备好，就继续当前的小节。', details };
}

export function render(state, { h, button }) {
  const target = phrase(state), expected = target[state.phraseIndex];
  const labels = { any: '任选', left: '左', right: '右' };
  const stage = h('div', { class: 'fa-stage fa-summer', 'data-summer-phase': String(state.phase), 'data-grade': state.lastGrade || 'waiting' });
  stage.append(h('ol', { class: 'fa-summer-steps bento-stat-bar', 'aria-label': '太鼓合奏的三个阶段' }, config.steps.map((name, i) =>
    h('li', { class: i === state.phase ? 'current' : i < state.phase ? 'complete' : '', 'aria-current': i === state.phase ? 'step' : 'false' }, h('b', {}, String(i + 1)), name))));
  if (state.done) {
    stage.append(h('div', { class: 'fa-summer-finale bento-row-card' }, h('span', { 'aria-hidden': 'true' }, '♪  咚  ♫  咚  ♪'), h('strong', {}, '十二拍合奏完成'), h('p', {}, '两面小鼓响成一段夏日回忆。'), h('p', { class: 'fa-note' }, '居民围到舞台边打着拍子，灯笼一盏盏亮起来；这段旋律也收进了海风小调和节日相册。')));
    if (state.take.length) stage.append(h('p', { class: 'fa-summer-take bento-row-card' }, '可回听：' + takeText(state.take)));
    return stage;
  }
  stage.append(h('div', { class: 'fa-summer-host bento-row-card' }, h('b', {}, `第 ${state.phase + 1} 段 · ${config.steps[state.phase]}`), h('p', {}, state.ready ? ENDS[state.phase] : WORDS[state.phase])));
  stage.append(h('p', { class: 'fa-summer-kind' }, phraseTip(phraseKind(target)) + (state.duet ? ` 同屏双人：${duetLead(state) === 'left' ? '左' : '右'}鼓手先接。` : '')));
  stage.append(h('ol', { class: 'fa-drum-score bento-row-card', 'aria-label': '本段鼓谱，亮起的是下一拍' }, target.map((pad, i) =>
    h('li', { class: (i < state.phraseIndex ? 'hit ' : i === state.phraseIndex ? 'next ' : '') + 'pad-' + pad, 'aria-current': i === state.phraseIndex ? 'step' : 'false' },
      h('small', {}, `${i + 1}`), h('b', {}, i < state.phraseIndex ? '✓' : labels[pad]), h('span', {}, i < state.phraseIndex ? '接住了' : pad === 'any' ? '任一鼓' : PAD_NAMES[pad])))));
  stage.append(h('div', { class: 'fa-summer-progress bento-stat-bar' }, h('span', {}, `本段 ${state.phraseIndex} / ${target.length} 拍`), h('span', {}, `合奏 ${state.hits} / ${totalBeats(state)}`), h('span', {}, `连击 ${state.streak}`), h('span', {}, `拍心 ${state.perfectHits}`)));
  if (state.ready) {
    stage.append(h('p', { class: 'fa-summer-cue' }, '这一小段合好了，下一段由你准备好再开始。'),
      button(`继续 · ${config.steps[state.phase + 1]}`, 'next', { type: 'next' }));
    return stage;
  }
  stage.append(h('p', { class: 'fa-summer-cue' }, `下一拍：${PAD_NAMES[expected]} · 光点进入金色区时落槌`));
  stage.append(h('div', { class: 'fa-track', 'aria-label': '金色区从三成到七成；光点进入后，点击鼓谱指定的小鼓' },
    h('i', { class: 'fa-zone', style: { left: hitWindow[0] * 100 + '%', width: (hitWindow[1] - hitWindow[0]) * 100 + '%' } }),
    h('i', { class: 'fa-pulse', style: { left: '0%' }, 'aria-hidden': 'true' })));
  stage.append(h('div', { class: 'fa-summer-drums' }, ['left', 'right'].map(pad =>
    button([h('span', { class: 'fa-drum-face', 'aria-hidden': 'true' }, pad === 'left' ? '咚' : '咚♪'), h('strong', {}, PAD_NAMES[pad]), h('small', {}, pad === 'left' ? '低声鼓' : '清亮鼓')], 'drum-' + pad, { type: 'beat', pad },
      { class: 'fa-drum-button bento-tile ' + pad + ((expected === pad || expected === 'any') ? ' suggested' : ''), disabled: !state.playing, 'aria-label': PAD_NAMES[pad] + (pad === 'left' ? '，低声' : '，高声') }))));
  stage.append(h('p', { class: 'fa-summer-feedback bento-row-card', role: 'status', 'aria-live': 'polite', 'data-result': state.lastResult || 'waiting', 'data-grade': state.lastGrade || 'waiting' },
    state.replaying ? `回听：${takeText(state.take[state.replayStep] ? [state.take[state.replayStep]] : [])}` : state.lastResult || state.paused ? state.message : '看金色区和亮起的鼓谱，不开声音也能跟上。'));
  const assist = h('div', { class: 'fa-row fa-summer-assist bento-row-card' });
  assist.append(button('轻松鼓谱', 'difficulty-easy', { type: 'difficulty', id: 'easy' }, { class: 'btn alt sm bento-tile' + (state.difficulty === 'easy' ? ' fa-choice-on' : ''), 'aria-pressed': String(state.difficulty === 'easy'), disabled: state.playing || state.hits > 0 }),
    button('标准鼓谱', 'difficulty-normal', { type: 'difficulty', id: 'normal' }, { class: 'btn alt sm bento-tile' + (state.difficulty === 'normal' ? ' fa-choice-on' : ''), 'aria-pressed': String(state.difficulty === 'normal'), disabled: state.playing || state.hits > 0 }),
    button('拍点早 20ms', 'calibrate-early', { type: 'calibrate', dir: -1 }, { class: 'btn alt sm bento-tile', disabled: state.playing || state.replaying || state.calibration <= CALIBRATION_RANGE.min }),
    button('拍点晚 20ms', 'calibrate-late', { type: 'calibrate', dir: 1 }, { class: 'btn alt sm bento-tile', disabled: state.playing || state.replaying || state.calibration >= CALIBRATION_RANGE.max }),
    button('拍点归零', 'calibrate-reset', { type: 'resetCalibration' }, { class: 'btn alt sm bento-tile', disabled: state.playing || state.replaying || !state.calibration }),
    button(state.duet ? '双人合奏：开' : '双人合奏：关', 'summer-duet', { type: 'duet' }, { class: 'btn alt sm bento-tile' + (state.duet ? ' fa-choice-on' : ''), 'aria-pressed': String(!!state.duet), disabled: state.playing }));
  if (state.take.length && !state.playing) assist.append(button(state.replaying ? '回听中…' : '回听本段', 'summer-replay', { type: 'replay' }, { class: 'btn alt sm bento-tile', disabled: state.replaying }));
  stage.append(assist);
  stage.append(state.playing ? button('歇一小会儿', 'pause', { type: 'pause' }) : button(state.paused ? '继续这一小段' : '开始听拍', 'start', { type: 'start' }));
  stage.append(h('small', { class: 'fa-summer-note' }, '一圈只落一槌；来不及就等下一圈，已经接好的拍子不会清空。'));
  return stage;
}

export const css = `
.fa-summer{background:linear-gradient(155deg,#fffdf9,#fff3f7);color:#88355a;overflow:hidden}
.fa-summer-steps{display:flex;gap:5px;padding:0;list-style:none;justify-content:center;margin:0 0 12px}
.fa-summer-steps li{display:flex;align-items:center;justify-content:center;gap:4px;padding:7px 5px;border-radius:12px;background:#fff3f7;color:#a34870;font-size:12px;flex:1;line-height:1.4}
.fa-summer-steps b{border-radius:50%;background:#ffffffb0;width:19px;min-width:19px;height:19px;line-height:19px}
.fa-summer-steps .current{background:#ffeaf2;color:#912d58;font-weight:700}.fa-summer-steps .complete{background:#dceddb}
.fa-summer-host{border-radius:12px;padding:9px 11px;background:#ffffffbf;text-align:left}.fa-summer-host p{font-size:13px;margin:5px 0 0;line-height:1.6}
.fa-drum-score{display:flex;list-style:none;justify-content:center;gap:6px;padding:0;margin:14px 0 9px}
.fa-drum-score li{flex:1;max-width:72px;min-width:0;border:2px solid #f6d8e5;border-radius:12px;background:#fffdf9;display:flex;align-items:center;flex-direction:column;gap:2px;padding:5px 2px;color:#a34870}
.fa-drum-score small{font-size:10px}.fa-drum-score b{font-size:22px;line-height:1.15}.fa-drum-score span{font-size:11px;white-space:nowrap}.fa-drum-score .next{border-color:#eb8db5;background:#ffeaf2;box-shadow:0 0 0 2px #f6d8e5}.fa-drum-score .hit{background:#e9f5e7;border-color:#acd0aa;color:#4a7850}
.fa-summer-progress{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 12px;font-size:12px}.fa-summer-cue{font-weight:700;font-size:13px}
.fa-summer .fa-track{margin:17px 12px 20px;height:27px}.fa-summer .fa-pulse{height:35px;top:-4px;background:#d66892}.fa-summer .fa-zone:after{content:'';position:absolute;left:50%;top:4px;bottom:4px;border-left:2px dashed #d6689266}
.fa-summer-drums{display:flex;gap:14px;justify-content:center;margin:10px 0}.fa-drum-button{display:flex;flex-direction:column;align-items:center;gap:4px;flex:1;max-width:160px;min-width:0;min-height:105px;border:2px solid #f6d8e5;border-radius:18px;padding:10px 6px;background:#fff3f7;color:#912d58;cursor:pointer;touch-action:manipulation}.fa-drum-button.right{background:#e8f1ed;color:#547c76}.fa-drum-button.suggested{border-color:#e47996}.fa-drum-button:disabled{opacity:.58;cursor:default}.fa-drum-button:focus-visible{outline:3px solid #e47996;outline-offset:3px}.fa-drum-button:not(:disabled):active{transform:translateY(2px);filter:brightness(1.04)}
.fa-drum-face{display:flex;align-items:center;justify-content:center;width:64px;height:45px;border:5px double #d66892;border-radius:50%;background:#ffeaf2;box-shadow:0 5px 0 #e59ab8;color:#912d58;font-size:20px;font-weight:800;margin-bottom:6px}.right .fa-drum-face{border-color:#698e80;box-shadow:0 5px 0 #86a895;color:#54796f}.fa-drum-button small{font-size:11px}
.fa-summer-feedback{font-size:13px;min-height:3.2em}.fa-summer-feedback[data-result='stable'],.fa-summer-feedback[data-result='hit']{color:#4f7b55;font-weight:700}.fa-summer-note{display:block;font-size:11px;margin-top:10px;line-height:1.6;color:#a34870}.fa-summer-finale{padding:18px 8px}.fa-summer-finale>span{font-size:28px;display:block;color:#9c3b4e;margin-bottom:12px}.fa-summer-finale strong{display:block;font-size:20px}
.fa-summer-kind{margin:0 0 6px;font-size:13px;color:#a34870}
.fa-summer-assist{margin:8px 0;gap:6px}
.fa-summer-take{margin:8px 0;padding:8px 10px;border-radius:10px;background:#fff3f7;color:#9c3b4e;font-size:13px;line-height:1.6}
@media(max-width:380px){.fa-summer-steps li{font-size:11px;gap:2px;padding:6px 2px}.fa-summer-steps b{width:16px;min-width:16px;height:16px;line-height:16px}.fa-drum-score{gap:4px}.fa-drum-score span{font-size:10px}.fa-summer-drums{gap:10px}.fa-drum-button{min-height:98px}.fa-summer-progress{gap:4px 9px}}
@media(max-height:500px){.fa-summer-host{padding:6px 9px}.fa-summer-steps{margin-bottom:7px}.fa-drum-score{margin:8px 0 6px}.fa-drum-button{min-height:83px;padding:6px}.fa-drum-face{height:32px;width:54px}.fa-summer-feedback{min-height:1.8em}}
`;
