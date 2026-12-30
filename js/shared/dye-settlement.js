// 纯存档变更：输入已验证的服务器终局，不触发渲染、网络或自动保存。
import { readDyeRoom } from './dye-room-protocol.js';
import { normalizeDyeState, CLOTH_LIMIT, FIELD, brawlStanding, grantDyeCollectionRewards } from './dye.js';

export function dyeContributed(state, player) {
  if (!player?.painted && !player?.guards) return false;
  // 本机守圈沿用个人达标线。联机终局按服务器核定的实际喷涂或驱散计。
  const patrol = state.mode === 'defense' && state.code === '000000' && state.id.startsWith('local_');
  return !patrol || player.coins > 0;
}

// 旧双人协议只有房主确认的最终面积。本地笔触即使后来被覆盖，也仍然算参与。
export function legacyBrawlContribution(player, scores) {
  if (player.painted > 0 || player.guards > 0) return true;
  const area = scores ? scores[player.i - 1] : player.painted === undefined ? player.area : 0;
  return Number.isSafeInteger(area) && area > 0 && area === player.area;
}

// 先淘汰最早的观摩样布。观摩记录不能挤掉玩家亲手做的作品。
function replaceIndex(list, observed) {
  let index = list.length - 1;
  while (index >= 0 && !list[index].observed) index--;
  if (index >= 0 || observed) return index;
  return list.length - 1;
}

// 达标印花可能同时存入一个改织副本。预览与实际入柜使用同一顺序，不改存档。
export function dyeReplacements(dye, slots = 1) {
  const list = dye.clothsList.slice();
  const affected = [];
  for (let i = 0; i < Math.min(2, slots); i++) {
    if (list.length >= CLOTH_LIMIT) {
      const [cloth] = list.splice(replaceIndex(list, false), 1);
      affected.push({ cloth, slot: i + 1 });
    }
    list.unshift({ observed: false });
  }
  return affected;
}

export function collectDyeCloth(dye, cloth) {
  const list = dye.clothsList;
  if (list.length >= CLOTH_LIMIT) {
    const index = replaceIndex(list, cloth.observed);
    if (index < 0) return false;
    list.splice(index, 1);
  }
  list.unshift(cloth);
  dye.cloths = list.length;
  return true;
}

export function settleDyeResult(input, snapshot, at, { bonus = 0 } = {}) {
  const state = readDyeRoom(snapshot), result = state.result;
  if (!result?.complete || state.phase !== 'over' || !Number.isSafeInteger(at) || at < 0) throw new Error('有效完整对局才可结算');
  const data = structuredClone(input), dye = normalizeDyeState(data.dye);
  const mine = result.players.find(p => p.i === state.you.i);
  if (dye.settledRounds.includes(result.round) || dye.clothsList.some(c => c.round === result.round)) return { data, applied: false, coins: 0, cloth: null };
  const supplyBonus = Number.isFinite(Number(bonus)) ? Math.max(0, Number(bonus)) : 0;
  const coins = mine.coins + Math.round(mine.coins * supplyBonus);
  data.dye = dye; data.stats ||= {};
  const add = (target, key, value) => {
    const next = (target[key] || 0) + value;
    if (!Number.isSafeInteger(next) || next < 0) throw new Error('染坊结算超出存档数值范围');
    target[key] = next;
  };
  add(data, 'coins', coins); add(data.stats, 'earned', coins);
  add(dye, 'plays', 1); add(dye, 'totalArea', mine.area);
  // plays 保留原始对局数。称号、任务和居民订单只累计亲自参与的对局，旧记录不回扣。
  const active = dyeContributed(state, mine);
  if (active) {
    add(data.stats, 'dye_active_plays', 1);
    add(data.stats, 'dye_plays', 1);
  }
  add(dye, 'cats', mine.cats); add(dye, 'messes', mine.messes); add(dye, 'stamps', mine.stamps);
  if (mine.rainbow) add(dye, 'rainbow', 1);
  dye.bestArea = Math.max(dye.bestArea, Math.round(mine.area / (FIELD.cols * FIELD.rows) * 100));
  // 旁观、独自练习和并列首位不改变连胜。已签发的奖金仍按原回执入账。
  const standing = active && state.mode === 'brawl' ? brawlStanding(result.players, mine) : null;
  const win = standing?.won && mine.win;
  if (win) { add(dye, 'wins', 1); add(dye, 'streak', 1); dye.bestStreak = Math.max(dye.bestStreak, dye.streak); }
  else if (standing?.lost) dye.streak = 0;
  add(data.stats, 'dye_area', mine.area);
  if (active && mine.cats) add(data.stats, 'dye_cats', mine.cats);
  if (win) add(data.stats, 'dye_wins', 1);
  if (state.mode === 'brawl') {
    if (mine.comeback) add(data.stats, 'dye_comebacks', 1);
    if (mine.clean) add(data.stats, 'dye_clean_rounds', 1);
  }
  if(state.mode==='teams') {add(data.stats,'dye_teams_plays',1);if(mine.win)add(data.stats,'dye_teams_wins',1);}
  if(state.mode==='defense') {
    add(data.stats,'dye_defense_plays',1);add(data.stats,'dye_spirits',mine.guards||0);
    if(mine.win){add(data.stats,'dye_defense_wins',1);add(data.stats,'dye_defense_streak',1);}
    else if((data.stats.dye_defense_streak||0)<3)data.stats.dye_defense_streak=0;
  }
  if (active && state.mode === 'pattern') {
    const ratio = result.pattern.ratio;
    add(data.stats, 'dye_pattern', ratio);
    // 补领旧日结果不能把较新的每日记录倒退。
    if (!dye.daily.day || state.day >= dye.daily.day) {
      if (state.day !== dye.daily.day) dye.daily = { day: state.day, pattern: state.pattern, best: 0, cleared: false };
      dye.daily.pattern = state.pattern;
      dye.daily.best = Math.max(dye.daily.best, ratio); dye.daily.cleared ||= ratio >= 60;
    }
  }
  const cloth = { id: 'dy' + result.round.slice(-60), round: result.round, at, day: state.day,
    thumb: result.thumb, mode: state.mode, ...(!active ? { observed: true } : {}),
    players: result.players.map(p => ({ name: p.name, color: p.i, area: p.area,team:p.team||0 })), scores: result.players.map(p => p.area),
    ...(state.pattern?{pattern:state.pattern,patternRatio:result.pattern.ratio}:{}),
    ...(result.defense?{defense:{...result.defense,zones:[...result.defense.zones]}}:{}),
  };
  const kept = collectDyeCloth(dye, cloth);
  dye.settledRounds.push(result.round); dye.settledRounds = dye.settledRounds.slice(-64);
  const rewards = active ? grantDyeCollectionRewards(data) : [];
  return { data, applied: true, coins, cloth: kept ? cloth : null, rewards };
}
