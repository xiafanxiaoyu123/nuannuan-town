// 暖暖小镇 · Galgame 剧情切片（对比报告「Galgame 剧情剧场」第 1–10 项）
//
// 与 story-galgame-scripts.js 的 STORY_ARCS 同形状（arc / chapters / lines / choices / req / reward），
// 由 story-galgame.js 注册进 getStoryArc 的查找表，因此复用同一个运行器、同一个 S.live.story 存档、
// 同一套首通奖励幂等逻辑；但**不并入 STORY_ARCS**，既有 18 条线 / 74 章 / 222 处抉择 / 666 个选项的基线保持不动。
//
// 章节可用 build(state) 生成动态台词：变体只换文字，不改 choices 所在的行号，稳定选择键
// gal_ch_<arc>_<ch>_<lineIdx> 因此不会漂移。
//
// 扩展字段（由 story-theater.js 消费，普通章节不写这些字段即保持原行为）：
//   sfx    音效名（audio.sfx 已实现的 26 个之一）
//   hold   本句打完后的停顿毫秒数（停顿期间点击才可继续）
//   light  舞台灯光：warm / dusk / lamp / night / cold
//   rain   环境雨层：soft / heavy
//   act    分幕标题（长章分幕用，带这句时对话框上方显示幕名）

import { completedShifts } from './shift-progress.js';

const L = (speaker, text, pose = 'idle', side = null, extra = null) => ({ speaker, text, pose, side, ...(extra || {}) });

// ——— 存档读取的小工具（只读既有字段，不新增任何存档键）———
const num = (v) => {
  const n = Math.floor(Number(v) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const storyMap = (state) => (state && typeof state.live === 'object' && state.live.story) || {};
const npcT = (state, id) => num(state?.npc?.[id]?.t);

// 读取某章第 lineIdx 行的抉择结果（0 起），没有作答返回 null。
// 键格式与 story-galgame.js 的 choiceStepKey 一致：gal_ch_<arc>_<ch>_<lineIdx>。
export function sliceChoicePick(state, arcId, chIdx, lineIdx) {
  const v = Number(storyMap(state)[`gal_ch_${arcId}_${chIdx}_${lineIdx}`]) || 0;
  return v > 0 ? v - 1 : null;
}

// ——— 第 2 项：真实帮工结果（只读既有统计，没做过也返回可用结构）———
export function sliceWorkFact(state = {}) {
  const flowerPlays = num(completedShifts(state, 'flower'));
  const cafePlays = num(completedShifts(state, 'cafe'));
  const harvested = num(state?.stats?.harvested);
  const watered = num(state?.stats?.watered);
  const dyeFurniture = num(state?.stats?.dye_furniture_prints);
  const hasAny = flowerPlays + cafePlays + harvested + watered + dyeFurniture > 0;
  const kind = !hasAny ? 'none' : flowerPlays + harvested >= 12 ? 'much' : 'some';
  return { kind, flowerPlays, cafePlays, harvested, watered, dyeFurniture, hasAny };
}

// ——— 第 9 项：基于已发生事件的短开场，三类路径 ———
// legacy：旧档没有剧情字段（live.story 为空且没有 live.residents）→ 用「你好像刚来」开场，不发奖励也不报错
// partial：有进度但没到门槛 → 用「上次你没说完」开场
// ready：已读某一章且关系足够 → 用「接着上次那句」开场
export const SLICE_RECALL_KIND = Object.freeze({ LEGACY: 'legacy', PARTIAL: 'partial', READY: 'ready' });
export function sliceRecallKind(state = {}) {
  const map = storyMap(state);
  const keys = Object.keys(map);
  const readMan = keys.some((k) => k.startsWith('gal_read_man_'));
  const residents = state?.live?.residents;
  if (!keys.length && !residents) return SLICE_RECALL_KIND.LEGACY;
  if (!readMan || npcT(state, 'man') < 3) return SLICE_RECALL_KIND.PARTIAL;
  return SLICE_RECALL_KIND.READY;
}

// ——— 第 7 项：日常物件的三阶段含义（初见 / 误解 / 重见）———
export const DAILY_OBJECT_STAGES = Object.freeze(['first', 'misread', 'reunion']);
export function sliceDailyObjectStage(state = {}, arcId = 'slice_daily_object') {
  const map = storyMap(state);
  if (map[`gal_read_${arcId}_2`]) return 3;
  if (map[`gal_read_${arcId}_1`]) return 2;
  if (map[`gal_read_${arcId}_0`]) return 1;
  return 0;
}

// ——— 第 10 项：已读档案标明见过哪类回忆（读首章抉择，不剧透未看过的分支）———
export const SLICE_MEMORY_TAGS = Object.freeze({
  rain: '雨里等过',
  lamp: '灯下补过',
});
export function sliceMemoryLabel(arcId, chIdx, state = {}) {
  if (arcId !== 'slice_two_aftermath') return '';
  const pick = sliceChoicePick(state, arcId, 0, 3);
  if (pick === null) return '';
  return pick === 0 ? SLICE_MEMORY_TAGS.rain : SLICE_MEMORY_TAGS.lamp;
}

// ——— 第 1 项：首章抉择决定次章两处对白 ———
const CHOICE_MEMORY_CH0_LINE = 3; // 首章抉择固定在第 4 句，键因此稳定
function memoryFirstPick(state) {
  return sliceChoicePick(state, 'slice_choice_memory', 0, CHOICE_MEMORY_CH0_LINE);
}

// ═══════════════ 切片 1：一条 3 章短线，首章抉择影响次章两处对白与结尾回忆 ═══════════════
const CHOICE_MEMORY_ARC = {
  id: 'slice_choice_memory',
  group: 'slice',
  npcId: 'man',
  title: '打烊之后的两条路',
  subtitle: '关系切片 · 3 章短线（抉择会留在下一章里）',
  color: '#ff85a8',
  where: '甜心咖啡屋',
  loc: { x: 2, z: 8, zone: 'town', where: '甜心咖啡屋' },
  desc: '小满打烊前只剩一件事没定：先发第二天的面团，还是先摆好门口的花。你选的那一句，会一直说到第三天的收银台。',
  chapters: [
    {
      id: 'slice_choice_memory_1',
      title: '第一章 · 打烊前的两种开头',
      scene: 'cafe',
      req: { quest: 0 },
      reward: { coins: 60 },
      summary: '小满把最后一盘可颂端下烤架，问你先做哪一件。',
      lines: [
        L('man', '打烊啦——今天最后一炉可颂刚下架，你闻，黄油味还没散。', 'happy', 'left', { sfx: 'bell' }),
        L('nikki', '门口的花已经被海风吹歪了两枝，面团也在盆里等着发酵。', 'think', 'right'),
        L('man', '只剩一件先做的事。你说吧，我照着你说的来。', 'idle', 'left'),
        {
          speaker: 'man', pose: 'photo_greeting', side: 'left',
          text: '先发面团，还是先把门口的花摆正？',
          choices: [
            { label: '「先发面团吧，面等不得。」', reply: '对，面等不得。那我就把花先留在门口吹一晚上风。', replyPose: 'happy' },
            { label: '「先摆花吧，客人第一眼看见的是门口。」', reply: '好，先摆花。面团多醒一刻钟，明早的味道会更松。', replyPose: 'photo_heart' },
          ],
        },
        L('man', '行，那就这么定。剩下的我来，你回去路上小心。', 'happy', 'left', { sfx: 'step' }),
      ],
    },
    {
      id: 'slice_choice_memory_2',
      title: '第二章 · 半夜的第二次发酵',
      scene: 'cafe',
      req: { quest: 1 },
      reward: { coins: 70 },
      summary: '第二天你去还围裙，小满提起昨晚那个决定留下的两个后果。',
      // 首章抉择 → 次章两处对白（位置固定，只换文字，选择键不漂移）
      build: (state) => {
        const pick = memoryFirstPick(state);
        const first = pick === 0
          ? '面团发得刚好，你看这个蜂窝——昨晚要是先摆花，这盆就得等到后半夜了。'
          : '门口那两枝花摆正以后，今早第一位客人站在外面拍了半天才进来。';
        const second = pick === 0
          ? '花在门口吹了一夜，掉了一地花瓣。我没扫，留给下午的孩子捡。'
          : '面团晚了半刻钟，结果烤出来比平时还松一点，运气真好。';
        return [
          L('man', first, 'work', 'left'),
          L('nikki', '原来一个先做哪个的选择，第二天还能看出来。', 'think', 'right'),
          L('man', second, 'idle', 'left', { sfx: 'tick' }),
          L('momo', '本大喵只知道昨晚的面包香一直飘到街对面！', 'cheer', 'right'),
          {
            speaker: 'man', pose: 'photo_shy', side: 'left',
            text: '要是昨晚换你一个人守店，你还会这么选吗？',
            choices: [
              { label: '「会，面等不得这件事不会变。」', reply: '嗯，你比我稳。', replyPose: 'happy' },
              { label: '「可能会犹豫很久，最后才决定。」', reply: '犹豫也好的，说明你真的在替这间店想。', replyPose: 'photo_heart' },
            ],
          },
        ];
      },
      lines: [],
    },
    {
      id: 'slice_choice_memory_3',
      title: '第三章 · 收进手账的一句',
      scene: 'cafe',
      req: { quest: 2 },
      reward: { coins: 80 },
      summary: '小满把手账翻到昨晚那页，念出你当时说的那句话。',
      build: (state) => {
        const pick = memoryFirstPick(state);
        const recall = pick === 0
          ? '「先发面团吧，面等不得。」'
          : '「先摆花吧，客人第一眼看见的是门口。」';
        return [
          L('man', '我把昨晚那句写进手账了。', 'idle', 'left'),
          L('man', `写的是你原话：${recall}`, 'photo_shy', 'left'),
          L('nikki', '一句话也能被记这么久。', 'photo_heart', 'right'),
          L('man', '因为这是这间店第一次有人替我定主意。以前都是我猜客人想要什么。', 'happy', 'left'),
          L('momo', '以后本大喵也替你定：今天要吃三个可颂！', 'cheer', 'right'),
          L('man', '那就三个。', 'cheer', 'left', { sfx: 'bell' }),
        ];
      },
      lines: [],
    },
  ],
};

// ═══════════════ 切片 2：真实帮工结果成为对话依据（失败也能继续） ═══════════════
const WORK_EVIDENCE_ARC = {
  id: 'slice_work_evidence',
  group: 'slice',
  npcId: 'he',
  title: '花房里的实话',
  subtitle: '关系切片 · 1 章（台词看你真做过什么）',
  color: '#6fc87a',
  where: '花语小筑',
  loc: { x: -8, z: 6, zone: 'town', where: '花语小筑' },
  desc: '青禾不问你今天想说什么，只问花房最近有没有真的被照顾过。做过什么，她就接什么话。',
  chapters: [
    {
      id: 'slice_work_evidence_1',
      title: '来客 · 花房里的实话',
      scene: 'flower',
      req: { quest: 0 },
      reward: { coins: 60 },
      summary: '青禾按你最近的实际动手情况回应，做没做过都能把话接下去。',
      build: (state) => {
        const f = sliceWorkFact(state);
        if (f.kind === 'none') {
          return [
            L('he', '来得正好。先别急着说话——手伸出来我看看。', 'work', 'left'),
            L('nikki', '手上只有笔痕，没有土。', 'shy', 'right'),
            L('he', '嗯，花房你还没真碰过。这不丢人，来的人多半先看花。', 'idle', 'left'),
            L('he', '那今天就从浇水开始。两壶，别多。', 'work', 'left', { sfx: 'water' }),
            L('momo', '本大喵负责监工！', 'cheer', 'right'),
            L('he', '监工要蹲在台阶上，别踩垄。', 'happy', 'left'),
          ];
        }
        if (f.kind === 'much') {
          return [
            L('he', '你昨天在花房待的时间，比我还长。', 'happy', 'left'),
            L('nikki', '因为有一排苗总歪。', 'idle', 'right'),
            L('he', `花房开了 ${f.flowerPlays} 次门，收了 ${f.harvested} 株，我记着呢。`, 'photo_heart', 'left', { sfx: 'water' }),
            L('he', '所以今天不派活。你坐下，我给你包一束边角花。', 'work', 'left'),
            L('nikki', '边角花？', 'think', 'right'),
            L('he', '卖不出去、但开得好好的那些。它们不欠谁。', 'happy', 'left'),
          ];
        }
        return [
          L('he', '花房门开过几次，我记得。', 'idle', 'left'),
          L('nikki', '我还没做熟。', 'shy', 'right'),
          L('he', `熟不熟看数字：浇过 ${f.watered} 次水，收过 ${f.harvested} 株。够开个头了。`, 'work', 'left', { sfx: 'plant' }),
          L('he', '今天教你认三种叶背——认错了也没关系，认错才记得住。', 'happy', 'left'),
          L('momo', '认错了有本大喵兜着！', 'cheer', 'right'),
        ];
      },
      lines: [],
    },
  ],
};

// ═══════════════ 切片 3：来客当晚的具体诉求 → 观察 → 尝试 → 回应 ═══════════════
const GUEST_REQUEST_ARC = {
  id: 'slice_guest_request',
  group: 'slice',
  npcId: 'xu',
  title: '一条要改窄的领巾',
  subtitle: '关系切片 · 2 章（诉求 → 观察 → 尝试 → 回应）',
  color: '#a884f3',
  where: '星梦裁缝铺',
  loc: { x: -12, z: 4, zone: 'town', where: '星梦裁缝铺' },
  desc: '阿絮今晚只有一件具体的事：领巾要改窄两指，线不能扎。没有铺垫，从诉求开始。',
  chapters: [
    {
      id: 'slice_guest_request_1',
      title: '第一章 · 今晚的诉求',
      scene: 'tailor',
      req: { quest: 0 },
      reward: { coins: 60 },
      summary: '阿絮把领巾摊在台面上，说出尺寸与顾忌。',
      lines: [
        L('xu', '领巾，改窄两指。', 'work', 'left'),
        L('nikki', '只是窄两指？', 'think', 'right'),
        L('xu', '还有一条：别用会扎的那种线。我脖子上有旧痕。', 'shy', 'left', { sfx: 'step' }),
        L('nikki', '我先看看原来的针脚。', 'idle', 'right'),
        L('xu', '看吧。我坐这儿等，不催。', 'idle', 'left'),
      ],
    },
    {
      id: 'slice_guest_request_2',
      title: '第二章 · 观察、尝试、回应',
      scene: 'tailor',
      req: { quest: 1 },
      reward: { coins: 70 },
      summary: '三步推进：先看清旧痕，再试一针，最后决定怎么回话。',
      lines: [
        L('nikki', '（观察）原来的缝线是硬的，收紧的地方正好压在旧痕上。', 'work', 'right', { act: '观察' }),
        L('xu', '所以每次低头都觉得有人在掐我。', 'shy', 'left'),
        L('nikki', '（尝试）我换成软棉线，针脚放大半寸，先只缝一半。', 'work', 'right', { sfx: 'equip', act: '尝试' }),
        L('xu', '……真的不扎。', 'happy', 'left'),
        {
          speaker: 'xu', pose: 'photo_think', side: 'left',
          text: '那另一半呢？你要是没把握，就停在这儿，我不勉强。',
          choices: [
            { label: '「我有把握，但我想让你先试走两步。」', reply: '好，那我走两步给你看。', replyPose: 'happy' },
            { label: '「先停在这儿。剩下的明天光线好的时候再做。」', reply: '行，明天我还坐这个位置。', replyPose: 'photo_shy' },
          ],
        },
        L('nikki', '（回应）那我记下来：软棉线、半寸针脚、走两步再定。', 'idle', 'right', { act: '回应' }),
        L('xu', '记这么细，倒让我有点不好意思。', 'photo_shy', 'left'),
        L('momo', '本大喵作证，她连你走两步都数了！', 'cheer', 'right'),
      ],
    },
  ],
};

// ═══════════════ 切片 4：短相遇 / 无选择过场 / 长章分幕 ═══════════════
const RHYTHM_ARC = {
  id: 'slice_rhythm',
  group: 'slice',
  npcId: 'nuo',
  title: '伞、过场、下午茶',
  subtitle: '关系切片 · 3 章（长度按情节需要）',
  color: '#ffa84a',
  where: '甜心咖啡屋',
  loc: { x: 2, z: 8, zone: 'town', where: '甜心咖啡屋' },
  desc: '三章刻意不等长：门口三句话的短相遇、没有选择的过场、分成三幕的下午茶。',
  cast: ['nuo', 'man'],
  chapters: [
    {
      id: 'slice_rhythm_1',
      title: '短相遇 · 门口三句话',
      scene: 'cafe',
      req: { quest: 0 },
      reward: { coins: 40 },
      summary: '只有三句话的相遇，不为凑长度加旁白。',
      lines: [
        L('nuo', '暖暖！伞！', 'cheer', 'left', { sfx: 'whoosh' }),
        L('nikki', '……啊，忘在门口了。', 'happy', 'right'),
        L('nuo', '我替你拿进来了！', 'cheer', 'left', { sfx: 'bell' }),
      ],
    },
    {
      id: 'slice_rhythm_2',
      title: '过场 · 把伞留在门口',
      scene: 'cafe',
      req: { quest: 1 },
      reward: { coins: 50 },
      summary: '没有选择的一段：雨停之前，店里的时间自己走过去。',
      lines: [
        L('nikki', '雨小了。', 'idle', 'right', { rain: 'soft', light: 'dusk', sfx: 'whoosh' }),
        L('man', '嗯，檐下还有水。', 'work', 'left'),
        L('nuo', '我数了，屋檐一分钟滴七下。', 'happy', 'left'),
        L('momo', '本大喵数到第五下就困了。', 'cheer', 'right'),
        L('man', '面团发好了。', 'work', 'left', { sfx: 'tick' }),
        L('nuo', '那我不说话，看你们忙。', 'idle', 'left'),
        L('nikki', '（把伞往里挪了挪，让门口的路空出来。）', 'idle', 'right'),
        L('man', '谢谢。', 'happy', 'left', { sfx: 'bell' }),
      ],
    },
    {
      id: 'slice_rhythm_3',
      title: '长章 · 分三幕的下午茶',
      scene: 'cafe',
      req: { quest: 2 },
      reward: { coins: 90 },
      summary: '长的是这一章：三幕、一处抉择，句数由情节需要决定。',
      lines: [
        L('man', '第一幕。茶先上，点心后上。', 'work', 'left', { act: '第一幕 · 茶', light: 'warm' }),
        L('nuo', '我先看，不吃。', 'happy', 'left'),
        L('nikki', '看什么？', 'think', 'right'),
        L('nuo', '看你们把杯子摆成一排的样子。', 'idle', 'left'),
        L('man', '摆一排是因为托盘不够。', 'happy', 'left', { sfx: 'serve' }),
        L('momo', '本大喵可以当托盘！', 'cheer', 'right'),
        L('man', '第二幕。点心。', 'work', 'left', { act: '第二幕 · 点心' }),
        L('nuo', '这块上面有糖霜小花。', 'cheer', 'left'),
        L('nikki', '是小满早上挤的。', 'happy', 'right'),
        L('man', '挤坏了三个才成功一个。', 'photo_shy', 'left'),
        {
          speaker: 'nuo', pose: 'photo_think', side: 'left',
          text: '那这个成功的，能不能给我？',
          choices: [
            { label: '「本来就留给你的。」', reply: '那我要带回家，放到明天再吃！', replyPose: 'cheer' },
            { label: '「先分一半，剩下你带走。」', reply: '一半现在吃，一半明天吃——这样最划算！', replyPose: 'happy' },
          ],
        },
        L('man', '第三幕。收店。', 'work', 'left', { act: '第三幕 · 收店', light: 'lamp' }),
        L('nuo', '我帮忙收盘子！', 'cheer', 'left', { sfx: 'place' }),
        L('man', '轻拿。', 'idle', 'left'),
        L('nikki', '我擦桌子。', 'work', 'right'),
        L('momo', '本大喵负责检查有没有掉在地上的碎屑！', 'cheer', 'right', { sfx: 'pop' }),
        L('man', '一共三幕，一幕一件事。今天这样刚好。', 'happy', 'left'),
      ],
    },
  ],
};

// ═══════════════ 切片 5：两个居民对同一件事有合理分歧，结尾不必一致 ═══════════════
const TWO_VIEWS_ARC = {
  id: 'slice_two_views',
  group: 'slice',
  npcId: 'he',
  title: '门口那块野花地',
  subtitle: '关系切片 · 2 章（两位居民的分歧）',
  color: '#6fc87a',
  where: '花语小筑',
  loc: { x: -8, z: 6, zone: 'town', where: '花语小筑' },
  desc: '花店门口那块野花地：小满要整齐，青禾要留给蜂。两人说的都对，结尾谁也没被说服。',
  cast: ['he', 'man'],
  chapters: [
    {
      id: 'slice_two_views_1',
      title: '第一章 · 两种说法',
      scene: 'flower',
      req: { quest: 1 },
      reward: { coins: 60 },
      summary: '同一块地，小满看到杂，青禾看到虫。',
      lines: [
        L('man', '门口那块野花，能不能清一清？客人找不到门槛。', 'idle', 'left'),
        L('he', '清了蜂就没地方落。这个月花房的授粉全靠它们。', 'work', 'left'),
        L('man', '我不是要连根拔，我是想留一条路出来。', 'think', 'left'),
        L('he', '留路可以。但别按方格修，蜂不认直线。', 'idle', 'left'),
        L('nikki', '两个人都在替别人想，只是替的不是同一批人。', 'think', 'right'),
        L('momo', '本大喵站中间——中间有花也有路！', 'cheer', 'right'),
      ],
    },
    {
      id: 'slice_two_views_2',
      title: '第二章 · 谁也没被说服',
      scene: 'flower',
      req: { quest: 2 },
      reward: { coins: 70 },
      summary: '各让一步，但主张都没改；结尾不强行一致。',
      lines: [
        L('he', '我留一条弯的路。蜂顺着走，客人也顺着走。', 'work', 'left'),
        L('man', '弯的……行吧，总比没有路好。', 'idle', 'left'),
        {
          speaker: 'he', pose: 'photo_greeting', side: 'left',
          text: '暖暖，你说这条路该直还是该弯？',
          choices: [
            { label: '「弯的。这条路的用处是让人慢下来。」', reply: '那就弯。你这句话我记下了。', replyPose: 'happy' },
            { label: '「直的。先让人进得来，再谈慢不慢。」', reply: '有道理，但我还是会偷偷留两个弯。', replyPose: 'photo_shy' },
          ],
        },
        L('man', '我还是觉得该清。不过今天不清了。', 'idle', 'left'),
        L('he', '我还是觉得该留。不过今天多留一条路。', 'idle', 'left'),
        L('nikki', '（两个人都在原地，谁也没退。）', 'idle', 'right'),
        L('momo', '这样也挺好，花和门槛都在。', 'cheer', 'right'),
      ],
    },
  ],
};

// ═══════════════ 切片 6：居民主动照顾/纠正玩家；暖暖不必提供答案 ═══════════════
const COMPANION_ARC = {
  id: 'slice_companion',
  group: 'slice',
  npcId: 'shi',
  title: '风大，手别抖',
  subtitle: '关系切片 · 2 章（这次是石头照顾你）',
  color: '#58b7f5',
  where: '悠然钓场',
  loc: { x: 14, z: -6, zone: 'town', where: '悠然钓场' },
  desc: '石头纠正你的握竿，递毛巾，替你收线。你不需要说出一句正确的安慰，坐一会儿就好。',
  chapters: [
    {
      id: 'slice_companion_1',
      title: '第一章 · 手别这么攥',
      scene: 'dock',
      req: { quest: 0 },
      reward: { coins: 60 },
      summary: '石头先开口纠正，再递东西——不是你去安慰他。',
      lines: [
        L('shi', '手别这么攥。', 'fish', 'left'),
        L('nikki', '……我攥得很紧吗？', 'shy', 'right'),
        L('shi', '指节都白了。松一点，放钩才稳。', 'fish', 'left', { sfx: 'water' }),
        L('shi', '毛巾。袖子湿了。', 'idle', 'left'),
        L('nikki', '谢谢。', 'happy', 'right'),
        L('shi', '今天风大，线会飘。飘就飘，别追。', 'fish', 'left'),
        L('momo', '本大喵的尾巴也被风吹歪了！', 'cheer', 'right'),
      ],
    },
    {
      id: 'slice_companion_2',
      title: '第二章 · 不用说点什么',
      scene: 'dock',
      req: { quest: 1 },
      reward: { coins: 70 },
      summary: '沉默也不尴尬；暖暖不必提供答案。',
      lines: [
        L('shi', '空军。', 'idle', 'left'),
        L('nikki', '……', 'idle', 'right'),
        L('shi', '不用安慰我。空就空。', 'fish', 'left', { sfx: 'whoosh' }),
        {
          speaker: 'shi', pose: 'idle', side: 'left',
          text: '你要坐着就坐着，要走也行。',
          choices: [
            { label: '「我坐着。」', reply: '嗯。那我把垫子挪一半给你。', replyPose: 'idle' },
            { label: '「风小一点再走。」', reply: '那还得等会儿。你先看水。', replyPose: 'fish' },
          ],
        },
        L('nikki', '（什么也没说，只看水面。）', 'idle', 'right'),
        L('shi', '水面比人好看。', 'idle', 'left'),
        L('momo', '本大喵也觉得。', 'cheer', 'right'),
        L('shi', '明天还来吗。', 'fish', 'left'),
        L('nikki', '来。', 'happy', 'right'),
      ],
    },
  ],
};

// ═══════════════ 切片 7：一个日常物件的三阶段含义（初见 / 误解 / 重见） ═══════════════
const DAILY_OBJECT_ARC = {
  id: 'slice_daily_object',
  group: 'slice',
  npcId: 'nuo',
  title: '缺口的马克杯',
  subtitle: '关系切片 · 3 章（同一个杯子，三种意思）',
  color: '#ffa84a',
  where: '甜心咖啡屋',
  loc: { x: 2, z: 8, zone: 'town', where: '甜心咖啡屋' },
  desc: '一只缺口的马克杯：初见时只是旧，误解时像别人的东西，重见时缺口变成记号。',
  cast: ['nuo', 'man'],
  chapters: [
    {
      id: 'slice_daily_object_1',
      title: '初见 · 那只缺口的杯子',
      scene: 'cafe',
      req: { quest: 0 },
      reward: { coins: 50 },
      summary: '第一次看见缺口杯，只当作旧物。',
      lines: [
        L('nuo', '这个杯子有缺口。', 'think', 'left'),
        L('man', '嗯，磕过。店里没扔。', 'work', 'left'),
        L('nuo', '为什么不扔？', 'think', 'left'),
        L('man', '缺口朝里放，喝水不会割到。', 'idle', 'left'),
        L('nikki', '（把杯子转了半圈，让缺口朝里。）', 'idle', 'right'),
      ],
    },
    {
      id: 'slice_daily_object_2',
      title: '误解 · 那是谁留下的',
      scene: 'cafe',
      req: { quest: 1 },
      reward: { coins: 60 },
      summary: '小桃以为缺口杯是别人留下的珍贵东西。',
      lines: [
        L('nuo', '你每次都先拿这个带缺口的杯子。', 'idle', 'left'),
        L('nikki', '顺手。', 'happy', 'right'),
        L('nuo', '是不是谁留给你的？所以你不肯换。', 'shy', 'left'),
        {
          speaker: 'nikki', pose: 'think', side: 'right',
          text: '（她误会了。要怎么回？）',
          choices: [
            { label: '「没有人留给我。只是它还能用。」', reply: '啊……原来是这个原因。', replyPose: 'happy' },
            { label: '「你要是喜欢，明天这只给你用。」', reply: '真的吗！我一定把它洗干净。', replyPose: 'cheer' },
          ],
        },
        L('nuo', '我回去想了一下，觉得我刚才想多了。', 'photo_shy', 'left'),
        L('man', '想多了也没关系。', 'idle', 'left'),
      ],
    },
    {
      id: 'slice_daily_object_3',
      title: '重见 · 缺口变成记号',
      scene: 'cafe',
      req: { quest: 2 },
      reward: { coins: 70 },
      summary: '缺口被描上颜色，含义从「旧」变成「认得」。',
      lines: [
        L('nuo', '你看！我用食用色笔把缺口描了一圈。', 'cheer', 'left', { sfx: 'pop' }),
        L('man', '……还挺好看。', 'happy', 'left'),
        L('nuo', '以后这就是「小桃认得的那只」。', 'cheer', 'left'),
        L('nikki', '（缺口不再是破损，是记号。）', 'photo_heart', 'right'),
        L('man', '那这只杯子以后谁都不许换。', 'idle', 'left'),
        L('momo', '本大喵可以借用吗！', 'cheer', 'right'),
        L('nuo', '不行！', 'cheer', 'left', { sfx: 'tick' }),
      ],
    },
  ],
};

// ═══════════════ 切片 8：一个咖啡屋章节，环境音/停顿/动作/灯光围绕同一情绪 ═══════════════
const RAIN_CAFE_ARC = {
  id: 'slice_rain_cafe',
  group: 'slice',
  npcId: 'man',
  title: '雨落在檐下的那一小时',
  subtitle: '关系切片 · 2 章（声音、停顿、灯光同一情绪）',
  color: '#ff85a8',
  where: '甜心咖啡屋',
  loc: { x: 2, z: 8, zone: 'town', where: '甜心咖啡屋' },
  desc: '雨从小到下的一小时：门铃、挂钟、水壶、灯光从黄昏到暖黄。整章只为一种情绪编排。',
  chapters: [
    {
      id: 'slice_rain_cafe_1',
      title: '第一章 · 雨先到',
      scene: 'cafe',
      req: { quest: 0 },
      reward: { coins: 60 },
      summary: '雨声进来，人声退后；台词之间留出真实的停顿。',
      lines: [
        L('man', '雨来了。', 'idle', 'left', { rain: 'soft', light: 'dusk', sfx: 'whoosh', hold: 700 }),
        L('nikki', '（檐下开始滴水。）', 'idle', 'right', { hold: 1200 }),
        L('man', '门铃响了两次，但没人进来。', 'work', 'left', { sfx: 'bell', hold: 500 }),
        L('momo', '是风在推门吗？', 'cheer', 'right', { sfx: 'whoosh' }),
        L('man', '是风。', 'idle', 'left', { hold: 900 }),
        L('nikki', '要不要把门帘放下？', 'think', 'right'),
        L('man', '先别。雨声好听。', 'happy', 'left', { rain: 'soft', light: 'lamp', sfx: 'tick' }),
        L('man', '水开了。', 'work', 'left', { sfx: 'water', hold: 600 }),
        L('nikki', '（水壶的声音盖过了雨。）', 'idle', 'right'),
      ],
    },
    {
      id: 'slice_rain_cafe_2',
      title: '第二章 · 雨小之后',
      scene: 'cafe',
      req: { quest: 1 },
      reward: { coins: 70 },
      summary: '灯光从暖黄回到常亮，动作收尾，情绪落地。',
      lines: [
        L('man', '雨小了。', 'idle', 'left', { rain: 'soft', light: 'lamp', sfx: 'whoosh', hold: 600 }),
        L('nikki', '屋檐还在滴。', 'idle', 'right'),
        L('man', '滴一会儿就停。', 'happy', 'left', { hold: 400 }),
        {
          speaker: 'man', pose: 'photo_greeting', side: 'left',
          text: '这一小时，你最喜欢哪一段声音？',
          choices: [
            { label: '「门铃。没人进来的时候更好听。」', reply: '我也这么觉得。所以我一直没去关那扇门。', replyPose: 'photo_heart' },
            { label: '「水开前的那几秒。」', reply: '那是这间店最安静的几秒。', replyPose: 'happy' },
          ],
        },
        L('man', '灯我关了。', 'work', 'left', { light: 'warm', sfx: 'click' }),
        L('nikki', '外面亮了。', 'happy', 'right', { rain: null }),
        L('momo', '雨停啦——！', 'cheer', 'right', { sfx: 'pop' }),
      ],
    },
  ],
};

// ═══════════════ 切片 9：3 类基于已发生事件的短开场（旧档缺字段 / 不满足 / 满足）═══════════════
const RECALL_OPENINGS_ARC = {
  id: 'slice_recall_openings',
  group: 'slice',
  npcId: 'qi',
  title: '三句开场',
  subtitle: '关系切片 · 1 章（按你的记录换开场）',
  color: '#7ea2ff',
  where: '星光喷泉广场',
  loc: { x: 6, z: 4, zone: 'town', where: '星光喷泉广场' },
  desc: '七弦记得你上次留下的是哪一句；没记录、记录不够、记录够了，开场不一样，奖励只发一次。',
  chapters: [
    {
      id: 'slice_recall_openings_1',
      title: '重逢 · 三句开场',
      scene: 'plaza',
      req: { quest: 0 },
      reward: { coins: 60 },
      summary: '开场按已发生事件分成三类，后面的话三人共用。',
      build: (state) => {
        const kind = sliceRecallKind(state);
        const opening = kind === SLICE_RECALL_KIND.LEGACY
          ? [
            L('qi', '第一次见？还是我听漏了。', 'idle', 'left'),
            L('nikki', '我们见过，只是我这边没留下记录。', 'shy', 'right'),
            L('qi', '那今天算第一天。第一次听歌的人，要坐最前面。', 'happy', 'left', { sfx: 'pick' }),
          ]
          : kind === SLICE_RECALL_KIND.PARTIAL
            ? [
              L('qi', '你上次走得太快，后半句我没听完。', 'idle', 'left'),
              L('nikki', '我忘了当时说到哪儿。', 'think', 'right'),
              L('qi', '那就不接后半句。重新起一句。', 'happy', 'left', { sfx: 'pick' }),
            ]
            : [
              L('qi', '接着上次那句：你说海湾的风是甜的。', 'happy', 'left'),
              L('nikki', '你居然记住了。', 'photo_heart', 'right'),
              L('qi', '诗人的记性只对这种句子好。', 'photo_shy', 'left', { sfx: 'pick' }),
            ];
        return [
          ...opening,
          L('qi', '今天不唱新歌，唱一句旧的。', 'idle', 'left', { light: 'night' }),
          L('nikki', '为什么？', 'think', 'right'),
          L('qi', '因为旧的那句，你上次没听清。', 'happy', 'left'),
          L('momo', '本大喵听着呢！', 'cheer', 'right'),
        ];
      },
      lines: [],
    },
  ],
};

// ═══════════════ 切片 10：一条短线两种都成立的后续 + 已读档案标明见过哪类回忆 ═══════════════
const AFTERMATH_CH0_LINE = 3;
const TWO_AFTERMATH_ARC = {
  id: 'slice_two_aftermath',
  group: 'slice',
  npcId: 'xu',
  title: '等，还是补',
  subtitle: '关系切片 · 2 章（两种后续都成立）',
  color: '#a884f3',
  where: '星梦裁缝铺',
  loc: { x: -12, z: 4, zone: 'town', where: '星梦裁缝铺' },
  desc: '雨夜里的两种做法：在外面等，或者进门把事情补完。两条后续都不后悔，已读档案会写清你见过哪种。',
  chapters: [
    {
      id: 'slice_two_aftermath_1',
      title: '第一章 · 雨里的两扇门',
      scene: 'tailor',
      req: { quest: 0 },
      reward: { coins: 60 },
      summary: '门口下着雨，阿絮在店里；你要等，还是进去补。',
      lines: [
        L('xu', '雨这么大，你怎么还站着。', 'shy', 'left', { rain: 'heavy', light: 'cold', sfx: 'whoosh' }),
        L('nikki', '我在等你关店。', 'idle', 'right'),
        L('xu', '关店还有一个钟头。', 'idle', 'left'),
        {
          speaker: 'xu', pose: 'photo_think', side: 'left',
          text: '那你打算怎么过这一个钟头？',
          choices: [
            { label: '「我在檐下等。你忙你的。」', reply: '……那我留一盏灯给你。', replyPose: 'photo_shy' },
            { label: '「我进来帮你补那件衣服。」', reply: '线在第二个抽屉。手别急。', replyPose: 'work' },
          ],
        },
        L('xu', '门我不锁。', 'idle', 'left'),
      ],
    },
    {
      id: 'slice_two_aftermath_2',
      title: '第二章 · 两种都成立的后来',
      scene: 'tailor',
      req: { quest: 1 },
      reward: { coins: 70 },
      summary: '两种后续各走各的，都成立；没有哪种更好。',
      build: (state) => {
        const pick = sliceChoicePick(state, 'slice_two_aftermath', 0, AFTERMATH_CH0_LINE);
        if (pick === 0) {
          return [
            L('xu', '雨停之前，你一直站在那盏灯下面。', 'photo_shy', 'left', { rain: 'soft', light: 'lamp' }),
            L('nikki', '因为你说留一盏给我。', 'happy', 'right'),
            L('xu', '我缝完最后一只袖子，抬头你还在。', 'happy', 'left'),
            L('nikki', '嗯。', 'idle', 'right'),
            L('xu', '下次下雨，你也可以进来。', 'photo_heart', 'left'),
            L('momo', '本大喵在门口替你们看雨！', 'cheer', 'right'),
          ];
        }
        return [
          L('xu', '补得比我还整齐。', 'work', 'left', { light: 'warm', rain: 'soft' }),
          L('nikki', '线是你递的。', 'happy', 'right'),
          L('xu', '那也算你补的。', 'photo_happy', 'left'),
          L('nikki', '袖子原来破在这儿。', 'idle', 'right'),
          L('xu', '以后破了都拿来。', 'photo_heart', 'left', { sfx: 'equip' }),
          L('momo', '本大喵负责检查有没有漏针！', 'cheer', 'right'),
        ];
      },
      lines: [],
    },
  ],
};

export const STORY_SLICES = Object.freeze([
  CHOICE_MEMORY_ARC,
  WORK_EVIDENCE_ARC,
  GUEST_REQUEST_ARC,
  RHYTHM_ARC,
  TWO_VIEWS_ARC,
  COMPANION_ARC,
  DAILY_OBJECT_ARC,
  RAIN_CAFE_ARC,
  RECALL_OPENINGS_ARC,
  TWO_AFTERMATH_ARC,
]);

// 对比报告第 11 组 1–10 项的编号 → 切片 id 对照（QA 与任务卡都用这张表核对覆盖）
export const SLICE_ITEM_MAP = Object.freeze([
  { item: 1, arcId: 'slice_choice_memory', title: '首章抉择影响次章两处对白与结尾回忆' },
  { item: 2, arcId: 'slice_work_evidence', title: '真实帮工结果成为对话依据，失败也能继续' },
  { item: 3, arcId: 'slice_guest_request', title: '具体诉求 → 观察 → 尝试 → 回应，删过渡句' },
  { item: 4, arcId: 'slice_rhythm', title: '短相遇 / 无选择过场 / 长章分幕' },
  { item: 5, arcId: 'slice_two_views', title: '两位居民合理分歧，结尾不统一' },
  { item: 6, arcId: 'slice_companion', title: '居民照顾玩家，暖暖不必提供答案' },
  { item: 7, arcId: 'slice_daily_object', title: '日常物件初见 / 误解 / 重见' },
  { item: 8, arcId: 'slice_rain_cafe', title: '咖啡屋章节的声音、停顿、动作、灯光' },
  { item: 9, arcId: 'slice_recall_openings', title: '3 类基于已发生事件的短开场' },
  { item: 10, arcId: 'slice_two_aftermath', title: '两种都成立的后续 + 已读档案标明回忆' },
]);

export const getSliceArc = (arcId) => STORY_SLICES.find((a) => a.id === arcId) || null;

// 动态台词：有 build 就用 build(state)，否则用静态 lines。
export function sliceLinesFor(arcId, chIdx, state = {}) {
  const arc = getSliceArc(arcId);
  if (!arc) return null;
  const ch = arc.chapters[chIdx];
  if (!ch) return null;
  if (typeof ch.build === 'function') {
    const lines = ch.build(state);
    if (Array.isArray(lines) && lines.length) return lines;
  }
  return Array.isArray(ch.lines) ? ch.lines : [];
}

// 切片章节的「已读档案」附注：第 10 项要标明见过哪类回忆，其余切片返回空串。
export function sliceChapterNote(arcId, chIdx, state = {}) {
  if (arcId === 'slice_two_aftermath' && chIdx >= 1) return sliceMemoryLabel(arcId, 0, state);
  if (arcId === 'slice_daily_object') {
    const stage = sliceDailyObjectStage(state, arcId);
    if (chIdx === 1 && stage >= 2) return '你已经见过这只杯子的第二种意思';
    if (chIdx === 2 && stage >= 3) return '缺口已经是记号';
  }
  if (arcId === 'slice_recall_openings') {
    const kind = sliceRecallKind(state);
    return kind === SLICE_RECALL_KIND.READY ? '这次开场属于「记录够了」' : kind === SLICE_RECALL_KIND.PARTIAL ? '这次开场属于「记录不够」' : '这次开场属于「旧档没有记录」';
  }
  return '';
}
