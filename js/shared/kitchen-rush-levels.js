// 奇妙料理屋 · 关卡模式（2026-10-29 重做）：原创的合作烹饪关卡。纯数据，浏览器与 Node QA 共用。
// 玩法规则在 kitchen-rush-core.js，画面在 js/games/kitchen-rush.js。
//
// 地图 13 列 × 8 行，每个字符一格：
//   .  地板          #  台面（可放一样东西）   k  装饰格（挡路的场景摆件，样式按关卡风格）
//   T O M L F R  番茄 / 洋葱 / 蘑菇 / 生菜 / 鲜鱼 / 米 的食材箱（取不完）
//   B  案板（放生食材，按住操作切）   S  灶台（自带一口锅）   P  盘架（取干净盘；送餐后脏盘回到这里）
//   W  水槽（放脏盘，按住操作洗）     D  出餐口                X  垃圾桶   E  放着灭火器的台面
//   ~  水面（不能走）   i  冰面（会打滑）   > < ^ v  传送带台面（物品朝箭头方向移动）
//   g  漂流跳板（甲板漂开时变成水）   1 2  两位厨师的出生点（地板）
export const KR_COLS = 13, KR_ROWS = 8;

export const KR_INGREDIENTS = Object.freeze({
  tomato: { id: 'tomato', name: '番茄', icon: '🍅', color: '#f0544f', crate: 'T', chop: true },
  onion: { id: 'onion', name: '洋葱', icon: '🧅', color: '#e9d7f2', crate: 'O', chop: true },
  mushroom: { id: 'mushroom', name: '蘑菇', icon: '🍄', color: '#c9a07a', crate: 'M', chop: true },
  lettuce: { id: 'lettuce', name: '生菜', icon: '🥬', color: '#6fcf9f', crate: 'L', chop: true },
  fish: { id: 'fish', name: '鲜鱼', icon: '🐟', color: '#8fd0f0', crate: 'F', chop: true },
  rice: { id: 'rice', name: '米', icon: '🍚', color: '#fff8e6', crate: 'R', chop: false },
});
export const KR_CRATE = Object.freeze(Object.fromEntries(Object.values(KR_INGREDIENTS).map((i) => [i.crate, i.id])));

// 菜谱：盘子里要有的东西（token 多重集合）。soup_x = 一锅三份切好的 x 煮成的汤；rice = 煮好的米饭；其余 = 切好的食材
export const KR_RECIPES = Object.freeze({
  tomato_soup: { id: 'tomato_soup', name: '番茄浓汤', icon: '🍅🍲', plate: ['soup_tomato'], price: 26, steps: '拿番茄→案板切碎×3→依次放进同一口锅煮熟→拿盘子盛出' },
  onion_soup: { id: 'onion_soup', name: '洋葱汤', icon: '🧅🍲', plate: ['soup_onion'], price: 26, steps: '拿洋葱→案板切碎×3→依次放进同一口锅煮熟→拿盘子盛出' },
  mushroom_soup: { id: 'mushroom_soup', name: '蘑菇汤', icon: '🍄🍲', plate: ['soup_mushroom'], price: 30, steps: '拿蘑菇→案板切碎×3→依次放进同一口锅煮熟→拿盘子盛出' },
  salad: { id: 'salad', name: '田园沙拉', icon: '🥗', plate: ['lettuce', 'tomato'], price: 18, steps: '生菜、番茄各切1份（免煮）→直接装进同一个盘子' },
  fish_rice: { id: 'fish_rice', name: '鲜鱼饭', icon: '🐟🍚', plate: ['fish', 'rice'], price: 30, steps: '生米1份直接下锅煮熟盛盘 + 鲜鱼切好1份装入同盘' },
});

// 关卡机制（mech）：
//   split   中间一列台面把厨房隔开，只能隔着台面递东西
//   sink    脏盘回到盘架后要拿去水槽洗
//   ice     冰面打滑
//   belt    传送带台面自动运送物品（放到出餐口方向即可自动出餐）
//   drift   两半甲板定时漂开：跳板 g 变成水，站在上面的人被推回甲板
//   fire    锅糊了会起火并向相邻台面蔓延，要用灭火器扑灭
//   cart    推车定时横穿 cartRow 那一行，会把挡路的厨师撞开、晕一下
//   shift   营业过半时厨房改造：换成 mapB 布局（各工位里的东西跟着搬过去）
export const KR_LEVELS = [
  { n: 1, name: '开张学徒', mech: [], recipes: ['tomato_soup'], duration: 155, stars: [26, 145, 300], spawn: 26, orderTime: 96,
    hint: '同一口锅放三份切好的番茄，煮熟再装盘。',
    tip: '双中岛备菜厨房：拿🍅番茄→放🔪案板按住「操作/E」切碎（可放中央岛台暂存或丢地上）→切满3份放进🍲同一口锅煮熟→在中下🍽️盘架拿盘盛出送🛎️出餐口。',
    map: ['#k#T##T###Dk#', '#...........#', 'B....###....S', '#..1.....2..#', 'B...........S', '#....###....#', '#...........#', 'k##B##P##X#k#'] },
  { n: 2, name: '隔台传菜', mech: ['split'], recipes: ['tomato_soup', 'onion_soup'], duration: 155, stars: [35, 125, 235], spawn: 24, orderTime: 88,
    hint: '左厨切菜放中间，右厨接菜下锅。',
    tip: '错位双岛隔台厨房：左岛切满3份同种食材按「抛投/R」直接扔过隔台落地（或放中线台面），按「换人/Q」切右厨在右侧盘架拿盘、下锅煮熟出餐。',
    map: ['#T#O##k##S#D#', '#.....#.....#', 'B.#...#.....S', '#..1..#..2..#', 'B.....#.....S', '#.#B..#..##.#', '#.....#.....X', 'k##T##k#P#O#k'] },
  { n: 3, name: '双汤午市', mech: ['sink'], recipes: ['tomato_soup', 'onion_soup'], duration: 155, stars: [65, 245, 360], spawn: 21, orderTime: 80,
    hint: '脏盘送到旁边水槽，洗净才能再装汤。',
    tip: '8字回环洗碗厨房：送出的盘子会变脏盘回到中下盘架，一步移入旁边的🫧水槽按住「操作/E」洗净即可继续盛汤。',
    map: ['#T#O##k##D#k#', '#...........#', 'B..###.###..S', '#...........#', 'B..1.....2..S', '#..###.###..S', '#...........#', 'k##P#W#X#B#k#'] },
  { n: 4, name: '冰湖厨房', mech: ['sink', 'ice'], recipes: ['tomato_soup', 'mushroom_soup'], duration: 155, stars: [75, 250, 320], spawn: 20, orderTime: 76,
    hint: '冰面会打滑，靠岛台刹住再传菜。',
    tip: '冰湖中岛厨房：中央冰面会滑行，可借助冰湖上下两座防滑吧台刹停传菜，或沿着外圈木栈道稳步绕行。',
    map: ['#T#M##k##D#k#', '#...........#', 'B..ii###ii..S', '#..iiiiiii..#', 'B..ii1i2ii..S', '#..ii###ii..S', '#...........X', 'k##P#W#B###k#'] },
  { n: 5, name: '传送带食堂', mech: ['sink', 'belt'], recipes: ['tomato_soup', 'onion_soup', 'mushroom_soup'], duration: 160, stars: [90, 240, 350], spawn: 17, orderTime: 68,
    hint: '上带送菜，下带回盘。食材上了回盘带，换向抢救。',
    tip: '走薄荷色过道穿过履带。下带通向回收桶，餐盘会回到盘架，食材掉下去前点抢救或按 B 换向。',
    crossings: [[6, 3]],
    map: ['#T#O#M#k#B#B#', '#...........#', 'B.1..#.#....#', '>>>>>>>>>>>>#', '#...........#', 'S..X<<<<...2D', 'S...........X', 'kP#W##k##S#k#'] },
  { n: 6, name: '漂流甲板', mech: ['sink', 'drift'], recipes: ['tomato_soup', 'salad'], duration: 160, stars: [95, 245, 325], spawn: 17, orderTime: 68,
    hint: '跳板沉水时，面对另一艘船抛投食材。',
    tip: '双船舷浮桥甲板：左右船舱各有内岛工作台，跳板沉水漂开时按 R 键可隔着水面直接把食材抛到对面甲板地面上！',
    map: ['#T#L##~#S##D#', '#.....~.....#', 'B.#...g...#.S', '#..1..g..2..#', 'B.....g.....S', '#.#B..g..#P.#', '#.....~.....X', 'kW##T#~#L###k'] },
  { n: 7, name: '火灶危机', mech: ['sink', 'fire'], recipes: ['onion_soup', 'fish_rice'], duration: 160, stars: [115, 305, 485], spawn: 15, orderTime: 62,
    hint: '先拿中央灭火器，对准火源按住操作。',
    tip: '防火隔离岛厨房：锅煮好久放会起火蔓延，中央防火岛台备有🧯灭火器，拿起来对着火源按住「操作/E」即可扑灭。',
    map: ['#F#R#O#k#D#k#', '#...........#', 'B..##...##..S', '#...........S', 'B..1.#E#.2..S', '#..##...##..#', 'W...........X', 'kP##B######k#'] },
  { n: 8, name: '推车夜市', mech: ['sink', 'cart'], recipes: ['salad', 'mushroom_soup'], duration: 160, stars: [120, 305, 450], spawn: 14, orderTime: 58, cartRow: 4,
    hint: '看准推车间隙，隔街抛投切好的菜。',
    tip: '夜市斑马线档口：第 5 行推车道将厨房分为北街切配档与南街热厨档，推车经过时可隔街按 R 抛投传菜！',
    map: ['#L#T#M#k#D#k#', '#...........#', 'B...........S', '#.1.##.##...#', 'k...........k', '#...##.##.2.S', 'W...........X', 'kP##B###S##k#'] },
  { n: 9, name: '变换厨房', mech: ['sink', 'shift'], recipes: ['tomato_soup', 'onion_soup', 'mushroom_soup'], duration: 170, stars: [105, 205, 380], spawn: 14, orderTime: 58,
    hint: '后半场左边下锅、右边切菜，记得隔墙抛投。',
    tip: '乾坤大挪移厨房：上半场为东西双岛回廊，半场改造后左灶右切并升起中央隔断，善用 R 键隔墙自由抛投！',
    map: ['#T#O#k#M#D#k#', '#...........#', 'B..##...##..S', '#..1..#..2..#', 'B.....#.....S', '#..##...##..#', 'W...........X', 'kP##B###S##k#'],
    mapB: ['#T#O#k#M#D#k#', '#...........#', 'S.#...#...#.B', '#..1..#..2..#', 'S.....#.....B', 'S.#.......#.#', 'W.....#.....X', 'kP##T#k#M#B#k'] },
  { n: 10, name: '主厨宴席', mech: ['sink', 'fire', 'belt', 'ice'], recipes: ['tomato_soup', 'salad', 'fish_rice'], duration: 180, stars: [130, 305, 520], spawn: 13, orderTime: 56,
    hint: '北边切配，中间送餐，南边的锅别忘了看。',
    tip: '冰火履带四合院：北区冰道滑行切配、中轴高速传送带直通出餐口、南区防火岛看火煮饭，全面考验主厨基本功！',
    crossings: [[5, 4]],
    map: ['#T#L#F#R#k###', '#...........#', 'B..iii#iii..S', 'B..iii.iii..S', '>>>>>>>>>>>D#', '#.1...E#..2.#', 'W...........X', 'k##BP#k#S###k'] },
];

export const KR_EXTRA_LEVELS = {
  11: { n: 11, name: '回转寿司环岛', mech: ['sink', 'belt'], recipes: ['salad', 'fish_rice', 'mushroom_soup'], duration: 175, stars: [130, 300, 560], spawn: 13, orderTime: 56,
    hint: '走薄荷色过道进出内岛，将成品放上履带送到右上吧台。',
    tip: '内外双环回转吧台（B键换向）：内岛双案板切菜放上回转履带，成品转到右上吧台段客人会自动端走享用！',
    crossings: [[5, 2], [7, 5]],
    map: ['#F#R#L#T#M#D#', '#..1........#', '#.>>>>>>>>v.#', '#.^.B...B.v.#', '#.^.#.2.#.v.#', '#.^<<<<<<<<.#', 'W...........X', 'kP##S###S##k#'] },
  12: { n: 12, name: '双子浮桥盛宴', mech: ['sink', 'drift', 'fire', 'shift'], recipes: ['tomato_soup', 'onion_soup', 'salad', 'fish_rice'], duration: 185, stars: [130, 290, 450], spawn: 12, orderTime: 56,
    hint: '半场左右工位互换，借浮桥或抛投传菜。',
    tip: '终局双船变形盛宴：双子浮桥定时漂移、半场左右工位镜像对调，善用隔空自由抛投（R键）与双厨合璧！',
    map: ['#T#O#L#F#R#D#', '#.....~.....#', 'B..1..g..2..S', '#.#...g...#.S', 'B.#E#.g.###.S', '#.....g.....#', 'W.....~.....X', 'k###B#~#SP#k#'],
    mapB: ['#T#O#L#F#R#D#', '#.....~.....#', 'S..1..g..2..B', 'S.#...g...#.B', 'S.###.g.#E#.B', '#.....g.....#', 'W.....~.....X', 'kS##P#~####k#'] },
};

export const krLevel = (n) => KR_EXTRA_LEVELS[n | 0] || KR_LEVELS[Math.max(1, Math.min(KR_LEVELS.length, n | 0)) - 1];

// 12 关主厨试炼目标（Overcooked 式关卡专精挑战：达成即奖额外营业额与星级冲刺分）
export const KR_STAGE_TRIALS = {
  1: { n: 1, id: 'serve_3', title: '准时出汤 3 碗', metric: 'served', target: 3, reward: 20 },
  2: { n: 2, id: 'synergy_2', title: '双厨接力合璧 2 单', metric: 'synergy', target: 2, reward: 24 },
  3: { n: 3, id: 'wash_3', title: '水槽洗净脏盘 3 只', metric: 'washed', target: 3, reward: 24 },
  4: { n: 4, id: 'combo_3', title: '冰面连送 ×3 不断', metric: 'bestCombo', target: 3, reward: 26 },
  5: { n: 5, id: 'serve_4', title: '传送带流水线出餐 4 单', metric: 'served', target: 4, reward: 28 },
  6: { n: 6, id: 'throw_2', title: '隔空抛投或默契接球 2 次', metric: 'throws', target: 2, reward: 28 },
  7: { n: 7, id: 'safe_fire_4', title: '零糊锅出餐 4 单', metric: 'safeServed', target: 4, reward: 32 },
  8: { n: 8, id: 'dodge_cart_4', title: '零被撞出餐 4 单', metric: 'dodgeServed', target: 4, reward: 32 },
  9: { n: 9, id: 'shift_combo_4', title: '改造厨房达成连送 ×4', metric: 'bestCombo', target: 4, reward: 36 },
  10: { n: 10, id: 'feast_5', title: '主厨宴席出餐 5 单', metric: 'served', target: 5, reward: 40 },
  11: { n: 11, id: 'belt_serve_2', title: '回转吧台自动端走 2 单', metric: 'beltServed', target: 2, reward: 42 },
  12: { n: 12, id: 'grand_synergy_3', title: '双子浮桥合璧出餐 3 单', metric: 'synergy', target: 3, reward: 48 },
};
export const krStageTrial = (n) => KR_STAGE_TRIALS[Math.max(1, Math.min(12, n | 0 || 1))];

// ═══════════ 旗舰进化：四章「教→练→变→考」课程编排、秘密目标、新厨具做法与等待小费递减 ═══════════
const KR_CHAPTERS = Object.freeze([
  Object.freeze({
    id: 1,
    name: '开张：隔台传菜与水槽分工',
    theme: '基础拿切煮、隔台抛投与水槽洗碗闭环',
    levels: Object.freeze([1, 2, 3]),
    role: 'teach',
    roleLabel: '教',
    roles: Object.freeze(['teach', 'practice', 'twist', 'exam']),
    cadence: Object.freeze([
      Object.freeze({ role: 'teach', label: '教', campId: 1, level: 1, focus: '三份同锅熬汤与基础装盘' }),
      Object.freeze({ role: 'practice', label: '练', level: 1, focus: '双中岛备菜与出餐回盘节奏' }),
      Object.freeze({ role: 'twist', label: '变', level: 2, focus: '中央隔台阻断，双厨换人与隔空抛投' }),
      Object.freeze({ role: 'exam', label: '考', level: 3, focus: '双汤并发与水槽洗碗循环大考' }),
    ]),
  }),
  Object.freeze({
    id: 2,
    name: '户外：冰面传送带与煎锅翻面',
    theme: '滑行控距、履带换向与煎锅黄金窗翻面',
    levels: Object.freeze([4, 5, 6]),
    role: 'practice',
    roleLabel: '练',
    roles: Object.freeze(['teach', 'practice', 'twist', 'exam']),
    cadence: Object.freeze([
      Object.freeze({ role: 'teach', label: '教', campId: 4, level: 4, focus: '冰面惯性刹停与煎锅翻面黄金窗' }),
      Object.freeze({ role: 'practice', label: '练', level: 4, focus: '冰湖中岛防滑传菜与连送稳控' }),
      Object.freeze({ role: 'twist', label: '变', level: 5, focus: '双向传送带流水线与换向调度' }),
      Object.freeze({ role: 'exam', label: '考', level: 6, focus: '双船漂流浮桥定时分离与隔水抛投考校' }),
    ]),
  }),
  Object.freeze({
    id: 3,
    name: '危机：起火推车与烤箱排期',
    theme: '防糊救火、推车闪避与烤箱免看管定时烘烤',
    levels: Object.freeze([7, 8, 9]),
    role: 'twist',
    roleLabel: '变',
    roles: Object.freeze(['teach', 'practice', 'twist', 'exam']),
    cadence: Object.freeze([
      Object.freeze({ role: 'teach', label: '教', campId: 5, level: 7, focus: '灭火器扑火、清糊锅与烤箱免看管排期' }),
      Object.freeze({ role: 'practice', label: '练', level: 7, focus: '火灶危机双线看火与定时烘烤' }),
      Object.freeze({ role: 'twist', label: '变', level: 8, focus: '夜市推车横穿阻断与隔街抛投闪避' }),
      Object.freeze({ role: 'exam', label: '考', level: 9, focus: '半场厨房乾坤大挪移与动态走位大考' }),
    ]),
  }),
  Object.freeze({
    id: 4,
    name: '宴席：全机关组合与按序调味',
    theme: '全机关合奏、汉堡/寿司按序组装与加辣/免辣调味',
    levels: Object.freeze([10, 11, 12]),
    role: 'exam',
    roleLabel: '考',
    roles: Object.freeze(['teach', 'practice', 'twist', 'exam']),
    cadence: Object.freeze([
      Object.freeze({ role: 'teach', label: '教', campId: 2, level: 10, focus: '按序组装校验与订单加辣/免辣调味' }),
      Object.freeze({ role: 'practice', label: '练', level: 10, focus: '冰火履带四合院综合调度' }),
      Object.freeze({ role: 'twist', label: '变', level: 11, focus: '回转寿司双环吧台自动端菜与按序精装' }),
      Object.freeze({ role: 'exam', label: '考', level: 12, focus: '双子浮桥变形盛宴终局总考' }),
    ]),
  }),
]);

const KR_SECRET_GOALS = Object.freeze({
  1: Object.freeze({ n: 1, id: 'no_burn', kind: 'no_burn', title: '全程零糊锅', desc: '整局零糊锅并完成出餐', target: 0, reward: 25 }),
  2: Object.freeze({ n: 2, id: 'zero_drop', kind: 'zero_drop', title: '零失误抛投', desc: '隔台抛投传菜全程零落水零失误', target: 2, reward: 28 }),
  3: Object.freeze({ n: 3, id: 'solo_carry', kind: 'solo_carry', title: '单厨师高分', desc: '单厨主力掌勺拿到 80 分以上', target: 80, reward: 30 }),
  4: Object.freeze({ n: 4, id: 'hot_streak', kind: 'hot_streak', title: '连续5单极速热送', desc: '冰面滑行达成连续 5 单极速热送', target: 5, reward: 32 }),
  5: Object.freeze({ n: 5, id: 'no_burn', kind: 'no_burn', title: '全程零糊锅', desc: '传送带车间全程零糊锅完成出餐', target: 0, reward: 32 }),
  6: Object.freeze({ n: 6, id: 'zero_drop', kind: 'zero_drop', title: '零失误抛投', desc: '漂流甲板隔水抛投零落水零失误', target: 2, reward: 35 }),
  7: Object.freeze({ n: 7, id: 'no_burn', kind: 'no_burn', title: '全程零糊锅', desc: '火灶危机全程零糊锅零起火', target: 0, reward: 38 }),
  8: Object.freeze({ n: 8, id: 'solo_carry', kind: 'solo_carry', title: '单厨师高分', desc: '推车夜市单厨独挑大梁拿到 110 分', target: 110, reward: 40 }),
  9: Object.freeze({ n: 9, id: 'hot_streak', kind: 'hot_streak', title: '连续5单极速热送', desc: '厨房改造前后连续 5 单极速热送', target: 5, reward: 42 }),
  10: Object.freeze({ n: 10, id: 'hot_streak', kind: 'hot_streak', title: '连续5单极速热送', desc: '主厨宴席连续 5 单极速热送不断连', target: 5, reward: 45 }),
  11: Object.freeze({ n: 11, id: 'zero_drop', kind: 'zero_drop', title: '零失误抛投', desc: '回转寿司环岛全程零失误抛投', target: 2, reward: 48 }),
  12: Object.freeze({ n: 12, id: 'no_burn', kind: 'no_burn', title: '全程零糊锅', desc: '双子浮桥盛宴全程零糊锅完美收官', target: 0, reward: 50 }),
});

function checkSecretGoal(levelIdOrKind, rawStats = {}) {
  const s = rawStats?.stats ? { ...rawStats.stats, ...rawStats } : (rawStats || {});
  const byNum = KR_SECRET_GOALS[Number(levelIdOrKind) | 0];
  const byKind = typeof levelIdOrKind === 'string'
    ? Object.values(KR_SECRET_GOALS).find((g) => g.kind === levelIdOrKind || g.id === levelIdOrKind) ||
      { n: 0, id: levelIdOrKind, kind: levelIdOrKind, title: levelIdOrKind, desc: '', target: levelIdOrKind === 'hot_streak' ? 5 : levelIdOrKind === 'solo_carry' ? 80 : 0, reward: 30 }
    : null;
  const goal = (typeof levelIdOrKind === 'object' && levelIdOrKind) || byNum || byKind || KR_SECRET_GOALS[1];
  const kind = goal.kind || goal.id;
  let done = false;
  if (kind === 'no_burn') {
    const servedOk = s.served === undefined || Number(s.served) >= 3;
    done = servedOk && Number(s.burnt || 0) === 0 && Number(s.fires || 0) === 0;
  } else if (kind === 'solo_carry') {
    const minScore = Number(goal.target) || 80;
    const scoreVal = Number(s.soloScore ?? s.score ?? 0);
    const switchOk = s.switches === undefined ? true : Number(s.switches) === 0;
    const ratioOk = s.soloRatio === undefined ? true : Number(s.soloRatio) >= 0.75;
    done = !s.coop && (Boolean(s.soloCarry) || (scoreVal >= minScore && switchOk && ratioOk));
  } else if (kind === 'hot_streak') {
    const need = Number(goal.target) || 5;
    const streak = s.hotStreak != null || s.maxHotStreak != null
      ? Math.max(Number(s.hotStreak || 0), Number(s.maxHotStreak || 0))
      : Math.max(Number(s.bestCombo || 0), Number(s.combo || 0), Number(s.streak || 0));
    done = streak >= need;
  } else if (kind === 'zero_drop') {
    const drops = Number(s.dropped || 0) + Number(s.waterDrops || 0) + Number(s.missedThrows || 0);
    const throwsOk = s.throws === undefined ? (s.served === undefined ? true : Number(s.served) > 0) : Number(s.throws) >= Math.max(1, Number(goal.target) || 1);
    done = drops === 0 && throwsOk && (s.served === undefined || s.served >= 2);
  }
  return {
    id: goal.id,
    kind,
    title: goal.title,
    desc: goal.desc,
    target: goal.target,
    reward: goal.reward || 30,
    done,
    passed: done,
    bonus: done ? (goal.reward || 30) : 0,
  };
}

const bindMethod = (fn, meta) => Object.defineProperties(fn, Object.fromEntries(Object.entries(meta).map(([k, v]) => [k, { value: v, enumerable: true, configurable: true }])));

function panFlipMethod(progOrState = 0, totalOrWindow = null) {
  const p = typeof progOrState === 'object' && progOrState !== null ? Number(progOrState.prog ?? progOrState.ratio ?? 0) : Number(progOrState) || 0;
  const win = Array.isArray(totalOrWindow) && totalOrWindow.length === 2 ? totalOrWindow : [0.45, 0.72];
  const norm = typeof totalOrWindow === 'number' && totalOrWindow > 1 ? p / totalOrWindow : p;
  const r = Math.max(0, Math.min(1, norm));
  const golden = r >= win[0] && r <= win[1];
  const late = r > win[1] && r <= 1;
  return {
    method: 'pan_flip',
    ok: golden || late,
    golden,
    perfect: golden,
    ratio: Number(r.toFixed(3)),
    window: win,
    grade: golden ? 'golden' : late ? 'late' : 'early',
    bonus: golden ? 6 : late ? 2 : 0,
    speedMul: golden ? 1.35 : late ? 1.1 : 1.0,
    label: golden ? '✨黄金翻面' : late ? '🍳普通翻面' : '⏳火候未到',
  };
}
bindMethod(panFlipMethod, {
  id: 'pan_flip',
  name: '煎锅翻面',
  title: '煎锅翻面',
  desc: '煎制进度在黄金窗口 [45%, 72%] 翻面，提速 35% 并获 +6 小费',
  window: Object.freeze([0.45, 0.72]),
  bonus: 6,
  check: panFlipMethod,
  eval: panFlipMethod,
});

function ovenBakeMethod(elapsedOrState = 0, opts = {}) {
  const el = typeof elapsedOrState === 'object' && elapsedOrState !== null ? Number(elapsedOrState.prog ?? elapsedOrState.elapsed ?? 0) : Number(elapsedOrState) || 0;
  const bakeTime = Math.max(1, Number(opts.bakeTime ?? elapsedOrState?.bakeTime ?? 6));
  const holdTime = Math.max(1, Number(opts.holdTime ?? elapsedOrState?.holdTime ?? 15));
  const done = el >= bakeTime && el <= bakeTime + holdTime;
  const burnt = el > bakeTime + holdTime;
  return {
    method: 'oven_bake',
    unattended: true,
    done,
    burnt,
    keepingWarm: done && el > bakeTime,
    prog: Math.max(0, Math.min(1, el / bakeTime)),
    bakeTime,
    holdTime,
    bonus: done ? 5 : 0,
    label: burnt ? '💥烤焦了' : done ? '⏲️叮！烤箱保温可出炉' : '🔥定时免看管烘烤中',
  };
}
bindMethod(ovenBakeMethod, {
  id: 'oven_bake',
  name: '烤箱定时烘烤',
  title: '烤箱定时烘烤',
  desc: '入炉后免看管定时烘烤，熟后自动进入保温窗不立即起火',
  bakeTime: 6,
  holdTime: 15,
  bonus: 5,
  check: ovenBakeMethod,
  eval: ovenBakeMethod,
});

function orderedStackMethod(actualItems = [], expectedOrRecipe = []) {
  const actual = Array.isArray(actualItems) ? actualItems : (actualItems?.items || []);
  const expected = typeof expectedOrRecipe === 'string'
    ? (KR_RECIPES[expectedOrRecipe]?.plate || [expectedOrRecipe])
    : (Array.isArray(expectedOrRecipe) ? expectedOrRecipe : (expectedOrRecipe?.plate || []));
  const prefixOk = actual.every((item, idx) => item === expected[idx]);
  const exactOrder = actual.length === expected.length && expected.length > 0 && prefixOk;
  const sortKey = (arr) => [...arr].sort().join('|');
  const sameItems = actual.length === expected.length && expected.length > 0 && sortKey(actual) === sortKey(expected);
  return {
    method: 'ordered_stack',
    ok: exactOrder,
    exactOrder,
    sameItems,
    prefixOk,
    bonus: exactOrder ? 6 : 0,
    label: exactOrder ? '🍱按序组装完美 +6' : sameItems ? '⚠️顺序颠倒（无精装加分）' : '❌配料不符',
  };
}
bindMethod(orderedStackMethod, {
  id: 'ordered_stack',
  name: '按序组装',
  title: '按序组装',
  desc: '汉堡与寿司需严格按底层→主料→顶料顺序装盘，顺序全对获 +6 小费',
  bonus: 6,
  check: orderedStackMethod,
  eval: orderedStackMethod,
});

function spiceTagMethod(orderOrTag = 'normal', plateOrTag = 'normal') {
  const norm = (v) => {
    const raw = typeof v === 'object' && v !== null ? (v.spiceTag ?? v.spice ?? (v.spiced ? 'spicy' : 'normal')) : v;
    if (raw === 'spicy' || raw === 'hot' || raw === '加辣' || raw === '🌶️') return 'spicy';
    if (raw === 'mild' || raw === 'no_spicy' || raw === '免辣' || raw === '🌿') return 'mild';
    return 'normal';
  };
  const want = norm(orderOrTag);
  const got = norm(plateOrTag);
  let matched = want === got;
  let bonus = 0;
  let label = '标准口味';
  if (want === 'spicy') {
    matched = got === 'spicy';
    bonus = matched ? 6 : -2;
    label = matched ? '🌶️加辣正宗 +6' : '⚠️漏加辣';
  } else if (want === 'mild') {
    matched = got === 'mild' || got === 'normal';
    bonus = got === 'mild' ? 5 : got === 'normal' ? 3 : -4;
    label = matched ? '🌿免辣清爽 +5' : '⚠️免辣单误加辣';
  } else if (got === 'spicy') {
    bonus = 2;
    label = '🌶️秘制提香 +2';
  }
  return {
    method: 'spice_tag',
    ok: matched,
    matched,
    want,
    got,
    bonus,
    label,
  };
}
bindMethod(spiceTagMethod, {
  id: 'spice_tag',
  name: '加辣/免辣调味',
  title: '加辣/免辣调味',
  desc: '根据订单口味标签加辣或免辣，精准匹配获 +5~6 调味小费',
  tags: Object.freeze(['spicy', 'mild', 'normal']),
  bonus: 6,
  check: spiceTagMethod,
  eval: spiceTagMethod,
});

const KR_COOKING_METHODS = Object.freeze({
  pan_flip: panFlipMethod,
  oven_bake: ovenBakeMethod,
  ordered_stack: orderedStackMethod,
  spice_tag: spiceTagMethod,
});

// ═══════════ 胡闹厨房：全都好吃 (Overcooked! AYCE) 对标机制：双向变速传送带、高压洗碗脉冲、厨余再生桶 ═══════════
const KR_CONVEYOR_MODES = Object.freeze({
  normal: Object.freeze({ id: 'normal', label: '⚙️常速传送', speedMult: 1.0, tipBonus: 0 }),
  turbo: Object.freeze({ id: 'turbo', label: '⚡极速涡轮', speedMult: 1.6, tipBonus: 0.15 }),
  reverse: Object.freeze({ id: 'reverse', label: '🔄逆向回流', speedMult: -1.0, salvageScore: 10 }),
});

// 回流只为实际在掉落边缘的食材记一次功劳。独立规则预览没有地图，沿用其传入的风险提示。
const rescuedIngredients = new WeakSet();
function rescueEdgeIngredient(state) {
  if (!Array.isArray(state.tiles)) return state.aboutToFall !== false && state.edgeIngredient !== false;
  if (state._beltDirReversed) return false;
  const atRisk = state.tiles.find(t => {
    if (t.kind !== 'belt' || t.item?.t !== 'ing' || rescuedIngredients.has(t.item)) return false;
    const [dx, dz] = t.dir;
    const c = t.c + dx;
    return c >= 0 && c < KR_COLS && state.tiles[(t.r + dz) * KR_COLS + c]?.kind === 'trash';
  });
  if (!atRisk) return false;
  rescuedIngredients.add(atRisk.item);
  return true;
}

function evalConveyorShift(state = {}, modeId = null) {
  if (!state || typeof state !== 'object') return { ok: false };
  const order = ['normal', 'turbo', 'reverse'];
  const nextId = (modeId && KR_CONVEYOR_MODES[modeId]) ? modeId : order[(order.indexOf(state.conveyorMode || 'normal') + 1) % order.length];
  const mode = KR_CONVEYOR_MODES[nextId] || KR_CONVEYOR_MODES.normal;
  state.conveyorMode = mode.id; state.conveyorSpeedMult = mode.speedMult; state.conveyorTipBonus = mode.tipBonus ?? 0; state.beltRev = mode.id === 'reverse';
  const salvaged = mode.id === 'reverse' && rescueEdgeIngredient(state);
  const bonusScore = salvaged ? (mode.salvageScore || 10) : 0;
  if (salvaged) { state.score = (Number(state.score) || 0) + bonusScore; state.salvagedCount = (Number(state.salvagedCount) || 0) + 1; if (state.aboutToFall) state.aboutToFall = false; }
  (state.events ||= []).push({ t: 'conveyor-shift', type: 'conveyor-shift', mode: mode.id, speedMult: mode.speedMult, salvaged, bonusScore, label: mode.label });
  return { ok: true, mode: mode.id, id: mode.id, label: mode.label, speedMult: mode.speedMult, conveyorSpeedMult: mode.speedMult, tipBonus: mode.tipBonus ?? 0, salvaged, bonusScore };
}

function triggerDishwasherPulse(state = {}) {
  if (!state || typeof state !== 'object') return { ok: false, cleanedCount: 0, bonusScore: 0, label: '🫧高压净盘脉冲' };
  if (state.dishwasherCooldown > 0) return { ok: false, cleanedCount: 0, bonusScore: 0, cooldown: state.dishwasherCooldown };
  const live = Array.isArray(state.tiles);
  const dirtyBefore = live
    ? state.tiles.reduce((s, t) => s + ((t?.kind === 'sink' || t?.kind === 'plates') ? (Number(t.dirty) || 0) : 0), 0)
    : Math.max(0, Number(state.dirtyPlates) || 0);
  if (dirtyBefore < 1) return { ok: false, cleanedCount: 0, bonusScore: 0 };
  const cleanedCount = Math.min(3, dirtyBefore);
  if (live) {
    let rem = cleanedCount;
    for (const t of state.tiles) {
      if (!rem) break;
      if (!(t?.kind === 'sink' || t?.kind === 'plates') || !(t.dirty > 0)) continue;
      const take = Math.min(rem, t.dirty);
      t.dirty -= take;
      t.clean = (t.clean || 0) + take;
      t.prog = 0;
      rem -= take;
    }
  } else {
    state.dirtyPlates = dirtyBefore - cleanedCount;
    state.cleanPlates = (Number(state.cleanPlates) || 0) + cleanedCount;
  }
  const bonusScore = cleanedCount * 6;
  state.score = (Number(state.score) || 0) + bonusScore; state.dishwasherCooldown = 8;
  if (state.stats) state.stats.washed = (state.stats.washed || 0) + cleanedCount;
  (state.events ||= []).push({ t: 'dishwasher-pulse', type: 'dishwasher-pulse', cleanedCount, bonusScore, label: '🫧高压净盘脉冲' });
  return { ok: true, cleanedCount, bonusScore, label: '🫧高压净盘脉冲' };
}

function recycleCompost(state = {}, item = 'burnt') {
  if (!state || typeof state !== 'object') return { ok: false, ecoBonus: 0, stoveSpeedMult: 1.0, label: '♻️厨余再生增效' };
  const isBurnt = item === 'burnt' || item === 'spoiled' || Boolean(item?.burnt || item?.spoiled);
  if (!isBurnt) return { ok: false, ecoBonus: 0, stoveSpeedMult: Number(state.stoveSpeedMult) || 1.0, label: '♻️厨余再生增效' };
  if (item && typeof item === 'object') {
    item.burnt = false; item.spoiled = false; item.onFire = false;
    if (Array.isArray(item.items)) item.items = [];
    if ('prog' in item) item.prog = 0;
    if ('over' in item) item.over = 0;
    if ('done' in item) item.done = false;
  }
  state.score = (Number(state.score) || 0) + 6; state.compostBuffTimer = 6; state.stoveSpeedMult = 1.12; state.compostRecycled = (Number(state.compostRecycled) || 0) + 1;
  (state.events ||= []).push({ t: 'compost-recycle', type: 'compost-recycle', ecoBonus: 6, stoveSpeedMult: 1.12, label: '♻️厨余再生增效' });
  return { ok: true, ecoBonus: 6, stoveSpeedMult: 1.12, label: '♻️厨余再生增效' };
}

for (const [k, v] of Object.entries({ conveyorModes: KR_CONVEYOR_MODES, evalConveyorShift, triggerDishwasherPulse, recycleCompost })) {
  Object.defineProperty(KR_LEVELS, k, { value: v, enumerable: false, configurable: true });
  Object.defineProperty(krLevel, k, { value: v, enumerable: true, configurable: true });
  Object.defineProperty(KR_STAGE_TRIALS, k, { value: v, enumerable: false, configurable: true });
}

// ═══════════ 胡闹厨房 2 对标机制：隔空高抛投掷、灶台突发火情与灭火器抢险、VIP 黄金加急单 ═══════════
function resolveChef(state, whoKey = 'p1') {
  if (!state) return { ch: null, partner: null };
  let ch = null;
  if (whoKey && typeof whoKey === 'object') {
    ch = whoKey;
  } else if (Array.isArray(state.chefs)) {
    if (whoKey === 'p2' || whoKey === 1) ch = state.chefs[1] || null;
    else if (whoKey === 'p1' || whoKey === 0) {
      ch = (state.chefs[0]?.hold || state.chefs[0]?.hand) ? state.chefs[0] : (state.chefs[state.active || 0] || state.chefs[0] || null);
    } else ch = state.chefs[state.active || 0] || state.chefs[0] || null;
  } else if (state.players && typeof state.players === 'object') {
    ch = state.players[whoKey] || state.players.p1 || null;
  } else if (state.chefs && typeof state.chefs === 'object') {
    ch = state.chefs[whoKey] || state.chefs.p1 || null;
  }
  let partner = null;
  if (Array.isArray(state.chefs)) partner = state.chefs.find((c) => c && c !== ch) || null;
  else if (state.players && typeof state.players === 'object') partner = state.players[whoKey === 'p2' ? 'p1' : 'p2'] || null;
  else if (state.chefs && typeof state.chefs === 'object') partner = state.chefs[whoKey === 'p2' ? 'p1' : 'p2'] || null;
  return { ch, partner: state.roomRole === 'guest' ? null : partner };
}

function resolveFacingDir(ch) {
  let dc = 0, dr = 0;
  if (ch?.dir) {
    if (Array.isArray(ch.dir)) { dc = Math.sign(ch.dir[0]) || 0; dr = Math.sign(ch.dir[1]) || 0; }
    else if (typeof ch.dir === 'object') { dc = Math.sign(ch.dir.dc ?? ch.dir.x ?? 0) || 0; dr = Math.sign(ch.dir.dr ?? ch.dir.z ?? ch.dir.y ?? 0) || 0; }
    else if (typeof ch.dir === 'string') {
      const s = ch.dir.toLowerCase();
      if (s === 'right' || s === 'e' || s === 'east' || s === '>') dc = 1;
      else if (s === 'left' || s === 'w' || s === 'west' || s === '<') dc = -1;
      else if (s === 'up' || s === 'n' || s === 'north' || s === '^') dr = -1;
      else if (s === 'down' || s === 's' || s === 'south' || s === 'v') dr = 1;
    }
  }
  if (!dc && !dr) {
    const ax = Math.abs(ch?.fx ?? 0), az = Math.abs(ch?.fz ?? 0);
    dc = ax >= az ? (Math.sign(ch?.fx) || 0) : 0;
    dr = ax >= az ? 0 : (Math.sign(ch?.fz) || 1);
  }
  if (!dc && !dr) dr = 1;
  return [dc, dr];
}

function isNeedyPotStation(st, hand) {
  if (!st || st.fire > 0 || st.onFire) return null;
  const pot = (st.item && (st.item.t === 'pot' || st.item.type === 'pot')) ? st.item : (st.type === 'pot' ? st : null);
  if (!pot || pot.burnt || pot.onFire) return null;
  const items = Array.isArray(pot.items) ? pot.items : (pot.items = []);
  const id = hand?.id || 'tomato';
  const cap = items[0] === 'rice' || id === 'rice' ? 1 : 3;
  if (items.length >= cap) return null;
  if (id === 'rice' && items.length > 0) return null;
  if (id !== 'rice' && items.includes('rice')) return null;
  if (items.length > 0 && items[0] !== id) return null;
  return pot;
}

function isEmptySurfaceStation(st) {
  if (!st || st.fire > 0 || st.onFire || st.item) return false;
  return st.kind === 'board' || st.kind === 'counter' || st.kind === 'belt' || st.type === 'board' || st.type === 'counter';
}

function throwIngredient(state, whoKey = 'p1') {
  const { ch, partner } = resolveChef(state, whoKey);
  if (!ch || ch.stun > 0) return false;
  const hand = ch.hold || ch.hand;
  const isIng = !!hand && (hand.t === 'ing' || hand.kind === 'ing' || (typeof hand.id === 'string' && !!KR_INGREDIENTS[hand.id]));
  if (!isIng) return false;
  const cols = state.cols || KR_COLS, rows = state.rows || KR_ROWS;
  const x0 = Number.isFinite(ch.x) ? ch.x : (Number(ch.c) || 0) + 0.5;
  const z0 = Number.isFinite(ch.z) ? ch.z : (Number(ch.r) || 0) + 0.5;
  const c0 = Number.isFinite(ch.c) ? ch.c : Math.floor(x0);
  const r0 = Number.isFinite(ch.r) ? ch.r : Math.floor(z0);
  const [dc, dr] = resolveFacingDir(ch);
  const allStations = [];
  if (Array.isArray(state.tiles)) allStations.push(...state.tiles);
  if (state.stations) {
    const sList = Array.isArray(state.stations) ? state.stations : Object.values(state.stations);
    for (const s of sList) if (s && !allStations.includes(s)) allStations.push(s);
  }
  const tileAtCoord = (c, r) => {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return null;
    if (Array.isArray(state.tiles)) return state.tiles[r * cols + c] || null;
    return allStations.find((s) => s.c === c && s.r === r) || null;
  };
  const ray = [];
  for (const step of [1, 2, 3]) {
    const t = tileAtCoord(c0 + dc * step, r0 + dr * step);
    if (!t && Array.isArray(state.tiles)) break;
    if (t?.kind === 'deco') break;
    ray.push({ step, c: c0 + dc * step, r: r0 + dr * step, t });
  }
  const partnerEmpty = !!(partner && !partner.hold && !partner.hand && !(partner.stun > 0));
  const px = partner ? (Number.isFinite(partner.x) ? partner.x : (Number(partner.c) || 0) + 0.5) : -99;
  const pz = partner ? (Number.isFinite(partner.z) ? partner.z : (Number(partner.r) || 0) + 0.5) : -99;
  const pc = partner ? (Number.isFinite(partner.c) ? partner.c : Math.floor(px)) : -99;
  const pr = partner ? (Number.isFinite(partner.r) ? partner.r : Math.floor(pz)) : -99;

  const commitPartnerCatch = () => {
    partner.hold = partner.hand = hand; partner.catchBoost = 2.5;
    ch.hold = ch.hand = null;
    state.throwHits = (state.throwHits || 0) + 1;
    if (state.stats) state.stats.throws = (state.stats.throws || 0) + 1;
    state.score = (state.score || 0) + 10;
    const ev = { t: 'catch', type: 'throw-catch', target: 'partner', bonus: 10, c: pc, r: pr, fromC: c0, fromR: r0, id: hand.id || 'tomato', chopped: !!hand.chopped };
    (state.events ||= []).push(ev);
    return { ok: true, target: 'partner', bonus: 10, partner, event: ev };
  };
  const commitPotCatch = (st, pot) => {
    const id = hand.id || 'tomato';
    pot.items.push(id);
    if (st !== pot && !Array.isArray(st.items)) st.items = pot.items;
    pot.done = false; pot.over = 0;
    const needTime = id === 'rice' ? 5 : (2.4 + 1.0 * pot.items.length);
    pot.prog = Math.min(needTime, (pot.prog || 0) + Math.max(1.2, needTime * 0.35));
    ch.hold = ch.hand = null;
    state.throwHits = (state.throwHits || 0) + 1;
    if (state.stats) state.stats.throws = (state.stats.throws || 0) + 1;
    state.score = (state.score || 0) + 8;
    const ev = { t: 'throw-pot', type: 'throw-catch', target: 'pot', bonus: 8, c: st.c, r: st.r, fromC: c0, fromR: r0, id, chopped: true, count: pot.items.length, need: id === 'rice' ? 1 : 3 };
    (state.events ||= []).push(ev);
    return { ok: true, target: 'pot', bonus: 8, tile: st, pot, event: ev };
  };
  const commitSurfaceLand = (st) => {
    st.item = hand; st.prog = 0; ch.hold = ch.hand = null;
    state.throwHits = (state.throwHits || 0) + 1;
    if (state.stats) state.stats.throws = (state.stats.throws || 0) + 1;
    const targetKind = (st.kind === 'board' || st.type === 'board') ? 'board' : 'counter';
    const ev = { t: 'throw-land', type: 'throw-catch', target: targetKind, bonus: 0, c: st.c, r: st.r, fromC: c0, fromR: r0, id: hand.id || 'tomato', chopped: !!hand.chopped };
    (state.events ||= []).push(ev);
    return { ok: true, target: targetKind, bonus: 0, tile: st, event: ev };
  };

  // 1. 沿朝向 1..3 格扫描：优先直接命中搭档空手或待下锅汤锅（可飞越隔台/水面），其次落入空案板或空台面
  for (const rStep of ray) {
    if (partnerEmpty && pc === rStep.c && pr === rStep.r) return commitPartnerCatch();
    const pot = isNeedyPotStation(rStep.t, hand);
    if (pot) return commitPotCatch(rStep.t, pot);
  }
  for (const rStep of ray) if (rStep.t && (rStep.t.kind === 'board' || rStep.t.type === 'board') && isEmptySurfaceStation(rStep.t)) return commitSurfaceLand(rStep.t);
  for (const rStep of ray) if (rStep.t && isEmptySurfaceStation(rStep.t)) return commitSurfaceLand(rStep.t);

  // 2. 3 格内智能辅助瞄准（Smart-Assist）：优先正前方扇区内的空手搭档、待煮汤锅或空案板/台面
  if (partnerEmpty) {
    const dx = px - x0, dz = pz - z0, dist = Math.hypot(dx, dz);
    if (dist > 0.25 && dist <= 3.5 && (dx * dc + dz * dr) / dist >= 0.35) return commitPartnerCatch();
  }
  const nearPots = allStations
    .map((st) => ({ st, pot: isNeedyPotStation(st, hand), dist: Math.hypot((st.c ?? 0) - c0, (st.r ?? 0) - r0), dot: ((st.c ?? 0) - c0) * dc + ((st.r ?? 0) - r0) * dr }))
    .filter((x) => x.pot && x.dist <= 3.5)
    .sort((a, b) => (b.dot >= 0 ? 1 : 0) - (a.dot >= 0 ? 1 : 0) || a.dist - b.dist);
  if (nearPots.length) return commitPotCatch(nearPots[0].st, nearPots[0].pot);
  if (partnerEmpty && Math.hypot(px - x0, pz - z0) <= 3.2) return commitPartnerCatch();
  const nearSurfaces = allStations
    .filter((st) => isEmptySurfaceStation(st) && Math.hypot((st.c ?? 0) - c0, (st.r ?? 0) - r0) <= 3.5)
    .sort((a, b) => {
      const aBoard = (a.kind === 'board' || a.type === 'board') ? 1 : 0, bBoard = (b.kind === 'board' || b.type === 'board') ? 1 : 0;
      const aDot = ((a.c ?? 0) - c0) * dc + ((a.r ?? 0) - r0) * dr, bDot = ((b.c ?? 0) - c0) * dc + ((b.r ?? 0) - r0) * dr;
      return (bDot >= 0 ? 1 : 0) - (aDot >= 0 ? 1 : 0) || bBoard - aBoard || Math.hypot(a.c - c0, a.r - r0) - Math.hypot(b.c - c0, b.r - r0);
    });
  if (nearSurfaces.length) return commitSurfaceLand(nearSurfaces[0]);

  // 3. 兜底：若前方 1..3 格有空地面则抛落地面
  for (let i = ray.length - 1; i >= 0; i--) {
    const t = ray[i].t;
    if (t && (t.kind === 'floor' || t.kind === 'ice' || t.kind === 'gang') && !t.item && !(t.fire > 0)) return commitSurfaceLand(t);
  }
  return false;
}

function igniteStove(state, key = null) {
  if (!state) return null;
  let st = null;
  if (key && typeof key === 'object' && !Array.isArray(key)) {
    if ('kind' in key || 'type' in key || 'onFire' in key || 'fire' in key) st = key;
    else if (Number.isFinite(key.c) && Number.isFinite(key.r) && Array.isArray(state.tiles)) st = state.tiles.find((t) => t.c === key.c && t.r === key.r) || null;
  } else if (Array.isArray(key) && key.length >= 2 && Array.isArray(state.tiles)) {
    st = state.tiles.find((t) => t.c === key[0] && t.r === key[1]) || null;
  } else if (typeof key === 'string') {
    if (state.stations && state.stations[key]) st = state.stations[key];
    else if (key.includes(',') && Array.isArray(state.tiles)) {
      const [c, r] = key.split(',').map((n) => Number(n.trim()));
      st = state.tiles.find((t) => t.c === c && t.r === r) || null;
    } else if (Array.isArray(state.tiles)) {
      const digits = key.replace(/\D+/g, ''), idx = digits ? Number(digits) : 0;
      const stoves = state.tiles.filter((t) => t.kind === 'stove' || t.type === 'pot');
      st = stoves[idx] || stoves[0] || null;
    }
  } else if (typeof key === 'number' && Array.isArray(state.tiles)) {
    const stoves = state.tiles.filter((t) => t.kind === 'stove' || t.type === 'pot');
    st = stoves[key] || state.tiles[key] || stoves[0] || null;
  }
  if (!st && Array.isArray(state.tiles)) {
    st = state.tiles.find((t) => t.kind === 'stove' && !t.onFire && !(t.fire > 0)) || state.tiles.find((t) => t.kind === 'stove') || state.tiles[0] || null;
  }
  if (!st && state.stations && typeof state.stations === 'object') {
    const list = Array.isArray(state.stations) ? state.stations : Object.values(state.stations);
    st = list.find((s) => s.type === 'pot' || s.kind === 'stove') || list[0] || null;
  }
  if (!st) return null;
  st.onFire = true; st.fire = Math.max(1, Number(st.fire) || 1); st.burnt = true;
  if (st.item && (st.item.t === 'pot' || st.item.type === 'pot')) { st.item.burnt = true; st.item.onFire = true; }
  state.fires = (state.fires || 0) + 1;
  if (state.stats) { state.stats.fires = (state.stats.fires || 0) + 1; state.stats.burnt = (state.stats.burnt || 0) + 1; }
  const ev = { t: 'fire', type: 'stove-fire', c: st.c, r: st.r, onFire: true };
  (state.events ||= []).push(ev);
  return st;
}

function extinguishFire(state, whoKey = 'p1') {
  if (!state) return false;
  const list = [];
  if (Array.isArray(state.tiles)) list.push(...state.tiles);
  if (state.stations) {
    const sList = Array.isArray(state.stations) ? state.stations : Object.values(state.stations);
    for (const s of sList) if (s && !list.includes(s)) list.push(s);
  }
  const burning = list.filter((st) => st && (st.onFire || st.fire > 0 || st.burnt || (st.kind === 'stove' && st.item?.burnt)));
  if (!burning.length) return false;
  for (const st of burning) {
    st.onFire = false; st.fire = 0; st.burnt = false; st.prog = 0;
    if (st.item && (st.item.t === 'pot' || st.item.type === 'pot' || st.item.burnt)) {
      Object.assign(st.item, { items: [], prog: 0, done: false, over: 0, burnt: false, onFire: false });
    }
    if (Array.isArray(st.items)) { st.items = []; st.done = false; st.over = 0; }
  }
  state.firesExtinguished = (state.firesExtinguished || 0) + 1;
  if (state.stats) state.stats.extinguished = (state.stats.extinguished || 0) + 1;
  if (state.campFlags) state.campFlags.extinguished = true;
  state.score = (state.score || 0) + 12;
  const first = burning[0];
  const ev = { t: 'extinguish', type: 'fire-extinguished', bonus: 12, who: whoKey, c: first?.c, r: first?.r };
  (state.events ||= []).push(ev);
  return { ok: true, type: 'fire-extinguished', bonus: 12, extinguished: burning.length, firesExtinguished: state.firesExtinguished, event: ev };
}

function spawnVipOrder(state, recipeId = null) {
  if (!state) return null;
  const fallbackRec = state.level?.recipes?.[0] || 'tomato_soup';
  const rec = KR_RECIPES[(recipeId && KR_RECIPES[recipeId]) ? recipeId : fallbackRec] || KR_RECIPES.tomato_soup;
  const stdTime = Number(state.level?.orderTime || state.orderTime) || 80;
  const maxTime = Number((stdTime * 0.75).toFixed(2));
  state.orderSeq = (state.orderSeq || 0) + 1;
  const order = { id: state.orderSeq, recipe: rec.id, vip: true, maxTime, limit: maxTime, left: maxTime, timeLeft: maxTime, basePrice: rec.price, crownBonus: 15, mult: 1.5 };
  (state.orders ||= []).push(order);
  (state.events ||= []).push({ t: 'order', type: 'vip-order', recipe: rec.id, vip: true, maxTime });
  return order;
}

function guideTargetHelper(k, { walkable, hasAdjacentWalkable, matchOrder, tileAt }) {
  if (!k) return null;
  const chef = k.chefs[k.coop ? 0 : k.active], hd = chef?.hold;
  const mark = (t, label) => (t ? { c: t.c, r: t.r, label } : null);
  const fireTile = k.tiles.find((t) => t.fire > 0 || t.onFire);
  if (fireTile) {
    if (hd?.t === 'ext') return mark(fireTile, '🧯按住E灭火');
    return mark(k.tiles.find((t) => t.item?.t === 'ext') || fireTile, '🧯按空格拿灭火器');
  }
  if (hd?.t === 'ext') {
    const extCounter = k.tiles.find((t) => t.ch === 'E' && !t.item) ||
      k.tiles.find((t) => t.kind === 'counter' && !t.item && t.c > 0 && t.c < KR_COLS - 1 && t.r > 0 && t.r < KR_ROWS - 1 && hasAdjacentWalkable(k, t));
    return mark(extCounter, '放下灭火器');
  }
  if (hd?.t === 'pot' && hd.burnt) return mark(k.tiles.find((t) => t.kind === 'trash'), '🗑️按空格倒掉糊锅');
  if (k.campId === 5 && !k.campFlags?.trashed) {
    const burntStove = k.tiles.find((t) => t.kind === 'stove' && t.item?.t === 'pot' && t.item.burnt);
    if (burntStove) return mark(burntStove, '💥按空格端起糊锅');
  }
  if (hd?.t === 'pot' && !hd.burnt && !hd.items.length) return mark(k.tiles.find((t) => t.kind === 'stove' && !t.item), '🍲放回空灶台');
  if (hd?.t === 'dirty') return mark(k.tiles.find((t) => t.kind === 'sink'), '🫧按空格放进水槽');
  if (k.campId === 4 && !k.campFlags?.washed) {
    const sink = k.tiles.find((t) => t.kind === 'sink' && t.dirty > 0) || k.tiles.find((t) => t.kind === 'sink');
    if (sink?.dirty > 0) return mark(sink, '🫧按住E洗净脏盘');
    return mark(k.tiles.find((t) => t.kind === 'plates' && t.dirty > 0) || sink, '🍽️按空格拿脏盘');
  }
  if (k.campId === 4 && k.campFlags?.washed && !k.campFlags?.beltRev) {
    const belt = k.tiles.find((t) => t.kind === 'belt');
    if (belt) return mark(belt, '🔄按B键体验履带换向');
  }
  if (k.campId === 5 && k.campFlags?.extinguished && k.campFlags?.trashed && !k.campFlags?.momoUsed && k.served >= 1) {
    const target = k.tiles.find((t) => t.kind === 'board' || t.kind === 'stove');
    if (target) return mark(target, '🐾按G键召唤大喵毕业');
  }
  if (hd?.t === 'plate' && !hd.dirty && hd.items.length > 0 && matchOrder(k, hd)) {
    if (k.campId === 2 && !hd.garnished) {
      const emptyBoard = k.tiles.find((t) => t.kind === 'board' && !t.item);
      if (emptyBoard) return mark(emptyBoard, '🌿放案板按住E精修');
    }
    if (k.campId === 4) {
      if (k.beltRev) {
        const revBelt = k.tiles.find((t) => t.kind === 'belt');
        if (revBelt) return mark(revBelt, '🔄再按B键恢复向右送餐');
      }
      const belt = k.tiles.find((t) => t.kind === 'belt' && !t.item && t.dir?.[0] > 0);
      if (belt) return mark(belt, '⏩放上传送带送餐');
    }
    return mark(k.tiles.find((t) => t.kind === 'delivery'), '🛎️按空格交单出餐');
  }
  const boardPlate = k.tiles.find((t) => t.kind === 'board' && t.item?.t === 'plate' && !t.item.dirty && t.item.items.length > 0);
  if (boardPlate) return mark(boardPlate, boardPlate.item.garnished ? '🍽️按空格端起餐盘' : '🌿按住E主厨精修');
  if (k.campId === 2) {
    const plateTile = k.tiles.find((t) => t.item?.t === 'plate' && !t.item.dirty);
    const onPlate = hd?.t === 'plate' ? hd.items : (plateTile?.item?.items || []);
    for (const needId of ['lettuce', 'tomato']) {
      if (onPlate.includes(needId)) continue;
      if (hd?.t === 'ing' && hd.id === needId && hd.chopped) return mark(plateTile || k.tiles.find((t) => t.kind === 'plates'), '🍽️装进干净盘子');
      const choppedTile = k.tiles.find((t) => t.item?.t === 'ing' && t.item.id === needId && t.item.chopped);
      if (choppedTile) {
        if (hd?.t === 'plate') return mark(choppedTile, '🥗按空格装入盘中');
        if (plateTile) return mark(choppedTile, '🥗拿起切好的菜');
        return mark(k.tiles.find((t) => t.kind === 'plates' && t.clean > 0) || choppedTile, '🍽️拿干净盘子');
      }
      const rawBoard = k.tiles.find((t) => t.kind === 'board' && t.item?.t === 'ing' && !t.item.chopped);
      if (rawBoard) return mark(rawBoard, '🔪按住E切碎');
      if (hd?.t === 'ing' && !hd.chopped) return mark(k.tiles.find((t) => t.kind === 'board' && !t.item), '🔪放案板按住E切');
      return mark(k.tiles.find((t) => t.kind === 'crate' && t.ing === needId), `拿${KR_INGREDIENTS[needId].name}`);
    }
  }
  const cookedStove = k.tiles.find((t) => t.kind === 'stove' && t.item?.t === 'pot' && t.item.done && !t.item.burnt);
  if (cookedStove) {
    if (hd?.t === 'plate' && !hd.dirty) return mark(cookedStove, '🍲按空格盛出浓汤');
    return mark(k.tiles.find((t) => (t.kind === 'sink' || t.kind === 'plates') && t.clean > 0) || cookedStove, '🍽️按空格拿干净盘子');
  }
  const fullStove = k.tiles.find((t) => t.kind === 'stove' && t.item?.t === 'pot' && t.item.items.length >= 3 && !t.item.burnt);
  if (fullStove) {
    if (hd?.t === 'plate' && !hd.dirty) return mark(fullStove, '⏳等待煮熟盛汤');
    return mark(k.tiles.find((t) => (t.kind === 'plates' || t.kind === 'sink') && t.clean > 0) || fullStove, '🍽️先拿干净盘子等候');
  }
  if (k.campId === 3) {
    const midChopped = k.tiles.find((t) => t.c >= 6 && t.item?.t === 'ing' && t.item.chopped);
    if (midChopped || k.chefs[1]?.hold?.t === 'ing') {
      if (!k.coop && k.active === 0) return { c: Math.floor(k.chefs[1].x), r: Math.floor(k.chefs[1].z), label: '🔄按Q键切换到右厨' };
      if (k.chefs[1]?.hold?.t === 'ing') return mark(k.tiles.find((t) => t.kind === 'stove' && t.c >= 8 && t.item?.t === 'pot'), '🍲按空格下锅(3/3)');
      return mark(midChopped, walkable(k, midChopped) ? '🍅按空格从地上捡起番茄' : '🍅按空格拿起番茄');
    }
    if (!k.coop && k.active === 1) return { c: Math.floor(k.chefs[0].x), r: Math.floor(k.chefs[0].z), label: '🔄按Q键切回左厨切菜' };
    if (hd?.t === 'ing' && hd.chopped && chef.x < 6) return mark(tileAt(k, 7, 3) || tileAt(k, 6, 3), '🎯按R隔空抛投到对面地上/台面');
  }
  const targetStove = k.tiles.find((t) => t.kind === 'stove' && t.item?.t === 'pot' && !t.item.burnt && t.item.items.length > 0 && t.item.items.length < 3) ||
    k.tiles.find((t) => t.kind === 'stove' && t.item?.t === 'pot' && !t.item.burnt);
  if (hd?.t === 'ing' && hd.chopped) return mark(targetStove, `🍲放进同一口锅(${(targetStove?.item?.items?.length || 0) + 1}/3)`);
  const choppedReady = k.tiles.find((t) => (t.kind === 'board' || t.kind === 'counter' || t.kind === 'belt' || walkable(k, t)) && t.item?.t === 'ing' && t.item.chopped);
  if (choppedReady) return mark(choppedReady, walkable(k, choppedReady) ? '🍅按空格从地上捡起切好的菜' : '🍅按空格拿起切好的菜');
  const rawBoard = k.tiles.find((t) => t.kind === 'board' && t.item?.t === 'ing' && !t.item.chopped);
  if (rawBoard) return mark(rawBoard, k.campId === 5 && !k.momoUsed ? '🐾按G键召唤大喵切菜' : '🔪按住E切碎');
  const rawLoose = k.tiles.find((t) => (t.kind === 'counter' || walkable(k, t)) && t.item?.t === 'ing' && !t.item.chopped);
  if (!hd && rawLoose) return mark(rawLoose, walkable(k, rawLoose) ? '🍅按空格从地上捡起食材' : '🍅按空格拿起食材');
  if (hd?.t === 'ing' && !hd.chopped) return mark(k.tiles.find((t) => t.kind === 'board' && !t.item), '🔪放案板按住E切碎');
  return mark(k.tiles.find((t) => t.kind === 'crate' && t.ing === 'tomato') || k.tiles.find((t) => t.kind === 'crate'), '🍅按空格拿番茄');
}

function calcOrderTip(baseTip = 10, ratioLeft = 1) {
  const base = Math.max(0, Number(baseTip) || 0);
  const r = Math.max(0, Math.min(1, Number(ratioLeft) || 0));
  if (r <= 0 || base <= 0) return 0;
  if (r >= 0.75) return Math.max(1, Math.round(base * r));
  if (r >= 0.4) return Math.max(1, Math.round(base * r * 0.85));
  return Math.max(0, Math.floor(base * r * 0.6));
}
calcOrderTip.tier = (baseTip = 10, ratioLeft = 1) => {
  const r = Math.max(0, Math.min(1, Number(ratioLeft) || 0));
  const tip = calcOrderTip(baseTip, r);
  const tier = r <= 0 ? 'expired' : r >= 0.75 ? 'hot' : r >= 0.4 ? 'warm' : 'cold';
  return { tier, tip, ratio: Number(r.toFixed(3)) };
};

const chapterOf = (levelId = 1) => {
  const n = Math.max(1, Math.min(12, Number(levelId) | 0 || 1));
  return KR_CHAPTERS.find((ch) => ch.levels.includes(n)) || KR_CHAPTERS[0];
};

const LEVEL_ROLE_BY_N = Object.freeze({
  1: 'teach', 2: 'twist', 3: 'exam',
  4: 'practice', 5: 'twist', 6: 'exam',
  7: 'teach', 8: 'twist', 9: 'exam',
  10: 'practice', 11: 'twist', 12: 'exam',
});
for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
  const lv = krLevel(n);
  const ch = chapterOf(n);
  if (lv && !Object.isFrozen(lv)) {
    lv.chapter = ch.id;
    lv.chapterName = ch.name;
    lv.role = LEVEL_ROLE_BY_N[n];
    lv.secretGoal = KR_SECRET_GOALS[n];
  }
}

const KR_META_BUNDLE = {
  chapters: KR_CHAPTERS,
  chapterOf,
  secretGoals: KR_SECRET_GOALS,
  checkSecretGoal,
  cookingMethods: KR_COOKING_METHODS,
  calcOrderTip,
  throwIngredient,
  igniteStove,
  igniteCell: igniteStove,
  extinguishFire,
  spawnVipOrder,
  guideTarget: guideTargetHelper,
};
for (const [k, v] of Object.entries(KR_META_BUNDLE)) {
  Object.defineProperty(KR_LEVELS, k, { value: v, enumerable: false, configurable: true });
  Object.defineProperty(krLevel, k, { value: v, enumerable: true, configurable: true });
  Object.defineProperty(KR_STAGE_TRIALS, k, { value: v, enumerable: false, configurable: true });
}
Object.freeze(KR_LEVELS);
Object.freeze(KR_EXTRA_LEVELS);
Object.freeze(KR_STAGE_TRIALS);

// 每关场景风格：沿用 bistro-levels.js 的十套配色；装饰格 k 用的摆件按风格挑（js/models/kitchen-props.js）
export const KR_PROPS = Object.freeze({
  1: ['kc_spice_rack', 'kc_bunting_post'], 2: ['kc_neon_sign', 'kc_diner_stool'], 3: ['kc_wine_barrel', 'kc_pendant_post'],
  4: ['kc_wheat_sack', 'kc_hay_bale'], 5: ['kc_plate_shelf', 'kc_blue_vase'], 6: ['kc_buoy_post', 'kc_rope_barrel'],
  7: ['kc_brick_oven', 'kc_lantern_post'], 8: ['kc_gear_lamp', 'kc_star_crate'], 9: ['kc_flower_cart', 'kc_trellis_pot'],
  10: ['kc_chandelier_stand', 'kc_banner_post'], 11: ['kc_plate_shelf', 'kc_neon_sign'], 12: ['kc_buoy_post', 'kc_chandelier_stand'],
});

const KR_MECH_NAMES = { split: '隔台传菜', sink: '洗盘子', ice: '冰面打滑', belt: '传送带', drift: '甲板漂开', fire: '锅糊起火', cart: '推车横穿', shift: '中途改造' };
// 开店准备面板上的一句话：本关菜单 + 本关机制
export function krLevelLine(stage) {
  // krLevel 已包含第 11、12 关的扩展关卡；这里不能再按基础十关截断，
  // 否则开店准备面板会把终局关卡误报成「主厨宴席」。
  const lv = krLevel(stage);
  const menu = lv.recipes.map((id) => `${KR_RECIPES[id].name}（${KR_RECIPES[id].steps}）`).join('；');
  const mech = lv.mech.map((m) => KR_MECH_NAMES[m]).filter(Boolean).join(' · ');
  return `${lv.name}：${menu}${mech ? `｜${mech}` : ''}`;
}

// 主厨训练营 · 5 课循序渐进教学关卡（不限时、无超时惩罚，逐个介绍厨房核心功能，完成目标即毕业）
export const KR_CAMP_LESSONS = Object.freeze([
  {
    campId: 1, n: 1, key: 'soup_basics', icon: '🍅🍲', tag: '基础必学',
    name: '番茄浓汤：三份同锅',
    title: '第 1 课 · 番茄浓汤（拿切与三份同锅）',
    short: '拿取切碎 · 3份同锅熬汤 · 装盘出餐',
    desc: '手把手学会最核心的熬汤流程：拿番茄→案板切碎→把 3 份切好的番茄放进同一口汤锅煮熟→拿干净盘子盛出交单。',
    teaches: ['空格/拿放：取食材与装盘', '按住E/操作：在案板切碎食材', '🍲三份同锅：切满3份放同一口锅才开煮'],
    mech: [], recipes: ['tomato_soup'], duration: 300, stars: [20, 24, 26], spawn: 999, orderTime: 300,
    tip: '教学第 1 课：切满 3 份番茄放进同一口汤锅煮熟，再用干净盘子盛出送到右上角出餐口！',
    map: ['#k#T##T###Dk#', '#...........#', 'B....###....S', '#..1.....2..#', 'B...........S', '#....###....#', '#...........#', 'k##B##P##X#k#'],
    steps: [
      '① 拿取食材：走到上方「🍅番茄箱」前，按【空格 / 拿放】拿 1 颗生番茄',
      '② 案板切碎：走到左侧「🔪案板」前，按住【E键 / 操作】把番茄切碎',
      '③ 三份同锅：把切好的番茄放进右侧「🍲汤锅」，共切 3 份放进同一口锅熬熟',
      '④ 盛盘出餐：去中下「🍽️盘架」拿干净盘子，去「🍲汤锅」盛汤送到「🛎️出餐口」！',
    ],
  },
  {
    campId: 2, n: 6, key: 'salad_rice', icon: '🥗🍱', tag: '菜谱进阶',
    name: '冷拼沙拉与煮饭精修',
    title: '第 2 课 · 免煮沙拉与煮饭精修（同盘组合·点缀）',
    short: '免煮沙拉 · 生米煮饭 · 案板精修+6小费',
    desc: '掌握两类复合菜谱：生菜+番茄切好免煮直接装同盘做「田园沙拉」；生米免切直接下锅煮熟+切鲜鱼做「鲜鱼饭」；装盘后放空案板按住 E 还能精修加小费！',
    teaches: ['🥗免煮冷拼：生菜+番茄切好直接装进同一个盘子', '🍚生米免切：生米直接下空锅煮熟，配切好的鲜鱼', '🌿主厨精修：装好菜的盘子放空案板按住E点缀（+6小费）'],
    mech: [], recipes: ['salad', 'fish_rice'], duration: 300, stars: [18, 22, 24], spawn: 999, orderTime: 300,
    tip: '教学第 2 课：切好生菜+番茄装进同一个盘子做沙拉（或盛出煮好的米饭+切鱼），放空案板按住E精修后出餐！',
    map: ['#L#T#F#R##Dk#', '#...........#', 'B....###....S', '#..1.....2..#', 'B...........S', '#....###....#', '#...........#', 'k##B##P##X#k#'],
    steps: [
      '① 切配食材：去上方拿「🥬生菜」和「🍅番茄」分别在左侧「🔪案板」切好',
      '② 同盘组合：去中下「🍽️盘架」拿干净盘子，把切好的生菜与番茄装进同一个盘子',
      '③ 主厨精修：把装好菜的盘子放到空「🔪案板」上，按住【E键 / 操作】点缀香草（+6小费）',
      '④ 送餐毕业：端起料理送到右上角「🛎️出餐口」按【空格 / 拿放】交单！',
    ],
  },
  {
    campId: 3, n: 2, key: 'split_throw', icon: '🤝🎯', tag: '双厨协作',
    name: '双厨换人·自由抛投·丢地上',
    title: '第 3 课 · 双厨换人、自由抛投与随手丢地上（Q换人·R抛投·空格放地）',
    short: 'Q键换人 · R键自由抛投 · 空格随手丢地上/捡起',
    desc: '当厨房被中间台面隔开时：用左厨切好食材，按 R 键随时随地自由抛投（可飞越隔台直接落到对面地面、台面、汤锅或搭档手里），平时面对空地按空格还能把物品随手丢地上暂存！',
    teaches: ['🔄 Q键/换人：随时切换操控左/右厨师（驻守副厨自动协力切洗）', '🎯 R键/自由抛投：无视隔台直接抛向搭档、汤锅、台面或对面地板', '📦 随手丢地上：面对空地按空格可把物品丢地上暂存，空手按空格捡起'],
    mech: ['split'], recipes: ['tomato_soup'], duration: 300, stars: [20, 24, 26], spawn: 999, orderTime: 300,
    tip: '教学第 3 课：右锅已有 2/3 份番茄！用左厨切 1 份番茄按 R 抛过中线（哪怕落在对面地上也能捡），按 Q 切右厨捡起下锅出餐！',
    map: ['#T#O##k####D#', '#.....#.....#', 'B.#...#.....S', '#..1..#..2..#', 'B.....#.....#', '#.#B..#..##.#', '#.....#.....X', 'k##T##k#P###k'],
    steps: [
      '① 左厨切菜：用左侧 1号厨师拿「🍅番茄」在「🔪案板」切好（面朝空地按空格可随手丢地上暂存）',
      '② 自由抛投：拿着切好的番茄朝右按【R键 / 抛投】直接越过隔台抛到右侧地面/台面（或放中间隔台）',
      '③ Q键换人：按【Q键 / 换人】切换到右侧 2号厨师',
      '④ 合璧出餐：用右厨从地上/台面捡起番茄放进右侧「🍲汤锅(2/3→3/3)」煮熟，盛盘送「🛎️出餐口」！',
    ],
  },
  {
    campId: 4, n: 5, key: 'sink_belt', icon: '🫧🔄', tag: '机关流水线',
    name: '水槽洗碗与回转传送带',
    title: '第 4 课 · 水槽洗碗与回转传送带（按住E洗碗·B换向）',
    short: '脏盘水槽洗净 · 履带自动送餐 · B键换向',
    desc: '盘架上只有脏盘子时，端去水槽按住 E 洗出干净盘子；把装好菜的盘子放上传送带即可自动运进出餐口，按 B 键还能反转履带方向！',
    teaches: ['🫧 水槽洗碗：端起脏盘放进水槽，按住E/操作洗出干净盘子', '⏩ 传送带运送：食材或成品盘放上履带自动前移，直通出餐口自动交单', '🔄 B键/换向：随时反转整条传送带的移动方向'],
    mech: ['sink', 'belt'], recipes: ['tomato_soup'], duration: 300, stars: [20, 24, 26], spawn: 999, orderTime: 300,
    tip: '教学第 4 课：端中下脏盘去旁边水槽按住E洗净，按B键体验履带换向，盛出右锅热汤放上传送带自动出餐！',
    map: ['#T#O##k##B#k#', '#...........#', 'B..1.###....S', '#..>>>>>>>D.#', '#........2..#', '#..###.###..X', '#...........#', 'k##P#W##k##k#'],
    steps: [
      '① 水槽洗碗：去中下「🍽️盘架」拿脏盘子，放进旁边的「🫧水槽」按住【E键 / 操作】洗净',
      '② 履带换向：按一下【B键 / 换向】体验反转传送带方向（再按一次恢复向右）',
      '③ 盛出浓汤：从水槽拿起洗好的「🍽️干净盘子」，去右侧「🍲已熟汤锅」盛出番茄汤',
      '④ 履带送餐：把装好汤的盘子放上中间「⏩传送带」自动运进出餐口（或直接交单）！',
    ],
  },
  {
    campId: 5, n: 7, key: 'fire_momo', icon: '🧯🐾', tag: '危机处理',
    name: '火灶灭火与大喵帮厨',
    title: '第 5 课 · 火灶灭火与大喵帮厨（灭火器·清糊锅·G大喵）',
    short: '灭火器扑火 · 垃圾桶清糊锅 · G键大喵绝招',
    desc: '锅煮熟太久不盛会烧糊起火！学会拿灭火器扑灭灶火、端糊锅去垃圾桶倒掉，以及按 G 键召唤大喵帮厨一键切菜、洗碗、看火救急！',
    teaches: ['🧯 灭火器扑火：拿起台面上的红灭火器，走近着火格按住E/操作扑灭', '🗑️ 垃圾桶清锅：烧糊的锅端去垃圾桶按空格倒空，再放回灶台', '🐾 G键/大喵绝招：一键切好案板生菜、重置热锅防糊、洗净脏盘'],
    mech: ['fire', 'sink'], recipes: ['tomato_soup'], duration: 300, stars: [20, 24, 26], spawn: 999, orderTime: 300,
    tip: '教学第 5 课：拿中间🧯灭火器扑灭右上灶火→把糊锅端去右下🗑️垃圾桶倒空→按G键召唤大喵切好番茄→下锅出餐毕业！',
    map: ['#F#R#T#k#D#k#', '#...........#', 'B..##...##..S', '#...........#', 'B..1.#E#.2..S', '#..##...##..#', 'W...........X', 'k##P##B####k#'],
    steps: [
      '① 紧急灭火：去中间台面拿起「🧯灭火器」，走近右上着火灶台按住【E键 / 操作】扑灭火焰',
      '② 清理糊锅：放下灭火器，端起「💥糊锅」走到右下「🗑️垃圾桶」按【空格】倒空并放回灶台',
      '③ 大喵帮厨：按【G键】或点击左上「🐾大喵绝招」，让大喵一键切好左侧案板上的番茄',
      '④ 毕业出餐：把切好的第 3 份番茄放进中排「🍲汤锅(2/3→3/3)」煮熟，盛盘送「🛎️出餐口」毕业！',
    ],
  },
]);
export const krCampLesson = (id) => KR_CAMP_LESSONS[Math.max(1, Math.min(KR_CAMP_LESSONS.length, id | 0 || 1)) - 1];
