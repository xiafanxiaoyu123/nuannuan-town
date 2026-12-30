// 旧数据入口兼容层。新增/修改内容请进入 shared/ 对应分类，勿在此新增第二份定义。
import { REQS } from './shared/residents.js';

export * from './shared/clothing.js';
export * from './shared/farming.js';
export * from './shared/furniture.js';
export * from './shared/shops.js';
export * from './shared/progression.js';
export * from './shared/residents.js';
export * from './shared/world.js';

// ——— 作品订单（type:'fabric'）———
// 居民按玩家染出的布下单；条件只有两种：主色（thumb 里出现次数最多的色号）或图案（cloth.mode / cloth.pattern）。
// 判定与交付都在 core/requests.js。这里只把定义按 id 追加到既有 REQS 列表末尾：
// 不新建第二份委托表，也不动 requests.js 的 LEGACY_LENGTHS 迁移基准。
export const FABRIC_ORDER_DEFS = {
  // 阿絮（裁缝铺常客，爱典雅）：主色 = 丁香紫（PALETTE[5]）
  xu: [
    { id: 'fabric_xu_violet', type: 'fabric', by: 'color', color: 5, n: 1, title: '半匹丁香紫',
      text: '带一块主色是「丁香紫」的布给阿絮', say: '领巾那块布我想要丁香紫的，你在染坊染出来的颜色比布行卖的活。', reward: 420 },
  ],
  // 青禾（花农）：主色 = 新绿（PALETTE[4]）
  he: [
    { id: 'fabric_he_green', type: 'fabric', by: 'color', color: 4, n: 1, title: '新绿的遮阳布',
      text: '带一块主色是「新绿」的布给青禾', say: '花房西边晒得厉害，缺一块新绿的遮阳布，染坊做的正好。', reward: 360 },
  ],
  // 小桃（甜美粉丝）：图案 = 大花朵（PATTERNS.flower，合作印花当天轮到的图案）
  nuo: [
    { id: 'fabric_nuo_flower', type: 'fabric', by: 'pattern', pattern: 'flower', n: 1, title: '布上的大花朵',
      text: '带一块图案是「大花朵」的布给小桃', say: '我想要一块有大花朵的布当午睡盖毯！合作印花里那个图案，一定要留给我！', reward: 300 },
  ],
};

// 只追加一次：同一模块实例被多处 import 也只执行一次 push；重复 id 不重复追加
for (const [npcId, defs] of Object.entries(FABRIC_ORDER_DEFS)) {
  const list = REQS[npcId];
  if (!Array.isArray(list)) continue;
  for (const def of defs) if (!list.some((item) => item.id === def.id)) list.push(def);
}
