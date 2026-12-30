// 鱼种数据供模型、玩法与存档校验共用；不加载渲染依赖。
export const FISH = [
  { id: 'silver', name: '小银鱼', price: 12, diff: 0.6, ai: 'smooth', color: '#cfe0ee', fin: '#9fb8cf', w: 34,
    hint: '悠然钓场浅水区最常见的银影，轻轻抛竿就能遇见。',
    desc: '通体覆着细碎银鳞的温顺小鱼，成群游过浅滩时像一捧被风吹散的碎银。',
    story: '几乎每一位小镇钓客的鱼护里，装进的第一条鱼都是小银鱼。它们性情平和，从不在鱼钩上使坏劲，甚至会好奇地啄一啄静止的红白浮漂。石头常说，别嫌小银鱼普通，裹上薄薄一层蛋液面糊下锅炸至金黄，那口酥到骨子里的鲜香，连最挑嘴的大喵都能连吃三条。' },
  { id: 'whisker', name: '胡须鱼', price: 20, diff: 0.9, ai: 'sink', color: '#f3b27a', fin: '#d98a4a', w: 28, whisker: true,
    hint: '喜欢贴着池底泥沙慢吞吞觅食，浮漂微沉时留意收线。',
    desc: '嘴角挂着两撇滑稽长须的底栖鱼类，游动时像一位背着手巡视水草的老先生。',
    story: '胡须鱼总是贴着池底最柔软的泥沙打转，用那对灵敏的触须探寻水草根部的螺蛳与碎饵。它们咬钩时的动作不疾不徐，却有一股往深水里钻的倔强牛劲。老辈镇民相信，胡须鱼的须子越长，说明今年池塘的水质越甘甜。' },
  { id: 'puffer', name: '泡泡河豚', price: 26, diff: 1.0, ai: 'float', color: '#ffe9a8', fin: '#f0b85a', w: 16, shape: 'puffer', belly: '#fffaf0',
    hint: '受惊时会鼓成奶油色的小圆球，常在中上层水域吐泡泡。',
    desc: '奶黄色圆肚皮的小河豚，脾气一上来就会把自己吹成一只软乎乎的蒲公英球。',
    story: '泡泡河豚是悠然钓场的表情包担当。只要水面上掉下一片落叶，或者浮漂落水的声音稍微大了一点，它就会立刻吸足一口水，把雪白的肚皮鼓得滚圆，在水面上随波晃荡。小桃曾试图在剪报本上画下它生气的样子，结果画出来怎么看都像一只刚出炉的奶油泡芙。' },
  { id: 'blue', name: '蓝鳍鱼', price: 30, diff: 1.2, ai: 'mixed', color: '#7fc4f5', fin: '#3f73c4', w: 20,
    hint: '背鳍如晴空般湛蓝，常在活水交汇处灵活穿梭。',
    desc: '背生晴空蓝翼鳍的矫健游鱼，顺流冲刺时会在水面下留下一道漂亮的靛青弧线。',
    story: '每当雨后初晴、山涧活水汇入池塘时，蓝鳍鱼便会迎着水流欢快地跃起。它们对水温与溶氧极为挑剔，唯有在清澈见底的水域才会展露那对如绸缎般飘逸的深蓝胸鳍。能稳稳控住蓝鳍鱼忽上忽下的游走节奏，是钓客告别新手期的第一枚勋章。' },
  { id: 'koi', name: '锦鲤', price: 38, diff: 1.35, ai: 'smooth', color: '#fffdf8', fin: '#ff8a5c', w: 12, shape: 'koi', patch: '#ff7a4d', patch2: '#3d3550',
    hint: '身披丹砂与墨玉斑纹的祥瑞之鱼，偏爱宁静的水湾。',
    desc: '白玉底色上晕染着朱砂与墨点的端庄锦鲤，摆尾之间自带一派雍容气度。',
    story: '相传镇上第一批锦鲤，是百年前建镇时由一位云游画师放养进池中的。它背上的红黑斑块恰似宣纸上未干的丹青，游动时从不慌张，哪怕咬住了鱼钩也保持着名门淑女般的优雅韵律。镇民们说，若在清晨第一竿钓起锦鲤，接下来的一整周连裁缝铺抽签都会格外顺遂。' },
  { id: 'stripe', name: '彩纹鱼', price: 44, diff: 1.5, ai: 'dart', color: '#ff9fbd', fin: '#b9a4f2', w: 12, stripe: '#ffffff',
    hint: '游速极快的粉紫条纹鱼，咬钩后会猛然发力冲刺。',
    desc: '鳞片交织着朝霞粉与丁香紫的敏捷鱼儿，像一梭在水底织布的彩色丝线。',
    story: '阿絮第一次在钓场见到彩纹鱼时，差点以为是谁把奇想染坊的渐变丝绸掉进了水里。这种鱼天生好动，性子急得像踩快了的缝纫机，一旦咬钩便会左右猛窜。要想将它请进鱼篓，手腕不仅要有准头，还得有跟着它一起跳快步舞的反应力。' },
  { id: 'lantern', name: '灯笼鱼', price: 56, diff: 1.7, ai: 'sink', color: '#6a58a0', fin: '#463a78', w: 8, shape: 'lantern', lamp: '#ffe27a',
    hint: '额前悬着暖黄微光的深水居民，偏爱幽暗的池底角落。',
    desc: '暮色紫鳞片、额前挑着一盏小巧发光球体的奇异鱼类，是水底黑夜里的提灯人。',
    story: '为什么淡水池塘里会有提着小灯笼的鱼？七弦在诗里写道，那是天上的星星不小心掉进水里，被好心的紫鳞鱼用触角接住了。每到傍晚光线渐暗，灯笼鱼就会沉入深水芦苇丛，点亮额前柔黄的微光。钓起它的时候，就像从水底捞起了一盏未熄的许愿灯。' },
  { id: 'gold', name: '金鳞鱼', price: 72, diff: 1.9, ai: 'float', color: '#ffd24f', fin: '#f0a53a', w: 6, glow: true,
    hint: '罕见的流光金鳞，只在波光最盛的时刻浮上水面。',
    desc: '鳞片如纯金锻造般熠熠生辉的珍稀鱼种，入水即化作一道流淌的阳光。',
    story: '金鳞鱼的传说在钓友圈里流传已久。它的鳞片边缘天生带有细微的棱面，哪怕在微弱的月色或树影下，也能折射出令人屏息的碎金光芒。它极少咬寻常鱼饵，唯独对心境澄明、屏息凝神的垂钓者青眼有加。' },
  { id: 'moon', name: '月光鳐', price: 96, diff: 2.1, ai: 'mixed', color: '#cfd9ff', fin: '#9fb0f0', w: 3, shape: 'ray', glow: true,
    hint: '悠然钓场最神秘的星夜霸主，双翼展开如水底满月。',
    desc: '通体流转着清冷月华的幻梦鳐鱼，滑行于深水时宛如一片坠入凡间的夜空。',
    story: '石头盯了三天三夜的终极目标，正是这尾传闻中的月光鳐。它并不属于寻常江河，而是顺着地下水脉与星象潮汐偶入小镇的灵物。当它扇动宽阔的星蓝双翼从水底升起，整片池塘的波纹都会随之安静下来。能与月光鳐在鱼线上较量并胜出的人，名字会被永远记在钓场的传奇榜首。' },
  // 节日限定：只有对应节日期间才会上钩
  { id: 'f_sakura', name: '樱花鲷', price: 60, diff: 1.4, ai: 'smooth', color: '#ffc2d6', fin: '#ff8fb1', w: 12, fest: 'sakura', petal: '#ffffff',
    hint: '【樱花节限定】唯有春樱漫天飞舞的时节，才会随花瓣浮上水面。',
    desc: '鳞片染着绯樱色泽、尾鳍点缀落英白斑的节庆灵鱼，只在樱花节期间现身。',
    story: '当樱花巷的花瓣随春风飘进悠然钓场，沉睡了一冬的樱花鲷便会浮上水面，把落花当作春天的信笺一口衔住。它的鱼身带着淡淡的草木清气，是暖暖小镇春日祭典上最受欢迎的吉兆。' },
  { id: 'f_summer', name: '西瓜鱼', price: 60, diff: 1.4, ai: 'dart', color: '#7ccf7a', fin: '#3f9a52', w: 12, fest: 'summer', stripe: '#3f9a52', belly: '#ff7f8f',
    hint: '【夏日祭限定】翠绿条纹配粉红肚皮，盛夏避暑季的清凉来客。',
    desc: '背披翠绿瓜皮纹、腹染冰镇西瓜红的奇妙夏鱼，游过之处连池水都凉爽三分。',
    story: '每到蝉鸣最盛的夏日祭，总有第一次来小镇的游客指着水面惊呼：「谁家的冰镇西瓜成精学会游泳了！」西瓜鱼喜欢在荷叶底下乘凉，冲刺起来像一颗弹射出去的弹珠汽水球，看着就让人暑气全消。' },
  { id: 'f_harvest', name: '南瓜鱼', price: 60, diff: 1.4, ai: 'float', color: '#f6a03c', fin: '#d97b1e', w: 12, fest: 'harvest', shape: 'puffer', smooth: true, stem: '#6fae5a', belly: '#ffd08a',
    hint: '【丰收节限定】头顶翠绿小瓜蒂的圆滚滚橘鱼，秋日丰收季专属。',
    desc: '金橘色圆身躯上顶着一截翠绿小瓜蒂的丰收节萌物，远远看去像一只漂在水上的小南瓜灯。',
    story: '秋风把后院的南瓜吹黄的时候，池塘里的南瓜鱼也跟着圆润了一圈。它头顶那截酷似瓜蒂的肉冠会随着水波一晃一晃，常被岸边打瞌睡的大喵误认成掉进水里的南瓜派。' },
  { id: 'f_snow', name: '雪花鱼', price: 60, diff: 1.4, ai: 'mixed', color: '#eaf6ff', fin: '#9fd6f2', w: 12, fest: 'snow', flake: '#ffffff', glow: true,
    hint: '【冰雪节限定】身上凝着六角冰晶纹路，只在瑞雪初降时游弋。',
    desc: '半透明冰蓝鱼身上浮现着六角雪花暗纹的冬日奇鱼，自带一圈清冽微光。',
    story: '哪怕在呵气成霜的冰雪节，悠然钓场的中心也从不结冰。镇民们说，那是因为水底游动着成群的雪花鱼，它们把落入水面的每一片雪花都收藏在鳞片上，替整座小镇保管着冬天的童话。' },
];

// 星露谷式四档星级品质（Normal 1.0x -> Silver 1.25x -> Gold 1.5x -> Iridium 2.0x）
const QUALITY_TIERS = Object.freeze({
  normal: { id: 'normal', name: '普通', mult: 1.0 },
  silver: { id: 'silver', name: '🥈银星', mult: 1.25 },
  gold: { id: 'gold', name: '⭐金星', mult: 1.5 },
  iridium: { id: 'iridium', name: '🌟铱星', mult: 2.0 },
});
const QUALITY_ORDER = Object.freeze(['normal', 'silver', 'gold', 'iridium']);

// 星露谷式三款专业浮标配件（Bobber Tackle Slot）
const BOBBERS = Object.freeze({
  trap_bobber: Object.freeze({
    id: 'trap_bobber', name: '🧱缓降防逃浮标', icon: '🧱',
    dropSlowMult: 0.65, escapeSlow: 0.35,
    tensionRiseMult: 0.72, tensionRiseReduction: 0.28, escapeGracePad: 0.038,
    desc: '缓流稳钩：抓爪判定半径拓宽，重鱼拉回更稳当',
  }),
  sonar_bobber: Object.freeze({
    id: 'sonar_bobber', name: '🔔声呐辨鱼浮标', icon: '🔔',
    revealFish: true, revealChests: true, revealStarPotential: true, revealAstralAura: true,
    desc: '摆钩瞄准水下剪影时，直接破译目标鱼种真名、星级潜力与🌌星夜异变灵光',
  }),
  treasure_bobber: Object.freeze({
    id: 'treasure_bobber', name: '🧲磁力寻宝浮标', icon: '🧲',
    reelSpeedMult: 1.15, treasureMult: 1.4, diamondMult: 1.4, bonusPct: 0.4, magnetBigFishLoot: true,
    desc: '收线速度提升 +15%，宝箱与深海星钻价值提升 +40%，钓起大鱼时顺带吸附水下宝箱/深海星钻',
  }),
});

// 《渔帆暗涌 (Dredge)》四款星夜奇珍异变鱼种（Astral Aberrations）、大喵博物志图鉴批注与服装染色材料联动
const ABERRATION_CATALOG = Object.freeze({
  astral_koi: Object.freeze({
    id: 'astral_koi', baseId: 'koi', name: '🌌星渊幻光锦鲤', valueMult: 2.5,
    lore: '鳞片映照着星海深处的极光',
    momoNote: '🐾大喵博物志批注：星渊幻光锦鲤摆尾时会抖落细碎星尘，提炼出的星渊幻彩染膏能让裙摆流转星河极光！',
    dyeMaterial: Object.freeze({ id: 'astral_prism_paste', name: '稀有幻彩染膏·星渊流光', shortName: '稀有幻彩染膏', icon: '🎨', count: 1, styleBonus: 15 }),
  }),
  lunar_jelly: Object.freeze({
    id: 'lunar_jelly', baseId: 'jellyfish', name: '🔮琉璃月影水母', valueMult: 2.4,
    lore: '在满月潮汐中凝结出水晶触须',
    momoNote: '🐾大喵博物志批注：琉璃月影水母像一盏半透明的月亮果冻，提炼的月影幻彩染膏能为礼服染上清冷月华！',
    dyeMaterial: Object.freeze({ id: 'lunar_prism_paste', name: '稀有幻彩染膏·月影琉璃', shortName: '稀有幻彩染膏', icon: '🎨', count: 1, styleBonus: 15 }),
  }),
  thunder_arowana: Object.freeze({
    id: 'thunder_arowana', baseId: 'golden_fish', name: '⚡雷鸣黄金龙鱼', valueMult: 2.6,
    lore: '游动时伴随细碎的金色电弧',
    momoNote: '🐾大喵博物志批注：雷鸣黄金龙鱼跃水时金鳞间跳跃着电弧，可提炼雷鸣幻彩染膏赋予丝绸璀璨流金光泽！',
    dyeMaterial: Object.freeze({ id: 'thunder_prism_paste', name: '稀有幻彩染膏·雷鸣流金', shortName: '稀有幻彩染膏', icon: '🎨', count: 1, styleBonus: 18 }),
  }),
  aurora_oarfish: Object.freeze({
    id: 'aurora_oarfish', baseId: 'legendary', name: '👑深海极光皇带鱼', valueMult: 3.0,
    lore: '传说中连接海渊与星河的古老奇珍',
    momoNote: '🐾大喵博物志批注：深海极光皇带鱼现身时整片海湾都会泛起极光涟漪，可提炼双份极光幻彩染膏织就传奇盛装！',
    dyeMaterial: Object.freeze({ id: 'aurora_prism_paste', name: '稀有幻彩染膏·深海极光', shortName: '稀有幻彩染膏', icon: '🎨', count: 2, styleBonus: 25 }),
  }),
});
const ABERRATION_BY_BASE = Object.freeze({
  koi: ABERRATION_CATALOG.astral_koi,
  silver: ABERRATION_CATALOG.astral_koi,
  f_sakura: ABERRATION_CATALOG.astral_koi,
  astral_koi: ABERRATION_CATALOG.astral_koi,
  jellyfish: ABERRATION_CATALOG.lunar_jelly,
  puffer: ABERRATION_CATALOG.lunar_jelly,
  whisker: ABERRATION_CATALOG.lunar_jelly,
  f_snow: ABERRATION_CATALOG.lunar_jelly,
  lunar_jelly: ABERRATION_CATALOG.lunar_jelly,
  golden_fish: ABERRATION_CATALOG.thunder_arowana,
  thunder_arowana: ABERRATION_CATALOG.thunder_arowana,
  gold: ABERRATION_CATALOG.thunder_arowana,
  stripe: ABERRATION_CATALOG.thunder_arowana,
  f_summer: ABERRATION_CATALOG.thunder_arowana,
  f_harvest: ABERRATION_CATALOG.thunder_arowana,
  large: ABERRATION_CATALOG.thunder_arowana,
  legendary: ABERRATION_CATALOG.aurora_oarfish,
  aurora_oarfish: ABERRATION_CATALOG.aurora_oarfish,
  moon: ABERRATION_CATALOG.aurora_oarfish,
  blue: ABERRATION_CATALOG.aurora_oarfish,
  lantern: ABERRATION_CATALOG.aurora_oarfish,
});

function rollAstralAberration(fishId = 'koi', opts = {}) {
  const key = typeof fishId === 'string' ? fishId : (fishId?.id || fishId?.fishId || fishId?.kind || 'koi');
  const isAberration = Boolean(opts?.isAstralTide || opts?.astralTideActive || opts?.perfectCatch || opts?.perfect);
  const matched = ABERRATION_BY_BASE[key] || ABERRATION_CATALOG.astral_koi;
  const aberration = isAberration ? matched : null;
  const finalMultiplier = isAberration ? matched.valueMult : 1.0;
  return {
    isAberration,
    aberration,
    finalMultiplier,
    id: isAberration ? matched.id : key,
    name: isAberration ? matched.name : '',
    valueMult: finalMultiplier,
    lore: isAberration ? matched.lore : '',
    momoNote: isAberration ? matched.momoNote : '',
    dyeMaterial: isAberration ? matched.dyeMaterial : null,
    dyeBonusText: isAberration ? `🎨提炼${matched.dyeMaterial.name}×${matched.dyeMaterial.count}（染色加成+${matched.dyeMaterial.styleBonus}%）` : '',
  };
}

const CRAB_POT_CATCHES = Object.freeze([
  Object.freeze({ id: 'crab', name: '梭子蟹', icon: '🦀' }),
  Object.freeze({ id: 'pearl', name: '珍珠母贝', icon: '🐚' }),
  Object.freeze({ id: 'clam', name: '星光文蛤', icon: '🦪' }),
]);

function deployCrabPot(state = {}, depthZone = 'deep') {
  const target = state && typeof state === 'object' ? state : {};
  const zone = ['shallow', 'mid', 'deep'].includes(depthZone) ? depthZone : (String(depthZone || 'deep'));
  const pot = {
    deployed: true,
    harvested: false,
    depthZone: zone,
    capacity: 3,
    progress: 0,
    count: 0,
    full: false,
    casts: 0,
    items: ['crab', 'pearl', 'clam'],
    catchNames: ['梭子蟹', '珍珠母贝', '星光文蛤'],
    accumulated: [],
    loot: { crabs: 1, pearls: 1, clams: 1 },
    bonus: 28,
    value: 28,
    statusLabel: '🦀蟹笼 (0/3)',
    banner: '🦀蟹笼 (0/3) · 🦀蟹笼丰收 +28',
  };
  target.crabPot = pot;
  if (target.minerField && typeof target.minerField === 'object') target.minerField.crabPot = pot;
  return pot;
}

function advanceCrabPot(state = {}, step = 1) {
  const target = state && typeof state === 'object' ? state : {};
  const pot = target.crabPot;
  if (!pot || !pot.deployed) return pot || null;
  const cap = pot.capacity || 3;
  pot.casts = (pot.casts || 0) + 1;
  pot.progress = Math.min(cap, (pot.progress || 0) + Math.max(1, Number(step) || 1));
  pot.count = pot.progress;
  pot.accumulated = CRAB_POT_CATCHES.slice(0, pot.progress).map((c) => c.name);
  pot.loot = {
    crabs: pot.progress >= 1 ? 1 : 0,
    pearls: pot.progress >= 2 ? 1 : 0,
    clams: pot.progress >= 3 ? 1 : 0,
  };
  pot.full = pot.progress >= cap;
  pot.statusLabel = pot.full ? '🦀蟹笼已满! 点击收获' : `🦀蟹笼 (${pot.progress}/${cap})`;
  pot.banner = `${pot.statusLabel} · 🦀蟹笼丰收 +${pot.bonus || 28}`;
  return pot;
}

function harvestCrabPot(state = {}) {
  const target = state && typeof state === 'object' ? state : {};
  if (target.crabPot && target.crabPot.harvested && !target.crabPot.deployed) {
    return { ok: false, harvested: false, bonus: 0, value: 0, earned: 0, banner: '🦀蟹笼已收获', text: '🦀蟹笼已收获' };
  }
  const pot = target.crabPot || deployCrabPot(target, 'deep');
  const bonus = Number(pot.bonus || pot.value) || 28;
  const acc = pot.accumulated?.length ? [...pot.accumulated] : ['梭子蟹', '珍珠母贝', '星光文蛤'];
  const res = {
    ok: true,
    harvested: true,
    depthZone: pot.depthZone || 'deep',
    casts: Math.max(1, Number(pot.casts) || 1),
    progress: pot.progress || 3,
    capacity: pot.capacity || 3,
    items: ['crab', 'pearl', 'clam'],
    catchNames: ['梭子蟹', '珍珠母贝', '星光文蛤'],
    accumulated: acc,
    loot: { crabs: 1, pearls: 1, clams: 1 },
    bonus,
    value: bonus,
    earned: bonus,
    banner: `🦀蟹笼丰收 +${bonus}（收获：${acc.join('、')}）`,
    text: `🦀蟹笼丰收 +${bonus}`,
  };
  pot.deployed = false;
  pot.harvested = true;
  pot.full = false;
  pot.lastHarvest = bonus;
  pot.statusLabel = '🦀蟹笼已收获';
  target.crabPotHarvests = (target.crabPotHarvests || 0) + 1;
  target.crabPotBonus = (target.crabPotBonus || 0) + bonus;
  if (typeof target.addScore === 'function') target.addScore(bonus);
  else if (typeof target.score === 'number') target.score += bonus;
  return res;
}

function evalCatchQuality({ baseTier = 'silver', perfect = true, bobberId = '' } = {}) {
  const baseIdx = QUALITY_ORDER.includes(baseTier) ? QUALITY_ORDER.indexOf(baseTier) : 1;
  const idx = Math.min(QUALITY_ORDER.length - 1, baseIdx + (perfect ? 1 : 0));
  const tierObj = QUALITY_TIERS[QUALITY_ORDER[idx]] || QUALITY_TIERS.silver;
  const bobber = BOBBERS[bobberId] || null;
  const badge = perfect ? `✨ PERFECT! 完美钓获 · ${tierObj.name}` : tierObj.name;
  return {
    id: tierObj.id,
    tier: tierObj.id,
    baseTier: QUALITY_ORDER[baseIdx],
    name: tierObj.name,
    mult: tierObj.mult,
    perfect: !!perfect,
    upgraded: idx > baseIdx,
    bobberId: bobber ? bobber.id : (bobberId || ''),
    badge,
    banner: badge,
  };
}

// 五类挣扎前兆（Struggle Pre-Tells）：在拉锯张力条变向冲刺前给出可读视觉预判
const STRUGGLE_TELLS = Object.freeze({
  smooth: Object.freeze({ id: 'smooth', name: '平稳巡游', icon: '🍃', leadSec: 0.3, dirBias: 0, cue: '水波匀速轻晃，鱼儿平稳游动', visual: 'ripple_calm' }),
  float: Object.freeze({ id: 'float', name: '水面冒泡', icon: '🫧', leadSec: 0.32, dirBias: 1, cue: '水面冒泡上涌，即将向上浮起', visual: 'bubble_rise' }),
  sink: Object.freeze({ id: 'sink', name: '潜流下沉', icon: '🌊', leadSec: 0.32, dirBias: -1, cue: '潜流下沉涌动，即将向深水下潜', visual: 'bobber_dip' }),
  dart: Object.freeze({ id: 'dart', name: '冲前0.3秒鱼影抖动', icon: '⚡', leadSec: 0.3, dirBias: 1, cue: '冲前0.3秒鱼影高频抖动，即将猛窜突进', visual: 'shadow_jitter' }),
  mixed: Object.freeze({ id: 'mixed', name: '换姿变色', icon: '🌀', leadSec: 0.35, dirBias: -1, cue: '水下鱼影换姿变色，即将折返变向', visual: 'posture_shift' }),
});

// 鱼具店道具（含黄金矿工四叶草）
const TACKLE_ITEMS = Object.freeze([
  Object.freeze({ id: 'scissors', name: '剪线刀', icon: '✂️', cost: 18, consumable: true, desc: '立即剪断钩上的旧靴子/易拉罐或重石头，秒速收钩不浪费时间' }),
  Object.freeze({ id: 'reel_boost', name: '快速卷线器', icon: '⚙️', cost: 28, reelMult: 1.45, desc: '本局卷线收回速度提升 +45%，拉大鱼与沉船宝箱更省力' }),
  Object.freeze({ id: 'lure', name: '秘制香饵', icon: '🪱', cost: 26, depthShift: -0.22, speedMult: 0.65, desc: '吸引深水高价值大鱼上浮至较浅水域，并减缓游速' }),
  Object.freeze({ id: 'goggles', name: '透视镜', icon: '🥽', cost: 22, revealChests: true, desc: '出钩前看穿水下沉船宝箱里是高价珍珠还是沉重石头' }),
  Object.freeze({ id: 'firecracker', name: '爆竹', icon: '🧨', cost: 20, consumable: true, desc: '炸开挡路水草并惊走水母，清空黄金摆钩航道' }),
  Object.freeze({ id: 'clover', name: '四叶草', icon: '🍀', cost: 24, chestGoldenPearl: true, diamondMult: 1.3, desc: '水下所有沉船宝箱必出高价值金珍珠，且深海星钻价值提升 +30%' }),
]);

// 黄金矿工式水下目标池（深浅游鱼/河豚/靴子/宝箱/水母/深海星钻/传说鱼）
const MINER_POOL = Object.freeze([
  Object.freeze({ kind: 'small', fishId: 'silver', name: '冲刺小鱼', icon: '🐟', depth: 'shallow', yRange: [0.22, 0.36], value: 14, reelFactor: 1.45, speed: 1.35, radius: 0.085, behavior: 'dart' }),
  Object.freeze({ kind: 'medium', fishId: 'blue', name: '平稳中鱼', icon: '🐠', depth: 'mid', yRange: [0.42, 0.62], value: 30, reelFactor: 1.0, speed: 0.82, radius: 0.105, behavior: 'cruise' }),
  Object.freeze({ kind: 'large', fishId: 'gold', name: '深水大鱼', icon: '🐡', depth: 'deep', yRange: [0.70, 0.88], value: 68, reelFactor: 0.55, speed: 0.52, radius: 0.135, behavior: 'heavy' }),
  Object.freeze({ kind: 'puffer', fishId: 'puffer', name: '泡泡河豚', icon: '🐡', depth: 'mid', yRange: [0.44, 0.64], value: 26, baseValue: 26, reelFactor: 1.0, inflatedValueMult: 2.0, inflatedReelFactor: 0.6, speed: 0.72, radius: 0.11, behavior: 'puff' }),
  Object.freeze({ kind: 'trash', subKind: 'boot', name: '旧靴子', icon: '👢', depth: 'shallow', yRange: [0.26, 0.52], value: 0, reelFactor: 0.85, speed: 0.1, radius: 0.095, cuttable: true, behavior: 'drift' }),
  Object.freeze({ kind: 'chest', name: '沉船宝箱', icon: '🧰', depth: 'deep', yRange: [0.76, 0.92], value: 88, pearlValue: 88, stoneValue: 4, reelFactor: 0.45, speed: 0, radius: 0.125, cuttable: true, behavior: 'sink' }),
  Object.freeze({ kind: 'diamond', name: '深海星钻', icon: '💎', depth: 'deep', yRange: [0.74, 0.90], value: 95, baseValue: 95, reelFactor: 1.25, speed: 0, radius: 0.055, behavior: 'sparkle' }),
  Object.freeze({ kind: 'jellyfish', name: '水母', icon: '🪼', depth: 'mid', yRange: [0.38, 0.66], value: 0, reelFactor: 1.8, speed: 0.48, radius: 0.1, bounce: true, behavior: 'pulse' }),
  Object.freeze({ kind: 'legendary', fishId: 'moon', name: '月光鳐王', icon: '👑', depth: 'deep', yRange: [0.78, 0.92], value: 120, reelFactor: 0.5, speed: 0.64, radius: 0.145, triggersDuel: true, king: true, behavior: 'glide' }),
]);

for (const f of FISH) {
  Object.defineProperty(f, 'struggleTell', { value: STRUGGLE_TELLS[f.ai] || STRUGGLE_TELLS.smooth, enumerable: false, configurable: true, writable: true });
}
for (const [k, v] of Object.entries({
  FISH_CATALOG: FISH,
  QUALITY_TIERS,
  BOBBERS,
  ABERRATION_CATALOG,
  CRAB_POT_CATCHES,
  rollAstralAberration,
  deployCrabPot,
  advanceCrabPot,
  harvestCrabPot,
  evalCatchQuality,
  STRUGGLE_TELLS,
  TACKLE_ITEMS,
  MINER_POOL,
  minerPool: MINER_POOL,
  getStruggleTell(fishOrAi) {
    const key = typeof fishOrAi === 'string' ? fishOrAi : (fishOrAi?.ai || 'smooth');
    return STRUGGLE_TELLS[key] || STRUGGLE_TELLS.smooth;
  },
})) {
  Object.defineProperty(FISH, k, { value: v, enumerable: false, configurable: true, writable: true });
}
