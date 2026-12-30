// 来访专项切片：心愿纸 / 零件修理 / 今日推荐 / 达达小档案的纯数据与规则。
// 只做数据与判定，不读写存档、不碰 DOM；接线在 visitors.js / canon.js。
// A. 乔万尼：与当天小镇生活相关的心愿短句、纸鹤颜色、折纸步骤与回信。
export const WISH_CONTEXTS = Object.freeze([
  Object.freeze({ id: 'festival', name: '节日的热闹', line: '把今天的热闹也折进翅膀里', hint: '镇上有节日时写这张，纸鹤会带着节日颜色。' }),
  Object.freeze({ id: 'harvest', name: '田里的收成', line: '愿这一季的收成都有人一起分享', hint: '收获之后写这张，纸鹤会绕农田飞。' }),
  Object.freeze({ id: 'quiet', name: '安静的日常', line: '愿今天有一小段不赶时间的路', hint: '平常的日子写这张，适合慢慢看。' }),
]);
export const CRANE_COLORS = Object.freeze([
  Object.freeze({ id: 'white', name: '白云白', color: '#ffffff' }),
  Object.freeze({ id: 'sun', name: '麦芽金', color: '#ffe9a8' }),
  Object.freeze({ id: 'sakura', name: '樱花粉', color: '#ffc2d6' }),
  Object.freeze({ id: 'sky', name: '晴空蓝', color: '#cfe6fb' }),
]);
export const FOLD_STEPS = Object.freeze(['把纸摊平', '沿对角线压折', '收拢成一只能站的纸鹤']);
export const FOLD_REPLIES = Object.freeze([
  '纸面被掌心压平，愿望的字迹朝上。',
  '对角线压出一道折痕，纸鹤的翅膀有了骨架。',
  '最后一折收拢，它真的站住了——接下来只管交给风。',
]);
export const WISH_KEEPSAKE_MAX = 3;
export const WISH_REPLIES = Object.freeze([
  Object.freeze({ from: 'nonoy', line: '诺诺伊：纸鹤落在我窗台上了。我把愿望读给仓库里的梦境瓶听，它们好像都安静了一点。' }),
  Object.freeze({ from: 'laila', line: '莱拉：我在暗房里发现一小片纸鹤的影子。愿望自己跑到照片里来了，挺有本事。' }),
  Object.freeze({ from: 'marques', line: '小马尔克斯：风吹进来的时候，纸鹤正好停在我的版型册上。它替我压住了纸角，谢谢你的愿望。' }),
]);
export const wishContextFor = (day, festival = false) => {
  const n = Math.abs(Number(day) || 0);
  if (festival) return WISH_CONTEXTS[0];
  return WISH_CONTEXTS[1 + (n % 2)];
};
export const craneColorOf = id => CRANE_COLORS.find(color => color.id === id) || CRANE_COLORS[0];
export const foldReply = step => FOLD_REPLIES[Math.max(0, Math.min(FOLD_REPLIES.length - 1, Math.trunc(Number(step) || 0)))];
export function wishReplyFor(day, met = {}) {
  const known = WISH_REPLIES.filter(item => met[item.from]);
  const pool = known.length ? known : WISH_REPLIES;
  return pool[Math.abs(Number(day) || 0) % pool.length];
}
export const wishKeepsake = (wish, colorId, day, line) => ({ wish, color: colorId, day, line: line || '' });
export function pushKeepsake(list, item) {
  const next = [...(Array.isArray(list) ? list : []), item];
  return next.slice(-WISH_KEEPSAKE_MAX);
}
export function giovanniMood(lastWish) {
  if (!lastWish) return '今天还没写愿望，风有点闲着。';
  return `上次你写的是「${lastWish.wish}」——愿望飞走以后，摊子这边安静了好一会儿。`;
}
// 愿望与星愿石两种仪式：一个写下来，一个静静说。
export const WISH_RITUAL_TEXT = '愿望纸是把话说给风听；星愿石只要站在旁边安静一会儿，两种都算数。';

// B. 诺诺伊：每件零件的功能、观察线索、宽容对位与试飞纪念。
export const GEAR_PARTS = Object.freeze([
  Object.freeze({ id: 'wing', name: '翅膀轴', functionText: '翅膀能重新展开，不再卡在一半', clue: '左边翅膀底下有细细的“吱呀”声', trace: '木屑旁有一小段被压弯的铜丝' }),
  Object.freeze({ id: 'rudder', name: '方向舵', functionText: '飞起来不再总往左偏', clue: '风穿过屋檐时，舵面会轻轻偏一下', trace: '石板缝里有一小片方向舵的漆' }),
  Object.freeze({ id: 'tail', name: '尾羽扣', functionText: '转尾时不会打颤', clue: '地上有一小串羽毛，往花坛那边去了', trace: '花坛边有被尾羽扫过的浅痕' }),
]);
export const GEAR_SEARCH_STYLES = Object.freeze([
  Object.freeze({ id: 'observe', name: '自己观察', hint: '蹲下来看地上的痕迹与影子。' }),
  Object.freeze({ id: 'ask', name: '问居民', hint: '问问路过的人，他们会记得看到过什么。' }),
]);
export const GEAR_REPAIR_STAGES = Object.freeze(['翅膀垂着', '翅膀展开', '装上方向舵', '尾羽扣好 · 能试飞']);
export const GEAR_STICKERS = Object.freeze([
  Object.freeze({ id: 'wind', name: '一阵风', line: '贴在纸鹤的脚边：愿它一路顺风。' }),
  Object.freeze({ id: 'star', name: '一颗星', line: '贴在翅膀内侧：愿它夜里也认得路。' }),
  Object.freeze({ id: 'tea', name: '一杯茶', line: '贴在尾羽：愿回来的时候还有热的。' }),
]);
export const gearSearchHint = (index, style = 'observe') => {
  const part = GEAR_PARTS[Math.max(0, Math.min(GEAR_PARTS.length - 1, Math.trunc(Number(index) || 0)))];
  return style === 'ask' ? `居民想了想：「${part.clue}，你顺着声音找找。」` : `地上有痕迹：${part.trace}`;
};
// 宽容对位：完全对上算稳，差一格算接近，仍可继续。
export function gearFitScore(pick, spot) {
  const dx = Math.abs((Number(pick?.x) || 0) - (Number(spot?.x) || 0));
  const dz = Math.abs((Number(pick?.z) || 0) - (Number(spot?.z) || 0));
  const d = Math.hypot(dx, dz);
  return d <= 0.8 ? 2 : d <= 1.8 ? 1 : 0;
}
export const gearStageOf = got => Math.max(0, Math.min(3, Array.isArray(got) ? got.length : 0));
export const gearSketch = (got, day) => ({ parts: GEAR_PARTS.map(part => part.name).filter((_, i) => (got || []).includes(i)), day, stage: gearStageOf(got) });
export function gearReturnLine(got) {
  const n = Array.isArray(got) ? got.length : 0;
  if (n === 0) return '还没找到零件。慢慢来，小镇不大，它们会发光的。';
  if (n >= 3) return '三个都找齐了！拿回来吧，我这就把它们装回去。';
  return `找到一个了，${GEAR_PARTS[n - 1]?.functionText || '纸鹤稳了一点'}。还差 ${3 - n} 个。`;
}
export function gearStickerOf(id) { return GEAR_STICKERS.find(sticker => sticker.id === id) || null; }

// C. 小马尔克斯：推荐场合、偏爱、缺件、两种方向、风格记忆与返利上限。
export const RECO_OCCASIONS = Object.freeze([
  Object.freeze({ id: 'visit', name: '今天要见人', line: '拜访和串门的时候，领口和袖口最容易被看见。' }),
  Object.freeze({ id: 'photo', name: '今天想拍照', line: '拍照的话，颜色在画面里比细节更重要。' }),
  Object.freeze({ id: 'festival', name: '今天有节日', line: '节日里人多，走动方便比复杂版型更合适。' }),
]);
export const RECO_PREFS = Object.freeze([
  Object.freeze({ id: 'color', name: '更在意颜色', line: '那就把颜色放在第一位，版型用你已经有的那件。' }),
  Object.freeze({ id: 'comfort', name: '更在意舒服', line: '先选穿着走路不别扭的，再考虑颜色。' }),
]);
export const RECO_DIRECTIONS = Object.freeze([
  Object.freeze({ id: 'tone', name: '同色系方向', line: '上衣和鞋用同一种暖色收住，画面会很干净。' }),
  Object.freeze({ id: 'craft', name: '材质方向', line: '用织物和皮革的对比，让简单的一身也有层次。' }),
]);
export const REBATE_CAP_PER_DAY = 1;
export const RECO_STYLES = Object.freeze(['暖色', '冷色', '轻便', '正式']);
export const recoOccasionFor = day => {
  const n = Math.abs(Number(day) || 0);
  return RECO_OCCASIONS[n % RECO_OCCASIONS.length];
};
// 塞进存档的风格记忆：常选的方向累计，上限 9 次，只用于一句更贴人的推荐。
export function rememberStyle(memory, style) {
  const next = memory && typeof memory === 'object' ? { ...memory } : {};
  next[style] = Math.min(9, (Number(next[style]) || 0) + 1);
  return next;
}
export function favoriteStyle(memory) {
  const entries = Object.entries(memory && typeof memory === 'object' ? memory : {}).filter(([, n]) => Number.isFinite(n));
  if (!entries.length) return null;
  return entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}
export function marquesStyleLine(memory) {
  const style = favoriteStyle(memory);
  const styleLabel = ({ tone: '顺色呼应', craft: '剪裁做工', purchase: '实穿入手', color: '颜色优先', comfort: '舒适优先' })[style] || style;
  return style ? `我记得你最近常选${styleLabel}，今天也往这个方向靠吗？` : '我先按今天要去的场合来挑，慢慢就知道你的偏好了。';
}
// 缺件说明：先给已有替代，再指出真正缺的那一件。
export function missingPieceNote(rec, owned) {
  const label = { hat: '发饰', dress: '裙装', shoes: '鞋', acc: '配饰', back: '背饰' };
  const have = ['hair', 'hat', 'dress', 'shoes', 'acc', 'back'].filter(slot => rec && rec[slot] && (owned || []).includes(rec[slot]));
  const need = ['hat', 'dress', 'shoes'].find(slot => rec && rec[slot] && !(owned || []).includes(rec[slot]));
  if (!need) return { alternative: have.length ? '这件你已经有了，可以直接穿。' : '今天这件需要新买一件，先看看你已有的相近款。', missing: null };
  return { alternative: have.length ? `你已经拥有的 ${have.map(slot => label[slot] || slot).join('、')} 可以先顶上。` : '你暂时没有相近款，先看看颜色接近的。', missing: label[need] || need };
}
export function twoDirectionsFor(rec, prefs = {}) {
  return RECO_DIRECTIONS.map(direction => ({ ...direction, note: prefs[direction.id] || (prefs.comfort ? '舒适优先' : '颜色优先') }));
}
export const rebateCapReached = (todayCount, cap = REBATE_CAP_PER_DAY) => (Number(todayCount) || 0) >= cap;
export const rebateText = cap => `今日返利上限 ${cap} 次：同一天只对「今日推荐」这一件返一次，不叠加、不重复。`;
export const marquesDutyText = '小马尔克斯给选购建议（缺什么、值不值得买），阿絮给穿后点评（哪里合适、下次怎么改）。';

// ————— 达达：小档案切片（多页、主动讲述、地点小卡与回声）—————
export const DADA_TELLS = Object.freeze([
  Object.freeze({ id: 'water', name: '浇水的下午', line: '我在后院浇水时，水珠从叶尖滚下来，阳光里像一串小灯。' }),
  Object.freeze({ id: 'fish', name: '码头等鱼', line: '等鱼的时候，水面一直动，金爪入水前反而最安静。' }),
  Object.freeze({ id: 'shop', name: '营业的一局', line: '客人推门进来的那一下，店里的空气会变暖。' }),
]);
export function dadaPlaceLine(zone) {
  return ({ town: '花愿镇 · 来访登记桌', house: '暖暖的小屋 · 窗边', build: '庭院', beach: '海岸码头' })[zone] || '小镇';
}
export function dadaPages(record, outfitLabels, activityName, zone) {
  return [
    { title: '第 1 页 · 这一身', text: outfitLabels?.length ? '穿的是：' + outfitLabels.join('、') + '。这身衣服陪着暖暖完成了下面那件事。' : '这一身是当天真实穿着的搭配，达达按五个部位记下。' },
    { title: '第 2 页 · 那件事', text: activityName ? activityName + '。记录的是真的做过，不是排名。' : '还没有选活动，可以在上面三选一。' },
    { title: '第 3 页 · 地点与日期', text: `记下地点：${dadaPlaceLine(zone)}。日期和地点一起留在档案里，翻回来就知道那天在哪儿。` },
  ];
}
export function dadaEcho(record) {
  const kind = record?.activity;
  if (kind === 'watered') return '达达：浇过水的田，土色会深一点，我很喜欢那种颜色。';
  if (kind === 'fish_caught') return '达达：大鱼游进瞄准线前那一下安静，我懂，手会先停住。';
  if (kind === 'played') return '达达：营业结束后的柜台总会有点乱，那也是一种热闹的痕迹。';
  return '达达：记录还没写完也没关系，我先把桌子留在这儿。';
}
export function dadaNextStep(status) {
  if (status === 'offer') return '先让达达记下你现在的搭配。';
  if (status === 'active') return '还差一项：选一条今天真实完成的活动。';
  if (status === 'ready') return '都齐了，核对后归档就能拿到小镇协作补贴。';
  return '档案已归档；翻回来可以看当时的地点与服装。';
}
export const dadaEchoLine = line => (typeof line === "string" && line ? line : "");
