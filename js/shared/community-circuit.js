// 开关会连动身边的四格。花园用直邻，海边沿菱形灯绳连到斜邻，边缘不穿墙。
// 每个开关按两次会复原，从全亮倒推所有可达盘面，就能给走错任意步的玩家最短提示。
export const ALL_LIT = 0b111111111;
const cells = Array.from({ length: 9 }, (_, i) => i);

function circuits(diagonal) {
  const affected = cells.map(i => cells.filter(j => {
    const x = Math.abs(i % 3 - j % 3), y = Math.abs(Math.floor(i / 3) - Math.floor(j / 3));
    return diagonal ? x === y && x <= 1 : x + y <= 1;
  }));
  const switches = affected.map(group => group.reduce((mask, i) => mask | (1 << i), 0));
  const queue = [ALL_LIT], guide = new Map([[ALL_LIT, { left: 0, next: -1 }]]);
  for (const state of queue) {
    for (const i of cells) {
      const before = state ^ switches[i];
      if (guide.has(before)) continue;
      guide.set(before, { left: guide.get(state).left + 1, next: i });
      queue.push(before);
    }
  }
  return { switches, affected, guide };
}

const garden = circuits(false), shore = circuits(true);
const layout = id => id === 'shore' ? shore : garden;

export function makeCircuit(id, day, round = 0) {
  // 第一局保证三到四步可解。重玩换一道更长的题，始终可以撤回或重新开始。
  const { guide } = layout(id);
  const distance = round ? 4 + round % 3 : 3 + day % 2;
  const choices = [...guide.keys()].filter(state => guide.get(state).left === distance);
  const index = (day * 37 + round * 19 + (id === 'shore' ? 17 : 0)) % choices.length;
  const initial = choices[index];
  return { id, day, round, initial, state: initial, steps: [], hints: 0, distance };
}

export const circuitHint = game => layout(game.id).guide.get(game.state);
export const circuitGroup = (game, index) => layout(game.id).affected[index];

export function tapCircuit(game, index) {
  if (!Number.isInteger(index) || index < 0 || index > 8 || game.state === ALL_LIT) return;
  game.state ^= layout(game.id).switches[index];
  game.steps.push(index);
}

export function undoCircuit(game) {
  const i = game.steps.pop();
  if (i !== undefined) game.state ^= layout(game.id).switches[i];
}

export function circuitSolved(game, id, day) {
  if (!game || game.id !== id || game.day !== day || !Array.isArray(game.steps) || !game.steps.length
    || !Number.isSafeInteger(game.round) || game.round < 0 || game.state !== ALL_LIT) return false;
  const copy = makeCircuit(id, day, game.round);
  for (const i of game.steps) tapCircuit(copy, i);
  return copy.steps.length === game.steps.length && copy.state === ALL_LIT;
}
