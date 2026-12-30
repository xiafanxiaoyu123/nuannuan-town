// 奇想染坊称号：从「已解锁成就 + 场次 + 历史最高占比」纯派生。
// 不写存档、不读 DOM、不碰 core：需要展示的模块直接 import 这里。
// 依赖方向只允许 progression.js -> dye-titles.js 单向；反向 import 会形成模块环，工程检查会拦。
import { ACHS } from './progression.js';

// 染坊成就按 id 前缀归组：现有 a_dye1/a_dye2/a_dye3/a_dye_win/a_dye_cat/a_dye_cloth，
// 新增 a_dye_comeback/a_dye_clean/a_dye_bastion 同样落在这个前缀里，总数自动跟随 ACHS。
const DYE_ACH_IDS = Object.freeze(
  ACHS.filter((a) => typeof a?.id === 'string' && a.id.startsWith('a_dye')).map((a) => a.id),
);

// 还没到最低档时的返回值。tier 0 表示暂时没有称号，UI 直接按 tier 判断是否显示。
export const NO_TITLE = Object.freeze({ id: 'none', name: '未入门', tier: 0 });

// ——— 三档称号 ———
// plays：stats.dye_plays（完整结算且有个人贡献，四种模式都计）
// bestArea：dye.bestArea（历史单局最高个人占比，0-100 的整数）
// ach：已解锁的染坊成就数（ach[id] >= 1 即达成，不要求先领奖）
// 三个条件同时满足才晋级，titleFor 取已达成的最高档。
export const DYE_TITLES = Object.freeze([
  Object.freeze({ id: 'dye_novice', name: '新手染匠', tier: 1, plays: 1, bestArea: 0, ach: 0 }),
  Object.freeze({ id: 'dye_adept', name: '布料高手', tier: 2, plays: 10, bestArea: 20, ach: 3 }),
  Object.freeze({ id: 'dye_master', name: '奇想大师', tier: 3, plays: 30, bestArea: 40, ach: DYE_ACH_IDS.length }),
]);

const asCount = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const asPercent = (v) => Math.min(100, asCount(v));

// 已解锁的染坊成就数。存档里 1 = 达成待领取、2 = 已领取，两种都算解锁。
function unlockedDyeAchievements(ach) {
  if (!ach || typeof ach !== 'object' || Array.isArray(ach)) return 0;
  let n = 0;
  for (const id of DYE_ACH_IDS) {
    const v = ach[id];
    if (Number.isFinite(v) && v >= 1) n++;
  }
  return n;
}

function readInputs(state) {
  return {
    plays: asCount(state?.stats?.dye_plays),
    bestArea: asPercent(state?.dye?.bestArea),
    achievements: unlockedDyeAchievements(state?.ach),
  };
}

// 全部称号定义，按 tier 升序的浅副本：调用方改不到冻结的常量本体。
export function listTitles() {
  return DYE_TITLES.map((t) => ({ ...t }));
}

// 派生当前称号。state 允许是未迁移的旧档、缺字段或直接 undefined。
export function titleFor(state) {
  const { plays, bestArea, achievements } = readInputs(state);
  let picked = NO_TITLE;
  for (const t of DYE_TITLES) {
    if (plays >= t.plays && bestArea >= t.bestArea && achievements >= t.ach) picked = t;
  }
  return { id: picked.id, name: picked.name, tier: picked.tier };
}

// 展示用进度：当前称号、下一档（已满档为 null）、三个判定输入原样回传。
export function titleProgress(state) {
  const { plays, bestArea, achievements } = readInputs(state);
  const title = titleFor(state);
  const next = DYE_TITLES.find((t) => t.tier > title.tier);
  return { title, next: next ? { ...next } : null, plays, bestArea, achievements, totalAchievements: DYE_ACH_IDS.length };
}
