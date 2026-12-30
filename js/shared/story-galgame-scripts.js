// 暖暖小镇 · Galgame 剧情系统剧本与人物舞台配置（第一部分：角色定义、场景与主线/小满/青禾）
// 左侧站立受访居民/访客，右侧站立暖暖与大喵；与任务、委托、亲密度及小镇建设进度深度绑定。
import {
  NPC_DEEP_PROFILES,
  NPC_RELATIONSHIPS,
  BOND_STORY_ARCS,
  applyStoryDeepening,
} from './story-galgame-bonds.js';
import {
  applyLongformStoryExpansion,
  buildResidentRequestGalScene,
} from './story-galgame-longform.js';
import { VISITOR_STORY_ARCS } from './story-galgame-visitors.js';

export {
  NPC_DEEP_PROFILES,
  NPC_RELATIONSHIPS,
  BOND_STORY_ARCS,
  VISITOR_STORY_ARCS,
  buildResidentRequestGalScene,
};

export const SPEAKERS = {
  nikki: { id: 'nikki', name: '暖暖', role: '花愿镇搭配师', color: '#ff85a8', side: 'right' },
  momo: { id: 'momo', name: '大喵', role: '五花肉鉴赏家 · 最佳旅伴', color: '#f3a83b', side: 'right' },
  man: { id: 'man', name: '小满', role: '面包店学徒', color: '#ff85a8', side: 'left' },
  he: { id: 'he', name: '青禾', role: '花农', color: '#6fc87a', side: 'left' },
  xu: { id: 'xu', name: '阿絮', role: '裁缝铺常客', color: '#a884f3', side: 'left' },
  shi: { id: 'shi', name: '石头', role: '钓鱼佬', color: '#58b7f5', side: 'left' },
  nuo: { id: 'nuo', name: '小桃', role: '暖暖的小粉丝', color: '#ffa84a', side: 'left' },
  qi: { id: 'qi', name: '七弦', role: '云游诗人', color: '#7ea2ff', side: 'left' },
  dada: { id: 'dada', name: '达达', role: '花愿镇搭配师协会联络员', color: '#f08aa6', side: 'left' },
  nonoy: { id: 'nonoy', name: '诺诺伊', role: '愿望梦境仓库实习管理员', color: '#c9412f', side: 'left' },
  marques: { id: 'marques', name: '小马尔克斯', role: '马尔克斯服装店店员', color: '#d9783c', side: 'left' },
  giovanni: { id: 'giovanni', name: '乔万尼', role: '愿望翱翔纸手艺人 / 搭配师', color: '#8a6ad0', side: 'left' },
  laila: { id: 'laila', name: '莱拉', role: '拍照道具商人', color: '#c98f4a', side: 'left' },
};

export const SCENES = {
  plaza: { id: 'plaza', name: '星光喷泉广场', sub: '海风吹拂的小镇中心', bg: 'linear-gradient(165deg, #2d3758 0%, #4d456a 46%, #886176 100%)', accent: '#ffd86b' },
  cafe: { id: 'cafe', name: '甜心咖啡屋', sub: '焦糖与烘焙香气的街角', bg: 'linear-gradient(165deg, #3c2628 0%, #633c3a 50%, #996252 100%)', accent: '#ff9ebb' },
  bakery: { id: 'bakery', name: '麦香面包房', sub: '金黄麦穗与新砌石炉', bg: 'linear-gradient(165deg, #432c22 0%, #754b34 52%, #b57b4c 100%)', accent: '#ffc966' },
  farm: { id: 'farm', name: '晴风后院菜园', sub: '露水与泥土苏醒的地方', bg: 'linear-gradient(165deg, #223b30 0%, #376148 52%, #689461 100%)', accent: '#8be296' },
  flower: { id: 'flower', name: '花语小筑', sub: '四季花束与丝带香气', bg: 'linear-gradient(165deg, #35294d 0%, #584179 52%, #8d68a6 100%)', accent: '#d2b3ff' },
  dock: { id: 'dock', name: '悠然钓场', sub: '潮汐与银色鱼群的岸线', bg: 'linear-gradient(165deg, #1d3552 0%, #2d5980 52%, #4f88ab 100%)', accent: '#7bd3ff' },
  tailor: { id: 'tailor', name: '星梦裁缝铺', sub: '飞针走线与灵感画板', bg: 'linear-gradient(165deg, #422b38 0%, #6f4556 52%, #a86c68 100%)', accent: '#ffb770' },
  star: { id: 'star', name: '后山观星高坡', sub: '深夜里能听见星光的角落', bg: 'linear-gradient(165deg, #171c36 0%, #27315c 52%, #464e82 100%)', accent: '#9bb8ff' },
  crane: { id: 'crane', name: '千纸鹤起降坪', sub: '乘着海风飞向天际的停机坪', bg: 'linear-gradient(165deg, #2b3252 0%, #48547e 52%, #7a86ad 100%)', accent: '#ff9685' },
  home: { id: 'home', name: '暖暖的小屋与庭院', sub: '温馨木屋与晴风后院', bg: 'linear-gradient(165deg, #2d3b32 0%, #4a634e 52%, #7d996c 100%)', accent: '#a8e6a3' },
};

const L = (speaker, text, pose = 'idle', side = null) => ({ speaker, text, pose, side });

export const MAIN_STORY_ARC = {
  id: 'main',
  group: 'main',
  title: '花愿镇手账',
  subtitle: '主线物语 · 5 卷完整篇章',
  npcId: 'dada',
  color: '#ff85a8',
  where: '喷泉广场',
  loc: { x: 6, z: 4, zone: 'town', where: '喷泉广场' },
  desc: '随着达达的来信踏上花愿镇，用双手、衣摆与心愿，唤醒整座小镇的奇想回响。',
  chapters: [
    {
      id: 'main_1', title: '序卷 · 重逢与海风的来信', scene: 'plaza',
      req: { quest: 0 }, reward: { coins: 80 },
      summary: '初抵花愿镇，在星光喷泉前与达达、小满相遇，收下属于你的红顶木屋钥匙。',
      lines: [
        L('momo', '哇——暖暖快看！前面就是信上说的「花愿镇」了，连海风里都飘着烤曲奇和鲜花的味道！', 'cheer', 'right'),
        L('nikki', '阳光照在彩色木屋顶上亮晶晶的……不知道达达说的那栋带小院子的屋子在哪儿呢？', 'photo_happy', 'right'),
        L('dada', '暖暖！大喵！这边这边——我就知道你们乘今天早班的纸鹤船一定能赶上好天气！', 'wave', 'left'),
        L('man', '欢迎来到花愿镇！我是甜心咖啡屋的小满，刚烘好的黄油曲奇还热乎着，先尝一块垫垫肚子吧～', 'photo_greeting', 'left'),
        L('nikki', '谢谢小满，也谢谢达达帮我们联络落脚的小屋！', 'photo_curtsy', 'right'),
        {
          speaker: 'dada', pose: 'idle', side: 'left',
          text: '协会想在这里设立长期的「海湾搭配纪行站」。暖暖，你准备好开启在海湾的新生活了吗？',
          choices: [
            { label: '「我已经迫不及待想去逛逛四家店铺和小菜园了！」', reply: '哈哈，很有暖暖的干劲！先从家门口的菜地和街上的邻居认识起吧！', replyPose: 'cheer' },
            { label: '「先换一身合衬海风的衣服，再向大家正式问好！」', reply: '不愧是搭配师！海湾的居民们都很喜欢认真穿戴的客人呢。', replyPose: 'photo_heart' },
          ],
        },
        L('momo', '只要有热乎的面包和五花肉，本大喵随时准备开工！我们快去广场和后院转转吧！', 'cheer', 'right'),
      ],
    },
    {
      id: 'main_2', title: '第一卷 · 四铺烟火与第一桶噗灵', scene: 'cafe',
      req: { quest: 3, reqPeople: 1 }, reward: { coins: 120 },
      summary: '在街面店铺帮工、完成第一份居民委托，体会花愿镇用双手换取心意的日常。',
      lines: [
        L('man', '呼——今天的订单多亏暖暖帮忙！你看，吧台上的拉花和花筑的花束摆在一起，整条街都亮堂起来了。', 'cheer', 'left'),
        L('nikki', '原来小镇里的噗灵不仅是硬币，更像是大家互相搭一把手时留下的奇想温度呢。', 'photo_happy', 'right'),
        L('momo', '而且帮大家忙之后，口袋叮当作响的声音也超好听！', 'wave', 'right'),
        {
          speaker: 'man', pose: 'photo_greeting', side: 'left',
          text: '街坊们都在夸新来的邻居手巧又贴心。暖暖这几天在镇上忙活，最喜欢哪一种时光呀？',
          choices: [
            { label: '「喜欢在店里和大家一起配合、手忙脚乱却充满成就感的时刻。」', reply: '哈哈，听到烤箱叮的一声响，所有的疲惫都飞走啦！', replyPose: 'cheer' },
            { label: '「喜欢收工后在街角散步，听大家聊起各自的心愿。」', reply: '是呀，海湾不大，但每个人心里都揣着闪闪发光的故事呢。', replyPose: 'photo_heart' },
          ],
        },
        L('nikki', '不管多小的心愿，只要一件件去做，小院和小镇都会慢慢变成理想中的模样。', 'photo_star', 'right'),
      ],
    },
    {
      id: 'main_3', title: '第二卷 · 花愿镇的知心人', scene: 'flower',
      req: { quest: 6, totalIntimacy: 8 }, reward: { coins: 160 },
      summary: '与小镇居民们的来往日渐深厚，听见藏在日常寒暄背后的真心与秘密。',
      lines: [
        L('xu', '暖暖，你看温室里这株「星愿铃兰」——平时总是低着头，只有常来照顾它的人靠近，才会轻轻舒展花瓣。', 'photo_shy', 'left'),
        L('nikki', '就像镇上的大家一样呢。刚见面时客客气气，熟稔之后才会把心底最柔软的愿望说出口。', 'photo_heart', 'right'),
        L('momo', '比如有人偷偷给菜地写生长日记，还有谁每次看见暖暖换新衣服就两眼放光！', 'idle', 'right'),
        {
          speaker: 'xu', pose: 'idle', side: 'left',
          text: '因为大家都知道，暖暖不是匆匆路过的游客，而是愿意停下来倾听的朋友呀。',
          choices: [
            { label: '「大家的每一份委托与信任，我都会好好珍藏在手账里。」', reply: '有你这句话，今年海湾的花期一定会比往年更漫长。', replyPose: 'photo_happy' },
            { label: '「我从大家身上也学到了许多生活与搭配的灵感呢！」', reply: '互相照亮的心意，才是最美的花语呀。', replyPose: 'cheer' },
          ],
        },
        L('nikki', '走吧大喵，再去看看大家今天有什么新的心事需要我们搭把手！', 'wave', 'right'),
      ],
    },
    {
      id: 'main_4', title: '第三卷 · 麦香砖瓦与海湾远客', scene: 'bakery',
      req: { quest: 9, totalIntimacy: 16 }, reward: { coins: 220 },
      summary: '麦香面包房蓝图铺开，诺诺伊的巨大纸鹤降落，海湾迎来了热火朝天的建设期。',
      lines: [
        L('nonoy', '从纸鹤背上往下看，东边的建筑工地和广场连成了一片金灿灿的灯火，比航线图上画的还要热闹！', 'wave', 'left'),
        L('nikki', '小满筹备已久的麦香面包房，还有小镇的公共建设，都是大家一点点攒起砖瓦搭出来的。', 'photo_happy', 'right'),
        L('momo', '等面包房建成，本大喵申请担任第一任首席试吃官！', 'cheer', 'right'),
        {
          speaker: 'nonoy', pose: 'photo_salute', side: 'left',
          text: '愿望纸鹤能飞得平稳，靠的是每一颗咬合紧密的齿轮；而这座小镇能生机勃勃，靠的是暖暖把大家连在了一起。',
          choices: [
            { label: '「是每一个热爱这座小镇的人共同创造的奇迹。」', reply: '嗯！下次起风的时候，我们一定要一起坐着大纸鹤俯瞰整座海湾！', replyPose: 'cheer' },
            { label: '「只要心怀期待，荒芜的空地也能开出麦香与繁花。」', reply: '说得好！我会把这份勇气也折进新的领航纸鹤里。', replyPose: 'photo_heart' },
          ],
        },
        L('nikki', '距离海湾真正的盛景越来越近了，让我们继续加油吧！', 'photo_star', 'right'),
      ],
    },
    {
      id: 'main_5', title: '终卷 · 繁花与星光共鸣之夜', scene: 'star',
      req: { quest: 12, friends: 2 }, reward: { coins: 320 },
      summary: '当星光喷泉与心愿灯火一同点亮，所有的相遇、衣装与羁绊在夜空下化作永恒的诗篇。',
      lines: [
        L('qi', '听——海浪拍打栈桥的节拍、面包炉火的噼啪声、还有喷泉池底硬币轻撞的脆响，今晚终于合奏成了一首完整的歌。', 'photo_greeting', 'left'),
        L('nikki', '刚来海湾的时候，手账本还是空白的；现在每一页都夹满了大家送的花瓣、布样、食谱和照片。', 'photo_heart', 'right'),
        L('momo', '不知不觉，这里已经变成我们真正的家啦！', 'cheer', 'right'),
        {
          speaker: 'qi', pose: 'idle', side: 'left',
          text: '如果为这卷《花愿镇手账》写下一行题词，暖暖最想写下什么？',
          choices: [
            { label: '「愿每一件衣装都盛满海风，每一个日常都闪耀奇想。」', reply: '多美的诗句……我会把它谱进喷泉广场今晚的夜曲里。', replyPose: 'photo_happy' },
            { label: '「献给花愿镇的每一位朋友——我们的故事未完待续。」', reply: '是啊，只要海风还吹着，小镇的每一个清晨都是新的序章。', replyPose: 'cheer' },
          ],
        },
        L('nikki', '无论走多远，花愿镇永远都有一盏为我们亮着的灯。谢谢你，每一个温柔的日常！', 'photo_twirl', 'right'),
      ],
    },
  ],
};

export const RESIDENT_STORY_ARCS = [
  {
    id: 'man', group: 'resident', npcId: 'man', title: '麦香与焦糖的四季', subtitle: '小满 · 专属好感物语（全6章）',
    color: '#ff85a8', where: '甜心咖啡屋',
    desc: '总是把热可可和笑脸端给每一位客人的甜美少女，心里藏着一座开满金黄麦穗的面包工坊。',
    chapters: [
      {
        id: 'man_1', title: '第一章 · 第一杯热可可的温度', scene: 'cafe',
        req: { intimacy: 1 }, reward: { coins: 60, intimacy: 1 },
        summary: '初访甜心咖啡屋，小满用一杯撒着棉花糖的热可可接住了旅途的风尘。',
        lines: [
          L('man', '叮铃——欢迎光临甜心咖啡屋！暖暖，你袖口还沾着海风的潮气呢，快坐到靠窗的暖炉边！', 'wave', 'left'),
          L('nikki', '店里好香呀，是刚烘好的咖啡豆混着黄油曲奇的味道。', 'photo_happy', 'right'),
          L('momo', '吸溜——小满老板，刚才橱窗里那个焦糖布丁还有吗！', 'cheer', 'right'),
          {
            speaker: 'man', pose: 'photo_greeting', side: 'left',
            text: '早就给你们留好啦！这杯特调热可可，暖暖想在顶上加点什么小点缀？',
            choices: [
              { label: '「加一朵烤得微焦的棉花糖云朵吧！」', reply: '好嘞！融化在热可可里甜丝丝的，最配甜美风的穿搭啦！', replyPose: 'cheer' },
              { label: '「撒一点肉桂粉与碎杏仁，暖胃又提神～」', reply: '哇，是行家的喝法呢！香气一下子就立体起来了！', replyPose: 'photo_heart' },
            ],
          },
          L('nikki', '喝下一口整个人都暖和起来了，以后我常来店里给你搭把手！', 'photo_happy', 'right'),
        ],
      },
      {
        id: 'man_2', title: '第二章 · 草莓糖霜与甜味笔记', scene: 'cafe',
        req: { intimacy: 2, reqs: 1 }, reward: { coins: 80, intimacy: 1 },
        summary: '帮小满完成食材筹备，发现她围裙口袋里那本记满全镇口味偏好的厚厚手账。',
        lines: [
          L('man', '太及时了暖暖！你送来的新鲜食材刚进厨房，整个后厨都活过来了！', 'cheer', 'left'),
          L('nikki', '咦，小满，你吧台底下这本贴满草莓贴纸的册子是什么呀？', 'idle', 'right'),
          L('man', '嘿嘿，被你发现了……这是我的《海湾甜味备忘录》：干完农活的要三分糖冰美式，夜里路过的要温牛奶加蜂蜜。', 'photo_shy', 'left'),
          {
            speaker: 'nikki', pose: 'photo_heart', side: 'right',
            text: '原来每个人不说出口的习惯，小满全都悄悄记在心里了。',
            choices: [
              { label: '「那我和大喵的那一页写着什么呀？」', reply: '写着：暖暖喜欢花果香气的茶点，大喵看到双倍肉松卷眼睛会变成星星！', replyPose: 'photo_happy' },
              { label: '「那小满自己最喜欢什么口味呢？」', reply: '我呀……最喜欢大家喝完第一口时眉毛舒展开来的那个瞬间！', replyPose: 'cheer' },
            ],
          },
          L('momo', '决定了！以后谁敢说小满的甜点不好吃，本大喵第一个不同意！', 'cheer', 'right'),
        ],
      },
      {
        id: 'man_3', title: '第三章 · 午后高分营业狂想', scene: 'cafe',
        req: { intimacy: 4, reqs: 1 }, reward: { coins: 100, intimacy: 1 },
        summary: '面对蜂拥而至的午后茶客，与小满默契配合，守住咖啡屋的招牌笑容。',
        lines: [
          L('man', '呼、呼……刚才那一波客流真是太惊险了！要不是暖暖眼疾手快递上托盘，我的拉花差点就晃成小猫咪了！', 'work', 'left'),
          L('nikki', '小猫拉花其实也很可爱呀！而且小满在吧台后面转圈递杯子的样子，简直像在跳圆舞曲。', 'photo_twirl', 'right'),
          {
            speaker: 'man', pose: 'photo_greeting', side: 'left',
            text: '说真的，以前只有我一个人看店时，忙起来常常忘了抬头看窗外的夕阳。现在有你在身边，连忙碌都变成了开心的节奏！',
            choices: [
              { label: '「我们可是黄金搭档，下次冲击更高营业额！」', reply: '嗯！有暖暖镇场，再多客人我也不怕啦！', replyPose: 'cheer' },
              { label: '「再忙也要记得给自己留一杯下午茶的时间呀。」', reply: '听你的！今天打烊后，我们就坐在露台看晚霞！', replyPose: 'photo_heart' },
            ],
          },
          L('nikki', '看着大家捧着点心心满意足离开的背影，真是最棒的奖励。', 'photo_happy', 'right'),
        ],
      },
      {
        id: 'man_4', title: '第四章 · 抽屉深处的面包房蓝图', scene: 'bakery',
        req: { intimacy: 6, reqs: 2 }, reward: { coins: 120, intimacy: 1 },
        summary: '打烊后的咖啡屋里，小满展开了那张边角磨毛的麦香面包房图纸。',
        lines: [
          L('man', '暖暖，其实……在开咖啡屋之前，我一直有个更大的梦想。你看这张图纸——', 'photo_shy', 'left'),
          L('nikki', '「麦香面包房」？上面画着大大的石砌烤炉、发酵木架，还有暖橙色的遮阳篷！', 'idle', 'right'),
          L('man', '小镇东边那块空地闲置好久了。我想在那里建一座真正的面包工坊，每天清晨五点就让整座小镇被热腾腾的麦香叫醒。', 'work', 'left'),
          {
            speaker: 'nikki', pose: 'photo_star', side: 'right',
            text: '只是建起一座新工坊需要不少资金与心血，小满一直在为此悄悄攒噗灵吧？',
            choices: [
              { label: '「别担心，东边的建筑工地我们一起来出资建设！」', reply: '暖暖……！有你这句话，我觉得烤炉里的火苗已经燃起来了！', replyPose: 'cheer' },
              { label: '「从地基到第一炉可颂，我和大喵都会陪你见证！」', reply: '拉钩！第一炉出炉的黄金牛角包，一定先分给你们！', replyPose: 'photo_heart' },
            ],
          },
          L('momo', '为了每天早晨刚出炉的牛角包，面包房工程必须提上日程！', 'cheer', 'right'),
        ],
      },
      {
        id: 'man_5', title: '第五章 · 凌晨四点的第一炉微光', scene: 'bakery',
        req: { intimacy: 8, reqs: 2 }, reward: { coins: 150, intimacy: 1 },
        summary: '成为小满无话不谈的挚友，在黎明前的烤炉火光中分享彼此最珍贵的心意。',
        lines: [
          L('man', '揉面团的时候不能急，要顺着麦粉的脾气轻轻呼吸……就像和最重要的人相处一样。', 'work', 'left'),
          L('nikki', '看烤炉里的面团一点点鼓起来、变成金黄色，真的好有治愈感。', 'photo_happy', 'right'),
          {
            speaker: 'man', pose: 'photo_heart', side: 'left',
            text: '暖暖，谢谢你不仅帮我跑腿送货，还把我的梦想当成自己的事一样上心。能和你成为好朋友，是我今年最甜的奇遇！',
            choices: [
              { label: '「小满的笑容，本来就是小镇最甜的招牌呀。」', reply: '呜……被你夸得我脸比烤炉还要烫了！', replyPose: 'photo_shy' },
              { label: '「以后无论研制什么新配方，我永远是你的第一位品鉴官。」', reply: '一言为定！这枚特制的「黄金麦穗纪念章」请你收下！', replyPose: 'cheer' },
            ],
          },
          L('nikki', '叮——听，第一炉面包出炉了！去迎接清晨的第一缕阳光吧！', 'photo_twirl', 'right'),
        ],
      },
      {
        id: 'man_6', title: '第六章 · 满街麦香与不散的茶会', scene: 'bakery',
        req: { intimacy: 10, reqs: 3 }, reward: { coins: 200, intimacy: 1 },
        summary: '小满故事终章：当咖啡香与麦香交织在花愿镇上空，属于你们的甜蜜日常才刚刚开始。',
        lines: [
          L('man', '暖暖快看！今天镇上的大家都聚在露台长桌旁，连平时最害羞的那位和夜猫子都来尝新烤的蜂蜜吐司了！', 'cheer', 'left'),
          L('nikki', '这就是小满梦想中的画面吧——没有人是孤单的食客，每一份刚出炉的温暖都有人分享。', 'photo_heart', 'right'),
          L('momo', '这盘特制焦糖奶油酥皮卷简直是神作！本大喵宣布可以载入海湾史册！', 'cheer', 'right'),
          {
            speaker: 'man', pose: 'photo_greeting', side: 'left',
            text: '不管未来暖暖去往多远的奇迹大陆，只要回到花愿镇，吧台最靠窗的位置永远为你留着热可可。',
            choices: [
              { label: '「无论走多远，闻到这股麦香我就会找回来！」', reply: '嗯！只要烤炉还亮着，小满就一直在这里等你回家！', replyPose: 'photo_heart' },
              { label: '「来，为我们主理人小满干一杯热可可！」', reply: '干杯——愿我们的每一天都像刚出炉的面包一样蓬松香甜！', replyPose: 'cheer' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'he', group: 'resident', npcId: 'he', title: '晴风与泥土的诗行', subtitle: '青禾 · 专属好感物语（全6章）',
    color: '#6fc87a', where: '晴风菜园',
    desc: '戴着草帽、熟知每一株作物脾气的清爽园艺师，相信土地从不辜负流下的每一滴汗水。',
    chapters: [
      {
        id: 'he_1', title: '第一章 · 沾着晨露的种子袋', scene: 'farm',
        req: { intimacy: 1 }, reward: { coins: 60, intimacy: 1 },
        summary: '在菜地边初遇青禾，学习倾听泥土与嫩芽苏醒的声音。',
        lines: [
          L('he', '早啊暖暖！刚翻过的泥土还带着夜露的凉气，你看这几粒向日葵和草莓种子，颗粒多饱满。', 'wave', 'left'),
          L('nikki', '青禾早！看你打理的田垄整整齐齐的，连杂草都像排好了队一样。', 'photo_happy', 'right'),
          {
            speaker: 'he', pose: 'work', side: 'left',
            text: '哈哈，庄稼人没别的巧劲，就是肯蹲下来听土地说话。暖暖下地时喜欢什么样的节奏？',
            choices: [
              { label: '「喜欢一格格亲手浇水，看嫩芽慢慢探出头来。」', reply: '对极了！亲手浇灌过的作物，结出来的果子都格外甜。', replyPose: 'cheer' },
              { label: '「换上一身利落的清爽工作服，和大喵一起大干一场！」', reply: '清爽利落最适合田间劳作了，小心别让泥点沾到裙摆上！', replyPose: 'photo_happy' },
            ],
          },
          L('momo', '放心！浇水的事本大喵也很拿手——只要别让我拔草就行！', 'wave', 'right'),
        ],
      },
      {
        id: 'he_2', title: '第二章 · 叶脉里的天气预报', scene: 'farm',
        req: { intimacy: 2, reqs: 1 }, reward: { coins: 80, intimacy: 1 },
        summary: '交付第一份田间作物委托，见识青禾观测风向与叶片湿度的小绝活。',
        lines: [
          L('he', '成色真棒！你看这叶片边缘挺括、果蒂鲜绿，说明浇水和采收的时机都卡得刚刚好。', 'cheer', 'left'),
          L('nikki', '都是照着青禾教的窍门做的。刚才看你一直望着西边的云，是要变天了吗？', 'idle', 'right'),
          L('he', '海风里带着一点咸湿的暖意，南瓜藤的卷须也在往内收——今晚会有一场刚刚好的润苗小雨。', 'photo_greeting', 'left'),
          {
            speaker: 'nikki', pose: 'photo_happy', side: 'right',
            text: '青禾简直像会和植物对话的魔法师一样！',
            choices: [
              { label: '「下次观察田地时，也带我一起做田间笔记吧！」', reply: '好啊！多一双细心的眼睛，菜园里的植物肯定更高兴。', replyPose: 'cheer' },
              { label: '「有青禾把关，感觉后院的收成稳如泰山呢。」', reply: '哈哈，只要你随时需要种子和经验，尽管来找我！', replyPose: 'photo_salute' },
            ],
          },
        ],
      },
      {
        id: 'he_3', title: '第三章 · 拔节生长的月光田垄', scene: 'farm',
        req: { intimacy: 4, reqs: 1 }, reward: { coins: 100, intimacy: 1 },
        summary: '傍晚巡视农田，听青禾讲述他为何离开热闹城邦、定居花愿镇。',
        lines: [
          L('he', '以前我在大城邦的温室研究所待过，那里什么都靠刻度表，却闻不到真正被阳光晒暖的泥土味。', 'idle', 'left'),
          L('nikki', '所以在花愿镇看到这片向阳坡地时，你就决定留下来了吗？', 'idle', 'right'),
          {
            speaker: 'he', pose: 'photo_greeting', side: 'left',
            text: '是啊。这里的海风不急不躁，种下的每一颗麦粒都能变成炉子里的面包、变成花篮边的绿叶。',
            choices: [
              { label: '「每一份收成都连着镇上大家的笑脸，真好。」', reply: '没错！看到你把后院打理得这么热闹，我就知道自己没选错地方。', replyPose: 'cheer' },
              { label: '「土地会记住认真对待它的人，我们也会记住青禾的照顾。」', reply: '嘿，突然这么郑重，倒让我有点不好意思了。', replyPose: 'photo_shy' },
            ],
          },
          L('nikki', '等这一季作物熟透了，我们就用自己种的果蔬办一场丰收野餐吧！', 'photo_happy', 'right'),
        ],
      },
      {
        id: 'he_4', title: '第四章 · 狂风夜的护苗行动', scene: 'farm',
        req: { intimacy: 6, reqs: 2 }, reward: { coins: 120, intimacy: 1 },
        summary: '海湾突遇阵风，与青禾并肩加固瓜架，守护即将成熟的珍贵作物。',
        lines: [
          L('he', '把这根竹篾斜撑在迎风面——好，系紧！暖暖，递给我那捆麻绳！', 'work', 'left'),
          L('nikki', '给！这边的番茄藤和玫瑰苗也都用挡风布拢好了，一株都没有折断！', 'work', 'right'),
          {
            speaker: 'he', pose: 'cheer', side: 'left',
            text: '呼——风势小下来了！原本以为今晚要熬个通宵，没想到暖暖二话不说就冲进菜地陪我一起抢修。',
            choices: [
              { label: '「这些作物也是我们共同的心血，当然要一起守住！」', reply: '说得好！经过这场风雨的果子，明天一定会甜上加甜！', replyPose: 'cheer' },
              { label: '「看，云层散开之后，叶片上的水珠都在闪光呢。」', reply: '是啊，风雨过后的晴空，总是最让人安心。', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'he_5', title: '第五章 · 奇迹硕果与草帽勋章', scene: 'farm',
        req: { intimacy: 8, reqs: 2 }, reward: { coins: 150, intimacy: 1 },
        summary: '后院迎来惊人的丰收甚至长出巨大作物，与青禾结下深厚的田园挚友之谊。',
        lines: [
          L('he', '不得了……暖暖，你看这田里的长势，连我都快要向你请教种植秘诀了！', 'cheer', 'left'),
          L('momo', '那是！也不看看是谁每天在田边巡逻督促浇水！', 'cheer', 'right'),
          {
            speaker: 'he', pose: 'photo_heart', side: 'left',
            text: '这枚我亲手编的麦秆风车挂坠送给你。在农人眼里，愿意弯下腰和自己一起踩进泥土里的人，就是一辈子的好朋友。',
            choices: [
              { label: '「谢谢青禾！我会把它挂在园艺工具包最显眼的地方！」', reply: '哈哈，那下次起风的时候，它就会替我给你加油！', replyPose: 'photo_happy' },
              { label: '「以后的春耕秋收，我们的田垄还要一直并排种下去！」', reply: '一言为定！只要有你在，海湾就没有荒芜的季节！', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'he_6', title: '第六章 · 四季晴风的丰收礼赞', scene: 'farm',
        req: { intimacy: 10, reqs: 3 }, reward: { coins: 200, intimacy: 1 },
        summary: '青禾故事终章：在金黄与翠绿交织的田野间，与大地立下生生不息的约定。',
        lines: [
          L('he', '春天的草莓、夏天的蓝莓、秋天的金色麦浪……暖暖，你看这一整排装满果蔬的木箱，简直像把四季的阳光都攒起来了。', 'photo_greeting', 'left'),
          L('nikki', '以前总觉得奇迹在遥不可及的远方，现在才明白，一颗种子破土而出的力量就是最踏实的奇迹。', 'photo_heart', 'right'),
          {
            speaker: 'he', pose: 'idle', side: 'left',
            text: '歇会儿吧，大功臣。尝尝这颗刚摘下、还带着阳光温度的果实？',
            choices: [
              { label: '「清甜多汁！这是整座花愿镇最棒的味道！」', reply: '因为里面有一半是阳光，另一半是暖暖的用心呀。', replyPose: 'photo_heart' },
              { label: '「明年、后年，我们还要一起种出更多惊喜！」', reply: '嗯！无论哪个季节，晴风菜园永远为你留着最向阳的一排田垄。', replyPose: 'cheer' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'xu', group: 'resident', npcId: 'xu', title: '花影与心语的标本', subtitle: '阿絮 · 专属好感物语（全6章）',
    color: '#a884f3', where: '花语小筑',
    desc: '说话轻声细语的花语小筑店主，用花束与丝带替害羞的人们传达未尽的心意。',
    chapters: [
      {
        id: 'xu_1', title: '第一章 · 窗台边的浅紫风信子', scene: 'flower',
        req: { intimacy: 1 }, reward: { coins: 60, intimacy: 1 },
        summary: '走进香气氤氲的花语小筑，与略带羞怯却温柔细致的阿絮初次交谈。',
        lines: [
          L('xu', '啊……欢迎光临花语小筑。小心脚下，这一桶白玫瑰刚剪完刺，还没来得及收进花架呢。', 'photo_shy', 'left'),
          L('nikki', '打扰啦阿絮！店里的配色好温柔，像把晚霞和晨雾都装进了玻璃瓶里。', 'photo_happy', 'right'),
          {
            speaker: 'xu', pose: 'photo_greeting', side: 'left',
            text: '谢谢你……我不太擅长招呼客人，总担心自己说错话，只好让花朵替我向大家问好。暖暖喜欢哪一种花束？',
            choices: [
              { label: '「喜欢带着露珠、淡雅又有书卷气的紫色花束。」', reply: '和我想的一样呢！典雅的色调最衬暖暖安静微笑的时候了。', replyPose: 'photo_heart' },
              { label: '「喜欢把不同季节的小野花混搭在一起的自然感！」', reply: '充满生命力的混搭……听起来就让人心情明朗起来了。', replyPose: 'photo_happy' },
            ],
          },
          L('nikki', '阿絮慢慢说就好，我很喜欢花筑里这种静谧舒服的氛围呢。', 'photo_curtsy', 'right'),
        ],
      },
      {
        id: 'xu_2', title: '第二章 · 未署名的感恩花篮', scene: 'flower',
        req: { intimacy: 2, reqs: 1 }, reward: { coins: 80, intimacy: 1 },
        summary: '帮阿絮分拣花材与完成委托，得知小镇居民们借花传情的温暖轶事。',
        lines: [
          L('xu', '暖暖，谢谢你帮我备齐这些花材。你看这一束铃兰配满天星，是钓场那位托我包好放在咖啡屋门口的，说是谢人家常往码头送热姜茶。', 'idle', 'left'),
          L('momo', '哇，平时看那位闷不吭声只顾钓鱼，原来这么讲究！', 'cheer', 'right'),
          {
            speaker: 'xu', pose: 'photo_shy', side: 'left',
            text: '海湾的大家都有点害羞，不好意思当面道谢，就会来找我配一束花。看到花束被收下，我也像跟着松了一口气。',
            choices: [
              { label: '「阿絮就像是整座小镇的温柔信使呀。」', reply: '信使吗……听到你这么说，我觉得手里的剪刀都变轻快了。', replyPose: 'photo_happy' },
              { label: '「那我也想订一束花，送给每天认真包花的阿絮！」', reply: '诶？！送、送给我的吗？我的脸好像一下子烧起来了……', replyPose: 'photo_shy' },
            ],
          },
        ],
      },
      {
        id: 'xu_3', title: '第三章 · 干花书签与家居美学', scene: 'flower',
        req: { intimacy: 4, reqs: 1 }, reward: { coins: 100, intimacy: 1 },
        summary: '与阿絮探讨花艺与小屋布置的灵感，将自然花香引入日常生活。',
        lines: [
          L('xu', '凋谢前的花瓣如果压进书页里，就能把这一季的颜色留住。暖暖平时布置屋子时，会用鲜花做点缀吗？', 'photo_greeting', 'left'),
          L('nikki', '会呀！在窗边放一瓶小苍兰，或者在茶几上摆一盆绿植，整个房间都会变得有呼吸感。', 'photo_happy', 'right'),
          {
            speaker: 'xu', pose: 'photo_heart', side: 'left',
            text: '真想去参观一下暖暖布置的小屋……一定像你身上的搭配一样，处处都藏着温柔的巧思。',
            choices: [
              { label: '「随时欢迎阿絮来家里喝茶，我还留了花瓶等你插花呢！」', reply: '嗯！下次休假，我一定捧着最新鲜的绣球花去敲门！', replyPose: 'cheer' },
              { label: '「我们还可以一起设计一套『花房下午茶』主题的房间！」', reply: '光是想象那个画面，就已经觉得花香扑鼻了呢。', replyPose: 'photo_happy' },
            ],
          },
        ],
      },
      {
        id: 'xu_4', title: '第四章 · 温室夜雨与迟开的月见草', scene: 'flower',
        req: { intimacy: 6, reqs: 2 }, reward: { coins: 120, intimacy: 1 },
        summary: '在雨夜的玻璃花房里守候迟迟不肯绽放的月见草，解开阿絮心底的不安。',
        lines: [
          L('xu', '暖暖……这株为庆典培育的星瓣月见草，花苞已经合拢三天了。是不是我太笨拙，才没能照顾好它？', 'sad', 'left'),
          L('nikki', '别自责阿絮，你看它的茎叶依然翠绿饱满，它只是在等一个最安心的时刻。我们把提灯调暗一点，静静陪它一会儿吧。', 'photo_heart', 'right'),
          L('xu', '……啊！暖暖快看，最外层的花瓣动了一下，像是在对我们眨眼睛！', 'cheer', 'left'),
          {
            speaker: 'nikki', pose: 'photo_happy', side: 'right',
            text: '淡淡的银紫色荧光漫出来了……原来有些花和人一样，不需要催促，只需要温柔的陪伴。',
            choices: [
              { label: '「阿絮也是这样呀，安静却有着最持久的力量。」', reply: '谢谢你暖暖……和你在一起的时候，我从来不会觉得孤单。', replyPose: 'photo_heart' },
              { label: '「这朵花为你而开，证明你的心意它全都收到了。」', reply: '嗯！这是我见过最美的一次花开。', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'xu_5', title: '第五章 · 缎带系住的挚友花语', scene: 'flower',
        req: { intimacy: 8, reqs: 2 }, reward: { coins: 150, intimacy: 1 },
        summary: '阿絮不再躲在花束后面，亲手为暖暖系上代表知己花语的香氛丝带。',
        lines: [
          L('xu', '以前我总觉得，把心意藏在花语里最安全。可是面对暖暖，我想亲口把感激和喜欢说出来。', 'photo_greeting', 'left'),
          L('nikki', '阿絮现在的眼神又亮又坚定，比店里任何一朵盛开的花都要耀眼呢！', 'photo_happy', 'right'),
          {
            speaker: 'xu', pose: 'photo_heart', side: 'left',
            text: '这束用白桔梗、紫罗兰与香豌豆扎成的花束，花语是「永不褪色的知己」。暖暖，谢谢你走进我的世界。',
            choices: [
              { label: '「我会把这根香氛丝带珍藏在衣橱最中间的格子里！」', reply: '每当闻到这股淡紫色的花香，就代表阿絮在为你祝福哦。', replyPose: 'photo_happy' },
              { label: '「以后无论什么季节，我们都要一起去山坡采风看花！」', reply: '好！哪怕不说话只是并肩坐着，也是最美好的时光。', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'xu_6', title: '第六章 · 繁花不落的海湾长卷', scene: 'flower',
        req: { intimacy: 10, reqs: 3 }, reward: { coins: 200, intimacy: 1 },
        summary: '阿絮故事终章：完成《花愿镇百花图谱》，让四季芬芳常驻心间。',
        lines: [
          L('xu', '最后一页标本也压制完成了！从春日的樱草到冬夜的雪绒花，这本图谱里每一页都有暖暖陪我寻找花材的脚印。', 'cheer', 'left'),
          L('momo', '还有本大喵帮忙追蝴蝶的功劳！虽然最后蝴蝶飞走了！', 'wave', 'right'),
          {
            speaker: 'xu', pose: 'photo_heart', side: 'left',
            text: '花期或许有尽头，但我们一起度过的每一个清晨与黄昏，都已经在这座温室里生根发芽了。',
            choices: [
              { label: '「愿花语小筑的芬芳，永远飘荡在海湾的每一条街巷。」', reply: '只要暖暖还在小镇，这里就永远有为你盛开的第一朵花。', replyPose: 'photo_heart' },
              { label: '「翻开新的一页吧，我们的花季还会继续！」', reply: '嗯！下一册花谱的第一朵花，我们现在就去挑！', replyPose: 'cheer' },
            ],
          },
        ],
      },
    ],
  },
];

RESIDENT_STORY_ARCS.push(
  {
    id: 'shi', group: 'resident', npcId: 'shi', title: '潮汐与银鳞的守望', subtitle: '石头 · 专属好感物语（全6章）',
    color: '#58b7f5', where: '悠然钓场',
    desc: '常年守在南岸木栈桥上的酷帅钓客，话不多却把整片海湾的暗流与鱼讯记在心里。',
    chapters: [
      {
        id: 'shi_1', title: '第一章 · 栈桥尽头的浮标', scene: 'dock',
        req: { intimacy: 1 }, reward: { coins: 60, intimacy: 1 },
        summary: '在海风猎猎的南岸码头初遇石头，领略「心静自然抓稳」的海湾寻宝哲学。',
        lines: [
          L('shi', '嘘——脚步放轻点。栈桥桩子底下那条银背海鲈刚游过来试探浮标。', 'fish', 'left'),
          L('nikki', '（屏住呼吸，和大喵一起蹑手蹑脚地停在木板边）', 'idle', 'right'),
          L('shi', '……哗啦！哈，金爪抓稳了！成色不错。你就是新搬来海湾的暖暖吧？眼神很稳，是个掌钩寻宝的好苗子。', 'cheer', 'left'),
          {
            speaker: 'shi', pose: 'idle', side: 'left',
            text: '很多人觉得守海湾是傻等，其实水面下的潮汐每分每秒都在说话。你掌钩的时候在想什么？',
            choices: [
              { label: '「盯着波光粼粼的海面，觉得整个人都安静下来了。」', reply: '嗯，能沉得住气，大海就不会让你空手回去。', replyPose: 'photo_salute' },
              { label: '「在想下一竿会不会钓起从来没见过的稀有大鱼！」', reply: '哈哈，有野心！码头深水区可藏着不少大家伙呢。', replyPose: 'cheer' },
            ],
          },
          L('momo', '只要钓上来的鱼能做成香煎鱼排，本大喵愿意在岸边安静坐满十分钟！', 'cheer', 'right'),
        ],
      },
      {
        id: 'shi_2', title: '第二章 · 海风、姜茶与潮汐表', scene: 'dock',
        req: { intimacy: 2, reqs: 1 }, reward: { coins: 80, intimacy: 1 },
        summary: '完成石头的海湾寻宝委托，见识他那本记满二十年潮汐水文的防水皮面笔记本。',
        lines: [
          L('shi', '干得漂亮！黄金抓钩下潜和卷线的时机拿捏得越来越准了，连老船长都未必有你这眼力。', 'photo_salute', 'left'),
          L('nikki', '多亏石头借我的寻宝磁铁！咦，石头木箱上放着的指南针和册子，是在记录水文吗？', 'photo_happy', 'right'),
          {
            speaker: 'shi', pose: 'idle', side: 'left',
            text: '我表面上是钓鱼，其实是替来往海湾的船只和纸鹤航线盯梢风浪。哪天涨大潮、哪天有暗流，都记在上面。',
            choices: [
              { label: '「原来石头是整座花愿镇的海岸守望者！」', reply: '咳……什么守望者，只是顺手记两笔罢了。', replyPose: 'photo_shy' },
              { label: '「怪不得每次起风前，石头都会提醒大家收好岸边的东西。」', reply: '居然被你注意到了。海湾平安，我才能安心钓鱼嘛。', replyPose: 'photo_happy' },
            ],
          },
        ],
      },
      {
        id: 'shi_3', title: '第三章 · 雾中航标与旧船锚', scene: 'dock',
        req: { intimacy: 4, reqs: 1 }, reward: { coins: 100, intimacy: 1 },
        summary: '听石头聊起年轻时远航的经历，理解他为何最终选择停泊在花愿镇。',
        lines: [
          L('shi', '看码头边那口生锈的旧铁锚了吗？那是我年轻时跑远洋商船留下的纪念。', 'idle', 'left'),
          L('nikki', '石头以前去过很多遥远的海域吗？', 'idle', 'right'),
          {
            speaker: 'shi', pose: 'photo_greeting', side: 'left',
            text: '见过暴风雨里三层楼高的海浪，也见过极夜里发蓝光的冰海。但走遍了那么多港口，只有花愿镇的灯火最让人想停下来歇脚。',
            choices: [
              { label: '「因为这里有热可可、有花香，还有惦记你的人呀。」', reply: '是啊，再酷的水手，终究也需要一个温暖的港湾。', replyPose: 'photo_heart' },
              { label: '「现在的石头，已经是这片港湾最可靠的锚了！」', reply: '哈哈，这句话我爱听！来，今天教你深水重宝稳拉技巧！', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'shi_4', title: '第四章 · 满潮之夜的黄金光影', scene: 'dock',
        req: { intimacy: 6, reqs: 2 }, reward: { coins: 120, intimacy: 1 },
        summary: '在秋季大潮的傍晚与石头并肩出航掌钩，追踪传说中游经海湾的「月光锦鲤」。',
        lines: [
          L('shi', '来了！看海面那圈金色的涟漪——是只有大潮傍晚才会靠近栈桥的传说鱼影！', 'reel', 'left'),
          L('nikki', '抓钩缆索绷得好紧！石头，我在旁边帮你打亮提灯照清水下瞄准线！', 'work', 'right'),
          {
            speaker: 'shi', pose: 'cheer', side: 'left',
            text: '起——！看这身金银交错的鳞片，在夕阳底下简直像把整片晚霞披在了身上！',
            choices: [
              { label: '「太壮观了！这绝对是图鉴里最闪耀的一笔！」', reply: '这可是我们两个人配合才钓上来的战利品，荣耀归你一半！', replyPose: 'photo_salute' },
              { label: '「拍下纪念照之后，让它带着我们的祝福游回大海吧！」', reply: '正合我意！真正的钓客，敬畏大海里的每一个传奇。', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'shi_5', title: '第五章 · 双人并肩的海岸线', scene: 'dock',
        req: { intimacy: 8, reqs: 2 }, reward: { coins: 150, intimacy: 1 },
        summary: '获得石头的最高认可，收下他亲手打磨的浮木徽章，成为栈桥上的最佳拍档。',
        lines: [
          L('shi', '以前这座栈桥上只有我一个人的影子。现在身边多了你和大喵，连海鸥叫声都比以前欢快了。', 'photo_greeting', 'left'),
          L('momo', '那是因为我每次来都会分半块鱼干给那只最胖的海鸥！', 'wave', 'right'),
          {
            speaker: 'shi', pose: 'photo_heart', side: 'left',
            text: '这块被海水冲刷了十年的白浮木，我雕成了一枚小船锚送给你。暖暖，你是我见过最酷、也最温柔的搭档。',
            choices: [
              { label: '「谢谢石头！带着它，不管遇到什么风浪都不会迷航！」', reply: '没错，只要看到码头上的提灯，就顺着光回来吧。', replyPose: 'photo_salute' },
              { label: '「下次我们比一局看谁先钓上五条大鱼！」', reply: '随时奉陪！输的人请客吃甜心咖啡屋的海盐牛角包！', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'shi_6', title: '第六章 · 潮起潮落的永恒航标', scene: 'dock',
        req: { intimacy: 10, reqs: 3 }, reward: { coins: 200, intimacy: 1 },
        summary: '石头故事终章：当海湾图鉴圆满点亮，潮声与友情在悠然钓场久久回荡。',
        lines: [
          L('shi', '翻开你的垂钓记录看看吧——从浅滩小鱼到深海奇珍，整片花愿镇的水域都已经没有秘密能瞒过你了。', 'cheer', 'left'),
          L('nikki', '这每一竿的收获里，都有石头在岸边耐心指点的身影呢。', 'photo_heart', 'right'),
          {
            speaker: 'shi', pose: 'idle', side: 'left',
            text: '大海每天都在涨落，但栈桥不会走，我也不会走。只要你想吹海风、想听潮声，随时来老地方找我。',
            choices: [
              { label: '「悠然钓场的第二把钓椅，永远属于我！」', reply: '哈哈，早就给你留着专座了，谁来也不让！', replyPose: 'cheer' },
              { label: '「愿我们的友谊像海湾的灯塔一样，永远明亮。」', reply: '嗯，风平浪静，岁岁平安！', replyPose: 'photo_salute' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'nuo', group: 'resident', npcId: 'nuo', title: '飞针走线的追光日记', subtitle: '小桃 · 专属好感物语（全6章）',
    color: '#ffa84a', where: '星梦裁缝铺',
    desc: '元气满满的裁缝铺学徒兼暖暖头号小粉丝，梦想用双手缝制出能让人自信发光的衣裳。',
    chapters: [
      {
        id: 'nuo_1', title: '第一章 · 躲在布匹后面的闪亮目光', scene: 'tailor',
        req: { intimacy: 1 }, reward: { coins: 60, intimacy: 1 },
        summary: '在裁缝铺门口偶遇满脸通红的小桃，收获海湾第一位元气小迷妹。',
        lines: [
          L('nuo', '哇啊啊——是暖暖本尊！那个，你今天穿的这身搭配，针脚和配饰的呼应简直完美到发光！', 'cheer', 'left'),
          L('nikki', '你好呀！你是星梦裁缝铺的小桃对不对？你头上的黄色蝴蝶结也很有活力呢！', 'photo_happy', 'right'),
          {
            speaker: 'nuo', pose: 'photo_shy', side: 'left',
            text: '被、被偶像夸奖了！我叫小桃，正在裁缝铺学打版！那个……平时你在街上走的时候，我可以悄悄跟在后面观察穿搭灵感吗？',
            choices: [
              { label: '「不用悄悄跟在后面，直接并排走一起聊穿搭吧！」', reply: '真的吗？！太幸福了！我要把今天记进我的《追光手账》第一页！', replyPose: 'cheer' },
              { label: '「当然可以！以后我去裁缝铺做衣服，还要请小桃多指教呢！」', reply: '包在我身上！穿针引线和熨烫布料我可熟练啦！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'nuo_2', title: '第二章 · 满页涂鸦的灵感速写本', scene: 'tailor',
        req: { intimacy: 2, reqs: 1 }, reward: { coins: 80, intimacy: 1 },
        summary: '完成小桃的风格穿搭与裁缝委托，翻看她画满裙摆与蝴蝶结的设计草稿。',
        lines: [
          L('nuo', '太好看啦！暖暖一换上这套衣服，我脑子里卡了三天的领口设计一下子就通了！', 'cheer', 'left'),
          L('momo', '刷刷刷——小桃画速写的速度简直比我吃烤肉还快！', 'wave', 'right'),
          {
            speaker: 'nuo', pose: 'work', side: 'left',
            text: '你看，我把暖暖在咖啡屋、在花房、在码头的样子都画成了小插画。不同的场景搭配不同的色彩，就像有奇想力在流动一样！',
            choices: [
              { label: '「小桃对色彩的直觉好敏锐，每一张都画得好有神采！」', reply: '嘿嘿，因为模特太耀眼了嘛！我还要继续努力练画工！', replyPose: 'photo_happy' },
              { label: '「下次我们把这些草图真的裁剪缝制成衣服吧！」', reply: '嗯！！等我的手艺再精进一点，一定要亲手为暖暖做一件新衣！', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'nuo_3', title: '第三章 · 歪扭针脚与不服输的剪刀', scene: 'tailor',
        req: { intimacy: 4, reqs: 1 }, reward: { coins: 100, intimacy: 1 },
        summary: '打烊后的裁缝铺里，安慰因为复杂蕾丝滚边频频返工而沮丧的小桃。',
        lines: [
          L('nuo', '呜……明明在纸上画得很顺利，为什么一到真丝拼接蕾丝的时候，车缝线总是差那么一毫米呢……', 'sad', 'left'),
          L('nikki', '小桃的手指上都贴了两个创可贴了。来，先把剪刀放下，我教你用疏缝线先固定弧度的方法吧。', 'photo_heart', 'right'),
          {
            speaker: 'nuo', pose: 'work', side: 'left',
            text: '先用珠针每隔两指宽定型，再顺着布料的斜纹轻轻推……哇！真的不打皱了！暖暖，我刚才差点觉得自己没有当设计师的天赋了。',
            choices: [
              { label: '「每一件华丽的礼服，背后都是无数次拆掉重缝的耐心呀。」', reply: '我明白了！连暖暖都这么认真对待每一根丝线，我也绝不能半途而废！', replyPose: 'cheer' },
              { label: '「小桃眼里对衣服的热爱，就是最珍贵的天赋。」', reply: '呜哇——暖暖你总是能一句话把我的干劲加满！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'nuo_4', title: '第四章 · 街角露天时装秀的喝彩', scene: 'tailor',
        req: { intimacy: 6, reqs: 2 }, reward: { coins: 120, intimacy: 1 },
        summary: '与小桃联手筹备裁缝铺的新品展示，让镇上的居民们都感受到换装的快乐。',
        lines: [
          L('nuo', '暖暖快看！大家都换上了新装，连来花愿镇做客的少东家路过都夸我们这次的橱窗陈列超有水准！', 'cheer', 'left'),
          L('nikki', '这都是小桃熬夜搭配色卡、一段段熨平裙摆的功劳呀。', 'photo_happy', 'right'),
          {
            speaker: 'nuo', pose: 'photo_greeting', side: 'left',
            text: '以前我只是单纯羡慕漂亮的衣服，现在我才懂——看到穿上衣服的人露出自信的笑容，才是裁缝最幸福的时刻！',
            choices: [
              { label: '「现在的小桃，已经是一位独当一面的青年裁缝师了！」', reply: '嘿嘿，离独当一面还差半步——不过我已经找到自己的风格啦！', replyPose: 'photo_salute' },
              { label: '「来，设计师小桃，站到橱窗正中央一起合张影吧！」', reply: '耶——！要把这张照片挂在裁缝铺最显眼的墙上！', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'nuo_5', title: '第五章 · 偶像与并肩的同行者', scene: 'tailor',
        req: { intimacy: 8, reqs: 2 }, reward: { coins: 150, intimacy: 1 },
        summary: '从仰望偶像的小粉丝成长为并肩切磋的挚友，小桃献上亲手缝制的幸运针包。',
        lines: [
          L('nuo', '暖暖，刚认识你的时候，我紧张得连话都说不利索。但现在，我终于敢堂堂正正地站在你身边聊设计了！', 'photo_happy', 'left'),
          L('momo', '而且现在小桃连给本大喵量斗篷尺寸都一气呵成！', 'cheer', 'right'),
          {
            speaker: 'nuo', pose: 'photo_heart', side: 'left',
            text: '这个小巧的「星芒绒布手腕针包」是我一针一线缝的，里面还藏了一颗象征奇想灵感的金纽扣。谢谢你一直做我的光，暖暖！',
            choices: [
              { label: '「小桃也同样照亮了我呀，我们是最好的搭配伙伴！」', reply: '嗯！从头号粉丝晋升为头号挚友，小桃大成功！', replyPose: 'cheer' },
              { label: '「下次去裁缝台做衣服，我就戴着它开工！」', reply: '好耶！它一定会保佑你每一次裁剪都拿到满分！', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'nuo_6', title: '第六章 · 织就海湾的霓裳奇想', scene: 'tailor',
        req: { intimacy: 10, reqs: 3 }, reward: { coins: 200, intimacy: 1 },
        summary: '小桃故事终章：在溢满晨光的星梦裁缝铺，共同完成献给花愿镇的纪念礼服设计。',
        lines: [
          L('nuo', '把海浪的蔚蓝织进裙摆，把麦田的金黄绣在腰封，再用星光喷泉的银线锁边……暖暖，我们的海湾纪念设计图终于完成了！', 'cheer', 'left'),
          L('nikki', '每一道褶皱里都藏着我们在小镇经历过的故事，这是独一无二的奇迹之衣。', 'photo_twirl', 'right'),
          {
            speaker: 'nuo', pose: 'photo_heart', side: 'left',
            text: '只要手里的针线不停，我们的衣橱就永远装得下新的梦想！暖暖，明天想试穿什么风格？我随时待命！',
            choices: [
              { label: '「明天也一起用元气满满的穿搭点亮整条街吧！」', reply: '收到！星梦裁缝铺永远是暖暖的专属后援团！', replyPose: 'cheer' },
              { label: '「未来的大师小桃，请继续用你的剪刀创造惊喜吧！」', reply: '嗯！我们会一起设计出流传整个奇迹大陆的杰作！', replyPose: 'photo_salute' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'qi', group: 'resident', npcId: 'qi', title: '星光与夜曲的回响', subtitle: '七弦 · 专属好感物语（全6章）',
    color: '#7ea2ff', where: '星光喷泉',
    desc: '总在喷泉池畔与夜色高坡拨弦的吟游诗人，替整座小镇收集被遗忘的传说与星光。',
    chapters: [
      {
        id: 'qi_1', title: '第一章 · 喷泉水声里的散拍与和弦', scene: 'plaza',
        req: { intimacy: 1 }, reward: { coins: 60, intimacy: 1 },
        summary: '在星光喷泉边驻足聆听七弦试音，发现水珠落池竟与琴弦同频。',
        lines: [
          L('qi', '叮、咚——听出来了吗？喷泉最上面那层水花落下来的音高，正好是清澈的 G 大调。', 'photo_greeting', 'left'),
          L('nikki', '真的耶！七弦的琴声融在水声里，像是喷泉自己在唱歌一样。', 'photo_happy', 'right'),
          {
            speaker: 'qi', pose: 'idle', side: 'left',
            text: '大多数人路过广场只顾着赶路，很少有人会为一段还没有填词的旋律停下脚步。暖暖喜欢白天的欢快小调，还是夜晚的安静夜曲？',
            choices: [
              { label: '「喜欢夜晚微风吹过时，带着神秘星光感的夜曲。」', reply: '知音难觅。那下次入夜之后，记得来喷泉边找我，我弹给你一个人听。', replyPose: 'photo_heart' },
              { label: '「喜欢阳光洒在水面上，让人忍不住想跳舞的旋律！」', reply: '哈哈，轻快的华尔兹最适合你裙摆飞扬的样子了。', replyPose: 'photo_happy' },
            ],
          },
        ],
      },
      {
        id: 'qi_2', title: '第二章 · 池底硬币的愿望低语', scene: 'plaza',
        req: { intimacy: 2, reqs: 1 }, reward: { coins: 80, intimacy: 1 },
        summary: '完成七弦的委托，在月光下的许愿池边听他讲述花愿镇的古老起源。',
        lines: [
          L('qi', '谢谢你帮我寻来这些灵感，暖暖。作为回礼，你想听听这座喷泉为什么叫「星光喷泉」吗？', 'idle', 'left'),
          L('momo', '我猜是因为池子底下的噗灵在月光下亮闪闪的！', 'wave', 'right'),
          {
            speaker: 'qi', pose: 'photo_greeting', side: 'left',
            text: '大喵猜对了一半。传说百年前有一颗坠落海湾的奇想星，被最初的居民们捧在泉眼中央。只要小镇里的人们彼此挂念，泉水就会在夜里泛起星辉。',
            choices: [
              { label: '「原来每一枚许愿硬币，都是在和过去的奇想共鸣。」', reply: '没错。所以我守在这里弹琴，就是为了不让泉水感到寂寞。', replyPose: 'photo_heart' },
              { label: '「那我们今天许下的愿望，百年后也会变成传说吧？」', reply: '只要写进我的歌里，它就会一直传唱下去。', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'qi_3', title: '第三章 · 午夜高坡的流行星轨', scene: 'star',
        req: { intimacy: 4, reqs: 1 }, reward: { coins: 100, intimacy: 1 },
        summary: '在小镇入夜后登上观星高坡，与七弦一同寻找散落在夜色里的隐秘音符。',
        lines: [
          L('qi', '只有到了夜晚，白天的喧嚣沉淀下去，才能看清海湾上空这条银河的走向。', 'idle', 'left'),
          L('nikki', '夜风凉丝丝的，从高处往下看，亮着灯的咖啡屋和花房都像散落在地上的星星。', 'photo_happy', 'right'),
          {
            speaker: 'qi', pose: 'photo_greeting', side: 'left',
            text: '作为一个四处流浪的吟游诗人，我曾以为自己永远只是故事的旁观者。直到看见暖暖把大家连在一起，我才突然想写一首属于「归宿」的曲子。',
            choices: [
              { label: '「七弦早就不是旁观者了，你的琴声就是小镇的灵魂呀。」', reply: '听到你这么说……刚才卡住的副歌旋律，突然一下子涌出来了。', replyPose: 'photo_heart' },
              { label: '「等这首曲子写好，我们在广场钢琴前一起合奏吧！」', reply: '好啊，四手联弹的夜曲，一定能让整座海湾的星星都亮起来。', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'qi_4', title: '第四章 · 断弦与被海风吹散的旧乐谱', scene: 'star',
        req: { intimacy: 6, reqs: 2 }, reward: { coins: 120, intimacy: 1 },
        summary: '帮七弦找回被夜风吹散的手稿，拼凑出那首失传已久的《海湾摇篮曲》。',
        lines: [
          L('qi', '呼……幸好有暖暖和大喵帮忙拦截，要是这几页孤本乐谱飞进海里，几十年前的老歌就彻底失传了。', 'work', 'left'),
          L('nikki', '你看这一页背面的批注，写着：「献给每一个在海风中寻找美与奇想的旅人」。', 'idle', 'right'),
          {
            speaker: 'qi', pose: 'photo_heart', side: 'left',
            text: '原来老乐师留下半阙未完的曲谱，不是因为才尽，而是留给后来的知音去续写。暖暖，你愿意帮我填上最后这几小节吗？',
            choices: [
              { label: '「用清晨的鸟鸣与大家相聚时的欢笑作为尾奏吧！」', reply: '由夜入昼、从孤独走向团圆……绝妙的转调！', replyPose: 'cheer' },
              { label: '「用温柔的泛音收尾，像海浪轻轻拥抱海岸一样。」', reply: '余音绕梁，温柔又坚定，这正是最贴合暖暖的旋律。', replyPose: 'photo_heart' },
            ],
          },
        ],
      },
      {
        id: 'qi_5', title: '第五章 · 唯独为你拨动的第七根弦', scene: 'star',
        req: { intimacy: 8, reqs: 2 }, reward: { coins: 150, intimacy: 1 },
        summary: '成为七弦的灵魂知己，听他揭晓「七弦」之名的秘密并收下星辉拨片。',
        lines: [
          L('qi', '常有人问我，为什么我的鲁特琴只有六根明弦，我却自称「七弦」。', 'idle', 'left'),
          L('nikki', '难道第七根弦藏在琴箱里面吗？', 'idle', 'right'),
          {
            speaker: 'qi', pose: 'photo_heart', side: 'left',
            text: '第七根弦，是听歌之人心里的共鸣。没有知音的时候，它永远沉默；遇到暖暖之后，我弹出的每一个音符都有了回响。这枚银星拨片，请替我保管。',
            choices: [
              { label: '「无论何时，我都会是你最忠实的听众与合奏者。」', reply: '有你这句话，我的琴声就永远不会再孤单了。', replyPose: 'photo_heart' },
              { label: '「那这第七根弦的名字，就叫作『花愿镇的友谊』吧！」', reply: '哈哈，这是我听过最动听的命名！', replyPose: 'cheer' },
            ],
          },
        ],
      },
      {
        id: 'qi_6', title: '第六章 · 星光不夜城的交响诗', scene: 'star',
        req: { intimacy: 10, reqs: 3 }, reward: { coins: 200, intimacy: 1 },
        summary: '七弦故事终章：在漫天星河与喷泉水幕之间，奏响献给整座小镇的永恒夜曲。',
        lines: [
          L('qi', '看呐，暖暖——当最後の和弦落下，喷泉的水柱和夜空里的流星真的连成了一片！', 'cheer', 'left'),
          L('nikki', '好美……像是整座花愿镇都在星光里轻轻摇晃。', 'photo_twirl', 'right'),
          {
            speaker: 'qi', pose: 'photo_greeting', side: 'left',
            text: '诗人总在寻找传说，却没发现自己身边的人正在书写新的传奇。晚安，暖暖，愿今夜的星光伴你入梦。',
            choices: [
              { label: '「晚安七弦，明天的太阳升起时，我们广场见！」', reply: '嗯，无论是晨光还是星夜，我的琴声永远为你守候。', replyPose: 'photo_heart' },
              { label: '「再来安可一曲吧！大喵还在跟着节拍摇尾巴呢！」', reply: '哈哈，遵命！那这一曲，就叫《暖暖与海湾的晴空》！', replyPose: 'cheer' },
            ],
          },
        ],
      },
    ],
  }
);

export const STORY_ARCS = applyLongformStoryExpansion(applyStoryDeepening([
  MAIN_STORY_ARC,
  ...RESIDENT_STORY_ARCS,
  ...VISITOR_STORY_ARCS,
  ...BOND_STORY_ARCS,
]));
