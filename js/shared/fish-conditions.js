import { MINER_SPECIES, MINER_SPOTS } from './fish-miner.js';
import { FESTIVALS } from './festival-calendar.js';
import { mdText } from './calendar.js';

export const WATER_LAYERS = { shallow: '浅水层', mid: '中水层', deep: '深水层' };
const MOVEMENT = {
  cruise: ['平稳游动', '看清游向，瞄准它前方一点。'],
  glide: ['缓缓滑行', '个头大，留足拉回的时间。'],
  wave: ['起伏游动', '顺着起伏瞄准，留意转弯。'],
  puff: ['鼓起肚子', '留意它鼓肚子，等空隙下钩。'],
  dart: ['短促冲刺', '等它冲刺后再瞄准前方。'],
};

// 这是下一次找鱼的参考。实际鱼讯没有记录上次选择的钓点，不能倒推那一竿的地点。
export function fishConditions(it, activeFestival) {
  const spec = MINER_SPECIES[it.fest ? 'sakura' : it.id];
  const spot = MINER_SPOTS.find(row => row.bonusFish.includes(it.id));
  const festival = FESTIVALS.find(row => row.id === it.fest);
  const season = festival ? `镇历 ${mdText(festival.from)}至${mdText(festival.to)} · ${festival.name}` : null;
  const where = WATER_LAYERS[spec?.layer] || '钓场';
  const clue = festival ? (activeFestival === festival.id ? '正在过节' : '等到节期') + `，两处钓点都看${where}。` : '';
  const target = spot ? `${spot.name} · ${where}` : `悠然钓场 · ${where}`;
  const [motion, tip] = MOVEMENT[spec?.move] || ['游动', ''];
  return {
    where, motion, tip, festival: festival?.name,
    short: festival?.name || where,
    lead: season || target,
    note: [clue, tip].filter(Boolean).join(''),
    depths: Object.entries(WATER_LAYERS).map(([id, name]) => ({ id, name, target: id === spec?.layer })),
  };
}
