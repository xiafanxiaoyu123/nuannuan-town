// 来访的原作角色（第二批）：乔万尼、诺诺伊、小马尔克斯，以及「人物档案」。
// 同人作品里的非官方小镇日常：造型对照游戏内画面做成方块版，互动和台词均为原创，不是原作剧情。
// 档案里的身份与经历整理自玩家社区资料：一段简介加一段人物故事。
import { THREE, cbox, box, cyl, group, mat, glow, textPlane, disposeSceneResources, mergeStatic } from '../core/kit.js';
import { S, bus, save, flushSave, addCoins, spend, stat } from '../core/state.js';
import { CLOTHES, CLOTH, DECO } from '../data.js';
import { h, rand, pick } from '../core/util.js';
import { audio } from '../core/audio.js';
import { fx } from '../core/fx.js';
import { Character, NONOY_LOOK, MARQUES_LOOK, GIOVANNI_LOOK } from '../models/character.js';
import { npcIco, clothIcon, coinIco, decorIcon } from '../core/icons.js';
import { svg } from '../ui/components/svg.js';
import { gameDayKey, gameDayNo } from '../core/gametime.js';
import { festivalDialogue } from './festival-dialogue.js';
import { installCraneRide } from './crane-ride.js';
import { CRANE_COLORS, FOLD_STEPS, WISH_REPLIES, WISH_RITUAL_TEXT, wishContextFor, craneColorOf, wishReplyFor, wishKeepsake, pushKeepsake, giovanniMood, GEAR_PARTS, GEAR_SEARCH_STYLES, GEAR_REPAIR_STAGES, GEAR_STICKERS, gearSearchHint, gearSketch, gearReturnLine, gearStickerOf, RECO_PREFS, RECO_DIRECTIONS, REBATE_CAP_PER_DAY, recoOccasionFor, missingPieceNote, twoDirectionsFor, rememberStyle, marquesStyleLine, rebateCapReached, rebateText, marquesDutyText } from '../shared/visitor-slices.js';
export * from '../shared/visitor-slices.js';
import { storyArcSummary } from '../shared/story-galgame.js';
import { canMeet, guideToPerson } from './story-meetups.js';
import { openStoryScene, openStoryHub } from './story-theater.js';

const ns = { cast: false, receive: false };
const dayKey = gameDayKey; // 每天一次的互动按小镇的日子算
// 每天清一次的小账本
function V() {
  const c = S.live.canon, day = dayKey();
  if (!c.v || c.v.day !== day) { c.v = { day, paper: 0, gear: null, rebate: false }; save(); }
  return c.v;
}
const met = (id) => { if (!S.live.canon.met[id]) { S.live.canon.met[id] = 1; save(); } };

export const VISITORS = {
  giovanni: { id: 'giovanni', name: '乔万尼', job: '售卖愿望翱翔纸的搭配师', x: 8.6, z: 10.4, color: '#5a6a9a' },
  nonoy: { id: 'nonoy', name: '诺诺伊', job: '愿望梦境仓库 · 实习管理员', x: -3.6, z: 15.4, color: '#c9412f' },
  marques: { id: 'marques', name: '小马尔克斯', job: '马尔克斯服装店 · 店员', x: 25.9, z: 2.9, color: '#a9997a' },
  laila: { id: 'laila', name: '莱拉', job: '相机与拍照道具商人', x: 28.6, z: 18.2, color: '#c98f4a' },
};
export const PAPER_PRICE = 20, PAPER_MAX = 3, GEAR_REWARD = 70;
const GEAR_SPOTS = [[-19, 8], [-16, 10], [37, 6.5], [27, 17], [24, -8], [29, -7.5], [-13, 19.4], [22, 19], [13.4, 7.3], [-9.5, 13.6], [39, 3.5], [-27, 12], [-24, 17.5]];

// ————— 来访专项切片：心愿纸 / 零件修理 / 今日推荐 / 达达档案 / 共同日常 —————
// 集中存放本轮新增的非奖励记录，旧档缺字段时读路径自动给空对象。
export const visitorVault = () => {
  if (!S.live.visitorSlices || typeof S.live.visitorSlices !== 'object' || Array.isArray(S.live.visitorSlices)) S.live.visitorSlices = {};
  return S.live.visitorSlices;
};
export const vaultPart = (key, fallback) => {
  const vault = visitorVault();
  if (!vault[key] || typeof vault[key] !== 'object' || Array.isArray(vault[key])) vault[key] = fallback;
  return vault[key];
};



// ————— 人物档案 —————
export const ARCHIVE = [
  { id: 'dada', name: '达达', en: 'Dada', where: '花愿镇 · 搭配师协会', town: true, tags: ['亲切', '事务清楚', '引路人'],
    intro: '花愿镇搭配师协会的负责人，暖暖初到花愿镇时就是在她这里登记的。说话直接又亲切，总会先问一句有什么能帮上忙。',
    story: [
      '暖暖在协会完成搭配师登记，由达达说明登记流程并发放美鸭梨。她手上常有各区域协会活动的文书要处理，但有人来访时会先放下手里的事接待。',
      '每逢暖暖小镇迎来换季庆典，达达都会在东侧空地支起木质登记桌。她的公文包里不仅装着协会印章，还贴心备好了薄荷糖与针线包——毕竟对一位远道而来的搭配师来说，得体的衣角与饱满的精神同样重要。'
    ] },
  { id: 'nonoy', name: '诺诺伊', en: 'Nonoy', where: '花愿镇 · 大许愿树广场', town: true, tags: ['认真', '擅长维修', '成长'],
    intro: '花愿镇的少女，愿望梦境仓库的实习管理员，修东西很拿手。做事认真，偶尔会因为太在意别人而责怪自己。',
    story: [
      '养母伊格莱妮突然昏迷后，诺诺伊心神不宁，修大纸鹤时分了心，撞坏了马尔克斯服装店的屋顶，也因此认识了暖暖。她曾因为追问自己的身世和养母起过争执，一度以为母亲的昏迷是自己造成的。',
      '在愿望梦境仓库，她不再只等别人帮忙，和暖暖一起夺回了母亲的愿望瓶。读到愿望后她才明白：母亲希望她独立长大，也愿意继续疼爱慢慢长大的她。读到愿望时母亲并没有立刻醒来；后续事件解决之后，才有了和苏醒的伊格莱妮交谈的内容。',
      '如今来到暖暖小镇做客的诺诺伊，随身带着一只叮当作响的黄铜工具箱。白日里她守在广场西南的大纸鹤旁调校齿轮，夜里则回到小岛西南角的小屋擦拭扳手。只要你帮她捡回散落在草丛里的精巧齿轮，就能看见她如释重负的灿烂笑容。'
    ] },
  { id: 'marques', name: '小马尔克斯', en: 'Marques Jr.', where: '花愿镇 · 马尔克斯服装店', town: true, tags: ['拘谨', '设计梦想', '重拾勇气'],
    intro: '在花愿镇的百年老店马尔克斯服装店工作，和爷爷老马尔克斯一起看店。待客周到，有点怕爷爷生气。',
    story: [
      '大纸鹤撞坏店铺屋顶时，他一边担心爷爷发火，一边处理衣服修补的事，也留意到了诺诺伊反常的状态。「花焰骑士」的故事和设计来自他小时候的幻想。一次受伤之后，他开始否定这些梦想，觉得追着幻想跑只会让自己和别人陷入危险。',
      '花焰精灵辛蒂拉一直珍惜着他的故事，为他安排了一场围绕花焰骑士的冒险。得知真相后他并没有马上被打动，反而和辛蒂拉起了争执。后来暖暖和欧佩拉准备了改良过的「勇气花焰」。亲手碰到不再灼人的花焰时，他才承认自己不是不在乎，而是害怕再受伤，并和朋友们和解。',
      '在暖暖小镇的搭配小屋门前，小马尔克斯终于不再把画满骑士披风的速写本藏进抽屉。每当你向他请教今日的流行剪裁，他都会红着耳根却眼神坚定地为你推荐最具勇气的搭配。'
    ] },
  { id: 'giovanni', name: '乔万尼', en: 'Giovanni', where: '花愿镇 · 大许愿树广场 / 小石树田村', town: true, tags: ['神秘', '善于引导', '愿望与失望'],
    intro: '售卖「愿望翱翔纸」的搭配师，谈吐从容，很会给人指路。暖暖先后在花愿镇的大许愿树广场和小石树田村遇见过他。',
    story: [
      '在小石树田村，他向暖暖解释火冠节焚烧愿望的习俗：这里的人不只是等愿望被实现，也借焚烧愿望卸下负担、靠自己往前走。随后把参加火冠节的推荐资格给了暖暖。',
      '随着调查推进，他被揭示为「先知」，与昏迷事件背后的阴谋有关；他对愿望神、心愿精灵和单品灵抱有强烈的不信任。司本多回忆，他十五岁时成为愿望收集员，曾是个对奇想科技感兴趣的孩子，后来与另外十名搭配师一同失踪。（十五岁说的是过去，不是现在的年龄。）',
      '在这座宁静的暖暖小镇里，乔万尼只是喷泉广场南侧纸鹤摊前一位温和的折纸人。看彩纸在指尖翻折成振翅欲飞的白鹤时，他偶尔会望着水面出神——仿佛在这里，所有的执念都能化作一声轻盈的叹息。'
    ] },
  { id: 'laila', name: '莱拉', en: 'Laila', where: '花愿镇 · 大许愿树广场', town: true, tags: ['相机', '爱琢磨新道具', '捕光者'],
    intro: '在花愿镇卖拍照道具的商人，随身挂着相机。喜欢把街上拍到的有趣瞬间拿去琢磨新道具，说着说着就容易跑题。',
    story: [
      '她常在大许愿树广场一带摆摊，暖暖可以在她那里看看拍照用的道具。无论是逆光时的柔焦镜片，还是能让构图瞬间生动起来的庆祝动作，都是她走街串巷攒下的宝贝。',
      '来到暖暖小镇的东南海边支起相机摊后，莱拉最爱抓拍海浪拍打栈桥与纸鹤掠过晴空的同框画面。她说镜头不会说谎：「只有真正热爱生活的人，才会在快门按下的瞬间连裙摆都带着笑意。」'
    ] },
  { id: 'medael', name: '梅妲伊尔', en: 'Medael', where: '伊赞之地 · 2.0 起', tags: ['疗愈师', '大祭司', '姐弟'],
    intro: '帕克索尔人，曾是很有天赋的疗愈师，后来成为大祭司。梅戈希尔的姐姐，在温柔的仁心与绝望的深渊之间走过漫长长夜。',
    story: [
      '她曾认真照料病人，努力寻找缓解族人痛苦的办法。草药的苦涩与病房里的微弱灯火，构成了她青年时代全部的记忆。',
      '长期面对疾病、弟弟的病情和看不到出路的现实，她逐渐陷入绝望，又受到错误信息和他人的引导，走向了极端。她有疗愈师和大祭司两套装束，一袭素净如初雪，一袭华贵却沉重如枷锁，正好对应她人生的前后两个阶段。'
    ] },
  { id: 'meghill', name: '梅戈希尔', en: 'Meghill', where: '伊赞之地 · 埋骨地', tags: ['族长', '责任', '魂埙'],
    intro: '帕克索尔人的族长，梅妲伊尔的弟弟。年少时曾被病痛困扰，却在风雨欲来时挺身扛起了全族的未来。',
    story: [
      '埋骨地的混乱中，他组织族人撤离、照顾病患，并用苍凉温润的魂埙声帮暖暖和其他人缓解症状。那支魂埙曾是姐姐哄他入睡的信物，如今却成了他安定人心的力量。',
      '面对走向极端的姐姐，他必须在血脉相连的亲情与身为族长的责任之间做出抉择。当埙声再次在旷野响起，那是少年告别软弱、独自迎向暴风的成人礼。'
    ] },
  { id: 'angert', name: '安格芒特', en: 'Angert', where: '伊赞之地 · 埋骨地', tags: ['调查搭档', '引渡者', '旧友'],
    intro: '参与埋骨地异常事件调查的可靠搭档，会带暖暖了解当地情况。和梅戈希尔从小一起长大，见证了彼此的蜕变。',
    story: [
      '他带暖暖深入调查引渡者组织，并与梅戈希尔并肩处理危机。在阴霾笼罩的埋骨地里，他冷静的判断与对地形的熟悉，是旅途中最令人安心的后盾。',
      '他的言谈间常提及引渡者守护生死的古老职责与帕克索尔人的传统。每当谈起挚友梅戈希尔，他看似调侃的语气下总藏着一份笃定的骄傲。'
    ] },
  { id: 'verdante', name: '沃尔丹特', en: 'Verdante', where: '伊赞之地 · 2.0 起', tags: ['性感天王', '舞蹈', '森林狂欢'],
    intro: '伊赞地区的性感天王，统治着森林狂欢的舞台。在他的观念里，自由舒展的舞步与蓬勃的生命力本身就是最耀眼的华服。',
    story: [
      '暖暖可以向他发起搭配挑战。当林间的篝火与荧光植物一同亮起，动物们也会随着他的节拍聚拢，整片森林都化作他的T台。',
      '他从不按死板的教条评判衣着：「如果一条裙子不能让你在听见鼓点时痛快地转圈，那它就还缺一点丛林的灵魂。」'
    ] },
  { id: 'buzzy', name: '艾热闹', en: 'Buzzy', where: '万相境 · 2.2 起', tags: ['爱打听', '地方志', '百事通'],
    intro: '万相境里喜欢打听奇闻、收集故事、编写地方志的百事通，也兼着一部分商店和兑换的活儿。哪里有新鲜事，哪里就有他的身影。',
    story: [
      '属于典型的「地方见闻型」角色，想听当地的街头巷尾轶事找他准没错。他的柜台底下摞着好几册写得密密麻麻的见闻录，连哪家屋檐下的燕子今年孵了几只雏鸟都记在上面。',
      '在他看来，珍奇古玩固然值钱，但人们在茶余饭后交换的一段段鲜活小故事，才是让一座城池真正活过来的烟火气。'
    ] },
  { id: 'echeros', name: '伊刻罗斯', en: 'Echeros', where: '世界观人物', tags: ['轮回之神', '背景人物', '远古史诗'],
    intro: '古籍与传说中记载的轮回之神，与灵魂引渡、龙族和埋骨地的遥远历史息息相关。属于贯穿世界观的宏大背景人物。',
    story: [
      '相关历史在埋骨地主线和壁画过场中陆续交代。传说万物生灭如潮汐往复，而神明立于彼岸，聆听每一个灵魂归途时的低语。',
      '尽管世人无法在寻常街巷中与祂偶遇，但引渡者世代吟唱的祷词与古迹残碑上的铭文，仍在无声诉说着那段跨越千年的契约。'
    ] },
  { id: 'xiaweilin', name: '夏维琳', en: 'Xiaweilin', where: '伊赞之地 · 2.0 起', tags: ['伊赞之地', '异域风情', '旅途见闻'],
    intro: '活跃于伊赞之地的特色人物，2.0 版本起登场。身上带着鲜明的地域风情与独特的生活哲学。',
    story: [
      '在伊赞之地曲折的旅途中，她如同一抹明快而独特的亮色，为远道而来的旅人展现出当地人坚韧又乐观的日常切面。',
      '她常说远方的客人都带着异乡的风，若有一天机缘成熟，她也想背起行囊，去看看暖暖口中那座四季都有鲜花与甜点香气的暖暖小镇。'
    ] },
];
const meetingPlaces = {
  dada: '小镇东边 · 来访登记桌',
  nonoy: '广场西南 · 大纸鹤旁',
  marques: '搭配小屋门口',
  laila: '东南海边 · 相机摊',
  giovanni: '喷泉广场南侧 · 纸鹤摊',
};

// 查阅档案不能调用 V()。它会在换日时清账，而这里只显示本人当前的近况。
function visitorRecord(id) {
  const canon = S.live.canon;
  const today = canon.v?.day === dayKey() ? canon.v : null;
  if (id === 'dada') {
    const record = canon.dada;
    if (!record) return '来访搭配记录还没领取，可以去登记桌看看。';
    if (record.archivedAt) return '来访搭配记录已归档，可以在登记桌回看。';
    const need = [!record.outfit && '搭配', !record.activity && '活动'].filter(Boolean);
    return need.length ? `来访记录还差${need.join('、')}。` : '两份记录都写好了，带给达达归档吧。';
  }
  if (id === 'nonoy') {
    const { love, max, next } = nonoyLove.info();
    const gear = today?.gear;
    const meter = `好感 ${love}/${max}`;
    if (gear && !gear.done) return `${meter} · 零件 ${gear.got.length}/3，${gear.got.length === 3 ? '可以回去修纸鹤了' : '还有零件留在镇上'}。`;
    return next ? `${meter} · 到 ${next.need} 点可收到「${next.name}」。` : `${meter} · 礼物都已收好。`;
  }
  if (id === 'marques') {
    return today?.rebate ? '今天的推荐返礼已收好。' : '可以听听今天的推荐，再决定要不要添一件新衣。';
  }
  if (id === 'giovanni') {
    const left = Math.max(0, PAPER_MAX - (today?.paper || 0));
    return left ? `今天还能放飞 ${left} 张愿望纸，每张 ${PAPER_PRICE} 噗灵。` : '今天的愿望纸都已放飞，明天再来吧。';
  }
  const photo = S.live.photo;
  return photo?.camera ? `相机已收好 · 已收集 ${photo.poses?.length || 0} 个拍照动作。` : '还没有相机，可以先去摊位了解拍照道具。';
}

const meetingPlace = id => VISITORS[id]?.home ? '小岛西南 · 诺诺伊的家' : meetingPlaces[id];

function visitorMeeting(game, person, openRoute) {
  if (!person.town) return h('p', { class: 'arch-note soon' }, '远方见闻 · 目前不在镇上');
  const def = VISITORS[person.id] || person;
  const story = storyArcSummary(person.id, S);
  const next = story?.nextUnread || story?.nextLocked;
  const clue = next?.unlocked ? `可以观看《${next.title}》` : next?.checks.filter(c => !c.ok).map(c => `${c.label} ${c.cur}/${c.need}`).join(' · ');
  return h('div', { class: 'arch-meeting', 'data-arch-meeting': person.id },
    h('div', { class: 'arch-place' },
      h('b', { 'data-arch-place': person.id, 'aria-live': 'polite' }, meetingPlace(person.id)),
      h('button', {
        type: 'button', class: 'btn gold sm', 'data-arch-meet': person.id,
        disabled: !canMeet(game), onclick: e => openRoute(e.currentTarget, person, def),
      }, '标出位置')),
    h('p', { class: 'arch-note' }, visitorRecord(person.id)),
    clue && h('p', { class: 'arch-next' }, next?.unlocked ? clue : `下一幕 · ${clue}`));
}

const hasMet = person => !!(S.live.canon.met[person.id] || (person.id === 'dada' && S.live.canon.dada));
function archiveGroups() {
  const local = ARCHIVE.filter(x => x.town);
  return [
    { id: 'all', label: '全部', people: ARCHIVE },
    { id: 'local', label: '可拜访', people: local },
    { id: 'new', label: '待邂逅', people: local.filter(x => !hasMet(x)) },
    { id: 'met', label: '已结识', people: local.filter(hasMet) },
    { id: 'far', label: '远方见闻', people: ARCHIVE.filter(x => !x.town) },
  ];
}

export function archivePanel(game, open, opts = {}) {
  const { ui } = game;
  const backOpts = { ...opts };
  if (!backOpts.onBack && ui._pendingModalBack) {
    backOpts.onBack = ui._pendingModalBack.onBack || ui._pendingModalBack.fn;
    backOpts.backLabel = ui._pendingModalBack.backLabel || ui._pendingModalBack.label;
    ui._pendingModalBack = null;
  }
  const source = S;
  let cur = ARCHIVE.some(c => c.id === open) ? open : 'dada', m;
  let filter = opts.archiveFilter || 'all';
  const body = h('div', { class: 'arch' });
  const isCurrent = button => source === S && body.isConnected && !m?.veil?._closed && body.contains(button);
  const openRoute = (button, person, def) => {
    if (!isCurrent(button)) return;
    if (guideToPerson(game, person, def)) { audio.sfx('click'); m.close(true); }
  };
  const showSelection = focus => {
    const selected = body.querySelector(`[data-arch-id="${cur}"]`);
    if (focus) selected?.focus({ preventScroll: true });
    selected?.scrollIntoView?.({ block: 'nearest' });
  };
  const chooseGroup = (button, group) => {
    if (!isCurrent(button) || !group.people.length) return;
    audio.sfx('tab');
    filter = group.id;
    if (!group.people.some(x => x.id === cur)) cur = group.people[0].id;
    render();
    body.querySelector(`[data-arch-filter="${filter}"]`)?.focus({ preventScroll: true });
    showSelection(false);
  };
  const choose = (button, next) => {
    if (!isCurrent(button) || !next) return;
    audio.sfx('tab');
    cur = next.id;
    render();
    showSelection(true);
  };
  const render = () => {
    const c = ARCHIVE.find(x => x.id === cur);
    const groups = archiveGroups();
    const group = groups.find(g => g.id === filter && g.people.some(x => x.id === cur)) || groups[0];
    filter = group.id;
    const list = group.people;
    const prevListScroll = body.querySelector('.arch-list')?.scrollTop || 0;
    const stampText = c.town ? (hasMet(c) ? '已结识' : '待邂逅') : '远方见闻';
    body.replaceChildren(
      h('div', { class: 'arch-head' },
        h('div', { class: 'arch-head-row' },
          h('h2', {}, '人物档案'),
          h('span', { class: 'chip', role: 'status' }, `${group.label} · ${list.length} 册`),
          c.town && btn('alt sm', '访客故事', e => {
            if (!isCurrent(e.currentTarget)) return;
            m.close(true);
            ui.withBack(() => archivePanel(game, c.id, { ...backOpts, archiveFilter: filter, focusSelector: '[data-arch-story]' }), '人物档案', () => openStoryHub('visitor', c.id));
          }, { 'data-arch-story': '' }))),
      h('div', { class: 'arch-filters', role: 'group', 'aria-label': '筛选人物' }, groups.map(g =>
        h('button', { type: 'button', class: 'btn alt sm', 'data-arch-filter': g.id, 'aria-pressed': String(g.id === filter),
          disabled: !g.people.length, onclick: e => chooseGroup(e.currentTarget, g) }, g.label + ' ' + g.people.length))),
      h('div', { class: 'arch-main' },
        h('div', {
          class: 'arch-list', role: 'group', 'aria-label': '人物名录',
          onkeydown: e => {
            const idx = list.findIndex(x => x.id === cur);
            const keys = { ArrowUp: idx - 1, ArrowLeft: idx - 1, ArrowDown: idx + 1, ArrowRight: idx + 1, Home: 0, End: list.length - 1 };
            if (!Object.hasOwn(keys, e.key)) return;
            e.preventDefault();
            choose(e.target, list[(keys[e.key] + list.length) % list.length]);
          },
        }, list.map(x => h('button', {
          type: 'button', 'data-arch-id': x.id, 'aria-pressed': String(x.id === cur), tabindex: x.id === cur ? '0' : '-1',
          class: 'bento-tile' + (x.id === cur ? ' on' : '') + (x.town ? ' town' : ''),
          onclick: e => choose(e.currentTarget, x),
        }, x.town ? h('img', { src: npcIco(x.id), alt: '', class: hasMet(x) ? '' : 'dim' }) : h('i', {}, svg('star')),
        h('span', {}, h('b', {}, x.name), h('em', {}, x.town ? (hasMet(x) ? '已结识' : '待邂逅') : '远方见闻'))))),
        h('div', { class: 'arch-card' },
          h('div', { class: 'arch-top' },
            h('div', { class: 'arch-top-who' },
              c.town && h('img', { src: npcIco(c.id), alt: '' }),
              h('div', { class: 'arch-top-meta' },
                h('h3', {}, c.name, c.en && h('em', {}, c.en)),
                h('p', {}, c.where),
                h('div', { class: 'arch-tags' }, c.tags.map(t => h('span', {}, t))))),
            h('span', { class: 'arch-stamp' + (c.town ? ' town' : '') }, stampText)),
          visitorMeeting(game, c, openRoute),
          h('p', { class: 'arch-intro' }, c.intro),
          c.story.length ? h('div', { class: 'arch-story' }, h('h4', {}, '人物故事'), c.story.map(t => h('p', {}, t))) : null,
          h('small', { class: 'arch-source' }, '资料整理自玩家社区。镇上相遇的故事为同人创作。'))));
    body.querySelector('.arch-list').scrollTop = prevListScroll;
  };
  render();
  const offReplace = bus.on('stateReplaced', () => m?.close(true));
  const offLocation = bus.on('canon', () => {
    const label = body.querySelector('[data-arch-place="nonoy"]');
    if (source === S && label?.isConnected) label.textContent = meetingPlace('nonoy');
  });
  m = ui.modal(body, { cls: 'live-modal arch-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel,
    onClose: () => { offReplace(); offLocation(); } });
  showSelection(false);
  if (backOpts.focusSelector) body.querySelector(backOpts.focusSelector)?.focus();
  return m;
}

// ————— 场景道具 —————
// 折纸鹤：全部用三角面片拼成，相邻面深浅略有差别，折痕才看得出来。头朝 +x
// 折纸鹤：同一块刚体（鹤身、每只翅膀）的三角面合成一个网格，面色写进顶点；
// 所有纸鹤共用一份双面平涂材质（标 shared，单只纸鹤飞走回收时不连带释放）。
// 原先每个三角面各一个网格各一份材质，一只鹤 20 次绘制，摊位 5 只就是 100 次。
let craneMat = null;
function craneMaterial() {
  if (!craneMat) {
    craneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, flatShading: true });
    craneMat.userData.shared = true;
  }
  return craneMat;
}
function facetMesh(faces) {
  const v = [], c = [];
  for (const [pts, col] of faces) {
    for (const i of pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { v.push(...pts[i]); c.push(col.r, col.g, col.b); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, craneMaterial());
  m.castShadow = true;
  return m;
}
function craneModel(s = 1, col = '#ffffff') {
  const g = group();
  const c0 = new THREE.Color(col), c1 = c0.clone().multiplyScalar(0.93), c2 = c0.clone().multiplyScalar(0.86);
  const P = (x, y, z) => [x * s, y * s, z * s];
  const body = [];
  for (const sz of [-1, 1]) {
    const side = P(0, 0.03, sz * 0.17);
    // 身体：上面一条脊线，下面一条龙骨，两侧各鼓出一个棱
    body.push([[P(0.36, 0.12, 0), P(-0.36, 0.12, 0), side], sz > 0 ? c0 : c1]);
    body.push([[P(0.36, 0.12, 0), P(0, -0.13, 0), side], c1]);
    body.push([[P(-0.36, 0.12, 0), P(0, -0.13, 0), side], c2]);
    // 脖子：从胸前斜着向上
    body.push([[P(0.2, 0.12, sz * 0.07), P(0.36, 0.0, 0), P(0.66, 0.66, 0)], sz > 0 ? c0 : c1]);
    // 头：顶端向下折的一个小尖
    body.push([[P(0.66, 0.66, 0), P(0.58, 0.56, sz * 0.035), P(0.88, 0.5, 0)], sz > 0 ? c1 : c2]);
    // 尾：向后上方翘起
    body.push([[P(-0.2, 0.12, sz * 0.07), P(-0.36, 0.0, 0), P(-0.74, 0.74, 0)], sz > 0 ? c1 : c0]);
  }
  body.push([[P(0.2, 0.12, 0.07), P(0.2, 0.12, -0.07), P(0.66, 0.66, 0)], c0]);
  body.push([[P(-0.2, 0.12, 0.07), P(-0.2, 0.12, -0.07), P(-0.74, 0.74, 0)], c2]);
  g.add(facetMesh(body));
  // 翅膀：前后两片，中间一道折痕；绕翅根上下扇动（每只翅膀一个网格，整体转动）
  const wings = [];
  for (const sz of [-1, 1]) {
    const w = group(0, 0.1 * s, sz * 0.1 * s);
    const Q = (x, y, z) => [x * s, y * s, sz * z * s];
    w.add(facetMesh([
      [[Q(0.2, 0, 0), Q(-0.06, 0, 0), Q(0.02, 0.16, 0.98)], c0],
      [[Q(-0.06, 0, 0), Q(-0.24, 0, 0), Q(0.02, 0.16, 0.98)], c1],
      [[Q(-0.24, 0, 0), Q(-0.36, 0.05, 0.5), Q(0.02, 0.16, 0.98)], c2],
    ]));
    g.add(w); wings.push([w, sz]);
  }
  g.userData.flap = (t, amp = 0.5) => { for (const [w, sz] of wings) w.rotation.x = -sz * (0.12 + Math.sin(t) * amp); };
  g.userData.flap(0, 0);
  return g;
}
function paperStall() {
  const g = group();
  g.add(box(1.5, 0.7, 0.6, '#fff6ea', 0, 0, 0, { r: 0.07 }));
  g.add(box(1.62, 0.08, 0.72, '#2b3552', 0, 0.7, 0, { r: 0.03 }));
  for (const sx of [-1, 1]) g.add(box(0.07, 2.05, 0.07, '#d9b46a', sx * 0.72, 0.7, -0.26, { r: 0.025 }));
  g.add(cbox(1.6, 0.07, 0.07, '#d9b46a', 0, 2.73, -0.26, { r: 0.025 }));
  const hung = [];
  ['#ffffff', '#ffe9a8', '#ffc2d6', '#cfe6fb', '#ffffff'].forEach((c, i) => {
    const k = craneModel(0.3, c);
    k.position.set(-0.56 + i * 0.28, 2.42 - (i % 2) * 0.16, -0.26);
    k.rotation.y = 0.5 + i;
    g.add(cbox(0.012, 0.2 + (i % 2) * 0.16, 0.012, '#d9b46a', k.position.x, k.position.y + 0.1, -0.26, ns));
    g.add(k); hung.push(k);
  });
  for (let i = 0; i < 4; i++) g.add(cbox(0.3, 0.02, 0.3, ['#ffffff', '#ffe9a8', '#ffc2d6', '#cfe6fb'][i], -0.4 + i * 0.1, 0.79 + i * 0.02, 0.02, { r: 0.01, ry: i * 0.2 }));
  g.add(cbox(0.2, 0.2, 0.2, glow('#fff3c4', '#ffd76a', 0.5, 2), 0.46, 0.8, 0, { r: 0.06 }));
  const t = textPlane('愿望翱翔纸', { color: '#ffe9a8', height: 0.2, size: 44 });
  t.position.set(0, 0.4, 0.31);
  g.add(t);
  g.userData.dyn = hung;
  g.userData.tick = (time) => hung.forEach((k, i) => { k.rotation.y = 0.5 + i + Math.sin(time * 0.8 + i) * 0.5; k.userData.flap(time * 2 + i, 0.15); });
  mergeStatic(g, hung, { bakeColors: true });
  return g;
}
function bigCrane() {
  const g = group();
  // 诺诺伊在检修的大纸鹤：纯白，停在一副木支架上
  const c = craneModel(1.9, '#ffffff');
  const REST = 1.12;
  c.position.y = REST;
  g.add(c);
  const WOOD = '#c99d77', WOOD_D = '#a67c58';
  // 两副人字支架 + 上面的托梁
  for (const x of [-0.5, 0.5]) {
    for (const sz of [-1, 1]) g.add(cbox(0.09, 0.96, 0.09, WOOD_D, x, 0.44, sz * 0.2, { r: 0.03, rx: -sz * 0.3 }));
    g.add(cbox(0.1, 0.07, 0.5, WOOD_D, x, 0.36, 0, { r: 0.02 }));
    g.add(cbox(0.16, 0.1, 0.36, WOOD, x, 0.84, 0, { r: 0.03 }));
  }
  g.add(cbox(1.3, 0.07, 0.1, WOOD, 0, 0.82, 0, { r: 0.02 }));
  g.add(cbox(1.5, 0.05, 1.0, '#e9dcc6', 0, 0, 0, { r: 0.02, cast: false }));
  // 工具箱（打开着）、扳手、一卷纸和小油壶
  const box0 = group(1.25, 0, 0.75);
  box0.add(cbox(0.44, 0.22, 0.28, '#3d4f7a', 0, 0, 0, { r: 0.04 }));
  box0.add(cbox(0.44, 0.05, 0.28, '#2c3a5c', 0, 0.3, -0.16, { r: 0.02, rx: -1.1 }));
  box0.add(cbox(0.1, 0.05, 0.03, '#ffd76a', 0, 0.12, 0.145, { r: 0.012 }));
  for (const [x, col] of [[-0.12, '#cfd6e0'], [0, '#ffd76a'], [0.12, '#cfd6e0']]) box0.add(cbox(0.04, 0.16, 0.04, col, x, 0.18, 0, { r: 0.015, rz: x * 2 }));
  box0.rotation.y = -0.4;
  g.add(box0);
  const wr = group(0.7, 0.03, 0.95);
  wr.add(cbox(0.3, 0.035, 0.05, '#cfd6e0', 0, 0, 0, { r: 0.015 }));
  wr.add(cbox(0.1, 0.035, 0.11, '#cfd6e0', 0.18, 0, 0, { r: 0.02 }));
  wr.rotation.y = 0.7;
  g.add(wr);
  g.add(cyl(0.07, 0.07, 0.5, '#ffffff', -1.2, 0.07, 0.7, { seg: 10, rx: Math.PI / 2 }));
  g.add(cyl(0.075, 0.075, 0.1, '#ffd76a', -1.2, 0.075, 0.7, { seg: 10, rx: Math.PI / 2 }));
  g.add(cyl(0.08, 0.1, 0.16, '#8a8f9c', -0.95, 0, 0.95, { seg: 10 }));
  g.add(cbox(0.02, 0.12, 0.02, '#8a8f9c', -0.9, 0.16, 0.95, { rz: -0.6 }));
  g.userData.dyn = [c];
  g.userData.bird = c;
  g.userData.fly = 0;
  g.userData.tick = (time, dt = 0.016) => {
    if (g.userData.riding) return;
    const f = g.userData.fly;
    if (f > 0) {
      g.userData.fly = Math.max(0, f - dt);
      const k = 1 - g.userData.fly / 6, up = Math.sin(Math.min(1, k * 1.2) * Math.PI);
      c.position.set(Math.sin(k * Math.PI * 2) * 2.4 * up, REST + up * 3.4, Math.sin(k * Math.PI * 4) * 1.2 * up);
      c.rotation.y = k * Math.PI * 2; c.rotation.z = Math.sin(k * Math.PI * 2) * 0.15 * up; c.userData.flap(time * 8, 0.55);
    } else { c.position.set(0, REST + Math.sin(time * 1.5) * 0.02, 0); c.rotation.set(0, 0, 0); c.userData.flap(time * 1.2, 0.05); }
  };
  mergeStatic(g, [c], { bakeColors: true });
  return g;
}
function gearModel() {
  const g = group();
  const m = mat('#d9b46a', { rough: 0.3, metal: 0.6, emissive: '#ffd76a', ei: 0.35 });
  const w = group(0, 0.5, 0);
  w.add(cyl(0.24, 0.24, 0.1, m, 0, -0.05, 0, { seg: 12, rx: Math.PI / 2 }));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; w.add(cbox(0.1, 0.1, 0.1, m, Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0, { r: 0.02, rz: a })); }
  w.add(cyl(0.08, 0.08, 0.12, '#fff6dc', 0, -0.06, 0, { seg: 8, rx: Math.PI / 2 }));
  mergeStatic(w, [], { bakeColors: true });
  g.add(w);
  g.userData.tick = (time) => { w.rotation.z = time * 1.5; w.position.y = 0.5 + Math.sin(time * 2.4) * 0.08; };
  return g;
}

// ————— 安装 —————
let ready = false;
export const visitors = {
  tasks(game) {
    const v = V(), out = [];
    if (v.gear && !v.gear.done) {
      const n = v.gear.got.length, full = n >= 3, N = VISITORS.nonoy;
      const left = v.gear.spots.find((_, i) => !v.gear.got.includes(i));
      out.push({ key: 'nonoy', group: '来访记录', tag: N.name, color: N.color, text: full ? '零件找齐了，拿回去给诺诺伊' : '帮诺诺伊找回散落在小镇里的 3 个零件', cur: n, need: 3, coins: GEAR_REWARD, ready: full,
        loc: () => (full ? { x: N.x, z: N.z + 1.2, zone: N.zone, where: N.name } : { x: left[0], z: left[1], where: '零件' }), open: () => nonoyPanel(game), openLabel: '详情' });
    }
    return out;
  },
};

export function stand(game, def, look, ry, label) {
  const town = game.town;
  const ch = new Character(look);
  ch.root.position.set(def.x, 0, def.z);
  ch.root.rotation.y = ry;
  town.scene.add(ch.root);
  const collider = town.addCircle(def.x, def.z, 0.45, 'live');
  let wave = 0;
  town.ticks.push((time, dt = 0.016) => {
    if (town.zone !== (def.zone || 'town')) return;
    ch.update(dt);
    const dx = town.pos.x - def.x, dz = town.pos.z - def.z, d = Math.hypot(dx, dz);
    let diff = (d < 6 ? Math.atan2(dx, dz) : ry) - ch.root.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    ch.root.rotation.y += diff * Math.min(1, dt * 5);
    if (d < 3.6 && wave <= 0) { ch.setPose('cheer'); ch.emote?.('note'); ch.expression?.('smile', 1.5); wave = 10; setTimeout(() => ch.setPose('idle'), 800); }
    wave -= dt;
  });
  const it = { id: def.id, x: def.x, z: def.z + 0.9, r: 2.2, prio: 0.2, label, sub: def.job, act: () => { met(def.id); def.open(game); } };
  town.inter.push(it);
  ch.userData = { it, collider };
  return ch;
}
export const near = (game, def) => game.town.zone === (def.zone || 'town') && Math.hypot(game.town.pos.x - def.x, game.town.pos.z - def.z) < 6;
export const head = (def) => h('div', { class: 'reqhead bento-stat-bar', style: { '--c': def.color } }, h('img', { class: 'ava', src: npcIco(def.id), alt: '' }),
  h('div', {}, h('h2', {}, def.name), h('p', {}, def.job), h('em', { class: 'cn-tag' }, '同人原创 · 非官方小镇日常')));
export const btn = (cls, label, fn, extra = {}) => h('button', { type: 'button', class: 'btn ' + cls, ...extra, onclick: (e) => { audio.init(); audio.sfx('click'); fn(e); } }, label);
export const price = (n) => h('span', { class: 'price' }, h('img', { src: coinIco(), alt: '' }), n);
export const archBtn = (game, id, m, backOpts = {}) => [
  btn('alt sm', '人物档案', () => { m().close(true); game.ui.withBack(() => VISITORS[id]?.open?.(game, { ...backOpts, focusSelector: '[data-visitor-arch]' }), VISITORS[id]?.name || '来访', () => archivePanel(game, id)); }, { 'data-visitor-arch': '' }),
  btn((storyArcSummary(id, S)?.hasUnread ? 'gold' : 'alt') + ' sm', `🎬 专属剧情 (${storyArcSummary(id, S)?.readCount || 0}/3)`, () => {
    m().close(true);
    game.ui.withBack(() => VISITORS[id]?.open?.(game, { ...backOpts, focusSelector: '[data-visitor-story]' }), VISITORS[id]?.name || '来访', () => {
      const sum = storyArcSummary(id, S);
      if (sum?.nextUnread) openStoryScene(id, sum.nextUnread.chIdx);
      else openStoryHub('visitor', id);
    });
  }, { 'data-visitor-story': '' }),
];
const navVisitorRow = (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (e.target?.closest?.('input, textarea, select')) return;
  const row = e.target?.closest?.('.cn-acts, .cn-act, .row');
  if (!row) return;
  const btns = [...row.querySelectorAll('button:not(:disabled)')];
  const idx = btns.indexOf(e.target?.closest?.('button'));
  if (idx < 0 || btns.length < 2) return;
  e.preventDefault();
  audio.sfx('tab');
  btns[(idx + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length]?.focus({ preventScroll: true });
};
const holidaySay=id=>{const line=festivalDialogue(id);return h('p',{class:'say festival-dialogue bento-row-card','data-festival-speaker':id,hidden:!line},line?'「'+line+'」':'');};

// —— 乔万尼：愿望翱翔纸 ——
const WISHES = [['顺顺利利', '「那就祝你今天的每一步，都落在实处。」'], ['有所收获', '「愿望写下的那一刻，手已经伸出去了。剩下的，交给你自己。」'], ['遇见好事', '「好事不一定循着愿望来，但出门的人总比等着的人先遇到。」']];
const GIO_HELLO = ['你好，暖暖。要来一张愿望翱翔纸吗？写上心愿，折成纸鹤，让它替你飞一程。', '又见面了。今天的风不错，纸鹤能飞得很远。', '愿望这东西，有人等它实现，也有人写下来只是为了记住自己想去哪儿。两种我都卖。'];
const GIO_NIGHT = '夜里放飞的纸鹤，没人看得见它落在哪。——这样也好，对吧？';
function giovanniPanel(game, opts = {}) {
  const ui = game.ui, town = game.town, G = VISITORS.giovanni;
  const backOpts = (!opts.onBack && ui._pendingModalBack) ? { ...ui._pendingModalBack, ...opts } : { ...opts };
  if (ui._pendingModalBack) ui._pendingModalBack = null;
  let m, say = S.clock >= 0.75 && S.clock < 0.95 ? GIO_NIGHT : GIO_HELLO[gameDayNo() % GIO_HELLO.length];
  const panelSave = S;
  const gio = vaultPart('giovanni', { keepsakes: [], lastWish: null, lastReply: null });
  let gioColor = 'white', gioPending = null, gioFold = 0;
  const context = wishContextFor(gameDayNo(), !!festivalDialogue(G.id));
  const body = h('div', { class: 'cn', onkeydown: navVisitorRow });
  const render = () => {
    const v = V(), left = PAPER_MAX - v.paper;
    const prevScroll = body.scrollTop || 0;
    body.replaceChildren(head(G), h('p', { class: 'say bento-row-card' }, `「${say}」`),holidaySay(G.id),
      h('div', { class: 'cn-block bento-row-card' }, h('h4', {}, '写一个心愿', h('em', { class: left ? '' : 'no' }, left ? `今天还能写 ${left} 张` : '今天写完了')),
        h('p', {}, '挑一句写在纸上，选一种颜色，折成纸鹤放飞。放飞的心愿也算进许愿次数。'),
        h('p', { class: 'cn-context bento-stat-bar' }, `今日心愿方向「${context.name}」：${context.line}。${WISH_RITUAL_TEXT}`),
        h('div', { class: 'cn-acts cn-colors', role: 'group', 'aria-label': '选择纸鹤颜色' }, CRANE_COLORS.map(item => h('button', { type: 'button', 'data-gio-color': item.id, class: 'cn-color bento-tile' + (item.id === gioColor ? ' on' : ''), 'aria-pressed': String(item.id === gioColor), onclick: () => { audio.sfx('tab'); gioColor = item.id; render(); body.querySelector?.(`[data-gio-color="${item.id}"]`)?.focus?.({ preventScroll: true }); } }, h('i', { style: { background: item.color } }), item.name))),
        h('div', { class: 'cn-acts' }, WISHES.map(([w, line]) => h('button', { type: 'button', 'data-gio-wish': w, class: 'cn-opt has bento-tile' + (gioPending === w ? ' on' : ''), 'aria-pressed': String(gioPending === w), disabled: !left, onclick: () => {
          if (S !== panelSave) { m.close(); ui.toast('存档已更新，请重新打开愿望摊'); return; }
          if (!near(game, G)) { ui.toast('走到乔万尼的摊子前再买吧'); return; }
          // 先选颜色再折纸：同一张纸点够三步才扣钱放飞，折纸动作也成了这个过程的一部分。
          if (gioPending !== w || gioFold < FOLD_STEPS.length) {
            gioPending = w; gioFold = Math.min(FOLD_STEPS.length, gioFold + 1);
            audio.sfx('paper'); render(); body.querySelector?.(`[data-gio-wish="${w}"]`)?.focus?.({ preventScroll: true }); return;
          }
          if (!spend(PAPER_PRICE)) return;
          v.paper++; save(); stat('wishes'); stat('papers');
          audio.sfx('equip');
          // 纸鹤从摊子上飞起来，绕一小圈飞远
          const k = craneModel(0.45, craneColorOf(gioColor).color);
          town.scene.add(k);
          let t = 0;
          const fly = (time, dt = 0.016) => { t += dt; const u = t / 3.2; k.position.set(G.x + Math.sin(u * 5) * (1 + u * 3), 1.6 + u * 7, G.z + 0.6 + Math.cos(u * 5) * (1 + u * 3) - u * 4); k.rotation.y = u * 5 + 1.6; k.userData.flap(t * 14, 0.6); if (u >= 1) { town.scene.remove(k); disposeSceneResources(k); town.ticks = town.ticks.filter((f) => f !== fly); } };
          town.ticks.push(fly);
          fx.sparkle(town.scene, new THREE.Vector3(G.x, 1.8, G.z + 0.6), 10, ['#ffe9a8', '#ffffff', '#cfe6fb']);
          const reply = wishReplyFor(gameDayNo(), S.live.canon.met);
          gio.lastWish = wishKeepsake(w, gioColor, gameDayNo(), line.slice(1, -1));
          gio.lastReply = { ...reply, day: gameDayNo() };
          gio.keepsakes = pushKeepsake(gio.keepsakes, { ...gio.lastWish, reply: reply.from });
          gioPending = null; gioFold = 0;
          say = line.slice(1, -1);
          // 偶尔，风会带回一点回礼；入账与扣款同步完成，防止中途离开丢奖或切档串档
          const source = S;
          if (Math.random() < 0.25) { const n = pick([30, 40, 60]); addCoins(n, 'fun'); setTimeout(() => { if (S !== source) return; ui.toast(`纸鹤飞回来了一趟，带着 ${n} 噗灵`, { icon: coinIco(), kind: 'live-reward' }); audio.sfx('success'); }, 2600); }
          flushSave();
          render();
          (body.querySelector?.(`[data-gio-wish="${w}"]:not(:disabled)`) || body.querySelector?.('[data-gio-color].on, .cn-act button'))?.focus?.({ preventScroll: true });
        } }, h('b', {}, gioPending === w ? (gioFold >= FOLD_STEPS.length ? `交给风 · ${w}` : `继续折 · ${w}`) : `愿今天${w}`), price(PAPER_PRICE)))),
        gioPending ? h('p', { class: 'cn-fold' }, `折纸：${FOLD_STEPS.slice(0, gioFold).join(' → ') || '还没开始'}${gioFold >= FOLD_STEPS.length ? ' · 已经折好了，再点一次交给风' : ' · 再点同一张继续折'}`) : null,
        h('p', { class: 'fine' }, giovanniMood(gio.lastWish)),
        Array.isArray(gio.keepsakes) && gio.keepsakes.length ? h('div', { class: 'cn-keeps bento-row-card' }, h('h4', {}, '摊边的纸签', h('em', {}, `${gio.keepsakes.length} 张`)), ...gio.keepsakes.slice(-3).map(item => h('p', {}, `「${item.wish}」 · ${craneColorOf(item.color).name}${item.day ? ' · 第 ' + item.day + ' 天' : ''}`))) : h('p', { class: 'fine' }, '折好的纸鹤可以选一张留在摊边：只收藏你主动留下的几张。'),
        gio.lastReply ? h('p', { class: 'cn-reply bento-row-card' }, (WISH_REPLIES.find(r => r.from === gio.lastReply.from) || WISH_REPLIES[0]).line) : null),
      h('div', { class: 'row cn-act' }, archBtn(game, 'giovanni', () => m, backOpts), btn('alt sm', '下次再来', () => m.close())));
    body.scrollTop = prevScroll;
  };
  render();
  m = ui.modal(body, {
    ribbon: '来访',
    cls: 'live-modal',
    onBack: backOpts.onBack,
    backLabel: backOpts.backLabel,
    onEscape: () => {
      if (!gioPending) return false;
      const prevWish = gioPending;
      gioPending = null;
      gioFold = 0;
      audio.sfx('click');
      render();
      body.querySelector?.(`[data-gio-wish="${prevWish}"]`)?.focus?.({ preventScroll: true });
      return true;
    },
  });
  if (backOpts.focusSelector) body.querySelector?.(backOpts.focusSelector)?.focus?.({ preventScroll: true });
  return m;
}

// —— 和诺诺伊的亲密度：按现实日期，每天第一次聊天 +1；到了天数就送一件她家里的东西 ——
export const LOVE_MAX = 15;
export const LOVE_GIFTS = [[2, 'n_lamp'], [4, 'n_crane'], [6, 'n_mobile'], [8, 'n_momo'], [10, 'n_shelf'], [12, 'n_bean'], [14, 'n_screen'], [15, 'n_bench']];
const realDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const CHATS = [
  '今天把大纸鹤的翅膀轴重新上了油，扇起来一点声音都没有。你下次来听听看。',
  '妈妈说我修东西的时候眉头皱得像打了结的线。……有那么明显吗？',
  '大许愿树上的愿望瓶，我每天路过都会数一遍。少了会担心，多了又会想是谁挂的。',
  '我以前总怕自己做不好。现在觉得，做不好的地方，修一修就是了，东西和人都一样。',
  '这只纸鹤玩偶是我自己缝的，针脚有点歪。你可别笑。',
  '仓库里的梦境瓶要按颜色分架子放，我花了三天才记住顺序。',
  '暖暖，你走过那么多地方，会不会想家？……我只是随便问问。',
  '昨晚修到很晚，抬头的时候窗外全是星星。那种时候会觉得，慢一点也没关系。',
  '妈妈煮了汤，让我给你留一碗。她说帮过我的人，都要好好谢谢。',
  '我在想，等大纸鹤完全修好了，第一趟就载你去看海。',
];
export const nonoyLove = {
  info() {
    const n = S.live.nonoy, next = LOVE_GIFTS.find(([need, id]) => !n.got.includes(id));
    return { love: n.love, max: LOVE_MAX, today: n.last === realDay(), next: next ? { need: next[0], id: next[1], name: DECO[next[1]].name } : null, got: n.got.slice() };
  },
  chat() {
    const n = S.live.nonoy, day = realDay();
    if (n.last === day) return null;
    n.last = day;
    n.love = Math.min(LOVE_MAX, n.love + 1);
    const gifts = [];
    for (const [need, id] of LOVE_GIFTS) if (n.love >= need && !n.got.includes(id)) { n.got.push(id); S.decor[id] = (S.decor[id] || 0) + 1; gifts.push(id); }
    if (gifts.length) bus.emit('decorChanged');
    stat('nonoy_chats');
    save();
    return { love: n.love, gifts, line: CHATS[(n.love - 1) % CHATS.length] };
  },
};

// —— 诺诺伊：找零件，修大纸鹤 ——
let craneObj = null, gearObjs = [];
function syncGears(game) {
  const town = game.town, v = V();
  for (const o of gearObjs) { town.scene.remove(o); disposeSceneResources(o); town.ticks = town.ticks.filter((f) => f !== o.userData.tick); }
  gearObjs = [];
  town.inter = town.inter.filter((i) => !String(i.id).startsWith('gear'));
  if (!v.gear || v.gear.done) return;
  v.gear.spots.forEach(([x, z], i) => {
    if (v.gear.got.includes(i)) return;
    const o = gearModel();
    o.position.set(x, 0, z);
    town.scene.add(o); town.ticks.push(o.userData.tick); gearObjs.push(o);
    town.inter.push({ id: 'gear' + i, x, z, r: 1.6, prio: 0.3, label: '闪闪发亮的零件 · 捡起来', act: () => {
      const g = V().gear;
      if (!g || g.got.includes(i)) return;
      g.got.push(i); save();
      town.act('work', 0.5); audio.sfx('harvest');
      fx.sparkle(town.scene, new THREE.Vector3(x, 0.8, z), 8, ['#ffd76a', '#ffffff']);
      game.ui.toast(g.got.length >= 3 ? '零件找齐了，拿回去给诺诺伊吧' : `捡到一个零件（${g.got.length}/3）`);
      bus.emit('canon'); syncGears(game);
    } });
  });
}
function nonoyPanel(game, opts = {}) {
  const ui = game.ui, N = VISITORS.nonoy;
  const backOpts = (!opts.onBack && ui._pendingModalBack) ? { ...ui._pendingModalBack, ...opts } : { ...opts };
  if (ui._pendingModalBack) ui._pendingModalBack = null;
  let m, say = null;
  const body = h('div', { class: 'cn', onkeydown: navVisitorRow });
  const render = () => {
    const v = V(), g = v.gear, n = g ? g.got.length : 0;
    const line = say || (N.home ? (g && !g.done && n >= 3 ? '零件都找到了？太好了，明天一早我就装回去。先给我吧。' : '欢迎来我家，暖暖。地方不大，随便坐。屏风后面是我的小工作间，别嫌乱。') : !g ? '暖暖！你来得正好。我在给大纸鹤做检修，刚才手一滑，有三个零件滚到小镇里去了……你能帮我找找吗？'
      : g.done ? '今天的检修做完啦，它飞得很稳。谢谢你，暖暖。大许愿树上的愿望瓶，今天看起来也特别亮呢。'
      : n >= 3 ? '都找到了？太好了！给我吧，我这就装回去。' : `还差 ${3 - n} 个。它们会发光，应该不难认。不着急，慢慢找。`);
    const kids = [
      head(N),
      h('p', { class: 'say bento-row-card' }, `「${line}」`),
      holidaySay(N.id),
    ];
    if (!N.home) kids.push(h('div', { class: 'row cn-act cn-entry-bar bento-row-card' },
      h('span', { class: 'cn-entry-label' }, '🕊️ 广场大纸鹤 · 航线体验'),
      btn('alt sm', '乘坐大纸鹤 · 环镇一周', () => { m.close(true); const opened = ui.withBack(() => nonoyPanel(game, { ...backOpts, focusSelector: '[data-nonoy-crane]' }), '诺诺伊', () => game.town.craneRide?.panel()); if (!opened) { ui.toast('再往大纸鹤那边走两步就能登上去了'); nonoyPanel(game, backOpts); } }, { 'data-nonoy-crane': '' })));
    if (ui.companionPanel || ui.nonoySlicesPanel) {
      kids.push(h('div', { class: 'row cn-act cn-entry-bar bento-row-card' },
        h('span', { class: 'cn-entry-label' }, '🏠 诺诺依之家 · 日常与回忆磁贴'),
        h('div', { class: 'row cn-entry-btns' },
          ui.companionPanel && btn('alt sm', '📷 共同日常与回忆', () => { m.close(true); ui.withBack(() => nonoyPanel(game, { ...backOpts, focusSelector: '[data-nonoy-companion]' }), '诺诺伊', () => ui.companionPanel()); }, { 'data-nonoy-companion': '' }),
          ui.nonoySlicesPanel && btn('gold sm', '✨ 诺诺伊的日常', () => { m.close(true); ui.withBack(() => nonoyPanel(game, { ...backOpts, focusSelector: '[data-nonoy-slices]' }), '诺诺伊', () => ui.nonoySlicesPanel()); }, { 'data-nonoy-slices': '' }))));
    }
    const lv = nonoyLove.info();
    kids.push(h('div', { class: 'cn-block love bento-row-card' + (lv.today ? ' ok' : '') },
      h('h4', {}, '♥ 亲密度与家居回礼', h('em', {}, `${lv.love}/${lv.max}`)),
      h('div', { class: 'love-bar' }, Array.from({ length: lv.max }, (_, i) => h('i', { class: (i < lv.love ? 'on' : '') + (LOVE_GIFTS.some(([need]) => need === i + 1) ? ' gift' : '') }))),
      h('div', { class: 'love-row' },
        lv.next ? h('span', { class: 'love-next' }, h('img', { src: decorIcon(lv.next.id), alt: '' }), h('span', {}, `下一件礼物「${lv.next.name}」`, h('br'), lv.next.need > lv.love ? `再聊 ${lv.next.need - lv.love} 天` : '今天就能拿到')) : h('span', { class: 'love-next' }, '她家里的宝贝都送给你了'),
        lv.today ? h('span', { class: 'rw' }, '今天聊过了，明天再来') : btn('gold sm', '聊聊天', () => {
          if (!near(game, N)) { ui.toast('走到诺诺伊身边再聊吧'); return; }
          const r = nonoyLove.chat();
          if (!r) return;
          audio.sfx('quest'); say = r.line;
          fx.hearts(game.town.scene, new THREE.Vector3(N.x, 2.2, N.z), 4);
          for (const id of r.gifts) ui.toast(`诺诺伊送了你「${DECO[id].name}」，已放进装修仓库`, { icon: decorIcon(id), kind: 'live-reward', life: 4200 });
          render();
        }))));
    const gearVault = vaultPart('gear', { style: 'observe', fitted: 0, sticker: null, sketch: null, returns: 0 });
    const nextPart = g && !g.done ? GEAR_PARTS[Math.min(n, 2)] : null;
    if (!g) kids.push(h('div', { class: 'cn-steps bento-row-card' }, h('div', {}, h('i', {}, '1'), h('span', {}, '在小镇里找回 3 个发光的零件')), h('div', {}, h('i', {}, '2'), h('span', {}, '拿回来交给诺诺伊，看大纸鹤试飞'), price(GEAR_REWARD))),
      h('div', { class: 'cn-block bento-row-card' }, h('h4', {}, '⚙️ 这次要修的三个零件'), ...GEAR_PARTS.map(part => h('p', { class: 'cn-part bento-tile' }, h('b', {}, part.name), h('span', {}, part.functionText)))),
      h('p', { class: 'fine' }, '找的时候可以自己蹲下来看痕迹，也可以问路过的居民；两种都算数。'),
      h('div', { class: 'row cn-act' }, archBtn(game, 'nonoy', () => m, backOpts), btn('gold', '好，我去找', () => {
        if (!near(game, N)) { ui.toast('走到诺诺伊身边再说吧'); return; }
        const pool = GEAR_SPOTS.filter(([x, z]) => !game.town.blocked(x, z, 0.3)).sort(() => Math.random() - 0.5).slice(0, 3);
        v.gear = { spots: pool, got: [], done: false }; save();
        gearVault.fitted = 0;
        audio.sfx('quest'); ui.toast('接下了「大纸鹤的零件」'); bus.emit('canon'); syncGears(game); render();
        body.querySelector?.('[data-gear-style].on, .cn-act button')?.focus?.({ preventScroll: true });
      })));
    else if (!g.done) {
      const fitted = Math.min(3, Math.max(0, Math.trunc(Number(gearVault.fitted) || 0)));
      const ready = n >= 3 && fitted >= 3;
      const hintRow = h('div', { class: 'cn-acts cn-gear-hints' }, GEAR_SEARCH_STYLES.map(style => h('button', { type: 'button', 'data-gear-style': style.id, class: 'cn-opt bento-tile' + (gearVault.style === style.id ? ' on' : ''), 'aria-pressed': String(gearVault.style === style.id), onclick: () => { gearVault.style = style.id; say = gearSearchHint(n, style.id); audio.sfx('tab'); save(); render(); body.querySelector?.(`[data-gear-style="${style.id}"]`)?.focus?.({ preventScroll: true }); } }, h('b', {}, style.name), h('span', {}, style.hint))));
      const partRows = GEAR_PARTS.map((part, i) => h('p', { class: 'cn-part bento-tile' + (g.got.includes(i) ? ' ok' : '') }, h('b', {}, (g.got.includes(i) ? '✓ ' : '') + part.name), h('span', {}, part.functionText)));
      const fitSlots = [0, 1, 2].map(slot => h('button', { type: 'button', 'data-gear-slot': String(slot), class: 'cn-opt bento-tile' + (slot < fitted ? ' has' : ''), 'aria-pressed': String(slot < fitted), disabled: slot < fitted, onclick: () => {
        if (slot !== fitted) { audio.sfx('tab'); say = '位置差一点，再试着对上相邻的槽；不会弄坏零件。'; render(); body.querySelector?.(`[data-gear-slot="${slot}"]`)?.focus?.({ preventScroll: true }); return; }
        gearVault.fitted = fitted + 1; save(); audio.sfx('equip');
        say = `${GEAR_PARTS[slot].name}对上了，${GEAR_PARTS[slot].functionText}。`;
        render();
        (body.querySelector?.(`[data-gear-slot="${slot + 1}"]:not(:disabled)`) || body.querySelector?.('.cn-act .btn.gold, .cn-act button'))?.focus?.({ preventScroll: true });
      } }, h('b', {}, slot < fitted ? '已装' : `槽${slot + 1}`), h('span', {}, GEAR_PARTS[slot].name)));
      const fitBlock = n >= 3 ? h('div', { class: 'cn-fit bento-row-card' }, h('p', {}, fitted >= 3 ? '三个零件都装上了。' : `一次宽容的配件对位：把零件按顺序放进槽位（已放 ${fitted}/3）。`), h('div', { class: 'cn-acts' }, fitSlots)) : null;
      kids.push(h('div', { class: 'cn-block bento-row-card' + (ready ? ' ok' : '') }, h('h4', {}, '⚙️ 零件检修台', h('em', { class: n >= 3 ? '' : 'no' }, `${n}/3`)), h('p', {}, '任务清单里点「追踪」，画面上会指向下一个零件。'), hintRow, ...partRows, fitBlock,
        h('div', { class: 'row cn-act' }, archBtn(game, 'nonoy', () => m, backOpts), ready ? btn('gold', '把零件交给她', (e) => {
          if (!near(game, N)) { ui.toast('走到诺诺伊身边再交给她吧'); return; }
          if (g.done) return;
          g.done = true; addCoins(GEAR_REWARD, 'live'); stat('crane_fixed'); save();
          gearVault.sketch = gearSketch(g.got, gameDayNo()); gearVault.returns = 0;
          const b = e.currentTarget.getBoundingClientRect();
          audio.sfx('fanfare'); ui.flyCoins(b.left + b.width / 2, b.top, 8);
          if (craneObj) craneObj.userData.fly = 6;
          say = '装好了！你看——它飞起来了！……嗯，这次我没有分心。';
          bus.emit('canon'); syncGears(game); render();
          setTimeout(() => m.close(true), 2200);
        }) : btn('alt sm', n < 3 ? '还有零件没找到' : `先对位（${fitted}/3）`, () => { say = n < 3 ? gearReturnLine(g.got) : '把三个零件对进槽位，装稳了我再交给它。'; render(); }))));
    } else kids.push(
      h('div', { class: 'cn-block ok bento-row-card' }, h('h4', {}, '✨ 修理完成', h('em', {}, '可以试飞了')),
        h('p', {}, '三件零件各司其职：' + GEAR_PARTS.map(part => part.name + '让' + part.functionText).join('；') + '。'),
        gearVault.sketch ? h('p', { class: 'cn-sketch' }, `零件草图 · 第 ${gearVault.sketch.day} 天留：${gearVault.sketch.parts.join('、')}（${GEAR_REPAIR_STAGES[gearVault.sketch.stage] || '装好了'}）`) : null),
      h('div', { class: 'cn-block bento-row-card' }, h('h4', {}, '🏷️ 给试飞贴一张贴纸'), h('div', { class: 'cn-acts' }, GEAR_STICKERS.map(sticker => h('button', { type: 'button', 'data-gear-sticker': sticker.id, class: 'cn-opt bento-tile' + (gearVault.sticker === sticker.id ? ' on' : ''), 'aria-pressed': String(gearVault.sticker === sticker.id), onclick: () => { gearVault.sticker = sticker.id; say = gearStickerOf(sticker.id).line; audio.sfx('tab'); save(); render(); body.querySelector?.(`[data-gear-sticker="${sticker.id}"]`)?.focus?.({ preventScroll: true }); } }, h('b', {}, sticker.name), h('span', {}, sticker.line)))),
        gearVault.sticker ? h('p', { class: 'cn-reply bento-row-card' }, gearStickerOf(gearVault.sticker).line) : null),
      h('div', { class: 'row cn-act' }, archBtn(game, 'nonoy', () => m, backOpts), btn('alt sm', '再看一次试飞', () => { if (craneObj) craneObj.userData.fly = 6; m.close(true); }),
        btn('alt sm', '再聊一枚零件', () => { gearVault.returns = Math.min(9, (Number(gearVault.returns) || 0) + 1); const lines = ['那次修好以后，我才敢让它载人。你坐上去的时候，我比它还紧张。', '每次检修完我都会多擦一遍翅膀轴。不是不放心，是想让它飞得轻一点。', '等下回你再来，我想试着给尾羽换个颜色。你说浅蓝会不会太显眼？']; say = lines[(gearVault.returns - 1) % lines.length] + '（只聊天，不再重复发奖励）'; save(); render(); })));

    const prevScroll = body.scrollTop || 0;
    const prevFocusIdx = body.contains?.(globalThis.document?.activeElement) ? [...body.querySelectorAll('button:not(:disabled), input')].indexOf(globalThis.document.activeElement) : -1;
    body.replaceChildren(...kids);
    body.scrollTop = prevScroll;
    if (prevFocusIdx >= 0 && (!globalThis.document?.activeElement || globalThis.document.activeElement === globalThis.document?.body)) {
      const focusables = [...body.querySelectorAll('button:not(:disabled), input')];
      focusables[Math.min(prevFocusIdx, focusables.length - 1)]?.focus?.({ preventScroll: true });
    }
  };
  render();
  m = ui.modal(body, { ribbon: '来访', cls: 'live-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel });
  if (backOpts.focusSelector) body.querySelector?.(backOpts.focusSelector)?.focus?.({ preventScroll: true });
  return m;
}

// —— 小马尔克斯：今日推荐 ——
function recommend() {
  const pool = CLOTHES.filter((c) => c.price > 0 && !c.only && !S.owned.includes(c.id));
  if (!pool.length) return null;
  return pool[(gameDayNo() * 13 + 5) % pool.length];
}
let recToday = null;
function marquesPanel(game, opts = {}) {
  const ui = game.ui, M = VISITORS.marques;
  const backOpts = (!opts.onBack && ui._pendingModalBack) ? { ...ui._pendingModalBack, ...opts } : { ...opts };
  if (ui._pendingModalBack) ui._pendingModalBack = null;
  let m, say = null;
  const vault = vaultPart('marques', { pref: 'color', direction: null, memory: {}, archive: [], name: '' });
  const v = V(), rec = recommend();
  if (rec && !v.rebate) recToday = { day: v.day, id: rec.id };
  const back = rec ? Math.round(rec.price * 0.1) : 0;
  const occasion = recoOccasionFor(gameDayNo());
  const ownFit = ['hair', 'hat', 'dress', 'shoes', 'acc', 'back'].map(slot => S.outfit[slot]).filter(Boolean);
  const body = h('div', { class: 'cn', onkeydown: navVisitorRow });
  const render = () => {
    const line = say || (v.rebate ? '谢谢惠顾！这件很衬你。……啊，我不是在说客套话。' : rec ? '欢迎光临，暖暖！我来搭配小屋帮几天忙。今天的推荐和你要去的场合有关，我把理由一起说清楚。' : '店里的款式你都有了……真厉害。我、我得赶紧再画点新的。');
    const recPieces = { hat: S.outfit.hat, dress: S.outfit.dress, shoes: S.outfit.shoes };
    if (rec) {
      for (const c of CLOTHES) if (c.set === rec.set && ['hat', 'dress', 'shoes', 'acc', 'back', 'hair'].includes(c.cat)) recPieces[c.cat] = c.id;
      if (['hat', 'dress', 'shoes'].includes(rec.cat)) recPieces[rec.cat] = rec.id;
    }
    const missing = missingPieceNote(recPieces, S.owned);
    const directions = twoDirectionsFor(null, { color: vault.pref === 'color', comfort: vault.pref === 'comfort' });
    const rebateToday = (visitorVault().marquesRebates || {})[v.day] || 0;
    const kids = [head(M), h('p', { class: 'say bento-row-card' }, `「${line}」`), holidaySay(M.id)];
    kids.push(h('div', { class: 'cn-block bento-row-card' },
      h('h4', {}, '今天的推荐', rec ? h('em', {}, v.rebate ? '已返还' : '买下返一成') : h('em', { class: 'no' }, '暂无新货')),
      h('p', { class: 'cn-context bento-stat-bar' }, `推荐场合「${occasion.name}」：${occasion.line}`),
      h('div', { class: 'cn-acts cn-prefs', role: 'group', 'aria-label': '告诉小马尔克斯你更在意什么' }, RECO_PREFS.map(pref => h('button', { type: 'button', 'data-marques-pref': pref.id, class: 'cn-opt bento-tile' + (vault.pref === pref.id ? ' on' : ''), 'aria-pressed': String(vault.pref === pref.id), onclick: () => { vault.pref = pref.id; audio.sfx('tab'); save(); render(); body.querySelector?.(`[data-marques-pref="${pref.id}"]`)?.focus?.({ preventScroll: true }); } }, h('b', {}, pref.name), h('span', {}, pref.line)))),
      h('p', { class: 'fine' }, marquesStyleLine(vault.memory)),
      rec && h('div', { class: 'cn-rec bento-row-card' }, h('img', { src: clothIcon(rec.id), alt: '' }), h('div', {}, h('b', {}, rec.name), h('p', {}, '今天在搭配小屋买下这一件，小马尔克斯返还 ', price(back)), h('p', { class: 'fine' }, `${missing.alternative}${missing.missing ? ' 真正缺的是' + missing.missing + '。' : ''} 现在这件是「${rec.name}」。`)), price(rec.price)),
      rec ? h('p', { class: 'cn-cap' }, rebateText(REBATE_CAP_PER_DAY) + (rebateCapReached(rebateToday) ? ' 今天的返利已经用掉了。' : '')) : null,
      h('div', { class: 'cn-acts cn-directions' }, directions.map(direction => h('button', { type: 'button', 'data-marques-dir': direction.id, class: 'cn-opt bento-tile' + (vault.direction === direction.id ? ' on' : ''), 'aria-pressed': String(vault.direction === direction.id), onclick: () => { vault.direction = direction.id; vault.memory = rememberStyle(vault.memory, direction.id); audio.sfx('tab'); save(); render(); body.querySelector?.(`[data-marques-dir="${direction.id}"]`)?.focus?.({ preventScroll: true }); } }, h('b', {}, direction.name), h('span', {}, direction.line))))),
      h('div', { class: 'cn-block bento-row-card' }, h('h4', {}, '换装前预览'), h('div', { class: 'cn-fit' }, ownFit.map(id => h('span', { class: 'bento-tile' }, h('img', { src: clothIcon(id), alt: '' }), (CLOTH[id]?.name || id).split('·').pop()))), h('p', { class: 'fine' }, '这身是穿在身上的样子；推荐会在你已有的颜色基础上搭。')),
      h('div', { class: 'cn-block bento-row-card' }, h('h4', {}, '把喜欢的方案收起来'), h('div', { class: 'cn-acts' }, h('input', { class: 'cn-name', maxlength: '8', value: vault.name || '', placeholder: '给方案起个名字', 'data-marques-name': '', 'aria-label': '方案名字', oninput: (e) => { vault.name = String(e.target?.value || '').slice(0, 8); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.parentElement?.querySelector('button')?.click(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.currentTarget.value) { vault.name = ''; e.currentTarget.value = ''; audio.sfx('click'); } else e.currentTarget.blur(); } } }), h('button', { type: 'button', class: 'btn alt sm', onclick: () => { const box = body.querySelector?.('[data-marques-name]'); vault.name = String(box?.value ?? vault.name ?? '').slice(0, 8).trim(); if (!vault.name) { audio.sfx('tab'); say = '先给方案写个名字吧，八个字以内。'; render(); body.querySelector?.('[data-marques-name]')?.focus?.({ preventScroll: true }); return; } if (!Array.isArray(vault.archive)) vault.archive = []; vault.archive = [...vault.archive, { day: gameDayNo(), name: vault.name, id: rec?.id || null, direction: vault.direction }].slice(-3); audio.sfx('success'); save(); render(); } }, '收藏这套')),
        Array.isArray(vault.archive) && vault.archive.length ? h('p', { class: 'fine' }, '收藏：' + vault.archive.map(item => `「${item.name}」`).join('、') + '（只做记录，不要求购买）') : null),
      h('p', { class: 'fine' }, marquesDutyText + ' 穿推荐的衣服去营业或拍照时，对应的人会多说一句。'));
    kids.push(h('div', { class: 'row cn-act' }, archBtn(game, 'marques', () => m, backOpts), rec && !v.rebate ? btn('', '去搭配小屋看看', () => { m.close(true); ui.withBack(() => marquesPanel(game, { ...backOpts, focusSelector: '[data-marques-shop]' }), '小马尔克斯', () => game.openWardrobe('shop')); }, { 'data-marques-shop': '' }) : btn('alt sm', '下次再来', () => m.close())));
    const prevScroll = body.scrollTop || 0;
    const prevFocusIdx = body.contains?.(globalThis.document?.activeElement) ? [...body.querySelectorAll('button:not(:disabled), input')].indexOf(globalThis.document.activeElement) : -1;
    body.replaceChildren(...kids);
    body.scrollTop = prevScroll;
    if (prevFocusIdx >= 0 && (!globalThis.document?.activeElement || globalThis.document.activeElement === globalThis.document?.body)) {
      const focusables = [...body.querySelectorAll('button:not(:disabled), input')];
      focusables[Math.min(prevFocusIdx, focusables.length - 1)]?.focus?.({ preventScroll: true });
    }
  };
  render();
  m = ui.modal(body, { ribbon: '来访', cls: 'live-modal', onBack: backOpts.onBack, backLabel: backOpts.backLabel });
  if (backOpts.focusSelector) body.querySelector?.(backOpts.focusSelector)?.focus?.({ preventScroll: true });
  return m;
}

export function installVisitors(game) {
  const town = game.town, ui = game.ui;
  ui.archivePanel = (id, opts) => archivePanel(game, id, opts);
  const G = VISITORS.giovanni, N = VISITORS.nonoy, M = VISITORS.marques;
  G.open = giovanniPanel; N.open = nonoyPanel; M.open = marquesPanel;
  // 乔万尼的纸鹤摊
  const gioStall = paperStall();
  gioStall.userData.staticScenery = true;
  town.place(gioStall, G.x, G.z + 0.9, 0);
  town.addRect(G.x - 0.9, G.x + 0.9, G.z + 0.5, G.z + 1.3, 'live');
  stand(game, G, GIOVANNI_LOOK, 0, '和乔万尼说话 · 愿望翱翔纸');
  town.inter.find((i) => i.id === 'giovanni').z = G.z + 2.2;
  // 诺诺伊和大纸鹤
  craneObj = town.place(bigCrane(), N.x - 2.4, N.z - 0.4, 0.5);
  installCraneRide(game, craneObj, craneObj.userData.bird);
  town.addCircle(N.x - 2.4, N.z - 0.4, 1.1, 'live');
  const nmk = town.marker(N.x, 3.2, N.z, '#ffc94d');
  const nch = stand(game, N, NONOY_LOOK, 0.3, () => { const g = V().gear; return !g ? '诺诺伊好像在找什么' : g.done ? '和诺诺伊说话' : g.got.length >= 3 ? '把零件交给诺诺伊' : '和诺诺伊说话'; });
  town.inter.find((i) => i.id === 'nonoy').marker = nmk;
  visitors.nonoy = { ch: nch, it: nch.userData.it, collider: nch.userData.collider, mk: nmk, def: N, day: { x: N.x, z: N.z } };
  town.ticks.push(() => { const g = S.live.canon.v && S.live.canon.v.gear; nmk.visible = !g || (!g.done && g.got.length >= 3); });
  // 小马尔克斯：搭配小屋门口
  stand(game, M, MARQUES_LOOK, -0.4, '和小马尔克斯说话 · 今日推荐');
  syncGears(game);
  if (ready) return;
  ready = true;
  // 买下今日推荐：返一成
  bus.on('collection', () => {
    const v = V();
    if (v.rebate || !recToday || recToday.day !== v.day || !S.owned.includes(recToday.id)) return;
    // 返利上限：同一天只对今日推荐返一次，且用独立计数再兜一层，避免任何路径重复刷币。
    const vault = visitorVault();
    if (!vault.marquesRebates || typeof vault.marquesRebates !== 'object') vault.marquesRebates = {};
    const dayCount = Math.max(0, Math.trunc(Number(vault.marquesRebates[v.day]) || 0));
    v.rebate = true;
    if (rebateCapReached(dayCount, REBATE_CAP_PER_DAY)) { save(); return; }
    vault.marquesRebates[v.day] = dayCount + 1;
    const marquesVault = vaultPart('marques', { memory: {} });
    if (vaultPart('marques', { memory: {} }) === marquesVault) marquesVault.memory = rememberStyle(marquesVault.memory || {}, 'purchase');
    const n = Math.round((CLOTH[recToday.id]?.price || 0) * 0.1);
    addCoins(n, 'live'); save();
    ui.toast(`小马尔克斯：谢谢惠顾！返还 ${n} 噗灵`, { icon: coinIco(), kind: 'live-reward' });
  });
  bus.on('reset', () => { recToday = null; syncGears(game); });
  bus.on('stateReplaced', () => { recToday = null; syncGears(game); });
  bus.on('newDay', () => { V(); syncGears(game); bus.emit('canon'); });
}
