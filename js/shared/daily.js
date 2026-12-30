// 每日订单的共享内容与字段约定。旧入口 live/data.js 会继续转出这些对象。
// ID、目标档位、奖励及表内顺序都属于现有玩法；顺序会影响日期种子的抽取结果。
import { totalShifts } from './shift-progress.js';

/**
 * @typedef {'score' | 'stat' | 'endless'} DailyTaskType
 * @typedef {object} DailyDefinition
 * @property {string} id 稳定存档 ID。
 * @property {string} text 包含 {n} 的订单文案。
 * @property {DailyTaskType} type
 * @property {number[]} n 0–9、10–39、40 次及以上游玩的目标。
 * @property {number} reward 整数金币奖励。
 * @property {string} [shop] score 订单对应店铺。
 * @property {string} [stat] stat 订单对应累计统计。
 * @property {string} [poster] 委托署名。
 * @property {string} [story] 订单背景便签。
 */

/**
 * @typedef {object} DailyRecord
 * @property {string} id
 * @property {number} n 正整数目标。
 * @property {number} base 非负整数统计基线。
 * @property {number} prog 非负进度；只有 endless 可以为小数秒。
 * @property {boolean | 0 | 1} claimed 保留旧档兼容的领取标记。
 */

/** @type {DailyDefinition[]} */
export const DAILY_POOL = [
  { id: 'd_cafe', text: '在甜心咖啡屋单局营业额达到 {n}', type: 'score', shop: 'cafe', n: [120, 180, 260], reward: 120,
    poster: '甜心咖啡屋 · 店长备忘', story: '「今日焦糖玛奇朵与草莓巴菲点单率激增。请值班店员系好甜美围裙，别让刚烘好的咖啡豆冷掉。」' },
  { id: 'd_flower', text: '在花语小筑单局营业额达到 {n}', type: 'score', shop: 'flower', n: [100, 160, 230], reward: 120,
    poster: '花语小筑 · 晨间黑板', story: '「晨露未干时的花材最精神。无论是探病的小苍兰还是告白的粉玫瑰，都拜托你把心意妥帖地系进丝带里。」' },
  { id: 'd_tailor', text: '在星梦裁缝铺单局营业额达到 {n}', type: 'score', shop: 'tailor', n: [100, 150, 200], reward: 120,
    poster: '星梦裁缝铺 · 急件工单', story: '「晚宴季将至，客人们都在等合身的礼服。听准节拍器落针，让每一寸丝绸都在剪刀下焕发光彩。」' },
  { id: 'd_fish', text: '在悠然钓场钓到 {n} 条鱼', type: 'stat', stat: 'fish_caught', n: [4, 6, 9], reward: 110,
    poster: '悠然钓场 · 鱼篓征集', story: '「今晚小镇食堂想熬一锅奶白鲜鱼汤。石头说他今天手气欠佳，这篓鲜活水产就仰仗你的鱼竿了。」' },
  { id: 'd_harvest', text: '收获作物或摘果子 {n} 次', type: 'stat', stat: 'harvested', n: [6, 10, 16], reward: 90,
    poster: '果蔬集市 · 鲜货登记', story: '「带着泥土香气的蔬菜和刚下枝头的鲜果最受主妇们欢迎。快去后院看看，成熟的庄稼可不等人。」' },
  { id: 'd_fruit', text: '摘 {n} 个果子', type: 'stat', stat: 'fruits', n: [2, 3, 5], reward: 100,
    poster: '烘焙工坊 · 果酱采购单', story: '「小满准备试做新一季的水果塔与果酱夹心，正急需一批树上自然熟透、咬下去汁水四溢的鲜果。」' },
  { id: 'd_req', text: '完成 {n} 个居民委托', type: 'stat', stat: 'reqs', n: [1, 2, 3], reward: 140,
    poster: '小镇互助会 · 公告栏', story: '「邻里之间搭一把手，日子就会像烤红薯一样热乎起来。去看看哪家门口正盼着你的身影吧。」' },
  { id: 'd_talk', text: '和居民聊天 {n} 次', type: 'stat', stat: 'npc_talk', n: [3, 5, 8], reward: 60,
    poster: '云游诗人 · 采风手记', story: '「问候是小镇最动听的早安曲。走过樱花巷与广场时，不妨停下脚步，听听大家今天又有什么新鲜事。」' },
  { id: 'd_stage', text: '关卡模式过 {n} 关（可重打）', type: 'stat', stat: 'stage_clears', n: [1, 2, 3], reward: 150,
    poster: '商业街公会 · 进阶考核', story: '「想要把店铺经营得行云流水，离不开日复一日的基本功演练。重温经典关卡，磨炼最默契的营业手感。」' },
  { id: 'd_endless', text: '无尽模式坚持 {n} 秒', type: 'endless', n: [60, 90, 150], reward: 150,
    poster: '商业街公会 · 巅峰耐力赛', story: '「当晚高峰的客流如潮水般涌来，唯有眼疾手快、临危不乱的金牌店长，才能在倒计时的嘀嗒声里创造奇迹。」' },
  { id: 'd_wish', text: '对喷泉许愿 {n} 次', type: 'stat', stat: 'wishes', n: [2, 3, 5], reward: 50,
    poster: '中心广场 · 守泉人', story: '「清澈的泉水收纳着整座小镇的期盼。轻轻合十双手，把今天的小确幸与明日的心愿一同托付给涟漪吧。」' },
  { id: 'd_decor', text: '摆放 {n} 件家具', type: 'stat', stat: 'placed', n: [1, 2, 3], reward: 80,
    poster: '生活美学社 · 温馨倡议', story: '「挪一挪沙发的位置，或是添一盏暖黄的落地灯。房间里的每一次小小改变，都是对生活郑重的告白。」' },
];

/**
 * 后来开放的店铺与场所。它们不进上面的日期种子洗牌，旧日期抽到的三张单保持原样；
 * 当天另掷一次，把同类型的那张换成这里的单。needs 对应的地方没开放时不会抽到。
 * @type {(DailyDefinition & {needs?: string})[]}
 */
export const DAILY_EXTRAS = [
  { id: 'd_bistro', text: '在奇妙料理屋单局营业额达到 {n}', type: 'score', shop: 'bistro', n: [60, 100, 140], reward: 120,
    poster: '奇妙料理屋 · 传菜铃', story: '「灶台都热好了，就等一位敢同时盯三口锅的人。切菜别急，出餐别慢，剩下的交给香味。」' },
  { id: 'd_bakery', text: '在面包房单局营业额达到 {n}', type: 'score', shop: 'bakery', n: [120, 180, 240], reward: 120, needs: 'bakery',
    poster: '面包房 · 清晨炉火', story: '「第一炉面包出来的时候，整条街都会醒。看准金黄的那一刻，别让它再多待一秒。」' },
  { id: 'd_dye', text: '在奇想染坊完整玩 {n} 局', type: 'stat', stat: 'dye_plays', n: [1, 2, 3], reward: 120,
    poster: '奇想染坊 · 晾布架', story: '「晾布架又空出来了。红的蓝的都好，把今天的心情染上去，晚上就能在风里看见它。」' },
  { id: 'd_park', text: '在星梦游乐园玩 {n} 次游乐设施', type: 'stat', stat: 'park_rides', n: [1, 2, 3], reward: 110,
    poster: '星梦游乐园 · 售票亭', story: '「今天风不大，天鹅船和旋转木马都擦得锃亮。来坐一趟吧，笑声就是最好的门票。」' },
];

export const DAILY_TASK_COUNT = 3;
// 订单目标按累计游玩分三档变难（n[0..2]），奖励随档位同步上调，避免老玩家做更难的单却拿新手奖励。
// 档位由当天记录的目标值反推，不额外存档。
export const DAILY_REWARD_SCALE = [1, 1.5, 2];
/** 按累计游玩局数分档：<10 新手、<40 熟手、其余老手。每日订单、七日签到与周末集市共用这一档。 */
export const playTier = (plays) => (plays < 10 ? 0 : plays < 40 ? 1 : 2);
/** 旧档可能只有各店 plays，取两者较大值，与每日订单出题一致。 */
export const playsOf = (state, getStat) => Math.max(getStat('plays'), totalShifts(state));
/** 签到、集市的噗灵随档位上调；迎宾补给是全员一致的新手礼，不走这里。 */
export const tierCoins = (coins, plays) => Math.round(coins * DAILY_REWARD_SCALE[playTier(plays)]);
// 宝箱每天附赠一样打工拿不到的东西：慢作物种子或花肥，按日期轮换，开箱前就能在面板上看到。
export const DAILY_CHEST_BONUSES = [
  { kind: 'seed', id: 'rose', n: 2, label: '星光玫瑰种子 ×2' },
  { kind: 'seed', id: 'moonflower', n: 2, label: '月见花种子 ×2' },
  { kind: 'fertilizer', n: 2, label: '有机花肥 ×2' },
  { kind: 'seed', id: 'sunflower', n: 3, label: '向日葵种子 ×3' },
  { kind: 'seed', id: 'cotton', n: 3, label: '暖绒棉花种子 ×3' },
];
export const DAILY_CHEST = {
  need: 3,
  coins: 300,
  note: '做完当天 3 个订单可开',
  story: '由小镇商会会长亲手系上金丝绸带的黄铜礼盒。里面不仅装着沉甸甸的金币酬劳，还夹着一张盖满三枚小红花的感谢卡——谢谢你今天也把暖暖小镇照顾得这么好。'
};

/** @returns {DailyDefinition | undefined} */
export const dailyDefinition = (id) => DAILY_POOL.find((definition) => definition.id === id) || DAILY_EXTRAS.find((definition) => definition.id === id);

/** 当天这条订单落在哪一档；旧档里找不到的目标值按第 0 档。 */
export const dailyTier = (definition, n) => Math.max(0, definition.n.indexOf(n));

// prog 的单位由订单类型决定：无尽是有限非负秒数（可带小数），其余是整数计数。
// 最大值、非负和有限数值仍由通用存档数字校验器检查，不能只检查整数属性。
export const dailyProgressIsInteger = (definition) => definition.type !== 'endless';
