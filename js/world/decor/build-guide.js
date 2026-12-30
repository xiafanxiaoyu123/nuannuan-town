// 工坊批量操作与装修内分步搭建共用库存和结构检查。不借用玩家的布局槽，不在预览时改档。
import { S, bus, flushSave, spend, visitLocked } from '../../core/state.js';
import { LOCAL_PLAY } from '../../core/local-play-mode.js';
import { DECO } from '../../data.js';
import { BUILD_LOT } from '../build-constants.js';
import { blueprintEntries, buildMirror, yardFootprint } from '../yard-building.js';
import { lookoutPlan, lookoutProgress, openBuildSite, resumeLookout } from '../../shared/build-guide.js';

const fail = error => ({ ok: false, error });

function buildReady(decor) {
  return decor?.cfg?.freeBuild && decor.town.zone === 'build' && decor.town.decor === decor &&
    S.buildQuest?.rewarded === true && S.buildQuest?.stage === 3 && !visitLocked();
}

function stockFor(result) {
  const stock = { ...S.decor };
  if (LOCAL_PLAY) return stock;
  for (const [id, n] of Object.entries(result.supply)) stock[id] = Math.max(0, n - (result.need[id] || 0));
  return stock;
}

export function quoteBuildChange(decor, placed) {
  if (!buildReady(decor)) return fail('请先乘船到自己的海风工坊岛');
  const result = decor.validateLayout({ version: 1, zone: 'build', placed, floor: S.buildFloor }, false);
  if (!result.ok) return fail(result.error);
  let cost = 0;
  for (const need of result.missing) {
    const def = DECO[need.id];
    if (def.only || !Number.isSafeInteger(def.price) || def.price <= 0) return fail(`仓库还缺${def.name} ×${need.count}，需先从原途径获得`);
    cost += need.count * def.price;
  }
  if (S.coins - decor.pendingCost < cost) return fail(`缺少${result.missingCount}件建材，需要 ${cost} 噗灵，余额不足`);
  const key = JSON.stringify([decor.active, decor.pendingCost, S.buildPlaced, S.buildFloor, placed, result.missing, cost]);
  return { ok: true, source: S, key, placed, cost, stock: stockFor(result), missing: result.missing };
}

// 在装修中沿用延迟结算、整步撤销和库存差量；工作台独立操作则必须先持久化，失败后原物归还。
export function commitBuildChange(decor, quote, { label = '建造工作台', additions = [] } = {}) {
  if (!quote?.ok || quote.source !== S || !buildReady(decor)) return fail('建造状态已变，请重新查看');
  if (decor.furnitureDrag?.active || decor.stroke || decor.pendingMove) return fail('请先完成手里的移动或铺地');
  const live = quoteBuildChange(decor, quote.placed);
  if (!live.ok || live.key !== quote.key) return fail(live.error || '布局或库存已变，请重新核对材料');
  if (decor.active) {
    const before = decor.snapshot();
    S.decor = live.stock;
    decor.pendingCost += live.cost;
    decor.rebuildObjects(live.placed, S.buildFloor);
    const placements = additions.map(e => ({ id: e.id, zone: 'build', e: { ...e } }));
    decor.recordEdit(before, label, { cost: live.cost, deferredCost: live.cost,
      stats: additions.length ? { placed: additions.length } : {}, placements });
  } else {
    if (globalThis.__nuannuanDecorTransaction) return fail('请先完成正在进行的装修');
    const before = { decor: S.decor, buildPlaced: S.buildPlaced, coins: S.coins };
    if (live.cost && !spend(live.cost)) return fail('余额不足，请重新核对');
    S.decor = live.stock;
    S.buildPlaced = live.placed;
    if (!flushSave()) {
      Object.assign(S, before);
      if (live.cost) bus.emit('coins', S.coins, live.cost, 'decorRefund');
      return fail('保存未成功，原布局和材料已保留');
    }
    decor.rebuildObjects(live.placed, S.buildFloor);
  }
  bus.emit('decorChanged');
  return { ok: true, cost: live.cost };
}

// 框选用锚点；翻转边界还要包含最外一块的完整宽度。尺寸仅用于几何计算，不写入存档。
export function buildMirrorSelection(picked, rect, axis) {
  const coord = axis === 'x' ? 'x' : 'z';
  const far = Math.max(rect[coord + '1'], ...picked.map(e => yardFootprint(e, DECO)[coord + '1'] - 1));
  const origin = (rect[coord + '0'] + far) / 2;
  const sized = picked.map(e => ({ ...e, size: DECO[e.id].size }));
  return buildMirror(sized, { axis: coord, origin }).map((e, i) => {
    const corner = e.id === 'yard_roof_corner_inner' || e.id === 'yard_roof_corner_outer';
    const facing = coord === 'x' ? 4 : 6;
    const rot = (facing - (e.rot || 0) - Number(corner) + 4) % 4;
    return { ...picked[i], gx: e.gx, gz: e.gz, rot };
  });
}

// 先找能完整放下的空地，再进行结构验证。不能只留下能摆下的几块，更不能覆盖上一张蓝图。
export function blueprintSite(id, near) {
  const parts = blueprintEntries(id);
  if (!parts.length) return null;
  const width = Math.max(...parts.map(e => e.gx + DECO[e.id].size[e.rot % 2 ? 1 : 0]));
  const depth = Math.max(...parts.map(e => e.gz + DECO[e.id].size[e.rot % 2 ? 0 : 1]));
  const site = openBuildSite(S.buildPlaced, DECO, BUILD_LOT, width, depth, near);
  if (!site) return null;
  return { ...site, width, depth, parts: blueprintEntries(id, site) };
}

export function chooseLookout(near = { x: 4, z: 12 }, turn = 0, resume = false) {
  if (resume) {
    const previous = resumeLookout(S.buildPlaced);
    if (previous) return previous;
  }
  const dims = lookoutPlan({ x: 0, z: 0, turn });
  const site = openBuildSite(S.buildPlaced, DECO, BUILD_LOT, dims.w, dims.d, near);
  return site && lookoutPlan({ ...site, turn });
}

export function inspectLookout(decor, plan) {
  const progress = lookoutProgress(plan, S.buildPlaced);
  if (progress.done) return { ...progress, ok: true };
  const remaining = progress.steps.flatMap(step => step.missing);
  const full = decor.validateYard([...S.buildPlaced, ...remaining]);
  if (!full.ok) return { ...progress, ...fail(full.error) };
  const quote = quoteBuildChange(decor, [...S.buildPlaced, ...progress.active.missing]);
  return { ...progress, quote, ok: quote.ok, error: quote.error };
}
