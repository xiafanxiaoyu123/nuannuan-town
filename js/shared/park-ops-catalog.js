// 星梦海湾游乐园：静态经营目录（员工岗位、小卖部配料、大亨挑战、同行伙伴、嘉年华街机）与进舱手感判定规则。
// 纯数据与纯函数模块，0 外部依赖，供 seaside-park.js 及游乐场子系统共享。

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// —— 《游乐园之星》精细运营配置（员工雇佣培训、小卖部配料、大亨挑战里程碑） ——
export const STAFF_ROLES = Object.freeze([
  Object.freeze({
    id: 'janitor', name: '星光清洁工', icon: '🧹', hireCost: 160, trainCost: 120, maxLevel: 5, dailyWage: 12,
    desc: '自动清扫园区地面垃圾；培训等级越高，清扫间隔越短。',
  }),
  Object.freeze({
    id: 'mechanic', name: '发条机械师', icon: '🔧', hireCost: 220, trainCost: 150, maxLevel: 5, dailyWage: 16,
    desc: '持续降低全部游乐设施的机械磨损，恢复可靠度；培训等级越高，恢复越快。',
  }),
  Object.freeze({
    id: 'entertainer', name: '奇想演艺师', icon: '🎭', hireCost: 180, trainCost: 130, maxLevel: 5, dailyWage: 14,
    desc: '用园区演出持续提升全园游客心情；培训等级越高，心情增益越快。',
  }),
  Object.freeze({
    id: 'security', name: '海湾治安官', icon: '🛡️', hireCost: 200, trainCost: 140, maxLevel: 5, dailyWage: 15,
    desc: '巡逻维持游园秩序，持续提升全园游客心情；培训等级越高，心情增益越快。',
  }),
  Object.freeze({
    id: 'vendor', name: '商铺售货员', icon: '🧋', hireCost: 140, trainCost: 110, maxLevel: 5, dailyWage: 10,
    desc: '驻守餐饮/纪念品柜台；去休息室且无机动替补时店铺挂牌暂闭。',
  }),
]);
export const staffRoleOf = (id) => STAFF_ROLES.find((r) => r.id === id) || null;

// 员工休息室插件、Work Roster 分岛排班、大秀特技节点与生涯阶梯
export const STAFFROOM_ADDONS = Object.freeze([
  Object.freeze({ id: 'none', name: '基础休息室', icon: '🪑', cost: 0, energyMult: 1, trainDiscount: 0, cctvMult: 1, desc: '标准饮水与桌椅区，提供基础体力恢复。' }),
  Object.freeze({ id: 'energy_tea', name: '元气海风茶吧', icon: '🍵', cost: 180, energyMult: 1.6, trainDiscount: 0, cctvMult: 1, desc: '现萃花果茶，员工休息回血速度提升至 1.6 倍。' }),
  Object.freeze({ id: 'train_corner', name: '星湾研习角', icon: '📚', cost: 220, energyMult: 1.15, trainDiscount: 0.2, cctvMult: 1, desc: '内置培训手册，培训费享 8 折且回复速度 1.15 倍。' }),
  Object.freeze({ id: 'security_hub', name: '海湾安防中枢', icon: '📹', cost: 240, energyMult: 1, trainDiscount: 0, cctvMult: 1.45, desc: '接入全园监控终端，CCTV 侦测半径放大 1.45 倍。' }),
]);
export const staffroomAddonOf = (id) => STAFFROOM_ADDONS.find((a) => a.id === id) || null;

export const WORK_ROSTERS = Object.freeze([
  Object.freeze({ id: 'all', name: '全园机动', desc: '覆盖主岛、北岛、西岛与东岛全部区域。' }),
  Object.freeze({ id: 'core', name: '初星主岛', desc: '专注中央广场与南端观景岬主干区。' }),
  Object.freeze({ id: 'lagoon', name: '翡翠北岛', desc: '驻守北侧珊瑚泻湖与旋转水道区。' }),
  Object.freeze({ id: 'sky', name: '蔚蓝西岛', desc: '驻守西侧跨海浮桥与飞椅悬崖区。' }),
  Object.freeze({ id: 'aurora', name: '极光东岛', desc: '驻守东侧风车海岸与烟花栈道区。' }),
]);
export const workRosterOf = (id) => WORK_ROSTERS.find((r) => r.id === id) || null;

export const SHOW_FX_NODES = Object.freeze([
  Object.freeze({ id: 'none', name: '无特技节点', cost: 0 }),
  Object.freeze({ id: 'fountain', name: '喷泉激光水柱', cost: 15 }),
  Object.freeze({ id: 'drone', name: '星海无人机编队', cost: 25 }),
  Object.freeze({ id: 'stars', name: '漂浮星光灯潮', cost: 18 }),
]);
export const showFxNodeOf = (id) => SHOW_FX_NODES.find((f) => f.id === id) || null;

export const CAREER_TIERS = Object.freeze([
  Object.freeze({
    id: 'career_bronze', name: '铜牌开园督导', icon: '🥉',
    minProfit: 80, minMood: 62, minSafety: 60, coins: 300, tickets: 25,
    desc: '稳健步入正轨：日净利 ≥ 80、满意度 ≥ 62%、治安 ≥ 60。',
  }),
  Object.freeze({
    id: 'career_silver', name: '银牌群岛总监', icon: '🥈',
    minProfit: 350, minMood: 70, minSafety: 75, coins: 600, tickets: 55,
    desc: '群岛协调运营：日净利 ≥ 350、满意度 ≥ 70%、治安 ≥ 75。',
  }),
  Object.freeze({
    id: 'career_gold', name: '金牌海湾大亨', icon: '🥇',
    minProfit: 900, minMood: 78, minSafety: 85, coins: 1200, tickets: 110,
    desc: '海湾传奇地标：日净利 ≥ 900、满意度 ≥ 78%、治安 ≥ 85。',
  }),
]);
export const careerTierOf = (id) => CAREER_TIERS.find((t) => t.id === id) || null;

export const PARK_LOANS = Object.freeze([
  Object.freeze({ id: 'starter_micro', name: '海湾微创周转贷', principal: 600, dailyRate: 0.02, minStar: 1, minZone: 1, desc: '低息应急周转金，适合补充商业街原料或初期检修。' }),
  Object.freeze({ id: 'island_expand', name: '群岛基建发展贷', principal: 1500, dailyRate: 0.03, minStar: 1, minZone: 1, desc: '中期扩建与大型设施铺设授信，支持随时提前结清。' }),
  Object.freeze({ id: 'tycoon_syndicate', name: '星梦银团授信贷', principal: 3000, dailyRate: 0.04, minStar: 2, minZone: 2, desc: '面向二期以上或 ★2 乐园的大额建设银团贷款。' }),
]);
export const loanOf = (id) => PARK_LOANS.find((l) => l.id === id) || null;

export const PATH_KINDS = Object.freeze([
  Object.freeze({ id: 'normal', name: '游客主干道', hint: '游客与员工均可通行' }),
  Object.freeze({ id: 'queue', name: '蜿蜒排队道', hint: '延展骑乘队列容量并叠加景致' }),
  Object.freeze({ id: 'staff', name: '员工专用道', hint: '仅员工通行，游客自动绕避' }),
  Object.freeze({ id: 'fastpass', name: '优享快通道', hint: 'VIP与持证游客 3:1 优先汇入' }),
]);
export const PATH_KIND_IDS = Object.freeze(['normal', 'queue', 'staff', 'fastpass']);

export const CORE_SHELL_COST = 45;
export const CORE_SHELL_THEMES = Object.freeze([
  Object.freeze({ id: 'candy', name: '马卡龙糖果壳', shield: 0.7 }),
  Object.freeze({ id: 'mermaid', name: '人鱼贝壳屋', shield: 0.8 }),
  Object.freeze({ id: 'pirate', name: '海盗木桁架', shield: 0.75 }),
  Object.freeze({ id: 'sky', name: '云霄星穹阁', shield: 0.85 }),
]);
export const CORE_SHELL_SOCKETS = Object.freeze({
  roof: Object.freeze(['dome', 'gable', 'shell_crown', 'sail']),
  sign: Object.freeze(['neon', 'wood', 'pearl', 'star']),
  trim: Object.freeze(['ribbon', 'coral', 'lantern', 'brass']),
  wall: Object.freeze([0, 1]),
});
export const CORE_SHELL_LABELS = Object.freeze({
  r: Object.freeze({ dome: '马卡龙穹顶', gable: '海风人字顶', shell_crown: '贝壳皇冠顶', sail: '帆影尖顶' }),
  s: Object.freeze({ neon: '霓虹星牌', wood: '海湾木牌', pearl: '珍珠徽牌', star: '流星灯牌' }),
  t: Object.freeze({ ribbon: '糖果缎带', coral: '珊瑚花边', lantern: '海港灯串', brass: '黄铜铆钉' }),
  w: Object.freeze({ 0: '敞开亭柱', 1: '防雨半墙' }),
});

export const SHOP_CONDIMENTS = Object.freeze({
  salt: Object.freeze([
    Object.freeze({ level: 0, name: '少盐轻食', priceAdd: 0, thirstAdd: -0.1, desc: '清淡少盐，游客不易口渴' }),
    Object.freeze({ level: 1, name: '标准风味', priceAdd: 0, thirstAdd: 0.15, desc: '标准调味配方' }),
    Object.freeze({ level: 2, name: '🧂 双倍海盐芝士', priceAdd: 4, thirstAdd: 0.65, desc: '浓郁海盐芝士，单份 +4 噗灵且游客吃完立即口渴，联动带动饮品销量翻倍！' }),
  ]),
  ice: Object.freeze([
    Object.freeze({ level: 0, name: '常温去冰', priceAdd: 0, toiletAdd: -0.1, moodAdd: 0, desc: '温和去冰，减少如厕频率' }),
    Object.freeze({ level: 1, name: '标准冰爽', priceAdd: 0, toiletAdd: 0, moodAdd: 2, desc: '标准冰镇口感' }),
    Object.freeze({ level: 2, name: '🧊 满杯碎冰双倍波霸', priceAdd: 4, toiletAdd: 0.35, moodAdd: 5, desc: '加冰加料单杯 +4 噗灵、心情 +5，加速游客如厕需求，联动洗手间创收！' }),
  ]),
  priceTier: Object.freeze([
    Object.freeze({ level: 0, name: '实惠引流（85%）', mult: 0.85, moodAdd: 3 }),
    Object.freeze({ level: 1, name: '黄金标准（100%）', mult: 1.0, moodAdd: 0 }),
    Object.freeze({ level: 2, name: '精品溢价（125%）', mult: 1.25, moodAdd: -2 }),
  ]),
  portionTier: Object.freeze([
    Object.freeze({ level: 0, drinkName: '标准杯', foodName: '标准份', serviceName: '标准档', fairMult: 1.0, toiletAdd: 0, moodAdd: 0 }),
    Object.freeze({ level: 1, drinkName: '超大畅饮桶', foodName: '豪华加量套餐', serviceName: '星级尊享档', fairMult: 1.38, toiletAdd: 0.2, moodAdd: 4 }),
    Object.freeze({ level: 2, drinkName: '星梦派对分享桶', foodName: '皇家双人盛宴桶', serviceName: '皇家典藏档', fairMult: 1.55, toiletAdd: 0.28, moodAdd: 6 }),
  ]),
  cleanTier: Object.freeze([
    Object.freeze({ level: 1, name: '标准日常保洁', fairPrice: 5, speedMult: 1.0, moodAdd: 0 }),
    Object.freeze({ level: 2, name: '✨ 星级香氛高频保洁', fairPrice: 9, speedMult: 1.35, moodAdd: 6 }),
  ]),
  guestArchetypes: Object.freeze([
    Object.freeze({ id: 'family', icon: '👨‍👩‍👧', label: '温馨家庭客', wallet: [150, 190], priceTolerance: 0.85, tolerance: 'gentle', vip: false, preferRides: Object.freeze(['carousel', 'balloon', 'teacup', 'swan', 'ferris']), tiredRate: 1.25, thirstRate: 1.0, initHunger: 0.15, initThirst: 0.15 }),
    Object.freeze({ id: 'thrill', icon: '🎢', label: '青春极限党', wallet: [140, 180], priceTolerance: 0.95, tolerance: 'thrill', vip: false, preferRides: Object.freeze(['coaster', 'pirate', 'swing', 'bumper', 'flume']), tiredRate: 0.9, thirstRate: 1.3, initHunger: 0.2, initThirst: 0.22 }),
    Object.freeze({ id: 'foodie', icon: '🍔', label: '美食漫步客', wallet: [165, 215], priceTolerance: 1.05, tolerance: 'balanced', vip: false, preferRides: Object.freeze(['teacup', 'carousel', 'swan', 'flume']), tiredRate: 1.0, thirstRate: 1.15, initHunger: 0.42, initThirst: 0.38 }),
    Object.freeze({ id: 'couple', icon: '💑', label: '浪漫情侣客', wallet: [185, 240], priceTolerance: 1.15, tolerance: 'balanced', vip: false, preferRides: Object.freeze(['ferris', 'swan', 'carousel', 'teacup']), tiredRate: 0.95, thirstRate: 1.0, initHunger: 0.18, initThirst: 0.2 }),
    Object.freeze({ id: 'vip', icon: '👑', label: '优速通贵宾', wallet: [260, 360], priceTolerance: 1.28, tolerance: 'thrill', vip: true, preferRides: Object.freeze(['coaster', 'ferris', 'swing', 'pirate', 'bumper']), tiredRate: 0.85, thirstRate: 1.05, initHunger: 0.15, initThirst: 0.18 }),
  ]),
  MARKETING_CAMPAIGNS: Object.freeze({
    family_week: Object.freeze({ id: 'family_week', name: '🎈亲子欢乐嘉年华', cost: 40, duration: 120, targetArchetype: 'family', spawnMult: 1.35, priceToleranceBonus: 0.2, prestigeBonus: 25 }),
    thrill_night: Object.freeze({ id: 'thrill_night', name: '🎢极速尖叫狂欢夜', cost: 55, duration: 120, targetArchetype: 'thrill', spawnMult: 1.4, fastPassBoost: 0.3, prestigeBonus: 35 }),
    hanabi_gala: Object.freeze({ id: 'hanabi_gala', name: '🎆星梦花火盛典', cost: 70, duration: 150, targetArchetype: 'couple', spawnMult: 1.45, photoRevenueBoost: 0.35, prestigeBonus: 50 }),
  }),
  DRONE_SHOWS: Object.freeze({
    whale_odyssey: Object.freeze({ id: 'whale_odyssey', name: '🌌星海鲸跃无人机秀', cost: 90, prestigeBonus: 45, happinessBonus: 22, ticketSurgeMult: 1.35 }),
    castle_fantasia: Object.freeze({ id: 'castle_fantasia', name: '🏰暖暖奇想城堡光影秀', cost: 130, prestigeBonus: 65, happinessBonus: 28, ticketSurgeMult: 1.5 }),
    hanabi_symphony: Object.freeze({ id: 'hanabi_symphony', name: '🎆盛夏花火无人机交响', cost: 110, prestigeBonus: 55, happinessBonus: 25, ticketSurgeMult: 1.42 }),
  }),
  MASCOT_ENTERTAINERS: Object.freeze({
    king_momo: Object.freeze({ id: 'king_momo', name: '🐱大喵国王迎宾巡游', wage: 35, queuePatienceBoost: 0.35, photoRevenue: 18 }),
    star_bunny: Object.freeze({ id: 'star_bunny', name: '🐰星梦兔女郎互动', wage: 30, queuePatienceBoost: 0.28, photoRevenue: 15 }),
    clockwork_knight: Object.freeze({ id: 'clockwork_knight', name: '🤖发条骑士团乐队', wage: 40, queuePatienceBoost: 0.4, photoRevenue: 22 }),
  }),
  campaignOf: (id) => SHOP_CONDIMENTS.MARKETING_CAMPAIGNS[id] || null,
  droneShowOf: (id) => SHOP_CONDIMENTS.DRONE_SHOWS[id] || null,
  mascotOf: (id) => SHOP_CONDIMENTS.MASCOT_ENTERTAINERS[id] || null,
});

export const PARK_CHALLENGES = Object.freeze([
  Object.freeze({
    id: 'ch_layout', icon: '🗺️', name: '创世总规划师', coins: 260, tickets: 25,
    desc: '自由移动或旋转任意游乐设施（或切换一套大师布局蓝图），并铺设至少 8 格游园步道。',
  }),
  Object.freeze({
    id: 'ch_street', icon: '🍔', name: '海湾黄金美食街', coins: 320, tickets: 30,
    desc: '在园区内摆放至少 4 座商业摊位或服务设施，并调配小卖部特色配料或更换任意设施霓虹涂装。',
  }),
  Object.freeze({
    id: 'ch_scenery', icon: '🌸', name: '梦幻造景艺术家', coins: 380, tickets: 40,
    desc: '摆放至少 10 件主题景物或特技机关，将任一游乐设施的综合景观评级提升至 65 分以上。',
  }),
  Object.freeze({
    id: 'ch_ops', icon: '⚙️', name: '星光金牌运营官', coins: 450, tickets: 45,
    desc: '雇佣至少 2 名园区专职员工，并开启任意游乐设施的优速通或动力档位改装。',
  }),
  Object.freeze({
    id: 'ch_tracks', icon: '🎢', name: '王牌轨道总工程师', coins: 520, tickets: 55,
    desc: '累计进舱游玩任意游乐设施满 3 次，或完成自建水道/过山车试车认证。',
  }),
  Object.freeze({
    id: 'ch_empire', icon: '👑', name: '星梦海湾大亨', coins: 880, tickets: 90,
    desc: '扩建开启任意新分岛（或乐园达到 ★3 星级），且离园游客满意度达到 65% 以上。',
  }),
]);
export const challengeOf = (id) => PARK_CHALLENGES.find((c) => c.id === id) || null;

// —— 小镇常住居民游园同乘伙伴（与暖暖和大喵同行游园、共同上座并给奖券加成） ——
export const PARK_COMPANIONS = Object.freeze([
  Object.freeze({
    id: 'man', name: '小满', icon: '🥐', title: '面包店元气学徒', look: 0,
    fav: Object.freeze(['teacup', 'carousel']), bonusTickets: 3, favBonus: 6,
    line: '刚出炉的黄油可颂配马卡龙转转杯，今天甜度翻倍啦！',
    desc: '同乘全项目结算额外 +3 张奖券；坐【转转杯/旋转木马】额外 +6 张奖券并涨小满好感。',
  }),
  Object.freeze({
    id: 'he', name: '青禾', icon: '🌱', title: '花语小筑花农', look: 1,
    fav: Object.freeze(['swan', 'ferris']), bonusTickets: 3, favBonus: 6,
    line: '海湾的风带着潮汐与花香，坐上天鹅船慢慢看风景吧。',
    desc: '同乘全项目结算额外 +3 张奖券；坐【翡翠天鹅船/摩天轮】额外 +6 张奖券并涨青禾好感。',
  }),
  Object.freeze({
    id: 'xu', name: '阿絮', icon: '🧵', title: '星梦裁缝铺品鉴家', look: 2,
    fav: Object.freeze(['ferris', 'carousel']), bonusTickets: 3, favBonus: 6,
    line: '摩天轮最高处的星光，恰好能映亮你身上的衣裳。',
    desc: '同乘全项目结算额外 +3 张奖券；坐【星梦摩天轮/旋转木马】额外 +6 张奖券并涨阿絮好感。',
  }),
  Object.freeze({
    id: 'shi', name: '石头', icon: '🎣', title: '悠然钓场沉默钓客', look: 3,
    fav: Object.freeze(['pirate', 'flume']), bonusTickets: 3, favBonus: 6,
    line: '抓稳扶手。这海盗船的浪头，比钓场的大鱼还有劲。',
    desc: '同乘全项目结算额外 +3 张奖券；坐【摇摆海盗船/贝壳漂流】额外 +6 张奖券并涨石头好感。',
  }),
  Object.freeze({
    id: 'nuo', name: '小桃', icon: '🎀', title: '暖暖头号追光迷妹', look: 4,
    fav: Object.freeze(['balloon', 'bumper']), bonusTickets: 3, favBonus: 6,
    line: '哇！能和暖暖还有大喵坐同一辆车，我要画进手账头版！',
    desc: '同乘全项目结算额外 +3 张奖券；坐【云朵打气球/海湾碰碰船】额外 +6 张奖券并涨小桃好感。',
  }),
  Object.freeze({
    id: 'qi', name: '七弦', icon: '🪕', title: '数到第七颗星的诗人', look: 5,
    fav: Object.freeze(['coaster', 'swing']), bonusTickets: 3, favBonus: 6,
    line: '俯冲穿破彩虹环的那一拍，恰好是海湾夜曲的最高音！',
    desc: '同乘全项目结算额外 +3 张奖券；坐【海豚过山车/高空飞椅塔】额外 +6 张奖券并涨七弦好感。',
  }),
]);
export const companionOf = (id) => PARK_COMPANIONS.find((c) => c.id === id) || null;

// —— 嘉年华街机游艺快闪擂台（兑奖亭与总控台可随玩随赢奖券） ——
export const PARK_ARCADE_GAMES = Object.freeze([
  Object.freeze({
    id: 'ringtoss', icon: '🎯', name: '星光套圈王', cost: 60, minTickets: 14, maxTickets: 28,
    desc: '瞄准海湾金鹅颈抛投发光彩圈，每局稳赢 14～28 张欢庆奖券！',
  }),
  Object.freeze({
    id: 'whack', icon: '🔨', name: '海盗打地鼠', cost: 80, minTickets: 18, maxTickets: 36,
    desc: '锤击冒头的独眼海盗蟹守护宝藏箱，每局稳赢 18～36 张欢庆奖券！',
  }),
  Object.freeze({
    id: 'fortune', icon: '🎡', name: '大喵幸运大转盘', cost: 100, minTickets: 24, maxTickets: 52,
    desc: '转动星梦黄金大奖盘冲击头奖，每局稳赢 24～52 张欢庆奖券！',
  }),
]);
export const arcadeOf = (id) => PARK_ARCADE_GAMES.find((a) => a.id === id) || null;

// —— 进舱手感判定与景点静态表 ——

// 旋转木马：gap 是木马与金环臂的角度差（弧度），bob 是木马起伏高度（-1 低 ~ 1 高）。
export const RING_WINDOW = 0.32;
export function judgeRing(gap, bob) {
  if (Math.abs(gap) > RING_WINDOW) return 'miss';
  if (bob >= 0.75) return 'perfect';
  if (bob >= 0.35) return 'good';
  return 'miss';
}
export const RING_POINTS = Object.freeze({ perfect: 100, good: 50, miss: 0 });

// 海盗船：单摆。push 为 -1 / 0 / 1（按住左 / 不按 / 按住右），顺着摆动方向按才加力，逆着按会拖慢。
export const SWING = Object.freeze({
  g: 4.2,
  damp: 0.12,
  pump: 0.5,
  maxAmp: (88 * Math.PI) / 180,
  max: (88 * Math.PI) / 180,
  bellAmp: (80 * Math.PI) / 180,
  resetAmp: (45 * Math.PI) / 180,
});
export function createSwing() {
  return { a: (30 * Math.PI) / 180, v: 0, amp: (30 * Math.PI) / 180 };
}
export function stepSwing(sw, dt, push = 0) {
  const along = push !== 0 && Math.sign(push) === Math.sign(sw.v) ? 1 : push !== 0 ? -0.6 : 0;
  const acc = -SWING.g * Math.sin(sw.a) - SWING.damp * sw.v + along * SWING.pump * Math.sign(sw.v || push);
  sw.v += acc * dt;
  sw.a += sw.v * dt;
  if (Math.abs(sw.a) > SWING.maxAmp) {
    sw.a = clamp(sw.a, -SWING.maxAmp, SWING.maxAmp);
    sw.v = 0;
  }
  sw.amp = Math.max(Math.abs(sw.a), sw.amp * Math.exp(-dt * 0.35));
  return sw;
}
// 敲钟：摆幅够大、而且正处在最高点附近（速度接近 0）。
export const canRingBell = (sw) => Math.abs(sw.a) >= SWING.bellAmp && Math.abs(sw.v) < 0.7;
export function ringBell(sw) {
  sw.a = Math.sign(sw.a) * SWING.resetAmp;
  sw.v = 0;
  sw.amp = SWING.resetAmp;
  return sw;
}

// 转转杯：茶杯在半径 R 的圆上，接住判定只看角度差。
export const CUP_CATCH = 0.42;
export const angleGap = (a, b) => {
  const d = ((a - b) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  return d;
};
export const SWEETS = Object.freeze([
  { id: 'macaron', name: '草莓马卡龙', points: 40, color: '#ff9fb8', weight: 6 },
  { id: 'pudding', name: '流心布丁', points: 70, color: '#ffd46a', weight: 3 },
  { id: 'gold', name: '黄金马卡龙', points: 150, color: '#ffc93c', weight: 1 },
]);
export function pickSweet(r) {
  const total = SWEETS.reduce((n, s) => n + s.weight, 0);
  let x = r * total;
  for (const s of SWEETS) {
    if ((x -= s.weight) < 0) return s;
  }
  return SWEETS[0];
}

// 打气球：连击加成，最多 ×3。
export const BALLOONS = Object.freeze({ plain: 10, gold: 50, rainbow: 20 });
export const comboMult = (combo) => Math.min(3, 1 + Math.floor(combo / 5) * 0.5);

// 新增三座游乐设施手感参数（翡翠天鹅船、星际高空飞椅塔、海湾碰碰船）
export const SWAN_BOAT = Object.freeze({
  speed: 4.2, boostSpeed: 7.4, turnRate: 2.4, lanternPoints: 65, duckBonus: 25,
});
export const HIGH_SWING = Object.freeze({
  ringPoints: 85, stormPenalty: 30,
});
export const BUMPER_BOAT = Object.freeze({
  speed: 4.8, dashSpeed: 9.2, bumpPoints: 70, chestPoints: 120,
});

// 摩天轮望远镜：海上彩蛋，角度是相对摩天轮中心的方位（弧度），高度是世界坐标 y。
export const PARK_SIGHTS = Object.freeze([
  { id: 'whale', name: '喷水的大座头鲸', line: '远海有一道水柱，原来是鲸鱼在打招呼。' },
  { id: 'otter', name: '抱贝壳的海獭', line: '礁石上的海獭抱着贝壳，翻了个身。' },
  { id: 'lighthouse', name: '灯塔上的猫', line: '灯塔顶上蹲着一只猫，正在看海鸥。' },
  { id: 'dolphin', name: '跃出水面的海豚', line: '一只粉色小海豚跳了起来。' },
  { id: 'sailboat', name: '星星帆船', line: '帆上画着星星的小船，慢慢往远处开。' },
  { id: 'bottle', name: '漂流瓶', line: '浪里漂着一只瓶子，里面好像有信。' },
  { id: 'gull', name: '木桩上的海鸥', line: '海鸥站在木桩上，一动也不动。' },
  { id: 'turtle', name: '晒背的海龟', line: '海龟浮在水面上晒太阳。' },
]);

// Phase 3 游客小队原型（小队协同寻路与 EFN / 消费偏好基线）
export const GROUP_ARCHETYPES = Object.freeze([
  Object.freeze({
    id: 'family', name: '家庭亲子团', icon: '👨‍👩‍👧',
    size: Object.freeze([2, 3]), efnTarget: Object.freeze({ e: 5.2, f: 2.2, n: 2.0 }),
    speedMult: 0.94, spendMult: 1.1, priceTol: 1.12, giftWeight: 1.3,
    pickyIce: true, patience: 1.05, litterProb: 0.08,
  }),
  Object.freeze({
    id: 'teens', name: '青春好友团', icon: '🧑‍🎤',
    size: Object.freeze([3, 4]), efnTarget: Object.freeze({ e: 8.2, f: 5.5, n: 4.5 }),
    speedMult: 1.08, spendMult: 0.95, priceTol: 0.92, giftWeight: 0.85,
    pickyIce: false, patience: 0.82, litterProb: 0.24,
  }),
  Object.freeze({
    id: 'couple', name: '浪漫情侣组', icon: '💑',
    size: Object.freeze([2, 2]), efnTarget: Object.freeze({ e: 6.2, f: 3.0, n: 2.5 }),
    speedMult: 0.98, spendMult: 1.22, priceTol: 1.18, giftWeight: 1.45,
    pickyIce: true, patience: 1.08, litterProb: 0.06,
  }),
  Object.freeze({
    id: 'vip_town', name: '小镇熟客团', icon: '🌟',
    size: Object.freeze([2, 3]), efnTarget: Object.freeze({ e: 6.8, f: 3.5, n: 3.0 }),
    speedMult: 1.02, spendMult: 1.32, priceTol: 1.26, giftWeight: 1.5,
    pickyIce: false, patience: 1.15, litterProb: 0.04,
  }),
]);

export const groupArchetypeOf = (id) => GROUP_ARCHETYPES.find((g) => g.id === id) || GROUP_ARCHETYPES[0];

const QUALITY_CROWD_CAPS = Object.freeze({ low: 45, mid: 80, medium: 80, high: 120, ultra: 120 });

// 根据画质档位（low/mid/high -> 45/80/120）或乐园品质分（0~100）计算在园客流上限
export function crowdCapForQuality(q = 'low') {
  if (typeof q === 'string') {
    const key = q.trim().toLowerCase();
    if (key in QUALITY_CROWD_CAPS) return QUALITY_CROWD_CAPS[key];
  }
  const safe = Number.isFinite(Number(q)) ? Math.max(0, Number(q)) : 26.5;
  return Math.max(18, Math.min(120, Math.round(18 + safe * 1.02)));
}

// 游客抱怨/瓶颈心声对应的可执行经营整改入口（tab 严格对齐 park-control CONTROL_TABS）
export const THOUGHT_ACTIONS = Object.freeze({
  pricier: Object.freeze({ tab: 'shops', actionLabel: '调低单店售价', category: 'price', tip: '单店或单项目定价高于客群心理预期，建议适当下调价格或升级配料档位' }),
  gate_pricier: Object.freeze({ tab: 'all', actionLabel: '调整大门票价', category: 'price', tip: '入园大门票挤压了游客园内消费弹性，建议适当降价或开启宣传活动' }),
  highfee: Object.freeze({ tab: 'shops', actionLabel: '调整票价档位', category: 'price', tip: '部分设施收费偏高，游客改选高性价比项目' }),
  gatefee: Object.freeze({ tab: 'all', actionLabel: '下调大门票价', category: 'price', tip: '入园门票超出小队承受线，导致大门劝退率升高' }),
  no_cash: Object.freeze({ tab: 'shops', actionLabel: '增设贝壳提款机', category: 'cash', tip: '游客零花钱见底无法消费，建议沿主路布置贝壳提款机 sv_atm 并稳住满意度' }),
  queue: Object.freeze({ tab: 'rides', actionLabel: '加设排队道或分流', category: 'queue', tip: '热门项目排队偏长，建议铺设蜿蜒排队道、快通道或同区加建设施' }),
  queuefull: Object.freeze({ tab: 'rides', actionLabel: '扩展排队区', category: 'queue', tip: '排队区已满员溢出，建议延长 queue 队列道或适当提价分流' }),
  crowded: Object.freeze({ tab: 'links', actionLabel: '拓宽环形步道', category: 'flow', tip: '局部步道人流密度偏高，建议并排加宽步道并构建环形分流路线' }),
  picky_ice: Object.freeze({ tab: 'shops', actionLabel: '调整饮品加冰量', category: 'ops', tip: '非酷暑天气加全冰饮品令亲子与情侣客群嫌凉，建议切回微冰或正常冰' }),
  salty: Object.freeze({ tab: 'shops', actionLabel: '搭配清凉饮品店', category: 'ops', tip: '高盐小食显著推高口渴度，就近搭配奶茶冷饮店可提升二阶连带消费' }),
  dirty_toilet: Object.freeze({ tab: 'all', actionLabel: '增派清洁工保洁', category: 'clean', tip: '洗手间脏污值偏高影响口碑，建议雇佣清洁工或提升洗手间保洁档位' }),
  dirty: Object.freeze({ tab: 'all', actionLabel: '增派清洁工清扫', category: 'clean', tip: '地面垃圾散落较多，建议补齐垃圾桶并增派清洁工巡检' }),
  breakdown: Object.freeze({ tab: 'all', actionLabel: '派遣技工检修', category: 'ops', tip: '设施磨损过重或停机故障，建议增派机械师并在设施栏执行翻新大修' }),
  broken: Object.freeze({ tab: 'all', actionLabel: '立即大修营业', category: 'ops', tip: '设施正处于停机检修状态，完成大修即可恢复接待' }),
  thirsty: Object.freeze({ tab: 'shops', actionLabel: '增设饮品摊位', category: 'supply', tip: '园内口渴需求攀升，建议沿主干道增建奶茶/冷饮商铺' }),
  hungry: Object.freeze({ tab: 'shops', actionLabel: '增设美食汉堡店', category: 'supply', tip: '游客饱腹需求上升，建议补充小食或甜品商铺' }),
  toilet: Object.freeze({ tab: 'shops', actionLabel: '增建海星洗手间', category: 'supply', tip: '饮食后如厕需求集中释放，建议在餐饮区附近增设洗手间' }),
  tired: Object.freeze({ tab: 'links', actionLabel: '补设海边长椅', category: 'supply', tip: '长途游园体力下降，建议沿路增设长椅或提供高配大杯能量饮' }),
  nausea: Object.freeze({ tab: 'shops', actionLabel: '配置长椅与洗手间', category: 'ops', tip: '高刺激项目后晕眩升高，出口旁搭配长椅与洗手间可迅速缓和' }),
  closed: Object.freeze({ tab: 'shops', actionLabel: '增派商铺售货员', category: 'ops', tip: '售货员休息中或暂未驻守，增聘机动售货员可保持店铺全天营业' }),
  pickpocket: Object.freeze({ tab: 'shops', actionLabel: '增派治安官与监控', category: 'ops', tip: '高客流区出现扒手，请雇佣海湾治安官并布设 CCTV 监控桩' }),
  vandal: Object.freeze({ tab: 'shops', actionLabel: '巡逻维稳与检修', category: 'ops', tip: '低心情游客损毁设施产生负向辐射，请派遣治安官巡防与机械师修复' }),
  resign: Object.freeze({ tab: 'shops', actionLabel: '补建员工休息室', category: 'ops', tip: '员工过劳且无休息室回血已罢工离职，请尽快建造星湾员工休息室' }),
});

// —— Phase 4 纯数据结构标准化与校验（零 DOM/循环依赖） ——
const POISON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_STAFF_COUNT = 24;
const VALID_ROLES = new Set(STAFF_ROLES.map((r) => r.id));
export const STAFF_STATES = Object.freeze(['working', 'seek_rest', 'resting', 'strike', 'resigned']);
const VALID_STATES = new Set(STAFF_STATES);
const VALID_ADDONS = new Set(STAFFROOM_ADDONS.map((a) => a.id));
const VALID_ROSTERS = new Set(WORK_ROSTERS.map((w) => w.id));
const VALID_CAREERS = new Set(CAREER_TIERS.map((c) => c.id));
const SAFE_ID_RE = /^[a-zA-Z0-9_:-]{1,64}$/;
const SAFE_ROSTER_RE = /^[a-zA-Z0-9_-]{1,32}$/;

const isSafePlainDict = (obj) => {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  return !Object.getOwnPropertyNames(obj).some((k) => POISON_KEYS.has(k));
};
const isSafeId = (id, re = SAFE_ID_RE) => typeof id === 'string' && !POISON_KEYS.has(id) && re.test(id);
const clampNum = (v, lo, hi, fb) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : fb);

export function validStaffList(list) {
  if (!Array.isArray(list) || list.length > MAX_STAFF_COUNT) return false;
  const seen = new Set();
  for (const m of list) {
    if (!isSafePlainDict(m) || !isSafeId(m.uid) || seen.has(m.uid)) return false;
    seen.add(m.uid);
    if (!VALID_ROLES.has(m.role) || !Number.isSafeInteger(m.lv) || m.lv < 1 || m.lv > 5) return false;
    if (!Number.isFinite(m.energy) || m.energy < 0 || m.energy > 100) return false;
    if (!Number.isFinite(m.happy) || m.happy < 0 || m.happy > 100) return false;
    if (!isSafeId(m.rosterId, SAFE_ROSTER_RE)) return false;
    if (!VALID_STATES.has(m.state)) return false;
    if (m.shopUid !== null && m.shopUid !== undefined && !isSafeId(m.shopUid)) return false;
  }
  return true;
}

export function normalizeStaffList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const m of raw) {
    if (out.length >= MAX_STAFF_COUNT || !isSafePlainDict(m)) continue;
    const role = VALID_ROLES.has(m.role) ? m.role : null;
    if (!role) continue;
    const uid = isSafeId(m.uid) ? m.uid : `staff_${role}_${out.length + 1}`;
    if (seen.has(uid)) continue;
    seen.add(uid);
    const lv = Math.max(1, Math.min(5, Math.round(Number(m.lv) || 1)));
    const energy = Math.round(clampNum(m.energy, 0, 100, 100) * 10) / 10;
    const happy = Math.round(clampNum(m.happy, 0, 100, 85) * 10) / 10;
    const rosterId = isSafeId(m.rosterId, SAFE_ROSTER_RE) ? m.rosterId : 'all';
    const state = VALID_STATES.has(m.state) ? m.state : 'working';
    const shopUid = isSafeId(m.shopUid) ? m.shopUid : null;
    out.push({ uid, role, lv, energy, happy, rosterId, state, shopUid });
  }
  return out;
}

export function syncLegacyStaffCounts(staffList = []) {
  const out = {};
  for (const m of staffList) {
    if (!m || m.state === 'resigned' || !VALID_ROLES.has(m.role)) continue;
    const lv = Math.max(1, Math.min(5, Math.round(Number(m.lv) || 1)));
    if ((out[m.role] || 0) < lv) out[m.role] = lv;
  }
  return out;
}

export function syncStaffListFromLegacy(ops = {}) {
  const base = Array.isArray(ops?.staffList) ? normalizeStaffList(ops.staffList) : [];
  const legacy = isSafePlainDict(ops?.staff) ? ops.staff : {};
  const existingRoles = new Set(base.filter((m) => m.state !== 'resigned').map((m) => m.role));
  for (const role of STAFF_ROLES) {
    if (base.length >= MAX_STAFF_COUNT) break;
    const lv = Number(legacy[role.id]) || 0;
    if (lv >= 1 && !existingRoles.has(role.id)) {
      let idx = 1;
      let uid = `staff_${role.id}_${idx}`;
      while (base.some((m) => m.uid === uid)) { idx++; uid = `staff_${role.id}_${idx}`; }
      base.push({
        uid, role: role.id, lv: Math.max(1, Math.min(5, Math.round(lv))),
        energy: 100, happy: 85, rosterId: 'all', state: 'working', shopUid: null,
      });
    }
  }
  return base;
}

export function validStaffroomAddons(raw) {
  if (!isSafePlainDict(raw)) return false;
  const entries = Object.entries(raw);
  if (entries.length > 24) return false;
  return entries.every(([k, v]) => isSafeId(k) && VALID_ADDONS.has(v));
}

export function normalizeStaffroomAddons(raw) {
  if (!isSafePlainDict(raw)) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (isSafeId(k) && VALID_ADDONS.has(v) && v !== 'none') out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

export function validDamagedScenery(raw) {
  if (!isSafePlainDict(raw)) return false;
  const entries = Object.entries(raw);
  if (entries.length > 64) return false;
  return entries.every(([k, v]) => isSafeId(k) && Number.isSafeInteger(v) && v >= 1 && v <= 5);
}

export function normalizeDamagedScenery(raw) {
  if (!isSafePlainDict(raw)) return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (isSafeId(k) && Number(v) >= 1) out[k] = Math.max(1, Math.min(5, Math.round(Number(v))));
  }
  return Object.keys(out).length ? out : null;
}

export function validCareerClaims(raw) {
  if (!Array.isArray(raw) || raw.length > CAREER_TIERS.length) return false;
  const seen = new Set();
  return raw.every((id) => typeof id === 'string' && VALID_CAREERS.has(id) && !seen.has(id) && seen.add(id));
}

export function normalizeCareerClaims(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [...new Set(raw.filter((id) => VALID_CAREERS.has(id)))];
  return out.length ? out : null;
}

export function validCustomRosters(raw) {
  if (!Array.isArray(raw) || raw.length > 12) return false;
  const seen = new Set();
  for (const c of raw) {
    if (!isSafePlainDict(c) || !isSafeId(c.id, SAFE_ROSTER_RE) || VALID_ROSTERS.has(c.id) || seen.has(c.id)) return false;
    seen.add(c.id);
    if (!Number.isFinite(c.x) || Math.abs(c.x) > 60 || !Number.isFinite(c.z) || Math.abs(c.z) > 60) return false;
    if (!Number.isFinite(c.r) || c.r < 4 || c.r > 40) return false;
  }
  return true;
}

export function normalizeCustomRosters(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  const seen = new Set();
  for (const c of raw) {
    if (out.length >= 12 || !isSafePlainDict(c) || !isSafeId(c.id, SAFE_ROSTER_RE)) continue;
    if (VALID_ROSTERS.has(c.id) || seen.has(c.id)) continue;
    const x = Number(c.x), z = Number(c.z), r = Number(c.r);
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(r)) continue;
    seen.add(c.id);
    out.push({ id: c.id, x: Math.max(-60, Math.min(60, Math.round(x * 10) / 10)), z: Math.max(-60, Math.min(60, Math.round(z * 10) / 10)), r: Math.max(4, Math.min(40, Math.round(r * 10) / 10)) });
  }
  return out.length ? out : null;
}
