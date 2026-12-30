// 今日搭配赛的内容与纯规则。保留主题 ID/轮换顺序、评分数值和旧档每日领奖键。
import { CATS, CLOTH, CLOTHES, SETS } from './clothing.js';
import { dailyFunKey, ensureDailyFun } from './momo-fortune.js';

// 「温暖」不是现有服饰属性；森林与烘焙主题使用已有的清新/甜美服饰，不新增风格或服装 ID。
const _THEMES_LIST = [
  { id: 'tea', title: '蜜糖午后茶话会', desc: '微风拂过露天茶座，穿上最甜美可爱的裙装与大喵赴约吧！', main: 'sweet', sub: 'fresh' },
  { id: 'forest', title: '晨露森林漫步', desc: '踏过挂满露珠的林间小径，清新自然的装扮最衬今日晨光。', main: 'fresh', sub: 'sweet' },
  { id: 'gala', title: '星光剧院晚宴', desc: '小镇音乐厅点亮水晶灯，用典雅华丽的礼服成为全场焦点。', main: 'elegant', sub: 'sweet' },
  { id: 'harbor', title: '海风码头假日', desc: '海鸥掠过波光粼粼的栈桥，利落飒爽的出行穿搭正合适！', main: 'cool', sub: 'fresh' },
  { id: 'bakery', title: '麦香烘焙工坊', desc: '空气里满是黄油与烤面包的暖香，换上甜美清新的日常装吧。', main: 'sweet', sub: 'fresh' },
].map(theme => Object.freeze(theme));
export const STYLE_CONTEST_THEMES = _THEMES_LIST;

export function styleContestTheme(state) {
  if (typeof state === 'string') {
    return STYLE_CONTEST_THEMES.find((t) => t.id === state) || STYLE_CONTEST_THEMES[0];
  }
  if (state && typeof state === 'object' && typeof state.main === 'string' && typeof state.sub === 'string') {
    return state;
  }
  const day = Number.isSafeInteger(state?.gday) && state.gday >= 0 ? state.gday : 0;
  return STYLE_CONTEST_THEMES[day % STYLE_CONTEST_THEMES.length];
}

// 商店试穿的未购物品不能参加评分；缺少试穿值时沿用已拥有的身上搭配。
export function styleContestOutfit(state, preview = state?.outfit) {
  if (state && typeof state === 'object' && Array.isArray(state.owned)) {
    const owned = new Set(state.owned || []);
    return Object.fromEntries(CATS.map(({ id: cat }) => {
      const candidate = preview?.[cat];
      const id = owned.has(candidate) && CLOTH[candidate]?.cat === cat ? candidate : state.outfit?.[cat];
      return [cat, owned.has(id) && CLOTH[id]?.cat === cat ? id : undefined];
    }));
  }
  const raw = preview && typeof preview === 'object'
    ? (preview.outfit && typeof preview.outfit === 'object' ? preview.outfit : preview)
    : (state?.outfit && typeof state.outfit === 'object' ? state.outfit : {});
  return Object.fromEntries(CATS.map(({ id: cat }) => {
    const candidate = raw?.[cat];
    return [cat, CLOTH[candidate]?.cat === cat ? candidate : undefined];
  }));
}

// 正式评审、单件试搭和领奖共用一张明细表，试穿或空饰品不能绕过衣橱的拥有校验。
export function contestScoreSheet(state, preview = state?.outfit) {
  const theme = styleContestTheme(state), outfit = styleContestOutfit(state, preview);
  let base = 0, mainCnt = 0, subCnt = 0;
  const sets = {};
  const slots = CATS.map(({ id: cat, name }) => {
    const item = CLOTH[outfit[cat]];
    if (!item || item.acc === 'none' || item.back === 'none') return { cat, name, item, points: 0 };
    if (item.set) sets[item.set] = (sets[item.set] || 0) + 1;
    const main = item.style === theme.main, sub = item.style === theme.sub;
    const points = main ? 20 : sub ? 13 : 7;
    if (main) mainCnt++;
    else if (sub) subCnt++;
    base += points;
    return { cat, name, item, points };
  });
  const maxSet = Math.max(0, ...Object.values(sets));
  const setBonus = maxSet >= 5 ? 18 : maxSet >= 3 ? 10 : 0;
  const cloakBonus = state?.momoCloak && state.momoCloak !== 'classic' ? 12 : 6;
  const raw = base + setBonus + cloakBonus;
  const pts = Math.min(120, raw);
  const rank = pts >= 85 ? 'S' : pts >= 60 ? 'A' : 'B';
  const reward = rank === 'S' ? 120 : rank === 'A' ? 85 : 55;
  const score = { pts, mainCnt, subCnt, maxSet, rank, reward };
  const next = rank === 'S' ? null : rank === 'A' ? { rank: 'S', need: 85 - pts } : { rank: 'A', need: 60 - pts };
  return { theme, outfit, slots, base, setBonus, cloakBonus, raw, score, next };
}

export function scoreStyleContest(state, preview = state?.outfit, opts) {
  const { theme, outfit, score: result } = contestScoreSheet(state, preview);
  return attachContestSynergyDetails(result, state, preview, theme, outfit, opts);
}

export function autoStyleContestOutfit(state, preview = state.outfit) {
  const theme = styleContestTheme(state), outfit = styleContestOutfit(state, preview);
  const owned = CLOTHES.filter(item => state.owned.includes(item.id));
  for (const { id: cat } of CATS) {
    const candidates = owned.filter(item => item.cat === cat && item.acc !== 'none' && item.back !== 'none');
    const item = candidates.find(item => item.style === theme.main) || candidates.find(item => item.style === theme.sub) || candidates[0];
    if (item) outfit[cat] = item.id;
  }
  return outfit;
}

// 读取不创建/刷新每日账本。兼容已经存在的 truthy styleContest 领奖标记，不重新发奖。
export const hasStyleContestReward = state => !!(state.live?.fun?.day === dailyFunKey(state) && state.live?.fun?.used?.styleContest);

// 仅实际领奖调用：先核对打开时的镇历日期，再实时评分和标记；经济发放仍交给现有 addCoins。
export function claimStyleContest(state, preview, expectedDay) {
  if (expectedDay !== dailyFunKey(state)) return { ok: false, reason: 'day-changed' };
  if (hasStyleContestReward(state)) return { ok: false, reason: 'claimed' };
  const score = scoreStyleContest(state, preview);
  ensureDailyFun(state).fun.used.styleContest = 1;
  return { ok: true, ...score };
}

// ═══════════ 《闪耀暖暖》&《无限暖暖》T台秀场主动技能 / 评委流派奇袭 / 设计师之影共鸣 ═══════════
const attachValuesIterator = (obj) => {
  Object.defineProperty(obj, Symbol.iterator, {
    value: function* () { yield* Object.values(obj); },
    enumerable: false,
  });
  return Object.freeze(obj);
};

const RUNWAY_SKILLS = attachValuesIterator({
  shining_gaze: Object.freeze({
    id: 'shining_gaze', name: '✨闪耀凝眸', phase: 'accessories',
    baseMult: 1.25, perfectWindowMs: 120, desc: '饰品与妆容特写镜头得分+25%',
  }),
  flowing_hem: Object.freeze({
    id: 'flowing_hem', name: '🎀裙摆飞扬', phase: 'dress',
    baseMult: 1.3, perfectWindowMs: 110, desc: '连衣裙与外套华丽转身得分+30%',
  }),
  finale_pose: Object.freeze({
    id: 'finale_pose', name: '👑压轴定格', phase: 'finale',
    baseMult: 1.35, perfectWindowMs: 100, desc: '终场聚光灯完美定格爆发×1.35',
  }),
});

function ensureCastSkillsList(state) {
  if (!state || typeof state !== 'object') return [];
  if (!Array.isArray(state.castSkills)) state.castSkills = [];
  if (!state.castSkills._skillIncludesPatched) {
    Object.defineProperty(state.castSkills, '_skillIncludesPatched', { value: true, enumerable: false });
    const rawIncludes = Array.prototype.includes;
    Object.defineProperty(state.castSkills, 'includes', {
      value(searchElement, fromIndex) {
        if (rawIncludes.call(this, searchElement, fromIndex)) return true;
        return this.some((entry) => entry && (entry.skillId === searchElement || entry.id === searchElement));
      },
      enumerable: false,
      configurable: true,
    });
  }
  return state.castSkills;
}

function castRunwaySkill(state, skillId, timingOffsetMs = 0) {
  const skill = RUNWAY_SKILLS[skillId];
  if (!skill) {
    return { ok: false, reason: 'unknown-skill', skillId: String(skillId || ''), perfect: false, multiplier: 1, bonusScore: 0, label: '未知T台技能' };
  }
  const offset = Number.isFinite(Number(timingOffsetMs)) ? Number(timingOffsetMs) : 999;
  const perfect = Math.abs(offset) <= skill.perfectWindowMs;
  const multiplier = Number((skill.baseMult + (perfect ? 0.1 : 0)).toFixed(2));
  const basePts = Number.isFinite(state?.baseScore) && state.baseScore > 0 ? state.baseScore : 80;
  const bonusScore = Math.round(basePts * (multiplier - 1));
  const label = `${skill.name} · ${perfect ? 'PERFECT 完美卡点' : 'GOOD 秀场释放'} ×${multiplier} (+${bonusScore})`;
  const record = { skillId: skill.id, id: skill.id, phase: skill.phase, perfect, multiplier, bonusScore, timingOffsetMs: offset, label };
  ensureCastSkillsList(state).push(record);
  return { ok: true, skillId: skill.id, perfect, multiplier, bonusScore, label };
}

const JUDGE_PERSONAS = attachValuesIterator({
  victor_strict: Object.freeze({
    id: 'victor_strict', name: '🎭毒舌主编·维克托',
    favoredStyle: 'elegant', tabooStyle: 'cute', critMult: 1.28,
    quote: '唯有无可挑剔的剪裁，才配得上封面。',
  }),
  flora_fairy: Object.freeze({
    id: 'flora_fairy', name: '🌸森系花仙·芙萝拉',
    favoredStyle: 'fresh', tabooStyle: 'cool', critMult: 1.25,
    quote: '我听见了花瓣与晨风在裙摆间歌唱！',
  }),
  jay_street: Object.freeze({
    id: 'jay_street', name: '⚡街头潮玩·阿杰',
    favoredStyle: 'cool', tabooStyle: 'elegant', critMult: 1.26,
    quote: '打破常规，这波节奏感直接拉满！',
  }),
  iris_royal: Object.freeze({
    id: 'iris_royal', name: '👑宫廷典雅·伊莉丝',
    favoredStyle: 'sweet', tabooStyle: 'cool', critMult: 1.3,
    quote: '宛如星夜盛典中走出的童话公主。',
  }),
});

function extractOutfitProfile(outfit) {
  const styles = [];
  const sets = [];
  const raw = outfit?.outfit && typeof outfit.outfit === 'object' ? outfit.outfit : outfit;
  if (!raw) return { styles, sets };
  const pushToken = (val) => {
    if (!val) return;
    if (typeof val === 'string') {
      const cloth = CLOTH[val];
      if (cloth) {
        if (cloth.acc === 'none' || cloth.back === 'none') return;
        if (cloth.style) styles.push(cloth.style);
        if (cloth.set) sets.push(cloth.set);
        if (Array.isArray(cloth.tags)) styles.push(...cloth.tags);
        if (/可爱|娃娃|星星帽/.test(cloth.name || '')) styles.push('cute');
      } else {
        styles.push(val);
      }
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) pushToken(item);
      return;
    }
    if (typeof val === 'object') {
      if (typeof val.id === 'string' && CLOTH[val.id]) pushToken(val.id);
      if (typeof val.style === 'string') styles.push(val.style);
      if (typeof val.tag === 'string') styles.push(val.tag);
      if (typeof val.set === 'string') sets.push(val.set);
      if (Array.isArray(val.styles)) styles.push(...val.styles);
      if (Array.isArray(val.tags)) styles.push(...val.tags);
      if (Array.isArray(val.sets)) sets.push(...val.sets);
    }
  };
  if (Array.isArray(raw)) {
    pushToken(raw);
  } else if (typeof raw === 'object') {
    pushToken(raw);
    for (const [k, v] of Object.entries(raw)) {
      if (['style', 'styles', 'tag', 'tags', 'set', 'sets', 'id'].includes(k)) continue;
      pushToken(v);
    }
  }
  return { styles, sets };
}

function evalJudgePersonaBonus(outfit, judgeId) {
  const judge = JUDGE_PERSONAS[judgeId] || JUDGE_PERSONAS.victor_strict;
  const { styles } = extractOutfitProfile(outfit);
  const favoredCount = styles.filter((s) => s === judge.favoredStyle).length;
  const matchedFavored = favoredCount > 0;
  const hitTaboo = styles.includes(judge.tabooStyle);
  let multiplier = 1.0;
  let bonusPoints = 0;
  let comment = `${judge.name}：「${judge.quote}」整体中规中矩。`;
  if (matchedFavored && !hitTaboo) {
    multiplier = judge.critMult;
    bonusPoints = Math.round((judge.critMult - 1) * 100) + Math.max(0, favoredCount - 1) * 4;
    comment = `${judge.name}赞赏道：「${judge.quote}」完美契合${judge.favoredStyle}审美流派！`;
  } else if (matchedFavored && hitTaboo) {
    multiplier = Number(Math.max(1.02, judge.critMult - 0.2).toFixed(2));
    bonusPoints = 6;
    comment = `${judge.name}挑眉：「${judge.quote}」亮点虽在，但混入了忌讳的${judge.tabooStyle}元素。`;
  } else if (hitTaboo) {
    multiplier = 0.85;
    bonusPoints = -12;
    comment = `${judge.name}摇头：触碰了${judge.tabooStyle}审美雷区，「${judge.quote}」`;
  }
  return { judge, matchedFavored, hitTaboo, multiplier, bonusPoints, comment };
}

const DESIGNER_REFLECTIONS = attachValuesIterator({
  star_weaver_nikki: Object.freeze({
    id: 'star_weaver_nikki', name: '🌟织星旅人·暖暖', title: '织星共鸣·星河引路',
    designer: '暖暖', style: 'sweet', favoredStyles: Object.freeze(['sweet', 'fresh']),
    sets: Object.freeze(['reunion', 'star', 'bloom', 'heart', 'bubble', 'sun']),
    baseMult: 1.2, awakenedMult: 1.4, awakenThreshold: 3, bonusScore: 25, awakenedBonus: 45,
    desc: '甜美与清新交织的星芒记忆，穿戴3件同调部件唤醒真我复苏',
  }),
  moonlight_laila: Object.freeze({
    id: 'moonlight_laila', name: '🌙月光定格·莱拉', title: '月影共鸣·流光快门',
    designer: '莱拉', style: 'elegant', favoredStyles: Object.freeze(['elegant', 'fresh']),
    sets: Object.freeze(['wind', 'dawn', 'floral', 'lion', 'basket']),
    baseMult: 1.22, awakenedMult: 1.42, awakenThreshold: 3, bonusScore: 28, awakenedBonus: 48,
    desc: '典雅与清新凝于月下镜头，穿戴3件同调部件触发流光真我复苏',
  }),
  golden_tailor_momo: Object.freeze({
    id: 'golden_tailor_momo', name: '👑金剪裁缝·大喵', title: '金剪共鸣·五花肉之魂',
    designer: '大喵', style: 'cool', favoredStyles: Object.freeze(['cool', 'sweet']),
    sets: Object.freeze(['ballet', 'charge', 'water', 'strings', 'trip', 'far']),
    baseMult: 1.24, awakenedMult: 1.45, awakenThreshold: 3, bonusScore: 30, awakenedBonus: 50,
    desc: '帅气与甜美兼备的黄金裁剪，穿戴3件同调部件唤醒大喵真我复苏',
  }),
});

function evalReflectionSynergy(outfit, reflectionId) {
  const card = DESIGNER_REFLECTIONS[reflectionId] || DESIGNER_REFLECTIONS.star_weaver_nikki;
  const { styles, sets } = extractOutfitProfile(outfit);
  const primaryMatches = styles.filter((s) => s === card.style).length;
  const setMatches = sets.filter((s) => card.sets.includes(s)).length;
  const subMatches = styles.filter((s) => card.favoredStyles.includes(s)).length;
  const effectiveMatches = Math.max(primaryMatches, setMatches, Math.floor(subMatches * 0.8));
  const awakened = Boolean(outfit?.awakened) || effectiveMatches >= card.awakenThreshold || primaryMatches >= 2 && setMatches >= 2;
  const hasAnySynergy = awakened || primaryMatches > 0 || setMatches > 0 || subMatches > 0;
  const synergyMult = awakened ? card.awakenedMult : hasAnySynergy ? card.baseMult : 1.0;
  const bonusScore = awakened ? card.awakenedBonus : hasAnySynergy ? card.bonusScore : 0;
  const title = awakened ? `${card.name} · 真我复苏（${card.title}）` : `${card.name} · ${card.title}`;
  return { awakened, synergyMult, bonusScore, title, reflectionId: card.id };
}

const COUTURE_FABRICS = attachValuesIterator({
  velvet: Object.freeze({
    id: 'velvet', name: '丝绒华丽', tag: '✨华丽+15%', color: '#d95b82', bonus: 15,
    style: 'cool', favoredStyles: Object.freeze(['cool', 'elegant']), favoredThemes: Object.freeze(['harbor', 'gala']),
    crestTitle: '绯夜丝绒·华彩高定印',
  }),
  organza: Object.freeze({
    id: 'organza', name: '欧根纱清新', tag: '🍃清新+15%', color: '#7bc9ac', bonus: 15,
    style: 'fresh', favoredStyles: Object.freeze(['fresh', 'sweet']), favoredThemes: Object.freeze(['forest', 'tea']),
    crestTitle: '晨露欧根纱·森风轻羽印',
  }),
  brocade: Object.freeze({
    id: 'brocade', name: '云锦典雅', tag: '🌙典雅+18%', color: '#d4a64a', bonus: 18,
    style: 'elegant', favoredStyles: Object.freeze(['elegant', 'sweet']), favoredThemes: Object.freeze(['gala', 'tea']),
    crestTitle: '流金云锦·宫廷典雅印',
  }),
  lace: Object.freeze({
    id: 'lace', name: '蕾丝甜美', tag: '🎀甜美+15%', color: '#f38eb3', bonus: 15,
    style: 'sweet', favoredStyles: Object.freeze(['sweet', 'fresh']), favoredThemes: Object.freeze(['tea', 'bakery', 'forest']),
    crestTitle: '蜜糖蕾丝·星梦甜心印',
  }),
});

function evalCoutureFabricBonus(fabricInput, themeOrState = 'tea', outfit = {}) {
  const theme = styleContestTheme(themeOrState);
  const crest = fabricInput && typeof fabricInput === 'object' ? fabricInput : null;
  const rawId = typeof fabricInput === 'string' ? fabricInput : (crest?.fabricId || crest?.id);
  const defaultByMain = { elegant: 'brocade', fresh: 'organza', cool: 'velvet', sweet: 'lace' };
  const fab = COUTURE_FABRICS[rawId] || COUTURE_FABRICS[defaultByMain[theme.main]] || COUTURE_FABRICS.velvet;
  const themeMatched = fab.favoredStyles.includes(theme.main) || fab.favoredThemes.includes(theme.id);
  const { styles } = extractOutfitProfile(outfit);
  const stylePieces = styles.filter((s) => s === fab.style || fab.favoredStyles.includes(s)).length;
  const crestBonus = crest ? (crest.grade === 'S' ? 10 : crest.grade === 'A' ? 6 : 4) : 0;
  const bonusScore = fab.bonus + (themeMatched ? 10 : 4) + Math.min(8, stylePieces * 2) + crestBonus;
  const multiplier = Number((1 + bonusScore / 100).toFixed(2));
  return {
    fabricId: fab.id,
    fabricName: fab.name,
    tag: fab.tag,
    style: fab.style,
    themeId: theme.id,
    themeMatched,
    stylePieces,
    crestBonus,
    multiplier,
    bonusScore,
    bonusPoints: bonusScore,
    crestTitle: crest?.title || fab.crestTitle,
    label: `${fab.name}（${fab.tag}）· ${themeMatched ? '🌟T台主题共鸣' : '✨高定肌理加持'} +${bonusScore}`,
  };
}

let _sessionCoutureCrest = null;
function setSessionCoutureCrest(crest = null) {
  _sessionCoutureCrest = crest && typeof crest === 'object' ? crest : null;
  return _sessionCoutureCrest;
}
function getSessionCoutureCrest() {
  return _sessionCoutureCrest;
}

function attachContestSynergyDetails(result, state, preview, theme, outfit, opts) {
  const hasExplicitOpts = Boolean(opts && typeof opts === 'object');
  const cfg = hasExplicitOpts ? opts : {};
  const outfitSource = !Array.isArray(state?.owned) && preview && typeof preview === 'object' && !Array.isArray(preview)
    ? { ...outfit, ...preview }
    : outfit;
  const defaultJudgeByTheme = { tea: 'iris_royal', forest: 'flora_fairy', gala: 'victor_strict', harbor: 'jay_street', bakery: 'iris_royal' };
  const judgeId = cfg.judgeId || cfg.judge || state?.judgeId || defaultJudgeByTheme[theme.id] || 'victor_strict';
  const judgeVerdict = evalJudgePersonaBonus(outfitSource, judgeId);

  const defaultRefByStyle = { sweet: 'star_weaver_nikki', fresh: 'star_weaver_nikki', elegant: 'moonlight_laila', cool: 'golden_tailor_momo' };
  const reflectionId = cfg.reflectionId || cfg.reflection || state?.reflectionId || defaultRefByStyle[theme.main] || 'star_weaver_nikki';
  const refInput = cfg.awakened !== undefined ? { ...outfitSource, awakened: cfg.awakened } : outfitSource;
  const reflectionSynergy = evalReflectionSynergy(refInput, reflectionId);

  const basePts = Number.isFinite(Number(result.pts)) ? Number(result.pts) : 0;
  const sandbox = { baseScore: basePts, castSkills: [] };
  const requestedSkills = Array.isArray(cfg.skills) ? cfg.skills
    : Array.isArray(cfg.runwaySkills) ? cfg.runwaySkills
    : cfg.skillId ? [{ skillId: cfg.skillId, timingOffsetMs: cfg.timingOffsetMs ?? 0 }]
    : null;
  let casts;
  if (requestedSkills) {
    casts = requestedSkills.map((entry) => {
      const sId = typeof entry === 'string' ? entry : (entry?.skillId || entry?.id);
      const off = typeof entry === 'object' && entry !== null ? (entry.timingOffsetMs ?? entry.offsetMs ?? cfg.timingOffsetMs ?? 0) : (cfg.timingOffsetMs ?? 0);
      const res = castRunwaySkill(sandbox, sId, off);
      if (cfg.recordCast && state && typeof state === 'object') castRunwaySkill(state, sId, off);
      return res;
    }).filter((c) => c.ok);
  } else if (Array.isArray(state?.castSkills) && state.castSkills.length > 0) {
    casts = state.castSkills.map((c) => {
      if (typeof c === 'string') return castRunwaySkill(sandbox, c, cfg.timingOffsetMs ?? 0);
      if (!c || typeof c !== 'object') return null;
      const bonusScore = Number.isFinite(Number(c.bonusScore)) ? Number(c.bonusScore) : 0;
      const multiplier = Number.isFinite(Number(c.multiplier)) && Number(c.multiplier) > 0 ? Number(c.multiplier) : 1;
      return { ...c, bonusScore, multiplier, ok: c.ok !== false };
    }).filter((c) => c && c.ok);
  } else {
    const defaultOff = Number.isFinite(Number(cfg.timingOffsetMs)) ? Number(cfg.timingOffsetMs) : 60;
    casts = ['shining_gaze', 'flowing_hem', 'finale_pose'].map((sId) => castRunwaySkill(sandbox, sId, defaultOff));
  }
  const skillBonusTotal = casts.reduce((sum, c) => sum + (Number.isFinite(Number(c.bonusScore)) ? Number(c.bonusScore) : 0), 0);
  const perfectCount = casts.filter((c) => c.perfect).length;
  const avgMult = casts.length ? Number((casts.reduce((s, c) => s + (Number.isFinite(Number(c.multiplier)) ? Number(c.multiplier) : 1), 0) / casts.length).toFixed(2)) : 1;
  const runwaySkillBonus = {
    casts,
    castCount: casts.length,
    perfectCount,
    multiplier: avgMult,
    bonusScore: skillBonusTotal,
    totalBonus: skillBonusTotal,
    phases: casts.map((c) => c.phase || RUNWAY_SKILLS[c.skillId]?.phase).filter(Boolean),
    label: casts.length ? casts.map((c) => c.label || RUNWAY_SKILLS[c.skillId]?.name || 'T台技能').join(' / ') : '未释放T台技能',
  };

  const fabricInput = cfg.coutureCrest || cfg.fabric || cfg.fabricId || state?.coutureCrest || state?.fabricId || _sessionCoutureCrest;
  const coutureFabricBonus = evalCoutureFabricBonus(fabricInput, theme, outfitSource);

  const rawTotal = basePts
    + (Number.isFinite(judgeVerdict.bonusPoints) ? judgeVerdict.bonusPoints : 0)
    + (Number.isFinite(reflectionSynergy.bonusScore) ? reflectionSynergy.bonusScore : 0)
    + (Number.isFinite(runwaySkillBonus.bonusScore) ? runwaySkillBonus.bonusScore : 0)
    + (Number.isFinite(coutureFabricBonus.bonusScore) ? coutureFabricBonus.bonusScore : 0);
  const totalPts = Math.max(0, Math.round(rawTotal));
  const showcaseRank = totalPts >= 220 ? 'SS' : totalPts >= 150 ? 'S' : totalPts >= 100 ? 'A' : 'B';

  const extras = {
    themeId: theme.id || 'tea',
    basePts,
    judgeVerdict,
    reflectionSynergy,
    runwaySkillBonus,
    coutureFabricBonus,
    totalPts,
    showcasePts: totalPts,
    showcaseRank,
  };
  for (const [k, v] of Object.entries(extras)) {
    Object.defineProperty(result, k, {
      value: v,
      enumerable: hasExplicitOpts,
      configurable: true,
      writable: true,
    });
  }
  return result;
}

const STYLE_CONTEST = Object.freeze({
  themes: STYLE_CONTEST_THEMES,
  runwaySkills: RUNWAY_SKILLS,
  castRunwaySkill,
  judgePersonas: JUDGE_PERSONAS,
  evalJudgePersonaBonus,
  designerReflections: DESIGNER_REFLECTIONS,
  evalReflectionSynergy,
  coutureFabrics: COUTURE_FABRICS,
  evalCoutureFabricBonus,
  setSessionCoutureCrest,
  getSessionCoutureCrest,
});
for (const [k, v] of Object.entries({ ...STYLE_CONTEST, STYLE_CONTEST })) {
  Object.defineProperty(_THEMES_LIST, k, { value: v, enumerable: false });
}
Object.freeze(_THEMES_LIST);
for (const target of [styleContestTheme, styleContestOutfit, scoreStyleContest, autoStyleContestOutfit, claimStyleContest, contestStage]) {
  Object.assign(target, STYLE_CONTEST, { STYLE_CONTEST });
}

// ═══════════ 第 20 组「今日搭配赛」10 项（展示层扩展，不改评分口径与奖励）═══════════
// 说明：scoreStyleContest / claimStyleContest 的数值与奖励路径保持原样；
// 下面这些函数只派生「可解释维度 / 参考 / 挑战 / 成品卡」，不写分、不发奖。

// 1) 组合式主题条件：同一主题每天换一个条件组合，熟悉后也不能只背一个答案。
export const CONTEST_CONDITIONS = Object.freeze([
  Object.freeze({ id: 'colorEcho', name: '颜色呼应', detail: '头饰或背饰与主题色相近' }),
  Object.freeze({ id: 'sceneFit', name: '场景适配', detail: '按主题场景挑材质（轻纱/皮质/针织）' }),
  Object.freeze({ id: 'balance', name: '套装与混搭平衡', detail: '整套或两套对半都成立' }),
  Object.freeze({ id: 'budget', name: '预算克制', detail: '整身标价不超过当日上限' }),
]);
const CONDITION_IDS = CONTEST_CONDITIONS.map((entry) => entry.id);
export function contestCondition(state) {
  const theme = styleContestTheme(state);
  const day = Number.isSafeInteger(state?.gday) && state.gday >= 0 ? state.gday : 0;
  const themeIndex = STYLE_CONTEST_THEMES.findIndex((entry) => entry.id === theme.id);
  const first = CONTEST_CONDITIONS[(day + themeIndex) % CONTEST_CONDITIONS.length];
  const second = CONTEST_CONDITIONS[(day + themeIndex + 2) % CONTEST_CONDITIONS.length];
  const budgetCap = [1800, 2200, 2600, 3000][day % 4];
  return {
    themeId: theme.id, themeTitle: theme.title, day,
    conditions: [first, second].filter((entry, index, list) => list.findIndex((other) => other.id === entry.id) === index),
    budgetCap,
    line: `今日条件：${[first, second].filter((entry, index, list) => list.findIndex((other) => other.id === entry.id) === index).map((entry) => entry.name).join(' + ')}`,
  };
}

// 2) 颜色呼应 / 场景适配 / 平衡三维度：给玩家可解释的少量维度，不改主分数。
const hexOf = (value) => {
  const match = /^#?([0-9a-f]{6})$/i.exec(String(value || ''));
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const hueOf = (rgb) => {
  if (!rgb) return null;
  const max = Math.max(...rgb), min = Math.min(...rgb), d = max - min;
  if (!d) return 0;
  let h;
  if (max === rgb[0]) h = ((rgb[1] - rgb[2]) / d) % 6;
  else if (max === rgb[1]) h = (rgb[2] - rgb[0]) / d + 2;
  else h = (rgb[0] - rgb[1]) / d + 4;
  return (h * 60 + 360) % 360;
};
export function contestHueDistance(a, b) {
  const ha = hueOf(hexOf(a)), hb = hueOf(hexOf(b));
  if (ha === null || hb === null) return 180;
  const diff = Math.abs(ha - hb);
  return Math.round(Math.min(diff, 360 - diff));
}
const SCENE_TONE = Object.freeze({
  tea: { hex: '#ffd7a8', material: '轻纱' }, forest: { hex: '#8fd9a8', material: '针织' },
  gala: { hex: '#b39ddb', material: '缎面' }, harbor: { hex: '#5fa8ee', material: '皮革' },
  bakery: { hex: '#f6c85f', material: '棉麻' },
});
const sceneMaterial = (item) => {
  const text = `${item?.name || ''}${item?.desc || ''}${item?.story || ''}`;
  if (/纱|蕾丝|雪纺|薄|轻/.test(text)) return '轻纱';
  if (/缎|绸|丝|亮|金|珠/.test(text)) return '缎面';
  if (/皮|靴|厚|呢|工装/.test(text)) return '皮革';
  if (/针织|毛线|毛绒|绒/.test(text)) return '针织';
  return '棉麻';
};
export function contestDimensions(state, preview = state.outfit) {
  const theme = styleContestTheme(state), outfit = styleContestOutfit(state, preview);
  const items = Object.values(outfit).map((id) => CLOTH[id]).filter((item) => item && item.acc !== 'none' && item.back !== 'none');
  const tone = SCENE_TONE[theme.id] || SCENE_TONE.tea;
  const accents = [outfit.acc, outfit.back].map((id) => CLOTH[id]?.color).filter(Boolean);
  const colorEcho = accents.length ? Math.max(...accents.map((hex) => 20 - Math.round(contestHueDistance(hex, tone.hex) / 9))) : 0;
  const fits = items.filter((item) => sceneMaterial(item) === tone.material).length;
  const sceneFit = Math.min(15, fits * 5);
  const balance = contestBalance(outfit);
  const dimensions = [
    { id: 'colorEcho', name: '颜色呼应', value: Math.max(0, colorEcho), max: 20, hint: accents.length ? `头饰/背饰与主题色相差 ${Math.min(...accents.map((hex) => contestHueDistance(hex, tone.hex)))}°` : '还没有头饰或背饰可以呼应' },
    { id: 'sceneFit', name: '场景适配', value: sceneFit, max: 15, hint: `${theme.title}要${tone.material}，现在 ${fits} 件对得上` },
    { id: 'balance', name: '套装与混搭', value: balance.value, max: 18, hint: balance.line },
  ];
  return { themeId: theme.id, dimensions, total: dimensions.reduce((sum, entry) => sum + entry.value, 0), note: '这三个维度只用于说明亮点，不参与今日评分的数值与奖励。' };
}

// 3) 套装与混搭同等：一套 4 件与两套各 2 件在展示上给同样的评价。
export function contestBalance(outfit) {
  const counts = {};
  const items = Object.values(outfit || {}).map((id) => CLOTH[id]).filter((item) => item && item.acc !== 'none' && item.back !== 'none');
  for (const item of items) if (item.set) counts[item.set] = (counts[item.set] || 0) + 1;
  const groups = Object.entries(counts).map(([id, count]) => ({ id, name: SETS[id]?.name || id, count })).sort((a, b) => b.count - a.count);
  const top = groups[0] || { count: 0 };
  const second = groups[1] || { count: 0 };
  const kind = top.count >= 4 ? 'wholeSet' : top.count >= 2 && second.count >= 2 ? 'twoSets' : 'mixed';
  const equal = kind !== 'mixed';
  const gap = Math.max(0, 4 - top.count);
  return {
    kind, equal, groups, value: equal ? 18 : top.count >= 3 ? 12 : 6,
    line: equal
      ? (kind === 'wholeSet' ? `「${top.name}」有 ${top.count} 件，整体感很强` : `「${top.name}」${top.count} 件和「${second.name}」${second.count} 件相互呼应`)
      : top.count ? `「${top.name}」有 ${top.count} 件，再配 ${gap} 件同套或尝试两套各两件` : '选四件同套，或尝试两套各两件',
    note: '套装加分与两套对半在展示评分上等价，不会因为少一件同套就被压。',
  };
}

// 4) 自动方案只做起点，并说明还能怎么改。
export function autoContestAdvice(state, preview = state.outfit) {
  const outfit = autoStyleContestOutfit(state, preview);
  const dimensions = contestDimensions(state, outfit);
  const weak = dimensions.dimensions.filter((entry) => entry.value < entry.max * 0.6).map((entry) => entry.name);
  return {
    outfit,
    notes: ['这里是起点：自动搭配只保证主/副风格够用，剩下的表达留给你自己决定。'],
    nextSteps: weak.length ? weak.map((name) => `想让「${name}」更好看，可以再手动换一件`) : ['三维度都够用，可以直接上台，也可以再换一件更有自己味道的'],
    dimensions,
  };
}

// 5) 同分不同评语：按维度挑亮点写成一句人话，而不只 S/A/B。
export function contestVerdict(state, preview = state.outfit) {
  const score = scoreStyleContest(state, preview);
  const dimensions = contestDimensions(state, preview);
  const theme = styleContestTheme(state);
  const best = [...dimensions.dimensions].sort((a, b) => (b.value / b.max) - (a.value / a.max))[0];
  const highlights = {
    colorEcho: '配色和主题咬得很准，远看就是一片的。',
    sceneFit: `材质挑得对，${theme.title}这样的场合就该这么穿。`,
    balance: '套装和混搭的分量刚好，看得出是认真选过的。',
  };
  return {
    rank: score.rank, pts: score.pts,
    headline: highlights[best?.id] || '整体舒服，细节还可以再挑一挑。',
    lines: dimensions.dimensions.map((entry) => `${entry.name}：${entry.value}/${entry.max} · ${entry.hint}`),
    note: '评语只解释亮点，不改变 S/A/B 与奖励。',
  };
}

// 6) 合成参考作品：给一个同主题的参考搭配（合成，不联网、不排名）。
const referenceSeed = (themeId, day) => [...themeId].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, day + 7);
const DEFAULT_SLOT_FALLBACK = { hair: 'h_nikki', dress: 'd_bloom', shoes: 's_canvas', acc: 'a_none', back: 'b_none' };
export function contestReference(state) {
  const theme = styleContestTheme(state);
  const day = Number.isSafeInteger(state?.gday) && state.gday >= 0 ? state.gday : 0;
  const owned = new Set(state.owned || []);
  const pool = (style) => CLOTHES.filter((item) => owned.has(item.id) && item.acc !== 'none' && item.back !== 'none' && item.style === style && item.cat !== 'misc');
  const candidates = [...pool(theme.main), ...pool(theme.sub)];
  const seed = referenceSeed(theme.id, day);
  const picked = CATS.map(({ id: cat }, index) => {
    const slotList = candidates.filter((item) => item.cat === cat);
    if (slotList.length) return slotList[(seed + index) % slotList.length];
    const wornId = state?.outfit?.[cat];
    if (wornId && CLOTH[wornId]?.cat === cat && owned.has(wornId)) return CLOTH[wornId];
    const ownedAny = CLOTHES.find((item) => owned.has(item.id) && item.cat === cat);
    return ownedAny || CLOTH[DEFAULT_SLOT_FALLBACK[cat]] || null;
  });
  const outfit = Object.fromEntries(CATS.map(({ id: cat }, index) => [cat, picked[index]?.id || DEFAULT_SLOT_FALLBACK[cat]]));
  const score = scoreStyleContest(state, outfit);
  return {
    themeId: theme.id, outfit, pts: score.pts, rank: score.rank,
    line: `参考作品（合成）：${score.rank} · ${score.pts} 分 · ${theme.title}同一主题，不参与排名`,
    note: '参考搭配由本机按主题与已拥有服饰合成，不上传、不联网、也不占用领奖。',
  };
}

// 7) 按当前存档实例隔离会话记录，换档或重载不会带走其他玩家的走台经历。
const anonymousContest = {};
let albums = new WeakMap();
export function recordContestResult(themeId, pts, state = anonymousContest, performance = null) {
  if (!albums.has(state)) albums.set(state, new Map());
  const album = albums.get(state);
  const entry = album.get(themeId) || { best: 0, plays: 0 };
  const score = Math.max(0, Math.floor(Number(pts) || 0));
  if (performance && (score > entry.best || score === entry.best && performance.applause >= (entry.card?.applause || 0))) {
    entry.card = { ...performance, outfit: { ...performance.outfit } };
  }
  entry.best = Math.max(entry.best, score);
  entry.plays += 1;
  album.set(themeId, entry);
  return entry;
}
export function contestAlbum(state = anonymousContest) {
  const album = albums.get(state);
  const rows = STYLE_CONTEST_THEMES.map((theme) => {
    const entry = album?.get(theme.id) || { best: 0, plays: 0 };
    return { id: theme.id, title: theme.title, ...entry, lit: entry.best >= 85 };
  });
  return {
    rows, lit: rows.filter((row) => row.lit).length, total: rows.length,
    line: `主题册：${rows.filter((row) => row.lit).length}/${rows.length} 主题拿过 S`,
    note: '主题册只在本次游玩内累计，不写存档、不要求每天上线。',
  };
}
export function resetContestAlbum() { albums = new WeakMap(); }

// 8) 挑战限制：指定配色 / 禁用整套 / 限定预算，改变选择而不是加难度。
export function contestRestriction(state) {
  const theme = styleContestTheme(state);
  const condition = contestCondition(state);
  const day = condition.day;
  const kind = ['budget', 'noSet', 'palette'][day % 3];
  if (kind === 'budget') return { kind, label: `预算挑战：整身不超过 ${condition.budgetCap} 噗灵`, check: (outfit) => totalPrice(outfit) <= condition.budgetCap, value: condition.budgetCap };
  if (kind === 'noSet') return { kind, label: '禁用整套：同套最多 2 件', check: (outfit) => maxSetCount(outfit) <= 2, value: 2 };
  const tone = SCENE_TONE[theme.id] || SCENE_TONE.tea;
  return { kind, label: `指定配色：头饰或背饰与「${tone.hex}」相差 60° 内`, check: (outfit) => [outfit.acc, outfit.back].some((id) => CLOTH[id]?.color && contestHueDistance(CLOTH[id].color, tone.hex) <= 60), value: tone.hex };
}
const totalPrice = (outfit) => Object.values(outfit || {}).reduce((sum, id) => sum + (CLOTH[id]?.price || 0), 0);
const maxSetCount = (outfit) => {
  const counts = {};
  for (const id of Object.values(outfit || {})) {
    const item = CLOTH[id];
    if (item?.set) counts[item.set] = (counts[item.set] || 0) + 1;
  }
  return Math.max(0, ...Object.values(counts));
};
function restrictionDetail(rule, outfit, ok) {
  if (rule.kind === 'budget') {
    const price = totalPrice(outfit);
    return `整身标价 ${price} 噗灵` + (ok ? '' : `，超出 ${price - rule.value} 噗灵`);
  }
  if (rule.kind === 'noSet') {
    const count = maxSetCount(outfit);
    return `同套最多穿了 ${count} 件` + (ok ? '' : `，至少换掉其中 ${count - rule.value} 件`);
  }
  return ok ? '头饰或背饰已呼应主题色' : '试试更接近主题色的头饰或背饰';
}
export function contestRestrictionCheck(state, preview = state.outfit) {
  const restriction = contestRestriction(state);
  const outfit = styleContestOutfit(state, preview);
  const ok = restriction.check(outfit);
  const line = `${ok ? '已满足' : '还差一点'} · ${restrictionDetail(restriction, outfit, ok)}`;
  return { ...restriction, ok, line, note: '没满足也不扣分，不影响奖励。' };
}

// 9) 舞台表现：主题背景、短走台与成品卡数据（供 UI 直接渲染）。
export function contestStage(state, preview = state.outfit) {
  const theme = styleContestTheme(state), score = scoreStyleContest(state, preview);
  const tone = SCENE_TONE[theme.id] || SCENE_TONE.tea;
  return {
    themeId: theme.id, title: theme.title,
    backdrop: `linear-gradient(160deg, #fffdf9 0%, ${tone.hex}44 55%, #f9e2ec 100%)`,
    walk: score.rank === 'S' ? 3 : score.rank === 'A' ? 2 : 1,
    card: { title: `${theme.title} · 今日参赛`, rank: score.rank, pts: score.pts, line: `${score.rank} · ${score.pts} 分 · ${theme.title}` },
    note: '走台只是演出，不额外加分。',
  };
}

// 10) 居民的真实场合委托（与居民性格绑定，纯数据）。
export const CONTEST_RESIDENT_REQUESTS = Object.freeze({
  tea: [{ npc: 'nuo', name: '小桃', want: '想看一次真正的下午茶造型', tip: '甜美为主，头饰别省' },
    { npc: 'xu', name: '阿絮', want: '要能坐得住、不皱的裙子', tip: '典雅与轻纱优先' }],
  forest: [{ npc: 'he', name: '青禾', want: '能踩过苔石的一身', tip: '清新为主，鞋子要利落' },
    { npc: 'qi', name: '七弦', want: '让风吹起来好看的颜色', tip: '清新 + 一点飘逸' }],
  gala: [{ npc: 'xu', name: '阿絮', want: '晚宴上不出错的礼服', tip: '典雅，配一件背饰' },
    { npc: 'man', name: '小满', want: '像刚出炉的奶油那样亮', tip: '典雅里带一点甜' }],
  harbor: [{ npc: 'shi', name: '石头', want: '能在栈桥蹲一整天的衣服', tip: '帅气利落，别太长' },
    { npc: 'nuo', name: '小桃', want: '拍照好看的出游装', tip: '帅气 + 清爽配色' }],
  bakery: [{ npc: 'man', name: '小满', want: '沾了面粉也不心疼的一身', tip: '甜美日常，材质耐造' },
    { npc: 'he', name: '青禾', want: '清晨进货穿的', tip: '甜美清新，别太隆重' }],
});
export function contestResidentRequests(state) {
  const theme = styleContestTheme(state);
  const list = CONTEST_RESIDENT_REQUESTS[theme.id] || CONTEST_RESIDENT_REQUESTS.tea;
  return { themeId: theme.id, requests: list, line: `${list.map((entry) => entry.name).join('、')}今天都想看「${theme.title}」的搭配`, note: '居民委托只给方向与一句话反馈，不额外发奖励，也不改评分。' };
}
