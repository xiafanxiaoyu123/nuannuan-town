// 观景台只用首航礼的四种建材。各阶段都是可单独保存、拆回或继续扩建的合法布局。
const STEPS = [
  { name: '码头石坪', hint: '留出两处平坦的上梯入口。', id: 'yard_foundation', size: [2, 2], cells: [[0, 7], [4, 7]] },
  { name: '落地立柱', hint: '四角立柱从地面托起上一层，柱间仍能通行。', id: 'yard_column', size: [1, 1], cells: [[0, 0], [5, 0], [0, 3], [5, 3]] },
  { name: '二层看台', hint: '六块楼板沿四邻格传力，台阶上方留空。', id: 'yard_slab', size: [2, 2], level: 1, cells: [[0, 0], [4, 0], [0, 2], [4, 2], [2, 0], [2, 2]] },
  { name: '双侧木梯', hint: '最高一级接到看台边沿，试着从石坪走上楼。', id: 'yard_stairs', size: [2, 3], rot: 2, cells: [[0, 4], [4, 4]] },
];

function rotate(x, z, w, d, turn) {
  switch (turn) {
    case 1: return [z, 6 - x - w];
    case 2: return [6 - x - w, 9 - z - d];
    case 3: return [9 - z - d, x];
    default: return [x, z];
  }
}

export function lookoutPlan({ x, z, turn = 0 }) {
  const steps = STEPS.map(step => {
    const parts = step.cells.map(([dx, dz]) => {
      const [rx, rz] = rotate(dx, dz, ...step.size, turn);
      return { id: step.id, gx: x + rx, gz: z + rz, rot: ((step.rot || 0) + turn) % 4, level: step.level || 0 };
    });
    return { name: step.name, hint: step.hint, id: step.id, parts };
  });
  const [px, pz] = rotate(1, 8, 0, 0, turn);
  return { x, z, turn, w: turn % 2 ? 9 : 6, d: turn % 2 ? 6 : 9, steps, approach: { x: x + px, z: z + pz } };
}

const key = part => [part.id, part.gx, part.gz, part.level || 0, part.rot || 0].join(',');

export function lookoutProgress(plan, placed) {
  const keys = new Set(placed.map(key));
  const steps = plan.steps.map(step => ({ ...step, missing: step.parts.filter(part => !keys.has(key(part))) }));
  const next = steps.findIndex(step => step.missing.length > 0);
  return { steps, next, active: steps[next], done: next < 0, built: steps.reduce((n, step) => n + step.parts.length - step.missing.length, 0) };
}

// 读回已经付过材料的石坪，旋转方向保留在原构件的 rot。单独一块地基不会被误认成施工记录。
export function resumeLookout(placed) {
  const keys = new Set(placed.map(key));
  for (const entry of placed) {
    if (entry.id !== 'yard_foundation') continue;
    const turn = entry.rot || 0;
    const [rx, rz] = rotate(0, 7, 2, 2, turn);
    const plan = lookoutPlan({ x: entry.gx - rx, z: entry.gz - rz, turn });
    if (!plan.steps[0].parts.every(part => keys.has(key(part)))) continue;
    if (!lookoutProgress(plan, placed).done) return plan;
  }
  return null;
}

// 给出离选区最近的空地。这里只做快速占地筛查，确认前必须再走完整的建筑与库存校验。
export function openBuildSite(placed, defs, lot, width, depth, near) {
  const { cols, rows } = lot;
  if (width > cols || depth > rows) return null;
  const stride = cols + 1;
  const coverage = new Int32Array(stride * (rows + 1));
  for (const e of placed) {
    const [w, d] = defs[e.id]?.size || [1, 1];
    const [sx, sz] = e.rot % 2 ? [d, w] : [w, d];
    for (let z = e.gz; z < e.gz + sz; z++) for (let x = e.gx; x < e.gx + sx; x++) coverage[(z + 1) * stride + x + 1] = 1;
  }
  // 积分图让满岛选址只扫描一次地图，不按家具件数反复试放模型。
  for (let z = 1; z <= rows; z++) for (let x = 1; x <= cols; x++) {
    const i = z * stride + x;
    coverage[i] += coverage[i - 1] + coverage[i - stride] - coverage[i - stride - 1];
  }
  let best = Infinity, site = null;
  for (let z = 0; z <= rows - depth; z++) for (let x = 0; x <= cols - width; x++) {
    const a = z * stride + x, b = a + depth * stride;
    if (coverage[b + width] - coverage[b] - coverage[a + width] + coverage[a]) continue;
    const distance = (x - near.x) ** 2 + (z - near.z) ** 2;
    if (distance < best) { best = distance; site = { x, z }; }
  }
  return site;
}
