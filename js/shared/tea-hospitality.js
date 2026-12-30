// 面板与真实桌边共享同一份品尝对白，只读取已保存的菜单和递菜记录。
import { getTeaMenuPreview, RECIPE } from './homestead.js';
import { NPCS } from './residents.js';

const TEA_TASTES_RAW = { sweet: '甜点', fresh: '清新', warm: '暖心热食', milky: '奶香', drink: '茶饮' };
const QUALITY = { normal: '家常', tasty: '可口', fine: '精致' };
const LIKED = {
  momo: '这一口合我心意，尾巴都忍不住晃起来啦！',
  man: '忙完店里的事，最惦记这样一口甜。',
  he: '清清爽爽的，像把花园里的风带到了桌上。',
  xu: '奶香刚刚好，我想再闻一闻再吃。',
  shi: '热乎乎的，等鱼时吹过的风都散了。',
  nuo: '我也要把喜欢的味道写进小本子里！',
  qi: '这一杯慢慢喝，故事也可以慢慢讲。',
};
const DETAILS = {
  milk_pudding: '布丁轻轻一晃，我都舍不得先碰它。',
  cheese_pumpkin: '芝士拉出了一小条，像牵住了我的勺子。',
  moon_cake: '糕点上的小月亮，像给今晚留了一盏灯。',
  goat_moon_milk: '杯里的淡紫月光，闻起来也是暖的。',
  cherry_yogurt: '这一勺刚好把酸奶、果酱和樱桃都带起来了。',
  blueberry_yogurt: '紫白旋纹绕了一圈，像杯里的小云朵。',
  orange_yogurt: '橙瓣排成小太阳，今天的好心情有形状了。',
};

// —— 《火焰之纹章：风花雪月 (Fire Emblem: Three Houses)》完美茶会话题共鸣问答 ——
const TEA_TOPICS = Object.freeze({
  fashion_trends: Object.freeze({
    id: 'fashion_trends',
    name: '👗时尚穿搭潮流',
    open: '最近星梦裁缝铺橱窗里的新款礼服与丝带配色，你最中意哪一套？',
    reply: '真正的好衣裳会顺着茶香一起发光，每一颗纽扣都藏着巧思。',
    preferredGuests: Object.freeze(['xu', 'nuo', 'tailor', 'fashion', 'elegant']),
    archetypes: Object.freeze(['tailor', 'fashion', 'elegant', 'fan']),
    favoriteTeas: Object.freeze(['peach_milk', 'lemon_tea', 'milk_pudding', 'cherry_yogurt', 'rose_tea', 'lavender_tea', 'earl_grey', 'sweet', 'milky']),
    keepsake: '🎗️星梦高定丝带书签',
  }),
  baking_secrets: Object.freeze({
    id: 'baking_secrets',
    name: '🥐烘焙甜点秘方',
    open: '起酥满二十七层的黄油可颂，秘诀真的在凌晨四点的发酵箱里吗？',
    reply: '只要往面团里揉进一点点牧场鲜奶和好心情，出炉时整条街都是甜的！',
    preferredGuests: Object.freeze(['man', 'momo', 'baker', 'sweet', 'gourmet']),
    archetypes: Object.freeze(['baker', 'sweet', 'gourmet', 'chef']),
    favoriteTeas: Object.freeze(['strawberry_tart', 'milk_pudding', 'blueberry_muffin', 'apple_pancake', 'peach_milk', 'lemon_tea', 'berry_tea', 'honey_tea', 'sweet_tea', 'milk_tea', 'sweet', 'milky']),
    keepsake: '🍓草莓黄油曲奇模具',
  }),
  starry_legends: Object.freeze({
    id: 'starry_legends',
    name: '🌌星夜喷泉传说',
    open: '听说在星光最澄澈的夜晚对着喷泉许愿，数到第七颗星就会有回响？',
    reply: '夜色与月见花都记得住心愿，杯里的茶影就像倒映着银河的湖面。',
    preferredGuests: Object.freeze(['qi', 'shi', 'bard', 'poet', 'angler', 'starry']),
    archetypes: Object.freeze(['bard', 'poet', 'angler', 'starry', 'cool']),
    favoriteTeas: Object.freeze(['goat_moon_milk', 'moon_cake', 'lemon_tea', 'pumpkin_soup', 'starry_tea', 'chamomile_tea', 'lavender_tea', 'drink', 'warm']),
    keepsake: '🌟七弦星夜鲁特琴拨片',
  }),
  garden_blooms: Object.freeze({
    id: 'garden_blooms',
    name: '🌷四季花圃物语',
    open: '后院的花苗刚淋过一场春雨，哪一朵会在今夜悄悄舒展花瓣呢？',
    reply: '泥土与清泉不会辜负耐心的人，连茶杯里都飘着刚摘下的花露香。',
    preferredGuests: Object.freeze(['he', 'man', 'gardener', 'florist', 'fresh']),
    archetypes: Object.freeze(['gardener', 'florist', 'fresh', 'farmer']),
    favoriteTeas: Object.freeze(['lemon_tea', 'egg_sandwich', 'blueberry_yogurt', 'orange_yogurt', 'flower_tea', 'jasmine_tea', 'mint_tea', 'herbal_tea', 'fresh', 'drink']),
    keepsake: '🌿青禾手绘物候压花笺',
  }),
  music_melodies: Object.freeze({
    id: 'music_melodies',
    name: '🎵午后琴音旋律',
    open: '广场上的彩旗被微风吹成了四分之三拍，正好配这一杯慢煮的下午茶。',
    reply: '茶匙轻碰瓷杯的叮当声，已经替今天下午写好了最温柔的前奏。',
    preferredGuests: Object.freeze(['qi', 'xu', 'bard', 'musician', 'elegant']),
    archetypes: Object.freeze(['bard', 'musician', 'elegant', 'poet']),
    favoriteTeas: Object.freeze(['lemon_tea', 'goat_moon_milk', 'lemon_cheesecake', 'berry_trifle', 'jasmine_tea', 'earl_grey', 'rose_tea', 'drink', 'fresh']),
    keepsake: '🎼华尔兹四分之三拍八音盒',
  }),
  cozy_memories: Object.freeze({
    id: 'cozy_memories',
    name: '📖小镇暖心旧事',
    open: '翻开贴满贴纸的手账本，我们在暖暖小镇一起度过的哪个瞬间最让你难忘？',
    reply: '不管是屋檐下躲雨还是围在桌边分点心，只要坐在一起就是最好的时光。',
    preferredGuests: Object.freeze(['nuo', 'momo', 'shi', 'man', 'he', 'xu', 'qi', 'friend', 'cozy']),
    archetypes: Object.freeze(['friend', 'cozy', 'fan', 'companion']),
    favoriteTeas: Object.freeze(['cherry_yogurt', 'strawberry_tart', 'pumpkin_pie', 'apple_milk_bowl', 'peach_milk', 'lemon_tea', 'honey_tea', 'fruit_tea', 'milk_tea', 'warm', 'sweet']),
    keepsake: '💌暖暖小镇纪念火漆印章',
  }),
});

const TOPIC_ALIASES = Object.freeze({
  garden: 'garden_blooms',
  kitchen: 'baking_secrets',
  daily: 'cozy_memories',
});

const GUEST_TASTE_MAP = Object.freeze({
  momo: 'sweet', man: 'sweet', he: 'fresh', xu: 'milky', shi: 'warm', nuo: 'sweet', qi: 'drink',
});

// —— 三段式茶席升温 & 居民今日心情与专属暖心长句 ——
const TEA_STAGES = Object.freeze([
  Object.freeze({ stage: 1, id: 'first_fragrance', label: '🍵初品清香', desc: '茶汤初沸，花露微醺，话匣子伴着第一缕茶香轻轻打开。' }),
  Object.freeze({ stage: 2, id: 'heart_to_heart', label: '🌸再叙知心', desc: '工匠茶点渐入佳境，顺着今日心情深聊，彼此眼神愈发温柔。' }),
  Object.freeze({ stage: 3, id: 'perfect_resonance', label: '💖完美茶会共鸣', desc: '三巡茗香与知己话语完美交融，留下独属于今日的暖心长句与回赠信物。' }),
]);

const GUEST_MOODS = Object.freeze({
  momo: Object.freeze({
    moodId: 'craving_sweet', moodLabel: '🍓嘴馋寻甜',
    favoredTopics: Object.freeze(['baking_secrets', 'cozy_memories']),
    favoredArtisan: Object.freeze(['royal_berry_jam', 'berry_jam', 'melon_ambrosia', 'royal_melon_ambrosia']),
    heartfeltLine: '大喵满足地眯起眼睛：“喵呜——这勺皇家星露莓果酱配热茶简直是神仙日子！只要跟暖暖坐在院子里晒太阳，本喵连五花肉都可以排在第二位，这枚爪印纪念章归你啦！”',
    keepsake: '🐾大喵金爪印茶席徽章',
  }),
  man: Object.freeze({
    moodId: 'warm_oven', moodLabel: '🥐烘焙灵感',
    favoredTopics: Object.freeze(['baking_secrets', 'garden_blooms', 'cozy_memories']),
    favoredArtisan: Object.freeze(['royal_berry_jam', 'berry_jam', 'milk_cheese', 'royal_milk_cheese']),
    heartfeltLine: '小满捧着茶杯轻声笑道：“其实每天天没亮揉面的时候也会觉得累，但每次端着点心来你这儿喝杯果酱花茶、听你聊起烘焙的小秘密，心里的发酵箱就又暖烘烘地涨满啦。”',
    keepsake: '🍓草莓黄油曲奇模具',
  }),
  he: Object.freeze({
    moodId: 'dewy_breeze', moodLabel: '🌿听风观叶',
    favoredTopics: Object.freeze(['garden_blooms', 'cozy_memories']),
    favoredArtisan: Object.freeze(['royal_flower_dew', 'flower_dew', 'berry_jam']),
    heartfeltLine: '青禾望着杯中舒展的花瓣温声说：“你看这凝香花露在茶汤里漾开的波纹，像不像谷雨那天我们一起护住的花苗？草木不会说话，但它们把所有的感激都酿进这一口清甜里陪着你了。”',
    keepsake: '🌿青禾手绘物候压花笺',
  }),
  xu: Object.freeze({
    moodId: 'silk_muse', moodLabel: '🧵丝绒巧思',
    favoredTopics: Object.freeze(['fashion_trends', 'music_melodies', 'cozy_memories']),
    favoredArtisan: Object.freeze(['royal_milk_cheese', 'milk_cheese', 'royal_flower_dew', 'flower_dew']),
    heartfeltLine: '阿絮指尖轻抚茶杯描金边沿：“裁缝铺里的丝线千千万万，最难缝合的其实是匆忙的时光。谢谢你用这么醇厚的奶香茶席留住这个下午，这枚高定丝带书签，请夹在你最喜欢的那一页。”',
    keepsake: '🎗️星梦高定丝带书签',
  }),
  shi: Object.freeze({
    moodId: 'calm_tide', moodLabel: '🌊静水听潮',
    favoredTopics: Object.freeze(['starry_legends', 'cozy_memories']),
    favoredArtisan: Object.freeze(['royal_pumpkin_nectar', 'pumpkin_nectar', 'wheat_ale', 'royal_wheat_ale', 'egg_mayo']),
    heartfeltLine: '石头难得说了长长一段话：“平时在岸边一坐就是半天，听惯了海浪拍石头的声音。今天围着热乎乎的茶炉听你聊起星夜传说，比钓起传说中的月光鱼还要让人心里踏实。”',
    keepsake: '🐚潮汐星光浮标挂件',
  }),
  nuo: Object.freeze({
    moodId: 'scrapbook_joy', moodLabel: '📖手账拾光',
    favoredTopics: Object.freeze(['cozy_memories', 'fashion_trends']),
    favoredArtisan: Object.freeze(['royal_berry_jam', 'berry_jam', 'royal_melon_ambrosia', 'flower_dew']),
    heartfeltLine: '诺诺伊小桃眼睛亮晶晶地合上手账：“我的手账本已经记了整整三册，但最珍贵的几页全是在你家餐桌旁写下的。等过些年再翻开这一页，一定还能闻见今天这杯茶的甜香！”',
    keepsake: '💌暖暖小镇纪念火漆印章',
  }),
  qi: Object.freeze({
    moodId: 'starlit_chord', moodLabel: '🎵星夜寻曲',
    favoredTopics: Object.freeze(['starry_legends', 'music_melodies', 'cozy_memories']),
    favoredArtisan: Object.freeze(['royal_flower_dew', 'flower_dew', 'royal_wheat_ale', 'wheat_ale']),
    heartfeltLine: '七弦轻拨琴弦与茶杯共鸣：“走过那么多座城市，唯有暖暖小镇的茶香能让我停下脚步。刚才茶匙轻碰杯壁的尾音，我已经谱成了副歌的最后一个和弦，专门写给今天的你。”',
    keepsake: '🌟七弦星夜鲁特琴拨片',
  }),
});

const ARTISAN_TEA_TAGS = Object.freeze({
  berry_jam: 'sweet', royal_berry_jam: 'sweet',
  flower_dew: 'fresh', royal_flower_dew: 'fresh',
  milk_cheese: 'milky', royal_milk_cheese: 'milky',
  wheat_ale: 'drink', royal_wheat_ale: 'drink',
  egg_mayo: 'warm', royal_egg_mayo: 'warm',
  pumpkin_nectar: 'warm', royal_pumpkin_nectar: 'warm',
  melon_ambrosia: 'sweet', royal_melon_ambrosia: 'sweet',
});

function evalTeaConversation(guestId, topicId, teaId, options = null) {
  const opts = options && typeof options === 'object' ? options : {};
  const gId = String(guestId || '').trim();
  const tKey = TOPIC_ALIASES[topicId] || String(topicId || '').trim();
  const topic = TEA_TOPICS[tKey] || null;
  const rawTea = String(teaId || '').trim().split(':')[0];
  const artisanId = String(opts.artisanId || (ARTISAN_TEA_TAGS[rawTea] ? rawTea : '')).trim();
  const guestName = gId === 'momo' ? '大喵' : (NPCS.find((v) => v.id === gId)?.name || gId || '朋友');
  const moodProfile = GUEST_MOODS[gId] || GUEST_MOODS.man;
  const isKnownNpc = Object.hasOwn(GUEST_TASTE_MAP, gId);
  const isBadGuest = !gId || ['none', 'unknown', 'wrong_guest', 'mismatch', 'stranger'].includes(gId);
  const topicMatch = Boolean(topic && !isBadGuest && (topic.preferredGuests.includes(gId) || moodProfile.favoredTopics.includes(topic.id) || !isKnownNpc));
  const isBadTea = !rawTea || ['none', 'unknown', 'wrong_tea', 'bitter_tea', 'plain_water', 'cold_water', 'mismatch'].includes(rawTea);
  const guestTaste = GUEST_TASTE_MAP[gId] || '';
  const recipeTags = RECIPE[rawTea]?.tags || (ARTISAN_TEA_TAGS[rawTea] ? [ARTISAN_TEA_TAGS[rawTea], 'drink'] : []);
  const artisanMatched = Boolean(artisanId && (moodProfile.favoredArtisan.includes(artisanId) || ARTISAN_TEA_TAGS[artisanId] === guestTaste || artisanId.startsWith('royal_')));
  const teaMatch = Boolean(!isBadTea && (
    (topic && topic.favoriteTeas.includes(rawTea)) ||
    (guestTaste && recipeTags.includes(guestTaste)) ||
    artisanMatched ||
    (!RECIPE[rawTea] && /tea|milk|tart|cake|pudding|yogurt|muffin|blend|infusion|jam|dew|cheese|ale|nectar|ambrosia/i.test(rawTea))
  ));
  const resonanceGrade = topicMatch && teaMatch ? 'PERFECT' : (topicMatch || teaMatch ? 'GOOD' : 'NORMAL');
  const affinityGain = resonanceGrade === 'PERFECT' ? 35 : (resonanceGrade === 'GOOD' ? 20 : 10);
  const prevStreak = Math.max(0, Number(opts.streak) || 0);
  const streak = resonanceGrade === 'PERFECT' ? Math.min(3, prevStreak ? prevStreak + 1 : (opts.multiRound ? 1 : 3))
    : resonanceGrade === 'GOOD' ? Math.min(3, prevStreak ? prevStreak + 1 : 2) : 1;
  const stageObj = TEA_STAGES[Math.max(0, Math.min(2, streak - 1))];
  const keepsakeUnlocked = resonanceGrade === 'PERFECT' || streak >= 3;
  const replyLine = topic ? topic.reply : (LIKED[gId] || '这一杯茶香刚刚好，让人心情都放松下来。');
  const heartfeltLine = moodProfile.heartfeltLine;
  const keepsakeItem = topic?.keepsake || moodProfile.keepsake || '💌茶会纪念信物';
  const guestReaction = resonanceGrade === 'PERFECT'
    ? `💖完美茶会共鸣 (Perfect Tea Time)！${guestName}：“${replyLine}”（解锁纪念信物：${keepsakeItem}）`
    : resonanceGrade === 'GOOD'
      ? `✨茶会话题投契！${guestName}：“${replyLine}”`
      : `${guestName}微笑着品了一口茶：“一起喝茶聊天的午后总是很舒服。”`;
  return {
    guestId: gId,
    guestName,
    topicId: topic ? topic.id : String(topicId || ''),
    topicName: topic ? topic.name : '',
    teaId: rawTea,
    artisanId: artisanId || null,
    artisanMatched,
    topicMatch,
    teaMatch,
    resonanceGrade,
    affinityGain,
    streak,
    teaStage: stageObj.stage,
    teaStageId: stageObj.id,
    teaStageLabel: stageObj.label,
    stageProgression: '🍵初品清香 → 🌸再叙知心 → 💖完美茶会共鸣',
    moodId: moodProfile.moodId,
    moodLabel: moodProfile.moodLabel,
    heartfeltLine,
    keepsakeUnlocked,
    keepsake: keepsakeUnlocked ? keepsakeItem : null,
    guestReaction,
  };
}

function evalTeaPartyMultiRound(guestId, rounds = [], options = {}) {
  const list = Array.isArray(rounds) ? rounds : [];
  let streak = 0;
  let totalAffinity = 0;
  const stageHistory = [];
  const roundResults = [];
  for (const r of list) {
    const topicId = typeof r === 'string' ? r : (r?.topicId || r?.topic || 'cozy_memories');
    const teaId = (typeof r === 'object' && (r?.teaId || r?.tea || r?.dish)) || options.teaId || 'peach_milk';
    const artisanId = (typeof r === 'object' && r?.artisanId) || options.artisanId || '';
    const res = evalTeaConversation(guestId, topicId, teaId, { streak, artisanId, multiRound: true });
    if (res.topicMatch && res.teaMatch) {
      streak = Math.min(3, streak + 1);
    } else if (res.topicMatch || res.teaMatch) {
      streak = Math.max(1, Math.min(2, streak + 1));
    } else {
      streak = 1;
    }
    const stageObj = TEA_STAGES[Math.max(0, Math.min(2, streak - 1))];
    stageHistory.push(stageObj.label);
    totalAffinity += res.affinityGain + (res.artisanMatched ? 5 : 0);
    roundResults.push({ ...res, streak, teaStage: stageObj.stage, teaStageLabel: stageObj.label });
  }
  const finalStage = TEA_STAGES[Math.max(0, Math.min(2, (streak || 1) - 1))];
  const moodProfile = GUEST_MOODS[guestId] || GUEST_MOODS.man;
  const lastRound = roundResults[roundResults.length - 1] || null;
  const perfectReached = streak >= 3 || (lastRound?.resonanceGrade === 'PERFECT' && list.length >= 2);
  return {
    guestId,
    guestName: lastRound?.guestName || (guestId === 'momo' ? '大喵' : (NPCS.find(v => v.id === guestId)?.name || guestId)),
    moodId: moodProfile.moodId,
    moodLabel: moodProfile.moodLabel,
    roundsCount: roundResults.length,
    streak,
    teaStage: finalStage.stage,
    teaStageLabel: finalStage.label,
    stageHistory,
    stageBanner: stageHistory.join(' → ') || '🍵初品清香',
    perfectReached,
    totalAffinity,
    heartfeltLine: perfectReached ? moodProfile.heartfeltLine : (lastRound?.guestReaction || ''),
    keepsakeUnlocked: perfectReached || Boolean(lastRound?.keepsakeUnlocked),
    keepsake: perfectReached ? (lastRound?.keepsake || moodProfile.keepsake) : (lastRound?.keepsake || null),
    rounds: roundResults,
  };
}

const TEA_HOSPITALITY = {
  TEA_TOPICS,
  TEA_STAGES,
  GUEST_MOODS,
  evalTeaConversation,
  evalTeaPartyMultiRound,
  describeTeaGuest,
  teaGuestLine,
};
TEA_HOSPITALITY.TEA_HOSPITALITY = TEA_HOSPITALITY;
function bindTeaHospitality(target) {
  for (const [k, v] of Object.entries(TEA_HOSPITALITY)) {
    Object.defineProperty(target, k, { value: v, enumerable: false, configurable: true, writable: true });
  }
  return target;
}
bindTeaHospitality(TEA_TASTES_RAW);
export const TEA_TASTES = Object.freeze(TEA_TASTES_RAW);
TEA_HOSPITALITY.TEA_TASTES = TEA_TASTES;
Object.freeze(TEA_HOSPITALITY);
if (typeof globalThis !== 'undefined') globalThis.TEA_HOSPITALITY = TEA_HOSPITALITY;
bindTeaHospitality(describeTeaGuest);
bindTeaHospitality(teaGuestLine);

export function describeTeaGuest(state, task, id) {
  const menu = getTeaMenuPreview(task?.keys, task?.guests, task?.served);
  const guest = menu.guests.find(value => value.id === id);
  if (!guest) return null;
  const dish = menu.dishes.find(value => value.key === guest.key);
  const name = id === 'momo' ? '大喵' : NPCS.find(value => value.id === id)?.name || '朋友';
  const quality = dish?.quality || 'normal', qualityName = QUALITY[quality];
  const likedLine = guest.liked ? LIKED[id] : `我平时更喜欢${TEA_TASTES[guest.preference]}，这次也想尝尝你的新手艺。`;
  const qualityLine = quality === 'fine'
    ? DETAILS[dish?.recipe] || (RECIPE[dish?.recipe]?.method === 'assemble' ? '层次和点缀都摆得很仔细，第一口要认真尝。' : '火候和摆盘都很细致，这一口值得慢慢品尝。')
    : quality === 'tasty' ? '味道做得很妥帖，吃着很舒服。' : '家常的这一口，让人坐下来就放松了。';
  // 与现有居民好朋友门槛（8点）一致；不在这里产生关系奖励。
  const familiar = id === 'momo' || (state?.npc?.[id]?.t || 0) >= 8;
  return { ...guest, name, dishName: dish?.name || '这道料理', quality, qualityName, familiar,
    reply: `${likedLine}${qualityLine}`,
    arrival: familiar ? '熟悉的桌边，我又来蹭一会儿好时光。' : '谢谢邀请，我可以坐在这里吗？',
    goodbye: familiar ? '下回换我带点心来，这里还给我留个位置吧。' : '今天这一桌我会记得，下次见面再聊。' };
}

export function teaGuestLine(state, task, id, stage = 1) {
  const guest = describeTeaGuest(state, task, id);
  if (!guest) return '';
  if (stage === 0) return `${guest.name}：“${guest.arrival}”`;
  if (stage === 3) return `${guest.name}：“${guest.goodbye}”`;
  return `${guest.name}${guest.served ? '接过' : '尝了'}「${guest.dishName}」· ${guest.qualityName}：“${guest.reply}”`;
}
