// 顾问里只预演位置。进装修后根据同一批实物重验，整组写入现有撤销栈，复制仅取仓库现货。
import { S, bus, save, visitLocked } from '../../core/state.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { decorGroupClone } from '../decor-slices.js';

const fail = error => ({ ok: false, error });
export function previewGroup(decor, entries, { dx, dz }, operation) {
  if (visitLocked() || !decor || decor.town.zone !== decor.cfg.key || decor.town.decor !== decor) return fail('回到自己的家园再移动小景');
  if (decor.cfg.freeBuild && !S.buildQuest?.rewarded) return fail('先完成首航');
  if (!Number.isInteger(dx) || !Number.isInteger(dz) || !['move', 'copy'].includes(operation)) return fail('请先选好落点');
  if (!dx && !dz) return fail('点平面图，或用箭头挪一格');
  const source = S[decor.pk], set = new Set(entries);
  if (!set.size || source.filter(e => set.has(e)).length !== entries.length) return fail('家具已变化，重新选择小景');
  const targets = decorGroupClone(entries, dx, dz);
  const moved = new Map(entries.map((entry, i) => [entry, targets[i]]));
  const placed = operation === 'move' ? source.map(e => moved.get(e) || e) : [...source, ...targets];
  const floor = S[decor.fk], walls = decor.cfg.key === 'house' ? S.wallsIn || [] : [];
  const result = decor.validateLayout({ version: 1, zone: decor.cfg.key, placed, floor, walls });
  if (!result.ok) return result;
  return { ok: true, placed, floor, walls, targets };
}

export function applyGroup(decor, entries, offset, operation) {
  if (!decor.active || decor.pendingMove || decor.stroke || decor.furnitureDrag?.active) return fail('请先放下手中的摆件');
  const next = previewGroup(decor, entries, offset, operation);
  if (!next.ok) return next;
  const before = decor.snapshot(), copying = operation === 'copy';
  const placements = copying ? next.targets.map(e => ({ id: e.id, e: { ...e }, zone: decor.cfg.key })) : [];
  if (!LOCAL_PLAY && copying) for (const e of next.targets) S.decor[e.id]--;
  decor.rebuildObjects(next.placed, next.floor, next.walls);
  decor.recordEdit(before, copying ? '复制小景' : '移动小景', {
    placements, stats: copying ? { placed: placements.length } : {},
  });
  save(); bus.emit('decorChanged');
  return { ok: true };
}
