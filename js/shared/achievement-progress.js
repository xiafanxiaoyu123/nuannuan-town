// 邮戳、贴纸、橱窗等以已保存的结果计数，重看作品、重放音乐均不增加进度。
import { ACHS } from './progression.js';
import { SHOPS } from './shops.js';
import { completedShifts } from './shift-progress.js';
import { POST_LETTERS } from './post-routes.js';
import { WEEK_CARDS } from './quest-slices.js';
import { streetProgress } from './resident-corners.js';
import { jumpCardIds } from './shroom-routes.js';

const shops = Object.keys(SHOPS);
const replies = POST_LETTERS.flatMap(chapter => chapter.replies);
const sent = (state,reply) => Number.isSafeInteger(state.live?.postOffice?.records?.[reply.id]?.day);
const metrics = {
  shops_played: state => shops.filter(id => completedShifts(state, id) > 0).length,
  shops_star3: state => shops.filter(id => state.stats?.['star3_'+id]).length,
  furthest_stage: state => Math.max(0,...shops.map(id => state.shops?.[id]?.stage || 0)),
  post_sent: state => replies.filter(r=>sent(state,r)).length,
  post_chapters: state => POST_LETTERS.filter(chapter => chapter.replies.some(r=>sent(state,r))).length,
  windows_built: state => streetProgress(state).finished,
  band_echo: state => state.live?.bandstand?.echo || 0,
  band_scores: state => state.live?.bandstand?.scores?.filter(Boolean).length || 0,
  weeks_framed: state => WEEK_CARDS.filter(card => state.live?.questLife?.daily?.album?.includes(card.art)).length,
  recipes_made: state => Object.values(state.homestead?.history || {}).filter(n=>n>0).length,
  jump_cards: state => jumpCardIds(state).length,
};

export function recordedProgress(key, state) {
  return Object.hasOwn(metrics,key) ? metrics[key](state) : state.stats?.[key] || 0;
}

export function wornAchievement(state) {
  const id = state.settings?.townMedal;
  return id && state.ach?.[id] === 2 ? ACHS.find(a=>a.id===id) : null;
}

export function medalArchiveError(state) {
  const id = state?.settings?.townMedal;
  if (id === undefined || id === '') return '';
  if (typeof id !== 'string' || !wornAchievement(state)) return '请选择已领取的成就奖章';
  return '';
}
