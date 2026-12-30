// 工作台按放置判定的格点画图。多层投影取可见层中较大的距离，结构错误始终优先显示。
import { h } from '../core/util.js';
import { DECO } from '../data.js';
import { buildCells, isBuildRoof, yardCellKey, yardLevel, MAX_BUILD_SPAN, MAX_YARD_LEVEL } from '../world/yard-building.js';
import { BUILD_LOT } from '../world/build-constants.js';

function supportCells(visible, result) {
  const cells = new Map();
  const unsupported = result.issues.find(issue => issue.material);
  for (const e of visible) {
    const roof = isBuildRoof(e.id);
    const distances = roof ? result.roofSupportMap : e.id === 'yard_slab' ? result.supportMap : null;
    const level = yardLevel(e);
    for (const [x, z] of buildCells(e, DECO)) {
      const distance = distances?.[yardCellKey(x, z, level)] ?? -1;
      const missing = distance < 0 && distances && unsupported?.highlight.level === level &&
        unsupported.material === (roof ? 'roof' : 'floor');
      const id = x + ',' + z;
      const old = cells.get(id);
      if (old && (old.missing || (!missing && old.distance >= distance))) continue;
      cells.set(id, { x, z, distance, level, missing });
    }
  }
  return cells;
}

function mapOrigin(rect, cells, issues, cols, rows) {
  const firstIssue = issues.find(issue => issue.highlight)?.highlight;
  const points = [...cells.values()];
  const worst = points.reduce((best, p) => !best || p.distance > best.distance ? p : best, null);
  const focus = firstIssue || worst;
  const start = (value, count, size, axis) => {
    const target = focus?.[axis];
    const outside = target != null && (target < value || target >= value + count);
    if (!outside) return Math.max(0, Math.min(value, size - count));
    const values = points.map(p => p[axis]).concat(target);
    const lo = Math.min(...values), hi = Math.max(...values);
    const center = hi - lo < count ? (lo + hi) / 2 : target;
    return Math.max(0, Math.min(Math.round(center - (count - 1) / 2), size - count));
  };
  return { x: start(rect.x0, cols, BUILD_LOT.cols, 'x'), z: start(rect.z0, rows, BUILD_LOT.rows, 'z') };
}

export function buildSupportMap(rect, visible, result) {
  const cells = supportCells(visible, result);
  const issues = new Map(result.issues.filter(i => i.highlight).map(i => [i.highlight.x + ',' + i.highlight.z, i.text]));
  const cols = Math.min(12, Math.max(8, rect.cols)), rows = Math.min(12, Math.max(5, rect.rows));
  const origin = mapOrigin(rect, cells, result.issues, cols, rows);
  const nodes = [];
  for (let i = 0; i < rows * cols; i++) {
    const x = origin.x + i % cols, z = origin.z + Math.floor(i / cols), id = x + ',' + z;
    const cell = cells.get(id), error = issues.get(id);
    const d = cell?.distance ?? -1, label = d >= 0 ? String(d) : '';
    const state = error || cell?.missing ? 'is-error' : d >= MAX_BUILD_SPAN ? 'is-limit' : cell ? 'is-filled' : '';
    const height = cell?.level === MAX_YARD_LEVEL ? '屋顶' : (cell?.level + 1) + 'F';
    const labelText = cell?.missing ? '没有支撑' : `支撑距离 ${d} 格`;
    const title = error || (label || cell?.missing ? `${height} · (${id}) ${labelText}` : id);
    nodes.push(h('i', { class: ('hs-bw-cell ' + state).trim(), 'data-bw-cell': id, title }, error || cell?.missing ? '' : label));
  }
  const description = `从 (${origin.x}, ${origin.z}) 看可见楼层。数字为该格最远支撑距离，0 为直接承重，${MAX_BUILD_SPAN} 已到上限。× 表示需要检查。`;
  return h('div', { class: 'hs-bw-support' },
    h('div', { class: 'hs-bw-grid', role: 'img', 'aria-label': description + result.line, style: { '--bw-cols': String(cols) } }, nodes),
    h('div', { class: 'hs-bw-caption' }, h('strong', {}, result.note),
      ...result.issues.slice(0, 3).map(i => h('p', { class: 'hs-bw-line' }, i.text)),
      h('p', { class: 'hs-bw-line hs-muted' }, description)));
}
