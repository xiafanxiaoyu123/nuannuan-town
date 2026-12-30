import { selectFieldTarget } from '../shared/farming.js';
import { S } from '../core/state.js';

const ACTION = {
  ready: { rank: 0, text: '去采收', verb: '采收' },
  water: { rank: 1, text: '去浇水', verb: '浇水 · ' },
  empty: { rank: 2, text: '去种植', verb: '种植' },
  growing: { rank: 4, text: '查看长势', verb: '查看' },
};

function destination(position, where) {
  return { x: position.x, z: position.z, zone: 'home', where, manual: true, reach: .95 };
}

// 材料按钮和手账箭头选择相同的田。跟随箭头只显示位置，选种或打开装修须主动点按钮。
export function lunchRoute(game, item, farm) {
  const world = game.homesteadWorld;
  const target = world?.getIngredientTarget?.(item.id);
  if (!target) return null;
  const action = ACTION[target.status];
  if (action && target.position) {
    const loc = destination(target.position, action.verb + item.name);
    const selected = target.fruit ? S.sapling : S.seed;
    if (target.status === 'empty' && selected !== item.id) loc.arrive = '先选' + item.name + (target.fruit ? '树苗' : '种子');
    return { rank: action.rank, text: action.text, loc, run: () => world.visitFarm({ cropId: item.id }) };
  }
  if (target.status === 'occupied' && !target.fruit) {
    const from = game.town.zone === 'home' ? game.town.pos : null;
    const crop = selectFieldTarget(world.getFieldTargets(), { action: 'harvest', fruit: false, from });
    if (crop) {
      const text = '先收' + crop.name;
      return { rank: 2, text, loc: destination(crop.position, text), run: () => world.visitFarm({ target: crop }) };
    }
  }
  if (!['missing', 'occupied'].includes(target.status)) return null;
  const name = target.fruit ? '果树田' : '田地';
  const loc = { ...farm, where: '准备' + name, manual: true, arrive: '打开装修，摆放' + name, arriveBtn: '装修' };
  return { rank: 3, text: '摆' + name, loc, run: () => world.buildFurniture(target.fruit ? 'bigplot' : 'plot', 'home') };
}

export function lunchLocation(game, needs, farm) {
  let best;
  for (const item of needs) {
    if (!item.missing) continue;
    const route = lunchRoute(game, item, farm);
    if (route && (!best || route.rank < best.rank)) best = route;
    if (best?.rank === 0) break;
  }
  return best?.loc;
}
