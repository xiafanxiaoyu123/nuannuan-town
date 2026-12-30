// 稳定编号同时用于旧档、手账和街景。每封来信的两种回法都能完成，首封回信解锁下一站。
const GOALS = {
  npc_talk: '找居民聊聊天', wishes: '到喷泉许愿', play_cafe: '在咖啡屋营业', planted: '种下种子',
  watered: '给作物浇水', harvested: '收获作物或鲜果', sold: '卖出农产品', flower_orders: '在花店交付订单',
  fish_caught: '钓到鱼', play_tailor: '在裁缝铺营业', placed: '新摆家具并完成装修', play_bistro: '在料理屋营业',
  stage_clears: '通过任意关卡', reqs: '交付居民委托', park_rides: '去乐园坐设施', dye_plays: '完成一局染坊',
  photos: '用相机拍照', bread_baked: '烤好面包', play_flower: '在花店营业', play_fish: '在钓场营业',
};

// 数字从左上角按行计数。route 是一条可行邮路，收信时按实际连通性判断，允许别解。
const reply = (id, name, line, goals, route, options = {}) => ({
  id, name, line,
  goals: Object.entries(goals).map(([key, need]) => ({ key, need, text: GOALS[key] })),
  map: { route, cols: 4, seals: 1, ...options },
});

export const POST_LETTERS = [
  {
    name: '无人认领的早安', from: '值早班的阿禾', art: 'dawn', gift: '檐下的迎客铃', coins: 90,
    text: '每天开窗，我都能收到一声早安。今天那扇窗空了。能替我把第一声早安送出去吗？',
    replies: [
      reply('hello', '让喷泉帮忙喊', '水花跳过石沿，溅湿了三双鞋。三个人笑着跟我道了早安。', { npc_talk: 1, wishes: 1 }, [4,5,1,2,3], { fixed: [4,3], easy: true }),
      reply('cup', '把早晨种进杯子', '旧杯子里冒出一对小叶子。把手朝外，正像有人隔着窗在招手。', { play_cafe: 1, planted: 1 }, [0,1,5,6,7], { fixed: [0,7], easy: true }),
    ],
  },
  {
    name: '雨点有几种颜色', from: '卖伞的绵绵', art: 'rain', gift: '窗前的花箱', coins: 120,
    text: '客人想要一把跟雨同色的伞。我在水洼边蹲了一上午，看见的全是倒着走的人。',
    replies: [
      reply('leaf', '照着新叶调色', '雨后那把伞绿得透亮。小蜗牛把它当成叶子，搭了一程顺风车。', { planted: 2, watered: 2 }, [8,9,5,1,2,6,7], { fixed: [5,8] }),
      reply('petal', '借一束花的颜色', '我在伞里画了一圈花。天越暗，伞下的人越舍不得收起这片晴天。', { flower_orders: 1, harvested: 1 }, [4,0,1,5,6,10,11], { fixed: [0,11] }),
    ],
  },
  {
    name: '海风的尺寸', from: '缝帆人小曲', art: 'tide', gift: '蓝白遮阳篷', coins: 150,
    text: '最后一块帆布只够做一件东西。小船想走远些，岸上的人想多看它一会儿。',
    replies: [
      reply('sail', '缝一面小帆', '船已经变成白点了。线轴还在我手里，一松手，整条地平线都动了。', { play_tailor: 1, fish_caught: 1 }, [0,4,8,9,5,6,2,3], { fixed: [4], seals: 2 }),
      reply('flag', '在码头挂面旗', '船回来的那天，认路的是旗子。它被吹得起了毛边，我们没舍得换。', { play_fish: 1, placed: 1 }, [4,5,1,2,6,10,11], { fixed: [6], seals: 2 }),
    ],
  },
  {
    name: '多摆一副碗筷', from: '小饭桌的圆姨', art: 'picnic', gift: '门边的小圆桌', coins: 170,
    text: '饭桌总空着一个位子。昨天收碗，发现那只空碗里躺着一颗没洗的萝卜。',
    replies: [
      reply('soup', '熬成两碗热汤', '汤冒气时，送萝卜的小家伙露了脸。原来他怕空手来蹭饭。', { harvested: 2, play_bistro: 1 }, [10,11,6,5,0,1,2,7,8,9], { cols: 5, seals: 2, fixed: [5,8] }),
      reply('basket', '换一篮野餐食材', '我们拎着篮子去田埂上吃。碗筷带少了，好在萝卜叶也能盛饭。', { sold: 2, reqs: 1 }, [0,1,6,11,12,13,8,3,4], { cols: 5, seals: 2, fixed: [6] }),
    ],
  },
  {
    name: '给黄昏补一针', from: '灯罩铺的豆青', art: 'dusk', gift: '一串玻璃灯', coins: 190,
    text: '路灯亮起来前，巷子有一小会儿看不见。我想把傍晚和夜里缝在一起。',
    replies: [
      reply('silk', '染一段晚霞', '布一展开，巷子里就多了一刻钟的晚霞。今天没人走错门。', { dye_plays: 1, play_tailor: 1 }, [5,6,1,2,7,12,13,14], { cols: 5, seals: 2, pair: [6,13] }),
      reply('glow', '给灯挂上花穗', '我留了一朵没挂。天黑后，一只萤火虫停在上面，给我照亮了钥匙孔。', { play_flower: 1, placed: 2 }, [10,5,6,7,2,3,8,9], { cols: 5, seals: 2, pair: [5,3] }),
    ],
  },
  {
    name: '把笑声装进相框', from: '旧相馆的阿梨', art: 'wheel', gift: '旋转的风车', coins: 210,
    text: '照片洗出来了。嘴角、酒窝都在，偏偏少了最热闹的那一声。',
    replies: [
      reply('wheel', '坐到海湾最高处', '按下快门前我笑得手一抖。洗出来一条歪歪扭扭的海平线，就是那个声音！', { park_rides: 1, photos: 1 }, [0,1,2,7,6,11,12,13,8,9], { cols: 5, seals: 2, pair: [2,6] }),
      reply('echo', '请街坊演一遍', '我还没数到三，就有人笑场了。相框背面多了七个歪歪扭扭的签名。', { npc_talk: 3, stage_clears: 1 }, [5,0,1,6,11,12,7,8,13,14], { cols: 5, seals: 2, pair: [1,13] }),
    ],
  },
  {
    name: '寄给冬天的香气', from: '夜班信使小葵', art: 'bread', gift: '屋顶的白鸽', coins: 240,
    text: '最远的信要走整个冬天。收信的人想念这条街，我能寄一点什么，让他一拆开就到家？',
    replies: [
      reply('bread', '夹一页烤香的纸', '纸在炉边烘了半刻。收到回信时，信封一角有一小排整齐的牙印。', { bread_baked: 2, play_cafe: 1 }, [10,11,6,5,0,1,2,7,8,3,4], { cols: 5, seals: 3, pair: [6,8] }),
      reply('garden', '压一页花草标本', '花瓣到了北方，颜色淡了些。那边的回信里夹着一枚雪花形的剪纸。', { harvested: 3, flower_orders: 2 }, [0,5,10,11,6,1,2,3,8,7,12,13,14], { cols: 5, seals: 3, pair: [1,8] }),
    ],
  },
  {
    name: '写给下一位来客', from: '花愿邮局全体', art: 'night', gift: '星光风向标', coins: 280,
    text: '还有最后一只空信封。明天一早，会有个刚下船的人，站在路口不知道往哪儿走。',
    replies: [
      reply('lantern', '点亮一条归途', '那人沿着彩灯找到了邮局。我们给他留了靠窗的位子，让他写下一封早安。', { dye_plays: 1, park_rides: 2, wishes: 1 }, [5,0,1,6,11,12,7,2,3,8,13,14], { cols: 5, seals: 3, pair: [1,12] }),
      reply('feast', '留一个赴宴的座位', '来客推门，递过一颗新鲜萝卜。圆姨大笑，悄悄又往桌边添了一把椅子。', { play_bistro: 1, reqs: 1, stage_clears: 2 }, [10,5,0,1,6,11,12,13,8,7,2,3,4], { cols: 5, seals: 3, pair: [11,7] }),
    ],
  },
];
