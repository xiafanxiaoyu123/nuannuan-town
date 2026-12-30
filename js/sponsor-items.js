// 赞助者专属道具（2026-10-29）：账号带有 sponsor 权益（运营在工作台手动授予）时，可在头像菜单领取一次。
// 不出售、不进商店（only: 'sponsor'，未拥有时衣橱与装修面板都不显示）；也收录在发放清单里，运营可单独补发。
// 服装是《无限暖暖》原作套装「心愿金蔷薇」的方块化还原；花冠和发型在 js/models/clothing-season-parts.js。
export const SPONSOR_SET = {
  id: 'star_wish', name: '心愿金蔷薇', star: 5, style: 'elegant', ability: '星愿',
  anchor: '浅草绿长卷发与编发 · 缠着金蔷薇的藤蔓花冠 · 露肩白蕾丝上身与金色蔷薇胸花 · 层层香槟金荷叶裙和曳地裙尾 · 透纱长袖',
  story: '开满金蔷薇的山坡，全镇居民一起找了三个傍晚。阿絮把花的颜色记在布边，诺诺伊替藤蔓一节一节弯出弧度，最后缝成这条裙子，送给愿意支持小镇的人。裙摆里藏着很多个名字，都写得很小，要凑近才看得见。',
  hair: { name: '翠金花藤', hair: 'softwave', color: '#b9cc9f', shade: '#9bb381', tie: '#ecc877', crownBraid: true, shine: true, story: '浅草绿的长卷发垂到腰际，头顶绕着一圈编发。小桃第一次看见时，认真地问暖暖，早上起来要不要先浇水。' },
  dress: { name: '金蔷薇盛放', offShoulder: true, top: '#fffaf0', frill: '#ffffff', choker: '#ffffff', roseBrooch: '#ecc877', sleevePuff: { color: '#fffaf2', opacity: 0.74, cuff: '#ecc877' }, belt: '#fffdf8',
    skirt: '#f5dfb4', skirtShape: 'ballgown', skirtLen: 0.33, flare: 0.94, petti: '#ffffff',
    petals: [{ at: 0.6, cols: ['#edd19a', '#f3dcae'], count: 14, w: 0.36, len: 0.2, curl: 0.09, out: 0.03 }, { at: 0.24, cols: ['#f7e5c0', '#f1d8a6'], count: 12, w: 0.34, len: 0.22, curl: 0.09, out: 0.035 }, { at: 0.01, cols: ['#ffffff', '#fdf6e8'], count: 14, w: 0.16, len: 0.13, curl: 0.04, out: 0.035 }, { at: 0.35, cols: ['#f9ebcb', '#f3dcae'], count: 10, w: 0.4, len: 0.5, curl: 0.12, out: 0.11, facing: Math.PI, arc: 0.8 }], studs: [{ at: 0.56, count: 12, size: 0.05, shape: 'bloom', cols: ['#e8bd62'], core: '#fff6e2', out: 0.085, arc: 2 }],
    story: '白蕾丝上身别着一朵金蔷薇，香槟色裙摆一层压着一层，后面还拖着长长的裙尾。阿絮说每一层都要留一点风的位置，不然花是不会开的。' },
  shoes: { name: '金枝蔓生', color: '#f3dcab', shine: true, straps: '#e3b968', stock: '#ffffff', toeBow: '#ecc877', toeKnot: '#fff6e2', sole: '#d9ad5e', story: '金色细藤从鞋跟绕上脚踝，鞋面停着一朵小蔷薇。走过石板路时，藤叶会轻轻碰出一点声音，像有人在很远的地方摇铃。' },
  acc: { name: '鎏金花冠', acc: 'rosecrown', color: '#ecc877', color2: '#f8e3ae', gem: '#fff3d0', story: '藤蔓绕成的金色花冠，两侧各开着一簇蔷薇，珍珠链垂过额前。诺诺伊弯坏了七根金线才做成，第八根也留在里面，她说那是备用的运气。' },
  back: { name: '翩舞金蝶', back: 'butterflies', color: '#f3cf7c', inner: '#fff3d0', n: 3, story: '三只金色的蝴蝶总跟在肩后，不远也不近。暖暖停下来看花，它们也停下来，好像早就约好了要一起等谁。' },
};

// 赞助专属家具：都带交互（见 js/live/home-interactions.js 的 act 数据驱动交互）
export const SPONSOR_DECOR = [
  { id: 'sp_trophy', name: '星愿赞助者·金色奖杯', price: 0, beauty: 60, size: [1, 1], indoor: 'both', only: 'sponsor', set: 'sponsor',
    desc: '赞助者专属：擦一擦会闪闪发光', act: { label: '擦亮奖杯', anim: 'cheer', toast: '奖杯被擦得锃亮，映出一个笑着的你' } },
  { id: 'sp_balloon', name: '星愿赞助者·彩虹热气球', price: 0, beauty: 90, size: [2, 2], only: 'sponsor', set: 'sponsor',
    desc: '赞助者专属：拉一下彩带，热气球会轻轻升起', act: { label: '拉一下彩带', anim: 'wave', toast: '热气球晃晃悠悠升高了一点，彩带在风里飘', bob: true } },
  { id: 'sp_thanks', name: '星愿赞助者·感谢花墙', price: 0, beauty: 72, size: [2, 1], indoor: 'both', only: 'sponsor', set: 'sponsor',
    desc: '赞助者专属：花墙上挂着居民们写给你的感谢卡', act: { label: '读一张感谢卡', anim: 'twirl', toasts: [
      '小满：谢谢你！咖啡屋的新杯子就是你帮忙添置的。', '青禾：花房的新种子到了，第一朵花留给你。',
      '大喵：喵～（它在卡片上按了一个爪印）', '阿絮：裁缝铺的金线多了好几卷，给你做件新衣服吧！'] } },
];
export const SPONSOR_GIFT_VERSION = 1;
