// 以收布时同一份 16×12 多数色取样为准。落在目标外的余色也计入匹配度。
import { FIELD, THUMB, PATTERN_TOOLS, compressThumb, paintBlob, patternGoal, patternScore, roleAllows } from './dye.js';
import { recordPaintCoverage } from './dye-workshop-mech.js';

const weaveSite = ({ x, z, index }, owner = 0) => ({
  bx: x, bz: z, index, owner,
  x: (x + 0.5) * FIELD.cols / THUMB.cols,
  z: (z + 0.5) * FIELD.rows / THUMB.rows,
});

// 补齐底稿后继续在同一幅作品上改织。后续配色仅记录合作表现，不发额外奖、不重置用时。
const WEAVES = [
  ['双瓣', x => x >= THUMB.cols / 2],
  ['千鸟格', (x, z) => (x + z) % 2],
  ['朝霞', (_, z) => z >= THUMB.rows / 2],
  ['斜纹', (x, z) => (x + THUMB.rows - z) % 4 < 2],
  ['缎带', x => x % 2],
  ['风车', (x, z) => (x < THUMB.cols / 2) !== (z < THUMB.rows / 2)],
];

export function nextWeave(sample, cleared = 0, seed = 0) {
  if (sample.score.missed) return { name: '补底图', cleared, sites: sample.sites, sides: [sample.sites, sample.sites] };
  const count = WEAVES.length, cells = sample.score.perCell;
  for (let i = cleared; i <= cleared + count; i++) {
    const [name, owns] = WEAVES[(i + (seed >>> 0)) % count];
    const flip = Math.floor(i / count) % 2;
    const sites = [];
    for (const cell of cells) {
      const owner = Boolean(owns(cell.x, cell.z)) === Boolean(flip) ? 1 : 2;
      if (Number(sample.thumb[cell.index]) !== owner) sites.push(weaveSite(cell, owner));
    }
    if (sites.length) return { name, cleared: i, sites, sides: [sites.filter(s => s.owner === 1), sites.filter(s => s.owner === 2)] };
  }
  return { name: '合绣', cleared, sites: [], sides: [[], []] };
}

// 满分后在创作副本上试色。原布保持不动，只有绣完一整幅才替换副本的花色。
export class WeaveSwatch {
  constructor(sample, seed) {
    this.thumb = sample.thumb;
    this.score = sample.score;
    this.seed = seed;
    this.index = this.rounds = 0;
    this.done = null;
    this.readyAt = new Map();
    this.toggle();
  }

  toggle() {
    this.held = false;
    if (this.target) {
      this.paused = !this.paused;
      return;
    }
    this.paused = false;
    const target = nextWeave(this, this.index, this.seed);
    // 若整幅红格恰与原件重合，翻转两色，防止只靠居民就能绣完。
    this.target = target.sides[0].length ? target : nextWeave(this, target.cleared + WEAVES.length, this.seed);
  }

  step(players, time) {
    if (!this.target || this.paused) return;
    for (const p of players) {
      if (p.i === 1 && !this.held) continue;
      if (p.task || p.air || p.ride != null || p.stunUntil > time || this.readyAt.get(p.i) > time) continue;
      const site = nearestStitch(this.target.sides[p.i === 1 ? 0 : 1], p);
      if (!site || Math.hypot(site.x - p.x, site.z - p.z) > 3.1) continue;
      this.readyAt.set(p.i, time + .32);
      this.thumb = this.thumb.slice(0, site.index) + site.owner + this.thumb.slice(site.index + 1);
      const { name, cleared, sites } = this.target;
      if (sites.length === 1) {
        this.done = { name, thumb: this.thumb };
        this.target = null;
        this.index = cleared + 1;
        this.rounds++;
        return;
      }
      this.target = nextWeave(this, cleared, this.seed);
    }
  }
}

export function stitchCounts(thumb, score) {
  const counts = {};
  for (const { index, filled } of score.perCell) {
    const i = thumb[index];
    if (filled) counts[i] = (counts[i] || 0) + 1;
  }
  return counts;
}

// 自由补色时，居民独立完成达标所需的格子，剩余轮廓留给玩家。只统计缩略图最终采到的颜色。
export function residentHandoff({ score, counts }, mine) {
  const helpers = score.hit - (counts[mine] || 0);
  return score.missed > 0 && patternGoal(score.ratio) && patternGoal(helpers * 100 / score.target);
}

export function sampleStitches(grid, pattern) {
  const thumb = compressThumb(grid);
  const score = patternScore(thumb, pattern);
  const counts = stitchCounts(thumb, score);
  const sites = score.missingCells.map(cell => weaveSite(cell));
  const overflow = score.extraCells.filter(cell => thumb[cell.index] === '1').map(cell => weaveSite(cell));
  const quota = Math.max(1, Math.ceil(score.target / 4));
  const balanced = patternGoal(score.ratio) && counts[1] >= quota && counts[2] >= quota;
  return { thumb, score, counts, sites, overflow, quota, balanced };
}

// 按压细笔时逐点补齐附近的缺色块。擦除只针对图案外的自己的颜色，保留同伴画过的细节。
function nearbyThread(sample, grid, p, erase, role) {
  const target = new Map(sample.score.perCell.map(cell => [cell.index, cell]));
  const angle = p.input.aim?.a ?? p.a;
  const dist = Math.min(4, p.input.aim?.d ?? 2);
  const ax = p.x + Math.cos(angle) * dist, az = p.z + Math.sin(angle) * dist;
  let best = null, min = Infinity;
  const x0 = Math.max(0, Math.floor(p.x - 5)), x1 = Math.min(FIELD.cols - 1, Math.ceil(p.x + 5));
  const z0 = Math.max(0, Math.floor(p.z - 5)), z1 = Math.min(FIELD.rows - 1, Math.ceil(p.z + 5));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const i = z * FIELD.cols + x;
    if (grid.own[i] !== (erase ? p.i : 0)) continue;
    if (Math.hypot(p.x - (x + .5), p.z - (z + .5)) > 5) continue;
    // 必须与 compressThumb 同用 floor 切分的 3/4 格交错行，反向映射取 ceil。
    const bx = Math.ceil((x + 1) * THUMB.cols / FIELD.cols) - 1;
    const bz = Math.ceil((z + 1) * THUMB.rows / FIELD.rows) - 1;
    const cell = target.get(bz * THUMB.cols + bx);
    if (erase ? !!cell : !cell || cell.filled || !roleAllows(role, x + .5)) continue;
    const d = (x + .5 - ax) ** 2 + (z + .5 - az) ** 2;
    if (d < min) { best = { i, x: x + .5, z: z + .5 }; min = d; }
  }
  return best;
}

export function mendStitch(sample, match, p, mode, role) {
  const { grid } = match;
  const erase = mode === 'eraser', tool = PATTERN_TOOLS[mode];
  if ((!erase && mode !== 'brush') || !roleAllows(role, p.x) || p.cooldown > 0 || p.ink < tool.ink) return null;
  const point = nearbyThread(sample, grid, p, erase, role);
  if (!point) return { miss: true };
  const changed = paintBlob(grid, point.x, point.z, .5, erase ? 0 : p.i);
  if (!changed) return null;
  p.ink -= tool.ink;
  p.idle = 0;
  p.cooldown = Math.max(0.04, p.cooldown + .09);
  if (!erase) recordPaintCoverage(match, p.i, changed, {});
  return { ...point, p: p.i, kind: erase ? 'erase' : 'fill', n: 1 };
}

export function nearestStitch(sites, p, role = 'free', reserved = null) {
  let nearest = null, distance = Infinity;
  for (const site of sites) {
    if (site.index === reserved) continue;
    if (role === 'left' && site.x > FIELD.cols / 2) continue;
    if (role === 'right' && site.x < FIELD.cols / 2) continue;
    const d = (site.x - p.x) ** 2 + (site.z - p.z) ** 2;
    if (d < distance) { distance = d; nearest = site; }
  }
  return nearest;
}

// 只瞄准格内尚未上色的布面。染到半格时很容易反复覆盖中心，实际格数却不再增加。
export function stitchAim(grid, site) {
  if (!site) return null;
  const x0 = Math.floor(site.bx * FIELD.cols / THUMB.cols), x1 = Math.floor((site.bx + 1) * FIELD.cols / THUMB.cols);
  const z0 = Math.floor(site.bz * FIELD.rows / THUMB.rows), z1 = Math.floor((site.bz + 1) * FIELD.rows / THUMB.rows);
  let aim = null, distance = Infinity;
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const here = grid.own[z * FIELD.cols + x];
    if (site.owner ? here === site.owner : here) continue;
    const d = (x + 0.5 - site.x) ** 2 + (z + 0.5 - site.z) ** 2;
    if (d < distance) { distance = d; aim = { x: x + 0.5, z: z + 0.5 }; }
  }
  return aim;
}

// 双人短笔触仍经过比赛的移动、射程、墨水与冷却判定。摇杆只决定移动，靠近缺色时才自动落笔。
export function duetStroke(grid, p, sites, controls, reserved) {
  const { mx, mz, dab } = controls;
  const site = nearestStitch(sites, p, 'free', reserved);
  const close = site && Math.hypot(site.x - p.x, site.z - p.z) <= 3.1;
  const target = close && stitchAim(grid, site);
  const fire = Boolean(target && (dab || mx || mz));
  const a = fire ? Math.atan2(target.z - p.z, target.x - p.x) : (mx || mz) ? Math.atan2(mz, mx) : p.a;
  const d = fire ? Math.max(0.5, Math.min(3.4, Math.hypot(target.x - p.x, target.z - p.z))) : 0.5;
  return { target: fire ? site.index : null, input: { mx, mz, a, d, fire, tool: 'spray', sprint: false } };
}
