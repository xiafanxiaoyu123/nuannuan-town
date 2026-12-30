// 纯数据：存档校验也会使用此目录；不要引入 THREE、state 或 UI。
// 中文为本项目的描述性名称，官方款式以 referenceName 标明；模型均由代码重建。
export const MOMO_CLOAKS = Object.freeze([
  { id: 'classic', price: 0, name: '经典黄斗篷', color: '#f6c544', note: '黄色猫耳兜帽、红色蝴蝶结和尖角下摆。', referenceName: 'Momo', source: 'https://infinitynikki.infoldgames.com/en/home', image: null,
    story: '陪伴大喵走过无数旅途的标志性明黄小斗篷。无论是在面包店门口闻可颂香，还是蹲在钓场栈桥上替暖暖加油，只要看见那对翘起的黄猫耳和胸前神气的红蝴蝶结，就知道最可靠（也最贪吃）的最佳拍档就在身边。' },
  { id: 'festive', price: 900, name: '红金迎春', color: '#ed643f', note: '红金兜帽、流苏耳饰、盘扣前襟与背后金色团纹。', referenceName: 'Festive', source: 'https://infinitynikki.infoldgames.com/en/news/94', image: 'https://webstatic.infoldgames.com/7d325eec933f05b1/images/bg/tbYXlgP1niINvvmH.jpg',
    story: '专为佳节与庆典裁制的红金锦缎斗篷。大喵穿上它走在广场上时，耳畔金流苏一步一晃，喜庆得像一只会走路的招财福袋——据大喵本人声称，穿这件去拜年讨到的五花肉份量都能翻倍。' },
  { id: 'coachman', price: 1200, name: '紫夜礼服', color: '#79709c', note: '紫色马甲、单片眼镜、小胡子与燕尾披风。', referenceName: 'Coachman', source: 'https://infinitynikki.infoldgames.com/en/news/94', image: 'https://webstatic.infoldgames.com/7d325eec933f05b1/images/bg/TQYpgBHvGfayO5uN.jpg',
    story: '戴上考究的单片眼镜、贴上翘角小胡子，平时爱闹的大喵瞬间化身为派头十足的午夜南瓜马车夫。它总喜欢清清嗓子模仿老派绅士的腔调：「尊贵的暖暖小姐，今晚的目的地是甜心咖啡屋还是星光玫瑰园？」' },
  { id: 'veil', price: 1800, name: '星纱粉梦', color: '#eeaacb', note: '高猫耳、垂纱、星月金饰与层叠花边。', referenceName: 'Veil', source: 'https://infinitynikki.infoldgames.com/en/news/203', image: 'https://webstatic.infoldgames.com/7d325eec933f05b1/images/bg/2J2LwQSfRFDYAF8a.jpg',
    story: '缀满星月金饰与半透明梦境薄纱的华丽粉斗篷。小桃第一次看见穿这身的大喵时，激动得差点把剪报本掉在地上。薄纱随风扬起时，连大喵圆滚滚的背影都多出了几分占星术士般的神秘与梦幻。' },
  { id: 'plush', price: 1500, name: '缎结玩偶', color: '#777783', note: '黑色兜帽、灰蓝荷叶边、红缎结与珍珠缝线。', referenceName: 'Plush Doll', source: 'https://infinitynikki.infoldgames.com/en/news/138', image: 'https://webstatic.infoldgames.com/7d325eec933f05b1/images/bg/3xw6NQujkPxfocDJ.jpg',
    story: '以古典哥特玩偶为灵感设计的暗色系斗篷，精细的珍珠白明线与灰蓝荷叶边衬得胸前的红缎结愈发醒目。阿絮评价这件斗篷的剪裁水准极高，哪怕摆在星梦裁缝铺的正中央橱窗里也毫不逊色。' },
].map(Object.freeze));
export const MOMO_CLOAK_IDS = Object.freeze(MOMO_CLOAKS.map(c => c.id));
export function normalizeMomoCloak(id) { return MOMO_CLOAK_IDS.includes(id) ? id : 'classic'; }
export function momoCloak(id) { return MOMO_CLOAKS.find(c => c.id === normalizeMomoCloak(id)); }

// 缺所有权字段的旧档仅继承当时穿着的款式；无法推断过去试穿过哪些。
export function normalizeMomoOwned(value, equipped = 'classic', legacy = false) {
  const ids = legacy ? [normalizeMomoCloak(equipped)] : Array.isArray(value) ? value.filter(id => MOMO_CLOAK_IDS.includes(id)) : [];
  return [...new Set(['classic', ...ids])];
}
