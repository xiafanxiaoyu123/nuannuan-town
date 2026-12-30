// 星级参考同曲标准谱。按较短的声部手打、另一侧由搭档接手估算一首完整演出。
// 12 分手缝、8 分搭档和 10 分长按尾是含连击和华彩的目标值，实际针分仍逐拍判定。
export function tailorStarTargets(chart, stage = 1, strictLanes = null) {
  const count = chart.length;
  const left = chart.filter(n => n.lane < 2).length;
  const manual = Math.min(left, count - left);
  const tails = chart.filter(n => n.dur > 0).length;
  const normal = manual * 12 + (count - manual) * 8 + tails * 10 + 20;
  const own = strictLanes ? chart.filter(n => !strictLanes.has(n.lane)).length : count;
  const reference = strictLanes ? Math.min(normal, own * 16 + tails * 12 + 20) : normal;
  const progress = Math.max(0, Math.min(1, (stage - 1) / 11));
  return [0.11 + progress * 0.33, 0.67 + progress * 0.19, 0.98 + progress * 0.02]
    .map(part => Math.max(1, Math.round(reference * part)));
}

// 同轨长按留一拍松手空隙，额外长针不占合奏和弦，也不改变原谱落点或关卡门槛。
export function arrangeTailorChart(chart, modifier, stepDur) {
  if (modifier === 'mirror') return chart.map(n => ({ ...n, lane: 3 - n.lane }));
  if (modifier !== 'long') return chart;
  const need = chart.filter(n => n.dur > 0).length;
  const next = Array(4).fill(Infinity);
  const candidates = [];
  for (let i = chart.length - 1; i >= 0; i--) {
    const n = chart[i];
    if (!n.dur && !n.duet && next[n.lane] - n.time > 2.5 * stepDur) candidates.push(i);
    next[n.lane] = n.time;
  }
  const add = Math.min(need, candidates.length);
  const picked = new Set();
  for (let i = 0; i < add; i++) picked.add(candidates[Math.floor((i + 0.5) * candidates.length / add)]);
  return chart.map((n, i) => picked.has(i) ? { ...n, dur: 2 * stepDur, durSteps: 2 } : n);
}

// 104 BPM 的伴奏每 64 个八分音符回到同一相位。取本局后段 8 个完整乐句，
// 略过首段末尾的留白。后续都用整数拍号定位，不累加浮点秒数，也不重启音轨。
export function* tailorReprise(chart, duration, stepDur) {
  const phraseSteps = 64, span = 8 * phraseSteps;
  const from = Math.round(duration / stepDur) - phraseSteps - span;
  const nextLane = [0, 2], pattern = [];
  for (const note of chart) {
    const side = Math.floor(note.lane / 2);
    nextLane[side] = note.lane ^ 1;
    const step = Math.round(note.time / stepDur) - from;
    if (step >= 0 && step < span) pattern.push({ step, side, dur: note.dur });
  }
  let index = chart.length;
  for (let start = 0; pattern.length; start += span) {
    for (const { step, side, dur } of pattern) {
      // 按实际左右手继续交替，含镜像。上轮末拍还有长按时，下一轮首拍落在另一列。
      const lane = nextLane[side];
      nextLane[side] ^= 1;
      const section = Math.floor(index / 8) % 4 === 1 ? 'chorus' : 'verse';
      const note = { time: duration + (start + step) * stepDur, lane, dur, section };
      if (index % 8 === 0) note.gold = true;
      index++;
      yield note;
    }
  }
}

// 声部长度并不对称，教学谱只有六颗右手纽扣。按所选声部计算合奏所需的手打量。
export function tailorHandGoal(chart, aiLanes, endless = false) {
  const count = chart.reduce((n, note) => n + (aiLanes?.has(note.lane) ? 0 : 1), 0);
  return Math.max(2, Math.ceil((endless ? Math.min(24, count) : count) * 2 / 3));
}

export function tailorAssistRate(hands, goal) {
  if (!(hands >= 2 && goal >= 2)) return 0;
  return Math.min(1, (hands - 1) / Math.max(1, goal - 1));
}
