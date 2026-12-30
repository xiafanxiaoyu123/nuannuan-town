// 搭配赛试搭只看本地衣橱。店内建议放在独立假设里算，不能进入本次参赛评分。
import { CLOTH, CLOTHES, STYLES } from './clothing.js';
import {
  contestScoreSheet, contestBalance, contestCondition, contestDimensions, contestRestriction,
  contestResidentRequests, scoreStyleContest,
} from './style-contest.js';

function replacement(sheet, item, jury, rule) {
  const look = { ...sheet.outfit, [item.cat]: item.id };
  const { score, setBonus } = contestScoreSheet(jury, look);
  return {
    item, score, delta: score.pts - sheet.score.pts, setDelta: setBonus - sheet.setBonus,
    challenge: rule.check(look), outfit: look,
  };
}

export function contestFitting(state, preview = state.outfit) {
  const sheet = contestScoreSheet(state, preview);
  const owned = new Set(state.owned), rule = contestRestriction(state);
  // 只替换已校验整身中的一个部位。评估假设不复制整份存档，也不向衣橱写入试穿物件。
  const jury = { ...sheet.theme, momoCloak: state.momoCloak };
  const choices = [], store = [];
  for (const item of CLOTHES) {
    if (sheet.outfit[item.cat] === item.id) continue;
    if (owned.has(item.id)) {
      choices.push(replacement(sheet, item, jury, rule));
      continue;
    }
    if (item.only || !item.price || !sheet.next) continue;
    const row = replacement(sheet, item, jury, rule);
    if (row.delta > 0) store.push(row);
  }
  choices.sort((a, b) => b.delta - a.delta || Number(b.challenge) - Number(a.challenge) || a.item.price - b.item.price);
  const best = choices.find(c => c.delta > 0);
  const canAdvance = sheet.next && best?.delta >= sheet.next.need;
  const advance = store.filter(c => c.delta >= sheet.next.need).sort((a, b) => a.item.price - b.item.price || b.delta - a.delta);
  const idea = canAdvance || !sheet.next ? null : advance[0] || store.sort((a, b) => b.delta - a.delta || a.item.price - b.item.price)[0];
  const challenge = !rule.check(sheet.outfit) && choices.find(c => c.challenge);
  return { ...sheet, choices, best, idea, challenge };
}

export function contestChecks(state, preview = state.outfit) {
  const sheet = contestScoreSheet(state, preview);
  const { outfit, slots, theme } = sheet;
  const balance = contestBalance(outfit);
  const brief = contestCondition(state);
  const dims = contestDimensions(state, outfit);
  const price = slots.reduce((n, slot) => n + (slot.item?.price || 0), 0);
  const conditions = brief.conditions.map(c => {
    if (c.id === 'balance') return { ...c, ok: balance.equal, hint: balance.line };
    if (c.id === 'budget') return { ...c, ok: price <= brief.budgetCap, hint: `整身标价 ${price} / ${brief.budgetCap} 噗灵` };
    const dim = dims.dimensions.find(row => row.id === c.id);
    return { ...c, ok: dim.value >= dim.max * .6, hint: dim.hint };
  });
  const wishes = contestResidentRequests(state);
  const worn = slots.filter(slot => slot.points).map(slot => slot.item);
  const requests = wishes.requests.map(entry => {
    const wants = WISHES[theme.id][entry.npc];
    const tasks = wants.map(want => ({
      name: STYLES[want]?.name || slots.find(slot => slot.cat === want)?.name,
      met: worn.some(item => item.style === want || item.cat === want),
    }));
    const missing = tasks.filter(task => !task.met);
    const summary = tasks.map(task => `${task.name}${task.met ? ' ✓' : ''}`).join(' · ');
    const reply = missing.length ? `还想看看${missing.map(task => task.name).join('和')}，可以试着换一件。`
      : `喜欢你选的${CLOTH[outfit.dress]?.name || '衣裙'}，这身正合我的心意。`;
    return { ...entry, summary, reply, met: !missing.length };
  });
  return { ...brief, conditions, dims, price, requests, requestNote: wishes.note };
}

// 每位居民给出的细节偏好只用于对话，服饰正式分与奖金独立。
const WISHES = {
  tea: { nuo: ['sweet', 'acc'], xu: ['elegant', 'dress'] },
  forest: { he: ['fresh', 'shoes'], qi: ['fresh', 'back'] },
  gala: { xu: ['elegant', 'back'], man: ['elegant', 'sweet'] },
  harbor: { shi: ['cool', 'shoes'], nuo: ['cool', 'fresh'] },
  bakery: { man: ['sweet', 'dress'], he: ['sweet', 'fresh'] },
};

export const CONTEST_BEAT = Object.freeze({ durationMs: 1900, hitWindowMs: 460 });

// 同一拍只结算一次。偏移、完美区和倍率由原走台规则定义，掌声与正式分单独展示。
export function contestPerformance(state, preview, beats) {
  const skills = Object.values(scoreStyleContest.runwaySkills);
  const hits = skills.flatMap(({ id }, index) => {
    const ms = beats[index];
    return Number.isFinite(ms) && Math.abs(ms) <= CONTEST_BEAT.hitWindowMs ? [{ skillId: id, timingOffsetMs: ms }] : [];
  });
  const score = scoreStyleContest(state, preview, { skills: hits });
  const { perfectCount, bonusScore, castCount } = score.runwaySkillBonus;
  return { pts: score.pts, rank: score.rank, applause: bonusScore, perfect: perfectCount, hits: castCount };
}
