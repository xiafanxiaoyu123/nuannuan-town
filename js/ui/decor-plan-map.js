// 俯视平面图按实际占地画地砖、家具、墙和屋顶。地图上选区与数字输入共用同一组边界。
import { DECO } from '../data.js';
import { isBuildEdge, isBuildRoof, yardFootprint, yardLevel } from '../world/yard-building.js';
import { partitionLength } from '../world/partitions.js';

function node(name, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

const tile = (x, z, w = 1, d = 1) => `M${x} ${z}h${w}v${d}h-${w}Z`;
const border = (x, z, rot, length = 2) => {
  const a = x + (rot === 3 ? 1 : 0), b = z + (rot === 2 ? 1 : 0);
  return `M${a} ${b}${rot % 2 ? 'v' : 'h'}${length}`;
};

export function decorPlanMap(plan, lot, { rect, onPick, label = '布置平面图' } = {}) {
  const w = lot.cols, d = lot.rows;
  const svg = node('svg', { viewBox: `-0.4 -0.4 ${w + .8} ${d + .8}`, role: 'img', 'aria-label': label,
    class: `decor-plan-map${onPick ? ' can-pick' : ''}`, preserveAspectRatio: 'xMidYMid meet' });
  svg.append(node('rect', { width: w, height: d, rx: .35, fill: '#e1efe6', stroke: '#7eaa99', 'stroke-width': .1 }));
  const paths = { grid: '', tiles: '', structure: '', goods: '', stairs: '', roof: '', wall: '', door: '' };
  for (let i = 1; i < w; i++) paths.grid += `M${i} 0v${d}`;
  for (let j = 1; j < d; j++) paths.grid += `M0 ${j}h${w}`;
  for (const key of Object.keys(plan.floor || {})) {
    const [x, z] = key.split(',').map(Number);
    paths.tiles += tile(x, z);
  }
  for (const e of plan.placed) {
    const f = yardFootprint(e, DECO);
    if (!f) continue;
    if (isBuildEdge(e.id)) {
      paths[e.id === 'yard_door' ? 'door' : 'wall'] += border(e.gx, e.gz, e.rot || 0);
      continue;
    }
    const kind = isBuildRoof(e.id) ? 'roof' : e.id === 'yard_stairs' ? 'stairs' : DECO[e.id].building ? 'structure' : 'goods';
    paths[kind] += tile(f.x0 + .07, f.z0 + .07, f.w - .14, f.d - .14);
  }
  for (const wall of plan.walls || []) paths[wall.kind === 'door' ? 'door' : 'wall'] += border(wall.gx, wall.gz, wall.axis === 'x' ? 0 : 1, partitionLength(wall));
  const paint = [
    ['tiles', '#c3d993'], ['grid', 'none', '#ffffff', .045], ['structure', '#bc9874', '#805938', .07],
    ['goods', '#548f84', '#31695e', .06], ['stairs', '#e2a653'], ['roof', '#de8b84', '#a96360', .08, .7],
    ['wall', 'none', '#654e41', .21], ['door', 'none', '#db9131', .24],
  ];
  for (const [kind, fill, stroke = 'none', thickness = 0, opacity = 1] of paint) {
    if (paths[kind]) svg.append(node('path', { d: paths[kind], fill, stroke, 'stroke-width': thickness, opacity }));
  }
  if (rect) svg.append(node('rect', { x: rect.x0, y: rect.z0, width: rect.cols, height: rect.rows,
    fill: '#fff1a0', 'fill-opacity': .42, stroke: '#97404b', 'stroke-width': .25, rx: .18 }));
  if (onPick) svg.addEventListener('click', event => {
    const matrix = svg.getScreenCTM();
    if (!matrix || !svg.isConnected) return;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    if (pt.x >= 0 && pt.y >= 0 && pt.x < w && pt.y < d) onPick(Math.floor(pt.x), Math.floor(pt.y));
  });
  return svg;
}

const itemKey = e => [e.id, e.gx, e.gz, e.rot || 0, yardLevel(e), e.swatch || 0].join(',');

export function layoutChangeSummary(before, plan) {
  const left = new Set(before.placed.map(itemKey));
  let additions = 0;
  for (const e of plan.placed) if (!left.delete(itemKey(e))) additions++;
  const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]).length;
  const floor = changed(before.floor, plan.floor);
  const walls = JSON.stringify(before.walls || []) !== JSON.stringify(plan.walls || []);
  const parts = [];
  if (left.size || additions) parts.push(`移开 ${left.size} 件，摆放 ${additions} 件`);
  if (floor) parts.push(`改铺或擦除 ${floor} 格地板`);
  if (walls) parts.push(`换成 ${plan.walls?.length || 0} 段隔断`);
  return parts.join(' · ') || '与当前布局相同';
}
