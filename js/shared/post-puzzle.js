// 顺时针四个方向分别是 1/2/4/8。旋转只改角度，保存的棋局不能改变纸片形状或固定格。
const NORTH = 1, EAST = 2, SOUTH = 4, WEST = 8;

function toward(from, to) {
  if (to === from + 1) return EAST;
  if (to === from - 1) return WEST;
  return to < from ? NORTH : SOUTH;
}

function rotated(mask, turns) {
  return ((mask << turns) | (mask >> (4 - turns))) & 15;
}

export function postPuzzle({ map }, replay = 0) {
  const { route, cols, seals, fixed = [], pair = [], easy } = map;
  const start = route[0], end = route.at(-1);
  const stamps = Array.from({ length: seals }, (_, i) => route[Math.round((i + 1) * (route.length - 1) / (seals + 1))]);
  const tiles = Array.from({ length: cols * 3 }, (_, index) => {
    const step = route.indexOf(index);
    const entrance = step > 0 ? toward(index, route[step - 1]) : WEST;
    const exit = step < route.length - 1 ? toward(index, route[step + 1]) : EAST;
    const mask = step >= 0 ? entrance | exit : (index + start) % 3 ? 3 : 5;
    const meadow = step < 0 && (easy || (index * 7 + start) % 3 === 0);
    return { index, mask, meadow, locked: meadow || fixed.includes(index), stamp: stamps.includes(index), linked: pair.includes(index) };
  });
  const initial = tiles.map(({ locked, index, mask }) => {
    if (locked) return 0;
    if (easy && !replay) return mask % 5 === 0 ? 0 : 3;
    return (index * 3 + Math.floor(index / cols) + 1 + route.length + replay) % 4;
  });
  if (pair.length) initial[pair[1]] = (4 - initial[pair[0]]) % 4;
  const board = { tiles, start, end, cols, stamps, pair, route, initial: initial.join('') };
  if (tracePostRoute(board, board.initial).complete) {
    const index = route.find(i => !tiles[i].locked);
    board.initial = turnPostTile(board, board.initial, index);
  }
  return board;
}

export function turnPostTile(board, turns, index, hint = false) {
  if (!Number.isInteger(index) || !board.tiles[index] || board.tiles[index].locked) return turns;
  const digits = turns.split('');
  const next = hint ? 0 : (Number(digits[index]) + 1) % 4;
  digits[index] = next;
  if (board.tiles[index].linked) {
    const other = board.pair.find(i => i !== index);
    digits[other] = (4 - next) % 4;
  }
  return digits.join('');
}

// 从信封实际行走，只有穿过所有邮戳并从右边的指定出口送达才算成功。
export function tracePostRoute(board, turns) {
  const track = new Set();
  const masks = board.tiles.map(t => rotated(t.mask, Number(turns[t.index])));
  let index = board.start, incoming = WEST, delivered = false;
  while (board.tiles[index] && !track.has(index) && !board.tiles[index].meadow) {
    if (!(masks[index] & incoming)) break;
    track.add(index);
    const outgoing = masks[index] ^ incoming;
    if (index === board.end && outgoing === EAST) { delivered = true; break; }
    if (outgoing === WEST && index % board.cols === 0) break;
    if (outgoing === EAST && (index + 1) % board.cols === 0) break;
    index += outgoing === NORTH ? -board.cols : outgoing === SOUTH ? board.cols : outgoing === EAST ? 1 : -1;
    incoming = rotated(outgoing, 2);
  }
  const stamps = board.stamps.filter(i => track.has(i)).length;
  const complete = delivered && stamps === board.stamps.length;
  const hint = complete ? undefined : board.route.find(i => masks[i] !== board.tiles[i].mask);
  return { masks, track, stamps, delivered, complete, hint };
}

export function validPostTurns(board, turns) {
  if (typeof turns !== 'string' || turns.length !== board.tiles.length || /[^0-3]/.test(turns)) return false;
  if (board.tiles.some(t => t.locked && turns[t.index] !== '0')) return false;
  const [first, second] = board.pair;
  if (first !== undefined && (Number(turns[first]) + Number(turns[second])) % 4 !== 0) return false;
  return !tracePostRoute(board, turns).complete;
}
