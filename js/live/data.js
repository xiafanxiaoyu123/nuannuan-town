// 新系统的静态数据表（文案、数值初稿）。逻辑不在这里，见 api.js 与 docs/交接文档-新系统.md
// 兼容已有界面/任务聚合器的导入路径；内容唯一维护源在 shared/daily。
export { DAILY_POOL, DAILY_CHEST } from '../shared/daily.js';
export const SIGNIN = [
  { day: 1, coins: 100 }, { day: 2, coins: 150 }, { day: 3, item: 'seed', name: '星光玫瑰种子 ×2', coins: 0 },
  { day: 4, coins: 250 }, { day: 5, item: 'decor', name: '樱花树 ×1', coins: 0 }, { day: 6, coins: 400 },
  { day: 7, item: 'cloth', name: '300 噗灵 + 七日星发夹', coins: 300, big: true },
];

// 关卡特殊规则：每家店几条，关卡 3 / 6 / 9 / 12 固定带一条，其余关卡按日期轮换
export const MODIFIERS = {
  cafe: [
    { id: 'vip', name: '贵客日', tone: '#e9a520', desc: '来的全是贵客：耐心少两成多，付双倍' },
    { id: 'soldout', name: '断货日', tone: '#9a8290', desc: '今天有一样甜点没到货，点到它的客人只能婉拒' },
    { id: 'rush', name: '午高峰', tone: '#f0679a', desc: '前 30 秒客人翻倍涌入，之后恢复正常' },
    { id: 'combo', name: '连击派对', tone: '#a58bea', desc: '连击加成翻倍，但断一次连击扣 10 噗灵' },
    { id: 'sweet_rush', name: '糖霜加倍', tone: '#ff8fb1', desc: '今日甜点现撒双倍糖霜，客人满意度小费提高' },
  ],
  flower: [
    { id: 'wedding', name: '婚礼花季', tone: '#ff8fb1', desc: '精选玫瑰与雏菊，花束报酬 ×1.5' },
    { id: 'weeds', name: '杂草丛生', tone: '#6fcf9f', desc: '棋盘初始生出 6 格杂草，在旁消除清草 +6 分' },
    { id: 'gift', name: '礼盒花季', tone: '#e9a520', desc: '丝带礼盒订单报酬 ×1.3' },
    { id: 'dew', name: '晨露花期', tone: '#7fc4f5', desc: '清晨花材饱满，触发四连与五连特殊花束额外奖励提升' },
  ],
  tailor: [
    { id: 'mirror', name: '镜像谱面', tone: '#7fc4f5', desc: '四条轨道左右镜像' },
    { id: 'long', name: '长针脚日', tone: '#a58bea', desc: '长按音符翻倍，每个 +8 分' },
    { id: 'strict', name: '高定工坊', tone: '#f0679a', desc: '只有 Perfect 计分，但每个 Perfect 分数 ×1.6' },
  ],
  fish: [
    { id: 'storm', name: '暴风潮', tone: '#5fa8ee', desc: '水下游鱼快三成半，渔获卖价 ×1.5' },
    { id: 'treasure', name: '沉船秘宝', tone: '#e9a520', desc: '每波鱼群多带一只珍珠宝箱和一颗深海星钻' },
    { id: 'calm', name: '风平浪静', tone: '#6fcf9f', desc: '海面平静，水下游鱼慢三成，更好瞄准' },
    { id: 'golden_tide', name: '暖潮回游', tone: '#f6a56b', desc: '暖流经过深海渔场，每钩渔获收入 +35%' },
  ],
};

// 面包房沿用同一套关卡规则入口
// 面包房与奇妙料理屋沿用同一套关卡规则入口
MODIFIERS.bistro = [
  // 只在关卡模式（格子厨房 kitchen-rush）生效；效果写在 kitchen-rush-core.js 的 KR_MODS
  { id: 'rush_hour', name: '午市爆单', tone: '#ff7657', desc: '客人点单更快，趁热出餐的小费上限提高一半' },
  { id: 'hot_stove', name: '灶火正旺', tone: '#f0679a', desc: '锅煮得快三成，但煮好后也更快糊锅' },
  { id: 'combo_feast', name: '连送派对', tone: '#a58bea', desc: '连续送对菜的额外奖励翻倍；超时一单连送就清零' },
];
MODIFIERS.bakery = [
  { id: 'bigorder', name: '大订单日', tone: '#e9a520', desc: '每位客人都要两份面包，提前备好展示架' },
  { id: 'hotoven', name: '炉火太旺', tone: '#f0679a', desc: '烘烤时间缩短30%，记得及时出炉' },
];

// 无尽模式的强化：每撑过一段时间三选一。rare 的出现概率低
export const PERKS = [
  { id: 'shield', name: '定心丸', icon: 'heart', tone: '#ff8fb1', desc: '下一次失误不扣爱心', shops: 'all' },
  { id: 'heal', name: '回一口气', icon: 'heart', tone: '#f0679a', desc: '恢复 1 颗爱心', shops: 'all' },
  { id: 'gold', name: '金手指', icon: 'coin', tone: '#e9a520', desc: '接下来 30 秒收入 ×2', shops: 'all' },
  { id: 'combo', name: '连击护符', icon: 'star', tone: '#a58bea', desc: '连击不会被打断一次', shops: 'all' },
  { id: 'slow', name: '慢一点', icon: 'clock', tone: '#7fc4f5', desc: '节奏放慢 20%，持续到下次选择', shops: 'all' },
  { id: 'interest', name: '利滚利', icon: 'coin', tone: '#e9a520', desc: '此后每次选择强化时，按当前营业额 +5%', shops: 'all', rare: true },
  { id: 'restock', name: '后厨加人', icon: 'bolt', tone: '#6fcf9f', desc: '补货和冲泡用时缩短 40%', shops: ['cafe'] },
  { id: 'patient', name: '免费试吃', icon: 'heart', tone: '#ff8fb1', desc: '所有客人的耐心回满', shops: ['cafe', 'flower', 'bakery', 'bistro'] },
  { id: 'seedrain', name: '繁花甘露', icon: 'bolt', tone: '#6fcf9f', desc: '花露道具上限 +2、立即蓄满七彩花露并在棋盘绽放特殊花束', shops: ['flower'] },
  { id: 'wide', name: '大号针脚', icon: 'star', tone: '#a58bea', desc: '判定范围加宽 25%', shops: ['tailor'] },
  { id: 'bigbar', name: '黄金巨爪', icon: 'bolt', tone: '#5fa8ee', desc: '抓钩判定范围与重物牵引力提升 20%', shops: ['fish'] },
  { id: 'lure', name: '香饵', icon: 'star', tone: '#e9a520', desc: '接下来 3 钩，前方都会游来彩纹鱼以上的高价大鱼', shops: ['fish'], rare: true },
  { id: 'chatter', name: '邻桌夸夸', icon: 'heart', tone: '#ff8fb1', desc: '每送对一单，其他客人的耐心回 12%', shops: ['cafe', 'bakery', 'bistro'] },
  { id: 'fullshelf', name: '满架备货', icon: 'bolt', tone: '#6fcf9f', desc: '每送出 4 单，甜点架自动补满', shops: ['cafe'] },
  { id: 'vase', name: '保鲜花瓶', icon: 'clock', tone: '#7fc4f5', desc: '之后来的客人耐心 +25%', shops: ['flower'] },
  { id: 'petal', name: '多摘一朵', icon: 'star', tone: '#ff8fb1', desc: '每次消除，采到的花各多算一朵', shops: ['flower'] },
  { id: 'goldthread', name: '金线护心', icon: 'heart', tone: '#e9a520', desc: '每连续 20 个 Perfect 恢复 1 颗爱心', shops: ['tailor'] },
  { id: 'longtail', name: '长针添彩', icon: 'coin', tone: '#a58bea', desc: '长针收尾得分 ×2', shops: ['tailor'] },
  { id: 'fastbake', name: '旋风热炉', icon: 'bolt', tone: '#f0a24e', desc: '烘烤时间缩短 20%', shops: ['bakery'] },
  { id: 'evenheat', name: '匀火石板', icon: 'star', tone: '#e9a520', desc: '金黄火候的范围加宽 20%', shops: ['bakery'] },
  { id: 'chestmap', name: '藏宝图', icon: 'coin', tone: '#e9a520', desc: '马上浮出一只宝箱和一颗星钻，之后每波也多一份', shops: ['fish'] },
  { id: 'fuse', name: '爆竹补给', icon: 'bolt', tone: '#5fa8ee', desc: '爆竹 +2，惊走眼前水母，之后少引来两只', shops: ['fish'] },
  { id: 'quickhands', name: '快手帮厨', icon: 'bolt', tone: '#f28c74', desc: '切配和烹煮速度 +15%', shops: ['bistro'] },
];

// 套装效果：通常穿齐同一套（发型 + 裙装 + 鞋）触发；故乡的风集齐三件即可解锁采集，午后暖阳集齐三件即可解锁种植。
export const SET_EFFECTS = {
  far: '甜美店铺收入额外 +8%', bubble: '咖啡屋客人耐心 +10%', sun: '收获作物时 10% 概率多收一个；集齐发型、裙装和鞋还能解锁「一键种植」', dust: '回收小铺卖价 +5%',
  wind: '花店道具充能上限 +2', water: '钓场抓爪范围与卷线力 +8%', floral: '居民委托报酬 +10%', charge: '店铺升级费用 -8%',
  strings: '裁缝铺 Perfect 判定加宽 10%', star: '成就奖励 +10%', bloom: '全部店铺收入 +6%', trip: '在小镇里移动速度 +12%',
  basket: '集齐发型、裙装和鞋即可解锁后院「一键采集」，无需一直穿戴；采集时自动换装 5 秒，再恢复你的搭配', heart: '居民好感增长翻倍', dawn: '果树结果周期 -10%', ballet: '裁缝铺连击加成上限 +2', lion: '无尽模式多 1 颗爱心',
};

// 家园美化度的阶段奖励
export const BEAUTY_REWARDS = [
  { need: 100, name: '解锁地面「鹅卵石拼花」', coins: 200, floor: 'mosaic' },
  { need: 250, name: '摆设「大喵的小窝」', coins: 400, decor: 'momohut' },
  { need: 500, name: '居民会来做客了', coins: 600, unlock: 'visit' },
  { need: 800, name: '摆设「金色喷泉」', coins: 1000, decor: 'goldfountain' },
  { need: 1200, name: '摆设「金鸡风向标」', coins: 2000, decor: 'vane' },
];

// 东边预留地的新店：分三期出资建造
export const PROJECT = {
  id: 'bakery', name: '麦香面包房', owner: 'man', style: 'sweet', color: '#f6a56b',
  tagline: '小满终于有了自己的店。看准火候把面包取出来，烤过头可就焦了。',
  phases: [
    { name: '打地基', cost: 3000, note: '围起工地，铺好地基' },
    { name: '砌墙上梁', cost: 6000, note: '墙和屋顶立起来' },
    { name: '装修开业', cost: 9000, note: '烤炉进场，挂上招牌' },
  ],
};
export { BREADS } from '../shared/bakery-menu.js';

export { FESTIVALS } from '../shared/festival-calendar.js';

// 居民剧情线：每人三章（现有的委托作为每章的任务）
export const STORIES = {
  man: { title: '第一炉面包', chapters: ['偷偷练习', '店长的考验', '挂上自己的招牌'], reward: '面包房 9 折 + 小满的围裙' },
  he: { title: '一朵没见过的花', chapters: ['奇怪的种子', '夜里才开', '送给花店的礼物'], reward: '限定作物「月见花」' },
  xu: { title: '等了很久的帽子', chapters: ['橱窗前', '自己动手', '第一位客人'], reward: '阿絮手作的宽檐帽' },
  shi: { title: '那条大鱼', chapters: ['盯了三天', '断线', '放它走'], reward: '石头的旧鱼竿（背饰）' },
  nuo: { title: '想成为你那样的人', chapters: ['剪报本', '第一次搭配', '小小的时装秀'], reward: '小桃亲手做的徽章' },
  qi: { title: '写给小镇的歌', chapters: ['只有上半首', '七个愿望', '月下首演'], reward: '背景音乐「小镇的一天」' },
};
// 居民来访时的评价（按美化度分档）
export const VISIT_LINES = [
  { min: 0, text: '嗯……很有生活气息！下次我带盆花来。' },
  { min: 250, text: '好舒服的院子，我都不想走了。' },
  { min: 600, text: '天哪，这也太好看了吧！我回去就照着改。' },
];
