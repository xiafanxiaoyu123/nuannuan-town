// 共享内容定义：保持稳定 ID 与原有数值；运行时玩家进度由 core/state.js 管理。
// ——— 作物 ———
// 每种作物各有脾气：grow 成熟秒数；yield 一次收几个；water 浇水后剩余时间变成原来的几成（越小越爱喝水）
// 耐心溢价：成熟 1.5 小时以上的作物按时长加价（向日葵 +17%、月见花 +25%、星光玫瑰 +50%），
// 让每小时净赚随成熟时间递增（约 193 → 208 → 267），隔几小时才上线的玩家种慢作物更划算。
export const CROPS = [
  { id: 'radish', name: '樱桃萝卜', seed: 10, grow: 300, sell: 22, color: '#ff7f9f', leaf: '#8fd17f', tip: '长得最快，5 分钟一茬',
    hint: '播种后几分钟便能顶开泥土，是新手农圃里的第一抹桃红。',
    desc: '玲珑饱满的桃红色小萝卜，顶着一簇精神抖擞的翠叶，咬开时清脆微甜。',
    story: '樱桃萝卜是暖暖小镇急性子农人最忠实的朋友。刚把种子埋进湿润的垄沟，转身去打一桶井水的工夫，它就已经欢快地顶出了绿芽。小桃曾听信传言，带着五颗洗得干干净净的樱桃萝卜去哄大喵，虽然大喵更想念五花肉，但依然被这口咔嚓作响的清甜征服了。' },
  { id: 'strawberry', name: '奶油草莓', seed: 28, grow: 600, sell: 30, yield: 2, color: '#f2546b', leaf: '#7cc77a', tip: '一次能收两颗',
    hint: '藤蔓下成双结出的红宝石，空气里飘来甜香时即可采摘。',
    desc: '果肉柔软、自带淡雅奶香的红艳草莓，一株藤蔓上总喜欢热热闹闹地结出两颗。',
    story: '为什么叫奶油草莓？小满刚当学徒时，真的以为是给草莓苗浇了鲜牛奶。后来青禾笑着告诉她，是因为暖暖小镇昼夜温差恰好，糖分在果尖凝聚成了如奶油般绵密的香气。每当草莓成熟，后院总是第一个被大喵巡视的领地。' },
  { id: 'tulip', name: '郁金香', seed: 45, grow: 1500, sell: 100, water: 0.4, color: '#ffb347', leaf: '#8fd17f', tip: '特别爱喝水，浇过快一大截',
    hint: '极度偏爱清泉灌溉的球根花卉，勤浇水能让它迅速绽放。',
    desc: '花瓣紧密拢成酒杯状的暖橘色郁金香，在夜色里像一排安静亮起的小灯笼。',
    story: '郁金香是后院里最娇气也最懂报恩的花。若是忘了浇水，它便慢悠悠地裹紧花苞；可只要提着水壶给它淋上一场透雨，花茎就会以肉眼可见的速度拔高舒展。青禾总在夜里对着郁金香轻声细语，他说合拢的花杯里，盛着一整晚的好梦。' },
  { id: 'pumpkin', name: '小南瓜', seed: 80, grow: 2700, sell: 220, color: '#ff9a4a', leaf: '#6fbf73', giant: true, tip: '个头大，慢慢长；成熟时有 0.5% 概率巨大化',
    hint: '藤叶宽大、沉稳生长的秋日瓜果，极少数得天独厚者会长成巨型奇迹。',
    desc: '金黄厚实的圆润南瓜，果肉粉糯香甜，无论炖鱼还是烤派都是厨房里的重头戏。',
    story: '种小南瓜急不得，它得把早上的露水、中午的日头和傍晚的凉风一点点攒进肚子里，才肯长出那身澄黄油亮的硬壳。镇上流传着一个传说：若哪家的南瓜藤在成熟瞬间吸饱了地脉灵气，就会轰隆一声长成半人高的「巨型南瓜」，连三个大喵抱成团都圈不住。' },
  { id: 'sunflower', name: '向日葵', seed: 120, grow: 5400, sell: 410, water: 0.85, color: '#ffd24f', leaf: '#7cc77a', giant: true, tip: '耐旱；成熟时有 0.5% 概率巨大化',
    hint: '无惧骄阳的金色花盘，耐心等待便能收获沉甸甸的阳光与花籽。',
    desc: '永远仰望晴空的灿烂向日葵，金黄花瓣环绕着排列成完美螺旋的饱满花盘。',
    story: '即使连续几天烈日当空，向日葵也依然挺直脊梁，把明晃晃的笑脸朝向太阳。青禾说，向日葵是田地里的计时器，看一眼花盘朝哪边偏，就知道该去咖啡屋喝下午茶还是该收工回家。它结出的黑纹花籽颗粒饱满，是整座小镇公认的硬通货。' },
  { id: 'rose', name: '星光玫瑰', seed: 220, grow: 10800, sell: 1020, water: 0.5, color: '#c79bff', leaf: '#6fbf73', giant: true, tip: '最慢也最值钱；成熟时有 0.5% 概率巨大化',
    hint: '需要最漫长的守候与精心浇灌，只在繁星垂落时绽放的幻紫名花。',
    desc: '花瓣流转着星云紫微光的传奇玫瑰，层叠的花心深处仿佛封印着银河的碎屑。',
    story: '云游诗人七弦走遍大陆，只为亲眼一睹星光玫瑰的芳容。它的种子必须在最肥沃的土壤里沉睡许久，饮过清泉、听过夜风，才会在某一个星光澄澈的时刻悄然舒展。当那抹神秘的紫罗兰色在后院亮起，连路过的夜风都会屏住呼吸。' },
  { id: 'wheat', name: '金穗小麦', seed: 35, grow: 900, sell: 52, yield: 2, season: 'autumn', color: '#f6c85f', leaf: '#a2d47c', tip: '秋季应季作物；一次收两束麦穗，烘焙与料理最爱',
    hint: '秋风吹拂时最易丰收的金色谷物，成熟后会垂下沉甸甸的双穗。',
    desc: '颗粒紧实、麦芒泛金的优质小麦，风吹麦浪时的沙沙声是秋天最动听的歌谣。',
    story: '没有金穗小麦，就没有面包店凌晨四点的黄油可颂，也没有家园厨房里松软的松饼。这种小麦在秋日里长得尤为精神，磨出的面粉自带一股阳光晒过干草般的温暖麦香。每次收割时，一镰刀下去便是沉甸甸的两大束。' },
  { id: 'blueberry', name: '冰晶蓝莓', seed: 55, grow: 1800, sell: 75, yield: 2, season: 'summer', water: 0.45, color: '#6ea8f5', leaf: '#72c58a', tip: '夏季应季浆果；清凉多汁，一次能收两串',
    hint: '盛夏时节倍加喜水的清凉浆果，表皮凝着一层白霜即代表熟透。',
    desc: '覆着天然果粉白霜的深蓝浆果，咬破瞬间会在舌尖炸开清冽微酸的冰凉汁水。',
    story: '哪怕在最闷热的夏日午后，刚从灌木丛上摘下的冰晶蓝莓摸起来也带着一丝神奇的凉意。镇民们从不把表面的那层白霜洗掉，因为那是蓝莓锁住整季清甜的秘密武器。无论是熬成果酱还是直接丢进苏打水里，都是绝佳的消暑良方。' },
  { id: 'cotton', name: '暖绒棉花', seed: 95, grow: 3600, sell: 240, season: 'winter', water: 0.75, color: '#fff8f2', leaf: '#82bf8a', tip: '冬季耐寒作物；软绵绵的云朵棉球，裁缝铺最爱',
    hint: '不畏寒冬霜雪的坚韧作物，裂果后会吐出云朵般蓬松的白绒。',
    desc: '洁白蓬松、触感如暖阳般柔软的特级棉球，是星梦裁缝铺冬装的灵魂原料。',
    story: '当别的植物在冬风里瑟缩时，暖绒棉花却啪嗒一声裂开棉桃，捧出一团团雪白软糯的小云朵。阿絮每次去裁缝铺，都要先摸一摸今年新收的暖绒棉——用它纺线织出的内衬，穿在身上就像把整个冬天的阳光都贴身藏好了。' },
  { id: 'moonflower', name: '月见花', seed: 160, grow: 7200, sell: 575, season: 'spring', water: 0.5, nightBoost: true, giant: true, color: '#a5b8ff', leaf: '#6eae8a', tip: '春季与夜色偏爱之花；夜晚生长更快，成熟时有 0.5% 概率巨大化',
    hint: '沐浴春风与月华而生的幽蓝花朵，在夜晚的生长速度远超白昼。',
    desc: '半透明月白色花瓣边缘晕染着幽蓝夜色的奇花，唯在月光倾泻时彻底盛放。',
    story: '月见花是个害羞的夜行者。白日里它总是半敛着花冠假寐，可一旦夕阳西沉、第一缕月华落在篱笆上，它便会舒展茎叶大口汲取夜露。七弦常在月见花田旁调琴，他说这种花能把月亮清冷的叹息，酿成春天最温柔的香气。' },
];

// 市集、背包与实际回收必须在同一时刻指向同一种作物。
export const FARM_MARKET_PERIOD_MS = 300000;
export function currentHotCrop(now = Date.now(), crops = CROPS) {
  if (!Array.isArray(crops) || !crops.length || !Number.isFinite(now)) return null;
  const index = Math.floor(Math.max(0, now) / FARM_MARKET_PERIOD_MS) % crops.length;
  return crops[index]?.id || null;
}

// —— 《星露谷物语 (Stardew Valley)》3×3 巨型皇家作物合成 & 二十四节气丰收加成 ——
const GIANT_CROPS_RAW = {
  giant_pumpkin: Object.freeze({
    id: 'giant_pumpkin', cropId: 'pumpkin', name: '👑皇家巨型南瓜', yieldMult: 3.2, minQuality: 'gold',
    royalArtisanId: 'royal_pumpkin_nectar', royalArtisanName: '🎃皇家金秋南瓜醇露', agingCycleFactor: 0.65,
  }),
  giant_strawberry: Object.freeze({
    id: 'giant_strawberry', cropId: 'strawberry', name: '🍓星耀巨型草莓', yieldMult: 3.0, minQuality: 'gold',
    royalArtisanId: 'royal_berry_jam', royalArtisanName: '🍯皇家星露莓果酱', agingCycleFactor: 0.65,
  }),
  giant_melon: Object.freeze({
    id: 'giant_melon', cropId: 'melon', name: '🍈黄金蜜瓜王', yieldMult: 3.5, minQuality: 'iridium',
    royalArtisanId: 'royal_melon_ambrosia', royalArtisanName: '🍈皇家黄金蜜瓜甘露', agingCycleFactor: 0.6,
  }),
};
for (const entry of Object.values(GIANT_CROPS_RAW)) {
  Object.defineProperty(GIANT_CROPS_RAW, entry.cropId, { value: entry, enumerable: false, configurable: false, writable: false });
}
const GIANT_CROPS = Object.freeze(GIANT_CROPS_RAW);

function evalGiantCropMerge(grid3x3, solarTermId = '') {
  const cells = Array.isArray(grid3x3) ? grid3x3.flat() : [];
  if (cells.length !== 9) {
    return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
  }
  let sharedCropId = '';
  let detectedSolarTerm = solarTermId;
  for (const cell of cells) {
    if (!cell) return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
    const isString = typeof cell === 'string';
    const rawId = isString ? cell : String(cell.cropId || cell.crop || cell.id || cell.seed || '').trim();
    const normalizedId = rawId.replace(/^giant_/, '');
    if (!normalizedId) return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
    if (!isString) {
      if (!detectedSolarTerm && cell.solarTermId) detectedSolarTerm = cell.solarTermId;
      if (cell.mature === false || cell.ready === false || cell.isMature === false || cell.grown === false) {
        return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
      }
      if (typeof cell.stage === 'string' && !['mature', 'ready', 'ripe'].includes(cell.stage)) {
        return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
      }
      if (typeof cell.progress === 'number' && cell.progress < 1) {
        return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
      }
    }
    if (!sharedCropId) sharedCropId = normalizedId;
    else if (sharedCropId !== normalizedId) {
      return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
    }
  }
  const giantCrop = GIANT_CROPS[`giant_${sharedCropId}`] || GIANT_CROPS[sharedCropId] || null;
  if (!giantCrop) {
    return { merged: false, giantCrop: null, bonusYield: 0, guaranteedQuality: 'normal', royalVintageEligible: false, agingCycleFactor: 1.0 };
  }
  const solarBonus = detectedSolarTerm ? evalSolarTermCropBonus(giantCrop.cropId, detectedSolarTerm) : null;
  const solarBlessed = Boolean(solarBonus?.matched);
  const bonusYield = Math.round(9 * giantCrop.yieldMult * (solarBlessed ? 1.15 : 1));
  const agingCycleFactor = solarBlessed ? 0.5 : (giantCrop.agingCycleFactor || 0.65);
  const effectiveQuality = solarBlessed ? 'iridium' : giantCrop.minQuality;
  return {
    merged: true,
    giantCrop,
    giantCropId: giantCrop.id,
    cropId: giantCrop.cropId,
    name: giantCrop.name,
    yieldMult: giantCrop.yieldMult,
    bonusYield,
    guaranteedQuality: giantCrop.minQuality,
    minQuality: giantCrop.minQuality,
    effectiveQuality,
    solarBlessed,
    royalVintageEligible: true,
    royalArtisanId: giantCrop.royalArtisanId,
    royalArtisanName: giantCrop.royalArtisanName,
    agingCycleFactor,
    cycleReductionPct: Math.round((1 - agingCycleFactor) * 100),
    artisanFeedstock: {
      rawId: giantCrop.id,
      cropId: giantCrop.cropId,
      isGiant: true,
      solarBlessed,
      agingStage: effectiveQuality,
      agingCycleFactor,
      royalArtisanName: giantCrop.royalArtisanName,
    },
  };
}

const SOLAR_TERMS = Object.freeze({
  spring_rain: Object.freeze({
    id: 'spring_rain', season: 'spring', name: '🌧️谷雨春泽',
    growthMult: 1.25, valueMult: 1.2, agingCycleFactor: 0.72,
    favoredCrops: Object.freeze(['strawberry', 'tulip', 'moonflower', 'radish', 'cherry']),
  }),
  summer_solstice: Object.freeze({
    id: 'summer_solstice', season: 'summer', name: '☀️夏至骄阳',
    growthMult: 1.3, valueMult: 1.25, agingCycleFactor: 0.72,
    favoredCrops: Object.freeze(['melon', 'blueberry', 'sunflower', 'lemon', 'peach']),
  }),
  autumn_dew: Object.freeze({
    id: 'autumn_dew', season: 'autumn', name: '🍂白露秋实',
    growthMult: 1.25, valueMult: 1.3, agingCycleFactor: 0.7,
    favoredCrops: Object.freeze(['pumpkin', 'wheat', 'rose', 'apple', 'orange']),
  }),
  winter_snow: Object.freeze({
    id: 'winter_snow', season: 'winter', name: '❄️瑞雪冬藏',
    growthMult: 1.2, valueMult: 1.35, agingCycleFactor: 0.7,
    favoredCrops: Object.freeze(['cotton', 'rose', 'radish']),
  }),
});

function evalSolarTermCropBonus(cropId, solarTermId, harvestQuality = 'gold') {
  const cId = String(cropId || '').trim().replace(/^giant_/, '');
  const term = SOLAR_TERMS[solarTermId] || null;
  const cropDef = CROPS.find((c) => c.id === cId) || null;
  const matched = Boolean(term && (term.favoredCrops.includes(cId) || (cropDef?.season && cropDef.season === term.season)));
  const growthMult = matched ? term.growthMult : 1.0;
  const valueMult = matched ? term.valueMult : 1.0;
  const baseSell = cropDef?.sell || (cId === 'melon' ? 250 : 50);
  const highStar = harvestQuality === 'gold' || harvestQuality === 'iridium';
  const agingCycleFactor = matched ? (highStar ? (term.agingCycleFactor || 0.72) : 0.82) : 1.0;
  const royalVintageEligible = Boolean(matched && highStar);
  return {
    cropId: cId,
    solarTermId: term ? term.id : String(solarTermId || ''),
    solarTermName: term ? term.name : '',
    season: term ? term.season : '',
    matched,
    isFavored: matched,
    growthMult,
    valueMult,
    speedMult: growthMult,
    priceMult: valueMult,
    sellMult: valueMult,
    growTimeFactor: Math.round((1 / growthMult) * 100) / 100,
    baseSell,
    bonusSell: Math.round(baseSell * valueMult),
    highStar,
    agingCycleFactor,
    cycleReductionPct: Math.round((1 - agingCycleFactor) * 100),
    royalVintageEligible,
    artisanSynergyNote: matched
      ? `${term.name}当季灵气加持：高星级作物送入木桶陈酿可缩短${Math.round((1 - agingCycleFactor) * 100)}%熟成周期，并酿出「👑皇家典藏陈酿」！`
      : '',
  };
}

const FARMING = { GIANT_CROPS, evalGiantCropMerge, SOLAR_TERMS, evalSolarTermCropBonus };
FARMING.FARMING = FARMING;
Object.freeze(FARMING);
if (typeof globalThis !== 'undefined') globalThis.FARMING = FARMING;
function bindFarming(target) {
  for (const [k, v] of Object.entries(FARMING)) {
    Object.defineProperty(target, k, { value: v, enumerable: false, configurable: true, writable: true });
  }
  return target;
}
bindFarming(CROPS);

// 果树：种在「果树田」里，不用重种。幼苗不结果；小树每轮结 1 个；长成大树后每轮结 3 个大果
// grow：幼苗长成小树的秒数；big：从种下到长成大树的秒数；cycle：每轮结果的秒数
export const FRUITS = bindFarming([
  { id: 'apple', name: '苹果', tree: '苹果树', price: 360, sell: 58, grow: 1800, big: 7200, cycle: 1800, color: '#ff6b6b', leaf: '#7cc77a',
    hint: '在果树田种下苹果树苗，待其亭亭如盖后便可四季采摘。',
    desc: '表皮红润光亮、果肉脆甜多汁的红富士苹果，是后院果园里最让人安心的常客。',
    story: '种下一棵苹果树，就等于给后院请来了一位四季不休的甜点供应官。从小树苗羞怯地结出第一颗青红相间的果子，到枝繁叶茂的大树每次垂下三颗沉甸甸的红苹果，青禾的苹果酱和你的苹果派从此都有了着落。' },
  { id: 'peach', name: '蜜桃', tree: '蜜桃树', price: 620, sell: 96, grow: 3000, big: 10800, cycle: 2400, color: '#ffb0b8', leaf: '#8fd694',
    hint: '培育蜜桃树所得，粉白相间的果实自带馥郁迷人的少女甜香。',
    desc: '覆着细密绒毛、尖端晕染胭脂粉的水蜜桃，轻轻一捏便有蜜汁顺着指缝流淌。',
    story: '蜜桃成熟的那几天，连吹过樱花巷的风都是粉红色的。它的果皮薄得能透出光来，咬下去连牙齿都不用使劲，满口都是化不开的蜜糖香。小桃名字里也有个桃字，所以她一直坚信蜜桃树是果园里最懂甜美穿搭的树。' },
  { id: 'orange', name: '甜橙', tree: '甜橙树', price: 980, sell: 150, grow: 4500, big: 14400, cycle: 3000, color: '#ffa53d', leaf: '#5fae72',
    hint: '悉心照料甜橙树至挂果，油亮的金橙色果实如枝头悬挂的小太阳。',
    desc: '果皮富含清香精油、果瓣粒粒爆汁的黄金甜橙，酸甜比例恰到好处。',
    story: '甜橙树是果园里的慢热型选手，需要更耐心的等待才能长成参天大树。但当那一树金灿灿的甜橙挂满深绿枝头时，所有的等待都值回了票价。剥开果皮时溅起的细微水雾，能瞬间驱散阴雨天的所有沉闷。' },
  { id: 'cherry', name: '甜心樱桃', tree: '甜心樱桃树', price: 780, sell: 120, grow: 2400, big: 9000, cycle: 2100, season: 'spring', color: '#e84868', leaf: '#85d18a',
    hint: '春季尤为繁茂的果树珍品，成串垂挂的红果如玛瑙般晶莹。',
    desc: '成双结蒂的深红大樱桃，色泽如红宝石般明艳，果肉紧实而甜润。',
    story: '在烘焙师眼里，没有点缀上一颗带梗甜心樱桃的奶油蛋糕是没有灵魂的。每逢春风拂过果园，甜心樱桃树便会在绿叶间藏满红玛瑙似的小果子，摘下一对挂在耳畔当耳环，是小镇女孩们心照不宣的春日游戏。' },
  { id: 'lemon', name: '香水柠檬', tree: '香水柠檬树', price: 860, sell: 135, grow: 3600, big: 12600, cycle: 2700, season: 'summer', color: '#ffe055', leaf: '#6bc47d',
    hint: '盛夏果园的清新担当，明黄果皮散发着远超普通柠檬的芬芳。',
    desc: '果形修长、色泽明黄的香水柠檬，酸味柔和而不涩，果香清雅持久。',
    story: '不同于让人酸得眯起眼睛的普通柠檬，暖暖小镇的香水柠檬哪怕还没切开，光是放在果盘里就能让整间屋子盈满清爽的柑橘花香。在厨房里熬果酱或是调配夏日冰饮时，只需挤入几滴，便能唤醒所有食材的鲜活层次。' },
]);
export const FRUIT = bindFarming(Object.fromEntries(FRUITS.map((f) => [f.id, f])));
export const CROP = bindFarming(Object.fromEntries([...CROPS, ...FRUITS].map((c) => [c.id, c])));

const FIELD_ACTIONS = { harvest: ['harvest', 'pickFruit'], plant: ['plant', 'plantTree'] };
const FIELD_RANK = { harvest: 0, pickFruit: 0, water: 1, plant: 2, plantTree: 2, fertilize: 3 };

// 同一种材料优先使用已种的植株。普通田可以收获后再播，果树会重复结果，不能替换。
function fieldRank(field, cropId) {
  const rank = FIELD_RANK[field.action] ?? 4;
  if (!cropId || field.plantId === cropId) return rank;
  if (!field.plantId) return 5;
  return !field.fruit && field.action === 'harvest' ? 6 : Infinity;
}

// 田块和作物的实例只供本次面板复核；存档中的任务仍使用原有四个标识。
export const sameFieldTarget = (a, b) => !!a && !!b && ['plotKey', 'plotId', 'plantId', 'plantedAt'].every(k => a[k] === b[k]);

export function fieldSelection(state, target) {
  if (!target) return null;
  const plot = state.placed.find(e => e.id === target.plotId && e.gx + ',' + e.gz === target.plotKey);
  return plot ? { plot, plant: state.farm[target.plotKey], target } : null;
}

export function matchesFieldSelection(state, selection, target) {
  if (!sameFieldTarget(selection?.target, target)) return false;
  const current = fieldSelection(state, target);
  return current?.plot === selection.plot && current.plant === selection.plant;
}

const fieldDistance = (field, from) => from ? Math.hypot(field.position.x - from.x, field.position.z - from.z) : 0;

// 只引导日常可做的三类操作。施肥由玩家到田边另行决定，不把可花肥料算成缺水。
function canVisitField(field, state) {
  if (field.action === 'plantTree') return state.coins >= (FRUIT[state.sapling] || FRUITS[0]).price;
  if (field.action !== 'plant') return fieldRank(field) < FIELD_RANK.plant;
  const seed = CROP[state.seed];
  return !!seed && (state.seeds[seed.id] > 0 || state.coins >= seed.seed);
}

export function orderedFieldTargets(fields, state, { priority = [], from } = {}) {
  const preferred = new Set(priority);
  const available = new Map();
  for (const field of fields || []) {
    if (!field?.position || !field.plotKey || available.has(field.plotKey) || !canVisitField(field, state)) continue;
    available.set(field.plotKey, field);
  }
  return [...available.values()].sort((a, b) => fieldRank(a) - fieldRank(b) ||
    Number(preferred.has(b.plotKey)) - Number(preferred.has(a.plotKey)) ||
    fieldDistance(a, from) - fieldDistance(b, from));
}

// 返回原记录，交互前仍由世界层核对地块、作物和播种时间。
export function selectFieldTarget(fields, { cropId, action, fruit, from } = {}) {
  if (!Array.isArray(fields) || cropId != null && (typeof cropId !== 'string' || CROP[cropId]?.id !== cropId)) return null;
  const orchard = cropId ? Object.hasOwn(FRUIT, cropId) : fruit;
  const actions = action && (Object.hasOwn(FIELD_ACTIONS, action) ? FIELD_ACTIONS[action] : [action]);
  let best = null, bestRank = Infinity, bestTime = Infinity, bestDistance = Infinity;
  for (const field of fields) {
    if (!field?.position || orchard != null && field.fruit !== orchard) continue;
    if (actions && !actions.includes(field.action)) continue;
    if (actions && cropId && field.plantId && field.plantId !== cropId) continue;
    const rank = fieldRank(field, cropId);
    if (!Number.isFinite(rank) || rank > bestRank) continue;
    const wait = rank === 3 || rank === 4 ? field.remain ?? Infinity : 0;
    const distance = fieldDistance(field, from);
    if (rank === bestRank && (wait > bestTime || wait === bestTime && distance >= bestDistance)) continue;
    best = field;
    bestRank = rank;
    bestTime = wait;
    bestDistance = distance;
  }
  return best;
}

export const PLOT_MAX = 12;
export const PLOT_START = 6;
export const PLOT_PRICE = bindFarming((n) => 250 + (n - PLOT_START) * 150);
