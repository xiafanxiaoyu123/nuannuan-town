// ——— 弹弹蘑菇：季节路线、落地时机与跳跳卡 ———
export const SHROOM_ROUTES = Object.freeze([
  Object.freeze({ id: 'shade', name: '树荫软路线', seasons: Object.freeze(['spring', 'summer']), window: Object.freeze([0.34, 0.6]), landing: '长椅旁的软土', tip: '早一点松手，落在长椅旁的软土上。' }),
  Object.freeze({ id: 'flower', name: '花丛高路线', seasons: Object.freeze(['spring', 'autumn']), window: Object.freeze([0.5, 0.74]), landing: '花丛中央', tip: '等身体抬到最高再松手，落进花丛。' }),
  Object.freeze({ id: 'lamp', name: '路灯远路线', seasons: Object.freeze(['autumn', 'winter']), window: Object.freeze([0.62, 0.88]), landing: '路灯下的石板', tip: '晚半拍，能落到最远的那块石板。' }),
  Object.freeze({ id: 'snow', name: '雪堆缓路线', seasons: Object.freeze(['winter']), window: Object.freeze([0.3, 0.56]), landing: '背风的雪堆', tip: '风大，早一点落比较稳。' }),
]);
export const SHROOM_SEASON_NAMES = Object.freeze({ spring: '春', summer: '夏', autumn: '秋', winter: '冬' });

export function jumpCardIds(state) {
  const cards = state?.funBook?.shroom?.cards;
  if (!Array.isArray(cards)) return [];
  return [...new Set(cards.filter(id => SHROOM_ROUTES.some(route => route.id === id)))];
}
