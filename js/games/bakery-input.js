// 麦香面包房 · 点和拖的店铺配置：哪些物件可点、哪些可拖、松手落在哪、拖动时显示什么。
// 指针翻译本身在 touch-stations.js，结果交给 bakery.tapStation / bakery.dropStation 按规则处理。
import { h } from '../core/util.js';
import { breadIco } from '../live/props.js';
import { pickAt, attachTouchPointer } from './touch-stations.js';

const DRAGGABLE = new Set(['basin', 'board', 'bread', 'knife', 'glaze', 'filler', 'mist']);
const TOOL_ICON = { knife: '🔪', filler: '🥛', mist: '💧' };

export function bakeryPickTargets(bakery) {
  const list = [...bakery.stationPicks];
  for (const om of bakery.ovenMeshes) list.push(om.g);
  if (bakery.displayRoot) list.push(...bakery.displayRoot.children);
  bakery.customers.forEach((c) => { if (c?.state === 'wait' && c.ch?.root) list.push(c.ch.root); });
  if (bakery.partnerCh?.root) list.push(bakery.partnerCh.root);
  return list;
}

// 松手处：先看屏幕上的顾客气泡、烤炉圆环、预订单，再看 3D 物件
function dropTargetAt(bakery, x, y) {
  const el = document.elementFromPoint(x, y)?.closest?.('[data-bake-cust],[data-bake-oven],[data-bake-preorder]');
  if (el?.dataset.bakeCust != null) return { kind: 'customer', index: Number(el.dataset.bakeCust) };
  if (el?.dataset.bakeOven != null) return { kind: 'oven', index: Number(el.dataset.bakeOven) };
  if (el?.dataset.bakePreorder != null) return { kind: 'preorder', index: 0 };
  return pickAt(bakery, x, y, bakeryPickTargets(bakery));
}

function ghostContent(bakery, pick) {
  if (pick.kind === 'basin') return bakery.menu[pick.index] ? h('img', { src: breadIco(bakery.menu[pick.index].id, 'raw'), alt: '' }) : null;
  if (pick.kind === 'board') return bakery.board[pick.index] ? h('img', { src: breadIco(bakery.board[pick.index].b.id, 'raw'), alt: '' }) : null;
  if (pick.kind === 'bread') return bakery.display[pick.index] ? h('img', { src: breadIco(bakery.display[pick.index].id), alt: '' }) : null;
  if (pick.kind === 'glaze') return h('i', { class: 'dot', style: { '--c': bakery.glazeFlavors[pick.index]?.color } });
  return h('span', {}, TOOL_ICON[pick.kind] || '');
}

export function attachBakeryPointer(bakery) {
  attachTouchPointer(bakery, {
    targets: () => bakeryPickTargets(bakery),
    draggable: DRAGGABLE,
    dropAt: (x, y) => dropTargetAt(bakery, x, y),
    ghost: (pick) => ghostContent(bakery, pick),
  });
}
