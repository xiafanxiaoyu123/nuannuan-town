// 新玩法的物品交易先确认本机写入，成功后才允许界面演出/云同步。
import { S, bus, save, flushSave, checkAch } from './state.js';
import { performHomestead } from '../shared/homestead.js';
import { cafeSpecialAction } from '../shared/cafe-specials.js';
import { applyLifeDiscovery } from '../shared/life-discoveries.js';
import { afterRanchAction, chooseRanchWay, craftRanchGood, sitWithAnimal, markAnimal } from '../shared/ranch-life.js';
import { gameClockHour } from '../shared/life-session.js';
const FIELDS = ['homestead', 'cafeSpecials', 'lifeDiscoveries', 'coins', 'crops', 'npc', 'decor', 'owned', 'settings', 'savedAt'];
// 过法、手作、陪坐与个体纪念。写不进本机时和其他动作一样整笔撤回。
const RANCH_ACTIONS = {
  way: (state, a, now) => chooseRanchWay(state, a.way, now),
  craft: (state, a) => craftRanchGood(state, a.good),
  sit: (state, a, now) => sitWithAnimal(state, a.animalId, a.seconds, now),
  mark: (state, a, now) => { const mark = markAnimal(state, a.animalId, a.key, now); return { ok: !!mark, mark }; },
};
const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
function restoreRanch(source, prior) { if (source.live) { if (prior === undefined) delete source.live.ranch; else source.live.ranch = prior; } }
export function applyRanchAction(action, now = Date.now()) {
  if (!Object.hasOwn(RANCH_ACTIONS, action?.type)) return { ok: false, message: '这一步暂时无法完成' };
  const source = S, ranch = copy(source.live?.ranch), pantry = copy(source.homestead?.pantry);
  const result = RANCH_ACTIONS[action.type](source, action, now);
  if (!result.ok) return result;
  save();
  if (flushSave()) return result;
  restoreRanch(source, ranch); if (pantry) source.homestead.pantry = pantry;
  return { ok: false, message: '本机存档暂时没有写入成功，这次操作已撤回。' };
}
export function applyHomesteadAction(action, now = Date.now()) {
  if (!action?.type) return { ok: false, message: '操作参数无效' };
  if (Object.hasOwn(RANCH_ACTIONS, action.type)) return applyRanchAction(action, now);
  const source = S, before = Object.fromEntries(FIELDS.map(key => [key, { exists: Object.hasOwn(source, key), value: source[key] }]));
  const tea = action.type === 'teaFinish' && source.homestead?.tea ? JSON.parse(JSON.stringify(source.homestead.tea)) : null;
  const cooking = action.type === 'cookFinish' ? source.homestead?.cooking : null;
  const cared = action.type === 'pet' && action.manual === true ? source.homestead?.animals.find(a => a.id === action.animalId) : null;
  const ranchBefore = copy(source.live?.ranch), animalsBefore = action.type === 'collect' ? copy(source.homestead?.animals || []).filter(a => !action.animalId || a.id === action.animalId) : [];
  const beforeTeaCount = source.homestead?.teaCount || 0;
  const result = performHomestead(source, action, now);
  if (!result.ok) return result;
  afterRanchAction(source, action, result, animalsBefore, now);
  if (tea) {
    const memory = cafeSpecialAction(source, { type: 'host', tea, beforeTeaCount });
    if (!memory.ok) {
      for (const [key, prior] of Object.entries(before)) { if (prior.exists) source[key] = prior.value; else delete source[key]; }
      restoreRanch(source, ranchBefore);
      return memory;
    }
    if (memory.changed !== false) {
      result.cafeMemory = memory;
      if (memory.message) result.message = `${result.message || '招待完成'}\n${memory.message}`;
    }
  }
  // 只接真实完成事件；发现与菜品、招待、照料共用一笔本机保存。
  const event = tea ? { type: 'tea', keys: tea.keys, guests: tea.guests, ...(Object.hasOwn(tea, 'served') ? { served: tea.served } : {}) }
    : cooking ? { type: 'cook', recipe: cooking.recipe, quality: result.quality, manual: true, hour: Math.floor(gameClockHour(source.clock)) }
      : cared ? { type: 'animal_care', personality: cared.personality, manual: true, completed: true } : null;
  const discovery = event ? applyLifeDiscovery(source, event, now) : null;
  if (discovery && !discovery.ok) {
    for (const [key, prior] of Object.entries(before)) { if (prior.exists) source[key] = prior.value; else delete source[key]; }
    restoreRanch(source, ranchBefore);
    return discovery;
  }
  save();
  if (flushSave()) {
    if (discovery?.changed) { result.discovery = discovery; bus.emit('lifeDiscovery', discovery); }
    if (action.type === 'tutorial' || (action.type === 'woolTrade' && JSON.stringify(before.decor.value) !== JSON.stringify(source.decor))) bus.emit('decorChanged');
    if (action.type === 'woolTrade' && (before.owned.value?.length || 0) !== (source.owned?.length || 0)) { bus.emit('collection'); checkAch(); }
    if (action.type === 'gift' || action.type === 'teaFinish') { bus.emit('npcMet'); checkAch(); }
    return result;
  }
  for (const [key, prior] of Object.entries(before)) { if (prior.exists) source[key] = prior.value; else delete source[key]; }
  restoreRanch(source, ranchBefore);
  return { ok: false, message: '本机存档暂时没有写入成功，这次操作已撤回，食材和噗灵保留。请先完成装修或释放设备空间后再试。' };
}
